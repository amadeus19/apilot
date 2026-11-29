import { listen } from '@tauri-apps/api/event'
import { create } from 'zustand'

import { reportError } from '@/services/error-center'
import { flushAllForExit } from '@/services/exit-flush'
import {
  UPDATE_DOWNLOAD_PROGRESS_EVENT,
  cancelUpdateDownload,
  checkUpdates,
  downloadUpdate,
  installUpdate,
  invoke,
  toIpcError,
  type DownloadProgressEvent,
  type StagedUpdateInfo,
} from '@/services/ipc'
import { presentCheckToast, presentDownloadVerified } from './update-check'
import { useUpdatePromptStore } from '@/stores/update-prompt.store'
import { smoothedSpeed, type ProgressSample } from './download-metrics'

/**
 * 更新流程状态机（单一事实源）：phase 承载检查 → 下载 → 校验准备 → 就绪
 * → 安装的全生命周期，设置面板更新段与就绪对话框为纯视图（订阅本状态渲染）。
 *
 * 流程：检查（全状态 toast 反馈）→ 发现新版自动开始下载（回滚方向落横幅、
 * 由用户确认发起）→ 连接 / 下载（进度事件推送，前端差分算速度与剩余时间；
 * 该区间可取消）→ 校验与准备（最短可见 2 秒再弹就绪窗）→ 就绪确认对话框
 * （update-prompt store 承载请求；「稍后」落等待重启横幅）→ 确认安装（Rust
 * 暂存安装请求并 arm 退出闸门 → 前端全量收尾后 ack 放行 → 退出序列末尾
 * spawn 安装器，安装结果由下轮 boot 扫场反馈）。
 *
 * 任务归属：下载由后端 TaskRegistry 任务承载（单例键登记，重复发起被拒；
 * 应用退出随 shutdown 统一取消），前端只经进度事件订阅观察，不持有下载
 * 任务本身。事件订阅、「校验准备最短可见」与「下载停滞」计时器归本 store
 * 所有，流程重置（reset）时清理。store 为模块级单例：离开关于页 / 关闭
 * 设置对话框不影响下载与状态推进，回到关于页即见当前状态。
 */

/** 流程阶段（状态机全量状态） */
export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'connecting'
  | 'downloading'
  | 'preparing'
  | 'ready'
  | 'ready_waiting'
  | 'installing_exit'
  | 'failed_download'
  | 'failed_verify'
  | 'cancelled'
  | 'downgrade'

/** 「检查更新」按钮置灰的区间：检查与下载全链路 */
export const BUSY_PHASES: ReadonlySet<UpdatePhase> = new Set<UpdatePhase>([
  'checking',
  'connecting',
  'downloading',
  'preparing',
])

/** 可取消的区间：只有连接与下载——校验准备不可取消，反悔口是就绪弹窗「稍后」 */
export const CANCELLABLE_PHASES: ReadonlySet<UpdatePhase> = new Set<UpdatePhase>([
  'connecting',
  'downloading',
])

/** 下载在途区间：进度事件只在该区间内生效（迟到事件不污染其他阶段） */
const IN_DOWNLOAD: ReadonlySet<UpdatePhase> = new Set<UpdatePhase>([
  'connecting',
  'downloading',
  'preparing',
])

/** 校验与准备阶段的最短可见时长：实链路亚秒即过，给足可感知的停留 */
const PREPARE_MIN_VISIBLE_MS = 2000

/** 下载停滞判定阈值：下载中连续该时长无进度事件即归零速度（剩余时间随之隐藏） */
const STALL_TIMEOUT_MS = 5000

// —— store 私有的模块级资源（事件订阅 + 校验准备 / 停滞计时器 + 速度差分基准）——

let unlistenProgress: (() => void) | null = null
let prepareTimer: number | null = null
/** 下载停滞计时器：最后一个进度事件后起算，到点仍处下载中则归零速度 */
let stallTimer: number | null = null
/** verifying 事件首次到达的时刻（ms）；最短可见时长从该点起算 */
let prepareShownAt = 0
/** 上一个进度事件样本（速度差分基准） */
let lastSample: ProgressSample | null = null

function clearPrepareTimer(): void {
  if (prepareTimer !== null) {
    window.clearTimeout(prepareTimer)
    prepareTimer = null
  }
}

function clearStallTimer(): void {
  if (stallTimer !== null) {
    window.clearTimeout(stallTimer)
    stallTimer = null
  }
}

/** 惰性建立进度事件订阅（整轮流程共用一条；重复发起下载不重复订阅）。
 * 非 Tauri 环境（组件测试）无事件通道：建立失败静默，下次发起再试。 */
async function ensureProgressListener(): Promise<void> {
  if (unlistenProgress) return
  try {
    unlistenProgress = await listen<DownloadProgressEvent>(
      UPDATE_DOWNLOAD_PROGRESS_EVENT,
      (event) => {
        useUpdateFlow.getState().applyProgress(event.payload)
      },
    )
  } catch {
    // 订阅建立失败：进度不可见，但下载命令照常推进（失败面在命令本身）
  }
}

/** 校验准备就绪：满足最短可见后请求就绪确认对话框（计时器归 store 所有） */
function finishPrepare(staged: StagedUpdateInfo): void {
  const showReady = (): void => {
    // 就绪落定离开下载区间：停滞计时器随清理
    clearStallTimer()
    useUpdateFlow.setState({ phase: 'ready', stagedVersion: staged.version })
    useUpdatePromptStore.getState().show(staged)
  }
  const elapsed = prepareShownAt > 0 ? Date.now() - prepareShownAt : 0
  const wait = Math.max(0, PREPARE_MIN_VISIBLE_MS - elapsed)
  if (wait === 0) {
    showReady()
    return
  }
  prepareTimer = window.setTimeout(() => {
    prepareTimer = null
    // 计时到点仍在下载区间（连接 / 下载 / 校验准备）即弹窗：进度事件订阅
    // 建立失败时阶段停在连接中，不能让就绪窗因此缺席；已离开下载区间
    // （流程重置或新一轮流程）则弃置
    if (IN_DOWNLOAD.has(useUpdateFlow.getState().phase)) showReady()
  }, wait)
}

/** 下载链路失败落定：取消（CANCELLED）落已取消态；其余按 verifying 是否
 * 已到达二分——字节收齐后出错＝校验失败，否则＝下载失败（重试按钮二态） */
function handleDownloadFailure(error: unknown): void {
  const state = useUpdateFlow.getState()
  // 已离开下载区间（流程重置 / 迟到的旧失败）：弃置
  if (!IN_DOWNLOAD.has(state.phase)) return
  // 失败落定离开下载区间：停滞计时器随清理
  clearStallTimer()
  if (toIpcError(error).code === 'CANCELLED') {
    useUpdateFlow.setState({ phase: 'cancelled', speed: 0 })
    return
  }
  useUpdateFlow.setState({
    phase: state.phase === 'preparing' ? 'failed_verify' : 'failed_download',
    speed: 0,
  })
  reportError(error)
}

/** 下载执行链（无在途区间守卫）：检查发现新版后的自动接续由本函数发起，
 * 公开入口 startDownload 才做在途防重入（检查中触发下载属合法链路） */
async function runDownload(version?: string): Promise<void> {
  const state = useUpdateFlow.getState()
  clearPrepareTimer()
  clearStallTimer()
  prepareShownAt = 0
  lastSample = null
  useUpdateFlow.setState({
    phase: 'connecting',
    targetVersion: version ?? state.targetVersion ?? state.availableVersion,
    received: 0,
    total: 0,
    speed: 0,
  })
  await ensureProgressListener()
  try {
    const staged = await downloadUpdate()
    presentDownloadVerified(staged.version)
    finishPrepare(staged)
  } catch (error) {
    handleDownloadFailure(error)
  }
}

interface UpdateFlowState {
  /** 流程阶段（视图分派唯一依据） */
  phase: UpdatePhase
  /** 手动检查发现的可回滚版本（null = 无）；回滚横幅插值用 */
  availableVersion: string | null
  /** 回滚方向：清单低于当前，全程琥珀色区分（含回滚下载中） */
  availableIsDowngrade: boolean
  /** 在途 / 最近一次下载的目标版本（下载标题与失败、取消横幅插值用） */
  targetVersion: string | null
  /** 已下载并通过校验的就绪包版本（就绪弹窗与等待重启横幅插值用） */
  stagedVersion: string | null
  /** 下载进度：已接收字节 */
  received: number
  /** 下载进度：总字节（清单声明；未知为 0） */
  total: number
  /** 下载进度：平滑速度（字节 / 秒；0 = 停滞或无数据，剩余时间随之隐藏） */
  speed: number

  /** 手动检查：全状态反馈；发现新版自动接续下载，回滚方向落横幅待确认 */
  checkUpdates: () => Promise<void>
  /** 开始下载（检查发现新版后自动调用；启动提示动作与失败重试复用）。
   * version 缺省沿用在途目标 / 检查发现的版本 */
  startDownload: (version?: string) => Promise<void>
  /** 取消在途下载（仅连接与下载区间）：后端以 CANCELLED 失败返回，前端落已取消态 */
  cancelDownload: () => Promise<void>
  /** 确认安装就绪包：Rust 校验通过即暂存安装请求，前端收尾 ack 后进入退出
   * 序列（成功路径进程即将退出） */
  confirmInstall: () => Promise<void>
  /** 就绪弹窗「稍后」：保留就绪包，落等待重启横幅（可重开弹窗） */
  postponeReady: () => void
  /** 等待重启横幅「立即安装」：重新请求就绪确认对话框 */
  reopenReadyDialog: () => void
  /** boot 续接就绪包：跨启动的下载成果与本状态机对齐（弹窗请求由扫场发出） */
  markReady: (version: string) => void
  /** 进度事件归约（事件订阅的一行转发；测试可直接驱动） */
  applyProgress: (payload: DownloadProgressEvent) => void
  /** 流程重置：清理事件订阅与计时器，全部字段回初始值 */
  reset: () => void
}

export const useUpdateFlow = create<UpdateFlowState>((set, get) => ({
  phase: 'idle',
  availableVersion: null,
  availableIsDowngrade: false,
  targetVersion: null,
  stagedVersion: null,
  received: 0,
  total: 0,
  speed: 0,

  checkUpdates: async () => {
    const { phase } = get()
    // 就绪弹窗在场时检查会让弹窗失去落点（postponeReady 只认 ready 态），一并拦下
    if (BUSY_PHASES.has(phase) || phase === 'installing_exit' || phase === 'ready') return
    set({ phase: 'checking' })
    try {
      const result = await checkUpdates()
      presentCheckToast(result)
      if (phase === 'ready_waiting') {
        // 等待重启横幅在场：只有发现新版才接续下载；其余结果仅弹反馈
        // toast，phase 收束回等待重启、回滚方向标志保持不变（横幅的
        // 重开弹窗入口不丢）
        if (result.status === 'newer_available') {
          set({
            availableVersion: result.latestVersion ?? null,
            availableIsDowngrade: false,
          })
          void runDownload(result.latestVersion ?? undefined)
          return
        }
        set({ phase: 'ready_waiting' })
        return
      }
      if (result.status === 'newer_available') {
        // 发现新版本即自动开始下载；不等待下载
        // 完成——检查动作的反馈面（toast）已结束，下载进度走事件推送
        set({
          availableVersion: result.latestVersion ?? null,
          availableIsDowngrade: false,
        })
        void runDownload(result.latestVersion ?? undefined)
      } else if (result.status === 'downgrade_available') {
        // 回滚是用户主动发起的关注点：落横幅待确认，不自动下载
        set({
          phase: 'downgrade',
          availableVersion: result.latestVersion ?? null,
          availableIsDowngrade: true,
        })
      } else if (result.status === 'up_to_date') {
        set({ phase: 'up_to_date', availableVersion: null, availableIsDowngrade: false })
      } else {
        // not_configured / unreachable / invalid_manifest：toast 已反馈，回闲置
        set({ phase: 'idle', availableVersion: null, availableIsDowngrade: false })
      }
    } catch (error) {
      reportError(error)
      // IPC 本身抛错：按进入检查前的 phase 收束（等待重启横幅在场时回横幅，
      // 就绪包仍在磁盘，重开弹窗入口不丢），其余回闲置
      set({ phase: phase === 'ready_waiting' ? 'ready_waiting' : 'idle' })
    }
  },

  startDownload: async (version) => {
    // 在途区间防重入（检查中触发下载属合法链路，由 runDownload 直达）
    if (IN_DOWNLOAD.has(get().phase)) return
    await runDownload(version)
  },

  cancelDownload: async () => {
    const { phase } = get()
    if (!CANCELLABLE_PHASES.has(phase)) return
    const signalled = await cancelUpdateDownload().catch(() => false)
    if (signalled) {
      // 已发取消信号：下载命令将以 CANCELLED 失败返回，落定归下载链路 catch
      return
    }
    // 无在途下载（任务已结束的竞态）：直接落已取消态
    clearStallTimer()
    set({ phase: 'cancelled', speed: 0 })
  },

  confirmInstall: async () => {
    if (get().phase === 'installing_exit') return
    const pending = useUpdatePromptStore.getState().pending
    if (!pending) return
    set({ phase: 'installing_exit' })
    try {
      await installUpdate(pending.version)
    } catch (error) {
      reportError(error)
      // 安装请求未暂存、闸门未 arm：回就绪态恢复可重试
      set({ phase: 'ready' })
      return
    }
    // Rust 已暂存安装请求并 arm 退出闸门。装更新旁路关窗决策层、不触发
    // CloseRequested，onCloseRequested 收尾通道不会运行——由此处全量收尾
    // （会话保存 + 草稿 flush，逐项容错）后 ack 放行，退出序列立即进入，
    // 不干等闸门超时。ack 失败只上报：退出已成定局（闸门超时兜底放行），
    // installing_exit 保持锁定直至进程退出
    await flushAllForExit()
    await invoke<void>('app.ready_to_exit').catch((error: unknown) => reportError(error))
  },

  postponeReady: () => {
    if (get().phase !== 'ready') return
    useUpdatePromptStore.getState().clear()
    set({ phase: 'ready_waiting' })
  },

  reopenReadyDialog: () => {
    const { phase, stagedVersion } = get()
    if (phase !== 'ready_waiting' || stagedVersion === null) return
    useUpdatePromptStore.getState().show({ version: stagedVersion })
    set({ phase: 'ready' })
  },

  markReady: (version) => {
    set({ phase: 'ready', stagedVersion: version })
  },

  applyProgress: (payload) => {
    const { phase, speed } = get()
    if (!IN_DOWNLOAD.has(phase)) return
    const at = Date.now()
    switch (payload.stage) {
      case 'connecting':
        // 连接期事件只对齐总大小基线（received 恒 0），无速度可言
        lastSample = { received: payload.received, at }
        set({ received: payload.received, total: payload.total })
        return
      case 'downloading': {
        const next = smoothedSpeed(lastSample, speed, { received: payload.received, at })
        lastSample = { received: payload.received, at }
        set({
          phase: 'downloading',
          received: payload.received,
          total: payload.total,
          ...(next !== null ? { speed: next } : {}),
        })
        // 停滞计时器随每个进度事件重新起算：下载中连续无事件超过阈值才归零速度
        clearStallTimer()
        stallTimer = window.setTimeout(() => {
          stallTimer = null
          // 到点已不在下载中（各落定与重置路径先行清理，此处兜底）：不动状态
          if (useUpdateFlow.getState().phase === 'downloading') {
            useUpdateFlow.setState({ speed: 0 })
          }
        }, STALL_TIMEOUT_MS)
        return
      }
      case 'verifying':
        // 字节收齐进入校验与准备：最短可见时长从首个 verifying 起算；
        // 校验准备落定离开下载中，停滞计时器随清理
        clearStallTimer()
        lastSample = null
        if (prepareShownAt === 0) prepareShownAt = at
        set({
          phase: 'preparing',
          received: payload.received,
          total: payload.total,
          speed: 0,
        })
        return
    }
  },

  reset: () => {
    clearPrepareTimer()
    clearStallTimer()
    prepareShownAt = 0
    lastSample = null
    if (unlistenProgress) {
      unlistenProgress()
      unlistenProgress = null
    }
    set({
      phase: 'idle',
      availableVersion: null,
      availableIsDowngrade: false,
      targetVersion: null,
      stagedVersion: null,
      received: 0,
      total: 0,
      speed: 0,
    })
  },
}))

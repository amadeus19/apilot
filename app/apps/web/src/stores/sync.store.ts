import { create } from 'zustand'
import type { QueryClient } from '@tanstack/react-query'

import {
  syncApply,
  syncDiff,
  syncFetch,
  syncFetchCancel,
  syncKeys,
  type ApplyOutcomeDto,
} from '@/features/sync/sync-api'
import { workbenchKeys } from '@/services/workbench-api'
import { localizeIpcError } from '@/services/error-center'
import { flushEndpointDraftForApply } from '@/services/exit-flush'
import { toIpcError } from '@/services/ipc'
import type { DiffOutcome } from '@/features/sync/diff-contract'
import { useSettingsStore } from '@/stores/settings.store'
import { useTabsStore } from '@/stores/tabs.store'

/**
 * 同步向导状态机（四段：服务选择 → 拉取运行 → 对比确认 → 完成）。
 *
 * 编排口径：
 * - 同步以**服务选择子集**为输入，逐服务拉取的调度二选一（每次开始同步时
 *   按设置键 `syncParallelFetch` 分流）：默认**串联**（前一服务落定后才发起
 *   下一个）；开启「并行拉取」后**有界并行**（同一时刻至多
 *   `syncParallelFetch.concurrency` 个在途，默认 4，其余排队，落定一个补一个）。
 *   两种调度下，一服务失败都不影响后续，不可达 / 异常服务本次跳过、不产生
 *   任何写入；排队中的服务可经行内「跳过」直接落为中性的「已跳过」（调度
 *   绕过、不发 IPC）；运行中关闭＝放弃即停：剩余排队服务不再发起；
 * - 拉取只写待应用暂存、不推进快照代（快照随全量应用转正）——关闭向导
 *   ＝放弃：进行中拉取走 `sync.fetch_cancel`（CancellationToken，快照与
 *   用户数据零变化），未应用的变更保持待应用（下次同步仍在清单），本地
 *   态全量重置；关闭后立即重开并重拉同一服务时，新拉取先等旧拉取退出
 *   （有上限）再发起，避免撞 Rust 侧任务登记的同键冲突；
 * - 应用段逐服务 `sync.apply`（参数与请求体由应用事务静默对齐）：
 *   每服务应用成功即失效其查询前缀，并按返回的被删键清单联动关闭
 *   该服务的接口 Tab（只关 Tab，用户数据 / 置顶 / 历史原地保留；
 *   应用失败的服务不关）；未确认零落盘副作用。
 */

/** 向导段位 */
export type SyncWizardPhase = 'select' | 'running' | 'compare' | 'done'

/** 中性落定（skipped）的来源：用户取消进行中拉取或用户跳过排队行（两种来源
 *  同为中性呈现、可重试；失败落定不携带该来源） */
export type SkipSource = 'cancelled' | 'skipped'

/** 单服务的拉取运行态（skipped＝拉取或对比失败、用户取消或跳过三种落定的统称，来源经 skipSource 区分） */
export interface ServiceRunState {
  status: 'queued' | 'fetching' | 'diffing' | 'ok' | 'skipped'
  errorMessage?: string
  /** 中性落定的来源（用户取消＝'cancelled'，用户跳过＝'skipped'；失败落定不带该字段） */
  skipSource?: SkipSource
  /** 本次运行起点（ms 纪元；fetching 置位时写入——运行段活动面板读秒） */
  startedAt?: number
  /** 运行总耗时（ms；落定态写入，完成行「完成 · Ns」呈现） */
  durationMs?: number
  diff?: DiffOutcome
}

/** 向导输入的服务元数据（勾选面，来自当前工作空间服务清单） */
export interface SyncServiceMeta {
  id: string
  name: string
  /** 无文档地址的服务不可参与同步（选择面禁用） */
  docUrl: string | null
}

/** 应用段汇总（完成段呈现：跨服务计数相加） */
export interface AppliedSummary {
  added: number
  changed: number
  removed: number
  unchanged: number
}

interface SyncWizardState {
  open: boolean
  phase: SyncWizardPhase
  /** 勾选的服务 id（选择段；保持勾选序） */
  selectedServiceIds: string[]
  /** serviceId → 拉取运行态（running / compare 段消费） */
  runs: Record<string, ServiceRunState>
  /** 应用段进行中（确认按钮禁用面） */
  applying: boolean
  /** serviceId → 同步应用代次（该服务每次应用成功后递增，单调不减，跨向导
   *  会话保留）：接口编辑器订阅所属服务的代次，推进即以最新取数强制重播种
   *  已开 Tab 的草稿（不受已编辑限制——应用前草稿已落盘参与对齐，对齐同名
   *  键保留用户值）；代次本身无业务值，只作变化信号 */
  applyEpochs: Record<string, number>
  /** serviceId → 应用结果（完成段呈现） */
  applyOutcomes: Record<string, ApplyOutcomeDto>
  /** 最近一次应用汇总（完成段呈现；phase=done 时必有值） */
  lastSummary: AppliedSummary | null
  /** 运行代次（关闭 / 重新开始自增）：在途拉取与旧串联编排据此判失效——
   *  关闭后立即重开时，旧会话的结果不得写进新会话 */
  runToken: number
  openWizard: () => void
  /** 单服务直达（接口树服务行右键）：打开向导并预勾选该服务——保留选择段
   *  （四段流程完整、未确认零副作用），用户可在选择段增删后开始 */
  openWizardFor: (serviceId: string) => void
  /** 关闭＝放弃：取消进行中拉取（fire-and-forget）＋全量重置本地态 */
  closeWizard: () => void
  toggleService: (serviceId: string) => void
  setSelected: (serviceIds: string[]) => void
  /** 拉取 → 对比编排（调度按「并行拉取」设置二选一）：全服务 settle 后进
   *  compare（应用前零落盘副作用） */
  startSync: (services: SyncServiceMeta[]) => Promise<void>
  /** 单服务重试（确认段 skipped 行）：重走拉取→对比编排，成功转 ok 带
   *  diff、失败回 skipped；确认面随 runs 即时收敛（部分成功→清单呈现，
   *  仍全跳过→失败明细原地刷新）。进行中（fetching/diffing）重入忽略 */
  retryService: (serviceId: string) => Promise<void>
  /** 行内取消单个服务的进行中拉取（不关向导）：fire-and-forget 发取消信号，
   *  终态由 runServiceFetch 的 catch 落地（CANCELLED → skipped＋中性
   *  「已取消」，可重试）；diffing 是只读短任务，不提供取消 */
  cancelService: (serviceId: string) => void
  /** 排队行跳过（行内动作，不关向导）：直接落为中性的 skipped（skipSource
   *  标记为用户跳过，「已跳过」呈现，与取消同一条落定路径，可经
   *  retryService 重试），不发任何拉取与取消 IPC；串行 / 并行调度轮到该
   *  服务时绕过不发起。仅对排队行生效，其余态忽略 */
  skipService: (serviceId: string) => void
  /** 应用段：按确认段勾选集逐服务 apply（serviceId → 勾选稳定键集；空集
   *  服务跳过＝不写），完成后进 done。任何服务落库前先严格 flush 草稿写
   *  通道（失败即中止应用——不调用 sync.apply、错误上抛、向导留在对比
   *  段）。queryClient 由调用组件注入，每服务 apply 成功即失效其用户数据
   *  与接口文档查询前缀（对齐结果回流到已打开的接口 Tab——Tab 按身份单
   *  实例复用，不失效则重开前恒旧值；文档抽屉同理，失效回流让打开中的
   *  抽屉即时刷新）并递增其应用代次（编辑器据此以回流取数强制重播种，
   *  不受已编辑限制） */
  applyAll: (
    selections: Record<string, string[]>,
    queryClient?: QueryClient,
  ) => Promise<AppliedSummary>
}

const EMPTY_RUNS: Record<string, ServiceRunState> = {}

/** 单调运行代次：关闭 / 重新开始都推进，旧代次的异步结果一律丢弃 */
let runEpoch = 0

/** 在途拉取登记（服务 id → 拉取 IPC promise）：向导关闭只发取消信号、不等
 *  待退出，关闭后立即重开并对同一服务开始同步时，新拉取先等旧任务落定再
 *  发起（直接发起会撞 Rust 侧任务登记的同键冲突）；promise 落定即移除 */
const inFlightFetches = new Map<string, Promise<unknown>>()

/** 等待同服务旧在途拉取退出的上限；与 Rust 发送路径等待旧任务清键的上限同值 */
const ABSORB_WAIT_MS = 2000

/** 等待同服务的旧在途拉取落定（无论成败都视为已退出）；超时不阻塞本轮，照常发起、由 IPC 错误如实呈现 */
async function absorbPreviousFetch(serviceId: string): Promise<void> {
  const previous = inFlightFetches.get(serviceId)
  if (!previous) return
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      previous.catch(() => {}),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, ABSORB_WAIT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

function initial(): Pick<
  SyncWizardState,
  | 'open'
  | 'phase'
  | 'selectedServiceIds'
  | 'runs'
  | 'applying'
  | 'applyOutcomes'
  | 'lastSummary'
  | 'runToken'
> {
  return {
    open: false,
    phase: 'select',
    selectedServiceIds: [],
    runs: EMPTY_RUNS,
    applying: false,
    applyOutcomes: {},
    lastSummary: null,
    runToken: 0,
  }
}

export const useSyncWizardStore = create<SyncWizardState>((set, get) => ({
  ...initial(),
  // 应用代次不在 initial() 内：closeWizard 的会话态全量重置不回收它，
  // 编辑器的「上次播种代次」基准因此始终单调可比
  applyEpochs: {},

  openWizard: () => set({ open: true, phase: 'select' }),

  openWizardFor: (serviceId) =>
    set({ open: true, phase: 'select', selectedServiceIds: [serviceId] }),

  closeWizard: () => {
    // 进行中的拉取按 CancellationToken 收敛（幂等取消）：只发取消信号、
    // 不等待退出——关闭后立即重开并对同一服务开始同步时，新拉取发起前的
    // 在途等待吸收这段退出时差
    for (const [serviceId, run] of Object.entries(get().runs)) {
      if (run.status === 'fetching') {
        void Promise.resolve(syncFetchCancel(serviceId)).catch(() => {})
      }
    }
    // 代次推进：关闭前发出的在途拉取 / 旧编排即使此刻落定也一律丢弃
    set({ ...initial(), runToken: ++runEpoch })
  },

  toggleService: (serviceId) =>
    set((state) => ({
      selectedServiceIds: state.selectedServiceIds.includes(serviceId)
        ? state.selectedServiceIds.filter((id) => id !== serviceId)
        : [...state.selectedServiceIds, serviceId],
    })),

  setSelected: (serviceIds) => set({ selectedServiceIds: serviceIds }),

  startSync: async (services) => {
    const selected = services.filter((s) => get().selectedServiceIds.includes(s.id))
    if (selected.length === 0) return
    const runToken = ++runEpoch
    const runs: Record<string, ServiceRunState> = {}
    for (const s of selected) runs[s.id] = { status: 'queued' }
    set({ runToken, phase: 'running', runs, applyOutcomes: {} })

    // 拉取调度按「并行拉取」设置二选一（开始时读取一次：运行中改勾选不影响
    // 已在途的这一轮）。两条路径共用 runToken 代次守卫——closeWizard 重置
    // 并推进代次，调度据此终止：剩余排队服务不再发起（放弃即停），关闭后
    // 立即重开的新会话也不会被旧编排续跑
    if (useSettingsStore.getState().syncParallelFetch.enabled) {
      await runParallelFetch(selected, runToken)
    } else {
      await runSerialFetch(selected, runToken)
    }
    // 全部 settle（含跳过）才进确认段：半态不呈现清单；关闭后不切段
    if (
      get().phase === 'running' &&
      get().runToken === runToken &&
      Object.values(get().runs).every((r) => r.status === 'ok' || r.status === 'skipped')
    ) {
      set({ phase: 'compare' })
    }
  },

  retryService: async (serviceId) => {
    const run = get().runs[serviceId]
    // 无运行态或进行中（并发重入）不重试
    if (!run || run.status === 'fetching' || run.status === 'diffing') return
    await runServiceFetch(serviceId, get().runToken)
  },

  cancelService: (serviceId) => {
    const run = get().runs[serviceId]
    if (run?.status !== 'fetching') return
    void Promise.resolve(syncFetchCancel(serviceId)).catch(() => {})
  },

  skipService: (serviceId) => {
    const run = get().runs[serviceId]
    if (run?.status !== 'queued') return
    // 中性「已跳过」落定（skipSource 标记为用户跳过）：与取消同一条落定路径、
    // 可重试，对比段的全 settle 进入条件与确认段重试路径零特判
    patchRun(serviceId, { status: 'skipped', skipSource: 'skipped' }, get().runToken)
  },

  applyAll: async (selections, queryClient) => {
    if (get().applying) throw new Error('apply already in progress')
    set({ applying: true })
    const summary: AppliedSummary = {
      added: 0,
      changed: 0,
      removed: 0,
      unchanged: 0,
    }
    const outcomes: Record<string, ApplyOutcomeDto> = {}
    try {
      // 落库前置：任何服务应用前严格 flush 草稿写通道——已开标签页的本地
      // 草稿（含在途与待发的防抖写）先落盘参与对齐，应用后的重播种才不丢
      // 已填值。flush 失败即中止应用：syncApply 零调用、applying 复位、
      // 错误向上抛（向导留在对比段，由调用方错误出口上报）
      await flushEndpointDraftForApply()
      for (const [serviceId, keys] of Object.entries(selections)) {
        // 只应用拉取成功的服务（跳过者本轮无输入面）；勾选集空＝该服务
        // 无勾选行，不落任何数据，直接跳过
        if (get().runs[serviceId]?.status !== 'ok') continue
        if (keys.length === 0) continue
        const outcome = await syncApply(serviceId, keys)
        // 该服务用户数据与接口文档查询前缀即时失效（fire-and-forget
        // refetch）：已打开 Tab 的编辑器据此重播种未编辑草稿，文档抽屉
        // 回流新 definition；部分服务失败时已成功者不陪绑
        queryClient?.invalidateQueries({ queryKey: workbenchKeys.userDataService(serviceId) })
        queryClient?.invalidateQueries({ queryKey: workbenchKeys.endpointDocService(serviceId) })
        // 应用代次推进（失效发起之后递增）：编辑器的强制重播种据此触发，
        // 播种时机被查询在途态挡在回流之后，见到的恒为对齐后的最新取数
        bumpApplyEpoch(serviceId)
        // 消失键联动关闭：按本服务返回的被删稳定键精确匹配打开的接口 Tab
        // （serviceId + key，含预览 Tab），走现成批量关闭链路一次移除——
        // 在途请求取消、临时文件清理、会话落库随既有关闭订阅自动发生；
        // 只关 Tab，用户数据 / 置顶 / 历史原地保留，其余 Tab 顺序与状态
        // 不动。应用失败的服务不进此段（无返回值，不关）
        if (outcome.removedKeys.length > 0) {
          const removedKeys = new Set(outcome.removedKeys)
          useTabsStore
            .getState()
            .closeWhere(
              (tab) =>
                tab.kind === 'endpoint' &&
                tab.serviceId === serviceId &&
                removedKeys.has(tab.key ?? ''),
            )
        }
        outcomes[serviceId] = outcome
        summary.added += outcome.added
        summary.changed += outcome.changed
        summary.removed += outcome.removed
        summary.unchanged += outcome.unchanged
      }
    } finally {
      set({ applying: false })
    }
    set({ applyOutcomes: outcomes, phase: 'done', lastSummary: summary })
    if (Object.keys(outcomes).length > 0) {
      // 树面（新增 / 删除行与徽标）即刻失效重取：不依赖「完成」按钮的
      // 关闭路径——X / Esc 关闭同样要看到刷新后的树。头部「上次同步」
      // 随全量应用推进（部分应用不滚代，值不变；前缀失效幂等）。
      void queryClient?.invalidateQueries({ queryKey: workbenchKeys.workspaces() })
      void queryClient?.invalidateQueries({ queryKey: syncKeys.lastSyncedPrefix })
    }
    return summary
  },
}))

/** 单服务运行态的就地更新（其余段位不动）。代次不匹配＝结果属于已关闭 /
 *  已被新会话取代的旧会话——原样返回，不写回任何状态 */
function patchRun(serviceId: string, patch: Partial<ServiceRunState>, runToken: number): void {
  useSyncWizardStore.setState((state) => {
    if (state.runToken !== runToken) return state
    const current = state.runs[serviceId]
    if (!current) return state
    return { runs: { ...state.runs, [serviceId]: { ...current, ...patch } } }
  })
}

/** 服务应用代次推进（applyAll 成功路径专用）：按服务单调递增，跨向导会话
 *  保留（closeWizard 不回收），保证编辑器的「上次播种代次」基准始终可比 */
function bumpApplyEpoch(serviceId: string): void {
  useSyncWizardStore.setState((state) => ({
    applyEpochs: {
      ...state.applyEpochs,
      [serviceId]: (state.applyEpochs[serviceId] ?? 0) + 1,
    },
  }))
}

/** 本次运行是否仍然有效：关闭向导或被新会话取代后，phase 与代次都不再
 *  匹配——调度不得再发起下一个服务，也不得切换段位 */
function isRunCurrent(runToken: number): boolean {
  const state = useSyncWizardStore.getState()
  return state.phase === 'running' && state.runToken === runToken
}

/** 串行拉取：逐个发起、前一服务落定（ok / skipped）后再启动下一个；轮到
 *  时已被用户跳过的服务（行不再处于排队）绕过不发起 */
async function runSerialFetch(selected: SyncServiceMeta[], runToken: number): Promise<void> {
  for (const s of selected) {
    if (!isRunCurrent(runToken)) return
    if (useSyncWizardStore.getState().runs[s.id]?.status !== 'queued') continue
    await runServiceFetch(s.id, runToken)
  }
}

/** 并行拉取：固定数量的工作协程共享一个待拉取队列，每个协程把手上的服务
 *  跑到落定（ok / skipped，含用户单服务取消）才取下一个——在途的服务数由
 *  协程数封顶。取下一个之前校验代次：向导关闭后排队中的服务不再发起；
 *  单个服务的取消只结束它自己，协程照常补位；已被用户跳过的服务（行不再
 *  处于排队）取到后绕过不发起 */
async function runParallelFetch(selected: SyncServiceMeta[], runToken: number): Promise<void> {
  const queue = [...selected]
  const takeNext = (): SyncServiceMeta | undefined =>
    isRunCurrent(runToken) ? queue.shift() : undefined
  const worker = async (): Promise<void> => {
    for (let next = takeNext(); next !== undefined; next = takeNext()) {
      // 取出后被用户跳过的服务绕过不发起，协程继续取下一个补位
      if (useSyncWizardStore.getState().runs[next.id]?.status !== 'queued') continue
      await runServiceFetch(next.id, runToken)
    }
  }
  // 并发数取设置键（开始同步时读取一次，运行中改设置不影响本轮；缺字段由
  // schema 解析合并默认 4）。并发上限界定一轮同步在途文档的内存峰值，与
  // 接口可达探测的批量并发上限（Rust 侧 `PROBE_CONCURRENCY`）默认同值
  const configuredConcurrency = useSettingsStore.getState().syncParallelFetch.concurrency
  const workerCount = Math.min(Math.max(1, Math.trunc(configuredConcurrency)), queue.length)
  await Promise.all(Array.from({ length: workerCount }, () => worker()))
}

/** 单服务拉取→对比编排（串行 / 并行调度面与 retryService 共用的编排单点）：
 *  拉取失败或对比失败即转 skipped（行内呈现错误；用户取消的 CANCELLED
 *  转中性「已取消」态），成功转 ok 带 diff；进入即清上一轮错误与中性落定
 *  来源（重试成功后行内不残留旧失败原因）。startedAt / durationMs 记录
 *  本次运行起止（运行段读秒与完成耗时呈现）。发起前先等同服务的旧在途
 *  拉取退出（向导关闭只发取消信号不等待——关闭后立即重开并重拉同一服务
 *  时直接发起会撞任务登记的同键冲突）；等待有上限，超时照常发起、让错误
 *  如实呈现。等待期间会话可能已被关闭 / 取代或该行已被跳过——等待结束后
 *  重新校验本轮有效性，过期不发起 */
async function runServiceFetch(serviceId: string, runToken: number): Promise<void> {
  const statusBefore = useSyncWizardStore.getState().runs[serviceId]?.status
  // 有旧在途任务时先等它退出再发起；无旧任务走同步路径（发起时序与无等待
  // 的原实现一致：进入即置 fetching 并发起）
  if (inFlightFetches.has(serviceId)) await absorbPreviousFetch(serviceId)
  // 等待期间会话可能已被关闭 / 取代（代次推进），该行也可能已被用户跳过：
  // 任一发生即本轮作废，不再发起
  const state = useSyncWizardStore.getState()
  if (state.runToken !== runToken || state.runs[serviceId]?.status !== statusBefore) return
  const startedAt = Date.now()
  patchRun(
    serviceId,
    {
      status: 'fetching',
      startedAt,
      errorMessage: undefined,
      skipSource: undefined,
    },
    runToken,
  )
  try {
    const fetchPromise = syncFetch(serviceId)
    inFlightFetches.set(serviceId, fetchPromise)
    try {
      await fetchPromise
    } finally {
      // 落定即移除登记（不悬挂）；登记项已被后发起者覆盖时不误删后到者
      if (inFlightFetches.get(serviceId) === fetchPromise) inFlightFetches.delete(serviceId)
    }
  } catch (err) {
    patchRun(
      serviceId,
      errorCodeOf(err) === 'CANCELLED'
        ? { status: 'skipped', skipSource: 'cancelled', durationMs: Date.now() - startedAt }
        : {
            status: 'skipped',
            errorMessage: errorMessageOf(err),
            durationMs: Date.now() - startedAt,
          },
      runToken,
    )
    return
  }
  // 拉取落定时会话已被关闭 / 取代：不再发起对比（结果无处安放）
  if (useSyncWizardStore.getState().runToken !== runToken) return
  patchRun(serviceId, { status: 'diffing' }, runToken)
  try {
    const diff = await syncDiff(serviceId)
    patchRun(serviceId, { status: 'ok', diff, durationMs: Date.now() - startedAt }, runToken)
  } catch (err) {
    patchRun(
      serviceId,
      {
        status: 'skipped',
        errorMessage: errorMessageOf(err),
        durationMs: Date.now() - startedAt,
      },
      runToken,
    )
  }
}

/** IPC 错误本地化提取（AppError 经 errors 域映射为用户可懂文案，无映射
 *  兜底原 message；未知异常原样直出）——拉取失败原因行内呈现给用户 */
function errorMessageOf(err: unknown): string {
  return localizeIpcError(toIpcError(err))
}

/** AppError code 提取（IPC 错误对象形态归一；无 code 形态返回 null） */
function errorCodeOf(err: unknown): string | null {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: unknown }).code
    if (typeof code === 'string') return code
  }
  return null
}

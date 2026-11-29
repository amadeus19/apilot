import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useUpdateFlow } from '../use-update-flow'
import { etaPresentation } from '../download-metrics'
import { toast } from '@workspace/ui/components'
import { registerExitFlusher } from '@/services/exit-flush'
import { useSettingsStore } from '@/stores/settings.store'
import { useUpdatePromptStore } from '@/stores/update-prompt.store'

// 流程状态机测试：IPC 命令替身 + 事件订阅替身 + toast 替身；就绪对话框请求
// 通道（prompt store）为真实 store（状态机行为断言的一部分）
const invokeMock = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke: invokeMock }))

const listenMock = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/event', () => ({ listen: listenMock }))

vi.mock('@workspace/ui/components', () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
}))

/** 手动定夺 resolve / reject 的 IPC 命令替身（模拟下载任务在途） */
function deferred<T>(): {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: unknown) => void
} {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** real timers 下把微任务与宏任务队列放空（事件订阅建立、失败落定等异步链） */
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

const ipcError = (code: string, message = 'boom'): unknown => ({
  kind: 'apilot_error',
  code,
  message,
})

/** download_update 挂起的命令替身（模拟下载任务在途，用例内手动收尾） */
function inFlightDownload(): ReturnType<typeof deferred<{ version: string }>> {
  const gate = deferred<{ version: string }>()
  invokeMock.mockImplementation((cmd: string) => {
    if (cmd === 'download_update') return gate.promise
    return Promise.resolve(undefined)
  })
  return gate
}

beforeEach(() => {
  vi.clearAllMocks()
  listenMock.mockResolvedValue(vi.fn())
  // 呈现文案按源类型分叉：本文件用例断言 folder 分支文案——显式播种 folder
  // 源，不依赖首装默认（现为云服务）
  useSettingsStore.setState({
    updateSource: { kind: 'folder', path: null, baseUrl: null, mirrorPrefix: '' },
  })
  useUpdateFlow.getState().reset()
  useUpdatePromptStore.getState().clear()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useUpdateFlow：检查段', () => {
  it('checkUpdates：发现新版 toast 反馈并自动开始下载（进入连接中）', async () => {
    invokeMock.mockImplementation((cmd: string) => {
      if (cmd === 'check_updates') {
        return Promise.resolve({ status: 'newer_available', latestVersion: '0.1.6', notes: null })
      }
      if (cmd === 'download_update') return deferred<{ version: string }>().promise
      return Promise.resolve(undefined)
    })
    await useUpdateFlow.getState().checkUpdates()
    await flush()
    expect(toast.info).toHaveBeenCalledWith('发现新版本 0.1.6，可在更新源获取安装包', {
      description: undefined,
    })
    expect(useUpdateFlow.getState().phase).toBe('connecting')
    expect(useUpdateFlow.getState().targetVersion).toBe('0.1.6')
    expect(useUpdateFlow.getState().availableIsDowngrade).toBe(false)
    expect(invokeMock).toHaveBeenCalledWith('download_update')
  })

  it('checkUpdates：已是最新落 up_to_date；不可达等异常结果回 idle（toast 已反馈）', async () => {
    invokeMock.mockResolvedValue({ status: 'up_to_date', latestVersion: '0.9.0', notes: null })
    await useUpdateFlow.getState().checkUpdates()
    expect(useUpdateFlow.getState().phase).toBe('up_to_date')
    expect(useUpdateFlow.getState().availableVersion).toBeNull()

    invokeMock.mockResolvedValue({ status: 'unreachable', latestVersion: null, notes: null })
    await useUpdateFlow.getState().checkUpdates()
    expect(useUpdateFlow.getState().phase).toBe('idle')
    expect(toast.error).toHaveBeenCalledWith('更新源不可达，请检查目录或网络')
  })

  it('checkUpdates：清单低于当前落 downgrade 态待确认（不自动下载）', async () => {
    invokeMock.mockResolvedValue({
      status: 'downgrade_available',
      latestVersion: '0.0.9',
      notes: null,
    })
    await useUpdateFlow.getState().checkUpdates()
    expect(useUpdateFlow.getState().phase).toBe('downgrade')
    expect(useUpdateFlow.getState().availableVersion).toBe('0.0.9')
    expect(useUpdateFlow.getState().availableIsDowngrade).toBe(true)
    expect(invokeMock).not.toHaveBeenCalledWith('download_update')

    // 回滚方向标志跟随最近一次检查结果，不残留
    invokeMock.mockResolvedValue({
      status: 'newer_available',
      latestVersion: '0.1.6',
      notes: null,
    })
    const downloadGate = deferred<{ version: string }>()
    invokeMock.mockImplementation((cmd: string) => {
      if (cmd === 'check_updates') {
        return Promise.resolve({ status: 'newer_available', latestVersion: '0.1.6', notes: null })
      }
      if (cmd === 'download_update') return downloadGate.promise
      return Promise.resolve(undefined)
    })
    await useUpdateFlow.getState().checkUpdates()
    await flush()
    expect(useUpdateFlow.getState().availableIsDowngrade).toBe(false)
    downloadGate.reject(ipcError('CANCELLED'))
    await flush()
  })

  it('checkUpdates 异常：统一上报并回 idle（不残留 checking 态）', async () => {
    invokeMock.mockRejectedValue(ipcError('INTERNAL'))
    await useUpdateFlow.getState().checkUpdates()
    expect(toast.error).toHaveBeenCalled()
    expect(useUpdateFlow.getState().phase).toBe('idle')
  })

  it('checkUpdates：检查与下载全链路置灰区间内防重入', async () => {
    const downloadGate = deferred<{ version: string }>()
    invokeMock.mockImplementation((cmd: string) => {
      if (cmd === 'check_updates') {
        return Promise.resolve({ status: 'newer_available', latestVersion: '0.1.6', notes: null })
      }
      if (cmd === 'download_update') return downloadGate.promise
      return Promise.resolve(undefined)
    })
    await useUpdateFlow.getState().checkUpdates()
    await flush()
    expect(useUpdateFlow.getState().phase).toBe('connecting')
    // 下载在途：再次检查不发起
    await useUpdateFlow.getState().checkUpdates()
    expect(invokeMock.mock.calls.filter(([cmd]) => cmd === 'check_updates')).toHaveLength(1)
    expect(invokeMock.mock.calls.filter(([cmd]) => cmd === 'download_update')).toHaveLength(1)
    downloadGate.reject(ipcError('CANCELLED'))
    await flush()
  })
})

describe('useUpdateFlow：下载与进度事件', () => {
  it('startDownload：建立进度事件订阅，重复发起不重复订阅', async () => {
    const gate = inFlightDownload()
    void useUpdateFlow.getState().startDownload('0.1.6')
    await flush()
    expect(useUpdateFlow.getState().phase).toBe('connecting')
    expect(listenMock).toHaveBeenCalledTimes(1)
    // 下载在途防重入
    await useUpdateFlow.getState().startDownload('0.1.6')
    expect(invokeMock.mock.calls.filter(([cmd]) => cmd === 'download_update')).toHaveLength(1)
    // 结束第一轮后再发起：订阅复用（整轮流程共用一条）
    gate.reject(ipcError('CANCELLED'))
    await flush()
    void useUpdateFlow.getState().startDownload('0.1.6')
    await flush()
    expect(listenMock).toHaveBeenCalledTimes(1)
  })

  it('applyProgress：downloading 事件迁移阶段并对齐字节，速度按差分平滑', () => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    useUpdateFlow.setState({ phase: 'connecting' })
    useUpdateFlow.getState().applyProgress({
      stage: 'connecting',
      received: 0,
      total: 1_000_000,
    })
    // 连接期事件只对齐基线，速度保持 0
    expect(useUpdateFlow.getState().total).toBe(1_000_000)
    expect(useUpdateFlow.getState().speed).toBe(0)

    vi.setSystemTime(500)
    // 瞬时速度 = 200_000 B / 0.5s = 400_000 B/s，首样本平滑后 = 400_000 × 0.4
    useUpdateFlow.getState().applyProgress({
      stage: 'downloading',
      received: 200_000,
      total: 1_000_000,
    })
    expect(useUpdateFlow.getState().phase).toBe('downloading')
    expect(useUpdateFlow.getState().speed).toBe(160_000)

    vi.setSystemTime(600)
    // 瞬时速度 = 40_000 B / 0.1s = 400_000 B/s；160_000 + (400_000 − 160_000) × 0.4
    useUpdateFlow.getState().applyProgress({
      stage: 'downloading',
      received: 240_000,
      total: 1_000_000,
    })
    expect(useUpdateFlow.getState().speed).toBe(256_000)
  })

  it('applyProgress：verifying 事件迁移校验准备并归零速度', () => {
    useUpdateFlow.setState({ phase: 'downloading', speed: 100_000 })
    useUpdateFlow.getState().applyProgress({
      stage: 'verifying',
      received: 1_000_000,
      total: 1_000_000,
    })
    expect(useUpdateFlow.getState().phase).toBe('preparing')
    expect(useUpdateFlow.getState().speed).toBe(0)
    expect(useUpdateFlow.getState().received).toBe(1_000_000)
  })

  it('applyProgress：非下载在途区间的迟到事件被忽略', () => {
    useUpdateFlow.getState().applyProgress({
      stage: 'downloading',
      received: 100,
      total: 1_000,
    })
    expect(useUpdateFlow.getState().phase).toBe('idle')
    expect(useUpdateFlow.getState().received).toBe(0)
  })

  it('startDownload 完成：校验准备最短可见 2 秒后请求就绪弹窗', async () => {
    vi.useFakeTimers()
    const gate = inFlightDownload()
    const run = useUpdateFlow.getState().startDownload('0.1.6')
    await vi.advanceTimersByTimeAsync(0)
    expect(useUpdateFlow.getState().phase).toBe('connecting')

    // 字节收齐（verifying）→ 下载命令随即 resolve
    useUpdateFlow.getState().applyProgress({ stage: 'verifying', received: 1_000, total: 1_000 })
    gate.resolve({ version: '0.1.6' })
    await vi.advanceTimersByTimeAsync(0)
    expect(toast.success).toHaveBeenCalledWith('v0.1.6 下载完成，校验通过')

    // 未满最短可见：仍在校验准备，弹窗未请求
    expect(useUpdateFlow.getState().phase).toBe('preparing')
    expect(useUpdatePromptStore.getState().pending).toBeNull()

    await vi.advanceTimersByTimeAsync(2000)
    expect(useUpdateFlow.getState().phase).toBe('ready')
    expect(useUpdateFlow.getState().stagedVersion).toBe('0.1.6')
    expect(useUpdatePromptStore.getState().pending).toMatchObject({ version: '0.1.6' })
    await run
  })

  it('startDownload 完成：校验准备已满 2 秒则直接请求就绪弹窗', async () => {
    vi.useFakeTimers()
    const gate = inFlightDownload()
    const run = useUpdateFlow.getState().startDownload('0.1.6')
    await vi.advanceTimersByTimeAsync(0)
    useUpdateFlow.getState().applyProgress({ stage: 'verifying', received: 1_000, total: 1_000 })
    // 校验耗时 2.5 秒（可见时长已满足）
    await vi.advanceTimersByTimeAsync(2500)
    gate.resolve({ version: '0.1.6' })
    await vi.advanceTimersByTimeAsync(0)
    expect(useUpdateFlow.getState().phase).toBe('ready')
    expect(useUpdatePromptStore.getState().pending).toMatchObject({ version: '0.1.6' })
    await run
  })

  it('流程重置清理校验准备计时器：到点不再弹窗', async () => {
    vi.useFakeTimers()
    const gate = inFlightDownload()
    const run = useUpdateFlow.getState().startDownload('0.1.6')
    await vi.advanceTimersByTimeAsync(0)
    useUpdateFlow.getState().applyProgress({ stage: 'verifying', received: 1_000, total: 1_000 })
    gate.resolve({ version: '0.1.6' })
    await vi.advanceTimersByTimeAsync(0)
    expect(useUpdateFlow.getState().phase).toBe('preparing')

    useUpdateFlow.getState().reset()
    await vi.advanceTimersByTimeAsync(3000)
    expect(useUpdateFlow.getState().phase).toBe('idle')
    expect(useUpdatePromptStore.getState().pending).toBeNull()
    await run
  })

  it('进度事件订阅失败：下载命令成功返回后计时到点仍请求就绪弹窗（兜底）', async () => {
    vi.useFakeTimers()
    listenMock.mockRejectedValue(new Error('event channel unavailable'))
    const gate = inFlightDownload()
    const run = useUpdateFlow.getState().startDownload('0.1.6')
    await vi.advanceTimersByTimeAsync(0)
    expect(useUpdateFlow.getState().phase).toBe('connecting')

    // 订阅失败无进度事件：阶段停在连接中，下载命令成功返回
    gate.resolve({ version: '0.1.6' })
    await vi.advanceTimersByTimeAsync(0)
    expect(useUpdatePromptStore.getState().pending).toBeNull()

    // 计时到点：连接 / 下载区间内一律落就绪态并请求弹窗
    await vi.advanceTimersByTimeAsync(2000)
    expect(useUpdateFlow.getState().phase).toBe('ready')
    expect(useUpdateFlow.getState().stagedVersion).toBe('0.1.6')
    expect(useUpdatePromptStore.getState().pending).toMatchObject({ version: '0.1.6' })
    await run
  })
})

describe('useUpdateFlow：下载停滞计时器', () => {
  /** 停滞用例公共前置：连接中建立总大小基线，t=500 处一个下载事件把速度抬到 160_000
   * （停滞计时器自 t=500 起算，触发点 t=5500） */
  function seedDownloading(): void {
    useUpdateFlow.setState({ phase: 'connecting' })
    useUpdateFlow.getState().applyProgress({
      stage: 'connecting',
      received: 0,
      total: 1_000_000,
    })
    vi.advanceTimersByTime(500)
    useUpdateFlow.getState().applyProgress({
      stage: 'downloading',
      received: 200_000,
      total: 1_000_000,
    })
  }

  /** 清理钉断公共段：t=1000 处旧下载已按各落定路径离开后，重开新一轮下载。
   * 新下载事件落在 t=1500（速度 240_000），t=5900 跨过旧触发点（5500）断言
   * 速度未被误归零，t=6500 到达新触发点断言停滞照常归零 */
  async function expectNewRoundUnaffected(): Promise<void> {
    const nextGate = inFlightDownload()
    void useUpdateFlow.getState().startDownload('0.1.6')
    await vi.advanceTimersByTimeAsync(0)
    // 重新发起已清理旧停滞计时器（新停滞计时器待首个下载事件才起算）
    expectNoPendingTimers()
    useUpdateFlow.getState().applyProgress({
      stage: 'connecting',
      received: 0,
      total: 1_000_000,
    })
    vi.advanceTimersByTime(500)
    // 连接期基线后首个下载事件：差分 300_000 B / 0.5s = 600_000 B/s，平滑后 240_000
    useUpdateFlow.getState().applyProgress({
      stage: 'downloading',
      received: 300_000,
      total: 1_000_000,
    })
    expect(useUpdateFlow.getState().speed).toBe(240_000)
    // 跨过旧计时器触发点：速度未被误归零
    vi.advanceTimersByTime(4400)
    expect(useUpdateFlow.getState().speed).toBe(240_000)
    // 新计时器从新一轮事件重新起算：满 5 秒才归零
    vi.advanceTimersByTime(600)
    expect(useUpdateFlow.getState().speed).toBe(0)
    // 收尾在途下载，避免悬挂协程跨用例
    nextGate.reject(ipcError('CANCELLED'))
    await vi.advanceTimersByTimeAsync(0)
  }

  /** 落定清理断言：离开下载区间后无任何悬挂计时器（停滞计时器随落定清理） */
  function expectNoPendingTimers(): void {
    expect(vi.getTimerCount()).toBe(0)
  }

  it('下载中连续 5 秒无进度事件：速度归零、剩余时间隐藏，字节保持最后一次事件的值', () => {
    vi.useFakeTimers()
    seedDownloading()
    expect(useUpdateFlow.getState().speed).toBe(160_000)

    vi.advanceTimersByTime(4999)
    expect(useUpdateFlow.getState().speed).toBe(160_000)
    vi.advanceTimersByTime(1)
    expect(useUpdateFlow.getState().phase).toBe('downloading')
    expect(useUpdateFlow.getState().speed).toBe(0)
    // 百分比与已下载大小的输入保持最后一次事件的值
    expect(useUpdateFlow.getState().received).toBe(200_000)
    expect(useUpdateFlow.getState().total).toBe(1_000_000)
    // 速度归零后剩余时间随之隐藏
    expect(etaPresentation(200_000, 1_000_000, 0)).toEqual({ kind: 'hidden' })
    // 停滞后无后续事件：保持归零，不重复扰动
    vi.advanceTimersByTime(10_000)
    expect(useUpdateFlow.getState().speed).toBe(0)
  })

  it('停滞恢复：重新收到进度事件后速度与剩余时间重算，计时器重新起算', () => {
    vi.useFakeTimers()
    seedDownloading()
    vi.advanceTimersByTime(5000)
    expect(useUpdateFlow.getState().speed).toBe(0)
    // 停滞持续到 t=10_500
    vi.advanceTimersByTime(5000)

    // 恢复事件：与上个样本差分 50_000 B / 10 s → 瞬时 5_000 B/s，平滑后 2_000
    useUpdateFlow.getState().applyProgress({
      stage: 'downloading',
      received: 250_000,
      total: 1_000_000,
    })
    expect(useUpdateFlow.getState().phase).toBe('downloading')
    expect(useUpdateFlow.getState().speed).toBe(2000)
    expect(useUpdateFlow.getState().received).toBe(250_000)
    expect(etaPresentation(250_000, 1_000_000, 2000).kind).not.toBe('hidden')

    // 计时器从恢复点重新起算：满 5 秒才重新归零
    vi.advanceTimersByTime(4999)
    expect(useUpdateFlow.getState().speed).toBe(2000)
    vi.advanceTimersByTime(1)
    expect(useUpdateFlow.getState().speed).toBe(0)
  })

  it('停滞计时器到点已不在下载中：不动状态', () => {
    vi.useFakeTimers()
    seedDownloading()
    // 播种离开下载中的状态（保留非零速度与独立字节），验证到点不写状态
    useUpdateFlow.setState({ phase: 'ready', speed: 123_456, received: 555 })
    vi.advanceTimersByTime(6000)
    expect(useUpdateFlow.getState().phase).toBe('ready')
    expect(useUpdateFlow.getState().speed).toBe(123_456)
    expect(useUpdateFlow.getState().received).toBe(555)
  })

  it('流程重置清理停滞计时器：重置后新一轮下载不被旧计时器归零', async () => {
    vi.useFakeTimers()
    inFlightDownload()
    void useUpdateFlow.getState().startDownload('0.1.6')
    await vi.advanceTimersByTimeAsync(0)
    seedDownloading()
    // t=1000 处重置离开下载区间
    vi.advanceTimersByTime(500)
    useUpdateFlow.getState().reset()
    expect(useUpdateFlow.getState().phase).toBe('idle')
    expectNoPendingTimers()

    await expectNewRoundUnaffected()
  })

  it('下载失败落定清理停滞计时器：重试不被旧计时器归零', async () => {
    vi.useFakeTimers()
    const gate = inFlightDownload()
    void useUpdateFlow.getState().startDownload('0.1.6')
    await vi.advanceTimersByTimeAsync(0)
    seedDownloading()
    // t=1000 处下载命令失败落定
    vi.advanceTimersByTime(500)
    gate.reject(ipcError('UPDATE_SOURCE_RETRIES_EXHAUSTED'))
    await vi.advanceTimersByTimeAsync(0)
    expect(useUpdateFlow.getState().phase).toBe('failed_download')
    expectNoPendingTimers()

    await expectNewRoundUnaffected()
  })

  it('取消落定清理停滞计时器：重新下载不被旧计时器归零', async () => {
    vi.useFakeTimers()
    const gate = inFlightDownload()
    invokeMock.mockImplementation((cmd: string) => {
      if (cmd === 'download_update') return gate.promise
      if (cmd === 'cancel_update_download') return Promise.resolve(true)
      return Promise.resolve(undefined)
    })
    void useUpdateFlow.getState().startDownload('0.1.6')
    await vi.advanceTimersByTimeAsync(0)
    seedDownloading()
    // t=1000 处发出取消信号，下载命令以 CANCELLED 失败落定
    vi.advanceTimersByTime(500)
    await useUpdateFlow.getState().cancelDownload()
    gate.reject(ipcError('CANCELLED'))
    await vi.advanceTimersByTimeAsync(0)
    expect(useUpdateFlow.getState().phase).toBe('cancelled')
    expectNoPendingTimers()

    await expectNewRoundUnaffected()
  })

  it('取消竞态直接落定清理停滞计时器：重新下载不被旧计时器归零', async () => {
    vi.useFakeTimers()
    const gate = inFlightDownload()
    void useUpdateFlow.getState().startDownload('0.1.6')
    await vi.advanceTimersByTimeAsync(0)
    seedDownloading()
    // t=1000 处取消命令返回 false：直接落已取消态
    vi.advanceTimersByTime(500)
    await useUpdateFlow.getState().cancelDownload()
    expect(useUpdateFlow.getState().phase).toBe('cancelled')
    expectNoPendingTimers()
    gate.reject(ipcError('CANCELLED'))
    await vi.advanceTimersByTimeAsync(0)

    await expectNewRoundUnaffected()
  })

  it('verifying 落定清理停滞计时器：进入校验准备后无悬挂计时器', () => {
    vi.useFakeTimers()
    seedDownloading()
    // 字节收齐推入 verifying：阶段离开下载中，停滞计时器随落定清理
    useUpdateFlow.getState().applyProgress({
      stage: 'verifying',
      received: 1_000_000,
      total: 1_000_000,
    })
    expect(useUpdateFlow.getState().phase).toBe('preparing')
    expectNoPendingTimers()
  })

  it('重新发起下载清理停滞计时器：新一轮下载不被旧计时器归零', async () => {
    vi.useFakeTimers()
    seedDownloading()
    // 播种取消离场态（落定路径之外的计时器残留竞态）：重新发起入口先行清理
    useUpdateFlow.setState({ phase: 'cancelled' })
    await expectNewRoundUnaffected()
  })

  it('下载成功就绪清理停滞计时器：就绪后新一轮下载不被旧计时器归零', async () => {
    vi.useFakeTimers()
    const gate = inFlightDownload()
    void useUpdateFlow.getState().startDownload('0.1.6')
    await vi.advanceTimersByTimeAsync(0)
    seedDownloading()
    // t=1000 处字节收齐进入校验准备，下载命令随即成功返回
    vi.advanceTimersByTime(500)
    useUpdateFlow.getState().applyProgress({
      stage: 'verifying',
      received: 1_000_000,
      total: 1_000_000,
    })
    gate.resolve({ version: '0.1.6' })
    await vi.advanceTimersByTimeAsync(0)
    // 最短可见 2 秒后落就绪（t=3000，早于旧触发点 5500）
    await vi.advanceTimersByTimeAsync(2000)
    expect(useUpdateFlow.getState().phase).toBe('ready')
    expectNoPendingTimers()

    await expectNewRoundUnaffected()
  })

  it('非下载态收到事件不启动停滞计时器：状态不被扰动', () => {
    vi.useFakeTimers()
    // 闲置态的迟到下载事件被忽略：字节不落库
    useUpdateFlow.getState().applyProgress({
      stage: 'downloading',
      received: 100,
      total: 1_000,
    })
    expect(useUpdateFlow.getState().phase).toBe('idle')
    expect(useUpdateFlow.getState().received).toBe(0)

    // 连接中只对齐基线，不起算停滞计时器：推进 6 秒无扰动
    useUpdateFlow.setState({ phase: 'connecting' })
    useUpdateFlow.getState().applyProgress({
      stage: 'connecting',
      received: 0,
      total: 1_000_000,
    })
    vi.advanceTimersByTime(6000)
    expect(useUpdateFlow.getState().phase).toBe('connecting')
    expect(useUpdateFlow.getState().received).toBe(0)
    expect(useUpdateFlow.getState().total).toBe(1_000_000)
    expect(useUpdateFlow.getState().speed).toBe(0)
  })
})

describe('useUpdateFlow：取消', () => {
  it('连接与下载区间可取消：发取消命令，CANCELLED 失败落已取消态', async () => {
    const gate = deferred<{ version: string }>()
    invokeMock.mockImplementation((cmd: string) => {
      if (cmd === 'download_update') return gate.promise
      if (cmd === 'cancel_update_download') return Promise.resolve(true)
      return Promise.resolve(undefined)
    })
    const run = useUpdateFlow.getState().startDownload('0.1.6')
    await flush()
    expect(useUpdateFlow.getState().phase).toBe('connecting')

    await useUpdateFlow.getState().cancelDownload()
    expect(invokeMock).toHaveBeenCalledWith('cancel_update_download')
    // 取消信号已发：取消期间阶段保持（等后端 CANCELLED 失败返回落地）
    expect(useUpdateFlow.getState().phase).toBe('connecting')

    // 模拟后端下载任务被取消：命令以 CANCELLED 失败
    gate.reject(ipcError('CANCELLED', 'cancelled'))
    await flush()
    expect(useUpdateFlow.getState().phase).toBe('cancelled')
    expect(useUpdateFlow.getState().speed).toBe(0)
    await run
  })

  it('取消命令返回 false（无在途下载的竞态）：直接落已取消态', async () => {
    const gate = inFlightDownload()
    invokeMock.mockImplementation((cmd: string) => {
      if (cmd === 'download_update') return gate.promise
      if (cmd === 'cancel_update_download') return Promise.resolve(false)
      return Promise.resolve(undefined)
    })
    const run = useUpdateFlow.getState().startDownload('0.1.6')
    await flush()
    await useUpdateFlow.getState().cancelDownload()
    expect(useUpdateFlow.getState().phase).toBe('cancelled')
    gate.reject(ipcError('CANCELLED'))
    await run
  })

  it('校验准备区间不可取消：不发取消命令', async () => {
    useUpdateFlow.setState({ phase: 'preparing' })
    await useUpdateFlow.getState().cancelDownload()
    expect(invokeMock).not.toHaveBeenCalledWith('cancel_update_download')
    expect(useUpdateFlow.getState().phase).toBe('preparing')
  })
})

describe('useUpdateFlow：失败与重试', () => {
  it('下载失败（未进入校验）：落 failed_download 并统一上报', async () => {
    invokeMock.mockRejectedValue(ipcError('UPDATE_SOURCE_RETRIES_EXHAUSTED', 'network down'))
    await useUpdateFlow.getState().startDownload('0.1.6')
    expect(useUpdateFlow.getState().phase).toBe('failed_download')
    expect(toast.error).toHaveBeenCalled()
  })

  it('校验失败（verifying 已到达）：落 failed_verify', async () => {
    vi.useFakeTimers()
    const gate = inFlightDownload()
    const run = useUpdateFlow.getState().startDownload('0.1.6')
    await vi.advanceTimersByTimeAsync(0)
    useUpdateFlow.getState().applyProgress({ stage: 'verifying', received: 1_000, total: 1_000 })
    gate.reject(ipcError('UPDATE_CHECKSUM_MISMATCH', 'sha256 mismatch'))
    await vi.advanceTimersByTimeAsync(0)
    expect(useUpdateFlow.getState().phase).toBe('failed_verify')
    expect(toast.error).toHaveBeenCalled()
    await run
  })

  it('失败重试与取消后重新下载：沿用目标版本重新进入连接中', async () => {
    invokeMock.mockRejectedValueOnce(ipcError('UPDATE_SOURCE_RETRIES_EXHAUSTED', 'network down'))
    await useUpdateFlow.getState().startDownload('0.1.6')
    expect(useUpdateFlow.getState().phase).toBe('failed_download')

    // 下载失败重试：沿用上次目标版本
    const retryGate = deferred<{ version: string }>()
    invokeMock.mockImplementation((cmd: string) =>
      cmd === 'download_update' ? retryGate.promise : Promise.resolve(undefined),
    )
    const retryRun = useUpdateFlow.getState().startDownload()
    await flush()
    expect(useUpdateFlow.getState().phase).toBe('connecting')
    expect(useUpdateFlow.getState().targetVersion).toBe('0.1.6')
    retryGate.reject(ipcError('CANCELLED'))
    await retryRun

    // 回滚方向重试：目标版本取回滚清单版本
    useUpdateFlow.setState({ phase: 'failed_download', targetVersion: '0.0.9' })
    const rollbackGate = deferred<{ version: string }>()
    invokeMock.mockImplementation((cmd: string) =>
      cmd === 'download_update' ? rollbackGate.promise : Promise.resolve(undefined),
    )
    const rollbackRun = useUpdateFlow.getState().startDownload()
    await flush()
    expect(useUpdateFlow.getState().targetVersion).toBe('0.0.9')
    expect(useUpdateFlow.getState().phase).toBe('connecting')
    rollbackGate.reject(ipcError('CANCELLED'))
    await rollbackRun
  })

  it('流程重置：清理事件订阅、字段全部回初始，下次下载重新订阅', async () => {
    const unlisten = vi.fn()
    listenMock.mockResolvedValue(unlisten)
    const gate = inFlightDownload()
    const run = useUpdateFlow.getState().startDownload('0.1.6')
    await flush()
    useUpdateFlow.setState({ received: 123, total: 456, speed: 789 })
    useUpdateFlow.getState().reset()
    expect(unlisten).toHaveBeenCalledTimes(1)
    expect(useUpdateFlow.getState().phase).toBe('idle')
    expect(useUpdateFlow.getState().received).toBe(0)
    expect(useUpdateFlow.getState().total).toBe(0)
    expect(useUpdateFlow.getState().speed).toBe(0)
    expect(useUpdateFlow.getState().targetVersion).toBeNull()
    expect(useUpdateFlow.getState().stagedVersion).toBeNull()

    // 重置后再次下载：重新建立订阅（不等待在途下载）
    void useUpdateFlow.getState().startDownload('0.1.6')
    await flush()
    expect(listenMock).toHaveBeenCalledTimes(2)
    gate.reject(ipcError('CANCELLED'))
    await flush()
    await run
  })
})

describe('useUpdateFlow：就绪与等待重启', () => {
  it('postponeReady：清弹窗请求并落等待重启态', () => {
    useUpdateFlow.setState({ phase: 'ready', stagedVersion: '0.1.6' })
    useUpdatePromptStore.getState().show({ version: '0.1.6' })
    useUpdateFlow.getState().postponeReady()
    expect(useUpdateFlow.getState().phase).toBe('ready_waiting')
    expect(useUpdatePromptStore.getState().pending).toBeNull()
  })

  it('reopenReadyDialog：等待重启态重新请求就绪弹窗（沿用就绪包版本）', () => {
    useUpdateFlow.setState({ phase: 'ready_waiting', stagedVersion: '0.1.6' })
    useUpdateFlow.getState().reopenReadyDialog()
    expect(useUpdateFlow.getState().phase).toBe('ready')
    expect(useUpdatePromptStore.getState().pending).toMatchObject({ version: '0.1.6' })
  })

  it('markReady：boot 续接就绪包与状态机对齐（弹窗请求由扫场发出）', () => {
    useUpdateFlow.getState().markReady('0.1.4')
    expect(useUpdateFlow.getState().phase).toBe('ready')
    expect(useUpdateFlow.getState().stagedVersion).toBe('0.1.4')
  })

  it('就绪弹窗在场（ready）：检查直接忽略，IPC 不发起（检查不会让弹窗失去落点）', async () => {
    useUpdateFlow.setState({ phase: 'ready', stagedVersion: '0.1.6' })
    await useUpdateFlow.getState().checkUpdates()
    expect(invokeMock).not.toHaveBeenCalledWith('check_updates')
    expect(useUpdateFlow.getState().phase).toBe('ready')
  })

  it('等待重启横幅在场：非新版结果只弹反馈 toast，phase 与回滚标志保持不变', async () => {
    useUpdateFlow.setState({
      phase: 'ready_waiting',
      stagedVersion: '0.1.6',
      availableVersion: '0.1.6',
      availableIsDowngrade: true,
    })
    invokeMock.mockResolvedValue({ status: 'up_to_date', latestVersion: '0.9.3', notes: null })
    await useUpdateFlow.getState().checkUpdates()
    expect(toast.success).toHaveBeenCalledWith('当前已是最新版本')
    expect(useUpdateFlow.getState().phase).toBe('ready_waiting')
    expect(useUpdateFlow.getState().availableIsDowngrade).toBe(true)
    expect(useUpdateFlow.getState().availableVersion).toBe('0.1.6')

    invokeMock.mockResolvedValue({ status: 'unreachable', latestVersion: null, notes: null })
    await useUpdateFlow.getState().checkUpdates()
    expect(toast.error).toHaveBeenCalledWith('更新源不可达，请检查目录或网络')
    expect(useUpdateFlow.getState().phase).toBe('ready_waiting')
    expect(useUpdateFlow.getState().availableIsDowngrade).toBe(true)
  })

  it('等待重启横幅在场：检查 IPC 抛错统一上报并收束回等待重启（重开弹窗入口不丢）', async () => {
    useUpdateFlow.setState({ phase: 'ready_waiting', stagedVersion: '0.1.6' })
    invokeMock.mockRejectedValue(ipcError('INTERNAL'))
    await useUpdateFlow.getState().checkUpdates()
    expect(toast.error).toHaveBeenCalled()
    expect(useUpdateFlow.getState().phase).toBe('ready_waiting')
    expect(useUpdateFlow.getState().stagedVersion).toBe('0.1.6')
  })

  it('等待重启横幅在场：发现新版照旧接续下载', async () => {
    useUpdateFlow.setState({ phase: 'ready_waiting', stagedVersion: '0.1.4' })
    const downloadGate = deferred<{ version: string }>()
    invokeMock.mockImplementation((cmd: string) => {
      if (cmd === 'check_updates') {
        return Promise.resolve({ status: 'newer_available', latestVersion: '0.1.6', notes: null })
      }
      if (cmd === 'download_update') return downloadGate.promise
      return Promise.resolve(undefined)
    })
    await useUpdateFlow.getState().checkUpdates()
    await flush()
    expect(useUpdateFlow.getState().phase).toBe('connecting')
    expect(invokeMock).toHaveBeenCalledWith('download_update')
    downloadGate.reject(ipcError('CANCELLED'))
    await flush()
  })
})

describe('useUpdateFlow：确认安装（链路不变）', () => {
  it('confirmInstall：暂存安装请求后全量收尾再 ack 放行退出（不干等闸门超时）', async () => {
    useUpdateFlow.setState({ phase: 'ready', stagedVersion: '0.1.6' })
    useUpdatePromptStore.getState().show({ version: '0.1.6' })
    // 命令与收尾按发生顺序记入同一时间线：收尾必须夹在暂存与 ack 之间
    const timeline: string[] = []
    invokeMock.mockImplementation(async (cmd: string) => {
      timeline.push(cmd)
    })
    const unregister = registerExitFlusher('update-flow-test', () => {
      timeline.push('flush')
    })
    try {
      await useUpdateFlow.getState().confirmInstall()
    } finally {
      unregister()
    }
    expect(invokeMock).toHaveBeenCalledWith('install_update', { version: '0.1.6' })
    expect(timeline).toEqual(['install_update', 'flush', 'app.ready_to_exit'])
    // 成功路径进程即将退出：installing_exit 保持锁定（无盲等定时器）
    expect(useUpdateFlow.getState().phase).toBe('installing_exit')
  })

  it('confirmInstall：ack 失败只上报，安装锁定保持（闸门超时兜底放行）', async () => {
    useUpdateFlow.setState({ phase: 'ready', stagedVersion: '0.1.6' })
    useUpdatePromptStore.getState().show({ version: '0.1.6' })
    invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === 'app.ready_to_exit') {
        throw ipcError('INTERNAL', 'ack failed')
      }
    })
    await useUpdateFlow.getState().confirmInstall()
    expect(toast.error).toHaveBeenCalled()
    expect(useUpdateFlow.getState().phase).toBe('installing_exit')
  })

  it('confirmInstall 失败：上报并回就绪态恢复可重试，不收尾不 ack', async () => {
    useUpdateFlow.setState({ phase: 'ready', stagedVersion: '0.1.6' })
    useUpdatePromptStore.getState().show({ version: '0.1.6' })
    invokeMock.mockRejectedValue(ipcError('UPDATE_INSTALL_FAILED', 'staged installer missing'))
    const flusher = vi.fn()
    const unregister = registerExitFlusher('update-flow-test', flusher)
    try {
      await useUpdateFlow.getState().confirmInstall()
    } finally {
      unregister()
    }
    expect(toast.error).toHaveBeenCalled()
    expect(useUpdateFlow.getState().phase).toBe('ready')
    // 安装请求未暂存、闸门未 arm：不收尾、不 ack
    expect(flusher).not.toHaveBeenCalled()
    expect(invokeMock).not.toHaveBeenCalledWith('app.ready_to_exit')
  })

  it('confirmInstall 无就绪包请求时不动作（纯视图依赖请求通道）', async () => {
    await useUpdateFlow.getState().confirmInstall()
    expect(invokeMock).not.toHaveBeenCalledWith('install_update', expect.anything())
  })
})

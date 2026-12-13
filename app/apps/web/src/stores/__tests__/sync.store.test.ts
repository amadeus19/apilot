import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'

import { useSettingsStore } from '../settings.store'
import { useSyncWizardStore, type ServiceRunState, type SyncServiceMeta } from '../sync.store'
import { useTabsStore, type TabMeta } from '../tabs.store'
import type { DiffOutcome } from '@/features/sync/diff-contract'
import { SYNC_PARALLEL_FETCH_DEFAULT_CONCURRENCY } from '@/lib/settings-schema'

// sync-api 模块桩：IPC 不可直连（测试环境），编排逻辑是本测试对象
const syncFetch = vi.fn()
const syncFetchCancel = vi.fn()
const syncDiff = vi.fn()
const syncApply = vi.fn()
vi.mock('@/features/sync/sync-api', () => ({
  syncFetch: (...args: unknown[]) => syncFetch(...args),
  syncFetchCancel: (...args: unknown[]) => syncFetchCancel(...args),
  syncDiff: (...args: unknown[]) => syncDiff(...args),
  syncApply: (...args: unknown[]) => syncApply(...args),
  syncKeys: {
    lastSynced: (workspaceId: string) => ['sync.last_synced', workspaceId],
    lastSyncedPrefix: ['sync.last_synced'],
  },
}))

// 严格 flush 桩（applyAll 的落盘前置通道）：默认立即兑现，专项用例再覆盖
const flushEndpointDraftForApply = vi.fn()
vi.mock('@/services/exit-flush', () => ({
  flushEndpointDraftForApply: (...args: unknown[]) => flushEndpointDraftForApply(...args),
}))

function diffOf(serviceId: string, added: number, changed: number, removed: number): DiffOutcome {
  return {
    serviceId,
    generation: 2,
    summary: { added, changed, removed, unchanged: 1 },
    diffs: [],
  }
}

const SERVICES: SyncServiceMeta[] = [
  { id: 's1', name: '服务一', docUrl: 'http://a' },
  { id: 's2', name: '服务二', docUrl: 'http://b' },
]

function reset() {
  useSyncWizardStore.getState().closeWizard()
  vi.clearAllMocks()
  flushEndpointDraftForApply.mockResolvedValue(undefined)
  useSyncWizardStore.setState({ applyEpochs: {} })
}

describe('同步向导状态机', () => {
  beforeEach(reset)

  it('open/close：close 全量重置并取消进行中的拉取', async () => {
    const store = useSyncWizardStore.getState()
    store.openWizard()
    expect(useSyncWizardStore.getState().open).toBe(true)
    useSyncWizardStore.setState({
      runs: { s1: { status: 'fetching' }, s2: { status: 'ok' } },
      phase: 'running',
    })
    useSyncWizardStore.getState().closeWizard()
    const state = useSyncWizardStore.getState()
    expect(state.open).toBe(false)
    expect(state.phase).toBe('select')
    expect(state.runs).toEqual({})
    expect(state.lastSummary).toBeNull()
    // 只有进行中（fetching）的服务被取消
    expect(syncFetchCancel).toHaveBeenCalledTimes(1)
    expect(syncFetchCancel).toHaveBeenCalledWith('s1')
  })

  it('startSync：逐服务拉取→对比，失败即跳过不影响其他', async () => {
    syncFetch.mockImplementation((serviceId: string) => {
      if (serviceId === 's1') return Promise.reject(new Error('unreachable'))
      return Promise.resolve({})
    })
    syncDiff.mockResolvedValue(diffOf('s2', 1, 0, 0))

    useSyncWizardStore.getState().openWizard()
    useSyncWizardStore.getState().setSelected(['s1', 's2'])
    await useSyncWizardStore.getState().startSync(SERVICES)

    const state = useSyncWizardStore.getState()
    expect(state.phase).toBe('compare')
    expect(state.runs.s1!.status).toBe('skipped')
    expect(state.runs.s1!.errorMessage).toBe('unreachable')
    expect(state.runs.s2!.status).toBe('ok')
    expect(state.runs.s2!.diff?.summary.added).toBe(1)
    // 运行起止时间戳随行落定（活动面板读秒与「完成 · Ns」的数据面）
    expect(typeof state.runs.s2!.startedAt).toBe('number')
    expect(typeof state.runs.s2!.durationMs).toBe('number')
    // 未勾选服务零调用（服务选择子集输入）
    expect(syncFetch).toHaveBeenCalledTimes(2)
  })

  it('startSync：全不选中直接返回（零 IPC）', async () => {
    await useSyncWizardStore.getState().startSync(SERVICES)
    expect(syncFetch).not.toHaveBeenCalled()
    expect(useSyncWizardStore.getState().phase).toBe('select')
  })

  it('startSync：串联拉取——后一服务在前一落定前不发起', async () => {
    let resolveS1: (value: unknown) => void = () => {}
    syncFetch.mockImplementation((serviceId: string) => {
      if (serviceId === 's1')
        return new Promise((resolve) => {
          resolveS1 = resolve
        })
      return Promise.resolve({})
    })
    syncDiff.mockImplementation((serviceId: string) => Promise.resolve(diffOf(serviceId, 0, 0, 0)))

    useSyncWizardStore.getState().openWizard()
    useSyncWizardStore.getState().setSelected(['s1', 's2'])
    const syncing = useSyncWizardStore.getState().startSync(SERVICES)

    // s1 挂起期间 s2 保持排队（并行编排会立即并发发起）
    await Promise.resolve()
    expect(syncFetch).toHaveBeenCalledTimes(1)
    expect(useSyncWizardStore.getState().runs.s2!.status).toBe('queued')

    resolveS1({})
    await syncing
    expect(syncFetch).toHaveBeenCalledTimes(2)
    expect(useSyncWizardStore.getState().phase).toBe('compare')
  })

  it('startSync：串行调度绕过排队期间被跳过的服务，其余照常进确认段', async () => {
    const THREE: SyncServiceMeta[] = [...SERVICES, { id: 's3', name: '服务三', docUrl: 'http://c' }]
    let resolveS1: (value: unknown) => void = () => {}
    syncFetch.mockImplementation((serviceId: string) => {
      if (serviceId === 's1')
        return new Promise((resolve) => {
          resolveS1 = resolve
        })
      return Promise.resolve({})
    })
    syncDiff.mockImplementation((serviceId: string) => Promise.resolve(diffOf(serviceId, 0, 0, 0)))

    useSyncWizardStore.getState().openWizard()
    useSyncWizardStore.getState().setSelected(['s1', 's2', 's3'])
    const syncing = useSyncWizardStore.getState().startSync(THREE)

    // s1 拉取期间把排队中的 s2 跳过（直接落定，不发任何 IPC）
    await Promise.resolve()
    expect(useSyncWizardStore.getState().runs.s2?.status).toBe('queued')
    useSyncWizardStore.getState().skipService('s2')
    expect(useSyncWizardStore.getState().runs.s2).toMatchObject({
      status: 'skipped',
      skipSource: 'skipped',
    })

    resolveS1({})
    await syncing
    // s2 被调度绕过不发起（拉取只落在 s1 / s3），s3 照常完成，全部落定进确认段
    expect(syncFetch.mock.calls.map((call) => call[0])).toEqual(['s1', 's3'])
    expect(useSyncWizardStore.getState().runs.s3?.status).toBe('ok')
    expect(useSyncWizardStore.getState().phase).toBe('compare')
  })

  it('startSync：运行中关闭向导——排队服务不再发起、phase 不被切到确认段', async () => {
    let resolveS1: (value: unknown) => void = () => {}
    syncFetch.mockImplementation((serviceId: string) => {
      if (serviceId === 's1')
        return new Promise((resolve) => {
          resolveS1 = resolve
        })
      return Promise.resolve({})
    })
    syncDiff.mockImplementation((serviceId: string) => Promise.resolve(diffOf(serviceId, 0, 0, 0)))

    useSyncWizardStore.getState().openWizard()
    useSyncWizardStore.getState().setSelected(['s1', 's2'])
    const syncing = useSyncWizardStore.getState().startSync(SERVICES)

    // s1 拉取中关闭＝放弃：取消信号发出、本地态全量重置
    useSyncWizardStore.getState().closeWizard()
    expect(syncFetchCancel).toHaveBeenCalledWith('s1')
    expect(useSyncWizardStore.getState().phase).toBe('select')

    resolveS1({})
    await syncing
    // s2 排队未发起（放弃即停）；关闭后不被残留编排切到 compare
    expect(syncFetch).toHaveBeenCalledTimes(1)
    expect(useSyncWizardStore.getState().phase).toBe('select')
    expect(useSyncWizardStore.getState().open).toBe(false)
  })

  it('关闭后立即重开新会话：旧会话在途拉取的结果不写入新会话', async () => {
    let resolveS1: (value: unknown) => void = () => {}
    syncFetch.mockImplementation((serviceId: string) => {
      if (serviceId === 's1')
        return new Promise((resolve) => {
          resolveS1 = resolve
        })
      return Promise.resolve({})
    })
    syncDiff.mockImplementation((serviceId: string) => Promise.resolve(diffOf(serviceId, 1, 0, 0)))

    // 会话一：s1 拉取挂起
    useSyncWizardStore.getState().openWizard()
    useSyncWizardStore.getState().setSelected(['s1'])
    const first = useSyncWizardStore.getState().startSync(SERVICES)
    await Promise.resolve()

    // 关闭并立即重开新会话（只选 s2），新会话正常完成
    useSyncWizardStore.getState().closeWizard()
    useSyncWizardStore.getState().openWizard()
    useSyncWizardStore.getState().setSelected(['s2'])
    await useSyncWizardStore.getState().startSync(SERVICES)

    // 旧会话的在途拉取此刻落定：不得复活其运行态 / 覆盖新会话
    resolveS1({})
    await first
    const state = useSyncWizardStore.getState()
    expect(state.phase).toBe('compare')
    expect(state.runs.s1).toBeUndefined()
    expect(state.runs.s2?.status).toBe('ok')
  })

  it('重开竞态：关闭后立即重开并重拉同一服务——新拉取等旧任务退出后再发起', async () => {
    let resolveOld: (value: unknown) => void = () => {}
    let fetchCalls = 0
    syncFetch.mockImplementation(() => {
      fetchCalls += 1
      // 第一次＝旧会话的在途拉取（挂起，由测试落定）；之后＝新会话的拉取（立即成功）
      if (fetchCalls === 1) {
        return new Promise((resolve) => {
          resolveOld = resolve
        })
      }
      return Promise.resolve({})
    })
    syncDiff.mockResolvedValue(diffOf('s1', 1, 0, 0))

    // 会话一：s1 拉取挂起后关闭向导（只发取消信号、不等旧任务退出）
    useSyncWizardStore.getState().openWizard()
    useSyncWizardStore.getState().setSelected(['s1'])
    void useSyncWizardStore.getState().startSync(SERVICES)
    await Promise.resolve()
    useSyncWizardStore.getState().closeWizard()

    // 会话二：立即重开并对同一服务开始同步——等待期间新拉取不发起（不撞在途旧任务）
    useSyncWizardStore.getState().openWizard()
    useSyncWizardStore.getState().setSelected(['s1'])
    const second = useSyncWizardStore.getState().startSync(SERVICES)
    await Promise.resolve()
    expect(syncFetch).toHaveBeenCalledTimes(1)
    expect(useSyncWizardStore.getState().runs.s1?.status).toBe('queued')

    // 旧任务退出后新拉取才发起，正常完成进确认段（行内无「同名任务已在运行」）
    resolveOld({})
    await second
    expect(syncFetch).toHaveBeenCalledTimes(2)
    expect(useSyncWizardStore.getState().runs.s1?.status).toBe('ok')
    expect(useSyncWizardStore.getState().phase).toBe('compare')
  })

  it('重开竞态：旧任务超等待上限未退出时新拉取照常发起，错误如实显示', async () => {
    let resolveOld: (value: unknown) => void = () => {}
    let fetchCalls = 0
    syncFetch.mockImplementation(() => {
      fetchCalls += 1
      if (fetchCalls === 1) {
        return new Promise((resolve) => {
          resolveOld = resolve
        })
      }
      // 新会话拉取发起后如实失败（旧任务仍占用同键的形态）
      return Promise.reject(new Error('同名任务已在运行'))
    })

    // 会话一：s1 拉取此后永不退出，关闭向导
    useSyncWizardStore.getState().openWizard()
    useSyncWizardStore.getState().setSelected(['s1'])
    void useSyncWizardStore.getState().startSync(SERVICES)
    await Promise.resolve()
    useSyncWizardStore.getState().closeWizard()

    vi.useFakeTimers()
    try {
      useSyncWizardStore.getState().openWizard()
      useSyncWizardStore.getState().setSelected(['s1'])
      const second = useSyncWizardStore.getState().startSync(SERVICES)
      // 等待上限内不发起
      await vi.advanceTimersByTimeAsync(1999)
      expect(syncFetch).toHaveBeenCalledTimes(1)

      // 超过上限照常发起：拉取失败如实落到行内（不伪装成功）
      await vi.advanceTimersByTimeAsync(100)
      expect(syncFetch).toHaveBeenCalledTimes(2)
      expect(useSyncWizardStore.getState().runs.s1).toMatchObject({
        status: 'skipped',
        errorMessage: '同名任务已在运行',
      })
      await second
      expect(useSyncWizardStore.getState().phase).toBe('compare')
    } finally {
      // 旧任务此后退出（解除在途登记，不外溢到后续用例）
      resolveOld({})
      vi.useRealTimers()
    }
    await Promise.resolve()
  })

  it('applyAll：按勾选键集应用拉取成功的服务并聚合摘要', async () => {
    syncApply.mockResolvedValue({
      added: 1,
      changed: 0,
      removed: 0,
      unchanged: 0,
      removedKeys: [],
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: {
        s1: { status: 'ok', diff: diffOf('s1', 1, 0, 0) },
        s2: { status: 'skipped', errorMessage: 'x' },
      },
    })

    const summary = await useSyncWizardStore.getState().applyAll({
      s1: ['GET /users', 'GET /orders'],
      s2: ['GET /x'],
    })
    // 键集随行传递（接口粒度勾选），跳过服务不产生应用调用
    expect(syncApply).toHaveBeenCalledTimes(1)
    expect(syncApply).toHaveBeenCalledWith('s1', ['GET /users', 'GET /orders'])
    expect(summary).toEqual({
      added: 1,
      changed: 0,
      removed: 0,
      unchanged: 0,
    })
    const state = useSyncWizardStore.getState()
    expect(state.phase).toBe('done')
    expect(state.lastSummary).toEqual(summary)
  })

  it('applyAll：勾选集为空的服务跳过（无勾选行不写不调用）', async () => {
    syncApply.mockResolvedValue({
      added: 0,
      changed: 0,
      removed: 0,
      unchanged: 0,
      removedKeys: [],
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: {
        s1: { status: 'ok', diff: diffOf('s1', 1, 0, 0) },
        s2: { status: 'ok', diff: diffOf('s2', 1, 0, 0) },
      },
    })

    await useSyncWizardStore.getState().applyAll({ s1: [], s2: ['GET /users'] })
    expect(syncApply).toHaveBeenCalledTimes(1)
    expect(syncApply).toHaveBeenCalledWith('s2', ['GET /users'])
  })

  it('applyAll：注入 queryClient 时每服务应用成功即失效其用户数据与文档查询前缀', async () => {
    syncApply.mockResolvedValue({
      added: 1,
      changed: 0,
      removed: 0,
      unchanged: 0,
      removedKeys: [],
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: {
        s1: { status: 'ok', diff: diffOf('s1', 1, 0, 0) },
        s2: { status: 'ok', diff: diffOf('s2', 1, 0, 0) },
        s3: { status: 'skipped', errorMessage: 'x' },
      },
    })
    const queryClient = new QueryClient()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    await useSyncWizardStore
      .getState()
      .applyAll({ s1: ['GET /users'], s2: ['GET /users'], s3: ['GET /x'] }, queryClient)

    // 每个成功应用的服务各失效两个前缀（用户数据 + 接口文档），跳过的服务不失效；
    // 全部应用后统一失效树面（工作空间根前缀）与「上次同步」（头部时间随全量应用推进）
    expect(invalidate).toHaveBeenCalledTimes(6)
    expect(invalidate).toHaveBeenNthCalledWith(1, { queryKey: ['user-data', 's1'] })
    expect(invalidate).toHaveBeenNthCalledWith(2, { queryKey: ['endpoint-doc', 's1'] })
    expect(invalidate).toHaveBeenNthCalledWith(3, { queryKey: ['user-data', 's2'] })
    expect(invalidate).toHaveBeenNthCalledWith(4, { queryKey: ['endpoint-doc', 's2'] })
    expect(invalidate).toHaveBeenNthCalledWith(5, { queryKey: ['workspaces'] })
    expect(invalidate).toHaveBeenNthCalledWith(6, { queryKey: ['sync.last_synced'] })
  })

  it('applyAll：未注入 queryClient 时照常应用（失效面由调用方豁免）', async () => {
    syncApply.mockResolvedValue({
      added: 0,
      changed: 0,
      removed: 0,
      unchanged: 0,
      removedKeys: [],
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: { s1: { status: 'ok', diff: diffOf('s1', 0, 0, 0) } },
    })

    const summary = await useSyncWizardStore.getState().applyAll({ s1: ['GET /users'] })
    expect(syncApply).toHaveBeenCalledTimes(1)
    expect(summary.unchanged).toBe(0)
  })

  it('applyAll：首个服务落库前先严格 flush 草稿写通道', async () => {
    const order: string[] = []
    let resolveFlush: () => void = () => {}
    flushEndpointDraftForApply.mockImplementation(async () => {
      order.push('flush-started')
      await new Promise<void>((resolve) => {
        resolveFlush = resolve
      })
      order.push('flush-done')
    })
    syncApply.mockImplementation(async () => {
      order.push('apply')
      return { added: 0, changed: 0, removed: 0, unchanged: 0, removedKeys: [] }
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: { s1: { status: 'ok', diff: diffOf('s1', 0, 0, 0) } },
    })

    const applying = useSyncWizardStore.getState().applyAll({ s1: ['GET /users'] })
    // flush 挂起期间不发起任何服务落库
    expect(flushEndpointDraftForApply).toHaveBeenCalledTimes(1)
    expect(syncApply).not.toHaveBeenCalled()
    resolveFlush()
    await applying
    expect(order).toEqual(['flush-started', 'flush-done', 'apply'])
    expect(useSyncWizardStore.getState().phase).toBe('done')
  })

  it('applyAll：flush 失败即中止应用（syncApply 零调用、applying 复位、错误上抛、留在对比段）', async () => {
    flushEndpointDraftForApply.mockRejectedValue(new Error('草稿落盘失败，已中止同步应用'))
    syncApply.mockResolvedValue({
      added: 0,
      changed: 0,
      removed: 0,
      unchanged: 0,
      removedKeys: [],
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: { s1: { status: 'ok', diff: diffOf('s1', 0, 0, 0) } },
    })

    await expect(useSyncWizardStore.getState().applyAll({ s1: ['GET /users'] })).rejects.toThrow(
      '草稿落盘失败',
    )
    expect(syncApply).not.toHaveBeenCalled()
    const state = useSyncWizardStore.getState()
    expect(state.applying).toBe(false)
    expect(state.phase).toBe('compare')
  })

  it('applyAll：服务应用成功后递增其应用代次（失败服务不递增，跨向导会话单调保留）', async () => {
    useSyncWizardStore.setState({ applyEpochs: {} })
    syncApply.mockImplementation((serviceId: string) => {
      if (serviceId === 's1') return Promise.reject(new Error('apply failed'))
      return Promise.resolve({
        added: 0,
        changed: 0,
        removed: 0,
        unchanged: 0,
        removedKeys: [],
      })
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: {
        s1: { status: 'ok', diff: diffOf('s1', 0, 0, 0) },
        s2: { status: 'ok', diff: diffOf('s2', 0, 0, 0) },
      },
    })

    // s2 先落定成功（代次递增），s1 失败（异常上抛、代次不动）
    await expect(
      useSyncWizardStore.getState().applyAll({ s2: ['GET /b'], s1: ['GET /a'] }),
    ).rejects.toThrow('apply failed')
    expect(useSyncWizardStore.getState().applyEpochs).toEqual({ s2: 1 })

    // 代次跨向导会话保留（closeWizard 不重置）：下一轮应用继续单调递增
    useSyncWizardStore.getState().closeWizard()
    syncApply.mockResolvedValue({
      added: 0,
      changed: 0,
      removed: 0,
      unchanged: 0,
      removedKeys: [],
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: { s2: { status: 'ok', diff: diffOf('s2', 0, 0, 0) } },
    })
    await useSyncWizardStore.getState().applyAll({ s2: ['GET /b'] })
    expect(useSyncWizardStore.getState().applyEpochs).toEqual({ s2: 2 })
  })

  it('retryService：重走拉取→对比，成功转 ok 带 diff', async () => {
    syncFetch.mockResolvedValue({})
    syncDiff.mockResolvedValue(diffOf('s1', 2, 0, 0))
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: { s1: { status: 'skipped', errorMessage: 'unreachable' } },
    })

    await useSyncWizardStore.getState().retryService('s1')
    const state = useSyncWizardStore.getState()
    expect(state.runs.s1!.status).toBe('ok')
    expect(state.runs.s1!.diff?.summary.added).toBe(2)
    expect(state.runs.s1!.errorMessage).toBeUndefined()
    // 确认段不因单服务重试切换（phase 恒 compare）
    expect(state.phase).toBe('compare')
  })

  it('retryService：失败回 skipped（行内刷新错误）；进行中重入忽略', async () => {
    syncFetch.mockRejectedValue(new Error('timeout'))
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: { s1: { status: 'skipped', errorMessage: 'old' } },
    })

    await useSyncWizardStore.getState().retryService('s1')
    expect(useSyncWizardStore.getState().runs.s1).toMatchObject({
      status: 'skipped',
      errorMessage: 'timeout',
    })

    // fetching / diffing 态的重入直接忽略（零 IPC）
    useSyncWizardStore.setState({
      runs: { s1: { status: 'fetching' } },
    })
    await useSyncWizardStore.getState().retryService('s1')
    expect(syncFetch).toHaveBeenCalledTimes(1)
  })

  it('cancelService：仅对拉取中的服务发取消（幂等门槛，不关向导）', () => {
    useSyncWizardStore.setState({
      phase: 'running',
      runs: {
        s1: { status: 'fetching' },
        s2: { status: 'ok' },
      },
    })
    useSyncWizardStore.getState().cancelService('s1')
    expect(syncFetchCancel).toHaveBeenCalledTimes(1)
    expect(syncFetchCancel).toHaveBeenCalledWith('s1')
    // 非拉取中（ok / queued / diffing）与无运行态的服务不发取消；排队行的
    // 行内动作是跳过（skipService 承接），不占用取消链路
    useSyncWizardStore.getState().cancelService('s2')
    useSyncWizardStore.getState().cancelService('missing')
    expect(syncFetchCancel).toHaveBeenCalledTimes(1)
    // 取消不重置会话（区别于关闭向导的全量重置）
    expect(useSyncWizardStore.getState().phase).toBe('running')
  })

  it('skipService：排队行跳过直接落为中性的「已跳过」（不发拉取与取消 IPC）', () => {
    useSyncWizardStore.setState({
      phase: 'running',
      runs: { s1: { status: 'queued' }, s2: { status: 'fetching' } },
    })
    useSyncWizardStore.getState().skipService('s1')
    // 落定为中性「已跳过」（与取消同一条落定路径，可重试），无错误文案，
    // 来源标记为用户跳过（skipSource 只在用户取消拉取时为 'cancelled'）
    expect(useSyncWizardStore.getState().runs.s1).toMatchObject({
      status: 'skipped',
      skipSource: 'skipped',
    })
    expect(useSyncWizardStore.getState().runs.s1!.errorMessage).toBeUndefined()
    // 不发任何拉取与取消 IPC
    expect(syncFetch).not.toHaveBeenCalled()
    expect(syncFetchCancel).not.toHaveBeenCalled()

    // 仅排队行可跳过：进行中与无运行态的服务一律忽略
    useSyncWizardStore.getState().skipService('s2')
    useSyncWizardStore.getState().skipService('missing')
    expect(useSyncWizardStore.getState().runs.s2?.status).toBe('fetching')
    expect(syncFetch).not.toHaveBeenCalled()
    expect(syncFetchCancel).not.toHaveBeenCalled()
  })

  it('skipService：跳过落定的行可经 retryService 重试成功', async () => {
    syncFetch.mockResolvedValue({})
    syncDiff.mockResolvedValue(diffOf('s1', 2, 0, 0))
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: { s1: { status: 'skipped', skipSource: 'skipped' } },
    })

    await useSyncWizardStore.getState().retryService('s1')
    // 重试进入拉取时清中性落定来源（成功后行内不残留）
    expect(useSyncWizardStore.getState().runs.s1).toMatchObject({ status: 'ok' })
    expect(useSyncWizardStore.getState().runs.s1!.skipSource).toBeUndefined()
    expect(useSyncWizardStore.getState().phase).toBe('compare')
  })

  it('拉取取消落定：CANCELLED 转中性「已取消」态（可重试，重试清标记）', async () => {
    syncFetch.mockRejectedValueOnce({ code: 'CANCELLED', message: 'fetch cancelled' })
    syncFetch.mockResolvedValueOnce({})
    syncDiff.mockResolvedValue(diffOf('s1', 0, 0, 0))
    useSyncWizardStore.setState({
      phase: 'running',
      runs: { s1: { status: 'skipped', errorMessage: 'old' } },
    })

    await useSyncWizardStore.getState().retryService('s1')
    // CANCELLED 落地＝skipped＋用户取消来源＋无错误文案（中性呈现）
    expect(useSyncWizardStore.getState().runs.s1).toMatchObject({
      status: 'skipped',
      skipSource: 'cancelled',
    })
    expect(useSyncWizardStore.getState().runs.s1!.errorMessage).toBeUndefined()

    // 重试成功清取消来源
    await useSyncWizardStore.getState().retryService('s1')
    expect(useSyncWizardStore.getState().runs.s1).toMatchObject({ status: 'ok' })
    expect(useSyncWizardStore.getState().runs.s1!.skipSource).toBeUndefined()
  })

  it('toggleService 勾选序保持', () => {
    useSyncWizardStore.getState().toggleService('s2')
    useSyncWizardStore.getState().toggleService('s1')
    expect(useSyncWizardStore.getState().selectedServiceIds).toEqual(['s2', 's1'])
    useSyncWizardStore.getState().toggleService('s2')
    expect(useSyncWizardStore.getState().selectedServiceIds).toEqual(['s1'])
  })
})

// —— 并行拉取：设置开启后 startSync 走有界并行调度（上面 describe 钉串行基线）——

/** 默认并发档之外再排两个：足以观测「首批占满、落定补位」 */
const LIMIT = SYNC_PARALLEL_FETCH_DEFAULT_CONCURRENCY
const MANY: SyncServiceMeta[] = Array.from({ length: LIMIT + 2 }, (_, i) => ({
  id: `s${i + 1}`,
  name: `服务${i + 1}`,
  docUrl: `http://${i + 1}`,
}))
const MANY_IDS = MANY.map((s) => s.id)
/** 首批（占满并发上限）与排队部分 */
const FIRST_BATCH = MANY_IDS.slice(0, LIMIT)
const QUEUED = MANY_IDS.slice(LIMIT)

/** 微任务全部排空（落定 → 补位 → 下一个拉取发起都在微任务内完成） */
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/** 逐服务受控的拉取 / 对比桩：各自挂起在独立 deferred 上，测试按任意顺序
 *  与时机落定；未落定前该服务恒停在 fetching / diffing */
function controlledStages() {
  const fetchSettlers = new Map<string, (err?: unknown) => void>()
  const diffSettlers = new Map<string, () => void>()
  const started: string[] = []
  syncFetch.mockImplementation((serviceId: string) => {
    started.push(serviceId)
    return new Promise((resolve, reject) => {
      fetchSettlers.set(serviceId, (err) => (err === undefined ? resolve({}) : reject(err)))
    })
  })
  syncDiff.mockImplementation(
    (serviceId: string) =>
      new Promise((resolve) => {
        diffSettlers.set(serviceId, () => resolve(diffOf(serviceId, 0, 0, 0)))
      }),
  )
  return {
    started,
    finishFetch: (serviceId: string) => fetchSettlers.get(serviceId)?.(),
    failFetch: (serviceId: string, err: unknown) => fetchSettlers.get(serviceId)?.(err),
    finishDiff: (serviceId: string) => diffSettlers.get(serviceId)?.(),
  }
}

type Stages = ReturnType<typeof controlledStages>

describe('同步向导状态机（并行拉取）', () => {
  beforeEach(() => {
    useSyncWizardStore.getState().closeWizard()
    useSettingsStore.setState({ syncParallelFetch: { enabled: true, concurrency: LIMIT } })
    vi.clearAllMocks()
  })

  afterEach(() => {
    // 设置键是全局态：复位回默认（关闭），不外溢到其他测试
    useSettingsStore.setState({ syncParallelFetch: { enabled: false, concurrency: LIMIT } })
  })

  const openWith = (ids: string[]): void => {
    useSyncWizardStore.getState().openWizard()
    useSyncWizardStore.getState().setSelected(ids)
  }
  const statusOf = (serviceId: string): string | undefined =>
    useSyncWizardStore.getState().runs[serviceId]?.status

  /** 把指定服务全部跑完（拉取落定 → 对比落定）：尚未发起的服务在补位后
   *  于后续轮次落定；轮数封顶防死循环 */
  const complete = async (stages: Stages, ids: string[]): Promise<void> => {
    const settled = (id: string): boolean => {
      const status = statusOf(id)
      return status === 'ok' || status === 'skipped'
    }
    for (let round = 0; round <= ids.length && ids.some((id) => !settled(id)); round++) {
      for (const id of ids) if (!settled(id)) stages.finishFetch(id)
      await flush()
      for (const id of ids) if (!settled(id)) stages.finishDiff(id)
      await flush()
    }
    for (const id of ids) expect(statusOf(id)).toBe('ok')
  }

  it('多个服务同时发起拉取（前一服务未落定，后一服务已在途）', async () => {
    const stages = controlledStages()
    openWith(['s1', 's2'])
    const syncing = useSyncWizardStore.getState().startSync(SERVICES)
    await flush()

    // 与串行的「前一落定才发起下一个」相对：两个服务同时在途
    expect(stages.started).toEqual(['s1', 's2'])
    expect(statusOf('s1')).toBe('fetching')
    expect(statusOf('s2')).toBe('fetching')

    await complete(stages, ['s1', 's2'])
    await syncing
    expect(useSyncWizardStore.getState().phase).toBe('compare')
  })

  it('同一时刻进行中不超过并发上限：其余排队，落定一个补一个，全部结束后只进一次确认段', async () => {
    // 默认并发档是产品定值；下方用例按 4 排布（首批 s1–s4，排队 s5 / s6）
    expect(LIMIT).toBe(4)
    const stages = controlledStages()
    // 逐次状态变更观测「进行中（fetching / diffing）」的峰值与进入确认段的次数
    let maxActive = 0
    let compareEntries = 0
    const unsubscribe = useSyncWizardStore.subscribe((state, prev) => {
      const active = Object.values(state.runs).filter(
        (r) => r.status === 'fetching' || r.status === 'diffing',
      ).length
      maxActive = Math.max(maxActive, active)
      if (state.phase === 'compare' && prev.phase !== 'compare') compareEntries += 1
    })

    openWith(MANY_IDS)
    const syncing = useSyncWizardStore.getState().startSync(MANY)
    await flush()

    // 首批占满并发上限，其余显示排队
    expect(stages.started).toEqual(FIRST_BATCH)
    for (const id of FIRST_BATCH) expect(statusOf(id)).toBe('fetching')
    for (const id of QUEUED) expect(statusOf(id)).toBe('queued')

    // 乱序落定：谁先落定谁的名额先补位，补位按勾选序
    await complete(stages, ['s3'])
    expect(statusOf('s3')).toBe('ok')
    expect(stages.started).toEqual([...FIRST_BATCH, 's5'])
    await complete(stages, ['s1'])
    expect(stages.started).toEqual([...FIRST_BATCH, 's5', 's6'])

    await complete(stages, ['s2', 's4', 's5', 's6'])
    await syncing
    unsubscribe()

    const state = useSyncWizardStore.getState()
    expect(state.phase).toBe('compare')
    for (const id of MANY_IDS) expect(state.runs[id]?.status).toBe('ok')
    // 行序＝勾选序，不随落定先后重排（与串行一致）
    expect(Object.keys(state.runs)).toEqual(MANY_IDS)
    // 在途峰值恰好触顶、不越界；确认段只进一次
    expect(maxActive).toBe(4)
    expect(compareEntries).toBe(1)
  })

  it('并发数取设置键自定义档：并发 2 时同时在途不超过 2，落定一个补一个', async () => {
    useSettingsStore.setState({ syncParallelFetch: { enabled: true, concurrency: 2 } })
    const stages = controlledStages()
    const three = MANY.slice(0, 3)
    openWith(three.map((s) => s.id))
    const syncing = useSyncWizardStore.getState().startSync(three)
    await flush()

    // 首批只发起 2 个，第 3 个排队
    expect(stages.started).toEqual(['s1', 's2'])
    expect(statusOf('s3')).toBe('queued')

    // 一个落定即按勾选序补位
    await complete(stages, ['s1'])
    expect(stages.started).toEqual(['s1', 's2', 's3'])

    await complete(stages, ['s2', 's3'])
    await syncing
    expect(useSyncWizardStore.getState().phase).toBe('compare')
  })

  it('对比阶段仍占用并发名额：对比未落定前排队服务不补位', async () => {
    const stages = controlledStages()
    openWith(MANY_IDS)
    const syncing = useSyncWizardStore.getState().startSync(MANY)
    await flush()

    stages.finishFetch('s1')
    await flush()
    expect(statusOf('s1')).toBe('diffing')
    // s1 在对比中：名额未释放，排队的不发起
    expect(stages.started).toEqual(FIRST_BATCH)

    stages.finishDiff('s1')
    await flush()
    expect(statusOf('s1')).toBe('ok')
    expect(stages.started).toEqual([...FIRST_BATCH, 's5'])

    await complete(stages, ['s2', 's3', 's4', 's5', 's6'])
    await syncing
    expect(useSyncWizardStore.getState().phase).toBe('compare')
  })

  it('取消单个服务只结束它自己：其余在途不受影响，名额由排队服务补上', async () => {
    const stages = controlledStages()
    openWith(MANY_IDS)
    const syncing = useSyncWizardStore.getState().startSync(MANY)
    await flush()

    // s1 拉取中点行内取消：取消信号只发给 s1（后端以 CANCELLED 落定）
    useSyncWizardStore.getState().cancelService('s1')
    expect(syncFetchCancel.mock.calls.map((call) => call[0])).toEqual(['s1'])
    stages.failFetch('s1', { code: 'CANCELLED', message: 'fetch cancelled' })
    await flush()

    // s1 转中性「已取消」（可重试，无错误文案）；其余在途服务原样进行
    const runs = useSyncWizardStore.getState().runs
    expect(runs.s1).toMatchObject({ status: 'skipped', skipSource: 'cancelled' })
    expect(runs.s1?.errorMessage).toBeUndefined()
    expect(syncFetchCancel).toHaveBeenCalledTimes(1)
    for (const id of ['s2', 's3', 's4']) expect(statusOf(id)).toBe('fetching')
    // 空出的名额由排队服务补上，调度继续推进
    expect(stages.started).toEqual([...FIRST_BATCH, 's5'])
    expect(statusOf('s5')).toBe('fetching')

    await complete(stages, ['s2', 's3', 's4', 's5', 's6'])
    await syncing
    const state = useSyncWizardStore.getState()
    expect(state.phase).toBe('compare')
    expect(state.runs.s1?.skipSource).toBe('cancelled')
    for (const id of MANY_IDS.slice(1)) expect(state.runs[id]?.status).toBe('ok')
  })

  it('并行调度绕过排队中的被跳过服务：不发起，名额由后续服务补上', async () => {
    const stages = controlledStages()
    openWith(MANY_IDS)
    const syncing = useSyncWizardStore.getState().startSync(MANY)
    await flush()

    // 首批占满并发上限，s5 / s6 排队；跳过排队中的 s5
    expect(stages.started).toEqual(FIRST_BATCH)
    useSyncWizardStore.getState().skipService('s5')
    expect(statusOf('s5')).toBe('skipped')
    expect(syncFetchCancel).not.toHaveBeenCalled()

    await complete(stages, ['s1', 's2', 's3', 's4'])
    // s5 被调度绕过不发起；空出的补位轮到 s6
    expect(stages.started).toEqual([...FIRST_BATCH, 's6'])
    expect(statusOf('s6')).toBe('fetching')

    await complete(stages, ['s6'])
    await syncing
    const state = useSyncWizardStore.getState()
    expect(state.phase).toBe('compare')
    expect(state.runs.s5).toMatchObject({ status: 'skipped', skipSource: 'skipped' })
    for (const id of [...FIRST_BATCH, 's6']) expect(state.runs[id]?.status).toBe('ok')
  })

  it('运行中关闭向导：全部在途拉取被取消，排队服务不再发起，不被切到确认段', async () => {
    const stages = controlledStages()
    openWith(MANY_IDS)
    const syncing = useSyncWizardStore.getState().startSync(MANY)
    await flush()

    useSyncWizardStore.getState().closeWizard()
    // 多路在途＝逐路发取消；排队中的不发
    expect(syncFetchCancel.mock.calls.map((call) => call[0])).toEqual(FIRST_BATCH)
    expect(useSyncWizardStore.getState().phase).toBe('select')

    // 在途拉取随后落定：结果一律丢弃，不再发起对比，队列不再推进
    for (const id of FIRST_BATCH) stages.finishFetch(id)
    await syncing
    expect(stages.started).toEqual(FIRST_BATCH)
    expect(syncDiff).not.toHaveBeenCalled()
    const state = useSyncWizardStore.getState()
    expect(state.open).toBe(false)
    expect(state.phase).toBe('select')
    expect(state.runs).toEqual({})
  })

  it('关闭后立即重开新会话：旧编排的在途回调不写入新状态、不再推进旧队列', async () => {
    const stages = controlledStages()
    // 会话一：首批占满并发上限，s5 / s6 排队
    openWith(MANY_IDS)
    const first = useSyncWizardStore.getState().startSync(MANY)
    await flush()
    expect(stages.started).toEqual(FIRST_BATCH)

    // 关闭并立即重开（只选会话一中尚未发起的排队服务）
    useSyncWizardStore.getState().closeWizard()
    openWith(['s5'])
    const second = useSyncWizardStore.getState().startSync(MANY)
    await flush()
    expect(statusOf('s5')).toBe('fetching')

    // 会话一的在途拉取此刻落定：不复活旧运行态、不发起对比、不推进旧队列
    for (const id of FIRST_BATCH) stages.finishFetch(id)
    await flush()
    const state = useSyncWizardStore.getState()
    expect(state.phase).toBe('running')
    expect(Object.keys(state.runs)).toEqual(['s5'])
    expect(state.runs.s5?.status).toBe('fetching')
    expect(syncDiff).not.toHaveBeenCalled()
    expect(stages.started).toEqual([...FIRST_BATCH, 's5'])

    // 新会话正常收尾
    await complete(stages, ['s5'])
    await Promise.all([first, second])
    expect(useSyncWizardStore.getState().phase).toBe('compare')
    expect(statusOf('s5')).toBe('ok')
  })

  it('结果汇总与串行一致：各服务的成功 / 失败 / 取消落定态逐项相同', async () => {
    const FOUR = MANY.slice(0, 4)
    const FOUR_IDS = FOUR.map((s) => s.id)
    // s2 拉取失败、s3 被取消、其余成功
    syncFetch.mockImplementation((serviceId: string) => {
      if (serviceId === 's2') return Promise.reject(new Error('unreachable'))
      if (serviceId === 's3') return Promise.reject({ code: 'CANCELLED', message: 'cancelled' })
      return Promise.resolve({})
    })
    syncDiff.mockImplementation((serviceId: string) => Promise.resolve(diffOf(serviceId, 1, 0, 0)))

    /** 与调度方式无关的落定态（起止时间戳随实际耗时变化，不参与比较） */
    type Settled = Pick<ServiceRunState, 'status' | 'errorMessage' | 'skipSource' | 'diff'>
    const run = async (): Promise<{ phase: string; runs: Record<string, Settled> }> => {
      openWith(FOUR_IDS)
      await useSyncWizardStore.getState().startSync(FOUR)
      const { phase, runs } = useSyncWizardStore.getState()
      const settled: Record<string, Settled> = {}
      for (const [id, run] of Object.entries(runs)) {
        settled[id] = {
          status: run.status,
          errorMessage: run.errorMessage,
          skipSource: run.skipSource,
          diff: run.diff,
        }
      }
      return { phase, runs: settled }
    }

    useSettingsStore.setState({ syncParallelFetch: { enabled: false, concurrency: LIMIT } })
    const serial = await run()
    useSyncWizardStore.getState().closeWizard()
    useSettingsStore.setState({ syncParallelFetch: { enabled: true, concurrency: LIMIT } })
    const parallel = await run()

    expect(parallel).toEqual(serial)
    // 逐服务落定态符合各自的注入结果：两成功 / 一失败 / 一取消，进确认段
    expect(serial.phase).toBe('compare')
    expect(Object.keys(serial.runs)).toEqual(FOUR_IDS)
    expect(serial.runs.s1).toMatchObject({ status: 'ok' })
    expect(serial.runs.s2).toMatchObject({ status: 'skipped', errorMessage: 'unreachable' })
    expect(serial.runs.s3).toMatchObject({ status: 'skipped', skipSource: 'cancelled' })
    expect(serial.runs.s4).toMatchObject({ status: 'ok' })
  })
})

// —— 消失键联动关闭：每服务应用成功后按返回的被删键清单关对应接口 Tab ——

/** 预置打开的标签页（覆盖常驻 / 预览 / 跨服务同键 / 非接口页） */
function seedTabs(tabs: TabMeta[], activeTabId: string | null): void {
  useTabsStore.setState({ tabs, activeTabId })
}

describe('applyAll 消失键联动关闭标签页', () => {
  beforeEach(() => {
    useSyncWizardStore.getState().closeWizard()
    seedTabs([], null)
    vi.clearAllMocks()
  })

  it('应用成功后按被删键清单精确关闭该服务的接口标签页（含预览），其余顺序与状态不变', async () => {
    syncApply.mockResolvedValue({
      added: 0,
      changed: 0,
      removed: 2,
      unchanged: 0,
      removedKeys: ['GET /gone', 'GET /orders'],
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: { s1: { status: 'ok', diff: diffOf('s1', 0, 0, 2) } },
    })
    seedTabs(
      [
        {
          id: 'endpoint:s1:GET /users',
          kind: 'endpoint',
          title: '查',
          preview: false,
          serviceId: 's1',
          key: 'GET /users',
        },
        {
          id: 'endpoint:s1:GET /gone',
          kind: 'endpoint',
          title: '将删',
          preview: false,
          serviceId: 's1',
          key: 'GET /gone',
        },
        // 别名服务的同键接口不受 s1 清单影响
        {
          id: 'endpoint:s2:GET /gone',
          kind: 'endpoint',
          title: '别服务同键',
          preview: false,
          serviceId: 's2',
          key: 'GET /gone',
        },
        {
          id: 'endpoint:s1:GET /orders',
          kind: 'endpoint',
          title: '单',
          preview: true,
          serviceId: 's1',
          key: 'GET /orders',
        },
        { id: 'workspaceSettings', kind: 'workspaceSettings', title: '设置', preview: false },
      ],
      'endpoint:s1:GET /gone',
    )

    await useSyncWizardStore.getState().applyAll({ s1: ['GET /gone', 'GET /orders'] })

    // 被删键的标签页（含预览标签）关闭；其余标签保持原顺序与原状态
    const tabs = useTabsStore.getState().tabs
    expect(tabs.map((t) => t.id)).toEqual([
      'endpoint:s1:GET /users',
      'endpoint:s2:GET /gone',
      'workspaceSettings',
    ])
    expect(tabs.map((t) => t.preview)).toEqual([false, false, false])
    // 激活 Tab 被波及：按批量关闭语义转移到原位置右邻首个存活标签
    expect(useTabsStore.getState().activeTabId).toBe('endpoint:s2:GET /gone')
  })

  it('清单为空（无删除）不关任何标签页', async () => {
    syncApply.mockResolvedValue({
      added: 1,
      changed: 0,
      removed: 0,
      unchanged: 0,
      removedKeys: [],
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: { s1: { status: 'ok', diff: diffOf('s1', 1, 0, 0) } },
    })
    seedTabs(
      [
        {
          id: 'endpoint:s1:GET /users',
          kind: 'endpoint',
          title: '查',
          preview: false,
          serviceId: 's1',
          key: 'GET /users',
        },
      ],
      'endpoint:s1:GET /users',
    )

    await useSyncWizardStore.getState().applyAll({ s1: ['GET /fresh'] })

    expect(useTabsStore.getState().tabs.map((t) => t.id)).toEqual(['endpoint:s1:GET /users'])
    expect(useTabsStore.getState().activeTabId).toBe('endpoint:s1:GET /users')
  })

  it('应用失败的服务不关其标签页（不陪绑），先落定的成功服务照常联动', async () => {
    syncApply.mockImplementation((serviceId: string) => {
      if (serviceId === 's1') return Promise.reject(new Error('apply failed'))
      return Promise.resolve({
        added: 0,
        changed: 0,
        removed: 1,
        unchanged: 0,
        removedKeys: ['GET /gone'],
      })
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: {
        s1: { status: 'ok', diff: diffOf('s1', 0, 0, 1) },
        s2: { status: 'ok', diff: diffOf('s2', 0, 0, 1) },
      },
    })
    seedTabs(
      [
        {
          id: 'endpoint:s1:GET /gone',
          kind: 'endpoint',
          title: 's1将删',
          preview: false,
          serviceId: 's1',
          key: 'GET /gone',
        },
        {
          id: 'endpoint:s2:GET /gone',
          kind: 'endpoint',
          title: 's2将删',
          preview: false,
          serviceId: 's2',
          key: 'GET /gone',
        },
      ],
      'endpoint:s1:GET /gone',
    )

    // s2 先应用成功（其标签页照常关闭），s1 随后失败（异常向上传播）
    await expect(
      useSyncWizardStore.getState().applyAll({ s2: ['GET /gone'], s1: ['GET /gone'] }),
    ).rejects.toThrow('apply failed')

    // 失败服务的标签页原地保留；成功服务的已随应用关闭
    expect(useTabsStore.getState().tabs.map((t) => t.id)).toEqual(['endpoint:s1:GET /gone'])
    expect(useTabsStore.getState().activeTabId).toBe('endpoint:s1:GET /gone')
  })

  it('回归重导入不自动重开标签页（应用后无任何打开路径）', async () => {
    // 曾被删除并关闭的接口日后随文档回归（Insert 重现，removedKeys 空）
    syncApply.mockResolvedValue({
      added: 1,
      changed: 0,
      removed: 0,
      unchanged: 0,
      removedKeys: [],
    })
    useSyncWizardStore.setState({
      phase: 'compare',
      runs: { s1: { status: 'ok', diff: diffOf('s1', 1, 0, 0) } },
    })
    seedTabs(
      [
        {
          id: 'endpoint:s1:GET /users',
          kind: 'endpoint',
          title: '查',
          preview: false,
          serviceId: 's1',
          key: 'GET /users',
        },
      ],
      'endpoint:s1:GET /users',
    )

    await useSyncWizardStore.getState().applyAll({ s1: ['GET /gone'] })

    // 应用后标签页集合零变化：被删接口回归不复活旧标签页
    expect(useTabsStore.getState().tabs.map((t) => t.id)).toEqual(['endpoint:s1:GET /users'])
    expect(useTabsStore.getState().activeTabId).toBe('endpoint:s1:GET /users')
  })
})

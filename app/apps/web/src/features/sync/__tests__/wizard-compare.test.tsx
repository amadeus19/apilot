import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DraftFlushAbortedError } from '@/services/exit-flush'
import { useSyncWizardStore, type ServiceRunState } from '@/stores/sync.store'
import { createQueryWrapper } from '@/test/render-providers'

import type { DiffOutcome, EndpointDiff } from '../diff-contract'
import { CompareStep } from '../wizard-compare'

// IPC 桩：应用载荷与重试编排是本测试对象
const syncApply = vi.fn()
const syncFetch = vi.fn()
const syncFetchCancel = vi.fn()
const syncDiff = vi.fn()
const endpointUsage = vi.fn()
vi.mock('@/features/sync/sync-api', () => ({
  syncApply: (...args: unknown[]) => syncApply(...args),
  syncFetch: (...args: unknown[]) => syncFetch(...args),
  syncFetchCancel: (...args: unknown[]) => syncFetchCancel(...args),
  syncDiff: (...args: unknown[]) => syncDiff(...args),
}))

// 严格 flush 桩（applyAll 的落盘前置通道）：默认立即兑现，中止用例再覆盖
const flushEndpointDraftForApply = vi.fn()
vi.mock('@/services/exit-flush', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  flushEndpointDraftForApply: (...args: unknown[]) => flushEndpointDraftForApply(...args),
}))

// toast 桩（中止错误的呈现面）：其余 UI 组件透传
const toastError = vi.fn()
vi.mock('@workspace/ui/components', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  const toastOriginal = actual.toast as Record<string, unknown>
  return {
    ...actual,
    toast: { ...toastOriginal, error: (...args: unknown[]) => toastError(...args) },
  }
})

// 统一错误出口桩（非中止错误的走向观察）：其余导出透传
const reportErrorMock = vi.fn()
vi.mock('@/services/error-center', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  reportError: (...args: unknown[]) => reportErrorMock(...args),
}))

// 引用反查桩（「将删除」行计数徽章的数据源）
vi.mock('@/features/workflow/workflow-api', () => ({
  workflowEndpointUsage: (...args: unknown[]) => endpointUsage(...args),
  workflowKeys: {
    endpointUsage: (workspaceId: string, keys: readonly string[]) => [
      'workflow',
      'endpointUsage',
      workspaceId,
      [...keys].sort().join('\n'),
    ],
  },
}))

// 服务名面桩（useSyncServiceOptions 走工作空间树查询）
vi.mock('@/features/workspaces/api', () => ({
  useCurrentWorkspaceTreeQuery: () => ({
    data: {
      services: [
        { id: 's1', name: '服务一', docUrl: 'http://a' },
        { id: 's2', name: '服务二', docUrl: 'http://b' },
      ],
    },
    workspaceId: 'w1',
  }),
}))

function rowOf(key: string, kind: EndpointDiff['kind']): EndpointDiff {
  return {
    key,
    kind,
    title: 't',
    category: '',
    params: [],
    bodyKeys: [],
    responses: [],
  }
}

function diffOf(diffs: EndpointDiff[]): DiffOutcome {
  const summary = { added: 0, changed: 0, removed: 0, unchanged: 0 }
  for (const d of diffs) summary[d.kind] += 1
  return { serviceId: 's1', generation: 1, summary, diffs }
}

const OK_RUN: ServiceRunState = {
  status: 'ok',
  diff: diffOf([rowOf('GET /users', 'added'), rowOf('GET /orders', 'removed')]),
}

function seed(runs: Record<string, ServiceRunState>) {
  useSyncWizardStore.setState({ open: true, phase: 'compare', runs })
}

/** 按稳定键定位其行内勾选框（勾选与展开按钮不嵌套，交互互不干扰） */
function rowCheck(container: HTMLElement, key: string): Element {
  const row = container.querySelector(`[data-endpoint-key="${key}"]`)
  expect(row).not.toBeNull()
  return row!.querySelector('[data-testid="wizard-row-check"]')!
}

describe('CompareStep（接口粒度勾选与失败重试）', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    flushEndpointDraftForApply.mockResolvedValue(undefined)
    useSyncWizardStore.getState().closeWizard()
    syncApply.mockResolvedValue({ added: 0, changed: 0, removed: 0, unchanged: 0 })
    endpointUsage.mockResolvedValue({})
  })

  it('默认全选：按钮计数为全部行数，应用按服务携带全部稳定键', async () => {
    seed({ s1: OK_RUN })
    const { container } = render(<CompareStep />, { wrapper: createQueryWrapper() })
    expect(screen.getByText('确认应用 · 2 项变更')).toBeDefined()
    fireEvent.click(screen.getByText('确认应用 · 2 项变更'))
    // applyAll 先严格 flush 草稿写通道再逐服务落库：断言等待异步落定
    await waitFor(() => {
      expect(syncApply).toHaveBeenCalledWith('s1', ['GET /users', 'GET /orders'])
    })
    void container
  })

  it('取消勾选行后应用：载荷只含勾选键、按钮计数随勾选集收敛', async () => {
    seed({ s1: OK_RUN })
    const { container } = render(<CompareStep />, { wrapper: createQueryWrapper() })
    fireEvent.click(rowCheck(container, 'GET /users'))
    expect(screen.getByText('确认应用 · 1 项变更')).toBeDefined()
    fireEvent.click(screen.getByText('确认应用 · 1 项变更'))
    await waitFor(() => {
      expect(syncApply).toHaveBeenCalledWith('s1', ['GET /orders'])
    })
  })

  it('全部取消勾选：应用按钮禁用（空载荷不出手）', () => {
    seed({ s1: OK_RUN })
    const { container } = render(<CompareStep />, { wrapper: createQueryWrapper() })
    fireEvent.click(rowCheck(container, 'GET /users'))
    // 已移除行在另一页签（统计页签＝一次一组）：切组后再取消勾选
    fireEvent.click(screen.getByTestId('wizard-tab-removed'))
    fireEvent.click(rowCheck(container, 'GET /orders'))
    const button = screen.getByText('确认应用 · 0 项变更').closest('button')!
    expect(button).toHaveProperty('disabled', true)
    fireEvent.click(button)
    expect(syncApply).not.toHaveBeenCalled()
  })

  it('草稿落盘失败中止应用：toast 呈现字典文案与本地化原因，不走 reportError', async () => {
    seed({ s1: OK_RUN })
    const cause = new TypeError('写入超时')
    flushEndpointDraftForApply.mockRejectedValueOnce(new DraftFlushAbortedError(cause))
    render(<CompareStep />, { wrapper: createQueryWrapper() })
    fireEvent.click(screen.getByText('确认应用 · 2 项变更'))
    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith('草稿落盘失败，已中止应用', {
        description: '写入超时',
      })
    })
    expect(reportErrorMock).not.toHaveBeenCalled()
  })

  it('应用失败（非中止错误）：仍走 reportError 统一出口', async () => {
    seed({ s1: OK_RUN })
    syncApply.mockRejectedValueOnce(new Error('apply failed'))
    render(<CompareStep />, { wrapper: createQueryWrapper() })
    fireEvent.click(screen.getByText('确认应用 · 2 项变更'))
    await waitFor(() => {
      expect(reportErrorMock).toHaveBeenCalled()
    })
    expect(toastError).not.toHaveBeenCalled()
  })

  it('「将删除」行呈现引用计数徽章（反查命中；无引用行无徽章）', async () => {
    endpointUsage.mockResolvedValue({
      'GET /orders': [{ workflowId: 'wf1', workflowName: '登录链' }],
    })
    seed({ s1: OK_RUN })
    render(<CompareStep />, { wrapper: createQueryWrapper() })
    expect(endpointUsage).toHaveBeenCalledWith('w1', ['GET /orders'])
    fireEvent.click(screen.getByTestId('wizard-tab-removed'))
    await waitFor(() => {
      expect(screen.getByTestId('wizard-removed-usage')).toHaveTextContent('1 个工作流引用')
    })
  })

  it('无变化终态：底部呈现完成按钮，点击关闭向导', () => {
    seed({ s1: { status: 'ok', diff: diffOf([]) } })
    render(<CompareStep />, { wrapper: createQueryWrapper() })
    fireEvent.click(screen.getByText('完成'))
    expect(useSyncWizardStore.getState().open).toBe(false)
  })

  it('部分跳过：清单后呈现失败小节，行级重试重走单服务拉取→对比', async () => {
    syncFetch.mockResolvedValue({})
    syncDiff.mockResolvedValue({ ...diffOf([rowOf('GET /fresh', 'added')]), serviceId: 's2' })
    seed({ s1: OK_RUN, s2: { status: 'skipped', errorMessage: 'unreachable' } })
    render(<CompareStep />, { wrapper: createQueryWrapper() })

    const section = screen.getByTestId('wizard-skipped-section')
    expect(section.textContent).toContain('unreachable')
    fireEvent.click(screen.getByText('重试'))
    expect(syncFetch).toHaveBeenCalledWith('s2')
    // 重试成功：run 转 ok，失败小节收敛、新行入清单
    await waitFor(() => {
      expect(screen.queryByTestId('wizard-skipped-section')).toBeNull()
    })
    expect(screen.getByText('确认应用 · 3 项变更')).toBeDefined()
  })

  it('取消落定行：对比段呈中性灰「已取消」并保留行级重试', () => {
    seed({ s1: OK_RUN, s2: { status: 'skipped', skipSource: 'cancelled' } })
    const { container } = render(<CompareStep />, { wrapper: createQueryWrapper() })

    // 取消行不与失败行同红色：图标与文案均中性灰（与运行段「已取消」同款）
    expect(screen.getByText('已取消')).toBeDefined()
    const icon = container.querySelector('[data-service-id="s2"] svg')!
    expect(icon.classList.contains('text-muted-foreground')).toBe(true)
    expect(icon.classList.contains('text-destructive')).toBe(false)

    // 行级重试保留：点击重走单服务拉取
    fireEvent.click(screen.getByText('重试'))
    expect(syncFetch).toHaveBeenCalledWith('s2')
  })

  it('取消行重试中：呈现拉取进行态（按钮禁用保留占位）', async () => {
    // 拉取挂起：点击重试后停在 fetching 态，断言进行态呈现不变
    let resolveFetch: (v: unknown) => void = () => {}
    syncFetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve
        }),
    )
    seed({ s1: { status: 'skipped', skipSource: 'cancelled' } })
    const { container } = render(<CompareStep />, { wrapper: createQueryWrapper() })

    fireEvent.click(screen.getByText('重试'))
    expect(syncFetch).toHaveBeenCalledWith('s1')
    // 重试中与失败行同一进行态：图标转拉取 spinner、按钮禁用保留占位
    const icon = container.querySelector('[data-service-id="s1"] svg')!
    expect(icon.classList.contains('animate-spin')).toBe(true)
    const button = screen.getByText('重试').closest('button')!
    expect(button).toHaveProperty('disabled', true)
    resolveFetch({})
  })

  it('部分跳过小节：点行级重试后该行留在小节、呈进行态，跳过计数不跳', async () => {
    // 拉取挂起：点击重试后停在 fetching 态
    let resolveFetch: (v: unknown) => void = () => {}
    syncFetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve
        }),
    )
    seed({ s1: OK_RUN, s2: { status: 'skipped', errorMessage: 'unreachable' } })
    render(<CompareStep />, { wrapper: createQueryWrapper() })
    expect(screen.getByText('无变化 0 · 跳过 1')).toBeDefined()

    fireEvent.click(screen.getByText('重试'))
    expect(syncFetch).toHaveBeenCalledWith('s2')
    // 重试中的行不从小节消失：原位呈现拉取进行态（按钮禁用保留占位），计数保持
    const section = screen.getByTestId('wizard-skipped-section')
    const row = section.querySelector('[data-service-id="s2"]')
    expect(row).not.toBeNull()
    expect(row!.getAttribute('data-status')).toBe('fetching')
    expect(row!.querySelector('svg.animate-spin')).not.toBeNull()
    expect(screen.getByText('重试').closest('button')).toHaveProperty('disabled', true)
    expect(screen.getByText('无变化 0 · 跳过 1')).toBeDefined()
    resolveFetch({})
  })

  it('用户跳过行：对比段呈中性灰「已跳过」并保留行级重试（与运行段同款）', () => {
    seed({ s1: OK_RUN, s2: { status: 'skipped', skipSource: 'skipped' } })
    const { container } = render(<CompareStep />, { wrapper: createQueryWrapper() })

    // 用户主动落定的行不与失败行同红色：图标与文案均中性灰
    expect(screen.getByText('已跳过')).toBeDefined()
    const icon = container.querySelector('[data-service-id="s2"] svg')!
    expect(icon.classList.contains('text-muted-foreground')).toBe(true)
    expect(icon.classList.contains('text-destructive')).toBe(false)
    expect(screen.getByText('重试')).toBeDefined()
  })

  it('失败落定行：对比段维持红色失败原因与重试入口', () => {
    seed({ s1: OK_RUN, s2: { status: 'skipped', errorMessage: 'unreachable' } })
    const { container } = render(<CompareStep />, { wrapper: createQueryWrapper() })

    expect(screen.getByText('unreachable')).toBeDefined()
    const icon = container.querySelector('[data-service-id="s2"] svg')!
    expect(icon.classList.contains('text-destructive')).toBe(true)
    expect(screen.getByText('重试')).toBeDefined()
  })

  it('全跳过面：失败明细行带重试按钮，点击后转入拉取态', async () => {
    syncFetch.mockRejectedValue(new Error('timeout'))
    seed({ s1: { status: 'skipped', errorMessage: 'unreachable' } })
    render(<CompareStep />, { wrapper: createQueryWrapper() })
    expect(screen.getByTestId('wizard-all-skipped')).toBeDefined()
    fireEvent.click(screen.getByText('重试'))
    expect(syncFetch).toHaveBeenCalledWith('s1')
    // 失败回 skipped：错误信息行内刷新（面保持全跳过态）
    await waitFor(() => {
      expect(screen.getByText('timeout')).toBeDefined()
    })
  })

  it('混合终态：成功服务全部无变化且有拉取失败——区分文案外呈现失败清单与重试入口', () => {
    // s1 拉取成功但 diff 全空（零变更行）＝无变化；s2 拉取失败
    seed({
      s1: { status: 'ok', diff: diffOf([]) },
      s2: { status: 'skipped', errorMessage: 'unreachable' },
    })
    render(<CompareStep />, { wrapper: createQueryWrapper() })

    // 不再被「无变化」分支吞掉：独立终态面＋失败明细＋行级重试
    expect(screen.getByTestId('wizard-no-changes-skipped')).toBeDefined()
    expect(screen.getByText('1 个服务无变化 · 1 个服务拉取失败')).toBeDefined()
    expect(screen.getByText('unreachable')).toBeDefined()
    expect(screen.getByText('重试')).toBeDefined()
  })

  it('重试中按钮禁用保留占位（行尾宽度不跳动）', async () => {
    // 拉取挂起：点击重试后停在 fetching 态，断言按钮在且禁用
    let resolveFetch: (v: unknown) => void = () => {}
    syncFetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve
        }),
    )
    seed({ s1: { status: 'skipped', errorMessage: 'unreachable' } })
    render(<CompareStep />, { wrapper: createQueryWrapper() })

    fireEvent.click(screen.getByText('重试'))
    expect(syncFetch).toHaveBeenCalledWith('s1')
    const button = screen.getByText('重试').closest('button')!
    expect(button).toBeDefined()
    expect(button).toHaveProperty('disabled', true)
    resolveFetch({})
  })

  it('统计页签用语义 token（success/warning，无 emerald/amber 硬编码）', () => {
    seed({ s1: OK_RUN })
    const { container } = render(<CompareStep />, { wrapper: createQueryWrapper() })

    // 选中组（默认新增页签）＝success 语义 token（浅色值经 WCAG AA 校验）
    expect(screen.getByTestId('wizard-tab-added').className).toContain('text-success')
    // 未选组为灰字；切到变更组后承载 warning token（计数单点：页签即汇总）
    expect(screen.getByTestId('wizard-tab-changed').className).not.toContain('text-warning')
    fireEvent.click(screen.getByTestId('wizard-tab-changed'))
    expect(screen.getByTestId('wizard-tab-changed').className).toContain('text-warning')
    // emerald/amber 硬编码不再出现（明暗主题等价由 token 承担）
    expect(
      container.querySelector(
        '.text-emerald-600, .text-emerald-400, .text-amber-600, .text-amber-400',
      ),
    ).toBeNull()
  })
})

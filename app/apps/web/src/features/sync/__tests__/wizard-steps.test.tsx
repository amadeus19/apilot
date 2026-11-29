import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useProbeStore } from '@/stores/probe.store'
import { useSyncWizardStore } from '@/stores/sync.store'
import { createQueryWrapper } from '@/test/render-providers'

import { RunningStep, SelectStep } from '../wizard-steps'

// 服务名面桩（useSyncServiceOptions 走工作空间树查询）：s3 无文档地址不可选
vi.mock('@/features/workspaces/api', () => ({
  useCurrentWorkspaceTreeQuery: () => ({
    data: {
      services: [
        { id: 's1', name: '服务一', docUrl: 'http://a' },
        { id: 's2', name: '服务二', docUrl: 'http://b' },
        { id: 's3', name: '服务三', docUrl: null },
      ],
    },
  }),
}))

describe('SelectStep（全选切换与运行态 token）', () => {
  beforeEach(() => {
    useSyncWizardStore.getState().closeWizard()
    useProbeStore.setState({ statuses: {} })
  })

  it('全选钮：未全选时点选全部可选服务（无文档地址者除外）；已全选再点切换全不选', () => {
    render(<SelectStep />, { wrapper: createQueryWrapper() })
    const button = screen.getByRole('button', { name: '全选' })

    expect(button.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(button)
    expect(useSyncWizardStore.getState().selectedServiceIds).toEqual(['s1', 's2'])
    expect(button.getAttribute('aria-pressed')).toBe('true')

    // 已全选再点＝全不选（此前重复点击仍是全选，无退出路径）
    fireEvent.click(button)
    expect(useSyncWizardStore.getState().selectedServiceIds).toEqual([])
    expect(button.getAttribute('aria-pressed')).toBe('false')
  })

  it('可达芯片与运行 ok 图标用语义 token（无 emerald/amber 硬编码）', () => {
    useProbeStore.setState({ statuses: { s1: 'reachable' } })
    useSyncWizardStore.setState({
      open: true,
      phase: 'running',
      runs: { s1: { status: 'ok' } },
    })
    const { container } = render(
      <>
        <SelectStep />
        <RunningStep />
      </>,
      { wrapper: createQueryWrapper() },
    )

    // 可达＝success 语义 token（明暗主题等价由 token 承担）
    const probeChip = screen.getByText('服务可达').closest('span')!
    expect(probeChip.className).toContain('text-success')
    expect(
      container.querySelector(
        '.text-emerald-600, .text-emerald-400, .text-amber-600, .text-amber-400',
      ),
    ).toBeNull()
  })

  it('活动面板呈现文档地址与已用时读秒；完成行带运行耗时', () => {
    useSyncWizardStore.setState({
      open: true,
      phase: 'running',
      runs: {
        s1: { status: 'fetching', startedAt: Date.now() - 1200 },
        s2: { status: 'ok', durationMs: 800 },
      },
    })
    render(<RunningStep />, { wrapper: createQueryWrapper() })

    // 活动面板：文档地址（mono 副行）＋已用时读秒（0.1s 粒度格式）
    const activityLine = screen.getByText(/已用时/).closest('p')!
    expect(activityLine.textContent).toContain('http://a')
    expect(activityLine.textContent).toMatch(/已用时 \d+(\.\d+)?s/)
    // 完成行：运行耗时随行呈现
    expect(screen.getByText('完成 · 0.8s')).toBeDefined()
  })

  it('拉取中行内出取消按钮（仅 fetching 行）；取消落定行呈中性「已取消」', () => {
    useSyncWizardStore.setState({
      open: true,
      phase: 'running',
      runs: {
        s1: { status: 'fetching' },
        s2: { status: 'ok' },
        s3: { status: 'skipped', skipSource: 'cancelled' },
      },
    })
    const cancelSpy = vi.spyOn(useSyncWizardStore.getState(), 'cancelService')
    render(<RunningStep />, { wrapper: createQueryWrapper() })

    // 仅拉取中的行有取消按钮；点击调 cancelService
    const buttons = screen.getAllByTestId('wizard-cancel-fetch')
    expect(buttons).toHaveLength(1)
    fireEvent.click(buttons[0]!)
    expect(cancelSpy).toHaveBeenCalledWith('s1')

    // 取消落定＝中性「已取消」文案（非失败红色错误）
    const cancelledText = screen.getByText('已取消')
    expect(cancelledText.className).not.toContain('text-destructive')
  })
})

describe('RunningStep（多个服务同时在途）', () => {
  beforeEach(() => {
    useSyncWizardStore.getState().closeWizard()
  })

  it('服务列表全部可见且各行有自己的状态；拉取中的行各有取消按钮，取消只作用于该服务', async () => {
    const user = userEvent.setup()
    useSyncWizardStore.setState({
      open: true,
      phase: 'running',
      runs: {
        s1: { status: 'fetching', startedAt: Date.now() - 1200 },
        s2: { status: 'fetching', startedAt: Date.now() - 300 },
        s3: { status: 'diffing' },
        s4: { status: 'queued' },
      },
    })
    const cancelSpy = vi.spyOn(useSyncWizardStore.getState(), 'cancelService')
    const skipSpy = vi.spyOn(useSyncWizardStore.getState(), 'skipService')
    render(<RunningStep />, { wrapper: createQueryWrapper() })

    // 每行呈现自己的状态：两路拉取中、一路对比中，未轮到的显示排队
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('服务一'),
      expect.stringContaining('服务二'),
      expect.stringContaining('服务三'),
      expect.stringContaining('s4'),
    ])
    expect(rows[0]!.textContent).toContain('拉取中…')
    expect(rows[1]!.textContent).toContain('拉取中…')
    expect(rows[2]!.textContent).toContain('对比中…')
    expect(rows[3]!.textContent).toContain('排队中')

    // 拉取中的两行各有取消按钮；对比中（只读短任务）没有
    const buttons = screen.getAllByTestId('wizard-cancel-fetch')
    expect(buttons).toHaveLength(2)
    // 取消第二行：只作用于该服务，另一路在途拉取不受影响
    await user.click(buttons[1]!)
    expect(cancelSpy).toHaveBeenCalledTimes(1)
    expect(cancelSpy).toHaveBeenCalledWith('s2')

    // 排队行的动作是跳过而非取消：跳过钮只出现在排队行，点击调 skipService
    const skipButtons = screen.getAllByTestId('wizard-skip-queued')
    expect(skipButtons).toHaveLength(1)
    await user.click(skipButtons[0]!)
    expect(skipSpy).toHaveBeenCalledTimes(1)
    expect(skipSpy).toHaveBeenCalledWith('s4')
  })

  it('排队行点跳过：立即落为中性「已跳过」（与取消同一条落定路径，无警示色）', () => {
    useSyncWizardStore.setState({
      open: true,
      phase: 'running',
      runs: { s1: { status: 'queued' } },
    })
    render(<RunningStep />, { wrapper: createQueryWrapper() })

    fireEvent.click(screen.getByTestId('wizard-skip-queued'))
    // 跳过落定＝中性「已跳过」文案（非警示色、非「已取消」），跳过钮消失
    const row = screen.getByRole('listitem')
    expect(row.textContent).toContain('已跳过')
    expect(row.textContent).not.toContain('已取消')
    expect(row.querySelector('.text-destructive')).toBeNull()
    expect(screen.queryByTestId('wizard-skip-queued')).toBeNull()
  })

  it('活动面板：多个在途时标题给在途计数，逐行列出各服务的名称、地址与已用时', () => {
    useSyncWizardStore.setState({
      open: true,
      phase: 'running',
      runs: {
        s1: { status: 'fetching', startedAt: Date.now() - 1200 },
        s2: { status: 'fetching', startedAt: Date.now() - 300 },
        s3: { status: 'queued' },
      },
    })
    render(<RunningStep />, { wrapper: createQueryWrapper() })

    const title = screen.getByText('并行拉取中 · 2 个进行中')
    const panel = title.parentElement!.parentElement!
    // 标题＋两行在途服务；排队的不进活动面板
    const lines = Array.from(panel.querySelectorAll('p'))
    expect(lines).toHaveLength(3)
    // 每行三段：名称、地址、已用时（各自的读秒）
    const [, first, second] = lines
    expect(within(first!).getByText('服务一')).toBeDefined()
    expect(within(first!).getByText('http://a')).toBeDefined()
    expect(first!.textContent).toMatch(/已用时 \d+(\.\d+)?s$/)
    expect(within(second!).getByText('服务二')).toBeDefined()
    expect(within(second!).getByText('http://b')).toBeDefined()
    expect(second!.textContent).toMatch(/已用时 \d+(\.\d+)?s$/)
    // 总进度按已落定计（0 / 3）
    expect(panel.textContent).toContain('0 / 3')
  })

  it('回落到单个在途时恢复单服务标题（与串行编排同一呈现）', () => {
    useSyncWizardStore.setState({
      open: true,
      phase: 'running',
      runs: {
        s1: { status: 'fetching', startedAt: Date.now() - 1200 },
        s2: { status: 'queued' },
      },
    })
    render(<RunningStep />, { wrapper: createQueryWrapper() })
    expect(screen.getByText('正在拉取 · 服务一')).toBeDefined()
    expect(screen.queryByText(/并行拉取中/)).toBeNull()
  })
})

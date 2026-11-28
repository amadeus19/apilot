import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createQueryWrapper } from '@/test/render-providers'
import { IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT } from '@/lib/settings-schema'
import { useSettingsStore } from '@/stores/settings.store'

import { WorkspacesDialogHost } from '../workspaces-dialogs'
import { useWorkspacesStore } from '../workspaces.store'

// jsdom 未实现 Element.getAnimations（Base UI ScrollArea 挂载后等待子树动画用），补空实现
beforeAll(() => {
  Element.prototype.getAnimations ??= () => []
})

// —— IPC invoke 替换：按命令名分派 ——
const invokeMock = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke: invokeMock }))

const WORKSPACES = {
  items: [{ id: 'w1', name: '默认工作空间', baseUrl: null, auth: null, isCurrent: true }],
  currentId: 'w1',
}

// 现有服务：V1 与发现分组之一重名（禁选行：默认不勾选，也不在全选集内）
const EXISTING_SERVICES = [
  {
    id: 's1',
    workspaceId: 'w1',
    name: 'V1',
    docUrl: '/x/v1.json',
    docType: 'openapi',
    sortOrder: 0,
  },
]

// 发现分组：index 1（V1）名称撞车为禁选行，其余两组为可勾行
const DISCOVERED = {
  entryUrl: 'https://host/swagger',
  groups: [
    { name: 'V2', docUrl: '/a.json' },
    { name: 'V1', docUrl: '/b.json' },
    { name: 'V3', docUrl: '/c.json' },
  ],
}

/** 走到勾选步：开导入向导 → 输入入口地址 → 发现成功（默认勾选＝可勾全集） */
async function openGroupsStep() {
  const user = userEvent.setup()
  act(() => {
    useWorkspacesStore.getState().beginImport('w1')
  })
  await user.type(
    await screen.findByPlaceholderText('/swagger 或 https://host/swagger'),
    'https://host/swagger',
  )
  await user.click(screen.getByRole('button', { name: '发现服务' }))
  await screen.findByText('发现 3 个分组')
  return user
}

beforeEach(() => {
  vi.clearAllMocks()
  useWorkspacesStore.setState({
    dialog: null,
    importStep: 'entry',
    importEntryUrl: '',
    importGroups: [],
    importChecked: [],
  })
  // 候选清单回归默认空（全新安装形态）：settings store 为模块级单例，测试间隔离
  useSettingsStore.setState({ importEntryUrlCandidates: { items: [] } })
  invokeMock.mockImplementation((cmd: string) => {
    if (cmd === 'workspace.list') return Promise.resolve(WORKSPACES)
    if (cmd === 'service.list_by_workspace') return Promise.resolve(EXISTING_SERVICES)
    if (cmd === 'service.import_discover') return Promise.resolve(DISCOVERED)
    return Promise.resolve(undefined)
  })
})

describe('导入向导勾选步：表头全选三态与逐行联动', () => {
  it('默认勾选＝可勾全集（禁选行排除）呈现全选态；点击表头清空全部', async () => {
    render(<WorkspacesDialogHost />, { wrapper: createQueryWrapper() })
    await openGroupsStep()
    const header = screen.getByRole('checkbox', { name: '全选分组' })
    // 默认勾选后可勾行全勾：表头全选态（Base UI 半态经 aria-checked 暴露）
    expect(header).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('checkbox', { name: /^V1/ })).toHaveAttribute('aria-checked', 'false')

    await userEvent.click(header)
    // 清空全部：勾选集与行勾选视觉同步归零
    expect(useWorkspacesStore.getState().importChecked).toEqual([])
    expect(screen.getByRole('checkbox', { name: '全选分组' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(screen.getByRole('checkbox', { name: /^V2/ })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('checkbox', { name: /^V3/ })).toHaveAttribute('aria-checked', 'false')
  })

  it('逐行勾选联动回写表头三态（全选 → 半态 → 全不选）', async () => {
    render(<WorkspacesDialogHost />, { wrapper: createQueryWrapper() })
    const user = await openGroupsStep()
    const header = screen.getByRole('checkbox', { name: '全选分组' })

    await user.click(screen.getByRole('checkbox', { name: /^V2/ }))
    expect(useWorkspacesStore.getState().importChecked).toEqual([2])
    expect(header).toHaveAttribute('aria-checked', 'mixed')

    await user.click(screen.getByRole('checkbox', { name: /^V3/ }))
    expect(useWorkspacesStore.getState().importChecked).toEqual([])
    expect(header).toHaveAttribute('aria-checked', 'false')
  })

  it('全不选态点击表头＝全选可勾行（禁选行恒排除在全集外）', async () => {
    render(<WorkspacesDialogHost />, { wrapper: createQueryWrapper() })
    const user = await openGroupsStep()
    const header = screen.getByRole('checkbox', { name: '全选分组' })
    await user.click(header)
    expect(useWorkspacesStore.getState().importChecked).toEqual([])

    await user.click(header)
    // 全选集只含可勾行：撞车行 V1（index 1）不被勾入
    expect(useWorkspacesStore.getState().importChecked).toEqual([0, 2])
    expect(screen.getByRole('checkbox', { name: /^V2/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('checkbox', { name: /^V1/ })).toHaveAttribute('aria-checked', 'false')
    expect(header).toHaveAttribute('aria-checked', 'true')
  })

  it('半态点击表头＝补全为全选', async () => {
    render(<WorkspacesDialogHost />, { wrapper: createQueryWrapper() })
    const user = await openGroupsStep()
    const header = screen.getByRole('checkbox', { name: '全选分组' })

    await user.click(screen.getByRole('checkbox', { name: /^V2/ }))
    expect(header).toHaveAttribute('aria-checked', 'mixed')
    await user.click(header)
    expect(useWorkspacesStore.getState().importChecked).toEqual([0, 2])
    expect(header).toHaveAttribute('aria-checked', 'true')
  })
})

// —— 入口页地址候选下拉（全局候选，settings 键 importEntryUrlCandidates）——

describe('入口页地址候选下拉', () => {
  /** 打开导入弹窗并点击输入框左缘触发钮弹出候选浮层 */
  async function openEntryStepWithOverlay() {
    const user = userEvent.setup()
    act(() => {
      useWorkspacesStore.getState().beginImport('w1')
    })
    render(<WorkspacesDialogHost />, { wrapper: createQueryWrapper() })
    await user.click(screen.getByTestId('entry-url-candidates-trigger'))
    await screen.findByTestId('entry-url-candidates')
    return user
  }

  it('聚焦不弹下拉；点击触发钮弹出，全新安装零预置，空态提示引导新增', async () => {
    const user = userEvent.setup()
    act(() => {
      useWorkspacesStore.getState().beginImport('w1')
    })
    render(<WorkspacesDialogHost />, { wrapper: createQueryWrapper() })
    const input = screen.getByPlaceholderText('/swagger 或 https://host/swagger')
    input.focus()
    expect(screen.queryByTestId('entry-url-candidates')).not.toBeInTheDocument()

    await user.click(screen.getByTestId('entry-url-candidates-trigger'))
    // 输入框初值为空、浮层内没有任何候选行
    expect(useWorkspacesStore.getState().importEntryUrl).toBe('')
    expect(screen.queryByTestId('entry-url-candidates-row')).not.toBeInTheDocument()
    expect(screen.getByText('暂无候选，在下方新增。')).toBeInTheDocument()
  })

  it('浮层内新增候选：回车提交写穿 settings 键并出现在清单，草稿清空、浮层保持', async () => {
    await openEntryStepWithOverlay()
    const addInput = screen.getByTestId('entry-url-candidates-add-input')
    await userEvent.type(addInput, '/swagger/index.html{Enter}')

    expect(screen.getByTestId('entry-url-candidates-pick')).toHaveTextContent('/swagger/index.html')
    expect(addInput).toHaveValue('')
    expect(useSettingsStore.getState().importEntryUrlCandidates).toEqual({
      items: ['/swagger/index.html'],
    })
    expect(invokeMock).toHaveBeenCalledWith('set_setting', {
      key: 'importEntryUrlCandidates',
      value: { items: ['/swagger/index.html'] },
    })
    expect(screen.getByTestId('entry-url-candidates')).toBeInTheDocument()
  })

  it('新增行回车只写穿候选：不隐式提交表单触发发现，仍停入口步', async () => {
    const user = userEvent.setup()
    act(() => {
      useWorkspacesStore.getState().beginImport('w1')
    })
    render(<WorkspacesDialogHost />, { wrapper: createQueryWrapper() })
    // 主输入框已有地址：表单存在可接管的隐式提交路径（「发现服务」submit 钮）
    await user.type(
      screen.getByPlaceholderText('/swagger 或 https://host/swagger'),
      'https://host/swagger',
    )
    await user.click(screen.getByTestId('entry-url-candidates-trigger'))
    await screen.findByTestId('entry-url-candidates')

    await user.type(screen.getByTestId('entry-url-candidates-add-input'), '/x{Enter}')

    expect(useSettingsStore.getState().importEntryUrlCandidates).toEqual({ items: ['/x'] })
    expect(invokeMock).not.toHaveBeenCalledWith('service.import_discover', expect.anything())
    expect(useWorkspacesStore.getState().importStep).toBe('entry')
    expect(screen.getByTestId('entry-url-candidates')).toBeInTheDocument()
  })

  it('点选候选回填输入框并关闭浮层；再开时同值行打勾', async () => {
    useSettingsStore.setState({
      importEntryUrlCandidates: { items: ['/swagger/index.html', 'https://host/swagger'] },
    })
    const user = await openEntryStepWithOverlay()
    const picks = screen.getAllByTestId('entry-url-candidates-pick')
    expect(picks).toHaveLength(2)
    await user.click(picks[1]!)

    expect(useWorkspacesStore.getState().importEntryUrl).toBe('https://host/swagger')
    expect(screen.queryByTestId('entry-url-candidates')).not.toBeInTheDocument()

    // 再开浮层：回填值所在行呈选中打勾态（行容器 data-url 定位）
    await user.click(screen.getByTestId('entry-url-candidates-trigger'))
    const pickedRow = screen
      .getAllByTestId('entry-url-candidates-row')
      .find((row) => row.dataset.url === 'https://host/swagger')
    expect(pickedRow).toBeDefined()
    expect(pickedRow!.querySelector('svg')).not.toBeNull()
  })

  it('行尾删除钮逐条移除候选并写穿', async () => {
    useSettingsStore.setState({
      importEntryUrlCandidates: { items: ['/swagger/index.html', 'https://host/swagger'] },
    })
    await openEntryStepWithOverlay()
    // 行尾删除钮的可达名携带目标行地址，据此定位
    await userEvent.click(screen.getByRole('button', { name: '删除候选 /swagger/index.html' }))

    expect(useSettingsStore.getState().importEntryUrlCandidates).toEqual({
      items: ['https://host/swagger'],
    })
    expect(invokeMock).toHaveBeenCalledWith('set_setting', {
      key: 'importEntryUrlCandidates',
      value: { items: ['https://host/swagger'] },
    })
    expect(screen.getAllByTestId('entry-url-candidates-row')).toHaveLength(1)
  })

  it('键盘：浮层开着时主输入框 Enter 被拦截不提交表单；Esc（触发钮与输入框两路）只关浮层而 Dialog 保持', async () => {
    const user = userEvent.setup()
    useSettingsStore.setState({
      importEntryUrlCandidates: { items: ['/swagger/index.html', 'https://host/swagger'] },
    })
    await openEntryStepWithOverlay()
    const input = screen.getByPlaceholderText('/swagger 或 https://host/swagger')
    input.focus()

    // 浮层开着时主输入框 Enter 被拦截：「发现服务」不触发、浮层保持
    await user.keyboard('{Enter}')
    expect(invokeMock).not.toHaveBeenCalledWith('service.import_discover', expect.anything())
    expect(screen.getByTestId('entry-url-candidates')).toBeInTheDocument()

    // 输入框 Esc 只关浮层，Dialog 保持在场
    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('entry-url-candidates')).not.toBeInTheDocument()
    expect(screen.getByText('批量导入服务')).toBeInTheDocument()

    // 触发钮 Esc 同语义（焦点在钮上时也只关浮层）
    await user.click(screen.getByTestId('entry-url-candidates-trigger'))
    expect(screen.getByTestId('entry-url-candidates')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('entry-url-candidates')).not.toBeInTheDocument()
    expect(screen.getByText('批量导入服务')).toBeInTheDocument()
  })

  it('候选行焦点按 Esc：只关浮层不连坐关弹窗，焦点回主输入框', async () => {
    const user = userEvent.setup()
    useSettingsStore.setState({
      importEntryUrlCandidates: { items: ['/swagger/index.html', 'https://host/swagger'] },
    })
    await openEntryStepWithOverlay()
    // 焦点放到候选行的点选钮（浮层内无专属 Esc 处理的元素，事件会冒泡出浮层）
    screen.getAllByTestId('entry-url-candidates-pick')[0]!.focus()

    await user.keyboard('{Escape}')

    expect(screen.queryByTestId('entry-url-candidates')).not.toBeInTheDocument()
    expect(screen.getByText('批量导入服务')).toBeInTheDocument()
    expect(invokeMock).not.toHaveBeenCalledWith('service.import_discover', expect.anything())
    expect(screen.getByPlaceholderText('/swagger 或 https://host/swagger')).toHaveFocus()
  })

  it('满额（32 条）时新增按钮禁用并提示上限', async () => {
    useSettingsStore.setState({
      importEntryUrlCandidates: {
        items: Array.from({ length: IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT }, (_, i) =>
          i === 0 ? '/swagger/index.html' : `https://host${i}/swagger`,
        ),
      },
    })
    await openEntryStepWithOverlay()

    expect(screen.getByTestId('entry-url-candidates-add-button')).toBeDisabled()
    expect(screen.getByText('候选至多 32 条，无法继续新增')).toBeInTheDocument()
    // store 闸门兜底：满额时即使绕过按钮也无法再加
    expect(useSettingsStore.getState().addImportEntryUrlCandidate('https://one-more/swagger')).toBe(
      false,
    )
  })

  it('清单贴近整键字节上限时输入超限候选：新增按钮禁用、存储上限提示点名呈现、草稿保留', async () => {
    // 两条约 2000 字符候选（整键序列化 4017 字节，贴近 4096 字节上限）
    const longA = 'a'.repeat(2000)
    const longB = 'b'.repeat(2000)
    useSettingsStore.setState({ importEntryUrlCandidates: { items: [longA, longB] } })
    await openEntryStepWithOverlay()

    const addInput = screen.getByTestId('entry-url-candidates-add-input')
    await userEvent.type(addInput, 'x'.repeat(100))

    // 加入草稿后整键超字节上限：新增按钮禁用、点名提示出现（非满额提示）、
    // 草稿保留在输入框供删减
    expect(screen.getByTestId('entry-url-candidates-add-button')).toBeDisabled()
    expect(screen.getByText('候选清单已达存储上限，删除部分候选后可继续新增')).toBeInTheDocument()
    expect(screen.queryByText('候选至多 32 条，无法继续新增')).not.toBeInTheDocument()
    expect(addInput).toHaveValue('x'.repeat(100))
    // 提示态尚未提交：清单不变、不落库
    expect(useSettingsStore.getState().importEntryUrlCandidates.items).toEqual([longA, longB])
    expect(invokeMock).not.toHaveBeenCalledWith('set_setting', expect.anything())
  })

  it('点击浮层外部（浮层已开）关闭下拉', async () => {
    useSettingsStore.setState({
      importEntryUrlCandidates: { items: ['/swagger/index.html'] },
    })
    const user = await openEntryStepWithOverlay()
    expect(screen.getByTestId('entry-url-candidates')).toBeInTheDocument()

    // 「取消」按钮在浮层外：pointerdown 即收下拉，click 正常落按钮并关弹窗
    await user.click(screen.getByRole('button', { name: '取消' }))
    expect(screen.queryByTestId('entry-url-candidates')).not.toBeInTheDocument()
    expect(screen.queryByText('批量导入服务')).not.toBeInTheDocument()
  })
})

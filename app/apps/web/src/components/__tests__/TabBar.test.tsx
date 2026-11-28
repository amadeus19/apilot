import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TabBar } from '../layout/TabBar'
import { createQueryWrapper } from '@/test/render-providers'
import { makeEndpointNodeId } from '@/lib/tree-identity'
import { useResponseStore } from '@/features/http/response.store'
import { useDraftStore, type EndpointDraftData } from '@/features/workbench/draft.store'
import { useVariableStore } from '@/stores/variable.store'
import { useTabsStore, WORKSPACE_SETTINGS_TAB_ID } from '@/stores/tabs.store'

// TabBar 订阅树全量（Tab 方法徽章数据源）：测试环境无 Tauri，query 静默失败即可
const invokeMock = vi.hoisted(() => vi.fn().mockRejectedValue(new Error('no tauri in tests')))
vi.mock('@tauri-apps/api/core', () => ({ invoke: invokeMock }))

beforeEach(() => {
  useTabsStore.setState({ tabs: [], activeTabId: null })
  // 响应条目跨用例隔离（在途指示数据源；模块级 store 不随用例重置）
  useResponseStore.setState({ entries: {} })
})

describe('TabBar（消费 tabs store）', () => {
  it('空态提示（无 tab）', () => {
    render(<TabBar />, { wrapper: createQueryWrapper() })
    expect(screen.getByRole('tablist', { name: '标签栏' })).toBeInTheDocument()
    expect(screen.getByText('无打开的标签页')).toBeInTheDocument()
  })

  it('渲染 Tab 序列：激活 aria-selected、预览态标题去强调、详情 Tab 标题＝工作空间名', () => {
    const store = useTabsStore.getState()
    store.openEndpoint({ serviceId: 's1', key: 'k1', title: '接口A' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k2', title: '接口B' }, 'preview')
    store.openWorkspaceSettings({ workspaceId: 'w1', name: '空间一', mode: 'persistent' })
    render(<TabBar />, { wrapper: createQueryWrapper() })

    const tabs = screen.getAllByTestId('tabbar-tab')
    expect(tabs).toHaveLength(3)
    // 最后打开的详情 Tab 处于激活态
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[0]).toHaveAttribute('aria-selected', 'false')
    expect(tabs[0]).toHaveTextContent('接口A')
    expect(tabs[1]).toHaveAttribute('data-preview')
    expect(tabs[1]).not.toHaveAttribute('aria-selected', 'true')
    // 预览态＝标题去强调；斜体在中文上是合成倾斜，不作为线索
    expect(screen.getByText('接口B')).toHaveClass('text-muted-foreground')
    expect(screen.getByText('接口B')).not.toHaveClass('italic')
    expect(screen.getByText('接口A')).not.toHaveClass('text-muted-foreground')
    // 详情 Tab 标题＝工作空间名（数据；重命名经 setTabTitle 同步）
    expect(tabs[2]).toHaveTextContent('空间一')
  })

  it('详情 Tab 标题空值兜底字典文案', () => {
    const store = useTabsStore.getState()
    store.openWorkspaceSettings({ workspaceId: 'w1', name: '', mode: 'persistent' })
    render(<TabBar />, { wrapper: createQueryWrapper() })
    expect(screen.getByTestId('tabbar-tab')).toHaveTextContent('工作空间设置')
  })

  it('点击＝激活；双击＝预览转常驻', async () => {
    const user = userEvent.setup()
    const store = useTabsStore.getState()
    store.openEndpoint({ serviceId: 's1', key: 'k1', title: '接口A' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k2', title: '接口B' }, 'preview')
    render(<TabBar />, { wrapper: createQueryWrapper() })

    await user.click(screen.getByText('接口A'))
    expect(useTabsStore.getState().activeTabId).toBe(makeEndpointNodeId('s1', 'k1'))

    await user.dblClick(screen.getByText('接口B'))
    expect(useTabsStore.getState().tabs[1]?.preview).toBe(false)
    expect(useTabsStore.getState().activeTabId).toBe(makeEndpointNodeId('s1', 'k2'))
  })

  it('键盘：←→ 切换激活（焦点跟随）、Enter＝激活、Ctrl+Enter 不再转正', async () => {
    const user = userEvent.setup()
    const store = useTabsStore.getState()
    store.openEndpoint({ serviceId: 's1', key: 'k1', title: '接口A' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k2', title: '接口B' }, 'preview')
    render(<TabBar />, { wrapper: createQueryWrapper() })
    // roving tabindex：Tab 进入落激活行（接口B，最后打开）
    await user.tab()
    await user.keyboard('{ArrowLeft}')
    expect(useTabsStore.getState().activeTabId).toBe(makeEndpointNodeId('s1', 'k1'))
    // Enter＝激活（tablist 惯例）：激活移到焦点行
    await user.keyboard('{ArrowRight}')
    await user.keyboard('{Enter}')
    expect(useTabsStore.getState().activeTabId).toBe(makeEndpointNodeId('s1', 'k2'))
    // Ctrl+Enter 归全局发送命令（TabBar 不拦不转正）：预览标记保持
    await user.keyboard('{Control>}{Enter}{/Control}')
    expect(useTabsStore.getState().tabs[1]?.preview).toBe(true)
  })

  it('右键菜单：关闭其他 / 关闭右侧 / 关闭全部', async () => {
    const store = useTabsStore.getState()
    store.openEndpoint({ serviceId: 's1', key: 'k1', title: '接口A' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k2', title: '接口B' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k3', title: '接口C' }, 'persistent')
    render(<TabBar />, { wrapper: createQueryWrapper() })
    // 对接口B（中间行）开菜单：关闭右侧只余 A、B
    fireEvent.contextMenu(screen.getByText('接口B'))
    await userEvent.click(screen.getByText('关闭右侧标签页'))
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual(['接口A', '接口B'])
    fireEvent.contextMenu(screen.getByText('接口A'))
    await userEvent.click(screen.getByText('关闭其他标签页'))
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual(['接口A'])
    // 单 Tab：关闭其他 / 关闭右侧禁用，关闭全部仍可用
    fireEvent.contextMenu(screen.getByText('接口A'))
    expect(screen.getByText('关闭其他标签页')).toHaveAttribute('data-disabled')
    await userEvent.click(screen.getByText('关闭全部标签页'))
    expect(useTabsStore.getState().tabs).toHaveLength(0)
  })

  it('中键＝关闭对应 Tab', () => {
    const store = useTabsStore.getState()
    store.openEndpoint({ serviceId: 's1', key: 'k1', title: '接口A' }, 'persistent')
    render(<TabBar />, { wrapper: createQueryWrapper() })
    fireEvent(
      screen.getByTestId('tabbar-tab'),
      new MouseEvent('auxclick', { button: 1, bubbles: true }),
    )
    expect(useTabsStore.getState().tabs).toHaveLength(0)
  })

  it('关闭钮：关闭对应 Tab（激活指针按右邻语义由 store 裁决）', async () => {
    const user = userEvent.setup()
    const store = useTabsStore.getState()
    store.openEndpoint({ serviceId: 's1', key: 'k1', title: '接口A' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k2', title: '接口B' }, 'persistent')
    render(<TabBar />, { wrapper: createQueryWrapper() })

    await user.click(screen.getByRole('button', { name: '关闭 接口A' }))
    const state = useTabsStore.getState()
    expect(state.tabs.map((tab) => tab.id)).toEqual([makeEndpointNodeId('s1', 'k2')])
    expect(state.activeTabId).toBe(makeEndpointNodeId('s1', 'k2'))
  })

  it('工作空间详情 Tab 的关闭钮标签跟随工作空间名标题', () => {
    useTabsStore
      .getState()
      .openWorkspaceSettings({ workspaceId: 'w1', name: '空间一', mode: 'persistent' })
    render(<TabBar />, { wrapper: createQueryWrapper() })
    expect(screen.getByRole('button', { name: '关闭 空间一' })).toBeInTheDocument()
    void WORKSPACE_SETTINGS_TAB_ID
  })

  it('发送中的 Tab 标题旁有进行中 spinner，终态落定后自然摘除', () => {
    const store = useTabsStore.getState()
    store.openEndpoint({ serviceId: 's1', key: 'k1', title: '接口A' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k2', title: '接口B' }, 'persistent')
    const tabA = makeEndpointNodeId('s1', 'k1')
    useResponseStore.setState({
      entries: { [tabA]: { phase: 'sending', result: null, error: null, startedAt: Date.now() } },
    })
    render(<TabBar />, { wrapper: createQueryWrapper() })
    const tabs = screen.getAllByTestId('tabbar-tab')
    // 仅在途 Tab 有指示（切 Tab 后请求后台继续的可见线索）
    expect(within(tabs[0]!).getByTestId('tabbar-tab-spinner')).toBeInTheDocument()
    expect(within(tabs[1]!).queryByTestId('tabbar-tab-spinner')).not.toBeInTheDocument()
    // 语义经 role=status 交给读屏器（标签走字典同键）
    expect(within(tabs[0]!).getByRole('status')).toHaveAttribute('aria-label', '发送中…')
    // store 落定终态（结果由后台写回）后指示随订阅更新摘除（act 内更新
    // 触发已挂载组件重渲）
    act(() => {
      useResponseStore.setState({
        entries: { [tabA]: { phase: 'done', result: null, error: null, startedAt: null } },
      })
    })
    expect(within(tabs[0]!).queryByTestId('tabbar-tab-spinner')).not.toBeInTheDocument()
  })
})

describe('TabBar 拖拽重排与键盘移动通道', () => {
  /** jsdom 拖拽事件无 dataTransfer：fireEvent 形态参照 kv-editor 拖拽测试 */
  const dataTransfer = { setData: vi.fn(), effectAllowed: '' }

  function openThreeTabs(): void {
    const store = useTabsStore.getState()
    store.openEndpoint({ serviceId: 's1', key: 'k1', title: '接口A' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k2', title: '接口B' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k3', title: '接口C' }, 'persistent')
  }

  /**
   * 悬停点几何 mock：jsdom 无 DragEvent 构造、fireEvent 也注入不了 clientX，
   * 需要控制悬停半区的用例改由 fireDragOver / fireDrop 手派事件携带坐标，
   * 此 mock 提供 width 100 的度量（left 0，clientX 30＝左半 ratio 0.3、
   * 70＝右半 0.7）。不 mock 时几何全 0，组件回退 ratio 0.5＝后半。
   */
  function mockTabRect(): void {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 100,
    } as DOMRect)
  }

  /** jsdom 无 DragEvent 且 fireEvent 注入不了 clientX：手派原生事件携带坐标 */
  function fireDragOver(element: Element, clientX: number): void {
    const event = new Event('dragover', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clientX', { value: clientX })
    act(() => {
      element.dispatchEvent(event)
    })
  }

  function fireDrop(element: Element, clientX: number): void {
    const event = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clientX', { value: clientX })
    act(() => {
      element.dispatchEvent(event)
    })
  }

  it('dragStart → dragOver → drop：松手按落点调用 store 的 reorder', () => {
    openThreeTabs()
    render(<TabBar />, { wrapper: createQueryWrapper() })
    const [rowA, rowB] = screen.getAllByTestId('tabbar-tab')
    // 源 A（index 0）悬停 B（index 1）：jsdom 无几何度量，ratio 回退后半
    // ＝插到目标之后（B 的右缘）→ A 落到 B 之后
    fireEvent.dragStart(rowA!, { dataTransfer })
    fireEvent.dragOver(rowB!, { dataTransfer })
    fireEvent.drop(rowB!, { dataTransfer })
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual([
      '接口B',
      '接口A',
      '接口C',
    ])
  })

  it('目标左半悬停＝插到目标之前：虚影占位显示在插入位置，落位后清除', () => {
    openThreeTabs()
    render(<TabBar />, { wrapper: createQueryWrapper() })
    mockTabRect()
    const [rowA, , rowC] = screen.getAllByTestId('tabbar-tab')
    fireEvent.dragStart(rowA!, { dataTransfer })
    // 悬停 C 左半（clientX 30 / width 100＝ratio 0.3）
    fireDragOver(rowC!, 30)
    // 虚影占位在 C 之前（DOM 序：A B 虚影 C）
    const placeholder = screen.getByTestId('tabbar-drop-placeholder')
    expect(placeholder.previousElementSibling).toHaveTextContent('接口B')
    expect(placeholder.nextElementSibling).toHaveTextContent('接口C')
    fireDrop(rowC!, 30)
    vi.restoreAllMocks()
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual([
      '接口B',
      '接口A',
      '接口C',
    ])
    expect(screen.queryByTestId('tabbar-drop-placeholder')).not.toBeInTheDocument()
  })

  it('拖拽中途取消（dragEnd）虚影清除；拖拽中的源标签半透明标记', () => {
    openThreeTabs()
    render(<TabBar />, { wrapper: createQueryWrapper() })
    const [rowA, rowB] = screen.getAllByTestId('tabbar-tab')
    fireEvent.dragStart(rowA!, { dataTransfer })
    expect(rowA).toHaveClass('opacity-40')
    fireEvent.dragOver(rowB!, { dataTransfer })
    expect(screen.getByTestId('tabbar-drop-placeholder')).toBeInTheDocument()
    fireEvent.dragEnd(rowA!, { dataTransfer })
    expect(screen.queryByTestId('tabbar-drop-placeholder')).not.toBeInTheDocument()
    expect(rowA).not.toHaveClass('opacity-40')
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual([
      '接口A',
      '接口B',
      '接口C',
    ])
  })

  it('原位落点（拖自身左半右半、左邻右半）不下发 reorder、虚影不显示', () => {
    const store = useTabsStore.getState()
    store.openEndpoint({ serviceId: 's1', key: 'k1', title: '接口A' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k2', title: '接口B' }, 'persistent')
    render(<TabBar />, { wrapper: createQueryWrapper() })
    mockTabRect()
    const [rowA, rowB] = screen.getAllByTestId('tabbar-tab')
    // 拖自身左半（clientX 30）＝原位
    fireEvent.dragStart(rowA!, { dataTransfer })
    fireDragOver(rowA!, 30)
    expect(screen.queryByTestId('tabbar-drop-placeholder')).not.toBeInTheDocument()
    fireDrop(rowA!, 30)
    // 拖自身右半（clientX 70）＝插到自己右缘即原位
    fireEvent.dragStart(rowA!, { dataTransfer })
    fireDragOver(rowA!, 70)
    expect(screen.queryByTestId('tabbar-drop-placeholder')).not.toBeInTheDocument()
    fireDrop(rowA!, 70)
    // 拖 A 悬停 B 左半＝插到 B 之前即 A 原位
    fireEvent.dragStart(rowA!, { dataTransfer })
    fireDragOver(rowB!, 30)
    expect(screen.queryByTestId('tabbar-drop-placeholder')).not.toBeInTheDocument()
    fireDrop(rowB!, 30)
    vi.restoreAllMocks()
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual(['接口A', '接口B'])
  })

  it('拖过其他标签出现虚影后拖回源自身：陈旧虚影清除', () => {
    openThreeTabs()
    render(<TabBar />, { wrapper: createQueryWrapper() })
    const [rowA, rowB] = screen.getAllByTestId('tabbar-tab')
    fireEvent.dragStart(rowA!, { dataTransfer })
    // 悬停 B（无几何度量回退后半）＝插到 B 之后 → 虚影出现
    fireEvent.dragOver(rowB!, { dataTransfer })
    expect(screen.getByTestId('tabbar-drop-placeholder')).toBeInTheDocument()
    // 拖回源 A 自身：换算为原位（落点计划为 null），先前落点的虚影占位应清除
    fireEvent.dragOver(rowA!, { dataTransfer })
    expect(screen.queryByTestId('tabbar-drop-placeholder')).not.toBeInTheDocument()
  })

  it('预览标签可拖动：重排不改预览标记，全局唯一预览槽位随行走（回归）', () => {
    const store = useTabsStore.getState()
    store.openEndpoint({ serviceId: 's1', key: 'k1', title: '接口A' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k2', title: '接口B' }, 'preview')
    store.openEndpoint({ serviceId: 's1', key: 'k3', title: '接口C' }, 'persistent')
    render(<TabBar />, { wrapper: createQueryWrapper() })
    const tabB = makeEndpointNodeId('s1', 'k2')
    const [, rowB] = screen.getAllByTestId('tabbar-tab')
    expect(rowB).toHaveAttribute('data-preview')
    // 拖预览 B（index 1）到末位（jsdom 无几何度量，ratio 回退后半＝插到目标
    // 之后）：预览标记随行走
    fireEvent.dragStart(rowB!, { dataTransfer })
    fireEvent.dragOver(screen.getAllByTestId('tabbar-tab')[2]!, { dataTransfer })
    fireEvent.drop(screen.getAllByTestId('tabbar-tab')[2]!, { dataTransfer })
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual([
      '接口A',
      '接口C',
      '接口B',
    ])
    expect(useTabsStore.getState().tabs[2]).toMatchObject({ id: tabB, preview: true })
    // 打开新预览 Tab：替换发生在预览标签的当前位置（末位），非固定槽位
    store.openEndpoint({ serviceId: 's1', key: 'k4', title: '接口D' }, 'preview')
    const tabs = useTabsStore.getState().tabs
    expect(tabs.map((tab) => tab.title)).toEqual(['接口A', '接口C', '接口D'])
    expect(tabs[2]).toMatchObject({ id: makeEndpointNodeId('s1', 'k4'), preview: true })
  })

  it('重排不清响应条目、草稿与 BaseUrl 覆写（清理订阅按存活 id 集合判定，回归）', () => {
    useDraftStore.setState({ drafts: {} })
    useVariableStore.setState({ baseUrlOverrides: {} })
    const store = useTabsStore.getState()
    store.openEndpoint({ serviceId: 's1', key: 'k1', title: '接口A' }, 'persistent')
    store.openEndpoint({ serviceId: 's1', key: 'k2', title: '接口B' }, 'persistent')
    const tabA = makeEndpointNodeId('s1', 'k1')
    useResponseStore.setState({
      entries: { [tabA]: { phase: 'sending', result: null, error: null, startedAt: Date.now() } },
    })
    const draftData: EndpointDraftData = {
      method: 'GET',
      pathTemplate: '/ping',
      paramsJson: '[]',
      headersJson: '[]',
      body: null,
      bodyTruncated: false,
      sensitiveHeaderNames: [],
      sourceServiceId: 's1',
    }
    useDraftStore.setState({ drafts: { [tabA]: draftData } })
    useVariableStore.setState({ baseUrlOverrides: { [tabA]: 'https://override.example' } })
    render(<TabBar />, { wrapper: createQueryWrapper() })
    const [rowA, rowB] = screen.getAllByTestId('tabbar-tab')
    fireEvent.dragStart(rowA!, { dataTransfer })
    fireEvent.dragOver(rowB!, { dataTransfer })
    fireEvent.drop(rowB!, { dataTransfer })
    // 重排只动顺序：三个按存活 id 清理的条目原样保留
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual(['接口B', '接口A'])
    expect(useResponseStore.getState().entries[tabA]?.phase).toBe('sending')
    expect(useDraftStore.getState().drafts[tabA]?.pathTemplate).toBe('/ping')
    expect(useVariableStore.getState().baseUrlOverrides[tabA]).toBe('https://override.example')
  })

  it('键盘：焦点在标签上时 Alt+←/→ 左右移一位，不改激活、首末位不越界', () => {
    openThreeTabs()
    render(<TabBar />, { wrapper: createQueryWrapper() })
    // 初始激活＝最后打开的 C：移动 B 不改激活指针
    const activeC = makeEndpointNodeId('s1', 'k3')
    const [rowA, rowB] = screen.getAllByTestId('tabbar-tab')
    // B 左移一位
    fireEvent.keyDown(rowB!, { key: 'ArrowLeft', altKey: true })
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual([
      '接口B',
      '接口A',
      '接口C',
    ])
    expect(useTabsStore.getState().activeTabId).toBe(activeC)
    // B 已在首位：Alt+← 不越界
    fireEvent.keyDown(rowB!, { key: 'ArrowLeft', altKey: true })
    expect(useTabsStore.getState().tabs[0]?.title).toBe('接口B')
    // Alt+→ 移回原位
    fireEvent.keyDown(rowB!, { key: 'ArrowRight', altKey: true })
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual([
      '接口A',
      '接口B',
      '接口C',
    ])
    // 末位标签 Alt+→ 不越界
    const rowC = screen.getAllByTestId('tabbar-tab')[2]!
    fireEvent.keyDown(rowC, { key: 'ArrowRight', altKey: true })
    expect(useTabsStore.getState().tabs[2]?.title).toBe('接口C')
    expect(rowA).toBeInTheDocument()
  })

  it('无 Alt 修饰的方向键不移动（容器仍走切换激活）；焦点不在标签上时 Alt 移动不触发', () => {
    openThreeTabs()
    render(<TabBar />, { wrapper: createQueryWrapper() })
    const [, rowB] = screen.getAllByTestId('tabbar-tab')
    // 无 Alt 的 →：容器级切换激活（B → C），顺序不动
    fireEvent.keyDown(rowB!, { key: 'ArrowRight' })
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual([
      '接口A',
      '接口B',
      '接口C',
    ])
    expect(useTabsStore.getState().activeTabId).toBe(makeEndpointNodeId('s1', 'k3'))
    // 焦点不在标签上（对 tablist 容器派发，模拟容器自身持有焦点）：标签级
    // 移动 handler 不经手，容器对 Alt 修饰放行——顺序不动
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowLeft', altKey: true })
    expect(useTabsStore.getState().tabs.map((tab) => tab.title)).toEqual([
      '接口A',
      '接口B',
      '接口C',
    ])
  })
})

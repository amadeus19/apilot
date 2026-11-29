/**
 * 工作空间与服务域字典（en）：左栏工作空间树视图（两级树、
 * 右键动作、新建 / 重命名 / 删除 / 切换、服务编辑与删除、批量导入向导）
 * 与标题栏切换器。
 */
export const workspace = {
  // —— 树视图（加载失败态与搜索空态） ——
  loadFailedTitle: 'Failed to load workspaces',
  loadFailedRetry: 'Retry',
  searchNoResults: 'No matching workspaces or services',
  searchNoResultsHint: 'Try another keyword, or clear the search to restore the full tree.',
  searchClear: 'Clear search',

  // —— 树与底部动作 ——
  newWorkspace: 'New workspace',
  newService: 'New service',
  importEntry: 'Bulk import',
  /** 无文档地址＝纯手工容器，同步跳过 */
  serviceNoDoc: 'No document URL',

  // —— 工作空间详情页服务列表 ——
  serviceSectionTitle: 'Services',
  serviceEmptyTitle: 'No services yet',
  serviceStatusHeader: 'Status',
  serviceActionsHeader: 'Actions',
  serviceListEmpty: 'No services yet. Create one or bulk import from docs.',

  // —— 行动作（菜单项） ——
  actionSetCurrent: 'Set as current',
  /** 当前空间页头徽章（非当前空间才显示「设为当前」按钮） */
  currentBadge: 'Current',
  actionRename: 'Rename',
  actionEdit: 'Edit',
  actionDelete: 'Delete',

  // —— 双击设当前（行手势反馈） ——
  /** 切换成功的一次性 toast（action 位可切回原空间） */
  switchedToast: 'Switched to "{name}"',
  switchBack: 'Switch back',
  /** 工作空间行 title：双击手势提示 */
  doubleClickHint: 'Double-click to set as current workspace',
  /** 工作空间行折叠指示 title（箭头是唯一展开/收起命中区） */
  expand: 'Expand',
  collapse: 'Collapse',

  // —— 排序动作（拖拽的键盘替代通道） ——
  moveUp: 'Move up',
  moveDown: 'Move down',

  // —— 通用表单 ——
  cancel: 'Cancel',
  save: 'Save',

  // —— 工作空间表单与删除确认 ——
  wsNewTitle: 'New workspace',
  wsRenameTitle: 'Rename workspace',
  wsNameLabel: 'Name',
  /** 级联范围明示：删除接受数据消失 */
  wsDeleteTitle: 'Delete workspace',
  wsDeleteDescription:
    'This permanently deletes "{name}" with all its services, endpoints, test data, variables and workflows. This cannot be undone.',
  wsDeleteConfirm: 'Delete',

  // —— 服务表单与删除确认 ——
  serviceNewTitle: 'New service',
  serviceEditTitle: 'Edit service',
  serviceNameLabel: 'Service name',
  serviceDocUrlLabel: 'Document URL',
  serviceDocUrlPlaceholder: '/swagger/v1/swagger.json (optional)',
  serviceDeleteTitle: 'Delete service',
  serviceDeleteDescription:
    'This permanently deletes "{name}" with its endpoint definitions, test data and pins. This cannot be undone.',
  serviceDeleteConfirm: 'Delete',

  // —— 批量导入向导（Swashbuckle 入口页发现） ——
  importTitle: 'Bulk import services',
  importEntryLabel: 'Entry page URL',
  importEntryPlaceholder: '/swagger or https://host/swagger',
  importEntryHint: 'Fetches the Swashbuckle entry page and discovers swagger document groups.',
  importDiscoverAction: 'Discover',
  importDiscovering: 'Discovering…',
  importFoundCount: 'Discovered {count} groups',
  /** 勾选步表头全选无障碍名（全选集恒排除名称撞车行） */
  importSelectAll: 'Select all groups',
  /** 名称与现有服务重复（默认不勾选，可强行勾选，落库自动追加序号） */
  importExistsBadge: 'Duplicate name',
  importUrlExistsBadge: 'Duplicate URL',
  importImportAction: 'Import {count} services',
  importImporting: 'Importing…',
  importBack: 'Back',

  // —— 入口页地址候选（全局清单，用户维护；点选回填、
  //    行尾删除、底部新增） ——
  /** 输入框右缘候选触发钮的无障碍名兼悬浮提示 */
  importEntryCandidatesOpen: 'Entry page candidates',
  importEntryCandidatesEmpty: 'No candidates yet. Add one below.',
  /** 新增行的占位符兼 aria 标签（占位符类文案） */
  importEntryCandidatesAddPlaceholder: 'Type a URL and press Enter to add',
  importEntryCandidatesAdd: 'Add candidate',
  /** 行尾删除钮无障碍名与悬浮提示（{url} 位标识目标行） */
  importEntryCandidatesRemove: 'Remove candidate {url}',
  /** 满额提示（至多 32 条，写前拦截） */
  importEntryCandidatesLimit: 'Up to 32 candidates. Cannot add more.',
  /** 整键字节超限提示（候选清单落库单键 4096 字节，写前拦截） */
  importEntryCandidatesStorageFull:
    'The candidate list has reached its storage limit; remove some candidates to add more',
} as const

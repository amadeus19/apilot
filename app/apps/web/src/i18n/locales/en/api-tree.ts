/**
 * 接口树视图域（features/api-tree 消费）。
 */
export const apiTree = {
  // 树行
  pinnedGroup: 'Pinned',
  manualEndpoint: 'Manual endpoint',
  docService: 'Document URL configured (sync enabled)',
  // 服务可达性探测四态（树行徽标；可达短暂展示后自动退场，
  // 重探入口＝计数行全量刷新按钮）
  probeReachable: 'Service reachable',
  probeUnreachable: 'Service unreachable',
  probeUnknown: 'Reachability unknown',
  probeProbing: 'Probing…',
  // 徽标可见短词（原型形态；悬浮提示仍用上方全文键）
  probeTagReachable: 'Up',
  probeTagUnreachable: 'Down',
  probeTagUnknown: 'Unknown',
  probeTagProbing: 'Probing',
  // 同步徽标（接口名称旁小徽标；应用同步时写入，下次同步时清除）
  syncBadgeNew: 'New',
  syncBadgeChanged: 'Changed',
  syncBadgeNewHint: 'Endpoint added in the last sync; badge clears on the next sync',
  syncBadgeChangedHint: 'Endpoint changed in the last sync; badge clears on the next sync',
  countLine: '{services} services · {endpoints} endpoints',
  // 一键展开 / 收起（左栏搜索行尾部动作）
  expandAll: 'Expand all',
  collapseAll: 'Collapse all',
  // 搜索无结果
  searchNoResults: 'No matching endpoints',
  searchNoResultsHint: 'Try another keyword, or clear the search to restore the full tree.',
  searchClear: 'Clear search',
  // 菜单动作（动作文案不带「…」）
  open: 'Open',
  newService: 'New service',
  newEndpoint: 'New endpoint',
  newCategory: 'New category',
  syncService: 'Sync this service',
  /** 「同步此服务」置灰时的行尾原因徽标 */
  syncServiceNoDoc: 'No document URL',
  probeRefreshAll: 'Refresh reachability',
  edit: 'Edit',
  rename: 'Rename',
  pin: 'Pin',
  unpin: 'Unpin',
  moveUp: 'Move up',
  moveDown: 'Move down',
  delete: 'Delete',
  // 服务表单（新建 / 编辑共用一个对话框）
  serviceFormNewTitle: 'New service',
  serviceFormEditTitle: 'Edit service',
  serviceNameLabel: 'Service name',
  serviceDocUrlLabel: 'Document URL (optional)',
  serviceDocUrlPlaceholder: 'https://example.com/openapi.json',
  // 分类表单
  categoryFormNewTitle: 'New category',
  categoryFormRenameTitle: 'Rename category',
  categoryNameLabel: 'Category name',
  // 接口表单
  endpointFormNewTitle: 'New endpoint',
  endpointFormRenameTitle: 'Rename endpoint',
  endpointMethodLabel: 'Method',
  endpointPathLabel: 'Path template',
  endpointPathPlaceholder: '/users/{id}',
  endpointTitleLabel: 'Endpoint title',
  // 删除确认（级联范围明示）
  deleteEndpointTitle: 'Delete endpoint',
  deleteEndpointDescription:
    'This permanently deletes "{title}" along with its user data (body, params, headers) and pinned state. This cannot be undone.',
  deleteCategoryTitle: 'Delete category',
  deleteCategoryDescription:
    'This deletes the category "{title}"; its endpoints move up to the service scatter level. Endpoint data is unaffected.',
  deleteServiceTitle: 'Delete service',
  deleteServiceDescription:
    'This permanently deletes the service "{title}" with all its categories, endpoints, user data and pinned state. This cannot be undone.',
  deleteEndpointRefsCount: 'Referenced by {count} workflow(s):',
  confirmDelete: 'Delete',
  cancel: 'Cancel',
  save: 'Save',
  // 树加载失败（重试动作）
  loadFailedTitle: 'Failed to load the API tree',
  loadFailedRetry: 'Retry',
} as const

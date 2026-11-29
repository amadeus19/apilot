/**
 * 请求历史视图（features/history 消费：平铺列表、搜索、刷新、勾选与批删）。
 */
export const history = {
  loadMore: 'Load more',
  refresh: 'Refresh',
  loading: 'Loading…',
  // source 芯片（GUI / CLI 记录同现）
  sourceGui: 'GUI',
  sourceCli: 'CLI',
  // 相对时间四档（复数节点按 count 分支）
  relativeSeconds: { one: '{count} second ago', other: '{count} seconds ago' },
  relativeMinutes: { one: '{count} minute ago', other: '{count} minutes ago' },
  relativeHours: { one: '{count} hour ago', other: '{count} hours ago' },
  relativeDays: { one: '{count} day ago', other: '{count} days ago' },
  // 搜索无结果
  searchNoResults: 'No matching records',
  searchNoResultsHint: 'Try another keyword, or clear the search to see the full list.',
  searchClear: 'Clear search',
  // 列表加载失败（重试动作）
  loadFailedTitle: 'Failed to load history',
  loadFailedRetry: 'Retry',
  // 历史管理：行首 Checkbox 的无障碍标签
  selectRow: 'Select this record',
  // 状态芯片成词（取消 / 失败终态无状态码，以词代码）
  statusCancelled: 'Cancelled',
  statusFailed: 'Failed',
  // 底部状态栏（常驻）：三态全选框、已选计数、删除、历史总条数
  selectAllVisible: 'Select all',
  deselectAll: 'Deselect all',
  selectedCount: '{count} selected',
  deleteSelected: 'Delete',
  loadedCount: '{count} in total',
  // 右键菜单（打开 / 复制 URL / 删除）
  menuOpen: 'Open details',
  menuCopyUrl: 'Copy URL',
  menuDelete: 'Delete',
  // 删除确认（destructive）
  cancel: 'Cancel',
  confirmDelete: 'Delete',
  deleteConfirmTitle: 'Delete history records',
  deleteConfirmDescription: {
    one: 'Permanently delete {count} history record. Deleted records cannot be viewed again.',
    other: 'Permanently delete {count} history records. Deleted records cannot be viewed again.',
  },
} as const

/**
 * 接口 Tab 编辑器（features/workbench 消费）。
 */
export const editor = {
  send: 'Send',
  // sending 态按钮文案（点击＝取消在途请求）
  sendCancel: 'Cancel',
  // Body 页签：类型行（类型分段标签恒英文协议名，不入字典）、none 空态
  // 与文本系工具（格式化 / 自动换行）
  bodyEmpty: 'This request has no body',
  bodyFormat: 'Format',
  bodyFormatHintPlainText: 'Plain text needs no formatting',
  bodyFormatHintInvalidJson: 'Content is not valid JSON and cannot be formatted',
  bodyWordWrap: 'Word wrap',
  // ⋯更多菜单与删除确认（硬删除在同一事务中连带清除用户数据，
  // 级联范围在描述文案中明示）
  moreButton: 'More',
  deleteEndpoint: 'Delete',
  deleteConfirmTitle: 'Delete endpoint',
  deleteConfirmDescription:
    'This permanently deletes "{title}" along with its user data (body, params, headers) and pinned state. This cannot be undone.',
  deleteConfirmCancel: 'Cancel',
  deleteConfirmAction: 'Delete',
  // 请求级认证（Auth 页签）：七类型（纯注入型；UI 不展示未支持类型）
  authTypeLabel: 'Auth type',
  authTypeInherit: 'Inherit from workspace',
  authTypeNone: 'No auth',
  authTypeBearer: 'Bearer Token',
  authTypeBasic: 'Basic Auth',
  authTypeApiKeyHeader: 'API Key · Header',
  authTypeApiKeyQuery: 'API Key · Query',
  authTypeApiKeyCookie: 'API Key · Cookie',
  authInheritHint: 'Uses the auth configured in the workspace settings.',
  authNoneHint: 'This request is sent without authentication.',
  authTokenLabel: 'Token',
  authUsernameLabel: 'Username',
  authPasswordLabel: 'Password',
  authKeyLabel: 'Key',
  authValueLabel: 'Value',
  authFieldPlaceholder: 'Literal or {{variable}}',
  kvNamePlaceholder: 'Parameter',
  kvValuePlaceholder: 'Value',
  kvRemoveRow: 'Remove this row',
  kvRawModeHint:
    'This content cannot be parsed as key–value pairs and is being edited as raw text (saved as-is, no reformatting).',
  kvTypeLabel: 'Type',
  kvDescriptionLabel: 'Description',
  kvDescriptionPlaceholder: 'Description (for API doc sync)',
  // file 行值格的系统选择器入口（选定后行 value 持完整路径、显示文件名）
  kvPickFile: 'Choose File',
  // KV 表格列头（宿主面收敛：Headers 无类型列）
  kvColumnName: 'Parameter',
  kvColumnValue: 'Value',
  kvColumnType: 'Type',
  kvColumnDescription: 'Description',
  // 行启停勾选（禁用行保留在草稿中但不参与发送）
  kvRowEnabled: 'Enable this row',
  // 拖拽把手（行排序：原生拖拽或把手 Alt+↑/↓）
  kvReorderLabel: 'Reorder',
  kvReorderHint: 'Drag or press Alt+↑/↓ to move this row',
  // path 参数芯片（行名命中路径模板占位符）
  kvPathChipHint: 'Path parameter: fills the path template placeholder, not the query string',
  // 批量编辑（页签工具行：表格 ⇄ 每行一对键值的文本模式）
  kvBulkEdit: 'Bulk Edit',
  kvBulkHint: 'One "Parameter: Value" per line; existing rows only update the value',
  kvBulkApply: 'Apply',
  kvBulkCancel: 'Cancel',
  kvBulkMaskedHint: 'Sensitive values are masked; reveal them before bulk editing',
  settingsButton: 'Endpoint settings',
  settingsTitle: 'Endpoint settings',
  settingsClose: 'Close endpoint settings',
  entityTitleLabel: 'Title',
  entityCategoryLabel: 'Category',
  entityLockedHint: 'Title and category follow the synced document',
  categoryNone: 'Uncategorized',
  // 接口级超时覆写（user_data 域，抽屉「超时」行）：
  // null 继承全局 / 0 不限制 / >0 秒
  timeoutLabel: 'Request timeout',
  timeoutInherit: 'Inherit global',
  timeoutUnlimited: 'No limit',
  timeoutCustom: 'Custom',
  timeoutCustomLabel: 'Custom seconds',
  timeoutSecondsPlaceholder: '1–86400',
  breadcrumbLabel: 'Breadcrumb',
  breadcrumbLocateHint: 'Locate "{name}" in the API tree',
  draftLoadFailedTitle: 'Failed to load the draft',
  retry: 'Retry',
  // 草稿 Tab（历史恢复）：转正动作与页内说明
  saveAsEndpoint: 'Save as new endpoint',
  promotionNoService: 'No service to save into yet. Create a service first.',
  draftHeaderNotice:
    'Draft restored from history · not persisted until saved; discarded when closed',
  draftBodyTruncatedNotice:
    'The body exceeded the snapshot retention and only the truncated prefix is restored',
  headersMaskedHint: 'Sensitive header values are masked; the values are kept as-is',
  showSecrets: 'Show secrets',
  hideSecrets: 'Hide secrets',
  // 最终 URL 预览行（只读组合结果，与发送侧拼接口径一致）
  finalUrlLabel: 'Final URL',
  finalUrlCopy: 'Copy final URL',
  previewNoBaseUrl: 'No workspace BaseUrl configured; set one in workspace settings before sending',
  previewInvalidBaseUrl: 'The workspace BaseUrl must start with http:// or https://',
  // 路径模板形状非法的行内提示（与路径框错误描边同反馈面；合法形态含
  // 相对路径与绝对 URL 两种，占位符 {name} 属模板语法）
  pathInvalidHint:
    'The path must start with / or be a full http(s):// URL ({name} placeholders supported); spaces and ? are not allowed',
  // cURL 互操作（复制出口＝工具行按钮；导入入口＝⋯菜单＋粘贴对话框）
  copyAsCurl: 'Copy as cURL',
  curlImportMenu: 'Import from cURL',
  curlImportTitle: 'Import from cURL',
  curlImportDescription:
    'Paste a curl command to parse it into a new draft tab. Nothing is persisted until you save it as a new endpoint.',
  curlImportPlaceholder: "curl 'https://api.example.com/v1/users?page=1' …",
  curlImportCancel: 'Cancel',
  curlImportSubmit: 'Import',
  // 导入拒绝原因（前缀「第 {position} 个参数」按词位拼接）
  curlErrorAt: 'Argument {position}',
  curlErrorNotCurl: 'The command must start with curl.',
  curlErrorUnterminatedQuote: 'A quote is not closed.',
  curlErrorBadSyntax: 'The command cannot be parsed (e.g. a trailing backslash).',
  curlErrorMissingUrl: 'A URL argument is missing.',
  curlErrorMultipleUrl: 'Multiple URL arguments found.',
  curlErrorInvalidUrl: 'The URL must start with http:// or https://.',
  curlErrorUnsupportedFlag:
    'Unsupported option (only -X / -H / the -d family / --data-urlencode / -F and the URL are supported).',
  curlErrorMissingValue: 'This option is missing its value.',
  curlErrorBadMethod: 'The -X value must be one of the seven HTTP methods.',
  curlErrorBadHeader: '-H must be in the "Name: Value" form.',
  curlErrorFileSource: 'Using @file as the request data source is not supported.',
  curlErrorBadForm: '-F must be a field in the "name=value" or "name=@path" form.',
  curlErrorBadUrlencoded: '--data-urlencode must be in the "name=value" form.',
  curlErrorMixedBody: '-d and -F cannot be mixed.',
} as const

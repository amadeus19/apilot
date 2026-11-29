/**
 * 响应面板域（features/http 消费：状态行、三分区、错误三分、SSE 流式视图）。
 */
export const response = {
  // 状态行
  sending: 'Sending…',
  // 发送中内容区占位（安静提示：不放动作按钮——取消入口在地址栏按钮）
  waitingResponse: 'Waiting for response…',
  noResponse: 'No response',
  cancelled: 'Cancelled',
  // 三分区（Body / Headers 恒英文原样，不翻译）
  sentRequest: 'Sent request',
  // Body 视图（Pretty / Raw 恒英文原样）
  truncated: 'Truncated',
  // 分级徽标（全文＝响应体全量在手；预览＝超大响应仅前缀片段）
  tierFullMemory: 'Full body (memory)',
  tierFullFile: 'Full body (file)',
  tierPreview: 'Preview',
  tierFullMemoryHint: 'The full response body is held in memory',
  tierFullFileHint: 'The full response body is stored in a temp file',
  tierPreviewHint: 'Oversized responses keep only a prefix snippet and cannot be fully viewed',
  saveBody: 'Save',
  savedBody: 'Response body saved ({size})',
  saveCancelled: 'Save cancelled',
  loadFull: 'Load full',
  loadingFull: 'Loading {percent}%',
  backToPreview: 'Back to preview',
  sizeLimited: 'Full view is limited by size',
  toggleWrap: 'Word wrap',
  // 快照窗（Body 工具栏触发，独立窗口定格当前响应）
  snapshotButton: 'Snapshot window',
  snapshotButtonHint: 'Freeze the current response in a separate window',
  snapshotAlwaysOnTop: 'Always on top',
  snapshotEmpty: 'No response content in this snapshot window',
  snapshotFormat: 'Format',
  snapshotFormatInvalid: 'Content is not valid JSON',
  // 已发送请求分区（脱敏）
  showSecrets: 'Show secrets',
  hideSecrets: 'Hide secrets',
  copyUrl: 'Copy URL',
  copyAllHeaders: 'Copy all headers',
  copyAllHeadersHint: 'Sensitive header values are copied masked as ***',
  // Headers 页签过滤（子串、大小写不敏感）
  headersFilterLabel: 'Filter headers',
  headersFilterPlaceholder: 'Filter headers…',
  headersFilterEmpty: 'No matching headers',
  // 响应头「存为变量」（行内动作＋命名浮层）
  headerVariable: {
    actionLabel: 'Save {name} as variable',
    title: 'Save as variable',
    nameLabel: 'Variable name',
    secretLabel: 'Secret',
    targetCategory: 'Into active category: {name}',
    overwriteHint: 'A variable with this name exists; saving updates its value',
    save: 'Save',
    noActiveCategory: 'No active category — activate one before saving',
    openVariables: 'Open variables view',
    savedToast: 'Saved as variable {key}',
  },
  // 错误三分
  timeoutTitle: 'Request timed out',
  timeoutMessage: 'Terminated by the timeout setting',
  timeoutOpenSettings: 'Adjust timeout settings',
  errorTitle: 'Request failed',
  // SSE 流式视图
  streamButton: 'Stream',
  streamStop: 'Stop',
  streamDone: 'Stream ended',
  streamCancelled: 'Stream cancelled',
  streamErrorTitle: 'Streaming failed',
  streamReceived: 'Received {size}',
  streamBackToLatest: 'Back to latest',
  // 空态「发送请求」CTA（经草稿桥取当前编辑器草稿直接发送）
  emptySendCta: 'Send request',
  // Preview 视图（可渲染类型判定与提示）
  previewUnavailable:
    'Preview is only available for renderable types (HTML / images / PDF / text) — the current response is binary ({contentType}).',
  contentTypeNone: 'unknown type',
  previewFrameLabel: 'Response preview',
  // 格式 / 编码选择器（视图层口径：高亮语言、格式化可用性、按字节重解码）
  formatSelectorLabel: 'Body format',
  formatSelectorHint: 'Body format (affects highlighting and formatting availability)',
  charsetSelectorLabel: 'Body encoding',
  charsetSelectorHint: 'Body encoding (decodes the text again with this charset)',
  charsetDecodeFailed: 'Failed to decode as {charset}; showing UTF-8 instead.',
  // 接口文档预览抽屉（数据源＝同步定义侧元数据；仅同步接口有入口）
  docButton: 'Endpoint docs',
  docTitle: 'Endpoint docs',
  docClose: 'Close the docs drawer',
  docLoading: 'Loading docs…',
  docLoadFailed: 'Failed to load docs; please retry',
  docEmpty: 'No doc data yet; generated once the first sync is applied',
  docNoDescription: 'No description',
  docSummarySection: 'Summary',
  docParamsSection: 'Parameters',
  docParamLocation_path: 'Path parameters',
  docParamLocation_query: 'Query parameters',
  docParamLocation_header: 'Header parameters',
  docExamplePrefix: 'Example: ',
  docBodySection: 'Request body',
  docBodyNoFields: 'No field definitions',
  docBodyFormNoFields: 'Form request body (no field definitions)',
  docBodyExample: 'Request body example',
  docNoRequestBody: 'No request body',
  docResponsesSection: 'Responses',
  docResponseTrack: 'Presentation',
  docTrackSample: 'Sample',
  docTrackStructure: 'Structure',
  docSourceDefined: 'From the document definition',
  docSourceGenerated: 'Generated from schema',
  docResponseNoBody: 'No response body',
} as const

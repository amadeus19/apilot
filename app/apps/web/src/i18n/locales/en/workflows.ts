/**
 * 工作流域文案（工作流视图 / 画布编辑器 / 对话框）。
 * 「Workflow」「Join」为领域名，恒不翻译。
 */
export const workflows = {
  // 工作流视图
  emptyTitle: 'No workflows yet',
  emptyDescription:
    'Create a workflow to wrap a repeated sequence of API calls into one-click execution.',
  newWorkflow: 'New workflow',
  pasteWorkflow: 'Paste workflow',
  searchEmptyTitle: 'No matching workflows',
  searchClear: 'Clear search',
  newButton: 'New',
  newGroup: 'New group',
  rowRun: 'Run',
  rowStop: 'Stop',
  rowPin: 'Pin to status bar',
  rowUnpin: 'Unpin',
  rowMenuRename: 'Rename',
  rowMenuCopy: 'Copy',
  rowMenuDelete: 'Delete',
  rowMenuMoveUp: 'Move up',
  rowMenuMoveDown: 'Move down',
  rowMenuMoveToGroup: 'Move to group',
  rowMenuMoveOut: 'Move out of group',
  moveToGroupEmpty: 'No groups yet',
  runBlockedByIssues: 'This workflow has validation errors; open the editor to fix them first',
  runPassedToast: 'Workflow "{name}" passed',
  runFailedToast: 'Workflow "{name}" failed',
  rowRunningProgress: 'Running · {done}/{total}',
  copiedToast: 'Workflow "{name}" copied; switch workspaces to paste',
  pasteDisabledHint: 'Copy a workflow first (row context menu or editor toolbar)',

  // 分组（建 / 改名 / 删 / 归组）
  groupCreateTitle: 'New group',
  groupCreateDescription: 'Groups fold workflows together; rename or delete them any time.',
  groupRenameTitle: 'Rename group',
  groupDeleteTitle: 'Delete group',
  groupDeleteDescription:
    'This deletes the group "{name}"; its workflows move to ungrouped and are not deleted.',
  groupConfirm: 'Create',

  // 对话框
  createTitle: 'New workflow',
  createDescription: 'Name it now; adjust any time in the editor.',
  nameLabel: 'Name',
  namePlaceholder: 'Enter workflow name',
  renameTitle: 'Rename workflow',
  createConfirm: 'Create',
  renameConfirm: 'Save',
  cancel: 'Cancel',
  deleteTitle: 'Delete workflow',
  deleteDescription: 'This deletes the workflow "{name}". This cannot be undone.',
  deleteConfirm: 'Delete',

  // 粘贴工作流（跨空间复制粘贴）
  pasteDescription:
    'Paste "{name}" from the clipboard into this workspace; endpoint references resolve by stable key.',
  pasteNameSuffix: ' - Copy',
  pasteConfirm: 'Paste',
  pasteReportTitle: 'Pasted',
  pasteReportSummary: '{hits} endpoint references resolved · {misses} unresolved',
  pasteMissReasonNotFound: 'Endpoint not found in this workspace',
  pasteMissReasonAmbiguous: 'The same stable key exists in multiple services',
  pasteMissHint:
    'Unresolved nodes keep their stable keys and are marked invalid; open the editor to locate and rebind them.',
  pasteWritebackHint:
    'Categories written back to are not activated automatically; activate the target categories in the variables view after a run to make written values effective immediately.',
  pasteOpen: 'Open',
  pasteDone: 'Done',

  // 导出 / 导入（文件分发面；导入与粘贴共用一条解析链）
  rowMenuExport: 'Export',
  importWorkflow: 'Import workflow',
  exportedToast: 'Exported to {path}',
  importReportTitle: 'Imported',
  importMaskedHint:
    'Sensitive override values in the file were imported as masks and are unusable; open the editor to fill them in before running.',

  // 画布编辑器
  canvasEmptyTitle: 'The canvas is empty',
  canvasEmptyHint: 'Right-click the canvas or use "Add node" below to start composing.',
  canvasEmptyDropHint: 'You can also drop an endpoint from the API tree to create a request node.',
  toolbarAddNode: 'Add node',
  toolbarAddNodeHint: 'Place a node on the canvas (or right-click the canvas)',
  toolbarSave: 'Save',
  toolbarSaveDirtyLabel: 'Save (unsaved changes)',
  toolbarCopy: 'Copy workflow',
  toolbarCopyHint: 'Copy the whole workflow to the in-app clipboard (pasteable across workspaces)',
  toolbarFitView: 'Fit view',
  toolbarAutoLayout: 'Auto layout',
  toolbarAutoLayoutHint: 'Tidy up node positions automatically (Ctrl+Shift+L)',
  toolbarMinimap: 'Minimap',
  toolbarMinimapOn: 'Hide minimap',
  toolbarMinimapOff: 'Show minimap',
  toolbarRun: 'Run',
  toolbarRunHint: 'Run workflow (F5)',
  toolbarStop: 'Stop',
  toolbarStopHint: 'Stop the running execution (Shift+F5)',
  toolbarUndo: 'Undo',
  toolbarUndoHint: 'Undo the last edit (Ctrl+Z)',
  toolbarRedo: 'Redo',
  toolbarRedoHint: 'Redo the undone edit (Ctrl+Y / Ctrl+Shift+Z)',

  // 节点选择面板（右键空白画布 / 悬浮工具栏「添加节点」）
  pickerSearchPlaceholder: 'Search nodes…',
  pickerEmpty: 'No matching nodes',
  tempNodeLabel: 'New node',
  nodeName: 'Name',

  // 画布右键菜单（节点 / 边）
  canvasMenuCopy: 'Copy',
  canvasMenuPaste: 'Paste',
  canvasMenuRename: 'Rename',
  canvasMenuDelete: 'Delete',
  canvasMenuSelectAll: 'Select all',
  canvasMenuAutoLayout: 'Auto layout',
  canvasMenuRebind: 'Rebind from API tree',

  // 底部控制台（校验 / 执行双页签容器）
  consoleTabValidation: 'Validation',
  consoleTabExecution: 'Execution',
  consoleCollapse: 'Collapse console',
  consoleExpand: 'Expand console',

  // 执行面板与执行态视觉
  executionDuration: '{ms} ms',
  executionStatusPassed: 'Passed',
  executionStatusRunning: 'Running',
  executionStatusFailed: 'Failed',
  executionStatusQueued: 'Queued',
  executionStatusSkipped: 'Skipped',
  executionStatusCancelled: 'Cancelled',
  executionWritebackEntry: 'to "{category}" · value {value}',
  executionWritebackHint:
    'Writebacks do not activate categories; activate the target categories in the variables view for variable resolution to take effect immediately.',

  // 执行前校验（错误清单与定位）
  validationMissingStart: 'Start node is missing',
  validationOrphanNode: 'Node "{name}" is not connected to any edge',
  validationInvalidEdge: 'Invalid edge (source "{name}")',
  validationCycle: 'A cycle exists; execution would never terminate',
  validationConditionDefaultMissing: 'Condition node "{name}" lacks a Default outlet',
  validationParallelNoBranch: 'Parallel node "{name}" has no branches',
  validationJoinNoUpstream: 'Join node "{name}" does not converge any branch',
  validationRequestUnbound: 'Request node "{name}" is not bound to an endpoint',
  validationRequestInvalidRef: 'Endpoint referenced by request node "{name}" no longer exists',
  validationExpressionInvalid: 'Expression of condition node "{name}" cannot be parsed',
  validationVariableRefInvalid: 'Request node "{name}" contains an invalid variable reference',
  validationUpstreamNotRequest: 'Upstream of node "{name}" must be a request node',
  validationExtractRowInvalid: 'Extract node "{name}" lacks a product name',
  validationExtractWritebackIncomplete: 'Writeback branch of extract node "{name}" is incomplete',
  validationNodeReferenceAmbiguous:
    'Multiple upstream nodes produce an output with the same name; the reference is ambiguous',

  // 引用失效与重接
  requestInvalidHint: 'The referenced endpoint no longer exists.',
  requestRebindHint: 'Drag an endpoint from the API tree onto this node to rebind.',

  // 参数提取节点（单来源多规则：来源节点级选一次，
  // 逐规则取值路径与产物名）
  extractSourceLabel: 'Source',
  extractSourceJsonPath: 'Body',
  extractSourceHeader: 'Response header',
  extractSourceStatusCode: 'Status code',
  extractSourceText: 'Response text',
  extractPathLabel: 'Value path',
  extractPathPlaceholder: 'e.g. $.data.token',
  extractPathNotNeeded: 'No path',
  extractNameLabel: 'Product name',
  extractNamePlaceholder: 'e.g. token',
  extractAddRule: 'Add rule',
  extractRemoveRule: 'Remove rule',
  extractBulkEdit: 'Bulk edit',
  extractBulkHint: 'One "product: path" pair per line; same-name products update the path only.',
  extractBulkApply: 'Apply',
  extractBulkCancel: 'Cancel',
  extractUpstreamHint:
    'The upstream must be a request node; the product is read from its response. Products are referenced downstream as {{product}} (resolved via the connection).',

  // 参数提取节点写回分支（开关在界面上的名字是「存变量」）
  writebackLabel: 'Store variables',
  writebackProductLabel: 'Writeback value',
  writebackProductPlaceholder: 'Choose a product',
  writebackProductEmpty: 'Fill in the product name first',
  writebackCategoryLabel: 'Target category',
  writebackCategoryPlaceholder: 'Choose a variable category',
  writebackSecretLabel: 'Sensitive value',

  // 断言节点（行式规则 AND 组合）
  assertRulesLabel: 'Assert rules',
  assertAddRule: 'Add rule',
  assertRuleStatusCode: 'Status code equals',
  assertRuleJsonPath: 'JSONPath expected value',
  assertRuleExists: 'Exists',
  assertRuleContains: 'Contains',
  assertExpectedStatusCode: 'e.g. 200',
  assertExpectedValue: 'Expected value',
  assertContainsValue: 'Contains text',
  assertPathPlaceholder: 'e.g. $.data.token',
  assertContainsPathPlaceholder: 'Value path (empty checks the response body)',
  assertHint: 'All rules must pass; assertions apply to the upstream request response.',
  assertExpectedActual: 'Expected {expected} · Actual {actual}',
  assertActualOnly: 'Actual {actual}',

  // 条件判断节点（分支表达式与 Default 兜底）
  conditionBranchesLabel: 'Condition branches (IF / ELSE IF)',
  conditionAddBranch: 'Add branch',
  conditionRemoveBranch: 'Remove branch',
  conditionBranchEmpty: 'No expression set',
  conditionExpressionPlaceholder: 'e.g. {{login.status}} == 200',
  conditionReferenceHint:
    'Use {{node.status}} (status code) and {{node.body}} (raw response) to reference direct upstream request nodes.',
  conditionHint: 'Evaluated in order; the first matching branch takes its exit.',
  conditionDefaultHint: 'If nothing matches, the Default exit is taken.',
  branchDefault: 'Default',

  // Join / 并行 / 延时 / 重试节点
  joinModeLabel: 'Convergence mode',
  joinModeAll: 'Wait for all branches',
  joinModeAny: 'Any branch completes',
  joinHint: 'Converges parallel branches before continuing downstream.',
  delayDurationLabel: 'Wait duration (ms)',
  delayHint: 'Waits for a fixed duration, then continues downstream.',
  retryAttemptsLabel: 'Max retry attempts',
  retryIntervalLabel: 'Retry interval (ms)',
  retryHint:
    'Does not run on its own; it applies to the directly connected downstream node and retries it on failure with the configured attempts and interval.',

  // 请求节点（引用态与参数覆写）
  requestUnbound: 'Unbound',
  requestBindHint: 'Drag an endpoint from the API tree onto this node to bind it.',
  requestEndpoint: 'Endpoint',
  overridePath: 'Path parameters',
  overrideQuery: 'Query parameters',
  overrideBody: 'Body override',
  overrideBodyPlaceholder: 'Raw request body; empty follows the endpoint',
  overrideNamePlaceholder: 'Name',
  overrideValuePlaceholder: 'Value',
  requiredMarkTitle: 'Required parameter',
  valueCandidatesLabel: 'Insert extract reference',
  overrideTimeoutLabel: 'Timeout (ms)',
  overrideTimeoutPlaceholder: 'Empty follows endpoint and global',
  addRow: 'Add row',
  removeRow: 'Remove row',

  closeConfirmTitle: 'Unsaved changes',
  closeConfirmDescription: '"{names}" has unsaved changes. Save before closing?',
  closeConfirmSave: 'Save and close',
  closeConfirmDiscard: 'Close without saving',

  // 节点类型（名称 / 分组 / 选择面板说明）
  groupFlow: 'Flow',
  groupRequest: 'Request',
  groupData: 'Data',
  groupLogic: 'Logic',
  groupControl: 'Control',
  nodeStart: 'Start',
  nodeEnd: 'End',
  nodeRequest: 'Request',
  nodeExtract: 'Extract',
  nodeCondition: 'Condition',
  nodeParallel: 'Parallel',
  nodeJoin: 'Join',
  nodeDelay: 'Delay',
  nodeRetry: 'Retry',
  nodeAssert: 'Assert',

  // 节点选择面板的一句话说明
  nodeDescStart: 'Where the flow begins',
  nodeDescEnd: 'Where the flow ends',
  nodeDescRequest: 'Send an HTTP request',
  nodeDescExtract: 'Extract upstream response data',
  nodeDescCondition: 'Route the flow by an expression',
  nodeDescParallel: 'Run multiple branches in parallel',
  nodeDescJoin: 'Wait for all parallel branches',
  nodeDescDelay: 'Wait for a fixed duration',
  nodeDescRetry: 'Retry the downstream node on failure',
  nodeDescAssert: 'Assert on the upstream response',
} as const

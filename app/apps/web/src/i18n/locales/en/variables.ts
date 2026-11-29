/**
 * 变量域字典（en）：左栏变量树、变量配置页（键值表＋生效变量集）、
 * BaseUrl 候选与接口级覆写、认证转 Secret 变量、变量配置 Tab 标题。
 * 键集合一致性由编译期 satisfies 保证。
 */
export const variables = {
  // 左栏·变量树（两层树：全局分类置顶＋本空间分类；行菜单与激活切换）
  tree: {
    newCategory: 'New category',
    open: 'Open',
    activate: 'Activate',
    deactivate: 'Deactivate',
    rename: 'Rename',
    delete: 'Delete',
    copyVariable: 'Copy variable reference',
    moveUp: 'Move up',
    moveDown: 'Move down',
    loadFailedTitle: 'Failed to load variable categories',
    loadFailedRetry: 'Retry',
    emptyTitle: 'No variable categories',
    emptyDescription: 'Create a category to group variables and switch them as a set',
    /** 分类行折叠指示 title（箭头是唯一展开/收起命中区） */
    expand: 'Expand',
    collapse: 'Collapse',
    // 树搜索过滤空结果（清除通道回到左栏搜索框）
    searchNoResults: 'No matching categories or variables',
    searchNoResultsHint: 'Try another keyword, or clear the search to restore the full tree.',
    searchClear: 'Clear search',
  },
  // 重命名分类对话框
  renameDialog: {
    title: 'Rename category',
    description: 'The tree name and the config tab title update together',
    nameLabel: 'Category name',
    confirm: 'Rename',
    cancel: 'Cancel',
  },
  // 新建分类对话框
  newCategoryDialog: {
    title: 'New variable category',
    description: 'A category is a set of variables switched together',
    nameLabel: 'Category name',
    namePlaceholder: 'Enter category name…',
    globalLabel: 'Global category',
    globalHint: 'Global categories back every workspace and cannot be activated',
    create: 'Create',
    cancel: 'Cancel',
  },
  // 变量配置页（横幅＋键值表卡）
  config: {
    activeBadge: 'Active',
    globalBadge: 'Global',
    activate: 'Activate',
    deactivate: 'Deactivate',
    renameCategory: 'Rename category',
    deleteCategory: 'Delete category',
    deleteConfirmTitle: 'Delete variable category',
    deleteConfirmDescription:
      'This deletes "{name}" and all its variables; if it is active, activation is cleared as well. This cannot be undone.',
    deleteConfirmAction: 'Delete',
    deleteConfirmPending: 'Deleting…',
    cancel: 'Cancel',
    keyColumn: 'Variable',
    valueColumn: 'Value',
    secretColumn: 'Secret',
    addVariable: 'Add variable',
    addDialogTitle: 'Add variable',
    addDialogDescription: 'Variable names must be unique within a category',
    addKeyLabel: 'Variable name',
    addKeyPlaceholder: 'Enter variable name…',
    addValueLabel: 'Value',
    addValuePlaceholder: 'Enter variable value…',
    addSecretLabel: 'Mark as Secret',
    addSecretHint: 'Secret variables are masked by default in views and outputs',
    add: 'Add',
    deleteVariable: 'Delete variable {key}',
    deletedToast: 'Deleted variable {key}',
    undoDelete: 'Undo',
    editKey: 'Edit variable name {key}',
    emptyVariables: 'No variables',
    emptyVariablesHint:
      'Use "Add variable" to create key-value pairs; variables in the active category take effect as a set, and global ones always apply',
    // Secret 值列：默认掩码、眼睛临时明文、复制直接明文
    showSecret: 'Show plaintext',
    hideSecret: 'Hide plaintext',
    copySecret: 'Copy plaintext',
    categoryMissing: 'Category does not exist or has been deleted',
    // 横幅 meta 摘要行：变量数＋生效参与态
    metaVariableCount: '{count} variables',
    metaActiveChain: 'Highest priority in the effective set',
    metaNotInChain: 'Not activated; excluded from the effective set',
    metaGlobalChain: 'Global fallback in the effective set',
    effectivePreview: 'Effective preview',
  },
  // 生效预览面板（恒掩码，按兜底链呈现来源）
  effective: {
    priorityLabel: 'Effective priority',
    noActive: 'Not activated',
    finalLabel: 'Final set',
    sourceActive: 'Active category',
    sourceGlobal: 'Global',
    sourceBuiltin: 'Built-in',
    empty: 'No effective variables',
    searchPlaceholder: 'Search keys or values…',
    searchEmpty: 'No matching variables',
  },
  // 变量批量进出（分类导出 / 导入＋新增批量页签；导出默认脱敏）
  transfer: {
    exportButton: 'Export JSON',
    importButton: 'Import variables',
    exportTitle: 'Export "{name}"',
    exportDescription: 'Copies JSON to the clipboard; paste it into another category to import',
    exportSecretLabel: 'Include Secret plaintext values',
    exportSecretHint:
      'Exports masked (***) by default; when checked the clipboard carries Secret plaintext — paste with care',
    exportCopy: 'Copy JSON',
    importTitle: 'Import variables',
    importDescription:
      'Paste exported JSON ({ "variables": […] } or a bare array) to import rows into this category',
    importPasteLabel: 'JSON content',
    importPastePlaceholder: 'Paste JSON…',
    importInvalidJson: 'Not valid JSON — check the pasted content',
    importInvalidJsonAt: 'Line {line} is not valid JSON — check the pasted content',
    importInvalidShape: 'JSON does not match the variable list shape (a key field is required)',
    importInvalidShapeAt:
      'Entry {index} does not match the variable list shape (a key field is required)',
    importMaskSkipped: 'Value looks like an export mask; not imported',
    importStrategyLabel: 'Duplicate keys',
    importStrategySkip: 'Skip (keep existing values)',
    importStrategyOverwrite: 'Overwrite (imported values replace existing)',
    importSubmit: 'Import',
    importRowError: '{key}: {message}',
    importDone: 'Imported {count} variables',
    modeSingle: 'Single',
    modeBulk: 'Bulk',
    bulkLabel: 'Bulk key-value pairs',
    bulkPlaceholder: 'token: abc123\nhost: https://api.example.com',
    bulkHint: 'One pair per line, split at the first colon; bulk rows are created as non-Secret',
    bulkSubmit: 'Add in bulk',
    bulkMissingColon: 'Missing "key: value" separator colon',
    bulkEmptyKey: 'No key before the colon',
    bulkDuplicate: 'Duplicate variable name (within this batch)',
    bulkRowError: 'Line {line}: {message}',
  },
  // 变量配置 Tab 标题（TabBar 呈现；title＝分类名）
  tabTitle: 'Variables · {name}',
  // BaseUrl 候选下拉（工作空间设置页）
  baseUrlPicker: {
    openLabel: 'BaseUrl candidates',
    title: 'BaseUrl candidates',
    empty: 'No candidate URLs',
    addPlaceholder: 'Enter a new URL…',
    add: 'Add',
    remove: 'Delete candidate {url}',
  },
  // 接口级 BaseUrl 切换（地址栏地址块；内存级 Tab 会话态，纯地址选择；会话档＝所有 Tab 生效、退出即清）
  override: {
    buttonLabel: 'Switch BaseUrl',
    activeButtonLabel: 'BaseUrl switched to {url}',
    emptyBaseUrl: 'BaseUrl not configured',
    sessionSection: 'This session · all tabs',
    sessionEmpty: 'Not set · follows workspace',
    sessionClear: 'Clear session URL',
    pickSession: 'Set as session URL (all tabs): {url}',
    tabSection: 'This tab override',
  },
  // 环境快捷切换（地址栏环境块；激活分类＝环境整组切换）
  quickSwitch: {
    title: 'Environments',
    triggerLabel: 'Switch active environment',
    triggerActiveLabel: 'Current environment {name}, click to switch',
    noActive: 'None active',
    empty: 'No workspace categories yet',
    deactivateAll: 'Deactivate all',
  },
  // `{{` 变量联想下拉（编辑面输入 `{{` 触发；值预览 Secret 恒掩码）
  suggest: {
    empty: 'No matching variables',
    listLabel: 'Variable suggestions',
  },
  // hover 变量解析（闭合 {{键}} 引用悬浮出解析值，发送前可见）
  hover: {
    secretBadge: 'Secret variable',
    undefinedBadge: 'Undefined',
  },
  // 认证字面量转 Secret 变量（Auth 页签行内入口）
  toSecret: {
    buttonLabel: 'Convert to Secret variable',
    noCategoryError: 'No variable category available',
    converted: 'Converted to Secret variable {key}',
  },
  // 变量解析预览（响应区「已发送请求」页签；resolved 信息随发送响应附带）
  preview: {
    title: 'Variable resolution',
    resolvedUrlLabel: 'Resolved URL',
    copyUrl: 'Copy resolved URL',
    missedBadge: 'Unresolved',
    secretBadge: 'Secret',
    empty: 'No variables consumed in this send',
  },
} as const

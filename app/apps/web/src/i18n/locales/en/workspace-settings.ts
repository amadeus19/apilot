/**
 * 工作空间详情页（工作空间详情 Tab 内容）：身份横幅＋居中三卡分节；
 * 字段标签即语义锚点，无说明性赘述文案。
 */
export const workspaceSettings = {
  sectionBasic: 'General',
  sectionAuth: 'Authentication',
  nameLabel: 'Workspace name',
  baseUrlLabel: 'BaseUrl',
  baseUrlPlaceholder: 'https://api.example.com',
  authTypeLabel: 'Auth type',
  /** Tab 内容指针指向的空间已被删除 / 不可达时的空态 */
  notFound: 'Workspace does not exist or has been deleted',
  // 保存态回显：自动保存不可静默，保存中 / 已保存 / 失败三态必须可见
  saveSaving: 'Saving…',
  saveSaved: 'Saved',
  saveFailed: 'Save failed',
  saveRetry: 'Retry',
  /** 名称清空的行内校验（空名不落库，等待有效输入） */
  nameEmptyError: 'Name cannot be empty',
  // 横幅 meta 摘要行（BaseUrl · 认证方式 · 服务数）
  metaNoBaseUrl: 'No BaseUrl set',
  metaAuthNone: 'No auth configured',
  metaServicesCount: '{count} services',
} as const

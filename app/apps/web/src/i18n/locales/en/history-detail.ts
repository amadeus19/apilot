/**
 * 历史详情 Tab（只读全量留痕）。
 */
export const historyDetail = {
  // 只读声明（顶部恒在场：记录本体只展示；恢复动作只产出内存草稿副本）
  readOnlyNotice: 'Read-only record: shows everything about this run; restore it as a draft',
  // 恢复动作（快照缺失时禁用）
  restoreAsDraft: 'Restore as draft',
  // state 徽标
  statePassed: 'Passed',
  stateFailed: 'Failed',
  stateCancelled: 'Cancelled',
  copyRunId: 'Copy run ID',
  // 元信息表
  methodLabel: 'Method',
  urlLabel: 'URL',
  durationLabel: 'Duration',
  sourceLabel: 'Source',
  timeLabel: 'Time',
  errorCodeLabel: 'Error code',
  // 分区名
  sectionSummary: 'Summary',
  sectionRequest: 'Sent request',
  requestBody: 'Request body',
  sectionResponse: 'Response snapshot',
  noSnapshot: 'Snapshot missing',
  noResponse: 'No response snapshot',
  // 错误卡（failed；TIMEOUT 用响应面板同款文案）与取消中性卡
  errorCardTitle: 'Request failed',
  cancelledCard: 'The request was cancelled before completion; no response snapshot was kept',
  // 记录不存在（已被封顶修剪）
  notFoundTitle: 'Record not found',
  notFoundDescription: 'This run record may have been pruned',
} as const

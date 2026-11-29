/**
 * 状态栏：工作空间 / 同步 / 固定工作流三段文案；同步段聚合同步向导的运行态
 * （无空档文案——本次会话未跑同步时不渲染该段）。固定段是唯一可点击段
 * （点击即运行固定工作流）。
 */
export const statusBar = {
  workspaceNotSelected: 'No workspace selected',
  syncRunning: 'Syncing…',
  syncDone: { one: 'Synced {count} service', other: 'Synced {count} services' },
  syncPartialFailed: 'Synced {synced} · Failed {failed}',
  syncFailed: 'Sync failed',
  pinnedRun: 'Run pinned workflow',
} as const

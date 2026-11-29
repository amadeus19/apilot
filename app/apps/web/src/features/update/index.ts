/**
 * 更新域统一导出入口：域外（main 挂载就绪对话框与启动更新扫场、设置面板
 * 关于组）经 `@/features/update` 导入公开面；域内状态机 useUpdateFlow 走
 * 域内相对引用。
 */
export { UpdateReadyDialog } from './update-ready-dialog'
export { UpdateSection } from './update-section'
export { scheduleStartupUpdateSweep } from './update-check'

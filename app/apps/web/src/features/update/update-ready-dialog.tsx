import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@workspace/ui/components'
import { useUpdateFlow } from './use-update-flow'
import { useI18n } from '@/i18n'
import { useUpdatePromptStore } from '@/stores/update-prompt.store'

/**
 * 更新就绪确认对话框（纯视图）：下载校验通过 / boot 续接就绪包时弹出，
 * 对话框请求与安装动作均来自 stores/update-prompt（请求通道）与
 * useUpdateFlow（状态机）。标题、描述与主按钮文案按更新 / 回滚方向切换
 * （availableIsDowngrade），「稍后」与安装中文案不分方向。主按钮确认 =
 * Rust 校验后暂存安装请求，前端收尾 ack 后进入退出序列，序列末尾 spawn
 * 安装器；「稍后」= 保留就绪包，关于页落等待重启横幅（可重开本弹窗），
 * 下次启动续接。确认安装中锁定交互并就地呈现安装中文案（中途取消会让
 * 「应用将关闭」的告知语义断裂）。
 */
export function UpdateReadyDialog() {
  const { t } = useI18n()
  const pending = useUpdatePromptStore((s) => s.pending)
  const phase = useUpdateFlow((s) => s.phase)
  const availableIsDowngrade = useUpdateFlow((s) => s.availableIsDowngrade)
  const confirmInstall = useUpdateFlow((s) => s.confirmInstall)
  const postponeReady = useUpdateFlow((s) => s.postponeReady)
  const installingExit = phase === 'installing_exit'

  // 回滚方向的就绪包不跨启动保留，方向键随流程标志切换；「稍后」与安装
  // 进行中共用同一键，无方向变体
  const readyTitleKey = availableIsDowngrade
    ? 'settings.updateRollbackReadyTitle'
    : 'settings.updateReadyTitle'
  const readyDescKey = availableIsDowngrade
    ? 'settings.updateRollbackReadyDesc'
    : 'settings.updateReadyDesc'
  const installNowKey = availableIsDowngrade
    ? 'settings.updateRollbackNow'
    : 'settings.updateInstallNow'

  return (
    <Dialog
      open={pending !== null}
      onOpenChange={(open) => {
        // Esc / 点外与「稍后」同口径：保留就绪包落等待重启态；安装推进中不响应
        if (!open && !installingExit) postponeReady()
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t(readyTitleKey)}</DialogTitle>
          <DialogDescription>
            {installingExit
              ? t('settings.updateInstalling')
              : t(readyDescKey, { version: pending?.version ?? '' })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={postponeReady} disabled={installingExit}>
            {t('settings.updateLater')}
          </Button>
          <Button
            onClick={() => {
              void confirmInstall()
            }}
            disabled={installingExit}
          >
            {t(installNowKey)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

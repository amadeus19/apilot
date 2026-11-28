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
 * useUpdateFlow（状态机）。「立即安装」= Rust 校验后暂存安装请求，前端收尾
 * ack 后进入退出序列，序列末尾 spawn 安装器；「稍后」= 保留就绪包，关于页
 * 落等待重启横幅（可重开本弹窗），下次启动续接。确认安装中锁定交互并就地
 * 呈现安装中文案（中途取消会让「应用将关闭」的告知语义断裂）。
 */
export function UpdateReadyDialog() {
  const { t } = useI18n()
  const pending = useUpdatePromptStore((s) => s.pending)
  const phase = useUpdateFlow((s) => s.phase)
  const confirmInstall = useUpdateFlow((s) => s.confirmInstall)
  const postponeReady = useUpdateFlow((s) => s.postponeReady)
  const installingExit = phase === 'installing_exit'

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
          <DialogTitle>{t('settings.updateReadyTitle')}</DialogTitle>
          <DialogDescription>
            {installingExit
              ? t('settings.updateInstalling')
              : t('settings.updateReadyDesc', { version: pending?.version ?? '' })}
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
            {t('settings.updateInstallNow')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import {
  BanIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  LoaderCircleIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { Badge, Button, Switch } from '@workspace/ui/components'
import { cn } from 'cn'
import { AppLogo } from '@/components/common/AppLogo'
import { useUpdateFlow } from './use-update-flow'
import { BUSY_PHASES, CANCELLABLE_PHASES } from './use-update-flow'
import { ProgressRing } from './progress-ring'
import { etaPresentation, percentOf } from './download-metrics'
import { useI18n } from '@/i18n'
import { useAppVersion } from '@/lib/use-app-version'
import { useSettingsStore } from '@/stores/settings.store'
import { SettingRow, SettingRows } from '@/components/common/SettingRow'

/**
 * 更新段视图（纯视图）：版本块 + 检查更新按钮 + 流程区 + 自动检查开关。
 * 全部流程状态（phase / 进度 / 方向 / 版本）来自 useUpdateFlow 单一事实源，
 * 本组件不持有流程状态；就绪确认对话框在根挂载
 * （features/update/update-ready-dialog.tsx）。流程区按 phase 分派：
 * 连接 / 下载 / 校验准备＝环形进度区，失败 / 已取消 / 等待重启 / 可回滚＝
 * 状态横幅，其余阶段不渲染。
 */

// 状态横幅的语气档（边框与底色 token）
const TONE_BOX = {
  neutral: 'border-border bg-card',
  success: 'border-success/40 bg-success/10',
  warning: 'border-warning/40 bg-warning/10',
  destructive: 'border-destructive/40 bg-destructive/10',
} as const

const TONE_ICON = {
  neutral: 'text-muted-foreground',
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
} as const

type Tone = keyof typeof TONE_BOX

interface BannerDescriptor {
  tone: Tone
  Icon: typeof CircleAlertIcon
  text: string
  /** 动作按钮文案键；缺省无动作 */
  actionKey?: Parameters<ReturnType<typeof useI18n>['t']>[0]
  onAction?: () => void
}

export function UpdateSection() {
  const { t, formatBytes } = useI18n()
  const version = useAppVersion()
  const phase = useUpdateFlow((s) => s.phase)
  const received = useUpdateFlow((s) => s.received)
  const total = useUpdateFlow((s) => s.total)
  const speed = useUpdateFlow((s) => s.speed)
  const availableVersion = useUpdateFlow((s) => s.availableVersion)
  const availableIsDowngrade = useUpdateFlow((s) => s.availableIsDowngrade)
  const targetVersion = useUpdateFlow((s) => s.targetVersion)
  const stagedVersion = useUpdateFlow((s) => s.stagedVersion)
  const checkUpdates = useUpdateFlow((s) => s.checkUpdates)
  const startDownload = useUpdateFlow((s) => s.startDownload)
  const cancelDownload = useUpdateFlow((s) => s.cancelDownload)
  const reopenReadyDialog = useUpdateFlow((s) => s.reopenReadyDialog)
  // 自动检查更新开关（boot 静默检查的闸门；检查动作本体在 services/update-check）
  const autoCheckEnabled = useSettingsStore((s) => s.autoCheckUpdates.enabled)
  const setAutoCheckUpdates = useSettingsStore((s) => s.setAutoCheckUpdates)

  const busy = BUSY_PHASES.has(phase)
  const cancellable = CANCELLABLE_PHASES.has(phase)
  const preparing = phase === 'preparing'

  // 进度区数值：校验与准备阶段环已收满（无可量化进度），连接期在 0 待数据
  const percent = preparing ? 100 : percentOf(received, total)
  const eta = etaPresentation(received, total, speed)
  const etaText =
    eta.kind === 'hidden'
      ? null
      : eta.kind === 'soon'
        ? t('settings.updateEtaSoon')
        : eta.kind === 'seconds'
          ? t('settings.updateEtaSeconds', { seconds: eta.seconds })
          : t('settings.updateEtaMinutes', { minutes: eta.minutes })
  const secondLine =
    phase === 'connecting'
      ? t('settings.updateWaitingData')
      : phase === 'downloading'
        ? [`${formatBytes(speed)}/s`, etaText].filter(Boolean).join(' · ')
        : null

  // 状态横幅描述符（失败 / 已取消 / 等待重启 / 可回滚四态；回滚方向琥珀色）
  const banner: BannerDescriptor | null = (() => {
    switch (phase) {
      case 'failed_download':
        return {
          tone: 'destructive',
          Icon: CircleAlertIcon,
          text: t('settings.updateDownloadFailed', { version: targetVersion ?? '' }),
          actionKey: 'settings.updateRetry',
          onAction: () => {
            void startDownload()
          },
        }
      case 'failed_verify':
        return {
          tone: 'destructive',
          Icon: CircleAlertIcon,
          text: t('settings.updateVerifyFailed'),
          actionKey: 'settings.updateRetry',
          onAction: () => {
            void startDownload()
          },
        }
      case 'cancelled':
        return {
          tone: 'neutral',
          Icon: BanIcon,
          text: t('settings.updateCancelled', { version: targetVersion ?? '' }),
          actionKey: 'settings.updateRetryDownload',
          onAction: () => {
            void startDownload()
          },
        }
      case 'ready_waiting':
        // 回滚暂存包不跨启动保留（boot 扫场清理版本低于当前的暂存包），
        // 等待重启横幅按方向切换：回滚方向 warning 并声明重启后需重新下载
        if (availableIsDowngrade) {
          return {
            tone: 'warning',
            Icon: TriangleAlertIcon,
            text: t('settings.updateRollbackReadyWaiting', { version: stagedVersion ?? '' }),
            actionKey: 'settings.updateInstallNow',
            onAction: reopenReadyDialog,
          }
        }
        return {
          tone: 'success',
          Icon: CircleCheckIcon,
          text: t('settings.updateReadyWaiting', { version: stagedVersion ?? '' }),
          actionKey: 'settings.updateInstallNow',
          onAction: reopenReadyDialog,
        }
      case 'downgrade':
        return {
          tone: 'warning',
          Icon: TriangleAlertIcon,
          text: t('settings.updateDowngradeBadge', { version: availableVersion ?? '' }),
          actionKey: 'settings.updateRollbackToVersion',
          onAction: () => {
            void startDownload(availableVersion ?? undefined)
          },
        }
      default:
        return null
    }
  })()

  return (
    <>
      {/* 版本块 */}
      <div className="mt-5 flex items-center gap-3 rounded-lg border border-border bg-card p-4">
        <AppLogo className="size-10 shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">APilot</span>
            <Badge variant="secondary" className="font-mono text-micro">
              v{version}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t('settings.versionLabel')} {version} ·{' '}
            {t(import.meta.env.DEV ? 'settings.buildDebug' : 'settings.buildRelease')}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="ml-auto"
          onClick={() => {
            void checkUpdates()
          }}
          // 安装退出锁定与就绪弹窗在场时不可发起检查（守卫会忽略，按钮同步置灰）
          disabled={busy || phase === 'installing_exit' || phase === 'ready'}
        >
          {phase === 'checking' && (
            <LoaderCircleIcon data-icon="inline-start" className="animate-spin" />
          )}
          {phase === 'checking' ? t('settings.checkUpdatesChecking') : t('settings.checkUpdates')}
        </Button>
      </div>

      {/* 流程区：下载全链路＝环形进度区；
          终态横幅＝图标 + 文案 + 动作。回滚方向全程琥珀色区分。 */}
      {(phase === 'connecting' || phase === 'downloading' || preparing) && (
        <div
          className={cn(
            'mt-3 flex items-center gap-4 rounded-lg border p-3',
            availableIsDowngrade ? TONE_BOX.warning : TONE_BOX.neutral,
          )}
        >
          <ProgressRing
            value={percent}
            warn={availableIsDowngrade}
            busy={phase !== 'downloading'}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              {preparing
                ? t('settings.updatePreparing')
                : phase === 'connecting'
                  ? t('settings.updateConnecting')
                  : availableIsDowngrade
                    ? t('settings.updateDownloadingDowngrade', { version: targetVersion ?? '' })
                    : t('settings.updateDownloading', { version: targetVersion ?? '' })}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {formatBytes(received)} / {formatBytes(total)}
            </p>
            {secondLine !== null && (
              <p className="text-xs text-muted-foreground tabular-nums">{secondLine}</p>
            )}
          </div>
          {cancellable && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void cancelDownload()
              }}
            >
              {t('settings.updateCancelDownload')}
            </Button>
          )}
        </div>
      )}

      {banner && (
        <div
          className={cn(
            'mt-3 flex items-center gap-2 rounded-lg border p-3',
            TONE_BOX[banner.tone],
          )}
        >
          <banner.Icon className={cn('size-4 shrink-0', TONE_ICON[banner.tone])} />
          <p className="min-w-0 flex-1 text-xs text-foreground">{banner.text}</p>
          {banner.actionKey && (
            <Button variant="outline" size="sm" onClick={banner.onAction ?? (() => undefined)}>
              {t(banner.actionKey)}
            </Button>
          )}
        </div>
      )}

      {/* 自动检查更新开关 */}
      <div className="mt-3">
        <SettingRows>
          <SettingRow
            label={t('settings.autoCheckUpdates')}
            description={t('settings.autoCheckUpdatesDesc')}
            htmlFor="settings-auto-check-updates"
            control={
              <Switch
                id="settings-auto-check-updates"
                checked={autoCheckEnabled}
                onCheckedChange={setAutoCheckUpdates}
              />
            }
          />
        </SettingRows>
      </div>
    </>
  )
}

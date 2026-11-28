import { cn } from 'cn'

import {
  Radio,
  RadioGroup,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@workspace/ui/components'

import { useI18n, type DictKey } from '@/i18n'
import {
  ACCENTS,
  CLOSE_BEHAVIOR_ACTIONS,
  LOCALES,
  SYNC_PARALLEL_FETCH_MAX_CONCURRENCY,
  SYNC_PARALLEL_FETCH_MIN_CONCURRENCY,
  type AccentName,
  type CloseBehaviorAction,
  type LocalePreference,
  type ThemePreference,
} from '@/lib/settings-schema'
import { selectResolvedTheme, useSettingsStore } from '@/stores/settings.store'
import { SettingRow, SettingRows } from '@/components/common/SettingRow'

/**
 * 通用组：应用级偏好聚合——主题三态迷你预览卡（浅 / 深 / 跟随系统，
 * 各带窗口缩略示意）＋ 6 强调色板（即时生效，data-accent 通道）＋
 * 界面语言三态下拉 ＋ 关闭按钮行为三态下拉（每次询问 / 最小化到托盘 /
 * 退出应用），末尾「同步」小节承载同步向导并行拉取偏好。各设置行切换
 * 即时生效，持久化协议同（写失败不回滚）；跟随系统态显示解析行
 * （当前解析值）。
 */

/** 并行拉取数 8 档分段（与 schema 有界常量同口径的整数 1–8） */
const PARALLEL_CONCURRENCY_STEPS = [1, 2, 3, 4, 5, 6, 7, 8] as const

/** 色板静态代表值（globals.css 浅色 --primary，不随当前 accent 变）；
 * graphite 取中性灰而非近黑浅色主值——色板需在明暗两主题背景上均可辨 */
const ACCENT_SWATCH: Record<AccentName, string> = {
  indigo: 'oklch(0.546 0.16 258)',
  teal: 'oklch(0.54 0.11 172)',
  violet: 'oklch(0.54 0.18 300)',
  orange: 'oklch(0.55 0.14 45)',
  rose: 'oklch(0.55 0.17 15)',
  graphite: 'oklch(0.55 0 0)',
}

/** 窗口缩略示意：顶栏 + 内容两块。配色为固定中性色而非主题令牌——
 * 预览必须在明暗两主题下呈现一致，跟随令牌会随主题反转 */
function MiniWindow({ variant }: { variant: 'light' | 'dark' | 'split' }) {
  const light = { pane: 'bg-white', bar: 'bg-neutral-300', body: 'bg-neutral-200' }
  const dark = { pane: 'bg-neutral-800', bar: 'bg-neutral-600', body: 'bg-neutral-700' }
  const tone = variant === 'dark' ? dark : light
  return (
    <span
      aria-hidden
      className={cn(
        'mx-auto flex h-14 w-20 flex-col overflow-hidden rounded-md border border-border/60',
        variant !== 'split' && tone.pane,
      )}
    >
      {variant === 'split' ? (
        <span className="flex h-full">
          <span className="flex flex-1 flex-col gap-1 bg-white p-1.5">
            <span className="h-1.5 w-full rounded-sm bg-neutral-300" />
            <span className="h-4 w-full rounded-sm bg-neutral-200" />
          </span>
          <span className="flex flex-1 flex-col gap-1 bg-neutral-800 p-1.5">
            <span className="h-1.5 w-full rounded-sm bg-neutral-600" />
            <span className="h-4 w-full rounded-sm bg-neutral-700" />
          </span>
        </span>
      ) : (
        <>
          <span className={cn('mt-1.5 ml-1.5 h-1.5 w-8 rounded-sm', tone.bar)} />
          <span className={cn('mx-1.5 mt-1.5 h-6 w-auto rounded-sm', tone.body)} />
        </>
      )}
    </span>
  )
}

/** 主题卡单选项（Radio 自定义视觉）：选中态描边 + 悬停提亮由 data-checked
 * 驱动；roving tabindex / 方向键导航 / Space 选中由所在 RadioGroup 提供 */
function ThemeCard({
  value,
  label,
  children,
}: {
  value: ThemePreference
  label: string
  children: React.ReactNode
}) {
  return (
    <Radio
      value={value}
      className={cn(
        'flex w-24 flex-col gap-1.5 rounded-lg border p-2 pb-1.5 ring-border transition-colors hover:bg-accent focus-visible:ring-ring',
        'data-checked:border-primary data-checked:ring-2 data-checked:ring-primary',
      )}
    >
      {children}
      <span className="text-center text-xs leading-4 text-foreground">{label}</span>
    </Radio>
  )
}

/** 关闭按钮行为三态的标签键（下拉项文案经字典注入） */
const CLOSE_BEHAVIOR_LABEL_KEYS: Record<CloseBehaviorAction, DictKey> = {
  ask: 'settings.closeBehaviorAsk',
  tray: 'settings.closeBehaviorTray',
  exit: 'settings.closeBehaviorExit',
}

export function GeneralSection() {
  const { t, locale: resolvedLocale } = useI18n()
  const preference = useSettingsStore((s) => s.theme.preference)
  const accent = useSettingsStore((s) => s.theme.accent)
  const setThemePreference = useSettingsStore((s) => s.setThemePreference)
  const setAccent = useSettingsStore((s) => s.setAccent)
  const resolvedTheme = useSettingsStore(selectResolvedTheme)
  const localePreference = useSettingsStore((s) => s.locale.preference)
  const setLocalePreference = useSettingsStore((s) => s.setLocalePreference)
  const action = useSettingsStore((s) => s.closeBehavior.action)
  const setCloseBehavior = useSettingsStore((s) => s.setCloseBehavior)
  // 同步向导并行拉取偏好（全局设置键；调度在每次开始同步时读取）
  const parallelFetch = useSettingsStore((s) => s.syncParallelFetch.enabled)
  const setSyncParallelFetch = useSettingsStore((s) => s.setSyncParallelFetch)
  const parallelConcurrency = useSettingsStore((s) => s.syncParallelFetch.concurrency)
  const setSyncParallelFetchConcurrency = useSettingsStore((s) => s.setSyncParallelFetchConcurrency)

  const resolvedThemeText =
    resolvedTheme === 'dark' ? t('settings.themeDark') : t('settings.themeLight')
  const accentNameKey = {
    indigo: 'settings.accentIndigo',
    teal: 'settings.accentTeal',
    violet: 'settings.accentViolet',
    orange: 'settings.accentOrange',
    rose: 'settings.accentRose',
    graphite: 'settings.accentGraphite',
  } as const
  const valueLabel = resolvedLocale === 'en' ? t('settings.languageEn') : t('settings.languageZh')

  return (
    <section aria-label={t('settings.navGeneral')} className="p-6">
      <h2 className="text-sm font-medium">{t('settings.navGeneral')}</h2>
      <p className="mt-1 text-xs text-muted-foreground">{t('settings.navGeneralDesc')}</p>

      <div className="mt-5">
        <SettingRows>
          <SettingRow
            label={t('settings.themeLabel')}
            description={t('settings.themeDesc')}
            control={
              <RadioGroup
                aria-label={t('settings.themeLabel')}
                value={preference}
                onValueChange={(value) => setThemePreference(value as ThemePreference)}
                className="flex w-auto flex-row gap-2"
              >
                <ThemeCard value="light" label={t('settings.themeLight')}>
                  <MiniWindow variant="light" />
                </ThemeCard>
                <ThemeCard value="dark" label={t('settings.themeDark')}>
                  <MiniWindow variant="dark" />
                </ThemeCard>
                <ThemeCard value="system" label={t('settings.themeSystem')}>
                  <MiniWindow variant="split" />
                </ThemeCard>
              </RadioGroup>
            }
          />

          <SettingRow
            label={t('settings.accentLabel')}
            description={t('settings.accentDesc')}
            control={
              <RadioGroup
                aria-label={t('settings.accentLabel')}
                value={accent}
                onValueChange={(value) => setAccent(value as AccentName)}
                className="flex w-auto flex-row items-center gap-2"
              >
                {ACCENTS.map((name: AccentName) => (
                  <Radio
                    key={name}
                    value={name}
                    title={t(accentNameKey[name])}
                    style={{ backgroundColor: ACCENT_SWATCH[name] }}
                    className={cn(
                      'size-6 rounded-full ring-offset-card transition-shadow hover:ring-foreground/40 focus-visible:ring-offset-2',
                      'ring-1 ring-border',
                      'data-checked:ring-2 data-checked:ring-foreground data-checked:ring-offset-2',
                    )}
                  />
                ))}
              </RadioGroup>
            }
          />

          <SettingRow
            label={t('settings.languageLabel')}
            description={t('settings.languageDesc')}
            htmlFor="settings-locale"
            control={
              <Select
                value={localePreference}
                onValueChange={(value) => setLocalePreference(value as LocalePreference)}
              >
                <SelectTrigger
                  id="settings-locale"
                  className="w-40"
                  aria-label={t('settings.languageLabel')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LOCALES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {value === 'system'
                        ? t('settings.languageSystem')
                        : value === 'zh-CN'
                          ? t('settings.languageZh')
                          : t('settings.languageEn')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />

          <SettingRow
            label={t('settings.closeBehaviorLabel')}
            description={t('settings.closeBehaviorDesc')}
            htmlFor="settings-close-behavior"
            control={
              <Select
                value={action}
                onValueChange={(value) => setCloseBehavior(value as CloseBehaviorAction)}
              >
                <SelectTrigger
                  id="settings-close-behavior"
                  className="w-40"
                  aria-label={t('settings.closeBehaviorLabel')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CLOSE_BEHAVIOR_ACTIONS.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(CLOSE_BEHAVIOR_LABEL_KEYS[value])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
        </SettingRows>

        {/* 跟随系统的解析行：system 态显示当前解析值 */}
        {preference === 'system' && (
          <p className="mt-3 text-xs text-muted-foreground" data-testid="theme-resolved">
            {t('settings.themeSystemResolved', { value: resolvedThemeText })}
          </p>
        )}
        {localePreference === 'system' && (
          <p className="mt-3 text-xs text-muted-foreground" data-testid="locale-resolved">
            {t('settings.languageResolved', { value: valueLabel })}
          </p>
        )}
      </div>

      {/* ——「同步」小节：同步向导并行拉取偏好独立成块；
          开关常驻，并发数档随开关置灰（关闭＝串行调度，档位只在开启时有
          意义）。调度在每次开始同步时读取，运行中改设置不影响已在途的一轮 —— */}
      <div className="mt-6">
        <h3 className="text-sm font-medium">{t('settings.syncSectionTitle')}</h3>
        <div className="mt-3">
          <SettingRows>
            <SettingRow
              label={t('settings.parallelFetchLabel')}
              description={t('settings.parallelFetchDesc')}
              htmlFor="settings-parallel-fetch"
              control={
                <Switch
                  id="settings-parallel-fetch"
                  checked={parallelFetch}
                  onCheckedChange={setSyncParallelFetch}
                />
              }
            />
            <SettingRow
              label={t('settings.parallelFetchConcurrencyLabel')}
              description={t('settings.parallelFetchConcurrencyDesc')}
              control={
                // Base UI ToggleGroup 为数组值语义（档位值以字符串承载）：单值
                // 分段以单元素数组承载；再次点击当前项回传空数组——保持原档位
                <ToggleGroup
                  variant="outline"
                  value={[String(parallelConcurrency)]}
                  onValueChange={(values) => {
                    const parsed = Number(values[0])
                    if (
                      Number.isInteger(parsed) &&
                      parsed >= SYNC_PARALLEL_FETCH_MIN_CONCURRENCY &&
                      parsed <= SYNC_PARALLEL_FETCH_MAX_CONCURRENCY
                    ) {
                      setSyncParallelFetchConcurrency(parsed)
                    }
                  }}
                  disabled={!parallelFetch}
                  aria-label={t('settings.parallelFetchConcurrencyLabel')}
                >
                  {PARALLEL_CONCURRENCY_STEPS.map((step) => (
                    <ToggleGroupItem
                      key={step}
                      value={String(step)}
                      className="px-2.5 font-mono text-xs"
                      aria-label={String(step)}
                    >
                      {step}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              }
            />
          </SettingRows>
        </div>
      </div>
    </section>
  )
}

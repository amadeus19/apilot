import { Badge } from '@workspace/ui/components'
import { cn } from 'cn'

import { useI18n, type DictKey } from '@/i18n'
import { UpdateSection } from '@/features/update'

/**
 * 关于组：更新段（版本块 / 检查更新 / 自动检查开关，见 features/update）
 * ＋许可 / 文档链接＋Changelog 静态时间线（最新在前）。
 */

/** Changelog 静态数据源（静态起步）；
 * 条目文案进字典（settings.changelog*），类型徽章三色（新增=绿 / 改进=琥珀 / 修复=主色）。
 * 「变更」类条目（发布说明的 Changes 节）归入 improved 徽章：行为调整而非缺陷修复 */
type ChangelogType = 'new' | 'improved' | 'fixed'

/** 单条 changelog 条目：类型徽章＋条目文案键 */
type ChangelogItem = { type: ChangelogType; itemKey: DictKey }

/** 一个版本的卡片数据：版本号（v 前缀）＋发布徽章文案键（日期 YYYY-MM）
 * ＋导语键（每语言一句单行文案）＋条目列表 */
type ChangelogVersion = {
  version: string
  dateKey: DictKey
  introKey: DictKey
  items: ReadonlyArray<ChangelogItem>
}

/** 各版本时间线，最新在前 */
const CHANGELOG: ReadonlyArray<ChangelogVersion> = [
  {
    version: 'v0.9.5',
    dateKey: 'settings.changelogV095Date',
    introKey: 'settings.changelogV095Intro',
    items: [
      { type: 'fixed', itemKey: 'settings.changelogV095Item1' },
      { type: 'fixed', itemKey: 'settings.changelogV095Item2' },
      { type: 'fixed', itemKey: 'settings.changelogV095Item3' },
      { type: 'fixed', itemKey: 'settings.changelogV095Item4' },
    ],
  },
  {
    version: 'v0.9.4',
    dateKey: 'settings.changelogV094Date',
    introKey: 'settings.changelogV094Intro',
    items: [
      { type: 'new', itemKey: 'settings.changelogV094Item1' },
      { type: 'new', itemKey: 'settings.changelogV094Item2' },
      { type: 'improved', itemKey: 'settings.changelogV094Item3' },
      { type: 'improved', itemKey: 'settings.changelogV094Item4' },
      { type: 'improved', itemKey: 'settings.changelogV094Item5' },
      { type: 'improved', itemKey: 'settings.changelogV094Item6' },
      { type: 'fixed', itemKey: 'settings.changelogV094Item7' },
      { type: 'fixed', itemKey: 'settings.changelogV094Item8' },
    ],
  },
  {
    version: 'v0.9.3',
    dateKey: 'settings.changelogV093Date',
    introKey: 'settings.changelogV093Intro',
    items: [
      { type: 'new', itemKey: 'settings.changelogV093Item1' },
      { type: 'new', itemKey: 'settings.changelogV093Item2' },
      { type: 'new', itemKey: 'settings.changelogV093Item3' },
      { type: 'new', itemKey: 'settings.changelogV093Item4' },
      { type: 'improved', itemKey: 'settings.changelogV093Item5' },
      { type: 'improved', itemKey: 'settings.changelogV093Item6' },
      { type: 'improved', itemKey: 'settings.changelogV093Item7' },
      { type: 'fixed', itemKey: 'settings.changelogV093Item8' },
      { type: 'fixed', itemKey: 'settings.changelogV093Item9' },
      { type: 'fixed', itemKey: 'settings.changelogV093Item10' },
    ],
  },
  {
    version: 'v0.9.2',
    dateKey: 'settings.changelogV092Date',
    introKey: 'settings.changelogV092Intro',
    items: [
      { type: 'new', itemKey: 'settings.changelogV092Item1' },
      { type: 'new', itemKey: 'settings.changelogV092Item2' },
      { type: 'new', itemKey: 'settings.changelogV092Item3' },
      { type: 'fixed', itemKey: 'settings.changelogV092Item4' },
      { type: 'fixed', itemKey: 'settings.changelogV092Item5' },
    ],
  },
  {
    version: 'v0.9.1',
    dateKey: 'settings.changelogV091Date',
    introKey: 'settings.changelogV091Intro',
    items: [
      { type: 'fixed', itemKey: 'settings.changelogV091Item1' },
      { type: 'fixed', itemKey: 'settings.changelogV091Item2' },
      { type: 'fixed', itemKey: 'settings.changelogV091Item3' },
      { type: 'fixed', itemKey: 'settings.changelogV091Item4' },
      { type: 'fixed', itemKey: 'settings.changelogV091Item5' },
      { type: 'fixed', itemKey: 'settings.changelogV091Item6' },
      { type: 'new', itemKey: 'settings.changelogV091Item7' },
      { type: 'new', itemKey: 'settings.changelogV091Item8' },
      { type: 'new', itemKey: 'settings.changelogV091Item9' },
    ],
  },
  {
    version: 'v0.9.0',
    dateKey: 'settings.changelogV090Date',
    introKey: 'settings.changelogV090Intro',
    items: [
      { type: 'new', itemKey: 'settings.changelogV090Item1' },
      { type: 'new', itemKey: 'settings.changelogV090Item2' },
      { type: 'new', itemKey: 'settings.changelogV090Item3' },
      { type: 'new', itemKey: 'settings.changelogV090Item4' },
      { type: 'new', itemKey: 'settings.changelogV090Item5' },
      { type: 'new', itemKey: 'settings.changelogV090Item6' },
    ],
  },
]

/** 深字浅底：两主题下均以本档色作文字色（浅底为 15% 淡彩），
 * 不用 *-foreground（浅色主题下为白字，压淡彩底不可读） */
const TYPE_BADGE_CLASS: Record<ChangelogType, string> = {
  new: 'bg-success/15 text-success',
  improved: 'bg-warning/15 text-warning',
  fixed: 'bg-primary/10 text-primary',
}

/** 仓库相关外链：当前无部署域名，指向仓库路径约定 */
const REPO_URL = 'https://github.com/amadeus19/Apilot2'
const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE.txt`

const TYPE_LABEL_KEY = {
  new: 'settings.changelogNew',
  improved: 'settings.changelogImproved',
  fixed: 'settings.changelogFixed',
} as const

export function AboutSection() {
  const { t } = useI18n()

  return (
    <section aria-label={t('settings.navAbout')} className="p-6">
      <h2 className="text-sm font-medium">{t('settings.navAbout')}</h2>
      <p className="mt-1 text-xs text-muted-foreground">{t('settings.navAboutDesc')}</p>

      {/* 更新段（features/update）：状态机在 useUpdateFlow，本组件不感知 */}
      <UpdateSection />

      {/* 许可 / 文档链接 */}
      <div className="mt-3 flex items-center gap-2 text-xs">
        <a
          href={LICENSE_URL}
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          {t('settings.licenseLink')}
        </a>
        <span className="text-muted-foreground">·</span>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          {t('settings.docsLink')}
        </a>
      </div>

      {/* Changelog 时间线：类型徽章 + 条目列表，最新版本在前 */}
      <h3 className="mt-6 text-sm font-medium">{t('settings.changelogTitle')}</h3>
      {CHANGELOG.map(({ version, dateKey, introKey, items }) => (
        <div key={version} className="mt-3 rounded-lg border border-border p-4">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground">{version}</span>
            <Badge variant="secondary" className="font-mono text-micro">
              {t(dateKey)}
            </Badge>
          </div>
          <p className="mt-2 text-sm text-foreground">{t(introKey)}</p>
          <ul className="mt-3 space-y-1.5">
            {items.map(({ type, itemKey }) => (
              <li key={itemKey} className="flex items-start gap-2">
                <Badge
                  variant="ghost"
                  className={cn('mt-0.5 text-micro leading-3', TYPE_BADGE_CLASS[type])}
                >
                  {t(TYPE_LABEL_KEY[type])}
                </Badge>
                <span className="min-w-0 text-xs leading-4 text-muted-foreground">
                  {t(itemKey)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

import { z } from 'zod'

/**
 * settings 各键 value 的 Zod 校验：boot 载荷与 set_setting 前端侧共用。
 * 脏数据（解析失败）由调用方回退默认值并上报（safeParse + fallback），不炸启动。
 * 注意：Rust 侧白名单只管键名；value 结构校验唯一在此。
 */

export const THEME_PREFERENCES = ['light', 'dark', 'system'] as const
export const ACCENTS = ['indigo', 'teal', 'violet', 'orange', 'rose', 'graphite'] as const
export const LOCALES = ['system', 'zh-CN', 'en'] as const
export const LOG_LEVELS = ['error', 'warn', 'info', 'debug'] as const
export const UPDATE_SOURCE_KINDS = ['folder', 'cloud'] as const
/** 主窗口关闭按钮行为三态：ask＝弹窗询问（默认）/ tray＝最小化到托盘 / exit＝退出应用 */
export const CLOSE_BEHAVIOR_ACTIONS = ['ask', 'tray', 'exit'] as const
/** 存量配置的类型枚举（folder/cloud 两分前的 local/network/cloud 三分），
 * 仅作旧库 `type` 字段的兼容解析输入，不再对外写入 */
const UPDATE_SOURCE_LEGACY_TYPES = ['cloud', 'local', 'network'] as const
/** cloud 源默认仓库地址（baseUrl 落库 null = 使用该默认，用户可改可删） */
export const DEFAULT_CLOUD_BASE_URL = 'https://github.com/amadeus19/apilot'
/** 超时分段档位（不限制＝null 不入枚举，四档含默认由 UI 控件保证） */
export const HTTP_TIMEOUT_STEPS = [10, 30, 60] as const
export const HTTP_PROXY_MODES = ['none', 'custom'] as const

export type ThemePreference = (typeof THEME_PREFERENCES)[number]
export type AccentName = (typeof ACCENTS)[number]
export type LocalePreference = (typeof LOCALES)[number]
export type LogLevel = (typeof LOG_LEVELS)[number]
export type UpdateSourceKind = (typeof UPDATE_SOURCE_KINDS)[number]
export type CloseBehaviorAction = (typeof CLOSE_BEHAVIOR_ACTIONS)[number]
export type HttpTimeoutStep = (typeof HTTP_TIMEOUT_STEPS)[number]
export type HttpProxyMode = (typeof HTTP_PROXY_MODES)[number]
export type ResolvedTheme = Exclude<ThemePreference, 'system'>
export type ResolvedLocale = Exclude<LocalePreference, 'system'>

/** settings 键 `theme`：{"preference":"system","accent":"indigo"} */
export type ThemeSetting = { preference: ThemePreference; accent: AccentName }
export type LocaleSetting = { preference: LocalePreference }
export type DevModeSetting = { enabled: boolean }
export type LogLevelSetting = { level: LogLevel }
/** settings 键 `logDir`：null = 默认目录（LocalAppData），重启生效 */
export type LogDirSetting = { path: string | null }
/** settings 键 `updateSource`：软件版本更新渠道，kind 为来源判别字段。
 * folder 源用 path（本机 / UNC 目录，保存前 Rust 校验可达）；
 * cloud 源用 baseUrl（null = 默认仓库地址）与 mirrorPrefix（'' = 直连）。
 * 两类字段同键共存：切换类型落库时只改本类字段，另一类配置原样保留，
 * 切回即恢复。与同步（Sync）域的「更新」无关。
 */
export type UpdateSourceSetting = {
  kind: UpdateSourceKind
  path: string | null
  baseUrl: string | null
  mirrorPrefix: string
}
/** settings 键 `autoCheckUpdates`：boot 后自动检查更新开关（关 = 仅手动检查） */
export type AutoCheckUpdatesSetting = { enabled: boolean }
/** settings 键 `closeBehavior`：主窗口关闭按钮行为（弹窗询问的记住动作也落此键） */
export type CloseBehaviorSetting = { action: CloseBehaviorAction }
/** settings 键 `syncParallelFetch`：同步向导「并行拉取」偏好记忆（开＝多个
 *  服务的文档拉取并行进行，同一时刻至多 concurrency 个、其余排队；全局偏好，
 *  不随工作空间切换） */
export type SyncParallelFetchSetting = { enabled: boolean; concurrency: number }
/** 并行拉取并发数的有界档位（整数 1–8；界面分段与 store 写前校验同口径，
 *  库内越界经 schema 整键判脏回默认） */
export const SYNC_PARALLEL_FETCH_MIN_CONCURRENCY = 1
export const SYNC_PARALLEL_FETCH_MAX_CONCURRENCY = 8
/** 并行拉取并发数默认档（库内缺字段合并回此值） */
export const SYNC_PARALLEL_FETCH_DEFAULT_CONCURRENCY = 4
/** settings 键 `importEntryUrlCandidates`：批量导入「入口页地址」的全局候选
 *  清单（完全由用户在下拉内逐条维护；全局生效不随工作空间，重启保持）。
 *  有界：至多 32 条、每条非空且不超过 2048 字符 */
export type ImportEntryUrlCandidatesSetting = { items: string[] }
/** 入口页地址候选的条数上限（界面层写前拦截；库内越界按脏值整体回退默认） */
export const IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT = 32
/** 入口页地址候选的单条长度上限（界面层 maxLength 物理拦截；库内越界判脏） */
export const IMPORT_ENTRY_URL_CANDIDATES_MAX_LENGTH = 2048
/** settings 单键 value 序列化后的字节数上限，与 Rust 侧
 * `MAX_SETTING_VALUE_BYTES` 同值（Rust 侧对账测试钉住）：超限写入会被
 * 拒绝（SETTINGS_VALUE_TOO_LARGE），故大值键的写入口在写前按此拦截 */
export const SETTING_VALUE_MAX_BYTES = 4096

/**
 * 入口页地址候选整键的字节数（按落库序列化形态 `{"items":[…]}` 的 UTF-8
 * 字节计）：条数与单条长度之外的第二道界线——32 条长候选的整键体积仍可能
 * 顶到单键字节上限，须在写入口按此拦截。
 */
export function importEntryUrlCandidatesByteSize(items: readonly string[]): number {
  return new TextEncoder().encode(JSON.stringify({ items })).length
}
/** settings 键 `shell.leftPanelWidth`：左栏宽度持久化（px；null = 未定制） */
export type ShellLeftPanelWidthSetting = { width: number | null }
/** settings 键 `keybindings`：命令键位覆盖表（仅存覆盖项；null = 显式清空） */
export type KeybindingsOverrides = Record<string, string | null>
/** settings 键 `workflowPins`：每工作空间至多一个的状态栏固定工作流
 * （workspaceId → workflowId；UI 偏好非业务数据，工作流被删后由消费方自愈隐藏） */
export type WorkflowPinsSetting = Record<string, string>
/** settings 键 `http` 的代理段：mode＝none（默认）| custom（url 必填，Rust 侧写前校验） */
export type HttpProxySetting = { mode: HttpProxyMode; url: string | null }
/** settings 键 `responseSnapshotWindow`：响应快照小窗的位置尺寸与置顶
 * 记忆（逻辑像素，与建窗侧同口径整体读写；null = 尚无记忆，建窗用默认几何） */
export type ResponseSnapshotWindowSetting = {
  x: number
  y: number
  width: number
  height: number
  alwaysOnTop: boolean
}
/** settings 键 `http`：全局 HTTP 行为（机器与网络语境，不随工作空间切换）。
 * timeoutSeconds：null＝不限制（默认）| 正整数秒（档位 10/30/60 由 UI 控件保证）；
 * redirect：跟随 3xx（上限固定 10）；tlsVerify：默认校验；
 * proxy：不使用（默认）/ 自定义（scheme 自动判别 http / https / socks5）。
 */
export type HttpSetting = {
  timeoutSeconds: number | null
  redirect: boolean
  tlsVerify: boolean
  proxy: HttpProxySetting
}

// schema 校验「存在但损坏」：字段 optional（缺失=默认），非法枚举/类型才会失败
const themeSettingSchema: z.ZodType<Partial<ThemeSetting>> = z.object({
  preference: z.enum(THEME_PREFERENCES).optional(),
  accent: z.enum(ACCENTS).optional(),
})

const localeSettingSchema: z.ZodType<Partial<LocaleSetting>> = z.object({
  preference: z.enum(LOCALES).optional(),
})

const devModeSettingSchema: z.ZodType<Partial<DevModeSetting>> = z.object({
  enabled: z.boolean().optional(),
})

const logLevelSettingSchema: z.ZodType<Partial<LogLevelSetting>> = z.object({
  level: z.enum(LOG_LEVELS).optional(),
})

const logDirSettingSchema: z.ZodType<Partial<LogDirSetting>> = z.object({
  path: z.string().nullable().optional(),
})

/**
 * updateSource 载荷宽容形态：kind 判别（现行）+ type 存量兼容 + 两类专属字段。
 * 解析与规范化在 parseUpdateSource（输出类型含判别推导，泛型 parseOne 不适配）。
 */
const updateSourceCompatSchema = z.object({
  kind: z.enum(UPDATE_SOURCE_KINDS).optional(),
  type: z.enum(UPDATE_SOURCE_LEGACY_TYPES).optional(),
  path: z.string().nullable().optional(),
  baseUrl: z.string().nullable().optional(),
  mirrorPrefix: z.string().optional(),
})

const autoCheckUpdatesSettingSchema: z.ZodType<Partial<AutoCheckUpdatesSetting>> = z.object({
  enabled: z.boolean().optional(),
})

const closeBehaviorSettingSchema: z.ZodType<Partial<CloseBehaviorSetting>> = z.object({
  action: z.enum(CLOSE_BEHAVIOR_ACTIONS).optional(),
})

// 并发数有界约束（整数 1–8）直接进 schema：库内越界（非整数 / 低于下界 /
// 高于上界）safeParse 失败，经 parseOne 整键判脏回默认并登记
const syncParallelFetchSettingSchema: z.ZodType<Partial<SyncParallelFetchSetting>> = z.object({
  enabled: z.boolean().optional(),
  concurrency: z
    .number()
    .int()
    .min(SYNC_PARALLEL_FETCH_MIN_CONCURRENCY)
    .max(SYNC_PARALLEL_FETCH_MAX_CONCURRENCY)
    .optional(),
})

// 候选有界约束（条数 / 单条长度）直接进 schema：库内越界（数组超长、元素
// 空串或超限）safeParse 失败，经 parseOne 整体判脏回退默认并登记
const importEntryUrlCandidatesSettingSchema: z.ZodType<Partial<ImportEntryUrlCandidatesSetting>> =
  z.object({
    items: z
      .array(z.string().min(1).max(IMPORT_ENTRY_URL_CANDIDATES_MAX_LENGTH))
      .max(IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT)
      .optional(),
  })

const shellLeftPanelWidthSettingSchema: z.ZodType<Partial<ShellLeftPanelWidthSetting>> = z.object({
  width: z.number().int().min(0).max(8192).nullable().optional(),
})

const keybindingsSchema: z.ZodType<Partial<KeybindingsOverrides>> = z.record(
  z.string(),
  z.string().nullable(),
)

// 键与值都要求非空字符串：空串 id 无业务语义，出现即整键判脏回退默认
const workflowPinsSchema: z.ZodType<Partial<WorkflowPinsSetting>> = z.record(
  z.string().min(1),
  z.string().min(1),
)

/** 代理段解析：字段齐全才合法（custom 缺 url 与 Rust 写前校验同口径——
 * 缺 url 的半成品整体判脏，回退默认并登记，避免半对象经浅合并破坏类型完备） */
const httpProxySettingSchema: z.ZodType<HttpProxySetting> = z.object({
  mode: z.enum(HTTP_PROXY_MODES),
  url: z.string().nullable(),
})

const httpSettingSchema: z.ZodType<Partial<HttpSetting>> = z.object({
  // 超时宽松解析（null | 正整数）；档位约束由 UI 分段控件保证，与 Rust 侧
  // 上限护栏（1..=86400）各自为政：库内超档值不至于炸启动
  timeoutSeconds: z.number().int().positive().nullable().optional(),
  redirect: z.boolean().optional(),
  tlsVerify: z.boolean().optional(),
  proxy: httpProxySettingSchema.optional(),
})

/** 快照小窗记忆整键（字段齐全才合法）：半对象整体判脏回 null，避免半
 * 记忆被建窗侧部分采用造成几何漂移；数值不加整型约束（缩放换算可能带小数） */
const responseSnapshotWindowSettingSchema: z.ZodType<ResponseSnapshotWindowSetting> = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  alwaysOnTop: z.boolean(),
})

export const SETTINGS_DEFAULTS = {
  theme: { preference: 'system', accent: 'indigo' },
  locale: { preference: 'system' },
  devMode: { enabled: false },
  logLevel: { level: 'info' },
  logDir: { path: null },
  // 首装默认云服务源（baseUrl null = 内置默认仓库地址）：存量已落库值不受
  // 此处影响（缺失键才回默认，解析不重写存量）
  updateSource: { kind: 'cloud', path: null, baseUrl: null, mirrorPrefix: '' },
  autoCheckUpdates: { enabled: true },
  closeBehavior: { action: 'ask' },
  syncParallelFetch: { enabled: false, concurrency: SYNC_PARALLEL_FETCH_DEFAULT_CONCURRENCY },
  // items 须保持可变数组（ParsedSettings 契约为 string[]；as const 会把
  // 字面量空数组钉成 readonly）
  importEntryUrlCandidates: { items: [] as string[] },
  shell: { width: null },
  keybindings: {},
  workflowPins: {},
  http: {
    timeoutSeconds: null,
    redirect: true,
    tlsVerify: true,
    proxy: { mode: 'none', url: null },
  },
  responseSnapshotWindow: null,
} as const satisfies Record<string, object | null>

export type ParsedSettings = {
  theme: ThemeSetting
  locale: LocaleSetting
  devMode: DevModeSetting
  logLevel: LogLevelSetting
  logDir: LogDirSetting
  updateSource: UpdateSourceSetting
  autoCheckUpdates: AutoCheckUpdatesSetting
  closeBehavior: CloseBehaviorSetting
  syncParallelFetch: SyncParallelFetchSetting
  importEntryUrlCandidates: ImportEntryUrlCandidatesSetting
  shell: ShellLeftPanelWidthSetting
  keybindings: KeybindingsOverrides
  workflowPins: WorkflowPinsSetting
  http: HttpSetting
  responseSnapshotWindow: ResponseSnapshotWindowSetting | null
  /** 解析失败的键（脏数据已回退默认，交由调用方上报） */
  invalidKeys: string[]
}

/** 单键解析：缺失=默认；损坏=默认并登记键名；部分合法字段与默认合并 */
function parseOne<T extends object>(
  schema: z.ZodType<Partial<T>>,
  value: unknown,
  key: string,
  defaults: T,
  invalidKeys: string[],
): T {
  if (value === undefined) return { ...defaults }
  const result = schema.safeParse(value)
  if (!result.success) {
    invalidKeys.push(key)
    return { ...defaults }
  }
  return { ...defaults, ...result.data }
}

/**
 * updateSource 专用解析（规范化输出）：判别字段 kind 缺失时由存量 type 推导
 * （cloud→cloud，local/network→folder）——旧库 `{type,path}` 形态升级后 folder
 * 配置零丢失；非法 kind / type / 字段类型整体判脏回退默认。baseUrl 非字符串
 * 视为未配置（null = 默认仓库地址），mirrorPrefix 缺失视为直连（''）。
 */
function parseUpdateSource(value: unknown, invalidKeys: string[]): UpdateSourceSetting {
  const defaults = SETTINGS_DEFAULTS.updateSource
  if (value === undefined) return { ...defaults }
  const result = updateSourceCompatSchema.safeParse(value)
  if (!result.success) {
    invalidKeys.push('updateSource')
    return { ...defaults }
  }
  const raw = result.data
  const kind: UpdateSourceKind = raw.kind ?? (raw.type === 'cloud' ? 'cloud' : 'folder')
  return {
    kind,
    path: raw.path ?? null,
    baseUrl: raw.baseUrl ?? null,
    mirrorPrefix: raw.mirrorPrefix ?? '',
  }
}

/**
 * responseSnapshotWindow 专用解析：键值是「对象或 null」（null 本身是合法
 * 的未定制态），不适配 parseOne 的对象默认值形态。缺失与 null 同义回 null；
 * 存在但损坏（半对象 / 字段类型错）回 null 并登记。
 */
function parseResponseSnapshotWindow(
  value: unknown,
  invalidKeys: string[],
): ResponseSnapshotWindowSetting | null {
  if (value === undefined || value === null) return null
  const result = responseSnapshotWindowSettingSchema.safeParse(value)
  if (!result.success) {
    invalidKeys.push('responseSnapshotWindow')
    return null
  }
  return result.data
}

/**
 * cloud 源地址形态校验（保存闸门与表单禁用态共用）：空值放行（baseUrl 空 =
 * 默认仓库地址、mirrorPrefix 空 = 直连），非空须为 http(s) 绝对地址。
 */
export function isValidCloudSourceUrl(value: string): boolean {
  if (value === '') return true
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

/**
 * 解析 boot 载荷中的 settings 全量：逐键 safeParse，失败键回退默认并登记。
 * 「整体脏」与「单键脏」都只影响对应键（部分损坏不放大为整体回退）。
 */
export function parseSettings(raw: Record<string, unknown> | null | undefined): ParsedSettings {
  const invalidKeys: string[] = []
  if (!raw) return { ...structuredClone(SETTINGS_DEFAULTS), invalidKeys: [] }

  // 缺失键 = 新库首启动形态，直接用默认且不算脏；仅「存在但损坏」才回退并登记
  return {
    theme: parseOne(themeSettingSchema, raw.theme, 'theme', SETTINGS_DEFAULTS.theme, invalidKeys),
    locale: parseOne(
      localeSettingSchema,
      raw.locale,
      'locale',
      SETTINGS_DEFAULTS.locale,
      invalidKeys,
    ),
    devMode: parseOne(
      devModeSettingSchema,
      raw.devMode,
      'devMode',
      SETTINGS_DEFAULTS.devMode,
      invalidKeys,
    ),
    logLevel: parseOne(
      logLevelSettingSchema,
      raw.logLevel,
      'logLevel',
      SETTINGS_DEFAULTS.logLevel,
      invalidKeys,
    ),
    logDir: parseOne(
      logDirSettingSchema,
      raw.logDir,
      'logDir',
      SETTINGS_DEFAULTS.logDir,
      invalidKeys,
    ),
    updateSource: parseUpdateSource(raw.updateSource, invalidKeys),
    http: parseOne(httpSettingSchema, raw.http, 'http', SETTINGS_DEFAULTS.http, invalidKeys),
    autoCheckUpdates: parseOne(
      autoCheckUpdatesSettingSchema,
      raw.autoCheckUpdates,
      'autoCheckUpdates',
      SETTINGS_DEFAULTS.autoCheckUpdates,
      invalidKeys,
    ),
    closeBehavior: parseOne(
      closeBehaviorSettingSchema,
      raw.closeBehavior,
      'closeBehavior',
      SETTINGS_DEFAULTS.closeBehavior,
      invalidKeys,
    ),
    syncParallelFetch: parseOne(
      syncParallelFetchSettingSchema,
      raw.syncParallelFetch,
      'syncParallelFetch',
      SETTINGS_DEFAULTS.syncParallelFetch,
      invalidKeys,
    ),
    importEntryUrlCandidates: parseOne(
      importEntryUrlCandidatesSettingSchema,
      raw.importEntryUrlCandidates,
      'importEntryUrlCandidates',
      SETTINGS_DEFAULTS.importEntryUrlCandidates,
      invalidKeys,
    ),
    shell: parseOne(
      shellLeftPanelWidthSettingSchema,
      raw['shell.leftPanelWidth'],
      'shell.leftPanelWidth',
      SETTINGS_DEFAULTS.shell,
      invalidKeys,
    ),
    keybindings: parseOne(
      keybindingsSchema,
      raw.keybindings,
      'keybindings',
      SETTINGS_DEFAULTS.keybindings,
      invalidKeys,
    ),
    workflowPins: parseOne(
      workflowPinsSchema,
      raw.workflowPins,
      'workflowPins',
      SETTINGS_DEFAULTS.workflowPins,
      invalidKeys,
    ),
    responseSnapshotWindow: parseResponseSnapshotWindow(raw.responseSnapshotWindow, invalidKeys),
    invalidKeys,
  }
}

/**
 * 语言解析链（启动与切换共用）：
 * preference ≠ system 直用；system 态按 os locale 前缀归档，其余回退 zh-CN。
 */
export function resolveLocale(
  preference: LocalePreference,
  systemLocale: string | null | undefined,
): ResolvedLocale {
  if (preference !== 'system') return preference
  const normalized = systemLocale?.toLowerCase() ?? ''
  if (normalized.startsWith('zh')) return 'zh-CN'
  if (normalized.startsWith('en')) return 'en'
  return 'zh-CN'
}

/** 主题解析：system 态真值只走 Tauri（onThemeChanged / theme()），禁用 prefers-color-scheme */
export function resolveTheme(
  preference: ThemePreference,
  systemTheme: ResolvedTheme | null | undefined,
): ResolvedTheme {
  if (preference !== 'system') return preference
  return systemTheme ?? 'light'
}

import { create } from 'zustand'
import { emit } from '@tauri-apps/api/event'

import { reportError, setErrorLocaleSource } from '@/services/error-center'
import { setDevMode as setIpcDevMode, setSetting } from '@/services/ipc'
import {
  parseSettings,
  resolveLocale,
  resolveTheme,
  SETTINGS_DEFAULTS,
  IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT,
  IMPORT_ENTRY_URL_CANDIDATES_MAX_LENGTH,
  SETTING_VALUE_MAX_BYTES,
  importEntryUrlCandidatesByteSize,
  SYNC_PARALLEL_FETCH_MAX_CONCURRENCY,
  SYNC_PARALLEL_FETCH_MIN_CONCURRENCY,
  type AccentName,
  type CloseBehaviorAction,
  type HttpSetting,
  type LocalePreference,
  type LogLevel,
  type ParsedSettings,
  type ResolvedLocale,
  type ResponseSnapshotWindowSetting,
  type ResolvedTheme,
  type ThemePreference,
  type ThemeSetting,
  type UpdateSourceSetting,
} from '@/lib/settings-schema'
/**
 * 偏好设置 store。
 *
 * 协议：动作改本地（即时生效）+ fire-and-forget set_setting 落库；
 * **写失败不回滚 UI**（本次会话已生效），AppError 走统一上报，下次启动回退旧值。
 * system 态真值只走 Tauri（boot 载荷 / theme() / onThemeChanged），禁用 prefers-color-scheme。
 */

/** 主题变更跨窗广播（事件名）：主窗 setter 发射、辅助窗口（响应快照窗）
 * 监听后灌 store——各窗 WebView 独立 JS 上下文，store 不共享 */
export const THEME_CHANGED_EVENT = 'settings://theme-changed'

/** 广播主题写入（fire-and-forget：失败只影响辅窗本次跟随，不打断主窗写库
 * 流程；辅窗下次重开仍按 boot 载荷取最新库值） */
function broadcastThemeChange(theme: ThemeSetting): void {
  void emit(THEME_CHANGED_EVENT, theme).catch(() => {
    /* 辅窗不在场等场景静默 */
  })
}

interface SystemTruth {
  systemTheme: ResolvedTheme | null
  systemLocale: string | null
}

interface SettingsState extends ParsedSettings, SystemTruth {
  /** boot 载荷灌入（含 os 真值）；脏键回退默认并上报 */
  hydrateFromBoot: (
    payload: { settings: Record<string, unknown>; systemLocale: string | null } | null,
    systemTheme: ResolvedTheme | null,
  ) => void
  setThemePreference: (preference: ThemePreference) => void
  setAccent: (accent: AccentName) => void
  setLocalePreference: (preference: LocalePreference) => void
  setDevMode: (enabled: boolean) => void
  setLogLevel: (level: LogLevel) => void
  /** path 传 null = 恢复默认目录（重启后才切换实际目录；落库后界面态立即更新） */
  setLogDir: (path: string | null) => void
  /** 更新源整键落库（类型 + 路径原子保存，保存前可达性校验在组件侧） */
  setUpdateSource: (setting: UpdateSourceSetting) => void
  /** 自动检查更新开关（boot 静默检查的闸门；关 = 仅手动检查） */
  setAutoCheckUpdates: (enabled: boolean) => void
  /** 关闭按钮行为（弹窗「记住我的选择」与设置面板三选一共用写入口） */
  setCloseBehavior: (action: CloseBehaviorAction) => void
  /** 同步向导「并行拉取」勾选记忆（全局偏好；拉取调度在每次开始同步时读取，
   *  运行中改勾选不影响已在途的一轮） */
  setSyncParallelFetch: (enabled: boolean) => void
  /** 并行拉取并发数写穿（整数 1–8；越界拒绝返回 false 不落库，合法返回 true） */
  setSyncParallelFetchConcurrency: (concurrency: number) => boolean
  /** 入口页地址候选新增（全局清单，追加尾部；按 trim 后值去重）。写前拦截：
   *  空串 / 超长 / 重复 / 满额 / 整键字节超限拒绝并返回 false，成功返回 true */
  addImportEntryUrlCandidate: (url: string) => boolean
  /** 入口页地址候选删除（按值删；不存在的值为无害空操作） */
  removeImportEntryUrlCandidate: (url: string) => void
  /** 左栏宽度持久化（分栏库 onResize 防抖后调用；null = 清除定制恢复默认） */
  setShellLeftPanelWidth: (width: number | null) => void
  /** 命令键位覆盖写入（null = 显式清空；仅覆盖项落库） */
  setKeybinding: (commandId: string, accelerator: string | null) => void
  /** 状态栏固定工作流（每工作空间至多一个；workflowId null = 取消固定） */
  setWorkflowPin: (workspaceId: string, workflowId: string | null) => void
  /** HTTP 设置组局部补丁：整键写穿（Rust 写前校验＋EffectHost 重建 Client） */
  setHttp: (patch: Partial<HttpSetting>) => void
  /** 响应快照小窗记忆整键写（位置尺寸与置顶一并整体落库，调用方负责
   * 传实测完整值——快照窗的移动 / 缩放防抖与置顶切换共用此入口） */
  setResponseSnapshotWindow: (setting: ResponseSnapshotWindowSetting) => void
  /** 删除覆盖恢复默认（行级传单 id、组级传组内全部 id） */
  resetKeybindings: (commandIds: string[]) => void
}

/** fire-and-forget 落库：写失败不回滚 UI，统一上报 */
function persist(key: string, value: unknown): void {
  void setSetting(key, value).catch((err) => reportError(err))
}

/** devMode 诊断挂载单点：开启挂 settings store，关闭摘除（boot 挂载职责收口） */
function syncDebugHandle(enabled: boolean): void {
  const host = window as unknown as Record<string, unknown>
  if (enabled) {
    host.__APPILOT_DEBUG__ = { settingsStore: useSettingsStore }
  } else {
    delete host.__APPILOT_DEBUG__
  }
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...structuredClone(SETTINGS_DEFAULTS),
  invalidKeys: [],
  systemTheme: null,
  systemLocale: null,

  hydrateFromBoot: (payload, systemTheme) => {
    const parsed = parseSettings(payload?.settings)
    const systemLocale = payload?.systemLocale ?? null
    // 脏键上报（回退默认已发生，boot 不被阻塞）
    for (const key of parsed.invalidKeys) {
      reportError(new Error(`settings key "${key}" is invalid, fallback applied`))
    }
    // devMode 同步给 ipc 错误呈现层（门控协议）与诊断挂载（单点）
    setIpcDevMode(parsed.devMode.enabled)
    syncDebugHandle(parsed.devMode.enabled)
    set({ ...parsed, systemTheme, systemLocale })
  },

  setThemePreference: (preference) => {
    const theme = { ...get().theme, preference }
    set({ theme })
    persist('theme', theme)
    broadcastThemeChange(theme)
  },

  setAccent: (accent) => {
    const theme = { ...get().theme, accent }
    set({ theme })
    persist('theme', theme)
    broadcastThemeChange(theme)
  },

  setLocalePreference: (preference) => {
    const locale = { ...get().locale, preference }
    set({ locale })
    persist('locale', locale)
  },

  setDevMode: (enabled) => {
    const devMode = { ...get().devMode, enabled }
    set({ devMode })
    setIpcDevMode(enabled)
    syncDebugHandle(enabled)
    persist('devMode', devMode)
  },

  setLogLevel: (level) => {
    const logLevel = { ...get().logLevel, level }
    set({ logLevel })
    persist('logLevel', logLevel)
  },

  setLogDir: (path) => {
    const logDir = { ...get().logDir, path }
    set({ logDir })
    persist('logDir', logDir)
  },

  setUpdateSource: (setting) => {
    set({ updateSource: setting })
    persist('updateSource', setting)
  },

  setAutoCheckUpdates: (enabled) => {
    const autoCheckUpdates = { ...get().autoCheckUpdates, enabled }
    set({ autoCheckUpdates })
    persist('autoCheckUpdates', autoCheckUpdates)
  },

  setCloseBehavior: (action) => {
    const closeBehavior = { ...get().closeBehavior, action }
    set({ closeBehavior })
    persist('closeBehavior', closeBehavior)
  },

  setSyncParallelFetch: (enabled) => {
    const syncParallelFetch = { ...get().syncParallelFetch, enabled }
    set({ syncParallelFetch })
    persist('syncParallelFetch', syncParallelFetch)
  },

  setSyncParallelFetchConcurrency: (concurrency) => {
    // 写前拦截：整数 1–8 才落库（界面档位与这里的闸门同口径，store 侧再拦
    // 一道防其他消费面绕过）
    if (
      !Number.isInteger(concurrency) ||
      concurrency < SYNC_PARALLEL_FETCH_MIN_CONCURRENCY ||
      concurrency > SYNC_PARALLEL_FETCH_MAX_CONCURRENCY
    ) {
      return false
    }
    const syncParallelFetch = { ...get().syncParallelFetch, concurrency }
    set({ syncParallelFetch })
    persist('syncParallelFetch', syncParallelFetch)
    return true
  },

  addImportEntryUrlCandidate: (url) => {
    const trimmed = url.trim()
    const { items } = get().importEntryUrlCandidates
    // 写前拦截：空串 / 超长 / 重复 / 满额一律拒绝（界面层按钮态与这里的
    // 闸门同口径，store 侧再拦一道防其他消费面绕过）
    if (
      trimmed === '' ||
      trimmed.length > IMPORT_ENTRY_URL_CANDIDATES_MAX_LENGTH ||
      items.includes(trimmed) ||
      items.length >= IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT
    ) {
      return false
    }
    // 条数与单条长度之外还有整键字节上限（Rust 侧 SETTINGS_VALUE_TOO_LARGE
    // 的同一界线）：按加入后清单计算，超限则不 set、不 persist——persist 是
    // fire-and-forget，落库失败不回滚，写前拦截才能保证 store 与库不分叉
    const importEntryUrlCandidates = { items: [...items, trimmed] }
    if (
      importEntryUrlCandidatesByteSize(importEntryUrlCandidates.items) > SETTING_VALUE_MAX_BYTES
    ) {
      return false
    }
    set({ importEntryUrlCandidates })
    persist('importEntryUrlCandidates', importEntryUrlCandidates)
    return true
  },

  removeImportEntryUrlCandidate: (url) => {
    const { items } = get().importEntryUrlCandidates
    if (!items.includes(url)) return
    const importEntryUrlCandidates = { items: items.filter((item) => item !== url) }
    set({ importEntryUrlCandidates })
    persist('importEntryUrlCandidates', importEntryUrlCandidates)
  },

  setHttp: (patch) => {
    const http = { ...get().http, ...patch }
    set({ http })
    persist('http', http)
  },

  setResponseSnapshotWindow: (setting) => {
    set({ responseSnapshotWindow: setting })
    persist('responseSnapshotWindow', setting)
  },

  setShellLeftPanelWidth: (width) => {
    const shell = { ...get().shell, width }
    set({ shell })
    persist('shell.leftPanelWidth', shell)
  },

  setKeybinding: (commandId, accelerator) => {
    const keybindings = { ...get().keybindings, [commandId]: accelerator }
    set({ keybindings })
    persist('keybindings', keybindings)
  },

  setWorkflowPin: (workspaceId, workflowId) => {
    const workflowPins = { ...get().workflowPins }
    if (workflowId === null) delete workflowPins[workspaceId]
    else workflowPins[workspaceId] = workflowId
    set({ workflowPins })
    persist('workflowPins', workflowPins)
  },

  resetKeybindings: (commandIds) => {
    const keybindings = { ...get().keybindings }
    for (const id of commandIds) delete keybindings[id]
    set({ keybindings })
    persist('keybindings', keybindings)
  },
}))

// —— 派生选择器（resolve 逻辑单点在 settings-schema.ts）——

export const selectResolvedTheme = (s: SettingsState): ResolvedTheme =>
  resolveTheme(s.theme.preference, s.systemTheme)

export const selectResolvedLocale = (s: SettingsState): ResolvedLocale =>
  resolveLocale(s.locale.preference, s.systemLocale)

// 错误呈现层语言源注入（error-center 反向依赖本模块会成环，此处单向注册；
// 闭包每次取当下状态，语言切换后即时生效）
setErrorLocaleSource(() => selectResolvedLocale(useSettingsStore.getState()))

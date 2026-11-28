import { describe, expect, it } from 'vitest'

import {
  isValidCloudSourceUrl,
  parseSettings,
  resolveLocale,
  resolveTheme,
  SETTINGS_DEFAULTS,
} from '../settings-schema'

describe('parseSettings（Zod 校验）', () => {
  it('合法载荷逐键解析', () => {
    const parsed = parseSettings({
      theme: { preference: 'dark', accent: 'teal' },
      locale: { preference: 'en' },
      devMode: { enabled: true },
      logLevel: { level: 'debug' },
      logDir: { path: 'D:\\Logs' },
      updateSource: { kind: 'folder', path: '\\\\server\\share', baseUrl: null, mirrorPrefix: '' },
      autoCheckUpdates: { enabled: false },
      syncParallelFetch: { enabled: true, concurrency: 2 },
    })
    expect(parsed.theme).toEqual({ preference: 'dark', accent: 'teal' })
    expect(parsed.locale).toEqual({ preference: 'en' })
    expect(parsed.devMode).toEqual({ enabled: true })
    expect(parsed.logLevel).toEqual({ level: 'debug' })
    expect(parsed.logDir).toEqual({ path: 'D:\\Logs' })
    expect(parsed.updateSource).toEqual({
      kind: 'folder',
      path: '\\\\server\\share',
      baseUrl: null,
      mirrorPrefix: '',
    })
    expect(parsed.autoCheckUpdates).toEqual({ enabled: false })
    expect(parsed.syncParallelFetch).toEqual({ enabled: true, concurrency: 2 })
    expect(parsed.invalidKeys).toEqual([])
  })

  it('缺失键回退默认（新库首启动形态）', () => {
    const parsed = parseSettings({})
    expect(parsed.theme).toEqual(SETTINGS_DEFAULTS.theme)
    expect(parsed.locale).toEqual(SETTINGS_DEFAULTS.locale)
    // 首装默认云服务源：baseUrl null = 内置默认仓库地址，path 不预置
    expect(parsed.updateSource).toEqual({
      kind: 'cloud',
      path: null,
      baseUrl: null,
      mirrorPrefix: '',
    })
    expect(parsed.syncParallelFetch).toEqual({ enabled: false, concurrency: 4 })
    expect(parsed.invalidKeys).toEqual([])
  })

  it('单键脏不放大为整体回退：theme 损坏仅 theme 回退并登记', () => {
    const parsed = parseSettings({
      theme: { preference: 'berzerk' },
      locale: { preference: 'en' },
    })
    expect(parsed.theme).toEqual(SETTINGS_DEFAULTS.theme)
    expect(parsed.locale).toEqual({ preference: 'en' })
    expect(parsed.invalidKeys).toEqual(['theme'])
  })

  it('非对象载荷（null / 越界类型）安全回退', () => {
    expect(parseSettings(null)).toEqual({ ...SETTINGS_DEFAULTS, invalidKeys: [] })
    const parsed = parseSettings({ theme: 42, devMode: 'yes' })
    expect(parsed.invalidKeys).toEqual(['theme', 'devMode'])
    expect(parsed.devMode).toEqual(SETTINGS_DEFAULTS.devMode)
  })

  it('logDir：path 可空（null = 默认目录），非字符串 path 回退默认并登记', () => {
    expect(parseSettings({ logDir: { path: null } }).logDir).toEqual({ path: null })
    expect(parseSettings({}).logDir).toEqual(SETTINGS_DEFAULTS.logDir)
    const broken = parseSettings({ logDir: { path: 42 } })
    expect(broken.logDir).toEqual(SETTINGS_DEFAULTS.logDir)
    expect(broken.invalidKeys).toEqual(['logDir'])
  })

  it('responseSnapshotWindow：null 与缺失同义（未定制），合法对象透传，半对象判脏回 null', () => {
    expect(parseSettings({}).responseSnapshotWindow).toBeNull()
    expect(parseSettings({ responseSnapshotWindow: null }).responseSnapshotWindow).toBeNull()
    expect(
      parseSettings({
        responseSnapshotWindow: { x: 100, y: 50, width: 600, height: 400, alwaysOnTop: true },
      }).responseSnapshotWindow,
    ).toEqual({ x: 100, y: 50, width: 600, height: 400, alwaysOnTop: true })
    // 半对象（缺字段）整体判脏：避免半记忆被建窗侧部分采用
    const broken = parseSettings({ responseSnapshotWindow: { x: 100, alwaysOnTop: true } })
    expect(broken.responseSnapshotWindow).toBeNull()
    expect(broken.invalidKeys).toEqual(['responseSnapshotWindow'])
  })

  it('updateSource：kind 判别模型全字段解析（folder 用 path，cloud 用 baseUrl/mirrorPrefix）', () => {
    expect(
      parseSettings({
        updateSource: {
          kind: 'cloud',
          path: null,
          baseUrl: 'https://git.example.com/apilot',
          mirrorPrefix: 'https://mirror.example.com/',
        },
      }).updateSource,
    ).toEqual({
      kind: 'cloud',
      path: null,
      baseUrl: 'https://git.example.com/apilot',
      mirrorPrefix: 'https://mirror.example.com/',
    })
    // baseUrl null = 默认仓库地址、mirrorPrefix 缺省 = 直连（''）
    expect(parseSettings({ updateSource: { kind: 'cloud', baseUrl: null } }).updateSource).toEqual({
      kind: 'cloud',
      path: null,
      baseUrl: null,
      mirrorPrefix: '',
    })
  })

  it('updateSource：存量 type 形态兼容解析（folder 配置零丢失，cloud 推导）', () => {
    // local / network 均为目录源，统一推导为 folder
    expect(
      parseSettings({ updateSource: { type: 'network', path: '\\\\s\\u' } }).updateSource,
    ).toEqual({ kind: 'folder', path: '\\\\s\\u', baseUrl: null, mirrorPrefix: '' })
    expect(
      parseSettings({ updateSource: { type: 'local', path: 'D:\\updates' } }).updateSource,
    ).toEqual({ kind: 'folder', path: 'D:\\updates', baseUrl: null, mirrorPrefix: '' })
    expect(parseSettings({ updateSource: { type: 'cloud', path: null } }).updateSource).toEqual({
      kind: 'cloud',
      path: null,
      baseUrl: null,
      mirrorPrefix: '',
    })
  })

  it('updateSource：kind 与存量 type 同时存在时 kind 优先', () => {
    expect(
      parseSettings({ updateSource: { kind: 'cloud', type: 'local', path: 'D:\\x' } }).updateSource
        .kind,
    ).toBe('cloud')
  })

  it('updateSource：非法 kind / type / 字段类型整体判脏回退默认并登记', () => {
    const brokenKind = parseSettings({ updateSource: { kind: 'ftp' } })
    expect(brokenKind.updateSource).toEqual(SETTINGS_DEFAULTS.updateSource)
    expect(brokenKind.invalidKeys).toEqual(['updateSource'])

    const brokenType = parseSettings({ updateSource: { type: 'ftp' } })
    expect(brokenType.updateSource).toEqual(SETTINGS_DEFAULTS.updateSource)
    expect(brokenType.invalidKeys).toEqual(['updateSource'])

    const brokenField = parseSettings({ updateSource: { kind: 'cloud', mirrorPrefix: 42 } })
    expect(brokenField.updateSource).toEqual(SETTINGS_DEFAULTS.updateSource)
    expect(brokenField.invalidKeys).toEqual(['updateSource'])
  })

  it('isValidCloudSourceUrl：空值放行（默认语义），非空须 http(s) 绝对地址', () => {
    expect(isValidCloudSourceUrl('')).toBe(true)
    expect(isValidCloudSourceUrl('https://github.com/amadeus19/apilot')).toBe(true)
    expect(isValidCloudSourceUrl('http://mirror.lan/apilot')).toBe(true)
    expect(isValidCloudSourceUrl('ftp://mirror.example.com')).toBe(false)
    expect(isValidCloudSourceUrl('github.com/amadeus19/apilot')).toBe(false)
    expect(isValidCloudSourceUrl('not a url')).toBe(false)
  })

  it('autoCheckUpdates：布尔开关校验，缺失 = 默认开启，非法回退并登记', () => {
    expect(parseSettings({ autoCheckUpdates: { enabled: false } }).autoCheckUpdates).toEqual({
      enabled: false,
    })
    expect(parseSettings({}).autoCheckUpdates).toEqual(SETTINGS_DEFAULTS.autoCheckUpdates)
    const broken = parseSettings({ autoCheckUpdates: { enabled: 'yes' } })
    expect(broken.autoCheckUpdates).toEqual(SETTINGS_DEFAULTS.autoCheckUpdates)
    expect(broken.invalidKeys).toEqual(['autoCheckUpdates'])
  })

  it('closeBehavior：三态合法值解析，缺失 = 默认 ask，非法 action 回落默认并登记', () => {
    expect(parseSettings({ closeBehavior: { action: 'tray' } }).closeBehavior).toEqual({
      action: 'tray',
    })
    expect(parseSettings({ closeBehavior: { action: 'exit' } }).closeBehavior).toEqual({
      action: 'exit',
    })
    expect(parseSettings({}).closeBehavior).toEqual(SETTINGS_DEFAULTS.closeBehavior)

    // 非法枚举与越界类型都判脏：整体回退默认（ask）并登记键名
    const brokenEnum = parseSettings({ closeBehavior: { action: 'minimize' } })
    expect(brokenEnum.closeBehavior).toEqual(SETTINGS_DEFAULTS.closeBehavior)
    expect(brokenEnum.invalidKeys).toEqual(['closeBehavior'])

    const brokenType = parseSettings({ closeBehavior: { action: 42 } })
    expect(brokenType.closeBehavior).toEqual(SETTINGS_DEFAULTS.closeBehavior)
    expect(brokenType.invalidKeys).toEqual(['closeBehavior'])
  })

  it('syncParallelFetch：开关与并发数校验，缺失键 / 缺字段静默合并默认，越界判脏回退默认并登记', () => {
    expect(
      parseSettings({ syncParallelFetch: { enabled: true, concurrency: 6 } }).syncParallelFetch,
    ).toEqual({ enabled: true, concurrency: 6 })
    // 键本身缺失＝新库形态：默认关闭 + 默认并发，不算脏
    expect(parseSettings({}).syncParallelFetch).toEqual({ enabled: false, concurrency: 4 })

    // 缺字段与默认合并（沿 autoCheckUpdates / closeBehavior 等偏好键的先例）：
    // enabled 缺＝关、concurrency 缺＝默认 4，不算脏、不登记
    const missingField = parseSettings({ syncParallelFetch: { enabled: true } })
    expect(missingField.syncParallelFetch).toEqual({ enabled: true, concurrency: 4 })
    const emptyField = parseSettings({ syncParallelFetch: {} })
    expect(emptyField.syncParallelFetch).toEqual({ enabled: false, concurrency: 4 })
    expect(emptyField.invalidKeys).toEqual([])

    // 类型错（非布尔 / 非对象 / null）判脏：回退默认并登记键名
    for (const dirty of [{ enabled: 'yes' }, { enabled: 1 }, true, null]) {
      const parsed = parseSettings({ syncParallelFetch: dirty })
      expect(parsed.syncParallelFetch).toEqual({ enabled: false, concurrency: 4 })
      expect(parsed.invalidKeys).toEqual(['syncParallelFetch'])
    }

    // 并发数有界（整数 1–8）：非整数 / 低于下界 / 高于上界均整键判脏回默认
    for (const badConcurrency of [0, 9, 2.5, '4', null]) {
      const parsed = parseSettings({
        syncParallelFetch: { enabled: true, concurrency: badConcurrency },
      })
      expect(parsed.syncParallelFetch).toEqual({ enabled: false, concurrency: 4 })
      expect(parsed.invalidKeys).toEqual(['syncParallelFetch'])
    }

    // 默认值＝关闭 + 默认并发 4（关闭时同步保持逐个串行）
    expect(SETTINGS_DEFAULTS.syncParallelFetch).toEqual({ enabled: false, concurrency: 4 })
  })

  it('importEntryUrlCandidates：候选清单回灌，缺失键 / 缺字段 = 默认空清单', () => {
    expect(
      parseSettings({ importEntryUrlCandidates: { items: ['/swagger/index.html'] } })
        .importEntryUrlCandidates,
    ).toEqual({ items: ['/swagger/index.html'] })
    // 键本身缺失＝新库形态：默认空清单，不算脏
    expect(parseSettings({}).importEntryUrlCandidates).toEqual({ items: [] })
    // 缺 items 字段与默认合并（沿 syncParallelFetch 等偏好键的先例）：
    // 不算脏、不登记
    const missingField = parseSettings({ importEntryUrlCandidates: {} })
    expect(missingField.importEntryUrlCandidates).toEqual({ items: [] })
    expect(missingField.invalidKeys).toEqual([])

    expect(SETTINGS_DEFAULTS.importEntryUrlCandidates).toEqual({ items: [] })
  })

  it('importEntryUrlCandidates：越界值（数组超长 / 元素空串 / 元素超限）整体判脏回退默认并登记', () => {
    // 数组超过 32 条
    const tooMany = Array.from({ length: 33 }, (_, i) => `https://host${i}/swagger`)
    const overCount = parseSettings({ importEntryUrlCandidates: { items: tooMany } })
    expect(overCount.importEntryUrlCandidates).toEqual({ items: [] })
    expect(overCount.invalidKeys).toEqual(['importEntryUrlCandidates'])

    // 元素空串（空串地址无业务语义）
    const blank = parseSettings({ importEntryUrlCandidates: { items: [''] } })
    expect(blank.importEntryUrlCandidates).toEqual({ items: [] })
    expect(blank.invalidKeys).toEqual(['importEntryUrlCandidates'])

    // 元素超过 2048 字符
    const tooLong = parseSettings({
      importEntryUrlCandidates: { items: ['x'.repeat(2049)] },
    })
    expect(tooLong.importEntryUrlCandidates).toEqual({ items: [] })
    expect(tooLong.invalidKeys).toEqual(['importEntryUrlCandidates'])

    // 上界内的合法值放行（恰好 32 条、恰好 2048 字符）
    const atCount = Array.from({ length: 32 }, (_, i) => `https://host${i}/swagger`)
    expect(
      parseSettings({ importEntryUrlCandidates: { items: atCount } }).importEntryUrlCandidates,
    ).toEqual({ items: atCount })
    const atLength = parseSettings({
      importEntryUrlCandidates: { items: ['x'.repeat(2048)] },
    })
    expect(atLength.importEntryUrlCandidates).toEqual({ items: ['x'.repeat(2048)] })
    expect(atLength.invalidKeys).toEqual([])
  })

  it('importEntryUrlCandidates：非对象 / items 非数组类型错回退默认并登记', () => {
    for (const dirty of [true, null, { items: 'nope' }, { items: [42] }]) {
      const parsed = parseSettings({ importEntryUrlCandidates: dirty })
      expect(parsed.importEntryUrlCandidates).toEqual({ items: [] })
      expect(parsed.invalidKeys).toEqual(['importEntryUrlCandidates'])
    }
  })

  it('http：缺失键回退默认（不限制 / 跟随 / 校验 / 无代理）', () => {
    expect(parseSettings({}).http).toEqual(SETTINGS_DEFAULTS.http)
    expect(parseSettings({}).http).toEqual({
      timeoutSeconds: null,
      redirect: true,
      tlsVerify: true,
      proxy: { mode: 'none', url: null },
    })
  })

  it('http：部分字段缺失与默认合并（null 超时 / 档位 / 自定义代理齐备解析）', () => {
    expect(parseSettings({ http: { timeoutSeconds: null } }).http).toEqual(SETTINGS_DEFAULTS.http)
    expect(parseSettings({ http: { timeoutSeconds: 30 } }).http).toEqual({
      ...SETTINGS_DEFAULTS.http,
      timeoutSeconds: 30,
    })
    expect(
      parseSettings({
        http: {
          timeoutSeconds: 10,
          redirect: false,
          tlsVerify: false,
          proxy: { mode: 'custom', url: 'socks5://127.0.0.1:1080' },
        },
      }).http,
    ).toEqual({
      timeoutSeconds: 10,
      redirect: false,
      tlsVerify: false,
      proxy: { mode: 'custom', url: 'socks5://127.0.0.1:1080' },
    })
  })

  it('http：非法值回退默认并登记（负数超时 / 非法枚举 / custom 缺 url）', () => {
    const negative = parseSettings({ http: { timeoutSeconds: -5 } })
    expect(negative.http).toEqual(SETTINGS_DEFAULTS.http)
    expect(negative.invalidKeys).toEqual(['http'])

    const badMode = parseSettings({ http: { proxy: { mode: 'system', url: null } } })
    expect(badMode.invalidKeys).toEqual(['http'])

    // custom 缺 url 与 Rust 写前校验同口径：整体判脏回退默认
    const incomplete = parseSettings({ http: { proxy: { mode: 'custom' } } })
    expect(incomplete.http).toEqual(SETTINGS_DEFAULTS.http)
    expect(incomplete.invalidKeys).toEqual(['http'])
  })

  it('workflowPins：workspaceId → workflowId 映射回灌，缺失 = 默认空映射', () => {
    expect(parseSettings({ workflowPins: { ws1: 'wf1', ws2: 'wf2' } }).workflowPins).toEqual({
      ws1: 'wf1',
      ws2: 'wf2',
    })
    expect(parseSettings({}).workflowPins).toEqual(SETTINGS_DEFAULTS.workflowPins)
  })

  it('workflowPins：非法值（非映射 / 空串键值）整体判脏回退默认并登记', () => {
    const brokenValue = parseSettings({ workflowPins: { ws1: '' } })
    expect(brokenValue.workflowPins).toEqual(SETTINGS_DEFAULTS.workflowPins)
    expect(brokenValue.invalidKeys).toEqual(['workflowPins'])

    const brokenKey = parseSettings({ workflowPins: { '': 'wf1' } })
    expect(brokenKey.workflowPins).toEqual(SETTINGS_DEFAULTS.workflowPins)
    expect(brokenKey.invalidKeys).toEqual(['workflowPins'])

    const notObject = parseSettings({ workflowPins: 42 })
    expect(notObject.workflowPins).toEqual(SETTINGS_DEFAULTS.workflowPins)
    expect(notObject.invalidKeys).toEqual(['workflowPins'])
  })
})

describe('resolveLocale（解析链）', () => {
  it('preference ≠ system 直用', () => {
    expect(resolveLocale('en', 'zh-CN')).toBe('en')
    expect(resolveLocale('zh-CN', 'en-US')).toBe('zh-CN')
  })

  it('system 态按 os locale 前缀归档', () => {
    expect(resolveLocale('system', 'zh-Hans-CN')).toBe('zh-CN')
    expect(resolveLocale('system', 'en-US')).toBe('en')
    expect(resolveLocale('system', 'en')).toBe('en')
  })

  it('system 态其他 / null 一律回退 zh-CN', () => {
    expect(resolveLocale('system', 'fr-FR')).toBe('zh-CN')
    expect(resolveLocale('system', null)).toBe('zh-CN')
    expect(resolveLocale('system', undefined)).toBe('zh-CN')
  })
})

describe('resolveTheme（三态真值协议）', () => {
  it('显式两态直用', () => {
    expect(resolveTheme('light', 'dark')).toBe('light')
    expect(resolveTheme('dark', null)).toBe('dark')
  })

  it('system 态真值只来自 Tauri；缺失回退 light（禁 prefers-color-scheme）', () => {
    expect(resolveTheme('system', 'dark')).toBe('dark')
    expect(resolveTheme('system', null)).toBe('light')
  })
})

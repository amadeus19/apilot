import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useSettingsStore, selectResolvedTheme, selectResolvedLocale } from '../settings.store'
import { IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT } from '@/lib/settings-schema'

// set_setting 替换：断言 fire-and-forget 落库协议
const setSettingMock = vi.hoisted(() => vi.fn<(key: string, value: unknown) => Promise<void>>())
vi.mock('@/services/ipc', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/ipc')>()
  return { ...actual, setSetting: setSettingMock }
})

// toast 呈现替换为 spy（reportError 路由断言）
vi.mock('@workspace/ui/components', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}))

import { toast } from '@workspace/ui/components'

beforeEach(() => {
  setSettingMock.mockReset().mockResolvedValue(undefined)
  vi.mocked(toast.error).mockClear()
  useSettingsStore.getState().hydrateFromBoot(null, null)
})

describe('hydrateFromBoot', () => {
  it('灌入合法载荷与系统真值，devMode 同步 ipc 门控', () => {
    // setDevMode 的 ipc 门控：store 不直接 import mock，经 setDevMode 副作用验证
    useSettingsStore.getState().hydrateFromBoot(
      {
        settings: {
          theme: { preference: 'dark', accent: 'rose' },
          locale: { preference: 'en' },
          devMode: { enabled: true },
          closeBehavior: { action: 'tray' },
          syncParallelFetch: { enabled: true, concurrency: 6 },
        },
        systemLocale: 'en-US',
      },
      'dark',
    )
    const state = useSettingsStore.getState()
    expect(state.theme).toEqual({ preference: 'dark', accent: 'rose' })
    expect(state.locale).toEqual({ preference: 'en' })
    expect(state.devMode.enabled).toBe(true)
    expect(state.closeBehavior).toEqual({ action: 'tray' })
    expect(state.syncParallelFetch).toEqual({ enabled: true, concurrency: 6 })
    expect(state.systemTheme).toBe('dark')
    expect(state.systemLocale).toBe('en-US')
  })

  it('脏键回退默认并经统一错误协议上报', () => {
    useSettingsStore.getState().hydrateFromBoot(
      {
        settings: { theme: { preference: 'bogus' }, locale: { preference: 'en' } },
        systemLocale: null,
      },
      null,
    )
    const state = useSettingsStore.getState()
    expect(state.theme).toEqual({ preference: 'system', accent: 'indigo' })
    expect(state.locale).toEqual({ preference: 'en' })
    expect(toast.error).toHaveBeenCalledOnce()
  })

  it('syncParallelFetch 类型错 / 并发数越界回退默认并上报；缺字段静默合并默认', () => {
    // 缺字段与默认合并：不算脏，不上报（concurrency 缺省合并默认 4）
    useSettingsStore
      .getState()
      .hydrateFromBoot({ settings: { syncParallelFetch: {} }, systemLocale: null }, null)
    expect(useSettingsStore.getState().syncParallelFetch).toEqual({
      enabled: false,
      concurrency: 4,
    })
    expect(toast.error).not.toHaveBeenCalled()

    // 类型错：回退默认并上报
    useSettingsStore
      .getState()
      .hydrateFromBoot(
        { settings: { syncParallelFetch: { enabled: 'yes' } }, systemLocale: null },
        null,
      )
    expect(useSettingsStore.getState().syncParallelFetch).toEqual({
      enabled: false,
      concurrency: 4,
    })
    expect(toast.error).toHaveBeenCalledOnce()

    // 并发数越界（0 < 下界 1 / 9 > 上界 8 / 非整数）：同样回退默认并上报
    useSettingsStore
      .getState()
      .hydrateFromBoot(
        { settings: { syncParallelFetch: { enabled: true, concurrency: 9 } }, systemLocale: null },
        null,
      )
    expect(useSettingsStore.getState().syncParallelFetch).toEqual({
      enabled: false,
      concurrency: 4,
    })
    expect(toast.error).toHaveBeenCalledTimes(2)
  })

  it('importEntryUrlCandidates 合法载荷灌入；脏值回退默认空清单并上报', () => {
    useSettingsStore.getState().hydrateFromBoot(
      {
        settings: {
          importEntryUrlCandidates: { items: ['/swagger/index.html', 'https://host/swagger'] },
        },
        systemLocale: null,
      },
      null,
    )
    expect(useSettingsStore.getState().importEntryUrlCandidates).toEqual({
      items: ['/swagger/index.html', 'https://host/swagger'],
    })
    expect(toast.error).not.toHaveBeenCalled()

    // 缺 items 字段静默合并默认（不算脏，不上报）
    useSettingsStore
      .getState()
      .hydrateFromBoot({ settings: { importEntryUrlCandidates: {} }, systemLocale: null }, null)
    expect(useSettingsStore.getState().importEntryUrlCandidates).toEqual({ items: [] })
    expect(toast.error).not.toHaveBeenCalled()

    // 元素越界（超 2048 字符）：整体回退默认空清单并上报
    useSettingsStore.getState().hydrateFromBoot(
      {
        settings: { importEntryUrlCandidates: { items: ['x'.repeat(2049)] } },
        systemLocale: null,
      },
      null,
    )
    expect(useSettingsStore.getState().importEntryUrlCandidates).toEqual({ items: [] })
    expect(toast.error).toHaveBeenCalledOnce()
  })
})

describe('偏好动作（即时生效 + fire-and-forget 落库）', () => {
  it('setThemePreference 更新本地并写穿 theme 键', () => {
    useSettingsStore.getState().setThemePreference('dark')
    expect(useSettingsStore.getState().theme.preference).toBe('dark')
    expect(setSettingMock).toHaveBeenCalledExactlyOnceWith('theme', {
      preference: 'dark',
      accent: 'indigo',
    })
  })

  it('setAccent 与 preference 同键合并写穿', () => {
    useSettingsStore.getState().setAccent('teal')
    expect(useSettingsStore.getState().theme).toEqual({ preference: 'system', accent: 'teal' })
    expect(setSettingMock).toHaveBeenCalledWith('theme', { preference: 'system', accent: 'teal' })
  })

  it('setDevMode 同步 ipc 呈现门控并落库', () => {
    useSettingsStore.getState().setDevMode(true)
    expect(useSettingsStore.getState().devMode).toEqual({ enabled: true })
    expect(setSettingMock).toHaveBeenCalledWith('devMode', { enabled: true })
  })

  it('写失败不回滚 UI（本次会话已生效），经统一协议上报', async () => {
    setSettingMock.mockRejectedValue({
      kind: 'apilot_error',
      code: 'DB_WRITE_FAILED',
      message: 'write failed',
    })
    useSettingsStore.getState().setThemePreference('dark')
    // 本地已即时生效
    expect(useSettingsStore.getState().theme.preference).toBe('dark')
    // 异步落库失败 → 上报（微任务排空后断言）
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce())
    expect(useSettingsStore.getState().theme.preference).toBe('dark')
  })

  it('setCloseBehavior 更新本地并写穿 closeBehavior 键（弹窗记住选择与设置面板共用）', () => {
    useSettingsStore.getState().setCloseBehavior('tray')
    expect(useSettingsStore.getState().closeBehavior).toEqual({ action: 'tray' })
    expect(setSettingMock).toHaveBeenCalledWith('closeBehavior', { action: 'tray' })

    useSettingsStore.getState().setCloseBehavior('exit')
    expect(useSettingsStore.getState().closeBehavior).toEqual({ action: 'exit' })
    expect(setSettingMock).toHaveBeenLastCalledWith('closeBehavior', { action: 'exit' })
  })

  it('setSyncParallelFetch 更新本地并写穿 syncParallelFetch 键（勾选 / 取消同一入口）', () => {
    useSettingsStore.getState().setSyncParallelFetch(true)
    expect(useSettingsStore.getState().syncParallelFetch).toEqual({ enabled: true, concurrency: 4 })
    expect(setSettingMock).toHaveBeenCalledWith('syncParallelFetch', {
      enabled: true,
      concurrency: 4,
    })

    useSettingsStore.getState().setSyncParallelFetch(false)
    expect(useSettingsStore.getState().syncParallelFetch).toEqual({
      enabled: false,
      concurrency: 4,
    })
    expect(setSettingMock).toHaveBeenLastCalledWith('syncParallelFetch', {
      enabled: false,
      concurrency: 4,
    })
  })

  it('setSyncParallelFetchConcurrency 合法档写穿并保留开关位；越界拒绝不落库', () => {
    // 合法档：整键写穿（开关联动保留）
    useSettingsStore.getState().setSyncParallelFetch(true)
    expect(useSettingsStore.getState().setSyncParallelFetchConcurrency(2)).toBe(true)
    expect(useSettingsStore.getState().syncParallelFetch).toEqual({ enabled: true, concurrency: 2 })
    expect(setSettingMock).toHaveBeenLastCalledWith('syncParallelFetch', {
      enabled: true,
      concurrency: 2,
    })

    // 越界（0 低于下界 / 9 高于上界 / 非整数）：拒绝返回 false，本地与落库均不变
    for (const bad of [0, 9, 2.5]) {
      expect(useSettingsStore.getState().setSyncParallelFetchConcurrency(bad)).toBe(false)
    }
    expect(useSettingsStore.getState().syncParallelFetch).toEqual({ enabled: true, concurrency: 2 })
    expect(setSettingMock).toHaveBeenLastCalledWith('syncParallelFetch', {
      enabled: true,
      concurrency: 2,
    })
  })

  it('addImportEntryUrlCandidate 追加尾部并写穿，trim 与去重生效；空串 / 重复 / 满额拒绝', () => {
    expect(useSettingsStore.getState().addImportEntryUrlCandidate('/swagger/index.html')).toBe(true)
    expect(useSettingsStore.getState().importEntryUrlCandidates).toEqual({
      items: ['/swagger/index.html'],
    })
    expect(setSettingMock).toHaveBeenCalledWith('importEntryUrlCandidates', {
      items: ['/swagger/index.html'],
    })

    // 前后空白 trim 后入库
    expect(useSettingsStore.getState().addImportEntryUrlCandidate('  https://host/swagger  ')).toBe(
      true,
    )
    expect(useSettingsStore.getState().importEntryUrlCandidates).toEqual({
      items: ['/swagger/index.html', 'https://host/swagger'],
    })

    // 重复（trim 后等值）拒绝：清单不变、不落库
    expect(useSettingsStore.getState().addImportEntryUrlCandidate('https://host/swagger')).toBe(
      false,
    )
    expect(useSettingsStore.getState().importEntryUrlCandidates.items).toHaveLength(2)

    // 空串（trim 后）拒绝
    expect(useSettingsStore.getState().addImportEntryUrlCandidate('   ')).toBe(false)

    // 满额拒绝（写前拦截：第 33 条起不再入清单）
    for (let i = 0; i < IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT; i++) {
      useSettingsStore.getState().addImportEntryUrlCandidate(`https://host${i}/swagger`)
    }
    const fullCount = useSettingsStore.getState().importEntryUrlCandidates.items.length
    expect(fullCount).toBe(IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT)
    expect(useSettingsStore.getState().addImportEntryUrlCandidate('https://one-more/swagger')).toBe(
      false,
    )
    expect(useSettingsStore.getState().importEntryUrlCandidates.items.length).toBe(
      IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT,
    )
  })

  it('addImportEntryUrlCandidate 整键字节超限拒绝：清单与落库不变；上限内照常追加', () => {
    // 两条约 2000 字符候选：整键 JSON 序列化 4017 字节（{"items":[ … ]} 骨架 12
    // 字节＋两条各 2002 字节＋分隔逗号 1 字节），贴近 4096 字节上限
    const longA = 'a'.repeat(2000)
    const longB = 'b'.repeat(2000)
    useSettingsStore.setState({ importEntryUrlCandidates: { items: [longA, longB] } })

    // 加入 100 字符候选 → 4120 字节超上限：拒绝返回 false，清单不变、不落库
    // （乐观更新不发生，fire-and-forget 落库自然不触发）
    expect(useSettingsStore.getState().addImportEntryUrlCandidate('x'.repeat(100))).toBe(false)
    expect(useSettingsStore.getState().importEntryUrlCandidates.items).toEqual([longA, longB])
    expect(setSettingMock).not.toHaveBeenCalled()

    // 加入 50 字符候选 → 4070 字节在上限内：照常追加并写穿
    expect(useSettingsStore.getState().addImportEntryUrlCandidate('y'.repeat(50))).toBe(true)
    expect(useSettingsStore.getState().importEntryUrlCandidates.items).toEqual([
      longA,
      longB,
      'y'.repeat(50),
    ])
    expect(setSettingMock).toHaveBeenCalledExactlyOnceWith('importEntryUrlCandidates', {
      items: [longA, longB, 'y'.repeat(50)],
    })
  })

  it('removeImportEntryUrlCandidate 按值删除并写穿，其余顺序保留；不存在的值为空操作', () => {
    useSettingsStore.getState().addImportEntryUrlCandidate('/a')
    useSettingsStore.getState().addImportEntryUrlCandidate('/b')
    setSettingMock.mockClear()

    useSettingsStore.getState().removeImportEntryUrlCandidate('/a')
    expect(useSettingsStore.getState().importEntryUrlCandidates).toEqual({ items: ['/b'] })
    expect(setSettingMock).toHaveBeenCalledExactlyOnceWith('importEntryUrlCandidates', {
      items: ['/b'],
    })

    // 不存在的值：清单与落库调用均不变
    setSettingMock.mockClear()
    useSettingsStore.getState().removeImportEntryUrlCandidate('/missing')
    expect(useSettingsStore.getState().importEntryUrlCandidates).toEqual({ items: ['/b'] })
    expect(setSettingMock).not.toHaveBeenCalled()
  })

  it('setWorkflowPin 写穿映射键，null 取消固定且其余空间固定保留', () => {
    useSettingsStore.getState().setWorkflowPin('ws1', 'wf1')
    expect(useSettingsStore.getState().workflowPins).toEqual({ ws1: 'wf1' })
    expect(setSettingMock).toHaveBeenCalledWith('workflowPins', { ws1: 'wf1' })

    useSettingsStore.getState().setWorkflowPin('ws2', 'wf2')
    expect(useSettingsStore.getState().workflowPins).toEqual({ ws1: 'wf1', ws2: 'wf2' })

    useSettingsStore.getState().setWorkflowPin('ws1', null)
    expect(useSettingsStore.getState().workflowPins).toEqual({ ws2: 'wf2' })
    expect(setSettingMock).toHaveBeenLastCalledWith('workflowPins', { ws2: 'wf2' })
  })
})

describe('派生选择器', () => {
  it('resolvedTheme：显式偏好直用，system 跟随系统真值', () => {
    useSettingsStore.setState({
      theme: { preference: 'light', accent: 'indigo' },
      systemTheme: 'dark',
    })
    expect(selectResolvedTheme(useSettingsStore.getState())).toBe('light')
    useSettingsStore.setState({ theme: { preference: 'system', accent: 'indigo' } })
    expect(selectResolvedTheme(useSettingsStore.getState())).toBe('dark')
    useSettingsStore.setState({ systemTheme: null })
    expect(selectResolvedTheme(useSettingsStore.getState())).toBe('light')
  })

  it('resolvedLocale：system 态走解析链（os locale 前缀归档）', () => {
    useSettingsStore.setState({ locale: { preference: 'system' }, systemLocale: 'en-US' })
    expect(selectResolvedLocale(useSettingsStore.getState())).toBe('en')
    useSettingsStore.setState({ locale: { preference: 'zh-CN' } })
    expect(selectResolvedLocale(useSettingsStore.getState())).toBe('zh-CN')
  })
})

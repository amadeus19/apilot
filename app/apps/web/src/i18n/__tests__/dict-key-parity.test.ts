import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { en } from '../locales/en'
import { zhCN } from '../locales/zh-CN'

/**
 * 键集合对照测试：快照记录每个域的「键数 + 域内升序键名清单的 sha256 摘要
 * （前 16 位）」。丢键、键改名、结构漂移都会让键数或摘要失配而失败，按域定位。
 * 有意变更键集合时，同批更新对应的快照行与总键数。
 * en 与 zh-CN 的结构同构由 en.ts 的 `satisfies Dict` 在编译期保证，这里再以
 * 运行时互等断言兜底。
 */

/** 快照：域 → [键数, 域内升序键名清单的 sha256 摘要前 16 位] */
const SNAPSHOT: Readonly<Record<string, readonly [count: number, hash: string]>> = {
  apiTree: [61, '449438f05d07797a'],
  commandPalette: [33, 'cefba7e320332959'],
  common: [9, '6b0ed5edfac7169a'],
  contextmenu: [6, '0609797edca70db3'],
  editor: [101, '7a598ccdc028ac18'],
  errors: [78, '00b1d54c2526c3d8'],
  history: [29, 'd3991c5d4713c57d'],
  historyDetail: [22, '8b8471fe7208f397'],
  keybindings: [9, '98848031ac38bcea'],
  response: [89, 'a3b28a6ea53629b9'],
  settings: [231, '5b2a371f9a5ebc2c'],
  shell: [47, '372be7472a286fcb'],
  statusBar: [6, '89d24b7f5affa6cb'],
  sync: [62, 'a8c5601dd9b33905'],
  tabs: [8, '934d9ee29bfa616f'],
  workspace: [62, '75ee935ddf5642ba'],
  workspaceSettings: [15, 'd2e0520c88db9b33'],
  variables: [145, 'c1578399d61b6135'],
  workflows: [223, '47719adac875be0e'],
}

/** 总键数（各域快照键数之和），键集变化时与 SNAPSHOT 同批更新 */
const TOTAL_KEYS = 1236

/** 与 core.ts lookup 同口径的叶子判定：string 或含 other 键的复数节点 */
function walkKeys(node: unknown, prefix: string, out: string[]): void {
  if (typeof node === 'string') {
    out.push(prefix)
    return
  }
  if (typeof node !== 'object' || node === null) return
  const record = node as Record<string, unknown>
  if (typeof record.other === 'string') {
    out.push(prefix)
    return
  }
  for (const key of Object.keys(record)) {
    walkKeys(record[key], prefix ? `${prefix}.${key}` : key, out)
  }
}

/** 全键清单按首段（功能域前缀）分组 */
function domainsOf(dict: unknown): Map<string, string[]> {
  const keys: string[] = []
  walkKeys(dict, '', keys)
  const domains = new Map<string, string[]>()
  for (const key of keys) {
    const domain = key.split('.')[0]
    const bucket = domains.get(domain)
    if (bucket) bucket.push(key)
    else domains.set(domain, [key])
  }
  return domains
}

/** 域内升序键名清单的摘要（与快照生成口径一致） */
function hashOf(keys: readonly string[]): string {
  return createHash('sha256')
    .update([...keys].sort().join('\n'))
    .digest('hex')
    .slice(0, 16)
}

function assertMatchesSnapshot(label: string, dict: unknown): void {
  const domains = domainsOf(dict)
  expect([...domains.keys()].sort(), `${label} 域清单应与快照一致（新增域请更新快照）`).toEqual(
    Object.keys(SNAPSHOT).sort(),
  )
  let total = 0
  for (const [domain, keys] of domains) {
    total += keys.length
    const [count, hash] = SNAPSHOT[domain] as readonly [number, string]
    expect(keys.length, `${label} 域 ${domain} 键数应与快照一致`).toBe(count)
    expect(hashOf(keys), `${label} 域 ${domain} 键名摘要应与快照一致`).toBe(hash)
  }
  expect(total, `${label} 总键数应与拆分前一致`).toBe(TOTAL_KEYS)
}

describe('i18n 字典键集合对照（拆分前快照固化，防迁移丢键）', () => {
  it('zh-CN：域级键数与键名摘要与拆分前完全一致', () => {
    assertMatchesSnapshot('zh-CN', zhCN)
  })

  it('en：域级键数与键名摘要与拆分前完全一致', () => {
    assertMatchesSnapshot('en', en)
  })

  it('两语言键集合运行时互等（编译期 satisfies Dict 的双保险）', () => {
    const zhKeys = domainsOf(zhCN)
    const enKeys = domainsOf(en)
    for (const [domain, keys] of zhKeys) {
      expect([...keys].sort(), `en 域 ${domain} 键集合应与 zh-CN 一致`).toEqual(
        [...(enKeys.get(domain) ?? [])].sort(),
      )
    }
    expect(enKeys.size).toBe(zhKeys.size)
  })

  it('同步应用中止文案两语言各就其位（英文侧不回退中文）', () => {
    expect(zhCN.sync.wizard.draftFlushAborted).toBe('草稿落盘失败，已中止应用')
    const enValue = en.sync.wizard.draftFlushAborted
    expect(enValue.length).toBeGreaterThan(0)
    expect(enValue).not.toMatch(/[\u4e00-\u9fff]/)
  })
})

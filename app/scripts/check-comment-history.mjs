#!/usr/bin/env node
/**
 * 拦源码注释里的交付历史写法（注释只陈述代码现状，交付经过只属于提交信息
 * 与更新日志）。
 *
 * 用法（Node ESM，零第三方依赖）：
 *   node scripts/check-comment-history.mjs --all
 *       扫 app/ 下全部已跟踪源码文件的注释行（质量门禁用）。
 *   node scripts/check-comment-history.mjs --staged
 *       只扫暂存区新增的注释行（pre-commit 用）：存量命中不算，新写入的才算。
 *   node scripts/check-comment-history.mjs --stdin <路径>
 *       扫标准输入送入的内容，按给定路径的扩展名套同一套规则；
 *       用于验证历史版本：git show <提交>:<路径> | node 本脚本 --stdin <路径>。
 *   node scripts/check-comment-history.mjs --self-test
 *       跑内嵌正反样例，全部符合预期才通过。
 *
 * 特征正则集中在 FEATURES 常量（注释自身也是扫描对象，故头部说明不列举特征
 * 字面量）；每条特征只拦明确属于交付历史的形态，规避误伤的理由见各条 note
 * 字段。豁免清单见 EXEMPTIONS。
 *
 * 语言范围：
 *   - C 系（双斜杠行注释与斜杠星块注释）：ts tsx mjs rs css——css 的斜杠星
 *     注释走同一条状态机；
 *   - 井号行注释：sh toml yaml；点文件按文件名识别——内容以井号注释为主的
 *     .gitignore、.prettierignore 同样在扫描范围；
 *   - sql（双减号行注释与斜杠星块注释）：迁移文件注释常含决策记录；
 *   - html（<!-- -->）：入口文件 index.html；
 *   - 不扫：Markdown、CHANGELOG*、*.json（含 .prettierrc、.oxlintrc.json 这类
 *     JSON 内容的配置文件）、锁文件、*.snap、图片字体等非代码文件（不在下方
 *     扩展名表与点文件名单内即自然跳过）。
 */

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import process from 'node:process'

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const REPO_ROOT = resolve(APP_ROOT, '..')

// —— 注释语法按扩展名分组 ——
// c：双斜杠行注释 + 斜杠星块注释；hash：井号行注释；sql：双减号行注释 +
// 斜杠星块注释；html：尖括号感叹号块注释（跨行）。
const LANG_BY_EXT = {
  ts: 'c',
  tsx: 'c',
  mjs: 'c',
  rs: 'c',
  css: 'c',
  sh: 'hash',
  toml: 'hash',
  yaml: 'hash',
  yml: 'hash',
  sql: 'sql',
  html: 'html',
}

// 锁文件与快照文件即使扩展名落在上表内也不扫（机器生成物，注释无人类语义）。
const SKIP_PATH_RE = /(^|\/)pnpm-lock\.yaml$|\.snap$/

// 内容以井号注释为主的点文件按文件名识别（点文件没有扩展名语义）；JSON 内容的
// .prettierrc、.oxlintrc.json 这类配置文件不在名单内。
const HASH_COMMENT_DOTFILES = new Set(['.gitignore', '.prettierignore'])

// —— 特征集合（每条特征只拦明确属于交付历史的形态，规避误伤的理由见各条 note）——
const FEATURES = [
  {
    name: '变更日期',
    re: /(?<!\.log\.)20\d\d-\d\d-\d\d(?![\sT]+\d\d:\d\d)/,
    note: '日期独立命中——变更记录最常见的形态（（2026-10-21）：sync 域删 X、增 Y 式的括号日期流水行、行首裸日期条目）只带日期、不带决策词，靠同行决策词兜不住。只放行两类现状事实：日志轮转文件名示例（apilot.log.2026-09-28，日期前面紧跟 .log.）与完整时间戳（2026-10-02 15:30:00、2026-01-01T00:00:00Z，日期后面紧跟空白或 T 再接 hh:mm）——前者是数据示例的文件名形态，后者是测试注入的固定时间，都不是变更日期。',
  },
  {
    name: '版本演进',
    re: /v\d+\.\d+\.\d+(?=[^\n]*(?:摘编|同源|adapted from))|(?:摘编|同源|adapted from)(?=[^\n]*v\d+\.\d+\.\d+)/i,
    note: '三段版本号须与演进词（摘编/同源/adapted from）同行同现才命中：独立的三段版本号会误伤 OpenAPI 3.2.0 这类事实陈述、上游依赖行为说明（打包器某版本起的行为变化）与发版脚本用法示例；单段形态（如图序列化版本常量的兼容说明）不在特征范围。演进词取 i18n changelog 分组注释的实际写法。',
  },
  {
    name: '变更记录词',
    re: /变更记录|变更历史/,
    note: '直白自述交付经过的词面，没有歧义形态，直接命中。',
  },
  {
    name: '数字流水',
    re: /(?<!\.)\d+\s*→\s*\d+/,
    note: '整数形态的数值流水（键数 44→49 这类计数对比）是交付叙事；负向后行断言排除小数衔接——解析库 2.0→3.0 的版本升级路径属现状事实。',
  },
  {
    name: '票号',
    re: /号票|号调研|(?<!门)(?<!车)(?<!发)(?<!邮)(?<!钞)(?<!彩)票\s*\d+/,
    note: '「号票」「号调研」同为「N 号 + 单字」的引用形态（如「02 号调研 §1.7」）；「票 \\d+」形态带常见票据名词（门票/发票等）的负向后行断言——这类名词的普通用法不是票号引用。',
  },
  {
    name: '阶段号',
    re: /Phase\s*\d+/,
    note: '路线图阶段引用（Cargo.toml 依赖分组、迁移文件头部、E2E 文件头部的 Phase N）全是调度视角叙事，现状陈述不写 Phase N。',
  },
  {
    name: 'ADR 引用',
    re: /ADR-\d+/,
    note: '架构决策记录编号引用是注释规范明令禁止的形态。',
  },
  {
    name: '交付叙事词',
    re: /原先|已收编|已废弃/,
    note: '「原先」「已收编」「已废弃」直接陈述交付经过；「改为」「此前」「已删除」不收——它们在现状描述里有合法用法（可把 A 改为 B、校验失败在此前 return、返回已删除条目的列表），与叙事用法二义，无法用正则区分。',
  },
  {
    name: '决策出处',
    re: /(?<!须)(?<!需)用户裁定|拍板|定案/,
    note: '「用户裁定」排除流程规则前缀（须/需）——「须用户裁定」是流程规则陈述而非决策记录；「拍板」「定案」是决策出处的标注词，直接命中。',
  },
  {
    name: '路线图口吻',
    re: /本期|后续阶段/,
    note: '「本期」「后续阶段」是路线图推进叙事词，现状陈述不使用。',
  },
  {
    name: '规格文档引用',
    re: /\bspec\b\s*§|spec\s+DDL|\bPRD\b|§|设计文档/,
    note: '独立 spec 词在 playwright-test 下指测试文件（spec 文件、workbench.spec），故只拦 spec 与章节标记的组合形态；「§」在代码注释里只用于章节引用；「PRD」「设计文档」是规格文档引用词面。',
  },
]

// —— 豁免清单：文件（支持 * 与 ** 通配）+ 行内片段 + 理由 ——
// 只在命中处放行；--all 模式下不再命中任何内容的条目按失效报错。
// 已发布迁移整文件豁免（fragment 为空串＝该文件所有命中放行）：sqlx::migrate!
// 按文件字节算校验和，改动会让存量库启动失败，头部注释随文件冻结；新迁移
// 不在清单之列，照常拦截。
const EXEMPTIONS = [
  {
    file: 'app/apps/web/src/i18n/locales/zh-CN/settings.ts',
    fragment: 'v0.9.',
    reason: 'changelog 键的分组注释，标识下方各键对应哪个版本的内容',
  },
  {
    file: 'app/apps/web/src/i18n/locales/en/settings.ts',
    fragment: 'v0.9.',
    reason: 'changelog 键的分组注释，标识下方各键对应哪个版本的内容',
  },
  ...[
    '0001_settings',
    '0004_run_records',
    '0005_user_data_timeout',
    '0006_auth_columns',
    '0007_variable_domain',
    '0008_sync_snapshots',
    '0012_category_recommended_base_url',
    '0015_sync_pending_fetch',
    '0016_clear_endpoint_badges',
  ].map((name) => ({
    file: `app/apps/web/src-tauri/migrations/${name}.sql`,
    fragment: '',
    reason: '已发布迁移文件，字节被 sqlx 校验和冻结',
  })),
]

// —— 注释扫描器：返回 [{ lineNo, text }]，text 为该行的注释片段（已去首尾空白）——

/** C 系：双斜杠行注释与斜杠星块注释；字符串内的注释符不触发。 */
function scanC(content) {
  const lines = content.split('\n')
  const out = []
  let inBlock = false
  let template = false // 反引号字符串跨行
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    let text = ''
    let quote = template ? '`' : ''
    let j = 0
    while (j < raw.length) {
      const ch = raw[j]
      const next = raw[j + 1]
      if (quote) {
        if (ch === '\\') {
          j += 2
          continue
        }
        if (ch === quote) {
          quote = ''
        }
        j++
        continue
      }
      if (inBlock) {
        if (ch === '*' && next === '/') {
          inBlock = false
          j += 2
          continue
        }
        text += ch
        j++
        continue
      }
      if (ch === '/' && next === '/') {
        text += raw.slice(j + 2)
        break // 行注释收到行尾
      }
      if (ch === '/' && next === '*') {
        inBlock = true
        j += 2
        continue
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch
        j++
        continue
      }
      j++
    }
    // 单双引号到行尾未闭合视为病态行，字符串状态行尾重置；反引号保留跨行
    template = quote === '`'
    const t = text.trim()
    if (t) out.push({ lineNo: i + 1, text: t })
  }
  return out
}

/** 井号系（sh/toml/yaml）：井号行注释；引号内的井号不触发。 */
function scanHash(content) {
  const out = []
  for (const [i, raw] of content.split('\n').entries()) {
    let text = ''
    let quote = ''
    for (let j = 0; j < raw.length; j++) {
      const ch = raw[j]
      if (quote) {
        if (ch === '\\') {
          j++
          continue
        }
        if (ch === quote) quote = ''
        continue
      }
      if (ch === '#' && text === '') {
        text = raw.slice(j + 1)
        break
      }
      if (ch === '"' || ch === "'") quote = ch
    }
    const t = text.trim()
    if (t) out.push({ lineNo: i + 1, text: t })
  }
  return out
}

/** sql：双减号行注释与斜杠星块注释；单引号字符串内的注释符不触发。 */
function scanSql(content) {
  const lines = content.split('\n')
  const out = []
  let inBlock = false
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    let text = ''
    let quote = false
    let j = 0
    while (j < raw.length) {
      const ch = raw[j]
      const next = raw[j + 1]
      if (quote) {
        if (ch === "'") {
          if (next === "'") {
            j += 2 // sql 的双单引号转义
            continue
          }
          quote = false
        }
        j++
        continue
      }
      if (inBlock) {
        if (ch === '*' && next === '/') {
          inBlock = false
          j += 2
          continue
        }
        text += ch
        j++
        continue
      }
      if (ch === '-' && next === '-') {
        text += raw.slice(j + 2)
        break
      }
      if (ch === '/' && next === '*') {
        inBlock = true
        j += 2
        continue
      }
      if (ch === "'") {
        quote = true
        j++
        continue
      }
      j++
    }
    const t = text.trim()
    if (t) out.push({ lineNo: i + 1, text: t })
  }
  return out
}

/** html：<!-- --> 块注释（可跨行）。 */
function scanHtml(content) {
  const lines = content.split('\n')
  const out = []
  let inComment = false
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    let text = ''
    let j = 0
    while (j < raw.length) {
      if (inComment) {
        const end = raw.indexOf('-->', j)
        if (end === -1) {
          text += raw.slice(j)
          break
        }
        text += raw.slice(j, end)
        inComment = false
        j = end + 3
        continue
      }
      const start = raw.indexOf('<!--', j)
      if (start === -1) break
      text += raw.slice(start + 4)
      inComment = true
      j = raw.length
    }
    const t = text.trim()
    if (t) out.push({ lineNo: i + 1, text: t })
  }
  return out
}

const SCANNERS = { c: scanC, hash: scanHash, sql: scanSql, html: scanHtml }

/**
 * --staged 用：对单行（无上下文）提取注释片段。整行跑一遍扫描器之外，
 * 再补块注释续行形态（行首星号开头）——块注释跨行时续行单独出现在 diff 里。
 */
function lineSnippet(line, lang) {
  const found = SCANNERS[lang](line)
  if (found.length > 0) return found.map((f) => f.text)
  if (lang === 'c') {
    const t = line.trim()
    if (t.startsWith('*')) {
      const s = t.replace(/^\*+/, '').trim()
      if (s) return [s]
    }
  }
  return []
}

/** 扩展名或点文件名 → 语言；非扫描对象返回 null。--all 与 --staged 共用此判定。 */
function langOf(path) {
  if (SKIP_PATH_RE.test(path)) return null
  const base = path.split('/').pop()
  if (HASH_COMMENT_DOTFILES.has(base)) return 'hash'
  const dot = base.lastIndexOf('.')
  if (dot === -1) return null
  return LANG_BY_EXT[base.slice(dot + 1)] ?? null
}

/** 通配转正则：** 跨段、* 单段内任意（不含 /）。 */
function globToRe(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  const re = escaped.replace(/\*\*/g, '\0').replace(/\*/g, '[^/]*').replace(/\0/g, '.*')
  return new RegExp(`^${re}$`)
}

const HIT_SEPARATOR = '  '

/** 对一个注释片段跑特征匹配，返回命中的特征名数组。 */
function matchFeatures(text) {
  return FEATURES.filter((f) => f.re.test(text)).map((f) => f.name)
}

// —— 豁免判定共用件：checkSnippets（--all/--stdin）与 runStaged（--staged）同口径 ——

/** 预编译豁免条目：文件通配转正则，片段与理由保持原样。 */
function compileExemptions(exemptions) {
  return exemptions.map((e) => ({ re: globToRe(e.file), frag: e.fragment }))
}

/** 单片段豁免判定：返回首个匹配的豁免条目下标，无匹配为 -1
 * （文件路径匹配通配且片段包含豁免片段）。 */
function exemptIndex(compiled, path, text) {
  return compiled.findIndex((c) => c.re.test(path) && text.includes(c.frag))
}

/** 单片段是否豁免。 */
function isExempt(compiled, path, text) {
  return exemptIndex(compiled, path, text) !== -1
}

/**
 * 核心检查：逐片段跑特征，应用豁免。
 * 返回 { hits: [{ path, lineNo, feature, text }], exemptionUse: boolean[] }。
 */
function checkSnippets(path, snippets, exemptions) {
  const compiled = compileExemptions(exemptions)
  const exemptionUse = exemptions.map(() => false)
  const hits = []
  for (const { lineNo, text } of snippets) {
    const features = matchFeatures(text)
    if (features.length === 0) continue
    const lineIndex = exemptIndex(compiled, path, text)
    if (lineIndex !== -1) {
      exemptionUse[lineIndex] = true
      continue
    }
    for (const feature of features) {
      hits.push({ path, lineNo, feature, text })
    }
  }
  return { hits, exemptionUse }
}

const HEADER = '[comment-history]'
const ADVICE = '以上注释命中交付历史特征。改法：变更历史只属于提交信息，注释只陈述代码现状。'

function reportHits(hits) {
  for (const h of hits) {
    console.error(`${h.path}:${h.lineNo}${HIT_SEPARATOR}[${h.feature}]${HIT_SEPARATOR}${h.text}`)
  }
  console.error(ADVICE)
}

function fail(message) {
  console.error(`${HEADER} 错误：${message}`)
  process.exit(2)
}

function git(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    cwd: REPO_ROOT,
    maxBuffer: 64 * 1024 * 1024,
  })
}

/** --all：git ls-files 枚举 app/ 下已跟踪文件，逐个扫注释。 */
function runAll() {
  const files = git(['ls-files', 'app/'])
    .split('\n')
    .filter((f) => f && langOf(f) !== null)
  const allHits = []
  const exemptionUse = EXEMPTIONS.map(() => false)
  for (const file of files) {
    const lang = langOf(file)
    let content
    try {
      content = readFileSync(resolve(REPO_ROOT, file), 'utf8')
    } catch {
      continue // ls-files 与工作区短暂不一致（并发提交期间文件被替换）时跳过
    }
    const snippets = SCANNERS[lang](content.replace(/\r/g, ''))
    const result = checkSnippets(file, snippets, EXEMPTIONS)
    allHits.push(...result.hits)
    result.exemptionUse.forEach((used, k) => {
      if (used) exemptionUse[k] = true
    })
  }
  const stale = EXEMPTIONS.filter((_, k) => !exemptionUse[k])
  if (allHits.length > 0) reportHits(allHits)
  for (const entry of stale) {
    console.error(
      `${HEADER} 豁免清单条目已失效（--all 下不再命中任何内容），请删除：${entry.file} 的「${entry.fragment}」`,
    )
  }
  if (allHits.length > 0 || stale.length > 0) process.exit(1)
  console.log(`${HEADER} ok`)
}

/** --staged：解析 git diff --cached -U0，只查新增行。 */
function runStaged() {
  const diff = git(['diff', '--cached', '-U0', '--diff-filter=ACMR'])
  const compiled = compileExemptions(EXEMPTIONS)
  const hits = []
  let currentPath = null
  let lang = null
  for (const rawLine of diff.split('\n')) {
    const line = rawLine.replace(/\r$/, '')
    if (line.startsWith('diff --git ')) {
      currentPath = null
      lang = null
      continue
    }
    if (line.startsWith('+++ b/')) {
      currentPath = line.slice(6).replace(/\t.*$/, '')
      // 与 --all 同口径：只查 app/ 下的暂存文件
      if (!currentPath.startsWith('app/')) currentPath = null
      lang = currentPath === null ? null : langOf(currentPath)
      continue
    }
    if (!currentPath || lang === null) continue
    if (!line.startsWith('+') || line.startsWith('+++')) continue
    for (const text of lineSnippet(line.slice(1), lang)) {
      const features = matchFeatures(text)
      if (features.length === 0) continue
      if (isExempt(compiled, currentPath, text)) continue
      for (const feature of features) {
        hits.push({ path: currentPath, lineNo: '?', feature, text })
      }
    }
  }
  if (hits.length > 0) {
    reportHits(hits)
    process.exit(1)
  }
}

/** --stdin：按给定路径的扩展名套规则扫管道内容。 */
async function runStdin(path) {
  if (!path) fail('--stdin 需要一个路径参数（按其扩展名套用注释规则）')
  const lang = langOf(path)
  if (lang === null) {
    // 非扫描对象的历史版本视为通过（与 --all 的文件口径一致）
    console.log(`${HEADER} ok（${path} 不在扫描范围）`)
    return
  }
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const content = Buffer.concat(chunks).toString('utf8').replace(/\r/g, '')
  const snippets = SCANNERS[lang](content)
  const { hits } = checkSnippets(path, snippets, EXEMPTIONS)
  if (hits.length > 0) {
    reportHits(hits)
    process.exit(1)
  }
  console.log(`${HEADER} ok`)
}

// —— --self-test：内嵌正反样例，全部符合预期才通过 ——
// 每条特征至少一个该报的与一个不该报的；不该报的样例同时覆盖已知的
// 误伤形态（现状陈述、上游事实、测试文件领域用语等）。
const SELF_TESTS = [
  // —— 日期：独立命中，放行日志文件名示例与完整时间戳 ——
  { path: 'x/a.ts', content: '// 2026-11-28 定案：拆分两域\n', expect: 'fail' },
  { path: 'x/b.ts', content: '// PRD 偏差修正（分组裁定不做，2026-10-14）\n', expect: 'fail' },
  { path: 'x/a3.ts', content: '// 2026-11-26：字典导语改写\n', expect: 'fail' },
  { path: 'x/b3.ts', content: '// （2026-10-21）：sync 域删 X、增 Y\n', expect: 'fail' },
  {
    path: 'x/c.ts',
    content: '/** 注入「现在」＝2026-10-02 15:30:00 本地时间 */\n',
    expect: 'pass',
  },
  {
    path: 'x/d.ts',
    content: '// 文件名含日期（apilot.log.2026-09-28），字典序即时间序\n',
    expect: 'pass',
  },
  { path: 'x/e.ts', content: '// 截止 2027-01-31 前无所谓\n', expect: 'fail' },
  // —— 版本演进：三段版本 + 演进词报、独立版本不报 ——
  { path: 'x/f.ts', content: '// v0.9.1 条目摘编自该版 release 说明\n', expect: 'fail' },
  {
    path: 'x/g.ts',
    content: "// v0.9.1 entries adapted from that release's notes\n",
    expect: 'fail',
  },
  {
    path: 'x/h.ts',
    content: '// tauri-bundler（v2.12.0 起）对 AArch64 实际输出 "arm64"\n',
    expect: 'pass',
  },
  { path: 'x/i.ts', content: '// OpenAPI 3.2.0 支持 JSON Schema 2020-12\n', expect: 'pass' },
  { path: 'x/j.ts', content: '// 支持版本 v2 的响应格式\n', expect: 'pass' },
  // —— 直白自述类 ——
  { path: 'x/k.ts', content: '// 变更记录：新增字段\n', expect: 'fail' },
  { path: 'x/l.ts', content: 'const s = "变更记录"\n', expect: 'pass' },
  // —— 数字流水：整数流水报、小数衔接不报 ——
  { path: 'x/m.ts', content: '// 键数 44→49\n', expect: 'fail' },
  { path: 'x/n.css', content: '/* 值经 WCAG AA 校验加深：success 0.55→0.53 */\n', expect: 'fail' },
  { path: 'x/o.ts', content: '// crate 的 upgrade()（2.0→3.0）会丢字段\n', expect: 'pass' },
  { path: 'x/p.ts', content: '// 快照：域 → [键数, 摘要]\n', expect: 'pass' },
  // —— 票号 ——
  { path: 'x/q.ts', content: '// 01 号票落地\n', expect: 'fail' },
  { path: 'x/r.ts', content: '// Tauri 组合配置（02 号调研 §1.7）\n', expect: 'fail' },
  { path: 'x/s.ts', content: '// 引用「票 3」的占位文本\n', expect: 'fail' },
  { path: 'x/t.ts', content: '// 发票 3 张已入账\n', expect: 'pass' },
  // —— 阶段号 / ADR 引用 ——
  { path: 'x/u.ts', content: '// Phase 2 交付\n', expect: 'fail' },
  { path: 'x/v.ts', content: '// 见 ADR-007\n', expect: 'fail' },
  // —— 交付叙事词 ——
  { path: 'x/w.ts', content: '// 原先写在 A 处\n', expect: 'fail' },
  { path: 'x/x.ts', content: '// 已废弃：改用 foo2\n', expect: 'fail' },
  { path: 'x/y.ts', content: '// 返回已删除条目的列表（现状描述）\n', expect: 'pass' },
  { path: 'x/z.ts', content: '// 可把 file 行改为文本行，反之亦然\n', expect: 'pass' },
  { path: 'x/a2.ts', content: '// 校验失败在此前 return\n', expect: 'pass' },
  // —— 决策出处：决策记录报、流程规则不报 ——
  { path: 'x/b2.ts', content: '// 用户裁定：拆分两域\n', expect: 'fail' },
  { path: 'x/c2.ts', content: '// 详情页拍板版式的骨架提炼\n', expect: 'fail' },
  {
    path: 'x/d2.ts',
    content: '// 已有码改 exit 值属破坏性变更，须用户裁定并同批改夹具\n',
    expect: 'pass',
  },
  // —— 路线图口吻 ——
  { path: 'x/e2.ts', content: '// 本期实现 A\n', expect: 'fail' },
  { path: 'x/f2.ts', content: '// 为 API 文档同步与后续阶段供料\n', expect: 'fail' },
  // —— 规格文档引用：章节形态报、测试文件领域用语不报 ——
  { path: 'x/g2.ts', content: '// Phase 3 工作台 E2E（spec §8.3 七场景）\n', expect: 'fail' },
  { path: 'x/h2.ts', content: '// 分类名不做 UNIQUE 约束（spec DDL 无此约束）\n', expect: 'fail' },
  { path: 'x/i2.ts', content: '// 前驱表（theme-system.md §四 / spec §6.7）\n', expect: 'fail' },
  { path: 'x/j2.ts', content: '// 设计文档已更新\n', expect: 'fail' },
  {
    path: 'x/k2.ts',
    content: '// 当前仅支持单个 spec 文件（teardown 挂 per-file afterAll）\n',
    expect: 'pass',
  },
  { path: 'x/l2.ts', content: '// 与 workbench.spec 同款协议\n', expect: 'pass' },
  { path: 'x/m2.ts', content: '// 本 spec 经合成 DragEvent 直达画布 onDrop\n', expect: 'pass' },
  // —— 各语言注释语法与豁免口径 ——
  { path: 'x/n2.ts', content: '/*\n * 01 号票：键数 +5\n */\n', expect: 'fail' },
  {
    path: 'x/o2.sql',
    content: '-- 值恒明文入库（2026-10-02 定案：不做加密变换）\n',
    expect: 'fail',
  },
  { path: 'x/p2.sh', content: '# 选型定案：X 作唯一解析依赖\n', expect: 'fail' },
  { path: 'x/q2.html', content: '<!-- 变更历史 -->\n', expect: 'fail' },
  { path: 'x/r2.rs', content: '/// 已废弃：改用 foo2\n', expect: 'fail' },
  // 点文件按文件名套井号注释规则；JSON 内容的配置点文件不在扫描范围
  { path: 'x/.gitignore', content: '# 2026-10-06 定案：忽略产物目录\n', expect: 'fail' },
  { path: 'x/.oxlintrc.json', content: '{}\n', expect: 'pass' },
  { path: 'x/s2.md', content: '<!-- 变更历史 -->\n', expect: 'pass' },
  { path: 'x/t2.sql', content: "-- 建表：语句里 'a--b' 为字符串字面量\n", expect: 'pass' },
  { path: 'x/u2.rs', content: 'let s = r"// 非注释";\n', expect: 'pass' },
  { path: 'x/v2.ts', content: 'const url = "https://example.com/a"\n', expect: 'pass' },
  { path: 'x/w2.ts', content: '/* 本函数当前实现 X */\n', expect: 'pass' },
  {
    path: 'app/apps/web/src/i18n/locales/zh-CN/settings.ts',
    content: '// v0.9.1 条目摘编自该版 release 说明（导语按语言各留一句）\n',
    expect: 'pass', // 豁免清单条目兜住
  },
  {
    path: 'app/apps/web/src/i18n/locales/en/settings.ts',
    content: "// v0.9.1 entries adapted from that release's notes (one intro line per language)\n",
    expect: 'pass', // 豁免清单条目兜住
  },
  {
    path: 'app/apps/web/src-tauri/migrations/0001_settings.sql',
    content: '-- settings：Phase 1 唯一业务前驱表\n',
    expect: 'pass', // 已发布迁移整文件豁免
  },
  {
    path: 'app/apps/web/src-tauri/migrations/9999_future.sql',
    content: '-- Phase 9 交付\n',
    expect: 'fail', // 新迁移不在豁免清单之列
  },
]

function runSelfTest() {
  const failures = []
  for (const [i, t] of SELF_TESTS.entries()) {
    const lang = langOf(t.path)
    if (lang === null) {
      // 非扫描对象（如 Markdown）与 --stdin 同口径：视为通过
      if (t.expect === 'fail') failures.push(`样例 ${i + 1}（${t.path}）：不在扫描范围却期望报错`)
      continue
    }
    const snippets = SCANNERS[lang](t.content.replace(/\r/g, ''))
    const { hits } = checkSnippets(t.path, snippets, EXEMPTIONS)
    const failed = hits.length > 0
    if (failed !== (t.expect === 'fail')) {
      failures.push(
        `样例 ${i + 1}（${t.path}）：期望${t.expect === 'fail' ? '报错' : '通过'}，实际${
          failed ? '报错' : '通过'
        }\n  内容：${t.content.trim()}`,
      )
    }
  }
  if (failures.length > 0) {
    console.error(`${HEADER} 自检失败：`)
    for (const f of failures) console.error(`  ${f}`)
    process.exit(1)
  }
  console.log(`${HEADER} 自检通过（${SELF_TESTS.length} 例）`)
}

// —— 参数分发 ——
const args = process.argv.slice(2)
if (args.includes('--self-test')) {
  runSelfTest()
} else if (args.includes('--all')) {
  runAll()
} else if (args.includes('--staged')) {
  runStaged()
} else if (args.includes('--stdin')) {
  const idx = args.indexOf('--stdin')
  await runStdin(args[idx + 1])
} else {
  console.error(
    '用法：node scripts/check-comment-history.mjs --all | --staged | --stdin <路径> | --self-test',
  )
  process.exit(2)
}

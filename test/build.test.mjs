// 工作台工坊 · 生成器与路由工具的自检（node --test test/build.test.mjs）
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MODULES, THEMES, THEME_LIST, TEMPLATES, TEMPLATE_IDS, THEME_IDS, VERSION, defaultBlueprint, normalizeBlueprint, slugFor, themeVars, emptyAi } from '../lib/catalog.mjs'
import { buildWorkbench, listWorkbenches } from '../lib/build.js'
import { safeAssetPath } from '../index.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(__dirname, '_out')

function freshOut() { fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true }) }

test('目录定义完整：8 模块 / 4 主题 / 4 模板，版本一致', () => {
  assert.equal(VERSION, '0.2.0')
  assert.equal(MODULES.length, 8)
  assert.deepEqual(MODULES.map((m) => m.id), ['overview', 'table', 'import', 'report', 'settings', 'audit', 'batch', 'ai'])
  for (const m of MODULES) { assert.ok(m.label && m.desc && m.icon, '模块缺字段: ' + m.id) }
  assert.equal(THEME_LIST.length, 4)
  assert.equal(TEMPLATES.length, 4)
  for (const t of THEME_LIST) {
    assert.ok(t.primary && t.bg && t.text, '主题缺主色: ' + t.id)
    assert.equal(t.swatch.length, 4)
    const vars = themeVars(t)
    for (const k of ['bg', 'panel', 'primary', 'text', 'muted', 'border', 'font']) assert.ok(vars[k], `主题 ${t.id} 缺 --wb-${k}`)
  }
  // 主题之间主色必须不同，避免"换了等于没换"
  const primaries = new Set(THEME_LIST.map((t) => t.primary))
  assert.equal(primaries.size, THEME_LIST.length)
})

test('normalizeBlueprint：缺省补全、去重、AI 联动自动补 settings', () => {
  const d = defaultBlueprint()
  assert.equal(d.theme, 'porcelain')
  assert.ok(Array.isArray(d.modules) && d.modules.includes('overview'))
  const aiOnly = normalizeBlueprint({ name: ' 测试台 ', modules: ['ai', 'table', 'table'], ai: { enabled: true } })
  assert.equal(aiOnly.name, '测试台')
  assert.deepEqual(aiOnly.modules, ['table', 'settings', 'ai'])
  assert.equal(aiOnly.ai.enabled, true)
  assert.equal(aiOnly.ai.baseUrl, 'https://api.deepseek.com')
  assert.equal(aiOnly.ai.model, 'deepseek-chat')
  // ai 开关关闭时 AI 字段回到默认空值
  const off = normalizeBlueprint({ name: 'x', modules: ['table'] })
  assert.deepEqual(off.ai, emptyAi())
  // 残留 ai 模块但开关未打开：规范化必须把模块摘掉，不能产出「显示未启用、实际能发请求」的蓝图
  const offWithAi = normalizeBlueprint({ name: 'x', modules: ['table', 'ai'], ai: { enabled: false, permission: 'write' } })
  assert.equal(offWithAi.modules.includes('ai'), false)
  assert.equal(offWithAi.ai.enabled, false)
  // 未知主题/模块被丢弃
  const weird = normalizeBlueprint({ name: 'x', theme: 'nope', modules: ['nope', 'table'] })
  assert.equal(weird.theme, 'porcelain')
  assert.deepEqual(weird.modules, ['table'])
  // 非法 AI 枚举回落到默认
  const badAi = normalizeBlueprint({ name: 'x', modules: ['ai'], ai: { enabled: true, permission: 'root', dock: 'left' } })
  assert.equal(badAi.ai.permission, 'confirm')
  assert.equal(badAi.ai.dock, 'right')
})

test('buildWorkbench：4 个模板都能生成 6 个文件且内容自洽', () => {
  freshOut()
  assert.equal(TEMPLATES.length, TEMPLATE_IDS.length)
  for (const t of TEMPLATES) {
    const bp = normalizeBlueprint(t.build())
    const r = buildWorkbench(bp, { outRoot: OUT })
    assert.equal(r.ok, true)
    assert.equal(r.title, bp.name)
    assert.equal(r.url, `/workbench-foundry/view/${r.slug}/index.html`)
    assert.equal(r.files.length, 6)
    for (const f of r.files) assert.ok(fs.existsSync(path.join(r.dir, f)), `${t.id} 缺文件 ${f}`)
    const html = fs.readFileSync(path.join(r.dir, 'index.html'), 'utf8')
    assert.ok(html.includes('<title>' + bp.name + '</title>'))
    assert.ok(html.includes('window.__WB__ = {'))
    assert.ok(!html.includes('{{TITLE}}') && !html.includes('{{BOOT}}'), '模板占位符没被替换')
    const meta = JSON.parse(fs.readFileSync(path.join(r.dir, 'workbench.json'), 'utf8'))
    assert.equal(meta.slug, r.slug)
    assert.equal(meta.version, VERSION)
    assert.deepEqual(meta.modules, bp.modules)
    assert.ok(meta.generatedAt)
    const sample = JSON.parse(fs.readFileSync(path.join(r.dir, 'data', 'sample.json'), 'utf8'))
    assert.deepEqual(sample, meta.table)
    const css = fs.readFileSync(path.join(r.dir, 'style.css'), 'utf8')
    assert.ok(css.includes('--wb-primary:'), '主题变量未注入 style.css')
    assert.ok(!css.includes('/*__WB_VARS__*/'))
    const app = fs.readFileSync(path.join(r.dir, 'app.js'), 'utf8')
    assert.ok(app.includes("var WB = window.__WB__ || {}")) // 生成物只依赖注入的蓝图
    const rm = fs.readFileSync(path.join(r.dir, 'README.md'), 'utf8')
    assert.ok(rm.includes(bp.name) && rm.includes('AI 问答台怎么用'))
    assert.ok(rm.includes('配色预设「' + THEMES[bp.theme].name + '」'), 'README 主题名未正确写入')
    assert.ok(!rm.includes('undefined'), 'README 不应出现 undefined')
    assert.ok(!rm.includes('**总览看板**：总览看板：'), 'README 模块标题不应重复')
  }
  const listed = listWorkbenches(OUT)
  assert.equal(listed.length, 4)
  assert.deepEqual(new Set(listed.map((x) => x.slug)), new Set(['ai', 'approval-bf2442', 'data-b4d6ba', 'blank-7d5439']))
})

test('示例数据条数与模板蓝图里的 table.rows 一致（不凭空补行）', () => {
  freshOut()
  for (const t of TEMPLATES) {
    const bp = normalizeBlueprint(t.build())
    const r = buildWorkbench(bp, { outRoot: OUT })
    const sample = JSON.parse(fs.readFileSync(path.join(r.dir, 'data', 'sample.json'), 'utf8'))
    assert.equal(sample.rows.length, bp.table.rows.length, t.id + ' 行数被改写')
    assert.equal(sample.columns.length, bp.table.columns.length, t.id + ' 列数被改写')
    for (const row of sample.rows) for (const c of sample.columns) assert.ok(c.key in row, `${t.id} 行缺列 ${c.key}`)
  }
})

test('空名称回落默认名 / 空模块被拒；名称里的 HTML 被转义', () => {
  freshOut()
  // 空名称/纯空白由 normalizeBlueprint 回落成默认名，而不是生成一个无标题目录
  assert.equal(normalizeBlueprint({ name: '   ' }).name, '我的工作台')
  assert.equal(normalizeBlueprint({ name: '' }).name, '我的工作台')
  assert.equal(buildWorkbench({ ...defaultBlueprint(), name: '  ' }, { outRoot: OUT }).title, '我的工作台')
  // 模块列表清空后 normalize 会回落成最小可用组合（总览 + 设置），不会产出空白页
  assert.deepEqual(normalizeBlueprint({ ...defaultBlueprint(), modules: [] }).modules, ['overview', 'settings'])
  assert.throws(() => buildWorkbench(defaultBlueprint(), {}), /缺少生成目录/)
  const bp = { ...defaultBlueprint(), name: '<img src=x onerror=alert(1)>' }
  const r = buildWorkbench(bp, { outRoot: OUT })
  const html = fs.readFileSync(path.join(r.dir, 'index.html'), 'utf8')
  assert.ok(!html.includes('<img src=x'))
  assert.ok(html.includes('&lt;img src=x'))
  // 蓝图注入也要挡住 </script> 提前闭合
  const bp2 = { ...defaultBlueprint(), name: 'a",x:"</script><script>alert(2)</script>', subtitle: '</script>' }
  const r2 = buildWorkbench(bp2, { outRoot: OUT })
  const html2 = fs.readFileSync(path.join(r2.dir, 'index.html'), 'utf8')
  assert.equal(html2.split('</script>').length - 1, 2, '注入的 </script> 没被转义')
})

test('同名重生成会覆盖同一个目录（幂等），改选项后产物跟着变', () => {
  freshOut()
  const bp = { ...defaultBlueprint(), name: '重生成台', theme: 'night', modules: ['table', 'report'] }
  const r1 = buildWorkbench(bp, { outRoot: OUT })
  const r2 = buildWorkbench({ ...bp, theme: 'paper' }, { outRoot: OUT })
  assert.equal(r1.slug, r2.slug)
  assert.equal(r2.slug, slugFor(normalizeBlueprint({ ...bp, theme: 'paper' })))
  assert.equal(listWorkbenches(OUT).length, 1)
  const css = fs.readFileSync(path.join(r2.dir, 'style.css'), 'utf8')
  assert.ok(css.includes('--wb-primary: ' + THEME_LIST.find((t) => t.id === 'paper').primary))
  const meta = JSON.parse(fs.readFileSync(path.join(r2.dir, 'workbench.json'), 'utf8'))
  assert.equal(meta.theme, 'paper')
})

test('listWorkbenches 对不存在目录返回空数组，坏蓝图目录被跳过', () => {
  assert.deepEqual(listWorkbenches(path.join(OUT, 'does-not-exist')), [])
  freshOut()
  buildWorkbench(defaultBlueprint(), { outRoot: OUT })
  fs.mkdirSync(path.join(OUT, 'broken'), { recursive: true })
  fs.writeFileSync(path.join(OUT, 'broken', 'workbench.json'), '{ not json', 'utf8')
  fs.mkdirSync(path.join(OUT, 'plain-dir'), { recursive: true })
  assert.equal(listWorkbenches(OUT).length, 1)
})

test('静态路由名归一：只允许视图目录内的白名单文件，挡住穿越与编码变体', () => {
  assert.deepEqual(safeAssetPath('/workbench-foundry/view/ai/index.html'), ['ai', 'index.html'])
  assert.deepEqual(safeAssetPath('/workbench-foundry/view/data-b4d6ba/data/sample.json?x=1'), ['data-b4d6ba', 'data', 'sample.json'])
  assert.equal(safeAssetPath('/workbench-foundry/view/'), null)
  assert.equal(safeAssetPath('/workbench-foundry/view/ai/../../package.json'), null)
  assert.equal(safeAssetPath('/workbench-foundry/view/ai/%2e%2e/%2e%2e/package.json'), null)
  assert.equal(safeAssetPath('/workbench-foundry/view/ai/..\\..\\package.json'), null)
  assert.equal(safeAssetPath('/workbench-foundry/view/ai/%5c..%5cpackage.json'), null)
  assert.equal(safeAssetPath('/workbench-foundry/view/ai/index.html%00.js'), null)
  // 目录名 / 前缀不越界
  assert.deepEqual(safeAssetPath('/workbench-foundry/viewx/ai/index.html'), ['workbench-foundry', 'viewx', 'ai', 'index.html'])
})

test('浏览器端源码静态检查：不引用宿主包、样式前缀独立、模块 id 对上包名', () => {
  const client = fs.readFileSync(path.join(__dirname, '..', 'client.js'), 'utf8')
  assert.ok(client.includes("id: 'dsh-workbench-foundry'"))
  assert.ok(!/from\s+['"]/.test(client), 'client.js 不应有 ESM import')
  assert.ok(client.includes("owner.slots.inject('sidebar.right.pane.tab'"))
  assert.ok(client.includes("tabs.register("))
  const app = fs.readFileSync(path.join(__dirname, '..', 'lib', 'templates', 'app.js'), 'utf8')
  assert.ok(!/\bimport\s|\brequire\(/.test(app), '生成物运行时不应依赖打包器')
  // 生成物运行时对所有从蓝图来的文本走 esc()
  assert.ok(app.includes('function esc(s)'))
})

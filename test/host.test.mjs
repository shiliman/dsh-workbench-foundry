// 工作台工坊 · Host 路由集成测试：把 index.js 的 apply() 挂到假 ctx 上，起一个真 HTTP 服务逐个打接口。
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply } from '../index.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

async function mount(outRoot) {
  const routes = []
  const ctx = {
    inject(deps, cb) { cb({ webServer: { register(r) { routes.push(r); return () => {} } }, effect(fn) { return fn() } }) },
  }
  apply(ctx, { outRoot })
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname
    const exact = routes.find((r) => r.kind === 'exact' && r.path === pathname)
    const prefix = routes.filter((r) => r.kind === 'prefix' && (pathname === r.path || pathname.startsWith(r.path + '/'))).sort((a, b) => b.path.length - a.path.length)[0]
    const route = exact || prefix
    if (!route) { res.statusCode = 404; res.end('route missing'); return }
    Promise.resolve(route.handler(req, res)).catch((e) => { res.statusCode = 500; res.end(String(e)) })
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const port = server.address().port
  const base = `http://127.0.0.1:${port}`
  return { routes, server, base, close: () => new Promise((r) => server.close(r)) }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-host-'))
const outRoot = path.join(tmp, 'out')
const m = await mount(outRoot)
const api = m.base + '/workbench-foundry/api'

async function j(res) { return { status: res.status, body: await res.json() } }

test('注册了 4 个 exact API + 1 个 prefix view', () => {
  assert.equal(m.routes.filter((r) => r.kind === 'exact').length, 4)
  assert.deepEqual(m.routes.filter((r) => r.kind === 'exact').map((r) => r.path).sort(), ['bootstrap', 'draft', 'generate', 'workbenches'].map((x) => '/workbench-foundry/api/' + x))
  assert.equal(m.routes.filter((r) => r.kind === 'prefix').length, 1)
})

test('GET bootstrap：目录齐全、空目录时 workbenches 为空、hasDraft=false', async () => {
  const { status, body } = await j(await fetch(api + '/bootstrap'))
  assert.equal(status, 200)
  assert.equal(body.ok, true)
  assert.equal(body.version, '0.2.0')
  assert.equal(body.outRoot, outRoot.replaceAll('\\', '/'))
  assert.equal(body.modules.length, 8)
  assert.equal(body.themes.length, 4)
  assert.equal(body.templates.length, 4)
  assert.deepEqual(body.workbenches, [])
  assert.equal(body.hasDraft, false)
  assert.equal(body.defaultBlueprint.name, '我的工作台')
  for (const t of body.templates) assert.ok(body.templateBlueprints[t.id], '缺模板蓝图: ' + t.id)
})

test('POST draft → 落盘 .foundry-draft.json → bootstrap 自动带出上次草稿', async () => {
  const blueprint = { ...(await j(await fetch(api + '/bootstrap'))).body.defaultBlueprint, name: '草稿台', theme: 'night', modules: ['table', 'ai'], ai: { enabled: true, model: 'draft-model' } }
  const send = await j(await fetch(api + '/draft', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ blueprint }) }))
  assert.equal(send.status, 200)
  assert.equal(send.body.ok, true)
  assert.equal(send.body.blueprint.name, '草稿台')
  assert.equal(send.body.blueprint.theme, 'night')
  assert.ok(send.body.blueprint.modules.includes('settings'), 'AI 启用必须补齐 settings')
  assert.ok(fs.existsSync(path.join(outRoot, '.foundry-draft.json')))
  const boot = (await j(await fetch(api + '/bootstrap'))).body
  assert.equal(boot.hasDraft, true)
  assert.equal(boot.defaultBlueprint.name, '草稿台')
  assert.equal(boot.defaultBlueprint.ai.model, 'draft-model')
})

test('POST generate：真写出文件 → GET view 能取到 html/css/js/json → 列表出现该工作台', async () => {
  const blueprint = { name: '集成测试台', subtitle: 'host 路由测试', theme: 'paper', modules: ['overview', 'table', 'report', 'settings', 'ai'], ai: { enabled: true, dock: 'page', model: 'host-model', baseUrl: 'https://mock.example' } }
  const gen = await j(await fetch(api + '/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ blueprint }) }))
  assert.equal(gen.status, 200)
  assert.equal(gen.body.ok, true)
  assert.match(gen.body.slug, /^blank-[0-9a-f]{6}$/)
  assert.equal(gen.body.title, '集成测试台')
  assert.equal(gen.body.workbenches.length, 1)
  for (const f of ['index.html', 'style.css', 'app.js', 'workbench.json', 'data/sample.json', 'README.md']) {
    const res = await fetch(m.base + `/workbench-foundry/view/${gen.body.slug}/${f}`)
    assert.equal(res.status, 200, f + ' 取不到')
    assert.ok(res.headers.get('content-type'), f + ' 没 content-type')
    assert.equal(res.headers.get('cache-control'), 'no-store')
    const txt = await res.text()
    assert.ok(txt.length > 50)
  }
  const html = await (await fetch(m.base + `/workbench-foundry/view/${gen.body.slug}/index.html`)).text()
  assert.ok(html.includes('<title>集成测试台</title>'))
  const css = await (await fetch(m.base + `/workbench-foundry/view/${gen.body.slug}/style.css`)).text()
  assert.ok(css.includes('--wb-bg:'))
  const list = (await j(await fetch(api + '/workbenches'))).body
  assert.equal(list.workbenches.length, 1)
  assert.equal(list.workbenches[0].name, '集成测试台')
  // 重新生成同名：覆盖同目录，不产生第二份
  const gen2 = await j(await fetch(api + '/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ blueprint: { ...blueprint, theme: 'night' } }) }))
  assert.equal(gen2.body.slug, gen.body.slug)
  assert.equal(gen2.body.workbenches.length, 1)
  const css2 = await (await fetch(m.base + `/workbench-foundry/view/${gen.body.slug}/style.css`)).text()
  assert.ok(css2.includes('--wb-bg: #12141a') || css2.includes('--wb-bg: '), '主题没跟着变？')
  assert.notEqual(css2, css)
})

test('静态视图安全：未知文件、缺 slug、目录穿越、编码穿越、反斜杠全部拒绝', async () => {
  const boot = (await j(await fetch(api + '/bootstrap'))).body
  const slug = boot.workbenches[0].slug
  const bad = [
    `/workbench-foundry/view/${slug}/package.json`,
    `/workbench-foundry/view/${slug}/README.md.bak`,
    `/workbench-foundry/view/${slug}/`,
    `/workbench-foundry/view/`,
    `/workbench-foundry/view/${slug}/..%2f..%2f..%2fpackage.json`,
    `/workbench-foundry/view/${slug}/%2e%2e/%2e%2e/package.json`,
    `/workbench-foundry/view/${slug}/data/..%5c..%5cpackage.json`,
    `/workbench-foundry/view/BAD_SLUG!/index.html`,
    `/workbench-foundry/view/${slug}/index.html%00.css`,
  ]
  for (const u of bad) {
    const res = await fetch(m.base + u)
    assert.ok([403, 404].includes(res.status), `${u} 应该是 403/404，实际 ${res.status}`)
    const t = await res.text()
    assert.ok(!t.includes('"name"') && !t.includes('"dependencies"') && !t.includes('sk-'), '疑似泄露内容: ' + u)
  }
})

test('错误处理：GET generate/draft 405；非法 JSON 400；缺蓝图仍能回落默认（不 500）；未知路由 404', async () => {
  assert.equal((await fetch(api + '/generate')).status, 405)
  assert.equal((await fetch(api + '/draft')).status, 405)
  const badJson = await fetch(api + '/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{broken' })
  assert.equal(badJson.status, 400)
  assert.equal((await badJson.json()).ok, false)
  const empty = await j(await fetch(api + '/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }))
  assert.equal(empty.status, 200)
  assert.equal(empty.body.title, '我的工作台')
  assert.equal((await fetch(api + '/nope')).status, 404)
})

test('超大请求体被拒（413）', async () => {
  const big = JSON.stringify({ blueprint: { name: 'x', subtitle: 'y'.repeat(1024 * 1024 + 64) } })
  const res = await fetch(api + '/draft', { method: 'POST', headers: { 'content-type': 'application/json' }, body: big }).catch((e) => ({ status: 0 }))
  assert.ok([413, 0].includes(res.status), '实际 status=' + res.status)
})

test.after(async () => {
  await m.close()
  try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
})

// 工作台工坊（dsh-workbench-foundry）· Host 侧：提供右侧栏面板所需的 API 与生成物静态访问。
// 只写 outRoot 下的文件；不碰 profile、不碰其它插件；生成的骨架工作台是纯静态文件。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { MODULES, THEME_LIST, TEMPLATES, VERSION, defaultBlueprint, normalizeBlueprint } from './lib/catalog.mjs'
import { buildWorkbench, listWorkbenches } from './lib/build.js'

export const name = 'dsh-workbench-foundry'
export const inject = ['webServer']

const API = '/workbench-foundry/api'
const VIEW = '/workbench-foundry/view'
const MAX_BODY = 1024 * 1024
// 默认写到 DSH 家目录下；可用 DSH_HOME 或 cordis.patch.yml 的 config.outRoot 覆盖。
const DEFAULT_OUT_ROOT = path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'workbench-foundry', 'workbenches')
const ALLOWED_FILES = {
  'index.html': 'text/html; charset=utf-8',
  'style.css': 'text/css; charset=utf-8',
  'app.js': 'text/javascript; charset=utf-8',
  'workbench.json': 'application/json; charset=utf-8',
  'data/sample.json': 'application/json; charset=utf-8',
  'README.md': 'text/markdown; charset=utf-8',
}

function json(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

function errText(e) { return e && e.message ? e.message : String(e) }

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > MAX_BODY) { reject(Object.assign(new Error('请求体过大'), { status: 413 })); req.destroy(); return }
      chunks.push(c)
    })
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}) }
      catch { reject(Object.assign(new Error('请求体不是合法 JSON'), { status: 400 })) }
    })
    req.on('error', (e) => reject(Object.assign(new Error('读取请求失败：' + errText(e)), { status: 400 })))
  })
}

function draftPath(outRoot) { return path.join(outRoot, '.foundry-draft.json') }

function readDraft(outRoot) {
  try {
    const raw = JSON.parse(fs.readFileSync(draftPath(outRoot), 'utf8'))
    return normalizeBlueprint(raw)
  } catch { return null }
}

function writeDraft(outRoot, bp) {
  fs.mkdirSync(outRoot, { recursive: true })
  fs.writeFileSync(draftPath(outRoot), JSON.stringify(normalizeBlueprint(bp), null, 2), 'utf8')
}

function resolveOutRoot(config) {
  const c = config && typeof config.outRoot === 'string' && config.outRoot.trim() ? config.outRoot.trim() : DEFAULT_OUT_ROOT
  return c.replaceAll('\\', '/').replace(/\/+$/, '')
}

/** 把 /workbench-foundry/view/... 的请求名归一成生成物内的相对路径（防目录穿越）。 */
export function safeAssetPath(reqUrl) {
  let u = String(reqUrl || '').split('?')[0]
  if (u === VIEW || u.startsWith(VIEW + '/')) u = u.slice(VIEW.length)
  const segs = u.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s) } catch { return s } })
  if (!segs.length) return null
  for (const s of segs) if (s === '..' || s === '.' || s.includes('\\') || s.includes('\0')) return null
  return segs
}

export function apply(ctx, config = {}) {
  const outRoot = resolveOutRoot(config)
  ctx.inject(['webServer'], (webCtx) => {
    const server = webCtx.webServer
    if (!server || typeof server.register !== 'function') return
    const reg = (kind, p, handler, label) => webCtx.effect(() => server.register({ kind, path: p, handler }), label)

    // ---- 面板初始化
    reg('exact', `${API}/bootstrap`, async (_req, res) => {
      try {
        const draft = readDraft(outRoot)
        json(res, 200, {
          ok: true, version: VERSION, outRoot,
          modules: MODULES,
          themes: THEME_LIST,
          templates: TEMPLATES.map((t) => ({ id: t.id, name: t.name, desc: t.desc })),
          templateBlueprints: Object.fromEntries(TEMPLATES.map((t) => [t.id, normalizeBlueprint(t.build())])),
          defaultBlueprint: draft || defaultBlueprint(),
          hasDraft: Boolean(draft),
          workbenches: listWorkbenches(outRoot),
        })
      } catch (e) { json(res, 500, { ok: false, error: errText(e) }) }
    }, 'foundry.bootstrap')

    // ---- 保存草稿
    reg('exact', `${API}/draft`, async (req, res) => {
      if (!req || req.method !== 'POST') { json(res, 405, { ok: false, error: '只支持 POST' }); return }
      try {
        const body = await readJsonBody(req)
        const bp = normalizeBlueprint(body && body.blueprint ? body.blueprint : body)
        writeDraft(outRoot, bp)
        json(res, 200, { ok: true, blueprint: bp })
      } catch (e) { json(res, e && e.status ? e.status : 500, { ok: false, error: errText(e) }) }
    }, 'foundry.draft')

    // ---- 生成
    reg('exact', `${API}/generate`, async (req, res) => {
      if (!req || req.method !== 'POST') { json(res, 405, { ok: false, error: '只支持 POST' }); return }
      try {
        const body = await readJsonBody(req)
        const bp = normalizeBlueprint(body && body.blueprint ? body.blueprint : body)
        if (!bp.name) { json(res, 400, { ok: false, error: '工作台名称不能为空' }); return }
        if (!Array.isArray(bp.modules) || !bp.modules.length) { json(res, 400, { ok: false, error: '至少勾选一个功能模块' }); return }
        const result = buildWorkbench(bp, { outRoot })
        writeDraft(outRoot, bp)
        json(res, 200, { ...result, blueprint: bp, workbenches: listWorkbenches(outRoot) })
      } catch (e) { json(res, e && e.status ? e.status : 500, { ok: false, error: errText(e) }) }
    }, 'foundry.generate')

    // ---- 已有工作台列表
    reg('exact', `${API}/workbenches`, async (_req, res) => {
      try { json(res, 200, { ok: true, outRoot, workbenches: listWorkbenches(outRoot) }) }
      catch (e) { json(res, 500, { ok: false, error: errText(e) }) }
    }, 'foundry.workbenches')

    // ---- 生成物静态访问：/workbench-foundry/view/<slug>/<file>
    reg('prefix', VIEW, async (req, res) => {
      try {
        const segs = safeAssetPath(req && req.url)
        if (!segs || segs.length < 2) { res.statusCode = 404; res.end('not found'); return }
        const slug = segs[0]
        const rel = segs.slice(1).join('/')
        const ct = ALLOWED_FILES[rel]
        if (!ct || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) { res.statusCode = 404; res.end('not found'); return }
        const full = path.join(outRoot, slug, rel)
        const rootReal = path.resolve(outRoot)
        if (!path.resolve(full).startsWith(rootReal + path.sep)) { res.statusCode = 403; res.end('forbidden'); return }
        if (!fs.existsSync(full)) { res.statusCode = 404; res.end('not found'); return }
        const bytes = fs.readFileSync(full)
        res.statusCode = 200
        res.setHeader('content-type', ct)
        res.setHeader('cache-control', 'no-store')
        res.end(bytes)
      } catch (_e) { res.statusCode = 500; res.end('error') }
    }, 'foundry.view')
  })
}

// 工作台工坊 · 生成物浏览器端到端：真实 Edge（Playwright 驱动）打开生成出来的静态工作台，验证渲染与交互。
// 运行：node test/e2e.mjs   （playwright 从工作区 node_modules 加载；不需要把 playwright 装进插件）
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { defaultBlueprint, normalizeBlueprint, TEMPLATES } from '../lib/catalog.mjs'
import { buildWorkbench } from '../lib/build.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Playwright 是测试专用可选依赖，不是插件运行依赖。
// ① 本仓库自己装了 playwright：从仓库/当前目录加载；
// ② 或把 WORKBENCH_WS 指向任意装有 node_modules/playwright 的目录（其 package.json 可不存在）。
function loadChromium() {
  const candidates = [process.env.WORKBENCH_WS, process.cwd(), __dirname].filter(Boolean)
  for (const ws of candidates) {
    try {
      const req = createRequire(path.join(path.resolve(ws), 'package.json'))
      const pw = req('playwright')
      if (pw && pw.chromium) return pw.chromium
    } catch (_e) { /* 换下一个候选位置 */ }
  }
  console.error('找不到 playwright。请在仓库里安装 playwright，或设置 WORKBENCH_WS 指向含 node_modules/playwright 的目录后再运行。')
  process.exit(1)
}
const chromium = loadChromium()
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const OUT = path.join(__dirname, '_out')
const SHOT = path.join(__dirname, '_shots')
fs.rmSync(OUT, { recursive: true, force: true })
fs.rmSync(SHOT, { recursive: true, force: true })
fs.mkdirSync(SHOT, { recursive: true })

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail })
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  · ' + detail : ''))
  if (!ok) process.exitCode = 1
}

// --- 准备成品（原 4 个 + AI 工具调用 3 种权限档）
const approvalTpl = TEMPLATES.find((t) => t.id === 'approval').build()
const built = {}
for (const [key, bp] of Object.entries({
  data: { name: 'Data E2E', template: 'data', theme: 'industrial', modules: ['overview', 'table', 'import', 'report', 'settings', 'audit', 'batch'], subtitle: '端到端验证用' },
  ai: { name: 'AI E2E', template: 'ai', theme: 'night', modules: ['overview', 'settings', 'audit', 'ai'], ai: { enabled: true, dock: 'right', permission: 'read', model: 'mock-model', baseUrl: 'https://mock.example', logCalls: true, systemPrompt: 'MOCK_SYS' } },
  aiPage: { name: 'AI Page E2E', template: 'ai', theme: 'paper', modules: ['table', 'settings', 'ai'], ai: { enabled: true, dock: 'page', permission: 'confirm', model: 'mock-model', baseUrl: 'https://mock.example' } },
  blank: { name: 'Blank E2E', theme: 'porcelain' },
  toolsRead: { name: 'Tools Read E2E', template: 'data', theme: 'porcelain', modules: ['overview', 'table', 'settings', 'audit', 'ai'], ai: { enabled: true, dock: 'right', permission: 'read', model: 'read-model', baseUrl: 'https://mock.example', logCalls: true, systemPrompt: 'SYS_READ_TOOLS' } },
  toolsConfirm: { ...approvalTpl, name: 'Tools Confirm E2E', theme: 'paper', modules: ['overview', 'table', 'settings', 'audit', 'ai'], ai: { enabled: true, dock: 'right', permission: 'confirm', model: 'confirm-model', baseUrl: 'https://mock.example', logCalls: true, systemPrompt: 'SYS_CONFIRM_TOOLS' } },
  toolsWrite: { ...approvalTpl, name: 'Tools Write E2E', theme: 'industrial', modules: ['overview', 'table', 'settings', 'audit', 'ai'], ai: { enabled: true, dock: 'right', permission: 'write', model: 'write-model', baseUrl: 'https://mock.example', logCalls: true, systemPrompt: 'SYS_WRITE_TOOLS' } },
  toolsRace: { ...approvalTpl, name: 'Tools Race E2E', theme: 'porcelain', modules: ['overview', 'table', 'settings', 'audit', 'ai'], ai: { enabled: true, dock: 'right', permission: 'write', model: 'write-model', baseUrl: 'https://mock.example', logCalls: true, systemPrompt: 'SYS_WRITE_TOOLS' } },
  rawPerm: { ...approvalTpl, name: 'Raw Permission E2E', theme: 'porcelain', modules: ['overview', 'table', 'settings', 'audit', 'ai'], ai: { enabled: true, dock: 'right', permission: 'confirm', model: 'read-model', baseUrl: 'https://mock.example', logCalls: true, systemPrompt: 'SYS_READ_TOOLS' } },
  disabledAi: { ...approvalTpl, name: 'Disabled AI E2E', theme: 'porcelain', modules: ['overview', 'table', 'settings', 'audit', 'ai'], ai: { enabled: true, dock: 'right', permission: 'write', model: 'write-model', baseUrl: 'https://mock.example', logCalls: true, systemPrompt: 'SYS_WRITE_TOOLS' } },
})) {
  built[key] = buildWorkbench(normalizeBlueprint(bp), { outRoot: OUT })
}
// 两件对抗性 fixture：绕过工坊向导，直接把落盘产物改成「非法权限档」「enabled:false 但还留着 ai 模块」，验证运行期失败关闭。
function tamperBuilt(key, patch) {
  for (const fnm of ['index.html', 'workbench.json']) {
    const p = path.join(OUT, built[key].slug, fnm)
    const before = fs.readFileSync(p, 'utf8')
    const after = patch(before)
    if (after === before) throw new Error('tamper fixture 未命中：' + key + '/' + fnm)
    fs.writeFileSync(p, after, 'utf8')
  }
}
tamperBuilt('rawPerm', (s) => s.replace(/("permission"\s*:\s*)"confirm"/, '$1"root"'))
tamperBuilt('disabledAi', (s) => s.replace(/("enabled"\s*:\s*)true/, '$1false'))
const staleBp = normalizeBlueprint({ ...approvalTpl, name: 'Stale Generation E2E', theme: 'paper', modules: ['overview', 'table', 'settings', 'audit', 'ai'], ai: { enabled: true, dock: 'right', permission: 'write', model: 'write-model', baseUrl: 'https://mock.example', logCalls: true, systemPrompt: 'SYS_WRITE_TOOLS' } })
built.stale = buildWorkbench(staleBp, { outRoot: OUT })
function fileUrl(slug) { return pathToFileURL(path.join(OUT, slug, 'index.html')).href }

const browser = await chromium.launch({ executablePath: EDGE, headless: true })
try {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, locale: 'zh-CN' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })

  // ---------- 1) 数据台：总览/表格/搜索/排序/报表导出/导入预览/日志
  const dataFile = path.join(OUT, built.data.slug, 'data', 'sample.json')
  const sample = JSON.parse(fs.readFileSync(dataFile, 'utf8'))
  await page.goto(fileUrl(built.data.slug))
  await page.waitForSelector('.wb-shell')
  check('数据台：总览渲染（模块数 7）', (await page.locator('.wb-stats .wb-stat').first().innerText()).includes('7'))
  const navs = await page.locator('.wb-nav button').allInnerTexts()
  check('数据台：左侧 7 个导航项', navs.length === 7, navs.join(' / ').replace(/\n/g, ' '))
  await page.screenshot({ path: path.join(SHOT, '01-data-overview.png') })

  await page.click('[data-nav="table"]')
  await page.waitForSelector('#wb-q')
  const total = sample.rows.length
  check('表格：初始行数等于示例数据', (await page.locator('.wb-table tbody tr').count()) === total, `${total} 行`)
  const code0 = sample.columns[0].key
  const firstVal = String(sample.rows[0][code0])
  await page.fill('#wb-q', firstVal)
  await page.waitForTimeout(120)
  const filtered = await page.locator('.wb-table tbody tr').count()
  check('表格：搜索唯一编号后只剩 1 行', filtered === 1, `查 "${firstVal}" → ${filtered} 行`)
  check('表格：搜索反馈文案', (await page.locator('.wb-toolbar .wb-muted').innerText()).includes(`1 / ${total}`))
  await page.fill('#wb-q', '___no_such_value___')
  await page.waitForTimeout(120)
  check('表格：无匹配时显示空态', (await page.locator('.wb-table tbody').innerText()).includes('没有匹配的记录'))
  await page.fill('#wb-q', '')
  await page.waitForTimeout(120)
  await page.click('th[data-sort="' + code0 + '"]')
  await page.waitForTimeout(80)
  const ascFirst = (await page.locator('.wb-table tbody tr td').first().innerText()).trim()
  await page.click('th[data-sort="' + code0 + '"]')
  await page.waitForTimeout(80)
  const descFirst = (await page.locator('.wb-table tbody tr td').first().innerText()).trim()
  check('表格：点表头排序（升/降首行不同）', ascFirst !== descFirst, `${ascFirst} → ${descFirst}`)
  await page.screenshot({ path: path.join(SHOT, '02-data-table.png') })

  await page.click('[data-nav="report"]')
  await page.waitForSelector('#wb-export')
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#wb-export')])
  const dlPath = path.join(SHOT, 'export.csv')
  await download.saveAs(dlPath)
  const csv = fs.readFileSync(dlPath, 'utf8')
  check('报表：导出 CSV 带 BOM 且首行是列标题', csv.charCodeAt(0) === 0xFEFF && csv.includes(sample.columns[0].label), download.suggestedFilename())
  check('报表：导出行数 = 数据行 + 表头', csv.trim().split('\r\n').length === total + 1, String(csv.trim().split('\r\n').length))

  await page.click('[data-nav="import"]')
  await page.waitForSelector('#wb-file', { state: 'attached' })
  const csvIn = path.join(SHOT, '导入样例.csv')
  fs.writeFileSync(csvIn, '\uFEFF编号,品名,备注\r\nA-1,"阀门,截止",第一条\r\nA-2,压力表,"含""引号"""\r\n', 'utf8')
  await page.setInputFiles('#wb-file', csvIn)
  await page.waitForSelector('.wb-card-title:has-text("第 2 步")')
  const impText = await page.locator('.wb-main').innerText()
  check('导入：本地解析出 2 行 × 3 列', impText.includes('共 2 行 × 3 列'), impText.match(/共 \d+ 行 × \d+ 列/)?.[0] || '')
  check('导入：带引号的逗号字段没被拆开', impText.includes('阀门,截止'))
  check('导入：列数不同的提示可见', impText.includes('与示例表列数'))
  check('导入：仍标注明不写回', impText.includes('不写回示例数据'))
  await page.screenshot({ path: path.join(SHOT, '03-data-import.png') })

  await page.click('[data-nav="audit"]')
  await page.waitForTimeout(100)
  const auditText = await page.locator('.wb-main').innerText()
  check('日志：记录了导出与导入预览', auditText.includes('导出 CSV') && auditText.includes('导入预览'))
  await page.screenshot({ path: path.join(SHOT, '04-data-audit.png') })

  await page.click('[data-nav="batch"]')
  await page.waitForTimeout(80)
  check('批处理：明确标为占位而不是假装能用', (await page.locator('.wb-main').innerText()).includes('尚未接入'))

  // ---------- 2) AI 台（右侧常驻）：无 Key 提示 / 设置 Key / 拦截网络后假回复 / 日志记录
  const calls = []
  const callsByModel = { 'mock-model': calls, 'read-model': [], 'confirm-model': [], 'write-model': [] }
  const keyCallsByModel = (m) => callsByModel[m] || (callsByModel[m] = [])
  function tc(id, name, args) { return { id, type: 'function', function: { name, arguments: JSON.stringify(args) } } }
  function reply(message) { return JSON.stringify({ choices: [{ message }] }) }
  function toolReply(toolCalls) { return reply({ role: 'assistant', content: null, tool_calls: toolCalls }) }
  function lastUserText(msgs) { for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].role === 'user') return String(msgs[i].content || ''); return '' }
  function lastAssistantCallsAfterUser(msgs) { for (let i = msgs.length - 1; i >= 0; i--) { const m = msgs[i]; if (m.role === 'user') return null; if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) return m } return null }
  function lastToolResult(msgs) { for (let i = msgs.length - 1; i >= 0; i--) { if (msgs[i].role === 'tool') { try { return JSON.parse(msgs[i].content) } catch { return null } } if (msgs[i].role === 'user') break } return null }
  function lastRoleToolFor(msgs) { for (let i = (msgs || []).length - 1; i >= 0; i--) { if (msgs[i].role === 'tool') { try { return JSON.parse(msgs[i].content) } catch { return null } } } return null }
  // 本地脚本化模型：按对话内容决定返回 tool_calls 还是最终文本，不访问外网。
  function scripted(body) {
    const msgs = body.messages || [], u = lastUserText(msgs), la = lastAssistantCallsAfterUser(msgs)
    if (body.model === 'read-model') {
      if (u.includes('多少条')) {
        if (!la) return toolReply([tc('call_read_q', 'query_table', { limit: 10 }), tc('call_read_info', 'get_workbench_info', {})])
        return reply({ role: 'assistant', content: '表格共 4 行：S-001、S-002、S-003、S-004。' })
      }
      if (u.includes('新增')) {
        if (!la) return toolReply([tc('call_read_bad_add', 'add_table_row', { code: 'S-099', name: '不该写入', kind: '常规', status: '草稿', owner: '张工', updatedAt: '2026-12-27' })])
        return reply({ role: 'assistant', content: '当前只有只读权限，不能新增，表格没有变化。' })
      }
      return reply({ role: 'assistant', content: 'SCRIPT_UNKNOWN_READ' })
    }
    if (body.model === 'confirm-model') {
      if (u.includes('新增一条设备采购申请')) {
        if (!la) return toolReply([tc('call_c_q', 'query_table', { query: 'SP-2026-005' })])
        const names = la.tool_calls.map((c) => c.function.name)
        if (names.includes('query_table')) return toolReply([tc('call_c_add', 'add_table_row', { code: 'SP-2026-005', name: '空压机保养', kind: '采购', status: '审批中', owner: '部门负责人', updatedAt: '2026-12-27 10:00' })])
        const r = lastToolResult(msgs)
        if (r && r.ok) return reply({ role: 'assistant', content: '已新增 SP-2026-005（空压机保养），当前共 ' + r.total + ' 行。' })
        return reply({ role: 'assistant', content: '写入失败：' + (r ? r.error : '未知') })
      }
      if (u.includes('SP-2026-002')) {
        if (!la) return toolReply([tc('call_c_upd', 'update_table_row', { match_column: 'code', match_value: 'SP-2026-002', changes: { owner: '已归档' } })])
        const r = lastToolResult(msgs)
        if (r && !r.ok && String(r.error).includes('取消')) return reply({ role: 'assistant', content: '好的，已取消，没有修改。' })
        return reply({ role: 'assistant', content: '已完成。' })
      }
      if (u.includes('新增两行测试记录')) {
        if (!la) return toolReply([
          tc('call_c_dup_1', 'add_table_row', { code: 'SP-2026-006', name: '测试行甲', kind: '测试', status: '草稿', owner: '张工', updatedAt: '2026-12-27 11:00' }),
          tc('call_c_dup_2', 'add_table_row', { code: 'SP-2026-006', name: '测试行乙', kind: '测试', status: '草稿', owner: '李工', updatedAt: '2026-12-27 11:05' }),
        ])
        const r = lastToolResult(msgs)
        return reply({ role: 'assistant', content: r && r.ok ? '两条都已写入。' : '两条都没有写入，整批已回滚。' })
      }
      if (u.includes('配额测试')) {
        if (!la) return toolReply([tc('call_c_quota', 'add_table_row', { code: 'SP-2026-007', name: '配额测试', kind: '测试', status: '草稿', owner: '张工', updatedAt: '2026-12-27 12:00' })])
        const r = lastToolResult(msgs)
        return reply({ role: 'assistant', content: r && r.ok ? '配额测试已写入' : '写入失败：' + (r ? r.error : '未知') })
      }
      return reply({ role: 'assistant', content: 'SCRIPT_UNKNOWN_CONFIRM' })
    }
    if (body.model === 'write-model') {
      if (u.includes('SP-2026-004')) {
        if (!la) return toolReply([tc('call_w_upd', 'update_table_row', { match_column: 'code', match_value: 'SP-2026-004', changes: { owner: '安全科复审' } })])
        const r = lastToolResult(msgs)
        return reply({ role: 'assistant', content: r && r.ok ? '已改好：SP-2026-004 当前节点改为 安全科复审。' : '修改失败：' + (r ? r.error : '未知') })
      }
      if (u.includes('SP-2026-001')) {
        if (!la) return toolReply([tc('call_w_del', 'delete_table_row', { match_column: 'code', match_value: 'SP-2026-001' })])
        const r = lastToolResult(msgs)
        return reply({ role: 'assistant', content: r && r.ok ? '已删除 SP-2026-001，当前共 ' + r.total + ' 行。' : '删除失败：' + (r ? r.error : '未知') })
      }
      if (u.includes('并发甲写入')) {
        if (!la) return toolReply([tc('call_w_race_a', 'add_table_row', { code: 'RACE-A', name: '并发甲', kind: '测试', status: '草稿', owner: '甲', updatedAt: '2026-12-27 12:10' })])
        const r = lastToolResult(msgs)
        return reply({ role: 'assistant', content: r && r.ok ? '已新增 RACE-A，当前共 ' + r.total + ' 行。' : '写入失败：' + (r ? r.error : '未知') })
      }
      if (u.includes('并发乙写入')) {
        if (!la) return toolReply([tc('call_w_race_b', 'add_table_row', { code: 'RACE-B', name: '并发乙', kind: '测试', status: '草稿', owner: '乙', updatedAt: '2026-12-27 12:11' })])
        const r = lastToolResult(msgs)
        return reply({ role: 'assistant', content: r && r.ok ? '已新增 RACE-B，当前共 ' + r.total + ' 行。' : '写入失败：' + (r ? r.error : '未知') })
      }
      if (u.includes('新生成页写入')) {
        if (!la) return toolReply([tc('call_w_new_gen', 'add_table_row', { code: 'NEW-1', name: '新生成页写入', kind: '测试', status: '草稿', owner: '新', updatedAt: '2026-12-27 12:20' })])
        const r = lastToolResult(msgs)
        return reply({ role: 'assistant', content: r && r.ok ? '已新增 NEW-1，当前共 ' + r.total + ' 行。' : '写入失败：' + (r ? r.error : '未知') })
      }
      if (u.includes('旧生成页写入')) {
        if (!la) return toolReply([tc('call_w_old_gen', 'add_table_row', { code: 'OLD-1', name: '旧生成页写入', kind: '测试', status: '草稿', owner: '旧', updatedAt: '2026-12-27 12:21' })])
        const r = lastToolResult(msgs)
        return reply({ role: 'assistant', content: r && r.ok ? '已新增 OLD-1，当前共 ' + r.total + ' 行。' : '写入失败：' + (r ? r.error : '未知') })
      }
      if (u.includes('缺匹配值测试')) {
        if (!la) return toolReply([tc('call_w_nomatch', 'delete_table_row', { match_column: 'owner' })])
      } else if (u.includes('对象值测试')) {
        if (!la) return toolReply([tc('call_w_badtype', 'add_table_row', { code: 'SP-2026-009', name: { bad: 'object' }, kind: '测试', status: '草稿', owner: ['张工'], updatedAt: '2026-12-27' })])
      } else if (u.includes('空编号测试')) {
        if (!la) return toolReply([
          tc('call_w_empty_1', 'add_table_row', { code: '', name: '空编号甲', kind: '测试', status: '草稿', owner: '张工', updatedAt: '2026-12-27' }),
          tc('call_w_empty_2', 'add_table_row', { code: '', name: '空编号乙', kind: '测试', status: '草稿', owner: '李工', updatedAt: '2026-12-27' }),
        ])
      } else if (u.includes('改重编号测试')) {
        if (!la) return toolReply([tc('call_w_dup_id', 'update_table_row', { match_column: 'code', match_value: 'SP-2026-003', changes: { code: 'SP-2026-002' } })])
      } else {
        return reply({ role: 'assistant', content: 'SCRIPT_UNKNOWN_WRITE' })
      }
      const r = lastRoleToolFor(msgs)
      return reply({ role: 'assistant', content: r && r.ok ? '参数测试意外成功' : '写入失败：' + (r ? r.error : '未知') })
    }
    return reply({ role: 'assistant', content: '这是模拟回复：MOCK-OK' })
  }
  await ctx.route('https://mock.example/chat/completions', async (route) => {
    const body = route.request().postDataJSON()
    const entry = { body, auth: route.request().headers()['authorization'] }
    if (body.model === 'mock-model') calls.push(entry)
    else if (callsByModel[body.model]) callsByModel[body.model].push(entry)
    await route.fulfill({ status: 200, contentType: 'application/json', body: scripted(body) })
  })
  const aiPage = await ctx.newPage()
  aiPage.on('pageerror', (e) => errors.push('ai: ' + String(e)))
  await aiPage.goto(fileUrl(built.ai.slug))
  await aiPage.waitForSelector('.wb-dock')
  check('AI 台：右侧常驻 dock 存在（标题 AI 问答台）', (await aiPage.locator('.wb-dock h3').innerText()).includes('AI 问答台'))
  check('AI 台：导航里没有重复的 AI 页（dock 模式）', (await aiPage.locator('.wb-nav button[data-nav="ai"]').count()) === 0)
  await aiPage.fill('#wb-chat-input', '你好')
  await aiPage.click('#wb-chat-form button[type=submit]')
  await aiPage.waitForTimeout(150)
  check('AI 台：未填 Key 时明确提示去设置页而不是静默失败', (await aiPage.locator('#wb-chat-log').innerText()).includes('还没有填写 API Key'))
  check('AI 台：未填 Key 时不发任何网络请求', calls.length === 0)
  await aiPage.click('[data-nav="settings"]')
  await aiPage.waitForSelector('#wb-ai-key')
  await aiPage.fill('#wb-ai-key', 'sk-e2e-not-a-real-key')
  await aiPage.click('#wb-ai-save')
  await aiPage.waitForSelector('#wb-ai-msg:has-text("已保存")')
  const stored = await aiPage.evaluate(() => localStorage.getItem('wb:' + window.__WB__.slug + ':apikey'))
  check('设置：Key 写入 localStorage（不写进 workbench.json）', stored === 'sk-e2e-not-a-real-key')
  const metaRaw = fs.readFileSync(path.join(OUT, built.ai.slug, 'workbench.json'), 'utf8')
  check('设置：workbench.json 里没有 Key', !metaRaw.includes('sk-e2e'))
  await aiPage.fill('#wb-chat-input', '帮我看看')
  await aiPage.click('#wb-chat-form button[type=submit]')
  await aiPage.waitForSelector('.wb-msg.assistant:has-text("MOCK-OK")', { timeout: 5000 }).catch(() => {})
  const chatLog = await aiPage.locator('#wb-chat-log').innerText()
  check('AI 台：收到模型回复并显示在对话里', chatLog.includes('这是模拟回复：MOCK-OK'), chatLog.slice(-80).replace(/\n/g, ' | '))
  check('AI 台：请求发到配置的 BaseURL + /chat/completions，带 Bearer Key、模型与系统提示词', calls.length === 1 && calls[0].auth === 'Bearer sk-e2e-not-a-real-key' && calls[0].body.model === 'mock-model' && calls[0].body.messages[0].role === 'system' && calls[0].body.messages[0].content === 'MOCK_SYS', 'calls=' + calls.length)
  check('AI 台：请求体里没有把 API Key 塞进消息内容', calls.length === 1 && !JSON.stringify(calls[0].body).includes('sk-e2e'))
  await aiPage.screenshot({ path: path.join(SHOT, '05-ai-dock.png') })
  await aiPage.click('[data-nav="audit"]')
  await aiPage.waitForTimeout(100)
  check('日志：AI 调用成功记入本机日志', (await aiPage.locator('.wb-main').innerText()).includes('AI 调用成功 · mock-model'))

  // ---------- 3) AI 独立页模式 + Key 清除
  const page2 = await ctx.newPage()
  page2.on('pageerror', (e) => errors.push('aiPage: ' + String(e)))
  await page2.goto(fileUrl(built.aiPage.slug))
  await page2.waitForSelector('.wb-shell')
  check('AI 独立页：有 ai 导航项、没有 dock', (await page2.locator('.wb-nav button[data-nav="ai"]').count()) === 1 && (await page2.locator('.wb-dock').count()) === 0)
  await page2.click('[data-nav="ai"]')
  await page2.waitForSelector('#wb-chat-input')
  check('AI 独立页：说明可调用工作台内工具并标出权限档', (await page2.locator('.wb-main').innerText()).includes('可调用工作台内工具') && (await page2.locator('.wb-main').innerText()).includes('可提议操作'))
  await page2.screenshot({ path: path.join(SHOT, '06-ai-page.png') })

  // ---------- 4) 空白起步：只有 3 个导航，且未启用 AI 时设置页给出说明
  const page3 = await ctx.newPage()
  page3.on('pageerror', (e) => errors.push('blank: ' + String(e)))
  await page3.goto(fileUrl(built.blank.slug))
  await page3.waitForSelector('.wb-shell')
  const navB = await page3.locator('.wb-nav button').allInnerTexts()
  check('空白起步：默认 3 个导航（总览/表格/设置）', navB.length === 3, navB.join(' / ').replace(/\n/g, ' '))
  await page3.click('[data-nav="settings"]')
  await page3.waitForTimeout(80)
  check('空白起步：未启用 AI 时设置页给引导文案', (await page3.locator('.wb-main').innerText()).includes('未启用 AI 助手'))
  await page3.screenshot({ path: path.join(SHOT, '07-blank.png') })

  // ---------- 5) P1 · AI 工具调用：只读档 / 写前确认档 / 直接写入档
  async function newCheckedPage(tag) {
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(tag + ': ' + String(e)))
    return p
  }
  async function openWithKey(p, slug) {
    await p.goto(fileUrl(slug))
    await p.waitForSelector('.wb-shell')
    await p.click('[data-nav="settings"]')
    await p.waitForSelector('#wb-ai-key')
    await p.fill('#wb-ai-key', 'sk-e2e-tools-not-a-real-key')
    await p.click('#wb-ai-save')
    await p.waitForSelector('#wb-ai-msg:has-text("已保存")')
    await p.click('[data-nav="table"]')
    await p.waitForSelector('#wb-q')
  }
  async function ask(p, text) {
    await p.fill('#wb-chat-input', text)
    await p.click('#wb-chat-form button[type=submit]')
  }
  async function waitSay(p, text) {
    await p.waitForSelector('.wb-msg.assistant:has-text("' + text + '")', { timeout: 8000 })
  }
  async function rowsOf(p) { return p.locator('.wb-table tbody tr').count() }
  async function localRows(p) {
    return p.evaluate(() => JSON.parse(localStorage.getItem('wb:' + window.__WB__.slug + ':table') || 'null'))
  }
  async function logAndBack(p) {
    await p.click('[data-nav="audit"]')
    await p.waitForTimeout(120)
    const t = await p.locator('.wb-main').innerText()
    await p.click('[data-nav="table"]')
    await p.waitForSelector('#wb-q')
    return t
  }
  function lastRoleTool(msgs) {
    for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].role === 'tool') { try { return JSON.parse(msgs[i].content) } catch { return null } }
    return null
  }

  // 5a) 只读档：真实传 tools、先查询再回答；模型硬调写工具也被本地拦住
  const readPage = await newCheckedPage('toolsRead')
  await openWithKey(readPage, built.toolsRead.slug)
  check('侧栏 AI 台：只读档的权限徽标', (await readPage.locator('.wb-dock-head .wb-chip').innerText()).trim() === '只读问答')
  await ask(readPage, '表格里一共有多少条？分别是什么？')
  await waitSay(readPage, '表格共 4 行')
  let rc = callsByModel['read-model']
  check('只读档：一次返回多个 tool_calls 时逐个执行并把结果回传模型（2 次请求）', rc.length === 2, 'requests=' + rc.length)
  const reqR1 = rc[0].body
  const namesR1 = (reqR1.tools || []).map((t) => t.function.name)
  check('只读档：请求带 tools 定义，只有只读工具（概况 + 查询）', namesR1.length === 2 && namesR1.includes('get_workbench_info') && namesR1.includes('query_table') && !namesR1.some((n) => /add|update|delete/.test(n)), namesR1.join(', '))
  const sysR1 = reqR1.messages.filter((m) => m.role === 'system').map((m) => m.content)
  check('只读档：原工作台系统提示词 + 注入的只读工具指引都在请求里', sysR1[0] === 'SYS_READ_TOOLS' && sysR1.some((s) => s.includes('只读问答') && s.includes('get_workbench_info') && s.includes('绝不要声称已经改动')), 'systems=' + sysR1.length)
  const toolMsgsR = rc[1].body.messages.filter((m) => m.role === 'tool')
  let tq = null, ti = null
  for (const m of toolMsgsR) { try { const o = JSON.parse(m.content); if (m.tool_call_id === 'call_read_q') tq = o; if (m.tool_call_id === 'call_read_info') ti = o } catch { /* 留空会在断言失败 */ } }
  check('只读档：query_table 返回真实表格数据（4 行，首行 S-001）', !!tq && tq.ok === true && tq.total === 4 && tq.matched === 4 && tq.rows.length === 4 && tq.rows[0].code === 'S-001' && tq.rows[0].name === '示例条目一')
  check('只读档：get_workbench_info 返回行数、列、权限档', !!ti && ti.ok === true && ti.rowCount === 4 && ti.permission === 'read' && ti.canWrite === false && ti.writeNeedsConfirm === false && ti.columns.length === 6)
  await ask(readPage, '请帮我新增一条记录 S-099')
  await waitSay(readPage, '只读权限')
  rc = callsByModel['read-model']
  const reqR3 = rc[2].body
  const namesR3 = (reqR3.tools || []).map((t) => t.function.name)
  const badToolRes = lastRoleTool(rc[3].body.messages)
  check('只读档：模型硬要调写工具时客户端本地拒绝，不执行任何写操作', !!badToolRes && badToolRes.ok === false && String(badToolRes.error).includes('只读问答') && String(badToolRes.error).includes('禁止写操作') && rc[2].body.messages[rc[2].body.messages.length - 1].role === 'user')
  check('只读档：回传给模型的错误紧接着被模型用来诚实回答（共 4 次请求）', rc.length === 4 && namesR3.length === 2 && (await readPage.locator('.wb-msg.assistant').last().innerText()).includes('不能新增'))
  check('只读档：表格仍是 4 行，本机没有任何写入', (await rowsOf(readPage)) === 4 && (await localRows(readPage)) === null)
  const logsR = await logAndBack(readPage)
  check('日志：只读档记录 AI 调用但不出现任何写入/提议记录', logsR.includes('AI 调用成功 · read-model') && !logsR.includes('AI 写入') && !logsR.includes('AI 提议') && !logsR.includes('AI 写操作'))
  await readPage.screenshot({ path: path.join(SHOT, '08-tools-read.png') })

  // 5b) 写前确认档：先查再提议 → 待确认锁定 → 确认才写 → 刷新仍在；取消 / 整批回滚
  const confirmPage = await newCheckedPage('toolsConfirm')
  await openWithKey(confirmPage, built.toolsConfirm.slug)
  check('侧栏 AI 台：确认档的权限徽标', (await confirmPage.locator('.wb-dock-head .wb-chip').innerText()).includes('可提议操作（写前确认）'))
  await ask(confirmPage, '帮我新增一条设备采购申请：编号 SP-2026-005，名称空压机保养，当前节点部门负责人')
  await confirmPage.waitForSelector('.wb-msg.proposal')
  let cc = callsByModel['confirm-model']
  let card = confirmPage.locator('.wb-msg.proposal').last()
  let cardText = await card.innerText()
  check('确认档：模型先调只读查询再提议写（2 次请求）', cc.length === 2, 'requests=' + cc.length)
  check('确认档：写前弹出确认卡，写清操作内容与待确认状态', cardText.includes('写操作 · 待确认') && cardText.includes('新增一行') && cardText.includes('SP-2026-005') && cardText.includes('空压机保养') && cardText.includes('还没有修改任何数据') && cardText.includes('确认执行') && cardText.includes('取消'))
  check('确认档：待确认期间输入框与发送键锁定（不能绕过确认继续发指令）', (await confirmPage.locator('#wb-chat-input').isDisabled()) === true && (await confirmPage.locator('#wb-chat-form button[type=submit]').isDisabled()) === true)
  check('确认档：点确认前表格与 localStorage 都没有变化（仍 4 行）', (await rowsOf(confirmPage)) === 4 && !(await confirmPage.locator('.wb-table').innerText()).includes('SP-2026-005') && (await localRows(confirmPage)) === null)
  await confirmPage.screenshot({ path: path.join(SHOT, '09-confirm-proposal.png') })
  await card.locator('[data-proposal-confirm]').click()
  await waitSay(confirmPage, '已新增 SP-2026-005')
  cc = callsByModel['confirm-model']
  const addRes = lastRoleTool(cc[2].body.messages)
  check('确认档：点确认后才执行，并把执行结果作为工具结果回传模型', cc.length === 3 && !!addRes && addRes.ok === true && addRes.action === 'add' && addRes.id === 'SP-2026-005' && addRes.total === 5, JSON.stringify(addRes))
  card = confirmPage.locator('.wb-msg.proposal').last()
  cardText = await card.innerText()
  check('确认档：确认卡状态变成已执行、标明改动存在本机', cardText.includes('写操作 · 已执行') && cardText.includes('已确认并执行') && cardText.includes('✓ 已写入'))
  check('确认档：表格真的多出新行（5 行，内容正确）', (await rowsOf(confirmPage)) === 5 && (await confirmPage.locator('.wb-table').innerText()).includes('SP-2026-005') && (await confirmPage.locator('.wb-table').innerText()).includes('空压机保养'))
  let rowsC = await localRows(confirmPage)
  const wbGenAt = await confirmPage.evaluate(() => window.__WB__.generatedAt)
  check('确认档：写入落在本机浏览器 localStorage，记录里的生成时间戳精确等于本页 generatedAt 且有修订号', !!rowsC && rowsC.at === wbGenAt && typeof rowsC.revision === 'number' && rowsC.revision >= 1 && rowsC.rows.length === 5 && rowsC.rows[4].code === 'SP-2026-005' && rowsC.rows[4].owner === '部门负责人', 'at=' + (rowsC && rowsC.at) + ' rev=' + (rowsC && rowsC.revision))
  const diskC = JSON.parse(fs.readFileSync(path.join(OUT, built.toolsConfirm.slug, 'data', 'sample.json'), 'utf8'))
  check('确认档：磁盘上的生成期示例数据文件没有被运行时改写', diskC.rows.length === 4 && !JSON.stringify(diskC).includes('SP-2026-005'))
  let logsC = await logAndBack(confirmPage)
  check('日志：提议、确认执行、具体写入都记入本机日志', logsC.includes('AI 提议写操作 · 待确认（1 项）') && logsC.includes('AI 写操作已确认执行（1 项）') && logsC.includes('AI 写入：新增一行') && logsC.includes('SP-2026-005'))
  await confirmPage.reload()
  await confirmPage.waitForSelector('.wb-shell')
  await confirmPage.click('[data-nav="table"]')
  await confirmPage.waitForSelector('#wb-q')
  rowsC = await localRows(confirmPage)
  check('确认档：刷新页面后本地写入仍在（5 行，SP-2026-005 在）', (await rowsOf(confirmPage)) === 5 && (await confirmPage.locator('.wb-table').innerText()).includes('SP-2026-005') && !!rowsC && rowsC.rows.length === 5)

  // 取消：提议不落盘，取消后原样不动
  let beforeCancel = callsByModel['confirm-model'].length
  await ask(confirmPage, '把 SP-2026-002 的当前节点改成 已归档')
  await confirmPage.waitForSelector('.wb-msg.proposal')
  cc = callsByModel['confirm-model']
  card = confirmPage.locator('.wb-msg.proposal').last()
  cardText = await card.innerText()
  check('确认档：修改类提议写清字段与改前 → 改后', cardText.includes('写操作 · 待确认') && cardText.includes('修改一行') && cardText.includes('当前节点：归档 → 已归档') && cardText.includes('SP-2026-002'))
  check('确认档：待确认时模型不再被调用、数据不动', cc.length === beforeCancel + 1 && (await rowsOf(confirmPage)) === 5)
  const beforeCancelRows = JSON.stringify(await localRows(confirmPage))
  await confirmPage.screenshot({ path: path.join(SHOT, '10-confirm-update-proposal.png') })
  await card.locator('[data-proposal-cancel]').click()
  await waitSay(confirmPage, '已取消，没有修改')
  cc = callsByModel['confirm-model']
  const cancelRes = lastRoleTool(cc[cc.length - 1].body.messages)
  card = confirmPage.locator('.wb-msg.proposal').last()
  cardText = await card.innerText()
  check('确认档：点取消 → 把「用户已取消，未执行」作为工具结果回传模型', cc.length === beforeCancel + 2 && !!cancelRes && cancelRes.ok === false && String(cancelRes.error).includes('用户已取消'))
  check('确认档：取消卡状态为已取消、数据原样不动', cardText.includes('写操作 · 已取消') && cardText.includes('未做任何修改') && JSON.stringify(await localRows(confirmPage)) === beforeCancelRows && (await rowsOf(confirmPage)) === 5 && (await confirmPage.locator('.wb-table').innerText()).includes('归档'))
  logsC = await logAndBack(confirmPage)
  check('日志：取消记入日志，没有对应的修改写入记录', logsC.includes('AI 写操作已取消（1 项）') && !logsC.includes('AI 写入：修改'))

  // 整批回滚：两条单独校验都通过、执行时第二条与第一条撞标识列
  const beforeRb = callsByModel['confirm-model'].length
  await ask(confirmPage, '帮我新增两行测试记录')
  await confirmPage.waitForSelector('.wb-msg.proposal:has-text("写操作 · 待确认")')
  cc = callsByModel['confirm-model']
  card = confirmPage.locator('.wb-msg.proposal').last()
  cardText = await card.innerText()
  const liCountRb = await card.locator('.wb-propose-list li').count()
  check('确认档：一轮两条写入合并为一张确认卡（2 项）', cc.length === beforeRb + 1 && liCountRb === 2 && cardText.includes('写操作 · 待确认') && cardText.includes('测试行甲') && cardText.includes('测试行乙'), 'delta=' + (cc.length - beforeRb) + ' li=' + liCountRb)
  const beforeRbRows = JSON.stringify(await localRows(confirmPage))
  await card.locator('[data-proposal-confirm]').click()
  await waitSay(confirmPage, '两条都没有写入')
  cc = callsByModel['confirm-model']
  const rbTail = cc[cc.length - 1].body.messages.filter((m) => m.role === 'tool').slice(-2).map((m) => JSON.parse(m.content))
  card = confirmPage.locator('.wb-msg.proposal').last()
  cardText = await card.innerText()
  check('确认档：执行中第二条失败 → 两条 tool 结果都报整批回滚', cc.length === beforeRb + 2 && rbTail.length === 2 && rbTail.every((r) => r.ok === false && String(r.error).includes('整批回滚')) && rbTail[1].error.includes('已存在'))
  check('确认档：回滚卡状态为已回滚，两项都标失败原因', cardText.includes('写操作 · 已回滚') && cardText.includes('执行失败，整批已回滚') && (await card.locator('.wb-propose-err').count()) === 2)
  check('确认档：回滚后表格、localStorage 与确认前完全一致（没有残留 SP-2026-006）', (await rowsOf(confirmPage)) === 5 && JSON.stringify(await localRows(confirmPage)) === beforeRbRows && !(await confirmPage.locator('.wb-table').innerText()).includes('SP-2026-006'))
  logsC = await logAndBack(confirmPage)
  const addRowLogs = logsC.split('\n').filter((l) => l.includes('AI 写入：新增一行'))
  check('日志：整批回滚单独入日志，且没有写入成功/半写入记录', logsC.includes('AI 写操作整批回滚（2 项）') && addRowLogs.length === 1 && addRowLogs[0].includes('SP-2026-005') && !logsC.includes('SP-2026-006') && !logsC.includes('测试行甲') && !logsC.includes('测试行乙'), 'addRowLogs=' + addRowLogs.length)
  await confirmPage.screenshot({ path: path.join(SHOT, '11-confirm-rollback.png') })

  // 5c) 直接写入档：update / delete 直接生效、记日志、刷新仍在；不出现确认卡
  const writePage = await newCheckedPage('toolsWrite')
  await openWithKey(writePage, built.toolsWrite.slug)
  check('侧栏 AI 台：直接写入档的权限徽标', (await writePage.locator('.wb-dock-head .wb-chip').innerText()).trim() === '可直接写入')
  await ask(writePage, '把 SP-2026-004 的当前节点改成 安全科复审')
  await waitSay(writePage, '已改好：SP-2026-004')
  let wc = callsByModel['write-model']
  const reqW1 = wc[0].body
  const namesW1 = (reqW1.tools || []).map((t) => t.function.name)
  const updRes = lastRoleTool(wc[1].body.messages)
  check('写入档：请求带全套 5 个工具定义（2 只读 + 3 写）', namesW1.length === 5 && ['get_workbench_info', 'query_table', 'add_table_row', 'update_table_row', 'delete_table_row'].every((n) => namesW1.includes(n)), namesW1.join(', '))
  check('写入档：模型调 update_table_row → 直接执行并回传 ok/changed/id', wc.length === 2 && !!updRes && updRes.ok === true && updRes.action === 'update' && updRes.changed === true && updRes.id === 'SP-2026-004' && updRes.total === 4, JSON.stringify(updRes))
  check('写入档：不弹确认卡，直接改表并得到最终回复', (await writePage.locator('.wb-msg.proposal').count()) === 0 && (await rowsOf(writePage)) === 4 && (await writePage.locator('.wb-table').innerText()).includes('安全科复审'))
  let rowsW = await localRows(writePage)
  check('写入档：改动落在 localStorage（SP-2026-004 当前节点 = 安全科复审）', !!rowsW && rowsW.rows.length === 4 && rowsW.rows.find((r) => r.code === 'SP-2026-004').owner === '安全科复审')
  const diskW = JSON.parse(fs.readFileSync(path.join(OUT, built.toolsWrite.slug, 'data', 'sample.json'), 'utf8'))
  check('写入档：磁盘生成期 JSON 仍为原值（安全科）', diskW.rows.find((r) => r.code === 'SP-2026-004').owner === '安全科')
  let logsW = await logAndBack(writePage)
  check('日志：直接写入记录「AI 写入：修改」及前后值', logsW.includes('AI 写入：修改') && logsW.includes('安全科 → 安全科复审') && logsW.includes('AI 调用成功 · write-model'))
  await writePage.screenshot({ path: path.join(SHOT, '12-write-direct-update.png') })
  const beforeDel = callsByModel['write-model'].length
  await ask(writePage, '把 SP-2026-001 这一行删掉')
  await waitSay(writePage, '已删除 SP-2026-001')
  wc = callsByModel['write-model']
  const delRes = lastRoleTool(wc[wc.length - 1].body.messages)
  check('写入档：delete_table_row 直接执行并回传删除结果', wc.length === beforeDel + 2 && !!delRes && delRes.ok === true && delRes.action === 'delete' && delRes.removed.id === 'SP-2026-001' && delRes.total === 3, JSON.stringify(delRes))
  check('写入档：删完剩 3 行且 SP-2026-001 消失', (await rowsOf(writePage)) === 3 && !(await writePage.locator('.wb-table').innerText()).includes('SP-2026-001'))
  rowsW = await localRows(writePage)
  check('写入档：删除落到 localStorage（3 行）', !!rowsW && rowsW.rows.length === 3 && !rowsW.rows.some((r) => r.code === 'SP-2026-001'))
  await writePage.reload()
  await writePage.waitForSelector('.wb-shell')
  await writePage.click('[data-nav="table"]')
  await writePage.waitForSelector('#wb-q')
  check('写入档：刷新后改动仍在（3 行，SP-2026-004 为安全科复审）', (await rowsOf(writePage)) === 3 && (await writePage.locator('.wb-table').innerText()).includes('安全科复审'))
  logsW = await logAndBack(writePage)
  check('日志：直接写入的删除也记入日志', logsW.includes('AI 写入：删除') && logsW.includes('SP-2026-001'))

  // ---------- 6) 独立审阅回归：持久化失败、跨标签并发、旧生成页、非法权限档、坏参数
  // 6a) 确认档：localStorage 写入抛配额错误 → 内存与存储都保持原样，工具结果 failure，绝不显示已写入
  const rowsBeforeQuota = JSON.stringify(await localRows(confirmPage))
  const callsBeforeQuota = callsByModel['confirm-model'].length
  await confirmPage.evaluate(() => {
    window.__realSetItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      if (String(k).includes(':table')) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e }
      return window.__realSetItem.call(this, k, v)
    }
  })
  await ask(confirmPage, '配额测试')
  await confirmPage.waitForSelector('.wb-msg.proposal:has-text("配额测试")')
  const quotaCard = confirmPage.locator('.wb-msg.proposal').last()
  await quotaCard.locator('[data-proposal-confirm]').click()
  await confirmPage.waitForFunction(() => { const a = [...document.querySelectorAll('.wb-msg.assistant')]; const t = a[a.length - 1]; return t && t.innerText.includes('保存失败') }, { timeout: 8000 })
  const quotaRes = lastRoleToolFor(callsByModel['confirm-model'].at(-1).body.messages)
  const quotaCardText = await quotaCard.innerText()
  check('配额失败：工具结果 ok:false / saved:false / rolledBack:true，并说明保存失败', !!quotaRes && quotaRes.ok === false && quotaRes.saved === false && quotaRes.rolledBack === true && String(quotaRes.error).includes('保存失败，本批修改未生效'), JSON.stringify(quotaRes))
  check('配额失败：确认卡标为已回滚，不出现「✓ 已写入」', quotaCardText.includes('写操作 · 已回滚') && quotaCardText.includes('整批已回滚') && !quotaCardText.includes('✓ 已写入'))
  check('配额失败：内存表格与 localStorage 都回滚到执行前（仍 5 行，无 SP-2026-007）', (await rowsOf(confirmPage)) === 5 && JSON.stringify(await localRows(confirmPage)) === rowsBeforeQuota && !(await confirmPage.locator('.wb-table').innerText()).includes('SP-2026-007'))
  check('配额失败：模型收到失败结果后回复，期间共 2 次新请求', callsByModel['confirm-model'].length === callsBeforeQuota + 2)
  logsC = await logAndBack(confirmPage)
  check('配额失败：日志记整批回滚，没有把 SP-2026-007 记成写入成功', logsC.includes('AI 写操作整批回滚（1 项）') && !logsC.includes('SP-2026-007'))
  await confirmPage.evaluate(() => { Storage.prototype.setItem = window.__realSetItem })

  // 6b) 直接写入档：坏参数一律本地拒绝，不进入确认卡/执行器
  const rowsBeforeBad = await rowsOf(writePage)
  const callsBeforeBad = callsByModel['write-model'].length
  const badCases = [
    ['缺匹配值测试', 'delete_table_row 缺 match_value 被拒', (r) => r.ok === false && String(r.error).includes('match_value 必填且必须是字符串')],
    ['对象值测试', '对象/数组列值被拒（不会写成 [object Object]）', (r) => r.ok === false && String(r.error).includes('值必须是字符串')],
    ['空编号测试', '两条空主键新增都被拒，不产生重复空编号行', (r) => r.ok === false && String(r.error).includes('标识列「申请单号」不能为空')],
    ['改重编号测试', '把主键改成已存在的编号被拒', (r) => r.ok === false && String(r.error).includes('会与已有行重复')],
  ]
  for (const [word, name, pred] of badCases) {
    const before = callsByModel['write-model'].length
    const nAssist = await writePage.locator('.wb-msg.assistant').count()
    await ask(writePage, word)
    await writePage.waitForFunction((n) => { const a = [...document.querySelectorAll('.wb-msg.assistant')]; return a.length > n && a[a.length - 1].innerText.includes('写入失败：') }, nAssist, { timeout: 8000 })
    const lastAssistant = await writePage.locator('.wb-msg.assistant').last().innerText()
    if (!lastAssistant.includes('写入失败：')) throw new Error(word + ' 未得到预期失败回复：' + lastAssistant)
    const tailReq = callsByModel['write-model'].at(-1).body.messages
    const toolsAfter = tailReq.filter((m) => m.role === 'tool')
    const expectedN = word === '空编号测试' ? 2 : 1
    const lastN = toolsAfter.slice(-expectedN).map((m) => JSON.parse(m.content))
    check('坏参数：' + name, callsByModel['write-model'].length === before + 2 && lastN.length === expectedN && lastN.every(pred), JSON.stringify(lastN))
  }
  check('坏参数：表格行数不变、无确认卡、存储不变', (await rowsOf(writePage)) === rowsBeforeBad && (await writePage.locator('.wb-msg.proposal').count()) === 0 && (await localRows(writePage)).rows.length === rowsBeforeBad)

  // 6c) 运行期权限失败关闭：产物 JSON 被改成未知权限档 root → 按只读处理，只给 2 个只读工具
  const rawPage = await newCheckedPage('rawPerm')
  const readCallsBeforeRaw = callsByModel['read-model'].length
  await openWithKey(rawPage, built.rawPerm.slug)
  check('非法权限档：界面按只读显示', (await rawPage.locator('.wb-dock-head .wb-chip').innerText()).trim() === '只读问答')
  await ask(rawPage, '请帮我新增一条记录 RAW-099')
  await waitSay(rawPage, '当前只有只读权限')
  const rawReq = callsByModel['read-model'][readCallsBeforeRaw].body
  const rawToolNames = (rawReq.tools || []).map((t) => t.function.name)
  const rawRes = lastRoleToolFor(callsByModel['read-model'].at(-1).body.messages)
  check('非法权限档：请求只带 2 个只读工具，写调用在本地被拒，表格 4 行未动', rawToolNames.length === 2 && !rawToolNames.some((n) => /add|update|delete/.test(n)) && !!rawRes && rawRes.ok === false && String(rawRes.error).includes('只读问答') && (await rowsOf(rawPage)) === 4 && (await localRows(rawPage)) === null, rawToolNames.join(',') + ' ' + JSON.stringify(rawRes))

  // 6d) enabled:false 但模板残留 ai 模块 + 浏览器已有旧 Key → 不渲染助手、不发请求
  const disabledPage = await newCheckedPage('disabledAi')
  const writeCallsBeforeDisabled = callsByModel['write-model'].length
  await disabledPage.goto(fileUrl(built.disabledAi.slug))
  await disabledPage.waitForSelector('.wb-shell')
  await disabledPage.evaluate(() => {
    const s = window.__WB__.slug
    localStorage.setItem('wb:' + s + ':apikey', 'sk-e2e-old-key-still-here')
    localStorage.setItem('wb:' + s + ':ai', JSON.stringify({ model: 'write-model', baseUrl: 'https://mock.example' }))
  })
  await disabledPage.reload()
  await disabledPage.waitForSelector('.wb-shell')
  await disabledPage.waitForTimeout(350)
  const disabledNav = await disabledPage.locator('.wb-nav button').allInnerTexts()
  check('enabled:false：即使有旧 Key 也不出现 AI 输入框/助手导航', (await disabledPage.locator('#wb-chat-input').count()) === 0 && (await disabledPage.locator('.wb-dock').count()) === 0 && !disabledNav.some((t) => t.includes('助手')) && callsByModel['write-model'].length === writeCallsBeforeDisabled, 'nav=' + disabledNav.join('/').replace(/\n/g, ' '))
  await disabledPage.click('[data-nav="settings"]')
  await disabledPage.waitForTimeout(100)
  check('enabled:false：设置页只给未启用引导，不调用模型', (await disabledPage.locator('.wb-main').innerText()).includes('未启用 AI 助手') && callsByModel['write-model'].length === writeCallsBeforeDisabled)

  // 6e) 双标签页并发：A、B 同时打开同一代，先后直接写入各一行 → 两条都在，互不覆盖
  const raceA = await newCheckedPage('raceA')
  const raceB = await newCheckedPage('raceB')
  await openWithKey(raceA, built.toolsRace.slug)
  await raceB.goto(fileUrl(built.toolsRace.slug))
  await raceB.waitForSelector('.wb-shell')
  await raceB.click('[data-nav="table"]')
  await raceB.waitForSelector('#wb-q')
  await ask(raceA, '请执行并发甲写入')
  await waitSay(raceA, '已新增 RACE-A')
  await raceB.waitForFunction(() => document.querySelectorAll('.wb-table tbody tr').length === 5, { timeout: 5000 }).catch(() => {})
  check('跨标签同步：A 写入后 B 的表格即时看到 RACE-A（5 行）', (await rowsOf(raceB)) === 5 && (await raceB.locator('.wb-table').innerText()).includes('RACE-A'))
  await ask(raceB, '请执行并发乙写入')
  await waitSay(raceB, '已新增 RACE-B')
  await raceA.waitForFunction(() => document.querySelectorAll('.wb-table tbody tr').length === 6, { timeout: 5000 }).catch(() => {})
  const raceRows = await localRows(raceA)
  check('并发写入：后写者不覆盖先写者，存储里 RACE-A、RACE-B 都在（6 行，revision≥2）', !!raceRows && raceRows.rows.length === 6 && raceRows.rows.some((r) => r.code === 'RACE-A') && raceRows.rows.some((r) => r.code === 'RACE-B') && raceRows.revision >= 2, 'rev=' + (raceRows && raceRows.revision))
  check('跨标签同步：B 写完后 A 的表格也同步到 6 行', (await rowsOf(raceA)) === 6 && (await raceA.locator('.wb-table').innerText()).includes('RACE-B'))

  // 6f) 重新生成后的旧标签页：storage 事件/刷新重读发现新 at → 只读横幅，强制提交也被守卫拦下，不能覆盖新数据
  const staleOld = await newCheckedPage('staleOld')
  const staleNew = await newCheckedPage('staleNew')
  await openWithKey(staleOld, built.stale.slug)
  const oldGenAt = await staleOld.evaluate(() => window.__WB__.generatedAt)
  await new Promise((r) => setTimeout(r, 30))
  built.stale = buildWorkbench(staleBp, { outRoot: OUT })
  await staleNew.goto(fileUrl(built.stale.slug))
  await staleNew.waitForSelector('.wb-shell')
  await staleNew.click('[data-nav="table"]')
  await staleNew.waitForSelector('#wb-q')
  const newGenAt = await staleNew.evaluate(() => window.__WB__.generatedAt)
  check('重新生成：新旧页面 generatedAt 确实不同', newGenAt !== oldGenAt, oldGenAt + ' → ' + newGenAt)
  await ask(staleNew, '新生成页写入')
  await waitSay(staleNew, '已新增 NEW-1')
  await staleOld.waitForSelector('.wb-stale-banner', { timeout: 5000 })
  check('旧生成页：收到新页写入后显示已过期横幅、输入框与发送键禁用', (await staleOld.locator('.wb-stale-banner').innerText()).includes('请刷新页面') && (await staleOld.locator('#wb-chat-input').isDisabled()) === true && (await staleOld.locator('#wb-chat-form button[type=submit]').isDisabled()) === true)
  const callsBeforeForcedOld = callsByModel['write-model'].length
  await staleOld.evaluate(() => {
    const i = document.getElementById('wb-chat-input'); if (i) { i.disabled = false; i.value = '旧生成页写入' }
    const f = document.getElementById('wb-chat-form'); if (f) f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  await staleOld.waitForTimeout(500)
  const staleStored = await localRows(staleNew)
  check('旧生成页：即使强制提交也不发请求、不写入；存储仍是 NEW-1 那一代，没有 OLD-1', callsByModel['write-model'].length === callsBeforeForcedOld && !!staleStored && staleStored.at === newGenAt && staleStored.rows.length === 5 && staleStored.rows.some((r) => r.code === 'NEW-1') && !staleStored.rows.some((r) => r.code === 'OLD-1'), 'rows=' + (staleStored && staleStored.rows.map((r) => r.code).join(',')))

  check('全程无页面脚本错误', errors.length === 0, errors.slice(0, 3).join(' || '))
} finally {
  await browser.close()
}

const pass = results.filter((r) => r.ok).length
console.log(`\n${pass}/${results.length} passed`)
fs.writeFileSync(path.join(__dirname, 'e2e-report.json'), JSON.stringify({ at: new Date().toISOString(), pass, total: results.length, results }, null, 2))

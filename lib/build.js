// 工作台工坊 · 生成器：把蓝图（workbench.json 内容）落成一个可独立打开运行的骨架工作台。
// 纯 Node，无外部依赖；生成物不依赖工坊或 DSH 即可打开（只要浏览器能读本地文件/本地静态服务）。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizeBlueprint, slugFor, themeVars, MODULES, THEMES, VERSION } from './catalog.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const TPL_DIR = path.join(__dirname, 'templates')

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

/**
 * 生成一个工作台。
 * @param {object} rawBlueprint 见 catalog.mjs
 * @param {{outRoot: string}} opts
 * @returns {{ok: true, slug: string, title: string, dir: string, url: string, files: string[], version: string, generatedAt: string}}
 */
export function buildWorkbench(rawBlueprint, opts = {}) {
  const outRoot = opts.outRoot
  if (!outRoot || typeof outRoot !== 'string') throw new Error('缺少生成目录 outRoot')
  const bp = normalizeBlueprint(rawBlueprint)
  if (!bp.name) throw new Error('工作台名称不能为空')
  if (!bp.modules.length) throw new Error('至少勾选一个功能模块')
  const slug = slugFor(bp)
  const theme = THEMES[bp.theme] || THEMES.porcelain
  const dir = path.join(outRoot, slug)
  const now = new Date().toISOString()
  const meta = { ...bp, slug, generatedAt: now, version: VERSION }

  fs.mkdirSync(outRoot, { recursive: true })
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true })

  // 1) 蓝图快照（工坊下次读取草稿/重新生成时可据此恢复选项）
  fs.writeFileSync(path.join(dir, 'workbench.json'), JSON.stringify(meta, null, 2), 'utf8')
  // 2) 示例数据
  fs.writeFileSync(path.join(dir, 'data', 'sample.json'), JSON.stringify(meta.table, null, 2), 'utf8')
  // 3) index.html：把蓝图以 JSON 注入，页面不依赖任何网络请求即可渲染
  const htmlTpl = fs.readFileSync(path.join(TPL_DIR, 'index.html'), 'utf8')
  const boot = JSON.stringify(meta)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  const html = htmlTpl.replaceAll('{{TITLE}}', escapeHtml(bp.name)).replaceAll('{{BOOT}}', boot)
  fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8')
  // 4) style.css：注入主题变量
  const cssTpl = fs.readFileSync(path.join(TPL_DIR, 'style.css'), 'utf8')
  const vars = Object.entries(themeVars(theme))
    .map(([k, v]) => `  --wb-${k}: ${v};`)
    .join('\n')
  const css = cssTpl.replace('/*__WB_VARS__*/', `:root {\n${vars}\n}`)
  fs.writeFileSync(path.join(dir, 'style.css'), css, 'utf8')
  // 5) app.js：通用骨架运行时
  fs.copyFileSync(path.join(TPL_DIR, 'app.js'), path.join(dir, 'app.js'))
  // 6) README
  fs.writeFileSync(path.join(dir, 'README.md'), readme(meta, theme), 'utf8')

  const files = ['index.html', 'style.css', 'app.js', 'workbench.json', 'data/sample.json', 'README.md']
  return {
    ok: true,
    slug,
    title: bp.name,
    dir: dir.replaceAll('\\', '/'),
    url: `/workbench-foundry/view/${slug}/index.html`,
    files,
    version: VERSION,
    generatedAt: now,
  }
}

/** 列出 outRoot 下已有的工作台（读 workbench.json）。 */
export function listWorkbenches(outRoot) {
  const out = []
  if (!outRoot || !fs.existsSync(outRoot)) return out
  for (const ent of fs.readdirSync(outRoot, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue
    const p = path.join(outRoot, ent.name, 'workbench.json')
    if (!fs.existsSync(p)) continue
    try {
      const m = JSON.parse(fs.readFileSync(p, 'utf8'))
      out.push({ slug: m.slug || ent.name, name: m.name || ent.name, theme: m.theme || 'porcelain', generatedAt: m.generatedAt || '', version: m.version || '' })
    } catch { /* 坏蓝图的目录直接跳过，不阻断列表 */ }
  }
  out.sort((a, b) => String(b.generatedAt).localeCompare(String(a.generatedAt)))
  return out
}

function readme(bp, theme) {
  const lines = []
  lines.push(`# ${bp.name}`, '')
  if (bp.subtitle) lines.push(`> ${bp.subtitle}`, '')
  lines.push(`由「工作台工坊」dsh-workbench-foundry 生成（${bp.version}，${bp.generatedAt}）。这是通用工作台骨架，AI 问答台可调用表格工具；导入写回、批处理与打包 exe 尚未接入。`, '')
  lines.push('## 怎么打开', '')
  lines.push('- 在有工坊的 DSH 里：右侧栏「工作台工坊」生成后点「打开」。')
  lines.push('- 脱离工坊：双击 `index.html`（纯静态，无外部依赖、无构建步骤）。')
  lines.push('')
  lines.push('## 已启用的模块', '')
  for (const id of bp.modules) {
    const m = MODULES.find((x) => x.id === id)
    lines.push(`- **${m ? m.label : id}**：${MODULE_DESC[id] || ''}`)
  }
  lines.push('')
  lines.push('## 文件', '')
  lines.push('- `workbench.json`：本次生成的完整蓝图（选项、模块、主题、AI 配置）。改选项请回工坊面板改，或改这份 JSON 后在工作台工坊重新生成。')
  lines.push('- `data/sample.json`：初始示例表格数据（来自蓝图的 table）。运行时 AI 写入的改动只保存在本机浏览器 localStorage（键 `wb:<标识>:table`），不会回写这个文件；重新生成会换回新蓝图的数据。')
  lines.push('- `style.css` 顶部 `:root`：本工作台的主题变量（配色预设「' + theme.name + '」写入）。')
  lines.push('- `app.js`：骨架运行时（原生 JS）。')
  lines.push('')
  lines.push('## AI 问答台怎么用', '')
  lines.push('- 到「设置」页填 API Key、模型与 Base URL 并保存（只存本机浏览器 localStorage，不写进 workbench.json）。')
  lines.push('- 模型服务需支持 OpenAI 兼容的 `tools` / function calling；浏览器直连，能否成功取决于服务是否允许跨域与账户额度。')
  lines.push('- 权限档写在这份工作台的蓝图里：**只读问答**只能调用 `get_workbench_info` / `query_table`；**可提议操作（写前确认）**调用 `add_table_row` / `update_table_row` / `delete_table_row` 时先弹确认卡，点「确认执行」才写入、点「取消」原样不动；**可直接写入**直接执行并记日志。同一次提议的多个写操作整批成功或整批回滚。')
  lines.push('')
  lines.push('## 本版边界', '')
  lines.push('- 页面里的业务内容是骨架：表格/总览/日志/导出是真实可用的；导入页只解析预览不写回；批处理只占位。')
  lines.push('- AI 助手只调用上列工作台工具，不调用 DSH 工具、MCP 工具、终端或文件系统；表格运行数据只存在当前浏览器，换浏览器或清 localhost 存储后回到蓝图示例数据。')
  lines.push('- 导入写回、Excel/PDF 导出模板、批处理队列、打包成 exe/zip 尚未接入。')
  lines.push('')
  return lines.join('\n')
}

// 值只写说明；标题由上面 MODULES 的 label 统一加，避免 README 出现「总览看板：总览看板：」。
const MODULE_DESC = {
  table: '搜索、点表头排序、隔行底色',
  overview: '模块数、示例数据条数、下一步提示',
  import: '选 CSV 文件 → 本地解析表头与行数 → 预览前 8 行（不写回）',
  report: '把当前表格（含运行时写入的改动）导出为 CSV',
  settings: '基本信息 + AI 助手 Key / 模型 / Base URL 配置',
  audit: '本机浏览器 localStorage 记录操作与 AI 调用（最多 200 条）',
  batch: '占位（批处理队列尚未接入）',
  ai: '右侧常驻或独立页；Key 在设置页填；通过 OpenAI 兼容 tools 调用表格查询/写入，按权限档执行或写前确认',
}

// 工作台工坊 · 目录（模块 / 配色预设 / 起步模板）与蓝图规范化。
// 纯数据 + 纯函数，不碰文件系统，方便单测与客户端复刻同一套口径。

export const VERSION = '0.2.0'

/** 功能区目录（顺序即导航顺序） */
export const MODULES = [
  { id: 'overview', label: '总览看板', desc: '统计卡 + 下一步清单，工作台的门面', icon: '◈' },
  { id: 'table', label: '表格列表', desc: '通用数据表：搜索、排序、查看', icon: '▦' },
  { id: 'import', label: '导入向导', desc: 'CSV 上传与解析预览（不写回）', icon: '⇪' },
  { id: 'report', label: '报表导出', desc: '把当前表格导出为 CSV', icon: '⇩' },
  { id: 'settings', label: '设置页', desc: '工作台参数与 API Key 录入', icon: '⚙' },
  { id: 'audit', label: '审计日志', desc: '记录关键操作的流水', icon: '≡' },
  { id: 'batch', label: '批处理', desc: '批量任务占位面板（P1 接线）', icon: '▤' },
  { id: 'ai', label: 'AI 助手', desc: '需要 API Key；可调用表格工具，按权限档写入或写前确认', icon: '✦' },
]
export const MODULE_IDS = MODULES.map((m) => m.id)

/**
 * 配色预设：给「生成出来的工作台」用，不是给工坊面板自己用。
 * 每组是一份设计 token：底 / 面板 / 标题带 / 主色 / 强调色 / 正文 / 次要字 / 线 / 隔行 / 警示 / 字体 / 圆角 / 密度。
 */
export const THEMES = {
  porcelain: {
    id: 'porcelain', name: '瓷青', desc: '绿松石 · 默认主题',
    swatch: ['#0E3F3E', '#0B5B59', '#E6F2F0', '#E8843C'],
    bg: '#F2F7F6', panel: '#FFFFFF', band: '#0E3F3E', bandText: '#FFFFFF', primary: '#0B5B59', primaryText: '#FFFFFF',
    primarySoft: '#E3F1EF', accent: '#E8843C', text: '#1F2D2D', muted: '#5B7370', border: '#D2E1DE', rowAlt: '#F3F9F8',
    warnBg: '#FFF1DC', warnText: '#9A5B00', inputBg: '#FFFFFF', navActive: '#E3F1EF',
    font: '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif', radius: '8px', density: '20px',
  },
  night: {
    id: 'night', name: '墨夜', desc: '深色 · 数据与代码的夜里工作',
    swatch: ['#0B0E14', '#4CC2C9', '#1A2029', '#F0A35E'],
    bg: '#12161D', panel: '#1A2029', band: '#0B0E14', bandText: '#F3F6FA', primary: '#4CC2C9', primaryText: '#06232A',
    primarySoft: '#16323A', accent: '#F0A35E', text: '#E6EDF3', muted: '#9AA7B4', border: '#2A3441', rowAlt: '#171D26',
    warnBg: '#3A2B12', warnText: '#F3C77B', inputBg: '#12161D', navActive: '#16323A',
    font: '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif', radius: '10px', density: '20px',
  },
  paper: {
    id: 'paper', name: '素纸', desc: '米白纸面 · 血红落点',
    swatch: ['#1E1A17', '#B01E1E', '#F7F3EA', '#8A6A3A'],
    bg: '#F7F3EA', panel: '#FFFDF8', band: '#1E1A17', bandText: '#FFF8EC', primary: '#B01E1E', primaryText: '#FFFFFF',
    primarySoft: '#F7E4E0', accent: '#B01E1E', text: '#221E1A', muted: '#6E6259', border: '#E2D8C8', rowAlt: '#F6F1E7',
    warnBg: '#FBEFD5', warnText: '#8A5A00', inputBg: '#FFFFFF', navActive: '#F7E4E0',
    font: '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif', radius: '4px', density: '20px',
  },
  industrial: {
    id: 'industrial', name: '工业蓝', desc: '蓝白 · 传统工控报表',
    swatch: ['#14345C', '#1F5FD0', '#E3ECFA', '#F08A24'],
    bg: '#F2F6FB', panel: '#FFFFFF', band: '#14345C', bandText: '#FFFFFF', primary: '#1F5FD0', primaryText: '#FFFFFF',
    primarySoft: '#E3ECFA', accent: '#F08A24', text: '#17243A', muted: '#5B6B82', border: '#D2DDEC', rowAlt: '#F5F8FC',
    warnBg: '#FFF3DE', warnText: '#8A5A00', inputBg: '#FFFFFF', navActive: '#E3ECFA',
    font: '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif', radius: '4px', density: '20px',
  },
}
export const THEME_IDS = Object.keys(THEMES)
export const THEME_LIST = THEME_IDS.map((id) => THEMES[id])
/** 主题 token → CSS 变量表（键名即 --wb-<key>）。生成器写进 style.css 顶部 :root。 */
export function themeVars(t) {
  return {
    'bg': t.bg, 'panel': t.panel, 'band': t.band, 'band-text': t.bandText, 'primary': t.primary, 'primary-text': t.primaryText,
    'primary-soft': t.primarySoft, 'accent': t.accent, 'text': t.text, 'muted': t.muted, 'border': t.border, 'row-alt': t.rowAlt,
    'warn-bg': t.warnBg, 'warn-text': t.warnText, 'input-bg': t.inputBg, 'nav-active': t.navActive,
    'radius': t.radius, 'font': t.font,
  }
}

export function emptyAi() {
  return { enabled: false, provider: 'deepseek', model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com', permission: 'confirm', dock: 'right', logCalls: true, systemPrompt: '' }
}

const BASE_COLS = [
  { key: 'code', label: '编号' }, { key: 'name', label: '名称' }, { key: 'kind', label: '类别' },
  { key: 'status', label: '状态' }, { key: 'owner', label: '负责人' }, { key: 'updatedAt', label: '更新时间' },
]
function sample(rows) { return rows.map((r, i) => Object.fromEntries(BASE_COLS.map((c, j) => [c.key, String(r[j] ?? '')]))) }
function rowOf(...vals) { return sample([vals])[0] }

export const TEMPLATES = [
  {
    id: 'blank', name: '空白起步', desc: '最小骨架：总览 + 表格 + 设置',
    build() {
      return {
        template: 'blank', name: '我的工作台', subtitle: '一句话说明这个台子是干什么的', theme: 'porcelain',
        modules: ['overview', 'table', 'settings'], ai: emptyAi(),
        table: { name: '示例数据', columns: BASE_COLS, rows: sample([
          ['S-001', '示例条目一', '常规', '进行中', '张工', '2026-12-26'], ['S-002', '示例条目二', '常规', '已完成', '李工', '2026-12-25'],
          ['S-003', '示例条目三', '重点', '待处理', '王工', '2026-12-24'], ['S-004', '示例条目四', '常规', '进行中', '赵工', '2026-12-23'],
        ]) },
      }
    },
  },
  {
    id: 'approval', name: '审批台账', desc: '台账表 + 导入 + 导出 + 日志',
    build() {
      const cols = [{ key: 'code', label: '申请单号' }, { key: 'name', label: '事项' }, { key: 'kind', label: '类型' }, { key: 'status', label: '状态' }, { key: 'owner', label: '当前节点' }, { key: 'updatedAt', label: '更新时间' }]
      const rows = [
        ['SP-2026-001', '设备采购申请', '采购', '审批中', '部门负责人', '2026-12-26 09:12'], ['SP-2026-002', '停车位续期', '行政', '已通过', '归档', '2026-12-25 16:40'],
        ['SP-2026-003', '差旅报销', '财务', '已退回', '申请人补票', '2026-12-24 11:05'], ['SP-2026-004', '临时用电申请', '安全', '待受理', '安全科', '2026-12-23 14:22'],
      ].map((r) => Object.fromEntries(cols.map((c, j) => [c.key, r[j]])))
      return {
        template: 'approval', name: '审批台账工作台', subtitle: '来件登记 · 节点跟踪 · 台账导出', theme: 'paper',
        modules: ['overview', 'table', 'import', 'report', 'settings', 'audit'], ai: emptyAi(),
        table: { name: '审批台账', columns: cols, rows },
      }
    },
  },
  {
    id: 'data', name: '数据表工作台', desc: '数据表 + 导入 + 导出',
    build() {
      const cols = [{ key: 'code', label: '位号' }, { key: 'name', label: '名称' }, { key: 'kind', label: '类别' }, { key: 'status', label: '状态' }, { key: 'owner', label: '负责人' }, { key: 'updatedAt', label: '更新时间' }]
      const rows = [
        ['PT-101', '入口压力', '仪表', '已校审', '张工', '2026-12-26'], ['TT-102', '塔顶温度', '仪表', '待校审', '李工', '2026-12-25'],
        ['FT-103', '进料流量', '仪表', '已校审', '王工', '2026-12-24'], ['LT-104', '液位', '仪表', '草稿', '赵工', '2026-12-23'], ['AT-105', '成分分析', '分析仪', '待校审', '张工', '2026-12-22'],
      ].map((r) => Object.fromEntries(cols.map((c, j) => [c.key, r[j]])))
      return {
        template: 'data', name: '数据表工作台', subtitle: '位号数据 · 筛选 · 导出', theme: 'industrial',
        modules: ['overview', 'table', 'import', 'report', 'settings'], ai: emptyAi(),
        table: { name: '数据台账', columns: cols, rows },
      }
    },
  },
  {
    id: 'ai', name: 'AI 问答台', desc: '带一个需要 API Key 的 AI 助手',
    build() {
      return {
        template: 'ai', name: 'AI 助手工作台', subtitle: '知识问答 · 仅本机保存 API Key', theme: 'night',
        modules: ['overview', 'table', 'settings', 'audit', 'ai'],
        ai: { enabled: true, provider: 'deepseek', model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com', permission: 'confirm', dock: 'right', logCalls: true, systemPrompt: '你是这个工作台里的工程助手，回答要简短、可执行。' },
        table: { name: '示例数据', columns: BASE_COLS, rows: sample([
          ['Q-001', '使用说明', '文档', '已发布', '管理员', '2026-12-26'], ['Q-002', '接口清单', '文档', '草稿', '管理员', '2026-12-25'],
        ]) },
      }
    },
  },
]
export const TEMPLATE_IDS = TEMPLATES.map((t) => t.id)
export function templateBlueprint(id) {
  const t = TEMPLATES.find((x) => x.id === id) || TEMPLATES[0]
  return normalizeBlueprint(t.build())
}

export function defaultBlueprint() { return templateBlueprint('blank') }

function str(v, max, dflt = '') {
  const s = typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim()
  return (s || dflt).slice(0, max)
}
function bool(v, dflt) { return typeof v === 'boolean' ? v : dflt }

export function normalizeBlueprint(input) {
  const src = input && typeof input === 'object' ? input : {}
  const base = TEMPLATES[0].build()
  const aiSrc = src.ai && typeof src.ai === 'object' ? src.ai : {}
  const ai = {
    enabled: bool(aiSrc.enabled, false),
    provider: aiSrc.provider === 'openai-compatible' ? 'openai-compatible' : 'deepseek',
    model: str(aiSrc.model, 60, 'deepseek-chat'),
    baseUrl: str(aiSrc.baseUrl, 200, 'https://api.deepseek.com'),
    permission: ['read', 'confirm', 'write'].includes(aiSrc.permission) ? aiSrc.permission : 'confirm',
    dock: aiSrc.dock === 'page' ? 'page' : 'right',
    logCalls: bool(aiSrc.logCalls, true),
    systemPrompt: str(aiSrc.systemPrompt, 600, ''),
  }
  // modules：按目录顺序去重；ai 勾上时强制带上设置页（Key 要地方填）
  let mods = Array.isArray(src.modules) ? src.modules.filter((m) => MODULE_IDS.includes(m)) : base.modules
  mods = MODULE_IDS.filter((id) => mods.includes(id))
  if (ai.enabled) {
    ai.enabled = mods.includes('ai')
    if (ai.enabled && !mods.includes('settings')) mods.push('settings')
    mods = MODULE_IDS.filter((id) => mods.includes(id))
  }
  // AI 未启用时不留 ai 模块：运行时与界面都不应出现「可用的助手」。
  if (!ai.enabled) mods = mods.filter((id) => id !== 'ai')
  if (!mods.length) mods = ['overview', 'settings']

  // table
  const tSrc = src.table && typeof src.table === 'object' ? src.table : {}
  let cols = Array.isArray(tSrc.columns) ? tSrc.columns.filter((c) => c && typeof c === 'object' && c.key).slice(0, 12) : base.table.columns
  cols = cols.map((c) => ({ key: str(c.key, 24).replace(/[^a-zA-Z0-9_]/g, '') || 'col', label: str(c.label, 30, '列') }))
  const keys = cols.map((c) => c.key)
  if (new Set(keys).size !== keys.length) cols = base.table.columns
  let rows = Array.isArray(tSrc.rows) ? tSrc.rows.filter((r) => r && typeof r === 'object').slice(0, 500) : base.table.rows
  rows = rows.map((r) => Object.fromEntries(cols.map((c) => [c.key, str(r[c.key], 200, '')])))

  return {
    schemaVersion: 1,
    template: TEMPLATE_IDS.includes(src.template) ? src.template : 'blank',
    name: str(src.name, 40, '我的工作台'),
    subtitle: str(src.subtitle, 80, ''),
    theme: THEME_IDS.includes(src.theme) ? src.theme : 'porcelain',
    modules: mods,
    ai,
    table: { name: str(tSrc.name, 40, '示例数据'), columns: cols, rows },
  }
}

/** 由名称得到稳定的目录名：纯 ASCII 用名称本身；含中文等用「模板-短哈希」 */
export function slugFor(bp) {
  const b = normalizeBlueprint(bp)
  const ascii = b.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32)
  if (ascii && /^[a-z0-9-]+$/.test(ascii)) return ascii
  let hash = 5381
  for (const ch of b.name) hash = ((hash * 33) ^ ch.codePointAt(0)) >>> 0
  return `${b.template}-${hash.toString(16).slice(-6)}`
}

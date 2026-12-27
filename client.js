/* dsh-workbench-foundry · 工作台工坊（右侧栏面板）
 * 选模块、选配色、勾 AI 助手 → 实时示意预览 → 生成到本机目录。
 * 面板自身用宿主暗色；预览区用所选主题的 token（示意，不代替成品页）。 */
(function () {
  if (typeof window === 'undefined' || !window.__ModuleLoader__) return
  window.__ModuleLoader__.load({
    id: 'dsh-workbench-foundry',
    factory(require) {
      const React = require('react')
      const h = React.createElement
      const { useState, useEffect, useRef } = React
      const TAB_KIND = 'dsh-workbench-foundry'
      const API = '/workbench-foundry/api'
      let ReactDOM = null
      try { ReactDOM = require('react-dom') } catch (_e) {}
      const MOD_LABEL = { overview: '总览', table: '表格', import: '导入', report: '报表', settings: '设置', audit: '日志', batch: '批处理', ai: '助手' }
      const MOD_ICON = { overview: '◈', table: '▦', import: '⇪', report: '⇩', settings: '⚙', audit: '≡', batch: '▤', ai: '✦' }
      const PERM_LABEL = { read: '只读问答', confirm: '可提议操作（写前确认）', write: '可直接写入' }

      // 成品舞台：在 DSH 窗口内用同源 iframe 打开生成物。
      // 不走 window.open —— 桌面宿主会把它交给系统默认浏览器，而外部浏览器没有 DSH 的会话鉴权，会得到 401。
      const stage = { open: null, subs: new Set() }
      function notifyStage() { stage.subs.forEach((f) => { try { f() } catch (_e) {} }) }
      function openStage(url, title) { stage.open = { url, title: title || '工作台' }; notifyStage() }
      function closeStage() { stage.open = null; notifyStage() }
      function useStageOpen() {
        const [, bump] = useState(0)
        useEffect(() => {
          const f = () => bump((x) => x + 1)
          stage.subs.add(f)
          return () => { stage.subs.delete(f) }
        }, [])
        return stage.open
      }

      const CSS = `
.wf-root{--wf-bg:#151517;--wf-panel:#1c1d20;--wf-panel2:#26272b;--wf-line:rgba(255,255,255,.09);--wf-line2:rgba(255,255,255,.18);--wf-text:#e9ebee;--wf-text2:#b7bdc6;--wf-muted:#868e99;--wf-accent:#2fb8aa;--wf-warn:#e0a458;display:flex;flex-direction:column;height:100%;min-height:0;background:var(--wf-bg);color:var(--wf-text);font-family:"Microsoft YaHei","PingFang SC",system-ui,sans-serif;font-size:13px;overflow:hidden}
.wf-root *{box-sizing:border-box}
.wf-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px 11px;border-bottom:1px solid var(--wf-line);flex:none}
.wf-head-l{display:flex;align-items:center;gap:10px;min-width:0}
.wf-badge{width:32px;height:32px;border-radius:8px;background:rgba(47,184,170,.14);color:#6fe0d2;display:flex;align-items:center;justify-content:center;flex:none}
.wf-title{font-size:15px;font-weight:600;line-height:1.3}
.wf-sub{font-size:11.5px;color:var(--wf-muted);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wf-ver{font-size:11px;color:var(--wf-muted);border:1px solid var(--wf-line);border-radius:99px;padding:2px 8px;flex:none}
.wf-tabs{display:flex;gap:4px;padding:8px 10px;border-bottom:1px solid var(--wf-line);flex:none}
.wf-tabs button{flex:1;padding:6px 8px;border-radius:6px;border:0;background:transparent;color:var(--wf-text2);font:inherit;font-size:12.5px;cursor:pointer;white-space:nowrap}
.wf-tabs button.on{background:rgba(47,184,170,.16);color:#7fe3d6;font-weight:600}
.wf-body{flex:1 1 auto;min-height:0;display:flex;overflow:hidden}
.wf-pane{min-height:0;overflow:auto;padding:12px 13px 18px}
.wf-pane.opts{width:292px;flex:none;border-right:1px solid var(--wf-line)}
.wf-pane.pv{flex:1;min-width:0;background:#0f1012}
.wf-pane.out{width:236px;flex:none;border-left:1px solid var(--wf-line);background:#17181b}
.wf-pane.solo{flex:1;min-width:0;width:auto;border:0}
.wf-sec{margin-bottom:15px}
.wf-sec-t{font-size:11.5px;font-weight:600;letter-spacing:.05em;color:var(--wf-muted);margin:0 0 7px;display:flex;align-items:center;justify-content:space-between;gap:8px}
.wf-sec-t em{font-style:normal;font-weight:400;color:#6f7780}
.wf-in{width:100%;background:#101114;border:1px solid var(--wf-line);border-radius:6px;padding:6px 8px;color:var(--wf-text);font:inherit;font-size:12.5px;outline:none;line-height:1.5}
.wf-in:focus{border-color:rgba(47,184,170,.7)}
textarea.wf-in{resize:vertical;min-height:52px}
.wf-row{margin-bottom:7px}
.wf-row>label{display:block;font-size:11.5px;color:var(--wf-text2);margin-bottom:3px}
.wf-chips{display:flex;flex-wrap:wrap;gap:6px}
.wf-chip{padding:5px 10px;border-radius:99px;border:1px solid var(--wf-line);background:transparent;color:var(--wf-text2);font:inherit;font-size:11.5px;cursor:pointer;white-space:nowrap}
.wf-chip:hover{border-color:rgba(47,184,170,.6);color:#c6f3ec}
.wf-chip.on{border-color:rgba(47,184,170,.75);background:rgba(47,184,170,.14);color:#8fe6db}
.wf-chip.wf-add-ai{margin-left:auto;border-style:dashed;border-color:rgba(47,184,170,.55);color:#8fe6db;background:rgba(47,184,170,.06)}
.wf-chip.wf-add-ai:hover{border-style:solid;background:rgba(47,184,170,.14);color:#c6f3ec}
.wf-chip.wf-add-ai.on{border-style:solid;border-color:rgba(47,184,170,.75);background:rgba(47,184,170,.16);color:#8fe6db}
.wf-mods{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.wf-mod{display:flex;gap:6px;align-items:flex-start;text-align:left;padding:7px 8px;border-radius:7px;border:1px solid var(--wf-line);background:var(--wf-panel);color:var(--wf-text2);font:inherit;cursor:pointer}
.wf-mod:hover{border-color:var(--wf-line2)}
.wf-mod.on{border-color:rgba(47,184,170,.65);background:rgba(47,184,170,.1);color:#dff8f4}
.wf-mod .ic{font-size:13px;line-height:1.25;flex:none;width:15px;text-align:center}
.wf-mod b{display:block;font-weight:600;font-size:12px;line-height:1.35}
.wf-mod small{display:block;font-size:10.5px;color:var(--wf-muted);line-height:1.4;margin-top:1px}
.wf-mod.on small{color:#93cfc8}
.wf-ai{border:1px solid rgba(47,184,170,.3);background:rgba(47,184,170,.05);border-radius:8px;padding:9px 10px 3px;margin-top:7px}
.wf-ai-h{font-size:11.5px;color:#8fe6db;font-weight:600;margin-bottom:7px}
.wf-ai-tip{font-size:10.5px;color:var(--wf-muted);line-height:1.55;margin-top:5px}
.wf-seg{display:flex;gap:4px;flex-wrap:wrap}
.wf-seg button{padding:4px 8px;font:inherit;font-size:11.5px;border-radius:6px;border:1px solid var(--wf-line);background:transparent;color:var(--wf-text2);cursor:pointer;white-space:nowrap}
.wf-seg button.on{background:rgba(47,184,170,.18);border-color:rgba(47,184,170,.6);color:#8fe6db}
.wf-check{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--wf-text2);cursor:pointer}
.wf-themes{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.wf-theme{display:flex;align-items:center;gap:8px;text-align:left;padding:6px 8px;border-radius:7px;border:1px solid var(--wf-line);background:var(--wf-panel);cursor:pointer;color:var(--wf-text);font:inherit}
.wf-theme.on{border-color:rgba(47,184,170,.75);box-shadow:0 0 0 1px rgba(47,184,170,.45) inset}
.wf-sw{display:flex;flex:none;width:34px;height:20px;border-radius:4px;overflow:hidden;border:1px solid rgba(255,255,255,.12)}
.wf-sw span{flex:1}
.wf-theme b{display:block;font-size:12px;font-weight:600;line-height:1.3}
.wf-theme small{display:block;font-size:10px;color:var(--wf-muted);line-height:1.4;margin-top:1px}
.wf-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:2px}
.wf-btn{padding:7px 13px;border-radius:7px;border:1px solid var(--wf-line2);background:var(--wf-panel2);color:var(--wf-text);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}
.wf-btn:hover{filter:brightness(1.12)}
.wf-btn:disabled{opacity:.5;cursor:default}
.wf-btn.primary{background:var(--wf-accent);border-color:var(--wf-accent);color:#04241f}
.wf-btn.sm{padding:5px 10px;font-size:12px;font-weight:400}
.wf-note{margin-top:8px;font-size:11.5px;color:var(--wf-warn);line-height:1.55}
.wf-err{margin-top:8px;font-size:11.5px;color:#f08a8a;line-height:1.55}
.wf-ok{margin-top:8px;font-size:11.5px;color:#7fe3d6;line-height:1.55}
.wf-pv-cap{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--wf-muted);margin-bottom:8px}
.wf-pv-cap b{color:var(--wf-text2);font-weight:500}
.wf-mock{border-radius:10px;overflow:hidden;border-width:1px;border-style:solid;box-shadow:0 10px 28px rgba(0,0,0,.35);font-size:11px;line-height:1.5}
.wf-mock-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px}
.wf-mock-brand{display:flex;align-items:center;gap:8px;min-width:0}
.wf-mock-mark{width:24px;height:24px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex:none}
.wf-mock-brand b{display:block;font-size:12.5px;font-weight:600;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:180px}
.wf-mock-brand small{display:block;font-size:10px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px}
.wf-mock-pill{font-size:9.5px;border:1px solid currentColor;border-radius:99px;padding:1px 7px;opacity:.75;white-space:nowrap;flex:none}
.wf-mock-body{display:flex;align-items:stretch;min-height:236px}
.wf-mock-nav{width:92px;flex:none;padding:8px 6px;display:flex;flex-direction:column;gap:2px}
.wf-mock-nav-cap{font-size:9px;opacity:.55;letter-spacing:.12em;padding:0 6px 4px}
.wf-mock-nav span{display:flex;align-items:center;gap:5px;padding:4px 6px;border-radius:5px;font-size:10.5px;white-space:nowrap}
.wf-mock-main{flex:1;min-width:0;padding:10px 12px;overflow:hidden}
.wf-mock-h{font-size:13px;font-weight:600;margin:0 0 1px}
.wf-mock-p{font-size:10px;opacity:.7;margin:0 0 8px}
.wf-mock-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:6px}
.wf-mock-stat{border-radius:6px;padding:7px 8px;border-width:1px;border-style:solid}
.wf-mock-stat i{display:block;font-style:normal;font-size:9.5px;opacity:.7}
.wf-mock-stat b{display:block;font-size:14px;font-weight:600;margin-top:2px}
.wf-mock-card{border-radius:6px;padding:8px 9px;border-width:1px;border-style:solid;margin-bottom:6px}
.wf-mock-card h4{margin:0 0 4px;font-size:10.5px;font-weight:600;display:flex;align-items:center;gap:5px}
.wf-mock-card h4:before{content:"";width:2px;height:9px;border-radius:1px}
.wf-mock-card p{margin:2px 0;font-size:10px;opacity:.85}
.wf-mock-table{width:100%;border-collapse:collapse;font-size:10px}
.wf-mock-table th{text-align:left;padding:4px 6px;font-weight:600;white-space:nowrap}
.wf-mock-table td{padding:4px 6px;border-top-width:1px;border-top-style:solid;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:110px}
.wf-mock-dock{width:118px;flex:none;border-left-width:1px;border-left-style:solid;display:flex;flex-direction:column;padding:8px}
.wf-mock-dock h5{margin:0 0 6px;font-size:10.5px;font-weight:600}
.wf-mock-bubble{border-radius:6px;padding:4px 6px;font-size:9.5px;line-height:1.45;margin-bottom:5px;max-width:100%}
.wf-mock-input{margin-top:auto;border-width:1px;border-style:solid;border-radius:5px;padding:4px 6px;font-size:9.5px;opacity:.6}
.wf-mock-foot{display:flex;justify-content:space-between;gap:8px;padding:4px 11px;font-size:9px;border-top-width:1px;border-top-style:solid}
.wf-outlist{display:flex;flex-direction:column;gap:6px}
.wf-outitem{border:1px solid var(--wf-line);border-radius:7px;padding:7px 9px;background:var(--wf-panel);display:flex;flex-direction:column;gap:3px}
.wf-outitem b{font-size:12.5px;font-weight:600}
.wf-outitem small{font-size:11px;color:var(--wf-muted);word-break:break-all}
.wf-files{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 2px}
.wf-file{font-size:10.5px;font-family:Consolas,Menlo,monospace;padding:1px 6px;border-radius:4px;background:rgba(47,184,170,.12);color:#8fe6db}
.wf-empty{color:var(--wf-muted);font-size:12px;line-height:1.7}
.wf-loading{padding:24px 16px;color:var(--wf-muted);font-size:12.5px}
/* 成品舞台（全窗口浮层） */
.wf-stage-scrim{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(8,9,10,.72);backdrop-filter:blur(6px) saturate(.9)}
.wf-stage-panel{width:min(1480px,calc(100vw - 40px));height:calc(100vh - 40px);display:flex;flex-direction:column;overflow:hidden;border-radius:16px;border:1px solid rgba(255,255,255,.12);background:#101214;box-shadow:0 24px 70px rgba(0,0,0,.55);color:#e9ebee;font-family:"Microsoft YaHei","PingFang SC",system-ui,sans-serif}
.wf-stage-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:11px 14px 11px 16px;border-bottom:1px solid rgba(255,255,255,.09);background:#17191c}
.wf-stage-title{display:flex;align-items:baseline;gap:10px;min-width:0}
.wf-stage-title b{font-size:14px;font-weight:600;white-space:nowrap}
.wf-stage-title small{font-size:11px;color:#868e99;font-family:Consolas,Menlo,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wf-stage-actions{display:flex;gap:8px;flex:none;align-items:center}
.wf-stage-actions a.wf-btn{display:inline-flex;align-items:center;text-decoration:none;font-family:inherit}
.wf-stage-frame{flex:1 1 auto;width:100%;min-height:0;border:0;display:block;background:#fff}
`
      function injectStyle() {
        if (typeof document === 'undefined') return
        let el = document.getElementById('dsh-workbench-foundry-style')
        if (!el) {
          el = document.createElement('style')
          el.id = 'dsh-workbench-foundry-style'
          document.head.appendChild(el)
        }
        el.textContent = CSS
      }
      function GuideGlyph({ size = 22 } = {}) {
        return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
          h('rect', { x: 3, y: 3.5, width: 18, height: 17, rx: 2.5 }),
          h('path', { d: 'M3 8h18' }), h('path', { d: 'M9 8v12.5' }),
          h('rect', { x: 11.5, y: 11, width: 7, height: 2, rx: 0.4 }),
          h('rect', { x: 11.5, y: 14.5, width: 4.5, height: 2, rx: 0.4 }),
        )
      }
      function firstChar(s) { const a = Array.from(String(s || '工').trim()); return a.length ? a[0] : '工' }
      async function api(pathName, body) {
        const opt = body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
        const res = await fetch(API + pathName, opt)
        let j = null
        try { j = await res.json() } catch (_e) { j = null }
        if (!j || !j.ok) throw new Error(j && j.error ? j.error : '服务返回异常（HTTP ' + res.status + '）')
        return j
      }

      // ------------------------------------------------------------- 示意预览
      function MockPreview({ bp, theme, boot, page }) {
        const mods = bp.modules || []
        const aiRight = bp.ai && bp.ai.enabled && bp.ai.dock !== 'page' && mods.includes('ai')
        const nav = mods.filter((m) => !(m === 'ai' && aiRight))
        const cur = nav.includes(page) || (aiRight && page === 'ai') ? page : (nav[0] || 'overview')
        const T = theme
        const box = { background: T.panel, borderColor: T.border }
        let main = null
        if (cur === 'overview') {
          main = h(React.Fragment, null,
            h('h3', { className: 'wf-mock-h' }, '总览'),
            h('p', { className: 'wf-mock-p' }, bp.subtitle || '工作台骨架已生成，可以开始配置了'),
            h('div', { className: 'wf-mock-stats' },
              [['启用模块', mods.length + ' 个'], ['示例数据', ((bp.table && bp.table.rows) || []).length + ' 条'], ['AI 助手', bp.ai && bp.ai.enabled ? '已启用' : '未启用']].map(([k, v]) =>
                h('div', { className: 'wf-mock-stat', key: k, style: box }, h('i', null, k), h('b', { style: { color: k === 'AI 助手' ? T.primary : T.text } }, v)),
              ),
            ),
            h('div', { className: 'wf-mock-card', style: box },
              h('h4', { style: { color: T.text } }, '下一步'),
              h('p', { style: { opacity: 0.85 } }, '· 到各功能页体验表格、导入、导出'),
              h('p', { style: { opacity: 0.85 } }, '· 回工坊改选项再生成另一套'),
            ),
          )
        } else if (cur === 'table') {
          const cols = ((bp.table && bp.table.columns) || []).slice(0, 4)
          const rows = ((bp.table && bp.table.rows) || []).slice(0, 3)
          main = h(React.Fragment, null,
            h('h3', { className: 'wf-mock-h' }, (bp.table && bp.table.name) || '示例数据'),
            h('p', { className: 'wf-mock-p' }, '示例数据 ' + ((bp.table && bp.table.rows) || []).length + ' 条 · 点表头排序'),
            h('div', { className: 'wf-mock-card', style: { ...box, padding: 0, overflow: 'hidden' } },
              h('table', { className: 'wf-mock-table' },
                h('thead', null, h('tr', null, cols.map((c) => h('th', { key: c.key, style: { background: T.primarySoft, color: T.primary } }, c.label)))),
                h('tbody', null, rows.length ? rows.map((r, i) => h('tr', { key: i }, cols.map((c) => h('td', { key: c.key, style: { borderTopColor: T.border, color: T.text } }, String(r[c.key] == null ? '' : r[c.key]))))) : h('tr', null, h('td', { colSpan: 4, style: { color: T.muted, borderTopColor: T.border } }, '示例数据为空'))),
              ),
            ),
          )
        } else if (cur === 'ai') {
          main = h(React.Fragment, null,
            h('h3', { className: 'wf-mock-h' }, 'AI 助手'),
            h('p', { className: 'wf-mock-p' }, '可调用表格工具 · 按权限档写入或写前确认'),
            h('div', { className: 'wf-mock-bubble', style: { background: T.primarySoft, color: T.text } }, '帮我看看示例数据有几条'),
            h('div', { className: 'wf-mock-bubble', style: { background: T.rowAlt, color: T.text, border: '1px solid ' + T.border } }, '示例数据共 ' + ((bp.table && bp.table.rows) || []).length + ' 条。'),
            h('div', { className: 'wf-mock-input', style: box }, '输入消息…'),
          )
        } else {
          const m = (boot.modules || []).find((x) => x.id === cur) || { label: cur, desc: '' }
          main = h(React.Fragment, null,
            h('h3', { className: 'wf-mock-h' }, m.label),
            h('p', { className: 'wf-mock-p' }, m.desc || ''),
            h('div', { className: 'wf-mock-card', style: box },
              h('h4', { style: { color: T.text } }, '骨架页'),
              h('p', { style: { opacity: 0.85 } }, cur === 'import' ? '选择 CSV → 本地解析 → 预览前 8 行' : cur === 'report' ? '把当前表格导出为 CSV' : cur === 'audit' ? '本机浏览器记录操作日志' : cur === 'batch' ? '批处理在 P1 接入' : cur === 'settings' ? '基本信息 + AI 助手 API Key 录入' : '在 P1 接入'),
            ),
          )
        }
        return h('div', { className: 'wf-mock', style: { background: T.bg, color: T.text, fontFamily: T.font, borderColor: T.border } },
          h('div', { className: 'wf-mock-top', style: { background: T.band, color: T.bandText } },
            h('div', { className: 'wf-mock-brand' },
              h('span', { className: 'wf-mock-mark', style: { background: T.primary, color: T.primaryText } }, firstChar(bp.name)),
              h('div', null, h('b', null, bp.name || '未命名工作台'), bp.subtitle ? h('small', null, bp.subtitle) : null),
            ),
            h('span', { className: 'wf-mock-pill' }, cur === 'ai' ? 'AI 助手' : (MOD_LABEL[cur] || cur)),
          ),
          h('div', { className: 'wf-mock-body' },
            h('nav', { className: 'wf-mock-nav', style: { background: T.panel, borderRight: '1px solid ' + T.border } },
              h('div', { className: 'wf-mock-nav-cap', style: { color: T.muted } }, '功能'),
              nav.map((id) => h('span', { key: id, style: id === cur ? { background: T.navActive, color: T.primary, fontWeight: 600 } : { color: T.text, opacity: 0.82 } }, h('i', { style: { fontStyle: 'normal', width: 11, textAlign: 'center', opacity: 0.8 } }, MOD_ICON[id] || '•'), MOD_LABEL[id] || id)),
            ),
            h('main', { className: 'wf-mock-main' }, main),
            aiRight ? h('aside', { className: 'wf-mock-dock', style: { borderLeftColor: T.border, background: T.panel } },
              h('h5', { style: { color: T.text } }, '✦ AI 问答台'),
              h('div', { className: 'wf-mock-bubble', style: { background: T.primarySoft, color: T.text, alignSelf: 'flex-end' } }, '这个台子怎么用？'),
              h('div', { className: 'wf-mock-bubble', style: { background: T.rowAlt, color: T.text, border: '1px solid ' + T.border } }, '骨架已就绪，可在设置里填 API Key。'),
              h('div', { className: 'wf-mock-input', style: box }, '输入消息…'),
            ) : null,
          ),
          h('div', { className: 'wf-mock-foot', style: { background: T.panel, borderTopColor: T.border, color: T.muted } },
            h('span', null, (bp.name || '工作台') + ' · 由工作台工坊生成'), h('span', null, (boot.version || '') + ' · AI 工具版'),
          ),
        )
      }

      // ------------------------------------------------------------- 面板
      function SidebarTab() {
        const [boot, setBoot] = useState(null)
        const [bp, setBp] = useState(null)
        const [err, setErr] = useState('')
        const [notice, setNotice] = useState('')
        const [busy, setBusy] = useState('')
        const [result, setResult] = useState(null)
        const [tab, setTab] = useState('options')
        const [wide, setWide] = useState(false)
        const [pvPage, setPvPage] = useState('overview')
        const rootRef = useRef(null)

        useEffect(() => {
          let alive = true
          api('/bootstrap').then((j) => {
            if (!alive) return
            setBoot(j); setBp(j.defaultBlueprint)
          }).catch((e) => { if (alive) setErr(String(e && e.message ? e.message : e)) })
          return () => { alive = false }
        }, [])

        useEffect(() => {
          const el = rootRef.current
          if (!el || typeof ResizeObserver === 'undefined') return
          const ro = new ResizeObserver((ents) => {
            const w = ents[0] && ents[0].contentRect ? ents[0].contentRect.width : 0
            setWide(w >= 860)
          })
          ro.observe(el)
          return () => ro.disconnect()
        }, [])

        function patch(p) { setBp((prev) => ({ ...prev, ...p })); setNotice('') }
        function patchAi(p) { setBp((prev) => ({ ...prev, ai: { ...prev.ai, ...p } })); setNotice('') }
        function toggleMod(id) {
          setBp((prev) => {
            const has = prev.modules.includes(id)
            let mods = has ? prev.modules.filter((x) => x !== id) : [...prev.modules, id]
            const ai = { ...prev.ai }
            if (id === 'ai') {
              ai.enabled = !has
              if (ai.enabled && !mods.includes('settings')) mods.push('settings')
            }
            return { ...prev, modules: mods, ai }
          })
          setNotice('')
        }
        // 起步模板右边的「＋ 加 AI 问答台」：不换模板，在当前工作台右侧叠加一个常驻 AI 问答台；已加时再点一次移除。
        function toggleSideAi() {
          const turningOff = !!(bp && bp.modules.includes('ai') && bp.ai && bp.ai.enabled && bp.ai.dock === 'right')
          setBp((prev) => {
            if (turningOff) return { ...prev, modules: prev.modules.filter((x) => x !== 'ai'), ai: { ...prev.ai, enabled: false } }
            let wanted = prev.modules.slice()
            if (!wanted.includes('ai')) wanted.push('ai')
            if (!wanted.includes('settings')) wanted.push('settings')
            const order = (boot && boot.modules ? boot.modules : []).map((m) => m.id)
            const mods = order.filter((id) => wanted.includes(id))
            return { ...prev, modules: mods, ai: { ...prev.ai, enabled: true, dock: 'right' } }
          })
          setNotice(turningOff ? '已移除侧栏 AI 问答台' : '已在当前工作台右侧加上 AI 问答台（模板不变）；生成并打开成品后即可在右边直接问答。')
        }
        function loadTemplate(id) {
          const tpl = boot && boot.templateBlueprints ? boot.templateBlueprints[id] : null
          if (!tpl) return
          setBp(JSON.parse(JSON.stringify(tpl)))
          setNotice('已载入模板「' + (boot.templates.find((t) => t.id === id) || {}).name + '」，可继续改选项')
          setResult(null)
        }
        async function saveDraft() {
          if (!bp || busy) return
          setBusy('save'); setErr('')
          try {
            const j = await api('/draft', { blueprint: bp })
            setBp(j.blueprint); setNotice('草稿已保存')
          } catch (e) { setErr(String(e && e.message ? e.message : e)) }
          setBusy('')
        }
        async function generate() {
          if (!bp || busy) return
          setBusy('generate'); setErr(''); setNotice('')
          try {
            const j = await api('/generate', { blueprint: bp })
            setBp(j.blueprint); setResult(j)
            setBoot((prev) => ({ ...prev, workbenches: j.workbenches }))
            setNotice('已生成：' + j.slug)
            if (!wide) setTab('result')
          } catch (e) { setErr(String(e && e.message ? e.message : e)) }
          setBusy('')
        }
        function openResult(url, title) { openStage(url, title) }

        if (!boot || !bp) {
          return h('div', { className: 'wf-root', ref: rootRef, 'data-plugin': 'dsh-workbench-foundry' },
            h('div', { className: 'wf-head' }, h('div', { className: 'wf-head-l' }, h('div', { className: 'wf-badge' }, h(GuideGlyph, { size: 18 })), h('div', null, h('div', { className: 'wf-title' }, '工作台工坊'), h('div', { className: 'wf-sub' }, '选配 → 预览 → 生成'))), h('span', { className: 'wf-ver' }, 'v0.2.0 · AI 工具')),
            err ? h('div', { className: 'wf-loading' }, h('div', { className: 'wf-err' }, '读取工坊初始化信息失败：' + err), h('button', { className: 'wf-btn sm', type: 'button', onClick: () => { setErr(''); api('/bootstrap').then((j) => { setBoot(j); setBp(j.defaultBlueprint) }).catch((e) => setErr(String(e && e.message ? e.message : e))) } }, '重试')) : h('div', { className: 'wf-loading' }, '正在读取工坊初始化信息…'),
          )
        }

        const theme = boot.themes.find((t) => t.id === bp.theme) || boot.themes[0]
        const aiOn = bp.modules.includes('ai')
        const ai = bp.ai
        const sideAiOn = !!(aiOn && ai && ai.enabled && ai.dock === 'right')

        const optionsPane = h('div', { className: 'wf-pane opts' + (wide ? '' : ' solo'), style: wide ? undefined : { borderRight: 0 } },
          // 起步模板（AI 问答台不做成替换式模板，而是可叠加到任意模板上的按钮）
          h('div', { className: 'wf-sec' },
            h('div', { className: 'wf-sec-t' }, '起步模板', h('em', null, '载入后可改')),
            h('div', { className: 'wf-chips' },
              boot.templates.filter((t) => t.id !== 'ai').map((t) => h('button', { key: t.id, type: 'button', className: 'wf-chip' + (bp.template === t.id ? ' on' : ''), title: t.desc, onClick: () => loadTemplate(t.id) }, t.name)),
              h('button', { type: 'button', id: 'wf-add-side-ai', className: 'wf-chip wf-add-ai' + (sideAiOn ? ' on' : ''), 'aria-pressed': sideAiOn, title: sideAiOn ? '当前工作台右侧已有 AI 问答台；再点一次移除' : '不换模板，在当前工作台右边加一个常驻的 AI 问答台', onClick: toggleSideAi }, sideAiOn ? '✓ 已加 AI 问答台' : '＋ 加 AI 问答台'),
            ),
          ),
          // 基本信息
          h('div', { className: 'wf-sec' },
            h('div', { className: 'wf-sec-t' }, '基本信息'),
            h('div', { className: 'wf-row' }, h('label', { htmlFor: 'wf-name' }, '工作台名称'), h('input', { id: 'wf-name', className: 'wf-in', value: bp.name, maxLength: 40, placeholder: '如：仪表成稿工作台', onChange: (e) => patch({ name: e.target.value }) })),
            h('div', { className: 'wf-row' }, h('label', { htmlFor: 'wf-sub' }, '一句话说明'), h('input', { id: 'wf-sub', className: 'wf-in', value: bp.subtitle, maxLength: 80, placeholder: '这个台子是干什么的', onChange: (e) => patch({ subtitle: e.target.value }) })),
          ),
          // 功能模块
          h('div', { className: 'wf-sec' },
            h('div', { className: 'wf-sec-t' }, '功能模块', h('em', null, '已选 ' + bp.modules.length + ' / ' + boot.modules.length)),
            h('div', { className: 'wf-mods' }, boot.modules.map((m) => {
              const on = bp.modules.includes(m.id)
              return h('button', { key: m.id, type: 'button', className: 'wf-mod' + (on ? ' on' : ''), 'aria-pressed': on, onClick: () => toggleMod(m.id) },
                h('span', { className: 'ic' }, m.icon || MOD_ICON[m.id] || '•'),
                h('span', null, h('b', null, m.label), h('small', null, m.desc)),
              )
            })),
            aiOn ? h('div', { className: 'wf-ai' },
              h('div', { className: 'wf-ai-h' }, 'AI 助手 · 联动选项'),
              h('div', { className: 'wf-row' }, h('label', { htmlFor: 'wf-ai-prov' }, '服务商'),
                h('select', { id: 'wf-ai-prov', className: 'wf-in', value: ai.provider, onChange: (e) => patchAi({ provider: e.target.value }) },
                  h('option', { value: 'deepseek' }, 'DeepSeek'), h('option', { value: 'openai-compatible' }, 'OpenAI 兼容（自填 Base URL 与模型）'))),
              h('div', { className: 'wf-row' }, h('label', { htmlFor: 'wf-ai-model' }, '模型名'), h('input', { id: 'wf-ai-model', className: 'wf-in', value: ai.model, spellCheck: false, onChange: (e) => patchAi({ model: e.target.value }) })),
              h('div', { className: 'wf-row' }, h('label', { htmlFor: 'wf-ai-base' }, 'Base URL'), h('input', { id: 'wf-ai-base', className: 'wf-in', value: ai.baseUrl, spellCheck: false, onChange: (e) => patchAi({ baseUrl: e.target.value }) })),
              h('div', { className: 'wf-row' }, h('label', { htmlFor: 'wf-ai-prompt' }, '系统提示词（可选）'), h('textarea', { id: 'wf-ai-prompt', className: 'wf-in', value: ai.systemPrompt, maxLength: 600, placeholder: '你是这个工作台里的助手…', onChange: (e) => patchAi({ systemPrompt: e.target.value }) })),
              h('div', { className: 'wf-row' }, h('label', null, '权限档'),
                h('div', { className: 'wf-seg' }, ['read', 'confirm', 'write'].map((p) => h('button', { key: p, type: 'button', className: p === ai.permission ? 'on' : '', title: p === 'read' ? '只回答，不动数据' : p === 'confirm' ? '可提议操作，写前要你确认' : '可直接写入（仍不进审计外的动作）', onClick: () => patchAi({ permission: p }) }, PERM_LABEL[p].replace(/（.*）/, '')))),
                h('div', { className: 'wf-ai-tip' }, '权限档在成品里生效：只读只能查表；写前确认会在每次写入前列出改动等你点确认；可直接写入会直接改表并记日志。AI 只调用工作台自己的表格工具，不碰 DSH 工具与文件。'),
              ),
              h('div', { className: 'wf-row' }, h('label', null, '停靠位置'),
                h('div', { className: 'wf-seg' }, [['right', '右侧常驻'], ['page', '独立页']].map(([d, lab]) => h('button', { key: d, type: 'button', className: d === ai.dock ? 'on' : '', onClick: () => patchAi({ dock: d }) }, lab))),
              ),
              h('div', { className: 'wf-row' }, h('label', { className: 'wf-check' }, h('input', { type: 'checkbox', checked: ai.logCalls !== false, onChange: (e) => patchAi({ logCalls: e.target.checked }) }), 'AI 调用记入审计日志')),
              h('div', { className: 'wf-ai-tip' }, 'API Key 不在工坊里填：生成后打开成品，到「设置」页填（只存本机浏览器 localStorage）。'),
            ) : null,
          ),
          // 配色
          h('div', { className: 'wf-sec' },
            h('div', { className: 'wf-sec-t' }, '配色预设', h('em', null, '只作用于生成的工作台')),
            h('div', { className: 'wf-themes' }, boot.themes.map((t) => h('button', { key: t.id, type: 'button', className: 'wf-theme' + (t.id === bp.theme ? ' on' : ''), title: t.desc, onClick: () => patch({ theme: t.id }) },
              h('span', { className: 'wf-sw' }, t.swatch.map((c, i) => h('span', { key: i, style: { background: c } }))),
              h('span', null, h('b', null, t.name), h('small', null, t.desc.replace(/^.*?·\s*/, ''))),
            ))),
          ),
          // 示例数据
          h('div', { className: 'wf-sec' },
            h('div', { className: 'wf-sec-t' }, '示例数据', h('em', null, (bp.table.rows || []).length + ' 行 × ' + (bp.table.columns || []).length + ' 列')),
            h('div', { className: 'wf-row' }, h('label', { htmlFor: 'wf-tname' }, '表格名称'), h('input', { id: 'wf-tname', className: 'wf-in', value: bp.table.name, maxLength: 40, onChange: (e) => patch({ table: { ...bp.table, name: e.target.value } }) })),
            h('div', { className: 'wf-ai-tip' }, '示例数据随起步模板带入；要换成你自己的字段与行，改 workbench.json 的 table 或等 P1 表格编辑器。'),
          ),
          // 操作
          h('div', { className: 'wf-actions' },
            h('button', { type: 'button', className: 'wf-btn primary', disabled: !!busy, onClick: generate, id: 'wf-generate' }, busy === 'generate' ? '生成中…' : '生成工作台'),
            h('button', { type: 'button', className: 'wf-btn', disabled: !!busy, onClick: saveDraft }, busy === 'save' ? '保存中…' : '保存草稿'),
          ),
          notice ? h('div', { className: 'wf-ok', role: 'status' }, notice) : null,
          err ? h('div', { className: 'wf-err', role: 'alert' }, '出错了：' + err) : null,
          h('div', { className: 'wf-ai-tip', style: { marginTop: 8 } }, '生成目录：' + boot.outRoot + '　·　成品是纯静态页面，不依赖工坊即可打开。'),
        )

        const previewPane = h('div', { className: 'wf-pane pv' + (wide ? '' : ' solo') },
          h('div', { className: 'wf-pv-cap' },
            h('b', null, '示意预览 · ' + theme.name),
            h('span', null, wide ? '最终样式以打开成品为准' : '点页面标签换页'),
          ),
          h('div', { className: 'wf-chips', style: { marginBottom: 10 } },
            bp.modules.filter((m) => !(m === 'ai' && aiOn && ai.dock !== 'page')).map((m) => h('button', { key: m, type: 'button', className: 'wf-chip' + (m === pvPage ? ' on' : ''), onClick: () => setPvPage(m) }, (MOD_ICON[m] || '•') + ' ' + (MOD_LABEL[m] || m))),
          ),
          h(MockPreview, { bp, theme, boot, page: pvPage }),
        )

        const resultPane = h('div', { className: 'wf-pane out' + (wide ? '' : ' solo'), style: wide ? undefined : { borderLeft: 0, background: 'transparent' } },
          result ? h('div', { className: 'wf-sec' },
            h('div', { className: 'wf-sec-t' }, '本次产物', h('em', null, result.version)),
            h('div', { className: 'wf-outitem' },
              h('b', null, result.title), h('small', null, result.dir),
              h('div', { className: 'wf-files' }, (result.files || []).map((f) => h('span', { key: f, className: 'wf-file' }, f))),
              h('div', { className: 'wf-actions', style: { marginTop: 6 } },
                h('button', { type: 'button', className: 'wf-btn primary sm', onClick: () => openResult(result.url, result.title), id: 'wf-open' }, '打开成品'),
                h('button', { type: 'button', className: 'wf-btn sm', onClick: () => { try { navigator.clipboard.writeText(result.dir) } catch (_e) {} } }, '复制目录'),
              ),
            ),
          ) : h('div', { className: 'wf-sec' }, h('div', { className: 'wf-empty' }, '还没有生成。左边点「生成工作台」后，这里会显示产物目录与打开按钮。')),
          h('div', { className: 'wf-sec' },
            h('div', { className: 'wf-sec-t' }, '本机已有工作台', h('em', null, String((boot.workbenches || []).length))),
            (boot.workbenches || []).length ? h('div', { className: 'wf-outlist' }, boot.workbenches.map((w) => h('div', { key: w.slug, className: 'wf-outitem' },
              h('b', null, w.name), h('small', null, w.slug + ' · ' + w.theme + ' · ' + String(w.generatedAt || '').slice(0, 16).replace('T', ' ')),
              h('div', { className: 'wf-actions', style: { marginTop: 4 } }, h('button', { type: 'button', className: 'wf-btn sm', onClick: () => openResult('/workbench-foundry/view/' + w.slug + '/index.html', w.name) }, '打开')),
            ))) : h('div', { className: 'wf-empty' }, '这个目录下还没有生成过工作台。'),
          ),
        )

        let body
        if (wide) {
          body = h('div', { className: 'wf-body' }, optionsPane, previewPane, resultPane)
        } else {
          body = h(React.Fragment, null,
            h('div', { className: 'wf-tabs' },
              [['options', '选项'], ['preview', '预览'], ['result', '产物' + ((boot.workbenches || []).length ? ' ' + boot.workbenches.length : '')]].map(([id, lab]) =>
                h('button', { key: id, type: 'button', className: tab === id ? 'on' : '', onClick: () => setTab(id) }, lab)),
            ),
            h('div', { className: 'wf-body' }, tab === 'options' ? optionsPane : tab === 'preview' ? previewPane : resultPane),
          )
        }

        return h('div', { className: 'wf-root', ref: rootRef, 'data-plugin': 'dsh-workbench-foundry' },
          h('div', { className: 'wf-head' },
            h('div', { className: 'wf-head-l' },
              h('div', { className: 'wf-badge' }, h(GuideGlyph, { size: 18 })),
              h('div', null, h('div', { className: 'wf-title' }, '工作台工坊'), h('div', { className: 'wf-sub' }, '选配 → 预览 → 生成可独立运行的台子')),
            ),
            h('span', { className: 'wf-ver' }, 'v' + boot.version + ' · AI 工具'),
          ),
          body,
        )
      }

      // 全窗口浮层：挂到宿主 shell.overlay 槽位，经 Portal 渲染到 body，避免被右侧栏窄容器裁切。
      function StageOverlay() {
        const open = useStageOpen()
        useEffect(() => {
          if (!open) return undefined
          const onKey = (e) => { if (e.key === 'Escape') closeStage() }
          window.addEventListener('keydown', onKey)
          return () => window.removeEventListener('keydown', onKey)
        }, [open])
        if (!open) return null
        const content = h('div', { className: 'wf-stage-scrim', 'data-plugin': 'dsh-workbench-foundry', 'data-stage': 'open', onClick: (e) => { if (e.target === e.currentTarget) closeStage() } },
          h('div', { className: 'wf-stage-panel', role: 'dialog', 'aria-label': '成品预览：' + open.title },
            h('div', { className: 'wf-stage-head' },
              h('div', { className: 'wf-stage-title' }, h('b', null, open.title), h('small', null, open.url)),
              h('div', { className: 'wf-stage-actions' },
                h('button', { type: 'button', className: 'wf-btn sm', id: 'wf-stage-close', onClick: closeStage }, '关闭'),
              ),
            ),
            h('iframe', { className: 'wf-stage-frame', id: 'wf-stage-frame', src: open.url, title: open.title }),
          ),
        )
        if (ReactDOM && ReactDOM.createPortal && typeof document !== 'undefined' && document.body) {
          return ReactDOM.createPortal(content, document.body)
        }
        return content
      }

      return {
        name: 'dsh-workbench-foundry',
        inject: ['slots', 'sidebarRight', 'sidebarRightTabs'],
        apply(ctx) {
          injectStyle()
          ctx.inject(['sidebarRight', 'sidebarRightTabs'], (owner) => {
            const tabs = owner.sidebarRightTabs
            owner.effect(() => tabs.register({
              id: TAB_KIND,
              kind: TAB_KIND,
              priority: 'extension',
              title: () => '工作台工坊',
              guide: [{
                id: TAB_KIND,
                order: 49,
                title: () => '工作台工坊',
                icon: GuideGlyph,
                description: () => '选模块、配色与 AI 助手，实时预览并一键生成可独立运行的工作台。',
              }],
            }), 'dsh-workbench-foundry.tab')
            owner.slots.inject('sidebar.right.pane.tab', () => owner.slots.register({
              name: 'sidebar.right.pane.tab', key: TAB_KIND, label: '工作台工坊', locale: TAB_KIND,
            }, SidebarTab))
          })
          ctx.inject(['slots'], (slotCtx) => {
            slotCtx.effect(() => slotCtx.slots.register({
              name: 'shell.overlay', id: 'dsh-workbench-foundry-stage', order: 130, label: '工作台工坊',
            }, StageOverlay), 'dsh-workbench-foundry: stage overlay')
          })
        },
      }
    },
  })
})()

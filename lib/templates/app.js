/* 工作台工坊 · 生成的骨架工作台运行时（v0.2.0 · AI 工具版）。
   蓝图由 index.html 以 window.__WB__ 注入；本文件不含任何业务数据，通用版式与交互都在这里。
   AI 助手使用 OpenAI 兼容的 tools / function calling 调用本页内的表格工具（查询 / 新增 / 修改 / 删除）。 */
(function () {
  'use strict';
  var WB = window.__WB__ || {};
  var MODULES = Array.isArray(WB.modules) ? WB.modules.slice() : ['overview'];
  var AI = WB.ai || { enabled: false, permission: 'read', dock: 'right', logCalls: true };
  // 失败关闭：只有蓝图明确 enabled=true 且模块含 ai 才启用；权限档缺失/拼错一律按只读处理。
  var AI_ON = AI['enabled'] === true && MODULES.indexOf('ai') >= 0;
  var PERMISSION = (AI['permission'] === 'read' || AI['permission'] === 'confirm' || AI['permission'] === 'write') ? AI['permission'] : 'read';
  var TABLE = WB.table || { name: '示例数据', columns: [], rows: [] };
  TABLE.columns = Array.isArray(TABLE.columns) ? TABLE.columns : [];
  var SLUG = WB.slug || 'workbench';
  var K_KEY = 'wb:' + SLUG + ':apikey';
  var K_AI = 'wb:' + SLUG + ':ai';
  var K_LOG = 'wb:' + SLUG + ':logs';
  var K_TABLE = 'wb:' + SLUG + ':table';
  var MAX_ROUNDS = 6;

  var META = {
    overview: { label: '总览', ico: '◈' }, table: { label: '表格', ico: '▦' }, import: { label: '导入', ico: '⇪' },
    report: { label: '报表', ico: '⇩' }, settings: { label: '设置', ico: '⚙' }, audit: { label: '日志', ico: '≡' },
    batch: { label: '批处理', ico: '▤' }, ai: { label: '助手', ico: '✦' }
  };
  var PERM = { read: '只读问答', confirm: '可提议操作（写前确认）', write: '可直接写入' };
  var PERM_DESC = {
    read: 'AI 只能查询表格与工作台信息，不能写入',
    confirm: 'AI 可以提议写入，每次写入先出确认卡，点「确认执行」后才改表',
    write: 'AI 调用写工具时直接改表并记录操作日志'
  };
  var READ_TOOLS = ['get_workbench_info', 'query_table'];
  var WRITE_TOOLS = ['add_table_row', 'update_table_row', 'delete_table_row'];
  var WRITE_TITLES = { add_table_row: '新增一行', update_table_row: '修改一行', delete_table_row: '删除一行' };

  var state = { page: '', query: '', sortKey: null, sortAsc: true, imported: null, messages: [], busy: false, pending: null, seq: 0 };
  var TABLE_REV = 0;
  var STALE_PAGE = false;
  var CUR_AT = WB.generatedAt || '';
  var MAX_CELL = 200;
  var app = document.getElementById('app');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function firstChar(s) { var a = Array.from(String(s || '工').trim()); return a.length ? a[0] : '工'; }
  function getKey() { try { return localStorage.getItem(K_KEY) || ''; } catch (e) { return ''; } }
  function setKey(v) { try { if (v) localStorage.setItem(K_KEY, v); else localStorage.removeItem(K_KEY); } catch (e) { /* 隐私模式等：忽略 */ } }
  function readOverrides() { try { return JSON.parse(localStorage.getItem(K_AI) || '{}') || {}; } catch (e) { return {}; } }
  function getAICfg() {
    var o = readOverrides();
    return {
      provider: o.provider || AI.provider || 'deepseek',
      model: o.model || AI.model || 'deepseek-chat',
      baseUrl: o.baseUrl || AI.baseUrl || 'https://api.deepseek.com',
      temperature: typeof AI.temperature === 'number' ? AI.temperature : 0.3,
      maxTokens: AI.maxTokens || 800,
      systemPrompt: AI.systemPrompt || '你是一个工作台里的助手。',
      key: getKey()
    };
  }
  function readLogs() { try { var a = JSON.parse(localStorage.getItem(K_LOG) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function logAction(text) {
    var logs = readLogs();
    logs.unshift({ at: new Date().toLocaleString(), text: String(text) });
    if (logs.length > 200) logs.length = 200;
    try { localStorage.setItem(K_LOG, JSON.stringify(logs)); } catch (e) { /* 忽略 */ }
  }

  // 表格运行数据存在本机浏览器：记录 { at, revision, rows }。
  // at 绑定这次生成（重新生成换回新示例数据）；revision 每次写入递增，写入前重读存储校验，防止多标签页后写覆盖先写。
  function loadLocalRows(baseRows) {
    var base = (baseRows || []).map(function (r) { return Object.assign({}, r); });
    try {
      var raw = localStorage.getItem(K_TABLE);
      if (!raw) return base;
      var o = JSON.parse(raw);
      if (!o || o.at !== CUR_AT || !Array.isArray(o.rows)) return base;
      TABLE_REV = (typeof o.revision === 'number' && isFinite(o.revision) && o.revision >= 0) ? o.revision : 0;
      return o.rows.filter(function (r) { return r && typeof r === 'object'; });
    } catch (e) { return base; }
  }
  function refreshTableFromStorage() {
    try {
      var raw = localStorage.getItem(K_TABLE);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || o.at !== CUR_AT || !Array.isArray(o.rows)) return;
      TABLE.rows = o.rows.filter(function (r) { return r && typeof r === 'object'; });
      TABLE_REV = (typeof o.revision === 'number' && isFinite(o.revision) && o.revision >= 0) ? o.revision : 0;
    } catch (e) { /* 存储不可读时保持内存态 */ }
  }
  function saveLocalRows() {
    try {
      var raw = localStorage.getItem(K_TABLE);
      var curRev = 0;
      if (raw !== null) {
        var o = JSON.parse(raw);
        if (o && typeof o.at === 'string' && o.at !== CUR_AT) {
          // 存储属于另一次生成：只有更新的生成可以接管旧记录；旧页面不得再写。
          if (o.at > CUR_AT) return { ok: false, reason: 'stale' };
          curRev = 0;
        } else if (o && typeof o.revision === 'number' && isFinite(o.revision) && o.revision >= 0) {
          curRev = o.revision;
        }
        if (o && (typeof o.at !== 'string' || o.at === CUR_AT) && curRev !== TABLE_REV) return { ok: false, reason: 'conflict' };
      }
      var nextRev = TABLE_REV + 1;
      localStorage.setItem(K_TABLE, JSON.stringify({ at: CUR_AT, revision: nextRev, rows: TABLE.rows || [] }));
      TABLE_REV = nextRev;
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'error' }; }
  }
  function withTableLock(fn) {
    if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
      return navigator.locks.request('wb-table-lock:' + SLUG, { mode: 'exclusive' }, function () { return fn(); });
    }
    return Promise.resolve().then(fn);
  }
  TABLE.rows = loadLocalRows(TABLE.rows || []);

  function navIds() {
    return MODULES.filter(function (id) { return !(id === 'ai' && !(AI_ON && AI.dock === 'page')); });
  }

  function stat(k, v, s, accent) {
    return '<div class="wb-stat' + (accent ? ' is-accent' : '') + '"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + '</div><div class="s">' + esc(s) + '</div></div>';
  }

  // ------------------------------------------------------------------ 页面：总览
  function overviewHTML() {
    var aiState = AI_ON ? (getKey() ? 'Key 已配置' : '待填 Key') : '未启用';
    var aiSub = AI_ON ? ((AI.dock === 'page' ? '独立页' : '右侧常驻') + ' · ' + (PERM[PERMISSION] || '只读问答')) : '未勾选 AI 助手';
    var html = '<div class="wb-page-head"><h2>总览</h2><p>' + esc(WB.subtitle || '工作台骨架已生成，可以开始配置了') + '</p></div>';
    html += '<div class="wb-stats">' +
      stat('启用模块', MODULES.length + ' 个', MODULES.map(function (m) { return (META[m] || {}).label || m; }).join(' · ')) +
      stat('示例数据', (TABLE.rows || []).length + ' 条', (TABLE.name || '') + ' · ' + (TABLE.columns || []).length + ' 列') +
      stat('AI 助手', aiState, aiSub, true) +
      '</div>';
    var tips = '';
    if (MODULES.indexOf('import') >= 0) tips += '<li>到「导入」页选一个 CSV 文件，试试本地解析与预览（只预览，不写回）。</li>';
    if (MODULES.indexOf('table') >= 0) tips += '<li>到「表格」页搜索、点表头排序，看看示例数据的呈现方式。</li>';
    if (MODULES.indexOf('report') >= 0) tips += '<li>到「报表」页把当前表格导出成 CSV。</li>';
    if (AI_ON) tips += '<li>' + (getKey() ? 'AI 助手 Key 已就绪，到助手面板发一条消息试试。' : '到「设置」页填入 AI 助手的 API Key 并保存，再到助手面板发消息。') + '</li>';
    tips += '<li>回「工作台工坊」面板改一改选项、换一换配色，再点一次生成，就能得到另一套工作台。</li>';
    html += '<div class="wb-card"><div class="wb-card-title">下一步</div><ul class="wb-tips">' + tips + '</ul></div>';
    html += '<div class="wb-card"><div class="wb-card-title">已启用模块</div><div class="wb-chips">' +
      MODULES.map(function (m) { return '<span class="wb-chip">' + esc((META[m] || {}).label || m) + '</span>'; }).join('') + '</div></div>';
    html += '<div class="wb-meta">生成于 ' + esc(WB.generatedAt || '') + ' · 蓝图版本 ' + esc(WB.version || '') + ' · AI 工具版</div>';
    return html;
  }

  // ------------------------------------------------------------------ 页面：表格
  function filteredRows() {
    var cols = TABLE.columns || [], rows = TABLE.rows || [];
    var q = state.query.trim().toLowerCase();
    var view = rows.filter(function (r) {
      if (!q) return true;
      return cols.some(function (c) { return String(r[c.key] == null ? '' : r[c.key]).toLowerCase().indexOf(q) >= 0; });
    });
    if (state.sortKey) {
      var k = state.sortKey, dir = state.sortAsc ? 1 : -1;
      view = view.slice().sort(function (a, b) {
        var av = a[k], bv = b[k];
        var an = (typeof av === 'number') || (typeof av === 'string' && av.trim() !== '' && !isNaN(Number(av)));
        var bn = (typeof bv === 'number') || (typeof bv === 'string' && bv.trim() !== '' && !isNaN(Number(bv)));
        if (an && bn) return (Number(av) - Number(bv)) * dir;
        return String(av == null ? '' : av).localeCompare(String(bv == null ? '' : bv), 'zh') * dir;
      });
    }
    return view;
  }
  function tableHTML() {
    var cols = TABLE.columns || [], rows = TABLE.rows || [], view = filteredRows();
    var html = '<div class="wb-page-head"><h2>' + esc(TABLE.name || '示例数据') + '</h2><p>示例数据 ' + rows.length + ' 条 · ' + cols.length + ' 列 · 点表头排序</p></div>';
    html += '<div class="wb-toolbar"><input id="wb-q" type="search" placeholder="搜索当前表格…" value="' + esc(state.query) + '"><span class="wb-muted">显示 ' + view.length + ' / ' + rows.length + ' 条</span></div>';
    html += '<div class="wb-table-wrap"><table class="wb-table"><thead><tr>' + cols.map(function (c) {
      var arrow = state.sortKey === c.key ? (state.sortAsc ? ' ▲' : ' ▼') : '';
      return '<th class="sort" data-sort="' + esc(c.key) + '" title="点击排序">' + esc(c.label) + arrow + '</th>';
    }).join('') + '</tr></thead><tbody>';
    if (!view.length) {
      html += '<tr><td class="wb-empty" colspan="' + Math.max(cols.length, 1) + '">' + (rows.length ? '没有匹配的记录' : '示例数据为空，可在工坊蓝图里往 table.rows 加几行') + '</td></tr>';
    } else {
      html += view.map(function (r) {
        return '<tr>' + cols.map(function (c) { return '<td>' + esc(r[c.key]) + '</td>'; }).join('') + '</tr>';
      }).join('');
    }
    html += '</tbody></table></div>';
    return html;
  }

  // ------------------------------------------------------------------ 页面：导入
  function parseCSV(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    var rows = [], row = [], cur = '', inQ = false, i, ch;
    for (i = 0; i < text.length; i++) {
      ch = text[i];
      if (inQ) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else { inQ = false; } }
        else cur += ch;
      } else if (ch === '"') { inQ = true; }
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); cur = ''; rows.push(row); row = []; }
      else if (ch === '\r') { /* 忽略 */ }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    if (!rows.length) return { header: [], rows: [] };
    var header = rows.shift().map(function (h, idx) { return String(h).trim() || ('列' + (idx + 1)); });
    var body = rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
    body = body.map(function (r) { while (r.length < header.length) r.push(''); return r.slice(0, header.length); });
    return { header: header, rows: body };
  }
  function importHTML() {
    var html = '<div class="wb-page-head"><h2>导入向导</h2><p>选一个 CSV 文件 → 本地解析 → 预览前 8 行（不写回示例数据）</p></div>';
    html += '<div class="wb-card"><div class="wb-card-title">第 1 步 · 选择文件</div><label class="wb-file"><input type="file" id="wb-file" accept=".csv,text/csv,.txt">点此选择一个 CSV 文件</label>' +
      '<p class="wb-muted" style="margin-top:10px">第一行当作表头；字段里有逗号时用英文双引号包起来。文件只在你浏览器里读，不会上传。</p></div>';
    if (state.imported) {
      var im = state.imported;
      html += '<div class="wb-card"><div class="wb-card-title">第 2 步 · 解析预览 · ' + esc(im.name) + '</div>' +
        '<p class="wb-muted">共 ' + im.rows.length + ' 行 × ' + im.header.length + ' 列' + (im.note ? ' · ' + esc(im.note) : '') + '</p>' +
        '<div class="wb-table-wrap" style="margin-top:10px"><table class="wb-table"><thead><tr>' +
        im.header.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        (im.rows.length ? im.rows.slice(0, 8).map(function (r) {
          return '<tr>' + im.header.map(function (_, i) { return '<td>' + esc(r[i] == null ? '' : r[i]) + '</td>'; }).join('') + '</tr>';
        }).join('') : '<tr><td class="wb-empty" colspan="' + Math.max(im.header.length, 1) + '">文件没有数据行</td></tr>') +
        '</tbody></table></div>' + (im.rows.length > 8 ? '<p class="wb-muted" style="margin-top:8px">只显示前 8 行。</p>' : '') + '</div>';
    }
    html += '<div class="wb-placeholder">字段映射与写回尚未接入（当前为解析预览）</div>';
    return html;
  }

  // ------------------------------------------------------------------ 页面：报表
  function reportHTML() {
    var cols = TABLE.columns || [], rows = TABLE.rows || [];
    return '<div class="wb-page-head"><h2>报表导出</h2><p>把当前表格导出为 CSV 文件（带 BOM，Excel 直接打开不乱码）</p></div>' +
      '<div class="wb-card"><div class="wb-card-title">' + esc(TABLE.name || '示例数据') + '</div>' +
      '<div class="wb-kv"><span>行数</span><b>' + rows.length + '</b></div><div class="wb-kv"><span>列数</span><b>' + cols.length + '</b></div>' +
      '<div class="wb-actions"><button type="button" class="wb-btn" id="wb-export">导出 CSV</button></div>' +
      '<p class="wb-muted" style="margin-top:10px">Excel 模板与 PDF 打印尚未接入。</p></div>';
  }
  function csvCell(v) { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function exportCSV() {
    var cols = TABLE.columns || [], rows = TABLE.rows || [];
    var lines = [cols.map(function (c) { return csvCell(c.label); }).join(',')];
    rows.forEach(function (r) { lines.push(cols.map(function (c) { return csvCell(r[c.key]); }).join(',')); });
    var blob = new Blob(['\uFEFF' + lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (WB.name || '工作台') + '_' + (TABLE.name || '数据') + '.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    logAction('导出 CSV：' + (TABLE.name || ''));
    render();
  }

  // ------------------------------------------------------------------ 页面：设置
  function settingsHTML() {
    var cfg = getAICfg();
    var html = '<div class="wb-page-head"><h2>设置</h2><p>工作台基本信息与 AI 助手配置</p></div>';
    html += '<div class="wb-card"><div class="wb-card-title">基本信息</div>' +
      '<div class="wb-kv"><span>工作台名称</span><b>' + esc(WB.name || '') + '</b></div>' +
      '<div class="wb-kv"><span>工作台标识</span><b>' + esc(SLUG) + '</b></div>' +
      '<div class="wb-kv"><span>目标用户</span><b>' + esc(WB.audience || '—') + '</b></div>' +
      '<div class="wb-kv"><span>配色预设</span><b>' + esc(WB.theme || 'porcelain') + '</b></div>' +
      '<div class="wb-kv"><span>生成版本</span><b>' + esc(WB.version || '') + '</b></div></div>';
    if (AI_ON) {
      html += '<div class="wb-card"><div class="wb-card-title">AI 助手</div>' +
        '<div class="wb-form-row"><label for="wb-ai-provider">服务商</label><select id="wb-ai-provider"><option value="deepseek"' + (cfg.provider === 'deepseek' ? ' selected' : '') + '>DeepSeek</option><option value="openai-compatible"' + (cfg.provider !== 'deepseek' ? ' selected' : '') + '>OpenAI 兼容</option></select></div>' +
        '<div class="wb-form-row"><label for="wb-ai-model">模型</label><input id="wb-ai-model" value="' + esc(cfg.model) + '" spellcheck="false"></div>' +
        '<div class="wb-form-row"><label for="wb-ai-base">Base URL</label><input id="wb-ai-base" value="' + esc(cfg.baseUrl) + '" spellcheck="false"></div>' +
        '<div class="wb-form-row"><label for="wb-ai-key">API Key</label><input id="wb-ai-key" type="password" autocomplete="off" spellcheck="false" placeholder="sk-…（只存本机浏览器）" value="' + esc(cfg.key) + '"></div>' +
        '<div class="wb-form-row"><label>写权限</label><div>' + esc(PERM[PERMISSION] || '只读问答') + '（' + esc(PERM_DESC[PERMISSION] || '') + '）</div></div>' +
        '<div class="wb-form-row"><label>停靠</label><div>' + (AI.dock === 'page' ? '独立页' : '右侧常驻') + '</div></div>' +
        '<div class="wb-actions"><button type="button" class="wb-btn" id="wb-ai-save">保存</button><button type="button" class="wb-btn ghost" id="wb-ai-clear">清除 Key</button><span id="wb-ai-msg" class="wb-muted"></span></div>' +
        '<p class="wb-muted" style="margin-top:10px">Key 与这里的服务商/模型只保存在本机浏览器 localStorage，不写进 workbench.json，不随导出带走。停靠位置、权限档、是否记录调用由工坊蓝图决定。运行时改动的表格数据同样只存在本机浏览器。</p></div>';
    } else {
      html += '<div class="wb-card"><div class="wb-card-title">AI 助手</div><p class="wb-muted">本工作台未启用 AI 助手。回「工作台工坊」勾选 AI 助手并选好停靠位置后再生成即可。</p></div>';
    }
    return html;
  }
  function saveAISettings() {
    var provider = document.getElementById('wb-ai-provider').value;
    var model = document.getElementById('wb-ai-model').value.trim();
    var baseUrl = document.getElementById('wb-ai-base').value.trim();
    var key = document.getElementById('wb-ai-key').value.trim();
    var msg = document.getElementById('wb-ai-msg');
    if (!key) { msg.textContent = 'Key 为空，未保存'; return; }
    if (!model || !baseUrl) { msg.textContent = '模型和 Base URL 不能为空'; return; }
    try { localStorage.setItem(K_AI, JSON.stringify({ provider: provider, model: model, baseUrl: baseUrl })); } catch (e) { /* 忽略 */ }
    setKey(key);
    logAction('保存 AI 设置 · ' + model);
    msg.textContent = '已保存到本机浏览器';
  }
  function clearAIKey() {
    setKey('');
    var k = document.getElementById('wb-ai-key'); if (k) k.value = '';
    var msg = document.getElementById('wb-ai-msg'); if (msg) msg.textContent = 'Key 已清除';
    logAction('清除 AI Key');
  }

  // ------------------------------------------------------------------ 页面：日志
  function auditHTML() {
    var logs = readLogs();
    var html = '<div class="wb-page-head"><h2>日志</h2><p>本机浏览器 localStorage 记录，最多 200 条，不上传</p></div>';
    html += '<div class="wb-card"><div class="wb-card-title">最近操作</div>' +
      (logs.length ? '<ul class="wb-log-list">' + logs.map(function (l) { return '<li><span class="t">' + esc(l.at) + '</span><span>' + esc(l.text) + '</span></li>'; }).join('') + '</ul>'
        : '<p class="wb-muted">暂无记录。导入预览、导出 CSV、AI 调用会记在这里。</p>') + '</div>';
    return html;
  }

  // ------------------------------------------------------------------ 页面：批处理
  function batchHTML() {
    return '<div class="wb-page-head"><h2>批处理</h2><p>批量执行队列</p></div>' +
      '<div class="wb-card"><div class="wb-placeholder">批处理尚未接入（留作后续）：批量导入、批量导出、批量调用 AI 助手。</div></div>';
  }

  // ------------------------------------------------------------------ 工具：列与数据（只读）
  function colsMeta() { return (TABLE.columns || []).map(function (c) { return { key: c.key, label: c.label || c.key }; }); }
  function colKeys() { return (TABLE.columns || []).map(function (c) { return c.key; }); }
  function colByKey(k) { var a = TABLE.columns || []; for (var i = 0; i < a.length; i++) { if (a[i].key === k) return a[i]; } return null; }
  function colLabel(k) { var c = colByKey(k); return c ? (c.label || c.key) : String(k); }
  function toolError(msg) { return { ok: false, error: String(msg) }; }
  function findHits(mc, mv) {
    var rows = TABLE.rows || [], out = [];
    if (!colByKey(mc)) return out;
    var want = String(mv == null ? '' : mv);
    rows.forEach(function (r, i) { if (String(r[mc] == null ? '' : r[mc]) === want) out.push({ row: r, idx: i }); });
    return out;
  }

  function executeRead(name, args) {
    if (name === 'get_workbench_info') {
      return {
        ok: true, name: WB.name || '', subtitle: WB.subtitle || '',
        modules: MODULES.map(function (m) { return (META[m] || {}).label || m; }),
        tableName: TABLE.name || '', columns: colsMeta(), rowCount: (TABLE.rows || []).length,
        permission: PERMISSION || 'read', permissionLabel: PERM[PERMISSION] || '只读问答',
        canWrite: PERMISSION !== 'read', writeNeedsConfirm: PERMISSION === 'confirm'
      };
    }
    if (name === 'query_table') {
      var cols = colKeys(), rows = TABLE.rows || [];
      var q = String(args.query == null ? '' : args.query).trim().toLowerCase();
      var view = rows.filter(function (r) {
        if (!q) return true;
        return cols.some(function (k) { return String(r[k] == null ? '' : r[k]).toLowerCase().indexOf(q) >= 0; });
      });
      var sortBy = args.sort_by;
      if (sortBy && cols.indexOf(sortBy) < 0) return toolError('sort_by 不是合法列 key，可用：' + cols.join(', '));
      if (sortBy) {
        var dir = args.ascending === false ? -1 : 1;
        view = view.slice().sort(function (a, b) {
          var av = a[sortBy], bv = b[sortBy];
          var an = (typeof av === 'number') || (typeof av === 'string' && av.trim() !== '' && !isNaN(Number(av)));
          var bn = (typeof bv === 'number') || (typeof bv === 'string' && bv.trim() !== '' && !isNaN(Number(bv)));
          if (an && bn) return (Number(av) - Number(bv)) * dir;
          return String(av == null ? '' : av).localeCompare(String(bv == null ? '' : bv), 'zh') * dir;
        });
      }
      var limit = parseInt(args.limit, 10);
      if (!(limit > 0)) limit = 20;
      if (limit > 50) limit = 50;
      var out = view.slice(0, limit).map(function (r) {
        var o = {};
        cols.forEach(function (k) { o[k] = r[k] == null ? '' : r[k]; });
        return o;
      });
      return { ok: true, total: rows.length, matched: view.length, returned: out.length, columns: colsMeta(), rows: out };
    }
    return toolError('未知的只读工具：' + name);
  }

  // ------------------------------------------------------------------ 工具：写操作（先校验，执行与落盘由 applyWritesAtomically 统一负责）
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function cellError(k, v) {
    if (typeof v !== 'string') return '列「' + colLabel(k) + '」的值必须是字符串';
    if (v.length > MAX_CELL) return '列「' + colLabel(k) + '」的值超过 ' + MAX_CELL + ' 个字符';
    return null;
  }
  function validateWrite(name, args) {
    if (!args || typeof args !== 'object' || Array.isArray(args)) return '工具参数必须是一个 JSON 对象';
    var cols = colKeys(), rows = TABLE.rows || [], idKey = cols[0];
    if (!cols.length) return '当前表格没有任何列，无法写入';
    if (name === 'add_table_row') {
      var unknown = Object.keys(args).filter(function (k) { return cols.indexOf(k) < 0; });
      if (unknown.length) return '有未知列：' + unknown.join('、') + '。可用列：' + cols.join(', ');
      for (var ai = 0; ai < cols.length; ai++) {
        if (own(args, cols[ai])) { var ce = cellError(cols[ai], args[cols[ai]]); if (ce) return ce; }
      }
      var hasVal = cols.some(function (k) { return typeof args[k] === 'string' && args[k].trim() !== ''; });
      if (!hasVal) return '新增行没有任何列值';
      var idv = own(args, idKey) ? args[idKey] : '';
      if (typeof idv !== 'string' || !idv.trim()) return '标识列「' + colLabel(idKey) + '」不能为空';
      if (rows.some(function (r) { return String(r[idKey] == null ? '' : r[idKey]) === idv; })) return '标识列「' + colLabel(idKey) + '」的值已存在：' + idv;
      return null;
    }
    if (name === 'update_table_row' || name === 'delete_table_row') {
      var mc = args.match_column;
      if (typeof mc !== 'string' || cols.indexOf(mc) < 0) return 'match_column 不是合法列 key，可用：' + cols.join(', ');
      if (!own(args, 'match_value') || typeof args.match_value !== 'string') return 'match_value 必填且必须是字符串';
      if (args.match_value.length > MAX_CELL) return 'match_value 超过 ' + MAX_CELL + ' 个字符';
      var hits = findHits(mc, args.match_value);
      if (!hits.length) return '没有找到「' + colLabel(mc) + '」等于 ' + String(args.match_value == null ? '' : args.match_value) + ' 的行';
      if (hits.length > 1) return '「' + colLabel(mc) + '」等于 ' + String(args.match_value) + ' 匹配到 ' + hits.length + ' 行，无法唯一确定要操作哪一行';
      if (name === 'delete_table_row') return null;
      var ch = args.changes;
      if (!ch || typeof ch !== 'object' || Array.isArray(ch)) return 'changes 必须是一个对象';
      var ks = Object.keys(ch);
      if (!ks.length) return 'changes 为空，没有要修改的列';
      var bad = ks.filter(function (k) { return cols.indexOf(k) < 0; });
      if (bad.length) return 'changes 里有未知列：' + bad.join('、') + '。可用列：' + cols.join(', ');
      for (var ci = 0; ci < ks.length; ci++) { var ce2 = cellError(ks[ci], ch[ks[ci]]); if (ce2) return ce2; }
      var old = hits[0].row, oldId = String(old[idKey] == null ? '' : old[idKey]);
      var nextId = own(ch, idKey) ? ch[idKey] : oldId;
      if (typeof nextId !== 'string' || !nextId.trim()) return '标识列「' + colLabel(idKey) + '」不能为空';
      if (nextId !== oldId && rows.some(function (r, i) { return i !== hits[0].idx && String(r[idKey] == null ? '' : r[idKey]) === nextId; })) return '修改后标识列「' + colLabel(idKey) + '」会与已有行重复：' + nextId;
      return null;
    }
    return '未知的写工具：' + name;
  }

  function describeWrite(name, args) {
    var cols = TABLE.columns || [];
    if (name === 'add_table_row') {
      var parts = cols.filter(function (c) { return args[c.key] !== undefined && args[c.key] !== null && String(args[c.key]) !== ''; }).map(function (c) { return (c.label || c.key) + '=' + String(args[c.key]); });
      return '新增一行：' + (parts.length ? parts.join('；') : '（空）');
    }
    if (name === 'update_table_row') {
      var hits = findHits(args.match_column, args.match_value), old = hits.length ? hits[0].row : null;
      var ch = (args.changes && typeof args.changes === 'object') ? args.changes : {};
      var segs = Object.keys(ch).map(function (k) {
        var oldVal = old ? String(old[k] == null ? '' : old[k]) : null;
        return colLabel(k) + (oldVal === null ? '=' : '：' + oldVal + ' → ') + String(ch[k] == null ? '' : ch[k]);
      });
      return '修改「' + colLabel(args.match_column) + '」=' + String(args.match_value == null ? '' : args.match_value) + ' 的行：' + (segs.length ? segs.join('；') : '（无改动）');
    }
    if (name === 'delete_table_row') {
      var hit = findHits(args.match_column, args.match_value);
      var desc = hit.length ? cols.slice(0, 4).map(function (c) { return (c.label || c.key) + '=' + String(hit[0].row[c.key] == null ? '' : hit[0].row[c.key]); }).join('，') : '';
      return '删除「' + colLabel(args.match_column) + '」=' + String(args.match_value == null ? '' : args.match_value) + ' 的一行' + (desc ? '（' + desc + '）' : '');
    }
    return name;
  }

  function executeWrite(name, args) {
    var err = validateWrite(name, args);
    if (err) return toolError(err);
    var rows = TABLE.rows || [], cols = colKeys(), idKey = cols[0];
    if (name === 'add_table_row') {
      var row = {};
      cols.forEach(function (k) { row[k] = args[k] == null ? '' : String(args[k]); });
      rows.push(row);
      return { ok: true, action: 'add', idKey: idKey, id: row[idKey], total: rows.length };
    }
    if (name === 'update_table_row') {
      var hit = findHits(args.match_column, args.match_value)[0], old = hit.row, next = {};
      cols.forEach(function (k) { next[k] = old[k] == null ? '' : String(old[k]); });
      var changed = false;
      Object.keys(args.changes).forEach(function (k) { var nv = args.changes[k] == null ? '' : String(args.changes[k]); if (next[k] !== nv) changed = true; next[k] = nv; });
      rows[hit.idx] = next;
      return { ok: true, action: 'update', changed: changed, idKey: idKey, id: next[idKey], total: rows.length };
    }
    if (name === 'delete_table_row') {
      var h = findHits(args.match_column, args.match_value)[0], removed = rows.splice(h.idx, 1)[0];
      return { ok: true, action: 'delete', removed: { idKey: idKey, id: String(removed[idKey] == null ? '' : removed[idKey]) }, total: rows.length };
    }
    return toolError('未知的写工具：' + name);
  }

  function applyWritesLocked(writes) {
    refreshTableFromStorage();
    var backup = (TABLE.rows || []).map(function (r) { return Object.assign({}, r); });
    var raw = writes.map(function (w) {
      try { return executeWrite(w.name, w.args); } catch (e) { return toolError(String(e && e.message ? e.message : e)); }
    });
    var failed = raw.some(function (r) { return !r.ok; });
    if (failed) { TABLE.rows = backup; return { ok: false, rolledBack: true, raw: raw }; }
    var saved = saveLocalRows();
    if (!saved.ok) {
      // 持久化失败也是事务失败：内存态回滚到本次执行前，工具结果明确报失败，不显示已写入。
      TABLE.rows = backup;
      var why = saved.reason === 'conflict'
        ? '保存失败：数据已在其他页面更新，请刷新后再试，本批修改未生效'
        : (saved.reason === 'stale' ? '保存失败：此页面已过期，工作台已重新生成，请刷新后再试，本批修改未生效' : '保存失败，本批修改未生效');
      raw.forEach(function (r) { if (r.ok) { r.ok = false; r.error = why; r.rolledBack = true; r.saved = false; } });
      return { ok: false, rolledBack: true, saved: false, raw: raw, error: why };
    }
    raw.forEach(function (r) { if (r.ok) r.saved = true; });
    return { ok: true, rolledBack: false, raw: raw, saved: true };
  }
  function applyWritesAtomically(writes) {
    return withTableLock(function () { return applyWritesLocked(writes); });
  }

  // ------------------------------------------------------------------ 工具：OpenAI 兼容的 tools 定义与提示
  function toolDefs() {
    var cols = TABLE.columns || [], ks = colKeys();
    var valueProps = {};
    cols.forEach(function (c) { valueProps[c.key] = { type: 'string', maxLength: MAX_CELL, description: c.label || c.key }; });
    var defs = [
      { type: 'function', function: { name: 'get_workbench_info', description: '读取当前工作台概况：名称、启用的模块、表格名称与列（key 与中文标注）、当前行数、AI 权限档。', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
      { type: 'function', function: { name: 'query_table', description: '只读查询当前工作台表格的真实数据。可按关键字过滤、按列排序并限制返回条数（默认 20，最多 50）。回答统计或列出记录前必须先查询。', parameters: { type: 'object', properties: {
        query: { type: 'string', description: '可选：不区分大小写的子串，任意列包含它才算匹配；空字符串表示不过滤' },
        sort_by: { type: 'string', enum: ks, description: '可选：按这列的 key 排序' },
        ascending: { type: 'boolean', description: '是否升序，默认 true' },
        limit: { type: 'integer', description: '最多返回多少行，1 到 50，默认 20' }
      }, additionalProperties: false } } }
    ];
    if (PERMISSION === 'read') return defs;
    defs.push({ type: 'function', function: { name: 'add_table_row', description: '写操作：向表格新增一行。直接传每一列的值，键是列 key，值是字符串；未给的列填空字符串。第一列是标识列，不能与已有行的值重复。', parameters: { type: 'object', properties: valueProps, additionalProperties: false } } });
    defs.push({ type: 'function', function: { name: 'update_table_row', description: '写操作：按某一列精确匹配唯一一行并修改指定列。必须保证 match_column 等于 match_value 的行恰好一行；changes 里只放要修改的列（键是列 key，值是新字符串）。', parameters: { type: 'object', properties: {
      match_column: { type: 'string', enum: ks, description: '用来定位行的列 key' },
      match_value: { type: 'string', description: '该列当前的完整值' },
      changes: { type: 'object', properties: valueProps, additionalProperties: false, description: '要修改的列及新值' }
    }, required: ['match_column', 'match_value', 'changes'], additionalProperties: false } } });
    defs.push({ type: 'function', function: { name: 'delete_table_row', description: '写操作：按某一列精确匹配唯一一行后删除该行。必须恰好匹配一行。', parameters: { type: 'object', properties: {
      match_column: { type: 'string', enum: ks, description: '用来定位行的列 key' },
      match_value: { type: 'string', description: '该列当前的完整值' }
    }, required: ['match_column', 'match_value'], additionalProperties: false } } });
    return defs;
  }

  function aiGuide() {
    var base = '你在这个工作台里有一个可调用的工具集，数据来自当前工作台的本机表格（列 key 与中文标注见 query_table / get_workbench_info）。凡涉及具体记录、行数、统计、查找或改动，必须先调用工具拿到真实结果；不要编造数据行、编号或统计数字。回答使用中文，简洁、可执行。';
    if (PERMISSION === 'read') return base + ' 当前权限档是「只读问答」：你只能调用只读工具，不能新增、修改或删除数据。若用户要求改数据，如实说明当前是只读档、无法写入，并建议回工坊重新生成并选择确认或写入档；绝不要声称已经改动。';
    if (PERMISSION === 'confirm') return base + ' 当前权限档是「可提议操作（写前确认）」：需要改表格时调用对应的写工具，写工具不会立刻执行，而是返回「等待用户确认」的提议卡片。调用写工具后不要先说已经写入或已经完成；等待工具返回用户的确认结果——只有返回 ok:true 才说明用户确认并已执行，ok:false 且 error 提到取消时如实说用户取消了、没有改动；error 提到回滚时如实说执行失败、整批未改动。一轮可以同时提议多条写入，它们会作为一个批次一起由用户确认或取消。';
    return base + ' 当前权限档是「可直接写入」：需要改表格时可直接调用写工具；工具返回 ok:true 后才能说已改动，并在回复里说明具体改了哪一行或哪些列；返回 ok:false 时如实说明失败原因，数据没有变化。';
  }

  function toolNamesForPrompt() {
    var names = READ_TOOLS.slice();
    if (PERMISSION !== 'read') names = names.concat(WRITE_TOOLS);
    return names.join('、');
  }

  // ------------------------------------------------------------------ 页面：AI 助手（独立页 / 右侧常驻共用同一套消息与工具循环）
  function proposalHTML(m) {
    var pending = m.status === 'pending';
    var badge = pending ? '待确认' : (m.status === 'done' ? '已执行' : (m.status === 'cancelled' ? '已取消' : '已回滚'));
    var cls = pending ? '' : (m.status === 'done' ? 'done' : 'muted');
    var html = '<div class="wb-msg proposal" data-proposal="' + esc(m.id) + '">' +
      '<div class="wb-propose-title"><span>写操作 · ' + esc(badge) + '</span><span class="wb-propose-badge ' + cls + '">' + esc(PERM[PERMISSION] || '') + '</span></div>' +
      '<ol class="wb-propose-list">' + (m.items || []).map(function (it, i) {
        var tail = '';
        if (it.result && !it.result.ok && m.status === 'failed') tail = ' <span class="wb-propose-err">✗ ' + esc(it.result.error || '失败') + '</span>';
        else if (it.result && it.result.ok && m.status === 'done') tail = ' <span class="wb-propose-ok">✓ 已写入</span>';
        return '<li><span class="wb-propose-op">' + (i + 1) + ' · ' + esc(it.title || it.tool) + '</span>' + esc(it.summary || '') + tail + '</li>';
      }).join('') + '</ol>';
    if (pending) {
      html += '<div class="wb-propose-note">还没有修改任何数据。点「确认执行」才会写入本机浏览器保存；点「取消」则原样不动。</div>' +
        '<div class="wb-propose-actions"><button type="button" class="wb-btn" data-proposal-confirm="' + esc(m.id) + '">确认执行</button>' +
        '<button type="button" class="wb-btn ghost" data-proposal-cancel="' + esc(m.id) + '">取消</button></div>';
    } else {
      var note = m.status === 'done' ? '已确认并执行，改动保存在本机浏览器。' : (m.status === 'cancelled' ? '已取消，未做任何修改。' : '执行失败，整批已回滚，数据没有变化。');
      html += '<div class="wb-propose-note">' + esc(note) + '</div>';
    }
    html += '</div>';
    return html;
  }
  function chatLogHTML() {
    var html = '';
    if (!state.messages.length) {
      var cfg = getAICfg();
      html += '<div class="wb-chat-empty">' + (AI_ON
        ? (cfg.key ? '有什么要问的，直接发。模型：' + esc(cfg.model) + '。可以让我查询表格；' + (PERMISSION === 'read' ? '当前只读，不能改数据。' : '改数据前' + (PERMISSION === 'confirm' ? '会先给你确认卡。' : '会直接写入并记日志。')) : '还没有填写 API Key。到「设置」页填好并保存，再回到这里发消息。')
        : 'AI 助手未启用。') + '</div>';
    } else {
      html += state.messages.map(function (m) {
        if (m.role === 'proposal') return proposalHTML(m);
        if (m.role === 'user') return '<div class="wb-msg user">' + esc(m.content) + '</div>';
        if (m.role === 'assistant') return m.content ? '<div class="wb-msg assistant">' + esc(m.content) + '</div>' : '';
        return '';
      }).join('');
      if (state.busy) html += '<div class="wb-msg assistant">…思考中</div>';
    }
    return html;
  }
  function chatFormHTML() {
    var locked = !!state.pending;
    var dis = state.busy || locked || STALE_PAGE;
    var ph = STALE_PAGE ? '此页面已过期，请刷新后再操作' : (locked ? '请先确认或取消上面的写操作' : '输入消息，Enter 发送，Shift+Enter 换行');
    return '<form class="wb-chat-form" id="wb-chat-form"><textarea id="wb-chat-input" placeholder="' + ph + '"' + (dis ? ' disabled' : '') + '></textarea>' +
      '<button type="submit" class="wb-btn"' + (dis ? ' disabled' : '') + '>' + (state.busy ? '…' : '发送') + '</button></form>';
  }
  function chatNoteText() {
    var cfg = getAICfg();
    var mode = PERMISSION === 'read' ? '只读：AI 只能查表' : (PERMISSION === 'confirm' ? '可调用表格工具 · 写入先确认' : '可调用表格工具 · 可直接写入');
    return '模型：' + esc(cfg.model) + ' · Key 存本机浏览器 · ' + mode;
  }
  function aiPageHTML() {
    var html = '<div class="wb-page-head"><h2>AI 助手</h2><p>可调用工作台内工具（表格查询' + (PERMISSION === 'read' ? '' : '、写入') + '），权限档：' + esc(PERM[PERMISSION] || '只读问答') + '</p></div>';
    html += '<div class="wb-card wb-chat-page" style="padding:0"><div class="wb-chat-log" id="wb-chat-log">' + chatLogHTML() + '</div>' + chatFormHTML() +
      '<div class="wb-chat-note">' + chatNoteText() + '</div></div>';
    return html;
  }
  function dockHTML() {
    return '<aside class="wb-dock"><div class="wb-dock-head"><h3>✦ AI 问答台</h3><span class="wb-chip">' + esc(PERM[PERMISSION] || '只读问答') + '</span></div>' +
      '<div class="wb-chat-log" id="wb-chat-log">' + chatLogHTML() + '</div>' + chatFormHTML() +
      '<div class="wb-chat-note">' + chatNoteText() + '</div></aside>';
  }
  function focusChat() { var i = document.getElementById('wb-chat-input'); if (i && !i.disabled) i.focus(); }

  function apiMessages() {
    var out = [];
    state.messages.forEach(function (m) {
      if (m.role === 'user') out.push({ role: 'user', content: m.content });
      else if (m.role === 'assistant') {
        if (m.tool_calls && m.tool_calls.length) out.push({ role: 'assistant', content: m.content ? m.content : null, tool_calls: m.tool_calls });
        else if (m.content) out.push({ role: 'assistant', content: m.content });
      } else if (m.role === 'tool') out.push({ role: 'tool', tool_call_id: m.tool_call_id, content: String(m.content == null ? '' : m.content) });
    });
    return out;
  }

  async function callModel(cfg) {
    if (!AI_ON) return;
    for (var round = 0; round < MAX_ROUNDS; round++) {
      var msgs = [{ role: 'system', content: cfg.systemPrompt }, { role: 'system', content: aiGuide() }].concat(apiMessages());
      var res = await fetch(cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify({ model: cfg.model, messages: msgs, temperature: cfg.temperature, max_tokens: cfg.maxTokens, tools: toolDefs() })
      });
      var t = await res.text();
      var j = null; try { j = JSON.parse(t); } catch (e) { /* 非 JSON 响应 */ }
      if (!res.ok) { var em = j && j.error && j.error.message ? j.error.message : ('HTTP ' + res.status); throw new Error(em); }
      var msg = j && j.choices && j.choices[0] && j.choices[0].message;
      if (!msg) throw new Error('响应里没有 choices[0].message');
      var rawCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];

      if (rawCalls.length) {
        var calls = rawCalls.map(function (tc, i) {
          var fn = (tc && tc.function) || {};
          var argsText = typeof fn.arguments === 'string' ? fn.arguments : JSON.stringify(fn.arguments == null ? {} : fn.arguments);
          return { id: (tc && tc.id) || ('call_' + Date.now() + '_' + round + '_' + i), type: 'function', function: { name: String(fn.name || ''), arguments: argsText } };
        });
        state.messages.push({ role: 'assistant', content: msg.content == null ? '' : String(msg.content), tool_calls: calls });
        var writes = [];
        for (var i = 0; i < calls.length; i++) {
          var call = calls[i], name = call.function.name, parsed = null, badArgs = false;
          try { parsed = JSON.parse(call.function.arguments || '{}'); } catch (e) { parsed = null; }
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) badArgs = true;
          if (READ_TOOLS.indexOf(name) >= 0) {
            var rr;
            if (badArgs) rr = toolError('工具参数必须是一个 JSON 对象');
            else { try { rr = executeRead(name, parsed); } catch (e) { rr = toolError(String(e && e.message ? e.message : e)); } }
            state.messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(rr) });
          } else if (WRITE_TOOLS.indexOf(name) >= 0) {
            if (PERMISSION === 'read') {
              state.messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(toolError('当前是「只读问答」权限档，禁止写操作；数据没有变化')) });
              continue;
            }
            if (badArgs) { state.messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(toolError('工具参数必须是一个 JSON 对象')) }); continue; }
            var verr = validateWrite(name, parsed);
            if (verr) { state.messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(toolError(verr)) }); continue; }
            writes.push({ id: call.id, name: name, args: parsed, summary: describeWrite(name, parsed) });
          } else {
            state.messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(toolError('未知工具：' + name + '。可用工具：' + toolNamesForPrompt())) });
          }
        }
        if (writes.length) {
          if (PERMISSION === 'confirm') {
            var uiMsg = { role: 'proposal', id: 'p' + (++state.seq), status: 'pending', items: writes.map(function (w) { return { tool: w.name, title: WRITE_TITLES[w.name] || w.name, summary: w.summary }; }) };
            state.messages.push(uiMsg);
            state.pending = { id: uiMsg.id, ui: uiMsg, writes: writes };
            if (AI.logCalls !== false) logAction('AI 提议写操作 · 待确认（' + writes.length + ' 项）');
            return;
          }
          // 可直接写入：把同一轮的写调用当成一个原子批次执行。
          var applied = await applyWritesAtomically(writes);
          for (var wi = 0; wi < writes.length; wi++) {
            var w = writes[wi], r = applied.raw[wi], content;
            if (!applied.ok) {
              content = { ok: false, error: '同一批写操作中有失败，已整批回滚，未修改任何数据' + (r.ok ? '' : '。本项原因：' + r.error) };
            } else content = r;
            state.messages.push({ role: 'tool', tool_call_id: w.id, content: JSON.stringify(content) });
            if (applied.ok && r.ok) logAction('AI 写入：' + w.summary);
          }
          if (!applied.ok) logAction('AI 写操作整批回滚（' + writes.length + ' 项）');
        }
        continue;
      }

      var contentText = msg.content == null ? '' : String(msg.content);
      if (!contentText.trim()) throw new Error('响应里没有 choices[0].message.content');
      state.messages.push({ role: 'assistant', content: contentText });
      if (AI.logCalls !== false) logAction('AI 调用成功 · ' + cfg.model);
      return;
    }
    state.messages.push({ role: 'assistant', content: '工具调用超过 ' + MAX_ROUNDS + ' 轮上限，已停止。' });
    if (AI.logCalls !== false) logAction('AI 调用停止 · 工具轮数上限');
  }

  function repairDanglingToolCalls(reason) {
    for (var i = state.messages.length - 1; i >= 0; i--) {
      var m = state.messages[i];
      if (m.role === 'assistant' && m.tool_calls && m.tool_calls.length) {
        var rest = state.messages.slice(i + 1);
        m.tool_calls.forEach(function (tc) {
          var has = rest.some(function (x) { return x.role === 'tool' && x.tool_call_id === tc.id; });
          if (!has) state.messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ ok: false, error: reason }) });
        });
        break;
      }
      if (m.role === 'tool' || m.role === 'proposal') continue;
      break;
    }
  }
  function handleAIError(err) {
    var m = err && err.message ? err.message : String(err);
    repairDanglingToolCalls('请求中断：' + m);
    state.messages.push({ role: 'assistant', content: '请求失败：' + m + '\n（模型服务需支持 OpenAI 兼容的 tools 工具调用；也可能受跨域、网络或额度限制）' });
    if (AI.logCalls !== false) logAction('AI 调用失败 · ' + m);
  }

  async function resolvePending(id, approve) {
    var p = state.pending;
    if (!p || p.id !== id || p.ui.status !== 'pending' || state.busy) return;
    state.busy = true;
    var results;
    if (!approve) {
      results = p.writes.map(function () { return { ok: false, error: '用户已取消，未执行' }; });
      p.ui.status = 'cancelled';
      logAction('AI 写操作已取消（' + p.writes.length + ' 项）');
    } else {
      var applied = await applyWritesAtomically(p.writes);
      if (applied.ok) {
        p.ui.status = 'done';
        results = applied.raw;
        logAction('AI 写操作已确认执行（' + p.writes.length + ' 项）');
        p.writes.forEach(function (w, i) { if (results[i] && results[i].ok) logAction('AI 写入：' + w.summary); });
      } else {
        p.ui.status = 'failed';
        results = applied.raw.map(function (r) { return Object.assign({}, r, { ok: false, error: '同一批写操作中有失败，已整批回滚，未修改任何数据' + (r.ok ? '' : '。本项原因：' + (r.error || '失败')) }); });
        logAction('AI 写操作整批回滚（' + p.writes.length + ' 项）');
      }
    }
    p.ui.items.forEach(function (it, i) { it.result = results[i]; });
    p.writes.forEach(function (w, i) { state.messages.push({ role: 'tool', tool_call_id: w.id, content: JSON.stringify(results[i]) }); });
    state.pending = null;
    render();
    var cfg = getAICfg();
    callModel(cfg).catch(handleAIError).then(function () { state.busy = false; render(); focusChat(); });
  }

  function sendChat() {
    var input = document.getElementById('wb-chat-input');
    if (!AI_ON || !input || state.busy || state.pending || STALE_PAGE) return;
    var text = input.value.trim();
    if (!text) return;
    state.messages.push({ role: 'user', content: text });
    var cfg = getAICfg();
    if (!cfg.key) {
      state.messages.push({ role: 'assistant', content: '还没有填写 API Key。请到「设置」页填入并保存后再发一次。' });
      render(); focusChat(); return;
    }
    state.busy = true;
    render(); focusChat();
    callModel(cfg).catch(handleAIError).then(function () { state.busy = false; render(); focusChat(); });
  }

  // ------------------------------------------------------------------ 渲染与事件
  function renderPage() {
    switch (state.page) {
      case 'overview': return overviewHTML();
      case 'table': return tableHTML();
      case 'import': return importHTML();
      case 'report': return reportHTML();
      case 'settings': return settingsHTML();
      case 'audit': return auditHTML();
      case 'batch': return batchHTML();
      case 'ai': return aiPageHTML();
      default: return '<div class="wb-placeholder">模块 ' + esc(state.page) + ' 尚未接入</div>';
    }
  }
  function render() {
    var nav = navIds();
    if (nav.indexOf(state.page) < 0) state.page = nav[0] || 'overview';
    var hasDock = AI_ON && AI.dock === 'right' && MODULES.indexOf('ai') >= 0;
    var chip = state.page === 'ai' ? 'AI 助手' : ((META[state.page] || {}).label || state.page);
    var html = '<div class="wb-shell"><header class="wb-top"><div class="wb-brand"><div class="wb-mark">' + esc(firstChar(WB.name)) + '</div>' +
      '<div><h1>' + esc(WB.name || '工作台') + '</h1>' + (WB.subtitle ? '<p>' + esc(WB.subtitle) + '</p>' : '') + '</div></div>' +
      '<span class="wb-top-chip">' + esc(chip) + '</span></header>';
    if (STALE_PAGE) html += '<div class="wb-stale-banner">此页面已过期：工作台已在其他页面更新或重新生成。请刷新页面后再继续操作（本页不再写入）。</div>';
    html += '<div class="wb-body"><nav class="wb-nav"><div class="wb-nav-cap">功能</div>' + nav.map(function (id) {
      var m = META[id] || { label: id, ico: '•' };
      return '<button type="button" class="' + (id === state.page ? 'on' : '') + '" data-nav="' + esc(id) + '"><span class="ico">' + m.ico + '</span>' + esc(m.label) + '</button>';
    }).join('') + '</nav><main class="wb-main">' + renderPage() + '</main>' + (hasDock ? dockHTML() : '') + '</div>';
    html += '<footer class="wb-foot"><span>' + esc(WB.name || '') + ' · 由工作台工坊生成</span><span>' + esc(WB.version || '') + ' · AI 工具版</span></footer></div>';
    app.innerHTML = html;
    bind();
    var logEl = document.getElementById('wb-chat-log');
    if (logEl) logEl.scrollTop = logEl.scrollHeight;
  }

  function bind() {
    Array.prototype.forEach.call(app.querySelectorAll('[data-nav]'), function (b) {
      b.addEventListener('click', function () { state.page = b.getAttribute('data-nav'); render(); });
    });
    Array.prototype.forEach.call(app.querySelectorAll('[data-proposal-confirm]'), function (b) {
      b.addEventListener('click', function () { resolvePending(b.getAttribute('data-proposal-confirm'), true); });
    });
    Array.prototype.forEach.call(app.querySelectorAll('[data-proposal-cancel]'), function (b) {
      b.addEventListener('click', function () { resolvePending(b.getAttribute('data-proposal-cancel'), false); });
    });
    var q = document.getElementById('wb-q');
    if (q) q.addEventListener('input', function () {
      state.query = q.value; render();
      var qi = document.getElementById('wb-q');
      if (qi) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (e) { /* search 类型不支持光标定位时忽略 */ } }
    });
    Array.prototype.forEach.call(app.querySelectorAll('th[data-sort]'), function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-sort');
        if (state.sortKey === k) state.sortAsc = !state.sortAsc; else { state.sortKey = k; state.sortAsc = true; }
        render();
      });
    });
    var file = document.getElementById('wb-file');
    if (file) file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var parsed = parseCSV(String(reader.result || ''));
        if (!parsed.header.length) { state.imported = { name: f.name, header: ['（空文件）'], rows: [], note: '没有解析到任何内容' }; }
        else {
          var note = parsed.header.length === (TABLE.columns || []).length ? '' : ('与示例表列数 ' + (TABLE.columns || []).length + ' 不同');
          state.imported = { name: f.name, header: parsed.header, rows: parsed.rows, note: note };
          logAction('导入预览：' + f.name + '（' + parsed.rows.length + ' 行 × ' + parsed.header.length + ' 列）');
        }
        render();
      };
      reader.onerror = function () { state.imported = { name: f.name, header: ['（读取失败）'], rows: [], note: '浏览器读取文件出错' }; render(); };
      reader.readAsText(f, 'utf-8');
    });
    var exp = document.getElementById('wb-export');
    if (exp) exp.addEventListener('click', exportCSV);
    var save = document.getElementById('wb-ai-save');
    if (save) save.addEventListener('click', saveAISettings);
    var clr = document.getElementById('wb-ai-clear');
    if (clr) clr.addEventListener('click', clearAIKey);
    var form = document.getElementById('wb-chat-form');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); sendChat(); });
    var input = document.getElementById('wb-chat-input');
    if (input) input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendChat(); }
    });
  }

  // 同源其它标签页写入后同步内存与修订号；若对方是更新的生成（重新生成），本页只读并提示刷新。
  window.addEventListener('storage', function (e) {
    if (e.key !== K_TABLE || !e.newValue) return;
    try {
      var o = JSON.parse(e.newValue);
      if (!o || typeof o.at !== 'string' || !Array.isArray(o.rows)) return;
      if (o.at !== CUR_AT) {
        if (o.at > CUR_AT) { STALE_PAGE = true; render(); }
        return;
      }
      TABLE.rows = o.rows.filter(function (r) { return r && typeof r === 'object'; });
      TABLE_REV = (typeof o.revision === 'number' && isFinite(o.revision) && o.revision >= 0) ? o.revision : 0;
      render();
    } catch (_e) { /* 忽略无法解析的存储事件 */ }
  });
  window.addEventListener('beforeunload', function (e) {
    if (state.busy || state.pending) { e.preventDefault(); e.returnValue = ''; return ''; }
  });

  // ------------------------------------------------------------------ 启动
  var nav = navIds();
  state.page = nav[0] || 'overview';
  render();
})();

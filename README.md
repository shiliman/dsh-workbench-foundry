# 工作台工坊 · dsh-workbench-foundry（v0.2.0 · AI 工具版）

在 DSH 右侧栏打开「工作台工坊」：选功能模块、配色预设、勾不勾 AI 助手 → 左边选项、中间实时示意预览 → 点「生成工作台」，在本机目录里落一个能独立打开运行的骨架工作台。生成出来的 AI 问答台能调用工作台自己的表格工具：查询直接查，写入按权限档决定是拦下、先出确认卡、还是直接写入。

> 面向 DSH 的本地 Cordis bundle，**不是 DeepSeek 官方插件**，也没有发布到 npm。在 Windows + DSH `0.4.0-rc.1` 桌面版 + Node ≥22 真机验收；`package.json` 声明 `dsh >=0.3.0-rc.4`、`node >=22`，更旧版本与 Linux/macOS 未验证。

![工作台工坊生成的审批台账，AI 提议新增一行后先出确认卡](screenshots/03-confirm-card.png)

## 装之前先看：默认值与边界

### 哪些默认值是作者个人的

- **没有预置个人数据**：模板、示例表格、演示位号、审批单号、人名「张工/李工」全部是虚构样例；生成物不含账号、Cookie、API Key 或作者本机路径。
- **默认输出目录**：`<DSH_HOME>/workbench-foundry/workbenches`；未设置 `DSH_HOME` 时是 `<用户主目录>/.dsh/workbench-foundry/workbenches`（Windows 即 `%USERPROFILE%\.dsh\workbench-foundry\workbenches`）。想换位置：在 `cordis.patch.yml` 的 `config.outRoot` 填一个你拥有的绝对路径，例如 `D:/workbench-output`；不写 `config.outRoot` 就用上面的默认目录。
- **默认主题**：新建空白蓝图用「瓷青」（绿松石 + 米白底），工作台名称默认「我的工作台」，界面文案中文。可在面板里改名称、说明、主题与模块；出厂默认在 `lib/catalog.mjs` 的 `defaultBlueprint()`、`TEMPLATES`、`THEMES`。
- **默认 AI 设置**：默认关闭 AI 助手；勾选后默认 `provider=deepseek`、`model=deepseek-chat`、`baseUrl=https://api.deepseek.com`、权限档 `confirm`（写前确认）、右侧常驻 dock、记录调用日志。这些都是可改的默认值，插件不附带 Key、不共享作者账号；不接云端模型也能用全部非 AI 功能。

### 它做不到什么

- **只是工作台骨架**：总览、表格搜索/排序、CSV 导出、日志、AI 工具调用是真的；导入只解析预览不写回，批处理是占位，没有 Excel/PDF 导出模板，没有打 exe/zip。
- **AI 真实大模型行为未做付费实测**：自动化测试用本地脚本化模型与 Edge，验证的是客户端的工具定义/执行/回传、三档权限隔离、确认/取消、回滚、跨标签页与持久化链路。真实模型会不会稳定调对工具取决于模型本身；所选服务必须支持 OpenAI 兼容 `tools`（function calling）和多轮 `role:"tool"`，否则会报错（不会假装成功）。浏览器直连还会受服务端 CORS 与账户额度限制。
- **AI 只碰它自己的 5 个表格工具**：不调用 DSH、MCP、终端、文件系统或网络上的其它服务；它只能读/改当前工作台浏览器内的表格副本。
- **权限档约束的是运行时行为，不是防篡改的安全边界**：静态 `workbench.json`/`index.html` 里的人可改；想改权限自己改得动。它防的是模型越权调用，不防用户修改自己的文件。
- **数据只在本机浏览器**：运行时的表格改动与 API Key 存在当前 origin 的 `localStorage`，不写回 `data/sample.json`，不跨浏览器/设备同步；清掉 localhost 存储会回到蓝图示例数据。
- **重新生成会覆盖同名 slug 目录**里的文件；要留旧版本先改工作台名称（slug 由名称哈希生成）。
- **生成物里保留的业务内容都是示例**，不是任何行业的真实业务实现或合规模板。

### 怎么判断装没装上

- 刷新界面（宿主后端首次加载时按提示重启一次）后，右侧栏抽屉里应出现「工作台工坊」卡片/页签，打开后右上角徽标是 `v0.2.0 · AI 工具`。
- 面板能读出四个起步模板（空白起步 / 审批台账 / 数据表工作台 / AI 问答台）与四套配色并显示示意预览。
- 看不到入口：确认 profile 的 `package.json` 依赖与 bundle 名里有 `dsh-workbench-foundry`，且 `cordis.patch.yml` 的 bundle patch 已插入；后端改了没更新时，对 `include:dsh-workbench-foundry` 做一次禁用再启用（或重启 DSH）并刷新渲染层。

## 安装

仓库是本地 Cordis bundle，**没有构建步骤，也没有运行时 npm 依赖**，不需要 npm install 就能装进 DSH。要求 DSH `>=0.3.0-rc.4`（本版在 `0.4.0-rc.1` 桌面版验收）与 Node `>=22`。

```powershell
git clone https://github.com/shiliman/dsh-workbench-foundry.git D:\dsh-plugins\dsh-workbench-foundry
```

1. 克隆到不会随手删掉的位置，例如 `D:\dsh-plugins\dsh-workbench-foundry`。
2. 在 DSH 的插件管理里安装本地包，目标指向克隆下来的目录；或让 DSH 助手调用 `plugin_manager` 的 `install_bundle`，`target` 填该目录绝对路径（包名 `dsh-workbench-foundry`）。
3. 刷新界面（后端首次加载按提示重启一次 DSH），打开右侧栏抽屉 →「工作台工坊」。

开发时若用本地目录 link 安装：改 `client.js` 后重新加载渲染层；改 `index.js` / `lib/*` 等宿主代码后，对 `include:dsh-workbench-foundry` 禁用再启用一次（或重启 DSH），否则运行中的 Node 进程仍用旧模块缓存。

## 怎么用

1. 打开右侧栏「工作台工坊」。
2. 选一个起步模板（空白起步 / 审批台账 / 数据表工作台 / AI 问答台），或直接改下面的选项。
   - **「＋ 加 AI 问答台」不是起步模板**，而是起步模板这一行右边的一个叠加按钮：选好审批台账等任意模板后点它，模板不换、只给当前工作台加一个右侧常驻的 AI 问答台（同时自动带上「设置」页填 Key）；按钮变成「✓ 已加 AI 问答台」，再点一次移除。若把 AI 助手手动改成了独立页，点它会切回右侧常驻。
   - **基本信息**：工作台名称、一句话说明。
   - **功能模块**：总览看板、表格列表、导入向导、报表导出、设置页、审计日志、批处理、AI 助手。勾上 AI 助手会自动带上「设置」（Key 在设置页填）。
   - **AI 助手联动**：服务商（DeepSeek / OpenAI 兼容）、模型名、Base URL、系统提示词、权限档、停靠位置（右侧常驻 / 独立页）、是否记审计日志。权限档三选一：**只读问答**（只给两个只读工具，写请求本地拦截）、**可提议操作（写前确认）**（可提议新增/修改/删除，先出确认卡，点「确认执行」才改，点「取消」原样不动）、**可直接写入**（写工具直接生效并记日志）。
   - **配色预设**：瓷青（默认）、墨夜、素纸、工业蓝。只作用于生成的工作台，工坊面板自己用宿主暗色。
   - **示例数据**：表格名称（随模板带入示例行列）。
3. 面板宽度够（≥860px）时三栏并排；窄了变成「选项 / 预览 / 产物」三个页签。预览是按所选主题色画的**示意**，最终样子以打开的成品为准。
4. 点「生成工作台」→「本次产物」出现目录、文件列表和「打开成品」。
5. 点「打开成品」或「本机已有工作台」里的「打开」→ 在当前 DSH 窗口内弹出全窗口成品舞台（同源 iframe 加载 `/workbench-foundry/view/<slug>/index.html`）。「关闭」或 Esc 返回工坊。**不走 `window.open`**：DSH 桌面宿主会把新窗口请求交给系统默认浏览器，而外部浏览器没有 DSH 会话鉴权，访问该路由只会得到 401。
6. 「保存草稿」把当前选项存到 `<outRoot>/.foundry-draft.json`，下次打开工坊自动带出上次的草稿。

生成出来的是纯静态文件，不依赖工坊或 DSH：

| 文件 | 作用 |
|---|---|
| `index.html` | 入口，内嵌 `window.__WB__` 蓝图 |
| `style.css` | 版式 + 顶部 `:root` 主题变量 |
| `app.js` | 运行时（原生 JS，无依赖） |
| `workbench.json` | 本次生成的完整蓝图（选项、模块、主题、AI 配置） |
| `data/sample.json` | 初始示例表格数据 |
| `README.md` | 成品自己的说明 |

## 成品能做什么（v0.2.0）

- **总览**：模块数、示例数据条数、AI 助手状态与权限档、下一步提示。
- **表格**：搜索、点表头排序、空态提示、隔行底色。
- **导入**：选 CSV → 浏览器本地解析（支持引号包裹的逗号、BOM）→ 预览前 8 行。**不写回**示例数据。
- **报表**：把当前表格（含运行时 AI 写入的改动）导出为带 BOM 的 CSV。
- **设置**：服务商、模型、Base URL、API Key → 只存 `localStorage`（键 `wb:<slug>:apikey` 与 `wb:<slug>:ai`），不写进蓝图、不随生成文件或导出带走。保存 AI 设置需要填 Key；清 Key 后输入框清空。
- **日志**：导入预览、导出 CSV、AI 调用结果、写操作的提议/确认/取消/回滚记在本机 `localStorage`（最多 200 条）。
- **AI 助手 / 侧栏 AI 问答台**：右侧常驻（成品最右边的「✦ AI 问答台」）或独立页；浏览器直接 `POST <baseUrl>/chat/completions`，请求带 OpenAI 兼容 `tools` 定义。没填 Key 时提示去设置页，不发网络请求。
  - **工具面只有 5 个工作台工具**：只读 `get_workbench_info`（名称/模块/列/行数/权限档）与 `query_table`（真实表格数据，可筛选、排序、限条数，最多 50 行）；写 `add_table_row`、`update_table_row`、`delete_table_row`。
  - **工具循环**：模型返回 `tool_calls` → 成品页真的执行工具 → 把每条 `role:"tool"` 结果回传给模型 → 模型再决定继续调工具或给最终回答；单轮对话最多 6 次循环。一次多个 `tool_calls` 逐个执行。回答基于工具返回的真实数据，不是写死的话术。
  - **只读档**：只发两个只读工具定义；就算模型硬调写工具，客户端也在本地拒绝并回「只读问答，禁止写操作」的 tool 错误，不碰表格。
  - **确认档**：同一轮提议的多条写入合成**一张确认卡**，每项写清字段与改前 → 改后；确认前只显示卡片，数据/storage 原样不动，输入框和发送键锁住（必须点「确认执行」或「取消」）。确认后执行并把结果回传模型；取消后把「用户已取消，未执行」回传模型。多条写入**整批原子执行**：中途任一条失败，前面已执行的也回滚，全部 tool 结果报回滚，表格与 storage 保持原样。
  - **写入档**：写工具直接生效；新增行主键不得与已有行重复，修改/删除必须精确匹配唯一一行；结果回传模型。每笔真实写入记日志。无论哪一档，写入只落到本机浏览器 `localStorage`（键 `wb:<slug>:table`，带生成时间戳绑定本次生成），不改磁盘 `data/sample.json`；刷新/重开仍在；重新生成换成新蓝图示例数据。
  - **失败关闭与校验**：权限档缺失/拼错一律按只读；`enabled:false` 即使残留 ai 模块也不渲染助手、不发请求；`enabled:true` 但没勾 ai 模块也不渲染。写入参数严格校验：`match_value` 必填且须为字符串，列值只能是 ≤200 字符的字符串，新增行主键非空且唯一，修改主键不得与其它行冲突；不合格调用直接回 tool 错误，不弹确认卡也不执行。
  - **持久化即事务**：浏览器拒绝写入（配额满/存储禁用等）时内存表格回滚到执行前，确认卡显示已回滚，工具结果 `ok:false, saved:false, rolledBack:true`，绝不显示「已写入」。
  - **多标签页 / 重新生成**：存储记录带递增 `revision` 与生成时间戳；写入经同源互斥（可用时 Web Locks）串行化并重读最新存储；同代多标签页通过 `storage` 事件互相同步，后写不覆盖先写。页面属于已被重新生成的旧版本时显示「此页面已过期」横幅并禁止输入与写入，不覆盖新版本数据。有待确认卡片或请求进行中时刷新会弹浏览器离开确认。
  - **日志**：AI 调用、写操作提议待确认、确认执行、取消、整批回滚、真实写入内容记本机日志（最多 200 条），不随导出或生成文件带走。
- **批处理 / 更多业务模块**：占位。
- **界面截图**：`screenshots/` 是浏览器端到端测试直接截取的生成物页面（全虚构示例数据），不含 DSH 外框或个人环境。其他样例：[总览](screenshots/01-workbench-overview.png) · [只读查询与拒写](screenshots/02-ai-read-query.png) · [整批回滚](screenshots/04-batch-rollback.png)。

## 数据与权限

- 工坊后端只写 `outRoot` 目录（默认 `<DSH_HOME>/workbench-foundry/workbenches`），不碰 profile、不改其它插件；读取生成物按白名单文件。
- 路由：`/workbench-foundry/api/*` 与 `/workbench-foundry/view/<slug>/<file>`，走宿主 webServer 的默认鉴权；静态只放行 `index.html / style.css / app.js / workbench.json / data/sample.json / README.md`，拒绝目录穿越与非法 slug。
- API Key 只在成品页的浏览器 `localStorage`，只发往用户填的 Base URL（`/chat/completions`），不写日志正文、不写回蓝图、不随导出带走。
- 表格运行时数据只在当前页 `localStorage`，AI 写入永远不落盘；生成目录 `data/sample.json` 保持生成时示例数据。
- 成品页没有读取本地文件、执行终端命令、访问其它应用的能力；它只往用户填的 Base URL 发对话请求。AI 的输出仍是模型输出，重要数据请先看确认卡再点确认。
- 测试用的假 Key 字符串（`sk-e2e-…not-a-real-key`）只出现在测试脚本里，不是真实凭据。

## 卸载与回滚

- 在 DSH 插件管理里对 `dsh-workbench-foundry` 禁用或移除 bundle；若用本地 link 安装，再移除 profile `node_modules` 中对应链接并重启 DSH。
- 已生成的工作台在 `outRoot` 里，是独立静态文件，插件卸了也能打开；不要了直接删对应目录；`.foundry-draft.json` 是工坊草稿，可一并删除。
- 插件没有安装服务、驱动、系统注册表项或自启；数据全在上面两处目录与浏览器 localStorage。

## 开发与测试

需要 Node `>=22`。运行时零依赖；只有浏览器 e2e 需要 Playwright 与本机 Microsoft Edge。

```powershell
# 语法检查（零依赖）
node --check index.js; node --check client.js; node --check lib/catalog.mjs; node --check lib/build.js; node --check lib/templates/app.js

# 单元测试：生成器 + 宿主路由/路径安全（零第三方依赖，共 16 条）
node --test test/build.test.mjs test/host.test.mjs

# 浏览器端到端：真实 Edge + Playwright，共 94 条断言
# 在仓库里装了 playwright 可直接跑；否则用 WORKBENCH_WS 指向含 node_modules/playwright 的任意目录
$env:WORKBENCH_WS = "D:\path\to\workspace-with-playwright"
# Edge 不在默认位置时用 $env:EDGE_PATH 覆盖可执行文件路径
node test/e2e.mjs
```

e2e 覆盖：P0 表格/搜索/排序/导出/导入预览/日志、AI 纯对话、只读/确认/写入三档工具调用、写入参数校验、非法权限与禁用 AI 的失败关闭、配额失败整批回滚、双标签页并发、旧生成页过期与强制提交拦截、重新生成数据隔离。测试只写 `test/_out`、`test/_shots`（已忽略）；模型请求由 Playwright 路由拦截，不联网、不花钱。

源码结构：

- `index.js` — Host 侧 webServer 路由（bootstrap / draft / generate / workbenches / 静态 view）。
- `client.js` — 右侧栏面板（React，无 JSX，原生 `createElement`），样式类前缀 `.wf-`。
- `lib/catalog.mjs` — 模块目录、主题、模板、蓝图规范化与 slug。
- `lib/build.js` — 把蓝图落成静态工作台。
- `lib/templates/` — 生成物的 index.html / style.css / app.js 模板。
- `cordis.patch.yml` — 以 bundle 形式插入本插件，`config.outRoot` 可改。
- `test/` — build/host 单元测试与 Playwright e2e；`screenshots/` — 由 e2e 生成的干净截图。

## License

[MIT](LICENSE)

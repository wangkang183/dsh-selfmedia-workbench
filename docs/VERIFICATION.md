# 验证记录 · 2026-12-15

- 运行环境：DSH `0.3.0-rc.2`（Desktop，profile `desktop`）
- 插件：`@local/selfmedia-workbench@0.1.0`
- 安装位置：本机工作区的 `selfmedia-workbench` 目录

## 已通过

### 1. 安装与注册

- `plugin_manager install_bundle` 返回 `application: "applied"`、`enabled: true`、无 `warnings`。
- `plugin_manager list_bundles` 中 `@local/selfmedia-workbench` 为 `enabled: true, installed: true`，`overrides: ["ui-cua"]`。
- `cordis_inspect` 的 `Config.listConfigs` 能看到 `include:selfmedia-workbench`。
- `cordis_inspect` 的 `Slots.listSubTree` 中，`sidebar.right.pane.tab` 的 occupants 多出 `@local/selfmedia-workbench`，`active: true`。
- `smw_list` 等 13 个工具在会话中可用，返回真实的种子数据（rev 1）。
- Host 的 `Config` 查询显示 `ui-cua` 行存在；`cua_run_code` 可调用，`cua.getCapabilities()` 返回：
  `platform: windows`、`permissions.accessibility: true`、`screenRecording: true`、`systemInput: true`、`sessionLocked: false`。

### 2. 自动化测试

- `node --check`：`store.js`、`actions.js`、`tools.js`、`index.js`、`client.js` 全部通过。
- `node test/core.mjs`：通过。覆盖创建、审核项拦截、审核通过、改稿重置、发布前校验、账号状态拦截、发布单内容、入队幂等、`verified` 成功、阻塞重试、已发布/历史发布单只读、归档恢复、工具数量、持久化、清除示例。
- `node test/host.mjs`：通过。覆盖 HTTP 路由注册、请求门禁、GET 状态、POST 动作、错误分支、工具与系统提示注册、dispose 清理。
- ESLint（no-undef / no-dupe-keys / no-unreachable / no-const-assign / no-redeclare 等基础规则）对五个 JS 文件退出码 0。ESLint 只在临时目录运行，没有加入插件依赖。

### 3. 真实发布（抖音）

通过 DSH 内置 computer use 的 `cua_run_code`：

- 打开新 Chrome 标签，进入 `https://creator.douyin.com/creator-micro/content/upload`；页面已处于登录状态。
- 选择「发布图文」，通过 Windows 文件选择框上传 `selfmedia-workbench/demo/sample-cover.png`。
- 填写标题（11/20）与作品描述（140/1000，含三个话题），在「谁可以看」选择「仅自己可见」，在「同时发布」区域操作「不同时发布」。
- 点击「发布」；页面提示「发布成功」，跳回内容管理，作品列表顶部出现该作品：
  `发布演练：自媒体协作台`，`2026年12月15日 17:06`，`私密`。
- 通过 `smw_publish_report` 回写 `status: success, verified: true`；工作台内容状态变为「已发布」，`rev` 递增，运行记录中 `verified: true`，证据文件路径存在。
- 发布单号：`run_mxoh7p04_ta1wt`；内容 id：`item_mxoh7iel_qchr0`。
- 详细记录见 [evidence/douyin-publish-2026-12-15.md](../evidence/douyin-publish-2026-12-15.md)。

说明：这是一条**真实账号上的仅自己可见测试作品**，内容明确标注为发布演练。它仍出现在该抖音账号的内容管理中，需要的话可由账号本人在抖音创作者中心删除。

### 4. 小红书登录拦截

同一 Chrome 窗口访问 `https://creator.xiaohongshu.com/publish/publish` 被重定向到
`creator.xiaohongshu.com/login?...`，页面要求短信验证码登录。按发布约束没有尝试登录、输入验证码或绕过。
小红书账号保持「待确认登录」，没有生成小红书发布单。工作台的账号状态拦截与「先确认登录、再生成发布单」流程按设计生效。

## 未能验证

- **工作台在 DSH 页面里的实际像素呈现与完整点击流**：当前没有连接受认证的 DSH Web/Desktop 页面控制。Chrome 中打开本地 DSH Web URL 需要登录令牌；DeepSeek Harness 桌面应用的 CUA 应用授权请求在本会话内未完成（等待超时）。因此只完成了 Client 语法检查、静态 Lint 和 Slots 实时注册验证；版式、浅深色对比、弹窗交互、点击按钮把发布单送进会话等，需要在已打开的 DSH 界面里人工确认。
- **Chrome 窗口截图**：`win.getScreenshot()` 多次返回 `WINDOW_CHANGED`，未保存截图；抖音发布成功以 UI Automation 可访问性树文本（内容管理列表 +「发布成功」提示）作为证据。
- **发布后作品的可分享链接/作品 ID**：抖音内容管理页未直接显示；未回写 `postUrl`/`postId`。后续可在作品详情或分享入口补充。
- **小红书真实发布**：本机 Chrome 未登录创作服务平台，未进行。
- **多用户/跨机器同步**：本版本是同一台机器上的共享状态文件，无服务端和账号体系。

## 安装后修复

首次打开工作台时，UI 显示「当前 profile 没有连接门禁」。原因是插件代码自己调用了 DSH 0.3 已移除的 `connection.requestRejection`，又对缺失的方法做了失败关闭；旧实现（本机其他旧插件也沿用了这个写法）在 0.3 上会整页不可用。

DSH 0.3 的 WebServer 路由注册支持 `auth: 'required'`（也是默认值）：路由匹配后，WebServer/Connection 会先完成 Host/Origin 与登录凭据检查，再把已认证的请求交给 handler，handler 还会收到已认证的 Peer。现在两个数据路由都以 `auth: 'required'` 注册，不再手写门禁；`test/host.mjs` 断言路由声明了这个认证要求。修复后已通过 `set_plugin` 热重载。

修复后的路由探查：不带登录凭据请求 `http://127.0.0.1:55530/selfmedia-workbench/state` 返回 HTTP 401（由 DSH 门禁在进入插件 handler 之前返回），证明路由已注册且受 DSH 认证保护；DSH 页面内带 Desktop/Token 凭据的同源请求会由同一门禁放行。用户提供的首张截图也确认了插件客户端能够挂载并渲染标题、标签栏和错误态卡片；完整数据态的视觉呈现仍需在已登录的 DSH 页面里人工确认。

## 复现

```powershell
$node = "<DSH_HOME>\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
& $node test/core.mjs
& $node test/host.mjs
```

## v0.2.0：入口迁移与 UI 重做

依据用户截图反馈（1. 旧右侧栏 UI 不好看；2. 希望入口位于左侧导航面板列表），做了以下修改：

- **位置**：移除右侧栏标签、输入框入口和自动打开逻辑；改为注册 `main` 主面板（key `selfmedia-workbench`）与 `sidebar.panellist` 左侧导航入口（id `selfmedia-workbench`，order 6，label「自媒体协作台」）。`cordis_inspect` 已确认两个槽位 `active: true`。
- **UI**：重写全部界面样式与组件标记。使用 DSH 主题 token，无固定暖色背景；页面由顶栏（标题/同步状态/刷新/新建）、下划线导航、四段流程带、五列看板组成；内容页为搜索 + 状态/平台筛选 + 卡片网格；发布页为分组表格；详情页为两栏（文案/素材与审核/发布目标）；发布单弹窗居中；窄容器自动改为单列布局。旧的暖色衬线 + 卡片堆叠视觉已移除。
- **验证**：ESLint（基础 no-undef 等）五文件退出码 0；`test/core.mjs`、`test/host.mjs` 通过；CSS 类使用与定义核对无缺失；`plugin_manager list_bundles` 中入口为 enabled/installed，`sidebar.panellist` 与 `main` 槽位中 `selfmedia-workbench` 均为 active。UI 在 DSH 页面中的截图仍需在客户端确认（当前会话无法截取 DSH 窗口）。

备注：左侧原有的「自媒体工作台」属于 `dsh-media-desk`，与本插件「自媒体协作台」是两个独立入口。

## v0.3.0：参考 dsh-media-desk

按用户要求阅读了参考项目 README（GitHub `woniuniuniu/dsh-media-desk`）和本机已安装版本的 `dist/client.js` 样式与导航实现，做了以下对齐：

- **入口命名**：左侧导航项改为「自媒体工作台 · 团队版」（`order: 5`），保留独立 `id: selfmedia-workbench`；参考项目原有的入口不被替换，避免两个插件互相覆盖。
- **外壳**（对齐参考 `.md-root / .md-main / .md-topbar / .md-nav / .md-page`）：全屏 `overflow: clip`；三团聚光环境光晕（`prefers-reduced-motion` 下禁用动画）；绝对定位顶部浮层导航，胶囊玻璃背景 + `backdrop-filter` + 柔和阴影，激活项用 primary fill；每个页签内部使用 `.smw-page-head` 轻量 34px 标题 + 13px 统计副标题。
- **视觉 token**（对齐参考 `.md-root` 变量）：改用 `label-primary/secondary/tertiary/caption`、`button-primary-fill/hover`、`bg-base`、`bg-layer-2`、`border-l2/l4`、`interactive-bg-hover/active`、`link`、`radius-*`、`elevation-soft/prominent`；状态药丸采用参考项目的 amber/blue/violet/green/red 色调。
- **页面**：面板/卡片改为 `bg-layer-2` + 顶部柔和阴影；看板列使用 hover 背景、列内卡片使用 layer-2 + 上浮悬停；内容/账号卡片同样；发布表格、账号、团队、详情两栏、表单和居中弹窗全部改为同一套材质与圆角；移除了看板/内容等页面里重复的二级标题（标题统一由页签页头承担）。
- **范围边界**：只参考其界面语言与信息架构（包括「状态药丸、看板、表格」等模式）；没有搬入其 AI 成稿、生图、排期日历、复盘等创作功能。
- **验证**：`client.js` 语法检查、ESLint 基础规则、HTML/CSS 类引用核对、`test/core.mjs` 与 `test/host.mjs` 均通过；版本号 `0.3.0`，已通过 `set_plugin` 热重载。实际渲染截图仍需客户端确认。

## v0.4.0：个人版（团队协作先不做）

按用户最新要求：团队协作先不做，先让个人能使用，该去掉的去掉。

- **去掉团队**：删除 `members`、`activity` 及 `smw_member_add`、`smw_comment_add`、`smw_review`、审核检查项、评论、负责人/审核人字段；顶部去掉「团队」页签。工具从 13 个减为 10 个。界面保留 看板 / 内容 / 发布 / 账号 四个页签；入口名改为「自媒体工作台（个人版）」。`state.json` 升为 `v: 2`，首次读取 v1 时自动迁移：旧状态折叠到 `draft`/`ready`，旧审核意见与评论合并进个人 `notes`，保留内容和发布记录。
- **个人流程**：草稿 → 标记待发布（`mark_ready`）→ 生成发布单 → 发布中 → 已发布；可退回草稿、归档、恢复。发布校验保留（标题/文案长度、素材文件、账号已登录、单平台单任务、`verified` 成功），但不再需要任何审核项。
- **AI 写文案**：内容编辑表单新增「备注 / 写作要求」与「AI 生成文案」。Host 新增 `POST /selfmedia-workbench/write`（`auth: 'required'`），使用 DSH 默认模型路由，把结果解析为 `title/titleXhs/body/captionDouyin/tags` 并填入编辑表单；不自动保存，不存模型密钥。没有配置模型时在面板内报错，表单仍可手写。`writing.js` 独立实现；解析函数 `normalizeDraft` 做了平台字数截断和标签规范化测试。
- **界面**：保留 v0.3 的参考风格（玻璃顶栏、环境光晕、轻量大标题、layer-2 + 柔和阴影）。看板改为四列（草稿 / 待发布 / 发布中 / 已发布），流程概览与标题副标题改为个人指标；详情页去掉检查项和评论，保留文案、素材、备注、发布目标；编辑表单去掉负责人/审核人，加入 AI 写文案。
- **验证**：`node --check` 8 个文件、ESLint 基础规则、T key 与 CSS 类核对、`test/core.mjs` 与 `test/host.mjs` 全部通过。测试覆盖 v1→v2 迁移、标记待发布、无审核动作、发布校验、`verified` 成功、blocked 重试、工具表 10 个、模型 JSON 解析与字数截断、`/write` 路由（fake llm）、清除示例（4 条）。版本号 `0.4.0`。

## 2026-12-16：清空示例并完成一次小红书发布

- 用户明确要求后调用 `smw_clear_samples { confirm: true }`，清除 5 条示例内容；保留 1 条已发布的抖音演练内容和 2 个账号。
- 在 Chrome 中打开小红书创作服务平台时初始被重定向到登录页；未输入密码或验证码。随后用户在 Chrome 中扫码登录，页面进入创作服务平台的个人账号。
- 创建并标记待发布的小红书内容 `item_mxpfzb3j_9dxtl`《发布演练：自媒体工作台》，生成发布单 `run_mxpfzlfx_o42yb`（仅自己可见，账号 `acc_xhs_main`）。
- 使用 DSH 内置 computer use：上传 `demo/sample-cover.png`、填写标题与正文、将可见范围改为「仅自己可见」、只点击一次「发布」。页面显示「发布成功」；随后「笔记管理」页出现该笔记，显示「仅自己可见」「审核中」「2026-12-16 09:20」。依据平台页面核实结果调用 `smw_publish_report success verified:true`。
- 平台列表未暴露可分享链接或作品 ID，未回写 postUrl/postId。笔记目前在平台侧为「审核中」，后续是否通过由平台决定。本次 CUA 窗口截图返回 `WINDOW_CHANGED`，核对依据为 Chrome 无障碍树页面文本。详见 [evidence/xhs-publish-2026-12-16.md](../evidence/xhs-publish-2026-12-16.md)。

## v0.5.0：发布状态和数据监控

- 新增「数据」页签：流程状态统计、平台作品状态、数据快照、需要关注告警、每个平台已发布作品的浏览/点赞/评论/收藏/分享/涨粉。页面每 5 秒轮询工作台状态（`state.json`）；平台页面上的状态/数据不会自动变化，需要点「从平台刷新数据」发送只读巡检任务，由 computer use 在创作者中心查看后回写。
- 存储升级为 `v: 3`：每个目标增加 `moderation {state,note,checkedAt,evidence}`、`metrics`、`metricsHistory`（最多 30 条快照）。`v1`/`v2` 数据自动补默认字段并保留已发布记录。`unknown` 状态、缺失/超过 24h 的数据、失败/阻塞、发布单超过 15 分钟未回写、内容逾期、账号未登录都会出现在告警中。
- 新增动作 `monitor_report` / `monitor_prompt`，新增工具 `smw_monitor_report`（工具总数 11）；`smw_list` 新增 `resource=monitor`。发布校验和发布流程未改。所有数字只接受平台页面实际可见值；`normalizeTarget` 会丢弃无效或全空的快照。界面不调用任何平台私有接口。
- 验证：`node --check`、ESLint 基础规则、T key/CSS 类核对、`test/core.mjs`、`test/host.mjs` 通过；测试覆盖状态回写校验、两次快照的浏览/点赞增量、监控告警（如账号未登录）、`monitor_prompt` 内容、工具表与监控列表。版本号 `0.5.0`。

## v0.6.0：生图模型引导与 AI 生成配图

按用户反馈「DeepSeek 没有生图能力，工作台得引导用户填写一个能生图的模型」：

- 新增本机 `settings.json` + `settings.js`：保存 OpenAI 兼容的生图服务配置（接口地址、模型名、API Key、尺寸）。API Key 只存在 Host 侧文件，HTTP 只返回 `hasKey` 与尾号，不进入 `state.json`、发布单、写作 prompt 或对话。界面响应验证 `publicImageSettings` 不含密钥；保存时留空保留已存密钥，`clearKey` 可清除。
- 新增 `imagegen.js` 与 Host 路由 `GET/POST /selfmedia-workbench/image-settings`、`POST /selfmedia-workbench/image-generate`（全部 `auth: 'required'`）。实现 `POST {baseUrl}/images/generations`，支持 `data[0].b64_json` 与 `data[0].url`（相对地址按 baseUrl 解析，跨域 URL 不携带 Authorization）；下载限制 25MB，校验 PNG/JPEG/WebP，保存到 `$DSH_HOME/storages/selfmedia-workbench/generated/`。错误信息会脱敏并给出可读原因。
- 界面引导：未配置时在普通页签顶部显示「生图模型还没填写」提示条；顶栏新增设置图标打开「生图模型设置」；内容编辑表单新增「AI 生成配图」面板，未配置时显示「填写生图模型」按钮与 DeepSeek 不能生图的说明，配置后可输入画面描述、生成图片并把绝对路径加入素材。设置弹窗提供接口地址、模型名、API Key、尺寸与各字段说明。
- 系统提示词更新：说明 DeepSeek 默认文本模型不能生图，引导用户填写生图模型；要求不要把 API Key 写进对话、内容或发布单。
- 测试：新增 `test/image.mjs`（本地假图片服务），验证设置校验、密钥不回显/不落内容、留空保持密钥、请求模型与尺寸、base64 PNG 落盘、401 错误脱敏、空结果报错；`test/host.mjs` 更新到 5 条路由并验证 `/image-settings` 公开视图与非法配置；`test/core.mjs` 仍通过（工具 11 个）。版本号 `0.6.0`。

## v0.6.1：发帖前检查与发布单优化

按用户「看看发帖上还有没有什么可以优化」的反馈：

- **发布弹窗新增发布前检查**：按平台计算标题/正文长度与素材数量，检查缺标题、空正文、小红书标题超过 20 字、正文/文案超过 1000 字、没有素材、素材不是绝对路径等硬性问题；有问题时逐条列出并禁用「生成并送进对话」，避免生成后才发现失败。服务端校验仍是最终权威。
- **发布单提示更准确**：增加「内容形式（图文/视频）」，按图文或视频分别给出小红书/抖音上传入口提示；强调小红书默认「公开可见」必须主动改成目标范围，上传图片/视频要等预览/转码完成；补充话题去重规则（正文中已有的话题不要重复追加）；成功核对时要把页面实际显示的状态（审核中/仅自己可见等）写进 note。
- **验证**：`node --check`、T key 与 CSS 类核对、`test/core.mjs`（新增 prompt 关键内容断言）、`test/host.mjs`、`test/image.mjs` 全部通过；版本号 `0.6.1`。

## v0.7.0：发帖恢复/登录检查优化 + 脉脉支持

- **卡住的发布单恢复**：新增 `cancel_publish` 动作与内容详情页的「解除卡住」按钮（仅在发布中/待执行超过 15 分钟时显示）。确认后把当前 run 标记为 failed，目标回到 failed、内容回到待发布；界面会警告先到平台确认没有已发出的作品再重试，防止重复发帖。`publish_report` 对已结束的 run 仍然拒绝。
- **登录检查**：新增 `login_check_prompt` 动作与账号页「检查登录状态」按钮，向当前对话发送只读巡检任务，computer use 打开各平台后台后通过 `smw_account_update` 把已登录设为 ready、被登录页拦住设为 expired；验证码/风控不改状态。发布单在确认登录失效时也会要求把账号标为 expired。
- **接入脉脉（`maimai`）**：`PLATFORMS`/`PLATFORM_IDS` 增加脉脉；账号台账、内容平台选择、发布弹窗、看板/发布/数据页都自动支持。脉脉规则：标题 20 字、正文 1000 字、素材可选、可见范围只有 `public`（没有仅自己可见）；发布单去社区首页 `https://maimai.cn/community/home/recommended` 顶部发动态编辑框填写标题/正文，发布设置里按实际内容选择「含AI辅助创作」，不随意切换身份/水印；发布后要在推荐流/作者动态里核实。脉脉素材可纯文字；没有素材时预检不报素材问题。
- **实际发布**：2026-12-18 在脉脉网页端成功发布公开纯文字动态《用 AI 做内容，你最想先省哪一步？》，run `run_mxsccxn3_iqi3d`；选择「含AI辅助创作」声明，用户事先确认过内容与公开可见范围。发布页出现「发布成功」，随后推荐流顶部出现当前账号的新动态，标题/正文与工作台一致，并可见「删除」入口（仅作者可见）。未取得可复制的动态链接或 ID，未回写 postUrl/postId。记录见 [evidence/maimai-publish-2026-12-18.md](../evidence/maimai-publish-2026-12-18.md)。
- **验证**：语法检查、T key/CSS 类核对、`test/core.mjs`（新增脉脉纯文字动态、公开可见限制、20/1000 字与声明提示、解除卡住、登录检查 prompt 断言）、`test/host.mjs`、`test/image.mjs`。版本号 `0.7.0`。

## v0.8.0：创作 Skill 接入

- **接入 `text-polish`**：内容详情页新增「创作技能」卡片（仅可编辑的草稿/待发布内容显示）。「去 AI 味润色」会通过 `skill_prompt` 动作生成任务送进当前对话：智能体先加载 `text-polish`，再 `smw_get` → 按目标平台润色 → `smw_update` 只改文案字段，不发布、不改平台/素材/排期。
- **接入 `aitoearn`**：同卡片提供「AiToEarn 扩写 / 出图」，要求智能体先加载 `aitoearn`，检查当前会话实际可用的 AiToEarn MCP 工具与授权；若未连接则告知如何 OAuth 并停止，不虚构调用。已授权时仅做标题/文案/封面/图片/视频等创作辅助；消耗积分或额外授权的调用先确认；**明确禁止**它在 AiToEarn 里发布、定时、删除或改绑账号，发布仍只走 workbench 的 computer use。
- **现状**：本会话确实加载了 `text-polish`（技能目录与本地 SKILL.md 均验证可读），`aitoearn` skill 已安装于 DSH 插件目录，但 `cordis_inspect` Tool.listTools 的当前工具列表中没有 `mcp__aitoearn__*`/AiToEarn 工具（全文检索无匹配），说明当前还缺少 MCP 连接/OAuth 授权；界面会明示这一点，按钮发送任务后由智能体引导授权，本次未替用户完成 OAuth，也未消耗积分生成素材。
- **未接入**：`wechat-article-creator-skill` / `pm-essay-style` 面向公众号长文，`huashu-design` 偏 HTML/设计交付；当前主界面只保留更贴合小红书/抖音/脉脉的 `text-polish` 与 `aitoearn`，其余仍可在对话中单独调用。
- **验证**：`node --check`、T key/CSS 类核对、`test/core.mjs` 新增 `skill_prompt` 两个技能的 prompt 断言（包含 OAuth/积分/不发布边界，以及已发布只读拒绝），`test/host.mjs`、`test/image.mjs`。版本号 `0.8.0`。

## v0.9.0：文案版本历史与脉脉细节修复

- **历史文案版本**：`update_item` 只要真的改动了 title/titleXhs/body/captionDouyin/tags，就在 `item.revisions` 保存改写前快照（含 savedAt），最多 20 个。新增 `restore_revision` 动作与详情页「历史文案版本」面板（显示最近 5 个、恢复这版）；恢复前也会自动保存当前版本，因此可来回切换。恢复只改文案，不改平台、素材、排期、状态；已发布/归档或发布中的内容不能恢复。旧数据读取时自动补空历史，不改变 `v: 3`。
- **脉脉显示修复**：此前详情页只拼装小红书/抖音文案区，纯脉脉内容打开会显示「还没有正文」；现在纯脉脉内容会显示脉脉标题和动态正文，和 XHS 同时选中时显示共用短标题和正文的说明。数据统计 `platformPublished` 加入脉脉；stats 工具输出、监控提示与图片生成用途文案不再只写小红书/抖音。
- **验证**：`test/core.mjs` 新增编辑自动存版本、恢复历史版本、未知版本拒绝、保留当前版本等断言；`test/host.mjs` 与 `test/image.mjs` 仍通过。版本号 `0.9.0`。

## v0.10.0：生图模型「测试连接」

- 生图模型设置弹窗新增「测试连接」按钮：把当前填写的 `baseUrl / model / apiKey / size` 发给新路由 `POST /selfmedia-workbench/image-test`；后端 `testImageConnection` 真实调用一次最小的 `images/generations` 请求（固定英文小图提示词），验证鉴权、地址、模型名、返回格式，然后丢弃图片（不写文件、不加入素材、不改保存设置）。成功返回 `{ok, model, baseUrl, size, kind, bytes, elapsedMs}`；失败返回可读错误（鉴权、404、超时、非图片等）并在弹窗内显示。
- 安全：API Key 留空时，只有**测试接口地址与已保存地址一致**才复用本地密钥；新接口地址必须重新输入该服务的 Key。保存设置也加了同样的约束，避免换了 `baseUrl` 却沿用旧 Key 把密钥发到新地址。
- **验证**：`test/image.mjs` 新增同地址复用已保存 Key 测试、未保存候选配置使用输入 Key 测试、测试不落盘、不改设置、换地址不传旧 Key、未配置错误等断言；`test/host.mjs` 更新路由列表并测试空配置调用；`test/core.mjs` 仍通过。版本号 `0.10.0`。

## v0.11.0：按火山方舟文档调整生图模型配置

- 依据[火山方舟图片生成 API](https://docs.volcengine.com/docs/ark/image-generation-api?lang=zh)（2026-12-15 更新）调整：`POST https://ark.cn-beijing.volces.com/api/v3/images/generations`，Bearer 方舟 API Key，模型可填 Model ID 或自定义 Endpoint ID（`ep-...`）；`size` 支持分辨率档位和宽x高；`watermark` 默认 true；`response_format` 默认 url（24 小时后失效，工作台会立即下载）。
- 设置弹窗新增服务类型选择：**火山方舟（Seedream）** 默认预设 / **其他 OpenAI 兼容**。方舟模式提供文档 Base URL、Model ID/Endpoint 输入提示与模型示例、API Key 获取链接、尺寸档位（1K/1.5K/2K/4K 及 3 个像素尺寸）、水印开关（默认关闭，显式发送 `watermark:false`）、旧错误地址提示与「填入方舟默认地址」按钮；若当前模型恰好是 `seedream` 会提示它不是有效 Model ID。其他兼容模式保持原来的三个像素尺寸与通用请求，不发方舟专属字段。
- `settings.js` 的 `IMAGE` 配置新增 `provider`（`volcengine` / `openai`）与 `watermark`；旧设置没有 `provider` 时，按 Base URL 域名推断（volcengine 域名→方舟，其余→通用）。旧数据 `watermark` 默认 false。方舟尺寸校验：档位或满足文档宽/高比 [1/16,16]、像素范围 [1280x720,4096x4096] 的 WxH。
- `imagegen.js`：方舟模式请求带 `response_format:'url'` 与 `watermark`；首次下载 Ark 返回的临时 URL 后写入本地 generated；新增顶层 `error` / 单图 `error` 的解析；不发送方舟 5.x 不支持的组图参数。测试连接也走相同的 provider/size/watermark 解析。
- **验证**：`test/image.mjs` 新增默认 provider、OpenAI 通用模式不带方舟字段、方舟请求头/路径/尺寸/水印/response_format、方舟测试连接、1.5K 档位、尺寸校验、旧无 provider 配置推断等断言；`test/host.mjs`、`test/core.mjs` 通过；ESLint 通过。版本号 `0.11.0`。

## v0.12.0：生成图直接预览 + 一键多渠道路由

- **生成图预览**：新增 `GET /selfmedia-workbench/media?path=…`（仍需 DSH auth）。只允许 `generated/` 目录内的图片与 `state.json` 中已登记素材的本地图片，拒绝任意本地文件；返回正确 image MIME、nosniff、private cache。客户端通过 `apiMaterialBlob` → object URL 加载（组件卸载时 revoke）。
  - `MaterialThumb`：素材列表（编辑表单和详情）的 44px 缩略图；生成成功后，AI 生图区直接显示 180px 大缩略图；点击 `MaterialPreviewModal` 打开大图，遮罩/Esc 关闭；加载失败显示占位与提示。
  - 新生成图在 `generated/` 所以保存前即可预览；新填写的未保存本地路径保存后由 state 素材白名单放行。
  - Host 测试覆盖：generated 文件可预览（200 + image/png + nosniff + length）、generated 外的 PNG 拒绝（404）。`test/host.mjs` 路由列表加入 `/media`。
- **一键多渠道路由**：模型设置页把渠道做成 6 个一键预设（火山方舟、阿里云百炼、智谱、硅基流动、OpenAI 官方、自定义 OpenAI 兼容），点选即填 Base URL、默认模型、推荐尺寸（并清空不适用于新域名的旧 Key），通常只需补 API Key；每渠道有模型下拉、文档/Key 链接。
  - `settings.js` provider 取值增加 `aliyun` / `zhipu` / `siliconflow`，与 `volcengine` / `openai` 并存；旧数据无 provider 时按域名推断。
  - 渠道适配：百炼 Qwen-Image OpenAI 兼容请求（`response_format:url`、`watermark`、`auto`/WxH 尺寸）；智谱 GLM-Image（不带 `n`/`response_format`，GLM/CogView 尺寸校验）；硅基流动（`image_size`、`images[].url` 响应、`X-Enable-Watermark:0/1`）；OpenAI/自定义走通用 Images 请求。`test/image.mjs` 覆盖四方请求/响应断言及旧设置推断。
- **验证**：`test/image.mjs`、`test/host.mjs`、`test/core.mjs` 通过；客户端 T key/CSS 类审计无缺失，ESLint 通过。版本号 `0.12.0`。

## v0.13.0：每条作品的阅读/评论与账号级私信追踪

- **顶部「追踪」页**（第六个页签）：每条已发布平台目标一行，显示 `views`、`comments`、评论率、较上次变化和快照时间；另显示「作品内私信」`messages`（仅当平台页面明确归属到该作品时）。下方「私信数据（账号级）」按账号显示未读 `unread`、今日新增 `newToday`、会话总数 `conversations` 及变化。
- **数据模型**：`METRIC_KEYS` 增加 `messages`；新增 `INBOX_KEYS = ['unread','newToday','conversations']`；账号新增可选 `inbox` / `inboxHistory`（最多 30 条）；`monitorOverview` 返回 `inboxes`、`inboxTotals`、`latestInboxCapture`，平台 totals 增加 messages。旧数据无需迁移版本号（仍 `v: 3`），读取时自动规范化。
- **动作与工具**：新增 `inbox_report` / `inbox_prompt` 动作与 `smw_inbox_report` 工具（工具数 12）。`monitor_prompt` 现在解释 views/comments 和作品归属的 messages，并说明账号级私信不要塞到单条作品。`inbox_prompt` 明确：只读消息中心页面数字，**不打开聊天、不读取内容、不发送/回复/删除/标记已读**，只填页面显示的字段，账号级数据不拆到作品。`smw_list resource=monitor` 输出作品私信与账号私信两部分。
- **UI**：新增 `TrackingView`（重用了四张统计卡样式）：两个刷新按钮「刷新阅读与评论」（`monitor_prompt`）和「刷新私信数据」（`inbox_prompt`，提示送到当前对话）；顶部 PageHead 显示汇总；账号级私信卡；无数据、空状态、加载/错误提示。新增 T keys 与 `smw-track-*`/`smw-inbox-*` CSS。
- **验证**：`test/core.mjs` 增加 messages 指标、inbox_report 两次快照/增量/校验、inbox_prompt 只读与账号隔离、12 个工具及 `smw_inbox_report` 执行断言；`test/host.mjs` 工具数 12 和系统提示包含 `smw_inbox_report`；`test/image.mjs` 通过。ESLint 和 T key/CSS 类审计通过。版本号 `0.13.0`。

## v0.14.0：把追踪页简化成一个按钮

- **一键刷新**：新增 `tracking_prompt` 动作，把 `monitor_prompt` 和 `inbox_prompt` 合并为一条只读任务；追踪页从两个刷新按钮改为一个主按钮「一键刷新数据」，由 App 的 `refreshTrackingData` 发送 `tracking_prompt`。某一部分暂时不可用（例如还没已发布作品）时保留另一部分，不会整体失败。
- **界面减负**：移除追踪页大段说明、每行评论率/较上次变化/状态标签/来源备注；作品行只留平台、标题、账号、更新时间、阅读、评论（有作品专属私信时才显示第三格）。账号私信卡只留未读、今日新增、会话总数、同步时间。完整数据口径折叠到页底 `<details>数据口径说明`（默认收起）。
- **保留数据能力**：仍保存完整 `metrics`（含 messages）/`metricsHistory` 和账号 `inbox`/`inboxHistory`，只是界面不把所有明细铺出来；旧的「数据」页监控刷新不变。
- **验证**：`test/core.mjs` 新增 `tracking_prompt` 含 `smw_monitor_report`、`smw_inbox_report` 和「一键刷新数据」断言；三套测试、ESLint、T key/CSS 审计通过。版本号 `0.14.0`。

## v0.14.1：修复工作台按钮只能复制到剪贴板

- **根因**：工作台注册在 root-scoped `main` 槽，拿不到会话作用域的 `inputActions`，所以所有「送进当前对话」的按钮一直走 clipboard fallback，提示「发布单已复制；请粘贴到对话里执行。」。
- **修复**：客户端 `apply(ctx)` 现在给 App 传入 `dispatchToConversation`：通过 `ctx.get('uiSession').adapter.current.getSnapshot()` 取得当前 main session，再用 `ctx.get('sessions').scope(id).get('conversation').send(text)`（回退 `binding.ctx`）直接提交 prompt；失败时才走旧 inputActions/clipboard 回退。不需要切换页面或覆盖当前草稿。
- **文案**：复制回退提示改成通用的「任务已复制到剪贴板；请粘贴到当前对话里执行。」，不再对追踪/监控任务误称「发布单」。
- 构建时验证：`node --check client.js`、三套测试、ESLint、T key/CSS 审计。版本号 `0.14.1`。

## v0.15.0：把「数据」融合进「看板」

- 顶部导航去掉独立的「数据」页签，现为 **看板 / 内容 / 发布 / 账号 / 追踪** 五个。
- `board` 分支改为 `BoardView`（四步流程 + 四列内容看板）下方直接渲染 `MonitorView`（发布状态、审核提醒、数据快照、从平台刷新数据）；用包装区块 `.smw-dashboard-monitor` 和标题「数据监控」分隔。看板 PageHead 副标题同时汇总已发布目标、审核中、需关注和最近同步时间。
- `monitor` 的独立导航项、`tab === 'monitor'` 渲染分支和 `pageHeads.monitor` 删除；`MonitorView` 的刷新逻辑和数据处理不变。旧「数据」页里的一切内容现在都在看板下半部分。
- 验证：`node --check client.js`、三套测试、ESLint、T key/CSS 类审计通过。版本号 `0.15.0`。

## v0.16.0：把「追踪」也融合进「看板」

- 顶部导航再去掉独立的「追踪」页签，现为 **看板 / 内容 / 发布 / 账号** 四个。
- `board` 分支在看板、数据监控之后继续渲染 `TrackingView`（四个汇总数字、每条作品阅读/评论、账号私信快照、一键刷新数据），并加「互动追踪」分区标题。
- `tracking` 的独立导航项、`tab === 'tracking'` 渲染分支和 `pageHeads.tracking` 删除；`refreshTrackingData`、`tracking_prompt`、`smw_monitor_report`、`smw_inbox_report` 等后端逻辑不变。旧数据无需迁移。
- 验证：`node --check client.js`、三套测试、ESLint、T key/CSS 类审计通过。版本号 `0.16.0`。

## v0.17.0：账号绑定浏览器资料，支持多账号隔离发布

- 账号台账新增可选 `browserProfile`（最长 80 字）：`store.js` 归一化、`actions.js` 的 `account_add/account_update` 读写、`tools.js` 的 `smw_account_add/smw_account_update` 参数与 `smw_list accounts` 摘要、账号表单和账号卡片展示。
- `buildPublishPrompt` 带入「浏览器资料 / 窗口」；执行要求改为只操作绑定资料窗口，发帖前核对发布页/创作者中心显示的账号昵称，未绑定、找不到窗口或昵称不一致时报 `blocked`，禁止切换/退出其他账号。`loginCheckPrompt` 也带资料与昵称核对提示。
- UI 账号表单的「浏览器资料 / 窗口」只收集资料名称，不保存密码、Cookie 或令牌；填表提示同一浏览器普通标签共享登录态，推荐每个账号一个独立 Chrome 个人资料。
- 说明：同一 Chrome 个人资料仍只能有一个抖音登录会话；实际多账号同时登录靠 Chrome 多用户资料隔离。发布调用仍需 computer use 选择正确资料窗口。
- 验证：三套测试、ESLint、T key/CSS 类审计通过。版本号 `0.17.0`。

## v0.18.0：接入 Firefox Multi-Account Containers

- 账号浏览环境由单一 `browserProfile` 扩展为 `browserMode`（`unbound` / `profile` / `firefox-container`）+ `browserProfile` + `firefoxContainer`；`store.js` 的 `normalizeBrowserMode` 兼容旧数据（只填过 `browserProfile` 的自动识别为 `profile`，都没有则 `unbound`）。
- 账号表单新增「浏览环境」选择；选 Firefox 时显示「Firefox 容器名称」，选 Chrome/Edge 时显示「浏览器资料 / 窗口」；账号卡片显示当前浏览环境。`account_add/account_update` 和 `smw_account_add/smw_account_update` 支持并校验新模式；`smw_list accounts` 摘要显示浏览环境。
- 发布单、登录检查、发布监控、私信巡检都带上每个账号的浏览环境；Firefox 绑定时明确要求只用 Firefox 的 Multi-Account Containers（或原生容器）对应容器标签页打开平台、核对昵称，无法确认容器/窗口或昵称不匹配时 `blocked`，不得切号或借用其他账号窗口。Chrome/Edge 与未绑定路径保持原有行为。
- 尚未在真实 Firefox + Douyin 后台做端到端实测（需用户安装扩展并登录）；代码侧三套测试、ESLint、T key/CSS 类审计通过。版本号 `0.18.0`。

## v0.19.0：Firefox 容器「准备」任务

- 新增 action `firefox_setup_prompt`（`actions.js`），接收可选的 `accountIds`，默认选择所有 `browserMode=firefox-container` 的账号；生成 computer-use 准备任务：检查 Firefox/Multi-Account Containers、缺失时按官方页面安装扩展、创建缺失的同名容器、在各容器标签页打开平台登录页；已登录且昵称匹配时调用 `smw_account_update` 只把 status 改为 ready。首次登录、扫码、验证码必须由用户完成，遇到权限确认/未安装 Firefox/无法辨认昵称时停下说明，不得代填密码或切换账号。
- `AccountsView` 在存在 Firefox 容器账号时显示「准备 Firefox 容器」按钮，`App.firefoxSetup()` 调用 `firefox_setup_prompt` 并把任务送进当前对话；没有 Firefox 容器账号时按钮隐藏，后台调用会提示先配置账号。
- 系统提示和 README 补充此任务边界：工作台插件派发任务给 computer use 执行，真正浏览器操作仍由 CUA 完成；不能自动绕过首次登录/验证码。未在真实 Firefox 上端到端验证。
- 验证：三套测试（含 ff prompt 断言）、ESLint、T key/CSS 类审计通过。版本号 `0.19.0`。

## v0.20.0：账号页 Firefox 多账号容器引导

- `AccountsView` 顶部新增 `FirefoxSetupGuide` 引导卡（`client.js`）：标题、说明、四步编号指引（安装扩展 / 创建容器 / 分别登录 / 回到这里绑定）和底部状态区。状态区实时显示已绑定 Firefox 容器账号数与已登录可用数量；有绑定账号时展示「准备 Firefox 容器」主按钮（原工具栏按钮移入卡片），没有绑定时提示先添加账号并选择该浏览环境。
- 新增引导相关 CSS（`.smw-firefox-guide*` / `.smw-firefox-step*`），窄屏自动改为单列；不新增 T key。
- 仅 UI 引导层改动，不改变 `firefox_setup_prompt`、账号保存和数据逻辑。三套测试、ESLint、T key/CSS 审计通过。版本号 `0.20.0`。

## v0.21.0：文章链接拆成多平台文案与配图

- 新模块 `article.js`：校验文章 URL（http/https、拒绝本机/内网地址、拒绝凭据、最多 4 次重定向）、请求公开 HTML、限制 20 秒超时/2MB 响应、检测字符集、移除 script/style/nav/footer 等后从 `<article>/<main>/<body>` 提取正文并限制 12000 字。正文不足 80 字、登录/验证码页、非 HTML 等返回可读错误，不绕过访问限制。
- `writing.js`：`resolveRoute`/`streamText` 可复用；新增 `writeArticleCopy`、`normalizeArticleReply`、`normalizeArticlePlatforms`。一次调用默认模型输出各平台独立文案（小红书/抖音/脉脉各有标题/正文或口播/标签/配图提示词），只保留请求的平台，缺失平台给 warning，超出平台限制自动截断；`streamText` 支持文章生成用更长输出和超时。
- 新路由 `POST /selfmedia-workbench/article-generate`：抓取文章 → 平台拆解 → 若有可用生图设置则每平台生成 1 张配图 → `create_article_drafts` action 按平台创建独立草稿（含来源链接、配图提示词、适用的图片素材）。生图未配置/失败时仍返回文案草稿和提醒；不会自动发布。
- 客户端「内容」页工具栏新增「从文章链接生成」按钮和 `ArticleImportDialog`：输入链接、选平台（默认小红书+抖音，可加脉脉）、可选补充要求；展示生成草稿、配图是否成功、警告和「打开编辑」。设置未就绪时弹窗直接提示并给出「去填写生图模型」入口。
- 测试：新增 `test/article.mjs` 覆盖 HTML 抽取/内网拒绝/平台拆分解析/草稿创建；`test/host.mjs` 增加 article-generate 路由的假 HTML/假 LLM 端到端测试与私有地址拒绝测试；四套测试、ESLint、T key/CSS 审计通过。版本号 `0.21.0`。

## v0.22.0：按平台内容策略优化写作提示词 + 写法路线

- 依据平台公开规则/大会信号/行业报道整理 [CONTENT_STRATEGY.md](CONTENT_STRATEGY.md)：小红书强调真诚分享、搜索意图、具体场景/情绪和真实实践；抖音强调优质内容的长时消费/收藏价值、强开头钩子与“痛点→低成本方案→具体过程”的干货脚本，并禁止虚假夸张与低原创搬运。
- `writing.js` 的 `SYSTEM_PROMPT` 与 `ARTICLE_SYSTEM_PROMPT` 重写：禁止编造事实/个人经历；给小红书具体场景、3–5 个短段或清单、350–800 字目标；抖音首行 12–24 字钩子 + 短句口播；列出空泛套话黑名单；标签按“核心词 + 场景/人群/长尾词”；配图提示词按平台区分。`writeCopy`/`writeArticleCopy` 支持 `style`（写法路线）。
- 内容编辑页 AI 写文案区新增「写法路线」chips（自动判断 / 清单干货 / 场景教程 / 避坑指南 / 对比取舍 / 观点讨论），备注提示改为“给谁看 + 场景 + 判断/依据 + 看完做什么”；「从文章链接生成」弹窗新增写法偏好下拉；请求体传 `style`。
- 测试：`test/host.mjs` 断言 `write` 请求携带写法路线且 mock 输入包含“写法路线：清单干货”；四套测试、ESLint、T key/CSS 审计通过。版本号 `0.22.0`。

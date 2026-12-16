# 自媒体工作台（个人版）

DeepSeek Harness 左侧导航里的个人自媒体工作台，打开后是整页界面。版式与视觉语言参考 [dsh-media-desk](https://github.com/woniuniuniu/dsh-media-desk#readme)：玻璃浮层导航、环境光晕、轻量大标题、分层表面与柔和阴影、药丸状态标签。

**这一版先把个人使用做完整：AI 写文案、填写生图模型生成封面/配图、编辑、排期、按平台发布，再把结果回写工作台；新增「数据」页监控发布状态和平台数据。团队、成员、审核项和评论已经去掉。** 本期只支持**小红书**和**抖音**。

- 规划与取舍：[docs/PLAN.md](docs/PLAN.md)
- 验证记录：[docs/VERIFICATION.md](docs/VERIFICATION.md)
- 定位：个人内容写作 + 发布执行；不负责生图、剪辑和封面设计。
- 与参考项目的关系：借鉴它的整页外壳、顶部浮层导航、信息密度和视觉 token；封面、配图、复盘等创作能力仍可由 `dsh-media-desk` / `aitoearn` 承担。

## 五个页签

| 页签 | 做什么 |
|---|---|
| **看板** | 顶部是草稿 / 待发布 / 发布中 / 已发布四步流程概览；下面是「草稿 / 待发布 / 发布中 / 已发布」四列内容看板，卡片可直接点开 |
| **内容** | 内容池：搜索、状态/平台筛选、新建、编辑、AI 写文案、备注/写作要求、排期、截止日、素材绝对路径 |
| **发布** | 按平台拆分的发布队列：生成发布单、送进当前对话、查看最近失败原因和已发布链接 |
| **账号** | 小红书/抖音账号台账：账号名、昵称、登录状态、默认可见范围、创作者中心链接。**不保存密码、Cookie 或令牌** |
| **数据** | 发布状态与数据监控：已发布目标、平台审核中/未通过、失败/超时、账号未登录、逾期提醒；每个已发布作品在小红书/抖音页面上实际可见的浏览、点赞、评论、收藏、分享、涨粉快照及较上次的变化 |

流程：

```text
草稿 ──(标记待发布)──> 待发布 ──(生成发布单)──> 发布中
  ▲                      │                        ├──成功并在平台页面核实──> 已发布
  └────────退回草稿───────┘                        └──失败/需处理──> 待发布（带原因，可重试）
```

没有团队审核：草稿由你自己标记为待发布。修改文案不会自动改变草稿/待发布状态；发布前会再次校验标题长度、文案长度、素材文件和账号登录状态。发布中、已发布内容只读；已发布或进行中的平台目标不能从内容里移除。

## AI 写文案怎么用

在「内容」里新建或编辑一条内容时，填写：

- **工作标题**
- **备注 / 写作要求**：选题、给谁看、要点、风格、不要写什么
- 可选：已有正文、平台文案和标签

然后点 **「AI 生成文案」**。Host 侧会用 DSH 当前默认模型（`agentDefaultModel`；取不到时退回活跃会话的模型或第一个可用 provider）生成并回填：

| 字段 | 说明 |
|---|---|
| `titleXhs` | 小红书标题，不超过 20 字 |
| `body` | 小红书正文，不超过 1000 字 |
| `captionDouyin` | 抖音文案，不超过 1000 字 |
| `tags` | 3–6 个不带 `#` 的标签 |
| `title` | 只有工作标题为空时才回填 |

生成的文案只填入编辑表单，**不会自动保存**；你可以继续改，再点「保存」。没有在设置里配置可用模型时，面板内会显示明确错误，表单仍可手写保存。

实现位置：

- `POST /selfmedia-workbench/write`（`auth: 'required'`，和 state/action 路由同一道 DSH 门禁）接收写作要求、标题、现有文案、平台、格式；不接收也不返回任何模型密钥。
- `writing.js` 负责模型路由、请求和 JSON 解析；结果按平台字数上限截断，`tags` 去重并去掉 `#`。
- 模型返回不是有效 JSON 时给出「模型返回的内容不是有效 JSON，请重试」，不会把异常塞进正文。

也可以直接在当前对话里说「按这条备注帮我写文案并写进工作台」，由 Agent 调用 `smw_get` → 写稿 → `smw_update` 只改文案字段。工作台里的备注也会作为写作要求被读取。

## 生图模型怎么填（DeepSeek 不能生图）

**DeepSeek 的默认文本模型没有图片生成能力，工作台不会假装能画。** 文案仍可用默认模型；要生成封面/配图，需要用户填写一个能生图的模型。工作台里有两处引导：

- 尚未配置时，普通页签顶部会出现「生图模型还没填写」提示条，按钮「填写生图模型」打开设置弹窗；右上角设置图标也能打开。
- 内容编辑表单的「AI 生成配图」区域会说明「DeepSeek 默认文本模型不能生图；要先填写一个能生图的模型」，并给出同一个「填写生图模型」按钮。

设置弹窗需要填写：

| 字段 | 说明 |
|---|---|
| 接口地址 | OpenAI 兼容的图片服务地址，例如 `https://…/v1`；工作台会调用 `POST {接口地址}/images/generations` |
| 生图模型名 | 服务商提供的图片模型 ID；DeepSeek 的文字模型名不能代替 |
| API Key | 你的图片服务密钥；已保存时留空表示不修改，只显示尾号 |
| 生成图片尺寸 | 竖图 1024×1536（推荐小红书封面）/ 方图 1024×1024 / 横图 1536×1024 |

保存后，在内容编辑页输入一句画面描述（可以留空，会退回到标题/备注）点「AI 生成配图」。工作台把生成的 PNG/JPEG/WebP 存到 `$DSH_HOME/storages/selfmedia-workbench/generated/`，把**绝对路径**加入素材列表；点保存内容后生效。生成会消耗你填写的图片服务额度，生成结果仍需人工检查。

安全与范围：

- API Key 只存在独立的 `settings.json` 里（和内容 `state.json` 分开，写入时尝试设 600 权限），HTTP 响应和浏览器只拿到 `hasKey` 与末四位；不写进内容、发布单、对话或系统提示。
- 目前只支持 OpenAI 兼容的 `POST {baseUrl}/images/generations`（返回 `data[0].b64_json` 或 `data[0].url`）。还没接 DSH 订阅生图工具（例如 `dsh-plugin-subscriptions` 的 `image_generate`）或阿里云百炼的专有协议；需要的话可以后续补。
- 图片请求由 Host 侧发到用户填写的地址，失败时会返回可读错误（鉴权失败、404、无图片、超时等），并会抹掉错误信息里的 API Key。

## 发布状态和数据监控

「数据」页由两部分组成：

1. **工作台自己实时算的流程状态**（页面每 5 秒刷新）：每个平台目标的实际发布状态（待执行 / 发布中 / 已发布 / 失败 / 需处理）、已发布数量、账号是否待登录/过期、内容是否逾期；发布单超过 15 分钟没回写会提示「可能卡住」，平台状态为未通过/已下架、数据超过 24 小时未更新也会进入「需要关注」。
2. **平台页面上的真实状态与数据快照**：只记录在创作者中心页面上看到的数字和状态，不调用小红书/抖音私有接口，不估算。

在「数据」页点 **「从平台刷新数据」**，工作台会往当前对话发送一条只读巡检任务，让 Agent 用内置 computer use：

- 打开小红书「笔记管理」/抖音「内容管理」，按标题、发布时间、封面、可见范围找到对应作品；
- 读取页面显示的平台状态（审核中 / 已发布 / 私密 / 未通过 / 已下架等）和可见数据；
- 调用 `smw_monitor_report` 回写，每次写状态会更新核实时间；每次写数据会新增一份快照（最多保留 30 条），页面会显示较上次的增减。

刷新前已有的状态/数据不会被清空。登录失效、验证码或风控页会停下说明卡点，不绕过；修改、删除、重新发布作品都不在巡检范围内。

`state.json` 中每个平台目标新增：

- `moderation`：`{ state, note, checkedAt, evidence }`，`state` 取 `unknown / reviewing / live / private / rejected / removed`；
- `metrics`：最近一次数据快照 `{ views, likes, comments, favorites, shares, followers, capturedAt, note }`；
- `metricsHistory`：最近 30 条数据快照，用于计算变化。

## 发布怎么工作

工作台**不直接调用**小红书/抖音接口，也不假装发布成功：

1. 在「内容」里把文案、小红书标题（≤20 字）、抖音文案、素材绝对路径补齐，点「标记待发布」。
2. 在「账号」里确认浏览器已经登录平台账号，并把账号状态手工改成「已登录可用」。
3. 在「发布」或内容详情里点「生成发布单」，选账号和可见范围（默认**仅自己可见**）。
4. 工作台把 `runId`、标题/文案、标签、素材路径、发布页地址和操作约束写进发布单，**送进当前会话的输入框**。如果没有可用输入框，会把发布单复制到剪贴板并提示粘贴。
5. 当前会话的 Agent 必须用 DSH 内置 **computer use**（`cua_run_code`）操作桌面浏览器，按发布单执行；完成后调用 `smw_publish_report` 回写。
6. 只有 Agent 在平台页面核实作品出现并传 `verified:true` 才记为已发布；登录失效、验证码、二次验证、风控弹窗或页面不可识别时，必须停下并记录为 `blocked` 或 `failed`。

「computer use」是 DSH 内置能力，默认关闭。本插件的 bundle patch 会把 `ui-cua` 打开并允许系统键鼠请求（浏览器页面操作常常需要）。不想让本插件管理它，可以删掉 `cordis.patch.yml` 里的 `ui-cua` 覆盖条，再在「插件 → 内置插件配置 → 自动电脑操作」手动开关。实时应用权限仍由 DSH 自己的授权流程管理。

## 安装与入口

把本目录安装到 DSH profile：

```text
plugin_manager { action: "install_bundle", target: "<绝对路径>/selfmedia-workbench" }
```

或在「插件 → 添加插件」选择本目录。安装后，**左侧导航面板列表**会出现「自媒体工作台（个人版）」（和「插件」「外贸工作台」「自动化任务」等同一组），点击即打开整页工作台；不占用右侧栏或输入框。

> 左侧原有的「自媒体工作台」是旁边另一个单人创作插件 `dsh-media-desk` 的入口。本插件使用带“个人版”后缀的独立入口，两者不冲突；停用哪个都不会影响另一个的数据。

## 界面

- **外壳参考 dsh-media-desk**：整页铺满主区域；顶部是悬浮的磨砂玻璃胶囊导航，当前页用主色填充；页面背景有三团缓慢漂移的环境光晕；每个页签有独立的大号轻量标题和统计副标题。
- **颜色与材质**：全部颜色走 DSH 语义 token（`label-*`、`bg-layer-*`、`button-primary-*`、`border-l*`、`elevation-*`、`radius-*`），浅色/深色主题自动跟随；面板用 `bg-layer-2` + 柔和阴影。
- **看板**：四列「草稿 / 待发布 / 发布中 / 已发布」；列使用 `interactive-bg-hover` 背景，卡片使用 `bg-layer-2` + 柔和阴影，悬停时轻微上浮。
- **内容**：搜索、状态、平台筛选；卡片网格，悬停上浮。
- **详情**：宽屏两栏——文案/素材/备注与发布目标；生成发布单为居中玻璃遮罩弹窗。
- 所有控件保留键盘焦点样式，并遵守 `prefers-reduced-motion`；窄容器自动切换为单列布局。

依赖：DSH `^0.3.0-rc.2`。不需要额外 npm 依赖。

## 数据与 v1 迁移

- 唯一数据源：`$DSH_HOME/storages/selfmedia-workbench/state.json`（默认 `~/.dsh/storages/selfmedia-workbench/state.json`）。
- 当前内容结构为 `v: 3`：只有 `accounts` 和 `items`，没有 `members`、`activity`；内容没有 `ownerId`、`reviewerId`、`checks`、`comments`，新增个人 `notes` 字段；平台目标带有 `moderation`、`metrics`、`metricsHistory` 监控字段。
- 生图模型配置单独存在 `$DSH_HOME/storages/selfmedia-workbench/settings.json`（不属于内容数据，也不含平台账号密码/Cookie）。
- 第一次读取旧 `v: 1` 或 `v: 2` 数据会自动迁移并写回：
  - `idea` / `editing` / `review` → `draft`，`approved` → `ready`；
  - 删除成员、活动、负责人、审核人、检查项和评论字段；
  - 旧审核意见与评论合并进 `notes`（标注“旧版审核意见 / 旧版评论”），保留内容与所有发布记录；
  - 账号和发布目标原样保留。
- UI 只通过动作接口改数据，不做整份 store 覆盖；所有改动带修订号 `rev`，写入用原子 rename，损坏文件会保留为 `state.json.corrupt-<时间>.json`。
- UI 的 `/selfmedia-workbench/state`、`/action`、`/write`、`/image-settings` 和 `/image-generate` 都以 `auth: 'required'` 注册到 `webServer`：由 DSH 0.3 的 WebServer/Connection 在进入 handler 之前完成 Host/Origin 与登录凭据验证，不开放匿名访问。
- 第一次打开会初始化 2 个待确认登录的账号和 4 条示例内容（草稿 2、待发布 1、已发布 1）。示例数据可在「看板」顶部一键清除，保留账号和你的真实内容。
- 没有云端。素材只存本地绝对路径或 http(s) 链接；发布单把路径交给 computer use，由会话里的 Agent 上传。`demo/sample-cover.png` 是一次发布演练用的示例封面。

## 给 Agent 的工具

与 UI 共用 `actions.js` 的同一套实现，共 11 个：

| 工具 | 作用 |
|---|---|
| `smw_list` | 查内容、发布队列、账号、统计、发布监控或总览（`items` / `queue` / `accounts` / `stats` / `monitor` / `all`） |
| `smw_get` | 读一条内容的完整信息（发布或写作前确认最新文案/素材/状态/备注） |
| `smw_create` / `smw_update` | 新建 / 修改内容（草稿状态） |
| `smw_transition` | 标记待发布（`mark_ready`）、退回草稿、归档、恢复 |
| `smw_begin_publish` | 校验后生成发布单、入队，返回完整 computer use 指令 |
| `smw_publish_report` | 回写开始、成功、失败、阻塞；成功需 `verified:true` |
| `smw_monitor_report` | 回写平台页面实际看到的状态（`state`）与数据（`metrics`），支持只写状态或只写数据；数据快照最多 30 条 |
| `smw_account_add` / `smw_account_update` | 账号台账 |
| `smw_clear_samples` | 清除示例内容，必须 `confirm:true` |

工具会触发与 UI 相同的拦截：草稿不能直接生成发布单；标题超过 20 字（小红书）、文案超过 1000 字、素材文件不存在、账号未标记已登录都会拒绝生成发布单；同一篇内容同时只能有一个平台在发布；已发布目标不重复入队。

已移除：`smw_review`、`smw_comment_add`、`smw_member_add`，以及审核/成员相关的动作和字段。

## 校验与测试

```powershell
# 语法检查（writing.js / settings.js / imagegen.js 也是 Host 模块）
node --check index.js; node --check store.js; node --check actions.js; node --check tools.js; node --check writing.js; node --check settings.js; node --check imagegen.js; node --check client.js

# Host 业务测试（临时 DSH_HOME，不碰真实数据）
node test/core.mjs
node test/host.mjs
node test/image.mjs
```

测试覆盖：v1 团队数据迁移、v2 监控字段迁移、v3 初始化、创建草稿、标记待发布、没有审核动作、发布前校验、账号状态拦截、发布单内容、`verified` 成功、阻塞后重试、已发布只读、历史发布单只读、写入提示、平台状态回写、数据快照与较上次变化、监控告警、工具注册（11 个）、模型 JSON 解析与字数截断、持久化、清除示例、`/write` 路由（fake llm，不访问外网）。`test/image.mjs` 用本地假图片服务测试：设置校验、密钥不回显、保存时留空保留旧密钥、请求的模型/尺寸、base64 图片保存为 PNG、401 错误脱敏、空结果报错。

2026-12-15 的实现版本已安装到本机 `desktop` profile，并在本机 Chrome 的抖音创作者中心完成了一次真实图文发布演练（仅自己可见，内容管理页核实，「发布成功」）。2026-12-16 清空 5 条示例后，又通过小红书创作服务平台发布了一条仅自己可见的图文演练「发布演练：自媒体工作台」：上传图片、填写标题与正文、选择私有可见范围，发布成功后在「笔记管理」页核实到该笔记（平台当时显示「审核中」）。详见 [evidence/xhs-publish-2026-12-16.md](evidence/xhs-publish-2026-12-16.md)。

## 已知限制

- 界面目前只有中文（插件管理页标题/描述有中英文）。
- 没有真正的多人账号和权限；现在是单人本机工作台，数据保存在这一份文件里。
- 排期只做提醒和排序，不会定时自动发送；每次发布都要由会话里的 computer use 执行。
- AI 写文案依赖 DSH 当前配置的默认模型；生成结果仍需人工检查，不保证事实准确或符合平台规则。
- 平台发布页会变化，computer use 需要按页面实际可见控件操作；遇到登录、验证码、风控必须停下，不绕过。
- 平台状态和数据是**快照**，不是实时后台接口：需要点「从平台刷新数据」让 computer use 去页面看一次；未刷新时页面会明确显示快照时间/未核实，不会编造。
- 生图仅支持 OpenAI 兼容 `/images/generations`；不包含 DSH 订阅生图工具、百炼专有接口、图生图/局部重绘、图片预览；生成质量与计费由你填写的图片服务决定。
- 不包含素材上传、图片/视频预览；素材用绝对路径登记。
- 本期只允许 `xhs`、`douyin` 两个平台，其他平台会被服务端拒绝。

## 文件

```text
selfmedia-workbench/
├── package.json          # dsh.bundle.patch + dsh.client
├── cordis.patch.yml      # 打开 ui-cua + 插入工作台行
├── index.js              # state/action/write 路由、工具注册、系统提示
├── store.js              # v2 数据规范化、v1 迁移、种子、原子写、统计
├── actions.js            # 内容、状态流转、发布单、账号动作
├── writing.js            # DSH 默认模型 AI 写作与结果解析
├── settings.js           # 本机生图模型设置（密钥不回传）
├── imagegen.js           # OpenAI 兼容生图请求与图片落盘
├── tools.js              # 11 个 smw_* 工具
├── client.js             # 整页 UI（看板/内容/发布/账号/数据 + AI 写文案/生成配图）
├── icon.svg              # 原创建图标
├── locale/{zh,en}.json   # 插件管理页元数据
├── demo/                 # 示例封面与生成脚本
├── evidence/             # 一次真实 computer use 发帖的文字证据
├── test/core.mjs         # Host 业务测试
├── test/host.mjs         # HTTP 路由/工具注册/写作路由测试
├── test/image.mjs        # 生图设置与 OpenAI 兼容接口测试（本地假服务）
└── docs/                 # 规划与验证记录
```

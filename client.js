/* Personal self-media workbench — client half.
 *
 * One full-page panel in the main column: board, content library (with AI
 * copywriting), per-platform publish queue and account ledger. Publishing is
 * orchestrated, not faked: the workbench queues a run and puts a computer-use
 * runbook into the current conversation; the agent writes the verified result
 * back through smw_* tools.
 */
window.__ModuleLoader__.load({
  id: '@local/selfmedia-workbench',
  factory(require) {
    'use strict';

    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useCallback } = React;

    const PANEL_ID = 'selfmedia-workbench';
    const BASE = '/selfmedia-workbench';

    /* ---------------------------------------------------------------- i18n */

    const T = {
      title: '自媒体工作台',
      sidebar_label: '自媒体工作台（个人版）',
      subtitle: '小红书、抖音和脉脉的内容写作、排期与发布',
      team_badge: '个人版',
      sync_ok: '已同步',
      tab_board: '看板',
      tab_content: '内容',
      tab_publish: '发布',
      tab_accounts: '账号',
      tab_monitor: '数据',
      tab_tracking: '追踪',
      tab_team: '团队',
      board_prepare: '准备中',
      board_review: '待审',
      board_approved: '待发布',
      board_publishing: '发布中',
      board_published: '已发布',
      board_lane_empty: '这里还没有内容',
      board_title: '内容流水线',
      board_sub: '把内容从选题推到发布，所有平台目标都在同一条线上。',
      content_title: '内容库',
      content_sub: '按状态和平台筛选，点开一条内容查看文案、素材与发布目标。',
      content_search_ph: '搜索标题或文案',
      notes_label: '备注 / 写作要求',
      notes_ph: '写给谁看、一个具体场景、你的判断或依据、看完想让他们做什么……AI 写文案时会读取这里。',
      writer_title: 'AI 写文案',
      writer_run: 'AI 生成文案',
      writer_running: '正在写…',
      writer_hint: '不会写就填四件事：给谁看 + 具体场景 + 你的判断/依据 + 看完做什么，再选一个写法路线。AI 会按平台重写，生成后仍可改，不会自动保存。',
      writer_need: '先写一句选题、要点或写作要求，再让 AI 生成文案。',
      writer_done: '文案已生成，检查并修改后记得保存。',
      image_settings: '生图模型设置',
      image_setup_title: '生图模型还没填写',
      image_setup_banner: 'DeepSeek 默认模型只能写文字，不能生图。填写一个能生图的模型后，就能在内容编辑里生成封面和配图。',
      image_setup_button: '填写生图模型',
      image_hint_notready: 'DeepSeek 默认文本模型不能生图。配好一个图片生成模型后，可在这里用 AI 生成封面/配图。',
      image_hint_ready: '用已配置的生图模型生成配图；生成后会把文件路径加入下面的素材，保存内容后生效。',
      image_prompt_label: '配图描述（可选）',
      image_prompt_ph: '例如：暖光下的木质书桌、一本打开的书、留白标题区，画面干净，无文字无水印',
      image_prompt_hint_ark: '火山方舟提示词建议：中文不超过 300 字、英文不超过 600 词，过长容易丢细节。',
      image_generate: 'AI 生成配图',
      image_generating: '正在生成配图…',
      image_need_prompt: '先写一句画面描述（或先填标题/备注），再生成配图。',
      image_done: '配图已生成并加入素材列表，保存内容后生效。',
      image_settings_intro: '内置火山方舟、阿里云百炼、智谱、硅基流动、OpenAI 官方等渠道预设：选一个渠道会自动填好 Base URL、默认模型和推荐尺寸，只需补上 API Key 就能测试/保存；也支持自定义 OpenAI 兼容服务。DeepSeek 的默认文本模型不能生图，不填也不影响写文案和发布。',
      image_provider: '模型渠道（选一个，自动填好）',
      image_provider_volcengine: '火山方舟（Seedream）',
      image_provider_aliyun: '阿里云百炼（Qwen-Image）',
      image_provider_zhipu: '智谱（GLM-Image）',
      image_provider_siliconflow: '硅基流动（Kolors / Qwen）',
      image_provider_openai: 'OpenAI 官方',
      image_provider_custom: '自定义 OpenAI 兼容',
      image_provider_hint: '选渠道会一键填好 Base URL、默认模型和推荐尺寸；只需要补上 API Key、按需微调，然后测试或保存。',
      image_base_url: '接口地址（Base URL）',
      image_base_url_ph: 'https://api.openai.com/v1',
      image_base_url_ph_ark: 'https://ark.cn-beijing.volces.com/api/v3',
      image_base_url_hint: '工作台会调用「接口地址 / images/generations」；接口地址填到 /v1 这一层即可。不同服务商地址不同，以服务商文档为准。',
      image_base_url_hint_ark: '方舟图片生成接口为 POST {Base URL}/images/generations；Base URL 填到 /api/v3 这一层，例如 https://ark.cn-beijing.volces.com/api/v3。不要填管控 API 的 open.volcengineapi.com，也不要带 /images/generations。',
      image_base_url_hint_aliyun: '百炼 OpenAI 兼容地址：北京 https://dashscope.aliyuncs.com/compatible-mode/v1；新加坡 https://dashscope-intl.aliyuncs.com/compatible-mode/v1。官方推荐换用业务空间专属域名 https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1（控制台可查 Workspace ID）。API Key 必须与地域一致。',
      image_base_warning_ark: '当前地址不是文档示例的方舟图片生成 Base URL，可能是管控 API、代理或其它地域；若不是有意使用代理/其它地域，请点右边的按钮填入文档地址。',
      image_fill_ark_base: '填入方舟默认地址',
      image_model: '生图模型',
      image_model_ph: '填你服务商提供的图片模型名，例如 gpt-image-1',
      image_model_ph_ark: 'Model ID，例如 doubao-seedream-4-0-250828；或 Endpoint ID：ep-xxxx',
      image_model_hint_ark: '填方舟控制台开通的 Model ID，或自定义推理接入点 Endpoint ID（ep-...）；不是 seedream 这样的系列名。以方舟控制台和图片生成 API 文档为准。',
      image_model_hint_aliyun: '百炼可用的 Qwen-Image 模型，如 qwen-image-3.0-pro / qwen-image-3.0 / qwen-image-2.1-pro / qwen-image-2.1-turbo；请先开通模型，以控制台当前可用列表为准。',
      image_model_hint_zhipu: '智谱可用 glm-image（推荐）、cogview-4-250304、cogview-4、cogview-3-flash；glm-image 适合中文海报与文字渲染。',
      image_model_hint_siliconflow: '硅基流动可填 Kwai-Kolors/Kolors、Qwen/Qwen-Image 等模型；不同模型支持的尺寸不同，可从下拉选择或按模型文档填写。',
      image_model_hint_generic: '填服务商提供的图片模型名，以服务商文档为准。',
      image_model_series_warning: '“seedream”是系列名，不是可调用的 Model ID。请填方舟控制台的 Model ID（如 doubao-seedream-4-0-250828）或 Endpoint ID（ep-...）。',
      image_api_key: 'API Key',
      image_api_key_saved: '已保存密钥（尾号 {hint}），留空表示不修改',
      image_api_key_new: '你的生图服务 API Key',
      image_api_key_needs_new: '接口地址已变，请重新输入这个服务的 API Key',
      image_api_key_hint: '密钥只保存在本机设置里，不会写进内容数据，也不会回传给浏览器显示；不要把它写进对话或发布单。',
      image_api_key_hint_ark: '填方舟 API Key（火山方舟控制台 → API Key 管理 → 创建 API Key 的长效 Key）；不是 IAM AccessKey/SecretKey。密钥只保存在本机设置里，不回显、不写进内容。',
      image_api_key_hint_aliyun: '填阿里云百炼 API Key（不是阿里云 AccessKey）；北京和新加坡的 Key 不通用，必须与接口地域一致。密钥只保存在本机设置里，不回显、不写进内容。',
      image_size: '生成图片尺寸',
      image_size_hint_ark: '可选 1K / 1.5K / 2K / 4K 分辨率档位（各模型支持不同：4K 仅 Seedream 4.0，1.5K 不支持 Seedream 4.0），也可选像素尺寸。固定竖图封面选 1024x1536。',
      image_size_hint_aliyun: '支持 auto 或 宽x高（如 1024x1536）；像素面积需在 512×512 到 2048×2048 之间、宽高比 1:8–8:1。',
      image_size_hint_zhipu: 'GLM-Image 长宽需在 1024–2048、为 32 的倍数、总像素不超过 2^22；CogView-4 为 512–2048、16 的倍数、总像素不超过 2^21。',
      image_size_hint_siliconflow: '不同模型预设不同：Kolors 可用 1024x1024 / 960x1280 等；Qwen/Qwen-Image 用 1328x1328 / 1664x928 / 1584x1056 等。',
      image_watermark: '在生成图中添加「AI 生成」水印',
      image_watermark_hint: '各渠道水印默认值不同：方舟默认加水印，关闭会传 watermark=false；百炼关闭会传 watermark=false；硅基流动关闭会传 X-Enable-Watermark:0（此时你需按平台要求自行添加显式水印）。请按发布平台及适用法规自行决定是否保留水印。',
      image_docs_label: '方舟文档：',
      image_docs_image: '接口文档',
      image_docs_key: '获取 API Key',
      image_model_note: 'DeepSeek 默认模型不能生图；模型名和接口地址以你选择的图片服务文档为准。可以先点「测试连接」验证，再保存；保存后到内容编辑页点「AI 生成配图」。生成会消耗该服务的额度。',
      image_saved: '生图模型设置已保存',
      image_test: '测试连接',
      image_testing: '测试中…',
      image_test_hint: '会向当前填写的服务真实发送一次小图生成请求，用来验证地址、模型和密钥（会消耗少量生图额度）；测试图只校验不保存，不会加入素材。换了接口地址时，需要重新输入该服务的 API Key。',
      image_test_ok: '连接成功：{model} 返回了可用的 {kind} 图片（{bytes} 字节，用时 {ms} 毫秒）。测试请求也可能已计费。',
      preview_title: '素材预览',
      preview_open: '点击查看大图',
      preview_close: '关闭预览',
      preview_loading: '正在加载预览…',
      preview_unavailable: '暂时无法预览：图片可能还没有保存到内容里，或预览权限不可用。生成图和已保存素材可直接预览。',
      image_generated_preview: '已生成，点击图片查看大图',
      tracking_title: '互动追踪',
      dashboard_monitor_title: '数据监控',
      dashboard_monitor_hint: '发布状态、审核提醒和平台数据快照',
      dashboard_tracking_hint: '每条作品的阅读 / 评论与账号级私信',
      tracking_note: '点「一键刷新数据」会自动读取每条作品的阅读、评论和账号私信；只读页面数字，不修改内容。',
      tracking_refresh_all: '一键刷新数据',
      tracking_sent: '刷新任务已送进当前对话；完成后数据会自动显示在这里。',
      tracking_nochat: '当前没有可用的对话输入框；请到对话里说「刷新自媒体工作台的阅读、评论和私信数据」。',
      tracking_details_summary: '数据口径说明',
      tracking_details: '1）阅读/浏览、评论都只来自平台页面实际显示的数字，并会记录快照时间。2）小红书/抖音/脉脉通常只在消息中心显示账号级私信数，不按作品拆分，所以私信单独按账号展示「未读 / 今日新增 / 会话总数」；只有作品页面明确显示归属该作品的私信/咨询数时，作品行才显示「作品私信」。3）刷新只读：不打开聊天、不读取私信内容、不回复、不标记已读；登录失效、验证码或风控会停下。4）这些是页面快照，不是实时接口，不会自动轮询。',
      tracking_refresh_metrics: '刷新阅读与评论',
      tracking_refresh_inbox: '刷新私信数据',
      tracking_posts_title: '每条作品的阅读与评论',
      tracking_no_posts: '还没有已发布的作品；发布成功并核实后，这里会出现每条作品的阅读和评论数据。',
      tracking_no_metrics: '还没有数据快照，点「刷新阅读与评论」用 computer use 查看平台页面。',
      tracking_views: '阅读 / 浏览',
      tracking_comments: '评论',
      tracking_comment_rate: '评论率',
      tracking_dm_per_post: '作品内私信',
      tracking_dm_note: '只有页面明确把私信 / 咨询数归属到这条作品时才有值；账号级私信见下方。',
      tracking_updated: '数据更新',
      tracking_never: '未拉取',
      tracking_previous: '较上次',
      tracking_inbox_title: '私信数据（账号级）',
      tracking_inbox_note: '小红书 / 抖音 / 脉脉通常在消息中心显示账号级私信数量，不按作品拆分。这里只读记录数量：不打开聊天、不读取私信内容、不回复、不标记已读。',
      tracking_inbox_empty: '还没有私信快照。点「刷新私信数据」，让 computer use 只读查看各平台消息 / 私信页面。',
      tracking_inbox_unread: '未读私信',
      tracking_inbox_today: '今日新增',
      tracking_inbox_conversations: '会话总数',
      tracking_inbox_none: '还没有私信快照',
      tracking_inbox_source: '来源：',
      tracking_inbox_updated: '同步于',
      tracking_inbox_accounts: '已获取 {captured}/{total} 个账号',
      tracking_inbox_sent: '私信数据巡检任务已送进当前对话，等 computer use 回写后会显示在这里。',
      tracking_inbox_nochat: '当前没有可用的对话输入框；请到对话里说「刷新自媒体工作台的私信数据」。',
      tracking_footer: '数字来自平台页面实际可见内容，不调用私有接口，不估算；登录失效、验证码或风控时会停下报告。',
      mark_ready: '标记待发布',
      reopen: '退回草稿',
      archive_action: '归档',
      restore_action: '从归档恢复',
      monitor_refresh: '从平台刷新数据',
      monitor_refresh_hint: '会向当前对话发一条只读巡检任务：用 computer use 在小红书/抖音/脉脉的作品管理页核对状态和实际数字，再回写到下面。',
      monitor_sent: '监控任务已送进当前对话，等待 computer use 在平台页面核实并回写。',
      monitor_nochat: '当前没有可用的对话输入框；请到对话里说「刷新自媒体工作台的平台数据」。',
      monitor_alert_title: '需要关注',
      monitor_no_alerts: '暂时没有需要关注的事项。',
      monitor_posts_title: '已发布作品',
      monitor_empty_posts: '还没有已发布的平台目标。发布成功并核实后，这里会显示平台状态和数据。',
      monitor_no_metrics: '还没有数据快照。点上方「从平台刷新数据」，让 computer use 只读查看作品管理页。',
      monitor_metrics_note: '只记录在平台页面实际看到的状态和数字，不调用私有接口，不估算；每次刷新会保存一份快照。',
      monitor_not_loaded: '监控数据还没加载完成，请稍候刷新。',
      monitor_open: '打开内容',
      monitor_snapshot: '上次数据快照',
      monitor_state_checked: '上次平台核实',
      monitor_unknown: '从未核实',
      auto_save_hint: '内容改动不会自动改变草稿/待发布状态；发布前会再次校验标题、文案和素材。',
      refresh: '刷新',
      new_content: '新建内容',
      from_article: '从文章链接生成',
      sample_banner: '当前是示例数据，方便先看流程。',
      sample_clear: '清空示例',
      sample_confirm: '清除所有示例内容？账号和你的真实内容会保留。',
      board_next: '接下来',
      board_next_desc: '待审、待发布与发布中的内容，按截止日排序。',
      board_queue: '发布动态',
      board_queue_empty: '发布队列是空的。',
      board_queue_desc: '生成发布单后，执行结果会回写到这里。',
      board_all: '查看全部',
      stat_review: '待审',
      stat_approved: '待发布',
      stat_publishing: '发布中',
      stat_published: '已发布',
      filter_all: '全部',
      filter_platform_all: '全部平台',
      content_empty: '还没有内容',
      content_empty_desc: '从一条选题开始，或者先清空示例数据。',
      publish_title: '发布队列',
      publish_desc: '每张发布单只发一个平台。生成后会把指令送进当前对话，由 DSH 用 computer use 操作浏览器；成功以平台页面核实为准。',
      publish_empty: '暂时没有可发布的平台目标',
      publish_empty_desc: '内容进入「待发布」后，会出现在这里。',
      publish_waiting: '待执行 / 发布中',
      publish_attention: '需要处理',
      publish_idle: '待生成发布单',
      publish_done: '已发布',
      publish_begin: '生成发布单',
      publish_retry: '重新生成',
      publish_resend: '送进对话',
      publish_copied: '任务已复制到剪贴板；请粘贴到当前对话里执行。',
      publish_sent: '发布单已送进当前对话，等待 computer use 执行。',
      publish_nochat: '发布单已生成，但当前没有可用输入框；请到「发布」页复制发布单。',
      publish_dialog: '生成发布单',
      publish_dialog_note: '生成后会把一条 computer use 指令送进当前对话。工作台会记录发布状态，不会绕过平台登录或验证码。',
      publish_account: '发布账号',
      publish_visibility: '可见范围',
      publish_confirm: '生成并送进对话',
      publish_precheck_title: '发布前检查',
      publish_precheck_ok: '内容检查通过，可以生成发布单。',
      publish_precheck_fix: '先修正下面的问题，再生成发布单：',
      publish_precheck_counts: '标题 {titleLen} 字 · 正文 {bodyLen} 字 · 素材 {materials} 个',
      detail_release: '解除卡住',
      publish_release_confirm: '解除这条卡住的发布单？只在你确认 Agent 已停止，或者超过 15 分钟没有任何回写时使用。解除后可以重新生成发布单；如果平台其实已经发出去，可能重复发帖，请先到平台确认。',
      publish_released: '发布单已解除占用，内容回到待发布。请先到平台确认没有已经发出的作品，再决定是否重试。',
      accounts_check_login: '检查登录状态',
      accounts_check_hint: '用 computer use 只读打开创作者中心，确认账号是否还处于登录状态；不会替你登录或输入验证码。',
      login_check_sent: '登录检查任务已送进当前对话，等待 computer use 核对后会更新账号状态。',
      login_check_nochat: '当前没有可用的对话输入框；请到对话里说「检查自媒体工作台的账号登录状态」。',
      accounts_firefox_setup: '准备 Firefox 容器',
      firefox_setup_sent: 'Firefox 容器准备任务已送进当前对话；首次登录和验证码需要你在 Firefox 里手动完成。',
      firefox_setup_nochat: '当前没有可用的对话输入框；请到对话里说「准备自媒体工作台的 Firefox 容器」。',
      skill_title: '创作技能',
      skill_hint: '让当前对话里的智能体加载专业 Skill 帮你改稿或找推广素材；技能只辅助创作，不会自动发布。AI 改写前的旧文案会保存在下方的「历史文案版本」。',
      skill_polish_label: '去 AI 味润色',
      skill_polish_hint: '调用 text-polish：去掉套话和机器味，保留事实和观点，按平台语气改写。',
      skill_aitoearn_label: 'AiToEarn 扩写 / 出图',
      skill_aitoearn_hint: '调用 aitoearn：标题角度、扩写、图片/视频素材。需要 DSH 已连接并授权 AiToEarn MCP；未连接时会提示如何授权；消耗积分前会先问你，不会代你发布。',
      skill_sent: '创作技能任务已送进当前对话；等它完成后回到详情查看改动。',
      skill_nochat: '当前没有可用的对话输入框；请到对话里说「对这条内容用 text-polish 润色」。',
      revisions_title: '历史文案版本',
      revisions_hint: '用 AI 技能、AI 写文案或手动编辑改过的旧文案会自动保存在这里，最多 20 个；恢复只替换文案，不改平台、素材、排期和状态。',
      revisions_restore: '恢复这版',
      restore_revision_confirm: '恢复这个历史版本？当前文案会先保存为一份历史版本，方便再切换回来。',
      revision_restored: '已恢复历史版本；当前文案已保存为新的历史版本。',
      publish_need_account: '这个平台还没有账号。',
      publish_need_ready: '账号还没有标记为「已登录可用」。请先到账号页确认，再生成发布单。',
      go_accounts: '去账号页',
      accounts_title: '账号台账',
      accounts_desc: '这里只记录账号和登录状态，不保存密码、Cookie 或令牌。发布前请手工确认账号已登录可用。',
      accounts_add: '添加账号',
      accounts_ready: '已登录可用',
      accounts_mark_ready: '标记已登录',
      accounts_mark_expired: '需要重新登录',
      accounts_pending: '待确认登录',
      accounts_expired: '需重新登录',
      accounts_edit: '编辑',
      accounts_empty: '还没有账号',
      team_title: '团队与动态',
      team_desc: '角色是协作分工，不是登录权限。所有改动都会留下记录。',
      team_members: '成员',
      team_add_member: '添加成员',
      team_name: '姓名',
      team_role: '岗位',
      team_note: '职责（可选）',
      team_activity: '最近动态',
      team_empty: '还没有动态。',
      team_data: '数据',
      team_storage: '本机共享存储 · 所有会话和工具读写同一份数据',
      detail_back: '返回',
      detail_edit: '编辑',
      detail_checks: '审核检查',
      detail_checks_hint: '三项都通过才能审核通过，进入待发布。',
      detail_copy: '文案',
      detail_materials: '素材',
      detail_materials_hint: '发布单会把这些绝对路径交给 computer use 上传。',
      detail_targets: '发布目标',
      detail_comments: '团队评论',
      detail_no_comments: '还没有评论。',
      detail_comment_ph: '写一条修改意见或交接说明…',
      detail_comment_add: '发送评论',
      detail_check_copy: '文案信息',
      detail_check_material: '素材与版权',
      detail_check_compliance: '合规与风险',
      detail_submit_review: '提交审核',
      detail_approve: '审核通过',
      detail_request_changes: '退回修改',
      detail_reopen: '重新打开编辑',
      detail_archive: '归档',
      detail_restore: '从归档恢复',
      detail_review_note: '审核意见',
      detail_review_note_ph: '退回修改时必填；通过时可选填。',
      detail_no_publish: '发布中，请等待当前会话的 computer use 结果。',
      detail_partial: '部分平台已发布，剩余平台待发布。',
      detail_xhs_title: '小红书标题',
      detail_xhs_body: '小红书正文',
      detail_douyin_caption: '抖音文案',
      detail_maimai_title: '脉脉标题（短标题）',
      detail_maimai_body: '脉脉动态正文',
      detail_work_title: '工作标题',
      detail_tags: '话题标签',
      detail_platform_no: '未选择',
      detail_published_at: '发布时间',
      detail_publish_now: '生成发布单',
      detail_resend: '送进对话',
      detail_last_error: '上次问题',
      detail_evidence: '取证',
      detail_runs: '执行记录',
      detail_empty_body: '还没有正文。',
      detail_empty_materials: '还没有素材。编辑内容，添加图片或视频的绝对路径。',
      form_new: '新建内容',
      form_edit: '编辑内容',
      form_title: '标题',
      form_title_ph: '一句话说清这条内容',
      form_title_xhs: '小红书标题',
      form_title_short: '短标题（小红书 / 脉脉）',
      form_title_xhs_ph: '不填就沿用工作标题，最多 20 字',
      form_body: '正文 / 口播文案',
      form_body_ph: '写清楚这条内容想说什么、给谁看。',
      form_caption: '抖音文案',
      form_caption_ph: '不填就沿用正文。',
      form_tags: '标签',
      form_tags_ph: '热红酒 居家教程 周末仪式感（用空格或逗号分开）',
      form_platforms: '目标平台',
      form_format: '形式',
      form_format_note: '图文',
      form_format_video: '视频',
      form_owner: '负责人',
      form_reviewer: '审核人',
      form_due: '截止日期',
      form_schedule: '计划发布时间',
      form_schedule_hint: '只做排期提示，不会自动发送。',
      form_materials: '素材',
      form_material_add: '添加一行',
      form_material_ph: 'C:\\path\\to\\cover.png',
      form_save: '保存',
      form_create: '创建内容',
      form_cancel: '取消',
      form_reset_hint: '内容改动会重置审核项，需要重新审核。',
      form_title_required: '先写一个标题。',
      form_body_required: '提交审核前需要正文。',
      note: '备注',
      platform_xhs: '小红书',
      platform_douyin: '抖音',
      save_failed: '保存失败：',
      syncing: '同步中',
      offline: '工作台数据同步失败，显示的是上一份快照：',
      updated: '更新于 ',
      rev: '修订',
      loading: '正在打开工作台…',
      load_failed: '打不开工作台数据：',
      retry: '重试',
    };

    const STATUS = {
      draft: { label: '草稿', tone: 'info' },
      ready: { label: '待发布', tone: 'ready' },
      publishing: { label: '发布中', tone: 'busy' },
      published: { label: '已发布', tone: 'ok' },
      archived: { label: '已归档', tone: 'muted' },
    };

    const TARGET = {
      idle: { label: '未发布', tone: 'muted' },
      queued: { label: '待执行', tone: 'warn' },
      publishing: { label: '发布中', tone: 'busy' },
      published: { label: '已发布', tone: 'ok' },
      failed: { label: '失败', tone: 'danger' },
      blocked: { label: '需处理', tone: 'danger' },
    };

    const PLATFORM = {
      xhs: { name: '小红书', short: '小', cls: 'is-xhs', visibility: ['private', 'public'] },
      douyin: { name: '抖音', short: '抖', cls: 'is-douyin', visibility: ['private', 'friends', 'public'] },
      maimai: { name: '脉脉', short: '脉', cls: 'is-maimai', visibility: ['public'] },
    };

    const PLATFORM_IDS = ['xhs', 'douyin', 'maimai'];
    const WRITING_ROUTES = [
      { value: '自动判断', hint: '按内容自动选最合适的写法' },
      { value: '清单干货', hint: '3–5 个能马上用的要点' },
      { value: '场景教程', hint: '从一个具体场景讲到怎么做' },
      { value: '避坑指南', hint: '点出常见误区和代价' },
      { value: '对比取舍', hint: '讲清两种选择的适用边界' },
      { value: '观点讨论', hint: '先亮判断，再给依据' },
    ];

    function platformVisibility(platform) {
      return (PLATFORM[platform] && PLATFORM[platform].visibility) || ['private', 'public'];
    }

    const VIS = { private: '仅自己可见', friends: '好友可见', public: '公开' };

    const ACCOUNT_STATUS = {
      pending: { label: '待确认登录', tone: 'muted' },
      ready: { label: '已登录可用', tone: 'ok' },
      expired: { label: '需重新登录', tone: 'danger' },
    };

    const MODERATION = {
      unknown: { label: '平台状态未核实', tone: 'muted' },
      reviewing: { label: '审核中', tone: 'warn' },
      live: { label: '已发布', tone: 'ok' },
      private: { label: '已发布（私密）', tone: 'ok' },
      rejected: { label: '平台未通过', tone: 'danger' },
      removed: { label: '已删除/下架', tone: 'muted' },
    };

    const METRICS = [
      { key: 'views', label: '浏览' },
      { key: 'likes', label: '点赞' },
      { key: 'comments', label: '评论' },
      { key: 'favorites', label: '收藏' },
      { key: 'shares', label: '分享' },
      { key: 'followers', label: '涨粉' },
    ];

    const CHECK = [
      { key: 'copy', label: '文案信息', desc: '标题、正文和平台文案已核对' },
      { key: 'material', label: '素材与版权', desc: '图片/视频和授权可发布' },
      { key: 'compliance', label: '合规与风险', desc: '没有违禁词、误导或隐私问题' },
    ];

    const ROLE_TONE = {
      主理人: 'brand',
      运营: 'info',
      编导: 'ready',
      设计: 'warn',
      审核: 'danger',
      发布: 'ok',
    };

    const ICONS = {
      board: [h('rect', { key: 'a', x: 3.5, y: 3.5, width: 7, height: 7, rx: 1.6 }), h('rect', { key: 'b', x: 13.5, y: 3.5, width: 7, height: 7, rx: 1.6 }), h('rect', { key: 'c', x: 3.5, y: 13.5, width: 7, height: 7, rx: 1.6 }), h('rect', { key: 'd', x: 13.5, y: 13.5, width: 7, height: 7, rx: 1.6 })],
      content: [h('path', { key: 'a', d: 'M7 3.8h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.8a1 1 0 0 1 1-1Z' }), h('path', { key: 'b', d: 'M14 3.8V8h4M9 12h6M9 15.5h6M9 19h4' })],
      send: [h('path', { key: 'a', d: 'M21 3 10.2 13.8M21 3l-6.6 18-4.2-7.2L3 9.6 21 3Z' })],
      user: [h('circle', { key: 'a', cx: 12, cy: 8.2, r: 3.7 }), h('path', { key: 'b', d: 'M4.5 20c.7-3.6 3.4-5.6 7.5-5.6s6.8 2 7.5 5.6' })],
      team: [h('circle', { key: 'a', cx: 9, cy: 8, r: 3.2 }), h('path', { key: 'b', d: 'M2.8 19.5c.6-3.2 2.8-5 6.2-5s5.6 1.8 6.2 5' }), h('path', { key: 'c', d: 'M15.5 5.2a3 3 0 0 1 0 5.8M17 14.8c2.3.4 3.8 1.9 4.2 4.4' })],
      plus: [h('path', { key: 'a', d: 'M12 5v14M5 12h14' })],
      settings: [h('circle', { key: 'a', cx: 12, cy: 12, r: 3.1 }), h('path', { key: 'b', d: 'M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.8 5.8l1.5 1.5M16.7 16.7l1.5 1.5M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5' })],
      refresh: [h('path', { key: 'a', d: 'M20 7v5h-5M4 17v-5h5' }), h('path', { key: 'b', d: 'M6.1 8.2A7.5 7.5 0 0 1 19 10.5M4.9 13.5A7.5 7.5 0 0 0 17.9 15.8' })],
      back: [h('path', { key: 'a', d: 'm14.5 5-7 7 7 7' })],
      edit: [h('path', { key: 'a', d: 'M4 20h4.2L20 8.2 15.8 4 4 15.8V20Z' }), h('path', { key: 'b', d: 'm13.6 6.2 4.2 4.2' })],
      close: [h('path', { key: 'a', d: 'm6 6 12 12M18 6 6 18' })],
      check: [h('path', { key: 'a', d: 'm5 12.5 4.3 4.3L19 7' })],
      clock: [h('circle', { key: 'a', cx: 12, cy: 12, r: 8.5 }), h('path', { key: 'b', d: 'M12 7.5V12l3 2' })],
      link: [h('path', { key: 'a', d: 'M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1.4 1.4M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1.4-1.4' })],
      copy: [h('rect', { key: 'a', x: 8, y: 8, width: 11, height: 12, rx: 2 }), h('path', { key: 'b', d: 'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2' })],
      warn: [h('path', { key: 'a', d: 'M12 3.5 21.5 20h-19L12 3.5Z' }), h('path', { key: 'b', d: 'M12 9v5M12 17.2v.1' })],
      arrow: [h('path', { key: 'a', d: 'M5 12h14M13.5 6.5 19 12l-5.5 5.5' })],
      message: [h('path', { key: 'a', d: 'M4 5.5h16v11H9.2L4 20.5v-15Z' })],
      eye: [h('path', { key: 'a', d: 'M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12Z' }), h('circle', { key: 'b', cx: 12, cy: 12, r: 2.8 })],
      play: [h('path', { key: 'a', d: 'M8 5.5 19 12 8 18.5v-13Z' })],
      image: [h('rect', { key: 'a', x: 3.5, y: 4.5, width: 17, height: 15, rx: 2 }), h('circle', { key: 'b', cx: 9, cy: 10, r: 1.4 }), h('path', { key: 'c', d: 'm4.5 17 4.8-4.4 3.5 3 2.8-2.4 4 3.8' })],
      video: [h('rect', { key: 'a', x: 3.5, y: 5.5, width: 12.5, height: 13, rx: 2.2 }), h('path', { key: 'b', d: 'm16 10.2 4.5-2.4v8.4L16 13.8' })],
      file: [h('path', { key: 'a', d: 'M7 3.8h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.8a1 1 0 0 1 1-1Z' }), h('path', { key: 'b', d: 'M14 3.8V8h4' })],
      search: [h('circle', { key: 'a', cx: 10.8, cy: 10.8, r: 6.5 }), h('path', { key: 'b', d: 'm15.6 15.6 4.4 4.4' })],
      dot: [h('circle', { key: 'a', cx: 12, cy: 12, r: 4, fill: 'currentColor', stroke: 'none' })],
    };

    function Icon(props) {
      const size = props.size || 16;
      return h('svg', {
        className: `smw-icon ${props.className || ''}`,
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      }, ...(ICONS[props.name] || []));
    }

    /* --------------------------------------------------------------- helpers */

    function pad(n) {
      return String(n).padStart(2, '0');
    }

    function ymdLocal(date) {
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    function todayYmd() {
      return ymdLocal(new Date());
    }

    function dateLabel(value) {
      if (!value) return '';
      const today = todayYmd();
      const now = new Date();
      const tomorrow = ymdLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
      const yesterday = ymdLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
      if (value === today) return '今天';
      if (value === tomorrow) return '明天';
      if (value === yesterday) return '昨天';
      const parts = String(value).split('-');
      const label = `${Number(parts[1])}/${Number(parts[2])}`;
      return value < today ? `${label} 已逾期` : label;
    }

    function fmtDateTime(value) {
      if (!value) return '';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '';
      const day = ymdLocal(date);
      const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
      const today = todayYmd();
      const now = new Date();
      const tomorrow = ymdLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
      if (day === today) return `今天 ${time}`;
      if (day === tomorrow) return `明天 ${time}`;
      return `${date.getMonth() + 1}/${date.getDate()} ${time}`;
    }

    function relativeTime(value) {
      if (!value) return '';
      const time = new Date(value).getTime();
      if (Number.isNaN(time)) return '';
      const diff = Date.now() - time;
      if (diff < 60000) return '刚刚';
      if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
      if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
      if (diff < 7 * 86400000) return `${Math.floor(diff / 86400000)} 天前`;
      return fmtDateTime(value);
    }

    function localInputValue(iso) {
      if (!iso) return '';
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return '';
      return `${ymdLocal(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }

    function charLength(value) {
      return Array.from(String(value || '')).length;
    }

    function xhsTitle(item) {
      return item.titleXhs || item.title || '';
    }

    function douyinCaption(item) {
      return item.captionDouyin || item.body || '';
    }

    function targetsOf(item) {
      return (item.platforms || []).map((platform) => item.targets && item.targets[platform]).filter(Boolean);
    }

    function isStalePublishingTarget(target) {
      if (!target || !['queued', 'publishing'].includes(target.publishStatus)) return false;
      const run = (target.runs || [])[0];
      const anchor = target.lastAttemptAt || (run && run.createdAt) || '';
      const ts = Date.parse(anchor);
      return Number.isFinite(ts) && Date.now() - ts > 15 * 60 * 1000;
    }

    function accountName(state, accountId) {
      const account = (state.accounts || []).find((row) => row.id === accountId);
      return account ? account.name : '未绑定账号';
    }

    function accountBrowserEnvironment(account) {
      const mode = account && account.browserMode
        ? account.browserMode
        : account && account.firefoxContainer
          ? 'firefox-container'
          : account && account.browserProfile ? 'profile' : 'unbound';
      if (mode === 'firefox-container') return `Firefox 容器「${account.firefoxContainer || '未填'}」`;
      if (mode === 'profile') return `Chrome/Edge 资料「${account.browserProfile || '未填'}」`;
      return '未绑定（沿用当前窗口）';
    }

    function allAccountsFor(state, platform) {
      return (state.accounts || []).filter((account) => account.platform === platform);
    }

    async function copyText(text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (err) { /* fall through */ }
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(area);
        return ok;
      } catch (err) {
        return false;
      }
    }

    async function apiState() {
      const response = await fetch(`${BASE}/state`, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.error || `HTTP ${response.status}`);
      return data;
    }

    async function apiAction(action, payload) {
      const response = await fetch(`${BASE}/action`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...(payload || {}), action }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.error || `HTTP ${response.status}`);
      return data;
    }

    async function apiWrite(payload) {
      const response = await fetch(`${BASE}/write`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload || {}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      if (data.ok === false) throw new Error(data.error || 'AI 生成失败');
      return data.result;
    }

    async function apiGenerateArticle(payload) {
      const response = await fetch(`${BASE}/article-generate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload || {}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      if (data.ok === false) throw new Error(data.error || '从文章生成失败');
      return data;
    }

    async function apiImageSettings() {
      const response = await fetch(`${BASE}/image-settings`, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.error || `HTTP ${response.status}`);
      return data.image;
    }

    async function apiSaveImageSettings(payload) {
      const response = await fetch(`${BASE}/image-settings`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload || {}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.error || `HTTP ${response.status}`);
      return data.image;
    }

    async function apiGenerateImage(payload) {
      const response = await fetch(`${BASE}/image-generate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload || {}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      if (data.ok === false) throw new Error(data.error || 'AI 生成配图失败');
      return data.result;
    }

    async function apiTestImage(payload) {
      const response = await fetch(`${BASE}/image-test`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload || {}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      if (data.ok === false) throw new Error(data.error || '生图模型连接测试失败');
      return data.result;
    }

    function normalizeImageBaseUrl(value) {
      return String(value || '').trim().replace(/\/+$/, '').replace(/\/images\/generations$/i, '').replace(/\/+$/, '');
    }

    function isPreviewableImagePath(path) {
      return /\.(png|jpe?g|webp|gif|bmp)(?:[?#].*)?$/i.test(String(path || '').trim());
    }

    async function apiMaterialBlob(path) {
      const response = await fetch(`${BASE}/media?path=${encodeURIComponent(path)}`, { cache: 'no-store' });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${response.status}`);
      }
      return response.blob();
    }

    function useMaterialPreview(path) {
      const [state, setState] = useState({ status: 'idle', url: '', error: '' });
      useEffect(() => {
        let alive = true;
        let objectUrl = '';
        setState({ status: 'idle', url: '', error: '' });
        const value = String(path || '').trim();
        if (!value) return undefined;
        if (/^https?:\/\//i.test(value)) {
          setState({ status: 'ready', url: value, error: '' });
          return undefined;
        }
        if (!isPreviewableImagePath(value)) return undefined;
        setState({ status: 'loading', url: '', error: '' });
        apiMaterialBlob(value)
          .then((blob) => {
            if (!alive) return;
            objectUrl = URL.createObjectURL(blob);
            setState({ status: 'ready', url: objectUrl, error: '' });
          })
          .catch((err) => {
            if (alive) setState({ status: 'error', url: '', error: String((err && err.message) || err) });
          });
        return () => {
          alive = false;
          if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
      }, [path]);
      return state;
    }

    function MaterialThumb(props) {
      const preview = useMaterialPreview(props.path);
      const [broken, setBroken] = useState(false);
      useEffect(() => { setBroken(false); }, [preview.url]);
      if (preview.status !== 'ready' || broken) {
        return h('span', {
          className: `smw-thumb is-fallback${props.large ? ' is-large' : ''}`,
          title: preview.status === 'error' ? T.preview_unavailable : T.preview_loading,
          'aria-label': preview.status === 'error' ? T.preview_unavailable : T.preview_loading,
        }, h(Icon, { name: preview.status === 'loading' ? 'refresh' : 'image', size: props.large ? 28 : 17, className: preview.status === 'loading' ? 'smw-spin' : '' }));
      }
      return h('button', {
        type: 'button',
        className: `smw-thumb${props.large ? ' is-large' : ''}`,
        title: T.preview_open,
        'aria-label': T.preview_open,
        onClick: () => props.onOpen && props.onOpen(props.path),
      }, h('img', { src: preview.url, alt: T.preview_title, onError: () => setBroken(true) }));
    }

    function MaterialPreviewModal(props) {
      const preview = useMaterialPreview(props.path);
      useEffect(() => {
        const onKeyDown = (event) => { if (event.key === 'Escape') props.onClose(); };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
      }, [props.onClose]);
      if (!props.path) return null;
      return h('div', { className: 'smw-preview-backdrop', role: 'presentation', onMouseDown: (event) => { if (event.target === event.currentTarget) props.onClose(); } },
        h('div', { className: 'smw-preview-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': T.preview_title, onMouseDown: (event) => event.stopPropagation() },
          h('div', { className: 'smw-sheet-head' },
            h('div', { className: 'smw-sheet-title' }, T.preview_title),
            h('button', { type: 'button', className: 'smw-icon-btn', title: T.preview_close, 'aria-label': T.preview_close, onClick: props.onClose }, h(Icon, { name: 'close', size: 16 }))),
          preview.status === 'ready'
            ? h('img', { className: 'smw-preview-img', src: preview.url, alt: T.preview_title })
            : h('div', { className: 'smw-preview-empty' }, preview.status === 'loading' ? T.preview_loading : T.preview_unavailable),
          h('div', { className: 'smw-hint', style: { marginTop: 10, wordBreak: 'break-all' } }, props.path)));
    }


    /* ------------------------------------------------------------------ css */

    const CSS = `.smw-root{
  --smw-bg:var(--dsw-alias-bg-base,#f6f7f9);
  --smw-surface:var(--dsw-alias-bg-layer-1,#ffffff);
  --smw-surface-2:var(--dsw-alias-bg-layer-2,#f1f3f6);
  --smw-ink:var(--dsw-alias-label-primary,#1c2026);
  --smw-muted:var(--dsw-alias-label-secondary,#68717d);
  --smw-line:var(--dsw-alias-border-l1,rgba(24,30,40,.10));
  --smw-line-2:var(--dsw-alias-border-l2,rgba(24,30,40,.18));
  --smw-accent:var(--dsw-alias-brand-primary,#3d63e0);
  --smw-on-accent:var(--dsw-alias-bg-base,#ffffff);
  --smw-ok:var(--dsw-alias-state-success-primary,#1a7f4b);
  --smw-warn:var(--dsw-alias-state-warn-primary,#a06200);
  --smw-danger:var(--dsw-alias-state-error-primary,#c0342e);
  --smw-idle:var(--dsw-alias-state-idle-primary,#828b98);
  --smw-tint:color-mix(in srgb,var(--smw-accent) 9%,transparent);
  --smw-tint-2:color-mix(in srgb,var(--smw-accent) 15%,transparent);
  --smw-hover:color-mix(in srgb,var(--smw-ink) 5%,transparent);
  --smw-shadow-pop:0 24px 60px color-mix(in srgb,var(--smw-ink) 22%,transparent);
  --smw-font:var(--dsw-font-family,-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif);
  position:relative;display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;
  background:var(--smw-bg);color:var(--smw-ink);font-family:var(--smw-font);font-size:13px;line-height:1.5;
  -webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums;container-type:inline-size;
}
.smw-root *{box-sizing:border-box}
.smw-root button{font-family:inherit;color:inherit}
.smw-root a{color:var(--smw-accent);text-decoration:none}
.smw-root a:hover{text-decoration:underline}
.smw-root ::selection{background:color-mix(in srgb,var(--smw-accent) 22%,transparent)}
.smw-root :focus-visible{outline:2px solid var(--smw-accent);outline-offset:2px}
.smw-muted{color:var(--smw-muted)}
.smw-spacer{flex:1 1 auto}
.smw-sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}
.smw-icon{display:block;flex:0 0 auto}
.smw-spin{animation:smw-spin 1s linear infinite}
@keyframes smw-spin{to{transform:rotate(360deg)}}
@keyframes smw-pop{from{opacity:0;transform:translateY(6px) scale(.99)}to{opacity:1;transform:none}}
@keyframes smw-fade{from{opacity:0}to{opacity:1}}

/* ---------- masthead ---------- */
.smw-top{flex:0 0 auto;padding:22px 0 0}
.smw-top-inner{width:100%;max-width:1400px;margin:0 auto;padding:0 30px;display:flex;align-items:flex-start;gap:18px}
.smw-top-main{flex:1 1 auto;min-width:0}
.smw-title-row{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.smw-title{margin:0;font-size:25px;font-weight:650;letter-spacing:-.02em;line-height:1.22}
.smw-version-tag{display:inline-flex;align-items:center;height:21px;padding:0 8px;border-radius:6px;background:var(--smw-tint);color:var(--smw-accent);font-size:10.5px;font-weight:650;letter-spacing:.02em}
.smw-subtitle{margin:5px 0 0;font-size:12.5px;line-height:1.5;color:var(--smw-muted)}
.smw-top-actions{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding-top:2px}
.smw-sync-state{display:inline-flex;align-items:center;gap:6px;margin-right:4px;font-size:11px;color:var(--smw-muted);white-space:nowrap}
.smw-sync-dot{width:6px;height:6px;border-radius:50%;background:var(--smw-ok);flex:0 0 auto}
.smw-nav{flex:0 0 auto;margin-top:14px;border-bottom:1px solid var(--smw-line)}
.smw-nav-inner{width:100%;max-width:1400px;margin:0 auto;padding:0 22px;display:flex;align-items:stretch;gap:2px;overflow-x:auto;scrollbar-width:none}
.smw-nav-inner::-webkit-scrollbar{display:none}
.smw-nav-item{position:relative;display:inline-flex;align-items:center;gap:7px;height:44px;padding:0 14px;border:0;background:transparent;color:var(--smw-muted);font-size:13px;font-weight:550;white-space:nowrap;cursor:pointer;transition:color .15s}
.smw-nav-item:hover{color:var(--smw-ink)}
.smw-nav-item.is-active{color:var(--smw-ink);font-weight:650}
.smw-nav-item.is-active::after{content:"";position:absolute;left:12px;right:12px;bottom:-1px;height:2px;border-radius:2px 2px 0 0;background:var(--smw-accent)}
.smw-nav-item .smw-icon{opacity:.82}
.smw-nav-item.is-active .smw-icon{color:var(--smw-accent);opacity:1}
.smw-nav-count{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:6px;background:var(--smw-surface-2);color:var(--smw-muted);font-size:10.5px;font-weight:600;line-height:1}
.smw-nav-item.is-active .smw-nav-count{background:var(--smw-tint);color:var(--smw-accent)}
.smw-sync{margin:10px 30px 0;padding:8px 12px;border:1px solid color-mix(in srgb,var(--smw-danger) 26%,var(--smw-line));border-radius:10px;background:color-mix(in srgb,var(--smw-danger) 7%,transparent);color:var(--smw-danger);font-size:11.5px;line-height:1.5}
.smw-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:var(--smw-line-2) transparent}
.smw-scroll::-webkit-scrollbar{width:8px}
.smw-scroll::-webkit-scrollbar-thumb{background:var(--smw-line-2);border-radius:4px;border:2px solid var(--smw-bg)}
.smw-page{width:100%;max-width:1400px;margin:0 auto;padding:22px 30px 44px}
.smw-subpage{width:100%;max-width:1220px;margin:0 auto}
.smw-formpage{max-width:900px}

/* ---------- buttons ---------- */
.smw-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 14px;border-radius:10px;border:1px solid var(--smw-line-2);background:var(--smw-surface);color:var(--smw-ink);font-size:12.5px;font-weight:600;line-height:1;white-space:nowrap;cursor:pointer;transition:background .15s,border-color .15s,color .15s,opacity .15s}
.smw-btn:hover{background:var(--smw-hover);border-color:var(--smw-line-2)}
.smw-btn:active{transform:translateY(1px)}
.smw-btn:disabled{opacity:.42;cursor:not-allowed;transform:none}
.smw-btn.is-primary{background:var(--smw-accent);border-color:var(--smw-accent);color:var(--smw-on-accent)}
.smw-btn.is-primary:hover{background:color-mix(in srgb,var(--smw-accent) 86%,var(--smw-ink));border-color:color-mix(in srgb,var(--smw-accent) 86%,var(--smw-ink))}
.smw-btn.is-ghost{background:transparent;border-color:var(--smw-line);color:var(--smw-muted)}
.smw-btn.is-ghost:hover{background:var(--smw-tint);border-color:color-mix(in srgb,var(--smw-accent) 35%,var(--smw-line));color:var(--smw-accent)}
.smw-btn.is-danger{background:transparent;border-color:color-mix(in srgb,var(--smw-danger) 28%,var(--smw-line));color:var(--smw-danger)}
.smw-btn.is-danger:hover{background:color-mix(in srgb,var(--smw-danger) 8%,transparent);border-color:var(--smw-danger)}
.smw-btn.is-sm{height:29px;padding:0 10px;border-radius:8px;font-size:11.5px}
.smw-btn.is-icon{width:34px;padding:0}
.smw-btn.is-block{width:100%}
.smw-icon-btn{width:30px;height:30px;border-radius:9px;border:1px solid transparent;background:transparent;display:inline-flex;align-items:center;justify-content:center;color:var(--smw-muted);cursor:pointer;transition:background .15s,color .15s,border-color .15s}
.smw-icon-btn:hover{background:var(--smw-tint);color:var(--smw-accent);border-color:var(--smw-line)}
.smw-x-btn{flex:0 0 auto;width:29px;height:29px;border-radius:8px;border:1px solid var(--smw-line);background:transparent;color:var(--smw-muted);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.smw-x-btn:hover{color:var(--smw-danger);border-color:var(--smw-danger);background:color-mix(in srgb,var(--smw-danger) 7%,transparent)}

/* ---------- flow ribbon ---------- */
.smw-flow{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));background:var(--smw-surface);border:1px solid var(--smw-line);border-radius:16px;overflow:hidden;margin-bottom:22px}
.smw-flow-step{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:17px 18px 15px;border:0;border-right:1px solid var(--smw-line);background:transparent;text-align:left;cursor:pointer;transition:background .15s}
.smw-flow-step:last-child{border-right:0}
.smw-flow-step:hover{background:var(--smw-hover)}
.smw-flow-step::before{content:"";position:absolute;left:0;right:0;top:0;height:3px;background:var(--smw-muted);opacity:.55}
.smw-flow-step[data-tone="warn"]::before{background:var(--smw-warn);opacity:1}
.smw-flow-step[data-tone="accent"]::before{background:var(--smw-accent);opacity:1}
.smw-flow-step[data-tone="busy"]::before{background:var(--smw-warn);opacity:1}
.smw-flow-step[data-tone="ok"]::before{background:var(--smw-ok);opacity:1}
.smw-flow-label{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--smw-muted)}
.smw-flow-dot{width:6px;height:6px;border-radius:50%;background:var(--smw-muted)}
.smw-flow-step[data-tone="warn"] .smw-flow-dot{background:var(--smw-warn)}
.smw-flow-step[data-tone="accent"] .smw-flow-dot{background:var(--smw-accent)}
.smw-flow-step[data-tone="busy"] .smw-flow-dot{background:var(--smw-warn)}
.smw-flow-step[data-tone="ok"] .smw-flow-dot{background:var(--smw-ok)}
.smw-flow-value{font-size:27px;font-weight:650;line-height:1.15;letter-spacing:-.02em;color:var(--smw-ink)}
.smw-flow-sub{font-size:11px;line-height:1.45;color:var(--smw-muted)}

/* ---------- section intros ---------- */
.smw-section-intro{margin:0 0 14px;min-width:0}
.smw-intro-row{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap}
.smw-section-h{margin:0;font-size:16px;font-weight:650;line-height:1.35;letter-spacing:-.01em}
.smw-section-p{margin:4px 0 0;font-size:12px;line-height:1.55;color:var(--smw-muted);max-width:70ch}
.smw-info-line{display:flex;align-items:center;gap:8px;margin:0 0 16px;font-size:12px;line-height:1.55;color:var(--smw-muted)}
.smw-info-line .smw-icon{color:var(--smw-accent)}
.smw-pagefoot{margin-top:22px;padding-top:14px;border-top:1px solid var(--smw-line);font-size:11px;line-height:1.6;color:var(--smw-muted)}

/* ---------- shared badges / platform ---------- */
.smw-badge{display:inline-flex;align-items:center;gap:4px;height:21px;padding:0 7px;border-radius:6px;font-size:10.5px;font-weight:600;line-height:1;white-space:nowrap;background:var(--smw-surface-2);color:var(--smw-muted)}
.smw-badge-dot{width:5px;height:5px;border-radius:50%;background:currentColor}
.smw-badge[data-tone="ok"]{color:var(--smw-ok);background:color-mix(in srgb,var(--smw-ok) 10%,transparent)}
.smw-badge[data-tone="warn"]{color:var(--smw-warn);background:color-mix(in srgb,var(--smw-warn) 11%,transparent)}
.smw-badge[data-tone="danger"]{color:var(--smw-danger);background:color-mix(in srgb,var(--smw-danger) 10%,transparent)}
.smw-badge[data-tone="info"],.smw-badge[data-tone="brand"]{color:var(--smw-accent);background:var(--smw-tint)}
.smw-badge[data-tone="ready"]{color:var(--smw-accent);background:var(--smw-tint-2)}
.smw-badge[data-tone="busy"]{color:var(--smw-warn);background:color-mix(in srgb,var(--smw-warn) 13%,transparent)}
.smw-badge[data-tone="muted"]{color:var(--smw-muted);background:var(--smw-surface-2)}
.smw-plat{display:inline-flex;align-items:center;gap:5px;height:21px;padding:0 7px 0 3px;border-radius:6px;font-size:10.5px;font-weight:600;line-height:1;white-space:nowrap}
.smw-plat-mark{display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:4px;font-size:9px;font-weight:700;line-height:1;color:var(--smw-surface)}
.smw-plat.is-xhs{color:var(--smw-danger);background:color-mix(in srgb,var(--smw-danger) 8%,transparent)}
.smw-plat.is-xhs .smw-plat-mark{background:var(--smw-danger);color:var(--smw-on-accent)}
.smw-plat.is-douyin{color:var(--smw-accent);background:var(--smw-tint)}
.smw-plat.is-douyin .smw-plat-mark{background:var(--smw-accent);color:var(--smw-on-accent)}
.smw-chip{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:8px;border:1px solid var(--smw-line);background:transparent;color:var(--smw-muted);font-size:11.5px;font-weight:550;white-space:nowrap;cursor:pointer;transition:background .15s,border-color .15s,color .15s}
.smw-chip:hover{border-color:var(--smw-line-2);color:var(--smw-ink);background:var(--smw-hover)}
.smw-chip.is-on{background:var(--smw-tint-2);border-color:color-mix(in srgb,var(--smw-accent) 38%,var(--smw-line));color:var(--smw-accent)}
.smw-seg{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:10px;background:var(--smw-surface-2);border:1px solid var(--smw-line)}
.smw-seg-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 12px;border:0;border-radius:7px;background:transparent;color:var(--smw-muted);font-size:11.5px;font-weight:600;white-space:nowrap;cursor:pointer;transition:background .15s,color .15s}
.smw-seg-btn:hover{color:var(--smw-ink)}
.smw-seg-btn.is-on{background:var(--smw-surface);color:var(--smw-ink);box-shadow:0 1px 3px color-mix(in srgb,var(--smw-ink) 10%,transparent)}
.smw-count{font-size:11.5px;color:var(--smw-muted);white-space:nowrap}

/* ---------- inputs ---------- */
.smw-field{display:flex;flex-direction:column;gap:5px;margin-bottom:13px;min-width:0}
.smw-label{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;font-weight:600;color:var(--smw-muted)}
.smw-label em{font-style:normal;font-weight:400;opacity:.85}
.smw-input,.smw-textarea,.smw-select{width:100%;border:1px solid var(--smw-line-2);border-radius:10px;background:var(--smw-surface);color:var(--smw-ink);padding:8px 11px;font:inherit;font-size:12.5px;line-height:1.5;outline:0;transition:border-color .15s,box-shadow .15s;min-width:0}
.smw-input,.smw-select{height:36px;padding-top:0;padding-bottom:0}
.smw-textarea{resize:vertical;min-height:74px}
.smw-input:focus,.smw-textarea:focus,.smw-select:focus{border-color:var(--smw-accent);box-shadow:0 0 0 3px var(--smw-tint)}
.smw-input::placeholder,.smw-textarea::placeholder{color:var(--smw-muted);opacity:.65}
.smw-select{appearance:auto}
.smw-row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.smw-hint{font-size:11px;line-height:1.55;color:var(--smw-muted)}
.smw-hint.is-danger{color:var(--smw-danger)}
.smw-form-error{margin-bottom:12px;padding:9px 11px;border:1px solid color-mix(in srgb,var(--smw-danger) 26%,var(--smw-line));border-radius:10px;background:color-mix(in srgb,var(--smw-danger) 7%,transparent);color:var(--smw-danger);font-size:11.5px;line-height:1.55}
.smw-form-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px;padding-top:14px;border-top:1px solid var(--smw-line)}
.smw-divider{height:1px;background:var(--smw-line);margin:14px 0}

/* ---------- banner / empty ---------- */
.smw-banner{display:flex;align-items:center;gap:12px;margin:0 0 18px;padding:10px 12px 10px 14px;border-left:3px solid var(--smw-accent);border-radius:0 10px 10px 0;background:var(--smw-tint);font-size:12px;line-height:1.5;color:var(--smw-ink)}
.smw-banner-main{flex:1 1 auto;min-width:0}
.smw-empty{padding:38px 20px;text-align:center;color:var(--smw-muted)}
.smw-empty-icon{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:14px;background:var(--smw-tint);color:var(--smw-accent);margin-bottom:10px}
.smw-empty-title{font-size:14px;font-weight:600;color:var(--smw-ink)}
.smw-empty-desc{margin-top:5px;font-size:12px;line-height:1.6}
.smw-empty-panel{border:1px dashed var(--smw-line-2);border-radius:16px;background:color-mix(in srgb,var(--smw-surface) 55%,transparent)}
.smw-loading{flex:1 1 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:var(--smw-muted);font-size:12.5px}
.smw-loading .smw-icon{color:var(--smw-accent)}

/* ---------- board ---------- */
.smw-board{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;align-items:start}
.smw-lane{min-width:0;background:var(--smw-surface-2);border:1px solid var(--smw-line);border-radius:16px;padding:10px}
.smw-lane-head{display:flex;align-items:center;gap:7px;padding:3px 4px 9px}
.smw-lane-dot{width:7px;height:7px;border-radius:50%;background:var(--smw-idle)}
.smw-lane[data-tone="warn"] .smw-lane-dot{background:var(--smw-warn)}
.smw-lane[data-tone="accent"] .smw-lane-dot{background:var(--smw-accent)}
.smw-lane[data-tone="busy"] .smw-lane-dot{background:var(--smw-warn);box-shadow:0 0 0 3px color-mix(in srgb,var(--smw-warn) 16%,transparent)}
.smw-lane[data-tone="ok"] .smw-lane-dot{background:var(--smw-ok)}
.smw-lane-title{margin:0;font-size:12.5px;font-weight:650;line-height:1.35}
.smw-lane-count{display:inline-flex;align-items:center;justify-content:center;min-width:19px;height:19px;padding:0 5px;border-radius:6px;background:var(--smw-surface);color:var(--smw-muted);font-size:10.5px;font-weight:600}
.smw-lane-body{display:flex;flex-direction:column;gap:8px}
.smw-lane-empty{padding:16px 6px 12px;text-align:center;color:var(--smw-muted);font-size:11.5px;line-height:1.5}
.smw-kcard{display:flex;flex-direction:column;gap:8px;padding:11px;border:1px solid var(--smw-line);border-radius:12px;background:var(--smw-surface);cursor:pointer;transition:border-color .15s,background .15s}
.smw-kcard:hover{border-color:color-mix(in srgb,var(--smw-accent) 45%,var(--smw-line-2));background:color-mix(in srgb,var(--smw-surface) 94%,var(--smw-accent) 2%)}
.smw-kcard-top{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-height:21px}
.smw-kcard-title{font-size:13px;font-weight:600;line-height:1.45;color:var(--smw-ink);word-break:break-word}
.smw-kcard-meta{display:flex;align-items:center;flex-wrap:wrap;gap:4px 9px;font-size:11px;line-height:1.4;color:var(--smw-muted)}
.smw-owner{display:inline-flex;align-items:center;gap:5px;min-width:0}
.smw-owner-dot{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:5px;background:var(--smw-surface-2);color:var(--smw-muted);font-size:9.5px;font-weight:650;flex:0 0 auto}
.smw-kcard-date{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
.smw-kcard-date.is-danger{color:var(--smw-danger)}
.smw-kcard-check{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
.smw-kcard-check.is-ok{color:var(--smw-ok)}
.smw-kcard-check.is-brand{color:var(--smw-accent)}

/* ---------- content library ---------- */
.smw-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:9px;margin:0 0 16px}
.smw-search{position:relative;flex:0 1 260px;min-width:150px}
.smw-search .smw-icon{position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--smw-muted);pointer-events:none}
.smw-search input{width:100%;height:36px;padding:0 11px 0 33px;border:1px solid var(--smw-line-2);border-radius:10px;background:var(--smw-surface);color:var(--smw-ink);font:inherit;font-size:12.5px;outline:0;transition:border-color .15s,box-shadow .15s}
.smw-search input:focus{border-color:var(--smw-accent);box-shadow:0 0 0 3px var(--smw-tint)}
.smw-search input::placeholder{color:var(--smw-muted);opacity:.65}
.smw-select-wrap{min-width:118px}
.smw-select-wrap .smw-select{height:36px;font-size:12px;background:var(--smw-surface)}
.smw-toolbar-spacer{flex:1 1 auto}
.smw-content-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:14px}
.smw-ccard{display:flex;flex-direction:column;gap:9px;min-width:0;padding:16px;border:1px solid var(--smw-line);border-radius:14px;background:var(--smw-surface);cursor:pointer;transition:border-color .15s,background .15s}
.smw-ccard:hover{border-color:color-mix(in srgb,var(--smw-accent) 45%,var(--smw-line-2));background:color-mix(in srgb,var(--smw-surface) 95%,var(--smw-accent) 2%)}
.smw-ccard-top{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.smw-ccard-title{margin:0;font-size:15px;font-weight:600;line-height:1.45;word-break:break-word}
.smw-ccard-body{margin:0;font-size:12px;line-height:1.65;color:var(--smw-muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-wrap;word-break:break-word}
.smw-ccard-foot{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px;margin-top:auto;padding-top:4px;font-size:11px;line-height:1.5;color:var(--smw-muted)}

/* ---------- publishing table ---------- */
.smw-pub-group{margin:0 0 22px}
.smw-group-head{display:flex;align-items:center;gap:8px;margin:0 0 8px}
.smw-group-title{margin:0;font-size:12.5px;font-weight:650;line-height:1.4;color:var(--smw-ink)}
.smw-group-count{font-size:11px;color:var(--smw-muted)}
.smw-pub-table{background:var(--smw-surface);border:1px solid var(--smw-line);border-radius:14px;overflow:hidden}
.smw-pub-head,.smw-pub-row{display:grid;grid-template-columns:minmax(190px,2.1fr) 92px minmax(130px,1.3fr) minmax(118px,1fr) minmax(140px,auto);align-items:center;gap:14px;padding-left:16px;padding-right:16px}
.smw-pub-head{padding-top:10px;padding-bottom:10px;border-bottom:1px solid var(--smw-line);background:var(--smw-surface-2);font-size:11px;font-weight:600;color:var(--smw-muted)}
.smw-pub-row{padding-top:13px;padding-bottom:13px;border-bottom:1px solid var(--smw-line);transition:background .15s}
.smw-pub-row:last-child{border-bottom:0}
.smw-pub-row:hover{background:color-mix(in srgb,var(--smw-surface-2) 45%,transparent)}
.smw-pub-cell{min-width:0;font-size:12px;line-height:1.5}
.smw-pub-title{font-size:13px;font-weight:600;line-height:1.45;word-break:break-word}
.smw-pub-sub{margin-top:3px;font-size:11px;line-height:1.5;color:var(--smw-muted);word-break:break-word}
.smw-pub-err{margin-top:3px;font-size:11px;line-height:1.5;color:var(--smw-danger);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}
.smw-pub-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:6px}
.smw-pub-link{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;color:var(--smw-accent);max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.smw-pub-ok{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;color:var(--smw-ok);white-space:nowrap}

/* ---------- panels / cards ---------- */
.smw-panel,.smw-card{background:var(--smw-surface);border:1px solid var(--smw-line);border-radius:16px;padding:18px;min-width:0}
.smw-panel-head{display:flex;align-items:center;gap:8px;margin-bottom:12px;min-height:22px}
.smw-panel-title{margin:0;font-size:14px;font-weight:650;line-height:1.4;letter-spacing:-.005em}
.smw-panel-sub{margin:-6px 0 12px;font-size:11.5px;line-height:1.55;color:var(--smw-muted)}
.smw-panel-count{font-size:11px;color:var(--smw-muted)}
.smw-panel-actions{margin-left:auto;display:flex;align-items:center;gap:6px}
.smw-progress{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;color:var(--smw-muted);white-space:nowrap}
.smw-progress.is-ok{color:var(--smw-ok)}
.smw-note-card{display:flex;align-items:flex-start;gap:8px;padding:10px 12px;border:1px solid var(--smw-line);border-radius:10px;background:var(--smw-surface-2);font-size:11.5px;line-height:1.6;color:var(--smw-muted)}
.smw-note-card .smw-icon{margin-top:2px;color:var(--smw-accent);flex:0 0 auto}
.smw-note-card.is-warn{border-color:color-mix(in srgb,var(--smw-warn) 30%,var(--smw-line));background:color-mix(in srgb,var(--smw-warn) 7%,transparent);color:var(--smw-ink)}
.smw-note-card.is-warn .smw-icon{color:var(--smw-warn)}
.smw-kv{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;padding:10px 12px;border:1px solid var(--smw-line);border-radius:10px;background:var(--smw-surface-2);font-size:11.5px}
.smw-kv-key{color:var(--smw-muted)}
.smw-kv-val{text-align:right;word-break:break-word}
.smw-meta{display:inline-flex;align-items:center;gap:3px;font-size:11px;color:var(--smw-muted);white-space:nowrap}
.smw-item-meta{display:flex;flex-wrap:wrap;align-items:center;gap:5px 12px;margin-top:8px}
.smw-item-meta .smw-meta{white-space:normal}

/* ---------- accounts ---------- */
.smw-acct-sections{display:flex;flex-direction:column;gap:22px}
.smw-subhead-row{display:flex;align-items:center;gap:8px;margin:0 0 10px}
.smw-subhead-title{margin:0;font-size:13px;font-weight:650;line-height:1.4}
.smw-acct-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:14px}
.smw-acct-card{display:flex;flex-direction:column;gap:12px;min-width:0;padding:16px;border:1px solid var(--smw-line);border-radius:14px;background:var(--smw-surface)}
.smw-acct-head{display:flex;align-items:flex-start;gap:10px}
.smw-acct-mark{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:11px;font-size:12px;font-weight:700;color:var(--smw-on-accent);background:var(--smw-accent)}
.smw-acct-mark.is-xhs{background:var(--smw-danger)}
.smw-acct-id{flex:1 1 auto;min-width:0}
.smw-acct-name{margin:0;font-size:14px;font-weight:650;line-height:1.4;word-break:break-word}
.smw-acct-handle{margin:2px 0 0;font-size:11.5px;line-height:1.5;color:var(--smw-muted);word-break:break-word}
.smw-facts{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;margin:0;padding:10px 12px;border-radius:10px;background:var(--smw-surface-2)}
.smw-facts-row{min-width:0}
.smw-facts-row.is-wide{grid-column:1/-1}
.smw-facts dt{font-size:10.5px;line-height:1.4;color:var(--smw-muted)}
.smw-facts dd{margin:2px 0 0;font-size:11.5px;font-weight:550;line-height:1.5;word-break:break-word}
.smw-acct-note{margin:0;font-size:11.5px;line-height:1.6;color:var(--smw-muted)}
.smw-acct-foot{display:flex;align-items:center;flex-wrap:wrap;gap:7px;margin-top:auto}

/* ---------- team ---------- */
.smw-team-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}
.smw-member-list{display:flex;flex-direction:column}
.smw-member{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--smw-line)}
.smw-member:last-child{border-bottom:0}
.smw-avatar{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:10px;background:var(--smw-surface-2);color:var(--smw-muted);font-size:12px;font-weight:650}
.smw-member-main{flex:1 1 auto;min-width:0}
.smw-member-name{font-size:12.5px;font-weight:600;line-height:1.4}
.smw-member-note{margin-top:1px;font-size:11px;line-height:1.45;color:var(--smw-muted)}
.smw-member-form{display:grid;grid-template-columns:1fr 110px;gap:10px;margin-top:14px;padding:12px;border:1px solid var(--smw-line);border-radius:12px;background:var(--smw-surface-2)}
.smw-member-form .smw-field{margin-bottom:0}
.smw-member-form .smw-field.is-wide{grid-column:1/-1}
.smw-member-form .smw-form-error{grid-column:1/-1;margin-bottom:0}
.smw-member-form .smw-form-actions{grid-column:1/-1;margin-top:0;padding-top:0;border-top:0}
.smw-activity-list{display:flex;flex-direction:column}
.smw-activity-row{display:grid;grid-template-columns:8px minmax(0,1fr);gap:9px;align-items:start;padding:10px 0;border-bottom:1px solid var(--smw-line)}
.smw-activity-row:last-child{border-bottom:0}
.smw-activity-dot{width:6px;height:6px;border-radius:50%;background:var(--smw-line-2);margin-top:6px}
.smw-activity-dot.is-brand{background:var(--smw-accent)}
.smw-activity-text{font-size:12px;line-height:1.55;word-break:break-word}
.smw-activity-meta{margin-top:2px;font-size:10.5px;line-height:1.45;color:var(--smw-muted)}

/* ---------- detail ---------- */
.smw-detail-head{margin:0 0 18px}
.smw-detail-bar{display:flex;align-items:center;gap:8px;margin-bottom:14px}
.smw-back{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border:1px solid var(--smw-line);border-radius:9px;background:var(--smw-surface);color:var(--smw-muted);cursor:pointer;transition:background .15s,color .15s,border-color .15s}
.smw-back:hover{color:var(--smw-accent);border-color:color-mix(in srgb,var(--smw-accent) 40%,var(--smw-line));background:var(--smw-tint)}
.smw-crumb{font-size:12px;color:var(--smw-muted)}
.smw-detail-kicker{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.smw-detail-title{margin:0;font-size:24px;font-weight:650;line-height:1.35;letter-spacing:-.015em;word-break:break-word;max-width:34em}
.smw-detail-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px 14px;margin-top:10px;font-size:11.5px;color:var(--smw-muted)}
.smw-detail-head .smw-note-card{margin-top:12px}
.smw-detail-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
.smw-detail-main,.smw-detail-side{display:flex;flex-direction:column;gap:16px;min-width:0}
.smw-detail-side{order:-1}
.smw-copy-section + .smw-copy-section{margin-top:16px;padding-top:16px;border-top:1px solid var(--smw-line)}
.smw-copy-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:4px;font-size:11px;font-weight:600;color:var(--smw-muted)}
.smw-copy-count{font-weight:400}
.smw-copy-count.is-danger{color:var(--smw-danger)}
.smw-copy-title{margin:0 0 10px;font-size:15px;font-weight:600;line-height:1.5;word-break:break-word}
.smw-copy-box{font-size:13px;line-height:1.75;color:var(--smw-ink);white-space:pre-wrap;word-break:break-word}
.smw-copy-box.is-scroll{max-height:240px;overflow-y:auto;padding-right:8px;scrollbar-width:thin;scrollbar-color:var(--smw-line-2) transparent}
.smw-copy-empty{font-size:12px;line-height:1.6;color:var(--smw-muted)}
.smw-tag-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:16px;padding-top:14px;border-top:1px solid var(--smw-line)}
.smw-tag{display:inline-flex;align-items:center;height:24px;padding:0 9px;border-radius:7px;background:var(--smw-tint);color:var(--smw-accent);font-size:11px;font-weight:550}
.smw-check-row{display:grid;grid-template-columns:24px minmax(0,1fr);gap:10px;align-items:start;padding:10px 0;border-bottom:1px solid var(--smw-line)}
.smw-check-row:last-of-type{border-bottom:0}
.smw-check-btn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;margin-top:1px;padding:0;border:1.5px solid var(--smw-line-2);border-radius:7px;background:transparent;color:var(--smw-on-accent);cursor:pointer;transition:background .15s,border-color .15s}
.smw-check-btn:hover{border-color:var(--smw-accent);background:var(--smw-tint)}
.smw-check-btn.is-on{background:var(--smw-accent);border-color:var(--smw-accent)}
.smw-check-btn:disabled{cursor:default;opacity:.72}
.smw-check-label{font-size:12.5px;font-weight:600;line-height:1.45}
.smw-check-desc{margin-top:1px;font-size:11px;line-height:1.45;color:var(--smw-muted)}
.smw-check-note{font-size:11.5px;line-height:1.55;color:var(--smw-warn);margin-top:10px}
.smw-check-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:12px}
.smw-review-box{margin-top:12px}
.smw-material-list{display:flex;flex-direction:column}
.smw-material-row{display:flex;align-items:flex-start;gap:9px;padding:10px 0;border-bottom:1px solid var(--smw-line)}
.smw-material-row:last-child{border-bottom:0}
.smw-material-icon{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:0 0 auto;border-radius:9px;background:var(--smw-surface-2);color:var(--smw-accent)}
.smw-material-main{flex:1 1 auto;min-width:0}
.smw-material-name{font-size:12px;font-weight:600;line-height:1.45;word-break:break-word}
.smw-material-path{margin-top:2px;font-size:10.5px;line-height:1.5;color:var(--smw-muted);word-break:break-all}
.smw-target-list{display:flex;flex-direction:column;gap:10px}
.smw-target-card{padding:12px;border:1px solid var(--smw-line);border-radius:12px;background:var(--smw-surface)}
.smw-target-top{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:7px}
.smw-target-title{font-size:12.5px;font-weight:600;line-height:1.5;word-break:break-word}
.smw-target-sub{margin-top:3px;font-size:11px;line-height:1.55;color:var(--smw-muted);word-break:break-word}
.smw-target-error{margin-top:5px;font-size:11px;line-height:1.55;color:var(--smw-danger);word-break:break-word}
.smw-target-link{margin-top:5px;font-size:11px;line-height:1.5;word-break:break-all}
.smw-target-foot{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:10px}
.smw-target-meta{font-size:10.5px;line-height:1.45;color:var(--smw-muted);min-width:0;flex:1 1 150px}
.smw-target-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.smw-comment{padding:11px 0;border-bottom:1px solid var(--smw-line)}
.smw-comment-list{display:flex;flex-direction:column}
.smw-comment:last-child{border-bottom:0}
.smw-comment-head{display:flex;align-items:center;gap:7px;margin-bottom:3px;font-size:11px;color:var(--smw-muted)}
.smw-comment-author{font-size:11.5px;font-weight:600;color:var(--smw-ink)}
.smw-comment-text{font-size:12px;line-height:1.65;white-space:pre-wrap;word-break:break-word}
.smw-comment-form{margin-top:12px;padding-top:12px;border-top:1px solid var(--smw-line)}
.smw-comment-form .smw-form-actions{margin-top:8px;padding-top:0;border-top:0}

/* ---------- forms ---------- */
.smw-form-section{margin-bottom:16px}
.smw-form-section-title{margin:0 0 10px;font-size:12px;font-weight:650;color:var(--smw-muted)}
.smw-material-row .smw-input{flex:1 1 auto}
.smw-form-actions+.smw-hint{margin-top:8px}

/* ---------- dialog ---------- */
.smw-backdrop{position:absolute;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:24px;background:color-mix(in srgb,var(--smw-ink) 36%,transparent);animation:smw-fade .16s ease}
.smw-sheet{width:100%;max-width:540px;max-height:86%;overflow-y:auto;background:var(--smw-surface);border:1px solid var(--smw-line);border-radius:18px;padding:20px;box-shadow:var(--smw-shadow-pop);animation:smw-pop .18s ease}
.smw-sheet-head{display:flex;align-items:flex-start;gap:10px;margin-bottom:8px}
.smw-sheet-title{flex:1 1 auto;margin:0;font-size:19px;font-weight:650;line-height:1.35;letter-spacing:-.01em}
.smw-sheet-note{margin:4px 0 14px;font-size:12px;line-height:1.65;color:var(--smw-muted)}
.smw-sheet-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:16px;padding-top:14px;border-top:1px solid var(--smw-line)}
.smw-toggle{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--smw-muted);cursor:pointer;white-space:nowrap}
.smw-toggle input{accent-color:var(--smw-accent);width:15px;height:15px;margin:0}

/* ---------- toast ---------- */
.smw-toast{position:absolute;left:50%;bottom:24px;z-index:40;max-width:min(520px,calc(100% - 40px));padding:10px 16px;border-radius:10px;background:var(--smw-ink);color:var(--smw-bg);font-size:12px;font-weight:550;line-height:1.5;text-align:center;box-shadow:0 10px 30px color-mix(in srgb,var(--smw-ink) 24%,transparent);transform:translateX(-50%);pointer-events:none;animation:smw-pop .18s ease}
.smw-toast[data-tone="error"]{background:var(--smw-danger);color:var(--smw-on-accent)}
.smw-toast[data-tone="warn"]{background:var(--smw-warn);color:var(--smw-on-accent)}

/* ---------- narrow containers ---------- */
@container (max-width: 1040px){
  .smw-pub-head,.smw-pub-row{grid-template-columns:minmax(170px,1.8fr) 82px minmax(110px,1fr) minmax(105px,.9fr) minmax(126px,auto);gap:10px;padding-left:14px;padding-right:14px}
}
@container (max-width: 1000px){
  .smw-board{grid-template-columns:1fr}
  .smw-lane-body{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}
}
@container (max-width: 900px){
  .smw-top-inner{padding-left:20px;padding-right:20px}
  .smw-page{padding-left:20px;padding-right:20px}
  .smw-nav-inner{padding-left:12px;padding-right:12px}
  .smw-sync-state{display:none}
  .smw-team-grid{grid-template-columns:1fr}
  .smw-pub-head{display:none}
  .smw-pub-table{border:0;background:transparent;border-radius:0;overflow:visible}
  .smw-pub-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 12px;padding:14px;margin-bottom:9px;border:1px solid var(--smw-line);border-radius:12px;background:var(--smw-surface)}
  .smw-pub-row:last-child{border-bottom:1px solid var(--smw-line)}
  .smw-pub-row:hover{background:var(--smw-surface)}
  .smw-pub-content{grid-column:1/-1}
  .smw-pub-cell[data-label]{display:flex;flex-direction:column;gap:2px;min-width:0}
  .smw-pub-cell[data-label]::before{content:attr(data-label);font-size:10px;font-weight:600;color:var(--smw-muted)}
  .smw-pub-actions{grid-column:1/-1;justify-content:flex-start}
}
@container (max-width: 780px){
  .smw-lane{padding:8px 10px 10px}
  .smw-content-grid,.smw-acct-grid{grid-template-columns:1fr}
  .smw-detail-side{order:-1}
  .smw-sheet{max-width:100%;border-radius:18px 18px 0 0;border-bottom:0;max-height:88%}
  .smw-backdrop{align-items:flex-end;padding:0}
  .smw-flow{grid-template-columns:1fr 1fr}
  .smw-flow-step:nth-child(2){border-right:0}
  .smw-flow-step:nth-child(-n+2){border-bottom:1px solid var(--smw-line)}
  .smw-row{grid-template-columns:1fr}
}
@container (max-width: 560px){
  .smw-top{padding-top:16px}
  .smw-top-inner{padding-left:14px;padding-right:14px;gap:10px}
  .smw-title{font-size:21px}
  .smw-top-actions .smw-btn.is-primary .smw-btn-label{display:none}
  .smw-top-actions .smw-btn.is-primary{width:34px;padding:0}
  .smw-page{padding:16px 14px 32px}
  .smw-nav-inner{padding-left:8px}
  .smw-nav-item{padding:0 10px}
  .smw-subtitle{font-size:11.5px}
  .smw-detail-title{font-size:21px}
  .smw-search{flex-basis:100%}
  .smw-toolbar-spacer{display:none}
  .smw-member-form{grid-template-columns:1fr}
  .smw-integration{font-size:11px}
  .smw-pagefoot{margin-top:16px}
}
@container (min-width: 980px){
  .smw-detail-layout{grid-template-columns:minmax(0,1.55fr) minmax(330px,1fr);align-items:start;gap:18px}
  .smw-detail-side{order:0}
}

/* ==========================================================================
   v0.3 · 对齐 dsh-media-desk 的版式与视觉语言：
   玻璃浮层导航 · 环境光晕 · 轻量大标题 · 分层表面 + 柔和阴影 · 药丸状态
   ========================================================================== */
.smw-root{
  --smw-ink:var(--dsw-alias-label-primary,#1c2026);
  --smw-ink-2:var(--dsw-alias-label-secondary,#5b6470);
  --smw-ink-3:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary,#7b8490));
  --smw-ink-4:var(--dsw-alias-label-caption,var(--dsw-alias-label-secondary,#8b939e));
  --smw-on-accent:var(--dsw-alias-label-primary-inverted,var(--dsw-alias-bg-base,#fff));
  --smw-accent:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary,#3d63e0));
  --smw-accent-hover:var(--dsw-alias-button-primary-hover,var(--smw-accent));
  --smw-link:var(--dsw-alias-link,var(--smw-accent));
  --smw-line:var(--dsw-alias-border-l2,rgba(130,136,148,.28));
  --smw-line-2:var(--dsw-alias-border-l4,rgba(130,136,148,.42));
  --smw-bg:var(--dsw-alias-bg-base,#f6f7f9);
  --smw-surface:var(--dsw-alias-bg-layer-2,#ffffff);
  --smw-surface-2:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--smw-ink) 6%,transparent));
  --smw-hover:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--smw-ink) 6%,transparent));
  --smw-active:var(--dsw-alias-interactive-bg-active,color-mix(in srgb,var(--smw-ink) 9%,transparent));
  --smw-glass:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 72%,transparent);
  --smw-elev-soft:var(--dsw-elevation-soft,0 1px 2px rgba(0,0,0,.05),0 8px 24px rgba(0,0,0,.04));
  --smw-elev-prominent:var(--dsw-elevation-prominent,0 18px 44px rgba(0,0,0,.18));
  --smw-r-xs:var(--dsw-radius-xs,4px);
  --smw-r-sm:var(--dsw-radius-sm,8px);
  --smw-r-md:var(--dsw-radius-md,12px);
  --smw-r-lg:var(--dsw-radius-lg,16px);
  --smw-r-xl:var(--dsw-radius-xl,20px);
  --smw-ease:cubic-bezier(.2,.8,.2,1);
  --smw-amber:#d39a2c;
  --smw-blue:#4176e6;
  --smw-violet:#8a5fe0;
  --smw-green:#2fa36c;
  --smw-red:#d13c35;
  --smw-serif-ref:"Songti SC","STSong","Noto Serif SC","Source Han Serif SC",Georgia,serif;
  position:relative;display:block;width:100%;height:100%;min-height:0;overflow:clip;
  background:var(--smw-bg);color:var(--smw-ink);font-family:var(--smw-font);font-size:14px;line-height:22px;
  -webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums;container-type:inline-size;
}
.smw-root a{color:var(--smw-link)}
.smw-root.smw-booting{display:flex;align-items:center;justify-content:center}
.smw-root.smw-booting .smw-loading{flex:0 0 auto;height:auto}

/* 环境光晕 */
.smw-ambient{position:absolute;inset:0;overflow:clip;pointer-events:none}
.smw-ambient i{position:absolute;width:56vmax;height:56vmax;border-radius:50%;filter:blur(70px);opacity:.5;animation:smw-drift 42s ease-in-out infinite alternate}
.smw-ambient i:nth-child(1){left:-18vmax;top:-24vmax;background:radial-gradient(circle,color-mix(in srgb,#d9e4ff 42%,var(--smw-bg)),transparent 68%)}
.smw-ambient i:nth-child(2){right:-14vmax;top:-8vmax;background:radial-gradient(circle,color-mix(in srgb,#f6e2ef 42%,var(--smw-bg)),transparent 68%);animation-delay:-14s}
.smw-ambient i:nth-child(3){left:22vmax;bottom:-34vmax;background:radial-gradient(circle,color-mix(in srgb,#e2f3e0 42%,var(--smw-bg)),transparent 68%);animation-delay:-28s}
@keyframes smw-drift{to{transform:translate3d(6vmax,4vmax,0) scale(1.12)}}

/* 外壳：顶栏浮层 + 绝对定位滚动页 */
.smw-shell{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:0}
.smw-topbar{position:absolute;z-index:30;left:0;right:0;top:0;display:flex;align-items:center;gap:8px;padding:14px 18px 14px max(18px,var(--dsh-frame-leading-clearance,0px));pointer-events:none}
.smw-topbar>*{pointer-events:auto}
.smw-topbar-spacer{flex:1 1 auto;pointer-events:none!important}
.smw-topbar .smw-nav{display:flex;align-items:center;gap:2px;padding:4px;border-radius:var(--smw-r-lg);background:var(--smw-glass);backdrop-filter:blur(24px) saturate(160%);-webkit-backdrop-filter:blur(24px) saturate(160%);box-shadow:var(--smw-elev-soft);overflow-x:auto;scrollbar-width:none;flex:0 1 auto;min-width:0;max-width:calc(100% - 230px)}
.smw-topbar .smw-nav::-webkit-scrollbar{display:none}
.smw-root .smw-topbar .smw-nav{margin:0;border-bottom:0}
.smw-topbar .smw-nav button{flex:0 0 auto;height:32px;padding:0 13px;border:0;border-radius:var(--smw-r-md);background:transparent;color:var(--smw-ink-2);font:inherit;font-size:13px;line-height:32px;white-space:nowrap;cursor:pointer;text-align:center;transition:background .18s var(--smw-ease),color .18s var(--smw-ease)}
.smw-topbar .smw-nav button:hover{background:var(--smw-hover);color:var(--smw-ink)}
.smw-topbar .smw-nav button.is-on{background:var(--smw-accent);color:var(--smw-on-accent);font-weight:500}
.smw-sync-chip{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px;border-radius:var(--smw-r-sm);background:var(--smw-glass);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);box-shadow:var(--smw-elev-soft);color:var(--smw-ink-3);font-size:12px;line-height:28px;white-space:nowrap}
.smw-sync-chip i{display:block;width:6px;height:6px;border-radius:50%;background:var(--smw-green)}
.smw-topbar .smw-icon-btn{width:36px;height:36px;padding:0;border:0;border-radius:var(--smw-r-md);background:var(--smw-glass);backdrop-filter:blur(24px) saturate(160%);-webkit-backdrop-filter:blur(24px) saturate(160%);box-shadow:var(--smw-elev-soft);color:var(--smw-ink-2)}
.smw-topbar .smw-icon-btn:hover{background:var(--smw-surface);color:var(--smw-ink)}
.smw-sync{position:absolute;z-index:35;top:64px;left:50%;transform:translateX(-50%);margin:0;max-width:calc(100% - 36px);padding:9px 14px;border:0;border-radius:var(--smw-r-md);background:color-mix(in srgb,var(--smw-red) 12%,var(--smw-surface));box-shadow:var(--smw-elev-soft);color:var(--smw-red);font-size:12px;line-height:18px}
.smw-content{position:relative;flex:1 1 auto;min-height:0}
.smw-root .smw-page{position:absolute;inset:0;width:auto;max-width:none;margin:0;padding:78px 28px 40px;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:var(--smw-line-2) transparent}
.smw-root .smw-page::-webkit-scrollbar{width:8px}
.smw-root .smw-page::-webkit-scrollbar-thumb{background:var(--smw-line-2);border-radius:4px;border:2px solid var(--smw-bg)}
.smw-root .smw-page-head{display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px;margin:0 0 22px}
.smw-root .smw-page-head-main{min-width:0}
.smw-root .smw-page-head h1{margin:0;font-size:34px;line-height:44px;font-weight:300;letter-spacing:-.015em;color:var(--smw-ink)}
.smw-root .smw-page-sub{margin:2px 0 0;color:var(--smw-ink-3);font-size:13px;line-height:20px}
.smw-root .smw-subpage{width:100%;max-width:1240px;margin:0 auto}
.smw-root .smw-formpage{max-width:900px}

/* 按钮 / 图标按钮 */
.smw-root .smw-icon-btn{border:0;border-radius:var(--smw-r-md);color:var(--smw-ink-2);background:transparent}
.smw-root .smw-icon-btn:hover{background:var(--smw-hover);color:var(--smw-ink)}
.smw-root .smw-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 14px;border:.5px solid var(--smw-line-2);border-radius:var(--smw-r-md);background:var(--smw-surface);color:var(--smw-ink);font-size:13px;font-weight:400;line-height:20px;white-space:nowrap;cursor:pointer;box-shadow:none;transition:background .15s,transform .25s var(--smw-ease),border-color .15s}
.smw-root .smw-btn:hover{background:var(--smw-hover);border-color:var(--smw-line-2)}
.smw-root .smw-btn:active{transform:scale(.97)}
.smw-root .smw-btn:disabled{opacity:.5;transform:none;cursor:default}
.smw-root .smw-btn.is-primary{background:var(--smw-accent);color:var(--smw-on-accent);border-color:transparent}
.smw-root .smw-btn.is-primary:hover{background:var(--smw-accent-hover);border-color:transparent}
.smw-root .smw-btn.is-ghost{background:transparent;border-color:transparent;color:var(--smw-ink-2)}
.smw-root .smw-btn.is-ghost:hover{background:var(--smw-hover);border-color:transparent;color:var(--smw-ink)}
.smw-root .smw-btn.is-danger{background:transparent;border-color:color-mix(in srgb,var(--smw-red) 40%,transparent);color:var(--smw-red)}
.smw-root .smw-btn.is-danger:hover{background:color-mix(in srgb,var(--smw-red) 10%,var(--smw-surface));border-color:var(--smw-red);color:var(--smw-red)}
.smw-root .smw-btn.is-sm{height:28px;padding:0 10px;border-radius:var(--smw-r-sm);font-size:12px}
.smw-root .smw-btn.is-icon{width:36px;padding:0}
.smw-root .smw-topbar .smw-new-btn{height:36px;padding:0 13px;border:0;border-radius:var(--smw-r-md);background:var(--smw-glass);backdrop-filter:blur(24px) saturate(160%);-webkit-backdrop-filter:blur(24px) saturate(160%);box-shadow:var(--smw-elev-soft);color:var(--smw-ink);font-size:13px;font-weight:400}
.smw-root .smw-topbar .smw-new-btn:hover{background:var(--smw-surface);color:var(--smw-ink)}
.smw-root .smw-x-btn{border:0;border-radius:50%;background:var(--smw-hover);color:var(--smw-ink-3)}
.smw-root .smw-x-btn:hover{background:color-mix(in srgb,var(--smw-red) 12%,transparent);color:var(--smw-red);border:0}

/* 输入 / 分段 / 标签 */
.smw-root .smw-field{gap:6px;margin-bottom:14px}
.smw-root .smw-label{font-size:12px;font-weight:500;color:var(--smw-ink-2)}
.smw-root .smw-input,.smw-root .smw-textarea,.smw-root .smw-select{border:0;border-radius:var(--smw-r-md);background:var(--smw-surface);box-shadow:inset 0 0 0 .5px var(--smw-line-2);color:var(--smw-ink);padding:8px 12px;font:inherit;font-size:13px;line-height:20px}
.smw-root .smw-input,.smw-root .smw-select{height:36px;padding-top:0;padding-bottom:0}
.smw-root .smw-input:focus,.smw-root .smw-textarea:focus,.smw-root .smw-select:focus{border-color:transparent;box-shadow:0 0 0 1px var(--smw-ink),0 10px 24px -14px rgba(0,0,0,.2)}
.smw-root .smw-input::placeholder,.smw-root .smw-textarea::placeholder{color:var(--smw-ink-3)}
.smw-root .smw-hint{font-size:12px;line-height:18px;color:var(--smw-ink-3)}
.smw-root .smw-form-error{border:0;border-radius:var(--smw-r-md);background:color-mix(in srgb,var(--smw-red) 12%,transparent);color:var(--smw-red);padding:10px 12px;font-size:12px;line-height:18px;margin-bottom:12px}
.smw-root .smw-form-actions{margin-top:18px;padding-top:14px;border-top:.5px solid var(--smw-line)}
.smw-root .smw-form-section-title{font-size:12px;font-weight:500;color:var(--smw-ink-2);margin:0 0 10px}
.smw-root .smw-divider{background:var(--smw-line);margin:16px 0}
.smw-root .smw-row{gap:14px}
.smw-root .smw-search{position:relative;flex:0 1 240px;height:36px}
.smw-root .smw-search .smw-icon{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--smw-ink-3);pointer-events:none}
.smw-root .smw-search input{width:100%;height:36px;padding:0 12px 0 34px;border:0;border-radius:var(--smw-r-md);background:var(--smw-surface);box-shadow:inset 0 0 0 .5px var(--smw-line-2);color:var(--smw-ink);font:inherit;font-size:13px;outline:0}
.smw-root .smw-search input::placeholder{color:var(--smw-ink-3)}
.smw-root .smw-search input:focus{box-shadow:0 0 0 1px var(--smw-ink)}
.smw-root .smw-select-wrap{min-width:128px}
.smw-root .smw-select-wrap .smw-select{height:36px;font-size:13px;background:var(--smw-surface)}
.smw-root .smw-toolbar{gap:8px;margin:0 0 18px;align-items:center}
.smw-root .smw-toolbar-spacer{flex:1 1 auto}
.smw-root .smw-count{font-size:12px;color:var(--smw-ink-3)}
.smw-root .smw-seg{display:inline-flex;gap:0;padding:4px;border:0;border-radius:var(--smw-r-md);background:var(--smw-hover);flex:none}
.smw-root .smw-seg-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;min-width:32px;padding:0 10px;border:0;border-radius:var(--smw-r-sm);background:transparent;color:var(--smw-ink-3);font-size:12px;font-weight:400;white-space:nowrap;cursor:pointer;transition:background .2s var(--smw-ease),color .2s}
.smw-root .smw-seg-btn:hover{color:var(--smw-ink)}
.smw-root .smw-seg-btn.is-on{background:var(--smw-surface);color:var(--smw-ink);box-shadow:var(--smw-elev-soft)}
.smw-root .smw-toggle{font-size:12px;color:var(--smw-ink-3)}
.smw-root .smw-chip{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 11px;border:0;border-radius:var(--smw-r-sm);background:var(--smw-hover);color:var(--smw-ink-2);font-size:12px;font-weight:400;white-space:nowrap;cursor:pointer;transition:background .15s,color .15s,box-shadow .15s}
.smw-root .smw-chip:hover{background:var(--smw-active);color:var(--smw-ink)}
.smw-root .smw-chip.is-on{background:var(--smw-surface);color:var(--smw-ink);box-shadow:var(--smw-elev-soft),0 0 0 1px var(--smw-line-2)}
.smw-root .smw-avatar{width:34px;height:34px;border-radius:50%;background:var(--smw-hover);color:var(--smw-ink-2);font-size:12px;font-weight:500}

/* 状态 / 平台：药丸标签，取自参考项目的状态配色 */
.smw-root .smw-badge{height:20px;padding:0 8px;border-radius:999px;background:var(--smw-hover);color:var(--smw-ink-2);font-size:11.5px;font-weight:400;line-height:20px;gap:5px}
.smw-root .smw-badge[data-tone="ok"]{color:var(--smw-green);background:color-mix(in srgb,var(--smw-green) 16%,transparent)}
.smw-root .smw-badge[data-tone="warn"]{color:var(--smw-amber);background:color-mix(in srgb,var(--smw-amber) 18%,transparent)}
.smw-root .smw-badge[data-tone="ready"]{color:var(--smw-violet);background:color-mix(in srgb,var(--smw-violet) 15%,transparent)}
.smw-root .smw-badge[data-tone="info"],.smw-root .smw-badge[data-tone="brand"],.smw-root .smw-badge[data-tone="busy"]{color:var(--smw-blue);background:color-mix(in srgb,var(--smw-blue) 14%,transparent)}
.smw-root .smw-badge[data-tone="danger"]{color:var(--smw-red);background:color-mix(in srgb,var(--smw-red) 14%,transparent)}
.smw-root .smw-badge[data-tone="muted"]{color:var(--smw-ink-3);background:var(--smw-hover)}
.smw-root .smw-plat{height:20px;padding:0 8px 0 4px;border-radius:999px;font-size:11.5px;font-weight:400;gap:5px}
.smw-root .smw-plat-mark{width:15px;height:15px;border-radius:50%;font-size:9px;font-weight:600}
.smw-root .smw-plat.is-xhs{color:var(--smw-red);background:color-mix(in srgb,var(--smw-red) 12%,transparent)}
.smw-root .smw-plat.is-xhs .smw-plat-mark{background:var(--smw-red);color:var(--smw-on-accent)}
.smw-root .smw-plat.is-douyin{color:var(--smw-blue);background:color-mix(in srgb,var(--smw-blue) 12%,transparent)}
.smw-root .smw-plat.is-douyin .smw-plat-mark{background:var(--smw-blue);color:var(--smw-on-accent)}

/* 流程概览：去掉原来的卡片堆叠，变成参考项目里的浮层面板 */
.smw-root .smw-flow{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px;padding:4px;margin:0 0 22px;border:0;border-radius:var(--smw-r-xl);background:var(--smw-surface);box-shadow:var(--smw-elev-soft);overflow:hidden}
.smw-root .smw-flow-step{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:14px 16px 15px;border:0;border-radius:var(--smw-r-lg);background:transparent;text-align:left;cursor:pointer;transition:background .15s}
.smw-root .smw-flow-step::before{display:none}
.smw-root .smw-flow-step:hover{background:var(--smw-hover)}
.smw-root .smw-flow-label{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:400;color:var(--smw-ink-3)}
.smw-root .smw-flow-dot{width:6px;height:6px;border-radius:50%;background:var(--smw-ink-3)}
.smw-root .smw-flow-step[data-tone="warn"] .smw-flow-dot{background:var(--smw-amber)}
.smw-root .smw-flow-step[data-tone="accent"] .smw-flow-dot{background:var(--smw-violet)}
.smw-root .smw-flow-step[data-tone="busy"] .smw-flow-dot{background:var(--smw-blue)}
.smw-root .smw-flow-step[data-tone="ok"] .smw-flow-dot{background:var(--smw-green)}
.smw-root .smw-flow-value{font-size:28px;line-height:34px;font-weight:400;letter-spacing:-.02em;color:var(--smw-ink)}
.smw-root .smw-flow-sub{font-size:12px;line-height:18px;color:var(--smw-ink-3)}

/* 面板 / 卡片 */
.smw-root .smw-panel,.smw-root .smw-card{background:var(--smw-surface);border:0;border-radius:var(--smw-r-xl);box-shadow:var(--smw-elev-soft);padding:18px 20px}
.smw-root .smw-panel-head{margin-bottom:12px;min-height:28px}
.smw-root .smw-panel-title{font-size:14px;line-height:20px;font-weight:500;letter-spacing:0}
.smw-root .smw-panel-sub{margin:-4px 0 12px;font-size:12.5px;line-height:20px;color:var(--smw-ink-3)}
.smw-root .smw-panel-count{font-size:12px;color:var(--smw-ink-3)}
.smw-root .smw-note-card{border:0;border-radius:var(--smw-r-lg);background:var(--smw-hover);padding:12px 14px;font-size:12.5px;line-height:20px;color:var(--smw-ink-2)}
.smw-root .smw-note-card .smw-icon{color:var(--smw-ink-3)}
.smw-root .smw-note-card.is-warn{border:0;background:color-mix(in srgb,var(--smw-amber) 14%,transparent);color:var(--smw-ink)}
.smw-root .smw-note-card.is-warn .smw-icon{color:var(--smw-amber)}
.smw-root .smw-kv{border:0;border-radius:var(--smw-r-md);background:var(--smw-hover);font-size:12px;padding:12px 14px}
.smw-root .smw-meta{font-size:12px;color:var(--smw-ink-3);gap:4px}
.smw-root .smw-item-meta{gap:6px 14px}
.smw-root .smw-banner{margin:0 0 18px;padding:12px 16px;border:0;border-radius:var(--smw-r-lg);background:var(--smw-surface);box-shadow:var(--smw-elev-soft);font-size:13px;line-height:20px;color:var(--smw-ink-2)}

/* 空状态 */
.smw-root .smw-empty{padding:56px 20px;color:var(--smw-ink-3);font-size:13px}
.smw-root .smw-empty-icon{width:48px;height:48px;border-radius:50%;background:var(--smw-hover);color:var(--smw-ink-3);margin-bottom:10px}
.smw-root .smw-empty-title{font-size:17px;font-weight:400;color:var(--smw-ink-2);margin-bottom:4px}
.smw-root .smw-empty-desc{margin-top:5px;font-size:13px;line-height:20px;color:var(--smw-ink-3)}
.smw-root .smw-empty-panel{border:0;border-radius:var(--smw-r-xl);background:var(--smw-surface);box-shadow:var(--smw-elev-soft)}

/* 看板 */
.smw-root .smw-board{gap:10px;align-items:start}
.smw-root .smw-lane{min-height:320px;padding:10px;border:0;border-radius:var(--smw-r-xl);background:var(--smw-hover)}
.smw-root .smw-lane-head{padding:2px 4px 10px}
.smw-root .smw-lane-dot{width:7px;height:7px;background:var(--smw-ink-3)}
.smw-root .smw-lane-title{font-size:13px;line-height:20px;font-weight:500}
.smw-root .smw-lane-count{min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--smw-surface);color:var(--smw-ink-3);font-size:11.5px;font-weight:400}
.smw-root .smw-lane-empty{font-size:12.5px;color:var(--smw-ink-3)}
.smw-root .smw-kcard{border:0;border-radius:var(--smw-r-lg);background:var(--smw-surface);box-shadow:var(--smw-elev-soft);padding:11px 12px;gap:7px;transition:transform .3s cubic-bezier(.2,1.3,.4,1)}
.smw-root .smw-kcard:hover{transform:translateY(-2px);border:0;background:var(--smw-surface)}
.smw-root .smw-kcard-title{font-size:13px;line-height:19px;font-weight:500;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.smw-root .smw-kcard-meta{font-size:11.5px;line-height:16px;gap:4px 8px;color:var(--smw-ink-3)}
.smw-root .smw-kcard-top{gap:4px}
.smw-root .smw-owner-dot{width:18px;height:18px;border-radius:50%;background:var(--smw-hover);font-size:10px;font-weight:500}
.smw-root .smw-owner{gap:5px}

/* 内容库卡片 */
.smw-root .smw-content-grid{gap:14px}
.smw-root .smw-ccard{border:0;border-radius:var(--smw-r-xl);background:var(--smw-surface);box-shadow:var(--smw-elev-soft);padding:18px 20px;gap:10px;transition:transform .3s cubic-bezier(.2,1.3,.4,1)}
.smw-root .smw-ccard:hover{transform:translateY(-2px);border:0;background:var(--smw-surface)}
.smw-root .smw-ccard-title{font-size:15px;line-height:22px;font-weight:500}
.smw-root .smw-ccard-body{font-size:13px;line-height:22px;color:var(--smw-ink-3)}
.smw-root .smw-ccard-foot{font-size:12px;line-height:18px;color:var(--smw-ink-3)}

/* 发布队列 */
.smw-root .smw-pub-group{margin:0 0 24px}
.smw-root .smw-group-head{margin:0 0 10px}
.smw-root .smw-group-title{font-size:14px;line-height:20px;font-weight:500}
.smw-root .smw-group-count{font-size:12px;color:var(--smw-ink-3)}
.smw-root .smw-pub-table{background:var(--smw-surface);border:0;border-radius:var(--smw-r-xl);box-shadow:var(--smw-elev-soft);overflow:hidden}
.smw-root .smw-pub-head{background:transparent;border-bottom:.5px solid var(--smw-line);color:var(--smw-ink-3);font-size:12px;font-weight:400}
.smw-root .smw-pub-row:hover{background:var(--smw-hover)}
.smw-root .smw-pub-title{font-size:13px;line-height:20px;font-weight:500}
.smw-root .smw-pub-sub{font-size:12px;line-height:18px;color:var(--smw-ink-3)}
.smw-root .smw-pub-err{font-size:12px;line-height:18px;color:var(--smw-red)}
.smw-root .smw-pub-ok{font-size:12px;font-weight:400;color:var(--smw-green)}
.smw-root .smw-pub-link{font-size:12px;font-weight:500;color:var(--smw-link)}

/* 账号 */
.smw-root .smw-acct-sections{gap:26px}
.smw-root .smw-subhead-row{margin:0 0 12px}
.smw-root .smw-acct-card{padding:18px 20px;border:0;border-radius:var(--smw-r-xl);background:var(--smw-surface);box-shadow:var(--smw-elev-soft);gap:12px}
.smw-root .smw-acct-mark{width:40px;height:40px;border-radius:50%;font-size:12px;font-weight:500;background:var(--smw-blue);color:var(--smw-on-accent)}
.smw-root .smw-acct-mark.is-xhs{background:var(--smw-red);color:var(--smw-on-accent)}
.smw-root .smw-acct-mark.is-douyin{background:var(--smw-blue);color:var(--smw-on-accent)}
.smw-root .smw-acct-name{font-size:15px;line-height:22px;font-weight:500}
.smw-root .smw-acct-handle{font-size:12px;line-height:18px;color:var(--smw-ink-3)}
.smw-root .smw-facts{background:var(--smw-hover);border-radius:var(--smw-r-lg);padding:12px 14px;gap:8px 14px}
.smw-root .smw-facts dt{font-size:11.5px;color:var(--smw-ink-3)}
.smw-root .smw-facts dd{font-size:12px;font-weight:400}
.smw-root .smw-acct-note{font-size:12.5px;line-height:20px;color:var(--smw-ink-3)}
.smw-root .smw-firefox-guide{margin:0 0 22px;padding:18px 20px;border-radius:var(--smw-r-xl);background:var(--smw-surface);box-shadow:var(--smw-elev-soft)}
.smw-root .smw-firefox-guide-head{display:flex;flex-direction:column;align-items:flex-start;gap:3px}
.smw-root .smw-firefox-guide-kicker{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;line-height:18px;color:var(--smw-ink-3)}
.smw-root .smw-firefox-guide-title{margin:0;font-size:16px;line-height:24px;font-weight:500;letter-spacing:-.01em;color:var(--smw-ink)}
.smw-root .smw-firefox-guide-sub{margin:2px 0 0;max-width:76ch;font-size:12.5px;line-height:20px;color:var(--smw-ink-2)}
.smw-root .smw-firefox-guide-steps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;margin:14px 0 0;padding:0;list-style:none}
.smw-root .smw-firefox-step{display:flex;align-items:flex-start;gap:10px;padding:11px 12px;border-radius:var(--smw-r-lg);background:var(--smw-hover)}
.smw-root .smw-firefox-step-no{display:inline-flex;align-items:center;justify-content:center;flex:0 0 22px;width:22px;height:22px;border-radius:50%;background:var(--smw-surface);color:var(--smw-ink-2);font-size:11.5px;font-weight:500;line-height:22px}
.smw-root .smw-firefox-step-title{display:block;font-size:12.5px;font-weight:500;line-height:20px;color:var(--smw-ink)}
.smw-root .smw-firefox-step-text{display:block;margin-top:1px;font-size:12px;line-height:18px;color:var(--smw-ink-2)}
.smw-root .smw-firefox-guide-foot{display:flex;align-items:center;gap:9px 12px;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:.5px solid var(--smw-line)}
.smw-root .smw-firefox-guide-status{font-size:12px;font-weight:500;line-height:18px;color:var(--smw-ink-2)}
@media (max-width:760px){.smw-root .smw-firefox-guide-steps{grid-template-columns:1fr}}

/* 团队 */
.smw-root .smw-team-grid{gap:18px}
.smw-root .smw-member{padding:11px 0;border-bottom:.5px solid var(--smw-line)}
.smw-root .smw-member-name{font-size:13px;font-weight:500}
.smw-root .smw-member-note{font-size:12px;color:var(--smw-ink-3)}
.smw-root .smw-member-form{border:0;border-radius:var(--smw-r-lg);background:var(--smw-hover);padding:14px;gap:10px}
.smw-root .smw-activity-row{padding:11px 0;border-bottom:.5px solid var(--smw-line)}
.smw-root .smw-activity-text{font-size:12.5px;line-height:20px}
.smw-root .smw-activity-meta{font-size:11.5px;color:var(--smw-ink-3)}

/* 详情 */
.smw-root .smw-detail-head{margin-bottom:20px}
.smw-root .smw-detail-bar{margin-bottom:16px}
.smw-root .smw-back{width:32px;height:32px;padding:0;border:0;border-radius:50%;background:var(--smw-hover);color:var(--smw-ink-2)}
.smw-root .smw-back:hover{background:var(--smw-active);color:var(--smw-ink);border:0}
.smw-root .smw-crumb{font-size:12.5px;color:var(--smw-ink-3)}
.smw-root .smw-detail-kicker{gap:6px;margin-bottom:10px}
.smw-root .smw-detail-title{margin:0;max-width:30em;font-size:32px;line-height:1.35;font-weight:300;letter-spacing:-.015em}
.smw-root .smw-detail-meta{margin-top:12px;gap:6px 16px;font-size:12.5px;color:var(--smw-ink-3)}
.smw-root .smw-detail-layout{gap:18px}
.smw-root .smw-detail-main,.smw-root .smw-detail-side{gap:18px}
.smw-root .smw-copy-section+.smw-copy-section{margin-top:18px;padding-top:18px;border-top:.5px solid var(--smw-line)}
.smw-root .smw-copy-head{margin-bottom:4px;font-size:12px;font-weight:400;color:var(--smw-ink-3)}
.smw-root .smw-copy-title{margin:0 0 12px;font-size:16px;line-height:24px;font-weight:500}
.smw-root .smw-copy-box{font-size:14px;line-height:26px}
.smw-root .smw-copy-box.is-scroll{max-height:300px}
.smw-root .smw-copy-empty{font-size:13px;line-height:20px;color:var(--smw-ink-3)}
.smw-root .smw-tag-row{margin-top:18px;padding-top:16px;border-top:.5px solid var(--smw-line)}
.smw-root .smw-tag{height:24px;padding:0 9px;border-radius:999px;background:var(--smw-hover);color:var(--smw-ink-2);font-size:12px;font-weight:400}
.smw-root .smw-check-row{padding:11px 0;border-bottom:.5px solid var(--smw-line);gap:10px}
.smw-root .smw-check-btn{width:22px;height:22px;padding:0;border:1px solid var(--smw-line-2);border-radius:50%;background:transparent}
.smw-root .smw-check-btn:hover{border-color:var(--smw-ink-3);background:var(--smw-hover)}
.smw-root .smw-check-btn.is-on{background:var(--smw-accent);border-color:var(--smw-accent);color:var(--smw-on-accent)}
.smw-root .smw-check-label{font-size:13px;font-weight:500}
.smw-root .smw-check-desc{font-size:12px;line-height:18px;color:var(--smw-ink-3)}
.smw-root .smw-check-note{font-size:12px;line-height:18px;color:var(--smw-amber)}
.smw-root .smw-check-actions{gap:8px;margin-top:14px}
.smw-root .smw-progress{font-size:12px;font-weight:400;color:var(--smw-ink-3)}
.smw-root .smw-target-card{border:0;border-radius:var(--smw-r-lg);background:var(--smw-hover);padding:14px 16px}
.smw-root .smw-target-top{margin-bottom:8px}
.smw-root .smw-target-sub{font-size:12px;line-height:19px;color:var(--smw-ink-3)}
.smw-root .smw-target-error{font-size:12px;line-height:19px;color:var(--smw-red)}
.smw-root .smw-target-link{font-size:12px}
.smw-root .smw-target-meta{font-size:11.5px;color:var(--smw-ink-3)}
.smw-root .smw-target-foot{margin-top:12px}
.smw-root .smw-material-row{padding:11px 0;border-bottom:.5px solid var(--smw-line);gap:10px}
.smw-root .smw-material-icon{width:34px;height:34px;border-radius:50%;background:var(--smw-hover);color:var(--smw-ink-3)}
.smw-root .smw-material-name{font-size:13px;font-weight:500}
.smw-root .smw-material-path{font-size:11.5px;line-height:18px;color:var(--smw-ink-3)}
.smw-root .smw-comment{padding:12px 0;border-bottom:.5px solid var(--smw-line)}
.smw-root .smw-comment-head{gap:7px;margin-bottom:4px;font-size:12px;color:var(--smw-ink-3)}
.smw-root .smw-comment-author{font-size:12px;font-weight:500}
.smw-root .smw-comment-text{font-size:13px;line-height:22px}
.smw-root .smw-comment-form{margin-top:14px;padding-top:14px;border-top:.5px solid var(--smw-line)}

/* 弹窗 / 提示 / 页脚 */
.smw-root .smw-backdrop{padding:24px;background:color-mix(in srgb,var(--smw-bg) 55%,transparent);backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%)}
.smw-root .smw-sheet{width:100%;max-width:540px;padding:22px;border:0;border-radius:var(--smw-r-xl);background:var(--smw-surface);box-shadow:var(--smw-elev-prominent)}
.smw-root .smw-sheet-title{font-size:20px;line-height:28px;font-weight:400;letter-spacing:-.01em}
.smw-root .smw-sheet-note{margin:6px 0 14px;font-size:12.5px;line-height:20px;color:var(--smw-ink-3)}
.smw-root .smw-sheet-actions{margin-top:18px;padding-top:14px;border-top:.5px solid var(--smw-line)}
.smw-root .smw-article-sheet{max-width:620px;max-height:calc(100vh - 48px);overflow-y:auto}
.smw-root .smw-article-sheet .smw-sheet-title{display:flex;align-items:center;gap:8px}
.smw-root .smw-article-result-head{display:flex;align-items:flex-start;gap:10px;padding:13px 14px;border-radius:var(--smw-r-lg);background:var(--smw-hover);color:var(--smw-ink)}
.smw-root .smw-article-result-head strong{display:block;font-size:14px;line-height:22px;font-weight:500}
.smw-root .smw-article-result-head .smw-hint{display:block;margin-top:2px}
.smw-root .smw-article-drafts{display:flex;flex-direction:column;gap:8px;margin-top:12px}
.smw-root .smw-article-draft{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:var(--smw-r-lg);background:var(--smw-surface);box-shadow:inset 0 0 0 .5px var(--smw-line)}
.smw-root .smw-article-draft-main{display:flex;flex:1 1 auto;min-width:0;flex-direction:column;gap:2px}
.smw-root .smw-article-draft-main strong{font-size:12.5px;line-height:20px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.smw-root .smw-article-draft-main .smw-hint{font-size:11.5px;line-height:17px}
.smw-root .smw-article-progress{margin-top:12px;padding:10px 12px;border-radius:var(--smw-r-md);background:var(--smw-hover);font-size:12px;line-height:18px;color:var(--smw-ink-2)}
.smw-root .smw-toast{bottom:22px;padding:10px 16px;border-radius:var(--smw-r-md);background:var(--smw-ink);color:var(--smw-bg);font-size:12.5px;font-weight:400;line-height:18px}
.smw-root .smw-toast[data-tone="error"]{background:var(--smw-red);color:var(--smw-on-accent)}
.smw-root .smw-toast[data-tone="warn"]{background:var(--smw-amber);color:var(--smw-on-accent)}
.smw-root .smw-pagefoot{margin-top:24px;padding-top:14px;border-top:.5px solid var(--smw-line);font-size:12px;line-height:18px;color:var(--smw-ink-3)}

/* 窄容器适配 */
@container (max-width: 1040px){
  .smw-root .smw-topbar{padding-left:14px;padding-right:14px}
  .smw-root .smw-sync-chip{display:none}
  .smw-root .smw-topbar .smw-nav{max-width:calc(100% - 160px)}
}
@container (max-width: 900px){
  .smw-root .smw-page{padding:72px 20px 36px}
  .smw-root .smw-page-head h1{font-size:30px;line-height:40px}
  .smw-root .smw-detail-title{font-size:28px}
  .smw-root .smw-pub-table{background:transparent;box-shadow:none;border-radius:0;overflow:visible}
  .smw-root .smw-member-form .smw-row{gap:10px}
}
@container (max-width: 780px){
  .smw-root .smw-topbar{padding:12px 12px}
  .smw-root .smw-flow{grid-template-columns:1fr 1fr;gap:2px;padding:4px}
  .smw-root .smw-flow-step{border:0;border-radius:var(--smw-r-lg)}
  .smw-root .smw-detail-layout{gap:14px}
  .smw-root .smw-detail-main,.smw-root .smw-detail-side{gap:14px}
  .smw-root .smw-lane{padding:8px 10px 10px}
  .smw-root .smw-sheet{max-width:100%;border-radius:var(--smw-r-xl) var(--smw-r-xl) 0 0;padding:18px}
  .smw-root .smw-formpage,.smw-root .smw-subpage{max-width:none}
}
@container (max-width: 620px){
  .smw-root .smw-topbar{padding:10px 10px}
  .smw-root .smw-topbar .smw-new-btn{width:36px;padding:0}
  .smw-root .smw-new-label{display:none}
  .smw-root .smw-topbar .smw-nav{max-width:calc(100% - 92px)}
  .smw-root .smw-topbar .smw-nav button{padding:0 11px}
  .smw-root .smw-page{padding:64px 14px 32px}
  .smw-root .smw-page-head{margin-bottom:18px}
  .smw-root .smw-page-head h1{font-size:28px;line-height:36px}
  .smw-root .smw-page-sub{font-size:12px}
  .smw-root .smw-detail-title{font-size:25px}
  .smw-root .smw-search{flex-basis:100%}
  .smw-root .smw-toolbar-spacer{display:none}
  .smw-root .smw-member-form{grid-template-columns:1fr}
  .smw-root .smw-toolbar{gap:8px}
}
@container (min-width: 980px){
  .smw-root .smw-detail-layout{grid-template-columns:minmax(0,1.55fr) minmax(330px,1fr);gap:18px}
  .smw-root .smw-detail-side{order:0}
}


/* ==========================================================================
   v0.4 · 个人版：四列内容流 + AI 写文案面板 + 单栏/两栏详情顺序
   ========================================================================== */
.smw-root .smw-board{grid-template-columns:repeat(4,minmax(0,1fr))}
.smw-root .smw-flow-step[data-tone="info"] .smw-flow-dot,
.smw-root .smw-lane[data-tone="info"] .smw-lane-dot{background:var(--smw-blue)}
.smw-root .smw-lane[data-tone="accent"] .smw-lane-dot{background:var(--smw-violet)}
.smw-root .smw-lane[data-tone="busy"] .smw-lane-dot{background:var(--smw-blue)}
.smw-root .smw-lane[data-tone="ok"] .smw-lane-dot{background:var(--smw-green)}
.smw-root .smw-lane[data-tone="warn"] .smw-lane-dot{background:var(--smw-amber)}
.smw-root .smw-detail-main{order:0}
.smw-root .smw-detail-side{order:0}
.smw-root .smw-writer{display:flex;flex-direction:column;gap:8px;margin:4px 0 16px;padding:14px;border-radius:var(--smw-r-lg);background:var(--smw-hover)}
.smw-root .smw-writer-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
.smw-root .smw-writer-copy{min-width:0;flex:1 1 250px}
.smw-root .smw-writer-title{font-size:13px;line-height:20px;font-weight:500;color:var(--smw-ink)}
.smw-root .smw-writer-note{font-size:12px;line-height:18px;color:var(--smw-ink-3);margin-top:2px}
.smw-root .smw-writer .smw-btn{flex:0 0 auto}
.smw-root .smw-target-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.smw-root .smw-writer .smw-hint{display:inline-flex;align-items:center;gap:4px}
@container (max-width: 1000px){
  .smw-root .smw-board{grid-template-columns:1fr}
}


/* ==========================================================================
   v0.5 · 数据页：发布监控、告警、平台状态与数据快照
   ========================================================================== */
.smw-root .smw-mon-toolbar{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:0 0 16px}
.smw-root .smw-mon-note{margin:0;max-width:82ch;font-size:12.5px;line-height:20px;color:var(--smw-ink-3)}
.smw-root .smw-mon-toolbar .smw-btn{flex:0 0 auto}
.smw-root .smw-mon-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0 0 18px}
.smw-root .smw-mon-stat{min-width:0;padding:16px 18px;border-radius:var(--smw-r-xl);background:var(--smw-surface);box-shadow:var(--smw-elev-soft)}
.smw-root .smw-mon-stat-label{display:flex;align-items:center;gap:6px;font-size:12px;line-height:18px;color:var(--smw-ink-3)}
.smw-root .smw-mon-stat-value{margin-top:4px;font-size:30px;line-height:38px;font-weight:400;letter-spacing:-.02em;color:var(--smw-ink)}
.smw-root .smw-mon-stat-sub{margin-top:2px;font-size:12px;line-height:18px;color:var(--smw-ink-3)}
.smw-root .smw-monitor > .smw-panel{margin:0 0 16px}
.smw-root .smw-alert-list{display:flex;flex-direction:column;gap:2px}
.smw-root .smw-alert{display:flex;align-items:flex-start;gap:9px;width:100%;padding:10px 8px;border:0;border-radius:var(--smw-r-md);background:transparent;color:var(--smw-ink);font:inherit;text-align:left;cursor:pointer}
.smw-root .smw-alert:hover{background:var(--smw-hover)}
.smw-root div.smw-alert{cursor:default}
.smw-root .smw-alert-dot{flex:0 0 auto;width:7px;height:7px;margin-top:7px;border-radius:50%;background:var(--smw-ink-3)}
.smw-root .smw-alert[data-tone="danger"] .smw-alert-dot{background:var(--smw-red)}
.smw-root .smw-alert[data-tone="warn"] .smw-alert-dot{background:var(--smw-amber)}
.smw-root .smw-alert[data-tone="info"] .smw-alert-dot{background:var(--smw-blue)}
.smw-root .smw-alert-main{min-width:0}
.smw-root .smw-alert-title{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:13px;line-height:20px;font-weight:500;color:var(--smw-ink)}
.smw-root .smw-alert-text{margin-top:1px;font-size:12.5px;line-height:20px;color:var(--smw-ink-2)}
.smw-root .smw-mon-post{padding:14px 0;border-bottom:.5px solid var(--smw-line)}
.smw-root .smw-mon-post:last-child{border-bottom:0}
.smw-root .smw-mon-post-head{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.smw-root .smw-mon-post-title{flex:1 1 240px;min-width:0;margin:0;font-size:15px;line-height:22px;font-weight:500;color:var(--smw-ink);word-break:break-word}
.smw-root .smw-mon-post-meta{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:5px;font-size:12px;line-height:18px;color:var(--smw-ink-3)}
.smw-root .smw-mon-post-meta a{font-weight:500}
.smw-root .smw-mon-metrics{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin-top:12px}
.smw-root .smw-mon-metric{min-width:0;padding:10px 11px;border-radius:var(--smw-r-md);background:var(--smw-hover)}
.smw-root .smw-mon-metric-label{font-size:11.5px;line-height:16px;color:var(--smw-ink-3)}
.smw-root .smw-mon-metric-value{margin-top:2px;font-size:18px;line-height:24px;font-weight:500;color:var(--smw-ink)}
.smw-root .smw-mon-metric-delta{font-size:11px;line-height:16px;color:var(--smw-ink-3);white-space:nowrap}
.smw-root .smw-mon-metric-delta.is-up{color:var(--smw-green)}
.smw-root .smw-mon-metric-delta.is-down{color:var(--smw-red)}
.smw-root .smw-mon-post-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}
.smw-root .smw-mon-platform .smw-note-card{display:flex;align-items:flex-start;gap:8px}
@container (max-width: 1100px){
  .smw-root .smw-mon-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .smw-root .smw-mon-metrics{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@container (max-width: 620px){
  .smw-root .smw-mon-stats{gap:8px}
  .smw-root .smw-mon-stat{padding:14px}
  .smw-root .smw-mon-stat-value{font-size:26px;line-height:32px}
  .smw-root .smw-mon-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
  .smw-root .smw-mon-toolbar .smw-btn{width:100%}
}


/* v0.6 · image model setup */
.smw-root .smw-image-banner{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 18px;padding:12px 16px;border-radius:var(--smw-r-lg);background:color-mix(in srgb,var(--smw-amber) 12%,var(--smw-surface));box-shadow:var(--smw-elev-soft);color:var(--smw-ink)}
.smw-root .smw-image-banner > .smw-icon{flex:0 0 auto;color:var(--smw-amber)}
.smw-root .smw-image-banner-copy{flex:1 1 280px;min-width:0;display:flex;flex-direction:column;gap:2px}
.smw-root .smw-image-banner-copy strong{font-size:13px;line-height:20px;font-weight:500}
.smw-root .smw-image-banner-copy span{font-size:12.5px;line-height:20px;color:var(--smw-ink-2)}
.smw-root .smw-image-banner .smw-btn{flex:0 0 auto}
.smw-root .smw-imggen{display:flex;flex-direction:column;gap:8px;margin:4px 0 16px;padding:14px;border-radius:var(--smw-r-lg);background:color-mix(in srgb,var(--smw-blue) 6%,var(--smw-hover))}
.smw-root .smw-imggen .smw-writer-title{display:flex;align-items:center;gap:6px}
.smw-root .smw-imggen .smw-writer-row{width:100%}
.smw-root .smw-image-settings-sheet{max-width:600px}
.smw-root .smw-image-settings-sheet .smw-field{margin-bottom:12px}


/* v0.6.1 · publish preflight */
.smw-root .smw-pub-precheck{display:flex;flex-direction:column;gap:4px;margin:0 0 12px;padding:10px 12px;border-radius:var(--smw-r-md);background:color-mix(in srgb,var(--smw-green) 8%,var(--smw-hover))}
.smw-root .smw-pub-precheck[data-ok="false"]{background:color-mix(in srgb,var(--smw-amber) 12%,var(--smw-surface))}
.smw-root .smw-pub-precheck-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--smw-ink-2)}
.smw-root .smw-pub-precheck[data-ok="true"] .smw-pub-precheck-head > .smw-icon{color:var(--smw-green)}
.smw-root .smw-pub-precheck[data-ok="false"] .smw-pub-precheck-head > .smw-icon{color:var(--smw-amber)}
.smw-root .smw-pub-precheck-title{font-size:12.5px;font-weight:500;color:var(--smw-ink)}
.smw-root .smw-pub-issues{margin:2px 0 0;padding-left:16px;font-size:12px;line-height:18px;color:var(--smw-ink-2)}
.smw-root .smw-pub-issues li{margin:1px 0}


/* v0.7 · Maimai platform colors */
.smw-root .smw-plat.is-maimai{color:var(--smw-violet);background:color-mix(in srgb,var(--smw-violet) 12%,transparent)}
.smw-root .smw-plat.is-maimai .smw-plat-mark{background:var(--smw-violet);color:var(--smw-on-accent)}
.smw-root .smw-acct-mark.is-maimai{background:var(--smw-violet);color:var(--smw-on-accent)}


/* v0.12 · material thumbnails and image preview */
.smw-root .smw-thumb{flex:0 0 auto;width:44px;height:44px;padding:0;border:1px solid var(--smw-line);border-radius:10px;background:var(--smw-surface-2);overflow:hidden;display:inline-flex;align-items:center;justify-content:center;color:var(--smw-muted);cursor:pointer;appearance:none}
.smw-root .smw-thumb:hover{border-color:var(--smw-accent);box-shadow:0 0 0 2px var(--smw-tint)}
.smw-root .smw-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.smw-root .smw-thumb.is-fallback{cursor:default}
.smw-root .smw-thumb.is-fallback:hover{border-color:var(--smw-line);box-shadow:none}
.smw-root .smw-thumb.is-large{width:180px;height:180px;border-radius:14px}
.smw-root .smw-gen-preview{display:flex;flex-direction:column;align-items:flex-start;gap:6px;margin-top:10px}
.smw-preview-backdrop{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(8,12,18,.72);backdrop-filter:blur(8px)}
.smw-preview-sheet{max-width:min(92vw,920px);max-height:92vh;overflow:auto;background:var(--smw-surface);border:1px solid var(--smw-line);border-radius:16px;padding:16px;box-shadow:var(--smw-shadow-pop)}
.smw-preview-img{display:block;max-width:100%;max-height:72vh;margin:0 auto;border-radius:10px;object-fit:contain;background:var(--smw-surface-2)}
.smw-preview-empty{min-height:180px;display:flex;align-items:center;justify-content:center;text-align:center;color:var(--smw-muted);padding:24px;border-radius:10px;background:var(--smw-surface-2)}


/* v0.13 · per-post tracking and account inbox */
.smw-root .smw-dashboard-monitor{margin-top:26px;padding-top:22px;border-top:1px solid var(--smw-line)}
.smw-root .smw-dashboard-monitor-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:0 0 14px}
.smw-root .smw-dashboard-monitor-title{margin:0;font-size:20px;font-weight:600;letter-spacing:-.02em;color:var(--smw-ink)}
.smw-root .smw-tracking{display:block}
.smw-root .smw-track-main{min-width:0}
.smw-root .smw-track-list{display:flex;flex-direction:column}
.smw-root .smw-track-row{padding:14px 0;border-bottom:.5px solid var(--smw-line)}
.smw-root .smw-track-row:last-child{border-bottom:0}
.smw-root .smw-track-title-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.smw-root .smw-track-title{appearance:none;border:0;padding:0;background:none;color:var(--smw-ink);font:inherit;font-weight:600;font-size:15px;line-height:1.4;cursor:pointer;text-align:left}
.smw-root .smw-track-title:hover{color:var(--smw-accent)}
.smw-root .smw-track-meta{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:6px;font-size:12px;line-height:1.55;color:var(--smw-muted)}
.smw-root .smw-track-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-top:10px;max-width:620px}
.smw-root .smw-track-metric{min-width:0;padding:10px 12px;border-radius:12px;background:var(--smw-surface-2)}
.smw-root .smw-track-foot{display:flex;justify-content:flex-end;margin-top:8px}
.smw-root .smw-inbox-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.smw-root .smw-inbox-card{min-width:0;padding:14px;border-radius:14px;background:var(--smw-surface-2);border:1px solid var(--smw-line)}
.smw-root .smw-inbox-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}
.smw-root .smw-inbox-name{font-weight:600;font-size:14px;overflow-wrap:anywhere}
.smw-root .smw-inbox-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}
.smw-root .smw-inbox-metrics .smw-track-metric{background:var(--smw-surface)}
.smw-root .smw-track-details{margin-top:16px;padding:0 2px;color:var(--smw-muted);font-size:12px;line-height:1.6}
.smw-root .smw-track-details summary{cursor:pointer;color:var(--smw-muted);font-weight:500}
.smw-root .smw-track-details .smw-mon-note{margin:8px 0 0;max-width:none}
@media (max-width:760px){.smw-root .smw-inbox-grid{grid-template-columns:1fr}.smw-root .smw-track-metrics{max-width:none}}

@media (prefers-reduced-motion: reduce){
  .smw-root *,.smw-root *::before,.smw-root *::after{animation-duration:.001ms !important;transition-duration:.001ms !important;scroll-behavior:auto !important}
}
`;

    /* ----------------------------------------------------------- ui pieces */

    function Badge(props) {
      return h('span', { className: `smw-badge ${props.className || ''}`, 'data-tone': props.tone || 'muted', title: props.title },
        props.dot ? h('span', { className: 'smw-badge-dot' }) : null,
        props.children);
    }

    function PlatformPill(props) {
      const meta = PLATFORM[props.platform];
      if (!meta) return null;
      return h('span', { className: `smw-plat ${meta.cls}`, title: meta.name },
        h('span', { className: 'smw-plat-mark' }, meta.short),
        meta.name);
    }

    function StatusBadge(props) {
      const meta = STATUS[props.status] || { label: props.status, tone: 'muted' };
      return h(Badge, { tone: meta.tone, dot: props.dot !== false }, meta.label + (props.extra ? ` · ${props.extra}` : ''));
    }

    function TargetBadge(props) {
      const meta = TARGET[props.status] || { label: props.status, tone: 'muted' };
      return h(Badge, { tone: meta.tone, dot: props.dot !== false }, meta.label);
    }

    function Empty(props) {
      return h('div', { className: 'smw-empty' },
        h('div', { className: 'smw-empty-icon' }, h(Icon, { name: props.icon || 'content', size: 19 })),
        h('div', { className: 'smw-empty-title' }, props.title),
        props.desc ? h('div', { className: 'smw-empty-desc' }, props.desc) : null,
        props.action ? h('div', { style: { marginTop: 10 } }, props.action) : null);
    }

    function GuideIcon(props) {
      const size = props && props.size ? props.size : 20;
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('rect', { x: 4, y: 5.5, width: 11.5, height: 15, rx: 2.5 }),
        h('path', { d: 'M7.5 10h4.5M7.5 13h3' }),
        h('path', { d: 'M14.5 11.5 21 8l-2.4 8-2.2-3.2-1.9-1.3Z' }));
    }

    function Topbar(props) {
      const tabs = [
        { id: 'board', label: T.tab_board },
        { id: 'content', label: T.tab_content },
        { id: 'publish', label: T.tab_publish },
        { id: 'accounts', label: T.tab_accounts },
      ];
      return h('header', { className: 'smw-topbar' },
        h('nav', { className: 'smw-nav', 'aria-label': '工作台视图' },
          tabs.map((tab) => h('button', {
            key: tab.id,
            type: 'button',
            className: props.tab === tab.id ? 'is-on' : '',
            'aria-current': props.tab === tab.id ? 'page' : undefined,
            onClick: () => props.onTab(tab.id),
          }, tab.label))),
        h('span', { className: 'smw-topbar-spacer' }),
        props.state ? h('span', { className: 'smw-sync-chip', title: `${relativeTime(props.state.updatedAt)}更新` }, h('i'), T.sync_ok) : null,
        h('button', {
          type: 'button',
          className: 'smw-icon-btn is-glass',
          title: T.image_settings,
          'aria-label': T.image_settings,
          onClick: props.onSettings,
        }, h(Icon, { name: 'settings', size: 16 })),
        h('button', {
          type: 'button',
          className: 'smw-icon-btn is-glass',
          title: T.refresh,
          'aria-label': T.refresh,
          onClick: props.onRefresh,
          disabled: props.busy === 'refresh',
        }, h(Icon, { name: 'refresh', size: 16, className: props.busy === 'refresh' ? 'smw-spin' : '' })),
        h('button', {
          type: 'button',
          className: 'smw-btn is-primary smw-new-btn',
          title: T.new_content,
          onClick: props.onNew,
          disabled: props.busy === 'publish',
        }, h(Icon, { name: 'plus', size: 15 }), h('span', { className: 'smw-new-label' }, T.new_content)));
    }

    function FlowRibbon(props) {
      const counts = (props.stats && props.stats.counts) || {};
      const steps = [
        { key: 'draft', label: '草稿', value: counts.draft || 0, tone: 'info', sub: '继续写', go: () => props.onPick('content', 'draft') },
        { key: 'ready', label: '待发布', value: counts.ready || 0, tone: 'accent', sub: '可生成发布单', go: () => props.onPick('content', 'ready') },
        { key: 'publishing', label: T.stat_publishing, value: counts.publishing || 0, tone: 'busy', sub: 'computer use 执行中', go: () => props.onPick('publish', null) },
        { key: 'published', label: T.stat_published, value: counts.published || 0, tone: 'ok', sub: '已核实并归档', go: () => props.onPick('content', 'published') },
      ];
      return h('div', { className: 'smw-flow', role: 'group', 'aria-label': '内容流程概览' },
        steps.map((step) => h('button', { key: step.key, type: 'button', className: 'smw-flow-step', 'data-tone': step.tone, onClick: step.go },
          h('span', { className: 'smw-flow-label' }, h('i', { className: 'smw-flow-dot' }), step.label),
          h('span', { className: 'smw-flow-value' }, step.value),
          h('span', { className: 'smw-flow-sub' }, step.sub))));
    }

    function PageHead(props) {
      return h('header', { className: 'smw-page-head' },
        h('div', { className: 'smw-page-head-main' },
          h('h1', null, props.title),
          props.sub ? h('p', { className: 'smw-page-sub' }, props.sub) : null),
        props.children || null);
    }

    function BoardCard(props) {
      const item = props.item;
      const laneKey = props.laneKey;
      const targets = targetsOf(item);
      const published = targets.filter((target) => target.publishStatus === 'published').length;
      const partial = published > 0 && item.status !== 'published';
      const overdue = item.dueDate && item.dueDate < todayYmd() && ['draft', 'ready'].includes(item.status);
      const when = laneKey === 'published' && item.publishedAt
        ? fmtDateTime(item.publishedAt)
        : item.dueDate
          ? dateLabel(item.dueDate)
          : item.scheduledAt
            ? fmtDateTime(item.scheduledAt)
            : '';
      const open = props.onOpen;
      return h('div', {
        className: 'smw-kcard',
        role: 'button',
        tabIndex: 0,
        onClick: open,
        onKeyDown: (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } },
        'aria-label': `${item.title}，${STATUS[item.status]?.label || item.status}`,
        title: item.title,
      },
      h('div', { className: 'smw-kcard-top' },
        (item.platforms || []).map((platform) => h(PlatformPill, { key: platform, platform })),
        partial ? h(Badge, { tone: 'ready' }, `已发 ${published}/${targets.length}`) : null),
      h('div', { className: 'smw-kcard-title' }, item.title),
      h('div', { className: 'smw-kcard-meta' },
        when ? h('span', { className: `smw-kcard-date ${overdue ? 'is-danger' : ''}` }, h(Icon, { name: laneKey === 'published' ? 'send' : 'clock', size: 11 }), when) : null,
        item.materials && item.materials.length
          ? h('span', { className: 'smw-kcard-check' }, h(Icon, { name: 'image', size: 11 }), `${item.materials.length} 个素材`)
          : h('span', { className: 'smw-kcard-check' }, '还没素材'),
        item.notes ? h('span', { className: 'smw-kcard-check', title: item.notes }, h(Icon, { name: 'message', size: 11 }), '有备注') : null));
    }

    function BoardView(props) {
      const state = props.state;
      const items = state.items || [];
      const grouped = {
        draft: items.filter((item) => item.status === 'draft'),
        ready: items.filter((item) => item.status === 'ready'),
        publishing: items.filter((item) => item.status === 'publishing'),
        published: items.filter((item) => item.status === 'published'),
      };
      const lanes = [
        { key: 'draft', label: '草稿', tone: 'info', items: grouped.draft },
        { key: 'ready', label: '待发布', tone: 'accent', items: grouped.ready },
        { key: 'publishing', label: '发布中', tone: 'busy', items: grouped.publishing },
        { key: 'published', label: '已发布', tone: 'ok', items: grouped.published },
      ];
      for (const lane of lanes) {
        lane.items.sort((a, b) => {
          if (lane.key === 'published') {
            return String(b.publishedAt || b.scheduledAt || '').localeCompare(String(a.publishedAt || a.scheduledAt || ''));
          }
          const da = a.dueDate || '9999-99-99';
          const db = b.dueDate || '9999-99-99';
          return da === db ? String(b.updatedAt).localeCompare(String(a.updatedAt)) : da.localeCompare(db);
        });
      }
      const sampleCount = items.filter((item) => item.sample).length;
      return h('div', null,
        sampleCount ? h('div', { className: 'smw-banner' },
          h('span', { className: 'smw-banner-main' }, `示例数据 · 当前 ${sampleCount} 条，清空后换成你的内容。`),
          h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', onClick: props.onClearSamples, disabled: props.busy === 'clear' }, T.sample_clear)) : null,
        h('div', { className: 'smw-board' }, lanes.map((lane) => h('section', { key: lane.key, className: 'smw-lane', 'data-tone': lane.tone },
          h('header', { className: 'smw-lane-head' },
            h('span', { className: 'smw-lane-dot' }),
            h('h3', { className: 'smw-lane-title' }, lane.label),
            h('span', { className: 'smw-lane-count' }, lane.items.length)),
          h('div', { className: 'smw-lane-body' },
            lane.items.length
              ? lane.items.map((item) => h(BoardCard, { key: item.id, state, item, laneKey: lane.key, onOpen: () => props.onOpenItem(item.id) }))
              : h('div', { className: 'smw-lane-empty' }, lane.key === 'published' ? '发布后会出现在这里' : '这里还没有内容'))))),
        h('div', { className: 'smw-pagefoot' }, `修订 ${state.rev} · ${state.accounts.length} 个账号 · 数据保存在本机，由页面和对话工具共用`));
    }

    function ContentCard(props) {
      const item = props.item;
      const targets = targetsOf(item);
      const published = targets.filter((target) => target.publishStatus === 'published').length;
      const partial = published > 0 && item.status !== 'published';
      const overdue = item.dueDate && item.dueDate < todayYmd() && ['draft', 'ready'].includes(item.status);
      const open = props.onOpen;
      return h('div', {
        className: 'smw-ccard',
        role: 'button',
        tabIndex: 0,
        onClick: open,
        onKeyDown: (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } },
        'aria-label': `${item.title}，${STATUS[item.status]?.label || item.status}`,
      },
      h('div', { className: 'smw-ccard-top' },
        (item.platforms || []).map((platform) => h(PlatformPill, { key: platform, platform })),
        h('span', { className: 'smw-spacer' }),
        partial ? h(Badge, { tone: 'ready' }, `部分已发 ${published}/${targets.length}`) : null,
        h(StatusBadge, { status: item.status })),
      h('h3', { className: 'smw-ccard-title' }, item.title),
      item.body ? h('p', { className: 'smw-ccard-body' }, item.body) : null,
      h('div', { className: 'smw-ccard-foot' },
        item.dueDate ? h('span', { className: `smw-kcard-date ${overdue ? 'is-danger' : ''}` }, h(Icon, { name: 'clock', size: 11 }), dateLabel(item.dueDate)) : null,
        item.scheduledAt ? h('span', { className: 'smw-kcard-date' }, h(Icon, { name: 'send', size: 11 }), fmtDateTime(item.scheduledAt)) : null,
        item.materials && item.materials.length ? h('span', { className: 'smw-kcard-check' }, h(Icon, { name: 'image', size: 11 }), `${item.materials.length} 个素材`) : h('span', { className: 'smw-kcard-check' }, '还没素材'),
        item.notes ? h('span', { className: 'smw-kcard-check', title: item.notes }, h(Icon, { name: 'message', size: 11 }), '有备注') : null));
    }

    function ContentView(props) {
      const [query, setQuery] = useState('');
      const state = props.state;
      const items = state.items || [];
      const counts = { all: items.filter((item) => item.status !== 'archived').length };
      for (const item of items) counts[item.status] = (counts[item.status] || 0) + 1;
      const status = props.statusFilter || 'all';
      const platform = props.platformFilter || 'all';
      const statusOptions = [
        ['all', T.filter_all], ['draft', STATUS.draft.label], ['ready', STATUS.ready.label],
        ['publishing', STATUS.publishing.label], ['published', STATUS.published.label],
      ];
      const priority = { draft: 0, ready: 1, publishing: 2, published: 3, archived: 4 };
      const needle = query.trim().toLowerCase();
      const rows = items.filter((item) => {
        if (status === 'all' && item.status === 'archived') return false;
        if (status !== 'all' && item.status !== status) return false;
        if (platform !== 'all' && !(item.platforms || []).includes(platform)) return false;
        if (needle && !`${item.title} ${item.body}`.toLowerCase().includes(needle)) return false;
        return true;
      }).sort((a, b) => {
        const pa = priority[a.status] ?? 9;
        const pb = priority[b.status] ?? 9;
        if (pa !== pb) return pa - pb;
        const da = a.dueDate || '9999-99-99';
        const db = b.dueDate || '9999-99-99';
        return da === db ? String(b.updatedAt).localeCompare(String(a.updatedAt)) : da.localeCompare(db);
      });
      return h('div', null,
        h('div', { className: 'smw-toolbar' },
          h('label', { className: 'smw-search' },
            h(Icon, { name: 'search', size: 15 }),
            h('input', { value: query, onChange: (event) => setQuery(event.target.value), placeholder: T.content_search_ph, 'aria-label': T.content_search_ph })),
          h('label', { className: 'smw-select-wrap' },
            h('span', { className: 'smw-sr-only' }, '状态筛选'),
            h('select', { className: 'smw-select', value: status, onChange: (event) => props.onFilter({ status: event.target.value }) },
              statusOptions.map(([value, label]) => h('option', { key: value, value }, `${label}（${counts[value] || 0}）`)))),
          h('div', { className: 'smw-seg', role: 'group', 'aria-label': '平台筛选' },
            ['all', ...PLATFORM_IDS].map((key) => h('button', {
              key,
              type: 'button',
              className: `smw-seg-btn ${platform === key ? 'is-on' : ''}`,
              onClick: () => props.onFilter({ platform: key }),
            }, key === 'all' ? T.filter_platform_all : PLATFORM[key].name))),
          h('span', { className: 'smw-toolbar-spacer' }),
          h('span', { className: 'smw-count' }, `${rows.length} 条内容`),
          h('button', { type: 'button', className: 'smw-btn is-sm', onClick: props.onFromArticle }, h(Icon, { name: 'link', size: 13 }), T.from_article)),
        rows.length
          ? h('div', { className: 'smw-content-grid' }, rows.map((item) => h(ContentCard, { key: item.id, item, onOpen: () => props.onOpenItem(item.id) })))
          : h('div', { className: 'smw-empty-panel' }, h(Empty, {
            icon: 'content',
            title: T.content_empty,
            desc: status === 'all' && platform === 'all' && !needle ? T.content_empty_desc : '这个筛选条件下没有内容，换一个筛选或清空搜索看看。',
            action: h('button', { type: 'button', className: 'smw-btn is-primary is-sm', onClick: props.onNew }, T.new_content),
          })));
    }

    function PublishView(props) {
      const state = props.state;
      const [showPublished, setShowPublished] = useState(true);
      const platform = props.platformFilter || 'all';
      const priority = { queued: 0, publishing: 1, failed: 2, blocked: 3, idle: 4, published: 5 };
      const rows = [];
      for (const item of state.items || []) {
        if (item.status === 'archived') continue;
        const ready = ['ready', 'publishing', 'published'].includes(item.status);
        for (const target of targetsOf(item)) {
          if (platform !== 'all' && target.platform !== platform) continue;
          if (!ready && target.publishStatus !== 'published') continue;
          if (target.publishStatus === 'published' && !showPublished) continue;
          rows.push({ item, target });
        }
      }
      rows.sort((a, b) => {
        const pa = priority[a.target.publishStatus] ?? 9;
        const pb = priority[b.target.publishStatus] ?? 9;
        if (pa !== pb) return pa - pb;
        const da = a.item.dueDate || '9999-99-99';
        const db = b.item.dueDate || '9999-99-99';
        return da === db ? String(b.item.updatedAt).localeCompare(String(a.item.updatedAt)) : da.localeCompare(db);
      });
      const groups = [
        { key: 'waiting', title: T.publish_waiting, rows: rows.filter((row) => ['queued', 'publishing'].includes(row.target.publishStatus)) },
        { key: 'attention', title: T.publish_attention, rows: rows.filter((row) => ['failed', 'blocked'].includes(row.target.publishStatus)) },
        { key: 'idle', title: T.publish_idle, rows: rows.filter((row) => row.target.publishStatus === 'idle' && row.item.status === 'ready') },
        { key: 'done', title: T.publish_done, rows: rows.filter((row) => row.target.publishStatus === 'published') },
      ];
      const visibleGroups = groups.filter((group) => group.rows.length);
      return h('div', null,
        h('div', { className: 'smw-toolbar' },
          h('div', { className: 'smw-seg', role: 'group', 'aria-label': '平台筛选' },
            ['all', ...PLATFORM_IDS].map((key) => h('button', {
              key,
              type: 'button',
              className: `smw-seg-btn ${platform === key ? 'is-on' : ''}`,
              onClick: () => props.onPlatform(key),
            }, key === 'all' ? T.filter_platform_all : PLATFORM[key].name))),
          h('span', { className: 'smw-toolbar-spacer' }),
          h('label', { className: 'smw-toggle' },
            h('input', { type: 'checkbox', checked: showPublished, onChange: (event) => setShowPublished(event.target.checked) }),
            '显示已发布')),
        visibleGroups.length
          ? visibleGroups.map((group) => h('section', { key: group.key, className: 'smw-pub-group' },
            h('header', { className: 'smw-group-head' },
              h('h3', { className: 'smw-group-title' }, group.title),
              h('span', { className: 'smw-group-count' }, `${group.rows.length} 个平台目标`)),
            h('div', { className: 'smw-pub-table', role: 'table', 'aria-label': group.title },
              h('div', { className: 'smw-pub-head', role: 'row' },
                ['内容', '平台', '账号', '状态', '操作'].map((label) => h('span', { key: label, role: 'columnheader' }, label))),
              group.rows.map(({ item, target }) => h(PublishRow, {
                key: `${item.id}:${target.platform}`,
                state,
                item,
                target,
                busy: props.busy,
                onOpenItem: () => props.onOpenItem(item.id),
                onBegin: () => props.onBeginPublish(item.id, target.platform),
                onResend: () => props.onResend(item.id, target.platform),
              })))))
          : h('div', { className: 'smw-empty-panel' }, h(Empty, { icon: 'send', title: T.publish_empty, desc: T.publish_empty_desc })),
        h('div', { className: 'smw-pagefoot' }, '发布动作由当前会话的 computer use 完成；工作台只记录并展示回写结果，不绕过平台登录或验证码。'));
    }

    function PublishRow(props) {
      const item = props.item;
      const target = props.target;
      const status = target.publishStatus;
      const account = (props.state.accounts || []).find((row) => row.id === target.accountId);
      const resendable = status === 'queued' || status === 'publishing';
      const beginable = status === 'idle' || status === 'failed' || status === 'blocked';
      const noChat = props.busy === 'publish' || props.busy === 'resend';
      const when = target.publishedAt ? fmtDateTime(target.publishedAt) : target.lastAttemptAt ? `最近尝试 ${fmtDateTime(target.lastAttemptAt)}` : '';
      const contentNote = item.status === 'ready' ? '待发布' : item.status === 'publishing' ? '发布中' : item.status === 'published' ? '已发布' : (STATUS[item.status]?.label || item.status);
      const targets = targetsOf(item);
      const partial = item.status === 'ready' && targets.some((row) => row.publishStatus === 'published');
      return h('div', { className: 'smw-pub-row', role: 'row' },
        h('div', { className: 'smw-pub-cell smw-pub-content', role: 'cell' },
          h('div', { className: 'smw-pub-title' }, item.title),
          h('div', { className: 'smw-pub-sub' }, `内容：${contentNote}${partial ? '，部分平台已发' : ''}${item.dueDate ? `，截止 ${dateLabel(item.dueDate)}` : ''}`)),
        h('div', { className: 'smw-pub-cell', 'data-label': '平台', role: 'cell' }, h(PlatformPill, { platform: target.platform })),
        h('div', { className: 'smw-pub-cell', 'data-label': '账号', role: 'cell' },
          h('div', null, account ? account.name : T.detail_platform_no),
          h('div', { className: 'smw-pub-sub' }, VIS[target.visibility] || target.visibility)),
        h('div', { className: 'smw-pub-cell', 'data-label': '状态', role: 'cell' },
          h(TargetBadge, { status }),
          when ? h('div', { className: 'smw-pub-sub' }, when) : null,
          target.error ? h('div', { className: 'smw-pub-err', title: target.error }, target.error) : null),
        h('div', { className: 'smw-pub-cell smw-pub-actions', role: 'cell' },
          h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', onClick: props.onOpenItem }, '详情'),
          beginable && item.status === 'ready'
            ? h('button', { type: 'button', className: 'smw-btn is-primary is-sm', disabled: noChat, onClick: props.onBegin }, status === 'idle' ? T.publish_begin : T.publish_retry)
            : null,
          resendable
            ? h('button', { type: 'button', className: 'smw-btn is-primary is-sm', disabled: noChat, onClick: props.onResend }, T.publish_resend)
            : null,
          status === 'published' && target.postUrl
            ? h('a', { className: 'smw-pub-link', href: target.postUrl, target: '_blank', rel: 'noreferrer', title: target.postUrl }, h(Icon, { name: 'link', size: 12 }), '作品')
            : null,
          status === 'published' && !target.postUrl
            ? h('span', { className: 'smw-pub-ok' }, h(Icon, { name: 'check', size: 13 }), '已核实')
            : null,
          beginable && item.status !== 'ready'
            ? h('span', { className: 'smw-hint' }, '先标记待发布')
            : null));
    }

    function FirefoxSetupGuide(props) {
      const accounts = (props.state.accounts || []).filter((account) => account.browserMode === 'firefox-container');
      const readyCount = accounts.filter((account) => account.status === 'ready').length;
      const steps = [
        { title: '安装扩展', text: '在 Firefox 安装并启用 Mozilla 官方的 Multi-Account Containers 扩展（作者 Firefox）。' },
        { title: '创建容器', text: '点 Firefox 工具栏的扩展图标 →「管理身份」→「新建身份」，创建「抖音A」「抖音B」等容器；名称区分大小写。' },
        { title: '分别登录', text: '点容器名打开对应标签页，访问 creator.douyin.com 登录该账号；不要用无痕窗口，也不要从普通标签页登录。' },
        { title: '回到这里绑定', text: '编辑下方账号：浏览环境选「Firefox 多账号容器」，填同名容器和页面实际显示的昵称，再标记为「已登录可用」。' },
      ];
      return h('section', { className: 'smw-firefox-guide', 'aria-label': 'Firefox 多账号容器引导' },
        h('div', { className: 'smw-firefox-guide-head' },
          h('span', { className: 'smw-firefox-guide-kicker' }, h(Icon, { name: 'user', size: 13 }), '多账号隔离 · 可选方案'),
          h('h2', { className: 'smw-firefox-guide-title' }, '用 Firefox 多账号容器同时登录多个抖音号'),
          h('p', { className: 'smw-firefox-guide-sub' }, '一个容器对应一个账号，Cookie 和登录态互相隔离。同一个 Firefox 窗口里可以保留多个账号，发帖时工作台只操作对应容器的标签页。')),
        h('ol', { className: 'smw-firefox-guide-steps' }, steps.map((step, index) => h('li', { key: step.title, className: 'smw-firefox-step' },
          h('span', { className: 'smw-firefox-step-no', 'aria-hidden': 'true' }, index + 1),
          h('span', null, h('strong', { className: 'smw-firefox-step-title' }, step.title), h('span', { className: 'smw-firefox-step-text' }, step.text))))),
        h('div', { className: 'smw-firefox-guide-foot' },
          h('span', { className: 'smw-firefox-guide-status' }, accounts.length ? `已绑定 ${accounts.length} 个 Firefox 容器账号 · ${readyCount} 个已登录可用` : '还没有绑定 Firefox 容器账号'),
          accounts.length ? h('button', { type: 'button', className: 'smw-btn is-primary is-sm', disabled: props.busy === 'firefox-setup', onClick: props.onFirefoxSetup }, h(Icon, { name: 'settings', size: 13 }), T.accounts_firefox_setup) : null,
          h('span', { className: 'smw-hint' }, accounts.length
            ? '「准备 Firefox 容器」会协助检查扩展、创建容器并打开登录页；首次登录、扫码和验证码仍需要你手动完成。'
            : '先在下方添加账号并选择「Firefox 多账号容器」，按钮会自动出现。')));
    }

    function AccountsView(props) {
      const state = props.state;
      return h('div', null,
        h('div', { className: 'smw-toolbar' },
          h('span', { className: 'smw-hint' }, T.accounts_check_hint),
          h('span', { className: 'smw-toolbar-spacer' }),
          h('button', {
            type: 'button',
            className: 'smw-btn',
            disabled: props.busy === 'login-check',
            onClick: props.onCheckLogin,
          }, h(Icon, { name: 'refresh', size: 14, className: props.busy === 'login-check' ? 'smw-spin' : '' }), T.accounts_check_login)),
        h(FirefoxSetupGuide, { state, busy: props.busy, onFirefoxSetup: props.onFirefoxSetup }),
        h('div', { className: 'smw-acct-sections' }, PLATFORM_IDS.map((platform) => {
          const accounts = allAccountsFor(state, platform);
          return h('section', { key: platform },
            h('header', { className: 'smw-subhead-row' },
              h(PlatformPill, { platform }),
              h('span', { className: 'smw-panel-count' }, `${accounts.length} 个账号`),
              h('span', { className: 'smw-spacer' }),
              h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', onClick: () => props.onNewAccount(platform) }, h(Icon, { name: 'plus', size: 13 }), T.accounts_add)),
            accounts.length
              ? h('div', { className: 'smw-acct-grid' }, accounts.map((account) => h(AccountCard, {
                key: account.id,
                account,
                busy: props.busy,
                onEdit: () => props.onEditAccount(account),
                onStatus: (status) => props.onSetAccountStatus(account, status),
              })))
              : h('div', { className: 'smw-note-card' }, h(Icon, { name: 'user', size: 15 }), h('span', null, T.accounts_empty)));
        })),
        h('div', { className: 'smw-pagefoot' }, '账号登录状态由你手工确认，或点上方「检查登录状态」让 computer use 只读核对。工作台不读取浏览器登录态，也不保存密码、Cookie 或令牌。'));
    }

    function AccountCard(props) {
      const account = props.account;
      const status = ACCOUNT_STATUS[account.status] || ACCOUNT_STATUS.pending;
      return h('article', { className: 'smw-acct-card' },
        h('header', { className: 'smw-acct-head' },
          h('div', { className: `smw-acct-mark is-${account.platform}` }, PLATFORM[account.platform].short),
          h('div', { className: 'smw-acct-id' },
            h('h3', { className: 'smw-acct-name' }, account.name),
            h('p', { className: 'smw-acct-handle' }, account.handle || '未填昵称')),
          h(Badge, { tone: status.tone, dot: true }, status.label)),
        h('dl', { className: 'smw-facts' },
          h('div', { className: 'smw-facts-row' }, h('dt', null, '默认可见范围'), h('dd', null, VIS[account.defaultVisibility] || account.defaultVisibility)),
          h('div', { className: 'smw-facts-row' }, h('dt', null, '浏览环境'), h('dd', null, accountBrowserEnvironment(account))),
          h('div', { className: 'smw-facts-row' }, h('dt', null, '最近确认'), h('dd', null, relativeTime(account.statusUpdatedAt))),
          h('div', { className: 'smw-facts-row is-wide' },
            h('dt', null, '创作者中心'),
            h('dd', null, h('a', { href: account.profileUrl, target: '_blank', rel: 'noreferrer' }, account.profileUrl)))),
        account.note ? h('p', { className: 'smw-acct-note' }, account.note) : null,
        h('footer', { className: 'smw-acct-foot' },
          h('button', {
            type: 'button',
            className: `smw-btn is-sm ${account.status === 'ready' ? 'is-ghost' : 'is-primary'}`,
            disabled: props.busy === 'account',
            onClick: () => props.onStatus(account.status === 'ready' ? 'expired' : 'ready'),
          }, account.status === 'ready' ? T.accounts_mark_expired : T.accounts_mark_ready),
          h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', disabled: props.busy === 'account', onClick: props.onEdit }, h(Icon, { name: 'edit', size: 12 }), T.accounts_edit)));
    }

    function ItemDetail(props) {
      const state = props.state;
      const item = props.item;
      const [localBusy, setLocalBusy] = useState('');
      const [localError, setLocalError] = useState('');
      const busy = Boolean(props.busy || localBusy);
      const targets = targetsOf(item);
      const hasActive = targets.some((target) => target.publishStatus === 'queued' || target.publishStatus === 'publishing');
      const publishedCount = targets.filter((target) => target.publishStatus === 'published').length;
      const canEdit = item.status !== 'published' && item.status !== 'archived' && !hasActive;
      const hasXhs = (item.platforms || []).includes('xhs');
      const hasDouyin = (item.platforms || []).includes('douyin');
      const hasMaimai = (item.platforms || []).includes('maimai');
      const partial = publishedCount > 0 && item.status !== 'published';

      async function runTransition(event) {
        setLocalError('');
        setLocalBusy('transition');
        const result = await props.onTransition(event);
        setLocalBusy('');
        if (!result || !result.ok) setLocalError((result && result.error) || '状态更新失败');
      }

      async function releaseTarget(platform) {
        setLocalError('');
        setLocalBusy('release');
        const result = await props.onRelease(platform);
        setLocalBusy('');
        if (result && result.error) setLocalError(result.error);
      }

      async function restoreTargetRevision(revisionId) {
        if (busy) return;
        setLocalError('');
        setLocalBusy('revision');
        const result = await props.onRestoreRevision(revisionId);
        setLocalBusy('');
        if (result && result.error) setLocalError(result.error);
      }

      function copyPath(path) {
        copyText(path).then((ok) => props.onToast && props.onToast(ok ? '路径已复制' : '复制失败，请手动选择'));
      }

      let workflow = null;
      if (item.status === 'draft') {
        workflow = h('button', { type: 'button', className: 'smw-btn is-primary', disabled: busy, onClick: () => runTransition('mark_ready') }, h(Icon, { name: 'check', size: 14 }), T.mark_ready);
      } else if (item.status === 'ready') {
        workflow = h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8 } },
          h('button', { type: 'button', className: 'smw-btn is-ghost', disabled: busy, onClick: () => runTransition('reopen') }, T.reopen),
          h('button', { type: 'button', className: 'smw-btn is-danger', disabled: busy, onClick: () => runTransition('archive') }, T.archive_action));
      } else if (item.status === 'published') {
        workflow = h('button', { type: 'button', className: 'smw-btn is-danger', disabled: busy, onClick: () => runTransition('archive') }, T.archive_action);
      } else if (item.status === 'archived') {
        workflow = h('button', { type: 'button', className: 'smw-btn is-primary', disabled: busy, onClick: () => runTransition('restore') }, T.restore_action);
      } else if (item.status === 'publishing') {
        workflow = h('span', { className: 'smw-hint' }, T.detail_no_publish);
      }

      const copySections = [];
      if (hasXhs) {
        copySections.push(h('div', { key: 'xhs', className: 'smw-copy-section' },
          h('div', { className: 'smw-copy-head' },
            h('span', null, T.detail_xhs_title),
            h('span', { className: `smw-copy-count ${charLength(xhsTitle(item)) > 20 ? 'is-danger' : ''}` }, `${charLength(xhsTitle(item))}/20`)),
          h('p', { className: 'smw-copy-title' }, xhsTitle(item) || '—'),
          h('div', { className: 'smw-copy-head' },
            h('span', null, T.detail_xhs_body),
            h('span', { className: `smw-copy-count ${charLength(item.body) > 1000 ? 'is-danger' : ''}` }, `${charLength(item.body)}/1000`)),
          item.body
            ? h('div', { className: `smw-copy-box ${charLength(item.body) > 320 ? 'is-scroll' : ''}` }, item.body)
            : h('div', { className: 'smw-copy-empty' }, T.detail_empty_body)));
      }
      if (hasDouyin && (item.captionDouyin || !hasXhs)) {
        copySections.push(h('div', { key: 'douyin', className: 'smw-copy-section' },
          h('div', { className: 'smw-copy-head' },
            h('span', null, T.detail_douyin_caption),
            h('span', { className: `smw-copy-count ${charLength(douyinCaption(item)) > 1000 ? 'is-danger' : ''}` }, `${charLength(douyinCaption(item))}/1000`)),
          douyinCaption(item)
            ? h('div', { className: `smw-copy-box ${charLength(douyinCaption(item)) > 320 ? 'is-scroll' : ''}` }, douyinCaption(item))
            : h('div', { className: 'smw-copy-empty' }, T.detail_empty_body)));
      }
      if (hasDouyin && !item.captionDouyin && hasXhs) {
        copySections.push(h('div', { key: 'douyin-alias', className: 'smw-hint', style: { marginTop: 12 } }, '抖音文案沿用正文。'));
      }
      if (hasMaimai && hasXhs) {
        copySections.push(h('div', { key: 'maimai-alias', className: 'smw-hint', style: { marginTop: 12 } }, '脉脉动态沿用同一份短标题和正文（标题≤20字、正文≤1000字），可见范围只能是公开。'));
      } else if (hasMaimai) {
        copySections.push(h('div', { key: 'maimai', className: 'smw-copy-section' },
          h('div', { className: 'smw-copy-head' },
            h('span', null, T.detail_maimai_title),
            h('span', { className: `smw-copy-count ${charLength(xhsTitle(item)) > 20 ? 'is-danger' : ''}` }, `${charLength(xhsTitle(item))}/20`)),
          h('p', { className: 'smw-copy-title' }, xhsTitle(item) || '—'),
          h('div', { className: 'smw-copy-head' },
            h('span', null, T.detail_maimai_body),
            h('span', { className: `smw-copy-count ${charLength(item.body) > 1000 ? 'is-danger' : ''}` }, `${charLength(item.body)}/1000`)),
          item.body
            ? h('div', { className: `smw-copy-box ${charLength(item.body) > 320 ? 'is-scroll' : ''}` }, item.body)
            : h('div', { className: 'smw-copy-empty' }, T.detail_empty_body),
          h('div', { className: 'smw-hint', style: { marginTop: 8 } }, '脉脉社区动态只能公开发布；没有「仅自己可见」选项。')));
      }
      const copyCard = h('section', { className: 'smw-panel' },
        h('header', { className: 'smw-panel-head' },
          h('h3', { className: 'smw-panel-title' }, T.detail_copy),
          h('span', { className: 'smw-spacer' }),
          h('span', { className: 'smw-panel-count' }, `${relativeTime(item.updatedAt)}编辑`)),
        copySections.length ? copySections : h('div', { className: 'smw-copy-empty' }, T.detail_empty_body),
        item.tags && item.tags.length
          ? h('div', { className: 'smw-tag-row' }, item.tags.map((tag) => h('span', { key: tag, className: 'smw-tag' }, `#${tag}`)))
          : null);

      const skillsCard = canEdit
        ? h('section', { className: 'smw-panel' },
          h('header', { className: 'smw-panel-head' },
            h('h3', { className: 'smw-panel-title' }, T.skill_title),
            h('span', { className: 'smw-spacer' }),
            h('span', { className: 'smw-panel-count' }, 'Skill')),
          h('div', { className: 'smw-hint', style: { marginBottom: 10 } }, T.skill_hint),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 10 } },
            h('div', { className: 'smw-note-card', style: { display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' } },
              h('button', { type: 'button', className: 'smw-btn is-primary is-sm', disabled: busy, onClick: () => props.onSkill('text-polish') }, h(Icon, { name: 'edit', size: 13 }), T.skill_polish_label),
              h('span', { className: 'smw-hint' }, T.skill_polish_hint)),
            h('div', { className: 'smw-note-card', style: { display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' } },
              h('button', { type: 'button', className: 'smw-btn is-sm', disabled: busy, onClick: () => props.onSkill('aitoearn') }, h(Icon, { name: 'image', size: 13 }), T.skill_aitoearn_label),
              h('span', { className: 'smw-hint' }, T.skill_aitoearn_hint))))
        : null;

      const revisionRows = (item.revisions || []).slice(-5).reverse();
      const revisionsCard = revisionRows.length
        ? h('section', { className: 'smw-panel' },
          h('header', { className: 'smw-panel-head' },
            h('h3', { className: 'smw-panel-title' }, T.revisions_title),
            h('span', { className: 'smw-spacer' }),
            h('span', { className: 'smw-panel-count' }, `${item.revisions.length} 个历史版本`)),
          h('div', { className: 'smw-hint', style: { marginBottom: 8 } }, T.revisions_hint),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
            revisionRows.map((revision) => h('div', { key: revision.id, className: 'smw-note-card', style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
              h('div', { style: { flex: '1 1 240px', minWidth: 0 } },
                h('div', { className: 'smw-check-label' }, revision.title || item.title || '未命名'),
                h('div', { className: 'smw-hint' }, `${relativeTime(revision.savedAt)} · ${Array.from(revision.body || '').slice(0, 80).join('') || '（无正文）'}`)),
              canEdit
                ? h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', disabled: busy, onClick: () => restoreTargetRevision(revision.id) }, T.revisions_restore)
                : null))))
        : null;

      const materialsCard = h('section', { className: 'smw-panel' },
        h('header', { className: 'smw-panel-head' },
          h('h3', { className: 'smw-panel-title' }, T.detail_materials),
          h('span', { className: 'smw-spacer' }),
          h('span', { className: 'smw-panel-count' }, `${item.materials.length} 个文件`)),
        item.materials.length
          ? h('div', { className: 'smw-material-list' }, item.materials.map((material) => h('div', { key: material.id || material.path, className: 'smw-material-row' },
            material.kind === 'image' || isPreviewableImagePath(material.path)
              ? h(MaterialThumb, { path: material.path, onOpen: props.onPreview })
              : h('span', { className: 'smw-material-icon' }, h(Icon, { name: material.kind === 'video' ? 'video' : 'file', size: 15 })),
            h('div', { className: 'smw-material-main' },
              h('div', { className: 'smw-material-name' }, material.name),
              h('div', { className: 'smw-material-path' }, material.path)),
            h('button', { type: 'button', className: 'smw-icon-btn', title: '复制路径', 'aria-label': '复制路径', onClick: () => copyPath(material.path) }, h(Icon, { name: 'copy', size: 13 })))))
          : h('div', { className: 'smw-note-card' }, h(Icon, { name: 'image', size: 15 }), h('span', null, T.detail_empty_materials)));

      const notesCard = h('section', { className: 'smw-panel' },
        h('header', { className: 'smw-panel-head' },
          h('h3', { className: 'smw-panel-title' }, T.notes_label),
          h('span', { className: 'smw-spacer' }),
          canEdit ? h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', disabled: busy, onClick: props.onEdit }, h(Icon, { name: 'edit', size: 12 }), '编辑备注') : null),
        item.notes
          ? h('div', { className: 'smw-copy-box' }, item.notes)
          : h('div', { className: 'smw-copy-empty' }, '还没有备注。编辑内容时可以写下选题、写作要求或发布注意事项，AI 写文案时会读取这里。'));

      const targetsCard = h('section', { className: 'smw-panel' },
        h('header', { className: 'smw-panel-head' },
          h('h3', { className: 'smw-panel-title' }, T.detail_targets),
          h('span', { className: 'smw-spacer' }),
          h('span', { className: 'smw-panel-count' }, `${publishedCount}/${targets.length} 已发`)),
        h('div', { className: 'smw-target-list' }, targets.map((target) => {
          const platform = target.platform;
          const account = (state.accounts || []).find((row) => row.id === target.accountId);
          const status = target.publishStatus;
          const canBegin = item.status === 'ready' && ['idle', 'failed', 'blocked'].includes(status);
          const canResend = status === 'queued' || status === 'publishing';
          const stale = isStalePublishingTarget(target);
          let metaText = target.runId ? `最近发布单 ${target.runId}` : '还没有生成发布单';
          if (!target.runId && item.status === 'draft') metaText = '先标记待发布，再生成发布单';
          if (stale) metaText += ' · 已超过 15 分钟未回写';
          return h('div', { key: platform, className: 'smw-target-card' },
            h('div', { className: 'smw-target-top' },
              h(PlatformPill, { platform }),
              h(TargetBadge, { status }),
              h('span', { className: 'smw-spacer' }),
              h('span', { className: 'smw-meta' }, account ? account.name : T.detail_platform_no)),
            h('div', { className: 'smw-target-sub' },
              `可见范围：${VIS[target.visibility] || target.visibility}`,
              target.publishedAt ? `，发布于 ${fmtDateTime(target.publishedAt)}` : target.lastAttemptAt ? `，最近尝试 ${fmtDateTime(target.lastAttemptAt)}` : ''),
            target.error ? h('div', { className: 'smw-target-error' }, `${T.detail_last_error}：${target.error}`) : null,
            target.postUrl ? h('div', { className: 'smw-target-link' }, h('a', { href: target.postUrl, target: '_blank', rel: 'noreferrer' }, target.postUrl)) : null,
            h('div', { className: 'smw-target-foot' },
              h('span', { className: 'smw-target-meta' }, metaText),
              h('div', { className: 'smw-target-actions' },
                canBegin ? h('button', { type: 'button', className: 'smw-btn is-primary is-sm', disabled: busy, onClick: () => props.onPublish(platform) }, status === 'idle' ? T.detail_publish_now : T.publish_retry) : null,
                canResend ? h('button', { type: 'button', className: 'smw-btn is-primary is-sm', disabled: busy, onClick: () => props.onResend(platform) }, T.detail_resend) : null,
                canResend && stale ? h('button', { type: 'button', className: 'smw-btn is-danger is-sm', disabled: busy, onClick: () => releaseTarget(platform) }, T.detail_release) : null,
                status === 'published' ? h('span', { className: 'smw-pub-ok' }, h(Icon, { name: 'check', size: 13 }), '已核实') : null)));
        })));

      return h('div', { className: 'smw-subpage' },
        h('div', { className: 'smw-detail-head' },
          h('div', { className: 'smw-detail-bar' },
            h('button', { type: 'button', className: 'smw-back', title: T.detail_back, 'aria-label': T.detail_back, onClick: props.onBack }, h(Icon, { name: 'back', size: 16 })),
            h('span', { className: 'smw-crumb' }, T.detail_back),
            h('span', { className: 'smw-spacer' }),
            workflow,
            canEdit ? h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', disabled: busy, onClick: props.onEdit }, h(Icon, { name: 'edit', size: 13 }), T.detail_edit) : null),
          h('div', { className: 'smw-detail-kicker' },
            (item.platforms || []).map((platform) => h(PlatformPill, { key: platform, platform })),
            h(StatusBadge, { status: item.status }),
            item.sample ? h(Badge, { tone: 'muted' }, '示例') : null,
            partial ? h(Badge, { tone: 'ready' }, `部分已发 ${publishedCount}/${targets.length}`) : null),
          h('h1', { className: 'smw-detail-title' }, item.title),
          h('div', { className: 'smw-detail-meta' },
            item.dueDate ? h('span', { className: 'smw-meta' }, h(Icon, { name: 'clock', size: 13 }), `截止 ${dateLabel(item.dueDate)}`) : null,
            item.scheduledAt ? h('span', { className: 'smw-meta' }, h(Icon, { name: 'send', size: 12 }), `排期 ${fmtDateTime(item.scheduledAt)}`) : null,
            h('span', { className: 'smw-meta' }, `更新于 ${relativeTime(item.updatedAt)}`)),
          partial ? h('div', { className: 'smw-note-card is-warn', style: { marginTop: 12 } }, h(Icon, { name: 'warn', size: 15 }), h('span', null, T.detail_partial)) : null,
          localError ? h('div', { className: 'smw-form-error', style: { marginTop: 12 } }, localError) : null),
        h('div', { className: 'smw-detail-layout' },
          h('div', { className: 'smw-detail-main' }, copyCard, skillsCard, revisionsCard, materialsCard, notesCard),
          h('aside', { className: 'smw-detail-side' }, targetsCard)),
        h('div', { className: 'smw-pagefoot' }, `内容 id ${item.id} · 创建于 ${fmtDateTime(item.createdAt)} · 最近更新 ${relativeTime(item.updatedAt)}`));
    }

    function MonitorView(props) {
      const monitor = props.stats && props.stats.monitor;
      if (!monitor) {
        return h('div', { className: 'smw-panel' },
          h('div', { className: 'smw-empty' },
            h(Icon, { name: 'refresh', size: 22 }),
            h('div', { className: 'smw-empty-desc' }, T.monitor_not_loaded)));
      }
      const alerts = monitor.alerts || [];
      const reviewing = PLATFORM_IDS.reduce((sum, platform) => sum + (((monitor.platforms || {})[platform] || {}).reviewing || 0), 0);
      const urgent = alerts.filter((alert) => alert.tone === 'danger' || alert.tone === 'warn').length;
      const withData = Math.max(0, (monitor.publishedTargets || 0) - (monitor.missingMetrics || 0));
      const statCards = [
        {
          key: 'published',
          label: '已发布目标',
          value: monitor.publishedTargets || 0,
          sub: PLATFORM_IDS.map((id) => `${PLATFORM[id].name} ${(monitor.platforms?.[id]?.published || 0)} 条`).join(' · '), 
        },
        {
          key: 'reviewing',
          label: '平台审核中',
          value: reviewing,
          sub: '页面显示仍在审核的作品',
        },
        {
          key: 'data',
          label: '有数据快照',
          value: withData,
          sub: `24 小时内更新 ${monitor.freshMetrics || 0} 条`,
        },
        {
          key: 'attention',
          label: '需关注',
          value: urgent,
          sub: '失败、超时、逾期或平台未通过',
        },
      ];

      function renderAlert(alert, index) {
        const clickable = Boolean(alert.itemId && props.onOpenItem);
        const Tag = clickable ? 'button' : 'div';
        return h(Tag, {
          key: `${alert.kind || 'alert'}:${index}`,
          type: clickable ? 'button' : undefined,
          className: 'smw-alert',
          'data-tone': alert.tone || 'info',
          onClick: clickable ? () => props.onOpenItem(alert.itemId) : undefined,
        },
        h('span', { className: 'smw-alert-dot' }),
        h('div', { className: 'smw-alert-main' },
          h('div', { className: 'smw-alert-title' },
            alert.platform ? h(PlatformPill, { platform: alert.platform }) : null,
            h('span', null, alert.title || '')),
          h('div', { className: 'smw-alert-text' }, alert.text || '')));
      }

      function renderPost(post) {
        const moderation = MODERATION[post.moderationState] || MODERATION.unknown;
        return h('article', { key: `${post.itemId}:${post.platform}`, className: 'smw-mon-post' },
          h('div', { className: 'smw-mon-post-head' },
            h('h3', { className: 'smw-mon-post-title' }, post.title),
            h(Badge, { tone: moderation.tone, dot: true }, moderation.label),
            h(Badge, { tone: 'muted' }, post.visibility || '可见范围未记录')),
          h('div', { className: 'smw-mon-post-meta' },
            h('span', null, post.accountName || '账号未绑定'),
            h('span', null, `发布 ${post.publishedAt ? relativeTime(post.publishedAt) : '未知'}`),
            h('span', null, `${T.monitor_state_checked} ${post.checkedAt ? relativeTime(post.checkedAt) : T.monitor_unknown}`),
            post.moderationNote ? h('span', null, post.moderationNote) : null),
          post.metrics
            ? h('div', { className: 'smw-mon-metrics' }, METRICS.map((metric) => {
              const value = post.metrics[metric.key];
              const delta = post.deltas ? post.deltas[metric.key] : undefined;
              const deltaClass = delta > 0 ? ' is-up' : delta < 0 ? ' is-down' : '';
              const deltaText = delta === 0 ? '较上次持平' : `较上次 ${delta > 0 ? '+' : ''}${Number(delta).toLocaleString('zh-CN')}`;
              return h('div', { key: metric.key, className: 'smw-mon-metric' },
                h('div', { className: 'smw-mon-metric-label' }, metric.label),
                h('div', { className: 'smw-mon-metric-value' }, typeof value === 'number' ? value.toLocaleString('zh-CN') : '—'),
                typeof delta === 'number' ? h('div', { className: `smw-mon-metric-delta${deltaClass}` }, deltaText) : null);
            }))
            : h('div', { className: 'smw-note-card', style: { marginTop: 10 } }, h(Icon, { name: 'refresh', size: 14 }), h('span', null, T.monitor_no_metrics)),
          h('div', { className: 'smw-mon-post-meta' },
            post.metrics && post.metrics.capturedAt ? h('span', null, `${T.monitor_snapshot} ${relativeTime(post.metrics.capturedAt)}`) : null,
            post.metrics && post.metrics.note ? h('span', null, post.metrics.note) : null,
            post.postUrl ? h('a', { href: post.postUrl, target: '_blank', rel: 'noreferrer' }, '作品链接') : null),
          h('div', { className: 'smw-mon-post-foot' },
            h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', onClick: () => props.onOpenItem(post.itemId) }, T.monitor_open, h(Icon, { name: 'send', size: 12 }))));
      }

      return h('div', { className: 'smw-monitor' },
        h('div', { className: 'smw-mon-toolbar' },
          h('p', { className: 'smw-mon-note' }, `${T.monitor_metrics_note} ${T.monitor_refresh_hint}`),
          h('button', {
            type: 'button',
            className: 'smw-btn is-primary',
            disabled: props.busy === 'monitor',
            onClick: props.onRefreshMonitor,
          }, h(Icon, { name: 'refresh', size: 14, className: props.busy === 'monitor' ? 'smw-spin' : '' }), T.monitor_refresh)),
        h('div', { className: 'smw-mon-stats' }, statCards.map((card) => h('div', { key: card.key, className: 'smw-mon-stat' },
          h('div', { className: 'smw-mon-stat-label' }, card.label),
          h('div', { className: 'smw-mon-stat-value' }, card.value),
          h('div', { className: 'smw-mon-stat-sub' }, card.sub)))),
        h('section', { className: 'smw-panel' },
          h('header', { className: 'smw-panel-head' },
            h('h3', { className: 'smw-panel-title' }, T.monitor_alert_title),
            h('span', { className: 'smw-spacer' }),
            h('span', { className: 'smw-panel-count' }, `${alerts.length} 项`)),
          alerts.length
            ? h('div', { className: 'smw-alert-list' }, alerts.map(renderAlert))
            : h('div', { className: 'smw-note-card' }, h(Icon, { name: 'check', size: 15 }), h('span', null, T.monitor_no_alerts))),
        PLATFORM_IDS.map((platform) => {
          const posts = (monitor.posts || []).filter((post) => post.platform === platform);
          const stats = (monitor.platforms || {})[platform] || {};
          return h('section', { key: platform, className: 'smw-panel smw-mon-platform' },
            h('header', { className: 'smw-panel-head' },
              h(PlatformPill, { platform }),
              h('h3', { className: 'smw-panel-title' }, `${PLATFORM[platform].name}作品`),
              h('span', { className: 'smw-spacer' }),
              h('span', { className: 'smw-panel-count' }, `已发布 ${posts.length} 条 · 审核中 ${stats.reviewing || 0} 条`)),
            posts.length
              ? posts.map(renderPost)
              : h('div', { className: 'smw-note-card' }, h(Icon, { name: 'content', size: 15 }), h('span', null, T.monitor_empty_posts)));
        }),
        h('div', { className: 'smw-pagefoot' }, `${T.monitor_metrics_note} 最近生成：${fmtDateTime(monitor.generatedAt)}`));
    }

    function TrackingView(props) {
      const monitor = props.stats && props.stats.monitor;
      if (!monitor) {
        return h('div', { className: 'smw-panel' },
          h('div', { className: 'smw-empty' },
            h(Icon, { name: 'refresh', size: 22 }),
            h('div', { className: 'smw-empty-desc' }, T.monitor_not_loaded)));
      }
      const posts = monitor.posts || [];
      const inboxes = monitor.inboxes || [];
      const inboxTotals = monitor.inboxTotals || {};
      const sumMetric = (key) => posts.reduce((sum, post) => sum + (post.metrics && typeof post.metrics[key] === 'number' ? post.metrics[key] : 0), 0);
      const viewsTotal = sumMetric('views');
      const commentsTotal = sumMetric('comments');
      const withMetrics = posts.filter((post) => post.metrics).length;
      const inboxCaptured = typeof inboxTotals.captured === 'number' ? inboxTotals.captured : inboxes.filter((row) => row.inbox).length;
      const summaryCards = [
        { key: 'posts', label: '已发布作品', value: posts.length, sub: `有数据快照 ${withMetrics} 条` },
        { key: 'views', label: '累计阅读 / 浏览', value: viewsTotal.toLocaleString('zh-CN'), sub: '来自已采集的页面数字' },
        { key: 'comments', label: '累计评论', value: commentsTotal.toLocaleString('zh-CN'), sub: '来自已采集的页面数字' },
        {
          key: 'inbox',
          label: '未读私信（账号级）',
          value: inboxCaptured ? String(inboxTotals.unread ?? 0) : '—',
          sub: `今日新增 ${inboxCaptured ? (inboxTotals.newToday ?? 0) : '—'} · 已获取 ${inboxCaptured}/${inboxes.length} 个账号`,
        },
      ];

      function metric(label, value) {
        return h('div', { className: 'smw-track-metric' },
          h('div', { className: 'smw-mon-metric-label' }, label),
          h('div', { className: 'smw-mon-metric-value' }, value));
      }

      function renderPost(post) {
        const metrics = post.metrics;
        const views = metrics && typeof metrics.views === 'number' ? metrics.views : null;
        const comments = metrics && typeof metrics.comments === 'number' ? metrics.comments : null;
        const perPostMessages = metrics && typeof metrics.messages === 'number' ? metrics.messages : null;
        return h('article', { key: `${post.itemId}:${post.platform}`, className: 'smw-track-row' },
          h('div', { className: 'smw-track-main' },
            h('div', { className: 'smw-track-title-row' },
              h(PlatformPill, { platform: post.platform }),
              h('button', { type: 'button', className: 'smw-track-title', onClick: () => props.onOpenItem(post.itemId) }, post.title)),
            h('div', { className: 'smw-track-meta' },
              h('span', null, post.accountName || '账号未绑定'),
              h('span', null, `${T.tracking_updated} ${metrics && metrics.capturedAt ? relativeTime(metrics.capturedAt) : T.tracking_never}`))),
          metrics
            ? h('div', { className: 'smw-track-metrics' },
              metric(T.tracking_views, views === null ? '—' : views.toLocaleString('zh-CN')),
              metric(T.tracking_comments, comments === null ? '—' : comments.toLocaleString('zh-CN')),
              perPostMessages === null ? null : metric(T.tracking_dm_per_post, perPostMessages.toLocaleString('zh-CN')))
            : h('div', { className: 'smw-note-card', style: { marginTop: 10 } }, h(Icon, { name: 'refresh', size: 14 }), h('span', null, T.tracking_no_metrics)));
      }

      function renderInbox(row) {
        const inbox = row.inbox;
        return h('article', { key: row.accountId, className: 'smw-inbox-card' },
          h('div', { className: 'smw-inbox-head' },
            h(PlatformPill, { platform: row.platform }),
            h('span', { className: 'smw-inbox-name' }, row.accountName)),
          inbox
            ? h(React.Fragment, null,
              h('div', { className: 'smw-inbox-metrics' },
                metric(T.tracking_inbox_unread, typeof inbox.unread === 'number' ? inbox.unread.toLocaleString('zh-CN') : '—'),
                metric(T.tracking_inbox_today, typeof inbox.newToday === 'number' ? inbox.newToday.toLocaleString('zh-CN') : '—'),
                metric(T.tracking_inbox_conversations, typeof inbox.conversations === 'number' ? inbox.conversations.toLocaleString('zh-CN') : '—')),
              h('div', { className: 'smw-track-meta' },
                h('span', null, `${T.tracking_inbox_updated} ${inbox.capturedAt ? relativeTime(inbox.capturedAt) : '未知'}`)))
            : h('div', { className: 'smw-note-card', style: { marginTop: 10 } }, h(Icon, { name: 'refresh', size: 14 }), h('span', null, T.tracking_inbox_none)));
      }

      return h('div', { className: 'smw-tracking' },
        h('div', { className: 'smw-mon-toolbar' },
          h('p', { className: 'smw-mon-note' }, T.tracking_note),
          h('button', {
            type: 'button',
            className: 'smw-btn is-primary',
            disabled: props.busy === 'tracking',
            onClick: props.onRefreshTracking,
          }, h(Icon, { name: 'refresh', size: 14, className: props.busy === 'tracking' ? 'smw-spin' : '' }), T.tracking_refresh_all)),
        h('div', { className: 'smw-mon-stats' }, summaryCards.map((card) => h('div', { key: card.key, className: 'smw-mon-stat' },
          h('div', { className: 'smw-mon-stat-label' }, card.label),
          h('div', { className: 'smw-mon-stat-value' }, card.value),
          h('div', { className: 'smw-mon-stat-sub' }, card.sub)))),
        h('section', { className: 'smw-panel' },
          h('header', { className: 'smw-panel-head' },
            h('h3', { className: 'smw-panel-title' }, T.tracking_posts_title),
            h('span', { className: 'smw-spacer' }),
            h('span', { className: 'smw-panel-count' }, `${posts.length} 条`)),
          posts.length
            ? h('div', { className: 'smw-track-list' }, posts.map(renderPost))
            : h('div', { className: 'smw-note-card' }, h(Icon, { name: 'content', size: 15 }), h('span', null, T.tracking_no_posts))),
        h('section', { className: 'smw-panel' },
          h('header', { className: 'smw-panel-head' },
            h('h3', { className: 'smw-panel-title' }, T.tracking_inbox_title),
            h('span', { className: 'smw-spacer' }),
            h('span', { className: 'smw-panel-count' }, T.tracking_inbox_accounts.replace('{captured}', String(inboxCaptured)).replace('{total}', String(inboxes.length)))),
          inboxes.length
            ? h('div', { className: 'smw-inbox-grid' }, inboxes.map(renderInbox))
            : h('div', { className: 'smw-note-card' }, h(Icon, { name: 'refresh', size: 15 }), h('span', null, T.tracking_inbox_empty))),
        h('details', { className: 'smw-track-details' },
          h('summary', null, T.tracking_details_summary),
          h('p', { className: 'smw-mon-note' }, T.tracking_details)));
    }


    function splitTags(value) {
      const out = [];
      for (const part of String(value || '').split(/[\s,，、#]+/)) {
        const tag = part.trim();
        if (tag && !out.includes(tag)) out.push(tag);
        if (out.length >= 12) break;
      }
      return out;
    }

    function ItemForm(props) {
      const item = props.item;
      const [form, setForm] = useState(() => ({
        title: item ? item.title : '',
        titleXhs: item ? item.titleXhs || '' : '',
        body: item ? item.body : '',
        captionDouyin: item ? item.captionDouyin || '' : '',
        tags: item ? (item.tags || []).join(' ') : '',
        platforms: item ? (item.platforms || ['xhs', 'douyin']).slice() : ['xhs', 'douyin'],
        format: item ? item.format : 'note',
        dueDate: item ? item.dueDate || '' : '',
        scheduledAt: item ? localInputValue(item.scheduledAt) : '',
        notes: item ? item.notes || '' : '',
        materials: item ? (item.materials || []).map((material) => material.path) : [''],
      }));
      const [error, setError] = useState('');
      const [saving, setSaving] = useState(false);
      const [writing, setWriting] = useState(false);
      const [writeError, setWriteError] = useState('');
      const [writeHint, setWriteHint] = useState('');
      const [writingStyle, setWritingStyle] = useState('自动判断');
      const [imagePrompt, setImagePrompt] = useState('');
      const [imageBusy, setImageBusy] = useState(false);
      const [imageError, setImageError] = useState('');
      const [imageHint, setImageHint] = useState('');
      const [lastGeneratedPath, setLastGeneratedPath] = useState('');

      function setField(key, value) {
        setForm((prev) => ({ ...prev, [key]: value }));
      }

      function togglePlatform(platform) {
        setForm((prev) => {
          const has = prev.platforms.includes(platform);
          if (has && prev.platforms.length === 1) return prev;
          const platforms = has ? prev.platforms.filter((row) => row !== platform) : [...prev.platforms, platform];
          return { ...prev, platforms };
        });
      }

      function setMaterial(index, value) {
        setForm((prev) => ({ ...prev, materials: prev.materials.map((row, i) => (i === index ? value : row)) }));
      }

      function addMaterial() {
        setForm((prev) => ({ ...prev, materials: [...prev.materials, ''] }));
      }

      function removeMaterial(index) {
        setForm((prev) => ({ ...prev, materials: prev.materials.filter((_, i) => i !== index) }));
      }

      async function generateCopy() {
        if (writing) return;
        setWriteError('');
        setWriteHint('');
        if (!form.notes.trim() && !form.title.trim() && !form.body.trim() && !form.captionDouyin.trim()) {
          setWriteError(T.writer_need);
          return;
        }
        setWriting(true);
        try {
          const result = await apiWrite({
            title: form.title,
            titleXhs: form.titleXhs,
            body: form.body,
            captionDouyin: form.captionDouyin,
            tags: splitTags(form.tags),
            platforms: form.platforms,
            format: form.format,
            notes: form.notes,
            brief: form.notes,
            style: writingStyle,
          });
          setForm((prev) => ({
            ...prev,
            title: prev.title.trim() ? prev.title : (result.title || ''),
            titleXhs: result.titleXhs || result.title || prev.titleXhs,
            body: result.body || prev.body,
            captionDouyin: result.captionDouyin || result.caption || prev.captionDouyin,
            tags: (result.tags || []).join(' '),
          }));
          setWriteHint(T.writer_done);
        } catch (err) {
          setWriteError(String((err && err.message) || err));
        } finally {
          setWriting(false);
        }
      }

      async function generateImageNow() {
        if (imageBusy) return;
        setImageError('');
        setImageHint('');
        const prompt = imagePrompt.trim() || [form.title, form.notes].filter(Boolean).join('；');
        if (!prompt) { setImageError(T.image_need_prompt); return; }
        setImageBusy(true);
        try {
          const result = await apiGenerateImage({
            prompt: `${prompt}\n\n用途：小红书/抖音/脉脉内容配图。画面干净，不要出现文字、水印或 logo。`,
            title: form.title,
            notes: form.notes,
          });
          setForm((prev) => ({ ...prev, materials: [...prev.materials.filter(Boolean), result.path] }));
          setImageHint(`${T.image_done}（${result.path}）`);
          setLastGeneratedPath(result.path);
        } catch (err) {
          setImageError(String((err && err.message) || err));
        } finally {
          setImageBusy(false);
        }
      }

      async function submit(event) {
        event.preventDefault();
        if (saving) return;
        setError('');
        if (!form.title.trim()) { setError(T.form_title_required); return; }
        setSaving(true);
        const payload = {
          title: form.title.trim(),
          titleXhs: form.titleXhs.trim(),
          body: form.body,
          captionDouyin: form.captionDouyin,
          tags: splitTags(form.tags),
          platforms: form.platforms,
          format: form.format,
          dueDate: form.dueDate || '',
          scheduledAt: form.scheduledAt || '',
          notes: form.notes,
          materials: form.materials.map((path) => String(path || '').trim()).filter(Boolean),
        };
        const result = await props.onSave(payload, item ? item.id : null);
        if (!result || !result.ok) {
          setError((result && result.error) || '保存失败');
          setSaving(false);
        }
      }

      const showXhs = form.platforms.includes('xhs');
      const showDouyin = form.platforms.includes('douyin');
      const showShortTitle = showXhs || form.platforms.includes('maimai');

      return h('div', { className: 'smw-subpage smw-formpage' },
        h('div', { className: 'smw-detail-bar' },
          h('button', { type: 'button', className: 'smw-back', title: T.form_cancel, 'aria-label': T.form_cancel, onClick: props.onCancel }, h(Icon, { name: 'back', size: 16 })),
          h('span', { className: 'smw-crumb' }, item ? T.form_edit : T.form_new)),
        h('form', { onSubmit: submit, noValidate: true },
          error ? h('div', { className: 'smw-form-error' }, error) : null,
          h('div', { className: 'smw-card' },
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, T.form_title),
              h('input', { className: 'smw-input', value: form.title, onChange: (event) => setField('title', event.target.value), placeholder: T.form_title_ph, maxLength: 120 })),
            h('div', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, T.form_platforms),
              h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' } },
                PLATFORM_IDS.map((platform) => h('button', {
                  key: platform,
                  type: 'button',
                  className: `smw-chip is-soft ${form.platforms.includes(platform) ? 'is-on' : ''}`,
                  'aria-pressed': form.platforms.includes(platform),
                  onClick: () => togglePlatform(platform),
                }, h(PlatformPill, { platform }))),
                h('span', { className: 'smw-divider', style: { width: 1, height: 18, margin: '0 2px' } }),
                h('button', { type: 'button', className: `smw-chip is-soft ${form.format === 'note' ? 'is-on' : ''}`, onClick: () => setField('format', 'note') }, T.form_format_note),
                h('button', { type: 'button', className: `smw-chip is-soft ${form.format === 'video' ? 'is-on' : ''}`, onClick: () => setField('format', 'video') }, T.form_format_video))),
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, T.notes_label),
              h('textarea', { className: 'smw-textarea', rows: 3, value: form.notes, onChange: (event) => setField('notes', event.target.value), placeholder: T.notes_ph })),
            h('div', { className: 'smw-writer' },
              h('div', { style: { marginBottom: 10 } },
                h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginBottom: 6 } },
                  h('span', { className: 'smw-label' }, '写法路线'),
                  h('span', { className: 'smw-hint' }, (WRITING_ROUTES.find((route) => route.value === writingStyle) || WRITING_ROUTES[0]).hint)),
                h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } }, WRITING_ROUTES.map((route) => h('button', {
                  key: route.value,
                  type: 'button',
                  className: `smw-chip is-soft ${writingStyle === route.value ? 'is-on' : ''}`,
                  'aria-pressed': writingStyle === route.value,
                  title: route.hint,
                  onClick: () => setWritingStyle(route.value),
                }, route.value)))),
              h('div', { className: 'smw-writer-row' },
                h('div', { className: 'smw-writer-copy' },
                  h('div', { className: 'smw-writer-title' }, T.writer_title),
                  h('div', { className: 'smw-writer-note' }, T.writer_hint)),
                h('button', { type: 'button', className: 'smw-btn is-primary', disabled: writing || saving, onClick: generateCopy },
                  h(Icon, { name: writing ? 'refresh' : 'edit', size: 14, className: writing ? 'smw-spin' : '' }),
                  writing ? T.writer_running : T.writer_run)),
              writeError ? h('div', { className: 'smw-form-error', style: { margin: 0 } }, writeError) : null,
              writeHint ? h('div', { className: 'smw-hint' }, h(Icon, { name: 'check', size: 12 }), ' ', writeHint) : null),
            h('div', { className: 'smw-imggen' },
              h('div', { className: 'smw-writer-row' },
                h('div', { className: 'smw-writer-copy' },
                  h('div', { className: 'smw-writer-title' }, h(Icon, { name: 'image', size: 14 }), ' AI 生成配图'),
                  h('div', { className: 'smw-writer-note' }, props.imageSettings && props.imageSettings.ready ? `${T.image_hint_ready} 模型：${props.imageSettings.model}` : T.image_hint_notready)),
                props.imageSettings && props.imageSettings.ready
                  ? null
                  : h('button', { type: 'button', className: 'smw-btn is-primary', onClick: props.onOpenSettings }, h(Icon, { name: 'settings', size: 14 }), T.image_setup_button)),
              props.imageSettings && props.imageSettings.ready
                ? h(React.Fragment, null,
                  h('label', { className: 'smw-field', style: { margin: '0' } },
                    h('span', { className: 'smw-label' }, T.image_prompt_label),
                h('textarea', { className: 'smw-textarea', rows: 2, value: imagePrompt, onChange: (event) => setImagePrompt(event.target.value), placeholder: T.image_prompt_ph, maxLength: 1000 }),
                props.imageSettings && props.imageSettings.provider === 'volcengine' ? h('span', { className: 'smw-hint' }, T.image_prompt_hint_ark) : null),
                  h('div', { className: 'smw-writer-row' },
                    h('div', { className: 'smw-writer-copy' }),
                    h('button', { type: 'button', className: 'smw-btn is-primary', disabled: imageBusy || saving, onClick: generateImageNow },
                      h(Icon, { name: imageBusy ? 'refresh' : 'image', size: 14, className: imageBusy ? 'smw-spin' : '' }),
                      imageBusy ? T.image_generating : T.image_generate)),
                  imageError ? h('div', { className: 'smw-form-error', style: { margin: 0 } }, imageError) : null,
                  imageHint ? h('div', { className: 'smw-hint' }, h(Icon, { name: 'check', size: 12 }), ' ', imageHint) : null,
                  lastGeneratedPath ? h('div', { className: 'smw-gen-preview' },
                    h(MaterialThumb, { path: lastGeneratedPath, large: true, onOpen: props.onPreview }),
                    h('div', { className: 'smw-hint' }, T.image_generated_preview)) : null)
                : h('div', { className: 'smw-hint' }, 'DeepSeek 默认文本模型不能生图；要先填写一个能生图的模型。')),
            showShortTitle ? h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label', style: { display: 'flex', justifyContent: 'space-between', gap: 8 } },
                h('span', null, T.form_title_short, ' ', h('em', null, '留空沿用工作标题')),
                h('span', { className: `smw-hint ${charLength(form.titleXhs || form.title) > 20 ? 'is-danger' : ''}` }, `${charLength(form.titleXhs || form.title)}/20`)),
              h('input', { className: 'smw-input', value: form.titleXhs, onChange: (event) => setField('titleXhs', event.target.value), placeholder: T.form_title_xhs_ph, maxLength: 40 })) : null,
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label', style: { display: 'flex', justifyContent: 'space-between', gap: 8 } },
                h('span', null, T.form_body),
                h('span', { className: `smw-hint ${charLength(form.body) > 1000 ? 'is-danger' : ''}` }, `${charLength(form.body)}/1000`)),
              h('textarea', { className: 'smw-textarea', rows: 6, value: form.body, onChange: (event) => setField('body', event.target.value), placeholder: T.form_body_ph })),
            showDouyin ? h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label', style: { display: 'flex', justifyContent: 'space-between', gap: 8 } },
                h('span', null, T.form_caption),
                h('span', { className: `smw-hint ${charLength(form.captionDouyin || form.body) > 1000 ? 'is-danger' : ''}` }, `${charLength(form.captionDouyin || form.body)}/1000`)),
              h('textarea', { className: 'smw-textarea', rows: 3, value: form.captionDouyin, onChange: (event) => setField('captionDouyin', event.target.value), placeholder: T.form_caption_ph })) : null,
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, T.form_tags),
              h('input', { className: 'smw-input', value: form.tags, onChange: (event) => setField('tags', event.target.value), placeholder: T.form_tags_ph }))),
          h('div', { className: 'smw-form-section-title', style: { marginTop: 18 } }, '排期'),
          h('div', { className: 'smw-card' },
            h('div', { className: 'smw-row' },
              h('label', { className: 'smw-field' },
                h('span', { className: 'smw-label' }, T.form_due),
                h('input', { className: 'smw-input', type: 'date', value: form.dueDate, onChange: (event) => setField('dueDate', event.target.value) })),
              h('label', { className: 'smw-field' },
                h('span', { className: 'smw-label' }, T.form_schedule),
                h('input', { className: 'smw-input', type: 'datetime-local', value: form.scheduledAt, onChange: (event) => setField('scheduledAt', event.target.value) }))),
            h('div', { className: 'smw-hint' }, T.form_schedule_hint)),
          h('div', { className: 'smw-form-section-title', style: { marginTop: 18 } }, '素材'),
          h('div', { className: 'smw-card' },
            form.materials.map((path, index) => h('div', { key: index, className: 'smw-material-row' },
              isPreviewableImagePath(path) ? h(MaterialThumb, { path, onOpen: props.onPreview }) : null,
              h('input', { className: 'smw-input', value: path, onChange: (event) => setMaterial(index, event.target.value), placeholder: T.form_material_ph }),
              h('button', { type: 'button', className: 'smw-x-btn', title: '移除', 'aria-label': '移除素材', onClick: () => removeMaterial(index) }, h(Icon, { name: 'close', size: 13 })))),
            h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', onClick: addMaterial }, h(Icon, { name: 'plus', size: 12 }), T.form_material_add),
            h('div', { className: 'smw-hint', style: { marginTop: 6 } }, T.detail_materials_hint)),
          h('div', { className: 'smw-form-actions' },
            h('button', { type: 'button', className: 'smw-btn is-ghost', onClick: props.onCancel, disabled: saving }, T.form_cancel),
            h('button', { type: 'submit', className: 'smw-btn is-primary', disabled: saving || props.busy === 'save' }, saving || props.busy === 'save' ? '保存中…' : (item ? T.form_save : T.form_create)))));
    }

    function AccountForm(props) {
      const editing = props.account || null;
      const [form, setForm] = useState(() => ({
        platform: editing ? editing.platform : props.platform || 'xhs',
        name: editing ? editing.name : '',
        handle: editing ? editing.handle || '' : '',
        browserMode: editing ? editing.browserMode || (editing.firefoxContainer ? 'firefox-container' : editing.browserProfile ? 'profile' : 'unbound') : 'unbound',
        browserProfile: editing ? editing.browserProfile || '' : '',
        firefoxContainer: editing ? editing.firefoxContainer || '' : '',
        status: editing ? editing.status : 'pending',
        defaultVisibility: editing ? editing.defaultVisibility : platformVisibility(props.platform || 'xhs')[0],
        profileUrl: editing ? editing.profileUrl || '' : '',
        note: editing ? editing.note || '' : '',
      }));
      const [error, setError] = useState('');
      const [saving, setSaving] = useState(false);
      const visibilityOptions = platformVisibility(form.platform);

      function setField(key, value) {
        setForm((prev) => ({ ...prev, [key]: value }));
      }

      function changePlatform(platform) {
        setForm((prev) => {
          const options = platformVisibility(platform);
          return {
            ...prev,
            platform,
            defaultVisibility: options.includes(prev.defaultVisibility) ? prev.defaultVisibility : options[0],
          };
        });
      }

      async function submit(event) {
        event.preventDefault();
        if (saving) return;
        setError('');
        if (!form.name.trim()) { setError('账号名称不能为空。'); return; }
        if (form.browserMode === 'profile' && !form.browserProfile.trim()) { setError('请填写 Chrome / Edge 个人资料或窗口名称。'); return; }
        if (form.browserMode === 'firefox-container' && !form.firefoxContainer.trim()) { setError('请填写 Firefox 多账号容器名称。'); return; }
        setSaving(true);
        const payload = {
          platform: form.platform,
          name: form.name.trim(),
          handle: form.handle.trim(),
          browserMode: form.browserMode,
          browserProfile: form.browserProfile.trim(),
          firefoxContainer: form.firefoxContainer.trim(),
          status: form.status,
          defaultVisibility: form.defaultVisibility,
          profileUrl: form.profileUrl.trim(),
          note: form.note.trim(),
        };
        const result = await props.onSave(payload, editing ? editing.id : null);
        if (!result || !result.ok) {
          setError((result && result.error) || '保存失败');
          setSaving(false);
        }
      }

      return h('div', { className: 'smw-subpage smw-formpage', style: { maxWidth: 720, margin: '0 auto' } },
        h('div', { className: 'smw-detail-bar' },
          h('button', { type: 'button', className: 'smw-back', title: T.form_cancel, 'aria-label': T.form_cancel, onClick: props.onCancel }, h(Icon, { name: 'back', size: 16 })),
          h('span', { className: 'smw-crumb' }, editing ? T.accounts_edit : T.accounts_add)),
        h('form', { onSubmit: submit, noValidate: true },
          error ? h('div', { className: 'smw-form-error' }, error) : null,
          h('div', { className: 'smw-card' },
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, '平台'),
              h('select', { className: 'smw-select', value: form.platform, disabled: Boolean(editing), onChange: (event) => changePlatform(event.target.value) },
                PLATFORM_IDS.map((platform) => h('option', { key: platform, value: platform }, PLATFORM[platform].name)))),
            editing ? h('div', { className: 'smw-hint', style: { marginTop: -4, marginBottom: 10 } }, '平台创建后不可修改；如需换平台请新建账号。') : null,
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, '账号名称'),
              h('input', { className: 'smw-input', value: form.name, onChange: (event) => setField('name', event.target.value), placeholder: '例如：小红书·品牌号', maxLength: 60 })),
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, '昵称 / 主页显示名'),
              h('input', { className: 'smw-input', value: form.handle, onChange: (event) => setField('handle', event.target.value), placeholder: '@品牌官方账号', maxLength: 80 })),
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, '浏览环境'),
              h('select', { className: 'smw-select', value: form.browserMode, onChange: (event) => setField('browserMode', event.target.value) },
                [['unbound', '未绑定（沿用当前窗口）'], ['profile', 'Chrome / Edge 个人资料'], ['firefox-container', 'Firefox 多账号容器']].map(([value, label]) => h('option', { key: value, value }, label)))),
            form.browserMode === 'profile' ? h(React.Fragment, null,
              h('label', { className: 'smw-field' },
                h('span', { className: 'smw-label' }, '浏览器资料 / 窗口（Chrome / Edge）'),
                h('input', { className: 'smw-input', value: form.browserProfile, onChange: (event) => setField('browserProfile', event.target.value), placeholder: '例如：Chrome 抖音A / Edge 抖音B', maxLength: 80 })),
              h('div', { className: 'smw-hint', style: { marginTop: -4, marginBottom: 10 } }, '同一个个人资料里的标签页共享登录态；每个账号用一个独立的 Chrome/Edge 个人资料（或窗口）。这里只填资料/窗口名称，不要填密码或 Cookie。')) : null,
            form.browserMode === 'firefox-container' ? h(React.Fragment, null,
              h('label', { className: 'smw-field' },
                h('span', { className: 'smw-label' }, 'Firefox 容器名称'),
                h('input', { className: 'smw-input', value: form.firefoxContainer, onChange: (event) => setField('firefoxContainer', event.target.value), placeholder: '例如：抖音A（与 Multi-Account Containers 里的名称完全一致）', maxLength: 80 })),
              h('div', { className: 'smw-hint', style: { marginTop: -4, marginBottom: 10 } }, '先在 Firefox 安装并启用 Multi-Account Containers，每个账号建一个独立容器并登录对应账号；不要用无痕窗口。这里只填容器名称，不要填密码或 Cookie。')) : null,
            form.browserMode === 'unbound' ? h('div', { className: 'smw-hint', style: { marginTop: -4, marginBottom: 10 } }, '不绑定窗口或容器；发帖前仍会核对当前窗口的账号昵称。同一平台有多个账号时建议绑定，避免发错。') : null,
            h('div', { className: 'smw-row' },
              h('label', { className: 'smw-field' },
                h('span', { className: 'smw-label' }, '登录状态'),
                h('select', { className: 'smw-select', value: form.status, onChange: (event) => setField('status', event.target.value) },
                  ['pending', 'ready', 'expired'].map((value) => h('option', { key: value, value }, ACCOUNT_STATUS[value].label)))),
              h('label', { className: 'smw-field' },
                h('span', { className: 'smw-label' }, '默认可见范围'),
                h('select', { className: 'smw-select', value: form.defaultVisibility, onChange: (event) => setField('defaultVisibility', event.target.value) },
                  visibilityOptions.map((value) => h('option', { key: value, value }, VIS[value]))))),
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, '创作者中心 / 主页链接'),
              h('input', { className: 'smw-input', value: form.profileUrl, onChange: (event) => setField('profileUrl', event.target.value), placeholder: PLATFORM[form.platform].creatorUrl })),
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, T.note),
              h('textarea', { className: 'smw-textarea', rows: 3, value: form.note, onChange: (event) => setField('note', event.target.value), placeholder: '例如：这个账号的用途、登录注意事项', maxLength: 400 }))),
          h('div', { className: 'smw-form-actions' },
            h('button', { type: 'button', className: 'smw-btn is-ghost', onClick: props.onCancel, disabled: saving }, T.form_cancel),
            h('button', { type: 'submit', className: 'smw-btn is-primary', disabled: saving || props.busy === 'account' }, saving || props.busy === 'account' ? '保存中…' : T.form_save))));
    }

    function ArticleImportDialog(props) {
      const [url, setUrl] = useState('');
      const [platforms, setPlatforms] = useState(['xhs', 'douyin']);
      const [brief, setBrief] = useState('');
      const [style, setStyle] = useState('自动判断');
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const [result, setResult] = useState(null);
      const canGenerateImages = Boolean(props.imageSettings && props.imageSettings.ready);

      function togglePlatform(platform) {
        setPlatforms((prev) => {
          if (prev.includes(platform)) {
            return prev.length === 1 ? prev : prev.filter((row) => row !== platform);
          }
          return PLATFORM_IDS.filter((id) => prev.includes(id) || id === platform);
        });
      }

      function close() {
        if (busy) return;
        props.onClose();
      }

      async function submit() {
        if (busy) return;
        setError('');
        const link = url.trim();
        if (!/^https?:\/\//i.test(link)) {
          setError('请粘贴一个以 http:// 或 https:// 开头的公开文章链接。');
          return;
        }
        setBusy(true);
        try {
          const data = await apiGenerateArticle({ url: link, platforms, brief: brief.trim(), style });
          props.onGenerated(data);
          setResult(data.result);
        } catch (err) {
          setError(String((err && err.message) || err));
        } finally {
          setBusy(false);
        }
      }

      const header = h('div', { className: 'smw-sheet-head' },
        h('div', { className: 'smw-sheet-title' }, h(Icon, { name: 'link', size: 18 }), '从文章链接生成'),
        h('button', { type: 'button', className: 'smw-icon-btn', title: T.form_cancel, 'aria-label': T.form_cancel, onClick: close, disabled: busy }, h(Icon, { name: 'close', size: 16 })));

      let content;
      if (result) {
        content = h(React.Fragment, null,
          h('div', { className: 'smw-article-result-head' },
            h(Icon, { name: 'check', size: 16 }),
            h('div', null,
              h('strong', null, `已生成 ${result.drafts.length} 条草稿`),
              h('span', { className: 'smw-hint' }, `${result.article.title}${result.article.siteName ? ` · ${result.article.siteName}` : ''} · 原文 ${result.article.charCount} 字`))),
          h('div', { className: 'smw-article-drafts' }, result.drafts.map((draft) => h('div', { key: draft.itemId || draft.platform, className: 'smw-article-draft' },
            h(PlatformPill, { platform: draft.platform }),
            h('div', { className: 'smw-article-draft-main' },
              h('strong', null, draft.title),
              h('span', { className: 'smw-hint' }, draft.hasImage ? '已生成 1 张配图' : draft.warning ? `配图失败：${draft.warning}` : '未生成配图（配置生图模型后可补图）')),
            draft.itemId ? h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', onClick: () => props.onOpenItem(draft.itemId) }, '打开编辑') : null))),
          result.warnings && result.warnings.length
            ? h('div', { className: 'smw-note-card is-warn', style: { marginTop: 12, alignItems: 'flex-start' } },
              h(Icon, { name: 'warn', size: 15 }), h('div', null, result.warnings.map((warning, index) => h('div', { key: index }, warning))))
            : null,
          h('div', { className: 'smw-sheet-actions' },
            h('button', { type: 'button', className: 'smw-btn is-ghost', onClick: () => { setResult(null); setError(''); setUrl(''); setBrief(''); setStyle('自动判断'); } }, '继续从新链接生成'),
            h('button', { type: 'button', className: 'smw-btn is-primary', onClick: close }, '完成')));
      } else {
        content = h(React.Fragment, null,
          h('div', { className: 'smw-sheet-note' }, '粘贴一篇公开文章链接，AI 会先拆出核心观点、依据和例子，再按所选平台各自重写文案，并为每个平台生成 1 张配图。结果会保存为草稿，不会自动发布。'),
          h('label', { className: 'smw-field' },
            h('span', { className: 'smw-label' }, '文章链接'),
            h('input', { className: 'smw-input', type: 'url', value: url, autoFocus: true, disabled: busy, placeholder: 'https://... 公开文章链接', onChange: (event) => setUrl(event.target.value) })),
          h('div', { className: 'smw-field' },
            h('span', { className: 'smw-label' }, '生成平台'),
            h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } }, PLATFORM_IDS.map((platform) => h('button', {
              key: platform,
              type: 'button',
              className: `smw-chip is-soft ${platforms.includes(platform) ? 'is-on' : ''}`,
              'aria-pressed': platforms.includes(platform),
              disabled: busy,
              onClick: () => togglePlatform(platform),
            }, PLATFORM[platform].name)))),
          h('label', { className: 'smw-field' },
            h('span', { className: 'smw-label' }, '写法偏好'),
            h('select', { className: 'smw-select', value: style, disabled: busy, onChange: (event) => setStyle(event.target.value) },
              WRITING_ROUTES.map((route) => h('option', { key: route.value, value: route.value }, route.value === '自动判断' ? '自动判断（每个平台选最合适的）' : `${route.value} · ${route.hint}`)))),
          h('label', { className: 'smw-field' },
            h('span', { className: 'smw-label' }, '补充要求（选填）'),
            h('textarea', { className: 'smw-textarea', rows: 2, value: brief, disabled: busy, placeholder: '例如：重点讲第 2 个观点，面向刚入门的新手', maxLength: 600, onChange: (event) => setBrief(event.target.value) })),
          canGenerateImages
            ? h('div', { className: 'smw-note-card', style: { marginBottom: 10 } }, h(Icon, { name: 'image', size: 15 }), h('span', null, `将生成 ${platforms.length} 条草稿和 ${platforms.length} 张配图，会消耗生图模型额度；预计需要 30 秒到 2 分钟。`))
            : h('div', { className: 'smw-note-card is-warn', style: { marginBottom: 10, alignItems: 'flex-start' } },
              h(Icon, { name: 'warn', size: 15 }),
              h('div', null,
                h('div', null, '还没有配置生图模型：本次会生成文案和配图提示词，但不会生成图片。'),
                props.onOpenImageSettings ? h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', style: { marginTop: 4 }, disabled: busy, onClick: props.onOpenImageSettings }, '去填写生图模型') : null)),
          h('div', { className: 'smw-hint' }, '只读取公开网页，不绕过登录或验证码；如果站点抓取失败，可换一个公开链接，或复制正文到内容备注里用「AI 写文案」。'),
          busy ? h('div', { className: 'smw-article-progress', role: 'status', 'aria-live': 'polite' }, '正在读取文章、拆平台文案并生成配图……请不要重复点击。') : null,
          error ? h('div', { className: 'smw-form-error', style: { marginTop: 12 } }, error) : null,
          h('div', { className: 'smw-sheet-actions' },
            h('button', { type: 'button', className: 'smw-btn is-ghost', onClick: close, disabled: busy }, T.form_cancel),
            h('button', { type: 'button', className: 'smw-btn is-primary', onClick: submit, disabled: busy || !url.trim() }, busy ? '正在拆解…' : '开始拆解并生成')));
      }

      return h('div', { className: 'smw-backdrop', role: 'presentation', onMouseDown: (event) => { if (event.target === event.currentTarget) close(); } },
        h('div', { className: 'smw-sheet smw-article-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': '从文章链接生成' },
          header, content));
    }

    function PublishDialog(props) {
      const state = props.state;
      const item = props.item;
      const platform = props.platform;
      const accounts = allAccountsFor(state, platform);
      const target = item.targets && item.targets[platform];
      const [accountId, setAccountId] = useState(() => {
        if (target && target.accountId && accounts.some((account) => account.id === target.accountId)) return target.accountId;
        return accounts[0] ? accounts[0].id : '';
      });
      const selected = accounts.find((account) => account.id === accountId) || null;
      const allowedVisibility = platformVisibility(platform);
      const [visibility, setVisibility] = useState(() => {
        const preferred = target ? target.visibility : 'private';
        return allowedVisibility.includes(preferred) ? preferred : allowedVisibility[0];
      });
      const [submitting, setSubmitting] = useState(false);
      const [error, setError] = useState('');
      const checkTitle = platform === 'douyin' ? (item.title || '') : (item.titleXhs || item.title || '');
      const checkBody = platform === 'douyin' ? (item.captionDouyin || item.body || '') : (item.body || '');
      const checkTitleLen = charLength(checkTitle);
      const checkBodyLen = charLength(checkBody);
      const precheck = [];
      if (platform !== 'douyin') {
        const titleLabel = platform === 'maimai' ? '脉脉标题' : '小红书标题';
        if (!checkTitle.trim()) precheck.push(`缺少${titleLabel}`);
        else if (checkTitleLen > 20) precheck.push(`${titleLabel} ${checkTitleLen}/20 字，超过 20 字`);
      }
      const bodyLabel = platform === 'douyin' ? '抖音文案' : `${PLATFORM[platform].name}${platform === 'maimai' ? '动态正文' : '正文'}`;
      if (!checkBody.trim()) precheck.push(`${bodyLabel}为空`);
      else if (checkBodyLen > 1000) precheck.push(`${bodyLabel} ${checkBodyLen}/1000 字，超过 1000 字`);
      if (!item.materials.length && platform !== 'maimai') {
        precheck.push('还没有素材，至少需要一张图片或一个视频');
      } else if (item.materials.length) {
        for (const material of item.materials) {
          if (/^https?:\/\//i.test(material.path)) continue;
          if (!/^[A-Za-z]:[\\/]/.test(material.path) && !String(material.path).startsWith('/')) {
            precheck.push(`素材不是绝对路径：${material.path}`);
          }
        }
      }

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key === 'Escape') props.onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
      }, []);

      useEffect(() => {
        if (selected && selected.defaultVisibility && !target?.visibility) {
          if (allowedVisibility.includes(selected.defaultVisibility)) setVisibility(selected.defaultVisibility);
        }
      }, [accountId]);

      async function submit() {
        if (submitting) return;
        setError('');
        if (precheck.length) { setError(precheck.join('；')); return; }
        if (!selected) { setError(T.publish_need_account); return; }
        if (selected.status !== 'ready') { setError(T.publish_need_ready); return; }
        setSubmitting(true);
        const result = await props.onSubmit({ itemId: item.id, platform, accountId: selected.id, visibility });
        if (!result || !result.ok) {
          setError((result && result.error) || '生成发布单失败');
          setSubmitting(false);
        }
      }

      return h('div', { className: 'smw-backdrop', role: 'presentation', onMouseDown: (event) => { if (event.target === event.currentTarget) props.onClose(); } },
        h('div', { className: 'smw-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${T.publish_dialog} · ${PLATFORM[platform].name}` },
          h('div', { className: 'smw-sheet-head' },
            h('div', { className: 'smw-sheet-title' }, `${T.publish_dialog} · ${PLATFORM[platform].name}`),
            h('button', { type: 'button', className: 'smw-icon-btn', title: T.form_cancel, 'aria-label': T.form_cancel, onClick: props.onClose }, h(Icon, { name: 'close', size: 16 }))),
          h('div', { className: 'smw-sheet-note' }, T.publish_dialog_note),
          h('div', { className: 'smw-target-title', style: { marginBottom: 6 } }, item.title),
          h('div', { className: 'smw-item-meta', style: { marginTop: 0, marginBottom: 11 } },
            (item.platforms || []).map((row) => h(PlatformPill, { key: row, platform: row })),
            h('span', { className: 'smw-meta' }, `${item.materials.length} 个素材`)),
          h('div', { className: 'smw-pub-precheck', 'data-ok': precheck.length ? 'false' : 'true' },
            h('div', { className: 'smw-pub-precheck-head' },
              h(Icon, { name: precheck.length ? 'warn' : 'check', size: 14 }),
              h('span', { className: 'smw-pub-precheck-title' }, T.publish_precheck_title),
              h('span', { className: 'smw-spacer' }),
              h('span', { className: 'smw-hint' }, T.publish_precheck_counts
                .replace('{titleLen}', String(checkTitleLen))
                .replace('{bodyLen}', String(checkBodyLen))
                .replace('{materials}', String(item.materials.length)))),
            precheck.length
              ? h('div', null,
                h('div', { className: 'smw-hint' }, T.publish_precheck_fix),
                h('ul', { className: 'smw-pub-issues' }, precheck.map((issue, index) => h('li', { key: index }, issue))))
              : h('div', { className: 'smw-hint' }, T.publish_precheck_ok)),
          error ? h('div', { className: 'smw-form-error' }, error) : null,
          h('div', { className: 'smw-field' },
            h('label', { className: 'smw-label', htmlFor: 'smw-publish-account' }, T.publish_account),
            accounts.length
              ? h('select', { id: 'smw-publish-account', className: 'smw-select', value: accountId, autoFocus: true, onChange: (event) => setAccountId(event.target.value) },
                accounts.map((account) => h('option', { key: account.id, value: account.id }, `${account.name} · ${ACCOUNT_STATUS[account.status].label}`)))
              : h('div', { className: 'smw-hint is-danger' }, T.publish_need_account)),
          selected ? h('div', { className: 'smw-kv', style: { marginBottom: 10 } },
            h('span', { className: 'smw-kv-key' }, '账号状态'),
            h('span', { className: 'smw-kv-val' }, h(Badge, { tone: ACCOUNT_STATUS[selected.status].tone, dot: true }, ACCOUNT_STATUS[selected.status].label)),
            h('span', { className: 'smw-kv-key' }, '发布页'),
            h('span', { className: 'smw-kv-val' }, h('a', { href: PLATFORM[platform].creatorUrl, target: '_blank', rel: 'noreferrer' }, PLATFORM[platform].creatorUrl))) : null,
          selected && selected.status !== 'ready'
            ? h('div', { className: 'smw-note-card', style: { borderColor: 'color-mix(in srgb,var(--smw-warn) 34%,var(--smw-line))' } },
              h(Icon, { name: 'warn', size: 15 }),
              h('span', null, T.publish_need_ready))
            : null,
          selected && selected.status !== 'ready'
            ? h('div', { style: { display: 'flex', justifyContent: 'flex-end', marginBottom: 8 } },
              h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', onClick: props.onGoAccounts }, T.go_accounts))
            : null,
          h('div', { className: 'smw-field' },
            h('span', { className: 'smw-label' }, T.publish_visibility),
            h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } },
              allowedVisibility.map((value) => h('button', {
                key: value,
                type: 'button',
                className: `smw-chip is-soft ${visibility === value ? 'is-on' : ''}`,
                'aria-pressed': visibility === value,
                onClick: () => setVisibility(value),
              }, VIS[value])))),
          h('div', { className: 'smw-hint' }, platform === 'xhs'
            ? '小红书标题最多 20 字、正文最多 1000 字。生成发布单前会再次校验。'
            : platform === 'maimai'
              ? '脉脉动态标题最多 20 字、正文最多 1000 字，可以只发文字；脉脉社区动态没有「仅自己可见」选项，只能公开发布。生成发布单前会再次校验。'
              : '抖音文案最多 1000 字；默认用「仅自己可见」可以先做一次安全演练。'),
          h('div', { className: 'smw-sheet-actions' },
            h('button', { type: 'button', className: 'smw-btn is-ghost', onClick: props.onClose, disabled: submitting }, T.form_cancel),
            h('button', {
              type: 'button',
              className: 'smw-btn is-primary',
              disabled: submitting || !selected || selected.status !== 'ready' || precheck.length > 0,
              onClick: submit,
            }, submitting ? '正在生成…' : T.publish_confirm))));
    }

    function ImageSettingsDialog(props) {
      const current = props.settings || {};
      const arkDefaultBaseUrl = 'https://ark.cn-beijing.volces.com/api/v3';
      const channels = [
        {
          id: 'volcengine', provider: 'volcengine', label: T.image_provider_volcengine,
          baseUrl: arkDefaultBaseUrl, model: 'doubao-seedream-5-5-261028',
          models: ['doubao-seedream-5-5-261028', 'doubao-seedream-4-0-250828'], size: '1024x1536',
          docUrl: 'https://docs.volcengine.com/docs/ark/image-generation-api?lang=zh',
          keyUrl: 'https://docs.volcengine.com/docs/ark/api-key?lang=zh', supportsWatermark: true,
        },
        {
          id: 'aliyun', provider: 'aliyun', label: T.image_provider_aliyun,
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-image-3.0',
          models: ['qwen-image-3.0-pro', 'qwen-image-3.0', 'qwen-image-2.1-pro', 'qwen-image-2.1-turbo'], size: '1024x1536',
          docUrl: 'https://help.aliyun.com/zh/model-studio/qwen-image-api',
          keyUrl: 'https://help.aliyun.com/zh/model-studio/get-api-key', supportsWatermark: true,
        },
        {
          id: 'zhipu', provider: 'zhipu', label: T.image_provider_zhipu,
          baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-image',
          models: ['glm-image', 'cogview-4-250304', 'cogview-4', 'cogview-3-flash'], size: '1024x1536',
          docUrl: 'https://docs.bigmodel.cn/cn/guide/models/image-generation/glm-image',
          keyUrl: 'https://bigmodel.cn/usercenter/proj-mgmt/apikeys', supportsWatermark: false,
        },
        {
          id: 'siliconflow', provider: 'siliconflow', label: T.image_provider_siliconflow,
          baseUrl: 'https://api.siliconflow.cn/v1', model: 'Kwai-Kolors/Kolors',
          models: ['Kwai-Kolors/Kolors', 'Qwen/Qwen-Image'], size: '1024x1024',
          docUrl: 'https://docs.siliconflow.cn/docs/api/images-generations-post',
          keyUrl: 'https://cloud.siliconflow.cn/account/ak', supportsWatermark: true,
        },
        {
          id: 'openai', provider: 'openai', label: T.image_provider_openai,
          baseUrl: 'https://api.openai.com/v1', model: 'gpt-image-1-mini',
          models: ['gpt-image-1-mini', 'gpt-image-1'], size: '1024x1536',
          docUrl: 'https://developers.openai.com/api/reference/resources/images/methods/generate',
          keyUrl: 'https://platform.openai.com/api-keys', supportsWatermark: false,
        },
        {
          id: 'custom', provider: 'openai', label: T.image_provider_custom,
          baseUrl: '', model: '', models: [], size: '1024x1536',
          docUrl: '', keyUrl: '', supportsWatermark: false,
        },
      ];
      const providerIds = ['volcengine', 'aliyun', 'zhipu', 'siliconflow', 'openai'];
      function detectChannel(providerValue, baseUrlValue) {
        const base = normalizeImageBaseUrl(baseUrlValue);
        if (providerValue === 'volcengine') return 'volcengine';
        if (providerValue === 'aliyun') return 'aliyun';
        if (providerValue === 'zhipu') return 'zhipu';
        if (providerValue === 'siliconflow') return 'siliconflow';
        if (providerValue === 'openai') return base === 'https://api.openai.com/v1' ? 'openai' : 'custom';
        return 'custom';
      }
      const initialProvider = providerIds.includes(current.provider) ? current.provider : 'volcengine';
      const initialChannel = channels.find((channel) => channel.id === detectChannel(initialProvider, current.baseUrl || '')) || channels[0];
      const [provider, setProvider] = useState(initialChannel.provider);
      const [baseUrl, setBaseUrl] = useState(current.baseUrl || initialChannel.baseUrl);
      const [model, setModel] = useState(current.model || '');
      const [apiKey, setApiKey] = useState('');
      const [size, setSize] = useState(current.size || initialChannel.size);
      const [watermark, setWatermark] = useState(current.watermark === true);
      const [error, setError] = useState('');
      const [saving, setSaving] = useState(false);
      const [testing, setTesting] = useState(false);
      const [testResult, setTestResult] = useState(null);
      const [testError, setTestError] = useState('');

      function resetTest() {
        setTestError('');
        setTestResult(null);
      }

      function sizeOptionsFor(providerValue) {
        if (providerValue === 'volcengine') {
          return [
            ['1024x1536', '竖图 2:3 · 1024×1536（小红书封面）'],
            ['1024x1024', '方图 1:1 · 1024×1024'],
            ['1536x1024', '横图 3:2 · 1536×1024'],
            ['2K', '2K 分辨率档位（由提示词决定比例）'],
            ['1K', '1K 分辨率档位'],
            ['1.5K', '1.5K 分辨率档位（Seedream 4.0 不支持）'],
            ['4K', '4K 分辨率档位（仅 Seedream 4.0）'],
          ];
        }
        if (providerValue === 'aliyun') {
          return [
            ['1024x1536', '竖图 2:3 · 1024×1536（推荐封面）'],
            ['1024x1024', '方图 1:1 · 1024×1024'],
            ['1536x1024', '横图 3:2 · 1536×1024'],
            ['auto', '自动（由模型按提示词推荐比例）'],
          ];
        }
        if (providerValue === 'zhipu') {
          return [
            ['1024x1536', '竖图 2:3 · 1024×1536'],
            ['1024x1024', '方图 1:1 · 1024×1024'],
            ['1536x1024', '横图 3:2 · 1536×1024'],
            ['1280x1280', '1280×1280（GLM-Image 默认推荐）'],
          ];
        }
        if (providerValue === 'siliconflow') {
          return [
            ['1024x1024', '1024×1024（Kolors 推荐）'],
            ['960x1280', '960×1280（Kolors 竖图）'],
            ['768x1024', '768×1024（Kolors 竖图）'],
            ['1328x1328', '1328×1328（Qwen-Image）'],
            ['1664x928', '1664×928（Qwen-Image 16:9）'],
            ['928x1664', '928×1664（Qwen-Image 9:16）'],
            ['1584x1056', '1584×1056（Qwen-Image 3:2）'],
            ['1056x1584', '1056×1584（Qwen-Image 2:3）'],
          ];
        }
        return [['1024x1536', '竖图 · 1024×1536（推荐：小红书封面）'], ['1024x1024', '方图 · 1024×1024'], ['1536x1024', '横图 · 1536×1024']];
      }

      function applyChannel(channelId) {
        const preset = channels.find((channel) => channel.id === channelId);
        if (!preset) return;
        if (detectChannel(provider, baseUrl) === preset.id) return;
        setProvider(preset.provider);
        setBaseUrl(preset.baseUrl);
        setModel(preset.model);
        setSize(preset.size);
        setWatermark(false);
        setApiKey('');
        setError('');
        resetTest();
      }

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key === 'Escape') props.onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
      }, []);

      const activeChannel = channels.find((channel) => channel.id === detectChannel(provider, baseUrl)) || channels[5];
      const basePlaceholder = activeChannel.baseUrl || T.image_base_url_ph;
      const baseHint = provider === 'volcengine'
        ? T.image_base_url_hint_ark
        : provider === 'aliyun' ? T.image_base_url_hint_aliyun : T.image_base_url_hint;
      const modelHint = provider === 'volcengine'
        ? T.image_model_hint_ark
        : provider === 'aliyun'
          ? T.image_model_hint_aliyun
          : provider === 'zhipu'
            ? T.image_model_hint_zhipu
            : provider === 'siliconflow' ? T.image_model_hint_siliconflow : T.image_model_hint_generic;
      const sizeHint = provider === 'volcengine'
        ? T.image_size_hint_ark
        : provider === 'aliyun'
          ? T.image_size_hint_aliyun
          : provider === 'zhipu'
            ? T.image_size_hint_zhipu
            : provider === 'siliconflow' ? T.image_size_hint_siliconflow : '';
      const apiKeyHint = provider === 'volcengine'
        ? T.image_api_key_hint_ark
        : provider === 'aliyun' ? T.image_api_key_hint_aliyun : T.image_api_key_hint;

      async function submit(event) {
        event.preventDefault();
        if (saving || testing) return;
        setError('');
        if (!baseUrl.trim()) { setError(`请填写生图接口地址，例如 ${basePlaceholder}。`); return; }
        if (!model.trim()) { setError('请填写生图模型名，以你的服务商文档为准。'); return; }
        if (!apiKey.trim() && !current.hasKey) { setError('请填写生图服务的 API Key。'); return; }
        setSaving(true);
        const result = await props.onSave({
          provider,
          baseUrl: baseUrl.trim(),
          model: model.trim(),
          apiKey: apiKey.trim(),
          size,
          watermark: activeChannel.supportsWatermark ? watermark : false,
        });
        setSaving(false);
        if (!result || !result.ok) {
          setError((result && result.error) || '保存失败');
          return;
        }
        props.onClose();
      }

      async function testConnection() {
        if (testing || saving) return;
        setTestError('');
        setTestResult(null);
        if (!baseUrl.trim()) { setTestError(`请填写生图接口地址，例如 ${basePlaceholder}。`); return; }
        if (!model.trim()) { setTestError('请填写生图模型名，以你的服务商文档为准。'); return; }
        if (!apiKey.trim() && !current.hasKey) { setTestError('请填写生图服务的 API Key。'); return; }
        setTesting(true);
        try {
          const result = await apiTestImage({
            provider,
            baseUrl: baseUrl.trim(),
            model: model.trim(),
            apiKey: apiKey.trim(),
            size,
            watermark: activeChannel.supportsWatermark ? watermark : false,
          });
          setTestResult(result);
        } catch (err) {
          setTestError(String((err && err.message) || err));
        } finally {
          setTesting(false);
        }
      }

      const normalizedBase = normalizeImageBaseUrl(baseUrl);
      const normalizedSavedBase = normalizeImageBaseUrl(current.baseUrl || '');
      const baseChangedFromSaved = Boolean(current.hasKey && normalizedSavedBase && normalizedBase !== normalizedSavedBase);
      const arkBaseLooksDifferent = provider === 'volcengine' && Boolean(normalizedBase) && normalizedBase !== arkDefaultBaseUrl;
      const modelLooksLikeSeries = provider === 'volcengine' && model.trim().toLowerCase() === 'seedream';
      const savedKeyPlaceholder = baseChangedFromSaved && !apiKey.trim()
        ? T.image_api_key_needs_new
        : current.hasKey
          ? T.image_api_key_saved.replace('{hint}', current.keyHint || '')
          : T.image_api_key_new;
      const sizeOptions = sizeOptionsFor(provider);
      if (!sizeOptions.some(([value]) => value === size)) sizeOptions.unshift([size, `自定义：${size}`]);
      const testSuccessText = testResult
        ? T.image_test_ok
          .replace('{model}', String(testResult.model || model || ''))
          .replace('{kind}', String(testResult.kind || 'image').replace(/^image\//i, '').toUpperCase())
          .replace('{bytes}', String(testResult.bytes || 0))
          .replace('{ms}', String(testResult.elapsedMs || 0))
        : '';

      return h('div', { className: 'smw-backdrop', role: 'presentation', onMouseDown: (event) => { if (event.target === event.currentTarget) props.onClose(); } },
        h('div', { className: 'smw-sheet smw-image-settings-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': T.image_settings },
          h('div', { className: 'smw-sheet-head' },
            h('div', { className: 'smw-sheet-title' }, T.image_settings),
            h('button', { type: 'button', className: 'smw-icon-btn', title: T.form_cancel, 'aria-label': T.form_cancel, onClick: props.onClose }, h(Icon, { name: 'close', size: 16 }))),
          h('p', { className: 'smw-sheet-note' }, T.image_settings_intro),
          error ? h('div', { className: 'smw-form-error' }, error) : null,
          testError ? h('div', { className: 'smw-form-error' }, testError) : null,
          testResult ? h('div', { className: 'smw-note-card', style: { marginBottom: 12 } },
            h('div', { className: 'smw-check-label' }, T.image_test),
            h('div', { className: 'smw-hint' }, testSuccessText)) : null,
          h('form', { onSubmit: submit, noValidate: true },
            h('div', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, T.image_provider),
              h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } },
                channels.map((channel) => h('button', {
                  key: channel.id,
                  type: 'button',
                  className: `smw-chip is-soft ${activeChannel.id === channel.id ? 'is-on' : ''}`,
                  'aria-pressed': activeChannel.id === channel.id,
                  onClick: () => applyChannel(channel.id),
                }, channel.label))),
              h('span', { className: 'smw-hint' }, T.image_provider_hint)),
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, T.image_base_url),
              h('input', { className: 'smw-input', value: baseUrl, onChange: (event) => { setBaseUrl(event.target.value); resetTest(); }, placeholder: basePlaceholder, spellCheck: false, autoComplete: 'off' }),
              h('span', { className: 'smw-hint' }, baseHint)),
            arkBaseLooksDifferent
              ? h('div', { className: 'smw-hint', style: { marginTop: -4, marginBottom: 12, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, color: 'var(--smw-warn)' } },
                h('span', { style: { flex: '1 1 260px' } }, T.image_base_warning_ark),
                h('button', { type: 'button', className: 'smw-btn is-ghost is-sm', onClick: () => { setBaseUrl(arkDefaultBaseUrl); resetTest(); } }, T.image_fill_ark_base))
              : null,
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, T.image_model),
              h('input', {
                className: 'smw-input',
                value: model,
                onChange: (event) => { setModel(event.target.value); resetTest(); },
                placeholder: provider === 'volcengine' ? T.image_model_ph_ark : T.image_model_ph,
                list: activeChannel.models.length ? 'smw-image-model-options' : undefined,
                spellCheck: false,
                autoComplete: 'off',
              }),
              h('span', { className: 'smw-hint' }, modelHint)),
            activeChannel.models.length
              ? h('datalist', { id: 'smw-image-model-options' },
                activeChannel.models.map((value) => h('option', { key: value, value })))
              : null,
            modelLooksLikeSeries
              ? h('div', { className: 'smw-hint', style: { marginTop: -4, marginBottom: 12, color: 'var(--smw-warn)' } }, T.image_model_series_warning)
              : null,
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, T.image_api_key),
              h('input', {
                className: 'smw-input',
                type: 'password',
                value: apiKey,
                onChange: (event) => { setApiKey(event.target.value); resetTest(); },
                placeholder: savedKeyPlaceholder,
                autoComplete: 'off',
                spellCheck: false,
              }),
              h('span', { className: 'smw-hint' }, apiKeyHint)),
            h('label', { className: 'smw-field' },
              h('span', { className: 'smw-label' }, T.image_size),
              h('select', { className: 'smw-select', value: size, onChange: (event) => { setSize(event.target.value); resetTest(); } },
                sizeOptions.map(([value, label]) => h('option', { key: value, value }, label))),
              sizeHint ? h('span', { className: 'smw-hint' }, sizeHint) : null),
            activeChannel.supportsWatermark
              ? h('div', { className: 'smw-field' },
                h('label', { className: 'smw-toggle' },
                  h('input', { type: 'checkbox', checked: watermark, onChange: (event) => { setWatermark(event.target.checked); resetTest(); } }),
                  T.image_watermark),
                h('span', { className: 'smw-hint' }, T.image_watermark_hint))
              : null,
            activeChannel.docUrl || activeChannel.keyUrl
              ? h('div', { className: 'smw-hint', style: { marginTop: 4 } },
                T.image_docs_label,
                activeChannel.docUrl
                  ? h('a', { href: activeChannel.docUrl, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--smw-accent)', textDecoration: 'underline' } }, T.image_docs_image)
                  : null,
                activeChannel.docUrl && activeChannel.keyUrl ? ' · ' : '',
                activeChannel.keyUrl
                  ? h('a', { href: activeChannel.keyUrl, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--smw-accent)', textDecoration: 'underline' } }, T.image_docs_key)
                  : null)
              : null,
            h('div', { className: 'smw-hint', style: { marginTop: 4 } }, T.image_model_note),
            h('div', { className: 'smw-hint', style: { marginTop: 6 } }, T.image_test_hint),
            h('div', { className: 'smw-sheet-actions' },
              h('button', { type: 'button', className: 'smw-btn is-ghost', onClick: props.onClose, disabled: saving || testing }, T.form_cancel),
              h('button', { type: 'button', className: 'smw-btn is-ghost', onClick: testConnection, disabled: saving || testing }, testing ? T.image_testing : T.image_test),
              h('button', { type: 'submit', className: 'smw-btn is-primary', disabled: saving || testing }, saving ? '保存中…' : T.form_save)))));
    }


    const SELECT_DRAFT = (snapshot) => (snapshot && typeof snapshot.draft === 'string' ? snapshot.draft : '');

    function App(props) {
      const [state, setState] = useState(null);
      const [stats, setStats] = useState(null);
      const [loading, setLoading] = useState(true);
      const [loadError, setLoadError] = useState('');
      const [toast, setToast] = useState(null);
      const [busy, setBusy] = useState('');
      const [tab, setTab] = useState('board');
      const [statusFilter, setStatusFilter] = useState('all');
      const [platformFilter, setPlatformFilter] = useState('all');
      const [selectedId, setSelectedId] = useState(null);
      const [editingNew, setEditingNew] = useState(false);
      const [editingItemId, setEditingItemId] = useState(null);
      const [accountEditing, setAccountEditing] = useState(null);
      const [publishDialog, setPublishDialog] = useState(null);
      const [imageSettings, setImageSettings] = useState(null);
      const [imageSettingsOpen, setImageSettingsOpen] = useState(false);
      const [articleImportOpen, setArticleImportOpen] = useState(false);
      const [materialPreview, setMaterialPreview] = useState(null);
      const toastTimer = useRef(null);
      const toastId = useRef(0);
      const inputDraft = typeof props.useInput === 'function' ? props.useInput(SELECT_DRAFT) : '';

      function showToast(message, tone = 'ok') {
        const id = ++toastId.current;
        setToast({ id, message, tone });
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => {
          setToast((current) => (current && current.id === id ? null : current));
        }, tone === 'error' ? 4600 : 3300);
      }

      useEffect(() => () => clearTimeout(toastTimer.current), []);

      useEffect(() => {
        let alive = true;
        async function load() {
          try {
            const [data, image] = await Promise.all([apiState(), apiImageSettings().catch(() => null)]);
            if (!alive) return;
            setState(data.state);
            setStats(data.stats);
            if (image) setImageSettings(image);
            setLoadError('');
          } catch (err) {
            if (!alive) return;
            setLoadError(String((err && err.message) || err));
          } finally {
            if (alive) setLoading(false);
          }
        }
        load();
        const timer = setInterval(() => {
          if (typeof document === 'undefined' || document.visibilityState === 'visible') load();
        }, 5000);
        const onFocus = () => load();
        if (typeof window !== 'undefined') window.addEventListener('focus', onFocus);
        return () => {
          alive = false;
          clearInterval(timer);
          if (typeof window !== 'undefined') window.removeEventListener('focus', onFocus);
        };
      }, []);

      function applyPayload(data) {
        setState(data.state);
        if (data.stats) setStats(data.stats);
        setLoadError('');
      }

      async function refresh() {
        setBusy('refresh');
        try {
          const [data, image] = await Promise.all([apiState(), apiImageSettings().catch(() => null)]);
          applyPayload(data);
          if (image) setImageSettings(image);
        } catch (err) {
          showToast(String((err && err.message) || err), 'error');
        } finally {
          setBusy('');
        }
      }

      async function saveImageSettings(payload) {
        try {
          const image = await apiSaveImageSettings(payload);
          setImageSettings(image);
          showToast(T.image_saved);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        }
      }

      function resetSubpage() {
        setSelectedId(null);
        setEditingNew(false);
        setEditingItemId(null);
        setAccountEditing(null);
      }

      function openNew() {
        resetSubpage();
        setTab('content');
        setEditingNew(true);
      }

      function openItem(id) {
        setEditingNew(false);
        setEditingItemId(null);
        setAccountEditing(null);
        setSelectedId(id);
      }

      function openAccountForm(mode, value) {
        resetSubpage();
        setAccountEditing(mode === 'edit' ? { mode, account: value } : { mode, platform: value || 'xhs' });
      }

      function openPublishDialog(itemId, platform) {
        setPublishDialog({ itemId, platform });
      }

      async function sendPromptToChat(prompt) {
        try {
          if (typeof props.dispatchToConversation === 'function') {
            const sent = await props.dispatchToConversation(prompt);
            if (sent) return { sent: true };
          }
        } catch (err) { /* fall back to the legacy input actions/clipboard */ }
        const original = String(inputDraft || '');
        const existing = original.trim();
        const merged = existing ? `${original.replace(/\s+$/, '')}\n\n${prompt}` : prompt;
        try {
          if (!props.inputActions || typeof props.inputActions.setDraft !== 'function' || typeof props.inputActions.submit !== 'function') {
            throw new Error('no-chat');
          }
          props.inputActions.setDraft(merged);
          props.inputActions.submit();
          return { sent: true };
        } catch (err) {
          try { if (props.inputActions && typeof props.inputActions.setDraft === 'function') props.inputActions.setDraft(original); } catch (err2) { /* no chat */ }
          const copied = await copyText(prompt);
          return { sent: false, copied };
        }
      }

      async function saveItem(payload, itemId) {
        setBusy('save');
        try {
          const data = await apiAction(itemId ? 'update_item' : 'create_item', itemId ? { ...payload, id: itemId } : payload);
          applyPayload(data);
          setEditingNew(false);
          setEditingItemId(null);
          setSelectedId(data.result.itemId);
          setTab('content');
          showToast(itemId ? '已保存修改' : '已创建草稿，补充文案和素材后可标记待发布');
          return { ok: true };
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        } finally {
          setBusy('');
        }
      }

      async function saveAccount(payload, accountId) {
        setBusy('account');
        try {
          const data = await apiAction(accountId ? 'account_update' : 'account_add', accountId ? { ...payload, id: accountId } : payload);
          applyPayload(data);
          setAccountEditing(null);
          showToast(accountId ? '账号已更新' : '账号已添加');
          return { ok: true };
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        } finally {
          setBusy('');
        }
      }

      async function setAccountStatus(account, status) {
        setBusy('account');
        try {
          const data = await apiAction('account_update', { id: account.id, status });
          applyPayload(data);
          showToast(`账号「${account.name}」已标记为「${ACCOUNT_STATUS[status].label}」`);
        } catch (err) {
          showToast(String((err && err.message) || err), 'error');
        } finally {
          setBusy('');
        }
      }

      async function clearSamples() {
        if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(T.sample_confirm)) return;
        setBusy('clear');
        try {
          const data = await apiAction('clear_samples', { confirm: true });
          applyPayload(data);
          setSelectedId(null);
          showToast(`已清除 ${data.result.removed} 条示例内容`);
        } catch (err) {
          showToast(String((err && err.message) || err), 'error');
        } finally {
          setBusy('');
        }
      }

      async function transitionItem(itemId, event) {
        setBusy('transition');
        try {
          const data = await apiAction('transition', { id: itemId, event });
          applyPayload(data);
          const labels = { mark_ready: '已标记为待发布', reopen: '已退回草稿', archive: '已归档', restore: '已恢复' };
          showToast(labels[event] || '状态已更新');
          return { ok: true };
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        } finally {
          setBusy('');
        }
      }

      async function submitPublish(payload) {
        setBusy('publish');
        try {
          const data = await apiAction('begin_publish', payload);
          applyPayload(data);
          const dispatched = await sendPromptToChat(data.result.prompt);
          setPublishDialog(null);
          showToast(dispatched.sent ? T.publish_sent : dispatched.copied ? T.publish_copied : T.publish_nochat, dispatched.sent ? 'ok' : 'warn');
          return { ok: true };
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        } finally {
          setBusy('');
        }
      }

      async function resendPrompt(itemId, platform) {
        setBusy('resend');
        try {
          const data = await apiAction('publish_prompt', { itemId, platform });
          applyPayload(data);
          const dispatched = await sendPromptToChat(data.result.prompt);
          showToast(dispatched.sent ? T.publish_sent : dispatched.copied ? T.publish_copied : T.publish_nochat, dispatched.sent ? 'ok' : 'warn');
        } catch (err) {
          showToast(String((err && err.message) || err), 'error');
        } finally {
          setBusy('');
        }
      }

      async function refreshMonitorData() {
        setBusy('monitor');
        try {
          const data = await apiAction('monitor_prompt', {});
          applyPayload(data);
          const dispatched = await sendPromptToChat(data.result.prompt);
          showToast(dispatched.sent ? T.monitor_sent : dispatched.copied ? T.publish_copied : T.monitor_nochat, dispatched.sent ? 'ok' : 'warn');
        } catch (err) {
          showToast(String((err && err.message) || err), 'error');
        } finally {
          setBusy('');
        }
      }

      async function refreshTrackingData() {
        setBusy('tracking');
        try {
          const data = await apiAction('tracking_prompt', {});
          applyPayload(data);
          const dispatched = await sendPromptToChat(data.result.prompt);
          showToast(dispatched.sent ? T.tracking_sent : dispatched.copied ? T.publish_copied : T.tracking_nochat, dispatched.sent ? 'ok' : 'warn');
        } catch (err) {
          showToast(String((err && err.message) || err), 'error');
        } finally {
          setBusy('');
        }
      }

      async function releasePublish(itemId, platform) {
        if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(T.publish_release_confirm)) {
          return { ok: false, cancelled: true };
        }
        setBusy('release');
        try {
          const data = await apiAction('cancel_publish', {
            itemId,
            platform,
            reason: '用户从内容详情手动解除卡住的发布单（尚未在平台核实是否已有作品，请先确认没有重复作品再重试）。',
          });
          applyPayload(data);
          showToast(T.publish_released, 'warn');
          return { ok: true };
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        } finally {
          setBusy('');
        }
      }

      async function restoreRevision(itemId, revisionId) {
        if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(T.restore_revision_confirm)) {
          return { ok: false, cancelled: true };
        }
        setBusy('revision');
        try {
          const data = await apiAction('restore_revision', { id: itemId, revisionId });
          applyPayload(data);
          showToast(T.revision_restored);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        } finally {
          setBusy('');
        }
      }

      async function checkLogin() {
        setBusy('login-check');
        try {
          const data = await apiAction('login_check_prompt', {});
          applyPayload(data);
          const dispatched = await sendPromptToChat(data.result.prompt);
          showToast(
            dispatched.sent
              ? T.login_check_sent
              : dispatched.copied
                ? '登录检查任务已复制到剪贴板，请粘贴到当前对话执行。'
                : T.login_check_nochat,
            dispatched.sent ? 'ok' : 'warn');
        } catch (err) {
          showToast(String((err && err.message) || err), 'error');
        } finally {
          setBusy('');
        }
      }

      async function firefoxSetup() {
        setBusy('firefox-setup');
        try {
          const data = await apiAction('firefox_setup_prompt', {});
          applyPayload(data);
          const dispatched = await sendPromptToChat(data.result.prompt);
          showToast(
            dispatched.sent
              ? T.firefox_setup_sent
              : dispatched.copied
                ? 'Firefox 容器准备任务已复制到剪贴板，请粘贴到当前对话执行。'
                : T.firefox_setup_nochat,
            dispatched.sent ? 'ok' : 'warn');
        } catch (err) {
          showToast(String((err && err.message) || err), 'error');
        } finally {
          setBusy('');
        }
      }

      async function runSkill(itemId, skill) {
        setBusy('skill');
        try {
          const data = await apiAction('skill_prompt', { id: itemId, skill });
          applyPayload(data);
          const dispatched = await sendPromptToChat(data.result.prompt);
          showToast(
            dispatched.sent
              ? T.skill_sent
              : dispatched.copied
                ? '创作技能任务已复制到剪贴板，请粘贴到当前对话执行。'
                : T.skill_nochat,
            dispatched.sent ? 'ok' : 'warn');
        } catch (err) {
          showToast(String((err && err.message) || err), 'error');
        } finally {
          setBusy('');
        }
      }

      function handleTab(next) {
        resetSubpage();
        setTab(next);
      }

      function pickFromStat(nextTab, nextStatus) {
        setTab(nextTab);
        setPlatformFilter('all');
        if (nextStatus !== null) setStatusFilter(nextStatus);
        resetSubpage();
      }

      function goAccounts() {
        setPublishDialog(null);
        resetSubpage();
        setTab('accounts');
      }

      const ambient = h('div', { className: 'smw-ambient', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));

      if (loading && !state) {
        return h('div', { className: 'smw-root smw-booting' },
          h('style', null, CSS),
          ambient,
          h('div', { className: 'smw-loading' },
            h(Icon, { name: 'refresh', size: 20, className: 'smw-spin' }),
            h('div', null, T.loading)));
      }

      if (!state) {
        return h('div', { className: 'smw-root' },
          h('style', null, CSS),
          ambient,
          h('div', { className: 'smw-shell' },
            h(Topbar, { tab, state: null, busy, onTab: handleTab, onRefresh: refresh, onNew: openNew, onSettings: () => setImageSettingsOpen(true) }),
            h('div', { className: 'smw-content' }, h('div', { className: 'smw-page' },
              h(PageHead, { title: T.title, sub: T.subtitle }),
              h('div', { className: 'smw-empty-panel' }, h(Empty, {
                icon: 'warn',
                title: T.load_failed,
                desc: loadError,
                action: h('button', { type: 'button', className: 'smw-btn is-primary is-sm', onClick: refresh }, T.retry),
              }))))));
      }

      const selected = selectedId ? (state.items || []).find((item) => item.id === selectedId) || null : null;
      const editingItem = editingItemId ? (state.items || []).find((item) => item.id === editingItemId) || null : null;
      const dialogItem = publishDialog ? (state.items || []).find((item) => item.id === publishDialog.itemId) || null : null;
      const accountBeingEdited = accountEditing && accountEditing.mode === 'edit'
        ? (state.accounts || []).find((row) => row.id === accountEditing.account.id) || accountEditing.account
        : null;

      let subpage = null;
      if (editingNew) {
        subpage = h(ItemForm, {
          state,
          item: null,
          busy,
          imageSettings,
          onOpenSettings: () => setImageSettingsOpen(true),
          onPreview: (path) => setMaterialPreview(path),
          onCancel: () => setEditingNew(false),
          onSave: saveItem,
        });
      } else if (editingItemId && editingItem) {
        subpage = h(ItemForm, {
          state,
          item: editingItem,
          busy,
          imageSettings,
          onOpenSettings: () => setImageSettingsOpen(true),
          onPreview: (path) => setMaterialPreview(path),
          onCancel: () => setEditingItemId(null),
          onSave: saveItem,
        });
      } else if (selectedId) {
        subpage = selected
          ? h(ItemDetail, {
            state,
            item: selected,
            busy,
            onBack: () => setSelectedId(null),
            onEdit: () => { setEditingItemId(selected.id); },
            onTransition: (event) => transitionItem(selected.id, event),
            onPublish: (platform) => openPublishDialog(selected.id, platform),
            onResend: (platform) => resendPrompt(selected.id, platform),
            onRelease: (platform) => releasePublish(selected.id, platform),
            onRestoreRevision: (revisionId) => restoreRevision(selected.id, revisionId),
            onSkill: (skill) => runSkill(selected.id, skill),
            onPreview: (path) => setMaterialPreview(path),
            onToast: (message) => showToast(message),
          })
          : h('div', { className: 'smw-card' }, h(Empty, {
            icon: 'content',
            title: '这条内容不存在',
            desc: '可能刚被清除了示例数据，或者已经发生了变化。',
            action: h('button', { type: 'button', className: 'smw-btn is-primary is-sm', onClick: () => setSelectedId(null) }, T.detail_back),
          }));
      } else if (accountEditing) {
        subpage = h(AccountForm, {
          state,
          account: accountBeingEdited,
          platform: accountEditing.platform,
          busy,
          onCancel: () => setAccountEditing(null),
          onSave: saveAccount,
        });
      }

      let view = null;
      if (!subpage) {
        if (tab === 'board') {
          view = h(React.Fragment, null,
            h(BoardView, {
              state,
              busy,
              onClearSamples: clearSamples,
              onOpenItem: openItem,
            }),
            h('section', { className: 'smw-dashboard-monitor' },
              h('div', { className: 'smw-dashboard-monitor-head' },
                h('h2', { className: 'smw-dashboard-monitor-title' }, T.dashboard_monitor_title),
                h('span', { className: 'smw-hint' }, T.dashboard_monitor_hint)),
              h(MonitorView, {
                state,
                stats,
                busy,
                onRefreshMonitor: refreshMonitorData,
                onOpenItem: openItem,
              })),
            h('section', { className: 'smw-dashboard-monitor' },
              h('div', { className: 'smw-dashboard-monitor-head' },
                h('h2', { className: 'smw-dashboard-monitor-title' }, T.tracking_title),
                h('span', { className: 'smw-hint' }, T.dashboard_tracking_hint)),
              h(TrackingView, {
                state,
                stats,
                busy,
                onRefreshTracking: refreshTrackingData,
                onOpenItem: openItem,
              })));
        } else if (tab === 'content') {
          view = h(ContentView, {
            state,
            statusFilter,
            platformFilter,
            busy,
            onNew: openNew,
            onFromArticle: () => setArticleImportOpen(true),
            onOpenItem: openItem,
            onFilter: (patch) => {
              if (patch.status !== undefined) setStatusFilter(patch.status);
              if (patch.platform !== undefined) setPlatformFilter(patch.platform);
            },
          });
        } else if (tab === 'publish') {
          view = h(PublishView, {
            state,
            busy,
            platformFilter,
            onPlatform: setPlatformFilter,
            onOpenItem: openItem,
            onBeginPublish: openPublishDialog,
            onResend: resendPrompt,
          });
        } else if (tab === 'accounts') {
          view = h(AccountsView, {
            state,
            busy,
            onNewAccount: (platform) => openAccountForm('new', platform),
            onEditAccount: (account) => openAccountForm('edit', account),
            onSetAccountStatus: setAccountStatus,
            onCheckLogin: checkLogin,
            onFirefoxSetup: firefoxSetup,
          });
        }
      }

      const activeItems = (state.items || []).filter((item) => item.status !== 'archived');
      const counts = { draft: 0, ready: 0, publishing: 0, published: 0 };
      for (const item of state.items || []) {
        if (Object.prototype.hasOwnProperty.call(counts, item.status)) counts[item.status] += 1;
      }
      let waiting = 0;
      let attention = 0;
      let idleTargets = 0;
      let doneTargets = 0;
      for (const item of state.items || []) {
        if (item.status === 'archived') continue;
        for (const target of targetsOf(item)) {
          if (target.publishStatus === 'queued' || target.publishStatus === 'publishing') waiting += 1;
          else if (target.publishStatus === 'failed' || target.publishStatus === 'blocked') attention += 1;
          else if (target.publishStatus === 'published') doneTargets += 1;
          else if (target.publishStatus === 'idle' && item.status === 'ready') idleTargets += 1;
        }
      }
      const readyAccounts = (state.accounts || []).filter((account) => account.status === 'ready').length;
      const monitor = (stats && stats.monitor) || null;
      const monitorReviewing = monitor
        ? PLATFORM_IDS.reduce((sum, platform) => sum + ((((monitor.platforms || {})[platform] || {}).reviewing) || 0), 0)
        : 0;
      const monitorUrgent = monitor
        ? (monitor.alerts || []).filter((alert) => alert.tone === 'danger' || alert.tone === 'warn').length
        : 0;
      const pageHeads = {
        board: {
          title: T.tab_board,
          sub: `共 ${activeItems.length} 条内容 · ${counts.draft} 条草稿 · ${counts.ready} 条待发布 · ${counts.published} 篇已发布${monitor ? ` · ${monitor.publishedTargets || 0} 个已发布目标 · ${monitorReviewing} 个审核中${monitorUrgent ? ` · ${monitorUrgent} 项需关注` : ''} · ${monitor.latestCapture ? `最近同步 ${relativeTime(monitor.latestCapture)}` : '还没有平台同步'}` : ''}`,
        },
        content: { title: T.tab_content, sub: `共 ${activeItems.length} 条内容 · ${counts.draft} 条草稿 · ${counts.ready} 条待发布 · ${counts.publishing} 条发布中 · ${counts.published} 篇已发布` },
        publish: { title: T.tab_publish, sub: `${waiting} 个目标执行中 · ${attention} 个需处理 · ${idleTargets} 个待生成发布单 · ${doneTargets} 个已发布` },
        accounts: { title: T.tab_accounts, sub: `${state.accounts.length} 个账号 · ${readyAccounts} 个已登录可用 · ${state.accounts.length - readyAccounts} 个待确认` },
      };
      const pageHead = pageHeads[tab] || pageHeads.board;
      const showFlow = !subpage && tab === 'board';
      return h('div', { className: 'smw-root' },
        h('style', null, CSS),
        ambient,
        h('div', { className: 'smw-shell' },
          h(Topbar, { tab, state, busy, onTab: handleTab, onRefresh: refresh, onNew: openNew, onSettings: () => setImageSettingsOpen(true) }),
          loadError ? h('div', { className: 'smw-sync' }, `${T.offline}${loadError}`) : null,
          h('div', { className: 'smw-content' },
            h('div', { className: 'smw-page' },
              subpage || h(React.Fragment, null,
                h(PageHead, { title: pageHead.title, sub: pageHead.sub }),
                imageSettings && !imageSettings.ready
                  ? h('div', { className: 'smw-image-banner' },
                    h(Icon, { name: 'image', size: 16 }),
                    h('div', { className: 'smw-image-banner-copy' },
                      h('strong', null, T.image_setup_title),
                      h('span', null, T.image_setup_banner)),
                    h('button', { type: 'button', className: 'smw-btn is-primary is-sm', onClick: () => setImageSettingsOpen(true) }, h(Icon, { name: 'settings', size: 13 }), T.image_setup_button))
                  : null,
                showFlow ? h(FlowRibbon, { stats, onPick: pickFromStat }) : null,
                view)))),
        dialogItem && publishDialog
          ? h(PublishDialog, {
            key: `${dialogItem.id}:${publishDialog.platform}`,
            state,
            item: dialogItem,
            platform: publishDialog.platform,
            onSubmit: submitPublish,
            onClose: () => setPublishDialog(null),
            onGoAccounts: goAccounts,
          })
          : null,
        articleImportOpen
          ? h(ArticleImportDialog, {
            imageSettings,
            onClose: () => setArticleImportOpen(false),
            onGenerated: (data) => {
              applyPayload(data);
              const result = data.result || {};
              const drafts = result.drafts || [];
              const images = drafts.filter((draft) => draft.hasImage).length;
              const warnings = (result.warnings || []).length;
              showToast(`已从文章生成 ${drafts.length} 条草稿${images ? ` · ${images} 张配图` : ''}${warnings ? ` · ${warnings} 条提醒` : ''}`, warnings ? 'warn' : 'ok');
            },
            onOpenItem: (itemId) => {
              setArticleImportOpen(false);
              openItem(itemId);
            },
            onOpenImageSettings: () => {
              setArticleImportOpen(false);
              setImageSettingsOpen(true);
            },
          })
          : null,
        imageSettingsOpen
          ? h(ImageSettingsDialog, {
            settings: imageSettings,
            onSave: saveImageSettings,
            onClose: () => setImageSettingsOpen(false),
          })
          : null,
        materialPreview ? h(MaterialPreviewModal, { path: materialPreview, onClose: () => setMaterialPreview(null) }) : null,
        toast ? h('div', { className: 'smw-toast', 'data-tone': toast.tone, role: 'status', 'aria-live': 'polite' }, toast.message) : null);
    }

    /* ------------------------------------------------------------- mounting */

    async function dispatchToConversation(ctx, text) {
      try {
        const uiSession = typeof ctx.get === 'function' ? ctx.get('uiSession') : null;
        const source = uiSession && uiSession.adapter && uiSession.adapter.current;
        const binding = source && typeof source.getSnapshot === 'function' ? source.getSnapshot() : null;
        if (!binding || !binding.key) return false;
        const sessions = typeof ctx.get === 'function' ? ctx.get('sessions') : null;
        const scoped = (sessions && typeof sessions.scope === 'function' ? sessions.scope(binding.key) : null) || binding.ctx;
        let conversation = null;
        for (const candidate of [scoped, binding.ctx]) {
          if (!candidate || typeof candidate.get !== 'function') continue;
          const service = candidate.get('conversation');
          if (service && typeof service.send === 'function') { conversation = service; break; }
        }
        if (!conversation || typeof conversation.send !== 'function') return false;
        await conversation.send(String(text));
        return true;
      } catch (err) {
        try { console.warn('[selfmedia-workbench] direct conversation send unavailable', err); } catch (err2) { /* no console */ }
        return false;
      }
    }

    function attempt(label, fn) {
      try {
        fn();
      } catch (err) {
        try { console.warn(`[selfmedia-workbench] ${label} failed`, err); } catch (err2) { /* no console */ }
      }
    }

    function apply(ctx) {
      // Full page in the main column, opened from the left sidebar panel list.
      const HostedApp = (slotProps) => h(App, {
        ...slotProps,
        dispatchToConversation: (text) => dispatchToConversation(ctx, text),
      });
      attempt('main-panel', () => ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
      }, HostedApp)));
      // Left navigation entry beside the other workspace panels.
      attempt('sidebar-entry', () => ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 5,
        label: () => T.sidebar_label,
      }, GuideIcon))));
    }

    return {
      inject: ['slots'],
      apply,
    };
  },
});

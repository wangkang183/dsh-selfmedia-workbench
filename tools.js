/**
 * DSH tools for the personal self-media workbench.
 *
 * Every write goes through actions.js; this module only shapes arguments and
 * turns the resulting state into concise text the model can act on.
 */
import {
  ACCOUNT_STATUS_LABEL,
  ITEM_STATUSES,
  ITEM_STATUS_LABEL,
  PLATFORMS,
  PLATFORM_IDS,
  TARGET_STATUS_LABEL,
  VISIBILITY_LABEL,
  activeTargets,
  findAccount,
  findItem,
  loadState,
  resolvePlatformId,
  stats,
} from './store.js';
import { runAction } from './actions.js';

function textOutput() {
  return {
    schema: { type: 'string' },
    render(_args, value) { return [{ type: 'text', text: String(value) }]; },
  };
}

function parameters(properties, required) {
  return {
    type: 'object',
    properties,
    ...(required && required.length ? { required } : {}),
    additionalProperties: false,
  };
}

function actorProp() {
  return { type: 'string', description: '操作人（默认「我」），仅用于发布记录。' };
}

function soft(v, limit = 120) {
  return String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim().slice(0, limit);
}

function platformName(id) {
  return PLATFORMS[id] ? PLATFORMS[id].name : id;
}

function targetText(state, target) {
  const account = target.accountId ? findAccount(state, target.accountId) : null;
  const bits = [
    platformName(target.platform),
    TARGET_STATUS_LABEL[target.publishStatus] || target.publishStatus,
  ];
  if (target.visibility) bits.push(VISIBILITY_LABEL[target.visibility] || target.visibility);
  if (account) bits.push(`${account.name}（${ACCOUNT_STATUS_LABEL[account.status]}）`);
  if (target.runId) bits.push(`run=${target.runId}`);
  if (target.postUrl) bits.push(`链接=${target.postUrl}`);
  if (target.postId) bits.push(`作品=${target.postId}`);
  if (target.error) bits.push(`原因=${soft(target.error, 160)}`);
  return bits.join(' | ');
}

function itemLine(state, item, verbose = false) {
  const bits = [
    `[${ITEM_STATUS_LABEL[item.status] || item.status}] ${soft(item.title, 100)}`,
    `id=${item.id}`,
    `平台=${item.platforms.map(platformName).join('、')}`,
  ];
  if (item.dueDate) bits.push(`截止=${item.dueDate}`);
  if (item.scheduledAt) bits.push(`排期=${new Date(item.scheduledAt).toLocaleString('zh-CN', { hour12: false })}`);
  const targets = activeTargets(item);
  if (targets.length) bits.push(`目标=${targets.map((target) => `${platformName(target.platform)}:${TARGET_STATUS_LABEL[target.publishStatus]}`).join(' ')}`);
  if (verbose) {
    bits.push(`形式=${item.format === 'video' ? '视频' : '图文'}`);
    bits.push(`素材=${item.materials.length}`);
    if (item.sample) bits.push('示例');
  }
  return `- ${bits.join(' | ')}`;
}

function itemDetail(state, item) {
  const targets = {};
  for (const platform of item.platforms) {
    const target = item.targets[platform];
    if (!target) continue;
    targets[platform] = {
      state: TARGET_STATUS_LABEL[target.publishStatus] || target.publishStatus,
      accountId: target.accountId,
      accountName: target.accountId ? (findAccount(state, target.accountId)?.name || null) : null,
      visibility: VISIBILITY_LABEL[target.visibility] || target.visibility,
      runId: target.runId,
      postUrl: target.postUrl || null,
      postId: target.postId || null,
      lastError: target.error || null,
      lastAttemptAt: target.lastAttemptAt,
      publishedAt: target.publishedAt,
      lastRunNote: (target.runs || [])[0]?.note || null,
    };
  }
  return JSON.stringify({
    id: item.id,
    title: item.title,
    titleXhs: item.titleXhs || null,
    body: item.body,
    captionDouyin: item.captionDouyin || null,
    tags: item.tags,
    platforms: item.platforms,
    format: item.format,
    status: item.status,
    statusLabel: ITEM_STATUS_LABEL[item.status],
    dueDate: item.dueDate,
    scheduledAt: item.scheduledAt,
    notes: item.notes || null,
    materials: item.materials.map((material) => ({ name: material.name, path: material.path, kind: material.kind })),
    targets,
    publishedAt: item.publishedAt,
    sample: item.sample === true,
  }, null, 2);
}

function findItemFuzzy(state, args) {
  const id = soft(args.id || args.itemId, 80);
  if (id) {
    const item = findItem(state, id);
    if (!item) throw new Error(`没有找到 id=${id} 的内容；请先调用 smw_list 获取 id。`);
    return item;
  }
  const query = soft(args.query, 200).toLowerCase();
  if (!query) throw new Error('请提供内容 id 或 query。');
  const matches = state.items.filter((item) => item.title.toLowerCase().includes(query));
  if (!matches.length) throw new Error(`没有找到标题包含「${query}」的内容。`);
  if (matches.length > 1) {
    throw new Error(`「${query}」匹配到 ${matches.length} 条，请用 id 指定：\n${matches.slice(0, 8).map((item) => `- ${soft(item.title, 60)} | id=${item.id}`).join('\n')}`);
  }
  return matches[0];
}

function listResource(args) {
  const state = loadState();
  const resource = String(args.resource || 'items');
  const limit = Math.max(1, Math.min(100, Number.isSafeInteger(args.limit) ? args.limit : 30));
  const platformFilter = args.platform ? resolvePlatformId(args.platform) : null;

  if (resource === 'stats') {
    const s = stats(state);
    return [
      `工作台统计（rev ${state.rev}）`,
      `内容 ${s.activeItems} 条（不含归档）：草稿 ${s.counts.draft} / 待发布 ${s.counts.ready} / 发布中 ${s.counts.publishing} / 已发布 ${s.counts.published} / 归档 ${s.counts.archived}`,
      `本周到期 ${s.dueThisWeek} / 已逾期 ${s.overdue} / 近 30 天发布 ${s.publishedLast30}`,
      `平台已发布目标：${PLATFORM_IDS.map((id) => `${PLATFORMS[id].name} ${s.platformPublished[id] || 0}`).join('，')}`,
      s.queue.length ? `需要关注的发布目标：\n${s.queue.map(({ item, target }) => `- ${targetText(state, target)} | ${soft(item.title, 60)} | id=${item.id}`).join('\n')}` : '当前没有进行中或失败的发布目标。',
    ].join('\n');
  }

  if (resource === 'accounts') {
    return `账号（${state.accounts.length}）\n${state.accounts.map((account) => `- [${platformName(account.platform)}] ${account.name} | id=${account.id} | 昵称=${account.handle || '未填'} | 状态=${ACCOUNT_STATUS_LABEL[account.status]} | 默认可见=${VISIBILITY_LABEL[account.defaultVisibility]} | 浏览环境=${account.browserMode === 'firefox-container' ? `Firefox 容器「${account.firefoxContainer || '未填'}」` : account.browserMode === 'profile' ? `Chrome/Edge 资料「${account.browserProfile || '未填'}」` : '未绑定'}`).join('\n') || '- 暂无账号'}`;
  }

  if (resource === 'monitor') {
    const m = stats(state).monitor || {};
    const lines = [
      `发布数据监控（生成于 ${m.generatedAt || ''}）`,
      `已发布目标 ${m.publishedTargets || 0} | 进行中 ${m.working || 0} | 需处理 ${m.attention || 0} | 有数据 ${((m.publishedTargets || 0) - (m.missingMetrics || 0))} | 24h 内新鲜数据 ${m.freshMetrics || 0} | 最近页面同步 ${m.latestCapture || '从未'}`,
    ];
    if (m.alerts && m.alerts.length) {
      lines.push('', '需要关注：');
      for (const alert of m.alerts.slice(0, 20)) {
        lines.push(`- [${alert.tone}] ${alert.platform ? `${platformName(alert.platform)} · ` : ''}${soft(alert.title, 60)}：${alert.text}`);
      }
    } else {
      lines.push('', '需要关注：暂无');
    }
    lines.push('', '已发布目标：');
    if (!m.posts || !m.posts.length) {
      lines.push('- 还没有已发布成功的平台目标');
    } else {
      for (const post of m.posts) {
        const metricsText = post.metrics
          ? `浏览=${post.metrics.views ?? '—'} 评论=${post.metrics.comments ?? '—'} 点赞=${post.metrics.likes ?? '—'} 收藏=${post.metrics.favorites ?? '—'} 分享=${post.metrics.shares ?? '—'} 涨粉=${post.metrics.followers ?? '—'} 作品私信=${post.metrics.messages ?? '—'}（${post.metrics.capturedAt || '时间未知'}）`
          : '数据=未拉取';
        lines.push(`- [${platformName(post.platform)}] 《${soft(post.title, 60)}》 | 平台状态=${post.moderationLabel}${post.moderationNote ? `（${post.moderationNote}）` : ''} | 页面检查=${post.checkedAt || '从未'} | ${metricsText} | id=${post.itemId}`);
      }
    }
    lines.push('', `账号级私信（未读 ${m.inboxTotals?.unread ?? 0} | 今日新增 ${m.inboxTotals?.newToday ?? 0} | 已获取 ${m.inboxTotals?.captured ?? 0} 个账号；最近私信同步 ${m.latestInboxCapture || '从未'}）：`);
    if (!m.inboxes || !m.inboxes.length) {
      lines.push('- 还没有账号');
    } else {
      for (const row of m.inboxes) {
        const inbox = row.inbox;
        const inboxText = inbox
          ? `未读=${inbox.unread ?? '—'} 今日新增=${inbox.newToday ?? '—'} 会话总数=${inbox.conversations ?? '—'}（${inbox.capturedAt || '时间未知'}）`
          : '私信=未拉取';
        lines.push(`- [${platformName(row.platform)}] ${soft(row.accountName, 50)}（${ACCOUNT_STATUS_LABEL[row.status] || row.status}） | ${inboxText} | accountId=${row.accountId}`);
      }
    }
    return lines.join('\n');
  }

  if (resource === 'all') {
    const s = stats(state);
    const items = state.items.filter((item) => item.status !== 'archived').slice(0, Math.min(10, limit));
    return [
      `工作台总览（rev ${state.rev}）`,
      `草稿 ${s.counts.draft} / 待发布 ${s.counts.ready} / 发布中 ${s.counts.publishing} / 已发布 ${s.counts.published}`,
      `账号：${state.accounts.map((account) => `${platformName(account.platform)}「${account.name}」${ACCOUNT_STATUS_LABEL[account.status]}`).join('；')}`,
      '',
      '最近内容：',
      ...items.map((item) => itemLine(state, item, true)),
    ].join('\n');
  }

  if (resource === 'queue') {
    const rows = [];
    for (const item of state.items) {
      for (const target of activeTargets(item)) {
        if (platformFilter && target.platform !== platformFilter) continue;
        if (target.publishStatus === 'published' && args.includePublished !== true) continue;
        rows.push({ item, target });
      }
    }
    rows.sort((a, b) => String(b.target.lastAttemptAt || '').localeCompare(String(a.target.lastAttemptAt || '')));
    return `发布队列（${Math.min(rows.length, limit)}/${rows.length}）\n${rows.slice(0, limit).map(({ item, target }) => `- ${targetText(state, target)} | 内容=${soft(item.title, 60)} | 内容状态=${ITEM_STATUS_LABEL[item.status]}`).join('\n') || '- 队列为空'}`;
  }

  // items
  const status = String(args.status || '').trim();
  const query = soft(args.query, 200).toLowerCase();
  let rows = state.items.slice();
  if (status === 'all') {
    // everything
  } else if (ITEM_STATUSES.includes(status)) {
    rows = rows.filter((item) => item.status === status);
  } else {
    rows = rows.filter((item) => item.status !== 'archived');
  }
  if (platformFilter) rows = rows.filter((item) => (item.platforms || []).includes(platformFilter));
  if (query) rows = rows.filter((item) => `${item.title} ${item.body}`.toLowerCase().includes(query));
  rows.sort((a, b) => {
    const at = a.dueDate || '9999-99-99';
    const bt = b.dueDate || '9999-99-99';
    return at === bt ? String(b.updatedAt).localeCompare(String(a.updatedAt)) : at.localeCompare(bt);
  });
  return `内容（${Math.min(rows.length, limit)}/${rows.length}）\n${rows.slice(0, limit).map((item) => itemLine(state, item, true)).join('\n') || '- 没有匹配的内容'}`;
}

const ITEM_FIELDS = {
  title: { type: 'string', description: '内容工作标题，也是小红书默认标题。' },
  titleXhs: { type: 'string', description: '小红书专用标题（不超过 20 字）；不填使用 title。' },
  body: { type: 'string', description: '主正文/文案，小红书正文也用它。' },
  captionDouyin: { type: 'string', description: '抖音专用文案；不填使用 body。' },
  tags: { type: 'array', items: { type: 'string' }, description: '话题标签，不带 #，例如 ["热红酒","居家教程"]。' },
  platforms: { type: 'array', items: { type: 'string', enum: PLATFORM_IDS }, description: '目标平台，至少一个；只允许 xhs、douyin、maimai。' },
  format: { type: 'string', enum: ['note', 'video'], description: 'note=图文，video=视频。' },
  dueDate: { type: 'string', description: '个人截止日期 YYYY-MM-DD；空字符串清除。' },
  scheduledAt: { type: 'string', description: '计划发布时间（ISO 或 YYYY-MM-DDTHH:mm，本地时间）；只用于排期提示，不会自动发送。' },
  notes: { type: 'string', description: '备注或写作要求：选题、受众、要点、风格等，个人可见；AI 写文案时会读取。' },
  materials: {
    type: 'array',
    description: '素材列表：本地绝对路径或 http(s) 链接；可传字符串或 {name,path,kind}。',
    items: {
      oneOf: [
        { type: 'string' },
        {
          type: 'object',
          properties: {
            name: { type: 'string' },
            path: { type: 'string' },
            kind: { type: 'string', enum: ['image', 'video', 'other'] },
          },
          required: ['path'],
          additionalProperties: false,
        },
      ],
    },
  },
};

export function createTools() {
  return [
    {
      name: 'smw_list',
      description: '查看个人自媒体工作台（左侧导航「自媒体工作台（个人版）」）。resource=items 查内容，queue 查发布队列，accounts 查账号，stats 查统计，monitor 查发布状态与数据监控，all 看总览。回答「有什么草稿/待发布/发布状态/数据怎么样」时先调用。',
      parameters: parameters({
        resource: { type: 'string', enum: ['items', 'queue', 'accounts', 'stats', 'monitor', 'all'], description: '要查的资源，默认 items。' },
        status: { type: 'string', description: '内容状态过滤：draft/ready/publishing/published/archived/all；items 资源使用。' },
        platform: { type: 'string', enum: PLATFORM_IDS, description: '只查小红书 xhs 或抖音 douyin。' },
        query: { type: 'string', description: '按标题/正文关键词过滤。' },
        includePublished: { type: 'boolean', description: 'queue 资源是否也列出已发布目标。' },
        limit: { type: 'integer', minimum: 1, maximum: 100, description: '最多返回多少行，默认 30。' },
      }),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        return listResource(args || {});
      },
    },
    {
      name: 'smw_get',
      description: '读取一条自媒体内容的完整信息：标题、正文、平台文案、备注、素材绝对路径、各平台账号与发布状态。执行发布或写作前先用它确认最新内容。',
      parameters: parameters({
        id: { type: 'string', description: '内容 id。' },
        query: { type: 'string', description: '没有 id 时，用标题中一段唯一文字匹配。' },
      }),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        const state = loadState();
        const item = findItemFuzzy(state, args || {});
        return itemDetail(state, item);
      },
    },
    {
      name: 'smw_create',
      description: '新建一条自媒体内容，初始状态为「草稿」。支持小红书、抖音和脉脉；创建后用 smw_update 补正文/素材，再在内容页点「标记待发布」。',
      parameters: parameters({ ...ITEM_FIELDS, actor: actorProp() }, ['title']),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        const { state, result } = runAction('create_item', args || {}, { actor: args?.actor });
        const item = findItem(state, result.itemId);
        return `已创建内容《${item.title}》\n- id=${item.id}\n- 状态=${ITEM_STATUS_LABEL[item.status]}\n- 平台=${item.platforms.map(platformName).join('、')}\n- 下一步：补正文与素材，再用 smw_transition（mark_ready）标记为待发布。`;
      },
    },
    {
      name: 'smw_update',
      description: '更新一条自媒体内容的标题、正文、平台改写、标签、目标平台、截止日期、排期、备注或素材。发布中和已发布内容不可编辑；修改正文不会自动改变草稿/待发布状态。',
      parameters: parameters({
        id: { type: 'string', description: '内容 id。' },
        ...ITEM_FIELDS,
        actor: actorProp(),
      }, ['id']),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        const { state, result } = runAction('update_item', args || {}, { actor: args?.actor });
        const item = findItem(state, result.itemId);
        return `已更新《${item.title}》（id=${item.id}）\n- 状态=${ITEM_STATUS_LABEL[item.status]} | 平台=${item.platforms.map(platformName).join('、')} | 目标=${activeTargets(item).map((target) => `${platformName(target.platform)}:${TARGET_STATUS_LABEL[target.publishStatus]}`).join(' ')}`;
      },
    },
    {
      name: 'smw_transition',
      description: '流转个人内容状态：mark_ready 标记为待发布（draft→ready）、reopen 退回草稿（ready→draft）、archive 归档、restore 从归档恢复。没有团队审核流程，个人确认即可。',
      parameters: parameters({
        id: { type: 'string', description: '内容 id。' },
        event: { type: 'string', enum: ['mark_ready', 'reopen', 'archive', 'restore'], description: '状态动作。' },
        actor: actorProp(),
      }, ['id', 'event']),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        const { state, result } = runAction('transition', args || {}, { actor: args?.actor });
        const item = findItem(state, result.item.itemId);
        const labels = { mark_ready: '已标记为待发布', reopen: '已退回草稿', archive: '已归档', restore: '已恢复' };
        return `${labels[args?.event] || '已更新'}：《${item.title}》现在处于「${ITEM_STATUS_LABEL[item.status]}」。`;
      },
    },
    {
      name: 'smw_begin_publish',
      description: '给一篇「待发布」内容生成某个平台的 computer use 发布单并入队。支持 xhs/douyin/maimai。会校验标题/文案长度、素材文件存在（脉脉可纯文字）、账号已标记「已登录可用」。返回完整发布单：智能体必须用 cua_run_code 按发布单操作浏览器，完成后调用 smw_publish_report。',
      parameters: parameters({
        id: { type: 'string', description: '内容 id。' },
        platform: { type: 'string', enum: PLATFORM_IDS, description: 'xhs、douyin 或 maimai。' },
        accountId: { type: 'string', description: '可选：账号 id；不填用目标默认账号。' },
        visibility: { type: 'string', enum: ['private', 'friends', 'public'], description: '可见范围；默认 private（仅自己可见）。xhs 不支持 friends。' },
        actor: actorProp(),
      }, ['id', 'platform']),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        const { state, result } = runAction('begin_publish', args || {}, { actor: args?.actor });
        return [
          `发布单已生成：runId=${result.runId}，内容=${result.itemId}，平台=${platformName(result.platform)}，账号=${result.account.name}，可见范围=${VISIBILITY_LABEL[result.visibility]}。`,
          '请直接执行下面的发布单；完成后用 smw_publish_report 回报：',
          '',
          result.prompt,
        ].join('\n');
      },
    },
    {
      name: 'smw_publish_report',
      description: '回写 computer use 发布结果：status=started 表示已开始操作；success 表示已在平台页面核实作品出现（必须 verified:true）；failed 表示操作失败；blocked 表示需要人工处理（登录/验证码/页面无法识别等）。success/failed/blocked 都必须带 note，失败/阻塞必须说明卡点。',
      parameters: parameters({
        runId: { type: 'string', description: '发布单 id，来自 smw_begin_publish。' },
        status: { type: 'string', enum: ['started', 'success', 'failed', 'blocked'], description: '执行状态。' },
        verified: { type: 'boolean', description: 'success 时必填 true：已在平台页面确认作品出现。' },
        postUrl: { type: 'string', description: '作品链接（如页面可见）。' },
        postId: { type: 'string', description: '平台作品 ID（如页面可见）。' },
        note: { type: 'string', description: '结果说明、卡点或页面核对信息。' },
        evidence: { type: 'string', description: '截图本地路径或其他可核对的证据。' },
        actor: actorProp(),
      }, ['runId', 'status']),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        const { state, result } = runAction('publish_report', args || {}, { actor: args?.actor });
        const item = findItem(state, result.itemId);
        let line = `发布结果已记录：runId=${result.runId}，状态=${TARGET_STATUS_LABEL[result.status] || result.status}，内容《${item.title}》现在处于「${ITEM_STATUS_LABEL[item.status]}」。`;
        if (result.status === 'published') {
          line += result.postUrl ? `\n作品链接：${result.postUrl}` : (result.postId ? `\n作品 ID：${result.postId}` : '');
        } else if (result.error) {
          line += `\n原因：${result.error}`;
        }
        return line;
      },
    },
    {
      name: 'smw_account_add',
      description: '添加一个自媒体账号台账（xhs / douyin / maimai）。不保存密码、Cookie 或令牌；登录状态由你手工确认。可用 browserMode 绑定 Chrome/Edge 个人资料窗口（profile）或 Firefox 多账号容器（firefox-container），用于多账号隔离发布。',
      parameters: parameters({
        platform: { type: 'string', enum: PLATFORM_IDS, description: 'xhs、douyin 或 maimai。' },
        name: { type: 'string', description: '账号显示名，例如「小红书·个人号」。' },
        handle: { type: 'string', description: '昵称/主页显示名。' },
        browserMode: { type: 'string', enum: ['unbound', 'profile', 'firefox-container'], description: '浏览环境：unbound=不绑定（沿用当前窗口），profile=Chrome/Edge 个人资料/窗口，firefox-container=Firefox 多账号容器。不填时按 browserProfile/firefoxContainer 是否非空推断。' },
        browserProfile: { type: 'string', description: 'browserMode=profile 时必填：Chrome/Edge 个人资料或窗口名称，例如「Chrome 抖音A」「Edge 抖音B」。只写名称，不写密码、Cookie 或令牌。' },
        firefoxContainer: { type: 'string', description: 'browserMode=firefox-container 时必填：Firefox Multi-Account Containers 的容器名称（区分大小写），例如「抖音A」。只写容器名称，不写密码或 Cookie。' },
        status: { type: 'string', enum: ['pending', 'ready', 'expired'], description: '登录状态，默认 pending。' },
        defaultVisibility: { type: 'string', enum: ['private', 'friends', 'public'], description: '默认可见范围，默认 private；xhs 不支持 friends。' },
        profileUrl: { type: 'string', description: '创作者中心/主页链接。' },
        note: { type: 'string', description: '备注。' },
        actor: actorProp(),
      }, ['platform', 'name']),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        const { result } = runAction('account_add', args || {}, { actor: args?.actor });
        return `已添加${platformName(result.account.platform)}账号「${result.account.name}」，id=${result.accountId}，状态=${ACCOUNT_STATUS_LABEL[result.account.status]}。`;
      },
    },
    {
      name: 'smw_monitor_report',
      description: '回写 computer use 在平台页面实际看到的发布状态和每条作品的数据：只用于已经发布成功的目标。state 可写 reviewing（审核中）、live（公开已发布）、private（私密已发布）、rejected（未通过）、removed（已删除/下架）、unknown；metrics 只填页面实际显示的数字，看不到的字段不要传，不要估算。views 阅读/浏览量、comments 评论量、messages 仅当页面把私信/咨询数明确归属到该作品时才填；账号级私信总数请另用 smw_inbox_report。每次更新保存一份数据快照（最多 30 条），用于计算较上次的变化。',
      parameters: parameters({
        id: { type: 'string', description: '内容 id。' },
        platform: { type: 'string', enum: PLATFORM_IDS, description: 'xhs、douyin 或 maimai。' },
        state: { type: 'string', enum: ['unknown', 'reviewing', 'live', 'private', 'rejected', 'removed'], description: '平台页面当前显示的状态。' },
        note: { type: 'string', description: '平台页面的状态说明或可见范围，例如「仅自己可见 · 审核中」。' },
        metrics: {
          type: 'object',
          description: '平台页面实际可见的数据；可只传看到的字段。',
          properties: {
            views: { type: 'number', minimum: 0, description: '观看/浏览/播放量。' },
            likes: { type: 'number', minimum: 0, description: '点赞/赞。' },
            comments: { type: 'number', minimum: 0, description: '评论数。' },
            favorites: { type: 'number', minimum: 0, description: '收藏数。' },
            shares: { type: 'number', minimum: 0, description: '分享数。' },
            followers: { type: 'number', minimum: 0, description: '涨粉数（如果页面可见）。' },
            messages: { type: 'number', minimum: 0, description: '该作品专属的私信/咨询数；仅当页面明确按作品展示时才填，账号级私信总数不要填这里。' },
            note: { type: 'string', description: '数据口径备注。' },
          },
          additionalProperties: false,
        },
        evidence: { type: 'string', description: '截图本地路径或其他可核对的证据。' },
        actor: actorProp(),
      }, ['id', 'platform']),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        const { state, result } = runAction('monitor_report', args || {}, { actor: args?.actor });
        const item = findItem(state, result.itemId);
        const parts = [`已记录《${item.title}》的${platformName(result.platform)}监控：平台状态=${result.moderationLabel}`];
        if (result.metrics) {
          parts.push(`指标：浏览 ${result.metrics.views ?? '—'}，评论 ${result.metrics.comments ?? '—'}，点赞 ${result.metrics.likes ?? '—'}，收藏 ${result.metrics.favorites ?? '—'}，分享 ${result.metrics.shares ?? '—'}，涨粉 ${result.metrics.followers ?? '—'}，作品私信 ${result.metrics.messages ?? '—'}（快照 ${result.metrics.capturedAt}）`);
        } else {
          parts.push('本次未更新数据指标');
        }
        return parts.join('；');
      },
    },
    {
      name: 'smw_inbox_report',
      description: '回写 computer use 在平台消息/私信中心页面实际看到的账号级私信数据：只读数量，不读取聊天内容，不发消息/不回复/不标记已读。metrics 只填页面实际显示的数字：unread（未读私信/会话数）、newToday（今日新增，仅页面明确标注时）、conversations（会话总数，仅页面可见时）；看不到的字段不要传，不要估算。每次保存一份私信快照（最多保留 30 条），与每条作品的阅读/评论数据分开。',
      parameters: parameters({
        accountId: { type: 'string', description: '账号 id；先用 smw_list resource=accounts 获取。' },
        metrics: {
          type: 'object',
          description: '页面实际可见的账号级私信数字；至少一个。',
          properties: {
            unread: { type: 'number', minimum: 0, description: '未读私信/未读会话数。' },
            newToday: { type: 'number', minimum: 0, description: '今日新增私信/会话数；仅页面明确标注“今日”时填写。' },
            conversations: { type: 'number', minimum: 0, description: '会话总数；仅页面明确显示时填写。' },
            note: { type: 'string', description: '数据来源或口径备注，例如“消息页显示；未进入会话”。' },
          },
          additionalProperties: false,
        },
        evidence: { type: 'string', description: '截图本地路径或其他可核对的证据。' },
        actor: actorProp(),
      }, ['accountId', 'metrics']),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        const { result } = runAction('inbox_report', args || {}, { actor: args?.actor });
        const inbox = result.inbox;
        const parts = [
          `已记录账号「${result.accountName}」的账号级私信数据`,
          `未读 ${inbox.unread ?? '—'}，今日新增 ${inbox.newToday ?? '—'}，会话总数 ${inbox.conversations ?? '—'}`,
          `快照 ${inbox.capturedAt}`,
        ];
        if (inbox.note) parts.push(`口径：${inbox.note}`);
        return parts.join('；');
      },
    },
    {
      name: 'smw_account_update',
      description: '更新账号台账：名称、昵称、浏览环境（browserMode/browserProfile/firefoxContainer）、登录状态（pending/ready/expired）、默认可见范围或备注。发布前账号必须是 ready。',
      parameters: parameters({
        id: { type: 'string', description: '账号 id。' },
        name: { type: 'string' },
        handle: { type: 'string' },
        browserMode: { type: 'string', enum: ['unbound', 'profile', 'firefox-container'], description: '浏览环境；只改 browserProfile/firefoxContainer 且非空时会自动推断为对应模式。' },
        browserProfile: { type: 'string', description: 'Chrome/Edge 个人资料或窗口名称；browserMode=profile 时必填。' },
        firefoxContainer: { type: 'string', description: 'Firefox 多账号容器名称；browserMode=firefox-container 时必填。' },
        status: { type: 'string', enum: ['pending', 'ready', 'expired'] },
        defaultVisibility: { type: 'string', enum: ['private', 'friends', 'public'] },
        profileUrl: { type: 'string' },
        note: { type: 'string' },
        actor: actorProp(),
      }, ['id']),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        const { result } = runAction('account_update', args || {}, { actor: args?.actor });
        return `已更新账号「${result.account.name}」（id=${result.accountId}）：${ACCOUNT_STATUS_LABEL[result.account.status]}，默认可见范围=${VISIBILITY_LABEL[result.account.defaultVisibility]}。`;
      },
    },
    {
      name: 'smw_clear_samples',
      description: '清除工作台里的示例内容（只删 marked sample 的内容，保留账号和你的真实内容）。必须 confirm:true，且只应在用户明确要求后调用。',
      parameters: parameters({
        confirm: { type: 'boolean', description: '必须为 true 才执行。' },
        actor: actorProp(),
      }, ['confirm']),
      output: textOutput(),
      execute: async (args, exec) => {
        if (exec?.signal?.throwIfAborted) exec.signal.throwIfAborted();
        const { result } = runAction('clear_samples', args || {}, { actor: args?.actor });
        return `已清除 ${result.removed} 条示例内容；账号和你的真实内容保留。`;
      },
    },
  ];
}

export { itemDetail, itemLine };

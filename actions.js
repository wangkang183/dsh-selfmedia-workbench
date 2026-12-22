/**
 * Personal self-media workbench actions (v2).
 *
 * One implementation for the page and every DSH tool. A single person writes
 * content, marks it ready, and hands one platform at a time to DSH's computer
 * use; each run must be verified on the platform page before it is recorded
 * as published.
 */
import { existsSync } from 'node:fs';
import {
  ACCOUNT_STATUSES,
  ACCOUNT_STATUS_LABEL,
  BROWSER_MODES,
  INBOX_KEYS,
  ITEM_STATUS_LABEL,
  METRIC_KEYS,
  MODERATION_LABEL,
  MODERATION_STATES,
  PLATFORMS,
  TARGET_STATUS_LABEL,
  VISIBILITY_LABEL,
  activeTargets,
  findAccount,
  findItem,
  hasActiveRun,
  makeId,
  makeTarget,
  multiline,
  normalizeDate,
  normalizeDateTime,
  normalizeMaterials,
  normalizePlatforms,
  normalizeTags,
  normalizeVisibility,
  resolvePlatformId,
  safeHttpUrl,
  syncItemPublishStatus,
  text,
  mutateState,
} from './store.js';

function fail(message) {
  throw new Error(message);
}

function browserModeOf(account) {
  if (!account) return 'unbound';
  if (BROWSER_MODES.includes(account.browserMode)) return account.browserMode;
  if (text(account.firefoxContainer, 80)) return 'firefox-container';
  if (text(account.browserProfile, 80)) return 'profile';
  return 'unbound';
}

function browserEnvironmentLabel(account) {
  const mode = browserModeOf(account);
  if (mode === 'firefox-container') return `Firefox 多账号容器「${text(account.firefoxContainer, 80) || '未填'}」`;
  if (mode === 'profile') return `Chrome/Edge 个人资料/窗口「${text(account.browserProfile, 80) || '未填'}」`;
  return '未绑定（沿用当前窗口）';
}

function publishEnvironmentInstruction(account) {
  const mode = browserModeOf(account);
  const nickname = account.handle || account.name;
  if (mode === 'firefox-container') {
    const container = text(account.firefoxContainer, 80);
    return `2. 使用 DSH 内置 computer use（cua_run_code）操作桌面上的 Firefox，并使用多账号容器（Firefox Multi-Account Containers 扩展或 Firefox 原生容器菜单）。账号绑定容器：「${container}」。只在该容器中打开并操作平台页面：用容器菜单选择「${container}」新建标签页，再打开目标平台，并确认当前标签页属于该容器。先在发布页或创作者中心核对页面显示的账号昵称与「${nickname}」匹配。若容器不存在、无法确认当前标签页属于该容器、或昵称不一致，不要使用普通标签页、不要切换或退出其他账号，直接调用 smw_publish_report 记录 status="blocked" 并说明卡在哪一步。不读取、不输入、不询问任何密码或验证码。`;
  }
  if (mode === 'profile') {
    return `2. 使用 DSH 内置 computer use（cua_run_code）操作桌面上的 Chrome/Edge。账号绑定的浏览器资料/窗口：${text(account.browserProfile, 80) || '未填'}。只操作用户已授权、且属于该账号的浏览器资料窗口；先在发布页或创作者中心核对页面显示的账号昵称与「${nickname}」匹配。若找不到对应窗口或昵称不一致，不要切换、退出或猜测其他账号，直接调用 smw_publish_report 记录 status="blocked" 并说明卡在哪一步。不读取、不输入、不询问任何密码或验证码。`;
  }
  return '2. 使用 DSH 内置 computer use（cua_run_code）操作桌面上已授权的浏览器窗口。账号未绑定浏览器环境；发帖前核对页面显示的账号昵称与发布单的发布账号，无法确认时不要猜测。不读取、不输入、不询问任何密码或验证码。';
}

function platformOrThrow(value) {
  const platform = resolvePlatformId(value);
  if (!platform) fail(`不支持的平台「${String(value || '')}」，目前支持小红书（xhs）、抖音（douyin）和脉脉（maimai）。`);
  return platform;
}

function itemOrThrow(state, rawId) {
  const itemId = text(rawId, 80);
  const item = findItem(state, itemId);
  if (!item) fail(`没有找到内容 id=${itemId || '（空）'}；请先查询列表获取 id。`);
  return item;
}

function normalizeScheduledInput(value) {
  if (value === null || value === undefined || value === '') return null;
  const normalized = normalizeDateTime(value);
  if (!normalized) fail('scheduledAt 必须是 ISO 时间或 YYYY-MM-DDTHH:mm，或传空清除。');
  return normalized;
}

function normalizeDueInput(value) {
  if (value === null || value === undefined || value === '') return null;
  const normalized = normalizeDate(value);
  if (!normalized) fail('dueDate 必须是 YYYY-MM-DD，或传空清除。');
  return normalized;
}

function defaultAccountFor(state, platform) {
  return (state.accounts || []).find((account) => account.platform === platform) || null;
}

function targetsForPlatforms(state, platforms) {
  const targets = {};
  for (const platform of platforms) {
    targets[platform] = makeTarget(platform, defaultAccountFor(state, platform)?.id || null, 'private');
  }
  return targets;
}

function summaryItem(item) {
  return {
    itemId: item.id,
    title: item.title,
    status: item.status,
    statusLabel: ITEM_STATUS_LABEL[item.status] || item.status,
    platforms: item.platforms,
  };
}

function copyFieldsSnapshot(item, at) {
  return {
    id: makeId('rev'),
    title: item.title,
    titleXhs: item.titleXhs || '',
    body: item.body || '',
    captionDouyin: item.captionDouyin || '',
    tags: [...(item.tags || [])],
    savedAt: at,
  };
}

function sameCopy(a, b) {
  return a.title === b.title
    && (a.titleXhs || '') === (b.titleXhs || '')
    && (a.body || '') === (b.body || '')
    && (a.captionDouyin || '') === (b.captionDouyin || '')
    && JSON.stringify(a.tags || []) === JSON.stringify(b.tags || []);
}

/* ------------------------------------------------------------------ items */

function createItem(state, payload, meta) {
  const title = text(payload.title, 120);
  if (!title) fail('标题不能为空。');
  const platforms = normalizePlatforms(payload.platforms);
  const finalPlatforms = platforms.length ? platforms : ['xhs', 'douyin'];
  const item = {
    id: makeId('item'),
    title,
    titleXhs: text(payload.titleXhs, 40),
    body: multiline(payload.body, 5000),
    captionDouyin: multiline(payload.captionDouyin, 2000),
    tags: normalizeTags(payload.tags),
    platforms: finalPlatforms,
    format: payload.format === 'video' ? 'video' : 'note',
    status: 'draft',
    dueDate: normalizeDueInput(payload.dueDate),
    scheduledAt: normalizeScheduledInput(payload.scheduledAt),
    materials: normalizeMaterials(payload.materials),
    targets: targetsForPlatforms(state, finalPlatforms),
    notes: multiline(payload.notes, 4000),
    sample: false,
    createdAt: meta.at,
    updatedAt: meta.at,
    publishedAt: null,
  };
  state.items.unshift(item);
  return { itemId: item.id, item };
}

function createArticleDrafts(state, payload, meta) {
  const drafts = Array.isArray(payload.drafts) ? payload.drafts : [];
  if (!drafts.length) fail('没有可创建的草稿。');
  const created = [];
  for (const draft of [...drafts].reverse()) {
    if (!draft || typeof draft !== 'object') fail('草稿数据格式不正确。');
    const result = createItem(state, draft, meta);
    created.unshift({ itemId: result.itemId, platform: result.item.platforms[0], title: result.item.title });
  }
  return { drafts: created };
}

function updateItem(state, payload, meta) {
  const item = itemOrThrow(state, payload.id || payload.itemId);
  if (item.status === 'published') {
    fail('已发布内容是只读记录；如需改稿，请新建一条内容。');
  }
  if (hasActiveRun(item)) {
    fail('这篇内容有平台正在发布中，发布结束后才能编辑。');
  }
  if (item.status === 'archived') {
    fail('已归档内容不能直接编辑；先恢复到草稿，再继续修改。');
  }
  const beforeCopy = copyFieldsSnapshot(item, meta.at);

  if (payload.title !== undefined) {
    const title = text(payload.title, 120);
    if (!title) fail('标题不能为空。');
    item.title = title;
  }
  if (payload.titleXhs !== undefined) item.titleXhs = text(payload.titleXhs, 40);
  if (payload.body !== undefined) item.body = multiline(payload.body, 5000);
  if (payload.captionDouyin !== undefined) item.captionDouyin = multiline(payload.captionDouyin, 2000);
  if (payload.tags !== undefined) item.tags = normalizeTags(payload.tags);
  if (payload.format !== undefined) item.format = payload.format === 'video' ? 'video' : 'note';
  if (payload.materials !== undefined) item.materials = normalizeMaterials(payload.materials);
  if (payload.notes !== undefined) item.notes = multiline(payload.notes, 4000);
  if (payload.dueDate !== undefined) item.dueDate = normalizeDueInput(payload.dueDate);
  if (payload.scheduledAt !== undefined) item.scheduledAt = normalizeScheduledInput(payload.scheduledAt);

  if (payload.platforms !== undefined) {
    const nextPlatforms = normalizePlatforms(payload.platforms);
    if (!nextPlatforms.length) fail('至少保留一个目标平台。');
    for (const old of item.platforms) {
      if (nextPlatforms.includes(old)) continue;
      const target = item.targets[old];
      if (target && !['idle', 'failed', 'blocked'].includes(target.publishStatus)) {
        fail(`平台「${PLATFORMS[old].name}」已有发布记录或任务，不能从内容里移除。`);
      }
      delete item.targets[old];
    }
    for (const platform of nextPlatforms) {
      if (!item.targets[platform]) {
        item.targets[platform] = makeTarget(platform, defaultAccountFor(state, platform)?.id || null, 'private');
      }
    }
    item.platforms = nextPlatforms;
  }
  if (!sameCopy(beforeCopy, item)) {
    item.revisions = [...(item.revisions || []), beforeCopy].slice(-20);
  }
  item.updatedAt = meta.at;
  return { itemId: item.id, item };
}

function restoreRevision(state, payload, meta) {
  const item = itemOrThrow(state, payload.id || payload.itemId);
  if (item.status === 'published' || item.status === 'archived') {
    fail('已发布/已归档内容是只读的，不能恢复历史文案；请先新建或恢复为草稿。');
  }
  if (hasActiveRun(item)) fail('这篇内容有平台正在发布中，发布结束后才能恢复历史文案。');
  const revision = (item.revisions || []).find((entry) => entry.id === text(payload.revisionId, 80));
  if (!revision) fail('找不到这个历史版本，请刷新后再试。');
  const current = copyFieldsSnapshot(item, meta.at);
  item.revisions = [...(item.revisions || []), current].slice(-20);
  if (revision.title && revision.title.trim()) item.title = revision.title;
  item.titleXhs = revision.titleXhs || '';
  item.body = revision.body || '';
  item.captionDouyin = revision.captionDouyin || '';
  item.tags = [...(revision.tags || [])];
  item.updatedAt = meta.at;
  return { itemId: item.id, restoredFrom: revision.id, restoredAt: meta.at };
}

function transitionItem(state, payload, meta) {
  const item = itemOrThrow(state, payload.id || payload.itemId);
  const event = String(payload.event || '').trim();
  const allowed = ['mark_ready', 'reopen', 'archive', 'restore'];
  if (!allowed.includes(event)) {
    fail(`未知的状态动作：${String(event)}。可用动作：mark_ready / reopen / archive / restore。`);
  }
  if (hasActiveRun(item) && event !== 'archive') {
    fail('这篇内容有平台正在发布中，完成或失败后才能变更状态。');
  }

  if (event === 'mark_ready') {
    if (item.status !== 'draft') fail(`当前状态「${ITEM_STATUS_LABEL[item.status]}」不能标记为待发布。`);
    if (!item.title.trim()) fail('标记待发布前需要标题。');
    if (!item.body.trim()) fail('标记待发布前需要正文或文案。');
    if (!item.platforms.length) fail('至少选择一个发布平台。');
    item.status = 'ready';
    item.updatedAt = meta.at;
    return { event, item: summaryItem(item) };
  }

  if (event === 'reopen') {
    if (item.status !== 'ready') fail('只有待发布内容可以退回草稿。');
    item.status = 'draft';
    item.updatedAt = meta.at;
    return { event, item: summaryItem(item) };
  }

  if (event === 'archive') {
    if (hasActiveRun(item)) fail('有发布任务执行中，不能归档。');
    item.status = 'archived';
    item.updatedAt = meta.at;
    return { event, item: summaryItem(item) };
  }

  // restore
  if (item.status !== 'archived') fail('只有已归档内容可以恢复。');
  const targets = activeTargets(item);
  item.status = targets.length && targets.every((target) => target.publishStatus === 'published')
    ? 'published'
    : 'draft';
  item.updatedAt = meta.at;
  return { event, item: summaryItem(item) };
}

/* ---------------------------------------------------------------- publish */

function charLength(value) {
  return Array.from(String(value || '')).length;
}

function titleFor(item, platform) {
  return platform === 'douyin' ? '' : (item.titleXhs || item.title);
}

function bodyFor(item, platform) {
  return platform === 'douyin' ? (item.captionDouyin || item.body) : item.body;
}

function validatePublishInput(item, platform) {
  if (!item.platforms.includes(platform)) fail(`这篇内容没有选择平台「${PLATFORMS[platform].name}」。`);
  if (!item.body.trim()) fail('正文/文案为空，无法发布。');
  if (!item.materials.length && platform !== 'maimai') fail('还没有素材。先在内容里添加至少一张图片或一个视频的绝对路径。');
  for (const material of item.materials) {
    if (/^https?:\/\//i.test(material.path)) continue;
    if (!/^[A-Za-z]:[\\/]/.test(material.path) && !material.path.startsWith('/')) {
      fail(`素材「${material.name}」不是绝对路径：${material.path}`);
    }
    if (!existsSync(material.path)) fail(`素材文件不存在：${material.path}`);
  }
  if (platform !== 'douyin') {
    const title = titleFor(item, platform);
    if (!title.trim()) fail(`${PLATFORMS[platform].name}标题为空。`);
    if (charLength(title) > PLATFORMS[platform].titleLimit) {
      fail(`${PLATFORMS[platform].name}标题超过 ${PLATFORMS[platform].titleLimit} 字，请先把标题改短。`);
    }
  }
  const publishBody = bodyFor(item, platform);
  if (!publishBody.trim()) fail(`${PLATFORMS[platform].name}${platform === 'douyin' ? '文案' : '正文'}为空。`);
  if (charLength(publishBody) > PLATFORMS[platform].bodyLimit) {
    fail(`${PLATFORMS[platform].name}${platform === 'douyin' ? '文案' : '正文'}超过 ${PLATFORMS[platform].bodyLimit} 字，请精简后再发。`);
  }
}

function buildPublishPrompt({ item, platform, account, target, run, actor }) {
  const meta = PLATFORMS[platform];
  const title = titleFor(item, platform);
  const body = bodyFor(item, platform);
  const tags = (item.tags || []).map((tag) => `#${tag}`).join(' ');
  const materials = (item.materials || []).map((material, index) => {
    const kind = material.kind === 'video' ? '视频' : material.kind === 'image' ? '图片' : '文件';
    return `${index + 1}. [${kind}] ${material.path}`;
  }).join('\n');
  const isVideo = item.format === 'video';
  const douyinHint = isVideo
    ? `平台页面提示（抖音）：这篇是视频内容，先确认在上传页的「上传视频」里上传，等转码、预览和可点击的发布按钮出现。填写作品标题/作品描述后，确认「同时发布」选择「不同时发布」，并在「谁可以看」主动选择目标可见范围（页面默认可能是公开）。`
    : `平台页面提示（抖音）：发图文时先点「发布图文」再上传图片，等图片上传完成后填写作品标题/作品描述；确认「同时发布」选择「不同时发布」，并在「谁可以看」主动选择目标可见范围（页面默认可能是公开）。`;
  const xhsHint = isVideo
    ? `平台页面提示（小红书）：这篇是视频内容，在上传页选「上传视频」并上传，等转码、预览和封面出现。标题填「小红书标题」；正文粘贴后检查可读性和话题。页面默认的可见范围通常是「公开可见」，必须主动点开改成目标范围「${VISIBILITY_LABEL[run.visibility]}」，并在发布前确认页面显示的就是这个范围。若页面跳转到登录页或短信验证码页，直接记录 blocked 并停止，不要尝试登录、输入验证码或绕过。`
    : `平台页面提示（小红书）：发布页默认可能在「上传视频」；发图文要先切换到「上传图文」，再点「上传图片」，通过文件对话框选择素材，等到缩略图/图片预览出现再继续。标题填「小红书标题」；正文粘贴后检查可读性和话题。页面默认的可见范围通常是「公开可见」，必须主动点开可见范围改成目标范围「${VISIBILITY_LABEL[run.visibility]}」，并在发布前确认页面显示的就是这个范围。若页面跳转到登录页或短信验证码页，直接记录 blocked 并停止，不要尝试登录、输入验证码或绕过。`;
  const maimaiHint = isVideo
    ? `平台页面提示（脉脉）：打开社区首页后，在顶部发动态编辑框里操作。标题填在「输入标题会更受欢迎（选填）」（最多 20 字），正文填在「分享你此刻的想法」（最多 1000 字）；视频用页面上的视频上传控件上传，等预览出现。需要的话题用「添加话题」选，不要在正文里重复追加同一个话题。点开「发布设置」时只处理创作声明和身份：如果内容含 AI 生成/辅助创作，按实际选择「含AI辅助创作」；转载、虚构等按实际情况选择，否则保留默认的「无需创作声明」。不要随意切换社区身份/匿名设置。脉脉社区动态页没有「仅自己可见」选项，这篇按公开动态发布。点击「发动态」后，确认自己的主页/动态列表里出现该内容再报 success；页面提示审核或需要验证时按实际状态写入 note。`
    : `平台页面提示（脉脉）：打开社区首页（${meta.creatorUrl}）后，在顶部发动态编辑框里操作。标题填在「输入标题会更受欢迎（选填）」（最多 20 字），正文填在「分享你此刻的想法」（最多 1000 字）。有图片时用页面上的图片上传入口（helpText 提示「上传/粘贴(ctrl+v)图片」），等缩略图出现；没有素材也可以只发文字。需要的话题用「添加话题」选，不要在正文里重复追加同一个话题。点开「发布设置」时只处理创作声明和身份：如果内容含 AI 生成/辅助创作，按实际选择「含AI辅助创作」；转载、虚构等按实际情况选择，否则保留默认的「无需创作声明」。不要随意切换社区身份/匿名设置。脉脉社区动态页没有「仅自己可见」选项，这篇按公开动态发布。点击「发动态」后，确认自己的主页/动态列表里出现该内容再报 success；页面提示审核或需要验证时按实际状态写入 note。`;
  return [
    `【自媒体工作台 · computer use 发布单】`,
    `发布单号：${run.id}`,
    `内容 ID：${item.id}`,
    `内容标题：${item.title}`,
    `内容形式：${isVideo ? '视频' : '图文'}`,
    `平台：${meta.name}（${platform}）`,
    `发布账号：${account.name}${account.handle ? `（${account.handle}）` : ''}`,
    `账号 ID：${account.id}`,
    `浏览器环境：${browserEnvironmentLabel(account)}`,
    `可见范围：${VISIBILITY_LABEL[run.visibility]}`,
    `目标发布页：${meta.creatorUrl}`,
    ``,
    platform === 'xhs'
      ? `【小红书标题】\n${title}`
      : platform === 'maimai'
        ? `【脉脉标题（选填，最多 20 字）】\n${title || '（留空）'}`
        : `【抖音标题/主题】\n${item.title}`,
    ``,
    platform === 'xhs'
      ? `【小红书正文】\n${body}`
      : platform === 'maimai'
        ? `【脉脉动态正文】\n${body}`
        : `【抖音文案】\n${body}`,
    ``,
    `【话题标签】\n${tags || '（无）'}`,
    `话题去重：正文里已经出现的 #话题 不要重复追加；正文里没有的话题，再用平台的「话题 / 话题标签」控件添加。若正文里的「#」没有被识别成话题，优先用页面的话题建议或话题按钮重新选中一次，不要重复粘贴话题。`,
    ``,
    `【素材，按顺序上传】\n${materials}`,
    ``,
    `【执行要求】`,
    `1. 这是自媒体工作台派发的发布任务。先调用 smw_get 读取内容 id=${item.id} 的最新信息；如与上面不一致，以 smw_get 和平台页面为准。`,
    publishEnvironmentInstruction(account),
    `3. 打开目标发布页（${meta.creatorUrl}）；若地址变更，从创作者中心首页进入发布页。按页面实际可见的控件上传素材、填写标题/正文/标签（不要重复追加同一话题）、选择可见范围「${VISIBILITY_LABEL[run.visibility]}」，每一步后重新观察页面确认结果。上传图片要等缩略图或预览出现；上传视频要等转码/预览和可点击的发布按钮出现。`,
    `4. 发布前最后核对页面实际显示：账号昵称、标题、正文首行、素材缩略图（如有）、可见范围。发布后必须回到平台页面确认作品已出现，才算成功；看不到作品就不要报成功。若列表显示「审核中」「仅私密可见」等状态，把实际看到的状态写进 note，不要把它改写成「公开已发布」。`,
    `5. 遇到登录失效、验证码、二次验证、实名/协议弹窗需要用户判断、页面无法识别、或 computer use 不可用时：停止操作，调用 smw_publish_report 记录 status=blocked 或 failed，写明卡在哪一步和页面提示，并附截图路径（如果已截图）。不要尝试绕过。如果明确是账号被登出（进入登录/注册页），再调用 smw_account_update 把账号 ${account.id} 标成 status="expired"，并在 note 里写登录失效；如果只是验证码/二次验证/风控，不等于未登录，不要改账号状态。`,
    `6. 只处理这一条发布单，不要顺带操作其他内容或切换到其他账号。不要重复点击发布；如果无法确定是否已成功，记录 blocked。`,
    `7. 成功后调用 smw_publish_report：{ runId: "${run.id}", status: "success", verified: true, postId?: 平台作品 ID, postUrl?: 作品链接, note: "页面实际显示的状态和核对结果", evidence?: 截图路径或证据 }。`,
    `8. 当前会话是执行人，工作台记录的操作者为「${actor}」。不要通过私有 API 或外部脚本绕过页面；必须用 computer use 完成页面操作。`,
    platform === 'douyin' ? douyinHint : platform === 'maimai' ? maimaiHint : xhsHint,
  ].join('\n');
}

function beginPublish(state, payload, meta) {
  const item = itemOrThrow(state, payload.id || payload.itemId);
  const platform = platformOrThrow(payload.platform);
  if (!item.platforms.includes(platform)) fail(`这篇内容没有选择平台「${PLATFORMS[platform].name}」。`);
  if (item.status === 'published') fail('这篇内容已经发布完成，不重复发布。');
  if (item.status !== 'ready') {
    fail(`只有「待发布」内容可以生成发布单；当前状态是「${ITEM_STATUS_LABEL[item.status]}」。草稿请先在内容页点「标记待发布」。`);
  }
  if (hasActiveRun(item)) fail('这篇内容已有平台在发布中，等当前发布结束后再发下一个平台。');
  const target = item.targets[platform];
  if (!target) fail('发布目标不存在。');
  if (target.publishStatus === 'published') fail(`${PLATFORMS[platform].name}已经发布成功，不重复发布。`);
  if (target.publishStatus === 'queued' || target.publishStatus === 'publishing') {
    fail(`${PLATFORMS[platform].name}已有发布任务在队列中。`);
  }

  validatePublishInput(item, platform);

  const account = payload.accountId
    ? findAccount(state, text(payload.accountId, 80))
    : findAccount(state, target.accountId) || defaultAccountFor(state, platform);
  if (!account) fail(`没有 ${PLATFORMS[platform].name} 发布账号；请先在账号页添加。`);
  if (account.platform !== platform) fail(`账号「${account.name}」不是${PLATFORMS[platform].name}账号。`);
  if (account.status !== 'ready') {
    fail(`账号「${account.name}」当前是「${ACCOUNT_STATUS_LABEL[account.status]}」。请先在账号页确认浏览器已登录并标记为「已登录可用」，再生成发布单。`);
  }

  const allowedVisibility = PLATFORMS[platform].visibility;
  let visibility;
  if (payload.visibility !== undefined && payload.visibility !== null && payload.visibility !== '') {
    if (!allowedVisibility.includes(payload.visibility)) {
      fail(`${PLATFORMS[platform].name}的可见范围只能是：${allowedVisibility.map((key) => VISIBILITY_LABEL[key]).join('、')}。`);
    }
    visibility = payload.visibility;
  } else {
    visibility = normalizeVisibility(platform, target.visibility, account.defaultVisibility || 'private');
  }

  const run = {
    id: makeId('run'),
    platform,
    accountId: account.id,
    visibility,
    status: 'queued',
    actor: meta.actor,
    note: '',
    postUrl: '',
    postId: '',
    evidence: '',
    verified: false,
    createdAt: meta.at,
    updatedAt: meta.at,
    finishedAt: null,
  };
  target.accountId = account.id;
  target.visibility = visibility;
  target.publishStatus = 'queued';
  target.runId = run.id;
  target.error = '';
  target.lastAttemptAt = meta.at;
  target.runs = [run, ...(target.runs || [])].slice(0, 12);
  const prompt = buildPublishPrompt({ item, platform, account, target, run, actor: meta.actor });
  target.lastPrompt = prompt;
  item.status = 'publishing';
  item.updatedAt = meta.at;
  return {
    runId: run.id,
    itemId: item.id,
    platform,
    prompt,
    visibility,
    account: { id: account.id, name: account.name, handle: account.handle },
  };
}

function publishPrompt(state, payload) {
  const item = itemOrThrow(state, payload.id || payload.itemId);
  const platform = platformOrThrow(payload.platform);
  const target = item.targets[platform];
  if (!target) fail('发布目标不存在。');
  if (target.publishStatus !== 'queued' && target.publishStatus !== 'publishing') {
    fail('这张发布单不在进行中；请重新生成发布单。');
  }
  if (!target.lastPrompt) fail('找不到发布单内容，请重新生成发布单。');
  return { prompt: target.lastPrompt, runId: target.runId, platform };
}

function publishReport(state, payload, meta) {
  const runId = text(payload.runId, 80);
  if (!runId) fail('缺少 runId。');
  const status = text(payload.status, 20);
  if (!['started', 'success', 'failed', 'blocked'].includes(status)) {
    fail('status 只能是 started、success、failed 或 blocked。');
  }
  let found = null;
  for (const item of state.items) {
    for (const platform of item.platforms) {
      const target = item.targets[platform];
      if (!target) continue;
      const run = (target.runs || []).find((entry) => entry.id === runId);
      if (run) found = { item, platform, target, run };
    }
  }
  if (!found) fail(`没有找到发布单 ${runId}。`);
  const { item, platform, target, run } = found;
  if (target.runId !== runId) {
    fail('这张发布单不是该平台当前发布单；历史发布单只读，请对最新发布单回报。');
  }
  if (['published', 'failed', 'blocked'].includes(run.status)) {
    fail(`发布单已经结束（${TARGET_STATUS_LABEL[run.status]}），如需重试请重新生成发布单。`);
  }
  if (hasOtherActiveTarget(item, platform)) {
    fail('这篇内容还有另一个平台在发布中；先完成当前任务。');
  }

  if (status === 'started') {
    if (run.status !== 'queued') fail('只有待执行的发布单可以标记为开始执行。');
    run.status = 'publishing';
    run.updatedAt = meta.at;
    target.publishStatus = 'publishing';
    item.updatedAt = meta.at;
    return { runId, status: 'publishing', platform, itemId: item.id };
  }

  if (status === 'success') {
    if (payload.verified !== true) {
      fail('标记成功前必须先在平台页面核实作品已出现，并传 verified:true。无法核实请用 blocked。');
    }
    run.status = 'published';
    run.verified = true;
    run.postId = text(payload.postId, 200);
    run.postUrl = safeHttpUrl(payload.postUrl, 1000);
    run.note = multiline(payload.note, 2000);
    run.evidence = text(payload.evidence, 1000);
    run.finishedAt = meta.at;
    run.updatedAt = meta.at;
    target.publishStatus = 'published';
    target.postId = run.postId;
    target.postUrl = run.postUrl;
    target.publishedAt = meta.at;
    target.error = '';
    item.updatedAt = meta.at;
    syncItemPublishStatus(item, meta.at);
    return {
      runId,
      status: 'published',
      platform,
      itemId: item.id,
      itemStatus: item.status,
      postUrl: run.postUrl,
      postId: run.postId,
    };
  }

  // failed / blocked
  const reason = multiline(payload.note, 2000);
  if (!reason) fail('标记为失败或阻塞时必须说明原因（note）。');
  run.status = status === 'blocked' ? 'blocked' : 'failed';
  run.note = reason;
  run.evidence = text(payload.evidence, 1000);
  run.postUrl = safeHttpUrl(payload.postUrl, 1000);
  run.postId = text(payload.postId, 200);
  run.finishedAt = meta.at;
  run.updatedAt = meta.at;
  target.publishStatus = run.status;
  target.error = reason;
  item.updatedAt = meta.at;
  syncItemPublishStatus(item, meta.at);
  return {
    runId,
    status: run.status,
    platform,
    itemId: item.id,
    itemStatus: item.status,
    error: reason,
  };
}

function hasOtherActiveTarget(item, exceptPlatform) {
  return activeTargets(item).some((target) => target.platform !== exceptPlatform
    && (target.publishStatus === 'queued' || target.publishStatus === 'publishing'));
}

/* --------------------------------------------------------------- accounts */

function addAccount(state, payload, meta) {
  const platform = platformOrThrow(payload.platform);
  const name = text(payload.name, 60);
  if (!name) fail('账号名称不能为空。');
  if (state.accounts.some((account) => account.platform === platform && account.name === name)) {
    fail(`已经存在同名${PLATFORMS[platform].name}账号「${name}」。`);
  }
  const status = ACCOUNT_STATUSES.includes(payload.status) ? payload.status : 'pending';
  const visibility = payload.defaultVisibility === undefined ? 'private' : payload.defaultVisibility;
  if (!PLATFORMS[platform].visibility.includes(visibility)) {
    fail(`${PLATFORMS[platform].name}的默认可见范围不合法。`);
  }
  const browserProfile = text(payload.browserProfile, 80);
  const firefoxContainer = text(payload.firefoxContainer, 80);
  const browserMode = payload.browserMode === undefined
    ? (firefoxContainer ? 'firefox-container' : browserProfile ? 'profile' : 'unbound')
    : String(payload.browserMode);
  if (!BROWSER_MODES.includes(browserMode)) fail('浏览环境只能是 unbound、profile 或 firefox-container。');
  if (browserMode === 'firefox-container' && !firefoxContainer) fail('选择 Firefox 多账号容器时，需要填写容器名称。');
  if (browserMode === 'profile' && !browserProfile) fail('选择 Chrome/Edge 个人资料时，需要填写浏览器资料/窗口名称。');
  const account = {
    id: makeId('acc'),
    platform,
    name,
    handle: text(payload.handle, 80),
    browserMode,
    browserProfile,
    firefoxContainer,
    status,
    defaultVisibility: visibility,
    profileUrl: safeHttpUrl(payload.profileUrl, 500) || PLATFORMS[platform].creatorUrl,
    note: text(payload.note, 400),
    statusUpdatedAt: meta.at,
    createdAt: meta.at,
    updatedAt: meta.at,
  };
  state.accounts.push(account);
  return { accountId: account.id, account };
}

function updateAccount(state, payload, meta) {
  const account = findAccount(state, text(payload.id || payload.accountId, 80));
  if (!account) fail('账号不存在。');
  if (payload.name !== undefined) {
    const name = text(payload.name, 60);
    if (!name) fail('账号名称不能为空。');
    account.name = name;
  }
  if (payload.handle !== undefined) account.handle = text(payload.handle, 80);
  if (payload.browserMode !== undefined) {
    const mode = String(payload.browserMode);
    if (!BROWSER_MODES.includes(mode)) fail('浏览环境只能是 unbound、profile 或 firefox-container。');
    account.browserMode = mode;
  }
  if (payload.browserProfile !== undefined) account.browserProfile = text(payload.browserProfile, 80);
  if (payload.firefoxContainer !== undefined) account.firefoxContainer = text(payload.firefoxContainer, 80);
  if (payload.browserMode === undefined) {
    if (payload.firefoxContainer !== undefined && text(payload.firefoxContainer, 80)) account.browserMode = 'firefox-container';
    else if (payload.browserProfile !== undefined && text(payload.browserProfile, 80)) account.browserMode = 'profile';
  }
  if (account.browserMode === undefined) account.browserMode = 'unbound';
  if (account.browserMode === 'firefox-container' && !text(account.firefoxContainer, 80)) fail('选择 Firefox 多账号容器时，需要填写容器名称。');
  if (account.browserMode === 'profile' && !text(account.browserProfile, 80)) fail('选择 Chrome/Edge 个人资料时，需要填写浏览器资料/窗口名称。');
  if (payload.profileUrl !== undefined) account.profileUrl = safeHttpUrl(payload.profileUrl, 500) || PLATFORMS[account.platform].creatorUrl;
  if (payload.note !== undefined) account.note = text(payload.note, 400);
  if (payload.status !== undefined) {
    if (!ACCOUNT_STATUSES.includes(payload.status)) fail('账号状态只能是 pending、ready 或 expired。');
    if (account.status !== payload.status) {
      account.status = payload.status;
      account.statusUpdatedAt = meta.at;
    }
  }
  if (payload.defaultVisibility !== undefined) {
    if (!PLATFORMS[account.platform].visibility.includes(payload.defaultVisibility)) {
      fail(`${PLATFORMS[account.platform].name}的默认可见范围不合法。`);
    }
    account.defaultVisibility = payload.defaultVisibility;
  }
  account.updatedAt = meta.at;
  return { accountId: account.id, account };
}

/* ------------------------------------------------------------------ data */

function clearSamples(state, payload, meta) {
  const samples = state.items.filter((item) => item.sample === true);
  const active = samples.find((item) => hasActiveRun(item));
  if (active) fail(`示例内容《${active.title}》正在发布中，发布结束后才能清除示例数据。`);
  if (payload.confirm !== true) fail('清除示例数据需要 confirm:true。');
  state.items = state.items.filter((item) => item.sample !== true);
  return { removed: samples.length };
}

function writingPrompt(state, payload) {
  const item = itemOrThrow(state, payload.id || payload.itemId);
  const platformNames = (item.platforms || []).map((platform) => PLATFORMS[platform].name).join('、');
  return {
    itemId: item.id,
    prompt: [
      `【自媒体工作台 · 写作任务】`,
      `请先调用 smw_get 读取内容 id=${item.id} 的最新信息。`,
      `平台：${platformNames}；形式：${item.format === 'video' ? '视频' : '图文'}。`,
      item.notes ? `我的写作要求 / 备注：\n${item.notes}` : '我还没有填写写作要求；如果信息不足，先问我一个最关键的问题。',
      '',
      '请直接为这篇内容写（或改写）平台文案：',
      '- 工作标题（同时作为默认小红书标题）',
      '- 小红书标题（不超过 20 字）、小红书正文（不超过 1000 字）',
      '- 抖音文案（不超过 1000 字）',
      '- 3 到 6 个话题标签（不带 #）',
      '',
      '写完后调用 smw_update，只更新 title、titleXhs、body、captionDouyin、tags，不要改平台、素材、排期、备注和状态。语言自然、具体，不编造事实；最后用一两句话说明改了什么。',
    ].join('\n'),
  };
}

/* --------------------------------------------------------------- operations */

function skillPrompt(state, payload) {
  const item = itemOrThrow(state, payload.id || payload.itemId);
  const skill = String(payload.skill || '').trim();
  if (!['text-polish', 'aitoearn'].includes(skill)) {
    fail('不支持的创作技能；目前可选 text-polish（去 AI 味润色）或 aitoearn（扩写与素材）。');
  }
  if (item.status === 'published' || item.status === 'archived') {
    fail('已发布/已归档内容是只读的，不能直接用创作技能改写；请新建或恢复为草稿后再用。');
  }
  const platforms = (item.platforms || []).map((id) => PLATFORMS[id].name).join('、') || '当前选中的平台';
  if (skill === 'text-polish') {
    return {
      skill,
      prompt: [
        '【自媒体工作台 · 创作技能 · text-polish】',
        `请先加载 text-polish 技能，再调用 smw_get 读取内容 id=${item.id} 的最新信息。`,
        `目标平台：${platforms}。`,
        '请在不改变事实、数字和观点的前提下，对这篇内容做「去 AI 味」润色，按平台调整语气：小红书标题和正文自然、像真人分享；抖音文案短句、开头有钩子；脉脉动态更像职场社区的分享，克制、有观点。保留原文实质，不编造经历或数据，缺什么就用 [待补] 标注。',
        '只更新 title、titleXhs、body、captionDouyin、tags（只有确实需要时才动标签）；不要修改平台、素材、排期、备注、状态，也不要发布。写完调用 smw_update 保存，并用几句话说明你改了什么、哪里仍需我自己补。',
      ].join('\n'),
    };
  }
  return {
    skill,
    prompt: [
      '【自媒体工作台 · 创作技能 · aitoearn】',
      `请先加载 aitoearn 技能，再调用 smw_get 读取内容 id=${item.id} 的最新信息。目标平台：${platforms}。`,
      '这次只做创作辅助和推广素材，不做任何平台发布：先检查当前会话实际可用的 aitoearn MCP 工具及授权状态；没有 connected/授权时，告诉我怎么完成 OAuth 或连接，然后停止，不要编造工具调用或渠道账号。',
      '如果已授权：围绕这条内容生成更好的推广素材——可给出 2-3 个标题角度、扩写或改写更适合目标平台的文案、生成封面/配图或短视频等（按 aitoearn 里合适的子技能走）。任何会消耗积分、付费或需要额外授权/登录的操作，先告诉我会用哪个站点、大概做什么、会消耗多少积分，等我确认后再执行；只读或明确免费的步骤可先做。',
      '把适合的文案用 smw_update 只写回 title、titleXhs、body、captionDouyin、tags，不要改平台、素材以外的字段；素材如果返回了可访问的 http(s) URL 或下载到本机的绝对路径，可以加入 materials，看不到真实返回值就不要编造。不要改动内容的发布状态、排期、备注。',
      '绝对不要把这条内容在 aitoearn 里发布、定时、删除、改绑频道或授权新账号——发布只能回到自媒体工作台的 computer use 流程。没有实际生成/授权的部分如实说，不要把计划说成已完成。完成后用几句话总结拿到的文案/素材、使用了哪些工具、是否消耗积分，以及下一步建议。',
    ].join('\n'),
  };
}

function cancelPublish(state, payload, meta) {
  const item = itemOrThrow(state, payload.id || payload.itemId);
  const platform = platformOrThrow(payload.platform);
  const target = item.targets[platform];
  if (!target) fail(`这篇内容没有 ${PLATFORMS[platform].name} 平台目标。`);
  if (!['queued', 'publishing'].includes(target.publishStatus)) {
    fail('这个平台当前没有进行中的发布单，不需要解除。');
  }
  const run = (target.runs || []).find((entry) => entry.id === target.runId) || null;
  if (!run) fail('找不到当前发布单，无法解除；请刷新后重试。');
  const reason = multiline(payload.reason, 2000) || '用户在「数据」页之后手动解除卡住的发布单（尚未在平台页面确认是否已有作品）。';
  run.status = 'failed';
  run.note = reason;
  run.verified = false;
  run.finishedAt = meta.at;
  run.updatedAt = meta.at;
  target.publishStatus = 'failed';
  target.error = reason;
  item.updatedAt = meta.at;
  syncItemPublishStatus(item, meta.at);
  return { itemId: item.id, platform, runId: run.id, itemStatus: item.status };
}

function firefoxSetupPrompt(state, payload) {
  const wantedIds = Array.isArray(payload.accountIds)
    ? payload.accountIds.map((id) => text(id, 80)).filter(Boolean)
    : [];
  let accounts = (state.accounts || []).filter((account) => browserModeOf(account) === 'firefox-container');
  if (wantedIds.length) accounts = accounts.filter((account) => wantedIds.includes(account.id));
  if (!accounts.length) {
    fail('还没有绑定 Firefox 多账号容器的账号。请先在账号页把账号的「浏览环境」选为 Firefox 多账号容器，并填写容器名称。');
  }
  const rows = accounts.map((account) => {
    const platform = PLATFORMS[account.platform];
    return `- ${platform.name}「${account.name}」| 账号 id=${account.id} | 昵称=${account.handle || '未填'} | 容器名称=「${account.firefoxContainer || '未填'}」| 当前台账状态=${ACCOUNT_STATUS_LABEL[account.status]} | 登录后打开=${account.profileUrl || platform.creatorUrl}`;
  });
  return {
    prompt: [
      '【自媒体工作台 · Firefox 多账号容器准备】',
      '请用 DSH 内置 computer use（cua_run_code）在桌面 Firefox 中处理下面这些账号。只做准备容器、打开登录页、核对登录和回写状态；不要发布、编辑或删除作品，不要修改账号的浏览环境或昵称。',
      '',
      ...rows,
      '',
      '要做的事：',
      '1. 找到 Firefox 窗口。先确认 Firefox Multi-Account Containers 已安装并启用。如果 Firefox 未安装，停下汇报需要用户安装，不要擅自安装系统软件。',
      '2. 如果 Firefox 已安装但没有扩展：打开官方页面 https://addons.mozilla.org/firefox/addon/multi-account-containers/ ，核对发布者是 Mozilla 后通过页面按钮安装/启用；遇到用户确认、权限提示或登录要求时停下说明，不要安装其他扩展。',
      '3. 查看现有容器：对每个账号列出的容器名称（严格区分大小写），已存在就直接使用；不存在则通过扩展的容器管理界面新建同名容器。不要删除、重命名或修改其他容器；遇到同名但无法确认的情况停下说明。',
      '4. 对每个账号，用 Firefox 的容器菜单（Multi-Account Containers 工具栏或标签页右键菜单）选择对应容器并新建标签页，然后打开「登录后打开」地址。只用该容器标签页，不要用普通标签页或其他容器。',
      '5. 如果页面要求登录、扫码、短信验证或其他验证：保留该标签页，停止该账号的后续操作，让用户自己在这个容器里完成登录；不要输入或询问密码、验证码，不要切换、退出或登录其他账号。',
      '6. 如果对应容器里已能看到已登录的平台后台，并且页面显示的账号昵称与台账的「昵称」一致：调用 smw_account_update，只把该账号 status 改为 "ready"，note 写“Firefox 容器『名称』已登录，页面昵称匹配”。如果昵称不一致、占位或无法辨认，不要改 status，说明需要用户核对。',
      '7. 最后用几句话汇报：扩展是否已就绪、哪些容器已存在或新建、哪些账号已登录并回写为 ready、哪些账号需要用户手动登录或核对。不要编造登录成功。',
    ].join('\n'),
  };
}

function loginCheckPrompt(state, payload) {
  let accounts = state.accounts || [];
  const accountId = text(payload.accountId || payload.id, 80);
  if (accountId) {
    const one = findAccount(state, accountId);
    if (!one) fail('账号不存在。');
    accounts = [one];
  }
  if (!accounts.length) fail('还没有账号，先在账号页添加一个账号。');
  const rows = accounts.map((account) => {
    const platform = PLATFORMS[account.platform];
    return `- ${platform.name}「${account.name}」| 账号 id=${account.id} | 昵称=${account.handle || '未填'} | 当前台账状态=${ACCOUNT_STATUS_LABEL[account.status]} | 浏览环境=${browserEnvironmentLabel(account)} | 检查地址=${platform.creatorUrl}`;
  });
  return {
    prompt: [
      '【自媒体工作台 · 登录状态检查】',
      '请用 DSH 内置 computer use（cua_run_code）按每个账号的「浏览环境」只读检查下面这些账号是否仍处于登录状态。只打开平台的创作者中心 / 后台页面；不要发布、修改资料或设置，不要输入或询问密码、验证码，不要使用私有 API。绑定 Chrome/Edge 个人资料时只检查对应资料窗口；绑定 Firefox 多账号容器时，只在 Firefox 对应容器的标签页里打开平台（用 Firefox Multi-Account Containers 的容器菜单或 Firefox 原生容器），并核对页面显示的账号昵称。找不到对应窗口/容器或不匹配就报无法确认，不要切换其他账号。',
      '',
      ...rows,
      '',
      '判断与回写：',
      '1. 能看到平台的创作者后台（例如发布入口、笔记管理 / 内容管理、账号昵称）就是已登录；如果被跳转到登录、注册、扫码或短信验证码页，就是未登录。',
      '2. 对每个账号调用 smw_account_update，只改 status：已登录传 "ready"，被登录页拦住传 "expired"。在 note 里写一句看到的依据，例如「登录检查：创作服务平台可见」。不要改账号名称、链接或其它字段。',
      '3. 如果只是后台里的二次验证 / 安全校验 / 滑块，或者页面打不开、无法辨认，就不要猜，不要改 status；最后说明卡在哪里。',
      '4. 最后用一两句话汇报每个账号：已登录、需要重新登录、或无法确认。',
    ].join('\n'),
  };
}

/* -------------------------------------------------------------- monitoring */

function monitorReport(state, payload, meta) {
  const item = itemOrThrow(state, payload.id || payload.itemId);
  const platform = platformOrThrow(payload.platform);
  const target = item.targets[platform];
  if (!target) fail(`这篇内容没有 ${PLATFORMS[platform].name} 平台目标。`);
  const wantsModeration = payload.state !== undefined || payload.moderationState !== undefined;
  const hasMetrics = payload.metrics !== undefined && payload.metrics !== null;
  if (!wantsModeration && !hasMetrics) {
    fail('至少提供平台状态 state（如 reviewing/live/private/rejected/removed）或 metrics 数据指标。');
  }
  if (target.publishStatus !== 'published') {
    fail('只有已发布成功的平台目标才能记录平台页面状态和数据。');
  }
  if (wantsModeration) {
    const stateValue = String(payload.state !== undefined ? payload.state : payload.moderationState).trim();
    if (!MODERATION_STATES.includes(stateValue)) {
      fail(`平台状态只能是：${MODERATION_STATES.join(' / ')}。`);
    }
    target.moderation = {
      state: stateValue,
      note: text(payload.note, 300) || text(payload.moderationNote, 300),
      checkedAt: meta.at,
      evidence: text(payload.evidence, 1000),
    };
  }
  if (hasMetrics) {
    if (typeof payload.metrics !== 'object' || Array.isArray(payload.metrics)) fail('metrics 必须是对象。');
    const snapshot = { capturedAt: meta.at, note: text(payload.metrics.note, 300) };
    let count = 0;
    for (const key of METRIC_KEYS) {
      const value = payload.metrics[key];
      if (value === undefined || value === null || value === '') {
        snapshot[key] = null;
        continue;
      }
      const number = Number(value);
      if (!Number.isFinite(number) || number < 0) fail(`指标 ${key} 必须是非负数字。`);
      snapshot[key] = Math.round(number);
      count += 1;
    }
    if (!count) fail('metrics 里至少要有一个数值，例如 views、likes、comments、favorites、shares、followers 或 messages。');
    target.metrics = snapshot;
    target.metricsHistory = [...(target.metricsHistory || []), snapshot].slice(-30);
  }
  item.updatedAt = meta.at;
  return {
    itemId: item.id,
    platform,
    moderationState: target.moderation ? target.moderation.state : 'unknown',
    moderationLabel: MODERATION_LABEL[target.moderation ? target.moderation.state : 'unknown'] || '未知',
    metrics: target.metrics || null,
  };
}

function inboxReport(state, payload, meta) {
  const accountId = String(payload.accountId || payload.account || '').trim();
  const account = (state.accounts || []).find((row) => row.id === accountId);
  if (!account) fail('找不到这个账号；请先用 smw_list resource=accounts 获取 accountId。');
  if (!payload.metrics || typeof payload.metrics !== 'object' || Array.isArray(payload.metrics)) {
    fail('请传 metrics 对象，里面至少放一个页面实际看到的私信数字：unread、newToday 或 conversations。');
  }
  const snapshot = {
    capturedAt: meta.at,
    unread: null,
    newToday: null,
    conversations: null,
    note: text(payload.metrics.note !== undefined ? payload.metrics.note : payload.note, 300),
    evidence: text(payload.evidence, 1000),
  };
  let count = 0;
  for (const key of INBOX_KEYS) {
    const value = payload.metrics[key];
    if (value === undefined || value === null || value === '') continue;
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) fail(`私信指标 ${key} 必须是非负数字。`);
    snapshot[key] = Math.round(number);
    count += 1;
  }
  if (!count) fail('metrics 里至少要有一个数值：unread、newToday 或 conversations；只填页面实际看到的，不要估算。');
  account.inbox = snapshot;
  account.inboxHistory = [...(account.inboxHistory || []), snapshot].slice(-30);
  return { accountId: account.id, platform: account.platform, accountName: account.name, inbox: snapshot };
}

function inboxPrompt(state, payload) {
  const platformFilter = payload.platform ? platformOrThrow(payload.platform) : null;
  const accounts = (state.accounts || []).filter((account) => account.status === 'ready' && (!platformFilter || account.platform === platformFilter));
  if (!accounts.length) fail('还没有「已登录可用」的账号；请先到账号页确认登录状态。');
  const rows = accounts.map((account) => {
    const inbox = account.inbox || null;
    const previous = inbox
      ? `上次私信快照=${inbox.capturedAt || '时间未知'}（未读 ${inbox.unread ?? '—'} / 今日新增 ${inbox.newToday ?? '—'} / 会话总数 ${inbox.conversations ?? '—'}）`
      : '上次私信快照=从未';
    return [
      `- ${PLATFORMS[account.platform].name}账号「${account.name}」`,
      `  accountId=${account.id} | platform=${account.platform} | 浏览环境=${browserEnvironmentLabel(account)} | ${previous}`,
    ].join('\n');
  });
  return {
    prompt: [
      '【自媒体工作台 · 私信数据巡检】',
      '请只读查看下面这些账号的私信/消息中心页面，读取页面显示的数量。不要打开具体聊天、不要读取私信内容，也不要发送、回复、删除、拉黑或标记已读。使用 DSH 内置 computer use（cua_run_code），按每个账号的「浏览环境」操作对应的 Chrome/Edge 资料窗口或 Firefox 多账号容器；绑定 Firefox 容器时必须在对应容器标签页中打开页面。找不到对应窗口/容器就停下说明卡点，不要借用其他账号的已登录页面。',
      '',
      ...rows,
      '',
      '要做的事：',
      '1. 依次打开各平台的消息/私信入口（小红书：创作服务平台或主站的消息/私信入口；抖音：创作者中心或抖音网页的消息/私信入口；脉脉：社区顶部「聊天」）。只停留在消息列表/通知数量页面。如果登录失效、出现验证码、风控页或页面无法识别，就停下说明卡在哪一步，不要绕过，不要输入或询问密码/验证码，也不要改用私有 API 或外部脚本。',
      '2. 只读取页面实际显示的数字：unread（未读消息/未读会话数）、newToday（今日新增私信/会话，只有页面明确标注“今日”时才填）、conversations（会话总数，只有页面明确看到才填）。看不到或显示“—”的字段留空，不要点开聊天、不要估算。',
      '3. 对每个账号调用 smw_inbox_report：{ accountId, metrics: { unread?, newToday?, conversations?, note }, evidence? }。只有至少一个页面数字时才调用；note 写清页面来源和口径（例如“消息页显示未读 3；不进入会话”）。',
      '4. 这些是账号级私信数量；不要把它们拆到某一条作品。若某作品页面明确展示了属于该作品的私信/咨询数量，请在常规发布监控中用 smw_monitor_report 的 messages 字段单独记录。',
      '5. 最后用一两句话汇报每个账号读到的数字（或为什么没读到）、是否已回写；不要编造。',
    ].join('\n'),
  };
}

function trackingPrompt(state, payload) {
  const options = payload && payload.platform ? { platform: payload.platform } : {};
  const parts = [];
  const errors = [];
  try { parts.push(monitorPrompt(state, options).prompt); } catch (err) { errors.push(String((err && err.message) || err)); }
  try { parts.push(inboxPrompt(state, options).prompt); } catch (err) { errors.push(String((err && err.message) || err)); }
  if (!parts.length) fail(errors[0] || '还没有可以刷新的已发布作品或已登录可用账号。');
  return {
    prompt: [
      '【自媒体工作台 · 一键刷新数据】',
      '请按顺序完成下面的只读巡检：先刷新每条作品的阅读 / 评论数据，再刷新账号级私信数量。两个任务都只读查看平台页面、只回写实际看到的数字，不要修改或发布任何内容；如登录失效、验证码、风控或页面无法识别，就停下说明卡点，不要估算。',
      '',
      ...parts,
    ].join('\n\n'),
  };
}

function monitorPrompt(state, payload) {
  const platformFilter = payload.platform ? platformOrThrow(payload.platform) : null;
  const rows = [];
  for (const item of state.items || []) {
    for (const target of activeTargets(item)) {
      if (platformFilter && target.platform !== platformFilter) continue;
      if (target.publishStatus !== 'published') continue;
      const account = state.accounts.find((row) => row.id === target.accountId);
      const mod = target.moderation || { state: 'unknown', checkedAt: null };
      const metricsAt = target.metrics ? target.metrics.capturedAt : null;
      rows.push([
        `- ${PLATFORMS[target.platform].name}：《${item.title}》`,
        `  内容 id=${item.id} | 平台=${target.platform} | 账号=${account ? account.name : '未绑定'} | 浏览环境=${account ? browserEnvironmentLabel(account) : '未绑定'}`,
        `  发布单=${target.runId || '无'} | 可见范围=${VISIBILITY_LABEL[target.visibility] || target.visibility}`,
        `  当前记录的平台状态=${MODERATION_LABEL[mod.state] || mod.state}（上次核实 ${mod.checkedAt || '从未'}）`,
        `  上次数据快照=${metricsAt || '从未'}`,
        target.postUrl ? `  作品链接=${target.postUrl}` : '',
      ].filter(Boolean).join('\n'));
    }
  }
  if (!rows.length) fail('还没有已发布成功的平台目标，暂时没有可刷新的平台数据。');
  return {
    prompt: [
      '【自媒体工作台 · 发布监控任务】',
      '请帮我检查下面这些已发布目标在平台页面上的当前状态和数据。只读查看，使用 DSH 内置 computer use（cua_run_code），按每条目标所属账号的「浏览环境」操作对应的 Chrome/Edge 资料窗口或 Firefox 多账号容器；绑定 Firefox 容器时必须在对应容器标签页中打开页面。找不到对应窗口/容器就停下说明卡点，不要用其他账号的已登录页面读取。',
      '',
      ...rows,
      '',
      '要做的事：',
      '1. 打开对应平台的作品管理页（小红书：创作服务平台 → 笔记管理；抖音：创作者中心 → 内容管理；脉脉：社区首页 → 自己的主页 / 动态列表里找到刚发的动态）。如果登录失效、出现验证码、风控页或页面无法识别，就停下说明卡在哪一步，不要绕过，不要输入或询问密码/验证码，也不要动用私有 API 或外部脚本。',
      '2. 只针对上面列出的目标，按标题、发布时间、封面、可见范围在列表中核找到对应作品。不要修改、删除、重新发布任何内容，也不要操作其他作品。',
      '3. 读取作品在页面当前显示的状态和可见范围（比如 审核中、已发布、仅自己可见、未通过、已删除等）。用 smw_monitor_report 回写：id、platform、state、note、可选 evidence。state 只能取 reviewing（审核中）、live（已发布/公开）、private（已发布/私密）、rejected（未通过）、removed（已删除/下架）、unknown（无法判断）。',
      '4. 如果作品页面或列表显示了数据，只读取实际可见的数字：views（观看/浏览/播放）、comments（评论）、likes（点赞/赞）、favorites（收藏）、shares（分享）、followers（涨粉）、messages（仅当页面明确把私信/咨询数量归属到这条作品时才填）。调用 smw_monitor_report 时传 metrics 对象，可只传页面看到的字段；看不到或显示“—”的字段不要填、不要估算。账号级的私信总数不要填进某条作品，另由私信数据巡检用 smw_inbox_report 记录。',
      '5. 每条目标可分别调用 smw_monitor_report（参数：{ id, platform, state, note, metrics, evidence }）。如果你一次看到多条作品，就对每条各调用一次。不要用 smw_update 改文案，也不要改发布记录——只记录平台页面观察到的状态和数据。',
      '6. 最后用一两句话汇报：每条目标核实到的平台状态、读取到的数据（或为什么没有数据）、以及是否已回写。如果某平台未登录或无法核实，直接说明，不要编造数字。',
    ].join('\n'),
  };
}

/* ----------------------------------------------------------------- router */

export const ACTIONS = {
  create_item: createItem,
  create_article_drafts: createArticleDrafts,
  update_item: updateItem,
  restore_revision: restoreRevision,
  transition: transitionItem,
  begin_publish: beginPublish,
  publish_prompt: publishPrompt,
  publish_report: publishReport,
  account_add: addAccount,
  account_update: updateAccount,
  clear_samples: clearSamples,
  writing_prompt: writingPrompt,
  monitor_report: monitorReport,
  monitor_prompt: monitorPrompt,
  inbox_report: inboxReport,
  inbox_prompt: inboxPrompt,
  tracking_prompt: trackingPrompt,
  skill_prompt: skillPrompt,
  cancel_publish: cancelPublish,
  login_check_prompt: loginCheckPrompt,
  firefox_setup_prompt: firefoxSetupPrompt,
};

export function performAction(state, action, payload, meta) {
  const handler = ACTIONS[action];
  if (typeof handler !== 'function') fail(`未知操作：${String(action)}`);
  return handler(state, payload || {}, meta);
}

/** Run one action against the shared store. UI routes and DSH tools both call this. */
export function runAction(action, payload = {}, options = {}) {
  const meta = {
    at: new Date().toISOString(),
    actor: text(options.actor || payload.actor, 40) || '我',
  };
  return mutateState((state) => performAction(state, action, payload, meta));
}

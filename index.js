/**
 * Host half of the personal self-media workbench.
 *
 *   GET  /selfmedia-workbench/state   → the shared state
 *   POST /selfmedia-workbench/action  → one action from actions.js
 *   POST /selfmedia-workbench/write   → AI copywriting with the DSH model route
 *   POST /selfmedia-workbench/article-generate → read an article URL and create platform drafts with images
 *
 * The same state and actions feed the sidebar UI and the smw_* DSH tools.
 * Nothing here talks to Xiaohongshu or Douyin directly: publishing is handed
 * to the current session as a computer-use runbook.
 */
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { loadState, stats } from './store.js';
import { runAction } from './actions.js';
import { createTools } from './tools.js';
import { writeCopy, writeArticleCopy } from './writing.js';
import { fetchArticle } from './article.js';
import { publicImageSettings, updateImageSettings, getImageSettings, imageReady } from './settings.js';
import { GENERATED_DIR, generateImage, testImageConnection } from './imagegen.js';

export const inject = ['webServer'];

const ROUTE = '/selfmedia-workbench';
const STATE_ROUTE = `${ROUTE}/state`;
const ACTION_ROUTE = `${ROUTE}/action`;
const WRITE_ROUTE = `${ROUTE}/write`;
const ARTICLE_ROUTE = `${ROUTE}/article-generate`;
const IMAGE_SETTINGS_ROUTE = `${ROUTE}/image-settings`;
const IMAGE_GENERATE_ROUTE = `${ROUTE}/image-generate`;
const IMAGE_TEST_ROUTE = `${ROUTE}/image-test`;
const MEDIA_ROUTE = `${ROUTE}/media`;
const BODY_LIMIT = 256 * 1024;

const PROMPT = [
  '个人自媒体工作台（小红书、抖音和脉脉）在左侧导航「自媒体工作台（个人版）」，点击后是整页工作台，页面顶部为 看板（含发布状态、数据监控与互动追踪） / 内容 / 发布 / 账号。没有团队和审核流程，个人确认即可。',
  '用户要写文案时：可以直接在页面内容编辑里用「AI 写文案」，也可以由你用 smw_create / smw_update 把文案写进工作台；写之前先 smw_get 看标题和备注要求，写完只改文案与标签，不改平台、素材、排期。',
  '内容页的「从文章链接生成」由工作台读取公开文章、让默认模型按所选平台各自改写并生成配图，保存为每个平台一条草稿；这些只是草稿，不要自动发布。它只支持公开 HTML，遇到登录、验证码、付费墙或抓取失败时应提示用户换公开链接或手动复制正文，不要绕过限制。',
  '用户要润色/去 AI 味时加载 text-polish 技能，按平台改写但保留事实；用户要用专业内容运营工具扩写、出图/出视频时加载 aitoearn 技能。工作台详情页的「创作技能」按钮会发来这两类任务：只用技能辅助创作并写回工作台，绝不能让它代替用户发布、定时发布、删除内容或授权账号；AItoEarn 需要 OAuth/未连接时如实告知，消耗积分、付费或额外授权的步骤先征得用户确认。',
  '用户要生成封面或配图时：DeepSeek 默认文本模型不能生图。引导用户在工作台右上角的图片模型设置（或内容编辑页的「填写生图模型」）配置；弹窗内置一键渠道：火山方舟 Seedream（Base URL https://ark.cn-beijing.volces.com/api/v3，填 Model ID 或 Endpoint ID，不是系列名 seedream）、阿里云百炼 Qwen-Image、智谱 GLM-Image、硅基流动 Kolors/Qwen、OpenAI 官方、自定义 OpenAI 兼容。选渠道会自动填好地址、默认模型和推荐尺寸，通常只需补 API Key；不同渠道的尺寸、水印和 Key 规则不同，以页面提示和渠道文档为准。设置弹窗的「测试连接」会真实发一次小图请求验证，可能消耗额度。密钥只保存在本机，不要把 API Key 写进对话、内容或发布单。设置好后，内容编辑页可用「AI 生成配图」；生成图会显示缩略图并可直接点开大图和预览，也能在素材列表中预览和查看。',
  '用户说发布、发帖或安排发布时：先用 smw_list/smw_get 查看内容和账号状态；草稿先标记为待发布（页面按钮或 smw_transition mark_ready），再用 smw_begin_publish 生成发布单。账号台账支持 browserMode（unbound / profile / firefox-container）搭配 browserProfile 或 firefoxContainer；同一平台多账号时，先按发布单确认对应 Chrome/Edge 个人资料窗口或 Firefox 多账号容器，再核对页面显示的账号昵称，找不到或不匹配就停下并报 blocked，不要退出或切换其他账号。',
  '账号页的「准备 Firefox 容器」会发来 firefox_setup_prompt：按提示检查 Firefox Multi-Account Containers 扩展、创建同名容器并在对应容器标签页打开登录页。首次登录、扫码和验证码必须由用户手动完成，不得代填或绕过；确认页面账号昵称与台账一致后才把该账号 status 改为 ready。',
  '脉脉网页端发布：在桌面 Chrome 打开 maimai.cn 并确认登录；社区首页顶部的发动态编辑框里，标题选填最多 20 字、正文最多 1000 字，可上传图片/视频、添加话题。脉脉社区动态页没有「仅自己可见」选项，只能公开发布，必须先得到用户明确同意再发。发布前点开「发布设置」，按实际内容选择创作声明（内容含 AI 生成/辅助创作时应选「含AI辅助创作」），不要随意切换匿名或身份设置。点「发动态」后在自己的主页/动态列表核实作品出现，再回写 smw_publish_report。',
  '拿到发布单后必须用 DSH 内置 computer use（cua_run_code）在桌面浏览器里按发布单操作，完成后用 smw_publish_report 回写；只有 platform 页面核实作品出现才能报 success，遇到登录失效、验证码、风控或页面不可识别就停下并报 blocked/failed，不要绕过，不要保存或询问密码。',
  '发布只针对用户指定的那一条内容和一个平台，不重复点击发布，不改动无关窗口；发布单里的「仅自己可见」等可见范围要严格遵守。',
  '用户问发布状态或数据时：先用 smw_list resource=monitor 看已记录的平台状态、数据快照和需要关注项；要刷新时，用 computer use 只读查看桌面浏览器里对应平台创作中心的作品管理页，把页面实际显示的状态和数字用 smw_monitor_report 回写。只填看到的数字，看不到就不要填、不要估算；只读查看，不修改或删除作品；登录失效、验证码或风控就停下说明卡点。',
  '用户问私信数据、消息数或要刷新私信时：先看 smw_list resource=monitor 里的 inboxes / inboxTotals；刷新时只用 computer use 只读查看各平台消息/私信中心页面显示的数量，不打开具体聊天、不读取私信内容、不发送/回复/标记已读；把未读 unread、今日新增 newToday、会话总数 conversations 用 smw_inbox_report 按 accountId 回写，只填页面实际看到的数字，看不到就不填。私信按账号统计，不要把它拆到某一条作品；只有作品页明确显示归属该作品的私信/咨询数时，才用 smw_monitor_report 的 messages 字段记录。',
  '看板下方「互动追踪」里的「一键刷新数据」会发来 tracking_prompt，里面合并了阅读/评论和私信两项只读巡检：按顺序完成，作品数据用 smw_monitor_report（含 views、comments，可选 messages），账号私信数量用 smw_inbox_report 回写，不要漏掉其中一项。',
  '用户说「清掉示例」时才调用 smw_clear_samples，并且必须传 confirm:true。',
].join('');

function getService(ctx, name) {
  try {
    return typeof ctx.get === 'function' ? ctx.get(name) : undefined;
  } catch (err) {
    return undefined;
  }
}

function writeHead(res, status) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
}

function sendJson(res, status, value) {
  try {
    writeHead(res, status);
    res.end(JSON.stringify(value));
  } catch (err) {
    try { res.destroy(); } catch (err2) { /* already closed */ }
  }
}

function fail(res, status, message, code) {
  sendJson(res, status, { ok: false, error: message, code: code || 'error' });
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleState(ctx, req, res) {
  if (req.method === 'OPTIONS') {
    writeHead(res, 204);
    res.end();
    return;
  }
  if (req.method !== 'GET') {
    fail(res, 405, '只支持 GET 或 POST。', 'method');
    return;
  }
  const state = loadState();
  sendJson(res, 200, { ok: true, state, stats: stats(state) });
}

async function handleAction(ctx, req, res) {
  if (req.method === 'OPTIONS') {
    writeHead(res, 204);
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    fail(res, 405, '只支持 POST。', 'method');
    return;
  }
  let payload;
  try {
    const raw = await readBody(req, BODY_LIMIT);
    payload = raw ? JSON.parse(raw) : {};
  } catch (err) {
    fail(res, 400, '请求不是有效的 JSON。', 'bad-json');
    return;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    fail(res, 400, '请求必须是 JSON 对象。', 'bad-json');
    return;
  }
  const action = typeof payload.action === 'string' ? payload.action.trim() : '';
  if (!action) {
    fail(res, 400, '缺少 action。', 'missing-action');
    return;
  }
  try {
    const { state, result } = runAction(action, payload, { actor: payload.actor });
    sendJson(res, 200, { ok: true, state, result, stats: stats(state) });
  } catch (err) {
    fail(res, 400, String((err && err.message) || err), 'action-failed');
  }
}

async function handleWrite(ctx, req, res) {
  if (req.method === 'OPTIONS') {
    writeHead(res, 204);
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    fail(res, 405, '只支持 POST。', 'method');
    return;
  }
  let payload;
  try {
    const raw = await readBody(req, BODY_LIMIT);
    payload = raw ? JSON.parse(raw) : {};
  } catch (err) {
    fail(res, 400, '请求不是有效的 JSON。', 'bad-json');
    return;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    fail(res, 400, '请求必须是 JSON 对象。', 'bad-json');
    return;
  }
  try {
    const result = await writeCopy(ctx, payload);
    sendJson(res, 200, { ok: true, result });
  } catch (err) {
    // Keep model failures inline-friendly for the editor instead of a page error.
    sendJson(res, 200, { ok: false, error: String((err && err.message) || err), code: 'write-failed' });
  }
}

async function handleArticleGenerate(ctx, req, res) {
  if (req.method === 'OPTIONS') {
    writeHead(res, 204);
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    fail(res, 405, '只支持 POST。', 'method');
    return;
  }
  let payload;
  try {
    const raw = await readBody(req, BODY_LIMIT);
    payload = raw ? JSON.parse(raw) : {};
  } catch (err) {
    fail(res, 400, '请求不是有效的 JSON。', 'bad-json');
    return;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    fail(res, 400, '请求必须是 JSON 对象。', 'bad-json');
    return;
  }
  try {
    const article = await fetchArticle(payload.url || payload.articleUrl || payload.link);
    const copy = await writeArticleCopy(ctx, article, payload);
    const requested = copy.requestedPlatforms || [];
    let canGenerateImages = false;
    try { canGenerateImages = imageReady(getImageSettings()); } catch (err) { canGenerateImages = false; }
    const warnings = [...(copy.warnings || [])];
    const brief = String(payload.brief || payload.notes || '').trim().slice(0, 2000);
    const drafts = [];
    const draftMeta = [];
    for (const platform of requested) {
      const pkg = copy.packages && copy.packages[platform];
      if (!pkg) continue;
      const platformName = platform === 'xhs' ? '小红书' : platform === 'douyin' ? '抖音' : '脉脉';
      let image = null;
      let imageError = '';
      if (canGenerateImages) {
        try {
          image = await generateImage({
            prompt: `${pkg.imagePrompt || `${pkg.workTitle || copy.articleTitle} 主题配图`}\n\n用途：${platformName}内容配图或封面。画面干净，不要出现文字、数字、logo、水印或 UI 截图。`,
            title: pkg.workTitle || copy.articleTitle,
            notes: '',
          });
        } catch (err) {
          imageError = String((err && err.message) || err);
          warnings.push(`${platformName}配图生成失败：${imageError}`);
        }
      }
      const notesLines = [
        `来源文章：${article.title || '未命名文章'}`,
        `来源链接：${article.url}`,
        pkg.imagePrompt ? `配图提示词：${pkg.imagePrompt}` : '',
        image ? '' : (imageError ? '本次配图生成失败，可在编辑页重新生成。' : '本次未生成配图（未配置生图模型），配置后可点「AI 生成配图」。'),
        imageError ? `失败原因：${imageError}` : '',
        brief ? `补充要求：${brief}` : '',
      ].filter(Boolean).join('\n');
      const base = {
        title: pkg.workTitle || copy.articleTitle || '文章拆解',
        tags: pkg.tags || [],
        platforms: [platform],
        format: 'note',
        materials: image ? [image.path] : [],
        notes: notesLines,
      };
      let draft;
      if (platform === 'xhs') {
        draft = { ...base, titleXhs: pkg.title || pkg.workTitle || '', body: pkg.body };
      } else if (platform === 'douyin') {
        draft = { ...base, titleXhs: '', body: pkg.caption, captionDouyin: pkg.caption };
      } else {
        draft = { ...base, titleXhs: pkg.title || pkg.workTitle || '', body: pkg.body };
      }
      drafts.push(draft);
      draftMeta.push({
        platform,
        title: draft.title,
        hasImage: Boolean(image),
        imagePath: image ? image.path : '',
        warning: imageError || null,
      });
    }
    if (!drafts.length) throw new Error('模型没有返回可用的平台文案，请重试。');
    if (!canGenerateImages) {
      warnings.push('还没有配置生图模型：本次只生成了文案和配图提示词，配图未生成。配置模型后可在草稿编辑页点「AI 生成配图」补图。');
    }
    const { state, result: created } = runAction('create_article_drafts', { drafts }, { actor: payload.actor });
    const byPlatform = new Map((created.drafts || []).map((entry) => [entry.platform, entry]));
    const finalDrafts = draftMeta.map((entry) => ({
      ...entry,
      itemId: byPlatform.get(entry.platform) ? byPlatform.get(entry.platform).itemId : null,
    }));
    sendJson(res, 200, {
      ok: true,
      state,
      stats: stats(state),
      result: {
        article: {
          url: article.url,
          title: article.title,
          siteName: article.siteName,
          charCount: article.charCount,
        },
        model: copy.model,
        provider: copy.provider,
        imageReady: canGenerateImages,
        drafts: finalDrafts,
        warnings,
      },
    });
  } catch (err) {
    sendJson(res, 200, { ok: false, error: String((err && err.message) || err), code: 'article-generate' });
  }
}

async function handleImageSettings(ctx, req, res) {
  if (req.method === 'OPTIONS') {
    writeHead(res, 204);
    res.end();
    return;
  }
  if (req.method === 'GET') {
    sendJson(res, 200, { ok: true, image: publicImageSettings() });
    return;
  }
  if (req.method !== 'POST') {
    fail(res, 405, '只支持 GET 或 POST。', 'method');
    return;
  }
  let payload;
  try {
    const raw = await readBody(req, BODY_LIMIT);
    payload = raw ? JSON.parse(raw) : {};
  } catch (err) {
    fail(res, 400, '请求不是有效的 JSON。', 'bad-json');
    return;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    fail(res, 400, '请求必须是 JSON 对象。', 'bad-json');
    return;
  }
  try {
    sendJson(res, 200, { ok: true, image: updateImageSettings(payload) });
  } catch (err) {
    fail(res, 400, String((err && err.message) || err), 'image-settings');
  }
}

async function handleImageGenerate(ctx, req, res) {
  if (req.method === 'OPTIONS') {
    writeHead(res, 204);
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    fail(res, 405, '只支持 POST。', 'method');
    return;
  }
  let payload;
  try {
    const raw = await readBody(req, BODY_LIMIT);
    payload = raw ? JSON.parse(raw) : {};
  } catch (err) {
    fail(res, 400, '请求不是有效的 JSON。', 'bad-json');
    return;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    fail(res, 400, '请求必须是 JSON 对象。', 'bad-json');
    return;
  }
  try {
    const result = await generateImage(payload);
    sendJson(res, 200, { ok: true, result });
  } catch (err) {
    // Upstream image service errors are shown inline in the editor.
    sendJson(res, 200, { ok: false, error: String((err && err.message) || err), code: 'image-generate' });
  }
}

async function handleImageTest(ctx, req, res) {
  if (req.method === 'OPTIONS') {
    writeHead(res, 204);
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    fail(res, 405, '只支持 POST。', 'method');
    return;
  }
  let payload;
  try {
    const raw = await readBody(req, BODY_LIMIT);
    payload = raw ? JSON.parse(raw) : {};
  } catch (err) {
    fail(res, 400, '请求不是有效的 JSON。', 'bad-json');
    return;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    fail(res, 400, '请求必须是 JSON 对象。', 'bad-json');
    return;
  }
  try {
    const result = await testImageConnection(payload);
    sendJson(res, 200, { ok: true, result });
  } catch (err) {
    // Connectivity/auth/model errors are shown inline in the settings dialog.
    sendJson(res, 200, { ok: false, error: String((err && err.message) || err), code: 'image-test' });
  }
}

const PREVIEW_MIMES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
};

function isPathInside(root, target) {
  const prefix = root.endsWith(sep) ? root : root + sep;
  return target === root || target.startsWith(prefix);
}

function resolvePreviewFile(requested) {
  if (!requested || requested.length > 4096) return null;
  let real;
  let stat;
  try {
    real = realpathSync(resolve(requested));
    stat = statSync(real);
  } catch (err) {
    return null;
  }
  if (!stat.isFile() || stat.size <= 0 || stat.size > 25 * 1024 * 1024) return null;
  const mime = PREVIEW_MIMES[extname(real).toLowerCase()];
  if (!mime) return null;
  const fold = process.platform === 'win32' ? (value) => value.toLowerCase() : (value) => value;
  let allowed = false;
  try {
    if (isPathInside(fold(realpathSync(GENERATED_DIR)), fold(real))) allowed = true;
  } catch (err) { /* generated directory may not exist yet */ }
  if (!allowed) {
    let state = null;
    try { state = loadState(); } catch (err) { state = null; }
    for (const item of (state && state.items) || []) {
      for (const material of item.materials || []) {
        if (!material || typeof material.path !== 'string' || /^https?:\/\//i.test(material.path)) continue;
        try {
          if (fold(realpathSync(resolve(material.path))) === fold(real)) { allowed = true; break; }
        } catch (err) { /* missing material file: skip */ }
      }
      if (allowed) break;
    }
  }
  if (!allowed) return null;
  return { real, mime, size: stat.size };
}

async function handleMedia(ctx, req, res) {
  if (req.method === 'OPTIONS') {
    writeHead(res, 204);
    res.end();
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    fail(res, 405, '只支持 GET 或 HEAD。', 'method');
    return;
  }
  let url;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch (err) {
    fail(res, 400, '请求地址无效。', 'bad-url');
    return;
  }
  const info = resolvePreviewFile(url.searchParams.get('path') || '');
  if (!info) {
    fail(res, 404, '素材不存在或不允许预览；新填的本地路径请保存内容后再预览。', 'media');
    return;
  }
  let data;
  try {
    data = readFileSync(info.real);
  } catch (err) {
    fail(res, 404, '素材文件读取失败。', 'media');
    return;
  }
  try {
    res.writeHead(200, {
      'Content-Type': info.mime,
      'Content-Length': String(data.length),
      'Cache-Control': 'private, max-age=60',
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (err) {
    try { res.destroy(); } catch (err2) { /* already closed */ }
  }
}

function registerRoute(ctx, server, path, handler) {
  try {
    ctx.effect(() => server.register({
      kind: 'exact',
      path,
      // DSH 0.3 carrier gate: Host/Origin + the caller's DSH credential are
      // checked by Connection before this handler runs (the default; explicit
      // here so the security contract is visible).
      auth: 'required',
      handler: (req, res) => {
        handler(ctx, req, res).catch((err) => fail(res, 500, String((err && err.message) || err), 'internal'));
      },
    }));
  } catch (err) {
    try { console.warn('[selfmedia-workbench] route registration failed', path, err); } catch (err2) { /* no console */ }
  }
}

function registerTools(ctx) {
  const tools = getService(ctx, 'tools');
  if (!tools || typeof tools.register !== 'function') return;
  let definitions;
  try {
    definitions = createTools();
  } catch (err) {
    try { console.warn('[selfmedia-workbench] tool definitions failed', err); } catch (err2) { /* no console */ }
    return;
  }
  for (const definition of definitions) {
    try {
      ctx.effect(() => tools.register(definition));
    } catch (err) {
      try { console.warn('[selfmedia-workbench] tool registration failed', definition && definition.name, err); } catch (err2) { /* no console */ }
    }
  }
}

function registerPrompt(ctx) {
  const prompt = getService(ctx, 'systemPrompt');
  if (!prompt || typeof prompt.section !== 'function') return;
  try {
    ctx.effect(() => prompt.section({
      name: 'selfmedia-workbench',
      order: 181,
      text: PROMPT,
    }));
  } catch (err) {
    try { console.warn('[selfmedia-workbench] prompt section failed', err); } catch (err2) { /* no console */ }
  }
}

export function apply(ctx) {
  const server = getService(ctx, 'webServer');
  if (server && typeof server.register === 'function') {
    registerRoute(ctx, server, STATE_ROUTE, handleState);
    registerRoute(ctx, server, ACTION_ROUTE, handleAction);
    registerRoute(ctx, server, WRITE_ROUTE, handleWrite);
    registerRoute(ctx, server, ARTICLE_ROUTE, handleArticleGenerate);
    registerRoute(ctx, server, IMAGE_SETTINGS_ROUTE, handleImageSettings);
    registerRoute(ctx, server, IMAGE_GENERATE_ROUTE, handleImageGenerate);
    registerRoute(ctx, server, IMAGE_TEST_ROUTE, handleImageTest);
    registerRoute(ctx, server, MEDIA_ROUTE, handleMedia);
  } else {
    try { console.warn('[selfmedia-workbench] webServer unavailable; UI data routes not registered'); } catch (err) { /* no console */ }
  }
  registerTools(ctx);
  registerPrompt(ctx);
}

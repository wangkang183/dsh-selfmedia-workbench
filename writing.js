/**
 * In-page AI writing for the personal workbench.
 *
 * Uses the same DSH model route as the built-in chat: the default model from
 * agentDefaultModel, falling back to a live agent route, then to the first
 * registered provider/model. The browser never sees a model key; this runs on
 * the Host and returns structured copy that the editor can revise before saving.
 */
import { PLATFORMS, normalizeTags, text } from './store.js';

const MODEL_TIMEOUT_MS = 75_000;
const MAX_OUTPUT_TOKENS = 2200;
const MAX_BRIEF_CHARS = 6000;
const MAX_ARTICLE_CHARS = 12000;

function getService(ctx, name) {
  try {
    return typeof ctx.get === 'function' ? ctx.get(name) : undefined;
  } catch (err) {
    return undefined;
  }
}

function routeOf(value) {
  if (!value || typeof value !== 'object') return null;
  const provider = String(value.provider || '').trim();
  const model = String(value.model || '').trim();
  if (!provider || !model) return null;
  return { provider, model };
}

export async function resolveRoute(ctx) {
  const llm = getService(ctx, 'llm');
  if (!llm || typeof llm.stream !== 'function') throw new Error('当前部署没有可用的模型服务');
  const explicit = getService(ctx, 'agentDefaultModel');
  if (explicit && typeof explicit.currentSelection === 'function') {
    try {
      const route = routeOf(explicit.currentSelection());
      if (route) return { llm, route };
    } catch (err) { /* fall through */ }
  }
  const agents = getService(ctx, 'agents');
  if (agents && typeof agents.list === 'function') {
    try {
      for (const agent of agents.list() || []) {
        const route = routeOf(agent && agent.options);
        if (route) return { llm, route };
      }
    } catch (err) { /* fall through */ }
  }
  if (typeof llm.listProviders === 'function' && typeof llm.listModels === 'function') {
    let providers = [];
    try { providers = (await llm.listProviders()) || []; } catch (err) { providers = []; }
    for (const provider of providers) {
      const id = provider && provider.id;
      if (!id) continue;
      try {
        const models = await llm.listModels(id);
        const model = models && models[0] && models[0].id;
        if (model) return { llm, route: { provider: id, model } };
      } catch (err) { /* try next */ }
    }
  }
  throw new Error('没有找到可用的默认模型，请先在「设置 → 模型」里选择模型');
}

async function lowestEffort(llm, route) {
  if (typeof llm.resolveModelInfo !== 'function') return undefined;
  try {
    const info = await llm.resolveModelInfo(route.provider, route.model);
    const efforts = info && info.reasoning && Array.isArray(info.reasoning.efforts) ? info.reasoning.efforts : [];
    const order = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
    const ids = efforts.map((entry) => entry && entry.id).filter((id) => typeof id === 'string' && id);
    if (!ids.length) return undefined;
    let best = ids[0];
    let rank = Number.POSITIVE_INFINITY;
    for (const id of ids) {
      const at = order.indexOf(id);
      if (at >= 0 && at < rank) { best = id; rank = at; }
    }
    return best;
  } catch (err) {
    return undefined;
  }
}

export async function streamText(llm, route, system, user, options = {}) {
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : MODEL_TIMEOUT_MS;
  const maxTokens = Number.isFinite(options.maxTokens) && options.maxTokens > 0 ? options.maxTokens : MAX_OUTPUT_TOKENS;
  const temperature = typeof options.temperature === 'number' ? options.temperature : 0.6;
  const effort = await lowestEffort(llm, route);
  let output = '';
  let finishKind = '';
  let failure = '';
  const messages = [{ role: 'user', content: [{ type: 'text', text: user }] }];
  const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout
    ? AbortSignal.timeout(timeoutMs)
    : undefined;
  try {
    for await (const chunk of llm.stream({
      provider: route.provider,
      model: route.model,
      messages,
      system,
      maxTokens,
      temperature,
      signal,
      ...(effort ? { reasoningEffort: effort } : {}),
    })) {
      if (!chunk || typeof chunk !== 'object') continue;
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') output += chunk.text;
      if (chunk.type === 'finish') {
        finishKind = chunk.reason && chunk.reason.kind ? String(chunk.reason.kind) : '';
        if (chunk.reason && chunk.reason.failure) {
          failure = String(chunk.reason.failure.message || chunk.reason.failure.code || '模型请求失败');
        }
      }
    }
  } catch (err) {
    if (err && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
      throw new Error(`模型 ${Math.round(timeoutMs / 1000)} 秒内没有返回，请稍后重试`);
    }
    throw err;
  }
  if (!output.trim()) {
    if (finishKind === 'error') throw new Error(failure || '模型返回了错误');
    if (finishKind === 'aborted') throw new Error('模型请求被中止');
    throw new Error('模型返回为空');
  }
  return output.trim();
}

const SYSTEM_PROMPT = [
  '你是小红书、抖音和脉脉的个人内容写手。根据用户给出的选题、受众、要点、备注和现有文案，写出可以直接发布的中文平台文案。脉脉动态没有抖音式口播文案，正文与标题都放在 body/title 对应的字段里。',
  '只输出一个 JSON 对象，不要 Markdown 代码围栏，不要任何解释。字段：',
  '{"title":"工作标题，不超过 20 字","titleXhs":"小红书标题，不超过 20 字","body":"小红书正文，不超过 1000 字","captionDouyin":"抖音文案，不超过 1000 字","tags":["标签1","标签2","标签3"]}',
  '规则：',
  '1. 只使用输入里给出的事实和要点，不编造数据、经历、产品功效或第三方评价。',
  '2. 小红书正文要像真人在分享：开头一句抓人，中间分点讲清楚，结尾给一个自然的互动或行动；不要标题党。如果目标包含脉脉，body 同时写成适合脉脉社区的职场分享正文，控制在 1000 字内。',
  '3. 抖音文案更适合视频口播或图文说明：短句、前三秒有钩子、结尾一句引导。',
  '4. tags 给 3 到 6 个，不带 #；小红书标题严格不超过 20 个字符。',
  '5. 保留用户原意。写作要求为空时，就根据已有标题、正文和备注合理扩写，不要反问。',
  '6. 文案里不要出现“作为 AI”之类的元话术，也不要输出 JSON 之外的文字。',
].join('\n');

function clipChars(value, limit) {
  const chars = Array.from(String(value || '').trim());
  return chars.slice(0, limit).join('');
}

/** Parse a model reply and clamp it to platform limits. Exported for tests. */
export function normalizeDraft(reply) {
  let raw = String(reply || '').trim();
  raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const first = raw.indexOf('{');
  const last = raw.lastIndexOf('}');
  if (first < 0 || last <= first) throw new Error('模型返回的内容不是有效 JSON，请重试');
  let parsed;
  try {
    parsed = JSON.parse(raw.slice(first, last + 1));
  } catch (err) {
    throw new Error('模型返回的内容不是有效 JSON，请重试');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('模型返回的内容格式不对，请重试');
  }
  const title = clipChars(text(parsed.title, 80), 20);
  const titleXhs = clipChars(text(parsed.titleXhs || parsed.title, 80), 20);
  const body = clipChars(parsed.body, 1000);
  const captionDouyin = clipChars(parsed.captionDouyin || parsed.caption || parsed.body, 1000);
  const tags = normalizeTags(parsed.tags).slice(0, 8);
  if (!body && !captionDouyin && !title && !titleXhs) throw new Error('模型没有生成可用文案，请重试');
  return { title, titleXhs, body, captionDouyin, tags };
}

export async function writeCopy(ctx, payload = {}) {
  const brief = String(payload.brief || payload.notes || '').trim().slice(0, MAX_BRIEF_CHARS);
  const title = text(payload.title, 120);
  const body = String(payload.body || '').trim().slice(0, 4000);
  const captionDouyin = String(payload.captionDouyin || '').trim().slice(0, 2000);
  const titleXhs = text(payload.titleXhs, 40);
  const tags = normalizeTags(payload.tags);
  const platforms = (Array.isArray(payload.platforms) ? payload.platforms : [])
    .filter((id) => PLATFORMS[id])
    .map((id) => PLATFORMS[id].name);
  if (!brief && !title && !body && !captionDouyin) {
    throw new Error('先写一句选题、要点或写作要求，再让 AI 生成文案');
  }
  const lines = [
    `选题 / 工作标题：${title || '（未填）'}`,
    `目标平台：${platforms.length ? platforms.join('、') : '小红书、抖音'}`,
    `内容形式：${payload.format === 'video' ? '视频' : '图文'}`,
    `写作要求 / 备注：${brief || '（未填写，请根据现有内容合理扩写）'}`,
    `已有小红书标题：${titleXhs || '（未填）'}`,
    `已有正文：${body || '（未填）'}`,
    `已有抖音文案：${captionDouyin || '（未填）'}`,
    `已有标签：${tags.length ? tags.map((tag) => `#${tag}`).join(' ') : '（无）'}`,
    '',
    '请写一版新的平台文案，只返回 JSON。',
  ];
  const { llm, route } = await resolveRoute(ctx);
  const reply = await streamText(llm, route, SYSTEM_PROMPT, lines.join('\n'));
  const draft = normalizeDraft(reply);
  return { ...draft, model: route.model, provider: route.provider };
}

const ARTICLE_PLATFORMS = ['xhs', 'douyin', 'maimai'];

export function normalizeArticlePlatforms(value) {
  const input = Array.isArray(value) ? value : [];
  const selected = ARTICLE_PLATFORMS.filter((id) => input.includes(id));
  return selected.length ? selected : ['xhs', 'douyin'];
}

const ARTICLE_SYSTEM_PROMPT = [
  '你是熟悉小红书、抖音和脉脉平台内容取向的中文内容编辑。用户会给你一篇公开文章的标题和正文摘录，请先把原文拆解成核心观点、事实、例子和可执行建议，再分别改写成各平台可直接发布的原创文案，并为每个平台构思一张配图提示词。',
  '只输出一个 JSON 对象，不要 Markdown 代码围栏，不要任何解释。结构如下：',
  '{"articleTitle":"提炼后的文章标题，不超过40字","platforms":{"xhs":{"workTitle":"工作标题，不超过20字","title":"小红书标题，不超过20字","body":"小红书正文，不超过1000字","tags":["标签1","标签2","标签3"],"imagePrompt":"配图画面描述"},"douyin":{"workTitle":"工作标题，不超过20字","caption":"抖音文案，不超过1000字","tags":["标签1","标签2","标签3"],"imagePrompt":"配图画面描述"},"maimai":{"workTitle":"工作标题，不超过20字","title":"脉脉标题，不超过20字","body":"脉脉正文，不超过1000字","tags":["标签1","标签2","标签3"],"imagePrompt":"配图画面描述"}}}',
  '只输出用户要求的目标平台，不要输出未要求的平台，字段名严格按上面的结构。',
  '规则：',
  '1. 只使用原文里明确给出的事实、数据、观点和例子，不编造研究、统计、经历、产品功效、第三方评价、引语或作者亲历。无法确认的内容宁可不写，也不要补造。',
  '2. 小红书：以真实个人分享的口吻提炼亮点，开头一句抓人，中间用短段或清单讲清楚，结尾给自然的收藏/评论引导；不要标题党，不要空泛鸡汤；标题严格不超过 20 个字符，正文不超过 1000 字，tags 给 3 到 6 个，不带 #。',
  '3. 抖音：改写成短句、口语化、适合视频口播或图文说明的文案；前两句就要有明确钩子或冲突，结尾一句引导互动；文案不超过 1000 字，tags 给 3 到 5 个，不带 #。',
  '4. 脉脉：面向职场人/行业从业者，用理性务实的同行分享口吻，保留原文的判断和依据，强调可执行建议或行业启发；不要营销腔，不要编造职场经历；标题不超过 20 个字符，正文不超过 1000 字，tags 给 1 到 4 个，不带 #。',
  '5. 三个平台要分别重组结构、标题和表达，不要互相复制同一段文字，也不要照抄原文长段落；用新的表达保留原意即可。',
  '6. imagePrompt 是写给生图模型的画面描述（中文，具体到主体、场景、构图、色调、风格，约 40 到 100 字），画面干净、适合该平台配图/封面；不要要求出现文字、数字、logo、水印、截图、UI、真实人名或品牌标识。',
  '7. 文案里不要出现“作为 AI”“根据原文”之类的元话术，也不要输出 JSON 之外的文字。',
  '8. 如果原文信息不足，只基于已有内容写，不要向用户反问；某个平台实在写不出可用文案时可以省略该平台字段。',
].join('\n');

function parseArticleJson(raw) {
  let cleaned = String(raw || '').trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const first = cleaned.indexOf('{');
  const last = cleaned.lastIndexOf('}');
  if (first < 0 || last <= first) throw new Error('模型返回的内容不是有效 JSON，请重试');
  try {
    const parsed = JSON.parse(cleaned.slice(first, last + 1));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('format');
    return parsed;
  } catch (err) {
    throw new Error('模型返回的内容不是有效 JSON，请重试');
  }
}

function articleImagePrompt(pkg) {
  const value = pkg && (pkg.imagePrompt ?? pkg.image_prompt ?? pkg.prompt);
  return clipChars(String(value || '').replace(/\s+/g, ' ').trim(), 1000);
}

/** Parse and clamp platform-specific article adaptation content. Exported for tests. */
export function normalizeArticleReply(reply, platforms) {
  const parsed = parseArticleJson(reply);
  const wanted = normalizeArticlePlatforms(platforms);
  const rawPlatforms = parsed.platforms && typeof parsed.platforms === 'object' ? parsed.platforms : parsed;
  const packages = {};
  const warnings = [];
  for (const platform of wanted) {
    const raw = rawPlatforms && rawPlatforms[platform];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      warnings.push(`${PLATFORMS[platform].name}文案没有生成出来，已跳过。`);
      continue;
    }
    if (platform === 'xhs') {
      const body = clipChars(String(raw.body || raw.content || '').trim(), 1000);
      if (!body) { warnings.push('小红书正文没有生成出来，已跳过。'); continue; }
      const title = clipChars(text(raw.title || raw.titleXhs || raw.workTitle, 80), 20);
      const workTitle = clipChars(text(raw.workTitle || title, 80), 20);
      packages.xhs = {
        workTitle,
        title: title || workTitle,
        body,
        tags: normalizeTags(raw.tags).slice(0, 8),
        imagePrompt: articleImagePrompt(raw),
      };
    } else if (platform === 'douyin') {
      const caption = clipChars(String(raw.caption || raw.captionDouyin || raw.body || raw.content || '').trim(), 1000);
      if (!caption) { warnings.push('抖音文案没有生成出来，已跳过。'); continue; }
      const workTitle = clipChars(text(raw.workTitle || parsed.articleTitle || raw.title, 80), 20);
      packages.douyin = {
        workTitle,
        caption,
        tags: normalizeTags(raw.tags).slice(0, 8),
        imagePrompt: articleImagePrompt(raw),
      };
    } else if (platform === 'maimai') {
      const body = clipChars(String(raw.body || raw.content || '').trim(), 1000);
      if (!body) { warnings.push('脉脉正文没有生成出来，已跳过。'); continue; }
      const title = clipChars(text(raw.title || raw.titleXhs || raw.workTitle, 80), 20);
      const workTitle = clipChars(text(raw.workTitle || title, 80), 20);
      packages.maimai = {
        workTitle,
        title: title || workTitle,
        body,
        tags: normalizeTags(raw.tags).slice(0, 8),
        imagePrompt: articleImagePrompt(raw),
      };
    }
  }
  if (!Object.keys(packages).length) throw new Error('模型没有返回任何一个平台的可用文案，请重试');
  return {
    articleTitle: clipChars(text(parsed.articleTitle || parsed.title, 120), 80) || '文章拆解',
    packages,
    warnings,
  };
}

export async function writeArticleCopy(ctx, article, payload = {}) {
  const textContent = String(article && article.text || '').trim().slice(0, MAX_ARTICLE_CHARS);
  if (Array.from(textContent).length < 80) {
    throw new Error('文章正文提取过短，无法拆解。请换一个公开文章链接，或把正文复制到内容备注里用「AI 写文案」。');
  }
  const platforms = normalizeArticlePlatforms(payload.platforms);
  const platformNames = platforms.map((id) => PLATFORMS[id].name).join('、');
  const brief = String(payload.brief || payload.notes || '').trim().slice(0, MAX_BRIEF_CHARS);
  const lines = [
    `来源链接：${article.url || '（未知）'}`,
    `原文标题：${text(article.title, 200) || '（未提供）'}`,
    `站点：${text(article.siteName, 100) || '（未知）'}`,
    `目标平台：${platformNames}`,
    `用户补充要求：${brief || '（无）'}`,
    '',
    '--- 文章正文（网页提取，可能夹带少量网页导航或无关内容）---',
    textContent,
    '--- 正文结束 ---',
    '',
    `请只生成 ${platformNames} 的文案和配图提示词，只返回 JSON。`,
  ];
  const { llm, route } = await resolveRoute(ctx);
  const reply = await streamText(llm, route, ARTICLE_SYSTEM_PROMPT, lines.join('\n'), {
    maxTokens: 5200,
    timeoutMs: 120_000,
    temperature: 0.55,
  });
  const draft = normalizeArticleReply(reply, platforms);
  return { ...draft, requestedPlatforms: platforms, model: route.model, provider: route.provider };
}

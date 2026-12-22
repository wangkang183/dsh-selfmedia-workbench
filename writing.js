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
  '你是小红书、抖音和脉脉的平台原生内容编辑，不是公文或咨询报告写手。根据用户给出的选题、受众、要点、备注和现有文案，写出像真人会发、读者愿意看完并收藏或评论的中文文案。',
  '只输出一个 JSON 对象，不要 Markdown 代码围栏，不要任何解释。字段：',
  '{"title":"工作标题，不超过 20 字","titleXhs":"小红书标题，不超过 20 字","body":"小红书正文（不超过 1000 字；若同时选了脉脉，body 也要兼顾职场视角）","captionDouyin":"抖音文案，不超过 1000 字","tags":["标签1","标签2","标签3"]}',
  '硬规则：',
  '1. 只使用输入里明确给出的事实、数据、案例和观点，不编造经历、统计、研究、引用、产品功效或第三方评价。原文没有亲历细节时，用条件式场景（“如果你也遇到…”）和具体建议代替，不要写“我有个朋友/上次我…”的假故事。',
  '2. 说人话：短句和短段，长短句交替；每段只说一件事；优先用具体名词、场景、动作和取舍，不堆“赋能、闭环、底层逻辑、生态位、范式、抓手、颗粒度、维度、重构、长期主义、本质上是、换句话说、综上所述、首先其次”等空泛套话；主题本身的关键词可以保留，但不要用抽象词充当观点。',
  '3. 开头在第 1–2 句就给出具体场景、冲突、损失或反常识判断，不用“随着时代的发展”“今天我们来聊聊”这类垫话。',
  '4. 小红书：用真人分享口吻；从一个具体场景或烦恼切入，再给 3–5 个能马上用的做法或判断，每条要有“为什么/怎么做”的细节，不要只有口号；用短段或编号/符号清单，结尾用一句具体的问题或收藏理由收束。不要写成总分总的文章。正文以 350–800 字为佳，最多 1000 字。',
  '5. 抖音：captionDouyin 是可直接照着念的口播/图文文案；第一行就是一个 12–24 字的强钩子（具体痛点、反常识或明确收益），不要“大家好”；随后按“问题/误区 → 代价或原因 → 1–3 个具体做法 → 一句行动引导”推进，短句分行、口语化；不要长篇大论或书面总结。',
  '6. 小红书标题（titleXhs，严格不超过 20 字）和抖音首句要有信息差，不要只堆抽象名词或空泛提问。可用具体人群+场景+收益、数字清单、对比取舍、避坑警示、反常识判断等写法；不许标题党、夸张承诺或制造虚假对立。',
  '7. tags 给 3–6 个、不带 #：1–2 个核心主题词 + 2–4 个具体人群/场景/痛点/长尾搜索词；不要全是“效率/工具/干货”这样的泛词。',
  '8. 若输入有“写法路线”，优先按该路线组织；没有就按内容自动选择最合适的写法。写作要求为空时根据已有标题、正文和备注合理扩写，不要反问。',
  '9. 文案里不要出现“作为 AI”“根据原文”之类的元话术，不要输出 JSON 之外的文字。',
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
  const style = text(payload.style, 40);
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
    `写法路线：${style && style !== '自动判断' ? style : '自动判断（按内容和平台选择最合适的写法）'}`,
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
  '你是熟悉小红书、抖音和脉脉的平台原生内容编辑。用户会给你一篇公开文章的标题和正文摘录；你的任务不是缩写或搬运原文，而是先在内部提炼“一句话核心判断 + 3 个关键依据 + 一个具体场景/例子 + 一个可执行动作”，再分别改写成适合各平台的内容。',
  '只输出一个 JSON 对象，不要 Markdown 代码围栏，不要任何解释。结构如下：',
  '{"articleTitle":"提炼后的文章标题，不超过40字","platforms":{"xhs":{"workTitle":"工作标题，不超过20字","title":"小红书标题，不超过20字","body":"小红书正文，不超过1000字","tags":["标签1","标签2","标签3"],"imagePrompt":"配图画面描述"},"douyin":{"workTitle":"工作标题，不超过20字","caption":"抖音文案，不超过1000字","tags":["标签1","标签2","标签3"],"imagePrompt":"配图画面描述"},"maimai":{"workTitle":"工作标题，不超过20字","title":"脉脉标题，不超过20字","body":"脉脉正文，不超过1000字","tags":["标签1","标签2","标签3"],"imagePrompt":"配图画面描述"}}}',
  '只输出用户要求的目标平台，不要输出未要求的平台，字段名严格按上面的结构。',
  '硬规则：',
  '1. 事实只来自原文：不编造研究、统计、案例、经历、产品功效、第三方评价、引语或作者亲历。原文没有个人亲历，就不要写“我上次/我朋友…”；可用第二人称条件场景（“如果你也遇到…”）和具体建议替代。原文中的数字、日期、名词保持准确。',
  '2. 不要照抄原文长段落，也不要保留“背景—分析—总结”的文章结构。按平台换叙事顺序：先抓人，再讲清一个点，再给能带走的做法或判断。避免空泛套话：赋能、闭环、底层逻辑、生态位、范式、抓手、颗粒度、维度、重构、长期主义、本质上是、换句话说、综上所述、首先其次最后、值得注意的是。原文的关键术语可以出现 1–2 次，但不要堆砌。',
  '3. 小红书（xhs）：像一个有经验的人在小红书真诚分享；开头 1–2 句写具体场景、冲突或反常识观察，不要从“随着…的发展”起笔；正文以 350–800 字为佳（上限 1000），用 3–5 个短段或编号清单，每点给到“为什么/怎么做/什么情况下不适用”的细节，不能只有口号；结尾用一句具体的问题或收藏理由。不要写成公众号文章。',
  '4. 抖音（douyin）：caption 是可直接照着念的口播/图文文案；第一行必须是 12–24 字的强钩子（具体痛点、反常识、误区代价或明确收益），不要“大家好”；正文按“问题/误区 → 代价/原因 → 2–3 个具体做法 → 一句行动引导”推进；以短句和换行为主，少用书面连接词；不超过 1000 字，不要写成文章摘要。',
  '5. 脉脉（maimai）：面向同行的理性分享，先给判断或观察，再给原文里的依据和实际取舍，最后说对从业者的启发或下一步；克制、专业、不营销、不鸡汤，不用“家人们”等口吻；500–900 字，上限 1000。',
  '6. 标题：小红书/脉脉标题严格不超过 20 字；从“具体对象+场景/收益”“数字清单”“对比/避坑”“反常识判断/有对象的提问”中选最贴合内容的一种；不要空泛的大词组合或没有信息量的问句，也不要夸张承诺、拉踩或制造群体对立。',
  '7. tags：每平台 3–6 个（脉脉 1–4 个），不带 #；组合“1–2 个核心主题词 + 2–3 个具体人群/场景/痛点/长尾搜索词”，不要全是“产品经理/效率工具”这类泛词；不要编造平台热搜。',
  '8. imagePrompt：给生图模型的中文画面描述，40–100 字，具体到主体、动作、环境、构图、光线、色调、风格；每个平台要不同：小红书偏真实可感的生活方式/使用场景或“前后对比/桌面/清单”的视觉隐喻；抖音偏强主体、强情绪、有动作的中近景，适合当首帧；脉脉偏克制、简洁、有编辑感的职场/行业场景或概念视觉。所有画面都要干净，不要求文字、数字、logo、水印、UI 截图、真实人名或品牌标识。',
  '9. 若用户给了写法路线，优先按路线组织（清单干货/场景教程/避坑指南/对比取舍/观点讨论）；否则选最适合该平台和主题的写法。不要输出 JSON 之外的文字。',
  '10. 如果原文信息不足，只基于已有内容写，不要向用户反问；某个平台实在写不出可用文案时可以省略该平台字段。',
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
  const style = text(payload.style, 40);
  const lines = [
    `来源链接：${article.url || '（未知）'}`,
    `原文标题：${text(article.title, 200) || '（未提供）'}`,
    `站点：${text(article.siteName, 100) || '（未知）'}`,
    `目标平台：${platformNames}`,
    `用户补充要求：${brief || '（无）'}`,
    `写法路线：${style && style !== '自动判断' ? style : '自动判断（按平台选择最合适的写法）'}`,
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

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

async function resolveRoute(ctx) {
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

async function streamText(llm, route, system, user) {
  const effort = await lowestEffort(llm, route);
  let output = '';
  let finishKind = '';
  let failure = '';
  const messages = [{ role: 'user', content: [{ type: 'text', text: user }] }];
  const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout
    ? AbortSignal.timeout(MODEL_TIMEOUT_MS)
    : undefined;
  try {
    for await (const chunk of llm.stream({
      provider: route.provider,
      model: route.model,
      messages,
      system,
      maxTokens: MAX_OUTPUT_TOKENS,
      temperature: 0.6,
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
      throw new Error(`模型 ${Math.round(MODEL_TIMEOUT_MS / 1000)} 秒内没有返回，请稍后重试`);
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

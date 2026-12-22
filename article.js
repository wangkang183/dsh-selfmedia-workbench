/**
 * Read a public article URL for the in-page "从文章链接生成" workflow.
 *
 * Only self-contained page text is extracted. Nothing is written to state and
 * no browser cookies/session are used: authentication walls, captchas and
 * anti-bot pages are reported as fetch failures instead of being bypassed.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const FETCH_TIMEOUT_MS = 20_000;
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_ARTICLE_CHARS = 12_000;
const MIN_ARTICLE_CHARS = 80;
const MAX_REDIRECTS = 4;
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function clipChars(value, limit) {
  return Array.from(String(value || '')).slice(0, limit).join('');
}

function isPrivateAddress(address) {
  const ip = String(address || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;
  if (ip === '::1' || ip === '::' || ip === '0:0:0:0:0:0:0:1') return true;
  if (ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) return true;
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const v4 = mapped ? mapped[1] : ip;
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(v4)) return false;
  const parts = v4.split('.').map(Number);
  if (parts.some((n) => n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  return false;
}

/** Validate one URL before fetching it. Exported for unit tests. */
export async function assertArticleUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || '').trim());
  } catch (err) {
    throw new Error('文章链接格式不正确，请填入完整的 http:// 或 https:// 地址。');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('只支持 http:// 或 https:// 开头的公开文章链接。');
  }
  if (url.username || url.password) throw new Error('文章链接不能包含账号或密码。');
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home.arpa')) {
    throw new Error('不能读取本机或内网地址，请使用公网可访问的文章链接。');
  }
  if (isIP(host) && isPrivateAddress(host)) {
    throw new Error('不能读取本机或内网地址，请使用公网可访问的文章链接。');
  }
  if (!isIP(host)) {
    let addresses = [];
    try {
      addresses = await lookup(host, { all: true });
    } catch (err) {
      throw new Error(`无法解析文章域名 ${host}，请检查链接是否正确或稍后再试。`);
    }
    if (addresses.some((entry) => isPrivateAddress(entry.address))) {
      throw new Error('不能读取本机或内网地址，请使用公网可访问的文章链接。');
    }
  }
  return url;
}

function decodeEntities(value) {
  const named = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
    ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', hellip: '…', mdash: '—', ndash: '–', middot: '·',
  };
  return String(value || '').replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (whole, code) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      try { return Number.isFinite(n) ? String.fromCodePoint(n) : whole; } catch (err) { return whole; }
    }
    const hit = named[code.toLowerCase()];
    return hit === undefined ? whole : hit;
  });
}

function cleanFragment(fragment) {
  return String(fragment || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|svg|canvas|iframe|form|button|select|textarea|nav|footer|aside)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(script|style|noscript|template|svg|canvas|iframe|input|meta|link)\b[^>]*\/?>/gi, ' ')
    .replace(/<\/?(?:html|head|body|article|main|section|div|span|p|br|hr|li|ul|ol|dl|dt|dd|h[1-6]|table|thead|tbody|tr|td|th|figure|figcaption|blockquote|pre|code|a|img|strong|em|b|i|u|mark|small|time|sup|sub)\b[^>]*>/gi, (tag, name) => {
      if (/^<br\b/i.test(tag) || /^<\/?(?:p|div|section|article|main|li|ul|ol|dl|dt|dd|h[1-6]|tr|blockquote|figure|figcaption|pre|table)\b/i.test(tag)) return '\n';
      return ' ';
    })
    .replace(/<[^>]+>/g, ' ');
}

function normalizeLines(value) {
  return String(value || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v]+/g, ' ').trim())
    .filter((line, index, lines) => line || (index > 0 && lines[index - 1]))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function attributeOf(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = re.exec(tag);
  return m ? decodeEntities(m[1] ?? m[2] ?? m[3] ?? '') : '';
}

function metaMap(html) {
  const map = {};
  for (const match of String(html || '').matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    const key = (attributeOf(tag, 'property') || attributeOf(tag, 'name') || attributeOf(tag, 'itemprop')).toLowerCase();
    const content = attributeOf(tag, 'content');
    if (key && content && !map[key]) map[key] = content;
  }
  return map;
}

function extractText(fragment) {
  const clean = cleanFragment(fragment);
  return normalizeLines(decodeEntities(clean));
}

/** Extract the title and main readable text from a fetched HTML document. */
export function extractArticleHtml(html, finalUrl = '') {
  const source = String(html || '');
  const meta = metaMap(source);
  const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(source);
  const h1Tag = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(source);
  const title = clipChars((meta['og:title'] || meta['twitter:title'] || (h1Tag ? extractText(h1Tag[1]) : '') || (titleTag ? extractText(titleTag[1]) : '') || '').replace(/\s+/g, ' ').trim(), 140);
  const description = clipChars((meta['og:description'] || meta['description'] || meta['twitter:description'] || '').replace(/\s+/g, ' ').trim(), 500);
  let siteName = clipChars((meta['og:site_name'] || '').replace(/\s+/g, ' ').trim(), 80);
  if (!siteName) {
    try { siteName = new URL(finalUrl).hostname; } catch (err) { siteName = ''; }
  }
  const candidates = [
    /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(source),
    /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(source),
    /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(source),
  ].map((hit) => hit && hit[1]).filter(Boolean);
  let best = '';
  for (const candidate of candidates) {
    const paragraphs = [...candidate.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((hit) => extractText(hit[1]))
      .map((text) => text.replace(/\n+/g, ' ').trim())
      .filter((text) => text.length >= 18);
    const fromParagraphs = normalizeLines(paragraphs.join('\n'));
    const full = extractText(candidate);
    const text = fromParagraphs.length >= 120 ? fromParagraphs : full;
    if (text.length > best.length) best = text;
  }
  const text = clipChars(best, MAX_ARTICLE_CHARS).trim();
  if (!text || Array.from(text).length < MIN_ARTICLE_CHARS) {
    throw new Error('文章正文提取过短，可能是登录/验证码限制或页面需要 JavaScript 渲染。请换一个公开文章链接，或把正文复制到内容备注里用「AI 写文案」。');
  }
  let url = '';
  try { url = new URL(finalUrl).toString(); } catch (err) { url = String(finalUrl || ''); }
  return {
    url,
    title: title || '未命名文章',
    siteName,
    description,
    text,
    charCount: Array.from(text).length,
    fetchedAt: new Date().toISOString(),
  };
}

function decodeBody(buffer, contentType) {
  let charset = '';
  const headerMatch = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType || '');
  if (headerMatch) charset = headerMatch[1];
  if (!charset) {
    const head = buffer.subarray(0, 4096).toString('latin1');
    const metaCharset = /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(head);
    if (metaCharset) charset = metaCharset[1];
    else {
      const contentCharset = /<meta[^>]+content\s*=\s*["'][^"']*charset\s*=\s*([\w-]+)/i.exec(head);
      if (contentCharset) charset = contentCharset[1];
    }
  }
  const normalized = /^(gb2312|gbk|gb_2312-80|gb18030)$/i.test(charset || '') ? 'gb18030' : (charset || 'utf-8');
  try { return new TextDecoder(normalized).decode(buffer); } catch (err) { return new TextDecoder('utf-8').decode(buffer); }
}

async function readLimitedBody(response) {
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > MAX_HTML_BYTES) throw new Error('文章页面体积过大，暂时无法读取。请换一个更短的公开文章链接。');
  if (!response.body || typeof response.body.getReader !== 'function') {
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_HTML_BYTES) throw new Error('文章页面体积过大，暂时无法读取。请换一个更短的公开文章链接。');
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      size += chunk.length;
      if (size > MAX_HTML_BYTES) {
        try { await reader.cancel(); } catch (err) { /* best effort */ }
        throw new Error('文章页面体积过大，暂时无法读取。请换一个更短的公开文章链接。');
      }
      chunks.push(chunk);
    }
  } finally {
    try { reader.releaseLock(); } catch (err) { /* already released */ }
  }
  return Buffer.concat(chunks);
}

/** Fetch one public HTML article and return its extracted readable text. */
export async function fetchArticle(rawUrl) {
  let current = await assertArticleUrl(rawUrl);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(FETCH_TIMEOUT_MS) : undefined;
    let response;
    try {
      response = await fetch(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers: {
          'User-Agent': USER_AGENT,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.6',
        },
      });
    } catch (err) {
      if (err && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
        throw new Error(`读取文章超时（${Math.round(FETCH_TIMEOUT_MS / 1000)} 秒），请检查链接或稍后再试。`);
      }
      throw new Error(`读取文章失败：${String((err && err.message) || err)}`);
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || redirects === MAX_REDIRECTS) throw new Error('文章链接重定向次数过多，无法读取。');
      try { await response.body?.cancel?.(); } catch (err) { /* best effort */ }
      let next;
      try { next = new URL(location, current.toString()); } catch (err) { throw new Error('文章链接重定向地址无效。'); }
      current = await assertArticleUrl(next.toString());
      continue;
    }
    if (!response.ok) {
      let detail = '';
      if (response.status === 401 || response.status === 403) detail = '站点要求登录或拒绝了自动读取';
      else if (response.status === 404) detail = '文章不存在或已被删除';
      else if (response.status === 429) detail = '站点访问频率受限';
      else detail = '站点返回了错误';
      throw new Error(`读取文章失败（HTTP ${response.status}）：${detail}。请换一个公开文章链接，或把正文复制到内容备注里用「AI 写文案」。`);
    }
    const type = (response.headers.get('content-type') || '').toLowerCase();
    if (type && !/text\/html|application\/xhtml|text\/plain/.test(type)) {
      throw new Error(`这个链接不是可读取的网页文章（${type.split(';')[0]}）。`);
    }
    let buffer;
    try { buffer = await readLimitedBody(response); } catch (err) {
      if (err && err.message && err.message.includes('体积过大')) throw err;
      if (err && (err.name === 'AbortError' || err.name === 'TimeoutError')) throw new Error(`读取文章超时（${Math.round(FETCH_TIMEOUT_MS / 1000)} 秒），请检查链接或稍后再试。`);
      throw new Error(`读取文章失败：${String((err && err.message) || err)}`);
    }
    const html = decodeBody(buffer, type);
    if (!html || !html.trim()) throw new Error('文章页面返回为空，无法读取。');
    return extractArticleHtml(html, current.toString());
  }
  throw new Error('文章链接重定向次数过多，无法读取。');
}

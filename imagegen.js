/**
 * OpenAI-compatible image generation for the personal workbench.
 *
 * The text model in DSH can write copy but cannot draw images. When the user
 * fills in an image model in the workbench settings, this module calls
 * `POST {baseUrl}/images/generations`, saves the returned bytes locally and
 * returns an absolute material path that can be attached to a content item.
 * The settings dialog can also test a candidate configuration with one tiny
 * request without saving the image or changing the stored configuration.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { DATA_DIR } from './store.js';
import { getImageSettings, imageReady, imageSizeErrorMessage, isValidImageSize } from './settings.js';

export const GENERATED_DIR = join(DATA_DIR, 'generated');
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 180_000;
const TEST_PROMPT = 'A simple flat illustration: one light-gray square centered on a white background. No text, no logos.';

function redact(value, secret) {
  let out = String(value === null || value === undefined ? '' : value);
  if (secret) out = out.split(secret).join('***');
  return out.replace(/Bearer\s+[A-Za-z0-9._\-]{8,}/gi, 'Bearer ***').slice(0, 400);
}

function errorMessage(data, raw) {
  if (data && typeof data === 'object') {
    const candidate = data.error && typeof data.error === 'object' ? data.error.message : data.error;
    if (candidate) return String(candidate);
    if (data.message) return String(data.message);
  }
  return String(raw || '').slice(0, 300);
}

function imageKind(buffer, mime) {
  if (buffer.length >= 8 && buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', mime: 'image/png' };
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buffer.length >= 12 && buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  if (mime === 'image/png') return { ext: 'png', mime };
  if (mime === 'image/jpeg' || mime === 'image/jpg') return { ext: 'jpg', mime: 'image/jpeg' };
  if (mime === 'image/webp') return { ext: 'webp', mime };
  return null;
}

function decodeBase64(value) {
  const raw = String(value || '').trim();
  const comma = raw.startsWith('data:') ? raw.indexOf(',') : -1;
  const data = comma >= 0 ? raw.slice(comma + 1) : raw;
  if (!data) throw new Error('生图服务返回的 base64 数据为空。');
  return Buffer.from(data, 'base64');
}

async function fetchImageBuffer(url, headers) {
  let res;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) throw new Error('下载生成的图片超时，请重试。');
    throw new Error(`下载生成的图片失败：${String((err && err.message) || err)}`);
  }
  if (!res.ok) throw new Error(`下载生成的图片失败：HTTP ${res.status}`);
  const length = Number(res.headers.get('content-length') || '0');
  if (length > MAX_IMAGE_BYTES) throw new Error('生成的图片超过 25MB，已放弃保存。');
  const buffer = Buffer.from(await res.arrayBuffer());
  const mime = String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  return { buffer, mime };
}

function buildPrompt(prompt, title, notes) {
  const clean = String(prompt || title || notes || '').trim().slice(0, 2000);
  if (clean) return clean;
  return '';
}

function normalizeBaseUrl(value) {
  return String(value || '').trim().replace(/\/+$/, '').replace(/\/images\/generations$/i, '').replace(/\/+$/, '');
}

/** Send the request, parse b64_json or URL responses, and validate the image bytes. */
async function requestImageBytes(image, prompt) {
  const baseUrl = normalizeBaseUrl(image.baseUrl);
  const endpoint = `${baseUrl}/images/generations`;
  let origin;
  try { origin = new URL(baseUrl).origin; } catch (err) { throw new Error('生图接口地址不是有效 URL，请到生图设置里重新填写。'); }
  const size = image.size || '';
  const provider = image.provider || 'openai';
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${image.apiKey}` };
  const body = { model: image.model, prompt };
  if (size) {
    if (provider === 'siliconflow') body.image_size = size;
    else body.size = size;
  }
  if (provider === 'siliconflow') {
    // SiliconFlow takes image_size (not size) and reads the watermark preference from a header.
    headers['X-Enable-Watermark'] = image.watermark === true ? '1' : '0';
  } else if (provider === 'zhipu') {
    // Zhipu's image schema has no n / response_format fields.
  } else {
    body.n = 1;
  }
  if (provider === 'volcengine' || provider === 'aliyun') {
    // Both accept OpenAI-style images/generations and return a temporary URL.
    // Their watermark preferences are explicit top-level fields.
    body.response_format = 'url';
    body.watermark = image.watermark === true;
  }

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) throw new Error('生图服务长时间没有返回，请稍后重试。');
    throw new Error(`连不上生图服务：${redact((err && err.message) || err, image.apiKey)}`);
  }

  const raw = await response.text().catch(() => '');
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch (err) { data = null; }
  if (!response.ok) {
    const detail = redact(errorMessage(data, raw), image.apiKey);
    if (response.status === 401 || response.status === 403) {
      throw new Error(`生图服务返回 ${response.status}：API Key 无效或没有权限（${detail || '请检查密钥'}）。`);
    }
    if (response.status === 404) throw new Error(`生图服务返回 404：请检查接口地址和模型名是否正确（${detail || 'not found'}）。`);
    throw new Error(`生图服务返回 ${response.status}：${detail || '请检查设置'}`);
  }
  if (data && data.error && !(Array.isArray(data.data) && data.data.length)) {
    const detail = redact(errorMessage(data, raw), image.apiKey);
    throw new Error(`生图服务返回错误：${detail || '请检查模型与参数'}`);
  }
  const entries = data && Array.isArray(data.data)
    ? data.data
    : data && Array.isArray(data.images)
      ? data.images
      : null;
  const entry = entries && entries.length ? entries[0] : null;
  if (entry && entry.error) {
    const detail = redact(errorMessage({ error: entry.error }, ''), image.apiKey);
    throw new Error(`生图失败：${detail || '模型没有返回这张图片'}`);
  }
  let buffer = null;
  let mime = '';
  if (entry && typeof entry.b64_json === 'string' && entry.b64_json) {
    buffer = decodeBase64(entry.b64_json);
  } else if (entry && typeof entry.url === 'string' && entry.url) {
    let fullUrl;
    try {
      fullUrl = new URL(entry.url, `${baseUrl}/`);
    } catch (err) {
      throw new Error('生图服务返回的图片地址无法识别。');
    }
    if (fullUrl.protocol !== 'http:' && fullUrl.protocol !== 'https:') throw new Error('生图服务返回的图片地址不是 http(s) 地址。');
    const headers = fullUrl.origin === origin ? { authorization: `Bearer ${image.apiKey}` } : {};
    const downloaded = await fetchImageBuffer(fullUrl.href, headers);
    buffer = downloaded.buffer;
    mime = downloaded.mime;
  } else if (data && typeof data.output === 'object' && data.output && typeof data.output.url === 'string') {
    // Some OpenAI-compatible gateways wrap the result in `output`.
    const downloaded = await fetchImageBuffer(data.output.url, {});
    buffer = downloaded.buffer;
    mime = downloaded.mime;
  } else {
    throw new Error('生图服务没有返回图片；请确认填写的模型支持图片生成（OpenAI 兼容 images/generations 接口）。');
  }

  if (buffer.length > MAX_IMAGE_BYTES) throw new Error('生成的图片超过 25MB，已放弃保存。');
  if (buffer.length < 32) throw new Error('生图服务返回的图片数据无效。');
  const kind = imageKind(buffer, mime);
  if (!kind) throw new Error('生图服务返回的文件不是可识别的 PNG/JPEG/WebP 图片。');
  return { buffer, kind, baseUrl };
}

export async function generateImage(payload = {}) {
  const image = getImageSettings();
  if (!imageReady(image)) {
    throw new Error('还没有配置生图模型：请点「填写生图模型」，填入 OpenAI 兼容的接口地址、模型名和 API Key。');
  }
  const prompt = buildPrompt(payload.prompt, payload.title, payload.notes);
  if (!prompt) throw new Error('先写一句画面描述，再让 AI 生成配图。');
  const { buffer, kind } = await requestImageBytes(image, prompt);

  mkdirSync(GENERATED_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `ai-${stamp}-${randomBytes(3).toString('hex')}.${kind.ext}`;
  const absolutePath = join(GENERATED_DIR, filename);
  writeFileSync(absolutePath, buffer);
  return {
    id: `img_${Date.now().toString(36)}_${randomBytes(3).toString('hex')}`,
    name: `AI生成配图-${filename.slice(3, 16)}.${kind.ext}`,
    path: absolutePath,
    kind: 'image',
    mime: kind.mime,
    bytes: buffer.length,
    model: image.model,
    provider: image.provider,
    prompt,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Test unsaved dialog values with one tiny real generation request.
 * The image is checked and discarded (not saved, not attached to content).
 * A saved API key is only reused when the candidate base URL is the same,
 * so a key from one service cannot be sent to a different endpoint.
 */
export async function testImageConnection(payload = {}) {
  const saved = getImageSettings();
  const supportedProviders = ['volcengine', 'aliyun', 'zhipu', 'siliconflow', 'openai'];
  const rawProvider = String(payload.provider !== undefined ? payload.provider : saved.provider || '').toLowerCase();
  const provider = supportedProviders.includes(rawProvider) ? rawProvider : 'openai';
  const baseUrl = normalizeBaseUrl(payload.baseUrl !== undefined ? payload.baseUrl : saved.baseUrl);
  const model = String(payload.model !== undefined ? payload.model : saved.model || '').trim().slice(0, 200);
  let size = String(payload.size !== undefined ? payload.size || '' : saved.size || '').trim();
  if (!baseUrl && !model) throw new Error('请先填写接口地址、生图模型名和 API Key，再测试连接。');
  if (!/^https?:\/\/[^\s]+$/i.test(baseUrl)) throw new Error('测试前请填写以 http:// 或 https:// 开头的接口地址。');
  if (!model) throw new Error('请填写生图模型名。');
  if (!isValidImageSize(provider, size, model)) throw new Error(imageSizeErrorMessage(provider));
  let apiKey = typeof payload.apiKey === 'string' ? payload.apiKey.trim() : '';
  if (!apiKey) {
    if (saved.apiKey && normalizeBaseUrl(saved.baseUrl) === baseUrl) apiKey = saved.apiKey;
    else throw new Error('要测试新的接口地址，请先在弹窗里输入这个服务的 API Key。已保存的密钥只用于原接口地址。');
  }
  const started = Date.now();
  const watermark = payload.watermark !== undefined ? payload.watermark === true : saved.watermark === true;
  const { buffer, kind } = await requestImageBytes({
    provider, baseUrl, model, apiKey, size, watermark,
  }, TEST_PROMPT);
  return {
    ok: true,
    provider,
    model,
    baseUrl,
    size,
    kind: kind.mime,
    bytes: buffer.length,
    elapsedMs: Date.now() - started,
  };
}

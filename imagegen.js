/**
 * OpenAI-compatible image generation for the personal workbench.
 *
 * The text model in DSH can write copy but cannot draw images. When the user
 * fills in an image model in the workbench settings, this module calls
 * `POST {baseUrl}/images/generations`, saves the returned bytes locally and
 * returns an absolute material path that can be attached to a content item.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { DATA_DIR } from './store.js';
import { getImageSettings, imageReady } from './settings.js';

export const GENERATED_DIR = join(DATA_DIR, 'generated');
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 180_000;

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

export async function generateImage(payload = {}) {
  const image = getImageSettings();
  if (!imageReady(image)) {
    throw new Error('还没有配置生图模型：请点「填写生图模型」，填入 OpenAI 兼容的接口地址、模型名和 API Key。');
  }
  const prompt = buildPrompt(payload.prompt, payload.title, payload.notes);
  if (!prompt) throw new Error('先写一句画面描述，再让 AI 生成配图。');
  const baseUrl = String(image.baseUrl).replace(/\/+$/, '');
  const endpoint = `${baseUrl}/images/generations`;
  let origin;
  try { origin = new URL(baseUrl).origin; } catch (err) { throw new Error('生图接口地址不是有效 URL，请到生图设置里重新填写。'); }
  const size = image.size || '';
  const body = { model: image.model, prompt, n: 1 };
  if (size) body.size = size;

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${image.apiKey}` },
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
  const entry = data && Array.isArray(data.data) ? data.data[0] : null;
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
    prompt,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Local image-model settings (separate from content state).
 *
 * DeepSeek's chat models cannot produce images, so the personal workbench lets
 * the user connect an OpenAI-compatible image endpoint (`POST {baseUrl}/images/generations`).
 * The secret is stored only in this local file (mode 600), never in state.json
 * and never returned to the browser: the UI only learns whether a key exists
 * and its last four characters.
 */
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR } from './store.js';

export const SETTINGS_FILE = join(DATA_DIR, 'settings.json');
export const IMAGE_SIZES = ['1024x1024', '1024x1536', '1536x1024'];
export const ARK_DEFAULT_BASE_URL = 'https://ark.cn-beijing.volces.com/api/v3';
export const ARK_IMAGE_SIZE_TIERS = ['1K', '1.5K', '2K', '4K'];

const DEFAULTS = {
  image: {
    provider: 'volcengine',
    baseUrl: '',
    model: '',
    apiKey: '',
    size: '1024x1536',
    watermark: false,
  },
};

function text(value, limit = 200) {
  return String(value === null || value === undefined ? '' : value).trim().slice(0, limit);
}

function readSettings() {
  try {
    const raw = JSON.parse(readFileSync(SETTINGS_FILE, 'utf8'));
    const rawImage = raw && raw.image && typeof raw.image === 'object' ? raw.image : {};
    const image = { ...DEFAULTS.image, ...rawImage };
    image.provider = inferImageProvider(rawImage.provider, image.baseUrl);
    image.watermark = rawImage.watermark === true;
    return {
      image,
    };
  } catch (err) {
    return { image: { ...DEFAULTS.image } };
  }
}

function writeSettings(settings) {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${SETTINGS_FILE}.${process.pid}.${Date.now()}.tmp`;
  const body = `${JSON.stringify(settings, null, 2)}\n`;
  try {
    writeFileSync(tmp, body, { encoding: 'utf8', mode: 0o600 });
    try { chmodSync(tmp, 0o600); } catch (err) { /* Windows best effort */ }
  } catch (err) {
    writeFileSync(SETTINGS_FILE, body, { encoding: 'utf8', mode: 0o600 });
    return;
  }
  try {
    renameSync(tmp, SETTINGS_FILE);
  } catch (err) {
    writeFileSync(SETTINGS_FILE, body, { encoding: 'utf8', mode: 0o600 });
  }
  try { chmodSync(SETTINGS_FILE, 0o600); } catch (err) { /* Windows best effort */ }
}

function normalizeBaseUrl(value) {
  return text(value, 500).replace(/\/+$/, '').replace(/\/images\/generations$/i, '').replace(/\/+$/, '');
}

function normalizeImageSize(value) {
  const raw = text(value, 30);
  if (!raw) return '';
  if (/^[0-9.]+k$/i.test(raw)) return raw.toUpperCase();
  return raw.replace(/[xX×]/g, 'x');
}

function inferImageProvider(value, baseUrl) {
  const raw = text(value, 20).toLowerCase();
  if (['volcengine', 'ark'].includes(raw)) return 'volcengine';
  if (['openai', 'compatible', 'generic'].includes(raw)) return 'openai';
  if (baseUrl) {
    try {
      const host = new URL(normalizeBaseUrl(baseUrl)).hostname.toLowerCase();
      if (host === 'volcengine.com' || host.endsWith('.volcengine.com') || host.endsWith('.volces.com')) return 'volcengine';
    } catch (err) { /* invalid URL is reported during save/test */ }
    return 'openai';
  }
  return 'volcengine';
}

export function isValidImageSize(provider, value) {
  const size = normalizeImageSize(value);
  if (provider === 'volcengine') {
    if (ARK_IMAGE_SIZE_TIERS.includes(size)) return true;
    const match = /^(\d{2,5})x(\d{2,5})$/.exec(size);
    if (!match) return false;
    const width = Number(match[1]);
    const height = Number(match[2]);
    const pixels = width * height;
    const ratio = width / height;
    return pixels >= 1280 * 720 && pixels <= 4096 * 4096 && ratio >= 1 / 16 && ratio <= 16;
  }
  return IMAGE_SIZES.includes(size);
}

export function imageSizeErrorMessage(provider) {
  return provider === 'volcengine'
    ? '方舟图片尺寸可选 1K、1.5K、2K、4K（各模型支持不同），或自定义宽x高（如 1024x1536，需满足文档的像素与宽高比范围）。'
    : '图片尺寸只能是 1024x1024、1024x1536 或 1536x1024。';
}

function isHttpUrl(value) {
  return /^https?:\/\/[^\s]+$/i.test(value);
}

export function imageReady(settings) {
  const image = settings && settings.image ? settings.image : settings;
  return Boolean(image && image.baseUrl && image.model && image.apiKey);
}

/** The browser-safe view: no API key, only hasKey and the last 4 characters. */
export function publicImageSettings() {
  const settings = readSettings();
  const image = settings.image;
  return {
    provider: image.provider,
    baseUrl: image.baseUrl,
    model: image.model,
    size: image.size,
    watermark: image.watermark === true,
    hasKey: Boolean(image.apiKey),
    keyHint: image.apiKey ? image.apiKey.slice(-4) : '',
    ready: imageReady(image),
  };
}

/** Host-only settings including the secret. Never send this to a client. */
export function getImageSettings() {
  return readSettings().image;
}

/**
 * Save the image model configuration. A blank apiKey keeps the saved key only
 * when the base URL is unchanged, so the user can change the model/size without
 * retyping the secret but a saved key is never sent to a different endpoint.
 */
export function updateImageSettings(patch = {}) {
  const current = readSettings();
  const next = { ...current.image };
  if (patch.provider !== undefined) next.provider = inferImageProvider(patch.provider, '');
  if (patch.baseUrl !== undefined) next.baseUrl = normalizeBaseUrl(patch.baseUrl);
  if (patch.model !== undefined) next.model = text(patch.model, 200);
  if (patch.size !== undefined) {
    const size = normalizeImageSize(patch.size);
    next.size = size || DEFAULTS.image.size;
  }
  if (patch.watermark !== undefined) next.watermark = patch.watermark === true;
  if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) next.apiKey = text(patch.apiKey, 600);
  if (patch.clearKey === true) next.apiKey = '';
  const baseUrlChanged = normalizeBaseUrl(next.baseUrl) !== normalizeBaseUrl(current.image.baseUrl);
  const enteredNewKey = typeof patch.apiKey === 'string' && Boolean(patch.apiKey.trim());
  if (baseUrlChanged && next.apiKey && !enteredNewKey) {
    throw new Error('接口地址变了，请重新输入这个服务的 API Key；已保存的密钥只用于原接口地址。');
  }
  if (!isHttpUrl(next.baseUrl)) throw new Error('接口地址要以 http:// 或 https:// 开头。');
  if (!next.model) throw new Error('请填写生图模型名（以服务商文档为准）。');
  if (!isValidImageSize(next.provider, next.size)) throw new Error(imageSizeErrorMessage(next.provider));
  if (!next.apiKey && patch.clearKey !== true) throw new Error('请填写生图服务的 API Key。');
  writeSettings({ image: next });
  return publicImageSettings();
}

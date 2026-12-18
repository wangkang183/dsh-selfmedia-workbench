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

const DEFAULTS = {
  image: {
    baseUrl: '',
    model: '',
    apiKey: '',
    size: '1024x1536',
  },
};

function text(value, limit = 200) {
  return String(value === null || value === undefined ? '' : value).trim().slice(0, limit);
}

function readSettings() {
  try {
    const raw = JSON.parse(readFileSync(SETTINGS_FILE, 'utf8'));
    return {
      image: { ...DEFAULTS.image, ...(raw && raw.image && typeof raw.image === 'object' ? raw.image : {}) },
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
    baseUrl: image.baseUrl,
    model: image.model,
    size: image.size,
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
  if (patch.baseUrl !== undefined) next.baseUrl = normalizeBaseUrl(patch.baseUrl);
  if (patch.model !== undefined) next.model = text(patch.model, 200);
  if (patch.size !== undefined) {
    const size = text(patch.size, 20);
    if (size && !IMAGE_SIZES.includes(size)) throw new Error('图片尺寸只能是 1024x1024、1024x1536 或 1536x1024。');
    next.size = size || DEFAULTS.image.size;
  }
  if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) next.apiKey = text(patch.apiKey, 600);
  if (patch.clearKey === true) next.apiKey = '';
  const baseUrlChanged = normalizeBaseUrl(next.baseUrl) !== normalizeBaseUrl(current.image.baseUrl);
  const enteredNewKey = typeof patch.apiKey === 'string' && Boolean(patch.apiKey.trim());
  if (baseUrlChanged && next.apiKey && !enteredNewKey) {
    throw new Error('接口地址变了，请重新输入这个服务的 API Key；已保存的密钥只用于原接口地址。');
  }
  if (!isHttpUrl(next.baseUrl)) throw new Error('接口地址要以 http:// 或 https:// 开头。');
  if (!next.model) throw new Error('请填写生图模型名（以服务商文档为准）。');
  if (!next.apiKey && patch.clearKey !== true) throw new Error('请填写生图服务的 API Key。');
  writeSettings({ image: next });
  return publicImageSettings();
}

/**
 * Host-side store for the personal self-media workbench (v2).
 *
 * One JSON file shared by the sidebar page, the DSH tools and every session.
 * v1 team data (members, roles, review checks, comments, activity, owner
 * fields) is migrated automatically on first load.
 *
 * File: $DSH_HOME/storages/selfmedia-workbench/state.json
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = process.env.DSH_HOME || join(homedir(), '.dsh');
export const DATA_DIR = join(HOME, 'storages', 'selfmedia-workbench');
export const DATA_FILE = join(DATA_DIR, 'state.json');
export const DEMO_DIR = join(dirname(fileURLToPath(import.meta.url)), 'demo');

export const PLATFORMS = {
  xhs: {
    id: 'xhs',
    name: '小红书',
    creatorUrl: 'https://creator.xiaohongshu.com/publish/publish',
    homeUrl: 'https://creator.xiaohongshu.com',
    visibility: ['private', 'public'],
    titleLimit: 20,
    bodyLimit: 1000,
  },
  douyin: {
    id: 'douyin',
    name: '抖音',
    creatorUrl: 'https://creator.douyin.com/creator-micro/content/upload',
    homeUrl: 'https://creator.douyin.com',
    visibility: ['private', 'friends', 'public'],
    titleLimit: 0,
    bodyLimit: 1000,
  },
  maimai: {
    id: 'maimai',
    name: '脉脉',
    creatorUrl: 'https://maimai.cn/community/home/recommended',
    homeUrl: 'https://maimai.cn',
    // 脉脉社区动态页没有「仅自己可见」选项；目标范围只有公开发布。
    visibility: ['public'],
    titleLimit: 20,
    bodyLimit: 1000,
  },
};

export const PLATFORM_IDS = ['xhs', 'douyin', 'maimai'];

export const ITEM_STATUSES = ['draft', 'ready', 'publishing', 'published', 'archived'];

export const TARGET_STATUSES = ['idle', 'queued', 'publishing', 'published', 'failed', 'blocked'];

export const MODERATION_STATES = ['unknown', 'reviewing', 'live', 'private', 'rejected', 'removed'];

export const MODERATION_LABEL = {
  unknown: '平台状态未核实',
  reviewing: '审核中',
  live: '已发布',
  private: '已发布（私密）',
  rejected: '平台未通过',
  removed: '已删除/下架',
};

export const METRIC_KEYS = ['views', 'likes', 'comments', 'favorites', 'shares', 'followers', 'messages'];
export const INBOX_KEYS = ['unread', 'newToday', 'conversations'];

export const ACCOUNT_STATUSES = ['pending', 'ready', 'expired'];

export const VISIBILITIES = ['private', 'friends', 'public'];

export const ITEM_STATUS_LABEL = {
  draft: '草稿',
  ready: '待发布',
  publishing: '发布中',
  published: '已发布',
  archived: '已归档',
};

export const TARGET_STATUS_LABEL = {
  idle: '未发布',
  queued: '待执行',
  publishing: '发布中',
  published: '已发布',
  failed: '失败',
  blocked: '需处理',
};

export const VISIBILITY_LABEL = {
  private: '仅自己可见',
  friends: '好友可见',
  public: '公开',
};

export const ACCOUNT_STATUS_LABEL = {
  pending: '待确认登录',
  ready: '已登录可用',
  expired: '需重新登录',
};

const DEFAULT_ACCOUNTS = [
  {
    id: 'acc_xhs_main',
    platform: 'xhs',
    name: '小红书·品牌号',
    handle: '@品牌官方账号',
    status: 'pending',
    defaultVisibility: 'private',
    profileUrl: 'https://creator.xiaohongshu.com',
    note: '先在桌面浏览器登录；确认可用后把状态改为「已登录可用」。',
  },
  {
    id: 'acc_dy_main',
    platform: 'douyin',
    name: '抖音·品牌号',
    handle: '@品牌官方账号',
    status: 'pending',
    defaultVisibility: 'private',
    profileUrl: 'https://creator.douyin.com',
    note: '先在桌面浏览器登录；确认可用后把状态改为「已登录可用」。',
  },
];

let cache = null;
let cacheMtime = 0;
let cacheSize = 0;

function nowIso() {
  return new Date().toISOString();
}

export function makeId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function text(value, limit = 200) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

export function multiline(value, limit = 4000) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, limit);
}

export function safeHttpUrl(value, limit = 1000) {
  const raw = text(value, limit);
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:' ? raw : '';
  } catch (err) {
    return '';
  }
}

export function pad2(value) {
  return String(value).padStart(2, '0');
}

export function ymd(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function addDays(date, days) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

export function startOfWeek(date = new Date()) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const shift = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - shift);
  return copy;
}

export function isDateText(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function normalizeDate(value) {
  return isDateText(value) ? String(value) : null;
}

/** Accepts an ISO/local datetime, or YYYY-MM-DD as local midnight. */
export function normalizeDateTime(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string' && isDateText(value.trim())) {
    const [year, month, day] = value.trim().split('-').map(Number);
    return new Date(year, month - 1, day).toISOString();
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function normalizePlatforms(value) {
  const out = [];
  for (const entry of Array.isArray(value) ? value : []) {
    const id = String(entry || '').trim();
    if (PLATFORM_IDS.includes(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

export function normalizeTags(value) {
  const out = [];
  for (const entry of Array.isArray(value) ? value : []) {
    const tag = text(entry, 24).replace(/^#/, '');
    if (tag && !out.includes(tag)) out.push(tag);
    if (out.length >= 12) break;
  }
  return out;
}

export function normalizeVisibility(platform, value, fallback = 'private') {
  const allowed = PLATFORMS[platform] ? PLATFORMS[platform].visibility : [];
  if (allowed.includes(value)) return value;
  if (allowed.includes(fallback)) return fallback;
  return allowed[0] || fallback;
}

export function normalizeAccountStatus(value) {
  return ACCOUNT_STATUSES.includes(value) ? value : 'pending';
}

export const BROWSER_MODES = ['unbound', 'profile', 'firefox-container'];

export function normalizeBrowserMode(value, raw = {}) {
  const browserProfile = text(raw.browserProfile, 80);
  const firefoxContainer = text(raw.firefoxContainer, 80);
  let mode = BROWSER_MODES.includes(value)
    ? value
    : (firefoxContainer ? 'firefox-container' : browserProfile ? 'profile' : 'unbound');
  if (mode === 'firefox-container' && !firefoxContainer) mode = browserProfile ? 'profile' : 'unbound';
  if (mode === 'profile' && !browserProfile) mode = firefoxContainer ? 'firefox-container' : 'unbound';
  return mode;
}

function normalizeAccount(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const platform = PLATFORM_IDS.includes(raw.platform) ? raw.platform : null;
  if (!platform) return null;
  const name = text(raw.name, 60) || `${PLATFORMS[platform].name}账号`;
  const inbox = normalizeInboxSnapshot(raw.inbox);
  const browserProfile = text(raw.browserProfile, 80);
  const firefoxContainer = text(raw.firefoxContainer, 80);
  return {
    id: text(raw.id, 80) || makeId('acc'),
    platform,
    name,
    handle: text(raw.handle, 80),
    browserMode: normalizeBrowserMode(raw.browserMode, { browserProfile, firefoxContainer }),
    browserProfile,
    firefoxContainer,
    status: normalizeAccountStatus(raw.status),
    defaultVisibility: normalizeVisibility(platform, raw.defaultVisibility, 'private'),
    profileUrl: safeHttpUrl(raw.profileUrl, 500) || PLATFORMS[platform].creatorUrl,
    note: text(raw.note, 400),
    inbox,
    inboxHistory: normalizeInboxHistory(raw.inboxHistory, inbox),
    statusUpdatedAt: text(raw.statusUpdatedAt, 40) || nowIso(),
    createdAt: text(raw.createdAt, 40) || nowIso(),
    updatedAt: text(raw.updatedAt, 40) || nowIso(),
  };
}

export function materialKind(path) {
  const lower = String(path || '').toLowerCase();
  if (/\.(png|jpe?g|webp|gif|bmp|heic)$/.test(lower)) return 'image';
  if (/\.(mp4|mov|m4v|webm|avi|mkv)$/.test(lower)) return 'video';
  return 'other';
}

function normalizeMaterial(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const path = text(raw.path, 1000);
  if (!path) return null;
  const name = text(raw.name, 160) || path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || '素材';
  const kind = ['image', 'video', 'other'].includes(raw.kind) ? raw.kind : materialKind(path);
  return {
    id: text(raw.id, 80) || makeId('mat'),
    name,
    path,
    kind,
  };
}

export function normalizeMaterials(value) {
  const out = [];
  for (const entry of Array.isArray(value) ? value : []) {
    const raw = typeof entry === 'string' ? { path: entry } : entry;
    const material = normalizeMaterial(raw);
    if (material && !out.some((row) => row.path === material.path)) out.push(material);
    if (out.length >= 30) break;
  }
  return out;
}

function normalizeRun(raw, platform) {
  if (!raw || typeof raw !== 'object') return null;
  const status = TARGET_STATUSES.includes(raw.status) && raw.status !== 'idle' ? raw.status : 'failed';
  return {
    id: text(raw.id, 80) || makeId('run'),
    platform,
    accountId: text(raw.accountId, 80) || null,
    visibility: normalizeVisibility(platform, raw.visibility, 'private'),
    status,
    actor: text(raw.actor, 40) || '我',
    note: multiline(raw.note, 2000),
    postUrl: safeHttpUrl(raw.postUrl, 1000),
    postId: text(raw.postId, 200),
    evidence: text(raw.evidence, 1000),
    verified: raw.verified === true,
    createdAt: text(raw.createdAt, 40) || nowIso(),
    updatedAt: text(raw.updatedAt, 40) || nowIso(),
    finishedAt: text(raw.finishedAt, 40) || null,
  };
}

export function makeTarget(platform, accountId = null, visibility = 'private') {
  return {
    platform,
    accountId: accountId || null,
    publishStatus: 'idle',
    visibility: normalizeVisibility(platform, visibility, 'private'),
    postUrl: '',
    postId: '',
    runId: null,
    runs: [],
    lastPrompt: '',
    error: '',
    lastAttemptAt: null,
    publishedAt: null,
    moderation: { state: 'unknown', note: '', checkedAt: null, evidence: '' },
    metrics: null,
    metricsHistory: [],
  };
}

function normalizedMetricValue(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : null;
}

function normalizeMetrics(raw, fallbackAt = null) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  let hasNumber = false;
  for (const key of METRIC_KEYS) {
    const value = normalizedMetricValue(raw[key]);
    out[key] = value;
    if (value !== null) hasNumber = true;
  }
  if (!hasNumber) return null;
  return {
    ...out,
    capturedAt: text(raw.capturedAt, 40) || fallbackAt,
    note: text(raw.note, 300),
  };
}

function normalizeInboxSnapshot(raw, fallbackAt = null) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  let hasNumber = false;
  for (const key of INBOX_KEYS) {
    const value = normalizedMetricValue(raw[key]);
    out[key] = value;
    if (value !== null) hasNumber = true;
  }
  if (!hasNumber) return null;
  return {
    ...out,
    capturedAt: text(raw.capturedAt, 40) || fallbackAt,
    note: text(raw.note, 300),
    evidence: text(raw.evidence, 1000),
  };
}

function normalizeInboxHistory(raw, latest = null) {
  const out = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const snapshot = normalizeInboxSnapshot(entry);
    if (snapshot && !out.some((row) => row.capturedAt === snapshot.capturedAt && JSON.stringify(row) === JSON.stringify(snapshot))) {
      out.push(snapshot);
    }
    if (out.length >= 30) break;
  }
  if (latest && !out.some((row) => row.capturedAt === latest.capturedAt && JSON.stringify(row) === JSON.stringify(latest))) {
    out.push(latest);
  }
  return out.slice(-30);
}

function normalizeModeration(raw) {
  if (!raw || typeof raw !== 'object') return { state: 'unknown', note: '', checkedAt: null, evidence: '' };
  return {
    state: MODERATION_STATES.includes(raw.state) ? raw.state : 'unknown',
    note: text(raw.note, 300),
    checkedAt: text(raw.checkedAt, 40) || null,
    evidence: text(raw.evidence, 1000),
  };
}

function normalizeTarget(raw, platform) {
  if (!raw || typeof raw !== 'object') return makeTarget(platform);
  const runs = [];
  for (const entry of Array.isArray(raw.runs) ? raw.runs : []) {
    const run = normalizeRun(entry, platform);
    if (run && !runs.some((row) => row.id === run.id)) runs.push(run);
    if (runs.length >= 12) break;
  }
  const status = TARGET_STATUSES.includes(raw.publishStatus) ? raw.publishStatus : 'idle';
  const metrics = normalizeMetrics(raw.metrics, text(raw.lastAttemptAt, 40) || null);
  const metricsHistory = [];
  for (const entry of Array.isArray(raw.metricsHistory) ? raw.metricsHistory : []) {
    const snapshot = normalizeMetrics(entry);
    if (snapshot && !metricsHistory.some((row) => row.capturedAt === snapshot.capturedAt && JSON.stringify(row) === JSON.stringify(snapshot))) {
      metricsHistory.push(snapshot);
    }
    if (metricsHistory.length >= 30) break;
  }
  if (metrics && !metricsHistory.some((row) => row.capturedAt === metrics.capturedAt && JSON.stringify(row) === JSON.stringify(metrics))) {
    metricsHistory.push(metrics);
  }
  return {
    platform,
    accountId: text(raw.accountId, 80) || null,
    publishStatus: status,
    visibility: normalizeVisibility(platform, raw.visibility, 'private'),
    postUrl: safeHttpUrl(raw.postUrl, 1000),
    postId: text(raw.postId, 200),
    runId: text(raw.runId, 80) || null,
    runs,
    lastPrompt: String(raw.lastPrompt || '').slice(0, 12000),
    error: text(raw.error, 1000),
    lastAttemptAt: text(raw.lastAttemptAt, 40) || null,
    publishedAt: text(raw.publishedAt, 40) || null,
    moderation: normalizeModeration(raw.moderation),
    metrics,
    metricsHistory: metricsHistory.slice(-30),
  };
}

const LEGACY_STATUS = {
  idea: 'draft',
  editing: 'draft',
  review: 'draft',
  approved: 'ready',
  draft: 'draft',
  ready: 'ready',
  publishing: 'publishing',
  published: 'published',
  archived: 'archived',
};

function legacyNotes(raw) {
  const own = multiline(raw.notes, 4000);
  if (own) return own;
  const parts = [];
  if (raw.reviewNote) parts.push(`旧版审核意见：${multiline(raw.reviewNote, 1000)}`);
  for (const comment of Array.isArray(raw.comments) ? raw.comments : []) {
    if (!comment || typeof comment !== 'object') continue;
    const body = multiline(comment.text, 1000);
    if (body) parts.push(`旧版评论（${text(comment.author, 40) || '成员'}）：${body}`);
    if (parts.length >= 20) break;
  }
  return multiline(parts.join('\n'), 4000);
}

export function normalizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = text(raw.title, 120);
  if (!title) return null;
  const status = LEGACY_STATUS[raw.status] || 'draft';
  const platforms = normalizePlatforms(raw.platforms);
  const finalPlatforms = platforms.length ? platforms : ['xhs', 'douyin'];
  const targets = {};
  for (const platform of finalPlatforms) {
    targets[platform] = normalizeTarget(raw.targets && raw.targets[platform], platform);
  }
  const createdAt = text(raw.createdAt, 40) || nowIso();
  return {
    id: text(raw.id, 80) || makeId('item'),
    title,
    titleXhs: text(raw.titleXhs, 40),
    body: multiline(raw.body, 5000),
    captionDouyin: multiline(raw.captionDouyin, 2000),
    tags: normalizeTags(raw.tags),
    platforms: finalPlatforms,
    format: raw.format === 'video' ? 'video' : 'note',
    status,
    dueDate: normalizeDate(raw.dueDate),
    scheduledAt: normalizeDateTime(raw.scheduledAt),
    materials: normalizeMaterials(raw.materials),
    targets,
    revisions: normalizeRevisions(raw.revisions),
    notes: legacyNotes(raw),
    sample: raw.sample === true,
    createdAt,
    updatedAt: text(raw.updatedAt, 40) || createdAt,
    publishedAt: text(raw.publishedAt, 40) || null,
  };
}

function normalizeRevisions(value) {
  const out = [];
  for (const entry of Array.isArray(value) ? value : []) {
    if (!entry || typeof entry !== 'object') continue;
    const title = text(entry.title, 120);
    const body = multiline(entry.body, 5000);
    if (!title && !body) continue;
    out.push({
      id: text(entry.id, 80) || makeId('rev'),
      title,
      titleXhs: text(entry.titleXhs, 40),
      body,
      captionDouyin: multiline(entry.captionDouyin, 2000),
      tags: normalizeTags(entry.tags),
      savedAt: text(entry.savedAt, 40) || nowIso(),
    });
    if (out.length >= 20) break;
  }
  return out;
}

export function activeTargets(item) {
  return (item.platforms || []).map((platform) => item.targets && item.targets[platform]).filter(Boolean);
}

export function hasActiveRun(item) {
  return activeTargets(item).some((target) => target.publishStatus === 'queued' || target.publishStatus === 'publishing');
}

/** Keep the item status aligned with per-platform run state. Used after publish reports. */
export function syncItemPublishStatus(item, at = nowIso()) {
  const targets = activeTargets(item);
  if (targets.some((target) => target.publishStatus === 'queued' || target.publishStatus === 'publishing')) {
    item.status = 'publishing';
    return item.status;
  }
  if (targets.length > 0 && targets.every((target) => target.publishStatus === 'published')) {
    item.status = 'published';
    if (!item.publishedAt) item.publishedAt = at;
    return item.status;
  }
  if (item.status === 'publishing') item.status = 'ready';
  return item.status;
}

function defaultAccounts() {
  return DEFAULT_ACCOUNTS.map((account) => normalizeAccount({
    ...account,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    statusUpdatedAt: nowIso(),
  }));
}

export function seedState(now = new Date()) {
  const at = now.toISOString();
  const today = ymd(now);
  const day = (offset) => ymd(addDays(now, offset));
  const accounts = defaultAccounts();
  const xhsAccount = accounts.find((row) => row.platform === 'xhs');
  const dyAccount = accounts.find((row) => row.platform === 'douyin');

  const seedTarget = (platform, accountId, publishStatus = 'idle', extra = {}) => ({
    ...makeTarget(platform, accountId, 'private'),
    publishStatus,
    ...extra,
  });

  const rawItems = [
    {
      id: 'item_seed_wine',
      title: '双11后的第一杯热红酒',
      body: [
        '天气一冷，就想煮一锅热红酒。',
        '不用开瓶好酒：果香 + 香料 + 一点甜，10 分钟就能端上桌。',
        '配方和避坑放在图里，收藏起来周末试。',
      ].join('\n'),
      tags: ['热红酒', '周末仪式感', '居家教程'],
      platforms: ['xhs', 'douyin'],
      format: 'note',
      status: 'draft',
      dueDate: today,
      notes: '写作要求：标题控制在小红书 20 字内；第 2 页配料表写清克数；加一句未成年人不要饮酒。',
      targets: {
        xhs: seedTarget('xhs', xhsAccount.id),
        douyin: seedTarget('douyin', dyAccount.id),
      },
      sample: true,
      createdAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
      updatedAt: at,
    },
    {
      id: 'item_seed_180',
      title: '做自媒体第180天',
      titleXhs: '做自媒体第180天',
      body: [
        '数据最差的一条，反而涨粉最多。',
        '回看这半年，真正起作用的不是日更，而是三个变化：把选题缩到一个人群、把开头换成一句实话、把发布后的复盘写下来。',
        '这期把我踩过的坑一次讲清楚。',
      ].join('\n'),
      tags: ['自媒体复盘', '内容运营', '小团队'],
      platforms: ['xhs', 'douyin'],
      format: 'note',
      status: 'ready',
      dueDate: today,
      scheduledAt: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 19, 0, 0).toISOString(),
      materials: [{
        name: 'sample-cover.png',
        path: join(DEMO_DIR, 'sample-cover.png'),
        kind: 'image',
      }],
      targets: {
        xhs: seedTarget('xhs', xhsAccount.id),
        douyin: seedTarget('douyin', dyAccount.id),
      },
      sample: true,
      createdAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
      updatedAt: at,
    },
    {
      id: 'item_seed_lights',
      title: '小团队拍视频的3个灯位',
      body: '一只主灯、一只补光、一条轮廓光。把机位、灯位和预算图放在这一期里，适合三个人以内的小团队直接照搬。',
      tags: ['拍摄教程', '小团队', '设备'],
      platforms: ['xhs', 'douyin'],
      format: 'video',
      status: 'draft',
      dueDate: day(2),
      notes: '还差视频素材；补完后在内容页点「标记待发布」。',
      targets: {
        xhs: seedTarget('xhs', xhsAccount.id),
        douyin: seedTarget('douyin', dyAccount.id),
      },
      sample: true,
      createdAt: new Date(now.getTime() - 86400000).toISOString(),
      updatedAt: at,
    },
    {
      id: 'item_seed_restart',
      title: '停更两周后我为什么又开始更新',
      body: '停更的两周里，我把评论和私信重新看了一遍。真正让我想继续更新的，是那些说「因为你的某条视频去试了」的留言。',
      tags: ['创作者', '更新', '复盘'],
      platforms: ['xhs', 'douyin'],
      format: 'video',
      status: 'published',
      dueDate: day(-3),
      scheduledAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
      materials: [{
        name: 'sample-cover.png',
        path: join(DEMO_DIR, 'sample-cover.png'),
        kind: 'image',
      }],
      targets: {
        xhs: seedTarget('xhs', xhsAccount.id, 'published', {
          postId: 'demo-xhs-001',
          publishedAt: at,
          lastAttemptAt: at,
          runId: 'run_seed_restart_xhs',
          runs: [{
            id: 'run_seed_restart_xhs',
            platform: 'xhs',
            accountId: xhsAccount.id,
            visibility: 'private',
            status: 'published',
            actor: '我',
            note: '示例发布记录',
            postId: 'demo-xhs-001',
            verified: true,
            createdAt: at,
            updatedAt: at,
            finishedAt: at,
          }],
        }),
        douyin: seedTarget('douyin', dyAccount.id, 'published', {
          postId: 'demo-dy-001',
          publishedAt: at,
          lastAttemptAt: at,
          runId: 'run_seed_restart_dy',
          runs: [{
            id: 'run_seed_restart_dy',
            platform: 'douyin',
            accountId: dyAccount.id,
            visibility: 'private',
            status: 'published',
            actor: '我',
            note: '示例发布记录',
            postId: 'demo-dy-001',
            verified: true,
            createdAt: at,
            updatedAt: at,
            finishedAt: at,
          }],
        }),
      },
      sample: true,
      createdAt: new Date(now.getTime() - 5 * 86400000).toISOString(),
      updatedAt: at,
      publishedAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
    },
  ];

  const items = rawItems.map((item) => normalizeItem(item)).filter(Boolean);
  return {
    v: 3,
    rev: 1,
    updatedAt: at,
    accounts,
    items,
  };
}

export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object') return seedState();
  const accounts = [];
  for (const entry of Array.isArray(raw.accounts) ? raw.accounts : []) {
    const account = normalizeAccount(entry);
    if (account && !accounts.some((row) => row.id === account.id)) accounts.push(account);
    if (accounts.length >= 80) break;
  }
  const items = [];
  for (const entry of Array.isArray(raw.items) ? raw.items : []) {
    const item = normalizeItem(entry);
    if (item && !items.some((row) => row.id === item.id)) items.push(item);
    if (items.length >= 1000) break;
  }
  return {
    v: 3,
    rev: Number.isFinite(Number(raw.rev)) ? Math.max(1, Math.floor(Number(raw.rev))) : 1,
    updatedAt: text(raw.updatedAt, 40) || nowIso(),
    accounts: accounts.length ? accounts : defaultAccounts(),
    items,
  };
}

function fileStamp() {
  try {
    const info = statSync(DATA_FILE);
    return { mtime: info.mtimeMs, size: info.size };
  } catch (err) {
    return null;
  }
}

function writeStateFile(state) {
  mkdirSync(DATA_DIR, { recursive: true });
  const body = `${JSON.stringify(state, null, 2)}\n`;
  const tmp = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, body, 'utf8');
  try {
    renameSync(tmp, DATA_FILE);
  } catch (err) {
    // Windows can briefly refuse a rename over a file another handle is reading.
    try {
      writeFileSync(DATA_FILE, body, 'utf8');
    } finally {
      try {
        if (existsSync(tmp)) unlinkSync(tmp);
      } catch (cleanupErr) {
        // best-effort cleanup only
      }
    }
  }
}

export function saveState(state) {
  const next = normalizeState(state);
  writeStateFile(next);
  cache = clone(next);
  const stamp = fileStamp();
  cacheMtime = stamp ? stamp.mtime : 0;
  cacheSize = stamp ? stamp.size : 0;
  return clone(next);
}

export function loadState() {
  const stamp = fileStamp();
  if (!stamp) {
    return saveState(seedState());
  }
  if (cache && cacheMtime === stamp.mtime && cacheSize === stamp.size) return clone(cache);
  try {
    const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
    const state = normalizeState(raw);
    if (Number(raw.v) !== 3) {
      // v1 team state → personal v2 → v3: drop members/activity/checks/owner
      // fields, fold old review notes/comments into personal notes, keep all
      // content and publish history, and add empty moderation/metrics fields.
      state.rev = Math.max(1, Number(state.rev) || 1) + 1;
      state.updatedAt = nowIso();
      return saveState(state);
    }
    cache = state;
    cacheMtime = stamp.mtime;
    cacheSize = stamp.size;
    return clone(state);
  } catch (err) {
    // Keep the damaged file and start from a fresh seed rather than blocking the workbench.
    try {
      const backup = `${DATA_FILE}.corrupt-${Date.now()}.json`;
      renameSync(DATA_FILE, backup);
    } catch (backupErr) {
      // seeding below still keeps the plugin usable
    }
    return saveState(seedState());
  }
}

/** All mutations are synchronous, so a read-modify-write cannot interleave in this process. */
export function mutateState(mutator) {
  const state = loadState();
  const result = mutator(state);
  const next = normalizeState(state);
  next.rev = Math.max(1, Number(state.rev) || 1) + 1;
  next.updatedAt = nowIso();
  saveState(next);
  return { state: clone(next), result };
}

export function findItem(state, itemId) {
  return (state.items || []).find((item) => item.id === itemId) || null;
}

export function findAccount(state, accountId) {
  return (state.accounts || []).find((account) => account.id === accountId) || null;
}

export function resolvePlatformId(value) {
  const id = String(value || '').trim().toLowerCase();
  if (id === 'xhs' || id === 'xiaohongshu' || id === '小红书') return 'xhs';
  if (id === 'douyin' || id === 'dy' || id === '抖音') return 'douyin';
  if (id === 'maimai' || id === '脉脉') return 'maimai';
  return PLATFORM_IDS.includes(id) ? id : null;
}

export function stats(state) {
  const today = ymd();
  const weekStart = ymd(startOfWeek());
  const weekEnd = ymd(addDays(startOfWeek(), 6));
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString();
  const items = (state.items || []).filter((item) => item.status !== 'archived');

  const counts = {
    draft: 0,
    ready: 0,
    publishing: 0,
    published: 0,
    archived: (state.items || []).filter((item) => item.status === 'archived').length,
  };
  for (const item of state.items || []) {
    if (Object.prototype.hasOwnProperty.call(counts, item.status)) counts[item.status] += 1;
  }

  let overdue = 0;
  let dueThisWeek = 0;
  for (const item of items) {
    if (!item.dueDate) continue;
    if (item.dueDate < today && ['draft', 'ready'].includes(item.status)) overdue += 1;
    if (item.dueDate >= weekStart && item.dueDate <= weekEnd && item.status !== 'published') dueThisWeek += 1;
  }

  const queue = [];
  const platformPublished = Object.fromEntries(PLATFORM_IDS.map((id) => [id, 0]));
  let publishedTargets = 0;
  for (const item of state.items || []) {
    for (const target of activeTargets(item)) {
      if (target.publishStatus === 'published') {
        platformPublished[target.platform] = (platformPublished[target.platform] || 0) + 1;
        publishedTargets += 1;
      }
      if (['queued', 'publishing', 'failed', 'blocked'].includes(target.publishStatus)) {
        queue.push({ item, target });
      }
    }
  }

  const publishedLast30 = (state.items || []).filter((item) => item.publishedAt && item.publishedAt >= monthAgo).length;

  return {
    counts,
    overdue,
    dueThisWeek,
    queue,
    platformPublished,
    publishedTargets,
    publishedLast30,
    activeItems: items.length,
    monitor: monitorOverview(state),
  };
}

/**
 * Derived monitoring view for the data page and the summary tool.
 * `metrics` only ever comes from what someone (or computer use) saw on a
 * platform page; nothing here calls a platform API or invents numbers.
 */
export function monitorOverview(state, nowMs = Date.now()) {
  const today = ymd(new Date(nowMs));
  const STALE_PUBLISH_MS = 15 * 60 * 1000;
  const STALE_METRICS_MS = 24 * 60 * 60 * 1000;
  const platforms = {};
  for (const id of PLATFORM_IDS) {
    platforms[id] = {
      published: 0, reviewing: 0, live: 0, private: 0, rejected: 0, removed: 0, unknown: 0,
      captured: 0, fresh: 0, missing: 0,
      totals: { views: 0, likes: 0, comments: 0, favorites: 0, shares: 0, followers: 0, messages: 0 },
    };
  }
  const posts = [];
  const alerts = [];
  let publishedTargets = 0;
  let working = 0;
  let attention = 0;
  let missingMetrics = 0;
  let freshMetrics = 0;
  let latestCapture = null;
  const considerTime = (iso) => { if (iso && (!latestCapture || String(iso) > latestCapture)) latestCapture = String(iso); };

  for (const item of state.items || []) {
    for (const target of activeTargets(item)) {
      const ps = platforms[target.platform] || (platforms[target.platform] = {
        published: 0, reviewing: 0, live: 0, private: 0, rejected: 0, removed: 0, unknown: 0,
        captured: 0, fresh: 0, missing: 0,
        totals: { views: 0, likes: 0, comments: 0, favorites: 0, shares: 0, followers: 0, messages: 0 },
      });
      const mod = target.moderation || { state: 'unknown', note: '', checkedAt: null, evidence: '' };
      const mstate = MODERATION_STATES.includes(mod.state) ? mod.state : 'unknown';

      if (target.publishStatus === 'published') {
        publishedTargets += 1;
        ps.published += 1;
        if (mod.state === 'live') ps.live += 1;
        else if (mod.state === 'private') ps.private += 1;
        else if (mod.state === 'rejected') ps.rejected += 1;
        else if (mod.state === 'removed') ps.removed += 1;
        else if (mod.state === 'reviewing') ps.reviewing += 1;
        else ps.unknown += 1;
        considerTime(mod.checkedAt);
        const metrics = target.metrics || null;
        const history = Array.isArray(target.metricsHistory) ? target.metricsHistory : [];
        const previous = metrics && history.length >= 2 ? history[history.length - 2] : null;
        const deltas = {};
        if (metrics) {
          ps.captured += 1;
          considerTime(metrics.capturedAt);
          const age = metrics.capturedAt ? nowMs - Date.parse(metrics.capturedAt) : Infinity;
          if (Number.isFinite(age) && age <= STALE_METRICS_MS) {
            ps.fresh += 1;
            freshMetrics += 1;
          }
          for (const key of METRIC_KEYS) {
            if (typeof metrics[key] === 'number') ps.totals[key] += metrics[key];
            if (previous && typeof metrics[key] === 'number' && typeof previous[key] === 'number') {
              deltas[key] = metrics[key] - previous[key];
            }
          }
        } else {
          ps.missing += 1;
          missingMetrics += 1;
        }
        const account = (state.accounts || []).find((row) => row.id === target.accountId) || null;
        posts.push({
          itemId: item.id,
          title: item.title,
          platform: target.platform,
          state: target.publishStatus,
          moderationState: mstate,
          moderationLabel: MODERATION_LABEL[mstate] || mstate,
          moderationNote: mod.note || '',
          checkedAt: mod.checkedAt || null,
          evidence: mod.evidence || '',
          visibility: VISIBILITY_LABEL[target.visibility] || target.visibility,
          accountId: target.accountId || null,
          accountName: account ? account.name : '',
          publishedAt: target.publishedAt || item.publishedAt || null,
          postUrl: target.postUrl || '',
          postId: target.postId || '',
          metrics: metrics ? { ...metrics } : null,
          previous: previous ? { ...previous } : null,
          deltas,
          metricsFresh: Boolean(metrics && metrics.capturedAt && Number.isFinite(nowMs - Date.parse(metrics.capturedAt)) && nowMs - Date.parse(metrics.capturedAt) <= STALE_METRICS_MS),
        });
        if (mstate === 'rejected' || mstate === 'removed') {
          alerts.push({ tone: 'danger', kind: 'moderation', itemId: item.id, platform: target.platform, title: item.title, text: `平台状态：${MODERATION_LABEL[mstate]}${mod.note ? `（${mod.note}）` : ''}` });
        } else if (mstate === 'unknown') {
          alerts.push({ tone: 'info', kind: 'moderation-unknown', itemId: item.id, platform: target.platform, title: item.title, text: '平台页面状态还没有核实，点击「从平台刷新数据」检查' });
        }
        if (!metrics) {
          alerts.push({ tone: 'info', kind: 'metrics-missing', itemId: item.id, platform: target.platform, title: item.title, text: '还没有拉取过数据快照' });
        } else if (metrics.capturedAt) {
          const age = nowMs - Date.parse(metrics.capturedAt);
          if (!Number.isFinite(age) || age > STALE_METRICS_MS) {
            alerts.push({ tone: 'info', kind: 'metrics-stale', itemId: item.id, platform: target.platform, title: item.title, text: `数据已超过 24 小时未更新（最近 ${String(metrics.capturedAt).slice(0, 16).replace('T', ' ')} UTC）` });
          }
        }
        continue;
      }

      if (['queued', 'publishing', 'failed', 'blocked'].includes(target.publishStatus)) {
        working += 1;
        if (target.publishStatus === 'failed' || target.publishStatus === 'blocked') {
          attention += 1;
          alerts.push({
            tone: 'danger',
            kind: 'publish-attention',
            itemId: item.id,
            platform: target.platform,
            title: item.title,
            text: `${TARGET_STATUS_LABEL[target.publishStatus]}：${target.error || '没有记录原因'}`,
          });
        } else {
          const anchor = target.lastAttemptAt || (target.runs && target.runs[0] && target.runs[0].createdAt) || item.updatedAt;
          const age = anchor ? nowMs - Date.parse(anchor) : 0;
          if (Number.isFinite(age) && age > STALE_PUBLISH_MS) {
            attention += 1;
            alerts.push({
              tone: 'warn',
              kind: 'publish-stale',
              itemId: item.id,
              platform: target.platform,
              title: item.title,
              text: `发布单已超过 15 分钟没有回写，可能卡住了：${target.runId || '无发布单号'}`,
            });
          }
        }
      }
    }

    if (['draft', 'ready'].includes(item.status) && item.dueDate && item.dueDate < today) {
      alerts.push({ tone: 'warn', kind: 'due-overdue', itemId: item.id, platform: null, title: item.title, text: `已逾期（截止 ${item.dueDate}）` });
    }
  }

  const inboxes = [];
  const inboxTotals = { unread: 0, newToday: 0, conversations: 0, captured: 0, fresh: 0, missing: 0 };
  let latestInboxCapture = null;
  for (const account of state.accounts || []) {
    if (account.status !== 'ready') {
      alerts.push({
        tone: 'info',
        kind: 'account-not-ready',
        itemId: null,
        platform: account.platform,
        title: account.name,
        text: `${PLATFORMS[account.platform]?.name || account.platform}账号「${account.name}」${ACCOUNT_STATUS_LABEL[account.status] || account.status}`,
      });
    }
    const inbox = account.inbox || null;
    const history = Array.isArray(account.inboxHistory) ? account.inboxHistory : [];
    const previous = inbox && history.length >= 2 ? history[history.length - 2] : null;
    const deltas = {};
    let fresh = false;
    if (inbox) {
      inboxTotals.captured += 1;
      const age = inbox.capturedAt ? nowMs - Date.parse(inbox.capturedAt) : Infinity;
      fresh = Number.isFinite(age) && age <= STALE_METRICS_MS;
      if (fresh) inboxTotals.fresh += 1;
      for (const key of INBOX_KEYS) {
        if (typeof inbox[key] === 'number') inboxTotals[key] += inbox[key];
        if (previous && typeof inbox[key] === 'number' && typeof previous[key] === 'number') {
          deltas[key] = inbox[key] - previous[key];
        }
      }
      considerTime(inbox.capturedAt);
      if (inbox.capturedAt && (!latestInboxCapture || String(inbox.capturedAt) > String(latestInboxCapture))) {
        latestInboxCapture = String(inbox.capturedAt);
      }
    } else {
      inboxTotals.missing += 1;
    }
    inboxes.push({
      accountId: account.id,
      accountName: account.name,
      platform: account.platform,
      status: account.status,
      inbox: inbox ? { ...inbox } : null,
      previous: previous ? { ...previous } : null,
      deltas,
      fresh,
    });
  }

  const order = { danger: 0, warn: 1, info: 2 };
  alerts.sort((a, b) => (order[a.tone] ?? 3) - (order[b.tone] ?? 3));
  posts.sort((a, b) => String(b.publishedAt || b.checkedAt || '').localeCompare(String(a.publishedAt || a.checkedAt || '')));

  return {
    generatedAt: new Date(nowMs).toISOString(),
    publishedTargets,
    working,
    attention,
    missingMetrics,
    freshMetrics,
    latestCapture,
    latestInboxCapture,
    inboxes,
    inboxTotals,
    platforms,
    posts,
    alerts,
  };
}

export function isAbsoluteMaterial(path) {
  return isAbsolute(String(path || '')) || /^https?:\/\//i.test(String(path || ''));
}

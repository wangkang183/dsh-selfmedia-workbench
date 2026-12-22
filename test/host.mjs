import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const home = mkdtempSync(join(tmpdir(), 'smw-host-test-'));
process.env.DSH_HOME = home;

const host = await import('../index.js');
const imagegen = await import('../imagegen.js');

const routes = new Map();
const tools = [];
const prompts = [];
const disposers = [];
let lastWriteInput = '';
const services = {
  webServer: {
    register(route) {
      assert.equal(route.auth, 'required');
      routes.set(route.path, route.handler);
      return () => routes.delete(route.path);
    },
  },
  tools: {
    register(definition) {
      tools.push(definition);
      return () => { const at = tools.indexOf(definition); if (at >= 0) tools.splice(at, 1); };
    },
  },
  systemPrompt: {
    section(section) {
      prompts.push(section);
      return () => { const at = prompts.indexOf(section); if (at >= 0) prompts.splice(at, 1); };
    },
  },
  agentDefaultModel: {
    currentSelection() { return { provider: 'fake', model: 'fake-writer' }; },
  },
  llm: {
    async *stream(options) {
      lastWriteInput = String((((options || {}).messages || [])[0] || {}).content?.[0]?.text || '');
      const reply = {
        title: '接口写作标题',
        titleXhs: '接口写作标题',
        body: '这是接口生成的小红书正文。',
        captionDouyin: '这是接口生成的抖音文案。',
        tags: ['接口', '测试'],
      };
      yield { type: 'text-delta', text: '```json\n' + JSON.stringify(reply) + '\n```' };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  },
};
const ctx = {
  effect(fn) {
    const dispose = fn();
    if (typeof dispose === 'function') disposers.push(dispose);
  },
  get(name) { return services[name]; },
};

function request(method, body, routeName) {
  const req = new EventEmitter();
  req.method = method;
  req.headers = { host: '127.0.0.1', origin: 'http://127.0.0.1' };
  const res = {
    statusCode: 0,
    headers: {},
    body: '',
    writeHead(status, headers) { this.statusCode = status; Object.assign(this.headers, headers || {}); },
    end(chunk) { if (chunk) this.body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk); },
    destroy() {},
  };
  const name = routeName || (method === 'GET' || method === 'OPTIONS' ? 'state' : 'action');
  req.url = '/selfmedia-workbench/' + name;
  const handler = routes.get('/selfmedia-workbench/' + name.split('?')[0]);
  if (!handler) return Promise.reject(new Error(`route not found: ${name}`));
  return new Promise((resolve, reject) => {
    const originalEnd = res.end.bind(res);
    res.end = (chunk) => { originalEnd(chunk); resolve(res); };
    Promise.resolve(handler(req, res)).catch(reject);
    setImmediate(() => {
      if (body !== undefined) req.emit('data', Buffer.from(JSON.stringify(body), 'utf8'));
      req.emit('end');
    });
  });
}

try {
  host.apply(ctx);
  assert.deepEqual([...routes.keys()].sort(), [
    '/selfmedia-workbench/action',
    '/selfmedia-workbench/article-generate',
    '/selfmedia-workbench/image-generate',
    '/selfmedia-workbench/image-settings',
    '/selfmedia-workbench/image-test',
    '/selfmedia-workbench/media',
    '/selfmedia-workbench/state',
    '/selfmedia-workbench/write',
  ]);
  assert.equal(tools.length, 12);
  assert.equal(prompts.length, 1);
  assert.match(prompts[0].text, /自媒体工作台（个人版）/);
  assert.match(prompts[0].text, /smw_begin_publish/);
  assert.match(prompts[0].text, /AI 写文案/);
  assert.match(prompts[0].text, /smw_monitor_report/);
  assert.match(prompts[0].text, /smw_inbox_report/);
  assert.match(prompts[0].text, /DeepSeek 默认文本模型不能生图/);
  const badArticle = await request('POST', { url: 'http://127.0.0.1:9/secret', platforms: ['xhs'] }, 'article-generate');
  assert.equal(badArticle.statusCode, 200);
  assert.equal(JSON.parse(badArticle.body).ok, false);
  assert.match(JSON.parse(badArticle.body).error, /内网|公网/);

  const imageSettings = await request('GET', undefined, 'image-settings');
  assert.equal(imageSettings.statusCode, 200);
  const imageSettingsBody = JSON.parse(imageSettings.body);
  assert.equal(imageSettingsBody.ok, true);
  assert.equal(imageSettingsBody.image.ready, false);
  assert.equal(imageSettingsBody.image.hasKey, false);
  assert.ok(!('apiKey' in imageSettingsBody.image));

  const badImageSettings = await request('POST', { baseUrl: 'ftp://example.com', model: 'x' }, 'image-settings');
  assert.equal(badImageSettings.statusCode, 400);
  assert.match(JSON.parse(badImageSettings.body).error, /http/);

  const emptyImageTest = await request('POST', {}, 'image-test');
  assert.equal(emptyImageTest.statusCode, 200);
  assert.equal(JSON.parse(emptyImageTest.body).ok, false);
  assert.match(JSON.parse(emptyImageTest.body).error, /请先填写接口地址/);

  // Generated images can be previewed through the authenticated media route,
  // but arbitrary local image files outside the allowlist are rejected.
  mkdirSync(imagegen.GENERATED_DIR, { recursive: true });
  const previewFile = join(imagegen.GENERATED_DIR, 'preview-test.png');
  writeFileSync(previewFile, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
  const preview = await request('GET', undefined, 'media?path=' + encodeURIComponent(previewFile));
  assert.equal(preview.statusCode, 200);
  assert.match(preview.headers['Content-Type'], /image\/png/);
  assert.equal(preview.headers['X-Content-Type-Options'], 'nosniff');
  assert.ok(Number(preview.headers['Content-Length']) > 0);
  const outsideFile = join(home, 'not-a-material.png');
  writeFileSync(outsideFile, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
  const refusedPreview = await request('GET', undefined, 'media?path=' + encodeURIComponent(outsideFile));
  assert.equal(refusedPreview.statusCode, 404);
  assert.match(JSON.parse(refusedPreview.body).error, /不允许预览/);

  const get = await request('GET');
  assert.equal(get.statusCode, 200);
  const state = JSON.parse(get.body);
  assert.equal(state.ok, true);
  assert.equal(state.state.v, 3);
  assert.equal(state.state.items.length, 4);
  assert.equal(state.state.members, undefined);
  assert.equal(state.stats.counts.draft, 2);
  assert.equal(state.stats.counts.ready, 1);
  assert.equal(state.stats.counts.published, 1);

  const created = await request('POST', {
    action: 'create_item',
    title: '接口测试',
    body: '正文',
    platforms: ['douyin'],
    notes: '写作要求：短一点',
  });
  assert.equal(created.statusCode, 200);
  const createdBody = JSON.parse(created.body);
  assert.equal(createdBody.ok, true);
  const id = createdBody.result.itemId;
  assert.ok(createdBody.state.items.some((item) => item.id === id && item.status === 'draft'));

  const bad = await request('POST', { action: 'begin_publish', id, platform: 'douyin' });
  assert.equal(bad.statusCode, 400);
  assert.match(JSON.parse(bad.body).error, /待发布/);

  const ready = await request('POST', { action: 'transition', id, event: 'mark_ready' });
  assert.equal(ready.statusCode, 200);
  assert.equal(JSON.parse(ready.body).state.items.find((item) => item.id === id).status, 'ready');

  const unknown = await request('POST', { action: 'does_not_exist' });
  assert.equal(unknown.statusCode, 400);
  assert.match(JSON.parse(unknown.body).error, /未知操作/);

  const noAction = await request('POST', {});
  assert.equal(noAction.statusCode, 400);
  assert.match(JSON.parse(noAction.body).error, /缺少 action/);

  // AI writing route runs on the default model and clamps platform limits ----
  const write = await request('POST', {
    title: '接口写作',
    notes: '写给刚开始做自媒体的人，轻松一点。',
    platforms: ['xhs', 'douyin'],
    format: 'note',
    style: '清单干货',
  }, 'write');
  assert.equal(write.statusCode, 200);
  const writeBody = JSON.parse(write.body);
  assert.equal(writeBody.ok, true);
  assert.equal(writeBody.result.titleXhs, '接口写作标题');
  assert.equal(writeBody.result.body, '这是接口生成的小红书正文。');
  assert.equal(writeBody.result.captionDouyin, '这是接口生成的抖音文案。');
  assert.deepEqual(writeBody.result.tags, ['接口', '测试']);
  assert.equal(writeBody.result.model, 'fake-writer');
  assert.match(lastWriteInput, /写法路线：清单干货/);
  const afterWrite = JSON.parse((await request('GET')).body);
  assert.equal(afterWrite.state.items.length, 5, 'writing must not save or create content');
  assert.equal(afterWrite.state.items.find((item) => item.id === id).notes, '写作要求：短一点');

  const emptyWrite = await request('POST', { notes: '' }, 'write');
  assert.equal(emptyWrite.statusCode, 200);
  assert.equal(JSON.parse(emptyWrite.body).ok, false);
  assert.match(JSON.parse(emptyWrite.body).error, /先写一句/);

  // Article URL route: fetch public HTML, adapt per platform, create drafts ----
  const html = '<html><head><meta property="og:title" content="测试文章"><meta property="og:site_name" content="测试站点"></head><body><article><p>第一段正文：用文章链接做内容拆解时，要先把事实和观点提炼出来，再按平台分别改写。</p><p>第二段正文：小红书更适合个人分享和清单，抖音更适合短句钩子，脉脉更适合职场视角。</p><p>第三段正文：最后要保留原文核心判断，不编造数据、经历或案例，并给读者一个明确行动建议。</p></article></body></html>';
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    assert.equal(String(input), 'http://93.184.216.34/article-fixture');
    return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  };
  services.llm.stream = async function* () {
    const reply = {
      articleTitle: '如何把文章拆成平台内容',
      platforms: {
        xhs: { workTitle: '文章拆成平台内容', title: '一篇文章拆成平台内容', body: '小红书正文：把文章拆解成三个重点。', tags: ['内容拆解', '自媒体'], imagePrompt: '整洁的书桌和笔记本，晨光，俯拍，暖色调' },
        douyin: { workTitle: '文章拆成平台内容', caption: '抖音文案：一篇文章拆成三种平台内容。', tags: ['内容拆解'], imagePrompt: '城市通勤场景，手持手机，中景' },
      },
    };
    yield { type: 'text-delta', text: JSON.stringify(reply) };
    yield { type: 'finish', reason: { kind: 'stop' } };
  };
  try {
    const articleResult = await request('POST', { url: 'http://93.184.216.34/article-fixture', platforms: ['xhs', 'douyin'] }, 'article-generate');
    assert.equal(articleResult.statusCode, 200);
    const articleBody = JSON.parse(articleResult.body);
    assert.equal(articleBody.ok, true, articleBody.error || 'article generate failed');
    assert.equal(articleBody.result.drafts.length, 2);
    assert.equal(articleBody.result.imageReady, false);
    assert.ok(articleBody.result.warnings.some((line) => line.includes('生图模型')));
    const xhsDraft = articleBody.result.drafts.find((draft) => draft.platform === 'xhs');
    const xhsItem = articleBody.state.items.find((item) => item.id === xhsDraft.itemId);
    assert.equal(xhsItem.status, 'draft');
    assert.equal(xhsItem.titleXhs, '一篇文章拆成平台内容');
    assert.match(xhsItem.notes, /来源链接：http:\/\/93\.184\.216\.34\/article-fixture/);
    assert.match(xhsItem.notes, /配图提示词：/);
    assert.equal(xhsItem.targets.xhs.publishStatus, 'idle');
    const douyinDraft = articleBody.result.drafts.find((draft) => draft.platform === 'douyin');
    const douyinItem = articleBody.state.items.find((item) => item.id === douyinDraft.itemId);
    assert.equal(douyinItem.captionDouyin, '抖音文案：一篇文章拆成三种平台内容。');
    assert.equal(douyinItem.body, douyinItem.captionDouyin);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Disposing effects unregisters routes/tools/prompts cleanly.
  for (const dispose of disposers) dispose();
  assert.equal(routes.size, 0);
  assert.equal(tools.length, 0);
  assert.equal(prompts.length, 0);

  console.log('selfmedia-workbench host tests passed');
} finally {
  try { rmSync(home, { recursive: true, force: true }); } catch (err) { /* best effort */ }
}

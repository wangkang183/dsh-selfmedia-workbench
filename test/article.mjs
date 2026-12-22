import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const home = mkdtempSync(join(tmpdir(), 'smw-article-test-'));
process.env.DSH_HOME = home;

try {
  const article = await import('../article.js');
  const writing = await import('../writing.js');
  const actions = await import('../actions.js');
  const store = await import('../store.js');

  // HTML extraction keeps the main article text and strips navigation/scripts.
  const html = '<!doctype html><html><head><title>站点标题</title><meta property="og:title" content="一篇文章的标题 &amp; 副标题"><meta name="description" content="这是一段摘要"></head><body><nav>首页 登录 注册</nav><article><h1>一篇文章的标题 &amp; 副标题</h1><p>第一段正文：讲清楚一个产品问题的背景和现象，方便读者马上理解。</p><p>第二段正文：给出作者的核心判断，并用一个具体例子说明为什么值得这样做。</p><script>alert("ignore me")</script><p>第三段正文：最后给出三个可以马上执行的建议，帮助读者从今天开始行动。</p></article><footer>版权所有</footer></body></html>';
  const parsed = article.extractArticleHtml(html, 'https://example.com/posts/1');
  assert.equal(parsed.title, '一篇文章的标题 & 副标题');
  assert.match(parsed.text, /第一段正文/);
  assert.match(parsed.text, /第三段正文/);
  assert.doesNotMatch(parsed.text, /首页 登录 注册|ignore me|版权所有/);
  assert.ok(parsed.charCount >= 80);

  // Local/private article URLs are rejected before any network fetch.
  await assert.rejects(() => article.assertArticleUrl('http://127.0.0.1:8080/secret'), /内网/);
  await assert.rejects(() => article.assertArticleUrl('http://localhost/secret'), /内网/);
  await assert.rejects(() => article.assertArticleUrl('file:///C:/secret.txt'), /公开文章链接|http/);

  // Platform adaptation parses per-platform output and clamps limits.
  assert.deepEqual(writing.normalizeArticlePlatforms([]), ['xhs', 'douyin']);
  assert.deepEqual(writing.normalizeArticlePlatforms(['maimai', 'xhs']), ['xhs', 'maimai']);
  const reply = {
    articleTitle: '原文的核心观点',
    platforms: {
      xhs: { workTitle: '工作标题', title: '这是一个很长很长的小红书标题需要被截断的', body: '小红书正文 ' + 'x'.repeat(1200), tags: ['#效率', '效率', 'AI'], imagePrompt: '干净的书桌，晨光，俯拍' },
      douyin: { workTitle: '抖音标题', caption: '抖音口播文案 ' + 'y'.repeat(1200), tags: ['效率'], imagePrompt: '城市通勤，快节奏，中景' },
      maimai: { workTitle: '脉脉标题', title: '脉脉标题', body: '脉脉职场正文', tags: ['职场'], imagePrompt: '会议室讨论' },
    },
  };
  const draft = writing.normalizeArticleReply(JSON.stringify(reply), ['xhs', 'douyin']);
  assert.deepEqual(Object.keys(draft.packages).sort(), ['douyin', 'xhs']);
  assert.equal(Array.from(draft.packages.xhs.title).length, 20);
  assert.equal(Array.from(draft.packages.xhs.body).length, 1000);
  assert.deepEqual(draft.packages.xhs.tags, ['效率', 'AI']);
  assert.equal(Array.from(draft.packages.douyin.caption).length, 1000);
  const onlyMissing = writing.normalizeArticleReply(JSON.stringify({ platforms: { xhs: reply.platforms.xhs } }), ['maimai', 'xhs']);
  assert.deepEqual(Object.keys(onlyMissing.packages), ['xhs']);
  assert.equal(onlyMissing.warnings.length, 1);

  // Drafts created by the article route get one platform each and linked targets.
  const result = actions.runAction('create_article_drafts', { drafts: [
    { title: '小红书拆解', titleXhs: '小红书标题', body: '小红书正文', tags: ['效率'], platforms: ['xhs'], materials: [] },
    { title: '抖音拆解', body: '抖音文案', captionDouyin: '抖音文案', tags: ['效率'], platforms: ['douyin'], materials: [] },
  ] }).result;
  assert.equal(result.drafts.length, 2);
  const state = store.loadState();
  const xhs = state.items.find((item) => item.id === result.drafts[0].itemId);
  const douyin = state.items.find((item) => item.id === result.drafts[1].itemId);
  assert.equal(xhs.platforms[0], 'xhs');
  assert.equal(xhs.status, 'draft');
  assert.ok(xhs.targets.xhs);
  assert.equal(douyin.platforms[0], 'douyin');
  assert.equal(douyin.captionDouyin, '抖音文案');
  assert.ok(douyin.targets.douyin);
  assert.ok(state.items.findIndex((item) => item.id === xhs.id) < state.items.findIndex((item) => item.id === douyin.id), 'first requested draft should appear first');
  assert.throws(() => actions.runAction('create_article_drafts', { drafts: [] }), /没有可创建/);

  console.log('selfmedia-workbench article tests passed');
} finally {
  try { rmSync(home, { recursive: true, force: true }); } catch (err) { /* best effort */ }
}

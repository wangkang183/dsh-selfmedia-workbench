import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const home = mkdtempSync(join(tmpdir(), 'smw-test-'));
process.env.DSH_HOME = home;
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const cover = join(root, 'demo', 'sample-cover.png');

const store = await import('../store.js');
const actions = await import('../actions.js');
const tools = await import('../tools.js');
const writing = await import('../writing.js');

function expectFail(fn, pattern) {
  assert.throws(fn, (err) => {
    assert.match(String(err.message || err), pattern);
    return true;
  });
}

try {
  // Migration from v1 team data ---------------------------------------------
  const seedFile = store.seedState();
  store.saveState(seedFile); // creates the data directory before the v1 file is written
  const v1 = {
    v: 1,
    rev: 7,
    updatedAt: new Date().toISOString(),
    members: [{ id: 'mem_me', name: '阿岚', role: '主理人' }],
    activity: [{ action: 'seed', text: '旧团队动态' }],
    accounts: seedFile.accounts.map((account) => ({ ...account, ownerId: 'mem_me' })),
    items: [
      {
        id: 'legacy_review',
        title: '旧版待审内容',
        body: '旧版正文',
        platforms: ['xhs'],
        format: 'note',
        status: 'review',
        ownerId: 'mem_me',
        reviewerId: 'mem_review',
        checks: { copy: false, material: true, compliance: false },
        reviewNote: '标题再短一点',
        comments: [{ author: '王姐', text: '配图再亮一点', createdAt: new Date().toISOString() }],
        targets: { xhs: { platform: 'xhs', publishStatus: 'idle' } },
      },
      {
        id: 'legacy_ready',
        title: '旧版已通过内容',
        body: '旧版正文二',
        platforms: ['douyin'],
        format: 'video',
        status: 'approved',
        ownerId: 'mem_me',
        reviewerId: 'mem_review',
        checks: { copy: true, material: true, compliance: true },
        targets: { douyin: { platform: 'douyin', publishStatus: 'idle' } },
      },
    ],
  };
  writeFileSync(store.DATA_FILE, JSON.stringify(v1, null, 2), 'utf8');
  const migrated = store.loadState();
  assert.equal(migrated.v, 3);
  assert.equal(migrated.members, undefined);
  assert.equal(migrated.activity, undefined);
  assert.equal(migrated.items.length, 2);
  const legacyReview = migrated.items.find((item) => item.id === 'legacy_review');
  assert.equal(legacyReview.status, 'draft');
  assert.equal(legacyReview.checks, undefined);
  assert.equal(legacyReview.ownerId, undefined);
  assert.equal(legacyReview.comments, undefined);
  assert.match(legacyReview.notes, /旧版审核意见：标题再短一点/);
  assert.match(legacyReview.notes, /旧版评论（王姐）：配图再亮一点/);
  assert.equal(migrated.accounts[0].ownerId, undefined);
  assert.equal(migrated.items.find((item) => item.id === 'legacy_ready').status, 'ready');
  const migratedDisk = JSON.parse(readFileSync(store.DATA_FILE, 'utf8'));
  assert.equal(migratedDisk.v, 3);
  assert.equal(migratedDisk.members, undefined);
  // Reset to the v2 seed for the rest of the test.
  store.saveState(store.seedState());

  // Seed shape --------------------------------------------------------------
  const seed = store.loadState();
  assert.equal(seed.v, 3);
  assert.equal(seed.items.length, 4);
  assert.equal(seed.accounts.length, 2);
  assert.equal(seed.members, undefined);
  assert.equal(seed.activity, undefined);
  assert.ok(seed.items.some((item) => item.status === 'draft'));
  assert.ok(seed.items.some((item) => item.status === 'ready'));
  assert.ok(seed.items.some((item) => item.status === 'published'));
  assert.ok(seed.items.every((item) => item.checks === undefined && item.ownerId === undefined));
  assert.ok(existsSync(store.DATA_FILE));

  // Create and mark ready — no team review gate -----------------------------
  const created = actions.runAction('create_item', {
    title: '个人版发布演练',
    body: '这是一次个人工作台发布演练。',
    platforms: ['xhs'],
    tags: ['演练', '#个人'],
    materials: [cover],
    notes: '给刚做自媒体的人看，语气轻一点。',
    dueDate: '2026-12-20',
  });
  const id = created.result.itemId;
  assert.equal(created.state.items[0].status, 'draft');
  assert.equal(created.state.items[0].tags.join(','), '演练,个人');
  assert.equal(created.state.items[0].targets.xhs.publishStatus, 'idle');
  assert.equal(created.state.items[0].notes, '给刚做自媒体的人看，语气轻一点。');
  assert.equal(created.state.items[0].checks, undefined);
  assert.equal(created.state.items[0].ownerId, undefined);
  expectFail(() => actions.runAction('begin_publish', { id, platform: 'xhs' }), /待发布/);
  expectFail(() => actions.runAction('review', { id, check: 'copy', done: true }), /未知操作/);
  expectFail(() => actions.runAction('member_add', { name: '小北' }), /未知操作/);

  actions.runAction('transition', { id, event: 'mark_ready' });
  const ready = store.loadState().items.find((item) => item.id === id);
  assert.equal(ready.status, 'ready');

  // Editing copy stays in ready (personal choice); publish validation still applies.
  const edited = actions.runAction('update_item', { id, body: '这是一次个人工作台发布演练。请核对文案。' });
  const editedItem = edited.state.items.find((item) => item.id === id);
  assert.equal(editedItem.status, 'ready');
  assert.equal(editedItem.revisions.length, 1);
  assert.equal(editedItem.revisions[0].body, '这是一次个人工作台发布演练。');
  const restoredRevision = actions.runAction('restore_revision', { id, revisionId: editedItem.revisions[0].id });
  const restoredItem = restoredRevision.state.items.find((item) => item.id === id);
  assert.equal(restoredItem.status, 'ready');
  assert.equal(restoredItem.body, '这是一次个人工作台发布演练。');
  assert.equal(restoredItem.revisions.length, 2);
  assert.equal(restoredItem.revisions[1].body, '这是一次个人工作台发布演练。请核对文案。');
  expectFail(() => actions.runAction('restore_revision', { id, revisionId: 'rev_missing' }), /找不到这个历史版本/);

  // Publish guards ----------------------------------------------------------
  expectFail(() => actions.runAction('begin_publish', { id, platform: 'xhs', visibility: 'public' }), /待确认登录/);
  const xhsAccount = actions.runAction('account_update', { id: 'acc_xhs_main', status: 'ready' }).state.accounts
    .find((account) => account.id === 'acc_xhs_main');
  assert.equal(xhsAccount.status, 'ready');
  expectFail(() => actions.runAction('begin_publish', { id, platform: 'xhs', visibility: 'friends' }), /可见范围/);

  const begun = actions.runAction('begin_publish', { id, platform: 'xhs', visibility: 'private', actor: '老陈' });
  const runId = begun.result.runId;
  assert.match(begun.result.prompt, /自媒体工作台/);
  assert.match(begun.result.prompt, /cua_run_code/);
  assert.match(begun.result.prompt, /仅自己可见/);
  assert.match(begun.result.prompt, /smw_publish_report/);
  assert.match(begun.result.prompt, /跳转到登录页/);
  assert.match(begun.result.prompt, /上传图文/);
  assert.match(begun.result.prompt, /重复追加/);
  assert.match(begun.result.prompt, /公开可见/);
  assert.match(begun.result.prompt, /内容形式：图文/);
  assert.match(begun.result.prompt, /smw_account_update/);
  assert.ok(begun.result.prompt.includes(cover));
  assert.equal(begun.state.items.find((item) => item.id === id).status, 'publishing');
  expectFail(() => actions.runAction('begin_publish', { id, platform: 'xhs' }), /发布中|不重复/);
  expectFail(() => actions.runAction('begin_publish', { id, platform: 'douyin' }), /没有选择平台|待发布/);
  expectFail(() => actions.runAction('update_item', { id, title: '不能改' }), /发布中/);
  expectFail(() => actions.runAction('publish_report', { runId, status: 'success', note: 'ok' }), /verified/);

  actions.runAction('publish_report', { runId, status: 'started', actor: '我' });
  const done = actions.runAction('publish_report', {
    runId,
    status: 'success',
    verified: true,
    postUrl: 'https://www.xiaohongshu.com/explore/test123',
    postId: 'test123',
    note: '已在作品列表看到',
  });
  const finalItem = done.state.items.find((item) => item.id === id);
  assert.equal(finalItem.status, 'published');
  assert.equal(finalItem.targets.xhs.publishStatus, 'published');
  assert.equal(finalItem.targets.xhs.postUrl, 'https://www.xiaohongshu.com/explore/test123');
  assert.equal(finalItem.targets.xhs.runs[0].verified, true);
  expectFail(() => actions.runAction('begin_publish', { id, platform: 'xhs' }), /已发布|只有|不重复/);
  expectFail(() => actions.runAction('publish_report', { runId, status: 'failed', note: '再试' }), /已经结束/);
  expectFail(() => actions.runAction('update_item', { id, title: '已发布不能改' }), /只读/);

  // Failure / blocked keeps the queue retryable ------------------------------
  const second = actions.runAction('create_item', {
    title: '阻塞演练',
    body: '这次会模拟被验证码卡住。',
    platforms: ['douyin'],
    materials: [cover],
  }).result.itemId;
  actions.runAction('transition', { id: second, event: 'mark_ready' });
  expectFail(() => actions.runAction('begin_publish', { id: second, platform: 'douyin' }), /待确认登录/);
  const dyProfile = actions.runAction('account_update', {
    id: 'acc_dy_main',
    status: 'ready',
    handle: '测试抖音昵称',
    browserProfile: '抖音B',
  }).result.account;
  assert.equal(dyProfile.browserProfile, '抖音B');
  assert.equal(dyProfile.browserMode, 'profile');
  const secondRun = actions.runAction('begin_publish', { id: second, platform: 'douyin' }).result;
  assert.match(secondRun.prompt, /同时发布/);
  assert.match(secondRun.prompt, /不同时发布/);
  assert.match(secondRun.prompt, /浏览器环境：Chrome\/Edge 个人资料\/窗口「抖音B」/);
  assert.match(secondRun.prompt, /测试抖音昵称/);
  assert.match(secondRun.prompt, /昵称不一致/);
  assert.match(secondRun.prompt, /status="blocked"/);
  const blocked = actions.runAction('publish_report', { runId: secondRun.runId, status: 'blocked', note: '抖音要求短信验证码，已停止' });
  const secondItem = blocked.state.items.find((item) => item.id === second);
  assert.equal(secondItem.status, 'ready');
  assert.equal(secondItem.targets.douyin.publishStatus, 'blocked');
  assert.match(secondItem.targets.douyin.error, /验证码/);
  // Retry creates a new run, not a duplicate of the closed one.
  const retry = actions.runAction('begin_publish', { id: second, platform: 'douyin' });
  assert.notEqual(retry.result.runId, secondRun.runId);
  expectFail(() => actions.runAction('publish_report', { runId: secondRun.runId, status: 'failed', note: '历史单' }), /不是该平台当前发布单|已经结束/);
  actions.runAction('publish_report', { runId: retry.result.runId, status: 'failed', note: '演练结束' });

  // A stuck publish run can be released from the details view without a new tool.
  const thirdRun = actions.runAction('begin_publish', { id: second, platform: 'douyin' }).result;
  const cancelled = actions.runAction('cancel_publish', { id: second, platform: 'douyin', reason: '测试解除卡住' });
  const thirdItem = cancelled.state.items.find((item) => item.id === second);
  assert.equal(thirdItem.status, 'ready');
  assert.equal(thirdItem.targets.douyin.publishStatus, 'failed');
  assert.match(thirdItem.targets.douyin.error, /测试解除卡住/);
  assert.equal(thirdItem.targets.douyin.runs.find((run) => run.id === thirdRun.runId).status, 'failed');
  expectFail(() => actions.runAction('cancel_publish', { id: second, platform: 'douyin' }), /当前没有进行中的发布单/);
  expectFail(() => actions.runAction('publish_report', { runId: thirdRun.runId, status: 'success', verified: true, note: '已解除' }), /已经结束/);
  const loginPrompt = actions.runAction('login_check_prompt', {}).result.prompt;
  assert.match(loginPrompt, /smw_account_update/);
  assert.match(loginPrompt, /小红书/);
  assert.match(loginPrompt, /不要输入或询问密码/);
  assert.match(loginPrompt, /浏览环境=Chrome\/Edge 个人资料\/窗口「抖音B」/);
  const polishPrompt = actions.runAction('skill_prompt', { id: second, skill: 'text-polish' }).result.prompt;
  assert.match(polishPrompt, /text-polish/);
  assert.match(polishPrompt, /smw_update/);
  assert.match(polishPrompt, /不编造经历或数据/);
  assert.match(polishPrompt, /不要发布/);
  const aitoPrompt = actions.runAction('skill_prompt', { id: second, skill: 'aitoearn' }).result.prompt;
  assert.match(aitoPrompt, /aitoearn/);
  assert.match(aitoPrompt, /OAuth/);
  assert.match(aitoPrompt, /积分/);
  assert.match(aitoPrompt, /不要把这条内容在 aitoearn 里发布/);
  expectFail(() => actions.runAction('skill_prompt', { id: second, skill: 'unknown-skill' }), /不支持的创作技能/);
  expectFail(() => actions.runAction('skill_prompt', { id, skill: 'text-polish' }), /只读/);

  // Writing prompt uses notes and never changes content -----------------------
  const wp = actions.runAction('writing_prompt', { id: second });
  assert.match(wp.result.prompt, new RegExp(second));
  assert.match(wp.result.prompt, /smw_update/);

  // Monitoring: platform status and metrics snapshots ------------------------
  const monitored = actions.runAction('monitor_report', { id, platform: 'xhs', state: 'reviewing', note: '仅自己可见 · 审核中' });
  assert.equal(monitored.result.moderationState, 'reviewing');
  expectFail(() => actions.runAction('monitor_report', { id, platform: 'xhs', state: 'bogus' }), /平台状态只能是/);
  expectFail(() => actions.runAction('monitor_report', { id: second, platform: 'douyin', state: 'live' }), /已发布成功/);
  expectFail(() => actions.runAction('monitor_report', { id, platform: 'xhs' }), /至少提供/);
  expectFail(() => actions.runAction('monitor_report', { id, platform: 'xhs', metrics: { likes: -1 } }), /非负数字/);
  const met1 = actions.runAction('monitor_report', { id, platform: 'xhs', metrics: { views: 120, likes: 8, comments: 2, favorites: 3, shares: 1 } });
  assert.equal(met1.result.metrics.views, 120);
  actions.runAction('monitor_report', { id, platform: 'xhs', state: 'live', note: '已公开', metrics: { views: 180, likes: 12, comments: 3, favorites: 5, shares: 2 } });
  const monitoredState = store.loadState();
  const monitoredTarget = monitoredState.items.find((item) => item.id === id).targets.xhs;
  assert.equal(monitoredTarget.moderation.state, 'live');
  assert.equal(monitoredTarget.metricsHistory.length, 2);
  assert.equal(monitoredTarget.metrics.likes, 12);
  const monitorSummary = store.monitorOverview(monitoredState);
  const monitoredPost = monitorSummary.posts.find((post) => post.itemId === id && post.platform === 'xhs');
  assert.equal(monitoredPost.moderationState, 'live');
  assert.equal(monitoredPost.deltas.views, 60);
  assert.equal(monitoredPost.deltas.likes, 4);
  assert.ok(monitorSummary.publishedTargets >= 1);
  const monitorPromptText = actions.runAction('monitor_prompt', {}).result.prompt;
  assert.match(monitorPromptText, /smw_monitor_report/);
  assert.match(monitorPromptText, /个人版发布演练/);
  assert.match(monitorPromptText, /只读/);
  assert.match(monitorPromptText, /messages/);
  expectFail(() => actions.runAction('monitor_report', { id, platform: 'xhs', metrics: { messages: -1 } }), /非负数字/);
  const metWithMessages = actions.runAction('monitor_report', { id, platform: 'xhs', metrics: { views: 180, comments: 3, messages: 2 } });
  assert.equal(metWithMessages.result.metrics.messages, 2);

  // Account-level inbox tracking is separate from per-post metrics ----------
  const inbox1 = actions.runAction('inbox_report', {
    accountId: xhsAccount.id,
    metrics: { unread: 3, newToday: 2, conversations: 10, note: '消息页只读数量' },
  });
  assert.equal(inbox1.result.inbox.unread, 3);
  assert.equal(inbox1.result.inbox.newToday, 2);
  const inbox2 = actions.runAction('inbox_report', {
    accountId: xhsAccount.id,
    metrics: { unread: 1, newToday: 4, conversations: 11 },
  });
  assert.equal(inbox2.result.inbox.conversations, 11);
  const inboxState = store.loadState();
  assert.equal(inboxState.accounts.find((account) => account.id === xhsAccount.id).inboxHistory.length, 2);
  const inboxSummary = store.monitorOverview(inboxState);
  const xhsInbox = inboxSummary.inboxes.find((row) => row.accountId === xhsAccount.id);
  assert.equal(xhsInbox.inbox.unread, 1);
  assert.equal(xhsInbox.deltas.unread, -2);
  assert.equal(xhsInbox.deltas.newToday, 2);
  assert.ok(inboxSummary.inboxTotals.captured >= 1);
  assert.ok(inboxSummary.inboxTotals.unread >= 1);
  assert.ok(inboxSummary.latestInboxCapture);
  expectFail(() => actions.runAction('inbox_report', { accountId: 'acc_missing', metrics: { unread: 1 } }), /找不到这个账号/);
  expectFail(() => actions.runAction('inbox_report', { accountId: xhsAccount.id, metrics: {} }), /至少要有一个数值/);
  expectFail(() => actions.runAction('inbox_report', { accountId: xhsAccount.id, metrics: { unread: -1 } }), /非负数字/);
  const inboxPromptText = actions.runAction('inbox_prompt', {}).result.prompt;
  assert.match(inboxPromptText, /smw_inbox_report/);
  assert.match(inboxPromptText, /不要打开具体聊天/);
  assert.match(inboxPromptText, new RegExp(`accountId=${xhsAccount.id}`));
  const xhsInboxPrompt = actions.runAction('inbox_prompt', { platform: 'xhs' }).result.prompt;
  assert.match(xhsInboxPrompt, /小红书/);
  assert.doesNotMatch(xhsInboxPrompt, /抖音账号/);
  const oneClickPrompt = actions.runAction('tracking_prompt', {}).result.prompt;
  assert.match(oneClickPrompt, /一键刷新数据/);
  assert.match(oneClickPrompt, /smw_monitor_report/);
  assert.match(oneClickPrompt, /smw_inbox_report/);
  assert.match(oneClickPrompt, /先刷新每条作品/);

  // Accounts, no team -------------------------------------------------------
  const addedAccount = actions.runAction('account_add', {
    platform: 'xhs',
    name: '小红书·测试号',
    browserProfile: '小红书-测试资料',
    status: 'pending',
    defaultVisibility: 'private',
  }).result.account;
  assert.equal(addedAccount.platform, 'xhs');
  assert.equal(addedAccount.browserMode, 'profile');
  assert.equal(addedAccount.browserProfile, '小红书-测试资料');
  assert.equal(addedAccount.ownerId, undefined);
  assert.ok(store.loadState().accounts.some((account) => account.id === addedAccount.id));
  assert.equal(store.loadState().members, undefined);
  assert.ok(store.monitorOverview(store.loadState()).alerts.some((alert) => alert.kind === 'account-not-ready'), 'pending XHS test account should show as an account alert');
  // Firefox Multi-Account Containers binding -------------------------------
  expectFail(() => actions.runAction('account_update', { id: 'acc_dy_main', browserMode: 'firefox-container' }), /容器名称/);
  const ffAccount = actions.runAction('account_update', {
    id: 'acc_dy_main',
    browserMode: 'firefox-container',
    firefoxContainer: '抖音-FF-A',
    handle: 'FF抖音昵称',
  }).result.account;
  assert.equal(ffAccount.browserMode, 'firefox-container');
  assert.equal(ffAccount.firefoxContainer, '抖音-FF-A');
  const ffRun = actions.runAction('begin_publish', { id: second, platform: 'douyin' }).result;
  assert.match(ffRun.prompt, /浏览器环境：Firefox 多账号容器「抖音-FF-A」/);
  assert.match(ffRun.prompt, /Firefox/);
  assert.match(ffRun.prompt, /Multi-Account Containers/);
  assert.match(ffRun.prompt, /FF抖音昵称/);
  assert.match(ffRun.prompt, /当前标签页属于该容器/);
  assert.match(ffRun.prompt, /status="blocked"/);
  const ffLogin = actions.runAction('login_check_prompt', { accountId: 'acc_dy_main' }).result.prompt;
  assert.match(ffLogin, /浏览环境=Firefox 多账号容器「抖音-FF-A」/);
  assert.match(ffLogin, /只在 Firefox 对应容器的标签页/);
  const ffInbox = actions.runAction('inbox_prompt', { platform: 'douyin' }).result.prompt;
  assert.match(ffInbox, /浏览环境=Firefox 多账号容器「抖音-FF-A」/);
  assert.match(ffInbox, /必须在对应容器标签页中打开页面/);
  const ffSetup = actions.runAction('firefox_setup_prompt', {}).result.prompt;
  assert.match(ffSetup, /Firefox 多账号容器准备/);
  assert.match(ffSetup, /抖音-FF-A/);
  assert.match(ffSetup, /Multi-Account Containers/);
  assert.match(ffSetup, /让用户自己在这个容器里完成登录/);
  assert.match(ffSetup, /smw_account_update/);
  assert.match(ffSetup, /status 改为 "ready"/);
  expectFail(() => actions.runAction('firefox_setup_prompt', { accountIds: [addedAccount.id] }), /还没有绑定 Firefox 多账号容器的账号/);
  actions.runAction('publish_report', { runId: ffRun.runId, status: 'failed', note: 'Firefox 容器测试结束' });

  // Maimai: text-only public dynamic, 20-char title, 1000-char body -----------
  expectFail(() => actions.runAction('account_add', { platform: 'maimai', name: '脉脉·私密测试', defaultVisibility: 'private' }), /默认可见范围不合法/);
  const maimaiAccount = actions.runAction('account_add', {
    platform: 'maimai',
    name: '脉脉·测试号',
    status: 'ready',
    defaultVisibility: 'public',
  }).result.account;
  assert.equal(maimaiAccount.platform, 'maimai');
  assert.equal(maimaiAccount.defaultVisibility, 'public');
  const maimaiItemId = actions.runAction('create_item', {
    title: '脉脉发布演练',
    body: '这是一条只发脉脉的文字动态。',
    platforms: ['maimai'],
    notes: '脉脉测试：公开发布',
  }).result.itemId;
  actions.runAction('transition', { id: maimaiItemId, event: 'mark_ready' });
  expectFail(() => actions.runAction('begin_publish', { id: maimaiItemId, platform: 'maimai', visibility: 'private' }), /可见范围只能是/);
  const maimaiRun = actions.runAction('begin_publish', { id: maimaiItemId, platform: 'maimai' }).result;
  assert.equal(maimaiRun.visibility, 'public');
  assert.match(maimaiRun.prompt, /脉脉/);
  assert.match(maimaiRun.prompt, /发动态/);
  assert.match(maimaiRun.prompt, /分享你此刻的想法/);
  assert.match(maimaiRun.prompt, /含AI辅助创作/);
  assert.match(maimaiRun.prompt, /没有「仅自己可见」选项/);
  actions.runAction('publish_report', { runId: maimaiRun.runId, status: 'success', verified: true, note: '脉脉动态已出现，已核实' });
  assert.equal(store.loadState().items.find((item) => item.id === maimaiItemId).status, 'published');

  // Tool table and one end-to-end read --------------------------------------
  const defs = tools.createTools();
  assert.equal(defs.length, 12);
  assert.deepEqual(defs.map((def) => def.name).sort(), [
    'smw_account_add',
    'smw_account_update',
    'smw_begin_publish',
    'smw_clear_samples',
    'smw_create',
    'smw_get',
    'smw_inbox_report',
    'smw_list',
    'smw_monitor_report',
    'smw_publish_report',
    'smw_transition',
    'smw_update',
  ]);
  assert.ok(!defs.some((def) => def.name === 'smw_review'));
  const listText = await defs.find((def) => def.name === 'smw_list').execute({ resource: 'stats' }, { signal: { throwIfAborted() {} } });
  assert.match(listText, /工作台统计/);
  assert.match(listText, /草稿/);
  const monitorListText = await defs.find((def) => def.name === 'smw_list').execute({ resource: 'monitor' }, { signal: { throwIfAborted() {} } });
  assert.match(monitorListText, /发布数据监控/);
  assert.match(monitorListText, /个人版发布演练/);
  assert.match(monitorListText, /作品私信=/);
  assert.match(monitorListText, /账号级私信/);
  const inboxToolText = await defs.find((def) => def.name === 'smw_inbox_report').execute({
    accountId: xhsAccount.id,
    metrics: { unread: 5, newToday: 1, conversations: 12, note: '消息页只读' },
  }, { signal: { throwIfAborted() {} } });
  assert.match(inboxToolText, /账号级私信数据/);
  assert.match(inboxToolText, /未读 5/);
  const createdByTool = await defs.find((def) => def.name === 'smw_create').execute({ title: '工具创建', body: '正文' }, { signal: { throwIfAborted() {} } });
  assert.match(createdByTool, /已创建内容/);
  assert.match(createdByTool, /草稿/);

  // Model reply parsing -----------------------------------------------------
  const draft = writing.normalizeDraft('```json\n' + JSON.stringify({
    title: '这是一个很长的工作标题超过二十个字需要被截断',
    titleXhs: '这是一个非常非常长的小红书标题超过二十字',
    body: 'x'.repeat(1200),
    captionDouyin: 'y'.repeat(1200),
    tags: ['#热红酒', '周末', '热红酒'],
  }) + '\n```');
  assert.equal(Array.from(draft.titleXhs).length, 20);
  assert.equal(Array.from(draft.title).length, 20);
  assert.equal(Array.from(draft.body).length, 1000);
  assert.equal(Array.from(draft.captionDouyin).length, 1000);
  assert.equal(draft.tags.join(','), '热红酒,周末');
  expectFail(() => writing.normalizeDraft('not json at all'), /不是有效 JSON/);

  // Persistence and sample clearing ----------------------------------------
  const raw = JSON.parse(readFileSync(store.DATA_FILE, 'utf8'));
  assert.equal(raw.v, 3);
  assert.equal(raw.members, undefined);
  assert.ok(raw.items.some((item) => item.id === id && item.status === 'published'));
  expectFail(() => actions.runAction('clear_samples', {}), /confirm:true/);
  const cleared = actions.runAction('clear_samples', { confirm: true });
  assert.equal(cleared.result.removed, 4);
  assert.equal(cleared.state.items.length, 4); // three real items + one created by tool
  assert.equal(cleared.state.accounts.length, 4);
  assert.equal(cleared.state.members, undefined);

  console.log('selfmedia-workbench core tests passed');
} finally {
  try { rmSync(home, { recursive: true, force: true }); } catch (err) { /* best effort */ }
}

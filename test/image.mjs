import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const home = mkdtempSync(join(tmpdir(), 'smw-image-test-'));
process.env.DSH_HOME = home;

const settings = await import('../settings.js');
const imagegen = await import('../imagegen.js');

const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const SECRET = 'sk-secret-123456';

let lastRequest = null;
const server = createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => { raw += chunk; });
  req.on('end', () => {
    let body = {};
    try { body = JSON.parse(raw || '{}'); } catch (err) { body = {}; }
    const record = { url: req.url, method: req.method, auth: req.headers.authorization, headers: req.headers, body };
    if (req.method === 'POST') lastRequest = record;
    if (req.method === 'GET' && req.url === '/images/result.png') {
      res.setHeader('content-type', 'image/png');
      res.end(Buffer.from(PNG_1X1, 'base64'));
      return;
    }
    res.setHeader('content-type', 'application/json; charset=utf-8');
    if (req.method !== 'POST' || !req.url.endsWith('/images/generations')) {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: { message: 'not found' } }));
      return;
    }
    if (body.prompt && body.prompt.includes('unauthorized')) {
      res.statusCode = 401;
      res.end(JSON.stringify({ error: { message: `Incorrect API key provided: ${SECRET}` } }));
      return;
    }
    if (body.prompt && body.prompt.includes('empty')) {
      res.end(JSON.stringify({ data: [] }));
      return;
    }
    if (body.image_size) {
      res.end(JSON.stringify({ images: [{ url: `http://${req.headers.host}/images/result.png` }], seed: 1 }));
      return;
    }
    res.end(JSON.stringify({ created: 1, data: [{ b64_json: PNG_1X1 }] }));
  });
});

try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  // Before configuration: public state is empty and generation explains what to fill in.
  const initial = settings.publicImageSettings();
  assert.equal(initial.ready, false);
  assert.equal(initial.hasKey, false);
  assert.equal(initial.provider, 'volcengine', 'new settings default to the Volcengine Ark preset');
  await assert.rejects(() => imagegen.generateImage({ prompt: 'test' }), /还没有配置生图模型/);

  // Invalid settings are rejected.
  assert.throws(() => settings.updateImageSettings({ baseUrl: 'ftp://example.com/v1', model: 'img', apiKey: SECRET }), /http/);
  assert.throws(() => settings.updateImageSettings({ baseUrl: `http://127.0.0.1:${port}/v1`, model: '', apiKey: SECRET }), /模型名/);
  assert.throws(() => settings.updateImageSettings({ baseUrl: `http://127.0.0.1:${port}/v1`, model: 'img' }), /API Key/);

  const saved = settings.updateImageSettings({
    provider: 'openai',
    baseUrl: `http://127.0.0.1:${port}/v1/images/generations`,
    model: 'test-image-model',
    apiKey: SECRET,
    size: '1024x1024',
  });
  assert.equal(saved.ready, true);
  assert.equal(saved.provider, 'openai');
  assert.equal(saved.hasKey, true);
  assert.equal(saved.keyHint, '3456');
  assert.equal(saved.baseUrl, `http://127.0.0.1:${port}/v1`);
  assert.ok(!JSON.stringify(saved).includes(SECRET), 'public settings must not expose the API key');
  assert.equal(settings.getImageSettings().apiKey, SECRET, 'host-only settings keep the key');

  // Saving again without a key keeps the existing secret.
  const changedModel = settings.updateImageSettings({ baseUrl: saved.baseUrl, model: 'another-image-model', size: '1536x1024' });
  assert.equal(changedModel.ready, true);
  assert.equal(changedModel.keyHint, '3456');
  assert.equal(settings.getImageSettings().apiKey, SECRET);
  settings.updateImageSettings({ model: 'test-image-model', size: '1024x1024' });
  assert.throws(
    () => settings.updateImageSettings({ baseUrl: `http://127.0.0.1:${port}/v2`, model: 'test-image-model' }),
    /接口地址变了/,
    'a saved key must not be reused after the base URL changes',
  );

  // Test an unsaved candidate: one real image request, validated then discarded.
  const tested = await imagegen.testImageConnection({ model: 'test-image-model', size: '1024x1024' });
  assert.equal(tested.ok, true);
  assert.equal(tested.kind, 'image/png');
  assert.ok(tested.bytes > 0);
  assert.ok(tested.elapsedMs >= 0);
  assert.equal(lastRequest.auth, `Bearer ${SECRET}`, 'same-base test can reuse the saved key');
  assert.match(lastRequest.body.prompt, /light-gray square/i);
  assert.equal('watermark' in lastRequest.body, false, 'generic OpenAI-compatible mode does not send Ark-only fields');
  assert.equal('response_format' in lastRequest.body, false);
  assert.equal(existsSync(imagegen.GENERATED_DIR), false, 'connectivity test does not save the test image');

  const candidateTest = await imagegen.testImageConnection({
    baseUrl: `http://127.0.0.1:${port}/v1`,
    model: 'candidate-image-model',
    apiKey: 'sk-candidate-123456',
  });
  assert.equal(candidateTest.ok, true);
  assert.equal(candidateTest.model, 'candidate-image-model');
  assert.equal(lastRequest.auth, 'Bearer sk-candidate-123456');
  assert.equal(settings.getImageSettings().model, 'test-image-model', 'testing unsaved values does not change settings');
  await assert.rejects(
    () => imagegen.testImageConnection({ baseUrl: `http://127.0.0.1:${port}/v2`, model: 'candidate-image-model' }),
    /新的接口地址/,
    'a different base URL requires a newly entered key',
  );

  const result = await imagegen.generateImage({ prompt: '一幅用于测试的极简封面图' });
  assert.equal(lastRequest.url, '/v1/images/generations');
  assert.equal(lastRequest.method, 'POST');
  assert.equal(lastRequest.auth, `Bearer ${SECRET}`);
  assert.equal(lastRequest.body.model, 'test-image-model');
  assert.equal(lastRequest.body.size, '1024x1024');
  assert.match(lastRequest.body.prompt, /极简封面图/);
  assert.ok(existsSync(result.path), 'generated image is saved to an absolute path');
  assert.equal(result.kind, 'image');
  assert.equal(result.model, 'test-image-model');
  assert.ok(result.bytes > 0);
  assert.equal(readFileSync(result.path).subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.ok(!result.path.includes(SECRET));

  await assert.rejects(
    () => imagegen.generateImage({ prompt: 'unauthorized request' }),
    (err) => {
      assert.match(String(err.message), /API Key 无效/);
      assert.ok(!String(err.message).includes(SECRET), 'upstream errors must redact the API key');
      return true;
    },
  );
  await assert.rejects(() => imagegen.generateImage({ prompt: 'empty result' }), /没有返回图片/);
  await assert.rejects(() => imagegen.generateImage({ prompt: '   ' }), /先写一句画面描述/);

  // Clearing the key makes the settings not ready again.
  const cleared = settings.updateImageSettings({ clearKey: true });
  assert.equal(cleared.ready, false);
  assert.equal(cleared.hasKey, false);
  await assert.rejects(() => imagegen.testImageConnection({ baseUrl: '', model: '', apiKey: '' }), /请先填写接口地址/);

  // Volcengine Ark preset: documented sizes, explicit watermark and response_format.
  assert.throws(() => settings.updateImageSettings({
    provider: 'volcengine',
    baseUrl: `http://127.0.0.1:${port}/api/v3`,
    model: 'doubao-seedream-4-0-250828',
    apiKey: SECRET,
    size: '512x512',
  }), /方舟图片尺寸/);
  const arkSaved = settings.updateImageSettings({
    provider: 'volcengine',
    baseUrl: `http://127.0.0.1:${port}/api/v3`,
    model: 'doubao-seedream-4-0-250828',
    apiKey: SECRET,
    size: '2K',
    watermark: true,
  });
  assert.equal(arkSaved.provider, 'volcengine');
  assert.equal(arkSaved.size, '2K');
  assert.equal(arkSaved.watermark, true);
  const arkResult = await imagegen.generateImage({ prompt: '火山方舟生图测试' });
  assert.equal(lastRequest.url, '/api/v3/images/generations');
  assert.equal(lastRequest.body.model, 'doubao-seedream-4-0-250828');
  assert.equal(lastRequest.body.size, '2K');
  assert.equal(lastRequest.body.watermark, true);
  assert.equal(lastRequest.body.response_format, 'url');
  assert.equal(lastRequest.body.sequential_image_generation, undefined, 'do not send group-image fields unsupported by Seedream 5.x');
  assert.ok(existsSync(arkResult.path));
  assert.equal(arkResult.provider, 'volcengine');
  settings.updateImageSettings({ watermark: false });
  const arkPlainTest = await imagegen.testImageConnection({});
  assert.equal(arkPlainTest.provider, 'volcengine');
  assert.equal(lastRequest.body.watermark, false);
  assert.equal(lastRequest.body.size, '2K');
  const arkCandidate = await imagegen.testImageConnection({
    provider: 'volcengine',
    baseUrl: `http://127.0.0.1:${port}/api/v3`,
    model: 'candidate-endpoint',
    apiKey: 'sk-candidate-ark-123456',
    size: '1.5K',
    watermark: true,
  });
  assert.equal(arkCandidate.ok, true);
  assert.equal(arkCandidate.size, '1.5K');
  assert.equal(lastRequest.auth, 'Bearer sk-candidate-ark-123456');
  assert.equal(lastRequest.body.size, '1.5K');
  assert.equal(lastRequest.body.watermark, true);

  // Aliyun Bailian Qwen-Image: OpenAI-compatible with response_format/watermark.
  settings.updateImageSettings({
    provider: 'aliyun',
    baseUrl: `http://127.0.0.1:${port}/compatible-mode/v1`,
    model: 'qwen-image-3.0',
    apiKey: SECRET,
    size: 'auto',
  });
  const aliyunResult = await imagegen.generateImage({ prompt: '百炼生图测试' });
  assert.equal(lastRequest.url, '/compatible-mode/v1/images/generations');
  assert.equal(lastRequest.body.model, 'qwen-image-3.0');
  assert.equal(lastRequest.body.size, 'auto');
  assert.equal(lastRequest.body.n, 1);
  assert.equal(lastRequest.body.response_format, 'url');
  assert.equal(lastRequest.body.watermark, false);
  assert.equal(aliyunResult.provider, 'aliyun');
  assert.throws(() => settings.updateImageSettings({ provider: 'aliyun', model: 'qwen-image-3.0', size: '256x256' }), /百炼 qwen-image/);
  assert.equal(settings.isValidImageSize('aliyun', '2048x2048'), true);
  assert.equal(settings.isValidImageSize('aliyun', '1024x1536'), true);
  assert.equal(settings.isValidImageSize('aliyun', '3000x3000'), false);

  // Zhipu BigModel GLM-Image: no n/response_format fields, size follows GLM rules.
  settings.updateImageSettings({
    provider: 'zhipu',
    baseUrl: `http://127.0.0.1:${port}/api/paas/v4`,
    model: 'glm-image',
    apiKey: SECRET,
    size: '1280x1280',
  });
  assert.equal(settings.isValidImageSize('zhipu', '1000x1000', 'glm-image'), false);
  assert.equal(settings.isValidImageSize('zhipu', '1280x1280', 'glm-image'), true);
  assert.equal(settings.isValidImageSize('zhipu', '1024x1536', 'glm-image'), true);
  const zhipuResult = await imagegen.generateImage({ prompt: '智谱生图测试' });
  assert.equal(lastRequest.url, '/api/paas/v4/images/generations');
  assert.equal(lastRequest.body.model, 'glm-image');
  assert.equal(lastRequest.body.size, '1280x1280');
  assert.equal('n' in lastRequest.body, false);
  assert.equal('response_format' in lastRequest.body, false);
  assert.equal('watermark' in lastRequest.body, false);
  assert.equal(zhipuResult.provider, 'zhipu');

  // SiliconFlow: image_size field, images[] response, watermark moved to a header.
  const siliconSaved = settings.updateImageSettings({
    provider: 'siliconflow',
    baseUrl: `http://127.0.0.1:${port}/v1`,
    model: 'Kwai-Kolors/Kolors',
    apiKey: SECRET,
    size: '1024x1024',
    watermark: false,
  });
  assert.equal(siliconSaved.provider, 'siliconflow');
  const siliconResult = await imagegen.generateImage({ prompt: '硅基流动生图测试' });
  assert.equal(lastRequest.url, '/v1/images/generations');
  assert.equal(lastRequest.body.image_size, '1024x1024');
  assert.equal('size' in lastRequest.body, false);
  assert.equal('n' in lastRequest.body, false);
  assert.equal(lastRequest.headers['x-enable-watermark'], '0');
  assert.ok(existsSync(siliconResult.path));
  assert.equal(siliconResult.provider, 'siliconflow');
  settings.updateImageSettings({ watermark: true });
  const siliconTest = await imagegen.testImageConnection({});
  assert.equal(siliconTest.provider, 'siliconflow');
  assert.equal(lastRequest.headers['x-enable-watermark'], '1');

  // Old settings without a provider field are inferred from the Base URL.
  writeFileSync(settings.SETTINGS_FILE, JSON.stringify({
    image: { baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'legacy-model', apiKey: 'legacy-key', size: '2K' },
  }), 'utf8');
  const legacy = settings.publicImageSettings();
  assert.equal(legacy.provider, 'volcengine');
  assert.equal(legacy.watermark, false);
  writeFileSync(settings.SETTINGS_FILE, JSON.stringify({
    image: { baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-image-3.0', apiKey: 'legacy-key', size: '1024x1536' },
  }), 'utf8');
  assert.equal(settings.publicImageSettings().provider, 'aliyun');
  writeFileSync(settings.SETTINGS_FILE, JSON.stringify({
    image: { baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-image', apiKey: 'legacy-key', size: '1024x1536' },
  }), 'utf8');
  assert.equal(settings.publicImageSettings().provider, 'zhipu');

  console.log('selfmedia-workbench image tests passed');
} finally {
  await new Promise((resolve) => server.close(resolve));
  try { rmSync(home, { recursive: true, force: true }); } catch (err) { /* best effort */ }
}

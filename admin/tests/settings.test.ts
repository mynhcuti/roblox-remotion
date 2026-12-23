import assert from 'node:assert/strict';
import {once} from 'node:events';
import fs from 'node:fs';
import type {AddressInfo} from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {googleStatus, returnPath} from '../src/pages/SettingsPage';

test('Connection status hides credentials for configured, connected and expired sessions', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'factory-settings-'));
  const env = path.join(dir, '.env');
  const tokens = path.join(dir, '.oauth-tokens.json');
  const keys = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'ROBLOX_API_KEY', 'ROBLOX_COOKIE', 'NODE_ENV', 'FACTORY_TEST_DIR'];
  const previous = keys.map(key => process.env[key]);
  t.after(() => {
    keys.forEach((key, i) => {
      if (previous[i] === undefined) delete process.env[key];
      else process.env[key] = previous[i];
    });
    fs.rmSync(dir, {recursive: true, force: true});
  });
  for (const key of keys) delete process.env[key];
  process.env.NODE_ENV = 'test';
  process.env.FACTORY_TEST_DIR = dir;
  const {app} = await import('../server/index');
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  async function status(route = '/api/auth/google/status') {
    const data = await (await fetch(base + route)).json();
    assert.doesNotMatch(JSON.stringify(data), /PRIVATE|preview/i);
    return data;
  }
  assert.equal(googleStatus(await status()), 'Chưa cấu hình');
  const config = 'GOOGLE_CLIENT_ID=PRIVATE_ID_EXAMPLE\nGOOGLE_CLIENT_SECRET=PRIVATE_SECRET\nROBLOX_API_KEY=PRIVATE_KEY\n';
  fs.writeFileSync(env, config);
  assert.equal(googleStatus(await status()), 'Chưa đăng nhập');
  assert.deepEqual(await status('/api/model-factory/auth/status'), {mode: 'api_key', configured: true});
  const token = {access_token: 'PRIVATE_TOKEN', expires_at: Date.now() + 600000, scope: 'youtube.upload'};
  fs.writeFileSync(tokens, JSON.stringify(token));
  assert.match(googleStatus(await status()), /Đã kết nối/);
  fs.writeFileSync(tokens, JSON.stringify({...token, expires_at: 0}));
  assert.match(googleStatus(await status()), /hết hạn/);
  assert.equal(fs.readFileSync(env, 'utf8'), config);
});

test('Settings returns to the selected project, role or period without passing OAuth parameters', () => {
  const back = (search: string) => returnPath(new URLSearchParams(search));
  assert.equal(back('?from=analytics&range=7d&oauthError=cancel'), '?tab=analytics&range=7d');
  assert.equal(back('?from=studio&project=short&step=publish'), '?tab=studio&project=short&step=publish');
  assert.equal(back('?from=model-factory&job=31&project=test&role=lead&item=asset:12'),
    '?tab=model-factory&job=31&project=test&role=lead&item=asset%3A12&from=catalog');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';

test('Local panel workflow uses temporary files and mock worker only', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'factory-api-'));
  process.env.NODE_ENV = 'test';
  process.env.FACTORY_TEST_DIR = path.join(dir, 'admin');
  const {app} = await import('../server/index');
  const launched: string[][] = [];
  let fail = false;
  app.locals.testRunner = async (root: string, cmd: string, args: string[]) => {
    assert.equal(root, dir);
    launched.push(args);
    if (fail) throw Error('fixture failed');
    if (args.includes('--out-wav')) {
      const script = JSON.parse(fs.readFileSync(args[args.indexOf('--script') + 1], 'utf8'));
      fs.writeFileSync(args[args.indexOf('--out-wav') + 1], 'wav');
      fs.writeFileSync(
        args[args.indexOf('--out-json') + 1],
        JSON.stringify({
          fps: 30,
          durationInFrames: 1200,
          durationInSeconds: 40,
          beatTimings: script.beats.map((b: any, i: number) => ({...b, startSec: i, endSec: i + 1})),
        }),
      );
    } else fs.writeFileSync(args[4], args[1]);
  };
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    if (dir.startsWith(path.join(os.tmpdir(), 'factory-api-'))) fs.rmSync(dir, {recursive: true, force: true});
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw Error('No listener');
  async function api(route: string, body?: unknown, method = body ? 'POST' : 'GET', status = 200) {
    const response = await fetch('http://127.0.0.1:' + (addr as any).port + '/api/' + route, {
      method,
      headers: {'content-type': 'application/json'},
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data).slice(0, 130));
    return data;
  }
  const topic = 'The only way through the enchanted forest';
  const [a, b] = await Promise.all(
    [topic, topic + ' tomorrow'].map(async (title, i) => {
      await delay(i * 50);
      return api('pipeline/draft', {topic: title}, 'POST', i === 0 ? 201 : 409);
    }),
  );
  const {slug} = a;
  assert.equal(b.slug, slug);
  const storyUrl = 'stories/' + slug;
  const prev = await api(storyUrl);
  const copy = await api('pipeline/draft', {topic, createCopy: true}, 'POST', 201);
  assert.notEqual(copy.slug, slug);
  assert.equal((await api(storyUrl)).revision, prev.revision);
  await api('pipeline/draft', {topic: 'The Party Law'.replace('The ', '')}, 'POST', 409);
  const auto = await api('pipeline/auto', {topic: 'an idea'}, 'POST', 201);
  assert.ok(auto.story.needsReview);
  const modified = {
    ...prev.story,
    needsReview: false,
    beats: prev.story.beats.slice(0, 2),
    castAssignments: {protagonist: {kind: 'huss'}, secondary: {kind: 'huss'}},
  };
  const updated = await api(storyUrl, {story: modified, revision: prev.revision}, 'PUT');
  assert.ok(updated.story.needsReview);
  await api(storyUrl, {...prev, approve: true}, 'PUT', 409);
  for (const action of ['tts', 'thumbnail', 'render', 'run'])
    await api('pipeline/' + action, {slug, revision: updated.revision}, 'POST', 400);
  assert.equal(launched.length, 0);
  const approved = await api(storyUrl, {...updated, approve: true}, 'PUT');
  assert.equal(approved.story.needsReview, false);
  async function execute() {
    await api('pipeline/run', {slug, revision: approved.revision});
    for (let i = 0; i < 80; i++) {
      const result = (await api('runs')).runs.at(-1);
      if (result.status !== 'running') return result;
      await delay(10);
    }
    throw Error('timeout');
  }
  const done = await execute();
  assert.equal(done.status, 'done', done.message);
  assert.equal(launched.length, 3);
  assert.equal(launched[0][launched[0].indexOf('--pitch-factor') + 1], '1.1');
  const project = async () => (await api('projects')).projects.find((p: any) => p.slug === slug);
  const p = await project();
  assert.equal(p.artifacts.video.state, 'current');
  assert.equal(p.artifacts.audio.state, 'current');
  fail = true;
  assert.equal((await execute()).status, 'error');
  assert.equal((await project()).artifacts.video.version, done.id);
  const invalid = await api(
    storyUrl,
    {story: {...approved.story, roles: [{id: 'protagonist', label: 'main'}]}, revision: approved.revision},
    'PUT',
    400,
  );
  assert.ok(invalid.error);
  const next = await api(
    storyUrl,
    {story: {...approved.story, baseSpeed: 1.25}, revision: approved.revision},
    'PUT',
  );
  assert.equal((await project()).artifacts.audio.state, 'stale');
  const cleanup = 'projects/' + slug + '/cleanup';
  const {files} = await api(cleanup + '?mode=all');
  assert.ok(files.includes('out/' + slug + '.mp4'));
  await api(cleanup, {mode: 'all', files: [], revision: next.revision}, 'POST', 409);
  assert.ok((await project()).hasVideo);
  await api(cleanup, {mode: 'all', files, revision: next.revision});
  assert.ok(!(await project()));
  assert.ok((await api('stories/' + copy.slug)).story);
  assert.deepEqual((await api('runs')).runs.find((r: any) => r.id === done.id).files, {});
});

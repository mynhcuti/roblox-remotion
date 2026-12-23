import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {Queue} from '../server/queue';
import {inputHashes, commitFiles, inspectArtifact} from '../server/artifacts';
import {generateStoryFromTopic} from '../server/storyGenerator';
const root = () => fs.mkdtempSync(path.join(os.tmpdir(), 'factory-test-'));
const tick = () => new Promise((r) => setImmediate(r));
const entry = (slug: string) => ({
  slug,
  title: slug,
  revision: 'one',
  action: 'run' as const,
  stage: 'tts' as const,
});
test('T03 T16 T17 single worker, stale cancel, edit while queued, failed stage and restart', async () => {
  const p = path.join(root(), 'runs.json');
  const stages: string[] = [];
  let release!: () => void;
  const q = new Queue(
    p,
    (r) => (r.slug === 'b' ? 'Đã đổi' : ''),
    async (r, signal) => {
      stages.push(r.slug + '-' + r.stage);
      if (r.slug === 'a')
        await new Promise<void>((done) => {
          release = done;
          signal.addEventListener('abort', () => {});
        });
      if (r.stage === 'thumbnail') throw Error('failed');
    },
    () => {},
  );
  const a = q.add(entry('a'));
  q.add(entry('b'));
  const c = q.add(entry('c'));
  await tick();
  assert.throws(() => q.cancel('a', 'old'));
  assert.throws(() => q.cancel('c', a.id));
  assert.equal(
    new Queue(
      p,
      () => '',
      async () => {},
      () => {},
    )
      .all()
      .find((r) => r.id === a.id)?.status,
    'interrupted',
  );
  q.cancel('a', a.id);
  assert.deepEqual(stages, ['a-tts']);
  release();
  await tick();
  await tick();
  assert.deepEqual(stages, ['a-tts', 'c-tts', 'c-thumbnail']);
  assert.equal(a.status, 'cancelled');
  assert.equal(c.status, 'error');
  assert.equal(q.all().find((r) => r.slug === 'b')?.status, 'blocked');
  assert.equal(c.stage, 'thumbnail');
});
test('T10 file replacement and invalidation', () => {
  const story = generateStoryFromTopic('Here', 'emotional');
  const h = inputHashes(story, {}),
    other = inputHashes(story, {hero: {kind: 'huss'}});
  assert.equal(h.audio, other.audio);
  assert.notEqual(h.video, other.video);
  assert.notEqual(h.audio, inputHashes({...story, voice: 'af_sky'}, {}).audio);
  const dir = root(),
    good = path.join(dir, 'good.wav'),
    temp = path.join(dir, 'tmp.wav');
  fs.writeFileSync(good, 'before');
  fs.writeFileSync(temp, 'after');
  assert.equal(inspectArtifact([good], h.audio, null).state, 'unknown');
  assert.throws(() =>
    commitFiles([
      [temp, good],
      [path.join(dir, 'missing'), good + '2'],
    ]),
  );
  assert.equal(fs.readFileSync(good, 'utf8'), 'before');
});
test('T17 move queued jobs, remove waiting job, reject repeats', async () => {
  const file = path.join(root(), 'runs.json');
  let release!: () => void;
  const q = new Queue(
    file,
    () => '',
    async (r) => {
      if (r.slug === 'one' && r.stage === 'tts')
        await new Promise<void>((res) => {
          release = res;
        });
    },
    () => {},
  );
  q.add(entry('one'));
  const b = q.add(entry('two'));
  const c = q.add(entry('three'));
  assert.throws(() => q.add(entry('two')));
  q.move(c.id, 'up');
  assert.deepEqual(
    q.pending.map((i) => i.slug),
    ['three', 'two'],
  );
  q.move(b.id, 'remove');
  assert.equal(b.status, 'cancelled');
  release();
  await tick();
  assert.equal(c.status, 'done');
});
test('T10 editing the script does not certify an unverified old WAV', async () => {
  const {artifactsFor} = await import('../server/artifacts');
  const dir = root(),
    s = generateStoryFromTopic('test', 'emotional');
  const inspect = () => artifactsFor(dir, s.slug, s, {}, 'test.mp4', 'test.jpg');
  for (const file of inspect().files.audio) {
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, 'fixture');
  }
  inspect().rememberLegacy();
  assert.equal(inspect().artifacts.audio.state, 'unknown');
  s.baseSpeed = 1.3;
  assert.equal(inspect().artifacts.audio.state, 'stale');
});

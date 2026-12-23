import test from 'node:test';
import assert from 'node:assert/strict';
import {newFilm, storyboard, timeline, extractScript, type Style} from '../shared/explainer';
import {validateFilm} from '../server/explainer';
import {srtTime} from '../server/explainerRender';
import {article} from '../server/explainerSource';
import {Queue} from '../server/queue';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const film = newFilm();
test('article extraction preserves sentence order and respects the time budget', () => {
  const src = Array.from(
    {length: 140},
    (_, i) => 'Phần ' + i + ' trình bày thông tin về Mặt Trăng và Trái Đất.',
  );
  const text = extractScript(src.join(' '), 120);
  assert.ok(text.split(/\s+/).length <= 384);
  assert.ok(text.startsWith(src[0]));
  const ids = text.split('\n').map((line) => src.indexOf(line));
  assert.deepEqual(
    ids,
    [...new Set(ids)].sort((a, b) => a - b),
  );
});
const styles: Style[] = [
  {id: film.style, name: 'Test', group: 6, palette: ['#000', '#fff'], bgm: 'none', description: '', demo: ''},
];
test('storyboard preserves the full script and scene order', () => {
  const words = Array.from({length: 480}, (_, i) => 'từ' + i).join(' ');
  const scenes = storyboard(words);
  assert.equal(scenes.map((s) => s.text).join(' '), words);
  assert.equal(scenes.length, 30);
  assert.equal(storyboard('A\nB').length, 2);
});
test('word boundaries use the audio timeline and never overrun the video', () => {
  const scenes = storyboard('một hai\nba bốn');
  const words = ['một', 'hai', 'ba', 'bốn'].map((text, i) => ({text, start: i + 0.25, end: i + 0.5}));
  const {scenes: plan, cues, duration} = timeline({...film, scenes}, styles, {duration: 4.25, words});
  assert.equal(plan[0].end, 2.25);
  assert.equal(plan[1].start, 2.25);
  assert.equal(plan[1].end, duration);
  assert.ok(cues.every((c) => c.start < c.end && c.end <= duration));
  assert.equal(srtTime(64.345), '00:01:04,345');
});
test('rejects unsafe paths, invalid settings and unbounded timelines', () => {
  validateFilm(film, styles);
  for (const invalid of [
    {audio: '../secret.wav'},
    {voice: 'toString'},
    {style: '../'},
    {scenes: []},
    {scenes: [{...film.scenes[0], seconds: NaN}]},
    {scenes: new Array(101).fill(film.scenes[0])},
  ]) {
    assert.throws(() => validateFilm({...film, ...invalid} as typeof film, styles));
  }
});
test('article import excludes internal and non-HTTPS destinations', async () => {
  for (const url of [
    'file:///etc/passwd',
    'https://localhost',
    'https://127.0.0.1',
    'https://[::1]/',
    'http://example.org',
  ])
    await assert.rejects(article(url));
});
test('queue can render both aspects of one revision and rejects duplicates', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ex-test-'));
  const seen: string[] = [];
  const q = new Queue(
    path.join(dir, 'runs.json'),
    () => '',
    async (r) => {
      seen.push(r.aspect!);
    },
    () => {},
  );
  const input = {
    slug: 'x',
    title: 'Title',
    revision: 'r',
    action: 'render' as const,
    stage: 'render' as const,
  };
  q.add({...input, aspect: '9:16'});
  q.add({...input, aspect: '16:9'});
  assert.throws(() => q.add({...input, aspect: '16:9'}));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(seen, ['9:16', '16:9']);
  assert.ok(q.all().every((r) => r.status === 'done'));
  fs.rmSync(dir, {recursive: true, force: true});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import {newFilm, type Style} from '../shared/explainer';
import {inputHashes} from '../server/artifacts';
import {robloxCopy, sharedCues, explainerCopy, insertsOnTimeline, suggestInserts} from '../shared/hybrid';
import {checkIllustrations, resolveIllustrations} from '../../src/animation/illustrations';
import {timingFor} from '../src/utils/timing';
import {revision} from '../server/review';

const film = newFilm();
film.scenes = film.scenes.slice(0, 3);
const style: Style = {
  id: film.style,
  group: 6,
  name: 'orbit',
  palette: ['#223344', '#ccbbdd', '#eeeeee'],
  demo: '',
  description: '',
  bgm: 'none',
};
const story = robloxCopy(film, [style], [1], 'test');
const cuts = story.illustrations!;
const speech = {duration: 12, words: []};
const cues = sharedCues(story, film, [style], speech);
test('Hybrid copies preserve text and require casting and review', () => {
  assert.deepEqual(
    story.beats.map((b) => b.text),
    film.scenes.map((s) => s.text),
  );
  assert.equal(story.needsReview, true);
  assert.equal(story.castAssignments?.protagonist, null);
  assert.throws(() => robloxCopy(film, [style], [0, 1, 2], 'bad'));
  const timing = timingFor(story, cues);
  assert.equal(timing.measured, true);
  const copy = explainerCopy(story, timing);
  assert.equal(copy.scenes[1].visual, film.scenes[1].visual);
  assert.equal(copy.scenes[1].style, film.style);
  assert.ok(copy.needsReview);
  assert.equal(insertsOnTimeline(timing, cuts)[0].startFrame, cues.beatTimings[1].startFrame);
  assert.ok(cues.captions.every((c) => c.endFrame <= cues.durationInFrames));
});
test('Multi-line inserts follow changed cue frames and reject conflicting anchors', () => {
  const clip = {...cuts[0], through: 'line_3', start: 0.5, end: 0.75};
  const plan = resolveIllustrations(
    [
      {id: 'line_2', startFrame: 30, endFrame: 70},
      {id: 'line_3', startFrame: 80, endFrame: 120},
    ],
    [clip],
    120,
  );
  assert.equal(plan[0].startFrame, 50);
  assert.equal(plan[0].endFrame, 110);
  assert.ok(checkIllustrations(story.beats, [clip, ...cuts]));
  assert.ok(checkIllustrations(story.beats, [{...clip, from: 'lost'}]));
  assert.ok(checkIllustrations(story.beats, [{...clip, palette: ['red']}]));
  assert.throws(() => resolveIllustrations([{id: 'line_2', startFrame: 80, endFrame: 90}], cuts, 70));
  assert.deepEqual(suggestInserts(story, [style]), []);
  assert.equal(suggestInserts({...story, illustrations: []}, [style])[0].visual, 'orbit');
});
test('Editing illustrations leaves audio and existing stories intact', () => {
  const base = inputHashes({...story, illustrations: undefined}, {});
  assert.deepEqual(base, inputHashes({...story, illustrations: []}, {}));
  const changed = inputHashes(story, {});
  assert.equal(base.audio, changed.audio);
  assert.notEqual(base.thumbnail, changed.thumbnail);
  assert.notEqual(base.video, changed.video);
});
test('Studio bridge keeps the mix through a queued full run and gates missing roles', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hybrid-api-'));
  const admin = path.join(dir, 'admin');
  process.env.NODE_ENV = 'test';
  process.env.FACTORY_TEST_DIR = admin;
  const folder = path.join(dir, 'explainer-video/styles', style.id);
  fs.mkdirSync(folder, {recursive: true});
  fs.writeFileSync(
    path.join(folder, 'style.json'),
    JSON.stringify({...style, station: '06-science', titleEn: style.name}),
  );
  const cache = path.join(admin, 'data/explainer/cache');
  fs.mkdirSync(cache, {recursive: true});
  const key = revision([
    film.voice,
    film.audio,
    film.music,
    film.style,
    film.scenes.map((s) => [s.text, s.seconds, s.sound]),
  ]);
  fs.writeFileSync(path.join(cache, key + '.wav'), 'original audio');
  fs.writeFileSync(path.join(cache, key + '.json'), JSON.stringify(speech));
  const {app} = await import('../server/index');
  const calls: string[] = [];
  app.locals.testRunner = async (_root: string, _cmd: string, args: string[]) => {
    if (args[0].endsWith('render.mjs')) {
      calls.push('qa');
      return;
    }
    calls.push(args[1]);
    fs.writeFileSync(args[4], 'rendered');
  };
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    if (dir.startsWith(path.join(os.tmpdir(), 'hybrid-api-'))) fs.rmSync(dir, {recursive: true, force: true});
  });
  const a = server.address();
  if (!a || typeof a === 'string') throw Error('Missing port');
  const api = async (route: string, body?: unknown, method = body ? 'POST' : 'GET', status = 200) => {
    const r = await fetch('http://127.0.0.1:' + a.port + '/api/' + route, {
      method,
      headers: {'content-type': 'application/json'},
      body: body ? JSON.stringify(body) : undefined,
    });
    const v = await r.json();
    assert.equal(r.status, status, JSON.stringify(v).slice(0, 160));
    return v;
  };
  const {slug} = await api('explainer/to-roblox', {film, selected: [1], useMix: true}, 'POST', 201);
  const first = await api('stories/' + slug);
  await api('pipeline/run', {slug, revision: first.revision}, 'POST', 400);
  const updated = await api(
    'stories/' + slug,
    {
      story: {...first.story, castAssignments: {protagonist: {kind: 'huss'}}},
      revision: first.revision,
      approve: true,
    },
    'PUT',
  );
  const p = (await api('projects')).projects.find((x: {slug: string}) => x.slug === slug);
  assert.equal(p.artifacts.audio.state, 'current');
  await api('pipeline/run', {slug, revision: updated.revision});
  for (let i = 0; i < 50; i++) {
    if ((await api('runs')).runs[0]?.status === 'done') break;
    await wait(20);
  }
  assert.deepEqual(calls, ['still', 'qa', 'render']);
  assert.equal(fs.readFileSync(path.join(dir, 'public/audio', slug + '.wav'), 'utf8'), 'original audio');
  assert.equal((await api('runs')).runs[0].status, 'done');
});

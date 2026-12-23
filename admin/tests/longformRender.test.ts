import test from 'node:test';
import assert from 'node:assert/strict';
import {chapterKey, offsets, preflight, verifyVideo} from '../server/longformRender';
import {existsSync, readFileSync} from 'node:fs';
import episode from '../../stories/longform/flood/episode.json';
import type {Episode} from '../shared/longform';
const base = episode as Episode;
test('check real cast and reject nonexistent Model Factory assets before any speech', () => {
  preflight(base);
  const r = {
    kind: 'imported' as const,
    name: 'Missing',
    jobId: 'missing',
    glbPath: 'assets/imported-avatars/missing/model.glb',
  };
  assert.throws(() => preflight({...base, castAssignments: {...base.castAssignments, ryan: r}}), /Missing/);
  assert.throws(() => preflight({...base, needsReview: true}), /Review/);
});
test('speech stays on script and 24kHz sample boundaries across all joins', () => {
  const starts = offsets(base.chapters.map((c) => c.frames));
  let samples = 0;
  base.chapters.forEach((c, i) => {
    assert.equal(samples, starts[i] * 800);
    const wav = readFileSync('public/audio/' + c.slug + '.wav');
    assert.equal(wav.readUInt32LE(24), 24000);
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt16LE(34), 16);
    samples += wav.readUInt32LE(wav.indexOf('data') + 4) / 2;
    const b = JSON.parse(readFileSync(c.storyPath, 'utf8')).beats;
    const cues = JSON.parse(readFileSync('public/audio/' + c.slug + '-cues.json', 'utf8'));
    assert.equal(cues.beatTimings.length, b.length);
    for (const [j, beat] of cues.beatTimings.entries()) {
      assert.equal(beat.startFrame, Math.round(b[j].targetSec * 30));
      assert.equal(beat.text, b[j].text);
      assert.ok(beat.endFrame <= c.frames);
    }
  });
  assert.equal(samples, 660 * 24000);
});
test('a low-frame-rate edit cannot pass master checks', {skip: !existsSync('out/flood-draft.mp4')}, () => {
  verifyVideo('out/flood-draft.mp4', 19800, true);
  assert.throws(() => verifyVideo('out/flood-draft.mp4', 19800, false));
});
test('two adjacent cues and independent chapter cache', () => {
  assert.deepEqual(offsets([1800, 2700]), [0, 1800]);
  const before = ['first', 'second'].map((s) => chapterKey([s]));
  const after = ['first', 'new dialogue'].map((s) => chapterKey([s]));
  assert.equal(before[0], after[0]);
  assert.notEqual(before[1], after[1]);
});

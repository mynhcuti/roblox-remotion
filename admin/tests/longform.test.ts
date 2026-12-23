import test from 'node:test';
import assert from 'node:assert/strict';
import episode from '../../stories/longform/flood/episode.json';
import {floodStage} from '../../src/animation/floodStage';
import {validateEpisode, type Episode} from '../shared/longform';
const base = episode as Episode;
test('all 19,800 frames maintain at least 3.2 units of horizontal separation', () => {
  let closest = Infinity;
  base.chapters.forEach((c, i) => {
    for (let f = 0; f < c.frames; f++) {
      const actors = Object.values(floodStage(i + 1, f / 30).actors);
      actors.forEach(([x, , z], k) => {
        for (const [u, , v] of actors.slice(k + 1)) closest = Math.min(closest, Math.hypot(x - u, z - v));
      });
    }
  });
  assert.ok(closest >= 3.2, 'Closest separation ' + closest);
});
test('11 minutes and duration edges', () => {
  assert.deepEqual(validateEpisode(base), []);
  for (const frames of [17999, 18000, 36000, 36001]) {
    const chapters = base.chapters.map((c) => ({...c, frames: Math.floor(frames / 8)}));
    chapters[0].frames += frames % 8;
    assert.equal(validateEpisode({...base, chapters}).length === 0, frames === 18000 || frames === 36000);
  }
});
test('reject missing cast, stale templates and invalid chapters', () => {
  for (const bad of [
    {castAssignments: {...base.castAssignments, mimi: null}},
    {needsReview: true},
    {chapters: [...base.chapters, base.chapters[0]]},
    {chapters: [{...base.chapters[0], frames: 5401}, ...base.chapters.slice(1)]},
  ]) {
    assert.ok(validateEpisode({...base, ...bad}).length);
  }
});

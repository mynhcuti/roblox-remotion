import {test} from 'node:test';
import assert from 'node:assert/strict';
import {episodeExample} from '../shared/episodeExample';
import {generateStoryFromTopic} from '../server/storyGenerator';
import {preflight, estimateDuration} from '../shared/production';
import {directStory} from '../../src/animation/director';
import {timingFor} from '../src/utils/timing';

const story = generateStoryFromTopic(episodeExample, 'absurd_law', 1, 1.1, 'am_adam', null, 150);
test('extended format measures the 2–3 minute range and preserves fallback review', () => {
  assert.ok(estimateDuration(story) > 120 && estimateDuration(story) < 180);
  for (const sec of [119.9, 120, 150, 180, 180.1]) {
    assert.equal(
      preflight(story, [], sec).some((i) => i.step === 'voice'),
      sec < 120 || sec > 180,
    );
  }
  const draft = generateStoryFromTopic('A missing hour', 'emotional', 1, 1.1, 'am_adam', null, 150);
  assert.ok(draft.needsReview && draft.beats.length >= 10);
  assert.ok(preflight(draft, [], null).some((i) => i.blocks.includes('tts')));
});
test('automatic cutting covers the full episode and protects hand-edited acting', () => {
  const timing = timingFor(story);
  const beats = story.beats as Parameters<typeof directStory>[0];
  const times = beats.map((b, i) => ({
    ...b,
    startFrame: Math.round(timing.beats[i].startSec * 30),
    endFrame: Math.round(timing.beats[i].endSec * 30),
  }));
  const frames = Math.ceil(timing.duration * 30);
  const {shots, tracks} = directStory(beats, times, [], 'absurd_law', 30, frames, true);
  assert.ok(shots.length > 70 && shots.length < 130);
  assert.ok(tracks.protagonist.length + tracks.secondary.length > 220);
  assert.ok(shots.every((s, i) => s.startSec === (shots[i - 1]?.endSec ?? 0) && s.endSec > s.startSec));
  assert.equal(shots.at(-1)?.endSec, frames / 30);
  const fixed = directStory(
    [{...beats[0], manualActions: true, actions: [{at: 0, pose: 'sit', role: 'protagonist'}]}],
    [],
    [],
    story.genre,
    30,
    4000,
    true,
  );
  assert.equal(fixed.tracks.protagonist.length, 1);
  assert.equal(fixed.tracks.protagonist[0].pose, 'sit');
});

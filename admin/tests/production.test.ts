import test from 'node:test';
import assert from 'node:assert/strict';
import {generateStoryFromTopic} from '../server/storyGenerator';
import {resolveVoice, validateShots, preflight} from '../shared/production';
import {saveReview, revision, nextSlug} from '../server/review';
const story = generateStoryFromTopic('Huss enters the shop', 'emotional');
test('T01 reserves known and colliding slugs', () => {
  assert.equal(nextSlug('demo', new Set(['demo', 'demo-2'])), 'demo-3');
  assert.equal(story.castAssignments.protagonist, null);
});
test('T02 fallback only approves the version reviewed', () => {
  const saved = saveReview(story, {...story, needsReview: false}, false);
  assert.ok(saved.needsReview);
  const ok = saveReview(saved, saved, true);
  assert.ok(!ok.needsReview);
  assert.ok(!saveReview(ok, {...ok, castAssignments: {}}, false).needsReview);
  const changed = saveReview(ok, {...ok, beats: ok.beats.slice(1)}, false);
  assert.ok(changed.needsReview);
  assert.notEqual(revision(ok), revision(changed));
});
test('T05 voice priority and legacy defaults', () => {
  assert.equal(resolveVoice({}).pitchFactor, 1.35);
  assert.equal(resolveVoice({ttsPreset: 'natural'}).pitchFactor, 1.1);
  const cfg = {...story, voiceProfiles: {secondary: {voice: 'af_sky', pitchFactor: 1.3}}};
  assert.deepEqual(resolveVoice(cfg, {speaker: 'secondary', pitchFactor: 1.05}), {
    voice: 'af_sky',
    baseSpeed: 1,
    preset: 'natural',
    pitchFactor: 1.05,
  });
});
test('T06 no implicit approval or cast, length warning at boundaries', () => {
  for (const duration of [29.9, 30, 60, 123.3]) {
    const issues = preflight(story, story.roles, duration);
    assert.equal(
      issues.some((i) => !i.blocks.length),
      duration < 30 || duration > 60,
    );
    assert.ok(issues.some((i) => i.blocks.includes('tts')));
    assert.ok(issues.some((i) => i.step === 'cast' && i.blocks.includes('render') && !i.blocks.includes('tts')));
  }
  assert.ok(
    validateShots([{id: 'x', startSec: 1, endSec: 0, location: 'town_day', cameraType: 'medium_34'}]).length,
  );
});

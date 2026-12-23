import test from 'node:test';
import assert from 'node:assert/strict';
import {generateStoryFromTopic} from '../server/storyGenerator';
import {directBeat, samplePerformance, type MotionCue} from '../../src/animation/acting';
import {directStory, depthAt} from '../../src/animation/director';
import {evaluatePoseWithMotion} from '../../src/animation/poses';
import {faceState} from '../../src/animation/face';
import {stabilizeGarment} from '../../src/animation/garment';

const beat = {
  id: 'a',
  scene: 'hook',
  speaker: 'protagonist',
  text: 'I heard footsteps, looked up and suddenly ran outside! Where is everyone?',
};
test('short prompts remain gated, complete stories produce actions for both actors', () => {
  assert.equal(generateStoryFromTopic('A strange day', 'absurd_law').needsReview, true);
  const story = generateStoryFromTopic('The phone rang. He ran outside. Where are they? I waved.', 'absurd_law');
  assert.equal(story.needsReview, false);
  assert.equal(story.shots, undefined);
  assert.ok(story.beats.every((b) => b.actions?.some((a) => a.role === 'secondary' && a.at > 0)));
  assert.equal(story.beats[0].actions?.[0].prop, 'phone');
  assert.ok(story.beats[1].actions?.some((a) => a.pose === 'run'));
  assert.equal(
    directBeat({...beat, text: 'Cô ấy nhìn điện thoại rồi chạy ra đường.', speaker: 'secondary'})[0].role,
    'secondary',
  );
});
test('timing scales with voice, timeline is seekable and cameras cover the story', () => {
  for (const span of [90, 180]) {
    const plan = directStory(
      [beat],
      [{...beat, startFrame: 5, endFrame: 5 + span}],
      [],
      'absurd_law',
      30,
      span + 15,
      true,
    );
    const lead = plan.tracks.protagonist;
    assert.ok(lead.length >= 3);
    assert.equal(lead[2].frame, 5 + Math.round(span * directBeat(beat).filter((a) => a.role === 'protagonist')[1].at));
    assert.equal(plan.shots[0].startSec, 0);
    assert.equal(plan.shots.at(-1)?.endSec, (span + 15) / 30);
    assert.ok(plan.shots.length > 1);
    assert.ok(plan.shots.every((s, i) => s.endSec > s.startSec && (!i || plan.shots[i - 1].endSec === s.startSec)));
    const samples = Array.from({length: span}, (_, f) => samplePerformance(lead, f, 30));
    for (let f = span - 1; f >= 0; f--) assert.deepEqual(samplePerformance(lead, f, 30), samples[f]);
  }
});
test('manual clip has priority, single role does not receive phantom listener cuts', () => {
  const shot = {
    id: 'manual',
    cameraType: 'medium_34' as const,
    location: 'town_day' as const,
    startSec: 0,
    endSec: 2,
    protagonistClip: 'pickup_ground',
  };
  const plan = directStory([beat], [], [shot], 'absurd_law', 30, 100, false);
  assert.equal(samplePerformance(plan.tracks.protagonist, 55, 30).clipId, 'pickup_ground');
  assert.deepEqual(plan.shots, [shot]);
  assert.equal(plan.tracks.secondary.length, 1);
  assert.ok(depthAt([{frame: 0, pose: 'run'}], 20, 30) > 0);
});
test('expression and pose blend through a clip boundary, one-shot never restarts', () => {
  const track: MotionCue[] = [
    {frame: 0, pose: 'talk', face: 'happy'},
    {frame: 22, pose: 'shocked', face: 'shocked', clipId: 'victory_jump'},
  ];
  const sample = (frame: number) => {
    const input = samplePerformance(track, frame, 30);
    return {p: evaluatePoseWithMotion(input.pose, frame, 30, input), eyes: faceState(input, frame, 30).values[0]};
  };
  assert.deepEqual(sample(21).p.rightShoulderRot, sample(22).p.rightShoulderRot);
  assert.ok(sample(22).eyes < sample(24).eyes && sample(24).eyes < sample(26).eyes);
  assert.deepEqual(sample(90).p, sample(110).p);
});
test('UV seams share rigid weights, soft sleeves bend only within their limb', () => {
  const pos = [-1, 2.4, 0, 1.5, 3.4, 0, 0.4, 4, 0, 0.4, 4, 0, 1.5, 3.4, 0, 1.65, 4, 0, 1, 2, 0, 1, 3, 0, 1.7, 4, 0];
  const j = new Uint16Array(36),
    w = new Float32Array(36);
  assert.equal(stabilizeGarment(pos, undefined, j, w, true), 2);
  for (let i = 0; i < 9; i++) {
    assert.ok(Math.abs(w[i * 4] + w[i * 4 + 1] - 1) < 1e-6);
    assert.equal(j[i * 4], i < 6 ? 1 : 2);
  }
  assert.equal(j[25], 3);
});
test('labelled dialogue selects the actor without reading out the role', () => {
  const story = generateStoryFromTopic(
    'Vai chính: Chào bạn! Vai phụ: Tôi nghe thấy tiếng gì đó. Người dẫn: Có tiếng động. Vai chính: Chạy đi!',
    'rules_horror',
  );
  assert.equal(story.beats[1].speaker, 'secondary');
  assert.equal(story.beats[1].text, 'Tôi nghe thấy tiếng gì đó.');
  assert.equal(story.beats[1].actions?.[0].role, 'secondary');
  assert.equal(story.beats[2].speaker, 'narrator');
});

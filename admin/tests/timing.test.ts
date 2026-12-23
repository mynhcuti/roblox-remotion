import test from 'node:test';
import assert from 'node:assert/strict';
import {activeSpan, formatSec, frameAt, timingFor} from '../src/utils/timing';
import {analyzeStoryArc} from '../src/utils/storyArcCheck';
import {voiceLabel} from '../src/components/VoiceEditor';
import {audioFingerprint, resolveVoice} from '../shared/production';
import type {StoryFile} from '../src/types';

const story: StoryFile = {slug: 'a', title: 'A', beats: [
  {id: 'a', speaker: 'narrator', scene: 'hook', text: 'Hello!'},
  {id: 'b', speaker: 'actor', scene: 'world', text: '', durationSec: 1.25},
  {id: 'c', speaker: 'actor', scene: 'world', text: 'Listen.', audioClip: 'public/sfx/line.mp3'},
]};
const cues = {fps: 30, durationInSeconds: 6, beatTimings: [
  {id: 'a', startSec: .16, endSec: 1.1, startFrame: 5, endFrame: 33},
  {id: 'b', startSec: 1.3, endSec: 2.55, startFrame: 39, endFrame: 76},
  {id: 'c', startSec: 2.6, endSec: 5.9, startFrame: 78, endFrame: 177},
]};

test('T11: 30 fps cue times include a silent interval and a recorded line', () => {
  const timing = timingFor(story, cues);
  assert.equal(timing.measured, true);
  assert.equal(timing.duration, 6);
  assert.equal(frameAt(timing.beats[0].startSec), 5);
  assert.equal(activeSpan(timing.beats, 1.2), -1);
  assert.equal(activeSpan(timing.beats, 1.3), 1);
  assert.equal(activeSpan(timing.beats, 2.6), 2);
  assert.equal(analyzeStoryArc(story, timing)?.points[2].startSec, 2.6);
  assert.equal(formatSec(timing.duration), '6,0');
});
test('T11: misordered, malformed and missing cues use estimates', () => {
  assert.equal(timingFor(story, {...cues, fps: 60}).measured, false);
  assert.equal(timingFor(story, {...cues, beatTimings: cues.beatTimings.slice(1)}).measured, false);
  assert.equal(timingFor(story, {...cues, beatTimings: [...cues.beatTimings].reverse()}).measured, false);
  assert.equal(timingFor(story).measured, false);
});
test('T05 & T13: display resolved defaults and only invalidate audio when its inputs change', () => {
  assert.match(voiceLabel(resolveVoice(story)), /Adam Helium · Cao độ 1,35/);
  assert.match(voiceLabel(resolveVoice({...story, ttsPreset: 'natural'})), /Adam Natural · Cao độ 1,10/);
  const changed = {...story, voiceProfiles: {actor: {pitchFactor: 1.22, voice: 'am_puck'}}};
  assert.match(voiceLabel(resolveVoice(changed, {speaker: 'actor'})), /am_puck tùy chỉnh · Cao độ 1,22/);
  assert.match(voiceLabel(resolveVoice(changed, {speaker: 'actor', pitchFactor: .95})), /0,95/);
  assert.notEqual(audioFingerprint(changed), audioFingerprint(story));
  assert.equal(audioFingerprint(story), audioFingerprint({...story, castAssignments: {actor: {kind: 'huss'}}}));
});

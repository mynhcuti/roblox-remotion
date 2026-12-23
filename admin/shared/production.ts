import type {RoleDef, StoryBeat, StoryFile, StoryShot} from '../server/types';
import {checkIllustrations} from '../../src/animation/illustrations';
export const VOICES =
  'am_adam little_dude af_alloy af_aoede af_bella af_heart af_jessica af_kore af_nicole af_nova af_river af_sarah af_sky am_echo am_eric am_fenrir am_liam am_michael am_onyx am_puck am_santa bf_alice bf_emma bf_isabella bf_lily bm_daniel bm_fable bm_george bm_lewis'.split(
    ' ',
  );
export function resolveVoice(story: Partial<StoryFile>, beat?: Partial<StoryBeat>) {
  const profile = beat?.speaker ? story.voiceProfiles?.[beat.speaker] : undefined;
  const preset =
    story.ttsPreset === 'viral_shorts'
      ? ('viral_shorts' as const)
      : story.ttsPreset === 'natural'
        ? ('natural' as const)
        : ('legacy' as const);
  const voice = beat?.voice || profile?.voice || story.voice || 'am_adam';
  const cartoon = story.voice === 'little_dude';
  return {
    preset,
    voice,
    baseSpeed:
      beat?.baseSpeed ??
      profile?.baseSpeed ??
      story.baseSpeed ??
      (cartoon ? 0.96 : preset === 'viral_shorts' ? 1.25 : preset === 'natural' ? 1 : 1.02),
    pitchFactor:
      beat?.pitchFactor ??
      profile?.pitchFactor ??
      story.pitchSpeedFactor ??
      (cartoon ? 1.42 : preset === 'viral_shorts' ? 1.36 : preset === 'natural' ? 1.1 : 1.35),
  };
}
export function estimateBeat(beat: StoryBeat, story: Partial<StoryFile> = {}) {
  const v = resolveVoice(story, beat);
  // In viral_shorts mode, baseSpeed IS the final independent tempo (1.25x) regardless of pitchFactor (1.36x)
  const tempoMult = v.preset === 'viral_shorts' ? v.baseSpeed : v.baseSpeed * v.pitchFactor;
  const secs = beat.text.trim()
    ? Math.max(
        0.5,
        beat.text.trim().split(/\s+/).length /
          (((story.targetSeconds ?? 0) >= 120 ? 3.75 : 3) * Math.max(0.1, tempoMult || 1)),
      )
    : 0.5;
  return (beat.durationSec ?? secs) + (beat.pauseBeforeSec ?? 0) + (beat.pauseAfterSec ?? 0.08);
}
export const estimateDuration = (story: StoryFile) => story.beats.reduce((s, b) => s + estimateBeat(b, story), 0.96);
export function validateShots(shots: StoryShot[], durationSec?: number | null) {
  const errors: string[] = [];
  shots.forEach(({startSec: a, endSec: b}, i) => {
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || a >= b)
      errors.push('Cảnh ' + (i + 1) + ' có thời gian không hợp lệ.');
    if (i && a < shots[i - 1].endSec) errors.push('Cảnh ' + (i + 1) + ' chồng cảnh trước.');
    if (durationSec != null && b > durationSec + 1 / 30) errors.push('Cảnh ' + (i + 1) + ' vượt thời lượng.');
  });
  return errors;
}
export type Issue = {message: string; step: 'cast' | 'script' | 'voice' | 'shots'; blocks: string[]};
export function durationRange(story?: Partial<StoryFile> | null) {
  const target = story?.targetSeconds;
  if (typeof target === 'number' && Number.isFinite(target) && target > 0) {
    return {
      min: Math.max(20, Math.round(target * 0.72)),
      max: Math.min(180, Math.max(target + 15, Math.round(target * 1.28))),
    };
  }
  return {min: 25, max: 180};
}
export function preflight(story: StoryFile | null, missing: RoleDef[], durationSec: number | null): Issue[] {
  const issues: Issue[] = [];
  const visual = ['thumbnail', 'render', 'run'];
  if (!story?.beats?.length)
    issues.push({
      step: 'script',
      message: 'Chưa có lời thoại hoặc kịch bản.',
      blocks: story ? [...visual, 'tts'] : ['tts', 'run'],
    });
  if (story?.needsReview)
    issues.push({
      step: 'script',
      message: story.reviewReason || 'Kịch bản cần duyệt.',
      blocks: [...visual, 'tts'],
    });
  if (missing.length)
    issues.push({
      step: 'cast',
      message: 'Chưa phân vai hoặc thiếu tệp: ' + missing.map((r) => r.label).join(', '),
      blocks: visual,
    });
  for (const message of validateShots(story?.shots || [], durationSec))
    issues.push({step: 'shots', message, blocks: visual});
  if (story) {
    const issue=checkIllustrations(story.beats,story.illustrations);
    if(issue)issues.push({step:'shots',message:issue,blocks:visual});
    const t = durationSec ?? estimateDuration(story);
    const {min, max} = durationRange(story);
    if (t < min || t > max)
      issues.push({
        step: 'voice',
        message:
          (durationSec == null ? 'Ước tính ' : 'Thời lượng ') +
          t.toFixed(1) +
          ' giây, ngoài khoảng ' +
          min +
          '–' +
          max +
          ' giây.',
        blocks: [],
      });
    if (
      story.beats.some((b) => {
        const v = resolveVoice(story, b);
        return !VOICES.includes(v.voice) || !(v.baseSpeed > 0 && v.pitchFactor > 0);
      })
    )
      issues.push({step: 'voice', message: 'Kiểm tra lại giọng đọc, tốc độ hoặc cao độ.', blocks: ['tts', 'run']});
  }
  return issues;
}
export const audioFingerprint = (s: StoryFile | null) =>
  JSON.stringify([
    s?.voice,
    s?.ttsPreset,
    s?.voiceProfiles,
    s?.pitchSpeedFactor,
    s?.baseSpeed,
    s?.beats.map((b) => [
      b.id,
      b.scene,
      b.speaker,
      b.text,
      b.sfx,
      b.sfxDelaySec,
      b.audioClip,
      b.voice,
      b.pitchFactor,
      b.pitchBoost,
      b.baseSpeed,
      b.pauseAfterSec,
      b.pauseBeforeSec,
      b.durationSec,
    ]),
    (s as any)?.leadInSec,
    (s as any)?.tailSec,
    ...(s?.targetSeconds && s.beats.every(b => b.targetSec != null)
      ? ['timed-v1', s.targetSeconds, s.beats.map(b => b.targetSec)] : []),
  ]);

import type {StoryFile, StoryShot} from '../types';
import {estimateBeat, estimateDuration} from '../../shared/production';

export type Span = Pick<StoryShot, 'startSec' | 'endSec' | 'id'>;
export type Cues = {
  fps: number;
  durationInSeconds: number;
  beatTimings: (Span & {startFrame: number; endFrame: number})[];
};
export type Timing = {duration: number; measured: boolean; beats: Span[]};

export function timingFor(story: StoryFile, cues?: Cues | null): Timing {
  const spans = cues?.beatTimings;
  if (cues && cues.fps === 30 && cues.durationInSeconds > 0 && Array.isArray(spans)
    && spans.length === story.beats.length && spans.every((span, i) =>
      span.id === story.beats[i].id && span.startSec >= (spans[i - 1]?.endSec ?? 0)
      && span.endSec > span.startSec && span.endSec <= cues.durationInSeconds + 1 / 30)) {
    return {duration: cues.durationInSeconds, measured: true, beats: spans};
  }

  let cursor = 0;
  const beats = story.beats.map(beat => {
    const startSec = cursor;
    cursor += estimateBeat(beat, story);
    return {id: beat.id, startSec, endSec: cursor};
  });
  return {duration: Math.max(estimateDuration(story), cursor), measured: false, beats};
}

export function frameAt(sec: number) {
  return Math.round(sec * 30);
}
export function formatSec(sec: number, decimals = 1) {
  return sec.toFixed(decimals).replace('.', ',');
}

export function activeSpan(spans: Span[], sec: number) {
  return spans.findIndex(s => sec >= s.startSec && sec < s.endSec);
}

export function splitShot(shots: StoryShot[], index: number, sec: number, id: string) {
  const shot = shots[index];
  if (!shot || sec <= shot.startSec || sec >= shot.endSec) return shots;
  return [...shots.slice(0, index), {...shot, endSec: sec},
    {...shot, id, startSec: sec}, ...shots.slice(index + 1)];
}

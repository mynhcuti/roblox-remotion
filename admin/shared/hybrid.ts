import {
  pictures,
  suggestedPicture,
  type Illustration,
  type Picture,
  resolveIllustrations,
} from '../../src/animation/illustrations';
import {direct, newFilm, timeline, type Film, type Scene, type Style, type Cue} from './explainer';
import type {StoryFile} from '../server/types';
import type {Timing} from '../src/utils/timing';

export function templateFor(visual: Picture, styles: Style[]) {
  const id = {
    earth: 'nasa-cosmos-sim',
    orbit: 'nasa-cosmos-sim',
    eclipse: 'nasa-cosmos-sim',
    signal: '3d-globe-network',
    prism: 'exploded-3d',
    lens: 'blackhole-glsl',
    wave: 'clean-vector-explainer',
    ripple: 'clean-vector-explainer',
  }[visual];
  return styles.find((s) => s.id === id) ?? styles[0];
}
export function insertFor(id: string, visual: Picture, style: Style, scene?: Scene): Illustration {
  return {
    from: id,
    through: id,
    start: 0,
    end: 1,
    style: style.id,
    palette: style.palette,
    visual,
    camera: scene?.camera ?? (visual === 'eclipse' ? 'out' : 'in'),
    cut: scene?.cut ?? 'cut',
  };
}
export function pictureFor(scene: Scene): Picture | undefined {
  return scene.visual === 'auto'
    ? suggestedPicture(scene.text)
    : Object.hasOwn(pictures, scene.visual)
      ? (scene.visual as Picture)
      : undefined;
}
export function suggestInserts(story: StoryFile, styles: Style[]) {
  const out: Illustration[] = [];
  let blocked = -1;
  for (const [i, b] of story.beats.entries()) {
    const existing = story.illustrations?.find((c) => c.from === b.id);
    if (existing)
      blocked = Math.max(
        blocked,
        story.beats.findIndex((x) => x.id === existing.through),
      );
    if (
      i <= blocked ||
      i === 0 ||
      i === story.beats.length - 1 ||
      story.illustrations?.some((c) => story.beats[i + 1]?.id === c.from)
    )
      continue;
    const visual = suggestedPicture(b.text);
    if (visual) {
      out.push(insertFor(b.id, visual, templateFor(visual, styles)));
      blocked = i + 1;
    }
  }
  return out;
}
export function insertsOnTimeline(timing: Timing, clips?: Illustration[]) {
  const spans = timing.beats.map((b) => ({
    id: b.id,
    startFrame: Math.round(b.startSec * 30),
    endFrame: Math.round(b.endSec * 30),
    ...(timing.measured && 'startFrame' in b && 'endFrame' in b
      ? {startFrame: Number(b.startFrame), endFrame: Number(b.endFrame)}
      : {}),
  }));
  return resolveIllustrations(spans, clips, Math.round(timing.duration * 30)).map((s) => ({
    ...s,
    startSec: s.startFrame / 30,
    endSec: s.endFrame / 30,
    beatIndex: spans.findIndex((b) => b.id === s.id),
  }));
}
export function robloxCopy(film: Film, styles: Style[], selected: number[], slug: string): StoryFile {
  const length = film.scenes.reduce((n, s) => n + s.seconds, 0);
  const beats = film.scenes.map((s, i) => ({
    id: 'line_' + (i + 1),
    text: s.text,
    scene: i === 0 ? 'hook' : i === film.scenes.length - 1 ? 'finale' : 'world',
    speaker: 'narrator',
    pauseAfterSec: 0.16,
  }));
  const illustrations: Illustration[] = [];
  for (const i of new Set(selected)) {
    const s = film.scenes[i];
    if (!Number.isInteger(i) || !s) throw Error('Không tìm thấy cảnh cần chuyển.');
    const visual = pictureFor(s);
    const style = styles.find((x) => x.id === (s.style || film.style));
    if (!style || !visual) throw Error('Cảnh này chưa có hình minh họa phù hợp.');
    illustrations.push(insertFor(beats[i].id, visual, style, s));
  }
  if (illustrations.length >= beats.length) throw Error('Hãy giữ ít nhất một cảnh cho nhân vật Roblox.');
  return {
    slug,
    title: film.title,
    idea: film.title,
    genre: 'emotional',
    captionStyle: 'tense',
    ttsPreset: 'natural',
    targetSeconds: length < 90 ? 45 : length < 135 ? 120 : length < 165 ? 150 : 180,
    voice: 'am_adam',
    pitchSpeedFactor: 1.1,
    baseSpeed: 1,
    roles: [{id: 'protagonist', label: 'Nhân vật chính'}],
    castAssignments: {protagonist: null},
    beats,
    illustrations,
    needsReview: true,
    reviewReason: 'Bản chuyển từ Explainer. Kiểm tra lời kể, giọng Kokoro và phân vai trước khi dựng.',
    youtube: {title: film.title, description: '', hashtags: ['#roblox', '#explainer']},
  };
}
export function explainerCopy(story: StoryFile, timing: Timing, audio?: string): Film {
  const scenes = story.beats.map((b, i) => {
    const c = story.illustrations?.find((x) => x.from === b.id);
    const t = timing.beats[i];
    const end = timing.beats[i + 1]?.startSec ?? timing.duration;
    return {
      ...direct(b.text, i),
      ...(audio ? {sound:'none' as const} : {}),
      seconds: Math.max(1, Math.min(60, end - (i ? t.startSec : 0))),
      ...(c ? {style: c.style, visual: c.visual, camera: c.camera, cut: c.cut} : {}),
    };
  });
  return {
    ...newFilm(),
    title: story.title,
    voice: audio
      ? 'upload'
      : /[ăâđêôơưạ-ỹ]/i.test(scenes.map((s) => s.text).join(' '))
        ? 'vi-VN-HoaiMyNeural'
        : 'en-US-ChristopherNeural',
    audio,
    scenes,
    music: audio ? 'none' : 'auto',
    needsReview: true,
    reviewReason: 'Bản sao lời kể từ Roblox. Kiểm tra nhịp và hình minh họa trước khi xuất.',
  };
}
export function sharedCues(
  story: StoryFile,
  film: Film,
  styles: Style[],
  speech: {duration: number; words: Cue[]},
) {
  const {duration, scenes, cues} = timeline(film, styles, speech);
  const frame = (sec: number) => Math.round(sec * 30);
  const durationInFrames = frame(duration);
  const beatTimings = scenes.map((s, i) => {
    const {id, text, speaker, scene} = story.beats[i];
    return {
      id,
      text,
      speaker,
      scene,
      startSec: s.start,
      endSec: s.end,
      startFrame: frame(s.start),
      endFrame: frame(s.end),
    };
  });
  if (durationInFrames < 1 || beatTimings.some((b) => b.endFrame <= b.startFrame))
    throw Error('Thời lượng bản phối không phù hợp với số câu.');
  const captions = cues.flatMap((c) => {
    const tokens = c.text.trim().split(/\s+/);
    const at = (i: number) => frame(c.start + (c.end - c.start) * Math.min(i / tokens.length, 1));
    const parts = [];
    for (let i = 0; i < tokens.length; i += 3)
      parts.push({text: tokens.slice(i, i + 3).join(' '), startFrame: at(i), endFrame: at(i + 3)});
    return parts;
  });
  return {fps: 30, durationInSeconds: duration, durationInFrames, beatTimings, captions};
}

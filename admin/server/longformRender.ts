import {readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {bundle} from '@remotion/bundler';
import {openBrowser, selectComposition, renderMedia} from '@remotion/renderer';
import {validateEpisode, type Episode} from '../shared/longform';
export function offsets(frames: number[]) {
  let cursor = 0;
  return frames.map((n) => {
    const start = cursor;
    cursor += n;
    return start;
  });
}
export function chapterKey(parts: (Buffer | string)[]) {
  const h = createHash('sha256');
  for (const p of parts) h.update(String(p.length) + ':').update(p);
  return h.digest('hex').slice(0, 20);
}
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
export function preflight(e: Episode) {
  const errors = validateEpisode(e);
  for (const a of Object.values(e.castAssignments))
    if (a?.kind === 'imported' && !existsSync('public/' + a.glbPath)) errors.push(a.name);
  for (const c of e.chapters) {
    const story = read(c.storyPath);
    if (
      !Array.isArray(story.beats) ||
      story.beats.some(
        (b: {targetSec: number; text: string}, i: number) =>
          !b.text?.trim() ||
          !Number.isFinite(b.targetSec) ||
          b.targetSec < 0 ||
          b.targetSec * 30 >= c.frames ||
          (i > 0 && b.targetSec <= story.beats[i - 1].targetSec),
      )
    )
      errors.push('Invalid cues ' + c.slug);
    if (
      story.needsReview ||
      !story.beats?.length ||
      story.targetSeconds * 30 !== c.frames ||
      story.slug !== c.slug
    )
      errors.push(c.slug + ' needs review');
    for (const b of story.beats ?? [])
      if (b.speaker !== 'narrator' && !e.castAssignments[b.speaker]) errors.push(b.speaker);
  }
  if (errors.length) throw Error(errors.join(', '));
}
const python = '.venv/Scripts/python.exe';
function prepareSpeech(e: Episode) {
  const script = 'scripts/generate-kokoro-tts.py';
  for (const c of e.chapters) {
    const wav = 'public/audio/' + c.slug + '.wav',
      json = 'public/audio/' + c.slug + '-cues.json';
    const modified = Math.max(statSync(c.storyPath).mtimeMs, statSync(script).mtimeMs);
    if ([wav, json].some((p) => !existsSync(p) || statSync(p).mtimeMs < modified)) {
      execFileSync(
        python,
        [
          script,
          '--preset',
          'natural',
          '--no-bgm',
          '--script',
          c.storyPath,
          '--out-wav',
          wav,
          '--out-json',
          json,
        ],
        {stdio: 'inherit'},
      );
    }
    const cues = read(json),
      story = read(c.storyPath);
    if (
      cues.durationInFrames !== c.frames ||
      cues.beatTimings.length !== story.beats.length ||
      cues.beatTimings.some((b: {text: string; speaker: string; startFrame: number}, j: number) => {
        const beat = story.beats[j];
        return (
          b.text !== beat.text ||
          b.speaker !== beat.speaker ||
          Math.abs(b.startFrame - beat.targetSec * 30) > 1
        );
      })
    )
      throw Error('Check speech timing ' + c.slug);
  }
  execFileSync(python, ['scripts/flood-mix.py'], {stdio: 'inherit'});
}
export function verifyVideo(path: string, frames: number, draft: boolean) {
  const streams = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path], {encoding: 'utf8'}),
  ).streams;
  const video = streams.find((s: {codec_type: string}) => s.codec_type === 'video');
  const audio = streams.find((s: {codec_type: string}) => s.codec_type === 'audio');
  if (
    !audio ||
    !video ||
    video.width !== (draft ? 960 : 1920) ||
    video.height !== (draft ? 540 : 1080) ||
    video.r_frame_rate !== (draft ? '2/1' : '30/1') ||
    Number(video.nb_frames) !== Math.ceil(frames / (draft ? 15 : 1)) ||
    ![video, audio].every((s) => Math.abs(Number(s.duration) * 30 - frames) <= 1)
  )
    throw Error('Invalid encoded output ' + path);
}
export async function renderEpisode(e: Episode, draft = false, only = 0): Promise<string> {
  preflight(e);
  if (
    e.slug !== 'flood' ||
    e.chapters.length !== 8 ||
    !Number.isInteger(only) ||
    only < 0 ||
    only > e.chapters.length
  )
    throw Error('Expected flood chapter 1–8 or 0 for all');
  const dir = 'out/' + e.slug + (draft ? '-draft' : '-master');
  mkdirSync(dir, {recursive: true});
  prepareSpeech(e);
  const sharedKey = chapterKey(
    [
      ...['src/animation', 'src/materials', 'src/components'].flatMap((dir) =>
        readdirSync(dir)
          .filter((f) => /\.tsx?$/.test(f))
          .map((f) => dir + '/' + f),
      ),
      'src/scenes/SurvivalChapter.tsx',
      'src/locations/FloodedSchool.tsx',
      'public/assets/skyboxes/skybox-sunset.png',
      'public/assets/skyboxes/skybox-day.png',
      ...Object.values(e.castAssignments).flatMap((a) =>
        a?.kind === 'imported' ? ['public/' + a.glbPath] : [],
      ),
    ].map((f) => readFileSync(f)),
  );
  const serveUrl = await bundle({entryPoint: 'src/index.ts'});
  const browser = await openBrowser('chrome', {chromiumOptions: {gl: 'angle'}});
  const segments: string[] = [];
  try {
    for (const [i, c] of e.chapters.entries()) {
      if (only && only !== i + 1) continue;
      const slug = c.slug;
      const cues = read('public/audio/' + slug + '-cues.json');
      const inputProps = {slug, castMap: e.castAssignments, cues, draft};
      const key = chapterKey([sharedKey, JSON.stringify(inputProps), readFileSync(c.storyPath)]);
      const name = slug + '-' + key + '.mp4';
      segments.push(name);
      if (existsSync(dir + '/' + name)) continue;
      const common = {serveUrl, puppeteerInstance: browser, inputProps};
      const composition = await selectComposition({...common, id: 'SurvivalChapter'});
      let prev = -1;
      await renderMedia({
        ...common,
        composition,
        codec: 'h264',
        muted: true,
        outputLocation: dir + '/' + slug + '.part.mp4',
        concurrency: 2,
        everyNthFrame: draft ? 15 : 1,
        scale: draft ? 0.5 : 1,
        crf: draft ? 21 : 18,
        timeoutInMilliseconds: 120000,
        onProgress: ({renderedFrames}) => {
          const p = Math.floor(renderedFrames / 20);
          if (p > prev) {
            console.log(new Date().toISOString(), slug, renderedFrames);
            prev = p;
          }
        },
      });
      renameSync(dir + '/' + slug + '.part.mp4', dir + '/' + name);
    }
  } finally {
    await browser.close({silent: true});
  }
  if (only) {
    const start = offsets(e.chapters.map((c) => c.frames))[only - 1];
    const frames = e.chapters[only - 1].frames;
    const out = dir + '/review-' + only + '.mp4';
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      dir + '/' + segments[0],
      '-ss',
      String(start / 30),
      '-i',
      'out/flood-mix.wav',
      '-t',
      String(frames / 30),
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      out,
    ]);
    verifyVideo(out, frames, draft);
    return out;
  }
  writeFileSync(dir + '/video.txt', segments.map((s) => 'file ' + s).join('\n'));
  const out = 'out/' + e.slug + (draft ? '-draft' : '') + '.mp4';
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    dir + '/video.txt',
    '-i',
    'out/' + e.slug + '-mix.wav',
    '-map',
    '0:v',
    '-map',
    '1:a',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    out,
  ]);
  verifyVideo(
    out,
    e.chapters.reduce((sum, c) => sum + c.frames, 0),
    draft,
  );
  return out;
}

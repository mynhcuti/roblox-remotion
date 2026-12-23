import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import type {Run} from '../shared/runs';
import {resolveVoice, VOICES} from '../shared/production';
import type {ProjectSummary} from '../src/types';
import type {StoryFile} from './types';
import {artifactsFor, commitFiles, readJson} from './artifacts';
import {revision} from './review';
import {writeIllustrationQa} from './illustrationQa';

type ProcessFn = (
  root: string,
  cmd: string,
  args: string[],
  signal: AbortSignal,
  log: (s: string) => void,
) => Promise<void>;
export const execute: ProcessFn = (root, cmd, args, signal, log) =>
  new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const child = spawn(cmd, args, {
      cwd: root,
      windowsHide: true,
      env: {...process.env, PYTHONIOENCODING: 'utf-8'},
    });
    const stop = () => {
      if (process.platform === 'win32' && child.pid) {
        const kill = spawn('taskkill.exe', ['/T', '/F', '/PID', String(child.pid)], {windowsHide: true});
        kill.on('error', (e) => log(e.message));
        kill.on('close', (code) => {
          if (code) log('Đang chờ tiến trình thoát.');
        });
      } else child.kill();
    };
    signal.addEventListener('abort', stop, {once: true});
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (chunk) => {
        for (const line of String(chunk).split(/[\r\n]+/)) if (line.trim()) log(line.trim().slice(0, 800));
      });
    child.once('error', reject);
    child.once('close', (code) => {
      signal.removeEventListener('abort', stop);
      if (code === 0 && !signal.aborted) resolve();
      else reject(Error(signal.aborted ? 'Đã hủy' : 'Tiến trình kết thúc với mã ' + code));
    });
  });
const python = (root: string) => path.join(root, '.venv', 'Scripts', 'python.exe');
function voiceArgs(s: Partial<StoryFile>) {
  const v = resolveVoice(s);
  if (!VOICES.includes(v.voice) || !(v.baseSpeed > 0 && v.pitchFactor > 0))
    throw Error('Thông số giọng không hợp lệ.');
  const extra = s.voTempoMult && s.voTempoMult !== 1 ? ['--tempo-boost', String(s.voTempoMult)] : [];
  return [
    'scripts/generate-kokoro-tts.py',
    '--preset',
    v.preset,
    '--voice',
    v.voice,
    '--base-speed',
    String(v.baseSpeed),
    '--pitch-factor',
    String(v.pitchFactor),
    ...extra,
    '--no-bgm',
  ];
}
export async function audition(root: string, voice: string, q: Record<string, unknown>, runner = execute) {
  const text = String(q.text || 'Wait! Did you see that? I only have one chance.')
    .trim()
    .slice(0, 300);
  if (!text) throw Error('Nhập câu nghe thử.');
  const args = voiceArgs({
    voice,
    ttsPreset: q.preset === 'viral_shorts' ? 'viral_shorts' : q.preset === 'natural' ? 'natural' : 'legacy',
    baseSpeed: q.baseSpeed == null ? undefined : Number(q.baseSpeed),
    pitchSpeedFactor: q.pitchFactor == null ? undefined : Number(q.pitchFactor),
  });
  const file = '_preview-' + revision([args, text]) + '.wav';
  const output = path.join(root, 'public', 'audio', file);
  if (!fs.existsSync(output)) {
    const temp = workDir(root);
    try {
      const wav = path.join(temp, 'sample.wav');
      await runner(
        root,
        python(root),
        [...args, '--preview-text', text, '--out-wav', wav, '--out-json', path.join(temp, 'sample.json')],
        new AbortController().signal,
        () => {},
      );
      commitFiles([[wav, output]]);
    } finally {
      clearTemp(root, temp);
    }
  }
  return '/media/audio/' + file;
}
function workDir(root: string) {
  const base = path.join(root, 'admin', '.tmp-props');
  fs.mkdirSync(base, {recursive: true});
  return fs.mkdtempSync(path.join(base, 'work-'));
}
function clearTemp(root: string, temp: string) {
  if (path.dirname(temp) === path.resolve(root, 'admin', '.tmp-props') && path.basename(temp).startsWith('work-'))
    fs.rmSync(temp, {recursive: true, force: true, maxRetries: 2});
}
export async function performStage(
  root: string,
  r: Run,
  project: ProjectSummary,
  signal: AbortSignal,
  log: (s: string) => void,
  verify: () => string,
  runner = execute,
) {
  const temp = workDir(root);
  const {slug, stage} = r;
  const storyFile = path.join(root, 'stories', slug + '.json');
  const story = readJson<StoryFile | null>(storyFile, null);
  const {files, record} = artifactsFor(
    root,
    slug,
    story,
    project.castAssignments,
    project.videoFileName || slug + '.mp4',
    slug + '-thumbnail.jpg',
  );
  const key = stage === 'tts' ? 'audio' : stage === 'render' ? 'video' : 'thumbnail';
  const output = path.join(temp, path.basename(files[key][0]));
  const pairs: [string, string][] = [[output, files[key][0]]];
  try {
    if (stage === 'tts') {
      if (!story) throw Error('Thiếu kịch bản.');
      const json = path.join(temp, 'cues.json');
      await runner(
        root,
        python(root),
        [...voiceArgs(story), '--script', storyFile, '--out-wav', output, '--out-json', json],
        signal,
        log,
      );
      const cues = readJson<any>(json, null);
      if (!cues?.durationInFrames || !cues?.beatTimings?.length) throw Error('Không có mốc thời gian hợp lệ.');
      fs.copyFileSync(json, json + '.copy');
      pairs.push([json, files.audio[1]], [json + '.copy', path.join(root, 'src', 'data', slug + '-cues.json')]);
    } else {
      const propsFile = path.join(temp, 'props.json');
      const cues = readJson<any>(files.audio[1], null);
      if(story?.illustrations?.length){
        if(!project.isUniversal||!Array.isArray(cues?.beatTimings)||!Number.isInteger(cues?.durationInFrames))
          throw Error('Cần mốc giọng Roblox để đồng bộ cảnh minh họa.');
        const qa=writeIllustrationQa(root,temp,cues.beatTimings,story.illustrations,cues.durationInFrames);
        if(stage==='render'){
          log('Kiểm tra '+story.illustrations.length+' cảnh Explainer ở 9:16 và 16:9');
          await runner(root,process.execPath,qa,signal,log);
        }
      }
      fs.writeFileSync(
        propsFile,
        JSON.stringify({
          slug,
          castMap: project.castAssignments,
          ...(stage === 'thumbnail' ? {hideCaptions: true} : {}),
          ...(project.isUniversal ? {story, cues} : {}),
        }),
      );
      const frames = cues?.durationInFrames ?? project.durationFrames ?? 270;
      const pick = cues?.beatTimings?.find((b: {scene: string}) => b.scene === 'twist' || b.scene === 'climax');
      const frame = Math.min(
        frames - 1,
        r.frame ?? Math.floor(pick ? (pick.startFrame + pick.endFrame) / 2 : frames * 0.7),
      );
      const options =
        stage === 'thumbnail'
          ? ['--frame=' + frame, '--image-format=jpeg', '--jpeg-quality=90']
          : ['--concurrency=' + (r.concurrency ?? 4)];
      await runner(
        root,
        process.execPath,
        [
          'node_modules/@remotion/cli/remotion-cli.js',
          stage === 'render' ? 'render' : 'still',
          'src/index.ts',
          project.compositionId,
          output,
          '--gl=angle',
          '--props=' + propsFile,
          ...options,
        ],
        signal,
        log,
      );
    }
    signal.throwIfAborted();
    const issue = verify();
    if (issue) throw Error(issue);
    commitFiles(pairs);
    record(key, r.id);
    // A hard link keeps the original version available when the live filename is replaced.
    const history = path.join(root, 'admin', 'data', 'versions', slug);
    const name = r.id + path.extname(output);
    try {
      fs.mkdirSync(history, {recursive: true});
      fs.linkSync(files[key][0], path.join(history, name));
      r.files[stage] = '/media/versions/' + slug + '/' + name;
    } catch {
      log('Không tạo được liên kết lưu phiên bản. Tệp hiện tại vẫn dùng được.');
    }
  } finally {
    clearTemp(root, temp);
  }
}

import path from 'node:path';
import fs from 'node:fs';
import {timeline, type Film, type Style, type Cue, type Result} from '../shared/explainer';
import type {Run} from '../shared/runs';
import {readJson, commitFiles} from './artifacts';
import {execute} from './worker';
import {revision} from './review';

export function srtTime(t: number) {
  const ms = Math.round(t * 1000);
  return new Date(ms).toISOString().slice(11, 23).replace('.', ',');
}
function audioPaths(admin:string,film:Film){
  const key = revision([
    film.voice,
    film.audio,
    film.music,
    film.style,
    film.scenes.map((s) => [s.text, s.seconds, s.sound]),
  ]);
  const cache = path.join(admin, 'data/explainer/cache');
  fs.mkdirSync(cache, {recursive: true});
  const wav = path.join(cache, key + '.wav'),
    json = path.join(cache, key + '.json');
  const url = '/api/explainer/mix/' + key + '.wav';
  return {cache,key,wav,json,url};
}
export function cachedAudio(admin:string,film:Film){
  const {wav,json,url,key}=audioPaths(admin,film);
  if (fs.existsSync(wav) && fs.existsSync(json)) {
    return {key,wav, url, speech: readJson<{duration: number; words: Cue[]}>(json, {duration: 0, words: []})};
  }
}
export async function prepareAudio(
  admin: string,
  film: Film,
  styles: Style[],
  signal: AbortSignal,
  log: (s: string) => void,
) {
  const existing=cachedAudio(admin,film);
  if(existing){
    log('Đang dùng bản âm thanh đã căn trước đó');
    return existing;
  }
  const {cache,wav,json,url}=audioPaths(admin,film);
  const root = path.dirname(admin),
    engine = path.join(root, 'explainer-video');
  const python =
    process.env.EXPLAINER_PYTHON ||
    path.join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const dir = fs.mkdtempSync(path.join(cache, 'mix-'));
  const tmp = (name: string) => path.join(dir, name);
  fs.mkdirSync(dir, {recursive: true});
  const run = (cmd: string, ...args: string[]) => execute(engine, cmd, args, signal, log);
  const voice = tmp('voice.wav');
  try {
    let speech: {duration: number; words: Cue[]} | undefined;
    if (film.voice === 'upload') {
      const src = path.join(admin, 'data/explainer/audio', film.audio!);
      await run(
        'ffmpeg',
        '-loglevel',
        'error',
        '-protocol_whitelist',
        'file,pipe',
        '-f',
        src.endsWith('.wav') ? 'wav' : 'mp3',
        '-i',
        src,
        '-t',
        '601',
        '-ar',
        '48000',
        '-ac',
        '2',
        voice,
      );
      speech = {duration: 0.85 + (fs.statSync(voice).size - 78) / 192000, words: []};
    } else if (film.voice !== 'none') {
      log('Đang tạo giọng và căn phụ đề theo từ');
      fs.writeFileSync(tmp('script.txt'), film.scenes.map((s) => s.text.trim()).join('\n'));
      let track: {engine: string; duration: number; words: Cue[]} = {engine: '', duration: 0, words: []};
      for (let i = 0; i < 3; i++) {
        if (i) log('Kết nối giọng đọc gián đoạn, thử lại lần ' + i);
        await run(
          python,
          'core/audio/tts_align.py',
          '--script-file',
          tmp('script.txt'),
          '--voice',
          film.voice,
          '--out-wav',
          voice,
          '--out-json',
          tmp('speech.json'),
        );
        track = readJson(tmp('speech.json'), track);
        if (track.engine === 'edge-tts' && track.words.length) break;
      }
      if (track.engine !== 'edge-tts' || !track.words.length)
        throw Error('Không lấy được giọng Edge TTS. Kiểm tra mạng, thử lại hoặc dùng bản thu.');
      // mix_master adds a 250 ms lead-in and a 600 ms tail.
      speech = {
        duration: track.duration + 0.85,
        words: track.words.map((w) => ({...w, start: w.start + 0.25, end: w.end + 0.25})),
      };
    }
    const data = timeline(film, styles, speech);
    if (!(data.duration >= 1 && data.duration <= 600) || data.scenes.some((s) => s.end <= s.start))
      throw Error('Kiểm tra độ dài lời kể và bản thu (1–600 giây).');
    const events = data.scenes
      .filter((s) => s.sound !== 'none')
      .map((s) => ({t: s.start, sfx: s.sound, gain: 0.3}));
    fs.writeFileSync(tmp('events.json'), JSON.stringify(events));
    const bgm = film.music === 'auto' ? styles.find((s) => s.id === film.style)!.bgm : film.music;
    log('Trộn âm thanh · ' + data.duration.toFixed(2) + ' giây');
    await run(
      python,
      'core/audio/mix_master.py',
      '--duration',
      String(data.duration),
      '--bgm',
      bgm,
      '--events-json',
      tmp('events.json'),
      '--out',
      tmp('mix.wav'),
      ...(speech ? ['--voice', voice] : []),
    );
    speech ??= {duration: data.duration, words: []};
    fs.writeFileSync(tmp('timing.json'), JSON.stringify(speech));
    commitFiles([
      [tmp('mix.wav'), wav],
      [tmp('timing.json'), json],
    ]);
    for (const name of fs.readdirSync(cache)) {
      if (/^[a-f0-9]{24}\.(wav|json)$/.test(name)) {
        const f = path.join(cache, name);
        if (Date.now() - fs.statSync(f).mtimeMs > 7 * 86400000) fs.rmSync(f, {force: true});
      }
    }
    return {wav, url, speech};
  } finally {
    fs.rmSync(dir, {recursive: true, force: true, maxRetries: 4});
  }
}
export async function renderFilm(
  admin: string,
  film: Film,
  styles: Style[],
  r: Run,
  signal: AbortSignal,
  log: (s: string) => void,
): Promise<Result> {
  const root = path.dirname(admin),
    engine = path.join(root, 'explainer-video');
  const python =
    process.env.EXPLAINER_PYTHON ||
    path.join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const dir = path.join(admin, '.tmp-props', r.id);
  const tmp = (name: string) => path.join(dir, name);
  const run = (cmd: string, ...args: string[]) => execute(engine, cmd, args, signal, log);
  const {speech, wav} = await prepareAudio(admin, film, styles, signal, log);
  const data = timeline(film, styles, speech);
  fs.mkdirSync(dir, {recursive: true});
  try {
    fs.linkSync(wav, tmp('mix.wav'));
    fs.writeFileSync(
      tmp('film.srt'),
      data.cues
        .map((c, i) => [i + 1, srtTime(c.start) + ' --> ' + srtTime(c.end), c.text, ''].join('\n'))
        .join('\n'),
    );
    fs.writeFileSync(
      tmp('index.html'),
      '<!doctype html><meta charset="utf-8"><body><script type="module">import {mount} from "/factory/film.js";mount(' +
        JSON.stringify(data).replace(/</g, '\\u003c') +
        ')</script>',
    );
    log('Kiểm tra bố cục 9:16 và 16:9');
    await run(process.execPath, 'factory/render.mjs', dir, r.aspect!, python, String(data.scenes.length));
    await run('ffmpeg', '-loglevel', 'error', '-i', tmp('cover.webp'), '-q:v', '2', tmp('cover.jpg'));
    await run('ffmpeg', '-loglevel', 'error', '-i', tmp('mix.wav'), '-b:a', '160k', tmp('mix.mp3'));
    signal.throwIfAborted();
    const dest = path.join(admin, 'data/versions', r.slug);
    const url = '/media/versions/' + r.slug + '/' + r.id;
    const pairs: [string, string][] = [
      ['film.mp4', '.mp4'],
      ['cover.jpg', '.jpg'],
      ['mix.mp3', '.mp3'],
      ['film.srt', '.srt'],
    ].map(([name, ext]) => [tmp(name), path.join(dest, r.id + ext)]);
    for (const [name, ext] of [
      ['film.mp4', '.mp4'],
      ['cover.jpg', '.jpg'],
    ]) {
      fs.linkSync(tmp(name), tmp('link' + ext));
      pairs.push([tmp('link' + ext), path.join(root, 'out', r.id + ext)]);
    }
    commitFiles(pairs);
    r.files = {render: url + '.mp4', thumbnail: url + '.jpg', srt: url + '.srt', mix: url + '.mp3'};
    return {
      id: r.id,
      revision: r.revision,
      aspect: r.aspect!,
      seconds: data.duration,
      mp4: r.files.render!,
      poster: r.files.thumbnail!,
      srt: r.files.srt!,
      mix: r.files.mix!,
    };
  } finally {
    fs.rmSync(dir, {recursive: true, force: true, maxRetries: 4});
  }
}

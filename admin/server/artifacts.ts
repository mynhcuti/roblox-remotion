import {audioFingerprint} from '../shared/production';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import type {StoryFile, CastMap} from './types';
import type {Artifact} from '../src/types';
import {revision} from './review';

export function inputHashes(s: StoryFile | null, cast: CastMap, media: unknown = null) {
  const audio = revision(audioFingerprint(s));
  const picture = revision([audio, s?.slug, s?.beats, s?.roles, s?.genre, s?.shots, s?.captionStyle, cast, media, ...(s?.targetSeconds ? [s.targetSeconds] : []), ...(s?.illustrations?.length ? [s.illustrations] : [])]);
  return {audio, thumbnail: picture, video: revision([picture, s?.bgmFile])};
}
export function stamp(files: string[]) {
  return revision(
    files.map((f) => {
      const st = fs.statSync(f, {throwIfNoEntry: false});
      return st?.isFile() ? [path.basename(f), st.size, st.mtimeMs] : null;
    }),
  );
}
export type RecordEntry = {hash: string; stamp: string; version: string; legacy?: boolean};
export function inspectArtifact(files: string[], hash: string, entry?: RecordEntry | null): Artifact {
  if (!files.length || !files.every((f) => fs.statSync(f, {throwIfNoEntry: false})?.isFile()))
    return {state: 'missing', version: null};
  const signature = stamp(files);
  if (!entry || entry.stamp !== signature) return {state: 'unknown', version: signature};
  return {state: entry.hash !== hash ? 'stale' : entry.legacy ? 'unknown' : 'current', version: entry.version};
}
export function readJson<T>(file: string, fallback: T): T {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
export function atomicJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, {force: true});
  }
}
// All temporary outputs have to be complete before any live path changes.
export function commitFiles(pairs: [string, string][]) {
  const saved: [string, string | undefined][] = [];
  for (const [src, dst] of pairs) {
    if (!fs.statSync(src).size) throw Error('Tệp kết quả trống.');
    fs.mkdirSync(path.dirname(dst), {recursive: true});
  }
  try {
    for (const [src, dst] of pairs) {
      const bak = fs.existsSync(dst) ? dst + '.' + randomUUID() + '.bak' : undefined;
      if (bak) fs.linkSync(dst, bak);
      saved.push([dst, bak]);
      fs.renameSync(src, dst);
    }
  } catch (e) {
    for (const [dst, bak] of saved.reverse()) {
      if (bak) fs.renameSync(bak, dst);
      else fs.rmSync(dst, {force: true});
    }
    throw e;
  }
  for (const [, bak] of saved) if (bak) fs.rmSync(bak, {force: true});
}
export function mediaFor(root: string, slug: string, video: string, thumbnail: string) {
  const audio = path.join(root, 'public', 'audio', slug + '.wav');
  const cues = audio.replace(/\.wav$/, '-cues.json');
  return {
    audio: [audio, cues],
    thumbnail: [path.join(root, 'out', thumbnail)],
    video: [path.join(root, 'out', video)],
  };
}
export function artifactsFor(
  root: string,
  slug: string,
  s: StoryFile | null,
  cast: CastMap,
  video: string,
  thumbnail: string,
) {
  const manifest = path.join(root, 'admin', 'data', 'artifacts', slug + '.json');
  const files = mediaFor(root, slug, video, thumbnail);
  const refs = Object.values(cast).flatMap((c) =>
    c?.kind === 'imported' ? [path.join(root, 'public', c.glbPath)] : [],
  );
  const hashes = inputHashes(s, cast, stamp([...files.audio, ...refs]));
  const records = readJson<Partial<Record<keyof typeof files, RecordEntry>>>(manifest, {});
  const artifacts = {
    audio: inspectArtifact(files.audio, hashes.audio, records.audio),
    video: inspectArtifact(files.video, hashes.video, records.video),
    thumbnail: inspectArtifact(files.thumbnail, hashes.thumbnail, records.thumbnail),
  };
  function record(key: keyof typeof files, version: string) {
    records[key] = {hash: hashes[key], stamp: stamp(files[key]), version};
    atomicJson(manifest, records);
  }
  // Freeze the input baseline on first edit, without claiming an older output is current.
  function rememberLegacy() {
    let changed = false;
    for (const key of Object.keys(files) as (keyof typeof files)[]) {
      if (artifacts[key].state !== 'unknown' || records[key]?.stamp === stamp(files[key])) continue;
      const signature = stamp(files[key]);
      records[key] = {hash: hashes[key], stamp: signature, version: signature, legacy: true};
      changed = true;
    }
    if (changed) atomicJson(manifest, records);
  }
  return {artifacts, files, record, rememberLegacy};
}
/** Legacy Kokoro WAVs are mono PCM16 with a 44 byte header. Only verify timing, never authorship. */
export function legacyTimingMatches(wav: string, cues: any, s: StoryFile | null): boolean {
  if (
    !s?.beats.length ||
    cues?.fps !== 30 ||
    !Array.isArray(cues.beatTimings) ||
    cues.beatTimings.length !== s.beats.length
  )
    return false;
  const st = fs.statSync(wav, {throwIfNoEntry: false});
  if (
    !st?.isFile() ||
    Math.abs((st.size - 44) / (2 * cues.sampleRate) - cues.durationInSeconds) > 0.002 ||
    !(cues.durationInSeconds > 0 && cues.sampleRate > 0)
  )
    return false;
  return s.beats.every((beat, i) => {
    const c = cues.beatTimings[i];
    return (
      c?.id === beat.id &&
      c?.speaker === beat.speaker &&
      c?.text === beat.text.trim() &&
      c.startSec >= (cues.beatTimings[i - 1]?.endSec ?? 0) &&
      c.endSec > c.startSec &&
      c.endSec <= cues.durationInSeconds + 1 / 30
    );
  });
}

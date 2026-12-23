import fs from 'node:fs';
import path from 'node:path';
import {BUILTIN_CLIP_LIST} from '../src/animation/keyframeClips.ts';

const REPO_ROOT = process.cwd();
const CSV_PATH = path.join(REPO_ROOT, 'roblox-animations.csv');
const OUT_DIR = path.join(REPO_ROOT, 'public', 'assets', 'animations');
const CLIPS_DIR = path.join(OUT_DIR, 'clips');
const RAW_DIR = path.join(REPO_ROOT, 'admin', 'data', 'animations-raw');

function parseCsvLine(line) {
  const m = line.match(/^"([^"]*)","((?:[^"]|"")*)","([^"]*)","((?:[^"]|"")*)","([^"]*)"$/);
  if (!m) return null;
  return {
    id: m[1],
    name: m[2].replace(/""/g, '"'),
    kind: m[3],
    creator: m[4].replace(/""/g, '"'),
    url: m[5],
  };
}

function inferTags(name, kind) {
  const n = name.toLowerCase();
  const tags = new Set([kind === 'Emote' ? 'emote' : 'animation_pack']);
  if (/(punch|kick|fight|combat|slap|sword|box|karate|ninja|strike|hit)/.test(n)) tags.add('combat');
  if (/(dance|groove|disco|boogie|shuffle|floss|hiphop|breakdance|party|vibe)/.test(n)) tags.add('dance');
  if (/(walk|run|sprint|dash|glide|float|levitat|fly|zombie|ninja)/.test(n)) tags.add('locomotion');
  if (/(jump|flip|backflip|acrobat|parkour|leap)/.test(n)) tags.add('acrobatics');
  if (/(laugh|cry|sad|shy|angry|facepalm|shrug|silly|goofy|meme|troll|ragdoll|fall|sleep|sit)/.test(n)) tags.add('acting');
  if (/(aura|power|super|saiyan|energy|rage|god|hero)/.test(n)) tags.add('power');
  if (/(wave|hi|hello|greet|cheer|clap|salute|bow)/.test(n)) tags.add('greeting');
  return [...tags];
}

function mapSuggestedLocalClip(name) {
  const n = name.toLowerCase();
  if (/(backflip|flip)/.test(n)) return 'backflip';
  if (/(punch|box|karate|strike|fight)/.test(n)) return 'punch_combo';
  if (/(power|aura|super|saiyan|levitat|float|hero)/.test(n)) return 'power_burst';
  if (/(fall|ragdoll|ko|knock|sleep|faint)/.test(n)) return 'knockback_fall';
  if (/(jump|cheer|happy|victory|boogie|celebrat)/.test(n)) return 'victory_jump';
  if (/(pick|grab|search|bend|kneel)/.test(n)) return 'pickup_ground';
  return null;
}

if (!fs.existsSync(CSV_PATH)) {
  console.error('Missing roblox-animations.csv');
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, {recursive: true});
fs.mkdirSync(CLIPS_DIR, {recursive: true});
fs.mkdirSync(RAW_DIR, {recursive: true});

// 1. Export all playable 3D KeyframeClip JSON files into public/assets/animations/clips/
for (const clip of BUILTIN_CLIP_LIST) {
  fs.writeFileSync(path.join(CLIPS_DIR, `${clip.id}.json`), JSON.stringify(clip, null, 2), 'utf-8');
}

// 2. Parse roblox-animations.csv into structured catalog.json
const rawLines = fs.readFileSync(CSV_PATH, 'utf-8').split(/\r?\n/).filter(Boolean).slice(1);
const entries = [];
for (const line of rawLines) {
  const row = parseCsvLine(line);
  if (!row) continue;
  const tags = inferTags(row.name, row.kind);
  const suggestedLocalClip = mapSuggestedLocalClip(row.name);
  entries.push({
    ...row,
    tags,
    suggestedLocalClip,
    isOfficialRoblox: row.creator === 'Roblox',
  });
}

// 3. Probe & cache official Roblox public items (creator === 'Roblox') into admin/data/animations-raw/
let downloadedRaw = 0;
for (const item of entries) {
  if (!item.isOfficialRoblox) continue;
  try {
    if (item.kind === 'Emote') {
      const target = path.join(RAW_DIR, `emote-${item.id}.rbxm`);
      if (!fs.existsSync(target)) {
        const res = await fetch(`https://assetdelivery.roblox.com/v1/asset/?id=${encodeURIComponent(item.id)}`);
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          fs.writeFileSync(target, buf);
          item.rawFile = `admin/data/animations-raw/emote-${item.id}.rbxm`;
          downloadedRaw++;
        }
      } else {
        item.rawFile = `admin/data/animations-raw/emote-${item.id}.rbxm`;
        downloadedRaw++;
      }
    } else if (item.kind === 'AnimationPack') {
      const metaPath = path.join(RAW_DIR, `bundle-${item.id}.json`);
      if (!fs.existsSync(metaPath)) {
        const res = await fetch(`https://catalog.roblox.com/v1/bundles/${encodeURIComponent(item.id)}/details`);
        if (res.ok) {
          const json = await res.json();
          fs.writeFileSync(metaPath, JSON.stringify(json, null, 2), 'utf-8');
          item.bundleMetaFile = `admin/data/animations-raw/bundle-${item.id}.json`;
          downloadedRaw++;
        }
      } else {
        item.bundleMetaFile = `admin/data/animations-raw/bundle-${item.id}.json`;
        downloadedRaw++;
      }
    }
  } catch {
    // ignore transient network errors
  }
}

const catalog = {
  generatedAt: new Date().toISOString(),
  total: entries.length,
  emoteCount: entries.filter((e) => e.kind === 'Emote').length,
  animationPackCount: entries.filter((e) => e.kind === 'AnimationPack').length,
  playableClips: BUILTIN_CLIP_LIST.map((c) => ({
    id: c.id,
    name: c.name,
    labelVi: c.labelVi,
    durationSec: c.durationSec,
    loop: c.loop,
    file: `public/assets/animations/clips/${c.id}.json`,
  })),
  items: entries,
};

fs.writeFileSync(path.join(OUT_DIR, 'catalog.json'), JSON.stringify(catalog, null, 2), 'utf-8');
console.log(
  JSON.stringify({
    catalogPath: 'public/assets/animations/catalog.json',
    total: catalog.total,
    emotes: catalog.emoteCount,
    packs: catalog.animationPackCount,
    playableClips: catalog.playableClips.length,
    officialRawCached: downloadedRaw,
  }),
);

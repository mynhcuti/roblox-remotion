import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {auditStoryViral} from '../shared/viralAudit';
import {suggestWardrobeFromCatalog} from './catalogWardrobe';
import type {StoryFile} from './types';

const execFileAsync = promisify(execFile);

export const BUILTIN_LOCATIONS: Array<{id: string; label: string; group: string}> = [
  {id: 'classroom', label: 'Lớp học (Ban ngày)', group: 'Bối cảnh nội thất'},
  {id: 'classroom_night', label: 'Lớp học (Ban đêm)', group: 'Bối cảnh nội thất'},
  {id: 'cozy_kitchen_day', label: 'Nhà bếp (Ban ngày)', group: 'Bối cảnh nội thất'},
  {id: 'cozy_kitchen', label: 'Nhà bếp (Đêm ấm áp)', group: 'Bối cảnh nội thất'},
  {id: 'house_hallway', label: 'Hành lang nhà (Cửa trước)', group: 'Bối cảnh nội thất'},
  {id: 'lounge', label: 'Phòng khách / Chờ', group: 'Bối cảnh nội thất'},
  {id: 'elevator_lobby', label: 'Sảnh thang máy', group: 'Bối cảnh nội thất'},
  {id: 'vault', label: 'Kho tiền / Két sắt', group: 'Bối cảnh nội thất'},
  {id: 'village_lane', label: 'Con ngõ thị trấn (Hoàng hôn)', group: 'Bối cảnh ngoài trời'},
  {id: 'village_lane_night', label: 'Con ngõ thị trấn (Ban đêm)', group: 'Bối cảnh ngoài trời'},
  {id: 'town_day', label: 'Phố Roblox (Ban ngày)', group: 'Bối cảnh ngoài trời'},
  {id: 'town_golden', label: 'Phố Roblox (Hoàng hôn)', group: 'Bối cảnh ngoài trời'},
  {id: 'town_night', label: 'Phố Roblox (Ban đêm)', group: 'Bối cảnh ngoài trời'},
  {id: 'town_alert', label: 'Phố Roblox (Báo động đỏ)', group: 'Bối cảnh ngoài trời'},
  {id: 'house_exterior_sunset', label: 'Ngoài nhà lúc chiều', group: 'Bối cảnh ngoài trời'},
  {id: 'house_exterior_night', label: 'Ngoài nhà ban đêm', group: 'Bối cảnh ngoài trời'},
  {id: 'mist_forest', label: 'Rừng sương mù', group: 'Bối cảnh ngoài trời'},
];

const CROWD_FIRST_NAMES = [
  'Liam', 'Maya', 'Noah', 'Chloe', 'Owen', 'Zoe', 'Leo', 'Nora', 'Kai', 'Mila', 'Sam', 'Luna',
];

function safeSlug(raw: string): string {
  return raw.replace(/[^a-z0-9_-]/gi, '');
}

function readStoryAndCues(repoRoot: string, slug: string) {
  const storyPath = path.join(repoRoot, 'stories', `${slug}.json`);
  const cuesPath = path.join(repoRoot, 'public', 'audio', `${slug}-cues.json`);
  const story = fs.existsSync(storyPath) ? (JSON.parse(fs.readFileSync(storyPath, 'utf8')) as StoryFile) : null;
  const cues = fs.existsSync(cuesPath) ? (JSON.parse(fs.readFileSync(cuesPath, 'utf8')) as Record<string, unknown>) : null;
  return {story, cues, storyPath, cuesPath};
}

function listImportedMaps(repoRoot: string): Array<{slug: string; name: string; glbPath: string; sizeKb: number}> {
  const mapsDir = path.join(repoRoot, 'public', 'assets', 'maps');
  if (!fs.existsSync(mapsDir)) return [];
  const catalogFile = path.join(mapsDir, 'catalog.json');
  const catalogNames = new Map<string, string>();
  if (fs.existsSync(catalogFile)) {
    try {
      const cat = JSON.parse(fs.readFileSync(catalogFile, 'utf8')) as {maps?: Array<{slug?: string; name?: string}>};
      for (const m of cat.maps || []) {
        if (m.slug) catalogNames.set(m.slug, m.name || m.slug);
      }
    } catch {
      // Ignore malformed catalog.json
    }
  }
  const out: Array<{slug: string; name: string; glbPath: string; sizeKb: number}> = [];
  for (const entry of fs.readdirSync(mapsDir, {withFileTypes: true})) {
    if (!entry.isDirectory()) continue;
    const glb = path.join(mapsDir, entry.name, 'map.glb');
    if (!fs.existsSync(glb)) continue;
    out.push({
      slug: entry.name,
      name: catalogNames.get(entry.name) || entry.name,
      glbPath: `assets/maps/${entry.name}/map.glb`,
      sizeKb: Math.round(fs.statSync(glb).size / 1024),
    });
  }
  return out;
}

async function renderStillFrame(
  repoRoot: string,
  adminDir: string,
  slug: string,
  frame: number,
  outJpg: string,
  options: {hideCaptions?: boolean; thumbnailBanner?: string} = {},
) {
  const {story, cues} = readStoryAndCues(repoRoot, slug);
  if (!story) throw new Error('Không tìm thấy kịch bản để chụp khung hình.');
  const tmpDir = path.join(adminDir, '.tmp-props');
  fs.mkdirSync(tmpDir, {recursive: true});
  const propsPath = path.join(tmpDir, `still-${slug}-${frame}-${Date.now()}.json`);
  fs.mkdirSync(path.dirname(outJpg), {recursive: true});
  try {
    fs.writeFileSync(
      propsPath,
      JSON.stringify({
        slug,
        castMap: story.castAssignments || {},
        story,
        cues,
        hideCaptions: Boolean(options.hideCaptions),
        ...(options.thumbnailBanner ? {thumbnailBanner: options.thumbnailBanner} : {}),
      }),
    );
    await execFileAsync(
      process.execPath,
      [
        'node_modules/@remotion/cli/remotion-cli.js',
        'still',
        'src/index.ts',
        'UniversalShort',
        outJpg,
        '--gl=angle',
        `--frame=${Math.max(0, Math.floor(frame))}`,
        '--image-format=jpeg',
        '--jpeg-quality=90',
        `--props=${propsPath}`,
      ],
      {cwd: repoRoot, windowsHide: true, timeout: 120_000, maxBuffer: 8 * 1024 * 1024},
    );
  } finally {
    fs.rmSync(propsPath, {force: true});
  }
}

export function createStudioToolsRouter(adminDir: string, repoRoot: string): express.Router {
  const router = express.Router();
  const qaDir = path.join(adminDir, 'data', 'qa');
  const thumbsDir = path.join(qaDir, 'thumbs');
  const stillsDir = path.join(qaDir, 'stills');
  fs.mkdirSync(thumbsDir, {recursive: true});
  fs.mkdirSync(stillsDir, {recursive: true});

  // Serve generated stills & thumbnail candidates
  router.get('/image/:kind/:file', (req, res) => {
    const dir = req.params.kind === 'thumb' ? thumbsDir : stillsDir;
    const file = path.basename(req.params.file);
    const full = path.join(dir, file);
    if (!fs.existsSync(full)) {
      res.status(404).json({error: 'Không tìm thấy ảnh xem trước.'});
      return;
    }
    res.sendFile(full);
  });

  // #1: Render 4 clean caption-free thumbnail candidates (with optional short cover headline)
  router.post('/thumbnail-candidates/:slug', async (req, res) => {
    const slug = safeSlug(req.params.slug);
    const banner = typeof req.body?.banner === 'string' ? req.body.banner.trim().slice(0, 32) : '';
    const {story, cues} = readStoryAndCues(repoRoot, slug);
    if (!story) {
      res.status(404).json({error: 'Không tìm thấy kịch bản.'});
      return;
    }
    const totalFrames = Math.max(60, Number((cues as {durationInFrames?: number} | null)?.durationInFrames || 900));
    const picks = [0.1, 0.42, 0.76, 0.93].map((p) => Math.max(2, Math.min(totalFrames - 2, Math.round(totalFrames * p))));
    const ts = Date.now();
    const candidates: Array<{frame: number; sec: number; file: string; url: string}> = [];
    try {
      for (const f of picks) {
        const file = `${slug}-f${f}-${ts}.jpg`;
        const out = path.join(thumbsDir, file);
        await renderStillFrame(repoRoot, adminDir, slug, f, out, {
          hideCaptions: true,
          thumbnailBanner: banner || undefined,
        });
        candidates.push({
          frame: f,
          sec: Number((f / 30).toFixed(1)),
          file,
          url: `/api/studio-tools/image/thumb/${encodeURIComponent(file)}`,
        });
      }
      res.json({slug, candidates});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : String(err)});
    }
  });

  // #1: Apply chosen candidate as official project thumbnail
  router.post('/thumbnail-select/:slug', (req, res) => {
    const slug = safeSlug(req.params.slug);
    const file = path.basename(String(req.body?.file || ''));
    const src = path.join(thumbsDir, file);
    if (!file || !fs.existsSync(src)) {
      res.status(404).json({error: 'Không tìm thấy khung hình ứng viên.'});
      return;
    }
    const dest = path.join(repoRoot, 'out', `${slug}-thumbnail.jpg`);
    fs.mkdirSync(path.dirname(dest), {recursive: true});
    fs.copyFileSync(src, dest);
    res.json({ok: true, thumbnailUrl: `/media/out/${encodeURIComponent(`${slug}-thumbnail.jpg`)}?t=${Date.now()}`});
  });

  // #2: Upload custom BGM or SFX audio directly into public/song/ or public/sfx/
  router.post('/audio-upload', express.json({limit: '35mb'}), (req, res) => {
    const kind = req.body?.kind === 'sfx' ? 'sfx' : 'song';
    const rawName = String(req.body?.fileName || '').trim();
    const base64 = String(req.body?.base64 || '');
    const ext = path.extname(rawName).toLowerCase();
    if (!['.mp3', '.wav', '.ogg', '.m4a'].includes(ext)) {
      res.status(400).json({error: 'Chỉ hỗ trợ tệp âm thanh .mp3, .wav, .ogg hoặc .m4a.'});
      return;
    }
    if (!base64) {
      res.status(400).json({error: 'Thiếu dữ liệu âm thanh.'});
      return;
    }
    const cleanBase = path
      .basename(rawName, ext)
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .trim()
      .slice(0, 48) || `audio-${Date.now()}`;
    const targetDir = path.join(repoRoot, 'public', kind);
    fs.mkdirSync(targetDir, {recursive: true});
    const finalName = `${cleanBase}${ext}`;
    const buf = Buffer.from(base64.replace(/^data:[^;]+;base64,/, ''), 'base64');
    if (buf.length > 26 * 1024 * 1024) {
      res.status(413).json({error: 'Tệp âm thanh vượt quá 26 MB.'});
      return;
    }
    fs.writeFileSync(path.join(targetDir, finalName), buf);
    res.json({
      ok: true,
      kind,
      name: finalName,
      path: `${kind}/${finalName}`,
      url: `/media/${kind}/${encodeURIComponent(finalName)}`,
    });
  });

  // #4: Instant single-shot still preview (1 frame)
  router.post('/shot-still/:slug', async (req, res) => {
    const slug = safeSlug(req.params.slug);
    const frame = Math.max(0, Math.floor(Number(req.body?.frame ?? 0)));
    const hideCaptions = Boolean(req.body?.hideCaptions);
    const file = `${slug}-f${frame}-${Date.now()}.jpg`;
    const out = path.join(stillsDir, file);
    try {
      await renderStillFrame(repoRoot, adminDir, slug, frame, out, {hideCaptions});
      res.json({
        ok: true,
        frame,
        sec: Number((frame / 30).toFixed(2)),
        url: `/api/studio-tools/image/still/${encodeURIComponent(file)}`,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : String(err)});
    }
  });

  // #4: Fast 10-second Hook Draft Render (frames 0..299)
  router.post('/render-hook/:slug', async (req, res) => {
    const slug = safeSlug(req.params.slug);
    const {story, cues} = readStoryAndCues(repoRoot, slug);
    if (!story) {
      res.status(404).json({error: 'Không tìm thấy kịch bản.'});
      return;
    }
    const totalFrames = Math.max(60, Number((cues as {durationInFrames?: number} | null)?.durationInFrames || 300));
    const endFrame = Math.min(totalFrames - 1, Math.max(60, Number(req.body?.seconds || 10) * 30 - 1));
    const tmpDir = path.join(adminDir, '.tmp-props');
    fs.mkdirSync(tmpDir, {recursive: true});
    const propsPath = path.join(tmpDir, `hook-${slug}-${Date.now()}.json`);
    const outMp4 = path.join(repoRoot, 'out', `${slug}-hook10s.mp4`);
    fs.mkdirSync(path.dirname(outMp4), {recursive: true});
    try {
      fs.writeFileSync(propsPath, JSON.stringify({slug, castMap: story.castAssignments || {}, story, cues}));
      await execFileAsync(
        process.execPath,
        [
          'node_modules/@remotion/cli/remotion-cli.js',
          'render',
          'src/index.ts',
          'UniversalShort',
          outMp4,
          '--gl=angle',
          '--concurrency=4',
          `--frames=0-${endFrame}`,
          `--props=${propsPath}`,
        ],
        {cwd: repoRoot, windowsHide: true, timeout: 180_000, maxBuffer: 12 * 1024 * 1024},
      );
      res.json({
        ok: true,
        frames: endFrame + 1,
        durationSec: Number(((endFrame + 1) / 30).toFixed(1)),
        url: `/media/out/${encodeURIComponent(`${slug}-hook10s.mp4`)}?t=${Date.now()}`,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : String(err)});
    } finally {
      fs.rmSync(propsPath, {force: true});
    }
  });

  // #5: Full Locations + Converted .glb Maps catalog & Upload/Convert .rbxl/.rbxlx/.rbxm
  router.get('/maps', (_req, res) => {
    const importedMaps = listImportedMaps(repoRoot);
    const locations = [
      ...BUILTIN_LOCATIONS,
      ...importedMaps.flatMap((m) => [
        {id: `map:${m.slug}:day`, label: `Map 3D: ${m.name} (Ban ngày)`, group: 'Map Roblox đã nhập (.glb)'},
        {id: `map:${m.slug}:sunset`, label: `Map 3D: ${m.name} (Hoàng hôn)`, group: 'Map Roblox đã nhập (.glb)'},
        {id: `map:${m.slug}:night`, label: `Map 3D: ${m.name} (Ban đêm)`, group: 'Map Roblox đã nhập (.glb)'},
      ]),
    ];
    res.json({locations, importedMaps});
  });

  router.post('/maps/upload', express.json({limit: '60mb'}), async (req, res) => {
    const rawName = String(req.body?.fileName || '').trim();
    const base64 = String(req.body?.base64 || '');
    const ext = path.extname(rawName).toLowerCase();
    if (!['.rbxl', '.rbxlx', '.rbxm', '.rbxmx'].includes(ext)) {
      res.status(400).json({error: 'Chỉ hỗ trợ tệp map Roblox Studio: .rbxl, .rbxlx, .rbxm, .rbxmx.'});
      return;
    }
    const cleanBase = path.basename(rawName, ext).replace(/[^a-zA-Z0-9_\-\s]/g, '').trim() || `map-${Date.now()}`;
    const mapDir = path.join(repoRoot, 'map');
    fs.mkdirSync(mapDir, {recursive: true});
    const dest = path.join(mapDir, `${cleanBase}${ext}`);
    try {
      const buf = Buffer.from(base64.replace(/^data:[^;]+;base64,/, ''), 'base64');
      fs.writeFileSync(dest, buf);
      const {stdout} = await execFileAsync(process.execPath, ['scripts/convert-roblox-maps.mjs'], {
        cwd: repoRoot,
        windowsHide: true,
        timeout: 120_000,
        maxBuffer: 8 * 1024 * 1024,
      });
      res.json({ok: true, log: stdout.slice(0, 1200), importedMaps: listImportedMaps(repoRoot)});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : String(err)});
    }
  });

  // #6: Plan a themed batch of diverse crowd NPCs from the 225K catalog
  router.post('/crowd-plan', (req, res) => {
    const theme = String(req.body?.theme || 'Học sinh').trim();
    const count = Math.max(2, Math.min(10, Number(req.body?.count || 5)));
    const plans = Array.from({length: count}, (_, i) => {
      const sug = suggestWardrobeFromCatalog(adminDir, theme, i * 2);
      const personName = CROWD_FIRST_NAMES[i % CROWD_FIRST_NAMES.length];
      return {
        name: `${theme} - ${personName}`,
        links: sug.craftLinks,
        previewItems: [sug.slots.hair, sug.slots.top, sug.slots.bottom, sug.slots.accessory]
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
          .map((x) => ({name: x.name, thumbnailUrl: x.thumbnailUrl, assetId: x.assetId})),
      };
    });
    res.json({theme, count: plans.length, plans});
  });

  // #7: Closed-Loop Performance Matrix correlating published YouTube videos with local story production metrics
  router.get('/analytics-matrix', (_req, res) => {
    const pubPath = path.join(adminDir, 'data', 'publications.json');
    const pubs = fs.existsSync(pubPath)
      ? (JSON.parse(fs.readFileSync(pubPath, 'utf8')) as Array<{
          slug: string;
          title: string;
          videoId: string;
          sentAt?: string;
          privacyStatus?: string;
        }>)
      : [];

    const rows = pubs.map((p) => {
      const {story, cues} = readStoryAndCues(repoRoot, p.slug);
      const dur = Number((cues as {durationInSeconds?: number} | null)?.durationInSeconds ?? story?.targetSeconds ?? 0) || null;
      const viral = story ? auditStoryViral(story, dur) : null;
      return {
        slug: p.slug,
        title: p.title,
        videoId: p.videoId,
        sentAt: p.sentAt || null,
        privacyStatus: p.privacyStatus || 'public',
        genre: story?.genre || 'unknown',
        ttsPreset: story?.ttsPreset || 'unknown',
        durationSec: viral?.metrics.durationSec ?? dur,
        shotCount: viral?.metrics.shotCount ?? null,
        avgShotSec: viral?.metrics.avgShotSec ?? null,
        viralScore: viral?.score ?? null,
        viralGrade: viral?.grade ?? null,
      };
    });

    res.json({rows});
  });

  // #8: Version History & 1-Click Rollback
  router.get('/versions/:slug', (req, res) => {
    const slug = safeSlug(req.params.slug);
    const dir = path.join(adminDir, 'data', 'versions', slug);
    if (!fs.existsSync(dir)) {
      res.json({slug, versions: []});
      return;
    }
    const versions = fs
      .readdirSync(dir, {withFileTypes: true})
      .filter((e) => e.isFile())
      .map((e) => {
        const full = path.join(dir, e.name);
        const st = fs.statSync(full);
        const ext = path.extname(e.name).toLowerCase();
        const kind = ext === '.json' ? 'script' : ext === '.wav' ? 'audio' : ext === '.mp4' ? 'video' : ext === '.jpg' ? 'thumbnail' : 'other';
        return {
          fileName: e.name,
          kind,
          sizeKb: Math.round(st.size / 1024),
          modifiedAt: st.mtime.toISOString(),
          url: `/media/versions/${encodeURIComponent(slug)}/${encodeURIComponent(e.name)}`,
        };
      })
      .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
      .slice(0, 30);
    res.json({slug, versions});
  });

  router.post('/versions/:slug/restore', (req, res) => {
    const slug = safeSlug(req.params.slug);
    const fileName = path.basename(String(req.body?.fileName || ''));
    const dir = path.join(adminDir, 'data', 'versions', slug);
    const src = path.join(dir, fileName);
    if (!fileName || !fs.existsSync(src)) {
      res.status(404).json({error: 'Không tìm thấy bản lưu cần khôi phục.'});
      return;
    }
    const ext = path.extname(fileName).toLowerCase();
    const stamp = Date.now();
    if (ext === '.json') {
      const target = path.join(repoRoot, 'stories', `${slug}.json`);
      if (fs.existsSync(target)) {
        fs.copyFileSync(target, path.join(dir, `before-restore-${stamp}.json`));
      }
      fs.copyFileSync(src, target);
      const pubTarget = path.join(repoRoot, 'public', 'stories', `${slug}.json`);
      if (fs.existsSync(pubTarget)) fs.copyFileSync(src, pubTarget);
      const restored = JSON.parse(fs.readFileSync(target, 'utf8')) as StoryFile;
      res.json({ok: true, kind: 'script', story: restored});
      return;
    }
    if (ext === '.wav') {
      const target = path.join(repoRoot, 'public', 'audio', `${slug}.wav`);
      if (fs.existsSync(target)) fs.copyFileSync(target, path.join(dir, `before-restore-${stamp}.wav`));
      fs.copyFileSync(src, target);
      res.json({ok: true, kind: 'audio'});
      return;
    }
    if (ext === '.mp4') {
      const target = path.join(repoRoot, 'out', `${slug}.mp4`);
      if (fs.existsSync(target)) fs.copyFileSync(target, path.join(dir, `before-restore-${stamp}.mp4`));
      fs.copyFileSync(src, target);
      res.json({ok: true, kind: 'video'});
      return;
    }
    if (ext === '.jpg') {
      const target = path.join(repoRoot, 'out', `${slug}-thumbnail.jpg`);
      if (fs.existsSync(target)) fs.copyFileSync(target, path.join(dir, `before-restore-${stamp}.jpg`));
      fs.copyFileSync(src, target);
      res.json({ok: true, kind: 'thumbnail'});
      return;
    }
    res.status(400).json({error: 'Định dạng tệp này không hỗ trợ khôi phục.'});
  });

  return router;
}

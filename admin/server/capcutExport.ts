import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {StoryFile} from './types';

interface CueCaption {
  text: string;
  startFrame: number;
  endFrame: number;
  highlight?: boolean;
  speaker?: string;
}

interface CuesFile {
  fps?: number;
  durationInSeconds?: number;
  captions?: CueCaption[];
}

export interface CapCutExportResult {
  draftDir: string;
  draftName: string;
  draftContentPath: string;
  draftMetaPath: string;
  copiedToCapCut: string | null;
  videoSegments: number;
  textSegments: number;
  durationSec: number;
}

const uid = () => crypto.randomUUID().toUpperCase();
const toUs = (sec: number) => Math.max(0, Math.round(sec * 1_000_000));

/** Auto-detect standard Windows CapCut Desktop Drafts folder if installed on this machine. */
export function detectCapCutDraftsRoot(): string | null {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) return null;
  const candidate = path.join(localAppData, 'CapCut', 'User Data', 'Projects', 'com.lveditor.draft');
  return fs.existsSync(candidate) ? candidate : null;
}

/**
 * Generates a complete CapCut Desktop Draft folder (`draft_content.json` + `draft_meta_info.json`):
 * - Pre-sliced video track matching every shot boundary (`story.shots[]`, supporting per-shot Roblox Studio `videoClipPath` or full `out/<slug>.mp4`)
 * - Audio track linking `public/audio/<slug>.wav`
 * - Editable subtitle text track populated from `public/audio/<slug>-cues.json`
 */
export function exportCapCutDraft(
  root: string,
  story: StoryFile,
  opts?: {copyToDesktopDrafts?: boolean; customDraftsRoot?: string},
): CapCutExportResult {
  const slug = story.slug;
  const mp4Path = path.resolve(root, 'out', `${slug}.mp4`);
  const wavPath = path.resolve(root, 'public', 'audio', `${slug}.wav`);
  const cuesPath = path.resolve(root, 'public', 'audio', `${slug}-cues.json`);

  const cues: CuesFile = fs.existsSync(cuesPath) ? JSON.parse(fs.readFileSync(cuesPath, 'utf8')) : {};
  const fps = cues.fps || 30;
  const shots = story.shots?.length
    ? story.shots
    : [
        {
          id: 'shot_full',
          startSec: 0,
          endSec: cues.durationInSeconds || story.targetSeconds || 45,
          location: 'town_day',
          cameraType: 'medium_34',
        },
      ];
  const durationSec = Number((cues.durationInSeconds ?? shots[shots.length - 1]?.endSec ?? 45).toFixed(3));
  const durationUs = toUs(durationSec);

  const videosMat: unknown[] = [];
  const audiosMat: unknown[] = [];
  const textsMat: unknown[] = [];
  const speedsMat: unknown[] = [];
  const videoSegments: unknown[] = [];
  const audioSegments: unknown[] = [];
  const textSegments: unknown[] = [];

  // Shared master MP4 material (used for shots without an individual Roblox Studio videoClipPath)
  const masterVideoId = uid();
  if (fs.existsSync(mp4Path)) {
    videosMat.push({
      id: masterVideoId,
      type: 'video',
      path: mp4Path,
      material_name: `${slug}.mp4`,
      width: 1080,
      height: 1920,
      duration: durationUs,
      category_name: 'local',
    });
  }

  for (const sh of shots) {
    const startUs = toUs(sh.startSec);
    const spanUs = Math.max(33_333, toUs(sh.endSec - sh.startSec));
    const speedVal = Number((sh.videoPlaybackRate ?? sh.timeScale ?? 1).toFixed(2));
    const speedId = uid();
    speedsMat.push({id: speedId, mode: 0, speed: speedVal, type: 'speed'});

    let matId = masterVideoId;
    let srcStartUs = startUs;
    if (sh.videoClipPath) {
      const clipAbs = path.resolve(root, 'public', sh.videoClipPath);
      matId = uid();
      srcStartUs = toUs(sh.videoStartSec ?? 0);
      videosMat.push({
        id: matId,
        type: 'video',
        path: clipAbs,
        material_name: path.basename(clipAbs),
        width: 1080,
        height: 1920,
        duration: spanUs,
        category_name: 'local',
      });
    }

    if (videosMat.length > 0) {
      videoSegments.push({
        id: uid(),
        material_id: matId,
        extra_material_refs: [speedId],
        speed: speedVal,
        volume: 0,
        source_timerange: {start: srcStartUs, duration: spanUs},
        target_timerange: {start: startUs, duration: spanUs},
        clip: {
          alpha: 1,
          flip: {horizontal: false, vertical: false},
          rotation: 0,
          scale: {x: 1, y: 1},
          transform: {x: 0, y: 0},
        },
        visible: true,
      });
    }
  }

  // Audio track (Kokoro/ElevenLabs VO WAV)
  if (fs.existsSync(wavPath)) {
    const audioId = uid();
    const audioSpeedId = uid();
    const audioSpeed = 1.0;
    speedsMat.push({id: audioSpeedId, mode: 0, speed: audioSpeed, type: 'speed'});
    audiosMat.push({
      id: audioId,
      type: 'extract_music',
      path: wavPath,
      name: `${slug}.wav`,
      duration: durationUs,
      category_name: 'local',
    });
    audioSegments.push({
      id: uid(),
      material_id: audioId,
      extra_material_refs: [audioSpeedId],
      speed: audioSpeed,
      volume: 1.0,
      source_timerange: {start: 0, duration: durationUs},
      target_timerange: {start: 0, duration: durationUs},
      visible: true,
    });
  }

  // Editable CapCut Subtitle Text Track
  for (const cap of cues.captions || []) {
    const startUs = toUs(cap.startFrame / fps);
    const endUs = toUs(cap.endFrame / fps);
    const spanUs = Math.max(66_666, endUs - startUs);
    const textId = uid();
    const label = story.captionStyle === 'viral_red' ? cap.text.toUpperCase() : cap.text;
    const isRed = Boolean(cap.highlight) && story.captionStyle === 'viral_red';
    textsMat.push({
      id: textId,
      type: 'subtitle',
      content: JSON.stringify({
        text: label,
        styles: [
          {
            fill: {content: {solid: {color: isRed ? [1, 0.1, 0.1] : [1, 1, 1]}}},
            strokes: [{content: {solid: {color: [0, 0, 0]}}, width: 0.12}],
            size: 9.0,
            bold: true,
            range: [0, label.length],
          },
        ],
      }),
      font_size: 9.0,
      alignment: 1,
    });
    textSegments.push({
      id: uid(),
      material_id: textId,
      extra_material_refs: [],
      source_timerange: {start: 0, duration: spanUs},
      target_timerange: {start: startUs, duration: spanUs},
      clip: {
        alpha: 1,
        rotation: 0,
        scale: {x: 1, y: 1},
        transform: {x: 0, y: -0.22},
      },
      visible: true,
    });
  }

  const nowUs = Date.now() * 1000;
  const draftId = uid();
  const draftName = `RobloxFactory_${slug}`;

  const draftContent = {
    canvas_config: {height: 1920, ratio: '9:16', width: 1080},
    color_space: 0,
    config: {maintrack_adsorb: true},
    create_time: nowUs,
    duration: durationUs,
    fps: 60,
    id: draftId,
    materials: {
      audios: audiosMat,
      speeds: speedsMat,
      texts: textsMat,
      videos: videosMat,
    },
    name: draftName,
    new_version: '110.0.0',
    platform: {app_id: 359289, app_source: 'cc', os: 'windows'},
    tracks: [
      {attribute: 0, flag: 0, id: uid(), segments: videoSegments, type: 'video'},
      {attribute: 0, flag: 0, id: uid(), segments: audioSegments, type: 'audio'},
      {attribute: 0, flag: 0, id: uid(), segments: textSegments, type: 'text'},
    ],
    update_time: nowUs,
    version: 360000,
  };

  const draftDir = path.resolve(root, 'out', 'capcut-drafts', draftName);
  fs.mkdirSync(draftDir, {recursive: true});

  const draftMeta = {
    draft_cloud_capcut_purchase_info: '',
    draft_fold_path: draftDir,
    draft_id: draftId,
    draft_is_invisible: false,
    draft_name: draftName,
    draft_removable_storage_device: '',
    draft_root_path: path.dirname(draftDir),
    tm_draft_create: nowUs,
    tm_draft_modified: nowUs,
    tm_duration: durationUs,
  };

  const draftContentPath = path.join(draftDir, 'draft_content.json');
  const draftMetaPath = path.join(draftDir, 'draft_meta_info.json');
  fs.writeFileSync(draftContentPath, JSON.stringify(draftContent, null, 2), 'utf8');
  fs.writeFileSync(draftMetaPath, JSON.stringify(draftMeta, null, 2), 'utf8');

  let copiedToCapCut: string | null = null;
  if (opts?.copyToDesktopDrafts) {
    const desktopRoot = opts.customDraftsRoot || detectCapCutDraftsRoot();
    if (desktopRoot && fs.existsSync(desktopRoot)) {
      const targetDir = path.join(desktopRoot, draftName);
      fs.mkdirSync(targetDir, {recursive: true});
      const desktopMeta = {...draftMeta, draft_fold_path: targetDir, draft_root_path: desktopRoot};
      fs.writeFileSync(path.join(targetDir, 'draft_content.json'), JSON.stringify(draftContent, null, 2), 'utf8');
      fs.writeFileSync(path.join(targetDir, 'draft_meta_info.json'), JSON.stringify(desktopMeta, null, 2), 'utf8');
      copiedToCapCut = targetDir;
    }
  }

  return {
    draftDir,
    draftName,
    draftContentPath,
    draftMetaPath,
    copiedToCapCut,
    videoSegments: videoSegments.length,
    textSegments: textSegments.length,
    durationSec,
  };
}

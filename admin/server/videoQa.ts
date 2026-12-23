import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {auditStoryViral, autoPaceShotsToViral, type ViralAuditReport} from '../shared/viralAudit';
import type {StoryFile} from './types';

const execFileAsync = promisify(execFile);

export interface VideoMediaQa {
  exists: boolean;
  fileName: string | null;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  avgLuma: number | null;
  integratedLufs: number | null;
  contactSheetUrl: string | null;
  mediaIssues: Array<{severity: 'ok' | 'warn' | 'fail'; label: string; detail: string}>;
}

export interface FullProjectQaResult {
  slug: string;
  checkedAt: string;
  viral: ViralAuditReport;
  media: VideoMediaQa;
}

async function probeMp4(mp4Path: string): Promise<{durationSec: number | null; width: number | null; height: number | null; fps: number | null}> {
  try {
    const {stdout} = await execFileAsync(
      'ffprobe',
      ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate:format=duration', '-of', 'json', mp4Path],
      {windowsHide: true, timeout: 15000},
    );
    const data = JSON.parse(stdout) as {
      format?: {duration?: string};
      streams?: Array<{width?: number; height?: number; r_frame_rate?: string}>;
    };
    const st = data.streams?.[0];
    let fps: number | null = null;
    if (st?.r_frame_rate) {
      const [a, b] = st.r_frame_rate.split('/').map(Number);
      if (a && b) fps = Number((a / b).toFixed(2));
    }
    return {
      durationSec: data.format?.duration ? Number(Number(data.format.duration).toFixed(2)) : null,
      width: st?.width ?? null,
      height: st?.height ?? null,
      fps,
    };
  } catch {
    return {durationSec: null, width: null, height: null, fps: null};
  }
}

async function measureAudioAndLuma(mp4Path: string, durationSec: number): Promise<{avgLuma: number | null; integratedLufs: number | null}> {
  let integratedLufs: number | null = null;
  let avgLuma: number | null = null;

  try {
    const {stderr} = await execFileAsync(
      'ffmpeg',
      ['-hide_banner', '-i', mp4Path, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'],
      {windowsHide: true, timeout: 25000, maxBuffer: 4 * 1024 * 1024},
    );
    const m = stderr.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/);
    if (m) integratedLufs = Number(m[1]);
  } catch {
    // Optional audio loudness metric
  }

  try {
    const step = Math.max(0.6, durationSec / 6);
    const {stdout, stderr} = await execFileAsync(
      'ffmpeg',
      [
        '-hide_banner',
        '-i',
        mp4Path,
        '-vf',
        `fps=1/${step.toFixed(2)},scale=180:-1,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-`,
        '-frames:v',
        '6',
        '-f',
        'null',
        '-',
      ],
      {windowsHide: true, timeout: 20000, maxBuffer: 2 * 1024 * 1024},
    );
    const combined = `${stdout}\n${stderr}`;
    const matches = Array.from(combined.matchAll(/lavfi\.signalstats\.YAVG=(\d+(?:\.\d+)?)/g)).map((x) => Number(x[1]));
    if (matches.length > 0) {
      avgLuma = Number((matches.reduce((a, b) => a + b, 0) / matches.length).toFixed(1));
    }
  } catch {
    // Optional brightness metric
  }

  return {avgLuma, integratedLufs};
}

async function generateContactSheet(mp4Path: string, outJpg: string, durationSec: number): Promise<boolean> {
  try {
    fs.mkdirSync(path.dirname(outJpg), {recursive: true});
    const fps = (9 / Math.max(3, durationSec)).toFixed(4);
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-i',
        mp4Path,
        '-vf',
        `fps=${fps},scale=360:-1,tile=3x3`,
        '-frames:v',
        '1',
        '-q:v',
        '4',
        outJpg,
      ],
      {windowsHide: true, timeout: 30000},
    );
    return fs.existsSync(outJpg) && fs.statSync(outJpg).size > 500;
  } catch {
    return false;
  }
}

export function createVideoQaRouter(adminDir: string, repoRoot: string): express.Router {
  const router = express.Router();
  const qaDir = path.join(adminDir, 'data', 'qa');
  fs.mkdirSync(qaDir, {recursive: true});

  router.get('/contact/:slug', (req, res) => {
    const slug = req.params.slug.replace(/[^a-z0-9_-]/gi, '');
    const file = path.join(qaDir, `${slug}-contact.jpg`);
    if (!fs.existsSync(file)) {
      res.status(404).json({error: 'Chưa có contact-sheet cho dự án này.'});
      return;
    }
    res.sendFile(file);
  });

  router.post('/run/:slug', async (req, res) => {
    const slug = req.params.slug.replace(/[^a-z0-9_-]/gi, '');
    const storyPath = path.join(repoRoot, 'stories', `${slug}.json`);
    const cuesPath = path.join(repoRoot, 'public', 'audio', `${slug}-cues.json`);
    const mp4Path = path.join(repoRoot, 'out', `${slug}.mp4`);

    const story = fs.existsSync(storyPath)
      ? (JSON.parse(fs.readFileSync(storyPath, 'utf8')) as StoryFile)
      : null;
    const cues = fs.existsSync(cuesPath)
      ? (JSON.parse(fs.readFileSync(cuesPath, 'utf8')) as {durationInSeconds?: number})
      : null;

    let media: VideoMediaQa = {
      exists: false,
      fileName: null,
      durationSec: null,
      width: null,
      height: null,
      fps: null,
      avgLuma: null,
      integratedLufs: null,
      contactSheetUrl: null,
      mediaIssues: [],
    };

    if (fs.existsSync(mp4Path)) {
      const probe = await probeMp4(mp4Path);
      const dur = probe.durationSec ?? cues?.durationInSeconds ?? 45;
      const {avgLuma, integratedLufs} = await measureAudioAndLuma(mp4Path, dur);
      const contactPath = path.join(qaDir, `${slug}-contact.jpg`);
      const hasSheet = await generateContactSheet(mp4Path, contactPath, dur);

      const mediaIssues: VideoMediaQa['mediaIssues'] = [];
      const specOk = probe.width === 1080 && probe.height === 1920 && probe.fps !== null && Math.abs(probe.fps - 30) < 0.5;
      mediaIssues.push({
        severity: specOk ? 'ok' : 'warn',
        label: 'Thông số 9:16 chuẩn Shorts',
        detail: `${probe.width ?? '?'}x${probe.height ?? '?'} @ ${probe.fps ?? '?'}fps · ${probe.durationSec ?? '?'}s`,
      });
      if (avgLuma !== null) {
        const brightOk = avgLuma >= 68 && avgLuma <= 205;
        mediaIssues.push({
          severity: brightOk ? 'ok' : avgLuma < 52 ? 'fail' : 'warn',
          label: 'Độ sáng khung hình (trên màn hình điện thoại)',
          detail:
            avgLuma < 68
              ? `Độ sáng TB ${avgLuma}/255 — hơi tối/xỉn! Cần tăng ánh sáng Roblox Daylight hoặc kiểm tra map tối.`
              : avgLuma > 205
                ? `Độ sáng TB ${avgLuma}/255 — có nguy cơ cháy sáng.`
                : `Độ sáng TB ${avgLuma}/255 — đạt chuẩn tươi sáng rõ nét.`,
        });
      }
      if (integratedLufs !== null) {
        const lufsOk = integratedLufs >= -17 && integratedLufs <= -11;
        mediaIssues.push({
          severity: lufsOk ? 'ok' : 'warn',
          label: 'Âm lượng chuẩn Shorts (-14 LUFS)',
          detail: `Đo được ${integratedLufs} LUFS (${lufsOk ? 'đạt chuẩn -14 LUFS' : 'nên điều chỉnh quanh -14 LUFS'}).`,
        });
      }

      media = {
        exists: true,
        fileName: `${slug}.mp4`,
        durationSec: probe.durationSec,
        width: probe.width,
        height: probe.height,
        fps: probe.fps,
        avgLuma,
        integratedLufs,
        contactSheetUrl: hasSheet ? `/api/video-qa/contact/${slug}?t=${Date.now()}` : null,
        mediaIssues,
      };
    }

    const actualDur = media.durationSec ?? cues?.durationInSeconds ?? null;
    const viral = auditStoryViral(story, actualDur);

    const payload: FullProjectQaResult = {
      slug,
      checkedAt: new Date().toISOString(),
      viral,
      media,
    };
    res.json(payload);
  });

  // 1-click Auto-Pace: split long shots (> 2.5s) into snappy 1.5-2.2s viral sub-shots with safe backup
  router.post('/auto-pace/:slug', (req, res) => {
    const slug = req.params.slug.replace(/[^a-z0-9_-]/gi, '');
    const storyPath = path.join(repoRoot, 'stories', `${slug}.json`);
    const cuesPath = path.join(repoRoot, 'public', 'audio', `${slug}-cues.json`);
    if (!fs.existsSync(storyPath)) {
      res.status(404).json({error: 'Không tìm thấy file kịch bản.'});
      return;
    }
    const story = JSON.parse(fs.readFileSync(storyPath, 'utf8')) as StoryFile;
    const cues = fs.existsSync(cuesPath)
      ? (JSON.parse(fs.readFileSync(cuesPath, 'utf8')) as {durationInSeconds?: number})
      : null;

    // Keep backup of previous shots version before rewriting
    const backupDir = path.join(adminDir, 'data', 'versions', slug);
    fs.mkdirSync(backupDir, {recursive: true});
    fs.writeFileSync(
      path.join(backupDir, `pre-autopace-${Date.now()}.json`),
      JSON.stringify(story, null, 2),
      'utf8',
    );

    const nextShots = autoPaceShotsToViral(story, cues?.durationInSeconds ?? null, 2.4);
    const updated: StoryFile = {...story, shots: nextShots};
    fs.writeFileSync(storyPath, JSON.stringify(updated, null, 2), 'utf8');
    // Sync public/stories if present
    const pubStory = path.join(repoRoot, 'public', 'stories', `${slug}.json`);
    if (fs.existsSync(pubStory)) {
      fs.writeFileSync(pubStory, JSON.stringify(updated, null, 2), 'utf8');
    }

    const viral = auditStoryViral(updated, cues?.durationInSeconds ?? null);
    res.json({ok: true, shotCount: nextShots.length, story: updated, viral});
  });

  return router;
}

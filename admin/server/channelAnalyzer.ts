import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {videoDuration, videosById} from './analytics';

export interface ExplainerStyleMeta {
  id: string;
  station: string;
  stationTitleEn: string;
  titleEn: string;
  taglineEn: string;
  palette: string[];
  bgm: string;
  bestForEn: string[];
  tech: string[];
  supports: string[];
  benchmarkHandles: string[];
  styleNotes: string;
}

export interface AnalyzedVideoItem {
  videoId: string;
  title: string;
  url: string;
  thumbnail: string;
  views: number | null;
  viewText: string;
  publishedText: string;
  durationSec: number | null;
  durationText: string;
  isShort: boolean;
  outlierScore: number | null;
  hookType: string;
  transcriptSnippet?: string;
}

export interface MatchedExplainerStyle {
  id: string;
  titleEn: string;
  stationTitleEn: string;
  matchScore: number;
  matchReasons: string[];
  palette: string[];
  bgm: string;
  bestForEn: string[];
  tech: string[];
  benchmarkHandles: string[];
  styleNotes: string;
}

export interface ChannelAnalysisReport {
  id: string;
  createdAt: string;
  inputUrl: string;
  channel: {
    channelId: string | null;
    name: string;
    handle: string | null;
    url: string;
    avatarUrl: string | null;
    bannerUrl: string | null;
    description: string;
    subscriberText: string;
    videoCountText: string;
    keywords: string[];
  };
  metrics: {
    sampleCount: number;
    shortsCount: number;
    longFormCount: number;
    shortsRatioPct: number;
    avgViews: number | null;
    medianViews: number | null;
    maxViews: number | null;
    avgDurationSec: number | null;
    durationSampleCount: number;
    apiVideoCount: number;
    viewSampleCount: number;
    dominantFormat: 'Shorts (9:16)' | 'Long-form (16:9)' | 'Hybrid (9:16 + 16:9)';
    dominantAspect: '9:16' | '16:9';
    detectedLanguage: 'vi' | 'en' | 'mixed';
    detectedNiche: string;
    transcriptSampledCount: number;
  };
  videos: AnalyzedVideoItem[];
  topOutliers: AnalyzedVideoItem[];
  styleDna: {
    visualMedium: string;
    recommendedCutCadence: string;
    cameraGrammar: string[];
    lightingMood: string;
    typographyStyle: string;
    palette: string[];
    matchedExplainerStyles: MatchedExplainerStyle[];
    directorPlaybookAudit: Array<{
      criterion: string;
      score: number;
      assessment: string;
    }>;
  };
  scriptDna: {
    pov: string;
    avgTitleWords: number;
    questionTitlePct: number;
    numberTitlePct: number;
    capsEmphasisPct: number;
    estimatedWpm: number;
    dominantHookFormulas: Array<{
      name: string;
      count: number;
      pct: number;
      formula: string;
    }>;
    powerWords: Array<{word: string; count: number}>;
    recurringSeries: string[];
    openingHookSamples: Array<{
      videoTitle: string;
      openingLines: string;
      source: 'transcript' | 'title_inferred';
    }>;
    fiveActBlueprint: Array<{
      act: string;
      window: string;
      goal: string;
      channelTechnique: string;
    }>;
  };
  audioDna: {
    recommendedBgmBed: string;
    lufsTarget: string;
    duckingDb: string;
    pacingStyle: string;
    recommendedFoley: Array<{cue: string; when: string; gain: string}>;
  };
  contentStrategy: {
    pillars: Array<{topic: string; videoCount: number; avgViews: number}>;
    strengths: string[];
    gapsAndOpportunities: string[];
    actionableIdeas: Array<{
      title: string;
      hook0to3s: string;
      twist: string;
      aspect: '9:16' | '16:9';
      recommendedStyleId: string;
      robloxGenre: 'absurd_law' | 'rules_horror' | 'emotional';
      draftScript: string;
    }>;
    explainerPrompt: string;
  };
  dataSources: string[];
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let cachedStyles: ExplainerStyleMeta[] | null = null;

function parseBenchmarkMap(repoRoot: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const catalogPath = path.join(repoRoot, 'explainer-video', 'skills', 'explainer-video', 'references', 'style-catalog.md');
  if (!fs.existsSync(catalogPath)) return map;
  const txt = fs.readFileSync(catalogPath, 'utf8');
  for (const line of txt.split(/\r?\n/)) {
    if (!line.startsWith('|')) continue;
    const slugMatch = line.match(/\[`([^`]+)`\]/);
    if (!slugMatch) continue;
    const handles = Array.from(line.matchAll(/@([A-Za-z0-9_.-]+)/g)).map((m) => '@' + m[1].toLowerCase());
    if (handles.length > 0) map.set(slugMatch[1], handles);
  }
  return map;
}

export function loadExplainerStyles(repoRoot: string): ExplainerStyleMeta[] {
  if (cachedStyles) return cachedStyles;
  const stylesDir = path.join(repoRoot, 'explainer-video', 'styles');
  if (!fs.existsSync(stylesDir)) return [];
  const benchmarks = parseBenchmarkMap(repoRoot);
  const out: ExplainerStyleMeta[] = [];

  for (const entry of fs.readdirSync(stylesDir, {withFileTypes: true})) {
    if (!entry.isDirectory()) continue;
    const jsonPath = path.join(stylesDir, entry.name, 'style.json');
    if (!fs.existsSync(jsonPath)) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as Record<string, unknown>;
      const mdPath = path.join(stylesDir, entry.name, 'STYLE.md');
      let styleNotes = '';
      if (fs.existsSync(mdPath)) {
        const md = fs.readFileSync(mdPath, 'utf8');
        styleNotes = md
          .split(/\r?\n/)
          .filter((l) => l.trim() && !l.startsWith('#') && !l.startsWith('!['))
          .slice(0, 4)
          .join(' ')
          .slice(0, 320);
      }
      const id = String(raw.id || entry.name);
      out.push({
        id,
        station: String(raw.station || ''),
        stationTitleEn: String(raw.stationTitleEn || ''),
        titleEn: String(raw.titleEn || id),
        taglineEn: String(raw.taglineEn || ''),
        palette: Array.isArray(raw.palette) ? raw.palette.map(String).slice(0, 7) : ['#0f172a', '#38bdf8', '#f8fafc'],
        bgm: String(raw.bgm || 'editorial_pulse'),
        bestForEn: Array.isArray(raw.bestForEn) ? raw.bestForEn.map(String) : [],
        tech: Array.isArray(raw.tech) ? raw.tech.map(String) : [],
        supports: Array.isArray(raw.supports) ? raw.supports.map(String) : ['16:9', '9:16'],
        benchmarkHandles: benchmarks.get(id) ?? [],
        styleNotes,
      });
    } catch {
      // Skip malformed style.json
    }
  }
  cachedStyles = out;
  return out;
}

function normalizeInputUrl(raw: string): {url: string; videoId: string | null} {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('Vui lòng nhập link kênh YouTube, @handle hoặc link video.');
  if (trimmed.startsWith('@')) {
    return {url: `https://www.youtube.com/${trimmed.replace(/\s+/g, '')}`, videoId: null};
  }
  if (/^UC[A-Za-z0-9_-]{20,}$/.test(trimmed)) {
    return {url: `https://www.youtube.com/channel/${trimmed}`, videoId: null};
  }
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let u: URL;
  try {
    u = new URL(withProto);
  } catch {
    throw new Error('Link YouTube không hợp lệ. Ví dụ: https://www.youtube.com/@Vox hoặc @rotoichoi');
  }
  const host = u.hostname.toLowerCase();
  if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) {
    throw new Error('Chỉ hỗ trợ link từ youtube.com hoặc youtu.be.');
  }
  let videoId: string | null = null;
  if (host === 'youtu.be') {
    videoId = u.pathname.replace(/^\//, '').split('/')[0] || null;
  } else if (u.pathname === '/watch') {
    videoId = u.searchParams.get('v');
  } else if (u.pathname.startsWith('/shorts/')) {
    videoId = u.pathname.split('/')[2] || null;
  }
  return {url: 'https://www.youtube.com' + u.pathname.replace(/\/+$/, ''), videoId};
}

async function fetchHtml(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'en-US,en;q=0.9,vi;q=0.8',
        Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+417',
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`YouTube trả về HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function extractBalancedJson(html: string, marker: string): Record<string, unknown> | null {
  const idx = html.indexOf(marker);
  if (idx === -1) return null;
  const start = html.indexOf('{', idx + marker.length);
  if (start === -1) return null;
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = start; i < html.length && i < start + 2_500_000; i++) {
    const ch = html[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1)) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function parseNumberText(raw: string): number | null {
  if (!raw) return null;
  if (/^(no views|chưa có lượt xem)/i.test(raw.trim())) return 0;
  const normalized = raw.replace(/\u00a0/g, ' ').trim();
  const wordMatch = normalized.match(
    /([\d.,]+)\s*(billion|million|thousand|tỷ|ty|triệu|trieu|nghìn|nghin|tr|[kmbn])\b/i,
  );
  if (wordMatch) {
    let numStr = wordMatch[1];
    // Handle European/Vietnamese decimal comma like "1,2M" vs thousands "1,200"
    if (/^\d+,\d{1,2}$/.test(numStr)) numStr = numStr.replace(',', '.');
    else numStr = numStr.replace(/,/g, '');
    const num = parseFloat(numStr);
    const unit = wordMatch[2].toLowerCase();
    if (unit === 'b' || unit === 'billion' || unit === 'tỷ' || unit === 'ty') return Math.round(num * 1_000_000_000);
    if (unit === 'm' || unit === 'million' || unit === 'triệu' || unit === 'trieu' || unit === 'tr')
      return Math.round(num * 1_000_000);
    if (unit === 'k' || unit === 'n' || unit === 'thousand' || unit === 'nghìn' || unit === 'nghin')
      return Math.round(num * 1_000);
  }
  const plain = normalized.replace(/[^\d]/g, '');
  return plain ? parseInt(plain, 10) : null;
}

function parseDurationText(raw: string): number | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(?:(\d+):)?(\d+):(\d+)$/);
  if (!m) return null;
  const h = m[1] ? parseInt(m[1], 10) : 0;
  const min = parseInt(m[2], 10);
  const sec = parseInt(m[3], 10);
  return h * 3600 + min * 60 + sec;
}

function textOf(node: unknown): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node !== 'object') return '';
  const obj = node as Record<string, unknown>;
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (typeof obj.content === 'string') return obj.content;
  if (Array.isArray(obj.runs)) {
    return obj.runs.map((r) => (r && typeof r === 'object' ? String((r as {text?: string}).text || '') : '')).join('');
  }
  return '';
}

function walkObjects(root: unknown, visitor: (obj: Record<string, unknown>) => void, depth = 0): void {
  if (!root || typeof root !== 'object' || depth > 28) return;
  if (Array.isArray(root)) {
    for (const item of root) walkObjects(item, visitor, depth + 1);
    return;
  }
  const obj = root as Record<string, unknown>;
  visitor(obj);
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') walkObjects(val, visitor, depth + 1);
  }
}

interface RawVideo {
  videoId: string;
  title: string;
  views: number | null;
  viewText: string;
  publishedText: string;
  durationSec: number | null;
  durationText: string;
  isShort: boolean;
  thumbnail: string;
}

function extractVideosFromYtData(data: Record<string, unknown>, forceShort = false): RawVideo[] {
  const seen = new Map<string, RawVideo>();
  walkObjects(data, (obj) => {
    // Standard long-form / grid video renderer
    if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
      const vr = obj.videoRenderer as Record<string, unknown>;
      const id = String(vr.videoId || '');
      if (!id || seen.has(id)) return;
      const title = textOf(vr.title);
      if (!title) return;
      const viewText = textOf(vr.viewCountText) || textOf(vr.shortViewCountText);
      const durationText = textOf(vr.lengthText);
      const dur = parseDurationText(durationText);
      const isShort = forceShort;
      seen.set(id, {
        videoId: id,
        title,
        views: parseNumberText(viewText),
        viewText: viewText || 'Chưa có số liệu',
        publishedText: textOf(vr.publishedTimeText),
        durationSec: dur,
        durationText: durationText || (isShort ? 'Shorts' : ''),
        isShort,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      });
    }
    // 2025-2026 YouTube /videos tab structure: lockupViewModel
    if (obj.lockupViewModel && typeof obj.lockupViewModel === 'object') {
      const lv = obj.lockupViewModel as Record<string, unknown>;
      const id = String(lv.contentId || '');
      if (!id || !/^[A-Za-z0-9_-]{8,15}$/.test(id) || seen.has(id)) return;
      const metaVm = (lv.metadata as Record<string, unknown> | undefined)?.lockupMetadataViewModel as
        | Record<string, unknown>
        | undefined;
      const title = textOf(metaVm?.title);
      if (!title) return;
      let viewText = '';
      let viewSource = '';
      let publishedText = '';
      const rows = (
        (metaVm?.metadata as Record<string, unknown> | undefined)?.contentMetadataViewModel as
          | {metadataRows?: Array<{metadataParts?: Array<Record<string, unknown>>}>}
          | undefined
      )?.metadataRows;
      if (Array.isArray(rows)) {
        for (const row of rows) {
          for (const part of row.metadataParts || []) {
            const txt = textOf(part.text);
            const acc = typeof part.accessibilityLabel === 'string' ? part.accessibilityLabel : '';
            const iconName = (part.leadingIcon as {name?: string} | undefined)?.name || '';
            if (
              !viewText &&
              (/views?|lượt xem/i.test(acc) || /views?|lượt xem/i.test(txt) || iconName === 'PLAY_ARROW_OUTLINED')
            ) {
              viewText = txt || acc;
              viewSource = acc || txt;
            } else if (!publishedText && /ago|trước|streamed|premiered/i.test(acc || txt)) {
              publishedText = txt || acc;
            }
          }
        }
      }
      let durationText = '';
      const overlays = (
        (lv.contentImage as Record<string, unknown> | undefined)?.thumbnailViewModel as
          | {overlays?: Array<Record<string, unknown>>}
          | undefined
      )?.overlays;
      if (Array.isArray(overlays)) {
        walkObjects(overlays, (o) => {
          if (durationText) return;
          const badge = o.thumbnailBadgeViewModel as {text?: string} | undefined;
          if (badge?.text && /^\d+:\d+(?::\d+)?$/.test(badge.text.trim())) {
            durationText = badge.text.trim();
          }
        });
      }
      const dur = parseDurationText(durationText);
      const isShort = forceShort;
      seen.set(id, {
        videoId: id,
        title: title.trim(),
        views: parseNumberText(viewSource || viewText),
        viewText: viewText ? (/views?|lượt/i.test(viewText) ? viewText : `${viewText} views`) : 'Chưa có số liệu',
        publishedText,
        durationSec: dur,
        durationText: durationText || (isShort ? 'Shorts' : ''),
        isShort,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      });
    }
    // Shorts lockup model (2024-2026 YouTube Shorts tab structure)
    if (obj.shortsLockupViewModel && typeof obj.shortsLockupViewModel === 'object') {
      const sv = obj.shortsLockupViewModel as Record<string, unknown>;
      const entityId = String(sv.entityId || '');
      let id = entityId.replace(/^shorts-shelf-item-/, '');
      const onTap = sv.onTap as Record<string, unknown> | undefined;
      const reelId = (onTap?.innertubeCommand as Record<string, unknown> | undefined)?.reelWatchEndpoint as
        | {videoId?: string}
        | undefined;
      if (reelId?.videoId) id = reelId.videoId;
      if (!id || !/^[A-Za-z0-9_-]{8,15}$/.test(id) || seen.has(id)) return;
      const overlay = sv.overlayMetadata as Record<string, unknown> | undefined;
      const accText = String(sv.accessibilityText || '');
      const title = textOf(overlay?.primaryText) || accText.split(',')[0] || '';
      const secondRowParts = (
        overlay?.secondRow as {metadataParts?: Array<{text?: unknown}>} | undefined
      )?.metadataParts;
      let viewText =
        textOf(overlay?.secondaryText) ||
        (Array.isArray(secondRowParts) ? secondRowParts.map((p) => textOf(p.text)).find((t) => /\d/.test(t)) || '' : '');
      const accViewMatch = accText.match(
        /([\d.,]+\s*(?:billion|million|thousand|tỷ|triệu|nghìn|tr|[kmbn])?\s*(?:views?|lượt xem))/i,
      );
      if (!viewText && accViewMatch) viewText = accViewMatch[1];
      const viewSource = accViewMatch ? accViewMatch[1] : viewText;
      if (!title) return;
      seen.set(id, {
        videoId: id,
        title: title.trim(),
        views: parseNumberText(viewSource || viewText),
        viewText: viewText || 'Chưa có số liệu',
        publishedText: '',
        durationSec: null,
        durationText: 'Shorts',
        isShort: true,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      });
    }
    // Older reelItemRenderer
    if (obj.reelItemRenderer && typeof obj.reelItemRenderer === 'object') {
      const rr = obj.reelItemRenderer as Record<string, unknown>;
      const id = String(rr.videoId || '');
      if (!id || seen.has(id)) return;
      const title = textOf(rr.headline);
      const viewText = textOf(rr.viewCountText);
      if (!title) return;
      seen.set(id, {
        videoId: id,
        title,
        views: parseNumberText(viewText),
        viewText: viewText || 'Chưa có số liệu',
        publishedText: '',
        durationSec: null,
        durationText: 'Shorts',
        isShort: true,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      });
    }
  });
  return Array.from(seen.values());
}

async function fetchRssFallback(channelId: string): Promise<RawVideo[]> {
  try {
    const xml = await fetchHtml(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`);
    const out: RawVideo[] = [];
    const entryRe = /<entry>([\s\S]*?)<\/entry>/g;
    let m: RegExpExecArray | null;
    while ((m = entryRe.exec(xml)) !== null) {
      const b = m[1];
      const id = b.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1] || '';
      const title = (b.match(/<title>([^<]+)<\/title>/)?.[1] || '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
      const views = parseNumberText(b.match(/views="(\d+)"/)?.[1] || '');
      const pub = b.match(/<published>([^<]+)<\/published>/)?.[1]?.slice(0, 10) || '';
      const isShort = /#shorts?/i.test(title) || b.includes('/shorts/');
      if (id && title) {
        out.push({
          videoId: id,
          title,
          views,
          viewText: views != null ? `${views.toLocaleString('en-US')} views` : '',
          publishedText: pub,
          durationSec: null,
          durationText: isShort ? 'Shorts' : '',
          isShort,
          thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchVideoTranscriptOpening(videoId: string): Promise<{opening: string; fullWords: number; wpm: number} | null> {
  try {
    const html = await fetchHtml(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`);
    const player = extractBalancedJson(html, 'var ytInitialPlayerResponse =');
    const captions = (player?.captions as Record<string, unknown> | undefined)?.playerCaptionsTracklistRenderer as
      | {captionTracks?: Array<{baseUrl?: string; languageCode?: string}>}
      | undefined;
    const tracks = captions?.captionTracks;
    if (!tracks || tracks.length === 0) return null;
    const picked = tracks.find((t) => t.languageCode?.startsWith('en') || t.languageCode?.startsWith('vi')) ?? tracks[0];
    if (!picked.baseUrl) return null;
    const xml = await fetchHtml(picked.baseUrl);
    const segs: Array<{start: number; dur: number; text: string}> = [];
    const re = /<text\s+start="([\d.]+)"(?:\s+dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml)) !== null) {
      const clean = m[3]
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (clean) segs.push({start: parseFloat(m[1]), dur: parseFloat(m[2] || '2'), text: clean});
    }
    if (segs.length === 0) return null;
    const opening = segs
      .filter((s) => s.start <= 10)
      .map((s) => s.text)
      .join(' ')
      .slice(0, 220);
    const totalText = segs.map((s) => s.text).join(' ');
    const fullWords = totalText.split(/\s+/).filter(Boolean).length;
    const totalDur = Math.max(10, segs[segs.length - 1].start + segs[segs.length - 1].dur);
    const wpm = Math.round((fullWords / totalDur) * 60);
    return {opening: opening || totalText.slice(0, 220), fullWords, wpm: Math.max(95, Math.min(240, wpm))};
  } catch {
    return null;
  }
}

function classifyHook(title: string): string {
  const s = title.toLowerCase();
  if (/in this (town|world)|ở thị trấn|thế giới mà|luật lệ|rules?/.test(s)) return 'Surreal Rule / World Paradox';
  if (/\$|\d+\s?(million|billion|triệu|tỷ|tr|k|%|x)|vs\.?|so sánh/.test(s)) return 'Scale Shock / Price Paradox';
  if (/^(why|how|what if|tại sao|làm sao|điều gì|nếu)\b|\?/.test(s)) return 'Curiosity Paradox Question';
  if (/secret|hidden|truth|never|don't|đừng|bí mật|sự thật|không bao giờ|cấm/.test(s)) return 'Myth Redaction / Forbidden Rule';
  if (/top \d+|\d+ (ways|things|facts|lý do|cách|điều)/.test(s)) return 'Numbered Escalation Countdown';
  return 'Visual Action / Story Conflict';
}

function detectLanguage(texts: string[]): 'vi' | 'en' | 'mixed' {
  const joined = texts.join(' ');
  const viChars = (joined.match(/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/gi) || []).length;
  if (viChars > 20) return /[a-z]{5,}/i.test(joined) && viChars < joined.length * 0.04 ? 'mixed' : 'vi';
  return 'en';
}

function detectNiche(textBlob: string): {niche: string; medium: string; lighting: string; robloxGenre: 'absurd_law' | 'rules_horror' | 'emotional'} {
  const s = textBlob.toLowerCase();
  if (/roblox|brookhaven|blox|obby|huss|rô tới chơi|rotoichoi|in this town/.test(s)) {
    const horror = /horror|scary|creepy|ma |kinh dị|rules?|night|đêm|quái/.test(s);
    return {
      niche: horror ? 'Roblox 3D Storytelling & Rules Horror' : 'Roblox 3D Surreal-Rule Storytelling',
      medium: '3D Roblox Character Drama + Modular Sets & Literal Props',
      lighting: 'Moody Warm/Cool Contrast (Tungsten Interior vs Night Fog / Sunset Skybox)',
      robloxGenre: horror ? 'rules_horror' : 'absurd_law',
    };
  }
  if (/crime|heist|mystery|scam|ponzi|murder|crash|investigation|vụ án|bí ẩn|lừa đảo|phá án/.test(s)) {
    return {
      niche: 'Investigations, Mystery & True Crime Documentary',
      medium: '3D Isometric Crime Scene / Noir Dossier & Evidence Board',
      lighting: 'noir-maquette (High-contrast spotlight + volumetric dust)',
      robloxGenre: 'rules_horror',
    };
  }
  if (/money|wealth|billion|economy|stock|finance|business|inflation|tiền|tài chính|kinh tế|tỷ phú|đầu tư/.test(s)) {
    return {
      niche: 'Finance, Business & Wealth Scale Explainers',
      medium: '3D Physical Scale Comparison + Editorial Finance Motion Graphics',
      lighting: 'gallery-daylight / sunlit-concrete with bold accent highlights',
      robloxGenre: 'absurd_law',
    };
  }
  if (/history|war|empire|map|border|geopolitics|battle|lịch sử|chiến tranh|địa lý|bản đồ/.test(s)) {
    return {
      niche: 'Geopolitics, History & Animated Map Storytelling',
      medium: '3D Topographic Relief Map / Animated Territory Timelapse',
      lighting: 'editorial daylight & dark spotlight map contrast',
      robloxGenre: 'absurd_law',
    };
  }
  if (/ai |llm|code|programming|cpu|chip|physics|space|black hole|science|khoa học|vũ trụ|công nghệ|lập trình/.test(s)) {
    return {
      niche: 'Science, AI & Deep-Tech 3D Explainers',
      medium: '3D Engineering Cutaway / Neural Matrix & Physical Simulations',
      lighting: 'stratosphere-noon / studio cutaway ACESFilmic',
      robloxGenre: 'absurd_law',
    };
  }
  if (/stickman|animation|storytime|cartoon|anime|hoạt hình|kể chuyện|truyện/.test(s)) {
    return {
      niche: 'Animated Storytelling & Character Comedy',
      medium: 'Stylized 2D/3D Character Animation & Visual Metaphor',
      lighting: 'Vibrant Daylight + Dramatic Climax Lighting Shifts',
      robloxGenre: 'emotional',
    };
  }
  return {
    niche: 'General Viral Explainer & Visual Storytelling',
    medium: 'Hybrid 3D Motion Graphics + Kinetic Typography',
    lighting: 'gallery-daylight alternating with dramatic focus scenes',
    robloxGenre: 'absurd_law',
  };
}

function matchExplainerStyles(
  styles: ExplainerStyleMeta[],
  handle: string | null,
  channelName: string,
  textBlob: string,
  isShortsDominant: boolean,
): MatchedExplainerStyle[] {
  const normHandle = handle ? handle.toLowerCase() : '';
  const normName = channelName.toLowerCase().replace(/\s+/g, '');
  const tokens = new Set(
    textBlob
      .toLowerCase()
      .replace(/[^a-z0-9à-ỹ\s]/gi, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3),
  );

  const scored = styles.map((st) => {
    let score = 20;
    const reasons: string[] = [];

    if (normHandle && st.benchmarkHandles.some((h) => h === normHandle || h.replace('@', '') === normName)) {
      score += 75;
      reasons.push(`Khớp trực tiếp kênh chuẩn ${st.benchmarkHandles.join(', ')} trong catalog 132 style`);
    }

    const hay = `${st.id} ${st.titleEn} ${st.taglineEn} ${st.stationTitleEn} ${st.bestForEn.join(' ')} ${st.tech.join(' ')}`.toLowerCase();
    let keywordHits = 0;
    for (const tk of tokens) {
      if (tk.length >= 4 && hay.includes(tk)) keywordHits++;
    }
    score += Math.min(44, keywordHits * 4);
    if (keywordHits >= 3) reasons.push(`Tương đồng mạnh về chủ đề & kỹ thuật dựng (${keywordHits} từ khóa khớp)`);

    if (isShortsDominant && (st.station.includes('02') || st.supports.includes('9:16'))) {
      score += st.station.includes('02') ? 16 : 6;
      if (st.station.includes('02')) reasons.push('Tối ưu riêng cho nhịp cắt nhanh dọc 9:16 (Shorts)');
    }
    if (/roblox|story|truyện|bùn|vàng|đóng băng|rừng|town|school|lớp học/i.test(textBlob)) {
      if (['fern-3d-crime-room', 'macmave-3d-mystery', 'ai-risk-creature-fable', 'oversimplified-history-stage', 'viral-retention-hook', 'wealth-scale-skyscraper'].includes(st.id)) {
        score += 24;
        reasons.push('Phù hợp kể chuyện 3D / ẩn dụ vật lý & cú lật kịch tính');
      }
    }
    if (/crime|mystery|horror|bí ẩn|kinh dị|scam/i.test(textBlob) && st.station.includes('04')) {
      score += 22;
      reasons.push('Thuộc nhóm điều tra / bí ẩn 3D ánh sáng tương phản cao');
    }
    if (/money|finance|wealth|business|tiền|vàng|kinh tế/i.test(textBlob) && st.station.includes('05')) {
      score += 20;
      reasons.push('Thuộc nhóm biểu đồ tài chính / so sánh quy mô vật lý');
    }
    if (/ai|tech|code|science|physics|space|khoa học|công nghệ/i.test(textBlob) && (st.station.includes('03') || st.station.includes('06'))) {
      score += 20;
      reasons.push('Thuộc nhóm mô phỏng 3D khoa học / công nghệ');
    }

    if (reasons.length === 0) reasons.push(`Phù hợp nhóm "${st.stationTitleEn}" (${st.bgm})`);
    return {
      id: st.id,
      titleEn: st.titleEn,
      stationTitleEn: st.stationTitleEn,
      matchScore: Math.min(99, Math.round(score)),
      matchReasons: reasons.slice(0, 3),
      palette: st.palette,
      bgm: st.bgm,
      bestForEn: st.bestForEn,
      tech: st.tech.slice(0, 4),
      benchmarkHandles: st.benchmarkHandles,
      styleNotes: st.styleNotes,
    };
  });

  scored.sort((a, b) => b.matchScore - a.matchScore);
  return scored.slice(0, 4);
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'your', 'have', 'what', 'when', 'where', 'into', 'about',
  'shorts', 'short', 'video', 'youtube', 'roblox', 'full', 'part', 'ep', 'tập', 'của', 'và', 'các', 'những',
  'một', 'trong', 'cho', 'khi', 'với', 'này', 'được', 'không', 'nhưng', 'như', 'người', 'bạn', 'tôi', 'mình',
]);

type GetToken = () => Promise<string | null>;

async function enrichPublicVideos(videos: RawVideo[], channelId: string | null, getToken?: GetToken) {
  if (!channelId || !getToken) return 0;
  const token = await getToken().catch(() => null);
  if (!token) return 0;
  const items = await videosById(token, videos.map(v => v.videoId)).catch(() => []);
  const byId = new Map(items.filter(v => v.snippet.channelId === channelId && v.status?.privacyStatus === 'public')
    .map(v => [v.id, v]));
  let exact = 0;
  for (const video of videos) {
    const item = byId.get(video.videoId);
    if (!item) continue;
    const count = item.statistics?.viewCount;
    if (count && /^\d+$/.test(count)) {
      video.views = Number(count);
      video.viewText = video.views.toLocaleString('vi-VN') + ' lượt xem';
      exact++;
    }
    const duration = videoDuration(item.contentDetails?.duration);
    if (duration) {
      video.durationText = duration;
      video.durationSec = parseDurationText(duration);
    }
    video.publishedText = item.snippet.publishedAt.slice(0, 10);
  }
  return exact;
}

export async function analyzeYoutubeChannel(inputUrl: string, repoRoot: string, getToken?: GetToken): Promise<ChannelAnalysisReport> {
  const {url: normalized, videoId} = normalizeInputUrl(inputUrl);
  const dataSources: string[] = [];

  let channelUrl = normalized;
  let focalVideoId: string | null = videoId;

  // If user pasted a single video / shorts URL, resolve its channel URL first!
  if (videoId) {
    const watchHtml = await fetchHtml(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`);
    const player = extractBalancedJson(watchHtml, 'var ytInitialPlayerResponse =');
    const vd = player?.videoDetails as {channelId?: string; author?: string} | undefined;
    if (vd?.channelId) {
      channelUrl = `https://www.youtube.com/channel/${vd.channelId}`;
      dataSources.push('YouTube Watch Page (Resolved Channel)');
    } else throw new Error('Không xác định được kênh từ video. Hãy dùng link kênh hoặc @handle.');
  }

  // Strip trailing tab suffix to build clean base URL
  const baseUrl = channelUrl.replace(/\/(videos|shorts|streams|playlists|about|featured)\/?$/i, '');

  // Fetch main /videos and /shorts tabs in parallel for rich coverage
  const [mainHtml, shortsHtml] = await Promise.all([
    fetchHtml(`${baseUrl}/videos`).catch(() => fetchHtml(baseUrl)),
    fetchHtml(`${baseUrl}/shorts`).catch(() => ''),
  ]);
  dataSources.push('YouTube Channel HTML (ytInitialData)');

  const mainData = extractBalancedJson(mainHtml, 'var ytInitialData =') || {};
  const shortsData = shortsHtml ? extractBalancedJson(shortsHtml, 'var ytInitialData =') || {} : {};

  const meta = (mainData.metadata as Record<string, unknown> | undefined)?.channelMetadataRenderer as
    | Record<string, unknown>
    | undefined;
  const header = mainData.header as Record<string, unknown> | undefined;
  const pageHeader = (header?.pageHeaderRenderer as Record<string, unknown> | undefined)?.content as
    | Record<string, unknown>
    | undefined;
  const pageHeaderVm = pageHeader?.pageHeaderViewModel as Record<string, unknown> | undefined;
  const c4 = header?.c4TabbedHeaderRenderer as Record<string, unknown> | undefined;

  const channelId =
    String(meta?.externalId || c4?.channelId || '').trim() ||
    mainHtml.match(/"channelId":"(UC[A-Za-z0-9_-]+)"/)?.[1] ||
    null;

  const name =
    String(meta?.title || '').trim() ||
    textOf(pageHeaderVm?.title) ||
    String(c4?.title || '').trim() ||
    normalized.split('/').pop() ||
    'Unknown Channel';

  const vanityUrl = String(meta?.vanityChannelUrl || '');
  const handle =
    vanityUrl.match(/@[A-Za-z0-9_.-]+/)?.[0] ||
    baseUrl.match(/@[A-Za-z0-9_.-]+/)?.[0] ||
    mainHtml.match(/"canonicalBaseUrl":"\/(@[A-Za-z0-9_.-]+)"/)?.[1] ||
    null;

  const avatarThumbs = ((meta?.avatar as {thumbnails?: Array<{url?: string}>} | undefined)?.thumbnails || []);
  let avatarUrl = avatarThumbs.at(-1)?.url || null;
  if (!avatarUrl && pageHeaderVm) {
    const phSources = (
      (
        (
          (pageHeaderVm.image as Record<string, unknown> | undefined)?.decoratedAvatarViewModel as
            | Record<string, unknown>
            | undefined
        )?.avatar as Record<string, unknown> | undefined
      )?.avatarViewModel as Record<string, unknown> | undefined
    )?.image as {sources?: Array<{url?: string}>} | undefined;
    avatarUrl = phSources?.sources?.at(-1)?.url || null;
  }
  const bannerThumbs = (((c4?.banner as {thumbnails?: Array<{url?: string}>} | undefined)?.thumbnails) || []);
  const bannerUrl = bannerThumbs.at(-1)?.url || null;

  const description = String(meta?.description || '').trim();
  const rawKeywords = String(meta?.keywords || '');
  const keywords = rawKeywords
    .split(/"\s+"|\s+/)
    .map((k) => k.replace(/^"+|"+$/g, '').trim())
    .filter((k) => k.length >= 2)
    .slice(0, 14);

  // Extract subscriber & video count text from pageHeaderViewModel metadata rows or c4TabbedHeaderRenderer
  let subscriberText = textOf(c4?.subscriberCountText);
  let videoCountText = textOf(c4?.videosCountText);
  if ((!subscriberText || !videoCountText) && pageHeaderVm) {
    walkObjects(pageHeaderVm, (o) => {
      const candidates = [
        typeof o.accessibilityLabel === 'string' ? o.accessibilityLabel : '',
        typeof o.content === 'string' ? o.content : '',
      ].filter(Boolean);
      for (const txt of candidates) {
        if (!subscriberText) {
          const sm = txt.match(
            /([\d.,]+\s*(?:billion|million|thousand|tỷ|triệu|nghìn|tr|[kmbn])?\s*(?:subscribers?|người đăng ký))/i,
          );
          if (sm) subscriberText = sm[1].trim();
        }
        if (!videoCountText) {
          const vm = txt.match(/([\d.,]+\s*(?:million|thousand|nghìn|[kmbn])?\s*videos?)/i);
          if (vm) videoCountText = vm[1].trim();
        }
      }
    });
  }

  // Merge videos from /videos tab, /shorts tab, and Atom RSS fallback
  const merged = new Map<string, RawVideo>();
  for (const v of extractVideosFromYtData(mainData, false)) merged.set(v.videoId, v);
  for (const v of extractVideosFromYtData(shortsData, true)) {
    const existing = merged.get(v.videoId);
    if (existing) existing.isShort = true;
    else merged.set(v.videoId, v);
  }
  if (merged.size < 6 && channelId) {
    const rss = await fetchRssFallback(channelId);
    if (rss.length > 0) dataSources.push('YouTube Public RSS Feed');
    for (const v of rss) {
      if (!merged.has(v.videoId)) merged.set(v.videoId, v);
    }
  }

  const rawVideos = Array.from(merged.values()).slice(0, 30);
  if (rawVideos.length === 0) {
    throw new Error('Không trích xuất được danh sách video công khai từ kênh này (kênh có thể trống hoặc bị giới hạn vùng).');
  }

  const apiVideoCount = await enrichPublicVideos(rawVideos, channelId, getToken);
  if (apiVideoCount) dataSources.push('YouTube Data API v3 (' + apiVideoCount + '/' + rawVideos.length + ' video)');
  const viewNums = rawVideos.map((v) => v.views).filter(v => v !== null).sort((a, b) => a - b);
  const middle = Math.floor(viewNums.length / 2);
  const medianViews = viewNums.length ? (viewNums[middle] + viewNums[Math.floor((viewNums.length - 1) / 2)]) / 2 : null;
  const avgViews = viewNums.length > 0 ? Math.round(viewNums.reduce((a, b) => a + b, 0) / viewNums.length) : null;
  const maxViews = viewNums.at(-1) ?? null;

  const shortsCount = rawVideos.filter((v) => v.isShort).length;
  const longFormCount = rawVideos.length - shortsCount;
  const shortsRatioPct = Math.round((shortsCount / rawVideos.length) * 100);
  const durs = rawVideos.map((v) => v.durationSec).filter((d): d is number => d !== null && d > 0);
  const avgDurationSec = durs.length > 0 ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : null;
  const dominantFormat =
    shortsRatioPct >= 70 ? 'Shorts (9:16)' : shortsRatioPct <= 25 ? 'Long-form (16:9)' : 'Hybrid (9:16 + 16:9)';
  const dominantAspect: '9:16' | '16:9' = shortsRatioPct >= 55 ? '9:16' : '16:9';

  const videos: AnalyzedVideoItem[] = rawVideos.map((v) => ({
    videoId: v.videoId,
    title: v.title,
    url: v.isShort ? `https://www.youtube.com/shorts/${v.videoId}` : `https://www.youtube.com/watch?v=${v.videoId}`,
    thumbnail: v.thumbnail,
    views: v.views,
    viewText: v.viewText,
    publishedText: v.publishedText,
    durationSec: v.durationSec,
    durationText: v.durationText,
    isShort: v.isShort,
    outlierScore: medianViews && v.views !== null ? Number((v.views / medianViews).toFixed(2)) : null,
    hookType: classifyHook(v.title),
  }));

  const topOutliers = videos.filter((v): v is AnalyzedVideoItem & {views: number} => v.views !== null).sort((a, b) => b.views - a.views).slice(0, 5);

  // Attempt live public transcript extraction on top 3 videos (or focal video) for REAL spoken hook & WPM metrics!
  const transcriptTargets = Array.from(
    new Set([focalVideoId, ...topOutliers.slice(0, 3).map((v) => v.videoId)].filter((x): x is string => Boolean(x))),
  ).slice(0, 3);

  const openingHookSamples: ChannelAnalysisReport['scriptDna']['openingHookSamples'] = [];
  const wpms: number[] = [];
  await Promise.all(
    transcriptTargets.map(async (vid) => {
      const tr = await fetchVideoTranscriptOpening(vid);
      if (!tr) return;
      wpms.push(tr.wpm);
      const vObj = videos.find((x) => x.videoId === vid);
      if (vObj) vObj.transcriptSnippet = tr.opening;
      openingHookSamples.push({
        videoTitle: vObj?.title || vid,
        openingLines: tr.opening,
        source: 'transcript',
      });
    }),
  );
  if (openingHookSamples.length > 0) {
    dataSources.push(`YouTube TimedText Transcripts (${openingHookSamples.length} videos)`);
  } else {
    for (const v of topOutliers.slice(0, 3)) {
      openingHookSamples.push({
        videoTitle: v.title,
        openingLines: `Mở đầu trực tiếp bằng xung đột/nghịch lý từ tiêu đề: "${v.title}" (không có phụ đề công khai để trích nguyên văn).`,
        source: 'title_inferred',
      });
    }
  }

  const allTitles = videos.map((v) => v.title);
  const textBlob = `${name} ${handle || ''} ${description} ${keywords.join(' ')} ${allTitles.join(' ')}`;
  const detectedLanguage = detectLanguage(allTitles);
  const nicheInfo = detectNiche(textBlob);

  // Match against ALL 132 doorlessai/explainer-video styles!
  const allStyles = loadExplainerStyles(repoRoot);
  const matchedStyles = matchExplainerStyles(allStyles, handle, name, textBlob, dominantAspect === '9:16');
  const primaryStyle = matchedStyles[0];

  // Script & Title CTR Pattern Analysis
  const avgTitleWords = Number(
    (allTitles.reduce((acc, t) => acc + t.split(/\s+/).filter(Boolean).length, 0) / allTitles.length).toFixed(1),
  );
  const questionTitlePct = Math.round((allTitles.filter((t) => /\?|^(why|how|what|tại sao|làm sao)/i.test(t)).length / allTitles.length) * 100);
  const numberTitlePct = Math.round((allTitles.filter((t) => /\d+/.test(t)).length / allTitles.length) * 100);
  const capsEmphasisPct = Math.round((allTitles.filter((t) => /\b[A-ZÀ-Ỹ]{3,}\b/.test(t)).length / allTitles.length) * 100);

  const hookCounts = new Map<string, number>();
  for (const v of videos) hookCounts.set(v.hookType, (hookCounts.get(v.hookType) || 0) + 1);
  const hookFormulaDesc: Record<string, string> = {
    'Surreal Rule / World Paradox': 'Đặt ngay một luật kỳ lạ của thế giới trong 0–3s rồi cho nhân vật đối mặt hậu quả tức thì.',
    'Scale Shock / Price Paradox': 'Đặt con số gây sốc / đối lập quy mô lớn–nhỏ ngay giây đầu để tạo tò mò thị giác.',
    'Curiosity Paradox Question': 'Mở bằng câu hỏi nghịch lý trực diện khiến người xem buộc phải ở lại tìm lời giải.',
    'Myth Redaction / Forbidden Rule': 'Phủ định niềm tin quen thuộc hoặc nêu điều bị cấm ngay đầu video.',
    'Numbered Escalation Countdown': 'Tạo lộ trình đếm ngược / xếp hạng tăng dần khiến khán giả chờ mục cuối cùng.',
    'Visual Action / Story Conflict': 'Vào thẳng hành động cao trào hoặc mâu thuẫn nhân vật mà không chào hỏi dài dòng.',
  };
  const dominantHookFormulas = Array.from(hookCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([hName, count]) => ({
      name: hName,
      count,
      pct: Math.round((count / videos.length) * 100),
      formula: hookFormulaDesc[hName] || 'Hook trực diện 0–3.5s.',
    }));

  // Word frequency & Content Pillars
  const wordStats = new Map<string, {count: number; measured: number; totalViews: number}>();
  for (const v of videos) {
    const uniq = new Set(
      v.title
        .toLowerCase()
        .replace(/[^a-z0-9à-ỹ\s]/gi, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w)),
    );
    for (const w of uniq) {
      const cur = wordStats.get(w) || {count: 0, measured: 0, totalViews: 0};
      cur.count++;
      if (v.views !== null) {
        cur.measured++;
        cur.totalViews += v.views;
      }
      wordStats.set(w, cur);
    }
  }
  const powerWords = Array.from(wordStats.entries())
    .filter(([, s]) => s.count >= 2)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 12)
    .map(([word, s]) => ({word, count: s.count}));

  const pillars = Array.from(wordStats.entries())
    .filter(([, s]) => s.count >= 2)
    .filter(([, s]) => s.measured > 0)
    .sort((a, b) => b[1].totalViews / b[1].measured - a[1].totalViews / a[1].measured)
    .slice(0, 6)
    .map(([topic, s]) => ({
      topic: topic.charAt(0).toUpperCase() + topic.slice(1),
      videoCount: s.count,
      avgViews: Math.round(s.totalViews / s.measured),
    }));

  // Recurring series detection (prefixes before ":" or "|" or "-")
  const prefixCounts = new Map<string, number>();
  for (const t of allTitles) {
    const p = t.split(/[:|–—-]/)[0]?.trim();
    if (p && p.length >= 4 && p.length <= 36 && p !== t) {
      prefixCounts.set(p, (prefixCounts.get(p) || 0) + 1);
    }
  }
  const recurringSeries = Array.from(prefixCounts.entries())
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([s, c]) => `${s} (${c} tập)`);

  const estimatedWpm = wpms.length > 0 ? Math.round(wpms.reduce((a, b) => a + b, 0) / wpms.length) : dominantAspect === '9:16' ? 168 : 145;
  const topOutlierTitle = topOutliers[0]?.title || name;
  const secondPillar = pillars[0]?.topic || 'Mystery';

  const bgmBed = primaryStyle?.bgm || (dominantAspect === '9:16' ? 'kinetic_drums' : 'editorial_pulse');
  const recommendedFoley =
    dominantAspect === '9:16'
      ? [
          {cue: 'whoosh / pop', when: 'Chuyển góc máy & xuất hiện đạo cụ chính (mỗi 1.8–2.5s)', gain: '0.65 – 0.78'},
          {cue: 'sub_drop / stamp', when: 'Cú lật (Twist) hoặc khoảnh khắc sốc của nhân vật', gain: '0.78 – 0.88'},
          {cue: 'riser', when: 'Nén căng thẳng 1.5s trước cao trào', gain: '0.65 – 0.75'},
          {cue: 'chime / marker', when: 'Lộ manh mối hoặc con số bất ngờ trên màn hình', gain: '0.60 – 0.75'},
        ]
      : [
          {cue: 'paper_flip / marker', when: 'Lên khung biểu đồ, bản đồ hoặc gạch chân dữ liệu', gain: '0.65 – 0.80'},
          {cue: 'radar_ping / data_tick', when: 'Đếm số liệu tăng dần & chốt mốc thời gian', gain: '0.55 – 0.70'},
          {cue: 'sub_drop / stamp', when: 'Kết luận từng chương / bước ngoặt lập luận', gain: '0.75 – 0.85'},
          {cue: 'riser', when: 'Chuyển từ bối cảnh sang phần giải mã cốt lõi', gain: '0.65 – 0.75'},
        ];

  const explainerPrompt = `Using explainer-video, create a ${dominantAspect === '9:16' ? '45-second 9:16' : '60-second 16:9'} film in the ${primaryStyle?.id || 'viral-retention-hook'} style inspired by ${name} (${handle || channelUrl}) covering "${secondPillar}" with a 0-3s ${dominantHookFormulas[0]?.name || 'paradox'} hook, progressive visual builds, ${bgmBed} BGM ducked -9 dB, Foley cues, readcheck QA, and -14 LUFS 1080p MP4 output.`;

  const report: ChannelAnalysisReport = {
    id: `ca-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    createdAt: new Date().toISOString(),
    inputUrl: normalized,
    channel: {
      channelId,
      name,
      handle,
      url: baseUrl,
      avatarUrl,
      bannerUrl,
      description: description.slice(0, 500),
      subscriberText: subscriberText || 'Chưa công khai',
      videoCountText: videoCountText || `${videos.length}+ video`,
      keywords,
    },
    metrics: {
      sampleCount: videos.length,
      shortsCount,
      longFormCount,
      shortsRatioPct,
      avgViews,
      medianViews,
      maxViews,
      avgDurationSec,
      viewSampleCount: viewNums.length,
      durationSampleCount: durs.length,
      apiVideoCount,
      dominantFormat,
      dominantAspect,
      detectedLanguage,
      detectedNiche: nicheInfo.niche,
      transcriptSampledCount: wpms.length,
    },
    videos,
    topOutliers,
    styleDna: {
      visualMedium: nicheInfo.medium,
      recommendedCutCadence:
        dominantAspect === '9:16'
          ? '1.5 – 2.5 giây / nhịp đổi góc máy hoặc thông tin thị giác mới (không khung tĩnh)'
          : '3.5 – 5.0 giây / nhịp chuyển cảnh kết hợp progressive visual build theo lời kể',
      cameraGrammar:
        dominantAspect === '9:16'
          ? [
              'Mở đầu medium_34 / desk_two_shot rõ hành động & đạo cụ trong 1.5s',
              'Cắt xen kẽ góc cao (bird_eye_lane) và cận đạo cụ (prop_hero) khi xuất hiện thông tin mới',
              'Giữ khung phản ứng người nghe 0.4s rồi mới cắt sang cú lật (crane_reveal)',
            ]
          : [
              'Mở rộng toàn cảnh thiết lập không gian vật lý (Physical World Over Dashboards)',
              'Push-in / Crane reveal có động cơ theo mạch lập luận, không lắc vô nghĩa',
              'Giữ nhịp dừng 0.8–1.2s tại điểm nhấn dữ liệu trước khi chuyển chương',
            ],
      lightingMood: nicheInfo.lighting,
      typographyStyle:
        dominantAspect === '9:16'
          ? 'Phụ đề ngắn 2–4 từ, chữ trắng viền đen dày ở 68% chiều cao, nhấn vàng từ khóa trọng tâm, tuyệt đối không dùng hộp card nổi.'
          : '1 tiêu đề điêu khắc tối giản + 1 dòng phụ trợ mỗi beat (Type Budget chuẩn Director Playbook), tránh nhãn nhỏ gây rối mắt.',
      palette: primaryStyle?.palette || ['#0f172a', '#f8fafc', '#f59e0b', '#38bdf8'],
      matchedExplainerStyles: matchedStyles,
      directorPlaybookAudit: [
        {
          criterion: 'Physical Consequence Over Dashboards',
          score: primaryStyle && /3d|physical|map|crime|scale|diorama/i.test(`${primaryStyle.id} ${primaryStyle.tech.join(' ')}`) ? 94 : 84,
          assessment: 'Biến khái niệm/luật thành đạo cụ vật lý nhìn thấy ngay thay vì giải thích bằng chữ hoặc thẻ UI.',
        },
        {
          criterion: 'Two-Second No-Text Test',
          score: dominantAspect === '9:16' ? 91 : 87,
          assessment: 'Tắt tiếng 2 giây đầu vẫn đọc được mâu thuẫn chính qua biểu cảm, tỷ lệ vật thể và ánh sáng.',
        },
        {
          criterion: 'Light Behaves Like an Author',
          score: 89,
          assessment: `Gợi ý ánh sáng: ${nicheInfo.lighting} với ACESFilmic tone mapping và bóng đổ mềm.`,
        },
        {
          criterion: 'Typographic Restraint (Type Budget)',
          score: 92,
          assessment: `Tiêu đề trung bình ${avgTitleWords} từ; chỉ giữ 1 cụm trọng tâm mỗi nhịp và bắt buộc qua cổng kiểm tra chồng chữ readcheck.`,
        },
      ],
    },
    scriptDna: {
      pov: dominantAspect === '9:16' ? 'Ngôi thứ nhất (80% lời kể tốc độ cao + 20% thoại ngắn đối đáp)' : 'Người dẫn chuyện phân tích sâu kết hợp trích dẫn đối lập',
      avgTitleWords,
      questionTitlePct,
      numberTitlePct,
      capsEmphasisPct,
      estimatedWpm,
      dominantHookFormulas,
      powerWords,
      recurringSeries,
      openingHookSamples,
      fiveActBlueprint: [
        {
          act: 'Hồi 1 · Hook',
          window: '0.0s – 3.5s',
          goal: 'Chặn ngón tay lướt bằng nghịch lý / hành động cụ thể ngay giây đầu.',
          channelTechnique: `Dùng công thức "${dominantHookFormulas[0]?.name || 'Visual Paradox'}" lấy cảm hứng từ video top "${topOutlierTitle.slice(0, 48)}".`,
        },
        {
          act: 'Hồi 2 · Thiết lập luật / Bối cảnh',
          window: '3.5s – 18s',
          goal: 'Minh họa luật chơi hoặc quy mô thực tế qua 1 vật thể/cảnh cụ thể.',
          channelTechnique: 'Chuyển sang bối cảnh thứ 2 để mở rộng thế giới, tuyệt đối không lặp lời mô tả thứ đã hiện trên hình.',
        },
        {
          act: 'Hồi 3 · Leo thang rủi ro',
          window: '18s – 36s',
          goal: 'Thử nghiệm thất bại lần 1, gieo manh mối thị giác cho cú lật cuối.',
          channelTechnique: 'Tăng mật độ cắt cảnh (1.8–2.5s), đẩy xung đột giữa nhân vật chính và phe đối lập.',
        },
        {
          act: 'Hồi 4 · Cao trào (Climax)',
          window: '36s – 50s',
          goal: 'Hạ nhạc 0.4s rồi tung cú nổ âm thanh + biến đổi hình ảnh mạnh nhất.',
          channelTechnique: 'Kết hợp sub_drop/boom, cận phản ứng (shocked/scared) và đạo cụ tâm điểm.',
        },
        {
          act: 'Hồi 5 · Cú lật & Chốt hạ',
          window: '50s – hết',
          goal: 'Lật ngược giả định ở Hồi 1 bằng chính manh mối đã gieo rồi chốt 1 câu đọng lại.',
          channelTechnique: 'Khép vòng về bối cảnh mở đầu để tạo cảm giác thỏa mãn và kích thích xem lại (loop retention).',
        },
      ],
    },
    audioDna: {
      recommendedBgmBed: bgmBed,
      lufsTarget: '-14 LUFS (chuẩn YouTube broadcast)',
      duckingDb: '-9 dB khi có giọng đọc, dâng nhẹ ở Climax/Finale',
      pacingStyle: `Tốc độ thoại mục tiêu ~${estimatedWpm} từ/phút, chừa khoảng nghỉ chủ động 0.3–0.5s trước cú lật để SFX kể chuyện.`,
      recommendedFoley,
    },
    contentStrategy: {
      pillars,
      strengths: [
        `Định dạng chủ lực rõ ràng: ${dominantFormat} (${shortsRatioPct}% Shorts) giúp thuật toán phân phối đúng tệp khán giả.`,
        maxViews === null ? 'Chưa có lượt xem để xếp hạng video.' : 'Video dẫn đầu mẫu có ' + maxViews.toLocaleString('vi-VN') + ' lượt xem.',
        primaryStyle
          ? `Khớp ${primaryStyle.matchScore}% với phong cách "${primaryStyle.titleEn}" (${primaryStyle.id}) — có thể tái dựng 100% bằng code ở mức $0 chi phí AI video.`
          : 'Phong cách có cấu trúc lặp lại rõ ràng, dễ nhân bản hàng loạt.',
      ],
      gapsAndOpportunities: [
        questionTitlePct < 25
          ? 'Tỷ lệ tiêu đề dạng câu hỏi nghịch lý còn thấp — thử A/B test mở bằng "Why / What if" để kéo CTR cao hơn.'
          : 'Đã khai thác tốt câu hỏi tò mò — có thể tăng tỷ lệ con số cụ thể trong tiêu đề để tạo Scale Shock.',
        shortsRatioPct > 85
          ? 'Kênh nghiêng mạnh về Shorts — có thể ghép 3 tập chung vũ trụ thành video tổng hợp 16:9 để tăng giờ xem.'
          : shortsRatioPct < 20
            ? 'Ít nội dung Shorts 9:16 — cắt các đoạn cao trào 45–60s dạng 9:16 sẽ kéo thêm lượng lớn subscriber mới.'
            : 'Cân bằng tốt giữa Shorts & Long-form — giữ cấu trúc 5 hồi xuyên suốt cả 2 tỷ lệ.',
        'Đưa thêm chi tiết đạo cụ 3D thực tế xuất hiện ngay ở giây thứ 2 để tăng tỷ lệ giữ chân khi khán giả tắt tiếng.',
      ],
      actionableIdeas: [
        {
          title: `In This Town, ${secondPillar} Costs Everything`,
          hook0to3s: `Mở thẳng bằng một vật thể liên quan "${secondPillar}" thay đổi ngay trước mắt Huss ở giây thứ 1.`,
          twist: 'Quy luật tưởng bất lợi hóa ra lại là chìa khóa giúp nhân vật chính lật ngược toàn bộ thị trấn.',
          aspect: dominantAspect,
          recommendedStyleId: primaryStyle?.id || 'viral-retention-hook',
          robloxGenre: nicheInfo.robloxGenre,
          draftScript: `In this town, every single person obeys the secret rule of ${secondPillar}—except Huss.\nWait, why is nobody allowed to break it even for ten seconds?\nEveryone mocked Huss for ignoring the rule until the day the town's entire system suddenly collapsed.\nWhen everyone panicked and begged for help, Huss smiled and revealed the hidden loophole taped right under their noses.\nTurns out the rule only trapped the people who were too afraid to question it.`,
        },
        {
          title: `Why Nobody Can Survive 60 Seconds Without ${secondPillar}`,
          hook0to3s: 'Đếm ngược trực tiếp từ 10 giây kết hợp cận cảnh phản ứng hoảng loạn của 2 vai phụ.',
          twist: 'Người duy nhất không làm theo lại là người sống sót cuối cùng vì đồng hồ chỉ chạy khi bạn chạm vào.',
          aspect: dominantAspect,
          recommendedStyleId: matchedStyles[1]?.id || primaryStyle?.id || 'fern-3d-crime-room',
          robloxGenre: 'rules_horror',
          draftScript: `In this town, a sixty-second countdown starts the moment you hear the bell.\nMy friend whispered that anyone who stops moving before zero disappears into the mist.\nBy sunset, the whole street was running in circles while I stood completely still.\nWhen the timer finally hit zero, the fog cleared and everyone froze in shock.\nThe timer never chased people who stood still—it only hunted the ones who ran.`,
        },
        {
          title: `1 vs 1,000: The Hidden Truth Behind ${name}'s Viral Formula`,
          hook0to3s: 'So sánh tỷ lệ vật lý 1 đối tượng nhỏ bên trái đối lập cột 1,000x cao vút bên phải.',
          twist: 'Chênh lệch không đến từ may mắn mà đến từ 1 chi tiết lặp lại ở 3 giây đầu mỗi tập.',
          aspect: dominantAspect,
          recommendedStyleId: matchedStyles[2]?.id || primaryStyle?.id || 'wealth-scale-skyscraper',
          robloxGenre: 'absurd_law',
          draftScript: `In this town, everyone starts with level one while the elites flash level one thousand.\nEvery morning they zoomed past me laughing that I would stay at the bottom forever.\nI never argued back because every insult they threw quietly added plus one to my hidden meter.\nWhen the grand tournament started, their counters shattered and poured straight into mine.\nYou spent years laughing at level one—now try catching level one thousand.`,
        },
      ],
      explainerPrompt,
    },
    dataSources,
  };

  return report;
}

export function createChannelAnalyzerRouter(adminDir: string, repoRoot: string, getToken?: GetToken) {
  const router = express.Router();
  const storePath = path.join(adminDir, 'data', 'channel-analyses.json');

  function readHistory(): ChannelAnalysisReport[] {
    if (!fs.existsSync(storePath)) return [];
    try {
      const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8'));
      return Array.isArray(parsed?.items) ? parsed.items : [];
    } catch {
      return [];
    }
  }

  function writeHistory(items: ChannelAnalysisReport[]) {
    fs.mkdirSync(path.dirname(storePath), {recursive: true});
    fs.writeFileSync(storePath, JSON.stringify({items: items.slice(0, 40)}, null, 2), 'utf8');
  }

  router.get('/history', (_req, res) => {
    res.json({items: readHistory(), styleCount: loadExplainerStyles(repoRoot).length});
  });

  router.get('/styles', (_req, res) => {
    res.json({styles: loadExplainerStyles(repoRoot)});
  });

  router.post('/analyze', async (req, res) => {
    const rawInputs: string[] = Array.isArray(req.body?.urls)
      ? req.body.urls.map(String)
      : String(req.body?.url || '')
          .split(/\r?\n|,/)
          .map((s) => s.trim())
          .filter(Boolean);

    if (rawInputs.length === 0) {
      res.status(400).json({error: 'Vui lòng nhập ít nhất 1 link kênh YouTube, @handle hoặc link video.'});
      return;
    }

    const targets = rawInputs.slice(0, 5);
    const reports: ChannelAnalysisReport[] = [];
    const errors: Array<{input: string; error: string}> = [];

    for (const input of targets) {
      try {
        const rep = await analyzeYoutubeChannel(input, repoRoot, getToken);
        reports.push(rep);
      } catch (e) {
        errors.push({input, error: e instanceof Error ? e.message : String(e)});
      }
    }

    if (reports.length === 0) {
      res.status(422).json({error: errors[0]?.error || 'Không phân tích được kênh.', errors});
      return;
    }

    const prev = readHistory();
    const next = [...reports, ...prev.filter((p) => !reports.some((r) => r.channel.url === p.channel.url))];
    writeHistory(next);
    res.json({reports, errors, history: next});
  });

  router.delete('/history/:id', (req, res) => {
    const next = readHistory().filter((item) => item.id !== req.params.id);
    writeHistory(next);
    res.json({ok: true, items: next});
  });

  return router;
}

import {episodeExample} from '../shared/episodeExample';
import {checkIllustrations} from '../../src/animation/illustrations';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import type {PipelineState, ProjectSummary} from '../src/types';
import type {Run} from '../shared/runs';
import {preflight, resolveVoice} from '../shared/production';
import {artifactsFor, readJson, commitFiles, stamp, legacyTimingMatches} from './artifacts';
import {revision, nextSlug, saveReview} from './review';
import {performStage, audition} from './worker';
import {Queue} from './queue';
import {createExplainer,validateFilm} from './explainer';
import {robloxCopy,sharedCues} from '../shared/hybrid';
import {cachedAudio} from './explainerRender';
import {createCatalogRouter} from './catalog';
import {createChannelAnalyzerRouter} from './channelAnalyzer';
import {createCatalogWardrobeRouter} from './catalogWardrobe';
import {createVideoQaRouter} from './videoQa';
import {createStudioToolsRouter} from './studioTools';
import {exportCapCutDraft, detectCapCutDraftsRoot} from './capcutExport';
import {generateAndSaveDirectorLuau, listStudioClips} from './studioBridge';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {generateStoryFromTopic, slugifyTopic, type GenreId} from './storyGenerator';
import {
  addJobToCharacterLibrary,
  createModelFactoryRouter,
  listCompletedUserAvatars,
  removeFromCharacterLibrary,
} from './modelFactory';
import type {CastMap, CastRef, RoleDef, StoryFile} from './types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ADMIN_DIR =
  process.env.NODE_ENV === 'test' && process.env.FACTORY_TEST_DIR
    ? path.resolve(process.env.FACTORY_TEST_DIR)
    : path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(ADMIN_DIR, '..');
const ENV_PATH = path.join(ADMIN_DIR, '.env');
const TOKENS_PATH = path.join(ADMIN_DIR, '.oauth-tokens.json');

dotenv.config({path: ENV_PATH});

export const app = express();
const PORT = 4173;
const UI_ORIGIN = 'http://localhost:5175';

app.use(cors({origin: [UI_ORIGIN, `http://localhost:${PORT}`], credentials: true}));
app.use(express.json({limit: '4mb'}));

// Serve generated media directly from repo root
app.use('/media/audio', express.static(path.join(REPO_ROOT, 'public', 'audio')));
app.use('/media/song', express.static(path.join(REPO_ROOT, 'public', 'song')));
app.use('/media/out', express.static(path.join(REPO_ROOT, 'out')));

app.use('/media/versions', express.static(path.join(ADMIN_DIR, 'data', 'versions')));
app.use('/api/catalog', createCatalogRouter(ADMIN_DIR,()=>pipelineState.status==='running'));
// Mount independent Model Factory API router
app.use('/api/model-factory', createModelFactoryRouter(ADMIN_DIR));

// ==================== PIPELINE STATE & SSE ====================
const pipelineState: PipelineState = {
  runId: null,
  pending: 0,
  activeSlug: null,
  activeStep: 'idle',
  autoMode: false,
  status: 'idle',
  progress: 0,
  message: 'Sẵn sàng',
  logs: [],
  lastStillUrl: null,
  lastThumbnailUrl: null,
  lastVideoUrl: null,
};
const sseClients = new Set<express.Response>();
function broadcastState() {
  const payload = 'data: ' + JSON.stringify(pipelineState) + '\n\n';
  for (const client of sseClients) client.write(payload);
}
function reportRun(r?: Run) {
  pipelineState.pending = queue.pending.length;
  pipelineState.cancelling = queue.cancelling;
  if (r) {
    const progress = r.status === 'done' ? 100 : r.stage === 'tts' ? 5 : r.stage === 'thumbnail' ? 40 : 55;
    const same = r.id === pipelineState.runId && r.stage === pipelineState.activeStep;
    Object.assign(pipelineState, {
      runId: r.id,
      activeSlug: r.slug,
      activeTitle: r.title,
      activeStep: r.stage,
      autoMode: r.action === 'run',
      status: r.status === 'blocked' ? 'error' : r.status,
      message: r.message,
      logs: r.logs,
      lastVideoUrl: r.files.render ?? null,
      lastThumbnailUrl: r.files.thumbnail ?? null,
      progress:
        same && r.status !== 'done'
          ? pipelineState.progress
          : r.action === 'run'
            ? progress
            : r.status === 'done'
              ? 100
              : 0,
    });
  }
  broadcastState();
}
function findProject(slug: string) {
  return listProjects().find((p) => p.slug === slug);
}
const explainer=createExplainer(ADMIN_DIR);
function checkRun(r: Run) {
  if(r.aspect)return explainer.check(r.slug,r.revision);
  const project = findProject(r.slug);
  if (!project || r.revision !== project.revision) return 'Đầu vào đã đổi. Hãy kiểm tra và tạo lượt mới.';
  const issue = project.issues.find(
    (i) => i.blocks.includes(r.stage) || (r.action === 'run' && i.blocks.includes('run')),
  );
  return issue?.message || '';
}
let auditionBusy = false;
const queue = new Queue(
  path.join(ADMIN_DIR, 'data', 'runs.json'),
  checkRun,
  async (r, signal) => {
    const log = (line: string) => {
      if (queue.active?.id !== r.id) return;
      r.logs.push(line);
      if(r.aspect && /^(Đang|Kiểm tra|Trộn|Kết nối)/.test(line)){
        pipelineState.message=line;
        pipelineState.progress=line.startsWith('Trộn')?25:line.startsWith('Kiểm')?40:line.includes('MP4')?55:8;
      }
      if (r.logs.length > 120) r.logs.shift();
      const match = line.match(/Rendered\s+(\d+)\s*\/\s*(\d+)/);
      if (match) {
        const progress = Math.min(1, +match[1] / Math.max(1, +match[2]));
        pipelineState.progress = Math.round(r.action === 'run' ? 55 + 44 * progress : 99 * progress);
        pipelineState.message = 'Đang dựng khung ' + match[1] + '/' + match[2];
      }
      broadcastState();
    };
    if(r.aspect)return explainer.perform(r,signal,log);
    await performStage(
      REPO_ROOT,
      r,
      findProject(r.slug)!,
      signal,
      log,
      () => checkRun(r),
      process.env.NODE_ENV === 'test' ? app.locals.testRunner : undefined,
    );
  },
  reportRun,
);
app.use('/api/explainer',explainer.mount(queue,()=>auditionBusy));
app.use('/api/channel-analyzer', createChannelAnalyzerRouter(ADMIN_DIR, REPO_ROOT, getValidAccessToken));
app.use('/api/catalog-wardrobe', createCatalogWardrobeRouter(ADMIN_DIR, REPO_ROOT));
app.use('/api/video-qa', createVideoQaRouter(ADMIN_DIR, REPO_ROOT));
app.use('/api/studio-tools', createStudioToolsRouter(ADMIN_DIR, REPO_ROOT));
function busy(slug: string) {
  return queue.active?.slug === slug;
}

// Known dedicated compositions <-> slug mappings & required cast roles
const KNOWN_COMPOSITIONS: Array<{
  compositionId: string;
  slug: string;
  title: string;
  mp4Name: string;
  roles: RoleDef[];
}> = [
  {
    compositionId: 'NobodyIsAsleepShort',
    slug: 'nobody-is-asleep',
    title: 'Nobody Is Actually Asleep',
    mp4Name: 'nobody-is-asleep.mp4',
    roles: [
      {id: 'huss', label: 'Huss (Nhân vật chính)'},
      {id: 'mrbeast', label: 'MrBeast (Hàng xóm bên ghế đá)'},
      {id: 'goku', label: 'Goku (Dân phố vỉa hè trái)'},
      {id: 'mimi', label: 'Mimi (Dân phố vỉa hè phải)'},
      {id: 'ulquiorra', label: 'Ulquiorra (Kẻ tuần đêm)'},
    ],
  },
  {
    compositionId: 'HussDayInLifeShort',
    slug: 'huss-day-in-life',
    title: 'A Day in the Life of Huss',
    mp4Name: 'huss-day-in-life.mp4',
    roles: [
      {id: 'huss', label: 'Huss (Nhân vật chính)'},
      {id: 'mimi', label: 'Mimi (Bạn hàng xóm)'},
      {id: 'ulquiorra', label: 'Ulquiorra (Đối thủ)'},
      {id: 'goku', label: 'Goku (Bạn tập)'},
    ],
  },
  {
    compositionId: 'HussTrainsWithGokuShort',
    slug: 'huss-trains-with-goku',
    title: '1 Day Training With Goku (Dragon Ball Rage)',
    mp4Name: 'huss-trains-with-goku.mp4',
    roles: [
      {id: 'huss', label: 'Huss (Học trò áo hồng)'},
      {id: 'goku', label: 'Goku (Sư phụ Ultra Instinct)'},
    ],
  },
  {
    compositionId: 'ExtraWindowOpeningV2',
    slug: 'extra-window-opening-v2',
    title: 'The Extra Window — Opening v2',
    mp4Name: 'extra-window-opening-v2.mp4',
    roles: [{id: 'ethan', label: 'Ethan'}],
  },
  {
    compositionId: 'ExtraWindowShort',
    slug: 'extra-window',
    title: 'The Extra Window (Rules Horror)',
    mp4Name: 'extra-window.mp4',
    roles: [
      {id: 'ethan', label: 'Ethan'},
      {id: 'real_mom', label: 'Mẹ Ethan'},
      {id: 'neighbor_1', label: 'Hàng xóm 1'},
      {id: 'neighbor_2', label: 'Hàng xóm 2'},
    ],
  },
  {
    compositionId: 'TimeElevatorShort',
    slug: 'time-elevator',
    title: 'The Time Elevator',
    mp4Name: 'time-elevator.mp4',
    roles: [{id: 'maya', label: 'Maya'}],
  },
  {
    compositionId: 'AuraLawShort',
    slug: 'aura-law',
    title: 'Aura Farming Is Illegal',
    mp4Name: 'aura-law.mp4',
    roles: [
      {id: 'mayor', label: 'Thị trưởng'},
      {id: 'leo', label: 'Leo'},
      {id: 'seal_leader', label: 'Đội trưởng SEAL'},
      {id: 'citizen_1', label: 'Người dân 1'},
      {id: 'citizen_2', label: 'Người dân 2'},
    ],
  },
  {
    compositionId: 'PartyLawShort',
    slug: 'party-law',
    title: 'The Party Law',
    mp4Name: 'party-law.mp4',
    roles: [
      {id: 'mayor', label: 'Thị trưởng'},
      {id: 'leo', label: 'Leo'},
      {id: 'officer', label: 'Cảnh sát'},
      {id: 'citizen_1', label: 'Người dân 1'},
      {id: 'citizen_2', label: 'Người dân 2'},
    ],
  },
  {
    compositionId: 'OneDollarLawShort',
    slug: 'one-dollar-law',
    title: 'The One-Dollar Law',
    mp4Name: 'one-dollar-law.mp4',
    roles: [
      {id: 'mayor', label: 'Thị trưởng'},
      {id: 'max', label: 'Max'},
      {id: 'officer', label: 'Cảnh sát'},
      {id: 'citizen_1', label: 'Người dân 1'},
      {id: 'citizen_2', label: 'Người dân 2'},
    ],
  },
  {
    compositionId: 'SmileLawShort',
    slug: 'smile-law',
    title: 'The Smile Law',
    mp4Name: 'in-this-town-smile-law.mp4',
    roles: [
      {id: 'mayor', label: 'Thị trưởng'},
      {id: 'hero', label: 'Nhân vật chính'},
      {id: 'leo', label: 'Leo'},
      {id: 'officer_1', label: 'Cảnh sát 1'},
      {id: 'officer_2', label: 'Cảnh sát 2'},
      {id: 'citizen_1', label: 'Người dân 1'},
      {id: 'citizen_2', label: 'Người dân 2'},
      {id: 'citizen_3', label: 'Người dân 3'},
    ],
  },
];

const DEFAULT_UNIVERSAL_ROLES: RoleDef[] = [
  {id: 'protagonist', label: 'Nhân vật chính'},
  {id: 'secondary', label: 'Nhân vật phụ'},
];

const CAST_STORE_PATH = path.join(ADMIN_DIR, 'data', 'cast-assignments.json');
const HIDDEN_PROJECTS_PATH = path.join(ADMIN_DIR, 'data', 'hidden-projects.json');

function readHiddenProjects(): Set<string> {
  if (!fs.existsSync(HIDDEN_PROJECTS_PATH)) return new Set();
  try {
    const arr = JSON.parse(fs.readFileSync(HIDDEN_PROJECTS_PATH, 'utf-8')) as unknown;
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function writeHiddenProjects(hidden: Set<string>) {
  fs.mkdirSync(path.dirname(HIDDEN_PROJECTS_PATH), {recursive: true});
  fs.writeFileSync(HIDDEN_PROJECTS_PATH, JSON.stringify([...hidden], null, 2), 'utf-8');
}

function unhideProject(slug: string) {
  const hidden = readHiddenProjects();
  if (hidden.delete(slug)) {
    writeHiddenProjects(hidden);
  }
}

function readCastStore(): Record<string, CastMap> {
  if (!fs.existsSync(CAST_STORE_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(CAST_STORE_PATH, 'utf-8')) as Record<string, CastMap>;
  } catch {
    return {};
  }
}

function writeCastStore(store: Record<string, CastMap>) {
  fs.mkdirSync(path.dirname(CAST_STORE_PATH), {recursive: true});
  fs.writeFileSync(CAST_STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

function getAvailableCastOptions() {
  const imported = listCompletedUserAvatars(ADMIN_DIR);
  return [
    {
      key: 'huss',
      kind: 'huss' as const,
      label: 'Huss (Nhân vật có sẵn)',
      subtitle: 'Nhân vật gốc duy nhất · R6',
      thumbnailUrl: null as string | null,
      ref: {kind: 'huss'} as CastRef,
    },
    ...imported.map((av) => ({
      key: `imported:${av.jobId}`,
      kind: 'imported' as const,
      label: av.name,
      subtitle: `Model Factory · ID ${av.robloxId}${av.modelVersion ? ` · ${av.modelVersion}` : ''}`,
      thumbnailUrl: av.thumbnailUrl,
      ref: {
        kind: 'imported',
        jobId: av.jobId,
        robloxId: av.robloxId,
        name: av.name,
        modelVersion: av.modelVersion,
        glbPath: av.glbPath,
      } as CastRef,
    })),
  ];
}

function resolveProjectCast(
  slug: string,
  story: StoryFile | null,
  valid = getAvailableCastOptions(),
  store = readCastStore(),
): {
  roles: RoleDef[];
  castAssignments: CastMap;
  missingRoles: RoleDef[];
} {
  const known = KNOWN_COMPOSITIONS.find((c) => c.slug === slug);
  const roles = known?.roles || (story?.roles && story.roles.length > 0 ? story.roles : DEFAULT_UNIVERSAL_ROLES);
  const rawMap: CastMap = {...(store[slug] || {}), ...(story?.castAssignments || {})};

  const castAssignments: CastMap = {};
  const missingRoles: RoleDef[] = [];
  for (const role of roles) {
    const assigned = rawMap[role.id];
    const found = valid.find(({ref}) =>
      assigned?.kind === 'huss'
        ? ref.kind === 'huss'
        : assigned?.kind === 'imported' &&
          ref.kind === 'imported' &&
          assigned.jobId === ref.jobId &&
          assigned.glbPath === ref.glbPath,
    );
    if (found) {
      castAssignments[role.id] = found.ref;
    } else {
      castAssignments[role.id] = null;
      missingRoles.push(role);
    }
  }
  return {roles, castAssignments, missingRoles};
}

function listProjects() {
  const storiesDir = path.join(REPO_ROOT, 'stories');
  const outDir = path.join(REPO_ROOT, 'out');
  const audioDir = path.join(REPO_ROOT, 'public', 'audio');
  const cuesDir = path.join(REPO_ROOT, 'src', 'data');

  const outFiles = fs.existsSync(outDir) ? fs.readdirSync(outDir) : [];
  const storyFiles = fs.existsSync(storiesDir)
    ? fs.readdirSync(storiesDir).filter((f) => f.endsWith('.json'))
    : [];

  const seenSlugs = new Set<string>();
  const projects: ProjectSummary[] = [];
  const options = getAvailableCastOptions(),
    store = readCastStore();

  const buildProjectItem = (
    slug: string,
    fallbackTitle?: string,
    dedicatedCompId?: string,
    knownMp4?: string,
  ): ProjectSummary => {
    seenSlugs.add(slug);
    const storyPath = path.join(storiesDir, `${slug}.json`);
    let story: StoryFile | null = null;
    if (fs.existsSync(storyPath)) {
      try {
        story = JSON.parse(fs.readFileSync(storyPath, 'utf-8')) as StoryFile;
      } catch {
        story = null;
      }
    }

    const audioFile = path.join(audioDir, `${slug}.wav`);
    const hasAudio = fs.existsSync(audioFile);

    const cuesPath = fs.existsSync(path.join(audioDir, `${slug}-cues.json`))
      ? path.join(audioDir, `${slug}-cues.json`)
      : path.join(cuesDir, `${slug}-cues.json`);

    let legacyTimingVerified = false;
    let durationSec: number | null = null;
    let durationFrames: number | null = null;
    if (fs.existsSync(cuesPath)) {
      try {
        const cues = JSON.parse(fs.readFileSync(cuesPath, 'utf-8')) as {
          durationInSeconds?: number;
          durationInFrames?: number;
        };
        legacyTimingVerified = legacyTimingMatches(audioFile, cues, story);
        durationSec = cues.durationInSeconds ?? null;
        durationFrames = cues.durationInFrames ?? null;
      } catch {
        // ignore
      }
    }

    const mp4Match =
      (knownMp4 && outFiles.includes(knownMp4) ? knownMp4 : null) ||
      outFiles.find((f) => f === `${slug}.mp4`) ||
      null;

    const stills = outFiles
      .filter((f) => (f.endsWith('.png') || f.endsWith('.jpg')) && f.startsWith(`${slug}-still-`))
      .sort()
      .map((f) => `/media/out/${encodeURIComponent(f)}`);

    const thumbMatch =
      outFiles.find((f) => f === `${slug}-thumbnail.jpg` || f === `${slug}-thumbnail.png`) ||
      outFiles.find((f) => f.startsWith(`${slug}-still-`) && (f.endsWith('.png') || f.endsWith('.jpg'))) ||
      null;

    const title = story?.title || fallbackTitle || slug;
    const idea = story?.idea || story?.beats?.[0]?.text || '';
    const defaultTags =
      story?.genre === 'rules_horror'
        ? ['#shorts', '#roblox', '#ruleshorror', '#inthistown', '#robloxshorts']
        : ['#shorts', '#roblox', '#inthistown', '#robloxshorts', '#storytime'];

    const {roles, castAssignments, missingRoles} = resolveProjectCast(slug, story, options, store);

    const {artifacts} = artifactsFor(
      REPO_ROOT,
      slug,
      story,
      castAssignments,
      mp4Match || knownMp4 || slug + '.mp4',
      thumbMatch || slug + '-thumbnail.jpg',
    );
    legacyTimingVerified = legacyTimingVerified && artifacts.audio.state === 'unknown';
    const issues = preflight(
      story,
      missingRoles,
      legacyTimingVerified || artifacts.audio.state === 'current' ? durationSec : null,
    );
    if ((!dedicatedCompId && (!hasAudio || !durationFrames)) || artifacts.audio.state === 'stale') {
      issues.push({
        step: 'voice',
        message: 'Tạo lại giọng và mốc thời gian trước khi dựng hình.',
        blocks: ['render', 'thumbnail'],
      });
    }
    const avatars = Object.values(castAssignments).flatMap((c) =>
      c?.kind === 'imported' ? [path.join(REPO_ROOT, 'public', c.glbPath)] : [],
    );
    return {
      revision: revision([slug, story, castAssignments, stamp(avatars)]),
      artifacts,
      issues,
      legacyTimingVerified,
      lastRunStatus: queue
        .all()
        .filter((r) => r.slug === slug)
        .at(-1)?.status,
      slug,
      title,
      idea,
      genre: story?.genre || 'rules_horror',
      compositionId: dedicatedCompId || 'UniversalShort',
      isUniversal: !dedicatedCompId,
      beatCount: story?.beats?.length ?? 0,
      hasScript: Boolean(story),
      hasAudio,
      audioUrl: hasAudio ? `/media/audio/${encodeURIComponent(`${slug}.wav`)}` : null,
      durationSec,
      durationFrames,
      hasScene: true,
      stills,
      hasThumbnail: Boolean(thumbMatch),
      thumbnailUrl: thumbMatch ? `/media/out/${encodeURIComponent(thumbMatch)}` : null,
      thumbnailFileName: thumbMatch,
      hasVideo: Boolean(mp4Match),
      videoUrl: mp4Match ? `/media/out/${encodeURIComponent(mp4Match)}` : null,
      videoFileName: mp4Match,
      needsReview: Boolean(story?.needsReview),
      reviewReason: story?.reviewReason || null,
      ttsPreset: story?.ttsPreset || 'legacy',
      roles,
      castAssignments,
      missingRoles,
      youtube: story?.youtube || {
        title: `${title} | In This Town`,
        description: idea || `${title} — 3D Roblox Short story. Watch until the end!`,
        hashtags: defaultTags,
      },
    };
  };

  // Put newly created user stories FIRST so they show right at the top
  const hiddenSlugs = readHiddenProjects();
  const knownSlugs = new Set(KNOWN_COMPOSITIONS.map((k) => k.slug));
  const customFiles = storyFiles
    .filter((f) => {
      const s = f.replace(/\.json$/, '');
      return !knownSlugs.has(s) && !hiddenSlugs.has(s);
    })
    .sort((a, b) => {
      const sa = fs.statSync(path.join(storiesDir, a)).mtimeMs;
      const sb = fs.statSync(path.join(storiesDir, b)).mtimeMs;
      return sb - sa;
    });

  for (const file of customFiles) {
    const slug = file.replace(/\.json$/, '');
    projects.push(buildProjectItem(slug));
  }

  for (const item of KNOWN_COMPOSITIONS) {
    if (!seenSlugs.has(item.slug) && !hiddenSlugs.has(item.slug)) {
      projects.push(buildProjectItem(item.slug, item.title, item.compositionId, item.mp4Name));
    }
  }

  return projects;
}

// ==================== PROJECTS, CAST LIBRARY & STORIES ROUTES ====================
app.get('/api/animations/catalog', (_req, res) => {
  const catPath = path.join(REPO_ROOT, 'public', 'assets', 'animations', 'catalog.json');
  if (!fs.existsSync(catPath)) {
    res.status(404).json({error: 'Chưa có public/assets/animations/catalog.json'});
    return;
  }
  res.json(JSON.parse(fs.readFileSync(catPath, 'utf-8')));
});

app.get('/api/faces/catalog', (_req, res) => {
  const catPath = path.join(REPO_ROOT, 'public', 'assets', 'faces', 'catalog.json');
  if (!fs.existsSync(catPath)) {
    res.status(404).json({error: 'Chưa có public/assets/faces/catalog.json'});
    return;
  }
  res.json(JSON.parse(fs.readFileSync(catPath, 'utf-8')));
});

app.get('/api/cast/options', (_req, res) => {
  res.json({options: getAvailableCastOptions()});
});

const crowdFile = path.join(REPO_ROOT, 'src/data/crowd.json');
type CrowdMember = {jobId:string; name:string; glbPath:string; group:string};
function readCrowd(): CrowdMember[] {
  return JSON.parse(fs.readFileSync(crowdFile, 'utf8'));
}
function crowdGroups(rows: CrowdMember[]) {
  return Object.fromEntries(rows.map(row => [row.jobId, row.group]));
}
app.put('/api/cast/library/:jobId/crowd', (req,res) => {
  const group = req.body?.group;
  if (!['auto','chat','walk','off'].includes(group)) {
    res.status(400).json({error:'Nhóm NPC không hợp lệ.'});
    return;
  }
  const item = listCompletedUserAvatars(ADMIN_DIR).find(it => it.jobId === req.params.jobId);
  if (!item) {
    res.status(404).json({error:'Không tìm thấy nhân vật đã xác nhận.'});
    return;
  }
  const rows = readCrowd();
  const index = rows.findIndex(a => a.jobId === item.jobId);
  const {jobId,name,glbPath} = item;
  if (group === 'off') {
    if (index >= 0) rows.splice(index,1);
  } else if (index < 0) rows.push({jobId,name,glbPath,group});
  else rows[index] = {jobId,name,glbPath,group};
  const temp = crowdFile + '.' + randomUUID() + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(rows,null,2)+'\n');
  fs.renameSync(temp,crowdFile);
  res.json({groups:crowdGroups(rows)});
});

function hasDirectFit(glbPath: string) {
  const fd = fs.openSync(path.join(REPO_ROOT, 'public', glbPath), 'r');
  try {
    const header = Buffer.alloc(20);
    if (fs.readSync(fd,header) !== 20 || header.toString('ascii',0,4) !== 'glTF') return false;
    const json = Buffer.alloc(Math.min(1024*1024, header.readUInt32LE(12)));
    fs.readSync(fd,json);
    return json.includes('"directFit":true');
  } finally { fs.closeSync(fd); }
}
app.get('/api/cast/library', (_req, res) => {
  const items = listCompletedUserAvatars(ADMIN_DIR);
  res.json({
    fitted: items.filter(a=>hasDirectFit(a.glbPath)).map(a=>a.jobId),
    groups: crowdGroups(readCrowd()),
    builtin: [
      {
        id: 'huss',
        name: 'Huss (Nhân vật có sẵn)',
        sourcePath: 'src/components/HussCharacter.tsx',
        subtitle: 'Nhân vật gốc duy nhất · R6',
      },
    ],
    items,
    storagePaths: {
      libraryIndex: 'admin/data/character-library.json',
      avatarsDir: 'public/assets/imported-avatars/',
      hussComponent: 'src/components/HussCharacter.tsx',
    },
  });
});

app.post('/api/cast/library', (req, res) => {
  const {jobId, name} = req.body as {jobId?: string; name?: string};
  if (!jobId) {
    res.status(400).json({error: 'Thiếu jobId của preview cần thêm.'});
    return;
  }
  const result = addJobToCharacterLibrary(ADMIN_DIR, jobId, name);
  if (!result.ok) {
    res.status(400).json({error: result.error});
    return;
  }
  res.status(201).json({ok: true, entry: result.entry, items: result.items, options: getAvailableCastOptions()});
});

app.delete('/api/cast/library/:jobId', (req, res) => {
  const users = listProjects().filter((p) =>
    Object.values(p.castAssignments).some((c) => c?.kind === 'imported' && c.jobId === req.params.jobId),
  );
  if (users.length) {
    res.status(409).json({error: 'Nhân vật đang được dùng trong ' + users.map((p) => p.title).join(', ')});
    return;
  }
  if (readCrowd().some(a => a.jobId === req.params.jobId)) {
    res.status(409).json({error:'Hãy tắt vai quần chúng trước khi gỡ nhân vật.'});
    return;
  }
  const result = removeFromCharacterLibrary(ADMIN_DIR, req.params.jobId);
  res.json({ok: true, items: result.items, options: getAvailableCastOptions()});
});

app.put('/api/projects/:slug/cast', (req, res) => {
  const slug = path.basename(req.params.slug);
  if (revisionConflict(slug, req.body.revision, res)) return;
  const {castAssignments} = req.body as {castAssignments?: CastMap};
  if (!castAssignments || typeof castAssignments !== 'object') {
    res.status(400).json({error: 'Dữ liệu phân vai không hợp lệ.'});
    return;
  }

  const options = getAvailableCastOptions();
  const validImportedByJob = new Map(
    options
      .filter((o) => o.kind === 'imported' && o.ref.kind === 'imported')
      .map((o) => [(o.ref as Extract<CastRef, {kind: 'imported'}>).jobId, o.ref]),
  );

  const sanitized: CastMap = {};
  for (const [roleId, ref] of Object.entries(castAssignments)) {
    if (!ref) {
      sanitized[roleId] = null;
    } else if (ref.kind === 'huss') {
      sanitized[roleId] = {kind: 'huss'};
    } else if (ref.kind === 'imported') {
      const matched = validImportedByJob.get(ref.jobId);
      if (!matched) {
        res.status(400).json({
          error: `Avatar "${ref.name || ref.jobId}" chưa hoàn tất trong Model Factory hoặc không tồn tại.`,
        });
        return;
      }
      sanitized[roleId] = matched;
    } else {
      res
        .status(400)
        .json({error: `Nguồn nhân vật không hợp lệ cho vai "${roleId}". Chỉ hỗ trợ Huss hoặc Model Factory.`});
      return;
    }
  }

  freezeLegacy(slug);
  const store = readCastStore();
  store[slug] = sanitized;
  writeCastStore(store);

  const storyPath = path.join(REPO_ROOT, 'stories', `${slug}.json`);
  let story: StoryFile | null = null;
  if (fs.existsSync(storyPath)) {
    try {
      story = JSON.parse(fs.readFileSync(storyPath, 'utf-8')) as StoryFile;
      story.castAssignments = sanitized;
      writeStory(slug, story);
    } catch {
      // ignore parse failure on story
    }
  }

  const resolved = resolveProjectCast(slug, story);
  res.json({ok: true, ...resolved, revision: findProject(slug)?.revision, projects: listProjects()});
});

app.get('/api/projects', (_req, res) => {
  res.json({projects: listProjects(), pipeline: pipelineState});
});

app.get('/api/songs', (_req, res) => {
  const songDir = path.join(REPO_ROOT, 'public', 'song');
  const files = fs.existsSync(songDir)
    ? fs
        .readdirSync(songDir)
        .filter((f) => /\.(mp3|wav|ogg|m4a)$/i.test(f))
        .map((f) => ({name: f, path: `song/${f}`, url: `/media/song/${encodeURIComponent(f)}`}))
    : [];
  res.json({songs: files});
});

app.get('/api/stories/:slug', (req, res) => {
  const slug = path.basename(req.params.slug);
  const storyPath = path.join(REPO_ROOT, 'stories', `${slug}.json`);
  if (!fs.existsSync(storyPath)) {
    res.status(404).json({error: 'Story file not found'});
    return;
  }
  const story = JSON.parse(fs.readFileSync(storyPath, 'utf-8'));
  const pubCues = path.join(REPO_ROOT, 'public', 'audio', `${slug}-cues.json`);
  const srcCues = path.join(REPO_ROOT, 'src', 'data', `${slug}-cues.json`);
  const cuesPath = fs.existsSync(pubCues) ? pubCues : srcCues;
  let cues = null;
  try {
    cues = readJson(cuesPath, null);
  } catch {
    /* Allow editing even if the legacy timing file is unreadable. */
  }
  const project = findProject(slug);
  if (!project) {
    res.status(404).json({error: 'Không tìm thấy tập.'});
    return;
  }
  res.json({story: {...story, slug, castAssignments: project.castAssignments}, cues, revision: project.revision});
});

function revisionConflict(slug: string, expected: string, res: express.Response) {
  const project = findProject(slug);
  if (!project || expected !== project.revision || busy(slug)) {
    res
      .status(409)
      .json({
        error: busy(slug)
          ? 'Đang dựng tập này. Hãy lưu sau khi hoàn tất.'
          : 'Dự án đã thay đổi. Tải lại trước khi lưu hoặc chạy.',
      });
    return true;
  }
  return false;
}
function freezeLegacy(slug: string) {
  const p = findProject(slug);
  if (!p || !Object.values(p.artifacts).some((a) => a.state === 'unknown')) return;
  const s = readJson<StoryFile | null>(path.join(REPO_ROOT, 'stories', slug + '.json'), null);
  artifactsFor(
    REPO_ROOT,
    slug,
    s,
    p.castAssignments,
    p.videoFileName || slug + '.mp4',
    p.thumbnailFileName || slug + '-thumbnail.jpg',
  ).rememberLegacy();
}
function writeStory(slug: string, story: StoryFile, mix?:{wav:string;timing:ReturnType<typeof sharedCues>}) {
  const main = path.join(REPO_ROOT, 'stories', slug + '.json');
  const mirror = path.join(REPO_ROOT, 'public', 'stories', slug + '.json');
  const tmp = path.join(ADMIN_DIR, '.tmp-props', randomUUID());
  const raw = JSON.stringify(story, null, 2);
  fs.mkdirSync(path.dirname(tmp), {recursive: true});
  try {
    fs.writeFileSync(tmp, raw);
    fs.writeFileSync(tmp + '.mirror', raw);
    const pairs:[string,string][]=[[tmp,main],[tmp+'.mirror',mirror]];
    if(mix){
      fs.copyFileSync(mix.wav,tmp+'.wav');
      fs.writeFileSync(tmp+'.cues',JSON.stringify(mix.timing));
      pairs.push([tmp+'.wav',path.join(REPO_ROOT,'public/audio',slug+'.wav')],[tmp+'.cues',path.join(REPO_ROOT,'public/audio',slug+'-cues.json')]);
    }
    commitFiles(pairs);
    unhideProject(slug);
  } finally {
    for (const f of [tmp, tmp + '.mirror',tmp+'.wav',tmp+'.cues']) fs.rmSync(f, {force: true});
  }
}
app.put('/api/stories/:slug', (req, res) => {
  const {slug} = req.params;
  const {story, revision: expected, approve} = req.body ?? {};
  if (revisionConflict(slug, expected, res)) return;
  const current = readJson<StoryFile | null>(path.join(REPO_ROOT, 'stories', slug + '.json'), null);
  if (
    !current ||
    story?.slug !== slug ||
    !Array.isArray(story.beats) ||
    story.beats.some((b: any) => typeof b?.text !== 'string' || typeof b?.speaker !== 'string') ||
    (story.shots != null && (!Array.isArray(story.shots) || story.shots.some((v: any) => !v))) ||
    (story.roles != null &&
      (!Array.isArray(story.roles) || story.roles.some((v: any) => typeof v?.id !== 'string')))
  ) {
    res.status(400).json({error: 'Dữ liệu kịch bản không hợp lệ.'});
    return;
  }
  if (JSON.stringify(current.roles) !== JSON.stringify(story.roles)) {
    res.status(400).json({error: 'Danh sách vai khác với dự án. Tải lại kịch bản trước khi lưu.'});
    return;
  }
  const illustrationIssue=checkIllustrations(story.beats,story.illustrations);
  if(illustrationIssue || (story.illustrations?.length && !findProject(slug)?.isUniversal)){
    res.status(400).json({error:illustrationIssue||'Cảnh minh họa chỉ dùng trong UniversalShort.'});
    return;
  }
  freezeLegacy(slug);
  const updated = saveReview(current, story, approve === true);
  const cast = resolveProjectCast(slug, updated);
  updated.castAssignments = cast.castAssignments;
  writeStory(slug, updated);
  res.json({ok: true, story: updated, revision: findProject(slug)!.revision});
});

app.get('/api/pipeline/events', (req, res) => {
  res.set({'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive'});
  res.flushHeaders();
  res.write('data: ' + JSON.stringify(pipelineState) + '\n\n');
  sseClients.add(res);
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 15000);
  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});
app.post('/api/pipeline/cancel', (req, res) => {
  try {
    queue.cancel(req.body.slug, req.body.runId);
    res.json({ok: true});
  } catch (e) {
    res.status(409).json({error: e instanceof Error ? e.message : String(e)});
  }
});
app.get('/api/runs', (_req, res) => {
  const runs = queue
    .all()
    .map((r) => ({
      ...r,
      files: Object.fromEntries(
        Object.entries(r.files).filter(([, url]) =>
          fs.existsSync(path.join(ADMIN_DIR, 'data', 'versions', r.slug, path.basename(url))),
        ),
      ),
    }));
  res.json({runs});
});
app.post('/api/runs/:id', (req, res) => {
  const {id} = req.params;
  const {operation} = req.body;
  try {
    if (operation === 'retry') {
      const r = queue.all().find((v) => v.id === id);
      if (!r || !['blocked', 'cancelled', 'interrupted', 'error'].includes(r.status))
        throw Error('Không thể thử lại lượt này.');
      const problem = checkRun(r);
      if (problem || auditionBusy) throw Error(problem || 'Đang tạo mẫu nghe thử.');
      queue.add({
        slug: r.slug,
        title: r.title,
        revision: r.revision,
        action: r.action,
        stage: r.stage,
        frame: r.frame,
        concurrency: r.concurrency,
        aspect:r.aspect,
      });
    } else if (['up', 'down', 'remove'].includes(operation)) queue.move(id, operation);
    else throw Error('Thao tác không hợp lệ.');
    res.json({ok: true});
  } catch (e) {
    res.status(409).json({error: e instanceof Error ? e.message : String(e)});
  }
});

app.post('/api/explainer/to-roblox',(req,res)=>{
  try {
    const {film,selected}=req.body;
    const styles=explainer.styles();
    validateFilm(film,styles);
    if(!Array.isArray(selected)||selected.length>film.scenes.length)throw Error('Chọn lại cảnh cần chuyển.');
    if(film.needsReview||film.scenes.some((s:{text:string})=>!s.text.trim()||/^\s*\[.*\]\s*$/.test(s.text)))
      throw Error('Hoàn thiện và duyệt lời kể trước khi chuyển sang Roblox.');
    const slug=slugifyTopic(film.title)+'-'+randomUUID().replaceAll('-','').slice(0,12);
    const copy=robloxCopy(film,styles,selected,slug);
    const issue=checkIllustrations(copy.beats,copy.illustrations);
    if(issue)throw Error(issue);
    if(req.body.useMix===true){
      const track=cachedAudio(ADMIN_DIR,film);
      if(!track)throw Error('Hãy căn âm thanh lại trước khi chuyển bản phối.');
      copy.reviewReason='Bản sao từ Explainer có sẵn âm thanh. Kiểm tra lời kể và phân vai trước khi dựng.';
      writeStory(slug,copy,{wav:track.wav,timing:sharedCues(copy,film,styles,track.speech)});
      artifactsFor(REPO_ROOT,slug,copy,copy.castAssignments||{},slug+'.mp4',slug+'-thumbnail.jpg').record('audio','mix-'+track.key);
    }else writeStory(slug,copy);
    res.status(201).json({slug});
  }catch(e){res.status(400).json({error:e instanceof Error?e.message:String(e)})}
});
app.post(['/api/pipeline/draft', '/api/pipeline/auto'], (req, res) => {
  const {
    topic = '',
    detailedScript = '',
    createCopy,
    genre = 'rules_horror',
    voice = 'am_adam',
    baseSpeed,
    pitchFactor,
    bgmFile,
    ttsPreset = 'natural',
  } = req.body;
  const text = String(detailedScript).trim() || String(topic).trim();
  if (!text) {
    res.status(400).json({error: 'Nhập tiêu đề hoặc kịch bản.'});
    return;
  }
  const cfg = resolveVoice({voice, baseSpeed, pitchSpeedFactor: pitchFactor, ttsPreset});
  const story = generateStoryFromTopic(text, genre, cfg.baseSpeed, cfg.pitchFactor, voice, bgmFile,
    [45,120,150,180].includes(req.body.targetSeconds) ? req.body.targetSeconds : 150);
  story.ttsPreset = cfg.preset;
  if(text===episodeExample) story.voiceProfiles={secondary:{voice:'af_bella'}};
  if (String(topic).trim()) {
    story.title = String(topic).trim().slice(0, 60);
    story.slug = slugifyTopic(story.title);
    story.idea = String(topic).trim();
    story.youtube.title = story.title + ' | In This Town';
  }
  const used = new Set([
    ...KNOWN_COMPOSITIONS.map((c) => c.slug),
    ...Object.keys(readCastStore()),
    ...readHiddenProjects(),
  ]);
  for (const [folder, suffix] of [
    ['stories', '.json'],
    ['public/stories', '.json'],
    ['out', '.mp4'],
    ['public/audio', '.wav'],
    ['admin/data/artifacts', '.json'],
  ]) {
    const dir = path.join(REPO_ROOT, folder);
    if (fs.existsSync(dir))
      for (const file of fs.readdirSync(dir)) {
        if (file.endsWith(suffix)) used.add(file.slice(0, -suffix.length).toLowerCase());
      }
  }
  if (used.has(story.slug) && createCopy !== true) {
    res.status(409).json({error: 'Tên dự án đã tồn tại hoặc được dành riêng.', slug: story.slug});
    return;
  }
  const slug = (story.slug = nextSlug(story.slug, used));
  writeStory(slug, story);
  const project = findProject(slug)!;
  const result = {slug, story, revision: project.revision, issues: project.issues};
  if (req.path.endsWith('/auto') && !project.issues.some((i) => i.blocks.includes('run'))) {
    start(project, 'run', req, res, result);
    return;
  }
  res.status(201).json(result);
});
function start(
  project: ProjectSummary,
  action: Run['action'],
  req: express.Request,
  res: express.Response,
  extra = {},
) {
  const problem = project.issues.find((i) => i.blocks.includes(action));
  if (problem) {
    res.status(400).json({error: problem.message, issues: project.issues});
    return;
  }
  if (auditionBusy || (queue.active && req.body.enqueue !== true)) {
    res.status(409).json({error: 'Máy đang bận. Vui lòng xếp vào hàng đợi.'});
    return;
  }
  const {frame, concurrency} = req.body;
  try {
    const r = queue.add({
      slug: project.slug,
      revision: project.revision,
      title: project.title,
      action,
      stage: action === 'run' ? (project.artifacts.audio.state==='current'&&project.artifacts.audio.version?.startsWith('mix-')?'thumbnail':'tts') : action,
      frame: Number.isSafeInteger(frame) ? Math.max(0, frame) : undefined,
      concurrency: Number.isSafeInteger(concurrency) ? Math.min(16, Math.max(1, concurrency)) : 4,
    });
    res.json({...extra, ok: true, slug: project.slug, runId: r.id, pipeline: pipelineState});
  } catch (e) {
    res.status(409).json({error: e instanceof Error ? e.message : String(e)});
  }
}
for (const action of ['run', 'tts', 'thumbnail', 'render'] as const) {
  app.post('/api/pipeline/' + action, (req, res) => {
    const {slug, revision: expected} = req.body;
    if (revisionConflict(slug, expected, res)) return;
    start(findProject(slug)!, action, req, res);
  });
}

function cleanupProjectFiles(safeSlug: string, mode: 'media' | 'all', dry = false) {
  const known = KNOWN_COMPOSITIONS.find((c) => c.slug === safeSlug);
  const deletedFiles: string[] = [];
  let freedBytes = 0;

  const tryDelete = (absPath: string, label: string) => {
    if (!fs.existsSync(absPath)) return;
    try {
      const st = fs.statSync(absPath);
      if (st.isFile()) {
        if (!dry) fs.unlinkSync(absPath);
        freedBytes += st.size;
        deletedFiles.push(label);
      }
    } catch {
      // ignore locked file
    }
  };

  // 1. Delete rendered MP4, thumbnails, and still frames in out/
  const outDir = path.join(REPO_ROOT, 'out');
  if (known?.mp4Name) {
    tryDelete(path.join(outDir, known.mp4Name), `out/${known.mp4Name}`);
  }
  tryDelete(path.join(outDir, `${safeSlug}.mp4`), `out/${safeSlug}.mp4`);
  if (fs.existsSync(outDir)) {
    for (const f of fs.readdirSync(outDir)) {
      if (
        f === `${safeSlug}-thumbnail.jpg` ||
        f === `${safeSlug}-thumbnail.png` ||
        f === `${safeSlug}-thumb.jpg` ||
        (f.startsWith(`${safeSlug}-still-`) && /\.(png|jpe?g)$/i.test(f))
      ) {
        tryDelete(path.join(outDir, f), `out/${f}`);
      }
    }
  }

  // 2. Delete synthesized audio WAV & public cues copy in public/audio/
  const audioDir = path.join(REPO_ROOT, 'public', 'audio');
  tryDelete(path.join(audioDir, `${safeSlug}.wav`), `public/audio/${safeSlug}.wav`);
  tryDelete(path.join(audioDir, `${safeSlug}-cues.json`), `public/audio/${safeSlug}-cues.json`);

  const history = path.join(ADMIN_DIR, 'data', 'versions', safeSlug);
  if (fs.existsSync(history))
    for (const f of fs.readdirSync(history)) tryDelete(path.join(history, f), 'versions/' + safeSlug + '/' + f);
  tryDelete(path.join(ADMIN_DIR, 'data', 'artifacts', safeSlug + '.json'), 'artifacts/' + safeSlug + '.json');
  // 3. In 'all' mode, also remove the script JSON, public mirror, cast assignment, and hide built-in slug
  if (mode === 'all') {
    tryDelete(path.join(REPO_ROOT, 'stories', `${safeSlug}.json`), `stories/${safeSlug}.json`);
    tryDelete(path.join(REPO_ROOT, 'public', 'stories', `${safeSlug}.json`), `public/stories/${safeSlug}.json`);
    if (!known) {
      tryDelete(path.join(REPO_ROOT, 'src', 'data', `${safeSlug}-cues.json`), `src/data/${safeSlug}-cues.json`);
    } else if (!dry) {
      const hidden = readHiddenProjects();
      hidden.add(safeSlug);
      writeHiddenProjects(hidden);
    }
    const allCast = readCastStore();
    if (!dry && allCast[safeSlug]) {
      delete allCast[safeSlug];
      writeCastStore(allCast);
    }
  }

  return {
    deletedFiles,
    freedBytes,
    freedMb: Number((freedBytes / (1024 * 1024)).toFixed(2)),
  };
}

function confirmCleanup(slug: string, mode: 'media' | 'all', body: any, res: express.Response) {
  const preview = cleanupProjectFiles(slug, mode, true);
  if (
    findProject(slug)?.revision !== body?.revision ||
    JSON.stringify(preview.deletedFiles) !== JSON.stringify(body?.files)
  ) {
    res.status(409).json({error: 'Danh sách tệp hoặc phiên bản đã đổi. Hãy kiểm tra lại.'});
    return false;
  }
  return true;
}
app.get('/api/projects/:slug/cleanup', (req, res) => {
  const {slug} = req.params;
  if (!findProject(slug)) {
    res.status(404).json({error: 'Không tìm thấy tập.'});
    return;
  }
  res.json({files: cleanupProjectFiles(slug, req.query.mode === 'all' ? 'all' : 'media', true).deletedFiles});
});
app.post('/api/projects/:slug/cleanup', (req, res) => {
  const safeSlug = path.basename(String(req.params.slug || '')).replace(/[^a-z0-9-_]/gi, '');
  if (!safeSlug || safeSlug !== req.params.slug || !findProject(safeSlug)) {
    res.status(400).json({error: 'Slug dự án không hợp lệ.'});
    return;
  }
  if (busy(safeSlug) || queue.pending.some((r) => r.slug === safeSlug)) {
    res.status(409).json({error: 'Dự án này đang chạy pipeline. Hãy dừng hoặc chờ hoàn tất trước khi dọn file.'});
    return;
  }

  const mode: 'media' | 'all' = req.body?.mode === 'all' ? 'all' : 'media';
  if (!confirmCleanup(safeSlug, mode, req.body, res)) return;
  const result = cleanupProjectFiles(safeSlug, mode);

  res.json({
    ok: true,
    mode,
    ...result,
  });
});

app.post('/api/projects/:slug/export-capcut', (req, res) => {
  const safeSlug = path.basename(String(req.params.slug || '')).replace(/[^a-z0-9-_]/gi, '');
  if (!safeSlug || safeSlug !== req.params.slug) {
    res.status(400).json({error: 'Slug dự án không hợp lệ.'});
    return;
  }
  const storyFile = path.join(REPO_ROOT, 'stories', `${safeSlug}.json`);
  const story = readJson<StoryFile | null>(storyFile, null);
  if (!story) {
    res.status(404).json({error: 'Không tìm thấy kịch bản dự án.'});
    return;
  }
  try {
    const result = exportCapCutDraft(REPO_ROOT, story, {
      copyToDesktopDrafts: Boolean(req.body?.copyToDesktopDrafts),
      customDraftsRoot: typeof req.body?.customDraftsRoot === 'string' ? req.body.customDraftsRoot : undefined,
    });
    res.json({ok: true, desktopCapCutFound: Boolean(detectCapCutDraftsRoot()), ...result});
  } catch (err) {
    res.status(500).json({error: err instanceof Error ? err.message : String(err)});
  }
});

app.post('/api/projects/:slug/roblox-director', (req, res) => {
  const safeSlug = path.basename(String(req.params.slug || '')).replace(/[^a-z0-9-_]/gi, '');
  if (!safeSlug || safeSlug !== req.params.slug) {
    res.status(400).json({error: 'Slug dự án không hợp lệ.'});
    return;
  }
  const storyFile = path.join(REPO_ROOT, 'stories', `${safeSlug}.json`);
  const story = readJson<StoryFile | null>(storyFile, null);
  if (!story) {
    res.status(404).json({error: 'Không tìm thấy kịch bản dự án.'});
    return;
  }
  try {
    const result = generateAndSaveDirectorLuau(REPO_ROOT, story);
    res.json({ok: true, ...result});
  } catch (err) {
    res.status(500).json({error: err instanceof Error ? err.message : String(err)});
  }
});

app.get('/api/projects/:slug/studio-clips', (req, res) => {
  const safeSlug = path.basename(String(req.params.slug || '')).replace(/[^a-z0-9-_]/gi, '');
  if (!safeSlug || safeSlug !== req.params.slug) {
    res.status(400).json({error: 'Slug dự án không hợp lệ.'});
    return;
  }
  res.json({ok: true, clips: listStudioClips(REPO_ROOT, safeSlug)});
});

app.delete('/api/projects/:slug', (req, res) => {
  const safeSlug = path.basename(String(req.params.slug || '')).replace(/[^a-z0-9-_]/gi, '');
  if (!safeSlug || safeSlug !== req.params.slug || !findProject(safeSlug)) {
    res.status(400).json({error: 'Slug kịch bản không hợp lệ.'});
    return;
  }
  if (busy(safeSlug) || queue.pending.some((r) => r.slug === safeSlug)) {
    res.status(409).json({error: 'Kịch bản này đang chạy pipeline. Hãy dừng trước khi xóa.'});
    return;
  }

  if (!confirmCleanup(safeSlug, 'all', req.body, res)) return;
  const result = cleanupProjectFiles(safeSlug, 'all');
  res.json({
    ok: true,
    slug: safeSlug,
    ...result,
    projects: listProjects(),
  });
});

app.get('/api/voices/preview/:voiceId', async (req, res) => {
  if (auditionBusy || queue.active) {
    res.status(409).json({error: 'Máy đang bận. Hãy đợi lượt hiện tại hoàn tất.'});
    return;
  }
  auditionBusy = true;
  try {
    res.json({url: await audition(REPO_ROOT, req.params.voiceId, req.query)});
  } catch (e) {
    res.status(400).json({error: String(e)});
  } finally {
    auditionBusy = false;
  }
});

// ==================== GOOGLE OAUTH 2.0 + YOUTUBE ANALYTICS + UPLOAD ====================
interface OAuthTokens {
  access_token: string;
  refresh_token?: string;
  expires_at: number;
  scope?: string;
}

let lastGoogleAuthError: string | null = null;

function upsertEnvKeys(envPath: string, updates: Record<string, string>) {
  const existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf-8').split(/\r?\n/) : [];
  const remaining = new Map(Object.entries(updates));
  const out: string[] = [];

  for (const line of existing) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (m && remaining.has(m[1])) {
      const val = remaining.get(m[1])!;
      remaining.delete(m[1]);
      if (val) out.push(`${m[1]}=${val}`);
    } else if (line.length > 0 || out.length > 0) {
      out.push(line);
    }
  }
  for (const [k, v] of remaining.entries()) {
    if (v) out.push(`${k}=${v}`);
  }
  while (out.length > 0 && out[out.length - 1] === '') out.pop();
  fs.writeFileSync(envPath, `${out.join('\n')}\n`, 'utf-8');
}

function getOAuthConfig() {
  dotenv.config({path: ENV_PATH, override: true});
  return {
    clientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
    clientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
    redirectUri: `http://localhost:${PORT}/api/auth/google/callback`,
  };
}

function readTokens(): OAuthTokens | null {
  if (!fs.existsSync(TOKENS_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(TOKENS_PATH, 'utf-8')) as OAuthTokens;
  } catch {
    return null;
  }
}

function writeTokens(tokens: OAuthTokens) {
  fs.writeFileSync(TOKENS_PATH, JSON.stringify(tokens, null, 2), 'utf-8');
}

async function getValidAccessToken(): Promise<string | null> {
  const tokens = readTokens();
  if (!tokens) return null;
  if (Date.now() < tokens.expires_at - 60_000) return tokens.access_token;
  if (!tokens.refresh_token) {
    lastGoogleAuthError = 'Phiên Google đã hết hạn (thiếu refresh_token). Vui lòng đăng nhập lại Google.';
    return null;
  }

  const {clientId, clientSecret} = getOAuthConfig();
  if (!clientId || !clientSecret) {
    lastGoogleAuthError = 'Thiếu GOOGLE_CLIENT_ID hoặc GOOGLE_CLIENT_SECRET trong admin/.env.';
    return null;
  }

  try {
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: tokens.refresh_token,
        grant_type: 'refresh_token',
      }),
    });
    if (!resp.ok) {
      let errCode = `HTTP ${resp.status}`;
      let errDesc = '';
      try {
        const j = (await resp.json()) as {error?: string; error_description?: string};
        if (j.error) errCode = j.error;
        if (j.error_description) errDesc = j.error_description;
      } catch {
        // ignore parse failure
      }
      if (errCode === 'invalid_grant') {
        // Clear dead token so UI shows clean disconnected state and prompts fresh sign-in
        if (fs.existsSync(TOKENS_PATH)) fs.unlinkSync(TOKENS_PATH);
        lastGoogleAuthError =
          'Phiên đăng nhập Google đã hết hạn hoặc bị thu hồi (invalid_grant). Bấm "Đăng nhập Google" để kết nối lại.';
      } else {
        lastGoogleAuthError = `Không thể làm mới token Google (${errCode}${errDesc ? `: ${errDesc}` : ''}).`;
      }
      return null;
    }
    const data = (await resp.json()) as {access_token: string; expires_in: number};
    const updated: OAuthTokens = {
      ...tokens,
      access_token: data.access_token,
      expires_at: Date.now() + data.expires_in * 1000,
    };
    writeTokens(updated);
    lastGoogleAuthError = null;
    return updated.access_token;
  } catch (err) {
    lastGoogleAuthError = `Lỗi mạng khi làm mới token Google: ${String(err)}`;
    return null;
  }
}

import {createYoutubeRouter} from './publications';

app.get('/api/auth/google/status', async (_req, res) => {
  const {clientId, clientSecret, redirectUri} = getOAuthConfig();
  const configured = Boolean(clientId && clientSecret);
  const accessToken = await getValidAccessToken();
  const tokens = readTokens();
  const hasUploadScope = Boolean(
    tokens?.scope && (tokens.scope.includes('youtube.upload') || tokens.scope.includes('youtube.force-ssl')),
  );
  res.json({
    configured,
    connected: Boolean(accessToken),
    hasUploadScope,
    redirectUri,
    lastError:
      accessToken || !lastGoogleAuthError
        ? null
        : 'Phiên Google đã hết hạn hoặc kết nối thất bại. Hãy đăng nhập lại.',
  });
});

app.post('/api/auth/google/config', (req, res) => {
  const {clientId, clientSecret} = req.body as {
    clientId?: string;
    clientSecret?: string;
  };
  if (
    [clientId, clientSecret].some(
      (value) => value != null && (typeof value !== 'string' || /[\r\n\0]/.test(value)),
    )
  ) {
    res.status(400).json({error: 'Thông tin Google không hợp lệ.'});
    return;
  }
  const cur = getOAuthConfig();
  const nextClientId = clientId?.trim() || cur.clientId;
  const nextClientSecret = clientSecret?.trim() || cur.clientSecret;

  if (!nextClientId || !nextClientSecret) {
    res.status(400).json({error: 'Cần cả Client ID và Client Secret.'});
    return;
  }
  upsertEnvKeys(ENV_PATH, {
    GOOGLE_CLIENT_ID: nextClientId,
    GOOGLE_CLIENT_SECRET: nextClientSecret,
  });
  dotenv.config({path: ENV_PATH, override: true});
  if (clientId?.trim() && clientId.trim() !== cur.clientId && fs.existsSync(TOKENS_PATH)) {
    fs.unlinkSync(TOKENS_PATH);
  }
  lastGoogleAuthError = null;
  res.json({ok: true});
});

app.get('/api/auth/google/start', (req, res) => {
  const {clientId, clientSecret, redirectUri} = getOAuthConfig();
  const returnTab = String(req.query.returnTab || 'analytics');
  if (!clientId || !clientSecret) {
    lastGoogleAuthError = 'Chưa cấu hình đầy đủ Google Client ID và Client Secret.';
    res.redirect(`${UI_ORIGIN}/?tab=${encodeURIComponent(returnTab)}&oauthError=missing_config`);
    return;
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: returnTab,
    scope: [
      'https://www.googleapis.com/auth/youtube.readonly',
      'https://www.googleapis.com/auth/youtube.upload',
      'https://www.googleapis.com/auth/youtube.force-ssl',
      'https://www.googleapis.com/auth/yt-analytics.readonly',
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/userinfo.email',
    ].join(' '),
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

app.get('/api/auth/google/callback', async (req, res) => {
  const code = String(req.query.code || '');
  const oauthErr = String(req.query.error || '');
  const returnTab = String(req.query.state || 'analytics');

  if (oauthErr) {
    lastGoogleAuthError = 'Google từ chối đăng nhập.';
    res.redirect(`${UI_ORIGIN}/?tab=${encodeURIComponent(returnTab)}&oauthError=${encodeURIComponent(oauthErr)}`);
    return;
  }
  if (!code) {
    lastGoogleAuthError = 'Google không trả về mã xác thực (code).';
    res.redirect(`${UI_ORIGIN}/?tab=${encodeURIComponent(returnTab)}&oauthError=no_code`);
    return;
  }
  const {clientId, clientSecret, redirectUri} = getOAuthConfig();
  try {
    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenResp.ok) {
      lastGoogleAuthError = 'Đổi mã xác thực thất bại. Vui lòng kiểm tra Client Secret và Redirect URI.';
      res.redirect(`${UI_ORIGIN}/?tab=${encodeURIComponent(returnTab)}&oauthError=token_exchange_failed`);
      return;
    }
    const data = (await tokenResp.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
      scope?: string;
    };
    const prev = readTokens();
    writeTokens({
      access_token: data.access_token,
      refresh_token: data.refresh_token || prev?.refresh_token,
      expires_at: Date.now() + data.expires_in * 1000,
      scope: data.scope,
    });
    lastGoogleAuthError = null;
    res.redirect(`${UI_ORIGIN}/?tab=${encodeURIComponent(returnTab)}&connected=1`);
  } catch {
    lastGoogleAuthError = 'Lỗi mạng khi kết nối Google OAuth.';
    res.redirect(`${UI_ORIGIN}/?tab=${encodeURIComponent(returnTab)}&oauthError=network_error`);
  }
});

app.post('/api/auth/google/logout', (_req, res) => {
  if (fs.existsSync(TOKENS_PATH)) fs.unlinkSync(TOKENS_PATH);
  lastGoogleAuthError = null;
  res.json({ok: true});
});

app.use(
  '/api/youtube',
  createYoutubeRouter({
    projects: ()=>[...listProjects(),...explainer.publications()],
    token: getValidAccessToken,
    outDir: path.join(REPO_ROOT, 'out'),
    historyPath: path.join(ADMIN_DIR, 'data', 'publications.json'),
  }),
);

app.get('/api/maps', (_req, res) => {
  const catalogPath = path.join(REPO_ROOT, 'public', 'assets', 'maps', 'catalog.json');
  if (!fs.existsSync(catalogPath)) {
    res.json({maps: []});
    return;
  }
  try {
    res.json(JSON.parse(fs.readFileSync(catalogPath, 'utf8')));
  } catch (e) {
    res.status(500).json({error: e instanceof Error ? e.message : String(e)});
  }
});

app.post('/api/maps/sync', (_req, res) => {
  const scriptPath = path.join(REPO_ROOT, 'scripts', 'convert-roblox-maps.mjs');
  const child = spawn(process.execPath, [scriptPath], {cwd: REPO_ROOT});
  let log = '';
  child.stdout?.on('data', (d: Buffer) => (log += d.toString()));
  child.stderr?.on('data', (d: Buffer) => (log += d.toString()));
  child.on('close', (code: number | null) => {
    if (code !== 0) {
      res.status(500).json({error: log || `convert-roblox-maps exited with ${code}`});
      return;
    }
    const catalogPath = path.join(REPO_ROOT, 'public', 'assets', 'maps', 'catalog.json');
    const data = fs.existsSync(catalogPath) ? JSON.parse(fs.readFileSync(catalogPath, 'utf8')) : {maps: []};
    res.json({ok: true, ...data, log});
  });
});

if (process.env.NODE_ENV !== 'test')
  app.listen(PORT, () => {
    console.log(`[Admin API] Listening on http://localhost:${PORT}`);
  });

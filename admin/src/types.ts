import type {CastRef, CastMap, RoleDef} from '../server/types';
export type {
  StoryBeat,
  StoryShot,
  StoryFile,
  ShotActorPlacement,
  ShotPropPlacement,
  CatalogAttachmentSpec,
  RoleDef,
  HussCastRef,
  ImportedAvatarCastRef,
  CastRef,
  CastMap,
  VoiceProfileConfig,
} from '../server/types';
export type {Run} from '../shared/runs';

export interface CastOption {
  key: string;
  kind: 'huss' | 'imported';
  label: string;
  subtitle: string;
  thumbnailUrl?: string | null;
  ref: CastRef;
}

export interface CharacterLibraryEntry {
  jobId: string;
  robloxId: string;
  name: string;
  username: string | null;
  modelVersion: string | null;
  thumbnailUrl: string | null;
  glbPath: string;
  sourceOrigin: ModelFactoryJob['sourceOrigin'];
  addedAt: string;
  updatedAt: string;
}

export type Artifact = {state: 'current' | 'stale' | 'unknown' | 'missing'; version: string | null};
export interface ProjectSummary {
  legacyTimingVerified?: boolean;
  revision: string;
  artifacts: Record<'audio' | 'thumbnail' | 'video', Artifact>;
  issues: import('../shared/production').Issue[];
  lastRunStatus?: string;
  slug: string;
  title: string;
  idea: string;
  genre?: 'rules_horror' | 'emotional' | 'absurd_law';
  compositionId: string;
  isUniversal?: boolean;
  beatCount: number;
  hasScript: boolean;
  hasAudio: boolean;
  audioUrl: string | null;
  durationSec: number | null;
  durationFrames: number | null;
  hasScene: boolean;
  stills: string[];
  hasThumbnail: boolean;
  thumbnailUrl: string | null;
  thumbnailFileName: string | null;
  hasVideo: boolean;
  videoUrl: string | null;
  videoFileName: string | null;
  needsReview?: boolean;
  reviewReason?: string | null;
  ttsPreset?: 'natural' | 'legacy' | 'viral_shorts';
  roles: RoleDef[];
  castAssignments: CastMap;
  missingRoles: RoleDef[];
  youtube: {
    title: string;
    description: string;
    hashtags: string[];
  };
}

export interface PipelineState {
  runId: string | null;
  activeTitle?: string;
  pending: number;
  cancelling?: boolean;
  activeSlug: string | null;
  activeStep: 'idle' | 'script' | 'tts' | 'thumbnail' | 'still' | 'render' | 'upload';
  autoMode: boolean;
  status: 'idle' | 'running' | 'done' | 'error' | 'cancelled';
  progress: number;
  message: string;
  logs: string[];
  lastStillUrl: string | null;
  lastThumbnailUrl: string | null;
  lastVideoUrl: string | null;
}

export interface GoogleAuthStatus {
  configured: boolean;
  connected: boolean;
  hasUploadScope: boolean;
  redirectUri: string;
  lastError?: string | null;
}

export interface YouTubeVideoItem {
  id: string;
  title: string;
  publishedAt: string;
  status: string;
  thumbnail: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  duration: string;
  url: string;
}

export interface YouTubeOverview {
  mode: 'live' | 'demo';
  channelId?: string;
  period?: {startDate: string; endDate: string; lastDate: string | null; missingDays: number};
  syncedAt?: string;
  videoWarning?: string;
  warning?: string;
  channel: {
    title: string;
    handle: string;
    avatar: string;
    subscriberCount: number | null;
    videoCount: number | null;
    viewCount: number | null;
  };
  kpis: null | {
    views: number;
    watchHours: number;
    likes: number;
    subscribersGained: number;
    subscribersLost: number;
    subscribersNet: number;
    comments: number;
  };
  daily: Array<{
    date: string;
    views: number;
    watchHours: number;
    likes: number;
  }>;
  videos: YouTubeVideoItem[];
}

export type ModelKind = 'user' | 'place' | 'item' | 'bundle';
export type ModelStepStatus = 'pending' | 'running' | 'done' | 'needs_source' | 'error';
export type ModelJobStatus = 'running' | 'needs_source' | 'ready_for_viewer' | 'completed' | 'error';

export interface CraftBodyColors {
  head: string;
  torso: string;
  leftArm: string;
  rightArm: string;
  leftLeg: string;
  rightLeg: string;
}

export interface CraftBodyScale {
  height: number; // 0.70..1.20 (1.0 = 100%)
  width: number; // 0.70..1.20 (1.0 = 100%)
  head: number; // 0.70..1.30 (1.0 = 100%)
  proportions: number; // 0..1 (0%..100%)
  bodyType: number; // 0..1 (0%..100%)
}

export interface CraftSlotItem {
  id: string;
  sourceKind: 'item' | 'bundle';
  robloxId: string;
  outfitId?: string | null;
  name: string;
  assetTypeName: string;
  slot:
    | 'body_parts'
    | 'shirt'
    | 'pants'
    | 'dynamic_head'
    | 'classic_face'
    | 'hair'
    | 'hat'
    | 'face_acc'
    | 'neck'
    | 'shoulder'
    | 'front'
    | 'back'
    | 'waist'
    | 'jacket'
    | 'pants_3d'
    | 'accessory';
  attachBone: 'Head' | 'Torso';
  thumbnailUrl: string | null;
  offset: [number, number, number];
  scale: number;
  rotYDeg: number;
}

export interface ModelFactoryStep {
  id: 'detect' | 'fetch_info' | 'import_model' | 'normalize' | 'load_preview';
  label: string;
  status: ModelStepStatus;
  detail: string;
  progress: number | null;
}

export interface ModelFactoryJob {
  jobId: string;
  createdAt: string;
  updatedAt: string;
  input: string;
  normalizedUrl: string;
  kind: ModelKind;
  status: ModelJobStatus;
  robloxId: string;
  universeId?: string | null;
  username?: string | null;
  name: string;
  description?: string;
  itemCategory?: 'Trang phục' | 'Phụ kiện' | 'Đạo cụ' | null;
  assetTypeName?: string | null;
  bundleType?: string | null;
  outfitId?: string | null;
  creatorName?: string | null;
  priceInRobux?: number | null;
  bundleItems?: Array<{id: number; name: string; type: string; assetType?: number}>;
  avatarType?: string | null;
  modelVersion?: string | null;
  wornAssets?: Array<{id: number; name: string; assetType: string; versionId?: number}>;
  thumbnailUrl: string | null;
  sourceOrigin: 'roblox_3d_exact' | 'roblox_public' | 'uploaded_glb' | 'uploaded_obj' | 'crafted' | null;
  needsSourceReason: string | null;
  errorMessage: string | null;
  glbUrl: string | null;
  glbFileName: string | null;
  glbSizeBytes: number | null;
  hasRigAndAnimations: boolean;
  animationNames: string[];
  viewerStats?: {
    meshCount: number;
    dimensions: [number, number, number];
  } | null;
  steps: ModelFactoryStep[];
  logs: string[];
}

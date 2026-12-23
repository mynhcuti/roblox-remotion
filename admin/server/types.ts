import type {Action, FaceExpression, HandProp} from '../../src/animation/acting';
import type {PoseName} from '../../src/animation/poses';
import type {ScenePropKind} from '../../src/locations/ScenePropsLibrary';

export interface CatalogAttachmentSpec {
  assetId?: string;
  glbPath: string;
  slot?: 'head' | 'back' | 'hand' | 'aura' | 'body';
  scale?: number;
  offset?: [number, number, number];
  rotation?: [number, number, number];
}

export interface ShotActorPlacement {
  role: string;
  spot: [number, number, number];
  moveTo?: [number, number, number];
  facing?: number;
  lookAt?: string | [number, number, number];
  pose?: PoseName;
  clipId?: string;
  face?: FaceExpression;
  eyeStyle?: string;
  hairTint?: string;
  saiyanAura?: string;
  scale?: number;
  prop?: HandProp;
  seated?: boolean;
  amplitude?: number;
  ultraEgoBoots?: boolean;
  ultraEgoAura?: boolean;
  voidFlameAura?: boolean;
  shadowGlowHead?: boolean;
  knightArmorOutfit?: boolean;
  catalogAttachments?: CatalogAttachmentSpec[];
}

export interface ShotPropPlacement {
  kind: ScenePropKind;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  label?: string;
  color?: string;
  assetId?: string;
  glbPath?: string;
}

export interface StoryBeat {
  targetSec?: number;
  actions?: Action[];
  manualActions?: boolean;
  guestAction?: string;
  fx?: 'aura' | 'flash' | 'none';
  id: string;
  scene: string;
  speaker: string;
  text: string;
  sfx?: string;
  sfxDelaySec?: number;
  audioClip?: string;
  voice?: string;
  baseSpeed?: number;
  pitchFactor?: number;
  pitchBoost?: number;
  pauseBeforeSec?: number;
  pauseAfterSec?: number;
  /** Silent/action-only beat duration when text is empty */
  durationSec?: number;
  /** Optional legacy beat-level hints (used only when shots[] is absent) */
  location?: string;
  cameraType?: string;
  showEntity?: boolean;
  flicker?: boolean;
  blackout?: boolean;
}

export interface RoleDef {
  id: string;
  label: string;
}

export interface HussCastRef {
  kind: 'huss';
}

export interface ImportedAvatarCastRef {
  kind: 'imported';
  jobId: string;
  robloxId: string;
  name: string;
  modelVersion?: string | null;
  glbPath: string;
}

export type CastRef = HussCastRef | ImportedAvatarCastRef;
export type CastMap = Record<string, CastRef | null>;

export interface StoryShot {
  id: string;
  startSec: number;
  endSec: number;
  location: string;
  cameraType: string;
  protagonistPose?: string;
  secondaryPose?: string;
  headYawOffset?: number;
  headPitchOffset?: number;
  showEntity?: boolean;
  flicker?: boolean;
  blackout?: boolean;
  fx?: 'aura' | 'flash' | 'none';
  boardTitle?: string;
  focusPropIndex?: number;
  focusRole?: string;
  actors?: ShotActorPlacement[];
  props?: ShotPropPlacement[];
  dutchTiltDeg?: number;
  timeScale?: number;
  videoClipPath?: string;
  snowballThrows?: Array<{
    from: [number, number, number];
    via?: [number, number, number];
    to: [number, number, number];
    atSec: number;
    flightSec?: number;
    arcHeight?: number;
  }>;
  basketballPlays?: Array<{
    kind: 'dribble' | 'shot' | 'dunk';
    spot?: [number, number, number];
    moveTo?: [number, number, number];
    startSec?: number;
    endSec?: number;
    hz?: number;
    from?: [number, number, number];
    rim?: [number, number, number];
    releaseSec?: number;
    flightSec?: number;
    arcHeight?: number;
  }>;
  videoStartSec?: number;
  videoPlaybackRate?: number;
  note?: string;
}

export interface VoiceProfileConfig {
  voice?: string;
  baseSpeed?: number;
  pitchFactor?: number;
}

export interface StoryFile {
  illustrations?: import('../../src/animation/illustrations').Illustration[];
  targetSeconds?: number;
  title: string;
  slug: string;
  series?: string;
  idea?: string;
  genre?: 'rules_horror' | 'emotional' | 'absurd_law';
  ttsPreset?: 'natural' | 'legacy' | 'viral_shorts';
  captionStyle?: 'tense' | 'energetic' | 'viral_red';
  voTempoMult?: number;
  voice?: string;
  baseSpeed?: number;
  pitchSpeedFactor?: number;
  voiceProfiles?: Record<string, VoiceProfileConfig>;
  bgmFile?: string | null;
  roles?: RoleDef[];
  castAssignments?: CastMap;
  fallbackReason?: string;
  needsReview?: boolean;
  reviewReason?: string | null;
  beats: StoryBeat[];
  /** Optional decoupled visual shot timeline (independent of dialogue beats) */
  shots?: StoryShot[];
  youtube?: {
    title: string;
    description: string;
    hashtags: string[];
  };
}

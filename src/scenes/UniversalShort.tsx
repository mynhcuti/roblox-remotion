import {TownCrowd} from '../components/TownCrowd';
import {crowdEvents} from '../animation/crowd';
import {Tomorrow} from './Tomorrow';
import React, {useLayoutEffect, useMemo} from 'react';
import * as THREE from 'three';
import {
  AbsoluteFill,
  Audio,
  OffthreadVideo,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  type CalculateMetadataFunction,
} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {StoryIllustration} from '../components/StoryIllustration';
import {resolveIllustrations,type Illustration} from '../animation/illustrations';
import {useThree} from '@react-three/fiber';
import {RobloxTown, type TownMood} from '../scene/RobloxTown';
import {ExtraWindowExterior, ExtraWindowHallway} from '../locations/ExtraWindowHouse';
import {GoldenDogProp, TimeElevatorEnvironment} from '../locations/TimeElevatorLobby';
import {IndoorLoungeCorner} from '../locations/IndoorLoungeCorner';
import {MayorsVault} from '../locations/MayorsVault';
import {ClassroomSet} from '../locations/ClassroomSet';
import {CozyKitchenSet} from '../locations/CozyKitchenSet';
import {VillageLaneSet} from '../locations/VillageLaneSet';
import {MistForestSet} from '../locations/MistForestSet';
import {TreadmillWorld} from '../locations/TreadmillWorld';
import {BiomeArenaSet} from '../locations/BiomeArenaSet';
import {
  SnowballTownSet,
  SnowballVolleyVFX,
  BasketballPlayVFX,
  type SnowballThrowEvent,
  type BasketballPlayEvent,
} from '../locations/SnowballTownSet';
import {ImportedMapEnvironment, parseMapLocation} from '../locations/ImportedMapEnvironment';
import {SceneProp, type ScenePropKind} from '../locations/ScenePropsLibrary';
import {CastCharacter} from '../components/CastCharacter';
import {CharacterLightRig} from '../components/CharacterLightRig';
import {CombatVFXLayer, type CombatVfxEvent} from '../components/CombatVFX';
import {CoinDropVFX, type CoinDropEvent} from '../components/CoinDropVFX';
import {CombatOverlay, type CombatImpactEvent} from '../components/CombatOverlay';
import {
  inferFaceExpression,
  samplePerformance,
  type Action,
  type FaceExpression,
  type HandProp,
} from '../animation/acting';
import type {EyeStyle} from '../animation/face';
import type {SaiyanAuraPreset} from '../components/SaiyanAura';
import {directStory, depthAt} from '../animation/director';
import {cinematicEase} from '../animation/gsapEasing';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import type {CastMap} from '../assets/catalog';
import type {PoseName} from '../animation/poses';
import {
  computeTheatreStaging,
  evaluateCameraShot,
  glideCameraPose,
  inferBalancedCameraType,
  resolveCameraGrammar,
  type CameraRigPose,
  type CameraShotType,
} from '../camera/playerCamera';

export type UniversalLocationId =
  | 'town_day'
  | 'town_golden'
  | 'town_night'
  | 'town_alert'
  | 'house_exterior_sunset'
  | 'house_exterior_night'
  | 'house_hallway'
  | 'elevator_lobby'
  | 'lounge'
  | 'vault'
  | 'classroom'
  | 'classroom_night'
  | 'cozy_kitchen'
  | 'cozy_kitchen_day'
  | 'village_lane'
  | 'village_lane_night'
  | 'mist_forest'
  | 'treadmill_day'
  | 'treadmill_sunset'
  | 'treadmill_alert'
  | 'treadmill_stopped'
  | 'biome_dojo'
  | 'biome_desert'
  | 'biome_snow'
  | 'biome_grass'
  | 'snow_goldfish_party'
  | 'snow_shed_training'
  | 'snow_championship_court'
  | 'snow_bootcamp_dawn'
  | 'basketball_practice_court'
  | 'basketball_match_court'
  | 'basketball_bootcamp_dawn'
  | `map:${string}`;

export type UniversalCameraType = CameraShotType;

export interface ShotActorPlacement {
  role: string;
  spot: [number, number, number];
  moveTo?: [number, number, number];
  facing?: number;
  lookAt?: string | [number, number, number];
  pose?: PoseName;
  /** Mid-shot pose transitions (e.g. idle -> catch_coin -> shocked right when a coin drops!) */
  poseTimeline?: Array<{atSec: number; pose: PoseName}>;
  clipId?: string;
  clipSpeed?: number;
  face?: FaceExpression;
  /** Mid-shot snappy 1-2 frame cartoon face swaps (like @rotoichoi 4.2s -> 4.6s -> 5.8s!) */
  faceTimeline?: Array<{atSec: number; face: FaceExpression}>;
  eyeStyle?: EyeStyle;
  hairTint?: string;
  saiyanAura?: SaiyanAuraPreset;
  scale?: number;
  prop?: HandProp;
  headPitchOffset?: number;
  seated?: boolean;
  amplitude?: number;
  ultraEgoBoots?: boolean;
  ultraEgoAura?: boolean;
  voidFlameAura?: boolean;
  shadowGlowHead?: boolean;
  knightArmorOutfit?: boolean;
  catalogAttachments?: Array<{
    assetId?: string;
    glbPath: string;
    slot?: 'head' | 'back' | 'hand' | 'aura' | 'body';
    scale?: number;
    offset?: [number, number, number];
    rotation?: [number, number, number];
  }>;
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

export interface UniversalBeatSpec {
  actions?: Action[];
  manualActions?: boolean;
  guestAction?: string;
  fx?: 'aura' | 'flash' | 'none';
  id: string;
  scene: string;
  speaker: string;
  text: string;
  sfx?: string;
  pitchBoost?: number;
  location?: UniversalLocationId;
  cameraType?: UniversalCameraType;
  protagonistPose?: PoseName;
  secondaryPose?: PoseName;
  protagonistClip?: string;
  secondaryClip?: string;
  showEntity?: boolean;
  flicker?: boolean;
  blackout?: boolean;
}

export interface UniversalShotSpec {
  id: string;
  startSec: number;
  endSec: number;
  location: UniversalLocationId;
  cameraType: UniversalCameraType;
  protagonistPose?: PoseName;
  secondaryPose?: PoseName;
  protagonistClip?: string;
  secondaryClip?: string;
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
  /** GoodBloxGoodDream-style 3D combat VFX (slash arcs, shockwave rings, hit sparks, ground crater, void backdrop) */
  combatFx?: CombatVfxEvent[];
  /** Physical 3D gold coin drops with gravity tumble, motion-blur trail & 4-point cartoon star flash */
  coinDrops?: CoinDropEvent[];
  /** Physical 3D flying snowball projectiles, streetlamp ricochets & snowy puff bursts */
  snowballThrows?: SnowballThrowEvent[];
  /** Physical 3D basketball dribbling, high-arc 3-pointers, slam dunks & hoop swishes */
  basketballPlays?: BasketballPlayEvent[];
  /** High-contrast 2D anime silhouette impact frame flashes ('bw' | 'crimson' | 'gold') */
  combatImpacts?: CombatImpactEvent[];
  /** Animated full-screen radial anime speed lines */
  speedLines?: boolean;
  speedLinesColor?: string;
  /** Extra camera shake intensity multiplier (0..2.5) */
  cameraShake?: number;
  /** Optional Dutch tilt override in degrees */
  dutchTiltDeg?: number;
  /** Optional slow-mo / speed-ramp multiplier for shot animations & VFX (e.g. 0.75 or 0.9 like CapCut) */
  timeScale?: number;
  /** Optional native video clip (e.g., recorded from Roblox Studio MCP video_capture under public/) */
  videoClipPath?: string;
  /** Optional start offset in seconds within videoClipPath */
  videoStartSec?: number;
  /** Optional playback rate for videoClipPath (defaults to timeScale or 1) */
  videoPlaybackRate?: number;
  /** Optional wedding arch on TreadmillWorld */
  showWeddingArch?: boolean;
  /** Optional safety pull-tether connecting two roles [pullerRole, sleeperRole] on TreadmillWorld */
  tetherRoles?: [string, string];
}

export interface UniversalStorySpec {
  illustrations?: Illustration[];
  targetSeconds?: number;
  crowd?: boolean;
  title: string;
  slug: string;
  genre?: 'rules_horror' | 'emotional' | 'absurd_law';
  captionStyle?: 'energetic' | 'tense' | 'viral_red';
  idea?: string;
  bgmFile?: string | null;
  roles?: Array<{id: string; label: string}>;
  castAssignments?: CastMap;
  beats: UniversalBeatSpec[];
  /** Optional decoupled visual shot timeline (falls back to beat-driven preset if omitted) */
  shots?: UniversalShotSpec[];
  youtube?: {
    title: string;
    description: string;
    hashtags: string[];
  };
}

export interface UniversalBeatTiming {
  id: string;
  scene: string;
  speaker: string;
  text: string;
  startFrame: number;
  endFrame: number;
}

export interface UniversalCuesSpec {
  durationInFrames: number;
  durationInSeconds: number;
  beatTimings: UniversalBeatTiming[];
  captions: CaptionCue[];
  /** Optional 30fps normalized 0..1 speech RMS envelope for WAV-synced mouth animation */
  speechEnvelope?: number[];
}

export type UniversalShortProps = {
  slug?: string;
  story?: UniversalStorySpec | null;
  cues?: UniversalCuesSpec | null;
  castMap?: CastMap;
  /** Suppress live captions when rendering clean YouTube thumbnails */
  hideCaptions?: boolean;
  /** Optional 2-3 word clean cover headline rendered ONLY on thumbnail stills */
  thumbnailBanner?: string;
  [key: string]: unknown;
};

const CameraController: React.FC<CameraRigPose> = ({pos, lookAt, fov, roll = 0}) => {
  const {camera, gl, scene} = useThree();
  useLayoutEffect(() => {
    camera.position.set(pos[0], pos[1], pos[2]);
    if ('fov' in camera && typeof camera.fov === 'number') {
      (camera as {fov: number}).fov = fov;
    }
    camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    if (Math.abs(roll) > 0.0005) {
      camera.rotateZ(roll);
    }
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
  }, [camera, gl, scene, pos[0], pos[1], pos[2], lookAt[0], lookAt[1], lookAt[2], fov, roll]);
  return null;
};

export const calculateUniversalMetadata: CalculateMetadataFunction<UniversalShortProps> = async ({props}) => {
  const slug = props.slug || 'extra-window';
  if (props.story && props.cues) {
    return {durationInFrames: Math.max(90, props.cues.durationInFrames), props: {...props, slug}};
  }
  try {
    const [storyRes, cuesRes] = await Promise.all([
      fetch(staticFile(`stories/${slug}.json`)),
      fetch(staticFile(`audio/${slug}-cues.json`)),
    ]);
    const fetchedStory = storyRes.ok ? ((await storyRes.json()) as UniversalStorySpec) : null;
    const fetchedCues = cuesRes.ok ? ((await cuesRes.json()) as UniversalCuesSpec) : null;
    const story = fetchedStory ?? props.story ?? null;
    const cues = fetchedCues ?? props.cues ?? null;
    return {
      durationInFrames: Math.max(90, cues?.durationInFrames ?? 900),
      props: {
        ...props,
        slug,
        story,
        cues,
      },
    };
  } catch {
    return {
      durationInFrames: 900,
      props: {...props, slug, story: null, cues: null},
    };
  }
};

function inferLocation(beat: UniversalBeatSpec, genre: string, idx: number, total: number): UniversalLocationId {
  if (beat.location) return beat.location;
  // Stay mostly in 1-2 anchor locations (viral rule: 50-80% cuts stay in the same place instead of random set jumps)
  if (genre === 'rules_horror') {
    if (idx === 0) return 'house_exterior_sunset';
    if (idx >= Math.floor(total * 0.45) && idx < total - 1) return 'house_hallway';
    return 'house_exterior_night';
  }
  if (genre === 'emotional') {
    if (idx === 0) return 'town_golden';
    return 'elevator_lobby';
  }
  if (beat.scene === 'climax' || beat.scene === 'twist') return 'town_alert';
  if (beat.scene === 'finale') return 'town_golden';
  return 'town_day';
}

function inferCameraType(beat: UniversalBeatSpec, idx: number, total: number): UniversalCameraType {
  return inferBalancedCameraType(beat, idx, total);
}

export const UniversalShort: React.FC<UniversalShortProps> = ({
  slug = 'extra-window',
  story,
  cues,
  castMap,
  hideCaptions = false,
  thumbnailBanner,
}) => {
  const frame = useCurrentFrame();
  const {width, height, fps, durationInFrames} = useVideoConfig();

  const beats = story?.beats || [];
  const timings = cues?.beatTimings || [];
  const illustrations=useMemo(()=>resolveIllustrations(timings,story?.illustrations,durationInFrames),[timings,story?.illustrations,durationInFrames]);
  const insert=illustrations.find(s=>s.startFrame<=frame&&frame<s.endFrame);
  const captions = (cues?.captions || []) as CaptionCue[];
  const genre = story?.genre || 'rules_horror';
  const fullCast: CastMap = {...story?.castAssignments, ...castMap};
  const protagonistRef = fullCast.protagonist ?? null;
  const defaultSecondaryRef = fullCast.secondary ?? null;

  const duo = Boolean(
    defaultSecondaryRef ||
      story?.roles?.some((r) => r.id !== 'protagonist') ||
      beats.some((b) => b.speaker !== 'protagonist' && b.speaker !== 'narrator'),
  );
  const {events, shots, tracks} = useMemo(
    () =>
      directStory(
        beats.map((b, i) => ({...b, location: inferLocation(b, genre, i, beats.length)})),
        timings,
        story?.shots ?? [],
        genre,
        fps,
        durationInFrames,
        duo,
        (story?.targetSeconds ?? durationInFrames/fps)>=120,
      ),
    [beats, timings, story?.shots, story?.targetSeconds, genre, fps, durationInFrames, duo],
  );
  const reactions = useMemo(()=>crowdEvents(events),[events]);
  const plaza = story?.crowd ?? genre !== 'rules_horror';
  let beatIdx = 0;
  for (let i = 0; i < events.length; i++) if (frame >= events[i].startFrame) beatIdx = i;
  const activeTiming = events[beatIdx] ?? {startFrame: 0, endFrame: 90};
  const activeBeat: UniversalBeatSpec = beats[beatIdx] || {
    id: 'fallback',
    scene: 'hook',
    speaker: 'narrator',
    text: story?.title || slug,
  };

  // Pick which non-protagonist role occupies the foreground partner slot on this beat
  const isPartner = (sp: string) => sp !== 'protagonist' && sp !== 'narrator' && Boolean(fullCast[sp]);
  let activePartnerRole = 'secondary';
  if (isPartner(activeBeat.speaker)) {
    activePartnerRole = activeBeat.speaker;
  } else {
    let bestDist = Infinity;
    for (let i = 0; i < beats.length; i++) {
      if (beats[i].scene === activeBeat.scene && isPartner(beats[i].speaker)) {
        const d = Math.abs(i - beatIdx);
        if (d < bestDist) {
          bestDist = d;
          activePartnerRole = beats[i].speaker;
        }
      }
    }
  }
  const activeSecondaryRef = fullCast[activePartnerRole] ?? defaultSecondaryRef;
  const activePartnerLabel =
    story?.roles?.find((r) => r.id === activePartnerRole)?.label || `Nhân vật phụ (${activePartnerRole})`;

  // Decoupled shot timeline when story.shots[] is provided; otherwise fallback to legacy beat-driven preset
  const curSec = frame / fps;
  let activeShotIdx = -1;
  if (shots.length > 0) {
    activeShotIdx = shots.findIndex((s) => curSec >= s.startSec && curSec < s.endSec);
    if (activeShotIdx === -1) activeShotIdx = Math.max(0, shots.filter((s) => s.startSec <= curSec).length - 1);
  }
  const activeShot = activeShotIdx >= 0 ? shots[activeShotIdx] : null;
  const poseStartFrame = activeShot ? Math.round(activeShot.startSec * fps) : activeTiming.startFrame;

  const t = activeShot
    ? Math.max(0, Math.min(1, (curSec - activeShot.startSec) / Math.max(0.1, activeShot.endSec - activeShot.startSec)))
    : Math.max(
        0,
        Math.min(1, (frame - activeTiming.startFrame) / Math.max(1, activeTiming.endFrame - activeTiming.startFrame)),
      );

  // Resolve full shot/beat camera grammar once (prevents back-to-back close-ups, fixes jump cuts, enables same-place glides)
  const grammar = useMemo(() => {
    if (shots.length > 0) {
      return resolveCameraGrammar(shots.map((s) => ({location: s.location, cameraType: s.cameraType})));
    }
    return resolveCameraGrammar(
      beats.map((b, i) => ({
        location: inferLocation(b, genre, i, Math.max(1, beats.length)),
        cameraType: inferCameraType(b, i, Math.max(1, beats.length)),
      })),
    );
  }, [shots, beats, genre]);

  const activeGrammarIdx = activeShotIdx >= 0 ? activeShotIdx : beatIdx;
  const location = activeShot?.location || inferLocation(activeBeat, genre, beatIdx, Math.max(1, beats.length));
  const cameraType =
    grammar.resolvedTypes[activeGrammarIdx] ||
    activeShot?.cameraType ||
    inferCameraType(activeBeat, beatIdx, Math.max(1, beats.length));
  const angleBiasDeg = grammar.angleBiasesDeg[activeGrammarIdx] ?? 0;
  const shouldGlide = grammar.shouldGlideFromPrev[activeGrammarIdx] ?? false;

  const isBlackout = activeShot?.blackout ?? Boolean(activeBeat.blackout);
  const showEntity =
    activeShot?.showEntity !== undefined
      ? activeShot.showEntity
      : Boolean(activeBeat.showEntity) || activeBeat.scene === 'twist' || activeBeat.scene === 'finale';
  const flicker =
    activeShot?.flicker !== undefined
      ? activeShot.flicker
      : Boolean(activeBeat.flicker) || activeBeat.scene === 'climax';
  const headYawOffset = activeShot?.headYawOffset ?? 0;
  const headPitchOffset = activeShot?.headPitchOffset ?? 0;

  // 3/4 Theatre Staging (or live Story Blueprint v2 multi-actor coordinates when shot.actors[] is present)
  const staging = computeTheatreStaging(location);
  const shotActors = activeShot?.actors && activeShot.actors.length > 0 ? activeShot.actors : null;
  const resolvedActors = useMemo(() => {
    if (!shotActors) return null;
    const posMap = new Map<string, [number, number, number]>();
    const list = shotActors.map((a) => {
      const moveWeight = a.pose === 'walk' || a.pose === 'run' ? t : cinematicEase(t);
      const pos: [number, number, number] = a.moveTo
        ? [
            a.spot[0] + (a.moveTo[0] - a.spot[0]) * moveWeight,
            a.spot[1] + (a.moveTo[1] - a.spot[1]) * moveWeight,
            a.spot[2] + (a.moveTo[2] - a.spot[2]) * moveWeight,
          ]
        : [a.spot[0], a.spot[1], a.spot[2]];
      posMap.set(a.role, pos);
      return {spec: a, pos};
    });
    return list.map(({spec, pos}) => {
      let targetPoint: [number, number, number] | null = null;
      if (Array.isArray(spec.lookAt)) {
        targetPoint = spec.lookAt;
      } else if (typeof spec.lookAt === 'string' && posMap.has(spec.lookAt)) {
        targetPoint = posMap.get(spec.lookAt)!;
      }
      let yaw = spec.facing ?? 0;
      if (spec.facing === undefined) {
        if (spec.moveTo && (Math.abs(spec.moveTo[0] - spec.spot[0]) > 0.05 || Math.abs(spec.moveTo[2] - spec.spot[2]) > 0.05)) {
          yaw = Math.atan2(spec.moveTo[0] - spec.spot[0], spec.moveTo[2] - spec.spot[2]);
        } else if (targetPoint) {
          const dx = targetPoint[0] - pos[0];
          const dz = targetPoint[2] - pos[2];
          // Theatrical 3/4 cheat (~30° max torso turn) so expressive cartoon faces stay clearly readable on 9:16 mobile!
          yaw = Math.max(-0.52, Math.min(0.52, Math.atan2(dx, dz) * 0.38));
        } else {
          yaw = pos[0] < -0.2 ? 0.35 : pos[0] > 0.2 ? -0.35 : 0;
        }
      }
      let gazeYaw = 0;
      if (targetPoint) {
        const directYaw = Math.atan2(targetPoint[0] - pos[0], targetPoint[2] - pos[2]);
        let diff = directYaw - yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        gazeYaw = Math.max(-0.55, Math.min(0.55, diff * 0.55));
      }
      return {spec, pos, yaw, gazeYaw};
    });
  }, [shotActors, t]);

  if (resolvedActors && resolvedActors.length > 0) {
    const leadActor = resolvedActors.find((a) => a.spec.role === 'protagonist') ?? resolvedActors[0];
    const partnerActor =
      resolvedActors.find((a) => a.spec.role === activeBeat.speaker && a.spec.role !== leadActor.spec.role) ??
      resolvedActors.find((a) => a.spec.role !== leadActor.spec.role) ??
      leadActor;
    staging.protagonistPos = [...leadActor.pos];
    staging.secondaryPos = [...partnerActor.pos];
  }

  const pPos = staging.protagonistPos;
  const sPos = staging.secondaryPos;
  if (!resolvedActors) {
    pPos[2] += depthAt(tracks.protagonist, frame, fps);
    sPos[2] += depthAt(tracks.secondary, frame, fps);
    if (!duo) {
      pPos[0] = 0;
      sPos[0] = 0;
    }
  }

  // Real 3D focus point for prop_hero / prop_insert / coin_impact_low / follow_track / crane_reveal
  let focusPos: [number, number, number] | undefined;
  if (cameraType === 'coin_impact_low' && activeShot?.coinDrops?.length) {
    focusPos = [...activeShot.coinDrops[0].to];
  } else if ((cameraType === 'prop_hero' || cameraType === 'prop_insert') && activeShot?.props?.length) {
    const pIdx = Math.max(0, Math.min(activeShot.props.length - 1, activeShot.focusPropIndex ?? 0));
    const prop = activeShot.props[pIdx];
    focusPos = [prop.position[0], prop.position[1] + 1.5, prop.position[2]];
  } else if (resolvedActors) {
    const focusRole = activeShot?.focusRole || (activeBeat.speaker !== 'narrator' ? activeBeat.speaker : 'protagonist');
    const focused = resolvedActors.find((a) => a.spec.role === focusRole) ?? resolvedActors[0];
    if (focused) focusPos = focused.pos;
  }

  // Subtle decaying impact camera shake when an action/reveal SFX or combat impact fires
  const hasImpactSfx = Boolean(activeBeat.sfx && /bang|slam|crash|boom|thud|punch|hit|shock|whoosh/i.test(activeBeat.sfx));
  const framesIntoBeat = frame - activeTiming.startFrame;
  const shotTimeScale = Math.max(0.2, Math.min(2.0, activeShot?.timeScale ?? 1));
  const shotElapsedSec = ((frame - poseStartFrame) / fps) * shotTimeScale;
  const activeCombatImpactShake = (activeShot?.combatImpacts || []).reduce((mx, imp) => {
    const dt = shotElapsedSec - imp.atSec;
    if (dt >= 0 && dt < 0.42) return Math.max(mx, (1 - dt / 0.42) * 1.85);
    return mx;
  }, 0);
  const sfxShake = hasImpactSfx && framesIntoBeat >= 0 && framesIntoBeat < 10 ? (1 - framesIntoBeat / 10) * 0.85 : 0;
  const impactShake = Math.max(sfxShake, activeCombatImpactShake, activeShot?.cameraShake ?? 0);

  // Evaluate Roblox Player-Camera / Cinematic framing + smooth continuous glide in same location
  let cam: CameraRigPose = evaluateCameraShot(
    cameraType,
    staging,
    location,
    t,
    frame,
    angleBiasDeg,
    focusPos,
    impactShake,
  );
  if (typeof activeShot?.dutchTiltDeg === 'number') {
    cam = {...cam, roll: (activeShot.dutchTiltDeg * Math.PI) / 180};
  }
  const framesSinceShotStart = frame - poseStartFrame;
  const glideFrames = (story?.targetSeconds ?? durationInFrames / fps) >= 120 ? 8 : 16;
  if (shouldGlide && activeGrammarIdx > 0 && framesSinceShotStart >= 0 && framesSinceShotStart < glideFrames) {
    const prevCamTypeResolved = grammar.resolvedTypes[activeGrammarIdx - 1] || cameraType;
    const prevBias = grammar.angleBiasesDeg[activeGrammarIdx - 1] ?? 0;
    const prevCamEnd = evaluateCameraShot(prevCamTypeResolved, staging, location, 1, poseStartFrame, prevBias, focusPos);
    cam = glideCameraPose(prevCamEnd, cam, framesSinceShotStart / glideFrames);
  }

  const primary = samplePerformance(tracks.protagonist, frame, fps);
  const secondary = samplePerformance(tracks.secondary, frame, fps);
  const speaking =
    frame >= activeTiming.startFrame && frame < activeTiming.endFrame && activeBeat.text.trim().length > 0;
  const speechLevel = cues?.speechEnvelope ? cues.speechEnvelope[Math.min(frame, cues.speechEnvelope.length - 1)] : undefined;
  const showEnergyAura = activeShot?.fx === 'aura' || activeBeat.fx === 'aura';

  const townMood: TownMood =
    location === 'town_night'
      ? 'night'
      : location === 'town_alert'
        ? 'alert'
        : location === 'town_golden'
          ? 'golden'
          : 'day';

  const bgmFile =
    story?.bgmFile === undefined && genre !== 'rules_horror' ? 'song/TEMPOREX - Numbers-(147k).mp3' : story?.bgmFile;

  // Dynamic BGM volume with speech auto-ducking (ducks during active lines, swells on suspense holds/finale)
  const baseBgmVolume = ['mimi-window-tomorrow', 'mimi-window-tomorrow-v2'].includes(slug)
    ? frame >= 1080 && frame < 1470
      ? 0.025
      : frame >= 2370 && frame < 3210
        ? 0.06
        : 0.14
    : activeBeat.scene === 'finale'
      ? 0.21
      : activeBeat.scene === 'climax'
        ? 0.18
        : activeBeat.scene === 'twist' || genre === 'rules_horror'
          ? 0.09
          : 0.14;
  const dynamicBgmVolume = speaking ? baseBgmVolume * 0.62 : Math.min(0.26, baseBgmVolume * 1.18);

  return (
    <AbsoluteFill style={{backgroundColor: '#090d16'}}>
      <Audio src={staticFile(`audio/${slug}.wav`)} volume={1.0} />
      {bgmFile && <Audio src={staticFile(bgmFile)} volume={dynamicBgmVolume} loop />}

      {activeShot?.videoClipPath ? (
        <OffthreadVideo
          src={staticFile(activeShot.videoClipPath)}
          startFrom={Math.max(0, Math.round((activeShot.videoStartSec ?? 0) * fps) + Math.max(0, frame - poseStartFrame))}
          playbackRate={activeShot.videoPlaybackRate ?? shotTimeScale}
          muted
          style={{width: '100%', height: '100%', objectFit: 'cover'}}
        />
      ) : insert ? <StoryIllustration span={insert} frame={frame} fps={fps} width={width} height={height}/> : <ThreeCanvas
        width={width}
        height={height}
        shadows
        dpr={1}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: townMood === 'day' ? 1.09 : 1.05,
        }}
      >
        {['mimi-window-tomorrow','mimi-window-tomorrow-v2'].includes(slug) ? <Tomorrow story={story} castMap={castMap} cues={cues}/> : <>
        <CameraController pos={cam.pos} lookAt={cam.lookAt} fov={cam.fov} roll={cam.roll} />
        {!isBlackout && (
          <CharacterLightRig
            targetPos={focusPos ?? pPos}
            camPos={cam.pos}
            mood={
              /classroom|kitchen|lounge|vault|hallway|elevator|apartment/i.test(location)
                ? 'indoor'
                : /night|alert|mist/i.test(location)
                  ? 'night'
                  : /sunset|golden/i.test(location)
                    ? 'sunset'
                    : 'day'
            }
          />
        )}

        {/* Environment Switcher */}
        {(location === 'town_day' ||
          location === 'town_golden' ||
          location === 'town_night' ||
          location === 'town_alert') && (
            <>
              <RobloxTown mood={townMood} plaza={plaza} hideSigns={true} showLawBillboard={false} />
              {plaza && !isBlackout && <TownCrowd seed={story?.slug ?? slug}
                cast={{...fullCast, protagonist: protagonistRef, secondary: activeSecondaryRef}}
                events={reactions} quiet={townMood==='night'||townMood==='alert'||genre==='emotional'} />}
            </>
          )}
        {(location === 'house_exterior_sunset' || location === 'house_exterior_night') && (
          <ExtraWindowExterior
            skyMode={location === 'house_exterior_sunset' ? 'sunset' : 'night'}
            fourthWindowLit={!isBlackout}
            allBlackout={isBlackout}
            showWindowShadow={showEntity}
          />
        )}
        {location === 'house_hallway' && (
          <ExtraWindowHallway
            flickerLight={flicker}
            phoneBuzzing={activeBeat.scene === 'climax'}
            showUpstairsShadow={showEntity}
          />
        )}
        {location === 'elevator_lobby' && (
          <TimeElevatorEnvironment
            doorOpen={activeBeat.scene === 'climax' ? 0.14 : 1}
            activeYear={activeBeat.scene === 'twist' || activeBeat.scene === 'finale' ? '2017' : '2018'}
            apartmentMode={activeBeat.scene === 'twist' || activeBeat.scene === 'finale' ? 'stairwell' : 'empty2018'}
            showMuddyPaw={activeBeat.scene === 'climax' && genre === 'emotional'}
            goldenWarmth={activeBeat.scene === 'finale'}
          />
        )}
        {location === 'lounge' && <IndoorLoungeCorner alertLights={activeBeat.scene === 'climax'} />}
        {location === 'vault' && <MayorsVault />}
        {(location === 'classroom' || location === 'classroom_night') && (
          <ClassroomSet
            boardTitle={activeShot?.boardTitle || story?.title}
            nightMode={location === 'classroom_night'}
          />
        )}
        {(location === 'cozy_kitchen' || location === 'cozy_kitchen_day') && (
          <CozyKitchenSet outsideMood={location === 'cozy_kitchen_day' ? 'day' : 'winter_night'} />
        )}
        {(location === 'village_lane' || location === 'village_lane_night') && (
          <VillageLaneSet skyMode={location === 'village_lane_night' ? 'winter_night' : 'sunset'} />
        )}
        {location === 'mist_forest' && (
          <MistForestSet skyMode="mist_dusk" glowAltar={!isBlackout} />
        )}
        {(location === 'treadmill_day' ||
          location === 'treadmill_sunset' ||
          location === 'treadmill_alert' ||
          location === 'treadmill_stopped') && (
          <TreadmillWorld
            mood={
              location === 'treadmill_alert'
                ? 'alert'
                : location === 'treadmill_sunset'
                  ? 'sunset'
                  : location === 'treadmill_stopped'
                    ? 'stopped'
                    : 'day'
            }
            boardText={activeShot?.boardTitle}
            showWeddingArch={Boolean(activeShot?.showWeddingArch)}
            tetherBetween={
              activeShot?.tetherRoles && resolvedActors
                ? (() => {
                    const a = resolvedActors.find((r) => r.spec.role === activeShot.tetherRoles![0]);
                    const b = resolvedActors.find((r) => r.spec.role === activeShot.tetherRoles![1]);
                    if (!a || !b) return null;
                    return [
                      [a.pos[0], a.pos[1] + 2.3, a.pos[2]],
                      [b.pos[0], b.pos[1] + 1.4, b.pos[2]],
                    ] as [[number, number, number], [number, number, number]];
                  })()
                : null
            }
          />
        )}
        {(location === 'biome_dojo' ||
          location === 'biome_desert' ||
          location === 'biome_snow' ||
          location === 'biome_grass') && (
          <BiomeArenaSet
            biome={
              location === 'biome_dojo'
                ? 'dojo'
                : location === 'biome_desert'
                  ? 'desert'
                  : location === 'biome_snow'
                    ? 'snow'
                    : 'grass'
            }
          />
        )}
        {(location === 'snow_goldfish_party' ||
          location === 'snow_shed_training' ||
          location === 'snow_championship_court' ||
          location === 'snow_bootcamp_dawn' ||
          location === 'basketball_practice_court' ||
          location === 'basketball_match_court' ||
          location === 'basketball_bootcamp_dawn') && (
          <SnowballTownSet mode={location} boardText={activeShot?.boardTitle} />
        )}
        {(() => {
          const customMap = parseMapLocation(location);
          return customMap ? <ImportedMapEnvironment slug={customMap.slug} skyMode={customMap.skyMode} /> : null;
        })()}

        {/* Shot-authored 3D Story Props */}
        {!isBlackout &&
          activeShot?.props?.map((prop, idx) => (
            <SceneProp
              key={`${activeShot.id}-prop-${idx}`}
              kind={prop.kind}
              position={prop.position}
              rotation={prop.rotation}
              scale={prop.scale}
              label={prop.label}
              color={prop.color}
              glbPath={prop.glbPath}
            />
          ))}

        {/* Multi-Actor Blueprint v2 Staging (renders ALL N actors simultaneously with waypoints, seats & eye-lines) */}
        {!isBlackout && resolvedActors ? (
          resolvedActors.map(({spec, pos, yaw, gazeYaw}, idx) => {
            const roleRef = fullCast[spec.role] ?? (spec.role === 'protagonist' ? protagonistRef : defaultSecondaryRef);
            const roleLabel =
              story?.roles?.find((r) => r.id === spec.role)?.label || `Nhân vật (${spec.role})`;
            const isActorSpeaking = speaking && activeBeat.speaker === spec.role;
            let pose = spec.pose ?? (isActorSpeaking ? 'talk' : 'idle');
            let actorPoseStartFrame = poseStartFrame;
            if (spec.poseTimeline?.length) {
              for (const ev of spec.poseTimeline) {
                if (shotElapsedSec >= ev.atSec) {
                  pose = ev.pose;
                  actorPoseStartFrame = poseStartFrame + Math.round(ev.atSec * fps);
                }
              }
            }
            let face = spec.face ?? inferFaceExpression(pose, activeBeat.scene, spec.clipId ?? null);
            if (spec.faceTimeline?.length) {
              for (const ev of spec.faceTimeline) {
                if (shotElapsedSec >= ev.atSec) {
                  face = ev.face;
                  actorPoseStartFrame = Math.max(actorPoseStartFrame, poseStartFrame + Math.round(ev.atSec * fps));
                }
              }
            }
            const isSeated = Boolean(spec.seated || pose === 'sit_desk' || pose === 'sit');
            return (
              <CastCharacter
                key={spec.role}
                roleName={roleLabel}
                castRef={roleRef}
                pose={pose}
                poseStartFrame={actorPoseStartFrame}
                clipId={spec.clipId ?? null}
                clipStartFrame={poseStartFrame}
                clipSpeed={(spec.clipSpeed ?? 1) * shotTimeScale}
                faceExpression={face}
                eyeStyle={spec.eyeStyle}
                hairTint={spec.hairTint}
                saiyanAura={spec.saiyanAura}
                scale={spec.scale ?? 1}
                performance={{
                  prop: spec.prop,
                  speaking: isActorSpeaking,
                  speechLevel: isActorSpeaking ? speechLevel : 0,
                  seated: isSeated,
                }}
                amplitude={spec.amplitude ?? (spec.role === 'protagonist' ? 1 : 0.88)}
                headYawOffset={gazeYaw + (spec.role === 'protagonist' ? headYawOffset : 0)}
                headPitchOffset={(spec.headPitchOffset ?? 0) + (spec.role === 'protagonist' ? headPitchOffset : 0)}
                position={pos}
                rotation={[0, yaw, 0]}
                phaseOffset={idx * 0.37}
                energyAura={showEnergyAura && spec.role === 'protagonist'}
                ultraEgoBoots={Boolean(spec.ultraEgoBoots)}
                ultraEgoAura={Boolean(spec.ultraEgoAura)}
                voidFlameAura={Boolean(spec.voidFlameAura)}
                shadowGlowHead={Boolean(spec.shadowGlowHead)}
                knightArmorOutfit={Boolean(spec.knightArmorOutfit)}
                catalogAttachments={spec.catalogAttachments}
              />
            );
          })
        ) : (
          <>
            {/* Legacy 2-Slot 3/4 Theatre Staging (100% backward compatible with existing stories) */}
            {!isBlackout && (
              <CastCharacter
                roleName="Nhân vật chính (protagonist)"
                castRef={protagonistRef}
                {...primary}
                performance={{
                  ...primary.performance,
                  speaking: speaking && activeBeat.speaker === 'protagonist',
                  speechLevel: speaking && activeBeat.speaker === 'protagonist' ? speechLevel : 0,
                }}
                headYawOffset={primary.headYawOffset + headYawOffset}
                headPitchOffset={primary.headPitchOffset + headPitchOffset}
                position={pPos}
                rotation={staging.protagonistRot}
                energyAura={showEnergyAura}
              />
            )}

            {!isBlackout && duo && cameraType !== 'prop_insert' && cameraType !== 'prop_hero' && (
              <CastCharacter
                key={activePartnerRole}
                roleName={activePartnerLabel}
                castRef={activeSecondaryRef}
                {...secondary}
                performance={{
                  ...secondary.performance,
                  speaking: speaking && activeBeat.speaker === activePartnerRole,
                  speechLevel: speaking && activeBeat.speaker === activePartnerRole ? speechLevel : 0,
                }}
                amplitude={0.82}
                position={sPos}
                rotation={staging.secondaryRot}
                phaseOffset={0.43}
              />
            )}
          </>
        )}

        {/* GoodBloxGoodDream 3D Anime Combat VFX (slash arcs, shockwave rings, hit sparks, craters, void/moon) */}
        <CombatVFXLayer events={activeShot?.combatFx} shotStartFrame={poseStartFrame} />

        {/* @rotoichoi-style 3D Gold Coin Drops (beveled coins, motion trail, damped bounce & 4-point star flash) */}
        {!isBlackout && activeShot?.coinDrops && activeShot.coinDrops.length > 0 && (
          <CoinDropVFX events={activeShot.coinDrops} shotElapsedSec={shotElapsedSec} />
        )}

        {/* 3D Flying Snowball Projectiles, Ricochet Sparks & Snowy Impact Bursts */}
        {!isBlackout && activeShot?.snowballThrows && activeShot.snowballThrows.length > 0 && (
          <SnowballVolleyVFX events={activeShot.snowballThrows} shotStartFrame={poseStartFrame} />
        )}

        {/* 3D Basketball Dribbling, Rainbow 3-Pointers, Slam Dunks & Hoop Net Swishes */}
        {!isBlackout && activeShot?.basketballPlays && activeShot.basketballPlays.length > 0 && (
          <BasketballPlayVFX
            events={activeShot.basketballPlays}
            shotStartFrame={poseStartFrame}
            shotDurationSec={activeShot ? Math.max(0.2, activeShot.endSec - activeShot.startSec) : 2}
          />
        )}

        {/* Optional companion dog in emotional finale */}
        {genre === 'emotional' && activeBeat.scene === 'finale' && location === 'elevator_lobby' && (
          <GoldenDogProp position={[0.1, 0.1, -4.6]} walking={false} muddy={true} />
        )}
        </>}
      </ThreeCanvas>}

      {/* GoodBloxGoodDream 2D Anime Impact Frames (B&W / Crimson / Gold) & Radial Speed Lines */}
      <CombatOverlay
        impacts={activeShot?.combatImpacts}
        speedLines={Boolean(activeShot?.speedLines)}
        speedLinesColor={activeShot?.speedLinesColor}
        shotStartFrame={poseStartFrame}
      />

      {/* Clean captions ONLY — automatically suppressed during thumbnail stills so covers stay clean */}
      {!hideCaptions && (
        <ShortsHUD
          captions={captions}
          style={story?.captionStyle || (genre === 'rules_horror' ? 'tense' : 'energetic')}
        />
      )}
      {hideCaptions && thumbnailBanner && (
        <AbsoluteFill style={{pointerEvents: 'none', justifyContent: 'flex-start', alignItems: 'center', paddingTop: 150}}>
          <span
            style={{
              fontFamily: '"Inter", "Segoe UI", "Arial Black", sans-serif',
              fontSize: 108,
              fontWeight: 900,
              lineHeight: 1.02,
              textAlign: 'center',
              textTransform: 'uppercase',
              padding: '0 44px',
              color: '#FFE135',
              WebkitTextStroke: '18px #000000',
              paintOrder: 'stroke fill',
              textShadow: '0 14px 32px rgba(0, 0, 0, 0.92)',
            }}
          >
            {thumbnailBanner}
          </span>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};


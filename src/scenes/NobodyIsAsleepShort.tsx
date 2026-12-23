import {compileBlocking, samplePerformance, type HandProp} from '../animation/acting';
import React, {useLayoutEffect} from 'react';
import {useThree} from '@react-three/fiber';
import {AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import cuesData from '../data/nobody-is-asleep-cues.json';
import {CastCharacter} from '../components/CastCharacter';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import {RobloxTown} from '../scene/RobloxTown';
import {KiBlastOrb, SilverUiAura} from '../locations/DragonBallRageArena';
import type {CastMap} from '../assets/catalog';
import type {FaceExpression} from '../components/HussCharacter';
import {cinematicEase, impactShake2D} from '../animation/gsapEasing';
import type {PoseName} from '../animation/poses';
import type {BuiltinClipId} from '../animation/keyframeClips';

export const NOBODY_ASLEEP_DURATION = cuesData.durationInFrames;

export const NOBODY_ASLEEP_DEFAULT_CAST: CastMap = {
  huss: {kind: 'huss'},
  mrbeast: {
    kind: 'imported',
    jobId: 'mf-craft-mrbeast',
    robloxId: '2204240',
    name: 'MrBeast',
    modelVersion: 'Craft-R15-mrbeast',
    glbPath: 'assets/imported-avatars/mf-craft-mrbeast/model.glb',
  },
  goku: {
    kind: 'imported',
    jobId: 'mf-craft-1797092904336-3a8179',
    robloxId: '74970727815200',
    name: 'Goku',
    modelVersion: 'Craft-R15-3c530b97',
    glbPath: 'assets/imported-avatars/mf-craft-1797092904336-3a8179/model.glb',
  },
  mimi: {
    kind: 'imported',
    jobId: 'mf-1797091190152-3c2c89',
    robloxId: '8175275955',
    name: 'Mimi',
    modelVersion: 'R15-6043f2de32',
    glbPath: 'assets/imported-avatars/mf-1797091190152-3c2c89/model.glb',
  },
  ulquiorra: {
    kind: 'imported',
    jobId: 'mf-1797091265322-36889c',
    robloxId: '1799329866',
    name: 'Ulquiorra',
    modelVersion: 'R15-df6e83b786',
    glbPath: 'assets/imported-avatars/mf-1797091265322-36889c/model.glb',
  },
};

export interface NobodyIsAsleepProps {
  castMap?: CastMap;
}

type V3 = [number, number, number];
interface ShotSpec {
  start: number;
  end: number;
  camStart: V3;
  camEnd: V3;
  lookStart: V3;
  lookEnd: V3;
  fov: number;
  shakeAmp?: number;
}

// Information-driven shots across 3 Acts (3,699 frames = 123.3s @ 30fps)
const SHOTS: ShotSpec[] = [
  // === ACT 1: MIDNIGHT COLLAPSE & THE SECRET ===
  {start: 0, end: 50, camStart: [1.8, 6.0, 9.4], camEnd: [1.6, 5.6, 8.6], lookStart: [1.8, 2.2, -6], lookEnd: [1.8, 2.0, -6], fov: 78},
  {start: 50, end: 110, camStart: [-0.2, 4.2, 0.2], camEnd: [-0.6, 4.0, -0.4], lookStart: [-1.4, 3.6, -5.4], lookEnd: [-1.4, 3.6, -5.4], fov: 46},
  {start: 110, end: 233, camStart: [7.5, 3.6, 2.6], camEnd: [-5.5, 3.6, 2.6], lookStart: [7.0, 1.6, -6.0], lookEnd: [-4.5, 1.6, -6.0], fov: 58},
  {start: 233, end: 340, camStart: [-1.4, 3.4, 0.6], camEnd: [-0.8, 3.8, 1.0], lookStart: [-1.4, 3.8, -5.4], lookEnd: [-1.4, 4.0, -5.4], fov: 50},
  {start: 340, end: 488, camStart: [3.0, 4.6, 5.8], camEnd: [3.4, 4.4, 5.2], lookStart: [2.6, 2.6, -5.0], lookEnd: [3.2, 2.4, -5.0], fov: 60},
  {start: 488, end: 530, camStart: [-0.2, 4.0, 1.8], camEnd: [0.2, 3.9, 1.4], lookStart: [1.8, 3.8, -3.0], lookEnd: [1.8, 3.8, -3.0], fov: 44},
  {start: 530, end: 624, camStart: [3.0, 5.2, -3.4], camEnd: [3.4, 4.8, -3.8], lookStart: [5.2, 0.9, -8.9], lookEnd: [5.2, 0.9, -8.9], fov: 42},
  {start: 624, end: 655, camStart: [-1.0, 4.0, 2.0], camEnd: [-1.2, 4.0, 1.8], lookStart: [0.8, 3.8, -3.0], lookEnd: [0.6, 3.8, -3.0], fov: 46},
  {start: 655, end: 722, camStart: [3.4, 4.8, -3.8], camEnd: [3.8, 4.5, -4.2], lookStart: [5.2, 0.9, -8.9], lookEnd: [5.2, 0.9, -8.9], fov: 40},
  {start: 722, end: 750, camStart: [-4.4, 4.8, -4.6], camEnd: [-4.6, 4.6, -4.8], lookStart: [-6.6, 0.9, -9.1], lookEnd: [-6.6, 0.9, -9.1], fov: 44},
  {start: 750, end: 780, camStart: [8.4, 4.8, -4.8], camEnd: [8.6, 4.6, -5.0], lookStart: [10.6, 0.9, -9.3], lookEnd: [10.6, 0.9, -9.3], fov: 44},
  {start: 780, end: 874, camStart: [4.0, 3.6, -3.6], camEnd: [2.4, 3.6, -3.8], lookStart: [10.4, 4.2, -10.0], lookEnd: [8.0, 4.2, -10.0], fov: 52},
  {start: 874, end: 956, camStart: [-1.8, 2.8, -2.2], camEnd: [-1.4, 2.8, -2.4], lookStart: [3.5, 3.4, -10.0], lookEnd: [2.0, 3.4, -10.0], fov: 52},
  {start: 956, end: 1098, camStart: [-3.2, 4.6, -3.6], camEnd: [-2.6, 4.2, -4.4], lookStart: [-1.4, 0.9, -8.4], lookEnd: [-1.4, 0.9, -8.4], fov: 46},
  {start: 1098, end: 1208, camStart: [1.6, 4.6, -3.8], camEnd: [1.2, 4.6, -4.2], lookStart: [-1.4, 4.4, -10.0], lookEnd: [-1.4, 4.6, -10.0], fov: 44},
  {start: 1208, end: 1320, camStart: [-0.4, 4.0, -3.8], camEnd: [-0.8, 3.6, -4.4], lookStart: [-1.4, 0.9, -8.5], lookEnd: [-1.4, 0.9, -8.5], fov: 40},

  // === ACT 2: COIN DISTRACTION, 12:05 RULE & RINGING PHONE ===
  // MrBeast flicks gold coin across the crosswalk while Ulquiorra looms (1320..1490)
  {start: 1320, end: 1410, camStart: [2.4, 4.6, -2.8], camEnd: [3.6, 4.0, -3.0], lookStart: [5.0, 1.0, -8.8], lookEnd: [3.4, 1.4, -6.0], fov: 50},
  {start: 1410, end: 1490, camStart: [-2.2, 2.6, 3.8], camEnd: [-4.6, 2.4, 3.2], lookStart: [-4.2, 1.4, -2.0], lookEnd: [-8.2, 0.6, -1.6], fov: 52},
  // Ulquiorra snaps head & stalks off left (1490..1580)
  {start: 1490, end: 1580, camStart: [1.4, 4.4, -3.4], camEnd: [-2.0, 4.4, -3.2], lookStart: [-1.4, 4.3, -10.0], lookEnd: [-5.6, 4.3, -10.0], fov: 46},
  // Huddle behind Town Hall pillars: wide 4-shot (1580..1706)
  {start: 1580, end: 1706, camStart: [0.4, 5.2, 6.2], camEnd: [0.2, 4.8, 5.2], lookStart: [0.2, 3.2, -5.6], lookEnd: [0.2, 3.2, -5.6], fov: 66},
  // MrBeast explains the 12:00-12:05 rule (1706..1845)
  {start: 1706, end: 1845, camStart: [0.6, 4.4, 1.6], camEnd: [1.1, 4.3, 0.8], lookStart: [2.0, 3.9, -5.6], lookEnd: [2.0, 3.9, -5.6], fov: 44},
  // Huss silent reaction -> asks about Goku (1845..2040)
  {start: 1845, end: 2040, camStart: [-0.4, 4.3, 1.4], camEnd: [-0.9, 4.2, 0.8], lookStart: [-1.6, 3.9, -5.4], lookEnd: [-1.6, 3.9, -5.4], fov: 44},
  // Goku shrugs & explains freeze curse (2040..2240)
  {start: 2040, end: 2240, camStart: [-3.4, 4.5, 1.8], camEnd: [-4.0, 4.4, 1.0], lookStart: [-5.2, 4.0, -5.6], lookEnd: [-5.2, 4.0, -5.6], fov: 44},
  // Mimi points up (2240..2312) -> Tilt up onto real Town Hall Clock Tower (2312..2385)
  {start: 2240, end: 2312, camStart: [3.8, 4.4, 1.8], camEnd: [4.2, 4.4, 1.2], lookStart: [5.6, 3.9, -5.6], lookEnd: [5.6, 4.1, -5.6], fov: 44},
  {start: 2312, end: 2385, camStart: [0.0, 6.8, 5.8], camEnd: [0.0, 9.8, 3.2], lookStart: [0.0, 14.5, -14.8], lookEnd: [0.0, 15.8, -14.8], fov: 44},
  // Phone rings loudly in Huss's hand! (2385..2520) -> Mimi panics (2520..2585)
  {start: 2385, end: 2520, camStart: [-0.4, 4.2, 1.6], camEnd: [-1.1, 3.9, 0.4], lookStart: [-1.6, 3.5, -5.4], lookEnd: [-1.6, 3.4, -5.4], fov: 44, shakeAmp: 0.08},
  {start: 2520, end: 2585, camStart: [3.6, 4.4, 1.8], camEnd: [4.0, 4.3, 1.2], lookStart: [5.6, 3.9, -5.6], lookEnd: [5.6, 3.9, -5.6], fov: 44},

  // === ACT 3: CHASE, CLOCK TOWER LOOPHOLE & DAWN FINALE ===
  // Ulquiorra locks on from the left (2585..2675)
  {start: 2585, end: 2675, camStart: [-3.4, 4.2, 3.2], camEnd: [-4.6, 4.1, 2.2], lookStart: [-9.2, 4.0, -2.6], lookEnd: [-7.8, 4.0, -2.6], fov: 46},
  // Huss yells & sprints right across the street (2675..2860)
  {start: 2675, end: 2770, camStart: [-0.6, 4.4, 5.6], camEnd: [1.6, 4.4, 5.6], lookStart: [-0.6, 3.4, -4.4], lookEnd: [2.2, 3.2, -3.0], fov: 56},
  {start: 2770, end: 2860, camStart: [1.4, 3.6, 4.2], camEnd: [2.6, 2.8, 2.6], lookStart: [2.8, 2.4, -2.6], lookEnd: [3.2, 1.2, -2.6], fov: 52, shakeAmp: 0.14},
  // Ulquiorra corners Huss, raising his hand (2860..2995)
  {start: 2860, end: 2995, camStart: [5.2, 2.8, 2.6], camEnd: [4.6, 3.4, 2.0], lookStart: [0.4, 3.6, -2.6], lookEnd: [-0.2, 4.1, -2.6], fov: 50},
  // Goku powers up with SilverUiAura: "You never said anything about the clock!" (2995..3115)
  {start: 2995, end: 3115, camStart: [-3.2, 4.4, 2.4], camEnd: [-4.0, 4.2, 1.2], lookStart: [-5.4, 4.0, -6.2], lookEnd: [-5.4, 4.1, -6.2], fov: 46, shakeAmp: 0.12},
  // Ki Blast rockets up into the Clock Tower bell -> BOOM + Golden Dawn! (3115..3278)
  {start: 3115, end: 3205, camStart: [-2.0, 5.2, 7.6], camEnd: [0.0, 8.2, 6.2], lookStart: [-3.4, 6.2, -8.5], lookEnd: [0.0, 15.6, -14.8], fov: 56},
  {start: 3205, end: 3278, camStart: [0.0, 10.0, 4.8], camEnd: [0.0, 10.4, 5.8], lookStart: [0.0, 15.8, -14.8], lookEnd: [0.0, 15.8, -14.8], fov: 50, shakeAmp: 0.24},
  // Golden Dawn: Ulquiorra sighs & walks off into the alley (3278..3382)
  {start: 3278, end: 3382, camStart: [3.2, 4.4, 3.6], camEnd: [1.0, 4.4, 4.2], lookStart: [-0.4, 3.9, -2.6], lookEnd: [-4.6, 3.9, -2.6], fov: 50},
  // Sunrise celebration wide 4-shot (3382..3558)
  {start: 3382, end: 3558, camStart: [0.4, 5.2, 6.6], camEnd: [-0.2, 4.8, 5.4], lookStart: [0.4, 3.4, -5.6], lookEnd: [0.2, 3.5, -5.6], fov: 66},
  // Huss checks phone & stares at MrBeast (3558..3626)
  {start: 3558, end: 3626, camStart: [-0.2, 4.3, 1.6], camEnd: [-0.7, 4.2, 0.8], lookStart: [-1.4, 3.9, -5.6], lookEnd: [-1.4, 3.9, -5.6], fov: 44},
  // MrBeast awkward punchline: "Uh... pocket dial?" (3626..end)
  {start: 3626, end: 99999, camStart: [1.2, 4.3, 1.4], camEnd: [1.6, 4.2, 0.6], lookStart: [2.6, 3.9, -5.6], lookEnd: [2.6, 3.9, -5.6], fov: 42},
];

const CameraRig: React.FC<{frame: number}> = ({frame}) => {
  const {camera, gl, scene} = useThree();

  useLayoutEffect(() => {
    const shot = SHOTS.find((s) => frame >= s.start && frame < s.end) || SHOTS[SHOTS.length - 1];
    const span = Math.min(shot.end, NOBODY_ASLEEP_DURATION) - shot.start;
    const t = Math.max(0, Math.min(1, (frame - shot.start) / Math.max(1, span)));
    const e = cinematicEase(t);
    const lerp3 = (a: V3, b: V3): V3 => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
    const c = lerp3(shot.camStart, shot.camEnd);
    const l = lerp3(shot.lookStart, shot.lookEnd);

    const impacts: Array<[number, number]> = [
      [2395, 2450], // Phone rings shock
      [2795, 2828], // Huss trip impact
      [3015, 3085], // Goku aura burst
      [3218, 3268], // Ki blast hits Clock Tower bell
    ];
    const hit = impacts.find(([s, en]) => frame >= s && frame <= en);
    if (shot.shakeAmp && hit) {
      const p = (frame - hit[0]) / Math.max(1, hit[1] - hit[0]);
      const [sx, sy] = impactShake2D(p, shot.shakeAmp);
      c[0] += sx;
      c[1] += sy;
    }

    if ('fov' in camera) {
      (camera as {fov: number; updateProjectionMatrix: () => void}).fov = shot.fov;
      (camera as {fov: number; updateProjectionMatrix: () => void}).updateProjectionMatrix();
    }
    camera.position.set(c[0], c[1], c[2]);
    camera.lookAt(l[0], l[1], l[2]);
    camera.updateMatrixWorld();
    gl.render(scene, camera);
  }, [frame, camera, gl, scene]);

  return null;
};

interface ActorBlock {
  prop?: HandProp;
  visible: boolean;
  pos: V3;
  rotY: number;
  pose: PoseName;
  prevPose?: PoseName | null;
  poseStartFrame?: number;
  reactionDelayFrames?: number;
  clipId?: BuiltinClipId | null;
  clipStartFrame?: number;
  clipSpeed?: number;
  faceExpression?: FaceExpression;
}

const clamp01 = (frame: number, a: number, b: number) =>
  interpolate(frame, [a, b], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

function sleeper(frame: number, pos: V3, rotY: number, dropAt: number, face: FaceExpression = 'deadpan'): ActorBlock {
  const down = frame >= dropAt;
  return {
    visible: true,
    pos,
    rotY,
    pose: down ? 'knocked_down' : 'idle',
    prevPose: 'idle',
    poseStartFrame: dropAt,
    clipId: frame >= dropAt && frame < dropAt + 30 ? 'knockback_fall' : null,
    clipStartFrame: dropAt,
    clipSpeed: 1.0,
    faceExpression: face,
  };
}

function blockingAt(frame: number) {
  // === ACT 1 + EARLY ACT 2 COIN DISTRACTION (0..1538) ===
  if (frame < 1538) {
    const mrbeastPeek: FaceExpression = frame >= 470 ? 'scared' : 'deadpan';
    const peeking: FaceExpression = frame >= 700 && frame < 780 ? 'scared' : 'deadpan';

    let hussPos: V3 = [-1.4, 0.2, -5.4];
    let hussRot = 0.3;
    let hussPose: PoseName = 'idle';
    let hussFace: FaceExpression = 'happy';
    let hussClip: BuiltinClipId | null = null;
    let hussClipStart = 0;
    let hussProp: HandProp | undefined;
    let hussPrev: PoseName | null = null;
    let hussPoseStart = 0;

    if (frame < 110) {
      hussPose = frame < 50 ? 'idle' : 'glance_turn';
      hussPrev = 'idle';
      hussPoseStart = 50;
      hussFace = frame < 30 ? 'happy' : 'shocked';
    } else if (frame < 233) {
      hussPose = frame >= 150 && frame < 205 ? 'wave' : 'hesitate';
      hussPrev = 'glance_turn';
      hussPoseStart = 150;
      hussRot = -1.0;
      hussFace = 'focused';
    } else if (frame < 340) {
      hussPose = 'jump_cheer';
      hussClip = frame < 300 ? 'victory_jump' : null;
      hussClipStart = 240;
      hussRot = 0.15;
      hussFace = 'happy';
    } else if (frame < 488) {
      const t = cinematicEase(clamp01(frame, 349, 440));
      hussPos = [-1.4 + 3.2 * t, 0.2, -5.4 + 2.4 * t];
      hussPose = t < 1 ? 'walk' : 'idle';
      hussRot = 1.0;
      hussFace = frame >= 440 ? 'focused' : 'happy';
    } else if (frame < 624) {
      hussPos = [1.8, 0.2, -3.0];
      hussPose = 'hesitate';
      hussRot = 1.5;
      hussFace = 'focused';
    } else if (frame < 800) {
      const t = cinematicEase(clamp01(frame, 624, 648));
      hussPos = [1.8 - 1.2 * t, 0.2, -3.0];
      hussPose = frame < 655 ? 'shocked' : 'hesitate';
      hussPrev = 'hesitate';
      hussPoseStart = 624;
      hussRot = 1.2;
      hussFace = frame < 655 ? 'shocked' : 'scared';
    } else if (frame < 956) {
      const t = cinematicEase(clamp01(frame, 800, 880));
      hussPos = [0.6 - 2.0 * t, 0.2, -3.0 - 2.4 * t];
      hussPose = t < 1 ? 'walk' : 'hesitate';
      hussPrev = 'hesitate';
      hussPoseStart = 880;
      hussRot = -2.45;
      hussFace = 'scared';
    } else {
      hussPos = [-1.4, 0.2, -5.4];
      hussPose = 'knocked_down';
      hussPrev = 'hesitate';
      hussPoseStart = 956;
      hussClip = frame < 986 ? 'knockback_fall' : null;
      hussClipStart = 956;
      hussRot = 0;
      hussFace = 'scared';
      hussProp = frame >= 1214 ? 'phone' : undefined;
    }

    const walkT = cinematicEase(clamp01(frame, 792, 1090));
    const turnT = cinematicEase(clamp01(frame, 1060, 1110));
    const turnLeftT = cinematicEase(clamp01(frame, 1485, 1520));
    const ulquiorra: ActorBlock = {
      visible: frame >= 780,
      pos: [12.0 - 13.4 * walkT, 0.2, -10.0],
      rotY: -1.45 + 1.45 * turnT - 1.35 * turnLeftT,
      pose: walkT < 1 ? 'walk' : frame >= 1485 ? 'glance_turn' : frame >= 1111 ? 'glance_turn' : 'idle',
      prevPose: 'walk',
      poseStartFrame: frame >= 1485 ? 1485 : 1090,
      faceExpression: 'focused',
    };

    return {
      huss: {
        visible: true,
        pos: hussPos,
        rotY: hussRot,
        pose: hussPose,
        prevPose: hussPrev,
        poseStartFrame: hussPoseStart,
        clipId: hussClip,
        clipStartFrame: hussClipStart,
        clipSpeed: 1.0,
        faceExpression: hussFace,
        prop: hussProp,
      },
      mrbeast: sleeper(frame, [5.0, 0.2, -5.8], -0.1, 12, mrbeastPeek),
      goku: sleeper(frame, [-6.6, 0.2, -6.0], 0.1, 8, peeking),
      mimi: sleeper(frame, [10.6, 0.2, -6.2], -0.1, 18, peeking),
      ulquiorra,
    };
  }

  // === ACT 2: HUDDLE BEHIND TOWN HALL PILLARS & PHONE RING (1538..2585) ===
  if (frame < 2585) {
    const leaveT = cinematicEase(clamp01(frame, 1538, 1740));
    const isRinging = frame >= 2385;
    const huss: ActorBlock = {
      visible: true,
      pos: [-1.6, 0.2, -5.4],
      rotY: frame >= 1934 && frame < 2040 ? -0.65 : isRinging ? 0.12 : 0.35,
      pose: isRinging
        ? 'shocked'
        : frame >= 1934 && frame < 2040
          ? 'point'
          : frame >= 1845 && frame < 1934
            ? 'hesitate'
            : 'idle',
      prevPose: 'idle',
      poseStartFrame: isRinging ? 2385 : 1934,
      prop: isRinging ? 'phone' : undefined,
      faceExpression: isRinging ? 'scared' : frame >= 1934 && frame < 2040 ? 'shocked' : 'focused',
    };
    const mrbeast: ActorBlock = {
      visible: true,
      pos: [2.0, 0.2, -5.6],
      rotY: -0.4,
      pose: isRinging ? 'shocked' : frame >= 1706 && frame < 1925 ? 'talk' : 'idle',
      faceExpression: isRinging ? 'scared' : 'focused',
    };
    const goku: ActorBlock = {
      visible: true,
      pos: [-5.2, 0.2, -5.6],
      rotY: 0.45,
      pose: isRinging ? 'shocked' : frame >= 2041 && frame < 2234 ? 'shrug' : 'idle',
      faceExpression: isRinging ? 'scared' : frame >= 2041 && frame < 2234 ? 'deadpan' : 'focused',
    };
    const mimi: ActorBlock = {
      visible: true,
      pos: [5.6, 0.2, -5.6],
      rotY: -0.45,
      pose: frame >= 2520 ? 'shocked' : frame >= 2245 && frame < 2371 ? 'point' : 'hesitate',
      faceExpression: frame >= 2245 ? 'scared' : 'focused',
    };
    const ulquiorra: ActorBlock = {
      visible: frame < 1760,
      pos: [-1.4 - 14.0 * leaveT, 0.2, -10.0],
      rotY: -1.55,
      pose: 'walk',
      faceExpression: 'focused',
    };
    return {huss, mrbeast, goku, mimi, ulquiorra};
  }

  // === ACT 3: CHASE, CLOCK TOWER BLAST & GOLDEN DAWN FINALE (2585..end) ===
  if (frame < 3382) {
    const hussRunT = cinematicEase(clamp01(frame, 2680, 2795));
    const ulqChaseT = cinematicEase(clamp01(frame, 2620, 2860));
    const ulqLeaveT = cinematicEase(clamp01(frame, 3315, 3382));
    const tripped = frame >= 2795;
    const isDawn = frame >= 3235;

    const huss: ActorBlock = {
      visible: true,
      pos: [
        interpolate(hussRunT, [0, 1], [-1.6, 3.2]),
        0.2,
        interpolate(hussRunT, [0, 1], [-5.4, -2.6]),
      ],
      rotY: tripped ? -1.2 : 1.15,
      pose: tripped ? 'knocked_down' : frame >= 2680 ? 'run' : 'shocked',
      prevPose: tripped ? 'run' : 'shocked',
      poseStartFrame: tripped ? 2795 : 2680,
      clipId: frame >= 2795 && frame < 2825 ? 'knockback_fall' : null,
      clipStartFrame: 2795,
      clipSpeed: 1.05,
      faceExpression: isDawn ? 'shocked' : 'scared',
    };

    const ulqX = isDawn
      ? interpolate(ulqLeaveT, [0, 1], [-0.4, -9.5])
      : interpolate(ulqChaseT, [0, 1], [-9.2, -0.4]);
    const ulquiorra: ActorBlock = {
      visible: true,
      pos: [ulqX, 0.2, -2.6],
      rotY: frame >= 3315 ? -1.55 : 1.5,
      pose: frame >= 3315 ? 'walk' : isDawn ? 'shrug' : ulqChaseT < 1 ? 'run' : 'point',
      prevPose: 'run',
      poseStartFrame: frame >= 3315 ? 3315 : 2860,
      faceExpression: isDawn ? 'deadpan' : 'angry',
    };

    const gokuPower = frame >= 3000 && frame < 3230;
    const goku: ActorBlock = {
      visible: true,
      pos: [-5.4, 0.2, -6.2],
      rotY: 0.25,
      pose: isDawn ? 'jump_cheer' : gokuPower ? 'charge_up' : 'hesitate',
      clipId: frame >= 3110 && frame < 3180 ? 'power_burst' : null,
      clipStartFrame: 3110,
      clipSpeed: 1.0,
      faceExpression: isDawn ? 'happy' : gokuPower ? 'angry' : 'focused',
    };

    const mrbeast: ActorBlock = {
      visible: true,
      pos: [2.6, 0.2, -7.2],
      rotY: -0.25,
      pose: isDawn ? 'jump_cheer' : 'hesitate',
      faceExpression: isDawn ? 'happy' : 'scared',
    };

    const mimi: ActorBlock = {
      visible: true,
      pos: [6.4, 0.2, -7.2],
      rotY: -0.35,
      pose: isDawn ? 'jump_cheer' : 'shocked',
      faceExpression: isDawn ? 'happy' : 'scared',
    };

    return {huss, mrbeast, goku, mimi, ulquiorra};
  }

  // === FINALE: SUNRISE CELEBRATION & POCKET-DIAL PUNCHLINE (3382..3699) ===
  const checkCall = frame >= 3525;
  const huss: ActorBlock = {
    visible: true,
    pos: [-1.4, 0.2, -5.6],
    rotY: frame >= 3564 ? 0.85 : 0.15,
    pose: frame >= 3564 ? 'shocked' : checkCall ? 'scroll_phone' : 'jump_cheer',
    clipId: frame >= 3385 && frame < 3455 ? 'victory_jump' : null,
    clipStartFrame: 3385,
    clipSpeed: 1.0,
    prop: checkCall ? 'phone' : undefined,
    faceExpression: frame >= 3564 ? 'shocked' : checkCall ? 'focused' : 'happy',
  };
  const mrbeast: ActorBlock = {
    visible: true,
    pos: [2.6, 0.2, -5.6],
    rotY: frame >= 3564 ? -0.5 : -0.15,
    pose: frame >= 3626 ? 'shrug' : frame >= 3564 ? 'hesitate' : 'jump_cheer',
    faceExpression: frame >= 3626 ? 'deadpan' : 'happy',
  };
  const goku: ActorBlock = {
    visible: true,
    pos: [-5.4, 0.2, -5.6],
    rotY: 0.35,
    pose: frame >= 3558 ? 'idle' : 'jump_cheer',
    faceExpression: 'happy',
  };
  const mimi: ActorBlock = {
    visible: true,
    pos: [6.4, 0.2, -5.6],
    rotY: -0.35,
    pose: frame >= 3558 ? 'idle' : 'jump_cheer',
    faceExpression: 'happy',
  };
  const ulquiorra: ActorBlock = {visible: false, pos: [-14, 0.2, -2.6], rotY: -1.5, pose: 'idle'};
  return {huss, mrbeast, goku, mimi, ulquiorra};
}

const ROLES = ['huss', 'mrbeast', 'goku', 'mimi', 'ulquiorra'] as const;
const tracks = compileBlocking(cuesData.durationInFrames, [...ROLES], blockingAt);

export const NobodyIsAsleepShort: React.FC<NobodyIsAsleepProps> = ({castMap}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const resolvedCast: CastMap = {...NOBODY_ASLEEP_DEFAULT_CAST, ...(castMap || {})};

  const blocks = blockingAt(frame);
  const acting = (role: (typeof ROLES)[number]) => {
    const motion = samplePerformance(tracks[role], frame, 30);
    const speaking = cuesData.beatTimings.some(
      (b) => b.speaker === role && frame >= b.startFrame && frame < b.endFrame,
    );
    return {...motion, performance: {...motion.performance, speaking}};
  };

  const names: Record<(typeof ROLES)[number], string> = {
    huss: 'Huss',
    mrbeast: 'MrBeast',
    goku: 'Goku',
    mimi: 'Mimi',
    ulquiorra: 'Ulquiorra',
  };

  const isDawn = frame >= 3235;
  const townMood = isDawn ? 'golden' : 'night';

  // Gold coin tossed by MrBeast (frames 1395..1485)
  const showCoin = frame >= 1395 && frame <= 1495;
  const coinT = clamp01(frame, 1395, 1465);
  const coinPos: V3 = [
    interpolate(coinT, [0, 1], [4.6, -8.2]),
    0.35 + Math.sin(coinT * Math.PI) * 3.0,
    interpolate(coinT, [0, 1], [-5.2, -1.6]),
  ];

  // Goku's Ki Blast rocketing up into Town Hall Clock Tower bell (frames 3145..3232)
  const showBlast = frame >= 3145 && frame <= 3238;
  const blastT = clamp01(frame, 3145, 3224);
  const blastPos: V3 = [
    interpolate(blastT, [0, 1], [-5.2, 0.0]),
    interpolate(blastT, [0, 1], [4.4, 15.8]),
    interpolate(blastT, [0, 1], [-6.0, -14.6]),
  ];
  const showBellWave = frame >= 3220 && frame <= 3274;
  const bellWaveT = clamp01(frame, 3220, 3274);

  // Phone glow pulse during Act 1 finale (1214..1340) and Act 2 ringing (2385..2585)
  const phonePulse = frame >= 2385 && frame < 2585 ? 5 + Math.sin(frame * 1.1) * 4 : frame >= 1214 && frame < 1340 ? 6 : 0;
  const phoneLightPos: V3 = frame >= 2385 ? [-1.6, 3.6, -4.6] : [-1.4, 1.2, -6.0];

  const gokuAura = frame >= 3000 && frame < 3228 ? 0.95 : 0;
  const fadeOut = clamp01(frame, NOBODY_ASLEEP_DURATION - 22, NOBODY_ASLEEP_DURATION - 2);

  return (
    <AbsoluteFill style={{backgroundColor: '#05070d'}}>
      <Audio src={staticFile('audio/nobody-is-asleep.wav')} volume={1.0} />
      <Audio src={staticFile('song/TEMPOREX - Numbers-(147k).mp3')} volume={0.08} loop />

      <ThreeCanvas width={width} height={height} shadows dpr={1} camera={{position: [0, 5.2, 8], fov: 58}}>
        <CameraRig frame={frame} />
        <RobloxTown mood={townMood} hideSigns={true} showLawBillboard={false} />

        {ROLES.map((role) => {
          const b = blocks[role];
          return b.visible ? (
            <CastCharacter
              key={role}
              roleName={names[role]}
              castRef={resolvedCast[role]}
              {...acting(role)}
              position={b.pos}
              rotation={[0, b.rotY, 0]}
              phaseOffset={role.length * 0.17}
            />
          ) : null;
        })}

        {/* Goku Silver UI Aura during Act 3 Clock Tower shot */}
        {gokuAura > 0 && <SilverUiAura position={blocks.goku.pos} frame={frame} strength={gokuAura} />}

        {/* MrBeast gold coin distraction */}
        {showCoin && (
          <mesh position={coinPos} rotation={[frame * 0.35, frame * 0.25, 0]} castShadow>
            <cylinderGeometry args={[0.28, 0.28, 0.08, 18]} />
            <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={1.1} metalness={0.7} roughness={0.2} />
          </mesh>
        )}

        {/* Goku Ki Blast orb hitting the Clock Tower bell */}
        {showBlast && <KiBlastOrb position={blastPos} radius={0.75 + blastT * 0.45} color="#38bdf8" intensity={3.4} />}
        {showBellWave && (
          <mesh position={[0, 15.8, -14.2]} scale={[1 + bellWaveT * 10, 1 + bellWaveT * 10, 1]}>
            <torusGeometry args={[1.0, 0.2, 12, 32]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#facc15"
              emissiveIntensity={3.5}
              transparent
              opacity={Math.max(0, 1 - bellWaveT)}
            />
          </mesh>
        )}

        {/* Phone screen glow */}
        {phonePulse > 0 && <pointLight position={phoneLightPos} color="#9ad7ff" intensity={phonePulse} distance={6} />}
      </ThreeCanvas>

      <ShortsHUD captions={cuesData.captions as CaptionCue[]} style={isDawn ? 'energetic' : 'tense'} />
      <AbsoluteFill style={{backgroundColor: '#000', opacity: fadeOut, pointerEvents: 'none'}} />
    </AbsoluteFill>
  );
};

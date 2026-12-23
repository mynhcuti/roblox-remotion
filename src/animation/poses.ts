import type {Performance} from './acting';
import {cartoonBounceHeight, tensionTremor} from './gsapEasing';
import {getBuiltinClip, sampleKeyframeClip, type BuiltinClipId} from './keyframeClips';
import {blendVec3Angles, blendVec3Linear, dampedSpringStep, poseToPoseWave, SPRING_PROFILES} from './springMotion';

export type PoseName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'talk'
  | 'wave'
  | 'shocked'
  | 'point'
  | 'sit'
  | 'sit_desk'
  | 'lean_forward'
  | 'hold_two_hands'
  | 'kneel_inspect'
  | 'cower'
  | 'count_up'
  | 'hesitate'
  | 'glance_turn'
  | 'jump_cheer'
  | 'shrug'
  | 'facepalm'
  | 'scroll_phone'
  | 'knocked_down'
  | 'charge_up'
  | 'catch_coin'
  | 'mock_laugh';

export type Vec3Tuple = [number, number, number];

export interface RigPoseState {
  torsoPosOffset: Vec3Tuple;
  torsoRot: Vec3Tuple;
  neckRot: Vec3Tuple;
  leftShoulderRot: Vec3Tuple;
  rightShoulderRot: Vec3Tuple;
  leftHipRot: Vec3Tuple;
  rightHipRot: Vec3Tuple;
  /** Optional explicit R15 elbow/knee bends (radians) from OpenRig Keyframe Clips */
  leftElbowX?: number;
  rightElbowX?: number;
  leftKneeX?: number;
  rightKneeX?: number;
  /** True when clip explicitly drives full-body grounding/airborne motion */
  fromClip?: boolean;
  airborne?: boolean;
}

export interface PoseMotionOptions {
  performance?: Performance;
  phaseOffset?: number;
  /** Previous pose to cross-fade from with damped spring physics */
  prevPose?: PoseName | null;
  /** Frame when the current pose began (enables spring cross-fade & reaction delay) */
  poseStartFrame?: number;
  /** Frames to delay before reacting (e.g. 6 frames on shock; head snaps first, body follows 3 frames later) */
  reactionDelayFrames?: number;
  /** 'bounce' adds pose-to-pose spring overshoot + limb overlap lag; 'smooth' keeps minimal lag */
  motionStyle?: 'bounce' | 'smooth';
  /** Motion amplitude multiplier (e.g. 0.55 for calm background extras) */
  amplitude?: number;
  /** Optional OpenRig-style Keyframe Clip ID (overrides procedural pose while active) */
  clipId?: BuiltinClipId | string | null;
  /** Frame when the clip started playing (defaults to poseStartFrame or 0) */
  clipStartFrame?: number;
  /** Playback speed multiplier for keyframe clips (default 1.0) */
  clipSpeed?: number;
  /** Character leg length in studs for proportional root-motion retargeting (default 2.0) */
  rigLegLength?: number;
}

const REACTIVE_POSES = new Set<PoseName>([
  'shocked',
  'glance_turn',
  'hesitate',
  'facepalm',
  'shrug',
  'cower',
  'lean_forward',
]);

function evaluateSinglePoseAtTime(pose: PoseName, t: number): RigPoseState {
  switch (pose) {
    case 'walk': {
      // Relaxed, grounded Roblox walk cadence (~0.6s/step, ±28° swing like @rotoichoi 13.8s-15.3s)
      const w = t * 5.25;
      const swing = Math.sin(w);
      const strideLift = Math.pow(Math.abs(Math.cos(w)), 1.4) * 0.11;
      return {
        torsoPosOffset: [Math.sin(w) * 0.03, strideLift, 0],
        torsoRot: [0.09, Math.sin(w) * 0.08, Math.sin(w) * 0.025],
        neckRot: [-0.05, -Math.sin(w) * 0.05, 0],
        leftShoulderRot: [-swing * 0.52, 0, 0.08],
        rightShoulderRot: [swing * 0.52, 0, -0.08],
        leftHipRot: [swing * 0.52, 0, 0],
        rightHipRot: [-swing * 0.52, 0, 0],
        leftElbowX: -0.2 - Math.max(0, -swing) * 0.35,
        rightElbowX: -0.2 - Math.max(0, swing) * 0.35,
        leftKneeX: Math.max(0.06, Math.cos(w) * 0.48),
        rightKneeX: Math.max(0.06, -Math.cos(w) * 0.48),
      };
    }

    case 'run': {
      const w = t * 11.5;
      const swing = Math.sin(w);
      const bounce = Math.pow(Math.abs(Math.cos(w)), 1.2) * 0.28;
      return {
        torsoPosOffset: [Math.sin(w) * 0.06, bounce, 0],
        torsoRot: [0.24, Math.sin(w) * 0.16, Math.sin(w) * 0.06],
        neckRot: [-0.2, -Math.sin(w) * 0.09, 0],
        leftShoulderRot: [-swing * 1.15 - 0.15, 0, 0.12],
        rightShoulderRot: [swing * 1.15 - 0.15, 0, -0.12],
        leftHipRot: [swing * 1.12, 0, 0],
        rightHipRot: [-swing * 1.12, 0, 0],
        leftElbowX: -1.05 - Math.max(0, -swing) * 0.35,
        rightElbowX: -1.05 - Math.max(0, swing) * 0.35,
        leftKneeX: Math.max(0.15, Math.cos(w) * 1.15),
        rightKneeX: Math.max(0.15, -Math.cos(w) * 1.15),
      };
    }

    case 'talk': {
      // Pose-to-pose spring gestures with subtle weight shift & asymmetric R15 elbows
      const g1 = poseToPoseWave(t, 1.35, SPRING_PROFILES.arm, 0.22);
      const g2 = poseToPoseWave(t + 0.38, 1.7, SPRING_PROFILES.arm, 0.22);
      const headAccent = poseToPoseWave(t, 1.5, SPRING_PROFILES.head, 0.25);
      const shift = Math.sin(t * 1.3) * 0.045;
      return {
        torsoPosOffset: [shift, Math.sin(t * 2.5) * 0.025, 0],
        torsoRot: [0.03, g1 * 0.09, g2 * 0.03 + shift * 0.4],
        neckRot: [headAccent * 0.1, g1 * 0.15, headAccent * 0.06],
        leftShoulderRot: [-0.46 + g1 * 0.36, 0.12, 0.22 + Math.max(0, g1) * 0.15],
        rightShoulderRot: [-0.62 + g2 * 0.42, -0.14, -0.22 - Math.max(0, g2) * 0.15],
        leftHipRot: [-0.04, 0, 0.04],
        rightHipRot: [0.05, 0, -0.04],
        leftElbowX: -0.58 - Math.max(0, g1) * 0.38,
        rightElbowX: -0.72 - Math.max(0, g2) * 0.42,
        leftKneeX: 0.09,
        rightKneeX: 0.06,
      };
    }

    case 'wave': {
      const wave = poseToPoseWave(t, 0.62, SPRING_PROFILES.snap, 0.2);
      const shift = Math.sin(t * 1.6) * 0.035;
      return {
        torsoPosOffset: [shift, Math.sin(t * 2.4) * 0.03, 0],
        torsoRot: [0.02, 0.09, -0.05 + shift * 0.3],
        neckRot: [-0.03, -0.08, 0.08 + wave * 0.04],
        leftShoulderRot: [-0.14, 0.08, 0.14],
        rightShoulderRot: [-2.05, 0.12, -0.36 + wave * 0.28],
        leftHipRot: [-0.04, 0, 0.04],
        rightHipRot: [0.05, 0, -0.04],
        leftElbowX: -0.34,
        rightElbowX: -0.62 + wave * 0.22,
        leftKneeX: 0.08,
        rightKneeX: 0.1,
      };
    }

    case 'shocked': {
      // Natural startle recoil -> settles into bent-elbow defensive chest/cheek guard with nervous breathing (never a stiff T-pose!)
      const recoil = Math.exp(-t * 3.8);
      const breath = Math.sin(t * 4.6) * 0.03;
      const glance = Math.sin(t * 2.9) * 0.09;
      return {
        torsoPosOffset: [glance * 0.25, -0.06 + recoil * 0.16 + breath, -0.1],
        torsoRot: [-0.12 - recoil * 0.14, glance * 0.5, 0.07 + breath * 0.4],
        neckRot: [-0.08 - recoil * 0.08, -glance * 0.8, -0.06],
        leftShoulderRot: [-1.12 - recoil * 0.45, -0.18, 0.28],
        rightShoulderRot: [-1.18 - recoil * 0.42, 0.18, -0.3],
        leftHipRot: [-0.16, 0, 0.07],
        rightHipRot: [0.1, 0, -0.07],
        leftElbowX: -1.12 + recoil * 0.28,
        rightElbowX: -1.16 + recoil * 0.28,
        leftKneeX: 0.24,
        rightKneeX: 0.2,
      };
    }

    case 'jump_cheer': {
      const hop = cartoonBounceHeight(t * 0.95);
      return {
        torsoPosOffset: [0, hop * 0.68, 0],
        torsoRot: [-0.06 * hop, Math.sin(t * 3.0) * 0.1, 0],
        neckRot: [-0.08 * hop, Math.sin(t * 2.2) * 0.12, 0],
        leftShoulderRot: [-2.25 - hop * 0.25, 0.1, 0.28],
        rightShoulderRot: [-2.25 - hop * 0.25, -0.1, -0.28],
        leftHipRot: [hop * 0.24, 0, 0.06],
        rightHipRot: [-hop * 0.2, 0, -0.06],
        leftElbowX: -0.42 - (1 - hop) * 0.35,
        rightElbowX: -0.42 - (1 - hop) * 0.35,
        leftKneeX: 0.18 + (1 - hop) * 0.34,
        rightKneeX: 0.16 + (1 - hop) * 0.3,
      };
    }

    case 'point': {
      const pulse = poseToPoseWave(t, 1.35, SPRING_PROFILES.arm, 0.22);
      const shift = Math.sin(t * 1.7) * 0.04;
      return {
        torsoPosOffset: [shift, -0.03 + Math.sin(t * 2.4) * 0.025, 0.06],
        torsoRot: [0.08, -0.22 + pulse * 0.05, shift * 0.35],
        neckRot: [-0.05, 0.2 - pulse * 0.04, 0.03],
        leftShoulderRot: [-0.28, 0.12, 0.18],
        rightShoulderRot: [-1.38 + pulse * 0.12, 0.16, -0.12],
        leftHipRot: [-0.12, 0, 0.05],
        rightHipRot: [0.12, 0, -0.05],
        leftElbowX: -0.58,
        rightElbowX: -0.24 + pulse * 0.08,
        leftKneeX: 0.18,
        rightKneeX: 0.12,
      };
    }

    case 'sit': {
      return {
        torsoPosOffset: [0, -1.05, 0],
        torsoRot: [0.04, 0, 0],
        neckRot: [0, poseToPoseWave(t, 3.6, SPRING_PROFILES.head, 0.3) * 0.12, 0],
        leftShoulderRot: [-0.38, 0, 0.12],
        rightShoulderRot: [-0.38, 0, -0.12],
        leftHipRot: [-1.45, 0, 0.08],
        rightHipRot: [-1.45, 0, -0.08],
        leftElbowX: -0.55,
        rightElbowX: -0.55,
        leftKneeX: 1.42,
        rightKneeX: 1.42,
      };
    }

    case 'sit_desk': {
      // Classroom / kitchen table sitting pose: hips rest on y=1.4 chair seat, chest & head clearly above y=2.4 desk
      const g = poseToPoseWave(t, 2.4, SPRING_PROFILES.head, 0.3);
      return {
        torsoPosOffset: [0, -0.52, 0],
        torsoRot: [0.06, g * 0.06, 0],
        neckRot: [0.02, g * 0.16, Math.sin(t * 1.1) * 0.03],
        leftShoulderRot: [-0.72, 0.18, 0.14],
        rightShoulderRot: [-0.78 + Math.sin(t * 2.1) * 0.05, -0.18, -0.14],
        leftHipRot: [-1.42, 0, 0.06],
        rightHipRot: [-1.42, 0, -0.06],
        leftElbowX: -0.78,
        rightElbowX: -0.82,
        leftKneeX: 1.4,
        rightKneeX: 1.4,
      };
    }

    case 'lean_forward': {
      // Curious / teasing / whispering lean toward a prop or another character (Rô Tới Chơi signature!)
      const breath = Math.sin(t * 2.2) * 0.02;
      return {
        torsoPosOffset: [0, -0.08 + breath, 0.22],
        torsoRot: [0.28, 0.06, 0],
        neckRot: [-0.22, -0.06, 0.04],
        leftShoulderRot: [-0.55, 0.14, 0.18],
        rightShoulderRot: [-0.62, -0.14, -0.18],
        leftHipRot: [-0.22, 0, 0.05],
        rightHipRot: [0.16, 0, -0.05],
        leftElbowX: -0.68,
        rightElbowX: -0.74,
        leftKneeX: 0.26,
        rightKneeX: 0.18,
      };
    }

    case 'hold_two_hands': {
      // Cradling an important prop (glowing gem, jar, gift box, camera) in front of chest with both hands
      const sway = Math.sin(t * 1.9) * 0.03;
      return {
        torsoPosOffset: [0, sway * 0.6, 0],
        torsoRot: [0.06, sway, 0],
        neckRot: [0.14, -sway, 0],
        leftShoulderRot: [-0.88, -0.34, -0.12],
        rightShoulderRot: [-0.88, 0.34, 0.12],
        leftHipRot: [-0.04, 0, 0.04],
        rightHipRot: [0.04, 0, -0.04],
        leftElbowX: -0.96,
        rightElbowX: -0.96,
        leftKneeX: 0.08,
        rightKneeX: 0.08,
      };
    }

    case 'kneel_inspect': {
      // Kneeling/crouching low to inspect or mend something on the ground
      const reach = Math.sin(t * 2.0) * 0.05;
      return {
        torsoPosOffset: [0, -0.92, 0.16],
        torsoRot: [0.34, 0, 0],
        neckRot: [0.18, reach, 0],
        leftShoulderRot: [-1.05, -0.14, 0.12],
        rightShoulderRot: [-1.12 + reach, 0.14, -0.12],
        leftHipRot: [-1.18, 0, 0.1],
        rightHipRot: [-0.72, 0, -0.1],
        leftElbowX: -0.45,
        rightElbowX: -0.42,
        leftKneeX: 1.55,
        rightKneeX: 1.32,
      };
    }

    case 'cower': {
      // Defensive recoil/hiding in fear
      const shiver = tensionTremor(t * 3.4, 0.04);
      return {
        torsoPosOffset: [shiver * 0.5, -0.28, -0.12],
        torsoRot: [0.22, 0, shiver * 0.6],
        neckRot: [0.12, shiver * 1.4, 0],
        leftShoulderRot: [-1.55, -0.35, 0.25],
        rightShoulderRot: [-1.55, 0.35, -0.25],
        leftHipRot: [-0.36, 0, 0.08],
        rightHipRot: [-0.36, 0, -0.08],
        leftElbowX: -1.42,
        rightElbowX: -1.42,
        leftKneeX: 0.52,
        rightKneeX: 0.52,
      };
    }

    case 'count_up': {
      // Snappy pose-to-pose upward counting taps with moving hold
      const beatTap = poseToPoseWave(t, 1.15, SPRING_PROFILES.snap, 0.15);
      return {
        torsoPosOffset: [0, Math.sin(t * 1.6) * 0.015, 0],
        torsoRot: [-0.04, 0.05, 0],
        neckRot: [-0.25, beatTap * 0.12, 0],
        leftShoulderRot: [0.06, 0, 0.08],
        rightShoulderRot: [-1.85 + beatTap * 0.14, 0.14, -0.12],
        leftHipRot: [0, 0, 0],
        rightHipRot: [0, 0, 0],
      };
    }

    case 'hesitate': {
      const breath = Math.sin(t * 2.4);
      const shift = Math.sin(t * 1.4) * 0.035;
      return {
        torsoPosOffset: [shift, -0.04 + breath * 0.02, -0.04],
        torsoRot: [-0.05, shift * 0.8, 0.03],
        neckRot: [-0.1, -shift * 1.2, 0.05],
        leftShoulderRot: [-0.34, 0.1, 0.14],
        rightShoulderRot: [-0.48 + breath * 0.05, -0.12, -0.14],
        leftHipRot: [-0.08, 0, 0.04],
        rightHipRot: [0.06, 0, -0.04],
        leftElbowX: -0.62,
        rightElbowX: -0.78,
        leftKneeX: 0.14,
        rightKneeX: 0.12,
      };
    }

    case 'glance_turn': {
      const glance = poseToPoseWave(t, 2.2, SPRING_PROFILES.head, 0.25);
      const shift = Math.sin(t * 1.5) * 0.04;
      return {
        torsoPosOffset: [shift, -0.02 + Math.sin(t * 2.0) * 0.02, 0],
        torsoRot: [0.03, 0.22 + glance * 0.08, shift * 0.3],
        neckRot: [-0.06, 0.36 + glance * 0.12, 0.04],
        leftShoulderRot: [-0.22, 0.08, 0.12],
        rightShoulderRot: [-0.3, -0.08, -0.14],
        leftHipRot: [-0.07, 0, 0.04],
        rightHipRot: [0.08, 0, -0.04],
        leftElbowX: -0.42,
        rightElbowX: -0.52,
        leftKneeX: 0.12,
        rightKneeX: 0.1,
      };
    }

    case 'shrug': {
      // Classic comedic Roblox shrug: elbows bent, palms lifted out, head tilted
      const lift = 0.5 + 0.5 * poseToPoseWave(t, 1.9, SPRING_PROFILES.arm, 0.22);
      return {
        torsoPosOffset: [0, 0.03 * lift, 0],
        torsoRot: [-0.04, Math.sin(t * 1.4) * 0.06, 0.05 * lift],
        neckRot: [-0.05, 0.06, 0.15 * lift],
        leftShoulderRot: [-0.68 - 0.16 * lift, 0.18, 0.44 + 0.12 * lift],
        rightShoulderRot: [-0.68 - 0.16 * lift, -0.18, -0.44 - 0.12 * lift],
        leftHipRot: [-0.06, 0, 0.05],
        rightHipRot: [0.06, 0, -0.05],
        leftElbowX: -0.92 - 0.18 * lift,
        rightElbowX: -0.92 - 0.18 * lift,
        leftKneeX: 0.14,
        rightKneeX: 0.12,
      };
    }

    case 'catch_coin': {
      // Right hand extended forward palm-up catching a falling gold coin, head tilted down watching it!
      const bob = Math.sin(t * 3.2) * 0.035;
      return {
        torsoPosOffset: [0, bob * 0.5, 0],
        torsoRot: [0.12, -0.1, 0],
        neckRot: [0.28, -0.06, 0.04],
        leftShoulderRot: [0.12, 0, 0.18],
        rightShoulderRot: [-1.25 + bob, 0.15, -0.12],
        leftHipRot: [-0.04, 0, 0.04],
        rightHipRot: [0.06, 0, -0.04],
        leftElbowX: -0.25,
        rightElbowX: -0.78,
      };
    }

    case 'mock_laugh': {
      // Leaning back laughing & pointing teasingly (like @rotoichoi 72.0s-72.4s!)
      const chuckle = Math.sin(t * 11.5) * 0.065;
      return {
        torsoPosOffset: [0, Math.abs(chuckle) * 0.45, 0],
        torsoRot: [-0.14 + chuckle * 0.5, -0.16, 0.06],
        neckRot: [-0.12 - chuckle * 0.8, 0.14, 0.08],
        leftShoulderRot: [-0.45 + chuckle, 0.1, 0.25],
        rightShoulderRot: [-1.42 + chuckle * 1.1, 0.22, -0.14],
        leftHipRot: [-0.06, 0, 0.06],
        rightHipRot: [0.08, 0, -0.06],
        leftElbowX: -0.95,
        rightElbowX: -0.22,
      };
    }

    case 'facepalm': {
      // Right hand raised to forehead, slight sigh slump
      const sigh = Math.sin(t * 2.0) * 0.04;
      return {
        torsoPosOffset: [0, -0.04 + sigh * 0.4, 0],
        torsoRot: [0.12 + sigh, -0.06, 0],
        neckRot: [0.22 + sigh, 0.06, -0.08],
        leftShoulderRot: [0.08, 0, 0.12],
        rightShoulderRot: [-2.15, 0.35, 0.28],
        leftHipRot: [0, 0, 0],
        rightHipRot: [0, 0, 0],
      };
    }

    case 'scroll_phone': {
      // Living-town activity pose: looking down at phone with subtle thumb scroll
      const thumb = poseToPoseWave(t, 1.1, SPRING_PROFILES.arm, 0.3);
      return {
        torsoPosOffset: [0, Math.sin(t * 1.9) * 0.015, 0],
        torsoRot: [0.08, 0, 0],
        neckRot: [0.38, Math.sin(t * 0.8) * 0.06, 0],
        leftShoulderRot: [-0.92, -0.22, -0.18],
        rightShoulderRot: [-0.95 + thumb * 0.04, 0.24, 0.16],
        leftHipRot: [0, 0, 0],
        rightHipRot: [0, 0, 0],
      };
    }

    case 'knocked_down': {
      // Flat on back after comedic slapstick hit, slight dazed limb twitch
      const twitch = Math.sin(t * 4.2) * 0.04;
      return {
        torsoPosOffset: [0, -2.35, -0.5],
        torsoRot: [-Math.PI / 2 + 0.08, 0, 0.05],
        neckRot: [0.12, Math.sin(t * 1.5) * 0.14, 0],
        leftShoulderRot: [-0.3 + twitch, 0, 0.55],
        rightShoulderRot: [-0.25 - twitch, 0, -0.62],
        leftHipRot: [0.12, 0, 0.18],
        rightHipRot: [0.08, 0, -0.22],
      };
    }

    case 'charge_up': {
      // Power-up stance: knees bent, fists clenched & trembling, head tilted up
      const tremor = tensionTremor(t * 3.8, 0.055);
      return {
        torsoPosOffset: [tremor * 0.6, -0.18 + Math.abs(tremor) * 0.8, 0],
        torsoRot: [0.16, 0, tremor * 0.4],
        neckRot: [-0.24, tremor * 1.2, 0],
        leftShoulderRot: [-0.65, 0, 0.42 + tremor],
        rightShoulderRot: [-0.65, 0, -0.42 - tremor],
        leftHipRot: [-0.28, 0, 0.14],
        rightHipRot: [-0.28, 0, -0.14],
      };
    }

    case 'idle':
    default: {
      const breath = Math.sin(t * 2.2);
      const shift = Math.sin(t * 1.1) * 0.04;
      const look = poseToPoseWave(t, 3.8, SPRING_PROFILES.head, 0.32);
      return {
        torsoPosOffset: [shift, -0.02 + breath * 0.028, 0],
        torsoRot: [0.02, Math.sin(t * 0.9) * 0.05, shift * 0.35],
        neckRot: [breath * 0.03, look * 0.14, Math.sin(t * 0.7) * 0.035],
        leftShoulderRot: [-0.12 + Math.sin(t * 1.8) * 0.06, 0.05, 0.1 + breath * 0.02],
        rightShoulderRot: [-0.16 - Math.sin(t * 1.8) * 0.06, -0.05, -0.1 - breath * 0.02],
        leftHipRot: [-0.05, 0, 0.035],
        rightHipRot: [0.05, 0, -0.035],
        leftElbowX: -0.28 - breath * 0.03,
        rightElbowX: -0.32 + breath * 0.03,
        leftKneeX: 0.09,
        rightKneeX: 0.08,
      };
    }
  }
}

/** Evaluates a single pose with natural limb overlap lag (torso leads -> head/arms follow). */
function evaluatePoseWithOverlap(pose: PoseName, t: number, applyOverlap: boolean): RigPoseState {
  const base = evaluateSinglePoseAtTime(pose, t);
  if (!applyOverlap || pose === 'sit' || pose === 'knocked_down') {
    return base;
  }

  // Head trails torso by ~1 frame (1/30s); left arm by ~1 frame; right arm by ~1.5 frames (asymmetry)
  const headState = evaluateSinglePoseAtTime(pose, t - 1 / 30);
  const lArmState = evaluateSinglePoseAtTime(pose, t - 1 / 30);
  const rArmState = evaluateSinglePoseAtTime(pose, t - 1 / 20);

  return {
    torsoPosOffset: base.torsoPosOffset,
    torsoRot: base.torsoRot,
    neckRot: headState.neckRot,
    leftShoulderRot: lArmState.leftShoulderRot,
    rightShoulderRot: rArmState.rightShoulderRot,
    leftHipRot: base.leftHipRot,
    rightHipRot: base.rightHipRot,
    leftElbowX: lArmState.leftElbowX,
    rightElbowX: rArmState.rightElbowX,
    leftKneeX: base.leftKneeX,
    rightKneeX: base.rightKneeX,
  };
}

/** Overlay real WAV speech-envelope syllable accents so speaking bodies physically emphasize words! */
function applySpeechBodyAccent(state: RigPoseState, t: number, performance?: Performance): RigPoseState {
  if (!performance?.speaking) return state;
  const lvl = Math.max(0, Math.min(1, performance.speechLevel ?? 0));
  if (lvl < 0.06 || state.airborne) return state;
  const side = Math.sin(t * 6.4);
  return {
    ...state,
    torsoPosOffset: [
      state.torsoPosOffset[0] + side * 0.018 * lvl,
      state.torsoPosOffset[1] + 0.038 * lvl,
      state.torsoPosOffset[2] + 0.025 * lvl,
    ],
    torsoRot: [
      state.torsoRot[0] + 0.055 * lvl,
      state.torsoRot[1] + side * 0.06 * lvl,
      state.torsoRot[2] + side * 0.025 * lvl,
    ],
    neckRot: [
      state.neckRot[0] + 0.085 * lvl,
      state.neckRot[1] - side * 0.05 * lvl,
      state.neckRot[2] + Math.cos(t * 5.2) * 0.035 * lvl,
    ],
    leftShoulderRot: [
      state.leftShoulderRot[0] - 0.14 * lvl * (0.6 + 0.4 * side),
      state.leftShoulderRot[1],
      state.leftShoulderRot[2] + 0.06 * lvl,
    ],
    rightShoulderRot: [
      state.rightShoulderRot[0] - 0.16 * lvl * (0.6 - 0.4 * side),
      state.rightShoulderRot[1],
      state.rightShoulderRot[2] - 0.06 * lvl,
    ],
    leftElbowX: (state.leftElbowX ?? -0.3) - 0.18 * lvl,
    rightElbowX: (state.rightElbowX ?? -0.3) - 0.2 * lvl,
  };
}

function scalePoseAmplitude(p: RigPoseState, amp: number): RigPoseState {
  if (Math.abs(amp - 1) < 1e-3) return p;
  const s3 = (v: Vec3Tuple): Vec3Tuple => [v[0] * amp, v[1] * amp, v[2] * amp];
  return {
    ...p,
    torsoPosOffset: s3(p.torsoPosOffset),
    torsoRot: s3(p.torsoRot),
    neckRot: s3(p.neckRot),
    leftShoulderRot: s3(p.leftShoulderRot),
    rightShoulderRot: s3(p.rightShoulderRot),
    leftHipRot: s3(p.leftHipRot),
    rightHipRot: s3(p.rightHipRot),
  };
}

/**
 * Full motion evaluator with:
 * - Pose-to-pose spring overshoot + moving holds
 * - Natural torso -> head/arm overlap lag
 * - Smooth damped-spring cross-fade between `prevPose` and `pose` (with head-leads-body reaction delay!)
 * - Optional amplitude scaling for calm background extras
 */
export function evaluatePoseWithMotion(
  pose: PoseName,
  frame: number,
  fps: number,
  opts: PoseMotionOptions = {},
): RigPoseState {
  const {performance} = opts;
  const start = performance?.previous
    ? opts.poseStartFrame
    : opts.clipId
      ? (opts.clipStartFrame ?? opts.poseStartFrame)
      : opts.poseStartFrame;
  const previous = performance?.previous;
  const blendFrames = performance?.blendFrames ?? 12;
  if (start !== undefined && (previous || (opts.clipId && opts.prevPose)) && frame < start + blendFrames + 6) {
    const from = evaluatePoseWithMotion(previous?.pose ?? opts.prevPose!, start - 1, fps, {
      phaseOffset: opts.phaseOffset,
      amplitude: opts.amplitude,
      rigLegLength: opts.rigLegLength,
      clipId: previous?.clipId,
      clipStartFrame: previous?.clipOrigin ?? previous?.frame,
      clipSpeed: previous?.speed,
      performance: {loop: previous?.loop ?? false},
    });
    const to = evaluatePoseWithMotion(pose, frame, fps, {
      ...opts,
      prevPose: null,
      performance: {loop: performance?.loop},
    });
    // Use real damped-spring cross-fade with head-leads-body lag instead of flat smoothstep!
    const dt = Math.max(0, (frame - start) / fps);
    const headLeads = REACTIVE_POSES.has(pose);
    const wHead = dampedSpringStep(dt, SPRING_PROFILES.head);
    const wBody = dampedSpringStep(Math.max(0, dt - (headLeads ? 0.08 : 0.02)), SPRING_PROFILES.body);
    const wLArm = dampedSpringStep(Math.max(0, dt - (headLeads ? 0.11 : 0.04)), SPRING_PROFILES.arm);
    const wRArm = dampedSpringStep(Math.max(0, dt - (headLeads ? 0.13 : 0.05)), SPRING_PROFILES.arm);
    const wLeg = dampedSpringStep(Math.max(0, dt - (headLeads ? 0.06 : 0.01)), SPRING_PROFILES.leg);
    const bend = (a: number | undefined, b: number | undefined, w: number) => (a ?? 0) * (1 - w) + (b ?? 0) * w;
    return {
      ...to,
      torsoPosOffset: blendVec3Linear(from.torsoPosOffset, to.torsoPosOffset, wBody),
      torsoRot: blendVec3Angles(from.torsoRot, to.torsoRot, wBody),
      neckRot: blendVec3Angles(from.neckRot, to.neckRot, wHead),
      leftShoulderRot: blendVec3Angles(from.leftShoulderRot, to.leftShoulderRot, wLArm),
      rightShoulderRot: blendVec3Angles(from.rightShoulderRot, to.rightShoulderRot, wRArm),
      leftHipRot: blendVec3Angles(from.leftHipRot, to.leftHipRot, wLeg),
      rightHipRot: blendVec3Angles(from.rightHipRot, to.rightHipRot, wLeg),
      leftElbowX: bend(from.leftElbowX, to.leftElbowX, wLArm),
      rightElbowX: bend(from.rightElbowX, to.rightElbowX, wRArm),
      leftKneeX: bend(from.leftKneeX, to.leftKneeX, wLeg),
      rightKneeX: bend(from.rightKneeX, to.rightKneeX, wLeg),
    };
  }
  const {
    phaseOffset = 0,
    prevPose = null,
    poseStartFrame,
    reactionDelayFrames = 0,
    motionStyle = 'bounce',
    amplitude = 1,
    clipId = null,
    clipStartFrame,
    clipSpeed = 1,
    rigLegLength = 2.0,
  } = opts;

  // OpenRig Keyframe Clip playback (overrides procedural loop cleanly for R6 & R15)
  const clip = getBuiltinClip(clipId);
  if (clip) {
    const startF = clipStartFrame ?? poseStartFrame ?? 0;
    const localSec = Math.max(0, ((frame - startF) / fps) * clipSpeed);
    const sampled = sampleKeyframeClip(
      performance?.loop === false ? {...clip, loop: false} : clip,
      localSec,
      rigLegLength,
    );
    return applySpeechBodyAccent(
      {
        torsoPosOffset: sampled.torsoPosOffset,
        torsoRot: sampled.torsoRot,
        neckRot: sampled.neckRot,
        leftShoulderRot: sampled.leftShoulderRot,
        rightShoulderRot: sampled.rightShoulderRot,
        leftHipRot: sampled.leftHipRot,
        rightHipRot: sampled.rightHipRot,
        leftElbowX: sampled.leftElbowX,
        rightElbowX: sampled.rightElbowX,
        leftKneeX: sampled.leftKneeX,
        rightKneeX: sampled.rightKneeX,
        fromClip: true,
        airborne: sampled.airborne,
      },
      frame / fps + phaseOffset,
      performance,
    );
  }

  const t = frame / fps + phaseOffset;
  const applyOverlap = motionStyle === 'bounce';
  const target = evaluatePoseWithOverlap(pose, t, applyOverlap);

  if (previous || !prevPose || prevPose === pose || poseStartFrame === undefined) {
    return applySpeechBodyAccent(scalePoseAmplitude(target, amplitude), t, performance);
  }

  const elapsedSec = (frame - poseStartFrame) / fps;
  const delaySec = Math.max(0, reactionDelayFrames) / fps;
  // Once settled (> 0.65s after delay), skip blending work completely
  if (elapsedSec > delaySec + 0.65) {
    return applySpeechBodyAccent(scalePoseAmplitude(target, amplitude), t, performance);
  }

  const prev = evaluatePoseWithOverlap(prevPose, t, applyOverlap);
  if (elapsedSec <= delaySec) {
    return applySpeechBodyAccent(scalePoseAmplitude(prev, amplitude), t, performance);
  }

  const dt = elapsedSec - delaySec;
  const headLeads = REACTIVE_POSES.has(pose);
  // On reactive poses (shock/glance/hesitate): head snaps first, torso follows 3 frames (0.10s) later!
  const wHead = dampedSpringStep(dt, SPRING_PROFILES.head);
  const wBody = dampedSpringStep(Math.max(0, dt - (headLeads ? 0.1 : 0)), SPRING_PROFILES.body);
  const wLArm = dampedSpringStep(Math.max(0, dt - (headLeads ? 0.12 : 1 / 30)), SPRING_PROFILES.arm);
  const wRArm = dampedSpringStep(Math.max(0, dt - (headLeads ? 0.14 : 1 / 20)), SPRING_PROFILES.arm);
  const wLeg = dampedSpringStep(Math.max(0, dt - (headLeads ? 0.08 : 0)), SPRING_PROFILES.leg);
  const bendJoint = (a: number | undefined, b: number | undefined, def: number, w: number) =>
    (a ?? def) * (1 - w) + (b ?? def) * w;

  const blended: RigPoseState = {
    torsoPosOffset: blendVec3Linear(prev.torsoPosOffset, target.torsoPosOffset, wBody),
    torsoRot: blendVec3Angles(prev.torsoRot, target.torsoRot, wBody),
    neckRot: blendVec3Angles(prev.neckRot, target.neckRot, wHead),
    leftShoulderRot: blendVec3Angles(prev.leftShoulderRot, target.leftShoulderRot, wLArm),
    rightShoulderRot: blendVec3Angles(prev.rightShoulderRot, target.rightShoulderRot, wRArm),
    leftHipRot: blendVec3Angles(prev.leftHipRot, target.leftHipRot, wLeg),
    rightHipRot: blendVec3Angles(prev.rightHipRot, target.rightHipRot, wLeg),
    leftElbowX: bendJoint(prev.leftElbowX, target.leftElbowX, -0.28, wLArm),
    rightElbowX: bendJoint(prev.rightElbowX, target.rightElbowX, -0.28, wRArm),
    leftKneeX: bendJoint(prev.leftKneeX, target.leftKneeX, 0.08, wLeg),
    rightKneeX: bendJoint(prev.rightKneeX, target.rightKneeX, 0.08, wLeg),
  };

  return applySpeechBodyAccent(scalePoseAmplitude(blended, amplitude), t, performance);
}

/**
 * Backward-compatible entry point used by all existing scenes.
 * Automatically benefits from pose-to-pose spring curves and limb overlap lag.
 */
export function evaluatePose(pose: PoseName, frame: number, fps: number, phaseOffset = 0): RigPoseState {
  return evaluatePoseWithMotion(pose, frame, fps, {phaseOffset});
}

/**
 * Auto-grounding vertical compensation for standing/walking/running poses.
 * Keeps soles resting cleanly on y = 0 when legs swing forward/back (prevents floor clipping/floating).
 */
export function computeAutoGroundDeltaY(pose: PoseName, state: RigPoseState, legLength = 2.0): number {
  if (
    state.fromClip ||
    state.airborne ||
    pose === 'sit' ||
    pose === 'sit_desk' ||
    pose === 'kneel_inspect' ||
    pose === 'knocked_down' ||
    pose === 'jump_cheer'
  ) {
    return 0;
  }
  const lDrop = legLength * Math.cos(Math.min(1.2, Math.abs(state.leftHipRot[0])));
  const rDrop = legLength * Math.cos(Math.min(1.2, Math.abs(state.rightHipRot[0])));
  const lowestFootDrop = Math.max(lDrop, rDrop);
  // Subtle compensation so angled stance stays planted on floor without double-bouncing
  return Math.max(-0.25, Math.min(0.25, (lowestFootDrop - legLength) * 0.45));
}

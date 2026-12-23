/**
 * OpenRig-Style Reusable Roblox Keyframe Clip Engine (R15 & R6).
 *
 * Inspired by hildlabs/openrig-studio (`docs/how-it-works.md`, `src/core/anim.js`):
 * - Per-joint sparse keyframe tracks (angles authored in degrees for clarity)
 * - Roblox CubicV2 easing (`In`, `Out`, `InOut`, `Linear`, `Constant`) + automatic pass-through motion flow
 * - Full >180° unwrapped spin support (e.g. 360° backflip without shortest-path flip glitches)
 * - Proportion-aware root motion retargeting (`rigLegLength / 2.0`) + automatic grounding when `contact !== 'air'`
 * - Built-in technical validator (`validateKeyframeClip`) catching >1600°/s joint snaps and floor sinking
 *
 * Zero dependencies — shared cleanly between Remotion 3D renders (`src/`) and Admin 3D Viewer (`admin/`).
 */

import {COMBAT_KEYFRAME_CLIPS} from './combatClips';

export type KeyframeEase = 'InOut' | 'Out' | 'In' | 'Linear' | 'Constant';
export type Vec3Deg = [number, number, number];
export type Vec3Rad = [number, number, number];

export interface ClipKeyframe {
  /** Time in seconds from clip start */
  t: number;
  /** Roblox CubicV2 easing style for the segment starting at this keyframe */
  ease?: KeyframeEase;
  /** 'air' disables automatic ground clamping (jumps, flips, knockbacks) */
  contact?: 'ground' | 'air';
  /** Torso translation offset in studs (for default R6/R15 legLength=2.0; auto-retargeted on scaled rigs) */
  torsoPos?: [number, number, number];
  /** Euler rotations in degrees (X = pitch, Y = yaw, Z = roll) */
  torsoRot?: Vec3Deg;
  neckRot?: Vec3Deg;
  leftShoulderRot?: Vec3Deg;
  rightShoulderRot?: Vec3Deg;
  /** R15 elbow hinge bend in degrees (negative flexes forearm forward/up) */
  leftElbowX?: number;
  rightElbowX?: number;
  leftHipRot?: Vec3Deg;
  rightHipRot?: Vec3Deg;
  /** R15 knee hinge bend in degrees (positive flexes lower leg back) */
  leftKneeX?: number;
  rightKneeX?: number;
}

export interface KeyframeClip {
  id: string;
  name: string;
  labelVi: string;
  loop: boolean;
  durationSec: number;
  keyframes: ClipKeyframe[];
}

export interface SampledClipPose {
  torsoPosOffset: [number, number, number];
  torsoRot: Vec3Rad;
  neckRot: Vec3Rad;
  leftShoulderRot: Vec3Rad;
  rightShoulderRot: Vec3Rad;
  leftElbowX: number;
  rightElbowX: number;
  leftHipRot: Vec3Rad;
  rightHipRot: Vec3Rad;
  leftKneeX: number;
  rightKneeX: number;
  airborne: boolean;
}

export interface ClipValidationFinding {
  code: 'joint_snap' | 'floor_sink' | 'empty_clip';
  timeSec: number;
  joint: string;
  message: string;
}

const DEG2RAD = Math.PI / 180;
const ZERO3: Vec3Deg = [0, 0, 0];

/** Roblox CubicV2 easing formula (`docs/how-it-works.md`). */
function evalCubicV2(a: number, ease: KeyframeEase): number {
  const t = Math.max(0, Math.min(1, a));
  switch (ease) {
    case 'Constant':
      return t >= 1 ? 1 : 0;
    case 'Linear':
      return t;
    case 'In':
      return t * t * t;
    case 'Out':
      return 1 - Math.pow(1 - t, 3);
    case 'InOut':
    default:
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
}

/**
 * OpenRig Motion Flow adjustment: if a track passes monotonically through keyframe `i`,
 * avoid stopping to zero velocity at `i` by upgrading `InOut` to `In` / `Linear` / `Out`.
 */
function resolvePassThroughEase(
  values: number[],
  idx: number,
  declared: KeyframeEase,
): KeyframeEase {
  if (declared !== 'InOut' || values.length < 3) return declared;
  const cur = values[idx];
  const next = values[idx + 1];
  const prev = idx > 0 ? values[idx - 1] : cur;
  const after = idx + 2 < values.length ? values[idx + 2] : next;

  const passingStart = idx > 0 && (cur - prev) * (next - cur) > 1e-4;
  const passingEnd = idx + 2 < values.length && (next - cur) * (after - next) > 1e-4;

  if (passingStart && passingEnd) return 'Linear';
  if (passingStart) return 'Out';
  if (passingEnd) return 'In';
  return declared;
}

function sampleScalarTrack(
  keys: Array<{t: number; v: number; ease: KeyframeEase}>,
  timeSec: number,
): number {
  if (keys.length === 0) return 0;
  if (keys.length === 1 || timeSec <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (timeSec >= last.t) return last.v;

  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].t < timeSec) i++;
  const k0 = keys[i];
  const k1 = keys[i + 1];
  const span = Math.max(1e-5, k1.t - k0.t);
  const rawA = (timeSec - k0.t) / span;
  const flowEase = resolvePassThroughEase(
    keys.map((k) => k.v),
    i,
    k0.ease,
  );
  const w = evalCubicV2(rawA, flowEase);
  return k0.v + (k1.v - k0.v) * w;
}

function sampleVec3Track(
  keyframes: ClipKeyframe[],
  pick: (k: ClipKeyframe) => Vec3Deg | undefined,
  timeSec: number,
): [number, number, number] {
  const xKeys: Array<{t: number; v: number; ease: KeyframeEase}> = [];
  const yKeys: Array<{t: number; v: number; ease: KeyframeEase}> = [];
  const zKeys: Array<{t: number; v: number; ease: KeyframeEase}> = [];

  for (const kf of keyframes) {
    const val = pick(kf);
    if (!val) continue;
    const ease = kf.ease || 'InOut';
    xKeys.push({t: kf.t, v: val[0], ease});
    yKeys.push({t: kf.t, v: val[1], ease});
    zKeys.push({t: kf.t, v: val[2], ease});
  }

  if (xKeys.length === 0) return [0, 0, 0];
  return [
    sampleScalarTrack(xKeys, timeSec),
    sampleScalarTrack(yKeys, timeSec),
    sampleScalarTrack(zKeys, timeSec),
  ];
}

function sampleNumberTrack(
  keyframes: ClipKeyframe[],
  pick: (k: ClipKeyframe) => number | undefined,
  timeSec: number,
): number {
  const keys: Array<{t: number; v: number; ease: KeyframeEase}> = [];
  for (const kf of keyframes) {
    const val = pick(kf);
    if (val === undefined) continue;
    keys.push({t: kf.t, v: val, ease: kf.ease || 'InOut'});
  }
  return sampleScalarTrack(keys, timeSec);
}

/**
 * Samples an OpenRig-style KeyframeClip at `localSec`, automatically retargeting root motion
 * to `rigLegLength` (default R6/R15 = 2.0 studs) and enforcing floor contact when grounded.
 */
export function sampleKeyframeClip(
  clip: KeyframeClip,
  localSec: number,
  rigLegLength = 2.0,
): SampledClipPose {
  const dur = Math.max(0.05, clip.durationSec);
  const t = clip.loop ? ((localSec % dur) + dur) % dur : Math.max(0, Math.min(dur, localSec));
  const kfs = clip.keyframes;

  // Determine whether character is airborne at time `t`
  let activeIdx = 0;
  for (let i = 0; i < kfs.length; i++) {
    if (kfs[i].t <= t) activeIdx = i;
  }
  const airborne = kfs[activeIdx]?.contact === 'air';

  const rawPos = sampleVec3Track(kfs, (k) => k.torsoPos, t);
  const hipScale = Math.max(0.65, Math.min(1.5, rigLegLength / 2.0));
  const torsoRotDeg = sampleVec3Track(kfs, (k) => k.torsoRot, t);
  const neckRotDeg = sampleVec3Track(kfs, (k) => k.neckRot, t);
  const lShDeg = sampleVec3Track(kfs, (k) => k.leftShoulderRot, t);
  const rShDeg = sampleVec3Track(kfs, (k) => k.rightShoulderRot, t);
  const lHipDeg = sampleVec3Track(kfs, (k) => k.leftHipRot, t);
  const rHipDeg = sampleVec3Track(kfs, (k) => k.rightHipRot, t);

  const lElbowDeg = sampleNumberTrack(kfs, (k) => k.leftElbowX, t);
  const rElbowDeg = sampleNumberTrack(kfs, (k) => k.rightElbowX, t);
  const lKneeDeg = sampleNumberTrack(kfs, (k) => k.leftKneeX, t);
  const rKneeDeg = sampleNumberTrack(kfs, (k) => k.rightKneeX, t);

  const torsoPosOffset: [number, number, number] = [
    rawPos[0] * hipScale,
    rawPos[1] * hipScale,
    rawPos[2] * hipScale,
  ];

  // Auto-grounding clamp on non-airborne, non-knockback upright frames so soles never sink under floor
  if (!airborne && Math.abs(torsoRotDeg[0]) < 65) {
    const maxBend = Math.max(Math.abs(lHipDeg[0]), Math.abs(rHipDeg[0]));
    const minStandingY = -rigLegLength * (1 - Math.cos(Math.min(70, maxBend) * DEG2RAD)) - 0.15;
    if (torsoPosOffset[1] < minStandingY) {
      torsoPosOffset[1] = minStandingY;
    }
  }

  return {
    torsoPosOffset,
    torsoRot: [torsoRotDeg[0] * DEG2RAD, torsoRotDeg[1] * DEG2RAD, torsoRotDeg[2] * DEG2RAD],
    neckRot: [neckRotDeg[0] * DEG2RAD, neckRotDeg[1] * DEG2RAD, neckRotDeg[2] * DEG2RAD],
    leftShoulderRot: [lShDeg[0] * DEG2RAD, lShDeg[1] * DEG2RAD, lShDeg[2] * DEG2RAD],
    rightShoulderRot: [rShDeg[0] * DEG2RAD, rShDeg[1] * DEG2RAD, rShDeg[2] * DEG2RAD],
    leftElbowX: lElbowDeg * DEG2RAD,
    rightElbowX: rElbowDeg * DEG2RAD,
    leftHipRot: [lHipDeg[0] * DEG2RAD, lHipDeg[1] * DEG2RAD, lHipDeg[2] * DEG2RAD],
    rightHipRot: [rHipDeg[0] * DEG2RAD, rHipDeg[1] * DEG2RAD, rHipDeg[2] * DEG2RAD],
    leftKneeX: lKneeDeg * DEG2RAD,
    rightKneeX: rKneeDeg * DEG2RAD,
    airborne,
  };
}

/**
 * Technical clip validator (inspired by OpenRig Studio's automated checks):
 * Samples at 30fps and flags joint velocity snaps (>1600°/s limb, >2400°/s body) or deep floor sinking.
 */
export function validateKeyframeClip(clip: KeyframeClip): ClipValidationFinding[] {
  const findings: ClipValidationFinding[] = [];
  if (!clip.keyframes || clip.keyframes.length < 2) {
    findings.push({code: 'empty_clip', timeSec: 0, joint: 'clip', message: 'Clip cần ít nhất 2 keyframes.'});
    return findings;
  }

  const dt = 1 / 30;
  const steps = Math.max(2, Math.ceil(clip.durationSec / dt));
  let prev = sampleKeyframeClip(clip, 0);

  for (let i = 1; i <= steps; i++) {
    const t = Math.min(clip.durationSec - 1e-4, i * dt);
    const cur = sampleKeyframeClip(clip, t);

    const checkVel = (name: string, a: Vec3Rad, b: Vec3Rad, limitDegPerSec: number) => {
      const wrapDiff = (r1: number, r2: number) => {
        const d = ((r2 - r1 + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
        return d < -Math.PI ? d + Math.PI * 2 : d;
      };
      const degDelta =
        Math.hypot(wrapDiff(a[0], b[0]), wrapDiff(a[1], b[1]), wrapDiff(a[2], b[2])) / DEG2RAD;
      const speed = degDelta / dt;
      if (speed > limitDegPerSec) {
        findings.push({
          code: 'joint_snap',
          timeSec: Number(t.toFixed(2)),
          joint: name,
          message: `Khớp ${name} xoay quá gắt (${Math.round(speed)}°/s > ${limitDegPerSec}°/s) ở ${t.toFixed(2)}s`,
        });
      }
    };

    checkVel('Torso', prev.torsoRot, cur.torsoRot, 2400);
    checkVel('LeftArm', prev.leftShoulderRot, cur.leftShoulderRot, 1800);
    checkVel('RightArm', prev.rightShoulderRot, cur.rightShoulderRot, 1800);

    if (!cur.airborne && cur.torsoPosOffset[1] < -2.65) {
      findings.push({
        code: 'floor_sink',
        timeSec: Number(t.toFixed(2)),
        joint: 'Torso',
        message: `Thân hạ sâu dưới mặt sàn (${cur.torsoPosOffset[1].toFixed(2)} studs) ở ${t.toFixed(2)}s`,
      });
    }

    prev = cur;
  }
  return findings;
}

// ==================== 6 PRODUCTION-READY BUILT-IN ACTION CLIPS ====================

export const BUILTIN_KEYFRAME_CLIPS = {
  punch_combo: {
    id: 'punch_combo',
    name: 'Punch Combo 1-2',
    labelVi: 'Đấm 1–2',
    loop: true,
    durationSec: 1.3,
    keyframes: [
      {
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.1, 0],
        torsoRot: [6, -18, 0],
        neckRot: [-4, 16, 0],
        leftShoulderRot: [-58, 12, 16],
        rightShoulderRot: [-65, -14, -18],
        leftElbowX: -62,
        rightElbowX: -68,
        leftHipRot: [-14, 0, 5],
        rightHipRot: [16, 0, -5],
        leftKneeX: 22,
        rightKneeX: 18,
      },
      // Anticipation coil
      {
        t: 0.2,
        ease: 'Out',
        torsoPos: [0, -0.16, -0.08],
        torsoRot: [10, -28, 0],
        neckRot: [-6, 24, 0],
        leftShoulderRot: [-35, 18, 22],
        rightShoulderRot: [-70, -10, -20],
        leftElbowX: -78,
        rightElbowX: -72,
      },
      // Fast left jab extension
      {
        t: 0.38,
        ease: 'Out',
        torsoPos: [0, -0.06, 0.22],
        torsoRot: [12, 26, 0],
        neckRot: [-8, -22, 0],
        leftShoulderRot: [-94, -6, 6],
        rightShoulderRot: [-55, -16, -24],
        leftElbowX: -8,
        rightElbowX: -76,
        leftHipRot: [-20, 0, 4],
        rightHipRot: [24, 0, -4],
      },
      // Right cross power punch
      {
        t: 0.72,
        ease: 'Out',
        torsoPos: [0, -0.08, 0.34],
        torsoRot: [16, -34, 4],
        neckRot: [-10, 30, 0],
        leftShoulderRot: [-48, 22, 24],
        rightShoulderRot: [-98, 10, -8],
        leftElbowX: -78,
        rightElbowX: -6,
        leftHipRot: [22, 0, 5],
        rightHipRot: [-24, 0, -5],
      },
      // Recoil settle back to guard
      {
        t: 1.3,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.1, 0],
        torsoRot: [6, -18, 0],
        neckRot: [-4, 16, 0],
        leftShoulderRot: [-58, 12, 16],
        rightShoulderRot: [-65, -14, -18],
        leftElbowX: -62,
        rightElbowX: -68,
        leftHipRot: [-14, 0, 5],
        rightHipRot: [16, 0, -5],
        leftKneeX: 22,
        rightKneeX: 18,
      },
    ],
  },

  backflip: {
    id: 'backflip',
    name: '360 Backflip',
    labelVi: 'Lộn ngược 360°',
    loop: true,
    durationSec: 1.65,
    keyframes: [
      {
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: ZERO3,
        neckRot: ZERO3,
        leftShoulderRot: [0, 0, 6],
        rightShoulderRot: [0, 0, -6],
        leftElbowX: -12,
        rightElbowX: -12,
        leftHipRot: ZERO3,
        rightHipRot: ZERO3,
        leftKneeX: 8,
        rightKneeX: 8,
      },
      // Deep crouch anticipation
      {
        t: 0.28,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.58, 0.1],
        torsoRot: [26, 0, 0],
        neckRot: [-18, 0, 0],
        leftShoulderRot: [36, 0, 12],
        rightShoulderRot: [36, 0, -12],
        leftElbowX: -28,
        rightElbowX: -28,
        leftHipRot: [-58, 0, 6],
        rightHipRot: [-58, 0, -6],
        leftKneeX: 78,
        rightKneeX: 78,
      },
      // Launch upward into air
      {
        t: 0.52,
        ease: 'Linear',
        contact: 'air',
        torsoPos: [0, 1.35, -0.1],
        torsoRot: [-75, 0, 0],
        neckRot: [-24, 0, 0],
        leftShoulderRot: [-132, 0, 22],
        rightShoulderRot: [-132, 0, -22],
        leftElbowX: -35,
        rightElbowX: -35,
        leftHipRot: [-35, 0, 6],
        rightHipRot: [-35, 0, -6],
        leftKneeX: 65,
        rightKneeX: 65,
      },
      // Mid-air tuck apex (180° inverted!)
      {
        t: 0.78,
        ease: 'Linear',
        contact: 'air',
        torsoPos: [0, 2.15, -0.25],
        torsoRot: [-190, 0, 0],
        neckRot: [18, 0, 0],
        leftShoulderRot: [-70, 0, 24],
        rightShoulderRot: [-70, 0, -24],
        leftElbowX: -72,
        rightElbowX: -72,
        leftHipRot: [-82, 0, 6],
        rightHipRot: [-82, 0, -6],
        leftKneeX: 98,
        rightKneeX: 98,
      },
      // Un-tuck descending (~310°)
      {
        t: 1.06,
        ease: 'Out',
        contact: 'air',
        torsoPos: [0, 0.85, -0.15],
        torsoRot: [-315, 0, 0],
        neckRot: [14, 0, 0],
        leftShoulderRot: [-42, 0, 28],
        rightShoulderRot: [-42, 0, -28],
        leftElbowX: -25,
        rightElbowX: -25,
        leftHipRot: [-28, 0, 6],
        rightHipRot: [-28, 0, -6],
        leftKneeX: 42,
        rightKneeX: 42,
      },
      // Springy landing absorb (full 360°!)
      {
        t: 1.24,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.42, 0],
        torsoRot: [-346, 0, 0],
        neckRot: [-12, 0, 0],
        leftShoulderRot: [20, 0, 24],
        rightShoulderRot: [20, 0, -24],
        leftElbowX: -28,
        rightElbowX: -28,
        leftHipRot: [-48, 0, 6],
        rightHipRot: [-48, 0, -6],
        leftKneeX: 64,
        rightKneeX: 64,
      },
      // Stand tall clean
      {
        t: 1.65,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: [-360, 0, 0],
        neckRot: ZERO3,
        leftShoulderRot: [0, 0, 6],
        rightShoulderRot: [0, 0, -6],
        leftElbowX: -12,
        rightElbowX: -12,
        leftHipRot: ZERO3,
        rightHipRot: ZERO3,
        leftKneeX: 8,
        rightKneeX: 8,
      },
    ],
  },

  pickup_ground: {
    id: 'pickup_ground',
    name: 'Pick Up Object',
    labelVi: 'Nhặt đồ',
    loop: true,
    durationSec: 1.8,
    keyframes: [
      {
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: ZERO3,
        neckRot: [12, 0, 0],
        leftShoulderRot: [0, 0, 8],
        rightShoulderRot: [0, 0, -8],
        leftElbowX: -12,
        rightElbowX: -12,
        leftHipRot: ZERO3,
        rightHipRot: ZERO3,
        leftKneeX: 8,
        rightKneeX: 8,
      },
      // Bend knees & reach right hand down to floor
      {
        t: 0.65,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.68, 0.25],
        torsoRot: [48, -14, 0],
        neckRot: [18, 10, 0],
        leftShoulderRot: [18, 0, 22],
        rightShoulderRot: [-95, 14, -8],
        leftElbowX: -24,
        rightElbowX: -18,
        leftHipRot: [-56, 0, 6],
        rightHipRot: [-46, 0, -6],
        leftKneeX: 74,
        rightKneeX: 64,
      },
      // Brief grab hold
      {
        t: 0.92,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.7, 0.25],
        torsoRot: [50, -16, 0],
        neckRot: [20, 12, 0],
        rightShoulderRot: [-98, 12, -6],
        rightElbowX: -32,
      },
      // Lift up & inspect item in hand
      {
        t: 1.45,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: [-4, 8, 0],
        neckRot: [14, -10, 0],
        leftShoulderRot: [-10, 0, 10],
        rightShoulderRot: [-68, 16, -12],
        leftElbowX: -20,
        rightElbowX: -54,
        leftHipRot: ZERO3,
        rightHipRot: ZERO3,
        leftKneeX: 8,
        rightKneeX: 8,
      },
      {
        t: 1.8,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: ZERO3,
        neckRot: [12, 0, 0],
        leftShoulderRot: [0, 0, 8],
        rightShoulderRot: [0, 0, -8],
        leftElbowX: -12,
        rightElbowX: -12,
        leftHipRot: ZERO3,
        rightHipRot: ZERO3,
        leftKneeX: 8,
        rightKneeX: 8,
      },
    ],
  },

  power_burst: {
    id: 'power_burst',
    name: 'Aura Power Burst',
    labelVi: 'Bùng nổ Aura',
    loop: true,
    durationSec: 1.8,
    keyframes: [
      // Deep power coil
      {
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.32, 0],
        torsoRot: [18, 0, 0],
        neckRot: [16, 0, 0],
        leftShoulderRot: [-46, -16, 22],
        rightShoulderRot: [-46, 16, -22],
        leftElbowX: -76,
        rightElbowX: -76,
        leftHipRot: [-28, 0, 12],
        rightHipRot: [-28, 0, -12],
        leftKneeX: 46,
        rightKneeX: 46,
      },
      // Peak tension crouch right before blast
      {
        t: 0.55,
        ease: 'In',
        contact: 'ground',
        torsoPos: [0, -0.44, 0.06],
        torsoRot: [24, 0, 0],
        neckRot: [20, 0, 0],
        leftShoulderRot: [-54, -20, 16],
        rightShoulderRot: [-54, 20, -16],
        leftElbowX: -86,
        rightElbowX: -86,
        leftHipRot: [-36, 0, 14],
        rightHipRot: [-36, 0, -14],
        leftKneeX: 56,
        rightKneeX: 56,
      },
      // EXPLOSIVE Aura eruption: chest back, arms wide, levitate slightly!
      {
        t: 0.82,
        ease: 'Out',
        contact: 'air',
        torsoPos: [0, 0.55, -0.12],
        torsoRot: [-20, 0, 0],
        neckRot: [-28, 0, 0],
        leftShoulderRot: [-24, 0, 62],
        rightShoulderRot: [-24, 0, -62],
        leftElbowX: -22,
        rightElbowX: -22,
        leftHipRot: [14, 0, 10],
        rightHipRot: [14, 0, -10],
        leftKneeX: 16,
        rightKneeX: 16,
      },
      // Hover hold radiating energy
      {
        t: 1.38,
        ease: 'InOut',
        contact: 'air',
        torsoPos: [0, 0.42, -0.1],
        torsoRot: [-14, 0, 0],
        neckRot: [-20, 0, 0],
        leftShoulderRot: [-20, 0, 52],
        rightShoulderRot: [-20, 0, -52],
        leftElbowX: -26,
        rightElbowX: -26,
      },
      // Land back to stance
      {
        t: 1.8,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.32, 0],
        torsoRot: [18, 0, 0],
        neckRot: [16, 0, 0],
        leftShoulderRot: [-46, -16, 22],
        rightShoulderRot: [-46, 16, -22],
        leftElbowX: -76,
        rightElbowX: -76,
        leftHipRot: [-28, 0, 12],
        rightHipRot: [-28, 0, -12],
        leftKneeX: 46,
        rightKneeX: 46,
      },
    ],
  },

  knockback_fall: {
    id: 'knockback_fall',
    name: 'Knockback Fall',
    labelVi: 'Ngã văng',
    loop: false,
    durationSec: 1.35,
    keyframes: [
      {
        t: 0.0,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: ZERO3,
        neckRot: ZERO3,
        leftShoulderRot: [0, 0, 10],
        rightShoulderRot: [0, 0, -10],
        leftElbowX: -12,
        rightElbowX: -12,
        leftHipRot: ZERO3,
        rightHipRot: ZERO3,
        leftKneeX: 8,
        rightKneeX: 8,
      },
      // Hit recoil backward into air
      {
        t: 0.25,
        ease: 'Out',
        contact: 'air',
        torsoPos: [0, 0.35, -0.55],
        torsoRot: [-38, 0, 6],
        neckRot: [-24, 0, 0],
        leftShoulderRot: [-110, 0, 38],
        rightShoulderRot: [-115, 0, -42],
        leftElbowX: -25,
        rightElbowX: -25,
        leftHipRot: [-32, 0, 10],
        rightHipRot: [-24, 0, -12],
        leftKneeX: 28,
        rightKneeX: 24,
      },
      // Slam flat onto back
      {
        t: 0.62,
        ease: 'In',
        contact: 'ground',
        torsoPos: [0, -2.35, -1.25],
        torsoRot: [-88, 0, 4],
        neckRot: [18, 0, 0],
        leftShoulderRot: [-24, 0, 52],
        rightShoulderRot: [-18, 0, -56],
        leftElbowX: -18,
        rightElbowX: -22,
        leftHipRot: [12, 0, 14],
        rightHipRot: [8, 0, -16],
        leftKneeX: 16,
        rightKneeX: 12,
      },
      // Tiny comedic bounce on impact
      {
        t: 0.78,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -2.18, -1.3],
        torsoRot: [-82, 0, 4],
        neckRot: [12, 12, 0],
        leftShoulderRot: [-34, 0, 46],
        rightShoulderRot: [-28, 0, -50],
      },
      // Dazed rest flat on ground
      {
        t: 1.35,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -2.35, -1.3],
        torsoRot: [-88, 0, 4],
        neckRot: [14, -10, 0],
        leftShoulderRot: [-20, 0, 54],
        rightShoulderRot: [-16, 0, -58],
      },
    ],
  },

  victory_jump: {
    id: 'victory_jump',
    name: 'Victory Jump',
    labelVi: 'Nhảy ăn mừng',
    loop: true,
    durationSec: 1.25,
    keyframes: [
      {
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: ZERO3,
        neckRot: ZERO3,
        leftShoulderRot: [-12, 0, 12],
        rightShoulderRot: [-12, 0, -12],
        leftElbowX: -18,
        rightElbowX: -18,
        leftHipRot: ZERO3,
        rightHipRot: ZERO3,
        leftKneeX: 8,
        rightKneeX: 8,
      },
      // Squash anticipation
      {
        t: 0.2,
        ease: 'In',
        contact: 'ground',
        torsoPos: [0, -0.4, 0],
        torsoRot: [14, 0, 0],
        neckRot: [-10, 0, 0],
        leftShoulderRot: [28, 0, 16],
        rightShoulderRot: [28, 0, -16],
        leftElbowX: -32,
        rightElbowX: -32,
        leftHipRot: [-42, 0, 6],
        rightHipRot: [-42, 0, -6],
        leftKneeX: 58,
        rightKneeX: 58,
      },
      // High jump apex with both arms thrown up!
      {
        t: 0.56,
        ease: 'Out',
        contact: 'air',
        torsoPos: [0, 1.3, 0],
        torsoRot: [-10, 0, 0],
        neckRot: [-16, 0, 0],
        leftShoulderRot: [-156, 0, 26],
        rightShoulderRot: [-156, 0, -26],
        leftElbowX: -16,
        rightElbowX: -16,
        leftHipRot: [-24, 0, 10],
        rightHipRot: [18, 0, -10],
        leftKneeX: 48,
        rightKneeX: 34,
      },
      // Landing cushion
      {
        t: 0.92,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.32, 0],
        torsoRot: [10, 0, 0],
        neckRot: [-6, 0, 0],
        leftShoulderRot: [-110, 0, 22],
        rightShoulderRot: [-110, 0, -22],
        leftHipRot: [-32, 0, 6],
        rightHipRot: [-32, 0, -6],
        leftKneeX: 46,
        rightKneeX: 46,
      },
      {
        t: 1.25,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: ZERO3,
        neckRot: ZERO3,
        leftShoulderRot: [-12, 0, 12],
        rightShoulderRot: [-12, 0, -12],
        leftElbowX: -18,
        rightElbowX: -18,
        leftHipRot: ZERO3,
        rightHipRot: ZERO3,
        leftKneeX: 8,
        rightKneeX: 8,
      },
    ],
  },

  sword_dance: {
    id: 'sword_dance',
    name: 'Royal Sword Dance',
    labelVi: 'Múa kiếm',
    loop: true,
    durationSec: 2.6,
    keyframes: [
      // Knightly guard stance
      {
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.1, 0],
        torsoRot: [6, -18, 0],
        neckRot: [-4, 14, 0],
        leftShoulderRot: [-38, 10, 16],
        rightShoulderRot: [-68, -10, -14],
        leftElbowX: -48,
        rightElbowX: -36,
        leftHipRot: [-14, 0, 6],
        rightHipRot: [16, 0, -6],
        leftKneeX: 22,
        rightKneeX: 20,
      },
      // Anticipation windup right
      {
        t: 0.36,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.14, -0.06],
        torsoRot: [8, -42, 0],
        neckRot: [-4, 24, 0],
        leftShoulderRot: [-32, 12, 18],
        rightShoulderRot: [-112, 12, -22],
        leftElbowX: -44,
        rightElbowX: -18,
        leftHipRot: [-18, 0, 8],
        rightHipRot: [20, 0, -8],
        leftKneeX: 26,
        rightKneeX: 22,
      },
      // Diagonal forehand slash across body
      {
        t: 0.68,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.08, 0.2],
        torsoRot: [12, 38, 0],
        neckRot: [-4, -22, 0],
        leftShoulderRot: [-24, -8, 22],
        rightShoulderRot: [-52, -18, 16],
        leftElbowX: -38,
        rightElbowX: -14,
        leftHipRot: [20, 0, 6],
        rightHipRot: [-22, 0, -6],
        leftKneeX: 20,
        rightKneeX: 28,
      },
      // 360° whirlwind spin slash (whole body turns cleanly together)
      {
        t: 1.28,
        ease: 'Linear',
        contact: 'ground',
        torsoPos: [0, 0.06, 0.12],
        torsoRot: [10, 220, 0],
        neckRot: [-4, 0, 0],
        leftShoulderRot: [-36, 0, 24],
        rightShoulderRot: [-82, 8, -24],
        leftElbowX: -30,
        rightElbowX: -12,
        leftHipRot: [-10, 0, 8],
        rightHipRot: [10, 0, -8],
        leftKneeX: 18,
        rightKneeX: 18,
      },
      // Finish 360° spin + high overhead raise
      {
        t: 1.72,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, 0.02, 0.04],
        torsoRot: [-4, 360, 0],
        neckRot: [-10, 0, 0],
        leftShoulderRot: [-48, 8, 16],
        rightShoulderRot: [-132, 6, -14],
        leftElbowX: -40,
        rightElbowX: -16,
        leftHipRot: [-8, 0, 6],
        rightHipRot: [12, 0, -6],
        leftKneeX: 14,
        rightKneeX: 14,
      },
      // Heavy downward royal cleave
      {
        t: 2.06,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.18, 0.22],
        torsoRot: [16, 342, 0],
        neckRot: [-8, 12, 0],
        leftShoulderRot: [-22, 0, 20],
        rightShoulderRot: [-42, 8, -10],
        leftElbowX: -34,
        rightElbowX: -14,
        leftHipRot: [-24, 0, 6],
        rightHipRot: [22, 0, -6],
        leftKneeX: 34,
        rightKneeX: 26,
      },
      // Smoothly return to guard (342° -> 342° matches -18°)
      {
        t: 2.6,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.1, 0],
        torsoRot: [6, 342, 0],
        neckRot: [-4, 14, 0],
        leftShoulderRot: [-38, 10, 16],
        rightShoulderRot: [-68, -10, -14],
        leftElbowX: -54,
        rightElbowX: -38,
        leftHipRot: [-18, 0, 8],
        rightHipRot: [20, 0, -8],
        leftKneeX: 28,
        rightKneeX: 24,
      },
    ],
  },
  // 1) Multi-phase cartoon sneeze: itch -> two sharp inhale hitches -> deep lean-back windup -> explosive whip-forward sneeze (t=0.56s) -> nose-wipe recovery!
  sneeze_blast: {
    id: 'sneeze_blast',
    name: 'Sneeze Blast',
    labelVi: 'Hắt xì nổ tung',
    loop: false,
    durationSec: 1.35,
    keyframes: [
      {
        t: 0.0,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: [-4, 0, 0],
        neckRot: [-8, 0, 0],
        leftShoulderRot: [-24, 8, 12],
        rightShoulderRot: [-48, 16, -10],
        leftElbowX: -42,
        rightElbowX: -72,
        leftHipRot: [-6, 0, 4],
        rightHipRot: [6, 0, -4],
        leftKneeX: 12,
        rightKneeX: 10,
      },
      {
        t: 0.18,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, 0.05, -0.08],
        torsoRot: [-14, 5, -3],
        neckRot: [-18, -5, 4],
        leftShoulderRot: [-54, 12, 18],
        rightShoulderRot: [-82, 22, 8],
        leftElbowX: -76,
        rightElbowX: -98,
        leftHipRot: [8, 0, 5],
        rightHipRot: [6, 0, -5],
        leftKneeX: 16,
        rightKneeX: 14,
      },
      {
        t: 0.3,
        ease: 'In',
        contact: 'ground',
        torsoPos: [0, 0.02, -0.05],
        torsoRot: [-9, -4, 2],
        neckRot: [-12, 4, -3],
        leftShoulderRot: [-48, 10, 16],
        rightShoulderRot: [-76, 18, 6],
        leftElbowX: -70,
        rightElbowX: -92,
        leftHipRot: [6, 0, 5],
        rightHipRot: [4, 0, -5],
        leftKneeX: 14,
        rightKneeX: 12,
      },
      {
        t: 0.46,
        ease: 'In',
        contact: 'ground',
        torsoPos: [0, 0.09, -0.16],
        torsoRot: [-25, 0, 0],
        neckRot: [-28, 0, 0],
        leftShoulderRot: [-70, 14, 24],
        rightShoulderRot: [-74, -14, -24],
        leftElbowX: -88,
        rightElbowX: -94,
        leftHipRot: [16, 0, 6],
        rightHipRot: [14, 0, -6],
        leftKneeX: 22,
        rightKneeX: 20,
      },
      {
        t: 0.56,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.2, 0.24],
        torsoRot: [35, 0, 0],
        neckRot: [28, 0, 0],
        leftShoulderRot: [28, 12, 34],
        rightShoulderRot: [30, -12, -34],
        leftElbowX: -24,
        rightElbowX: -24,
        leftHipRot: [-24, 0, 7],
        rightHipRot: [-20, 0, -7],
        leftKneeX: 38,
        rightKneeX: 34,
      },
      {
        t: 0.8,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.05, -0.04],
        torsoRot: [-6, 6, 4],
        neckRot: [-8, -14, -5],
        leftShoulderRot: [-28, 10, 16],
        rightShoulderRot: [-92, 24, 10],
        leftElbowX: -48,
        rightElbowX: -102,
        leftHipRot: [-8, 0, 5],
        rightHipRot: [8, 0, -5],
        leftKneeX: 16,
        rightKneeX: 14,
      },
      {
        t: 1.06,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.03, 0],
        torsoRot: [4, -6, -3],
        neckRot: [6, 16, 4],
        leftShoulderRot: [-22, 8, 14],
        rightShoulderRot: [-86, -12, 6],
        leftElbowX: -40,
        rightElbowX: -96,
        leftHipRot: [-6, 0, 4],
        rightHipRot: [6, 0, -4],
        leftKneeX: 14,
        rightKneeX: 12,
      },
      {
        t: 1.35,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.02, 0],
        torsoRot: [3, 0, 0],
        neckRot: [0, 0, 0],
        leftShoulderRot: [-18, 6, 12],
        rightShoulderRot: [-24, -6, -12],
        leftElbowX: -32,
        rightElbowX: -38,
        leftHipRot: [-4, 0, 4],
        rightHipRot: [5, 0, -4],
        leftKneeX: 10,
        rightKneeX: 8,
      },
    ],
  },
  // 2) Post-swap self-inspection panic: jolt -> examine left & right hands -> grab own hair/cheeks -> pat chest in disbelief!
  body_check_panic: {
    id: 'body_check_panic',
    name: 'Body Check Panic',
    labelVi: 'Hoảng hốt sờ mặt xem tay sau khi đổi xác',
    loop: false,
    durationSec: 1.9,
    keyframes: [
      {
        t: 0.0,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, 0.1, -0.08],
        torsoRot: [-14, 0, 0],
        neckRot: [-10, 0, 0],
        leftShoulderRot: [-58, 14, 28],
        rightShoulderRot: [-62, -14, -28],
        leftElbowX: -48,
        rightElbowX: -52,
        leftHipRot: [-10, 0, 6],
        rightHipRot: [8, 0, -6],
        leftKneeX: 18,
        rightKneeX: 16,
      },
      {
        t: 0.28,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.07, 0.04],
        torsoRot: [10, -14, -4],
        neckRot: [22, 18, 6],
        leftShoulderRot: [-78, -20, -8],
        rightShoulderRot: [-72, 20, 10],
        leftElbowX: -88,
        rightElbowX: -82,
        leftHipRot: [-12, 0, 5],
        rightHipRot: [10, 0, -5],
        leftKneeX: 20,
        rightKneeX: 18,
      },
      {
        t: 0.62,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.06, 0.04],
        torsoRot: [8, 16, 4],
        neckRot: [20, -20, -6],
        leftShoulderRot: [-72, -12, 10],
        rightShoulderRot: [-82, 18, -10],
        leftElbowX: -80,
        rightElbowX: -92,
        leftHipRot: [10, 0, 5],
        rightHipRot: [-12, 0, -5],
        leftKneeX: 18,
        rightKneeX: 20,
      },
      {
        t: 0.98,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.14, -0.06],
        torsoRot: [-8, -10, 6],
        neckRot: [-8, -12, 8],
        leftShoulderRot: [-124, -22, 16],
        rightShoulderRot: [-126, 22, -16],
        leftElbowX: -108,
        rightElbowX: -108,
        leftHipRot: [-16, 0, 6],
        rightHipRot: [14, 0, -6],
        leftKneeX: 26,
        rightKneeX: 24,
      },
      {
        t: 1.4,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.08, 0.02],
        torsoRot: [6, 12, -5],
        neckRot: [12, 16, -5],
        leftShoulderRot: [-64, -26, -10],
        rightShoulderRot: [-68, 26, 10],
        leftElbowX: -98,
        rightElbowX: -98,
        leftHipRot: [10, 0, 5],
        rightHipRot: [-10, 0, -5],
        leftKneeX: 20,
        rightKneeX: 18,
      },
      {
        t: 1.9,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.04, 0],
        torsoRot: [4, -5, 0],
        neckRot: [-4, 6, 0],
        leftShoulderRot: [-38, 10, 16],
        rightShoulderRot: [-46, -10, -16],
        leftElbowX: -58,
        rightElbowX: -64,
        leftHipRot: [-6, 0, 4],
        rightHipRot: [6, 0, -4],
        leftKneeX: 12,
        rightKneeX: 10,
      },
    ],
  },
  // 3) Sneaky pepper-shaker presentation -> two deliberate sniffs -> massive sneeze blast at t=1.62s!
  sneaky_pepper_sniff: {
    id: 'sneaky_pepper_sniff',
    name: 'Sneaky Pepper Sniff & Sneeze',
    labelVi: 'Đưa lọ tiêu lên hít 2 hơi rồi hắt xì',
    loop: false,
    durationSec: 2.1,
    keyframes: [
      {
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.02, 0],
        torsoRot: [3, -10, 0],
        neckRot: [-2, 10, 0],
        leftShoulderRot: [-26, 10, 14],
        rightShoulderRot: [-62, 18, -10],
        leftElbowX: -42,
        rightElbowX: -78,
        leftHipRot: [-6, 0, 4],
        rightHipRot: [6, 0, -4],
        leftKneeX: 10,
        rightKneeX: 8,
      },
      {
        t: 0.48,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.04, 0.05],
        torsoRot: [8, -8, 2],
        neckRot: [16, -8, 4],
        leftShoulderRot: [-30, 10, 16],
        rightShoulderRot: [-94, 26, 10],
        leftElbowX: -48,
        rightElbowX: -106,
        leftHipRot: [-8, 0, 4],
        rightHipRot: [8, 0, -4],
        leftKneeX: 14,
        rightKneeX: 12,
      },
      {
        t: 0.8,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, 0.04, -0.04],
        torsoRot: [-6, -6, -3],
        neckRot: [-10, -6, 0],
        leftShoulderRot: [-36, 12, 18],
        rightShoulderRot: [-88, 22, 8],
        leftElbowX: -54,
        rightElbowX: -100,
        leftHipRot: [4, 0, 4],
        rightHipRot: [4, 0, -4],
        leftKneeX: 12,
        rightKneeX: 12,
      },
      {
        t: 1.1,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.04, 0.05],
        torsoRot: [10, -8, 2],
        neckRot: [18, -8, -3],
        leftShoulderRot: [-34, 10, 16],
        rightShoulderRot: [-96, 28, 12],
        leftElbowX: -50,
        rightElbowX: -108,
        leftHipRot: [-8, 0, 4],
        rightHipRot: [8, 0, -4],
        leftKneeX: 14,
        rightKneeX: 12,
      },
      {
        t: 1.48,
        ease: 'In',
        contact: 'ground',
        torsoPos: [0, 0.1, -0.16],
        torsoRot: [-26, 0, 0],
        neckRot: [-30, 0, 0],
        leftShoulderRot: [-68, 14, 24],
        rightShoulderRot: [-72, -14, -26],
        leftElbowX: -84,
        rightElbowX: -78,
        leftHipRot: [16, 0, 6],
        rightHipRot: [14, 0, -6],
        leftKneeX: 24,
        rightKneeX: 22,
      },
      {
        t: 1.62,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.2, 0.25],
        torsoRot: [36, 0, 0],
        neckRot: [30, 0, 0],
        leftShoulderRot: [28, 12, 36],
        rightShoulderRot: [32, -12, -38],
        leftElbowX: -22,
        rightElbowX: -20,
        leftHipRot: [-24, 0, 7],
        rightHipRot: [-20, 0, -7],
        leftKneeX: 38,
        rightKneeX: 36,
      },
      {
        t: 2.1,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.04, 0],
        torsoRot: [-4, 6, 0],
        neckRot: [-4, -6, 0],
        leftShoulderRot: [-34, 10, 16],
        rightShoulderRot: [-38, -10, -16],
        leftElbowX: -48,
        rightElbowX: -52,
        leftHipRot: [-6, 0, 4],
        rightHipRot: [6, 0, -4],
        leftKneeX: 14,
        rightKneeX: 12,
      },
    ],
  },
  // 4) Natural bent-elbow arrest pleading loop: weight shifting, looking left & right between arresting officers, waving palms!
  hands_up_plead: {
    id: 'hands_up_plead',
    name: 'Hands Up Pleading',
    labelVi: 'Giơ hai tay phân bua cầu cứu tự nhiên',
    loop: true,
    durationSec: 1.6,
    keyframes: [
      {
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [-0.06, -0.08, -0.06],
        torsoRot: [6, -12, -4],
        neckRot: [-6, 16, 4],
        leftShoulderRot: [-96, -14, 22],
        rightShoulderRot: [-104, 16, -24],
        leftElbowX: -82,
        rightElbowX: -90,
        leftHipRot: [-12, 0, 6],
        rightHipRot: [10, 0, -6],
        leftKneeX: 20,
        rightKneeX: 16,
      },
      {
        t: 0.4,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0.0, -0.04, -0.02],
        torsoRot: [2, -4, 0],
        neckRot: [-10, 8, -3],
        leftShoulderRot: [-108, -10, 26],
        rightShoulderRot: [-94, 12, -20],
        leftElbowX: -72,
        rightElbowX: -84,
        leftHipRot: [-8, 0, 5],
        rightHipRot: [8, 0, -5],
        leftKneeX: 16,
        rightKneeX: 16,
      },
      {
        t: 0.8,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0.06, -0.08, -0.06],
        torsoRot: [6, 12, 4],
        neckRot: [-6, -16, -4],
        leftShoulderRot: [-104, -16, 24],
        rightShoulderRot: [-96, 14, -22],
        leftElbowX: -90,
        rightElbowX: -82,
        leftHipRot: [10, 0, -6],
        rightHipRot: [-12, 0, 6],
        leftKneeX: 16,
        rightKneeX: 20,
      },
      {
        t: 1.2,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0.0, -0.05, -0.03],
        torsoRot: [4, 3, 0],
        neckRot: [-8, -6, 3],
        leftShoulderRot: [-94, -12, 20],
        rightShoulderRot: [-108, 10, -26],
        leftElbowX: -84,
        rightElbowX: -72,
        leftHipRot: [8, 0, -5],
        rightHipRot: [-8, 0, 5],
        leftKneeX: 16,
        rightKneeX: 16,
      },
      {
        t: 1.6,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [-0.06, -0.08, -0.06],
        torsoRot: [6, -12, -4],
        neckRot: [-6, 16, 4],
        leftShoulderRot: [-96, -14, 22],
        rightShoulderRot: [-104, 16, -24],
        leftElbowX: -82,
        rightElbowX: -90,
        leftHipRot: [-12, 0, 6],
        rightHipRot: [10, 0, -6],
        leftKneeX: 20,
        rightKneeX: 16,
      },
    ],
  },
  snowball_pitch: {
    id: 'snowball_pitch',
    name: 'Snowball Pro Pitch',
    labelVi: 'Lấy đà ném cầu tuyết',
    loop: false,
    durationSec: 1.05,
    keyframes: [
      {
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: [4, -8, 0],
        neckRot: [-2, 8, 0],
        leftShoulderRot: [-28, 12, 16],
        rightShoulderRot: [-36, -14, -18],
        leftElbowX: -45,
        rightElbowX: -58,
        leftHipRot: [-6, 0, 4],
        rightHipRot: [6, 0, -4],
        leftKneeX: 10,
        rightKneeX: 12,
      },
      {
        // Deep pitcher coil: weight back, lead knee lifts, throwing arm cocks behind ear
        t: 0.32,
        ease: 'In',
        contact: 'ground',
        torsoPos: [0.08, -0.1, -0.18],
        torsoRot: [-10, -38, -8],
        neckRot: [6, 34, 6],
        leftShoulderRot: [-78, 26, 28],
        rightShoulderRot: [-132, -38, -42],
        leftElbowX: -62,
        rightElbowX: -96,
        leftHipRot: [-44, 0, 8],
        rightHipRot: [18, 0, -8],
        leftKneeX: 52,
        rightKneeX: 26,
      },
      {
        // Explosive forward stride & whip release!
        t: 0.56,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [-0.06, -0.08, 0.24],
        torsoRot: [22, 32, 10],
        neckRot: [-14, -22, -6],
        leftShoulderRot: [22, -18, 26],
        rightShoulderRot: [-108, 24, -10],
        leftElbowX: -72,
        rightElbowX: -14,
        leftHipRot: [-34, 0, 6],
        rightHipRot: [36, 0, -6],
        leftKneeX: 28,
        rightKneeX: 24,
      },
      {
        // Cross-body follow-through
        t: 0.78,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [-0.04, -0.12, 0.28],
        torsoRot: [26, 38, 12],
        neckRot: [-18, -28, -6],
        leftShoulderRot: [30, -14, 22],
        rightShoulderRot: [-46, 42, 18],
        leftElbowX: -66,
        rightElbowX: -48,
        leftHipRot: [-28, 0, 5],
        rightHipRot: [28, 0, -5],
        leftKneeX: 30,
        rightKneeX: 20,
      },
      {
        // Crisp athletic settle
        t: 1.05,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.03, 0.1],
        torsoRot: [6, 8, 2],
        neckRot: [-4, -6, 0],
        leftShoulderRot: [-22, 8, 14],
        rightShoulderRot: [-28, -8, -14],
        leftElbowX: -36,
        rightElbowX: -38,
        leftHipRot: [-8, 0, 4],
        rightHipRot: [8, 0, -4],
        leftKneeX: 12,
        rightKneeX: 12,
      },
    ],
  },
  matrix_side_dodge: {
    id: 'matrix_side_dodge',
    name: 'Slick Ice Side Dodge',
    labelVi: 'Nghiêng người né đòn trên băng',
    loop: false,
    durationSec: 0.95,
    keyframes: [
      {
        t: 0.0,
        ease: 'In',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: [2, 0, 0],
        neckRot: [0, -8, 0],
        leftShoulderRot: [-16, 0, 10],
        rightShoulderRot: [-16, 0, -10],
        leftElbowX: -24,
        rightElbowX: -24,
        leftHipRot: [0, 0, 0],
        rightHipRot: [0, 0, 0],
        leftKneeX: 8,
        rightKneeX: 8,
      },
      {
        // Eye & head lead into sharp sideways slip dodge!
        t: 0.28,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [-0.46, -0.18, -0.08],
        torsoRot: [-12, 18, 24],
        neckRot: [8, -16, -18],
        leftShoulderRot: [-48, -12, 34],
        rightShoulderRot: [-64, 16, -38],
        leftElbowX: -52,
        rightElbowX: -64,
        leftHipRot: [-22, 0, -16],
        rightHipRot: [-14, 0, -22],
        leftKneeX: 34,
        rightKneeX: 22,
      },
      {
        // Hold effortless dodge graze
        t: 0.52,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [-0.42, -0.16, -0.06],
        torsoRot: [-10, 20, 22],
        neckRot: [6, -18, -16],
        leftShoulderRot: [-44, -10, 30],
        rightShoulderRot: [-58, 14, -34],
        leftElbowX: -48,
        rightElbowX: -58,
        leftHipRot: [-20, 0, -14],
        rightHipRot: [-12, 0, -20],
        leftKneeX: 30,
        rightKneeX: 20,
      },
      {
        // Smooth smug recovery
        t: 0.95,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [-0.12, -0.02, 0],
        torsoRot: [2, 6, 3],
        neckRot: [-2, -6, -4],
        leftShoulderRot: [-18, 4, 12],
        rightShoulderRot: [-24, -6, -14],
        leftElbowX: -28,
        rightElbowX: -36,
        leftHipRot: [-4, 0, 3],
        rightHipRot: [4, 0, -3],
        leftKneeX: 10,
        rightKneeX: 10,
      },
    ],
  },
  snow_scoop_pack: {
    id: 'snow_scoop_pack',
    name: 'Scoop & Pack Snowball',
    labelVi: 'Cúi vốc và nắm cầu tuyết',
    loop: false,
    durationSec: 1.15,
    keyframes: [
      {
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, 0, 0],
        torsoRot: [4, 0, 0],
        neckRot: [10, 0, 0],
        leftShoulderRot: [-18, 0, 10],
        rightShoulderRot: [-18, 0, -10],
        leftElbowX: -24,
        rightElbowX: -24,
        leftHipRot: [0, 0, 0],
        rightHipRot: [0, 0, 0],
        leftKneeX: 8,
        rightKneeX: 8,
      },
      {
        // Deep knee-bend crouch scooping fresh snow with both hands
        t: 0.36,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.54, 0.14],
        torsoRot: [40, -6, 0],
        neckRot: [-18, 4, 0],
        leftShoulderRot: [-68, -16, -12],
        rightShoulderRot: [-72, 16, 12],
        leftElbowX: -32,
        rightElbowX: -34,
        leftHipRot: [-54, 0, 6],
        rightHipRot: [-48, 0, -6],
        leftKneeX: 74,
        rightKneeX: 68,
      },
      {
        // Rise up packing snowball tightly between both palms (pat-pat!)
        t: 0.72,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.06, 0.04],
        torsoRot: [10, 4, 0],
        neckRot: [16, -4, 3],
        leftShoulderRot: [-64, -22, -16],
        rightShoulderRot: [-68, 24, 16],
        leftElbowX: -82,
        rightElbowX: -86,
        leftHipRot: [-8, 0, 4],
        rightHipRot: [6, 0, -4],
        leftKneeX: 16,
        rightKneeX: 14,
      },
      {
        // Second pack squeeze & ready grip!
        t: 1.15,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.02, 0],
        torsoRot: [4, -6, 0],
        neckRot: [-2, 6, 0],
        leftShoulderRot: [-34, 8, 14],
        rightShoulderRot: [-58, 12, -12],
        leftElbowX: -46,
        rightElbowX: -72,
        leftHipRot: [-6, 0, 4],
        rightHipRot: [6, 0, -4],
        leftKneeX: 12,
        rightKneeX: 12,
      },
    ],
  },
  basketball_dribble: {
    id: 'basketball_dribble',
    name: 'Basketball Crossover Dribble',
    labelVi: 'Nhồi bóng rổ crossover',
    loop: true,
    durationSec: 0.64,
    keyframes: [
      {
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [-0.08, -0.18, 0.05],
        torsoRot: [18, -10, -4],
        neckRot: [-14, 10, 2],
        leftShoulderRot: [-46, -18, 28],
        rightShoulderRot: [-64, 12, -18],
        leftElbowX: -62,
        rightElbowX: -78,
        leftHipRot: [-28, 0, 8],
        rightHipRot: [-18, 0, -8],
        leftKneeX: 38,
        rightKneeX: 32,
      },
      {
        // Push ball down into bounce!
        t: 0.32,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0.08, -0.26, 0.08],
        torsoRot: [22, 10, 4],
        neckRot: [-16, -10, -2],
        leftShoulderRot: [-52, -22, 32],
        rightShoulderRot: [-32, 8, -14],
        leftElbowX: -68,
        rightElbowX: -24,
        leftHipRot: [-22, 0, 8],
        rightHipRot: [-32, 0, -8],
        leftKneeX: 34,
        rightKneeX: 42,
      },
      {
        // Receive ball back into shooting/dribble pocket
        t: 0.64,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [-0.08, -0.18, 0.05],
        torsoRot: [18, -10, -4],
        neckRot: [-14, 10, 2],
        leftShoulderRot: [-46, -18, 28],
        rightShoulderRot: [-64, 12, -18],
        leftElbowX: -62,
        rightElbowX: -78,
        leftHipRot: [-28, 0, 8],
        rightHipRot: [-18, 0, -8],
        leftKneeX: 38,
        rightKneeX: 32,
      },
    ],
  },
  basketball_jumpshot: {
    id: 'basketball_jumpshot',
    name: 'Basketball 3-Point Jumpshot',
    labelVi: 'Bật nhảy ném bóng rổ 3 điểm',
    loop: false,
    durationSec: 1.15,
    keyframes: [
      {
        // Athletic gather dip
        t: 0.0,
        ease: 'InOut',
        contact: 'ground',
        torsoPos: [0, -0.22, 0],
        torsoRot: [16, -6, 0],
        neckRot: [-18, 6, 0],
        leftShoulderRot: [-68, -22, -14],
        rightShoulderRot: [-72, 20, 14],
        leftElbowX: -84,
        rightElbowX: -88,
        leftHipRot: [-34, 0, 5],
        rightHipRot: [-30, 0, -5],
        leftKneeX: 48,
        rightKneeX: 44,
      },
      {
        // Rise into high set-point above forehead
        t: 0.3,
        ease: 'Out',
        contact: 'air',
        torsoPos: [0, 0.56, 0.06],
        torsoRot: [-4, -4, 0],
        neckRot: [-16, 4, 0],
        leftShoulderRot: [-124, -18, -10],
        rightShoulderRot: [-136, 12, 8],
        leftElbowX: -68,
        rightElbowX: -76,
        leftHipRot: [-10, 0, 4],
        rightHipRot: [-6, 0, -4],
        leftKneeX: 16,
        rightKneeX: 14,
      },
      {
        // Peak elevation & crisp gooseneck release!
        t: 0.52,
        ease: 'InOut',
        contact: 'air',
        torsoPos: [0, 0.82, 0.1],
        torsoRot: [-6, 0, 0],
        neckRot: [-18, 0, 0],
        leftShoulderRot: [-112, -8, 12],
        rightShoulderRot: [-156, 4, -6],
        leftElbowX: -42,
        rightElbowX: -12,
        leftHipRot: [6, 0, 3],
        rightHipRot: [-8, 0, -3],
        leftKneeX: 10,
        rightKneeX: 14,
      },
      {
        // Soft cushioned landing holding follow-through!
        t: 0.86,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.14, 0.12],
        torsoRot: [8, 0, 0],
        neckRot: [-12, 0, 0],
        leftShoulderRot: [-54, 6, 14],
        rightShoulderRot: [-138, 4, -8],
        leftElbowX: -38,
        rightElbowX: -18,
        leftHipRot: [-22, 0, 4],
        rightHipRot: [-18, 0, -4],
        leftKneeX: 30,
        rightKneeX: 28,
      },
      {
        t: 1.15,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.04, 0.12],
        torsoRot: [4, 0, 0],
        neckRot: [-8, 0, 0],
        leftShoulderRot: [-26, 6, 12],
        rightShoulderRot: [-84, 6, -10],
        leftElbowX: -32,
        rightElbowX: -36,
        leftHipRot: [-8, 0, 4],
        rightHipRot: [6, 0, -4],
        leftKneeX: 12,
        rightKneeX: 12,
      },
    ],
  },
  basketball_dunk: {
    id: 'basketball_dunk',
    name: 'High-Flying Slam Dunk',
    labelVi: 'Bay người úp rổ',
    loop: false,
    durationSec: 1.18,
    keyframes: [
      {
        t: 0.0,
        ease: 'In',
        contact: 'ground',
        torsoPos: [0, -0.28, 0],
        torsoRot: [22, -10, 0],
        neckRot: [-20, 10, 0],
        leftShoulderRot: [-42, 12, 20],
        rightShoulderRot: [-76, -18, -22],
        leftElbowX: -54,
        rightElbowX: -82,
        leftHipRot: [-42, 0, 6],
        rightHipRot: [-32, 0, -6],
        leftKneeX: 56,
        rightKneeX: 48,
      },
      {
        // Soaring tomahawk cock-back in mid-air!
        t: 0.42,
        ease: 'Out',
        contact: 'air',
        torsoPos: [0, 1.48, -0.45],
        torsoRot: [-16, -18, -6],
        neckRot: [-8, 14, 4],
        leftShoulderRot: [-88, 22, 34],
        rightShoulderRot: [-174, -24, -26],
        leftElbowX: -58,
        rightElbowX: -62,
        leftHipRot: [-48, 0, 8],
        rightHipRot: [26, 0, -8],
        leftKneeX: 64,
        rightKneeX: 34,
      },
      {
        // Explosive rim-rattling slam down!
        t: 0.66,
        ease: 'In',
        contact: 'air',
        torsoPos: [0, 1.32, -0.78],
        torsoRot: [18, 14, 6],
        neckRot: [10, -10, -4],
        leftShoulderRot: [-44, -14, 28],
        rightShoulderRot: [-118, 16, -10],
        leftElbowX: -48,
        rightElbowX: -16,
        leftHipRot: [-18, 0, 6],
        rightHipRot: [-12, 0, -6],
        leftKneeX: 28,
        rightKneeX: 24,
      },
      {
        // Superhero cushioned court landing
        t: 1.18,
        ease: 'Out',
        contact: 'ground',
        torsoPos: [0, -0.22, -0.82],
        torsoRot: [16, 6, 0],
        neckRot: [-14, -6, 0],
        leftShoulderRot: [-32, 8, 18],
        rightShoulderRot: [-46, -8, -18],
        leftElbowX: -42,
        rightElbowX: -44,
        leftHipRot: [-30, 0, 6],
        rightHipRot: [-24, 0, -6],
        leftKneeX: 42,
        rightKneeX: 36,
      },
    ],
  },
  ...COMBAT_KEYFRAME_CLIPS,
} as const satisfies Record<string, KeyframeClip>;

export type BuiltinClipId = keyof typeof BUILTIN_KEYFRAME_CLIPS;

export const BUILTIN_CLIP_LIST: KeyframeClip[] = Object.values(BUILTIN_KEYFRAME_CLIPS);

export function getBuiltinClip(clipId?: string | null): KeyframeClip | null {
  if (!clipId) return null;
  return (BUILTIN_KEYFRAME_CLIPS as Record<string, KeyframeClip>)[clipId] || null;
}

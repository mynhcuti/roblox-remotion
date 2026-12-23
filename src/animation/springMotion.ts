/**
 * Deterministic Roblox Pose-to-Pose Spring Motion & Overlap Engine.
 *
 * Inspired by:
 * - yuzhang-zhong/roblox-style-video (`spring_motion.mjs`: pose-to-pose holds,
 *   damped spring overshoot ~15%, per-limb overlap lag, moving holds)
 * - 29Sandesh/roblox-in-this-town (`animation_and_effects.md`: 6-8 frame reaction delay,
 *   head-leads-body on surprise, activity poses, fall pivot)
 * - hildlabs/openrig-studio (`anim.js`: shortest-path angle blending & auto-grounding)
 *
 * 100% pure O(1) math per frame — safe for Remotion parallel multi-worker rendering.
 */

export interface SpringSpec {
  /** Natural frequency in Hz (higher = snappier travel) */
  hz: number;
  /** Damping ratio (0.4..0.6 = lively ~10-20% overshoot, >=1 = no overshoot) */
  zeta: number;
}

export const SPRING_PROFILES: Record<'body' | 'head' | 'arm' | 'leg' | 'snap', SpringSpec> = {
  body: {hz: 5.8, zeta: 0.52},
  head: {hz: 6.4, zeta: 0.42},
  arm: {hz: 6.0, zeta: 0.45},
  leg: {hz: 6.0, zeta: 0.58},
  snap: {hz: 7.2, zeta: 0.4},
};

/**
 * Closed-form unit step response of a damped spring starting at rest (x=0, v=0 -> target=1).
 * For t <= 0 returns 0; settles cleanly to 1 with natural overshoot when zeta < 1.
 */
export function dampedSpringStep(dtSec: number, spec: SpringSpec = SPRING_PROFILES.arm): number {
  if (dtSec <= 0) return 0;
  const wn = 2 * Math.PI * spec.hz;
  const z = Math.max(0.15, spec.zeta);

  if (z < 0.999) {
    const wd = wn * Math.sqrt(1 - z * z);
    const decay = Math.exp(-z * wn * dtSec);
    if (decay < 1e-4) return 1;
    return 1 - decay * (Math.cos(wd * dtSec) + (z / Math.sqrt(1 - z * z)) * Math.sin(wd * dtSec));
  }
  // Critically damped fallback
  const decay = Math.exp(-wn * dtSec);
  return 1 - decay * (1 + wn * dtSec);
}

/**
 * Restyles a periodic gesture (-1..+1) into pose-to-pose Roblox acting:
 * holds at +1 / -1, snaps to the opposite extreme with damped spring overshoot,
 * and preserves a subtle `movingHoldShare` living drift underneath so the rig never freezes dead.
 */
export function poseToPoseWave(
  tSec: number,
  periodSec: number,
  spec: SpringSpec = SPRING_PROFILES.arm,
  movingHoldShare = 0.2,
): number {
  const safePeriod = Math.max(0.25, periodSec);
  const half = safePeriod * 0.5;
  const wrapped = ((tSec % safePeriod) + safePeriod) % safePeriod;
  const phaseIndex = wrapped < half ? 0 : 1;
  const localDt = phaseIndex === 0 ? wrapped : wrapped - half;

  const fromVal = phaseIndex === 0 ? -1 : 1;
  const toVal = phaseIndex === 0 ? 1 : -1;
  const springVal = fromVal + (toVal - fromVal) * dampedSpringStep(localDt, spec);
  const smoothDrift = Math.sin((tSec / safePeriod) * Math.PI * 2 - Math.PI * 0.5);

  return springVal * (1 - movingHoldShare) + smoothDrift * movingHoldShare;
}

/** Shortest-path angular interpolation in radians (prevents 350° spin glitches). */
export function blendAngleShortest(fromRad: number, toRad: number, weight: number): number {
  const twoPi = Math.PI * 2;
  let diff = ((toRad - fromRad + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  if (diff < -Math.PI) diff += twoPi;
  return fromRad + diff * weight;
}

/** Blends two 3D Euler angle tuples along shortest angular paths. */
export function blendVec3Angles(
  a: [number, number, number],
  b: [number, number, number],
  weight: number,
): [number, number, number] {
  return [
    blendAngleShortest(a[0], b[0], weight),
    blendAngleShortest(a[1], b[1], weight),
    blendAngleShortest(a[2], b[2], weight),
  ];
}

/** Blends two 3D linear offset tuples. */
export function blendVec3Linear(
  a: [number, number, number],
  b: [number, number, number],
  weight: number,
): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * weight,
    a[1] + (b[1] - a[1]) * weight,
    a[2] + (b[2] - a[2]) * weight,
  ];
}

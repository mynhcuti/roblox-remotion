import gsap from 'gsap';
import {CustomEase} from 'gsap/CustomEase';
import {CustomWiggle} from 'gsap/CustomWiggle';
import {CustomBounce} from 'gsap/CustomBounce';

// Register once for pure deterministic frame-based easing inside Remotion (works in both browser & Node ESM).
// IMPORTANT: Never call real-time gsap.to() during Remotion video renders;
// always evaluate easing functions deterministically from normalized progress (0..1).
CustomEase.register(gsap);
CustomWiggle.register(gsap);
CustomBounce.register(gsap);
gsap.registerPlugin(CustomEase, CustomWiggle, CustomBounce);

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

const easeCinematic = CustomEase.create(
  'robloxCinematic',
  'M0,0 C0.18,0.02 0.24,0.88 0.52,0.96 0.76,1.01 0.88,1 1,1',
);

const wiggleShakeXFn = CustomWiggle.create('robloxShakeX', {
  wiggles: 9,
  type: 'easeOut',
});

const wiggleShakeYFn = CustomWiggle.create('robloxShakeY', {
  wiggles: 7,
  type: 'easeOut',
});

const wiggleTensionFn = CustomWiggle.create('robloxTension', {
  wiggles: 5,
  type: 'uniform',
});

const bounceArcFn = CustomBounce.create('robloxBounce', {
  strength: 0.45,
  squash: 0,
});

/** Smooth cinematic S-curve for 3D camera pushes & pans (0..1 -> 0..1). */
export function cinematicEase(t: number): number {
  return easeCinematic(clamp01(t));
}

/**
 * Deterministic decaying impact shake powered by GSAP CustomWiggle.
 * Hits hardest right at progress=0 and settles organically to 0 by progress=1.
 */
export function impactShake2D(progress: number, amplitude: number): [number, number] {
  const p = clamp01(progress);
  return [wiggleShakeXFn(p) * amplitude, wiggleShakeYFn(p) * amplitude * 0.72];
}

/** Subtle looping handheld tension tremor (progress wraps 0..1). */
export function tensionTremor(cycleProgress: number, amplitude: number): number {
  const p = ((cycleProgress % 1) + 1) % 1;
  return wiggleTensionFn(p) * amplitude;
}

/**
 * Springy Roblox jump/landing arc powered by GSAP CustomBounce.
 * Returns normalized height (0 at ground, 1 at peak) with elastic rebounds.
 */
export function cartoonBounceHeight(cycleProgress: number): number {
  const p = ((cycleProgress % 1) + 1) % 1;
  return Math.max(0, 1 - bounceArcFn(p));
}

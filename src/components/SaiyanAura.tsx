import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame, useVideoConfig} from 'remotion';

export type SaiyanAuraPreset =
  | 'ssj_gold'
  | 'ssj2_lightning'
  | 'ssj3_gold'
  | 'ssg_red'
  | 'ssb_cyan'
  | 'ssbe_royal'
  | 'ssb_kaioken'
  | 'ui_sign'
  | 'ui_silver'
  | 'ue_purple'
  | 'rose_pink'
  | 'rage_trunks'
  | 'lssj_green'
  | 'beast_silver';

interface AuraPalette {
  inner: string;
  outer: string;
  spark: string;
  ring: string;
  light: string;
  lightning?: string;
  intensity: number;
  heightScale: number;
  radiusScale: number;
  dualShell?: boolean;
  starlight?: boolean;
}

export const SAIYAN_AURA_PALETTES: Record<SaiyanAuraPreset, AuraPalette> = {
  ssj_gold: {
    inner: '#fef08a',
    outer: '#eab308',
    spark: '#fde047',
    ring: '#facc15',
    light: '#facc15',
    intensity: 1.0,
    heightScale: 1.05,
    radiusScale: 1.0,
  },
  ssj2_lightning: {
    inner: '#fef08a',
    outer: '#eab308',
    spark: '#fde047',
    ring: '#facc15',
    light: '#fde047',
    lightning: '#38bdf8',
    intensity: 1.15,
    heightScale: 1.12,
    radiusScale: 1.06,
  },
  ssj3_gold: {
    inner: '#fef9c3',
    outer: '#f59e0b',
    spark: '#fde047',
    ring: '#facc15',
    light: '#facc15',
    lightning: '#38bdf8',
    intensity: 1.3,
    heightScale: 1.24,
    radiusScale: 1.12,
  },
  ssg_red: {
    inner: '#fb923c',
    outer: '#dc2626',
    spark: '#f97316',
    ring: '#ef4444',
    light: '#ef4444',
    intensity: 1.15,
    heightScale: 1.14,
    radiusScale: 1.0,
  },
  ssb_cyan: {
    inner: '#7dd3fc',
    outer: '#0284c7',
    spark: '#38bdf8',
    ring: '#0ea5e9',
    light: '#38bdf8',
    intensity: 1.15,
    heightScale: 1.12,
    radiusScale: 1.04,
    starlight: true,
  },
  ssbe_royal: {
    inner: '#93c5fd',
    outer: '#1d4ed8',
    spark: '#60a5fa',
    ring: '#2563eb',
    light: '#3b82f6',
    lightning: '#93c5fd',
    intensity: 1.25,
    heightScale: 1.18,
    radiusScale: 1.08,
    starlight: true,
  },
  ssb_kaioken: {
    inner: '#0ea5e9',
    outer: '#dc2626',
    spark: '#ef4444',
    ring: '#ef4444',
    light: '#ef4444',
    lightning: '#38bdf8',
    intensity: 1.3,
    heightScale: 1.22,
    radiusScale: 1.12,
    dualShell: true,
  },
  ui_sign: {
    inner: '#e2e8f0',
    outer: '#0284c7',
    spark: '#bae6fd',
    ring: '#38bdf8',
    light: '#bae6fd',
    intensity: 1.1,
    heightScale: 1.14,
    radiusScale: 1.04,
    starlight: true,
  },
  ui_silver: {
    inner: '#f8fafc',
    outer: '#94a3b8',
    spark: '#e0f2fe',
    ring: '#cbd5e1',
    light: '#e0f2fe',
    intensity: 1.15,
    heightScale: 1.18,
    radiusScale: 1.08,
    starlight: true,
  },
  ue_purple: {
    inner: '#c084fc',
    outer: '#7e22ce',
    spark: '#a855f7',
    ring: '#9333ea',
    light: '#9333ea',
    lightning: '#e879f9',
    intensity: 1.25,
    heightScale: 1.18,
    radiusScale: 1.1,
  },
  rose_pink: {
    inner: '#f9a8d4',
    outer: '#be185d',
    spark: '#ec4899',
    ring: '#ec4899',
    light: '#ec4899',
    intensity: 1.2,
    heightScale: 1.15,
    radiusScale: 1.06,
    starlight: true,
  },
  rage_trunks: {
    inner: '#2563eb',
    outer: '#eab308',
    spark: '#38bdf8',
    ring: '#facc15',
    light: '#facc15',
    lightning: '#38bdf8',
    intensity: 1.25,
    heightScale: 1.2,
    radiusScale: 1.1,
    dualShell: true,
  },
  lssj_green: {
    inner: '#a3e635',
    outer: '#16a34a',
    spark: '#4ade80',
    ring: '#22c55e',
    light: '#22c55e',
    lightning: '#bef264',
    intensity: 1.35,
    heightScale: 1.26,
    radiusScale: 1.16,
  },
  beast_silver: {
    inner: '#e2e8f0',
    outer: '#a21caf',
    spark: '#ef4444',
    ring: '#d946ef',
    light: '#d946ef',
    lightning: '#ef4444',
    intensity: 1.35,
    heightScale: 1.26,
    radiusScale: 1.14,
    dualShell: true,
    starlight: true,
  },
};

export interface SaiyanAuraProps {
  preset: SaiyanAuraPreset;
  position?: [number, number, number];
  scale?: number;
  phaseOffset?: number;
}

/**
 * Canon 3D Dragon Ball Super Ki Aura VFX:
 * Open-front silhouette-framing flame halo (keeps face & outfit 100% clear!),
 * deeply saturated anime flame blades with ZERO additive whiteout,
 * dual-layer inner/outer color shells (SSB Kaioken, Trunks Rage, Gohan Beast),
 * crackling 3D bio-lightning arcs, rising starlight/ki motes, and subtle colored rim light.
 */
export const SaiyanAura: React.FC<SaiyanAuraProps> = ({
  preset,
  position = [0, 0, 0],
  scale = 1,
  phaseOffset = 0,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps + phaseOffset;
  const pal = SAIYAN_AURA_PALETTES[preset] ?? SAIYAN_AURA_PALETTES.ssj_gold;

  // Arrange outer flame tongues along rear + left/right silhouette arc (Z <= +0.25) so face & torso stay crystal-clear!
  const outerTongues = useMemo(
    () =>
      Array.from({length: 11}, (_, i) => {
        // Sweep from right-front (+15 deg) around the back (-Z) to left-front (+165 deg)
        const frac = i / 10;
        const angle = -0.18 + frac * (Math.PI + 0.36); // sin > 0 is -Z (behind), cos is +/-X (sides)
        return {
          angle,
          r: 1.48 + (i % 3) * 0.24,
          w: 0.62 + (i % 2) * 0.16,
          h: 5.2 + (i % 4) * 0.72,
          speed: 10.5 + (i % 5) * 1.9,
          phase: i * 1.17,
        };
      }),
    [],
  );

  // Inner core tongues (closer to silhouette, bright inner hue — essential for Kaioken / Trunks Rage / Beast!)
  const innerTongues = useMemo(
    () =>
      Array.from({length: 7}, (_, i) => {
        const frac = i / 6;
        const angle = 0.05 + frac * (Math.PI - 0.1);
        return {
          angle,
          r: 1.08 + (i % 2) * 0.18,
          w: 0.46 + (i % 2) * 0.12,
          h: 4.5 + (i % 3) * 0.55,
          speed: 13 + (i % 4) * 2.1,
          phase: i * 1.7 + 0.5,
        };
      }),
    [],
  );

  // Rising ki / starlight sparks orbiting the outer perimeter
  const sparks = useMemo(
    () =>
      Array.from({length: 16}, (_, i) => ({
        angle: (i / 16) * Math.PI * 2,
        r: 1.55 + ((i * 37) % 8) * 0.14,
        speed: 0.95 + ((i * 19) % 7) * 0.18,
        offset: (i * 0.37) % 1,
        size: 0.075 + (i % 3) * 0.035,
      })),
    [],
  );

  // Jagged bio-lightning segments snapping around shoulders & sides every 2 frames
  const boltStep = Math.floor(frame / 2);
  const bolts = useMemo(() => {
    if (!pal.lightning) return [];
    const list: Array<{pos: [number, number, number]; rot: [number, number, number]; len: number}> = [];
    for (let i = 0; i < 8; i++) {
      const seed = (boltStep * 13 + i * 31) % 97;
      // Keep lightning on sides & back-arc so it frames the character cleanly
      const side = i % 2 === 0 ? 1 : -1;
      const rad = (1.42 + (seed % 6) * 0.16) * pal.radiusScale;
      const x = side * rad * (0.75 + (seed % 4) * 0.1);
      const z = -0.35 + ((seed % 7) - 3) * 0.22;
      const y = 1.0 + ((seed * 7) % 44) * 0.1;
      const tiltX = ((seed % 11) - 5) * 0.16;
      const tiltZ = side * (0.28 + (seed % 5) * 0.12);
      list.push({
        pos: [x, y, z],
        rot: [tiltX, 0, tiltZ],
        len: 0.85 + (seed % 5) * 0.22,
      });
    }
    return list;
  }, [boltStep, pal.lightning, pal.radiusScale]);

  const pulse = 1 + 0.06 * Math.sin(t * 16) + 0.03 * Math.cos(t * 25);
  const hScale = pal.heightScale;
  const rScale = pal.radiusScale;

  return (
    <group position={position} scale={scale}>
      {/* Subtle colored ki rim light from behind & slightly above — ZERO face whiteout! */}
      <pointLight
        position={[0, 3.2, -1.35]}
        color={pal.light}
        intensity={3.6 * pal.intensity * pulse}
        distance={13}
        decay={1.8}
      />

      {/* Back-side silhouette aura shell (renders ONLY behind the character!) */}
      <mesh
        position={[0, 3.0 * hScale, -0.35]}
        scale={[1.55 * rScale * pulse, hScale * (1.02 + 0.05 * Math.sin(t * 19)), 1.35 * rScale]}
      >
        <coneGeometry args={[1.5, 6.4, 16, 1, true]} />
        <meshBasicMaterial
          color={pal.outer}
          transparent
          opacity={0.34}
          depthWrite={false}
          side={THREE.BackSide}
        />
      </mesh>

      {/* Outer saturated anime flame tongues along side & back halo */}
      {outerTongues.map((fg, i) => {
        const wave = 0.84 + 0.22 * Math.sin(t * fg.speed + fg.phase);
        const radius = fg.r * rScale * (0.96 + 0.06 * Math.cos(t * 11 + fg.phase));
        const tongueH = fg.h * hScale * wave;
        const x = Math.cos(fg.angle) * radius;
        const z = -Math.sin(fg.angle) * radius * 0.85 - 0.18;
        return (
          <mesh
            key={`o-${i}`}
            position={[x, tongueH * 0.45, z]}
            rotation={[0.06 * Math.sin(t * 9 + fg.phase), -fg.angle, 0.09 * Math.cos(t * 10 + fg.phase)]}
          >
            <coneGeometry args={[fg.w * rScale, tongueH, 5, 1, true]} />
            <meshBasicMaterial
              color={pal.outer}
              transparent
              opacity={pal.dualShell ? 0.56 : 0.48}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        );
      })}

      {/* Inner core flame tongues (highlights dual-color auras: Blue inside Kaioken/Rage, Silver inside Beast) */}
      {innerTongues.map((fg, i) => {
        const wave = 0.86 + 0.2 * Math.cos(t * fg.speed + fg.phase);
        const radius = fg.r * rScale;
        const tongueH = fg.h * hScale * wave;
        const x = Math.cos(fg.angle) * radius;
        const z = -Math.sin(fg.angle) * radius * 0.75 - 0.12;
        return (
          <mesh
            key={`i-${i}`}
            position={[x, tongueH * 0.44, z]}
            rotation={[0.05 * Math.cos(t * 11 + fg.phase), -fg.angle, 0.07 * Math.sin(t * 12 + fg.phase)]}
          >
            <coneGeometry args={[fg.w * rScale, tongueH, 5, 1, true]} />
            <meshBasicMaterial
              color={pal.inner}
              transparent
              opacity={pal.dualShell ? 0.62 : 0.42}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        );
      })}

      {/* Ground ki pressure rings */}
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, t * 1.6]} scale={[rScale * pulse, rScale * pulse, 1]}>
        <ringGeometry args={[1.55, 2.25, 32]} />
        <meshBasicMaterial
          color={pal.ring}
          transparent
          opacity={0.62}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh
        position={[0, 0.09, 0]}
        rotation={[-Math.PI / 2, 0, -t * 2.1]}
        scale={[rScale * (1.06 + 0.06 * Math.sin(t * 14)), rScale * (1.06 + 0.06 * Math.sin(t * 14)), 1]}
      >
        <ringGeometry args={[2.45, 2.75, 28]} />
        <meshBasicMaterial
          color={pal.inner}
          transparent
          opacity={0.44}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Rising ki sparks / divine starlight motes */}
      {sparks.map((sp, i) => {
        const life = (t * sp.speed + sp.offset) % 1;
        const y = 0.4 + life * 6.4 * hScale;
        const swirl = sp.angle + life * 1.3;
        const rad = sp.r * rScale * (1.06 - life * 0.18);
        const fade = Math.sin(life * Math.PI);
        const isStar = pal.starlight && i % 2 === 0;
        const sx = Math.cos(swirl) * rad;
        const sz = Math.sin(swirl) * rad;
        // Skip sparks directly in front of the nose/eyes
        if (sz > 0.9 && Math.abs(sx) < 0.85 && y > 3.2 && y < 5.0) return null;
        return (
          <mesh
            key={`s-${i}`}
            position={[sx, y, sz]}
            rotation={[t * 3 + i, t * 2, i]}
            scale={
              isStar
                ? [sp.size * 1.35, sp.size * 1.35, sp.size * 1.35]
                : [sp.size * 0.65, sp.size * 3.1, sp.size * 0.65]
            }
          >
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial
              color={isStar ? '#ffffff' : pal.spark}
              transparent
              opacity={0.85 * fade}
              depthWrite={false}
            />
          </mesh>
        );
      })}

      {/* Crackling 3D Bio-Lightning Arcs (SSJ2, SSJ3, SSBE, Kaioken, Rage, LSSJ, Beast, Ultra Ego) */}
      {pal.lightning &&
        bolts.map((b, i) => (
          <group key={`b-${i}`} position={b.pos} rotation={b.rot}>
            <mesh position={[0, b.len * 0.26, 0]} rotation={[0, 0, 0.32]}>
              <cylinderGeometry args={[0.036, 0.048, b.len * 0.64, 4]} />
              <meshBasicMaterial
                color={pal.lightning}
                transparent
                opacity={0.95}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0.14, -b.len * 0.22, 0]} rotation={[0, 0, -0.38]}>
              <cylinderGeometry args={[0.024, 0.034, b.len * 0.58, 4]} />
              <meshBasicMaterial
                color="#ffffff"
                transparent
                opacity={0.92}
                depthWrite={false}
              />
            </mesh>
          </group>
        ))}
    </group>
  );
};

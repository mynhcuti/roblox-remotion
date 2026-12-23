import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame, useVideoConfig} from 'remotion';

export type CombatVfxKind =
  | 'slash_arc'
  | 'multi_slash'
  | 'shockwave_ring'
  | 'hit_sparks'
  | 'ground_crater'
  | 'dash_trail'
  | 'dust_puff'
  | 'moon_backdrop'
  | 'void_backdrop';

export interface CombatVfxEvent {
  kind: CombatVfxKind;
  /** Seconds relative to current shot start (default 0) */
  atSec?: number;
  /** Effect lifetime in seconds (default 0.65) */
  durationSec?: number;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  color?: string;
  /** For shockwave_ring: 'expand' bursts outward on impact, 'tighten' coils inward on charge */
  mode?: 'expand' | 'tighten';
}

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SlashArcEffect: React.FC<{
  p: number;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  color: string;
}> = ({p, position, rotation, scale, color}) => {
  const easeOut = 1 - Math.pow(1 - p, 3);
  const fade = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);
  const sweep = -1.1 + easeOut * 2.2;
  const s = scale * (0.7 + easeOut * 0.65);

  return (
    <group position={position} rotation={rotation} scale={s}>
      <group rotation={[0, 0, sweep]}>
        {/* Outer saturated anime neon trail */}
        <mesh>
          <torusGeometry args={[2.35, 0.24 * (1 - p * 0.45), 10, 32, Math.PI * 1.15]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={fade * 0.88}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        {/* Razor-sharp white energy core */}
        <mesh>
          <torusGeometry args={[2.35, 0.095 * (1 - p * 0.35), 8, 28, Math.PI * 1.02]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={fade}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>
      <pointLight color={color} intensity={fade * 14} distance={14} />
    </group>
  );
};

const MultiSlashEffect: React.FC<{
  p: number;
  position: [number, number, number];
  scale: number;
  color: string;
}> = ({p, position, scale, color}) => {
  const arcs = useMemo(
    () => [
      {start: 0.0, rot: [0.25, 0.1, 0.45] as [number, number, number], off: [0, 0.2, 0.2] as [number, number, number]},
      {start: 0.12, rot: [-0.35, -0.2, -0.85] as [number, number, number], off: [0.3, -0.1, 0.1] as [number, number, number]},
      {start: 0.24, rot: [0.5, 0.35, 1.35] as [number, number, number], off: [-0.25, 0.35, 0] as [number, number, number]},
      {start: 0.36, rot: [-0.2, 0.4, -1.65] as [number, number, number], off: [0.15, 0.0, -0.2] as [number, number, number]},
      {start: 0.48, rot: [0.65, -0.35, 0.15] as [number, number, number], off: [-0.2, -0.2, 0.25] as [number, number, number]},
      {start: 0.58, rot: [-0.55, 0.25, 2.2] as [number, number, number], off: [0.0, 0.4, 0.0] as [number, number, number]},
    ],
    [],
  );

  return (
    <group position={position}>
      {arcs.map((a, idx) => {
        const localP = (p - a.start) / 0.42;
        if (localP < 0 || localP > 1) return null;
        return (
          <SlashArcEffect
            key={idx}
            p={localP}
            position={a.off}
            rotation={a.rot}
            scale={scale * (0.9 + (idx % 3) * 0.18)}
            color={idx % 2 === 0 ? color : '#ffffff'}
          />
        );
      })}
    </group>
  );
};

const ShockwaveRingEffect: React.FC<{
  p: number;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  color: string;
  mode: 'expand' | 'tighten';
}> = ({p, position, rotation, scale, color, mode}) => {
  const fade = mode === 'tighten' ? Math.sin(p * Math.PI) : Math.max(0, 1 - p * 0.95);

  const rings = [0, 0.16, 0.32];
  return (
    <group position={position} rotation={rotation}>
      {rings.map((delay, i) => {
        const lp = THREE.MathUtils.clamp((p - delay) / (1 - delay), 0, 1);
        if (lp <= 0 || lp >= 1) return null;
        const le = 1 - Math.pow(1 - lp, 3);
        const rScale =
          mode === 'tighten'
            ? scale * (3.6 - le * 2.95)
            : scale * (0.45 + le * (5.2 - i * 0.9));
        const op = mode === 'tighten' ? Math.sin(lp * Math.PI) * 0.9 : (1 - lp) * 0.92;
        return (
          <group key={i} scale={rScale}>
            <mesh>
              <torusGeometry args={[1.0, 0.075 / Math.max(0.5, rScale * 0.35), 10, 40]} />
              <meshBasicMaterial
                color={i === 0 ? '#ffffff' : color}
                transparent
                opacity={op}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          </group>
        );
      })}
      <pointLight color={color} intensity={fade * 16} distance={18} />
    </group>
  );
};

const HitSparksEffect: React.FC<{
  p: number;
  position: [number, number, number];
  scale: number;
  color: string;
}> = ({p, position, scale, color}) => {
  const sparks = useMemo(() => {
    const rand = seededRand(7741);
    return Array.from({length: 14}, () => {
      const theta = rand() * Math.PI * 2;
      const phi = (rand() - 0.5) * Math.PI * 0.85;
      const speed = 2.4 + rand() * 3.8;
      const len = 0.55 + rand() * 0.95;
      return {
        dir: new THREE.Vector3(Math.cos(theta) * Math.cos(phi), Math.sin(phi), Math.sin(theta) * Math.cos(phi)),
        speed,
        len,
      };
    });
  }, []);

  const ease = 1 - Math.pow(1 - p, 2.6);
  const fade = Math.max(0, 1 - p);
  const flashScale = scale * (1.8 * (1 - p * 0.85));

  return (
    <group position={position}>
      {/* Bright anime star flash at exact impact point */}
      {p < 0.45 && (
        <group scale={flashScale}>
          <mesh>
            <octahedronGeometry args={[0.42, 0]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={(1 - p / 0.45) * 0.95} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <mesh scale={[4.5, 0.18, 0.18]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={(1 - p / 0.45) * 0.95} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <mesh scale={[0.18, 4.5, 0.18]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshBasicMaterial color={color} transparent opacity={(1 - p / 0.45) * 0.95} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      )}
      {sparks.map((sp, i) => {
        const dist = ease * sp.speed * scale;
        const pos: [number, number, number] = [sp.dir.x * dist, sp.dir.y * dist, sp.dir.z * dist];
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sp.dir);
        return (
          <mesh key={i} position={pos} quaternion={q}>
            <boxGeometry args={[0.075 * scale, sp.len * scale * (1 - p * 0.5), 0.075 * scale]} />
            <meshBasicMaterial
              color={i % 3 === 0 ? '#ffffff' : color}
              transparent
              opacity={fade}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        );
      })}
      <pointLight color={color} intensity={fade * 18} distance={14} />
    </group>
  );
};

const GroundCraterEffect: React.FC<{
  p: number;
  position: [number, number, number];
  scale: number;
  color: string;
}> = ({p, position, scale, color}) => {
  const {pillars, debris, cracks} = useMemo(() => {
    const rand = seededRand(90210);
    const pillarsList = Array.from({length: 10}, (_, i) => {
      const a = (i / 10) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const r = 1.65 + rand() * 1.45;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        h: 1.1 + rand() * 1.6,
        w: 0.55 + rand() * 0.55,
        tiltX: Math.sin(a) * (0.28 + rand() * 0.26),
        tiltZ: -Math.cos(a) * (0.28 + rand() * 0.26),
        rotY: a,
      };
    });
    const debrisList = Array.from({length: 16}, () => {
      const a = rand() * Math.PI * 2;
      const spd = 2.0 + rand() * 4.5;
      return {
        vx: Math.cos(a) * spd,
        vz: Math.sin(a) * spd,
        vy: 4.5 + rand() * 5.8,
        size: 0.24 + rand() * 0.36,
        spin: (rand() - 0.5) * 9,
      };
    });
    const cracksList = Array.from({length: 8}, (_, i) => ({
      angle: (i / 8) * Math.PI * 2 + (rand() - 0.5) * 0.2,
      len: 2.2 + rand() * 2.4,
    }));
    return {pillars: pillarsList, debris: debrisList, cracks: cracksList};
  }, []);

  const rise = Math.min(1, p / 0.18);
  const riseEase = 1 - Math.pow(1 - rise, 3);
  const fade = p > 0.78 ? Math.max(0, 1 - (p - 0.78) / 0.22) : 1;

  return (
    <group position={position} scale={scale}>
      {/* Glowing magma / lightning fissure cracks radiating on ground */}
      {cracks.map((c, i) => (
        <mesh key={`c-${i}`} position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, c.angle]}>
          <planeGeometry args={[c.len * riseEase, 0.14]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={fade * 0.92}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}
      {/* Erupting jagged 3D Roblox rock pillars */}
      {pillars.map((pl, i) => (
        <mesh
          key={`p-${i}`}
          position={[pl.x, (pl.h * riseEase) / 2 - 0.15, pl.z]}
          rotation={[pl.tiltX, pl.rotY, pl.tiltZ]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[pl.w, pl.h * riseEase, pl.w]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#475569' : '#334155'} roughness={0.85} transparent opacity={fade} />
        </mesh>
      ))}
      {/* Ballistic exploding 3D Roblox debris cubes */}
      {debris.map((d, i) => {
        const t = p * 1.15;
        const y = Math.max(0.15, d.vy * t - 6.8 * t * t);
        return (
          <mesh
            key={`d-${i}`}
            position={[d.vx * t, y, d.vz * t]}
            rotation={[d.spin * t, d.spin * t * 0.7, 0]}
            castShadow
          >
            <boxGeometry args={[d.size, d.size, d.size]} />
            <meshStandardMaterial color={i % 3 === 0 ? '#64748b' : '#334155'} roughness={0.8} transparent opacity={fade} />
          </mesh>
        );
      })}
      <pointLight position={[0, 1.2, 0]} color={color} intensity={fade * 14 * (1 - p * 0.5)} distance={18} />
    </group>
  );
};

const DashTrailEffect: React.FC<{
  p: number;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  color: string;
}> = ({p, position, rotation, scale, color}) => {
  const fade = Math.max(0, 1 - p);
  const streaks = [
    {y: 3.6, x: 0.45, len: 5.5},
    {y: 2.8, x: -0.5, len: 6.8},
    {y: 2.0, x: 0.2, len: 7.4},
    {y: 1.2, x: -0.35, len: 5.8},
    {y: 0.25, x: 0, len: 6.5},
  ];
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {streaks.map((s, i) => (
        <mesh key={i} position={[s.x, s.y, -s.len * 0.35 - p * 1.8]}>
          <boxGeometry args={[0.11, 0.11, s.len * (1 - p * 0.35)]} />
          <meshBasicMaterial
            color={i % 2 === 0 ? '#ffffff' : color}
            transparent
            opacity={fade * 0.88}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
};

const DustPuffEffect: React.FC<{
  p: number;
  position: [number, number, number];
  scale: number;
}> = ({p, position, scale}) => {
  const puffs = useMemo(() => {
    const rand = seededRand(5150);
    return Array.from({length: 8}, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      return {dx: Math.cos(a) * (1.2 + rand() * 1.4), dz: Math.sin(a) * (1.2 + rand() * 1.4), r: 0.45 + rand() * 0.4};
    });
  }, []);
  const ease = 1 - Math.pow(1 - p, 2.4);
  const fade = Math.max(0, 1 - p);
  return (
    <group position={position} scale={scale}>
      {puffs.map((pf, i) => (
        <mesh key={i} position={[pf.dx * ease, 0.35 + ease * 0.9, pf.dz * ease]} scale={pf.r * (0.6 + ease * 1.2)}>
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.95} transparent opacity={fade * 0.65} />
        </mesh>
      ))}
    </group>
  );
};

export const CombatVFXLayer: React.FC<{
  events?: CombatVfxEvent[];
  shotStartFrame: number;
}> = ({events, shotStartFrame}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  if (!events || events.length === 0) return null;
  const elapsedSec = (frame - shotStartFrame) / fps;

  return (
    <>
      {events.map((ev, idx) => {
        const start = ev.atSec ?? 0;
        const dur = Math.max(0.08, ev.durationSec ?? 0.65);
        if (ev.kind === 'void_backdrop') {
          if (elapsedSec < start || elapsedSec > start + dur) return null;
          return (
            <mesh key={`void-${idx}`} position={ev.position}>
              <sphereGeometry args={[75, 16, 12]} />
              <meshBasicMaterial color="#030408" side={THREE.BackSide} />
            </mesh>
          );
        }
        if (ev.kind === 'moon_backdrop') {
          if (elapsedSec < start || elapsedSec > start + dur) return null;
          const sc = ev.scale ?? 1;
          return (
            <group key={`moon-${idx}`} position={ev.position} scale={sc}>
              <mesh>
                <sphereGeometry args={[8.5, 28, 24]} />
                <meshBasicMaterial color={ev.color ?? '#fef3c7'} />
              </mesh>
              <pointLight color={ev.color ?? '#fde68a'} intensity={22} distance={60} />
            </group>
          );
        }

        const p = (elapsedSec - start) / dur;
        if (p < 0 || p > 1) return null;
        const rot = ev.rotation ?? [0, 0, 0];
        const sc = ev.scale ?? 1;
        const col = ev.color ?? '#38bdf8';

        switch (ev.kind) {
          case 'slash_arc':
            return <SlashArcEffect key={idx} p={p} position={ev.position} rotation={rot} scale={sc} color={col} />;
          case 'multi_slash':
            return <MultiSlashEffect key={idx} p={p} position={ev.position} scale={sc} color={col} />;
          case 'shockwave_ring':
            return (
              <ShockwaveRingEffect
                key={idx}
                p={p}
                position={ev.position}
                rotation={rot}
                scale={sc}
                color={col}
                mode={ev.mode ?? 'expand'}
              />
            );
          case 'hit_sparks':
            return <HitSparksEffect key={idx} p={p} position={ev.position} scale={sc} color={col} />;
          case 'ground_crater':
            return <GroundCraterEffect key={idx} p={p} position={ev.position} scale={sc} color={col} />;
          case 'dash_trail':
            return <DashTrailEffect key={idx} p={p} position={ev.position} rotation={rot} scale={sc} color={col} />;
          case 'dust_puff':
            return <DustPuffEffect key={idx} p={p} position={ev.position} scale={sc} />;
          default:
            return null;
        }
      })}
    </>
  );
};

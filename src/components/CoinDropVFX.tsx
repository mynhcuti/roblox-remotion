import React, {useMemo} from 'react';
import * as THREE from 'three';

export interface CoinDropEvent {
  /** World-space spawn point (e.g. mid-air beside cheek/hand or above street) */
  from: [number, number, number];
  /** World-space landing point (hand, desk, or ground y=0.06) */
  to: [number, number, number];
  /** Spawn time in seconds relative to shot start */
  atSec: number;
  /** Gravity fall duration in seconds (default 0.38s) */
  fallSec?: number;
  /** Number of coins in this burst (default 1; >1 creates a staggered shower!) */
  count?: number;
  /** Scatter radius in studs when count > 1 (default 1.4) */
  spread?: number;
  /** Visual scale multiplier (default 1.0 => chunky 0.42-stud radius coin) */
  scale?: number;
  /** Render coins already resting on ground/desk from frame 0 (persistent accumulation) */
  settledOnly?: boolean;
}

/**
 * Deterministic hash so multi-coin bursts scatter identically across parallel Remotion renders.
 */
function detRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Builds a crisp 4-point cartoon golden star shape (matching @rotoichoi coin impact flash).
 */
function buildFourPointStarGeometry(outerR: number, innerR: number): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

/**
 * Chunky beveled 3D Roblox gold coin (raised darker-gold outer rim + bright satin inner disc + subtle $ bar)
 * Engineered to stay bright yellow-gold in daylight, sunset, classroom, AND dark night rooms.
 */
const ChunkyGoldCoin: React.FC<{
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  opacity?: number;
}> = ({position, rotation, scale, opacity = 1}) => {
  const transparent = opacity < 0.99;
  return (
    <group position={position} rotation={rotation} scale={[scale, scale, scale]}>
      {/* Outer thick beveled rim */}
      <mesh castShadow={!transparent} receiveShadow={!transparent}>
        <cylinderGeometry args={[0.42, 0.42, 0.12, 24]} />
        <meshStandardMaterial
          color="#c89a14"
          emissive="#8a6204"
          emissiveIntensity={0.28}
          roughness={0.32}
          metalness={0.32}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
      {/* Top bright satin recessed face */}
      <mesh position={[0, 0.052, 0]}>
        <cylinderGeometry args={[0.34, 0.34, 0.03, 24]} />
        <meshStandardMaterial
          color="#f7d32e"
          emissive="#e6b212"
          emissiveIntensity={0.36}
          roughness={0.26}
          metalness={0.22}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
      {/* Bottom bright satin recessed face */}
      <mesh position={[0, -0.052, 0]}>
        <cylinderGeometry args={[0.34, 0.34, 0.03, 24]} />
        <meshStandardMaterial
          color="#f7d32e"
          emissive="#e6b212"
          emissiveIntensity={0.36}
          roughness={0.26}
          metalness={0.22}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
      {/* Crisp highlight rim bevel ring (readable silhouette at any angle) */}
      <mesh position={[0, 0.058, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.38, 0.026, 8, 24]} />
        <meshStandardMaterial
          color="#fff29c"
          emissive="#fde047"
          emissiveIntensity={0.55}
          roughness={0.2}
          metalness={0.18}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
      {/* Subtle raised center dollar bar on top & bottom */}
      <mesh position={[0, 0.07, 0]}>
        <boxGeometry args={[0.075, 0.02, 0.32]} />
        <meshStandardMaterial
          color="#d99f0b"
          emissive="#b47d04"
          emissiveIntensity={0.22}
          roughness={0.3}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[0, 0.07, 0]}>
        <boxGeometry args={[0.2, 0.02, 0.07]} />
        <meshStandardMaterial
          color="#d99f0b"
          emissive="#b47d04"
          emissiveIntensity={0.22}
          roughness={0.3}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
    </group>
  );
};

interface SingleCoinInstance {
  key: string;
  from: [number, number, number];
  to: [number, number, number];
  atSec: number;
  fallSec: number;
  scale: number;
  seed: number;
  settledOnly: boolean;
}

/**
 * Renders @rotoichoi-style physical 3D gold coins:
 * gravity drop + fast 3D tumble + translucent motion-blur trail + damped bounce + 4-point cartoon golden star flash!
 */
export const CoinDropVFX: React.FC<{
  events?: CoinDropEvent[];
  shotElapsedSec: number;
}> = ({events, shotElapsedSec}) => {
  const outerStarGeo = useMemo(() => buildFourPointStarGeometry(0.62, 0.16), []);
  const innerStarGeo = useMemo(() => buildFourPointStarGeometry(0.36, 0.09), []);

  const instances = useMemo<SingleCoinInstance[]>(() => {
    if (!events?.length) return [];
    const out: SingleCoinInstance[] = [];
    events.forEach((ev, evIdx) => {
      const count = Math.max(1, Math.min(24, ev.count ?? 1));
      const spread = ev.spread ?? 1.4;
      const fallSec = ev.fallSec ?? 0.38;
      const scale = ev.scale ?? 1.0;
      for (let i = 0; i < count; i++) {
        const seed = evIdx * 97 + i * 31 + 7;
        const angle = detRand(seed) * Math.PI * 2;
        const dist = count === 1 ? 0 : (0.25 + detRand(seed + 1) * 0.75) * spread;
        const ox = Math.cos(angle) * dist;
        const oz = Math.sin(angle) * dist;
        const stagger = count === 1 ? 0 : i * 0.09 + detRand(seed + 2) * 0.04;
        out.push({
          key: `coin_${evIdx}_${i}`,
          from: [ev.from[0] + ox * 0.5, ev.from[1] + detRand(seed + 3) * 0.6, ev.from[2] + oz * 0.5],
          to: [ev.to[0] + ox, ev.to[1] + (count > 3 ? (i % 2) * 0.02 : 0), ev.to[2] + oz],
          atSec: ev.atSec + stagger,
          fallSec: fallSec * (0.9 + detRand(seed + 4) * 0.22),
          scale: scale * (count === 1 ? 1 : 0.88 + detRand(seed + 5) * 0.2),
          seed,
          settledOnly: Boolean(ev.settledOnly),
        });
      }
    });
    return out;
  }, [events]);

  if (!instances.length) return null;

  return (
    <group name="CoinDropVFX">
      {instances.map((c) => {
        if (c.settledOnly) {
          return (
            <ChunkyGoldCoin
              key={c.key}
              position={c.to}
              rotation={[0, detRand(c.seed + 9) * Math.PI * 2, 0]}
              scale={c.scale}
            />
          );
        }

        const dt = shotElapsedSec - c.atSec;
        if (dt < 0) return null;

        const baseSpinYaw = detRand(c.seed + 6) * Math.PI * 2;

        // Stage 1: Gravity fall with fast 3D tumble + 3 translucent motion-blur ghost coins
        if (dt < c.fallSec) {
          const u = dt / c.fallSec;
          const easeY = u * u; // true gravity acceleration (g*t^2 / 2)
          const cx = THREE.MathUtils.lerp(c.from[0], c.to[0], u);
          const cy = THREE.MathUtils.lerp(c.from[1], c.to[1], easeY);
          const cz = THREE.MathUtils.lerp(c.from[2], c.to[2], u);
          const rx = u * Math.PI * 3.2 + 0.6;
          const rz = u * Math.PI * 1.4;

          // Motion blur ghost trail trailing above the rapidly falling coin
          const ghosts = [0.055, 0.11, 0.165].map((lag, idx) => {
            const gu = Math.max(0, u - lag);
            if (gu <= 0.01) return null;
            const gEaseY = gu * gu;
            return (
              <ChunkyGoldCoin
                key={`${c.key}_g${idx}`}
                position={[
                  THREE.MathUtils.lerp(c.from[0], c.to[0], gu),
                  THREE.MathUtils.lerp(c.from[1], c.to[1], gEaseY),
                  THREE.MathUtils.lerp(c.from[2], c.to[2], gu),
                ]}
                rotation={[gu * Math.PI * 3.2 + 0.6, baseSpinYaw, gu * Math.PI * 1.4]}
                scale={c.scale * (0.98 - idx * 0.04)}
                opacity={0.34 - idx * 0.1}
              />
            );
          });

          return (
            <group key={c.key}>
              {ghosts}
              <ChunkyGoldCoin position={[cx, cy, cz]} rotation={[rx, baseSpinYaw, rz]} scale={c.scale} />
            </group>
          );
        }

        // Stage 2: Damped impact bounce + rim wobble settling flat + 4-point cartoon golden star flash!
        const impactDt = dt - c.fallSec;
        const bounceH = impactDt < 0.55 ? Math.abs(Math.sin(impactDt * 18.5)) * Math.exp(-impactDt * 6.5) * 0.42 : 0;
        const wobbleTilt = impactDt < 0.5 ? Math.cos(impactDt * 22) * Math.exp(-impactDt * 7.2) * 0.34 : 0;
        const finalPos: [number, number, number] = [c.to[0], c.to[1] + bounceH, c.to[2]];
        const finalRot: [number, number, number] = [wobbleTilt, baseSpinYaw, wobbleTilt * 0.65];

        // Signature 4-point cartoon golden star flash (first 0.16s / ~5 frames on impact!)
        const starDur = 0.16;
        const showStar = impactDt >= 0 && impactDt < starDur;
        const starU = showStar ? impactDt / starDur : 0;
        const starScale = showStar
          ? (starU < 0.35 ? starU / 0.35 : 1 - (starU - 0.35) / 0.65) * 1.35 * c.scale
          : 0;

        return (
          <group key={c.key}>
            <ChunkyGoldCoin position={finalPos} rotation={finalRot} scale={c.scale} />
            {showStar && starScale > 0.05 && (
              <group position={[c.to[0] + 0.14 * c.scale, c.to[1] + 0.18 * c.scale + bounceH * 0.4, c.to[2] + 0.22 * c.scale]}>
                {/* Crossed 2-plane star so it reads clearly from any camera angle */}
                {[0, Math.PI / 2].map((ry, pi) => (
                  <group key={pi} rotation={[0, ry, starU * 0.45]} scale={[starScale, starScale, starScale]}>
                    <mesh geometry={outerStarGeo}>
                      <meshBasicMaterial color="#ffee44" side={THREE.DoubleSide} />
                    </mesh>
                    <mesh geometry={innerStarGeo} position={[0, 0, 0.01]}>
                      <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} />
                    </mesh>
                  </group>
                ))}
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
};

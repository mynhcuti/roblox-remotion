import React, {useMemo} from 'react';
import * as THREE from 'three';
import {RobloxSkybox} from '../components/RobloxSkybox';
import {NoiseMaterial} from '../materials/robloxMaterials';

export interface DragonBallRageArenaProps {
  zone: 'wasteland' | 'time_chamber';
  timeOfDay?: 'day' | 'sunset';
  /** 0 = intact main boulder, >0 = split halves drifting apart (Hook & Finale) */
  boulderSplit?: number;
  /** 0 = surrounding boulders intact, >0 = shattered flying chunks (Finale) */
  allBouldersShatter?: number;
  /** Current frame for subtle animated energy/hourglass motion */
  frame?: number;
}

const WASTELAND_SPIRES: Array<{pos: [number, number, number]; size: [number, number, number]; rotY: number; color: string}> = [
  {pos: [-22, 11, -24], size: [11, 22, 9], rotY: 0.3, color: '#9e5032'},
  {pos: [-11, 8, -28], size: [9, 16, 8], rotY: -0.2, color: '#a85938'},
  {pos: [6, 13, -30], size: [12, 26, 10], rotY: 0.45, color: '#94482c'},
  {pos: [21, 9.5, -23], size: [10, 19, 9], rotY: -0.35, color: '#a65736'},
  {pos: [-26, 7.5, -6], size: [8, 15, 10], rotY: 0.15, color: '#8f462b'},
  {pos: [25, 8.5, -4], size: [9, 17, 9], rotY: -0.25, color: '#9c4e31'},
  {pos: [-20, 6.5, 16], size: [10, 13, 8], rotY: 0.5, color: '#964b2e'},
  {pos: [20, 7, 17], size: [10, 14, 9], rotY: -0.4, color: '#8c4429'},
];

const TRAINING_BOULDERS: Array<{pos: [number, number, number]; radius: number; dir: [number, number, number]}> = [
  {pos: [-7.5, 1.5, -10.5], radius: 1.7, dir: [-1.2, 1.4, -0.9]},
  {pos: [7.8, 1.8, -11.2], radius: 2.0, dir: [1.3, 1.6, -1.1]},
  {pos: [-10.5, 1.3, -4.5], radius: 1.4, dir: [-1.5, 1.2, -0.3]},
  {pos: [10.8, 1.5, -5.2], radius: 1.6, dir: [1.4, 1.3, -0.4]},
];

const DRAGON_BALL_POSITIONS: Array<[number, number, number]> = [
  [-5.2, 0.32, -8.2],
  [-4.4, 0.32, -8.5],
  [-4.8, 0.32, -7.6],
  [-3.9, 0.32, -8.0],
  [-5.6, 0.32, -7.7],
  [-4.3, 0.32, -7.2],
  [-4.9, 0.72, -8.0],
];

/** Glowing 3D Ki energy sphere or pink bubble */
export const KiBlastOrb: React.FC<{
  position: [number, number, number];
  radius: number;
  color: string;
  coreColor?: string;
  intensity?: number;
}> = ({position, radius, color, coreColor = '#ffffff', intensity = 2.6}) => {
  if (radius <= 0.01) return null;
  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[radius * 0.62, 18, 16]} />
        <meshStandardMaterial color={coreColor} emissive={coreColor} emissiveIntensity={intensity + 0.8} roughness={0.1} />
      </mesh>
      <mesh>
        <sphereGeometry args={[radius, 20, 18]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={intensity}
          transparent
          opacity={0.62}
          roughness={0.15}
        />
      </mesh>
      <pointLight color={color} intensity={radius * 18} distance={radius * 12 + 4} />
    </group>
  );
};

/** Subtle Ultra Instinct silver energy aura rings around Goku */
export const SilverUiAura: React.FC<{
  position: [number, number, number];
  frame: number;
  strength?: number;
}> = ({position, frame, strength = 1}) => {
  if (strength <= 0.01) return null;
  const pulse = 1 + Math.sin(frame * 0.32) * 0.07;
  return (
    <group position={position}>
      <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, frame * 0.1]}>
        <torusGeometry args={[1.65 * pulse, 0.06, 10, 28]} />
        <meshStandardMaterial
          color="#e0f2fe"
          emissive="#bae6fd"
          emissiveIntensity={2.6 * strength}
          transparent
          opacity={0.75 * strength}
        />
      </mesh>
      <mesh position={[0, 2.5, 0]} rotation={[0, frame * 0.14, 0]}>
        <cylinderGeometry args={[1.55 * pulse, 1.9 * pulse, 4.8, 16, 1, true]} />
        <meshStandardMaterial
          color="#f0f9ff"
          emissive="#93c5fd"
          emissiveIntensity={1.6 * strength}
          transparent
          opacity={0.18 * strength}
          side={2}
        />
      </mesh>
      <pointLight position={[0, 2.6, 0]} color="#bae6fd" intensity={20 * strength} distance={10} />
    </group>
  );
};

/**
 * Reusable 3D Dragon Ball Rage Arena:
 * - 'wasteland': Red-rock desert cliffs, training boulders, crater pad, 7 Dragon Balls, painted Day/Sunset skybox.
 * - 'time_chamber': Endless white Hyperbolic Time Chamber floor, palace dome entrance & twin hourglass pillars.
 */
export const DragonBallRageArena: React.FC<DragonBallRageArenaProps> = ({
  zone,
  timeOfDay = 'day',
  boulderSplit = 0,
  allBouldersShatter = 0,
  frame = 0,
}) => {
  const splitClamped = Math.max(0, Math.min(1, boulderSplit));
  const shatterClamped = Math.max(0, Math.min(1, allBouldersShatter));

  const debrisSeeds = useMemo(
    () => [
      {off: [-0.8, 0.4, 0.3], vel: [-2.8, 3.2, 1.4], s: 0.45},
      {off: [0.9, 0.6, -0.2], vel: [3.1, 3.6, -1.1], s: 0.52},
      {off: [-0.3, 1.1, -0.6], vel: [-1.4, 4.2, -2.2], s: 0.38},
      {off: [0.4, 0.9, 0.7], vel: [2.2, 3.8, 2.1], s: 0.42},
      {off: [0.0, 1.4, 0.0], vel: [0.6, 4.8, -1.5], s: 0.35},
    ],
    [],
  );

  if (zone === 'time_chamber') {
    const sandPulse = 0.85 + Math.sin(frame * 0.15) * 0.15;
    return (
      <group>
        {/* Endless luminous white-sky dome for Hyperbolic Time Chamber */}
        <mesh>
          <sphereGeometry args={[95, 24, 16]} />
          <meshBasicMaterial color="#eef4fa" side={THREE.BackSide} />
        </mesh>
        <fog attach="fog" args={['#eef4fa', 26, 72]} />
        <ambientLight intensity={1.15} color="#ffffff" />
        <hemisphereLight args={['#ffffff', '#cbd5e1', 0.9]} />
        <directionalLight position={[10, 22, 12]} intensity={1.1} color="#fffbeb" castShadow />

        {/* Endless white-tiled chamber floor with subtle procedural stone noise */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[160, 160]} />
          <NoiseMaterial kind="concrete" color="#e8eef5" repeat={[40, 40]} bumpScale={0.03} roughness={0.65} />
        </mesh>

        {/* Subtle floor training boundary ring */}
        <mesh position={[0, 0.03, -4]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[5.8, 6.2, 48]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.5} />
        </mesh>

        {/* Iconic Hyperbolic Time Chamber Palace Entrance (back z = -17) */}
        <group position={[0, 0, -17]}>
          {/* Raised marble steps */}
          <mesh position={[0, 0.3, 1.8]} receiveShadow castShadow>
            <boxGeometry args={[14, 0.6, 5.2]} />
            <NoiseMaterial kind="concrete" color="#e2e8f0" repeat={[6, 2]} bumpScale={0.05} />
          </mesh>
          {/* Main white palace facade */}
          <mesh position={[0, 4.8, -1.2]} castShadow receiveShadow>
            <boxGeometry args={[13.5, 9.0, 5.0]} />
            <NoiseMaterial kind="stucco" color="#f8fafc" repeat={[4, 3]} bumpScale={0.04} />
          </mesh>
          {/* Gold-trimmed palace dome */}
          <mesh position={[0, 9.6, -1.2]} castShadow>
            <sphereGeometry args={[4.4, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <NoiseMaterial kind="stucco" color="#e2e8f0" repeat={[3, 2]} bumpScale={0.04} />
          </mesh>
          <mesh position={[0, 14.4, -1.2]}>
            <cylinderGeometry args={[0.12, 0.25, 2.2, 12]} />
            <meshStandardMaterial color="#d97706" metalness={0.5} roughness={0.3} />
          </mesh>
          {/* Heavy wooden chamber double-doors */}
          <mesh position={[0, 3.0, 1.38]} castShadow>
            <boxGeometry args={[3.8, 5.2, 0.28]} />
            <NoiseMaterial kind="wood" color="#7c4a26" repeat={[2, 3]} bumpScale={0.08} />
          </mesh>
          {/* Twin Iconic Hourglass Pillars flanking the doorway */}
          {([-5.6, 5.6] as const).map((px) => (
            <group key={px} position={[px, 0.6, 1.9]}>
              {/* Base & top caps */}
              <mesh position={[0, 0.35, 0]} castShadow>
                <cylinderGeometry args={[1.25, 1.35, 0.7, 16]} />
                <NoiseMaterial kind="metal" color="#0d9488" repeat={[2, 1]} bumpScale={0.05} />
              </mesh>
              <mesh position={[0, 7.65, 0]} castShadow>
                <cylinderGeometry args={[1.35, 1.25, 0.7, 16]} />
                <NoiseMaterial kind="metal" color="#0d9488" repeat={[2, 1]} bumpScale={0.05} />
              </mesh>
              {/* Upper & lower glass cones */}
              <mesh position={[0, 5.6, 0]}>
                <coneGeometry args={[1.05, 3.2, 16]} />
                <meshStandardMaterial color="#e0f2fe" transparent opacity={0.42} roughness={0.12} />
              </mesh>
              <mesh position={[0, 2.4, 0]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[1.05, 3.2, 16]} />
                <meshStandardMaterial color="#e0f2fe" transparent opacity={0.42} roughness={0.12} />
              </mesh>
              {/* Glowing golden sand stream inside hourglass */}
              <mesh position={[0, 4.0, 0]}>
                <cylinderGeometry args={[0.14 * sandPulse, 0.55, 3.4, 12]} />
                <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.65} roughness={0.4} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    );
  }

  const isSunset = timeOfDay === 'sunset';

  return (
    <group>
      <RobloxSkybox mode={isSunset ? 'sunset' : 'day'} />
      <ambientLight intensity={isSunset ? 0.55 : 0.78} color={isSunset ? '#fed7aa' : '#fff7ed'} />
      <hemisphereLight
        args={[isSunset ? '#fb923c' : '#93c5fd', isSunset ? '#7c2d12' : '#9a5534', isSunset ? 0.75 : 0.85]}
      />
      <directionalLight
        position={isSunset ? [-16, 12, -14] : [14, 24, 16]}
        intensity={isSunset ? 1.55 : 1.4}
        color={isSunset ? '#fdba74' : '#fffbeb'}
        castShadow
      />

      {/* Red-ochre rocky Wasteland desert ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[180, 180]} />
        <NoiseMaterial
          kind="concrete"
          color={isSunset ? '#a85732' : '#c47547'}
          repeat={[34, 34]}
          bumpScale={0.15}
          roughness={0.9}
        />
      </mesh>

      {/* Dusty central sparring ring / battle crater */}
      <mesh position={[0, 0.04, -5.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[7.2, 36]} />
        <NoiseMaterial
          kind="asphalt"
          color={isSunset ? '#8a4424' : '#a85f38'}
          repeat={[6, 6]}
          bumpScale={0.12}
          roughness={0.95}
        />
      </mesh>

      {/* Perimeter rocky canyon mesas & Dragon Ball crags (tapered stone, never brick!) */}
      {WASTELAND_SPIRES.map((sp, i) => (
        <group key={i} position={sp.pos} rotation={[0, sp.rotY, 0]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[sp.size[0] * 0.42, sp.size[0] * 0.68, sp.size[1], 7]} />
            <NoiseMaterial
              kind="concrete"
              color={isSunset ? '#8a4024' : sp.color}
              repeat={[3, 4]}
              bumpScale={0.18}
              roughness={0.94}
            />
          </mesh>
          {/* Layered flat desert mesa cap */}
          <mesh position={[0, sp.size[1] * 0.52, 0]} castShadow>
            <cylinderGeometry args={[sp.size[0] * 0.34, sp.size[0] * 0.44, sp.size[1] * 0.14, 7]} />
            <NoiseMaterial kind="concrete" color={isSunset ? '#a8522d' : '#bf7146'} repeat={[2, 1]} bumpScale={0.14} />
          </mesh>
        </group>
      ))}

      {/* Main Hero Training Boulder (splits in half on Goku's hook punch / shatters on Finale!) */}
      <group position={[0.2, 0, -9.2]}>
        {/* Left half */}
        <mesh
          position={[-0.78 - splitClamped * 1.45, 1.55 + splitClamped * 0.35 - shatterClamped * 0.4, -splitClamped * 0.4]}
          rotation={[splitClamped * 0.2, 0, splitClamped * 0.38]}
          scale={Math.max(0.01, 1 - shatterClamped * 0.85)}
          castShadow
          receiveShadow
        >
          <dodecahedronGeometry args={[1.65, 0]} />
          <NoiseMaterial kind="concrete" color={isSunset ? '#6b4230' : '#7d5440'} repeat={[2, 2]} bumpScale={0.16} />
        </mesh>
        {/* Right half */}
        <mesh
          position={[0.78 + splitClamped * 1.55, 1.55 + splitClamped * 0.25 - shatterClamped * 0.4, splitClamped * 0.35]}
          rotation={[-splitClamped * 0.18, 0.4, -splitClamped * 0.42]}
          scale={Math.max(0.01, 1 - shatterClamped * 0.85)}
          castShadow
          receiveShadow
        >
          <dodecahedronGeometry args={[1.65, 0]} />
          <NoiseMaterial kind="concrete" color={isSunset ? '#6b4230' : '#7d5440'} repeat={[2, 2]} bumpScale={0.16} />
        </mesh>
        {/* Flying impact shards when splitting/shattering */}
        {(splitClamped > 0.05 || shatterClamped > 0.05) &&
          debrisSeeds.map((d, idx) => {
            const t = Math.max(splitClamped, shatterClamped);
            const yArc = Math.max(0.2, d.off[1] + d.vel[1] * t - 2.6 * t * t);
            return (
              <mesh
                key={idx}
                position={[d.off[0] + d.vel[0] * t, yArc, d.off[2] + d.vel[2] * t]}
                rotation={[t * 4 + idx, t * 3, idx]}
                castShadow
              >
                <dodecahedronGeometry args={[d.s, 0]} />
                <NoiseMaterial kind="concrete" color="#7d5440" repeat={[1, 1]} bumpScale={0.12} />
              </mesh>
            );
          })}
      </group>

      {/* Secondary Wasteland Training Boulders (shatter across canyon on Huss's final wave!) */}
      {TRAINING_BOULDERS.map((b, i) => (
        <mesh
          key={i}
          position={[
            b.pos[0] + b.dir[0] * shatterClamped * 4.5,
            Math.max(0.3, b.pos[1] + b.dir[1] * shatterClamped * 3.8 - 2.8 * shatterClamped * shatterClamped),
            b.pos[2] + b.dir[2] * shatterClamped * 4.5,
          ]}
          rotation={[shatterClamped * 2.5 + i, shatterClamped * 3.2, i * 0.5]}
          scale={Math.max(0.18, 1 - shatterClamped * 0.55)}
          castShadow
          receiveShadow
        >
          <dodecahedronGeometry args={[b.radius, 0]} />
          <NoiseMaterial kind="concrete" color={isSunset ? '#734734' : '#8a5d46'} repeat={[2, 2]} bumpScale={0.15} />
        </mesh>
      ))}

      {/* 7 Glowing Orange Dragon Balls clustered on a rocky ledge (iconic Dragon Ball Rage touch) */}
      {DRAGON_BALL_POSITIONS.map((p, i) => (
        <mesh key={i} position={p} castShadow>
          <sphereGeometry args={[0.28, 16, 14]} />
          <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={0.65} roughness={0.18} />
        </mesh>
      ))}
    </group>
  );
};

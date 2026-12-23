import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';

function makeAuraDialTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(256, 256, 248, 0, Math.PI * 2);
  ctx.fill();

  // Safe green/cyan arc (left), yellow warning, red >100 danger arc (right)
  const drawArc = (startDeg: number, endDeg: number, color: string) => {
    ctx.beginPath();
    ctx.arc(256, 256, 188, (startDeg * Math.PI) / 180, (endDeg * Math.PI) / 180);
    ctx.strokeStyle = color;
    ctx.lineWidth = 34;
    ctx.stroke();
  };
  drawArc(150, 255, '#22d3ee');
  drawArc(255, 315, '#facc15');
  drawArc(315, 390, '#ef4444');

  // Tick marks
  for (let i = 0; i <= 12; i++) {
    const a = ((150 + (i / 12) * 240) * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 155, 256 + Math.sin(a) * 155);
    ctx.lineTo(256 + Math.cos(a) * 208, 256 + Math.sin(a) * 208);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = i % 4 === 0 ? 8 : 4;
    ctx.stroke();
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '900 42px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AURA', 256, 185);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText('0', 112, 345);
  ctx.fillText('50', 256, 108);
  ctx.fillStyle = '#ff4d4d';
  ctx.font = '900 38px "Segoe UI", Arial, sans-serif';
  ctx.fillText('100!', 402, 345);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Giant physical 3D Town Hall Aura Meter (dial 0..150, needle + flashing danger beacons).
 * Pure grounded 3D dial geometry — zero floating cards/UI overlays.
 */
export const TownHallAuraMeter: React.FC<{
  position: [number, number, number];
  level?: number;
  scale?: number;
}> = ({position, level = 22, scale = 1}) => {
  const frame = useCurrentFrame();
  const dialTex = useMemo(() => makeAuraDialTexture(), []);
  const clamped = Math.max(0, Math.min(150, level));
  // 0 -> +120deg (left), 75 -> 0deg (top), 150 -> -120deg (right)
  const jitter = Math.sin(frame * 0.8) * (clamped > 95 ? 0.08 : 0.02);
  const needleRotZ = ((75 - clamped) / 75) * ((120 * Math.PI) / 180) + jitter;
  const danger = clamped > 100;
  const flash = danger && Math.floor(frame / 4) % 2 === 0;

  return (
    <group position={position} scale={scale}>
      {/* Heavy industrial steel backing frame */}
      <mesh position={[0, 0, -0.22]} castShadow>
        <boxGeometry args={[4.4, 4.4, 0.45]} />
        <NoiseMaterial kind="metal" color="#1e293b" metalness={0.7} roughness={0.35} />
      </mesh>
      {/* Circular dial face */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.04]}>
        <cylinderGeometry args={[1.95, 1.95, 0.14, 28]} />
        <NoiseMaterial kind="metal" color="#334155" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, 0.12]}>
        <circleGeometry args={[1.82, 32]} />
        <meshBasicMaterial map={dialTex} />
      </mesh>
      {/* Rotating red needle */}
      <group position={[0, 0, 0.18]} rotation={[0, 0, needleRotZ]}>
        <mesh position={[0, 0.65, 0]}>
          <boxGeometry args={[0.14, 1.45, 0.06]} />
          <meshStandardMaterial
            color="#ff2e2e"
            emissive="#ff1a1a"
            emissiveIntensity={danger ? 1.8 : 0.6}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.24, 0.24, 0.12, 16]} />
          <NoiseMaterial kind="metal" color="#e2e8f0" metalness={0.8} roughness={0.25} />
        </mesh>
      </group>
      {/* Top siren beacons */}
      {[-1.5, 1.5].map((bx, i) => (
        <mesh key={i} position={[bx, 2.45, 0]}>
          <cylinderGeometry args={[0.28, 0.34, 0.55, 12]} />
          <meshStandardMaterial
            color={danger ? '#ff2a2a' : '#22d3ee'}
            emissive={danger ? '#ff1a1a' : '#06b6d4'}
            emissiveIntensity={danger ? (flash ? 3.2 : 0.4) : 0.7}
          />
        </mesh>
      ))}
      {danger && (
        <pointLight position={[0, 2.8, 1.2]} color="#ff2a2a" intensity={flash ? 32 : 6} distance={18} />
      )}
    </group>
  );
};

/**
 * Adorable, hilarious 3D chunky Seal ("one actual literal seal")
 * Can wear tactical night-vision goggles (SEAL squad) OR Mayor's cool sunglasses!
 */
export const ActualSealProp: React.FC<{
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  tactical?: boolean;
  wearingShades?: boolean;
  clapping?: boolean;
  phase?: number;
}> = ({
  position,
  rotation = [0, 0, 0],
  scale = 1,
  tactical = false,
  wearingShades = false,
  clapping = false,
  phase = 0,
}) => {
  const frame = useCurrentFrame();
  const waddle = Math.sin(frame * 0.22 + phase) * 0.08;
  const bob = Math.abs(Math.cos(frame * 0.22 + phase)) * 0.08;
  const clap = clapping ? Math.sin(frame * 0.55 + phase) * 0.45 : Math.sin(frame * 0.18 + phase) * 0.12;

  return (
    <group position={[position[0], position[1] + bob, position[2]]} rotation={[rotation[0], rotation[1], rotation[2] + waddle]} scale={scale}>
      {/* Plump blubbery lower body */}
      <mesh position={[0, 0.65, -0.25]} rotation={[0.4, 0, 0]} scale={[1.05, 0.85, 1.45]} castShadow receiveShadow>
        <sphereGeometry args={[0.92, 18, 14]} />
        <NoiseMaterial kind="stucco" color="#7c8ea6" repeat={[2, 2]} bumpScale={0.05} roughness={0.62} />
      </mesh>
      {/* Cream belly patch */}
      <mesh position={[0, 0.7, 0.25]} rotation={[-0.2, 0, 0]} scale={[0.8, 0.78, 0.75]}>
        <sphereGeometry args={[0.82, 16, 12]} />
        <NoiseMaterial kind="stucco" color="#cbd5e1" bumpScale={0.03} roughness={0.68} />
      </mesh>
      {/* Cute round seal head */}
      <mesh position={[0, 1.55, 0.35]} scale={[1.0, 0.92, 1.0]} castShadow>
        <sphereGeometry args={[0.68, 18, 14]} />
        <NoiseMaterial kind="stucco" color="#8a9cb3" bumpScale={0.04} roughness={0.6} />
      </mesh>
      {/* Snout & shiny black nose */}
      <mesh position={[0, 1.42, 0.92]} scale={[1.1, 0.8, 0.8]}>
        <sphereGeometry args={[0.26, 12, 10]} />
        <NoiseMaterial kind="stucco" color="#cbd5e1" roughness={0.65} />
      </mesh>
      <mesh position={[0, 1.5, 1.12]}>
        <sphereGeometry args={[0.11, 10, 10]} />
        <meshStandardMaterial color="#0f172a" roughness={0.2} />
      </mesh>
      {/* Glossy black eyes */}
      {[-0.24, 0.24].map((ex, i) => (
        <mesh key={i} position={[ex, 1.66, 0.92]}>
          <sphereGeometry args={[0.095, 10, 10]} />
          <meshStandardMaterial color="#090d16" roughness={0.15} />
        </mesh>
      ))}
      {/* Left & Right Flippers */}
      <mesh position={[-0.85, 0.75, 0.35]} rotation={[0.2, 0.3, 0.5 + clap]} scale={[1.2, 0.35, 0.6]} castShadow>
        <sphereGeometry args={[0.45, 12, 10]} />
        <NoiseMaterial kind="stucco" color="#64748b" roughness={0.62} />
      </mesh>
      <mesh position={[0.85, 0.75, 0.35]} rotation={[0.2, -0.3, -0.5 - clap]} scale={[1.2, 0.35, 0.6]} castShadow>
        <sphereGeometry args={[0.45, 12, 10]} />
        <NoiseMaterial kind="stucco" color="#64748b" roughness={0.62} />
      </mesh>
      {/* Rear tail fins */}
      <mesh position={[-0.3, 0.25, -1.55]} rotation={[0.1, 0.4, 0]} scale={[0.7, 0.25, 1.2]} castShadow>
        <sphereGeometry args={[0.42, 10, 8]} />
        <NoiseMaterial kind="stucco" color="#64748b" roughness={0.65} />
      </mesh>
      <mesh position={[0.3, 0.25, -1.55]} rotation={[0.1, -0.4, 0]} scale={[0.7, 0.25, 1.2]} castShadow>
        <sphereGeometry args={[0.42, 10, 8]} />
        <NoiseMaterial kind="stucco" color="#64748b" roughness={0.65} />
      </mesh>

      {/* Optional Tactical SEAL Helmet + Night-Vision Goggles */}
      {tactical && (
        <group position={[0, 1.98, 0.32]}>
          <mesh scale={[1.05, 0.68, 1.05]} castShadow>
            <sphereGeometry args={[0.62, 14, 12]} />
            <NoiseMaterial kind="metal" color="#1e293b" metalness={0.45} roughness={0.5} />
          </mesh>
          {[-0.22, 0.22].map((gx, i) => (
            <mesh key={i} position={[gx, -0.25, 0.62]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.14, 0.14, 0.24, 12]} />
              <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={1.5} />
            </mesh>
          ))}
        </group>
      )}

      {/* Optional Mayor's Cool Sunglasses */}
      {wearingShades && (
        <group position={[0, 1.66, 0.98]}>
          <mesh position={[-0.24, 0, 0]}>
            <boxGeometry args={[0.34, 0.2, 0.08]} />
            <meshStandardMaterial color="#090d16" metalness={0.7} roughness={0.15} />
          </mesh>
          <mesh position={[0.24, 0, 0]}>
            <boxGeometry args={[0.34, 0.2, 0.08]} />
            <meshStandardMaterial color="#090d16" metalness={0.7} roughness={0.15} />
          </mesh>
          <mesh position={[0, 0.04, 0]}>
            <boxGeometry args={[0.22, 0.06, 0.06]} />
            <meshStandardMaterial color="#090d16" />
          </mesh>
        </group>
      )}
    </group>
  );
};

/** 3D Blocky Stylized Roblox Explosion Fireball + Smoke Puffs */
export const RobloxExplosionProp: React.FC<{
  position: [number, number, number];
  progress: number;
  scale?: number;
}> = ({position, progress, scale = 1}) => {
  const p = Math.max(0.05, Math.min(1, progress));
  const grow = Math.sin(p * Math.PI * 0.85) * 1.35 + 0.4;
  const puffs = [
    {pos: [0, 1.4, 0], r: 1.35, color: '#ff6b00', em: '#ff4500'},
    {pos: [-1.0, 1.9, 0.5], r: 0.95, color: '#ffd43b', em: '#ff922b'},
    {pos: [1.1, 2.2, -0.4], r: 1.05, color: '#ff4d00', em: '#e03131'},
    {pos: [0.3, 3.1, 0.3], r: 1.15, color: '#495057', em: '#212529'},
    {pos: [-0.8, 3.6, -0.3], r: 0.95, color: '#64748b', em: '#1e293b'},
  ];

  return (
    <group position={position} scale={scale * grow}>
      {puffs.map((pf, i) => (
        <mesh
          key={i}
          position={[pf.pos[0], pf.pos[1] * (0.7 + p * 0.6), pf.pos[2]]}
          rotation={[p * 2 + i, p * 1.5, 0]}
        >
          <dodecahedronGeometry args={[pf.r, 0]} />
          <meshStandardMaterial
            color={pf.color}
            emissive={pf.em}
            emissiveIntensity={i < 3 ? 1.8 : 0.15}
            roughness={0.6}
          />
        </mesh>
      ))}
      <pointLight position={[0, 2.0, 0.8]} color="#ff7b00" intensity={34 * (1.2 - p * 0.5)} distance={18} />
    </group>
  );
};

/** 3D Bottle Flip Table + Spinning Water Bottle that lands upright */
export const BottleFlipTableProp: React.FC<{
  position: [number, number, number];
  flipProgress: number;
}> = ({position, flipProgress}) => {
  const p = Math.max(0, Math.min(1, flipProgress));
  // Arc up from t=0..0.72, then land solidly upright from t=0.72..1.0
  const airT = Math.min(1, p / 0.72);
  const bottleY = p < 0.72 ? 1.72 + Math.sin(airT * Math.PI) * 2.2 : 1.72;
  const bottleRotX = p < 0.72 ? airT * Math.PI * 2 : 0;
  const landed = p >= 0.72;

  return (
    <group position={position}>
      {/* Wooden sidewalk table */}
      <mesh position={[0, 1.32, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.0, 0.2, 1.4]} />
        <NoiseMaterial kind="wood" color="#8c5a32" repeat={[2, 1]} bumpScale={0.08} roughness={0.82} />
      </mesh>
      {[
        [-0.8, 0.62, -0.5],
        [0.8, 0.62, -0.5],
        [-0.8, 0.62, 0.5],
        [0.8, 0.62, 0.5],
      ].map((lp, idx) => (
        <mesh key={idx} position={lp as [number, number, number]} castShadow>
          <boxGeometry args={[0.16, 1.24, 0.16]} />
          <NoiseMaterial kind="wood" color="#6b4222" roughness={0.85} />
        </mesh>
      ))}

      {/* Plastic Water Bottle */}
      <group position={[0, bottleY, 0]} rotation={[bottleRotX, 0, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.18, 0.18, 0.62, 14]} />
          <meshStandardMaterial color="#74c0fc" emissive="#22d3ee" emissiveIntensity={landed ? 0.65 : 0.2} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.37, 0]}>
          <cylinderGeometry args={[0.08, 0.14, 0.14, 12]} />
          <meshStandardMaterial color="#e0f2fe" roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.46, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.08, 12]} />
          <meshStandardMaterial color="#1d4ed8" roughness={0.35} />
        </mesh>
      </group>

      {/* Glowing impact ring when the bottle lands upright */}
      {landed && (
        <mesh position={[0, 1.44, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.35, 0.65, 24]} />
          <meshBasicMaterial color="#00f5d4" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
};

/** Pair of black sunglasses knocked onto the ground */
export const DroppedShadesProp: React.FC<{position: [number, number, number]; rotY?: number}> = ({
  position,
  rotY = 0.4,
}) => (
  <group position={position} rotation={[0, rotY, 0]}>
    <mesh position={[-0.22, 0.08, 0]} castShadow>
      <boxGeometry args={[0.32, 0.16, 0.07]} />
      <meshStandardMaterial color="#090d16" metalness={0.7} roughness={0.15} />
    </mesh>
    <mesh position={[0.22, 0.08, 0]} castShadow>
      <boxGeometry args={[0.32, 0.16, 0.07]} />
      <meshStandardMaterial color="#090d16" metalness={0.7} roughness={0.15} />
    </mesh>
    <mesh position={[0, 0.1, 0]}>
      <boxGeometry args={[0.22, 0.05, 0.05]} />
      <meshStandardMaterial color="#090d16" />
    </mesh>
  </group>
);

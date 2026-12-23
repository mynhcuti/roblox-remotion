import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {RobloxSkybox} from '../components/RobloxSkybox';
import {NoiseMaterial} from '../materials/robloxMaterials';

/** Generate a crisp physical analog power meter face texture (0, 600, 900 markings — diegetic only!). */
function useMeterDialTexture(removedSiphon: boolean): THREE.CanvasTexture {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    // Warm ivory dial face with subtle aged vignette
    const grad = ctx.createRadialGradient(256, 256, 40, 256, 256, 256);
    grad.addColorStop(0, removedSiphon ? '#f8fafc' : '#fff7dc');
    grad.addColorStop(0.75, removedSiphon ? '#e2e8f0' : '#f1dfb0');
    grad.addColorStop(1, '#c4a96b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Outer brass dial ring
    ctx.strokeStyle = '#3b2e1a';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(256, 256, 232, 0, Math.PI * 2);
    ctx.stroke();

    // Danger zone arc (600 -> 1000)
    const startA = Math.PI * 0.78;
    const endA = Math.PI * 2.22;
    const span = endA - startA;

    ctx.lineWidth = 22;
    ctx.strokeStyle = '#16a34a';
    ctx.beginPath();
    ctx.arc(256, 256, 182, startA, startA + span * 0.58);
    ctx.stroke();

    ctx.strokeStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(256, 256, 182, startA + span * 0.58, startA + span * 0.8);
    ctx.stroke();

    ctx.strokeStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(256, 256, 182, startA + span * 0.8, endA);
    ctx.stroke();

    // Tick marks (0..1000 in 100s)
    for (let i = 0; i <= 10; i++) {
      const a = startA + (i / 10) * span;
      const major = i === 0 || i === 6 || i === 9 || i === 10;
      const r0 = major ? 150 : 164;
      const r1 = 196;
      ctx.strokeStyle = '#1e1b18';
      ctx.lineWidth = major ? 9 : 5;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0);
      ctx.lineTo(256 + Math.cos(a) * r1, 256 + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Crisp diegetic numbers: 0, 600, 900 ONLY
    ctx.fillStyle = '#1e1b18';
    ctx.font = 'bold 50px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labels: Array<[number, string, string]> = [
      [0, '0', '#1e293b'],
      [0.6, '600', '#b45309'],
      [0.9, '900', '#b91c1c'],
    ];
    for (const [frac, txt, col] of labels) {
      const a = startA + frac * span;
      ctx.fillStyle = col;
      ctx.fillText(txt, 256 + Math.cos(a) * 116, 256 + Math.sin(a) * 116);
    }

    // Subtle brass center emblem
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 26px "Arial", sans-serif';
    ctx.fillText(removedSiphon ? 'SAFE' : 'OUTPUT', 256, 355);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [removedSiphon]);
}

function useColumnMarksTexture(): THREE.CanvasTexture {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 256, 1024);
    for (let i = 0; i < 6; i++) {
      const y = 810 - i * 90;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(45, y);
      ctx.lineTo(185, y);
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 42px monospace';
      ctx.fillText(`${8 + i}`, 195, y + 14);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

function useBlueprintMapTexture(): THREE.CanvasTexture {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 384;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(0, 0, 512, 384);
    // Blueprint grid
    ctx.strokeStyle = 'rgba(147,197,253,0.22)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 384);
      ctx.stroke();
    }
    for (let y = 0; y <= 384; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    // Golden Tower -> Siphon Chairs -> Main Pipe -> Workshop Engines
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.strokeRect(180, 32, 152, 84);
    ctx.strokeStyle = '#60a5fa';
    ctx.strokeRect(110, 260, 292, 92);
    // Chairs inside tower
    ctx.fillStyle = '#fbbf24';
    for (let i = 0; i < 4; i++) ctx.fillRect(202 + i * 32, 58, 18, 30);
    // Vertical glowing conduit line
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(256, 116);
    ctx.lineTo(256, 260);
    ctx.stroke();
    // Arrows showing drain direction
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('TOWER CHAIRS', 256, 22);
    ctx.fillText('ENGINES', 256, 315);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

function useNewspaperTexture(seed: number): THREE.CanvasTexture {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = seed % 2 === 0 ? '#e7e0cf' : '#dcd3be';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#4b5563';
    for (let y = 20; y < 240; y += 14) {
      const w = y % 42 === 0 ? 180 : 210;
      ctx.fillRect(18, y, w, 5);
    }
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [seed]);
}

function useNameplateTexture(text: string): THREE.CanvasTexture {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 80;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#b45309';
    ctx.fillRect(0, 0, 256, 80);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 72);
    ctx.fillStyle = '#1c1917';
    ctx.font = 'bold 48px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 42);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [text]);
}

/** Animated glowing energy pulses flowing strictly along a straight 3D metal pipe/cable. */
export const DirectionalEnergyPulses: React.FC<{
  from: [number, number, number];
  to: [number, number, number];
  color?: string;
  count?: number;
  speed?: number;
  radius?: number;
  active?: boolean;
}> = ({from, to, color = '#38bdf8', count = 5, speed = 1.1, radius = 0.14, active = true}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  if (!active) return null;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  return (
    <group>
      {Array.from({length: count}, (_, i) => {
        const p = (t * speed + i / count) % 1;
        const pos: [number, number, number] = [
          from[0] + dx * p,
          from[1] + dy * p,
          from[2] + dz * p,
        ];
        return (
          <mesh key={i} position={pos}>
            <sphereGeometry args={[radius, 12, 12]} />
            <meshBasicMaterial color={color} transparent opacity={0.95} />
          </mesh>
        );
      })}
    </group>
  );
};

/** Sage's iconic red-handled steel wrench. */
export const RedHandleWrenchProp: React.FC<{
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  glowing?: boolean;
}> = ({position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, glowing = false}) => (
  <group position={position} rotation={rotation} scale={scale}>
    {/* Red rubber handle */}
    <mesh position={[0, -0.45, 0]} castShadow>
      <boxGeometry args={[0.16, 0.92, 0.12]} />
      <meshStandardMaterial color="#dc2626" roughness={0.45} />
    </mesh>
    {/* Steel shaft */}
    <mesh position={[0, 0.28, 0]} castShadow>
      <boxGeometry args={[0.12, 0.65, 0.1]} />
      <meshStandardMaterial
        color="#cbd5e1"
        metalness={0.82}
        roughness={0.22}
        emissive={glowing ? '#38bdf8' : '#000000'}
        emissiveIntensity={glowing ? 1.8 : 0}
      />
    </mesh>
    {/* U-shaped open jaw */}
    <mesh position={[-0.14, 0.68, 0]} rotation={[0, 0, 0.25]} castShadow>
      <boxGeometry args={[0.11, 0.34, 0.11]} />
      <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.2} />
    </mesh>
    <mesh position={[0.14, 0.68, 0]} rotation={[0, 0, -0.25]} castShadow>
      <boxGeometry args={[0.11, 0.34, 0.11]} />
      <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.2} />
    </mesh>
  </group>
);

/** Brass wrist cuff (whole pulsing ring OR broken half-cuff with cut copper wire). */
export const BrassWristCuffProp: React.FC<{
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  broken?: boolean;
  pulse?: number;
  engraving?: string;
}> = ({position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, broken = false, pulse = 0, engraving}) => {
  const plateTex = useNameplateTexture(engraving || 'HUSS');
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh castShadow>
        <torusGeometry args={[0.36, 0.08, 12, 24, broken ? Math.PI * 1.1 : Math.PI * 2]} />
        <meshStandardMaterial
          color="#d97706"
          metalness={0.85}
          roughness={0.22}
          emissive={pulse > 0 ? '#fbbf24' : '#000000'}
          emissiveIntensity={pulse * 2.2}
        />
      </mesh>
      {broken && (
        <>
          {/* Severed copper wire dangling cleanly from cut edge */}
          <mesh position={[-0.38, -0.14, 0.02]} rotation={[0, 0, 0.6]}>
            <cylinderGeometry args={[0.028, 0.028, 0.45, 8]} />
            <meshStandardMaterial color="#b45309" metalness={0.75} roughness={0.35} />
          </mesh>
          <mesh position={[-0.24, 0.25, 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.34, 0.12]} />
            <meshStandardMaterial map={plateTex} />
          </mesh>
        </>
      )}
    </group>
  );
};

/** Hard hat falling into Huss's hands after the motor blows through the roof. */
export const HardHatProp: React.FC<{position?: [number, number, number]; rotation?: [number, number, number]; scale?: number}> = ({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}) => (
  <group position={position} rotation={rotation} scale={scale}>
    <mesh castShadow>
      <sphereGeometry args={[0.48, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
      <meshStandardMaterial color="#facc15" roughness={0.35} />
    </mesh>
    <mesh position={[0, 0.02, 0.08]} scale={[1.1, 0.12, 1.3]} castShadow>
      <cylinderGeometry args={[0.52, 0.54, 0.15, 20]} />
      <meshStandardMaterial color="#eab308" roughness={0.4} />
    </mesh>
  </group>
);

/** Six newspaper-wrapped birthday gift boxes, each slightly larger than the previous one! */
export const SixGiftBoxesProp: React.FC<{position?: [number, number, number]; rotation?: [number, number, number]}> = ({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}) => {
  const t0 = useNewspaperTexture(0);
  const t1 = useNewspaperTexture(1);
  const sizes = [0.42, 0.52, 0.62, 0.72, 0.84, 0.96];
  return (
    <group position={position} rotation={rotation}>
      {sizes.map((s, i) => {
        const row = i < 3 ? 0 : 1;
        const col = i % 3;
        const x = (col - 1) * 0.95;
        const z = row * 0.85 - 0.3;
        return (
          <group key={i} position={[x, s * 0.5, z]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[s, s, s]} />
              <meshStandardMaterial map={i % 2 === 0 ? t0 : t1} roughness={0.85} />
            </mesh>
            {/* Small twine bow on lid */}
            <mesh position={[0, s * 0.52, 0]}>
              <torusGeometry args={[s * 0.14, 0.022, 6, 12]} />
              <meshStandardMaterial color="#991b1b" roughness={0.7} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

/** Rolled schematic map lying flat on the workbench. */
export const PipeMapProp: React.FC<{position?: [number, number, number]}> = ({position = [0, 0, 0]}) => {
  const tex = useBlueprintMapTexture();
  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2.8, 2.1]} />
        <meshStandardMaterial map={tex} roughness={0.75} />
      </mesh>
      <mesh position={[-1.4, 0.07, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.07, 0.07, 2.15, 10]} />
        <meshStandardMaterial color="#93c5fd" roughness={0.7} />
      </mesh>
    </group>
  );
};

/** Max's golden brass siphon armor shell (inflated/glowing when full, deflated/smoky after draining!). */
export const GovernorArmorOverlay: React.FC<{
  position?: [number, number, number];
  charge?: number; // 1 = full glowing, 0 = deflated dull
}> = ({position = [0, 0, 0], charge = 1}) => {
  const inflate = 0.72 + charge * 0.34;
  return (
    <group position={position} scale={[inflate, 0.9 + charge * 0.14, inflate]}>
      {/* Chest breastplate */}
      <mesh position={[0, 3.05, 0]} castShadow>
        <boxGeometry args={[2.25, 2.1, 1.35]} />
        <meshStandardMaterial
          color={charge > 0.2 ? '#d97706' : '#57534e'}
          metalness={0.85}
          roughness={charge > 0.2 ? 0.22 : 0.7}
          emissive="#fbbf24"
          emissiveIntensity={charge * 0.55}
        />
      </mesh>
      {/* Glowing energy core */}
      <mesh position={[0, 3.15, 0.71]}>
        <cylinderGeometry args={[0.38, 0.38, 0.12, 20]} />
        <meshStandardMaterial
          color={charge > 0.2 ? '#fef08a' : '#292524'}
          emissive="#f59e0b"
          emissiveIntensity={charge * 2.4}
        />
      </mesh>
      {/* Shoulder pauldrons */}
      {[-1.45, 1.45].map((sx, idx) => (
        <mesh key={idx} position={[sx, 3.85, 0]} castShadow>
          <sphereGeometry args={[0.62, 12, 10]} />
          <meshStandardMaterial
            color={charge > 0.2 ? '#b45309' : '#44403c'}
            metalness={0.85}
            roughness={0.25}
          />
        </mesh>
      ))}
    </group>
  );
};

// ============================================================================
// LOCATION 1: GOLDEN TOWER CEREMONY HALL (Warm Gold Lighting + Meter 0/600/900)
// ============================================================================
export interface CeremonyHallProps {
  /** Dial reading 0..1000 controlling physical needle rotation */
  meterValue: number;
  /** Whether the copper wire is severed */
  wireCut?: boolean;
  /** Trapdoor open factor 0..1 */
  trapdoorOpen?: number;
  /** Round golden elevator door open factor 0..1 */
  elevatorOpen?: number;
  /** Dawn ending mode (siphon block removed, peach sunrise sky) */
  dawnMode?: boolean;
}

export const CeremonyHallSet: React.FC<CeremonyHallProps> = ({
  meterValue,
  wireCut = false,
  trapdoorOpen = 0,
  elevatorOpen = 0,
  dawnMode = false,
}) => {
  const dialTex = useMeterDialTexture(dawnMode);
  // Needle angle mapped 0 -> +130deg (left bottom), 1000 -> -130deg (right bottom)
  // Canvas arc runs startA = 0.78π (bottom-left) clockwise to 2.22π (bottom-right)
  const clamped = Math.max(0, Math.min(1000, meterValue));
  const needleRotZ = THREE.MathUtils.degToRad(130 - (clamped / 1000) * 260);
  const frame = useCurrentFrame();
  const sparkOn = wireCut && frame % 6 < 3;

  return (
    <group>
      <RobloxSkybox mode={dawnMode ? 'sunset' : 'day'} driftSpeed={0.01} />
      <ambientLight intensity={dawnMode ? 0.55 : 0.45} color={dawnMode ? '#fde68a' : '#fff3c4'} />
      <directionalLight
        position={[12, 20, 14]}
        intensity={dawnMode ? 1.55 : 1.75}
        color={dawnMode ? '#fdba74' : '#ffe6a3'}
        castShadow
      />
      <pointLight position={[0, 8, 2]} intensity={1.8} color="#fbbf24" distance={28} />

      {/* Warm marble/gold ceremony platform floor (with central trapdoor opening!) */}
      <mesh position={[-7, -0.3, 0]} receiveShadow>
        <boxGeometry args={[10, 0.6, 20]} />
        <NoiseMaterial kind="concrete" color="#fef3c7" repeat={[4, 6]} roughness={0.42} />
      </mesh>
      <mesh position={[7, -0.3, 0]} receiveShadow>
        <boxGeometry args={[10, 0.6, 20]} />
        <NoiseMaterial kind="concrete" color="#fef3c7" repeat={[4, 6]} roughness={0.42} />
      </mesh>
      <mesh position={[0, -0.3, -6.5]} receiveShadow>
        <boxGeometry args={[4, 0.6, 7]} />
        <NoiseMaterial kind="concrete" color="#fde68a" repeat={[2, 3]} roughness={0.42} />
      </mesh>
      <mesh position={[0, -0.3, 6.5]} receiveShadow>
        <boxGeometry args={[4, 0.6, 7]} />
        <NoiseMaterial kind="concrete" color="#fde68a" repeat={[2, 3]} roughness={0.42} />
      </mesh>

      {/* Split Trapdoor directly under Huss (opens downward revealing clouds!) */}
      <group position={[-2.0, -0.02, 0]} rotation={[0, 0, -trapdoorOpen * 1.4]}>
        <mesh position={[1.0, -0.15, 0]} receiveShadow>
          <boxGeometry args={[1.98, 0.3, 5.95]} />
          <NoiseMaterial kind="metal" color="#475569" repeat={[1, 2]} metalness={0.75} roughness={0.35} />
        </mesh>
      </group>
      <group position={[2.0, -0.02, 0]} rotation={[0, 0, trapdoorOpen * 1.4]}>
        <mesh position={[-1.0, -0.15, 0]} receiveShadow>
          <boxGeometry args={[1.98, 0.3, 5.95]} />
          <NoiseMaterial kind="metal" color="#475569" repeat={[1, 2]} metalness={0.75} roughness={0.35} />
        </mesh>
      </group>
      {/* Cloud glow under the trapdoor */}
      <mesh position={[0, -5.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[28, 28]} />
        <meshBasicMaterial color={dawnMode ? '#fdba74' : '#e0f2fe'} />
      </mesh>

      {/* Ornate Golden Tower Columns */}
      {[-8.5, 8.5].map((x) =>
        [-6, 0, 6].map((z) => (
          <group key={`${x}-${z}`} position={[x, 0, z]}>
            <mesh position={[0, 6.5, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.75, 0.88, 13, 12]} />
              <NoiseMaterial kind="stucco" color="#f5d073" repeat={[2, 4]} roughness={0.38} />
            </mesh>
            <mesh position={[0, 0.4, 0]}>
              <cylinderGeometry args={[1.15, 1.25, 0.8, 12]} />
              <NoiseMaterial kind="metal" color="#b45309" repeat={[2, 1]} metalness={0.8} roughness={0.25} />
            </mesh>
          </group>
        )),
      )}

      {/* Golden Elevator with round brass portal door at back-right */}
      <group position={[5.6, 0, -8.2]}>
        <mesh position={[0, 4.2, -0.6]} castShadow receiveShadow>
          <boxGeometry args={[4.8, 8.4, 1.4]} />
          <NoiseMaterial kind="metal" color="#d97706" repeat={[2, 3]} metalness={0.85} roughness={0.22} />
        </mesh>
        {/* Warm interior */}
        <mesh position={[0, 3.6, 0.05]}>
          <circleGeometry args={[1.95, 28]} />
          <meshBasicMaterial color="#fef08a" />
        </mesh>
        {/* Sliding round brass doors */}
        <mesh position={[-elevatorOpen * 1.9, 3.6, 0.16]}>
          <circleGeometry args={[1.95, 28, Math.PI * 0.5, Math.PI]} />
          <meshStandardMaterial color="#b45309" metalness={0.9} roughness={0.22} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[elevatorOpen * 1.9, 3.6, 0.16]}>
          <circleGeometry args={[1.95, 28, -Math.PI * 0.5, Math.PI]} />
          <meshStandardMaterial color="#b45309" metalness={0.9} roughness={0.22} side={THREE.DoubleSide} />
        </mesh>
        {/* Outer gold frame ring */}
        <mesh position={[0, 3.6, 0.22]}>
          <torusGeometry args={[2.02, 0.22, 10, 32]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.9} roughness={0.18} />
        </mesh>
      </group>

      {/* Physical Power Meter Pedestal (left-center so trapdoor stays clear!) */}
      <group position={[0, 0, -3.2]}>
        {/* Pedestal stand */}
        <mesh position={[0, 1.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.8, 2.8, 1.2]} />
          <NoiseMaterial kind="metal" color="#92400e" repeat={[1, 2]} metalness={0.78} roughness={0.28} />
        </mesh>
        {/* Hand placement brass pad */}
        <mesh position={[0, 2.88, 0.55]} rotation={[-0.25, 0, 0]}>
          <boxGeometry args={[1.35, 0.14, 0.72]} />
          <meshStandardMaterial
            color="#f59e0b"
            metalness={0.9}
            roughness={0.2}
            emissive="#fbbf24"
            emissiveIntensity={meterValue > 50 ? 0.9 : 0.08}
          />
        </mesh>
        {/* Giant round analog dial */}
        <mesh position={[0, 4.35, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[1.62, 1.62, 0.48, 32]} />
          <meshStandardMaterial color="#b45309" metalness={0.86} roughness={0.22} />
        </mesh>
        <mesh position={[0, 4.35, 0.26]}>
          <circleGeometry args={[1.48, 32]} />
          <meshStandardMaterial map={dialTex} roughness={0.35} />
        </mesh>
      {/* Physical rotating needle */}
      <group position={[0, 4.35, 0.30]} rotation={[0, 0, needleRotZ]}>
        <mesh position={[0, 0.56, 0]}>
          <boxGeometry args={[0.09, 1.24, 0.05]} />
          <meshStandardMaterial color="#dc2626" roughness={0.35} emissive="#991b1b" emissiveIntensity={0.25} />
        </mesh>
      </group>
        <mesh position={[0, 4.35, 0.33]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.08, 16]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.25} />
        </mesh>

        {/* External Copper Wire Box on LEFT side (cut by Dad's red-patched glove!) */}
        {!dawnMode && (
          <group position={[-1.25, 2.25, 0.15]}>
            {/* Intact top half */}
            <mesh position={[0, 0.45, 0]}>
              <cylinderGeometry args={[0.08, 0.08, 0.95, 10]} />
              <meshStandardMaterial color="#c2410c" metalness={0.82} roughness={0.28} />
            </mesh>
            {/* Bottom half drops slightly when cut */}
            <mesh position={[wireCut ? -0.18 : 0, wireCut ? -0.45 : -0.35, 0]} rotation={[0, 0, wireCut ? 0.55 : 0]}>
              <cylinderGeometry args={[0.08, 0.08, 0.85, 10]} />
              <meshStandardMaterial color="#c2410c" metalness={0.82} roughness={0.28} />
            </mesh>
            {sparkOn && (
              <mesh position={[-0.08, 0.02, 0.05]}>
                <octahedronGeometry args={[0.24, 0]} />
                <meshBasicMaterial color="#fef08a" />
              </mesh>
            )}
          </group>
        )}
      </group>
    </group>
  );
};

// ============================================================================
// LOCATION 2: COLD-BLUE LOWER WORKSHOP (Engines, Column Marks, Locker, Fan, Winch)
// ============================================================================
export interface LowerWorkshopProps {
  /** Overhead light brightness (dims when Golden Tower surges!) */
  lightDim?: number;
  /** Height of hanging winch motor (drops toward workers then shoots UP through roof!) */
  motorY?: number;
  /** Whether corrugated metal roof has been smashed open */
  roofHole?: boolean;
  /** Locker door open angle 0..1.9 rad */
  lockerOpen?: number;
  /** Show 6 newspaper-wrapped birthday boxes inside locker */
  showGiftBoxes?: boolean;
  /** Fan blade rotation direction multiplier (-1 = spinning backwards!) */
  fanSpinDir?: number;
  /** Conveyor belt movement offset */
  conveyorReverse?: boolean;
  /** Desk lamp on/off & toy car X progress */
  deskLampOn?: boolean;
  toyCarX?: number;
  /** Whether energy pulses are climbing UP the winch rails */
  winchPulseUp?: boolean;
  /** Energy pulses running along the left main vertical pipe */
  mainPipePulse?: 'none' | 'down' | 'up';
  /** Cargo elevator gate Y offset */
  elevatorY?: number;
  /** Show dead battery pack on workbench */
  showDeadBattery?: boolean;
}

export const LowerWorkshopSet: React.FC<LowerWorkshopProps> = ({
  lightDim = 1,
  motorY = 7.2,
  roofHole = false,
  lockerOpen = 0,
  showGiftBoxes = false,
  fanSpinDir = 0,
  conveyorReverse = false,
  deskLampOn = false,
  toyCarX = -0.8,
  winchPulseUp = false,
  mainPipePulse = 'none',
  elevatorY = 0,
  showDeadBattery = false,
}) => {
  const frame = useCurrentFrame();
  const colMarksTex = useColumnMarksTexture();
  const fanAngle = (frame * 0.45) * fanSpinDir;
  const turbineAngle = frame * 0.04;

  return (
    <group>
      <color attach="background" args={['#0b1524']} />
      <fog attach="fog" args={['#0f1f33', 18, 52]} />
      <ambientLight intensity={0.54 * lightDim + 0.24} color="#93c5fd" />
      <directionalLight position={[6, 16, 11]} intensity={1.15 * lightDim + 0.35} color="#bae6fd" castShadow />
      <pointLight position={[0, 7.5, -1]} intensity={2.6 * lightDim + 0.6} color="#38bdf8" distance={30} />
      <pointLight position={[4.2, 4.5, -3.5]} intensity={1.8} color="#fef3c7" distance={16} />
      <pointLight position={[-6, 4.5, -3]} intensity={1.4} color="#38bdf8" distance={18} />

      {/* Concrete workshop floor */}
      <mesh position={[0, -0.3, 0]} receiveShadow>
        <boxGeometry args={[32, 0.6, 26]} />
        <NoiseMaterial kind="concrete" pbrPack="concrete" color="#475569" repeat={[8, 6]} roughness={0.82} />
      </mesh>
      {/* Back industrial brick/concrete wall */}
      <mesh position={[0, 6.5, -9.5]} receiveShadow>
        <boxGeometry args={[32, 14, 1]} />
        <NoiseMaterial kind="brick" pbrPack="brick" color="#334155" repeat={[10, 4]} roughness={0.9} />
      </mesh>
      {/* Corrugated metal roof (splits open if motor smashed through!) */}
      <mesh position={[-8.5, 11.5, -2]}>
        <boxGeometry args={[12, 0.5, 18]} />
        <NoiseMaterial kind="metal" color="#1e293b" repeat={[4, 4]} metalness={0.75} roughness={0.45} />
      </mesh>
      <mesh position={[8.5, 11.5, -2]}>
        <boxGeometry args={[12, 0.5, 18]} />
        <NoiseMaterial kind="metal" color="#1e293b" repeat={[4, 4]} metalness={0.75} roughness={0.45} />
      </mesh>
      {!roofHole ? (
        <mesh position={[0, 11.5, -2]}>
          <boxGeometry args={[5.5, 0.5, 18]} />
          <NoiseMaterial kind="metal" color="#334155" repeat={[2, 4]} metalness={0.75} roughness={0.45} />
        </mesh>
      ) : (
        <mesh position={[0, 12.2, -3]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[5.2, 6.2]} />
          <meshBasicMaterial color="#bae6fd" side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Overhead cold workshop bulb */}
      <mesh position={[0, 9.8, 0]}>
        <sphereGeometry args={[0.42, 12, 12]} />
        <meshBasicMaterial color={lightDim > 0.6 ? '#e0f2fe' : '#64748b'} />
      </mesh>
      {roofHole && (
        <pointLight position={[0, 10.6, -2.5]} intensity={3.2} color="#e0f2fe" distance={22} />
      )}

      {/* Master vertical steel pipe on LEFT (connects tower chairs directly to workshop engines!) */}
      <group position={[-6.8, 0, -5.2]}>
        <mesh position={[0, 6.5, 0]} castShadow>
          <cylinderGeometry args={[0.62, 0.62, 13.5, 16]} />
          <NoiseMaterial kind="metal" color="#64748b" repeat={[2, 6]} metalness={0.82} roughness={0.3} />
        </mesh>
        {mainPipePulse !== 'none' && (
          <DirectionalEnergyPulses
            from={mainPipePulse === 'down' ? [0, 11.5, 0.72] : [0, 1.0, 0.72]}
            to={mainPipePulse === 'down' ? [0, 1.0, 0.72] : [0, 11.5, 0.72]}
            color={mainPipePulse === 'down' ? '#fbbf24' : '#38bdf8'}
            count={6}
            speed={1.2}
          />
        )}
      </group>

      {/* Giant background engine turbine */}
      <group position={[5.6, 5.2, -8.5]} rotation={[0, 0, turbineAngle]}>
        <mesh>
          <torusGeometry args={[2.8, 0.35, 10, 24]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.3} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i} rotation={[0, 0, (i / 6) * Math.PI * 2]}>
            <boxGeometry args={[0.55, 5.2, 0.25]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.32} />
          </mesh>
        ))}
      </group>

      {/* Height-marks Steel Column (8 -> 13 years marked in white chalk!) */}
      <group position={[-3.2, 0, -6.2]}>
        <mesh position={[0, 4.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.35, 9, 1.35]} />
          <NoiseMaterial kind="metal" color="#334155" repeat={[1, 4]} metalness={0.65} roughness={0.5} />
        </mesh>
        <mesh position={[0, 3.6, 0.69]}>
          <planeGeometry args={[1.25, 6.2]} />
          <meshStandardMaterial map={colMarksTex} roughness={0.75} />
        </mesh>
      </group>

      {/* Workshop Tool Locker (swings shut 3× in montage & opens at dawn revealing 6 gift boxes!) */}
      <group position={[4.2, 0, -5.8]}>
        <mesh position={[0, 2.5, -0.45]} castShadow receiveShadow>
          <boxGeometry args={[3.6, 5.0, 1.8]} />
          <NoiseMaterial kind="metal" color="#1e3a5f" repeat={[2, 3]} metalness={0.72} roughness={0.38} />
        </mesh>
        {/* Locker dark interior */}
        <mesh position={[0, 2.2, 0.35]}>
          <planeGeometry args={[3.2, 4.3]} />
          <meshBasicMaterial color="#0f172a" />
        </mesh>
        {/* Left hinged door (swings outward cleanly!) */}
        <group position={[-1.7, 2.5, 0.48]} rotation={[0, -lockerOpen * 0.95, 0]}>
          <mesh position={[0.85, 0, 0]} castShadow>
            <boxGeometry args={[1.68, 4.8, 0.14]} />
            <NoiseMaterial kind="metal" color="#2563eb" repeat={[1, 2]} metalness={0.65} roughness={0.42} />
          </mesh>
        </group>
        {/* Right hinged door (swings outward cleanly!) */}
        <group position={[1.7, 2.5, 0.48]} rotation={[0, lockerOpen * 0.95, 0]}>
          <mesh position={[-0.85, 0, 0]} castShadow>
            <boxGeometry args={[1.68, 4.8, 0.14]} />
            <NoiseMaterial kind="metal" color="#2563eb" repeat={[1, 2]} metalness={0.65} roughness={0.42} />
          </mesh>
        </group>
        {showGiftBoxes && <SixGiftBoxesProp position={[0, 0.16, 0.95]} />}
      </group>

      {/* Cargo Elevator Shaft at back-center */}
      <group position={[0, elevatorY, -7.8]}>
        <mesh position={[0, 3.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.2, 6.4, 0.4]} />
          <NoiseMaterial kind="metal" color="#334155" repeat={[2, 3]} metalness={0.8} roughness={0.35} />
        </mesh>
      </group>

      {/* Winch Rails + Hanging Heavy Steel Motor */}
      <group position={[0, 0, -2.5]}>
        {[-1.55, 1.55].map((rx, idx) => (
          <mesh key={idx} position={[rx, 5.5, 0]}>
            <cylinderGeometry args={[0.14, 0.14, 11, 10]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
          </mesh>
        ))}
        {winchPulseUp && (
          <>
            <DirectionalEnergyPulses from={[-1.55, 2.4, 0.2]} to={[-1.55, 10.5, 0.2]} color="#38bdf8" count={5} speed={1.9} />
            <DirectionalEnergyPulses from={[1.55, 2.4, 0.2]} to={[1.55, 10.5, 0.2]} color="#38bdf8" count={5} speed={1.9} />
          </>
        )}
        <group position={[0, motorY, 0]}>
          <mesh castShadow>
            <boxGeometry args={[2.9, 2.1, 2.0]} />
            <NoiseMaterial kind="metal" color="#b45309" repeat={[2, 1]} metalness={0.82} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 1.05]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.68, 0.68, 0.25, 16]} />
            <meshStandardMaterial color="#475569" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      </group>

      {/* Workbench with Dead Battery / Reverse Fan / Desk Lamp & Toy Car */}
      <group position={[0, 0, 1.8]}>
        <mesh position={[0, 1.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[5.4, 0.24, 2.0]} />
          <NoiseMaterial kind="wood" pbrPack="wood" color="#92400e" repeat={[3, 1]} roughness={0.78} />
        </mesh>
        {[-2.3, 2.3].map((lx) => (
          <mesh key={lx} position={[lx, 0.52, 0]}>
            <boxGeometry args={[0.25, 1.04, 1.6]} />
            <NoiseMaterial kind="metal" color="#334155" repeat={[1, 2]} />
          </mesh>
        ))}
        {/* Dead battery pack */}
        {showDeadBattery && (
          <mesh position={[-1.4, 1.52, 0]} castShadow>
            <boxGeometry args={[0.85, 0.6, 0.65]} />
            <meshStandardMaterial color="#374151" roughness={0.5} />
          </mesh>
        )}
        {/* Desk fan spinning backwards */}
        {fanSpinDir !== 0 && (
          <group position={[-1.2, 2.1, 0]}>
            <mesh position={[0, -0.5, 0]}>
              <cylinderGeometry args={[0.14, 0.35, 0.8, 12]} />
              <meshStandardMaterial color="#64748b" metalness={0.8} roughness={0.3} />
            </mesh>
            <group rotation={[0, 0, fanAngle]}>
              {[0, 1, 2, 3].map((i) => (
                <mesh key={i} rotation={[0, 0, (i / 4) * Math.PI * 2]}>
                  <boxGeometry args={[0.2, 1.35, 0.06]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.25} />
                </mesh>
              ))}
            </group>
          </group>
        )}
        {/* Desk lamp + Toy car energy-transfer demo */}
        <group position={[1.45, 1.22, 0]}>
          <mesh position={[0, 0.7, 0]}>
            <cylinderGeometry args={[0.06, 0.12, 1.4, 8]} />
            <meshStandardMaterial color="#475569" metalness={0.8} />
          </mesh>
          <mesh position={[0, 1.42, 0]}>
            <coneGeometry args={[0.42, 0.48, 14]} />
            <meshStandardMaterial
              color={deskLampOn ? '#fef08a' : '#334155'}
              emissive="#fbbf24"
              emissiveIntensity={deskLampOn ? 2.4 : 0}
            />
          </mesh>
        </group>
        <group position={[toyCarX, 1.36, 0.2]}>
          <mesh castShadow>
            <boxGeometry args={[0.75, 0.28, 0.42]} />
            <meshStandardMaterial color="#dc2626" roughness={0.4} />
          </mesh>
        </group>
      </group>

      {/* Conveyor belt on far right */}
      <group position={[6.2, 0.5, 0.5]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[4.2, 0.9, 1.6]} />
          <NoiseMaterial kind="asphalt" color={conveyorReverse ? '#0284c7' : '#1e293b'} repeat={[4, 1]} roughness={0.85} />
        </mesh>
        {/* Burlap cloth sack at end of belt */}
        <mesh position={[-2.6, 0.35, 0]} castShadow>
          <sphereGeometry args={[0.92, 12, 10]} />
          <NoiseMaterial kind="stucco" color="#a16207" repeat={[2, 2]} roughness={0.95} />
        </mesh>
      </group>
    </group>
  );
};

// ============================================================================
// LOCATION 3: GOVERNOR'S SANCTUM & CHAIR CHAMBER (Tilting Floor + Breaker + Pipe!)
// ============================================================================
export interface GovernorSanctumProps {
  /** Floor tilt in degrees when Governor cuts the engines! */
  tiltDeg?: number;
  /** Main breaker switch flipped off (0=on, 1=off) */
  breakerOff?: boolean;
  /** Whether energy pulses drain from suit -> wrench -> main pipe downward */
  drainActive?: boolean;
  /** Whether Sage's red-handled wrench is bridging the broken contacts */
  wrenchBridged?: boolean;
}

export const GovernorSanctumSet: React.FC<GovernorSanctumProps> = ({
  tiltDeg = 0,
  breakerOff = false,
  drainActive = false,
  wrenchBridged = false,
}) => {
  const hussPlate = useNameplateTexture('HUSS');
  return (
    <group rotation={[0, 0, THREE.MathUtils.degToRad(tiltDeg)]}>
      <RobloxSkybox mode="sunset" driftSpeed={0.01} />
      <ambientLight intensity={0.42} color="#fde68a" />
      <directionalLight position={[10, 18, 12]} intensity={1.55} color="#fcd34d" castShadow />
      <pointLight position={[-4, 6, 0]} intensity={1.9} color="#38bdf8" distance={22} />

      {/* Polished dark gold/slate floor */}
      <mesh position={[0, -0.3, 0]} receiveShadow>
        <boxGeometry args={[30, 0.6, 22]} />
        <NoiseMaterial kind="concrete" color="#292524" repeat={[8, 6]} roughness={0.45} />
      </mesh>
      {/* Back window glass wall looking out at clouds */}
      <mesh position={[0, 6.5, -8.8]}>
        <boxGeometry args={[30, 13, 0.4]} />
        <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.2} transparent opacity={0.45} />
      </mesh>

      {/* Main vertical steel pipe on LEFT (connects down to Huss's workshop!) */}
      <group position={[-5.4, 0, -2.6]}>
        <mesh position={[0, 4.5, 0]} castShadow>
          <cylinderGeometry args={[0.58, 0.58, 11.5, 16]} />
          <NoiseMaterial kind="metal" color="#64748b" repeat={[2, 5]} metalness={0.85} roughness={0.26} />
        </mesh>
        {/* Broken Electrical Contacts bridged by Sage's Wrench! */}
        <mesh position={[0.72, 2.8, 0]}>
          <boxGeometry args={[0.36, 0.28, 0.36]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.85} emissive="#f59e0b" emissiveIntensity={drainActive ? 2.2 : 0.4} />
        </mesh>
        <mesh position={[1.82, 2.8, 0]}>
          <boxGeometry args={[0.36, 0.28, 0.36]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.85} emissive="#38bdf8" emissiveIntensity={drainActive ? 2.2 : 0.4} />
        </mesh>
        {wrenchBridged && (
          <RedHandleWrenchProp position={[1.28, 2.8, 0.08]} rotation={[0, 0, Math.PI / 2]} scale={1.15} glowing={drainActive} />
        )}
        {drainActive && (
          <DirectionalEnergyPulses from={[0, 2.8, 0.68]} to={[0, -4.5, 0.68]} color="#38bdf8" count={7} speed={2.2} radius={0.18} />
        )}
      </group>

      {/* Siphon Chair Row in adjoining alcove (with brass "HUSS" nameplate!) */}
      <group position={[4.2, 0, -4.8]}>
        <mesh position={[0, 1.0, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.1, 0.55, 1.8]} />
          <NoiseMaterial kind="metal" color="#78350f" repeat={[1, 1]} metalness={0.75} roughness={0.32} />
        </mesh>
        <mesh position={[0, 2.8, -0.75]} castShadow>
          <boxGeometry args={[2.1, 3.6, 0.45]} />
          <NoiseMaterial kind="metal" color="#92400e" repeat={[1, 2]} metalness={0.78} roughness={0.28} />
        </mesh>
        {/* Brass nameplate reading HUSS */}
        <mesh position={[0, 4.95, -0.52]}>
          <planeGeometry args={[1.65, 0.52]} />
          <meshStandardMaterial map={hussPlate} />
        </mesh>
      </group>

      {/* Main Breaker Switch Pedestal */}
      <group position={[-0.8, 0, -3.5]}>
        <mesh position={[0, 1.7, 0]} castShadow>
          <boxGeometry args={[1.2, 3.4, 0.9]} />
          <NoiseMaterial kind="metal" color="#334155" repeat={[1, 2]} metalness={0.8} roughness={0.3} />
        </mesh>
        <group position={[0, 2.4, 0.5]} rotation={[breakerOff ? 1.15 : -0.6, 0, 0]}>
          <mesh position={[0, 0.55, 0]}>
            <boxGeometry args={[0.18, 1.1, 0.18]} />
            <meshStandardMaterial color="#dc2626" roughness={0.35} />
          </mesh>
        </group>
      </group>

      {/* Side desk with tumbling glass when city tilts */}
      <group position={[2.2, 0, 1.6]}>
        <mesh position={[0, 0.9, 0]} castShadow>
          <boxGeometry args={[3.2, 0.22, 1.6]} />
          <NoiseMaterial kind="wood" pbrPack="wood" color="#78350f" repeat={[2, 1]} />
        </mesh>
      </group>
    </group>
  );
};

// ============================================================================
// LOCATION 4: FLOATING CITY EXTERIOR OVER OCEAN (Tilting -> Turbines On -> Splash!)
// ============================================================================
export interface FloatingCityExteriorProps {
  /** Height of floating city above sea surface */
  cityY?: number;
  /** Tilt degrees */
  tiltDeg?: number;
  /** Turbine power level 0..1 */
  turbinePower?: number;
  /** Ocean splash burst height 0..1 */
  splashLevel?: number;
}

export const FloatingCityExterior: React.FC<FloatingCityExteriorProps> = ({
  cityY = 8.5,
  tiltDeg = 0,
  turbinePower = 0.2,
  splashLevel = 0,
}) => {
  const frame = useCurrentFrame();
  const fanSpin = frame * (0.05 + turbinePower * 0.55);
  return (
    <group>
      <RobloxSkybox mode="sunset" driftSpeed={0.015} />
      <ambientLight intensity={0.48} color="#fde68a" />
      <directionalLight position={[18, 28, 20]} intensity={1.7} color="#fed7aa" castShadow />

      {/* Animated ocean surface */}
      <mesh position={[0, -0.4, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[180, 180]} />
        <meshStandardMaterial color="#0369a1" roughness={0.22} metalness={0.35} />
      </mesh>

      {/* Massive Floating City */}
      <group position={[0, cityY, -16]} rotation={[0, 0, THREE.MathUtils.degToRad(tiltDeg)]}>
        {/* Cold industrial steel under-hull */}
        <mesh position={[0, -1.6, 0]} castShadow>
          <cylinderGeometry args={[13.5, 9.2, 3.2, 24]} />
          <NoiseMaterial kind="metal" color="#334155" repeat={[6, 2]} metalness={0.78} roughness={0.42} />
        </mesh>
        {/* City upper deck */}
        <mesh position={[0, 0.3, 0]}>
          <cylinderGeometry args={[14.2, 13.8, 0.9, 24]} />
          <NoiseMaterial kind="concrete" color="#fef3c7" repeat={[6, 2]} roughness={0.5} />
        </mesh>
        {/* Golden Tower rising above clouds */}
        <mesh position={[0, 6.2, 0]} castShadow>
          <cylinderGeometry args={[2.8, 4.2, 12, 16]} />
          <NoiseMaterial kind="stucco" color="#f59e0b" repeat={[3, 4]} roughness={0.3} metalness={0.45} />
        </mesh>
        <mesh position={[0, 12.8, 0]}>
          <coneGeometry args={[3.2, 3.5, 16]} />
          <meshStandardMaterial color="#fde047" metalness={0.85} roughness={0.18} />
        </mesh>
        {/* Giant downward-pointing engine turbines under hull */}
        {[-7.2, 0, 7.2].map((tx, idx) => (
          <group key={idx} position={[tx, -3.5, 3.2]}>
            <mesh>
              <cylinderGeometry args={[2.1, 2.5, 1.4, 16]} />
              <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.3} />
            </mesh>
            <mesh position={[0, -0.78, 0]} rotation={[0, fanSpin, 0]}>
              <boxGeometry args={[4.0, 0.14, 0.45]} />
              <meshStandardMaterial
                color={turbinePower > 0.5 ? '#bae6fd' : '#64748b'}
                emissive="#38bdf8"
                emissiveIntensity={turbinePower * 2.2}
              />
            </mesh>
            {turbinePower > 0.45 && (
              <mesh position={[0, -3.2, 0]}>
                <coneGeometry args={[2.2, 5.2, 14, 1, true]} />
                <meshBasicMaterial color="#38bdf8" transparent opacity={0.42 * turbinePower} side={THREE.DoubleSide} />
              </mesh>
            )}
          </group>
        ))}
      </group>

      {/* Ocean splash wave ring erupting when the city arrests just above the waves! */}
      {splashLevel > 0.01 && (
        <mesh position={[0, 0.25 + splashLevel * 2.4, -14]} rotation={[-Math.PI / 2, 0, 0]} scale={[1 + splashLevel * 1.4, 1 + splashLevel * 1.4, 1]}>
          <ringGeometry args={[8.5, 12.5, 32]} />
          <meshBasicMaterial color="#e0f2fe" transparent opacity={Math.max(0, 0.85 - splashLevel * 0.6)} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
};

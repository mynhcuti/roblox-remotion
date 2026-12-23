import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';
import {RobloxSkybox} from '../components/RobloxSkybox';

function makePhoneScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 448;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(16, 20, 224, 408);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('INCOMING CALL', 128, 105);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 62px Arial, sans-serif';
  ctx.fillText('MOM', 128, 195);
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(82, 345, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(174, 345, 34, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Creepy tall dark shadow silhouette with glowing white eyes */
export const ShadowEntityProp: React.FC<{
  position: [number, number, number];
  waving?: boolean;
  scale?: number;
}> = ({position, waving = false, scale = 1}) => {
  const frame = useCurrentFrame();
  const waveAngle = waving ? -2.4 + Math.sin(frame * 0.25) * 0.35 : -0.15;

  return (
    <group position={position} scale={scale}>
      {/* Torso */}
      <mesh position={[0, 1.5, 0]}>
        <boxGeometry args={[1.15, 2.2, 0.55]} />
        <meshStandardMaterial color="#05070c" roughness={0.95} />
      </mesh>
      {/* Head */}
      <mesh position={[0, 2.95, 0]}>
        <boxGeometry args={[0.82, 0.88, 0.72]} />
        <meshStandardMaterial color="#05070c" roughness={0.95} />
      </mesh>
      {/* Glowing White Eyes */}
      <mesh position={[-0.18, 3.02, 0.38]}>
        <boxGeometry args={[0.14, 0.1, 0.05]} />
        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={3.2} />
      </mesh>
      <mesh position={[0.18, 3.02, 0.38]}>
        <boxGeometry args={[0.14, 0.1, 0.05]} />
        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={3.2} />
      </mesh>
      {/* Left Arm */}
      <mesh position={[-0.78, 1.55, 0]}>
        <boxGeometry args={[0.35, 1.9, 0.35]} />
        <meshStandardMaterial color="#05070c" roughness={0.95} />
      </mesh>
      {/* Right Arm (slowly waving goodbye) */}
      <group position={[0.78, 2.25, 0]} rotation={[0, 0, waveAngle]}>
        <mesh position={[0, -0.85, 0]}>
          <boxGeometry args={[0.35, 1.9, 0.35]} />
          <meshStandardMaterial color="#05070c" roughness={0.95} />
        </mesh>
      </group>
    </group>
  );
};

export interface ExtraWindowExteriorProps {
  skyMode?: 'sunset' | 'night';
  /** Controls whether the eerie 4th window glows yellow */
  fourthWindowLit?: boolean;
  /** Keep the first 3 normal windows dark/dim so the 4th window snapping on is unmistakable */
  darkNormalWindows?: boolean;
  /** Controls whether ALL windows are dark (finale blackout) */
  allBlackout?: boolean;
  /** Shows the tall shadow waving in the 4th window */
  showWindowShadow?: boolean;
}

/**
 * Reusable Rules Horror Two-Story House Exterior (`src/locations/ExtraWindowHouse.tsx`).
 * House facade sits at z = -10.5. Front yard & walkway span z = -9.5..+6.
 */
export const ExtraWindowExterior: React.FC<ExtraWindowExteriorProps> = ({
  skyMode = 'night',
  fourthWindowLit = true,
  darkNormalWindows = false,
  allBlackout = false,
  showWindowShadow = false,
}) => {
  const isNight = skyMode === 'night';

  const windows: Array<{pos: [number, number, number]; isFourth?: boolean; lit: boolean}> = [
    {pos: [-3.4, 2.8, -10.22], lit: !allBlackout && !darkNormalWindows && !isNight},
    {pos: [3.4, 2.8, -10.22], lit: !allBlackout && !darkNormalWindows},
    {pos: [-3.4, 6.6, -10.22], lit: !allBlackout && !darkNormalWindows},
    {pos: [3.4, 6.6, -10.22], isFourth: true, lit: !allBlackout && fourthWindowLit},
  ];

  return (
    <group>
      <RobloxSkybox mode={skyMode} />

      {/* Warm Porch Light (sky/key/rim lights provided by RobloxSkybox) */}
      {!allBlackout && <pointLight position={[0, 4.2, -9.2]} color="#ffcf70" intensity={18} distance={12} />}

      {/* Grassy Front Yard + Concrete Walkway + Street */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -4]} receiveShadow>
        <planeGeometry args={[48, 40]} />
        <NoiseMaterial kind="grass" color={isNight ? '#1f3622' : '#3a6636'} repeat={[14, 12]} bumpScale={0.1} roughness={0.92} />
      </mesh>
      <mesh position={[0, 0.04, -4.5]} receiveShadow>
        <boxGeometry args={[2.6, 0.08, 12]} />
        <NoiseMaterial kind="concrete" color="#64748b" repeat={[2, 6]} bumpScale={0.08} roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.03, 4.5]} receiveShadow>
        <boxGeometry args={[48, 0.06, 6]} />
        <NoiseMaterial kind="asphalt" color="#1e293b" repeat={[14, 2]} bumpScale={0.1} roughness={0.9} />
      </mesh>

      {/* Main Two-Story House Body */}
      <mesh position={[0, 4.8, -14.2]} castShadow receiveShadow>
        <boxGeometry args={[11.6, 9.6, 7.8]} />
        <NoiseMaterial kind="stucco" color={isNight ? '#475569' : '#cbd5e1'} repeat={[6, 4]} bumpScale={0.1} roughness={0.84} />
      </mesh>
      {/* Sloped Pitched Roof */}
      <mesh position={[0, 11.4, -14.2]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[9.2, 3.8, 4]} />
        <NoiseMaterial kind="roof" color="#1e293b" repeat={[4, 4]} bumpScale={0.12} roughness={0.82} />
      </mesh>

      {/* Front Porch & Heavy Wooden Door */}
      <mesh position={[0, 0.3, -9.6]} receiveShadow>
        <boxGeometry args={[3.4, 0.6, 1.4]} />
        <NoiseMaterial kind="wood" color="#472c1b" repeat={[2, 1]} roughness={0.82} />
      </mesh>
      <mesh position={[0, 2.35, -10.22]} castShadow>
        <boxGeometry args={[1.8, 3.6, 0.2]} />
        <NoiseMaterial kind="wood" color="#3b1d12" repeat={[1, 2]} roughness={0.78} />
      </mesh>
      {/* Brass Door Handle */}
      <mesh position={[0.62, 2.25, -10.08]}>
        <sphereGeometry args={[0.1, 10, 10]} />
        <NoiseMaterial kind="metal" color="#eab308" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* 4 Windows (2 Downstairs, 2 Upstairs — 4th is upper right!) */}
      {windows.map((w, idx) => (
        <group key={idx} position={w.pos}>
          {/* Window Frame */}
          <mesh>
            <boxGeometry args={[2.3, 2.4, 0.18]} />
            <NoiseMaterial kind="wood" color="#f1f5f9" roughness={0.65} />
          </mesh>
          {/* Glass Pane */}
          <mesh position={[0, 0, 0.06]}>
            <boxGeometry args={[1.95, 2.05, 0.1]} />
            <meshStandardMaterial
              color={w.lit ? (w.isFourth ? '#fde047' : '#fbbf24') : '#0f172a'}
              emissive={w.lit ? (w.isFourth ? '#facc15' : '#d97706') : '#000000'}
              emissiveIntensity={w.lit ? (w.isFourth ? 1.55 : 0.7) : 0}
              roughness={0.25}
            />
          </mesh>
          {/* Window Cross Mullions */}
          <mesh position={[0, 0, 0.14]}>
            <boxGeometry args={[0.1, 2.05, 0.06]} />
            <NoiseMaterial kind="wood" color="#1e293b" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0, 0.14]}>
            <boxGeometry args={[1.95, 0.1, 0.06]} />
            <NoiseMaterial kind="wood" color="#1e293b" roughness={0.7} />
          </mesh>

          {/* Glowing yellow light spill + Tall Shadow Silhouette in the 4th Window! */}
          {w.isFourth && w.lit && (
            <pointLight position={[0, 0, 1.2]} color="#fde047" intensity={22} distance={10} />
          )}
          {w.isFourth && showWindowShadow && w.lit && (
            <ShadowEntityProp position={[0, -1.65, 0.18]} waving={true} scale={0.62} />
          )}
        </group>
      ))}
    </group>
  );
};

export interface ExtraWindowHallwayProps {
  flickerLight?: boolean;
  phoneBuzzing?: boolean;
  showUpstairsShadow?: boolean;
}

/**
 * Reusable Rules Horror Dark Interior Hallway + Staircase (`src/locations/ExtraWindowHouse.tsx`).
 */
export const ExtraWindowHallway: React.FC<ExtraWindowHallwayProps> = ({
  flickerLight = false,
  phoneBuzzing = false,
  showUpstairsShadow = false,
}) => {
  const frame = useCurrentFrame();
  const phoneTex = useMemo(() => makePhoneScreenTexture(), []);
  const lightIntensity = flickerLight ? (Math.sin(frame * 1.4) > 0.2 ? 16 : 3) : 14;
  const buzzOffset = phoneBuzzing ? Math.sin(frame * 2.2) * 0.04 : 0;

  return (
    <group>
      <color attach="background" args={['#090d16']} />
      <fog attach="fog" args={['#090d16', 10, 26]} />

      <ambientLight intensity={0.35} color="#94a3b8" />
      <pointLight position={[0, 6.4, -2.5]} color="#fde68a" intensity={lightIntensity} distance={16} castShadow />

      {/* Dark Hardwood Floor */}
      <mesh position={[0, 0, -4]} receiveShadow>
        <boxGeometry args={[12, 0.2, 18]} />
        <NoiseMaterial kind="wood" color="#3b2618" repeat={[6, 8]} bumpScale={0.1} roughness={0.82} />
      </mesh>
      {/* Ceiling */}
      <mesh position={[0, 7.4, -4]}>
        <boxGeometry args={[12.2, 0.3, 18.2]} />
        <NoiseMaterial kind="stucco" color="#1e293b" repeat={[4, 6]} roughness={0.9} />
      </mesh>
      {/* Hallway Walls */}
      <mesh position={[-5.8, 3.7, -4]} receiveShadow>
        <boxGeometry args={[0.4, 7.4, 18]} />
        <NoiseMaterial kind="stucco" color="#334155" repeat={[6, 3]} bumpScale={0.09} roughness={0.88} />
      </mesh>
      <mesh position={[5.8, 3.7, -4]} receiveShadow>
        <boxGeometry args={[0.4, 7.4, 18]} />
        <NoiseMaterial kind="stucco" color="#334155" repeat={[6, 3]} bumpScale={0.09} roughness={0.88} />
      </mesh>
      <mesh position={[0, 3.7, -12.8]} receiveShadow>
        <boxGeometry args={[12, 7.4, 0.4]} />
        <NoiseMaterial kind="stucco" color="#1e293b" repeat={[5, 3]} roughness={0.9} />
      </mesh>

      {/* Wooden Staircase ascending into darkness */}
      {[0, 1, 2, 3, 4, 5, 6].map((step) => (
        <mesh key={step} position={[0, 0.35 + step * 0.52, -6.2 - step * 0.72]} castShadow receiveShadow>
          <boxGeometry args={[4.4, 0.48, 0.78]} />
          <NoiseMaterial kind="wood" color="#4a2e1b" repeat={[3, 1]} roughness={0.82} />
        </mesh>
      ))}
      {/* Dark Upstairs Landing */}
      <mesh position={[0, 3.9, -11.4]} receiveShadow>
        <boxGeometry args={[6.4, 0.4, 2.8]} />
        <NoiseMaterial kind="wood" color="#2e1c11" repeat={[3, 2]} roughness={0.85} />
      </mesh>

      {/* Creepy Shadow Entity standing at the top of the stairs */}
      {showUpstairsShadow && <ShadowEntityProp position={[0, 4.1, -11.2]} waving={false} scale={0.95} />}

      {/* Side Wooden Table + Vibrating Glowing Smartphone ("MOM") */}
      <group position={[2.6, 0.1, -3.2]}>
        <mesh position={[0, 0.9, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.6, 1.8, 1.2]} />
          <NoiseMaterial kind="wood" color="#4a2c1a" repeat={[2, 2]} roughness={0.8} />
        </mesh>
        <group position={[buzzOffset, 1.86, 0.1]} rotation={[-Math.PI / 2, 0, -0.18]}>
          <mesh castShadow>
            <boxGeometry args={[0.58, 1.02, 0.06]} />
            <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.6} />
          </mesh>
          <mesh position={[0, 0, 0.036]}>
            <planeGeometry args={[0.5, 0.88]} />
            <meshStandardMaterial
              map={phoneTex}
              emissive="#38bdf8"
              emissiveIntensity={phoneBuzzing ? 0.65 : 0.2}
            />
          </mesh>
          {phoneBuzzing && <pointLight position={[0, 0, 0.6]} color="#38bdf8" intensity={10} distance={5} />}
        </group>
      </group>
    </group>
  );
};

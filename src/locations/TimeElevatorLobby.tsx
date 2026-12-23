import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';
import {RobloxSkybox} from '../components/RobloxSkybox';

/** Helper to render crisp canvas-textured 3D signs/year plaques (no emojis) */
function makeYearTexture(label: string, bg: string, fg: string, border: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  ctx.fillStyle = fg;
  ctx.font = 'bold 112px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const YearPlaqueMesh: React.FC<{
  label: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  size?: [number, number];
  active?: boolean;
}> = ({label, position, rotation = [0, 0, 0], size = [1.8, 0.68], active = false}) => {
  const tex = useMemo(
    () =>
      makeYearTexture(
        label,
        active ? '#422006' : '#111827',
        active ? '#fde047' : '#f8fafc',
        active ? '#facc15' : '#94a3b8',
      ),
    [label, active],
  );
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={size} />
      <meshStandardMaterial
        map={tex}
        emissive={active ? '#ca8a04' : '#000000'}
        emissiveIntensity={active ? 0.55 : 0}
        roughness={0.35}
      />
    </mesh>
  );
};

/** Blocky Roblox-style Golden Retriever Dog with wagging tail, red collar, and muddy paws */
export const GoldenDogProp: React.FC<{
  position: [number, number, number];
  rotation?: [number, number, number];
  walking?: boolean;
  muddy?: boolean;
  scale?: number;
}> = ({position, rotation = [0, 0, 0], walking = false, muddy = true, scale = 1}) => {
  const frame = useCurrentFrame();
  const wag = Math.sin(frame * 0.45) * 0.45;
  const stride = walking ? Math.sin(frame * 0.35) * 0.35 : 0;
  const bob = walking ? Math.abs(Math.sin(frame * 0.35)) * 0.1 : Math.sin(frame * 0.14) * 0.03;

  const furColor = '#e2a43b';
  const earColor = '#b8761c';
  const mudColor = muddy ? '#4a321f' : '#e2a43b';

  return (
    <group position={[position[0], position[1] + bob, position[2]]} rotation={rotation} scale={scale}>
      {/* Torso */}
      <mesh position={[0, 1.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.85, 1.65]} />
        <NoiseMaterial kind="stucco" color={furColor} repeat={[2, 2]} bumpScale={0.07} roughness={0.85} />
      </mesh>

      {/* Muddy chest/belly spots */}
      {muddy && (
        <mesh position={[0, 0.72, 0.35]}>
          <boxGeometry args={[0.72, 0.25, 0.75]} />
          <NoiseMaterial kind="bark" color={mudColor} roughness={0.95} />
        </mesh>
      )}

      {/* Red Collar + Gold Tag */}
      <mesh position={[0, 1.38, 0.65]} castShadow>
        <boxGeometry args={[0.88, 0.18, 0.36]} />
        <NoiseMaterial kind="stucco" color="#dc2626" roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.24, 0.86]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 0.06, 12]} />
        <NoiseMaterial kind="metal" color="#facc15" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Head */}
      <group position={[0, 1.68, 0.92]} rotation={[-0.08, 0, Math.sin(frame * 0.1) * 0.06]}>
        <mesh castShadow>
          <boxGeometry args={[0.84, 0.78, 0.84]} />
          <NoiseMaterial kind="stucco" color={furColor} roughness={0.84} />
        </mesh>
        {/* Snout */}
        <mesh position={[0, -0.14, 0.5]} castShadow>
          <boxGeometry args={[0.48, 0.36, 0.38]} />
          <NoiseMaterial kind="stucco" color="#f0c167" roughness={0.8} />
        </mesh>
        {/* Black Nose */}
        <mesh position={[0, -0.02, 0.7]}>
          <boxGeometry args={[0.2, 0.14, 0.1]} />
          <meshStandardMaterial color="#111827" roughness={0.35} />
        </mesh>
        {/* Happy Tongue */}
        <mesh position={[0, -0.32, 0.56]} rotation={[0.35, 0, 0]}>
          <boxGeometry args={[0.16, 0.2, 0.08]} />
          <meshStandardMaterial color="#fb7185" roughness={0.5} />
        </mesh>
        {/* Eyes */}
        <mesh position={[-0.22, 0.12, 0.43]}>
          <boxGeometry args={[0.12, 0.14, 0.06]} />
          <meshStandardMaterial color="#0f172a" roughness={0.2} />
        </mesh>
        <mesh position={[0.22, 0.12, 0.43]}>
          <boxGeometry args={[0.12, 0.14, 0.06]} />
          <meshStandardMaterial color="#0f172a" roughness={0.2} />
        </mesh>
        {/* Floppy Ears */}
        <mesh position={[-0.46, -0.06, 0.02]} rotation={[0, 0, 0.18]} castShadow>
          <boxGeometry args={[0.16, 0.54, 0.38]} />
          <NoiseMaterial kind="stucco" color={earColor} roughness={0.85} />
        </mesh>
        <mesh position={[0.46, -0.06, 0.02]} rotation={[0, 0, -0.18]} castShadow>
          <boxGeometry args={[0.16, 0.54, 0.38]} />
          <NoiseMaterial kind="stucco" color={earColor} roughness={0.85} />
        </mesh>
      </group>

      {/* Wagging Tail */}
      <group position={[0, 1.35, -0.82]} rotation={[0.55, wag, 0]}>
        <mesh position={[0, 0.35, -0.15]} castShadow>
          <boxGeometry args={[0.2, 0.75, 0.2]} />
          <NoiseMaterial kind="stucco" color={furColor} roughness={0.85} />
        </mesh>
      </group>

      {/* 4 Legs with muddy paws */}
      {[
        {x: -0.3, z: 0.55, s: stride},
        {x: 0.3, z: 0.55, s: -stride},
        {x: -0.3, z: -0.55, s: -stride},
        {x: 0.3, z: -0.55, s: stride},
      ].map((leg, idx) => (
        <group key={idx} position={[leg.x, 0.65, leg.z]} rotation={[leg.s, 0, 0]}>
          <mesh position={[0, -0.25, 0]} castShadow>
            <boxGeometry args={[0.26, 0.55, 0.26]} />
            <NoiseMaterial kind="stucco" color={furColor} roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.54, 0.04]} castShadow>
            <boxGeometry args={[0.28, 0.2, 0.34]} />
            <NoiseMaterial kind="bark" color={mudColor} roughness={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/** Hero 3D Muddy Golden Paw wedging through the closing elevator door gap */
export const MuddyPawProp: React.FC<{
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}> = ({position, rotation = [0, 0, 0], scale = 1}) => {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Forearm */}
      <mesh position={[0, 0, -0.55]} castShadow>
        <boxGeometry args={[0.42, 0.38, 1.1]} />
        <NoiseMaterial kind="stucco" color="#d99a32" roughness={0.88} />
      </mesh>
      {/* Muddy Paw Pad */}
      <mesh position={[0, -0.02, 0.14]} castShadow>
        <boxGeometry args={[0.52, 0.34, 0.56]} />
        <NoiseMaterial kind="bark" color="#4a321f" roughness={0.95} />
      </mesh>
      {/* 4 Muddy Toes */}
      {[-0.18, -0.06, 0.06, 0.18].map((tx, idx) => (
        <mesh key={idx} position={[tx, -0.05, 0.45]} castShadow>
          <boxGeometry args={[0.1, 0.22, 0.22]} />
          <NoiseMaterial kind="bark" color="#3b2616" roughness={0.96} />
        </mesh>
      ))}
    </group>
  );
};

export interface TimeElevatorEnvironmentProps {
  /** 0 = closed, 0.08 = narrow 3-inch gap, 1 = wide open */
  doorOpen: number;
  activeYear: '2026' | '2020' | '2018' | '2017';
  /** 'empty2018' = dusty empty apartment; 'stairwell' = apartment + stairs with muddy pawprints */
  apartmentMode?: 'empty2018' | 'stairwell';
  showMuddyPaw?: boolean;
  goldenWarmth?: boolean;
}

/**
 * Reusable 3D Time Elevator Cab + 2018/2017 Apartment & Stairwell (`src/locations/TimeElevatorLobby.tsx`).
 * Cab interior spans x: -3.2..3.2, z: -2.6..4.0.
 * Brass elevator doors sit at z = -2.6.
 * Apartment / Hallway spans z = -2.8..-14.5.
 */
export const TimeElevatorEnvironment: React.FC<TimeElevatorEnvironmentProps> = ({
  doorOpen,
  activeYear,
  apartmentMode = 'empty2018',
  showMuddyPaw = false,
  goldenWarmth = false,
}) => {
  const leftDoorX = -1.2 - doorOpen * 1.45;
  const rightDoorX = 1.2 + doorOpen * 1.45;

  const muddyPrints: [number, number][] = [
    [-2.8, -10.8],
    [-2.4, -9.8],
    [-2.1, -8.8],
    [-1.7, -7.7],
    [-1.3, -6.6],
    [-0.9, -5.5],
    [-0.5, -4.4],
    [-0.2, -3.4],
  ];

  return (
    <group>
      {/* Sunset skybox visible through the apartment window */}
      <RobloxSkybox mode={goldenWarmth ? 'sunset' : 'day'} />

      {/* Warm brass elevator interior lighting + apartment sunlight */}
      <ambientLight intensity={goldenWarmth ? 0.95 : 0.72} color={goldenWarmth ? '#ffe8c2' : '#e2e8f0'} />
      <hemisphereLight args={[goldenWarmth ? '#ffd599' : '#cbd5e1', '#27201c', 0.55]} />
      <pointLight position={[0, 6.2, 0.8]} color="#ffcf87" intensity={34} distance={14} castShadow />
      <pointLight
        position={[0, 6.0, -7.8]}
        color={goldenWarmth ? '#ffcf87' : '#d8e3f0'}
        intensity={goldenWarmth ? 38 : 22}
        distance={18}
        castShadow
      />

      {/* ==================== ELEVATOR CAB (z = -2.6 .. +4.2) ==================== */}
      {/* Cab Floor: Dark Checkered Marble */}
      <mesh position={[0, 0, 0.8]} receiveShadow>
        <boxGeometry args={[6.6, 0.2, 6.8]} />
        <NoiseMaterial kind="concrete" color="#332c28" repeat={[4, 4]} bumpScale={0.07} roughness={0.55} />
      </mesh>
      {/* Cab Ceiling */}
      <mesh position={[0, 7.2, 0.8]}>
        <boxGeometry args={[6.8, 0.3, 7.0]} />
        <NoiseMaterial kind="wood" color="#3b2314" repeat={[3, 3]} roughness={0.7} />
      </mesh>
      {/* Brass Ceiling Light Fixture */}
      <mesh position={[0, 6.95, 0.8]}>
        <boxGeometry args={[2.2, 0.18, 2.2]} />
        <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={1.1} roughness={0.2} />
      </mesh>

      {/* Cab Side Walls (Mahogany Wood + Brass Trim) */}
      <mesh position={[-3.25, 3.6, 0.8]} receiveShadow>
        <boxGeometry args={[0.3, 7.2, 6.8]} />
        <NoiseMaterial kind="wood" color="#522c18" repeat={[3, 3]} bumpScale={0.09} roughness={0.68} />
      </mesh>
      <mesh position={[3.25, 3.6, 0.8]} receiveShadow>
        <boxGeometry args={[0.3, 7.2, 6.8]} />
        <NoiseMaterial kind="wood" color="#522c18" repeat={[3, 3]} bumpScale={0.09} roughness={0.68} />
      </mesh>
      {/* Cab Back Wall (behind camera when looking out) */}
      <mesh position={[0, 3.6, 4.15]} receiveShadow>
        <boxGeometry args={[6.8, 7.2, 0.3]} />
        <NoiseMaterial kind="wood" color="#472514" repeat={[3, 3]} roughness={0.7} />
      </mesh>

      {/* Brass Handrails on Cab Walls */}
      <mesh position={[-3.0, 2.3, 0.8]} castShadow>
        <boxGeometry args={[0.14, 0.14, 5.8]} />
        <NoiseMaterial kind="metal" color="#d4af37" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[3.0, 2.3, 0.8]} castShadow>
        <boxGeometry args={[0.14, 0.14, 5.8]} />
        <NoiseMaterial kind="metal" color="#d4af37" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Glowing Year Button Panel on Right Front Wall (x = 2.55, z = -2.35) */}
      <group position={[2.45, 3.55, -2.32]}>
        <mesh castShadow>
          <boxGeometry args={[1.25, 2.7, 0.16]} />
          <NoiseMaterial kind="metal" color="#b8860b" metalness={0.82} roughness={0.3} />
        </mesh>
        <YearPlaqueMesh label="2026" position={[0, 0.88, 0.1]} size={[0.98, 0.42]} active={activeYear === '2026'} />
        <YearPlaqueMesh label="2020" position={[0, 0.3, 0.1]} size={[0.98, 0.42]} active={activeYear === '2020'} />
        <YearPlaqueMesh label="2018" position={[0, -0.28, 0.1]} size={[0.98, 0.42]} active={activeYear === '2018'} />
        <YearPlaqueMesh label="2017" position={[0, -0.86, 0.1]} size={[0.98, 0.42]} active={activeYear === '2017'} />
      </group>

      {/* Brass Frame around Elevator Doorway (z = -2.6) */}
      <mesh position={[-2.75, 3.6, -2.6]} castShadow>
        <boxGeometry args={[0.9, 7.2, 0.45]} />
        <NoiseMaterial kind="metal" color="#b8860b" metalness={0.78} roughness={0.32} />
      </mesh>
      <mesh position={[2.75, 3.6, -2.6]} castShadow>
        <boxGeometry args={[0.9, 7.2, 0.45]} />
        <NoiseMaterial kind="metal" color="#b8860b" metalness={0.78} roughness={0.32} />
      </mesh>
      <mesh position={[0, 6.25, -2.6]} castShadow>
        <boxGeometry args={[6.4, 1.9, 0.48]} />
        <NoiseMaterial kind="metal" color="#9a6e08" metalness={0.76} roughness={0.34} />
      </mesh>

      {/* Vintage Brass Year Dial Display above Elevator Doors */}
      <YearPlaqueMesh label={activeYear} position={[0, 6.15, -2.33]} size={[2.2, 0.85]} active={true} />

      {/* Sliding Brass Elevator Doors */}
      <mesh position={[leftDoorX, 2.75, -2.6]} castShadow receiveShadow>
        <boxGeometry args={[2.38, 5.3, 0.22]} />
        <NoiseMaterial kind="metal" color="#c99a2e" repeat={[2, 3]} metalness={0.78} roughness={0.3} />
      </mesh>
      <mesh position={[rightDoorX, 2.75, -2.6]} castShadow receiveShadow>
        <boxGeometry args={[2.38, 5.3, 0.22]} />
        <NoiseMaterial kind="metal" color="#c99a2e" repeat={[2, 3]} metalness={0.78} roughness={0.3} />
      </mesh>

      {/* Hero Muddy Golden Paw reaching through the door gap */}
      {showMuddyPaw && <MuddyPawProp position={[0.05, 1.15, -2.35]} rotation={[0, 0.12, 0]} scale={1.15} />}

      {/* ==================== APARTMENT / HALLWAY (z = -2.8 .. -14.5) ==================== */}
      {/* Hardwood Floor */}
      <mesh position={[0, 0, -8.6]} receiveShadow>
        <boxGeometry args={[14.0, 0.2, 12.0]} />
        <NoiseMaterial
          kind="wood"
          color={apartmentMode === 'empty2018' ? '#7a5a43' : '#8c5a32'}
          repeat={[8, 8]}
          bumpScale={0.09}
          roughness={0.78}
        />
      </mesh>
      {/* Apartment Ceiling */}
      <mesh position={[0, 7.4, -8.6]}>
        <boxGeometry args={[14.2, 0.3, 12.2]} />
        <NoiseMaterial kind="stucco" color="#cbd5e1" repeat={[4, 4]} roughness={0.85} />
      </mesh>
      {/* Apartment Side Walls */}
      <mesh position={[-6.8, 3.7, -8.6]} receiveShadow>
        <boxGeometry args={[0.4, 7.4, 12.0]} />
        <NoiseMaterial kind="stucco" color="#d6cfc2" repeat={[5, 3]} bumpScale={0.08} roughness={0.86} />
      </mesh>
      <mesh position={[6.8, 3.7, -8.6]} receiveShadow>
        <boxGeometry args={[0.4, 7.4, 12.0]} />
        <NoiseMaterial kind="stucco" color="#d6cfc2" repeat={[5, 3]} bumpScale={0.08} roughness={0.86} />
      </mesh>

      {/* Back Wall with Large Window Opening on Right */}
      <mesh position={[-3.2, 3.7, -14.4]} receiveShadow>
        <boxGeometry args={[7.4, 7.4, 0.4]} />
        <NoiseMaterial kind="stucco" color="#cfc7b8" repeat={[4, 3]} bumpScale={0.08} roughness={0.86} />
      </mesh>
      <mesh position={[3.6, 1.1, -14.4]} receiveShadow>
        <boxGeometry args={[6.4, 2.2, 0.4]} />
        <NoiseMaterial kind="stucco" color="#cfc7b8" repeat={[3, 1]} roughness={0.86} />
      </mesh>
      <mesh position={[3.6, 6.2, -14.4]} receiveShadow>
        <boxGeometry args={[6.4, 2.4, 0.4]} />
        <NoiseMaterial kind="stucco" color="#cfc7b8" repeat={[3, 1]} roughness={0.86} />
      </mesh>
      {/* Window Mullions */}
      <mesh position={[3.6, 3.6, -14.4]}>
        <boxGeometry args={[0.14, 2.8, 0.2]} />
        <NoiseMaterial kind="wood" color="#f8fafc" roughness={0.5} />
      </mesh>

      {/* Cardboard Moving Box in Empty 2018 Apartment */}
      <mesh position={[-3.6, 0.75, -10.8]} rotation={[0, 0.25, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.4, 1.3, 1.4]} />
        <NoiseMaterial kind="wood" color="#a1784d" repeat={[2, 2]} roughness={0.9} />
      </mesh>
      <mesh position={[-2.1, 0.55, -11.4]} rotation={[0, -0.18, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.0, 0.9, 1.0]} />
        <NoiseMaterial kind="wood" color="#b0895c" repeat={[2, 2]} roughness={0.9} />
      </mesh>

      {/* Stairwell + Muddy Pawprints leading down to the elevator */}
      {apartmentMode === 'stairwell' && (
        <group>
          {/* Wooden Staircase on Left */}
          {[0, 1, 2, 3, 4, 5].map((step) => (
            <mesh key={step} position={[-4.5, 0.35 + step * 0.55, -11.5 - step * 0.65]} castShadow receiveShadow>
              <boxGeometry args={[3.4, 0.45, 0.72]} />
              <NoiseMaterial kind="wood" color="#6b4423" repeat={[2, 1]} roughness={0.8} />
            </mesh>
          ))}
          {/* Muddy Pawprint Trail leading from stairs to elevator */}
          {muddyPrints.map(([px, pz], idx) => (
            <group key={idx} position={[px, 0.12, pz]} rotation={[0, -0.25, 0]}>
              <mesh>
                <cylinderGeometry args={[0.16, 0.16, 0.03, 10]} />
                <NoiseMaterial kind="bark" color="#4a321f" roughness={0.95} />
              </mesh>
              {[-0.1, 0, 0.1].map((ox, j) => (
                <mesh key={j} position={[ox, 0, 0.18]}>
                  <cylinderGeometry args={[0.05, 0.05, 0.03, 8]} />
                  <NoiseMaterial kind="bark" color="#4a321f" roughness={0.95} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      )}
    </group>
  );
};

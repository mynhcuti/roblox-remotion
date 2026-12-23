import React from 'react';
import {NoiseMaterial} from '../materials/robloxMaterials';

export const COZY_KITCHEN_ANCHORS = {
  table_left: [-2.15, 0, 0.2] as [number, number, number],
  table_right: [2.15, 0, 0.2] as [number, number, number],
  table_center: [0, 0, 0.2] as [number, number, number],
  window_side: [0, 0, -4.4] as [number, number, number],
  doorway: [5.4, 0, 3.6] as [number, number, number],
};

export interface CozyKitchenSetProps {
  /** Outside window mood: snowy blue night (Rô Tới Chơi signature contrast) or golden morning */
  outsideMood?: 'winter_night' | 'day';
}

const DiningChair: React.FC<{position: [number, number, number]; rotY: number}> = ({position, rotY}) => (
  <group position={position} rotation={[0, rotY, 0]}>
    <mesh position={[0, 1.38, 0]} castShadow receiveShadow>
      <boxGeometry args={[1.65, 0.18, 1.55]} />
      <NoiseMaterial kind="wood" color="#7c4a24" roughness={0.8} />
    </mesh>
    <mesh position={[0, 2.55, -0.7]} castShadow>
      <boxGeometry args={[1.65, 2.15, 0.16]} />
      <NoiseMaterial kind="wood" color="#6b3e1d" roughness={0.82} />
    </mesh>
    {[
      [-0.68, 0.68, -0.64],
      [0.68, 0.68, -0.64],
      [-0.68, 0.68, 0.64],
      [0.68, 0.68, 0.64],
    ].map((p, i) => (
      <mesh key={i} position={p as [number, number, number]} castShadow>
        <boxGeometry args={[0.16, 1.36, 0.16]} />
        <NoiseMaterial kind="wood" color="#5c3418" roughness={0.86} />
      </mesh>
    ))}
  </group>
);

/**
 * Warm tungsten timber-cabin kitchen with wooden dining table, milk carton, breakfast plates,
 * hanging warm ceiling lamp, and a panoramic window contrasting against cold blue snowy night outside.
 */
export const CozyKitchenSet: React.FC<CozyKitchenSetProps> = ({outsideMood = 'winter_night'}) => {
  const isColdOutside = outsideMood === 'winter_night';

  return (
    <group>
      <color attach="background" args={[isColdOutside ? '#0f1e36' : '#8ecae6']} />
      <fog attach="fog" args={[isColdOutside ? '#152742' : '#d8ebf8', 18, 56]} />

      {/* Warm indoor key + cozy tungsten hanging pool */}
      <ambientLight intensity={0.3} color="#ffd9b3" />
      <hemisphereLight args={['#ffdda8', '#3d2818', 0.42]} />
      <directionalLight
        position={[8, 12, 8]}
        intensity={1.05}
        color="#ffdfb0"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      {/* Warm hanging lamp directly over dining table */}
      <pointLight position={[0, 6.4, 0.2]} color="#ffb85c" intensity={26} distance={20} decay={1.5} />
      {/* Cool moonlight spill from back window for warm/cool cinematic contrast */}
      <pointLight
        position={[0, 5.2, -6.2]}
        color={isColdOutside ? '#60a5fa' : '#e0f2fe'}
        intensity={isColdOutside ? 14 : 18}
        distance={16}
      />

      {/* Floor planks */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[22, 22]} />
        <NoiseMaterial kind="wood" color="#784b2a" repeat={[7, 7]} bumpScale={0.08} roughness={0.82} />
      </mesh>
      {/* Woven rug under dining table */}
      <mesh position={[0, 0.03, 0.2]} receiveShadow>
        <boxGeometry args={[8.2, 0.06, 5.8]} />
        <NoiseMaterial kind="stucco" color="#7f3d2d" repeat={[4, 3]} roughness={0.94} />
      </mesh>

      {/* Ceiling & hanging lamp */}
      <mesh position={[0, 9.4, 0]}>
        <boxGeometry args={[22, 0.35, 22]} />
        <NoiseMaterial kind="wood" color="#5c381f" repeat={[5, 5]} roughness={0.86} />
      </mesh>
      <mesh position={[0, 8.1, 0.2]}>
        <cylinderGeometry args={[0.05, 0.05, 2.4, 8]} />
        <NoiseMaterial kind="metal" color="#1e293b" roughness={0.5} />
      </mesh>
      <mesh position={[0, 6.85, 0.2]} castShadow>
        <coneGeometry args={[1.05, 0.72, 16]} />
        <NoiseMaterial kind="metal" color="#d97706" roughness={0.4} metalness={0.35} />
      </mesh>
      <mesh position={[0, 6.55, 0.2]}>
        <sphereGeometry args={[0.28, 12, 10]} />
        <meshStandardMaterial color="#fffbeb" emissive="#fbbf24" emissiveIntensity={2.8} />
      </mesh>

      {/* Back Wall with Wide Window opening */}
      <mesh position={[-6.8, 4.7, -7.2]} receiveShadow>
        <boxGeometry args={[8.4, 9.4, 0.55]} />
        <NoiseMaterial kind="wood" color="#966138" repeat={[3, 3]} roughness={0.84} />
      </mesh>
      <mesh position={[6.8, 4.7, -7.2]} receiveShadow>
        <boxGeometry args={[8.4, 9.4, 0.55]} />
        <NoiseMaterial kind="wood" color="#966138" repeat={[3, 3]} roughness={0.84} />
      </mesh>
      <mesh position={[0, 1.45, -7.2]} receiveShadow>
        <boxGeometry args={[5.4, 2.9, 0.55]} />
        <NoiseMaterial kind="wood" color="#966138" repeat={[2, 1]} roughness={0.84} />
      </mesh>
      <mesh position={[0, 8.2, -7.2]} receiveShadow>
        <boxGeometry args={[5.4, 2.4, 0.55]} />
        <NoiseMaterial kind="wood" color="#966138" repeat={[2, 1]} roughness={0.84} />
      </mesh>
      {/* Window Mullions */}
      <mesh position={[0, 4.95, -7.12]}>
        <boxGeometry args={[0.16, 4.15, 0.16]} />
        <NoiseMaterial kind="wood" color="#f5e6d3" roughness={0.75} />
      </mesh>
      <mesh position={[0, 4.95, -7.12]}>
        <boxGeometry args={[5.2, 0.16, 0.16]} />
        <NoiseMaterial kind="wood" color="#f5e6d3" roughness={0.75} />
      </mesh>
      {/* Curtains flanking window */}
      {[-2.8, 2.8].map((x, i) => (
        <mesh key={i} position={[x, 5.1, -6.72]} castShadow>
          <boxGeometry args={[0.9, 4.6, 0.25]} />
          <NoiseMaterial kind="stucco" color="#b94a3e" roughness={0.92} />
        </mesh>
      ))}
      {/* Snowy exterior pine silhouettes visible through window */}
      <mesh position={[0, 4.6, -12.5]}>
        <planeGeometry args={[18, 12]} />
        <meshBasicMaterial color={isColdOutside ? '#14294a' : '#7dd3fc'} />
      </mesh>
      {[-3.2, -0.8, 2.2].map((x, i) => (
        <mesh key={i} position={[x, 3.8, -10.4]}>
          <coneGeometry args={[1.5, 4.4, 7]} />
          <NoiseMaterial kind="foliage" color={isColdOutside ? '#1e3a4c' : '#2d6a4f'} roughness={0.9} />
        </mesh>
      ))}

      {/* Side & Front Cabin Walls */}
      <mesh position={[-9.5, 4.7, 0]} receiveShadow>
        <boxGeometry args={[0.55, 9.4, 22]} />
        <NoiseMaterial kind="wood" color="#8a5832" repeat={[6, 3]} roughness={0.85} />
      </mesh>
      <mesh position={[9.5, 4.7, 0]} receiveShadow>
        <boxGeometry args={[0.55, 9.4, 22]} />
        <NoiseMaterial kind="wood" color="#8a5832" repeat={[6, 3]} roughness={0.85} />
      </mesh>
      {/* Kitchen counter along left wall */}
      <mesh position={[-7.8, 1.5, -2.5]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 3.0, 7.6]} />
        <NoiseMaterial kind="wood" color="#5c3920" repeat={[2, 2]} roughness={0.8} />
      </mesh>
      <mesh position={[-7.8, 3.08, -2.5]} castShadow receiveShadow>
        <boxGeometry args={[2.58, 0.16, 7.8]} />
        <NoiseMaterial kind="concrete" color="#e2e8f0" repeat={[2, 4]} roughness={0.5} />
      </mesh>

      {/* Center Dining Table */}
      <mesh position={[0, 2.42, 0.2]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.22, 2.8]} />
        <NoiseMaterial kind="wood" color="#9e6234" repeat={[3, 2]} roughness={0.75} />
      </mesh>
      {[
        [-1.45, 1.16, -0.95],
        [1.45, 1.16, -0.95],
        [-1.45, 1.16, 1.35],
        [1.45, 1.16, 1.35],
      ].map((p, i) => (
        <mesh key={i} position={p as [number, number, number]} castShadow>
          <boxGeometry args={[0.22, 2.32, 0.22]} />
          <NoiseMaterial kind="wood" color="#6b3f1e" roughness={0.85} />
        </mesh>
      ))}
      {/* Breakfast tabletop props: milk carton, plates, mugs */}
      <mesh position={[0.05, 2.95, -0.35]} castShadow>
        <boxGeometry args={[0.42, 0.85, 0.42]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.5} />
      </mesh>
      <mesh position={[0.05, 3.1, -0.35]}>
        <boxGeometry args={[0.44, 0.26, 0.44]} />
        <meshStandardMaterial color="#2563eb" roughness={0.5} />
      </mesh>
      {[-1.02, 1.02].map((x, i) => (
        <group key={i} position={[x, 2.58, 0.2]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.48, 0.42, 0.08, 16]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.35} />
          </mesh>
          <mesh position={[0.55, 0.2, -0.35]} castShadow>
            <cylinderGeometry args={[0.18, 0.16, 0.42, 12]} />
            <meshStandardMaterial color={i === 0 ? '#f59e0b' : '#38bdf8'} roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Dining Chairs matching COZY_KITCHEN_ANCHORS */}
      <DiningChair position={COZY_KITCHEN_ANCHORS.table_left} rotY={Math.PI / 2} />
      <DiningChair position={COZY_KITCHEN_ANCHORS.table_right} rotY={-Math.PI / 2} />
    </group>
  );
};

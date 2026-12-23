import React from 'react';
import {NoiseMaterial} from '../materials/robloxMaterials';
import {RobloxSkybox, type SkyMode} from '../components/RobloxSkybox';

export const MIST_FOREST_ANCHORS = {
  clearing_left: [-2.6, 0, 1.4] as [number, number, number],
  clearing_right: [2.6, 0, 1.4] as [number, number, number],
  clearing_center: [0, 0, 0.6] as [number, number, number],
  altar: [0, 0, -5.2] as [number, number, number],
};

const PineTree: React.FC<{position: [number, number, number]; scale?: number}> = ({position, scale = 1}) => (
  <group position={position} scale={[scale, scale, scale]}>
    <mesh position={[0, 2.6, 0]} castShadow>
      <cylinderGeometry args={[0.42, 0.58, 5.2, 8]} />
      <NoiseMaterial kind="bark" color="#4a3322" roughness={0.94} />
    </mesh>
    <mesh position={[0, 6.2, 0]} castShadow>
      <coneGeometry args={[2.9, 5.4, 7]} />
      <NoiseMaterial kind="foliage" color="#1f4230" roughness={0.9} />
    </mesh>
    <mesh position={[0, 9.2, 0]} castShadow>
      <coneGeometry args={[2.1, 4.6, 7]} />
      <NoiseMaterial kind="foliage" color="#26503a" roughness={0.9} />
    </mesh>
  </group>
);

export interface MistForestSetProps {
  skyMode?: SkyMode;
  glowAltar?: boolean;
}

/**
 * Misty pine forest clearing with ancient mossy stone monoliths and an optional glowing rune altar.
 * Tailored for surreal discovery, rules-horror climax, and forest mystery sequences.
 */
export const MistForestSet: React.FC<MistForestSetProps> = ({
  skyMode = 'mist_dusk',
  glowAltar = true,
}) => {
  const treeCoords: Array<[number, number, number]> = [
    [-11, 0, -14],
    [-6, 0, -16],
    [0, 0, -17],
    [6, 0, -15],
    [12, 0, -13],
    [-13, 0, -7],
    [13, 0, -6],
    [-11, 0, 0],
    [11, 0, 1],
    [-12, 0, 7],
    [12, 0, 8],
    [-8, 0, -10],
    [8, 0, -10],
  ];

  const monoliths: Array<[number, number, number, number]> = [
    [-6.2, -5.6, 5.4, 0.25],
    [6.2, -5.6, 5.0, -0.3],
    [-7.6, -0.6, 4.2, 0.1],
    [7.6, -0.6, 4.6, -0.15],
    [-3.4, -8.8, 6.2, 0.08],
    [3.4, -8.8, 5.8, -0.08],
  ];

  return (
    <group>
      <RobloxSkybox mode={skyMode} />

      {/* Mossy forest ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -2]} receiveShadow>
        <planeGeometry args={[95, 95]} />
        <NoiseMaterial kind="grass" color="#2b4531" repeat={[26, 26]} bumpScale={0.14} roughness={0.95} />
      </mesh>

      {/* Stone clearing disc */}
      <mesh position={[0, 0.05, -2.5]} receiveShadow>
        <cylinderGeometry args={[7.2, 7.6, 0.1, 18]} />
        <NoiseMaterial kind="concrete" color="#525c66" repeat={[4, 4]} bumpScale={0.1} roughness={0.92} />
      </mesh>

      {/* Ancient Stone Monolith Ring */}
      {monoliths.map(([x, z, h, ry], i) => (
        <mesh key={i} position={[x, h / 2, z]} rotation={[0, ry, (i % 2 === 0 ? 1 : -1) * 0.05]} castShadow receiveShadow>
          <boxGeometry args={[1.65, h, 1.15]} />
          <NoiseMaterial kind="concrete" color="#4b5563" repeat={[1, 3]} bumpScale={0.14} roughness={0.94} />
        </mesh>
      ))}

      {/* Central Stone Pedestal / Altar */}
      <group position={MIST_FOREST_ANCHORS.altar}>
        <mesh position={[0, 0.65, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.8, 1.3, 2.2]} />
          <NoiseMaterial kind="concrete" color="#475569" repeat={[2, 1]} roughness={0.9} />
        </mesh>
        {glowAltar && (
          <>
            <mesh position={[0, 1.36, 0]}>
              <boxGeometry args={[2.1, 0.08, 1.5]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={1.4} />
            </mesh>
            <pointLight position={[0, 2.8, 0.6]} color="#38bdf8" intensity={18} distance={16} decay={1.6} />
          </>
        )}
      </group>

      {/* Surrounding Pine Trees */}
      {treeCoords.map(([x, y, z], i) => (
        <PineTree key={i} position={[x, y, z]} scale={0.9 + (i % 3) * 0.18} />
      ))}
    </group>
  );
};

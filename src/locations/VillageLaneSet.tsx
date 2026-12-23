import React from 'react';
import {NoiseMaterial} from '../materials/robloxMaterials';
import {RobloxSkybox, type SkyMode} from '../components/RobloxSkybox';

export const VILLAGE_LANE_ANCHORS = {
  lane_front: [0, 0, 5.5] as [number, number, number],
  lane_mid: [0, 0, 0.5] as [number, number, number],
  lane_back: [0, 0, -6.5] as [number, number, number],
  lane_left: [-2.4, 0, 1.5] as [number, number, number],
  lane_right: [2.4, 0, 1.5] as [number, number, number],
};

const Cottage: React.FC<{
  position: [number, number, number];
  rotY: number;
  wallColor: string;
  roofColor: string;
  lit: boolean;
}> = ({position, rotY, wallColor, roofColor, lit}) => (
  <group position={position} rotation={[0, rotY, 0]}>
    <mesh position={[0, 3.2, 0]} castShadow receiveShadow>
      <boxGeometry args={[7.2, 6.4, 6.4]} />
      <NoiseMaterial kind="stucco" color={wallColor} repeat={[3, 2]} roughness={0.88} />
    </mesh>
    {/* Timber corner beams */}
    {[
      [-3.55, 3.2, 3.15],
      [3.55, 3.2, 3.15],
      [-3.55, 3.2, -3.15],
      [3.55, 3.2, -3.15],
    ].map((p, i) => (
      <mesh key={i} position={p as [number, number, number]} castShadow>
        <boxGeometry args={[0.42, 6.5, 0.42]} />
        <NoiseMaterial kind="wood" color="#5c3a21" roughness={0.86} />
      </mesh>
    ))}
    {/* Pitched roof */}
    <mesh position={[0, 8.2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
      <coneGeometry args={[6.1, 4.0, 4]} />
      <NoiseMaterial kind="roof" color={roofColor} repeat={[3, 2]} roughness={0.85} />
    </mesh>
    {/* Door */}
    <mesh position={[0, 1.9, 3.24]} castShadow>
      <boxGeometry args={[1.65, 3.6, 0.18]} />
      <NoiseMaterial kind="wood" color="#4a2c16" roughness={0.84} />
    </mesh>
    {/* Glowing warm cottage windows */}
    {[-2.15, 2.15].map((x, i) => (
      <mesh key={i} position={[x, 3.7, 3.24]}>
        <boxGeometry args={[1.35, 1.45, 0.14]} />
        <meshStandardMaterial
          color={lit ? '#fde68a' : '#334155'}
          emissive={lit ? '#f59e0b' : '#000000'}
          emissiveIntensity={lit ? 1.55 : 0}
          roughness={0.25}
        />
      </mesh>
    ))}
    {lit && <pointLight position={[0, 3.5, 4.5]} color="#ffbe5c" intensity={12} distance={14} decay={1.6} />}
  </group>
);

export interface VillageLaneSetProps {
  skyMode?: SkyMode;
}

/**
 * Cobblestone village lane flanked by timber cottages, wooden fence, and warm glowing lanterns.
 * Ideal for bird's-eye walk-and-talk shots and sunset/night town discoveries.
 */
export const VillageLaneSet: React.FC<VillageLaneSetProps> = ({skyMode = 'sunset'}) => {
  const lit = skyMode !== 'day';

  return (
    <group>
      <RobloxSkybox mode={skyMode} />

      {/* Grass verge */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -4]} receiveShadow>
        <planeGeometry args={[90, 90]} />
        <NoiseMaterial
          kind="grass"
          color={skyMode === 'winter_night' ? '#cbd5e1' : skyMode === 'night' ? '#243c26' : '#4a7c3f'}
          repeat={[24, 24]}
          bumpScale={0.1}
          roughness={0.92}
        />
      </mesh>

      {/* Cobblestone lane running along Z */}
      <mesh position={[0, 0.04, -4]} receiveShadow>
        <boxGeometry args={[7.8, 0.08, 60]} />
        <NoiseMaterial kind="brick" color="#8c8378" repeat={[3, 24]} bumpScale={0.12} roughness={0.88} />
      </mesh>

      {/* Low wooden fences bordering the lane */}
      {[-4.35, 4.35].map((x, side) => (
        <group key={side}>
          {[-18, -12, -6, 0, 6, 12].map((z, i) => (
            <mesh key={i} position={[x, 0.85, z]} castShadow receiveShadow>
              <boxGeometry args={[0.24, 1.7, 0.24]} />
              <NoiseMaterial kind="wood" color="#6b4423" roughness={0.86} />
            </mesh>
          ))}
          <mesh position={[x, 1.25, -3]} castShadow>
            <boxGeometry args={[0.14, 0.2, 34]} />
            <NoiseMaterial kind="wood" color="#7c522d" repeat={[10, 1]} roughness={0.86} />
          </mesh>
          <mesh position={[x, 0.62, -3]} castShadow>
            <boxGeometry args={[0.14, 0.2, 34]} />
            <NoiseMaterial kind="wood" color="#7c522d" repeat={[10, 1]} roughness={0.86} />
          </mesh>
        </group>
      ))}

      {/* Street Lanterns casting warm pools onto the lane */}
      {[
        [-4.1, -9],
        [4.1, -2],
        [-4.1, 6],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 3.5, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.18, 7.0, 8]} />
            <NoiseMaterial kind="metal" color="#1e293b" roughness={0.5} metalness={0.5} />
          </mesh>
          <mesh position={[x < 0 ? 0.55 : -0.55, 6.75, 0]}>
            <boxGeometry args={[0.48, 0.56, 0.48]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#fbbf24"
              emissiveIntensity={lit ? 2.4 : 0.4}
            />
          </mesh>
          {lit && (
            <pointLight
              position={[x < 0 ? 0.75 : -0.75, 6.2, 0]}
              color="#ffca66"
              intensity={22}
              distance={18}
              decay={1.5}
            />
          )}
        </group>
      ))}

      {/* Timber Cottages flanking both sides (spaced cleanly out at ±11.4 so high crane cameras never clip roofs) */}
      <Cottage position={[-11.4, 0, -10]} rotY={Math.PI / 2} wallColor="#e6d5b8" roofColor="#8d493a" lit={lit} />
      <Cottage position={[11.4, 0, -8]} rotY={-Math.PI / 2} wallColor="#d8ccb8" roofColor="#4f5d75" lit={lit} />
      <Cottage position={[-11.4, 0, 2]} rotY={Math.PI / 2} wallColor="#dfd3c3" roofColor="#7a4434" lit={lit} />
      <Cottage position={[11.4, 0, 4]} rotY={-Math.PI / 2} wallColor="#e8dcc8" roofColor="#5c4b51" lit={lit} />
      <Cottage position={[-11.4, 0, 13]} rotY={Math.PI / 2} wallColor="#d6cab6" roofColor="#6b4423" lit={lit} />

      {/* Background Pine Trees */}
      {[
        [-14, -22],
        [-5, -26],
        [4, -25],
        [13, -21],
        [-15, -2],
        [15, -1],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 2.2, 0]} castShadow>
            <cylinderGeometry args={[0.45, 0.6, 4.4, 8]} />
            <NoiseMaterial kind="bark" color="#5c3d24" roughness={0.92} />
          </mesh>
          <mesh position={[0, 6.2, 0]} castShadow>
            <coneGeometry args={[2.8, 6.2, 7]} />
            <NoiseMaterial kind="foliage" color={skyMode === 'winter_night' ? '#334e5e' : '#2d5a34'} roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

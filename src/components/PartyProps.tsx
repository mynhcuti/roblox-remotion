import React from 'react';
import * as THREE from 'three';
import {useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';

/** Overhead street party arch with spinning mirrored disco ball & colorful party beams */
export const DiscoStreetRig: React.FC<{
  position: [number, number, number];
  active?: boolean;
  phase?: number;
}> = ({position, active = true, phase = 0}) => {
  const frame = useCurrentFrame();
  const spin = active ? frame * 0.08 + phase : phase;
  const beatPulse = active ? 1.0 + Math.abs(Math.sin(frame * 0.35 + phase)) * 0.25 : 0;
  const colorIdx = Math.floor((frame + phase * 10) / 8) % 3;
  const beamColors = ['#ff3b9a', '#00e5ff', '#ffd43b'];
  const c1 = beamColors[colorIdx];
  const c2 = beamColors[(colorIdx + 1) % 3];

  return (
    <group position={position}>
      {/* Support truss pillars on sidewalk edges (outside street lane) */}
      {[-5.8, 5.8].map((px) => (
        <mesh key={px} position={[px, 5.2, 0]} castShadow>
          <boxGeometry args={[0.38, 10.4, 0.38]} />
          <NoiseMaterial kind="metal" color="#2d3342" metalness={0.72} roughness={0.36} />
        </mesh>
      ))}
      <mesh position={[0, 10.2, 0]} castShadow>
        <boxGeometry args={[12.0, 0.42, 0.42]} />
        <NoiseMaterial kind="metal" color="#3b4254" metalness={0.72} roughness={0.34} />
      </mesh>

      {/* Hanging disco ball */}
      <mesh position={[0, 9.4, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 1.4, 8]} />
        <NoiseMaterial kind="metal" color="#495057" metalness={0.7} roughness={0.3} />
      </mesh>
      <group position={[0, 8.4, 0]} rotation={[0, spin, 0]}>
        <mesh castShadow>
          <icosahedronGeometry args={[0.82, 1]} />
          <meshStandardMaterial
            color={active ? '#f1f5f9' : '#64748b'}
            emissive={active ? c1 : '#000000'}
            emissiveIntensity={active ? 0.45 : 0}
            metalness={0.92}
            roughness={0.14}
            flatShading
          />
        </mesh>
      </group>

      {active && (
        <>
          <pointLight position={[0, 6.0, 0]} color={c1} intensity={26 * beatPulse} distance={18} />
          <pointLight position={[2.2, 5.2, 1.2]} color={c2} intensity={16 * beatPulse} distance={15} />
          {/* Transparent disco floor light cones */}
          <mesh position={[-1.8, 3.6, 0]} rotation={[0, 0, -0.32]}>
            <coneGeometry args={[2.1, 7.2, 16, 1, true]} />
            <meshBasicMaterial
              color={c1}
              transparent
              opacity={0.14}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[1.8, 3.6, 0]} rotation={[0, 0, 0.32]}>
            <coneGeometry args={[2.1, 7.2, 16, 1, true]} />
            <meshBasicMaterial
              color={c2}
              transparent
              opacity={0.14}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </>
      )}
    </group>
  );
};

/** Grounded 3D Party Speaker Tower with pulsing bass cones */
export const PartySpeakerTower: React.FC<{
  position: [number, number, number];
  rotY?: number;
  active?: boolean;
}> = ({position, rotY = 0, active = true}) => {
  const frame = useCurrentFrame();
  const bump = active ? 1.0 + Math.abs(Math.sin(frame * 0.45)) * 0.12 : 1.0;
  const ringColor = active ? (Math.floor(frame / 6) % 2 === 0 ? '#ff3b9a' : '#00e5ff') : '#475569';

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 1.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.65, 3.0, 1.35]} />
        <NoiseMaterial kind="metal" color="#1e2330" repeat={[1, 2]} metalness={0.45} roughness={0.55} />
      </mesh>
      {[0.82, 2.05].map((sy, idx) => (
        <group key={idx} position={[0, sy, 0.69]} scale={[bump, bump, 1]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.56, 0.56, 0.1, 18]} />
            <meshStandardMaterial
              color={ringColor}
              emissive={active ? ringColor : '#000000'}
              emissiveIntensity={active ? 1.4 : 0}
            />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.05]}>
            <cylinderGeometry args={[0.38, 0.38, 0.12, 16]} />
            <meshStandardMaterial color="#111827" roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/** Giant Party Power Generator Box with mechanical pull-lever */
export const PartyPowerGenerator: React.FC<{
  position: [number, number, number];
  rotY?: number;
  poweredOn?: boolean;
}> = ({position, rotY = 0, poweredOn = true}) => {
  const frame = useCurrentFrame();
  const blink = poweredOn && Math.floor(frame / 5) % 2 === 0;
  // Lever starts UP (+0.45 rad), pulled DOWN (-0.85 rad) when shut off
  const leverAngle = poweredOn ? 0.5 : -0.85;

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Main industrial steel cabinet */}
      <mesh position={[0, 1.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.3, 2.9, 1.5]} />
        <NoiseMaterial kind="metal" color="#3b4454" repeat={[2, 2]} metalness={0.62} roughness={0.42} />
      </mesh>
      {/* Hazard yellow base trim */}
      <mesh position={[0, 0.25, 0]}>
        <boxGeometry args={[2.46, 0.5, 1.66]} />
        <NoiseMaterial kind="metal" color="#f59f00" metalness={0.4} roughness={0.5} />
      </mesh>
      {/* Glowing power status core */}
      <mesh position={[-0.45, 1.85, 0.78]}>
        <boxGeometry args={[0.8, 0.9, 0.12]} />
        <meshStandardMaterial
          color={poweredOn ? '#22d3ee' : '#334155'}
          emissive={poweredOn ? (blink ? '#00f5d4' : '#ff3b9a') : '#000000'}
          emissiveIntensity={poweredOn ? 2.2 : 0}
        />
      </mesh>
      {/* Giant pull-lever on right front */}
      <group position={[0.62, 1.75, 0.76]} rotation={[leverAngle, 0, 0]}>
        <mesh position={[0, 0.45, 0.12]} castShadow>
          <cylinderGeometry args={[0.08, 0.08, 0.95, 10]} />
          <NoiseMaterial kind="metal" color="#cbd5e1" metalness={0.8} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.95, 0.12]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.16, 0.16, 0.56, 12]} />
          <meshStandardMaterial
            color={poweredOn ? '#ef4444' : '#64748b'}
            emissive={poweredOn ? '#dc2626' : '#000000'}
            emissiveIntensity={poweredOn ? 0.7 : 0}
          />
        </mesh>
      </group>
      {/* Thick power cable running along the ground toward City Hall */}
      <mesh position={[0, 0.08, -1.6]} castShadow>
        <cylinderGeometry args={[0.14, 0.14, 3.0, 10]} />
        <NoiseMaterial kind="metal" color="#1e293b" metalness={0.4} roughness={0.6} />
      </mesh>
    </group>
  );
};

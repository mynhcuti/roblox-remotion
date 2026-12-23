import React from 'react';
import {useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';

export interface IndoorLoungeCornerProps {
  alertLights?: boolean;
}

/**
 * Reusable Cozy Indoor Cafe / Lounge Room (`src/locations/IndoorLoungeCorner.tsx`).
 * Used for indoor beats ("Wearing sunglasses indoors? Instant arrest!").
 */
export const IndoorLoungeCorner: React.FC<IndoorLoungeCornerProps> = ({alertLights = false}) => {
  const frame = useCurrentFrame();
  const flash = alertLights && Math.floor(frame / 4) % 2 === 0;

  return (
    <group>
      <color attach="background" args={['#1c1824']} />
      <fog attach="fog" args={['#1c1824', 18, 40]} />

      <ambientLight intensity={0.85} color="#fff3e0" />
      <hemisphereLight args={['#ffe8c2', '#3a2b24', 0.65]} />
      <pointLight position={[0, 7.2, -2.5]} color="#ffdfa8" intensity={38} distance={22} castShadow />
      <directionalLight position={[4, 8, 5]} intensity={0.85} color="#fff5e6" castShadow />

      {alertLights && (
        <>
          <pointLight position={[-4.5, 6.2, 2.0]} color="#ff2a2a" intensity={flash ? 34 : 4} distance={18} />
          <pointLight position={[4.5, 6.2, 2.0]} color="#2a7bff" intensity={!flash ? 34 : 4} distance={18} />
        </>
      )}

      {/* Hardwood Floor + Warm Rug */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[22, 22]} />
        <NoiseMaterial kind="wood" color="#8c5a32" repeat={[8, 8]} bumpScale={0.09} roughness={0.74} />
      </mesh>
      <mesh position={[0, 0.03, -2.5]} receiveShadow>
        <boxGeometry args={[7.2, 0.04, 6.2]} />
        <NoiseMaterial kind="stucco" color="#b45309" repeat={[3, 3]} bumpScale={0.08} roughness={0.9} />
      </mesh>

      {/* Indoor Brick & Warm Stucco Walls + Ceiling */}
      <mesh position={[0, 5.0, -9.5]} receiveShadow>
        <boxGeometry args={[22, 10, 1.0]} />
        <NoiseMaterial kind="brick" color="#9c4230" repeat={[7, 3]} bumpScale={0.12} roughness={0.84} />
      </mesh>
      <mesh position={[-9.5, 5.0, 0]} receiveShadow>
        <boxGeometry args={[1.0, 10, 20]} />
        <NoiseMaterial kind="stucco" color="#f3ead8" repeat={[6, 3]} bumpScale={0.08} roughness={0.82} />
      </mesh>
      <mesh position={[9.5, 5.0, 0]} receiveShadow>
        <boxGeometry args={[1.0, 10, 20]} />
        <NoiseMaterial kind="stucco" color="#f3ead8" repeat={[6, 3]} bumpScale={0.08} roughness={0.82} />
      </mesh>
      <mesh position={[0, 9.8, 0]}>
        <boxGeometry args={[21, 0.6, 21]} />
        <NoiseMaterial kind="wood" color="#4a2e1b" repeat={[6, 6]} bumpScale={0.08} roughness={0.8} />
      </mesh>

      {/* Framed Indoor Window + Wooden Counter */}
      <group position={[-4.5, 4.8, -8.85]}>
        <mesh>
          <boxGeometry args={[3.4, 2.8, 0.16]} />
          <NoiseMaterial kind="wood" color="#f8fafc" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <boxGeometry args={[2.9, 2.3, 0.1]} />
          <meshStandardMaterial color="#74c0fc" emissive="#4dabf7" emissiveIntensity={0.45} roughness={0.2} />
        </mesh>
      </group>
      {/* Indoor Wooden Cafe Counter on right */}
      <mesh position={[5.6, 1.1, -6.5]} castShadow receiveShadow>
        <boxGeometry args={[3.6, 2.2, 1.6]} />
        <NoiseMaterial kind="wood" color="#5c3a21" repeat={[2, 1]} bumpScale={0.09} roughness={0.8} />
      </mesh>
      {/* Hanging Warm Pendant Lamps */}
      {[-3.0, 2.5].map((lx) => (
        <group key={lx} position={[lx, 8.2, -5.2]}>
          <mesh position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 1.6, 8]} />
            <NoiseMaterial kind="metal" color="#1e293b" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.25, 0.72, 0.55, 14]} />
            <NoiseMaterial kind="metal" color="#d97706" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.25, 0]}>
            <sphereGeometry args={[0.24, 10, 10]} />
            <meshStandardMaterial color="#fff9db" emissive="#ffd86b" emissiveIntensity={2.0} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

import React from 'react';
import {useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';

export interface SecretAuraFarmProps {
  reversed?: boolean;
  alertLights?: boolean;
}

const AuraTankVat: React.FC<{position: [number, number, number]; reversed?: boolean}> = ({
  position,
  reversed = false,
}) => {
  const frame = useCurrentFrame();
  const pulse = 1.4 + Math.sin(frame * 0.28) * 0.5;
  const col = reversed ? '#ff4d4d' : '#00f5d4';

  return (
    <group position={position}>
      {/* Steel base & top cap */}
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.45, 1.55, 0.9, 18]} />
        <NoiseMaterial kind="metal" color="#334155" metalness={0.75} roughness={0.32} />
      </mesh>
      <mesh position={[0, 4.9, 0]} castShadow>
        <cylinderGeometry args={[1.45, 1.45, 0.7, 18]} />
        <NoiseMaterial kind="metal" color="#334155" metalness={0.75} roughness={0.32} />
      </mesh>
      {/* Glowing aura liquid core */}
      <mesh position={[0, 2.7, 0]}>
        <cylinderGeometry args={[1.15, 1.15, 3.7, 18]} />
        <meshStandardMaterial
          color={col}
          emissive={col}
          emissiveIntensity={pulse}
          roughness={0.18}
        />
      </mesh>
      {/* Steel pipe connecting upward */}
      <mesh position={[0, 6.8, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 3.2, 12]} />
        <NoiseMaterial kind="metal" color="#475569" metalness={0.7} roughness={0.35} />
      </mesh>
    </group>
  );
};

/**
 * Reusable 3D Secret Underground Aura Farm Lab (`src/locations/SecretAuraFarm.tsx`).
 * Industrial brick & steel chamber filled with glowing cyan aura-harvesting vats,
 * overhead power pipes wired to the Town Hall Aura Meter, and a giant REVERSE lever.
 */
export const SecretAuraFarm: React.FC<SecretAuraFarmProps> = ({
  reversed = false,
  alertLights = false,
}) => {
  const frame = useCurrentFrame();
  const sirenSwap = Math.floor(frame / 4) % 2 === 0;
  const coreColor = reversed ? '#ff4d4d' : '#22d3ee';
  const leverRot = reversed ? -0.9 : 0.55;

  return (
    <group>
      <color attach="background" args={['#0b1120']} />
      <fog attach="fog" args={['#0f172a', 22, 46]} />

      <ambientLight intensity={0.76} color="#dbeafe" />
      <hemisphereLight args={['#7dd3fc', '#1e293b', 0.65]} />
      <pointLight position={[0, 7.6, -4.5]} color={coreColor} intensity={48} distance={26} castShadow />
      <pointLight position={[-5.5, 6.8, 2.0]} color="#bae6fd" intensity={24} distance={20} />
      <pointLight position={[5.5, 6.8, 2.0]} color="#bae6fd" intensity={24} distance={20} />
      <directionalLight position={[4, 9, 6]} intensity={1.0} color="#f0f9ff" castShadow />

      {alertLights && (
        <>
          <pointLight position={[-6, 7.0, 4]} color="#ff2a2a" intensity={sirenSwap ? 38 : 4} distance={24} />
          <pointLight position={[6, 7.0, 4]} color="#2a7bff" intensity={!sirenSwap ? 38 : 4} distance={24} />
        </>
      )}

      {/* Concrete Lab Floor + Glowing Conduit Strips */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[26, 28]} />
        <NoiseMaterial kind="concrete" color="#1e293b" repeat={[10, 10]} bumpScale={0.09} roughness={0.68} />
      </mesh>
      {[-1.5, 1.5].map((cx) => (
        <mesh key={cx} position={[cx, 0.04, 0]}>
          <boxGeometry args={[0.22, 0.05, 18]} />
          <meshStandardMaterial color={coreColor} emissive={coreColor} emissiveIntensity={1.6} />
        </mesh>
      ))}

      {/* Reinforced Brick & Steel Walls + Ceiling */}
      <mesh position={[0, 5.5, -11.5]} receiveShadow>
        <boxGeometry args={[26, 11.5, 1.2]} />
        <NoiseMaterial kind="brick" color="#263147" repeat={[8, 4]} bumpScale={0.14} roughness={0.84} />
      </mesh>
      <mesh position={[0, 5.5, 12.5]} receiveShadow>
        <boxGeometry args={[26, 11.5, 1.2]} />
        <NoiseMaterial kind="brick" color="#1e293b" repeat={[8, 4]} bumpScale={0.14} roughness={0.84} />
      </mesh>
      <mesh position={[-11.8, 5.5, 0.5]} receiveShadow>
        <boxGeometry args={[1.2, 11.5, 25]} />
        <NoiseMaterial kind="brick" color="#243045" repeat={[8, 4]} bumpScale={0.14} roughness={0.84} />
      </mesh>
      <mesh position={[11.8, 5.5, 0.5]} receiveShadow>
        <boxGeometry args={[1.2, 11.5, 25]} />
        <NoiseMaterial kind="brick" color="#243045" repeat={[8, 4]} bumpScale={0.14} roughness={0.84} />
      </mesh>
      <mesh position={[0, 11.0, 0.5]}>
        <boxGeometry args={[25, 0.8, 25]} />
        <NoiseMaterial kind="concrete" color="#111827" repeat={[6, 6]} bumpScale={0.1} roughness={0.9} />
      </mesh>

      {/* Overhead Steel Trusses */}
      {[-7.5, -2.5, 2.5, 7.5].map((az) => (
        <mesh key={az} position={[0, 10.2, az]}>
          <boxGeometry args={[22.4, 0.8, 0.9]} />
          <NoiseMaterial kind="metal" color="#334155" metalness={0.68} roughness={0.38} />
        </mesh>
      ))}

      {/* Central Aura Harvester Core + Flanking Storage Vats */}
      <group position={[0, 0, -7.8]}>
        <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.5, 2.8, 1.2, 20]} />
          <NoiseMaterial kind="metal" color="#334155" metalness={0.78} roughness={0.3} />
        </mesh>
        <mesh position={[0, 4.0, 0]}>
          <cylinderGeometry args={[1.65, 1.65, 5.8, 20]} />
          <meshStandardMaterial color={coreColor} emissive={coreColor} emissiveIntensity={1.5} roughness={0.15} />
        </mesh>
        <mesh position={[0, 7.2, 0]} castShadow>
          <cylinderGeometry args={[2.3, 2.3, 0.9, 20]} />
          <NoiseMaterial kind="metal" color="#334155" metalness={0.78} roughness={0.3} />
        </mesh>
      </group>

      <AuraTankVat position={[-6.4, 0, -6.2]} reversed={reversed} />
      <AuraTankVat position={[6.4, 0, -6.2]} reversed={reversed} />
      <AuraTankVat position={[-7.2, 0, -1.2]} reversed={reversed} />
      <AuraTankVat position={[7.2, 0, -1.2]} reversed={reversed} />

      {/* Giant REVERSE Console & Lever at (2.8, 0, -3.2) */}
      <group position={[2.8, 0, -3.2]}>
        <mesh position={[0, 1.15, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.8, 2.3, 1.3]} />
          <NoiseMaterial kind="metal" color="#3b4454" metalness={0.65} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.8, 0.68]}>
          <boxGeometry args={[1.1, 0.65, 0.1]} />
          <meshStandardMaterial
            color={reversed ? '#ef4444' : '#22d3ee'}
            emissive={reversed ? '#dc2626' : '#06b6d4'}
            emissiveIntensity={2.0}
          />
        </mesh>
        <group position={[0, 2.3, 0.1]} rotation={[leverRot, 0, 0]}>
          <mesh position={[0, 0.55, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.09, 1.1, 10]} />
            <NoiseMaterial kind="metal" color="#cbd5e1" metalness={0.82} roughness={0.22} />
          </mesh>
          <mesh position={[0, 1.1, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.18, 0.18, 0.65, 12]} />
            <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.8} />
          </mesh>
        </group>
      </group>
    </group>
  );
};

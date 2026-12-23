import React from 'react';
import {useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';

export interface MayorsVaultProps {
  /** Enable flashing red/blue police arrest lighting inside the vault */
  alertLights?: boolean;
}

const GoldBarPyramid: React.FC<{position: [number, number, number]; scale?: number}> = ({
  position,
  scale = 1,
}) => {
  const rows = [
    {y: 0.3, countX: 5, countZ: 3},
    {y: 0.9, countX: 4, countZ: 2},
    {y: 1.5, countX: 3, countZ: 2},
    {y: 2.1, countX: 2, countZ: 1},
    {y: 2.7, countX: 1, countZ: 1},
  ];
  return (
    <group position={position} scale={scale}>
      {rows.map((r, ri) =>
        Array.from({length: r.countX}).map((_, xi) =>
          Array.from({length: r.countZ}).map((__, zi) => {
            const x = (xi - (r.countX - 1) / 2) * 1.18;
            const z = (zi - (r.countZ - 1) / 2) * 0.72;
            return (
              <mesh key={`${ri}-${xi}-${zi}`} position={[x, r.y, z]} castShadow receiveShadow>
                <boxGeometry args={[1.05, 0.52, 0.58]} />
                <NoiseMaterial
                  kind="metal"
                  color="#ffd43b"
                  repeat={[1, 1]}
                  metalness={0.78}
                  roughness={0.22}
                  bumpScale={0.04}
                />
              </mesh>
            );
          }),
        ),
      )}
    </group>
  );
};

const CashStackPile: React.FC<{position: [number, number, number]; rotY?: number}> = ({
  position,
  rotY = 0,
}) => (
  <group position={position} rotation={[0, rotY, 0]}>
    {[0, 0.34, 0.68, 1.02, 1.36].map((y, i) => (
      <group key={i} position={[((i % 2) - 0.5) * 0.14, y + 0.16, ((i % 3) - 1) * 0.08]} rotation={[0, i * 0.12, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.25, 0.3, 0.65]} />
          <NoiseMaterial kind="stucco" color="#2f9e44" repeat={[1, 1]} bumpScale={0.06} roughness={0.8} />
        </mesh>
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.32, 0.32, 0.68]} />
          <meshStandardMaterial color="#f8f9fa" roughness={0.6} />
        </mesh>
      </group>
    ))}
  </group>
);

export const SpinningGoldCoin: React.FC<{
  position: [number, number, number];
  scale?: number;
  phase?: number;
}> = ({position, scale = 1, phase = 0}) => {
  const frame = useCurrentFrame();
  const rotY = frame * 0.11 + phase;
  const bob = Math.sin(frame * 0.14 + phase) * 0.12;
  return (
    <group position={[position[0], position[1] + bob, position[2]]} rotation={[0, rotY, 0]} scale={scale}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.42, 0.42, 0.12, 18]} />
        <meshStandardMaterial
          color="#ffd43b"
          emissive="#f59f00"
          emissiveIntensity={0.45}
          metalness={0.82}
          roughness={0.2}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.14, 14]} />
        <meshStandardMaterial color="#fff3bf" metalness={0.6} roughness={0.28} />
      </mesh>
    </group>
  );
};

/**
 * Reusable 3D Underground Secret Vault Location (`src/locations/MayorsVault.tsx`).
 * Rich stone-brick walls, checkerboard marble/concrete floor, giant circular steel vault door,
 * towering pyramids of gold bullion bars, green cash stacks, and dramatic spotlighting.
 */
export const MayorsVault: React.FC<MayorsVaultProps> = ({alertLights = false}) => {
  const frame = useCurrentFrame();
  const sirenSwap = Math.floor(frame / 4) % 2 === 0;

  return (
    <group>
      <color attach="background" args={['#12151f']} />
      <fog attach="fog" args={['#141824', 22, 48]} />

      {/* Warm dramatic golden vault lighting */}
      <ambientLight intensity={0.78} color="#eef0f8" />
      <hemisphereLight args={['#fff0bd', '#2d3347', 0.72]} />
      <pointLight position={[0, 8.2, -4.5]} color="#ffe285" intensity={55} distance={28} castShadow />
      <pointLight position={[-5.5, 7.6, 2.5]} color="#fff5d6" intensity={34} distance={24} />
      <pointLight position={[5.5, 7.6, 2.5]} color="#fff5d6" intensity={34} distance={24} />
      <pointLight position={[0, 6.0, 2.0]} color="#fff8e3" intensity={26} distance={20} />
      <directionalLight position={[4, 9, 6]} intensity={1.1} color="#fff7e0" castShadow />

      {alertLights && (
        <>
          <pointLight
            position={[-6, 7.2, 4]}
            color="#ff2a2a"
            intensity={sirenSwap ? 36 : 4}
            distance={22}
          />
          <pointLight
            position={[6, 7.2, 4]}
            color="#2a7bff"
            intensity={!sirenSwap ? 36 : 4}
            distance={22}
          />
        </>
      )}

      {/* Vault Floor (polished dark stone tiles + gold carpet runner) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[26, 28]} />
        <NoiseMaterial kind="concrete" color="#2e3444" repeat={[10, 10]} bumpScale={0.08} roughness={0.62} />
      </mesh>
      <mesh position={[0, 0.03, 0.5]} receiveShadow>
        <boxGeometry args={[3.6, 0.05, 16]} />
        <NoiseMaterial kind="stucco" color="#8b1e24" repeat={[2, 8]} bumpScale={0.08} roughness={0.88} />
      </mesh>
      {/* Gold trim along red runner */}
      {[-1.85, 1.85].map((gx) => (
        <mesh key={gx} position={[gx, 0.04, 0.5]}>
          <boxGeometry args={[0.16, 0.05, 16]} />
          <NoiseMaterial kind="metal" color="#e0b13b" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}

      {/* Reinforced Stone-Brick Vault Walls & Ceiling */}
      {/* Back wall (North, z = -11.5) */}
      <mesh position={[0, 5.5, -11.5]} receiveShadow>
        <boxGeometry args={[26, 11.5, 1.2]} />
        <NoiseMaterial kind="brick" color="#353d50" repeat={[8, 4]} bumpScale={0.14} roughness={0.84} />
      </mesh>
      {/* Front wall (South, z = +12.5) */}
      <mesh position={[0, 5.5, 12.5]} receiveShadow>
        <boxGeometry args={[26, 11.5, 1.2]} />
        <NoiseMaterial kind="brick" color="#2c3345" repeat={[8, 4]} bumpScale={0.14} roughness={0.84} />
      </mesh>
      {/* Left & Right side walls (x = +-11.8) */}
      <mesh position={[-11.8, 5.5, 0.5]} receiveShadow>
        <boxGeometry args={[1.2, 11.5, 25]} />
        <NoiseMaterial kind="brick" color="#31394b" repeat={[8, 4]} bumpScale={0.14} roughness={0.84} />
      </mesh>
      <mesh position={[11.8, 5.5, 0.5]} receiveShadow>
        <boxGeometry args={[1.2, 11.5, 25]} />
        <NoiseMaterial kind="brick" color="#31394b" repeat={[8, 4]} bumpScale={0.14} roughness={0.84} />
      </mesh>
      {/* Vault Ceiling + Steel Arches */}
      <mesh position={[0, 11.0, 0.5]}>
        <boxGeometry args={[25, 0.8, 25]} />
        <NoiseMaterial kind="concrete" color="#1e2433" repeat={[6, 6]} bumpScale={0.1} roughness={0.9} />
      </mesh>
      {[-7.5, -2.5, 2.5, 7.5].map((az) => (
        <group key={az} position={[0, 0, az]}>
          <mesh position={[-10.8, 5.2, 0]} castShadow>
            <boxGeometry args={[1.1, 10.6, 1.1]} />
            <NoiseMaterial kind="metal" color="#475166" repeat={[1, 4]} metalness={0.62} roughness={0.4} />
          </mesh>
          <mesh position={[10.8, 5.2, 0]} castShadow>
            <boxGeometry args={[1.1, 10.6, 1.1]} />
            <NoiseMaterial kind="metal" color="#475166" repeat={[1, 4]} metalness={0.62} roughness={0.4} />
          </mesh>
          <mesh position={[0, 10.2, 0]}>
            <boxGeometry args={[22.4, 0.9, 1.0]} />
            <NoiseMaterial kind="metal" color="#475166" repeat={[6, 1]} metalness={0.62} roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Giant Open Circular Steel Vault Door on Back-Left Wall */}
      <group position={[-7.6, 3.6, -10.4]} rotation={[0, 0.52, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[3.1, 3.1, 0.55, 24]} />
          <NoiseMaterial kind="metal" color="#6c778c" repeat={[2, 2]} metalness={0.76} roughness={0.32} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.34]}>
          <cylinderGeometry args={[1.2, 1.2, 0.16, 16]} />
          <NoiseMaterial kind="metal" color="#d9a441" metalness={0.8} roughness={0.25} />
        </mesh>
        {[0, 1, 2, 3].map((spoke) => (
          <mesh key={spoke} position={[0, 0, 0.45]} rotation={[0, 0, (spoke * Math.PI) / 4]}>
            <boxGeometry args={[2.6, 0.22, 0.14]} />
            <NoiseMaterial kind="metal" color="#ffd43b" metalness={0.82} roughness={0.22} />
          </mesh>
        ))}
      </group>

      {/* MASSIVE GOLD BULLION MOUNTAINS & CASH STACKS */}
      {/* Center grand gold pyramid behind the Mayor */}
      <GoldBarPyramid position={[0, 0, -8.2]} scale={1.38} />
      {/* Left & Right gold bullion wings */}
      <GoldBarPyramid position={[-6.4, 0, -4.6]} scale={1.1} />
      <GoldBarPyramid position={[6.4, 0, -4.6]} scale={1.1} />
      <GoldBarPyramid position={[-7.2, 0, 0.8]} scale={0.95} />
      <GoldBarPyramid position={[7.2, 0, 0.8]} scale={0.95} />

      {/* Green cash bundles flanking the gold pyramids */}
      <CashStackPile position={[-4.2, 0, -6.4]} rotY={0.3} />
      <CashStackPile position={[4.2, 0, -6.4]} rotY={-0.25} />
      <CashStackPile position={[-5.2, 0, -1.8]} rotY={0.6} />
      <CashStackPile position={[5.2, 0, -1.8]} rotY={-0.55} />
      <CashStackPile position={[-3.2, 0, -8.5]} rotY={0.15} />
      <CashStackPile position={[3.2, 0, -8.5]} rotY={-0.18} />

      {/* Gleaming Spinning Gold Coins perched over the hoard */}
      <SpinningGoldCoin position={[-3.4, 2.3, -5.2]} scale={0.9} phase={0.0} />
      <SpinningGoldCoin position={[3.4, 2.5, -5.2]} scale={0.9} phase={1.7} />
      <SpinningGoldCoin position={[0.0, 4.9, -8.0]} scale={1.25} phase={3.1} />

      {/* Overhead Hanging Industrial Lamps */}
      {[-4.5, 0, 4.5].map((lx) => (
        <group key={lx} position={[lx, 9.6, -4.5]}>
          <mesh position={[0, 0.6, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 1.2, 8]} />
            <NoiseMaterial kind="metal" color="#222733" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.35, 0.85, 0.55, 12]} />
            <NoiseMaterial kind="metal" color="#343b4d" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, -0.25, 0]}>
            <sphereGeometry args={[0.32, 12, 12]} />
            <meshStandardMaterial color="#fff8d6" emissive="#ffd86b" emissiveIntensity={2.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

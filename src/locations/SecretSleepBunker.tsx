import React from 'react';
import {useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';

export interface SecretSleepBunkerProps {
  /** Enable flashing red/blue police arrest lighting inside the bunker */
  alertLights?: boolean;
}

const PlushNightstand: React.FC<{position: [number, number, number]; alarmSpin?: boolean}> = ({
  position,
  alarmSpin = false,
}) => {
  const frame = useCurrentFrame();
  const ringTilt = alarmSpin ? Math.sin(frame * 1.4) * 0.16 : 0;

  return (
    <group position={position}>
      {/* Wooden nightstand body */}
      <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 1.5, 1.3]} />
        <NoiseMaterial kind="wood" color="#6b4226" repeat={[2, 2]} bumpScale={0.09} roughness={0.78} />
      </mesh>
      <mesh position={[0, 1.54, 0]} castShadow>
        <boxGeometry args={[1.66, 0.12, 1.44]} />
        <NoiseMaterial kind="wood" color="#855331" repeat={[2, 2]} bumpScale={0.07} roughness={0.72} />
      </mesh>
      {/* Warm bedside lamp */}
      <mesh position={[-0.35, 1.85, -0.15]} castShadow>
        <cylinderGeometry args={[0.14, 0.22, 0.5, 12]} />
        <NoiseMaterial kind="metal" color="#d9a441" metalness={0.75} roughness={0.28} />
      </mesh>
      <mesh position={[-0.35, 2.38, -0.15]} castShadow>
        <cylinderGeometry args={[0.32, 0.52, 0.62, 16]} />
        <NoiseMaterial kind="stucco" color="#fff3bf" repeat={[1, 1]} bumpScale={0.04} roughness={0.6} />
      </mesh>
      <pointLight position={[-0.35, 2.2, 0.1]} color="#ffd984" intensity={18} distance={12} />

      {/* Retro twin-bell alarm clock (3D physical prop) */}
      <group position={[0.38, 1.92, 0.18]} rotation={[0, -0.25, ringTilt]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.32, 0.32, 0.2, 16]} />
          <NoiseMaterial kind="metal" color="#e03131" metalness={0.55} roughness={0.35} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.11]}>
          <cylinderGeometry args={[0.25, 0.25, 0.04, 16]} />
          <meshStandardMaterial color="#fff9db" roughness={0.4} />
        </mesh>
        <mesh position={[-0.22, 0.3, 0]} rotation={[0, 0, 0.5]}>
          <sphereGeometry args={[0.12, 10, 10]} />
          <NoiseMaterial kind="metal" color="#ffd43b" metalness={0.8} roughness={0.22} />
        </mesh>
        <mesh position={[0.22, 0.3, 0]} rotation={[0, 0, -0.5]}>
          <sphereGeometry args={[0.12, 10, 10]} />
          <NoiseMaterial kind="metal" color="#ffd43b" metalness={0.8} roughness={0.22} />
        </mesh>
      </group>
    </group>
  );
};

const RoyalLuxuryBed: React.FC<{position: [number, number, number]}> = ({position}) => (
  <group position={position}>
    {/* Heavy mahogany bed frame */}
    <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
      <boxGeometry args={[5.4, 0.7, 6.4]} />
      <NoiseMaterial kind="wood" color="#52301a" repeat={[3, 3]} bumpScale={0.1} roughness={0.8} />
    </mesh>
    {/* Tall padded headboard */}
    <mesh position={[0, 2.35, -3.05]} castShadow receiveShadow>
      <boxGeometry args={[5.5, 3.6, 0.48]} />
      <NoiseMaterial kind="stucco" color="#3b1d5e" repeat={[3, 2]} bumpScale={0.12} roughness={0.88} />
    </mesh>
    {/* Gold trim along headboard */}
    <mesh position={[0, 4.18, -3.02]} castShadow>
      <boxGeometry args={[5.7, 0.24, 0.56]} />
      <NoiseMaterial kind="metal" color="#e0b13b" metalness={0.8} roughness={0.24} />
    </mesh>
    {/* Four golden corner posts */}
    {[
      [-2.55, 2.2, -3.0],
      [2.55, 2.2, -3.0],
      [-2.55, 1.3, 3.0],
      [2.55, 1.3, 3.0],
    ].map((p, i) => (
      <mesh key={i} position={p as [number, number, number]} castShadow>
        <cylinderGeometry args={[0.18, 0.22, i < 2 ? 4.2 : 2.4, 12]} />
        <NoiseMaterial kind="metal" color="#d9a441" metalness={0.76} roughness={0.28} />
      </mesh>
    ))}
    {/* Thick white mattress */}
    <mesh position={[0, 1.02, 0.05]} castShadow receiveShadow>
      <boxGeometry args={[4.9, 0.55, 5.9]} />
      <NoiseMaterial kind="stucco" color="#f8f9fa" repeat={[3, 3]} bumpScale={0.06} roughness={0.82} />
    </mesh>
    {/* Plush royal purple duvet */}
    <mesh position={[0, 1.15, 1.35]} castShadow receiveShadow>
      <boxGeometry args={[5.05, 0.42, 3.35]} />
      <NoiseMaterial kind="stucco" color="#5f3dc4" repeat={[3, 3]} bumpScale={0.1} roughness={0.88} />
    </mesh>
    {/* Folded gold blanket accent */}
    <mesh position={[0, 1.38, -0.05]}>
      <boxGeometry args={[5.08, 0.16, 0.68]} />
      <NoiseMaterial kind="stucco" color="#ffd43b" repeat={[3, 1]} bumpScale={0.07} roughness={0.8} />
    </mesh>
    {/* Two oversized fluffy pillows */}
    {[-1.2, 1.2].map((px, i) => (
      <mesh key={i} position={[px, 1.46, -2.15]} rotation={[0.18, 0, 0]} castShadow>
        <boxGeometry args={[1.95, 0.42, 1.2]} />
        <NoiseMaterial kind="stucco" color="#ffffff" repeat={[1, 1]} bumpScale={0.05} roughness={0.85} />
      </mesh>
    ))}
  </group>
);

/**
 * Reusable 3D Underground Soundproof Luxury Nap Bunker (`src/locations/SecretSleepBunker.tsx`).
 * Padded acoustic-panel walls, cozy royal carpet, four-poster bed, nightstands with warm lamps
 * & alarm clocks, heavy circular vault hatch, and optional red/blue police alert lighting.
 */
export const SecretSleepBunker: React.FC<SecretSleepBunkerProps> = ({alertLights = false}) => {
  const frame = useCurrentFrame();
  const sirenSwap = Math.floor(frame / 4) % 2 === 0;

  return (
    <group>
      <color attach="background" args={['#111226']} />
      <fog attach="fog" args={['#171832', 20, 46]} />

      {/* Cozy warm bunker lighting */}
      <ambientLight intensity={0.78} color="#f1ebff" />
      <hemisphereLight args={['#ffe8b8', '#222038', 0.68]} />
      <pointLight position={[0, 8.0, -4.0]} color="#ffe5a3" intensity={46} distance={26} castShadow />
      <pointLight position={[0, 6.2, 3.5]} color="#e6dcff" intensity={24} distance={22} />
      <directionalLight position={[4, 9, 6]} intensity={0.95} color="#fff3d6" castShadow />

      {alertLights && (
        <>
          <pointLight
            position={[-6, 7.2, 3]}
            color="#ff2a2a"
            intensity={sirenSwap ? 40 : 4}
            distance={24}
          />
          <pointLight
            position={[6, 7.2, 3]}
            color="#2a7bff"
            intensity={!sirenSwap ? 40 : 4}
            distance={24}
          />
        </>
      )}

      {/* Floor & Royal Purple Carpet */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[26, 28]} />
        <NoiseMaterial kind="wood" color="#3b2b23" repeat={[10, 10]} bumpScale={0.09} roughness={0.76} />
      </mesh>
      <mesh position={[0, 0.03, -0.5]} receiveShadow>
        <boxGeometry args={[9.4, 0.05, 14.5]} />
        <NoiseMaterial kind="stucco" color="#3e2063" repeat={[4, 6]} bumpScale={0.1} roughness={0.92} />
      </mesh>
      <mesh position={[0, 0.025, -0.5]}>
        <boxGeometry args={[9.8, 0.04, 14.9]} />
        <NoiseMaterial kind="metal" color="#e0b13b" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Soundproof Padded Acoustic Walls */}
      <mesh position={[0, 5.5, -11.5]} receiveShadow>
        <boxGeometry args={[26, 11.5, 1.2]} />
        <NoiseMaterial kind="stucco" color="#232844" repeat={[8, 4]} bumpScale={0.16} roughness={0.9} />
      </mesh>
      <mesh position={[0, 5.5, 12.5]} receiveShadow>
        <boxGeometry args={[26, 11.5, 1.2]} />
        <NoiseMaterial kind="stucco" color="#1e223a" repeat={[8, 4]} bumpScale={0.16} roughness={0.9} />
      </mesh>
      <mesh position={[-11.8, 5.5, 0.5]} receiveShadow>
        <boxGeometry args={[1.2, 11.5, 25]} />
        <NoiseMaterial kind="stucco" color="#20243d" repeat={[8, 4]} bumpScale={0.16} roughness={0.9} />
      </mesh>
      <mesh position={[11.8, 5.5, 0.5]} receiveShadow>
        <boxGeometry args={[1.2, 11.5, 25]} />
        <NoiseMaterial kind="stucco" color="#20243d" repeat={[8, 4]} bumpScale={0.16} roughness={0.9} />
      </mesh>

      {/* Acoustic Foam Pyramid Ridges on Back Wall */}
      {[-8.5, -6.2, 6.2, 8.5].map((ax) =>
        [2.2, 4.4, 6.6].map((ay) => (
          <mesh key={`${ax}-${ay}`} position={[ax, ay, -10.75]} castShadow>
            <boxGeometry args={[1.8, 1.8, 0.35]} />
            <NoiseMaterial kind="stucco" color="#343b63" repeat={[2, 2]} bumpScale={0.15} roughness={0.92} />
          </mesh>
        )),
      )}

      {/* Wood Ceiling & Soundproof Beams */}
      <mesh position={[0, 11.0, 0.5]}>
        <boxGeometry args={[25, 0.8, 25]} />
        <NoiseMaterial kind="concrete" color="#181b2e" repeat={[6, 6]} bumpScale={0.1} roughness={0.9} />
      </mesh>
      {[-7.5, -2.5, 2.5, 7.5].map((az) => (
        <mesh key={az} position={[0, 10.2, az]}>
          <boxGeometry args={[22.4, 0.85, 0.9]} />
          <NoiseMaterial kind="wood" color="#472d1b" repeat={[6, 1]} bumpScale={0.1} roughness={0.8} />
        </mesh>
      ))}

      {/* Giant Open Soundproof Steel Hatch on Left Back Corner */}
      <group position={[-8.2, 3.4, -10.2]} rotation={[0, 0.55, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[2.8, 2.8, 0.55, 24]} />
          <NoiseMaterial kind="metal" color="#5c667a" repeat={[2, 2]} metalness={0.75} roughness={0.34} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.34]}>
          <cylinderGeometry args={[1.4, 1.4, 0.16, 16]} />
          <NoiseMaterial kind="stucco" color="#3b1d5e" roughness={0.85} />
        </mesh>
      </group>

      {/* Centerpiece Royal Bed + Nightstands */}
      <RoyalLuxuryBed position={[0, 0, -6.2]} />
      <PlushNightstand position={[-4.2, 0, -8.2]} alarmSpin={alertLights} />
      <PlushNightstand position={[4.2, 0, -8.2]} alarmSpin={alertLights} />

      {/* Giant Golden Sound-Muffling Chandelier / Dome over the Bed */}
      <group position={[0, 9.2, -6.2]}>
        <mesh position={[0, 0.9, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 1.8, 8]} />
          <NoiseMaterial kind="metal" color="#d9a441" metalness={0.78} roughness={0.28} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.9, 2.4, 0.9, 16]} />
          <NoiseMaterial kind="metal" color="#e0b13b" metalness={0.75} roughness={0.28} />
        </mesh>
        <mesh position={[0, -0.4, 0]}>
          <sphereGeometry args={[0.55, 14, 14]} />
          <meshStandardMaterial color="#fff9db" emissive="#ffd97d" emissiveIntensity={2.2} />
        </mesh>
      </group>
    </group>
  );
};

import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';

export type StepChargeState = 'full' | 'low_yellow' | 'critical_red' | 'frozen_dead' | 'dawn_reset';

const CHARGE_STYLE: Record<StepChargeState, {color: string; emissive: string; intensity: number}> = {
  full: {color: '#38bdf8', emissive: '#0ea5e9', intensity: 1.8},
  low_yellow: {color: '#facc15', emissive: '#eab308', intensity: 1.9},
  critical_red: {color: '#ef4444', emissive: '#dc2626', intensity: 2.5},
  frozen_dead: {color: '#334155', emissive: '#0f172a', intensity: 0.04},
  dawn_reset: {color: '#22d3ee', emissive: '#38bdf8', intensity: 2.4},
};

/** Physical glowing light-strip cuffs around both ankles/soles — diegetic 100-step rule indicator! */
export const StepStripShoes: React.FC<{
  position: [number, number, number];
  state: StepChargeState;
  bars?: number; // 1..4 visible lit segments
  rotationY?: number;
}> = ({position, state, bars = 4, rotationY = 0}) => {
  const frame = useCurrentFrame();
  const base = CHARGE_STYLE[state];
  const blinkOn = state === 'critical_red' ? frame % 8 < 5 : true;
  const effInt = blinkOn ? base.intensity : 0.12;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[-0.5, 0.5].map((sx, legIdx) => (
        <group key={legIdx} position={[sx, 0.14, 0]}>
          {/* Dark rubber collar around sneaker sole */}
          <mesh castShadow>
            <boxGeometry args={[1.08, 0.24, 1.12]} />
            <meshStandardMaterial color="#1e293b" roughness={0.55} />
          </mesh>
          {/* Front & back diegetic glowing light strip bars */}
          {[-0.57, 0.57].map((bz, sideIdx) =>
            [0, 1, 2, 3].map((i) => {
              const lit = i < bars && state !== 'frozen_dead';
              const bx = -0.33 + i * 0.22;
              return (
                <mesh key={`${sideIdx}-${i}`} position={[bx, 0.02, bz]}>
                  <boxGeometry args={[0.16, 0.12, 0.04]} />
                  <meshStandardMaterial
                    color={lit ? base.color : '#0f172a'}
                    emissive={lit ? base.emissive : '#000000'}
                    emissiveIntensity={lit ? effInt : 0}
                  />
                </mesh>
              );
            }),
          )}
          {/* Outer side strip for profile & 3/4 readability */}
          <mesh position={[sx < 0 ? -0.55 : 0.55, 0.02, 0]}>
            <boxGeometry args={[0.04, 0.12, 0.88]} />
            <meshStandardMaterial
              color={state === 'frozen_dead' ? '#1e293b' : base.color}
              emissive={state === 'frozen_dead' ? '#000000' : base.emissive}
              emissiveIntensity={state === 'frozen_dead' ? 0 : effInt * 0.9}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/** Crisp Tokyo-style zebra crosswalk + yellow tactile curb strips placed on City of Japan boulevard. */
export const CrosswalkStripesProp: React.FC<{position?: [number, number, number]}> = ({
  position = [0, 0.09, 0],
}) => (
  <group position={position}>
    {[-6.4, -4.8, -3.2, -1.6, 0, 1.6, 3.2, 4.8, 6.4].map((z, i) => (
      <mesh key={i} position={[0, 0, z]} receiveShadow>
        <boxGeometry args={[5.4, 0.05, 0.85]} />
        <NoiseMaterial kind="concrete" color="#f1f5f9" repeat={[3, 1]} roughness={0.78} />
      </mesh>
    ))}
    {/* Yellow tactile sidewalk warning strips at north & south curb edges */}
    {[-8.2, 8.2].map((z, i) => (
      <mesh key={`curb-${i}`} position={[0, 0.03, z]} receiveShadow>
        <boxGeometry args={[6.2, 0.06, 0.65]} />
        <NoiseMaterial kind="studs" color="#eab308" repeat={[6, 1]} roughness={0.65} />
      </mesh>
    ))}
  </group>
);

/** Dropped coffee cup + splash puddle for the frozen commuter hook! */
export const SpilledCoffeeProp: React.FC<{position: [number, number, number]; fallProgress: number}> = ({
  position,
  fallProgress,
}) => {
  const p = Math.max(0, Math.min(1, fallProgress));
  const y = (1 - p * p) * 1.9 + 0.16;
  const tilt = p * 1.48;
  return (
    <group position={position}>
      <group position={[p * 0.55, y, p * 0.45]} rotation={[tilt, 0.4, p * 0.8]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.19, 0.15, 0.52, 12]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.195, 0.175, 0.2, 12]} />
          <meshStandardMaterial color="#b45309" roughness={0.7} />
        </mesh>
      </group>
      {p >= 0.92 && (
        <mesh position={[0.62, 0.02, 0.52]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.55 * Math.min(1, (p - 0.9) * 10), 14]} />
          <meshStandardMaterial color="#451a03" roughness={0.25} />
        </mesh>
      )}
    </group>
  );
};

/** Bouncing & rolling orange basketball that lures Huss into the sunset intersection! */
export const RollingBasketballProp: React.FC<{
  position: [number, number, number];
  spin?: number;
}> = ({position, spin = 0}) => (
  <group position={position} rotation={[0, 0, -spin]}>
    <mesh castShadow>
      <sphereGeometry args={[0.48, 18, 14]} />
      <NoiseMaterial kind="stucco" color="#ea580c" repeat={[2, 2]} roughness={0.62} />
    </mesh>
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.482, 0.022, 6, 20]} />
      <meshStandardMaterial color="#1c1917" roughness={0.8} />
    </mesh>
    <mesh>
      <torusGeometry args={[0.482, 0.022, 6, 20]} />
      <meshStandardMaterial color="#1c1917" roughness={0.8} />
    </mesh>
  </group>
);

/** Rolling executive office swivel chair for MrBeast saving footsteps! */
export const SwivelChairProp: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  wheelSpin?: number;
}> = ({position, rotationY = 0, wheelSpin = 0}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 0.24, 0]}>
      <cylinderGeometry args={[0.16, 0.16, 0.44, 8]} />
      <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
    </mesh>
    {[0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2;
      const wx = Math.cos(a) * 0.68;
      const wz = Math.sin(a) * 0.68;
      return (
        <group key={i}>
          <mesh position={[wx * 0.5, 0.14, wz * 0.5]} rotation={[0, -a, 0]}>
            <boxGeometry args={[0.78, 0.08, 0.13]} />
            <meshStandardMaterial color="#475569" metalness={0.75} />
          </mesh>
          <mesh position={[wx, 0.08, wz]} rotation={[wheelSpin, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.08, 0.08, 0.09, 10]} />
            <meshStandardMaterial color="#0f172a" roughness={0.7} />
          </mesh>
        </group>
      );
    })}
    <mesh position={[0, 0.68, 0]} castShadow>
      <boxGeometry args={[1.55, 0.24, 1.45]} />
      <NoiseMaterial kind="asphalt" color="#0f172a" repeat={[1, 1]} roughness={0.65} />
    </mesh>
    <mesh position={[0, 1.55, -0.64]} castShadow>
      <boxGeometry args={[1.45, 1.62, 0.22]} />
      <NoiseMaterial kind="asphalt" color="#1e293b" repeat={[1, 1]} roughness={0.65} />
    </mesh>
    {/* Armrests */}
    {[-0.82, 0.82].map((ax, idx) => (
      <mesh key={idx} position={[ax, 1.08, -0.05]} castShadow>
        <boxGeometry args={[0.14, 0.12, 0.95]} />
        <meshStandardMaterial color="#38bdf8" roughness={0.4} metalness={0.3} />
      </mesh>
    ))}
  </group>
);

/** Skateboard prop with spinning wheels rolling Sakura down the boulevard. */
export const SkateboardProp: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  wheelSpin?: number;
}> = ({position, rotationY = 0, wheelSpin = 0}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 0.22, 0]} castShadow>
      <boxGeometry args={[1.15, 0.12, 2.6]} />
      <NoiseMaterial kind="wood" color="#ec4899" repeat={[1, 2]} roughness={0.45} />
    </mesh>
    {[-0.42, 0.42].map((wx) =>
      [-0.84, 0.84].map((wz) => (
        <mesh key={`${wx}-${wz}`} position={[wx, 0.11, wz]} rotation={[wheelSpin, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.12, 0.12, 0.14, 12]} />
          <meshStandardMaterial color="#fef08a" roughness={0.4} />
        </mesh>
      )),
    )}
  </group>
);

/** Speeding red Japanese delivery truck roaring down the avenue with spinning wheels & blazing headlights! */
export const DeliveryTruckProp: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  wheelSpin?: number;
  pitchTilt?: number;
}> = ({position, rotationY = Math.PI / 2, wheelSpin = 0, pitchTilt = 0}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <group rotation={[pitchTilt, 0, 0]}>
      {/* Red Cab */}
      <mesh position={[0, 2.3, 2.8]} castShadow receiveShadow>
        <boxGeometry args={[4.5, 3.6, 3.2]} />
        <NoiseMaterial kind="metal" color="#dc2626" repeat={[2, 2]} roughness={0.32} metalness={0.45} />
      </mesh>
      {/* Chrome front bumper & grille */}
      <mesh position={[0, 0.82, 4.48]} castShadow>
        <boxGeometry args={[4.62, 0.52, 0.28]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.2} />
      </mesh>
      <mesh position={[0, 1.55, 4.43]}>
        <boxGeometry args={[2.3, 0.72, 0.12]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* Windshield */}
      <mesh position={[0, 2.95, 4.44]}>
        <boxGeometry args={[3.9, 1.42, 0.12]} />
        <meshStandardMaterial color="#0f172a" roughness={0.1} metalness={0.9} />
      </mesh>
      {/* Cargo box with racing stripe */}
      <mesh position={[0, 3.15, -1.85]} castShadow receiveShadow>
        <boxGeometry args={[4.75, 5.1, 6.5]} />
        <NoiseMaterial kind="concrete" color="#f8fafc" repeat={[2, 2]} roughness={0.4} />
      </mesh>
      <mesh position={[0, 2.4, -1.85]}>
        <boxGeometry args={[4.8, 0.55, 6.54]} />
        <meshStandardMaterial color="#ef4444" roughness={0.4} />
      </mesh>
      {/* Blazing headlights + real light beams */}
      {[-1.58, 1.58].map((hx, idx) => (
        <mesh key={idx} position={[hx, 1.4, 4.46]}>
          <boxGeometry args={[0.88, 0.52, 0.14]} />
          <meshStandardMaterial color="#fef9c3" emissive="#fde047" emissiveIntensity={3.2} />
        </mesh>
      ))}
    </group>
    {/* Spinning Wheels */}
    {[-2.25, 2.25].map((wx) =>
      [-3.2, 2.6].map((wz) => (
        <group key={`${wx}-${wz}`} position={[wx, 0.9, wz]} rotation={[wheelSpin, 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.9, 0.9, 0.62, 16]} />
            <meshStandardMaterial color="#18181b" roughness={0.85} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.45, 0.45, 0.65, 10]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      )),
    )}
  </group>
);

/** Emotional Twist Prop: Mom's brass reserve transfer chip strapped under Huss's pink heel! */
export const ReserveHeelTagProp: React.FC<{position?: [number, number, number]; scale?: number}> = ({
  position = [0, 0, 0],
  scale = 1,
}) => {
  const noteTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, 492, 236);
    ctx.fillStyle = '#1c1917';
    ctx.font = 'bold 42px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TRANSFER: FROM MOM', 256, 98);
    ctx.fillStyle = '#b45309';
    ctx.font = '900 42px "Arial Black", sans-serif';
    ctx.fillText('+30 STEPS / DAY', 256, 174);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  return (
    <group position={position} scale={scale}>
      {/* Sneaker heel backing */}
      <mesh position={[0, 0.55, -0.55]} castShadow>
        <boxGeometry args={[1.65, 1.1, 1.85]} />
        <NoiseMaterial kind="concrete" color="#f8fafc" repeat={[1, 1]} roughness={0.55} />
      </mesh>
      {/* Pink cuff rim */}
      <mesh position={[0, 1.18, -0.45]}>
        <boxGeometry args={[1.7, 0.36, 1.65]} />
        <meshStandardMaterial color="#ff4b8b" roughness={0.6} />
      </mesh>
      {/* Glowing brass reserve clip strapped to heel */}
      <mesh position={[0, 0.55, 0.44]} castShadow>
        <boxGeometry args={[1.18, 0.64, 0.24]} />
        <meshStandardMaterial
          color="#d97706"
          metalness={0.88}
          roughness={0.2}
          emissive="#fbbf24"
          emissiveIntensity={0.9}
        />
      </mesh>
      {/* Crisp stamped tag */}
      <mesh position={[0, 0.55, 0.58]}>
        <planeGeometry args={[1.1, 0.55]} />
        <meshStandardMaterial map={noteTex} roughness={0.45} />
      </mesh>
    </group>
  );
};

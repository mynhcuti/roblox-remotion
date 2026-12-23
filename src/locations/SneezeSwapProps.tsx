import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';

type V3 = [number, number, number];

/**
 * High-energy dual counter-spiraling Soul-Swap Lightning & Ring Burst VFX!
 * Arcs chest-to-chest between posA and posB during a sneeze swap (zero floating UI/cards).
 */
export const SoulSwapBeamVfx: React.FC<{
  posA: V3;
  posB: V3;
  progress: number; // 0..1 across ~22 frames
  colorA?: string;
  colorB?: string;
}> = ({posA, posB, progress, colorA = '#22d3ee', colorB = '#f43f5e'}) => {
  if (progress <= 0 || progress >= 1) return null;
  const fade = Math.sin(progress * Math.PI);
  const a = new THREE.Vector3(posA[0], posA[1] + 2.65, posA[2]);
  const b = new THREE.Vector3(posB[0], posB[1] + 2.65, posB[2]);
  const dir = new THREE.Vector3().subVectors(b, a);
  const dist = Math.max(0.5, dir.length());

  const orbs = Array.from({length: 10}, (_, i) => {
    const t = i / 9;
    // Traveling soul packets crossing in opposite directions!
    const tAtoB = Math.min(1, Math.max(0, progress * 1.35 - t * 0.35));
    const tBtoA = 1 - tAtoB;
    const spiralA = Math.sin(tAtoB * Math.PI * 3 + progress * 10) * 0.65 * Math.sin(tAtoB * Math.PI);
    const liftA = Math.sin(tAtoB * Math.PI) * 1.15;
    const p1: V3 = [
      THREE.MathUtils.lerp(a.x, b.x, tAtoB),
      THREE.MathUtils.lerp(a.y, b.y, tAtoB) + liftA,
      THREE.MathUtils.lerp(a.z, b.z, tAtoB) + spiralA,
    ];
    const p2: V3 = [
      THREE.MathUtils.lerp(a.x, b.x, tBtoA),
      THREE.MathUtils.lerp(a.y, b.y, tBtoA) - liftA * 0.45 + 0.35,
      THREE.MathUtils.lerp(a.z, b.z, tBtoA) - spiralA,
    ];
    return {p1, p2, s: (0.22 + (1 - Math.abs(t - 0.5)) * 0.24) * (0.6 + fade * 0.6)};
  });

  const ringRadius = 0.8 + progress * 2.4;

  return (
    <group>
      {/* Flash point lights on both swapping bodies */}
      <pointLight position={[a.x, a.y + 0.6, a.z + 0.8]} color={colorA} intensity={fade * 26} distance={10} />
      <pointLight position={[b.x, b.y + 0.6, b.z + 0.8]} color={colorB} intensity={fade * 26} distance={10} />

      {/* Dual crossing soul-stream energy spheres */}
      {orbs.map((o, idx) => (
        <React.Fragment key={idx}>
          <mesh position={o.p1}>
            <icosahedronGeometry args={[o.s, 1]} />
            <meshStandardMaterial color="#ffffff" emissive={colorA} emissiveIntensity={3.2 * fade} />
          </mesh>
          <mesh position={o.p2}>
            <icosahedronGeometry args={[o.s, 1]} />
            <meshStandardMaterial color="#ffffff" emissive={colorB} emissiveIntensity={3.2 * fade} />
          </mesh>
        </React.Fragment>
      ))}

      {/* Core connecting lightning bolt */}
      <mesh
        position={[(a.x + b.x) / 2, (a.y + b.y) / 2 + 0.35, (a.z + b.z) / 2]}
        rotation={[0, -Math.atan2(dir.z, dir.x), Math.PI / 2]}
      >
        <cylinderGeometry args={[0.09 * fade, 0.09 * fade, dist, 8]} />
        <meshStandardMaterial color="#ffffff" emissive="#fde047" emissiveIntensity={2.8 * fade} />
      </mesh>

      {/* Expanding shockwave rings around both swapped avatars */}
      {[
        {p: posA, c: colorB},
        {p: posB, c: colorA},
      ].map((r, i) => (
        <mesh key={i} position={[r.p[0], r.p[1] + 0.14, r.p[2]]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[ringRadius, 0.09 * (1 - progress * 0.7), 8, 28]} />
          <meshStandardMaterial color={r.c} emissive={r.c} emissiveIntensity={2.6 * fade} />
        </mesh>
      ))}
    </group>
  );
};

/** Explosive sneeze / black-pepper particle puff erupting from a character's face! */
export const SneezeCloudPuff: React.FC<{
  position: V3;
  directionYaw?: number;
  progress: number; // 0..1
  pepperTint?: boolean;
}> = ({position, directionYaw = 0, progress, pepperTint = false}) => {
  if (progress <= 0 || progress >= 1) return null;
  const fade = Math.max(0, 1 - progress);
  const seeds = [
    [0, 0, 0.8, 0.42],
    [-0.45, 0.25, 1.1, 0.32],
    [0.48, 0.18, 1.05, 0.34],
    [-0.25, -0.22, 1.35, 0.28],
    [0.3, -0.18, 1.4, 0.3],
    [0.0, 0.35, 1.55, 0.26],
  ];
  return (
    <group position={[position[0], position[1] + 3.7, position[2]]} rotation={[0, directionYaw, 0]}>
      {seeds.map(([ox, oy, oz, rad], idx) => (
        <mesh
          key={idx}
          position={[ox * (0.4 + progress * 2.1), oy * (0.4 + progress * 1.6), oz * progress * 2.4]}
        >
          <icosahedronGeometry args={[rad * (0.5 + progress * 1.1) * (0.35 + fade * 0.65), 1]} />
          <meshStandardMaterial
            color={pepperTint ? '#a16207' : '#f1f5f9'}
            emissive={pepperTint ? '#facc15' : '#bae6fd'}
            emissiveIntensity={0.9 * fade}
            roughness={0.85}
          />
        </mesh>
      ))}
    </group>
  );
};

/** Physical 3D Black Pepper Shaker used by MrBeast to force a sneeze swap! */
export const PepperShakerProp: React.FC<{position: V3; rotation?: V3; scale?: number}> = ({
  position,
  rotation = [0, 0, 0],
  scale = 1,
}) => (
  <group position={position} rotation={rotation} scale={scale}>
    <mesh castShadow>
      <cylinderGeometry args={[0.26, 0.3, 0.82, 14]} />
      <NoiseMaterial kind="concrete" color="#292524" repeat={[1, 1]} roughness={0.35} />
    </mesh>
    <mesh position={[0, 0.5, 0]} castShadow>
      <cylinderGeometry args={[0.25, 0.26, 0.22, 14]} />
      <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
    </mesh>
    {/* Red warning band */}
    <mesh position={[0, 0.05, 0]}>
      <cylinderGeometry args={[0.285, 0.295, 0.24, 14]} />
      <meshStandardMaterial color="#dc2626" roughness={0.45} />
    </mesh>
  </group>
);

/** Fluffy white/orange cat-fur hairball pulled from Huss's pink hoodie pocket! */
export const CatFurBallProp: React.FC<{position: V3; scale?: number}> = ({position, scale = 1}) => (
  <group position={position} scale={scale}>
    {[
      [0, 0, 0, 0.34],
      [0.2, 0.12, 0.1, 0.24],
      [-0.18, 0.1, -0.08, 0.25],
      [0.08, -0.14, 0.16, 0.22],
    ].map(([x, y, z, r], i) => (
      <mesh key={i} position={[x, y, z]} castShadow>
        <icosahedronGeometry args={[r, 1]} />
        <NoiseMaterial kind="stucco" color={i % 2 === 0 ? '#fef3c7' : '#fdba74'} repeat={[2, 2]} roughness={0.95} />
      </mesh>
    ))}
  </group>
);

/** Glowing red billionaire 10-foot anti-sneeze laser perimeter ring on the vault floor! */
export const LaserSafeRingProp: React.FC<{position?: V3; radius?: number; active?: boolean}> = ({
  position = [0, 0.08, -1.8],
  radius = 3.4,
  active = true,
}) => (
  <group position={position}>
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[radius, 0.08, 10, 40]} />
      <meshStandardMaterial
        color={active ? '#ef4444' : '#475569'}
        emissive={active ? '#dc2626' : '#000000'}
        emissiveIntensity={active ? 2.4 : 0}
      />
    </mesh>
    {[0, 1, 2, 3, 4, 5].map((i) => {
      const ang = (i / 6) * Math.PI * 2;
      return (
        <mesh key={i} position={[Math.cos(ang) * radius, 0.22, Math.sin(ang) * radius]} castShadow>
          <cylinderGeometry args={[0.12, 0.16, 0.44, 8]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
        </mesh>
      );
    })}
  </group>
);

/** 3D Twin-Filter Tactical Gas Mask worn by Fake-Sheriff MrBeast before flooding the city vents! */
export const TacticalGasMaskProp: React.FC<{position: V3; rotationY?: number}> = ({
  position,
  rotationY = 0,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <group position={[0, 3.84, 0.5]}>
      <mesh position={[0, 0.14, 0]} castShadow>
        <boxGeometry args={[0.88, 0.38, 0.3]} />
        <meshStandardMaterial color="#0f172a" roughness={0.25} metalness={0.75} />
      </mesh>
      <mesh position={[0, -0.18, 0.12]} castShadow>
        <cylinderGeometry args={[0.22, 0.28, 0.36, 12]} />
        <meshStandardMaterial color="#1e293b" roughness={0.6} />
      </mesh>
      {[-0.4, 0.4].map((fx, i) => (
        <group key={i} position={[fx, -0.18, 0.15]} rotation={[0.35, fx < 0 ? -0.45 : 0.45, Math.PI / 2]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.18, 0.18, 0.26, 12]} />
            <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.195, 0.195, 0.075, 12]} />
            <meshStandardMaterial color="#eab308" emissive="#ca8a04" emissiveIntensity={0.6} />
          </mesh>
        </group>
      ))}
    </group>
  </group>
);

/** Glowing Red Emergency City-Vent Detonator Remote held by Fake-Sheriff MrBeast! */
export const DetonatorRemoteProp: React.FC<{position: V3; rotationY?: number; pressed?: boolean}> = ({
  position,
  rotationY = -0.45,
  pressed = false,
}) => (
  <group position={position} rotation={[-0.28, rotationY, 0]}>
    <mesh castShadow>
      <boxGeometry args={[0.42, 0.76, 0.26]} />
      <NoiseMaterial kind="metal" color="#1e293b" repeat={[1, 1]} metalness={0.7} roughness={0.35} />
    </mesh>
    <mesh position={[0, 0.22, 0.16]}>
      <sphereGeometry args={[0.15, 12, 10]} />
      <meshStandardMaterial
        color="#ef4444"
        emissive="#dc2626"
        emissiveIntensity={pressed ? 3.4 : 1.3}
      />
    </mesh>
    <mesh position={[0.12, 0.56, 0]}>
      <cylinderGeometry args={[0.025, 0.025, 0.45, 8]} />
      <meshStandardMaterial color="#94a3b8" metalness={0.85} />
    </mesh>
  </group>
);

/** Street-grate vents erupting billowing clouds of golden pepper gas across City of Japan! */
export const StreetPepperVentsVfx: React.FC<{progress: number}> = ({progress}) => {
  const frame = useCurrentFrame();
  if (progress <= 0) return null;
  const p = Math.min(1, progress);
  const vents: V3[] = [
    [-3.6, 0.09, -1.6],
    [0.6, 0.09, 2.2],
    [4.4, 0.09, -2.2],
  ];
  return (
    <group>
      <pointLight position={[0, 3.8, 0.5]} color="#f59e0b" intensity={p * 24} distance={22} />
      {vents.map((v, vi) => (
        <group key={vi} position={v}>
          <mesh receiveShadow>
            <boxGeometry args={[1.9, 0.07, 1.3]} />
            <NoiseMaterial kind="metal" color="#334155" repeat={[2, 1]} metalness={0.75} roughness={0.35} />
          </mesh>
          {[0, 1, 2, 3, 4].map((ci) => {
            const cycle = ((frame * 0.045 + ci * 0.2 + vi * 0.31) % 1) * p;
            const y = 0.25 + cycle * 5.2;
            const spread = 0.35 + cycle * 1.65;
            const rad = (0.42 + cycle * 0.88) * Math.min(1, p * 2.2);
            const ang = ci * 2.1 + frame * 0.04;
            return (
              <mesh key={ci} position={[Math.cos(ang) * spread * 0.55, y, Math.sin(ang) * spread * 0.55]}>
                <icosahedronGeometry args={[rad, 1]} />
                <meshStandardMaterial
                  color="#fbbf24"
                  emissive="#d97706"
                  emissiveIntensity={0.95 * (1 - cycle * 0.55)}
                  transparent
                  opacity={0.78 * (1 - cycle * 0.5)}
                  roughness={0.9}
                />
              </mesh>
            );
          })}
        </group>
      ))}
    </group>
  );
};

/**
 * Underground Anti-Sneeze Quarantine Airlock Bunker for the Part-2 Cliffhanger Finale!
 */
export const AntiSneezeBunkerSet: React.FC<{
  leakProgress?: number;
  preSwapCharge?: number;
  hussPos?: V3;
  mimiPos?: V3;
}> = ({
  leakProgress = 0,
  preSwapCharge = 0,
  hussPos = [1.8, 0.02, 0.4],
  mimiPos = [-1.8, 0.02, 0.2],
}) => {
  const frame = useCurrentFrame();
  const screenTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#07131f';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, 988, 476);

    ctx.fillStyle = '#ef4444';
    ctx.fillRect(42, 42, 940, 68);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px "Arial Black", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TOP SECRET // TOWN QUARANTINE LAB', 512, 90);

    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 46px "Consolas", "Segoe UI", sans-serif';
    ctx.fillText('PROJECT: SOUL-SNEEZE CURSE', 512, 195);

    ctx.fillStyle = '#fde047';
    ctx.font = '900 62px "Arial Black", Arial, sans-serif';
    ctx.fillText('PATIENT ZERO: HUSS', 512, 295);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
    ctx.fillText('CREATOR: DR. HUSS SR.  |  ANTIDOTE: SEALED', 512, 392);
    ctx.fillStyle = '#f87171';
    ctx.fillText('WARNING: AIRLOCK VENT SEAL COMPROMISED', 512, 452);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  const leak = Math.max(0, Math.min(1, leakProgress));
  const charge = Math.max(0, Math.min(1, preSwapCharge));
  const alarmBlink = leak > 0.05 && Math.floor(frame / 5) % 2 === 0;

  return (
    <group>
      <color attach="background" args={['#090e18']} />
      <fog attach="fog" args={['#0b1220', 16, 40]} />

      <ambientLight intensity={0.48} color="#cbd5e1" />
      <hemisphereLight args={['#bae6fd', '#1e293b', 0.55]} />
      <pointLight position={[0, 7.2, 2.2]} color="#e0f2fe" intensity={26} distance={22} castShadow />
      <pointLight position={[0, 4.6, -4.6]} color="#22d3ee" intensity={18} distance={14} />
      {alarmBlink && (
        <pointLight position={[1.6, 7.5, 1.5]} color="#ef4444" intensity={28} distance={18} />
      )}

      {/* Bunker Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[22, 22]} />
        <NoiseMaterial kind="concrete" color="#1e293b" repeat={[8, 8]} bumpScale={0.09} roughness={0.68} />
      </mesh>
      <mesh position={[0, 0.02, 0.3]} receiveShadow>
        <boxGeometry args={[7.2, 0.04, 4.4]} />
        <NoiseMaterial kind="metal" color="#334155" repeat={[4, 2]} metalness={0.65} roughness={0.42} />
      </mesh>

      {/* Reinforced Concrete Back & Side Walls */}
      <mesh position={[0, 5.3, -5.8]} receiveShadow>
        <boxGeometry args={[22, 10.6, 0.8]} />
        <NoiseMaterial kind="concrete" color="#273244" repeat={[7, 3]} bumpScale={0.12} roughness={0.82} />
      </mesh>
      <mesh position={[-8.8, 5.3, 0]} receiveShadow>
        <boxGeometry args={[0.8, 10.6, 22]} />
        <NoiseMaterial kind="concrete" color="#1f2937" repeat={[7, 3]} bumpScale={0.12} roughness={0.84} />
      </mesh>
      <mesh position={[8.8, 5.3, 0]} receiveShadow>
        <boxGeometry args={[0.8, 10.6, 22]} />
        <NoiseMaterial kind="concrete" color="#1f2937" repeat={[7, 3]} bumpScale={0.12} roughness={0.84} />
      </mesh>
      <mesh position={[0, 10.2, 0]}>
        <boxGeometry args={[22, 0.6, 22]} />
        <NoiseMaterial kind="metal" color="#0f172a" repeat={[6, 6]} metalness={0.6} roughness={0.5} />
      </mesh>

      {/* Glowing Wall Archive Screen raised above character heads so PATIENT ZERO: HUSS is 100% unobstructed! */}
      <mesh position={[0, 6.55, -5.32]} castShadow>
        <boxGeometry args={[7.4, 3.75, 0.18]} />
        <NoiseMaterial kind="metal" color="#0f172a" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, 6.55, -5.2]}>
        <planeGeometry args={[7.0, 3.45]} />
        <meshStandardMaterial map={screenTex} emissive="#083344" emissiveIntensity={0.65} roughness={0.3} />
      </mesh>

      {/* Locked Heavy Circular Steel Airlock Blast Door on Left Wall */}
      <group position={[-5.6, 3.3, -1.6]} rotation={[0, 0.62, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[2.65, 2.65, 0.45, 24]} />
          <NoiseMaterial kind="metal" color="#475569" repeat={[2, 2]} metalness={0.78} roughness={0.32} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.28]}>
          <torusGeometry args={[0.92, 0.11, 10, 24]} />
          <meshStandardMaterial color="#dc2626" metalness={0.7} roughness={0.3} />
        </mesh>
        {[0, 1, 2].map((s) => (
          <mesh key={s} position={[0, 0, 0.28]} rotation={[0, 0, (s * Math.PI) / 3]}>
            <boxGeometry args={[1.8, 0.14, 0.1]} />
            <meshStandardMaterial color="#dc2626" metalness={0.7} roughness={0.3} />
          </mesh>
        ))}
      </group>

      {/* Glowing Cyan Bio-Antidote Glass Canisters on Right Console */}
      {[-0.65, 0.65].map((cx, idx) => (
        <group key={idx} position={[5.1 + cx, 0, -3.4]}>
          <mesh position={[0, 1.2, 0]} castShadow>
            <boxGeometry args={[1.1, 2.4, 1.1]} />
            <NoiseMaterial kind="metal" color="#1e293b" metalness={0.75} roughness={0.35} />
          </mesh>
          <mesh position={[0, 3.35, 0]}>
            <cylinderGeometry args={[0.36, 0.36, 1.85, 16]} />
            <meshStandardMaterial
              color="#22d3ee"
              emissive="#06b6d4"
              emissiveIntensity={1.6}
              transparent
              opacity={0.82}
            />
          </mesh>
        </group>
      ))}

      {/* Overhead Ceiling Ventilation Grate right above Huss + Seeping Golden Pepper Mist & Motes! */}
      <group position={[hussPos[0], 9.65, hussPos[2] + 0.25]}>
        <mesh>
          <boxGeometry args={[2.1, 0.18, 1.6]} />
          <NoiseMaterial kind="metal" color="#334155" metalness={0.8} roughness={0.3} />
        </mesh>
        {leak > 0 &&
          [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((si) => {
            const t = ((frame * 0.036 + si * 0.1) % 1) * leak;
            const dropY = -0.35 - t * 5.65;
            const ang = si * 1.9 + frame * 0.08;
            const spread = 0.18 + t * 0.46;
            const swayX = Math.cos(ang) * spread;
            const swayZ = Math.sin(ang) * spread * 0.7 + 0.18 * t;
            const isMote = si % 3 === 0;
            return (
              <mesh key={si} position={[swayX, dropY, swayZ]}>
                <icosahedronGeometry args={[isMote ? 0.055 : 0.15 + t * 0.16, 1]} />
                <meshStandardMaterial
                  color={isMote ? '#fef08a' : '#fbbf24'}
                  emissive="#d97706"
                  emissiveIntensity={isMote ? 2.2 : 1.05}
                  transparent
                  opacity={isMote ? 0.92 : 0.46 * (1 - t * 0.25)}
                  roughness={0.85}
                />
              </mesh>
            );
          })}
      </group>

      {/* Crackling Pre-Swap Soul Lightning Arcs & Star Sparks right before the Smash-Cut to Black! */}
      {charge > 0 && (
        <group>
          <pointLight
            position={[hussPos[0], hussPos[1] + 2.8, hussPos[2] + 0.7]}
            color="#ec4899"
            intensity={charge * 22}
            distance={8}
          />
          <pointLight
            position={[mimiPos[0], mimiPos[1] + 2.8, mimiPos[2] + 0.7]}
            color="#22d3ee"
            intensity={charge * 22}
            distance={8}
          />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((oi) => {
            const frac = (oi + 0.5) / 8;
            const jitterY = Math.sin(frame * 1.7 + oi * 2.1) * 0.34 * charge;
            const jitterZ = Math.cos(frame * 1.4 + oi * 1.7) * 0.22 * charge;
            const isCyan = oi % 2 === 0;
            return (
              <group
                key={oi}
                position={[
                  THREE.MathUtils.lerp(mimiPos[0], hussPos[0], frac),
                  2.68 + jitterY,
                  THREE.MathUtils.lerp(mimiPos[2], hussPos[2], frac) + 0.35 + jitterZ,
                ]}
                rotation={[0, 0, Math.sin(frame * 1.9 + oi) * 0.65]}
              >
                <mesh>
                  <boxGeometry args={[0.34 * charge, 0.045, 0.045]} />
                  <meshStandardMaterial
                    color={isCyan ? '#a5f3fc' : '#fbcfe8'}
                    emissive={isCyan ? '#06b6d4' : '#ec4899'}
                    emissiveIntensity={3.2 * charge}
                  />
                </mesh>
                <mesh position={[0.08, 0.08, 0]}>
                  <octahedronGeometry args={[0.055 + charge * 0.035, 0]} />
                  <meshStandardMaterial
                    color="#ffffff"
                    emissive={isCyan ? '#22d3ee' : '#f43f5e'}
                    emissiveIntensity={3.6 * charge}
                  />
                </mesh>
              </group>
            );
          })}
        </group>
      )}
    </group>
  );
};

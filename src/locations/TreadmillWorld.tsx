import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {RobloxSkybox} from '../components/RobloxSkybox';
import {NoiseMaterial} from '../materials/robloxMaterials';

export type TreadmillMood = 'day' | 'sunset' | 'alert' | 'stopped';

export interface TreadmillWorldProps {
  mood?: TreadmillMood;
  /** Optional custom text on the giant overhead gantry LED board */
  boardText?: string;
  /** Optional wedding floral arch prop for the treadmill wedding montage shot */
  showWeddingArch?: boolean;
  /** Optional taut pull-tether rope rendered between two world points (e.g. Mom pulling sleeping Huss) */
  tetherBetween?: [[number, number, number], [number, number, number]] | null;
}

function makeLedBoardTexture(text: string, mood: TreadmillMood): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const bg =
    mood === 'alert'
      ? '#2b060a'
      : mood === 'stopped'
        ? '#052419'
        : '#0b1220';
  const border =
    mood === 'alert'
      ? '#ef4444'
      : mood === 'stopped'
        ? '#34d399'
        : '#f59e0b';
  const fg =
    mood === 'alert'
      ? '#ff4d4f'
      : mood === 'stopped'
        ? '#6ee7b7'
        : '#fef08a';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle LED matrix scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < c.height; y += 8) {
    ctx.fillRect(0, y, c.width, 2);
  }

  ctx.strokeStyle = border;
  ctx.lineWidth = 12;
  ctx.strokeRect(14, 14, c.width - 28, c.height - 28);

  ctx.fillStyle = fg;
  ctx.font = '900 66px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lines = text.split('\n').slice(0, 2);
  if (lines.length === 1) {
    ctx.fillText(lines[0], c.width / 2, c.height / 2);
  } else {
    ctx.fillText(lines[0], c.width / 2, c.height * 0.34);
    ctx.font = '900 54px "Arial Black", Impact, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(lines[1], c.width / 2, c.height * 0.7);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Reusable 3D Roblox Treadmill Town set:
 * - Animated ribbed industrial treadmill belt moving backward (+Z) toward a dark abyss drop-off
 * - Stationary brushed-steel side rails (x = -5.6..-3.8 and +3.8..+5.6) with hazard lines & safety handrails
 * - Overhead steel gantry with giant loudspeakers & live LED status board (e.g., "BELT EMPTY — POWER OFF")
 * - Supports day / sunset / red overdrive alert / completely stopped states!
 */
export const TreadmillWorld: React.FC<TreadmillWorldProps> = ({
  mood = 'day',
  boardText,
  showWeddingArch = false,
  tetherBetween = null,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const timeSec = frame / fps;

  const beltSpeed = mood === 'stopped' ? 0 : mood === 'alert' ? 12.0 : mood === 'sunset' ? 4.8 : 4.2;
  const slatSpacing = 1.6;
  const slatCount = 24;
  const beltScroll = (timeSec * beltSpeed) % slatSpacing;
  const rollerAngle = timeSec * beltSpeed * 1.1;

  const alertFlash = mood === 'alert' ? 0.5 + 0.5 * Math.sin(timeSec * 16) : 0;

  const resolvedText =
    boardText ??
    (mood === 'alert'
      ? 'SPEED: MAX!!\nSTEP ONTO SIDE RAIL NOW'
      : mood === 'stopped'
        ? 'BELT EMPTY\nPOWER OFF'
        : 'SPEED: 1.0X\nSTEP ONTO SIDE RAIL');

  const ledTex = useMemo(() => makeLedBoardTexture(resolvedText, mood), [resolvedText, mood]);

  const skyMode = mood === 'alert' ? 'alert' : mood === 'sunset' ? 'sunset' : mood === 'stopped' ? 'sunset' : 'day';

  // Optional taut safety tether cylinder between two 3D points (e.g. Mom pulling sleeping Huss)
  const tetherTransform = useMemo(() => {
    if (!tetherBetween) return null;
    const a = new THREE.Vector3(...tetherBetween[0]);
    const b = new THREE.Vector3(...tetherBetween[1]);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const dir = b.clone().sub(a);
    const len = Math.max(0.1, dir.length());
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const euler = new THREE.Euler().setFromQuaternion(quat);
    return {
      pos: [mid.x, mid.y, mid.z] as [number, number, number],
      rot: [euler.x, euler.y, euler.z] as [number, number, number],
      len,
    };
  }, [tetherBetween]);

  return (
    <group name="TreadmillWorld">
      <RobloxSkybox mode={skyMode} />

      {/* Ambient & directional mood lighting */}
      <ambientLight
        intensity={mood === 'alert' ? 0.45 : mood === 'stopped' ? 0.72 : 0.78}
        color={mood === 'alert' ? '#ff9aa2' : mood === 'sunset' ? '#ffd9b3' : '#f1f5f9'}
      />
      <directionalLight
        position={[10, 18, 12]}
        intensity={mood === 'alert' ? 0.85 : mood === 'sunset' ? 1.15 : 1.25}
        color={mood === 'alert' ? '#fca5a5' : mood === 'sunset' ? '#ffcf99' : '#fffdf7'}
        castShadow
      />
      {mood === 'alert' && (
        <>
          <pointLight position={[-4.5, 7.2, -3]} color="#ef4444" intensity={4.5 * alertFlash + 1.5} distance={24} />
          <pointLight position={[4.5, 7.2, -3]} color="#dc2626" intensity={4.5 * (1 - alertFlash) + 1.5} distance={24} />
        </>
      )}
      {mood === 'stopped' && (
        <pointLight position={[0, 7.5, -5]} color="#6ee7b7" intensity={2.6} distance={22} />
      )}

      {/* Main Moving Treadmill Rubber Belt (x: -3.6..+3.6, z: -26..+11) */}
      <mesh position={[0, -0.25, -7.5]} receiveShadow>
        <boxGeometry args={[7.2, 0.5, 37]} />
        <NoiseMaterial kind="asphalt" color="#1f2430" repeat={[3, 14]} roughness={0.85} bumpScale={0.14} />
      </mesh>

      {/* Scrolling Rubber Tread Slats & Center Direction Chevrons (visibly move toward +Z abyss!) */}
      {Array.from({length: slatCount}, (_, i) => {
        const z = -25.5 + i * slatSpacing + beltScroll;
        return (
          <group key={i} position={[0, 0.015, z]}>
            <mesh receiveShadow>
              <boxGeometry args={[6.9, 0.04, 0.24]} />
              <meshStandardMaterial
                color={mood === 'alert' ? '#3b1d24' : '#2d3546'}
                roughness={0.78}
              />
            </mesh>
            {/* Bright painted center tread stripe so motion speed is unmistakable on camera */}
            <mesh position={[0, 0.015, 0]}>
              <boxGeometry args={[1.6, 0.02, 0.14]} />
              <meshStandardMaterial
                color={mood === 'alert' ? '#ef4444' : mood === 'stopped' ? '#34d399' : '#facc15'}
                emissive={mood === 'alert' ? '#dc2626' : mood === 'stopped' ? '#059669' : '#ca8a04'}
                emissiveIntensity={mood === 'stopped' ? 0.35 : 0.45}
                roughness={0.4}
              />
            </mesh>
          </group>
        );
      })}

      {/* Rotating Heavy Industrial End Roller at Rear Drop-off (z = +11.2) */}
      <mesh position={[0, -0.25, 11.2]} rotation={[rollerAngle, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.55, 0.55, 7.4, 20]} />
        <NoiseMaterial kind="metal" color="#475569" repeat={[2, 2]} roughness={0.45} metalness={0.6} />
      </mesh>

      {/* Dark Abyss Fog/Void Drop-Off Behind the Belt (z > 11.5) */}
      <mesh position={[0, -5.5, 19.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[55, 22]} />
        <meshBasicMaterial color="#05070c" />
      </mesh>
      <mesh position={[0, 2.2, 22]}>
        <planeGeometry args={[55, 22]} />
        <meshBasicMaterial color="#060810" />
      </mesh>

      {/* STATIONARY SIDE RAILS (Left & Right brushed-metal decks where characters can safely stand!) */}
      {[-1, 1].map((side) => {
        const railCenterX = side * 4.85;
        const innerEdgeX = side * 3.72;
        const outerGuardX = side * 5.95;
        return (
          <group key={side}>
            {/* Solid stationary metal platform (x: 3.8..5.9) */}
            <mesh position={[railCenterX, -0.15, -7.5]} receiveShadow castShadow>
              <boxGeometry args={[2.2, 0.7, 38]} />
              <NoiseMaterial
                kind="metal"
                color={mood === 'stopped' ? '#94a3b8' : '#7b8794'}
                repeat={[1, 12]}
                roughness={0.48}
                metalness={0.45}
                bumpScale={0.1}
              />
            </mesh>
            {/* High-contrast yellow/black hazard curb marking exact boundary between belt & safe side rail */}
            <mesh position={[innerEdgeX, 0.21, -7.5]} receiveShadow>
              <boxGeometry args={[0.24, 0.04, 38]} />
              <meshStandardMaterial
                color={mood === 'stopped' ? '#34d399' : '#facc15'}
                emissive={mood === 'stopped' ? '#10b981' : '#ca8a04'}
                emissiveIntensity={0.35}
                roughness={0.35}
              />
            </mesh>
            {/* Outer safety stainless steel top bar + vertical posts */}
            <mesh position={[outerGuardX, 2.35, -7.5]} castShadow>
              <boxGeometry args={[0.18, 0.18, 38]} />
              <NoiseMaterial kind="metal" color="#cbd5e1" repeat={[1, 10]} roughness={0.3} metalness={0.7} />
            </mesh>
            <mesh position={[outerGuardX, 1.35, -7.5]} castShadow>
              <boxGeometry args={[0.12, 0.12, 38]} />
              <NoiseMaterial kind="metal" color="#94a3b8" repeat={[1, 10]} roughness={0.35} metalness={0.65} />
            </mesh>
            {[-22, -16, -10, -4, 2, 8].map((pz) => (
              <mesh key={pz} position={[outerGuardX, 1.25, pz]} castShadow>
                <boxGeometry args={[0.2, 2.3, 0.2]} />
                <NoiseMaterial kind="metal" color="#64748b" repeat={[1, 2]} roughness={0.4} metalness={0.6} />
              </mesh>
            ))}

            {/* Flanking Roblox town buildings scrolling slowly past in outer background (gives huge scale!) */}
            {[-20, -10, 0].map((bz, bi) => {
              const bx = side * 12.2;
              const bh = 9 + (bi % 2) * 3.5;
              const col = bi === 0 ? '#64748b' : bi === 1 ? '#7c6a58' : '#475569';
              return (
                <group key={bi} position={[bx, bh / 2 - 1.5, bz]}>
                  <mesh castShadow receiveShadow>
                    <boxGeometry args={[7.5, bh, 7.5]} />
                    <NoiseMaterial kind="brick" color={col} repeat={[2, 3]} roughness={0.82} bumpScale={0.12} />
                  </mesh>
                  {/* Warm lit windows */}
                  {[-1.6, 1.6].map((wz) => (
                    <mesh key={wz} position={[-side * 3.78, 1.2, wz]}>
                      <boxGeometry args={[0.08, 1.8, 1.6]} />
                      <meshStandardMaterial
                        color={mood === 'alert' ? '#fca5a5' : '#fef3c7'}
                        emissive={mood === 'alert' ? '#ef4444' : '#f59e0b'}
                        emissiveIntensity={mood === 'day' ? 0.2 : 0.75}
                      />
                    </mesh>
                  ))}
                </group>
              );
            })}
          </group>
        );
      })}

      {/* GIANT OVERHEAD GANTRY ARCH + LOUDSPEAKERS + LIVE LED DISPLAY BOARD (z = -10.5) */}
      <group position={[0, 0, -10.5]}>
        {/* Left & Right Steel Gantry Pillars */}
        {[-6.2, 6.2].map((px) => (
          <mesh key={px} position={[px, 5.2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.9, 10.6, 0.9]} />
            <NoiseMaterial kind="metal" color="#334155" repeat={[1, 4]} roughness={0.45} metalness={0.55} />
          </mesh>
        ))}
        {/* Overhead Steel Crossbeam */}
        <mesh position={[0, 10.1, 0]} castShadow>
          <boxGeometry args={[13.5, 0.95, 1.1]} />
          <NoiseMaterial kind="metal" color="#1e293b" repeat={[4, 1]} roughness={0.45} metalness={0.6} />
        </mesh>

        {/* Giant LED Status Board hanging cleanly above the belt */}
        <mesh position={[0, 7.8, 0.35]} castShadow>
          <boxGeometry args={[9.4, 2.55, 0.45]} />
          <NoiseMaterial kind="metal" color="#0f172a" repeat={[3, 1]} roughness={0.4} metalness={0.5} />
        </mesh>
        <mesh position={[0, 7.8, 0.6]}>
          <planeGeometry args={[8.9, 2.2]} />
          <meshStandardMaterial
            map={ledTex}
            emissive="#ffffff"
            emissiveMap={ledTex}
            emissiveIntensity={mood === 'alert' ? 0.9 + alertFlash * 0.6 : 0.85}
            roughness={0.25}
          />
        </mesh>

        {/* Left & Right Town PA Loudspeakers + Warning Beacons */}
        {[-5.1, 5.1].map((sx) => (
          <group key={sx} position={[sx, 8.6, 0.8]}>
            {/* Megaphone horn speaker */}
            <mesh rotation={[Math.PI / 2, 0, sx < 0 ? 0.25 : -0.25]} castShadow>
              <coneGeometry args={[0.65, 1.25, 16, 1, true]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.4} metalness={0.5} side={THREE.DoubleSide} />
            </mesh>
            {/* Warning siren beacon light */}
            <mesh position={[0, 0.85, 0]}>
              <cylinderGeometry args={[0.32, 0.36, 0.48, 16]} />
              <meshStandardMaterial
                color={mood === 'alert' ? '#ef4444' : mood === 'stopped' ? '#34d399' : '#f59e0b'}
                emissive={mood === 'alert' ? '#ef4444' : mood === 'stopped' ? '#10b981' : '#d97706'}
                emissiveIntensity={mood === 'alert' ? 1.4 + alertFlash * 1.8 : 0.6}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Optional Wedding Floral Arch for the "Wedding on the Treadmill" montage shot */}
      {showWeddingArch && (
        <group position={[0, 0, -4.6]}>
          {[-2.8, 2.8].map((wx) => (
            <mesh key={wx} position={[wx, 2.8, 0]} castShadow>
              <cylinderGeometry args={[0.18, 0.22, 5.6, 12]} />
              <NoiseMaterial kind="wood" color="#f8fafc" repeat={[1, 3]} roughness={0.55} />
            </mesh>
          ))}
          <mesh position={[0, 5.5, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.24, 0.24, 6.0, 12]} />
            <NoiseMaterial kind="foliage" color="#4ade80" repeat={[3, 1]} roughness={0.75} />
          </mesh>
          {[-2.0, -1.0, 0, 1.0, 2.0].map((fx) => (
            <mesh key={fx} position={[fx, 5.65, 0.22]}>
              <sphereGeometry args={[0.34, 12, 10]} />
              <meshStandardMaterial color={fx === 0 ? '#f43f5e' : '#fbcfe8'} roughness={0.5} />
            </mesh>
          ))}
        </group>
      )}

      {/* Optional Taut Pulling Rope Tether (Mom pulling sleeping Huss on the treadmill!) */}
      {tetherTransform && (
        <mesh position={tetherTransform.pos} rotation={tetherTransform.rot} castShadow>
          <cylinderGeometry args={[0.08, 0.08, tetherTransform.len, 10]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.7} />
        </mesh>
      )}
    </group>
  );
};

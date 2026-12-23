import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {RobloxSkybox} from '../components/RobloxSkybox';
import {NoiseMaterial} from '../materials/robloxMaterials';

export type SnowballSetMode =
  | 'snow_goldfish_party'
  | 'snow_shed_training'
  | 'snow_championship_court'
  | 'snow_bootcamp_dawn'
  | 'basketball_practice_court'
  | 'basketball_match_court'
  | 'basketball_bootcamp_dawn';

export interface SnowballThrowEvent {
  from: [number, number, number];
  via?: [number, number, number];
  to: [number, number, number];
  atSec: number;
  flightSec?: number;
  arcHeight?: number;
}

export interface BasketballPlayEvent {
  kind: 'dribble' | 'shot' | 'dunk';
  /** For dribble: floor position of player [x, y, z] (interpolates to moveTo if set) */
  spot?: [number, number, number];
  moveTo?: [number, number, number];
  startSec?: number;
  endSec?: number;
  hz?: number;
  /** For shot/dunk: release world position [x, y, z] at apex of jump */
  from?: [number, number, number];
  /** Target hoop rim center (defaults to [0, 5.45, -5.85]) */
  rim?: [number, number, number];
  /** Seconds after shot start when ball leaves hands */
  releaseSec?: number;
  /** Flight duration from release to rim swish (default 0.62s for shot, 0.22s for dunk) */
  flightSec?: number;
  arcHeight?: number;
}

export interface SnowballTownSetProps {
  mode: SnowballSetMode;
  boardText?: string;
}

function makeBannerOrScoreTexture(
  title: string,
  subtitle: string,
  theme: 'party' | 'scoreboard' | 'bootcamp',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 320;
  const ctx = c.getContext('2d')!;

  const bg = theme === 'party' ? '#1e3a8a' : theme === 'bootcamp' ? '#14261c' : '#0b1324';
  const border = theme === 'party' ? '#facc15' : theme === 'bootcamp' ? '#34d399' : '#f97316';
  const accent = theme === 'party' ? '#fde047' : theme === 'bootcamp' ? '#a7f3d0' : '#fb923c';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = border;
  ctx.lineWidth = 12;
  ctx.strokeRect(16, 16, c.width - 32, c.height - 32);

  ctx.fillStyle = accent;
  ctx.font = '900 38px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(subtitle, c.width / 2, 86);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 62px "Arial Black", Impact, sans-serif';
  ctx.fillText(title, c.width / 2, 206);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const GoldfishBirthdayPedestal: React.FC<{position: [number, number, number]}> = ({position}) => {
  const frame = useCurrentFrame();
  const swimYaw = Math.sin(frame * 0.11) * 0.55;
  const bobY = Math.sin(frame * 0.14) * 0.06;

  return (
    <group position={position}>
      <mesh position={[0, 0.9, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.7, 1.8, 1.7]} />
        <meshStandardMaterial color="#bae6fd" emissive="#0284c7" emissiveIntensity={0.22} roughness={0.25} metalness={0.15} />
      </mesh>
      <mesh position={[0, 1.88, 0]} castShadow>
        <boxGeometry args={[2.0, 0.18, 2.0]} />
        <NoiseMaterial kind="concrete" pbrPack="snow" color="#f8fafc" repeat={[2, 2]} roughness={0.65} />
      </mesh>
      <mesh position={[0, 2.62, 0]}>
        <sphereGeometry args={[0.72, 22, 18]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.28} transparent opacity={0.48} roughness={0.15} />
      </mesh>
      <mesh position={[0, 2.66, 0]}>
        <sphereGeometry args={[0.8, 24, 18]} />
        <meshStandardMaterial color="#e0f2fe" transparent opacity={0.28} roughness={0.08} metalness={0.2} />
      </mesh>
      <mesh position={[0, 3.36, 0]}>
        <torusGeometry args={[0.48, 0.07, 10, 22]} />
        <meshStandardMaterial color="#bae6fd" roughness={0.15} />
      </mesh>
      <group position={[0, 2.62 + bobY, 0]} rotation={[0, swimYaw, 0]}>
        <mesh castShadow scale={[1.35, 0.95, 0.75]}>
          <sphereGeometry args={[0.24, 16, 12]} />
          <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={0.35} roughness={0.35} />
        </mesh>
        <mesh position={[-0.36, 0.03, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.18, 0.26, 6]} />
          <meshStandardMaterial color="#fb923c" roughness={0.4} />
        </mesh>
        {[-0.14, 0.14].map((ez, idx) => (
          <mesh key={idx} position={[0.22, 0.06, ez]}>
            <sphereGeometry args={[0.045, 10, 10]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        ))}
        <mesh position={[0.06, 0.31, 0]}>
          <coneGeometry args={[0.11, 0.26, 10]} />
          <meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.45} metalness={0.45} roughness={0.3} />
        </mesh>
        <mesh position={[0.06, 0.45, 0]}>
          <sphereGeometry args={[0.045, 8, 8]} />
          <meshStandardMaterial color="#f43f5e" emissive="#e11d48" emissiveIntensity={0.6} />
        </mesh>
      </group>
    </group>
  );
};

/**
 * Pro 3D Basketball Hoop Stanchion (Gooseneck Steel Pole + Tempered Glass Backboard + White Shooter's Square + Orange Rim & Net).
 * Rim center sits cleanly at world `[0, 5.45, -5.85]` when placed at `[0, 0, -6.8]`.
 */
const BasketballHoopRig: React.FC<{position?: [number, number, number]}> = ({position = [0, 0, -6.8]}) => (
  <group position={position}>
    {/* Padded Base & Heavy Steel Pole */}
    <mesh position={[0, 1.15, -0.45]} castShadow>
      <boxGeometry args={[0.92, 2.3, 0.92]} />
      <NoiseMaterial kind="concrete" color="#1e3a8a" roughness={0.65} />
    </mesh>
    <mesh position={[0, 3.3, -0.45]} castShadow>
      <cylinderGeometry args={[0.18, 0.22, 6.2, 14]} />
      <NoiseMaterial kind="metal" color="#1e293b" metalness={0.82} roughness={0.3} />
    </mesh>
    {/* Gooseneck Support Arm */}
    <mesh position={[0, 6.05, -0.1]} rotation={[0.35, 0, 0]} castShadow>
      <boxGeometry args={[0.28, 0.28, 1.05]} />
      <NoiseMaterial kind="metal" color="#1e293b" metalness={0.82} roughness={0.3} />
    </mesh>

    {/* Tempered Glass Backboard + Crisp White Border & Shooter's Square */}
    <group position={[0, 6.0, 0.35]}>
      <mesh castShadow>
        <boxGeometry args={[3.4, 2.2, 0.1]} />
        <meshStandardMaterial color="#e0f2fe" transparent opacity={0.42} roughness={0.12} metalness={0.25} />
      </mesh>
      {/* Outer white frame */}
      {[
        [0, 1.06, 3.44, 0.09],
        [0, -1.06, 3.44, 0.09],
        [-1.68, 0, 0.09, 2.2],
        [1.68, 0, 0.09, 2.2],
        // Inner shooter's square
        [0, -0.15, 1.18, 0.07],
        [0, -0.82, 1.18, 0.07],
        [-0.56, -0.48, 0.07, 0.72],
        [0.56, -0.48, 0.07, 0.72],
      ].map(([fx, fy, fw, fh], fi) => (
        <mesh key={fi} position={[fx, fy, 0.06]}>
          <boxGeometry args={[fw, fh, 0.03]} />
          <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.35} />
        </mesh>
      ))}
    </group>

    {/* Orange Breakaway Rim (center at local z = +0.95 -> world z = -5.85, y = 5.45) */}
    <mesh position={[0, 5.45, 0.5]} castShadow>
      <boxGeometry args={[0.26, 0.16, 0.28]} />
      <meshStandardMaterial color="#ea580c" metalness={0.6} roughness={0.35} />
    </mesh>
    <mesh position={[0, 5.45, 0.95]} rotation={[Math.PI / 2, 0, 0]} castShadow>
      <torusGeometry args={[0.52, 0.045, 12, 28]} />
      <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={0.32} metalness={0.55} roughness={0.32} />
    </mesh>

    {/* Tapered White Woven Net */}
    <mesh position={[0, 5.02, 0.95]}>
      <cylinderGeometry args={[0.5, 0.31, 0.84, 14, 3, true]} />
      <meshStandardMaterial color="#f8fafc" wireframe transparent opacity={0.9} />
    </mesh>
  </group>
);

/** Reusable 3D Seamed Orange Basketball mesh */
const SeamedBasketballMesh: React.FC<{position: [number, number, number]; spin?: number; scale?: number}> = ({
  position,
  spin = 0,
  scale = 1,
}) => (
  <group position={position} rotation={[spin, spin * 0.6, 0]} scale={scale}>
    <mesh castShadow>
      <sphereGeometry args={[0.36, 20, 16]} />
      <meshStandardMaterial color="#ea580c" emissive="#9a3412" emissiveIntensity={0.18} roughness={0.5} />
    </mesh>
    <mesh>
      <torusGeometry args={[0.363, 0.016, 8, 28]} />
      <meshStandardMaterial color="#0f172a" roughness={0.85} />
    </mesh>
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.363, 0.016, 8, 28]} />
      <meshStandardMaterial color="#0f172a" roughness={0.85} />
    </mesh>
  </group>
);

const FallingSnowflakes: React.FC = () => {
  const frame = useCurrentFrame();
  const flakes = useMemo(
    () =>
      Array.from({length: 30}, (_, i) => ({
        x: ((i * 7.3) % 20) - 10,
        z: -((i * 5.1) % 15) + 3,
        speed: 0.045 + (i % 5) * 0.012,
        phase: i * 1.37,
        size: 0.045 + (i % 3) * 0.018,
      })),
    [],
  );
  return (
    <group>
      {flakes.map((f, idx) => {
        const y = 9.5 - ((frame * f.speed + f.phase * 2.1) % 9.4);
        const swayX = f.x + Math.sin(frame * 0.04 + f.phase) * 0.45;
        return (
          <mesh key={idx} position={[swayX, y, f.z]}>
            <octahedronGeometry args={[f.size, 0]} />
            <meshStandardMaterial color="#ffffff" emissive="#e0f2fe" emissiveIntensity={0.5} />
          </mesh>
        );
      })}
    </group>
  );
};

export const SnowballTownSet: React.FC<SnowballTownSetProps> = ({mode, boardText}) => {
  const isBasketball =
    mode === 'basketball_practice_court' ||
    mode === 'basketball_match_court' ||
    mode === 'basketball_bootcamp_dawn';
  const isDawn =
    mode === 'snow_shed_training' ||
    mode === 'snow_bootcamp_dawn' ||
    mode === 'basketball_practice_court' ||
    mode === 'basketball_bootcamp_dawn';
  const skyMode = isDawn ? 'sunset' : 'day';

  const displayTitle =
    boardText ||
    (mode === 'snow_goldfish_party'
      ? 'GOLDFISH B-DAY PARTY!'
      : mode === 'basketball_bootcamp_dawn'
        ? 'NO MORE SNOW — HOOP DRILLS!'
        : mode === 'basketball_practice_court'
          ? 'SOLO COURT — 365 DAYS'
          : 'FINAL: 67 — 00');

  const displaySubtitle =
    mode === 'snow_goldfish_party'
      ? 'POP-UP SNOW PARTY #247'
      : mode === 'basketball_bootcamp_dawn'
        ? 'TOWN BASKETBALL BOOTCAMP // 5:00 AM'
        : mode === 'basketball_practice_court'
          ? 'OUTDOOR PRACTICE COURT'
          : 'TOWN BASKETBALL CHAMPIONSHIP';

  const boardTheme =
    mode === 'snow_goldfish_party'
      ? 'party'
      : mode === 'basketball_bootcamp_dawn' || mode === 'snow_bootcamp_dawn'
        ? 'bootcamp'
        : 'scoreboard';

  const boardTex = useMemo(
    () => makeBannerOrScoreTexture(displayTitle, displaySubtitle, boardTheme),
    [displayTitle, displaySubtitle, boardTheme],
  );

  return (
    <group name={`SnowballTownSet_${mode}`}>
      <RobloxSkybox mode={skyMode} />
      <ambientLight intensity={isDawn ? 0.74 : 0.86} color={isDawn ? '#fed7aa' : '#e0f2fe'} />
      <directionalLight
        position={[12, 18, 10]}
        intensity={isDawn ? 1.38 : 1.45}
        color={isDawn ? '#fdba74' : '#ffffff'}
        castShadow
      />

      {!isBasketball && <FallingSnowflakes />}

      {/* Ground Plane: Snow for town snow-party zones, Asphalt/Maple Hardwood for Basketball Courts! */}
      <mesh position={[0, -0.25, -4]} receiveShadow>
        <boxGeometry args={[84, 0.5, 84]} />
        {isBasketball ? (
          <NoiseMaterial
            kind="asphalt"
            color={mode === 'basketball_match_court' ? '#334155' : '#1e293b'}
            repeat={[18, 18]}
            roughness={0.82}
          />
        ) : (
          <NoiseMaterial
            kind="concrete"
            pbrPack="snow"
            color="#f1f7ff"
            repeat={[16, 16]}
            roughness={0.74}
            normalScale={0.95}
          />
        )}
      </mesh>

      {/* Background Town Facades & Trees */}
      <group>
        {[
          {x: -10.8, z: -14.8, w: 7.2, h: 8.6, c: '#3b82f6'},
          {x: 0.0, z: -16.6, w: 9.6, h: 9.8, c: '#475569'},
          {x: 10.8, z: -14.8, w: 7.4, h: 8.4, c: '#0f766e'},
        ].map((b, bi) => (
          <group key={bi} position={[b.x, 0, b.z]}>
            <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[b.w, b.h, 4.4]} />
              <NoiseMaterial kind="brick" color={b.c} repeat={[3, 3]} roughness={0.84} />
            </mesh>
            <mesh position={[0, b.h + 0.34, 0]} castShadow receiveShadow>
              <boxGeometry args={[b.w + 0.6, 0.68, 4.9]} />
              <NoiseMaterial
                kind="concrete"
                pbrPack={isBasketball ? undefined : 'snow'}
                color={isBasketball ? '#cbd5e1' : '#ffffff'}
                repeat={[3, 2]}
                roughness={0.75}
              />
            </mesh>
            {[-1.6, 1.6].map((wx, wi) => (
              <mesh key={wi} position={[wx, 4.2, 2.24]}>
                <boxGeometry args={[1.35, 1.75, 0.08]} />
                <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={0.65} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Overhead Banner / Giant Championship Basketball Scoreboard (y = 8.25 on basketball courts so cleanly ABOVE backboard!) */}
        <group position={[0, isBasketball ? 8.35 : 6.35, isBasketball ? -9.6 : -9.2]}>
          {[-3.4, 3.4].map((px, idx) => (
            <mesh key={idx} position={[px, -4.1, 0]} castShadow>
              <cylinderGeometry args={[0.18, 0.22, 8.4, 10]} />
              <NoiseMaterial kind="metal" color="#1e293b" metalness={0.75} roughness={0.35} />
            </mesh>
          ))}
          <mesh castShadow>
            <boxGeometry args={[7.8, 2.35, 0.32]} />
            <NoiseMaterial kind="metal" color="#0f172a" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.18]}>
            <planeGeometry args={[7.4, 2.05]} />
            <meshStandardMaterial map={boardTex} emissive="#0f172a" emissiveIntensity={0.35} roughness={0.3} />
          </mesh>
        </group>
      </group>

      {/* === POP-UP TOWN SNOWBALL ZONE (MAYOR'S GOLDFISH SNOW BIRTHDAY & NEIGHBOR SNOW YARD) === */}
      {mode === 'snow_goldfish_party' && (
        <group>
          <GoldfishBirthdayPedestal position={[0, 0, -4.2]} />
          {[-4.6, 4.6].map((fx, fi) => (
            <group key={fi} position={[fx, 0, -2.6]}>
              <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
                <boxGeometry args={[2.1, 1.1, 0.85]} />
                <NoiseMaterial kind="concrete" pbrPack="snow" color="#e2e8f0" repeat={[2, 1]} roughness={0.78} />
              </mesh>
              {[-0.32, 0, 0.32].map((sx, si) => (
                <mesh key={si} position={[sx, 1.26, 0]} castShadow>
                  <icosahedronGeometry args={[0.2, 1]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.65} />
                </mesh>
              ))}
            </group>
          ))}
          {[-3.0, -1.8, -0.6, 0.6, 1.8, 3.0].map((bx, bi) => (
            <mesh key={bi} position={[bx, 4.95, -6.5]} rotation={[0, 0, Math.PI]}>
              <coneGeometry args={[0.32, 0.65, 4]} />
              <meshStandardMaterial
                color={bi % 3 === 0 ? '#f43f5e' : bi % 3 === 1 ? '#facc15' : '#38bdf8'}
                roughness={0.45}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* === PRO 3D BASKETBALL COURT (PRACTICE, 67-0 CHAMPIONSHIP MATCH & 5 AM GRANDMA BOOTCAMP) === */}
      {isBasketball && (
        <group>
          {/* Hardwood / Painted Outdoor Court Deck */}
          <mesh position={[0, 0.015, -2.2]} receiveShadow>
            <boxGeometry args={[12.8, 0.03, 13.6]} />
            {mode === 'basketball_match_court' ? (
              <NoiseMaterial kind="wood" pbrPack="wood" color="#d99b52" repeat={[6, 6]} roughness={0.36} />
            ) : (
              <NoiseMaterial kind="concrete" color="#1e3a5f" repeat={[8, 8]} roughness={0.68} />
            )}
          </mesh>

          {/* Painted Red Key / Free-Throw Lane */}
          <mesh position={[0, 0.032, -4.5]} receiveShadow>
            <boxGeometry args={[3.8, 0.015, 5.2]} />
            <meshStandardMaterial color={mode === 'basketball_match_court' ? '#dc2626' : '#ea580c'} roughness={0.45} />
          </mesh>

          {/* Crisp White Court Lines (Sidelines, Baseline, Free-Throw Line & 3-Point Arc) */}
          {[
            [0, -7.0, 12.2, 0.14],
            [-6.1, -2.2, 0.14, 13.2],
            [6.1, -2.2, 0.14, 13.2],
            [0, -1.9, 3.9, 0.12],
            [-1.9, -4.45, 0.12, 5.2],
            [1.9, -4.45, 0.12, 5.2],
          ].map(([lx, lz, lw, ld], li) => (
            <mesh key={li} position={[lx, 0.042, lz]}>
              <boxGeometry args={[lw, 0.01, ld]} />
              <meshStandardMaterial color="#ffffff" />
            </mesh>
          ))}

          {/* 3-Point Arc Ring & Free-Throw Circle */}
          <mesh position={[0, 0.044, -5.85]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[5.25, 5.4, 36, 1, 0, Math.PI]} />
            <meshStandardMaterial color="#ffffff" side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.044, -1.9]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.82, 1.94, 28]} />
            <meshStandardMaterial color="#ffffff" side={THREE.DoubleSide} />
          </mesh>

          {/* Pro Glass-Backboard Basketball Hoop at [0, 0, -6.8] (Rim center at [0, 5.45, -5.85]) */}
          <BasketballHoopRig position={[0, 0, -6.8]} />

          {/* Practice & Bootcamp Agility Dribble Cones + Ball Rack */}
          {(mode === 'basketball_practice_court' || mode === 'basketball_bootcamp_dawn') && (
            <group>
              {[-3.6, -1.8, 1.8, 3.6].map((cx, ci) => (
                <mesh key={ci} position={[cx, 0.34, 0.6]} castShadow>
                  <coneGeometry args={[0.24, 0.68, 10]} />
                  <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={0.25} roughness={0.45} />
                </mesh>
              ))}
              {/* Spare Basketballs on Side Rack */}
              <group position={[-5.2, 0, -3.6]}>
                <mesh position={[0, 0.55, 0]} castShadow>
                  <boxGeometry args={[0.85, 1.1, 2.2]} />
                  <NoiseMaterial kind="metal" color="#334155" metalness={0.75} roughness={0.35} />
                </mesh>
                {[-0.65, 0, 0.65].map((bz, bi) => (
                  <SeamedBasketballMesh key={bi} position={[0, 1.38, bz]} scale={0.92} />
                ))}
              </group>
            </group>
          )}
        </group>
      )}
    </group>
  );
};

function evalLeg(
  a: [number, number, number],
  b: [number, number, number],
  u: number,
  arc: number,
): [number, number, number] {
  const t = Math.max(0, Math.min(1, u));
  return [
    THREE.MathUtils.lerp(a[0], b[0], t),
    THREE.MathUtils.lerp(a[1], b[1], t) + Math.sin(t * Math.PI) * arc,
    THREE.MathUtils.lerp(a[2], b[2], t),
  ];
}

function evalSnowballPos(ev: SnowballThrowEvent, p: number): [number, number, number] {
  const arc = ev.arcHeight ?? 0.65;
  if (!ev.via) return evalLeg(ev.from, ev.to, p, arc);
  if (p < 0.5) return evalLeg(ev.from, ev.via, p * 2, arc * 0.6);
  return evalLeg(ev.via, ev.to, (p - 0.5) * 2, arc * 0.55);
}

export const SnowballVolleyVFX: React.FC<{
  events?: SnowballThrowEvent[];
  shotStartFrame: number;
}> = ({events, shotStartFrame}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  if (!events?.length) return null;

  const elapsedSec = (frame - shotStartFrame) / fps;

  return (
    <group name="SnowballVolleyVFX">
      {events.map((ev, idx) => {
        const flight = ev.flightSec ?? (ev.via ? 0.6 : 0.42);
        const rel = elapsedSec - ev.atSec;
        if (rel < 0 || rel > flight + 0.34) return null;

        const inFlight = rel <= flight;
        const p = Math.min(1, rel / Math.max(0.05, flight));
        const pos = evalSnowballPos(ev, p);
        const burstP = !inFlight ? (rel - flight) / 0.34 : 0;

        return (
          <group key={idx}>
            {inFlight && (
              <>
                <mesh position={pos} castShadow>
                  <icosahedronGeometry args={[0.26, 2]} />
                  <meshStandardMaterial color="#ffffff" emissive="#bae6fd" emissiveIntensity={0.45} roughness={0.45} />
                </mesh>
                {[1, 2, 3].map((ti) => {
                  const tp = Math.max(0, p - ti * 0.065);
                  const tPos = evalSnowballPos(ev, tp);
                  return (
                    <mesh key={ti} position={tPos}>
                      <sphereGeometry args={[0.21 - ti * 0.045, 10, 10]} />
                      <meshStandardMaterial
                        color="#e0f2fe"
                        emissive="#7dd3fc"
                        emissiveIntensity={0.35}
                        transparent
                        opacity={0.52 - ti * 0.13}
                      />
                    </mesh>
                  );
                })}
              </>
            )}
            {!inFlight &&
              [0, 1, 2, 3, 4, 5, 6, 7].map((bi) => {
                const ang = (bi / 8) * Math.PI * 2;
                const rad = 0.18 + burstP * 1.15;
                const lift = Math.sin((1 - burstP) * Math.PI * 0.5) * 0.35 - burstP * 0.3;
                return (
                  <mesh
                    key={bi}
                    position={[
                      ev.to[0] + Math.cos(ang) * rad,
                      ev.to[1] + lift + (bi % 2) * 0.18,
                      ev.to[2] + Math.sin(ang) * rad * 0.65,
                    ]}
                  >
                    <icosahedronGeometry args={[Math.max(0.04, 0.22 * (1 - burstP * 0.78)), 1]} />
                    <meshStandardMaterial
                      color="#ffffff"
                      emissive="#e0f2fe"
                      emissiveIntensity={0.5}
                      transparent
                      opacity={Math.max(0, 0.92 * (1 - burstP))}
                    />
                  </mesh>
                );
              })}
          </group>
        );
      })}
    </group>
  );
};

/**
 * Real 3D Basketball Physics Layer:
 * - 'dribble': rhythmic gravity dribble bounce between player's hand & court floor (tracks moveTo!)
 * - 'shot' / 'dunk': gather rise -> high rainbow jump-shot / slam-dunk -> dead-center swish through rim `[0, 5.45, -5.85]` -> drop through net -> court floor bounce!
 */
export const BasketballPlayVFX: React.FC<{
  events?: BasketballPlayEvent[];
  shotStartFrame: number;
  shotDurationSec: number;
}> = ({events, shotStartFrame, shotDurationSec}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  if (!events?.length) return null;

  const t = (frame - shotStartFrame) / fps;

  return (
    <group name="BasketballPlayVFX">
      {events.map((ev, idx) => {
        if (ev.kind === 'dribble') {
          const s0 = ev.startSec ?? 0;
          const s1 = ev.endSec ?? shotDurationSec;
          if (t < s0 || t > s1) return null;
          const base = ev.spot ?? [0, 0.05, 0];
          const dest = ev.moveTo ?? base;
          const walkP = Math.max(0, Math.min(1, t / Math.max(0.1, shotDurationSec)));
          const px = THREE.MathUtils.lerp(base[0], dest[0], walkP);
          const pz = THREE.MathUtils.lerp(base[2], dest[2], walkP);
          const hz = ev.hz ?? 1.56; // matches basketball_dribble 0.64s cycle!
          const bounce = Math.abs(Math.cos((t - s0) * Math.PI * hz));
          const by = 0.38 + Math.pow(bounce, 0.72) * 1.95;
          const crossoverX = Math.sin((t - s0) * Math.PI * hz * 0.5) * 0.32;
          return (
            <SeamedBasketballMesh
              key={idx}
              position={[px + 0.38 + crossoverX, by, pz + 0.52]}
              spin={t * 7.5}
            />
          );
        }

        // 'shot' or 'dunk'
        const relSec = ev.releaseSec ?? (ev.kind === 'dunk' ? 0.48 : 0.46);
        const flight = ev.flightSec ?? (ev.kind === 'dunk' ? 0.22 : 0.62);
        const from = ev.from ?? [0, 4.3, -0.8];
        const rim = ev.rim ?? [0, 5.45, -5.85];
        const arc = ev.arcHeight ?? (ev.kind === 'dunk' ? 0.55 : 2.15);

        let pos: [number, number, number];
        let swishAlpha = 0;

        if (t < relSec) {
          // Ball rises cleanly in shooter's hands during gather & jump!
          const gp = Math.max(0, Math.min(1, t / Math.max(0.08, relSec)));
          pos = [from[0], THREE.MathUtils.lerp(from[1] - 1.35, from[1], gp), from[2]];
        } else if (t <= relSec + flight) {
          // Parabolic rainbow arc straight into the center of the orange rim!
          const fp = (t - relSec) / Math.max(0.05, flight);
          pos = evalLeg(from, rim, fp, arc);
          if (fp > 0.85) swishAlpha = (fp - 0.85) / 0.15;
        } else {
          // Post-rim swish: drops vertically through the white net -> bounces on the court floor!
          const post = t - (relSec + flight);
          if (post > 1.15) return null;
          if (post < 0.22) {
            const np = post / 0.22;
            pos = [rim[0], THREE.MathUtils.lerp(rim[1], rim[1] - 1.05, np), rim[2]];
            swishAlpha = 1 - np;
          } else {
            const bt = post - 0.22;
            const dropY = Math.max(0.38, 4.4 - 9.8 * bt * bt);
            const bounceY =
              dropY <= 0.385 ? 0.38 + Math.abs(Math.sin((bt - 0.64) * 7.5)) * Math.exp(-(bt - 0.64) * 2.5) * 1.1 : dropY;
            pos = [rim[0] + bt * 0.35, bounceY, rim[2] + bt * 0.75];
          }
        }

        return (
          <group key={idx}>
            <SeamedBasketballMesh position={pos} spin={-t * 10} />
            {swishAlpha > 0 && (
              <mesh position={[rim[0], rim[1] - 0.15, rim[2]]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.56 + (1 - swishAlpha) * 0.32, 0.04, 10, 24]} />
                <meshStandardMaterial
                  color="#fde047"
                  emissive="#facc15"
                  emissiveIntensity={2.4 * swishAlpha}
                  transparent
                  opacity={0.85 * swishAlpha}
                />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
};

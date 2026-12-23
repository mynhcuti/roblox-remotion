import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame} from 'remotion';
import {RobloxSkybox, type SkyMode} from '../components/RobloxSkybox';
import {NoiseMaterial} from '../materials/robloxMaterials';

export type TownMood = 'day' | 'night' | 'warning' | 'alert' | 'golden';

function makeBillboardTexture(
  title: string,
  subtitle: string,
  alertMode: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = alertMode ? '#7f1111' : '#10182b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = alertMode ? '#ff3b3b' : '#ffd43b';
  ctx.lineWidth = 18;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  ctx.beginPath();
  ctx.arc(145, 192, 84, 0, Math.PI * 2);
  ctx.fillStyle = alertMode ? '#ff5252' : '#ffd43b';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#111111';
  ctx.stroke();

  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.arc(118, 170, 12, 0, Math.PI * 2);
  ctx.arc(172, 170, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  if (alertMode) {
    ctx.arc(145, 240, 36, Math.PI * 1.15, Math.PI * 1.85);
  } else {
    ctx.arc(145, 196, 44, Math.PI * 0.12, Math.PI * 0.88);
  }
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = alertMode ? '#ffdf6b' : '#ffd43b';
  ctx.font = '900 72px "Segoe UI", Arial, sans-serif';
  ctx.fillText(title, 260, 155);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 60px "Segoe UI", Arial, sans-serif';
  ctx.fillText(subtitle, 260, 245);

  ctx.fillStyle = alertMode ? '#ff8a8a' : '#74c0fc';
  ctx.font = '700 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText(
    alertMode ? 'VIOLATION DETECTED — ARREST IMMEDIATELY' : 'ENFORCED BY THE SMILE POLICE',
    260,
    315,
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeClockTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff9e6';
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#2b2d42';
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90);
    ctx.lineTo(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106);
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128, 56);
  ctx.stroke();
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(182, 148);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTexture(label: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = fg;
  ctx.font = '900 62px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const BlockyTree: React.FC<{position: [number, number, number]; scale?: number}> = ({
  position,
  scale = 1,
}) => (
  <group position={position} scale={scale}>
    <mesh position={[0, 1.5, 0]} castShadow receiveShadow>
      <boxGeometry args={[0.75, 3.0, 0.75]} />
      <NoiseMaterial kind="bark" color="#755240" repeat={[1, 2]} bumpScale={0.14} roughness={0.92} />
    </mesh>
    <mesh position={[0, 3.6, 0]} castShadow receiveShadow>
      <boxGeometry args={[2.8, 1.9, 2.8]} />
      <NoiseMaterial kind="foliage" color="#388e3c" repeat={[2, 2]} bumpScale={0.16} roughness={0.86} />
    </mesh>
    <mesh position={[0, 4.9, 0]} castShadow receiveShadow>
      <boxGeometry args={[2.1, 1.3, 2.1]} />
      <NoiseMaterial kind="foliage" color="#4caf50" repeat={[2, 1]} bumpScale={0.14} roughness={0.86} />
    </mesh>
    <mesh position={[0, 5.8, 0]} castShadow>
      <boxGeometry args={[1.2, 0.8, 1.2]} />
      <NoiseMaterial kind="foliage" color="#66bb6a" repeat={[1, 1]} bumpScale={0.12} roughness={0.86} />
    </mesh>
  </group>
);

const StreetLamp: React.FC<{
  position: [number, number, number];
  rotY?: number;
  isNight?: boolean;
}> = ({position, rotY = 0, isNight = false}) => (
  <group position={position} rotation={[0, rotY, 0]}>
    <mesh position={[0, 2.8, 0]} castShadow>
      <cylinderGeometry args={[0.11, 0.16, 5.6, 8]} />
      <NoiseMaterial kind="metal" color="#2b303a" repeat={[1, 4]} metalness={0.55} roughness={0.45} />
    </mesh>
    <mesh position={[0.55, 5.45, 0]} castShadow>
      <boxGeometry args={[1.2, 0.14, 0.14]} />
      <NoiseMaterial kind="metal" color="#2b303a" metalness={0.55} roughness={0.45} />
    </mesh>
    <mesh position={[1.05, 5.15, 0]}>
      <boxGeometry args={[0.42, 0.45, 0.42]} />
      <meshStandardMaterial
        color="#fff6d6"
        emissive="#ffd56b"
        emissiveIntensity={isNight ? 2.2 : 0.6}
        roughness={0.25}
      />
    </mesh>
    {isNight && (
      <pointLight position={[1.05, 4.7, 0]} color="#ffda85" intensity={10} distance={14} />
    )}
  </group>
);

const RobloxHouse: React.FC<{
  position: [number, number, number];
  rotY?: number;
  wallColor: string;
  roofColor: string;
  wallKind?: 'brick' | 'wood' | 'stucco';
  width?: number;
  height?: number;
  depth?: number;
  signLabel?: string;
  signBg?: string;
  signFg?: string;
  isNight?: boolean;
}> = ({
  position,
  rotY = 0,
  wallColor,
  roofColor,
  wallKind = 'brick',
  width = 7,
  height = 5.4,
  depth = 6.5,
  signLabel,
  signBg = '#1e293b',
  signFg = '#ffffff',
  isNight = false,
}) => {
  const signTex = useMemo(
    () => (signLabel ? makeSignTexture(signLabel, signBg, signFg) : null),
    [signLabel, signBg, signFg],
  );
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <NoiseMaterial kind={wallKind} color={wallColor} repeat={[3, 2]} bumpScale={0.11} roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.25, 0]} receiveShadow>
        <boxGeometry args={[width + 0.3, 0.5, depth + 0.3]} />
        <NoiseMaterial kind="concrete" color="#9aa3b2" repeat={[3, 1]} bumpScale={0.09} roughness={0.9} />
      </mesh>
      <mesh position={[0, height + 0.4, 0]} castShadow>
        <boxGeometry args={[width + 0.8, 0.75, depth + 0.8]} />
        <NoiseMaterial kind="roof" color={roofColor} repeat={[3, 3]} bumpScale={0.12} roughness={0.78} />
      </mesh>
      <mesh position={[0, height + 1.15, 0]} castShadow>
        <boxGeometry args={[width - 0.8, 0.9, depth - 0.8]} />
        <NoiseMaterial kind="roof" color={roofColor} repeat={[2, 2]} bumpScale={0.12} roughness={0.78} />
      </mesh>
      <mesh position={[0, 1.45, depth / 2 + 0.05]}>
        <boxGeometry args={[1.4, 2.5, 0.14]} />
        <NoiseMaterial kind="wood" color="#6e4628" repeat={[1, 2]} bumpScale={0.09} roughness={0.8} />
      </mesh>
      {[-width * 0.28, width * 0.28].map((wx, idx) => (
        <group key={idx} position={[wx, height * 0.56, depth / 2 + 0.06]}>
          <mesh>
            <boxGeometry args={[1.5, 1.5, 0.1]} />
            <NoiseMaterial kind="wood" color="#ffffff" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0, 0.04]}>
            <boxGeometry args={[1.25, 1.25, 0.08]} />
            <meshStandardMaterial
              color={isNight ? '#ffe082' : '#74c0fc'}
              emissive={isNight ? '#ffca28' : '#4dabf7'}
              emissiveIntensity={isNight ? 1.4 : 0.22}
              roughness={0.2}
            />
          </mesh>
        </group>
      ))}
      {signTex && (
        <mesh position={[0, height - 0.4, depth / 2 + 0.2]}>
          <planeGeometry args={[width * 0.78, 1.15]} />
          <meshBasicMaterial map={signTex} />
        </mesh>
      )}
    </group>
  );
};

export interface RobloxTownProps {
  mood?: TownMood;
  /** Optional custom City Hall billboard text for other stories */
  billboardTitle?: string;
  billboardSubtitle?: string;
  showLawBillboard?: boolean;
  /** Hide all text signs/billboards for clean text-free showcase stills */
  hideSigns?: boolean;
  plaza?: boolean;
}

export const RobloxTown: React.FC<RobloxTownProps> = ({
  mood = 'day',
  billboardTitle = 'LAW #1: SMILE!',
  billboardSubtitle = 'NEVER STOP SMILING',
  showLawBillboard = true,
  hideSigns = false,
  plaza = false,
}) => {
  const frame = useCurrentFrame();
  const isNight = mood === 'night' || mood === 'alert';
  const alertFlash = mood === 'alert' && Math.floor(frame / 4) % 2 === 0;

  const skyMode: SkyMode =
    mood === 'night'
      ? 'night'
      : mood === 'alert'
        ? 'alert'
        : mood === 'golden'
          ? 'sunset'
          : 'day';

  const billboardDay = useMemo(
    () => makeBillboardTexture(billboardTitle, billboardSubtitle, false),
    [billboardTitle, billboardSubtitle],
  );
  const billboardAlert = useMemo(
    () => makeBillboardTexture('🚨 FROWN ALERT!', 'SMILE POLICE DEPLOYED', true),
    [],
  );
  const clockTex = useMemo(() => makeClockTexture(), []);
  const hospitalSign = useMemo(() => makeSignTexture('TOWN HOSPITAL', '#ffffff', '#e03131'), []);
  const policeSign = useMemo(() => makeSignTexture('SMILE POLICE', '#183153', '#ffd43b'), []);

  return (
    <group>
      {/* 360° Painted Cloud Skybox (Day / Night / Sunset / Alert) + Lighting */}
      <RobloxSkybox mode={skyMode} />

      {/* Textured Roblox Grass Baseplate */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[140, 140]} />
        <NoiseMaterial kind="grass" color="#5ca84f" repeat={[28, 28]} bumpScale={0.14} roughness={0.94} />
      </mesh>

      {/* Gritty Asphalt Main Street */}
      <mesh position={[0, -0.01, 0]} receiveShadow>
        <boxGeometry args={[90, 0.08, 7.6]} />
        <NoiseMaterial kind="asphalt" color="#3b404c" repeat={[22, 2]} bumpScale={0.15} roughness={0.92} />
      </mesh>
      {[-30, -24, -18, -12, -6, 6, 12, 18, 24, 30].map((rx) => (
        <mesh key={rx} position={[rx, 0.04, 0]}>
          <boxGeometry args={[3.2, 0.02, 0.28]} />
          <NoiseMaterial kind="stucco" color="#ffd43b" repeat={[2, 1]} bumpScale={0.04} roughness={0.75} />
        </mesh>
      ))}
      {[-2.4, -1.2, 0, 1.2, 2.4].map((cz) => (
        <mesh key={cz} position={[0, 0.04, cz]}>
          <boxGeometry args={[3.6, 0.02, 0.55]} />
          <NoiseMaterial kind="stucco" color="#f1f5f9" repeat={[2, 1]} bumpScale={0.04} roughness={0.82} />
        </mesh>
      ))}

      {/* Concrete Tiled Sidewalks */}
      <mesh position={[0, 0.08, -6.2]} receiveShadow>
        <boxGeometry args={[90, 0.22, 4.8]} />
        <NoiseMaterial kind="concrete" color="#d4dbe5" repeat={[24, 2]} bumpScale={0.1} roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.08, 6.2]} receiveShadow>
        <boxGeometry args={[90, 0.22, 4.8]} />
        <NoiseMaterial kind="concrete" color="#d4dbe5" repeat={[24, 2]} bumpScale={0.1} roughness={0.88} />
      </mesh>

      {/* ==================== GRAND CITY HALL ==================== */}
      {plaza && (
        <mesh position={[0, .08, -15.3]} receiveShadow>
          <boxGeometry args={[90,.22,13.4]} />
          <NoiseMaterial kind="concrete" color="#c9cfd6" repeat={[24,6]} bumpScale={.08} roughness={.88}/>
        </mesh>
      )}
      <group position={[0, 0, plaza ? -29 : -15]}>
        <mesh position={[0, 0.3, 5.2]} receiveShadow castShadow>
          <boxGeometry args={[15, 0.6, 3.6]} />
          <NoiseMaterial kind="concrete" color="#dce2ec" repeat={[5, 2]} bumpScale={0.09} roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.75, 4.3]} receiveShadow castShadow>
          <boxGeometry args={[13.5, 0.5, 2.4]} />
          <NoiseMaterial kind="concrete" color="#e5ebf3" repeat={[4, 1]} bumpScale={0.08} roughness={0.85} />
        </mesh>
        <mesh position={[0, 5.0, 0]} castShadow receiveShadow>
          <boxGeometry args={[15, 9.2, 7.6]} />
          <NoiseMaterial kind="stucco" color="#f3ead8" repeat={[4, 2]} bumpScale={0.1} roughness={0.82} />
        </mesh>
        {[-5.2, -2.2, 2.2, 5.2].map((cx) => (
          <mesh key={cx} position={[cx, 4.8, 4.1]} castShadow>
            <cylinderGeometry args={[0.45, 0.52, 8.0, 12]} />
            <NoiseMaterial kind="stucco" color="#ffffff" repeat={[1, 4]} bumpScale={0.07} roughness={0.68} />
          </mesh>
        ))}
        <mesh position={[0, 9.9, 0.4]} castShadow>
          <boxGeometry args={[16.2, 0.9, 9.2]} />
          <NoiseMaterial kind="roof" color="#3c4a6b" repeat={[5, 3]} bumpScale={0.11} roughness={0.72} />
        </mesh>
        <mesh position={[0, 12.6, 0]} castShadow>
          <boxGeometry args={[4.6, 4.8, 4.6]} />
          <NoiseMaterial kind="stucco" color="#efe5d1" repeat={[2, 2]} bumpScale={0.09} roughness={0.82} />
        </mesh>
        <mesh position={[0, 12.7, 2.34]}>
          <planeGeometry args={[2.6, 2.6]} />
          <meshBasicMaterial map={clockTex} />
        </mesh>
        <mesh position={[0, 15.6, 0]} castShadow>
          <cylinderGeometry args={[1.4, 2.5, 1.8, 12]} />
          <NoiseMaterial kind="metal" color="#d9a441" repeat={[2, 1]} metalness={0.45} roughness={0.4} />
        </mesh>
        <mesh position={[0, 2.8, 3.85]}>
          <boxGeometry args={[2.8, 4.2, 0.2]} />
          <NoiseMaterial kind="wood" color="#4a2f1d" repeat={[1, 2]} bumpScale={0.1} roughness={0.82} />
        </mesh>
        {showLawBillboard && !hideSigns && (
          <group position={[0, 7.4, 4.65]}>
            <mesh castShadow>
              <boxGeometry args={[11.4, 4.3, 0.35]} />
              <NoiseMaterial kind="metal" color="#1f2430" metalness={0.5} roughness={0.45} />
            </mesh>
            <mesh position={[0, 0, 0.2]}>
              <planeGeometry args={[10.8, 4.0]} />
              <meshBasicMaterial map={alertFlash ? billboardAlert : billboardDay} />
            </mesh>
          </group>
        )}
      </group>

      {/* ==================== TOWN HOSPITAL ==================== */}
      <group position={[-15.5, 0, -13.5]}>
        <mesh position={[0, 4.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[10, 8.4, 7.2]} />
          <NoiseMaterial kind="stucco" color="#f5f8fc" repeat={[3, 2]} bumpScale={0.08} roughness={0.8} />
        </mesh>
        <mesh position={[0, 8.65, 0]} castShadow>
          <boxGeometry args={[10.6, 0.6, 7.8]} />
          <NoiseMaterial kind="roof" color="#3b82f6" repeat={[3, 2]} bumpScale={0.1} roughness={0.72} />
        </mesh>
        <mesh position={[0, 6.2, 3.72]}>
          <boxGeometry args={[2.4, 0.72, 0.2]} />
          <meshStandardMaterial color="#e03131" emissive="#e03131" emissiveIntensity={isNight ? 0.9 : 0.25} />
        </mesh>
        <mesh position={[0, 6.2, 3.72]}>
          <boxGeometry args={[0.72, 2.4, 0.2]} />
          <meshStandardMaterial color="#e03131" emissive="#e03131" emissiveIntensity={isNight ? 0.9 : 0.25} />
        </mesh>
        {!hideSigns && (
          <mesh position={[0, 3.9, 3.7]}>
            <planeGeometry args={[6.4, 1.35]} />
            <meshBasicMaterial map={hospitalSign} />
          </mesh>
        )}
        <mesh position={[0, 1.4, 3.65]}>
          <boxGeometry args={[2.2, 2.8, 0.14]} />
          <meshStandardMaterial
            color={isNight ? '#bfe3ff' : '#74c0fc'}
            emissive="#74c0fc"
            emissiveIntensity={isNight ? 0.8 : 0.15}
            roughness={0.2}
          />
        </mesh>
      </group>

      {/* ==================== SMILE POLICE HQ ==================== */}
      <group position={[15.5, 0, -13.5]}>
        <mesh position={[0, 4.0, 0]} castShadow receiveShadow>
          <boxGeometry args={[10, 8.0, 7.2]} />
          <NoiseMaterial kind="brick" color="#304e7d" repeat={[3, 2]} bumpScale={0.11} roughness={0.82} />
        </mesh>
        <mesh position={[0, 8.25, 0]} castShadow>
          <boxGeometry args={[10.6, 0.6, 7.8]} />
          <NoiseMaterial kind="roof" color="#182b49" repeat={[3, 2]} bumpScale={0.1} roughness={0.72} />
        </mesh>
        <mesh position={[-1.8, 8.9, 2.6]}>
          <cylinderGeometry args={[0.5, 0.55, 0.7, 10]} />
          <meshStandardMaterial
            color="#ff3333"
            emissive="#ff2222"
            emissiveIntensity={alertFlash ? 2.8 : isNight ? 0.9 : 0.4}
          />
        </mesh>
        <mesh position={[1.8, 8.9, 2.6]}>
          <cylinderGeometry args={[0.5, 0.55, 0.7, 10]} />
          <meshStandardMaterial
            color="#3388ff"
            emissive="#2266ff"
            emissiveIntensity={!alertFlash && mood === 'alert' ? 2.8 : isNight ? 0.9 : 0.4}
          />
        </mesh>
        {!hideSigns && (
          <mesh position={[0, 5.4, 3.7]}>
            <planeGeometry args={[6.6, 1.4]} />
            <meshBasicMaterial map={policeSign} />
          </mesh>
        )}
        <mesh position={[0, 1.4, 3.65]}>
          <boxGeometry args={[2.2, 2.8, 0.14]} />
          <NoiseMaterial kind="metal" color="#1e293b" metalness={0.5} roughness={0.4} />
        </mesh>
      </group>

      {/* ==================== SOUTH SIDE HOUSES & SCHOOL ==================== */}
      <RobloxHouse
        position={[-14.5, 0, 13.5]}
        rotY={Math.PI}
        wallColor="#f4a261"
        roofColor="#b5442e"
        wallKind="brick"
        signLabel={hideSigns ? undefined : 'SCHOOL'}
        signBg="#ffd43b"
        signFg="#1e293b"
        isNight={isNight}
      />
      <RobloxHouse
        position={[-4.5, 0, 13.5]}
        rotY={Math.PI}
        wallColor="#e76f51"
        roofColor="#4a3728"
        wallKind="wood"
        isNight={isNight}
      />
      <RobloxHouse
        position={[5.5, 0, 13.5]}
        rotY={Math.PI}
        wallColor="#81b29a"
        roofColor="#2f5241"
        wallKind="brick"
        isNight={isNight}
      />
      <RobloxHouse
        position={[15.5, 0, 13.5]}
        rotY={Math.PI}
        wallColor="#f2cc8f"
        roofColor="#8d493a"
        wallKind="stucco"
        signLabel={hideSigns ? undefined : 'BAKERY'}
        signBg="#ff85a2"
        signFg="#ffffff"
        isNight={isNight}
      />

      {/* ==================== TREES & STREET LAMPS ==================== */}
      <BlockyTree position={[-9.2, 0, -7.8]} scale={1.05} />
      <BlockyTree position={[9.2, 0, -7.8]} scale={1.05} />
      <BlockyTree position={[-22.5, 0, -7.5]} scale={1.2} />
      <BlockyTree position={[22.5, 0, -7.5]} scale={1.15} />
      <BlockyTree position={[-10.2, 0, 8.8]} scale={0.95} />
      <BlockyTree position={[10.8, 0, 8.8]} scale={0.95} />

      <StreetLamp position={[-8.8, 0, -8.8]} rotY={-Math.PI / 2} isNight={isNight} />
      <StreetLamp position={[8.8, 0, -8.8]} rotY={-Math.PI / 2} isNight={isNight} />
      <StreetLamp position={[-19.5, 0, -8.8]} rotY={-Math.PI / 2} isNight={isNight} />
      <StreetLamp position={[19.5, 0, -8.8]} rotY={-Math.PI / 2} isNight={isNight} />
      <StreetLamp position={[-8.8, 0, 8.8]} rotY={Math.PI / 2} isNight={isNight} />
      <StreetLamp position={[8.8, 0, 8.8]} rotY={Math.PI / 2} isNight={isNight} />
    </group>
  );
};

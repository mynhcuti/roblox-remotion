import React, {useMemo} from 'react';
import * as THREE from 'three';
import {NoiseMaterial} from '../materials/robloxMaterials';

export const CLASSROOM_ANCHORS = {
  desk_left: [-2.25, 0, 1.65] as [number, number, number],
  desk_right: [2.25, 0, 1.65] as [number, number, number],
  desk_back_left: [-2.25, 0, 5.45] as [number, number, number],
  desk_back_right: [2.25, 0, 5.45] as [number, number, number],
  front_board: [0, 0, -5.6] as [number, number, number],
  aisle: [0, 0, 3.4] as [number, number, number],
};

function makeChalkboardTexture(title: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b4332';
  ctx.fillRect(0, 0, c.width, c.height);
  // Subtle chalk smudge clouds
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.arc(120 + i * 75, 160 + (i % 3) * 90, 80, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 128);
  ctx.lineTo(960, 128);
  ctx.stroke();

  ctx.fillStyle = 'rgba(248,250,252,0.88)';
  ctx.font = 'bold 46px "Comic Sans MS", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title || 'TODAY LESSON', 512, 92);

  ctx.font = '32px "Comic Sans MS", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(248,250,252,0.72)';
  ctx.fillText('1. Follow the rules', 90, 210);
  ctx.fillText('2. Never look back', 90, 275);
  ctx.fillText('3. Keep your seat', 90, 340);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const StudentDeskUnit: React.FC<{position: [number, number, number]}> = ({position}) => (
  <group position={position}>
    {/* Desk surface */}
    <mesh position={[0, 2.38, -0.95]} castShadow receiveShadow>
      <boxGeometry args={[2.8, 0.16, 1.55]} />
      <NoiseMaterial kind="wood" color="#c48a52" repeat={[2, 1]} roughness={0.76} />
    </mesh>
    {/* Desk metal legs */}
    {[
      [-1.22, 1.16, -1.6],
      [1.22, 1.16, -1.6],
      [-1.22, 1.16, -0.32],
      [1.22, 1.16, -0.32],
    ].map((p, i) => (
      <mesh key={i} position={p as [number, number, number]} castShadow>
        <boxGeometry args={[0.14, 2.32, 0.14]} />
        <NoiseMaterial kind="metal" color="#475569" roughness={0.45} metalness={0.45} />
      </mesh>
    ))}
    {/* Open notebook + pencil */}
    <mesh position={[-0.35, 2.5, -0.9]} rotation={[0, 0.12, 0]} castShadow>
      <boxGeometry args={[0.78, 0.06, 0.56]} />
      <meshStandardMaterial color="#f8fafc" roughness={0.85} />
    </mesh>
    {/* Chair seat + backrest */}
    <mesh position={[0, 1.38, 0.25]} castShadow receiveShadow>
      <boxGeometry args={[1.55, 0.14, 1.35]} />
      <NoiseMaterial kind="wood" color="#9e6738" roughness={0.82} />
    </mesh>
    <mesh position={[0, 2.35, 0.88]} castShadow>
      <boxGeometry args={[1.55, 1.35, 0.14]} />
      <NoiseMaterial kind="wood" color="#9e6738" roughness={0.82} />
    </mesh>
    {[
      [-0.65, 0.68, -0.3],
      [0.65, 0.68, -0.3],
      [-0.65, 0.68, 0.8],
      [0.65, 0.68, 0.8],
    ].map((p, i) => (
      <mesh key={i} position={p as [number, number, number]} castShadow>
        <boxGeometry args={[0.12, 1.36, 0.12]} />
        <NoiseMaterial kind="metal" color="#334155" roughness={0.45} metalness={0.45} />
      </mesh>
    ))}
  </group>
);

export interface ClassroomSetProps {
  boardTitle?: string;
  nightMode?: boolean;
}

/**
 * Modular Roblox School Classroom set inspired by Rô Tới Chơi school scenes.
 * Includes chalkboard, green metal lockers, sun-lit windows, ceiling lamps, and 4 student desks.
 */
export const ClassroomSet: React.FC<ClassroomSetProps> = ({
  boardTitle = 'CLASS 4B',
  nightMode = false,
}) => {
  const boardTex = useMemo(() => makeChalkboardTexture(boardTitle), [boardTitle]);

  return (
    <group>
      <color attach="background" args={[nightMode ? '#141d2e' : '#b7d8f0']} />
      <fog attach="fog" args={[nightMode ? '#141d2e' : '#dbe7f0', 22, 65]} />

      {/* Balanced interior classroom lighting */}
      <ambientLight intensity={nightMode ? 0.26 : 0.44} color={nightMode ? '#93b4e8' : '#fffaf0'} />
      <hemisphereLight args={[nightMode ? '#526f9e' : '#f1f5f9', '#6b5340', nightMode ? 0.35 : 0.48]} />
      <directionalLight
        position={[11, 14, 6]}
        intensity={nightMode ? 0.65 : 1.35}
        color={nightMode ? '#9ec5ff' : '#fff4d8'}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <pointLight position={[-3, 8.6, 0]} color={nightMode ? '#c8e0ff' : '#fff8e7'} intensity={nightMode ? 12 : 22} distance={24} />
      <pointLight position={[3, 8.6, 4]} color={nightMode ? '#c8e0ff' : '#fff8e7'} intensity={nightMode ? 12 : 22} distance={24} />

      {/* Wooden floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1]} receiveShadow>
        <planeGeometry args={[24, 24]} />
        <NoiseMaterial kind="wood" color="#9f7349" repeat={[8, 8]} bumpScale={0.06} roughness={0.8} />
      </mesh>

      {/* Ceiling with fluorescent strips */}
      <mesh position={[0, 10.2, 1]}>
        <boxGeometry args={[24, 0.3, 24]} />
        <NoiseMaterial kind="stucco" color="#e2e8f0" repeat={[4, 4]} roughness={0.92} />
      </mesh>
      {[-3.5, 3.5].map((x, idx) => (
        <mesh key={idx} position={[x, 9.95, 1.5]}>
          <boxGeometry args={[0.6, 0.14, 8.5]} />
          <meshStandardMaterial color="#ffffff" emissive="#f8fafc" emissiveIntensity={nightMode ? 0.9 : 1.6} />
        </mesh>
      ))}

      {/* Front Wall + Chalkboard */}
      <mesh position={[0, 5.1, -8.8]} receiveShadow>
        <boxGeometry args={[24, 10.2, 0.5]} />
        <NoiseMaterial kind="stucco" color="#ece4d4" repeat={[6, 3]} roughness={0.9} />
      </mesh>
      {/* Chalkboard frame & board */}
      <mesh position={[0, 5.1, -8.46]} castShadow receiveShadow>
        <boxGeometry args={[9.4, 4.3, 0.18]} />
        <NoiseMaterial kind="wood" color="#6b4423" roughness={0.82} />
      </mesh>
      <mesh position={[0, 5.1, -8.35]}>
        <planeGeometry args={[8.8, 3.8]} />
        <meshStandardMaterial map={boardTex} roughness={0.78} />
      </mesh>
      {/* Teacher's podium */}
      <mesh position={[-5.4, 1.5, -6.3]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 2.5, 1.7]} />
        <NoiseMaterial kind="wood" color="#7c4d28" repeat={[2, 1]} roughness={0.82} />
      </mesh>

      {/* Back Wall (pushed to z=14.2 so portrait wide cameras never clip into it) */}
      <mesh position={[0, 5.1, 14.2]} receiveShadow>
        <boxGeometry args={[24, 10.2, 0.5]} />
        <NoiseMaterial kind="stucco" color="#e5dccb" repeat={[6, 3]} roughness={0.9} />
      </mesh>

      {/* Left Wall + Row of Classic Roblox Green Lockers */}
      <mesh position={[-10.2, 5.1, 1]} receiveShadow>
        <boxGeometry args={[0.5, 10.2, 24]} />
        <NoiseMaterial kind="stucco" color="#e8dfd0" repeat={[6, 3]} roughness={0.9} />
      </mesh>
      {[-4.5, -2.5, -0.5, 1.5, 3.5, 5.5].map((z, i) => (
        <group key={i} position={[-9.2, 3.2, z]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.3, 6.4, 1.85]} />
            <NoiseMaterial kind="metal" color="#2d6a4f" roughness={0.5} metalness={0.35} />
          </mesh>
          <mesh position={[0.68, 0.3, 0.52]}>
            <boxGeometry args={[0.08, 0.55, 0.14]} />
            <NoiseMaterial kind="metal" color="#cbd5e1" roughness={0.3} metalness={0.7} />
          </mesh>
        </group>
      ))}

      {/* Right Wall + Tall Bright Windows */}
      <mesh position={[10.2, 1.4, 1]} receiveShadow>
        <boxGeometry args={[0.5, 2.8, 24]} />
        <NoiseMaterial kind="stucco" color="#e8dfd0" repeat={[6, 1]} roughness={0.9} />
      </mesh>
      <mesh position={[10.2, 8.8, 1]} receiveShadow>
        <boxGeometry args={[0.5, 2.8, 24]} />
        <NoiseMaterial kind="stucco" color="#e8dfd0" repeat={[6, 1]} roughness={0.9} />
      </mesh>
      {[-6.5, -1.5, 3.5, 8.5].map((z, i) => (
        <mesh key={i} position={[10.2, 5.1, z]} receiveShadow>
          <boxGeometry args={[0.55, 4.7, 1.2]} />
          <NoiseMaterial kind="stucco" color="#dfd6c5" roughness={0.9} />
        </mesh>
      ))}
      {[-4.0, 1.0, 6.0].map((z, i) => (
        <mesh key={i} position={[10.15, 5.1, z]}>
          <boxGeometry args={[0.12, 4.5, 3.8]} />
          <meshStandardMaterial
            color={nightMode ? '#1e3a5f' : '#bae6fd'}
            emissive={nightMode ? '#1e3a5f' : '#e0f2fe'}
            emissiveIntensity={nightMode ? 0.5 : 0.9}
            roughness={0.1}
          />
        </mesh>
      ))}

      {/* 4 Student Desks & Chairs matching CLASSROOM_ANCHORS */}
      <StudentDeskUnit position={CLASSROOM_ANCHORS.desk_left} />
      <StudentDeskUnit position={CLASSROOM_ANCHORS.desk_right} />
      <StudentDeskUnit position={CLASSROOM_ANCHORS.desk_back_left} />
      <StudentDeskUnit position={CLASSROOM_ANCHORS.desk_back_right} />
    </group>
  );
};

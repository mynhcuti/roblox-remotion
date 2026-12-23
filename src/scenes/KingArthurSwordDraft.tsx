import React, {useLayoutEffect} from 'react';
import {AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {CastCharacter} from '../components/CastCharacter';
import {samplePerformance, type MotionCue} from '../animation/acting';
import {RobloxTown} from '../scene/RobloxTown';
import {NoiseMaterial} from '../materials/robloxMaterials';
import {cinematicEase, impactShake2D} from '../animation/gsapEasing';

export const KING_ARTHUR_DRAFT_DURATION = 450;
const avatar = {
  kind: 'imported' as const,
  name: 'Arthur',
  jobId: 'mf-craft-1797090608199-ee1e01',
  glbPath: 'assets/imported-avatars/mf-craft-1797090608199-ee1e01/model.glb',
};
const cues: MotionCue[] = [
  {frame: 0, pose: 'walk', face: 'happy', gaze: -0.09},
  {frame: 26, pose: 'glance_turn', face: 'focused', gaze: 0.19},
  {frame: 44, pose: 'wave', face: 'happy', gaze: -0.13},
  {frame: 75, pose: 'charge_up', clipId: 'sword_dance', face: 'focused'},
  {frame: 153, pose: 'hesitate', face: 'shocked', gaze: 0.28},
  {frame: 180, pose: 'glance_turn', face: 'scared', gaze: -0.3},
  {frame: 206, pose: 'point', face: 'angry', gaze: -0.22},
  {frame: 232, pose: 'charge_up', face: 'focused', pitch: 0.15},
  {frame: 250, pose: 'jump_cheer', clipId: 'backflip', face: 'focused'},
  {frame: 302, pose: 'charge_up', clipId: 'power_burst', face: 'angry'},
  {frame: 356, pose: 'hesitate', face: 'focused', pitch: 0.09},
  {frame: 370, pose: 'jump_cheer', clipId: 'victory_jump', face: 'happy'},
  {frame: 409, pose: 'wave', face: 'happy', gaze: 0.13},
];

interface ShotCam {
  start: number;
  end: number;
  camStart: [number, number, number];
  camEnd: [number, number, number];
  lookStart: [number, number, number];
  lookEnd: [number, number, number];
  fov: number;
  shakeAmp?: number;
  orbit?: {
    center: [number, number, number];
    radius: number;
    heightStart: number;
    heightEnd: number;
    angleStart: number;
    angleEnd: number;
  };
}

const SHOTS: ShotCam[] = [
  {
    start: 0,
    end: 75,
    camStart: [-2.6, 5.8, 5.2],
    camEnd: [0.4, 4.4, 2.8],
    lookStart: [0, 3.0, -5.6],
    lookEnd: [0, 3.3, -5.6],
    fov: 56,
  },
  {
    start: 75,
    end: 195,
    camStart: [0, 4.0, 2.2],
    camEnd: [0, 4.0, 2.2],
    lookStart: [0, 3.1, -5.6],
    lookEnd: [0, 3.2, -5.6],
    fov: 61,
    shakeAmp: 0.035,
    orbit: {
      center: [0, 3.1, -5.6],
      radius: 11.6,
      heightStart: 5.0,
      heightEnd: 4.0,
      angleStart: -0.35,
      angleEnd: 0.95,
    },
  },
  {
    start: 195,
    end: 302,
    camStart: [3.2, 2.8, 1.4],
    camEnd: [-2.8, 3.6, 2.2],
    lookStart: [0, 3.0, -5.6],
    lookEnd: [0, 3.9, -5.6],
    fov: 68,
    shakeAmp: 0.035,
  },
  // 4. Royal Golden Aura Burst (302..370)
  {
    start: 302,
    end: 370,
    camStart: [-2.4, 4.6, 4.7],
    camEnd: [0.8, 4.6, 4.1],
    lookStart: [0, 3.3, -5.6],
    lookEnd: [0, 3.2, -5.6],
    fov: 69,
    shakeAmp: 0.035,
  },
  // 5. Emote Flourish & Victory Salute Pull-Back (370..450)
  {
    start: 370,
    end: 450,
    camStart: [0.4, 4.0, 2.0],
    camEnd: [0.0, 6.0, 5.2],
    lookStart: [0, 3.4, -5.6],
    lookEnd: [0, 3.1, -5.6],
    fov: 58,
  },
];

const DraftCameraRig: React.FC<{frame: number}> = ({frame}) => {
  const {camera, gl, scene} = useThree();
  useLayoutEffect(() => {
    const shot = SHOTS.find((s) => frame >= s.start && frame < s.end) || SHOTS[SHOTS.length - 1];
    const t = Math.max(0, Math.min(1, (frame - shot.start) / Math.max(1, shot.end - shot.start)));
    const ease = cinematicEase(t);

    let cx: number;
    let cy: number;
    let cz: number;
    if (shot.orbit) {
      const ang = shot.orbit.angleStart + (shot.orbit.angleEnd - shot.orbit.angleStart) * ease;
      cx = shot.orbit.center[0] + Math.sin(ang) * shot.orbit.radius;
      cz = shot.orbit.center[2] + Math.cos(ang) * shot.orbit.radius;
      cy = shot.orbit.heightStart + (shot.orbit.heightEnd - shot.orbit.heightStart) * ease;
    } else {
      cx = shot.camStart[0] + (shot.camEnd[0] - shot.camStart[0]) * ease;
      cy = shot.camStart[1] + (shot.camEnd[1] - shot.camStart[1]) * ease;
      cz = shot.camStart[2] + (shot.camEnd[2] - shot.camStart[2]) * ease;
    }

    const impacts: Array<[number, number]> = [
      [112, 132],
      [212, 236],
      [318, 355],
    ];
    const active = impacts.find(([s, e]) => frame >= s && frame <= e);
    if (shot.shakeAmp && active) {
      const p = (frame - active[0]) / Math.max(1, active[1] - active[0]);
      const [sx, sy] = impactShake2D(p, shot.shakeAmp);
      cx += sx;
      cy += sy;
    }

    const lx = shot.lookStart[0] + (shot.lookEnd[0] - shot.lookStart[0]) * ease;
    const ly = shot.lookStart[1] + (shot.lookEnd[1] - shot.lookStart[1]) * ease;
    const lz = shot.lookStart[2] + (shot.lookEnd[2] - shot.lookStart[2]) * ease;

    if ('fov' in camera) {
      (camera as {fov: number; updateProjectionMatrix: () => void}).fov = shot.fov;
      (camera as {fov: number; updateProjectionMatrix: () => void}).updateProjectionMatrix();
    }
    camera.position.set(cx, cy, cz);
    camera.lookAt(lx, ly, lz);
    camera.updateMatrixWorld();
    gl.render(scene, camera);
  }, [frame, camera, gl, scene]);
  return null;
};

const DUST_SEEDS = Array.from({length: 18}, (_, i) => ({
  x: Math.sin(i * 2.17) * 5.2,
  y0: 0.6 + (i % 5) * 0.85,
  z: -5.6 + Math.cos(i * 1.73) * 3.8,
  speed: 0.014 + (i % 4) * 0.006,
  size: 0.05 + (i % 3) * 0.025,
}));

export const KingArthurSwordDraft: React.FC = () => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();

  const motion = samplePerformance(cues, frame, 30);
  const depth = interpolate(cinematicEase(Math.min(1, frame / 32)), [0, 1], [-7.8, -5.6]);

  // Shockwave during power_burst (frames 316..362)
  const showAuraWave = frame >= 316 && frame <= 362;
  const waveT = interpolate(frame, [316, 362], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <Audio src={staticFile('song/TEMPOREX - Numbers-(147k).mp3')} volume={0.28} loop />

      <ThreeCanvas width={width} height={height} shadows dpr={1} camera={{position: [0, 5, 8], fov: 56}}>
        <DraftCameraRig frame={frame} />

        <RobloxTown mood="golden" hideSigns={true} showLawBillboard={false} />

        {/* Carved Stone Royal Sparring Dais */}
        <group position={[0, 0.2, -5.6]}>
          <mesh position={[0, 0.08, 0]} receiveShadow castShadow>
            <cylinderGeometry args={[3.9, 4.25, 0.22, 8]} />
            <NoiseMaterial kind="concrete" color="#78716c" repeat={[4, 2]} bumpScale={0.12} roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.18, 0]} receiveShadow>
            <cylinderGeometry args={[3.4, 3.55, 0.06, 8]} />
            <NoiseMaterial kind="metal" color="#d97706" repeat={[4, 1]} bumpScale={0.05} roughness={0.42} />
          </mesh>

          {/* Left & Right Royal Banners + Torch Braziers */}
          {[-4.2, 4.2].map((bx, idx) => (
            <group key={idx} position={[bx, 0, -1.6]}>
              <mesh position={[0, 2.4, 0]} castShadow>
                <cylinderGeometry args={[0.12, 0.14, 4.8, 10]} />
                <NoiseMaterial kind="wood" color="#451a03" repeat={[1, 4]} />
              </mesh>
              <mesh position={[0, 3.5, 0.12]} rotation={[0.04, 0, Math.sin(frame * 0.12 + idx) * 0.05]} castShadow>
                <boxGeometry args={[0.9, 2.2, 0.06]} />
                <NoiseMaterial kind="stucco" color="#b91c1c" repeat={[1, 2]} />
              </mesh>
              {/* Torch brazier bowl + flickering fire */}
              <mesh position={[0, 0.7, 1.4]} castShadow>
                <cylinderGeometry args={[0.45, 0.25, 1.1, 8]} />
                <NoiseMaterial kind="metal" color="#334155" repeat={[2, 2]} />
              </mesh>
              <mesh
                position={[0, 1.45 + Math.sin(frame * 0.4 + idx) * 0.08, 1.4]}
                scale={[1, 1.3 + Math.cos(frame * 0.5) * 0.2, 1]}
              >
                <dodecahedronGeometry args={[0.28, 0]} />
                <meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={2.6} />
              </mesh>
              <pointLight
                position={[0, 1.9, 1.4]}
                color="#fb923c"
                intensity={10 + Math.sin(frame * 0.45 + idx) * 2.5}
                distance={10}
              />
            </group>
          ))}
        </group>

        <CastCharacter
          roleName="Arthur"
          castRef={avatar}
          {...motion}
          position={[0, 0.41, depth]}
          rotation={[0, 0.13, 0]}
        />

        {/* Royal Golden Aura Shockwave */}
        {showAuraWave && (
          <group position={[0, 1.4, -5.6]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1 + waveT * 7.5, 1 + waveT * 7.5, 1]}>
              <torusGeometry args={[1.2, 0.16, 12, 32]} />
              <meshStandardMaterial
                color="#fbbf24"
                emissive="#f59e0b"
                emissiveIntensity={3.2}
                transparent
                opacity={Math.max(0, 1 - waveT)}
              />
            </mesh>
            <pointLight position={[0, 2.2, 0.5]} color="#fbbf24" intensity={8 * (1 - waveT)} distance={14} />
          </group>
        )}

        {/* Floating Golden Sunset Dust Motes */}
        {DUST_SEEDS.map((d, i) => (
          <mesh
            key={i}
            position={[
              d.x + Math.sin(frame * 0.04 + i) * 0.4,
              ((d.y0 + frame * d.speed) % 5.5) + 0.5,
              d.z + Math.cos(frame * 0.03 + i) * 0.4,
            ]}
          >
            <sphereGeometry args={[d.size, 8, 8]} />
            <meshStandardMaterial color="#fde68a" emissive="#fbbf24" emissiveIntensity={1.6} />
          </mesh>
        ))}
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

import {TownCrowd} from '../components/TownCrowd';
import {compileBlocking, samplePerformance, type HandProp} from '../animation/acting';
import React, {useLayoutEffect} from 'react';
import {useThree} from '@react-three/fiber';
import {AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import cuesData from '../data/huss-day-in-life-cues.json';
import {CastCharacter} from '../components/CastCharacter';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import {RobloxTown} from '../scene/RobloxTown';
import {IndoorLoungeCorner} from '../locations/IndoorLoungeCorner';
import {KiBlastOrb, SilverUiAura} from '../locations/DragonBallRageArena';
import type {CastMap} from '../assets/catalog';
import type {FaceExpression} from '../components/HussCharacter';
import {cinematicEase, impactShake2D} from '../animation/gsapEasing';
import type {PoseName} from '../animation/poses';
import type {BuiltinClipId} from '../animation/keyframeClips';

export const HUSS_DAY_DURATION = cuesData.durationInFrames;

export const HUSS_DAY_DEFAULT_CAST: CastMap = {
  huss: {kind: 'huss'},
  mimi: {
    kind: 'imported',
    jobId: 'mf-1797091190152-3c2c89',
    robloxId: '8175275955',
    name: 'Mimi',
    modelVersion: 'R15-6043f2de32',
    glbPath: 'assets/imported-avatars/mf-1797091190152-3c2c89/model.glb',
  },
  ulquiorra: {
    kind: 'imported',
    jobId: 'mf-1797091265322-36889c',
    robloxId: '1799329866',
    name: 'Ulquiorra',
    modelVersion: 'R15-df6e83b786',
    glbPath: 'assets/imported-avatars/mf-1797091265322-36889c/model.glb',
  },
  goku: {
    kind: 'imported',
    jobId: 'mf-craft-1797092904336-3a8179',
    robloxId: '74970727815200',
    name: 'Goku',
    modelVersion: 'Craft-R15-3c530b97',
    glbPath: 'assets/imported-avatars/mf-craft-1797092904336-3a8179/model.glb',
  },
};

export interface HussDayInLifeProps {
  castMap?: CastMap;
}

interface ShotSpec {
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

// 16 Player-Camera & 3/4 Theatre shots synced to 1,139 frames (37.94s @ 30fps)
const SHOTS: ShotSpec[] = [
  // 1. 7 AM Morning Hook: Huss victory_jump in cozy IndoorLoungeCorner while Mimi scrolls phone (0..56)
  {
    start: 0,
    end: 56,
    camStart: [-2.4, 5.2, 5.4],
    camEnd: [-0.8, 4.6, 4.2],
    lookStart: [-1.4, 3.0, -3.2],
    lookEnd: [-1.6, 3.2, -3.2],
    fov: 56,
  },
  // 2. Elevated 3/4 Two-Shot: Huss & Mimi in morning lounge (56..112)
  {
    start: 56,
    end: 112,
    camStart: [0.4, 5.4, 7.2],
    camEnd: [1.0, 4.8, 6.9],
    lookStart: [0.2, 3.0, -3.2],
    lookEnd: [0.0, 3.1, -3.2],
    fov: 77,
  },
  // 3. Huss cheerful wave accent: "Huss! Huss! Huss!" (112..188)
  {
    start: 112,
    end: 188,
    camStart: [-1.2, 4.0, 2.2],
    camEnd: [-1.6, 3.85, 1.4],
    lookStart: [-1.8, 3.85, -3.2],
    lookEnd: [-1.8, 3.95, -3.2],
    fov: 50,
  },
  // 4. Over-the-shoulder onto Mimi reacting before coffee (188..275)
  {
    start: 188,
    end: 275,
    camStart: [0.8, 4.25, 2.1],
    camEnd: [1.25, 4.2, 1.7],
    lookStart: [2.4, 3.78, -3.2],
    lookEnd: [2.4, 3.95, -3.2],
    fov: 46,
  },
  // 5. Noon in RobloxTown (Day): Player Camera following Huss walking into square (275..334)
  {
    start: 275,
    end: 334,
    camStart: [-3.2, 7.2, 5.8],
    camEnd: [-0.6, 6.4, 4.4],
    lookStart: [-1.2, 3.0, -6.2],
    lookEnd: [-0.8, 2.8, -5.6],
    fov: 60,
  },
  // 6. Open 3/4 Medium: Huss spots & picks up shiny golden coin with pickup_ground (334..382)
  {
    start: 334,
    end: 382,
    camStart: [-3.0, 4.4, 2.2],
    camEnd: [-2.0, 4.0, 1.4],
    lookStart: [-0.6, 2.5, -5.5],
    lookEnd: [-0.6, 2.4, -5.5],
    fov: 50,
  },
  // 7. Ulquiorra confronts Huss: Over-the-shoulder from Huss onto Ulquiorra (382..456)
  {
    start: 382,
    end: 456,
    camStart: [-1.8, 4.5, 1.2],
    camEnd: [-0.8, 4.3, 0.4],
    lookStart: [2.2, 3.4, -5.6],
    lookEnd: [2.2, 3.45, -5.6],
    fov: 48,
  },
  // 8. Wide Comedy Shot: Ulquiorra shoves -> Huss knockback_fall flat on back! (456..540)
  {
    start: 456,
    end: 540,
    camStart: [0.4, 6.6, 5.8],
    camEnd: [-1.6, 5.4, 4.4],
    lookStart: [0.0, 2.8, -5.6],
    lookEnd: [-1.8, 2.1, -5.4],
    fov: 58,
    shakeAmp: 0.16,
  },
  // 9. Close-up payoff: Huss flat on back still smiling ^D^! (540..616)
  {
    start: 540,
    end: 616,
    camStart: [-2.4, 3.0, 0.4],
    camEnd: [-2.0, 2.7, -0.4],
    lookStart: [-2.6, 1.4, -5.2],
    lookEnd: [-2.6, 1.4, -5.2],
    fov: 44,
  },
  // 10. Sunset arrives: Goku steps in beside Huss with Ultra Instinct aura! (616..704)
  {
    start: 616,
    end: 704,
    camStart: [-3.8, 6.2, 4.6],
    camEnd: [-1.2, 5.2, 3.4],
    lookStart: [-2.2, 3.2, -5.4],
    lookEnd: [-1.4, 3.2, -5.4],
    fov: 56,
  },
  // 11. SUNSET ORBIT: Huss backflips -> erupts into Super Saiyan Rosé + Pink Double Aura! (704..814)
  {
    start: 704,
    end: 814,
    camStart: [-1.4, 4.2, 2.4],
    camEnd: [-1.4, 4.2, 2.4],
    lookStart: [-1.4, 3.4, -5.4],
    lookEnd: [-1.4, 3.5, -5.4],
    fov: 52,
    shakeAmp: 0.16,
    orbit: {
      center: [-1.4, 3.4, -5.4],
      radius: 7.4,
      heightStart: 3.5,
      heightEnd: 4.8,
      angleStart: 0.65,
      angleEnd: -0.45,
    },
  },
  // 12. Rosé Huss calm wave accent: "Huss! Huss! Huss!" (814..892)
  {
    start: 814,
    end: 892,
    camStart: [-0.8, 4.0, 1.4],
    camEnd: [-1.2, 3.85, 0.8],
    lookStart: [-1.4, 3.45, -5.4],
    lookEnd: [-1.4, 3.5, -5.4],
    fov: 42,
  },
  // 13. Wide Sunset Shockwave: Huss wave launches Ulquiorra across the street while Mimi cheers! (892..1002)
  {
    start: 892,
    end: 1002,
    camStart: [0.2, 6.4, 6.2],
    camEnd: [2.0, 7.2, 7.6],
    lookStart: [0.4, 3.1, -5.6],
    lookEnd: [2.6, 2.9, -6.2],
    fov: 60,
    shakeAmp: 0.24,
  },
  // 14. Finale Pull-Back: Huss victory_jump -> wave with Goku & Mimi cheering in golden sunset! (1002..1139)
  {
    start: 1002,
    end: 1139,
    camStart: [-1.0, 4.8, 3.4],
    camEnd: [0.0, 6.8, 6.2],
    lookStart: [-1.4, 3.3, -5.4],
    lookEnd: [-0.6, 3.2, -5.4],
    fov: 58,
  },
];

const CameraRig: React.FC<{frame: number}> = ({frame}) => {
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

    const impactWindows: Array<[number, number]> = [
      [482, 514], // Ulquiorra shove impact
      [744, 804], // Super Saiyan Rosé transformation burst
      [902, 956], // Finale pink shockwave
    ];
    const activeImpact = impactWindows.find(([s, e]) => frame >= s && frame <= e);
    if (shot.shakeAmp && activeImpact) {
      const p = (frame - activeImpact[0]) / Math.max(1, activeImpact[1] - activeImpact[0]);
      const [sx, sy] = impactShake2D(p, shot.shakeAmp * 1.3);
      cx += sx;
      cy += sy;
    }

    const lx = shot.lookStart[0] + (shot.lookEnd[0] - shot.lookStart[0]) * ease;
    const ly = shot.lookStart[1] + (shot.lookEnd[1] - shot.lookStart[1]) * ease;
    const lz = shot.lookStart[2] + (shot.lookEnd[2] - shot.lookStart[2]) * ease;

    if ('fov' in camera && shot.fov) {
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

interface ActorBlock {
  prop?: HandProp;
  visible: boolean;
  pos: [number, number, number];
  rotY: number;
  pose: PoseName;
  prevPose?: PoseName | null;
  poseStartFrame?: number;
  reactionDelayFrames?: number;
  clipId?: BuiltinClipId | null;
  clipStartFrame?: number;
  clipSpeed?: number;
  faceExpression?: FaceExpression;
}

function blockingAt(frame: number) {
  const isMorning = frame < 275;
  // Actor blocking (ALWAYS >= 3.6 studs apart -> ZERO clipping!)
  let huss: ActorBlock = {visible: true, pos: [-1.8, 0, -3.2], rotY: 0.35, pose: 'idle'};
  let mimi: ActorBlock = {visible: true, pos: [2.0, 0, -3.2], rotY: -0.35, pose: 'scroll_phone'};
  let ulquiorra: ActorBlock = {visible: false, pos: [2.2, 0.2, -5.6], rotY: -0.45, pose: 'idle'};
  let goku: ActorBlock = {visible: false, pos: [-5.0, 0.2, -5.6], rotY: 0.45, pose: 'idle'};

  if (isMorning) {
    // Morning inside IndoorLoungeCorner
    huss = {
      visible: true,
      pos: [-1.8, 0, -3.2],
      rotY: frame >= 112 && frame < 188 ? 0.1 : 0.38,
      pose:
        frame >= 188
          ? 'glance_turn'
          : frame >= 148
            ? 'talk'
            : frame >= 112
              ? 'wave'
              : frame >= 56
                ? 'talk'
                : 'jump_cheer',
      prevPose: 'jump_cheer',
      poseStartFrame: 112,
      clipId: frame < 56 ? 'victory_jump' : null,
      clipStartFrame: 0,
      clipSpeed: 1.0,
      faceExpression: frame >= 188 ? 'focused' : frame >= 56 && frame < 112 ? 'shocked' : 'happy',
    };
    mimi = {
      visible: true,
      pos: [2.4, 0, -3.2],
      rotY: -0.4,
      pose: frame >= 224 ? 'talk' : frame >= 188 ? 'shrug' : frame >= 115 ? 'glance_turn' : 'scroll_phone',
      prop: frame < 188 ? 'phone' : undefined,
      faceExpression: frame >= 224 ? 'happy' : frame >= 188 ? 'shocked' : 'focused',
      prevPose: frame >= 188 ? 'glance_turn' : 'scroll_phone',
      poseStartFrame: frame >= 188 ? 188 : 115,
      reactionDelayFrames: 6,
    };
  } else if (frame < 616) {
    // Noon in RobloxTown (Day): Huss strolls in, picks up golden coin, Ulquiorra shoves him down!
    const walkT = cinematicEase(
      interpolate(frame, [275, 334], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
    );
    const knockT = cinematicEase(
      interpolate(frame, [482, 518], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
    );
    huss = {
      visible: true,
      pos: [interpolate(walkT, [0, 1], [-3.8, -1.4]) - knockT * 1.2, 0.2, interpolate(walkT, [0, 1], [-6.8, -5.4])],
      rotY: 0.42,
      pose:
        frame < 334
          ? 'walk'
          : frame < 382
            ? 'idle'
            : frame < 432
              ? 'count_up'
              : frame < 482
                ? 'glance_turn'
                : 'knocked_down',
      prop: frame >= 362 && frame < 482 ? 'coin' : undefined,
      clipId: frame >= 334 && frame < 382 ? 'pickup_ground' : frame >= 482 ? 'knockback_fall' : null,
      clipStartFrame: frame >= 482 ? 482 : 334,
      clipSpeed: 1.0,
      faceExpression: frame >= 482 ? 'shocked' : frame >= 334 && frame < 382 ? 'focused' : 'happy',
    };
    ulquiorra = {
      visible: true,
      pos: [2.2, 0.2, -5.6],
      rotY: -0.45,
      pose: frame >= 384 && frame < 462 ? 'point' : 'idle',
      clipId: frame >= 462 && frame < 508 ? 'punch_combo' : null,
      clipStartFrame: 462,
      clipSpeed: 1.15,
    };
    mimi = {
      visible: true,
      pos: [6.4, 0.2, -7.2],
      rotY: -0.3,
      pose: frame >= 488 ? 'shocked' : 'scroll_phone',
      prevPose: 'scroll_phone',
      poseStartFrame: 488,
      reactionDelayFrames: 6,
    };
  } else if (frame < 892) {
    // Sunset: Goku steps in beside Huss -> Huss backflips into Super Saiyan Rosé!
    const isOrbit = frame >= 704 && frame < 814;
    const isBurst = frame >= 744 && frame < 814;
    goku = {
      visible: true,
      pos: [-5.1, 0.2, -5.6],
      rotY: 0.48,
      pose: frame >= 750 ? 'shocked' : 'talk',
      prevPose: 'talk',
      poseStartFrame: 750,
      reactionDelayFrames: 6,
      clipId: frame >= 635 && frame < 698 ? 'power_burst' : null,
      clipStartFrame: 635,
      clipSpeed: 1.0,
    };
    huss = {
      visible: true,
      pos: [-1.4, 0.2, -5.4],
      rotY: frame >= 814 ? 0.08 : 0.35,
      pose: frame >= 814 ? 'wave' : 'charge_up',
      clipId: isOrbit ? (isBurst ? 'power_burst' : 'backflip') : null,
      clipStartFrame: isBurst ? 744 : 704,
      clipSpeed: isBurst ? 1.0 : 1.15,
      faceExpression: frame >= 814 ? 'happy' : 'focused',
    };
    ulquiorra = {
      visible: true,
      pos: [2.6, 0.2, -5.6],
      rotY: -0.45,
      pose: frame >= 748 ? 'shocked' : 'idle',
      prevPose: 'idle',
      poseStartFrame: 748,
      reactionDelayFrames: 6,
    };
  } else {
    // Sunset Finale: Huss shockwave launches Ulquiorra across the block; Mimi & Goku celebrate!
    const flyT = cinematicEase(
      interpolate(frame, [902, 970], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
    );
    const arcY = flyT > 0 && flyT < 1 ? Math.sin(flyT * Math.PI) * 2.8 : 0;
    huss = {
      visible: true,
      pos: [-1.4, 0.2, -5.4],
      rotY: frame >= 1002 ? 0.05 : 0.35,
      pose: frame >= 1070 ? 'wave' : 'jump_cheer',
      clipId: frame >= 1002 && frame < 1070 ? 'victory_jump' : null,
      clipStartFrame: 1002,
      clipSpeed: 1.05,
      faceExpression: frame < 990 ? 'focused' : 'happy',
    };
    goku = {
      visible: true,
      pos: [-5.1, 0.2, -5.6],
      rotY: 0.42,
      pose: 'jump_cheer',
    };
    mimi = {
      visible: true,
      pos: [2.2, 0.2, -9.4],
      rotY: -0.35,
      pose: 'jump_cheer',
    };
    ulquiorra = {
      visible: true,
      pos: [interpolate(flyT, [0, 1], [2.6, 8.4]), 0.2 + arcY, interpolate(flyT, [0, 1], [-5.6, -7.2])],
      rotY: -0.45 - flyT * 1.2,
      pose: 'shocked',
      clipId: 'knockback_fall',
      clipStartFrame: 902,
      clipSpeed: 0.95,
    };
  }

  return {huss, mimi, ulquiorra, goku};
}
const tracks = compileBlocking(cuesData.durationInFrames, ['huss', 'mimi', 'ulquiorra', 'goku'], blockingAt);

export const HussDayInLifeShort: React.FC<HussDayInLifeProps> = ({castMap}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const resolvedCast: CastMap = {
    ...HUSS_DAY_DEFAULT_CAST,
    ...(castMap || {}),
  };

  const isMorning = frame < 275;
  const isSunset = frame >= 616;
  const townMood = isSunset ? 'golden' : 'day';

  const {huss, mimi, ulquiorra, goku} = blockingAt(frame);
  const acting = (role: keyof typeof tracks) => {
    const motion = samplePerformance(tracks[role], frame, 30);
    const speaking = cuesData.beatTimings.some(
      (b) => b.speaker === role && frame >= b.startFrame && frame < b.endFrame,
    );
    return {...motion, performance: {...motion.performance, speaking}};
  };
  const hussHasRoseHair = frame >= 742;
  const hussHasPinkAura = frame >= 742;
  const gokuAuraStrength = frame >= 635 && frame < 710 ? 0.95 : 0;

  // Shiny Golden Coin prop during Huss's pickup_ground (frames 334..382)
  const showCoin = frame >= 334 && frame < 362;
  const coinPos: [number, number, number] = [-1.15, 0.38, -4.45];

  // Final Pink Shockwave (frames 896..960)
  const showShockwave = frame >= 896 && frame <= 960;
  const shockT = interpolate(frame, [896, 960], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

  const captions = cuesData.captions as CaptionCue[];

  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <Audio src={staticFile('audio/huss-day-in-life.wav')} volume={1.0} />
      <Audio src={staticFile('song/TEMPOREX - Numbers-(147k).mp3')} volume={0.14} loop />

      <ThreeCanvas width={width} height={height} shadows dpr={1} camera={{position: [0, 5.2, 8], fov: 58}}>
        <CameraRig frame={frame} />

        {isMorning ? <IndoorLoungeCorner /> : <>
          <RobloxTown mood={townMood} plaza hideSigns={true} showLawBillboard={false} />
          <TownCrowd seed="huss-day-in-life" cast={resolvedCast} events={[
            {frame:482,kind:'danger',x:-1.4},
            {frame:635,kind:'surprise',x:-5.1},
            {frame:744,kind:'surprise',x:-1.4},
            {frame:902,kind:'danger',x:2.6},
            {frame:1002,kind:'celebrate',x:-1.4},
          ]} />
        </>}

        {/* Huss */}
        {huss.visible && (
          <CastCharacter
            roleName="Huss"
            castRef={resolvedCast.huss}
            {...acting('huss')}
            position={huss.pos}
            rotation={[0, huss.rotY, 0]}
            phaseOffset={0.2}
            superRoseHair={hussHasRoseHair}
            pinkDoubleAura={hussHasPinkAura}
            energyAura={frame >= 742 && frame < 990}
          />
        )}

        {/* Mimi */}
        {mimi.visible && (
          <CastCharacter
            roleName="Mimi"
            castRef={resolvedCast.mimi}
            {...acting('mimi')}
            position={mimi.pos}
            rotation={[0, mimi.rotY, 0]}
            phaseOffset={0.65}
          />
        )}

        {/* Ulquiorra */}
        {ulquiorra.visible && (
          <CastCharacter
            roleName="Ulquiorra"
            castRef={resolvedCast.ulquiorra}
            {...acting('ulquiorra')}
            position={ulquiorra.pos}
            rotation={[0, ulquiorra.rotY, 0]}
            phaseOffset={1.1}
          />
        )}

        {/* Goku */}
        {goku.visible && (
          <>
            <CastCharacter
              roleName="Goku"
              castRef={resolvedCast.goku}
              {...acting('goku')}
              position={goku.pos}
              rotation={[0, goku.rotY, 0]}
              phaseOffset={0.4}
            />
            <SilverUiAura position={goku.pos} frame={frame} strength={gokuAuraStrength} />
          </>
        )}

        {/* Shiny Golden Coin */}
        {showCoin && (
          <mesh position={coinPos} rotation={[Math.PI / 2, frame * 0.14, 0]} castShadow>
            <cylinderGeometry args={[0.26, 0.26, 0.08, 18]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={0.7}
              metalness={0.6}
              roughness={0.22}
            />
          </mesh>
        )}

        {/* Finale Pink Rosé Shockwave */}
        {showShockwave && (
          <group position={[-1.4, 2.8, -5.4]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1 + shockT * 9.5, 1 + shockT * 9.5, 1]}>
              <torusGeometry args={[1.4, 0.22, 14, 36]} />
              <meshStandardMaterial
                color="#ff4b8b"
                emissive="#ff4b8b"
                emissiveIntensity={3.4}
                transparent
                opacity={Math.max(0, 1 - shockT)}
              />
            </mesh>
            <KiBlastOrb
              position={[shockT * 5.2, 0, -shockT * 1.1]}
              radius={0.8 + shockT * 1.4}
              color="#ff4b8b"
              intensity={3.0}
            />
          </group>
        )}
      </ThreeCanvas>

      <ShortsHUD captions={captions} style="energetic" />
    </AbsoluteFill>
  );
};

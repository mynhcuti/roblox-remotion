import React, {useLayoutEffect} from 'react';
import {
  AbsoluteFill,
  Audio,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import cuesData from '../data/time-elevator-cues.json';
import {RobloxTown} from '../scene/RobloxTown';
import {GoldenDogProp, TimeElevatorEnvironment} from '../locations/TimeElevatorLobby';
import {CastCharacter} from '../components/CastCharacter';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import type {CastMap} from '../assets/catalog';
import type {PoseName} from '../animation/poses';

export type TimeElevatorShortProps = {
  castMap?: CastMap;
  [key: string]: unknown;
};

export const TIME_ELEVATOR_DURATION = cuesData.durationInFrames;
const CAPTIONS = cuesData.captions as CaptionCue[];

interface ShotCamera {
  pos: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

const CameraController: React.FC<ShotCamera> = ({pos, lookAt, fov}) => {
  const {camera, gl, scene} = useThree();
  useLayoutEffect(() => {
    camera.position.set(pos[0], pos[1], pos[2]);
    if ('fov' in camera && typeof camera.fov === 'number') {
      (camera as {fov: number}).fov = fov;
    }
    camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
  }, [camera, gl, scene, pos[0], pos[1], pos[2], lookAt[0], lookAt[1], lookAt[2], fov]);
  return null;
};

function lerp(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return a + (b - a) * c;
}

/**
 * 42.7-second 9:16 3D Roblox Short: "The Time Elevator"
 *
 * - Mixed with `public/song/TEMPOREX - Numbers-(147k).mp3` under Kokoro am_adam helium VO + SFX
 * - Exact 1:1 shot-to-beat synchronization with active-speaker camera cuts on Maya's lines
 * - Zero floating cards, badges, or Unicode emojis — ONLY clean <ShortsHUD /> captions
 * - Zero character clipping (Maya & Max spaced >= 3.0 units apart)
 */
export const TimeElevatorShort: React.FC<TimeElevatorShortProps> = ({castMap}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();

  const isExteriorTown = frame < 95;

  // Elevator door animation (0 = closed, 0.12 = jammed by paw, 1 = open)
  let doorOpen = 0;
  if (frame >= 451 && frame < 502) {
    doorOpen = lerp(0, 1, (frame - 451) / 38);
  } else if (frame >= 502 && frame < 729) {
    doorOpen = 1;
  } else if (frame >= 729 && frame < 816) {
    doorOpen = lerp(1, 0.08, (frame - 729) / 80);
  } else if (frame >= 816 && frame < 905) {
    doorOpen = 0.13;
  } else if (frame >= 905) {
    doorOpen = lerp(0.13, 1, Math.min(1, (frame - 905) / 22));
  }

  // Active year on the elevator panel & dial
  let activeYear: '2026' | '2020' | '2018' | '2017' = '2026';
  if (frame >= 320 && frame < 354) {
    activeYear = '2018';
  } else if (frame >= 354 && frame < 451) {
    const spinT = (frame - 354) / 97;
    if (spinT < 0.3) activeYear = '2026';
    else if (spinT < 0.65) activeYear = '2020';
    else activeYear = '2018';
  } else if (frame >= 451 && frame < 680) {
    activeYear = '2018';
  } else if (frame >= 680) {
    activeYear = '2017';
  }

  // Camera choreography (every beat <= 3.7s)
  let cam: ShotCamera = {pos: [0, 4.2, 6.0], lookAt: [0, 3.0, -5.5], fov: 52};

  if (frame < 95) {
    // 1. hook_1 (0..95): Sunset town exterior, Maya walking toward the vintage building
    const t = frame / 95;
    cam = {
      pos: [lerp(-1.4, 0.4, t), lerp(4.8, 4.1, t), lerp(7.4, 4.6, t)],
      lookAt: [0, 3.0, -5.6],
      fov: 52,
    };
  } else if (frame < 192) {
    // 2. hook_2 (95..192): Inside Time Elevator cab, framing the glowing year button panel
    const t = (frame - 95) / 97;
    cam = {
      pos: [lerp(-0.2, 0.2, t), lerp(3.7, 3.5, t), lerp(2.2, 1.4, t)],
      lookAt: [2.2, 3.5, -2.3],
      fov: 48,
    };
  } else if (frame < 300) {
    // 3. world_1 (192..300): Maya inside elevator longing for Max
    const t = (frame - 192) / 108;
    cam = {
      pos: [lerp(0.6, 0.2, t), 3.7, lerp(3.9, 3.4, t)],
      lookAt: [-0.2, 3.55, -1.6],
      fov: 48,
    };
  } else if (frame < 354) {
    // 4. world_2 (300..354): ACTIVE SPEAKER — Maya presses 2018
    const t = (frame - 300) / 54;
    cam = {
      pos: [lerp(-0.5, -0.2, t), 3.75, lerp(3.9, 3.4, t)],
      lookAt: [0.35, 3.55, -1.6],
      fov: 48,
    };
  } else if (frame < 451) {
    // 5. stakes_1 (354..451): Brass year dial spinning backward with subtle vibration
    const t = (frame - 354) / 97;
    const shake = Math.sin(frame * 1.2) * 0.05;
    cam = {
      pos: [shake, 5.2 + shake * 0.5, lerp(2.4, 1.5, t)],
      lookAt: [0, 5.95, -2.33],
      fov: 46,
    };
  } else if (frame < 502) {
    // 6. stakes_2 (451..502): Heavy brass doors sliding open
    const t = (frame - 451) / 51;
    cam = {
      pos: [0, 3.5, lerp(2.6, 1.4, t)],
      lookAt: [0, 2.9, -8.0],
      fov: 52,
    };
  } else if (frame < 591) {
    // 7. stakes_3 (502..591): Empty dusty 2018 apartment
    const t = (frame - 502) / 89;
    cam = {
      pos: [lerp(3.1, 2.4, t), lerp(3.9, 3.6, t), lerp(-3.3, -4.1, t)],
      lookAt: [-1.0, 2.6, -9.8],
      fov: 54,
    };
  } else if (frame < 640) {
    // 8. stakes_4 (591..640): ACTIVE SPEAKER — Maya panics ("Did I get the year WRONG?!")
    const t = (frame - 591) / 49;
    cam = {
      pos: [lerp(0.8, 0.4, t), 3.75, lerp(1.6, 1.1, t)],
      lookAt: [0, 3.55, -5.2],
      fov: 46,
    };
  } else if (frame < 729) {
    // 9. climax_1 (640..729): Maya rushes back inside and slams 2017
    const t = (frame - 640) / 89;
    cam = {
      pos: [lerp(-1.9, -1.3, t), 3.75, lerp(2.9, 2.1, t)],
      lookAt: [1.2, 3.35, -1.6],
      fov: 52,
    };
  } else if (frame < 816) {
    // 10. climax_2 (729..816): Heavy doors grinding shut
    const t = (frame - 729) / 87;
    cam = {
      pos: [0, lerp(2.9, 2.3, t), lerp(2.2, 1.0, t)],
      lookAt: [0, lerp(2.6, 2.0, t), -2.6],
      fov: 46,
    };
  } else if (frame < 905) {
    // 11. twist_1 (816..905): HERO SHOT — Muddy golden paw wedges through the gap!
    const t = (frame - 816) / 89;
    const impact = frame < 832 ? Math.sin((frame - 816) * 1.4) * 0.08 : 0;
    cam = {
      pos: [lerp(0.75, 0.55, t) + impact, 1.75 + impact * 0.5, lerp(0.8, 0.2, t)],
      lookAt: [0.05, 1.15, -2.35],
      fov: 44,
    };
  } else if (frame < 996) {
    // 12. twist_2 (905..996): Doors pop open — Max wagging tail covered in mud!
    const t = (frame - 905) / 91;
    cam = {
      pos: [lerp(0.5, -0.3, t), 2.35, lerp(1.4, 0.4, t)],
      lookAt: [0, 1.45, -4.4],
      fov: 46,
    };
  } else if (frame < 1098) {
    // 13. twist_3 (996..1098): Stairwell & muddy pawprint trail down to the elevator
    const t = (frame - 996) / 102;
    cam = {
      pos: [lerp(3.0, 2.2, t), lerp(4.1, 3.5, t), lerp(-3.2, -3.8, t)],
      lookAt: [-1.8, 1.3, -8.2],
      fov: 54,
    };
  } else if (frame < 1147) {
    // 14. finale_1 (1098..1147): ACTIVE SPEAKER — Maya ("Max! You followed me from floor to floor!")
    const t = (frame - 1098) / 49;
    cam = {
      pos: [lerp(-0.8, -1.0, t), 3.75, lerp(1.6, 1.1, t)],
      lookAt: [-1.5, 3.55, -5.2],
      fov: 46,
    };
  } else {
    // 15. finale_2 (1147..1282): Golden-hour reunion pull-back
    const t = (frame - 1147) / 135;
    cam = {
      pos: [lerp(0.0, 0.3, t), lerp(3.5, 3.8, t), lerp(2.6, 3.8, t)],
      lookAt: [0, 2.6, -5.2],
      fov: 50,
    };
  }

  // Maya pose & position per shot
  let mayaPose: PoseName = 'idle';
  let mayaPos: [number, number, number] = [0, 0.1, 0.2];
  let mayaRot: [number, number, number] = [0, 0, 0];

  if (frame < 95) {
    mayaPose = 'walk';
    mayaPos = [0, 0.2, lerp(0.5, -4.5, frame / 95)];
    mayaRot = [0, Math.PI, 0];
  } else if (frame < 192) {
    mayaPose = 'idle';
    mayaPos = [-1.6, 0.1, -0.4];
    mayaRot = [0, -2.5, 0];
  } else if (frame < 300) {
    mayaPose = 'idle';
    mayaPos = [-0.2, 0.1, -1.6];
    mayaRot = [0, 0.15, 0];
  } else if (frame < 354) {
    mayaPose = 'point';
    mayaPos = [0.35, 0.1, -1.6];
    mayaRot = [0, -0.25, 0];
  } else if (frame < 502) {
    mayaPose = 'idle';
    mayaPos = [-0.8, 0.1, 0.2];
    mayaRot = [0, Math.PI, 0];
  } else if (frame < 591) {
    mayaPose = 'walk';
    mayaPos = [0, 0.1, lerp(-1.8, -5.2, (frame - 502) / 89)];
    mayaRot = [0, Math.PI, 0];
  } else if (frame < 640) {
    mayaPose = 'shocked';
    mayaPos = [0, 0.1, -5.2];
    mayaRot = [0, 0.1, 0];
  } else if (frame < 729) {
    mayaPose = frame < 685 ? 'run' : 'point';
    mayaPos = [lerp(0, 0.9, Math.min(1, (frame - 640) / 45)), 0.1, lerp(-4.6, -0.6, Math.min(1, (frame - 640) / 45))];
    mayaRot = [0, -0.35, 0];
  } else if (frame < 996) {
    mayaPose = 'shocked';
    mayaPos = [-1.4, 0.1, 0.5];
    mayaRot = [0, Math.PI - 0.2, 0];
  } else if (frame < 1098) {
    mayaPose = 'idle';
    mayaPos = [-1.5, 0.1, -5.2];
    mayaRot = [0, 0.25, 0];
  } else {
    mayaPose = frame < 1147 ? 'talk' : 'wave';
    mayaPos = [-1.5, 0.1, -5.2];
    mayaRot = [0, 0.25, 0];
  }

  // Max's position in twist & finale shots
  const maxStairT = Math.max(0, Math.min(1, (frame - 996) / 95));
  const maxPos: [number, number, number] =
    frame < 996
      ? [0, 0.1, -4.4]
      : frame < 1098
        ? [lerp(-2.6, -0.4, maxStairT), 0.1, lerp(-10.2, -3.6, maxStairT)]
        : [1.5, 0.1, -5.2];
  const maxRot: [number, number, number] =
    frame < 996
      ? [0, 0, 0]
      : frame < 1098
        ? [0, 0.35, 0]
        : [0, -0.35, 0];

  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      {/* Voiceover + Procedural SFX */}
      <Audio src={staticFile('audio/time-elevator.wav')} volume={1.0} />
      {/* Upbeat nostalgic BGM mixed gently under the VO */}
      <Audio
        src={staticFile('song/TEMPOREX - Numbers-(147k).mp3')}
        volume={(f) => (f < 95 ? 0.16 : f > 1147 ? 0.2 : 0.12)}
      />

      <ThreeCanvas
        width={width}
        height={height}
        shadows
        dpr={1}
        gl={{antialias: true, powerPreference: 'high-performance'}}
      >
        <CameraController pos={cam.pos} lookAt={cam.lookAt} fov={cam.fov} />

        {isExteriorTown ? (
          <>
            <RobloxTown mood="golden" hideSigns={true} showLawBillboard={false} />
            <CastCharacter
              roleName="Maya"
              castRef={castMap?.maya ?? null}
              pose={mayaPose}
              position={mayaPos}
              rotation={mayaRot}
            />
          </>
        ) : (
          <>
            <TimeElevatorEnvironment
              doorOpen={doorOpen}
              activeYear={activeYear}
              apartmentMode={frame >= 996 ? 'stairwell' : 'empty2018'}
              showMuddyPaw={frame >= 816 && frame < 905}
              goldenWarmth={frame >= 1147}
            />

            {/* Protagonist Maya */}
            <CastCharacter
              roleName="Maya"
              castRef={castMap?.maya ?? null}
              pose={mayaPose}
              position={mayaPos}
              rotation={mayaRot}
            />

            {/* Childhood Dog Max (appears when elevator doors pop open at twist_2) */}
            {frame >= 905 && (
              <GoldenDogProp
                position={maxPos}
                rotation={maxRot}
                walking={frame >= 996 && frame < 1098}
                muddy={true}
                scale={1.05}
              />
            )}
          </>
        )}
      </ThreeCanvas>

      {/* Clean word-by-word captions ONLY — zero cards, zero badges, zero emojis */}
      <ShortsHUD captions={CAPTIONS} />
    </AbsoluteFill>
  );
};

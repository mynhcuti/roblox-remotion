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
import cuesData from '../data/extra-window-cues.json';
import {RobloxTown} from '../scene/RobloxTown';
import {ExtraWindowExterior, ExtraWindowHallway} from '../locations/ExtraWindowHouse';
import {CastCharacter} from '../components/CastCharacter';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import type {CastMap} from '../assets/catalog';
import type {PoseName} from '../animation/poses';

export type ExtraWindowShortProps = {
  castMap?: CastMap;
  [key: string]: unknown;
};

export const EXTRA_WINDOW_DURATION = cuesData.durationInFrames;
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
 * 42.15-second 9:16 3D Roblox Rules Horror Short: "The Extra Window"
 *
 * - Exact 1:1 shot-to-beat synchronization with active-speaker camera cuts
 * - Zero floating cards, badges, or Unicode emojis — ONLY clean <ShortsHUD /> captions
 * - Zero character clipping (all characters spaced >= 3.2 units apart)
 */
export const ExtraWindowShort: React.FC<ExtraWindowShortProps> = ({castMap}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();

  // Scene mode per beat
  const isTownMomShot = (frame >= 847 && frame < 920) || (frame >= 971 && frame < 1037);
  const isHallway = frame >= 471 && frame < 1037 && !isTownMomShot;

  let cam: ShotCamera = {pos: [0, 4.5, 4.5], lookAt: [0, 4.8, -10.2], fov: 54};

  if (frame < 108) {
    // 1. hook_1 (0..108): Sunset exterior wide push-in on the two-story house (4 windows)
    const t = frame / 108;
    cam = {
      pos: [lerp(-1.8, 0.4, t), lerp(4.6, 5.2, t), lerp(5.4, 2.2, t)],
      lookAt: [0, 5.0, -10.2],
      fov: 54,
    };
  } else if (frame < 214) {
    // 2. hook_2 (108..214): Neighbor family pointing & counting windows outside before dark
    const t = (frame - 108) / 106;
    cam = {
      pos: [lerp(-2.2, 1.4, t), 4.0, lerp(3.4, 1.8, t)],
      lookAt: [0, 3.8, -7.2],
      fov: 52,
    };
  } else if (frame < 330) {
    // 3. world_1 (214..330): Tight eerie shot on the 4th/extra glowing yellow window with shadow
    const t = (frame - 214) / 116;
    cam = {
      pos: [lerp(2.6, 3.4, t), lerp(5.8, 6.5, t), lerp(-1.2, -3.4, t)],
      lookAt: [3.4, 6.6, -10.2],
      fov: 44,
    };
  } else if (frame < 416) {
    // 4. world_2 (330..416): Moonlit night, Ethan walks up front walkway looking up at the house
    const t = (frame - 330) / 86;
    cam = {
      pos: [lerp(-2.4, -1.2, t), 4.2, lerp(3.8, 1.8, t)],
      lookAt: [0, 4.6, -10.2],
      fov: 54,
    };
  } else if (frame < 471) {
    // 5. stakes_1 (416..471): ACTIVE SPEAKER — Ethan MCU ("One, two, three, four. Okay, we are safe.")
    const t = (frame - 416) / 55;
    cam = {
      pos: [lerp(0.6, 0.2, t), 3.7, lerp(3.2, 2.6, t)],
      lookAt: [0, 3.55, -3.8],
      fov: 46,
    };
  } else if (frame < 555) {
    // 6. stakes_2 (471..555): Inside silent dark hallway, Ethan steps forward
    const t = (frame - 471) / 84;
    cam = {
      pos: [lerp(-1.2, -0.6, t), 3.8, lerp(3.6, 2.2, t)],
      lookAt: [0, 3.0, -5.5],
      fov: 52,
    };
  } else if (frame < 631) {
    // 7. stakes_3 (555..631): Low-angle upward shot staring up the dark staircase
    const t = (frame - 555) / 76;
    cam = {
      pos: [0, lerp(2.2, 2.6, t), lerp(-2.4, -3.8, t)],
      lookAt: [0, 5.2, -11.2],
      fov: 50,
    };
  } else if (frame < 697) {
    // 8. stakes_4 (631..697): ACTIVE SPEAKER — Fake Mom calling from top of dark stairs (flicker!)
    const t = (frame - 631) / 66;
    cam = {
      pos: [lerp(0.4, -0.4, t), 4.6, lerp(-4.2, -5.4, t)],
      lookAt: [0, 5.6, -11.2],
      fov: 46,
    };
  } else if (frame < 759) {
    // 9. stakes_5 (697..759): ACTIVE SPEAKER — Ethan MCU ("Yeah Mom! Only four!")
    const t = (frame - 697) / 62;
    cam = {
      pos: [lerp(-0.5, -0.2, t), 3.75, lerp(3.0, 2.4, t)],
      lookAt: [0, 3.55, -3.8],
      fov: 46,
    };
  } else if (frame < 847) {
    // 10. climax_1 (759..847): Tight shot on vibrating glowing smartphone ("INCOMING CALL: MOM")
    const t = (frame - 759) / 88;
    const shake = Math.sin(frame * 1.8) * 0.04;
    cam = {
      pos: [2.6 + shake, lerp(3.9, 3.2, t), lerp(-1.8, -2.5, t)],
      lookAt: [2.6, 1.95, -3.1],
      fov: 42,
    };
  } else if (frame < 920) {
    // 11. climax_2 (847..920): ACTIVE SPEAKER — Real Mom MCU outside on night street!
    const t = (frame - 847) / 73;
    cam = {
      pos: [lerp(0.5, 0.1, t), 3.75, lerp(1.0, 0.4, t)],
      lookAt: [0, 3.55, -6.0],
      fov: 46,
    };
  } else if (frame < 971) {
    // 12. twist_1 (920..971): ACTIVE SPEAKER — Ethan shocked MCU ("WHO is upstairs?!")
    const t = (frame - 920) / 51;
    cam = {
      pos: [lerp(0.5, 0.2, t), 3.75, lerp(2.8, 2.2, t)],
      lookAt: [0, 3.55, -3.8],
      fov: 45,
    };
  } else if (frame < 1037) {
    // 13. twist_2 (971..1037): ACTIVE SPEAKER — Real Mom MCU ("Our house only EVER had THREE windows!")
    const t = (frame - 971) / 66;
    cam = {
      pos: [lerp(-0.5, -0.1, t), 3.75, lerp(0.8, 0.1, t)],
      lookAt: [0, 3.55, -6.0],
      fov: 45,
    };
  } else if (frame < 1152) {
    // 14. finale_1 (1037..1152): HERO SHOT — Outside in the night, 4th window glows yellow & tall shadow waves!
    const t = (frame - 1037) / 115;
    cam = {
      pos: [lerp(1.4, 3.2, t), lerp(5.2, 6.4, t), lerp(1.8, -3.0, t)],
      lookAt: [3.4, 6.6, -10.2],
      fov: 46,
    };
  } else {
    // 15. finale_2 (1152..1265): Blackout — all lights snap off, silent moonlit house pull-back
    const t = (frame - 1152) / 113;
    cam = {
      pos: [0, lerp(4.6, 5.2, t), lerp(2.4, 5.6, t)],
      lookAt: [0, 5.0, -10.2],
      fov: 54,
    };
  }

  let ethanPose: PoseName = 'idle';
  let ethanPos: [number, number, number] = [0, 0.1, -3.8];
  let ethanRot: [number, number, number] = [0, 0, 0];

  if (frame < 416) {
    ethanPose = 'walk';
    ethanPos = [0, 0.1, lerp(2.2, -3.8, Math.max(0, (frame - 330) / 86))];
    ethanRot = [0, Math.PI, 0];
  } else if (frame < 471) {
    ethanPose = 'talk';
    ethanPos = [0, 0.1, -3.8];
    ethanRot = [0, 0.08, 0];
  } else if (frame < 555) {
    ethanPose = 'walk';
    ethanPos = [0, 0.1, lerp(-1.2, -3.8, (frame - 471) / 84)];
    ethanRot = [0, Math.PI, 0];
  } else if (frame < 759) {
    ethanPose = 'talk';
    ethanPos = [0, 0.1, -3.8];
    ethanRot = [0, -0.08, 0];
  } else {
    ethanPose = 'shocked';
    ethanPos = [0, 0.1, -3.8];
    ethanRot = [0, 0.1, 0];
  }

  return (
    <AbsoluteFill style={{backgroundColor: '#050811'}}>
      <Audio src={staticFile('audio/extra-window.wav')} volume={1.0} />

      <ThreeCanvas
        width={width}
        height={height}
        shadows
        dpr={1}
        gl={{antialias: true, powerPreference: 'high-performance'}}
      >
        <CameraController pos={cam.pos} lookAt={cam.lookAt} fov={cam.fov} />

        {isTownMomShot ? (
          <>
            <RobloxTown mood="night" hideSigns={true} showLawBillboard={false} />
            <CastCharacter
              roleName="Mẹ Ethan (real_mom)"
              castRef={castMap?.real_mom ?? null}
              pose="shocked"
              position={[0, 0.2, -6.0]}
              rotation={[0, 0.05, 0]}
            />
          </>
        ) : isHallway ? (
          <>
            <ExtraWindowHallway
              flickerLight={frame >= 631 && frame < 697}
              phoneBuzzing={frame >= 759 && frame < 847}
              showUpstairsShadow={frame >= 555 && frame < 697}
            />
            <CastCharacter
              roleName="Ethan"
              castRef={castMap?.ethan ?? null}
              pose={ethanPose}
              position={ethanPos}
              rotation={ethanRot}
            />
          </>
        ) : (
          <>
            <ExtraWindowExterior
              skyMode={frame < 214 ? 'sunset' : 'night'}
              fourthWindowLit={frame < 1152}
              allBlackout={frame >= 1152}
              showWindowShadow={(frame >= 214 && frame < 330) || (frame >= 1037 && frame < 1152)}
            />

            {/* Neighbor family counting windows in hook_2 (spaced 3.6 units apart) */}
            {frame >= 108 && frame < 214 && (
              <>
                <CastCharacter
                  roleName="Hàng xóm 1 (neighbor_1)"
                  castRef={castMap?.neighbor_1 ?? null}
                  pose="point"
                  position={[-1.8, 0.1, -5.2]}
                  rotation={[0, Math.PI - 0.15, 0]}
                />
                <CastCharacter
                  roleName="Hàng xóm 2 (neighbor_2)"
                  castRef={castMap?.neighbor_2 ?? null}
                  pose="point"
                  position={[1.8, 0.1, -5.2]}
                  rotation={[0, Math.PI + 0.15, 0]}
                />
              </>
            )}

            {/* Ethan arriving home under the full moon */}
            {frame >= 330 && frame < 471 && (
              <CastCharacter
                roleName="Ethan"
                castRef={castMap?.ethan ?? null}
                pose={ethanPose}
                position={ethanPos}
                rotation={ethanRot}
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

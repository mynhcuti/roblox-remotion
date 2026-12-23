import React, {useLayoutEffect} from 'react';
import {AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import cuesData from '../data/extra-window-opening-v2-cues.json';
import {ExtraWindowExterior} from '../locations/ExtraWindowHouse';
import {CastCharacter} from '../components/CastCharacter';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import type {CastMap} from '../assets/catalog';
import type {PoseName} from '../animation/poses';

export type ExtraWindowOpeningV2Props = {
  castMap?: CastMap;
  [key: string]: unknown;
};

export const EXTRA_WINDOW_OPENING_V2_DURATION = cuesData.durationInFrames;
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
 * ~12-second Rules Horror Opening v2 Test: "The Extra Window"
 *
 * - Decoupled shot timeline (cuts on new visual information, holds Ethan's reaction across silence + narration)
 * - Opens in action (0-2s): Ethan counting windows on the dark walkway
 * - At count "FOUR.", the 4th upper-right window flickers & snaps ON bright eerie yellow (NO waving shadow, NO twist spoiler)
 * - Calm tense captions (no bouncy spring) + natural preset voice (am_adam 1.10 / ethan am_puck 1.08) + night silence/hum
 */
export const ExtraWindowOpeningV2: React.FC<ExtraWindowOpeningV2Props> = ({castMap}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();

  // 4th window snaps on with a brief fluorescent flicker right at "FOUR." (frame 82)
  const fourthWindowLit = frame >= 82 && frame !== 85;

  // Decoupled 5-shot thriller pacing (independent of dialogue beats)
  let cam: ShotCamera = {pos: [-3.2, 3.7, 2.2], lookAt: [0.4, 4.3, -8.5], fov: 50};

  if (frame < 76) {
    // Shot 1 (0..76): 3/4 behind-side shot of Ethan counting windows on the dark house
    const t = frame / 76;
    cam = {
      pos: [lerp(-3.4, -2.5, t), lerp(3.6, 3.9, t), lerp(2.0, 0.8, t)],
      lookAt: [lerp(-0.4, 1.0, t), lerp(4.1, 4.7, t), -8.8],
      fov: 52,
    };
  } else if (frame < 114) {
    // Shot 2 (76..114): House facade POV — 4th upper-right window snaps ON bright eerie yellow!
    const t = (frame - 76) / 38;
    cam = {
      pos: [lerp(0.6, 1.4, t), lerp(4.8, 5.4, t), lerp(2.2, 0.4, t)],
      lookAt: [lerp(1.4, 2.8, t), lerp(5.4, 6.3, t), -10.2],
      fov: 50,
    };
  } else if (frame < 215) {
    // Shot 3 (114..215): HOLD on Ethan's quiet frozen reaction across silence + narrator line!
    const t = (frame - 114) / 101;
    cam = {
      pos: [lerp(0.5, 0.25, t), 3.7, lerp(2.8, 2.2, t)],
      lookAt: [0, 3.55, -4.0],
      fov: 45,
    };
  } else if (frame < 286) {
    // Shot 4 (215..286): Slow eerie push-in on the glowing 4th window (no shadow figure!)
    const t = (frame - 215) / 71;
    cam = {
      pos: [lerp(2.6, 3.3, t), lerp(6.0, 6.5, t), lerp(-0.6, -3.2, t)],
      lookAt: [3.4, 6.6, -10.2],
      fov: 44,
    };
  } else {
    // Shot 5 (286..364): Wide moonlit pull-back — small Ethan frozen below the glaring 4th window
    const t = (frame - 286) / 78;
    cam = {
      pos: [lerp(-1.2, -1.8, t), lerp(4.2, 4.8, t), lerp(2.4, 4.8, t)],
      lookAt: [0.8, 4.9, -10.2],
      fov: 54,
    };
  }

  // Subtle purposeful micro-acting for Ethan
  let ethanPose: PoseName = 'count_up';
  let ethanRotY = Math.PI - 0.15;
  let headYawOffset = 0;
  let headPitchOffset = 0;

  if (frame < 76) {
    // Scanning eyes/head across windows 1 -> 2 -> 3 while pointing up
    ethanPose = 'count_up';
    ethanRotY = Math.PI - 0.18;
    headYawOffset = lerp(0.35, -0.25, frame / 76);
    headPitchOffset = -0.15;
  } else if (frame < 114) {
    ethanPose = 'count_up';
    ethanRotY = Math.PI - 0.22;
    headYawOffset = -0.3;
    headPitchOffset = -0.22;
  } else if (frame < 215) {
    // Reaction MCU: Ethan facing toward camera/house glow, hesitating silently before dread sets in
    ethanPose = 'hesitate';
    ethanRotY = 0.08;
    headYawOffset = lerp(-0.14, 0.06, Math.min(1, (frame - 114) / 48));
    headPitchOffset = -0.16;
  } else {
    ethanPose = 'hesitate';
    ethanRotY = Math.PI - 0.12;
    headYawOffset = -0.22;
    headPitchOffset = -0.24;
  }

  return (
    <AbsoluteFill style={{backgroundColor: '#050811'}}>
      <Audio src={staticFile('audio/extra-window-opening-v2.wav')} volume={1.0} />

      <ThreeCanvas
        width={width}
        height={height}
        shadows
        dpr={1}
        gl={{antialias: true, powerPreference: 'high-performance'}}
      >
        <CameraController pos={cam.pos} lookAt={cam.lookAt} fov={cam.fov} />

        <ExtraWindowExterior
          skyMode="night"
          darkNormalWindows={true}
          fourthWindowLit={fourthWindowLit}
          allBlackout={false}
          showWindowShadow={false}
        />

        {/* Subtle eerie yellow spill light on Ethan's face during his reaction hold */}
        {fourthWindowLit && frame >= 114 && frame < 215 && (
          <pointLight position={[1.4, 4.6, -2.0]} color="#fde047" intensity={11} distance={9} />
        )}

        <CastCharacter
          roleName="Ethan"
          castRef={castMap?.ethan ?? null}
          pose={ethanPose}
          headYawOffset={headYawOffset}
          headPitchOffset={headPitchOffset}
          position={[0, 0.1, -4.0]}
          rotation={[0, ethanRotY, 0]}
        />
      </ThreeCanvas>

      {/* Calm tense captions — minimal bounce, highlight only key words */}
      <ShortsHUD captions={CAPTIONS} style="tense" />
    </AbsoluteFill>
  );
};

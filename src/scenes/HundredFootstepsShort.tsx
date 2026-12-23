import React, {useLayoutEffect} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {
  AbsoluteFill,
  Audio,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import cuesData from '../data/hundred-footsteps-cues.json';
import {ImportedMapEnvironment} from '../locations/ImportedMapEnvironment';
import {CozyKitchenSet} from '../locations/CozyKitchenSet';
import {CastCharacter} from '../components/CastCharacter';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import type {CastMap} from '../assets/catalog';
import {
  StepStripShoes,
  CrosswalkStripesProp,
  SpilledCoffeeProp,
  RollingBasketballProp,
  SwivelChairProp,
  SkateboardProp,
  DeliveryTruckProp,
  ReserveHeelTagProp,
} from '../locations/FootstepsProps';
import {cinematicEase, impactShake2D} from '../animation/gsapEasing';

export const HUNDRED_FOOTSTEPS_DURATION = cuesData.durationInFrames;

export const HUNDRED_FOOTSTEPS_DEFAULT_CAST: CastMap = {
  protagonist: {kind: 'huss'},
  mom: {
    kind: 'imported',
    jobId: 'mf-1797184548297-642594',
    robloxId: '8175275955',
    name: 'Mimi',
    glbPath: 'assets/imported-avatars/mf-1797184548297-642594/model.glb',
  },
  mrbeast: {
    kind: 'imported',
    jobId: 'mf-craft-mrbeast',
    robloxId: '111843955668344',
    name: 'MrBeast',
    glbPath: 'assets/imported-avatars/mf-craft-mrbeast/model.glb',
  },
  bacon: {
    kind: 'imported',
    jobId: 'mf-1797173430274-1cfc6e',
    robloxId: '3546110976',
    name: 'Bacon',
    glbPath: 'assets/imported-avatars/mf-1797173430274-1cfc6e/model.glb',
  },
  builderman: {
    kind: 'imported',
    jobId: 'mf-1797169488473-894c75',
    robloxId: '156',
    name: 'builderman',
    glbPath: 'assets/imported-avatars/mf-1797169488473-894c75/model.glb',
  },
  sakura: {
    kind: 'imported',
    jobId: 'mf-1797173206554-7db398',
    robloxId: '5763563692',
    name: 'Sakura',
    glbPath: 'assets/imported-avatars/mf-1797173206554-7db398/model.glb',
  },
  ethan: {
    kind: 'imported',
    jobId: 'mf-craft-1797220234375-c21ea4',
    robloxId: '140056807520672',
    name: 'Ethan',
    glbPath: 'assets/imported-avatars/mf-craft-1797220234375-c21ea4/model.glb',
  },
  kelly: {
    kind: 'imported',
    jobId: 'mf-1797173977429-63731f',
    robloxId: '3804221657',
    name: 'Kelly',
    glbPath: 'assets/imported-avatars/mf-1797173977429-63731f/model.glb',
  },
};

export interface HundredFootstepsProps {
  castMap?: CastMap;
  hideCaptions?: boolean;
}

type V3 = [number, number, number];
type SetStage = 'japan_day' | 'kitchen' | 'japan_sunset' | 'japan_night' | 'macro_tag' | 'japan_dawn';

interface ShotDef {
  id: string;
  start: number;
  end: number;
  stage: SetStage;
  camStart: V3;
  camEnd: V3;
  lookStart: V3;
  lookEnd: V3;
  fov: number;
  shakeAmp?: number;
  rollDeg?: number;
  linear?: boolean;
}

// 26 decoupled information-driven shots (~2.05s avg) across City of Japan & CozyKitchenSet!
const SHOTS: ShotDef[] = [
  // === ACT 1: HOOK & LIVELY JAPANESE BOULEVARD (f0–398, 0–13.3s) ===
  // s01: Ethan freezes mid-step on the Tokyo crosswalk, spilling his coffee while Huss reacts behind right
  {id: 's01_hook_statue', start: 0, end: 68, stage: 'japan_day', camStart: [-3.2, 3.2, 8.4], camEnd: [-2.2, 3.0, 7.2], lookStart: [0.3, 2.4, -0.4], lookEnd: [0.2, 2.3, -0.4], fov: 54, shakeAmp: 0.12},
  // s02: Tight low-angle ankle & spilled coffee insert as Ethan's bars snap dark
  {id: 's02_hook_ankle_coffee', start: 68, end: 118, stage: 'japan_day', camStart: [1.8, 1.25, 2.4], camEnd: [1.3, 1.05, 1.8], lookStart: [-0.2, 0.35, -0.5], lookEnd: [0.1, 0.25, -0.3], fov: 48},
  // s03: OTS past frozen Ethan onto Huss explaining the 100-step rule down the avenue
  {id: 's03_hook_huss_ots', start: 118, end: 196, stage: 'japan_day', camStart: [2.2, 3.4, 8.6], camEnd: [2.8, 3.3, 7.6], lookStart: [4.6, 2.7, 1.6], lookEnd: [4.6, 2.8, 1.6], fov: 50},

  // s04: MrBeast rolling smoothly down the Japanese boulevard in an executive swivel chair holding coffee!
  {id: 's04_mrbeast_roll_track', start: 196, end: 262, stage: 'japan_day', camStart: [-6.6, 2.9, 7.8], camEnd: [-0.6, 2.9, 7.8], lookStart: [-7.2, 2.2, 1.2], lookEnd: [-1.2, 2.2, 1.2], fov: 54, linear: true},
  // s05: Cocky close-up tracking MrBeast flexing "Zero steps spent!" as Huss watches from the north curb
  {id: 's05_mrbeast_flex_cu', start: 262, end: 312, stage: 'japan_day', camStart: [-0.2, 3.0, 6.2], camEnd: [3.2, 3.0, 6.2], lookStart: [-1.2, 2.3, 1.2], lookEnd: [2.2, 2.3, 1.2], fov: 50, linear: true},

  // s06: Bacon launching a full airborne mega-leap backflip across the zebra stripes while Sakura skateboards behind!
  {id: 's06_bacon_megaleap', start: 312, end: 364, stage: 'japan_day', camStart: [0.0, 3.1, 11.4], camEnd: [0.6, 3.3, 10.4], lookStart: [-0.6, 2.8, -0.8], lookEnd: [1.2, 2.7, -0.8], fov: 56},
  // s07: Bacon sticking the landing proud & loud
  {id: 's07_bacon_land_flex', start: 364, end: 398, stage: 'japan_day', camStart: [4.8, 3.0, 6.4], camEnd: [4.4, 2.9, 5.6], lookStart: [3.2, 2.4, 0.0], lookEnd: [3.2, 2.5, 0.0], fov: 50, shakeAmp: 0.1},

  // === ACT 2: COZY KITCHEN HOME CONTRAST WITH MOM (MIMI) (f398–664, 13.3–22.1s) ===
  // s08: Warm tungsten timber kitchen — Huss turns in front of the table as Mimi walks slowly in
  {id: 's08_kitchen_establish', start: 398, end: 468, stage: 'kitchen', camStart: [0.0, 4.2, 11.6], camEnd: [0.0, 3.9, 10.6], lookStart: [0.0, 2.5, 1.6], lookEnd: [-0.1, 2.5, 1.6], fov: 58},
  // s09: Tight floor insert on Mimi's heels flashing 1 critical red bar on the warm wood planks
  {id: 's09_kitchen_red_heel', start: 468, end: 512, stage: 'kitchen', camStart: [0.6, 1.2, 5.4], camEnd: [0.9, 1.05, 4.7], lookStart: [1.9, 0.3, 2.2], lookEnd: [1.9, 0.3, 2.2], fov: 46},
  // s10: Medium close-up on Huss asking worriedly across the dining room
  {id: 's10_kitchen_huss_worried', start: 512, end: 550, stage: 'kitchen', camStart: [-0.2, 3.5, 7.2], camEnd: [-0.5, 3.4, 6.5], lookStart: [-2.2, 2.9, 2.2], lookEnd: [-2.2, 2.9, 2.2], fov: 48},
  // s11: Warm OTS close-up on Mimi (Mom) smiling softly with a cup, reassuring Huss
  {id: 's11_kitchen_mimi_warm', start: 550, end: 632, stage: 'kitchen', camStart: [-0.2, 3.6, 6.8], camEnd: [0.3, 3.5, 6.0], lookStart: [1.9, 2.9, 2.2], lookEnd: [1.9, 3.0, 2.2], fov: 48},
  // s12: Silent listener reaction cut on Huss watching Mom thoughtfully
  {id: 's12_kitchen_huss_react', start: 632, end: 664, stage: 'kitchen', camStart: [-0.5, 3.5, 6.6], camEnd: [-0.7, 3.4, 6.1], lookStart: [-2.2, 2.9, 2.2], lookEnd: [-2.2, 2.9, 2.2], fov: 48},

  // === ACT 3: SUNSET BOULEVARD CRISIS & MOM'S SACRIFICE (f664–1148, 22.1–38.3s) ===
  // s13: Golden-hour Tokyo intersection — Huss chases his bouncing basketball into the lane and locks solid!
  {id: 's13_sunset_ball_freeze', start: 664, end: 726, stage: 'japan_sunset', camStart: [3.6, 3.2, 8.2], camEnd: [1.4, 3.0, 6.8], lookStart: [1.2, 2.2, 0.0], lookEnd: [0.0, 2.2, 0.0], fov: 54, shakeAmp: 0.14},
  // s14: Low-angle close-up as Huss's ankle strips snap pitch-black on the white crosswalk stripe
  {id: 's14_sunset_shoes_dead', start: 726, end: 768, stage: 'japan_sunset', camStart: [1.8, 1.15, 2.6], camEnd: [1.3, 0.98, 2.0], lookStart: [0.2, 0.3, 0.0], lookEnd: [0.2, 0.3, 0.0], fov: 46, shakeAmp: 0.12},
  // s15: Dutch-angle (-7 deg) low threat shot down the 160-stud Japanese sunset avenue as the red truck charges!
  {id: 's15_truck_avenue_charge', start: 768, end: 810, stage: 'japan_sunset', camStart: [4.8, 2.5, 4.4], camEnd: [3.8, 2.3, 3.8], lookStart: [-16.0, 2.4, -0.4], lookEnd: [-12.0, 2.4, -0.2], fov: 58, rollDeg: -7, shakeAmp: 0.18},
  // s16: Builderman & Kelly on the north sidewalk — Builderman looks at his 1 red bar and backs away!
  {id: 's16_builderman_backs_off', start: 810, end: 896, stage: 'japan_sunset', camStart: [3.2, 3.1, 2.6], camEnd: [3.6, 3.0, 1.8], lookStart: [5.4, 2.3, -5.0], lookEnd: [5.4, 2.2, -5.7], fov: 54},
  // s17: Tight panic close-up on Huss snapping his head toward the oncoming truck headlights
  {id: 's17_huss_panic_cu', start: 896, end: 938, stage: 'japan_sunset', camStart: [1.8, 3.3, 3.2], camEnd: [1.4, 3.2, 2.7], lookStart: [0.2, 2.9, 0.0], lookEnd: [0.2, 2.9, 0.0], fov: 46, rollDeg: 5, shakeAmp: 0.12},
  // s18: Whip-track (+6 deg Dutch) as Mimi sprints full-tilt off the south curb into the avenue!
  {id: 's18_mimi_sprints_lane', start: 938, end: 969, stage: 'japan_sunset', camStart: [4.2, 2.8, 7.8], camEnd: [3.2, 2.7, 5.2], lookStart: [0.2, 2.4, 5.2], lookEnd: [0.2, 2.4, 1.8], fov: 54, rollDeg: 6, shakeAmp: 0.16},
  // s19: Dynamic collision! Mimi shoves Huss tumbling (knockback_fall) clear as the truck screeches & swerves!
  {id: 's19_shove_knockback', start: 969, end: 1036, stage: 'japan_sunset', camStart: [4.8, 3.2, 6.2], camEnd: [4.4, 3.0, 5.4], lookStart: [-0.8, 2.2, -1.2], lookEnd: [0.2, 2.0, -1.6], fov: 58, rollDeg: -5, shakeAmp: 0.25},
  // s20: Dramatic low-angle side hero shot — Mimi locked solid mid-stride inches from the truck's chrome bumper!
  {id: 's20_mimi_locked_bumper', start: 1036, end: 1098, stage: 'japan_sunset', camStart: [2.2, 2.5, 8.2], camEnd: [1.8, 2.6, 7.2], lookStart: [-1.4, 2.2, 0.4], lookEnd: [-0.8, 2.3, 0.4], fov: 56},
  // s21: Quiet close-up on frozen Mimi's face & dark heels as golden light fades
  {id: 's21_mimi_frozen_cu', start: 1098, end: 1150, stage: 'japan_sunset', camStart: [1.6, 3.3, 4.8], camEnd: [1.3, 3.2, 4.2], lookStart: [0.2, 2.9, 0.3], lookEnd: [0.2, 2.9, 0.3], fov: 46},

  // === ACT 4: STARRY NIGHT BOULEVARD & BRASS HEEL TWIST (f1150–1424, 38.3–47.5s) ===
  // s22: Quiet night over City of Japan — Huss kneels beside frozen Mimi and notices his own heel
  {id: 's22_night_kneel_inspect', start: 1150, end: 1280, stage: 'japan_night', camStart: [0.4, 3.2, 9.6], camEnd: [0.8, 2.9, 8.2], lookStart: [0.2, 2.2, 0.2], lookEnd: [0.4, 2.0, 0.3], fov: 56},
  // s23: Crisp macro insert of the glowing brass chip under Huss's heel: TRANSFER: FROM MOM / +30 STEPS / DAY
  {id: 's23_macro_heel_truth', start: 1280, end: 1372, stage: 'macro_tag', camStart: [0.0, 1.38, 3.5], camEnd: [0.0, 1.15, 2.65], lookStart: [0.0, 0.62, -1.0], lookEnd: [0.0, 0.58, -1.0], fov: 42},
  // s24: Emotional close-up on Huss looking up at frozen Mimi under the starry sky
  {id: 's24_night_huss_emotion', start: 1372, end: 1424, stage: 'japan_night', camStart: [0.8, 2.9, 5.2], camEnd: [1.0, 3.0, 4.6], lookStart: [2.0, 2.5, 0.4], lookEnd: [2.0, 2.7, 0.4], fov: 46},

  // === ACT 5: SUNRISE UNFREEZE & WALK HOME TOGETHER (f1424–1604, 47.5–53.44s) ===
  // s25: Morning sunlight washes the boulevard — cyan bars ignite, Mimi unfreezes and smiles warmly at Huss!
  {id: 's25_dawn_unfreeze_duo', start: 1424, end: 1532, stage: 'japan_dawn', camStart: [0.1, 3.1, 11.4], camEnd: [0.1, 3.0, 10.2], lookStart: [0.1, 2.4, 0.0], lookEnd: [0.1, 2.5, 0.0], fov: 55},
  // s26: Rising crane pull-back down the sunlit Japanese boulevard as Mom & Huss walk home side-by-side!
  {id: 's26_dawn_walk_crane', start: 1532, end: 1604, stage: 'japan_dawn', camStart: [0.4, 3.2, 8.2], camEnd: [1.2, 5.2, 12.6], lookStart: [0.2, 2.3, -1.2], lookEnd: [0.4, 2.5, -3.5], fov: 56},
];

const ShotCam: React.FC<{shot: ShotDef}> = ({shot}) => {
  const frame = useCurrentFrame();
  const {camera, gl, scene} = useThree();
  useLayoutEffect(() => {
    const dur = Math.max(1, shot.end - shot.start);
    const rawT = Math.min(1, Math.max(0, (frame - shot.start) / dur));
    const p = shot.linear ? rawT : cinematicEase(rawT);
    const [sx, sy] = shot.shakeAmp ? impactShake2D(Math.min(1, (frame - shot.start) / 14), shot.shakeAmp) : [0, 0];

    camera.up.set(0, 1, 0);
    camera.position.set(
      interpolate(p, [0, 1], [shot.camStart[0], shot.camEnd[0]]) + sx,
      interpolate(p, [0, 1], [shot.camStart[1], shot.camEnd[1]]) + sy,
      interpolate(p, [0, 1], [shot.camStart[2], shot.camEnd[2]]),
    );
    camera.lookAt(
      interpolate(p, [0, 1], [shot.lookStart[0], shot.lookEnd[0]]),
      interpolate(p, [0, 1], [shot.lookStart[1], shot.lookEnd[1]]),
      interpolate(p, [0, 1], [shot.lookStart[2], shot.lookEnd[2]]),
    );
    if (shot.rollDeg) {
      camera.rotateZ((shot.rollDeg * Math.PI) / 180);
    }
    if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      (camera as THREE.PerspectiveCamera).fov = shot.fov;
      camera.updateProjectionMatrix();
    }
    gl.render(scene, camera);
  }, [frame, shot, camera, gl, scene]);
  return null;
};

export const HundredFootstepsShort: React.FC<HundredFootstepsProps> = ({
  castMap = HUNDRED_FOOTSTEPS_DEFAULT_CAST,
  hideCaptions = false,
}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const shot = SHOTS.find((s) => frame >= s.start && frame < s.end) || SHOTS[SHOTS.length - 1];
  const speechEnv = (cuesData.speechEnvelope || []) as number[];
  const speechLevel = speechEnv[Math.min(speechEnv.length - 1, frame)] || 0;
  const activeBeat = cuesData.beatTimings.find((b) => frame >= b.startFrame && frame < b.endFrame);
  const isSpeaking = (roleSpeaker: string) =>
    Boolean(activeBeat && activeBeat.speaker === roleSpeaker && speechLevel > 0.07);

  // === ACT 1 TRAJECTORIES ===
  const ethanStepZ = interpolate(frame, [0, 14], [-1.8, -0.8], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const ethanFrozen = frame >= 14;
  const coffeeFall = interpolate(frame, [14, 34], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

  const beastX = interpolate(frame, [196, 312], [-7.4, 2.4], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const skateX = interpolate(frame, [312, 398], [6.8, -6.4], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const leapT = interpolate(frame, [316, 362], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const baconX = interpolate(leapT, [0, 1], [-3.6, 3.2]);
  const baconY = Math.sin(leapT * Math.PI) * 2.45;

  // === ACT 2 KITCHEN TRAJECTORIES (Huss at [-2.2, 0, 2.2], Mimi walks [4.2 -> 1.9, 0, 2.2]: >= 4.1 studs apart & clear of table/chairs!) ===
  const mimiKitchenX = interpolate(frame, [398, 466], [4.2, 1.9], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

  // === ACT 3 SUNSET CRISIS TRAJECTORIES ===
  const ballX = interpolate(frame, [664, 755], [2.4, -4.8], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const ballY = 0.48 + Math.abs(Math.sin((frame - 664) * 0.28)) * Math.max(0, 1 - (frame - 664) / 95) * 0.85;
  const hussSunsetRunX = interpolate(frame, [664, 710], [3.6, 0.2], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const hussKnocked = frame >= 972;
  const hussSunsetX = hussKnocked
    ? interpolate(frame, [972, 1014], [0.2, 2.2], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
    : hussSunsetRunX;
  const hussSunsetZ = hussKnocked
    ? interpolate(frame, [972, 1014], [0.0, -4.8], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
    : 0.0;

  const buildermanBackZ = interpolate(frame, [825, 885], [-4.6, -5.7], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const mimiSprintZ = interpolate(frame, [938, 972], [6.6, 0.3], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const mimiLocked = frame >= 984;

  const truckX =
    frame < 810
      ? interpolate(frame, [768, 810], [-29.0, -16.5], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
      : frame < 969
        ? -16.5
        : interpolate(frame, [969, 1024], [-13.8, -5.6], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const truckZ =
    frame >= 969
      ? interpolate(frame, [969, 1024], [-0.2, 1.35], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
      : -0.2;
  const truckYaw =
    frame >= 969
      ? Math.PI / 2 - interpolate(frame, [969, 1024], [0, 0.16], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
      : Math.PI / 2;
  const truckPitch =
    frame >= 975 && frame < 1036
      ? Math.sin(interpolate(frame, [975, 1036], [0, Math.PI], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})) * 0.07
      : 0;

  // === ACT 5 DAWN WALK HOME ===
  const dawnWalkZ =
    frame >= 1534
      ? interpolate(frame, [1534, 1604], [0.0, -4.4], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
      : 0.0;

  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <Audio src={staticFile('audio/hundred-footsteps.wav')} />
      <ThreeCanvas width={width} height={height} shadows dpr={1} gl={{antialias: true}}>
        <ShotCam shot={shot} />

        {/* === STAGE 1: CITY OF JAPAN (DAY) — ACT 1 === */}
        {shot.stage === 'japan_day' && (
          <>
            <ImportedMapEnvironment slug="city-of-japan" skyMode="day" />
            <CrosswalkStripesProp position={[0, 0.09, 0]} />

            {/* Hook (f0–196): Ethan freezes on step 101 + drops coffee while Huss explains & Kelly strolls behind */}
            {frame < 196 && (
              <>
                <CastCharacter
                  roleName="Ethan"
                  castRef={castMap.ethan}
                  position={[-0.4, 0.02, ethanStepZ]}
                  rotation={[0, 0.18, 0]}
                  pose={ethanFrozen ? 'shocked' : 'walk'}
                  prevPose={ethanFrozen ? 'walk' : null}
                  poseStartFrame={ethanFrozen ? 14 : 0}
                  faceExpression={ethanFrozen ? 'shocked' : 'happy'}
                  performance={{prop: ethanFrozen ? undefined : 'cup'}}
                />
                <StepStripShoes
                  position={[-0.4, 0.02, ethanStepZ]}
                  state={ethanFrozen ? 'frozen_dead' : 'critical_red'}
                  bars={ethanFrozen ? 0 : 1}
                  rotationY={0.18}
                />
                {ethanFrozen && (
                  <SpilledCoffeeProp position={[-0.05, 0.02, ethanStepZ + 0.35]} fallProgress={coffeeFall} />
                )}

                <CastCharacter
                  roleName="Huss"
                  castRef={castMap.protagonist}
                  position={[4.6, 0.02, 1.6]}
                  rotation={[0, -0.45, 0]}
                  pose={isSpeaking('huss') ? 'talk' : 'point'}
                  prevPose="idle"
                  poseStartFrame={18}
                  headYawOffset={frame < 118 ? -0.35 : 0.08}
                  faceExpression={frame < 70 ? 'shocked' : 'focused'}
                  performance={{speaking: isSpeaking('huss'), speechLevel}}
                />
                <StepStripShoes position={[4.6, 0.02, 1.6]} state="full" bars={4} rotationY={-0.45} />

                {/* Background pedestrian Kelly giving living city depth (>= 6.5 studs away) */}
                <CastCharacter
                  roleName="Kelly"
                  castRef={castMap.kelly}
                  position={[-5.4, 0.02, -5.8]}
                  rotation={[0, 0.75, 0]}
                  pose="glance_turn"
                  faceExpression="shocked"
                  amplitude={0.65}
                />
                <StepStripShoes position={[-5.4, 0.02, -5.8]} state="full" bars={3} rotationY={0.75} />
              </>
            )}

            {/* Beat 2 (f196–312): MrBeast rolling down the avenue on an executive swivel chair holding coffee! */}
            {frame >= 196 && frame < 312 && (
              <>
                <SwivelChairProp position={[beastX, 0.02, 1.2]} rotationY={Math.PI / 2} wheelSpin={frame * 0.25} />
                <CastCharacter
                  roleName="MrBeast"
                  castRef={castMap.mrbeast}
                  position={[beastX, 0.42, 1.2]}
                  rotation={[0, Math.PI / 2, 0]}
                  pose="sit"
                  headYawOffset={frame >= 255 ? -0.42 : -0.15}
                  faceExpression={frame >= 265 ? 'smug' : 'happy'}
                  performance={{
                    speaking: isSpeaking('mrbeast'),
                    speechLevel,
                    prop: 'cup',
                    seated: true,
                  }}
                />
                <StepStripShoes
                  position={[beastX + 0.55, 0.22, 1.2]}
                  state="full"
                  bars={4}
                  rotationY={Math.PI / 2}
                />

                {/* Huss watching in disbelief from the north curb (5.6 studs north of MrBeast!) */}
                <CastCharacter
                  roleName="Huss"
                  castRef={castMap.protagonist}
                  position={[-0.8, 0.02, -4.4]}
                  rotation={[0, 0.15, 0]}
                  pose="shrug"
                  prevPose="idle"
                  poseStartFrame={210}
                  headYawOffset={interpolate(frame, [196, 312], [-0.45, 0.45])}
                  faceExpression="deadpan"
                />
                <StepStripShoes position={[-0.8, 0.02, -4.4]} state="full" bars={4} rotationY={0.15} />
              </>
            )}

            {/* Beat 3 (f312–398): Bacon doing an airborne backflip mega-leap while Sakura skateboards behind! */}
            {frame >= 312 && frame < 398 && (
              <>
                <CastCharacter
                  roleName="Bacon"
                  castRef={castMap.bacon}
                  position={[baconX, 0.02 + baconY, 0.0]}
                  rotation={[0, frame < 364 ? Math.PI / 2 : 0.25, 0]}
                  pose={frame < 364 ? 'jump_cheer' : 'talk'}
                  prevPose={frame < 364 ? 'idle' : 'jump_cheer'}
                  poseStartFrame={frame < 364 ? 316 : 364}
                  clipId={frame >= 316 && frame < 362 ? 'backflip' : null}
                  clipStartFrame={316}
                  clipSpeed={1.25}
                  faceExpression={frame < 364 ? 'focused' : 'smug'}
                  performance={{speaking: isSpeaking('bacon'), speechLevel}}
                />
                <StepStripShoes
                  position={[baconX, 0.02 + baconY, 0.0]}
                  state="low_yellow"
                  bars={2}
                  rotationY={frame < 364 ? Math.PI / 2 : 0.25}
                />

                {/* Sakura gliding smoothly along the north lane on a skateboard (5.6 studs behind Bacon!) */}
                <SkateboardProp position={[skateX, 0.02, -5.6]} rotationY={-Math.PI / 2} wheelSpin={-frame * 0.35} />
                <CastCharacter
                  roleName="Sakura"
                  castRef={castMap.sakura}
                  position={[skateX, 0.26, -5.6]}
                  rotation={[0, -Math.PI / 2, 0]}
                  pose="wave"
                  faceExpression="happy"
                  amplitude={0.7}
                />
                <StepStripShoes position={[skateX, 0.26, -5.6]} state="full" bars={4} rotationY={-Math.PI / 2} />
              </>
            )}
          </>
        )}

        {/* === STAGE 2: COZY KITCHEN SET — ACT 2 HOME WITH MOM (MIMI) === */}
        {shot.stage === 'kitchen' && (
          <>
            <CozyKitchenSet outsideMood="winter_night" />

            {/* Huss standing in front-left of the warm wooden dining table (-2.2, 0.03, 2.2) */}
            <CastCharacter
              roleName="Huss"
              castRef={castMap.protagonist}
              position={[-2.2, 0.03, 2.2]}
              rotation={[0, 0.55, 0]}
              pose={
                frame < 468
                  ? 'glance_turn'
                  : frame < 550
                    ? 'point'
                    : 'idle'
              }
              prevPose={frame < 550 ? 'glance_turn' : 'point'}
              poseStartFrame={frame < 468 ? 402 : frame < 550 ? 470 : 552}
              headYawOffset={-0.18}
              headPitchOffset={frame >= 468 && frame < 520 ? 0.22 : 0}
              faceExpression={frame < 550 ? 'shocked' : 'focused'}
              performance={{speaking: isSpeaking('huss'), speechLevel}}
            />
            <StepStripShoes position={[-2.2, 0.03, 2.2]} state="full" bars={3} rotationY={0.55} />

            {/* Mimi (Mom) walking slowly in on 1 blinking red bar (+1.9, 0.03, 2.2 -> 4.1 studs from Huss, clear of chairs!) */}
            <CastCharacter
              roleName="Mom (Mimi)"
              castRef={castMap.mom}
              position={[mimiKitchenX, 0.03, 2.2]}
              rotation={[0, frame < 466 ? -Math.PI / 2 : -0.55, 0]}
              pose={frame < 466 ? 'walk' : isSpeaking('mom') ? 'talk' : 'idle'}
              prevPose={frame < 466 ? null : 'walk'}
              poseStartFrame={frame < 466 ? 398 : 466}
              headYawOffset={frame >= 466 ? 0.16 : 0}
              faceExpression="happy"
              performance={{
                speaking: isSpeaking('mom'),
                speechLevel,
                prop: frame >= 548 ? 'cup' : undefined,
              }}
            />
            <StepStripShoes
              position={[mimiKitchenX, 0.03, 2.2]}
              state="critical_red"
              bars={1}
              rotationY={frame < 466 ? -Math.PI / 2 : -0.55}
            />
          </>
        )}

        {/* === STAGE 3: CITY OF JAPAN (SUNSET) — ACT 3 CROSSWALK CRISIS === */}
        {shot.stage === 'japan_sunset' && (
          <>
            <ImportedMapEnvironment slug="city-of-japan" skyMode="sunset" />
            <CrosswalkStripesProp position={[0, 0.09, 0]} />

            {/* Bouncing orange basketball rolling across the intersection */}
            {frame < 810 && (
              <RollingBasketballProp position={[ballX, ballY, -0.6]} spin={(frame - 664) * 0.22} />
            )}

            {/* Huss: chases ball -> freezes solid at f710 -> knocked clear onto north curb at f972! */}
            <CastCharacter
              roleName="Huss"
              castRef={castMap.protagonist}
              position={[hussSunsetX, 0.02, hussSunsetZ]}
              rotation={[
                0,
                hussKnocked
                  ? 0.25
                  : frame < 710
                    ? -Math.PI / 2
                    : frame >= 810 && frame < 896
                      ? 0.55
                      : -0.35,
                0,
              ]}
              pose={
                hussKnocked
                  ? 'knocked_down'
                  : frame < 710
                    ? 'run'
                    : frame >= 768 && frame < 810
                      ? 'cower'
                      : 'shocked'
              }
              prevPose={frame < 710 ? null : 'run'}
              poseStartFrame={hussKnocked ? 972 : frame < 710 ? 664 : 710}
              clipId={frame >= 972 && frame < 1030 ? 'knockback_fall' : null}
              clipStartFrame={972}
              clipSpeed={1.15}
              headYawOffset={frame >= 896 && frame < 968 ? -0.52 : 0}
              faceExpression={frame < 710 ? 'focused' : 'scared'}
              performance={{speaking: isSpeaking('huss'), speechLevel}}
            />
            {!hussKnocked && (
              <StepStripShoes
                position={[hussSunsetX, 0.02, hussSunsetZ]}
                state={frame >= 710 ? 'frozen_dead' : 'critical_red'}
                bars={frame >= 710 ? 0 : 1}
                rotationY={frame < 710 ? -Math.PI / 2 : -0.35}
              />
            )}

            {/* Builderman & Kelly on the north sidewalk refusing to spend step 100 */}
            {frame >= 805 && frame < 938 && (
              <>
                <CastCharacter
                  roleName="Builderman"
                  castRef={castMap.builderman}
                  position={[4.8, 0.02, buildermanBackZ]}
                  rotation={[0, -0.35, 0]}
                  pose={frame < 842 ? 'hesitate' : 'shrug'}
                  prevPose="idle"
                  poseStartFrame={812}
                  headPitchOffset={frame < 835 ? 0.35 : 0.05}
                  faceExpression="scared"
                  performance={{speaking: isSpeaking('builderman'), speechLevel}}
                />
                <StepStripShoes
                  position={[4.8, 0.02, buildermanBackZ]}
                  state="critical_red"
                  bars={1}
                  rotationY={-0.35}
                />

                <CastCharacter
                  roleName="Kelly"
                  castRef={castMap.kelly}
                  position={[8.4, 0.02, -5.6]}
                  rotation={[0, -0.55, 0]}
                  pose="cower"
                  faceExpression="shocked"
                />
                <StepStripShoes position={[8.4, 0.02, -5.6]} state="low_yellow" bars={2} rotationY={-0.55} />
              </>
            )}

            {/* Mimi (Mom) sprinting off the south curb at f938, shoving Huss clear, and freezing on step 100! */}
            {frame >= 938 && (
              <>
                <CastCharacter
                  roleName="Mom (Mimi)"
                  castRef={castMap.mom}
                  position={[0.2, 0.02, mimiSprintZ]}
                  rotation={[0, mimiLocked ? -0.45 : Math.PI, 0]}
                  pose={mimiLocked ? 'shocked' : frame >= 969 ? 'point' : 'run'}
                  prevPose={mimiLocked ? 'point' : 'run'}
                  poseStartFrame={mimiLocked ? 984 : 938}
                  amplitude={mimiLocked ? 0.04 : 1.15}
                  faceExpression={mimiLocked ? 'wince' : 'focused'}
                  performance={{speaking: isSpeaking('mom'), speechLevel}}
                />
                <StepStripShoes
                  position={[0.2, 0.02, mimiSprintZ]}
                  state={mimiLocked ? 'frozen_dead' : 'critical_red'}
                  bars={mimiLocked ? 0 : 1}
                  rotationY={mimiLocked ? -0.45 : Math.PI}
                />
              </>
            )}

            {/* Speeding red Japanese delivery truck charging down the avenue & screeching to a halt! */}
            {frame >= 768 && (
              <DeliveryTruckProp
                position={[truckX, 0.02, truckZ]}
                rotationY={truckYaw}
                wheelSpin={frame < 1024 ? frame * 0.45 : 1024 * 0.45}
                pitchTilt={truckPitch}
              />
            )}
          </>
        )}

        {/* === STAGE 4: CITY OF JAPAN (NIGHT) — ACT 4 KNEEL & TWIST === */}
        {shot.stage === 'japan_night' && (
          <>
            <ImportedMapEnvironment slug="city-of-japan" skyMode="night" />
            <CrosswalkStripesProp position={[0, 0.09, 0]} />
            {/* Warm streetlamp pool illuminating Mimi & kneeling Huss */}
            <pointLight position={[0.4, 6.2, 2.4]} intensity={14} distance={18} color="#fde68a" />

            {/* Frozen Mimi standing rigid on the quiet night crosswalk (-1.6, 0, 0.0) */}
            <CastCharacter
              roleName="Mom (Mimi)"
              castRef={castMap.mom}
              position={[-1.6, 0.02, 0.0]}
              rotation={[0, 0.25, 0]}
              pose="shocked"
              amplitude={0.02}
              faceExpression="closed_eyes"
            />
            <StepStripShoes position={[-1.6, 0.02, 0.0]} state="frozen_dead" bars={0} rotationY={0.25} />

            {/* Huss kneeling 3.6 studs away (+2.0, 0, 0.4), inspecting his own heel then looking up at Mom */}
            <CastCharacter
              roleName="Huss"
              castRef={castMap.protagonist}
              position={[2.0, 0.02, 0.4]}
              rotation={[0, -0.55, 0]}
              pose="kneel_inspect"
              prevPose="idle"
              poseStartFrame={1152}
              clipId={frame < 1208 ? 'pickup_ground' : null}
              clipStartFrame={1152}
              clipSpeed={0.85}
              headPitchOffset={frame < 1372 ? 0.38 : -0.18}
              headYawOffset={frame < 1372 ? 0.1 : 0.35}
              faceExpression="sad"
              performance={{speaking: isSpeaking('huss'), speechLevel}}
            />
            <StepStripShoes position={[2.0, 0.02, 0.4]} state="frozen_dead" bars={0} rotationY={-0.55} />
          </>
        )}

        {/* === STAGE 5: MACRO BRASS HEEL TRANSFER CHIP REVEAL === */}
        {shot.stage === 'macro_tag' && (
          <group position={[0, 0, -1.0]}>
            <color attach="background" args={['#090d16']} />
            <ambientLight intensity={0.78} color="#fde68a" />
            <pointLight position={[0, 2.5, 2.3]} intensity={2.6} color="#fef3c7" distance={10} />
            <ReserveHeelTagProp position={[0, 0.08, 0]} scale={1.15} />
          </group>
        )}

        {/* === STAGE 6: CITY OF JAPAN (DAWN SUNRISE) — ACT 5 FINALE === */}
        {shot.stage === 'japan_dawn' && (
          <>
            <ImportedMapEnvironment slug="city-of-japan" skyMode="day" />
            <CrosswalkStripesProp position={[0, 0.09, 0]} />

            {/* Mimi unfreezes at sunrise, glowing 4-bar cyan, turning warmly to Huss & walking home! */}
            <CastCharacter
              roleName="Mom (Mimi)"
              castRef={castMap.mom}
              position={[-1.7, 0.02, dawnWalkZ]}
              rotation={[0, frame >= 1534 ? Math.PI : 0.42, 0]}
              pose={frame >= 1534 ? 'walk' : isSpeaking('mom') ? 'talk' : 'wave'}
              prevPose={frame >= 1534 ? 'talk' : 'shocked'}
              poseStartFrame={frame >= 1534 ? 1534 : 1426}
              headYawOffset={frame >= 1534 ? -0.22 : 0.25}
              faceExpression="happy"
              performance={{speaking: isSpeaking('mom'), speechLevel}}
            />
            <StepStripShoes
              position={[-1.7, 0.02, dawnWalkZ]}
              state="dawn_reset"
              bars={4}
              rotationY={frame >= 1534 ? Math.PI : 0.42}
            />

            {/* Huss 3.6 studs beside Mimi (+1.9, 0, dawnWalkZ), smiling & walking home together! */}
            <CastCharacter
              roleName="Huss"
              castRef={castMap.protagonist}
              position={[1.9, 0.02, dawnWalkZ]}
              rotation={[0, frame >= 1534 ? Math.PI : -0.45, 0]}
              pose={frame >= 1534 ? 'walk' : 'talk'}
              prevPose={frame >= 1534 ? 'talk' : 'kneel_inspect'}
              poseStartFrame={frame >= 1534 ? 1534 : 1426}
              headYawOffset={frame >= 1534 ? 0.22 : -0.25}
              faceExpression="happy"
              performance={{speaking: isSpeaking('huss'), speechLevel}}
            />
            <StepStripShoes
              position={[1.9, 0.02, dawnWalkZ]}
              state="dawn_reset"
              bars={4}
              rotationY={frame >= 1534 ? Math.PI : -0.45}
            />

            {/* Morning commuters strolling far down the Japanese boulevard for living city depth */}
            <CastCharacter
              roleName="Sakura"
              castRef={castMap.sakura}
              position={[-6.4, 0.02, -14.0]}
              rotation={[0, 0.2, 0]}
              pose="walk"
              faceExpression="happy"
              amplitude={0.7}
            />
            <CastCharacter
              roleName="Ethan"
              castRef={castMap.ethan}
              position={[6.8, 0.02, -16.5]}
              rotation={[0, -0.3, 0]}
              pose="jump_cheer"
              faceExpression="happy"
              amplitude={0.8}
            />
          </>
        )}
      </ThreeCanvas>

      {/* Clean captions ONLY — zero floating cards, head badges, or emojis */}
      {!hideCaptions && (
        <ShortsHUD
          captions={cuesData.captions as CaptionCue[]}
          style="viral_red"
          topPercent={66}
        />
      )}
    </AbsoluteFill>
  );
};

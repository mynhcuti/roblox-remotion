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
import cuesData from '../data/sneeze-body-swap-cues.json';
import {ImportedMapEnvironment} from '../locations/ImportedMapEnvironment';
import {ClassroomSet} from '../locations/ClassroomSet';
import {MayorsVault} from '../locations/MayorsVault';
import {CrosswalkStripesProp} from '../locations/FootstepsProps';
import {
  SoulSwapBeamVfx,
  SneezeCloudPuff,
  PepperShakerProp,
  CatFurBallProp,
  LaserSafeRingProp,
  TacticalGasMaskProp,
  DetonatorRemoteProp,
  StreetPepperVentsVfx,
  AntiSneezeBunkerSet,
} from '../locations/SneezeSwapProps';
import {CastCharacter} from '../components/CastCharacter';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import type {CastMap} from '../assets/catalog';
import {cinematicEase, impactShake2D} from '../animation/gsapEasing';

export const SNEEZE_SWAP_DURATION = cuesData.durationInFrames;

export const SNEEZE_SWAP_DEFAULT_CAST: CastMap = {
  protagonist: {kind: 'huss'},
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
  sakura: {
    kind: 'imported',
    jobId: 'mf-1797174028796-757f18',
    robloxId: '2586423979',
    name: 'russiangirl',
    glbPath: 'assets/imported-avatars/mf-1797174028796-757f18/model.glb',
  },
  builderman: {
    kind: 'imported',
    jobId: 'mf-1797169488473-894c75',
    robloxId: '156',
    name: 'builderman',
    glbPath: 'assets/imported-avatars/mf-1797169488473-894c75/model.glb',
  },
  arthur: {
    kind: 'imported',
    jobId: 'mf-craft-1797090608199-ee1e01',
    robloxId: '74021038946450',
    name: 'King Athur',
    glbPath: 'assets/imported-avatars/mf-craft-1797090608199-ee1e01/model.glb',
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
    jobId: 'mf-1797184548297-642594',
    robloxId: '8175275955',
    name: 'Mimi',
    glbPath: 'assets/imported-avatars/mf-1797184548297-642594/model.glb',
  },
};

export interface SneezeSwapProps {
  castMap?: CastMap;
  hideCaptions?: boolean;
}

type V3 = [number, number, number];
type SwapStage =
  | 'japan_day'
  | 'classroom'
  | 'vault_gold'
  | 'vault_raid'
  | 'japan_alert'
  | 'japan_pepper_gas'
  | 'bunker_cliffhanger';

interface ShotDef {
  id: string;
  start: number;
  end: number;
  stage: SwapStage;
  camStart: V3;
  camEnd: V3;
  lookStart: V3;
  lookEnd: V3;
  fov: number;
  shakeAmp?: number;
  rollDeg?: number;
}

// 34 high-tempo decoupled shots (~2.03s avg) synced to Adam 1.35 + Part-2 Cliffhanger Finale!
const SHOTS: ShotDef[] = [
  // === ACT 1: HOOK — CROSSWALK SNEEZE SWAP (f0–202, 0–6.7s) ===
  {id: 's01_hook_sneeze_beam', start: 0, end: 37, stage: 'japan_day', camStart: [0.0, 3.2, 10.8], camEnd: [0.0, 3.0, 9.8], lookStart: [0.0, 2.5, 0.0], lookEnd: [0.0, 2.5, 0.0], fov: 56, shakeAmp: 0.22},
  {id: 's02_bacon_in_sakura', start: 37, end: 73, stage: 'japan_day', camStart: [0.8, 3.3, 6.2], camEnd: [1.1, 3.2, 5.5], lookStart: [2.0, 2.9, 0.0], lookEnd: [2.0, 2.9, 0.0], fov: 48, shakeAmp: 0.1},
  {id: 's03_sakura_in_bacon', start: 73, end: 110, stage: 'japan_day', camStart: [-0.8, 3.3, 6.2], camEnd: [-1.1, 3.2, 5.5], lookStart: [-2.0, 2.9, 0.0], lookEnd: [-2.0, 2.9, 0.0], fov: 48, shakeAmp: 0.1},
  {id: 's04_huss_rule_wide', start: 110, end: 158, stage: 'japan_day', camStart: [-1.6, 3.4, 12.2], camEnd: [-0.8, 3.3, 11.2], lookStart: [0.0, 2.6, 3.2], lookEnd: [0.0, 2.7, 3.8], fov: 54},
  {id: 's05_huss_rule_cu', start: 158, end: 202, stage: 'japan_day', camStart: [0.8, 3.3, 11.0], camEnd: [0.4, 3.2, 10.2], lookStart: [0.0, 2.9, 4.6], lookEnd: [0.0, 2.9, 4.6], fov: 46},

  // === ACT 2: CLASSROOM SNIFFLE PANIC (f202–273, 6.7–9.1s) ===
  {id: 's06_ethan_sniffle', start: 202, end: 232, stage: 'classroom', camStart: [-0.2, 3.5, 7.6], camEnd: [-0.6, 3.4, 6.8], lookStart: [-2.25, 2.7, 1.9], lookEnd: [-2.25, 2.8, 1.9], fov: 50},
  {id: 's07_classroom_dive', start: 232, end: 273, stage: 'classroom', camStart: [0.4, 4.5, 12.4], camEnd: [0.8, 4.2, 11.4], lookStart: [0.8, 2.6, 2.2], lookEnd: [1.4, 2.6, 3.0], fov: 58, rollDeg: -4, shakeAmp: 0.16},

  // === ACT 3: MRBEAST'S GOLDEN VAULT PEPPER TRAP (f273–868, 9.1–28.9s) ===
  {id: 's08_vault_establish', start: 273, end: 350, stage: 'vault_gold', camStart: [1.8, 4.4, 11.0], camEnd: [1.0, 4.0, 10.0], lookStart: [-0.3, 2.5, -0.4], lookEnd: [-0.4, 2.5, 0.6], fov: 58},
  {id: 's09_huss_vault_cu', start: 350, end: 412, stage: 'vault_gold', camStart: [-1.0, 3.4, 8.2], camEnd: [-1.3, 3.3, 7.4], lookStart: [-2.8, 2.9, 1.8], lookEnd: [-2.8, 2.9, 1.8], fov: 48},
  {id: 's10_mrbeast_pepper_cu', start: 412, end: 478, stage: 'vault_gold', camStart: [0.4, 3.4, 7.8], camEnd: [0.8, 3.3, 7.0], lookStart: [1.8, 2.9, 1.6], lookEnd: [1.8, 3.0, 1.6], fov: 48},
  {id: 's11_vault_swap_beam', start: 478, end: 510, stage: 'vault_gold', camStart: [-0.5, 3.3, 11.2], camEnd: [-0.5, 3.1, 10.4], lookStart: [-0.5, 2.5, 1.7], lookEnd: [-0.5, 2.5, 1.7], fov: 62, shakeAmp: 0.25},
  {id: 's12_huss_in_beast_joy', start: 510, end: 585, stage: 'vault_gold', camStart: [0.8, 3.3, 7.8], camEnd: [1.1, 3.4, 7.0], lookStart: [1.8, 2.9, 1.6], lookEnd: [1.8, 3.1, 1.6], fov: 50},
  {id: 's13_beast_in_huss_twist', start: 585, end: 655, stage: 'vault_gold', camStart: [-1.4, 3.3, 8.2], camEnd: [-2.6, 3.2, 7.4], lookStart: [-2.8, 2.8, 1.8], lookEnd: [-4.6, 2.8, 2.0], fov: 48},
  {id: 's14_huss_realizes_trap', start: 655, end: 704, stage: 'vault_raid', camStart: [0.9, 3.3, 7.2], camEnd: [1.2, 3.2, 6.4], lookStart: [1.4, 2.9, 1.2], lookEnd: [0.2, 2.9, -1.2], fov: 47, shakeAmp: 0.12},
  {id: 's15_sheriff_raid_wide', start: 704, end: 764, stage: 'vault_raid', camStart: [-4.8, 4.8, 10.8], camEnd: [-4.0, 4.4, 10.0], lookStart: [0.4, 2.6, 1.4], lookEnd: [0.4, 2.6, 1.0], fov: 60, rollDeg: -5, shakeAmp: 0.18},
  {id: 's16_huss_pleads_cu', start: 764, end: 810, stage: 'vault_raid', camStart: [0.8, 3.3, 4.8], camEnd: [0.5, 3.2, 4.1], lookStart: [0.2, 2.9, -1.4], lookEnd: [0.2, 2.9, -1.4], fov: 48, rollDeg: 4},
  {id: 's17_arthur_mocks_cu', start: 810, end: 868, stage: 'vault_raid', camStart: [1.6, 3.6, 11.0], camEnd: [2.0, 3.5, 10.2], lookStart: [3.2, 3.0, 3.8], lookEnd: [3.2, 3.0, 3.8], fov: 50},

  // === ACT 4: CAT-FUR REVERSAL & SHERIFF DOUBLE-SWAP (f868–1264, 28.9–42.1s) ===
  {id: 's18_street_spot_thief', start: 868, end: 936, stage: 'japan_alert', camStart: [0.4, 3.6, 11.8], camEnd: [0.0, 3.4, 10.8], lookStart: [0.2, 2.6, 0.0], lookEnd: [-0.4, 2.6, 0.0], fov: 58},
  {id: 's19_huss_calls_allergy', start: 936, end: 1001, stage: 'japan_alert', camStart: [0.8, 3.3, 6.2], camEnd: [1.1, 3.2, 5.5], lookStart: [1.8, 2.9, 0.0], lookEnd: [1.8, 2.9, 0.0], fov: 47},
  {id: 's20_furball_horror_cu', start: 1001, end: 1044, stage: 'japan_alert', camStart: [-0.8, 3.2, 6.0], camEnd: [-1.2, 3.1, 5.4], lookStart: [-2.0, 2.7, 0.2], lookEnd: [-2.0, 2.8, 0.2], fov: 47, shakeAmp: 0.12},
  {id: 's21_allergy_swap_back', start: 1044, end: 1070, stage: 'japan_alert', camStart: [-0.1, 3.2, 10.8], camEnd: [-0.1, 3.0, 9.8], lookStart: [-0.1, 2.5, 0.1], lookEnd: [-0.1, 2.5, 0.1], fov: 56, shakeAmp: 0.24},
  {id: 's22_huss_victory_leap', start: 1070, end: 1121, stage: 'japan_alert', camStart: [-2.2, 3.3, 9.6], camEnd: [-3.0, 3.2, 8.8], lookStart: [-2.8, 2.8, 0.2], lookEnd: [-4.4, 2.9, 0.2], fov: 52},
  {id: 's23_sheriff_pepper_swap', start: 1121, end: 1175, stage: 'japan_alert', camStart: [3.6, 3.2, 10.6], camEnd: [3.6, 3.0, 9.6], lookStart: [3.6, 2.5, 0.0], lookEnd: [3.6, 2.5, 0.0], fov: 55, shakeAmp: 0.22},
  {id: 's24_beast_in_sheriff_cu', start: 1175, end: 1233, stage: 'japan_alert', camStart: [4.2, 3.3, 6.2], camEnd: [4.6, 3.2, 5.5], lookStart: [5.4, 2.9, 0.0], lookEnd: [5.4, 2.9, 0.0], fov: 47},
  {id: 's25_sheriff_in_beast_end', start: 1233, end: 1265, stage: 'japan_alert', camStart: [3.6, 3.3, 11.4], camEnd: [3.6, 3.2, 10.4], lookStart: [3.6, 2.6, -0.4], lookEnd: [3.6, 2.6, -0.4], fov: 58, shakeAmp: 0.14},

  // === ACT 5: PART-2 CLIFFHANGER EXPANSION — PEPPER GAS FLOOD & PATIENT ZERO BUNKER! (f1265–2074, 42.1–69.1s) ===
  // s26: Huss sighs in relief on the Tokyo crosswalk... while behind him Fake-Sheriff Builderman snaps on a GAS MASK!
  {id: 's26_fake_relief_mask', start: 1265, end: 1389, stage: 'japan_pepper_gas', camStart: [-2.4, 3.3, 9.8], camEnd: [-0.8, 3.2, 8.8], lookStart: [-1.4, 2.7, 0.2], lookEnd: [0.6, 2.8, 0.0], fov: 55},
  // s27: Menacing low-angle close-up on Fake-Sheriff Builderman wearing the twin-filter Gas Mask & raising the red Detonator!
  {id: 's27_detonator_threat_cu', start: 1389, end: 1503, stage: 'japan_pepper_gas', camStart: [1.6, 2.8, 6.4], camEnd: [1.9, 2.7, 5.5], lookStart: [2.8, 3.0, 0.0], lookEnd: [2.8, 3.1, 0.0], fov: 48, rollDeg: -4, shakeAmp: 0.14},
  // s28: Wide street chaos! Street grates erupt golden pepper gas plumes across City of Japan while Bacon & Ethan flee!
  {id: 's28_pepper_vents_erupt', start: 1503, end: 1613, stage: 'japan_pepper_gas', camStart: [0.0, 4.4, 12.6], camEnd: [0.4, 4.0, 11.2], lookStart: [0.0, 2.6, -0.4], lookEnd: [0.0, 2.8, -0.4], fov: 60, rollDeg: 5, shakeAmp: 0.22},
  // s29: Mimi sprints out of the alley, grabs Huss's hand, and they bolt toward the underground airlock!
  {id: 's29_mimi_rescue_sprint', start: 1613, end: 1694, stage: 'japan_pepper_gas', camStart: [-2.6, 3.3, 10.2], camEnd: [-4.6, 3.1, 9.2], lookStart: [-2.6, 2.6, 0.2], lookEnd: [-4.6, 2.6, 0.2], fov: 58, shakeAmp: 0.16},
  // s30: Underground Anti-Sneeze Bunker reveal! Glowing cyan wall archive reads: PROJECT SOUL-SNEEZE // PATIENT ZERO: HUSS!
  {id: 's30_bunker_patient_zero', start: 1694, end: 1825, stage: 'bunker_cliffhanger', camStart: [0.0, 4.2, 11.4], camEnd: [0.0, 4.3, 10.2], lookStart: [0.0, 4.2, -3.0], lookEnd: [0.0, 4.4, -3.4], fov: 58},
  // s31: Upward tilt -> seeping golden pepper smoke descends from the compromised ceiling vent grate right onto Huss's nose!
  {id: 's31_ceiling_vent_leak', start: 1825, end: 1920, stage: 'bunker_cliffhanger', camStart: [0.5, 3.3, 7.5], camEnd: [0.9, 3.1, 6.5], lookStart: [2.0, 5.4, 0.4], lookEnd: [2.0, 3.5, 0.4], fov: 52},
  // s32: Mimi backs flat against the locked red wheel airlock door in terror ("IF YOU SNEEZE IN HERE, YOU'LL SWAP WITH ME!")
  {id: 's32_mimi_trapped_door', start: 1920, end: 1996, stage: 'bunker_cliffhanger', camStart: [-0.3, 3.3, 7.0], camEnd: [-0.7, 3.2, 6.0], lookStart: [-2.1, 2.8, 0.2], lookEnd: [-2.4, 2.8, 0.2], fov: 49, rollDeg: -5, shakeAmp: 0.16},
  // s33: Extreme high-tension zoom as Huss rears WAY back ("AH... AH...") & cyan/pink soul-sparks crackle between them!
  {id: 's33_cliffhanger_inhale', start: 1996, end: 2058, stage: 'bunker_cliffhanger', camStart: [0.0, 3.3, 9.8], camEnd: [1.0, 3.4, 5.6], lookStart: [0.0, 2.8, 0.3], lookEnd: [1.9, 3.3, 0.4], fov: 54, rollDeg: 6, shakeAmp: 0.24},
  // s34: HARD SMASH-CUT TO PITCH BLACK right before "ACHOO!" (f2058–2074)
  {id: 's34_smash_blackout', start: 2058, end: 2074, stage: 'bunker_cliffhanger', camStart: [0.9, 3.4, 5.4], camEnd: [0.9, 3.4, 5.4], lookStart: [1.7, 3.3, 0.4], lookEnd: [1.7, 3.3, 0.4], fov: 54},
];

const ShotCam: React.FC<{shot: ShotDef}> = ({shot}) => {
  const frame = useCurrentFrame();
  const {camera, gl, scene} = useThree();
  useLayoutEffect(() => {
    const dur = Math.max(1, shot.end - shot.start);
    const p = cinematicEase(Math.min(1, Math.max(0, (frame - shot.start) / dur)));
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

function windowProgress(frame: number, start: number, duration = 20): number {
  if (frame < start || frame >= start + duration) return 0;
  return (frame - start) / duration;
}

function clampLerp(frame: number, f0: number, f1: number, v0: number, v1: number): number {
  return interpolate(frame, [f0, f1], [v0, v1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
}

export const SneezeSwapShort: React.FC<SneezeSwapProps> = ({
  castMap = SNEEZE_SWAP_DEFAULT_CAST,
  hideCaptions = false,
}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const shot = SHOTS.find((s) => frame >= s.start && frame < s.end) || SHOTS[SHOTS.length - 1];
  const isBlackout = shot.id === 's34_smash_blackout';

  const speechEnv = (cuesData.speechEnvelope || []) as number[];
  const speechLevel = speechEnv[Math.min(speechEnv.length - 1, frame)] || 0;
  const activeBeat = cuesData.beatTimings.find((b) => frame >= b.startFrame && frame < b.endFrame);

  const isBodySpeaking = (avatarRoleId: string) =>
    Boolean(activeBeat && activeBeat.bodyRole === avatarRoleId && speechLevel > 0.07);

  // 4 Exact Sneeze-Swap Windows synced to Adam 1.35!
  const swap1 = windowProgress(frame, 23, 20); // Bacon <-> Pink-Haired Pedestrian (f23)
  const swap2 = windowProgress(frame, 492, 20); // MrBeast <-> Huss in Gold Vault (f492)
  const swap3 = windowProgress(frame, 1052, 20); // Huss <-> MrBeast cat-fur reversal (f1052)
  const swap4 = windowProgress(frame, 1160, 20); // Builderman <-> MrBeast sheriff double-swap (f1160)

  // === ACT 1 TRAJECTORIES ===
  const sakuraHookZ = clampLerp(frame, 0, 22, -1.6, 0.0);
  const sakuraHookYaw = frame < 22 ? -0.18 : clampLerp(frame, 23, 35, -0.18, -0.45);
  const hussHookX = clampLerp(frame, 110, 136, -1.8, 0.0);
  const hussHookYaw = frame < 136 ? clampLerp(frame, 110, 136, 0.85, 0.08) : 0.08;

  // === ACT 2 CLASSROOM SCRAMBLE ===
  const kellyDiveZ = clampLerp(frame, 226, 260, 1.9, 5.4);
  const hussFlipX = clampLerp(frame, 232, 268, 4.2, 6.2);
  const hussFlipY = frame >= 234 && frame < 268 ? Math.sin(((frame - 234) / 34) * Math.PI) * 1.85 : 0;

  // === ACT 3 VAULT TRAJECTORIES ===
  const beastVaultX =
    frame < 325
      ? 0.0
      : frame < 380
        ? clampLerp(frame, 325, 380, 0.0, 1.8)
        : frame >= 655 && frame < 700
          ? clampLerp(frame, 655, 700, 1.8, 0.2)
          : frame >= 700
            ? 0.2
            : 1.8;
  const beastVaultZ =
    frame < 325
      ? -1.8
      : frame < 380
        ? clampLerp(frame, 325, 380, -1.8, 1.6)
        : frame >= 655 && frame < 700
          ? clampLerp(frame, 655, 700, 1.6, -1.4)
          : frame >= 700
            ? -1.4
            : 1.6;
  const beastVaultYaw =
    frame < 325
      ? -0.22
      : frame < 375
        ? 0.48
        : frame < 395
          ? clampLerp(frame, 375, 395, 0.48, -0.48)
          : frame < 655
            ? -0.48
            : frame < 700
              ? clampLerp(frame, 655, 672, -0.48, -2.55)
              : clampLerp(frame, 700, 715, -2.55, 0.05);

  const hussVaultX = frame < 602 ? -2.8 : clampLerp(frame, 602, 685, -2.8, -5.6);
  const hussVaultYaw = frame < 598 ? 0.44 : clampLerp(frame, 598, 618, 0.44, -1.32);
  const hussVaultHeadYaw =
    frame < 598 ? clampLerp(frame, 325, 390, 0.22, -0.06) : clampLerp(frame, 598, 620, 0.0, 0.85);

  const shakerPos: V3 =
    frame < 444
      ? [beastVaultX - 0.62, 2.75 + Math.sin(frame * 0.2) * 0.06, beastVaultZ + 0.72]
      : frame < 480
        ? [beastVaultX - 0.36, clampLerp(frame, 444, 460, 2.75, 3.68), beastVaultZ + 0.64]
        : frame < 493
          ? [beastVaultX - 0.72, 3.25, beastVaultZ + 0.45]
          : [
              clampLerp(frame, 493, 508, 1.1, 1.15),
              Math.max(0.32, 3.1 - ((frame - 493) / 15) ** 2 * 2.78),
              clampLerp(frame, 493, 508, 1.95, 2.25),
            ];
  const shakerRot: V3 =
    frame < 493
      ? [0.42, 0, 0.18]
      : [clampLerp(frame, 493, 508, 0.42, Math.PI / 2), (frame - 493) * 0.18, 0];

  // === ACT 4 ALERT STREET TRAJECTORIES ===
  const fakeHussStreetX =
    frame < 932
      ? clampLerp(frame, 868, 932, -5.0, -2.0)
      : frame >= 1094 && frame < 1120
        ? clampLerp(frame, 1094, 1120, -2.0, -4.8)
        : frame >= 1120
          ? -4.8
          : -2.0;
  const fakeHussStreetYaw =
    frame < 928
      ? 1.28
      : frame < 944
        ? clampLerp(frame, 928, 944, 1.28, 0.45)
        : frame < 1092
          ? 0.45
          : frame < 1118
            ? -1.35
            : clampLerp(frame, 1118, 1125, -1.35, 0.55);

  const sheriffStreetZ = frame < 1121 ? -2.2 : clampLerp(frame, 1121, 1142, -2.2, 0.0);
  const sheriffStreetYaw =
    frame < 1121 ? -0.35 : frame < 1138 ? -0.18 : clampLerp(frame, 1138, 1150, -0.18, -0.62);

  // === ACT 5 CLIFFHANGER PEPPER-GAS & BUNKER TRAJECTORIES ===
  const pepperGasProgress = clampLerp(frame, 1505, 1560, 0, 1);
  const hussEscapeX =
    frame < 1632 ? -1.2 : clampLerp(frame, 1632, 1692, -1.2, -4.5);
  const mimiRescueX =
    frame < 1632
      ? clampLerp(frame, 1613, 1632, -5.8, -4.5)
      : clampLerp(frame, 1632, 1692, -4.5, -7.8);
  const bunkerLeak = clampLerp(frame, 1825, 1895, 0, 1);
  const preSwapCharge = clampLerp(frame, 2005, 2057, 0, 1);

  return (
    <AbsoluteFill style={{backgroundColor: '#000000'}}>
      <Audio src={staticFile('audio/sneeze-body-swap.wav')} />

      {!isBlackout && (
        <ThreeCanvas width={width} height={height} shadows dpr={1} gl={{antialias: true}}>
          <ShotCam shot={shot} />

          {/* === STAGE 1: CITY OF JAPAN (DAY) — HOOK CROSSWALK SWAP === */}
          {shot.stage === 'japan_day' && (
            <>
              <ImportedMapEnvironment slug="city-of-japan" skyMode="day" />
              <CrosswalkStripesProp position={[0, 0.09, 0]} />

              <CastCharacter
                roleName="Bacon"
                castRef={castMap.bacon}
                position={[-2.0, 0.02, 0.0]}
                rotation={[0, 0.48, 0]}
                pose={frame < 73 ? 'hesitate' : 'point'}
                prevPose="hesitate"
                poseStartFrame={frame < 73 ? 42 : 108}
                clipId={
                  frame >= 7 && frame < 44
                    ? 'sneeze_blast'
                    : frame >= 73 && frame < 109
                      ? 'body_check_panic'
                      : null
                }
                clipStartFrame={frame < 44 ? 7 : 73}
                clipSpeed={frame < 44 ? 1.0 : 1.4}
                headYawOffset={frame >= 44 && frame < 73 ? 0.25 : 0}
                faceExpression={frame < 24 ? 'wince' : frame < 73 ? 'shocked' : 'angry'}
                performance={{speaking: isBodySpeaking('bacon'), speechLevel}}
              />

              <CastCharacter
                roleName="Sakura"
                castRef={castMap.sakura}
                position={[2.0, 0.02, sakuraHookZ]}
                rotation={[0, sakuraHookYaw, 0]}
                hairTint="#f472b6"
                pose={frame < 24 ? 'walk' : 'talk'}
                prevPose="walk"
                poseStartFrame={frame < 24 ? 0 : 81}
                clipId={frame >= 24 && frame < 81 ? 'body_check_panic' : null}
                clipStartFrame={24}
                clipSpeed={1.0}
                faceExpression={frame < 24 ? 'happy' : 'shocked'}
                performance={{speaking: isBodySpeaking('sakura'), speechLevel}}
              />

              <SneezeCloudPuff position={[-2.0, 0.02, 0.0]} directionYaw={0.55} progress={swap1} />
              <SoulSwapBeamVfx
                posA={[-2.0, 0.02, 0.0]}
                posB={[2.0, 0.02, 0.0]}
                progress={swap1}
                colorA="#38bdf8"
                colorB="#f472b6"
              />

              {frame >= 110 && (
                <CastCharacter
                  roleName="Huss"
                  castRef={castMap.protagonist}
                  position={[hussHookX, 0.02, 4.6]}
                  rotation={[0, hussHookYaw, 0]}
                  pose={frame < 136 ? 'walk' : frame < 158 ? 'point' : 'talk'}
                  prevPose={frame < 158 ? 'walk' : 'point'}
                  poseStartFrame={frame < 136 ? 110 : frame < 158 ? 136 : 158}
                  faceExpression="focused"
                  performance={{speaking: isBodySpeaking('protagonist'), speechLevel}}
                />
              )}
            </>
          )}

          {/* === STAGE 2: CLASSROOM SET — SNIFFLE MASS PANIC === */}
          {shot.stage === 'classroom' && (
            <>
              <ClassroomSet boardTitle="TOWN LAW: NO SNEEZING!" />

              <CastCharacter
                roleName="Ethan"
                castRef={castMap.ethan}
                position={[-2.25, 0.02, 1.9]}
                rotation={[0, 0.15, 0]}
                pose="sit_desk"
                headPitchOffset={-Math.abs(Math.sin((frame - 202) * 0.28)) * 0.34}
                faceExpression="wince"
                performance={{seated: true}}
              />

              <CastCharacter
                roleName="Mimi"
                castRef={castMap.kelly}
                position={[2.25, 0.02, kellyDiveZ]}
                rotation={[0, frame < 226 ? -0.35 : 0.1, 0]}
                pose={frame < 226 ? 'sit_desk' : frame < 260 ? 'run' : 'cower'}
                prevPose={frame < 260 ? 'sit_desk' : 'run'}
                poseStartFrame={frame < 226 ? 202 : frame < 260 ? 226 : 260}
                headYawOffset={frame < 260 ? 0.45 : 0.15}
                faceExpression="scared"
                performance={{
                  speaking: isBodySpeaking('kelly'),
                  speechLevel,
                  seated: frame < 226,
                }}
              />

              <CastCharacter
                roleName="Huss"
                castRef={castMap.protagonist}
                position={[hussFlipX, 0.02 + hussFlipY, 3.6]}
                rotation={[0, -0.5, 0]}
                pose="cower"
                clipId={frame >= 234 && frame < 268 ? 'backflip' : null}
                clipStartFrame={234}
                clipSpeed={1.35}
                faceExpression="shocked"
              />
            </>
          )}

          {/* === STAGE 3: MAYOR'S GOLDEN VAULT (GOLD HOARD -> POLICE RAID) === */}
          {(shot.stage === 'vault_gold' || shot.stage === 'vault_raid') && (
            <>
              <MayorsVault alertLights={shot.stage === 'vault_raid'} />
              <LaserSafeRingProp position={[0, 0.06, -1.8]} radius={3.2} active={frame < 328} />

              <CastCharacter
                roleName="MrBeast"
                castRef={castMap.mrbeast}
                position={[beastVaultX, 0.04, beastVaultZ]}
                rotation={[0, beastVaultYaw, 0]}
                pose={
                  frame < 325
                    ? 'talk'
                    : frame < 380
                      ? 'walk'
                      : frame < 655
                        ? 'talk'
                        : frame < 700
                          ? 'walk'
                          : 'cower'
                }
                prevPose={frame < 380 ? 'talk' : frame < 655 ? 'walk' : 'shocked'}
                poseStartFrame={frame < 380 ? 325 : frame < 655 ? 380 : frame < 700 ? 655 : 700}
                clipId={
                  frame >= 444 && frame < 507
                    ? 'sneaky_pepper_sniff'
                    : frame >= 507 && frame < 546
                      ? 'body_check_panic'
                      : frame >= 546 && frame < 584
                        ? 'victory_jump'
                        : frame >= 702
                          ? 'hands_up_plead'
                          : null
                }
                clipStartFrame={frame < 507 ? 444 : frame < 546 ? 507 : frame < 584 ? 546 : 702}
                clipSpeed={frame >= 507 && frame < 546 ? 1.4 : 1.0}
                headYawOffset={frame >= 585 && frame < 655 ? 0.42 : 0}
                faceExpression={
                  frame < 444 ? 'smug' : frame < 493 ? 'wince' : frame < 585 ? 'happy' : 'scared'
                }
                performance={{speaking: isBodySpeaking('mrbeast'), speechLevel}}
              />

              {frame >= 412 && frame < 704 && <PepperShakerProp position={shakerPos} rotation={shakerRot} />}

              {frame < 702 && (
                <CastCharacter
                  roleName="Huss"
                  castRef={castMap.protagonist}
                  position={[hussVaultX, 0.04, 1.8]}
                  rotation={[0, hussVaultYaw, 0]}
                  pose={frame < 493 ? 'talk' : frame < 602 ? 'mock_laugh' : 'walk'}
                  prevPose={frame < 493 ? 'idle' : frame < 602 ? 'talk' : 'mock_laugh'}
                  poseStartFrame={frame < 493 ? 275 : frame < 602 ? 495 : 602}
                  clipId={frame >= 493 && frame < 528 ? 'body_check_panic' : null}
                  clipStartFrame={493}
                  clipSpeed={1.45}
                  headYawOffset={hussVaultHeadYaw}
                  faceExpression={frame < 493 ? 'focused' : 'mock_laugh'}
                  performance={{speaking: isBodySpeaking('protagonist'), speechLevel}}
                />
              )}

              <SneezeCloudPuff position={[1.8, 0.04, 1.6]} directionYaw={-0.65} progress={swap2} pepperTint />
              <SoulSwapBeamVfx
                posA={[1.8, 0.04, 1.6]}
                posB={[-2.8, 0.04, 1.8]}
                progress={swap2}
                colorA="#fbbf24"
                colorB="#ec4899"
              />

              {shot.stage === 'vault_raid' && frame >= 704 && (
                <>
                  <CastCharacter
                    roleName="Sheriff Builderman"
                    castRef={castMap.builderman}
                    position={[-2.2, 0.04, 4.2]}
                    rotation={[0, Math.PI - 0.3, 0]}
                    pose="point"
                    prevPose="walk"
                    poseStartFrame={705}
                    faceExpression="angry"
                    performance={{speaking: isBodySpeaking('builderman'), speechLevel}}
                  />
                  <CastCharacter
                    roleName="King Arthur"
                    castRef={castMap.arthur}
                    position={[3.2, 0.04, 3.8]}
                    rotation={[0, frame >= 810 ? -0.18 : -Math.PI + 0.45, 0]}
                    scale={0.82}
                    pose={frame >= 810 ? 'point' : 'talk'}
                    prevPose="walk"
                    poseStartFrame={frame >= 810 ? 811 : 705}
                    faceExpression={frame >= 810 ? 'smug' : 'angry'}
                    performance={{speaking: isBodySpeaking('arthur'), speechLevel}}
                  />
                </>
              )}
            </>
          )}

          {/* === STAGE 4: CITY OF JAPAN (POLICE ALERT) — CAT-FUR REVERSAL & SHERIFF SWAP === */}
          {shot.stage === 'japan_alert' && (
            <>
              <ImportedMapEnvironment slug="city-of-japan" skyMode="alert" />
              <CrosswalkStripesProp position={[0, 0.09, 0]} />

              {frame < 1124 && (
                <>
                  <CastCharacter
                    roleName="Huss"
                    castRef={castMap.protagonist}
                    position={[fakeHussStreetX, 0.02, 0.2]}
                    rotation={[0, fakeHussStreetYaw, 0]}
                    pose={
                      frame < 932
                        ? 'walk'
                        : frame < 1001
                          ? 'glance_turn'
                          : frame < 1036
                            ? 'hold_two_hands'
                            : frame < 1094
                              ? 'point'
                              : frame < 1120
                                ? 'run'
                                : 'point'
                    }
                    prevPose={frame < 1001 ? 'walk' : frame < 1094 ? 'hold_two_hands' : 'run'}
                    poseStartFrame={
                      frame < 932 ? 868 : frame < 1001 ? 932 : frame < 1094 ? 1001 : frame < 1120 ? 1094 : 1120
                    }
                    clipId={
                      frame >= 1036 && frame < 1070
                        ? 'sneeze_blast'
                        : frame >= 1070 && frame < 1094
                          ? 'victory_jump'
                          : null
                    }
                    clipStartFrame={frame < 1070 ? 1036 : 1070}
                    clipSpeed={frame < 1070 ? 1.0 : 1.3}
                    faceExpression={frame < 1001 ? 'smug' : frame < 1053 ? 'scared' : 'happy'}
                    performance={{speaking: isBodySpeaking('protagonist'), speechLevel}}
                  />
                  {frame >= 1001 && frame < 1053 && (
                    <CatFurBallProp position={[fakeHussStreetX + 0.52, 2.55, 0.88]} scale={1.1} />
                  )}
                </>
              )}

              <CastCharacter
                roleName="MrBeast"
                castRef={castMap.mrbeast}
                position={[1.8, 0.02, 0.0]}
                rotation={[0, frame < 1070 ? -0.45 : 0.45, 0]}
                pose={frame < 936 ? 'cower' : frame < 1001 ? 'point' : frame < 1053 ? 'lean_forward' : 'cower'}
                prevPose={frame < 1001 ? 'cower' : 'point'}
                poseStartFrame={frame < 936 ? 868 : frame < 1001 ? 936 : 1001}
                clipId={
                  frame < 936
                    ? 'hands_up_plead'
                    : frame >= 1053 && frame < 1102
                      ? 'body_check_panic'
                      : frame >= 1102 && frame < 1160
                        ? 'hands_up_plead'
                        : frame >= 1160 && frame < 1208
                          ? 'body_check_panic'
                          : frame >= 1208
                            ? 'hands_up_plead'
                            : null
                }
                clipStartFrame={
                  frame < 936 ? 868 : frame < 1102 ? 1053 : frame < 1160 ? 1102 : frame < 1208 ? 1160 : 1208
                }
                clipSpeed={1.15}
                faceExpression={frame >= 936 && frame < 1053 ? 'smug' : 'scared'}
                performance={{speaking: isBodySpeaking('mrbeast'), speechLevel}}
              />

              <CastCharacter
                roleName="Sheriff Builderman"
                castRef={castMap.builderman}
                position={[5.4, 0.02, sheriffStreetZ]}
                rotation={[0, sheriffStreetYaw, 0]}
                pose={
                  frame < 1121
                    ? 'idle'
                    : frame < 1142
                      ? 'walk'
                      : frame < 1175
                        ? 'hesitate'
                        : frame < 1212
                          ? 'point'
                          : 'mock_laugh'
                }
                prevPose={frame < 1142 ? 'idle' : frame < 1212 ? 'walk' : 'point'}
                poseStartFrame={frame < 1121 ? 868 : frame < 1142 ? 1121 : frame < 1212 ? 1195 : 1212}
                clipId={
                  frame >= 1144 && frame < 1175
                    ? 'sneeze_blast'
                    : frame >= 1175 && frame < 1198
                      ? 'body_check_panic'
                      : null
                }
                clipStartFrame={frame < 1175 ? 1144 : 1175}
                clipSpeed={frame < 1175 ? 1.0 : 1.5}
                faceExpression={frame < 1144 ? 'angry' : frame < 1161 ? 'wince' : 'smug'}
                performance={{speaking: isBodySpeaking('builderman'), speechLevel}}
              />

              {(frame < 936 || frame >= 1233) && (
                <CastCharacter
                  roleName="King Arthur"
                  castRef={castMap.arthur}
                  position={[3.6, 0.02, -3.6]}
                  rotation={[0, 0.0, 0]}
                  scale={0.82}
                  pose="idle"
                  faceExpression="focused"
                />
              )}

              <SneezeCloudPuff position={[-2.0, 0.02, 0.2]} directionYaw={0.6} progress={swap3} />
              <SoulSwapBeamVfx
                posA={[-2.0, 0.02, 0.2]}
                posB={[1.8, 0.02, 0.0]}
                progress={swap3}
                colorA="#ec4899"
                colorB="#fbbf24"
              />

              <SneezeCloudPuff position={[5.4, 0.02, 0.0]} directionYaw={-0.75} progress={swap4} pepperTint />
              <SoulSwapBeamVfx
                posA={[5.4, 0.02, 0.0]}
                posB={[1.8, 0.02, 0.0]}
                progress={swap4}
                colorA="#f97316"
                colorB="#38bdf8"
              />
            </>
          )}

          {/* === STAGE 5: CITY OF JAPAN PEPPER-GAS ESCALATION (ACT 5A, f1265–1694) === */}
          {shot.stage === 'japan_pepper_gas' && (
            <>
              <ImportedMapEnvironment slug="city-of-japan" skyMode="alert" />
              <CrosswalkStripesProp position={[0, 0.09, 0]} />
              <StreetPepperVentsVfx progress={pepperGasProgress} />

              {/* Fake-Sheriff Builderman (MrBeast!) wearing 3D Tactical Gas Mask & cradling the red City Vent Detonator! */}
              <CastCharacter
                roleName="Sheriff Builderman"
                castRef={castMap.builderman}
                position={[2.8, 0.02, 0.0]}
                rotation={[0, -0.45, 0]}
                pose={frame < 1345 ? 'idle' : frame < 1389 ? 'point' : frame < 1503 ? 'hold_two_hands' : 'mock_laugh'}
                prevPose={frame < 1389 ? 'idle' : frame < 1503 ? 'point' : 'hold_two_hands'}
                poseStartFrame={frame < 1345 ? 1265 : frame < 1389 ? 1345 : frame < 1503 ? 1389 : 1503}
                faceExpression="smug"
                performance={{speaking: isBodySpeaking('builderman'), speechLevel}}
              />
              {frame >= 1340 && <TacticalGasMaskProp position={[2.8, 0.02, 0.0]} rotationY={-0.45} />}
              {frame >= 1389 && (
                <DetonatorRemoteProp position={[2.46, 2.58, 0.7]} rotationY={-0.45} pressed={frame >= 1505} />
              )}

              {/* Huss realizing the trap -> sprinting left with Mimi into the hidden bunker! */}
              <CastCharacter
                roleName="Huss"
                castRef={castMap.protagonist}
                position={[hussEscapeX, 0.02, 0.3]}
                rotation={[0, frame < 1345 ? 0.12 : frame < 1632 ? 0.52 : -1.42, 0]}
                pose={
                  frame < 1345
                    ? 'talk'
                    : frame < 1505
                      ? 'hesitate'
                      : frame < 1632
                        ? 'cower'
                        : 'run'
                }
                prevPose={frame < 1505 ? 'talk' : frame < 1632 ? 'hesitate' : 'cower'}
                poseStartFrame={frame < 1345 ? 1265 : frame < 1505 ? 1345 : frame < 1632 ? 1505 : 1632}
                headYawOffset={frame >= 1345 && frame < 1613 ? -0.32 : 0}
                faceExpression={frame < 1345 ? 'happy' : 'scared'}
                performance={{speaking: isBodySpeaking('protagonist'), speechLevel}}
              />

              {/* Panicking townsfolk fleeing the golden pepper gas plumes in the background (>= 5.0 studs clear!) */}
              {frame >= 1503 && frame < 1613 && (
                <>
                  <CastCharacter
                    roleName="Bacon"
                    castRef={castMap.bacon}
                    position={[clampLerp(frame, 1503, 1613, -2.5, -8.5), 0.02, -5.2]}
                    rotation={[0, -1.45, 0]}
                    pose="run"
                    faceExpression="scared"
                  />
                  <CastCharacter
                    roleName="Ethan"
                    castRef={castMap.ethan}
                    position={[clampLerp(frame, 1503, 1613, 3.8, 9.8), 0.02, -5.8]}
                    rotation={[0, 1.45, 0]}
                    pose="run"
                    faceExpression="scared"
                  />
                </>
              )}

              {/* Mimi dashing in at f1613 to pull Huss into the underground airlock (>= 3.2 studs spacing!) */}
              {frame >= 1613 && (
                <CastCharacter
                  roleName="Mimi"
                  castRef={castMap.kelly}
                  position={[mimiRescueX, 0.02, 0.1]}
                  rotation={[0, frame < 1632 ? 1.35 : -1.45, 0]}
                  pose="run"
                  prevPose="walk"
                  poseStartFrame={1613}
                  headYawOffset={frame >= 1632 ? -0.55 : 0}
                  faceExpression="focused"
                  performance={{speaking: isBodySpeaking('kelly'), speechLevel}}
                />
              )}
            </>
          )}

          {/* === STAGE 6: UNDERGROUND ANTI-SNEEZE BUNKER — PATIENT ZERO & SMASH-CUT CLIFFHANGER! === */}
          {shot.stage === 'bunker_cliffhanger' && (
            <>
              <AntiSneezeBunkerSet
                leakProgress={bunkerLeak}
                preSwapCharge={preSwapCharge}
                hussPos={[2.0, 0.02, 0.4]}
                mimiPos={[-2.1, 0.02, 0.2]}
              />

              {/* Mimi (-2.1, 0.02, 0.2 — 4.1 studs from Huss!): reveals Patient Zero screen -> trapped against locked airlock! */}
              <CastCharacter
                roleName="Mimi"
                castRef={castMap.kelly}
                position={[frame >= 1920 ? clampLerp(frame, 1920, 1975, -2.1, -2.5) : -2.1, 0.02, 0.2]}
                rotation={[0, frame < 1825 ? 0.35 : 0.62, 0]}
                pose={frame < 1825 ? 'point' : 'cower'}
                prevPose={frame < 1825 ? 'walk' : 'point'}
                poseStartFrame={frame < 1825 ? 1696 : 1920}
                clipId={frame >= 1920 ? 'hands_up_plead' : null}
                clipStartFrame={1920}
                clipSpeed={1.35}
                headYawOffset={frame < 1825 ? -0.25 : 0.15}
                faceExpression={frame < 1825 ? 'focused' : 'scared'}
                performance={{speaking: isBodySpeaking('kelly'), speechLevel}}
              />

              {/* Huss (+2.0, 0.02, 0.4): looks up at leaking pepper vent -> slow dramatic sneeze_blast inhale windup -> CUT TO BLACK at peak! */}
              <CastCharacter
                roleName="Huss"
                castRef={castMap.protagonist}
                position={[2.0, 0.02, 0.4]}
                rotation={[0, frame < 1825 ? -0.35 : -0.58, 0]}
                pose={frame < 1825 ? 'glance_turn' : 'hesitate'}
                prevPose={frame < 1825 ? 'walk' : 'glance_turn'}
                poseStartFrame={frame < 1825 ? 1696 : 1828}
                clipId={frame >= 2022 ? 'sneeze_blast' : null}
                clipStartFrame={2022}
                clipSpeed={0.38} // reaches deepest -25 deg sneeze windup right at f2058 smash-cut!
                headPitchOffset={frame >= 1825 && frame < 1920 ? -0.45 : 0}
                faceExpression={frame < 1825 ? 'shocked' : frame < 2022 ? 'scared' : 'wince'}
                performance={{speaking: isBodySpeaking('protagonist'), speechLevel}}
              />
            </>
          )}
        </ThreeCanvas>
      )}

      {/* Clean captions ONLY — zero floating cards, head badges, or emojis (hidden during smash-cut blackout) */}
      {!hideCaptions && !isBlackout && (
        <ShortsHUD
          captions={cuesData.captions as CaptionCue[]}
          style="viral_red"
          topPercent={66}
        />
      )}
    </AbsoluteFill>
  );
};

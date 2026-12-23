import {compileBlocking, samplePerformance, type HandProp} from '../animation/acting';
import React, {useLayoutEffect} from 'react';
import {useThree} from '@react-three/fiber';
import {AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import cuesData from '../data/huss-trains-with-goku-cues.json';
import {CastCharacter} from '../components/CastCharacter';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import {DragonBallRageArena, KiBlastOrb, SilverUiAura} from '../locations/DragonBallRageArena';
import type {CastMap} from '../assets/catalog';
import type {FaceExpression} from '../components/HussCharacter';
import {cinematicEase, impactShake2D} from '../animation/gsapEasing';
import type {PoseName} from '../animation/poses';
import type {BuiltinClipId} from '../animation/keyframeClips';

export const HUSS_GOKU_DURATION = cuesData.durationInFrames;

export const HUSS_GOKU_DEFAULT_CAST: CastMap = {
  huss: {kind: 'huss'},
  goku: {
    kind: 'imported',
    jobId: 'mf-craft-1797092904336-3a8179',
    robloxId: '74970727815200',
    name: 'Goku',
    modelVersion: 'Craft-R15-3c530b97',
    glbPath: 'assets/imported-avatars/mf-craft-1797092904336-3a8179/model.glb',
  },
};

export interface HussTrainsWithGokuProps {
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
  /** Optional 360° orbit camera around target */
  orbit?: {
    center: [number, number, number];
    radius: number;
    heightStart: number;
    heightEnd: number;
    angleStart: number;
    angleEnd: number;
  };
}

// 26 high-energy, information-driven shots synced to all 1,754 frames (~58.43s @ 30fps)
// Mixes Roblox Player Camera (FOV 58-62° elevated), 3/4 Medium, Over-the-Shoulder, and 360° Transformation Orbit.
const SHOTS: ShotSpec[] = [
  // 1. Hook Action: Goku dashes in & smashes boulder with punch_combo while Huss jogs in (0..54)
  {
    start: 0,
    end: 54,
    camStart: [-4.6, 6.4, 4.6],
    camEnd: [-1.2, 5.2, 3.2],
    lookStart: [-0.8, 2.7, -7.8],
    lookEnd: [-1.4, 2.9, -6.4],
    fov: 58,
    shakeAmp: 0.2,
  },
  // 2. Hook: Huss lands joyful victory_jump beside the cracked boulder (54..92)
  {
    start: 54,
    end: 92,
    camStart: [1.0, 4.8, 3.4],
    camEnd: [1.6, 4.4, 2.6],
    lookStart: [2.4, 3.1, -5.2],
    lookEnd: [2.4, 3.4, -5.2],
    fov: 52,
  },
  // 3. Goku rule #1: Over-the-shoulder past Huss onto Goku pointing firmly (92..148)
  {
    start: 92,
    end: 148,
    camStart: [3.8, 4.8, 0.4],
    camEnd: [3.2, 4.5, -0.2],
    lookStart: [-2.1, 3.5, -5.8],
    lookEnd: [-2.1, 3.55, -5.8],
    fov: 48,
  },
  // 4. Elevated Player-Camera Two-Shot showing both characters & Dragon Ball canyon (148..196)
  {
    start: 148,
    end: 196,
    camStart: [-2.2, 7.6, 5.6],
    camEnd: [1.8, 7.0, 4.6],
    lookStart: [0.1, 3.0, -5.5],
    lookEnd: [0.1, 3.0, -5.5],
    fov: 60,
  },
  // 5. Huss cheerful hook accent: "Huss! Huss! Huss!" (196..252)
  {
    start: 196,
    end: 252,
    camStart: [1.6, 4.0, 1.4],
    camEnd: [2.0, 3.85, 0.8],
    lookStart: [2.4, 3.4, -5.2],
    lookEnd: [2.4, 3.45, -5.2],
    fov: 42,
  },
  // 6. Silent comedic reaction cut on Goku facepalming (6-frame reaction delay!) (252..281)
  {
    start: 252,
    end: 281,
    camStart: [-3.4, 4.3, 1.2],
    camEnd: [-3.0, 4.2, 0.8],
    lookStart: [-2.1, 3.55, -5.8],
    lookEnd: [-2.1, 3.55, -5.8],
    fov: 44,
  },
  // 7. Goku demonstrates crisp 1-2 punch_combo in Player Camera (281..335)
  {
    start: 281,
    end: 335,
    camStart: [-4.8, 6.2, 3.6],
    camEnd: [-2.4, 5.4, 2.8],
    lookStart: [-2.0, 3.1, -5.8],
    lookEnd: [-1.8, 3.1, -5.8],
    fov: 58,
  },
  // 8. Low heroic tracking shot: Goku executes full 360° backflip! (335..385)
  {
    start: 335,
    end: 385,
    camStart: [-5.6, 2.8, 1.8],
    camEnd: [-0.8, 3.6, 2.4],
    lookStart: [-2.0, 3.6, -5.8],
    lookEnd: [-2.0, 4.1, -5.8],
    fov: 54,
  },
  // 9. Wide Wasteland shot: Goku lands cleanly while Huss strolls forward (385..435)
  {
    start: 385,
    end: 435,
    camStart: [0.4, 7.4, 6.2],
    camEnd: [-1.2, 6.6, 4.8],
    lookStart: [0.2, 3.0, -5.5],
    lookEnd: [0.6, 2.9, -5.4],
    fov: 60,
  },
  // 10. Open 3/4 Medium on Huss bending down with pickup_ground to pick up a pebble! (435..498)
  {
    start: 435,
    end: 498,
    camStart: [0.6, 4.4, 2.6],
    camEnd: [1.5, 3.9, 1.8],
    lookStart: [2.4, 2.6, -5.0],
    lookEnd: [2.4, 2.5, -5.0],
    fov: 50,
  },
  // 11. Low angle Goku charging & launching blazing blue Ki Blast (498..560)
  {
    start: 498,
    end: 560,
    camStart: [-5.0, 3.2, 1.4],
    camEnd: [-2.4, 3.6, 2.2],
    lookStart: [-2.1, 3.2, -5.8],
    lookEnd: [-0.8, 3.1, -6.8],
    fov: 50,
  },
  // 12. Elevated Player Camera tracking Ki Blast detonation across canyon (560..618)
  {
    start: 560,
    end: 618,
    camStart: [-1.8, 7.2, 5.2],
    camEnd: [1.2, 6.4, 3.8],
    lookStart: [-0.4, 2.8, -7.2],
    lookEnd: [0.2, 2.6, -8.5],
    fov: 58,
    shakeAmp: 0.16,
  },
  // 13. Open 3/4 Medium: Huss coils (charge_up) -> pops tiny pink bubble! (618..672)
  {
    start: 618,
    end: 672,
    camStart: [0.8, 4.5, 2.4],
    camEnd: [1.4, 4.2, 1.8],
    lookStart: [2.3, 3.1, -5.2],
    lookEnd: [2.1, 3.0, -5.4],
    fov: 48,
  },
  // 14. Wide Comedy Full Shot: Recoil blasts Huss into knockback_fall flat on back! (672..738)
  {
    start: 672,
    end: 738,
    camStart: [0.6, 6.4, 5.6],
    camEnd: [2.2, 5.2, 4.4],
    lookStart: [1.6, 2.4, -5.2],
    lookEnd: [2.2, 1.8, -5.2],
    fov: 58,
    shakeAmp: 0.12,
  },
  // 15. Over-the-shoulder urgency: Goku calls Hyperbolic Time Chamber! (738..800)
  {
    start: 738,
    end: 800,
    camStart: [3.2, 4.6, 0.4],
    camEnd: [2.4, 4.4, -0.2],
    lookStart: [-2.1, 3.5, -5.8],
    lookEnd: [-2.1, 3.5, -5.8],
    fov: 48,
  },
  // 16. Hyperbolic Time Chamber grand elevated crane reveal! (800..852)
  {
    start: 800,
    end: 852,
    camStart: [0.0, 8.6, 12.2],
    camEnd: [0.0, 6.4, 7.8],
    lookStart: [0.0, 3.6, -7.5],
    lookEnd: [0.0, 3.1, -5.5],
    fov: 62,
  },
  // 17. Time Chamber sprint tracking shot: Goku & Huss running under 10x gravity! (852..916)
  {
    start: 852,
    end: 916,
    camStart: [-5.8, 5.8, 1.8],
    camEnd: [-3.4, 5.2, 5.2],
    lookStart: [0.0, 3.0, -7.2],
    lookEnd: [0.0, 3.0, -3.8],
    fov: 58,
  },
  // 18. Time Chamber drill montage: Goku punch_combo + Huss backflip! (916..974)
  {
    start: 916,
    end: 974,
    camStart: [4.6, 5.2, 4.8],
    camEnd: [0.6, 5.6, 5.8],
    lookStart: [0.4, 3.4, -4.5],
    lookEnd: [0.2, 3.6, -4.5],
    fov: 56,
  },
  // 19. Tense Medium on Goku as the Time Chamber starts trembling (974..1032)
  {
    start: 974,
    end: 1032,
    camStart: [-4.2, 4.3, 1.6],
    camEnd: [-3.4, 4.1, 1.0],
    lookStart: [-2.4, 3.5, -4.5],
    lookEnd: [-2.2, 3.5, -4.5],
    fov: 46,
    shakeAmp: 0.08,
  },
  // 20. Low Heroic Push-In: Huss erupts with first Pink Double Outline Aura power_burst! (1032..1150)
  {
    start: 1032,
    end: 1150,
    camStart: [5.2, 3.6, 3.4],
    camEnd: [1.6, 4.2, 2.2],
    lookStart: [2.4, 3.2, -4.5],
    lookEnd: [1.2, 3.3, -4.5],
    fov: 52,
    shakeAmp: 0.14,
  },
  // 21. Wasteland Sunset: Goku enters full Ultra Instinct power_burst + quiet pause before finale (1150..1258)
  {
    start: 1150,
    end: 1258,
    camStart: [-5.6, 6.6, 4.8],
    camEnd: [-1.4, 5.2, 3.4],
    lookStart: [-1.6, 3.3, -5.4],
    lookEnd: [0.2, 3.3, -5.4],
    fov: 58,
    shakeAmp: 0.1,
  },
  // 22. EPIC 360° TRANSFORMATION ORBIT: Huss backflips -> Super Saiyan Rosé Hair + Pink Aura! (1258..1366)
  {
    start: 1258,
    end: 1366,
    camStart: [2.6, 4.4, 2.6],
    camEnd: [2.6, 4.4, 2.6],
    lookStart: [2.6, 3.5, -5.4],
    lookEnd: [2.6, 3.6, -5.4],
    fov: 52,
    shakeAmp: 0.15,
    orbit: {
      center: [2.6, 3.5, -5.4],
      radius: 7.8,
      heightStart: 3.6,
      heightEnd: 4.8,
      angleStart: -0.78,
      angleEnd: 0.48,
    },
  },
  // 23. Rosé Huss calm wave accent: "Huss! Huss! Huss!" (1366..1444)
  {
    start: 1366,
    end: 1444,
    camStart: [1.8, 4.1, 1.4],
    camEnd: [2.2, 3.9, 0.8],
    lookStart: [2.6, 3.5, -5.4],
    lookEnd: [2.6, 3.55, -5.4],
    fov: 42,
  },
  // 24. Wide Epic Shockwave Climax: Huss punch_combo shatters boulders & launches Goku! (1444..1576)
  {
    start: 1444,
    end: 1576,
    camStart: [1.6, 6.2, 6.8],
    camEnd: [-2.4, 7.2, 9.8],
    lookStart: [0.0, 3.0, -5.6],
    lookEnd: [-2.4, 2.7, -6.2],
    fov: 60,
    shakeAmp: 0.25,
  },
  // 25. Comedic beat: Goku sitting stunned in red dust ("Tomorrow YOU train me.") (1576..1628)
  {
    start: 1576,
    end: 1628,
    camStart: [-5.6, 3.4, 0.4],
    camEnd: [-6.2, 3.1, -0.4],
    lookStart: [-7.4, 2.4, -6.4],
    lookEnd: [-7.4, 2.4, -6.4],
    fov: 44,
  },
  // 26. Sunset Finale Pull-Back: Rosé Huss victory_jump -> cheerful wave at camera! (1628..1760)
  {
    start: 1628,
    end: 1760,
    camStart: [2.0, 4.6, 2.2],
    camEnd: [0.8, 6.2, 5.4],
    lookStart: [2.6, 3.4, -5.4],
    lookEnd: [1.4, 3.3, -5.5],
    fov: 56,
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

    // Decaying GSAP CustomWiggle impact shakes ONLY on key physical burst windows
    const impactWindows: Array<[number, number]> = [
      [18, 44], // Hook boulder punch
      [584, 614], // Goku Ki Blast detonation
      [674, 702], // Huss bubble recoil knockback
      [978, 1028], // Time Chamber ground tremor
      [1050, 1102], // Huss pink spark eruption
      [1168, 1204], // Goku Ultra Instinct burst
      [1300, 1358], // Super Saiyan Rosé explosion
      [1462, 1528], // Finale canyon shockwave
    ];
    const activeImpact = impactWindows.find(([s, e]) => frame >= s && frame <= e);
    if (shot.shakeAmp && activeImpact) {
      const p = (frame - activeImpact[0]) / Math.max(1, activeImpact[1] - activeImpact[0]);
      const [sx, sy] = impactShake2D(p, shot.shakeAmp * 1.35);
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
  pos: [number, number, number];
  rotY: number;
  pose: PoseName;
  prevPose?: PoseName | null;
  poseStartFrame?: number;
  reactionDelayFrames?: number;
  clipId?: BuiltinClipId | null;
  clipStartFrame?: number;
  clipSpeed?: number;
  headYaw?: number;
  headPitch?: number;
  faceExpression?: FaceExpression;
}

function blockingAt(frame: number) {
  // Dynamic per-frame character blocking (ALWAYS spaced >= 3.8 studs apart -> ZERO clipping!)
  let goku: ActorBlock = {
    pos: [-2.1, 0, -5.8],
    rotY: 0.42,
    pose: 'idle',
  };
  let huss: ActorBlock = {
    pos: [2.4, 0, -5.2],
    rotY: -0.42,
    pose: 'idle',
  };

  if (frame < 54) {
    // Shot 1: Goku dashes in & smashes boulder with punch_combo; Huss jogs in from right!
    const dashT = cinematicEase(
      interpolate(frame, [0, 26], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
    );
    const jogT = cinematicEase(
      interpolate(frame, [0, 54], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
    );
    goku = {
      pos: [interpolate(dashT, [0, 1], [-3.5, -1.9]), 0, interpolate(dashT, [0, 1], [-5.4, -6.9])],
      rotY: -0.35,
      pose: 'run',
      clipId: frame >= 12 ? 'punch_combo' : null,
      clipStartFrame: 12,
      clipSpeed: 1.35,
    };
    huss = {
      pos: [interpolate(jogT, [0, 1], [4.8, 2.4]), 0, interpolate(jogT, [0, 1], [-4.0, -5.2])],
      rotY: -0.5,
      pose: 'walk',
    };
  } else if (frame < 92) {
    // Shot 2: Huss lands a joyful victory_jump while Goku turns to look!
    goku = {
      pos: [-2.1, 0, -5.8],
      rotY: 0.55,
      pose: 'glance_turn',
      prevPose: 'idle',
      poseStartFrame: 54,
      reactionDelayFrames: 6,
    };
    huss = {
      pos: [2.4, 0, -5.2],
      rotY: -0.25,
      pose: 'jump_cheer',
      clipId: 'victory_jump',
      clipStartFrame: 54,
      clipSpeed: 1.05,
    };
  } else if (frame < 196) {
    // Shots 3-4: Goku states Rule #1 pointing firmly; Huss cheerfully waves back
    goku = {
      pos: [-2.1, 0, -5.8],
      rotY: 0.45,
      pose: frame < 142 ? 'point' : 'talk',
      prevPose: frame < 142 ? 'glance_turn' : 'point',
      poseStartFrame: frame < 142 ? 92 : 142,
    };
    huss = {
      pos: [2.4, 0, -5.2],
      rotY: -0.45,
      pose: frame < 148 ? 'idle' : 'wave',
      prevPose: 'idle',
      poseStartFrame: 148,
    };
  } else if (frame < 252) {
    // Shot 5: Huss "Huss! Huss! Huss!"
    goku = {
      pos: [-2.1, 0, -5.8],
      rotY: 0.55,
      pose: 'hesitate',
      prevPose: 'talk',
      poseStartFrame: 196,
      reactionDelayFrames: 6,
    };
    huss = {
      pos: [2.4, 0, -5.2],
      rotY: -0.15,
      pose: 'wave',
    };
  } else if (frame < 281) {
    // Shot 6: Silent comedic reaction — Goku facepalms after 6-frame head-leads-body delay!
    goku = {
      pos: [-2.1, 0, -5.8],
      rotY: 0.5,
      pose: 'facepalm',
      prevPose: 'hesitate',
      poseStartFrame: 252,
      reactionDelayFrames: 6,
    };
    huss = {
      pos: [2.4, 0, -5.2],
      rotY: -0.3,
      pose: 'idle',
    };
  } else if (frame < 385) {
    // Shots 7-8: Goku demonstrates punch_combo -> 360° backflip!
    const isFlip = frame >= 335;
    goku = {
      pos: [-2.0, 0, -5.8],
      rotY: isFlip ? 0.25 : 0.35,
      pose: 'charge_up',
      clipId: isFlip ? 'backflip' : 'punch_combo',
      clipStartFrame: isFlip ? 335 : 283,
      clipSpeed: isFlip ? 1.05 : 1.1,
    };
    huss = {
      pos: [2.4, 0, -5.2],
      rotY: -0.5,
      pose: 'idle',
      headPitch: isFlip ? -0.32 : -0.05,
      headYaw: -0.2,
    };
  } else if (frame < 498) {
    // Shots 9-10: Huss strolls 1 stud forward, bends down with pickup_ground to pick up a pebble; Goku facepalms!
    const stepT = cinematicEase(
      interpolate(frame, [385, 434], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
    );
    goku = {
      pos: [-2.1, 0, -5.8],
      rotY: 0.52,
      pose: frame >= 455 ? 'facepalm' : 'shrug',
      prevPose: frame >= 455 ? 'shrug' : 'idle',
      poseStartFrame: frame >= 455 ? 455 : 395,
      reactionDelayFrames: 6,
    };
    huss = {
      pos: [2.4, 0, interpolate(stepT, [0, 1], [-5.2, -4.6])],
      rotY: -0.32,
      pose: frame < 435 ? 'walk' : 'idle',
      clipId: frame >= 435 ? 'pickup_ground' : null,
      clipStartFrame: 435,
      clipSpeed: 0.95,
    };
  } else if (frame < 618) {
    // Shots 11-12: Goku coils & fires blazing Ki Blast!
    goku = {
      pos: [-2.1, 0, -5.8],
      rotY: 0.12,
      pose: frame < 538 ? 'charge_up' : 'point',
      prevPose: frame < 538 ? 'facepalm' : 'charge_up',
      poseStartFrame: frame < 538 ? 498 : 538,
    };
    huss = {
      pos: [2.4, 0, -5.0],
      rotY: -0.58,
      pose: frame >= 570 ? 'shocked' : 'idle',
      prevPose: 'idle',
      poseStartFrame: 570,
      reactionDelayFrames: 6,
    };
  } else if (frame < 738) {
    // Shots 13-14: Huss coils (charge_up), fires tiny pink bubble -> blown back into knockback_fall!
    const recoilT = cinematicEase(
      interpolate(frame, [676, 706], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
    );
    goku = {
      pos: [-2.1, 0, -5.8],
      rotY: 0.55,
      pose: frame >= 686 ? 'shrug' : 'idle',
      prevPose: 'idle',
      poseStartFrame: 686,
      reactionDelayFrames: 6,
    };
    huss = {
      pos: [interpolate(recoilT, [0, 1], [2.3, 3.2]), 0, interpolate(recoilT, [0, 1], [-5.0, -4.7])],
      rotY: -0.25,
      pose: frame < 652 ? 'charge_up' : 'point',
      prevPose: 'idle',
      poseStartFrame: 618,
      clipId: frame >= 676 ? 'knockback_fall' : null,
      clipStartFrame: 676,
      clipSpeed: 1.05,
    };
  } else if (frame < 800) {
    // Shot 15: Goku urgently points toward Hyperbolic Time Chamber
    goku = {
      pos: [-2.1, 0, -5.8],
      rotY: 0.4,
      pose: 'point',
      prevPose: 'shrug',
      poseStartFrame: 738,
    };
    huss = {
      pos: [2.5, 0, -5.0],
      rotY: -0.45,
      pose: 'walk',
    };
  } else if (frame < 916) {
    // Shots 16-17: Hyperbolic Time Chamber — BOTH sprint forward under 10x gravity (4.8 studs apart!)
    const sprintT = interpolate(frame, [800, 916], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
    const zPos = interpolate(sprintT, [0, 1], [-8.4, -4.2]);
    goku = {
      pos: [-2.4, 0, zPos],
      rotY: 0.12,
      pose: 'run',
    };
    huss = {
      pos: [2.4, 0, zPos + 0.3],
      rotY: -0.12,
      pose: 'run',
    };
  } else if (frame < 974) {
    // Shot 18: Time Chamber nonstop drill — Goku punch_combo + Huss backflip!
    goku = {
      pos: [-2.4, 0, -4.5],
      rotY: 0.42,
      pose: 'charge_up',
      clipId: 'punch_combo',
      clipStartFrame: 916,
      clipSpeed: 1.2,
    };
    huss = {
      pos: [2.4, 0, -4.5],
      rotY: -0.42,
      pose: 'jump_cheer',
      clipId: 'backflip',
      clipStartFrame: 918,
      clipSpeed: 1.0,
    };
  } else if (frame < 1150) {
    // Shots 19-20: Room shakes -> Huss erupts with first pink spark (power_burst) -> Goku shocked!
    goku = {
      pos: [-2.4, 0, -4.5],
      rotY: 0.72,
      pose: frame >= 1052 ? 'shocked' : 'glance_turn',
      prevPose: frame >= 1052 ? 'glance_turn' : 'idle',
      poseStartFrame: frame >= 1052 ? 1052 : 976,
      reactionDelayFrames: 6,
      headYaw: 0.32,
    };
    huss = {
      pos: [2.4, 0, -4.5],
      rotY: -0.3,
      pose: 'charge_up',
      clipId: frame >= 1044 ? 'power_burst' : null,
      clipStartFrame: 1044,
      clipSpeed: 0.9,
    };
  } else if (frame < 1258) {
    // Shot 21: Wasteland Sunset Final Test — Goku triggers Ultra Instinct power_burst -> quiet tension hold!
    goku = {
      pos: [-2.5, 0, -5.4],
      rotY: 0.55,
      pose: frame >= 1226 ? 'hesitate' : 'talk',
      clipId: frame >= 1162 && frame < 1226 ? 'power_burst' : null,
      clipStartFrame: 1162,
      clipSpeed: 1.0,
    };
    huss = {
      pos: [2.6, 0, -5.4],
      rotY: -0.55,
      pose: frame >= 1220 ? 'charge_up' : 'idle',
      prevPose: 'idle',
      poseStartFrame: 1220,
    };
  } else if (frame < 1366) {
    // Shot 22: 360° TRANSFORMATION ORBIT — Huss backflips into mid-air Super Saiyan Rosé power_burst!
    const isBurst = frame >= 1302;
    goku = {
      pos: [-2.5, 0, -5.4],
      rotY: 0.85,
      pose: 'shocked',
      prevPose: 'hesitate',
      poseStartFrame: 1296,
      reactionDelayFrames: 6,
      headPitch: -0.28,
    };
    huss = {
      pos: [2.6, 0, -5.4],
      rotY: -0.35,
      pose: 'charge_up',
      clipId: isBurst ? 'power_burst' : 'backflip',
      clipStartFrame: isBurst ? 1302 : 1260,
      clipSpeed: isBurst ? 0.95 : 1.15,
    };
  } else if (frame < 1444) {
    // Shot 23: Super Saiyan Rosé Huss calmly waves: "Huss! Huss! Huss!"
    goku = {
      pos: [-2.5, 0, -5.4],
      rotY: 0.9,
      pose: 'shocked',
    };
    huss = {
      pos: [2.6, 0, -5.4],
      rotY: -0.15,
      pose: 'wave',
      prevPose: 'charge_up',
      poseStartFrame: 1366,
    };
  } else if (frame < 1576) {
    // Shot 24: Finale Shockwave — Rosé Huss effortless punch_combo launches Goku into knockback_fall!
    const launchT = cinematicEase(
      interpolate(frame, [1470, 1545], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
    );
    const arcY = launchT > 0 && launchT < 1 ? Math.sin(launchT * Math.PI) * 3.1 : 0;
    goku = {
      pos: [interpolate(launchT, [0, 1], [-2.5, -7.4]), arcY, interpolate(launchT, [0, 1], [-5.4, -6.4])],
      rotY: 0.9 + launchT * 0.45,
      pose: 'shocked',
      clipId: frame >= 1472 ? 'knockback_fall' : null,
      clipStartFrame: 1472,
      clipSpeed: 0.95,
    };
    huss = {
      pos: [2.6, 0, -5.4],
      rotY: -0.7,
      pose: 'idle',
      clipId: frame >= 1450 && frame < 1515 ? 'punch_combo' : null,
      clipStartFrame: 1450,
      clipSpeed: 1.0,
    };
  } else if (frame < 1628) {
    // Shot 25: Goku sitting stunned in the red dust
    goku = {
      pos: [-7.4, 0, -6.4],
      rotY: 0.55,
      pose: 'sit',
      headYaw: 0.25,
      headPitch: -0.18,
    };
    huss = {
      pos: [2.6, 0, -5.4],
      rotY: -0.45,
      pose: 'idle',
    };
  } else {
    // Shot 26: Sunset Finale — Rosé Huss joyful victory_jump -> wave right at camera!
    goku = {
      pos: [-7.4, 0, -6.4],
      rotY: 0.55,
      pose: 'sit',
    };
    huss = {
      pos: [2.6, 0, -5.4],
      rotY: 0.05,
      pose: 'wave',
      prevPose: 'idle',
      poseStartFrame: 1690,
      clipId: frame < 1690 ? 'victory_jump' : null,
      clipStartFrame: 1628,
      clipSpeed: 1.05,
    };
  }

  const hussFace: FaceExpression =
    frame < 281
      ? 'happy'
      : frame < 385
        ? 'focused'
        : frame < 498
          ? 'deadpan'
          : frame < 618
            ? frame >= 570
              ? 'shocked'
              : 'focused'
            : frame < 738
              ? frame >= 676
                ? 'shocked'
                : 'focused'
              : frame < 1366
                ? 'focused'
                : frame < 1444
                  ? 'happy'
                  : frame < 1540
                    ? 'angry'
                    : 'happy';
  huss.faceExpression = hussFace;

  return {huss, goku};
}
const tracks = compileBlocking(cuesData.durationInFrames, ['huss', 'goku'], blockingAt);

export const HussTrainsWithGokuShort: React.FC<HussTrainsWithGokuProps> = ({castMap}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const resolvedCast: CastMap = {
    ...HUSS_GOKU_DEFAULT_CAST,
    ...(castMap || {}),
  };

  // Zone & time-of-day progression
  const isTimeChamber = frame >= 800 && frame < 1150;
  const timeOfDay: 'day' | 'sunset' = frame >= 1150 ? 'sunset' : 'day';
  const zone: 'wasteland' | 'time_chamber' = isTimeChamber ? 'time_chamber' : 'wasteland';

  // Boulder destruction states
  const hookSplit =
    frame >= 18 && frame < 800
      ? interpolate(frame, [18, 48], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
      : 0;
  const finaleShatter =
    frame >= 1468 ? interpolate(frame, [1468, 1538], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 0;

  const {huss, goku} = blockingAt(frame);
  const acting = (role: keyof typeof tracks) => {
    const motion = samplePerformance(tracks[role], frame, 30);
    const speaking = cuesData.beatTimings.some(
      (b) => b.speaker === role && frame >= b.startFrame && frame < b.endFrame,
    );
    return {...motion, performance: {...motion.performance, speaking}};
  };
  const hussHasRoseHair = frame >= 1300;
  const hussHasPinkAura = (frame >= 1048 && frame < 1150) || frame >= 1300;
  const gokuUiAuraStrength =
    (frame >= 920 && frame < 1150) || (frame >= 1162 && frame < 1475) ? 1 : frame < 54 ? 0.85 : 0;

  // 3D Pebble Prop during Huss's comedic pickup_ground (frames 435..498)
  const showPebble = frame >= 435 && frame < 498;
  const pebbleLiftT = interpolate(frame, [470, 495], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const pebblePos: [number, number, number] = [2.05, 0.24 + pebbleLiftT * 2.15, -4.1];

  // Goku Blue-White Ki Blast (frames 536..610)
  const showGokuKi = frame >= 536 && frame <= 610;
  const gokuKiT = interpolate(frame, [548, 608], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const gokuKiPos: [number, number, number] = [
    interpolate(gokuKiT, [0, 1], [-1.7, 0.2]),
    interpolate(gokuKiT, [0, 1], [3.0, 2.2]),
    interpolate(gokuKiT, [0, 1], [-5.2, -9.2]),
  ];

  // Huss Comedic Tiny Pink Bubble (frames 650..692)
  const showPinkBubble = frame >= 650 && frame <= 692;
  const bubbleT = interpolate(frame, [650, 690], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const bubblePos: [number, number, number] = [
    interpolate(bubbleT, [0, 1], [1.9, 0.6]),
    2.9 + Math.sin(bubbleT * Math.PI) * 0.45,
    interpolate(bubbleT, [0, 1], [-4.8, -6.8]),
  ];

  // Final Massive Pink Rosé Shockwave (frames 1458..1530)
  const showFinalShockwave = frame >= 1458 && frame <= 1530;
  const shockT = interpolate(frame, [1458, 1530], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

  const captions = cuesData.captions as CaptionCue[];

  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      {/* Voiceover + Huss MP3 + Procedural SFX */}
      <Audio src={staticFile('audio/huss-trains-with-goku.wav')} volume={1.0} />
      {/* Subtle Background Music mixed cleanly underneath voiceover */}
      <Audio src={staticFile('song/TEMPOREX - Numbers-(147k).mp3')} volume={0.14} loop />

      <ThreeCanvas width={width} height={height} shadows dpr={1} camera={{position: [0, 5.2, 8], fov: 58}}>
        <CameraRig frame={frame} />

        <DragonBallRageArena
          zone={zone}
          timeOfDay={timeOfDay}
          boulderSplit={hookSplit}
          allBouldersShatter={finaleShatter}
          frame={frame}
        />

        {/* Goku Ultra Instinct (Model Factory R15) */}
        <CastCharacter
          roleName="Goku (Sư phụ Ultra Instinct)"
          castRef={resolvedCast.goku}
          {...acting('goku')}
          headYawOffset={goku.headYaw}
          headPitchOffset={goku.headPitch}
          position={goku.pos}
          rotation={[0, goku.rotY, 0]}
          phaseOffset={0.4}
        />
        <SilverUiAura position={goku.pos} frame={frame} strength={gokuUiAuraStrength} />

        {/* Huss (Built-in Pink Hoodie + Real Roblox Super Saiyan Rosé Hair & Pink Double Outline Aura!) */}
        <CastCharacter
          roleName="Huss (Học trò áo hồng)"
          castRef={resolvedCast.huss}
          {...acting('huss')}
          headYawOffset={huss.headYaw}
          headPitchOffset={huss.headPitch}
          position={huss.pos}
          rotation={[0, huss.rotY, 0]}
          phaseOffset={1.2}
          superRoseHair={hussHasRoseHair}
          pinkDoubleAura={hussHasPinkAura}
          energyAura={frame >= 1300 && frame < 1550}
        />

        {/* Cute Pebble prop for Huss's comedic pickup_ground */}
        {showPebble && (
          <mesh position={pebblePos} castShadow>
            <dodecahedronGeometry args={[0.24, 0]} />
            <meshStandardMaterial color="#9a7b66" roughness={0.85} />
          </mesh>
        )}

        {/* Goku Blue-White Ki Blast */}
        {showGokuKi && <KiBlastOrb position={gokuKiPos} radius={0.44 + gokuKiT * 0.28} color="#38bdf8" />}

        {/* Huss Comedic Tiny Pink Bubble */}
        {showPinkBubble && <KiBlastOrb position={bubblePos} radius={0.22} color="#ff4b8b" intensity={1.8} />}

        {/* Final Massive Pink Rosé Shockwave */}
        {showFinalShockwave && (
          <group position={[2.6, 2.8, -5.4]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1 + shockT * 11, 1 + shockT * 11, 1]}>
              <torusGeometry args={[1.4, 0.24, 14, 36]} />
              <meshStandardMaterial
                color="#ff4b8b"
                emissive="#ff4b8b"
                emissiveIntensity={3.5}
                transparent
                opacity={Math.max(0, 1 - shockT)}
              />
            </mesh>
            <KiBlastOrb
              position={[-shockT * 5.8, 0, -shockT * 1.4]}
              radius={0.9 + shockT * 1.65}
              color="#ff4b8b"
              intensity={3.2}
            />
          </group>
        )}
      </ThreeCanvas>

      {/* Clean Word-by-Word Captions ONLY (zero floating cards or emojis!) */}
      <ShortsHUD captions={captions} style="energetic" />
    </AbsoluteFill>
  );
};

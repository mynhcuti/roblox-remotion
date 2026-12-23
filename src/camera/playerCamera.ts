import {cinematicEase, tensionTremor} from '../animation/gsapEasing';

export type CameraShotType =
  | 'player_follow'
  | 'wide_push'
  | 'medium_34'
  | 'two_shot'
  | 'over_shoulder'
  | 'speaker_mcu'
  | 'secondary_mcu'
  | 'dramatic_low'
  | 'reveal_close'
  | 'prop_insert'
  | 'finale_pullback'
  | 'bird_eye_lane'
  | 'desk_two_shot'
  | 'prop_hero'
  | 'follow_track'
  | 'crane_reveal'
  | 'combat_clash'
  | 'combat_impact_zoom'
  | 'combat_aerial_dive'
  | 'combat_overhead'
  | 'combat_orbit_slowmo'
  | 'coin_impact_low'
  | 'cinematic_50mm';

export interface CameraRigPose {
  pos: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  /** Optional Dutch tilt roll in radians (positive tilts horizon counter-clockwise) */
  roll?: number;
}

export interface TheatreStaging {
  protagonistPos: [number, number, number];
  protagonistRot: [number, number, number];
  secondaryPos: [number, number, number];
  secondaryRot: [number, number, number];
}

const CLOSE_SHOTS = new Set<CameraShotType>(['speaker_mcu', 'secondary_mcu', 'reveal_close', 'prop_hero', 'combat_impact_zoom']);
const HARD_CUT_SHOTS = new Set<CameraShotType>([
  'reveal_close',
  'prop_insert',
  'prop_hero',
  'dramatic_low',
  'combat_clash',
  'combat_impact_zoom',
  'combat_aerial_dive',
  'combat_overhead',
  'combat_orbit_slowmo',
  'coin_impact_low',
]);

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * cinematicEase(t);
}

function distXZ(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
}

function bearingDeg(camPos: [number, number, number], target: [number, number, number]): number {
  return (Math.atan2(camPos[0] - target[0], camPos[2] - target[2]) * 180) / Math.PI;
}

function angularDeltaDeg(a: number, b: number): number {
  let d = Math.abs(a - b) % 360;
  if (d > 180) d = 360 - d;
  return d;
}

/**
 * 3/4 Theatre Staging (from 29Sandesh/roblox-in-this-town `camera_and_shots.md` §5):
 * - Keeps characters >= 3.4 studs apart (zero clipping rule).
 * - Angles both actors ~32-40° open toward camera (so flat 2D Roblox faces NEVER disappear in pure profile,
 *   while still reading as interacting with each other instead of staring awkwardly at the lens).
 */
export function computeTheatreStaging(location: string): TheatreStaging {
  if (location === 'elevator_lobby') {
    return {
      protagonistPos: [-1.95, 0.1, -5.2],
      protagonistRot: [0, 0.42, 0],
      secondaryPos: [2.05, 0.1, -5.35],
      secondaryRot: [0, -0.44, 0],
    };
  }
  if (location === 'house_hallway') {
    return {
      protagonistPos: [-1.85, 0.1, -4.0],
      protagonistRot: [0, 0.4, 0],
      secondaryPos: [1.95, 0.1, -4.2],
      secondaryRot: [0, -0.42, 0],
    };
  }
  if (location === 'classroom' || location === 'classroom_night') {
    return {
      protagonistPos: [-2.25, 0, 1.65],
      protagonistRot: [0, 0.34, 0],
      secondaryPos: [2.25, 0, 1.65],
      secondaryRot: [0, -0.34, 0],
    };
  }
  if (location === 'cozy_kitchen' || location === 'cozy_kitchen_day') {
    return {
      protagonistPos: [-2.15, 0, 0.2],
      protagonistRot: [0, 0.95, 0],
      secondaryPos: [2.15, 0, 0.2],
      secondaryRot: [0, -0.95, 0],
    };
  }
  if (location === 'village_lane' || location === 'village_lane_night') {
    return {
      protagonistPos: [-1.8, 0.08, 1.8],
      protagonistRot: [0, 0.38, 0],
      secondaryPos: [1.8, 0.08, 1.2],
      secondaryRot: [0, -0.4, 0],
    };
  }
  if (location === 'mist_forest') {
    return {
      protagonistPos: [-2.4, 0.08, 1.2],
      protagonistRot: [0, 0.44, 0],
      secondaryPos: [2.4, 0.08, 1.0],
      secondaryRot: [0, -0.44, 0],
    };
  }
  if (location.startsWith('map:')) {
    return {
      protagonistPos: [-1.8, 0.05, 1.2],
      protagonistRot: [0, 0.36, 0],
      secondaryPos: [1.8, 0.05, 1.0],
      secondaryRot: [0, -0.36, 0],
    };
  }
  return {
    protagonistPos: [-2.15, 0.2, -5.6],
    protagonistRot: [0, 0.42, 0],
    secondaryPos: [2.15, 0.2, -5.8],
    secondaryRot: [0, -0.44, 0],
  };
}

/**
 * Evaluates a Roblox Player-Camera / Cinematic shot pose at normalized shot progress `t` (0..1).
 *
 * Key measured viral guardrails (`roblox-in-this-town`):
 * - `player_follow` (base camera): FOV 60°, height 7.4-8.4 studs looking down ~18-22°, distance 10-12 studs.
 * - `over_shoulder`: foreground shoulder depth in lower-third while staying on one side of the 180° line.
 * - `speaker_mcu` / `secondary_mcu`: tighter FOV 38° accent reserved for punchlines/key reactions (10-15% of video).
 */
export function evaluateCameraShot(
  cameraType: CameraShotType,
  staging: TheatreStaging,
  location: string,
  t: number,
  frame: number,
  angleBiasDeg = 0,
  focusPos?: [number, number, number],
  impactShake = 0,
): CameraRigPose {
  const pPos = staging.protagonistPos;
  const sPos = staging.secondaryPos;
  const midX = (pPos[0] + sPos[0]) * 0.5;
  const midZ = (pPos[2] + sPos[2]) * 0.5;
  // Clamp z inside tight interiors/RobloxTown so walls & roadside buildings never occlude camera
  const maxSafeZ =
    location.startsWith('town_')
      ? 7.8
      : location.startsWith('treadmill_')
        ? 10.2
        : location.startsWith('classroom')
          ? 12.6
          : location.startsWith('cozy_kitchen')
            ? 12.2
            : 14.5;
  const clampZ = (z: number) => Math.min(maxSafeZ, z);

  let cam: CameraRigPose;

  switch (cameraType) {
    case 'player_follow': {
      // Base Roblox Player Camera: elevated looking down ~18°, wide FOV 60°, whole scene + both actors live in frame
      cam = {
        pos: [
          midX + lerp(-2.4, 2.2, t),
          lerp(7.9, 7.2, t),
          clampZ(midZ + lerp(13.6, 12.8, t)),
        ],
        lookAt: [midX + lerp(-0.3, 0.3, t), 3.1, midZ],
        fov: 66,
      };
      break;
    }

    case 'wide_push': {
      // Establishing elevated glide showing world geography + characters
      cam = {
        pos: [
          midX + lerp(-3.2, 1.4, t),
          lerp(7.2, 5.9, t),
          clampZ(midZ + lerp(12.6, 9.8, t)),
        ],
        lookAt: [midX, 3.3, midZ - 1.4],
        fov: 58,
      };
      break;
    }

    case 'medium_34': {
      // Open 3/4 medium shot on protagonist from the OPEN (-X) side so secondary never blocks the lens
      cam = {
        pos: [
          pPos[0] - lerp(1.6, 0.9, t),
          lerp(5.0, 4.6, t),
          clampZ(pPos[2] + lerp(9.2, 8.2, t)),
        ],
        lookAt: [pPos[0] + 0.45, 3.35, pPos[2]],
        fov: 52,
      };
      break;
    }

    case 'over_shoulder': {
      // Foreground depth: shoot cleanly past secondary's shoulder (subtle lower-right accent, never blocking)
      cam = {
        pos: [
          sPos[0] + lerp(2.2, 1.8, t),
          lerp(5.1, 4.8, t),
          clampZ(sPos[2] + lerp(5.6, 4.9, t)),
        ],
        lookAt: [pPos[0], 3.4, pPos[2]],
        fov: 48,
      };
      break;
    }

    case 'two_shot': {
      // Elevated 3/4 two-shot where both faces stay readable and never pure profile
      cam = {
        pos: [
          midX + lerp(-1.8, 1.6, t),
          lerp(5.2, 4.9, t),
          clampZ(midZ + lerp(13.6, 12.8, t)),
        ],
        lookAt: [midX, 3.25, midZ],
        fov: 66,
      };
      break;
    }

    case 'speaker_mcu': {
      // Accent medium close-up (tighter lens FOV 38°, slightly above eye height, 3/4 angle)
      cam = {
        pos: [
          pPos[0] + lerp(1.4, 0.9, t),
          lerp(4.05, 3.9, t),
          clampZ(pPos[2] + lerp(6.8, 6.0, t)),
        ],
        lookAt: [pPos[0], 4.05, pPos[2]],
        fov: 38,
      };
      break;
    }

    case 'secondary_mcu': {
      // Accent medium close-up on secondary actor (opposite 3/4 side, still front of 180° line!)
      cam = {
        pos: [
          sPos[0] + lerp(-1.4, -0.9, t),
          lerp(4.05, 3.9, t),
          clampZ(sPos[2] + lerp(6.8, 6.0, t)),
        ],
        lookAt: [sPos[0], 4.05, sPos[2]],
        fov: 38,
      };
      break;
    }

    case 'reveal_close': {
      if (location === 'house_exterior_night' || location === 'house_exterior_sunset') {
        cam = {
          pos: [lerp(1.8, 3.2, t), lerp(5.4, 6.4, t), lerp(1.2, -2.8, t)],
          lookAt: [3.4, 6.6, -10.2],
          fov: 44,
        };
      } else {
        cam = {
          pos: [pPos[0] + lerp(0.9, 0.35, t), lerp(4.1, 3.85, t), clampZ(pPos[2] + lerp(5.8, 4.9, t))],
          lookAt: [pPos[0], 4.15, pPos[2]],
          fov: 36,
        };
      }
      break;
    }

    case 'prop_insert':
    case 'prop_hero': {
      // Focused object/detail insert aimed at real 3D prop coordinates when supplied (never empty air)
      const isWindow = !focusPos && (location === 'house_exterior_night' || location === 'house_exterior_sunset');
      const targetX = focusPos ? focusPos[0] : isWindow ? 3.4 : midX;
      const targetY = focusPos ? focusPos[1] : isWindow ? 6.5 : 2.9;
      const targetZ = focusPos ? focusPos[2] : isWindow ? -10.2 : midZ - 1.2;
      const distStart = cameraType === 'prop_hero' ? 4.4 : 5.2;
      const distEnd = cameraType === 'prop_hero' ? 3.45 : 4.2;
      cam = {
        pos: [
          targetX + lerp(-0.95, 0.75, t),
          targetY + lerp(0.85, 0.55, t),
          clampZ(targetZ + lerp(distStart, distEnd, t)),
        ],
        lookAt: [targetX, targetY, targetZ],
        fov: cameraType === 'prop_hero' ? 36 : 38,
      };
      break;
    }

    case 'bird_eye_lane': {
      // Elevated ~38° diagonal street/village tracking shot (Rô Tới Chơi establishing travel cadence)
      const target = focusPos ?? [midX, 2.4, midZ];
      cam = {
        pos: [
          target[0] + lerp(-4.2, 2.4, t),
          lerp(11.8, 10.2, t),
          clampZ(target[2] + lerp(11.4, 8.6, t)),
        ],
        lookAt: [target[0], Math.max(2.0, target[1]), target[2] - lerp(1.5, 0.2, t)],
        fov: 56,
      };
      break;
    }

    case 'desk_two_shot': {
      // Intimate seated desk / kitchen-table 3/4 two-shot calibrated for 9:16 vertical aspect so both actors stay unclipped
      cam = {
        pos: [
          midX + lerp(-1.15, 1.15, t),
          lerp(4.95, 4.55, t),
          clampZ(midZ + lerp(11.6, 10.6, t)),
        ],
        lookAt: [midX, 3.05, midZ - 0.5],
        fov: 60,
      };
      break;
    }

    case 'follow_track': {
      // Dynamic 3/4 side-front tracking dolly locked to moving protagonist or focused actor
      const target = focusPos ?? pPos;
      cam = {
        pos: [
          target[0] + lerp(-2.6, -1.8, t),
          lerp(4.6, 4.3, t),
          clampZ(target[2] + lerp(8.4, 7.4, t)),
        ],
        lookAt: [target[0] + 0.3, target[1] + 3.1, target[2]],
        fov: 54,
      };
      break;
    }

    case 'crane_reveal': {
      // Dramatic vertical crane rise & pull calibrated for 9:16 multi-actor forest/town reveals
      const target = focusPos ?? [midX, 2.8, midZ - 1.2];
      cam = {
        pos: [
          target[0] + lerp(-1.2, 1.6, t),
          lerp(3.8, 9.2, t),
          clampZ(target[2] + lerp(9.4, 13.8, t)),
        ],
        lookAt: [target[0], target[1] + 0.35, target[2]],
        fov: 60,
      };
      break;
    }

    case 'dramatic_low': {
      const shakeX = tensionTremor(frame / 45, 0.055);
      const shakeY = tensionTremor(frame / 58 + 0.3, 0.032);
      cam = {
        pos: [
          midX + shakeX + lerp(-1.2, 1.0, t),
          shakeY + lerp(2.5, 3.1, t),
          clampZ(midZ + lerp(8.4, 7.0, t)),
        ],
        lookAt: [midX, 3.85, midZ - 1.2],
        fov: 50,
      };
      break;
    }

    case 'combat_clash': {
      // Aggressive GoodBloxGoodDream Dutch-tilt low-angle two-fighter exchange camera
      const target = focusPos ?? [midX, 2.7, midZ];
      const ang = -0.35 + t * 0.52;
      const dist = 8.4 - t * 1.1;
      cam = {
        pos: [
          target[0] + Math.sin(ang) * dist,
          lerp(2.4, 3.3, t),
          clampZ(target[2] + Math.cos(ang) * dist),
        ],
        lookAt: [midX, 2.85, midZ],
        fov: 54,
        roll: -0.14 + t * 0.08,
      };
      break;
    }

    case 'combat_impact_zoom': {
      // Snap zoom-punch straight onto strike/parry contact with tilted recoil energy
      const target = focusPos ?? [midX, 3.1, midZ];
      const snap = Math.min(1, t * 2.6);
      const easeSnap = 1 - Math.pow(1 - snap, 3);
      cam = {
        pos: [
          target[0] + lerp(-1.1, 0.35, easeSnap),
          target[1] + 2.55 + lerp(0.55, 0.1, easeSnap),
          clampZ(target[2] + lerp(6.8, 4.7, easeSnap)),
        ],
        lookAt: [target[0], target[1] + 2.8, target[2]],
        fov: lerp(52, 39, easeSnap),
        roll: 0.13 * (1 - t * 0.35),
      };
      break;
    }

    case 'combat_aerial_dive': {
      // High-angle dramatic plunge camera looking down at target (z6pf2ued8k8 1.55s)
      const target = focusPos ?? [midX, 2.4, midZ];
      cam = {
        pos: [
          target[0] + lerp(-2.4, 1.4, t),
          lerp(11.2, 4.8, t),
          clampZ(target[2] + lerp(7.8, 6.2, t)),
        ],
        lookAt: [target[0], 2.2, target[2]],
        fov: 58,
        roll: -0.16 * (1 - t * 0.5),
      };
      break;
    }

    case 'combat_overhead': {
      // Pure top-down tactical tracking camera for dashes & ground slams (_EZC3AD8jdc 36.65s)
      const target = focusPos ?? [midX, 2.0, midZ];
      cam = {
        pos: [
          target[0] + lerp(-1.2, 1.2, t),
          lerp(13.2, 11.4, t),
          clampZ(target[2] + 3.4),
        ],
        lookAt: [target[0], 1.6, target[2]],
        fov: 56,
        roll: 0.06,
      };
      break;
    }

    case 'combat_orbit_slowmo': {
      // Dramatic 110° slow-mo circular orbit around charging fighter (zSBMSMJ6Uqg 122s)
      const target = focusPos ?? [midX, 3.0, midZ];
      const ang = -0.95 + t * 1.9;
      const dist = 7.4 - Math.sin(t * Math.PI) * 0.9;
      cam = {
        pos: [
          target[0] + Math.sin(ang) * dist,
          lerp(2.7, 4.2, t),
          clampZ(target[2] + Math.cos(ang) * dist),
        ],
        lookAt: [target[0], target[1] + 2.9, target[2]],
        fov: 50,
        roll: -0.11 + t * 0.22,
      };
      break;
    }

    case 'coin_impact_low': {
      // Low-angle coin-drop hero shot (like @rotoichoi 3.15s-3.60s & 130.5s!)
      // Camera tracks smoothly down to floor/desk level watching the gold coin tumble, bounce & flash!
      const target = focusPos ?? [pPos[0], 0.25, pPos[2] + 0.8];
      cam = {
        pos: [
          target[0] + lerp(0.55, 0.15, t),
          Math.max(0.55, target[1] + lerp(2.15, 0.88, t)),
          clampZ(target[2] + lerp(4.2, 3.35, t)),
        ],
        lookAt: [target[0], Math.max(0.15, target[1] + lerp(1.05, 0.16, t)), target[2]],
        fov: 40,
      };
      break;
    }

    case 'cinematic_50mm': {
      // Classic 50mm compressed storytelling lens (like Brixy Blender 50mm portrait/medium framing)
      const target = focusPos ?? [midX, 3.1, midZ];
      cam = {
        pos: [
          target[0] + lerp(-1.2, 0.85, t),
          lerp(3.65, 3.45, t),
          clampZ(target[2] + lerp(10.8, 9.6, t)),
        ],
        lookAt: [target[0], target[1] + 2.85, target[2]],
        fov: 38,
      };
      break;
    }

    case 'finale_pullback':
    default: {
      cam = {
        pos: [
          midX + lerp(-0.6, 1.4, t),
          lerp(4.8, 7.2, t),
          clampZ(midZ + lerp(8.4, 11.8, t)),
        ],
        lookAt: [midX, 3.25, midZ],
        fov: 58,
      };
      break;
    }
  }

  // Optional anti-jump-cut orbital offset around lookAt (stays strictly in front of the 180° line!)
  if (Math.abs(angleBiasDeg) > 1) {
    const rad = (angleBiasDeg * Math.PI) / 180;
    const dx = cam.pos[0] - cam.lookAt[0];
    const dz = cam.pos[2] - cam.lookAt[2];
    const rx = dx * Math.cos(rad) - dz * Math.sin(rad);
    const rz = dx * Math.sin(rad) + dz * Math.cos(rad);
    // Only apply if camera remains cleanly on the front (+Z) side of the 180° line
    if (rz > 2.2) {
      cam.pos = [cam.lookAt[0] + rx, cam.pos[1], clampZ(cam.lookAt[2] + rz)];
    }
  }

  // Optional decaying camera impact shake on punch/stumble/reveal beats
  if (impactShake > 0.005) {
    const sx = tensionTremor(frame * 0.42, 0.24 * impactShake);
    const sy = tensionTremor(frame * 0.55 + 1.3, 0.18 * impactShake);
    cam.pos = [cam.pos[0] + sx, cam.pos[1] + sy, cam.pos[2]];
    cam.lookAt = [cam.lookAt[0] + sx * 0.35, cam.lookAt[1] + sy * 0.35, cam.lookAt[2]];
  }

  return cam;
}

/**
 * Smoothly glides between two camera poses in the same location over a transition tail (`alpha` 0..1),
 * interpolating lookAt point + position + FOV cleanly without direction-vector flip artifacts.
 */
export function glideCameraPose(from: CameraRigPose, to: CameraRigPose, alpha: number): CameraRigPose {
  const w = cinematicEase(Math.max(0, Math.min(1, alpha)));
  return {
    pos: [
      from.pos[0] + (to.pos[0] - from.pos[0]) * w,
      from.pos[1] + (to.pos[1] - from.pos[1]) * w,
      from.pos[2] + (to.pos[2] - from.pos[2]) * w,
    ],
    lookAt: [
      from.lookAt[0] + (to.lookAt[0] - from.lookAt[0]) * w,
      from.lookAt[1] + (to.lookAt[1] - from.lookAt[1]) * w,
      from.lookAt[2] + (to.lookAt[2] - from.lookAt[2]) * w,
    ],
    fov: from.fov + (to.fov - from.fov) * w,
    roll: (from.roll ?? 0) + ((to.roll ?? 0) - (from.roll ?? 0)) * w,
  };
}

export interface CameraPlanInput {
  location: string;
  cameraType: CameraShotType;
}

export interface CameraGrammarResolution {
  resolvedTypes: CameraShotType[];
  angleBiasesDeg: number[];
  shouldGlideFromPrev: boolean[];
  fixedJumpCuts: number;
  fixedBackToBackCloseups: number;
}

/**
 * Enforces cinematic camera grammar across a shot sequence:
 * 1. Prevents 2 close-ups in a row (converts the 2nd into `over_shoulder` or `medium_34`).
 * 2. Detects jump cuts in the same location (< 30° angle delta AND < 1.5x distance ratio)
 *    and resolves them cleanly via a 34° front-hemisphere angle bias (preserving the 180° rule).
 * 3. Flags when consecutive same-location shots should glide smoothly instead of hard-cutting.
 */
export function resolveCameraGrammar(plan: CameraPlanInput[]): CameraGrammarResolution {
  const resolvedTypes: CameraShotType[] = [];
  const angleBiasesDeg: number[] = [];
  const shouldGlideFromPrev: boolean[] = [];
  let fixedJumpCuts = 0;
  let fixedBackToBackCloseups = 0;

  for (let i = 0; i < plan.length; i++) {
    let type = plan[i].cameraType;
    let bias = 0;
    let glide = false;

    if (i > 0) {
      const prevType = resolvedTypes[i - 1];
      const sameLocation = plan[i].location === plan[i - 1].location;

      // Rule 1: Never 2 tight close-ups in a row (breaks rhythm & loses world context)
      if (CLOSE_SHOTS.has(prevType) && CLOSE_SHOTS.has(type)) {
        type = type === 'secondary_mcu' ? 'over_shoulder' : 'medium_34';
        fixedBackToBackCloseups++;
      }

      // Rule 2: Anti jump-cut check in same location (require >= 30° angle change OR >= 1.5x size change)
      if (sameLocation) {
        const staging = computeTheatreStaging(plan[i].location);
        const prevEnd = evaluateCameraShot(prevType, staging, plan[i - 1].location, 1, 0, angleBiasesDeg[i - 1]);
        const curStart = evaluateCameraShot(type, staging, plan[i].location, 0, 0, 0);

        const deg = angularDeltaDeg(bearingDeg(prevEnd.pos, prevEnd.lookAt), bearingDeg(curStart.pos, curStart.lookAt));
        const dPrev = Math.max(0.5, distXZ(prevEnd.pos, prevEnd.lookAt));
        const dCur = Math.max(0.5, distXZ(curStart.pos, curStart.lookAt));
        const sizeRatio = Math.max(dPrev / dCur, dCur / dPrev);

        if (deg < 30 && sizeRatio < 1.5) {
          if (prevType === type && !HARD_CUT_SHOTS.has(type)) {
            // Same shot type in same place -> continuous glide instead of jarring jump cut
            glide = true;
          } else {
            // Alternate side (+34° / -34°) to clear the 30° jump-cut threshold cleanly
            bias = angleBiasesDeg[i - 1] >= 0 ? -34 : 34;
            fixedJumpCuts++;
          }
        } else if (
          !HARD_CUT_SHOTS.has(type) &&
          !HARD_CUT_SHOTS.has(prevType) &&
          !CLOSE_SHOTS.has(type) &&
          deg <= 68
        ) {
          // Smooth drone/player glide between wide/medium stations in the same place
          glide = true;
        }
      }
    }

    resolvedTypes.push(type);
    angleBiasesDeg.push(bias);
    shouldGlideFromPrev.push(glide);
  }

  return {
    resolvedTypes,
    angleBiasesDeg,
    shouldGlideFromPrev,
    fixedJumpCuts,
    fixedBackToBackCloseups,
  };
}

/**
 * Balanced viral shot-mix inference (replaces the old eye-level MCU spam):
 * Aims for ~45-55% player_follow/wide, ~30-40% medium_34/over_shoulder/two_shot,
 * ~10-15% close-up accents (twist/key line only), and ~5-10% prop inserts.
 */
export function inferBalancedCameraType(
  beat: {scene: string; speaker: string; cameraType?: CameraShotType},
  idx: number,
  total: number,
): CameraShotType {
  if (beat.cameraType) return beat.cameraType;
  if (idx === 0) return 'medium_34'; // Hook: subject readable immediately by 1.5s, then pull into player camera
  if (idx === 1) return 'player_follow';
  if (idx === total - 1) return 'finale_pullback';
  if (beat.scene === 'twist') return 'reveal_close';
  if (beat.scene === 'climax') return idx % 2 === 0 ? 'dramatic_low' : 'speaker_mcu';

  if (beat.speaker !== 'narrator') {
    const sp = beat.speaker.toLowerCase();
    const isSecondary =
      sp.includes('mayor') ||
      sp.includes('mom') ||
      sp.includes('police') ||
      sp.includes('other') ||
      sp.includes('stranger') ||
      sp.includes('goku') ||
      sp.includes('secondary');
    if (isSecondary) {
      // Alternate over-the-shoulder & player_follow instead of spamming tight MCU on every line
      return idx % 3 === 0 ? 'secondary_mcu' : 'over_shoulder';
    }
    return idx % 4 === 2 ? 'speaker_mcu' : 'medium_34';
  }

  // Narrator lines: stay mostly in Roblox Player Camera & Two-Shot so the living world breathes
  const mod = idx % 4;
  if (mod === 0) return 'player_follow';
  if (mod === 1) return 'two_shot';
  if (mod === 2) return 'wide_push';
  return 'over_shoulder';
}

import {bindAtlas} from './faceAtlas';
import * as THREE from 'three';
import {inferFaceExpression, type FaceExpression, type Performance} from './acting';
import type {PoseName} from './poses';

// Eye opening, smile crease, brow slope, mouth width, opening, smile curvature.
const features: Record<FaceExpression, number[]> = {
  happy: [1.18, 0.0, -0.1, 68, 22, 34],
  focused: [1.12, 0, 0.52, 54, 0, -4],
  shocked: [1.58, 0, -0.35, 38, 52, 0],
  deadpan: [1.06, 0, 0.02, 58, 0, -2],
  angry: [1.14, 0, 1.15, 76, 36, -16],
  scared: [1.5, 0, -0.85, 58, 36, -24],
  smug: [1.08, 0, 0.36, 66, 10, 26],
  sad: [1.26, 0, -0.78, 52, 10, -24],
  closed_eyes: [0.02, 0.08, -0.1, 48, 0, 4],
  wince: [0.0, 0.95, 0.65, 68, 12, -22],
  mock_laugh: [0.0, 1.0, 0.12, 84, 62, 30],
  gasp: [1.62, 0, -0.25, 34, 58, 0],
};

export type EyeStyle =
  | 'normal'
  | 'sharingan_1'
  | 'sharingan_2'
  | 'sharingan_3'
  | 'mangekyo_sasuke'
  | 'mangekyo_shisui'
  | 'mangekyo_obito'
  | 'mangekyo_madara'
  | 'mangekyo_itachi'
  | 'rinnegan'
  | 'saiyan_ssj'
  | 'saiyan_ssj3'
  | 'saiyan_god'
  | 'saiyan_blue'
  | 'saiyan_ssbe'
  | 'saiyan_rose'
  | 'saiyan_ui'
  | 'saiyan_ue'
  | 'saiyan_beast'
  | 'saiyan_lssj';

function isSaiyanEyeStyle(style: EyeStyle | undefined): style is
  | 'saiyan_ssj'
  | 'saiyan_ssj3'
  | 'saiyan_god'
  | 'saiyan_blue'
  | 'saiyan_ssbe'
  | 'saiyan_rose'
  | 'saiyan_ui'
  | 'saiyan_ue'
  | 'saiyan_beast'
  | 'saiyan_lssj' {
  return Boolean(style && style.startsWith('saiyan_'));
}

const SAIYAN_EYE_THEMES: Record<
  | 'saiyan_ssj'
  | 'saiyan_ssj3'
  | 'saiyan_god'
  | 'saiyan_blue'
  | 'saiyan_ssbe'
  | 'saiyan_rose'
  | 'saiyan_ui'
  | 'saiyan_ue'
  | 'saiyan_beast'
  | 'saiyan_lssj',
  {
    irisInner: string;
    irisOuter: string;
    pupil: string | null;
    browColor: string | null; // null = browless furrowed ridge (SSJ3 / Ultra Ego)
    glow?: string;
    starHighlight?: boolean;
  }
> = {
  saiyan_ssj: {irisInner: '#2dd4bf', irisOuter: '#0f766e', pupil: '#0b0e14', browColor: '#eab308'},
  saiyan_ssj3: {irisInner: '#2dd4bf', irisOuter: '#0f766e', pupil: '#0b0e14', browColor: null},
  saiyan_god: {irisInner: '#f87171', irisOuter: '#dc2626', pupil: '#180507', browColor: '#dc2626'},
  saiyan_blue: {irisInner: '#38bdf8', irisOuter: '#0284c7', pupil: '#07131f', browColor: '#0284c7'},
  saiyan_ssbe: {irisInner: '#60a5fa', irisOuter: '#1d4ed8', pupil: '#050b1f', browColor: '#1d4ed8', starHighlight: true},
  saiyan_rose: {irisInner: '#e2e8f0', irisOuter: '#94a3b8', pupil: '#0f172a', browColor: '#ec4899'},
  saiyan_ui: {irisInner: '#ffffff', irisOuter: '#cbd5e1', pupil: '#0f172a', browColor: '#cbd5e1', glow: '#e0f2fe', starHighlight: true},
  saiyan_ue: {irisInner: '#c084fc', irisOuter: '#7c3aed', pupil: '#140624', browColor: null, glow: '#a855f7'},
  saiyan_beast: {irisInner: '#ef4444', irisOuter: '#991b1b', pupil: '#0b0408', browColor: '#e2e8f0', glow: '#ef4444'},
  saiyan_lssj: {irisInner: '#ffffff', irisOuter: '#dcfce7', pupil: null, browColor: '#22c55e', glow: '#4ade80'},
};

export interface FaceInput {
  pose: PoseName;
  prevPose?: PoseName | null;
  faceExpression?: FaceExpression;
  eyeStyle?: EyeStyle;
  poseStartFrame?: number;
  clipId?: string | null;
  phaseOffset?: number;
  headYawOffset?: number;
  headPitchOffset?: number;
  performance?: Performance;
}

export function faceState(input: FaceInput, frame: number, fps: number) {
  const expression = input.faceExpression ?? inferFaceExpression(input.pose, undefined, input.clipId);
  const previous =
    input.performance?.previous ?? (input.prevPose ? {pose: input.prevPose, face: undefined, clipId: null} : undefined);
  const old = previous?.face ?? (previous && inferFaceExpression(previous.pose, undefined, previous.clipId));
  const time = frame / fps + (input.phaseOffset ?? 0);
  // Crisp @rotoichoi-style 2-frame cartoon pop transitions (snappy, readable on mobile!)
  const duration = expression === 'shocked' || expression === 'gasp' || expression === 'wince' ? 2 : 3;
  const progress = THREE.MathUtils.clamp(
    (frame - (input.poseStartFrame ?? 0)) / Math.min(duration, input.performance?.blendFrames ?? duration),
    0,
    1,
  );
  const mix = progress * progress * (3 - 2 * progress);
  const values = features[expression].map((v, i) => THREE.MathUtils.lerp(features[old ?? expression][i], v, mix));
  const blink =
    expression === 'shocked' || expression === 'gasp' || expression === 'wince' || expression === 'mock_laugh'
      ? 0
      : Math.max(0, 1 - Math.abs(((time + 0.71) % 3.47) - 1.62) / 0.085);
  const speaking = input.performance?.speaking ?? input.pose === 'talk';
  const rawEnv = input.performance?.speechLevel;
  const speech =
    rawEnv !== undefined
      ? speaking
        ? THREE.MathUtils.clamp(rawEnv, 0, 1)
        : 0
      : speaking
        ? 0.5 + 0.32 * Math.sin(time * 23) + 0.18 * Math.sin(time * 14)
        : 0;
  // Give a smile closed beats too. A fixed additive opening is barely visible
  // on an already open mouth.
  if (speaking && expression !== 'gasp' && expression !== 'shocked') {
    values[4] = values[4] * 0.15 + speech * 54;
    values[3] *= 0.8 + 0.2 * speech;
  }
  const eyeStyle = input.eyeStyle ?? 'normal';
  if (eyeStyle !== 'normal' && expression !== 'closed_eyes') {
    // Keep Sharingan/Mangekyo/Rinnegan eyes clearly visible rather than collapsing into smiling creases
    values[0] = Math.max(values[0], 1.05);
    values[1] = 0;
  }
  values[1] *= 1 - blink;

  return {
    expression,
    values,
    blink,
    speech,
    eyeStyle,
    gaze: THREE.MathUtils.clamp((input.headYawOffset ?? 0) * 2.1 + 0.06 * Math.sin(time * 1.7), -1, 1),
    gazeY: THREE.MathUtils.clamp((input.headPitchOffset ?? 0) * 2.2, -0.9, 1.0),
  };
}

export function createFaceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

function drawTomoe(ctx: CanvasRenderingContext2D, ringR: number, angle: number, size: number) {
  ctx.save();
  ctx.rotate(angle);
  ctx.translate(ringR, 0);
  ctx.rotate(Math.PI * 0.62);
  ctx.fillStyle = '#0b0a10';
  ctx.beginPath();
  ctx.arc(0, 0, size, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size * 0.4, -size * 0.6);
  ctx.quadraticCurveTo(size * 1.85, -size * 0.1, size * 1.1, size * 1.55);
  ctx.quadraticCurveTo(size * 0.75, size * 0.55, -size * 0.2, size * 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDojutsuEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  gazeX: number,
  style: Exclude<EyeStyle, 'normal'>,
) {
  ctx.save();
  // Crisp anime sclera with bold outline
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = style === 'rinnegan' ? '#c4b5fd' : '#ffffff';
  ctx.fill();
  ctx.save();
  ctx.clip();

  const ix = x + gazeX;
  const iy = y + 1;
  const r = Math.min(rx, ry) * 0.84;

  if (style === 'rinnegan') {
    const grad = ctx.createRadialGradient(ix, iy, r * 0.1, ix, iy, Math.max(rx, ry) * 1.15);
    grad.addColorStop(0, '#ddd6fe');
    grad.addColorStop(0.6, '#a78bfa');
    grad.addColorStop(1, '#7c3aed');
    ctx.fillStyle = grad;
    ctx.fillRect(x - rx - 4, y - ry - 4, rx * 2 + 8, ry * 2 + 8);
    ctx.strokeStyle = '#181028';
    ctx.lineWidth = 3.2;
    for (const frac of [0.34, 0.62, 0.9, 1.18]) {
      ctx.beginPath();
      ctx.arc(ix, iy, r * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(ix, iy, r * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = '#0d0914';
    ctx.fill();
  } else {
    // Rich crimson Sharingan radial iris
    const grad = ctx.createRadialGradient(ix, iy, r * 0.1, ix, iy, r);
    grad.addColorStop(0, '#ff2d2d');
    grad.addColorStop(0.65, '#dc142c');
    grad.addColorStop(1, '#8b0000');
    ctx.beginPath();
    ctx.arc(ix, iy, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = '#0e0a12';
    ctx.stroke();

    ctx.save();
    ctx.translate(ix, iy);

    if (style === 'sharingan_1' || style === 'sharingan_2' || style === 'sharingan_3') {
      const count = style === 'sharingan_1' ? 1 : style === 'sharingan_2' ? 2 : 3;
      const ringR = r * 0.56;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#0e0a12';
      ctx.stroke();
      for (let i = 0; i < count; i++) {
        drawTomoe(ctx, ringR, -Math.PI / 2 + (i * Math.PI * 2) / count, r * 0.165);
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = '#0e0a12';
      ctx.fill();
    } else if (style === 'mangekyo_sasuke') {
      // Canon Sasuke 6-point Atom Mangekyo (black iris background with 3 intersecting red ovals)
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.fillStyle = '#0e0a12';
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.86, r * 0.34, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#e11d2a';
        ctx.fill();
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = '#0e0a12';
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2);
      ctx.fillStyle = '#0e0a12';
      ctx.fill();
    } else if (style === 'mangekyo_shisui') {
      // Canon Shisui 4-point Pinwheel Kotoamatsukami Mangekyo
      ctx.fillStyle = '#0e0a12';
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.18);
        ctx.quadraticCurveTo(r * 0.45, -r * 0.3, r * 0.88, -r * 0.14);
        ctx.quadraticCurveTo(r * 0.52, r * 0.14, r * 0.18, r * 0.14);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = '#e11d2a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#0e0a12';
      ctx.stroke();
    } else if (style === 'mangekyo_obito') {
      // Canon Obito 3-blade Kamui spiral Mangekyo
      ctx.fillStyle = '#0e0a12';
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.2);
        ctx.quadraticCurveTo(r * 0.55, -r * 0.55, r * 0.88, 0.05 * r);
        ctx.quadraticCurveTo(r * 0.48, -r * 0.12, r * 0.16, r * 0.16);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = '#e11d2a';
      ctx.fill();
    } else if (style === 'mangekyo_madara') {
      // Canon Madara EMS (3 connected bold circles with straight intersecting bars)
      ctx.strokeStyle = '#0e0a12';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.54, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(-Math.PI / 2 + (i * Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.18);
        ctx.lineTo(0, -r * 0.9);
        ctx.lineWidth = 4.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -r * 0.56, r * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = '#dc142c';
        ctx.fill();
        ctx.lineWidth = 3.6;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = '#dc142c';
      ctx.fill();
      ctx.lineWidth = 3.2;
      ctx.stroke();
    } else if (style === 'mangekyo_itachi') {
      // Canon Itachi 3-curved-blade Shuriken Mangekyo
      ctx.fillStyle = '#0e0a12';
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(-Math.PI / 2 + (i * Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(-r * 0.14, 0);
        ctx.quadraticCurveTo(-r * 0.08, -r * 0.65, r * 0.36, -r * 0.86);
        ctx.quadraticCurveTo(r * 0.12, -r * 0.42, r * 0.18, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = '#e11d2a';
      ctx.fill();
    }

    // Tiny white anime catchlight
    ctx.beginPath();
    ctx.arc(-r * 0.32, -r * 0.32, Math.max(2.6, r * 0.13), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
  // Crisp outer eye contour
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#141321';
  ctx.stroke();
  ctx.restore();
}

function drawSaiyanEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  gazeX: number,
  style: keyof typeof SAIYAN_EYE_THEMES,
  side: number,
) {
  const theme = SAIYAN_EYE_THEMES[style];
  ctx.save();

  // Fierce sharp Dragon Ball Super anime eye contour (angled upper lash)
  const w = rx * 1.18;
  const h = ry * 1.04;
  ctx.beginPath();
  ctx.moveTo(x - side * w, y - h * 0.25);
  ctx.quadraticCurveTo(x, y - h * 1.05, x + side * w, y - h * 0.62);
  ctx.quadraticCurveTo(x + side * w * 0.92, y + h * 0.85, x, y + h * 0.94);
  ctx.quadraticCurveTo(x - side * w * 0.92, y + h * 0.72, x - side * w, y - h * 0.25);
  ctx.closePath();

  // Sclera (pure glowing white for LSSJ Broly/Kefla rage eyes!)
  if (style === 'saiyan_lssj') {
    const rageGrad = ctx.createRadialGradient(x, y, 4, x, y, w * 1.15);
    rageGrad.addColorStop(0, '#ffffff');
    rageGrad.addColorStop(0.75, '#f0fdf4');
    rageGrad.addColorStop(1, '#86efac');
    ctx.fillStyle = rageGrad;
  } else {
    ctx.fillStyle = '#ffffff';
  }
  ctx.fill();

  ctx.save();
  ctx.clip();

  if (style !== 'saiyan_lssj') {
    const ix = x + gazeX * 0.9;
    const iy = y + 3;
    const r = Math.min(rx, ry) * 0.76;

    // Optional outer iris glow (Ultra Instinct, Ultra Ego, Gohan Beast)
    if (theme.glow) {
      ctx.beginPath();
      ctx.arc(ix, iy, r * 1.18, 0, Math.PI * 2);
      ctx.fillStyle = theme.glow;
      ctx.globalAlpha = 0.28;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Crisp radial anime iris
    const grad = ctx.createRadialGradient(ix, iy - r * 0.12, r * 0.12, ix, iy, r);
    grad.addColorStop(0, theme.irisInner);
    grad.addColorStop(0.78, theme.irisOuter);
    grad.addColorStop(1, '#0f172a');
    ctx.beginPath();
    ctx.ellipse(ix, iy, r * 0.88, r * 1.04, 0, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    // Sharp anime pupil
    if (theme.pupil) {
      ctx.beginPath();
      ctx.ellipse(ix, iy, r * 0.36, r * 0.44, 0, 0, Math.PI * 2);
      ctx.fillStyle = theme.pupil;
      ctx.fill();
    }

    // Bright anime specular catchlight (+ secondary star sparkle for UI / SSBE)
    ctx.beginPath();
    ctx.arc(ix - r * 0.3, iy - r * 0.34, Math.max(3.5, r * 0.2), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();

    if (theme.starHighlight) {
      ctx.beginPath();
      ctx.arc(ix + r * 0.26, iy + r * 0.28, Math.max(2.5, r * 0.13), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fill();
    }
  }

  ctx.restore();

  // Bold upper lash & crisp lower eye contour
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#141321';
  ctx.stroke();

  // Extra thick fierce upper lid ink line
  ctx.beginPath();
  ctx.moveTo(x - side * (w + 4), y - h * 0.22);
  ctx.quadraticCurveTo(x, y - h * 1.08, x + side * (w + 5), y - h * 0.65);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#141321';
  ctx.stroke();

  ctx.restore();
}

export function paintFace(texture: THREE.CanvasTexture, state: ReturnType<typeof faceState>) {
  const ctx = (texture.image as HTMLCanvasElement).getContext('2d')!;
  const {expression, values, blink, gaze, gazeY, eyeStyle} = state;
  const [eye, crease, brow, width, open, smile] = values;
  const ink = '#141321';
  ctx.clearRect(0, 0, 512, 512);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;

  const isSaiyan = isSaiyanEyeStyle(eyeStyle);
  const isDojutsu = Boolean(eyeStyle && eyeStyle !== 'normal');
  const isWince = !isDojutsu && expression === 'wince';
  const isMockLaugh = !isDojutsu && expression === 'mock_laugh';
  const isDeadpan = !isDojutsu && expression === 'deadpan';
  const isSmug = (!isDojutsu || isSaiyan) && expression === 'smug';
  const isShockOrGasp = !isDojutsu && (expression === 'shocked' || expression === 'gasp');
  const isAngry = (!isDojutsu || isSaiyan) && expression === 'angry';
  const isSad = !isDojutsu && expression === 'sad';

  for (const side of [-1, 1]) {
    const x = 256 + side * 90;
    const ey = 190;
    const height = 38 * eye * (1 - blink);
    ctx.lineWidth = 18;
    ctx.beginPath();
    const blinkFloor = isDojutsu ? 10 : 6;

    if (isWince) {
      // Squeezed "> <" cartoon wince eyes (like @rotoichoi 4.6s)
      ctx.lineWidth = 20;
      ctx.moveTo(x - side * 42, ey - 28);
      ctx.lineTo(x + side * 30, ey);
      ctx.lineTo(x - side * 42, ey + 28);
      ctx.stroke();
    } else if (crease > 0 || height < blinkFloor) {
      ctx.globalAlpha = Math.max(crease, 1 - Math.min(1, height / blinkFloor));
      ctx.lineWidth = 20;
      ctx.moveTo(x - 42, ey + 10 + crease * 12);
      ctx.quadraticCurveTo(x, ey - 74 * crease, x + 42, ey + 10 + crease * 12);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (!isWince && height > 0) {
      if (eyeStyle && eyeStyle !== 'normal') {
        if (height >= blinkFloor) {
          ctx.globalAlpha = Math.min(1, (height - blinkFloor + 4) / 8);
          const rx = Math.max(36, height * 0.96);
          const ry = Math.max(34, Math.min(48, height * 1.06));
          if (isSaiyanEyeStyle(eyeStyle)) {
            drawSaiyanEye(ctx, x, ey, rx, ry, gaze * 11, eyeStyle, side);
          } else {
            drawDojutsuEye(ctx, x, ey, rx, ry, gaze * 11, eyeStyle);
          }
        }
      } else {
        // Bold @rotoichoi tall pure-white cartoon oval sclera with thick black ink stroke
        const alpha = (1 - crease) * Math.min(1, height / 6);
        const rx = isShockOrGasp ? 54 : Math.max(42, Math.min(52, height * 1.08));
        const ry = isShockOrGasp ? 72 : Math.max(52, Math.min(68, height * 1.42));

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.ellipse(x, ey, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // Clip inside sclera so pupils, angry brow overlap, and deadpan eyelids stay razor crisp!
        ctx.save();
        ctx.clip();

        // Pupil shifts both horizontally & vertically (looks down at falling coins!)
        const px = x + gaze * (isShockOrGasp ? 13 : 20);
        const py = ey + 3 + gazeY * (isShockOrGasp ? 16 : 22);
        const prx = isShockOrGasp ? 12 : isAngry ? 16 : 20;
        const pry = isShockOrGasp ? 17 : isAngry ? 25 : 30;
        ctx.beginPath();
        ctx.ellipse(px, py, prx, pry, 0, 0, Math.PI * 2);
        ctx.fillStyle = ink;
        ctx.fill();

        // Crisp anime white highlight dot on pupil (except shocked tiny pin-dot pupils)
        if (!isShockOrGasp && height >= 14) {
          ctx.beginPath();
          ctx.arc(px - 6, py - 9, 6, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        }

        // Deadpan / Smug heavy upper eyelid cut across top of sclera
        if (isDeadpan || isSmug) {
          const lidY = isDeadpan ? ey - ry * 0.22 : ey - ry * 0.3 + (side === 1 ? -7 : 5);
          ctx.fillStyle = 'rgba(235, 195, 152, 0.96)';
          ctx.fillRect(x - rx - 8, ey - ry - 8, rx * 2 + 16, lidY - (ey - ry - 8));
          ctx.beginPath();
          ctx.moveTo(x - rx - 6, lidY);
          ctx.lineTo(x + rx + 6, lidY);
          ctx.lineWidth = 13;
          ctx.strokeStyle = ink;
          ctx.stroke();
        }

        // Subtle cyan glistening teardrop bead at lower lid when sad
        if (isSad) {
          ctx.beginPath();
          ctx.ellipse(x + side * 14, ey + ry - 10, 15, 9, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#7dd3fc';
          ctx.fill();
        }

        ctx.restore();

        // Thick black cartoon outer outline around the white oval sclera
        ctx.beginPath();
        ctx.ellipse(x, ey, rx, ry, 0, 0, Math.PI * 2);
        ctx.lineWidth = 13;
        ctx.strokeStyle = ink;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Expressive eyebrows (canon form-colored Saiyan brows, OR authentic browless heavy ridge for SSJ3 & Ultra Ego!)
    ctx.globalAlpha = 1;
    if (isSaiyan && eyeStyle) {
      const sTheme = SAIYAN_EYE_THEMES[eyeStyle];
      const browTilt = isSmug ? (side === 1 ? -0.35 : 0.72) : Math.max(0.55, brow);
      const browY = isAngry ? 132 : 122;
      if (sTheme.browColor === null) {
        // Canon browless furrowed forehead ridge (SSJ3 Goku / Ultra Ego Vegeta)
        ctx.strokeStyle = '#6b3e26';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(x - side * 48, browY + 18);
        ctx.quadraticCurveTo(x - side * 8, browY - 10, x + side * 48, browY - 16);
        ctx.stroke();
        // Furrowed center glabella crease lines
        if (side === -1) {
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(246, browY + 6);
          ctx.lineTo(246, browY + 32);
          ctx.moveTo(266, browY + 6);
          ctx.lineTo(266, browY + 32);
          ctx.stroke();
        }
        ctx.strokeStyle = ink;
      } else {
        // Thick anime colored brow with crisp dark ink outline
        ctx.beginPath();
        ctx.moveTo(x - side * 54, browY + browTilt * 22);
        ctx.lineTo(x + side * 54, browY - browTilt * 20);
        ctx.lineWidth = 26;
        ctx.strokeStyle = ink;
        ctx.stroke();
        ctx.lineWidth = 16;
        ctx.strokeStyle = sTheme.browColor;
        ctx.stroke();
        ctx.strokeStyle = ink;
      }
    } else if (Math.abs(brow) > 0.04 && !isShockOrGasp) {
      const browTilt = isSmug ? (side === 1 ? -0.45 : 0.45) : brow;
      const browY = isAngry ? 128 : 112;
      ctx.lineWidth = isAngry ? 22 : Math.max(14, Math.min(20, Math.abs(browTilt) * 30));
      ctx.beginPath();
      ctx.moveTo(x - side * 52, browY + browTilt * 24);
      ctx.lineTo(x + side * 52, browY - browTilt * 22);
      ctx.stroke();
    }
  }

  // Cartoon mouth (crisp vertical O gasp, open teeth laugh/shout, wavy sad frown, cheeky smirk)
  const mouth = open;
  ctx.lineWidth = 15;
  ctx.strokeStyle = ink;
  if (isShockOrGasp && mouth > 20) {
    // Classic @rotoichoi crisp vertical O gasp mouth
    ctx.beginPath();
    ctx.ellipse(256, 336, 26, Math.min(44, mouth * 0.72), 0, 0, Math.PI * 2);
    ctx.fillStyle = '#24141c';
    ctx.fill();
    ctx.stroke();
  } else if ((isMockLaugh || (isAngry && mouth > 18)) && mouth > 16) {
    // Wide open laughing or shouting mouth with crisp white top teeth bar!
    const mw = width * 1.05;
    const mh = Math.min(72, mouth * 1.25);
    const my = 312;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(256 - mw, my);
    ctx.quadraticCurveTo(256, my + (isAngry ? -14 : 8), 256 + mw, my);
    ctx.quadraticCurveTo(256, my + mh * 1.45, 256 - mw, my);
    ctx.closePath();
    ctx.fillStyle = isAngry ? '#5a121b' : '#b91c1c';
    ctx.fill();
    ctx.save();
    ctx.clip();
    // White top teeth strip
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(256 - mw, my - 10, mw * 2, 24);
    ctx.beginPath();
    ctx.moveTo(256 - mw, my + 14);
    ctx.lineTo(256 + mw, my + 14);
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.restore();
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.restore();
  } else if (isWince || isSad) {
    // Trembling cartoon frown
    ctx.beginPath();
    ctx.moveTo(256 - width, 344);
    ctx.quadraticCurveTo(256 - width * 0.35, 316, 256, 326);
    ctx.quadraticCurveTo(256 + width * 0.35, 316, 256 + width, 344);
    ctx.stroke();
  } else if (isSmug && mouth < 16) {
    // Asymmetric cheeky smirk
    ctx.beginPath();
    ctx.moveTo(256 - width * 0.65, 332);
    ctx.quadraticCurveTo(256 + width * 0.15, 340, 256 + width * 0.95, 304);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(256 - width, 326 - smile);
    ctx.quadraticCurveTo(256, 326 + smile - mouth * 0.55, 256 + width, 326 - smile);
    if (mouth > 4) {
      ctx.quadraticCurveTo(256, 326 + smile + mouth * 1.9, 256 - width, 326 - smile);
      ctx.fillStyle = '#c82333';
      ctx.fill();
    }
    ctx.stroke();
  }
  texture.needsUpdate = true;
}

/** Map the drawing onto the real front surface, never a floating plane. */
export function bindFace(root: THREE.Object3D) {
  const head = root.getObjectByName('Head');
  const decal = head?.getObjectByName('ClassicFaceDecal') as THREE.Mesh | undefined;
  const dynamic = head?.children.find((c) => c.name.startsWith('Attach_dynamic_head'));
  let mesh: THREE.Mesh | undefined;
  head?.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh &&
      obj.morphTargetDictionary &&
      Object.keys(obj.morphTargetDictionary).some((k) => /jawopen|jawdrop|eyeclosed|eyeblink/i.test(k))
    )
      mesh = obj;
  });
  if (mesh?.morphTargetInfluences && mesh.morphTargetDictionary) {
    const weights = mesh.morphTargetInfluences;
    const targets = Object.entries(mesh.morphTargetDictionary);
    return {
      mode: 'Morph',
      dispose: () => {},
      update: (state: ReturnType<typeof faceState>) => {
        const [eye, crease, brow, , open] = state.values;
        for (const [key, index] of targets) {
          if (/jawopen|jawdrop/i.test(key)) weights[index] = Math.min(1, open / 90 + state.speech * 0.4);
          if (/eyeblink|eyeclosed/i.test(key)) weights[index] = Math.max(crease * 0.7, state.blink);
          if (/lipcornerpuller|mouthsmile/i.test(key)) weights[index] = crease;
          if (/browdown|browlowerer/i.test(key)) weights[index] = Math.max(0, brow);
          if (/eyewide|upperlidraiser/i.test(key)) weights[index] = Math.max(0, eye - 1);
        }
      },
    };
  }
  const texture = createFaceTexture();
  const release = head && bindAtlas(head, texture);
  if (release)
    return {
      mode: '2D atlas',
      update: (state: ReturnType<typeof faceState>) => paintFace(texture, state),
      dispose: () => {
        release();
        texture.dispose();
      },
    };
  const target =
    decal ??
    dynamic?.children.find((c) => c instanceof THREE.Mesh) ??
    (head instanceof THREE.Mesh
      ? head
      : head?.children.find((c) => c.name === 'Player1' || c.name === 'Player6' || /^(HeadMesh|BP_Head)/.test(c.name)));
  if (!(target instanceof THREE.Mesh) || Array.isArray(target.material)) {
    texture.dispose();
    return null;
  }
  const original = target.material as THREE.MeshStandardMaterial;
  const material = original.clone();
  const geometry = target.geometry.clone();
  if (!decal) {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const pos = geometry.getAttribute('position');
    const uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
    for (let i = 0; i < pos.count; i++) {
      const angle = Math.atan2(pos.getX(i) - center.x, pos.getZ(i) - center.z);
      uv.setXY(i, 0.5 + angle / 1.76, 0.53 + (pos.getY(i) - center.y) / Math.max(0.001, size.y * 0.84));
    }
    geometry.setAttribute('uv', uv);
    // Preserve the skin base while replacing baked cartoon features in one material.
    const skin = root.getObjectByName('RightHand') as
      | THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
      | undefined;
    if (original.map) {
      material.color.copy(skin?.material?.color ?? new THREE.Color('#edc398'));
      // Sample the side of an R6 head before replacing the baked eyes and mouth.
      const sourceUV = target.geometry.getAttribute('uv');
      if (target.name === 'Player6' && sourceUV && original.map.image) {
        const probe = document.createElement('canvas');
        probe.width = probe.height = 1;
        const ctx = probe.getContext('2d');
        const image = original.map.image as HTMLImageElement;
        let side = 0;
        for (let i = 1; i < pos.count; i++) {
          if (pos.getX(i) > pos.getX(side)) side = i;
        }
        if (ctx && image.width && image.height) {
          ctx.drawImage(image, sourceUV.getX(side)*image.width, sourceUV.getY(side)*image.height, 1, 1, 0, 0, 1, 1);
          const [r,g,b,a] = ctx.getImageData(0,0,1,1).data;
          if (a > 128) material.color.setRGB(r/255,g/255,b/255,THREE.SRGBColorSpace);
        }
      }
    }
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        'vec4 ink = texture2D(map, vMapUv); diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, ink.a);',
      );
    };
    material.transparent = false;
    material.alphaTest = 0;
  } else {
    // Factory decals use V=0 at the top, Three.js cylinders use V=1.
    // The embedded bitmap may already be inverted by the GLB exporter.
    const positions = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    let top = 0, bottom = 0;
    for (let i = 1; i < positions.count; i++) {
      if (positions.getY(i) > positions.getY(top)) top = i;
      if (positions.getY(i) < positions.getY(bottom)) bottom = i;
    }
    texture.flipY = uv && uv.getY(top) !== uv.getY(bottom)
      ? uv.getY(top) > uv.getY(bottom)
      : (original.map?.flipY ?? false);
    material.transparent = true;
  }
  material.map = texture;
  const originalGeometry = target.geometry;
  target.geometry = geometry;
  target.material = material;
  return {
    mode: '2D',
    update: (state: ReturnType<typeof faceState>) => paintFace(texture, state),
    dispose: () => {
      target.geometry = originalGeometry;
      target.material = original;
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}

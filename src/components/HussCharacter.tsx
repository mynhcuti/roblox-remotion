import {createHandProps, gripWeight} from '../animation/handProps';
import {createFaceTexture, faceState, paintFace, type EyeStyle} from '../animation/face';
import type {FaceExpression, Performance} from '../animation/acting';
export {inferFaceExpression, type FaceExpression} from '../animation/acting';
import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {useThree} from '@react-three/fiber';
import {
  AbsoluteFill,
  cancelRender,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {
  computeAutoGroundDeltaY,
  evaluatePoseWithMotion,
  type PoseMotionOptions,
  type PoseName,
} from '../animation/poses';

const hussPropLoader = new GLTFLoader();
const hussPropCache = new Map<string, Promise<GLTF>>();

function loadHussPropCached(url: string): Promise<GLTF> {
  let p = hussPropCache.get(url);
  if (!p) {
    p = new Promise<GLTF>((resolve, reject) => {
      hussPropLoader.load(url, resolve, undefined, reject);
    });
    hussPropCache.set(url, p);
  }
  return p;
}

const GlbPropMount: React.FC<{
  assetPath: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  emissiveTint?: string;
  emissiveIntensity?: number;
}> = ({assetPath, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, emissiveTint, emissiveIntensity = 0}) => {
  const url = staticFile(assetPath);
  const {gl, scene, camera} = useThree();
  const [initHandle] = useState(() => delayRender(`Load HussProp(${assetPath})`));
  const pendingRef = useRef<number | null>(initHandle);
  const [root, setRoot] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadHussPropCached(url)
      .then((gltf) => {
        if (cancelled) return;
        const clone = gltf.scene.clone(true);
        clone.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = true;
          if (emissiveTint && m.material) {
            const clonedMat = (m.material as THREE.MeshStandardMaterial).clone();
            clonedMat.emissive = new THREE.Color(emissiveTint);
            clonedMat.emissiveIntensity = emissiveIntensity;
            m.material = clonedMat;
          }
        });
        setRoot(clone);
      })
      .catch((err) => {
        if (!cancelled) cancelRender(err instanceof Error ? err : new Error(String(err)));
      });
    return () => {
      cancelled = true;
      if (pendingRef.current !== null) {
        const h = pendingRef.current;
        pendingRef.current = null;
        continueRender(h);
      }
    };
  }, [url, emissiveTint, emissiveIntensity]);

  useLayoutEffect(() => {
    if (!root) return;
    gl.render(scene, camera);
    if (pendingRef.current !== null) {
      const h = pendingRef.current;
      pendingRef.current = null;
      continueRender(h);
    }
  }, [root, gl, scene, camera]);

  if (!root) return null;
  const sc: [number, number, number] = Array.isArray(scale) ? scale : [scale, scale, scale];
  return (
    <group position={position} rotation={rotation} scale={sc}>
      <primitive object={root} />
    </group>
  );
};

const PINK = '#FF4B8B';
const PINK_DARK = '#E03574';
const YELLOW = '#FFD700';
const SKIN = '#F5C4A0';
const WHITE = '#FFFFFF';

function drawTinyStars(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, count: number) {
  let s = seed >>> 0;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const x = 18 + rand() * (w - 36);
    const y = 24 + rand() * (h - 48);
    const r = 3 + rand() * 4.5;
    ctx.fillStyle = i % 2 === 0 ? WHITE : YELLOW;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function makeHussUpperTorsoFrontTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = PINK;
  ctx.fillRect(0, 0, 512, 384);
  drawTinyStars(ctx, 512, 384, 101, 20);

  // Top edge of kangaroo pocket continuing into LowerTorso
  ctx.strokeStyle = '#C92562';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(110, 310);
  ctx.lineTo(402, 310);
  ctx.lineTo(416, 384);
  ctx.moveTo(110, 310);
  ctx.lineTo(96, 384);
  ctx.stroke();

  // Yellow hoodie drawstrings
  ctx.strokeStyle = YELLOW;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(212, 8);
  ctx.lineTo(212, 122);
  ctx.moveTo(300, 8);
  ctx.lineTo(300, 122);
  ctx.stroke();

  // Bold yellow "Huss" chest text
  ctx.font = '900 132px "Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#D97706';
  ctx.strokeText('Huss', 256, 218);
  ctx.fillStyle = YELLOW;
  ctx.fillText('Huss', 256, 218);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHussLowerTorsoFrontTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = PINK;
  ctx.fillRect(0, 0, 512, 128);
  drawTinyStars(ctx, 512, 92, 155, 6);

  // Lower kangaroo pocket hem
  ctx.strokeStyle = '#C92562';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(96, 0);
  ctx.lineTo(86, 76);
  ctx.lineTo(426, 76);
  ctx.lineTo(416, 0);
  ctx.stroke();

  // Ribbed dark pink hoodie waistband
  ctx.fillStyle = PINK_DARK;
  ctx.fillRect(0, 78, 512, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHussUpperSleeveTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = PINK;
  ctx.fillRect(0, 0, 256, 256);
  drawTinyStars(ctx, 256, 256, 202, 12);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHussLowerSleeveTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = PINK;
  ctx.fillRect(0, 0, 256, 256);
  drawTinyStars(ctx, 256, 210, 244, 9);
  // Dark pink ribbed wrist cuff
  ctx.fillStyle = PINK_DARK;
  ctx.fillRect(0, 208, 256, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHussUpperLegTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = PINK;
  ctx.fillRect(0, 0, 256, 256);
  drawTinyStars(ctx, 256, 256, 303, 7);
  // Pocket seam accent on upper thigh
  ctx.strokeStyle = '#C92562';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(22, 64);
  ctx.quadraticCurveTo(100, 120, 138, 38);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHussLowerLegTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = PINK;
  ctx.fillRect(0, 0, 256, 256);
  drawTinyStars(ctx, 256, 216, 349, 6);
  // Subtle dark pink jogger cuff above sneaker
  ctx.fillStyle = PINK_DARK;
  ctx.fillRect(0, 220, 256, 36);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHussSneakerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, 256, 128);
  // Crisp sneaker stripe + grey rubber sole
  ctx.fillStyle = PINK;
  ctx.fillRect(0, 52, 256, 16);
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(0, 92, 256, 36);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createStarShape(outerR = 0.16, innerR = 0.068): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

export interface HussCharacterProps {
  pose?: PoseName;
  prevPose?: PoseName | null;
  poseStartFrame?: number;
  reactionDelayFrames?: number;
  motionStyle?: PoseMotionOptions['motionStyle'];
  amplitude?: number;
  clipId?: string | null;
  clipStartFrame?: number;
  clipSpeed?: number;
  performance?: Performance;
  faceExpression?: FaceExpression;
  eyeStyle?: EyeStyle;
  phaseOffset?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  headYawOffset?: number;
  headPitchOffset?: number;
  energyAura?: boolean;
  /** Real Roblox Goku Black Super Saiyan Rosé hair (110445897034833) replacing beanie during power-up */
  superRoseHair?: boolean;
  /** Real Roblox (1.0) Pink Double Outline Avatar Aura (80148537844455) around Huss */
  pinkDoubleAura?: boolean;
  /** Real Roblox Emissive Ultra Ego Vegeta Boy Rig Shoes (135659442637225 & 93962362106212) */
  ultraEgoBoots?: boolean;
  /** Real Roblox Back Aura (98031215733665) around Huss */
  ultraEgoAura?: boolean;
  /** Real Roblox Cartoony White Void Flame Aura (79448134064667) */
  voidFlameAura?: boolean;
  /** Real Roblox (ANIMATED) Sun Shadowed Powerful Glowing Aura Dynamic Head (89481494419970) */
  shadowGlowHead?: boolean;
  /** Real Roblox Medieval Knight Cross Aura Armor Top White (95506626663174) */
  knightArmorOutfit?: boolean;
  /** Experimental Ultra Muscle Stevie body (bundle:220839578912334) styled in Huss's pink hoodie & beanie */
  muscleBody?: boolean;
}

/**
 * Custom 3D Rigged Roblox R15 Character: "Huss"
 * Full 15-part articulated rig (LowerTorso, UpperTorso, Head, Upper/Lower Arms + Hands,
 * Upper/Lower Legs + Feet) with bright pink hoodie (#FF4B8B), yellow "Huss" logo,
 * pink beanie with yellow star (#FFD700), matching pink joggers, white sneakers, and animated face.
 */
interface MuscleRigParts {
  lowerTorso: THREE.Group;
  upperTorso: THREE.Group;
  leftUpperArm: THREE.Group;
  leftLowerArm: THREE.Group;
  leftHand: THREE.Group;
  rightUpperArm: THREE.Group;
  rightLowerArm: THREE.Group;
  rightHand: THREE.Group;
  leftUpperLeg: THREE.Group;
  leftLowerLeg: THREE.Group;
  leftFoot: THREE.Group;
  rightUpperLeg: THREE.Group;
  rightLowerLeg: THREE.Group;
  rightFoot: THREE.Group;
}

const MUSCLE_PART_PIVOTS: Record<string, {slot: keyof MuscleRigParts; pivot: [number, number, number]; role: 'skin' | 'chest' | 'arm' | 'leg' | 'shoe'}> = {
  Player8: {slot: 'lowerTorso', pivot: [0, 2.24, 0], role: 'chest'},
  Player9: {slot: 'upperTorso', pivot: [0, 2.75, 0], role: 'chest'},
  Player6: {slot: 'leftUpperArm', pivot: [1.15, 3.82, -0.1], role: 'arm'},
  Player5: {slot: 'leftLowerArm', pivot: [1.38, 2.95, -0.08], role: 'arm'},
  Player7: {slot: 'leftHand', pivot: [1.48, 2.22, -0.07], role: 'skin'},
  Player4: {slot: 'rightUpperArm', pivot: [-1.15, 3.82, -0.1], role: 'arm'},
  Player3: {slot: 'rightLowerArm', pivot: [-1.38, 2.95, -0.08], role: 'arm'},
  Player2: {slot: 'rightHand', pivot: [-1.48, 2.22, -0.07], role: 'skin'},
  Player12: {slot: 'leftUpperLeg', pivot: [0.42, 2.3, 0.02], role: 'leg'},
  Player11: {slot: 'leftLowerLeg', pivot: [0.48, 1.48, -0.06], role: 'leg'},
  Player10: {slot: 'leftFoot', pivot: [0.52, 0.44, 0], role: 'shoe'},
  Player15: {slot: 'rightUpperLeg', pivot: [-0.42, 2.3, 0.02], role: 'leg'},
  Player14: {slot: 'rightLowerLeg', pivot: [-0.48, 1.48, -0.06], role: 'leg'},
  Player13: {slot: 'rightFoot', pivot: [-0.52, 0.44, 0], role: 'shoe'},
};

function makeMuscleHussLogoArc(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);
  ctx.fillStyle = YELLOW;
  ctx.font = 'bold 118px "Comic Sans MS", "Arial Rounded MT Bold", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#c88700';
  ctx.lineWidth = 6;
  ctx.strokeText('Huss', 256, 148);
  ctx.fillText('Huss', 256, 148);
  ctx.fillStyle = YELLOW;
  ctx.fillRect(224, 18, 12, 64);
  ctx.fillRect(276, 18, 12, 64);
  const logoTex = new THREE.CanvasTexture(c);
  logoTex.colorSpace = THREE.SRGBColorSpace;
  logoTex.needsUpdate = true;

  const logoArc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.74, 0.72, 0.92, 24, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
    new THREE.MeshStandardMaterial({
      map: logoTex,
      transparent: true,
      alphaTest: 0.08,
      roughness: 0.36,
      depthWrite: false,
    }),
  );
  // Relative to UpperTorso pivot (0, 2.75, 0) -> world (0, 3.42, 0.06)
  logoArc.position.set(0, 0.67, 0.06);
  return logoArc;
}

function useMuscleHussParts(enabled: boolean, knightArmorOutfit: boolean): MuscleRigParts | null {
  const url = staticFile('assets/props/muscle-stevie-body.glb');
  const {gl, scene, camera} = useThree();
  const [initHandle] = useState(() => (enabled ? delayRender('Load UltraMuscleHussRig') : null));
  const pendingRef = useRef<number | null>(initHandle);
  const [parts, setParts] = useState<MuscleRigParts | null>(null);

  useEffect(() => {
    if (!enabled) {
      if (pendingRef.current !== null) {
        const h = pendingRef.current;
        pendingRef.current = null;
        continueRender(h);
      }
      setParts(null);
      return;
    }
    let cancelled = false;
    loadHussPropCached(url)
      .then((gltf) => {
        if (cancelled) return;
        const clone = gltf.scene.clone(true);
        const mats = {
          skin: new THREE.MeshStandardMaterial({color: knightArmorOutfit ? '#f8fafc' : SKIN, roughness: 0.4}),
          chest: new THREE.MeshStandardMaterial({
            color: knightArmorOutfit ? '#1e293b' : PINK,
            roughness: knightArmorOutfit ? 0.45 : 0.36,
            metalness: knightArmorOutfit ? 0.3 : 0,
          }),
          arm: new THREE.MeshStandardMaterial({
            color: knightArmorOutfit ? '#cbd5e1' : PINK,
            roughness: knightArmorOutfit ? 0.32 : 0.38,
            metalness: knightArmorOutfit ? 0.4 : 0,
          }),
          leg: new THREE.MeshStandardMaterial({
            color: knightArmorOutfit ? '#334155' : PINK_DARK,
            roughness: knightArmorOutfit ? 0.36 : 0.42,
            metalness: knightArmorOutfit ? 0.35 : 0,
          }),
          shoe: new THREE.MeshStandardMaterial({color: WHITE, roughness: 0.36}),
        };

        const rig: MuscleRigParts = {
          lowerTorso: new THREE.Group(),
          upperTorso: new THREE.Group(),
          leftUpperArm: new THREE.Group(),
          leftLowerArm: new THREE.Group(),
          leftHand: new THREE.Group(),
          rightUpperArm: new THREE.Group(),
          rightLowerArm: new THREE.Group(),
          rightHand: new THREE.Group(),
          leftUpperLeg: new THREE.Group(),
          leftLowerLeg: new THREE.Group(),
          leftFoot: new THREE.Group(),
          rightUpperLeg: new THREE.Group(),
          rightLowerLeg: new THREE.Group(),
          rightFoot: new THREE.Group(),
        };

        const meshes: THREE.Mesh[] = [];
        clone.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
        });

        for (const m of meshes) {
          const n = m.name || m.parent?.name || '';
          const cfg = MUSCLE_PART_PIVOTS[n];
          if (!cfg) continue;
          m.removeFromParent();
          m.castShadow = true;
          m.receiveShadow = true;
          m.material = mats[cfg.role];
          m.position.set(-cfg.pivot[0], -cfg.pivot[1], -cfg.pivot[2]);
          if (knightArmorOutfit && (cfg.slot === 'upperTorso' || cfg.slot === 'lowerTorso')) {
            // Shrink dark undersuit torso slightly so sculpted white knight armor hugs cleanly with zero clipping
            const wrap = new THREE.Group();
            wrap.scale.set(0.74, 0.94, 0.72);
            wrap.add(m);
            rig[cfg.slot].add(wrap);
          } else {
            rig[cfg.slot].add(m);
          }
        }

        if (!knightArmorOutfit) {
          rig.upperTorso.add(makeMuscleHussLogoArc());
        }
        setParts(rig);
      })
      .catch(() => {
        if (pendingRef.current !== null) {
          const h = pendingRef.current;
          pendingRef.current = null;
          continueRender(h);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, url, knightArmorOutfit]);

  useLayoutEffect(() => {
    if (parts) {
      gl.render(scene, camera);
      if (pendingRef.current !== null) {
        const h = pendingRef.current;
        pendingRef.current = null;
        continueRender(h);
      }
    }
  }, [parts, gl, scene, camera]);

  return parts;
}

export const HussCharacter: React.FC<HussCharacterProps> = ({
  pose = 'idle',
  prevPose = null,
  poseStartFrame,
  reactionDelayFrames = 0,
  motionStyle = 'bounce',
  amplitude = 1,
  clipId = null,
  clipStartFrame,
  clipSpeed = 1,
  performance,
  faceExpression,
  eyeStyle,
  phaseOffset = 0,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  headYawOffset = 0,
  headPitchOffset = 0,
  energyAura = false,
  superRoseHair = false,
  pinkDoubleAura = false,
  ultraEgoBoots = false,
  ultraEgoAura = false,
  voidFlameAura = false,
  shadowGlowHead = false,
  knightArmorOutfit = false,
  muscleBody = false,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {gl, scene, camera} = useThree();
  const muscleParts = useMuscleHussParts(muscleBody, knightArmorOutfit);

  const upperTorsoFrontTex = useMemo(() => makeHussUpperTorsoFrontTexture(), []);
  const lowerTorsoFrontTex = useMemo(() => makeHussLowerTorsoFrontTexture(), []);
  const upperSleeveTex = useMemo(() => makeHussUpperSleeveTexture(), []);
  const lowerSleeveTex = useMemo(() => makeHussLowerSleeveTexture(), []);
  const upperLegTex = useMemo(() => makeHussUpperLegTexture(), []);
  const lowerLegTex = useMemo(() => makeHussLowerLegTexture(), []);
  const sneakerTex = useMemo(() => makeHussSneakerTexture(), []);
  const faceTex = useMemo(createFaceTexture, []);
  const props = useMemo(createHandProps, []);

  useEffect(
    () => () => {
      upperTorsoFrontTex.dispose();
      lowerTorsoFrontTex.dispose();
      upperSleeveTex.dispose();
      lowerSleeveTex.dispose();
      upperLegTex.dispose();
      lowerLegTex.dispose();
      sneakerTex.dispose();
      faceTex.dispose();
      props.dispose();
    },
    [
      upperTorsoFrontTex,
      lowerTorsoFrontTex,
      upperSleeveTex,
      lowerSleeveTex,
      upperLegTex,
      lowerLegTex,
      sneakerTex,
      faceTex,
      props,
    ],
  );
  const starGeo = useMemo(
    () => new THREE.ExtrudeGeometry(createStarShape(0.15, 0.065), {depth: 0.04, bevelEnabled: false}),
    [],
  );

  const p = evaluatePoseWithMotion(pose, frame, fps, {
    phaseOffset,
    prevPose,
    poseStartFrame,
    reactionDelayFrames,
    motionStyle,
    amplitude,
    clipId,
    clipStartFrame,
    clipSpeed,
    performance,
    rigLegLength: 2.0,
  });
  const isSeated =
    Boolean(performance?.seated) || ['sit', 'sit_desk', 'kneel_inspect', 'knocked_down'].includes(pose);
  const groundDeltaY = isSeated ? 0 : computeAutoGroundDeltaY(pose, p, 2.0);

  // R15 waist twist split (60% UpperTorso, 40% LowerTorso — matches avatarRig.ts R15 convention)
  const twist = !p.fromClip ? 0.6 : 0;
  const lowerTorsoRot: [number, number, number] = [
    p.torsoRot[0] * (1 - twist),
    p.torsoRot[1] * (1 - twist),
    p.torsoRot[2] * (1 - twist),
  ];
  const upperTorsoRot: [number, number, number] = [
    p.torsoRot[0] * twist,
    p.torsoRot[1] * twist,
    p.torsoRot[2] * twist,
  ];

  // R15 elbow & knee joint articulation (matches avatarRig.ts defaults & explicit pose bends)
  const leftElbowX = p.leftElbowX ?? -0.14;
  let rightElbowX = p.rightElbowX ?? -0.14;
  const leftKneeX = p.leftKneeX ?? Math.abs(p.leftHipRot[0]) * 0.52;
  const rightKneeX = p.rightKneeX ?? Math.abs(p.rightHipRot[0]) * 0.52;

  const prop = performance?.prop ?? (pose === 'scroll_phone' ? 'phone' : undefined);
  const grip =
    pose === 'hold_two_hands'
      ? 0
      : gripWeight(prop, performance?.previous?.prop, frame - (poseStartFrame ?? -8), performance?.blendFrames);
  // R15 prop grip: raise upper arm moderately & bend right elbow cleanly so held items present forward
  const rightShoulderRot = p.rightShoulderRot.map((v, i) =>
    THREE.MathUtils.lerp(v, [-0.38, 0.42, 0.12][i], grip),
  ) as [number, number, number];
  if (grip > 0) {
    rightElbowX = THREE.MathUtils.lerp(rightElbowX, -1.1, grip);
  }

  useLayoutEffect(() => {
    props.show(prop);
    paintFace(
      faceTex,
      faceState(
        {pose, prevPose, poseStartFrame, headYawOffset, headPitchOffset, phaseOffset, faceExpression, eyeStyle, clipId, performance},
        frame,
        fps,
      ),
    );
    gl.render(scene, camera);
  });

  const upperTorsoMats = useMemo(
    () => [
      new THREE.MeshStandardMaterial({color: PINK, roughness: 0.42}),
      new THREE.MeshStandardMaterial({color: PINK, roughness: 0.42}),
      new THREE.MeshStandardMaterial({color: PINK, roughness: 0.42}),
      new THREE.MeshStandardMaterial({color: PINK_DARK, roughness: 0.46}),
      new THREE.MeshStandardMaterial({map: upperTorsoFrontTex, roughness: 0.42}),
      new THREE.MeshStandardMaterial({color: PINK, roughness: 0.42}),
    ],
    [upperTorsoFrontTex],
  );

  const lowerTorsoMats = useMemo(
    () => [
      new THREE.MeshStandardMaterial({color: PINK_DARK, roughness: 0.46}),
      new THREE.MeshStandardMaterial({color: PINK_DARK, roughness: 0.46}),
      new THREE.MeshStandardMaterial({color: PINK, roughness: 0.44}),
      new THREE.MeshStandardMaterial({color: PINK_DARK, roughness: 0.48}),
      new THREE.MeshStandardMaterial({map: lowerTorsoFrontTex, roughness: 0.44}),
      new THREE.MeshStandardMaterial({color: PINK_DARK, roughness: 0.46}),
    ],
    [lowerTorsoFrontTex],
  );

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Optional Real Roblox 3D Pink Double Outline Avatar Aura (80148537844455) */}
      {pinkDoubleAura && (
        <group
          position={[p.torsoPosOffset[0], p.torsoPosOffset[1] + groundDeltaY, p.torsoPosOffset[2] - 0.16]}
          rotation={[p.torsoRot[0], p.torsoRot[1], p.torsoRot[2]]}
        >
          <GlbPropMount
            assetPath="assets/props/pink-double-aura.glb"
            position={[0, -0.05, 0]}
            scale={1.03 + Math.sin(frame * 0.35) * 0.025}
            emissiveTint="#ff4b8b"
            emissiveIntensity={0.45}
          />
          <pointLight position={[0, 3.0, 2.2]} color={PINK} intensity={8} distance={10} />
        </group>
      )}

      {/* Optional Real Roblox 3D Back Aura (98031215733665) */}
      {ultraEgoAura && (
        <group
          position={[p.torsoPosOffset[0], p.torsoPosOffset[1] + groundDeltaY, p.torsoPosOffset[2] - 0.34]}
          rotation={[p.torsoRot[0], p.torsoRot[1], p.torsoRot[2]]}
        >
          <GlbPropMount
            assetPath="assets/props/ultra-ego-aura.glb"
            position={[0, -0.1, 0]}
            scale={0.78 + Math.sin(frame * 0.32) * 0.028}
            emissiveTint="#a855f7"
            emissiveIntensity={0.5}
          />
          <pointLight position={[0, 2.8, 1.8]} color="#c084fc" intensity={12} distance={14} />
        </group>
      )}

      {/* Optional Real Roblox Cartoony White Void Flame Aura (79448134064667) */}
      {voidFlameAura && (
        <group
          position={[p.torsoPosOffset[0], p.torsoPosOffset[1] + groundDeltaY + 0.4, p.torsoPosOffset[2] - 0.08]}
          rotation={[p.torsoRot[0], p.torsoRot[1], p.torsoRot[2]]}
        >
          <GlbPropMount
            assetPath="assets/props/void-flame-aura.glb"
            position={[0, 0, 0]}
            scale={1.18 + Math.sin(frame * 0.34) * 0.032}
            emissiveTint="#e2e8f0"
            emissiveIntensity={0.42}
          />
          <pointLight position={[0, 2.8, 2.0]} color="#f8fafc" intensity={11} distance={14} />
        </group>
      )}

      {/* Optional Glowing Pink Energy Aura */}
      {energyAura && (
        <group position={[0, 2.5, 0]}>
          <mesh rotation={[Math.PI / 2, 0, frame * 0.08]}>
            <torusGeometry args={[1.95, 0.06, 12, 32]} />
            <meshStandardMaterial color={PINK} emissive={PINK} emissiveIntensity={2.0} transparent opacity={0.7} />
          </mesh>
          <pointLight position={[0, 0.8, -1.8]} color={PINK} intensity={10} distance={10} />
        </group>
      )}

      {/* Full 15-Joint Articulated Ultra Muscle Huss R15 Hierarchy (Default Huss Model) */}
      {muscleBody && muscleParts && (
        <group
          name="LowerTorso"
          position={[p.torsoPosOffset[0], 2.24 + p.torsoPosOffset[1] + groundDeltaY, p.torsoPosOffset[2]]}
          rotation={lowerTorsoRot}
        >
          <primitive object={muscleParts.lowerTorso} />

          {/* UpperTorso (Waist Pivot -> world 2.75) */}
          <group name="UpperTorso" position={[0, 0.51, 0]} rotation={upperTorsoRot}>
            <primitive object={muscleParts.upperTorso} />

            {/* Optional Real Roblox Medieval Knight Cross Aura Armor Top White (95506626663174) */}
            {knightArmorOutfit && (
              <GlbPropMount
                assetPath="assets/props/knight-armor-top.glb"
                position={[0, -0.58, 0.08]}
                scale={[1.28, 1.15, 1.56]}
                emissiveTint="#f8fafc"
                emissiveIntensity={0.22}
              />
            )}

            {/* Head (Neck Pivot -> world 4.16) */}
            <group
              name="Head"
              position={[0, 1.41, 0.04]}
              rotation={[p.neckRot[0] + headPitchOffset, p.neckRot[1] + headYawOffset, p.neckRot[2]]}
            >
              {shadowGlowHead ? (
                <GlbPropMount
                  assetPath="assets/props/shadow-glow-head.glb"
                  position={[0, -0.02, 0]}
                  scale={1.08}
                  emissiveTint="#f8fafc"
                  emissiveIntensity={0.22}
                />
              ) : (
                <>
                  <mesh position={[0, 0.58, 0]} castShadow>
                    <cylinderGeometry args={[0.62, 0.62, 1.16, 20]} />
                    <meshStandardMaterial color={SKIN} roughness={0.38} />
                  </mesh>
                  <mesh position={[0, 0.52, 0]}>
                    <cylinderGeometry args={[0.632, 0.632, 0.82, 20, 1, true, -Math.PI / 4, Math.PI / 2]} />
                    <meshStandardMaterial map={faceTex} transparent alphaTest={0.05} roughness={0.38} />
                  </mesh>
                </>
              )}

              {superRoseHair ? (
                <GlbPropMount
                  assetPath="assets/props/goku-rose-hair.glb"
                  position={[0, 0.32, -0.14]}
                  scale={0.86}
                  emissiveTint="#ff4b8b"
                  emissiveIntensity={0.22}
                />
              ) : (
                <group position={[0, 1.02, 0]}>
                  <mesh position={[0, 0.06, 0]} castShadow>
                    <sphereGeometry args={[0.66, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
                    <meshStandardMaterial color={PINK} roughness={0.48} />
                  </mesh>
                  <mesh position={[0, 0.02, 0]} castShadow>
                    <cylinderGeometry args={[0.69, 0.69, 0.34, 24]} />
                    <meshStandardMaterial color={PINK_DARK} roughness={0.5} />
                  </mesh>
                  <mesh geometry={starGeo} position={[0, 0.03, 0.68]} castShadow>
                    <meshStandardMaterial color={YELLOW} emissive="#B45309" emissiveIntensity={0.25} roughness={0.3} />
                  </mesh>
                </group>
              )}
            </group>

            {/* Left Arm R15 Chain (+X) */}
            <group name="LeftUpperArm" position={[1.15, 1.07, -0.1]} rotation={p.leftShoulderRot}>
              <primitive object={muscleParts.leftUpperArm} />
              <group name="LeftLowerArm" position={[0.23, -0.87, 0.02]} rotation={[leftElbowX, 0, 0]}>
                <primitive object={muscleParts.leftLowerArm} />
                <group name="LeftHand" position={[0.1, -0.73, 0.01]} rotation={[0.05, 0, 0]}>
                  <primitive object={muscleParts.leftHand} />
                </group>
              </group>
            </group>

            {/* Right Arm R15 Chain (-X) */}
            <group name="RightUpperArm" position={[-1.15, 1.07, -0.1]} rotation={rightShoulderRot}>
              <primitive object={muscleParts.rightUpperArm} />
              <group name="RightLowerArm" position={[-0.23, -0.87, 0.02]} rotation={[rightElbowX, 0, 0]}>
                <primitive object={muscleParts.rightLowerArm} />
                <group name="RightHand" position={[-0.1, -0.73, 0.01]} rotation={[0.05, 0, 0]}>
                  <primitive object={muscleParts.rightHand} />
                  {/* Hand Prop Mount inside RightHand */}
                  <group position={[0, -0.34, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
                    <primitive object={props.root} />
                  </group>
                </group>
              </group>
            </group>
          </group>

          {/* Left Leg R15 Chain (+X) */}
          <group name="LeftUpperLeg" position={[0.42, 0.06, 0.02]} rotation={p.leftHipRot}>
            <primitive object={muscleParts.leftUpperLeg} />
            <group name="LeftLowerLeg" position={[0.06, -0.82, -0.08]} rotation={[leftKneeX, 0, 0]}>
              <primitive object={muscleParts.leftLowerLeg} />
              <group name="LeftFoot" position={[0.04, -1.04, 0.06]} rotation={[-leftKneeX * 0.14, 0, 0]}>
                {ultraEgoBoots ? (
                  <group position={[0, -0.44, 0.12]} rotation={[0, Math.PI / 2, 0]}>
                    <GlbPropMount
                      assetPath="assets/props/ultra-ego-shoe-left.glb"
                      scale={0.96}
                      emissiveTint="#c026d3"
                      emissiveIntensity={0.42}
                    />
                  </group>
                ) : (
                  <primitive object={muscleParts.leftFoot} />
                )}
              </group>
            </group>
          </group>

          {/* Right Leg R15 Chain (-X) */}
          <group name="RightUpperLeg" position={[-0.42, 0.06, 0.02]} rotation={p.rightHipRot}>
            <primitive object={muscleParts.rightUpperLeg} />
            <group name="RightLowerLeg" position={[-0.06, -0.82, -0.08]} rotation={[rightKneeX, 0, 0]}>
              <primitive object={muscleParts.rightLowerLeg} />
              <group name="RightFoot" position={[-0.04, -1.04, 0.06]} rotation={[-rightKneeX * 0.14, 0, 0]}>
                {ultraEgoBoots ? (
                  <group position={[0, -0.44, 0.12]} rotation={[0, Math.PI / 2, 0]}>
                    <GlbPropMount
                      assetPath="assets/props/ultra-ego-shoe-right.glb"
                      scale={0.96}
                      emissiveTint="#c026d3"
                      emissiveIntensity={0.42}
                    />
                    <pointLight position={[0, 0.5, 0.4]} color="#e879f9" intensity={8} distance={7} />
                  </group>
                ) : (
                  <primitive object={muscleParts.rightFoot} />
                )}
              </group>
            </group>
          </group>
        </group>
      )}

      {/* 1. LowerTorso (R15 Root Pelvis: y = 2.00..2.48, centered at y = 2.24) */}
      {!muscleBody && (
      <group
        name="LowerTorso"
        position={[p.torsoPosOffset[0], 2.24 + p.torsoPosOffset[1] + groundDeltaY, p.torsoPosOffset[2]]}
        rotation={lowerTorsoRot}
      >
        <mesh
          material={knightArmorOutfit ? undefined : lowerTorsoMats}
          scale={knightArmorOutfit ? [0.76, 0.95, 0.72] : [1, 1, 1]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[1.98, 0.48, 0.98]} />
          {knightArmorOutfit && <meshStandardMaterial color="#1e293b" roughness={0.55} />}
        </mesh>

        {/* 2. UpperTorso (R15 Waist Pivot at y = +0.24 -> world y = 2.48..4.00) */}
        <group name="UpperTorso" position={[0, 0.24, 0]} rotation={upperTorsoRot}>
          <mesh
            position={[0, 0.76, 0]}
            material={knightArmorOutfit ? undefined : upperTorsoMats}
            scale={knightArmorOutfit ? [0.72, 0.92, 0.68] : [1, 1, 1]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[2.0, 1.52, 1.0]} />
            {knightArmorOutfit && <meshStandardMaterial color="#1e293b" roughness={0.55} />}
          </mesh>

          {/* Folded Pink Hood on Back (hidden when wearing Knight Armor transformation) */}
          {!knightArmorOutfit && (
            <mesh position={[0, 1.24, -0.62]} rotation={[0.25, 0, 0]} castShadow>
              <boxGeometry args={[1.35, 0.56, 0.42]} />
              <meshStandardMaterial color={PINK_DARK} roughness={0.45} />
            </mesh>
          )}

          {/* Optional Real Roblox Medieval Knight Cross Aura Armor Top White (95506626663174) */}
          {knightArmorOutfit && (
            <GlbPropMount
              assetPath="assets/props/knight-armor-top.glb"
              position={[0, -0.42, 0.08]}
              scale={[1.28, 1.15, 1.56]}
              emissiveTint="#f8fafc"
              emissiveIntensity={0.22}
            />
          )}

          {/* 3. Head (Neck Pivot at y = +1.52 -> world y = 4.00..5.16) */}
          <group
            name="Head"
            position={[0, 1.52, 0]}
            rotation={[p.neckRot[0] + headPitchOffset, p.neckRot[1] + headYawOffset, p.neckRot[2]]}
          >
            {shadowGlowHead ? (
              <GlbPropMount
                assetPath="assets/props/shadow-glow-head.glb"
                position={[0, -0.02, 0]}
                scale={1.08}
                emissiveTint="#f8fafc"
                emissiveIntensity={0.22}
              />
            ) : (
              <>
                <mesh position={[0, 0.58, 0]} castShadow>
                  <cylinderGeometry args={[0.62, 0.62, 1.16, 20]} />
                  <meshStandardMaterial color={SKIN} roughness={0.38} />
                </mesh>
                {/* Expressive animated Face wrapped cleanly on curved front of head */}
                <mesh position={[0, 0.52, 0]}>
                  <cylinderGeometry args={[0.632, 0.632, 0.82, 20, 1, true, -Math.PI / 4, Math.PI / 2]} />
                  <meshStandardMaterial map={faceTex} transparent alphaTest={0.05} roughness={0.38} />
                </mesh>
              </>
            )}

            {/* Either Real Roblox Goku Black Super Saiyan Rosé Hair OR Classic Pink Beanie */}
            {superRoseHair ? (
              <GlbPropMount
                assetPath="assets/props/goku-rose-hair.glb"
                position={[0, 0.32, -0.14]}
                scale={0.86}
                emissiveTint="#ff4b8b"
                emissiveIntensity={0.22}
              />
            ) : (
              <group position={[0, 1.02, 0]}>
                <mesh position={[0, 0.06, 0]} castShadow>
                  <sphereGeometry args={[0.66, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
                  <meshStandardMaterial color={PINK} roughness={0.48} />
                </mesh>
                <mesh position={[0, 0.02, 0]} castShadow>
                  <cylinderGeometry args={[0.69, 0.69, 0.34, 24]} />
                  <meshStandardMaterial color={PINK_DARK} roughness={0.5} />
                </mesh>
                <mesh geometry={starGeo} position={[0, 0.03, 0.68]} castShadow>
                  <meshStandardMaterial color={YELLOW} emissive="#B45309" emissiveIntensity={0.25} roughness={0.3} />
                </mesh>
              </group>
            )}
          </group>

          {/* 4-6. Left Arm R15 Chain (+X side): LeftUpperArm -> LeftLowerArm -> LeftHand */}
          <group name="LeftUpperArm" position={[1.47, 1.24, 0]} rotation={p.leftShoulderRot}>
            <mesh position={[0, -0.27, 0]} scale={knightArmorOutfit ? [0.76, 0.96, 0.76] : [1, 1, 1]} castShadow>
              <boxGeometry args={[0.94, 0.9, 0.94]} />
              <meshStandardMaterial
                map={knightArmorOutfit ? undefined : upperSleeveTex}
                color={knightArmorOutfit ? '#e2e8f0' : '#ffffff'}
                roughness={knightArmorOutfit ? 0.3 : 0.42}
                metalness={knightArmorOutfit ? 0.35 : 0}
              />
            </mesh>
            <group name="LeftLowerArm" position={[0, -0.71, 0]} rotation={[leftElbowX, 0, 0]}>
              <mesh position={[0, -0.4, 0]} scale={knightArmorOutfit ? [0.84, 1, 0.84] : [1, 1, 1]} castShadow>
                <boxGeometry args={[0.9, 0.82, 0.9]} />
                <meshStandardMaterial
                  map={knightArmorOutfit ? undefined : lowerSleeveTex}
                  color={knightArmorOutfit ? '#cbd5e1' : '#ffffff'}
                  roughness={knightArmorOutfit ? 0.3 : 0.42}
                  metalness={knightArmorOutfit ? 0.4 : 0}
                />
              </mesh>
              <group name="LeftHand" position={[0, -0.81, 0]} rotation={[0.05, 0, 0]}>
                <mesh position={[0, -0.17, 0]} castShadow>
                  <boxGeometry args={[0.84, 0.34, 0.84]} />
                  <meshStandardMaterial color={knightArmorOutfit ? '#f8fafc' : SKIN} roughness={0.38} />
                </mesh>
              </group>
            </group>
          </group>

          {/* 7-9. Right Arm R15 Chain (-X side): RightUpperArm -> RightLowerArm -> RightHand */}
          <group name="RightUpperArm" position={[-1.47, 1.24, 0]} rotation={rightShoulderRot}>
            <mesh position={[0, -0.27, 0]} scale={knightArmorOutfit ? [0.76, 0.96, 0.76] : [1, 1, 1]} castShadow>
              <boxGeometry args={[0.94, 0.9, 0.94]} />
              <meshStandardMaterial
                map={knightArmorOutfit ? undefined : upperSleeveTex}
                color={knightArmorOutfit ? '#e2e8f0' : '#ffffff'}
                roughness={knightArmorOutfit ? 0.3 : 0.42}
                metalness={knightArmorOutfit ? 0.35 : 0}
              />
            </mesh>
            <group name="RightLowerArm" position={[0, -0.71, 0]} rotation={[rightElbowX, 0, 0]}>
              <mesh position={[0, -0.4, 0]} scale={knightArmorOutfit ? [0.84, 1, 0.84] : [1, 1, 1]} castShadow>
                <boxGeometry args={[0.9, 0.82, 0.9]} />
                <meshStandardMaterial
                  map={knightArmorOutfit ? undefined : lowerSleeveTex}
                  color={knightArmorOutfit ? '#cbd5e1' : '#ffffff'}
                  roughness={knightArmorOutfit ? 0.3 : 0.42}
                  metalness={knightArmorOutfit ? 0.4 : 0}
                />
              </mesh>
              <group name="RightHand" position={[0, -0.81, 0]} rotation={[0.05, 0, 0]}>
                <mesh position={[0, -0.17, 0]} castShadow>
                  <boxGeometry args={[0.84, 0.34, 0.84]} />
                  <meshStandardMaterial color={knightArmorOutfit ? '#f8fafc' : SKIN} roughness={0.38} />
                </mesh>
                {/* Hand Prop Mount inside RightHand */}
                <group position={[0, -0.26, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <primitive object={props.root} />
                </group>
              </group>
            </group>
          </group>
        </group>

        {/* 10-12. Left Leg R15 Chain (+X side): LeftUpperLeg -> LeftLowerLeg -> LeftFoot */}
        <group name="LeftUpperLeg" position={[0.51, -0.24, 0]} rotation={p.leftHipRot}>
          <mesh position={[0, -0.43, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.94, 0.86, 0.94]} />
            <meshStandardMaterial
              map={knightArmorOutfit ? undefined : upperLegTex}
              color={knightArmorOutfit ? '#334155' : '#ffffff'}
              roughness={knightArmorOutfit ? 0.38 : 0.45}
              metalness={knightArmorOutfit ? 0.35 : 0}
            />
          </mesh>
          <group name="LeftLowerLeg" position={[0, -0.86, 0]} rotation={[leftKneeX, 0, 0]}>
            <mesh position={[0, -0.41, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.9, 0.82, 0.9]} />
              <meshStandardMaterial
                map={knightArmorOutfit ? undefined : lowerLegTex}
                color={knightArmorOutfit ? '#e2e8f0' : '#ffffff'}
                roughness={knightArmorOutfit ? 0.3 : 0.45}
                metalness={knightArmorOutfit ? 0.45 : 0}
              />
            </mesh>
            <group name="LeftFoot" position={[0, -0.82, 0]} rotation={[-leftKneeX * 0.14, 0, 0]}>
              {ultraEgoBoots ? (
                <group position={[0, -0.34, 0.14]} rotation={[0, Math.PI / 2, 0]}>
                  <GlbPropMount
                    assetPath="assets/props/ultra-ego-shoe-left.glb"
                    scale={0.96}
                    emissiveTint="#c026d3"
                    emissiveIntensity={0.42}
                  />
                </group>
              ) : (
                <mesh position={[0, -0.16, 0.03]} castShadow receiveShadow>
                  <boxGeometry args={[0.94, 0.32, 1.02]} />
                  <meshStandardMaterial map={sneakerTex} roughness={0.42} />
                </mesh>
              )}
            </group>
          </group>
        </group>

        {/* 13-15. Right Leg R15 Chain (-X side): RightUpperLeg -> RightLowerLeg -> RightFoot */}
        <group name="RightUpperLeg" position={[-0.51, -0.24, 0]} rotation={p.rightHipRot}>
          <mesh position={[0, -0.43, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.94, 0.86, 0.94]} />
            <meshStandardMaterial
              map={knightArmorOutfit ? undefined : upperLegTex}
              color={knightArmorOutfit ? '#334155' : '#ffffff'}
              roughness={knightArmorOutfit ? 0.38 : 0.45}
              metalness={knightArmorOutfit ? 0.35 : 0}
            />
          </mesh>
          <group name="RightLowerLeg" position={[0, -0.86, 0]} rotation={[rightKneeX, 0, 0]}>
            <mesh position={[0, -0.41, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.9, 0.82, 0.9]} />
              <meshStandardMaterial
                map={knightArmorOutfit ? undefined : lowerLegTex}
                color={knightArmorOutfit ? '#e2e8f0' : '#ffffff'}
                roughness={knightArmorOutfit ? 0.3 : 0.45}
                metalness={knightArmorOutfit ? 0.45 : 0}
              />
            </mesh>
            <group name="RightFoot" position={[0, -0.82, 0]} rotation={[-rightKneeX * 0.14, 0, 0]}>
              {ultraEgoBoots ? (
                <group position={[0, -0.34, 0.14]} rotation={[0, Math.PI / 2, 0]}>
                  <GlbPropMount
                    assetPath="assets/props/ultra-ego-shoe-right.glb"
                    scale={0.96}
                    emissiveTint="#c026d3"
                    emissiveIntensity={0.42}
                  />
                  <pointLight position={[0, 0.5, 0.4]} color="#e879f9" intensity={8} distance={7} />
                </group>
              ) : (
                <mesh position={[0, -0.16, 0.03]} castShadow receiveShadow>
                  <boxGeometry args={[0.94, 0.32, 1.02]} />
                  <meshStandardMaterial map={sneakerTex} roughness={0.42} />
                </mesh>
              )}
            </group>
          </group>
        </group>
      </group>
      )}
    </group>
  );
};

const PreviewCam: React.FC = () => {
  const {camera, gl, scene} = useThree();
  useLayoutEffect(() => {
    camera.position.set(0, 3.1, 10.6);
    camera.lookAt(0, 2.75, 0);
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
  }, [camera, gl, scene]);
  return null;
};

/** 3-angle turnaround preview scene for verifying the 3D Huss character model */
export const HussPreviewScene: React.FC<{muscleCompare?: boolean}> = ({muscleCompare = false}) => {
  const {width, height} = useVideoConfig();
  return (
    <AbsoluteFill style={{backgroundColor: '#e2e8f0'}}>
      <ThreeCanvas width={width} height={height} shadows dpr={1} camera={{position: [0, 3.1, 10.6], fov: 44}}>
        <PreviewCam />
        <color attach="background" args={['#e2e8f0']} />
        <ambientLight intensity={0.95} />
        <directionalLight position={[5, 10, 8]} intensity={1.2} castShadow />
        {muscleCompare ? (
          <>
            <HussCharacter pose="wave" faceExpression="happy" position={[-3.6, 0, 0]} rotation={[0, 0.22, 0]} />
            <HussCharacter pose="run" faceExpression="focused" performance={{prop: 'rubik_cube'}} position={[0.0, 0, 0.3]} rotation={[0, 0.25, 0]} />
            <HussCharacter pose="charge_up" faceExpression="smug" ultraEgoBoots ultraEgoAura position={[3.6, 0, 0]} rotation={[0, -0.35, 0]} />
          </>
        ) : (
          <>
            <HussCharacter pose="wave" position={[-3.8, 0, 0]} rotation={[0, 0.25, 0]} />
            <HussCharacter pose="idle" position={[0, 0, 0.3]} rotation={[0, 0, 0]} />
            <HussCharacter pose="idle" position={[3.8, 0, 0]} rotation={[0, Math.PI - 0.25, 0]} />
          </>
        )}
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

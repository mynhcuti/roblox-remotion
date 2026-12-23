import {createAvatarRig} from '../animation/avatarRig';
import type {Performance} from '../animation/acting';
import type {EyeStyle} from '../animation/face';
import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone as cloneSkinned} from 'three/examples/jsm/utils/SkeletonUtils.js';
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
import {type PoseMotionOptions, type PoseName} from '../animation/poses';
import type {CastRef, ImportedAvatarCastRef} from '../assets/catalog';
import {HussCharacter, type FaceExpression} from './HussCharacter';
import {SaiyanAura, type SaiyanAuraPreset} from './SaiyanAura';
import {RobloxTown} from '../scene/RobloxTown';

const gltfLoader = new GLTFLoader();
const gltfPromiseCache = new Map<string, Promise<GLTF>>();

function loadGltfCached(url: string): Promise<GLTF> {
  let p = gltfPromiseCache.get(url);
  if (!p) {
    p = new Promise<GLTF>((resolve, reject) => {
      gltfLoader.load(url, resolve, undefined, reject);
    });
    gltfPromiseCache.set(url, p);
  }
  return p;
}

export interface ImportedAvatarCharacterProps {
  avatar: ImportedAvatarCastRef;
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
  hairTint?: string;
  leftGloveRedPatch?: boolean;
  rightHandWrench?: boolean;
  brassWristCuff?: boolean;
  brassWristCuffPulse?: number;
  phaseOffset?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  headYawOffset?: number;
  headPitchOffset?: number;
}

/**
 * Renders a Roblox User Avatar GLB imported from Model Factory with R15/R6 procedural poses,
 * spring cross-fade, auto-grounding, and Remotion frameloop="never" delayRender synchronization.
 */
export const ImportedAvatarCharacter: React.FC<ImportedAvatarCharacterProps> = ({
  avatar,
  pose = 'idle',
  prevPose = null,
  poseStartFrame,
  reactionDelayFrames = 0,
  motionStyle = 'bounce',
  amplitude = 1,
  clipId = null,
  clipStartFrame,
  clipSpeed = 1,
  faceExpression,
  eyeStyle,
  hairTint,
  leftGloveRedPatch = false,
  rightHandWrench = false,
  brassWristCuff = false,
  brassWristCuffPulse = 0,
  performance,
  phaseOffset = 0,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  headYawOffset = 0,
  headPitchOffset = 0,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {gl, scene, camera} = useThree();

  const glbUrl = staticFile(avatar.glbPath);
  const [initHandle] = useState(() => delayRender(`Load ImportedAvatar(${avatar.name})`));
  const pendingHandleRef = useRef<number | null>(initHandle);
  const [loaded, setLoaded] = useState<{
    key: string;
    root: THREE.Group;
    rig: ReturnType<typeof createAvatarRig>;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let rig: ReturnType<typeof createAvatarRig> | undefined;
    if (pendingHandleRef.current === null) {
      pendingHandleRef.current = delayRender(`Reload ImportedAvatar(${avatar.name})`);
    }
    const handle = pendingHandleRef.current;

    loadGltfCached(glbUrl)
      .then((gltf) => {
        if (cancelled) return;
        const clone = cloneSkinned(gltf.scene) as THREE.Group;
        clone.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
          if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
            obj.frustumCulled = false;
          }
        });

        // Normalize height to ~5.1 studs and ground bottom at y = 0 for non-R6 arbitrary uploads
        clone.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(clone);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        // Floating accessories may be far outside the body. Frame the pelvis.
        const pelvis = clone.getObjectByName('RobloxExactRoot')?.getObjectByName('Player8');
        if (pelvis) new THREE.Box3().setFromObject(pelvis).getCenter(center);

        const wrapper = new THREE.Group();
        const hasRigRoot = Boolean(clone.getObjectByName('Torso') || clone.getObjectByName('LowerTorso'));
        if (!hasRigRoot && size.y > 0.01) {
          const normScale = 5.1 / size.y;
          clone.scale.multiplyScalar(normScale);
          clone.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
        } else if (
          hasRigRoot &&
          Number.isFinite(box.min.y) &&
          Math.abs(box.min.y) > 0.02 &&
          Math.abs(box.min.y) < 1.5
        ) {
          // Auto-ground rigged R15/R6 avatars whose custom height/proportions shifted soles off y = 0
          clone.position.y -= box.min.y;
        }
        wrapper.add(clone);

        rig = createAvatarRig(wrapper);
        setLoaded({key: glbUrl, root: wrapper, rig});
      })
      .catch((err) => {
        if (!cancelled) {
          cancelRender(new Error(`Không thể tải avatar "${avatar.name}" (${avatar.glbPath}): ${String(err)}`));
        }
      });

    return () => {
      cancelled = true;
      rig?.dispose();
      if (handle !== null && pendingHandleRef.current === handle) {
        pendingHandleRef.current = null;
        continueRender(handle);
      }
    };
  }, [glbUrl, avatar.name, avatar.glbPath]);

  useLayoutEffect(() => {
    if (!loaded || loaded.key !== glbUrl) return;
    // Dynamically tint crafted hair meshes (Attach_hair_*) for Saiyan form hair color changes
    if (hairTint) {
      const tintColor = new THREE.Color(hairTint);
      const isHairNode = (obj: THREE.Object3D): boolean => {
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          const n = cur.name.toLowerCase();
          if (
            n.startsWith('attach_hair') ||
            n.startsWith('attach_hat') ||
            n.includes('hair') ||
            (n.startsWith('handle') && cur.parent?.name === 'Head')
          )
            return true;
          cur = cur.parent;
        }
        return false;
      };
      loaded.root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !isHairNode(mesh)) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const nextMats = mats.map((m) => {
          if (!m) return m;
          const cloned = m.userData?.__hairCloned ? (m as THREE.MeshStandardMaterial) : (m.clone() as THREE.MeshStandardMaterial);
          cloned.userData = {...cloned.userData, __hairCloned: true};
          // Clear original hair diffuse map when tinting yellow/blue base hairs so Red/Cyan tints stay 100% pure!
          if (cloned.map) cloned.map = null;
          if (cloned.color) cloned.color.copy(tintColor);
          if (cloned.emissive) {
            cloned.emissive.copy(tintColor);
            cloned.emissiveIntensity = hairTint.toLowerCase() === '#14161c' ? 0.02 : 0.22;
          }
          if (typeof cloned.roughness === 'number') cloned.roughness = 0.36;
          if (typeof cloned.metalness === 'number') cloned.metalness = 0.08;
          cloned.needsUpdate = true;
          return cloned;
        });
        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
      });
    }
    // Toggle bone-locked story props (red-patched mechanic left glove, Sage's red-handled wrench, brass wrist cuff)
    const leftHand = loaded.root.getObjectByName('LeftHand') || loaded.root.getObjectByName('LeftArm');
    const rightHand = loaded.root.getObjectByName('RightHand') || loaded.root.getObjectByName('RightArm');
    if (leftHand) {
      let g = leftHand.getObjectByName('__RedPatchGlove') as THREE.Group | undefined;
      if (leftGloveRedPatch) {
        if (!g) {
          g = new THREE.Group();
          g.name = '__RedPatchGlove';
          const glove = new THREE.Mesh(
            new THREE.BoxGeometry(1.12, 0.72, 1.12),
            new THREE.MeshStandardMaterial({color: '#292524', roughness: 0.75}),
          );
          glove.position.set(0, -0.05, 0);
          g.add(glove);
          const patchFront = new THREE.Mesh(
            new THREE.BoxGeometry(0.56, 0.38, 0.16),
            new THREE.MeshStandardMaterial({color: '#dc2626', roughness: 0.5, emissive: '#7f1d1d', emissiveIntensity: 0.25}),
          );
          patchFront.position.set(0, -0.04, 0.54);
          g.add(patchFront);
          const patchBack = patchFront.clone();
          patchBack.position.set(0, -0.04, -0.54);
          g.add(patchBack);
          const patchOuter = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, 0.38, 0.56),
            new THREE.MeshStandardMaterial({color: '#dc2626', roughness: 0.5, emissive: '#7f1d1d', emissiveIntensity: 0.25}),
          );
          patchOuter.position.set(0.54, -0.04, 0);
          g.add(patchOuter);
          leftHand.add(g);
        }
        g.visible = true;
      } else if (g) {
        g.visible = false;
      }
    }
    if (rightHand) {
      let w = rightHand.getObjectByName('__RedHandleWrench') as THREE.Group | undefined;
      if (rightHandWrench) {
        if (!w) {
          w = new THREE.Group();
          w.name = '__RedHandleWrench';
          const handle = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 1.15, 0.18),
            new THREE.MeshStandardMaterial({color: '#dc2626', roughness: 0.42}),
          );
          handle.position.set(0, -0.1, 0.55);
          handle.rotation.x = Math.PI * 0.42;
          w.add(handle);
          const shaft = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.95, 0.14),
            new THREE.MeshStandardMaterial({color: '#cbd5e1', metalness: 0.85, roughness: 0.2}),
          );
          shaft.position.set(0, 0.12, 1.38);
          shaft.rotation.x = Math.PI * 0.42;
          w.add(shaft);
          const jawL = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.42, 0.15),
            new THREE.MeshStandardMaterial({color: '#e2e8f0', metalness: 0.85, roughness: 0.2}),
          );
          jawL.position.set(-0.2, 0.28, 1.88);
          jawL.rotation.x = Math.PI * 0.42;
          w.add(jawL);
          const jawR = jawL.clone();
          jawR.position.set(0.2, 0.28, 1.88);
          w.add(jawR);
          rightHand.add(w);
        }
        w.visible = true;
      } else if (w) {
        w.visible = false;
      }
      let c = rightHand.getObjectByName('__BrassWristCuff') as THREE.Mesh | undefined;
      if (brassWristCuff) {
        if (!c) {
          c = new THREE.Mesh(
            new THREE.TorusGeometry(0.56, 0.11, 10, 20),
            new THREE.MeshStandardMaterial({color: '#d97706', metalness: 0.88, roughness: 0.22}),
          );
          c.name = '__BrassWristCuff';
          c.rotation.x = Math.PI / 2;
          c.position.set(0, 0.22, 0);
          rightHand.add(c);
        }
        const mat = c.material as THREE.MeshStandardMaterial;
        mat.emissive.set('#fbbf24');
        mat.emissiveIntensity = brassWristCuffPulse * 2.1;
        c.visible = true;
      } else if (c) {
        c.visible = false;
      }
    }
    loaded.rig.apply(
      {
        pose,
        phaseOffset,
        prevPose,
        poseStartFrame,
        reactionDelayFrames,
        motionStyle,
        amplitude,
        clipId,
        clipStartFrame,
        clipSpeed,
        headYawOffset,
        headPitchOffset,
        faceExpression,
        eyeStyle,
        performance,
      },
      frame,
      fps,
    );
    gl.render(scene, camera);

    if (loaded.key === glbUrl && pendingHandleRef.current !== null) {
      const h = pendingHandleRef.current;
      pendingHandleRef.current = null;
      continueRender(h);
    }
  }, [
    loaded,
    performance,
    faceExpression,
    eyeStyle,
    hairTint,
    leftGloveRedPatch,
    rightHandWrench,
    brassWristCuff,
    brassWristCuffPulse,
    glbUrl,
    pose,
    prevPose,
    poseStartFrame,
    reactionDelayFrames,
    motionStyle,
    amplitude,
    clipId,
    clipStartFrame,
    clipSpeed,
    frame,
    fps,
    phaseOffset,
    headYawOffset,
    headPitchOffset,
    gl,
    scene,
    camera,
  ]);

  if (!loaded) return null;

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <primitive object={loaded.root} />
    </group>
  );
};

export interface CastCharacterProps {
  roleName: string;
  castRef?: CastRef | null;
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
  hairTint?: string;
  saiyanAura?: SaiyanAuraPreset;
  leftGloveRedPatch?: boolean;
  rightHandWrench?: boolean;
  brassWristCuff?: boolean;
  brassWristCuffPulse?: number;
  phaseOffset?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  headYawOffset?: number;
  headPitchOffset?: number;
  energyAura?: boolean;
  superRoseHair?: boolean;
  pinkDoubleAura?: boolean;
  ultraEgoBoots?: boolean;
  ultraEgoAura?: boolean;
  voidFlameAura?: boolean;
  shadowGlowHead?: boolean;
  knightArmorOutfit?: boolean;
  catalogAttachments?: Array<{
    assetId?: string;
    glbPath: string;
    slot?: 'head' | 'back' | 'hand' | 'aura' | 'body';
    scale?: number;
    offset?: [number, number, number];
    rotation?: [number, number, number];
  }>;
}

const SLOT_ANCHORS: Record<'head' | 'back' | 'hand' | 'aura' | 'body', {pos: [number, number, number]; size: number}> = {
  head: {pos: [0, 4.45, 0], size: 1.55},
  back: {pos: [0, 2.85, -0.68], size: 2.2},
  hand: {pos: [1.3, 2.25, 0.55], size: 1.5},
  aura: {pos: [0, 2.5, 0], size: 5.4},
  body: {pos: [0, 2.65, 0], size: 2.4},
};

const CatalogAttachmentMesh: React.FC<{
  glbPath: string;
  slot?: 'head' | 'back' | 'hand' | 'aura' | 'body';
  scale?: number;
  offset?: [number, number, number];
  rotation?: [number, number, number];
}> = ({glbPath, slot = 'back', scale = 1, offset, rotation = [0, 0, 0]}) => {
  const url = staticFile(glbPath);
  const {gl, scene, camera} = useThree();
  const [initHandle] = useState(() => delayRender(`Load CatalogAttach(${glbPath})`));
  const pendingRef = useRef<number | null>(initHandle);
  const [root, setRoot] = useState<THREE.Group | null>(null);
  const anchor = SLOT_ANCHORS[slot] ?? SLOT_ANCHORS.back;

  useEffect(() => {
    let cancelled = false;
    loadGltfCached(url)
      .then((gltf) => {
        if (cancelled) return;
        const clone = gltf.scene.clone(true);
        clone.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = true;
          m.frustumCulled = false;
        });
        clone.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(clone);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z, 0.01);
        const norm = (anchor.size / maxDim) * scale;
        clone.scale.multiplyScalar(norm);
        clone.position.set(-center.x * norm, -center.y * norm, -center.z * norm);
        const wrap = new THREE.Group();
        wrap.add(clone);
        setRoot(wrap);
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
  }, [url, anchor.size, scale]);

  useLayoutEffect(() => {
    if (root) {
      gl.render(scene, camera);
      if (pendingRef.current !== null) {
        const h = pendingRef.current;
        pendingRef.current = null;
        continueRender(h);
      }
    }
  }, [root, gl, scene, camera]);

  if (!root) return null;
  const pos: [number, number, number] = [
    anchor.pos[0] + (offset?.[0] ?? 0),
    anchor.pos[1] + (offset?.[1] ?? 0),
    anchor.pos[2] + (offset?.[2] ?? 0),
  ];
  return <primitive object={root} position={pos} rotation={rotation} />;
};

/**
 * Unified Character Renderer:
 * - Renders Huss ONLY when explicitly assigned `{ kind: 'huss' }`.
 * - Renders a Model Factory imported avatar when assigned `{ kind: 'imported', ... }`.
 * - Refuses to silently substitute Huss if a role is unassigned.
 */
export const CastCharacter: React.FC<CastCharacterProps> = ({
  roleName,
  castRef,
  pose = 'idle',
  prevPose = null,
  poseStartFrame,
  reactionDelayFrames = 0,
  motionStyle = 'bounce',
  amplitude = 1,
  clipId = null,
  clipStartFrame,
  clipSpeed = 1,
  faceExpression,
  eyeStyle,
  hairTint,
  saiyanAura,
  leftGloveRedPatch = false,
  rightHandWrench = false,
  brassWristCuff = false,
  brassWristCuffPulse = 0,
  performance,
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
  catalogAttachments,
}) => {
  if (!castRef) {
    cancelRender(
      new Error(`Thiếu avatar cho vai "${roleName}". Hãy gán Huss hoặc một avatar từ Model Factory trước khi render.`),
    );
    return null;
  }

  const attachmentsNode =
    catalogAttachments && catalogAttachments.length > 0 ? (
      <group position={position} rotation={rotation} scale={scale}>
        {catalogAttachments.map((att, i) => (
          <CatalogAttachmentMesh
            key={`${att.glbPath}-${i}`}
            glbPath={att.glbPath}
            slot={att.slot}
            scale={att.scale}
            offset={att.offset}
            rotation={att.rotation}
          />
        ))}
      </group>
    ) : null;

  if (castRef.kind === 'huss') {
    return (
      <>
        <HussCharacter
          pose={pose}
          prevPose={prevPose}
          poseStartFrame={poseStartFrame}
          reactionDelayFrames={reactionDelayFrames}
          motionStyle={motionStyle}
          amplitude={amplitude}
          clipId={clipId}
          clipStartFrame={clipStartFrame}
          clipSpeed={clipSpeed}
          performance={performance}
          faceExpression={faceExpression}
          eyeStyle={eyeStyle}
          phaseOffset={phaseOffset}
          position={position}
          rotation={rotation}
          scale={scale}
          headYawOffset={headYawOffset}
          headPitchOffset={headPitchOffset}
          energyAura={energyAura}
          superRoseHair={superRoseHair}
          pinkDoubleAura={pinkDoubleAura}
          ultraEgoBoots={ultraEgoBoots}
          ultraEgoAura={ultraEgoAura}
          voidFlameAura={voidFlameAura}
          shadowGlowHead={shadowGlowHead}
          knightArmorOutfit={knightArmorOutfit}
        />
        {saiyanAura && (
          <SaiyanAura preset={saiyanAura} position={position} scale={scale} phaseOffset={phaseOffset} />
        )}
        {attachmentsNode}
      </>
    );
  }

  return (
    <>
      <ImportedAvatarCharacter
        avatar={castRef}
        faceExpression={faceExpression}
        eyeStyle={eyeStyle}
        hairTint={hairTint}
        leftGloveRedPatch={leftGloveRedPatch}
        rightHandWrench={rightHandWrench}
        brassWristCuff={brassWristCuff}
        brassWristCuffPulse={brassWristCuffPulse}
        performance={performance}
        pose={pose}
        prevPose={prevPose}
        poseStartFrame={poseStartFrame}
        reactionDelayFrames={reactionDelayFrames}
        motionStyle={motionStyle}
        amplitude={amplitude}
        clipId={clipId}
        clipStartFrame={clipStartFrame}
        clipSpeed={clipSpeed}
        phaseOffset={phaseOffset}
        position={position}
        rotation={rotation}
        scale={scale}
        headYawOffset={headYawOffset}
        headPitchOffset={headPitchOffset}
      />
      {saiyanAura && (
        <SaiyanAura preset={saiyanAura} position={position} scale={scale} phaseOffset={phaseOffset} />
      )}
      {attachmentsNode}
    </>
  );
};

export type HussWithImportedPreviewProps = {
  importedAvatar?: ImportedAvatarCastRef | null;
  [key: string]: unknown;
};

const DuoPreviewCam: React.FC = () => {
  const {camera, gl, scene} = useThree();
  useLayoutEffect(() => {
    camera.position.set(0, 3.8, 7.6);
    camera.lookAt(0, 2.8, -5.6);
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
  }, [camera, gl, scene]);
  return null;
};

/** Verification composition: Huss standing beside an imported Model Factory avatar (4.7 units apart, zero clipping) */
export const HussWithImportedPreview: React.FC<HussWithImportedPreviewProps> = ({importedAvatar}) => {
  const {width, height} = useVideoConfig();
  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <ThreeCanvas width={width} height={height} shadows dpr={1} gl={{antialias: true}}>
        <DuoPreviewCam />
        <RobloxTown mood="day" hideSigns={true} showLawBillboard={false} />
        <CastCharacter
          roleName="Huss"
          castRef={{kind: 'huss'}}
          pose="wave"
          position={[-2.35, 0.2, -5.6]}
          rotation={[0, 0.18, 0]}
        />
        <CastCharacter
          roleName="Model Factory Avatar"
          castRef={importedAvatar || null}
          pose="walk"
          position={[2.35, 0.2, -5.6]}
          rotation={[0, -0.18, 0]}
          phaseOffset={0.35}
        />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

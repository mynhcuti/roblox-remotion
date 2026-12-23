import {createAvatarRig} from '../../../src/animation/avatarRig';
import {expressions, type FaceExpression, type HandProp} from '../../../src/animation/acting';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {Footprints, Hand, Loader2, MessageSquare, RotateCcw, Sparkles, User} from 'lucide-react';
import type {CraftBodyColors, CraftBodyScale} from '../types';
import {BUILTIN_CLIP_LIST, getBuiltinClip} from '../../../src/animation/keyframeClips';

export type ViewerPoseMode = 'idle' | 'walk' | 'wave' | 'talk';

export interface ViewerLoadedPayload {
  meshCount: number;
  dimensions: [number, number, number];
  animationNames: string[];
}

export interface LiveAttachmentTransform {
  nodeName: string;
  offset: [number, number, number];
  scale: number;
  rotYDeg: number;
}

interface Props {
  glbUrl: string;
  jobId: string;
  liveTransforms?: LiveAttachmentTransform[];
  liveBodyColors?: CraftBodyColors;
  liveBodyScale?: CraftBodyScale;
  bakedBodyScale?: CraftBodyScale;
  onLoaded: (payload: ViewerLoadedPayload) => void;
  onError: (message: string) => void;
}

function computeBodyMultipliers(s?: CraftBodyScale) {
  const height = Math.max(0.7, Math.min(1.25, s?.height ?? 1));
  const width = Math.max(0.7, Math.min(1.25, s?.width ?? 1));
  const head = Math.max(0.7, Math.min(1.35, s?.head ?? 1));
  const prop = Math.max(0, Math.min(1, s?.proportions ?? 0));
  const bt = Math.max(0, Math.min(1, s?.bodyType ?? 0));
  return {
    effW: width * (1 - 0.14 * prop) * (1 - 0.16 * bt),
    effD: width * (1 - 0.12 * prop) * (1 - 0.14 * bt),
    effH: height * (1 + 0.08 * prop) * (1 + 0.1 * bt),
    effHead: head * (1 - 0.06 * bt),
  };
}

export const Model3DViewer: React.FC<Props> = ({
  glbUrl,
  jobId,
  liveTransforms,
  liveBodyColors,
  liveBodyScale,
  bakedBodyScale,
  onLoaded,
  onError,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRootRef = useRef<THREE.Object3D | null>(null);
  const resetCamRef = useRef<(() => void) | null>(null);
  const playPoseRef = useRef<((pose: ViewerPoseMode) => void) | null>(null);
  const playClipRef = useRef<((clipId: string | null) => void) | null>(null);
  const liveTransformsRef = useRef<LiveAttachmentTransform[] | undefined>(liveTransforms);
  liveTransformsRef.current = liveTransforms;
  const liveBodyColorsRef = useRef<CraftBodyColors | undefined>(liveBodyColors);
  liveBodyColorsRef.current = liveBodyColors;
  const liveBodyScaleRef = useRef<CraftBodyScale | undefined>(liveBodyScale);
  liveBodyScaleRef.current = liveBodyScale;
  const bakedBodyScaleRef = useRef<CraftBodyScale | undefined>(bakedBodyScale);
  bakedBodyScaleRef.current = bakedBodyScale;

  const applyLiveBodyStyleToRoot = useCallback(
    (
      root: THREE.Object3D | null,
      colors?: CraftBodyColors,
      liveScale?: CraftBodyScale,
      bakedScale?: CraftBodyScale,
    ) => {
      if (!root) return;
      if (colors) {
        const matMap: Record<string, string> = {
          HeadSkinMat: colors.head,
          TorsoMat: colors.torso,
          LeftArmMat: colors.leftArm,
          RightArmMat: colors.rightArm,
          ArmMat: colors.leftArm,
          LeftLegMat: colors.leftLeg,
          RightLegMat: colors.rightLeg,
          LegMat: colors.leftLeg,
        };
        root.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh || !mesh.material) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            const std = m as THREE.MeshStandardMaterial;
            const hex = matMap[std.name];
            if (hex && std.color && !std.map) {
              std.color.set(hex);
            }
          }
        });
      }
      if (liveScale) {
        const avatarRoot = root.getObjectByName('AvatarRoot');
        if (avatarRoot) {
          const target = computeBodyMultipliers(liveScale);
          const base = computeBodyMultipliers(bakedScale);
          const rx = target.effW / (base.effW || 1);
          const ry = target.effH / (base.effH || 1);
          const rz = target.effD / (base.effD || 1);
          avatarRoot.scale.set(rx, ry, rz);

          const headNode = avatarRoot.getObjectByName('Head');
          if (headNode) {
            if (!headNode.userData._origScale) {
              headNode.userData._origScale = headNode.scale.clone();
            }
            const orig = headNode.userData._origScale as THREE.Vector3;
            const rh = target.effHead / (base.effHead || 1);
            // Counter-scale parent body stretch so Head stays cleanly proportional to Head slider
            headNode.scale.set((orig.x * rh) / rx, (orig.y * rh) / ry, (orig.z * rh) / rz);
          }
        }
      }
    },
    [],
  );

  const applyLiveTransformsToRoot = useCallback((root: THREE.Object3D | null, list?: LiveAttachmentTransform[]) => {
    if (!root || !list || list.length === 0) return;
    for (const t of list) {
      const node = root.getObjectByName(t.nodeName);
      if (!node) continue;
      if (node.userData?.isSkinned) {
        const hasDelta =
          Math.abs(t.offset[0]) > 1e-4 ||
          Math.abs(t.offset[1]) > 1e-4 ||
          Math.abs(t.offset[2]) > 1e-4 ||
          Math.abs(t.rotYDeg) > 1e-4 ||
          Math.abs((t.scale || 1) - 1) > 1e-4;
        node.position.set(t.offset[0], t.offset[1], t.offset[2]);
        node.rotation.set(0, (t.rotYDeg * Math.PI) / 180, 0);
        const s = t.scale > 0 ? t.scale : 1;
        node.scale.set(s, s, s);
        root.updateMatrixWorld(true);
        const rootInv = root.matrixWorld.clone().invert();
        node.traverse((ch) => {
          const sk = ch as THREE.SkinnedMesh;
          if (sk.isSkinnedMesh) {
            if (hasDelta) {
              sk.bindMode = THREE.DetachedBindMode;
              sk.bindMatrix.identity();
              sk.bindMatrixInverse.copy(rootInv);
            } else {
              sk.bindMode = THREE.AttachedBindMode;
              sk.bindMatrix.identity();
            }
          }
        });
        continue;
      }
      const base = Array.isArray(node.userData?.baseAnchor)
        ? (node.userData.baseAnchor as [number, number, number])
        : ([0, 0, 0] as [number, number, number]);
      node.position.set(base[0] + t.offset[0], base[1] + t.offset[1], base[2] + t.offset[2]);
      node.rotation.set(0, (t.rotYDeg * Math.PI) / 180, 0);
      const s = t.scale > 0 ? t.scale : 1;
      node.scale.set(s, s, s);
      if (node.userData.directFit) {
        if (node.userData.baseRotation) node.quaternion.premultiply(new THREE.Quaternion().fromArray(node.userData.baseRotation));
        node.scale.fromArray(node.userData.baseScale).multiplyScalar(s);
      }
    }
  }, []);

  useEffect(() => {
    applyLiveTransformsToRoot(sceneRootRef.current, liveTransforms);
  }, [liveTransforms, applyLiveTransformsToRoot]);

  useEffect(() => {
    applyLiveBodyStyleToRoot(sceneRootRef.current, liveBodyColors, liveBodyScale, bakedBodyScale);
  }, [liveBodyColors, liveBodyScale, bakedBodyScale, applyLiveBodyStyleToRoot]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [availablePoses, setAvailablePoses] = useState<ViewerPoseMode[]>([]);
  const [activePose, setActivePose] = useState<ViewerPoseMode>('idle');
  const [hasClipRig, setHasClipRig] = useState(false);
  const [activeClipId, setActiveClipId] = useState<string>('');
  const [info, setInfo] = useState('');
  const [paused, setPaused] = useState(false);
  const [cursor, setCursor] = useState(0);
  const preview = useRef({
    frame: 0,
    paused: false,
    face: undefined as FaceExpression | undefined,
    prop: undefined as HandProp | undefined,
  });
  const [cameraDebug, setCameraDebug] = useState('');

  const onLoadedRef = useRef(onLoaded);
  const onErrorRef = useRef(onError);
  onLoadedRef.current = onLoaded;
  onErrorRef.current = onError;

  const handleReset = useCallback(() => {
    resetCamRef.current?.();
  }, []);

  const handleSelectPose = useCallback((pose: ViewerPoseMode) => {
    setActiveClipId('');
    setActivePose(pose);
    playClipRef.current?.(null);
    playPoseRef.current?.(pose);
  }, []);

  const handleSelectClip = useCallback(
    (clipId: string) => {
      setActiveClipId(clipId);
      playClipRef.current?.(clipId || null);
      if (!clipId) {
        playPoseRef.current?.(activePose);
      }
    },
    [activePose],
  );

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    setLoading(true);
    setLoadError(null);
    setAvailablePoses([]);
    setActivePose('idle');
    setHasClipRig(false);
    setInfo('');
    setPaused(false);
    setCursor(0);
    preview.current = {frame: 0, paused: false, face: undefined, prop: undefined};
    setActiveClipId('');

    const width = container.clientWidth || 540;
    const height = container.clientHeight || 460;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B1120');

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 2000);
    camera.position.set(0, 3, 8);

    const renderer = new THREE.WebGLRenderer({antialias: true, alpha: false, powerPreference: 'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.enableRotate = true;

    // Balanced studio lighting for characters, small items, and large maps
    const hemi = new THREE.HemisphereLight('#f8fafc', '#1e293b', 1.1);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.45);
    keyLight.position.set(8, 14, 10);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#93c5fd', 0.65);
    rimLight.position.set(-10, 6, -10);
    scene.add(rimLight);

    // Subtle ground grid (rescaled dynamically to match model size)
    let gridHelper: THREE.GridHelper = new THREE.GridHelper(16, 16, '#334155', '#1e293b');
    scene.add(gridHelper);

    let defaultCamPos = new THREE.Vector3(0, 3, 8);
    let defaultTarget = new THREE.Vector3(0, 1.5, 0);

    resetCamRef.current = () => {
      camera.position.copy(defaultCamPos);
      controls.target.copy(defaultTarget);
      controls.update();
    };

    let mixer: THREE.AnimationMixer | null = null;
    const poseActions = new Map<ViewerPoseMode, THREE.AnimationAction>();
    let activeAction: THREE.AnimationAction | null = null;
    let rig: ReturnType<typeof createAvatarRig> | undefined;
    let currentMode: ViewerPoseMode = 'idle';
    let clipId: string | null = null;
    playPoseRef.current = (pose) => {
      currentMode = pose;
      clipId = null;
      preview.current.frame = 0;
      const next = poseActions.get(pose);
      if (next) {
        if (activeAction && activeAction !== next) activeAction.fadeOut(0.18);
        next.reset().fadeIn(0.18).play();
        activeAction = next;
      }
    };

    playClipRef.current = (id) => {
      clipId = id;
      preview.current.frame = 0;
    };

    const updateCamDebug = () => {
      const p = camera.position;
      setCameraDebug(`${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`);
    };
    controls.addEventListener('change', updateCamDebug);

    const loader = new GLTFLoader();
    let disposed = false;

    loader.load(
      glbUrl,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
        root.traverse((obj) => {
          const sk = obj as THREE.SkinnedMesh;
          if (sk.isSkinnedMesh) {
            sk.frustumCulled = false;
            sk.bindMode = THREE.AttachedBindMode;
            sk.bindMatrix.identity();
          }
        });
        sceneRootRef.current = root;
        scene.add(root);

        // Compute bounding box & auto-frame camera for any model size (tiny prop -> large map)
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        // Center horizontally on X/Z and place bottom on Y = 0
        if (Number.isFinite(center.x) && Number.isFinite(box.min.y) && Number.isFinite(center.z)) {
          root.position.x -= center.x;
          root.position.y -= box.min.y;
          root.position.z -= center.z;
        }
        root.updateMatrixWorld(true);
        applyLiveTransformsToRoot(root, liveTransformsRef.current);
        applyLiveBodyStyleToRoot(root, liveBodyColorsRef.current, liveBodyScaleRef.current, bakedBodyScaleRef.current);
        const framedBox = new THREE.Box3().setFromObject(root);
        framedBox.getSize(size);
        framedBox.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z, 0.5);
        const fovRad = (camera.fov * Math.PI) / 180;
        const dist = (maxDim / (2 * Math.tan(fovRad / 2))) * 1.65;

        camera.near = Math.max(0.01, maxDim / 200);
        camera.far = Math.max(200, maxDim * 40);
        camera.updateProjectionMatrix();

        defaultTarget = center.clone();
        defaultCamPos = new THREE.Vector3(center.x + dist * 0.52, center.y + maxDim * 0.28, center.z + dist * 0.92);
        camera.position.copy(defaultCamPos);
        controls.target.copy(defaultTarget);
        controls.minDistance = maxDim * 0.35;
        controls.maxDistance = maxDim * 12;
        controls.update();
        updateCamDebug();

        // Rescale grid to match model footprint cleanly
        scene.remove(gridHelper);
        gridHelper.dispose();
        const gridSize = Math.max(4, Math.ceil(maxDim * 3.2));
        gridHelper = new THREE.GridHelper(gridSize, 16, '#334155', '#1e293b');
        scene.add(gridHelper);

        let meshCount = 0;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) meshCount++;
        });

        // Detect glTF animations (Idle / Walk / Wave / Talk) or standard R6 rig joints
        const animNames = (gltf.animations || []).map((a) => a.name).filter(Boolean);
        if (
          root.getObjectByName('LowerTorso') ||
          root.getObjectByName('Torso') ||
          root.getObjectByName('RobloxExactRoot')
        ) {
          rig = createAvatarRig(root);
          setInfo(
            [
              rig.kind,
              'Mặt ' + rig.faceMode,
              rig.hasHand ? 'Có điểm gắn tay' : 'Không có khớp tay',
              rig.garmentParts ? rig.garmentParts + ' mảng trang phục' : '',
            ]
              .filter(Boolean)
              .join(' · '),
          );
          setHasClipRig(rig.hasRig);
          setAvailablePoses(rig.hasRig ? ['idle', 'walk', 'wave', 'talk'] : ['idle', 'talk']);
        } else if (gltf.animations && gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(root);
          const findClip = (kw: string) => gltf.animations.find((c) => c.name.toLowerCase().includes(kw)) || null;
          const idleClip = findClip('idle') || gltf.animations[0];
          const walkClip = findClip('walk') || findClip('run') || null;
          const waveClip = findClip('wave') || null;
          const talkClip = findClip('talk') || null;

          const foundPoses: ViewerPoseMode[] = [];
          if (idleClip) {
            const act = mixer.clipAction(idleClip);
            poseActions.set('idle', act);
            act.play();
            activeAction = act;
            foundPoses.push('idle');
          }
          if (walkClip && walkClip !== idleClip) {
            poseActions.set('walk', mixer.clipAction(walkClip));
            foundPoses.push('walk');
          }
          if (waveClip) {
            poseActions.set('wave', mixer.clipAction(waveClip));
            foundPoses.push('wave');
          }
          if (talkClip) {
            poseActions.set('talk', mixer.clipAction(talkClip));
            foundPoses.push('talk');
          }
          if (foundPoses.length > 1) {
            setAvailablePoses(foundPoses);
          }
        }
        setLoading(false);
        onLoadedRef.current({
          meshCount,
          dimensions: [Number(size.x.toFixed(2)), Number(size.y.toFixed(2)), Number(size.z.toFixed(2))],
          animationNames: animNames,
        });
      },
      undefined,
      (err) => {
        if (disposed) return;
        const msg = err instanceof Error ? err.message : 'Không thể đọc file GLB trong WebGL viewer.';
        setLoading(false);
        setLoadError(msg);
        onErrorRef.current(msg);
      },
    );

    const clock = new THREE.Clock();
    let rafId = 0;
    const animate = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (rig) {
        const state = preview.current;
        const end = Math.round((getBuiltinClip(clipId)?.durationSec ?? 5) * 30);
        if (!state.paused) state.frame = (state.frame + dt * 30) % end;
        const frame = Math.floor(state.frame);
        if (frame % 3 === 0 || state.paused) setCursor(frame);
        rig.apply(
          {
            pose: currentMode,
            clipId,
            clipStartFrame: 0,
            faceExpression: state.face,
            performance: {loop: false, prop: state.prop, speaking: !clipId && currentMode === 'talk'},
          },
          frame,
          30,
        );
      } else mixer?.update(dt);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObs = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = container.clientWidth || 540;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObs.observe(container);

    return () => {
      disposed = true;
      rig?.dispose();
      mixer?.stopAllAction();
      sceneRootRef.current = null;
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      controls.removeEventListener('change', updateCamDebug);
      controls.dispose();
      renderer.dispose();
    };
  }, [glbUrl, jobId]);

  return (
    <div
      data-testid="model-3d-viewer"
      data-loaded={!loading && !loadError ? 'true' : 'false'}
      data-camera={cameraDebug}
      className="relative w-full h-[420px] sm:h-[480px] rounded-xl overflow-hidden bg-[#0B1120] border border-[#334155]"
    >
      <div ref={hostRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Loading overlay */}
      {loading && (
        <div className="absolute inset-0 bg-[#0B1120]/85 flex flex-col items-center justify-center gap-2 text-xs text-[#94A3B8]">
          <Loader2 className="w-6 h-6 text-[#22C55E] animate-spin" />
          <span>Đang tải model 3D vào viewer...</span>
        </div>
      )}

      {/* Error overlay */}
      {loadError && (
        <div className="absolute inset-0 bg-[#0B1120]/90 flex items-center justify-center p-6 text-center">
          <p className="text-xs text-[#FCA5A5] max-w-sm">{loadError}</p>
        </div>
      )}

      {/* Top-right Controls: Pose Switcher (Idle / Walk / Wave / Talk) + Reset Camera */}
      {!loading && !loadError && (
        <div className="absolute top-3 left-3 right-3 flex justify-end flex-wrap items-center gap-2">
          {availablePoses.length > 1 && (
            <div
              data-testid="viewer-pose-bar"
              className="flex rounded-lg bg-[#0F172A]/90 backdrop-blur border border-[#334155] p-0.5 text-xs"
            >
              {(
                [
                  {id: 'idle', label: 'Đứng', icon: User},
                  {id: 'walk', label: 'Đi', icon: Footprints},
                  {id: 'wave', label: 'Vẫy', icon: Hand},
                  {id: 'talk', label: 'Nói', icon: MessageSquare},
                ] as const
              )
                .filter((p) => availablePoses.includes(p.id))
                .map((p) => {
                  const Icon = p.icon;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`pose-btn-${p.id}`}
                      onClick={() => handleSelectPose(p.id)}
                      className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                        activePose === p.id && !activeClipId
                          ? 'bg-[#22C55E]/20 text-[#22C55E] font-medium'
                          : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {p.label}
                    </button>
                  );
                })}
            </div>
          )}

          {hasClipRig && (
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A]/90 backdrop-blur border border-[#334155] px-2 py-1 text-xs">
              <Sparkles className={`w-3.5 h-3.5 shrink-0 ${activeClipId ? 'text-[#22C55E]' : 'text-[#38BDF8]'}`} />
              <select
                data-testid="viewer-clip-select"
                aria-label="Chạy thử Keyframe Clip"
                value={activeClipId}
                onChange={(e) => handleSelectClip(e.target.value)}
                className="cursor-pointer bg-transparent text-[#F8FAFC] text-xs focus:outline-none"
              >
                <option value="" className="bg-[#0F172A]">
                  Clip hành động...
                </option>
                {BUILTIN_CLIP_LIST.map((clip) => (
                  <option key={clip.id} value={clip.id} className="bg-[#0F172A]">
                    {clip.labelVi}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={handleReset}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A]/90 hover:bg-[#1E293B] backdrop-blur border border-[#334155] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#22C55E]" />
            Đặt lại camera
          </button>
        </div>
      )}

      {info && !loading && !loadError && (
        <div className="absolute bottom-2 left-2 right-2 rounded-lg bg-[#0F172A]/90 border border-[#334155] px-3 py-2 text-[11px] text-slate-200">
          <div className="flex gap-2 items-center flex-wrap">
            <select
              aria-label="Biểu cảm"
              className="bg-slate-800 rounded p-1"
              disabled={info.includes('Mặt Tĩnh')}
              onChange={(e) => (preview.current.face = (e.target.value || undefined) as FaceExpression | undefined)}
            >
              <option value="">Mặt tự động</option>
              {expressions.map((face, i) => (
                <option key={face} value={face}>
                  {['Vui', 'Tập trung', 'Sửng sốt', 'Thản nhiên', 'Giận', 'Sợ'][i]}
                </option>
              ))}
            </select>
            {hasClipRig && (
              <select
                aria-label="Đạo cụ"
                className="bg-slate-800 rounded p-1"
                onChange={(e) => (preview.current.prop = (e.target.value || undefined) as HandProp | undefined)}
              >
                <option value="">Tay trống</option>
                <option value="phone">Điện thoại</option>
                <option value="cup">Cốc</option>
                <option value="ball">Bóng</option>
                <option value="coin">Xu</option>
              </select>
            )}
            <button
              type="button"
              className="text-emerald-400"
              onClick={() => {
                preview.current.paused = !paused;
                setPaused(!paused);
              }}
            >
              {paused ? 'Phát' : 'Dừng'}
            </button>
            <input
              type="range"
              min="0"
              max={Math.round((getBuiltinClip(activeClipId)?.durationSec ?? 5) * 30) - 1}
              className="flex-1 min-w-16 accent-emerald-500"
              aria-label="Tua từng khung hình"
              value={cursor}
              onChange={(e) => {
                preview.current.paused = true;
                preview.current.frame = Number(e.target.value);
                setCursor(preview.current.frame);
                setPaused(true);
              }}
            />
            <span className="tabular-nums">F {cursor}</span>
          </div>
          <div className="mt-1 text-slate-400">{info}</div>
        </div>
      )}
      {!info && !loading && !loadError && (
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-[#0F172A]/80 border border-[#334155]/80 px-2.5 py-1 text-[11px] text-[#94A3B8]">
          Kéo chuột trái: Xoay · Cuộn: Zoom · Chuột phải: Kéo góc nhìn
        </div>
      )}
    </div>
  );
};

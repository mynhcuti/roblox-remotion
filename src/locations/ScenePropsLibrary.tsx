import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {useThree} from '@react-three/fiber';
import {continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {NoiseMaterial} from '../materials/robloxMaterials';

const propGltfLoader = new GLTFLoader();
const propGltfCache = new Map<string, Promise<GLTF>>();

function loadPropGltf(url: string): Promise<GLTF> {
  let p = propGltfCache.get(url);
  if (!p) {
    p = new Promise<GLTF>((resolve, reject) => {
      propGltfLoader.load(url, resolve, undefined, reject);
    });
    propGltfCache.set(url, p);
  }
  return p;
}

const SceneGlbMesh: React.FC<{
  assetPath: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  normalizeSize?: number;
  emissiveTint?: string;
  emissiveIntensity?: number;
}> = ({
  assetPath,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  normalizeSize,
  emissiveTint,
  emissiveIntensity = 0,
}) => {
  const url = staticFile(assetPath);
  const {gl, scene, camera} = useThree();
  const [initHandle] = useState(() => delayRender(`Load ScenePropGLB(${assetPath})`));
  const pendingRef = useRef<number | null>(initHandle);
  const [root, setRoot] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadPropGltf(url)
      .then((gltf) => {
        if (cancelled) return;
        const clone = gltf.scene.clone(true);
        clone.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = true;
          m.receiveShadow = true;
          m.frustumCulled = false;
          if (emissiveTint && m.material) {
            const mat = (m.material as THREE.MeshStandardMaterial).clone();
            mat.emissive = new THREE.Color(emissiveTint);
            mat.emissiveIntensity = emissiveIntensity;
            m.material = mat;
          }
        });
        const wrapper = new THREE.Group();
        if (normalizeSize && normalizeSize > 0) {
          clone.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(clone);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z, 0.01);
          const s = normalizeSize / maxDim;
          clone.scale.multiplyScalar(s);
          clone.position.set(-center.x * s, -box.min.y * s, -center.z * s);
        }
        wrapper.add(clone);
        setRoot(wrapper);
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
  }, [url, emissiveTint, emissiveIntensity]);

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
  return <primitive object={root} position={position} rotation={rotation} scale={scale} />;
};

export type ScenePropKind =
  | 'pedestal_jar'
  | 'wooden_desk'
  | 'dining_table'
  | 'ice_cream_cone'
  | 'camera_tripod'
  | 'park_bench'
  | 'glowing_gem'
  | 'chalkboard_sign'
  | 'gold_pile'
  | 'street_lamp'
  | 'frozen_word_3d'
  | 'gift_box'
  | 'backpack'
  | 'flashlight_beam'
  | 'rubik_cube'
  | 'rubik_note'
  | 'ultra_ego_boots'
  | 'broken_boots'
  | 'catalog_glb';

export interface ScenePropProps {
  kind: ScenePropKind;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  label?: string;
  color?: string;
  glbPath?: string;
}

function makeSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, c.width - 28, c.height - 28);
  ctx.fillStyle = fg;
  ctx.font = '900 54px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length > 13 && line) {
      lines.push(line);
      line = w;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  const step = 64;
  const startY = c.height / 2 - ((lines.length - 1) * step) / 2;
  lines.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, c.width / 2, startY + i * step));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeRubikStickerTexture(seed: number): THREE.CanvasTexture {
  const palette = ['#ef4444', '#2563eb', '#facc15', '#22c55e', '#f97316', '#f8fafc'];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 256);
  const cell = 74;
  const pad = 8;
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillStyle = palette[(seed * 5 + r * 3 + col * 7) % palette.length];
      ctx.fillRect(pad + col * (cell + pad), pad + r * (cell + pad), cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const RubikBlock: React.FC<{size: number; position: [number, number, number]; rotation?: [number, number, number]}> = ({
  size,
  position,
  rotation = [0, 0, 0],
}) => {
  const mats = useMemo(
    () => [0, 1, 2, 3, 4, 5].map((s) => new THREE.MeshStandardMaterial({map: makeRubikStickerTexture(s), roughness: 0.3})),
    [],
  );
  return (
    <mesh position={position} rotation={rotation} material={mats} castShadow receiveShadow>
      <boxGeometry args={[size, size, size]} />
    </mesh>
  );
};

const SignFace: React.FC<{
  text: string;
  bg: string;
  fg: string;
  size: [number, number];
  position: [number, number, number];
}> = ({text, bg, fg, size, position}) => {
  const tex = useMemo(() => makeSignTexture(text, bg, fg), [text, bg, fg]);
  return (
    <mesh position={position}>
      <planeGeometry args={size} />
      <meshStandardMaterial map={tex} roughness={0.6} />
    </mesh>
  );
};

/**
 * Reusable 3D Roblox story props library grounded at y = 0.
 * Allows shots to place literal story objects on screen instead of describing them only in voiceover.
 */
export const SceneProp: React.FC<ScenePropProps> = ({
  kind,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  label,
  color,
  glbPath,
}) => {
  const frame = useCurrentFrame();
  const pulse = 0.85 + Math.sin(frame * 0.12) * 0.15;

  return (
    <group position={position} rotation={rotation} scale={[scale, scale, scale]}>
      {kind === 'pedestal_jar' && (
        <group>
          {/* Wooden display plinth */}
          <mesh position={[0, 1.1, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.6, 2.2, 1.6]} />
            <NoiseMaterial kind="wood" color="#6b4423" repeat={[2, 2]} roughness={0.82} />
          </mesh>
          <mesh position={[0, 2.26, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.82, 0.14, 1.82]} />
            <NoiseMaterial kind="metal" color="#d4a017" roughness={0.35} metalness={0.55} />
          </mesh>
          {/* Glass jar */}
          <mesh position={[0, 2.95, 0]} castShadow>
            <cylinderGeometry args={[0.46, 0.48, 1.18, 16]} />
            <meshStandardMaterial color="#d9f4ff" transparent opacity={0.42} roughness={0.12} metalness={0.1} />
          </mesh>
          {/* Contents inside jar (mud / gold / glowing substance) */}
          <mesh position={[0, 2.75, 0]} castShadow>
            <cylinderGeometry args={[0.38, 0.4, 0.68, 14]} />
            <NoiseMaterial kind="bark" color={color ?? '#5a3a1e'} roughness={0.92} />
          </mesh>
          {/* Jar lid */}
          <mesh position={[0, 3.6, 0]} castShadow>
            <cylinderGeometry args={[0.42, 0.42, 0.16, 16]} />
            <NoiseMaterial kind="metal" color="#c89228" roughness={0.35} metalness={0.6} />
          </mesh>
          <pointLight position={[0, 3.8, 0.5]} color="#ffe29a" intensity={6 * pulse} distance={7} />
        </group>
      )}

      {kind === 'wooden_desk' && (
        <group>
          <mesh position={[0, 2.38, 0]} castShadow receiveShadow>
            <boxGeometry args={[3.0, 0.18, 1.85]} />
            <NoiseMaterial kind="wood" color={color ?? '#b87d4b'} repeat={[2, 1]} roughness={0.78} />
          </mesh>
          {[
            [-1.32, 1.15, -0.76],
            [1.32, 1.15, -0.76],
            [-1.32, 1.15, 0.76],
            [1.32, 1.15, 0.76],
          ].map((p, i) => (
            <mesh key={i} position={p as [number, number, number]} castShadow receiveShadow>
              <boxGeometry args={[0.16, 2.3, 0.16]} />
              <NoiseMaterial kind="metal" color="#475569" roughness={0.45} metalness={0.4} />
            </mesh>
          ))}
          {/* Open notebook on desk */}
          <mesh position={[0.25, 2.5, 0.12]} rotation={[0, -0.14, 0]} castShadow>
            <boxGeometry args={[0.82, 0.06, 0.6]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.85} />
          </mesh>
        </group>
      )}

      {kind === 'dining_table' && (
        <group>
          <mesh position={[0, 2.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[5.4, 0.22, 3.2]} />
            <NoiseMaterial kind="wood" color={color ?? '#8b5a2b'} repeat={[3, 2]} roughness={0.76} />
          </mesh>
          {[
            [-2.4, 1.16, -1.3],
            [2.4, 1.16, -1.3],
            [-2.4, 1.16, 1.3],
            [2.4, 1.16, 1.3],
          ].map((p, i) => (
            <mesh key={i} position={p as [number, number, number]} castShadow receiveShadow>
              <boxGeometry args={[0.26, 2.32, 0.26]} />
              <NoiseMaterial kind="wood" color="#6b4423" roughness={0.85} />
            </mesh>
          ))}
        </group>
      )}

      {kind === 'ice_cream_cone' && (
        <group position={[0, 0.9, 0]}>
          <mesh position={[0, -0.25, 0]} rotation={[Math.PI, 0, 0]} castShadow>
            <coneGeometry args={[0.38, 1.15, 12]} />
            <NoiseMaterial kind="stucco" color="#d99b52" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.45, 0]} castShadow>
            <sphereGeometry args={[0.44, 14, 12]} />
            <meshStandardMaterial color={color ?? '#f472b6'} roughness={0.45} />
          </mesh>
          <mesh position={[0.16, 0.86, 0.08]} castShadow>
            <sphereGeometry args={[0.22, 12, 10]} />
            <meshStandardMaterial color="#fef3c7" roughness={0.4} />
          </mesh>
        </group>
      )}

      {kind === 'camera_tripod' && (
        <group>
          {[
            [-0.45, 1.25, 0.35, 0.22, 0.25],
            [0.45, 1.25, 0.35, 0.22, -0.25],
            [0, 1.25, -0.52, -0.26, 0],
          ].map(([x, y, z, rx, rz], i) => (
            <mesh key={i} position={[x, y, z]} rotation={[rx, 0, rz]} castShadow>
              <cylinderGeometry args={[0.05, 0.04, 2.6, 8]} />
              <NoiseMaterial kind="metal" color="#1e293b" roughness={0.4} metalness={0.5} />
            </mesh>
          ))}
          <mesh position={[0, 2.68, 0]} castShadow>
            <boxGeometry args={[0.92, 0.62, 0.56]} />
            <NoiseMaterial kind="metal" color="#111827" roughness={0.35} metalness={0.55} />
          </mesh>
          <mesh position={[0, 2.68, 0.44]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.28, 0.42, 16]} />
            <NoiseMaterial kind="metal" color="#334155" roughness={0.25} metalness={0.65} />
          </mesh>
          <mesh position={[0.3, 2.9, 0.28]}>
            <boxGeometry args={[0.16, 0.1, 0.05]} />
            <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.6 * pulse} />
          </mesh>
        </group>
      )}

      {kind === 'park_bench' && (
        <group>
          <mesh position={[0, 1.38, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.4, 0.2, 1.2]} />
            <NoiseMaterial kind="wood" color="#925c31" repeat={[3, 1]} roughness={0.84} />
          </mesh>
          <mesh position={[0, 2.28, -0.54]} rotation={[-0.14, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.4, 0.95, 0.16]} />
            <NoiseMaterial kind="wood" color="#7c4d28" repeat={[3, 1]} roughness={0.86} />
          </mesh>
          {[-1.85, 1.85].map((x, i) => (
            <mesh key={i} position={[x, 0.72, 0]} castShadow>
              <boxGeometry args={[0.22, 1.44, 1.1]} />
              <NoiseMaterial kind="metal" color="#1f2937" roughness={0.45} metalness={0.5} />
            </mesh>
          ))}
        </group>
      )}

      {kind === 'glowing_gem' && (
        <group>
          <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.9, 1.15, 1.1, 8]} />
            <NoiseMaterial kind="concrete" color="#475569" roughness={0.92} />
          </mesh>
          <mesh
            position={[0, 1.95 + Math.sin(frame * 0.09) * 0.16, 0]}
            rotation={[0.2, frame * 0.04, 0.15]}
            castShadow
          >
            <octahedronGeometry args={[0.62, 0]} />
            <meshStandardMaterial
              color={color ?? '#38bdf8'}
              emissive={color ?? '#0ea5e9'}
              emissiveIntensity={1.6 * pulse}
              roughness={0.18}
              metalness={0.25}
            />
          </mesh>
          <pointLight
            position={[0, 2.1, 0]}
            color={color ?? '#38bdf8'}
            intensity={14 * pulse}
            distance={12}
          />
        </group>
      )}

      {kind === 'chalkboard_sign' && (
        <group>
          <mesh position={[-1.4, 1.6, 0]} castShadow>
            <boxGeometry args={[0.18, 3.2, 0.18]} />
            <NoiseMaterial kind="wood" color="#6b4423" roughness={0.86} />
          </mesh>
          <mesh position={[1.4, 1.6, 0]} castShadow>
            <boxGeometry args={[0.18, 3.2, 0.18]} />
            <NoiseMaterial kind="wood" color="#6b4423" roughness={0.86} />
          </mesh>
          <mesh position={[0, 2.55, 0]} castShadow receiveShadow>
            <boxGeometry args={[3.15, 1.75, 0.16]} />
            <NoiseMaterial kind="wood" color="#7c4d28" roughness={0.82} />
          </mesh>
          <SignFace
            text={label || 'RULE #1'}
            bg="#1b4332"
            fg="#f8fafc"
            size={[2.86, 1.48]}
            position={[0, 2.55, 0.09]}
          />
        </group>
      )}

      {kind === 'gold_pile' && (
        <group>
          {[
            [0, 0.24, 0, 0],
            [-0.56, 0.24, 0.25, 0.3],
            [0.58, 0.24, 0.2, -0.25],
            [-0.28, 0.24, -0.45, 0.5],
            [0.34, 0.24, -0.42, -0.4],
            [-0.22, 0.68, 0.06, 0.15],
            [0.28, 0.68, -0.05, -0.18],
            [0, 1.12, 0, 0.08],
          ].map(([x, y, z, ry], i) => (
            <mesh key={i} position={[x, y, z]} rotation={[0, ry, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.85, 0.42, 0.48]} />
              <NoiseMaterial kind="metal" color="#facc15" roughness={0.22} metalness={0.78} />
            </mesh>
          ))}
          <pointLight position={[0, 1.6, 0.4]} color="#fde047" intensity={7 * pulse} distance={8} />
        </group>
      )}

      {kind === 'street_lamp' && (
        <group>
          <mesh position={[0, 3.8, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.22, 7.6, 10]} />
            <NoiseMaterial kind="metal" color="#1f2937" roughness={0.5} metalness={0.55} />
          </mesh>
          <mesh position={[0.65, 7.45, 0]} castShadow>
            <boxGeometry args={[1.45, 0.18, 0.18]} />
            <NoiseMaterial kind="metal" color="#1f2937" roughness={0.5} metalness={0.55} />
          </mesh>
          <mesh position={[1.25, 7.12, 0]}>
            <boxGeometry args={[0.52, 0.56, 0.52]} />
            <meshStandardMaterial color="#fef08a" emissive="#fbbf24" emissiveIntensity={2.2} />
          </mesh>
          <pointLight position={[1.25, 6.4, 0]} color="#ffcf70" intensity={24} distance={18} decay={1.6} />
        </group>
      )}

      {kind === 'frozen_word_3d' && (
        <group position={[0, 2.2 + Math.sin(frame * 0.08) * 0.12, 0]}>
          <mesh castShadow>
            <boxGeometry args={[2.9, 1.15, 0.34]} />
            <meshStandardMaterial
              color="#bae6fd"
              emissive="#38bdf8"
              emissiveIntensity={0.45}
              transparent
              opacity={0.78}
              roughness={0.12}
              metalness={0.18}
            />
          </mesh>
          <SignFace
            text={label || 'SILENCE'}
            bg="#0c4a6e"
            fg="#e0f2fe"
            size={[2.68, 0.96]}
            position={[0, 0, 0.18]}
          />
          <pointLight position={[0, 0, 0.8]} color="#7dd3fc" intensity={8 * pulse} distance={8} />
        </group>
      )}

      {kind === 'gift_box' && (
        <group>
          <mesh position={[0, 0.65, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.3, 1.3, 1.3]} />
            <NoiseMaterial kind="studs" color={color ?? '#ef4444'} roughness={0.48} />
          </mesh>
          <mesh position={[0, 0.66, 0]} castShadow>
            <boxGeometry args={[1.36, 1.34, 0.24]} />
            <meshStandardMaterial color="#facc15" roughness={0.32} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.66, 0]} castShadow>
            <boxGeometry args={[0.24, 1.34, 1.36]} />
            <meshStandardMaterial color="#facc15" roughness={0.32} metalness={0.3} />
          </mesh>
        </group>
      )}

      {kind === 'backpack' && (
        <group>
          <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.05, 1.44, 0.62]} />
            <NoiseMaterial kind="stucco" color={color ?? '#2563eb'} roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.45, 0.36]} castShadow>
            <boxGeometry args={[0.8, 0.64, 0.22]} />
            <NoiseMaterial kind="stucco" color="#1d4ed8" roughness={0.84} />
          </mesh>
        </group>
      )}

      {kind === 'flashlight_beam' && (
        <group position={[0, 2.2, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 3.2]}>
            <coneGeometry args={[1.9, 6.4, 18, 1, true]} />
            <meshBasicMaterial
              color={color ?? '#fef08a'}
              transparent
              opacity={0.14}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <pointLight position={[0, 0, 2.2]} color={color ?? '#fef08a'} intensity={16} distance={14} />
        </group>
      )}

      {kind === 'rubik_cube' && (
        <RubikBlock size={0.85} position={[0, 0.44, 0]} rotation={[0, 0.45, 0]} />
      )}

      {kind === 'rubik_note' && (
        <group>
          {/* Scrambled Rubik's Cube sitting on the altar */}
          <RubikBlock size={0.96} position={[0, 0.5, 0]} rotation={[0, 0.35, 0]} />
          {/* Popped-off center cap resting beside the cube */}
          <mesh position={[0.78, 0.12, 0.42]} rotation={[0.2, 0.6, -0.35]} castShadow>
            <boxGeometry args={[0.3, 0.1, 0.3]} />
            <meshStandardMaterial color="#facc15" roughness={0.35} />
          </mesh>
          {/* Popped-up bright sticky note plaque (sized cleanly for 9:16 prop_hero close-up) */}
          <group position={[0, 1.56, 0.08]} rotation={[-0.06, 0, 0]}>
            <mesh castShadow>
              <boxGeometry args={[1.48, 0.94, 0.06]} />
              <meshStandardMaterial color="#fde68a" roughness={0.82} />
            </mesh>
            <SignFace
              text={label || 'ONLY RUNS IF YOU TOUCH IT'}
              bg="#fef08a"
              fg="#0f172a"
              size={[1.38, 0.84]}
              position={[0, 0, 0.04]}
            />
          </group>
          <pointLight position={[0, 2.0, 1.1]} color="#fef08a" intensity={3.5 * pulse} distance={8} />
        </group>
      )}

      {kind === 'ultra_ego_boots' && (
        <group>
          {/* Glowing violet energy ring beneath the forged Ultimate Speed Boots */}
          <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, frame * 0.06]}>
            <torusGeometry args={[1.35, 0.08, 12, 32]} />
            <meshStandardMaterial color="#e879f9" emissive="#a855f7" emissiveIntensity={2.2 * pulse} />
          </mesh>
          <group position={[0, 0.35 + Math.sin(frame * 0.1) * 0.1, 0]} rotation={[0, Math.sin(frame * 0.05) * 0.25, 0]}>
            <SceneGlbMesh
              assetPath="assets/props/ultra-ego-shoe-left.glb"
              position={[-0.68, 0, 0]}
              rotation={[0, Math.PI / 2 - 0.18, 0]}
              scale={1.08}
              emissiveTint="#c026d3"
              emissiveIntensity={0.48}
            />
            <SceneGlbMesh
              assetPath="assets/props/ultra-ego-shoe-right.glb"
              position={[0.68, 0, 0]}
              rotation={[0, Math.PI / 2 + 0.18, 0]}
              scale={1.08}
              emissiveTint="#c026d3"
              emissiveIntensity={0.48}
            />
          </group>
          {label && (
            <group position={[0, 1.95, 0]}>
              <mesh castShadow>
                <boxGeometry args={[1.65, 0.72, 0.06]} />
                <meshStandardMaterial color="#3b0764" emissive="#9333ea" emissiveIntensity={0.65} />
              </mesh>
              <SignFace text={label} bg="#2e1065" fg="#f5d0fe" size={[1.56, 0.64]} position={[0, 0, 0.04]} />
            </group>
          )}
          <pointLight position={[0, 1.5, 1.2]} color="#d946ef" intensity={10 * pulse} distance={12} />
        </group>
      )}

      {kind === 'broken_boots' && (
        <group>
          {[
            [-0.9, 0.16, 0.2, 0.4, 0.8, 0.3, '#ef4444'],
            [0.85, 0.14, -0.35, -0.3, 1.4, -0.25, '#38bdf8'],
            [-0.2, 0.12, -0.7, 0.5, -0.9, 0.4, '#facc15'],
            [0.35, 0.15, 0.65, -0.2, 0.4, 0.5, '#ef4444'],
            [-1.35, 0.11, -0.5, 0.2, 2.1, -0.4, '#a855f7'],
            [1.25, 0.13, 0.3, -0.4, -1.2, 0.2, '#f97316'],
          ].map(([x, y, z, rx, ry, rz, col], i) => (
            <mesh
              key={i}
              position={[x as number, y as number, z as number]}
              rotation={[rx as number, ry as number, rz as number]}
              castShadow
            >
              <boxGeometry args={[0.56, 0.24, 0.38]} />
              <meshStandardMaterial
                color="#1e293b"
                emissive={col as string}
                emissiveIntensity={((frame + i * 3) % 6 < 3 ? 1.8 : 0.4) * pulse}
                roughness={0.35}
                metalness={0.5}
              />
            </mesh>
          ))}
          <pointLight position={[0, 0.8, 0]} color="#ef4444" intensity={8 * pulse} distance={8} />
        </group>
      )}

      {kind === 'catalog_glb' && glbPath && (
        <group>
          <group position={[0, 0.08 + Math.sin(frame * 0.09) * 0.06, 0]} rotation={[0, Math.sin(frame * 0.04) * 0.2, 0]}>
            <SceneGlbMesh assetPath={glbPath} normalizeSize={1.55} />
          </group>
          {label && (
            <group position={[0, 1.85, 0]}>
              <SignFace text={label} bg="#0f172a" fg="#f8fafc" size={[1.4, 0.45]} position={[0, 0, 0]} />
            </group>
          )}
        </group>
      )}
    </group>
  );
};

import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {continueRender, delayRender, staticFile} from 'remotion';

export type PbrPackId = 'cobblestone' | 'concrete' | 'brick' | 'wood' | 'snow' | 'desert';

export type SurfaceKind =
  | 'grass'
  | 'asphalt'
  | 'concrete'
  | 'brick'
  | 'stucco'
  | 'wood'
  | 'roof'
  | 'foliage'
  | 'bark'
  | 'metal'
  | 'studs';

interface TexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const baseCache = new Map<SurfaceKind, {colorCanvas: HTMLCanvasElement; bumpCanvas: HTMLCanvasElement}>();

/** Fast deterministic hash noise (0..1) */
function hash2d(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Smooth tileable value noise (wraps cleanly at `period`) */
function tileNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2d(x0, y0, seed);
  const b = hash2d(x1, y0, seed);
  const c = hash2d(x0, y1, seed);
  const d = hash2d(x1, y1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbmTile(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let val = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    val += amp * tileNoise(u * freq, v * freq, freq, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}

function generateSurfaceCanvases(kind: SurfaceKind): {
  colorCanvas: HTMLCanvasElement;
  bumpCanvas: HTMLCanvasElement;
} {
  const cached = baseCache.get(kind);
  if (cached) return cached;

  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const cd = cImg.data;
  const bd = bImg.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      // Neutral white-centered brightness multiplier (around 0.80..1.05) so Three.js `color` tints cleanly
      let lum = 0.92;
      let tintR = 1.0;
      let tintG = 1.0;
      let tintB = 1.0;
      let bump = 0.5;

      switch (kind) {
        case 'grass': {
          const macro = fbmTile(u, v, 6, 3, 11);
          const fine = hash2d(x, y, 17);
          const blade = tileNoise(u * 48, v * 16, 48, 23);
          lum = 0.78 + macro * 0.24 + (blade - 0.5) * 0.12 + (fine - 0.5) * 0.08;
          tintG = 1.03;
          tintR = 0.94 + macro * 0.08;
          bump = 0.25 + blade * 0.5 + fine * 0.25;
          break;
        }
        case 'asphalt': {
          const macro = fbmTile(u, v, 8, 3, 31);
          const grit = hash2d(x, y, 37);
          const pebble = tileNoise(u * 32, v * 32, 32, 41);
          lum = 0.72 + macro * 0.18 + (grit - 0.5) * 0.22 + (pebble - 0.5) * 0.12;
          bump = 0.2 + grit * 0.55 + pebble * 0.25;
          break;
        }
        case 'concrete': {
          const macro = fbmTile(u, v, 6, 3, 53);
          const grain = hash2d(x, y, 59);
          const seamX = x % 128 < 3 || x % 128 > 125;
          const seamY = y % 128 < 3 || y % 128 > 125;
          const isSeam = seamX || seamY;
          lum = isSeam ? 0.68 : 0.88 + (macro - 0.5) * 0.14 + (grain - 0.5) * 0.08;
          bump = isSeam ? 0.1 : 0.55 + (macro - 0.5) * 0.25 + (grain - 0.5) * 0.2;
          break;
        }
        case 'brick': {
          const rows = 8;
          const cols = 4;
          const row = Math.floor(v * rows);
          const rowV = (v * rows) % 1;
          const stagger = (row % 2) * 0.5;
          const col = Math.floor((u * cols + stagger) % cols);
          const colU = (u * cols + stagger) % 1;
          const mortar = rowV < 0.09 || colU < 0.05;
          const brickVar = hash2d(col, row, 71);
          const grain = fbmTile(u, v, 16, 2, 73);
          if (mortar) {
            lum = 0.74 + (grain - 0.5) * 0.08;
            bump = 0.12;
          } else {
            lum = 0.84 + brickVar * 0.18 + (grain - 0.5) * 0.12;
            bump = 0.65 + (grain - 0.5) * 0.3;
          }
          break;
        }
        case 'stucco': {
          const macro = fbmTile(u, v, 8, 3, 83);
          const fine = hash2d(x, y, 89);
          lum = 0.86 + (macro - 0.5) * 0.16 + (fine - 0.5) * 0.09;
          bump = 0.4 + macro * 0.35 + fine * 0.25;
          break;
        }
        case 'wood': {
          const planks = 6;
          const pRow = Math.floor(v * planks);
          const pLocalV = (v * planks) % 1;
          const seam = pLocalV < 0.05;
          const grain = fbmTile(u * 1, v * 4, 8, 3, 97 + pRow * 7);
          const plankTint = hash2d(pRow, 1, 101);
          lum = seam ? 0.55 : 0.80 + plankTint * 0.14 + (grain - 0.5) * 0.18;
          bump = seam ? 0.08 : 0.45 + grain * 0.45;
          break;
        }
        case 'roof': {
          const rows = 10;
          const cols = 8;
          const row = Math.floor(v * rows);
          const rv = (v * rows) % 1;
          const stag = (row % 2) * 0.5;
          const col = Math.floor((u * cols + stag) % cols);
          const cu = (u * cols + stag) % 1;
          const gap = rv < 0.08 || cu < 0.04;
          const shade = hash2d(col, row, 113);
          const grit = hash2d(x, y, 127);
          lum = gap ? 0.58 : 0.78 + shade * 0.18 + rv * 0.1 + (grit - 0.5) * 0.08;
          bump = gap ? 0.1 : 0.35 + rv * 0.55;
          break;
        }
        case 'foliage': {
          const clusters = fbmTile(u, v, 10, 3, 131);
          const leaf = tileNoise(u * 28, v * 28, 28, 137);
          lum = 0.72 + clusters * 0.28 + (leaf - 0.5) * 0.2;
          tintG = 1.04;
          bump = 0.2 + clusters * 0.45 + leaf * 0.35;
          break;
        }
        case 'bark': {
          const ridges = fbmTile(u * 3, v * 0.5, 10, 3, 149);
          const fine = hash2d(x, y, 151);
          lum = 0.68 + ridges * 0.34 + (fine - 0.5) * 0.1;
          bump = ridges * 0.8 + fine * 0.2;
          break;
        }
        case 'metal': {
          const streak = fbmTile(u * 0.5, v * 4, 12, 2, 163);
          const fine = hash2d(x, y, 167);
          lum = 0.84 + (streak - 0.5) * 0.16 + (fine - 0.5) * 0.06;
          bump = 0.45 + (streak - 0.5) * 0.35;
          break;
        }
        case 'studs': {
          const cells = 4;
          const cx = ((u * cells) % 1) - 0.5;
          const cy = ((v * cells) % 1) - 0.5;
          const dist = Math.sqrt(cx * cx + cy * cy);
          const fine = hash2d(x, y, 179);
          const onStud = dist < 0.28;
          const onRim = dist >= 0.24 && dist < 0.31;
          lum = (onRim ? 0.84 : onStud ? 1.02 : 0.94) + (fine - 0.5) * 0.04;
          bump = onStud ? 0.92 : onRim ? 0.35 : 0.45;
          break;
        }
      }

      const r = Math.max(0, Math.min(255, Math.round(lum * tintR * 255)));
      const g = Math.max(0, Math.min(255, Math.round(lum * tintG * 255)));
      const b = Math.max(0, Math.min(255, Math.round(lum * tintB * 255)));
      cd[idx] = r;
      cd[idx + 1] = g;
      cd[idx + 2] = b;
      cd[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, Math.round(bump * 255)));
      bd[idx] = bv;
      bd[idx + 1] = bv;
      bd[idx + 2] = bv;
      bd[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const pair = {colorCanvas, bumpCanvas};
  baseCache.set(kind, pair);
  return pair;
}

const repeatCache = new Map<string, TexturePair>();

export function getSurfaceTextures(
  kind: SurfaceKind,
  repeat: [number, number] = [1, 1],
): TexturePair {
  const key = `${kind}:${repeat[0]}x${repeat[1]}`;
  const cached = repeatCache.get(key);
  if (cached) return cached;

  const {colorCanvas, bumpCanvas} = generateSurfaceCanvases(kind);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat[0], repeat[1]);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeat[0], repeat[1]);
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  const pair = {map, bumpMap};
  repeatCache.set(key, pair);
  return pair;
}

interface PbrTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

const pbrBaseCache = new Map<PbrPackId, Promise<PbrTextureSet>>();
const pbrTexLoader = new THREE.TextureLoader();

function loadPbrBase(pack: PbrPackId): Promise<PbrTextureSet> {
  let cached = pbrBaseCache.get(pack);
  if (!cached) {
    const loadOne = (url: string, srgb: boolean) =>
      new Promise<THREE.Texture>((resolve, reject) => {
        pbrTexLoader.load(
          url,
          (t) => {
            t.wrapS = THREE.RepeatWrapping;
            t.wrapT = THREE.RepeatWrapping;
            t.anisotropy = 4;
            if (srgb) t.colorSpace = THREE.SRGBColorSpace;
            t.needsUpdate = true;
            resolve(t);
          },
          undefined,
          reject,
        );
      });
    cached = Promise.all([
      loadOne(staticFile(`assets/pbr/${pack}/diffuse.jpg`), true),
      loadOne(staticFile(`assets/pbr/${pack}/normal.jpg`), false),
      loadOne(staticFile(`assets/pbr/${pack}/rough.jpg`), false),
    ]).then(([map, normalMap, roughnessMap]) => ({map, normalMap, roughnessMap}));
    pbrBaseCache.set(pack, cached);
  }
  return cached;
}

const PbrPackMaterial: React.FC<{
  pack: PbrPackId;
  color: string;
  repeat: [number, number];
  roughness: number;
  metalness: number;
  normalScale: number;
  emissive?: string;
  emissiveIntensity: number;
}> = ({pack, color, repeat, roughness, metalness, normalScale, emissive, emissiveIntensity}) => {
  const {gl, scene, camera} = useThree();
  const [initHandle] = useState(() => delayRender(`Load PolyHaven PBR(${pack})`));
  const pendingRef = useRef<number | null>(initHandle);
  const [set, setSet] = useState<PbrTextureSet | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadPbrBase(pack)
      .then((base) => {
        if (cancelled) return;
        const cloneTex = (t: THREE.Texture, srgb: boolean) => {
          const c = t.clone();
          c.wrapS = THREE.RepeatWrapping;
          c.wrapT = THREE.RepeatWrapping;
          c.repeat.set(repeat[0], repeat[1]);
          if (srgb) c.colorSpace = THREE.SRGBColorSpace;
          c.needsUpdate = true;
          return c;
        };
        setSet({
          map: cloneTex(base.map, true),
          normalMap: cloneTex(base.normalMap, false),
          roughnessMap: cloneTex(base.roughnessMap, false),
        });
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
  }, [pack, repeat[0], repeat[1]]);

  useLayoutEffect(() => {
    if (set) {
      gl.render(scene, camera);
      if (pendingRef.current !== null) {
        const h = pendingRef.current;
        pendingRef.current = null;
        continueRender(h);
      }
    }
  }, [set, gl, scene, camera]);

  const nScale = useMemo(() => new THREE.Vector2(normalScale, normalScale), [normalScale]);

  return (
    <meshStandardMaterial
      key={set ? `pbr-${pack}-${repeat[0]}x${repeat[1]}` : 'pbr-loading'}
      color={color}
      map={set?.map}
      normalMap={set?.normalMap}
      normalScale={nScale}
      roughnessMap={set?.roughnessMap}
      roughness={roughness}
      metalness={metalness}
      emissive={emissive}
      emissiveIntensity={emissiveIntensity}
    />
  );
};

export interface NoiseMaterialProps {
  kind: SurfaceKind;
  /** Optional real Poly Haven CC0 1K PBR map pack (albedo + normal + roughness) */
  pbrPack?: PbrPackId;
  color?: string;
  repeat?: [number, number];
  roughness?: number;
  metalness?: number;
  bumpScale?: number;
  normalScale?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

/** Drop-in textured + noisy PBR material (or real Poly Haven 1K PBR pack) for Roblox Three.js environments */
export const NoiseMaterial: React.FC<NoiseMaterialProps> = ({
  kind,
  pbrPack,
  color = '#ffffff',
  repeat = [1, 1],
  roughness = 0.85,
  metalness = 0.04,
  bumpScale = 0.08,
  normalScale = 0.85,
  emissive,
  emissiveIntensity = 0,
}) => {
  if (pbrPack) {
    return (
      <PbrPackMaterial
        pack={pbrPack}
        color={color}
        repeat={repeat}
        roughness={roughness}
        metalness={metalness}
        normalScale={normalScale}
        emissive={emissive}
        emissiveIntensity={emissiveIntensity}
      />
    );
  }

  const {map, bumpMap} = useMemo(
    () => getSurfaceTextures(kind, repeat),
    [kind, repeat[0], repeat[1]],
  );

  return (
    <meshStandardMaterial
      color={color}
      map={map}
      bumpMap={bumpMap}
      bumpScale={bumpScale}
      roughness={roughness}
      metalness={metalness}
      emissive={emissive}
      emissiveIntensity={emissiveIntensity}
    />
  );
};

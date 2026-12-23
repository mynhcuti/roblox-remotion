import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {useThree} from '@react-three/fiber';
import {cancelRender, continueRender, delayRender, staticFile} from 'remotion';
import {RobloxSkybox, type SkyMode} from '../components/RobloxSkybox';

const mapGltfLoader = new GLTFLoader();
const mapGltfCache = new Map<string, Promise<GLTF>>();

function loadMapGltf(url: string): Promise<GLTF> {
  let p = mapGltfCache.get(url);
  if (!p) {
    p = new Promise<GLTF>((resolve, reject) => {
      mapGltfLoader.load(url, resolve, undefined, reject);
    });
    mapGltfCache.set(url, p);
  }
  return p;
}

export interface ImportedMapEnvironmentProps {
  /** Map slug inside public/assets/maps/<slug>/map.glb */
  slug: string;
  skyMode?: SkyMode;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

export function parseMapLocation(location: string): {slug: string; skyMode: SkyMode} | null {
  if (!location.startsWith('map:')) return null;
  const rest = location.slice(4);
  const parts = rest.split(':');
  const slug = parts[0];
  if (!slug) return null;
  const validSkies: SkyMode[] = ['day', 'night', 'sunset', 'alert', 'winter_night', 'mist_dusk'];
  const requested = parts[1] as SkyMode | undefined;
  const fallback: SkyMode = slug.includes('japan')
    ? 'sunset'
    : slug.includes('jungle')
      ? 'mist_dusk'
      : slug.includes('apartment')
        ? 'night'
        : 'day';
  const skyMode = requested && validSkies.includes(requested) ? requested : fallback;
  return {slug, skyMode};
}

/**
 * Loads any converted Roblox map GLB (from map/*.rbxl, *.rbxlx, *.rbxm -> public/assets/maps/<slug>/map.glb)
 * with full Remotion delayRender synchronization and atmospheric RobloxSkybox lighting.
 */
export const ImportedMapEnvironment: React.FC<ImportedMapEnvironmentProps> = ({
  slug,
  skyMode = 'day',
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}) => {
  const url = staticFile(`assets/maps/${slug}/map.glb`);
  const {gl, scene, camera} = useThree();
  const [initHandle] = useState(() => delayRender(`Load ImportedMap(${slug})`));
  const pendingRef = useRef<number | null>(initHandle);
  const [loaded, setLoaded] = useState<{url: string; root: THREE.Group} | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (pendingRef.current === null) {
      pendingRef.current = delayRender(`Switch ImportedMap(${slug})`);
    }
    const handle = pendingRef.current;

    loadMapGltf(url)
      .then((gltf) => {
        if (cancelled) return;
        const clone = gltf.scene.clone(true);
        clone.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = true;
          m.receiveShadow = true;
          m.frustumCulled = false;
        });
        setLoaded({url, root: clone});
      })
      .catch((err) => {
        if (!cancelled) {
          cancelRender(new Error(`Không thể tải map "${slug}" (${url}): ${String(err)}`));
        }
      });

    return () => {
      cancelled = true;
      if (pendingRef.current === handle && handle !== null) {
        pendingRef.current = null;
        continueRender(handle);
      }
    };
  }, [url, slug]);

  useLayoutEffect(() => {
    if (loaded && loaded.url === url) {
      gl.render(scene, camera);
      if (pendingRef.current !== null) {
        const h = pendingRef.current;
        pendingRef.current = null;
        continueRender(h);
      }
    }
  }, [loaded, url, gl, scene, camera]);

  const isIndoor = /apartment|house|room|school|hospital|office|interior/i.test(slug);

  return (
    <group>
      <RobloxSkybox mode={skyMode} />
      {isIndoor && (
        <>
          {/* Balanced interior ceiling bounce without double-lighting blowout */}
          <ambientLight intensity={0.32} color="#f5f8ff" />
          <pointLight position={[0, 7.2, 2]} color="#fff5e4" intensity={18} distance={24} decay={1.7} />
          <pointLight position={[-5.5, 6.0, -3.5]} color="#dbeafe" intensity={11} distance={20} decay={1.7} />
        </>
      )}
      {loaded && loaded.url === url && (
        <primitive object={loaded.root} position={position} rotation={rotation} scale={scale} />
      )}
    </group>
  );
};

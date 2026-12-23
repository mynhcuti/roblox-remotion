import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';

export type SkyMode = 'day' | 'night' | 'sunset' | 'alert' | 'winter_night' | 'mist_dusk';

const SKYBOX_FILES: Record<SkyMode, string> = {
  day: 'assets/skyboxes/skybox-day.png',
  night: 'assets/skyboxes/skybox-night.png',
  sunset: 'assets/skyboxes/skybox-sunset.png',
  alert: 'assets/skyboxes/skybox-night.png',
  winter_night: 'assets/skyboxes/skybox-night.png',
  mist_dusk: 'assets/skyboxes/skybox-sunset.png',
};

const texLoader = new THREE.TextureLoader();
const skyTexCache = new Map<string, Promise<THREE.Texture>>();

function loadSkyTexture(url: string): Promise<THREE.Texture> {
  let p = skyTexCache.get(url);
  if (!p) {
    p = new Promise<THREE.Texture>((resolve, reject) => {
      texLoader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        reject,
      );
    });
    skyTexCache.set(url, p);
  }
  return p;
}

export interface RobloxSkyboxProps {
  mode?: SkyMode;
  /** Optional cloud drift speed in radians per second */
  driftSpeed?: number;
}

/**
 * 360° panoramic cloud Skybox + atmospheric lighting rig for Remotion ThreeCanvas.
 * Uses delayRender + gl.render() so skybox textures are guaranteed ready on frame 0.
 */
export const RobloxSkybox: React.FC<RobloxSkyboxProps> = ({
  mode = 'day',
  driftSpeed = 0.012,
}) => {
  const frame = useCurrentFrame();
  const {gl, scene, camera} = useThree();
  const url = staticFile(SKYBOX_FILES[mode]);

  const [initHandle] = useState(() => delayRender(`Load Skybox(${mode})`));
  const pendingRef = useRef<number | null>(initHandle);
  const [skyTex, setSkyTex] = useState<{url: string; tex: THREE.Texture} | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (pendingRef.current === null) {
      pendingRef.current = delayRender(`Switch Skybox(${mode})`);
    }
    loadSkyTexture(url)
      .then((tex) => {
        if (!cancelled) {
          setSkyTex({url, tex});
        }
      })
      .catch((err) => {
        console.error('Skybox load failed:', err);
        if (pendingRef.current !== null) {
          const h = pendingRef.current;
          pendingRef.current = null;
          continueRender(h);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [url, mode]);

  useLayoutEffect(() => {
    if (skyTex && skyTex.url === url) {
      gl.render(scene, camera);
      if (pendingRef.current !== null) {
        const h = pendingRef.current;
        pendingRef.current = null;
        continueRender(h);
      }
    }
  }, [skyTex, url, frame, gl, scene, camera]);

  const rotY = (frame / 30) * driftSpeed;
  const alertFlash = mode === 'alert' && Math.floor(frame / 4) % 2 === 0;

  const preset = {
    day: {
      // Authentic Roblox Daylight (Version Six Step 4): pure white sun + strong blue sky fill + soft pale grey shadows
      bg: '#7cc8ff',
      fog: '#bfe2ff',
      fogNear: 32,
      fogFar: 108,
      ambient: 0.44,
      hemiSky: '#b8e3ff',
      hemiGround: '#9aa5b4',
      hemiInt: 0.78,
      sunPos: [16, 28, 18] as [number, number, number],
      sunColor: '#ffffff',
      sunInt: 1.65,
      rimPos: [-16, 15, -14] as [number, number, number],
      rimColor: '#b8e0ff',
      rimInt: 0.42,
      domeTint: '#ffffff',
    },
    night: {
      bg: '#0e1834',
      fog: '#18284e',
      fogNear: 22,
      fogFar: 74,
      ambient: 0.36,
      hemiSky: '#6e90dc',
      hemiGround: '#24304a',
      hemiInt: 0.56,
      sunPos: [-14, 24, 14] as [number, number, number],
      sunColor: '#cfe2ff',
      sunInt: 1.22,
      rimPos: [14, 10, -16] as [number, number, number],
      rimColor: '#86b2ff',
      rimInt: 0.48,
      domeTint: '#dce9ff',
    },
    sunset: {
      bg: '#ea9355',
      fog: '#f2b788',
      fogNear: 24,
      fogFar: 82,
      ambient: 0.38,
      hemiSky: '#ffd1a3',
      hemiGround: '#4e3b3c',
      hemiInt: 0.46,
      sunPos: [-22, 12, 16] as [number, number, number],
      sunColor: '#ffc88c',
      sunInt: 1.65,
      rimPos: [18, 12, -14] as [number, number, number],
      rimColor: '#a6b8ff',
      rimInt: 0.34,
      domeTint: '#fff0e2',
    },
    alert: {
      bg: '#151d30',
      fog: '#212c46',
      fogNear: 18,
      fogFar: 64,
      ambient: 0.3,
      hemiSky: '#6076a4',
      hemiGround: '#1b202d',
      hemiInt: 0.4,
      sunPos: [10, 18, 14] as [number, number, number],
      sunColor: '#c8d8ff',
      sunInt: 0.9,
      rimPos: [-14, 12, -14] as [number, number, number],
      rimColor: '#7a94d6',
      rimInt: 0.34,
      domeTint: '#90a6cf',
    },
    winter_night: {
      bg: '#0d1a33',
      fog: '#1d3254',
      fogNear: 16,
      fogFar: 58,
      ambient: 0.32,
      hemiSky: '#8cb4e8',
      hemiGround: '#1b2840',
      hemiInt: 0.45,
      sunPos: [-16, 22, 14] as [number, number, number],
      sunColor: '#d0e7ff',
      sunInt: 1.0,
      rimPos: [16, 12, -14] as [number, number, number],
      rimColor: '#8ec5ff',
      rimInt: 0.42,
      domeTint: '#b8d4f5',
    },
    mist_dusk: {
      bg: '#4b617a',
      fog: '#748ba3',
      fogNear: 18,
      fogFar: 62,
      ambient: 0.42,
      hemiSky: '#bfd5ea',
      hemiGround: '#4c5c58',
      hemiInt: 0.62,
      sunPos: [-18, 16, 14] as [number, number, number],
      sunColor: '#fff0e0',
      sunInt: 1.32,
      rimPos: [14, 10, -16] as [number, number, number],
      rimColor: '#a2d4e8',
      rimInt: 0.46,
      domeTint: '#a6bdd6',
    },
  }[mode];

  return (
    <group>
      <color attach="background" args={[preset.bg]} />
      <fog attach="fog" args={[preset.fog, preset.fogNear, preset.fogFar]} />

      {/* Panoramic 360 Sky Dome */}
      {skyTex && (
        <mesh rotation={[0, rotY, 0]} scale={[-1, 1, 1]}>
          <sphereGeometry args={[120, 40, 24]} />
          <meshBasicMaterial
            map={skyTex.tex}
            color={preset.domeTint}
            side={THREE.BackSide}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      )}

      <ambientLight intensity={preset.ambient} />
      <hemisphereLight args={[preset.hemiSky, preset.hemiGround, preset.hemiInt]} />
      <directionalLight
        position={preset.sunPos}
        intensity={preset.sunInt}
        color={preset.sunColor}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={28}
        shadow-camera-bottom={-28}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <directionalLight
        position={preset.rimPos}
        intensity={preset.rimInt}
        color={preset.rimColor}
      />

      {mode === 'alert' && (
        <>
          <pointLight
            position={[-6, 6, -4]}
            color="#ff2222"
            intensity={alertFlash ? 42 : 4}
            distance={32}
          />
          <pointLight
            position={[6, 6, -4]}
            color="#2266ff"
            intensity={!alertFlash ? 42 : 4}
            distance={32}
          />
        </>
      )}
    </group>
  );
};

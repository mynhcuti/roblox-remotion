import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame} from 'remotion';

export type BadgeStatus = 'ok' | 'warning' | 'alert' | 'real';

function makeBadgeTexture(status: BadgeStatus, labelOverride?: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  const palette = {
    ok: {bg: '#0f5132', border: '#2ecc71', text: '#d3f9d8', label: 'SMILE OK ✓'},
    warning: {bg: '#664d03', border: '#ffd43b', text: '#fff3bf', label: 'FADING... 1s'},
    alert: {bg: '#842029', border: '#ff3b3b', text: '#ffffff', label: 'FROWN DETECTED!'},
    real: {bg: '#7c4d00', border: '#ffd43b', text: '#fff9db', label: 'REAL LAUGH ★'},
  }[status];

  const r = 36;
  ctx.beginPath();
  ctx.roundRect(10, 10, 492, 124, r);
  ctx.fillStyle = palette.bg;
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  ctx.fillStyle = palette.text;
  ctx.font = '900 48px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelOverride ?? palette.label, 256, 74);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Floating 3D status badge above a character's head */
export const SmileStatusBadge: React.FC<{
  position: [number, number, number];
  status: BadgeStatus;
  label?: string;
  rotY?: number;
}> = ({position, status, label, rotY = 0}) => {
  const frame = useCurrentFrame();
  const tex = useMemo(() => makeBadgeTexture(status, label), [status, label]);
  const bob = Math.sin(frame * 0.14) * 0.08;
  const pulse =
    status === 'alert'
      ? 1.0 + Math.abs(Math.sin(frame * 0.45)) * 0.14
      : status === 'warning'
        ? 0.96 + Math.abs(Math.sin(frame * 0.3)) * 0.08
        : 1.0;

  return (
    <group position={[position[0], position[1] + bob, position[2]]} rotation={[0, rotY, 0]} scale={pulse}>
      <mesh>
        <planeGeometry args={[1.95, 0.56]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

/** Cardboard smiley face sign taped over a kid's face */
export const CardboardSmileSign: React.FC<{position: [number, number, number]; rotY?: number}> = ({
  position,
  rotY = 0,
}) => {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#e0be8b';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#8b5e34';
    ctx.lineWidth = 14;
    ctx.strokeRect(8, 8, 240, 240);
    // Tape strips on corners
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(6, 6, 56, 22);
    ctx.fillRect(194, 6, 56, 22);
    // Sharpie smiley
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(88, 96, 16, 0, Math.PI * 2);
    ctx.arc(168, 96, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.arc(128, 128, 56, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh>
        <boxGeometry args={[1.38, 1.28, 0.08]} />
        <meshStandardMaterial map={tex} roughness={0.9} />
      </mesh>
    </group>
  );
};

/** Heavy steel girder held overhead by the smiling construction worker */
export const SteelBeamProp: React.FC<{position: [number, number, number]; rotY?: number}> = ({
  position,
  rotY = 0,
}) => (
  <group position={position} rotation={[0, rotY, 0]}>
    <mesh castShadow>
      <boxGeometry args={[4.6, 0.45, 0.45]} />
      <meshStandardMaterial color="#64748b" metalness={0.65} roughness={0.35} />
    </mesh>
    <mesh position={[0, 0.25, 0]}>
      <boxGeometry args={[4.6, 0.1, 0.7]} />
      <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.3} />
    </mesh>
    <mesh position={[0, -0.25, 0]}>
      <boxGeometry args={[4.6, 0.1, 0.7]} />
      <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.3} />
    </mesh>
  </group>
);

/** Leo's dropped red dog collar with a golden heart tag */
export const RedDogCollarProp: React.FC<{position: [number, number, number]}> = ({position}) => (
  <group position={position}>
    <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
      <torusGeometry args={[0.38, 0.1, 10, 24]} />
      <meshStandardMaterial color="#e03131" roughness={0.5} />
    </mesh>
    <mesh position={[0, 0.05, 0.44]}>
      <cylinderGeometry args={[0.13, 0.13, 0.05, 16]} />
      <meshStandardMaterial color="#ffd43b" metalness={0.7} roughness={0.25} />
    </mesh>
  </group>
);

/** Glowing red scanner beam locking onto a violator */
export const ScannerBeamProp: React.FC<{position: [number, number, number]}> = ({position}) => {
  const frame = useCurrentFrame();
  const opacity = 0.2 + Math.abs(Math.sin(frame * 0.4)) * 0.22;
  return (
    <group position={position}>
      <mesh position={[0, 4.5, 0]}>
        <coneGeometry args={[2.2, 9.0, 24, 1, true]} />
        <meshBasicMaterial
          color="#ff2e2e"
          transparent
          opacity={opacity}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <ringGeometry args={[1.6, 2.1, 32]} />
        <meshBasicMaterial color="#ff3b3b" transparent opacity={0.85} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

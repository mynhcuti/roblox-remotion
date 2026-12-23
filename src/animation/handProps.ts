import * as THREE from 'three';
import type {HandProp} from './acting';

// Local origin sits on the palm. The contact surface stays fixed as the arm moves.
function makeRubikFaceTexture(seed: number): THREE.CanvasTexture {
  const palette = ['#ef4444', '#2563eb', '#facc15', '#22c55e', '#f97316', '#f8fafc'];
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 192, 192);
  const cell = 56;
  const pad = 6;
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      const idx = (seed * 7 + r * 3 + col * 5) % palette.length;
      ctx.fillStyle = palette[idx];
      ctx.fillRect(pad + col * (cell + pad), pad + r * (cell + pad), cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createHandProps() {
  const root = new THREE.Group();
  root.name = 'HandProps';
  function part(
    id: HandProp,
    geometry: THREE.BufferGeometry,
    color: string,
    y: number,
    z: number,
    opts?: {emissive?: string; emissiveIntensity?: number; x?: number; rotX?: number; rotZ?: number; roughness?: number},
  ) {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        color,
        roughness: opts?.roughness ?? 0.45,
        ...(opts?.emissive
          ? {emissive: new THREE.Color(opts.emissive), emissiveIntensity: opts.emissiveIntensity ?? 0}
          : {}),
      }),
    );
    mesh.name = id;
    mesh.castShadow = true;
    mesh.position.set(opts?.x ?? 0, y, z);
    if (opts?.rotX) mesh.rotation.x = opts.rotX;
    if (opts?.rotZ) mesh.rotation.z = opts.rotZ;
    root.add(mesh);
    return mesh;
  }

  // Phone
  part('phone', new THREE.BoxGeometry(0.53, 0.92, 0.11), '#20304c', 0.31, 0.055);
  part('phone', new THREE.BoxGeometry(0.45, 0.77, 0.015), '#79d9fb', 0.33, 0.115, {
    emissive: '#38bdf8',
    emissiveIntensity: 0.55,
  });

  // Cup
  part('cup', new THREE.CylinderGeometry(0.29, 0.23, 0.66, 20), '#cc5347', 0.17, 0.23);
  part('cup', new THREE.CylinderGeometry(0.31, 0.31, 0.075, 20), '#faf1df', 0.5, 0.23);

  // Chunky Beveled Gold Coin (high visibility on mobile like @rotoichoi!)
  part('coin', new THREE.CylinderGeometry(0.36, 0.36, 0.11, 24), '#c89a14', 0.28, 0.14, {
    emissive: '#8a6204',
    emissiveIntensity: 0.28,
    rotX: Math.PI / 2,
    roughness: 0.3,
  });
  part('coin', new THREE.CylinderGeometry(0.29, 0.29, 0.13, 24), '#f7d32e', 0.28, 0.14, {
    emissive: '#e6b212',
    emissiveIntensity: 0.42,
    rotX: Math.PI / 2,
    roughness: 0.22,
  });

  // Classic Textured 3D Orange Basketball with Dark Ribs (scaled cleanly for R15 dribble & jump-shot hands!)
  part('ball', new THREE.SphereGeometry(0.36, 20, 16), '#ea580c', 0.16, 0.3, {
    roughness: 0.52,
  });
  part('ball', new THREE.TorusGeometry(0.362, 0.016, 8, 28), '#1e293b', 0.16, 0.3, {
    roughness: 0.8,
  });
  part('ball', new THREE.TorusGeometry(0.362, 0.016, 8, 28), '#1e293b', 0.16, 0.3, {
    rotX: Math.PI / 2,
    roughness: 0.8,
  });

  // Packed Frosty 3D Snowball (crisp snow silhouette + icy cyan core sheen)
  part('snowball', new THREE.IcosahedronGeometry(0.28, 2), '#f8fafc', 0.14, 0.24, {
    emissive: '#bae6fd',
    emissiveIntensity: 0.22,
    roughness: 0.62,
  });

  // Instant Polaroid Camera (great for photo stories like mimi-one-more-photo!)
  part('camera', new THREE.BoxGeometry(0.74, 0.52, 0.38), '#f8fafc', 0.28, 0.22);
  part('camera', new THREE.BoxGeometry(0.76, 0.12, 0.4), '#ef4444', 0.44, 0.22);
  part('camera', new THREE.CylinderGeometry(0.16, 0.18, 0.16, 18), '#1e293b', 0.27, 0.44, {rotX: Math.PI / 2});
  part('camera', new THREE.BoxGeometry(0.18, 0.12, 0.06), '#fef08a', 0.43, 0.42, {
    emissive: '#fde047',
    emissiveIntensity: 0.8,
  });

  // 3-Scoop Ice Cream Cone
  part('ice_cream', new THREE.ConeGeometry(0.24, 0.72, 16), '#d99b52', 0.12, 0.14, {rotX: Math.PI});
  part('ice_cream', new THREE.SphereGeometry(0.24, 16, 12), '#f9a8d4', 0.54, 0.14);
  part('ice_cream', new THREE.SphereGeometry(0.21, 16, 12), '#78350f', 0.78, 0.14);
  part('ice_cream', new THREE.SphereGeometry(0.18, 16, 12), '#6ee7b7', 0.98, 0.14);

  // Glowing Cyan Gem Shard (Rừng người đá style)
  part('gem', new THREE.OctahedronGeometry(0.32, 0), '#38bdf8', 0.32, 0.2, {
    emissive: '#06b6d4',
    emissiveIntensity: 1.8,
    roughness: 0.18,
  });

  // Flashlight
  part('flashlight', new THREE.CylinderGeometry(0.11, 0.1, 0.78, 14), '#334155', 0.2, 0.22, {rotX: Math.PI / 2});
  part('flashlight', new THREE.CylinderGeometry(0.18, 0.12, 0.2, 14), '#475569', 0.2, 0.62, {rotX: Math.PI / 2});
  part('flashlight', new THREE.CylinderGeometry(0.15, 0.15, 0.04, 14), '#fef9c3', 0.2, 0.72, {
    rotX: Math.PI / 2,
    emissive: '#fef08a',
    emissiveIntensity: 2.2,
  });

  // Envelope / Letter / Photo Print
  part('letter', new THREE.BoxGeometry(0.62, 0.48, 0.04), '#fefce8', 0.28, 0.14);
  part('letter', new THREE.BoxGeometry(0.5, 0.32, 0.05), '#38bdf8', 0.31, 0.145);

  // Golden Trophy
  part('trophy', new THREE.CylinderGeometry(0.28, 0.16, 0.48, 16), '#facc15', 0.42, 0.18, {
    emissive: '#ca8a04',
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  part('trophy', new THREE.CylinderGeometry(0.22, 0.26, 0.18, 16), '#78350f', 0.09, 0.18);

  // Small Handheld Chalkboard / Sign
  part('chalkboard', new THREE.BoxGeometry(0.86, 0.62, 0.07), '#92400e', 0.36, 0.16);
  part('chalkboard', new THREE.BoxGeometry(0.76, 0.52, 0.085), '#1e293b', 0.36, 0.165);

  // Anime Katana (silver-cyan gleaming blade — GoodBloxGoodDream sword duels!)
  part('katana', new THREE.CylinderGeometry(0.065, 0.065, 0.92, 10), '#111827', 0.14, 0.06, {roughness: 0.7});
  part('katana', new THREE.CylinderGeometry(0.22, 0.22, 0.06, 16), '#f59e0b', 0.62, 0.06, {
    emissive: '#b45309',
    emissiveIntensity: 0.35,
    roughness: 0.28,
  });
  part('katana', new THREE.BoxGeometry(0.055, 3.15, 0.14), '#f8fafc', 2.22, 0.06, {
    emissive: '#38bdf8',
    emissiveIntensity: 0.65,
    roughness: 0.14,
  });

  // Crimson Demon/Uchiha Katana (for bosses / villains!)
  part('katana_crimson', new THREE.CylinderGeometry(0.065, 0.065, 0.92, 10), '#0f172a', 0.14, 0.06, {roughness: 0.7});
  part('katana_crimson', new THREE.CylinderGeometry(0.23, 0.23, 0.06, 16), '#dc2626', 0.62, 0.06, {
    emissive: '#991b1b',
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  part('katana_crimson', new THREE.BoxGeometry(0.06, 3.3, 0.15), '#1e1b2e', 2.28, 0.06, {
    emissive: '#ef4444',
    emissiveIntensity: 1.25,
    roughness: 0.16,
  });

  // Classic 3x3 Scrambled Rubik's Cube (6 vibrant sticker faces)
  const rubikTextures = [0, 1, 2, 3, 4, 5].map((s) => makeRubikFaceTexture(s));
  const rubikMats = rubikTextures.map((map) => new THREE.MeshStandardMaterial({map, roughness: 0.32}));
  const rubikMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), rubikMats);
  rubikMesh.name = 'rubik_cube';
  rubikMesh.castShadow = true;
  rubikMesh.visible = false;
  rubikMesh.position.set(0, 0.24, 0.24);
  rubikMesh.rotation.set(0.28, 0.42, 0.14);
  root.add(rubikMesh);

  return {
    root,
    show: (id?: HandProp) => root.children.forEach((c) => (c.visible = c.name === id)),
    dispose: () => {
      root.removeFromParent();
      rubikTextures.forEach((t) => t.dispose());
      root.children.forEach((c) => {
        const m = c as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material.dispose();
      });
    },
  };
}

export function gripWeight(
  current: HandProp | undefined,
  previous: HandProp | undefined,
  elapsed: number,
  duration = 8,
) {
  // Katanas, snowballs, and basketballs swing dynamically with sport/combat clips — never lock the arm stiffly!
  const freeSwing = (p?: HandProp) => p === 'katana' || p === 'katana_crimson' || p === 'snowball' || p === 'ball';
  const holdCur = current && !freeSwing(current);
  const holdPrev = previous && !freeSwing(previous);
  const t = THREE.MathUtils.clamp(elapsed / Math.max(1, duration), 0, 1);
  return THREE.MathUtils.lerp(Number(Boolean(holdPrev)), Number(Boolean(holdCur)), t * t * (3 - 2 * t));
}

/**
 * Repair only Model Factory's coordinate-estimated weights. Weld coincident
 * vertices for connectivity across UV seams without changing the surface.
 * Bone order is the one emitted by ensureClothingSkin.
 */
export function stabilizeGarment(
  pos: ArrayLike<number>,
  indices: ArrayLike<number> | undefined,
  joints: Uint16Array | Uint8Array,
  weights: Float32Array,
  r15: boolean,
  width = 1,
  height = 1,
) {
  const n = pos.length / 3;
  const parent = Int32Array.from({length: n}, (_, i) => i);
  const find = (v: number): number => {
    while (parent[v] !== v) {
      parent[v] = parent[parent[v]];
      v = parent[v];
    }
    return v;
  };
  const weld = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const key = [0, 1, 2].map((k) => Math.round(pos[i * 3 + k] * 10000)).join('/');
    const other = weld.get(key);
    if (other === undefined) weld.set(key, i);
    else parent[i] = other;
  }
  for (let i = 0; i < (indices?.length ?? n); i += 3) {
    const a = find(indices?.[i] ?? i);
    for (let k = 1; k <= 2; k++) parent[find(indices?.[i + k] ?? i + k)] = a;
  }
  const parts = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const id = find(i);
    if (!parts.has(id)) parts.set(id, []);
    parts.get(id)!.push(i);
  }
  // Oversized separate shoulder plates above the neck indicate a hard shell.
  // Keep even the smaller matching plates rigid, including trims and seams.
  let hardShell = false;
  for (let i = 0; i < n; i++) {
    if (Math.abs(pos[3 * i]) > 2.5 * width && pos[3 * i + 1] > 4.2 * height) {
      hardShell = true;
      break;
    }
  }
  const panels = Array.from(parts.values(), (verts) => {
    let left = Infinity,
      right = -Infinity,
      top = -Infinity,
      bottom = Infinity;
    for (const v of verts) {
      const x = pos[v * 3] / width,
        y = pos[v * 3 + 1] / height;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.max(top, y);
      bottom = Math.min(bottom, y);
    }
    return {verts, left, right, top, bottom};
  });
  // A full suit can be exported as one continuous coat/trousers mesh
  // plus separate sleeves. A flared hem must never inherit wrist weights.
  const sleeve = (p: (typeof panels)[number]) =>
    (p.left > 0.75 || p.right < -0.75) && p.top >= 3.25 && p.bottom < 3 && p.bottom > 1.35;
  const sleeves = panels.filter(sleeve);
  const paired = sleeves.some((p) => p.left > 0) && sleeves.some((p) => p.right < 0);
  // Separate trousers often touch at x=0. Determine which leg owns each
  // seam vertex from its incident triangles, without welding the two feet.
  const sideHint = new Float32Array(paired ? n : 0);
  if (paired) {
    for (let i = 0; i < (indices?.length ?? n); i += 3) {
      const a = indices?.[i] ?? i, b = indices?.[i + 1] ?? i + 1, c = indices?.[i + 2] ?? i + 2;
      const x = pos[a * 3] + pos[b * 3] + pos[c * 3];
      sideHint[a] += x;
      sideHint[b] += x;
      sideHint[c] += x;
    }
  }
  const smooth = (x: number) => {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  };
  let repaired = 0;
  for (const panel of panels) {
    const {verts, left, right, top, bottom} = panel;
    const side = left + right > 0;
    const lateral = left > 0.75 || right < -0.75;
    const cuff = paired && lateral && bottom >= 1.65 && top <= 2.65 && Math.abs(left + right) > 2.35;
    const arm = (lateral && (paired || left > 0.8 || right < -0.8) && top > 2.6) || cuff;
    if (paired && left < -0.35 && right > 0.35 && left > -1.86 && right < 1.86 && bottom < 0.85) {
      const coat = top > 3;
      for (const v of verts) {
        const o = v * 4;
        const x = pos[v * 3] / width;
        const y = pos[v * 3 + 1] / height;
        const positive = Math.abs(x) < 0.002 ? sideHint[v] > 0 : x > 0;
        const leg = r15 ? (positive ? 6 : 8) : (positive ? 3 : 4);
        const knee = r15 ? smooth((1.55 - y) / 0.83) : 0;
        const hip = smooth((2.18 - y) / (coat ? 1.66 : 0.6));
        // Fade leg motion into the pelvis near the centre of a shared skirt.
        const follow = hip * (coat ? 1 - smooth((y - 0.35) / 0.6) * (1 - smooth(Math.abs(x) / 0.95)) : 1);
        const chest = r15 ? smooth((y - 2.18) / 0.62) : 0;
        joints[o] = 0;
        joints[o + 1] = r15 ? 1 : 0;
        joints[o + 2] = leg;
        joints[o + 3] = r15 ? leg + 1 : leg;
        weights[o] = 1 - follow - chest;
        weights[o + 1] = chest;
        weights[o + 2] = follow * (1 - knee);
        weights[o + 3] = follow * knee;
      }
      repaired++;
      continue;
    }
    const leg = !arm && (left > -0.18 || right < 0.18) && top < 2.95;
    // A continuous garment across multiple limbs needs the original skin.
    if (!arm && !leg && (left < -1.85 || right > 1.85 || top - bottom > 3.55)) continue;
    const bone = arm
      ? r15
        ? side
          ? 2
          : 4
        : side
          ? 1
          : 2
      : leg
        ? r15
          ? side
            ? 6
            : 8
          : side
            ? 3
            : 4
        : r15 && top > 3
          ? 1
          : 0;
    const bend = !hardShell && r15 && (arm || leg) && right - left < 1.42 && top < 4.5;
    const jointY = arm ? 3.15 : 1.15;
    const transition = arm ? 1.12 : 1.28;
    for (const v of verts) {
      const offset = v * 4;
      const t = bend ? Math.min(1, Math.max(0, 0.5 + (jointY - pos[v * 3 + 1] / height) / transition)) : 0;
      weights.fill(0, offset, offset + 4);
      joints.fill(0, offset, offset + 4);
      joints[offset] = bone;
      weights[offset] = 1 - t;
      if (t) {
        joints[offset + 1] = bone + 1;
        weights[offset + 1] = t;
      }
    }
    repaired++;
  }
  return repaired;
}

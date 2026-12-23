import profiles from './hairFits.json';

type Vec = [number, number, number];
type Part = {positions: number[]; indices: number[]};
type Profile = {y: number; z: number; width: number; height: number; depth: number};
type Fit = {anchor: Vec; scale: Vec; pitch: number; method: string};

// Coordinates are local to Head. The parent already carries the body slider scale.
export function fitHair(input: {
  id: string;
  slot: string;
  parts: Part[];
  center: Vec;
  yaw: number;
  unit: number;
  size: Vec;
  head: Vec;
  top: number;
  attachment?: Vec;
}): Fit | undefined {
  const {id, slot, parts, center, yaw, unit, size, head, top, attachment} = input;
  const [w, h, d] = head.map((x) => x / 1.2);
  const profile: Profile | undefined = Object.hasOwn(profiles, id)
    ? profiles[id as keyof typeof profiles]
    : undefined;
  if (slot !== 'hair' && !(slot === 'hat' && profile)) return;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  // Optional HairAttachment in the source OBJ coordinate system, before recentering.
  if (attachment?.length === 3 && attachment.every(Number.isFinite)) {
    const x = (attachment[0] - center[0]) * unit,
      z = (attachment[2] - center[2]) * unit;
    return {
      anchor: [-(x * c + z * s) * w, top - (attachment[1] - center[1]) * unit * h, (x * s - z * c) * d],
      scale: [w, h, d],
      pitch: 0,
      method: 'attachment',
    };
  }
  if (profile) {
    return {
      anchor: [0, top + (profile.y - 1.10121) * h, profile.z * d],
      scale: [profile.width * w, profile.height * h, profile.depth * d],
      pitch: id === '607702162' ? 0.21 : 0,
      method: 'catalog',
    };
  }
  // Sample the crown, ignoring the tips of long hair, bangs and ponytails.
  // Never shrink native 1:1 Roblox hair below 1.0 — spiky/long anime hair has wide tips
  // while its inner skull cap is already sized for a 1.2-stud head.
  const width = Math.abs(c) * size[0] + Math.abs(s) * size[2];
  const scale = Math.max(1.0, Math.min(1.22, 1.38 / Math.max(0.001, width * unit)));
  const factor = unit * scale;
  const heights: number[] = [];
  for (const x of [-0.25, 0, 0.25])
    for (const z of [-0.24, 0, 0.24]) {
      const px = center[0] + (x * c - z * s) / factor,
        pz = center[2] + (x * s + z * c) / factor;
      let roof = -Infinity;
      for (const {positions: p, indices} of parts)
        for (let k = 0; k < indices.length; k += 3) {
          const a = indices[k] * 3,
            b = indices[k + 1] * 3,
            t = indices[k + 2] * 3;
          const bx = p[b] - p[a],
            bz = p[b + 2] - p[a + 2],
            tx = p[t] - p[a],
            tz = p[t + 2] - p[a + 2];
          const det = bx * tz - bz * tx;
          if (Math.abs(det) < 1e-10) continue;
          const u = ((px - p[a]) * tz - (pz - p[a + 2]) * tx) / det;
          const v = (bx * (pz - p[a + 2]) - bz * (px - p[a])) / det;
          if (u >= 0 && v >= 0 && u + v <= 1)
            roof = Math.max(roof, p[a + 1] + u * (p[b + 1] - p[a + 1]) + v * (p[t + 1] - p[a + 1]));
        }
      if (Number.isFinite(roof)) heights.push((roof - center[1]) * factor);
    }
  heights.sort((a, b) => a - b);
  const maxHalfH = size[1] * factor * 0.5;
  const rawCrown = heights[Math.floor(heights.length / 2)] ?? maxHalfH;
  const crown = Math.max(0, Math.min(maxHalfH, rawCrown));
  const rise = Math.min(0.39, Math.max(0.21, size[1] * factor * 0.18));
  return {
    anchor: [0, top + (rise - crown) * h, -0.04 * d],
    scale: [w * scale, h * scale, d * scale],
    pitch: 0,
    method: 'geometry',
  };
}

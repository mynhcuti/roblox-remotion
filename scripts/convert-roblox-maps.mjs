import fs from 'node:fs';
import path from 'node:path';

const MAP_DIR = path.resolve('map');
const OUT_ROOT = path.resolve('public/assets/maps');

// Roblox BrickColor ID -> RGB [0..255] fallback table (most common Roblox colors)
const BRICK_COLORS = {
  1: [242, 243, 243], 5: [215, 197, 154], 9: [232, 186, 200], 11: [128, 187, 219],
  18: [204, 142, 105], 21: [196, 40, 28], 23: [13, 105, 172], 24: [245, 205, 48],
  26: [27, 42, 53], 28: [40, 127, 71], 37: [75, 151, 75], 38: [160, 95, 53],
  45: [180, 210, 228], 101: [218, 134, 122], 102: [110, 153, 202], 104: [107, 50, 124],
  105: [226, 155, 64], 106: [218, 133, 65], 119: [164, 189, 71], 135: [116, 134, 157],
  141: [39, 70, 45], 151: [120, 144, 130], 192: [105, 64, 40], 194: [163, 162, 165],
  199: [99, 95, 98], 208: [229, 228, 223], 217: [124, 92, 70], 226: [253, 234, 141],
  301: [80, 109, 84], 308: [61, 21, 133], 317: [124, 156, 107], 1001: [248, 248, 248],
  1002: [205, 205, 205], 1003: [17, 17, 17], 1004: [255, 0, 0], 1009: [255, 255, 0],
  1010: [0, 0, 255], 1011: [0, 32, 96], 1019: [0, 255, 255], 1020: [0, 255, 0],
};

// Roblox canonical rotation matrices (orientId 0..35, stored as 1-indexed id in binary CFrame)
const AXIS_VECS = [
  [1, 0, 0], [0, 1, 0], [0, 0, 1],
  [-1, 0, 0], [0, -1, 0], [0, 0, -1],
];
const SPECIAL_ROTATIONS = [];
for (let i = 0; i < 6; i++) {
  for (let j = 0; j < 6; j++) {
    const a = AXIS_VECS[i];
    const b = AXIS_VECS[j];
    const c = [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    // Column-major in Roblox CFrame: R00,R01,R02, R10,R11,R12, R20,R21,R22
    SPECIAL_ROTATIONS.push([
      a[0], b[0], c[0],
      a[1], b[1], c[1],
      a[2], b[2], c[2],
    ]);
  }
}

/** Pure JS LZ4 block decompressor (handles Roblox binary RBXM/RBXL chunks) */
function lz4Decompress(src, uncompressedSize) {
  const dst = Buffer.alloc(uncompressedSize);
  let sp = 0;
  let dp = 0;
  const srcLen = src.length;
  while (sp < srcLen) {
    const token = src[sp++];
    let litLen = token >>> 4;
    if (litLen === 15) {
      let b;
      do {
        b = src[sp++];
        litLen += b;
      } while (b === 255);
    }
    if (litLen > 0) {
      src.copy(dst, dp, sp, sp + litLen);
      sp += litLen;
      dp += litLen;
    }
    if (sp >= srcLen) break;
    const offset = src[sp] | (src[sp + 1] << 8);
    sp += 2;
    let matchLen = (token & 0x0f) + 4;
    if ((token & 0x0f) === 15) {
      let b;
      do {
        b = src[sp++];
        matchLen += b;
      } while (b === 255);
    }
    let mp = dp - offset;
    for (let i = 0; i < matchLen; i++) {
      dst[dp++] = dst[mp++];
    }
  }
  return dst;
}

function unInterleaveInt32(buf, off, count) {
  const out = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const u =
      ((buf[off + i] << 24) >>> 0) |
      (buf[off + count + i] << 16) |
      (buf[off + count * 2 + i] << 8) |
      buf[off + count * 3 + i];
    // Roblox zigzag decode
    out[i] = (u >>> 1) ^ -(u & 1);
  }
  return out;
}

function unInterleaveRobloxFloat(buf, off, count) {
  const tmp = Buffer.allocUnsafe(4);
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const r =
      ((buf[off + i] << 24) >>> 0) |
      (buf[off + count + i] << 16) |
      (buf[off + count * 2 + i] << 8) |
      buf[off + count * 3 + i];
    // Roblox float encoding rotates sign bit to LSB -> rotate right by 1 to restore IEEE754
    const ieee = ((r >>> 1) | ((r & 1) << 31)) >>> 0;
    tmp.writeUInt32BE(ieee, 0);
    out[i] = tmp.readFloatBE(0);
  }
  return out;
}

const PART_CLASSES = new Set([
  'Part', 'WedgePart', 'CornerWedgePart', 'TrussPart', 'Seat',
  'VehicleSeat', 'SpawnLocation', 'MeshPart', 'UnionOperation',
]);

/** Parse Roblox Binary (.rbxl / .rbxm) into extracted 3D part descriptors */
function parseBinaryRoblox(filePath) {
  const buf = fs.readFileSync(filePath);
  if (!buf.subarray(0, 8).equals(Buffer.from('<roblox!'))) {
    throw new Error('Not a binary Roblox file: ' + filePath);
  }
  const classCount = buf.readUInt32LE(16);
  const instCount = buf.readUInt32LE(20);
  let pos = 32;

  const classes = new Map(); // classId -> { className, ids[] }
  const instances = new Map(); // referentId -> { className, props: {} }
  const spawns = [];

  while (pos + 16 <= buf.length) {
    const name = buf.subarray(pos, pos + 4).toString('ascii');
    const compLen = buf.readUInt32LE(pos + 4);
    const uncompLen = buf.readUInt32LE(pos + 8);
    pos += 16;
    const raw = compLen === 0 ? buf.subarray(pos, pos + uncompLen) : buf.subarray(pos, pos + compLen);
    pos += compLen === 0 ? uncompLen : compLen;

    if (name === 'END\0') break;
    if (name !== 'INST' && name !== 'PROP') continue;

    const data = compLen === 0 ? raw : lz4Decompress(raw, uncompLen);

    if (name === 'INST') {
      let p = 0;
      const classId = data.readUInt32LE(p); p += 4;
      const nameLen = data.readUInt32LE(p); p += 4;
      const className = data.subarray(p, p + nameLen).toString('utf8'); p += nameLen;
      const hasService = data[p++];
      const count = data.readUInt32LE(p); p += 4;
      const deltas = unInterleaveInt32(data, p, count);
      const ids = new Int32Array(count);
      let acc = 0;
      for (let i = 0; i < count; i++) {
        acc += deltas[i];
        ids[i] = acc;
        if (PART_CLASSES.has(className)) {
          instances.set(acc, { className, props: {} });
        }
      }
      classes.set(classId, { className, ids });
    } else if (name === 'PROP') {
      let p = 0;
      const classId = data.readUInt32LE(p); p += 4;
      const cls = classes.get(classId);
      if (!cls || !PART_CLASSES.has(cls.className)) continue;

      const propNameLen = data.readUInt32LE(p); p += 4;
      const propName = data.subarray(p, p + propNameLen).toString('utf8'); p += propNameLen;
      const typeId = data[p++];
      const n = cls.ids.length;

      // Only decode the visual geometry properties we actually need!
      const wanted =
        propName === 'CFrame' || propName === 'size' || propName === 'Size' ||
        propName === 'Color3uint8' || propName === 'Color' || propName === 'BrickColor' ||
        propName === 'Transparency' || propName === 'shape' || propName === 'Shape' ||
        propName === 'Material' || propName === 'Name';
      if (!wanted) continue;

      if (typeId === 0x01 && propName === 'Name') {
        for (let i = 0; i < n; i++) {
          const sl = data.readUInt32LE(p); p += 4;
          const s = data.subarray(p, p + sl).toString('utf8'); p += sl;
          instances.get(cls.ids[i]).props.Name = s;
        }
      } else if (typeId === 0x03 || typeId === 0x12) {
        // Int32 / Enum (shape, Material)
        const vals = typeId === 0x12
          ? (() => {
              const out = new Uint32Array(n);
              for (let i = 0; i < n; i++) {
                out[i] = ((data[p + i] << 24) >>> 0) | (data[p + n + i] << 16) | (data[p + n * 2 + i] << 8) | data[p + n * 3 + i];
              }
              return out;
            })()
          : unInterleaveInt32(data, p, n);
        for (let i = 0; i < n; i++) instances.get(cls.ids[i]).props[propName] = vals[i];
      } else if (typeId === 0x04) {
        // Float32 (Transparency)
        const vals = unInterleaveRobloxFloat(data, p, n);
        for (let i = 0; i < n; i++) instances.get(cls.ids[i]).props[propName] = vals[i];
      } else if (typeId === 0x0b) {
        // BrickColor (interleaved uint32)
        for (let i = 0; i < n; i++) {
          const bc = ((data[p + i] << 24) >>> 0) | (data[p + n + i] << 16) | (data[p + n * 2 + i] << 8) | data[p + n * 3 + i];
          instances.get(cls.ids[i]).props.BrickColor = bc;
        }
      } else if (typeId === 0x0c) {
        // Color3 (3 interleaved float arrays)
        const rs = unInterleaveRobloxFloat(data, p, n);
        const gs = unInterleaveRobloxFloat(data, p + n * 4, n);
        const bs = unInterleaveRobloxFloat(data, p + n * 8, n);
        for (let i = 0; i < n; i++) {
          instances.get(cls.ids[i]).props.ColorRGB = [
            Math.max(0, Math.min(255, Math.round(rs[i] * 255))),
            Math.max(0, Math.min(255, Math.round(gs[i] * 255))),
            Math.max(0, Math.min(255, Math.round(bs[i] * 255))),
          ];
        }
      } else if (typeId === 0x1a) {
        // Color3uint8 (R array, G array, B array)
        for (let i = 0; i < n; i++) {
          instances.get(cls.ids[i]).props.ColorRGB = [data[p + i], data[p + n + i], data[p + n * 2 + i]];
        }
      } else if (typeId === 0x0e) {
        // Vector3 (size)
        const xs = unInterleaveRobloxFloat(data, p, n);
        const ys = unInterleaveRobloxFloat(data, p + n * 4, n);
        const zs = unInterleaveRobloxFloat(data, p + n * 8, n);
        for (let i = 0; i < n; i++) {
          instances.get(cls.ids[i]).props.size = [xs[i], ys[i], zs[i]];
        }
      } else if (typeId === 0x10) {
        // CFrame: per-instance orientation byte (+ 9 LE floats if orient == 0), then interleaved X, Y, Z positions
        const rots = new Array(n);
        for (let i = 0; i < n; i++) {
          const orient = data[p++];
          if (orient > 0) {
            rots[i] = SPECIAL_ROTATIONS[orient - 1] || SPECIAL_ROTATIONS[1];
          } else {
            const m = new Array(9);
            for (let k = 0; k < 9; k++) {
              m[k] = data.readFloatLE(p);
              p += 4;
            }
            rots[i] = m;
          }
        }
        const xs = unInterleaveRobloxFloat(data, p, n);
        const ys = unInterleaveRobloxFloat(data, p + n * 4, n);
        const zs = unInterleaveRobloxFloat(data, p + n * 8, n);
        for (let i = 0; i < n; i++) {
          instances.get(cls.ids[i]).props.CFrame = { pos: [xs[i], ys[i], zs[i]], rot: rots[i] };
        }
      }
    }
  }

  const parts = [];
  for (const inst of instances.values()) {
    const pr = inst.props;
    if (!pr.CFrame || !pr.size) continue;
    const transp = pr.Transparency ?? 0;
    if (transp >= 0.92) continue;
    const [sx, sy, sz] = pr.size;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sz) || sx <= 0.01 || sy <= 0.01 || sz <= 0.01) continue;
    const [px, py, pz] = pr.CFrame.pos;
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) continue;
    if (Math.abs(px) > 50000 || Math.abs(py) > 50000 || Math.abs(pz) > 50000) continue;

    let rgb = pr.ColorRGB;
    if (!rgb && pr.BrickColor != null && BRICK_COLORS[pr.BrickColor]) {
      rgb = BRICK_COLORS[pr.BrickColor];
    }
    if (!rgb) rgb = [163, 162, 165];

    if (inst.className === 'SpawnLocation') {
      spawns.push([px, py + sy * 0.5, pz]);
    }
    parts.push({
      className: inst.className,
      name: pr.Name || '',
      pos: pr.CFrame.pos,
      rot: pr.CFrame.rot,
      size: pr.size,
      rgb,
      transparency: transp,
      shape: pr.shape ?? pr.Shape ?? 1, // 0=Ball, 1=Block, 2=Cylinder
      material: pr.Material ?? 256, // 288=Neon, 1568=Glass, 1088=Metal
    });
  }
  return { parts, spawns, totalInstances: instCount, classCount };
}

/** Fast streaming-style XML parser for large .rbxlx files (e.g. 62MB City Of Japan) */
function parseXmlRoblox(filePath) {
  const xml = fs.readFileSync(filePath, 'utf8');
  const parts = [];
  const spawns = [];

  const itemRe = /<Item\s+class="([^"]+)"[^>]*>\s*<Properties>([\s\S]*?)<\/Properties>/g;
  const tagVal = (block, tag, name) => {
    const re = new RegExp(`<${tag}\\s+name="${name}"[^>]*>([\\s\\S]*?)<\\/${tag}>`);
    const m = block.match(re);
    return m ? m[1] : null;
  };
  const numTag = (sub, t) => {
    const m = sub.match(new RegExp(`<${t}>([^<]+)<\\/${t}>`));
    return m ? parseFloat(m[1]) : 0;
  };

  let m;
  while ((m = itemRe.exec(xml)) !== null) {
    const className = m[1];
    if (!PART_CLASSES.has(className)) continue;
    const propsBlock = m[2];

    const transpStr = tagVal(propsBlock, 'float', 'Transparency');
    const transparency = transpStr ? parseFloat(transpStr) : 0;
    if (transparency >= 0.92) continue;

    const cfBlock = tagVal(propsBlock, 'CoordinateFrame', 'CFrame');
    const sizeBlock = tagVal(propsBlock, 'Vector3', 'size') || tagVal(propsBlock, 'Vector3', 'Size');
    if (!cfBlock || !sizeBlock) continue;

    const pos = [numTag(cfBlock, 'X'), numTag(cfBlock, 'Y'), numTag(cfBlock, 'Z')];
    const rot = [
      numTag(cfBlock, 'R00'), numTag(cfBlock, 'R01'), numTag(cfBlock, 'R02'),
      numTag(cfBlock, 'R10'), numTag(cfBlock, 'R11'), numTag(cfBlock, 'R12'),
      numTag(cfBlock, 'R20'), numTag(cfBlock, 'R21'), numTag(cfBlock, 'R22'),
    ];
    const size = [numTag(sizeBlock, 'X'), numTag(sizeBlock, 'Y'), numTag(sizeBlock, 'Z')];
    if (size[0] <= 0.01 || size[1] <= 0.01 || size[2] <= 0.01) continue;
    if (!Number.isFinite(pos[0]) || Math.abs(pos[0]) > 50000) continue;

    let rgb = [163, 162, 165];
    const c3u = tagVal(propsBlock, 'Color3uint8', 'Color3uint8');
    const c3 = tagVal(propsBlock, 'Color3', 'Color');
    if (c3u) {
      const v = parseInt(c3u, 10) >>> 0;
      rgb = [(v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    } else if (c3) {
      rgb = [
        Math.round(numTag(c3, 'R') * 255),
        Math.round(numTag(c3, 'G') * 255),
        Math.round(numTag(c3, 'B') * 255),
      ];
    } else {
      const bc = tagVal(propsBlock, 'int', 'BrickColor');
      if (bc && BRICK_COLORS[parseInt(bc, 10)]) rgb = BRICK_COLORS[parseInt(bc, 10)];
    }

    const shapeStr = tagVal(propsBlock, 'token', 'shape') || tagVal(propsBlock, 'token', 'Shape');
    const matStr = tagVal(propsBlock, 'token', 'Material');
    const nameStr = tagVal(propsBlock, 'string', 'Name') || '';

    if (className === 'SpawnLocation') {
      spawns.push([pos[0], pos[1] + size[1] * 0.5, pos[2]]);
    }
    parts.push({
      className,
      name: nameStr,
      pos,
      rot,
      size,
      rgb,
      transparency,
      shape: shapeStr ? parseInt(shapeStr, 10) : 1,
      material: matStr ? parseInt(matStr, 10) : 256,
    });
  }
  return { parts, spawns, totalInstances: parts.length, classCount: PART_CLASSES.size };
}

/** Find hero playable center & ground Y so characters stand naturally at (0, 0, 0) */
function selectPlayableStage(parts, spawns, maxParts = 4500, stageRadius = 115) {
  let cx = 0, cy = 0, cz = 0;

  if (spawns.length > 0) {
    // Use first SpawnLocation as exact hero stage origin!
    [cx, cy, cz] = spawns[0];
  } else {
    // Spatial 2D grid density peak (20x20 stud cells) to locate the richest street/interior area
    const cells = new Map();
    for (const p of parts) {
      // Skip huge baseplates when searching for architectural focal area
      if (p.size[0] > 400 || p.size[2] > 400) continue;
      const gx = Math.floor(p.pos[0] / 24);
      const gz = Math.floor(p.pos[2] / 24);
      const k = `${gx},${gz}`;
      const c = cells.get(k) || { count: 0, sx: 0, sy: 0, sz: 0 };
      c.count++;
      c.sx += p.pos[0];
      c.sy += p.pos[1];
      c.sz += p.pos[2];
      cells.set(k, c);
    }
    let best = null;
    for (const c of cells.values()) {
      if (!best || c.count > best.count) best = c;
    }
    if (best && best.count > 0) {
      cx = best.sx / best.count;
      cz = best.sz / best.count;
    }
    const bestMedianY = best && best.count > 0 ? best.sy / best.count : 0;
    // Find dominant walkable floor Y near (cx, cz) AND near the cluster's elevation (ignores stray low baseplates)
    const floorCandidates = [];
    for (const p of parts) {
      const dx = Math.abs(p.pos[0] - cx);
      const dz = Math.abs(p.pos[2] - cz);
      const halfX = p.size[0] * 0.5 + 18;
      const halfZ = p.size[2] * 0.5 + 18;
      const topY = p.pos[1] + p.size[1] * 0.5;
      if (
        dx <= halfX &&
        dz <= halfZ &&
        Math.abs(topY - bestMedianY) <= 18 &&
        p.size[0] >= 6 &&
        p.size[2] >= 6 &&
        p.size[1] <= 8
      ) {
        floorCandidates.push({ topY, area: p.size[0] * p.size[2] });
      }
    }
    if (floorCandidates.length > 0) {
      floorCandidates.sort((a, b) => b.area - a.area);
      const topSlabs = floorCandidates.slice(0, Math.min(8, floorCandidates.length));
      topSlabs.sort((a, b) => a.topY - b.topY);
      cy = topSlabs[0].topY;
    } else if (best) {
      const ys = parts.filter((p) => Math.hypot(p.pos[0] - cx, p.pos[2] - cz) < 40).map((p) => p.pos[1] - p.size[1] * 0.5);
      ys.sort((a, b) => a - b);
      cy = ys[Math.floor(ys.length * 0.12)] ?? 0;
    }

    // Refine (cx, cy, cz) onto an OPEN unobstructed walkable surface (clear 6-stud headroom & +Z camera sightline)
    const nearby = parts.filter((p) => Math.hypot(p.pos[0] - cx, p.pos[2] - cz) <= 75);
    const isBlocked = (x, yMin, yMax, z, rad) => {
      for (const p of nearby) {
        if (p.transparency >= 0.5) continue;
        const hx = p.size[0] * 0.5 + rad;
        const hy = p.size[1] * 0.5;
        const hz = p.size[2] * 0.5 + rad;
        if (
          Math.abs(x - p.pos[0]) < hx &&
          Math.abs(z - p.pos[2]) < hz &&
          p.pos[1] + hy > yMin &&
          p.pos[1] - hy < yMax
        ) {
          return true;
        }
      }
      return false;
    };

    let bestSpot = null;
    for (let gx = -24; gx <= 24; gx += 4) {
      for (let gz = -24; gz <= 24; gz += 4) {
        const tx = cx + gx;
        const tz = cz + gz;
        // Find highest walkable surface topY near expected elevation
        let floorY = null;
        for (const p of nearby) {
          if (p.size[0] < 3 || p.size[2] < 3 || p.size[1] > 12) continue;
          if (Math.abs(tx - p.pos[0]) <= p.size[0] * 0.5 && Math.abs(tz - p.pos[2]) <= p.size[2] * 0.5) {
            const topY = p.pos[1] + p.size[1] * 0.5;
            if (Math.abs(topY - cy) <= 22 && (floorY === null || topY > floorY)) {
              floorY = topY;
            }
          }
        }
        if (floorY === null) continue;
        // Require clear actor standing volume + clear +Z camera corridor
        if (isBlocked(tx, floorY + 0.35, floorY + 5.6, tz, 1.5)) continue;
        if (isBlocked(tx, floorY + 2.5, floorY + 6.5, tz + 6, 1.2)) continue;
        const distFromCenter = Math.hypot(gx, gz);
        if (!bestSpot || distFromCenter < bestSpot.dist) {
          bestSpot = { x: tx, y: floorY, z: tz, dist: distFromCenter };
        }
      }
    }
    if (bestSpot) {
      cx = bestSpot.x;
      cy = bestSpot.y;
      cz = bestSpot.z;
    }
  }

  // Filter parts inside stage radius (or large ground slabs overlapping the stage)
  let kept = [];
  for (const p of parts) {
    const dx = p.pos[0] - cx;
    const dy = p.pos[1] - cy;
    const dz = p.pos[2] - cz;
    const dist = Math.hypot(dx, dz);
    const maxDim = Math.max(p.size[0], p.size[2]);
    const isOverlappingGround = maxDim > 40 && Math.abs(dx) < p.size[0] * 0.5 + stageRadius && Math.abs(dz) < p.size[2] * 0.5 + stageRadius;
    if ((dist <= stageRadius || isOverlappingGround) && dy >= -35 && dy <= 140) {
      const vol = p.size[0] * p.size[1] * p.size[2];
      // Priority score: closer + bigger structural elements win if we need to cap part count
      const score = Math.log10(vol + 1.2) * 2.5 - dist / 45;
      kept.push({ ...p, shiftedPos: [dx, dy, dz], score });
    }
  }

  if (kept.length > maxParts) {
    kept.sort((a, b) => b.score - a.score);
    kept = kept.slice(0, maxParts);
  }
  return { kept, origin: [cx, cy, cz] };
}

// --- Primitive Geometry Builders (Box, Wedge, Cylinder) ---
const BOX_FACES = [
  { n: [1, 0, 0], v: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]] },
  { n: [-1, 0, 0], v: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]] },
  { n: [0, 1, 0], v: [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]] },
  { n: [0, -1, 0], v: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]] },
  { n: [0, 0, 1], v: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]] },
  { n: [0, 0, -1], v: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]] },
];

function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function appendBox(bucket, pos, rot, size, rgb) {
  const [px, py, pz] = pos;
  const [sx, sy, sz] = size;
  const r = srgbToLinear(rgb[0]);
  const g = srgbToLinear(rgb[1]);
  const b = srgbToLinear(rgb[2]);

  for (const f of BOX_FACES) {
    const base = bucket.pos.length / 3;
    const nx = rot[0] * f.n[0] + rot[1] * f.n[1] + rot[2] * f.n[2];
    const ny = rot[3] * f.n[0] + rot[4] * f.n[1] + rot[5] * f.n[2];
    const nz = rot[6] * f.n[0] + rot[7] * f.n[1] + rot[8] * f.n[2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    const fnx = nx / nl, fny = ny / nl, fnz = nz / nl;

    for (const vert of f.v) {
      const lx = vert[0] * sx;
      const ly = vert[1] * sy;
      const lz = vert[2] * sz;
      bucket.pos.push(
        px + rot[0] * lx + rot[1] * ly + rot[2] * lz,
        py + rot[3] * lx + rot[4] * ly + rot[5] * lz,
        pz + rot[6] * lx + rot[7] * ly + rot[8] * lz,
      );
      bucket.norm.push(fnx, fny, fnz);
      bucket.col.push(r, g, b);
    }
    bucket.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function appendWedge(bucket, pos, rot, size, rgb) {
  const [px, py, pz] = pos;
  const [sx, sy, sz] = size;
  const r = srgbToLinear(rgb[0]);
  const g = srgbToLinear(rgb[1]);
  const b = srgbToLinear(rgb[2]);
  const tx = (v) => [
    px + rot[0] * (v[0] * sx) + rot[1] * (v[1] * sy) + rot[2] * (v[2] * sz),
    py + rot[3] * (v[0] * sx) + rot[4] * (v[1] * sy) + rot[5] * (v[2] * sz),
    pz + rot[6] * (v[0] * sx) + rot[7] * (v[1] * sy) + rot[8] * (v[2] * sz),
  ];
  const pushTri = (a, bV, c) => {
    const p0 = tx(a), p1 = tx(bV), p2 = tx(c);
    const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1];
    let ny = e1[2] * e2[0] - e1[0] * e2[2];
    let nz = e1[0] * e2[1] - e1[1] * e2[0];
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const base = bucket.pos.length / 3;
    for (const p of [p0, p1, p2]) {
      bucket.pos.push(p[0], p[1], p[2]);
      bucket.norm.push(nx, ny, nz);
      bucket.col.push(r, g, b);
    }
    bucket.idx.push(base, base + 1, base + 2);
  };
  const v0 = [-0.5, -0.5, -0.5], v1 = [0.5, -0.5, -0.5], v2 = [0.5, -0.5, 0.5], v3 = [-0.5, -0.5, 0.5];
  const v4 = [-0.5, 0.5, 0.5], v5 = [0.5, 0.5, 0.5];
  // Bottom
  pushTri(v0, v1, v2); pushTri(v0, v2, v3);
  // Back (+Z)
  pushTri(v3, v2, v5); pushTri(v3, v5, v4);
  // Slope
  pushTri(v0, v4, v5); pushTri(v0, v5, v1);
  // Sides
  pushTri(v0, v3, v4);
  pushTri(v1, v5, v2);
}

/** Build a clean, fast multi-material GLB 2.0 binary from vertex-colored mesh buckets */
function buildMapGlb(parts) {
  const buckets = {
    matte: { name: 'Matte', pos: [], norm: [], col: [], idx: [], mat: { name: 'Matte', pbrMetallicRoughness: { metallicFactor: 0.05, roughnessFactor: 0.82 } } },
    metal: { name: 'Metal', pos: [], norm: [], col: [], idx: [], mat: { name: 'Metal', pbrMetallicRoughness: { metallicFactor: 0.65, roughnessFactor: 0.34 } } },
    neon: { name: 'Neon', pos: [], norm: [], col: [], idx: [], mat: { name: 'Neon', pbrMetallicRoughness: { metallicFactor: 0.0, roughnessFactor: 0.25 }, emissiveFactor: [0.85, 0.85, 0.85] } },
    glass: { name: 'Glass', pos: [], norm: [], col: [], idx: [], mat: { name: 'Glass', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 0.42], metallicFactor: 0.1, roughnessFactor: 0.14 }, alphaMode: 'BLEND', doubleSided: true } },
  };

  for (const p of parts) {
    const isNeon = p.material === 288;
    const isGlass = p.transparency >= 0.25 || p.material === 1568;
    const isMetal = p.material === 1088 || p.material === 1040 || p.material === 1056;
    const target = isNeon ? buckets.neon : isGlass ? buckets.glass : isMetal ? buckets.metal : buckets.matte;
    if (p.className === 'WedgePart') {
      appendWedge(target, p.shiftedPos, p.rot, p.size, p.rgb);
    } else {
      appendBox(target, p.shiftedPos, p.rot, p.size, p.rgb);
    }
  }

  const active = Object.values(buckets).filter((b) => b.idx.length > 0);
  const binChunks = [];
  let byteOffset = 0;
  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const primitives = [];

  const pushBuf = (typedArr, target) => {
    const raw = Buffer.from(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
    const pad = (4 - (raw.length % 4)) % 4;
    const padded = pad ? Buffer.concat([raw, Buffer.alloc(pad)]) : raw;
    const bvIdx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: raw.length, ...(target ? { target } : {}) });
    binChunks.push(padded);
    byteOffset += padded.length;
    return bvIdx;
  };

  for (const b of active) {
    const posArr = new Float32Array(b.pos);
    const normArr = new Float32Array(b.norm);
    const colArr = new Float32Array(b.col);
    const idxArr = new Uint32Array(b.idx);

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < posArr.length; i += 3) {
      if (posArr[i] < min[0]) min[0] = posArr[i];
      if (posArr[i + 1] < min[1]) min[1] = posArr[i + 1];
      if (posArr[i + 2] < min[2]) min[2] = posArr[i + 2];
      if (posArr[i] > max[0]) max[0] = posArr[i];
      if (posArr[i + 1] > max[1]) max[1] = posArr[i + 1];
      if (posArr[i + 2] > max[2]) max[2] = posArr[i + 2];
    }

    const bvPos = pushBuf(posArr, 34962);
    const bvNorm = pushBuf(normArr, 34962);
    const bvCol = pushBuf(colArr, 34962);
    const bvIdx = pushBuf(idxArr, 34963);

    const aPos = accessors.length;
    accessors.push({ bufferView: bvPos, componentType: 5126, count: posArr.length / 3, type: 'VEC3', min, max });
    const aNorm = accessors.length;
    accessors.push({ bufferView: bvNorm, componentType: 5126, count: normArr.length / 3, type: 'VEC3' });
    const aCol = accessors.length;
    accessors.push({ bufferView: bvCol, componentType: 5126, count: colArr.length / 3, type: 'VEC3' });
    const aIdx = accessors.length;
    accessors.push({ bufferView: bvIdx, componentType: 5125, count: idxArr.length, type: 'SCALAR' });

    const matIdx = materials.length;
    materials.push(b.mat);
    primitives.push({
      attributes: { POSITION: aPos, NORMAL: aNorm, COLOR_0: aCol },
      indices: aIdx,
      material: matIdx,
    });
  }

  const binBuf = Buffer.concat(binChunks);
  const gltf = {
    asset: { version: '2.0', generator: 'roblox-remotion-map-converter' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'RobloxMapStage' }],
    meshes: [{ name: 'RobloxMapStage', primitives }],
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuf.length }],
  };

  let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.from(' '.repeat(jPad))]);

  const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // glTF
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonHdr = Buffer.alloc(8);
  jsonHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonHdr.writeUInt32LE(0x4e4f534a, 4); // JSON

  const binHdr = Buffer.alloc(8);
  binHdr.writeUInt32LE(binBuf.length, 0);
  binHdr.writeUInt32LE(0x004e4942, 4); // BIN

  return Buffer.concat([header, jsonHdr, jsonBuf, binHdr, binBuf]);
}

function slugify(name) {
  return name.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function defaultSkyFor(slug) {
  if (slug.includes('japan')) return 'sunset';
  if (slug.includes('jungle')) return 'mist_dusk';
  if (slug.includes('apartment')) return 'night';
  return 'day';
}

function main() {
  if (!fs.existsSync(MAP_DIR)) {
    console.error('No map/ directory found.');
    process.exit(1);
  }
  fs.mkdirSync(OUT_ROOT, { recursive: true });
  const files = fs.readdirSync(MAP_DIR).filter((f) => /\.(rbxl|rbxlx|rbxm)$/i.test(f));
  const catalog = [];

  for (const file of files) {
    const fullPath = path.join(MAP_DIR, file);
    const slug = slugify(file);
    const label = file.replace(/\.[^.]+$/, '');
    console.log(`\nConverting ${file} -> map:${slug} ...`);
    const t0 = Date.now();
    const parsed = file.toLowerCase().endsWith('.rbxlx')
      ? parseXmlRoblox(fullPath)
      : parseBinaryRoblox(fullPath);

    console.log(`  Parsed ${parsed.parts.length} visible parts (${parsed.spawns.length} spawns) in ${Date.now() - t0}ms`);
    const { kept, origin } = selectPlayableStage(parsed.parts, parsed.spawns, 5500, 165);
    const glb = buildMapGlb(kept);

    const outDir = path.join(OUT_ROOT, slug);
    fs.mkdirSync(outDir, { recursive: true });
    const outFile = path.join(outDir, 'map.glb');
    fs.writeFileSync(outFile, glb);

    const entry = {
      id: `map:${slug}`,
      slug,
      name: label,
      sourceFile: `map/${file}`,
      glbPath: `assets/maps/${slug}/map.glb`,
      skyMode: defaultSkyFor(slug),
      totalParts: parsed.parts.length,
      stageParts: kept.length,
      origin: origin.map((n) => Number(n.toFixed(2))),
      glbSizeKb: Number((glb.length / 1024).toFixed(1)),
    };
    catalog.push(entry);
    console.log(`  Saved ${entry.glbPath} (${entry.glbSizeKb} KB, ${entry.stageParts} stage parts, origin=${JSON.stringify(entry.origin)})`);
  }

  fs.writeFileSync(path.join(OUT_ROOT, 'catalog.json'), JSON.stringify({ maps: catalog }, null, 2), 'utf8');
  console.log(`\nDone! Exported ${catalog.length} maps to public/assets/maps/catalog.json`);
}

main();

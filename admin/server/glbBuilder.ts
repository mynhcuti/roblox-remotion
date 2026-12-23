import {fitHair} from './hairFit';
import {stabilizeGarment} from '../../src/animation/garment';
import zlib from 'node:zlib';

/**
 * Pure TypeScript Roblox Mesh (v1.00-v4.00) parser + standalone glTF 2.0 (.glb) builder.
 * Generates valid, self-contained .glb files for:
 *  - Public Roblox 3D Items (mesh + embedded PNG/JPEG texture)
 *  - Rigged Roblox R6 User Avatars (bodyColor3s + scales + worn 3D hats + Idle/Walk glTF animations)
 */

export interface ParsedMesh {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

export interface RobloxAccessorySpec {
  id: number;
  name: string;
  mesh: ParsedMesh;
  textureBuf?: Buffer;
  textureMime?: 'image/png' | 'image/jpeg';
  scale: [number, number, number];
  attachmentOffset: [number, number, number];
}

export interface RobloxAvatarGlbInput {
  bodyColor3s: {
    headColor3: string;
    torsoColor3: string;
    rightArmColor3: string;
    leftArmColor3: string;
    rightLegColor3: string;
    leftLegColor3: string;
  };
  scales?: {
    height?: number;
    width?: number;
    head?: number;
    depth?: number;
  };
  accessories: RobloxAccessorySpec[];
}

/** Validate a binary glTF 2.0 (.glb) buffer (magic, version, length, JSON chunk) */
export function validateGlbBuffer(buf: Buffer): {ok: true} | {ok: false; reason: string} {
  if (!buf || buf.length < 28) {
    return {ok: false, reason: 'File quÃ¡ nhá» hoáº·c rá»—ng, khÃ´ng pháº£i file GLB há»£p lá»‡.'};
  }
  const magic = buf.readUInt32LE(0);
  if (magic !== 0x46546c67) {
    return {ok: false, reason: 'Header khÃ´ng khá»›p Ä‘á»‹nh dáº¡ng nhá»‹ phÃ¢n glTF (.glb).'};
  }
  const version = buf.readUInt32LE(4);
  if (version !== 2) {
    return {ok: false, reason: `Chá»‰ há»— trá»£ glTF 2.0 (.glb), file cÃ³ phiÃªn báº£n ${version}.`};
  }
  const declaredLen = buf.readUInt32LE(8);
  if (declaredLen > buf.length || declaredLen < 28) {
    return {ok: false, reason: 'File GLB bá»‹ cáº¯t cá»¥t hoáº·c sai Ä‘á»™ dÃ i dá»¯ liá»‡u.'};
  }
  const chunk0Len = buf.readUInt32LE(12);
  const chunk0Type = buf.readUInt32LE(16);
  if (chunk0Type !== 0x4e4f534a || 20 + chunk0Len > buf.length) {
    return {ok: false, reason: 'Chunk JSON bÃªn trong file GLB khÃ´ng há»£p lá»‡.'};
  }
  try {
    const json = JSON.parse(buf.subarray(20, 20 + chunk0Len).toString('utf8')) as {asset?: {version?: string}};
    if (!json.asset?.version) {
      return {ok: false, reason: 'Thiáº¿u trÆ°á»ng asset.version trong glTF JSON.'};
    }
  } catch {
    return {ok: false, reason: 'KhÃ´ng thá»ƒ Ä‘á»c cáº¥u trÃºc JSON cá»§a file GLB.'};
  }
  return {ok: true};
}

/** Extract MeshId, TextureId, Scale, and AttachmentPoint from Roblox XML (.rbxm/.rbxmx) */
export function parseRobloxAccessoryXml(xml: string): {
  meshId: string | null;
  textureId: string | null;
  scale: [number, number, number];
  attachmentOffset: [number, number, number];
} {
  const findContentId = (propName: string): string | null => {
    const re = new RegExp(`<Content[^>]*name="${propName}"[^>]*>[\\s\\S]*?<url>([^<]+)<\\/url>[\\s\\S]*?<\\/Content>`, 'i');
    const m = xml.match(re);
    if (!m) return null;
    const idMatch = m[1].match(/(\d+)/);
    return idMatch ? idMatch[1] : null;
  };

  const findVec3 = (propName: string, fallback: [number, number, number]): [number, number, number] => {
    const re = new RegExp(
      `<(?:Vector3|CoordinateFrame)[^>]*name="${propName}"[^>]*>[\\s\\S]*?<X>([^<]+)<\\/X>[\\s\\S]*?<Y>([^<]+)<\\/Y>[\\s\\S]*?<Z>([^<]+)<\\/Z>`,
      'i',
    );
    const m = xml.match(re);
    if (!m) return fallback;
    const x = Number(m[1]);
    const y = Number(m[2]);
    const z = Number(m[3]);
    return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) ? [x, y, z] : fallback;
  };

  const meshId = findContentId('MeshId');
  const textureId = findContentId('TextureId');
  const scale = findVec3('Scale', [1, 1, 1]);
  const attachmentOffset = findVec3('AttachmentPoint', [0, 0, 0]);
  return {meshId, textureId, scale, attachmentOffset};
}

/** Detect PNG vs JPEG from magic bytes */
export function detectImageMime(buf: Buffer): 'image/png' | 'image/jpeg' | null {
  if (buf.length < 8) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  return null;
}

/** Parse Roblox Mesh binary/ASCII formats (version 1.00, 1.01, 2.00, 3.00, 4.00) */
export function parseRobloxMesh(buf: Buffer): ParsedMesh | null {
  const nlIdx = buf.indexOf(0x0a);
  if (nlIdx < 0 || nlIdx > 32) return null;
  const headerLine = buf.subarray(0, nlIdx).toString('ascii').trim();

  // ASCII format: version 1.00 / 1.01
  if (headerLine.startsWith('version 1.00') || headerLine.startsWith('version 1.01')) {
    const posScale = headerLine.startsWith('version 1.00') ? 0.5 : 1.0;
    const text = buf.subarray(nlIdx + 1).toString('ascii');
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return null;
    const numFaces = Number.parseInt(lines[0], 10);
    if (!Number.isFinite(numFaces) || numFaces <= 0) return null;

    const dataStr = lines.slice(1).join('');
    const numVerts = numFaces * 3;
    const positions = new Float32Array(numVerts * 3);
    const normals = new Float32Array(numVerts * 3);
    const uvs = new Float32Array(numVerts * 2);
    const indices = new Uint32Array(numVerts);

    const tripletRe = /\[([^\]]+)\]/g;
    let match: RegExpExecArray | null;
    let tupleCount = 0;
    const maxTuples = numVerts * 3;

    while ((match = tripletRe.exec(dataStr)) !== null && tupleCount < maxTuples) {
      const parts = match[1].split(',').map((s) => Number(s.trim()));
      const vIdx = Math.floor(tupleCount / 3);
      const kind = tupleCount % 3;
      if (kind === 0) {
        positions[vIdx * 3] = (parts[0] || 0) * posScale;
        positions[vIdx * 3 + 1] = (parts[1] || 0) * posScale;
        positions[vIdx * 3 + 2] = (parts[2] || 0) * posScale;
      } else if (kind === 1) {
        normals[vIdx * 3] = parts[0] || 0;
        normals[vIdx * 3 + 1] = parts[1] || 1;
        normals[vIdx * 3 + 2] = parts[2] || 0;
      } else {
        uvs[vIdx * 2] = parts[0] || 0;
        uvs[vIdx * 2 + 1] = 1.0 - (parts[1] || 0);
        indices[vIdx] = vIdx;
      }
      tupleCount++;
    }

    const actualVerts = Math.floor(tupleCount / 3);
    if (actualVerts < 3) return null;
    return {
      positions: positions.subarray(0, actualVerts * 3),
      normals: normals.subarray(0, actualVerts * 3),
      uvs: uvs.subarray(0, actualVerts * 2),
      indices: indices.subarray(0, actualVerts),
    };
  }

  // Binary format: version 2.00 / 3.00 / 4.00
  if (
    headerLine.startsWith('version 2.00') ||
    headerLine.startsWith('version 3.00') ||
    headerLine.startsWith('version 4.00')
  ) {
    let offset = nlIdx + 1;
    if (offset + 12 > buf.length) return null;
    const headerSize = buf.readUInt16LE(offset);

    let sizeofVertex = 40;
    let numVerts = 0;
    let numFaces = 0;

    if (headerLine.startsWith('version 2.00') || headerLine.startsWith('version 3.00')) {
      sizeofVertex = buf.readUInt8(offset + 2);
      const sizeofFace = buf.readUInt8(offset + 3);
      if (sizeofFace !== 12) return null;
      if (headerLine.startsWith('version 3.00')) {
        // v3: u16 headerSize, u8 sizeofVertex, u8 sizeofFace, u16 sizeofLod, u16 numLods, u32 numVerts, u32 numFaces
        numVerts = buf.readUInt32LE(offset + 8);
        numFaces = buf.readUInt32LE(offset + 12);
      } else {
        numVerts = buf.readUInt32LE(offset + 4);
        numFaces = buf.readUInt32LE(offset + 8);
      }
    } else {
      // v4.00: u16 headerSize (24), u16 lodType, u32 numVerts, u32 numFaces, ...
      sizeofVertex = 40;
      numVerts = buf.readUInt32LE(offset + 4);
      numFaces = buf.readUInt32LE(offset + 8);
    }

    offset += headerSize;
    const vertsBytes = numVerts * sizeofVertex;
    const facesBytes = numFaces * 12;
    if (numVerts <= 0 || numFaces <= 0 || offset + vertsBytes + facesBytes > buf.length) {
      return null;
    }

    const positions = new Float32Array(numVerts * 3);
    const normals = new Float32Array(numVerts * 3);
    const uvs = new Float32Array(numVerts * 2);

    for (let i = 0; i < numVerts; i++) {
      const vo = offset + i * sizeofVertex;
      positions[i * 3] = buf.readFloatLE(vo);
      positions[i * 3 + 1] = buf.readFloatLE(vo + 4);
      positions[i * 3 + 2] = buf.readFloatLE(vo + 8);
      normals[i * 3] = buf.readFloatLE(vo + 12);
      normals[i * 3 + 1] = buf.readFloatLE(vo + 16);
      normals[i * 3 + 2] = buf.readFloatLE(vo + 20);
      uvs[i * 2] = buf.readFloatLE(vo + 24);
      uvs[i * 2 + 1] = buf.readFloatLE(vo + 28);
    }

    const faceOffset = offset + vertsBytes;
    const indices = new Uint32Array(numFaces * 3);
    for (let i = 0; i < numFaces * 3; i++) {
      indices[i] = buf.readUInt32LE(faceOffset + i * 4);
    }
    return {positions, normals, uvs, indices};
  }

  return null;
}

// ==================== MINIMAL GLTF 2.0 BINARY PACKER ====================
class GlbPacker {
  private chunks: Buffer[] = [];
  private byteLen = 0;
  public bufferViews: Array<Record<string, unknown>> = [];
  public accessors: Array<Record<string, unknown>> = [];
  public images: Array<Record<string, unknown>> = [];
  public textures: Array<Record<string, unknown>> = [];
  public materials: Array<Record<string, unknown>> = [];
  public meshes: Array<Record<string, unknown>> = [];
  public nodes: Array<Record<string, unknown>> = [];
  public skins: Array<Record<string, unknown>> = [];
  public animations: Array<Record<string, unknown>> = [];

  private appendBytes(buf: Buffer): {byteOffset: number; byteLength: number} {
    const pad = (4 - (this.byteLen % 4)) % 4;
    if (pad > 0) {
      this.chunks.push(Buffer.alloc(pad));
      this.byteLen += pad;
    }
    const byteOffset = this.byteLen;
    this.chunks.push(buf);
    this.byteLen += buf.length;
    return {byteOffset, byteLength: buf.length};
  }

  public addBufferView(buf: Buffer, target?: number): number {
    const {byteOffset, byteLength} = this.appendBytes(buf);
    const bv: Record<string, unknown> = {buffer: 0, byteOffset, byteLength};
    if (target) bv.target = target;
    this.bufferViews.push(bv);
    return this.bufferViews.length - 1;
  }

  public addFloatAccessor(arr: Float32Array, type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4', target?: number): number {
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const bvIdx = this.addBufferView(buf, target);
    const comps = type === 'SCALAR' ? 1 : type === 'VEC2' ? 2 : type === 'VEC3' ? 3 : 4;
    const count = arr.length / comps;
    const min = new Array<number>(comps).fill(Infinity);
    const max = new Array<number>(comps).fill(-Infinity);
    for (let i = 0; i < count; i++) {
      for (let c = 0; c < comps; c++) {
        const v = arr[i * comps + c];
        if (v < min[c]) min[c] = v;
        if (v > max[c]) max[c] = v;
      }
    }
    this.accessors.push({
      bufferView: bvIdx,
      componentType: 5126, // FLOAT
      count,
      type,
      min,
      max,
    });
    return this.accessors.length - 1;
  }

  public addIndexAccessor(arr: Uint32Array): number {
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const bvIdx = this.addBufferView(buf, 34963); // ELEMENT_ARRAY_BUFFER
    this.accessors.push({
      bufferView: bvIdx,
      componentType: 5125, // UNSIGNED_INT
      count: arr.length,
      type: 'SCALAR',
    });
    return this.accessors.length - 1;
  }

  public addJointsAccessor(arr: Uint16Array): number {
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const bvIdx = this.addBufferView(buf, 34962); // ARRAY_BUFFER
    this.accessors.push({
      bufferView: bvIdx,
      componentType: 5123, // UNSIGNED_SHORT
      count: arr.length / 4,
      type: 'VEC4',
    });
    return this.accessors.length - 1;
  }

  public addMat4Accessor(arr: Float32Array): number {
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const bvIdx = this.addBufferView(buf);
    this.accessors.push({
      bufferView: bvIdx,
      componentType: 5126, // FLOAT
      count: arr.length / 16,
      type: 'MAT4',
    });
    return this.accessors.length - 1;
  }

  public addSkin(joints: number[], inverseBindMatrices: Float32Array, skeleton?: number): number {
    const ibmAcc = this.addMat4Accessor(inverseBindMatrices);
    const skin: Record<string, unknown> = {
      joints,
      inverseBindMatrices: ibmAcc,
    };
    if (skeleton !== undefined) skin.skeleton = skeleton;
    this.skins.push(skin);
    return this.skins.length - 1;
  }

  public addColorMaterial(hex: string, name: string): number {
    const clean = hex.replace(/^#/, '');
    const r = Number.parseInt(clean.slice(0, 2) || 'cc', 16) / 255;
    const g = Number.parseInt(clean.slice(2, 4) || 'cc', 16) / 255;
    const b = Number.parseInt(clean.slice(4, 6) || 'cc', 16) / 255;
    // Convert sRGB hex to linear factor for glTF PBR
    const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    this.materials.push({
      name,
      pbrMetallicRoughness: {
        baseColorFactor: [toLin(r), toLin(g), toLin(b), 1.0],
        metallicFactor: 0.04,
        roughnessFactor: 0.48,
      },
    });
    return this.materials.length - 1;
  }

  private textureCache = new Map<string, number>();

  public addTexturedMaterial(texBuf: Buffer, mimeType: 'image/png' | 'image/jpeg', name: string): number {
    return this.addPbrMaterial({
      name,
      texKey: `${name}:${texBuf.length}`,
      texBuf,
      texMime: mimeType,
      doubleSided: true,
    });
  }

  public addPbrMaterial(opts: {
    name: string;
    colorRgb?: [number, number, number];
    alpha?: number;
    texKey?: string;
    texBuf?: Buffer;
    texMime?: 'image/png' | 'image/jpeg';
    alphaMode?: 'OPAQUE' | 'MASK' | 'BLEND';
    doubleSided?: boolean;
  }): number {
    const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const pbr: Record<string, unknown> = {
      metallicFactor: 0.04,
      roughnessFactor: 0.52,
    };

    if (opts.texBuf && opts.texMime) {
      const cacheKey = opts.texKey || `${opts.name}:${opts.texBuf.length}`;
      let texIdx = this.textureCache.get(cacheKey);
      if (texIdx === undefined) {
        const bvIdx = this.addBufferView(opts.texBuf);
        const imgIdx = this.images.length;
        this.images.push({bufferView: bvIdx, mimeType: opts.texMime});
        texIdx = this.textures.length;
        this.textures.push({source: imgIdx});
        this.textureCache.set(cacheKey, texIdx);
      }
      pbr.baseColorTexture = {index: texIdx};
      if (opts.alpha !== undefined && opts.alpha < 0.999) {
        pbr.baseColorFactor = [1, 1, 1, opts.alpha];
      }
    } else if (opts.colorRgb) {
      pbr.baseColorFactor = [
        toLin(Math.max(0, Math.min(1, opts.colorRgb[0]))),
        toLin(Math.max(0, Math.min(1, opts.colorRgb[1]))),
        toLin(Math.max(0, Math.min(1, opts.colorRgb[2]))),
        opts.alpha ?? 1.0,
      ];
    }

    const mat: Record<string, unknown> = {
      name: opts.name,
      pbrMetallicRoughness: pbr,
      doubleSided: opts.doubleSided ?? true,
    };
    if (opts.alphaMode === 'MASK') {
      mat.alphaMode = 'MASK';
      mat.alphaCutoff = 0.45;
    } else if (opts.alphaMode === 'BLEND') {
      mat.alphaMode = 'BLEND';
    }
    this.materials.push(mat);
    return this.materials.length - 1;
  }

  public addMesh(
    mesh: ParsedMesh,
    materialIdx: number,
    name: string,
    skinData?: {joints: Uint16Array; weights: Float32Array},
  ): number {
    const posAcc = this.addFloatAccessor(mesh.positions, 'VEC3', 34962);
    const normAcc = this.addFloatAccessor(mesh.normals, 'VEC3', 34962);
    const uvAcc = this.addFloatAccessor(mesh.uvs, 'VEC2', 34962);
    const idxAcc = this.addIndexAccessor(mesh.indices);
    const attributes: Record<string, number> = {POSITION: posAcc, NORMAL: normAcc, TEXCOORD_0: uvAcc};
    if (skinData) {
      attributes.JOINTS_0 = this.addJointsAccessor(skinData.joints);
      attributes.WEIGHTS_0 = this.addFloatAccessor(skinData.weights, 'VEC4', 34962);
    }
    this.meshes.push({
      name,
      primitives: [
        {
          attributes,
          indices: idxAcc,
          material: materialIdx,
        },
      ],
    });
    return this.meshes.length - 1;
  }

  public pack(rootNodes: number[]): Buffer {
    const pad = (4 - (this.byteLen % 4)) % 4;
    if (pad > 0) {
      this.chunks.push(Buffer.alloc(pad));
      this.byteLen += pad;
    }
    const binBuf = Buffer.concat(this.chunks);

    const gltf: Record<string, unknown> = {
      asset: {version: '2.0', generator: 'RobloxFactory-ModelFactory'},
      scene: 0,
      scenes: [{nodes: rootNodes}],
      nodes: this.nodes,
      meshes: this.meshes,
      materials: this.materials,
      accessors: this.accessors,
      bufferViews: this.bufferViews,
      buffers: [{byteLength: binBuf.length}],
    };
    if (this.images.length > 0) gltf.images = this.images;
    if (this.textures.length > 0) gltf.textures = this.textures;
    if (this.skins.length > 0) gltf.skins = this.skins;
    if (this.animations.length > 0) gltf.animations = this.animations;

    const rawJson = Buffer.from(JSON.stringify(gltf), 'utf8');
    const jsonPad = (4 - (rawJson.length % 4)) % 4;
    const jsonBuf = jsonPad > 0 ? Buffer.concat([rawJson, Buffer.alloc(jsonPad, 0x20)]) : rawJson;

    const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
    const out = Buffer.alloc(totalLen);
    out.writeUInt32LE(0x46546c67, 0); // 'glTF'
    out.writeUInt32LE(2, 4);
    out.writeUInt32LE(totalLen, 8);

    // JSON chunk
    out.writeUInt32LE(jsonBuf.length, 12);
    out.writeUInt32LE(0x4e4f534a, 16); // 'JSON'
    jsonBuf.copy(out, 20);

    // BIN chunk
    const binOff = 20 + jsonBuf.length;
    out.writeUInt32LE(binBuf.length, binOff);
    out.writeUInt32LE(0x004e4942, binOff + 4); // 'BIN\0'
    binBuf.copy(out, binOff + 8);

    return out;
  }
}

/** Generate a unit box mesh of given size [sx, sy, sz] centered at [cx, cy, cz] */
function makeBoxMesh(sx: number, sy: number, sz: number, cx = 0, cy = 0, cz = 0): ParsedMesh {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const faces: Array<{n: [number, number, number]; v: Array<[number, number, number]>}> = [
    {n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]]},
    {n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]]},
    {n: [0, 1, 0], v: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]]},
    {n: [0, -1, 0], v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]]},
    {n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]]},
    {n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]]},
  ];
  const positions = new Float32Array(24 * 3);
  const normals = new Float32Array(24 * 3);
  const uvs = new Float32Array(24 * 2);
  const indices = new Uint32Array(36);
  const faceUvs: Array<[number, number]> = [[0, 1], [1, 1], [1, 0], [0, 0]];

  faces.forEach((f, fi) => {
    const base = fi * 4;
    f.v.forEach((pt, vi) => {
      const i = base + vi;
      positions[i * 3] = pt[0] + cx;
      positions[i * 3 + 1] = pt[1] + cy;
      positions[i * 3 + 2] = pt[2] + cz;
      normals[i * 3] = f.n[0];
      normals[i * 3 + 1] = f.n[1];
      normals[i * 3 + 2] = f.n[2];
      uvs[i * 2] = faceUvs[vi][0];
      uvs[i * 2 + 1] = faceUvs[vi][1];
    });
    const idxBase = fi * 6;
    indices[idxBase] = base;
    indices[idxBase + 1] = base + 1;
    indices[idxBase + 2] = base + 2;
    indices[idxBase + 3] = base;
    indices[idxBase + 4] = base + 2;
    indices[idxBase + 5] = base + 3;
  });

  return {positions, normals, uvs, indices};
}

/** Quaternion from X-axis rotation angle (radians) */
function quatX(angle: number): [number, number, number, number] {
  return [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)];
}

/** Build a standalone glTF 2.0 .glb from a Roblox Item mesh + optional texture */
export function buildItemGlb(
  mesh: ParsedMesh,
  name: string,
  textureBuf?: Buffer,
  textureMime?: 'image/png' | 'image/jpeg',
  scale: [number, number, number] = [1, 1, 1],
): Buffer {
  // Normalize mesh: apply scale, center X/Z and rest bottom at y = 0
  const scaledPos = new Float32Array(mesh.positions.length);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i] * scale[0];
    const y = mesh.positions[i + 1] * scale[1];
    const z = mesh.positions[i + 2] * scale[2];
    scaledPos[i] = x;
    scaledPos[i + 1] = y;
    scaledPos[i + 2] = z;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  for (let i = 0; i < scaledPos.length; i += 3) {
    scaledPos[i] -= cx;
    scaledPos[i + 1] -= minY;
    scaledPos[i + 2] -= cz;
  }

  const packer = new GlbPacker();
  const matIdx =
    textureBuf && textureMime
      ? packer.addTexturedMaterial(textureBuf, textureMime, `${name}_Mat`)
      : packer.addColorMaterial('#94A3B8', `${name}_Mat`);
  const meshIdx = packer.addMesh({...mesh, positions: scaledPos}, matIdx, name);
  packer.nodes.push({name, mesh: meshIdx});
  return packer.pack([0]);
}

export interface MtlMaterialDef {
  name: string;
  kd: [number, number, number];
  alpha: number;
  mapKd?: string;
  hasAlphaMap: boolean;
  rbxAlphaMode?: 'overlay' | 'transparency' | null;
}

/** Composite an 8-bit RGBA PNG over a solid RGB background color (handles Roblox `rbx_alphamode overlay` DynamicHeads) */
function compositePngOverRgb(pngBuf: Buffer, bgRgb: [number, number, number]): Buffer {
  try {
    if (pngBuf.length < 33 || pngBuf[0] !== 0x89 || pngBuf[1] !== 0x50) return pngBuf;
    let width = 0;
    let height = 0;
    let bitDepth = 0;
    let colorType = 0;
    const idatParts: Buffer[] = [];
    let off = 8;

    while (off + 8 <= pngBuf.length) {
      const len = pngBuf.readUInt32BE(off);
      const type = pngBuf.toString('ascii', off + 4, off + 8);
      const dataStart = off + 8;
      const dataEnd = dataStart + len;
      if (dataEnd > pngBuf.length) break;
      if (type === 'IHDR' && len >= 13) {
        width = pngBuf.readUInt32BE(dataStart);
        height = pngBuf.readUInt32BE(dataStart + 4);
        bitDepth = pngBuf[dataStart + 8];
        colorType = pngBuf[dataStart + 9];
      } else if (type === 'IDAT') {
        idatParts.push(pngBuf.subarray(dataStart, dataEnd));
      } else if (type === 'IEND') {
        break;
      }
      off = dataEnd + 4;
    }

    // Only need to composite 8-bit RGBA (colorType === 6)
    if (width <= 0 || height <= 0 || bitDepth !== 8 || colorType !== 6 || idatParts.length === 0) {
      return pngBuf;
    }

    const raw = zlib.inflateSync(Buffer.concat(idatParts));
    const bpp = 4;
    const stride = width * bpp;
    if (raw.length < height * (stride + 1)) return pngBuf;

    const recon = Buffer.alloc(height * stride);
    const paeth = (a: number, b: number, c: number) => {
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
    };

    for (let y = 0; y < height; y++) {
      const f = raw[y * (stride + 1)];
      const srcRow = y * (stride + 1) + 1;
      const dstRow = y * stride;
      for (let x = 0; x < stride; x++) {
        const cur = raw[srcRow + x];
        const a = x >= bpp ? recon[dstRow + x - bpp] : 0;
        const b = y > 0 ? recon[dstRow - stride + x] : 0;
        const c = x >= bpp && y > 0 ? recon[dstRow - stride + x - bpp] : 0;
        let v = cur;
        if (f === 1) v = (cur + a) & 0xff;
        else if (f === 2) v = (cur + b) & 0xff;
        else if (f === 3) v = (cur + ((a + b) >> 1)) & 0xff;
        else if (f === 4) v = (cur + paeth(a, b, c)) & 0xff;
        recon[dstRow + x] = v;
      }
    }

    const bgR = Math.round(Math.max(0, Math.min(1, bgRgb[0])) * 255);
    const bgG = Math.round(Math.max(0, Math.min(1, bgRgb[1])) * 255);
    const bgB = Math.round(Math.max(0, Math.min(1, bgRgb[2])) * 255);

    // Output 8-bit RGB (colorType 2, filter 0)
    const outStride = width * 3;
    const outRaw = Buffer.alloc(height * (outStride + 1));
    for (let y = 0; y < height; y++) {
      outRaw[y * (outStride + 1)] = 0;
      const srcRow = y * stride;
      const dstRow = y * (outStride + 1) + 1;
      for (let x = 0; x < width; x++) {
        const si = srcRow + x * 4;
        const di = dstRow + x * 3;
        const al = recon[si + 3] / 255;
        const inv = 1 - al;
        outRaw[di] = Math.round(recon[si] * al + bgR * inv);
        outRaw[di + 1] = Math.round(recon[si + 1] * al + bgG * inv);
        outRaw[di + 2] = Math.round(recon[si + 2] * al + bgB * inv);
      }
    }

    // CRC32 helper
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
    const crc32 = (buf: Buffer) => {
      let c = 0xffffffff;
      for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };
    const makeChunk = (type: string, data: Buffer) => {
      const header = Buffer.alloc(8);
      header.writeUInt32BE(data.length, 0);
      header.write(type, 4, 4, 'ascii');
      const crcBuf = Buffer.alloc(4);
      crcBuf.writeUInt32BE(crc32(Buffer.concat([header.subarray(4), data])), 0);
      return Buffer.concat([header, data, crcBuf]);
    };

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 2; // RGB opaque
    const idat = zlib.deflateSync(outRaw, {level: 6});
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return Buffer.concat([sig, makeChunk('IHDR', ihdr), makeChunk('IDAT', idat), makeChunk('IEND', Buffer.alloc(0))]);
  } catch {
    return pngBuf;
  }
}

/** Parse Wavefront .mtl material definitions (Roblox avatar-3d & Roblox Studio exports) */
export function parseMtlText(mtlText: string): Map<string, MtlMaterialDef> {
  const mats = new Map<string, MtlMaterialDef>();
  let cur: MtlMaterialDef | null = null;

  for (const rawLine of mtlText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    const cmd = parts[0].toLowerCase();

    if (cmd === 'newmtl') {
      const name = line.slice(parts[0].length).trim();
      cur = {name, kd: [0.85, 0.85, 0.85], alpha: 1.0, hasAlphaMap: false, rbxAlphaMode: null};
      mats.set(name, cur);
    } else if (!cur) {
      continue;
    } else if (cmd === 'kd' && parts.length >= 4) {
      cur.kd = [
        Number.parseFloat(parts[1]) || 0,
        Number.parseFloat(parts[2]) || 0,
        Number.parseFloat(parts[3]) || 0,
      ];
    } else if (cmd === 'd' && parts.length >= 2) {
      const v = Number.parseFloat(parts[1]);
      if (Number.isFinite(v)) cur.alpha = Math.max(0, Math.min(1, v));
    } else if (cmd === 'tr' && parts.length >= 2) {
      const v = Number.parseFloat(parts[1]);
      if (Number.isFinite(v)) cur.alpha = Math.max(0, Math.min(1, 1 - v));
    } else if (cmd === 'map_kd' && parts.length >= 2) {
      // Take the last token (handles flags like -o / -s or simple filenames/hashes)
      cur.mapKd = parts[parts.length - 1].replace(/^["']|["']$/g, '');
    } else if (cmd === 'map_d' && parts.length >= 2) {
      cur.hasAlphaMap = true;
      if (!cur.mapKd) {
        cur.mapKd = parts[parts.length - 1].replace(/^["']|["']$/g, '');
      }
    } else if (cmd === 'rbx_alphamode' && parts.length >= 2) {
      const mode = parts[1].toLowerCase();
      if (mode === 'overlay' || mode === 'transparency') {
        cur.rbxAlphaMode = mode;
      }
    }
  }
  return mats;
}

function findTextureBuffer(
  refName: string | undefined,
  texturesByName: Map<string, {buf: Buffer; mime: 'image/png' | 'image/jpeg'}>,
): {key: string; buf: Buffer; mime: 'image/png' | 'image/jpeg'} | null {
  if (!refName) return null;
  const direct = texturesByName.get(refName);
  if (direct) return {key: refName, ...direct};

  const base = refName.split(/[\\/]/).pop() || refName;
  const baseLower = base.toLowerCase();
  const baseNoExt = baseLower.replace(/\.(png|jpg|jpeg|webp)$/i, '');

  for (const [k, v] of texturesByName.entries()) {
    const kBase = (k.split(/[\\/]/).pop() || k).toLowerCase();
    const kNoExt = kBase.replace(/\.(png|jpg|jpeg|webp)$/i, '');
    if (kBase === baseLower || kNoExt === baseNoExt) {
      return {key: k, ...v};
    }
  }
  return null;
}

/**
 * Convert a Wavefront .obj + .mtl + texture map set (from Roblox avatar-3d / assets-thumbnail-3d
 * or Roblox Studio Export Selection) into a single self-contained, upright, grounded glTF 2.0 .glb.
 */
export function buildObjMtlGlb(input: {
  objText: string;
  mtlText?: string;
  texturesByName: Map<string, {buf: Buffer; mime: 'image/png' | 'image/jpeg'}>;
  yawRotateRad?: number;
  targetHeight?: number;
}): {glb: Buffer; meshCount: number; triangleCount: number} {
  const mtlDefs = input.mtlText ? parseMtlText(input.mtlText) : new Map<string, MtlMaterialDef>();

  const vArr: number[] = [];
  const vtArr: number[] = [];
  const vnArr: number[] = [];

  interface Bucket {
    groupName: string;
    matName: string;
    positions: number[];
    normals: number[];
    uvs: number[];
    indices: number[];
  }
  const buckets = new Map<string, Bucket>();
  let curGroup = 'AvatarMesh';
  let curMat = '__default__';

  const getBucket = (): Bucket => {
    const key = `${curGroup}::${curMat}`;
    let b = buckets.get(key);
    if (!b) {
      b = {groupName: curGroup, matName: curMat, positions: [], normals: [], uvs: [], indices: []};
      buckets.set(key, b);
    }
    return b;
  };

  const resolveIdx = (raw: string | undefined, count: number): number => {
    if (!raw) return -1;
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n) || n === 0) return -1;
    return n > 0 ? n - 1 : count + n;
  };

  for (const rawLine of input.objText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    const cmd = parts[0];

    if (cmd === 'v' && parts.length >= 4) {
      vArr.push(Number.parseFloat(parts[1]) || 0, Number.parseFloat(parts[2]) || 0, Number.parseFloat(parts[3]) || 0);
    } else if (cmd === 'vt' && parts.length >= 3) {
      // Flip V for glTF top-left texture origin
      vtArr.push(Number.parseFloat(parts[1]) || 0, 1.0 - (Number.parseFloat(parts[2]) || 0));
    } else if (cmd === 'vn' && parts.length >= 4) {
      vnArr.push(Number.parseFloat(parts[1]) || 0, Number.parseFloat(parts[2]) || 0, Number.parseFloat(parts[3]) || 0);
    } else if (cmd === 'g' || cmd === 'o') {
      const name = line.slice(cmd.length).trim();
      if (name) curGroup = name;
    } else if (cmd === 'usemtl') {
      const name = line.slice(cmd.length).trim();
      if (name) curMat = name;
    } else if (cmd === 'f' && parts.length >= 4) {
      const vCount = vArr.length / 3;
      const vtCount = vtArr.length / 2;
      const vnCount = vnArr.length / 3;
      const faceVerts: Array<{vi: number; ti: number; ni: number}> = [];

      for (let i = 1; i < parts.length; i++) {
        const seg = parts[i].split('/');
        const vi = resolveIdx(seg[0], vCount);
        const ti = resolveIdx(seg[1], vtCount);
        const ni = resolveIdx(seg[2], vnCount);
        if (vi >= 0 && vi < vCount) {
          faceVerts.push({vi, ti, ni});
        }
      }
      if (faceVerts.length < 3) continue;

      const bucket = getBucket();
      // Fan-triangulate polygon
      for (let i = 1; i < faceVerts.length - 1; i++) {
        const tri = [faceVerts[0], faceVerts[i], faceVerts[i + 1]];

        // Compute flat face normal if any vertex lacks vn
        let fnx = 0;
        let fny = 1;
        let fnz = 0;
        if (tri.some((tv) => tv.ni < 0 || tv.ni >= vnCount)) {
          const ax = vArr[tri[0].vi * 3];
          const ay = vArr[tri[0].vi * 3 + 1];
          const az = vArr[tri[0].vi * 3 + 2];
          const bx = vArr[tri[1].vi * 3] - ax;
          const by = vArr[tri[1].vi * 3 + 1] - ay;
          const bz = vArr[tri[1].vi * 3 + 2] - az;
          const cx = vArr[tri[2].vi * 3] - ax;
          const cy = vArr[tri[2].vi * 3 + 1] - ay;
          const cz = vArr[tri[2].vi * 3 + 2] - az;
          const nx = by * cz - bz * cy;
          const ny = bz * cx - bx * cz;
          const nz = bx * cy - by * cx;
          const len = Math.hypot(nx, ny, nz);
          if (len > 1e-6) {
            fnx = nx / len;
            fny = ny / len;
            fnz = nz / len;
          }
        }

        const baseVertex = bucket.positions.length / 3;
        for (const tv of tri) {
          bucket.positions.push(vArr[tv.vi * 3], vArr[tv.vi * 3 + 1], vArr[tv.vi * 3 + 2]);
          if (tv.ni >= 0 && tv.ni < vnCount) {
            bucket.normals.push(vnArr[tv.ni * 3], vnArr[tv.ni * 3 + 1], vnArr[tv.ni * 3 + 2]);
          } else {
            bucket.normals.push(fnx, fny, fnz);
          }
          if (tv.ti >= 0 && tv.ti < vtCount) {
            bucket.uvs.push(vtArr[tv.ti * 2], vtArr[tv.ti * 2 + 1]);
          } else {
            bucket.uvs.push(0, 0);
          }
        }
        bucket.indices.push(baseVertex, baseVertex + 1, baseVertex + 2);
      }
    }
  }

  const nonEmptyBuckets = Array.from(buckets.values()).filter((b) => b.indices.length > 0);
  if (nonEmptyBuckets.length === 0) {
    throw new Error('File OBJ khÃ´ng chá»©a hÃ¬nh há»c 3D (0 tam giÃ¡c).');
  }

  // Compute global AABB for centering, grounding at y = 0, yaw rotation, and optional height normalization
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const b of nonEmptyBuckets) {
    for (let i = 0; i < b.positions.length; i += 3) {
      const x = b.positions[i];
      const y = b.positions[i + 1];
      const z = b.positions[i + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }

  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const rawHeight = Math.max(1e-4, maxY - minY);
  const scaleFactor = input.targetHeight && input.targetHeight > 0 ? input.targetHeight / rawHeight : 1.0;
  const yaw = input.yawRotateRad || 0;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const packer = new GlbPacker();
  const matIndexByName = new Map<string, number>();

  const getOrCreateMaterial = (matName: string): number => {
    const existing = matIndexByName.get(matName);
    if (existing !== undefined) return existing;

    const def = mtlDefs.get(matName);
    let tex = findTextureBuffer(def?.mapKd, input.texturesByName);
    // Fallback: if MTL wasn't provided or had a single texture, bind the sole texture when only 1 exists
    if (!tex && !def && input.texturesByName.size === 1) {
      const [onlyKey, onlyVal] = Array.from(input.texturesByName.entries())[0];
      tex = {key: onlyKey, ...onlyVal};
    }

    const alpha = def?.alpha ?? 1.0;
    const isOverlay = def?.rbxAlphaMode === 'overlay';
    let finalTexBuf = tex?.buf;
    let finalTexKey = tex?.key;
    if (isOverlay && tex?.buf && tex.mime === 'image/png' && def) {
      finalTexBuf = compositePngOverRgb(tex.buf, def.kd);
      finalTexKey = `${tex.key}:overlay:${def.kd.join(',')}`;
    }

    const alphaMode: 'OPAQUE' | 'MASK' | 'BLEND' = isOverlay
      ? 'OPAQUE'
      : alpha < 0.99
        ? 'BLEND'
        : def?.hasAlphaMap
          ? 'MASK'
          : 'OPAQUE';

    const idx = packer.addPbrMaterial({
      name: matName,
      colorRgb: def ? def.kd : [0.9, 0.9, 0.9],
      alpha,
      texKey: finalTexKey,
      texBuf: finalTexBuf,
      texMime: tex?.mime,
      alphaMode,
      doubleSided: false,
    });
    matIndexByName.set(matName, idx);
    return idx;
  };

  const childNodeIndices: number[] = [];
  let totalTriangles = 0;

  for (const b of nonEmptyBuckets) {
    const pos = new Float32Array(b.positions.length);
    const norm = new Float32Array(b.normals.length);
    for (let i = 0; i < b.positions.length; i += 3) {
      const dx = (b.positions[i] - cx) * scaleFactor;
      const dy = (b.positions[i + 1] - minY) * scaleFactor;
      const dz = (b.positions[i + 2] - cz) * scaleFactor;
      pos[i] = dx * cosY + dz * sinY;
      pos[i + 1] = dy;
      pos[i + 2] = -dx * sinY + dz * cosY;

      const nx = b.normals[i];
      const ny = b.normals[i + 1];
      const nz = b.normals[i + 2];
      norm[i] = nx * cosY + nz * sinY;
      norm[i + 1] = ny;
      norm[i + 2] = -nx * sinY + nz * cosY;
    }

    const matIdx = getOrCreateMaterial(b.matName);
    const meshIdx = packer.addMesh(
      {
        positions: pos,
        normals: norm,
        uvs: new Float32Array(b.uvs),
        indices: new Uint32Array(b.indices),
      },
      matIdx,
      b.groupName,
    );
    const nodeIdx = packer.nodes.length;
    packer.nodes.push({name: b.groupName, mesh: meshIdx});
    childNodeIndices.push(nodeIdx);
    totalTriangles += b.indices.length / 3;
  }

  const rootIdx = packer.nodes.length;
  packer.nodes.push({name: 'RobloxExactRoot', children: childNodeIndices});
  return {
    glb: packer.pack([rootIdx]),
    meshCount: nonEmptyBuckets.length,
    triangleCount: Math.round(totalTriangles),
  };
}

/** Build a rigged Roblox R6 Avatar .glb with real bodyColor3s, worn 3D accessories, and Idle/Walk animations */
export function buildUserAvatarGlb(input: RobloxAvatarGlbInput): Buffer {
  const packer = new GlbPacker();
  const c = input.bodyColor3s;
  const hs = Math.max(0.75, Math.min(1.25, input.scales?.head ?? 1.0));

  const headMat = packer.addColorMaterial(c.headColor3 || 'F5DEC9', 'HeadMat');
  const torsoMat = packer.addColorMaterial(c.torsoColor3 || '334155', 'TorsoMat');
  const lArmMat = packer.addColorMaterial(c.leftArmColor3 || 'F5DEC9', 'LeftArmMat');
  const rArmMat = packer.addColorMaterial(c.rightArmColor3 || 'F5DEC9', 'RightArmMat');
  const lLegMat = packer.addColorMaterial(c.leftLegColor3 || '1E293B', 'LeftLegMat');
  const rLegMat = packer.addColorMaterial(c.rightLegColor3 || '1E293B', 'RightLegMat');

  const torsoMesh = packer.addMesh(makeBoxMesh(2.0, 2.0, 1.0, 0, 0, 0), torsoMat, 'TorsoMesh');
  const headMesh = packer.addMesh(makeBoxMesh(1.2 * hs, 1.2 * hs, 1.2 * hs, 0, 0.6 * hs, 0), headMat, 'HeadMesh');
  const lArmMesh = packer.addMesh(makeBoxMesh(0.98, 2.0, 0.98, 0, -0.85, 0), lArmMat, 'LeftArmMesh');
  const rArmMesh = packer.addMesh(makeBoxMesh(0.98, 2.0, 0.98, 0, -0.85, 0), rArmMat, 'RightArmMesh');
  const lLegMesh = packer.addMesh(makeBoxMesh(0.98, 2.0, 0.98, 0, -1.0, 0), lLegMat, 'LeftLegMesh');
  const rLegMesh = packer.addMesh(makeBoxMesh(0.98, 2.0, 0.98, 0, -1.0, 0), rLegMat, 'RightLegMesh');

  // Node indices:
  // 0: AvatarRoot
  // 1: Torso (at y=3.0)
  // 2: HeadPivot (at y=+1.0 relative to Torso)
  // 3: LeftShoulder (at x=+1.5, y=+0.85)
  // 4: RightShoulder (at x=-1.5, y=+0.85)
  // 5: LeftHip (at x=+0.51, y=-1.0)
  // 6: RightHip (at x=-0.51, y=-1.0)
  const headChildren: number[] = [];

  packer.nodes.push(
    {name: 'AvatarRoot', children: [1]}, // 0
    {name: 'Torso', mesh: torsoMesh, translation: [0, 3.0, 0], children: [2, 3, 4, 5, 6]}, // 1
    {name: 'Head', mesh: headMesh, translation: [0, 1.0, 0], children: headChildren}, // 2
    {name: 'LeftShoulder', mesh: lArmMesh, translation: [1.5, 0.85, 0]}, // 3
    {name: 'RightShoulder', mesh: rArmMesh, translation: [-1.5, 0.85, 0]}, // 4
    {name: 'LeftHip', mesh: lLegMesh, translation: [0.51, -1.0, 0]}, // 5
    {name: 'RightHip', mesh: rLegMesh, translation: [-0.51, -1.0, 0]}, // 6
  );

  // Mount real downloaded Roblox 3D hats/accessories directly onto Head node!
  for (const acc of input.accessories) {
    const matIdx =
      acc.textureBuf && acc.textureMime
        ? packer.addTexturedMaterial(acc.textureBuf, acc.textureMime, `AccMat_${acc.id}`)
        : packer.addColorMaterial('#FACC15', `AccMat_${acc.id}`);
    const accMeshIdx = packer.addMesh(acc.mesh, matIdx, acc.name);
    const nodeIdx = packer.nodes.length;
    // Roblox Hat AttachmentPoint is offset from HatAttachment (top of head y â‰ˆ +1.1)
    packer.nodes.push({
      name: acc.name,
      mesh: accMeshIdx,
      translation: [
        -acc.attachmentOffset[0],
        1.05 - acc.attachmentOffset[1],
        -acc.attachmentOffset[2],
      ],
      scale: acc.scale,
    });
    headChildren.push(nodeIdx);
  }
  if (headChildren.length === 0) {
    delete (packer.nodes[2] as {children?: number[]}).children;
  }

  // Embed real glTF 2.0 Animations: "Idle" and "Walk"
  const idleTimes = packer.addFloatAccessor(new Float32Array([0, 1.0, 2.0]), 'SCALAR');
  const idleTorsoPos = packer.addFloatAccessor(new Float32Array([0, 3.0, 0, 0, 3.05, 0, 0, 3.0, 0]), 'VEC3');
  const idleArmA = packer.addFloatAccessor(new Float32Array([...quatX(0.04), ...quatX(-0.04), ...quatX(0.04)]), 'VEC4');
  const idleArmB = packer.addFloatAccessor(new Float32Array([...quatX(-0.04), ...quatX(0.04), ...quatX(-0.04)]), 'VEC4');

  packer.animations.push({
    name: 'Idle',
    samplers: [
      {input: idleTimes, output: idleTorsoPos, interpolation: 'LINEAR'},
      {input: idleTimes, output: idleArmA, interpolation: 'LINEAR'},
      {input: idleTimes, output: idleArmB, interpolation: 'LINEAR'},
    ],
    channels: [
      {sampler: 0, target: {node: 1, path: 'translation'}},
      {sampler: 1, target: {node: 3, path: 'rotation'}},
      {sampler: 2, target: {node: 4, path: 'rotation'}},
    ],
  });

  const walkTimes = packer.addFloatAccessor(new Float32Array([0, 0.25, 0.5, 0.75, 1.0]), 'SCALAR');
  const walkBounce = packer.addFloatAccessor(
    new Float32Array([0, 3.0, 0, 0, 3.12, 0, 0, 3.0, 0, 0, 3.12, 0, 0, 3.0, 0]),
    'VEC3',
  );
  const swingPos = packer.addFloatAccessor(
    new Float32Array([...quatX(0), ...quatX(0.65), ...quatX(0), ...quatX(-0.65), ...quatX(0)]),
    'VEC4',
  );
  const swingNeg = packer.addFloatAccessor(
    new Float32Array([...quatX(0), ...quatX(-0.65), ...quatX(0), ...quatX(0.65), ...quatX(0)]),
    'VEC4',
  );

  packer.animations.push({
    name: 'Walk',
    samplers: [
      {input: walkTimes, output: walkBounce, interpolation: 'LINEAR'},
      {input: walkTimes, output: swingPos, interpolation: 'LINEAR'},
      {input: walkTimes, output: swingNeg, interpolation: 'LINEAR'},
    ],
    channels: [
      {sampler: 0, target: {node: 1, path: 'translation'}},
      {sampler: 1, target: {node: 3, path: 'rotation'}}, // LeftArm
      {sampler: 2, target: {node: 4, path: 'rotation'}}, // RightArm
      {sampler: 2, target: {node: 5, path: 'rotation'}}, // LeftLeg (opposite arm)
      {sampler: 1, target: {node: 6, path: 'rotation'}}, // RightLeg
    ],
  });

  return packer.pack([0]);
}

/** Euler XYZ -> quaternion [x, y, z, w] */
function quatEulerXYZ(rx: number, ry: number, rz: number): [number, number, number, number] {
  const cx = Math.cos(rx / 2);
  const sx = Math.sin(rx / 2);
  const cy = Math.cos(ry / 2);
  const sy = Math.sin(ry / 2);
  const cz = Math.cos(rz / 2);
  const sz = Math.sin(rz / 2);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

/** Curved front-face decal arc matching Roblox R6 Head cylinder (radius ~0.625, centered at y=0.58) */
function makeCurvedFaceDecalMesh(radius = 0.625, widthAngle = 1.25, height = 0.86, centerY = 0.58, segs = 12): ParsedMesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const halfH = height / 2;

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = -widthAngle / 2 + widthAngle * t;
    const x = Math.sin(a) * radius;
    const z = Math.cos(a) * radius;
    const nx = Math.sin(a);
    const nz = Math.cos(a);
    // top vertex
    positions.push(x, centerY + halfH, z);
    normals.push(nx, 0, nz);
    uvs.push(t, 0);
    // bottom vertex
    positions.push(x, centerY - halfH, z);
    normals.push(nx, 0, nz);
    uvs.push(t, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, c, b, d);
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
  };
}

interface ObjBucket {
  groupName: string;
  matName: string;
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

function parseObjBuckets(objText: string): ObjBucket[] {
  const vArr: number[] = [];
  const vtArr: number[] = [];
  const vnArr: number[] = [];
  const buckets = new Map<string, ObjBucket>();
  let curGroup = 'Part';
  let curMat = '__default__';

  const getBucket = (): ObjBucket => {
    const key = `${curGroup}::${curMat}`;
    let b = buckets.get(key);
    if (!b) {
      b = {groupName: curGroup, matName: curMat, positions: [], normals: [], uvs: [], indices: []};
      buckets.set(key, b);
    }
    return b;
  };

  const resolveIdx = (raw: string | undefined, count: number): number => {
    if (!raw) return -1;
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n) || n === 0) return -1;
    return n > 0 ? n - 1 : count + n;
  };

  for (const rawLine of objText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    const cmd = parts[0];

    if (cmd === 'v' && parts.length >= 4) {
      vArr.push(Number.parseFloat(parts[1]) || 0, Number.parseFloat(parts[2]) || 0, Number.parseFloat(parts[3]) || 0);
    } else if (cmd === 'vt' && parts.length >= 3) {
      vtArr.push(Number.parseFloat(parts[1]) || 0, 1.0 - (Number.parseFloat(parts[2]) || 0));
    } else if (cmd === 'vn' && parts.length >= 4) {
      vnArr.push(Number.parseFloat(parts[1]) || 0, Number.parseFloat(parts[2]) || 0, Number.parseFloat(parts[3]) || 0);
    } else if (cmd === 'g' || cmd === 'o') {
      const name = line.slice(cmd.length).trim();
      if (name) curGroup = name;
    } else if (cmd === 'usemtl') {
      const name = line.slice(cmd.length).trim();
      if (name) curMat = name;
    } else if (cmd === 'f' && parts.length >= 4) {
      const vCount = vArr.length / 3;
      const vtCount = vtArr.length / 2;
      const vnCount = vnArr.length / 3;
      const faceVerts: Array<{vi: number; ti: number; ni: number}> = [];
      for (let i = 1; i < parts.length; i++) {
        const seg = parts[i].split('/');
        const vi = resolveIdx(seg[0], vCount);
        const ti = resolveIdx(seg[1], vtCount);
        const ni = resolveIdx(seg[2], vnCount);
        if (vi >= 0 && vi < vCount) faceVerts.push({vi, ti, ni});
      }
      if (faceVerts.length < 3) continue;

      const bucket = getBucket();
      for (let i = 1; i < faceVerts.length - 1; i++) {
        const tri = [faceVerts[0], faceVerts[i], faceVerts[i + 1]];
        let fnx = 0;
        let fny = 1;
        let fnz = 0;
        if (tri.some((tv) => tv.ni < 0 || tv.ni >= vnCount)) {
          const ax = vArr[tri[0].vi * 3];
          const ay = vArr[tri[0].vi * 3 + 1];
          const az = vArr[tri[0].vi * 3 + 2];
          const bx = vArr[tri[1].vi * 3] - ax;
          const by = vArr[tri[1].vi * 3 + 1] - ay;
          const bz = vArr[tri[1].vi * 3 + 2] - az;
          const cx = vArr[tri[2].vi * 3] - ax;
          const cy = vArr[tri[2].vi * 3 + 1] - ay;
          const cz = vArr[tri[2].vi * 3 + 2] - az;
          const nx = by * cz - bz * cy;
          const ny = bz * cx - bx * cz;
          const nz = bx * cy - by * cx;
          const len = Math.hypot(nx, ny, nz);
          if (len > 1e-6) {
            fnx = nx / len;
            fny = ny / len;
            fnz = nz / len;
          }
        }
        const baseVertex = bucket.positions.length / 3;
        for (const tv of tri) {
          bucket.positions.push(vArr[tv.vi * 3], vArr[tv.vi * 3 + 1], vArr[tv.vi * 3 + 2]);
          if (tv.ni >= 0 && tv.ni < vnCount) {
            bucket.normals.push(vnArr[tv.ni * 3], vnArr[tv.ni * 3 + 1], vnArr[tv.ni * 3 + 2]);
          } else {
            bucket.normals.push(fnx, fny, fnz);
          }
          if (tv.ti >= 0 && tv.ti < vtCount) {
            bucket.uvs.push(vtArr[tv.ti * 2], vtArr[tv.ti * 2 + 1]);
          } else {
            bucket.uvs.push(0, 0);
          }
        }
        bucket.indices.push(baseVertex, baseVertex + 1, baseVertex + 2);
      }
    }
  }
  return Array.from(buckets.values()).filter((b) => b.indices.length > 0);
}

export interface CraftAttachmentInput {
  robloxId?: string;
  hairAttachment?: [number, number, number];
  id: string;
  name: string;
  slot:
    | 'body_parts'
    | 'dynamic_head'
    | 'hair'
    | 'hat'
    | 'face_acc'
    | 'neck'
    | 'shoulder'
    | 'front'
    | 'back'
    | 'waist'
    | 'jacket'
    | 'pants_3d'
    | 'accessory';
  attachBone: 'Head' | 'Torso';
  objText: string;
  mtlText?: string;
  texturesByName: Map<string, {buf: Buffer; mime: 'image/png' | 'image/jpeg'}>;
  yawRotateRad?: number;
  offset?: [number, number, number];
  scale?: number;
  rotYDeg?: number;
}

export interface CraftAvatarGlbInput {
  rigType?: 'R6' | 'R15';
  bodyColors: {
    head: string;
    torso: string;
    arms?: string;
    legs?: string;
    leftArm?: string;
    rightArm?: string;
    leftLeg?: string;
    rightLeg?: string;
  };
  bodyScale?: {
    height?: number;
    width?: number;
    head?: number;
    proportions?: number;
    bodyType?: number;
  };
  /** Optional full BodyParts Bundle OBJ+MTL+textures that completely replaces the default R6 body */
  bodyPartsBundle?: CraftAttachmentInput | null;
  /** Official Roblox R6 base OBJ (Mrgrey1..Mrgrey6) from Shirt/Pants thumbnail-3d if available */
  baseR6ObjText?: string;
  shirtTexture?: {buf: Buffer; mime: 'image/png' | 'image/jpeg'} | null;
  pantsTexture?: {buf: Buffer; mime: 'image/png' | 'image/jpeg'} | null;
  classicFacePng?: Buffer | null;
  dynamicHead?: CraftAttachmentInput | null;
  attachments: CraftAttachmentInput[];
}

/**
 * Assemble a fully rigged Roblox R6 Avatar .glb from real Roblox Marketplace pieces
 * (Classic Shirt, Classic Pants, DynamicHead/Classic Face, 3D Hair, Hats, Accessories, Layered Jackets)
 * with 4 embedded glTF 2.0 animations: Idle, Walk, Wave, Talk.
 */
export function buildCraftedAvatarGlb(input: CraftAvatarGlbInput): {glb: Buffer; meshCount: number; triangleCount: number} {
  const packer = new GlbPacker();
  let meshCount = 0;
  let triangleCount = 0;

  const headMat = packer.addColorMaterial(input.bodyColors.head || '#F5DEC9', 'HeadSkinMat');
  const torsoMat = input.shirtTexture
    ? packer.addTexturedMaterial(input.shirtTexture.buf, input.shirtTexture.mime, 'ShirtTorsoMat')
    : input.pantsTexture
      ? packer.addTexturedMaterial(input.pantsTexture.buf, input.pantsTexture.mime, 'PantsTorsoMat')
      : packer.addColorMaterial(input.bodyColors.torso || '#334155', 'TorsoMat');
  const leftArmHex = input.bodyColors.leftArm || input.bodyColors.arms || input.bodyColors.head || '#F5DEC9';
  const rightArmHex = input.bodyColors.rightArm || input.bodyColors.arms || input.bodyColors.head || '#F5DEC9';
  const leftLegHex = input.bodyColors.leftLeg || input.bodyColors.legs || '#1E293B';
  const rightLegHex = input.bodyColors.rightLeg || input.bodyColors.legs || '#1E293B';

  const leftArmMat = input.shirtTexture
    ? packer.addTexturedMaterial(input.shirtTexture.buf, input.shirtTexture.mime, 'ShirtArmMat')
    : packer.addColorMaterial(leftArmHex, 'LeftArmMat');
  const rightArmMat = input.shirtTexture
    ? leftArmMat
    : packer.addColorMaterial(rightArmHex, 'RightArmMat');
  const leftLegMat = input.pantsTexture
    ? packer.addTexturedMaterial(input.pantsTexture.buf, input.pantsTexture.mime, 'PantsLegMat')
    : packer.addColorMaterial(leftLegHex, 'LeftLegMat');
  const rightLegMat = input.pantsTexture
    ? leftLegMat
    : packer.addColorMaterial(rightLegHex, 'RightLegMat');

  // Official Roblox Avatar Editor Body Scale factors (Height, Width, Head, Proportions, Body Type)
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const scHeight = clamp(input.bodyScale?.height ?? 1.0, 0.7, 1.25);
  const scWidth = clamp(input.bodyScale?.width ?? 1.0, 0.7, 1.25);
  const scHead = clamp(input.bodyScale?.head ?? 1.0, 0.7, 1.35);
  const scProp = clamp(input.bodyScale?.proportions ?? 0.0, 0.0, 1.0);
  const scBodyType = clamp(input.bodyScale?.bodyType ?? 0.0, 0.0, 1.0);

  // Combined effective limb/body multipliers (matches Roblox R15 Proportions & BodyType feel)
  const effW = scWidth * (1 - 0.14 * scProp) * (1 - 0.16 * scBodyType);
  const effD = scWidth * (1 - 0.12 * scProp) * (1 - 0.14 * scBodyType);
  const effH = scHeight * (1 + 0.08 * scProp) * (1 + 0.1 * scBodyType);
  const effHeadS = scHead * (1 - 0.06 * scBodyType);

  // Helper to extract and re-pivot an official Mrgrey R6 group, or fall back to clean box mesh
  const r6Groups = new Map<string, ObjBucket>();
  if (input.baseR6ObjText) {
    for (const b of parseObjBuckets(input.baseR6ObjText)) {
      r6Groups.set(b.groupName, b);
    }
  }

  // Auto-tuck underlying base body meshes slightly inward whenever 3D Layered Clothing covers them,
  // preventing base torso/arms/hands/legs/feet from poking through 3D sleeves, pants, or full-body suits
  // during Idle/Walk/Wave/Talk (skeleton pivots stay 100% unchanged!).
  const quickObjHeight = (objText: string): number => {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const line of objText.split(/\r?\n/)) {
      if (line.startsWith('v ')) {
        const y = Number(line.trim().split(/\s+/)[2]);
        if (Number.isFinite(y)) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return Number.isFinite(minY) && Number.isFinite(maxY) ? maxY - minY : 0;
  };
  let hasJacket3d = false;
  let hasFullSuit3d = false;
  let hasPants3d = false;
  let hasFullPants3d = false;
  let hasFullHeadCover = false;
  for (const att of input.attachments) {
    if (att.slot === 'jacket') {
      hasJacket3d = true;
      if (quickObjHeight(att.objText) >= 3.4) hasFullSuit3d = true;
    } else if (att.slot === 'pants_3d') {
      hasPants3d = true;
      if (quickObjHeight(att.objText) >= 1.6) hasFullPants3d = true;
    } else if (att.slot === 'hat' && att.attachBone === 'Head') {
      const hh = quickObjHeight(att.objText);
      const offY = att.offset?.[1] ?? 0;
      if (hh >= 1.45 && offY <= -0.35) {
        hasFullHeadCover = true;
      }
    }
  }
  const torsoTuckXZ = hasFullSuit3d ? 0.5 : hasJacket3d ? 0.78 : 1.0;
  const armTuckXZ = hasFullSuit3d ? 0.28 : hasJacket3d ? 0.76 : 1.0;
  const armTuckY = hasFullSuit3d ? 0.72 : 1.0;
  const legTuckXZ = hasFullSuit3d ? 0.35 : hasPants3d ? 0.7 : 1.0;
  const legTuckY = hasFullSuit3d ? 0.78 : 1.0;
  const footTuck = hasFullSuit3d ? 0 : hasFullPants3d ? 0.5 : 1.0;

  const buildLimbFromR6OrBox = (
    groupName: string,
    pivot: [number, number, number],
    fallbackBox: [number, number, number, number, number, number],
    matIdx: number,
    meshName: string,
    tuckXZ = 1.0,
    tuckY = 1.0,
  ): number => {
    const bucket = r6Groups.get(groupName);
    let parsed: ParsedMesh;
    if (bucket && bucket.indices.length > 0) {
      const pos = new Float32Array(bucket.positions.length);
      for (let i = 0; i < bucket.positions.length; i += 3) {
        // Official Roblox Mrgrey R6 OBJ sits at Z=[-1..0]; shift Z by +0.5 to center at Z=0
        pos[i] = (bucket.positions[i] - pivot[0]) * tuckXZ;
        pos[i + 1] = (bucket.positions[i + 1] - pivot[1]) * tuckY;
        pos[i + 2] = (bucket.positions[i + 2] + 0.5 - pivot[2]) * tuckXZ;
      }
      parsed = {
        positions: pos,
        normals: new Float32Array(bucket.normals),
        uvs: new Float32Array(bucket.uvs),
        indices: new Uint32Array(bucket.indices),
      };
    } else {
      parsed = makeBoxMesh(
        fallbackBox[0] * tuckXZ,
        fallbackBox[1] * tuckY,
        fallbackBox[2] * tuckXZ,
        fallbackBox[3],
        fallbackBox[4] * tuckY,
        fallbackBox[5],
      );
    }
    meshCount += 1;
    triangleCount += Math.round(parsed.indices.length / 3);
    return packer.addMesh(parsed, matIdx, meshName);
  };

  const isR15 = input.rigType === 'R15';
  const rootChildren: number[] = [1];
  const headChildren: number[] = [];
  const torsoChildren: number[] = isR15 ? [2, 10, 13] : [2, 3, 4, 5, 6];
  const upperTorsoChildren: number[] = [3, 4, 7];
  let torsoPivotY = isR15 ? 2.2 : 3.0;
  let upperTorsoPivotY = 2.4;
  let headHeightForMounts = 1.2;
  let headSize: [number, number, number] = [1.2, 1.2, 1.2];
  let crownY = r6Groups.has('Mrgrey6') ? 1.10121 : 1.2;
  let torsoHeightForMounts = 2.0;
  let skinLArmPivot: [number, number, number] = [1.5, 3.85, 0];
  let skinRArmPivot: [number, number, number] = [-1.5, 3.85, 0];
  let skinLLegPivot: [number, number, number] = [0.5, 2.0, 0];
  let skinRLegPivot: [number, number, number] = [-0.5, 2.0, 0];
  // Extra R15 mid-limb joint pivots (elbows & knees) for 10-bone clothing skinning
  let skinLElbowPivot: [number, number, number] = [1.5, 3.15, 0];
  let skinRElbowPivot: [number, number, number] = [-1.5, 3.15, 0];
  let skinLKneePivot: [number, number, number] = [0.5, 1.15, 0];
  let skinRKneePivot: [number, number, number] = [-0.5, 1.15, 0];

  // Build an R15 box segment with optional UV slicing from an official Mrgrey R6 limb (for Classic 2D Shirt/Pants!)
  const buildR15Segment = (
    sx: number,
    sy: number,
    sz: number,
    cx: number,
    cy: number,
    cz: number,
    matIdx: number,
    meshName: string,
    mrgreyGroup?: string,
    vFracBot = 0,
    vFracTop = 1,
  ): number => {
    const mesh = makeBoxMesh(sx, sy, sz, cx, cy, cz);
    const src = mrgreyGroup ? r6Groups.get(mrgreyGroup) : undefined;
    if (src && src.indices.length > 0 && (input.shirtTexture || input.pantsTexture)) {
      // Exact planar affine UV transfer from each flat cardinal face of Mrgrey R6 onto sliced R15 box segments.
      // Automatically handles Roblox's 90-degree rotated R6 atlas panels, horizontal/vertical mirroring,
      // and excludes chamfer/bevel triangles so adjacent atlas panels never bleed into seams!
      const faceSpecs: Array<{
        n: [number, number, number];
        t1: [number, number, number];
        t2: [number, number, number];
        isCap: boolean;
      }> = [
        {n: [0, 0, 1], t1: [1, 0, 0], t2: [0, 1, 0], isCap: false},
        {n: [0, 0, -1], t1: [-1, 0, 0], t2: [0, 1, 0], isCap: false},
        {n: [0, 1, 0], t1: [1, 0, 0], t2: [0, 0, 1], isCap: true},
        {n: [0, -1, 0], t1: [1, 0, 0], t2: [0, 0, -1], isCap: true},
        {n: [1, 0, 0], t1: [0, 0, -1], t2: [0, 1, 0], isCap: false},
        {n: [-1, 0, 0], t1: [0, 0, 1], t2: [0, 1, 0], isCap: false},
      ];
      const dot3 = (
        ax: number,
        ay: number,
        az: number,
        b: [number, number, number],
      ) => ax * b[0] + ay * b[1] + az * b[2];

      for (let fi = 0; fi < 6; fi++) {
        const spec = faceSpecs[fi];
        const flatTris: Array<[number, number, number]> = [];
        let sMin = Infinity;
        let sMax = -Infinity;
        let tMin = Infinity;
        let tMax = -Infinity;

        for (let ti = 0; ti < src.indices.length; ti += 3) {
          const v0 = src.indices[ti];
          const v1 = src.indices[ti + 1];
          const v2 = src.indices[ti + 2];
          if (
            dot3(src.normals[v0 * 3], src.normals[v0 * 3 + 1], src.normals[v0 * 3 + 2], spec.n) > 0.95 &&
            dot3(src.normals[v1 * 3], src.normals[v1 * 3 + 1], src.normals[v1 * 3 + 2], spec.n) > 0.95 &&
            dot3(src.normals[v2 * 3], src.normals[v2 * 3 + 1], src.normals[v2 * 3 + 2], spec.n) > 0.95
          ) {
            flatTris.push([v0, v1, v2]);
            for (const vi of [v0, v1, v2]) {
              const px = src.positions[vi * 3];
              const py = src.positions[vi * 3 + 1];
              const pz = src.positions[vi * 3 + 2];
              const sv = dot3(px, py, pz, spec.t1);
              const tv = dot3(px, py, pz, spec.t2);
              if (sv < sMin) sMin = sv;
              if (sv > sMax) sMax = sv;
              if (tv < tMin) tMin = tv;
              if (tv > tMax) tMax = tv;
            }
          }
        }
        const sSpan = sMax - sMin;
        const tSpan = tMax - tMin;
        if (flatTris.length === 0 || sSpan < 1e-4 || tSpan < 1e-4) continue;

        // Pick largest-area flat triangle to solve the exact affine map (sNorm, tNorm) -> (u, v)
        let bestTri: [number, number, number] | null = null;
        let bestDet = 0;
        let bestParams:
          | {s0: number; t0: number; u0: number; v0: number; duDs: number; duDt: number; dvDs: number; dvDt: number}
          | null = null;
        for (const tri of flatTris) {
          const pts = tri.map((vi) => {
            const px = src.positions[vi * 3];
            const py = src.positions[vi * 3 + 1];
            const pz = src.positions[vi * 3 + 2];
            return {
              s: (dot3(px, py, pz, spec.t1) - sMin) / sSpan,
              t: (dot3(px, py, pz, spec.t2) - tMin) / tSpan,
              u: src.uvs[vi * 2],
              v: src.uvs[vi * 2 + 1],
            };
          });
          const ds1 = pts[1].s - pts[0].s;
          const dt1 = pts[1].t - pts[0].t;
          const ds2 = pts[2].s - pts[0].s;
          const dt2 = pts[2].t - pts[0].t;
          const det = ds1 * dt2 - dt1 * ds2;
          if (Math.abs(det) > Math.abs(bestDet)) {
            bestDet = det;
            bestTri = tri;
            bestParams = {
              s0: pts[0].s,
              t0: pts[0].t,
              u0: pts[0].u,
              v0: pts[0].v,
              duDs: ((pts[1].u - pts[0].u) * dt2 - (pts[2].u - pts[0].u) * dt1) / det,
              duDt: (ds1 * (pts[2].u - pts[0].u) - ds2 * (pts[1].u - pts[0].u)) / det,
              dvDs: ((pts[1].v - pts[0].v) * dt2 - (pts[2].v - pts[0].v) * dt1) / det,
              dvDt: (ds1 * (pts[2].v - pts[0].v) - ds2 * (pts[1].v - pts[0].v)) / det,
            };
          }
        }
        if (!bestTri || !bestParams || Math.abs(bestDet) < 1e-6) continue;

        // Evaluate exact UVs at the 4 corners of makeBoxMesh face fi
        const base = fi * 4;
        let boxSMin = Infinity;
        let boxSMax = -Infinity;
        let boxTMin = Infinity;
        let boxTMax = -Infinity;
        const boxST: Array<[number, number]> = [];
        for (let ci = 0; ci < 4; ci++) {
          const vi = base + ci;
          const sv = dot3(mesh.positions[vi * 3], mesh.positions[vi * 3 + 1], mesh.positions[vi * 3 + 2], spec.t1);
          const tv = dot3(mesh.positions[vi * 3], mesh.positions[vi * 3 + 1], mesh.positions[vi * 3 + 2], spec.t2);
          boxST.push([sv, tv]);
          if (sv < boxSMin) boxSMin = sv;
          if (sv > boxSMax) boxSMax = sv;
          if (tv < boxTMin) boxTMin = tv;
          if (tv > boxTMax) boxTMax = tv;
        }
        const bSSpan = Math.max(1e-5, boxSMax - boxSMin);
        const bTSpan = Math.max(1e-5, boxTMax - boxTMin);
        for (let ci = 0; ci < 4; ci++) {
          const sNorm = (boxST[ci][0] - boxSMin) / bSSpan;
          const rawTNorm = (boxST[ci][1] - boxTMin) / bTSpan;
          const tNorm = spec.isCap ? rawTNorm : vFracBot + (vFracTop - vFracBot) * rawTNorm;
          const u = bestParams.u0 + bestParams.duDs * (sNorm - bestParams.s0) + bestParams.duDt * (tNorm - bestParams.t0);
          const v = bestParams.v0 + bestParams.dvDs * (sNorm - bestParams.s0) + bestParams.dvDt * (tNorm - bestParams.t0);
          mesh.uvs[(base + ci) * 2] = u;
          mesh.uvs[(base + ci) * 2 + 1] = v;
        }
      }
    }
    meshCount += 1;
    triangleCount += Math.round(mesh.indices.length / 3);
    return packer.addMesh(mesh, matIdx, meshName);
  };

  // ==================== PATH A: CUSTOM BODYPARTS BUNDLE (REPLACES DEFAULT R6 BODY!) ====================
  if (input.bodyPartsBundle) {
    const bp = input.bodyPartsBundle;
    const rawBuckets = parseObjBuckets(bp.objText);
    const mtlDefs = bp.mtlText ? parseMtlText(bp.mtlText) : new Map<string, MtlMaterialDef>();

    // Compute global AABB of BodyParts bundle
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const b of rawBuckets) {
      for (let i = 0; i < b.positions.length; i += 3) {
        const x = b.positions[i];
        const y = b.positions[i + 1];
        const z = b.positions[i + 2];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const rawH = Math.max(0.5, maxY - minY);
    const rawW = Math.max(0.5, maxX - minX);
    // Keep authentic bundle height (e.g. 4.0 studs for Mini Cute R6 Blocky), only clamp extreme scales
    const userScale = bp.scale && bp.scale > 0 ? bp.scale : 1.0;
    const bodyScale = (rawH > 9.0 ? 5.1 / rawH : rawH < 1.2 ? 3.5 / rawH : 1.0) * userScale;
    const H = rawH * bodyScale;
    const W = rawW * bodyScale;

    // Snap cardinal front axis (0 or PI) so 3/4 Roblox preview camera never tilts the body diagonally!
    const rawYaw = bp.yawRotateRad || 0;
    const cardinalYaw = Math.abs(rawYaw) > Math.PI / 2 ? Math.PI : 0;
    const cosY = Math.cos(cardinalYaw);
    const sinY = Math.sin(cardinalYaw);

    type BoneSlot = 'Head' | 'Torso' | 'LeftShoulder' | 'RightShoulder' | 'LeftHip' | 'RightHip';
    interface NormBucket {
      groupName: string;
      matName: string;
      positions: Float32Array;
      normals: Float32Array;
      uvs: Float32Array;
      indices: Uint32Array;
      min: [number, number, number];
      max: [number, number, number];
      center: [number, number, number];
      bone: BoneSlot;
    }

    const normBuckets: NormBucket[] = [];
    for (const b of rawBuckets) {
      const pos = new Float32Array(b.positions.length);
      const norm = new Float32Array(b.normals.length);
      let bMinX = Infinity, bMaxX = -Infinity, bMinY = Infinity, bMaxY = -Infinity, bMinZ = Infinity, bMaxZ = -Infinity;

      for (let i = 0; i < b.positions.length; i += 3) {
        const dx = (b.positions[i] - cx) * bodyScale;
        const dy = (b.positions[i + 1] - minY) * bodyScale;
        const dz = (b.positions[i + 2] - cz) * bodyScale;
        const rx = dx * cosY + dz * sinY;
        const ry = dy;
        const rz = -dx * sinY + dz * cosY;
        pos[i] = rx;
        pos[i + 1] = ry;
        pos[i + 2] = rz;
        if (rx < bMinX) bMinX = rx;
        if (rx > bMaxX) bMaxX = rx;
        if (ry < bMinY) bMinY = ry;
        if (ry > bMaxY) bMaxY = ry;
        if (rz < bMinZ) bMinZ = rz;
        if (rz > bMaxZ) bMaxZ = rz;

        const nx = b.normals[i];
        const ny = b.normals[i + 1];
        const nz = b.normals[i + 2];
        norm[i] = nx * cosY + nz * sinY;
        norm[i + 1] = ny;
        norm[i + 2] = -nx * sinY + nz * cosY;
      }

      const gcx = (bMinX + bMaxX) / 2;
      const gcy = (bMinY + bMaxY) / 2;
      const gcz = (bMinZ + bMaxZ) / 2;

      // Spatially classify each OBJ group (works for both 15-part R15 & 6-part R6 bundles!)
      let bone: BoneSlot = 'Torso';
      if (gcy >= H * 0.7 && Math.abs(gcx) < W * 0.24) {
        bone = 'Head';
      } else if (gcy < H * 0.41) {
        bone = gcx >= 0 ? 'LeftHip' : 'RightHip';
      } else if (gcx > W * 0.23) {
        bone = 'LeftShoulder';
      } else if (gcx < -W * 0.23) {
        bone = 'RightShoulder';
      } else {
        bone = 'Torso';
      }

      normBuckets.push({
        groupName: b.groupName,
        matName: b.matName,
        positions: pos,
        normals: norm,
        uvs: new Float32Array(b.uvs),
        indices: new Uint32Array(b.indices),
        min: [bMinX, bMinY, bMinZ],
        max: [bMaxX, bMaxY, bMaxZ],
        center: [gcx, gcy, gcz],
        bone,
      });
    }

    const boneBounds = (bone: BoneSlot) => {
      const list = normBuckets.filter((b) => b.bone === bone);
      if (list.length === 0) return null;
      return {
        minX: Math.min(...list.map((b) => b.min[0])),
        maxX: Math.max(...list.map((b) => b.max[0])),
        minY: Math.min(...list.map((b) => b.min[1])),
        maxY: Math.max(...list.map((b) => b.max[1])),
        minZ: Math.min(...list.map((b) => b.min[2])),
        maxZ: Math.max(...list.map((b) => b.max[2])),
      };
    };

    const tB = boneBounds('Torso');
    const hB = boneBounds('Head');
    const lAB = boneBounds('LeftShoulder');
    const rAB = boneBounds('RightShoulder');
    const lLB = boneBounds('LeftHip');
    const rLB = boneBounds('RightHip');

    torsoPivotY = tB ? (tB.minY + tB.maxY) / 2 : H * 0.54;
    torsoHeightForMounts = tB ? Math.max(0.6, tB.maxY - tB.minY) : H * 0.35;
    headHeightForMounts = hB ? Math.max(0.5, hB.maxY - hB.minY) : H * 0.28;

    if (hB) {
      headSize = [Math.max(.5,hB.maxX-hB.minX),headHeightForMounts,Math.max(.5,hB.maxZ-hB.minZ)];
      crownY = headHeightForMounts;
    }
    const headWorldPivot: [number, number, number] = [0, hB ? hB.minY : tB ? tB.maxY : H * 0.72, 0];
    const lArmWorldPivot: [number, number, number] = [
      lAB ? lAB.minX + (lAB.maxX - lAB.minX) * 0.25 : W * 0.36,
      lAB ? lAB.maxY - (lAB.maxY - lAB.minY) * 0.14 : torsoPivotY + torsoHeightForMounts * 0.4,
      0,
    ];
    const rArmWorldPivot: [number, number, number] = [
      rAB ? rAB.maxX - (rAB.maxX - rAB.minX) * 0.25 : -W * 0.36,
      rAB ? rAB.maxY - (rAB.maxY - rAB.minY) * 0.14 : torsoPivotY + torsoHeightForMounts * 0.4,
      0,
    ];
    const lLegWorldPivot: [number, number, number] = [
      lLB ? (lLB.minX + lLB.maxX) / 2 : W * 0.16,
      lLB ? lLB.maxY : torsoPivotY - torsoHeightForMounts * 0.5,
      0,
    ];
    const rLegWorldPivot: [number, number, number] = [
      rLB ? (rLB.minX + rLB.maxX) / 2 : -W * 0.16,
      rLB ? rLB.maxY : torsoPivotY - torsoHeightForMounts * 0.5,
      0,
    ];

    skinLArmPivot = lArmWorldPivot;
    skinRArmPivot = rArmWorldPivot;
    skinLLegPivot = lLegWorldPivot;
    skinRLegPivot = rLegWorldPivot;

    const lArmChildren: number[] = [];
    const rArmChildren: number[] = [];
    const lLegChildren: number[] = [];
    const rLegChildren: number[] = [];

    // Push base rig skeleton nodes first
    if (isR15) {
      upperTorsoPivotY = tB ? tB.minY + (tB.maxY - tB.minY) * 0.22 : torsoPivotY + 0.1;
      torsoPivotY = tB ? tB.minY + (tB.maxY - tB.minY) * 0.12 : H * 0.43;
      skinLElbowPivot = [
        lArmWorldPivot[0],
        lAB ? lAB.minY + (lAB.maxY - lAB.minY) * 0.52 : lArmWorldPivot[1] - 0.7,
        0,
      ];
      skinRElbowPivot = [
        rArmWorldPivot[0],
        rAB ? rAB.minY + (rAB.maxY - rAB.minY) * 0.52 : rArmWorldPivot[1] - 0.7,
        0,
      ];
      skinLKneePivot = [
        lLegWorldPivot[0],
        lLB ? lLB.minY + (lLB.maxY - lLB.minY) * 0.55 : lLegWorldPivot[1] - 0.85,
        0,
      ];
      skinRKneePivot = [
        rLegWorldPivot[0],
        rLB ? rLB.minY + (rLB.maxY - rLB.minY) * 0.55 : rLegWorldPivot[1] - 0.85,
        0,
      ];
      packer.nodes.push(
        {name: 'AvatarRoot', children: rootChildren}, // 0
        {name: 'LowerTorso', translation: [0, torsoPivotY, 0], children: torsoChildren}, // 1
        {name: 'UpperTorso', translation: [0, upperTorsoPivotY - torsoPivotY, 0], children: upperTorsoChildren}, // 2
        {name: 'Head', translation: [headWorldPivot[0], headWorldPivot[1] - upperTorsoPivotY, headWorldPivot[2]], children: headChildren}, // 3
        {name: 'LeftUpperArm', translation: [lArmWorldPivot[0], lArmWorldPivot[1] - upperTorsoPivotY, lArmWorldPivot[2]], children: [5, ...lArmChildren]}, // 4
        {name: 'LeftLowerArm', translation: [0, skinLElbowPivot[1] - lArmWorldPivot[1], 0], children: [6]}, // 5
        {name: 'LeftHand', translation: [0, -0.75, 0]}, // 6
        {name: 'RightUpperArm', translation: [rArmWorldPivot[0], rArmWorldPivot[1] - upperTorsoPivotY, rArmWorldPivot[2]], children: [8, ...rArmChildren]}, // 7
        {name: 'RightLowerArm', translation: [0, skinRElbowPivot[1] - rArmWorldPivot[1], 0], children: [9]}, // 8
        {name: 'RightHand', translation: [0, -0.75, 0]}, // 9
        {name: 'LeftUpperLeg', translation: [lLegWorldPivot[0], lLegWorldPivot[1] - torsoPivotY, lLegWorldPivot[2]], children: [11, ...lLegChildren]}, // 10
        {name: 'LeftLowerLeg', translation: [0, skinLKneePivot[1] - lLegWorldPivot[1], 0], children: [12]}, // 11
        {name: 'LeftFoot', translation: [0, -0.75, 0]}, // 12
        {name: 'RightUpperLeg', translation: [rLegWorldPivot[0], rLegWorldPivot[1] - torsoPivotY, rLegWorldPivot[2]], children: [14, ...rLegChildren]}, // 13
        {name: 'RightLowerLeg', translation: [0, skinRKneePivot[1] - rLegWorldPivot[1], 0], children: [15]}, // 14
        {name: 'RightFoot', translation: [0, -0.75, 0]}, // 15
      );
    } else {
      packer.nodes.push(
        {name: 'AvatarRoot', children: rootChildren}, // 0
        {name: 'Torso', translation: [0, torsoPivotY, 0], children: torsoChildren}, // 1
        {name: 'Head', translation: [headWorldPivot[0], headWorldPivot[1] - torsoPivotY, headWorldPivot[2]], children: headChildren}, // 2
        {name: 'LeftShoulder', translation: [lArmWorldPivot[0], lArmWorldPivot[1] - torsoPivotY, lArmWorldPivot[2]], children: lArmChildren}, // 3
        {name: 'RightShoulder', translation: [rArmWorldPivot[0], rArmWorldPivot[1] - torsoPivotY, rArmWorldPivot[2]], children: rArmChildren}, // 4
        {name: 'LeftHip', translation: [lLegWorldPivot[0], lLegWorldPivot[1] - torsoPivotY, lLegWorldPivot[2]], children: lLegChildren}, // 5
        {name: 'RightHip', translation: [rLegWorldPivot[0], rLegWorldPivot[1] - torsoPivotY, rLegWorldPivot[2]], children: rLegChildren}, // 6
      );
    }

    const bpMatCache = new Map<string, number>();
    const getBpMaterial = (matName: string, bone: BoneSlot): number => {
      // If user explicitly equipped Shirt or Pants on a BodyParts bundle, allow color/texture cleanly
      if (input.shirtTexture && (bone === 'Torso' || bone === 'LeftShoulder' || bone === 'RightShoulder')) {
        return torsoMat;
      }
      if (input.pantsTexture && (bone === 'LeftHip' || bone === 'RightHip')) {
        return leftLegMat;
      }
      const cacheKey = `${matName}:${bone}`;
      const existing = bpMatCache.get(cacheKey);
      if (existing !== undefined) return existing;

      const def = mtlDefs.get(matName);
      const tex = findTextureBuffer(def?.mapKd, bp.texturesByName);
      let finalBuf = tex?.buf;
      let finalKey = tex?.key;
      // Solid body parts: composite RGBA PNG over Kd color & force OPAQUE so solid limbs never get alpha-cutout holes!
      if (tex?.buf && tex.mime === 'image/png') {
        const bgRgb: [number, number, number] = def ? def.kd : [0.75, 0.75, 0.75];
        finalBuf = compositePngOverRgb(tex.buf, bgRgb);
        finalKey = `bp:${tex.key}:${bgRgb.join(',')}`;
      }
      const idx = packer.addPbrMaterial({
        name: `BP_${matName}_${bone}`,
        colorRgb: def ? def.kd : [0.82, 0.82, 0.82],
        texKey: finalKey,
        texBuf: finalBuf,
        texMime: tex?.mime,
        alphaMode: 'OPAQUE',
        doubleSided: false,
      });
      bpMatCache.set(cacheKey, idx);
      return idx;
    };

    const pivotByBone: Record<BoneSlot, [number, number, number]> = {
      Torso: [0, isR15 ? upperTorsoPivotY : torsoPivotY, 0],
      Head: headWorldPivot,
      LeftShoulder: lArmWorldPivot,
      RightShoulder: rArmWorldPivot,
      LeftHip: lLegWorldPivot,
      RightHip: rLegWorldPivot,
    };
    const childListByBone: Record<BoneSlot, number[]> = {
      Torso: isR15 ? upperTorsoChildren : torsoChildren,
      Head: headChildren,
      LeftShoulder: lArmChildren,
      RightShoulder: rArmChildren,
      LeftHip: lLegChildren,
      RightHip: rLegChildren,
    };

    for (const nb of normBuckets) {
      // If user explicitly added a custom DynamicHead, skip the bundle's default Head meshes
      if (nb.bone === 'Head' && input.dynamicHead) continue;

      const piv = pivotByBone[nb.bone];
      const localPos = new Float32Array(nb.positions.length);
      for (let i = 0; i < nb.positions.length; i += 3) {
        localPos[i] = nb.positions[i] - piv[0];
        localPos[i + 1] = nb.positions[i + 1] - piv[1];
        localPos[i + 2] = nb.positions[i + 2] - piv[2];
      }
      const matIdx = getBpMaterial(nb.matName, nb.bone);
      const meshIdx = packer.addMesh(
        {positions: localPos, normals: nb.normals, uvs: nb.uvs, indices: nb.indices},
        matIdx,
        `BP_${nb.bone}_${nb.groupName}`,
      );
      const nodeIdx = packer.nodes.length;
      packer.nodes.push({name: `BP_${nb.bone}_${nb.groupName}`, mesh: meshIdx});
      childListByBone[nb.bone].push(nodeIdx);
      meshCount += 1;
      triangleCount += Math.round(nb.indices.length / 3);
    }

    // Optional Classic 2D Face Decal on BodyParts Head
    if (!input.dynamicHead && input.classicFacePng) {
      const faceMat = packer.addPbrMaterial({
        name: 'ClassicFaceMat',
        texKey: `face:${input.classicFacePng.length}`,
        texBuf: input.classicFacePng,
        texMime: 'image/png',
        alphaMode: 'BLEND',
        doubleSided: false,
      });
      const headRad = hB ? Math.max(0.35, (hB.maxZ - hB.minZ) / 2 + 0.025) : 0.625;
      const faceMesh = packer.addMesh(
        makeCurvedFaceDecalMesh(headRad, 1.25, headHeightForMounts * 0.72, headHeightForMounts * 0.48),
        faceMat,
        'ClassicFaceMesh',
      );
      const faceNodeIdx = packer.nodes.length;
      packer.nodes.push({name: 'ClassicFaceDecal', mesh: faceMesh});
      headChildren.push(faceNodeIdx);
      meshCount += 1;
      triangleCount += 24;
    }

    if (isR15) {
      if (lArmChildren.length > 0) (packer.nodes[4] as {children: number[]}).children = [5, ...lArmChildren];
      if (rArmChildren.length > 0) (packer.nodes[7] as {children: number[]}).children = [8, ...rArmChildren];
      if (lLegChildren.length > 0) (packer.nodes[10] as {children: number[]}).children = [11, ...lLegChildren];
      if (rLegChildren.length > 0) (packer.nodes[13] as {children: number[]}).children = [14, ...rLegChildren];
    } else {
      if (lArmChildren.length === 0) delete (packer.nodes[3] as {children?: number[]}).children;
      if (rArmChildren.length === 0) delete (packer.nodes[4] as {children?: number[]}).children;
      if (lLegChildren.length === 0) delete (packer.nodes[5] as {children?: number[]}).children;
      if (rLegChildren.length === 0) delete (packer.nodes[6] as {children?: number[]}).children;
    }
  } else if (isR15) {
    // ==================== PATH B-R15: AUTHENTIC 15-PART ROBLOX R15 BLOCKY RIG ====================
    // Proportions match official Roblox R15 Blocky scaled by user's Body Scale sliders (feet stay at y = 0!)
    torsoPivotY = 2.2 * effH;
    upperTorsoPivotY = 2.4 * effH;
    torsoHeightForMounts = 2.0 * effH;
    headHeightForMounts = 1.2;
    skinLArmPivot = [1.5 * effW, 3.85 * effH, 0];
    skinRArmPivot = [-1.5 * effW, 3.85 * effH, 0];
    skinLElbowPivot = [1.5 * effW, 3.15 * effH, 0];
    skinRElbowPivot = [-1.5 * effW, 3.15 * effH, 0];
    skinLLegPivot = [0.5 * effW, 2.0 * effH, 0];
    skinRLegPivot = [-0.5 * effW, 2.0 * effH, 0];
    skinLKneePivot = [0.5 * effW, 1.15 * effH, 0];
    skinRKneePivot = [-0.5 * effW, 1.15 * effH, 0];

    const lowerTorsoMesh = buildR15Segment(2.0 * effW * torsoTuckXZ, 0.4 * effH, 1.0 * effD * torsoTuckXZ, 0, 0, 0, torsoMat, 'LowerTorsoMesh', 'Mrgrey5', 0, 0.2);
    const upperTorsoMesh = buildR15Segment(2.0 * effW * torsoTuckXZ, 1.6 * effH, 1.0 * effD * torsoTuckXZ, 0, 0.8 * effH, 0, torsoMat, 'UpperTorsoMesh', 'Mrgrey5', 0.2, 1.0);
    const headMesh =
      input.dynamicHead || hasFullHeadCover
        ? undefined
        : buildLimbFromR6OrBox('Mrgrey6', [0, 4.0, 0], [1.2, 1.2, 1.2, 0, 0.6, 0], headMat, 'HeadMesh');

    const lUArmMesh = buildR15Segment(0.98 * effW * armTuckXZ, 0.85 * effH * armTuckY, 0.98 * effD * armTuckXZ, 0, -0.275 * effH * armTuckY, 0, leftArmMat, 'LeftUpperArmMesh', 'Mrgrey4', 0.575, 1.0);
    const lLArmMesh = buildR15Segment(0.95 * effW * armTuckXZ, 0.85 * effH * armTuckY, 0.95 * effD * armTuckXZ, 0, -0.425 * effH * armTuckY, 0, leftArmMat, 'LeftLowerArmMesh', 'Mrgrey4', 0.15, 0.575);
    const lHandMesh = hasFullSuit3d
      ? undefined
      : buildR15Segment(0.92 * effW, 0.3 * effH, 0.92 * effD, 0, -0.15 * effH, 0, leftArmMat, 'LeftHandMesh', 'Mrgrey4', 0, 0.15);

    const rUArmMesh = buildR15Segment(0.98 * effW * armTuckXZ, 0.85 * effH * armTuckY, 0.98 * effD * armTuckXZ, 0, -0.275 * effH * armTuckY, 0, rightArmMat, 'RightUpperArmMesh', 'Mrgrey3', 0.575, 1.0);
    const rLArmMesh = buildR15Segment(0.95 * effW * armTuckXZ, 0.85 * effH * armTuckY, 0.95 * effD * armTuckXZ, 0, -0.425 * effH * armTuckY, 0, rightArmMat, 'RightLowerArmMesh', 'Mrgrey3', 0.15, 0.575);
    const rHandMesh = hasFullSuit3d
      ? undefined
      : buildR15Segment(0.92 * effW, 0.3 * effH, 0.92 * effD, 0, -0.15 * effH, 0, rightArmMat, 'RightHandMesh', 'Mrgrey3', 0, 0.15);

    const lULegMesh = buildR15Segment(0.98 * effW * legTuckXZ, 0.85 * effH * legTuckY, 0.98 * effD * legTuckXZ, 0, -0.425 * effH * legTuckY, 0, leftLegMat, 'LeftUpperLegMesh', 'Mrgrey2', 0.575, 1.0);
    const lLLegMesh = buildR15Segment(0.95 * effW * legTuckXZ, 0.85 * effH * legTuckY, 0.95 * effD * legTuckXZ, 0, -0.425 * effH * legTuckY, 0, leftLegMat, 'LeftLowerLegMesh', 'Mrgrey2', 0.15, 0.575);
    const lFootMesh =
      footTuck <= 0
        ? undefined
        : buildR15Segment(0.96 * effW * footTuck, 0.3 * effH * footTuck, 0.98 * effD * footTuck, 0, -0.15 * effH * footTuck, 0, leftLegMat, 'LeftFootMesh', 'Mrgrey2', 0, 0.15);

    const rULegMesh = buildR15Segment(0.98 * effW * legTuckXZ, 0.85 * effH * legTuckY, 0.98 * effD * legTuckXZ, 0, -0.425 * effH * legTuckY, 0, rightLegMat, 'RightUpperLegMesh', 'Mrgrey1', 0.575, 1.0);
    const rLLegMesh = buildR15Segment(0.95 * effW * legTuckXZ, 0.85 * effH * legTuckY, 0.95 * effD * legTuckXZ, 0, -0.425 * effH * legTuckY, 0, rightLegMat, 'RightLowerLegMesh', 'Mrgrey1', 0.15, 0.575);
    const rFootMesh =
      footTuck <= 0
        ? undefined
        : buildR15Segment(0.96 * effW * footTuck, 0.3 * effH * footTuck, 0.98 * effD * footTuck, 0, -0.15 * effH * footTuck, 0, rightLegMat, 'RightFootMesh', 'Mrgrey1', 0, 0.15);

    packer.nodes.push(
      {name: 'AvatarRoot', children: rootChildren}, // 0
      {name: 'LowerTorso', mesh: lowerTorsoMesh, translation: [0, torsoPivotY, 0], children: torsoChildren}, // 1
      {name: 'UpperTorso', mesh: upperTorsoMesh, translation: [0, 0.2 * effH, 0], children: upperTorsoChildren}, // 2
      headMesh !== undefined
        ? {name: 'Head', mesh: headMesh, translation: [0, 1.6 * effH, 0], scale: [effHeadS, effHeadS, effHeadS], children: headChildren}
        : {name: 'Head', translation: [0, 1.6 * effH, 0], scale: [effHeadS, effHeadS, effHeadS], children: headChildren}, // 3
      {name: 'LeftUpperArm', mesh: lUArmMesh, translation: [1.5 * effW, 1.45 * effH, 0], children: [5]}, // 4
      {name: 'LeftLowerArm', mesh: lLArmMesh, translation: [0, -0.7 * effH, 0], children: [6]}, // 5
      lHandMesh !== undefined
        ? {name: 'LeftHand', mesh: lHandMesh, translation: [0, -0.85 * effH, 0]}
        : {name: 'LeftHand', translation: [0, -0.85 * effH, 0]}, // 6
      {name: 'RightUpperArm', mesh: rUArmMesh, translation: [-1.5 * effW, 1.45 * effH, 0], children: [8]}, // 7
      {name: 'RightLowerArm', mesh: rLArmMesh, translation: [0, -0.7 * effH, 0], children: [9]}, // 8
      rHandMesh !== undefined
        ? {name: 'RightHand', mesh: rHandMesh, translation: [0, -0.85 * effH, 0]}
        : {name: 'RightHand', translation: [0, -0.85 * effH, 0]}, // 9
      {name: 'LeftUpperLeg', mesh: lULegMesh, translation: [0.5 * effW, -0.2 * effH, 0], children: [11]}, // 10
      {name: 'LeftLowerLeg', mesh: lLLegMesh, translation: [0, -0.85 * effH, 0], children: [12]}, // 11
      lFootMesh !== undefined
        ? {name: 'LeftFoot', mesh: lFootMesh, translation: [0, -0.85 * effH, 0]}
        : {name: 'LeftFoot', translation: [0, -0.85 * effH, 0]}, // 12
      {name: 'RightUpperLeg', mesh: rULegMesh, translation: [-0.5 * effW, -0.2 * effH, 0], children: [14]}, // 13
      {name: 'RightLowerLeg', mesh: rLLegMesh, translation: [0, -0.85 * effH, 0], children: [15]}, // 14
      rFootMesh !== undefined
        ? {name: 'RightFoot', mesh: rFootMesh, translation: [0, -0.85 * effH, 0]}
        : {name: 'RightFoot', translation: [0, -0.85 * effH, 0]}, // 15
    );

    if (!input.dynamicHead && input.classicFacePng) {
      const faceMat = packer.addPbrMaterial({
        name: 'ClassicFaceMat',
        texKey: `face:${input.classicFacePng.length}`,
        texBuf: input.classicFacePng,
        texMime: 'image/png',
        alphaMode: 'BLEND',
        doubleSided: false,
      });
      const faceMesh = packer.addMesh(makeCurvedFaceDecalMesh(), faceMat, 'ClassicFaceMesh');
      const faceNodeIdx = packer.nodes.length;
      packer.nodes.push({name: 'ClassicFaceDecal', mesh: faceMesh});
      headChildren.push(faceNodeIdx);
      meshCount += 1;
      triangleCount += 24;
    }
  } else {
    // ==================== PATH B: STANDARD OFFICIAL R6 BODY (Mrgrey1..6 or Box) ====================
    torsoPivotY = 3.0 * effH;
    torsoHeightForMounts = 2.0 * effH;
    headHeightForMounts = 1.2;
    skinLArmPivot = [1.5 * effW, 3.85 * effH, 0];
    skinRArmPivot = [-1.5 * effW, 3.85 * effH, 0];
    skinLLegPivot = [0.5 * effW, 2.0 * effH, 0];
    skinRLegPivot = [-0.5 * effW, 2.0 * effH, 0];

    const torsoMesh = buildLimbFromR6OrBox('Mrgrey5', [0, 3.0, 0], [2.0, 2.0, 1.0, 0, 0, 0], torsoMat, 'TorsoMesh', torsoTuckXZ, 1.0);
    const headMesh =
      input.dynamicHead || hasFullHeadCover
        ? undefined
        : buildLimbFromR6OrBox('Mrgrey6', [0, 4.0, 0], [1.2, 1.2, 1.2, 0, 0.6, 0], headMat, 'HeadMesh');
    const lArmMesh = buildLimbFromR6OrBox('Mrgrey4', [1.5, 3.85, 0], [0.98, 2.0, 0.98, 0, -0.85, 0], leftArmMat, 'LeftArmMesh', armTuckXZ, hasFullSuit3d ? 0.88 : 1.0);
    const rArmMesh = buildLimbFromR6OrBox('Mrgrey3', [-1.5, 3.85, 0], [0.98, 2.0, 0.98, 0, -0.85, 0], rightArmMat, 'RightArmMesh', armTuckXZ, hasFullSuit3d ? 0.88 : 1.0);
    const lLegMesh = buildLimbFromR6OrBox('Mrgrey2', [0.5, 2.0, 0], [0.98, 2.0, 0.98, 0, -1.0, 0], leftLegMat, 'LeftLegMesh', legTuckXZ, hasFullSuit3d || hasFullPants3d ? 0.9 : 1.0);
    const rLegMesh = buildLimbFromR6OrBox('Mrgrey1', [-0.5, 2.0, 0], [0.98, 2.0, 0.98, 0, -1.0, 0], rightLegMat, 'RightLegMesh', legTuckXZ, hasFullSuit3d || hasFullPants3d ? 0.9 : 1.0);

    // Classic 2D Face Decal on base R6 Head (when no 3D DynamicHead replaces it)
    if (!input.dynamicHead && input.classicFacePng) {
      const faceMat = packer.addPbrMaterial({
        name: 'ClassicFaceMat',
        texKey: `face:${input.classicFacePng.length}`,
        texBuf: input.classicFacePng,
        texMime: 'image/png',
        alphaMode: 'BLEND',
        doubleSided: false,
      });
      const faceMesh = packer.addMesh(makeCurvedFaceDecalMesh(), faceMat, 'ClassicFaceMesh');
      const faceNodeIdx = 7; // pushed right after node 6
      headChildren.push(faceNodeIdx);
      meshCount += 1;
      triangleCount += 24;

      packer.nodes.push(
        {name: 'AvatarRoot', children: rootChildren}, // 0
        {name: 'Torso', mesh: torsoMesh, translation: [0, torsoPivotY, 0], scale: [effW, effH, effD], children: torsoChildren}, // 1
        {name: 'Head', mesh: headMesh, translation: [0, 1.0, 0], scale: [effHeadS / effW, effHeadS / effH, effHeadS / effD], children: headChildren}, // 2
        {name: 'LeftShoulder', mesh: lArmMesh, translation: [1.5, 0.85, 0]}, // 3
        {name: 'RightShoulder', mesh: rArmMesh, translation: [-1.5, 0.85, 0]}, // 4
        {name: 'LeftHip', mesh: lLegMesh, translation: [0.5, -1.0, 0]}, // 5
        {name: 'RightHip', mesh: rLegMesh, translation: [-0.5, -1.0, 0]}, // 6
        {name: 'ClassicFaceDecal', mesh: faceMesh}, // 7
      );
    } else {
      packer.nodes.push(
        {name: 'AvatarRoot', children: rootChildren}, // 0
        {name: 'Torso', mesh: torsoMesh, translation: [0, torsoPivotY, 0], scale: [effW, effH, effD], children: torsoChildren}, // 1
        headMesh !== undefined
          ? {name: 'Head', mesh: headMesh, translation: [0, 1.0, 0], scale: [effHeadS / effW, effHeadS / effH, effHeadS / effD], children: headChildren}
          : {name: 'Head', translation: [0, 1.0, 0], scale: [effHeadS / effW, effHeadS / effH, effHeadS / effD], children: headChildren}, // 2
        {name: 'LeftShoulder', mesh: lArmMesh, translation: [1.5, 0.85, 0]}, // 3
        {name: 'RightShoulder', mesh: rArmMesh, translation: [-1.5, 0.85, 0]}, // 4
        {name: 'LeftHip', mesh: lLegMesh, translation: [0.5, -1.0, 0]}, // 5
        {name: 'RightHip', mesh: rLegMesh, translation: [-0.5, -1.0, 0]}, // 6
      );
    }
  }

  // Lazily build a shared glTF skin (10-bone R15 or 5-bone R6) so 3D Layered Clothing bends & moves cleanly with limbs!
  let clothingSkinIdx: number | null = null;
  const ensureClothingSkin = (): number => {
    if (clothingSkinIdx !== null) return clothingSkinIdx;
    const pivots: Array<[number, number, number]> = isR15
      ? [
          [0, torsoPivotY, 0], // 0 -> node 1 (LowerTorso)
          [0, upperTorsoPivotY, 0], // 1 -> node 2 (UpperTorso)
          skinLArmPivot, // 2 -> node 4 (LeftUpperArm)
          skinLElbowPivot, // 3 -> node 5 (LeftLowerArm)
          skinRArmPivot, // 4 -> node 7 (RightUpperArm)
          skinRElbowPivot, // 5 -> node 8 (RightLowerArm)
          skinLLegPivot, // 6 -> node 10 (LeftUpperLeg)
          skinLKneePivot, // 7 -> node 11 (LeftLowerLeg)
          skinRLegPivot, // 8 -> node 13 (RightUpperLeg)
          skinRKneePivot, // 9 -> node 14 (RightLowerLeg)
        ]
      : [
          [0, torsoPivotY, 0], // 0 -> node 1 (Torso)
          skinLArmPivot, // 1 -> node 3 (LeftShoulder)
          skinRArmPivot, // 2 -> node 4 (RightShoulder)
          skinLLegPivot, // 3 -> node 5 (LeftHip)
          skinRLegPivot, // 4 -> node 6 (RightHip)
        ];
    const joints = isR15 ? [1, 2, 4, 5, 7, 8, 10, 11, 13, 14] : [1, 3, 4, 5, 6];
    const ibms = new Float32Array(pivots.length * 16);
    for (let j = 0; j < pivots.length; j++) {
      const [px, py, pz] = pivots[j];
      const o = j * 16;
      ibms[o + 0] = 1;
      ibms[o + 5] = 1;
      ibms[o + 10] = 1;
      ibms[o + 12] = -px;
      ibms[o + 13] = -py;
      ibms[o + 14] = -pz;
      ibms[o + 15] = 1;
    }
    clothingSkinIdx = packer.addSkin(joints, ibms, 1);
    return clothingSkinIdx;
  };

  // Helper to mount a 3D OBJ+MTL attachment onto Head, Torso, or as skinned clothing on R6 limbs
  const mountObjAttachment = (att: CraftAttachmentInput, isDynamicHead = false) => {
    const buckets = parseObjBuckets(att.objText);
    if (buckets.length === 0) return;

    const mtlDefs = att.mtlText ? parseMtlText(att.mtlText) : new Map<string, MtlMaterialDef>();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const b of buckets) {
      for (let i = 0; i < b.positions.length; i += 3) {
        const x = b.positions[i];
        const y = b.positions[i + 1];
        const z = b.positions[i + 2];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
    }

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;
    const rawH = Math.max(1e-4, maxY - minY);
    const rawD = Math.max(1e-4, maxZ - minZ);
    const maxDim = Math.max(maxX - minX, rawH, rawD);

    let autoScale = 1.0;
    if (isDynamicHead) {
      autoScale = (headHeightForMounts * 1.02) / rawH;
    } else if (maxDim > 7.5) {
      // Guard against oversized external assets
      autoScale = 2.6 / maxDim;
    }
    const baseYaw = att.yawRotateRad || 0;
    const cosY = Math.cos(baseYaw);
    const sinY = Math.sin(baseYaw);

    // Smart anchor points in bone local coordinates (scaled to match actual head/torso height!)
    const hScale = headHeightForMounts / 1.2;
    const tScale = torsoHeightForMounts / 2.0;
    let anchor: [number, number, number] = [0, 0.6 * hScale, 0];
    let alignMode: 'center' | 'bottom' | 'top' = 'center';

    if (isDynamicHead) {
      anchor = [0, -0.02, 0];
      alignMode = 'bottom';
      headSize = [(maxX-minX)*autoScale,rawH*autoScale,rawD*autoScale];
      crownY = headSize[1]-.02;
    } else if (att.slot === 'hair') {
      anchor = [0, 0.62 * hScale, -0.06 * hScale];
    } else if (att.slot === 'hat') {
      anchor = [0, 1.06 * hScale, 0];
      alignMode = 'bottom';
    } else if (att.slot === 'face_acc') {
      anchor = [0, 0.58 * hScale, 0.52 * hScale];
    } else if (att.slot === 'neck') {
      anchor = [0, 0.92 * tScale, 0.05];
    } else if (att.slot === 'shoulder') {
      anchor = [1.35 * tScale, 1.02 * tScale, 0];
    } else if (att.slot === 'front') {
      anchor = [0, 0.05, 0.56 * tScale];
    } else if (att.slot === 'back') {
      if (rawH * autoScale > 2.2) {
        // Long back accessories (capes/cloaks): anchor top collar right on shoulders and drape behind Torso (-Z)
        anchor = [0, 1.25 * tScale, -0.95];
        alignMode = 'top';
      } else {
        // Compact back accessories (backpacks/wings): flush against back of Torso (-Z)
        anchor = [0, 0.15 * tScale, -(0.52 + Math.min(0.65, rawD * autoScale * 0.3))];
      }
    } else if (att.slot === 'waist') {
      anchor = [0, -0.82 * tScale, 0];
    } else if (att.slot === 'jacket') {
      const scaledH = rawH * autoScale;
      if (scaledH >= 3.4 && scaledH <= 4.6) {
        // Full-body 3D suits (feet-to-shoulders, ~4.0-4.2 studs tall like Goku suit): plant boots at y = 0
        anchor = [0, -3.0 * tScale, 0];
        alignMode = 'bottom';
      } else {
        anchor = [0, -0.15 * tScale, 0];
      }
    } else if (att.slot === 'pants_3d') {
      const scaledH = rawH * autoScale;
      if (scaledH >= 1.4 || scaledH < 0.75) {
        // Full 3D pants/boots/dresses or shoes: plant soles cleanly on the ground (y = 0)
        anchor = [0, -3.0 * tScale, 0];
        alignMode = 'bottom';
      } else {
        // Mid-height 3D shorts: hang down from the waist
        anchor = [0, -0.95 * tScale, 0];
        alignMode = 'top';
      }
    }

    const fit = att.attachBone === 'Head' && !isDynamicHead ? fitHair({
      id: att.robloxId ?? att.id.replace(/^item-/, ''), slot: att.slot, parts: buckets,
      center: [cx, alignMode === 'bottom' ? minY : cy, cz], yaw: baseYaw, unit: autoScale,
      size: [maxX-minX,rawH,rawD], head: headSize, top: crownY, attachment: att.hairAttachment,
    }) : undefined;
    if (fit) anchor = fit.anchor;
    const userOff = att.offset || [0, 0, 0];
    const userScale = att.scale && att.scale > 0 ? att.scale : 1.0;
    const userRotYRad = ((att.rotYDeg || 0) * Math.PI) / 180;
    const tx = anchor[0] + userOff[0];
    const ty = anchor[1] + userOff[1];
    const tz = anchor[2] + userOff[2];

    const matIndexByName = new Map<string, number>();
    const childNodes: number[] = [];

    const shouldSkinClothing = !isDynamicHead && att.attachBone === 'Torso' && (att.slot === 'jacket' || att.slot === 'pants_3d');
    const skinIdx = shouldSkinClothing ? ensureClothingSkin() : null;
    const hipY = skinLLegPivot[1];
    const kneeY = skinLKneePivot[1];
    const elbowY = skinLElbowPivot[1];
    const waistY = upperTorsoPivotY;
    const torsoCenterWorldY = isR15 ? (upperTorsoPivotY + torsoHeightForMounts * 0.3) : torsoPivotY;
    const torsoHalfW = Math.max(0.55, Math.min(1.05, Math.abs(skinLArmPivot[0]) - 0.5));
    const totalYaw = shouldSkinClothing ? baseYaw + userRotYRad : baseYaw;
    const cosTot = Math.cos(totalYaw);
    const sinTot = Math.sin(totalYaw);
    const vScale = shouldSkinClothing ? autoScale * userScale : autoScale;

    for (const b of buckets) {
      let matIdx = matIndexByName.get(b.matName);
      if (matIdx === undefined) {
        const def = mtlDefs.get(b.matName);
        let tex = findTextureBuffer(def?.mapKd, att.texturesByName);
        if (!tex && att.texturesByName.size === 1) {
          const [onlyKey, onlyVal] = Array.from(att.texturesByName.entries())[0];
          tex = {key: onlyKey, ...onlyVal};
        }
        const alpha = def?.alpha ?? 1.0;
        const isOverlay = def?.rbxAlphaMode === 'overlay';
        let finalTexBuf = tex?.buf;
        let finalTexKey = tex?.key;
        if (isOverlay && tex?.buf && tex.mime === 'image/png' && def) {
          finalTexBuf = compositePngOverRgb(tex.buf, def.kd);
          finalTexKey = `${att.id}:${tex.key}:overlay`;
        }
        const alphaMode: 'OPAQUE' | 'MASK' | 'BLEND' = isOverlay
          ? 'OPAQUE'
          : alpha < 0.99
            ? 'BLEND'
            : def?.hasAlphaMap
              ? 'MASK'
              : 'OPAQUE';
        matIdx = packer.addPbrMaterial({
          name: `${att.id}_${b.matName}`,
          colorRgb: def ? def.kd : [0.9, 0.9, 0.9],
          alpha,
          texKey: finalTexKey ? `${att.id}:${finalTexKey}` : undefined,
          texBuf: finalTexBuf,
          texMime: tex?.mime,
          alphaMode,
          doubleSided: false,
        });
        matIndexByName.set(b.matName, matIdx);
      }

      const vCount = b.positions.length / 3;
      const pos = new Float32Array(b.positions.length);
      const norm = new Float32Array(b.normals.length);
      const joints = shouldSkinClothing ? new Uint16Array(vCount * 4) : undefined;
      const weights = shouldSkinClothing ? new Float32Array(vCount * 4) : undefined;
      const refY = alignMode === 'bottom' ? minY : alignMode === 'top' ? maxY : cy;

      for (let vi = 0; vi < vCount; vi++) {
        const i = vi * 3;
        const dx = (b.positions[i] - cx) * vScale * (shouldSkinClothing ? effW : 1);
        const dy = (b.positions[i + 1] - refY) * vScale * (shouldSkinClothing ? effH : 1);
        const dz = (b.positions[i + 2] - cz) * vScale * (shouldSkinClothing ? effD : 1);
        const rx = dx * cosTot + dz * sinTot;
        const ry = dy;
        const rz = -dx * sinTot + dz * cosTot;

        if (shouldSkinClothing && joints && weights) {
          const wx = rx + tx;
          const wy = ry + torsoCenterWorldY + ty;
          const wz = rz + tz;
          pos[i] = wx;
          pos[i + 1] = wy;
          pos[i + 2] = wz;

          const rawPairs: Array<[number, number]> = [];
          if (isR15) {
            // 10-bone R15 skinning: 0=LowerTorso, 1=UpperTorso, 2=LUArm, 3=LLArm, 4=RUArm, 5=RLArm, 6=LULeg, 7=LLLeg, 8=RULeg, 9=RLLeg
            const pushLeg = (legW: number, isLeft: boolean) => {
              if (legW <= 1e-4) return;
              const uIdx = isLeft ? 6 : 8;
              const lIdx = isLeft ? 7 : 9;
              if (wy >= kneeY + 0.14) {
                rawPairs.push([uIdx, legW]);
              } else if (wy <= kneeY - 0.14) {
                rawPairs.push([lIdx, legW]);
              } else {
                const lowerF = (kneeY + 0.14 - wy) / 0.28;
                rawPairs.push([uIdx, legW * (1 - lowerF)], [lIdx, legW * lowerF]);
              }
            };
            const pushArm = (armW: number, isLeft: boolean) => {
              if (armW <= 1e-4) return;
              const uIdx = isLeft ? 2 : 4;
              const lIdx = isLeft ? 3 : 5;
              if (wy >= elbowY + 0.14) {
                rawPairs.push([uIdx, armW]);
              } else if (wy <= elbowY - 0.14) {
                rawPairs.push([lIdx, armW]);
              } else {
                const lowerF = (elbowY + 0.14 - wy) / 0.28;
                rawPairs.push([uIdx, armW * (1 - lowerF)], [lIdx, armW * lowerF]);
              }
            };
            const pushTorso = (tW: number) => {
              if (tW <= 1e-4) return;
              if (wy >= waistY + 0.14) {
                rawPairs.push([1, tW]);
              } else if (wy <= waistY - 0.14) {
                rawPairs.push([0, tW]);
              } else {
                const upF = (wy - (waistY - 0.14)) / 0.28;
                rawPairs.push([1, tW * upF], [0, tW * (1 - upF)]);
              }
            };

            if (att.slot === 'pants_3d') {
              if (wy >= hipY + 0.14) {
                pushTorso(1);
              } else {
                const legF = wy >= hipY - 0.14 ? (hipY + 0.14 - wy) / 0.28 : 1;
                pushTorso(1 - legF);
                if (wy < hipY - 0.32 || Math.abs(wx) >= 0.06) {
                  pushLeg(legF, wx >= 0);
                } else {
                  const lRatio = (wx + 0.06) / 0.12;
                  pushLeg(legF * lRatio, true);
                  pushLeg(legF * (1 - lRatio), false);
                }
              }
            } else {
              const armStart = torsoHalfW - 0.06;
              const armFull = torsoHalfW + 0.18;
              const ax = Math.abs(wx);
              // Check sleeves/arms FIRST (|wx| > torsoHalfW + 0.04) so sleeve cuffs near hipY never bind to UpperLeg!
              if (ax > torsoHalfW + 0.04 && wy >= hipY - 0.25) {
                const armF = Math.min(1, (ax - armStart) / (armFull - armStart));
                pushTorso(1 - armF);
                pushArm(armF, wx >= 0);
              } else if (wy < hipY + 0.06) {
                const legF = wy >= hipY - 0.2 ? (hipY + 0.06 - wy) / 0.26 : 1;
                pushTorso(1 - legF);
                if (wy < hipY - 0.38 || Math.abs(wx) >= 0.06) {
                  pushLeg(legF, wx >= 0);
                } else {
                  const lRatio = (wx + 0.06) / 0.12;
                  pushLeg(legF * lRatio, true);
                  pushLeg(legF * (1 - lRatio), false);
                }
              } else if (ax <= armStart) {
                pushTorso(1);
              } else {
                const armF = Math.min(1, (ax - armStart) / (armFull - armStart));
                pushTorso(1 - armF);
                pushArm(armF, wx >= 0);
              }
            }
          } else {
            // 5-bone R6 skinning: 0=Torso, 1=LeftShoulder, 2=RightShoulder, 3=LeftHip, 4=RightHip
            let wTorso = 0;
            let wLArm = 0;
            let wRArm = 0;
            let wLLeg = 0;
            let wRLeg = 0;

            if (att.slot === 'pants_3d') {
              if (wy >= hipY + 0.14) {
                wTorso = 1;
              } else {
                const legF = wy >= hipY - 0.14 ? (hipY + 0.14 - wy) / 0.28 : 1;
                wTorso = 1 - legF;
                if (wy < hipY - 0.32 || Math.abs(wx) >= 0.06) {
                  if (wx >= 0) wLLeg = legF;
                  else wRLeg = legF;
                } else {
                  const lRatio = (wx + 0.06) / 0.12;
                  wLLeg = legF * lRatio;
                  wRLeg = legF * (1 - lRatio);
                }
              }
            } else {
              const armStart = torsoHalfW - 0.06;
              const armFull = torsoHalfW + 0.18;
              const ax = Math.abs(wx);
              if (ax > torsoHalfW + 0.04 && wy >= hipY - 0.25) {
                const armF = Math.min(1, (ax - armStart) / (armFull - armStart));
                wTorso = 1 - armF;
                if (wx >= 0) wLArm = armF;
                else wRArm = armF;
              } else if (wy < hipY + 0.06) {
                const legF = wy >= hipY - 0.2 ? (hipY + 0.06 - wy) / 0.26 : 1;
                wTorso = 1 - legF;
                if (wy < hipY - 0.38 || Math.abs(wx) >= 0.06) {
                  if (wx >= 0) wLLeg = legF;
                  else wRLeg = legF;
                } else {
                  const lRatio = (wx + 0.06) / 0.12;
                  wLLeg = legF * lRatio;
                  wRLeg = legF * (1 - lRatio);
                }
              } else if (ax <= armStart) {
                wTorso = 1;
              } else {
                const armF = Math.min(1, (ax - armStart) / (armFull - armStart));
                wTorso = 1 - armF;
                if (wx >= 0) wLArm = armF;
                else wRArm = armF;
              }
            }
            rawPairs.push([0, wTorso], [1, wLArm], [2, wRArm], [3, wLLeg], [4, wRLeg]);
          }

          const pairs = rawPairs
            .filter((p) => p[1] > 1e-4)
            .sort((a, b2) => b2[1] - a[1])
            .slice(0, 4);
          if (pairs.length === 0) pairs.push([0, 1]);
          const wSum = pairs.reduce((s, p) => s + p[1], 0) || 1;
          const o = vi * 4;
          for (let k = 0; k < 4; k++) {
            joints[o + k] = k < pairs.length ? pairs[k][0] : 0;
            weights[o + k] = k < pairs.length ? pairs[k][1] / wSum : 0;
          }
        } else {
          pos[i] = rx;
          pos[i + 1] = ry;
          pos[i + 2] = rz;
        }

        const nx = b.normals[i];
        const ny = b.normals[i + 1];
        const nz = b.normals[i + 2];
        norm[i] = nx * cosTot + nz * sinTot;
        norm[i + 1] = ny;
        norm[i + 2] = -nx * sinTot + nz * cosTot;
      }

      if (shouldSkinClothing && joints && weights) {
        stabilizeGarment(pos, b.indices, joints, weights, isR15, effW, effH);
      }
      const meshIdx = packer.addMesh(
        {
          positions: pos,
          normals: norm,
          uvs: new Float32Array(b.uvs),
          indices: new Uint32Array(b.indices),
        },
        matIdx,
        `${att.name}_${b.groupName}`,
        shouldSkinClothing && joints && weights ? {joints, weights} : undefined,
      );
      const nodeIdx = packer.nodes.length;
      packer.nodes.push(
        shouldSkinClothing && skinIdx !== null
          ? {name: `${att.name}_${b.groupName}`, mesh: meshIdx, skin: skinIdx}
          : {name: `${att.name}_${b.groupName}`, mesh: meshIdx},
      );
      childNodes.push(nodeIdx);
      meshCount += 1;
      triangleCount += Math.round(b.indices.length / 3);
    }

    // Store baseAnchor in glTF node.extras so Model3DViewer can apply 60fps real-time X/Y/Z/Scale/Rotate previews!
    const holderIdx = packer.nodes.length;
    if (shouldSkinClothing) {
      packer.nodes.push({
        name: `Attach_${att.slot}_${att.id}`,
        extras: {baseAnchor: [0, 0, 0], isSkinned: true},
        children: childNodes,
      });
      rootChildren.push(holderIdx);
    } else {
      const mountShiftY =
        !isR15 || att.attachBone === 'Head'
          ? 0
          : att.slot === 'waist'
            ? torsoCenterWorldY - torsoPivotY
            : torsoCenterWorldY - upperTorsoPivotY;
      const effAnchor: [number, number, number] = [anchor[0], anchor[1] + mountShiftY, anchor[2]];
      packer.nodes.push({
        name: `Attach_${att.slot}_${att.id}`,
        translation: [tx, ty + mountShiftY, tz],
        rotation: quatEulerXYZ(fit?.pitch ?? 0, userRotYRad, 0),
        scale: [(fit?.scale[0] ?? 1)*userScale, (fit?.scale[1] ?? 1)*userScale, (fit?.scale[2] ?? 1)*userScale],
        extras: {baseAnchor: effAnchor, ...(fit && {directFit:true, fitMethod:fit.method, baseScale:fit.scale, baseRotation:quatEulerXYZ(fit.pitch,0,0)})},
        children: childNodes,
      });
      if (att.attachBone === 'Head') {
        headChildren.push(holderIdx);
      } else if (isR15 && att.slot !== 'waist') {
        upperTorsoChildren.push(holderIdx);
      } else {
        torsoChildren.push(holderIdx);
      }
    }
  };

  if (input.dynamicHead) {
    mountObjAttachment(input.dynamicHead, true);
  }
  for (const att of input.attachments) {
    mountObjAttachment(att, false);
  }
  if (headChildren.length === 0) {
    delete (packer.nodes[isR15 ? 3 : 2] as {children?: number[]}).children;
  }

  // Embed 4 full glTF 2.0 Animations: Idle, Walk, Wave, Talk
  if (isR15) {
    // Authentic R15 articulated animations (with anatomical elbow & knee bends and waist twist!)
    const idleTimes = packer.addFloatAccessor(new Float32Array([0, 1.0, 2.0]), 'SCALAR');
    const idlePelvisPos = packer.addFloatAccessor(
      new Float32Array([0, torsoPivotY, 0, 0, torsoPivotY + 0.05, 0, 0, torsoPivotY, 0]),
      'VEC3',
    );
    const idleUpperTorso = packer.addFloatAccessor(
      new Float32Array([...quatEulerXYZ(0.02, 0, 0), ...quatEulerXYZ(-0.02, 0, 0), ...quatEulerXYZ(0.02, 0, 0)]),
      'VEC4',
    );
    const idleArmA = packer.addFloatAccessor(new Float32Array([...quatX(0.06), ...quatX(-0.04), ...quatX(0.06)]), 'VEC4');
    const idleArmB = packer.addFloatAccessor(new Float32Array([...quatX(-0.04), ...quatX(0.06), ...quatX(-0.04)]), 'VEC4');
    const idleElbow = packer.addFloatAccessor(new Float32Array([...quatX(-0.18), ...quatX(-0.24), ...quatX(-0.18)]), 'VEC4');
    packer.animations.push({
      name: 'Idle',
      samplers: [
        {input: idleTimes, output: idlePelvisPos, interpolation: 'LINEAR'},
        {input: idleTimes, output: idleUpperTorso, interpolation: 'LINEAR'},
        {input: idleTimes, output: idleArmA, interpolation: 'LINEAR'},
        {input: idleTimes, output: idleArmB, interpolation: 'LINEAR'},
        {input: idleTimes, output: idleElbow, interpolation: 'LINEAR'},
      ],
      channels: [
        {sampler: 0, target: {node: 1, path: 'translation'}}, // LowerTorso breathe
        {sampler: 1, target: {node: 2, path: 'rotation'}}, // UpperTorso subtle tilt
        {sampler: 2, target: {node: 4, path: 'rotation'}}, // LeftUpperArm
        {sampler: 3, target: {node: 7, path: 'rotation'}}, // RightUpperArm
        {sampler: 4, target: {node: 5, path: 'rotation'}}, // LeftLowerArm relaxed elbow
        {sampler: 4, target: {node: 8, path: 'rotation'}}, // RightLowerArm relaxed elbow
      ],
    });

    const walkTimes = packer.addFloatAccessor(new Float32Array([0, 0.25, 0.5, 0.75, 1.0]), 'SCALAR');
    const walkBounce = packer.addFloatAccessor(
      new Float32Array([
        0, torsoPivotY, 0,
        0, torsoPivotY + 0.08, 0,
        0, torsoPivotY, 0,
        0, torsoPivotY + 0.08, 0,
        0, torsoPivotY, 0,
      ]),
      'VEC3',
    );
    const walkTwist = packer.addFloatAccessor(
      new Float32Array([
        ...quatEulerXYZ(0.04, 0, 0),
        ...quatEulerXYZ(0.05, 0.1, 0),
        ...quatEulerXYZ(0.04, 0, 0),
        ...quatEulerXYZ(0.05, -0.1, 0),
        ...quatEulerXYZ(0.04, 0, 0),
      ]),
      'VEC4',
    );
    const walkArmPos = packer.addFloatAccessor(
      new Float32Array([...quatX(0), ...quatX(0.55), ...quatX(0), ...quatX(-0.55), ...quatX(0)]),
      'VEC4',
    );
    const walkArmNeg = packer.addFloatAccessor(
      new Float32Array([...quatX(0), ...quatX(-0.55), ...quatX(0), ...quatX(0.55), ...quatX(0)]),
      'VEC4',
    );
    const walkElbowL = packer.addFloatAccessor(
      new Float32Array([...quatX(-0.28), ...quatX(-0.18), ...quatX(-0.28), ...quatX(-0.56), ...quatX(-0.28)]),
      'VEC4',
    );
    const walkElbowR = packer.addFloatAccessor(
      new Float32Array([...quatX(-0.28), ...quatX(-0.56), ...quatX(-0.28), ...quatX(-0.18), ...quatX(-0.28)]),
      'VEC4',
    );
    const walkLegL = packer.addFloatAccessor(
      new Float32Array([...quatX(0), ...quatX(-0.62), ...quatX(0), ...quatX(0.55), ...quatX(0)]),
      'VEC4',
    );
    const walkLegR = packer.addFloatAccessor(
      new Float32Array([...quatX(0), ...quatX(0.55), ...quatX(0), ...quatX(-0.62), ...quatX(0)]),
      'VEC4',
    );
    const walkKneeL = packer.addFloatAccessor(
      new Float32Array([...quatX(0.18), ...quatX(0.12), ...quatX(0.45), ...quatX(0.68), ...quatX(0.18)]),
      'VEC4',
    );
    const walkKneeR = packer.addFloatAccessor(
      new Float32Array([...quatX(0.45), ...quatX(0.68), ...quatX(0.18), ...quatX(0.12), ...quatX(0.45)]),
      'VEC4',
    );
    packer.animations.push({
      name: 'Walk',
      samplers: [
        {input: walkTimes, output: walkBounce, interpolation: 'LINEAR'},
        {input: walkTimes, output: walkTwist, interpolation: 'LINEAR'},
        {input: walkTimes, output: walkArmPos, interpolation: 'LINEAR'},
        {input: walkTimes, output: walkArmNeg, interpolation: 'LINEAR'},
        {input: walkTimes, output: walkElbowL, interpolation: 'LINEAR'},
        {input: walkTimes, output: walkElbowR, interpolation: 'LINEAR'},
        {input: walkTimes, output: walkLegL, interpolation: 'LINEAR'},
        {input: walkTimes, output: walkLegR, interpolation: 'LINEAR'},
        {input: walkTimes, output: walkKneeL, interpolation: 'LINEAR'},
        {input: walkTimes, output: walkKneeR, interpolation: 'LINEAR'},
      ],
      channels: [
        {sampler: 0, target: {node: 1, path: 'translation'}}, // LowerTorso bounce
        {sampler: 1, target: {node: 2, path: 'rotation'}}, // UpperTorso waist counter-twist
        {sampler: 2, target: {node: 4, path: 'rotation'}}, // LeftUpperArm
        {sampler: 3, target: {node: 7, path: 'rotation'}}, // RightUpperArm
        {sampler: 4, target: {node: 5, path: 'rotation'}}, // LeftLowerArm elbow
        {sampler: 5, target: {node: 8, path: 'rotation'}}, // RightLowerArm elbow
        {sampler: 6, target: {node: 10, path: 'rotation'}}, // LeftUpperLeg
        {sampler: 7, target: {node: 13, path: 'rotation'}}, // RightUpperLeg
        {sampler: 8, target: {node: 11, path: 'rotation'}}, // LeftLowerLeg knee
        {sampler: 9, target: {node: 14, path: 'rotation'}}, // RightLowerLeg knee
      ],
    });

    const waveTimes = packer.addFloatAccessor(new Float32Array([0, 0.25, 0.5, 0.75, 1.0]), 'SCALAR');
    const waveUpperR = packer.addFloatAccessor(
      new Float32Array([
        ...quatEulerXYZ(-2.15, 0, -0.45),
        ...quatEulerXYZ(-2.22, 0, -0.58),
        ...quatEulerXYZ(-2.12, 0, -0.42),
        ...quatEulerXYZ(-2.22, 0, -0.58),
        ...quatEulerXYZ(-2.15, 0, -0.45),
      ]),
      'VEC4',
    );
    const waveLowerR = packer.addFloatAccessor(
      new Float32Array([
        ...quatEulerXYZ(-0.32, 0, -0.45),
        ...quatEulerXYZ(-0.32, 0, 0.28),
        ...quatEulerXYZ(-0.32, 0, -0.45),
        ...quatEulerXYZ(-0.32, 0, 0.28),
        ...quatEulerXYZ(-0.32, 0, -0.45),
      ]),
      'VEC4',
    );
    const waveElbowL = packer.addFloatAccessor(
      new Float32Array([...quatX(-0.2), ...quatX(-0.22), ...quatX(-0.2), ...quatX(-0.22), ...quatX(-0.2)]),
      'VEC4',
    );
    const waveHead = packer.addFloatAccessor(
      new Float32Array([
        ...quatEulerXYZ(0, 0, 0.08),
        ...quatEulerXYZ(0, 0.08, -0.06),
        ...quatEulerXYZ(0, 0, 0.08),
        ...quatEulerXYZ(0, -0.08, -0.06),
        ...quatEulerXYZ(0, 0, 0.08),
      ]),
      'VEC4',
    );
    packer.animations.push({
      name: 'Wave',
      samplers: [
        {input: waveTimes, output: waveUpperR, interpolation: 'LINEAR'},
        {input: waveTimes, output: waveLowerR, interpolation: 'LINEAR'},
        {input: waveTimes, output: waveElbowL, interpolation: 'LINEAR'},
        {input: waveTimes, output: waveHead, interpolation: 'LINEAR'},
      ],
      channels: [
        {sampler: 0, target: {node: 7, path: 'rotation'}}, // RightUpperArm
        {sampler: 1, target: {node: 8, path: 'rotation'}}, // RightLowerArm forearm wave
        {sampler: 2, target: {node: 5, path: 'rotation'}}, // LeftLowerArm relaxed
        {sampler: 3, target: {node: 3, path: 'rotation'}}, // Head
      ],
    });

    const talkTimes = packer.addFloatAccessor(new Float32Array([0, 0.3, 0.6, 0.9, 1.2]), 'SCALAR');
    const talkTorso = packer.addFloatAccessor(
      new Float32Array([
        ...quatEulerXYZ(0.03, 0.04, 0),
        ...quatEulerXYZ(0.06, -0.05, 0),
        ...quatEulerXYZ(0.02, 0.06, 0),
        ...quatEulerXYZ(0.05, -0.04, 0),
        ...quatEulerXYZ(0.03, 0.04, 0),
      ]),
      'VEC4',
    );
    const talkArmL = packer.addFloatAccessor(
      new Float32Array([
        ...quatEulerXYZ(-0.35, 0, 0.14),
        ...quatEulerXYZ(-0.62, 0, 0.24),
        ...quatEulerXYZ(-0.3, 0, 0.1),
        ...quatEulerXYZ(-0.55, 0, 0.2),
        ...quatEulerXYZ(-0.35, 0, 0.14),
      ]),
      'VEC4',
    );
    const talkArmR = packer.addFloatAccessor(
      new Float32Array([
        ...quatEulerXYZ(-0.3, 0, -0.1),
        ...quatEulerXYZ(-0.55, 0, -0.2),
        ...quatEulerXYZ(-0.65, 0, -0.24),
        ...quatEulerXYZ(-0.35, 0, -0.12),
        ...quatEulerXYZ(-0.3, 0, -0.1),
      ]),
      'VEC4',
    );
    const talkForeL = packer.addFloatAccessor(
      new Float32Array([...quatX(-0.65), ...quatX(-1.05), ...quatX(-0.55), ...quatX(-0.9), ...quatX(-0.65)]),
      'VEC4',
    );
    const talkForeR = packer.addFloatAccessor(
      new Float32Array([...quatX(-0.55), ...quatX(-0.9), ...quatX(-1.05), ...quatX(-0.65), ...quatX(-0.55)]),
      'VEC4',
    );
    const talkHead = packer.addFloatAccessor(
      new Float32Array([
        ...quatEulerXYZ(0.06, 0.05, 0),
        ...quatEulerXYZ(-0.08, -0.06, 0),
        ...quatEulerXYZ(0.05, 0.08, 0),
        ...quatEulerXYZ(-0.06, -0.04, 0),
        ...quatEulerXYZ(0.06, 0.05, 0),
      ]),
      'VEC4',
    );
    packer.animations.push({
      name: 'Talk',
      samplers: [
        {input: talkTimes, output: talkTorso, interpolation: 'LINEAR'},
        {input: talkTimes, output: talkArmL, interpolation: 'LINEAR'},
        {input: talkTimes, output: talkArmR, interpolation: 'LINEAR'},
        {input: talkTimes, output: talkForeL, interpolation: 'LINEAR'},
        {input: talkTimes, output: talkForeR, interpolation: 'LINEAR'},
        {input: talkTimes, output: talkHead, interpolation: 'LINEAR'},
      ],
      channels: [
        {sampler: 0, target: {node: 2, path: 'rotation'}}, // UpperTorso
        {sampler: 1, target: {node: 4, path: 'rotation'}}, // LeftUpperArm
        {sampler: 2, target: {node: 7, path: 'rotation'}}, // RightUpperArm
        {sampler: 3, target: {node: 5, path: 'rotation'}}, // LeftLowerArm
        {sampler: 4, target: {node: 8, path: 'rotation'}}, // RightLowerArm
        {sampler: 5, target: {node: 3, path: 'rotation'}}, // Head
      ],
    });
  } else {
  // Embed 4 full glTF 2.0 Animations for R6: Idle, Walk, Wave, Talk (anchored at actual torsoPivotY!)
  const idleTimes = packer.addFloatAccessor(new Float32Array([0, 1.0, 2.0]), 'SCALAR');
  const idleTorsoPos = packer.addFloatAccessor(
    new Float32Array([0, torsoPivotY, 0, 0, torsoPivotY + 0.05, 0, 0, torsoPivotY, 0]),
    'VEC3',
  );
  const idleArmA = packer.addFloatAccessor(new Float32Array([...quatX(0.05), ...quatX(-0.05), ...quatX(0.05)]), 'VEC4');
  const idleArmB = packer.addFloatAccessor(new Float32Array([...quatX(-0.05), ...quatX(0.05), ...quatX(-0.05)]), 'VEC4');
  packer.animations.push({
    name: 'Idle',
    samplers: [
      {input: idleTimes, output: idleTorsoPos, interpolation: 'LINEAR'},
      {input: idleTimes, output: idleArmA, interpolation: 'LINEAR'},
      {input: idleTimes, output: idleArmB, interpolation: 'LINEAR'},
    ],
    channels: [
      {sampler: 0, target: {node: 1, path: 'translation'}},
      {sampler: 1, target: {node: 3, path: 'rotation'}},
      {sampler: 2, target: {node: 4, path: 'rotation'}},
    ],
  });

  const walkTimes = packer.addFloatAccessor(new Float32Array([0, 0.25, 0.5, 0.75, 1.0]), 'SCALAR');
  const walkBounce = packer.addFloatAccessor(
    new Float32Array([
      0, torsoPivotY, 0,
      0, torsoPivotY + 0.1, 0,
      0, torsoPivotY, 0,
      0, torsoPivotY + 0.1, 0,
      0, torsoPivotY, 0,
    ]),
    'VEC3',
  );
  const swingPos = packer.addFloatAccessor(
    new Float32Array([...quatX(0), ...quatX(0.68), ...quatX(0), ...quatX(-0.68), ...quatX(0)]),
    'VEC4',
  );
  const swingNeg = packer.addFloatAccessor(
    new Float32Array([...quatX(0), ...quatX(-0.68), ...quatX(0), ...quatX(0.68), ...quatX(0)]),
    'VEC4',
  );
  packer.animations.push({
    name: 'Walk',
    samplers: [
      {input: walkTimes, output: walkBounce, interpolation: 'LINEAR'},
      {input: walkTimes, output: swingPos, interpolation: 'LINEAR'},
      {input: walkTimes, output: swingNeg, interpolation: 'LINEAR'},
    ],
    channels: [
      {sampler: 0, target: {node: 1, path: 'translation'}},
      {sampler: 1, target: {node: 3, path: 'rotation'}},
      {sampler: 2, target: {node: 4, path: 'rotation'}},
      {sampler: 2, target: {node: 5, path: 'rotation'}},
      {sampler: 1, target: {node: 6, path: 'rotation'}},
    ],
  });

  const waveTimes = packer.addFloatAccessor(new Float32Array([0, 0.25, 0.5, 0.75, 1.0]), 'SCALAR');
  const waveArmR = packer.addFloatAccessor(
    new Float32Array([
      ...quatEulerXYZ(-2.55, 0, -0.35),
      ...quatEulerXYZ(-2.55, 0, -0.75),
      ...quatEulerXYZ(-2.55, 0, -0.25),
      ...quatEulerXYZ(-2.55, 0, -0.75),
      ...quatEulerXYZ(-2.55, 0, -0.35),
    ]),
    'VEC4',
  );
  const waveHead = packer.addFloatAccessor(
    new Float32Array([
      ...quatEulerXYZ(0, 0, 0.08),
      ...quatEulerXYZ(0, 0.08, -0.06),
      ...quatEulerXYZ(0, 0, 0.08),
      ...quatEulerXYZ(0, -0.08, -0.06),
      ...quatEulerXYZ(0, 0, 0.08),
    ]),
    'VEC4',
  );
  packer.animations.push({
    name: 'Wave',
    samplers: [
      {input: waveTimes, output: waveArmR, interpolation: 'LINEAR'},
      {input: waveTimes, output: waveHead, interpolation: 'LINEAR'},
    ],
    channels: [
      {sampler: 0, target: {node: 4, path: 'rotation'}}, // RightShoulder raised high waving
      {sampler: 1, target: {node: 2, path: 'rotation'}}, // Head cheerful tilt
    ],
  });

  const talkTimes = packer.addFloatAccessor(new Float32Array([0, 0.3, 0.6, 0.9, 1.2]), 'SCALAR');
  const talkArmL = packer.addFloatAccessor(
    new Float32Array([
      ...quatEulerXYZ(-0.55, 0, 0.12),
      ...quatEulerXYZ(-0.95, 0, 0.22),
      ...quatEulerXYZ(-0.45, 0, 0.08),
      ...quatEulerXYZ(-0.85, 0, 0.18),
      ...quatEulerXYZ(-0.55, 0, 0.12),
    ]),
    'VEC4',
  );
  const talkArmR = packer.addFloatAccessor(
    new Float32Array([
      ...quatEulerXYZ(-0.45, 0, -0.08),
      ...quatEulerXYZ(-0.85, 0, -0.2),
      ...quatEulerXYZ(-0.95, 0, -0.24),
      ...quatEulerXYZ(-0.5, 0, -0.1),
      ...quatEulerXYZ(-0.45, 0, -0.08),
    ]),
    'VEC4',
  );
  const talkHead = packer.addFloatAccessor(
    new Float32Array([
      ...quatEulerXYZ(0.06, 0.05, 0),
      ...quatEulerXYZ(-0.08, -0.06, 0),
      ...quatEulerXYZ(0.05, 0.08, 0),
      ...quatEulerXYZ(-0.06, -0.04, 0),
      ...quatEulerXYZ(0.06, 0.05, 0),
    ]),
    'VEC4',
  );
  packer.animations.push({
    name: 'Talk',
    samplers: [
      {input: talkTimes, output: talkArmL, interpolation: 'LINEAR'},
      {input: talkTimes, output: talkArmR, interpolation: 'LINEAR'},
      {input: talkTimes, output: talkHead, interpolation: 'LINEAR'},
    ],
    channels: [
      {sampler: 0, target: {node: 3, path: 'rotation'}},
      {sampler: 1, target: {node: 4, path: 'rotation'}},
      {sampler: 2, target: {node: 2, path: 'rotation'}},
    ],
  });
  }

  return {
    glb: packer.pack([0]),
    meshCount,
    triangleCount,
  };
}

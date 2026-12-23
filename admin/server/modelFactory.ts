import crypto from 'node:crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCraftedAvatarGlb,
  buildItemGlb,
  buildObjMtlGlb,
  buildUserAvatarGlb,
  detectImageMime,
  parseRobloxAccessoryXml,
  parseRobloxMesh,
  validateGlbBuffer,
  type CraftAttachmentInput,
  type RobloxAccessorySpec,
} from './glbBuilder';

export type ModelKind = 'user' | 'place' | 'item' | 'bundle';
export type StepStatus = 'pending' | 'running' | 'done' | 'needs_source' | 'error';
export type JobStatus = 'running' | 'needs_source' | 'ready_for_viewer' | 'completed' | 'error';

export interface ModelFactoryStep {
  id: 'detect' | 'fetch_info' | 'import_model' | 'normalize' | 'load_preview';
  label: string;
  status: StepStatus;
  detail: string;
  progress: number | null; // null = indeterminate ("Đang xử lý")
}

export interface ModelFactoryJob {
  jobId: string;
  createdAt: string;
  updatedAt: string;
  input: string;
  normalizedUrl: string;
  kind: ModelKind;
  status: JobStatus;
  robloxId: string;
  universeId?: string | null;
  username?: string | null;
  name: string;
  description?: string;
  /** Item classification: Trang phục | Phụ kiện | Đạo cụ */
  itemCategory?: 'Trang phục' | 'Phụ kiện' | 'Đạo cụ' | null;
  assetTypeName?: string | null;
  /** Bundle metadata (e.g. DynamicHead, BodyParts, Shoes, AvatarAnimations) */
  bundleType?: string | null;
  outfitId?: string | null;
  creatorName?: string | null;
  priceInRobux?: number | null;
  bundleItems?: Array<{id: number; name: string; type: string; assetType?: number}>;
  /** User avatar version fingerprint to reopen exact worn appearance */
  avatarType?: string | null;
  modelVersion?: string | null;
  wornAssets?: Array<{id: number; name: string; assetType: string; versionId?: number}>;
  thumbnailUrl: string | null;
  sourceOrigin: 'roblox_3d_exact' | 'roblox_public' | 'uploaded_glb' | 'uploaded_obj' | 'crafted' | null;
  needsSourceReason: string | null;
  errorMessage: string | null;
  glbUrl: string | null;
  glbFileName: string | null;
  glbSizeBytes: number | null;
  hasRigAndAnimations: boolean;
  animationNames: string[];
  viewerStats?: {
    meshCount: number;
    dimensions: [number, number, number];
  } | null;
  steps: ModelFactoryStep[];
  logs: string[];
}

const MAX_GLB_BYTES = 50 * 1024 * 1024; // 50 MB

const ALLOWED_ROBLOX_HOSTS = new Set([
  'roblox.com',
  'www.roblox.com',
  'web.roblox.com',
  'create.roblox.com',
]);

export interface ParsedRobloxLink {
  kind: ModelKind;
  id?: string;
  username?: string;
  normalizedUrl: string;
  sourceLabel: string;
}

/** Strict parser: accepts ONLY official Roblox user/place/item links or @username */
export function parseRobloxInput(raw: string): ParsedRobloxLink | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // @username format
  if (trimmed.startsWith('@')) {
    const uname = trimmed.slice(1).trim();
    if (/^[A-Za-z0-9_]{3,20}$/.test(uname)) {
      return {
        kind: 'user',
        username: uname,
        normalizedUrl: `https://www.roblox.com/users/profile?username=${encodeURIComponent(uname)}`,
        sourceLabel: 'User (@username)',
      };
    }
    return null;
  }

  let url: URL;
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    url = new URL(withProto);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (!ALLOWED_ROBLOX_HOSTS.has(host)) return null;

  const p = url.pathname;

  // User: /users/<id>/profile or /users/<id>
  const userMatch = p.match(/^\/users\/(\d+)(?:\/profile)?\/?$/i);
  if (userMatch) {
    return {
      kind: 'user',
      id: userMatch[1],
      normalizedUrl: `https://www.roblox.com/users/${userMatch[1]}/profile`,
      sourceLabel: 'User (Nhân vật)',
    };
  }

  // Place: /games/<placeId>/...
  const placeMatch = p.match(/^\/games\/(\d+)(?:\/[^/]*)*\/?$/i);
  if (placeMatch) {
    return {
      kind: 'place',
      id: placeMatch[1],
      normalizedUrl: `https://www.roblox.com/games/${placeMatch[1]}`,
      sourceLabel: 'Place (Bối cảnh)',
    };
  }

  // Bundle: /bundles/<id>/...
  const bundleMatch = p.match(/^\/bundles\/(\d+)(?:\/[^/]*)*\/?$/i);
  if (bundleMatch) {
    return {
      kind: 'bundle',
      id: bundleMatch[1],
      normalizedUrl: `https://www.roblox.com/bundles/${bundleMatch[1]}`,
      sourceLabel: 'Bundle (Gói Roblox)',
    };
  }

  // Item Marketplace: /catalog/<id>/...
  const catalogMatch = p.match(/^\/catalog\/(\d+)(?:\/[^/]*)*\/?$/i);
  if (catalogMatch) {
    return {
      kind: 'item',
      id: catalogMatch[1],
      normalizedUrl: `https://www.roblox.com/catalog/${catalogMatch[1]}`,
      sourceLabel: 'Item (Marketplace)',
    };
  }

  // Item Creator Store: create.roblox.com/store/asset/<id>/... or /library/<id>/...
  const storeMatch = p.match(/^\/(?:store\/asset|library)\/(\d+)(?:\/[^/]*)*\/?$/i);
  if (storeMatch) {
    return {
      kind: 'item',
      id: storeMatch[1],
      normalizedUrl: `https://create.roblox.com/store/asset/${storeMatch[1]}`,
      sourceLabel: 'Item (Creator Store)',
    };
  }

  return null;
}

/** Classify Roblox AssetTypeId into Trang phục / Phụ kiện / Đạo cụ */
function classifyItemCategory(assetTypeId: number): {
  category: 'Trang phục' | 'Phụ kiện' | 'Đạo cụ';
  typeName: string;
} {
  const clothingIds: Record<number, string> = {
    2: 'T-Shirt',
    11: 'Shirt',
    12: 'Pants',
    64: 'T-Shirt Accessory',
    65: 'Shirt Accessory',
    66: 'Pants Accessory',
    67: 'Jacket Accessory',
    68: 'Sweater Accessory',
    69: 'Shorts Accessory',
    70: 'Left Shoe Accessory',
    71: 'Right Shoe Accessory',
    72: 'Dress Skirt Accessory',
  };
  if (clothingIds[assetTypeId]) {
    return {category: 'Trang phục', typeName: clothingIds[assetTypeId]};
  }

  const accessoryIds: Record<number, string> = {
    8: 'Hat',
    18: 'Face',
    41: 'Hair Accessory',
    42: 'Face Accessory',
    43: 'Neck Accessory',
    44: 'Shoulder Accessory',
    45: 'Front Accessory',
    46: 'Back Accessory',
    47: 'Waist Accessory',
  };
  if (accessoryIds[assetTypeId]) {
    return {category: 'Phụ kiện', typeName: accessoryIds[assetTypeId]};
  }

  const propIds: Record<number, string> = {
    4: 'Mesh',
    10: 'Model',
    19: 'Gear',
    32: 'Package',
    40: 'MeshPart',
  };
  return {category: 'Đạo cụ', typeName: propIds[assetTypeId] || `AssetType #${assetTypeId}`};
}

function makeInitialSteps(): ModelFactoryStep[] {
  return [
    {id: 'detect', label: 'Nhận diện link', status: 'pending', detail: 'Chờ phân tích đường dẫn Roblox', progress: null},
    {id: 'fetch_info', label: 'Lấy thông tin Roblox', status: 'pending', detail: 'Chờ truy vấn API Roblox', progress: null},
    {id: 'import_model', label: 'Nhập model', status: 'pending', detail: 'Chờ dữ liệu 3D hoặc file GLB', progress: null},
    {id: 'normalize', label: 'Chuẩn hóa', status: 'pending', detail: 'Chờ kiểm tra và chuẩn hóa GLB', progress: null},
    {id: 'load_preview', label: 'Tải preview', status: 'pending', detail: 'Chờ viewer 3D tải xong model thật', progress: null},
  ];
}

async function fetchJsonSafe<T>(url: string, init?: RequestInit): Promise<{ok: boolean; status: number; data: T | null}> {
  const resp = await fetch(url, {
    ...init,
    headers: {
      'User-Agent': 'RobloxFactory-Admin/1.0',
      ...(init?.headers || {}),
    },
  });
  if (!resp.ok) return {ok: false, status: resp.status, data: null};
  try {
    return {ok: true, status: resp.status, data: (await resp.json()) as T};
  } catch {
    return {ok: false, status: resp.status, data: null};
  }
}

/** Official Roblox CDN hash -> t0..t7.rbxcdn.com URL resolver */
function getRbxCdnUrl(hash: string): string {
  let i = 31;
  for (let t = 0; t < hash.length; t++) {
    i ^= hash.charCodeAt(t);
  }
  return `https://t${i % 8}.rbxcdn.com/${hash}`;
}

function readRobloxAuthFromEnv(adminDir: string): {
  mode: 'api_key' | 'cookie' | null;
  apiKey: string;
  cookie: string;
} {
  const envPath = path.join(adminDir, '.env');
  dotenv.config({path: envPath, override: true});
  const apiKey = (process.env.ROBLOX_API_KEY || '').trim();
  const cookie = (process.env.ROBLOX_COOKIE || '').trim();
  if (apiKey) {
    return {mode: 'api_key', apiKey, cookie: ''};
  }
  if (cookie) {
    return {mode: 'cookie', apiKey: '', cookie};
  }
  return {mode: null, apiKey: '', cookie: ''};
}

function writeRobloxAuthToEnv(adminDir: string, apiKey: string, cookie: string) {
  const envPath = path.join(adminDir, '.env');
  const existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf-8') : '';
  const lines = existing
    .split(/\r?\n/)
    .filter((l) => !/^\s*(?:export\s+)?ROBLOX_(API_KEY|COOKIE)\s*=/.test(l));
  if (apiKey.trim()) lines.push(`ROBLOX_API_KEY=${apiKey.trim()}`);
  if (cookie.trim()) lines.push(`ROBLOX_COOKIE=${cookie.trim()}`);
  const finalContent = lines.filter((l, idx) => l.length > 0 || idx < lines.length - 1).join('\n') + '\n';
  const tmp = envPath + '.' + crypto.randomUUID() + '.tmp';
  try {
    fs.writeFileSync(tmp, finalContent, {encoding: 'utf8', mode: 0o600});
    fs.renameSync(tmp, envPath);
  } finally {
    fs.rmSync(tmp, {force: true});
  }
  delete process.env.ROBLOX_API_KEY;
  delete process.env.ROBLOX_COOKIE;
  dotenv.config({path: envPath, override: true});
}

function sleepMs(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface Roblox3dMetaJson {
  obj?: string;
  mtl?: string;
  textures?: string[];
  camera?: {position?: {x: number; y: number; z: number}};
  aabb?: {min?: {x: number; y: number; z: number}; max?: {x: number; y: number; z: number}};
}

type RawRoblox3dResult = {
  ok: true;
  objText: string;
  mtlText: string;
  texturesByName: Map<string, {buf: Buffer; mime: 'image/png' | 'image/jpeg'}>;
  textureCount: number;
  yawRotateRad: number;
  camDx: number;
  camDz: number;
};

const rawRoblox3dCache = new Map<string, RawRoblox3dResult>();

/** Snap any angle to the nearest 90° cardinal axis so 3/4 or 45° preview cameras never skew items diagonally */
function snapToCardinal90(rad: number): number {
  const step = Math.PI / 2;
  return Math.round(rad / step) * step;
}

/** Fetch raw official Roblox 3D OBJ + MTL + textures + cardinal front yaw angle (cached in memory for fast re-bakes) */
export async function fetchRawOfficialRoblox3d(
  adminDir: string,
  kind: 'user' | 'item' | 'outfit',
  robloxId: string,
): Promise<RawRoblox3dResult | {ok: false; authMissing?: boolean; reason: string}> {
  const cacheKey = `${kind}:${robloxId}`;
  const cached = rawRoblox3dCache.get(cacheKey);
  if (cached) return cached;

  const auth = readRobloxAuthFromEnv(adminDir);
  if (!auth.mode) {
    return {
      ok: false,
      authMissing: true,
      reason: 'Chưa cấu hình Roblox 3D Auth (Open Cloud API Key hoặc Cookie phiên Roblox).',
    };
  }

  const headers: Record<string, string> =
    auth.mode === 'api_key'
      ? {'x-api-key': auth.apiKey}
      : {Cookie: `.ROBLOSECURITY=${auth.cookie}`};

  const endpoint =
    kind === 'user'
      ? `https://thumbnails.roblox.com/v1/users/avatar-3d?userId=${encodeURIComponent(robloxId)}`
      : kind === 'outfit'
        ? `https://thumbnails.roblox.com/v1/users/outfit-3d?outfitId=${encodeURIComponent(robloxId)}`
        : `https://thumbnails.roblox.com/v1/assets-thumbnail-3d?assetId=${encodeURIComponent(robloxId)}`;

  let imageUrl: string | null = null;
  let lastStatus = 0;
  let lastState = '';

  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetchJsonSafe<{state?: string; imageUrl?: string | null}>(endpoint, {headers});
    lastStatus = res.status;
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          reason: `Roblox 3D API từ chối xác thực (HTTP ${res.status}). Hãy kiểm tra lại Open Cloud API Key (quyền thumbnails:read) hoặc Cookie .ROBLOSECURITY.`,
        };
      }
      return {ok: false, reason: `Roblox 3D API trả về HTTP ${res.status}.`};
    }
    lastState = res.data?.state || '';
    if (lastState === 'Completed' && res.data?.imageUrl) {
      imageUrl = res.data.imageUrl;
      break;
    }
    if (lastState === 'Error' || lastState === 'Blocked') {
      return {ok: false, reason: `Roblox không dựng được dữ liệu 3D cho ID ${robloxId} (state=${lastState}).`};
    }
    await sleepMs(1200);
  }

  if (!imageUrl) {
    return {
      ok: false,
      reason: `Roblox 3D API vẫn đang ở trạng thái "${lastState || 'Pending'}" (HTTP ${lastStatus}). Hãy bấm Thử lại sau vài giây.`,
    };
  }

  const metaRes = await fetchJsonSafe<Roblox3dMetaJson>(imageUrl);
  if (!metaRes.ok || !metaRes.data?.obj) {
    return {ok: false, reason: 'Không tải được metadata OBJ/MTL từ Roblox 3D CDN.'};
  }
  const meta = metaRes.data;
  const objHash = meta.obj!;

  const objRes = await fetchBufferSafe(getRbxCdnUrl(objHash));
  if (!objRes.ok || !objRes.buf) {
    return {ok: false, reason: `Không tải được file OBJ 3D từ Roblox CDN (HTTP ${objRes.status}).`};
  }
  const objText = objRes.buf.toString('utf8');

  let mtlText = '';
  if (meta.mtl) {
    const mtlRes = await fetchBufferSafe(getRbxCdnUrl(meta.mtl));
    if (mtlRes.ok && mtlRes.buf) {
      mtlText = mtlRes.buf.toString('utf8');
    }
  }

  const texturesByName = new Map<string, {buf: Buffer; mime: 'image/png' | 'image/jpeg'}>();
  const texHashes = Array.isArray(meta.textures) ? meta.textures : [];
  await Promise.all(
    texHashes.map(async (hash) => {
      const tRes = await fetchBufferSafe(getRbxCdnUrl(hash));
      if (tRes.ok && tRes.buf) {
        const mime = detectImageMime(tRes.buf) || 'image/png';
        texturesByName.set(hash, {buf: tRes.buf, mime});
        texturesByName.set(`${hash}.png`, {buf: tRes.buf, mime});
      }
    }),
  );

  // Compute cardinal front-facing yaw (never diagonal 45° skew from thumbnail cameras!)
  let yawRotateRad = 0;
  let camDx = 0;
  let camDz = 1;
  if (meta.camera?.position && meta.aabb?.min && meta.aabb?.max) {
    const cx = (meta.aabb.min.x + meta.aabb.max.x) / 2;
    const cz = (meta.aabb.min.z + meta.aabb.max.z) / 2;
    camDx = meta.camera.position.x - cx;
    camDz = meta.camera.position.z - cz;
    if (Math.hypot(camDx, camDz) > 0.01) {
      yawRotateRad = snapToCardinal90(-Math.atan2(camDx, camDz));
    }
  }

  const result: RawRoblox3dResult = {
    ok: true,
    objText,
    mtlText,
    texturesByName,
    textureCount: texHashes.length,
    yawRotateRad,
    camDx,
    camDz,
  };
  if (rawRoblox3dCache.size > 60) {
    const firstKey = rawRoblox3dCache.keys().next().value;
    if (firstKey) rawRoblox3dCache.delete(firstKey);
  }
  rawRoblox3dCache.set(cacheKey, result);
  return result;
}

/**
 * Fetch 100%-exact Roblox 3D model (.obj + .mtl + all textures) via official
 * thumbnails.roblox.com/v1/users/avatar-3d, /v1/users/outfit-3d, or /v1/assets-thumbnail-3d.
 */
async function tryFetchOfficialRoblox3d(
  adminDir: string,
  kind: 'user' | 'item' | 'outfit',
  robloxId: string,
): Promise<
  | {ok: true; glb: Buffer; meshCount: number; triangleCount: number; textureCount: number}
  | {ok: false; authMissing?: boolean; reason: string}
> {
  const raw = await fetchRawOfficialRoblox3d(adminDir, kind, robloxId);
  if (!raw.ok) return raw;

  const built = buildObjMtlGlb({
    objText: raw.objText,
    mtlText: raw.mtlText,
    texturesByName: raw.texturesByName,
    yawRotateRad: raw.yawRotateRad,
    targetHeight: kind === 'user' || kind === 'outfit' ? 5.1 : undefined,
  });

  return {
    ok: true,
    glb: built.glb,
    meshCount: built.meshCount,
    triangleCount: built.triangleCount,
    textureCount: raw.textureCount,
  };
}

async function fetchBufferSafe(url: string): Promise<{ok: boolean; status: number; buf: Buffer | null}> {
  const resp = await fetch(url, {
    headers: {'User-Agent': 'RobloxFactory-Admin/1.0'},
    redirect: 'follow',
  });
  if (!resp.ok) return {ok: false, status: resp.status, buf: null};
  const arr = await resp.arrayBuffer();
  return {ok: true, status: resp.status, buf: Buffer.from(arr)};
}

/** Attempt to download & parse a public Roblox XML accessory/hat/item via assetdelivery */
async function tryDownloadPublicRobloxItemMesh(assetId: string): Promise<{
  ok: true;
  mesh: NonNullable<ReturnType<typeof parseRobloxMesh>>;
  textureBuf?: Buffer;
  textureMime?: 'image/png' | 'image/jpeg';
  scale: [number, number, number];
  attachmentOffset: [number, number, number];
} | {ok: false; reason: string}> {
  const assetResp = await fetchBufferSafe(`https://assetdelivery.roblox.com/v1/asset/?id=${encodeURIComponent(assetId)}`);
  if (!assetResp.ok || !assetResp.buf) {
    return {
      ok: false,
      reason: `Roblox AssetDelivery trả về HTTP ${assetResp.status} (asset không mở quyền tải 3D công khai).`,
    };
  }

  // Case 1: Asset itself is directly a Roblox Mesh file
  const directMesh = parseRobloxMesh(assetResp.buf);
  if (directMesh) {
    return {ok: true, mesh: directMesh, scale: [1, 1, 1], attachmentOffset: [0, 0, 0]};
  }

  // Case 2: XML RBXMX/RBXM referencing MeshId & TextureId
  const head = assetResp.buf.subarray(0, 64).toString('utf8');
  if (!head.includes('<roblox')) {
    return {
      ok: false,
      reason: 'Asset dùng định dạng nhị phân độc quyền (RBXM/không phải mesh công khai) — cần xuất GLB từ Roblox Studio.',
    };
  }

  const xml = assetResp.buf.toString('utf8');
  const parsedXml = parseRobloxAccessoryXml(xml);
  if (!parsedXml.meshId) {
    return {
      ok: false,
      reason: 'Asset không chứa MeshId 3D công khai (có thể là áo/quần 2D hoặc vật phẩm không có mesh rời).',
    };
  }

  const meshResp = await fetchBufferSafe(
    `https://assetdelivery.roblox.com/v1/asset/?id=${encodeURIComponent(parsedXml.meshId)}`,
  );
  if (!meshResp.ok || !meshResp.buf) {
    return {
      ok: false,
      reason: `Không có quyền tải MeshId ${parsedXml.meshId} công khai (HTTP ${meshResp.status}).`,
    };
  }
  const mesh = parseRobloxMesh(meshResp.buf);
  if (!mesh) {
    return {
      ok: false,
      reason: `Không giải mã được định dạng mesh của MeshId ${parsedXml.meshId}.`,
    };
  }

  let textureBuf: Buffer | undefined;
  let textureMime: 'image/png' | 'image/jpeg' | undefined;
  if (parsedXml.textureId) {
    const texResp = await fetchBufferSafe(
      `https://assetdelivery.roblox.com/v1/asset/?id=${encodeURIComponent(parsedXml.textureId)}`,
    );
    if (texResp.ok && texResp.buf) {
      const mime = detectImageMime(texResp.buf);
      if (mime) {
        textureBuf = texResp.buf;
        textureMime = mime;
      }
    }
  }

  return {
    ok: true,
    mesh,
    textureBuf,
    textureMime,
    scale: parsedXml.scale,
    attachmentOffset: parsedXml.attachmentOffset,
  };
}

export interface ImportedAvatarOption {
  jobId: string;
  robloxId: string;
  name: string;
  username: string | null;
  modelVersion: string | null;
  thumbnailUrl: string | null;
  glbPath: string;
  sourceOrigin: ModelFactoryJob['sourceOrigin'];
  addedAt: string;
  updatedAt: string;
}

function getImportedAvatarsPublicDir(adminDir: string): string {
  return path.resolve(adminDir, '..', 'public', 'assets', 'imported-avatars');
}

function getCharacterLibraryPath(adminDir: string): string {
  return path.join(adminDir, 'data', 'character-library.json');
}

function isCastableAvatarJob(job: ModelFactoryJob): boolean {
  const ready = job.status === 'completed' || (job.sourceOrigin === 'crafted' && job.status === 'ready_for_viewer');
  return ready && job.kind === 'user' && /^[\w.-]+\.glb$/i.test(job.glbFileName || '');
}

function readRawCharacterLibrary(adminDir: string): ImportedAvatarOption[] {
  const libPath = getCharacterLibraryPath(adminDir);
  if (!fs.existsSync(libPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(libPath, 'utf-8')) as {items?: ImportedAvatarOption[]};
    return Array.isArray(parsed.items) ? parsed.items : [];
  } catch {
    return [];
  }
}

function writeRawCharacterLibrary(adminDir: string, items: ImportedAvatarOption[]) {
  const libPath = getCharacterLibraryPath(adminDir);
  fs.mkdirSync(path.dirname(libPath), {recursive: true});
  fs.writeFileSync(libPath, JSON.stringify({items}, null, 2), 'utf-8');
}

/** Explicitly confirm & add a completed Model Factory character job into the Character Library */
export function addJobToCharacterLibrary(
  adminDir: string,
  jobId: string,
  customName?: string,
): {ok: true; entry: ImportedAvatarOption; items: ImportedAvatarOption[]} | {ok: false; error: string} {
  const safeJobId = path.basename(jobId || '');
  const jobsRoot = path.join(adminDir, 'data', 'model-factory', 'jobs');
  const jobFile = path.join(jobsRoot, safeJobId, 'job.json');
  if (safeJobId !== jobId || !/^[\w-]+$/.test(safeJobId) || !fs.existsSync(jobFile)) {
    return {ok: false, error: 'Không tìm thấy job preview tương ứng.'};
  }

  let job: ModelFactoryJob;
  try {
    job = JSON.parse(fs.readFileSync(jobFile, 'utf-8')) as ModelFactoryJob;
  } catch {
    return {ok: false, error: 'Không đọc được metadata của job.'};
  }

  if (job.jobId !== safeJobId || !isCastableAvatarJob(job) || !job.glbFileName) {
    return {
      ok: false,
      error: 'Chỉ thêm avatar User hoặc nhân vật Craft đã xem 3D thành công. Hãy dùng BodyParts trong Craft.',
    };
  }

  const srcGlb = path.join(jobsRoot, safeJobId, job.glbFileName);
  if (!fs.existsSync(srcGlb) || !fs.lstatSync(srcGlb).isFile() || !validateGlbBuffer(fs.readFileSync(srcGlb)).ok) {
    return {ok: false, error: 'Tệp GLB của lượt nhập bị thiếu hoặc không hợp lệ.'};
  }

  const publicRoot = getImportedAvatarsPublicDir(adminDir);
  const destDir = path.join(publicRoot, safeJobId);
  fs.mkdirSync(destDir, {recursive: true});
  fs.copyFileSync(srcGlb, path.join(destDir, 'model.glb'));

  const now = new Date().toISOString();
  const entry: ImportedAvatarOption = {
    jobId: safeJobId,
    robloxId: job.robloxId,
    name: (customName || '').trim() || job.name,
    username: job.username || null,
    modelVersion: job.modelVersion || (job.bundleType ? `Bundle-${job.bundleType}` : null),
    thumbnailUrl: job.thumbnailUrl || null,
    glbPath: `assets/imported-avatars/${safeJobId}/model.glb`,
    sourceOrigin: job.sourceOrigin,
    addedAt: now,
    updatedAt: now,
  };

  const existing = readRawCharacterLibrary(adminDir).filter((it) => it.jobId !== safeJobId);
  const next = [entry, ...existing];
  writeRawCharacterLibrary(adminDir, next);
  return {ok: true, entry, items: next};
}

/** Remove an imported character from the Character Library and delete its synced public GLB */
export function removeFromCharacterLibrary(
  adminDir: string,
  jobId: string,
): {ok: true; items: ImportedAvatarOption[]} {
  const safeJobId = path.basename(jobId || '');
  const items = readRawCharacterLibrary(adminDir);
  if (safeJobId !== jobId || !/^[\w-]+$/.test(safeJobId) || !items.some(item => item.jobId === safeJobId)) {
    return {ok: true, items};
  }
  const next = items.filter((it) => it.jobId !== safeJobId);
  writeRawCharacterLibrary(adminDir, next);
  if (safeJobId) {
    const destDir = path.join(getImportedAvatarsPublicDir(adminDir), safeJobId);
    if (fs.existsSync(destDir)) {
      fs.rmSync(destDir, {recursive: true, force: true});
    }
  }
  return {ok: true, items: next};
}

/** List ONLY explicitly confirmed characters saved in admin/data/character-library.json */
export function listCompletedUserAvatars(adminDir: string): ImportedAvatarOption[] {
  return readRawCharacterLibrary(adminDir).filter(it => {
    if (!it || !/^[\w-]+$/.test(it.jobId) || it.glbPath !== `assets/imported-avatars/${it.jobId}/model.glb`) return false;
    try {
      const metadata = path.join(adminDir, 'data', 'model-factory', 'jobs', it.jobId, 'job.json');
      const job = JSON.parse(fs.readFileSync(metadata, 'utf8')) as ModelFactoryJob;
      const file = fs.lstatSync(path.join(getImportedAvatarsPublicDir(adminDir), it.jobId, 'model.glb'));
      return job.jobId === it.jobId && isCastableAvatarJob(job) && file.isFile() && file.size >= 28;
    } catch {
      return false;
    }
  });
}

export function createModelFactoryRouter(adminDir: string) {
  const router = express.Router();
  const jobsRoot = path.join(adminDir, 'data', 'model-factory', 'jobs');
  fs.mkdirSync(jobsRoot, {recursive: true});
  fs.mkdirSync(getImportedAvatarsPublicDir(adminDir), {recursive: true});

  const sseClients = new Set<express.Response>();
  const jobsMap = new Map<string, ModelFactoryJob>();

  // Load existing persisted jobs from disk on startup so reloads/restarts preserve all jobs
  for (const dirName of fs.readdirSync(jobsRoot)) {
    const jobFile = path.join(jobsRoot, dirName, 'job.json');
    if (fs.existsSync(jobFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(jobFile, 'utf-8')) as ModelFactoryJob;
        if (parsed.jobId) {
          jobsMap.set(parsed.jobId, parsed);
        }
      } catch {
        // ignore corrupted job file
      }
    }
  }

  function saveJob(job: ModelFactoryJob) {
    job.updatedAt = new Date().toISOString();
    jobsMap.set(job.jobId, job);
    const dir = path.join(jobsRoot, job.jobId);
    fs.mkdirSync(dir, {recursive: true});
    fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify(job, null, 2), 'utf-8');
    const payload = `data: ${JSON.stringify({type: 'job_update', job})}\n\n`;
    for (const res of sseClients) {
      res.write(payload);
    }
  }

  function setStep(
    job: ModelFactoryJob,
    stepId: ModelFactoryStep['id'],
    status: StepStatus,
    detail: string,
    progress: number | null = null,
  ) {
    const step = job.steps.find((s) => s.id === stepId);
    if (step) {
      step.status = status;
      step.detail = detail;
      step.progress = progress;
    }
    job.logs = [...(job.logs || []).slice(-60), `[${stepId}] ${detail}`];
    saveJob(job);
  }

  function listJobsSorted(): ModelFactoryJob[] {
    if (fs.existsSync(jobsRoot)) {
      for (const entry of fs.readdirSync(jobsRoot, {withFileTypes: true})) {
        if (!entry.isDirectory()) continue;
        const jobFile = path.join(jobsRoot, entry.name, 'job.json');
        if (fs.existsSync(jobFile)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(jobFile, 'utf-8')) as ModelFactoryJob;
            if (!jobsMap.has(entry.name) || parsed.updatedAt !== jobsMap.get(entry.name)?.updatedAt) {
              jobsMap.set(entry.name, parsed);
            }
          } catch {
            // ignore
          }
        }
      }
    }
    return Array.from(jobsMap.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  // Serve per-job GLB files directly
  router.get('/files/:jobId/:fileName', (req, res) => {
    const safeJobId = path.basename(req.params.jobId);
    const safeFile = path.basename(req.params.fileName);
    const filePath = path.join(jobsRoot, safeJobId, safeFile);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({error: 'Không tìm thấy file model.'});
      return;
    }
    if (safeFile.endsWith('.glb')) {
      res.setHeader('Content-Type', 'model/gltf-binary');
    }
    res.sendFile(filePath);
  });

  // Download GLB with clean attachment filename
  router.get('/jobs/:jobId/download', (req, res) => {
    const job = jobsMap.get(path.basename(req.params.jobId));
    if (!job || !job.glbFileName) {
      res.status(404).json({error: 'Job này chưa có file GLB để tải xuống.'});
      return;
    }
    const filePath = path.join(jobsRoot, job.jobId, job.glbFileName);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({error: 'File GLB không tồn tại trên đĩa.'});
      return;
    }
    const safeName = `${job.kind}-${job.robloxId || job.jobId}.glb`.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.download(filePath, safeName);
  });

  // Dedicated SSE stream for Model Factory
  router.get('/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`data: ${JSON.stringify({type: 'snapshot', jobs: listJobsSorted()})}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
  });

  // Instant link detection preview
  router.get('/detect', (req, res) => {
    const input = String(req.query.input || '');
    const parsed = parseRobloxInput(input);
    res.json({valid: Boolean(parsed), parsed});
  });

  // Roblox 3D Auth configuration status (stored strictly locally in admin/.env)
  router.get('/auth/status', (_req, res) => {
    const auth = readRobloxAuthFromEnv(adminDir);
    res.json({configured: Boolean(auth.mode), mode: auth.mode});
  });

  router.post('/auth/config', (req, res) => {
    const {apiKey = '', cookie = ''} = req.body || {};
    if ((!Object.hasOwn(req.body || {}, 'apiKey') && !Object.hasOwn(req.body || {}, 'cookie')) ||
      typeof apiKey !== 'string' || typeof cookie !== 'string' ||
      /[\r\n\0]/.test(apiKey + cookie) || (apiKey.trim() && cookie.trim())) {
      res.status(400).json({error: 'Chỉ dùng một khóa API hoặc cookie trên một dòng.'});
      return;
    }
    writeRobloxAuthToEnv(adminDir, apiKey, cookie);
    const auth = readRobloxAuthFromEnv(adminDir);
    res.json({ok: true, configured: Boolean(auth.mode), mode: auth.mode});
  });

  // Retry an existing job (e.g. right after saving Roblox 3D Auth)
  router.post('/jobs/:jobId/retry', (req, res) => {
    const job = jobsMap.get(path.basename(req.params.jobId));
    if (!job) {
      res.status(404).json({error: 'Không tìm thấy job.'});
      return;
    }
    const parsed = parseRobloxInput(job.input) || parseRobloxInput(job.normalizedUrl);
    if (!parsed) {
      res.status(400).json({error: 'Không thể phân tích lại link của job này.'});
      return;
    }
    job.status = 'running';
    job.needsSourceReason = null;
    job.errorMessage = null;
    job.steps = makeInitialSteps();
    setStep(job, 'detect', 'done', `Đã nhận diện: ${parsed.sourceLabel}`, 100);
    res.json({ok: true, job});
    void runRobloxJob(job, parsed);
  });

  // Upload Roblox Studio Export Selection (.obj + .mtl + .png/.jpg textures) -> auto convert to model.glb
  router.post(
    '/jobs/:jobId/upload-obj-bundle',
    express.json({limit: '65mb'}),
    (req, res) => {
      const job = jobsMap.get(path.basename(req.params.jobId));
      if (!job) {
        res.status(404).json({error: 'Không tìm thấy job.'});
        return;
      }
      const {files} = req.body as {files?: Array<{name: string; base64: string}>};
      if (!Array.isArray(files) || files.length === 0) {
        res.status(400).json({error: 'Vui lòng chọn ít nhất 1 file .obj (kèm .mtl và ảnh texture .png/.jpg nếu có).'});
        return;
      }

      let objText = '';
      let objName = '';
      let mtlText = '';
      const texturesByName = new Map<string, {buf: Buffer; mime: 'image/png' | 'image/jpeg'}>();

      for (const f of files) {
        const safeName = path.basename(f.name || '');
        const lower = safeName.toLowerCase();
        const buf = Buffer.from(f.base64 || '', 'base64');
        if (buf.length === 0) continue;
        if (lower.endsWith('.obj')) {
          objText = buf.toString('utf8');
          objName = safeName;
        } else if (lower.endsWith('.mtl')) {
          mtlText = buf.toString('utf8');
        } else if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
          const mime = detectImageMime(buf) || (lower.endsWith('.png') ? 'image/png' : 'image/jpeg');
          texturesByName.set(safeName, {buf, mime});
        }
      }

      if (!objText) {
        res.status(400).json({error: 'Không tìm thấy file .obj trong danh sách tải lên.'});
        return;
      }

      try {
        job.status = 'running';
        job.needsSourceReason = null;
        job.errorMessage = null;
        setStep(
          job,
          'import_model',
          'done',
          `Đã nhận gói OBJ từ Roblox Studio: ${objName} (${mtlText ? 'có .mtl' : 'không .mtl'}, ${texturesByName.size} ảnh texture).`,
          100,
        );
        setStep(job, 'normalize', 'running', 'Đang chuyển đổi OBJ + MTL + texture sang glTF 2.0 (.glb)...', null);

        const built = buildObjMtlGlb({
          objText,
          mtlText: mtlText || undefined,
          texturesByName,
          targetHeight: job.kind === 'user' ? 5.1 : undefined,
        });

        const check = validateGlbBuffer(built.glb);
        if (!check.ok) {
          throw new Error(check.reason);
        }

        const jobDir = path.join(jobsRoot, job.jobId);
        fs.mkdirSync(jobDir, {recursive: true});
        const outName = 'model.glb';
        fs.writeFileSync(path.join(jobDir, outName), built.glb);

        job.sourceOrigin = 'uploaded_obj';
        job.glbFileName = outName;
        job.glbSizeBytes = built.glb.length;
        job.glbUrl = `/api/model-factory/files/${encodeURIComponent(job.jobId)}/${outName}?v=${Date.now()}`;
        setStep(
          job,
          'normalize',
          'done',
          `Đã đóng gói model.glb 100% chuẩn mesh & texture (${(built.glb.length / 1024).toFixed(1)} KB, ${built.meshCount} mesh, ${built.triangleCount} tam giác).`,
          100,
        );

        job.status = 'ready_for_viewer';
        setStep(job, 'load_preview', 'running', 'Đang nạp model 3D vào viewer trình duyệt...', null);
        res.json({ok: true, job});
      } catch (err) {
        job.status = 'error';
        job.errorMessage = `Lỗi chuyển đổi OBJ sang GLB: ${String(err)}`;
        setStep(job, 'normalize', 'error', job.errorMessage, null);
        res.status(400).json({error: job.errorMessage});
      }
    },
  );

  // List all persisted jobs
  router.get('/jobs', (_req, res) => {
    res.json({jobs: listJobsSorted()});
  });

  // Get single job (with disk fallback for externally registered jobs)
  router.get('/jobs/:jobId', (req, res) => {
    const safeId = path.basename(req.params.jobId);
    let job = jobsMap.get(safeId);
    if (!job) {
      const jobFile = path.join(jobsRoot, safeId, 'job.json');
      if (fs.existsSync(jobFile)) {
        try {
          job = JSON.parse(fs.readFileSync(jobFile, 'utf-8')) as ModelFactoryJob;
          jobsMap.set(safeId, job);
        } catch {
          // ignore malformed job.json
        }
      }
    }
    if (!job) {
      res.status(404).json({error: 'Không tìm thấy job.'});
      return;
    }
    res.json({job});
  });

  // Create new Model Factory job and run real Roblox ingestion pipeline
  router.post('/jobs', (req, res) => {
    const {input} = req.body as {input?: string};
    const raw = (input || '').trim();
    const parsed = parseRobloxInput(raw);

    if (!parsed) {
      res.status(400).json({
        error:
          'Link Roblox không hợp lệ. Chỉ hỗ trợ: /users/<id>/profile, @username, /games/<placeId>/..., /catalog/<id>/..., /bundles/<id>/..., hoặc create.roblox.com/store/asset/<id>/...',
      });
      return;
    }

    const jobId = `mf-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();
    const job: ModelFactoryJob = {
      jobId,
      createdAt: now,
      updatedAt: now,
      input: raw,
      normalizedUrl: parsed.normalizedUrl,
      kind: parsed.kind,
      status: 'running',
      robloxId: parsed.id || '',
      username: parsed.username || null,
      name: parsed.username ? `@${parsed.username}` : `${parsed.sourceLabel} #${parsed.id}`,
      thumbnailUrl: null,
      sourceOrigin: null,
      needsSourceReason: null,
      errorMessage: null,
      glbUrl: null,
      glbFileName: null,
      glbSizeBytes: null,
      hasRigAndAnimations: false,
      animationNames: [],
      viewerStats: null,
      steps: makeInitialSteps(),
      logs: [`[init] Bắt đầu job ${jobId} cho ${raw}`],
    };

    setStep(job, 'detect', 'done', `Đã nhận diện: ${parsed.sourceLabel}`, 100);
    res.status(201).json({job});

    // Run async pipeline cleanly without blocking HTTP response
    void runRobloxJob(job, parsed);
  });

  // ==================== CHARACTER CRAFTER (MARKETPLACE ITEM/BUNDLE ASSEMBLER) ====================
  type CraftSlotKind =
    | 'body_parts'
    | 'shirt'
    | 'pants'
    | 'dynamic_head'
    | 'classic_face'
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

  interface CraftSlotItemPayload {
    hairAttachment?: [number,number,number];
    id: string;
    sourceKind: 'item' | 'bundle';
    robloxId: string;
    outfitId?: string | null;
    name: string;
    assetTypeName: string;
    slot: CraftSlotKind;
    attachBone: 'Head' | 'Torso';
    thumbnailUrl: string | null;
    offset?: [number, number, number];
    scale?: number;
    rotYDeg?: number;
  }

  function mapAssetTypeToCraftSlot(assetTypeId: number): {slot: CraftSlotKind; attachBone: 'Head' | 'Torso'} {
    if (assetTypeId >= 27 && assetTypeId <= 31) return {slot: 'body_parts', attachBone: 'Torso'};
    if (assetTypeId === 11) return {slot: 'shirt', attachBone: 'Torso'};
    if (assetTypeId === 12) return {slot: 'pants', attachBone: 'Torso'};
    if (assetTypeId === 18) return {slot: 'classic_face', attachBone: 'Head'};
    if (assetTypeId === 17 || assetTypeId === 79) return {slot: 'dynamic_head', attachBone: 'Head'};
    if (assetTypeId === 41) return {slot: 'hair', attachBone: 'Head'};
    if (assetTypeId === 8) return {slot: 'hat', attachBone: 'Head'};
    if (assetTypeId === 42) return {slot: 'face_acc', attachBone: 'Head'};
    if (assetTypeId === 43) return {slot: 'neck', attachBone: 'Torso'};
    if (assetTypeId === 44) return {slot: 'shoulder', attachBone: 'Torso'};
    if (assetTypeId === 45) return {slot: 'front', attachBone: 'Torso'};
    if (assetTypeId === 46) return {slot: 'back', attachBone: 'Torso'};
    if (assetTypeId === 47) return {slot: 'waist', attachBone: 'Torso'};
    if (assetTypeId === 66 || assetTypeId === 69 || assetTypeId === 70 || assetTypeId === 71 || assetTypeId === 72) {
      return {slot: 'pants_3d', attachBone: 'Torso'};
    }
    if (assetTypeId === 64 || assetTypeId === 65 || assetTypeId === 67 || assetTypeId === 68) {
      return {slot: 'jacket', attachBone: 'Torso'};
    }
    return {slot: 'accessory', attachBone: 'Head'};
  }

  // Resolve any Roblox Marketplace Item/Bundle URL or numeric ID into a craft slot piece
  router.post('/craft/resolve', async (req, res) => {
    const {input = ''} = req.body as {input?: string};
    const raw = String(input || '').trim();
    if (!raw) {
      res.status(400).json({error: 'Vui lòng dán link Item / Bundle Roblox hoặc nhập Asset ID.'});
      return;
    }

    let kind: 'item' | 'bundle' = 'item';
    let id = '';

    if (/^\d+$/.test(raw)) {
      kind = 'item';
      id = raw;
    } else {
      const parsed = parseRobloxInput(raw);
      if (!parsed || (parsed.kind !== 'item' && parsed.kind !== 'bundle') || !parsed.id) {
        res.status(400).json({
          error: 'Link không hợp lệ cho xưởng craft. Chỉ hỗ trợ link /catalog/<id>, /bundles/<id>, /store/asset/<id>, hoặc nhập trực tiếp số Asset ID.',
        });
        return;
      }
      kind = parsed.kind;
      id = parsed.id;
    }

    try {
      if (kind === 'bundle') {
        const [detailsRes, thumbRes] = await Promise.all([
          fetchJsonSafe<{
            id?: number;
            name?: string;
            bundleType?: string;
            items?: Array<{id: number; name: string; type: string; assetType?: number}>;
          }>(`https://catalog.roblox.com/v1/bundles/${encodeURIComponent(id)}/details`),
          fetchJsonSafe<{data?: Array<{imageUrl?: string}>}>(
            `https://thumbnails.roblox.com/v1/bundles/thumbnails?bundleIds=${encodeURIComponent(id)}&size=420x420&format=Png&isCircular=false`,
          ),
        ]);
        if (!detailsRes.ok || !detailsRes.data?.name) {
          res.status(404).json({error: `Không tìm thấy Bundle ID ${id} trên Roblox (HTTP ${detailsRes.status}).`});
          return;
        }
        const info = detailsRes.data;
        const outfitItem = (info.items || []).find((it) => it.type === 'UserOutfit');
        const isDynHead = info.bundleType === 'DynamicHead';
        const isBodyParts = info.bundleType === 'BodyParts';
        const item: CraftSlotItemPayload = {
          id: `bundle-${id}-${Date.now()}`,
          sourceKind: 'bundle',
          robloxId: String(info.id || id),
          outfitId: outfitItem ? String(outfitItem.id) : null,
          name: info.name || `Bundle #${id}`,
          assetTypeName: `Bundle · ${info.bundleType || 'Bundle'}`,
          slot: isDynHead ? 'dynamic_head' : isBodyParts ? 'body_parts' : 'accessory',
          attachBone: isDynHead ? 'Head' : 'Torso',
          thumbnailUrl: thumbRes.data?.data?.[0]?.imageUrl || null,
          offset: [0, 0, 0],
          scale: 1,
          rotYDeg: 0,
        };
        res.json({ok: true, item});
        return;
      }

      const [detailsRes, thumbRes] = await Promise.all([
        fetchJsonSafe<{AssetId?: number; Name?: string; AssetTypeId?: number}>(
          `https://economy.roblox.com/v2/assets/${encodeURIComponent(id)}/details`,
        ),
        fetchJsonSafe<{data?: Array<{imageUrl?: string}>}>(
          `https://thumbnails.roblox.com/v1/assets?assetIds=${encodeURIComponent(id)}&size=420x420&format=Png&isCircular=false`,
        ),
      ]);
      if (!detailsRes.ok || !detailsRes.data?.Name) {
        res.status(404).json({error: `Không tìm thấy Item ID ${id} trên Roblox (HTTP ${detailsRes.status}).`});
        return;
      }
      const info = detailsRes.data;
      const typeId = Number(info.AssetTypeId || 0);
      const {typeName} = classifyItemCategory(typeId);
      const {slot, attachBone} = mapAssetTypeToCraftSlot(typeId);

      const item: CraftSlotItemPayload = {
        id: `item-${id}-${Date.now()}`,
        sourceKind: 'item',
        robloxId: String(info.AssetId || id),
        outfitId: null,
        name: info.Name || `Item #${id}`,
        assetTypeName: typeName,
        slot,
        attachBone,
        thumbnailUrl: thumbRes.data?.data?.[0]?.imageUrl || null,
        offset: [0, 0, 0],
        scale: 1,
        rotYDeg: 0,
      };
      res.json({ok: true, item});
    } catch (err) {
      res.status(500).json({error: `Lỗi truy vấn Roblox: ${String(err)}`});
    }
  });

  // Assemble all chosen Marketplace items into a fully rigged R6 GLB with Idle/Walk/Wave/Talk animations
  router.post('/craft/build', async (req, res) => {
    const {
      name = 'Custom Roblox Character',
      rigType = 'R15',
      bodyColors = {
        head: '#F5DEC9',
        torso: '#334155',
        leftArm: '#F5DEC9',
        rightArm: '#F5DEC9',
        leftLeg: '#1E293B',
        rightLeg: '#1E293B',
      },
      bodyScale = {height: 1, width: 1, head: 1, proportions: 0, bodyType: 0},
      items = [],
      existingJobId,
    } = req.body as {
      name?: string;
      rigType?: 'R6' | 'R15';
      bodyColors?: {
        head?: string;
        torso?: string;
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
      items?: CraftSlotItemPayload[];
      existingJobId?: string;
    };

    const resolvedRig: 'R6' | 'R15' = rigType === 'R6' ? 'R6' : 'R15';
    const cleanName = String(name || '').trim() || 'Custom Roblox Character';
    const slotItems = Array.isArray(items) ? items : [];
    const jobId =
      existingJobId && jobsMap.has(path.basename(existingJobId))
        ? path.basename(existingJobId)
        : `mf-craft-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();

    const job: ModelFactoryJob = {
      jobId,
      createdAt: jobsMap.get(jobId)?.createdAt || now,
      updatedAt: now,
      input: `craft:${cleanName}`,
      normalizedUrl: 'https://www.roblox.com/catalog',
      kind: 'user',
      status: 'running',
      robloxId: slotItems[0]?.robloxId || 'custom',
      username: null,
      name: cleanName,
      avatarType: resolvedRig,
      modelVersion: `Craft-${resolvedRig}-${crypto.createHash('sha1').update(JSON.stringify({rigType: resolvedRig, bodyColors, bodyScale, slotItems})).digest('hex').slice(0, 8)}`,
      wornAssets: slotItems.map((it) => ({
        id: Number(it.robloxId) || 0,
        name: it.name,
        assetType: it.assetTypeName,
      })),
      thumbnailUrl: slotItems.find((it) => it.thumbnailUrl)?.thumbnailUrl || null,
      sourceOrigin: 'crafted',
      needsSourceReason: null,
      errorMessage: null,
      glbUrl: null,
      glbFileName: null,
      glbSizeBytes: null,
      hasRigAndAnimations: true,
      animationNames: ['Idle', 'Walk', 'Wave', 'Talk'],
      viewerStats: null,
      steps: makeInitialSteps(),
      logs: [`[craft] Bắt đầu ghép nhân vật ${resolvedRig} "${cleanName}" (${slotItems.length} món)`],
    };

    setStep(job, 'detect', 'done', `Chế độ Craft nhân vật ${resolvedRig} (${slotItems.length} món từ Marketplace)`, 100);
    setStep(job, 'fetch_info', 'done', `Đã nạp metadata cho ${slotItems.length} món trang bị.`, 100);
    setStep(job, 'import_model', 'running', 'Đang tải mesh 3D & texture thật từ Roblox 3D API cho từng món...', null);

    try {
      let baseR6ObjText: string | undefined;
      let bodyPartsBundle: CraftAttachmentInput | null = null;
      let shirtTexture: {buf: Buffer; mime: 'image/png' | 'image/jpeg'} | null = null;
      let pantsTexture: {buf: Buffer; mime: 'image/png' | 'image/jpeg'} | null = null;
      let classicFacePng: Buffer | null = null;
      let dynamicHead: CraftAttachmentInput | null = null;
      const attachments: CraftAttachmentInput[] = [];
      const warnings: string[] = [];

      const baseR6CachePath = path.join(adminDir, 'data', 'model-factory', 'base-r6-mrgrey.obj');
      if (fs.existsSync(baseR6CachePath)) {
        baseR6ObjText = fs.readFileSync(baseR6CachePath, 'utf-8');
      }

      for (const it of slotItems) {
        if (it.slot === 'body_parts') {
          const raw = await fetchRawOfficialRoblox3d(
            adminDir,
            it.outfitId ? 'outfit' : 'item',
            it.outfitId || it.robloxId,
          );
          if (!raw.ok) {
            warnings.push(`${it.name}: ${raw.reason}`);
            continue;
          }
          bodyPartsBundle = {
            id: it.id,
            name: it.name,
            slot: 'body_parts',
            attachBone: 'Torso',
            objText: raw.objText,
            mtlText: raw.mtlText,
            texturesByName: raw.texturesByName,
            yawRotateRad: raw.yawRotateRad,
            offset: it.offset || [0, 0, 0],
            scale: it.scale ?? 1,
            rotYDeg: it.rotYDeg ?? 0,
          };
        } else if (it.slot === 'shirt' || it.slot === 'pants') {
          const raw = await fetchRawOfficialRoblox3d(adminDir, 'item', it.robloxId);
          if (!raw.ok) {
            warnings.push(`${it.name}: ${raw.reason}`);
            continue;
          }
          baseR6ObjText = raw.objText;
          if (!fs.existsSync(baseR6CachePath)) {
            fs.mkdirSync(path.dirname(baseR6CachePath), {recursive: true});
            fs.writeFileSync(baseR6CachePath, raw.objText, 'utf-8');
          }
          const firstTex = Array.from(raw.texturesByName.values())[0] || null;
          if (firstTex) {
            if (it.slot === 'shirt') shirtTexture = firstTex;
            else pantsTexture = firstTex;
          }
        } else if (it.slot === 'classic_face') {
          const thumbRes = await fetchJsonSafe<{data?: Array<{imageUrl?: string}>}>(
            `https://thumbnails.roblox.com/v1/assets?assetIds=${encodeURIComponent(it.robloxId)}&size=420x420&format=Png&isCircular=false`,
          );
          const url = thumbRes.data?.data?.[0]?.imageUrl;
          if (url) {
            const imgRes = await fetchBufferSafe(url);
            if (imgRes.ok && imgRes.buf) {
              classicFacePng = imgRes.buf;
            }
          }
          if (!classicFacePng) {
            warnings.push(`${it.name}: Không tải được ảnh mặt 2D PNG.`);
          }
        } else if (it.slot === 'dynamic_head') {
          const raw = await fetchRawOfficialRoblox3d(
            adminDir,
            it.outfitId ? 'outfit' : 'item',
            it.outfitId || it.robloxId,
          );
          if (!raw.ok) {
            warnings.push(`${it.name}: ${raw.reason}`);
            continue;
          }
          dynamicHead = {
            id: it.id,
            name: it.name,
            slot: 'dynamic_head',
            attachBone: 'Head',
            objText: raw.objText,
            mtlText: raw.mtlText,
            texturesByName: raw.texturesByName,
            yawRotateRad: raw.yawRotateRad,
            offset: it.offset || [0, 0, 0],
            scale: it.scale ?? 1,
            rotYDeg: it.rotYDeg ?? 0,
          };
        } else {
          const raw = await fetchRawOfficialRoblox3d(
            adminDir,
            it.outfitId ? 'outfit' : 'item',
            it.outfitId || it.robloxId,
          );
          if (!raw.ok) {
            warnings.push(`${it.name}: ${raw.reason}`);
            continue;
          }
          // For back accessories (capes/wings), Roblox thumbnail cameras view the BACK side (+Z in native -Z-facing space),
          // so flipping 180 deg aligns the collar to +Z (front shoulders) and hem trailing cleanly behind -Z!
          let effectiveYaw = raw.yawRotateRad;
          if (it.slot === 'back') {
            effectiveYaw =
              Math.abs(raw.camDz) >= Math.abs(raw.camDx) * 0.65
                ? raw.camDz > 0
                  ? Math.PI
                  : 0
                : snapToCardinal90(raw.yawRotateRad + Math.PI);
          }
          attachments.push({
            id: it.id,
            robloxId: it.robloxId,
            hairAttachment: Array.isArray(it.hairAttachment) ? it.hairAttachment : undefined,
            name: it.name,
            slot: it.slot,
            attachBone: it.attachBone || 'Head',
            objText: raw.objText,
            mtlText: raw.mtlText,
            texturesByName: raw.texturesByName,
            yawRotateRad: effectiveYaw,
            offset: it.offset || [0, 0, 0],
            scale: it.scale ?? 1,
            rotYDeg: it.rotYDeg ?? 0,
          });
        }
      }

      const loadedCount =
        (bodyPartsBundle ? 1 : 0) +
        (shirtTexture ? 1 : 0) +
        (pantsTexture ? 1 : 0) +
        (classicFacePng ? 1 : 0) +
        (dynamicHead ? 1 : 0) +
        attachments.length;

      setStep(
        job,
        'import_model',
        'done',
        `Đã nạp thành công ${loadedCount}/${slotItems.length} món từ Roblox${warnings.length > 0 ? ` (bỏ qua: ${warnings.join('; ')})` : ''}.`,
        100,
      );

      setStep(job, 'normalize', 'running', `Đang ghép khung ${resolvedRig} có rig + 4 tư thế (Đứng/Đi/Vẫy/Nói) vào model.glb...`, null);

      const built = buildCraftedAvatarGlb({
        rigType: resolvedRig,
        bodyColors: {
          head: bodyColors.head || '#F5DEC9',
          torso: bodyColors.torso || '#334155',
          arms: bodyColors.arms || bodyColors.head || '#F5DEC9',
          legs: bodyColors.legs || '#1E293B',
          leftArm: bodyColors.leftArm || bodyColors.arms || bodyColors.head || '#F5DEC9',
          rightArm: bodyColors.rightArm || bodyColors.arms || bodyColors.head || '#F5DEC9',
          leftLeg: bodyColors.leftLeg || bodyColors.legs || '#1E293B',
          rightLeg: bodyColors.rightLeg || bodyColors.legs || '#1E293B',
        },
        bodyScale,
        bodyPartsBundle,
        baseR6ObjText,
        shirtTexture,
        pantsTexture,
        classicFacePng,
        dynamicHead,
        attachments,
      });

      const jobDir = path.join(jobsRoot, jobId);
      fs.mkdirSync(jobDir, {recursive: true});
      const outName = 'model.glb';
      fs.writeFileSync(path.join(jobDir, outName), built.glb);

      job.glbFileName = outName;
      job.glbSizeBytes = built.glb.length;
      job.glbUrl = `/api/model-factory/files/${encodeURIComponent(jobId)}/${outName}?v=${Date.now()}`;
      job.hasRigAndAnimations = true;
      job.animationNames = ['Idle', 'Walk', 'Wave', 'Talk'];
      setStep(
        job,
        'normalize',
        'done',
        `Đã xuất model.glb ${resolvedRig} rigged (${(built.glb.length / 1024).toFixed(1)} KB, ${built.meshCount} mesh, ${built.triangleCount} tam giác, 4 tư thế).`,
        100,
      );

      job.status = 'ready_for_viewer';
      setStep(job, 'load_preview', 'running', 'Đang tải nhân vật vừa craft vào viewer 3D...', null);
      res.status(201).json({ok: true, job, warnings});
    } catch (err) {
      job.status = 'error';
      job.errorMessage = `Lỗi ghép nhân vật: ${String(err)}`;
      setStep(job, 'normalize', 'error', job.errorMessage, null);
      res.status(500).json({error: job.errorMessage});
    }
  });

  // Upload GLB file to complete a job in "Cần file nguồn" (or replace existing model)
  router.post(
    '/jobs/:jobId/upload-glb',
    express.raw({type: ['application/octet-stream', 'model/gltf-binary', '*/*'], limit: '52mb'}),
    (req, res) => {
      const job = jobsMap.get(path.basename(req.params.jobId));
      if (!job) {
        res.status(404).json({error: 'Không tìm thấy job.'});
        return;
      }

      const rawName = decodeURIComponent(String(req.header('x-file-name') || 'uploaded.glb'));
      if (!rawName.toLowerCase().endsWith('.glb')) {
        res.status(400).json({error: 'Chỉ chấp nhận file định dạng .glb (glTF 2.0 binary).'});
        return;
      }

      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length === 0) {
        res.status(400).json({error: 'File tải lên bị rỗng.'});
        return;
      }
      if (buf.length > MAX_GLB_BYTES) {
        res.status(413).json({error: 'File GLB vượt quá giới hạn 50 MB.'});
        return;
      }

      const check = validateGlbBuffer(buf);
      if (!check.ok) {
        res.status(400).json({error: check.reason});
        return;
      }

      job.status = 'running';
      job.needsSourceReason = null;
      job.errorMessage = null;
      setStep(job, 'import_model', 'done', `Đã nhận file GLB tải lên: ${rawName} (${(buf.length / 1024).toFixed(1)} KB)`, 100);

      setStep(job, 'normalize', 'running', 'Đang lưu vào thư mục job và xác thực cấu trúc glTF 2.0...', null);
      const jobDir = path.join(jobsRoot, job.jobId);
      fs.mkdirSync(jobDir, {recursive: true});
      const outName = 'model.glb';
      fs.writeFileSync(path.join(jobDir, outName), buf);

      job.sourceOrigin = 'uploaded_glb';
      job.glbFileName = outName;
      job.glbSizeBytes = buf.length;
      job.glbUrl = `/api/model-factory/files/${encodeURIComponent(job.jobId)}/${outName}?v=${Date.now()}`;
      setStep(job, 'normalize', 'done', 'Đã xác thực glTF 2.0 và lưu vào thư mục riêng của job.', 100);

      job.status = 'ready_for_viewer';
      setStep(job, 'load_preview', 'running', 'Đang nạp model 3D vào viewer trình duyệt...', null);

      res.json({ok: true, job});
    },
  );

  // Viewer callback: ONLY mark job "Hoàn tất" AFTER real GLB loads in Three.js viewer!
  router.post('/jobs/:jobId/viewer-status', (req, res) => {
    const job = jobsMap.get(path.basename(req.params.jobId));
    if (!job) {
      res.status(404).json({error: 'Không tìm thấy job.'});
      return;
    }
    const {ok, error, meshCount, dimensions, animationNames} = req.body as {
      ok?: boolean;
      error?: string;
      meshCount?: number;
      dimensions?: [number, number, number];
      animationNames?: string[];
    };

    if (ok) {
      job.status = 'completed';
      job.errorMessage = null;
      job.viewerStats = {
        meshCount: Number(meshCount || 0),
        dimensions: dimensions || [0, 0, 0],
      };
      job.animationNames = Array.isArray(animationNames) ? animationNames : [];
      job.hasRigAndAnimations = job.animationNames.length > 0;
      setStep(
        job,
        'load_preview',
        'done',
        `Viewer 3D đã tải xong model thật (${job.viewerStats.meshCount} mesh${job.hasRigAndAnimations ? `, ${job.animationNames.length} animation` : ''}).`,
        100,
      );
    } else {
      job.status = 'error';
      job.errorMessage = error || 'Viewer 3D không thể đọc file GLB.';
      setStep(job, 'load_preview', 'error', job.errorMessage, null);
    }
    res.json({ok: true, job});
  });

  // ==================== REAL ROBLOX INGESTION RUNNER ====================
  async function runRobloxJob(job: ModelFactoryJob, parsed: ParsedRobloxLink) {
    try {
      setStep(job, 'fetch_info', 'running', 'Đang gọi API Roblox chính thức...', null);

      if (parsed.kind === 'user') {
        await processUserJob(job, parsed);
      } else if (parsed.kind === 'bundle') {
        await processBundleJob(job, parsed);
      } else if (parsed.kind === 'item') {
        await processItemJob(job, parsed);
      } else {
        await processPlaceJob(job, parsed);
      }
    } catch (err) {
      job.status = 'error';
      job.errorMessage = `Lỗi xử lý: ${String(err)}`;
      const runningStep = job.steps.find((s) => s.status === 'running') || job.steps[1];
      setStep(job, runningStep.id, 'error', job.errorMessage, null);
    }
  }

  async function processUserJob(job: ModelFactoryJob, parsed: ParsedRobloxLink) {
    let userId = parsed.id || '';
    if (!userId && parsed.username) {
      const lookup = await fetchJsonSafe<{data?: Array<{id: number; name: string; displayName: string}>}>(
        'https://users.roblox.com/v1/usernames/users',
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({usernames: [parsed.username], excludeBannedUsers: true}),
        },
      );
      const found = lookup.data?.data?.[0];
      if (!found) {
        job.status = 'error';
        job.errorMessage = `Không tìm thấy người dùng Roblox @${parsed.username}.`;
        setStep(job, 'fetch_info', 'error', job.errorMessage, null);
        return;
      }
      userId = String(found.id);
      job.robloxId = userId;
      job.normalizedUrl = `https://www.roblox.com/users/${userId}/profile`;
    }

    const [profileRes, avatarRes, thumbRes] = await Promise.all([
      fetchJsonSafe<{id: number; name: string; displayName: string; description?: string}>(
        `https://users.roblox.com/v1/users/${encodeURIComponent(userId)}`,
      ),
      fetchJsonSafe<{
        playerAvatarType?: string;
        scales?: {height?: number; width?: number; head?: number; depth?: number};
        bodyColor3s?: {
          headColor3: string;
          torsoColor3: string;
          rightArmColor3: string;
          leftArmColor3: string;
          rightLegColor3: string;
          leftLegColor3: string;
        };
        assets?: Array<{id: number; name: string; assetType?: {id: number; name: string}; currentVersionId?: number}>;
      }>(`https://avatar.roblox.com/v2/avatar/users/${encodeURIComponent(userId)}/avatar`),
      fetchJsonSafe<{data?: Array<{imageUrl?: string}>}>(
        `https://thumbnails.roblox.com/v1/users/avatar?userIds=${encodeURIComponent(userId)}&size=420x420&format=Png&isCircular=false`,
      ),
    ]);

    if (!profileRes.ok || !profileRes.data) {
      job.status = 'error';
      job.errorMessage = `Không tìm thấy hồ sơ người dùng Roblox ID ${userId} (HTTP ${profileRes.status}).`;
      setStep(job, 'fetch_info', 'error', job.errorMessage, null);
      return;
    }

    job.robloxId = String(profileRes.data.id);
    job.username = profileRes.data.name;
    job.name = `${profileRes.data.displayName} (@${profileRes.data.name})`;
    job.description = profileRes.data.description || '';
    job.thumbnailUrl = thumbRes.data?.data?.[0]?.imageUrl || null;

    if (!avatarRes.ok || !avatarRes.data?.bodyColor3s) {
      setStep(job, 'fetch_info', 'done', `Đã lấy hồ sơ ${job.name}, nhưng không đọc được ngoại hình đang mặc.`, 100);
      job.status = 'needs_source';
      job.needsSourceReason =
        'Roblox không trả về dữ liệu ngoại hình đang mặc (avatar API bị hạn chế). Hãy tải file GLB nhân vật lên để xem preview.';
      setStep(job, 'import_model', 'needs_source', job.needsSourceReason, null);
      return;
    }

    const av = avatarRes.data;
    const assets = av.assets || [];
    job.avatarType = av.playerAvatarType || 'R6';
    job.wornAssets = assets.map((a) => ({
      id: a.id,
      name: a.name,
      assetType: a.assetType?.name || 'Asset',
      versionId: a.currentVersionId,
    }));

    // Deterministic version fingerprint for exact worn appearance
    const versionSeed = JSON.stringify({
      t: job.avatarType,
      c: av.bodyColor3s,
      s: av.scales,
      a: assets.map((a) => `${a.id}:${a.currentVersionId || 0}`).sort(),
    });
    job.modelVersion = `${job.avatarType}-${crypto.createHash('sha1').update(versionSeed).digest('hex').slice(0, 10)}`;

    setStep(
      job,
      'fetch_info',
      'done',
      `Đã lấy ngoại hình ${job.name} · ${job.avatarType} · ${assets.length} vật phẩm đang mặc (phiên bản ${job.modelVersion}).`,
      100,
    );

    // Step 3: Prefer 100%-exact official Roblox 3D Avatar API (matches Roblox's own 3D profile viewer!)
    setStep(job, 'import_model', 'running', 'Đang lấy model 3D 100% nguyên bản từ Roblox 3D API (mesh + áo quần + tóc + phụ kiện)...', null);
    const exact3d = await tryFetchOfficialRoblox3d(adminDir, 'user', job.robloxId);
    if (exact3d.ok) {
      setStep(
        job,
        'import_model',
        'done',
        `Đã tải model 3D nguyên bản 100% từ Roblox (${exact3d.meshCount} mesh, ${exact3d.triangleCount} tam giác, ${Math.round(exact3d.textureCount)} texture).`,
        100,
      );
      setStep(job, 'normalize', 'running', 'Đang căn hướng chính diện (+Z), đặt chạm sàn và lưu model.glb...', null);

      const jobDir = path.join(jobsRoot, job.jobId);
      fs.mkdirSync(jobDir, {recursive: true});
      const outName = 'model.glb';
      fs.writeFileSync(path.join(jobDir, outName), exact3d.glb);

      job.sourceOrigin = 'roblox_3d_exact';
      job.glbFileName = outName;
      job.glbSizeBytes = exact3d.glb.length;
      job.glbUrl = `/api/model-factory/files/${encodeURIComponent(job.jobId)}/${outName}?v=${Date.now()}`;
      job.hasRigAndAnimations = false;
      job.animationNames = [];
      setStep(job, 'normalize', 'done', `Đã xuất model.glb khớp 100% ngoại hình (${(exact3d.glb.length / 1024).toFixed(1)} KB).`, 100);

      job.status = 'ready_for_viewer';
      setStep(job, 'load_preview', 'running', 'Đang tải model 3D vào viewer...', null);
      return;
    }

    // Fallback check: NEVER silently output a bare tan dummy when worn clothes/hair/head/accessories are missing!
    const ANIMATION_ASSET_TYPES = new Set([
      'IdleAnimation',
      'WalkAnimation',
      'RunAnimation',
      'JumpAnimation',
      'FallAnimation',
      'SwimAnimation',
      'ClimbAnimation',
      'MoodAnimation',
      'EmoteAnimation',
    ]);
    const visualAssets = assets.filter((a) => !ANIMATION_ASSET_TYPES.has(a.assetType?.name || ''));
    const hasUnfetchableVisuals = visualAssets.some((a) => {
      const t = a.assetType?.id || 0;
      // Shirt (11), Pants (12), TShirt (2), Face (18), DynamicHead (79), Layered Clothing (64-72), R15 BodyParts (27-31)
      return !(t === 8 || (t >= 41 && t <= 47));
    });

    const downloadedAccessories: RobloxAccessorySpec[] = [];
    if (!hasUnfetchableVisuals) {
      for (const acc of visualAssets.slice(0, 4)) {
        const dl = await tryDownloadPublicRobloxItemMesh(String(acc.id));
        if (dl.ok) {
          downloadedAccessories.push({
            id: acc.id,
            name: acc.name,
            mesh: dl.mesh,
            textureBuf: dl.textureBuf,
            textureMime: dl.textureMime,
            scale: dl.scale,
            attachmentOffset: dl.attachmentOffset,
          });
        }
      }
    }

    const missingVisualCount = visualAssets.length - downloadedAccessories.length;
    if (missingVisualCount > 0) {
      const sampleNames = visualAssets
        .slice(0, 5)
        .map((a) => `${a.name} (${a.assetType?.name || 'Item'})`)
        .join(', ');
      job.status = 'needs_source';
      job.needsSourceReason =
        `Không dựng hình nộm trơn vì nhân vật đang mặc ${visualAssets.length} món chưa tải được công khai (${sampleNames}). ` +
        `${exact3d.reason} ` +
        `Để render giống 100% như Roblox: (1) nhập Roblox 3D Auth ở trên rồi bấm "Thử lại lấy 3D 100%", HOẶC (2) xuất trực tiếp từ Roblox Studio (.glb hoặc .obj + .mtl + ảnh texture) rồi tải lên ngay bên dưới.`;
      setStep(job, 'import_model', 'needs_source', job.needsSourceReason, null);
      return;
    }

    setStep(
      job,
      'import_model',
      'done',
      `Đã dựng hình khối R6 khớp toàn bộ ${downloadedAccessories.length}/${visualAssets.length} vật phẩm công khai.`,
      100,
    );

    // Step 4: Normalize & pack standalone rigged GLB with Idle + Walk animations
    setStep(job, 'normalize', 'running', 'Đang đóng gói GLB rigged có sẵn tư thế Đứng (Idle) & Đi (Walk)...', null);
    const glbBuf = buildUserAvatarGlb({
      bodyColor3s: av.bodyColor3s!,
      scales: av.scales,
      accessories: downloadedAccessories,
    });

    const jobDir = path.join(jobsRoot, job.jobId);
    fs.mkdirSync(jobDir, {recursive: true});
    const outName = 'model.glb';
    fs.writeFileSync(path.join(jobDir, outName), glbBuf);

    job.sourceOrigin = 'roblox_public';
    job.glbFileName = outName;
    job.glbSizeBytes = glbBuf.length;
    job.glbUrl = `/api/model-factory/files/${encodeURIComponent(job.jobId)}/${outName}?v=${Date.now()}`;
    job.hasRigAndAnimations = true;
    job.animationNames = ['Idle', 'Walk'];
    setStep(job, 'normalize', 'done', `Đã chuẩn hóa model.glb (${(glbBuf.length / 1024).toFixed(1)} KB, rig R6 + Idle/Walk).`, 100);

    // Step 5: Wait for viewer confirmation before marking Hoàn tất
    job.status = 'ready_for_viewer';
    setStep(job, 'load_preview', 'running', 'Đang tải model 3D vào viewer...', null);
  }

  async function processBundleJob(job: ModelFactoryJob, parsed: ParsedRobloxLink) {
    const bundleId = parsed.id || '';
    const [detailsRes, thumbRes] = await Promise.all([
      fetchJsonSafe<{
        id?: number;
        name?: string;
        description?: string;
        bundleType?: string;
        creator?: {name?: string};
        product?: {priceInRobux?: number | null; isFree?: boolean};
        items?: Array<{id: number; name: string; type: string; assetType?: number}>;
      }>(`https://catalog.roblox.com/v1/bundles/${encodeURIComponent(bundleId)}/details`),
      fetchJsonSafe<{data?: Array<{imageUrl?: string}>}>(
        `https://thumbnails.roblox.com/v1/bundles/thumbnails?bundleIds=${encodeURIComponent(bundleId)}&size=420x420&format=Png&isCircular=false`,
      ),
    ]);

    if (!detailsRes.ok || !detailsRes.data?.name) {
      job.status = 'error';
      job.errorMessage = `Không lấy được thông tin Bundle ID ${bundleId} từ Roblox Catalog API (HTTP ${detailsRes.status}).`;
      setStep(job, 'fetch_info', 'error', job.errorMessage, null);
      return;
    }

    const info = detailsRes.data;
    const items = Array.isArray(info.items) ? info.items : [];
    const outfitItem = items.find((it) => it.type === 'UserOutfit');
    const assetItems = items.filter((it) => it.type === 'Asset');
    // Prefer non-animation/non-mood primary 3D asset (e.g. DynamicHead 79, Head/Torso/Limbs, Shoes)
    const primaryAsset = assetItems.find((it) => it.assetType !== 78 && it.assetType !== 48 && it.assetType !== 50 && it.assetType !== 51 && it.assetType !== 52 && it.assetType !== 53 && it.assetType !== 54 && it.assetType !== 55) || assetItems[0];

    const bundleType = info.bundleType || 'Bundle';
    const categoryVi: 'Trang phục' | 'Phụ kiện' | 'Đạo cụ' =
      bundleType === 'DynamicHead'
        ? 'Phụ kiện'
        : bundleType === 'BodyParts' || bundleType === 'Shoes'
          ? 'Trang phục'
          : 'Đạo cụ';

    job.robloxId = String(info.id || bundleId);
    job.name = info.name || `Bundle #${bundleId}`;
    job.description = info.description || '';
    job.bundleType = bundleType;
    job.itemCategory = categoryVi;
    job.assetTypeName = bundleType;
    job.outfitId = outfitItem ? String(outfitItem.id) : null;
    job.creatorName = info.creator?.name || null;
    job.priceInRobux = info.product?.isFree ? 0 : (info.product?.priceInRobux ?? null);
    job.bundleItems = items.map((it) => ({
      id: it.id,
      name: it.name,
      type: it.type,
      assetType: it.assetType,
    }));
    job.thumbnailUrl = thumbRes.data?.data?.[0]?.imageUrl || null;

    setStep(
      job,
      'fetch_info',
      'done',
      `Đã lấy Bundle "${job.name}" · Loại: ${bundleType} · ${items.length} thành phần${job.outfitId ? ` · Outfit ID ${job.outfitId}` : ''}.`,
      100,
    );

    setStep(job, 'import_model', 'running', 'Đang tải model 3D của Bundle từ Roblox 3D API (outfit-3d / assets-thumbnail-3d)...', null);

    // 1) Try official Roblox outfit-3d (renders full bundle in 3D!)
    let exactReason = '';
    if (job.outfitId) {
      const outfit3d = await tryFetchOfficialRoblox3d(adminDir, 'outfit', job.outfitId);
      if (outfit3d.ok) {
        setStep(
          job,
          'import_model',
          'done',
          `Đã tải model 3D nguyên bản 100% của Bundle qua outfit-3d (${outfit3d.meshCount} mesh, ${outfit3d.triangleCount} tam giác, ${Math.round(outfit3d.textureCount)} texture).`,
          100,
        );
        setStep(job, 'normalize', 'running', 'Đang lưu model.glb...', null);
        const jobDir = path.join(jobsRoot, job.jobId);
        fs.mkdirSync(jobDir, {recursive: true});
        const outName = 'model.glb';
        fs.writeFileSync(path.join(jobDir, outName), outfit3d.glb);

        job.sourceOrigin = 'roblox_3d_exact';
        job.glbFileName = outName;
        job.glbSizeBytes = outfit3d.glb.length;
        job.glbUrl = `/api/model-factory/files/${encodeURIComponent(job.jobId)}/${outName}?v=${Date.now()}`;
        setStep(job, 'normalize', 'done', `Đã xuất model.glb Bundle (${(outfit3d.glb.length / 1024).toFixed(1)} KB).`, 100);
        job.status = 'ready_for_viewer';
        setStep(job, 'load_preview', 'running', 'Đang tải model 3D vào viewer...', null);
        return;
      }
      exactReason = outfit3d.reason;
    }

    // 2) Try official assets-thumbnail-3d on primary Asset inside the bundle
    if (primaryAsset) {
      const asset3d = await tryFetchOfficialRoblox3d(adminDir, 'item', String(primaryAsset.id));
      if (asset3d.ok) {
        setStep(
          job,
          'import_model',
          'done',
          `Đã tải mesh 3D thành phần "${primaryAsset.name}" qua assets-thumbnail-3d (${asset3d.meshCount} mesh, ${asset3d.triangleCount} tam giác).`,
          100,
        );
        setStep(job, 'normalize', 'running', 'Đang lưu model.glb...', null);
        const jobDir = path.join(jobsRoot, job.jobId);
        fs.mkdirSync(jobDir, {recursive: true});
        const outName = 'model.glb';
        fs.writeFileSync(path.join(jobDir, outName), asset3d.glb);

        job.sourceOrigin = 'roblox_3d_exact';
        job.glbFileName = outName;
        job.glbSizeBytes = asset3d.glb.length;
        job.glbUrl = `/api/model-factory/files/${encodeURIComponent(job.jobId)}/${outName}?v=${Date.now()}`;
        setStep(job, 'normalize', 'done', `Đã xuất model.glb Bundle (${(asset3d.glb.length / 1024).toFixed(1)} KB).`, 100);
        job.status = 'ready_for_viewer';
        setStep(job, 'load_preview', 'running', 'Đang tải model 3D vào viewer...', null);
        return;
      }
      if (!exactReason) exactReason = asset3d.reason;

      // 3) Fallback: try public Roblox AssetDelivery if classic XML mesh
      const dl = await tryDownloadPublicRobloxItemMesh(String(primaryAsset.id));
      if (dl.ok) {
        setStep(
          job,
          'import_model',
          'done',
          `Đã tải mesh 3D công khai cho "${primaryAsset.name}" (${Math.round(dl.mesh.indices.length / 3)} tam giác).`,
          100,
        );
        setStep(job, 'normalize', 'running', 'Đang đóng gói model.glb...', null);
        const glbBuf = buildItemGlb(dl.mesh, job.name, dl.textureBuf, dl.textureMime, dl.scale);
        const jobDir = path.join(jobsRoot, job.jobId);
        fs.mkdirSync(jobDir, {recursive: true});
        const outName = 'model.glb';
        fs.writeFileSync(path.join(jobDir, outName), glbBuf);

        job.sourceOrigin = 'roblox_public';
        job.glbFileName = outName;
        job.glbSizeBytes = glbBuf.length;
        job.glbUrl = `/api/model-factory/files/${encodeURIComponent(job.jobId)}/${outName}?v=${Date.now()}`;
        setStep(job, 'normalize', 'done', `Đã chuẩn hóa model.glb (${(glbBuf.length / 1024).toFixed(1)} KB).`, 100);
        job.status = 'ready_for_viewer';
        setStep(job, 'load_preview', 'running', 'Đang tải model 3D vào viewer...', null);
        return;
      }
    }

    job.status = 'needs_source';
    job.needsSourceReason =
      `Đã crawl đủ metadata của Bundle "${job.name}" (${bundleType}, ${items.length} thành phần${job.outfitId ? `, Outfit ID ${job.outfitId}` : ''}), nhưng chưa tải được mesh 3D công khai. ` +
      `${exactReason ? `${exactReason} ` : ''}` +
      `Hãy cấu hình Roblox 3D Auth rồi bấm "Thử lại lấy 3D 100%", HOẶC chạy lệnh Roblox Studio bên dưới và tải file .glb / .obj+.mtl+.png lên.`;
    setStep(job, 'import_model', 'needs_source', job.needsSourceReason, null);
  }

  async function processItemJob(job: ModelFactoryJob, parsed: ParsedRobloxLink) {
    const assetId = parsed.id || '';
    const [detailsRes, thumbRes] = await Promise.all([
      fetchJsonSafe<{
        AssetId?: number;
        Name?: string;
        Description?: string;
        AssetTypeId?: number;
        Creator?: {Name?: string};
      }>(`https://economy.roblox.com/v2/assets/${encodeURIComponent(assetId)}/details`),
      fetchJsonSafe<{data?: Array<{imageUrl?: string}>}>(
        `https://thumbnails.roblox.com/v1/assets?assetIds=${encodeURIComponent(assetId)}&size=420x420&format=Png&isCircular=false`,
      ),
    ]);

    if (!detailsRes.ok || !detailsRes.data?.Name) {
      job.status = 'error';
      job.errorMessage = `Không lấy được metadata của Item ID ${assetId} (HTTP ${detailsRes.status}).`;
      setStep(job, 'fetch_info', 'error', job.errorMessage, null);
      return;
    }

    const info = detailsRes.data;
    const {category, typeName} = classifyItemCategory(Number(info.AssetTypeId || 0));
    job.robloxId = String(info.AssetId || assetId);
    job.name = info.Name || `Item #${assetId}`;
    job.description = info.Description || '';
    job.itemCategory = category;
    job.assetTypeName = typeName;
    job.thumbnailUrl = thumbRes.data?.data?.[0]?.imageUrl || null;

    setStep(
      job,
      'fetch_info',
      'done',
      `Đã lấy metadata: "${job.name}" · Phân loại: ${category} (${typeName}).`,
      100,
    );

    setStep(job, 'import_model', 'running', 'Đang lấy mesh & texture 3D từ Roblox 3D API / AssetDelivery...', null);
    const exactItem = await tryFetchOfficialRoblox3d(adminDir, 'item', job.robloxId);
    if (exactItem.ok) {
      setStep(
        job,
        'import_model',
        'done',
        `Đã tải model 3D nguyên bản 100% từ Roblox (${exactItem.meshCount} mesh, ${exactItem.triangleCount} tam giác, ${Math.round(exactItem.textureCount)} texture).`,
        100,
      );
      setStep(job, 'normalize', 'running', 'Đang lưu model.glb...', null);
      const jobDir = path.join(jobsRoot, job.jobId);
      fs.mkdirSync(jobDir, {recursive: true});
      const outName = 'model.glb';
      fs.writeFileSync(path.join(jobDir, outName), exactItem.glb);

      job.sourceOrigin = 'roblox_3d_exact';
      job.glbFileName = outName;
      job.glbSizeBytes = exactItem.glb.length;
      job.glbUrl = `/api/model-factory/files/${encodeURIComponent(job.jobId)}/${outName}?v=${Date.now()}`;
      setStep(job, 'normalize', 'done', `Đã chuẩn hóa model.glb (${(exactItem.glb.length / 1024).toFixed(1)} KB).`, 100);
      job.status = 'ready_for_viewer';
      setStep(job, 'load_preview', 'running', 'Đang tải model 3D vào viewer...', null);
      return;
    }

    const dl = await tryDownloadPublicRobloxItemMesh(job.robloxId);

    if (!dl.ok) {
      job.status = 'needs_source';
      job.needsSourceReason = `${dl.reason} Ảnh thumbnail bên dưới chỉ dùng để tham chiếu — hãy cấu hình Roblox 3D Auth rồi bấm Thử lại, hoặc tải file .glb / .obj+.mtl+.png từ Roblox Studio lên.`;
      setStep(job, 'import_model', 'needs_source', job.needsSourceReason, null);
      return;
    }

    setStep(
      job,
      'import_model',
      'done',
      `Đã tải thành công mesh 3D (${Math.round(dl.mesh.indices.length / 3)} tam giác)${dl.textureBuf ? ' kèm texture PNG/JPG' : ''}.`,
      100,
    );

    setStep(job, 'normalize', 'running', 'Đang căn tâm, chuẩn hóa tọa độ và xuất model.glb...', null);
    const glbBuf = buildItemGlb(dl.mesh, job.name, dl.textureBuf, dl.textureMime, dl.scale);
    const jobDir = path.join(jobsRoot, job.jobId);
    fs.mkdirSync(jobDir, {recursive: true});
    const outName = 'model.glb';
    fs.writeFileSync(path.join(jobDir, outName), glbBuf);

    job.sourceOrigin = 'roblox_public';
    job.glbFileName = outName;
    job.glbSizeBytes = glbBuf.length;
    job.glbUrl = `/api/model-factory/files/${encodeURIComponent(job.jobId)}/${outName}?v=${Date.now()}`;
    setStep(job, 'normalize', 'done', `Đã chuẩn hóa model.glb (${(glbBuf.length / 1024).toFixed(1)} KB).`, 100);

    job.status = 'ready_for_viewer';
    setStep(job, 'load_preview', 'running', 'Đang tải model 3D vào viewer...', null);
  }

  async function processPlaceJob(job: ModelFactoryJob, parsed: ParsedRobloxLink) {
    const placeId = parsed.id || '';
    const uniRes = await fetchJsonSafe<{universeId?: number}>(
      `https://apis.roblox.com/universes/v1/places/${encodeURIComponent(placeId)}/universe`,
    );

    if (!uniRes.ok || !uniRes.data?.universeId) {
      job.status = 'error';
      job.errorMessage = `Không tìm thấy Place ID ${placeId} trên Roblox (HTTP ${uniRes.status}).`;
      setStep(job, 'fetch_info', 'error', job.errorMessage, null);
      return;
    }

    const universeId = String(uniRes.data.universeId);
    job.universeId = universeId;

    const [gameRes, iconRes] = await Promise.all([
      fetchJsonSafe<{data?: Array<{name?: string; description?: string; playing?: number; visits?: number}>}>(
        `https://games.roblox.com/v1/games?universeIds=${encodeURIComponent(universeId)}`,
      ),
      fetchJsonSafe<{data?: Array<{imageUrl?: string}>}>(
        `https://thumbnails.roblox.com/v1/games/icons?universeIds=${encodeURIComponent(universeId)}&size=512x512&format=Png&isCircular=false`,
      ),
    ]);

    const game = gameRes.data?.data?.[0];
    job.robloxId = placeId;
    job.name = game?.name || `Place #${placeId}`;
    job.description = game?.description || '';
    job.thumbnailUrl = iconRes.data?.data?.[0]?.imageUrl || null;

    setStep(
      job,
      'fetch_info',
      'done',
      `Đã lấy thông tin Place "${job.name}" (Place ID ${placeId} · Universe ${universeId}).`,
      100,
    );

    // Roblox does NOT expose public unauthenticated 3D scene/map export for Places.
    job.status = 'needs_source';
    job.needsSourceReason =
      'Roblox không mở API xuất hình học 3D công khai cho Place/Map. Vui lòng xuất khu vực map từ Roblox Studio sang file .glb rồi bấm "Tải GLB lên" ngay trong job này.';
    setStep(job, 'import_model', 'needs_source', job.needsSourceReason, null);
  }

  return router;
}

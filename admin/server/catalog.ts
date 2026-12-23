import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import {marketRouter} from './marketRouter';
import {catalogSources, type CatalogIndex, type CatalogItem, type CatalogVersion} from '../src/utils/catalogFilters';
import {marketplaceKey, wornKey, type CatalogKey} from '../src/utils/catalogLinks';
import type {ModelFactoryJob} from './modelFactory';

const text = (v: unknown) => typeof v === 'string' ? v.trim() : '';
const date = (v: unknown) => Number.isFinite(Date.parse(text(v))) ? new Date(text(v)).toISOString() : null;
const thumb = (v: unknown) => /^https:\/\/[\w.-]+\.rbxcdn\.com\//i.test(text(v)) ? text(v) : undefined;
const parseJson = async (file: string) => JSON.parse((await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
const isAbsent = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

// Restrict file references to ordinary files immediately inside the expected directory.
async function localFile(dir: string, name: string) {
  if (!name || /[\\/:]/.test(name)) return false;
  try {
    const info = await fs.lstat(path.join(dir, name));
    return info.isFile() && info.size > 0;
  } catch {
    return false;
  }
}

// Inspect the GLB header and JSON only. No binary mesh or texture data is needed for browsing.
async function checkedGlb(dir: string, file: string, baseUrl: string) {
  if (!/^[\w.-]+\.glb$/i.test(file) || !await localFile(dir, file)) return {};
  try {
    const handle = await fs.open(path.join(dir, file), 'r');
    try {
      const stat = await handle.stat();
      const header = Buffer.alloc(20);
      await handle.read(header, 0, 20, 0);
      const length = header.readUInt32LE(12);
      if (header.toString('ascii', 0, 4) !== 'glTF' || header.readUInt32LE(4) !== 2 ||
        header.readUInt32LE(8) !== stat.size || header.toString('ascii', 16, 20) !== 'JSON' ||
        length + 20 > stat.size || length > 16 * 1024 * 1024) return {};
      const json = Buffer.alloc(length);
      await handle.read(json, 0, length, 20);
      const model = JSON.parse(json.toString('utf8'));
      if (model.asset?.version !== '2.0' || !model.meshes?.length) return {};
      return {glbUrl: `${baseUrl}/${file}?v=${stat.mtimeMs}`};
    } finally {
      await handle.close();
    }
  } catch {
    return {};
  }
}

// The three project exporters quote every CSV cell and escape quotes by doubling them.
function readCsv(csv: string) {
  const lines = csv.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const cells = (line: string) => Array.from(line.matchAll(/"((?:[^"]|"")*)"/g), m => m[1].replace(/""/g, '"'));
  const headers = cells(lines.shift() || '');
  if (!headers.includes('url') || !headers.includes('id')) throw new Error('CSV');
  return lines.map(line => {
    const values = cells(line);
    return Object.fromEntries(headers.map((key, i) => [key, values[i]]));
  });
}

type Row = Record<string, unknown>;
const accessoryNames: Record<string, string> = {
  Hat: 'Mũ', FaceAccessory: 'Mặt', NeckAccessory: 'Cổ', ShoulderAccessory: 'Vai',
  FrontAccessory: 'Trước ngực', BackAccessory: 'Lưng', WaistAccessory: 'Eo',
};

function categories(key: CatalogKey, row: Row): string[] {
  const kind = text(row.kind).replaceAll(' ', '');
  const labels: string[] = [];
  if (Array.isArray(row.categories)) {
    for (const entry of row.categories) {
      const label = text(entry);
      if (!label) continue;
      labels.push(label);
      if (label.includes(' / ')) labels.push(label.split(' / ')[0]);
    }
  }
  const part = Object.hasOwn(accessoryNames, kind) && accessoryNames[kind];
  if (part) labels.push('Phụ kiện / ' + part, 'Phụ kiện');
  else if (/shirt|pants|jacket|sweater|shorts|shoe|skirt/i.test(kind)) labels.push('Trang phục');
  else if (/hair/i.test(kind)) labels.push('Tóc');
  else if (/head/i.test(kind) && (!row.bundleType || Number(row.bundleType) === 4 || row.bundleType === 'DynamicHead')) labels.push('Đầu');
  else if (/face/i.test(kind)) labels.push('Khuôn mặt');
  else if (/accessory/i.test(kind)) labels.push('Phụ kiện');
  else if (/gear/i.test(kind)) labels.push('Đạo cụ');
  if (kind === 'Emote') labels.push('Emote');
  if (/animation|emote/i.test(kind) || Number(row.bundleType) === 2) labels.push('Hoạt ảnh');
  if (key.startsWith('bundle:')) labels.push('Bundle');
  if (text(row.category)) labels.push(text(row.category));
  return labels.length ? labels : ['Khác'];
}

function addComponents(item: CatalogItem, parts: unknown) {
  if (!Array.isArray(parts)) return;
  for (const part of parts) {
    if (!part || (part.type && part.type !== 'Asset') || !/^\d+$/.test(String(part.id))) continue;
    if (!part.type && !part.assetType) continue; // Untyped outfits are not individual assets.
    item.components ??= [];
    if (!item.components.some(p => p.id === String(part.id))) {
      item.components.push({id: String(part.id), name: text(part.name)});
    }
  }
}

export async function readCatalog(adminDir: string): Promise<CatalogIndex> {
  const root = path.resolve(adminDir, '..');
  const assets = path.join(root, 'public', 'assets');
  const rawDir = path.join(adminDir, 'data', 'animations-raw');
  const jobsDir = path.join(adminDir, 'data', 'model-factory', 'jobs');
  const index = new Map<CatalogKey, CatalogItem>();
  const warnings = new Set<string>();

  function merge(key: CatalogKey, row: Row, version: CatalogVersion) {
    const id = key.split(':')[1];
    const item: CatalogItem = index.get(key) || {
      key, id, name: text(row.name) || id, categories: [], versions: [], state: 'metadata', importedAt: null,
    };
    if (item.name === id && text(row.name)) item.name = text(row.name);
    item.creator ||= text(row.creator) || undefined;
    if (typeof row.price === 'number') item.price ??= row.price;
    item.thumbnailUrl ||= thumb(row.thumbnailUrl);
    const labels = new Set([...item.categories, ...categories(key, row)]);
    if (labels.size > 1) labels.delete('Khác');
    item.categories = [...labels];
    item.versions.push(version);
    addComponents(item, row.bundledItems);
    index.set(key, item);
    return item;
  }

  for (const source of ['marketplace', 'clothing', 'accessories', 'faces', 'animations', 'props'] as const) {
    const dir = path.join(assets, source);
    const label = catalogSources[source];
    const rows: Row[] = [];
    let generated: string | null = null;
    let loaded = false;
    try {
      const data = await parseJson(path.join(dir, 'catalog.json'));
      if (!Array.isArray(data.items)) throw new Error('items');
      generated = date(data.generatedAt);
      rows.push(...data.items);
      loaded = true;
    } catch (err) {
      if (!isAbsent(err)) warnings.add(`Không đọc được ${source}/catalog.json.`);
    }
    const count = rows.length;
    if (source !== 'props' && source !== 'marketplace') {
      try {
        rows.push(...readCsv(await fs.readFile(path.join(root, 'roblox-' + source + '.csv'), 'utf8')));
        loaded = true;
      } catch (err) {
        if (!isAbsent(err)) warnings.add(`Không đọc được roblox-${source}.csv.`);
      }
      if (!loaded && source !== 'clothing') warnings.add(`Chưa có dữ liệu cho nguồn “${label}”.`);
    }
    const fromJson = new Set<CatalogKey>();
    for (const [i, row] of rows.entries()) {
      const key = marketplaceKey(row?.url);
      if (!key || key.split(':')[1] !== String(row?.id)) {
        warnings.add(`Đã bỏ qua dòng thiếu liên kết hoặc sai ID trong ${label}.`);
        continue;
      }
      if (i >= count && fromJson.has(key)) continue;
      if (i < count) fromJson.add(key);
      const importedAt = date(row.importedAt) || (i < count ? generated : null);
      const version: CatalogVersion = {source, importedAt, state: 'metadata', fileName: i < count ? `${source}/catalog.json` : `roblox-${source}.csv`};
      if (source === 'props' && row.glbFileName) {
        version.fileName = text(row.glbFileName);
        Object.assign(version, await checkedGlb(dir, version.fileName, '/api/catalog/props'));
        version.state = version.glbUrl ? 'available' : 'missing';
      }
      const item = merge(key, row, version);
      if (source !== 'animations') continue;

      const raw = `emote-${item.id}.rbxm`;
      if (key.startsWith('asset:') && row.kind === 'Emote' && row.rawFile === 'admin/data/animations-raw/' + raw) {
        item.versions.push({source: 'raw', fileName: raw, importedAt, state: await localFile(rawDir, raw) ? 'raw' : 'missing'});
      }
      const bundle = `bundle-${item.id}.json`;
      if (key.startsWith('bundle:') && row.bundleMetaFile === 'admin/data/animations-raw/' + bundle) {
        try {
          const info = await parseJson(path.join(rawDir, bundle));
          if (String(info.id) === item.id) addComponents(item, info.items);
          else warnings.add(`Sai ID trong ${bundle}.`);
        } catch {
          warnings.add(`Không đọc được ${bundle}.`);
        }
      }
    }
  }

  const avatars: ModelFactoryJob[] = [];
  const dirs = await fs.readdir(jobsDir, {withFileTypes: true}).catch((err) => {
    if (!isAbsent(err)) warnings.add('Không đọc được lịch sử Model Factory.');
    return [];
  });
  for (const dir of dirs) {
    if (!dir.isDirectory() || !/^[\w-]+$/.test(dir.name)) continue;
    const jobDir = path.join(jobsDir, dir.name);
    try {
      const job: ModelFactoryJob = await parseJson(path.join(jobDir, 'job.json'));
      if (job.jobId !== dir.name) throw new Error('jobId');
      if (job.kind === 'user' && Array.isArray(job.wornAssets)) avatars.push(job);
      if (job.status !== 'completed' || job.sourceOrigin === 'crafted' || !['item', 'bundle'].includes(job.kind)) continue;
      const key = marketplaceKey(job.normalizedUrl || job.input);
      if (!key || key !== (job.kind === 'item' ? 'asset:' : 'bundle:') + job.robloxId) continue;
      const fileName = text(job.glbFileName);
      const {glbUrl} = await checkedGlb(jobDir, fileName, '/api/model-factory/files/' + job.jobId);
      merge(key, {
        name: job.name, kind: job.assetTypeName || job.bundleType, category: job.itemCategory,
        creator: job.creatorName, thumbnailUrl: job.thumbnailUrl, bundledItems: job.bundleItems,
      }, {
        source: 'factory', importedAt: date(job.createdAt), state: glbUrl ? 'available' : 'missing',
        jobId: job.jobId, fileName, glbUrl, modelVersion: text(job.modelVersion) || undefined,
      });
    } catch {
      warnings.add(`Không đọc được lượt nhập ${dir.name}.`);
    }
  }

  for (const job of avatars) {
    for (const worn of job.wornAssets || []) {
      if (!worn || !Number.isSafeInteger(worn.id) || typeof worn.assetType !== 'string') continue;
      const item = index.get(wornKey(worn));
      if (!item) continue;
      item.avatars ??= [];
      if (!item.avatars.some(a => a.jobId === job.jobId)) item.avatars.push({jobId: job.jobId, name: text(job.name)});
    }
  }

  for (const item of index.values()) {
    for (const component of item.components || []) {
      const child = index.get(`asset:${component.id}`);
      if (child) (child.inBundles ??= []).push({key: item.key, name: item.name});
    }
    item.versions.sort((a,b) => (b.importedAt || '').localeCompare(a.importedAt || ''));
    item.importedAt = item.versions[0].importedAt;
    item.state = (['available', 'raw', 'missing'] as const).find(state => item.versions.some(v => v.state === state)) || 'metadata';
  }
  return {items: [...index.values()], warnings: [...warnings]};
}

export function createCatalogRouter(adminDir: string,busy=()=>false) {
  const router = express.Router();
  router.use(marketRouter(adminDir,()=>readCatalog(adminDir),busy));
  router.get('/', async (req, res) => {
    try {
      const result = await readCatalog(adminDir);
      res.set('Cache-Control', 'no-store');
      if (req.query.keys === '1') res.json({keys: result.items.map(item => item.key)});
      else res.json(result);
    } catch {
      res.status(500).json({error: 'Không đọc được kho Marketplace cục bộ.'});
    }
  });
  router.get('/props/:file', async (req, res) => {
    const dir = path.resolve(adminDir, '../public/assets/props');
    const file = req.params.file;
    const {glbUrl} = await checkedGlb(dir, file, '/api/catalog/props');
    if (!glbUrl) res.sendStatus(404);
    else res.type('model/gltf-binary').sendFile(path.join(dir, file));
  });
  return router;
}

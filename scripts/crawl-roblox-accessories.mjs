import fs from 'node:fs';
import path from 'node:path';

const IS_CLOTHING = process.argv.includes('--clothing');
const TAXONOMY = IS_CLOTHING ? '5G3bZScC9Hxp2D2EUtGSNm' : 'wNYJso48d1XnhMyFWT3oX3';
const REPO_ROOT = process.cwd();
const OUT_DIR = path.join(REPO_ROOT, 'public', 'assets', IS_CLOTHING ? 'clothing' : 'accessories');
const CSV_PATH = path.join(REPO_ROOT, IS_CLOTHING ? 'roblox-clothing.csv' : 'roblox-accessories.csv');

const SOURCE_URL = `https://www.roblox.com/catalog?taxonomy=${TAXONOMY}&salesTypeFilter=1`;
const BASE_API =
  `https://catalog.roblox.com/v1/search/items/details?taxonomy=${TAXONOMY}&salesTypeFilter=1&limit=30`;

const ASSET_TYPE_LABELS = {
  2: 'ClassicTShirt',
  8: 'Hat',
  11: 'ClassicShirt',
  12: 'ClassicPants',
  17: 'Head',
  18: 'ClassicFace',
  19: 'Gear',
  41: 'HairAccessory',
  42: 'FaceAccessory',
  43: 'NeckAccessory',
  44: 'ShoulderAccessory',
  45: 'FrontAccessory',
  46: 'BackAccessory',
  47: 'WaistAccessory',
  64: 'TShirtAccessory',
  65: 'ShirtAccessory',
  66: 'PantsAccessory',
  67: 'JacketAccessory',
  68: 'SweaterAccessory',
  69: 'ShortsAccessory',
  70: 'LeftShoeAccessory',
  71: 'RightShoeAccessory',
  72: 'DressSkirtAccessory',
  76: 'EyebrowAccessory',
  77: 'EyelashAccessory',
  78: 'MoodAnimation',
  79: 'DynamicHead',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJsonWithRetry(url) {
  for (let attempt = 1; attempt <= 8; attempt++) {
    const res = await fetch(url);
    if (res.ok) return await res.json();
    if (res.status === 429 || res.status >= 500) {
      const ra = Number(res.headers.get('retry-after') || '0');
      const waitSec = Math.max(ra, 15 + attempt * 15);
      console.log(`[429/retry] attempt ${attempt} on ${url.slice(0, 85)}... waiting ${waitSec}s`);
      await sleep(waitSec * 1000);
      continue;
    }
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  throw new Error(`Exhausted retries for ${url}`);
}

function csvEscape(v) {
  const s = String(v ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

fs.mkdirSync(OUT_DIR, {recursive: true});

const itemsMap = new Map();
let cursor = null;
const seenCursors = new Set();
let pageNum = 0;
const MAX_PAGES = 200;

do {
  pageNum++;
  let url = BASE_API;
  if (cursor) {
    if (seenCursors.has(cursor)) {
      throw new Error(`Duplicate cursor returned on page ${pageNum}`);
    }
    seenCursors.add(cursor);
    url += `&Cursor=${encodeURIComponent(cursor)}`;
    await sleep(1100);
  }

  const page = await fetchJsonWithRetry(url);
  for (const item of page.data || []) {
    const id = String(item.id);
    const isBundle = item.itemType === 'Bundle';
    const kind = isBundle
      ? item.bundleType === 4
        ? 'DynamicHeadBundle'
        : item.bundleType === 2
          ? 'AnimationBundle'
          : 'Bundle'
      : ASSET_TYPE_LABELS[item.assetType] || `AssetType_${item.assetType ?? 'unknown'}`;
    const pathPart = isBundle ? 'bundles' : 'catalog';

    itemsMap.set(`${item.itemType}:${id}`, {
      id,
      name: item.name || `Item ${id}`,
      itemType: item.itemType,
      kind,
      assetType: item.assetType ?? null,
      bundleType: item.bundleType ?? null,
      creator: item.creatorName || 'Roblox',
      price: typeof item.price === 'number' ? item.price : null,
      url: `https://www.roblox.com/${pathPart}/${id}`,
      bundledItems: Array.isArray(item.bundledItems)
        ? item.bundledItems.map((b) => ({id: String(b.id), name: b.name, assetType: b.assetType}))
        : [],
      thumbnailUrl: null,
    });
  }

  cursor = page.nextPageCursor || null;
  if (pageNum % 5 === 0 || !cursor || pageNum >= MAX_PAGES) {
    console.log(`Page ${pageNum} done (unique items: ${itemsMap.size})`);
  }
} while (cursor && pageNum < MAX_PAGES);

const allItems = [...itemsMap.values()];
const bundleIds = allItems.filter((x) => x.itemType === 'Bundle').map((x) => x.id);
const assetIds = allItems.filter((x) => x.itemType !== 'Bundle').map((x) => x.id);

for (let i = 0; i < bundleIds.length; i += 100) {
  const chunk = bundleIds.slice(i, i + 100);
  try {
    const data = await fetchJsonWithRetry(
      `https://thumbnails.roblox.com/v1/bundles/thumbnails?bundleIds=${chunk.join(',')}&size=420x420&format=Png&isCircular=false`,
    );
    const map = new Map((data.data || []).map((d) => [String(d.targetId), d.imageUrl || null]));
    for (const item of allItems) {
      if (item.itemType === 'Bundle' && map.has(item.id)) {
        item.thumbnailUrl = map.get(item.id);
      }
    }
  } catch {
    // ignore batch failure
  }
  await sleep(300);
}

for (let i = 0; i < assetIds.length; i += 100) {
  const chunk = assetIds.slice(i, i + 100);
  try {
    const data = await fetchJsonWithRetry(
      `https://thumbnails.roblox.com/v1/assets?assetIds=${chunk.join(',')}&returnPolicy=PlaceHolder&size=420x420&format=Png&isCircular=false`,
    );
    const map = new Map((data.data || []).map((d) => [String(d.targetId), d.imageUrl || null]));
    for (const item of allItems) {
      if (item.itemType !== 'Bundle' && map.has(item.id)) {
        item.thumbnailUrl = map.get(item.id);
      }
    }
  } catch {
    // ignore batch failure
  }
  await sleep(300);
}

allItems.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));

const byKind = {};
for (const item of allItems) {
  byKind[item.kind] = (byKind[item.kind] || 0) + 1;
}

const catalog = {
  generatedAt: new Date().toISOString(),
  sourceUrl: SOURCE_URL,
  total: allItems.length,
  pagesCrawled: pageNum,
  truncatedAtMaxPages: Boolean(cursor && pageNum >= MAX_PAGES),
  byKind,
  items: allItems,
};

fs.writeFileSync(path.join(OUT_DIR, 'catalog.json'), JSON.stringify(catalog, null, 2), 'utf-8');

const csvHeader = '"id","name","itemType","kind","creator","price","url","thumbnailUrl"';
const csvRows = allItems.map((x) =>
  [x.id, x.name, x.itemType, x.kind, x.creator, x.price ?? '', x.url, x.thumbnailUrl ?? ''].map(csvEscape).join(','),
);
fs.writeFileSync(CSV_PATH, '\uFEFF' + [csvHeader, ...csvRows].join('\n'), 'utf-8');

console.log(
  JSON.stringify({
    ok: true,
    total: catalog.total,
    pagesCrawled: catalog.pagesCrawled,
    truncatedAtMaxPages: catalog.truncatedAtMaxPages,
    withThumbs: allItems.filter((x) => Boolean(x.thumbnailUrl)).length,
    byKind,
  }),
);

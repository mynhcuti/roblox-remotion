import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = process.cwd();
const OUT_DIR = path.join(REPO_ROOT, 'public', 'assets', 'faces');
const CSV_PATH = path.join(REPO_ROOT, 'roblox-faces.csv');
const RAW_DIR = path.join(REPO_ROOT, 'admin', 'data', 'faces-raw');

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

function inferExpressionTags(name, kind) {
  const n = (name || '').toLowerCase();
  const tags = new Set([kind]);
  if (/(smile|happy|grin|joy|laugh|cheer|hehe|yay|uwu|:d|\^d\^)/.test(n)) tags.add('happy');
  if (/(angry|mad|rage|furious|evil|devil|demon|grumpy|scowl)/.test(n)) tags.add('angry');
  if (/(shock|surprise|wow|omg|panic|fear|scared|scream|:o)/.test(n)) tags.add('shocked');
  if (/(sad|cry|tear|upset|lonely|depress|frown)/.test(n)) tags.add('sad');
  if (/(creepy|horror|scary|cursed|stare|void|eyeless|skull|zombie)/.test(n)) tags.add('horror');
  if (/(smug|wink|cool|chill|sigma|chad|mew|rizz|confident)/.test(n)) tags.add('smug');
  if (/(cute|kawaii|blush|shy|innocent|star|anime|puppy|cat)/.test(n)) tags.add('cute');
  if (/(silly|goofy|derp|drool|troll|meme|nerd|clown|xd)/.test(n)) tags.add('comedy');
  return [...tags];
}

function csvEscape(v) {
  const s = String(v ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

// 1. Remove any old face library folders/files cleanly
for (const target of [OUT_DIR, RAW_DIR, CSV_PATH]) {
  if (fs.existsSync(target)) {
    fs.rmSync(target, {recursive: true, force: true});
  }
}
fs.mkdirSync(OUT_DIR, {recursive: true});

// 2. Crawl all pages from the exact Roblox catalog face taxonomy URL
const BASE =
  'https://catalog.roblox.com/v1/search/items/details?taxonomy=tZsUsd2BqGViQrJ9Vs3Wah&topics=face&salesTypeFilter=1&limit=30';

const itemsMap = new Map();
let cursor = null;
const seenCursors = new Set();
let pageNum = 0;

do {
  pageNum++;
  let url = BASE;
  if (cursor) {
    if (seenCursors.has(cursor)) {
      throw new Error(`Duplicate cursor returned on page ${pageNum}`);
    }
    seenCursors.add(cursor);
    url += `&Cursor=${encodeURIComponent(cursor)}`;
    await sleep(1200);
  }

  const page = await fetchJsonWithRetry(url);
  for (const item of page.data || []) {
    const id = String(item.id);
    const isBundle = item.itemType === 'Bundle';
    const kind = isBundle ? 'DynamicHead' : item.assetType === 18 ? 'ClassicFace' : 'FaceItem';
    const pathPart = isBundle ? 'bundles' : 'catalog';

    itemsMap.set(`${item.itemType}:${id}`, {
      id,
      name: item.name || `Face ${id}`,
      itemType: item.itemType,
      kind,
      assetType: item.assetType ?? null,
      bundleType: item.bundleType ?? null,
      creator: item.creatorName || 'Roblox',
      price: typeof item.price === 'number' ? item.price : null,
      url: `https://www.roblox.com/${pathPart}/${id}`,
      tags: inferExpressionTags(item.name, kind),
      bundledItems: Array.isArray(item.bundledItems)
        ? item.bundledItems.map((b) => ({id: String(b.id), name: b.name, assetType: b.assetType}))
        : [],
      thumbnailUrl: null,
    });
  }

  cursor = page.nextPageCursor || null;
  if (pageNum % 5 === 0 || !cursor) {
    console.log(`Page ${pageNum} done (unique faces: ${itemsMap.size})`);
  }
} while (cursor);

// 3. Batch-fetch thumbnail URLs (100 per call) so every face has a crisp preview image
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

// 4. Write public/assets/faces/catalog.json & roblox-faces.csv
const catalog = {
  generatedAt: new Date().toISOString(),
  sourceUrl: 'https://www.roblox.com/catalog?TriggeredByTopicDiscovery=&topics=face&taxonomy=tZsUsd2BqGViQrJ9Vs3Wah&salesTypeFilter=1',
  total: allItems.length,
  dynamicHeadCount: allItems.filter((x) => x.kind === 'DynamicHead').length,
  classicFaceCount: allItems.filter((x) => x.kind === 'ClassicFace').length,
  items: allItems,
};

fs.writeFileSync(path.join(OUT_DIR, 'catalog.json'), JSON.stringify(catalog, null, 2), 'utf-8');

const csvHeader = '"id","name","kind","creator","price","url","thumbnailUrl"';
const csvRows = allItems.map((x) =>
  [x.id, x.name, x.kind, x.creator, x.price ?? '', x.url, x.thumbnailUrl ?? ''].map(csvEscape).join(','),
);
fs.writeFileSync(CSV_PATH, '\uFEFF' + [csvHeader, ...csvRows].join('\n'), 'utf-8');

console.log(
  JSON.stringify({
    ok: true,
    total: catalog.total,
    dynamicHeadCount: catalog.dynamicHeadCount,
    classicFaceCount: catalog.classicFaceCount,
    withThumbs: allItems.filter((x) => Boolean(x.thumbnailUrl)).length,
  }),
);

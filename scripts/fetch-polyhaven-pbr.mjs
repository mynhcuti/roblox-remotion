import fs from 'node:fs';
import path from 'node:path';

const OUT_ROOT = path.resolve('public/assets/pbr');

const TARGETS = [
  {pack: 'cobblestone', candidates: ['mossy_cobblestone', 'cobblestone_floor_04', 'cobblestone_floor_02', 'cobblestone_05']},
  {pack: 'concrete', candidates: ['concrete_floor_02', 'concrete_wall_008', 'raw_plank_wall']},
  {pack: 'brick', candidates: ['red_brick', 'brick_wall_001', 'castle_brick_01']},
  {pack: 'wood', candidates: ['wood_planks', 'wood_floor_deck', 'dark_wood']},
  {pack: 'snow', candidates: ['snow_02', 'snow_03', 'snow_01']},
  {pack: 'desert', candidates: ['sand_01', 'coast_sand_01', 'red_sand', 'brown_mud_dry']},
];

async function fetchJson(url) {
  const res = await fetch(url, {headers: {'User-Agent': 'roblox-remotion/2.0'}});
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function downloadFile(url, dest) {
  const res = await fetch(url, {headers: {'User-Agent': 'roblox-remotion/2.0'}});
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(dest), {recursive: true});
  fs.writeFileSync(dest, buf);
  return buf.length;
}

function pickUrl(files, keys) {
  for (const k of keys) {
    const entry = files?.[k]?.['1k'];
    if (entry?.jpg?.url) return entry.jpg.url;
    if (entry?.png?.url) return entry.png.url;
  }
  return null;
}

async function main() {
  const catalog = await fetchJson('https://api.polyhaven.com/assets?t=textures');
  const allIds = Object.keys(catalog);
  const manifest = {};

  for (const target of TARGETS) {
    const dir = path.join(OUT_ROOT, target.pack);
    const diffPath = path.join(dir, 'diffuse.jpg');
    const normPath = path.join(dir, 'normal.jpg');
    const roughPath = path.join(dir, 'rough.jpg');

    if (fs.existsSync(diffPath) && fs.existsSync(normPath) && fs.existsSync(roughPath)) {
      console.log(`[skip] ${target.pack} already present`);
      manifest[target.pack] = {source: 'cached', diffuse: `assets/pbr/${target.pack}/diffuse.jpg`, normal: `assets/pbr/${target.pack}/normal.jpg`, rough: `assets/pbr/${target.pack}/rough.jpg`};
      continue;
    }

    let assetId = target.candidates.find((id) => catalog[id]);
    if (!assetId) {
      const kw = target.pack === 'desert' ? 'sand' : target.pack;
      assetId = allIds.find((id) => id.includes(kw));
    }
    if (!assetId) {
      console.warn(`[warn] no Poly Haven texture matched ${target.pack}`);
      continue;
    }

    const files = await fetchJson(`https://api.polyhaven.com/files/${assetId}`);
    const diffUrl = pickUrl(files, ['Diffuse', 'col', 'albedo']);
    const normUrl = pickUrl(files, ['nor_gl', 'Normal', 'nor_dx']);
    const roughUrl = pickUrl(files, ['Rough', 'rough_ao', 'arm']);

    if (!diffUrl) {
      console.warn(`[warn] ${assetId} missing diffuse URL`);
      continue;
    }

    const dSize = await downloadFile(diffUrl, diffPath);
    const nSize = normUrl ? await downloadFile(normUrl, normPath) : 0;
    const rSize = roughUrl ? await downloadFile(roughUrl, roughPath) : 0;

    manifest[target.pack] = {
      source: `polyhaven:${assetId}`,
      diffuse: `assets/pbr/${target.pack}/diffuse.jpg`,
      normal: nSize ? `assets/pbr/${target.pack}/normal.jpg` : null,
      rough: rSize ? `assets/pbr/${target.pack}/rough.jpg` : null,
    };
    console.log(`[ok] ${target.pack} <- ${assetId} (${Math.round((dSize + nSize + rSize) / 1024)} KB)`);
  }

  fs.mkdirSync(OUT_ROOT, {recursive: true});
  fs.writeFileSync(path.join(OUT_ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log('Saved PBR manifest:', Object.keys(manifest).join(', '));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {buildObjMtlGlb} from './glbBuilder';
import {fetchRawOfficialRoblox3d} from './modelFactory';

export interface WardrobeCandidate {
  key: string;
  assetId: string;
  itemType: 'Asset' | 'Bundle';
  name: string;
  slot: 'hair' | 'top' | 'bottom' | 'accessory' | 'face';
  tag: string;
  thumbnailUrl: string | null;
  local: boolean;
  url: string;
}

export interface WardrobeSuggestion {
  roleQuery: string;
  resolvedTheme: string;
  slots: {
    hair: WardrobeCandidate | null;
    top: WardrobeCandidate | null;
    bottom: WardrobeCandidate | null;
    accessory: WardrobeCandidate | null;
    face: WardrobeCandidate | null;
  };
  alternatives: Record<'hair' | 'top' | 'bottom' | 'accessory' | 'face', WardrobeCandidate[]>;
  craftLinks: string[];
}

const ARCHETYPE_KEYWORDS: Array<{
  match: RegExp;
  label: string;
  hair: string[];
  top: string[];
  bottom: string[];
  accessory: string[];
  face: string[];
}> = [
  {
    match: /cảnh sát|police|cop|officer|security|bảo vệ/i,
    label: 'Cảnh sát / An ninh',
    hair: ['short black hair', 'brown hair', 'buzz cut'],
    top: ['police', 'officer', 'uniform', 'navy jacket'],
    bottom: ['police', 'navy pants', 'black pants'],
    accessory: ['police hat', 'police cap', 'badge', 'vest'],
    face: ['serious', 'stern', 'determined'],
  },
  {
    match: /bác sĩ|doctor|nurse|y tá|bệnh viện|scientist|nhà khoa học/i,
    label: 'Bác sĩ / Khoa học',
    hair: ['neat hair', 'messy hair', 'brown hair'],
    top: ['doctor', 'lab coat', 'scrubs', 'white coat'],
    bottom: ['white pants', 'dress pants', 'black pants'],
    accessory: ['stethoscope', 'glasses', 'mask', 'clipboard'],
    face: ['focused', 'calm', 'worried'],
  },
  {
    match: /thầy|cô giáo|teacher|professor|principal|hiệu trưởng/i,
    label: 'Giáo viên / Hiệu trưởng',
    hair: ['brown hair', 'bun hair', 'short hair'],
    top: ['suit', 'blazer', 'sweater', 'cardigan'],
    bottom: ['dress pants', 'skirt', 'slacks'],
    accessory: ['glasses', 'tie', 'book', 'bag'],
    face: ['stern', 'smile', 'glasses'],
  },
  {
    match: /thị trưởng|mayor|boss|rich|tỷ phú|president|chủ tịch|king|vua/i,
    label: 'Thị trưởng / Người quyền lực',
    hair: ['slick hair', 'grey hair', 'blonde hair'],
    top: ['tuxedo', 'suit', 'gold jacket', 'royal'],
    bottom: ['tuxedo', 'suit pants', 'black pants'],
    accessory: ['top hat', 'crown', 'monocle', 'cape'],
    face: ['smug', 'grin', 'serious'],
  },
  {
    match: /bắt nạt|bully|bad|villain|kẻ xấu|gang|rival|đối thủ/i,
    label: 'Kẻ bắt nạt / Đối thủ',
    hair: ['spiky hair', 'black hair', 'messy hair'],
    top: ['leather jacket', 'black hoodie', 'streetwear'],
    bottom: ['ripped jeans', 'black jeans', 'cargo'],
    accessory: ['chain', 'sunglasses', 'hood', 'cap'],
    face: ['smirk', 'angry', 'evil'],
  },
  {
    match: /mẹ|mom|mother|bố|dad|father|parent|gia đình/i,
    label: 'Phụ huynh (Bố / Mẹ)',
    hair: ['wavy hair', 'ponytail', 'brown hair'],
    top: ['apron', 'sweater', 'cardigan', 'polo'],
    bottom: ['jeans', 'casual pants', 'skirt'],
    accessory: ['purse', 'scarf', 'glasses', 'apron'],
    face: ['warm smile', 'worried', 'happy'],
  },
  {
    match: /kem|ice cream|đầu bếp|chef|baker|bán hàng|shopkeeper/i,
    label: 'Đầu bếp / Chủ tiệm',
    hair: ['curly hair', 'short hair', 'blonde hair'],
    top: ['chef', 'apron', 'striped shirt', 'white shirt'],
    bottom: ['white pants', 'black pants', 'jeans'],
    accessory: ['chef hat', 'ice cream', 'apron', 'cap'],
    face: ['happy', 'grin', 'cheerful'],
  },
  {
    match: /ma|quái|monster|horror|kinh dị|ghost|creepy|shadow|entity/i,
    label: 'Thực thể Kinh dị',
    hair: ['messy black hair', 'long black hair', 'shadow'],
    top: ['black cloak', 'tattered', 'shadow', 'suit'],
    bottom: ['black pants', 'dark pants', 'torn'],
    accessory: ['creepy mask', 'horror mask', 'horns', 'glowing eyes'],
    face: ['creepy', 'scary', 'hollow', 'smile'],
  },
  {
    match: /học sinh|student|kid|bạn thân|friend|classmate|boy|girl/i,
    label: 'Học sinh / Bạn học',
    hair: ['fluffy hair', 'brown hair', 'cute hair'],
    top: ['school', 'hoodie', 'sweater', 'varsity'],
    bottom: ['jeans', 'shorts', 'pleated skirt'],
    accessory: ['backpack', 'headphones', 'cap', 'beanie'],
    face: ['happy', 'surprised', 'shy'],
  },
];

const SLOT_TAG_SETS: Record<'hair' | 'top' | 'bottom' | 'accessory' | 'face', string[]> = {
  hair: ['Tóc'],
  top: ['Trang phục / Áo', 'Trang phục / Áo khoác', 'Trang phục / Áo len', 'Trang phục / Áo cổ điển', 'Trang phục / Áo thun', 'Trang phục / Áo thun cổ điển'],
  bottom: ['Trang phục / Quần dài', 'Trang phục / Quần cổ điển', 'Trang phục / Quần ngắn', 'Trang phục / Váy'],
  accessory: ['Phụ kiện / Mũ', 'Phụ kiện / Mặt nạ', 'Phụ kiện / Lưng', 'Phụ kiện / Cổ', 'Phụ kiện / Tay', 'Phụ kiện / Trước ngực', 'Phụ kiện / Eo'],
  face: ['Phụ kiện / Mặt', 'Đầu'],
};

function parseKey(k: string): {itemType: 'Asset' | 'Bundle'; assetId: string} {
  const [prefix, id] = k.split(':');
  return {
    itemType: prefix === 'bundle' ? 'Bundle' : 'Asset',
    assetId: id || k,
  };
}

function openMarketDb(adminDir: string): DatabaseSync | null {
  const dbPath = path.join(adminDir, 'data', 'marketplace.sqlite');
  if (!fs.existsSync(dbPath)) return null;
  return new DatabaseSync(dbPath, {readOnly: true});
}

function querySlot(
  db: DatabaseSync,
  slot: 'hair' | 'top' | 'bottom' | 'accessory' | 'face',
  queries: string[],
  limit = 6,
  seedOffset = 0,
): WardrobeCandidate[] {
  const tags = SLOT_TAG_SETS[slot];
  const tagPlaceholders = tags.map(() => '?').join(',');
  const results: WardrobeCandidate[] = [];
  const seen = new Set<string>();

  for (const q of queries) {
    const clean = q
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .trim();
    if (clean.length < 3) continue;
    const ftsQuery = clean
      .split(/\s+/)
      .filter((w) => w.length >= 3)
      .slice(0, 3)
      .map((w) => `"${w}"`)
      .join(' ');
    if (!ftsQuery) continue;

    try {
      const rows = db
        .prepare(
          `SELECT DISTINCT p.k, p.name, p.picture, p.local, t.label AS tag
           FROM terms f
           JOIN products p ON p.rowid = f.rowid
           JOIN tags t ON t.k = p.k
           WHERE terms MATCH ?
             AND t.label IN (${tagPlaceholders})
             AND p.k LIKE 'asset:%'
           ORDER BY p.local DESC, (p.picture IS NOT NULL) DESC
           LIMIT ? OFFSET ?`,
        )
        .all(ftsQuery, ...tags, limit, seedOffset) as Array<{
        k: string;
        name: string;
        picture: string | null;
        local: number;
        tag: string;
      }>;

      for (const r of rows) {
        if (seen.has(r.k)) continue;
        seen.add(r.k);
        const {itemType, assetId} = parseKey(r.k);
        results.push({
          key: r.k,
          assetId,
          itemType,
          name: r.name,
          slot,
          tag: r.tag,
          thumbnailUrl: r.picture,
          local: Boolean(r.local),
          url: `https://www.roblox.com/${itemType === 'Bundle' ? 'bundles' : 'catalog'}/${assetId}`,
        });
        if (results.length >= limit) return results;
      }
    } catch {
      // Fallback if FTS query syntax fails on edge keyword
    }
  }

  // Fallback: pick clean local-ready items from the slot tag so we NEVER return an empty wardrobe
  if (results.length === 0) {
    try {
      const rows = db
        .prepare(
          `SELECT DISTINCT p.k, p.name, p.picture, p.local, t.label AS tag
           FROM products p
           JOIN tags t ON t.k = p.k
           WHERE t.label IN (${tagPlaceholders})
             AND p.k LIKE 'asset:%'
             AND p.picture IS NOT NULL
           ORDER BY p.local DESC
           LIMIT ? OFFSET ?`,
        )
        .all(...tags, limit, seedOffset * 3) as Array<{
        k: string;
        name: string;
        picture: string | null;
        local: number;
        tag: string;
      }>;
      for (const r of rows) {
        const {itemType, assetId} = parseKey(r.k);
        results.push({
          key: r.k,
          assetId,
          itemType,
          name: r.name,
          slot,
          tag: r.tag,
          thumbnailUrl: r.picture,
          local: Boolean(r.local),
          url: `https://www.roblox.com/${itemType === 'Bundle' ? 'bundles' : 'catalog'}/${assetId}`,
        });
      }
    } catch {
      // Ignore
    }
  }

  return results;
}

export function suggestWardrobeFromCatalog(
  adminDir: string,
  roleQuery: string,
  seed = 0,
): WardrobeSuggestion {
  const db = openMarketDb(adminDir);
  const empty: WardrobeSuggestion = {
    roleQuery,
    resolvedTheme: roleQuery || 'Người dân thị trấn',
    slots: {hair: null, top: null, bottom: null, accessory: null, face: null},
    alternatives: {hair: [], top: [], bottom: [], accessory: [], face: []},
    craftLinks: [],
  };
  if (!db) return empty;

  try {
    const q = roleQuery.trim();
    const arch = ARCHETYPE_KEYWORDS.find((a) => a.match.test(q));
    const userTokens = q
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .trim();

    const slotQueries: Record<'hair' | 'top' | 'bottom' | 'accessory' | 'face', string[]> = arch
      ? {
          hair: [...arch.hair, ...(userTokens ? [userTokens] : [])],
          top: [...(userTokens ? [userTokens] : []), ...arch.top],
          bottom: [...arch.bottom, ...(userTokens ? [userTokens] : [])],
          accessory: [...(userTokens ? [userTokens] : []), ...arch.accessory],
          face: [...arch.face],
        }
      : {
          hair: [userTokens || 'fluffy hair', 'brown hair', 'black hair'],
          top: [userTokens || 'hoodie', 'jacket', 'shirt'],
          bottom: [userTokens || 'jeans', 'black pants', 'cargo'],
          accessory: [userTokens || 'backpack', 'hat', 'glasses'],
          face: ['smile', 'happy', 'focused'],
        };

    const offset = Math.max(0, Math.floor(seed)) % 12;
    const alternatives = {
      hair: querySlot(db, 'hair', slotQueries.hair, 6, offset),
      top: querySlot(db, 'top', slotQueries.top, 6, offset),
      bottom: querySlot(db, 'bottom', slotQueries.bottom, 6, offset),
      accessory: querySlot(db, 'accessory', slotQueries.accessory, 6, offset),
      face: querySlot(db, 'face', slotQueries.face, 6, offset),
    };

    const pick = (arr: WardrobeCandidate[]) => arr[0] ?? null;
    const slots = {
      hair: pick(alternatives.hair),
      top: pick(alternatives.top),
      bottom: pick(alternatives.bottom),
      accessory: pick(alternatives.accessory),
      face: pick(alternatives.face),
    };

    const craftLinks = [slots.hair, slots.top, slots.bottom, slots.accessory]
      .filter((x): x is WardrobeCandidate => Boolean(x))
      .map((x) => x.url);

    return {
      roleQuery,
      resolvedTheme: arch ? arch.label : q || 'Người dân thị trấn',
      slots,
      alternatives,
      craftLinks,
    };
  } finally {
    db.close();
  }
}

export function createCatalogWardrobeRouter(adminDir: string, repoRoot: string): express.Router {
  const router = express.Router();

  router.get('/stats', (_req, res) => {
    const db = openMarketDb(adminDir);
    if (!db) {
      res.json({total: 0, localReady: 0, categories: []});
      return;
    }
    try {
      const total = Number((db.prepare('SELECT COUNT(*) as c FROM products').get() as {c: number}).c);
      const localReady = Number(
        (db.prepare('SELECT COUNT(*) as c FROM products WHERE local = 1').get() as {c: number}).c,
      );
      const categories = db
        .prepare('SELECT label, COUNT(*) as count FROM tags GROUP BY label ORDER BY count DESC LIMIT 18')
        .all() as Array<{label: string; count: number}>;
      res.json({total, localReady, categories});
    } finally {
      db.close();
    }
  });

  router.post('/suggest', (req, res) => {
    const role = String(req.body?.role || 'học sinh').trim();
    const seed = Number(req.body?.seed || 0);
    const suggestion = suggestWardrobeFromCatalog(adminDir, role, Number.isFinite(seed) ? seed : 0);
    res.json(suggestion);
  });

  router.get('/search', (req, res) => {
    const q = String(req.query.q || '').trim();
    const kind = String(req.query.kind || 'prop');
    const limit = Math.min(40, Math.max(4, Number(req.query.limit || 18)));
    const db = openMarketDb(adminDir);
    if (!db) {
      res.json({items: []});
      return;
    }
    try {
      const tagMap: Record<string, string[]> = {
        prop: [
          'Phụ kiện / Tay',
          'Phụ kiện / Lưng',
          'Phụ kiện / Mũ',
          'Phụ kiện / Mặt nạ',
          'Phụ kiện / Trước ngực',
          'Phụ kiện / Eo',
          'Phụ kiện / Cổ',
        ],
        clothing: ['Trang phục', 'Trang phục / Áo', 'Trang phục / Quần dài', 'Trang phục / Áo khoác', 'Trang phục / Giày'],
        hair: ['Tóc'],
        face: ['Phụ kiện / Mặt', 'Đầu'],
        mask: ['Phụ kiện / Mặt nạ'],
      };
      const tags = tagMap[kind] || [];
      const clean = q
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .trim();
      const ftsQuery = clean
        .split(/\s+/)
        .filter((w) => w.length >= 3)
        .slice(0, 3)
        .map((w) => `"${w}"`)
        .join(' ');

      let rows: Array<{k: string; name: string; picture: string | null; local: number; tag: string}> = [];
      if (kind === 'animation') {
        rows = db
          .prepare(
            ftsQuery
              ? `SELECT DISTINCT p.k, p.name, p.picture, p.local, 'Animation' as tag
                 FROM terms f JOIN products p ON p.rowid = f.rowid JOIN sources s ON s.k = p.k
                 WHERE terms MATCH ? AND s.label = 'animations'
                 ORDER BY p.local DESC LIMIT ?`
              : `SELECT DISTINCT p.k, p.name, p.picture, p.local, 'Animation' as tag
                 FROM products p JOIN sources s ON s.k = p.k
                 WHERE s.label = 'animations'
                 ORDER BY p.local DESC LIMIT ?`,
          )
          .all(...(ftsQuery ? [ftsQuery, limit] : [limit])) as typeof rows;
      } else if (tags.length > 0) {
        const ph = tags.map(() => '?').join(',');
        rows = db
          .prepare(
            ftsQuery
              ? `SELECT DISTINCT p.k, p.name, p.picture, p.local, t.label as tag
                 FROM terms f JOIN products p ON p.rowid = f.rowid JOIN tags t ON t.k = p.k
                 WHERE terms MATCH ? AND t.label IN (${ph}) AND p.k LIKE 'asset:%'
                 ORDER BY p.local DESC, (p.picture IS NOT NULL) DESC LIMIT ?`
              : `SELECT DISTINCT p.k, p.name, p.picture, p.local, t.label as tag
                 FROM products p JOIN tags t ON t.k = p.k
                 WHERE t.label IN (${ph}) AND p.k LIKE 'asset:%' AND p.picture IS NOT NULL
                 ORDER BY p.local DESC LIMIT ?`,
          )
          .all(...(ftsQuery ? [ftsQuery, ...tags, limit] : [...tags, limit])) as typeof rows;
      } else {
        rows = db
          .prepare(
            ftsQuery
              ? `SELECT DISTINCT p.k, p.name, p.picture, p.local, '' as tag
                 FROM terms f JOIN products p ON p.rowid = f.rowid
                 WHERE terms MATCH ? ORDER BY p.local DESC LIMIT ?`
              : `SELECT p.k, p.name, p.picture, p.local, '' as tag FROM products p WHERE p.local = 1 LIMIT ?`,
          )
          .all(...(ftsQuery ? [ftsQuery, limit] : [limit])) as typeof rows;
      }

      const items = rows.map((r) => {
        const {itemType, assetId} = parseKey(r.k);
        return {
          key: r.k,
          assetId,
          itemType,
          name: r.name,
          tag: r.tag,
          thumbnailUrl: r.picture,
          local: Boolean(r.local),
          url: `https://www.roblox.com/${itemType === 'Bundle' ? 'bundles' : 'catalog'}/${assetId}`,
        };
      });
      res.json({items});
    } finally {
      db.close();
    }
  });

  // Download & cache any Roblox Catalog accessory Asset ID as a ready-to-render GLB in public/assets/catalog-props/
  router.post('/cache-prop', async (req, res) => {
    const rawId = String(req.body?.assetId || '').replace(/[^\d]/g, '');
    if (!rawId) {
      res.status(400).json({error: 'Thiếu assetId hợp lệ.'});
      return;
    }
    const outDir = path.join(repoRoot, 'public', 'assets', 'catalog-props');
    fs.mkdirSync(outDir, {recursive: true});
    const outGlb = path.join(outDir, `${rawId}.glb`);
    const relPath = `assets/catalog-props/${rawId}.glb`;

    if (fs.existsSync(outGlb) && fs.statSync(outGlb).size > 200) {
      res.json({assetId: rawId, glbPath: relPath, cached: true});
      return;
    }

    try {
      const result = await fetchRawOfficialRoblox3d(adminDir, 'item', rawId);
      if (result.ok) {
        const built = buildObjMtlGlb({
          objText: result.objText,
          mtlText: result.mtlText,
          texturesByName: result.texturesByName,
          yawRotateRad: result.yawRotateRad,
          targetHeight: 1.5,
        });
        fs.writeFileSync(outGlb, built.glb);
        res.json({
          assetId: rawId,
          glbPath: relPath,
          cached: false,
          triangles: built.triangleCount,
          textures: result.textureCount,
        });
        return;
      }
      res.status(422).json({
        error: result.reason || 'Không tải được mesh 3D cho vật phẩm này từ Roblox Open Cloud.',
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : String(err)});
    }
  });

  return router;
}

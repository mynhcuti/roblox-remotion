import {DatabaseSync} from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import {normalized, readFilters, type CatalogItem} from '../src/utils/catalogFilters';
import {labels} from './marketTypes';

export function marketStore(admin: string, memory = false) {
  const dir = path.join(admin, 'data');
  fs.mkdirSync(dir, {recursive: true});
  const db = new DatabaseSync(memory ? ':memory:' : path.join(dir, 'marketplace.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL;PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS products(k TEXT PRIMARY KEY,body TEXT NOT NULL,search TEXT,name TEXT,stamp TEXT,state TEXT,price INTEGER,limited INTEGER,offSale INTEGER,local INTEGER DEFAULT 0,remote INTEGER DEFAULT 0,picture TEXT,checked TEXT);
 CREATE INDEX IF NOT EXISTS byState ON products(state);
 CREATE INDEX IF NOT EXISTS localRows ON products(local) WHERE local=1;
 CREATE INDEX IF NOT EXISTS latest ON products(stamp DESC,k);
 CREATE INDEX IF NOT EXISTS prices ON products(price,k);
 CREATE INDEX IF NOT EXISTS byName ON products(name,k);
 CREATE INDEX IF NOT EXISTS missing ON products(remote,picture,k);
 CREATE TABLE IF NOT EXISTS tags(k TEXT,label TEXT,PRIMARY KEY(k,label)) WITHOUT ROWID;
 CREATE INDEX IF NOT EXISTS tagIndex ON tags(label,k);
 CREATE TABLE IF NOT EXISTS sources(k TEXT,label TEXT,PRIMARY KEY(k,label)) WITHOUT ROWID;
 CREATE INDEX IF NOT EXISTS sourceIndex ON sources(label,k);
 CREATE TABLE IF NOT EXISTS components(k TEXT,child TEXT,PRIMARY KEY(k,child)) WITHOUT ROWID;
 CREATE INDEX IF NOT EXISTS lookupChild ON components(child,k);
 CREATE TABLE IF NOT EXISTS saved(k TEXT PRIMARY KEY,favorite INTEGER,collection TEXT);
 CREATE TABLE IF NOT EXISTS config(k TEXT PRIMARY KEY,value TEXT);
 CREATE TABLE IF NOT EXISTS queries(id INTEGER PRIMARY KEY,run INTEGER,grp TEXT,params TEXT,status TEXT DEFAULT 'waiting',cursor TEXT DEFAULT '',pages INTEGER DEFAULT 0,rows INTEGER DEFAULT 0,added INTEGER DEFAULT 0,errors INTEGER DEFAULT 0,message TEXT DEFAULT '',UNIQUE(run,params));
 CREATE INDEX IF NOT EXISTS pending ON queries(run,status,id);
 CREATE TABLE IF NOT EXISTS seen(task INTEGER,cursor TEXT,PRIMARY KEY(task,cursor)) WITHOUT ROWID;
 CREATE TABLE IF NOT EXISTS taxonomy(id TEXT PRIMARY KEY,name TEXT);
 CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY,started TEXT,ended TEXT,scope TEXT,requests INTEGER DEFAULT 0,mode TEXT);
 `);
  const stmt = (s: string) => db.prepare(s);
  const get = stmt('SELECT value FROM config WHERE k=?'),
    set = stmt('INSERT OR REPLACE INTO config VALUES(?,?)');
  function setting(key: string, value?: string) {
    if (value !== undefined) set.run(key, value);
    return String(get.get(key)?.value ?? '');
  }
  function transaction<T>(fn: () => T) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const val = fn();
      db.exec('COMMIT');
      return val;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  if (!setting('fts1')) {
    transaction(() => {
      db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS terms USING fts5(search,content='products',content_rowid='rowid',tokenize='trigram');
    INSERT INTO terms(terms) VALUES('rebuild');
    CREATE TRIGGER IF NOT EXISTS search_add AFTER INSERT ON products BEGIN INSERT INTO terms(rowid,search) VALUES(new.rowid,new.search); END;
    CREATE TRIGGER IF NOT EXISTS search_remove AFTER DELETE ON products BEGIN INSERT INTO terms(terms,rowid,search) VALUES('delete',old.rowid,old.search); END;
    CREATE TRIGGER IF NOT EXISTS search_update AFTER UPDATE OF search ON products WHEN new.search!=old.search BEGIN
     INSERT INTO terms(terms,rowid,search) VALUES('delete',old.rowid,old.search);
     INSERT INTO terms(rowid,search) VALUES(new.rowid,new.search); END;`);
      setting('fts1', '1');
    });
  }
  const find = stmt('SELECT body,picture,checked,local,remote FROM products WHERE k=?');
  const save = stmt(`INSERT INTO products VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
 ON CONFLICT(k) DO UPDATE SET body=excluded.body,search=excluded.search,name=excluded.name,stamp=excluded.stamp,state=excluded.state,price=excluded.price,limited=excluded.limited,offSale=excluded.offSale,local=excluded.local,remote=excluded.remote,picture=excluded.picture,checked=excluded.checked`);
  const tables = ['tags', 'sources', 'components'].map((t) => ({
    clear: stmt('DELETE FROM ' + t + ' WHERE k=?'),
    add: stmt('INSERT OR IGNORE INTO ' + t + ' VALUES(?,?)'),
  }));
  function write(item: CatalogItem, local: number, remote: number) {
    const k = item.key;
    save.run(
      k,
      JSON.stringify(item),
      normalized([item.name, item.id, item.creator].join(' ')),
      normalized(item.name),
      item.importedAt || '',
      item.state,
      item.price ?? null,
      +!!item.limited,
      +!!item.offSale,
      local,
      remote,
      item.thumbnailUrl || null,
      item.checkedAt || null,
    );
    const lists = [
      item.categories,
      item.versions.map((v) => v.source),
      item.components?.map((p) => 'asset:' + p.id) || [],
    ];
    tables.forEach(({clear, add}, i) => {
      clear.run(k);
      for (const v of lists[i]) add.run(k, v);
    });
  }
  function migrate(items: CatalogItem[]) {
    transaction(() => {
      const stale = new Set(
        stmt('SELECT k FROM products WHERE local=1')
          .all()
          .map((r) => String(r.k)),
      );
      for (const item of items) {
        stale.delete(item.key);
        const old = find.get(item.key);
        if (old?.remote) {
          const online: CatalogItem = JSON.parse(String(old.body));
          write(combine(item, online), 1, 1);
        } else write(item, 1, 0);
      }
      for (const k of stale) {
        const row = find.get(k)!;
        if (row.remote) write(combine(undefined, JSON.parse(String(row.body))), 0, 1);
        else {
          for (const table of tables) table.clear.run(k);
          stmt('DELETE FROM products WHERE k=?').run(k);
        }
      }
      facets.clear();
      setting('migrated', new Date().toISOString());
    });
  }
  function combine(base: CatalogItem | undefined, online: CatalogItem): CatalogItem {
    const versions = base?.versions.filter((v) => v.source !== 'marketplace') || [];
    const date = online.checkedAt!;
    return {
      ...online,
      versions: [
        {source: 'marketplace', state: 'metadata', importedAt: date, fileName: 'Roblox Marketplace'},
        ...versions,
      ],
      state: base?.state || 'metadata',
      avatars: base?.avatars,
      inBundles: base?.inBundles,
      thumbnailUrl: online.thumbnailUrl || base?.thumbnailUrl,
      components: online.components ?? base?.components,
      categories: [...new Set([...online.categories, ...(base?.categories || [])])],
      importedAt: online.importedAt || date,
    };
  }
  const tax = stmt('INSERT OR IGNORE INTO taxonomy VALUES(?,?)');
  function ingest(x: any, date: string) {
    if (!Number.isSafeInteger(x.id) || x.id <= 0 || !['Asset', 'Bundle'].includes(x.itemType))
      throw Error('ID hoặc loại không hợp lệ');
    const id = String(x.id),
      bundle = x.itemType === 'Bundle',
      key = `${bundle ? 'bundle' : 'asset'}:${id}` as const;
    const old = find.get(key),
      base: CatalogItem | undefined = old && JSON.parse(String(old.body));
    const categories = new Set<string>();
    for (const t of x.taxonomy || []) {
      if (!t.taxonomyName) continue;
      const label = Object.hasOwn(labels, t.taxonomyName) ? labels[t.taxonomyName] : String(t.taxonomyName);
      categories.add(label);
      categories.add(label.split(' / ')[0]);
      if (/^[A-Za-z0-9_-]{8,64}$/.test(t.taxonomyId)) tax.run(t.taxonomyId, label);
    }
    if (bundle) categories.add('Bundle');
    if (x.bundleType === 2 || x.assetType === 61) categories.add('Hoạt ảnh');
    if (!categories.size) categories.add('Chưa phân loại');
    const row: CatalogItem = {
      key,
      id,
      assetType: x.assetType,
      bundleType: x.bundleType,
      taxonomy: x.taxonomy,
      creatorId: String(x.creatorTargetId || ''),
      creatorType: x.creatorType,
      name: x.name || id,
      creator: x.creatorName,
      description: x.description,
      price: typeof x.price === 'number' ? x.price : null,
      limited: x.itemRestrictions?.some((s: string) => /limited/i.test(s)),
      offSale: x.priceStatus === 'OffSale',
      checkedAt: date,
      thumbnailUrl: base?.thumbnailUrl,
      categories: [...categories],
      versions: [],
      state: 'metadata',
      importedAt: base?.importedAt || date,
      components: bundle
        ? x.bundledItems
            ?.filter((p: any) => p.type === 'Asset')
            .map((p: any) => ({id: String(p.id), name: p.name}))
        : undefined,
    };
    write(combine(base, row), Number(old?.local || 0), 1);
    return !old;
  }
  function detail(k: string) {
    const row = stmt('SELECT body,favorite,collection FROM products LEFT JOIN saved USING(k) WHERE k=?').get(k);
    if (!row) return null;
    const item: CatalogItem = JSON.parse(String(row.body));
    item.favorite = !!row.favorite;
    item.collection = String(row.collection || '');
    item.inBundles = stmt(
      "SELECT k as key,json_extract(body,'$.name') as name FROM components JOIN products USING(k) WHERE child=? LIMIT 100",
    ).all(k) as any;
    return item;
  }
  const facets = new Map<string, {at: number; values: unknown[][]}>();
  function browse(params: URLSearchParams) {
    const f = readFilters(params),
      args: (string | number)[] = [],
      where: string[] = [];
    const cond = (clause: string, arg: string | number) => {
      where.push(clause);
      args.push(arg);
    };
    const clause = () => (where.length ? ' WHERE ' + where.join(' AND ') : '');
    if (f.source) cond('k IN (SELECT k FROM sources WHERE label=?)', f.source);
    let cache = facets.get(f.source);
    if (!cache || Date.now() - cache.at > 15000) {
      const values = stmt('SELECT label,count(*) n FROM tags' + clause() + ' GROUP BY label ORDER BY label')
        .all(...args)
        .map((r) => [r.label, r.n]);
      cache = {at: Date.now(), values};
      facets.set(f.source, cache);
    }
    const categories = cache.values;
    if (f.category) cond('k IN (SELECT k FROM tags WHERE label=?)', f.category);
    const term = normalized(f.q).replaceAll('\0', '');
    if ([...term].length >= 3)
      cond('rowid IN (SELECT rowid FROM terms WHERE terms MATCH ?)', '"' + term.replaceAll('"', '""') + '"');
    else if (term) cond('instr(search,?)>0', term);
    if (f.min) cond('price>=?', Number(f.min));
    if (f.max) cond('price<=?', Number(f.max));
    if (f.sale === 'free') where.push('price=0 AND offSale=0');
    if (f.sale === 'paid') where.push('price>0 AND offSale=0');
    if (f.sale === 'limited') where.push('limited=1');
    if (f.sale === 'off') where.push('offSale=1');
    if (f.sale === 'favorite') where.push('k IN (SELECT k FROM saved WHERE favorite=1)');
    if (f.collection) cond('k IN (SELECT k FROM saved WHERE collection=?)', f.collection);
    const counts: Record<string, number> = {all: 0, available: 0, metadata: 0, raw: 0, missing: 0};
    for (const r of stmt('SELECT state,count(*) n FROM products' + clause() + ' GROUP BY state').all(...args)) {
      counts[String(r.state)] = Number(r.n);
      counts.all += Number(r.n);
    }
    if (f.state !== 'all') cond('state=?', f.state);
    const order = {
      recent: 'stamp DESC',
      oldest: 'stamp',
      name: 'name',
      cheap: 'price IS NULL,price',
      expensive: 'price DESC',
    }[f.sort];
    const total = counts[f.state],
      page = Math.min(f.page, Math.max(1, Math.ceil(total / 30)));
    const items = stmt('SELECT body FROM products' + clause() + ' ORDER BY ' + order + ',k LIMIT 30 OFFSET ?')
      .all(...args, (page - 1) * 30)
      .map((r) => JSON.parse(String(r.body)));
    const collections = stmt("SELECT DISTINCT collection FROM saved WHERE collection<>'' ORDER BY collection")
      .all()
      .map((r) => r.collection);
    return {items, total, counts, categories, collections, selected: detail(params.get('item') || '')};
  }
  return {db, stmt, setting, transaction, migrate, ingest, browse, detail};
}
export type Market = ReturnType<typeof marketStore>;

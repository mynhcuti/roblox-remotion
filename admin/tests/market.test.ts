import {test, type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {marketStore} from '../server/marketStore';
import {syncEngine} from '../server/marketSync';
function sandbox(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'market-test-'));
  const db = marketStore(dir);
  t.after(() => {
    db.db.close();
    fs.rmSync(dir, {recursive: true, force: true});
  });
  return db;
}
const asset = {
  id: 123,
  itemType: 'Asset',
  assetType: 41,
  creatorName: 'Đỗ Bé',
  name: 'Tóc xanh',
  price: 0,
  taxonomy: [{taxonomyName: 'Hair'}],
};
test('market migration preserves local GLB and separates bundle IDs, updates search and prices', (t) => {
  const m = sandbox(t);
  const local: any = {
    key: 'asset:123',
    id: '123',
    name: 'Old',
    versions: [{source: 'factory', state: 'available', glbUrl: 'a.glb'}],
    state: 'available',
    categories: ['Tóc'],
  };
  m.migrate([local]);
  m.ingest(asset, '2026-01-01');
  m.ingest({...asset, itemType: 'Bundle', bundledItems: [{id: 123, type: 'Asset'}]}, '2026-01-02');
  m.migrate([local]);
  const query = (q: string) => m.browse(new URLSearchParams(q));
  assert.equal(query('q=do+be&sale=free').total, 2);
  assert.equal(query('source=factory&state=available').total, 1);
  assert.equal(m.detail('asset:123')?.inBundles?.length, 1);
  m.ingest({...asset, name: 'Blue Hair', price: 42, itemRestrictions: ['Limited']}, '2026-01-03');
  assert.equal(query('q=toc+xanh').total, 1);
  assert.equal(query('min=20&max=45&sale=limited').total, 1);
  m.migrate([]);
  assert.equal(m.detail('asset:123')?.state, 'metadata');
  assert.equal(query('source=factory').total, 0);
});
test('page atomicity, pause, restart, repeated cursor and retry', async (t) => {
  const m = sandbox(t);
  let pages = 0;
  const fetchPage = async () => Response.json({data: [asset], nextPageCursor: ++pages < 3 ? 'same' : null});
  const a = syncEngine(m, () => false, fetchPage);
  a.start('a:41');
  await a.tick();
  m.setting('skipPics', '1');
  a.control('pause');
  m.setting('next', '0');
  await a.tick();
  assert.equal(pages, 1);
  const b = syncEngine(m, () => false, fetchPage);
  b.control('resume');
  await b.tick();
  assert.equal(b.status().stats?.errors, 1);
  b.control('retry');
  m.setting('skipPics', '1');
  m.setting('next', '0');
  await b.tick();
  assert.equal(b.status().total, 1);
  assert.equal(b.status().stats?.errors, 0);
  assert.throws(() =>
    m.transaction(() => {
      m.ingest({...asset, id: 234}, 'now');
      throw Error('rollback');
    }),
  );
  assert.equal(m.detail('asset:234'), null);
});
test('rate limit persists cooldown, then saturated query splits by price', async (t) => {
  const m = sandbox(t);
  const a = syncEngine(
    m,
    () => false,
    async () => new Response(null, {status: 429, headers: {'retry-after': '120'}}),
  );
  a.start('a:41');
  await a.tick();
  assert.ok(a.status().next > Date.now() + 110000);
  m.setting('next', '0');
  m.db.exec('UPDATE queries SET rows=960');
  await syncEngine(
    m,
    () => false,
    async () => Response.json({data: [asset]}),
  ).tick();
  assert.equal(a.status().stats?.waiting, 8);
});

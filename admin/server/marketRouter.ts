import express from 'express';
import {marketStore} from './marketStore';
import {syncEngine} from './marketSync';
import type {CatalogIndex} from '../src/utils/catalogFilters';
export function marketRouter(admin: string, read: () => Promise<CatalogIndex>, busy: () => boolean) {
  const router = express.Router(),
    m = marketStore(admin, process.env.NODE_ENV === 'test'),
    sync = syncEngine(m, busy);
  let pending: Promise<void> | undefined,
    warnings: string[] = [],
    last = 0;
  function refresh() {
    if (!pending)
      pending = read()
        .then((data) => {
          warnings = data.warnings;
          if (!warnings.length || !m.setting('migrated')) m.migrate(data.items);
          else warnings.push('Giữ chỉ mục cũ trong khi nguồn cục bộ chưa đầy đủ.');
          last = Date.now();
        })
        .finally(() => (pending = undefined));
    return pending;
  }
  if (process.env.NODE_ENV !== 'test') {
    const timer = setInterval(() => {
      if (!last) {
        refresh().catch(console.error);
        return;
      }
      sync.tick().catch((err) => {
        m.setting('state', 'paused');
        m.setting('error', String(err));
      });
    }, 1000);
    timer.unref();
  }
  router.get('/sync', (_req, res) => res.json(sync.status()));
  router.post('/sync', (req, res) => {
    if (!req.is('application/json')) return res.sendStatus(415);
    try {
      sync.control(req.body.action, req.body.group, req.body.days);
      return res.json(sync.status());
    } catch (e: any) {
      return res.status(409).json({error: e.message});
    }
  });
  router.get('/report', (req, res) => {
    const rows = m
      .stmt('SELECT * FROM queries WHERE run=? ORDER BY id')
      .all(Number(req.query.run || m.setting('run')));
    if (req.query.format !== 'csv')
      return res.attachment('marketplace.json').json({runs: m.stmt('SELECT * FROM runs').all(), rows});
    const cell = (v: unknown) =>
      '"' +
      String(v)
        .replace(/^[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    res
      .attachment('marketplace.csv')
      .type('text/csv')
      .send(
        '\uFEFF' +
          [Object.keys(rows[0] || {}), ...rows.map((r) => Object.values(r))]
            .map((a) => a.map(cell).join(','))
            .join('\r\n'),
      );
  });
  router.post('/save', (req, res) => {
    if (!req.is('application/json')) return res.sendStatus(415);
    const {key, favorite, collection} = req.body;
    if (typeof key !== 'string' || !m.detail(key)) return res.sendStatus(404);
    m.stmt('INSERT OR REPLACE INTO saved VALUES(?,?,?)').run(
      key,
      +!!favorite,
      String(collection || '')
        .trim()
        .slice(0, 80),
    );
    return res.json({ok: true});
  });
  router.post('/image-error', (req, res) => {
    if (!req.is('application/json')) return res.sendStatus(415);
    const {key, url} = req.body;
    if (typeof key === 'string' && typeof url === 'string')
      m.stmt(
        "UPDATE products SET picture='',body=json_remove(body,'$.thumbnailUrl') WHERE remote=1 AND k=? AND picture=?",
      ).run(key, url);
    res.sendStatus(204);
  });
  router.get('/page', async (req, res) => {
    try {
      if (!last || req.query.refresh === '1' || Date.now() - last > 300000) await refresh();
      res
        .set('Cache-Control', 'no-store')
        .json({...m.browse(new URL(req.originalUrl, 'http://localhost').searchParams), warnings});
    } catch (e) {
      console.error(e);
      res.status(500).json({error: 'Không thể mở chỉ mục'});
    }
  });
  router.get('/contains', async (req, res) => {
    if (!last) await refresh();
    const exists = m.stmt('SELECT 1 FROM products WHERE k=?');
    res.json({
      keys: String(req.query.keys || '')
        .split(',')
        .filter((k) => exists.get(k)),
    });
  });
  return router;
}

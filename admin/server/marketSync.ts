import {groups, parameters} from './marketTypes';
import type {Market} from './marketStore';
import fs from 'node:fs';

export function syncEngine(m: Market, busy = () => false, request = fetch) {
  const {setting: s, transaction: tx, stmt} = m;
  m.db.exec(
    'CREATE TABLE IF NOT EXISTS authors(task INTEGER,creator TEXT,kind TEXT,hits INTEGER,PRIMARY KEY(task,creator,kind))',
  );
  const author = stmt(
    'INSERT INTO authors VALUES(?,?,?,1) ON CONFLICT(task,creator,kind) DO UPDATE SET hits=hits+1',
  );
  const run = () => Number(s('run'));
  const add = stmt('INSERT OR IGNORE INTO queries(run,grp,params) VALUES(?,?,?)');
  const options = () => ({
    ...groups,
    ...Object.fromEntries(
      stmt('SELECT * FROM taxonomy ORDER BY name')
        .all()
        .map((t) => ['t:' + t.id, t.name]),
    ),
  });
  function expand(id: number | bigint) {
    const root = 't:tZsUsd2BqGViQrJ9Vs3Wah';
    for (let sort = 1; sort <= 5; sort++) add.run(id, root, parameters(root, sort));
    for (const g of Object.keys(groups))
      if (!g.startsWith('t:')) add.run(id, g, parameters(g, 0) + '&IncludeNotForSale=true');
  }
  function start(group = 'all', mode = 'full') {
    if (!['all', 'pilot', ...Object.keys(options())].includes(group)) throw Error('Nhóm không hợp lệ');
    if (['running', 'paused'].includes(s('state'))) throw Error('Hãy tiếp tục đợt hiện tại');
    tx(() => {
      const id = stmt('INSERT INTO runs(started,scope,mode) VALUES(?,?,?)').run(
        new Date().toISOString(),
        group,
        mode,
      ).lastInsertRowid;
      stmt("UPDATE products SET picture=NULL WHERE picture=''").run();
      s('skipPics', '');
      s('run', String(id));
      s('state', 'running');
      s('error', '');
      s('budget', '2400');
      s('until', String(Date.now() + 12 * 3600000));
      const list =
        group === 'all' ? Object.keys(options()) : group === 'pilot' ? Object.keys(groups).slice(0, 3) : [group];
      for (const g of list) add.run(id, g, parameters(g, mode === 'recent' ? 3 : 0));
      if (group === 'all' && mode === 'full') expand(id);
    });
  }
  function branch(task: any, total: number) {
    if (total < 950) return 'done';
    const p = new URLSearchParams(task.params),
      g = task.grp,
      sort = Number(p.get('sortType'));
    if (sort || p.has('CreatorTargetId') || p.has('IncludeNotForSale')) return 'limited';
    const lo = Number(p.get('MinPrice') || 0),
      hi = Number(p.get('MaxPrice') || 0);
    if (!p.has('MinPrice')) {
      for (const [low, high] of [
        [0, 0],
        [1, 25],
        [26, 50],
        [51, 75],
        [76, 100],
        [101, 200],
        [201, 500],
        [501, undefined],
      ])
        add.run(task.run, g, parameters(g, 0, low, high));
    } else if (hi > lo) {
      const mid = Math.floor((lo + hi) / 2);
      add.run(task.run, g, parameters(g, 0, lo, mid));
      add.run(task.run, g, parameters(g, 0, mid + 1, hi));
    } else if (!p.has('MaxPrice') && lo < 100000) {
      add.run(task.run, g, parameters(g, 0, lo, lo * 2));
      add.run(task.run, g, parameters(g, 0, lo * 2 + 1));
    } else {
      for (let i = 1; i <= 5; i++) add.run(task.run, g, parameters(g, i, lo, p.has('MaxPrice') ? hi : undefined));
      const creators = stmt('SELECT creator,kind FROM authors WHERE task=? ORDER BY hits DESC LIMIT 8').all(
        task.id,
      );
      for (const c of creators)
        add.run(task.run, g, task.params + '&CreatorTargetId=' + c.creator + '&CreatorType=' + c.kind);
    }
    return 'split';
  }
  async function json(url: string) {
    const res = await request(url, {signal: AbortSignal.timeout(20000)});
    if (!res.ok) {
      const h = res.headers.get('retry-after');
      const delay = h ? Number(h) * 1000 || Date.parse(h) - Date.now() : 0;
      throw Object.assign(Error('HTTP ' + res.status), {status: res.status, delay});
    }
    const data = await res.json();
    if (!Array.isArray(data.data)) throw Error('Dữ liệu không hợp lệ');
    return data;
  }
  let active = false;
  async function tick() {
    if (active || busy()) return;
    if (Date.now() < Number(s('next'))) {
      if (s('state') === 'running' && !s('skipPics') && Date.now() >= Number(s('thumbNext'))) {
        active = true;
        try {
          await pictures();
        } finally {
          active = false;
        }
      }
      return;
    }
    if (
      !['running', 'paused'].includes(s('state')) &&
      Number(s('days')) > 0 &&
      Date.now() >= Number(s('scheduled'))
    ) {
      start('all', s('days') === '1' ? 'recent' : 'full');
      schedule(Number(s('days')));
    }
    if (s('state') !== 'running') return;
    active = true;
    try {
      const id = run(),
        r = stmt('SELECT * FROM runs WHERE id=?').get(id)!;
      if (
        Number(r.requests) >= Number(s('budget')) ||
        Date.now() > Number(s('until')) ||
        fs.statfsSync(process.cwd()).bavail * fs.statfsSync(process.cwd()).bsize < 2e9
      ) {
        s('state', 'paused');
        s('error', 'Đạt ngân sách hoặc còn dưới 2 GB trống. Kiểm tra trước khi tiếp tục.');
        return;
      }
      if (r.scope === 'all' && r.mode === 'full' && s('expanded') !== String(id))
        tx(() => {
          expand(id);
          s('expanded', String(id));
        });
      const task: any = stmt(
        "SELECT * FROM queries WHERE run=? AND status='waiting' ORDER BY pages,id LIMIT 1",
      ).get(id);
      if (!task) {
        if (
          Number(stmt('SELECT count(*) n FROM products WHERE remote=1 AND picture IS NULL').get()?.n) > 0 &&
          !s('skipPics')
        ) {
          await pictures();
          return;
        }
        stmt('UPDATE runs SET ended=? WHERE id=?').run(new Date().toISOString(), id);
        s('state', 'done');
        return;
      }
      if (!s('skipPics') && (await pictures())) return;
      stmt('UPDATE runs SET requests=requests+1 WHERE id=?').run(id);
      try {
        const page = await json(
          'https://catalog.roblox.com/v2/search/items/details?' +
            task.params +
            (task.cursor ? '&cursor=' + encodeURIComponent(task.cursor) : ''),
        );
        if (id !== run()) return;
        const date = new Date().toISOString(),
          next = page.nextPageCursor || '';
        const [kind, type] = task.grp.split(':');
        const params = new URLSearchParams(task.params);
        for (const x of page.data) {
          if ((kind === 'a' && String(x.assetType) !== type) || (kind === 'b' && String(x.bundleType) !== type))
            throw Error('Sai loại trả về');
          if (
            params.has('CreatorTargetId') &&
            (String(x.creatorTargetId) !== params.get('CreatorTargetId') ||
              x.creatorType !== params.get('CreatorType'))
          )
            throw Error('Sai nhà sáng tạo');
          if (
            typeof x.price === 'number' &&
            (x.price < Number(params.get('MinPrice')) ||
              (params.has('MaxPrice') && x.price > Number(params.get('MaxPrice'))))
          )
            throw Error('Sai khoảng giá');
        }
        tx(() => {
          let added = 0;
          for (const x of page.data) {
            if (m.ingest(x, date)) added++;
            if (
              Number.isSafeInteger(x.creatorTargetId) &&
              ['User', 'Group'].includes(x.creatorType) &&
              params.has('MinPrice')
            )
              author.run(task.id, String(x.creatorTargetId), x.creatorType);
          }
          stmt('INSERT OR IGNORE INTO seen VALUES(?,?)').run(task.id, task.cursor);
          const stuck =
            next && (!page.data.length || stmt('SELECT 1 FROM seen WHERE task=? AND cursor=?').get(task.id, next));
          const status = stuck
            ? 'error'
            : r.scope === 'pilot' || r.mode === 'recent'
              ? 'sample'
              : next
                ? 'waiting'
                : branch(task, task.rows + page.data.length);
          stmt(
            'UPDATE queries SET pages=pages+1,rows=rows+?,added=added+?,cursor=?,status=?,errors=0,message=? WHERE id=?',
          ).run(page.data.length, added, next, status, stuck ? 'Cursor lặp hoặc trang trống' : '', task.id);
          if (r.scope === 'all' && r.mode === 'full')
            for (const g of Object.keys(options())) if (g.startsWith('t:')) add.run(id, g, parameters(g));
          s('error', '');
          s('next', String(Date.now() + 6000));
        });
      } catch (err: any) {
        const delay =
          Math.max(err.delay || 0, err.status === 429 ? 60000 : 3000, Math.min(180000, 3000 * 2 ** task.errors)) +
          Math.random() * 1000;
        const stop = [401, 403].includes(err.status);
        if (err.status === 429) {
          s('error', 'HTTP 429');
          s('next', String(Date.now() + delay));
          return;
        }
        if (stop) s('state', 'paused');
        const status = !stop && (task.errors >= 5 || err.status === 400) ? 'error' : 'waiting';
        stmt('UPDATE queries SET status=?,errors=errors+1,message=? WHERE id=?').run(
          status,
          String(err.message).slice(0, 140),
          task.id,
        );
        s('error', String(err.message));
        s('next', String(Date.now() + delay));
      }
    } finally {
      active = false;
    }
  }
  async function pictures() {
    const first = stmt('SELECT k FROM products WHERE remote=1 AND picture IS NULL ORDER BY k LIMIT 1').get();
    if (!first) return false;
    const prefix = String(first.k).split(':')[0];
    const ids = stmt('SELECT k FROM products WHERE remote=1 AND picture IS NULL AND k GLOB ? ORDER BY k LIMIT 100')
      .all(prefix + ':*')
      .map((x) => String(x.k).split(':')[1]);
    try {
      const data = await json(
        'https://thumbnails.roblox.com/v1/' +
          (prefix === 'asset' ? 'assets?assetIds=' : 'bundles/thumbnails?bundleIds=') +
          ids.join(',') +
          '&size=420x420&format=Png&isCircular=false',
      );
      const update = stmt("UPDATE products SET picture=?,body=json_set(body,'$.thumbnailUrl',?) WHERE k=?");
      tx(() => {
        for (const id of ids) {
          const url = data.data.find((x: any) => String(x.targetId) === id && x.state === 'Completed')?.imageUrl;
          const clean = /^https:\/\/[\w.-]+\.rbxcdn\.com\//i.test(url) ? url : null;
          update.run(clean || '', clean, prefix + ':' + id);
        }
      });
      s('picError', '');
      s('thumbNext', String(Date.now() + 1000));
    } catch (e: any) {
      s('picError', e.message);
      s('skipPics', '1');
      s('next', String(Math.max(Number(s('next')), Date.now() + Math.max(3000, e.delay || 0))));
      if ([401, 403].includes(e.status)) s('state', 'paused');
    }
    return true;
  }
  function schedule(days: number) {
    if (![0, 1, 7, 30].includes(days)) throw Error('Lịch không hợp lệ');
    s('days', String(days));
    s('scheduled', String(Date.now() + days * 86400000));
  }
  function control(action: string, group?: string, days?: number) {
    if (action === 'schedule') return schedule(Number(days));
    if (action === 'start') {
      start(group);
      s('skipPics', '');
      return;
    }
    if (action === 'pause' && s('state') === 'running') {
      s('state', 'paused');
      return;
    }
    if (action === 'retry' && run()) {
      tx(() => {
        stmt("DELETE FROM seen WHERE task IN (SELECT id FROM queries WHERE run=? AND status='error')").run(run());
        stmt(
          "UPDATE queries SET status='waiting',cursor='',pages=0,rows=0,errors=0,message='' WHERE run=? AND status='error'",
        ).run(run());
        stmt("UPDATE products SET picture=NULL WHERE picture=''").run();
        s('skipPics', '');
      });
    } else if (action !== 'resume' || s('state') !== 'paused') throw Error('Trạng thái đã đổi');
    stmt('UPDATE runs SET ended=NULL WHERE id=?').run(run());
    s('budget', String(Number(stmt('SELECT requests FROM runs WHERE id=?').get(run())?.requests) + 2400));
    s('until', String(Date.now() + 12 * 3600000));
    s('error', '');
    s('state', 'running');
  }
  function status() {
    const id = run();
    return {
      budget: Number(s('budget')),
      until: Number(s('until')),
      bytes:
        Number(stmt('PRAGMA page_count').get()?.page_count) * Number(stmt('PRAGMA page_size').get()?.page_size),
      state: s('state') || 'idle',
      error: s('error') || s('picError'),
      next: Number(s('next')),
      days: Number(s('days')),
      scheduled: Number(s('scheduled')),
      groups: options(),
      run: stmt('SELECT * FROM runs WHERE id=?').get(id),
      stats: stmt(
        "SELECT count(*) tasks,sum(status='waiting') waiting,sum(status='limited') limited,sum(status='error') errors,sum(rows) rows,sum(added) added,sum(pages) pages FROM queries WHERE run=?",
      ).get(id),
      total: stmt('SELECT count(*) n FROM products').get()?.n,
      pictures: stmt("SELECT count(*) n FROM products WHERE remote=1 AND (picture IS NULL OR picture='')").get()
        ?.n,
      results: stmt(
        "SELECT grp,sum(pages) pages,sum(added) added,sum(rows) rows,sum(status='waiting') waiting,sum(status='limited') limited,sum(status='error') errors,max(message) message FROM queries WHERE run=? GROUP BY grp",
      ).all(id),
    };
  }
  return {start, control, status, tick};
}

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {marketStore} from '../server/marketStore';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'market-benchmark-'));
const m = marketStore(dir);
try {
  for (const size of [100000, 1000000]) {
    const start = size === 100000 ? 1 : 100001;
    m.db.exec(`BEGIN;
  WITH RECURSIVE n(i) AS (SELECT ${start} UNION ALL SELECT i+1 FROM n WHERE i<${size})
  INSERT INTO products(k,body,search,name,stamp,state,price)
  SELECT 'asset:'||i,json_object('name','Hair '||i,'id',i),'hair '||i,'hair '||i,'2026-12-01','metadata',i%1000 FROM n;
  INSERT INTO tags SELECT k,'Group '||(rowid%30) FROM products WHERE rowid>=${start};
  COMMIT;`);
    for (const q of ['page=2', 'q=hair+9876', 'category=Group+2', 'min=70&max=79']) {
      const times = [];
      for (let i = 0; i < 21; i++) {
        const t = performance.now();
        m.browse(new URLSearchParams(q));
        if (i) times.push(performance.now() - t);
      }
      console.log(size, q, 'p95 ms', times.sort((a, b) => a - b)[18].toFixed(1));
    }
  }
} finally {
  m.db.close();
  fs.rmSync(dir, {recursive: true, force: true});
}

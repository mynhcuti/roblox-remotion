import {useEffect, useState} from 'react';
import {Download, Pause, Play, RefreshCw} from 'lucide-react';
import type {syncEngine} from '../../server/marketSync';
type Status = ReturnType<ReturnType<typeof syncEngine>['status']>;
const num = (v: unknown) => Number(v ?? 0).toLocaleString('vi-VN');
const btn =
  'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm border border-slate-600 bg-slate-900 hover:border-emerald-300 disabled:opacity-50';
const names: Record<string, string> = {
  running: 'Đang đồng bộ',
  paused: 'Đã tạm dừng',
  done: 'Đã kết thúc lượt',
  idle: 'Sẵn sàng',
};
export default function MarketPage() {
  const [data, set] = useState<Status>(),
    [error, fail] = useState(''),
    [group, choose] = useState('all'),
    [sending, send] = useState(false);
  useEffect(() => {
    let live = true;
    const poll = async () => {
      try {
        const r = await fetch('/api/catalog/sync', {cache: 'no-store'});
        if (!r.ok) throw Error();
        const d = await r.json();
        if (live) {
          set(d);
          fail('');
        }
      } catch {
        if (live) fail('Mất kết nối với máy chủ. Đang thử lại…');
      }
    };
    void poll();
    const timer = setInterval(poll, 4000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  async function action(action: string, days?: number) {
    send(true);
    try {
      const res = await fetch('/api/catalog/sync', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action, group, days}),
      });
      const d = await res.json();
      if (!res.ok) throw Error(d.error);
      set(d);
      fail('');
    } catch (e) {
      fail(String(e));
    } finally {
      send(false);
    }
  }
  if (!data) return <p role="status">{error || 'Đang mở Marketplace…'}</p>;
  const running = data.state === 'running',
    paused = data.state === 'paused',
    stats = data.stats || {},
    done = Number(stats.tasks) - Number(stats.waiting);
  const rate =
    (Number(stats.rows) * 60000) /
    Math.max(
      60000,
      Date.parse(String(data.run?.ended || new Date().toISOString())) - Date.parse(String(data.run?.started)),
    );
  return (
    <section className="space-y-5 text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Đồng bộ Marketplace</h1>
          <p className="mt-1 text-sm text-slate-400">Kho cục bộ · {num(data.total)} vật phẩm</p>
        </div>
        <a className={btn} href="?tab=catalog&source=marketplace">
          Mở Catalog
        </a>
      </div>
      {error && (
        <p role="alert" className="text-rose-300">
          {error}
        </p>
      )}
      <div className="rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-emerald-300">
            {names[data.state]} {data.run ? ' · Lượt ' + String(data.run.id) : ''}
          </h2>
          <span className="text-sm">
            {num(done)} / {num(stats.tasks)} truy vấn đã xử lý
          </span>
        </div>
        <progress
          aria-label="Tiến độ truy vấn"
          className="w-full h-2 accent-emerald-400"
          value={done || 0}
          max={Number(stats.tasks) || 1}
        />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
          {[
            ['Trang', stats.pages],
            ['Mục mới', stats.added],
            ['Dòng / phút', Math.round(rate) || 0],
            ['Thiếu ảnh', data.pictures],
            ['Còn giới hạn', stats.limited],
            ['Lỗi', stats.errors],
          ].map(([label, value]) => (
            <div key={String(label)}>
              <p className="text-xs text-slate-400">{String(label)}</p>
              <strong className="text-xl tabular-nums">{num(value)}</strong>
            </div>
          ))}
        </div>
        <div className="text-xs text-slate-300 flex flex-wrap gap-3">
          <span>SQLite · {(data.bytes / 1048576).toFixed(1)} MB</span>
          {data.run && (
            <>
              <span>
                Yêu cầu tìm kiếm · {num(data.run.requests)} / {num(data.budget)}
              </span>
              {(running || paused) && <span>Ngân sách đến {new Date(data.until).toLocaleString('vi-VN')}</span>}
            </>
          )}
        </div>
        <p className="text-xs text-slate-400">
          Số truy vấn tăng khi phát hiện thêm nhóm hoặc chia khoảng giá. Không thể suy ra phần trăm toàn sàn từ
          tiến độ này.
        </p>
        {data.error && (
          <p role="status" className="text-amber-300 text-sm">
            {data.error}{' '}
            {running && data.next > Date.now()
              ? ' · Thử lại lúc ' + new Date(data.next).toLocaleTimeString('vi-VN')
              : ''}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {!running && !paused && (
            <select
              value={group}
              aria-label="Phạm vi"
              className={btn + ' max-w-full'}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="all">Tất cả danh mục</option>
              <option value="pilot">Thử ba nhóm</option>
              {Object.entries(data.groups).map(([k, v]) => (
                <option key={k} value={k}>
                  {String(v)} · {k.startsWith('t:') ? 'Danh mục' : k}
                </option>
              ))}
            </select>
          )}
          <button
            disabled={sending}
            className={btn + ' !bg-emerald-400 text-slate-950 font-semibold'}
            onClick={() => action(running ? 'pause' : paused ? 'resume' : 'start')}
          >
            {running ? <Pause size={16} /> : <Play size={16} />}
            {running ? 'Tạm dừng' : paused ? 'Tiếp tục' : 'Bắt đầu'}
          </button>
          {!running && !!data.run && (
            <button disabled={sending} className={btn} onClick={() => action('retry')}>
              <RefreshCw size={15} />
              Thử lại lỗi và ảnh thiếu
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap justify-between items-center gap-3">
        <label className="text-sm">
          Lịch khi máy chủ chạy{' '}
          <select
            className={btn}
            disabled={sending}
            value={data.days}
            onChange={(e) => action('schedule', Number(e.target.value))}
          >
            <option value={0}>Tắt</option>
            <option value={1}>Hằng ngày · mới nhất</option>
            <option value={7}>Mỗi tuần · toàn kho</option>
            <option value={30}>30 ngày · toàn kho</option>
          </select>
        </label>
        <div className="flex gap-2">
          {['csv', 'json'].map((f) => (
            <a key={f} className={btn} href={'/api/catalog/report?format=' + f}>
              <Download size={15} />
              {f.toUpperCase()}
            </a>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-700">
        <table className="w-full text-right text-sm whitespace-nowrap">
          <thead className="bg-slate-800 text-slate-300">
            <tr>
              {['Nhóm', 'Trang', 'Dòng', 'Mới', 'Chờ', 'Giới hạn', 'Lỗi'].map((h, i) => (
                <th className={'p-3 ' + (!i ? 'text-left' : '')} key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.results.map((r) => (
              <tr className="border-t border-slate-800" key={String(r.grp)}>
                <td className="p-3 text-left">
                  {String((data.groups as Record<string, string>)[String(r.grp)] || r.grp)}{' '}
                  <small className="text-slate-400">
                    {String(r.grp).startsWith('t:') ? 'Danh mục' : String(r.grp)}
                  </small>
                  {!!r.message && <p className="text-xs text-amber-300">{String(r.message)}</p>}
                </td>
                {['pages', 'rows', 'added', 'waiting', 'limited', 'errors'].map((k) => (
                  <td className="p-3 tabular-nums" key={k}>
                    {num(r[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

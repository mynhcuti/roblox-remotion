import {useEffect, useState} from 'react';
import {Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {CalendarClock, ExternalLink, RefreshCw, Settings, TrendingUp, Video} from 'lucide-react';
import type {YouTubeOverview} from '../types';
import {privacyLabel, vietnamTime, type Publication} from '../utils/publications';

type History = {publications: Publication[]; projects: {slug: string; title: string}[]};
const panel = 'space-y-4 rounded-xl border border-slate-700 bg-slate-800/70 p-4';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-600 px-3 hover:bg-slate-700 disabled:opacity-50';
const input = 'min-h-11 min-w-0 rounded-lg border border-slate-600 bg-slate-950 px-3';
const metrics = {views: 'Lượt xem', watchHours: 'Giờ xem', likes: 'Lượt thích'};
const kpis = {...metrics, comments: 'Bình luận', subscribersNet: 'Đăng ký ròng'};
const format = (value?: number | null) => value == null ? 'Chưa có dữ liệu' : value.toLocaleString('vi-VN');
const reportDate = (date: string) => date.split('-').reverse().join('/');
const projectUrl = (slug: string) => '?tab=studio&project=' + encodeURIComponent(slug) + '&step=publish';

async function load<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api/youtube/' + path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không tải được dữ liệu.');
  return data;
}

interface MatrixRow {
  slug: string;
  title: string;
  videoId: string;
  sentAt: string | null;
  genre: string;
  ttsPreset: string;
  durationSec: number | null;
  shotCount: number | null;
  avgShotSec: number | null;
  viralScore: number | null;
  viralGrade: string | null;
}

function PerformanceMatrix({overview}: {overview?: YouTubeOverview | null}) {
  const [rows, setRows] = useState<MatrixRow[]>([]);
  useEffect(() => {
    fetch('/api/studio-tools/analytics-matrix')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.rows)) setRows(d.rows);
      })
      .catch(() => {});
  }, [overview?.syncedAt]);

  if (!rows.length) return null;
  const videoMap = new Map((overview?.videos || []).map((v) => [v.id, v]));
  const joined = rows.map((r) => {
    const live = videoMap.get(r.videoId);
    return {...r, views: live?.views ?? null, likes: live?.likes ?? null};
  });
  const withViews = joined.filter((x) => x.views != null).sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
  const best = withViews[0];

  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold">
          <TrendingUp size={18} className="text-sky-400" />
          Đối chiếu Hiệu suất Sản xuất ↔ Lượt xem thực tế
        </h3>
        {best && (
          <span className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-md px-2.5 py-1">
            Tốt nhất: {best.slug} ({format(best.views)} view · {best.genre})
          </span>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-700 text-slate-400">
              <th className="py-2 pr-3">Tập</th>
              <th className="py-2 pr-3">Thể loại</th>
              <th className="py-2 pr-3">Giọng</th>
              <th className="py-2 pr-3">Độ dài</th>
              <th className="py-2 pr-3">Nhịp cắt</th>
              <th className="py-2 pr-3">Viral QA</th>
              <th className="py-2 text-right">Lượt xem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {joined.map((r) => (
              <tr key={`${r.videoId}-${r.slug}`} className="hover:bg-slate-900/40">
                <td className="py-2 pr-3 font-medium text-slate-200">
                  <a href={projectUrl(r.slug)} className="hover:text-emerald-300 hover:underline">
                    {r.title.slice(0, 46)}
                    {r.title.length > 46 ? '…' : ''}
                  </a>
                </td>
                <td className="py-2 pr-3 text-slate-300">{r.genre}</td>
                <td className="py-2 pr-3 text-slate-300">{r.ttsPreset}</td>
                <td className="py-2 pr-3 tabular-nums text-slate-300">{r.durationSec ? `${r.durationSec}s` : '—'}</td>
                <td className="py-2 pr-3 tabular-nums text-slate-300">
                  {r.avgShotSec ? `${r.avgShotSec}s/shot` : '—'}
                </td>
                <td className="py-2 pr-3">
                  {r.viralScore != null ? (
                    <span className="font-semibold text-emerald-300">
                      {r.viralGrade} · {r.viralScore}
                    </span>
                  ) : (
                    <span className="text-slate-500">Đã xóa/lưu trữ</span>
                  )}
                </td>
                <td className="py-2 text-right tabular-nums font-semibold text-slate-100">{format(r.views)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DailyReport({overview}: {overview: YouTubeOverview}) {
  const [metric, select] = useState<keyof typeof metrics>('views');
  const {period, daily} = overview;
  const index = new Map(daily.map(row => [row.date, row]));
  const chart = period ? Array.from({length: daily.length + period.missingDays}, (_, i) => {
    const date = new Date(Date.parse(period.startDate) + i * 86400000).toISOString().slice(0, 10);
    return index.get(date) ?? {date};
  }) : daily;
  return (
    <section className={panel}>
      {overview.mode === 'demo' && <p className="rounded-lg bg-amber-400/10 p-3 font-semibold text-amber-200">Dữ liệu mẫu · Chưa kết nối Google. Các số liệu dưới đây chỉ để minh họa.</p>}
      <header className="flex flex-wrap items-center gap-3">
        {overview.channel.avatar && <img className="size-11 rounded-full" alt="" src={overview.channel.avatar}/>}
        <div className="min-w-0 flex-1 basis-56 break-words">
          <h3 className="text-base font-semibold">{overview.channel.title} {overview.channel.handle}</h3>
          <p className="text-slate-400">
            Toàn kênh · {format(overview.channel.subscriberCount)} người đăng ký · {format(overview.channel.videoCount)} video công khai
            {overview.channel.viewCount != null && <> · {format(overview.channel.viewCount)} lượt xem tích lũy</>}
          </p>
        </div>
        {overview.syncedAt && <p className="text-xs text-slate-400">Đồng bộ lúc {vietnamTime(overview.syncedAt)} (UTC+7)</p>}
      </header>
      {period && <div className="space-y-1 border-t border-slate-700 pt-3">
        <h4 className="font-medium">Trong kỳ {reportDate(period.startDate)} – {reportDate(period.endDate)} <span className="font-normal text-slate-400">· Giờ Thái Bình Dương (PT)</span></h4>
        {period.lastDate && period.missingDays > 0 && <p className="text-amber-300">
          YouTube có dữ liệu đến {reportDate(period.lastDate)}. Tổng chỉ tính {daily.length}/{daily.length + period.missingDays} ngày có dữ liệu.
        </p>}
      </div>}
      {overview.warning && <p role="alert" className="text-amber-300">{overview.warning}</p>}
      {overview.kpis ? <>
        <dl className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          {(Object.keys(kpis) as (keyof typeof kpis)[]).map(key => (
            <div key={key} className={`rounded-lg bg-slate-950/60 p-3 ${key === 'subscribersNet' ? 'col-span-2 lg:col-span-1' : ''}`}>
              <dt className="text-slate-400">{kpis[key]}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">
                {key === 'subscribersNet' && overview.kpis!.subscribersNet > 0 && '+'}{format(overview.kpis?.[key])}
                {key === 'subscribersNet' && <span className="block text-xs font-normal text-slate-400">
                  {format(overview.kpis?.subscribersGained)} mới · {format(overview.kpis?.subscribersLost)} hủy
                </span>}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-medium">Số liệu theo ngày</h4>
          <select aria-label="Chỉ số biểu đồ" value={metric} onChange={e => select(e.target.value as keyof typeof metrics)} className={input}>
            {Object.entries(metrics).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
        <div className="h-56 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart} margin={{top: 8, right: 8, left: 0, bottom: 0}}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} tickFormatter={date => reportDate(date).slice(0, 5)} minTickGap={20} />
              <YAxis stroke="#94a3b8" fontSize={12} width={52} />
              <Tooltip labelFormatter={date => reportDate(String(date))} contentStyle={{backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px'}} />
              <Area type="linear" dataKey={metric} name={metrics[metric]} stroke="#34d399" strokeWidth={2}
                fill="#34d399" fillOpacity={.12} isAnimationActive={false} dot={{r: 2}} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </> : !overview.warning && <p className="text-slate-300">Chưa có dữ liệu trong kỳ này.</p>}
    </section>
  );
}

function Schedule({history, live, onLinked}: {history: History; live: boolean; onLinked: (entry: Publication) => void}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const now = Date.now();
  const date = (row: Publication) => Date.parse(row.publishAt || row.sentAt);
  const sorted = [...history.publications].sort((a, b) => {
    const futureA = date(a) > now, futureB = date(b) > now;
    if (futureA !== futureB) return futureA ? -1 : 1;
    return futureA ? date(a) - date(b) : date(b) - date(a);
  });
  return (
    <section className={panel} id="schedule">
      <h3 className="flex items-center gap-2 text-base font-semibold"><CalendarClock size={18} className="text-emerald-400"/>Lịch xuất bản · Giờ Việt Nam (UTC+7)</h3>
      <p className="text-slate-400">Lịch lưu trên máy cho mọi kênh. Quyền xem ghi ở thời điểm gửi hoặc liên kết. Kiểm tra trạng thái hiện tại trên YouTube.</p>
      {!sorted.length && <p>Chưa có liên kết đến dự án.</p>}
      <ul className="divide-y divide-slate-700">
        {sorted.map(item => (
          <li key={item.videoId} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1 basis-56 break-words">
              <a className="font-medium hover:underline" href={'https://www.youtube.com/watch?v=' + encodeURIComponent(item.videoId)} target="_blank" rel="noreferrer">
                {item.title} <ExternalLink className="inline" size={14}/>
              </a>
              <p className="text-slate-300">{item.channelTitle} · {item.videoId} · {privacyLabel(item.privacyStatus)}</p>
              <p className="break-all text-xs text-slate-400">{item.fileName || 'Liên kết thủ công · Chưa xác minh MP4'} {item.version && '· Bản ' + item.version.slice(0, 12)} {item.digest && '· SHA256 ' + item.digest.slice(0, 12)}</p>
              {item.thumbnail === 'failed' && <p className="text-amber-300">Ảnh bìa lỗi · MP4 đã gửi</p>}
            </div>
            <div>
              <p>{item.source === 'manual' ? 'Ngày trên YouTube' : 'Đã gửi'} · {vietnamTime(item.sentAt)}</p>
              {item.publishAt && <p className="text-emerald-300">Giờ hẹn · {vietnamTime(item.publishAt)}</p>}
            </div>
            {item.archiveUrl && <a className={button} target="_blank" rel="noreferrer" href={item.archiveUrl}>Xem MP4 đã gửi</a>}
            {history.projects.some(p => p.slug === item.slug)
              ? <a className={button + ' break-all text-emerald-300'} href={projectUrl(item.slug)}>Mở {item.slug}</a>
              : <p className="break-all text-amber-300">Thiếu dự án {item.slug}</p>}
          </li>
        ))}
      </ul>
      {live && history.projects.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 font-medium text-emerald-300">Liên kết video cũ bằng ID</summary>
          <p className="mb-2 text-slate-400">Chọn dự án thủ công. Chỉ liên kết video trên kênh đang kết nối, không gán MP4 hiện tại cho video cũ.</p>
          <form className="flex flex-wrap gap-2" onSubmit={async e => {
            e.preventDefault();
            const form = e.currentTarget;
            setBusy(true);
            setError('');
            try {
              const result = await load<Publication>('publications/link', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(Object.fromEntries(new FormData(form))),
              });
              onLinked(result);
              form.reset();
            } catch (err) { setError(String(err)); }
            finally { setBusy(false); }
          }}>
            <input className={input} aria-label="ID video YouTube" name="videoId" placeholder="ID video YouTube" pattern="[a-zA-Z0-9_\-]{11}" required />
            <select className={input + ' max-w-full flex-1 basis-52'} aria-label="Dự án liên kết" name="slug" required defaultValue="">
              <option disabled value="">Chọn dự án</option>
              {history.projects.map(p => <option value={p.slug} key={p.slug}>{p.title} · {p.slug}</option>)}
            </select>
            <button className={button} disabled={busy}>Lưu liên kết</button>
          </form>
          {error && <p role="alert" className="mt-2 text-rose-300">{error}</p>}
        </details>
      )}
    </section>
  );
}

export function YouTubeAnalyticsPage() {
  const [range, setRange] = useState(() => {
    const initial = new URLSearchParams(location.search).get('range');
    return initial === '7d' || initial === '90d' ? initial : '28d';
  });
  const [revision, reload] = useState(0);
  const [search, setSearch] = useState('');
  const [overview, setOverview] = useState<YouTubeOverview>();
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setOverview(undefined);
    setError('');
    load<YouTubeOverview>('overview?range=' + encodeURIComponent(range), {signal: controller.signal})
      .then(setOverview).catch(() => {
        if (!controller.signal.aborted) setError('Không thể tải kênh YouTube. Kiểm tra kết nối trong Cài đặt.');
      });
    return () => controller.abort();
  }, [range, revision]);
  useEffect(() => {
    const controller = new AbortController();
    setHistoryError(false);
    load<History>('publications', {signal: controller.signal}).then(setHistory)
      .catch(() => { if (!controller.signal.aborted) setHistoryError(true); });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (history && (overview || error) && location.hash === '#schedule') {
      document.getElementById('schedule')?.scrollIntoView();
      window.history.replaceState(window.history.state, '', location.pathname + location.search);
    }
  }, [history, overview, error]);
  const filtered = overview?.videos.filter(v => (v.title + ' ' + v.id).toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="min-w-0 space-y-4 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">YouTube Analytics</h1>
        <div className="flex flex-wrap gap-2">
          <select className={input} aria-label="Kỳ báo cáo" value={range} onChange={e => setRange(e.target.value)}>
            {[7, 28, 90].map(n => <option key={n} value={n + 'd'}>{n} ngày</option>)}
          </select>
          <button className={button} onClick={() => reload(n => n + 1)}><RefreshCw size={16}/>Làm mới</button>
          <a className={button} href={'?tab=settings&from=analytics&range=' + encodeURIComponent(range)}><Settings size={16}/>Cài đặt Google</a>
        </div>
      </header>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      {overview ? <DailyReport overview={overview}/> : !error && <p role="status">Đang tải báo cáo…</p>}
      <PerformanceMatrix overview={overview} />
      {historyError && <p role="alert" className="text-rose-300">Không tải được lịch xuất bản. Hãy làm mới.</p>}
      {history && <Schedule history={history} live={overview?.mode === 'live'} onLinked={entry =>
        setHistory(current => current && ({...current, publications: [entry, ...current.publications]}))} />}
      {overview?.mode === 'live' && <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-semibold"><Video size={18} className="text-emerald-400"/>Số liệu tích lũy của video</h3>
          <input type="search" className={input} aria-label="Tìm video" placeholder="Tìm theo tiêu đề hoặc ID" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <p className="text-slate-400">Hiển thị {filtered?.length}/{overview.videos.length} video · Tối đa 25 video tải lên gần nhất, độc lập với kỳ báo cáo.</p>
        {overview.videoWarning && <p role="alert" className="text-amber-300">{overview.videoWarning}</p>}
        <ul className="divide-y divide-slate-700">
          {filtered?.map(v => {
            const linked = history?.publications.find(p => p.videoId === v.id);
            return <li key={v.id} className="flex flex-wrap items-center gap-3 py-3">
              {v.thumbnail && <img loading="lazy" className="h-14 w-20 rounded-lg object-cover" src={v.thumbnail} alt=""/>}
              <div className="min-w-0 flex-1 basis-48">
                <a href={v.url} className="break-words font-medium hover:underline" target="_blank" rel="noreferrer">{v.title} <ExternalLink className="inline" size={14}/></a>
                <p className="text-slate-400">{v.id} · {privacyLabel(v.status)} · {reportDate(v.publishedAt)} (PT) · {v.duration}</p>
                {linked ? history?.projects.some(p => p.slug === linked.slug)
                  ? <a href={projectUrl(linked.slug)} className="text-emerald-300">Mở {linked.slug}</a>
                  : <p className="text-amber-300">Thiếu dự án {linked.slug}</p>
                  : history && <p className="text-slate-400">Chưa liên kết dự án</p>}
              </div>
              <dl className="flex flex-wrap gap-3 tabular-nums">
                {(['views','likes','comments'] as const).map(key => (
                  <div key={key}><dt className="text-xs text-slate-400">{kpis[key]}</dt><dd>{format(v[key])}</dd></div>
                ))}
              </dl>
            </li>;
          })}
        </ul>
      </section>}
    </div>
  );
}

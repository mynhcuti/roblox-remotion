import {ArrowDown, ArrowUp, ListVideo, RotateCcw, Square, X, ExternalLink, ChevronRight} from 'lucide-react';
import {useState, useEffect, useCallback} from 'react';
import type {PipelineState, ProjectSummary, Run} from '../types';
import {navigate} from '../navigation';

const stages = {
  tts: 'Giọng đọc',
  thumbnail: 'Ảnh bìa',
  render: 'Video MP4',
  srt: 'Phụ đề SRT',
  mix: 'Âm thanh',
};
const labels = {
  running: 'Đang chạy',
  done: 'Hoàn tất',
  queued: 'Đang chờ',
  blocked: 'Chờ kiểm tra',
  error: 'Lỗi',
  cancelled: 'Đã hủy',
  interrupted: 'Gián đoạn',
};
export function RunsPage({
  pipeline,
  projects,
  connected,
}: {
  pipeline: PipelineState;
  projects: ProjectSummary[];
  connected: boolean;
}) {
  const [runs, setRuns] = useState<Run[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');
  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/runs');
      if (!response.ok) throw Error('Không tải được danh sách.');
      setRuns((await response.json()).runs);
    } catch (e) {
      setError(String(e));
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh, pipeline.runId, pipeline.status, pipeline.pending, pipeline.activeStep, connected]);
  async function act(run: Run, operation: string) {
    const cancel = operation === 'cancel';
    if (cancel && !confirm('Dừng lượt đang chạy của “' + run.title + '” (' + stages[run.stage] + ')?'))
      return;
    setError('');
    setBusy(true);
    try {
      const res = await fetch(cancel ? '/api/pipeline/cancel' : '/api/runs/' + run.id, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({slug: run.slug, runId: run.id, operation}),
      });
      if (!res.ok) throw Error((await res.json()).error);
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const pending = runs.filter((r) => r.status === 'queued');
  const active = runs.filter((r) => r.status === 'running');
  const history = runs.filter((r) => !['queued', 'running'].includes(r.status)).reverse();
  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Hàng đợi</h1>
          <p className="text-slate-400 text-sm mt-1">Máy xử lý từng lượt · {pending.length} đang chờ</p>
        </div>
        <select
          className="rf-action max-w-full"
          aria-label="Lọc lịch sử theo tập"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">Tất cả dự án</option>
          {Array.from(new Map(runs.map((r) => [r.slug, r.title]))).map(([slug, title]) => (
            <option key={slug} value={slug}>
              {title}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p role="alert" className="text-rose-300">
          {error}
        </p>
      )}
      {!runs.length && (
        <div className="rf-empty">
          <ListVideo size={38} />
          <h2>Chưa có lượt chạy</h2>
          <p>Tạo giọng, ảnh bìa hoặc MP4 trong Studio để theo dõi tại đây.</p>
          <button className="rf-action" onClick={() => navigate({tab: 'studio'})}>
            Mở Studio <ChevronRight size={16} />
          </button>
        </div>
      )}
      {(
        [
          ['Đang xử lý', active],
          ['Đang chờ', pending],
          ['Lịch sử', history],
        ] as const
      ).map(([title, rows]) => {
        const filtered = rows.filter((r) => !filter || filter === r.slug);
        return !filtered.length ? null : (
          <section key={title} className="space-y-2">
            <h2 className="font-medium text-slate-300">
              {title} · {filtered.length}
            </h2>
            {filtered.map((r) => {
              const project = projects.find((p) => p.slug === r.slug);
              const live = r.status === 'running' && pipeline.runId === r.id;
              const index = pending.indexOf(r);
              const canRetry = ['blocked', 'error', 'interrupted', 'cancelled'].includes(r.status);
              const logs = live ? pipeline.logs : r.logs;
              return (
                <article key={r.id} className="rf-run">
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="rf-pill" data-tone={r.status}>
                      {labels[r.status]}
                    </span>
                    <button
                      className="text-left font-semibold hover:underline disabled:no-underline"
                      disabled={!project}
                      onClick={() =>
                        navigate({
                          tab: 'studio',
                          project: r.slug,
                          step: 'check',
                        })
                      }
                    >
                      {r.title}
                    </button>
                    <span className="text-xs text-slate-400">
                      {stages[r.stage]} · {new Date(r.startedAt || r.createdAt).toLocaleString('vi-VN')} · Bản{' '}
                      {r.revision.slice(0, 7)}
                    </span>
                    <div className="ml-auto flex gap-1 flex-wrap">
                      {live && (
                        <button
                          className="rf-action text-rose-300"
                          disabled={busy || !connected || pipeline.cancelling}
                          onClick={() => act(r, 'cancel')}
                        >
                          <Square size={14} /> Dừng lượt này
                        </button>
                      )}
                      {index >= 0 && (
                        <>
                          <button
                            aria-label="Đưa lên"
                            className="rf-action"
                            disabled={busy || !index}
                            onClick={() => act(r, 'up')}
                          >
                            <ArrowUp size={16} />
                          </button>
                          <button
                            aria-label="Đưa xuống"
                            className="rf-action"
                            disabled={busy || index === pending.length - 1}
                            onClick={() => act(r, 'down')}
                          >
                            <ArrowDown size={16} />
                          </button>
                          <button className="rf-action" disabled={busy} onClick={() => act(r, 'remove')}>
                            <X size={16} /> Bỏ
                          </button>
                        </>
                      )}
                      {canRetry &&
                        (project || r.aspect) &&
                        (r.aspect || project?.revision === r.revision ? (
                          <button className="rf-action" disabled={busy} onClick={() => act(r, 'retry')}>
                            <RotateCcw size={15} /> Chạy lại từ bước này
                          </button>
                        ) : (
                          <span className="rf-pill">Đã đổi đầu vào</span>
                        ))}
                    </div>
                  </div>
                  {live && (
                    <progress className="w-full accent-emerald-400 h-2" max={100} value={pipeline.progress} />
                  )}
                  <div className="text-sm text-slate-300 break-words">
                    {live ? pipeline.message : r.message}
                  </div>
                  <div className="flex gap-3 flex-wrap">
                    {Object.entries(r.files).map(([key, url]) => (
                      <a
                        key={key}
                        className="text-sm inline-flex items-center gap-2 text-emerald-300 hover:underline"
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {stages[key as Run['stage']]} <ExternalLink size={14} />
                      </a>
                    ))}
                  </div>
                  {!!logs.length && (
                    <details open={r.status === 'error'}>
                      <summary className="text-sm cursor-pointer text-slate-400">Nhật ký</summary>
                      <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-all text-xs mt-2">
                        {logs.join('\n')}
                      </pre>
                    </details>
                  )}
                </article>
              );
            })}
          </section>
        );
      })}
    </section>
  );
}

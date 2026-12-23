import {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  History,
  Image as ImageIcon,
  Loader2,
  Play,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {auditStoryViral, type ViralAuditReport} from '../../shared/viralAudit';
import type {StoryFile} from '../types';

interface MediaQa {
  exists: boolean;
  fileName: string | null;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  avgLuma: number | null;
  integratedLufs: number | null;
  contactSheetUrl: string | null;
  mediaIssues: Array<{severity: 'ok' | 'warn' | 'fail'; label: string; detail: string}>;
}

interface ThumbCandidate {
  frame: number;
  sec: number;
  file: string;
  url: string;
}

interface VersionEntry {
  fileName: string;
  kind: 'script' | 'audio' | 'video' | 'thumbnail' | 'other';
  sizeKb: number;
  modifiedAt: string;
  url: string;
}

const KIND_LABELS: Record<VersionEntry['kind'], string> = {
  script: 'Kịch bản JSON',
  audio: 'Giọng đọc WAV',
  video: 'Video MP4',
  thumbnail: 'Ảnh bìa JPG',
  other: 'Tệp khác',
};

export function ViralQaPanel({
  slug,
  story,
  durationSec,
  onStoryUpdated,
  onRefreshProjects,
}: {
  slug: string;
  story: StoryFile | null;
  durationSec?: number | null;
  onStoryUpdated?: (next: StoryFile) => void;
  onRefreshProjects?: () => Promise<void>;
}) {
  const localAudit = useMemo(() => auditStoryViral(story, durationSec), [story, durationSec]);
  const [runningQa, setRunningQa] = useState(false);
  const [pacing, setPacing] = useState(false);
  const [qaResult, setQaResult] = useState<{viral: ViralAuditReport; media: MediaQa} | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // #4 Fast 10s Hook Draft Render
  const [hookBusy, setHookBusy] = useState(false);
  const [hookUrl, setHookUrl] = useState<string | null>(null);

  // #1 Clean Multi-Frame Thumbnail Candidates
  const [thumbBanner, setThumbBanner] = useState('');
  const [thumbBusy, setThumbBusy] = useState(false);
  const [candidates, setCandidates] = useState<ThumbCandidate[]>([]);
  const [selectingFile, setSelectingFile] = useState<string | null>(null);

  // #8 Version History & 1-Click Rollback
  const [versions, setVersions] = useState<VersionEntry[]>([]);
  const [restoringFile, setRestoringFile] = useState<string | null>(null);

  useEffect(() => {
    setHookUrl(null);
    setCandidates([]);
    setQaResult(null);
    fetch(`/api/studio-tools/versions/${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.versions)) setVersions(d.versions);
      })
      .catch(() => {});
  }, [slug]);

  const report = qaResult?.viral ?? localAudit;
  const gradeTone =
    report.grade === 'S' || report.grade === 'A'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : report.grade === 'B'
        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
        : report.grade === 'C'
          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
          : 'bg-rose-500/20 text-rose-300 border-rose-500/40';

  async function runFullQa() {
    setRunningQa(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/video-qa/run/${encodeURIComponent(slug)}`, {method: 'POST'});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không chạy được QA video.');
      setQaResult({viral: data.viral, media: data.media});
      setNotice(
        data.media?.exists
          ? 'Đã quét xong MP4 (độ sáng, LUFS, thông số 9:16) và xuất Contact-Sheet 9 khung hình.'
          : 'Đã chấm điểm kịch bản (chưa có file MP4 để xuất contact-sheet).',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunningQa(false);
    }
  }

  async function runAutoPace() {
    if (!story) return;
    setPacing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/video-qa/auto-pace/${encodeURIComponent(slug)}`, {method: 'POST'});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không tự chia được sub-shots.');
      if (data.story && onStoryUpdated) onStoryUpdated(data.story);
      if (data.viral) {
        setQaResult((prev) => ({
          viral: data.viral,
          media: prev?.media ?? {
            exists: false,
            fileName: null,
            durationSec: null,
            width: null,
            height: null,
            fps: null,
            avgLuma: null,
            integratedLufs: null,
            contactSheetUrl: null,
            mediaIssues: [],
          },
        }));
      }
      setNotice(`Đã chia thành ${data.shotCount} cảnh nhịp Viral (~1.8–2.3s/shot) và tự sao lưu bản cũ.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPacing(false);
    }
  }

  async function renderHook10s() {
    setHookBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/studio-tools/render-hook/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({seconds: 10}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Render nháp 10s Hook thất bại.');
      setHookUrl(data.url);
      setNotice(`Đã xuất xong bản nháp Hook ${data.durationSec}s đầu (${data.frames} khung hình) để soi nhanh!`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setHookBusy(false);
    }
  }

  async function generateCleanThumbs() {
    setThumbBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/studio-tools/thumbnail-candidates/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({banner: thumbBanner}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không tạo được ảnh bìa ứng viên.');
      setCandidates(Array.isArray(data.candidates) ? data.candidates : []);
      setNotice('Đã tạo 4 ảnh bìa sạch (đã tắt hoàn toàn phụ đề vỡ câu). Chọn 1 tấm đẹp nhất bên dưới!');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setThumbBusy(false);
    }
  }

  async function pickThumbnail(file: string) {
    setSelectingFile(file);
    setError(null);
    try {
      const res = await fetch(`/api/studio-tools/thumbnail-select/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({file}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không đặt được ảnh bìa.');
      setNotice('Đã đặt khung hình đã chọn làm Ảnh bìa chính thức của tập!');
      if (onRefreshProjects) await onRefreshProjects();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSelectingFile(null);
    }
  }

  async function restoreVersion(fileName: string) {
    setRestoringFile(fileName);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/studio-tools/versions/${encodeURIComponent(slug)}/restore`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({fileName}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không khôi phục được phiên bản này.');
      if (data.story && onStoryUpdated) onStoryUpdated(data.story);
      if (onRefreshProjects) await onRefreshProjects();
      setNotice(`Đã khôi phục bản lưu "${fileName}" (bản trước đó đã được sao lưu an toàn).`);
      const vRes = await fetch(`/api/studio-tools/versions/${encodeURIComponent(slug)}`).then((r) => r.json());
      if (Array.isArray(vRes.versions)) setVersions(vRes.versions);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRestoringFile(null);
    }
  }

  if (!story) return null;

  return (
    <section className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <div>
            <h3 className="font-semibold text-sm text-slate-100">
              Cổng Kiểm Định Viral (Version Six · Độ dài linh hoạt 30s–3 phút)
            </h3>
            <p className="text-xs text-slate-400">
              {report.metrics.durationSec}s · {report.metrics.shotCount} cảnh ({report.metrics.avgShotSec}s/shot) ·{' '}
              {report.metrics.wordsPerSec} từ/s · Pitch {report.metrics.effectivePitch.toFixed(2)}x / Speed{' '}
              {report.metrics.effectiveSpeed.toFixed(2)}x
            </p>
          </div>
        </div>
        <div className={`px-3 py-1 rounded-lg border text-sm font-bold ${gradeTone}`}>
          Hạng {report.grade} · {report.score}/100
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="studio-btn" onClick={runFullQa} disabled={runningQa}>
          {runningQa ? <Loader2 size={15} className="animate-spin" /> : <Film size={15} />}
          {runningQa ? 'Đang quét MP4...' : 'Quét QA Video & Contact-Sheet 9 khung'}
        </button>
        <button type="button" className="studio-btn text-sky-300" onClick={renderHook10s} disabled={hookBusy}>
          {hookBusy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
          {hookBusy ? 'Đang render 10s...' : 'Render nháp 10s Hook'}
        </button>
        {report.canAutoPace && (
          <button type="button" className="studio-btn text-emerald-300" onClick={runAutoPace} disabled={pacing}>
            {pacing ? <Loader2 size={15} className="animate-spin" /> : <Scissors size={15} />}
            {pacing ? 'Đang chẻ sub-shots...' : 'Tự chia sub-shots nhịp Viral (~2s/shot)'}
          </button>
        )}
      </div>

      {notice && <p className="text-xs text-emerald-300">{notice}</p>}
      {error && <p className="studio-alert">{error}</p>}

      {hookUrl && (
        <div className="rounded-lg border border-sky-500/40 bg-slate-950/90 p-3 space-y-2">
          <div className="text-xs font-semibold text-sky-300">Bản nháp nhanh 10 giây đầu (Hook Preview):</div>
          <video src={hookUrl} controls playsInline className="max-h-72 mx-auto rounded-lg border border-slate-700" />
        </div>
      )}

      {/* #1 Clean Multi-Frame Thumbnail Picker */}
      <details className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2.5">
        <summary className="cursor-pointer text-xs font-semibold text-amber-300 flex items-center gap-1.5 select-none">
          <ImageIcon className="w-4 h-4" />
          Tạo 4 Ảnh bìa sạch (không dính phụ đề vỡ câu) & chọn khung đẹp nhất
        </summary>
        <div className="pt-2 space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={thumbBanner}
              onChange={(e) => setThumbBanner(e.target.value)}
              placeholder="Chữ bìa lớn 2–3 từ (tùy chọn, VD: DON'T OPEN — bỏ trống để ảnh sạch 100%)"
              className="flex-1 min-w-52 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
            />
            <button type="button" className="studio-btn" onClick={generateCleanThumbs} disabled={thumbBusy}>
              {thumbBusy ? <Loader2 size={14} className="animate-spin" /> : <ImageIcon size={14} />}
              {thumbBusy ? 'Đang chụp 4 khung...' : 'Tạo 4 ứng viên'}
            </button>
          </div>
          {candidates.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {candidates.map((c) => (
                <div key={c.file} className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 space-y-1.5">
                  <img src={c.url} alt={`Frame ${c.frame}`} className="w-full aspect-[9/16] object-cover rounded" />
                  <div className="text-[10px] text-slate-400 text-center">
                    {c.sec}s (khung {c.frame})
                  </div>
                  <button
                    type="button"
                    disabled={selectingFile === c.file}
                    onClick={() => void pickThumbnail(c.file)}
                    className="cursor-pointer w-full rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/40 text-emerald-200 text-[11px] py-1 disabled:opacity-50"
                  >
                    {selectingFile === c.file ? 'Đang lưu...' : 'Chọn làm Ảnh bìa'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </details>

      <div className="space-y-2">
        {report.checks.map((c) => (
          <div
            key={c.id}
            className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs flex items-start gap-2.5"
          >
            {c.severity === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : c.severity === 'warn' ? (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5 min-w-0">
              <div className="font-medium text-slate-200">{c.label}</div>
              <div className="text-slate-400">{c.detail}</div>
              {c.suggestion && (
                <div className="text-amber-300/90 flex items-start gap-1 pt-0.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{c.suggestion}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {qaResult?.media?.exists && (
        <div className="pt-2 border-t border-slate-800 space-y-2.5">
          <div className="text-xs font-semibold text-slate-200">
            Kết quả đo trực tiếp file MP4 ({qaResult.media.fileName})
          </div>
          <div className="grid gap-1.5">
            {qaResult.media.mediaIssues.map((m, i) => (
              <div key={i} className="text-xs flex items-center gap-2 text-slate-300">
                {m.severity === 'ok' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : m.severity === 'warn' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                )}
                <span className="font-medium">{m.label}:</span>
                <span className="text-slate-400">{m.detail}</span>
              </div>
            ))}
          </div>
          {qaResult.media.contactSheetUrl && (
            <div className="space-y-1">
              <p className="text-[11px] text-slate-400">
                Contact-Sheet 9 khung hình (soi nhanh ánh sáng mặt, lỗi cắt chữ, vật chắn & bố cục 9:16 trước khi đăng):
              </p>
              <img
                src={qaResult.media.contactSheetUrl}
                alt="Contact sheet 9 frames"
                className="w-full rounded-lg border border-slate-700"
              />
            </div>
          )}
        </div>
      )}

      {/* #8 Version History & 1-Click Rollback */}
      <details className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2">
        <summary className="cursor-pointer text-xs font-semibold text-slate-300 flex items-center gap-1.5 select-none">
          <History className="w-4 h-4 text-slate-400" />
          Lịch sử phiên bản & Khôi phục 1-click ({versions.length} bản lưu)
        </summary>
        {versions.length === 0 ? (
          <p className="text-[11px] text-slate-500 pt-1">
            Chưa có bản sao lưu cũ. Khi bạn render lại hoặc dùng Tự chia sub-shots, hệ thống sẽ tự lưu bản cũ tại đây.
          </p>
        ) : (
          <ul className="divide-y divide-slate-800 pt-1 max-h-52 overflow-y-auto">
            {versions.map((v) => (
              <li key={v.fileName} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="text-slate-200 truncate">{v.fileName}</div>
                  <div className="text-[10px] text-slate-400">
                    {KIND_LABELS[v.kind]} · {v.sizeKb} KB · {new Date(v.modifiedAt).toLocaleString('vi-VN')}
                  </div>
                </div>
                {v.kind !== 'other' && (
                  <button
                    type="button"
                    disabled={restoringFile === v.fileName}
                    onClick={() => void restoreVersion(v.fileName)}
                    className="cursor-pointer inline-flex items-center gap-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2 py-1 text-[11px] text-slate-200 shrink-0 disabled:opacity-50"
                  >
                    {restoringFile === v.fileName ? <Loader2 size={11} className="animate-spin" /> : <RotateCcw size={11} />}
                    Khôi phục
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}

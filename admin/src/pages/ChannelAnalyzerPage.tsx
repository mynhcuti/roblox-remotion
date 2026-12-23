import React, {useEffect, useMemo, useState} from 'react';
import {
  AudioLines,
  BarChart3,
  Check,
  Clapperboard,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Flame,
  History,
  Layers,
  Loader2,
  Palette,
  Radar,
  ScanSearch,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {ChannelAnalysisReport} from '../../server/channelAnalyzer';
import {navigate} from '../navigation';

function fmtNum(n: number | null): string {
  return n != null && Number.isFinite(n) ? n.toLocaleString('vi-VN') : '—';
}

function sampleNote({metrics: m}: ChannelAnalysisReport) {
  if (m.apiVideoCount == null) return 'Báo cáo cũ có thể dùng số làm tròn và thời lượng mặc định. Hãy phân tích lại.';
  const source = m.apiVideoCount === m.sampleCount ? 'YouTube Data API' : 'YouTube Data API (' + m.apiVideoCount + '/' + m.sampleCount + ' video), số còn lại có thể làm tròn hoặc thiếu';
  return source + ' · Lượt xem tích lũy của ' + m.viewSampleCount + '/' + m.sampleCount + ' video · Có thời lượng của ' + m.durationSampleCount + '/' + m.sampleCount + ' video.';
}

function speechRate(r: ChannelAnalysisReport) {
  return r.metrics.transcriptSampledCount ? '~' + r.scriptDna.estimatedWpm + ' từ/phút' : 'Chưa có phụ đề';
}

function fmtDur(sec: number | null): string {
  if (!sec || sec <= 0) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}p ${s}s` : `${s}s`;
}

function reportToMarkdown(r: ChannelAnalysisReport): string {
  const lines: string[] = [
    `# Phân tích Kênh: ${r.channel.name} (${r.channel.handle || r.channel.url})`,
    `- Ngày phân tích: ${new Date(r.createdAt).toLocaleString('vi-VN')}`,
    `- Nguồn dữ liệu: ${r.dataSources.join(', ')}`,
    sampleNote(r),
    `- Subscribers: ${r.channel.subscriberText} | Định dạng: ${r.metrics.dominantFormat} (${r.metrics.shortsRatioPct}% Shorts)`,
    `- Trung bình view: ${fmtNum(r.metrics.avgViews)} | Trung vị: ${fmtNum(r.metrics.medianViews)} | Cao nhất: ${fmtNum(r.metrics.maxViews)}`,
    `- Ngách: ${r.metrics.detectedNiche}`,
    '',
    '## 1. Style DNA & Đối chiếu kho 132 style doorlessai/explainer-video',
    `- Chất liệu hình ảnh: ${r.styleDna.visualMedium}`,
    `- Nhịp cắt cảnh: ${r.styleDna.recommendedCutCadence}`,
    `- Ánh sáng: ${r.styleDna.lightingMood}`,
    `- Chữ & phụ đề: ${r.styleDna.typographyStyle}`,
    `- Bảng màu: ${r.styleDna.palette.join(', ')}`,
    ...r.styleDna.matchedExplainerStyles.map(
      (s) => `- **${s.titleEn}** (\`${s.id}\`, khớp ${s.matchScore}% · BGM: \`${s.bgm}\`): ${s.matchReasons.join('; ')}`,
    ),
    '',
    '## 2. Kịch bản, Hook 0–3.5s & Cấu trúc 5 Hồi',
    `- Góc nhìn kể chuyện: ${r.scriptDna.pov}`,
    `- Tốc độ thoại ước lượng ${speechRate(r)} | Độ dài tiêu đề TB ${r.scriptDna.avgTitleWords} từ`,
    ...r.scriptDna.dominantHookFormulas.map((h) => `- ${h.name} (${h.pct}%): ${h.formula}`),
    '',
    '### Cấu trúc 5 Hồi',
    ...r.scriptDna.fiveActBlueprint.map((a) => `- **${a.act} (${a.window})**: ${a.goal} — *${a.channelTechnique}*`),
    '',
    '## 3. Âm thanh & Foley',
    `- BGM đề xuất: \`${r.audioDna.recommendedBgmBed}\` | ${r.audioDna.lufsTarget} | Ducking: ${r.audioDna.duckingDb}`,
    ...r.audioDna.recommendedFoley.map((f) => `- \`${f.cue}\` (${f.gain}): ${f.when}`),
    '',
    '## 4. Top Video Bùng Nổ (Outliers)',
    ...r.topOutliers.map((v, i) => `${i + 1}. **${v.title}** — ${v.viewText} (${v.outlierScore == null ? '—' : v.outlierScore + '× trung vị'}) · Hook: ${v.hookType}`),
    '',
    '## 5. Prompt chuẩn doorlessai/explainer-video',
    '```text',
    r.contentStrategy.explainerPrompt,
    '```',
  ];
  return lines.join('\n');
}

type SectionTab = 'overview' | 'style' | 'script' | 'audio' | 'strategy' | 'videos';

const EXAMPLES = ['@rotoichoi', '@Vox', '@fern-tv', '@kurzgesagt'];

export default function ChannelAnalyzerPage() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [styleCount, setStyleCount] = useState(132);
  const [history, setHistory] = useState<ChannelAnalysisReport[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [subTab, setSubTab] = useState<SectionTab>('overview');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pushingIdx, setPushingIdx] = useState<number | null>(null);

  useEffect(() => {
    void fetch('/api/channel-analyzer/history', {cache: 'no-store'})
      .then((r) => r.json())
      .then((data) => {
        if (typeof data.styleCount === 'number') setStyleCount(data.styleCount);
        if (Array.isArray(data.items)) {
          setHistory(data.items);
          if (data.items.length > 0) setSelectedId((prev) => prev || data.items[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const active = useMemo(
    () => history.find((h) => h.id === selectedId) || history[0] || null,
    [history, selectedId],
  );
  const compareTarget = useMemo(
    () => history.find((h) => h.id === compareId && h.id !== active?.id) || history.find((h) => h.id !== active?.id) || null,
    [history, compareId, active?.id],
  );

  async function runAnalyze(raw?: string) {
    const query = (raw ?? input).trim();
    if (!query) {
      setError('Dán ít nhất 1 link kênh YouTube, @handle hoặc link video.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/channel-analyzer/analyze', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url: query}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không phân tích được kênh.');
      if (Array.isArray(data.history)) setHistory(data.history);
      if (Array.isArray(data.reports) && data.reports.length > 0) {
        setSelectedId(data.reports[0].id);
        if (data.reports.length >= 2) {
          setCompareId(data.reports[1].id);
          setCompareMode(true);
        } else {
          setCompareMode(false);
        }
        setSubTab('overview');
        setNotice(
          `Đã phân tích xong ${data.reports.length} kênh${
            data.errors?.length ? ` (${data.errors.length} link lỗi)` : ''
          }.`,
        );
      }
      if (raw) setInput(raw);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  async function deleteReport(id: string) {
    try {
      const res = await fetch(`/api/channel-analyzer/history/${encodeURIComponent(id)}`, {method: 'DELETE'});
      const data = await res.json();
      if (Array.isArray(data.items)) {
        setHistory(data.items);
        if (selectedId === id) setSelectedId(data.items[0]?.id || null);
      }
    } catch {
      /* ignore */
    }
  }

  function copyText(key: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
  }

  function downloadMarkdown(r: ChannelAnalysisReport) {
    const blob = new Blob([reportToMarkdown(r)], {type: 'text/markdown;charset=utf-8'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `phan-tich-${(r.channel.handle || r.channel.name).replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function pushIdeaToStudio(ideaIdx: number) {
    if (!active) return;
    const idea = active.contentStrategy.actionableIdeas[ideaIdx];
    if (!idea) return;
    setPushingIdx(ideaIdx);
    setError('');
    try {
      const res = await fetch('/api/pipeline/draft', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          topic: idea.title,
          detailedScript: idea.draftScript,
          genre: idea.robloxGenre,
          targetSeconds: 45,
          createCopy: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không tạo được dự án trong Studio.');
      navigate({tab: 'studio', project: data.slug});
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPushingIdx(null);
    }
  }

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-full px-3 py-1 mb-2">
            <Radar size={14} /> Chuẩn hóa theo skill doorlessai/explainer-video · {styleCount} mẫu phong cách
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Phân tích Kênh &amp; Kịch bản YouTube</h1>
          <p className="text-sm text-slate-400 mt-1">
            Quét tối đa 30 video công khai mỗi kênh. Gợi ý về hình ảnh, âm thanh và nhịp dựng dựa trên thông tin kênh, tiêu đề và phụ đề có sẵn.
          </p>
        </div>
        {history.length >= 2 && (
          <button
            className="rf-action"
            onClick={() => setCompareMode((v) => !v)}
          >
            <Columns2 size={16} /> {compareMode ? 'Thoát so sánh' : 'So sánh 2 kênh'}
          </button>
        )}
      </div>

      {/* Input Panel */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 space-y-3">
        <label className="block text-sm font-medium text-slate-200">
          Nhập link kênh YouTube, @handle hoặc link video/Shorts (mỗi dòng 1 link nếu muốn phân tích nhiều kênh)
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void runAnalyze();
              }
            }}
            placeholder="VD: https://www.youtube.com/@rotoichoi&#10;hoặc @Vox, https://www.youtube.com/channel/UC..."
            className="flex-1 rounded-xl bg-slate-950/90 border border-slate-700/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => void runAnalyze()}
            className="rf-primary sm:self-stretch sm:px-6 justify-center disabled:opacity-60"
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : <ScanSearch size={18} />}
            {loading ? 'Đang quét & giải mã…' : 'Phân tích toàn diện'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span>Thử nhanh:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              disabled={loading}
              onClick={() => void runAnalyze(ex)}
              className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/70 transition"
            >
              {ex}
            </button>
          ))}
        </div>

        {error && <p className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">{error}</p>}
        {notice && <p className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">{notice}</p>}
      </div>

      {/* Main Grid: History Sidebar + Analysis Report */}
      <div className="grid grid-cols-1 xl:grid-cols-[270px_1fr] gap-5 items-start">
        {/* Saved History */}
        <aside className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400 font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <History size={14} /> Kênh đã phân tích ({history.length})
            </span>
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              Chưa có dữ liệu. Hãy dán link kênh YouTube phía trên để bắt đầu giải mã phong cách và kịch bản.
            </p>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {history.map((item) => {
                const isSel = item.id === active?.id;
                const isCmp = compareMode && item.id === compareTarget?.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-2.5 transition cursor-pointer ${
                      isSel
                        ? 'border-emerald-400/70 bg-emerald-500/10'
                        : isCmp
                          ? 'border-sky-400/70 bg-sky-500/10'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    }`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="flex items-center gap-2.5">
                      {item.channel.avatarUrl ? (
                        <img src={item.channel.avatarUrl} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold">
                          {item.channel.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">{item.channel.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {item.channel.subscriberText} · {item.metrics.dominantAspect}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Xóa phân tích"
                        onClick={(e) => {
                          e.stopPropagation();
                          void deleteReport(item.id);
                        }}
                        className="text-slate-500 hover:text-rose-300 p-1"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    {compareMode && !isSel && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCompareId(item.id);
                        }}
                        className="mt-2 w-full text-[11px] py-1 rounded bg-sky-500/15 text-sky-200 hover:bg-sky-500/25"
                      >
                        {isCmp ? 'Đang so sánh' : 'Chọn làm kênh B'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Report Content */}
        {!active ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-10 text-center space-y-2">
            <ScanSearch size={34} className="mx-auto text-emerald-400/70" />
            <h2 className="text-lg font-semibold text-slate-200">Sẵn sàng giải mã mọi kênh YouTube</h2>
            <p className="text-sm text-slate-400 max-w-xl mx-auto">
              Công cụ tự động thu thập metadata, video mới/Shorts, trích phụ đề mở đầu (khi công khai), đối chiếu với <strong>{styleCount} phong cách của doorlessai/explainer-video</strong>, phân tích công thức Hook 0–3.5s, cấu trúc 5 hồi, âm thanh -14 LUFS và đề xuất ý tưởng đẩy thẳng sang Production Studio.
            </p>
          </div>
        ) : compareMode && compareTarget ? (
          /* Side-by-Side Comparison View */
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Columns2 size={18} className="text-sky-400" /> So sánh trực diện 2 kênh
              </h2>
              <button className="rf-action" onClick={() => setCompareMode(false)}>
                Xem chi tiết 1 kênh
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[active, compareTarget].map((r, idx) => (
                <div key={r.id} className={`rounded-xl border p-4 space-y-3 ${idx === 0 ? 'border-emerald-500/40 bg-emerald-950/15' : 'border-sky-500/40 bg-sky-950/15'}`}>
                  <div className="flex items-center gap-3">
                    {r.channel.avatarUrl && <img src={r.channel.avatarUrl} alt="" className="w-12 h-12 rounded-full" />}
                    <div>
                      <div className="font-semibold text-base">{r.channel.name}</div>
                      <div className="text-xs text-slate-400">{r.channel.handle || r.channel.url} · {r.channel.subscriberText}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-slate-950/70 p-2.5"><span className="text-slate-400 block">Định dạng</span><strong>{r.metrics.dominantFormat}</strong></div>
                    <div className="rounded-lg bg-slate-950/70 p-2.5"><span className="text-slate-400 block">View trung bình</span><strong>{fmtNum(r.metrics.avgViews)}</strong></div>
                    <div className="rounded-lg bg-slate-950/70 p-2.5"><span className="text-slate-400 block">View cao nhất</span><strong>{fmtNum(r.metrics.maxViews)}</strong></div>
                    <div className="rounded-lg bg-slate-950/70 p-2.5"><span className="text-slate-400 block">Tốc độ thoại</span><strong>{speechRate(r)}</strong></div>
                  </div>
                  <div className="text-xs space-y-1.5">
                    <div><span className="text-slate-400">Ngách:</span> <span className="text-slate-100">{r.metrics.detectedNiche}</span></div>
                    <div><span className="text-slate-400">Hook chủ đạo:</span> <span className="text-emerald-300">{r.scriptDna.dominantHookFormulas[0]?.name}</span></div>
                    <div><span className="text-slate-400">Style khớp nhất:</span> <span className="text-sky-300">{r.styleDna.matchedExplainerStyles[0]?.titleEn} ({r.styleDna.matchedExplainerStyles[0]?.matchScore}%)</span></div>
                    <div><span className="text-slate-400">BGM chuẩn:</span> <code className="text-amber-300">{r.audioDna.recommendedBgmBed}</code></div>
                    <div className="flex items-center gap-1.5 pt-1">
                      {r.styleDna.palette.map((c) => (
                        <span key={c} title={c} className="w-5 h-5 rounded border border-white/15" style={{backgroundColor: c}} />
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Single-Channel Deep Report */
          <div className="space-y-4 min-w-0">
            {/* Channel Hero Card */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {active.channel.avatarUrl && (
                    <img src={active.channel.avatarUrl} alt="" className="w-14 h-14 rounded-2xl object-cover border border-slate-700 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-bold truncate">{active.channel.name}</h2>
                      {active.channel.handle && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">{active.channel.handle}</span>
                      )}
                      <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {active.metrics.dominantFormat}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {active.channel.subscriberText} · {active.metrics.detectedNiche} · Ngôn ngữ: {active.metrics.detectedLanguage.toUpperCase()}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="rf-action" disabled={loading} onClick={() => void runAnalyze(active.channel.url)}>Phân tích lại</button>
                  <a href={active.channel.url} target="_blank" rel="noreferrer" className="rf-action">
                    <ExternalLink size={15} /> Mở kênh
                  </a>
                  <button
                    type="button"
                    className="rf-action"
                    onClick={() => copyText('md', reportToMarkdown(active))}
                  >
                    {copiedKey === 'md' ? <Check size={15} /> : <Copy size={15} />}
                    {copiedKey === 'md' ? 'Đã chép' : 'Chép báo cáo'}
                  </button>
                  <button type="button" className="rf-action" onClick={() => downloadMarkdown(active)}>
                    <Download size={15} /> Xuất .md
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-400">
                {new Date(active.createdAt).toLocaleString('vi-VN')} · {sampleNote(active)}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {[
                  ['Mẫu video quét', `${active.metrics.sampleCount} video`],
                  ['Tỷ lệ Shorts', `${active.metrics.shortsRatioPct}% (${active.metrics.shortsCount})`],
                  ['View trung bình', fmtNum(active.metrics.avgViews)],
                  ['View trung vị', fmtNum(active.metrics.medianViews)],
                  ['Đỉnh cao nhất', fmtNum(active.metrics.maxViews)],
                  ['Thời lượng TB', active.metrics.durationSampleCount == null ? '—' : fmtDur(active.metrics.avgDurationSec)],
                ].map(([lbl, val]) => (
                  <div key={lbl} className="rounded-xl bg-slate-950/75 border border-slate-800/80 px-3 py-2.5">
                    <div className="text-[11px] text-slate-400">{lbl}</div>
                    <div className="text-base font-bold text-slate-100 mt-0.5">{val}</div>
                  </div>
                ))}
              </div>

              {/* Sub-navigation tabs */}
              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800/80">
                {(
                  [
                    ['overview', 'Tổng quan & Viral', TrendingUp],
                    ['style', 'Phong cách & 132 Style', Palette],
                    ['script', 'Kịch bản & Hook', FileText],
                    ['audio', 'Âm thanh & Nhịp', AudioLines],
                    ['strategy', 'Ý tưởng & Đẩy Studio', Sparkles],
                    ['videos', `Video đã quét (${active.videos.length})`, BarChart3],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSubTab(id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                      subTab === id
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon size={14} /> {label}
                  </button>
                ))}
              </div>
            </div>

            {/* TAB 1: OVERVIEW & OUTLIERS */}
            {subTab === 'overview' && (
              <div className="space-y-4">
                {active.channel.description && (
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-sm text-slate-300">
                    <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-1.5">Mô tả kênh</div>
                    <p className="whitespace-pre-line">{active.channel.description}</p>
                    <div className="text-[11px] text-slate-500 mt-2">
                      Nguồn trích xuất: {active.dataSources.join(' · ')}
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                  <h3 className="text-sm font-semibold flex items-center gap-2 text-amber-300">
                    <Flame size={16} /> Top Video Bùng Nổ Nhất (Outlier Score)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {active.topOutliers.map((v) => (
                      <a
                        key={v.videoId}
                        href={v.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 hover:border-emerald-500/50 transition"
                      >
                        <img src={v.thumbnail} alt="" className="w-28 h-20 rounded-lg object-cover shrink-0 bg-slate-900" />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-sm font-medium line-clamp-2 text-slate-100">{v.title}</div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="text-emerald-300 font-semibold">{fmtNum(v.views)} views</span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-semibold">
                              {v.outlierScore == null ? '—' : v.outlierScore + '× trung vị'}
                            </span>
                            <span className="text-slate-400">{v.durationText}</span>
                          </div>
                          <div className="text-[11px] text-sky-300 truncate">Hook: {v.hookType}</div>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: STYLE DNA & EXPLAINER-VIDEO MATCHES */}
            {subTab === 'style' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-emerald-300">DNA Hình ảnh &amp; Dựng phim</h3>
                    <div className="space-y-2.5 text-sm">
                      <div><span className="text-slate-400 text-xs block">Chất liệu hình ảnh</span>{active.styleDna.visualMedium}</div>
                      <div><span className="text-slate-400 text-xs block">Nhịp cắt cảnh đề xuất</span>{active.styleDna.recommendedCutCadence}</div>
                      <div><span className="text-slate-400 text-xs block">Ánh sáng &amp; Bầu không khí</span>{active.styleDna.lightingMood}</div>
                      <div><span className="text-slate-400 text-xs block">Kiểu chữ &amp; Phụ đề</span>{active.styleDna.typographyStyle}</div>
                      <div>
                        <span className="text-slate-400 text-xs block mb-1">Ngữ pháp máy quay</span>
                        <ul className="list-disc pl-5 space-y-1 text-slate-300 text-xs">
                          {active.styleDna.cameraGrammar.map((g, i) => <li key={i}>{g}</li>)}
                        </ul>
                      </div>
                      <div>
                        <span className="text-slate-400 text-xs block mb-1.5">Bảng màu khuyến nghị</span>
                        <div className="flex flex-wrap gap-2">
                          {active.styleDna.palette.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => copyText(hex, hex)}
                              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                            >
                              <span className="w-4 h-4 rounded" style={{backgroundColor: hex}} />
                              <code>{copiedKey === hex ? 'Đã chép' : hex}</code>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Director Playbook 95-Point Standard Audit */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-sky-300 flex items-center gap-2">
                      <Layers size={16} /> Chấm điểm theo Director Playbook (doorlessai)
                    </h3>
                    <div className="space-y-3">
                      {active.styleDna.directorPlaybookAudit.map((item) => (
                        <div key={item.criterion} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-slate-200">{item.criterion}</span>
                            <span className="text-emerald-300 font-bold">{item.score}/100</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div className="h-full bg-emerald-400 rounded-full" style={{width: `${item.score}%`}} />
                          </div>
                          <p className="text-xs text-slate-400">{item.assessment}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Top 4 Matched explainer-video templates */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-amber-300">
                    Top 4 mẫu phong cách khớp nhất trong kho {styleCount} style của doorlessai/explainer-video
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {active.styleDna.matchedExplainerStyles.map((st) => (
                      <div key={st.id} className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-sm text-slate-100">{st.titleEn}</div>
                            <div className="text-[11px] text-slate-400">
                              <code>{st.id}</code> · {st.stationTitleEn}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            {st.matchScore}% khớp
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {st.palette.map((hex) => (
                            <span key={hex} title={hex} className="w-5 h-5 rounded border border-white/15" style={{backgroundColor: hex}} />
                          ))}
                          <span className="ml-auto text-[11px] text-amber-300">BGM: {st.bgm}</span>
                        </div>
                        <ul className="text-xs text-slate-300 space-y-0.5 list-disc pl-4">
                          {st.matchReasons.map((r, i) => <li key={i}>{r}</li>)}
                        </ul>
                        {st.tech.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {st.tech.map((t, i) => (
                              <span key={i} className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">{t}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: SCRIPT, HOOK & RETENTION */}
            {subTab === 'script' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    ['Tốc độ thoại', speechRate(active)],
                    ['Độ dài tiêu đề TB', `${active.scriptDna.avgTitleWords} từ`],
                    ['Tiêu đề câu hỏi', `${active.scriptDna.questionTitlePct}%`],
                    ['Tiêu đề có con số', `${active.scriptDna.numberTitlePct}%`],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                      <div className="text-xs text-slate-400">{k}</div>
                      <div className="text-lg font-bold text-emerald-300 mt-0.5">{v}</div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Hook formulas */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-emerald-300">Phân bổ Công thức Hook 0–3.5s</h3>
                    <div className="space-y-2.5">
                      {active.scriptDna.dominantHookFormulas.map((h) => (
                        <div key={h.name} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-slate-200">{h.name}</span>
                            <span className="text-slate-400">{h.count} video ({h.pct}%)</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div className="h-full bg-sky-400 rounded-full" style={{width: `${h.pct}%`}} />
                          </div>
                          <p className="text-[11px] text-slate-400">{h.formula}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Opening Hooks + Power words */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-amber-300">
                      Trích đoạn Mở đầu 0–10s ({active.metrics.transcriptSampledCount > 0 ? 'Trích từ phụ đề thật' : 'Suy luận từ tiêu đề'})
                    </h3>
                    <div className="space-y-2.5">
                      {active.scriptDna.openingHookSamples.map((s, i) => (
                        <div key={i} className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1">
                          <div className="text-xs font-semibold text-slate-200">{s.videoTitle}</div>
                          <p className="text-xs text-emerald-200/90 italic">“{s.openingLines}”</p>
                        </div>
                      ))}
                    </div>
                    {active.scriptDna.powerWords.length > 0 && (
                      <div>
                        <div className="text-xs text-slate-400 mb-1.5">Từ khóa quyền lực lặp nhiều nhất</div>
                        <div className="flex flex-wrap gap-1.5">
                          {active.scriptDna.powerWords.map((pw) => (
                            <span key={pw.word} className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-slate-200 border border-slate-700">
                              {pw.word} <span className="text-emerald-300 font-semibold">×{pw.count}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {active.scriptDna.recurringSeries.length > 0 && (
                      <div className="text-xs text-slate-300">
                        <span className="text-slate-400">Series lặp lại: </span>
                        {active.scriptDna.recurringSeries.join(' · ')}
                      </div>
                    )}
                  </div>
                </div>

                {/* 5-Act Blueprint */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-sky-300">Sơ đồ Cấu trúc Kịch bản 5 Hồi ({active.scriptDna.pov})</h3>
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
                    {active.scriptDna.fiveActBlueprint.map((act) => (
                      <div key={act.act} className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1.5">
                        <div className="text-xs font-bold text-emerald-300">{act.act}</div>
                        <div className="text-[11px] font-mono text-amber-300">{act.window}</div>
                        <p className="text-xs text-slate-200">{act.goal}</p>
                        <p className="text-[11px] text-slate-400">{act.channelTechnique}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: AUDIO & PACING */}
            {subTab === 'audio' && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                    <div className="text-xs text-slate-400">Nhạc nền đề xuất (explainer-video)</div>
                    <div className="text-base font-bold text-amber-300 mt-1"><code>{active.audioDna.recommendedBgmBed}</code></div>
                  </div>
                  <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                    <div className="text-xs text-slate-400">Chuẩn Master</div>
                    <div className="text-base font-bold text-emerald-300 mt-1">{active.audioDna.lufsTarget}</div>
                  </div>
                  <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                    <div className="text-xs text-slate-400">Tự động hạ nhạc (Ducking)</div>
                    <div className="text-base font-bold text-sky-300 mt-1">{active.audioDna.duckingDb}</div>
                  </div>
                </div>
                <p className="text-sm text-slate-300">{active.audioDna.pacingStyle}</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3">Hiệu ứng Foley</th>
                        <th className="py-2 pr-3">Thời điểm kích hoạt</th>
                        <th className="py-2">Mức Gain</th>
                      </tr>
                    </thead>
                    <tbody>
                      {active.audioDna.recommendedFoley.map((f, i) => (
                        <tr key={i} className="border-b border-slate-800/50">
                          <td className="py-2.5 pr-3 font-mono text-emerald-300">{f.cue}</td>
                          <td className="py-2.5 pr-3 text-slate-200">{f.when}</td>
                          <td className="py-2.5 text-amber-300">{f.gain}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 5: STRATEGY, IDEAS & ONE-CLICK STUDIO */}
            {subTab === 'strategy' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5">
                    <h3 className="text-sm font-semibold text-emerald-300">Điểm mạnh cốt lõi</h3>
                    <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-200">
                      {active.contentStrategy.strengths.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                    <h3 className="text-sm font-semibold text-amber-300 pt-2">Khoảng trống &amp; Cơ hội vượt kênh</h3>
                    <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-300">
                      {active.contentStrategy.gapsAndOpportunities.map((g, i) => <li key={i}>{g}</li>)}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-sky-300">Trụ cột nội dung hút view nhất</h3>
                    {active.contentStrategy.pillars.length === 0 ? (
                      <p className="text-xs text-slate-400">Chưa đủ cụm từ khóa lặp lại.</p>
                    ) : (
                      <div className="space-y-2">
                        {active.contentStrategy.pillars.map((p) => (
                          <div key={p.topic} className="flex items-center justify-between text-xs rounded-lg bg-slate-950/75 px-3 py-2 border border-slate-800">
                            <span className="font-semibold text-slate-100">{p.topic}</span>
                            <span className="text-slate-400">{p.videoCount} video · TB <strong className="text-emerald-300">{fmtNum(p.avgViews)}</strong> views</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="pt-2 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-300">Prompt dựng nhanh chuẩn explainer-video</span>
                        <button
                          type="button"
                          className="rf-action text-xs"
                          onClick={() => copyText('prompt', active.contentStrategy.explainerPrompt)}
                        >
                          {copiedKey === 'prompt' ? <Check size={13} /> : <Copy size={13} />}
                          {copiedKey === 'prompt' ? 'Đã chép' : 'Chép prompt'}
                        </button>
                      </div>
                      <pre className="text-[11px] text-emerald-200 bg-slate-950 border border-slate-800 rounded-xl p-3 whitespace-pre-wrap">
                        {active.contentStrategy.explainerPrompt}
                      </pre>
                    </div>
                  </div>
                </div>

                {/* 3 Ready-to-Produce Ideas */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-emerald-300 flex items-center gap-2">
                    <Sparkles size={16} /> 3 Ý tưởng kịch bản nhân bản DNA kênh này (đẩy 1 chạm sang Studio)
                  </h3>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    {active.contentStrategy.actionableIdeas.map((idea, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300">{idea.aspect}</span>
                            <code className="text-slate-400">{idea.recommendedStyleId}</code>
                          </div>
                          <div className="font-semibold text-sm text-slate-100">{idea.title}</div>
                          <p className="text-xs text-slate-300"><strong className="text-emerald-300">Hook 0–3s:</strong> {idea.hook0to3s}</p>
                          <p className="text-xs text-slate-400"><strong className="text-amber-300">Twist:</strong> {idea.twist}</p>
                        </div>
                        <button
                          type="button"
                          disabled={pushingIdx !== null}
                          onClick={() => void pushIdeaToStudio(idx)}
                          className="rf-primary w-full justify-center text-xs py-2"
                        >
                          {pushingIdx === idx ? <Loader2 size={15} className="animate-spin" /> : <Clapperboard size={15} />}
                          Đẩy sang Production Studio
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 6: ALL SAMPLED VIDEOS */}
            {subTab === 'videos' && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-3">Video</th>
                      <th className="py-2 pr-3">Loại</th>
                      <th className="py-2 pr-3">Lượt xem</th>
                      <th className="py-2 pr-3">Outlier</th>
                      <th className="py-2">Công thức Hook</th>
                    </tr>
                  </thead>
                  <tbody>
                    {active.videos.map((v) => (
                      <tr key={v.videoId} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                        <td className="py-2 pr-3 max-w-md">
                          <a href={v.url} target="_blank" rel="noreferrer" className="text-slate-100 hover:text-emerald-300 font-medium line-clamp-1">
                            {v.title}
                          </a>
                        </td>
                        <td className="py-2 pr-3 text-slate-400">{v.isShort ? 'Shorts' : 'Video'} · {active.metrics.durationSampleCount == null ? '—' : fmtDur(v.durationSec)}</td>
                        <td className="py-2 pr-3 font-semibold text-emerald-300">{fmtNum(v.views)}</td>
                        <td className="py-2 pr-3 text-amber-300">{v.outlierScore == null ? '—' : v.outlierScore + '×'}</td>
                        <td className="py-2 text-sky-300">{v.hookType}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

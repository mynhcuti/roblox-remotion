import React, {useMemo, useState} from 'react';
import {Activity, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Sparkles} from 'lucide-react';
import type {StoryFile} from '../types';
import type {Timing} from '../utils/timing';
import {analyzeStoryArc} from '../utils/storyArcCheck';

interface Props {
  story: StoryFile | null;
  timing: Timing;
  onBeat: (index: number) => void;
  onShot: (index: number) => void;
}

export const StoryArcCard: React.FC<Props> = ({story, timing, onBeat, onShot}) => {
  const report = useMemo(() => analyzeStoryArc(story, timing), [story, timing]);
  const [expanded, setExpanded] = useState(true);

  if (!report) return null;

  const gradeBadge =
    report.grade === 'good'
      ? {text: `Nhịp tốt · ${report.score}/100`, cls: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40'}
      : report.grade === 'tweak'
        ? {text: `Nên chỉnh nhẹ · ${report.score}/100`, cls: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/40'}
        : {text: `Cần thêm cao trào · ${report.score}/100`, cls: 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/40'};

  // Build SVG coordinates (viewBox 420 x 92)
  const W = 420;
  const H = 92;
  const padX = 12;
  const padY = 10;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;
  const totalSec = Math.max(1, report.estDurationSec);

  const toX = (sec: number) => padX + (sec / totalSec) * innerW;
  const toTensionY = (t: number) => padY + (1 - t) * innerH;
  const toFortuneY = (f: number) => padY + (0.5 - f * 0.42) * innerH;

  const tensionCoords = report.points.map((p) => `${toX(p.midSec).toFixed(1)},${toTensionY(p.tension).toFixed(1)}`);
  const fortuneCoords = report.points.map((p) => `${toX(p.midSec).toFixed(1)},${toFortuneY(p.fortune).toFixed(1)}`);

  const tensionArea =
    report.points.length > 0
      ? `M ${toX(report.points[0].midSec).toFixed(1)},${(H - padY).toFixed(1)} L ${tensionCoords.join(' L ')} L ${toX(report.points[report.points.length - 1].midSec).toFixed(1)},${(H - padY).toFixed(1)} Z`
      : '';

  return (
    <div
      data-testid="story-arc-card"
      className="rounded-lg bg-[#0F172A] border border-[#334155] p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="cursor-pointer flex flex-wrap items-center gap-2 text-left"
          aria-expanded={expanded}
        >
          <Activity className="w-4 h-4 text-[#38BDF8]" />
          <span className="text-xs font-semibold text-[#F8FAFC]">Chấm nhịp kịch bản (Story Arc Check)</span>
          <span
            data-testid="story-arc-badge"
            className={`text-[11px] font-mono-num px-2 py-0.5 rounded border ${gradeBadge.cls}`}
          >
            {gradeBadge.text}
          </span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5 text-[#64748B]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-[#94A3B8]">
          <span>{timing.measured ? '' : '~'}{report.estDurationSec}s</span>
          <span>·</span>
          <span>{report.turnCount} cú ngoặt</span>
          <span>·</span>
          <span>Đỉnh {report.peakPct}%</span>
          {report.samePlacePct !== null && (
            <>
              <span>·</span>
              <span>Cùng nơi {report.samePlacePct}%</span>
            </>
          )}
        </div>
      </div>

      {expanded && (
        <div className="space-y-3 pt-1">
          {/* SVG Tension & Fortune Arc Sparkline */}
          <div className="rounded-md bg-[#111827] border border-[#1E293B] p-2">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-24 overflow-visible"
              role="img"
              aria-label="Biểu đồ đường căng thẳng và tình thế nhân vật theo thời gian"
            >
              <defs>
                <linearGradient id="storyArcTensionGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#F43F5E" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal baseline grid */}
              <line x1={padX} y1={padY + innerH * 0.5} x2={W - padX} y2={padY + innerH * 0.5} stroke="#1E293B" strokeDasharray="3 3" />
              <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="#1E293B" />

              {/* Attention gap bands (>6.5s flat stretches) */}
              {report.gaps.map((g, idx) => (
                <rect
                  key={idx}
                  x={toX(g.startSec)}
                  y={padY}
                  width={Math.max(4, toX(g.endSec) - toX(g.startSec))}
                  height={innerH}
                  fill="#F59E0B"
                  fillOpacity="0.16"
                  rx="2"
                />
              ))}

              {/* Tension fill + stroke */}
              {tensionArea && <path d={tensionArea} fill="url(#storyArcTensionGrad)" />}
              {tensionCoords.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#F43F5E"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={tensionCoords.join(' ')}
                />
              )}

              {/* Fortune dashed curve */}
              {fortuneCoords.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  strokeLinejoin="round"
                  points={fortuneCoords.join(' ')}
                />
              )}

              {/* Turn marker dots */}
              {report.points.map(
                (p) =>
                  p.isTurn && (
                    <g key={p.beatIndex}>
                      <circle
                        cx={toX(p.midSec)}
                        cy={toTensionY(p.tension)}
                        r="4"
                        fill="#FBBF24"
                        stroke="#0F172A"
                        strokeWidth="1.5"
                      >
                        <title>{`Beat #${p.beatIndex + 1} (${p.scene}) — Cú ngoặt`}</title>
                      </circle>
                    </g>
                  ),
              )}
            </svg>

            <div className="flex flex-wrap items-center justify-between gap-2 mt-1 px-1 text-[10px] text-[#64748B]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-[#F43F5E] inline-block" /> Căng thẳng
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 border-t border-dashed border-[#38BDF8] inline-block" /> Tình thế nhân vật
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#FBBF24] inline-block" /> Cú ngoặt
                </span>
                {report.gaps.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[#FBBF24]">
                    <span className="w-2.5 h-2 bg-[#F59E0B]/30 inline-block rounded-xs" /> Khoảng chùng
                  </span>
                )}
              </div>
              <span>Chỉ gợi ý chỉnh nhịp, không chặn render</span>
            </div>
          </div>

          {/* Advisory notes list */}
          {report.notes.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-[#22C55E] px-1">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Nhịp câu chuyện tốt: có hook rõ, biến cố sớm, cú đảo chiều và không bị khoảng chùng dài.</span>
            </div>
          ) : (
            <div className="space-y-1.5">
              {report.notes.map((n) => (
                <button
                  type="button"
                  onClick={() => n.shotIndex != null ? onShot(n.shotIndex) : onBeat(n.beatIndex ?? 0)}
                  key={n.id}
                  className={`w-full text-left rounded-md border px-2.5 py-2 text-sm flex items-start gap-2 ${
                    n.severity === 'warn'
                      ? 'bg-[#F59E0B]/10 border-[#F59E0B]/35 text-[#FDE68A]'
                      : 'bg-[#1B2336] border-[#334155] text-[#CBD5E1]'
                  }`}
                >
                  {n.severity === 'warn' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24] shrink-0 mt-0.5" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 mt-0.5" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-[#F8FAFC]">{n.label}</span>
                    <span className="text-[#CBD5E1]">{n.detail}</span>
                    <span className="block text-sky-300 mt-1">
                      {n.shotIndex != null ? 'Xem cảnh ' + (n.shotIndex + 1) : 'Xem câu ' + ((n.beatIndex ?? 0) + 1)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

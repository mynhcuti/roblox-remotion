import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';

export interface CaptionCue {
  text: string;
  startFrame: number;
  endFrame: number;
  highlight?: boolean;
  speaker?: string;
}

export interface ShortsHUDProps {
  captions: CaptionCue[];
  /** 'energetic' = snappy spring pop; 'tense' = calm fade; 'viral_red' = Brixy/@rotoichoi ALL-CAPS white + active-word red highlight */
  style?: 'energetic' | 'tense' | 'viral_red';
  /** Vertical placement in percent of viewport height (default 60, prompt can set 68). */
  topPercent?: number;
}

function captionColor(active: CaptionCue, style: 'energetic' | 'tense' | 'viral_red'): string {
  if (style === 'viral_red') return active.highlight ? '#FF1A1A' : '#FFFFFF';
  if (active.highlight) return '#FFE135';
  const sp = (active.speaker || 'narrator').toLowerCase();
  if (sp === 'protagonist') return '#FEF08A';
  if (sp !== 'narrator') return style === 'tense' ? '#FCA5A5' : '#BAE6FD';
  return '#FFFFFF';
}

export const ShortsHUD: React.FC<ShortsHUDProps> = ({captions, style = 'energetic', topPercent = 60}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const active = captions.find((c) => frame >= c.startFrame && frame < c.endFrame);
  if (!active) {
    return null;
  }

  const localFrame = Math.max(0, frame - active.startFrame);
  const totalSpan = Math.max(1, active.endFrame - active.startFrame);
  const words = active.text.trim().split(/\s+/).filter(Boolean);
  const activeWordIdx = Math.min(words.length - 1, Math.floor((localFrame / totalSpan) * words.length));

  const scale =
    style === 'tense'
      ? interpolate(localFrame, [0, 5], [0.97, 1.0], {extrapolateRight: 'clamp'})
      : spring({
          frame: localFrame,
          fps,
          config: {damping: 16, stiffness: 320, mass: 0.4},
          from: 0.9,
          to: 1.0,
        });

  const opacity =
    style === 'tense'
      ? interpolate(localFrame, [0, 5], [0, 1], {extrapolateRight: 'clamp'})
      : 1;

  const fontSize =
    style === 'viral_red'
      ? active.highlight
        ? 90
        : 80
      : style === 'tense'
        ? active.highlight
          ? 76
          : 66
        : active.highlight
          ? 88
          : 76;

  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {/* Positioned at top: 60% inside YouTube Shorts Safe-Zone (clears bottom title/channel bar & right action rail) */}
      <div
        style={{
          position: 'absolute',
          top: `${topPercent}%`,
          left: 0,
          right: 0,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '0 84px 0 48px',
          opacity,
          transform: `scale(${scale})`,
        }}
      >
        <span
          style={{
            fontFamily:
              style === 'viral_red'
                ? '"Impact", "Arial Black", "Segoe UI", sans-serif'
                : '"Inter", "Segoe UI", "Arial Black", sans-serif',
            fontSize,
            fontWeight: 900,
            lineHeight: 1.08,
            textAlign: 'center',
            textTransform: style === 'viral_red' ? 'uppercase' : 'none',
            letterSpacing: style === 'viral_red' ? '0.02em' : '-0.01em',
            color: captionColor(active, style),
            WebkitTextStroke: style === 'tense' ? '13px #000000' : '16px #000000',
            paintOrder: 'stroke fill',
            textShadow: '0 8px 24px rgba(0, 0, 0, 0.85)',
            userSelect: 'none',
          }}
        >
          {style === 'viral_red' && !active.highlight && words.length > 1
            ? words.map((w, idx) => (
                <React.Fragment key={idx}>
                  <span style={{color: idx === activeWordIdx ? '#FF1A1A' : '#FFFFFF'}}>{w}</span>
                  {idx < words.length - 1 ? ' ' : ''}
                </React.Fragment>
              ))
            : active.text}
        </span>
      </div>
    </AbsoluteFill>
  );
};

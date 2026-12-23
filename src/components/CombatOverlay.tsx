import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';

export type ImpactFrameStyle = 'bw' | 'crimson' | 'gold';

export interface CombatImpactEvent {
  style: ImpactFrameStyle;
  /** Seconds relative to current shot start */
  atSec: number;
  /** Duration in seconds (typically 0.12 - 0.30s for anime impact frames!) */
  durationSec?: number;
}

/**
 * Full-screen 2D Anime Combat Overlays modeled directly after @GoodBloxGoodDream/shorts:
 * - 3 high-contrast Impact Frame styles:
 *   1) 'bw'      — High-contrast B&W freeze + criss-cross razor slash beams (z6pf2ued8k8)
 *   2) 'crimson' — Bold crimson horizontal slash band + stark black contrast (zSBMSMJ6Uqg)
 *   3) 'gold'    — Pitch-black / glowing gold burst + thick radial speed lines (_EZC3AD8jdc)
 * - Full-screen animated anime radial speed lines during dashes, charges, and kicks.
 */
export const CombatOverlay: React.FC<{
  impacts?: CombatImpactEvent[];
  speedLines?: boolean;
  speedLinesColor?: string;
  shotStartFrame: number;
}> = ({impacts, speedLines = false, speedLinesColor = '#ffffff', shotStartFrame}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const elapsedSec = (frame - shotStartFrame) / fps;

  const activeImpact = impacts?.find((imp) => {
    const dur = imp.durationSec ?? 0.2;
    return elapsedSec >= imp.atSec && elapsedSec <= imp.atSec + dur;
  });

  const impactProgress = activeImpact
    ? Math.min(1, Math.max(0, (elapsedSec - activeImpact.atSec) / (activeImpact.durationSec ?? 0.2)))
    : 0;

  const spinDeg = (frame * 11) % 360;

  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {/* Animated Anime Radial Speed Lines */}
      {(speedLines || activeImpact) && (
        <svg
          viewBox="0 0 1080 1920"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            opacity: activeImpact ? 0.95 : 0.42,
          }}
        >
          <g transform={`translate(540 960) rotate(${activeImpact ? spinDeg * 0.4 : spinDeg})`}>
            {Array.from({length: 36}, (_, i) => {
              const angle = (i * 10 * Math.PI) / 180;
              const inner = activeImpact ? 190 + (i % 3) * 70 : 380 + (i % 4) * 85;
              const outer = 1350;
              const w = activeImpact ? (i % 2 === 0 ? 18 : 8) : i % 3 === 0 ? 7 : 3;
              const x1 = Math.cos(angle) * inner;
              const y1 = Math.sin(angle) * inner;
              const x2 = Math.cos(angle) * outer;
              const y2 = Math.sin(angle) * outer;
              const strokeCol =
                activeImpact?.style === 'gold'
                  ? i % 2 === 0
                    ? '#fde047'
                    : '#ffffff'
                  : activeImpact?.style === 'crimson'
                    ? '#09090b'
                    : speedLinesColor;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={strokeCol}
                  strokeWidth={w}
                  strokeLinecap="round"
                />
              );
            })}
          </g>
        </svg>
      )}

      {/* Signature High-Contrast Silhouette Impact Frame Flash */}
      {activeImpact && activeImpact.style === 'bw' && (
        <AbsoluteFill
          style={{
            backdropFilter: 'grayscale(100%) contrast(420%) brightness(1.08)',
            backgroundColor: impactProgress < 0.25 ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.18)',
          }}
        >
          <svg viewBox="0 0 1080 1920" style={{width: '100%', height: '100%'}}>
            {/* Criss-cross razor anime slash beams */}
            <line x1="-100" y1="540" x2="1180" y2="1280" stroke="#ffffff" strokeWidth="34" />
            <line x1="1180" y1="620" x2="-100" y2="1360" stroke="#ffffff" strokeWidth="22" />
            <line x1="540" y1="-50" x2="540" y2="1970" stroke="#ffffff" strokeWidth="18" opacity="0.88" />
          </svg>
        </AbsoluteFill>
      )}

      {activeImpact && activeImpact.style === 'crimson' && (
        <AbsoluteFill
          style={{
            backdropFilter: 'grayscale(100%) contrast(460%) brightness(0.75)',
            backgroundColor: 'rgba(185, 28, 28, 0.34)',
          }}
        >
          <svg viewBox="0 0 1080 1920" style={{width: '100%', height: '100%'}}>
            {/* Persona 5 / JJK crimson horizontal clash band + diagonal black slash */}
            <polygon points="0,710 1080,610 1080,1190 0,1290" fill="#dc2626" opacity="0.68" />
            <line x1="-80" y1="1180" x2="1160" y2="720" stroke="#09090b" strokeWidth="44" />
            <line x1="-80" y1="1180" x2="1160" y2="720" stroke="#ffffff" strokeWidth="10" />
          </svg>
        </AbsoluteFill>
      )}

      {activeImpact && activeImpact.style === 'gold' && (
        <AbsoluteFill
          style={{
            backdropFilter: 'grayscale(100%) contrast(480%) brightness(0.82)',
            backgroundColor: impactProgress < 0.3 ? 'rgba(250, 204, 21, 0.42)' : 'rgba(9, 9, 11, 0.35)',
          }}
        >
          <svg viewBox="0 0 1080 1920" style={{width: '100%', height: '100%'}}>
            {/* Sky-splitting golden vertical beam + impact star */}
            <line x1="540" y1="0" x2="540" y2="1920" stroke="#facc15" strokeWidth="48" opacity="0.85" />
            <line x1="540" y1="0" x2="540" y2="1920" stroke="#ffffff" strokeWidth="16" />
            <line x1="-80" y1="960" x2="1160" y2="960" stroke="#fde047" strokeWidth="14" opacity="0.85" />
          </svg>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

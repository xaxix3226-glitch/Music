import { useEffect, useState } from 'react';
import type { SonoraThemeSpec } from '../lib/sonoraThemes';
import { getThemePatternStyle } from '../lib/sonoraThemes';

interface LoadingScreenProps {
  visible: boolean;
  theme: SonoraThemeSpec;
}

const BAR_HEIGHTS = [34, 72, 50, 24, 54, 80, 38];

/**
 * Sonora Loading Screen (Spec Page 3):
 * - Centered 7 vertical bars on theme background
 * - 0 ms: bars are dots
 * - 700 ms: bars rise in turn, 80 ms apart into the soundwave
 * - 1.6 s: bars curve into a soft rounded S and the Sonora wordmark fades in
 * - Lasts strictly while the library loads (capped at 2.3 s; no fake delay).
 */
export function LoadingScreen({ visible, theme }: LoadingScreenProps) {
  const [phase, setPhase] = useState<'dots' | 'wave' | 's_curve'>('dots');

  useEffect(() => {
    if (!visible) return;
    const tWave = window.setTimeout(() => setPhase('wave'), 120);
    const tCurve = window.setTimeout(() => setPhase('s_curve'), 1050);
    return () => {
      window.clearTimeout(tWave);
      window.clearTimeout(tCurve);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="Loading Sonora"
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center px-6"
      style={{
        backgroundColor: theme.background,
        backgroundImage: getThemePatternStyle(theme),
      }}
    >
      <div className="relative flex h-32 w-44 items-center justify-center">
        {/* 7 bars that morph from dots -> soundwave -> soft rounded S */}
        <div
          className="flex items-center justify-center gap-3 transition-all duration-500 ease-out"
          style={{
            opacity: phase === 's_curve' ? 0 : 1,
            transform: phase === 's_curve' ? 'scale(0.88)' : 'scale(1)',
          }}
        >
          {BAR_HEIGHTS.map((h, i) => {
            const delayMs = i * 80;
            const currentH = phase === 'dots' ? 10 : h;
            return (
              <span
                key={i}
                className="w-[10px] rounded-full"
                style={{
                  height: `${currentH}px`,
                  backgroundColor: theme.secondAccent,
                  transition: `height 420ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`,
                  willChange: 'height',
                }}
              />
            );
          })}
        </div>

        {/* Soft rounded S mark fading in as the bars curve together */}
        <svg
          viewBox="0 0 120 120"
          className="absolute h-28 w-28 transition-all duration-500 ease-out"
          style={{
            opacity: phase === 's_curve' ? 1 : 0,
            transform: phase === 's_curve' ? 'scale(1)' : 'scale(0.85)',
          }}
          aria-hidden="true"
        >
          <path
            d="M84 34c-6-12-20-16-34-12-16 4-24 16-20 27 4 11 16 14 31 18 15 4 27 9 29 22 2 14-10 26-28 28-16 2-30-5-36-18"
            fill="none"
            stroke={theme.secondAccent}
            strokeWidth="12"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <h1
        className="mt-6 font-display text-[36px] font-bold tracking-[-0.03em]"
        style={{
          color: theme.text,
          animation: 'sonora-wordmark-in 1600ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
        }}
      >
        Sonora
      </h1>
      <p
        className="mt-1.5 text-[13px]"
        style={{
          color: theme.muted,
          animation: 'sonora-wordmark-in 1750ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
        }}
      >
        Offline music player
      </p>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { getUniqueSongGradient } from '../lib/sonoraThemes';

interface ArtworkStageProps {
  artworkUrl: string | null;
  artworkScale?: string;
  alt: string;
  title: string;
  accentHex: string;
  /** When true, gently scales down to convey resting/paused state */
  pausedScale?: boolean;
  isPlaying?: boolean;
  roundedClass?: string;
  className?: string;
  shadow?: boolean;
}

interface Layer {
  key: string;
  url: string | null;
  scale?: string;
  alt: string;
  failed: boolean;
}

/**
 * Crossfading rounded album artwork stage.
 * Animates strictly compositor properties (opacity, transform) for smooth
 * performance on low-end tablets.
 */
export function ArtworkStage({
  artworkUrl,
  artworkScale,
  alt,
  title,
  accentHex,
  pausedScale = false,
  isPlaying = false,
  roundedClass = 'rounded-[22%]',
  className = '',
  shadow = false,
}: ArtworkStageProps) {
  const [layers, setLayers] = useState<Layer[]>([
    { key: artworkUrl ?? 'empty', url: artworkUrl, scale: artworkScale, alt, failed: false },
  ]);

  useEffect(() => {
    const nextKey = artworkUrl ?? `empty-${title}`;
    setLayers((prev) => {
      const top = prev[prev.length - 1];
      if (top && top.key === nextKey) return prev;
      const kept = prev.slice(-1);
      return [...kept, { key: nextKey, url: artworkUrl, scale: artworkScale, alt, failed: false }];
    });

    const timer = window.setTimeout(() => {
      setLayers((prev) => (prev.length > 1 ? [prev[prev.length - 1]] : prev));
    }, 560);

    return () => window.clearTimeout(timer);
  }, [artworkUrl, artworkScale, alt, title]);

  const markFailed = (key: string) => {
    setLayers((prev) => prev.map((l) => (l.key === key ? { ...l, failed: true } : l)));
  };

  const scaleClass = pausedScale
    ? isPlaying
      ? 'scale-100'
      : 'scale-[0.91]'
    : 'scale-100';

  return (
    <div
      className={`relative aspect-square overflow-hidden bg-[#1b1b1f] ${roundedClass} ${scaleClass} ${
        shadow ? 'shadow-[0_28px_70px_-18px_rgba(0,0,0,0.72)]' : ''
      } ${className}`}
      style={{
        transition: 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
        willChange: 'transform',
      }}
    >
      {layers.map((layer, index) => {
        const isIncoming = index === layers.length - 1;
        return (
          <div
            key={layer.key}
            className="absolute inset-0"
            style={{
              opacity: isIncoming ? 1 : 0,
              transition: 'opacity 500ms cubic-bezier(0.22, 1, 0.36, 1)',
              willChange: 'opacity',
            }}
          >
            {layer.url && !layer.failed ? (
              <img
                src={layer.url}
                alt={layer.alt}
                referrerPolicy="no-referrer"
                onError={() => markFailed(layer.key)}
                className={`h-full w-full object-cover select-none pointer-events-none ${layer.scale ?? 'scale-100'}`}
                draggable={false}
              />
            ) : (
              (() => {
                const grad = getUniqueSongGradient(title);
                return (
                  <div
                    className="relative flex h-full w-full items-center justify-center overflow-hidden"
                    style={{ background: grad.background }}
                  >
                    <div
                      className="pointer-events-none absolute right-[14%] top-[16%] h-[42%] w-[42%] rounded-full"
                      style={{ backgroundColor: grad.orbColor }}
                      aria-hidden="true"
                    />
                  </div>
                );
              })()
            )}
          </div>
        );
      })}
      {/* Subtle inner rim for crisp edge separation on dark charcoal */}
      <div
        className={`pointer-events-none absolute inset-0 ${roundedClass} ring-1 ring-inset ring-white/[0.08]`}
      />
    </div>
  );
}

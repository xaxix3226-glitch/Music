import { useRef, useState } from 'react';
import type { AccentPalette, Track } from '../types/audio';
import { ArtworkStage } from './ArtworkStage';
import { PlayPauseIcon } from './PlayPauseIcon';
import { IconSkipNext } from './Icons';

interface MiniPlayerProps {
  track: Track;
  isPlaying: boolean;
  progress: number; // 0..1
  accent: AccentPalette;
  showRaw: boolean;
  onOpen: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev?: () => void;
}

/**
 * Persistent Mini Player (Sonora Spec Page 4):
 * - Floats above the bottom bar on all browsing screens
 * - Tap opens the full player
 * - Swipe left/right skips next/previous
 * - Minimum 48px touch targets, 28px glass radius, 22% artwork radius
 */
export function MiniPlayer({
  track,
  isPlaying,
  progress,
  accent,
  showRaw,
  onOpen,
  onTogglePlay,
  onNext,
  onPrev,
}: MiniPlayerProps) {
  const clampedProgress = Math.max(0, Math.min(1, progress));
  const displayTitle = showRaw ? track.fileName : track.title;
  const displayArtist = showRaw ? track.rawArtist || '<unknown>' : track.artist;

  const dragStartXRef = useRef<number | null>(null);
  const swipedRef = useRef(false);
  const [dragX, setDragX] = useState(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button[data-mini-ctrl]')) return;
    dragStartXRef.current = e.clientX;
    swipedRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null) return;
    const dx = e.clientX - dragStartXRef.current;
    if (Math.abs(dx) > 10) swipedRef.current = true;
    setDragX(Math.max(-96, Math.min(96, dx)));
  };

  const handlePointerEnd = () => {
    if (dragStartXRef.current === null) return;
    const threshold = 58;
    if (dragX <= -threshold) {
      onNext();
    } else if (dragX >= threshold && onPrev) {
      onPrev();
    }
    dragStartXRef.current = null;
    setDragX(0);
    if (swipedRef.current) {
      window.setTimeout(() => {
        swipedRef.current = false;
      }, 60);
    }
  };

  return (
    <div
      className="fixed inset-x-0 z-30 px-3 sm:px-6 pointer-events-none"
      style={{ bottom: 'calc(76px + max(8px, env(safe-area-inset-bottom)))' }}
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="coda-glass pointer-events-auto relative mx-auto max-w-3xl overflow-hidden rounded-[28px] shadow-[0_16px_44px_-12px_rgba(7,5,18,0.75)] lg:max-w-5xl"
        style={{
          transform: dragX !== 0 ? `translate3d(${dragX}px, 0, 0)` : undefined,
          transition: dragStartXRef.current === null ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
          touchAction: 'pan-y',
          willChange: 'transform',
        }}
      >
        {/* Subtle progress hairline using Aurora second accent fallback */}
        <div className="absolute inset-x-0 top-0 h-[2.5px] bg-white/[0.08]">
          <div
            className="h-full w-full origin-left accent-transition"
            style={{
              backgroundColor: accent.hex || '#62E6CF',
              transform: `scaleX(${clampedProgress})`,
              willChange: 'transform',
            }}
          />
        </div>

        <div className="flex h-[70px] items-center gap-2.5 pl-3 pr-2 sm:pl-3.5 sm:pr-2.5">
          <button
            type="button"
            onClick={() => {
              if (!swipedRef.current) onOpen();
            }}
            className="coda-press flex min-h-[48px] min-w-0 flex-1 items-center gap-3.5 rounded-2xl py-1 pr-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            aria-label={`Open full player for ${track.title} by ${track.artist}. Swipe to skip.`}
          >
            <ArtworkStage
              artworkUrl={track.artworkUrl}
              artworkScale={track.artworkScale}
              alt={`${track.title} cover art`}
              title={track.title}
              accentHex={accent.hex}
              roundedClass="rounded-[22%]"
              className="h-12 w-12 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-[16px] font-medium leading-tight text-[#F3F0FF]">
                {displayTitle}
              </p>
              <p className="mt-0.5 truncate text-[13px] leading-tight text-[#A9A2C8]">
                {displayArtist}
              </p>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              data-mini-ctrl="true"
              onClick={onTogglePlay}
              className="coda-press flex h-12 w-12 items-center justify-center rounded-full text-[#F3F0FF] hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 cursor-pointer"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              <PlayPauseIcon isPlaying={isPlaying} className="h-6 w-6" />
            </button>

            <button
              type="button"
              data-mini-ctrl="true"
              onClick={onNext}
              className="coda-press flex h-12 w-12 items-center justify-center rounded-full text-[#F3F0FF] hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 cursor-pointer"
              aria-label="Next track"
            >
              <IconSkipNext size={24} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

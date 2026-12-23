import { IconArtwork, IconClose } from './Icons';
import type {
  AccentPalette,
  ArtworkCandidate,
  LyricsCandidate,
  Track,
} from '../types/audio';
import { formatTime } from '../lib/metadataCleaner';

export interface LookupProgressState {
  kind: 'artwork' | 'lyrics';
  current: number;
  total: number;
  trackLabel: string;
  found: number;
  skipped: number;
  queuedReview: number;
}

interface LookupProgressOverlayProps {
  state: LookupProgressState | null;
  accent: AccentPalette;
  onCancel: () => void;
}

export function LookupProgressOverlay({
  state,
  accent,
  onCancel,
}: LookupProgressOverlayProps) {
  if (!state) return null;
  const pct = state.total > 0 ? Math.min(100, (state.current / state.total) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-5 backdrop-blur-xs"
      role="status"
      aria-live="polite"
    >
      <div className="w-full max-w-sm rounded-[26px] bg-[#18181d] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.75)] ring-1 ring-white/[0.09]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-[17px] font-semibold text-[#F4F4F6]">
              {state.kind === 'artwork' ? 'Finding artwork' : 'Finding lyrics'}
            </h3>
            <p className="mt-1 truncate text-[13px] text-[#A1A1AA]">{state.trackLabel}</p>
          </div>
          <span className="shrink-0 font-mono text-[12px] tabular-nums text-[#8E8E98]">
            {state.current}/{state.total}
          </span>
        </div>

        <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.1]">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${pct}%`,
              backgroundColor: accent.hex,
            }}
          />
        </div>

        <div className="mt-4 flex items-center gap-2 text-[12.5px] text-[#8E8E98]">
          <span>{state.found} saved</span>
          <span aria-hidden="true">·</span>
          <span>{state.skipped} skipped</span>
          {state.queuedReview > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span style={{ color: accent.hex }}>{state.queuedReview} to choose</span>
            </>
          )}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 rounded-full px-4 text-[13px] font-medium text-[#D4D4D8] hover:bg-white/[0.08] cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

interface ArtworkChooserModalProps {
  track: Track | null;
  candidates: ArtworkCandidate[];
  remainingCount: number;
  accent: AccentPalette;
  onSelect: (candidate: ArtworkCandidate) => void;
  onSkip: () => void;
  onCloseAll: () => void;
}

export function ArtworkChooserModal({
  track,
  candidates,
  remainingCount,
  accent,
  onSelect,
  onSkip,
  onCloseAll,
}: ArtworkChooserModalProps) {
  if (!track) return null;

  return (
    <div
      className="fixed inset-0 z-[72] flex items-end justify-center bg-black/78 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Choose artwork"
      onClick={onSkip}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-t-[26px] bg-[#16161b] shadow-[0_28px_80px_rgba(0,0,0,0.8)] ring-1 ring-white/[0.09] sm:rounded-[26px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-6 py-4">
          <div className="min-w-0">
            <h3 className="font-display text-[17px] font-semibold text-[#F4F4F6]">
              Choose artwork
            </h3>
            <p className="mt-0.5 truncate text-[13px] text-[#9A9AA3]">
              {track.title} · {track.artist}
              {remainingCount > 1 ? ` (${remainingCount} remaining)` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseAll}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#8E8E98] hover:bg-white/[0.08] hover:text-white cursor-pointer"
          >
            <IconClose size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {candidates.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <IconArtwork size={38} className="text-white/25" />
              <p className="mt-3 text-[14px] text-[#A1A1AA]">
                No close artwork matches found on iTunes.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
              {candidates.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => onSelect(cand)}
                  className="group flex flex-col overflow-hidden rounded-2xl bg-white/[0.04] p-2.5 text-left ring-1 ring-white/[0.05] transition-all hover:bg-white/[0.08] hover:ring-white/20 cursor-pointer"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-xl bg-[#202026]">
                    <img
                      src={cand.artworkUrl}
                      alt={`${cand.title} by ${cand.artist}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <p className="mt-2.5 truncate text-[13px] font-medium text-[#F2F2F4]">
                    {cand.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11.5px] text-[#9A9AA3]">
                    {cand.artist}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#71717A]">
                    {cand.album}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.06] px-6 py-3.5">
          {remainingCount > 1 && (
            <button
              type="button"
              onClick={onCloseAll}
              className="mr-auto h-10 rounded-full px-4 text-[13px] font-medium text-[#8E8E98] hover:text-white cursor-pointer"
            >
              Skip rest
            </button>
          )}
          <button
            type="button"
            onClick={onSkip}
            className="h-10 rounded-full px-5 text-[13.5px] font-medium transition-colors cursor-pointer"
            style={{ backgroundColor: accent.softRgba, color: accent.hex }}
          >
            Skip
          </button>
        </div>
      </div>
    </div>
  );
}

interface LyricsChooserModalProps {
  track: Track | null;
  candidates: LyricsCandidate[];
  remainingCount: number;
  accent: AccentPalette;
  onSelect: (candidate: LyricsCandidate) => void;
  onSkip: () => void;
  onCloseAll: () => void;
}

export function LyricsChooserModal({
  track,
  candidates,
  remainingCount,
  accent,
  onSelect,
  onSkip,
  onCloseAll,
}: LyricsChooserModalProps) {
  if (!track) return null;

  return (
    <div
      className="fixed inset-0 z-[72] flex items-end justify-center bg-black/78 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Choose lyrics"
      onClick={onSkip}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[26px] bg-[#16161b] shadow-[0_28px_80px_rgba(0,0,0,0.8)] ring-1 ring-white/[0.09] sm:rounded-[26px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-6 py-4">
          <div className="min-w-0">
            <h3 className="font-display text-[17px] font-semibold text-[#F4F4F6]">
              Choose lyrics
            </h3>
            <p className="mt-0.5 truncate text-[13px] text-[#9A9AA3]">
              {track.title} · {track.artist}
              {remainingCount > 1 ? ` (${remainingCount} remaining)` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseAll}
            aria-label="Close"
            className="coda-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#8E8E98] hover:bg-white/[0.08] hover:text-white cursor-pointer"
          >
            <IconClose size={20} />
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {candidates.length === 0 ? (
            <p className="py-12 text-center text-[14px] text-[#A1A1AA]">
              No matching lyrics found on LRCLIB.
            </p>
          ) : (
            candidates.map((cand) => {
              const snippet = (cand.plainLyrics || cand.syncedLyrics || '')
                .replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/g, '')
                .split(/\r?\n/)
                .filter((l) => l.trim().length > 0)
                .slice(0, 2)
                .join(' / ');
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => onSelect(cand)}
                  className="w-full rounded-2xl bg-white/[0.04] p-4 text-left ring-1 ring-white/[0.05] transition-all hover:bg-white/[0.08] hover:ring-white/20 cursor-pointer"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate font-display text-[14.5px] font-semibold text-[#F4F4F6]">
                      {cand.title}
                    </p>
                    <span className="shrink-0 text-[11.5px] text-[#9A9AA3]">
                      {cand.syncedLyrics ? 'Synced' : 'Plain'}
                      {cand.durationSec > 0 ? ` · ${formatTime(cand.durationSec)}` : ''}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[12.5px] text-[#A1A1AA]">
                    {cand.artist}
                    {cand.album ? ` · ${cand.album}` : ''}
                  </p>
                  {snippet && (
                    <p className="mt-2 truncate text-[12px] text-[#787882]">{snippet}</p>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.06] px-6 py-3.5">
          {remainingCount > 1 && (
            <button
              type="button"
              onClick={onCloseAll}
              className="mr-auto h-10 rounded-full px-4 text-[13px] font-medium text-[#8E8E98] hover:text-white cursor-pointer"
            >
              Skip rest
            </button>
          )}
          <button
            type="button"
            onClick={onSkip}
            className="h-10 rounded-full px-5 text-[13.5px] font-medium transition-colors cursor-pointer"
            style={{ backgroundColor: accent.softRgba, color: accent.hex }}
          >
            Skip
          </button>
        </div>
      </div>
    </div>
  );
}

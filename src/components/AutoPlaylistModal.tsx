import { useEffect, useState } from 'react';
import type { AccentPalette, Track } from '../types/audio';
import { formatTime } from '../lib/metadataCleaner';
import { ArtworkStage } from './ArtworkStage';
import {
  IconArrowLeft,
  IconCheck,
  IconPlay,
  IconShuffle,
} from './Icons';

interface AutoPlaylistPreviewProps {
  open: boolean;
  tracks: Track[];
  accent: AccentPalette;
  showRaw: boolean;
  onShuffleAgain: () => void;
  onPlay: (tracks: Track[]) => void;
  onSave: (name: string, tracks: Track[]) => void;
  onClose: () => void;
}

export function AutoPlaylistPreview({
  open,
  tracks,
  accent,
  showRaw,
  onShuffleAgain,
  onPlay,
  onSave,
  onClose,
}: AutoPlaylistPreviewProps) {
  const [saving, setSaving] = useState(false);
  const [saveName, setSaveName] = useState('');

  useEffect(() => {
    if (!open) return;
    setSaving(false);
    setSaveName(`Auto playlist (${tracks.length})`);
  }, [open, tracks.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (saving) setSaving(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#111113] text-[#F2F2F4]"
      role="dialog"
      aria-modal="true"
      aria-label="Auto playlist preview"
    >
      {/* Subtle top ambient wash */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[260px]"
        style={{
          background: `radial-gradient(ellipse 80% 90% at 50% -20%, rgba(${accent.rgb}, 0.14) 0%, rgba(17,17,19,0) 75%)`,
        }}
        aria-hidden="true"
      />

      {/* Header */}
      <div className="relative z-10 mx-auto w-full max-w-3xl px-4 pt-3 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close auto playlist"
              className="coda-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#D4D4D8] hover:bg-white/[0.08] cursor-pointer"
            >
              <IconArrowLeft size={22} />
            </button>
            <div className="min-w-0">
              <h2 className="truncate font-display text-[19px] font-semibold tracking-[-0.02em] text-[#F4F4F6]">
                Auto playlist
              </h2>
              <p className="truncate text-[12.5px] text-[#9A9AA3] tabular-nums">
                {tracks.length} {tracks.length === 1 ? 'song' : 'songs'} · no repeats
              </p>
            </div>
          </div>
        </div>

        {/* Actions: Shuffle again, Play, Save */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-b border-white/[0.06] pb-3.5">
          <button
            type="button"
            disabled={tracks.length === 0}
            onClick={() => onPlay(tracks)}
            className="coda-press flex h-10 items-center gap-2 rounded-full px-5 text-[13.5px] font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: accent.hex, color: accent.inkHex }}
          >
            <IconPlay size={15} />
            <span>Play</span>
          </button>

          <button
            type="button"
            disabled={tracks.length === 0}
            onClick={onShuffleAgain}
            className="coda-press flex h-10 items-center gap-2 rounded-full bg-white/[0.07] px-4 text-[13.5px] font-medium text-[#F2F2F4] hover:bg-white/[0.12] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <IconShuffle size={16} />
            <span>Shuffle again</span>
          </button>

          <button
            type="button"
            disabled={tracks.length === 0}
            onClick={() => setSaving(true)}
            className="coda-press flex h-10 items-center gap-2 rounded-full bg-white/[0.07] px-4 text-[13.5px] font-medium text-[#F2F2F4] hover:bg-white/[0.12] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <IconCheck size={16} style={{ color: accent.hex }} />
            <span>Save</span>
          </button>
        </div>

        {/* Inline save-name prompt when Save is tapped */}
        {saving && (
          <form
            className="mt-3 flex items-center gap-2 rounded-2xl bg-[#18181d] p-2.5 ring-1 ring-white/[0.08]"
            onSubmit={(e) => {
              e.preventDefault();
              const name = saveName.trim() || `Auto playlist (${tracks.length})`;
              onSave(name, tracks);
            }}
          >
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Playlist name"
              autoFocus
              className="h-10 min-w-0 flex-1 rounded-xl bg-white/[0.06] px-3.5 text-[14.5px] text-white placeholder-[#787882] focus:outline-none focus:ring-1 focus:ring-white/25"
            />
            <button
              type="button"
              onClick={() => setSaving(false)}
              className="coda-press h-10 rounded-full px-3.5 text-[13px] font-medium text-[#A1A1AA] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="coda-press h-10 shrink-0 rounded-full px-4 text-[13.5px] font-semibold cursor-pointer"
              style={{ backgroundColor: accent.hex, color: accent.inkHex }}
            >
              Save
            </button>
          </form>
        )}
      </div>

      {/* Generated song list */}
      <div className="relative z-10 mx-auto min-h-0 w-full max-w-3xl flex-1 overflow-y-auto px-4 pb-10 pt-2 sm:px-6">
        <ul className="divide-y divide-white/[0.045]">
          {tracks.map((track, idx) => {
            const displayTitle = showRaw ? track.fileName : track.title;
            const displayArtist = showRaw ? track.rawArtist || '<unknown>' : track.artist;
            return (
              <li
                key={track.id}
                className="flex items-center gap-3.5 rounded-2xl px-2 py-2.5"
              >
                <span className="w-5 shrink-0 text-right font-mono text-[12px] tabular-nums text-[#7C7C85]">
                  {idx + 1}
                </span>

                <ArtworkStage
                  artworkUrl={track.artworkUrl}
                  artworkScale={track.artworkScale}
                  alt={`${track.title} album art`}
                  title={track.title}
                  accentHex={track.fallbackAccent}
                  roundedClass="rounded-[11px]"
                  className="h-[48px] w-[48px] shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-[15px] font-medium leading-snug tracking-[-0.012em] text-[#ECECEF]">
                    {displayTitle}
                  </p>
                  <p className="mt-0.5 truncate text-[13px] text-[#9A9AA3]">
                    {displayArtist}
                  </p>
                </div>

                <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-[#787882]">
                  {formatTime(track.duration)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

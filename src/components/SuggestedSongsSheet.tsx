import type { AccentPalette, Playlist, Track } from '../types/audio';
import { buildSongWebSearchUrl, findMatchingTrack } from '../lib/gemUtils';
import { IconCheck, IconClose, IconExternalSearch, IconGem } from './Icons';

interface SuggestedSongsSheetProps {
  open: boolean;
  playlist: Playlist | null;
  tracks: Track[];
  accent: AccentPalette;
  onClose: () => void;
}

export function SuggestedSongsSheet({
  open,
  playlist,
  tracks,
  accent,
  onClose,
}: SuggestedSongsSheetProps) {
  if (!open || !playlist) return null;

  const songs = playlist.suggestedSongs ?? [];
  const playlistTrackSet = new Set(playlist.trackIds);

  const rows = songs.map((song) => {
    const match = findMatchingTrack(song, tracks);
    const added = Boolean(match && playlistTrackSet.has(match.id));
    return { song, added };
  });

  const addedCount = rows.filter((r) => r.added).length;

  return (
    <div className="fixed inset-0 z-[74] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-md transition-opacity duration-250"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Suggested songs for ${playlist.name}`}
        className="coda-glass relative z-10 flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[32px] shadow-2xl sm:rounded-[32px]"
        style={{ animation: 'sheet-in 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-white/15" />
        </div>

        <div className="flex items-start justify-between gap-3 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <IconGem size={16} style={{ color: accent.hex }} />
              <h2 className="truncate font-display text-[17px] font-semibold tracking-tight text-white">
                Suggested songs
              </h2>
            </div>
            <p className="mt-0.5 truncate text-[12.5px] text-[#9A9AA3] tabular-nums">
              {playlist.name} · {addedCount} of {songs.length} added
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close suggested songs"
            className="coda-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] hover:text-white cursor-pointer"
          >
            <IconClose size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-6 pb-safe">
          {rows.length === 0 ? (
            <p className="py-12 text-center text-[13.5px] text-[#9A9AA3]">
              No suggested songs saved for this playlist.
            </p>
          ) : (
            <ul className="coda-glass-soft divide-y divide-white/[0.06] rounded-[24px]">
              {rows.map(({ song, added }, idx) => (
                <li
                  key={`${song.artist}-${song.title}-${idx}`}
                  className="flex items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-zinc-100">{song.title}</p>
                    <p className="mt-0.5 truncate text-[12.5px] text-[#8E8E98]">{song.artist}</p>
                  </div>

                  {added ? (
                    <span
                      className="flex shrink-0 items-center gap-1 rounded-full bg-white/[0.07] px-3 py-1.5 text-[12px] font-medium"
                      style={{ color: accent.hex }}
                    >
                      <IconCheck size={14} />
                      Added
                    </span>
                  ) : (
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-[11.5px] text-[#7E7E87]">Missing</span>
                      <a
                        href={buildSongWebSearchUrl(song)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="coda-press flex h-8 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.07] px-3 text-[12px] font-medium text-zinc-100 hover:bg-white/[0.14]"
                      >
                        <IconExternalSearch size={13} />
                        Find
                      </a>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          <p className="mt-3 px-2 text-center text-[11.5px] leading-relaxed text-[#7E7E87]">
            Missing songs are added automatically when they appear on your device. No automatic downloads.
          </p>
        </div>
      </div>
    </div>
  );
}

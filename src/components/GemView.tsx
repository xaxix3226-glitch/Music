import { useState } from 'react';
import type { AccentPalette, GemPlaylist, GemWeekState, Playlist, Track } from '../types/audio';
import { findMatchingTrack } from '../lib/gemUtils';
import { IconCheck, IconChevronDown, IconGem, IconPlus } from './Icons';

interface GemViewProps {
  gemState: GemWeekState | null;
  tracks: Track[];
  playlists: Playlist[];
  accent: AccentPalette;
  onImportPlaylist: (gem: GemPlaylist) => void;
  onOpenImportedPlaylist: (playlistId: string) => void;
}

function formatUpdatedDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

function GemCover({
  name,
  coverColor,
  coverAccent,
  sizeClass = 'h-[76px] w-[76px]',
}: {
  name: string;
  coverColor: string;
  coverAccent: string;
  sizeClass?: string;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-[22px] border border-white/[0.1] shadow-[0_12px_30px_-14px_rgba(0,0,0,0.85)] ${sizeClass}`}
      style={{
        background: `radial-gradient(circle at 24% 20%, ${coverAccent}55 0%, ${coverColor} 58%, #111216 100%)`,
      }}
      aria-hidden="true"
    >
      <div
        className="absolute -right-4 -bottom-4 h-14 w-14 rounded-full blur-xl opacity-60"
        style={{ backgroundColor: coverAccent }}
      />
      <div className="relative flex h-full w-full flex-col items-center justify-center">
        <IconGem size={22} style={{ color: `${coverAccent}E6` }} />
        {initials && (
          <span
            className="mt-1 font-display text-[10.5px] font-semibold tracking-[0.14em] uppercase"
            style={{ color: 'rgba(255,255,255,0.78)' }}
          >
            {initials}
          </span>
        )}
      </div>
    </div>
  );
}

export function GemView({
  gemState,
  tracks,
  playlists,
  accent,
  onImportPlaylist,
  onOpenImportedPlaylist,
}: GemViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const items = gemState?.playlists ?? [];

  if (items.length === 0) {
    return (
      <div className="coda-glass-soft rounded-[30px] px-6 py-16 text-center">
        <div
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04]"
          style={{ color: accent.hex }}
        >
          <IconGem size={26} />
        </div>
        <h3 className="mt-4 font-display text-[17px] font-semibold tracking-[-0.015em] text-[#F2F2F4]">
          Gem
        </h3>
        <p className="mx-auto mt-2 max-w-[300px] text-[13.5px] leading-relaxed text-[#9A9AA3]">
          Five weekly playlists appear here automatically once listening history is ready and you are online.
        </p>
      </div>
    );
  }

  const updatedLabel = gemState?.updatedAt ? formatUpdatedDate(gemState.updatedAt) : '';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1.5 text-[12.5px] text-[#8E8E98]">
        <span>Weekly picks</span>
        {updatedLabel && <span className="tabular-nums">Updated {updatedLabel}</span>}
      </div>

      <div className="space-y-3.5">
        {items.map((gem) => {
          const imported = playlists.find((p) => p.gemOriginId === gem.id);
          const onDeviceCount = gem.songs.reduce(
            (acc, song) => (findMatchingTrack(song, tracks) ? acc + 1 : acc),
            0
          );
          const isExpanded = expandedId === gem.id;
          const previewSongs = isExpanded ? gem.songs : gem.songs.slice(0, 4);

          return (
            <article
              key={gem.id}
              className="coda-glass-soft overflow-hidden rounded-[28px] p-4 transition-colors duration-250 sm:p-5"
            >
              <div className="flex items-start gap-4">
                <GemCover
                  name={gem.name}
                  coverColor={gem.coverColor}
                  coverAccent={gem.coverAccent}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-[16.5px] font-semibold tracking-[-0.015em] text-[#F4F4F6]">
                        {gem.name}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#A1A1AA]">
                        {gem.reason}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
                    <span className="text-[12px] text-[#888894] tabular-nums">
                      {gem.songs.length} {gem.songs.length === 1 ? 'song' : 'songs'}
                      {onDeviceCount > 0 ? ` · ${onDeviceCount} on device` : ''}
                    </span>

                    {imported ? (
                      <button
                        type="button"
                        onClick={() => onOpenImportedPlaylist(imported.id)}
                        className="coda-press flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.08] px-4 text-[13px] font-medium text-[#F2F2F4] hover:bg-white/[0.14] cursor-pointer"
                      >
                        <IconCheck size={15} style={{ color: accent.hex }} />
                        <span>Imported</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onImportPlaylist(gem)}
                        className="coda-press flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold cursor-pointer"
                        style={{ backgroundColor: accent.hex, color: accent.inkHex }}
                      >
                        <IconPlus size={15} />
                        <span>Import</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {gem.songs.length > 0 && (
                <div className="mt-4 border-t border-white/[0.06] pt-3">
                  <ul className="space-y-1.5">
                    {previewSongs.map((song, idx) => {
                      const matched = Boolean(findMatchingTrack(song, tracks));
                      return (
                        <li
                          key={`${gem.id}-${idx}`}
                          className="flex items-center justify-between gap-3 rounded-xl px-2 py-1 text-[13px]"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-medium text-[#E4E4E7]">{song.title}</span>
                            <span className="mx-1.5 text-white/25">·</span>
                            <span className="text-[#8E8E98]">{song.artist}</span>
                          </div>
                          {matched && (
                            <span
                              className="shrink-0 text-[11px] font-medium"
                              style={{ color: accent.hex }}
                            >
                              On device
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {gem.songs.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : gem.id)}
                      className="coda-press mt-2 flex w-full items-center justify-center gap-1.5 rounded-full py-1.5 text-[12px] font-medium text-[#9A9AA3] hover:bg-white/[0.04] hover:text-white cursor-pointer"
                    >
                      <span>{isExpanded ? 'Show less' : `Show all ${gem.songs.length} songs`}</span>
                      <IconChevronDown
                        size={14}
                        className={`transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

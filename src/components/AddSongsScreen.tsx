import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AccentPalette,
  AddSongsSort,
  AddSongsSource,
  Playlist,
  Track,
  TrackStats,
} from '../types/audio';
import { formatTime } from '../lib/metadataCleaner';
import { ArtworkStage } from './ArtworkStage';
import {
  IconArrowLeft,
  IconCheck,
  IconChevronDown,
  IconClose,
  IconFolder,
  IconHeart,
  IconMinus,
  IconMusic,
  IconPlaylist,
  IconSearch,
  IconSort,
  IconTimer,
} from './Icons';

interface AddSongsScreenProps {
  open: boolean;
  playlistName: string;
  excludePlaylistId?: string | null;
  existingTrackIds?: string[];
  tracks: Track[];
  playlists: Playlist[];
  favoriteIds: Set<string>;
  trackStats: Record<string, TrackStats>;
  accent: AccentPalette;
  showRaw: boolean;
  onImportFolder: () => Promise<string[]>;
  onConfirm: (selectedIds: string[]) => void;
  onClose: () => void;
}

const SORT_LABELS: Record<AddSongsSort, string> = {
  title: 'Title A–Z',
  artist: 'Artist',
  recent_added: 'Recently added',
  most_played: 'Most played',
  duration: 'Duration',
};

function sourceKey(source: AddSongsSource): string {
  return source.kind === 'playlist' ? `playlist:${source.playlistId}` : source.kind;
}

export function AddSongsScreen({
  open,
  playlistName,
  excludePlaylistId = null,
  existingTrackIds = [],
  tracks,
  playlists,
  favoriteIds,
  trackStats,
  accent,
  showRaw,
  onImportFolder,
  onConfirm,
  onClose,
}: AddSongsScreenProps) {
  const [source, setSource] = useState<AddSongsSource>({ kind: 'all' });
  const [sort, setSort] = useState<AddSongsSort>('title');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sourceMenuOpen, setSourceMenuOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);

  const sourceMenuRef = useRef<HTMLDivElement | null>(null);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);
  const existingSet = useMemo(() => new Set(existingTrackIds), [existingTrackIds]);

  // Reset picker state fresh each time the screen opens
  useEffect(() => {
    if (!open) return;
    setSource({ kind: 'all' });
    setSort('title');
    setQuery('');
    setSelectedIds(new Set());
    setSourceMenuOpen(false);
    setSortMenuOpen(false);
  }, [open, excludePlaylistId, playlistName]);

  // Close menus on outside click
  useEffect(() => {
    if (!sourceMenuOpen && !sortMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (sourceMenuOpen && sourceMenuRef.current && !sourceMenuRef.current.contains(target)) {
        setSourceMenuOpen(false);
      }
      if (sortMenuOpen && sortMenuRef.current && !sortMenuRef.current.contains(target)) {
        setSortMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, [sourceMenuOpen, sortMenuOpen]);

  // Escape closes popovers first, then the screen
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (sourceMenuOpen) setSourceMenuOpen(false);
        else if (sortMenuOpen) setSortMenuOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, sourceMenuOpen, sortMenuOpen, onClose]);

  const otherPlaylists = useMemo(
    () => playlists.filter((p) => p.id !== excludePlaylistId),
    [playlists, excludePlaylistId]
  );

  const currentSourceLabel = useMemo(() => {
    switch (source.kind) {
      case 'all':
        return 'All songs';
      case 'recent_played':
        return 'Recently played';
      case 'recent_added':
        return 'Recently added';
      case 'most_played':
        return 'Most played';
      case 'favorites':
        return 'Favourites';
      case 'playlist':
        return otherPlaylists.find((p) => p.id === source.playlistId)?.name ?? 'Playlist';
    }
  }, [source, otherPlaylists]);

  // Compute tracks matching the active source, search, and sort
  const visibleTracks = useMemo(() => {
    let base: Track[];
    switch (source.kind) {
      case 'all':
        base = [...tracks];
        break;
      case 'recent_played':
        base = tracks
          .filter((t) => (trackStats[t.id]?.lastPlayedAt ?? 0) > 0)
          .sort((a, b) => (trackStats[b.id]?.lastPlayedAt ?? 0) - (trackStats[a.id]?.lastPlayedAt ?? 0));
        break;
      case 'recent_added':
        base = [...tracks].sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));
        break;
      case 'most_played':
        base = tracks
          .filter((t) => (trackStats[t.id]?.playCount ?? 0) > 0)
          .sort((a, b) => (trackStats[b.id]?.playCount ?? 0) - (trackStats[a.id]?.playCount ?? 0));
        break;
      case 'favorites':
        base = tracks.filter((t) => favoriteIds.has(t.id));
        break;
      case 'playlist': {
        const pl = otherPlaylists.find((p) => p.id === source.playlistId);
        if (!pl) {
          base = [];
        } else {
          const map = new Map(tracks.map((t) => [t.id, t]));
          base = pl.trackIds
            .map((id) => map.get(id))
            .filter((t): t is Track => Boolean(t));
        }
        break;
      }
    }

    const q = query.trim().toLowerCase();
    if (q) {
      base = base.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q) ||
          t.fileName.toLowerCase().includes(q)
      );
    }

    // Apply explicit sort (keeping source default ordering only if user stays on matching source)
    const sorted = [...base];
    switch (sort) {
      case 'title':
        sorted.sort((a, b) => a.title.localeCompare(b.title));
        break;
      case 'artist':
        sorted.sort(
          (a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title)
        );
        break;
      case 'recent_added':
        sorted.sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));
        break;
      case 'most_played':
        sorted.sort(
          (a, b) =>
            (trackStats[b.id]?.playCount ?? 0) - (trackStats[a.id]?.playCount ?? 0) ||
            a.title.localeCompare(b.title)
        );
        break;
      case 'duration':
        sorted.sort((a, b) => b.duration - a.duration);
        break;
    }

    return sorted;
  }, [tracks, source, query, sort, trackStats, favoriteIds, otherPlaylists]);

  if (!open) return null;

  const visibleSelectedCount = visibleTracks.reduce(
    (acc, t) => (selectedIds.has(t.id) ? acc + 1 : acc),
    0
  );
  const allVisibleSelected =
    visibleTracks.length > 0 && visibleSelectedCount === visibleTracks.length;
  const someVisibleSelected =
    visibleSelectedCount > 0 && visibleSelectedCount < visibleTracks.length;

  const toggleTrack = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const t of visibleTracks) next.delete(t.id);
      } else {
        for (const t of visibleTracks) next.add(t.id);
      }
      return next;
    });
  };

  const handleFolderClick = async () => {
    const importedIds = await onImportFolder();
    if (importedIds.length > 0) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of importedIds) next.add(id);
        return next;
      });
    }
  };

  const emptyMessage = (() => {
    if (query.trim()) return 'No songs match your search';
    switch (source.kind) {
      case 'recent_played':
        return 'No recently played songs yet';
      case 'most_played':
        return 'No play counts yet';
      case 'favorites':
        return 'No favourite songs yet';
      case 'playlist':
        return 'This playlist has no songs';
      default:
        return 'No songs found';
    }
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#111113] text-[#F2F2F4]"
      role="dialog"
      aria-modal="true"
      aria-label="Add songs to playlist"
    >
      {/* Subtle top ambient wash matched to active accent */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[260px]"
        style={{
          background: `radial-gradient(ellipse 80% 90% at 50% -20%, rgba(${accent.rgb}, 0.14) 0%, rgba(17,17,19,0) 75%)`,
        }}
        aria-hidden="true"
      />

      {/* Header */}
      <div className="relative z-20 mx-auto w-full max-w-3xl px-4 pt-3 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close add songs"
              className="coda-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#D4D4D8] hover:bg-white/[0.08] cursor-pointer"
            >
              <IconArrowLeft size={22} />
            </button>
            <div className="min-w-0">
              <h2 className="truncate font-display text-[19px] font-semibold tracking-[-0.02em] text-[#F4F4F6]">
                Add songs
              </h2>
              <p className="truncate text-[12.5px] text-[#9A9AA3]">{playlistName}</p>
            </div>
          </div>

          <span
            className="shrink-0 rounded-full bg-white/[0.07] px-3 py-1.5 font-mono text-[12px] font-medium tabular-nums"
            style={{ color: selectedIds.size > 0 ? accent.hex : '#A1A1AA' }}
          >
            {selectedIds.size} selected
          </span>
        </div>

        {/* Source dropdown + Sort button */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="relative" ref={sourceMenuRef}>
            <button
              type="button"
              onClick={() => {
                setSourceMenuOpen((v) => !v);
                setSortMenuOpen(false);
              }}
              aria-haspopup="listbox"
              aria-expanded={sourceMenuOpen}
              className="coda-press flex h-10 max-w-[230px] items-center gap-2 rounded-full bg-white/[0.07] pl-4 pr-3 text-[13.5px] font-medium text-[#F2F2F4] ring-1 ring-white/[0.08] hover:bg-white/[0.11] cursor-pointer"
            >
              <span className="truncate">{currentSourceLabel}</span>
              <IconChevronDown
                size={16}
                className={`shrink-0 text-[#9A9AA3] transition-transform duration-150 ${
                  sourceMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {sourceMenuOpen && (
              <div
                role="listbox"
                aria-label="Song source"
                className="sheet-in absolute left-0 top-12 z-40 w-64 overflow-hidden rounded-2xl bg-[#1a1a20] p-1.5 shadow-[0_22px_55px_rgba(0,0,0,0.72)] ring-1 ring-white/[0.09]"
              >
                {([
                  { kind: 'all' as const, label: 'All songs', icon: <IconMusic size={17} /> },
                  { kind: 'recent_played' as const, label: 'Recently played', icon: <IconTimer size={17} /> },
                  { kind: 'recent_added' as const, label: 'Recently added', icon: <IconPlusBadge /> },
                  { kind: 'most_played' as const, label: 'Most played', icon: <IconSort size={17} /> },
                  { kind: 'favorites' as const, label: 'Favourites', icon: <IconHeart size={17} /> },
                ]).map((item) => {
                  const active = sourceKey(source) === item.kind;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setSource({ kind: item.kind });
                        setSourceMenuOpen(false);
                      }}
                      className="coda-press flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[13.5px] hover:bg-white/[0.07] cursor-pointer"
                    >
                      <span
                        className="shrink-0"
                        style={{ color: active ? accent.hex : '#9A9AA3' }}
                      >
                        {item.icon}
                      </span>
                      <span className={`flex-1 truncate ${active ? 'font-semibold text-white' : 'text-[#E4E4E7]'}`}>
                        {item.label}
                      </span>
                      {active && <IconCheck size={16} style={{ color: accent.hex }} />}
                    </button>
                  );
                })}

                {otherPlaylists.length > 0 && (
                  <>
                    <div className="my-1.5 h-px bg-white/[0.07]" />
                    <div className="max-h-48 overflow-y-auto">
                      {otherPlaylists.map((pl) => {
                        const active =
                          source.kind === 'playlist' && source.playlistId === pl.id;
                        return (
                          <button
                            key={pl.id}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => {
                              setSource({ kind: 'playlist', playlistId: pl.id });
                              setSourceMenuOpen(false);
                            }}
                            className="coda-press flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[13.5px] hover:bg-white/[0.07] cursor-pointer"
                          >
                            <span
                              className="shrink-0"
                              style={{ color: active ? accent.hex : '#9A9AA3' }}
                            >
                              <IconPlaylist size={17} />
                            </span>
                            <span className={`flex-1 truncate ${active ? 'font-semibold text-white' : 'text-[#E4E4E7]'}`}>
                              {pl.name}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-[#7C7C85]">
                              {pl.trackIds.length}
                            </span>
                            {active && <IconCheck size={16} style={{ color: accent.hex }} />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="relative" ref={sortMenuRef}>
            <button
              type="button"
              onClick={() => {
                setSortMenuOpen((v) => !v);
                setSourceMenuOpen(false);
              }}
              aria-haspopup="listbox"
              aria-expanded={sortMenuOpen}
              className="coda-press flex h-10 items-center gap-1.5 rounded-full bg-white/[0.06] px-3.5 text-[13px] font-medium text-[#D4D4D8] hover:bg-white/[0.11] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <IconSort size={17} />
              <span>{SORT_LABELS[sort]}</span>
            </button>

            {sortMenuOpen && (
              <div
                role="listbox"
                aria-label="Sort songs"
                className="sheet-in absolute right-0 top-12 z-40 w-48 overflow-hidden rounded-2xl bg-[#1a1a20] p-1.5 shadow-[0_22px_55px_rgba(0,0,0,0.72)] ring-1 ring-white/[0.09]"
              >
                {(Object.keys(SORT_LABELS) as AddSongsSort[]).map((option) => {
                  const active = sort === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setSort(option);
                        setSortMenuOpen(false);
                      }}
                      className="coda-press flex h-10 w-full items-center justify-between rounded-xl px-3 text-left text-[13.5px] hover:bg-white/[0.07] cursor-pointer"
                    >
                      <span className={active ? 'font-semibold text-white' : 'text-[#E4E4E7]'}>
                        {SORT_LABELS[option]}
                      </span>
                      {active && <IconCheck size={16} style={{ color: accent.hex }} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Search bar */}
        <div className="mt-3 flex h-11 items-center gap-2.5 rounded-2xl bg-white/[0.06] px-3.5 ring-1 ring-white/[0.07]">
          <IconSearch size={18} className="shrink-0 text-[#8E8E98]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs, artists or albums"
            aria-label="Search songs to add"
            className="w-full bg-transparent text-[14.5px] text-[#F2F2F4] placeholder-[#787882] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="coda-press flex h-6 w-6 items-center justify-center rounded-full text-[#8E8E98] hover:text-white cursor-pointer"
            >
              <IconClose size={15} />
            </button>
          )}
        </div>

        {/* "All" checkbox + "Add from folder" button */}
        <div className="mt-3 flex items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
          <button
            type="button"
            onClick={toggleAllVisible}
            disabled={visibleTracks.length === 0}
            className="coda-press flex h-10 items-center gap-3 rounded-xl px-1.5 text-[14px] font-medium text-[#E4E4E7] disabled:opacity-40 cursor-pointer"
          >
            <span
              className="flex h-[22px] w-[22px] items-center justify-center rounded-[7px] transition-colors"
              style={
                allVisibleSelected || someVisibleSelected
                  ? {
                      backgroundColor: accent.hex,
                      color: accent.inkHex,
                    }
                  : {
                      border: '1.75px solid rgba(255,255,255,0.28)',
                    }
              }
              aria-hidden="true"
            >
              {allVisibleSelected ? (
                <IconCheck size={14} />
              ) : someVisibleSelected ? (
                <IconMinus size={14} />
              ) : null}
            </span>
            <span>All</span>
            <span className="font-mono text-[12px] tabular-nums text-[#7C7C85]">
              ({visibleTracks.length})
            </span>
          </button>

          <button
            type="button"
            onClick={handleFolderClick}
            className="coda-press flex h-10 items-center gap-2 rounded-full bg-white/[0.06] px-3.5 text-[13px] font-medium text-[#E4E4E7] hover:bg-white/[0.11] cursor-pointer whitespace-nowrap"
          >
            <IconFolder size={17} style={{ color: accent.hex }} />
            <span>Add from folder</span>
          </button>
        </div>
      </div>

      {/* Scrollable Song List */}
      <div className="relative z-10 mx-auto min-h-0 w-full max-w-3xl flex-1 overflow-y-auto px-4 pb-28 pt-1 sm:px-6">
        {visibleTracks.length === 0 ? (
          <div className="py-20 text-center">
            <IconMusic size={34} className="mx-auto text-white/25" />
            <p className="mt-3 text-[15px] text-[#A1A1AA]">{emptyMessage}</p>
            {(query.trim() || source.kind !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSource({ kind: 'all' });
                }}
                className="coda-press mt-4 h-9 rounded-full bg-white/[0.08] px-4 text-[13px] font-medium text-[#F2F2F4] hover:bg-white/[0.12] cursor-pointer"
              >
                Show all songs
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.045]">
            {visibleTracks.map((track) => {
              const checked = selectedIds.has(track.id);
              const alreadyIn = existingSet.has(track.id);
              const displayTitle = showRaw ? track.fileName : track.title;
              const displayArtist = showRaw ? track.rawArtist || '<unknown>' : track.artist;

              return (
                <li key={track.id}>
                  <button
                    type="button"
                    onClick={() => toggleTrack(track.id)}
                    aria-pressed={checked}
                    className={`coda-press flex w-full items-center gap-3.5 rounded-2xl px-2 py-2.5 text-left transition-colors cursor-pointer ${
                      checked ? 'bg-white/[0.06]' : 'hover:bg-white/[0.035]'
                    }`}
                  >
                    <span
                      className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] transition-colors"
                      style={
                        checked
                          ? {
                              backgroundColor: accent.hex,
                              color: accent.inkHex,
                            }
                          : {
                              border: '1.75px solid rgba(255,255,255,0.26)',
                            }
                      }
                      aria-hidden="true"
                    >
                      {checked && <IconCheck size={14} />}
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
                      <p
                        className={`truncate font-display text-[15px] leading-snug tracking-[-0.012em] ${
                          checked ? 'font-semibold text-white' : 'font-medium text-[#ECECEF]'
                        }`}
                      >
                        {displayTitle}
                      </p>
                      <p className="mt-0.5 truncate text-[13px] text-[#9A9AA3]">
                        {displayArtist}
                        {alreadyIn && (
                          <span className="ml-2 text-[11.5px] font-medium" style={{ color: accent.hex }}>
                            In playlist
                          </span>
                        )}
                      </p>
                    </div>

                    <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-[#787882]">
                      {formatTime(track.duration)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Bottom Confirm Bar */}
      <div className="relative z-20 border-t border-white/[0.07] bg-[#141418]/95 px-4 py-3.5 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate font-display text-[14.5px] font-semibold tabular-nums text-[#F4F4F6]">
              {selectedIds.size === 0
                ? 'Select songs to add'
                : `${selectedIds.size} ${selectedIds.size === 1 ? 'song' : 'songs'} selected`}
            </p>
            {selectedIds.size > 0 && visibleSelectedCount < selectedIds.size && (
              <p className="text-[12px] text-[#8E8E98]">
                Includes ticks from other views
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={() => onConfirm(Array.from(selectedIds))}
            className="coda-press flex h-12 shrink-0 items-center justify-center rounded-full px-7 text-[15px] font-semibold transition-opacity disabled:opacity-35 cursor-pointer"
            style={{ backgroundColor: accent.hex, color: accent.inkHex }}
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}

function IconPlusBadge() {
  return (
    <svg
      width={17}
      height={17}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="7.5" />
      <path d="M12 8.8v6.4" />
      <path d="M8.8 12h6.4" />
    </svg>
  );
}

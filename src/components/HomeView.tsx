import { useMemo, useState } from 'react';
import type {
  AccentPalette,
  GemPlaylist,
  GemWeekState,
  PlayEvent,
  Track,
  TrackStats,
} from '../types/audio';
import { ArtworkStage } from './ArtworkStage';
import { PlayPauseIcon } from './PlayPauseIcon';
import {
  IconArrowLeft,
  IconChevronRight,
  IconClose,
  IconGem,
  IconHeart,
  IconLibrary,
  IconMusic,
  IconPlay,
  IconPodcast,
  IconSearch,
  IconSettings,
  IconShuffle,
  IconStats,
  IconTimer,
} from './Icons';

interface QuickPickItem {
  id: string;
  title: string;
  subtitle: string;
  kind: 'favourites' | 'rediscover' | 'most_played' | 'recent_added' | 'podcasts' | 'gem';
  coverUrl: string | null;
  coverScale?: Track['artworkScale'];
  count: number;
  tracks: Track[];
  gemPlaylist?: GemPlaylist;
}

interface FavouriteArtistItem {
  name: string;
  artworkUrl: string | null;
  artworkScale?: Track['artworkScale'];
  score: number;
  playCount: number;
  favoriteCount: number;
  tracks: Track[];
}

type FullListSection = 'quick_picks' | 'recently_played' | 'artists' | null;

interface HomeViewProps {
  tracks: Track[];
  podcastEpisodes: Track[];
  favoriteIds: Set<string>;
  trackStats: Record<string, TrackStats>;
  playEvents: PlayEvent[];
  gemState: GemWeekState | null;
  currentTrackId: string | null;
  isPlaying: boolean;
  accent: AccentPalette;
  showRaw: boolean;
  onOpenTracks: () => void;
  onOpenPodcasts: () => void;
  onOpenGem: () => void;
  onOpenStats?: () => void;
  onOpenSettings?: () => void;
  onPlayTrack: (track: Track) => void;
  onPlayQueue: (queueTracks: Track[], label?: string) => void;
  onToggleTrackPlay: (track: Track) => void;
}

function isRealArtist(name: string): boolean {
  const n = name.trim().toLowerCase();
  return Boolean(n && n !== '<unknown>' && n !== 'unknown artist' && n !== 'unknown');
}

export function HomeView({
  tracks,
  podcastEpisodes,
  favoriteIds,
  trackStats,
  playEvents,
  gemState,
  currentTrackId,
  isPlaying,
  accent,
  showRaw,
  onOpenTracks,
  onOpenPodcasts,
  onOpenGem,
  onOpenStats,
  onOpenSettings,
  onPlayTrack,
  onPlayQueue,
  onToggleTrackPlay,
}: HomeViewProps) {
  const [query, setQuery] = useState('');
  const [fullSection, setFullSection] = useState<FullListSection>(null);
  const [selectedArtistName, setSelectedArtistName] = useState<string | null>(null);

  const trackById = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  // "This week last month" card — shown ONLY if real history exists in that window
  const thisWeekLastMonth = useMemo(() => {
    const now = Date.now();
    const start = now - 35 * 86_400_000;
    const end = now - 28 * 86_400_000;
    const matching = playEvents.filter(
      (ev) => ev.playedAt >= start && ev.playedAt <= end && (ev.listenedSec > 0 || ev.countedAsPlay)
    );
    if (matching.length === 0) return null;

    const totalSec = matching.reduce((sum, ev) => sum + (ev.listenedSec || 0), 0);
    const counts = new Map<string, { track: Track; plays: number; sec: number }>();
    for (const ev of matching) {
      const live = trackById.get(ev.trackId);
      if (!live) continue;
      const entry = counts.get(live.id) ?? { track: live, plays: 0, sec: 0 };
      entry.sec += ev.listenedSec || 0;
      if (ev.countedAsPlay) entry.plays += 1;
      counts.set(live.id, entry);
    }
    const ordered = Array.from(counts.values())
      .sort((a, b) => b.plays - a.plays || b.sec - a.sec)
      .map((x) => x.track);
    if (ordered.length === 0) return null;

    return {
      minutes: Math.max(1, Math.round(totalSec / 60)),
      tracks: ordered,
      topTrack: ordered[0],
    };
  }, [playEvents, trackById]);

  // Quick Picks: Favourites, smart playlists (incl. Rediscover if unplayed 30d+), and Gem playlists
  const quickPicks = useMemo<QuickPickItem[]>(() => {
    const items: QuickPickItem[] = [];
    const now = Date.now();

    const favTracks = tracks.filter((t) => favoriteIds.has(t.id));
    if (favTracks.length > 0) {
      items.push({
        id: 'fav',
        title: 'Favourites',
        subtitle: `${favTracks.length} ${favTracks.length === 1 ? 'song' : 'songs'}`,
        kind: 'favourites',
        coverUrl: favTracks[0]?.artworkUrl ?? null,
        coverScale: favTracks[0]?.artworkScale,
        count: favTracks.length,
        tracks: favTracks,
      });
    }

    // Rediscover: songs played before but not in the last 30 days
    const rediscoverCutoff = now - 30 * 86_400_000;
    const lastPlayedByTrack = new Map<string, number>();
    for (const ev of playEvents) {
      const prev = lastPlayedByTrack.get(ev.trackId) ?? 0;
      if (ev.playedAt > prev) lastPlayedByTrack.set(ev.trackId, ev.playedAt);
    }
    for (const [id, st] of Object.entries(trackStats)) {
      if (st.lastPlayedAt) {
        const prev = lastPlayedByTrack.get(id) ?? 0;
        if (st.lastPlayedAt > prev) lastPlayedByTrack.set(id, st.lastPlayedAt);
      }
    }
    const rediscoverTracks = tracks.filter((t) => {
      const last = lastPlayedByTrack.get(t.id);
      return Boolean(last && last < rediscoverCutoff);
    });
    if (rediscoverTracks.length > 0) {
      items.push({
        id: 'rediscover',
        title: 'Rediscover',
        subtitle: `${rediscoverTracks.length} ${rediscoverTracks.length === 1 ? 'song' : 'songs'}`,
        kind: 'rediscover',
        coverUrl: rediscoverTracks[0]?.artworkUrl ?? null,
        coverScale: rediscoverTracks[0]?.artworkScale,
        count: rediscoverTracks.length,
        tracks: rediscoverTracks,
      });
    }

    const playedCounts = new Map<string, number>();
    for (const ev of playEvents) {
      if (ev.countedAsPlay) {
        playedCounts.set(ev.trackId, (playedCounts.get(ev.trackId) ?? 0) + 1);
      }
    }
    const mostPlayedTracks = [...tracks]
      .map((t) => ({
        t,
        plays: Math.max(playedCounts.get(t.id) ?? 0, trackStats[t.id]?.playCount ?? 0),
      }))
      .filter((x) => x.plays > 0)
      .sort((a, b) => b.plays - a.plays)
      .map((x) => x.t)
      .slice(0, 30);

    if (mostPlayedTracks.length > 0) {
      items.push({
        id: 'most_played',
        title: 'Most played',
        subtitle: `${mostPlayedTracks.length} ${mostPlayedTracks.length === 1 ? 'song' : 'songs'}`,
        kind: 'most_played',
        coverUrl: mostPlayedTracks[0]?.artworkUrl ?? null,
        coverScale: mostPlayedTracks[0]?.artworkScale,
        count: mostPlayedTracks.length,
        tracks: mostPlayedTracks,
      });
    }

    const recentlyAdded = [...tracks]
      .sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0))
      .slice(0, 25);
    if (recentlyAdded.length > 0) {
      items.push({
        id: 'recent_added',
        title: 'Recently added',
        subtitle: `${recentlyAdded.length} ${recentlyAdded.length === 1 ? 'song' : 'songs'}`,
        kind: 'recent_added',
        coverUrl: recentlyAdded[0]?.artworkUrl ?? null,
        coverScale: recentlyAdded[0]?.artworkScale,
        count: recentlyAdded.length,
        tracks: recentlyAdded,
      });
    }

    if (podcastEpisodes.length > 0) {
      items.push({
        id: 'podcasts',
        title: 'Podcasts',
        subtitle: `${podcastEpisodes.length} ${podcastEpisodes.length === 1 ? 'episode' : 'episodes'}`,
        kind: 'podcasts',
        coverUrl: podcastEpisodes[0]?.artworkUrl ?? null,
        coverScale: podcastEpisodes[0]?.artworkScale,
        count: podcastEpisodes.length,
        tracks: podcastEpisodes,
      });
    }

    if (gemState?.playlists && gemState.playlists.length > 0) {
      for (const gp of gemState.playlists) {
        const matched = gp.songs
          .map((s) => {
            const st = s.title.trim().toLowerCase();
            const sa = s.artist.trim().toLowerCase();
            return tracks.find(
              (t) =>
                t.title.trim().toLowerCase() === st &&
                (!sa || t.artist.trim().toLowerCase().includes(sa))
            );
          })
          .filter((t): t is Track => Boolean(t));
        items.push({
          id: `gem:${gp.id}`,
          title: gp.name,
          subtitle: matched.length > 0 ? `Gem · ${matched.length} saved` : `Gem`,
          kind: 'gem',
          coverUrl: matched[0]?.artworkUrl ?? null,
          coverScale: matched[0]?.artworkScale,
          count: matched.length,
          tracks: matched,
          gemPlaylist: gp,
        });
      }
    }

    return items;
  }, [tracks, favoriteIds, playEvents, trackStats, podcastEpisodes, gemState]);

  // Recently played strictly from real play history
  const recentlyPlayed = useMemo<Track[]>(() => {
    const latestMap = new Map<string, number>();
    for (const ev of playEvents) {
      if (!trackById.has(ev.trackId)) continue;
      const prev = latestMap.get(ev.trackId) ?? 0;
      if (ev.playedAt > prev) latestMap.set(ev.trackId, ev.playedAt);
    }
    for (const [id, st] of Object.entries(trackStats)) {
      if (!trackById.has(id) || !st.lastPlayedAt) continue;
      const prev = latestMap.get(id) ?? 0;
      if (st.lastPlayedAt > prev) latestMap.set(id, st.lastPlayedAt);
    }
    return Array.from(latestMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => trackById.get(id))
      .filter((t): t is Track => Boolean(t));
  }, [playEvents, trackStats, trackById]);

  // Favourite artists strictly from real favourites + listening history
  const favouriteArtists = useMemo<FavouriteArtistItem[]>(() => {
    const byKey = new Map<string, FavouriteArtistItem>();
    const ensure = (artistName: string): FavouriteArtistItem => {
      const key = artistName.trim().toLowerCase();
      let item = byKey.get(key);
      if (!item) {
        item = {
          name: artistName.trim(),
          artworkUrl: null,
          score: 0,
          playCount: 0,
          favoriteCount: 0,
          tracks: [],
        };
        byKey.set(key, item);
      }
      return item;
    };

    for (const t of tracks) {
      if (!isRealArtist(t.artist)) continue;
      const fav = favoriteIds.has(t.id);
      const plays = trackStats[t.id]?.playCount ?? 0;
      if (!fav && plays <= 0) continue;
      const entry = ensure(t.artist);
      if (!entry.tracks.some((x) => x.id === t.id)) entry.tracks.push(t);
      if (fav) {
        entry.favoriteCount += 1;
        entry.score += 3;
      }
      if (plays > 0) {
        entry.playCount += plays;
        entry.score += plays;
      }
      if (!entry.artworkUrl && t.artworkUrl) {
        entry.artworkUrl = t.artworkUrl;
        entry.artworkScale = t.artworkScale;
      }
    }

    for (const ev of playEvents) {
      const live = trackById.get(ev.trackId);
      const artistName = live?.artist ?? ev.artist;
      if (!isRealArtist(artistName)) continue;
      const entry = ensure(artistName);
      if (live && !entry.tracks.some((x) => x.id === live.id)) entry.tracks.push(live);
      if (ev.countedAsPlay) {
        entry.playCount += 1;
        entry.score += 1;
      } else {
        entry.score += 0.25;
      }
      if (!entry.artworkUrl && live?.artworkUrl) {
        entry.artworkUrl = live.artworkUrl;
        entry.artworkScale = live.artworkScale;
      }
    }

    return Array.from(byKey.values())
      .filter((a) => a.score > 0)
      .sort((a, b) => b.score - a.score || b.favoriteCount - a.favoriteCount);
  }, [tracks, favoriteIds, trackStats, playEvents, trackById]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return tracks
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q) ||
          t.fileName.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [query, tracks]);

  const selectedArtist = useMemo(
    () =>
      selectedArtistName
        ? favouriteArtists.find((a) => a.name === selectedArtistName) ?? null
        : null,
    [selectedArtistName, favouriteArtists]
  );

  const openQuickPick = (item: QuickPickItem, autoplay: boolean) => {
    if (item.kind === 'podcasts') {
      if (autoplay && item.tracks.length > 0) onPlayQueue(item.tracks, item.title);
      else onOpenPodcasts();
      return;
    }
    if (item.kind === 'gem') {
      if (autoplay && item.tracks.length > 0) onPlayQueue(item.tracks, item.title);
      else onOpenGem();
      return;
    }
    if (item.tracks.length > 0) onPlayQueue(item.tracks, item.title);
  };

  return (
    <div className="space-y-6">
      {/* Top: Search bar + Tracks shortcut + Stats & Settings icon buttons */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center gap-2">
          <div className="coda-glass-soft flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full px-4 focus-within:border-white/25">
            <IconSearch size={20} className="shrink-0 text-[#A9A2C8]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              aria-label="Search library"
              className="w-full bg-transparent text-[15px] text-[#F3F0FF] placeholder-[#A9A2C8] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="coda-press flex h-8 w-8 items-center justify-center rounded-full text-[#A9A2C8] hover:bg-white/[0.1] hover:text-[#F3F0FF] cursor-pointer"
              >
                <IconClose size={18} />
              </button>
            )}
          </div>

          {onOpenStats && (
            <button
              type="button"
              onClick={onOpenStats}
              aria-label="Stats"
              className="coda-glass-soft coda-press flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#F3F0FF] hover:bg-white/[0.12] cursor-pointer"
            >
              <IconStats size={21} />
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Settings"
              className="coda-glass-soft coda-press flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#F3F0FF] hover:bg-white/[0.12] cursor-pointer"
            >
              <IconSettings size={21} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenTracks}
          className="coda-glass-soft coda-press flex h-12 w-full items-center gap-3 rounded-full px-4 text-left hover:bg-white/[0.12] cursor-pointer"
        >
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: `rgba(${accent.rgb}, 0.22)`, color: accent.hex }}
          >
            <IconMusic size={16} />
          </span>
          <span className="flex-1 text-[15px] font-medium text-[#F3F0FF]">Tracks</span>
          <span className="text-[13px] text-[#A9A2C8] tabular-nums">{tracks.length}</span>
          <IconLibrary size={20} className="shrink-0" style={{ color: '#62E6CF' }} />
        </button>

        {/* Live search results dropdown */}
        {query.trim() && (
          <div className="coda-glass rounded-[28px] p-2">
            {searchResults.length === 0 ? (
              <p className="px-4 py-6 text-center text-[13px] text-[#A9A2C8]">
                No matches for &ldquo;{query.trim()}&rdquo;
              </p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {searchResults.map((track) => {
                  const active = track.id === currentTrackId;
                  return (
                    <li key={track.id}>
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track)}
                        className="coda-press flex min-h-[56px] w-full items-center gap-3 rounded-[20px] px-2.5 py-2 text-left hover:bg-white/[0.08] cursor-pointer"
                      >
                        <ArtworkStage
                          artworkUrl={track.artworkUrl}
                          artworkScale={track.artworkScale}
                          alt={track.title}
                          title={track.title}
                          accentHex={accent.hex}
                          roundedClass="rounded-[22%]"
                          className="h-11 w-11 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className="truncate text-[16px] font-medium"
                            style={{ color: active ? accent.hex : '#F3F0FF' }}
                          >
                            {showRaw ? track.fileName : track.title}
                          </p>
                          <p className="truncate text-[13px] text-[#A9A2C8]">
                            {showRaw ? track.rawArtist || '<unknown>' : track.artist}
                          </p>
                        </div>
                        <IconPlay
                          size={18}
                          className="mr-1 shrink-0"
                          style={{ color: active ? accent.hex : '#A9A2C8' }}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Conditional "This week last month" card — ONLY shown when history exists */}
      {thisWeekLastMonth && (
        <button
          type="button"
          onClick={() => onPlayQueue(thisWeekLastMonth.tracks, 'This week last month')}
          className="coda-glass-soft coda-press flex w-full items-center gap-4 rounded-[28px] p-4 text-left hover:bg-white/[0.12] cursor-pointer"
        >
          <ArtworkStage
            artworkUrl={thisWeekLastMonth.topTrack.artworkUrl}
            artworkScale={thisWeekLastMonth.topTrack.artworkScale}
            alt={thisWeekLastMonth.topTrack.title}
            title={thisWeekLastMonth.topTrack.title}
            accentHex={accent.hex}
            roundedClass="rounded-[22%]"
            className="h-16 w-16 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-[#62E6CF]">This week last month</p>
            <p className="mt-0.5 truncate font-display text-[17px] font-semibold text-[#F3F0FF]">
              {thisWeekLastMonth.minutes} minutes listened
            </p>
            <p className="truncate text-[13px] text-[#A9A2C8]">
              Led by {thisWeekLastMonth.topTrack.title}
            </p>
          </div>
          <IconChevronRight size={22} className="shrink-0 text-[#A9A2C8]" />
        </button>
      )}

      {/* Quiet empty message when all sections are empty */}
      {quickPicks.length === 0 && recentlyPlayed.length === 0 && favouriteArtists.length === 0 && (
        <div className="coda-glass-soft rounded-[28px] px-6 py-12 text-center">
          <IconMusic size={34} className="mx-auto text-[#A9A2C8]/50" />
          <p className="mt-3 text-[16px] font-medium text-[#F3F0FF]">Your library is quiet</p>
          <p className="mt-1 text-[13px] text-[#A9A2C8]">
            Play songs or add audio files to fill your Home rows.
          </p>
        </div>
      )}

      {/* Quick picks (square 22% rounded covers matching Sonora PDF Page 4) */}
      {quickPicks.length > 0 && (
        <section className="space-y-3">
          <button
            type="button"
            onClick={() => setFullSection('quick_picks')}
            className="coda-press flex min-h-[48px] w-full items-center justify-between px-1 text-left cursor-pointer"
          >
            <h2 className="font-display text-[19px] font-semibold tracking-[-0.015em] text-[#F3F0FF]">
              Quick picks
            </h2>
            <IconChevronRight size={22} className="text-[#A9A2C8]" />
          </button>

          <div className="-mx-5 flex gap-3.5 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
            {quickPicks.map((item) => (
              <div
                key={item.id}
                onClick={() => openQuickPick(item, false)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openQuickPick(item, false);
                  }
                }}
                className="coda-press w-[132px] shrink-0 text-left sm:w-[146px] cursor-pointer"
              >
                <div className="relative aspect-square overflow-hidden rounded-[22%]">
                  {item.coverUrl ? (
                    <ArtworkStage
                      artworkUrl={item.coverUrl}
                      artworkScale={item.coverScale}
                      alt={item.title}
                      title={item.title}
                      accentHex={accent.hex}
                      roundedClass="rounded-[22%]"
                      className="h-full w-full"
                    />
                  ) : (
                    <ArtworkStage
                      artworkUrl={null}
                      alt={item.title}
                      title={item.title}
                      accentHex={accent.hex}
                      roundedClass="rounded-[22%]"
                      className="h-full w-full"
                    />
                  )}

                  <span
                    className="pointer-events-none absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-md"
                    aria-hidden="true"
                  >
                    {item.kind === 'favourites' ? (
                      <IconHeart size={16} filled />
                    ) : item.kind === 'gem' ? (
                      <IconGem size={16} />
                    ) : item.kind === 'podcasts' ? (
                      <IconPodcast size={16} />
                    ) : item.kind === 'rediscover' ? (
                      <IconTimer size={16} />
                    ) : (
                      <IconShuffle size={16} />
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openQuickPick(item, true);
                    }}
                    aria-label={`Play ${item.title}`}
                    className="coda-press absolute bottom-2 left-2 flex h-10 w-10 items-center justify-center rounded-full bg-black/52 text-white backdrop-blur-md ring-1 ring-white/15 hover:bg-black/72 cursor-pointer"
                  >
                    <IconPlay size={16} className="translate-x-[0.5px]" />
                  </button>
                </div>
                <p className="mt-2 truncate px-0.5 font-display text-[15px] font-medium text-[#F3F0FF]">
                  {item.title}
                </p>
                <p className="truncate px-0.5 text-[13px] text-[#A9A2C8]">{item.subtitle}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recently played (large 22% rounded covers with play buttons) */}
      {recentlyPlayed.length > 0 && (
        <section className="space-y-3">
          <button
            type="button"
            onClick={() => setFullSection('recently_played')}
            className="coda-press flex min-h-[48px] w-full items-center justify-between px-1 text-left cursor-pointer"
          >
            <h2 className="font-display text-[19px] font-semibold tracking-[-0.015em] text-[#F3F0FF]">
              Recently played
            </h2>
            <IconChevronRight size={22} className="text-[#A9A2C8]" />
          </button>

          <div className="-mx-5 flex gap-3.5 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
            {recentlyPlayed.slice(0, 14).map((track) => {
              const active = track.id === currentTrackId;
              const playingThis = active && isPlaying;
              return (
                <div
                  key={track.id}
                  onClick={() => onToggleTrackPlay(track)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onToggleTrackPlay(track);
                    }
                  }}
                  className="coda-press group w-[152px] shrink-0 text-left sm:w-[168px] cursor-pointer"
                >
                  <div className="relative overflow-hidden rounded-[22%]">
                    <ArtworkStage
                      artworkUrl={track.artworkUrl}
                      artworkScale={track.artworkScale}
                      alt={track.title}
                      title={track.title}
                      accentHex={accent.hex}
                      roundedClass="rounded-[22%]"
                      className="h-[152px] w-[152px] sm:h-[168px] sm:w-[168px]"
                    />
                    <span
                      className="absolute bottom-2.5 left-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-black/52 text-white backdrop-blur-md ring-1 ring-white/15"
                      style={
                        active ? { backgroundColor: accent.hex, color: accent.inkHex } : undefined
                      }
                    >
                      <PlayPauseIcon isPlaying={playingThis} className="h-[18px] w-[18px]" />
                    </span>
                  </div>
                  <p
                    className="mt-2 truncate px-0.5 font-display text-[16px] font-medium"
                    style={{ color: active ? accent.hex : '#F3F0FF' }}
                  >
                    {showRaw ? track.fileName : track.title}
                  </p>
                  <p className="truncate px-0.5 text-[13px] text-[#A9A2C8]">
                    {showRaw ? track.rawArtist || '<unknown>' : track.artist}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Favourite artists (round pictures) */}
      {favouriteArtists.length > 0 && (
        <section className="space-y-3">
          <button
            type="button"
            onClick={() => setFullSection('artists')}
            className="coda-press flex min-h-[48px] w-full items-center justify-between px-1 text-left cursor-pointer"
          >
            <h2 className="font-display text-[19px] font-semibold tracking-[-0.015em] text-[#F3F0FF]">
              Favourite artists
            </h2>
            <IconChevronRight size={22} className="text-[#A9A2C8]" />
          </button>

          <div className="-mx-5 flex gap-4 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
            {favouriteArtists.slice(0, 14).map((artist) => (
              <button
                key={artist.name}
                type="button"
                onClick={() => setSelectedArtistName(artist.name)}
                className="coda-press flex w-[96px] shrink-0 flex-col items-center gap-2 text-center sm:w-[104px] cursor-pointer"
              >
                <div className="h-[88px] w-[88px] overflow-hidden rounded-full ring-1 ring-white/[0.12] sm:h-[96px] sm:w-[96px]">
                  <ArtworkStage
                    artworkUrl={artist.artworkUrl}
                    artworkScale={artist.artworkScale}
                    alt={artist.name}
                    title={artist.name}
                    accentHex={accent.hex}
                    roundedClass="rounded-full"
                    className="h-full w-full"
                  />
                </div>
                <span className="w-full truncate text-[13px] font-medium text-[#F3F0FF]">
                  {artist.name}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Full-list overlay opened from row title or arrow */}
      {fullSection && (
        <div
          className="fixed inset-0 z-[72] flex flex-col bg-[#141029]"
          style={{ animation: 'sheet-in 260ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        >
          <header className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
            <button
              type="button"
              onClick={() => setFullSection(null)}
              aria-label="Back"
              className="coda-press flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.08] text-[#F3F0FF] hover:bg-white/[0.14] cursor-pointer"
            >
              <IconArrowLeft size={22} />
            </button>
            <h2 className="font-display text-[22px] font-semibold text-[#F3F0FF]">
              {fullSection === 'quick_picks'
                ? 'Quick picks'
                : fullSection === 'recently_played'
                  ? 'Recently played'
                  : 'Favourite artists'}
            </h2>
          </header>

          <div className="flex-1 overflow-y-auto px-4 py-5 pb-32">
            <div className="mx-auto max-w-3xl">
              {fullSection === 'quick_picks' && (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                  {quickPicks.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setFullSection(null);
                        openQuickPick(item, item.kind !== 'gem');
                      }}
                      className="coda-press text-left cursor-pointer"
                    >
                      <div className="relative aspect-square overflow-hidden rounded-[22%]">
                        <ArtworkStage
                          artworkUrl={item.coverUrl}
                          artworkScale={item.coverScale}
                          alt={item.title}
                          title={item.title}
                          accentHex={accent.hex}
                          roundedClass="rounded-[22%]"
                          className="h-full w-full"
                        />
                      </div>
                      <p className="mt-2 truncate font-display text-[16px] font-medium text-[#F3F0FF]">
                        {item.title}
                      </p>
                      <p className="truncate text-[13px] text-[#A9A2C8]">{item.subtitle}</p>
                    </button>
                  ))}
                </div>
              )}

              {fullSection === 'recently_played' && (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                  {recentlyPlayed.map((track) => {
                    const active = track.id === currentTrackId;
                    const playingThis = active && isPlaying;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => onToggleTrackPlay(track)}
                        className="coda-press text-left cursor-pointer"
                      >
                        <div className="relative aspect-square overflow-hidden rounded-[22%]">
                          <ArtworkStage
                            artworkUrl={track.artworkUrl}
                            artworkScale={track.artworkScale}
                            alt={track.title}
                            title={track.title}
                            accentHex={accent.hex}
                            roundedClass="rounded-[22%]"
                            className="h-full w-full"
                          />
                          <span
                            className="absolute bottom-2.5 left-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-black/52 text-white backdrop-blur-md ring-1 ring-white/15"
                            style={
                              active
                                ? { backgroundColor: accent.hex, color: accent.inkHex }
                                : undefined
                            }
                          >
                            <PlayPauseIcon isPlaying={playingThis} className="h-[18px] w-[18px]" />
                          </span>
                        </div>
                        <p
                          className="mt-2 truncate font-display text-[16px] font-medium"
                          style={{ color: active ? accent.hex : '#F3F0FF' }}
                        >
                          {showRaw ? track.fileName : track.title}
                        </p>
                        <p className="truncate text-[13px] text-[#A9A2C8]">
                          {showRaw ? track.rawArtist || '<unknown>' : track.artist}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {fullSection === 'artists' && (
                <div className="grid grid-cols-3 gap-5 sm:grid-cols-4 md:grid-cols-5">
                  {favouriteArtists.map((artist) => (
                    <button
                      key={artist.name}
                      type="button"
                      onClick={() => {
                        setFullSection(null);
                        setSelectedArtistName(artist.name);
                      }}
                      className="coda-press flex flex-col items-center gap-2 text-center cursor-pointer"
                    >
                      <div className="aspect-square w-full max-w-[112px] overflow-hidden rounded-full ring-1 ring-white/[0.12]">
                        <ArtworkStage
                          artworkUrl={artist.artworkUrl}
                          artworkScale={artist.artworkScale}
                          alt={artist.name}
                          title={artist.name}
                          accentHex={accent.hex}
                          roundedClass="rounded-full"
                          className="h-full w-full"
                        />
                      </div>
                      <span className="w-full truncate text-[13px] font-medium text-[#F3F0FF]">
                        {artist.name}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Selected artist sheet */}
      {selectedArtist && (
        <div className="fixed inset-0 z-[74] flex items-end justify-center sm:items-center sm:p-4">
          <div
            className="absolute inset-0 bg-black/65 backdrop-blur-sm"
            onClick={() => setSelectedArtistName(null)}
          />
          <div
            className="coda-glass relative z-10 flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px]"
            style={{ animation: 'sheet-in 260ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          >
            <div className="flex items-center gap-4 border-b border-white/[0.10] px-5 py-4">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full ring-1 ring-white/15">
                <ArtworkStage
                  artworkUrl={selectedArtist.artworkUrl}
                  artworkScale={selectedArtist.artworkScale}
                  alt={selectedArtist.name}
                  title={selectedArtist.name}
                  accentHex={accent.hex}
                  roundedClass="rounded-full"
                  className="h-full w-full"
                />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-display text-[19px] font-semibold text-[#F3F0FF]">
                  {selectedArtist.name}
                </h3>
                <p className="text-[13px] text-[#A9A2C8]">
                  {selectedArtist.tracks.length}{' '}
                  {selectedArtist.tracks.length === 1 ? 'song' : 'songs'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedArtistName(null)}
                aria-label="Close"
                className="coda-press flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.08] text-[#F3F0FF] hover:bg-white/[0.14] cursor-pointer"
              >
                <IconClose size={20} />
              </button>
            </div>

            <div className="overflow-y-auto p-2.5">
              {selectedArtist.tracks.map((track) => {
                const active = track.id === currentTrackId;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => {
                      onPlayTrack(track);
                      setSelectedArtistName(null);
                    }}
                    className="coda-press flex min-h-[56px] w-full items-center gap-3 rounded-[20px] px-3 py-2 text-left hover:bg-white/[0.08] cursor-pointer"
                  >
                    <ArtworkStage
                      artworkUrl={track.artworkUrl}
                      artworkScale={track.artworkScale}
                      alt={track.title}
                      title={track.title}
                      accentHex={accent.hex}
                      roundedClass="rounded-[22%]"
                      className="h-11 w-11 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-[16px] font-medium"
                        style={{ color: active ? accent.hex : '#F3F0FF' }}
                      >
                        {showRaw ? track.fileName : track.title}
                      </p>
                      <p className="truncate text-[13px] text-[#A9A2C8]">{track.album}</p>
                    </div>
                    <IconPlay
                      size={18}
                      className="shrink-0"
                      style={{ color: active ? accent.hex : '#A9A2C8' }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

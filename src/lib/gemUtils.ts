import type { GemSuggestedSong, PlayEvent, Playlist, Track, TrackStats } from '../types/audio';

export const GEM_WEEK_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const GEM_RETRY_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour silent retry cooldown
export const GEM_LOOKBACK_DAYS = 14;
export const GEM_MODEL = 'gemini-3.8-flash';

export function normalizeSongKey(title: string, artist: string): string {
  const clean = (value: string) =>
    value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(
        /\s*[\[(][^)\]]*(?:feat\.?|ft\.?|remaster|official|lyric|audio|video)[^)\]]*[\])]/gi,
        ''
      )
      .replace(/\b(?:feat\.?|ft\.?)\s+.+$/i, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  return `${clean(artist)}::${clean(title)}`;
}

/**
 * Selects the user's 20 most played songs of the last 14 days.
 * Strictly returns titles and artists only — never file paths, IDs, or metadata.
 */
export function getTop20Last14Days(
  playEvents: PlayEvent[],
  tracks: Track[],
  trackStats: Record<string, TrackStats>
): GemSuggestedSong[] {
  const cutoff = Date.now() - GEM_LOOKBACK_DAYS * 24 * 60 * 60 * 1000;
  const scoreMap = new Map<
    string,
    { title: string; artist: string; plays: number; seconds: number }
  >();

  for (const ev of playEvents) {
    if (ev.playedAt < cutoff) continue;
    const title = ev.title?.trim();
    const artist = ev.artist?.trim();
    if (!title || !artist) continue;
    const key = normalizeSongKey(title, artist);
    if (!key || key === '::') continue;
    const cur = scoreMap.get(key) ?? { title, artist, plays: 0, seconds: 0 };
    if (ev.countedAsPlay) cur.plays += 1;
    cur.seconds += Math.max(0, ev.listenedSec || 0);
    scoreMap.set(key, cur);
  }

  // Fallback to trackStats entries played within the last 14 days if events were cleared
  if (scoreMap.size === 0) {
    for (const track of tracks) {
      const stat = trackStats[track.id];
      if (!stat || stat.playCount <= 0 || stat.lastPlayedAt < cutoff) continue;
      if (track.duration >= 600) continue; // exclude podcasts
      const key = normalizeSongKey(track.title, track.artist);
      if (!key || key === '::') continue;
      scoreMap.set(key, {
        title: track.title,
        artist: track.artist,
        plays: stat.playCount,
        seconds: stat.playCount * 180,
      });
    }
  }

  return Array.from(scoreMap.values())
    .sort((a, b) => b.plays - a.plays || b.seconds - a.seconds)
    .slice(0, 20)
    .map(({ title, artist }) => ({ title, artist }));
}

export function findMatchingTrack(song: GemSuggestedSong, tracks: Track[]): Track | undefined {
  const targetKey = normalizeSongKey(song.title, song.artist);
  if (!targetKey || targetKey === '::') return undefined;

  const exact = tracks.find(
    (t) => t.duration < 600 && normalizeSongKey(t.title, t.artist) === targetKey
  );
  if (exact) return exact;

  // Slightly looser match if featured artist formatting differs
  const [targetArtist, targetTitle] = targetKey.split('::');
  if (!targetTitle) return undefined;
  return tracks.find((t) => {
    if (t.duration >= 600) return false;
    const [tArtist, tTitle] = normalizeSongKey(t.title, t.artist).split('::');
    if (tTitle !== targetTitle) return false;
    if (!targetArtist || !tArtist) return false;
    return tArtist.includes(targetArtist) || targetArtist.includes(tArtist);
  });
}

/**
 * Checks imported Gem playlists whenever library tracks change.
 * Automatically appends any previously missing suggested song once it appears on the device.
 * Never removes tracks and never alters non-Gem playlists or auto playlists.
 */
export function mergeNewTracksIntoGemPlaylists(
  playlists: Playlist[],
  tracks: Track[]
): { next: Playlist[]; addedCount: number; changed: boolean } {
  let addedCount = 0;
  let changed = false;

  const next = playlists.map((pl) => {
    if (!pl.suggestedSongs || pl.suggestedSongs.length === 0) return pl;
    const existingIds = new Set(pl.trackIds);
    const additions: string[] = [];

    for (const song of pl.suggestedSongs) {
      const match = findMatchingTrack(song, tracks);
      if (match && !existingIds.has(match.id)) {
        existingIds.add(match.id);
        additions.push(match.id);
      }
    }

    if (additions.length === 0) return pl;
    changed = true;
    addedCount += additions.length;
    return {
      ...pl,
      trackIds: [...pl.trackIds, ...additions],
    };
  });

  return { next, addedCount, changed };
}

export function buildSongWebSearchUrl(song: GemSuggestedSong): string {
  const query = `${song.artist} ${song.title}`.trim();
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

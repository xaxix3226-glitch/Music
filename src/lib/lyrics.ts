import type { LyricLine, LyricsCandidate, SavedLyrics, Track } from '../types/audio';
import { throttledFetch } from './networkQueue';

const LRC_LINE_REGEX = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;

const VERSION_KEYWORDS = [
  'remix',
  'live',
  'acoustic',
  'slowed',
  'sped up',
  'radio edit',
  'extended',
  'instrumental',
  'karaoke',
  'cover',
  'demo',
  'vip',
  'rework',
  'dub',
] as const;

function normalize(str: string): string {
  return str
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function versionMismatchPenalty(trackTitle: string, candidateTitle: string): number {
  const a = trackTitle.toLowerCase();
  const b = candidateTitle.toLowerCase();
  for (const kw of VERSION_KEYWORDS) {
    const rx = new RegExp(`\\b${kw.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (rx.test(a) !== rx.test(b)) {
      return -0.35;
    }
  }
  return 0;
}

function similarity(a: string, b: string): number {
  const na = normalize(a);
  const nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.85;
  const sa = new Set(na.split(' '));
  const sb = new Set(nb.split(' '));
  let hit = 0;
  for (const w of sa) {
    if (sb.has(w)) hit++;
  }
  const union = new Set([...sa, ...sb]).size;
  return union === 0 ? 0 : hit / union;
}

export function formatLrcTimestamp(timeSec: number): string {
  const safe = Math.max(0, timeSec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const hundredths = Math.floor((safe - Math.floor(safe)) * 100);
  return `[${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${hundredths
    .toString()
    .padStart(2, '0')}]`;
}

/**
 * Parses synced LRC text or plain multi-line lyrics into structured LyricLine entries.
 */
export function parseLyrics(saved: SavedLyrics | null | undefined): {
  lines: LyricLine[];
  isSynced: boolean;
} {
  if (!saved) return { lines: [], isSynced: false };

  if (saved.syncedLyrics && saved.syncedLyrics.trim().length > 0) {
    const parsed: LyricLine[] = [];
    for (const rawLine of saved.syncedLyrics.split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      let rest = trimmed;
      const times: number[] = [];
      while (true) {
        const m = rest.match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/);
        if (!m) break;
        const mins = parseInt(m[1], 10);
        const secs = parseInt(m[2], 10);
        const fracRaw = m[3] ?? '0';
        const frac = parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
        times.push(mins * 60 + secs + frac);
        rest = m[4];
      }
      if (times.length > 0) {
        for (const t of times) {
          parsed.push({ timeSec: t, text: rest.trim() || '♪' });
        }
      }
    }
    if (parsed.length > 0) {
      parsed.sort((a, b) => (a.timeSec ?? 0) - (b.timeSec ?? 0));
      return { lines: parsed, isSynced: true };
    }
  }

  if (saved.plainLyrics && saved.plainLyrics.trim().length > 0) {
    const lines = saved.plainLyrics
      .split(/\r?\n/)
      .map((line) => ({ timeSec: null, text: line.trim() }))
      .filter((line) => line.text.length > 0);
    return { lines, isSynced: false };
  }

  return { lines: [], isSynced: false };
}

/**
 * Checks whether pasted text already contains LRC timestamps.
 */
export function looksLikeLrc(text: string): boolean {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return false;
  let stamped = 0;
  for (const line of lines) {
    if (LRC_LINE_REGEX.test(line.trim())) stamped++;
  }
  return stamped >= Math.min(2, lines.length);
}

/**
 * Serializes lines with timestamps into clean LRC format.
 */
export function serializeLrc(lines: { timeSec: number; text: string }[]): string {
  return [...lines]
    .sort((a, b) => a.timeSec - b.timeSec)
    .map((line) => `${formatLrcTimestamp(line.timeSec)} ${line.text}`)
    .join('\n');
}

/**
 * Returns the index of the active synced lyric line for the given playback time.
 */
export function findActiveLyricIndex(lines: LyricLine[], currentTimeSec: number): number {
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].timeSec;
    if (t === null) continue;
    if (currentTimeSec + 0.08 >= t) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

interface LrcLibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

/**
 * Searches the free LRCLIB API (https://lrclib.net/docs) with strict duration/version checks
 * to prevent drifted synced lyrics, plus throttling and 429 exponential backoff.
 */
export async function searchLrclibLyrics(
  track: Track,
  signal?: AbortSignal
): Promise<LyricsCandidate[]> {
  const hasRealArtist =
    track.artist.trim().length > 0 && track.artist.toLowerCase() !== 'local artist';

  const candidates: LyricsCandidate[] = [];
  const seen = new Set<string>();

  const pushRecord = (rec: LrcLibRecord, exactBonus = 0) => {
    if (!rec.syncedLyrics && !rec.plainLyrics) return;
    const key = `${rec.id ?? ''}-${rec.trackName ?? ''}-${rec.artistName ?? ''}-${Boolean(rec.syncedLyrics)}`;
    if (seen.has(key)) return;
    seen.add(key);

    const title = rec.trackName ?? track.title;
    const artist = rec.artistName ?? track.artist;
    const album = rec.albumName ?? '';
    const dur = Number(rec.duration) || 0;

    const titleScore = similarity(track.title, title);
    const artistScore = hasRealArtist ? similarity(track.artist, artist) : 0.4;
    let durScore = 0;
    let driftedSyncedPenalty = 0;
    if (track.duration > 10 && dur > 10) {
      const diff = Math.abs(track.duration - dur);
      if (diff <= 3) durScore = 0.1;
      else if (diff <= 8) durScore = 0.04;
      else if (diff > 25) durScore = -0.38;
      else if (diff > 10) durScore = -0.18;
      // Never auto-accept synced lyrics whose duration differs by >8s (causes timing drift)
      if (rec.syncedLyrics && diff > 8) {
        driftedSyncedPenalty = -0.18;
      }
    }
    const versionPenalty = versionMismatchPenalty(track.title, title);
    const syncedBonus = rec.syncedLyrics && driftedSyncedPenalty === 0 ? 0.04 : 0;

    const confidence = Math.max(
      0,
      Math.min(
        1,
        titleScore * 0.52 +
          artistScore * 0.34 +
          durScore +
          versionPenalty +
          driftedSyncedPenalty +
          syncedBonus +
          exactBonus
      )
    );

    candidates.push({
      id: String(rec.id ?? key),
      title,
      artist,
      album,
      durationSec: dur,
      syncedLyrics: rec.syncedLyrics ?? null,
      plainLyrics: rec.plainLyrics ?? null,
      confidence,
    });
  };

  if (hasRealArtist) {
    try {
      const params = new URLSearchParams({
        track_name: track.title,
        artist_name: track.artist,
      });
      if (track.duration > 5) {
        params.set('duration', String(Math.round(track.duration)));
      }
      const getRes = await throttledFetch(`https://lrclib.net/api/get?${params.toString()}`, {
        signal,
      });
      if (getRes.ok) {
        const rec = (await getRes.json()) as LrcLibRecord;
        const dur = Number(rec.duration) || 0;
        const exactMatch =
          track.duration <= 10 || dur <= 10 || Math.abs(dur - track.duration) <= 8;
        pushRecord(rec, exactMatch ? 0.1 : 0);
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
    }
  }

  const searchQuery = hasRealArtist ? `${track.artist} ${track.title}` : track.title;
  try {
    const res = await throttledFetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(searchQuery)}`,
      { signal }
    );
    if (res.ok) {
      const list = (await res.json()) as LrcLibRecord[];
      if (Array.isArray(list)) {
        for (const rec of list) {
          pushRecord(rec, 0);
        }
      }
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    if (candidates.length === 0) throw err;
  }

  candidates.sort((a, b) => b.confidence - a.confidence);
  return candidates.slice(0, 8);
}

export const LYRICS_CONFIDENCE_THRESHOLD = 0.86;

import type { ArtworkCandidate, Track } from '../types/audio';
import { throttledFetch } from './networkQueue';

const VERSION_TAGS = [
  'remix',
  'live',
  'acoustic',
  'instrumental',
  'karaoke',
  'cover',
  'slowed',
  'sped up',
  'nightcore',
  'extended',
  'radio edit',
  'demo',
  'vip',
  'rework',
  'dub',
  'mashup',
  'tribute',
] as const;

function normalizeForCompare(str: string): string {
  return str
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractVersionTags(str: string): Set<string> {
  const lower = str.toLowerCase();
  const found = new Set<string>();
  for (const tag of VERSION_TAGS) {
    const escaped = tag.replace(/\s+/g, '\\s+');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
      found.add(tag);
    }
  }
  return found;
}

function versionMismatchPenalty(a: string, b: string): number {
  const tagsA = extractVersionTags(a);
  const tagsB = extractVersionTags(b);
  if (tagsA.size === 0 && tagsB.size === 0) return 0;
  let diff = 0;
  for (const t of tagsA) if (!tagsB.has(t)) diff++;
  for (const t of tagsB) if (!tagsA.has(t)) diff++;
  return diff > 0 ? -0.35 : 0.04;
}

function tokenSimilarity(a: string, b: string): number {
  const na = normalizeForCompare(a);
  const nb = normalizeForCompare(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.85;

  const setA = new Set(na.split(' '));
  const setB = new Set(nb.split(' '));
  let overlap = 0;
  for (const tok of setA) {
    if (setB.has(tok)) overlap++;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : overlap / union;
}

function computeConfidence(
  track: Track,
  title: string,
  artist: string,
  durationSec: number
): number {
  const titleScore = tokenSimilarity(track.title, title);
  const hasRealArtist =
    track.artist.trim().length > 0 && track.artist.toLowerCase() !== 'local artist';
  const artistScore = hasRealArtist ? tokenSimilarity(track.artist, artist) : 0.35;

  let durationBonus = 0;
  let durationOk = true;
  if (track.duration > 10 && durationSec > 10) {
    const diff = Math.abs(track.duration - durationSec);
    if (diff <= 3) durationBonus = 0.08;
    else if (diff <= 8) durationBonus = 0.03;
    else if (diff > 45) {
      durationBonus = -0.38;
      durationOk = false;
    } else if (diff > 20) {
      durationBonus = -0.22;
      durationOk = false;
    }
  }

  const versionPenalty = versionMismatchPenalty(track.title, title);
  // Require artist agreement (or exact title + duration within 8s) for confident auto-save
  const missingArtistPenalty =
    !hasRealArtist && !(titleScore >= 0.99 && durationOk) ? -0.18 : 0;

  return Math.max(
    0,
    Math.min(
      1,
      titleScore * 0.56 +
        artistScore * 0.38 +
        durationBonus +
        versionPenalty +
        missingArtistPenalty +
        0.02
    )
  );
}

function upgradeArtworkUrl(url: string): string {
  return url
    .replace(/100x100bb/i, '600x600bb')
    .replace(/100x100/i, '600x600');
}

interface ItunesResultItem {
  trackId?: number;
  collectionId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  trackTimeMillis?: number;
}

/**
 * Searches the free iTunes Search API using the track's cleaned title & artist.
 * Rate-limited with automatic 429/503 exponential backoff.
 */
export async function searchItunesArtwork(
  track: Track,
  signal?: AbortSignal
): Promise<ArtworkCandidate[]> {
  const hasRealArtist =
    track.artist.trim().length > 0 && track.artist.toLowerCase() !== 'local artist';
  const term = hasRealArtist ? `${track.artist} ${track.title}` : track.title;
  const endpoint = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=8`;

  const response = await throttledFetch(endpoint, { signal });
  if (!response.ok) {
    throw new Error(`iTunes lookup failed (${response.status})`);
  }

  const data = (await response.json()) as { results?: ItunesResultItem[] };
  const results = Array.isArray(data.results) ? data.results : [];

  const seen = new Set<string>();
  const candidates: ArtworkCandidate[] = [];

  for (const item of results) {
    if (!item.artworkUrl100) continue;
    const highRes = upgradeArtworkUrl(item.artworkUrl100);
    if (seen.has(highRes)) continue;
    seen.add(highRes);

    const title = item.trackName ?? track.title;
    const artist = item.artistName ?? track.artist;
    const album = item.collectionName ?? 'Single';
    const durationSec = item.trackTimeMillis ? item.trackTimeMillis / 1000 : 0;
    const confidence = computeConfidence(track, title, artist, durationSec);

    candidates.push({
      id: String(item.trackId ?? item.collectionId ?? highRes),
      title,
      artist,
      album,
      artworkUrl: highRes,
      thumbUrl: item.artworkUrl100,
      durationSec,
      confidence,
    });
  }

  candidates.sort((a, b) => b.confidence - a.confidence);
  return candidates.slice(0, 6);
}

/**
 * Downscales & caches artwork as a lightweight data URL for offline IndexedDB use.
 * Prevents oversized images from bloating memory or storage on low-end tablets.
 */
export async function cacheArtworkOffline(artworkUrl: string): Promise<string> {
  try {
    const res = await throttledFetch(artworkUrl);
    if (!res.ok) return artworkUrl;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return artworkUrl;

    // Downscale images larger than 512px via offscreen canvas to cap RAM use
    if (typeof createImageBitmap === 'function' && typeof document !== 'undefined') {
      try {
        const bmp = await createImageBitmap(blob);
        const maxDim = 512;
        if (bmp.width > maxDim || bmp.height > maxDim) {
          const scale = maxDim / Math.max(bmp.width, bmp.height);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(bmp.width * scale));
          canvas.height = Math.max(1, Math.round(bmp.height * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
            bmp.close();
            return canvas.toDataURL('image/jpeg', 0.84);
          }
        }
        bmp.close();
      } catch {
        // Fallback to raw DataURL below
      }
    }

    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
          resolve(reader.result);
        } else {
          resolve(artworkUrl);
        }
      };
      reader.onerror = () => resolve(artworkUrl);
      reader.readAsDataURL(blob);
    });
  } catch {
    return artworkUrl;
  }
}

export const ARTWORK_CONFIDENCE_THRESHOLD = 0.85;

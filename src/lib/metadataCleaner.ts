import type { CleanedMetadata } from '../types/audio';

const UNKNOWN_VALUES = new Set([
  '',
  '<unknown>',
  'unknown',
  'unknown artist',
  'unknown album',
  'unknown title',
  'various',
  'n/a',
  'none',
  'null',
  'untitled',
]);

const NOISE_BRACKET_PATTERNS: RegExp[] = [
  // Bitrates & quality tags in parens or brackets: (256k), [320kbps], (128 kbps), (FLAC), (Lossless)
  /\s*[\[(]\s*(?:\d{2,4}\s*k(?:bps)?|flac|wav|mp3|aac|m4a|hq|hd|uhd|4k|8k|24\s*bit|16\s*bit|lossless|high\s*quality|mastered|master|remaster(?:ed)?(?:\s*\d{4})?)\s*[\])]/gi,
  // Video / lyric / promo tags in parens or brackets
  /\s*[\[(]\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric(?:s)?\s*video|visualizer|track)|music\s*video|audio\s*only|audio|lyrics?|lyric\s*video|visualizer|explicit|clean(?:\s*version)?|radio\s*edit|full\s*(?:song|track|audio)|free\s*download|download|mp3\s*download|new\s*song|topic|vevo|hd\s*video|sub(?:titles)?)\s*[\])]/gi,
  // Site rip stamps like [www.example.com] or (ytmp3.cc)
  /\s*[\[(]\s*(?:www\.|[a-z0-9-]+\.(?:com|net|org|cc|io|co))\S*\s*[\])]/gi,
];

const TRAILING_NOISE_PATTERNS: RegExp[] = [
  /\s*[-–—|]\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric(?:s)?\s*video|visualizer)|lyric\s*video|audio\s*only|hd|hq|\d{2,4}\s*k(?:bps)?)\s*$/gi,
  /\s+\b(?:official\s+(?:music\s+)?video|official\s+audio|lyric\s+video|visualizer|\d{2,4}\s*kbps|\d{2,4}k)\b\s*$/gi,
];

const EXTENSION_REGEX = /\.(?:mp3|flac|wav|m4a|aac|ogg|opus|wma|aiff|alac|webm)$/i;
const LEADING_TRACK_NUMBER_REGEX = /^(?:\d{1,3}[\s._-]+(?=[a-zA-Z])|\(\d{1,3}\)\s*|\[\d{1,3}\]\s*)/;

function isUnknownTag(value?: string | null): boolean {
  if (!value) return true;
  const normalized = value.trim().toLowerCase();
  if (!normalized) return true;
  return UNKNOWN_VALUES.has(normalized) || normalized.includes('<unknown>');
}

function collapseWhitespace(input: string): string {
  return input.replace(/\s+/g, ' ').replace(/^[\s\-–—_.,]+|[\s\-–—_.,]+$/g, '').trim();
}

function stripNoise(input: string): string {
  let out = input;

  // Replace underscores with spaces first so bracket/trailing regexes match cleanly
  out = out.replace(/_/g, ' ');

  // Remove dotted separators if there are no normal spaces (e.g. "Artist.Song.Name.256k")
  if (!out.includes(' ') && out.includes('.')) {
    out = out.replace(/\.+/g, ' ');
  }

  for (const pattern of NOISE_BRACKET_PATTERNS) {
    out = out.replace(pattern, ' ');
  }

  // Repeat trailing noise stripping in case multiple tags were stacked (e.g. "Song Official Video 256k")
  let prev = '';
  while (out !== prev) {
    prev = out;
    for (const pattern of TRAILING_NOISE_PATTERNS) {
      out = out.replace(pattern, ' ');
    }
  }

  // Remove empty parentheses or brackets left behind
  out = out.replace(/\(\s*\)|\[\s*\]/g, ' ');

  return collapseWhitespace(out);
}

function smartTitleCase(text: string): string {
  // Only apply light casing fix if the entire string is lowercase
  if (text !== text.toLowerCase()) return text;
  const minor = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'so', 'the', 'to', 'up', 'yet', 'vs', 'feat', 'ft']);
  return text
    .split(' ')
    .map((word, index) => {
      if (!word) return word;
      if (index > 0 && minor.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function splitArtistAndTitle(text: string): { artist?: string; title: string } | null {
  const match = text.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (!match) return null;

  const left = collapseWhitespace(match[1]);
  const right = collapseWhitespace(match[2]);

  if (left.length < 2 || right.length < 2) return null;
  // Avoid splitting purely numeric prefixes that slipped through
  if (/^\d+$/.test(left)) return null;

  return { artist: left, title: right };
}

/**
 * Cleans song title, artist, and album strictly for display purposes.
 * Never modifies or renames underlying files on disk.
 */
export function cleanTrackMetadata(params: {
  fileName: string;
  rawTitle?: string | null;
  rawArtist?: string | null;
  rawAlbum?: string | null;
  folderPath?: string | null;
}): CleanedMetadata {
  const baseFile = params.fileName.replace(EXTENSION_REGEX, '');
  const withoutTrackNo = baseFile.replace(LEADING_TRACK_NUMBER_REGEX, '');
  const cleanedFile = stripNoise(withoutTrackNo);

  const hasTagTitle = !isUnknownTag(params.rawTitle);
  const hasTagArtist = !isUnknownTag(params.rawArtist);
  const hasTagAlbum = !isUnknownTag(params.rawAlbum);

  let title = hasTagTitle ? stripNoise(params.rawTitle!) : cleanedFile;
  let artist = hasTagArtist ? stripNoise(params.rawArtist!) : '';
  let album = hasTagAlbum ? stripNoise(params.rawAlbum!) : '';
  let didSplitArtistTitle = false;

  // Support "Artist - Album - Title" when artist/album tags are missing
  const tripleParts = title.split(/\s+[-–—]\s+/).map(collapseWhitespace).filter(Boolean);
  if (tripleParts.length === 3 && !/^\d+$/.test(tripleParts[0])) {
    if (!artist) artist = tripleParts[0];
    if (!album) album = tripleParts[1];
    title = tripleParts[2];
    didSplitArtistTitle = true;
  } else {
    // Try splitting "Artist - Title" when artist tag is missing/unknown OR title clearly embeds it
    const split = splitArtistAndTitle(title);

    if (split) {
      const artistMatchesTag =
        artist.length > 0 && split.artist?.toLowerCase() === artist.toLowerCase();
      if (!artist || artistMatchesTag) {
        artist = split.artist ?? artist;
        title = split.title;
        didSplitArtistTitle = true;
      }
    } else if (!artist) {
      // Even if tag title existed without artist, inspect the filename for "Artist - Title"
      const fileSplit = splitArtistAndTitle(cleanedFile);
      if (fileSplit) {
        artist = fileSplit.artist ?? '';
        if (!hasTagTitle) {
          title = fileSplit.title;
        }
        didSplitArtistTitle = true;
      }
    }
  }

  // Fallback to folder path hints (e.g. /Music/Artist/Album) when artist or album is still missing
  if ((!artist || !album) && params.folderPath) {
    const segs = params.folderPath
      .split(/[\\/]/)
      .map((s) => s.trim())
      .filter((s) => s && !['music', 'audio', 'downloads', 'download', 'storage', 'emulated', '0', 'podcasts'].includes(s.toLowerCase()));
    if (segs.length >= 2) {
      if (!album) album = stripNoise(segs[segs.length - 1]);
      if (!artist) artist = stripNoise(segs[segs.length - 2]);
    } else if (segs.length === 1 && !album) {
      album = stripNoise(segs[0]);
    }
  }

  // Strip any leading track number that remained inside a raw title tag
  title = collapseWhitespace(title.replace(LEADING_TRACK_NUMBER_REGEX, ''));

  const finalTitle = smartTitleCase(title) || 'Untitled track';
  const finalArtist = smartTitleCase(artist) || 'Local artist';
  const finalAlbum = album && !isUnknownTag(album) ? smartTitleCase(album) : 'On this device';

  return {
    title: finalTitle,
    artist: finalArtist,
    album: finalAlbum,
    didSplitArtistTitle,
  };
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

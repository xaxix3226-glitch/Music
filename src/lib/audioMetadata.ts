export interface ParsedEmbeddedTags {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  year?: number;
  artworkUrl?: string;
  replayGainDb?: number;
}

function readSynchsafeInt(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function decodeTextFrame(bytes: Uint8Array): string {
  if (bytes.length <= 1) return '';
  const encoding = bytes[0];
  const payload = bytes.subarray(1);
  try {
    if (encoding === 0) {
      return new TextDecoder('iso-8859-1').decode(payload).replace(/\0+$/g, '').trim();
    }
    if (encoding === 1 || encoding === 2) {
      return new TextDecoder('utf-16').decode(payload).replace(/\0+$/g, '').trim();
    }
    return new TextDecoder('utf-8').decode(payload).replace(/\0+$/g, '').trim();
  } catch {
    return '';
  }
}

function decodeTxxxFrame(bytes: Uint8Array): { desc: string; value: string } | null {
  if (bytes.length <= 2) return null;
  const encoding = bytes[0];
  const payload = bytes.subarray(1);
  try {
    const decoded =
      encoding === 0
        ? new TextDecoder('iso-8859-1').decode(payload)
        : encoding === 1 || encoding === 2
          ? new TextDecoder('utf-16').decode(payload)
          : new TextDecoder('utf-8').decode(payload);
    const parts = decoded.split('\0');
    const desc = (parts[0] || '').trim().toUpperCase();
    const value = (parts[1] || '').trim();
    return { desc, value };
  } catch {
    return null;
  }
}

function parseReplayGainDb(raw: string): number | undefined {
  const match = raw.match(/([+-]?\d+(?:\.\d+)?)\s*dB/i);
  if (!match) return undefined;
  const val = parseFloat(match[1]);
  return Number.isFinite(val) ? Math.max(-18, Math.min(18, val)) : undefined;
}

function decodeApicFrame(bytes: Uint8Array): string | undefined {
  if (bytes.length < 4) return undefined;
  const encoding = bytes[0];
  let cursor = 1;

  // Read MIME type (null-terminated ISO-8859-1)
  let mimeEnd = cursor;
  while (mimeEnd < bytes.length && bytes[mimeEnd] !== 0) {
    mimeEnd++;
  }
  const mime =
    new TextDecoder('iso-8859-1').decode(bytes.subarray(cursor, mimeEnd)) || 'image/jpeg';
  cursor = mimeEnd + 2; // skip null terminator + picture type byte

  // Skip description (null-terminated in frame encoding)
  if (encoding === 1 || encoding === 2) {
    while (cursor + 1 < bytes.length && !(bytes[cursor] === 0 && bytes[cursor + 1] === 0)) {
      cursor += 2;
    }
    cursor += 2;
  } else {
    while (cursor < bytes.length && bytes[cursor] !== 0) {
      cursor++;
    }
    cursor += 1;
  }

  if (cursor >= bytes.length) return undefined;
  const imageBytes = bytes.slice(cursor);
  if (imageBytes.length < 64) return undefined;

  const blob = new Blob([imageBytes], { type: mime.includes('/') ? mime : 'image/jpeg' });
  return URL.createObjectURL(blob);
}

/**
 * Lightweight ID3v2.3 / ID3v2.4 metadata + cover art + ReplayGain reader for local MP3 files.
 * Reads only the initial header slice to remain fast on low-end devices.
 */
export async function parseAudioTags(file: File): Promise<ParsedEmbeddedTags> {
  const result: ParsedEmbeddedTags = {};
  if (!file.name.toLowerCase().endsWith('.mp3') && !file.type.includes('mpeg')) {
    return result;
  }

  try {
    // Read up to 2.5 MB from the start so embedded album covers are captured cleanly
    const slice = file.slice(0, Math.min(file.size, 2_621_440));
    const buffer = await slice.arrayBuffer();
    if (buffer.byteLength < 10) return result;

    const view = new DataView(buffer);
    const id =
      String.fromCharCode(view.getUint8(0)) +
      String.fromCharCode(view.getUint8(1)) +
      String.fromCharCode(view.getUint8(2));

    if (id !== 'ID3') return result;

    const majorVersion = view.getUint8(3);
    if (majorVersion < 3 || majorVersion > 4) return result;

    const tagSize = readSynchsafeInt(view, 6);
    const limit = Math.min(buffer.byteLength, 10 + tagSize);
    let offset = 10;

    while (offset + 10 <= limit) {
      const frameId =
        String.fromCharCode(view.getUint8(offset)) +
        String.fromCharCode(view.getUint8(offset + 1)) +
        String.fromCharCode(view.getUint8(offset + 2)) +
        String.fromCharCode(view.getUint8(offset + 3));

      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

      const frameSize =
        majorVersion === 4
          ? readSynchsafeInt(view, offset + 4)
          : view.getUint32(offset + 4, false);

      if (frameSize <= 0 || offset + 10 + frameSize > buffer.byteLength) break;

      const frameBytes = new Uint8Array(buffer, offset + 10, frameSize);

      if (frameId === 'TIT2' && !result.title) {
        result.title = decodeTextFrame(frameBytes);
      } else if (frameId === 'TPE1' && !result.artist) {
        result.artist = decodeTextFrame(frameBytes);
      } else if (frameId === 'TALB' && !result.album) {
        result.album = decodeTextFrame(frameBytes);
      } else if (frameId === 'TCON' && !result.genre) {
        const rawGenre = decodeTextFrame(frameBytes).replace(/^\(\d+\)\s*/, '').trim();
        if (rawGenre) result.genre = rawGenre;
      } else if ((frameId === 'TYER' || frameId === 'TDRC') && !result.year) {
        const match = decodeTextFrame(frameBytes).match(/\b(19|20)\d{2}\b/);
        if (match) result.year = parseInt(match[0], 10);
      } else if (frameId === 'APIC' && !result.artworkUrl) {
        result.artworkUrl = decodeApicFrame(frameBytes);
      } else if (frameId === 'TXXX' && result.replayGainDb === undefined) {
        const pair = decodeTxxxFrame(frameBytes);
        if (
          pair &&
          (pair.desc === 'REPLAYGAIN_TRACK_GAIN' || pair.desc === 'REPLAYGAIN_ALBUM_GAIN')
        ) {
          const parsed = parseReplayGainDb(pair.value);
          if (parsed !== undefined) result.replayGainDb = parsed;
        }
      }

      offset += 10 + frameSize;
    }
  } catch {
    // Gracefully fall back to filename cleaning when tags are unreadable
  }

  return result;
}

export function probeAudioDuration(audioUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    audio.preload = 'metadata';
    const done = (val: number) => {
      audio.src = '';
      resolve(Number.isFinite(val) ? val : 0);
    };
    audio.onloadedmetadata = () => done(audio.duration);
    audio.onerror = () => done(0);
    audio.src = audioUrl;
  });
}

export function detectFormatLabel(fileName: string): string {
  const ext = fileName.split('.').pop()?.toUpperCase();
  if (!ext || ext.length > 5) return 'AUDIO';
  return ext;
}

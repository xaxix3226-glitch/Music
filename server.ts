import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEM_MODEL = 'gemini-3.8-flash';
const isProd = process.env.NODE_ENV === 'production';

type SongItem = { title: string; artist: string };
type ApiErrorLike = { status?: unknown; statusCode?: unknown; message?: unknown };
type RawPlaylistLike = {
  name?: unknown;
  reason?: unknown;
  coverColor?: unknown;
  coverAccent?: unknown;
  songs?: unknown;
};

const app = express();
app.use(express.json({ limit: '512kb' }));

function normalizeSongKey(title: string, artist: string): string {
  const clean = (value: string): string =>
    String(value || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s*[\[(][^)\]]*(?:feat\.?|ft\.?|remaster|official|lyric|audio|video)[^)\]]*[\])]/gi, '')
      .replace(/\b(?:feat\.?|ft\.?)\s+.+$/i, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  return `${clean(artist)}::${clean(title)}`;
}

// Safe muted deep charcoal-friendly palette pairs (no orange-and-black)
const SAFE_COVER_PAIRS: ReadonlyArray<[string, string]> = [
  ['#1d3540', '#7faec4'], // slate teal
  ['#242f44', '#8ba5d6'], // dusk blue
  ['#24362f', '#7eb59d'], // muted sage
  ['#30263d', '#b294cf'], // soft violet
  ['#3b2530', '#cf8ea5'], // dusty rose
  ['#1f3338', '#6fb7b5'], // quiet cyan
  ['#2b3042', '#9ca8cf'], // periwinkle
];

function isValidHex(color: unknown): color is string {
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color.trim());
}

function isOrangeHue(hex: string): boolean {
  if (!isValidHex(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 0.18) return false;
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = Math.round(h * 60);
  if (h < 0) h += 360;
  return h >= 12 && h <= 46;
}

function pickSafeCover(
  rawBg: unknown,
  rawAccent: unknown,
  index: number
): { coverColor: string; coverAccent: string } {
  const fallback = SAFE_COVER_PAIRS[index % SAFE_COVER_PAIRS.length];
  const bg = isValidHex(rawBg) && !isOrangeHue(rawBg) ? rawBg.trim() : fallback[0];
  const ac = isValidHex(rawAccent) && !isOrangeHue(rawAccent) ? rawAccent.trim() : fallback[1];
  return { coverColor: bg, coverAccent: ac };
}

function createGeminiClient(userKey?: string): GoogleGenAI | null {
  // A key entered in Settings takes priority over the server's own key.
  const apiKey = userKey?.trim() || process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeSongList(raw: unknown, maxItems: number): SongItem[] {
  if (!Array.isArray(raw)) return [];
  const out: SongItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { title?: unknown; artist?: unknown };
    const title = String(rec.title ?? '').trim().slice(0, 120);
    const artist = String(rec.artist ?? '').trim().slice(0, 120);
    if (!title || !artist) continue;
    out.push({ title, artist });
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeExcludeKeys(raw: unknown, maxItems: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const str = String(item ?? '').trim().slice(0, 200);
    if (!str) continue;
    out.push(str);
    if (out.length >= maxItems) break;
  }
  return out;
}

const GEM_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    playlists: {
      type: 'array',
      description: 'Exactly 5 recommended playlists tailored to the listener.',
      items: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Concise, evocative playlist name (2-5 words).',
          },
          reason: {
            type: 'string',
            description: 'Short one-sentence reason connecting this playlist to the listener.',
          },
          coverColor: {
            type: 'string',
            description: 'Deep muted hex background colour, never orange (e.g. #1d3540).',
          },
          coverAccent: {
            type: 'string',
            description: 'Soft accent hex colour, never orange (e.g. #7faec4).',
          },
          songs: {
            type: 'array',
            description: '8 to 10 real, existing songs with accurate title and artist.',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                artist: { type: 'string' },
              },
              required: ['title', 'artist'],
            },
          },
        },
        required: ['name', 'reason', 'coverColor', 'coverAccent', 'songs'],
      },
    },
  },
  required: ['playlists'],
};

async function callGeminiOnce(ai: GoogleGenAI, topSongs: SongItem[], excludeList: string[]) {
  const topLines = topSongs.map((s: SongItem, i: number) => `${i + 1}. "${s.title}" — ${s.artist}`).join('\n');
  const excludeBlock =
    excludeList.length > 0
      ? `\n\nDo NOT include any of these previously suggested songs (skip exact and slight variants):\n${excludeList
          .slice(-250)
          .map((k: string) => {
            const parts = k.split('::');
            return parts.length === 2 ? `- "${parts[1]}" by ${parts[0]}` : `- ${k}`;
          })
          .join('\n')}`
      : '';

  const prompt = `Here are my ${topSongs.length} most played songs over the last 14 days (titles and artists only):\n${topLines}${excludeBlock}\n\nCurate exactly 5 distinct weekly recommendation playlists with real, existing songs I should add to my library. Avoid repeating songs across playlists and never repeat any excluded song. Give each playlist a concise name, a short 1-sentence reason, and calm deep-toned hex cover colours (no orange).`;

  return await ai.interactions.create({
    model: GEM_MODEL,
    system_instruction:
      'You are Gem, a quiet music curator inside an offline audio player. Respond strictly with valid JSON matching the schema. Recommend only real, well-attested songs by real artists. Never include orange hex colours. Keep playlist names concise and reasons warm, grounded, and one sentence long.',
    input: prompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: GEM_RESPONSE_SCHEMA,
    },
  });
}

app.post('/api/gem/recommendations', async (req, res) => {
  try {
    const ai = createGeminiClient(req.get('x-gemini-key'));
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const topSongs = sanitizeSongList(req.body?.topSongs, 20);
    if (topSongs.length === 0) {
      res.status(400).json({
        error: 'No listening history provided.',
      });
      return;
    }

    const excludeKeys = sanitizeExcludeKeys(req.body?.excludeKeys, 400);
    const excludeSet = new Set(excludeKeys.map((k: string) => k.toLowerCase()));
    const topSet = new Set(topSongs.map((s: SongItem) => normalizeSongKey(s.title, s.artist)));

    let interaction;
    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        interaction = await callGeminiOnce(ai, topSongs, excludeKeys);
        break;
      } catch (err: unknown) {
        lastErr = err;
        const errObj = err && typeof err === 'object' ? (err as ApiErrorLike) : {};
        const status = Number(errObj.status ?? errObj.statusCode ?? 0);
        if (attempt === 0 && (status === 429 || status >= 500 || status === 0)) {
          await new Promise((resolve) => setTimeout(resolve, 900));
          continue;
        }
        throw err;
      }
    }

    if (!interaction) {
      throw lastErr || new Error('Empty response from Gemini');
    }

    const rawText = (interaction.output_text || '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty recommendation response.' });
      return;
    }

    let parsed: { playlists?: unknown };
    try {
      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();
      parsed = JSON.parse(cleaned) as { playlists?: unknown };
    } catch {
      res.status(502).json({ error: 'Could not parse Gemini recommendation JSON.' });
      return;
    }

    const rawPlaylists = Array.isArray(parsed?.playlists)
      ? (parsed.playlists as RawPlaylistLike[])
      : [];
    if (rawPlaylists.length === 0) {
      res.status(502).json({ error: 'No playlists returned by Gemini.' });
      return;
    }

    const usedInBatch = new Set<string>();
    const updatedAt = Date.now();
    const preliminary = rawPlaylists.slice(0, 5).map((pl: RawPlaylistLike, idx: number) => {
      const name = String(pl?.name || `Weekly Pick ${idx + 1}`).trim().slice(0, 64);
      const reason = String(pl?.reason || 'Inspired by your recent listening.').trim().slice(0, 200);
      const { coverColor, coverAccent } = pickSafeCover(pl?.coverColor, pl?.coverAccent, idx);

      const candidateSongs = sanitizeSongList(pl?.songs, 16);
      const songs: SongItem[] = [];
      for (const s of candidateSongs) {
        const key = normalizeSongKey(s.title, s.artist);
        if (!key || key === '::') continue;
        if (excludeSet.has(key) || usedInBatch.has(key) || topSet.has(key)) continue;
        usedInBatch.add(key);
        songs.push(s);
        if (songs.length >= 12) break;
      }

      return {
        id: `gem-${updatedAt}-${idx}`,
        name,
        reason,
        coverColor,
        coverAccent,
        songs,
      };
    });

    // Verify songs actually exist via iTunes Search API (prevents invented/hallucinated tracks).
    // If iTunes is unreachable or rate-limits, keep candidates rather than breaking offline use.
    const verifyCache = new Map<string, boolean | null>();
    const verifySongExists = async (song: SongItem): Promise<boolean | null> => {
      const cacheKey = normalizeSongKey(song.title, song.artist);
      if (verifyCache.has(cacheKey)) return verifyCache.get(cacheKey) ?? null;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2800);
      try {
        const term = encodeURIComponent(`${song.artist} ${song.title}`);
        const resp = await fetch(
          `https://itunes.apple.com/search?term=${term}&entity=song&limit=5`,
          { signal: controller.signal }
        );
        if (resp.status === 429 || !resp.ok) {
          verifyCache.set(cacheKey, null);
          return null;
        }
        const json = (await resp.json()) as {
          results?: Array<{ trackName?: string; artistName?: string }>;
        };
        const results = Array.isArray(json.results) ? json.results : [];
        const normTitle = normalizeSongKey(song.title, '').split('::')[1] ?? '';
        const normArtist = normalizeSongKey('', song.artist).split('::')[0] ?? '';
        const matched = results.some((r) => {
          const rt = normalizeSongKey(r.trackName || '', '').split('::')[1] ?? '';
          const ra = normalizeSongKey('', r.artistName || '').split('::')[0] ?? '';
          const titleMatch = Boolean(rt && normTitle && (rt === normTitle || rt.includes(normTitle) || normTitle.includes(rt)));
          const artistMatch = Boolean(ra && normArtist && (ra === normArtist || ra.includes(normArtist) || normArtist.includes(ra)));
          return titleMatch && artistMatch;
        });
        verifyCache.set(cacheKey, matched);
        return matched;
      } catch {
        verifyCache.set(cacheKey, null);
        return null;
      } finally {
        clearTimeout(timeout);
      }
    };

    const verifiedKeys: string[] = [];
    const playlists = [];
    let unverifiedWarning = false;
    for (const pl of preliminary) {
      const kept: SongItem[] = [];
      // Verify sequentially in tiny batches of 3 to avoid tripping iTunes rate limits
      for (let i = 0; i < pl.songs.length && kept.length < 10; i += 3) {
        const slice = pl.songs.slice(i, i + 3);
        const statuses = await Promise.all(slice.map((s) => verifySongExists(s)));
        for (let j = 0; j < slice.length && kept.length < 10; j++) {
          const status = statuses[j];
          if (status === true) {
            kept.push(slice[j]);
            verifiedKeys.push(normalizeSongKey(slice[j].title, slice[j].artist));
          } else if (status === null) {
            unverifiedWarning = true;
            kept.push(slice[j]);
            verifiedKeys.push(normalizeSongKey(slice[j].title, slice[j].artist));
          }
          // status === false => confirmed hallucination / non-existent song, dropped
        }
      }
      playlists.push({
        ...pl,
        songs: kept.length > 0 ? kept : pl.songs.slice(0, 6),
      });
    }

    const newSeenKeys = Array.from(new Set(verifiedKeys.length > 0 ? verifiedKeys : Array.from(usedInBatch)));
    res.json({
      model: GEM_MODEL,
      updatedAt,
      playlists,
      newSeenKeys,
      verified: !unverifiedWarning,
    });
  } catch (err: unknown) {
    const errObj = err && typeof err === 'object' ? (err as ApiErrorLike) : {};
    const status = Number(errObj.status ?? errObj.statusCode ?? 502);
    const httpStatus = status >= 400 && status < 600 ? status : 502;
    const message =
      errObj.message !== undefined
        ? String(errObj.message)
        : 'Unable to fetch weekly recommendations.';
    res.status(httpStatus).json({ error: message });
  }
});

async function startServer(): Promise<void> {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        next();
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Coda server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

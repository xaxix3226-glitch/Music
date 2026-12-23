import type {
  AppSettings,
  CustomEqPreset,
  EqPresetId,
  EqSettings,
  GemWeekState,
  HeadsetAction,
  IgnoreShorterOption,
  InactivityMinutes,
  LibrarySort,
  Playlist,
  PlayEvent,
  ResumeState,
  SavedLyrics,
  SortDirection,
  StartScreenOption,
  TrackEdit,
  TrackStats,
} from '../types/audio';

const DB_NAME = 'coda_offline_store';
const DB_VERSION = 1;
const STORE_KV = 'kv';

const KEY_PLAYLISTS = 'playlists_v1';
const KEY_LYRICS = 'lyrics_v1';
const KEY_ARTWORK = 'artwork_v1';
const KEY_EQ = 'eq_v1';
const KEY_FAVORITES = 'favorites_v1';
const KEY_PODCAST_POS = 'podcast_pos_v1';
const KEY_TRACK_STATS = 'track_stats_v1';
const KEY_RESUME = 'resume_v1';
const KEY_TRACK_EDITS = 'track_edits_v1';
const KEY_PLAY_EVENTS = 'play_events_v1';
const KEY_HIDDEN_IDS = 'hidden_track_ids_v1';
const KEY_LOUDNESS = 'loudness_cache_v1';
const KEY_SETTINGS = 'settings_v1';
const KEY_GEM = 'gem_v1';

const VALID_PRESETS: EqPresetId[] = [
  'flat',
  'bass',
  'vocal',
  'rock',
  'pop',
  'jazz',
  'classical',
  'hiphop',
  'custom',
];
const VALID_IGNORE_MIN: IgnoreShorterOption[] = [0, 2, 3, 4, 5, 6];
const VALID_SORTS: LibrarySort[] = [
  'default',
  'title',
  'artist',
  'album',
  'folder',
  'date_added',
  'date_modified',
  'duration',
  'size',
  'year',
  'play_count',
  'random',
];
const VALID_HEADSET_ACTIONS: HeadsetAction[] = [
  'next',
  'previous',
  'play_pause',
  'forward_30',
  'back_15',
  'none',
];
const VALID_INACTIVITY: InactivityMinutes[] = [0, 30, 60, 90];
const VALID_START_SCREENS: StartScreenOption[] = [
  'home',
  'tracks',
  'podcasts',
  'playlists',
  'gem',
];

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export const SCHEMA_VERSION = 2;
const KEY_PODCAST_OVERRIDES = 'podcast_overrides_v1';
const KEY_PLAYLISTS_BACKUP = 'playlists_backup_v1';

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) {
    try {
      const raw = window.localStorage.getItem(`coda_idb_${key}`);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      try {
        const raw = window.localStorage.getItem(`coda_idb_${key}`);
        if (raw) window.localStorage.setItem(`coda_corrupt_${key}_${Date.now()}`, raw);
      } catch {
        // Ignore backup error
      }
      return null;
    }
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  if (!db) {
    try {
      window.localStorage.setItem(`coda_idb_${key}`, JSON.stringify(value));
    } catch {
      // Ignore quota exceeded
    }
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadPlaylists(): Promise<Playlist[]> {
  const primary = await idbGet<Playlist[]>(KEY_PLAYLISTS);
  if (Array.isArray(primary)) return primary;
  // Never wipe playlists silently on an upgrade/corruption hiccup; try safety backup
  const backup = await idbGet<Playlist[]>(KEY_PLAYLISTS_BACKUP);
  return Array.isArray(backup) ? backup : [];
}

export async function savePlaylists(playlists: Playlist[]): Promise<void> {
  await idbSet(KEY_PLAYLISTS, playlists);
  if (playlists.length > 0) {
    await idbSet(KEY_PLAYLISTS_BACKUP, playlists);
  }
}

export async function loadPodcastOverrides(): Promise<string[]> {
  return (await idbGet<string[]>(KEY_PODCAST_OVERRIDES)) ?? [];
}

export async function savePodcastOverrides(ids: string[]): Promise<void> {
  await idbSet(KEY_PODCAST_OVERRIDES, ids);
}

/**
 * Stable content fingerprint so renamed or moved files retain favourites,
 * play counts, edits, and playlist memberships.
 */
export function buildTrackFingerprint(
  title: string,
  artist: string,
  durationSec: number
): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const bucket = Math.round(Math.max(0, durationSec) / 2) * 2;
  return `${norm(title)}::${norm(artist)}::${bucket}`;
}

export async function loadLyricsMap(): Promise<Record<string, SavedLyrics>> {
  return (await idbGet<Record<string, SavedLyrics>>(KEY_LYRICS)) ?? {};
}

export async function saveLyricsMap(map: Record<string, SavedLyrics>): Promise<void> {
  await idbSet(KEY_LYRICS, map);
}

export async function loadArtworkCache(): Promise<Record<string, string>> {
  return (await idbGet<Record<string, string>>(KEY_ARTWORK)) ?? {};
}

export async function saveArtworkCache(map: Record<string, string>): Promise<void> {
  await idbSet(KEY_ARTWORK, map);
}

export async function loadFavorites(): Promise<string[]> {
  return (await idbGet<string[]>(KEY_FAVORITES)) ?? [];
}

export async function saveFavorites(ids: string[]): Promise<void> {
  await idbSet(KEY_FAVORITES, ids);
}

export async function loadPodcastPositions(): Promise<Record<string, number>> {
  return (await idbGet<Record<string, number>>(KEY_PODCAST_POS)) ?? {};
}

export async function savePodcastPositions(map: Record<string, number>): Promise<void> {
  await idbSet(KEY_PODCAST_POS, map);
}

export async function loadTrackStats(): Promise<Record<string, TrackStats>> {
  return (await idbGet<Record<string, TrackStats>>(KEY_TRACK_STATS)) ?? {};
}

export async function saveTrackStats(map: Record<string, TrackStats>): Promise<void> {
  await idbSet(KEY_TRACK_STATS, map);
}

export async function loadResumeState(): Promise<ResumeState | null> {
  return await idbGet<ResumeState>(KEY_RESUME);
}

export async function saveResumeState(state: ResumeState): Promise<void> {
  await idbSet(KEY_RESUME, state);
}

export async function loadTrackEdits(): Promise<Record<string, TrackEdit>> {
  return (await idbGet<Record<string, TrackEdit>>(KEY_TRACK_EDITS)) ?? {};
}

export async function saveTrackEdits(map: Record<string, TrackEdit>): Promise<void> {
  await idbSet(KEY_TRACK_EDITS, map);
}

export async function loadPlayEvents(): Promise<PlayEvent[]> {
  return (await idbGet<PlayEvent[]>(KEY_PLAY_EVENTS)) ?? [];
}

export async function savePlayEvents(events: PlayEvent[]): Promise<void> {
  await idbSet(KEY_PLAY_EVENTS, events);
}

export async function loadHiddenTrackIds(): Promise<string[]> {
  return (await idbGet<string[]>(KEY_HIDDEN_IDS)) ?? [];
}

export async function saveHiddenTrackIds(ids: string[]): Promise<void> {
  await idbSet(KEY_HIDDEN_IDS, ids);
}

export async function loadLoudnessCache(): Promise<Record<string, number>> {
  return (await idbGet<Record<string, number>>(KEY_LOUDNESS)) ?? {};
}

export async function saveLoudnessCache(map: Record<string, number>): Promise<void> {
  await idbSet(KEY_LOUDNESS, map);
}

export async function loadGemState(): Promise<GemWeekState | null> {
  return await idbGet<GemWeekState>(KEY_GEM);
}

export async function saveGemState(state: GemWeekState | null): Promise<void> {
  await idbSet(KEY_GEM, state);
}

export const DEFAULT_SETTINGS: AppSettings = {
  fadeEnabled: true,
  crossfadeEnabled: false,
  crossfadeSeconds: 4,
  volumeLevelling: false,
  smartShuffle: true,
  hidePodcasts: false,
  podcastPromptAnswered: false,
  ignoreShorterMin: 0,
  showRaw: false,
  librarySort: 'default',
  librarySortDir: 'asc',
  resumeOnBluetoothConnect: false,
  headsetDoublePress: 'next',
  headsetTriplePress: 'previous',
  pauseAfterInactivityMin: 0,
  startScreen: 'home',
  batteryNoticeShown: false,
};

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(`coda_${KEY_SETTINGS}`);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const cfSec = Math.round(Number(parsed.crossfadeSeconds));
    const ignoreMin = Number(parsed.ignoreShorterMin) as IgnoreShorterOption;
    // Migrate legacy 'recent_added' if present in stored prefs
    const rawSort = String(parsed.librarySort ?? 'default');
    const sortVal = (rawSort === 'recent_added' ? 'date_added' : rawSort) as LibrarySort;
    const sortDir: SortDirection = parsed.librarySortDir === 'desc' ? 'desc' : 'asc';
    const doubleAction = parsed.headsetDoublePress as HeadsetAction;
    const tripleAction = parsed.headsetTriplePress as HeadsetAction;
    const inactivity = Number(parsed.pauseAfterInactivityMin) as InactivityMinutes;
    const startScreen = parsed.startScreen as StartScreenOption;

    return {
      fadeEnabled: parsed.fadeEnabled !== undefined ? Boolean(parsed.fadeEnabled) : true,
      crossfadeEnabled: Boolean(parsed.crossfadeEnabled),
      crossfadeSeconds:
        Number.isFinite(cfSec) && cfSec >= 1 && cfSec <= 12 ? cfSec : DEFAULT_SETTINGS.crossfadeSeconds,
      volumeLevelling: Boolean(parsed.volumeLevelling),
      smartShuffle: parsed.smartShuffle !== undefined ? Boolean(parsed.smartShuffle) : true,
      hidePodcasts: Boolean(parsed.hidePodcasts),
      podcastPromptAnswered: Boolean(parsed.podcastPromptAnswered),
      ignoreShorterMin: VALID_IGNORE_MIN.includes(ignoreMin) ? ignoreMin : 0,
      showRaw: Boolean(parsed.showRaw),
      librarySort: VALID_SORTS.includes(sortVal) ? sortVal : 'default',
      librarySortDir: sortDir,
      resumeOnBluetoothConnect: Boolean(parsed.resumeOnBluetoothConnect),
      headsetDoublePress: VALID_HEADSET_ACTIONS.includes(doubleAction) ? doubleAction : 'next',
      headsetTriplePress: VALID_HEADSET_ACTIONS.includes(tripleAction) ? tripleAction : 'previous',
      pauseAfterInactivityMin: VALID_INACTIVITY.includes(inactivity) ? inactivity : 0,
      startScreen: VALID_START_SCREENS.includes(startScreen) ? startScreen : 'home',
      batteryNoticeShown: Boolean(parsed.batteryNoticeShown),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(`coda_${KEY_SETTINGS}`, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export const DEFAULT_EQ: EqSettings = {
  enabled: false,
  preset: 'flat',
  activeCustomPresetId: null,
  customPresets: [],
  bandMode: 5,
  bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bassBoost: 0,
  virtualSurround: false,
};

export function loadEqSettings(): EqSettings {
  try {
    const raw = window.localStorage.getItem(`coda_${KEY_EQ}`);
    if (!raw) return DEFAULT_EQ;
    const parsed = JSON.parse(raw) as Partial<EqSettings>;
    const bands =
      Array.isArray(parsed.bands) && parsed.bands.length === 10
        ? parsed.bands.map((v) => Math.max(-12, Math.min(12, Number(v) || 0)))
        : DEFAULT_EQ.bands;
    const presetCandidate = parsed.preset as EqPresetId;
    const preset: EqPresetId = VALID_PRESETS.includes(presetCandidate) ? presetCandidate : 'flat';
    const customPresets: CustomEqPreset[] = Array.isArray(parsed.customPresets)
      ? parsed.customPresets
          .filter((cp) => cp && typeof cp.name === 'string' && Array.isArray(cp.bands) && cp.bands.length === 10)
          .map((cp) => ({
            id: String(cp.id || `cp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`),
            name: cp.name.trim().slice(0, 32) || 'Custom',
            bands: cp.bands.map((v) => Math.max(-12, Math.min(12, Number(v) || 0))),
            bassBoost: Math.max(0, Math.min(100, Number(cp.bassBoost) || 0)),
            virtualSurround: Boolean(cp.virtualSurround),
          }))
      : [];
    return {
      enabled: Boolean(parsed.enabled),
      preset,
      activeCustomPresetId:
        typeof parsed.activeCustomPresetId === 'string' ? parsed.activeCustomPresetId : null,
      customPresets,
      bandMode: parsed.bandMode === 10 ? 10 : 5,
      bands,
      bassBoost: Math.max(0, Math.min(100, Number(parsed.bassBoost) || 0)),
      virtualSurround: Boolean(parsed.virtualSurround),
    };
  } catch {
    return DEFAULT_EQ;
  }
}

export function saveEqSettings(eq: EqSettings): void {
  try {
    window.localStorage.setItem(`coda_${KEY_EQ}`, JSON.stringify(eq));
  } catch {
    // Ignore storage errors
  }
}


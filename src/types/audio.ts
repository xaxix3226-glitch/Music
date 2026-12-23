export type RepeatMode = 'off' | 'all' | 'one';

export type LibrarySort =
  | 'default'
  | 'title'
  | 'artist'
  | 'album'
  | 'folder'
  | 'date_added'
  | 'date_modified'
  | 'duration'
  | 'size'
  | 'year'
  | 'play_count'
  | 'random';

export type SortDirection = 'asc' | 'desc';

export type StartScreenOption = 'home' | 'tracks' | 'podcasts' | 'playlists' | 'gem';

export type HeadsetAction =
  | 'next'
  | 'previous'
  | 'play_pause'
  | 'forward_30'
  | 'back_15'
  | 'none';

export type InactivityMinutes = 0 | 30 | 60 | 90;

export interface AccentPalette {
  hex: string;
  rgb: string; // e.g. "127, 174, 196"
  inkHex: string; // contrasting foreground on solid accent buttons
  softRgba: string; // subtle tint wash
}

export interface Track {
  id: string;
  /** Original filename kept completely untouched */
  fileName: string;
  /** Raw tag values before display cleaning (may contain "<unknown>") */
  rawTitle?: string;
  rawArtist?: string;
  rawAlbum?: string;
  /** Cleaned values strictly for UI display */
  title: string;
  artist: string;
  album: string;
  /** Logical duration in seconds (used for >= 600s podcast classification) */
  duration: number;
  /** Artwork URL (generated image, extracted data/object URL, cached data URL, or null) */
  artworkUrl: string | null;
  /** True when user has explicitly fetched or embedded artwork, false when missing */
  hasArtwork?: boolean;
  /** Optional zoom class if cover photo has thin outer print border */
  artworkScale?: string;
  /** Playable object URL (local file or synthesized demo WAV blob) */
  audioUrl: string;
  /** If true, sample audio loops a short ambient clip while tracking full logical duration */
  virtualLoop?: boolean;
  /** Source indicator */
  source: 'library' | 'sample';
  /** Format label such as FLAC, MP3, M4A, WAV */
  formatLabel: string;
  /** Optional bitrate label for tucked-away audio details */
  bitrateLabel?: string;
  /** Precomputed or extracted fallback accent */
  fallbackAccent: string;
  /** Timestamp when track entered the library */
  addedAt?: number;
  /** Timestamp when underlying file was last modified */
  modifiedAt?: number;
  /** Release year if available */
  year?: number;
  /** Genre tag used for Stats > Favourite genres */
  genre?: string;
  /** Folder path displayed in Find Duplicates & Sort by folder */
  folderPath?: string;
  /** File size in bytes displayed in Find Duplicates & Sort by size */
  fileSize?: number;
  /** Embedded ReplayGain tag in dB if present */
  replayGainDb?: number;
}

export interface TrackEdit {
  trackId: string;
  title?: string;
  artist?: string;
  album?: string;
  artworkUrl?: string | null;
  updatedAt: number;
}

export interface TrackStats {
  playCount: number;
  lastPlayedAt: number;
}

export interface PlayEvent {
  trackId: string;
  title: string;
  artist: string;
  genre?: string;
  playedAt: number; // epoch ms
  listenedSec: number; // real seconds listened
  countedAsPlay: boolean; // true once >= 30s
}

export interface ResumeState {
  trackId: string | null;
  positionSec: number;
  queueIds: string[];
  shuffle: boolean;
  repeatMode: RepeatMode;
  speed: number;
  pitchSemitones: number;
  savedAt: number;
  shufflePlayedIds?: string[];
}

export interface AppSettings {
  fadeEnabled: boolean; // default true
  crossfadeEnabled: boolean; // default false
  crossfadeSeconds: number; // 1..12, default 4
  volumeLevelling: boolean; // default false
  smartShuffle: boolean; // default true
  hidePodcasts: boolean;
  podcastPromptAnswered: boolean;
  ignoreShorterMin: IgnoreShorterOption;
  showRaw: boolean;
  librarySort: LibrarySort;
  librarySortDir: SortDirection;
  resumeOnBluetoothConnect: boolean; // default false
  headsetDoublePress: HeadsetAction; // default 'next'
  headsetTriplePress: HeadsetAction; // default 'previous'
  pauseAfterInactivityMin: InactivityMinutes; // default 0 (off)
  startScreen: StartScreenOption; // default 'home'
  batteryNoticeShown: boolean;
}

export interface DuplicateGroup {
  key: string;
  title: string;
  artist: string;
  tracks: Track[];
}

export interface BackupPayload {
  version: 1;
  exportedAt: number;
  playlists: Playlist[];
  favorites: string[];
  trackEdits: Record<string, TrackEdit>;
  trackStats: Record<string, TrackStats>;
  playEvents: PlayEvent[];
  hiddenTrackIds: string[];
  loudnessCache: Record<string, number>;
  settings: Partial<AppSettings>;
  eq: EqSettings;
  gemState?: GemWeekState | null;
  podcastOverrideIds?: string[];
}

export interface GemSuggestedSong {
  title: string;
  artist: string;
}

export interface GemPlaylist {
  id: string;
  name: string;
  reason: string;
  coverColor: string;
  coverAccent: string;
  songs: GemSuggestedSong[];
}

export interface GemWeekState {
  updatedAt: number;
  lastAttemptAt?: number;
  lastError?: string | null;
  model: string;
  playlists: GemPlaylist[];
  seenSongKeys: string[];
}

export type AddSongsSource =
  | { kind: 'all' }
  | { kind: 'recent_played' }
  | { kind: 'recent_added' }
  | { kind: 'most_played' }
  | { kind: 'favorites' }
  | { kind: 'playlist'; playlistId: string };

export type AddSongsSort = 'title' | 'artist' | 'recent_added' | 'most_played' | 'duration';

export interface CleanedMetadata {
  title: string;
  artist: string;
  album: string;
  didSplitArtistTitle: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
  /** Immutable metadata snapshot for playlists imported from Gem (never altered by weekly refresh) */
  gemOriginId?: string;
  gemReason?: string;
  gemCoverColor?: string;
  gemCoverAccent?: string;
  suggestedSongs?: GemSuggestedSong[];
}

export interface LyricLine {
  timeSec: number | null;
  text: string;
}

export interface SavedLyrics {
  trackId: string;
  syncedLyrics: string | null;
  plainLyrics: string | null;
  source: 'lrclib' | 'pasted' | 'synced';
  updatedAt: number;
}

export interface ArtworkCandidate {
  id: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  thumbUrl: string;
  durationSec: number;
  confidence: number;
}

export interface LyricsCandidate {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  syncedLyrics: string | null;
  plainLyrics: string | null;
  confidence: number;
}

export type SleepOption = number | 'end' | null;

export type IgnoreShorterOption = 0 | 2 | 3 | 4 | 5 | 6;

export type PlaybackSpeed = number; // 0.50 .. 2.00 step 0.05

export type EqPresetId =
  | 'flat'
  | 'bass'
  | 'vocal'
  | 'rock'
  | 'pop'
  | 'jazz'
  | 'classical'
  | 'hiphop'
  | 'custom';

export interface CustomEqPreset {
  id: string;
  name: string;
  bands: number[];
  bassBoost: number;
  virtualSurround: boolean;
}

export interface EqSettings {
  enabled: boolean;
  preset: EqPresetId;
  activeCustomPresetId?: string | null;
  customPresets: CustomEqPreset[];
  bandMode: 5 | 10;
  /** 10 gain values in dB (-12..+12) for [31, 62, 125, 250, 500, 1k, 2k, 4k, 8k, 16k] */
  bands: number[];
  /** Bass boost amount 0..100 */
  bassBoost: number;
  /** Virtual surround stereo widener (off by default) */
  virtualSurround: boolean;
}

export interface AndroidSourceFile {
  path: string;
  label: string;
  language: 'kotlin' | 'xml' | 'toml' | 'markdown';
  content: string;
}

export const PODCAST_THRESHOLD_SEC = 600; // 10 minutes
export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const IGNORE_SHORTER_OPTIONS: IgnoreShorterOption[] = [0, 2, 3, 4, 5, 6];
export const CROSSFADE_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export const PLAY_COUNT_THRESHOLD_SEC = 30;

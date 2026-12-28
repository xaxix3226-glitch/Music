import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AccentPalette,
  AppSettings,
  ArtworkCandidate,
  BackupPayload,
  DuplicateGroup,
  EqSettings,
  GemPlaylist,
  GemWeekState,
  HeadsetAction,
  IgnoreShorterOption,
  LibrarySort,
  LyricsCandidate,
  PlaybackSpeed,
  Playlist,
  PlayEvent,
  RepeatMode,
  SavedLyrics,
  SleepOption,
  SortDirection,
  Track,
  TrackEdit,
  TrackStats,
} from './types/audio';
import {
  IGNORE_SHORTER_OPTIONS,
  PLAY_COUNT_THRESHOLD_SEC,
  PODCAST_THRESHOLD_SEC,
} from './types/audio';
import { cleanTrackMetadata, formatTime } from './lib/metadataCleaner';
import { extractAccentFromArtwork, paletteFromHex } from './lib/colorExtractor';
import { detectFormatLabel, parseAudioTags, probeAudioDuration } from './lib/audioMetadata';
import { createSampleTracks } from './lib/synthTracks';
import { GoogleGenAI } from '@google/genai';
import { recommendPlaylists } from './lib/gemRecommend';
import { loadStoredSongs, syncStoredSongs } from './lib/libraryStore';
import { blobToBase64, listNativeSongs, native, type NativeSong } from './lib/native';
import {
  ARTWORK_CONFIDENCE_THRESHOLD,
  cacheArtworkOffline,
  searchItunesArtwork,
} from './lib/artworkSearch';
import { LYRICS_CONFIDENCE_THRESHOLD, searchLrclibLyrics } from './lib/lyrics';
import {
  loadArtworkCache,
  loadEqSettings,
  loadFavorites,
  loadGemState,
  loadHiddenTrackIds,
  loadLoudnessCache,
  loadLyricsMap,
  loadPlayEvents,
  loadPlaylists,
  loadPodcastPositions,
  loadResumeState,
  loadSettings,
  loadTrackEdits,
  loadTrackStats,
  saveArtworkCache,
  saveEqSettings,
  saveFavorites,
  saveGemState,
  saveHiddenTrackIds,
  saveLoudnessCache,
  saveLyricsMap,
  savePlayEvents,
  savePlaylists,
  savePodcastPositions,
  saveResumeState,
  saveSettings,
  saveTrackEdits,
  saveTrackStats,
} from './lib/storage';
import {
  GEM_MODEL,
  GEM_RETRY_COOLDOWN_MS,
  GEM_WEEK_MS,
  findMatchingTrack,
  getTop20Last14Days,
  mergeNewTracksIntoGemPlaylists,
} from './lib/gemUtils';
import { eqEngine } from './lib/audioEngine';
import { ArtworkStage } from './components/ArtworkStage';
import { MiniPlayer } from './components/MiniPlayer';
import { FullPlayerSheet } from './components/FullPlayerSheet';
import { SecondaryMenu } from './components/SecondaryMenu';
import { PlayPauseIcon } from './components/PlayPauseIcon';
import { QueueSheet } from './components/QueueSheet';
import { PodcastsView } from './components/PodcastsView';
import { AddSongsScreen } from './components/AddSongsScreen';
import { AutoPlaylistPreview } from './components/AutoPlaylistModal';
import { SettingsSheet } from './components/SettingsSheet';
import { EditSongSheet } from './components/EditSongSheet';
import { DuplicatesScreen } from './components/DuplicatesScreen';
import { StatsScreen } from './components/StatsScreen';
import { AlphabetScroller } from './components/AlphabetScroller';
import { SwipeTrackRow } from './components/SwipeTrackRow';
import { GemView } from './components/GemView';
import { SuggestedSongsSheet } from './components/SuggestedSongsSheet';
import { TrimSheet } from './components/TrimSheet';
import { BatchRenameSheet, type BatchRenamePatch } from './components/BatchRenameSheet';
import { SortSheet, TRACK_SORT_OPTIONS } from './components/SortSheet';
import { HomeView } from './components/HomeView';
import { BottomNav, type NavTab } from './components/BottomNav';
import { SoundCapsuleScreen } from './components/SoundCapsuleScreen';
import { LoadingScreen } from './components/LoadingScreen';
import { DEFAULT_SONORA_THEME, getThemePatternStyle } from './lib/sonoraThemes';
import {
  ActionBottomSheet,
  ConfirmSheet,
  SheetDivider,
  SheetRow,
} from './components/ActionBottomSheet';
import {
  ArtworkChooserModal,
  LookupProgressOverlay,
  LyricsChooserModal,
  type LookupProgressState,
} from './components/LookupModals';
import { LyricsSheet } from './components/LyricsSheet';
import { EqualizerSheet } from './components/EqualizerSheet';
import {
  IconAddQueue,
  IconArrowLeft,
  IconArtwork,
  IconCheck,
  IconChevronRight,
  IconClose,
  IconEdit,
  IconFolder,
  IconGem,
  IconHeart,
  IconLyrics,
  IconMoreVertical,
  IconPlay,
  IconPlaylist,
  IconPlayNext,
  IconPlus,
  IconScissors,
  IconSearch,
  IconShare,
  IconShuffle,
  IconSort,
  IconTrash,
  IconUndo,
} from './components/Icons';

const STORAGE_KEY = 'coda_prefs_v2';

interface SavedPrefs {
  shuffle: boolean;
  repeatMode: RepeatMode;
  playbackSpeed: PlaybackSpeed;
  pitchSemitones: number;
}

function loadPrefs(): SavedPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        shuffle: false,
        repeatMode: 'off',
        playbackSpeed: 1,
        pitchSemitones: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
    const rawSpeed = Number(parsed.playbackSpeed);
    const speedVal =
      Number.isFinite(rawSpeed) && rawSpeed >= 0.5 && rawSpeed <= 2
        ? Math.round(rawSpeed * 20) / 20
        : 1;
    const rawPitch = Math.round(Number(parsed.pitchSemitones));
    const pitchVal =
      Number.isFinite(rawPitch) && rawPitch >= -6 && rawPitch <= 6 ? rawPitch : 0;
    return {
      shuffle: Boolean(parsed.shuffle),
      repeatMode:
        parsed.repeatMode === 'all' || parsed.repeatMode === 'one'
          ? parsed.repeatMode
          : 'off',
      playbackSpeed: speedVal,
      pitchSemitones: pitchVal,
    };
  } catch {
    return {
      shuffle: false,
      repeatMode: 'off',
      playbackSpeed: 1,
      pitchSemitones: 0,
    };
  }
}

interface ReviewArtworkItem {
  track: Track;
  candidates: ArtworkCandidate[];
}

interface ReviewLyricsItem {
  track: Track;
  candidates: LyricsCandidate[];
}

type ConfirmActionState = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
};

interface PendingUndoState {
  id: number;
  label: string;
  trackIds: string[];
  commit: () => void;
}

/** Songs found on the Android device. Ids stay the same, so favourites and playlists keep them. */
function deviceTracks(): Track[] {
  const palette = ['#7faec4', '#86a38d', '#7e99c9', '#b390ab', '#7eb2a8', '#8db4c9'];
  return listNativeSongs().map((song: NativeSong, i: number) => {
    const folderPath = song.folder || '/Music';
    const cleaned = cleanTrackMetadata({
      fileName: song.fileName,
      rawTitle: song.title,
      rawArtist: song.artist,
      rawAlbum: song.album,
      folderPath,
    });
    return {
      id: `device-${song.id}`,
      fileName: song.fileName,
      rawTitle: song.title || song.fileName,
      rawArtist: song.artist || '<unknown>',
      rawAlbum: song.album || '<unknown>',
      ...cleaned,
      duration: song.durationMs / 1000,
      artworkUrl: song.hasArt ? `/device/art/${song.id}` : null,
      hasArtwork: song.hasArt,
      audioUrl: `/device/audio/${song.id}`,
      source: 'library' as const,
      formatLabel: song.fileName.split('.').pop()?.toUpperCase() ?? 'AUDIO',
      fallbackAccent: palette[i % palette.length],
      addedAt: song.addedMs,
      modifiedAt: song.modifiedMs,
      year: song.year || undefined,
      folderPath,
      fileSize: song.size,
    };
  });
}

export default function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const deckBRef = useRef<HTMLAudioElement | null>(null);
  const activeDeckRef = useRef<'a' | 'b'>('a');
  const crossfadeTriggeredRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const lookupAbortRef = useRef<AbortController | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const lastAudioTickRef = useRef<number | null>(null);
  const pendingResumeRef = useRef<number | null>(null);
  const pendingAutoPlayRef = useRef(false);
  const folderPickerForAddSongsRef = useRef<((ids: string[]) => void) | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const batchRenameUndoRef = useRef<(() => void) | null>(null);
  const scrollIdleTimerRef = useRef<number | null>(null);
  const sleepFadingRef = useRef(false);
  const shufflePlayedRef = useRef<Set<string>>(new Set());
  const historyRef = useRef<string[]>([]);
  const contextIdsRef = useRef<string[]>([]);
  const hydratedRef = useRef(false);
  const crossfadeTimerRef = useRef<number | null>(null);
  const crossfadeTokenRef = useRef(0);
  const pendingUndoTokenRef = useRef(0);
  const consecutiveErrorsRef = useRef(0);

  // 30-second play count & listening time accumulator
  const listenSessionRef = useRef<{
    trackId: string | null;
    startedAt: number;
    accumSec: number;
    unflushedSec: number;
    counted: boolean;
  }>({
    trackId: null,
    startedAt: 0,
    accumSec: 0,
    unflushedSec: 0,
    counted: false,
  });

  const [rawTracks, setTracks] = useState<Track[]>([]);
  const [upNextIds, setUpNextIds] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [lyricsMap, setLyricsMap] = useState<Record<string, SavedLyrics>>({});
  const [artworkCache, setArtworkCache] = useState<Record<string, string>>({});
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [podcastPositions, setPodcastPositions] = useState<Record<string, number>>({});
  const [trackStats, setTrackStats] = useState<Record<string, TrackStats>>({});
  const [playEvents, setPlayEvents] = useState<PlayEvent[]>([]);
  const [trackEdits, setTrackEdits] = useState<Record<string, TrackEdit>>({});
  const [hiddenTrackIds, setHiddenTrackIds] = useState<string[]>([]);
  const [loudnessCache, setLoudnessCache] = useState<Record<string, number>>({});
  const [eqSettings, setEqSettings] = useState<EqSettings>(() => loadEqSettings());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [gemState, setGemState] = useState<GemWeekState | null>(null);
  // Kept apart from settings so it never ends up in a backup file.
  const [geminiKey, setGeminiKey] = useState<string>(() => {
    try {
      return window.localStorage.getItem('coda_gemini_key') ?? '';
    } catch {
      return '';
    }
  });
  const saveGeminiKey = useCallback((value: string) => {
    const key = value.trim();
    setGeminiKey(key);
    try {
      if (key) window.localStorage.setItem('coda_gemini_key', key);
      else window.localStorage.removeItem('coda_gemini_key');
    } catch {
      // Storage unavailable: the key lasts for this session only.
    }
    // Clear the last error so Gem retries straight away with the new key.
    setGemState((prev) => (prev ? { ...prev, lastError: null } : prev));
  }, []);
  const [gemHydrated, setGemHydrated] = useState(false);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const gemFetchingRef = useRef(false);

  const [activeTab, setActiveTab] = useState<'home' | 'tracks' | 'podcasts' | 'playlists' | 'gem'>(() => {
    const start = settings.startScreen;
    if (start === 'tracks' || start === 'podcasts' || start === 'playlists' || start === 'gem') return start;
    return 'home';
  });
  const [openPlaylistId, setOpenPlaylistId] = useState<string | null>(null);
  const [suggestedSongsOpen, setSuggestedSongsOpen] = useState(false);

  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(initialPrefs.shuffle);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(initialPrefs.repeatMode);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(initialPrefs.playbackSpeed);
  const [pitchSemitones, setPitchSemitones] = useState<number>(initialPrefs.pitchSemitones);

  const [fullOpen, setFullOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [duplicatesOpen, setDuplicatesOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [soundCapsuleOpen, setSoundCapsuleOpen] = useState(false);
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [randomSortSeed, setRandomSortSeed] = useState(() => Date.now());
  const [batchRenameOpen, setBatchRenameOpen] = useState(false);
  const [trimTrack, setTrimTrack] = useState<Track | null>(null);
  const [editSongTrack, setEditSongTrack] = useState<Track | null>(null);
  const [sleepSheetOpen, setSleepSheetOpen] = useState(false);
  const [customSleepInput, setCustomSleepInput] = useState('25');
  const [ignoreSheetOpen, setIgnoreSheetOpen] = useState(false);
  const [podcastPromptOpen, setPodcastPromptOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isLibraryScrolling, setIsLibraryScrolling] = useState(false);

  // Undo (5 seconds)
  const [pendingUndo, setPendingUndo] = useState<PendingUndoState | null>(null);

  // Multi-select
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [multiMenuOpen, setMultiMenuOpen] = useState(false);

  // Bottom sheets & dialogs
  const [songMenuTrack, setSongMenuTrack] = useState<Track | null>(null);
  const [playlistMenuTarget, setPlaylistMenuTarget] = useState<Playlist | null>(null);
  const [playlistPickerTrackIds, setPlaylistPickerTrackIds] = useState<string[] | null>(null);
  const [newPlaylistPromptOpen, setNewPlaylistPromptOpen] = useState(false);
  const [addSongsTarget, setAddSongsTarget] = useState<{
    playlistId: string;
    name: string;
    existingTrackIds: string[];
  } | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [renamePlaylistTarget, setRenamePlaylistTarget] = useState<Playlist | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [autoPlaylistPromptOpen, setAutoPlaylistPromptOpen] = useState(false);
  const [autoCountInput, setAutoCountInput] = useState('5');
  const [autoPlaylistRequestedCount, setAutoPlaylistRequestedCount] = useState(0);
  const [autoPlaylistTracks, setAutoPlaylistTracks] = useState<Track[] | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmActionState | null>(null);

  // Lookup state
  const [lookupProgress, setLookupProgress] = useState<LookupProgressState | null>(null);
  const [artworkReviewQueue, setArtworkReviewQueue] = useState<ReviewArtworkItem[]>([]);
  const [lyricsReviewQueue, setLyricsReviewQueue] = useState<ReviewLyricsItem[]>([]);

  const [accent, setAccent] = useState<AccentPalette>(() => paletteFromHex('#9D8CFF'));
  const [sleepOption, setSleepOption] = useState<SleepOption>(null);
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showRaw = settings.showRaw;
  const hidePodcasts = settings.hidePodcasts;
  const ignoreShorterMin = settings.ignoreShorterMin;

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const getActiveAudio = useCallback(() => {
    return activeDeckRef.current === 'b' ? deckBRef.current : audioRef.current;
  }, []);

  const getStandbyAudio = useCallback(() => {
    return activeDeckRef.current === 'b' ? audioRef.current : deckBRef.current;
  }, []);

  // Pause CSS animations when screen/tab is off (low-end tablet friendly)
  useEffect(() => {
    const onVis = () => {
      document.documentElement.classList.toggle('sonora-paused', document.hidden);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      document.documentElement.classList.remove('sonora-paused');
    };
  }, []);

  // Hydrate offline stores, resume state (paused), edits, stats, hidden IDs, and sample library
  useEffect(() => {
    let mounted = true;
    const samples = createSampleTracks();
    const maxCapTimer = window.setTimeout(() => {
      if (mounted) setLibraryLoading(false);
    }, 2300);

    Promise.all([
      loadPlaylists(),
      loadLyricsMap(),
      loadArtworkCache(),
      loadFavorites(),
      loadPodcastPositions(),
      loadTrackStats(),
      loadPlayEvents(),
      loadTrackEdits(),
      loadHiddenTrackIds(),
      loadLoudnessCache(),
      loadResumeState(),
      loadGemState(),
      loadStoredSongs(),
    ]).then(
      ([
        savedPl,
        savedLy,
        savedArt,
        savedFavs,
        savedPodPos,
        savedStats,
        savedEvents,
        savedEdits,
        savedHidden,
        savedLoudness,
        savedResume,
        savedGem,
        storedSongs,
      ]) => {
        if (!mounted) return;
        setPlaylists(savedPl);
        setLyricsMap(savedLy);
        setArtworkCache(savedArt);
        setFavoriteIds(new Set(savedFavs));
        setPodcastPositions(savedPodPos);
        setTrackStats(savedStats);
        setPlayEvents(savedEvents);
        setTrackEdits(savedEdits);
        setHiddenTrackIds(savedHidden);
        setLoudnessCache(savedLoudness);
        setGemState(savedGem);
        setGemHydrated(true);
        setLibraryLoading(false);
        window.clearTimeout(maxCapTimer);

        // Demo songs only show while there is no real music.
        const own = [...deviceTracks(), ...storedSongs];
        const hydrated = (own.length > 0 ? own : samples).map((t) => {
          const cached = savedArt[t.id];
          if (cached) {
            return { ...t, artworkUrl: cached, hasArtwork: true, artworkScale: undefined };
          }
          return t;
        });

        setTracks(hydrated);
        hydratedRef.current = true;

        // Feature 1: Restore last session strictly PAUSED
        if (savedResume && savedResume.trackId && hydrated.some((t) => t.id === savedResume.trackId)) {
          pendingAutoPlayRef.current = false;
          pendingResumeRef.current = Math.max(0, savedResume.positionSec || 0);
          setCurrentTrackId(savedResume.trackId);
          setCurrentTime(Math.max(0, savedResume.positionSec || 0));
          const restoredTrack = hydrated.find((t) => t.id === savedResume.trackId);
          setDuration(restoredTrack?.duration ?? 0);
          setUpNextIds(savedResume.queueIds.filter((id) => hydrated.some((t) => t.id === id)));
          setShuffle(Boolean(savedResume.shuffle));
          setRepeatMode(savedResume.repeatMode ?? 'off');
          if (savedResume.speed >= 0.5 && savedResume.speed <= 2) {
            setPlaybackSpeed(savedResume.speed);
          }
          if (savedResume.pitchSemitones >= -6 && savedResume.pitchSemitones <= 6) {
            setPitchSemitones(savedResume.pitchSemitones);
          }
          if (Array.isArray(savedResume.shufflePlayedIds)) {
            shufflePlayedRef.current = new Set(
              savedResume.shufflePlayedIds.filter((id) => hydrated.some((t) => t.id === id))
            );
          }
        } else if (hydrated.length > 0) {
          setCurrentTrackId(hydrated[0].id);
          setDuration(hydrated[0].duration);
        }

        // Trigger first-found podcast prompt if any >=10 min track exists and unanswered
        if (
          !settings.podcastPromptAnswered &&
          hydrated.some((t) => t.duration >= PODCAST_THRESHOLD_SEC)
        ) {
          window.setTimeout(() => {
            if (mounted) setPodcastPromptOpen(true);
          }, 700);
        }
      }
    );

    return () => {
      mounted = false;
      for (const t of samples) {
        if (t.audioUrl.startsWith('blob:')) URL.revokeObjectURL(t.audioUrl);
      }
    };
  }, []);

  // Persist user preferences
  useEffect(() => {
    try {
      const prefs: SavedPrefs = {
        shuffle,
        repeatMode,
        playbackSpeed,
        pitchSemitones,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage error
    }
  }, [shuffle, repeatMode, playbackSpeed, pitchSemitones]);

  // Persist & apply EQ
  useEffect(() => {
    saveEqSettings(eqSettings);
    eqEngine.applySettings(eqSettings);
  }, [eqSettings]);

  // Apply playback speed & pitch to both audio decks
  useEffect(() => {
    const rate =
      pitchSemitones === 0
        ? playbackSpeed
        : Math.max(0.25, Math.min(4, playbackSpeed * Math.pow(2, pitchSemitones / 12)));
    for (const el of [audioRef.current, deckBRef.current]) {
      if (!el) continue;
      try {
        (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch =
          pitchSemitones === 0;
      } catch {
        // Ignore if unsupported
      }
      el.playbackRate = rate;
    }
  }, [playbackSpeed, pitchSemitones, currentTrackId]);

  // Apply in-app metadata edits & exclude hidden/pending-undo IDs
  const undoHiddenSet = useMemo(() => {
    return new Set(pendingUndo ? pendingUndo.trackIds : []);
  }, [pendingUndo]);

  const hiddenSet = useMemo(() => new Set(hiddenTrackIds), [hiddenTrackIds]);

  const tracks = useMemo(() => {
    return rawTracks
      .filter((t) => !hiddenSet.has(t.id) && !undoHiddenSet.has(t.id))
      .map((t) => {
        const edit = trackEdits[t.id];
        if (!edit) return t;
        return {
          ...t,
          title: edit.title ?? t.title,
          artist: edit.artist ?? t.artist,
          album: edit.album ?? t.album,
          artworkUrl: edit.artworkUrl !== undefined ? edit.artworkUrl : t.artworkUrl,
          hasArtwork:
            edit.artworkUrl !== undefined ? Boolean(edit.artworkUrl) : t.hasArtwork,
        };
      });
  }, [rawTracks, hiddenSet, undoHiddenSet, trackEdits]);

  // Feature 10: Duplicate groups (cleaned title + artist + version qualifier, length within 2s)
  // Keeps remixes, live, acoustic, karaoke, demos, etc. separate so they are never flagged as copies.
  const duplicateGroups = useMemo<DuplicateGroup[]>(() => {
    const versionRx =
      /\b(remix|mix|edit|vip|acoustic|live|instrumental|karaoke|demo|extended|slowed|sped\s+up|nightcore|rework|cover|remaster(?:ed)?|dub|version|radio\s+edit|mashup)\b/gi;
    const extractVersionSignature = (t: Track) => {
      const text = `${t.title} ${t.fileName}`.toLowerCase();
      const hits = new Set<string>();
      for (const m of text.matchAll(versionRx)) {
        hits.add(m[1].replace(/\s+/g, ' '));
      }
      return Array.from(hits).sort().join(',');
    };
    const byKey = new Map<string, Track[]>();
    for (const t of tracks) {
      const ver = extractVersionSignature(t);
      const k = `${t.title.trim().toLowerCase()}|||${t.artist.trim().toLowerCase()}|||${ver}`;
      const list = byKey.get(k) ?? [];
      list.push(t);
      byKey.set(k, list);
    }
    const groups: DuplicateGroup[] = [];
    for (const [key, list] of byKey.entries()) {
      if (list.length < 2) continue;
      const sorted = [...list].sort((a, b) => a.duration - b.duration);
      const matched = new Set<string>();
      for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < sorted.length; j++) {
          if (Math.abs(sorted[i].duration - sorted[j].duration) <= 2) {
            matched.add(sorted[i].id);
            matched.add(sorted[j].id);
          }
        }
      }
      if (matched.size >= 2) {
        const dupTracks = sorted.filter((t) => matched.has(t.id));
        groups.push({
          key,
          title: dupTracks[0].title,
          artist: dupTracks[0].artist,
          tracks: dupTracks,
        });
      }
    }
    return groups;
  }, [tracks]);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? tracks[0] ?? null,
    [tracks, currentTrackId]
  );

  const openPlaylist = useMemo(
    () => playlists.find((p) => p.id === openPlaylistId) ?? null,
    [playlists, openPlaylistId]
  );

  const podcastEpisodes = useMemo(
    () => tracks.filter((t) => t.duration >= PODCAST_THRESHOLD_SEC),
    [tracks]
  );

  // Eligible tracks for Auto playlist: excludes podcasts (>=10 min) and audio hidden by scan filter
  const autoPlaylistPool = useMemo(() => {
    const minSec = ignoreShorterMin * 60;
    return tracks.filter((t) => {
      if (t.duration >= PODCAST_THRESHOLD_SEC) return false;
      if (minSec > 0 && t.duration > 0 && t.duration < minSec) return false;
      return true;
    });
  }, [tracks, ignoreShorterMin]);

  const generateAutoPlaylist = useCallback(
    (requested: number): Track[] => {
      const cap = Math.max(0, Math.min(autoPlaylistPool.length, requested));
      if (cap === 0) return [];
      const copy = [...autoPlaylistPool];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy.slice(0, cap);
    },
    [autoPlaylistPool]
  );

  const hasImportedTracks = useMemo(
    () => tracks.some((t) => t.source === 'library'),
    [tracks]
  );

  const visibleTracks = useMemo(() => {
    let base: Track[];
    if (activeTab === 'playlists' && openPlaylist) {
      base = openPlaylist.trackIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));
    } else {
      const minSec = ignoreShorterMin * 60;
      base = tracks.filter((t) => {
        if (hidePodcasts && t.duration >= PODCAST_THRESHOLD_SEC) return false;
        // Never hide a favourited song with the minimum-length filter
        if (minSec > 0 && t.duration > 0 && t.duration < minSec && !favoriteIds.has(t.id)) {
          return false;
        }
        return true;
      });
    }

    const q = searchQuery.trim().toLowerCase();
    const filtered = !q
      ? base
      : base.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.album.toLowerCase().includes(q) ||
            t.fileName.toLowerCase().includes(q)
        );

    if (activeTab === 'tracks') {
      const sort = settings.librarySort;
      const mult = settings.librarySortDir === 'desc' ? -1 : 1;
      if (sort === 'random') {
        const hash = (id: string) => {
          let h = randomSortSeed ^ 0x811c9dc5;
          for (let i = 0; i < id.length; i++) {
            h ^= id.charCodeAt(i);
            h = Math.imul(h, 0x01000193);
          }
          return h >>> 0;
        };
        return [...filtered].sort((a, b) => (hash(a.id) - hash(b.id)) * mult);
      }
      if (sort === 'title') {
        return [...filtered].sort((a, b) => a.title.localeCompare(b.title) * mult);
      }
      if (sort === 'artist') {
        return [...filtered].sort(
          (a, b) =>
            (a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title)) * mult
        );
      }
      if (sort === 'album') {
        return [...filtered].sort(
          (a, b) =>
            (a.album.localeCompare(b.album) || a.title.localeCompare(b.title)) * mult
        );
      }
      if (sort === 'folder') {
        return [...filtered].sort(
          (a, b) =>
            ((a.folderPath ?? '').localeCompare(b.folderPath ?? '') ||
              a.title.localeCompare(b.title)) * mult
        );
      }
      if (sort === 'date_added') {
        return [...filtered].sort((a, b) => ((a.addedAt ?? 0) - (b.addedAt ?? 0)) * mult);
      }
      if (sort === 'date_modified') {
        return [...filtered].sort((a, b) => ((a.modifiedAt ?? a.addedAt ?? 0) - (b.modifiedAt ?? b.addedAt ?? 0)) * mult);
      }
      if (sort === 'duration') {
        return [...filtered].sort((a, b) => (a.duration - b.duration) * mult);
      }
      if (sort === 'size') {
        return [...filtered].sort((a, b) => ((a.fileSize ?? 0) - (b.fileSize ?? 0)) * mult);
      }
      if (sort === 'year') {
        return [...filtered].sort((a, b) => ((a.year ?? 0) - (b.year ?? 0)) * mult);
      }
      if (sort === 'play_count') {
        return [...filtered].sort(
          (a, b) =>
            ((trackStats[a.id]?.playCount ?? 0) - (trackStats[b.id]?.playCount ?? 0)) * mult
        );
      }
      return mult === -1 ? [...filtered].reverse() : filtered;
    }
    return filtered;
  }, [
    tracks,
    activeTab,
    openPlaylist,
    hidePodcasts,
    ignoreShorterMin,
    searchQuery,
    settings.librarySort,
    settings.librarySortDir,
    randomSortSeed,
    trackStats,
    favoriteIds,
  ]);

  // Letters available for A-Z scroller (only when sorted by name or artist)
  const showAlphabetScroller =
    activeTab === 'tracks' &&
    (settings.librarySort === 'title' || settings.librarySort === 'artist') &&
    visibleTracks.length > 0;

  const alphabetLetters = useMemo(() => {
    if (!showAlphabetScroller) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const t of visibleTracks) {
      const source = settings.librarySort === 'artist' ? t.artist : t.title;
      const ch = source.trim().charAt(0).toUpperCase();
      const letter = /[A-Z]/.test(ch) ? ch : '#';
      if (!seen.has(letter)) {
        seen.add(letter);
        list.push(letter);
      }
    }
    return list;
  }, [showAlphabetScroller, visibleTracks, settings.librarySort]);

  useEffect(() => {
    const onScroll = () => {
      if (!showAlphabetScroller) return;
      setIsLibraryScrolling(true);
      if (scrollIdleTimerRef.current) window.clearTimeout(scrollIdleTimerRef.current);
      scrollIdleTimerRef.current = window.setTimeout(() => setIsLibraryScrolling(false), 180);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (scrollIdleTimerRef.current) window.clearTimeout(scrollIdleTimerRef.current);
    };
  }, [showAlphabetScroller]);

  const upNextTracks = useMemo(
    () =>
      upNextIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t)),
    [upNextIds, tracks]
  );

  // Extract single accent color whenever the current track or its artwork changes
  useEffect(() => {
    if (!currentTrack) return;
    let cancelled = false;
    extractAccentFromArtwork(currentTrack.artworkUrl, currentTrack.fallbackAccent).then(
      (extracted) => {
        if (cancelled) return;
        setAccent(extracted);
        const root = document.documentElement;
        root.style.setProperty('--accent', extracted.hex);
        root.style.setProperty('--accent-rgb', extracted.rgb);
        root.style.setProperty('--accent-soft', extracted.softRgba);
        root.style.setProperty('--accent-ink', extracted.inkHex);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.artworkUrl, currentTrack?.fallbackAccent]);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [searchOpen]);

  // Save podcast playback position periodically when playing a podcast
  const persistPodcastPos = useCallback((trackId: string, timeSec: number) => {
    setPodcastPositions((prev) => {
      const next = { ...prev, [trackId]: timeSec };
      savePodcastPositions(next);
      return next;
    });
  }, []);

  // Volume levelling: use ReplayGain tag or measure RMS once in background and cache
  useEffect(() => {
    if (!currentTrack || !settings.volumeLevelling) {
      eqEngine.applyVolumeLevelling(false, 0);
      return;
    }
    if (typeof currentTrack.replayGainDb === 'number') {
      eqEngine.applyVolumeLevelling(true, currentTrack.replayGainDb);
      return;
    }
    const cached = loudnessCache[currentTrack.id];
    if (typeof cached === 'number') {
      eqEngine.applyVolumeLevelling(true, cached);
      return;
    }
    let cancelled = false;
    eqEngine.measureTrackGainDb(currentTrack.audioUrl).then((db) => {
      if (cancelled || db === null) return;
      setLoudnessCache((prev) => {
        const next = { ...prev, [currentTrack.id]: db };
        saveLoudnessCache(next);
        return next;
      });
      eqEngine.applyVolumeLevelling(true, db);
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack, settings.volumeLevelling, loudnessCache]);

  // Helper: persist Resume state (called every 5s, on pause, and immediately on queue/mode change)
  const persistResumeNow = useCallback(
    (posOverride?: number) => {
      if (!hydratedRef.current || !currentTrackId) return;
      saveResumeState({
        trackId: currentTrackId,
        positionSec: posOverride ?? currentTime,
        queueIds: upNextIds,
        shuffle,
        repeatMode,
        speed: playbackSpeed,
        pitchSemitones,
        savedAt: Date.now(),
        shufflePlayedIds: Array.from(shufflePlayedRef.current).slice(-500),
      });
    },
    [currentTrackId, currentTime, upNextIds, shuffle, repeatMode, playbackSpeed, pitchSemitones]
  );

  // Immediately save queue/shuffle/repeat/speed changes so restart never drops the queue
  useEffect(() => {
    if (!hydratedRef.current || !currentTrackId) return;
    persistResumeNow();
  }, [currentTrackId, upNextIds, shuffle, repeatMode, playbackSpeed, pitchSemitones, persistResumeNow]);

  useEffect(() => {
    if (!hydratedRef.current || !currentTrackId) return;
    const id = window.setInterval(() => persistResumeNow(), 5000);
    return () => window.clearInterval(id);
  }, [currentTrackId, persistResumeNow]);

  // Flush listening seconds & 30s play count event
  const flushListenStats = useCallback(
    (forceEndSession = false) => {
      const sess = listenSessionRef.current;
      if (!sess.trackId || (sess.unflushedSec < 1 && !forceEndSession)) return;
      const track = rawTracks.find((t) => t.id === sess.trackId);
      if (!track) return;

      const delta = sess.unflushedSec;
      sess.unflushedSec = 0;

      if (delta >= 0.5) {
        setPlayEvents((prev) => {
          const idx = prev.findIndex(
            (e) => e.trackId === sess.trackId && e.playedAt === sess.startedAt
          );
          let next: PlayEvent[];
          if (idx >= 0) {
            next = prev.map((e, i) =>
              i === idx
                ? {
                    ...e,
                    listenedSec: e.listenedSec + delta,
                    countedAsPlay: e.countedAsPlay || sess.counted,
                  }
                : e
            );
          } else {
            next = [
              ...prev,
              {
                trackId: track.id,
                title: track.title,
                artist: track.artist,
                genre: track.genre,
                playedAt: sess.startedAt || Date.now(),
                listenedSec: delta,
                countedAsPlay: sess.counted,
              },
            ];
          }
          savePlayEvents(next);
          return next;
        });
      }

      if (forceEndSession) {
        sess.trackId = null;
        sess.accumSec = 0;
        sess.unflushedSec = 0;
        sess.counted = false;
      }
    },
    [rawTracks]
  );

  // Sleep timer countdown with 5-second fade out
  useEffect(() => {
    if (sleepOption === 'end' || sleepEndAt === null) {
      setSleepMinutesLeft(null);
      sleepFadingRef.current = false;
      return;
    }
    const tick = () => {
      const remainingMs = sleepEndAt - Date.now();
      if (remainingMs <= 5200 && remainingMs > 0 && !sleepFadingRef.current) {
        sleepFadingRef.current = true;
        eqEngine.rampMasterGain(0, remainingMs).then(() => {
          getActiveAudio()?.pause();
          getStandbyAudio()?.pause();
          eqEngine.setMasterGainImmediate(1);
          sleepFadingRef.current = false;
          setIsPlaying(false);
          setSleepOption(null);
          setSleepEndAt(null);
          setSleepMinutesLeft(null);
          showToast('Sleep timer ended');
        });
      } else if (remainingMs <= 0 && !sleepFadingRef.current) {
        getActiveAudio()?.pause();
        getStandbyAudio()?.pause();
        eqEngine.setMasterGainImmediate(1);
        setIsPlaying(false);
        setSleepOption(null);
        setSleepEndAt(null);
        setSleepMinutesLeft(null);
        showToast('Sleep timer ended');
      } else if (remainingMs > 0) {
        setSleepMinutesLeft(Math.ceil(remainingMs / 60000));
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [sleepOption, sleepEndAt, showToast, getActiveAudio, getStandbyAudio]);

  const selectSleepOption = useCallback(
    (opt: SleepOption) => {
      setSleepOption(opt);
      sleepFadingRef.current = false;
      if (opt === null) {
        setSleepEndAt(null);
        setSleepMinutesLeft(null);
        eqEngine.setMasterGainImmediate(1);
        showToast('Sleep timer off');
      } else if (opt === 'end') {
        setSleepEndAt(null);
        setSleepMinutesLeft(null);
        showToast('Pauses after current song');
      } else {
        setSleepEndAt(Date.now() + opt * 60000);
        setSleepMinutesLeft(opt);
        showToast(`Sleep timer: ${opt} min`);
      }
    },
    [showToast]
  );

  // Wire Web Audio EQ lazily on user play gesture (both decks connected)
  const ensureAudioEngine = useCallback(() => {
    eqEngine.ensureConnected(audioRef.current);
    eqEngine.ensureConnected(deckBRef.current);
    eqEngine.resumeIfNeeded();
    eqEngine.applySettings(eqSettings);
  }, [eqSettings]);

  const recordTrackPlay = useCallback((trackId: string) => {
    setTrackStats((prev) => {
      const existing = prev[trackId] ?? { playCount: 0, lastPlayedAt: 0 };
      const next = {
        ...prev,
        [trackId]: {
          playCount: existing.playCount + 1,
          lastPlayedAt: Date.now(),
        },
      };
      saveTrackStats(next);
      return next;
    });
  }, []);

  // Track real listened seconds & count a play strictly after 30 seconds
  useEffect(() => {
    if (!isPlaying || !currentTrack) return;
    if (listenSessionRef.current.trackId !== currentTrack.id) {
      flushListenStats(true);
      listenSessionRef.current = {
        trackId: currentTrack.id,
        startedAt: Date.now(),
        accumSec: 0,
        unflushedSec: 0,
        counted: false,
      };
    }

    const id = window.setInterval(() => {
      const sess = listenSessionRef.current;
      if (!sess.trackId) return;
      const activeEl = getActiveAudio();
      // Only count real listening time while audio is actually playing (never paused/seeking)
      if (!activeEl || activeEl.paused || activeEl.seeking) return;
      sess.accumSec += 1;
      sess.unflushedSec += 1;
      if (!sess.counted && sess.accumSec >= PLAY_COUNT_THRESHOLD_SEC) {
        sess.counted = true;
        recordTrackPlay(sess.trackId);
        flushListenStats(false);
      } else if (sess.unflushedSec >= 10) {
        flushListenStats(false);
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [isPlaying, currentTrack, flushListenStats, recordTrackPlay, getActiveAudio]);

  // Smooth logical timer ticker for virtualLoop sample tracks & podcasts
  useEffect(() => {
    if (!isPlaying || !currentTrack?.virtualLoop) {
      lastAudioTickRef.current = null;
      return;
    }
    lastAudioTickRef.current = performance.now();
    let saveAccumulator = 0;

    const id = window.setInterval(() => {
      const now = performance.now();
      const prev = lastAudioTickRef.current ?? now;
      lastAudioTickRef.current = now;
      const dt = Math.min(1, (now - prev) / 1000) * playbackSpeed;

      setCurrentTime((t) => {
        const nextT = t + dt;
        if (nextT >= currentTrack.duration) {
          return currentTrack.duration;
        }
        saveAccumulator += dt;
        if (currentTrack.duration >= PODCAST_THRESHOLD_SEC && saveAccumulator >= 3) {
          saveAccumulator = 0;
          persistPodcastPos(currentTrack.id, nextT);
        }
        return nextT;
      });
    }, 200);

    return () => window.clearInterval(id);
  }, [isPlaying, currentTrack, playbackSpeed, persistPodcastPos]);

  // Crossfade trigger before track end when Crossfade switch is ON
  useEffect(() => {
    if (!isPlaying || !currentTrack || !settings.crossfadeEnabled || repeatMode === 'one') return;
    const targetDur = duration || currentTrack.duration || 0;
    const remaining = targetDur - currentTime;
    if (
      targetDur > settings.crossfadeSeconds + 2 &&
      remaining > 0.2 &&
      remaining <= settings.crossfadeSeconds &&
      crossfadeTriggeredRef.current !== currentTrack.id &&
      sleepOption !== 'end'
    ) {
      crossfadeTriggeredRef.current = currentTrack.id;
      handleNextRef.current(true, true);
    }
  }, [isPlaying, currentTrack, duration, currentTime, settings.crossfadeEnabled, settings.crossfadeSeconds, repeatMode, sleepOption]);

  // Handle virtual-loop track reaching logical end (gapless handoff)
  useEffect(() => {
    if (!currentTrack?.virtualLoop || !isPlaying) return;
    if (currentTime >= currentTrack.duration && currentTrack.duration > 0) {
      handleNextRef.current(true, false);
    }
  }, [currentTime, currentTrack, isPlaying]);

  const podcastPositionsRef = useRef(podcastPositions);
  podcastPositionsRef.current = podcastPositions;
  const playbackSpeedRef = useRef(playbackSpeed);
  playbackSpeedRef.current = playbackSpeed;

  const syncMediaSessionPlayback = useCallback((playing: boolean, posSec?: number, durSec?: number) => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      ms.playbackState = playing ? 'playing' : 'paused';
      if (
        typeof ms.setPositionState === 'function' &&
        typeof posSec === 'number' &&
        typeof durSec === 'number' &&
        Number.isFinite(durSec) &&
        durSec > 0
      ) {
        ms.setPositionState({
          duration: durSec,
          playbackRate: playbackSpeedRef.current,
          position: Math.max(0, Math.min(durSec, posSec)),
        });
      }
    } catch {
      // Ignore unsupported setPositionState edge cases
    }
  }, []);

  const pausePlayback = useCallback(() => {
    pendingAutoPlayRef.current = false;
    const audio = getActiveAudio();
    if (currentTrack && currentTrack.duration >= PODCAST_THRESHOLD_SEC) {
      persistPodcastPos(currentTrack.id, currentTime);
    }
    flushListenStats(false);
    persistResumeNow(currentTime);
    setIsPlaying(false);
    syncMediaSessionPlayback(false, currentTime, duration || currentTrack?.duration || 0);

    if (audio && !audio.paused) {
      if (settings.fadeEnabled) {
        eqEngine.rampMasterGain(0, 300).then(() => {
          audio.pause();
          getStandbyAudio()?.pause();
          eqEngine.setMasterGainImmediate(1);
        });
      } else {
        audio.pause();
        getStandbyAudio()?.pause();
      }
    }
  }, [
    currentTrack,
    currentTime,
    duration,
    settings.fadeEnabled,
    persistPodcastPos,
    flushListenStats,
    persistResumeNow,
    syncMediaSessionPlayback,
    getActiveAudio,
    getStandbyAudio,
  ]);

  const resumePlayback = useCallback(() => {
    const audio = getActiveAudio();
    if (!audio || !currentTrack) return;
    ensureAudioEngine();
    if (!audio.src || audio.dataset.trackId !== currentTrack.id) {
      audio.src = currentTrack.audioUrl;
      audio.dataset.trackId = currentTrack.id;
      audio.loop = Boolean(currentTrack.virtualLoop);
      audio.playbackRate = playbackSpeedRef.current;
    }
    pendingAutoPlayRef.current = true;
    if (settings.fadeEnabled) {
      eqEngine.setMasterGainImmediate(0.001);
    } else {
      eqEngine.setMasterGainImmediate(1);
    }
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          setIsPlaying(true);
          if (settings.fadeEnabled) {
            eqEngine.rampMasterGain(1, 300);
          }
          syncMediaSessionPlayback(true, currentTime, duration || currentTrack.duration);
        })
        .catch(() => {
          pendingAutoPlayRef.current = false;
          eqEngine.setMasterGainImmediate(1);
          setIsPlaying(false);
          syncMediaSessionPlayback(false, currentTime, duration || currentTrack.duration);
        });
    }
  }, [
    currentTrack,
    currentTime,
    duration,
    settings.fadeEnabled,
    ensureAudioEngine,
    syncMediaSessionPlayback,
    getActiveAudio,
  ]);

  const togglePlayPause = useCallback(() => {
    const audio = getActiveAudio();
    if (!audio || !currentTrack) return;
    if (audio.paused) resumePlayback();
    else pausePlayback();
  }, [currentTrack, resumePlayback, pausePlayback, getActiveAudio]);

  // Load current track into active <audio> strictly when track ID changes (supports seamless dual-deck crossfade)
  useEffect(() => {
    const audio = getActiveAudio();
    const standby = getStandbyAudio();
    if (!audio || !currentTrack) return;

    const sameSrc = audio.dataset.trackId === currentTrack.id;
    if (!sameSrc) {
      const doCrossfade =
        pendingAutoPlayRef.current &&
        settings.crossfadeEnabled &&
        standby &&
        !audio.paused &&
        !audio.ended;

      if (doCrossfade && standby) {
        // Cancel any previous crossfade timer so two songs can never stay playing
        if (crossfadeTimerRef.current !== null) {
          window.clearTimeout(crossfadeTimerRef.current);
          crossfadeTimerRef.current = null;
        }
        const token = ++crossfadeTokenRef.current;
        const prevDeck = activeDeckRef.current;
        activeDeckRef.current = prevDeck === 'a' ? 'b' : 'a';
        const incoming = getActiveAudio();
        const outgoing = audio;
        if (!incoming) return;

        incoming.src = currentTrack.audioUrl;
        incoming.dataset.trackId = currentTrack.id;
        incoming.loop = Boolean(currentTrack.virtualLoop);
        incoming.playbackRate = playbackSpeedRef.current;
        incoming.load();

        eqEngine.setDeckGainImmediate(incoming, 0.001);
        eqEngine.setDeckGainImmediate(outgoing, 1);
        const cfMs = settings.crossfadeSeconds * 1000;

        incoming
          .play()
          .then(() => {
            if (crossfadeTokenRef.current !== token) {
              incoming.pause();
              return;
            }
            setIsPlaying(true);
            eqEngine.rampDeckGain(incoming, 1, cfMs);
            eqEngine.rampDeckGain(outgoing, 0.001, cfMs);
            crossfadeTimerRef.current = window.setTimeout(() => {
              if (crossfadeTokenRef.current !== token) return;
              outgoing.pause();
              outgoing.dataset.trackId = '';
              eqEngine.setDeckGainImmediate(outgoing, 1);
              crossfadeTimerRef.current = null;
            }, cfMs + 120);
          })
          .catch(() => {
            // Ensure outgoing never overlaps if incoming failed to start
            if (crossfadeTokenRef.current === token) {
              outgoing.pause();
              outgoing.dataset.trackId = '';
              eqEngine.setDeckGainImmediate(outgoing, 1);
              eqEngine.setDeckGainImmediate(incoming, 1);
              setIsPlaying(false);
            }
          });

        setCurrentTime(0);
        setDuration(currentTrack.duration);
        crossfadeTriggeredRef.current = null;
        return;
      }

      // Cancel any in-flight crossfade and force standby silent on hard switch
      if (crossfadeTimerRef.current !== null) {
        window.clearTimeout(crossfadeTimerRef.current);
        crossfadeTimerRef.current = null;
      }
      crossfadeTokenRef.current++;
      if (standby) {
        if (!standby.paused) standby.pause();
        standby.dataset.trackId = '';
        eqEngine.setDeckGainImmediate(standby, 1);
      }

      audio.src = currentTrack.audioUrl;
      audio.dataset.trackId = currentTrack.id;
      audio.loop = Boolean(currentTrack.virtualLoop);
      audio.playbackRate = playbackSpeedRef.current;
      audio.load();
      eqEngine.setDeckGainImmediate(audio, 1);

      const resumeTime =
        pendingResumeRef.current ??
        (currentTrack.duration >= PODCAST_THRESHOLD_SEC
          ? podcastPositionsRef.current[currentTrack.id] ?? 0
          : 0);
      pendingResumeRef.current = null;
      crossfadeTriggeredRef.current = null;

      setCurrentTime(resumeTime);
      setDuration(currentTrack.duration);

      if (!currentTrack.virtualLoop && resumeTime > 0) {
        audio.onloadedmetadata = () => {
          audio.currentTime = Math.min(resumeTime, Math.max(0, audio.duration - 1));
        };
      } else {
        audio.onloadedmetadata = null;
      }

      if (pendingAutoPlayRef.current) {
        ensureAudioEngine();
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              setIsPlaying(true);
              syncMediaSessionPlayback(true, resumeTime, currentTrack.duration);
            })
            .catch(() => {
              pendingAutoPlayRef.current = false;
              setIsPlaying(false);
              syncMediaSessionPlayback(false, resumeTime, currentTrack.duration);
            });
        }
      }
    }
  }, [
    currentTrack,
    settings.crossfadeEnabled,
    settings.crossfadeSeconds,
    ensureAudioEngine,
    syncMediaSessionPlayback,
    getActiveAudio,
    getStandbyAudio,
  ]);

  /**
   * Tapping a song row:
   * - If it is already the active track and playing, DO NOT restart or interrupt it.
   * - If it is already the active track and paused, resume from where it stopped.
   * - If it is a different track, load it and start playing.
   */
  const playTrack = useCallback(
    (track: Track, resumeSec?: number) => {
      ensureAudioEngine();
      if (track.id === currentTrackId) {
        const audio = getActiveAudio();
        if (!audio) return;
        if (typeof resumeSec === 'number') {
          setCurrentTime(resumeSec);
          if (!track.virtualLoop) audio.currentTime = resumeSec;
        }
        if (audio.paused) {
          resumePlayback();
        }
        return;
      }
      if (currentTrack && currentTrack.duration >= PODCAST_THRESHOLD_SEC) {
        persistPodcastPos(currentTrack.id, currentTime);
      }
      pendingResumeRef.current = typeof resumeSec === 'number' ? resumeSec : null;
      pendingAutoPlayRef.current = true;
      if (currentTrackId) historyRef.current.push(currentTrackId);
      // Picking a song outside the playing playlist leaves that playlist.
      if (!contextIdsRef.current.includes(track.id)) contextIdsRef.current = [];
      setCurrentTrackId(track.id);
    },
    [currentTrackId, currentTrack, currentTime, ensureAudioEngine, persistPodcastPos, resumePlayback]
  );

  /** Explicit Play/Pause button action used by Podcasts screen controls. */
  const toggleEpisodePlay = useCallback(
    (episode: Track, resumeSec: number) => {
      ensureAudioEngine();
      if (episode.id === currentTrackId) {
        togglePlayPause();
        return;
      }
      if (currentTrack && currentTrack.duration >= PODCAST_THRESHOLD_SEC) {
        persistPodcastPos(currentTrack.id, currentTime);
      }
      pendingResumeRef.current = resumeSec;
      pendingAutoPlayRef.current = true;
      setCurrentTrackId(episode.id);
    },
    [currentTrackId, currentTrack, currentTime, ensureAudioEngine, persistPodcastPos, togglePlayPause]
  );

  const handleNext = useCallback(
    (fromEnded = false, fromCrossfade = false) => {
      if (tracks.length === 0) return;

      if (fromEnded && !fromCrossfade && sleepOption === 'end') {
        eqEngine.rampMasterGain(0, 5000).then(() => {
          getActiveAudio()?.pause();
          eqEngine.setMasterGainImmediate(1);
          setIsPlaying(false);
          setCurrentTime(0);
          setSleepOption(null);
          showToast('Sleep timer ended');
        });
        return;
      }

      if (fromEnded && !fromCrossfade && repeatMode === 'one') {
        setCurrentTime(0);
        const audio = getActiveAudio();
        if (audio) {
          audio.currentTime = 0;
          audio.play().catch(() => {});
        }
        return;
      }

      flushListenStats(true);
      if (currentTrackId) {
        historyRef.current.push(currentTrackId);
        if (historyRef.current.length > 200) historyRef.current.shift();
      }

      if (currentTrack && currentTrack.duration >= PODCAST_THRESHOLD_SEC) {
        persistPodcastPos(currentTrack.id, fromEnded ? 0 : currentTime);
      }

      if (upNextIds.length > 0) {
        const [nextId, ...rest] = upNextIds;
        const exists = tracks.some((t) => t.id === nextId);
        setUpNextIds(rest);
        if (exists) {
          pendingAutoPlayRef.current = true;
          setCurrentTrackId(nextId);
          return;
        }
      }

      const context = contextIdsRef.current
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));
      const pool =
        context.length > 0
          ? context
          : hidePodcasts && tracks.some((t) => t.duration < PODCAST_THRESHOLD_SEC)
            ? tracks.filter((t) => t.duration < PODCAST_THRESHOLD_SEC)
            : tracks;

      const idx = pool.findIndex((t) => t.id === currentTrackId);

      const stopAtEnd = () => {
        const el = getActiveAudio();
        el?.pause();
        pendingAutoPlayRef.current = false;
        setIsPlaying(false);
        if (el) el.currentTime = 0;
        setCurrentTime(0);
        syncMediaSessionPlayback(false, 0, duration);
      };

      // A playlist has finished once its queue is used up.
      if (context.length > 0 && fromEnded) {
        if (repeatMode === 'off') {
          shufflePlayedRef.current.clear();
          stopAtEnd();
          return;
        }
        const list = shuffle ? [...context].sort(() => Math.random() - 0.5) : context;
        setUpNextIds(list.slice(1).map((t) => t.id));
        pendingAutoPlayRef.current = true;
        setCurrentTrackId(list[0].id);
        return;
      }

      // Feature 9: Smart shuffle (play every song once before repeating, avoid same artist twice in a row)
      if (shuffle && pool.length > 1) {
        if (settings.smartShuffle) {
          if (currentTrackId) shufflePlayedRef.current.add(currentTrackId);
          let unplayed = pool.filter((t) => !shufflePlayedRef.current.has(t.id));
          if (unplayed.length === 0) {
            shufflePlayedRef.current.clear();
            if (fromEnded && repeatMode === 'off') {
              stopAtEnd();
              return;
            }
            if (currentTrackId) shufflePlayedRef.current.add(currentTrackId);
            unplayed = pool.filter((t) => t.id !== currentTrackId);
          }
          const currentArtist = currentTrack?.artist?.trim().toLowerCase() ?? '';
          const diffArtist = unplayed.filter(
            (t) => t.artist.trim().toLowerCase() !== currentArtist
          );
          const choices = diffArtist.length > 0 ? diffArtist : unplayed;
          const pick = choices[Math.floor(Math.random() * choices.length)];
          shufflePlayedRef.current.add(pick.id);
          pendingAutoPlayRef.current = true;
          setCurrentTrackId(pick.id);
          return;
        }
        let nextIdx = idx;
        while (nextIdx === idx) {
          nextIdx = Math.floor(Math.random() * pool.length);
        }
        pendingAutoPlayRef.current = true;
        setCurrentTrackId(pool[nextIdx].id);
        return;
      }

      const isLast = idx >= pool.length - 1;
      if (fromEnded && isLast && repeatMode === 'off') {
        stopAtEnd();
        return;
      }

      const nextIdx = (idx + 1) % pool.length;
      pendingAutoPlayRef.current = true;
      setCurrentTrackId(pool[nextIdx].id);
    },
    [
      tracks,
      currentTrackId,
      currentTrack,
      currentTime,
      shuffle,
      settings.smartShuffle,
      repeatMode,
      upNextIds,
      sleepOption,
      hidePodcasts,
      duration,
      flushListenStats,
      persistPodcastPos,
      syncMediaSessionPlayback,
      showToast,
      getActiveAudio,
    ]
  );

  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;

  const handlePrev = useCallback(() => {
    if (tracks.length === 0) return;
    if (currentTime > 3) {
      setCurrentTime(0);
      const el = getActiveAudio();
      if (el && !currentTrack?.virtualLoop) {
        el.currentTime = 0;
      }
      return;
    }
    const pool =
      hidePodcasts && tracks.some((t) => t.duration < PODCAST_THRESHOLD_SEC)
        ? tracks.filter((t) => t.duration < PODCAST_THRESHOLD_SEC)
        : tracks;
    while (historyRef.current.length > 0) {
      const last = historyRef.current.pop()!;
      if (last !== currentTrackId && tracks.some((t) => t.id === last)) {
        pendingAutoPlayRef.current = true;
        setCurrentTrackId(last);
        return;
      }
    }
    const idx = pool.findIndex((t) => t.id === currentTrackId);
    const prevIdx = (idx - 1 + pool.length) % pool.length;
    pendingAutoPlayRef.current = true;
    setCurrentTrackId(pool[prevIdx].id);
  }, [tracks, currentTrackId, currentTrack, currentTime, hidePodcasts]);

  const handleSeek = useCallback(
    (time: number) => {
      const targetDur = duration || currentTrack?.duration || 0;
      const clamped = Math.max(0, Math.min(targetDur, time));
      setCurrentTime(clamped);
      const el = getActiveAudio();
      if (el && !currentTrack?.virtualLoop) {
        el.currentTime = clamped;
      }
      if (currentTrack && currentTrack.duration >= PODCAST_THRESHOLD_SEC) {
        persistPodcastPos(currentTrack.id, clamped);
      }
      syncMediaSessionPlayback(
        Boolean(el && !el.paused),
        clamped,
        targetDur
      );
    },
    [duration, currentTrack, persistPodcastPos, syncMediaSessionPlayback]
  );

  const handleSkipRelative = useCallback(
    (deltaSec: number) => {
      handleSeek(currentTime + deltaSec);
    },
    [handleSeek, currentTime]
  );

  const cycleRepeat = useCallback(() => {
    setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'));
  }, []);

  const toggleFavorite = useCallback((trackId: string) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      saveFavorites(Array.from(next));
      return next;
    });
  }, []);

  // Helper to run configured headset multi-press actions
  const runHeadsetAction = useCallback(
    (action: HeadsetAction) => {
      if (action === 'next') handleNext(false);
      else if (action === 'previous') handlePrev();
      else if (action === 'play_pause') togglePlayPause();
      else if (action === 'forward_30') handleSkipRelative(30);
      else if (action === 'back_15') handleSkipRelative(-15);
    },
    [handleNext, handlePrev, togglePlayPause, handleSkipRelative]
  );

  // Media Session API: explicit play/pause/stop handlers + next song hint in notification metadata
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    const ms = navigator.mediaSession;
    const nextTrackId = upNextIds[0];
    const nextTrack = nextTrackId ? tracks.find((t) => t.id === nextTrackId) : undefined;
    const albumWithNext = nextTrack
      ? `${currentTrack.album} · Next: ${nextTrack.title}`
      : currentTrack.album;
    try {
      ms.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: albumWithNext,
        artwork: currentTrack.artworkUrl
          ? [{ src: currentTrack.artworkUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      ms.playbackState = isPlaying ? 'playing' : 'paused';
      ms.setActionHandler('play', () => resumePlayback());
      ms.setActionHandler('pause', () => pausePlayback());
      ms.setActionHandler('stop', () => {
        pausePlayback();
        handleSeek(0);
      });
      ms.setActionHandler('previoustrack', () => handlePrev());
      ms.setActionHandler('nexttrack', () => handleNext(false));
      ms.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') handleSeek(details.seekTime);
      });
      ms.setActionHandler('seekbackward', (details) => {
        handleSkipRelative(-(details.seekOffset ?? 15));
      });
      ms.setActionHandler('seekforward', (details) => {
        handleSkipRelative(details.seekOffset ?? 30);
      });
    } catch {
      // Skip if unsupported
    }
  }, [
    currentTrack,
    isPlaying,
    upNextIds,
    tracks,
    resumePlayback,
    pausePlayback,
    handlePrev,
    handleNext,
    handleSeek,
    handleSkipRelative,
  ]);

  // Headphone disconnect pause + optional resume on Bluetooth connect (best-effort in browser)
  const audioOutCountRef = useRef<number | null>(null);
  const wasPausedByDisconnectRef = useRef(false);
  useEffect(() => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') return;
    const checkDevices = async () => {
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        const count = list.filter((d) => d.kind === 'audiooutput').length;
        const prev = audioOutCountRef.current;
        audioOutCountRef.current = count;
        if (prev === null) return;
        if (count < prev && isPlaying) {
          wasPausedByDisconnectRef.current = true;
          pausePlayback();
          showToast('Paused on disconnect');
        } else if (
          count > prev &&
          settings.resumeOnBluetoothConnect &&
          wasPausedByDisconnectRef.current
        ) {
          wasPausedByDisconnectRef.current = false;
          resumePlayback();
        }
      } catch {
        // Device enumeration not permitted
      }
    };
    void checkDevices();
    navigator.mediaDevices.addEventListener?.('devicechange', checkDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', checkDevices);
    };
  }, [isPlaying, settings.resumeOnBluetoothConnect, pausePlayback, resumePlayback, showToast]);

  // Pause after inactivity timer (30 / 60 / 90 minutes)
  const lastActivityRef = useRef(Date.now());
  useEffect(() => {
    const bump = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', bump, { passive: true });
    window.addEventListener('keydown', bump, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('keydown', bump);
    };
  }, []);

  useEffect(() => {
    const mins = settings.pauseAfterInactivityMin;
    if (!mins || !isPlaying) return;
    const interval = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= mins * 60_000) {
        pausePlayback();
        showToast(`Paused after ${mins} min of inactivity`);
      }
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [settings.pauseAfterInactivityMin, isPlaying, pausePlayback, showToast]);

  // Reliability: restore AudioContext & full player gain after background / notification interruptions
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && isPlaying) {
        eqEngine.ensureFullGain();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [isPlaying]);

  // Songs you add stay after a restart.
  useEffect(() => {
    if (libraryLoading || !hydratedRef.current) return;
    syncStoredSongs(rawTracks, () => showToast('Not enough space to keep every added song'));
  }, [rawTracks, libraryLoading, showToast]);

  const refreshDeviceSongs = useCallback(() => {
    const found = deviceTracks();
    setTracks((prev) => {
      const others = prev.filter((t) => !t.id.startsWith('device-') && t.source !== 'sample');
      if (found.length + others.length === 0) return prev;
      return [...found, ...others];
    });
    setCurrentTrackId((id) => (id && !id.startsWith('sample') ? id : found[0]?.id ?? id));
  }, []);

  const addFolder = useCallback(() => {
    const bridge = native();
    if (!bridge) folderInputRef.current?.click();
    else if (bridge.hasLibraryAccess()) {
      refreshDeviceSongs();
      showToast('Device music refreshed');
    } else bridge.requestLibraryAccess();
  }, [refreshDeviceSongs, showToast]);

  // Keep the notification and lock screen in step with the player.
  useEffect(() => {
    const bridge = native();
    if (!bridge || !currentTrack) return;
    const send = () => {
      const el = getActiveAudio();
      const next = tracks.find((t) => t.id === upNextIds[0]);
      bridge.updatePlayback(
        JSON.stringify({
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: currentTrack.album,
          next: next?.title ?? '',
          artId: currentTrack.id.startsWith('device-') ? currentTrack.id.slice(7) : '',
          playing: isPlaying,
          position: el?.currentTime ?? 0,
          duration: currentTrack.duration,
          speed: playbackSpeed,
          resumeOnBluetooth: settings.resumeOnBluetoothConnect,
        })
      );
    };
    send();
    const id = window.setInterval(send, 5000);
    return () => window.clearInterval(id);
  }, [currentTrack, isPlaying, upNextIds, tracks, playbackSpeed, settings.resumeOnBluetoothConnect, getActiveAudio]);

  const unpluggedRef = useRef(false);
  useEffect(() => {
    window.__codaMedia = (action, value) => {
      if (action === 'play') resumePlayback();
      else if (action === 'pause') pausePlayback();
      else if (action === 'toggle') togglePlayPause();
      else if (action === 'next') handleNext(false);
      else if (action === 'previous') handlePrev();
      else if (action === 'seek' && typeof value === 'number') handleSeek(value);
      else if (action === 'unplugged' && isPlaying) {
        unpluggedRef.current = true;
        pausePlayback();
      } else if (action === 'bluetooth' && unpluggedRef.current && settings.resumeOnBluetoothConnect) {
        unpluggedRef.current = false;
        resumePlayback();
      }
    };
    window.__codaLibraryChanged = refreshDeviceSongs;
    return () => {
      delete window.__codaMedia;
      delete window.__codaLibraryChanged;
    };
  }, [
    isPlaying,
    settings.resumeOnBluetoothConnect,
    resumePlayback,
    pausePlayback,
    togglePlayPause,
    handleNext,
    handlePrev,
    handleSeek,
    refreshDeviceSongs,
  ]);

  // Android Back closes whatever is on top before leaving the app.
  useEffect(() => {
    window.__codaBack = () => {
      // Innermost first.
      const layers: [unknown, () => void][] = [
        [confirmState, () => setConfirmState(null)],
        [trimTrack, () => setTrimTrack(null)],
        [editSongTrack, () => setEditSongTrack(null)],
        [batchRenameOpen, () => setBatchRenameOpen(false)],
        [addSongsTarget, () => setAddSongsTarget(null)],
        [newPlaylistPromptOpen, () => setNewPlaylistPromptOpen(false)],
        [renamePlaylistTarget, () => setRenamePlaylistTarget(null)],
        [autoPlaylistTracks, () => setAutoPlaylistTracks(null)],
        [autoPlaylistPromptOpen, () => setAutoPlaylistPromptOpen(false)],
        [songMenuTrack, () => setSongMenuTrack(null)],
        [playlistMenuTarget, () => setPlaylistMenuTarget(null)],
        [multiMenuOpen, () => setMultiMenuOpen(false)],
        [suggestedSongsOpen, () => setSuggestedSongsOpen(false)],
        [sortSheetOpen, () => setSortSheetOpen(false)],
        [ignoreSheetOpen, () => setIgnoreSheetOpen(false)],
        [sleepSheetOpen, () => setSleepSheetOpen(false)],
        [podcastPromptOpen, () => setPodcastPromptOpen(false)],
        [menuOpen, () => setMenuOpen(false)],
        [lyricsOpen, () => setLyricsOpen(false)],
        [queueOpen, () => setQueueOpen(false)],
        [eqOpen, () => setEqOpen(false)],
        [soundCapsuleOpen, () => setSoundCapsuleOpen(false)],
        [statsOpen, () => setStatsOpen(false)],
        [duplicatesOpen, () => setDuplicatesOpen(false)],
        [settingsOpen, () => setSettingsOpen(false)],
        [fullOpen, () => setFullOpen(false)],
        [selectMode, () => { setSelectMode(false); setSelectedIds(new Set()); }],
        [searchOpen, () => setSearchOpen(false)],
        [openPlaylistId, () => setOpenPlaylistId(null)],
      ];
      const top = layers.find(([open]) => Boolean(open));
      top?.[1]();
      return Boolean(top);
    };
    return () => {
      delete window.__codaBack;
    };
  });

  // Keep runHeadsetAction referenced for future MediaSession hardware key events
  useEffect(() => {
    const win = window as unknown as { __codaHeadsetPress?: (taps: 2 | 3) => void };
    win.__codaHeadsetPress = (taps: 2 | 3) => {
      runHeadsetAction(taps === 2 ? settings.headsetDoublePress : settings.headsetTriplePress);
    };
    return () => {
      delete win.__codaHeadsetPress;
    };
  }, [runHeadsetAction, settings.headsetDoublePress, settings.headsetTriplePress]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (lyricsOpen || eqOpen || confirmState || queueOpen || ignoreSheetOpen || sleepSheetOpen || podcastPromptOpen || newPlaylistPromptOpen || autoPlaylistPromptOpen || Boolean(autoPlaylistTracks) || Boolean(addSongsTarget) || settingsOpen || duplicatesOpen || statsOpen || soundCapsuleOpen || Boolean(editSongTrack) || suggestedSongsOpen || sortSheetOpen || batchRenameOpen || Boolean(trimTrack)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.code === 'ArrowRight' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        handleNext(false);
      } else if (e.code === 'ArrowLeft' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'Escape' && selectMode) {
        setSelectMode(false);
        setSelectedIds(new Set());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    togglePlayPause,
    handleNext,
    handlePrev,
    lyricsOpen,
    eqOpen,
    confirmState,
    queueOpen,
    ignoreSheetOpen,
    sleepSheetOpen,
    podcastPromptOpen,
    newPlaylistPromptOpen,
    autoPlaylistPromptOpen,
    autoPlaylistTracks,
    addSongsTarget,
    settingsOpen,
    duplicatesOpen,
    statsOpen,
    soundCapsuleOpen,
    editSongTrack,
    suggestedSongsOpen,
    sortSheetOpen,
    batchRenameOpen,
    trimTrack,
    selectMode,
  ]);

  // Queue helpers
  const queuePlayNext = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      setUpNextIds((prev) => [...ids, ...prev.filter((id) => !ids.includes(id))]);
      showToast(ids.length === 1 ? 'Playing next' : `${ids.length} songs set to play next`);
    },
    [showToast]
  );

  const queueAddToEnd = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      setUpNextIds((prev) => [...prev, ...ids]);
      showToast(ids.length === 1 ? 'Added to queue' : `Added ${ids.length} songs to queue`);
    },
    [showToast]
  );

  const handleShareTrack = useCallback(
    async (track: Track) => {
      const text = `${track.artist} — ${track.title}`;
      const bridge = native();
      if (bridge) {
        bridge.shareText(text);
        return;
      }
      try {
        if (navigator.share) {
          await navigator.share({ title: track.title, text });
          return;
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
      try {
        await navigator.clipboard.writeText(text);
        showToast('Copied track details');
      } catch {
        showToast(text);
      }
    },
    [showToast]
  );

  const persistPlaylists = useCallback((next: Playlist[]) => {
    setPlaylists(next);
    savePlaylists(next);
  }, []);

  const addTracksToPlaylist = useCallback(
    (playlistId: string, trackIds: string[]) => {
      const next = playlists.map((p) => {
        if (p.id !== playlistId) return p;
        return { ...p, trackIds: Array.from(new Set([...p.trackIds, ...trackIds])) };
      });
      persistPlaylists(next);
      const target = playlists.find((p) => p.id === playlistId);
      showToast(target ? `Added to ${target.name}` : 'Added to playlist');
      setPlaylistPickerTrackIds(null);
      setSelectMode(false);
      setSelectedIds(new Set());
    },
    [playlists, persistPlaylists, showToast]
  );

  const createPlaylistAndOptionallyAdd = useCallback(
    (name: string, trackIdsToAdd: string[] = []): Playlist | null => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const newPl: Playlist = {
        id: `pl-${Date.now()}`,
        name: trimmed,
        trackIds: Array.from(new Set(trackIdsToAdd)),
        createdAt: Date.now(),
      };
      persistPlaylists([newPl, ...playlists]);
      setNewPlaylistName('');
      if (trackIdsToAdd.length > 0) {
        setPlaylistPickerTrackIds(null);
        setSelectMode(false);
        setSelectedIds(new Set());
        showToast(`Created "${trimmed}"`);
      }
      return newPl;
    },
    [playlists, persistPlaylists, showToast]
  );

  // Import a Gem weekly playlist onto Playlists as an independent snapshot (never altered by weekly refresh)
  const importGemPlaylist = useCallback(
    (gem: GemPlaylist) => {
      const existing = playlists.find((p) => p.gemOriginId === gem.id);
      if (existing) {
        setActiveTab('playlists');
        setOpenPlaylistId(existing.id);
        return;
      }

      const matchedIds: string[] = [];
      const seenTrackIds = new Set<string>();
      for (const song of gem.songs) {
        const match = findMatchingTrack(song, tracks);
        if (match && !seenTrackIds.has(match.id)) {
          seenTrackIds.add(match.id);
          matchedIds.push(match.id);
        }
      }

      const newPl: Playlist = {
        id: `pl-gem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: gem.name,
        trackIds: matchedIds,
        createdAt: Date.now(),
        gemOriginId: gem.id,
        gemReason: gem.reason,
        gemCoverColor: gem.coverColor,
        gemCoverAccent: gem.coverAccent,
        suggestedSongs: gem.songs.map((s) => ({ title: s.title, artist: s.artist })),
      };

      persistPlaylists([newPl, ...playlists]);
      showToast(
        matchedIds.length > 0
          ? `Imported "${gem.name}" (${matchedIds.length} added)`
          : `Imported "${gem.name}"`
      );
    },
    [playlists, tracks, persistPlaylists, showToast]
  );

  // Automatically add missing suggested songs into imported Gem playlists when they appear on the device
  useEffect(() => {
    if (!gemHydrated || tracks.length === 0 || playlists.length === 0) return;
    const { next, addedCount, changed } = mergeNewTracksIntoGemPlaylists(playlists, tracks);
    if (!changed) return;
    persistPlaylists(next);
    if (addedCount > 0) {
      showToast(
        addedCount === 1
          ? 'Added 1 suggested song to your Gem playlist'
          : `Added ${addedCount} suggested songs to Gem playlists`
      );
    }
  }, [gemHydrated, tracks, playlists, persistPlaylists, showToast]);

  // Silent weekly Gem background check (no send button, no sending screen, keeps last week on failure)
  useEffect(() => {
    if (!gemHydrated || tracks.length === 0) return;

    let cancelled = false;

    const maybeRefreshGem = async () => {
      if (cancelled || gemFetchingRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const now = Date.now();
      const hasResults = Boolean(gemState && gemState.playlists.length > 0);
      const isDue = !gemState?.updatedAt || now - gemState.updatedAt >= GEM_WEEK_MS;
      if (!isDue && hasResults) return;

      if (
        gemState?.lastAttemptAt &&
        now - gemState.lastAttemptAt < GEM_RETRY_COOLDOWN_MS &&
        gemState.lastError
      ) {
        return;
      }

      const topSongs = getTop20Last14Days(playEvents, tracks, trackStats);
      if (topSongs.length === 0) return;

      gemFetchingRef.current = true;
      try {
        const input = { topSongs, excludeKeys: gemState?.seenSongKeys ?? [] };
        let res: Response;
        if (native()) {
          if (!geminiKey) throw new Error('Add a Gemini API key in Settings');
          const result = await recommendPlaylists(new GoogleGenAI({ apiKey: geminiKey }), input);
          res = new Response(JSON.stringify(result.body), { status: result.status });
        } else {
          res = await fetch('/api/gem/recommendations', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(geminiKey ? { 'x-gemini-key': geminiKey } : {}),
            },
            body: JSON.stringify(input),
          });
        }
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(String(errJson?.error || `HTTP ${res.status}`));
        }
        const payload = (await res.json()) as {
          model?: string;
          updatedAt?: number;
          playlists?: GemPlaylist[];
          newSeenKeys?: string[];
        };
        if (cancelled) return;
        const incoming = Array.isArray(payload.playlists) ? payload.playlists.slice(0, 5) : [];
        if (incoming.length === 0) {
          throw new Error('No recommendations returned');
        }
        const mergedSeen = Array.from(
          new Set([...(gemState?.seenSongKeys ?? []), ...(payload.newSeenKeys ?? [])])
        ).slice(-400);
        const nextState: GemWeekState = {
          updatedAt: payload.updatedAt ?? Date.now(),
          lastAttemptAt: Date.now(),
          lastError: null,
          model: payload.model || GEM_MODEL,
          playlists: incoming,
          seenSongKeys: mergedSeen,
        };
        setGemState(nextState);
        saveGemState(nextState);
      } catch (err) {
        if (cancelled) return;
        // Silently retain last week's results and retry later
        const fallbackState: GemWeekState = {
          updatedAt: gemState?.updatedAt ?? 0,
          lastAttemptAt: Date.now(),
          lastError: err instanceof Error ? err.message : 'Request failed',
          model: gemState?.model ?? GEM_MODEL,
          playlists: gemState?.playlists ?? [],
          seenSongKeys: gemState?.seenSongKeys ?? [],
        };
        setGemState(fallbackState);
        saveGemState(fallbackState);
      } finally {
        gemFetchingRef.current = false;
      }
    };

    void maybeRefreshGem();
    const onOnline = () => {
      void maybeRefreshGem();
    };
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
    };
  }, [gemHydrated, tracks, playEvents, trackStats, gemState, geminiKey]);

  // Feature 5: 5-second Undo bar helper for Remove, Hide, and Delete (token-guarded so Undo never deletes)
  const scheduleUndoable = useCallback(
    (label: string, trackIds: string[], commit: () => void) => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      const token = ++pendingUndoTokenRef.current;
      // Commit any prior pending undo immediately before replacing
      setPendingUndo((prev) => {
        if (prev) prev.commit();
        return { id: token, label, trackIds, commit };
      });
      undoTimerRef.current = window.setTimeout(() => {
        if (pendingUndoTokenRef.current !== token) return;
        undoTimerRef.current = null;
        commit();
        setPendingUndo(null);
      }, 5000);
    },
    []
  );

  const triggerUndo = useCallback(() => {
    pendingUndoTokenRef.current++;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = null;
    if (batchRenameUndoRef.current) {
      const fn = batchRenameUndoRef.current;
      batchRenameUndoRef.current = null;
      setPendingUndo(null);
      fn();
      return;
    }
    setPendingUndo(null);
    showToast('Restored');
  }, [showToast]);

  const hideTracksWithUndo = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      scheduleUndoable(
        ids.length === 1 ? 'Song hidden' : `${ids.length} songs hidden`,
        ids,
        () => {
          setHiddenTrackIds((prev) => {
            const next = Array.from(new Set([...prev, ...ids]));
            saveHiddenTrackIds(next);
            return next;
          });
        }
      );
    },
    [scheduleUndoable]
  );

  const deleteTracksConfirmed = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      setSelectMode(false);
      setSelectedIds(new Set());
      scheduleUndoable(
        ids.length === 1 ? 'Song deleted' : `${ids.length} songs deleted`,
        ids,
        () => {
          const idSet = new Set(ids);
          setTracks((prev) => {
            const remaining = prev.filter((t) => {
              if (idSet.has(t.id)) {
                if (t.audioUrl.startsWith('blob:')) URL.revokeObjectURL(t.audioUrl);
                if (t.artworkUrl?.startsWith('blob:')) URL.revokeObjectURL(t.artworkUrl);
                return false;
              }
              return true;
            });

            if (currentTrackId && idSet.has(currentTrackId)) {
              const nextCurrent = remaining[0] ?? null;
              setCurrentTrackId(nextCurrent?.id ?? null);
              setIsPlaying(false);
              setCurrentTime(0);
              setDuration(nextCurrent?.duration ?? 0);
              const activeEl = getActiveAudio();
              if (activeEl) {
                activeEl.pause();
                activeEl.dataset.trackId = '';
                activeEl.src = '';
              }
            }
            return remaining;
          });

          setUpNextIds((prev) => prev.filter((id) => !idSet.has(id)));
          setPlaylists((prev) => {
            const next = prev.map((p) => ({
              ...p,
              trackIds: p.trackIds.filter((id) => !idSet.has(id)),
            }));
            savePlaylists(next);
            return next;
          });
        }
      );
    },
    [currentTrackId, scheduleUndoable, getActiveAudio]
  );

  // Feature 11: Save/Restore original in-app metadata edits without modifying files
  const handleSaveSongEdit = useCallback(
    (trackId: string, edit: Omit<TrackEdit, 'trackId' | 'updatedAt'>) => {
      setTrackEdits((prev) => {
        const next = {
          ...prev,
          [trackId]: {
            ...edit,
            trackId,
            updatedAt: Date.now(),
          },
        };
        saveTrackEdits(next);
        return next;
      });
      showToast('Song info saved');
    },
    [showToast]
  );

  const handleRestoreSongOriginal = useCallback(
    (trackId: string) => {
      setTrackEdits((prev) => {
        const next = { ...prev };
        delete next[trackId];
        saveTrackEdits(next);
        return next;
      });
      showToast('Restored original info');
    },
    [showToast]
  );

  // Feature 12: Backup & Restore (single JSON file, restore merges without duplicating)
  const handleExportBackup = useCallback(async () => {
    const payload: BackupPayload = {
      version: 1,
      exportedAt: Date.now(),
      playlists,
      favorites: Array.from(favoriteIds),
      trackEdits,
      trackStats,
      playEvents,
      hiddenTrackIds,
      loudnessCache,
      settings,
      eq: eqSettings,
      gemState,
    };
    const json = JSON.stringify(payload, null, 2);
    const filename = `coda-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const bridge = native();
    if (bridge) {
      const data = await blobToBase64(new Blob([json], { type: 'application/json' }));
      showToast(
        bridge.saveFile(filename, 'application/json', data) ? 'Backup saved to Downloads' : 'Could not save backup'
      );
      return;
    }

    try {
      const picker = (window as unknown as {
        showSaveFilePicker?: (opts: unknown) => Promise<{
          createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
        }>;
      }).showSaveFilePicker;
      if (typeof picker === 'function') {
        const handle = await picker({
          suggestedName: filename,
          types: [{ description: 'JSON backup', accept: { 'application/json': ['.json'] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(json);
        await writable.close();
        showToast('Backup saved');
        return;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }

    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  }, [
    playlists,
    favoriteIds,
    trackEdits,
    trackStats,
    playEvents,
    hiddenTrackIds,
    loudnessCache,
    settings,
    eqSettings,
    gemState,
    showToast,
  ]);

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const data = JSON.parse(text) as Partial<BackupPayload>;
        if (!data || typeof data !== 'object') throw new Error('Invalid backup');

        // Merge playlists without duplicating by id or same name+tracks
        if (Array.isArray(data.playlists)) {
          const merged = [...playlists];
          for (const incoming of data.playlists) {
            if (!incoming || !incoming.name) continue;
            const byId = merged.find((p) => p.id === incoming.id);
            const byName = merged.find(
              (p) => p.name.trim().toLowerCase() === incoming.name.trim().toLowerCase()
            );
            if (byId) {
              byId.trackIds = Array.from(new Set([...byId.trackIds, ...(incoming.trackIds ?? [])]));
            } else if (byName) {
              byName.trackIds = Array.from(
                new Set([...byName.trackIds, ...(incoming.trackIds ?? [])])
              );
            } else {
              merged.push({
                id: incoming.id || `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                name: incoming.name,
                trackIds: Array.from(new Set(incoming.trackIds ?? [])),
                createdAt: incoming.createdAt ?? Date.now(),
                gemOriginId: incoming.gemOriginId,
                gemReason: incoming.gemReason,
                gemCoverColor: incoming.gemCoverColor,
                gemCoverAccent: incoming.gemCoverAccent,
                suggestedSongs: Array.isArray(incoming.suggestedSongs)
                  ? incoming.suggestedSongs
                  : undefined,
              });
            }
          }
          persistPlaylists(merged);
        }

        if (Array.isArray(data.favorites)) {
          const mergedFavs = Array.from(new Set([...Array.from(favoriteIds), ...data.favorites]));
          setFavoriteIds(new Set(mergedFavs));
          saveFavorites(mergedFavs);
        }

        if (Array.isArray(data.hiddenTrackIds)) {
          const mergedHidden = Array.from(new Set([...hiddenTrackIds, ...data.hiddenTrackIds]));
          setHiddenTrackIds(mergedHidden);
          saveHiddenTrackIds(mergedHidden);
        }

        if (data.trackEdits && typeof data.trackEdits === 'object') {
          const mergedEdits = { ...trackEdits };
          for (const [id, inc] of Object.entries(data.trackEdits)) {
            if (!mergedEdits[id] || (inc.updatedAt ?? 0) >= (mergedEdits[id].updatedAt ?? 0)) {
              mergedEdits[id] = inc;
            }
          }
          setTrackEdits(mergedEdits);
          saveTrackEdits(mergedEdits);
        }

        if (data.trackStats && typeof data.trackStats === 'object') {
          const mergedStats = { ...trackStats };
          for (const [id, inc] of Object.entries(data.trackStats)) {
            const cur = mergedStats[id];
            mergedStats[id] = {
              playCount: Math.max(cur?.playCount ?? 0, inc.playCount ?? 0),
              lastPlayedAt: Math.max(cur?.lastPlayedAt ?? 0, inc.lastPlayedAt ?? 0),
            };
          }
          setTrackStats(mergedStats);
          saveTrackStats(mergedStats);
        }

        if (Array.isArray(data.playEvents)) {
          const seen = new Set(playEvents.map((e) => `${e.trackId}|${e.playedAt}`));
          const mergedEvents = [...playEvents];
          for (const ev of data.playEvents) {
            const k = `${ev.trackId}|${ev.playedAt}`;
            if (!seen.has(k)) {
              seen.add(k);
              mergedEvents.push(ev);
            }
          }
          setPlayEvents(mergedEvents);
          savePlayEvents(mergedEvents);
        }

        if (data.loudnessCache && typeof data.loudnessCache === 'object') {
          const mergedLoud = { ...data.loudnessCache, ...loudnessCache };
          setLoudnessCache(mergedLoud);
          saveLoudnessCache(mergedLoud);
        }

        if (data.settings && typeof data.settings === 'object') {
          updateSettings(data.settings);
        }

        if (data.eq && typeof data.eq === 'object') {
          setEqSettings(data.eq);
        }

        showToast('Backup restored and merged');
      } catch {
        showToast('Could not read backup file');
      }
    },
    [
      playlists,
      favoriteIds,
      hiddenTrackIds,
      trackEdits,
      trackStats,
      playEvents,
      loudnessCache,
      persistPlaylists,
      updateSettings,
      showToast,
    ]
  );

  // Reorder queue via drag handles
  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setUpNextIds((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const applyArtworkForTrack = useCallback(async (trackId: string, artworkUrl: string) => {
    const offlineUrl = await cacheArtworkOffline(artworkUrl);
    setArtworkCache((prev) => {
      const next = { ...prev, [trackId]: offlineUrl };
      saveArtworkCache(next);
      return next;
    });
    setTracks((prev) =>
      prev.map((t) =>
        t.id === trackId
          ? { ...t, artworkUrl: offlineUrl, hasArtwork: true, artworkScale: undefined }
          : t
      )
    );
  }, []);

  const saveLyricsForTrack = useCallback(
    (saved: SavedLyrics) => {
      setLyricsMap((prev) => {
        const next = { ...prev, [saved.trackId]: saved };
        saveLyricsMap(next);
        return next;
      });
      showToast('Lyrics saved offline');
    },
    [showToast]
  );

  const clearLyricsForTrack = useCallback(
    (trackId: string) => {
      setLyricsMap((prev) => {
        const next = { ...prev };
        delete next[trackId];
        saveLyricsMap(next);
        return next;
      });
      showToast('Lyrics removed');
    },
    [showToast]
  );

  // FIND ARTWORK (iTunes Search API)
  const runArtworkLookup = useCallback(
    async (targetTracks: Track[], onlyMissing: boolean) => {
      const queue = onlyMissing
        ? targetTracks.filter((t) => !t.hasArtwork || !t.artworkUrl)
        : targetTracks;

      if (queue.length === 0) {
        showToast('All selected songs already have artwork');
        return;
      }

      lookupAbortRef.current?.abort();
      const abort = new AbortController();
      lookupAbortRef.current = abort;

      const toReview: ReviewArtworkItem[] = [];
      let found = 0;
      let skipped = onlyMissing ? targetTracks.length - queue.length : 0;

      setLookupProgress({
        kind: 'artwork',
        current: 0,
        total: queue.length,
        trackLabel: queue[0].title,
        found,
        skipped,
        queuedReview: 0,
      });

      for (let i = 0; i < queue.length; i++) {
        if (abort.signal.aborted) break;
        const track = queue[i];
        setLookupProgress({
          kind: 'artwork',
          current: i + 1,
          total: queue.length,
          trackLabel: `${track.title} · ${track.artist}`,
          found,
          skipped,
          queuedReview: toReview.length,
        });

        try {
          const candidates = await searchItunesArtwork(track, abort.signal);
          if (abort.signal.aborted) break;
          const top = candidates[0];
          if (top && top.confidence >= ARTWORK_CONFIDENCE_THRESHOLD) {
            await applyArtworkForTrack(track.id, top.artworkUrl);
            found++;
          } else if (candidates.length > 0) {
            toReview.push({ track, candidates });
          } else {
            skipped++;
          }
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') break;
          skipped++;
        }
      }

      setLookupProgress(null);

      if (!abort.signal.aborted) {
        if (toReview.length > 0) {
          setArtworkReviewQueue(toReview);
        } else if (found > 0) {
          showToast(found === 1 ? 'Artwork saved offline' : `Saved artwork for ${found} songs`);
        } else {
          showToast('No matching artwork found');
        }
      }
    },
    [applyArtworkForTrack, showToast]
  );

  // FIND LYRICS (LRCLIB API)
  const runLyricsLookup = useCallback(
    async (targetTracks: Track[], skipExisting: boolean) => {
      const queue = skipExisting
        ? targetTracks.filter((t) => {
            const existing = lyricsMap[t.id];
            return !existing || (!existing.syncedLyrics && !existing.plainLyrics);
          })
        : targetTracks;

      if (queue.length === 0) {
        showToast('All selected songs already have lyrics');
        return;
      }

      lookupAbortRef.current?.abort();
      const abort = new AbortController();
      lookupAbortRef.current = abort;

      const toReview: ReviewLyricsItem[] = [];
      let found = 0;
      let skipped = skipExisting ? targetTracks.length - queue.length : 0;

      setLookupProgress({
        kind: 'lyrics',
        current: 0,
        total: queue.length,
        trackLabel: queue[0].title,
        found,
        skipped,
        queuedReview: 0,
      });

      for (let i = 0; i < queue.length; i++) {
        if (abort.signal.aborted) break;
        const track = queue[i];
        setLookupProgress({
          kind: 'lyrics',
          current: i + 1,
          total: queue.length,
          trackLabel: `${track.title} · ${track.artist}`,
          found,
          skipped,
          queuedReview: toReview.length,
        });

        try {
          const candidates = await searchLrclibLyrics(track, abort.signal);
          if (abort.signal.aborted) break;
          const top = candidates[0];
          if (top && top.confidence >= LYRICS_CONFIDENCE_THRESHOLD) {
            saveLyricsForTrack({
              trackId: track.id,
              syncedLyrics: top.syncedLyrics,
              plainLyrics: top.plainLyrics,
              source: 'lrclib',
              updatedAt: Date.now(),
            });
            found++;
          } else if (candidates.length > 0) {
            toReview.push({ track, candidates });
          } else {
            skipped++;
          }
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') break;
          skipped++;
        }
      }

      setLookupProgress(null);

      if (!abort.signal.aborted) {
        if (toReview.length > 0) {
          setLyricsReviewQueue(toReview);
        } else if (found > 0) {
          showToast(found === 1 ? 'Lyrics saved offline' : `Saved lyrics for ${found} songs`);
        } else {
          showToast('No matching lyrics found');
        }
      }
    },
    [lyricsMap, saveLyricsForTrack, showToast]
  );

  // Import local audio files (returns newly created IDs; autoPlay=false lets Add songs import without interrupting playback)
  const importAudioFiles = useCallback(
    async (fileList: FileList | File[], opts?: { autoPlay?: boolean }): Promise<string[]> => {
      const autoPlay = opts?.autoPlay ?? true;
      const files = Array.from(fileList).filter(
        (file) =>
          file.type.startsWith('audio/') ||
          /\.(mp3|flac|wav|m4a|aac|ogg|opus|wma|aiff|alac)$/i.test(file.name)
      );
      if (files.length === 0) return [];

      const parsedTracks: Track[] = [];
      const fallbackPalette = ['#7faec4', '#86a38d', '#7e99c9', '#b390ab', '#7eb2a8', '#8db4c9'];
      const now = Date.now();

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const audioUrl = URL.createObjectURL(file);
        const [tags, probedDuration] = await Promise.all([
          parseAudioTags(file),
          probeAudioDuration(audioUrl),
        ]);

        const folderPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath
          ? `/${(file as File & { webkitRelativePath?: string }).webkitRelativePath!.split('/').slice(0, -1).join('/')}`
          : '/Local Files';

        const cleaned = cleanTrackMetadata({
          fileName: file.name,
          rawTitle: tags.title,
          rawArtist: tags.artist,
          rawAlbum: tags.album,
          folderPath,
        });

        parsedTracks.push({
          id: `local-${now}-${i}-${file.name}`,
          fileName: file.name,
          rawTitle: tags.title || file.name,
          rawArtist: tags.artist || '<unknown>',
          rawAlbum: tags.album || '<unknown>',
          title: cleaned.title,
          artist: cleaned.artist,
          album: cleaned.album,
          duration: probedDuration,
          artworkUrl: tags.artworkUrl ?? null,
          hasArtwork: Boolean(tags.artworkUrl),
          audioUrl,
          source: 'library',
          formatLabel: detectFormatLabel(file.name),
          bitrateLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
          fallbackAccent: fallbackPalette[i % fallbackPalette.length],
          addedAt: now - i,
          modifiedAt: file.lastModified || now - i,
          genre: tags.genre,
          year: tags.year,
          folderPath,
          fileSize: file.size,
          replayGainDb: tags.replayGainDb,
        });
      }

      const foundPodcast = parsedTracks.some((t) => t.duration >= PODCAST_THRESHOLD_SEC);

      setTracks((prev) => {
        const hadOnlySamples = prev.every((t) => t.source === 'sample');
        return hadOnlySamples ? parsedTracks : [...parsedTracks, ...prev];
      });
      if (autoPlay && parsedTracks.length > 0) {
        pendingAutoPlayRef.current = true;
        setCurrentTrackId(parsedTracks[0].id);
      }
      showToast(`Added ${parsedTracks.length} local ${parsedTracks.length === 1 ? 'track' : 'tracks'}`);

      if (foundPodcast && !settings.podcastPromptAnswered) {
        setPodcastPromptOpen(true);
      }
      return parsedTracks.map((t) => t.id);
    },
    [showToast, settings.podcastPromptAnswered]
  );

  const resetToSamples = useCallback(() => {
    setTracks((prev) => {
      for (const t of prev) {
        if (t.source === 'library') {
          if (t.audioUrl.startsWith('blob:')) URL.revokeObjectURL(t.audioUrl);
          if (t.artworkUrl?.startsWith('blob:')) URL.revokeObjectURL(t.artworkUrl);
        }
      }
      const fresh = createSampleTracks().map((t) =>
        artworkCache[t.id]
          ? { ...t, artworkUrl: artworkCache[t.id], hasArtwork: true, artworkScale: undefined }
          : t
      );
      setCurrentTrackId(fresh[0]?.id ?? null);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(fresh[0]?.duration ?? 0);
      return fresh;
    });
  }, [artworkCache]);

  // Multi-select long-press helpers
  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  const handleRowPointerDown = (e: React.PointerEvent, trackId: string) => {
    if (selectMode) return;
    longPressTriggeredRef.current = false;
    longPressStartRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setSelectMode(true);
      setSelectedIds(new Set([trackId]));
      if (navigator.vibrate) navigator.vibrate(14);
    }, 460);
  };

  const handleRowPointerMove = (e: React.PointerEvent) => {
    if (!longPressStartRef.current) return;
    const dx = Math.abs(e.clientX - longPressStartRef.current.x);
    const dy = Math.abs(e.clientY - longPressStartRef.current.y);
    if (dx > 10 || dy > 10) clearLongPress();
  };

  const toggleSelectTrack = (trackId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      if (next.size === 0) setSelectMode(false);
      return next;
    });
  };

  const selectedTracks = useMemo(
    () => tracks.filter((t) => selectedIds.has(t.id)),
    [tracks, selectedIds]
  );

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFiles(false);
    if (e.dataTransfer.files?.length) {
      importAudioFiles(e.dataTransfer.files);
    }
  };

  const progress = duration > 0 ? currentTime / duration : 0;
  const activeReviewArtwork = artworkReviewQueue[0] ?? null;
  const activeReviewLyrics = lyricsReviewQueue[0] ?? null;

  return (
    <div
      className="relative min-h-screen w-full text-[#F3F0FF]"
      style={{
        backgroundColor: DEFAULT_SONORA_THEME.background,
        backgroundImage: getThemePatternStyle(DEFAULT_SONORA_THEME),
        backgroundAttachment: 'fixed',
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingFiles) setIsDraggingFiles(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFiles(false);
      }}
      onDrop={handleDrop}
    >
      <LoadingScreen visible={libraryLoading} theme={DEFAULT_SONORA_THEME} />
      {/* Hidden dual-deck <audio> engine for gapless & crossfade playback */}
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => {
          if (activeDeckRef.current !== 'a') return;
          if (!currentTrack?.virtualLoop) {
            const t = e.currentTarget.currentTime;
            setCurrentTime(t);
            if (currentTrack && currentTrack.duration >= PODCAST_THRESHOLD_SEC && Math.floor(t) % 3 === 0) {
              persistPodcastPos(currentTrack.id, t);
            }
          }
        }}
        onLoadedMetadata={(e) => {
          if (activeDeckRef.current !== 'a') return;
          if (!currentTrack?.virtualLoop && Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onPlay={() => {
          if (activeDeckRef.current !== 'a') return;
          consecutiveErrorsRef.current = 0;
          setIsPlaying(true);
          syncMediaSessionPlayback(true, currentTime, duration || currentTrack?.duration || 0);
        }}
        onPause={() => {
          if (activeDeckRef.current !== 'a') return;
          setIsPlaying(false);
          syncMediaSessionPlayback(false, currentTime, duration || currentTrack?.duration || 0);
        }}
        onEnded={() => {
          if (activeDeckRef.current !== 'a') return;
          if (!currentTrack?.virtualLoop) {
            handleNext(true);
          }
        }}
        onError={() => {
          if (activeDeckRef.current !== 'a' || !currentTrack) return;
          consecutiveErrorsRef.current += 1;
          const maxRetries = Math.min(5, Math.max(1, tracks.length));
          if (consecutiveErrorsRef.current >= maxRetries) {
            consecutiveErrorsRef.current = 0;
            pendingAutoPlayRef.current = false;
            setIsPlaying(false);
            showToast('Stopped — multiple files could not be played');
            return;
          }
          showToast(`Skipped "${currentTrack.title}" — unable to play`);
          handleNext(true);
        }}
      />
      <audio
        ref={deckBRef}
        preload="metadata"
        onTimeUpdate={(e) => {
          if (activeDeckRef.current !== 'b') return;
          if (!currentTrack?.virtualLoop) {
            const t = e.currentTarget.currentTime;
            setCurrentTime(t);
            if (currentTrack && currentTrack.duration >= PODCAST_THRESHOLD_SEC && Math.floor(t) % 3 === 0) {
              persistPodcastPos(currentTrack.id, t);
            }
          }
        }}
        onLoadedMetadata={(e) => {
          if (activeDeckRef.current !== 'b') return;
          if (!currentTrack?.virtualLoop && Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onPlay={() => {
          if (activeDeckRef.current !== 'b') return;
          consecutiveErrorsRef.current = 0;
          setIsPlaying(true);
          syncMediaSessionPlayback(true, currentTime, duration || currentTrack?.duration || 0);
        }}
        onPause={() => {
          if (activeDeckRef.current !== 'b') return;
          setIsPlaying(false);
          syncMediaSessionPlayback(false, currentTime, duration || currentTrack?.duration || 0);
        }}
        onEnded={() => {
          if (activeDeckRef.current !== 'b') return;
          if (!currentTrack?.virtualLoop) {
            handleNext(true);
          }
        }}
        onError={() => {
          if (activeDeckRef.current !== 'b' || !currentTrack) return;
          consecutiveErrorsRef.current += 1;
          const maxRetries = Math.min(5, Math.max(1, tracks.length));
          if (consecutiveErrorsRef.current >= maxRetries) {
            consecutiveErrorsRef.current = 0;
            pendingAutoPlayRef.current = false;
            setIsPlaying(false);
            showToast('Stopped — multiple files could not be played');
            return;
          }
          showToast(`Skipped "${currentTrack.title}" — unable to play`);
          handleNext(true);
        }}
      />

      {/* Hidden local file & folder inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.opus"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) importAudioFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        accept="audio/*"
        className="hidden"
        onChange={async (e) => {
          const files = e.target.files;
          const resolver = folderPickerForAddSongsRef.current;
          folderPickerForAddSongsRef.current = null;
          if (files && files.length > 0) {
            const importedIds = await importAudioFiles(files, { autoPlay: !resolver });
            resolver?.(importedIds);
          } else {
            resolver?.([]);
          }
          e.target.value = '';
        }}
      />

      {/* Atmospheric top wash tinted from current track's artwork or Aurora accent */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px]"
        style={{
          background: `radial-gradient(ellipse 72% 88% at 50% -18%, rgba(${accent.rgb}, 0.16) 0%, rgba(20, 16, 41, 0) 72%)`,
          transition: 'background 320ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        aria-hidden="true"
      />

      {/* Drag-and-drop overlay */}
      {isDraggingFiles && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111113]/90 backdrop-blur-sm"
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setIsDraggingFiles(false);
          }}
        >
          <div className="flex flex-col items-center gap-3 rounded-[28px] bg-[#19191d] px-10 py-10 text-center ring-1 ring-white/15">
            <IconFolder size={38} style={{ color: accent.hex }} />
            <p className="font-display text-[19px] font-semibold text-white">Drop audio files</p>
            <p className="text-[13px] text-[#A1A1AA]">Played directly on device · never uploaded</p>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <div className="relative z-10 mx-auto max-w-6xl px-5 pb-48 sm:px-8 lg:px-12">
        {/* Header switches smoothly into multi-select toolbar */}
        {selectMode ? (
          <header className="flex h-[76px] items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectMode(false);
                  setSelectedIds(new Set());
                }}
                aria-label="Exit selection"
                className="coda-press flex h-11 w-11 items-center justify-center rounded-full text-[#D4D4D8] hover:bg-white/[0.08] cursor-pointer"
              >
                <IconClose size={22} />
              </button>
              <span className="font-display text-[18px] font-semibold tabular-nums text-[#F4F4F6]">
                {selectedIds.size} selected
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (selectedIds.size === visibleTracks.length) {
                    setSelectedIds(new Set());
                    setSelectMode(false);
                  } else {
                    setSelectedIds(new Set(visibleTracks.map((t) => t.id)));
                  }
                }}
                className="coda-press h-10 rounded-full px-3.5 text-[13px] font-medium text-[#D4D4D8] hover:bg-white/[0.08] cursor-pointer whitespace-nowrap"
              >
                {selectedIds.size === visibleTracks.length ? 'Clear' : 'Select all'}
              </button>

              <button
                type="button"
                onClick={() => setMultiMenuOpen(true)}
                aria-label="Selected songs options"
                className="coda-press flex h-11 w-11 items-center justify-center rounded-full text-[#F2F2F4] hover:bg-white/[0.08] cursor-pointer"
              >
                <IconMoreVertical size={22} />
              </button>
            </div>
          </header>
        ) : (
          <header className="flex h-[76px] items-center justify-between gap-4">
            <h1 className="font-display text-[30px] font-bold tracking-[-0.03em] text-[#F3F0FF] whitespace-nowrap">
              {activeTab === 'home' ? 'Sonora' : activeTab === 'gem' ? 'Gem' : activeTab === 'playlists' ? 'Playlists' : 'Library'}
            </h1>

            <div className="flex items-center gap-1 shrink-0">
              {activeTab !== 'home' &&
                (searchOpen ? (
                  <div className="flex h-10 w-44 sm:w-64 items-center gap-2 rounded-full bg-white/[0.07] px-3.5 ring-1 ring-white/[0.08]">
                    <IconSearch size={18} className="shrink-0 text-[#8E8E98]" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter"
                      aria-label="Filter library"
                      className="w-full bg-transparent text-[14px] text-[#F2F2F4] placeholder-[#71717A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSearchOpen(false);
                      }}
                      aria-label="Close search"
                      className="coda-press flex h-6 w-6 items-center justify-center rounded-full text-[#8E8E98] hover:text-white cursor-pointer"
                    >
                      <IconClose size={15} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    aria-label="Search"
                    className="coda-press flex h-11 w-11 items-center justify-center rounded-full text-[#A1A1AA] hover:bg-white/[0.07] hover:text-white cursor-pointer"
                  >
                    <IconSearch size={21} />
                  </button>
                ))}

              <SecondaryMenu
                accent={accent}
                librarySort={settings.librarySort}
                sleepOption={sleepOption}
                sleepMinutesLeft={sleepMinutesLeft}
                hasImportedTracks={hasImportedTracks}
                open={menuOpen}
                onToggleOpen={() => setMenuOpen((v) => !v)}
                onClose={() => setMenuOpen(false)}
                onChangeSort={(librarySort: LibrarySort) => updateSettings({ librarySort })}
                onOpenSettings={() => setSettingsOpen(true)}
                onOpenSleepSheet={() => setSleepSheetOpen(true)}
                onAddFiles={() => fileInputRef.current?.click()}
                onAddFolder={addFolder}
                onClearImported={resetToSamples}
              />
            </div>
          </header>
        )}

        {/* Spacious Two-Column Layout on Tablet/Desktop */}
        <main className="mt-2 lg:mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-16">
          <section aria-label="Library">
            {/* Contextual sub-bar for Library (Tracks/Podcasts) and Playlists */}
            {(activeTab === 'tracks' || activeTab === 'podcasts' || (activeTab === 'playlists' && !openPlaylist)) && (
              <div className="mb-5 flex items-center justify-between gap-2 px-1">
                {(activeTab === 'tracks' || activeTab === 'podcasts') ? (
                  <div className="flex items-center gap-0.5 rounded-full bg-white/[0.06] p-1">
                    {(['tracks', 'podcasts'] as const).map((sub) => {
                      const active = activeTab === sub;
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => setActiveTab(sub)}
                          className={`coda-press rounded-full px-3.5 py-1.5 text-[13px] font-medium cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-white/[0.14] text-white'
                              : 'text-[#9A9AA3] hover:text-white'
                          }`}
                        >
                          {sub === 'tracks' ? 'Tracks' : 'Podcasts'}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <h2 className="font-display text-[20px] font-semibold tracking-[-0.02em] text-[#F4F4F6]">
                    Playlists
                  </h2>
                )}

                <div className="flex items-center gap-3 text-[13px]">
                  {activeTab === 'tracks' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSortSheetOpen(true)}
                        aria-label="Sort tracks"
                        className="coda-press flex h-8 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-[12px] font-medium text-[#E4E4E7] hover:bg-white/[0.12] cursor-pointer whitespace-nowrap"
                      >
                        <IconSort size={14} style={{ color: accent.hex }} />
                        <span className="hidden sm:inline">
                          {TRACK_SORT_OPTIONS.find((o) => o.id === settings.librarySort)?.label ?? 'Sort'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="coda-press font-medium text-[#A1A1AA] hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        Add audio
                      </button>
                    </div>
                  )}
                  {activeTab === 'playlists' && !openPlaylist && (
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const defaultVal = Math.min(10, autoPlaylistPool.length);
                          setAutoCountInput(defaultVal > 0 ? String(defaultVal) : '');
                          setAutoPlaylistPromptOpen(true);
                        }}
                        className="coda-press flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-[12.5px] font-medium text-[#E4E4E7] hover:bg-white/[0.11] cursor-pointer whitespace-nowrap"
                      >
                        <IconShuffle size={14} style={{ color: accent.hex }} />
                        <span>Auto playlist</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNewPlaylistName('');
                          setNewPlaylistPromptOpen(true);
                        }}
                        aria-label="New playlist"
                        className="coda-press flex items-center gap-1 font-medium text-[#A1A1AA] hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        <IconPlus size={18} />
                        <span>New</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* HOME SCREEN */}
            {activeTab === 'home' ? (
              <HomeView
                tracks={tracks}
                podcastEpisodes={podcastEpisodes}
                favoriteIds={favoriteIds}
                trackStats={trackStats}
                playEvents={playEvents}
                gemState={gemState}
                currentTrackId={currentTrack?.id ?? null}
                isPlaying={isPlaying}
                accent={accent}
                showRaw={showRaw}
                onOpenTracks={() => setActiveTab('tracks')}
                onOpenPodcasts={() => setActiveTab('podcasts')}
                onOpenGem={() => setActiveTab('gem')}
                onOpenStats={() => setStatsOpen(true)}
                onOpenSettings={() => setSettingsOpen(true)}
                onPlayTrack={(track) => playTrack(track)}
                onToggleTrackPlay={(track) => {
                  if (track.id === currentTrackId) {
                    togglePlayPause();
                  } else {
                    playTrack(track);
                  }
                }}
                onPlayQueue={(queueTracks, label) => {
                  if (queueTracks.length === 0) return;
                  const [first, ...rest] = queueTracks;
                  contextIdsRef.current = queueTracks.map((t) => t.id);
                  setUpNextIds(rest.map((t) => t.id));
                  playTrack(first);
                  if (label) showToast(`Playing ${label}`);
                }}
              />
            ) : activeTab === 'gem' ? (
              <GemView
                gemState={gemState}
                tracks={tracks}
                playlists={playlists}
                accent={accent}
                onImportPlaylist={importGemPlaylist}
                onOpenImportedPlaylist={(playlistId) => {
                  setActiveTab('playlists');
                  setOpenPlaylistId(playlistId);
                }}
              />
            ) : activeTab === 'podcasts' ? (
              <PodcastsView
                episodes={podcastEpisodes}
                currentTrackId={currentTrack?.id ?? null}
                isPlaying={isPlaying}
                currentTime={currentTime}
                savedPositions={podcastPositions}
                playbackSpeed={playbackSpeed}
                accent={accent}
                showRaw={showRaw}
                onPlayEpisode={(ep, resumeSec) => playTrack(ep, resumeSec)}
                onToggleEpisodePlay={(ep, resumeSec) => toggleEpisodePlay(ep, resumeSec)}
                onSkipRelative={handleSkipRelative}
                onChangeSpeed={setPlaybackSpeed}
                onOpenMenu={(ep) => setSongMenuTrack(ep)}
              />
            ) : activeTab === 'playlists' && !openPlaylist ? (
              playlists.length === 0 ? (
                <div className="py-20 text-center">
                  <IconPlaylist size={36} className="mx-auto text-white/25" />
                  <p className="mt-3 text-[15px] text-[#A1A1AA]">No playlists yet</p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setNewPlaylistName('');
                        setNewPlaylistPromptOpen(true);
                      }}
                      className="coda-press h-10 rounded-full px-5 text-[13.5px] font-medium cursor-pointer"
                      style={{ backgroundColor: accent.hex, color: accent.inkHex }}
                    >
                      Create playlist
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const defaultVal = Math.min(10, autoPlaylistPool.length);
                        setAutoCountInput(defaultVal > 0 ? String(defaultVal) : '');
                        setAutoPlaylistPromptOpen(true);
                      }}
                      className="coda-press flex h-10 items-center gap-2 rounded-full bg-white/[0.08] px-5 text-[13.5px] font-medium text-[#F2F2F4] hover:bg-white/[0.12] cursor-pointer"
                    >
                      <IconShuffle size={15} style={{ color: accent.hex }} />
                      <span>Auto playlist</span>
                    </button>
                  </div>
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.045]">
                  {playlists.map((pl) => {
                    const firstTrack = pl.trackIds
                      .map((id) => tracks.find((t) => t.id === id))
                      .find(Boolean);
                    return (
                      <li key={pl.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setOpenPlaylistId(pl.id)}
                          className="coda-press flex min-w-0 flex-1 items-center gap-4 rounded-2xl px-2 py-3 text-left hover:bg-white/[0.04] cursor-pointer sm:px-3"
                        >
                          <ArtworkStage
                            artworkUrl={firstTrack?.artworkUrl ?? null}
                            artworkScale={firstTrack?.artworkScale}
                            alt={pl.name}
                            title={pl.name}
                            accentHex={accent.hex}
                            roundedClass="rounded-[13px]"
                            className="h-[54px] w-[54px] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-display text-[15.5px] font-semibold text-[#F2F2F4]">
                              {pl.name}
                            </p>
                            <p className="mt-0.5 text-[13px] text-[#9A9AA3] tabular-nums">
                              {pl.trackIds.length} {pl.trackIds.length === 1 ? 'song' : 'songs'}
                            </p>
                          </div>
                          <IconChevronRight size={19} className="shrink-0 text-[#6B6B73]" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setPlaylistMenuTarget(pl)}
                          aria-label={`More options for ${pl.name}`}
                          className="coda-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#8E8E98] hover:bg-white/[0.07] hover:text-white cursor-pointer"
                        >
                          <IconMoreVertical size={20} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : (
              <>
                {activeTab === 'playlists' && openPlaylist && (
                  <div className="mb-3 flex items-center justify-between gap-2 px-1">
                    <button
                      type="button"
                      onClick={() => setOpenPlaylistId(null)}
                      className="coda-press flex min-w-0 items-center gap-2 rounded-full py-1.5 pr-3 text-[14px] font-medium text-[#D4D4D8] hover:text-white cursor-pointer"
                    >
                      <IconArrowLeft size={19} className="shrink-0" />
                      <span className="truncate">{openPlaylist.name}</span>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {openPlaylist.suggestedSongs && openPlaylist.suggestedSongs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSuggestedSongsOpen(true)}
                          className="coda-press flex h-9 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.06] px-3 text-[12.5px] font-medium text-[#F2F2F4] hover:bg-white/[0.12] cursor-pointer whitespace-nowrap"
                        >
                          <IconGem size={14} style={{ color: accent.hex }} />
                          <span>Suggested songs</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setAddSongsTarget({
                            playlistId: openPlaylist.id,
                            name: openPlaylist.name,
                            existingTrackIds: openPlaylist.trackIds,
                          })
                        }
                        className="coda-press flex h-9 items-center gap-1.5 rounded-full bg-white/[0.07] px-3.5 text-[13px] font-medium text-[#F2F2F4] hover:bg-white/[0.12] cursor-pointer whitespace-nowrap"
                      >
                        <IconPlus size={15} />
                        <span>Add songs</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPlaylistMenuTarget(openPlaylist)}
                        aria-label={`Playlist options for ${openPlaylist.name}`}
                        className="coda-press flex h-10 w-10 items-center justify-center rounded-full text-[#A1A1AA] hover:bg-white/[0.07] hover:text-white cursor-pointer"
                      >
                        <IconMoreVertical size={20} />
                      </button>
                    </div>
                  </div>
                )}

                <div className="mb-2 flex items-center gap-2 px-2 text-[12.5px] text-[#7E7E87]">
                  <span className="tabular-nums">
                    {visibleTracks.length} {visibleTracks.length === 1 ? 'track' : 'tracks'}
                  </span>
                  {ignoreShorterMin > 0 && activeTab === 'tracks' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">≥ {ignoreShorterMin}m</span>
                    </>
                  )}
                  {showRaw && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span style={{ color: accent.hex }}>Raw filenames</span>
                    </>
                  )}
                </div>

                {visibleTracks.length === 0 ? (
                  <div className="py-16 text-center">
                    <p className="text-[15px] text-[#A1A1AA]">
                      {openPlaylist ? 'This playlist is empty' : 'No matching tracks'}
                    </p>
                    {openPlaylist && (
                      <button
                        type="button"
                        onClick={() =>
                          setAddSongsTarget({
                            playlistId: openPlaylist.id,
                            name: openPlaylist.name,
                            existingTrackIds: openPlaylist.trackIds,
                          })
                        }
                        className="coda-press mt-4 h-10 rounded-full px-5 text-[13.5px] font-medium cursor-pointer"
                        style={{ backgroundColor: accent.hex, color: accent.inkHex }}
                      >
                        Add songs
                      </button>
                    )}
                  </div>
                ) : (
                  <ul className="divide-y divide-white/[0.045]">
                    {visibleTracks.map((track) => {
                      const isActive = track.id === currentTrack?.id;
                      const isSelected = selectedIds.has(track.id);
                      const isFav = favoriteIds.has(track.id);
                      const displayTitle = showRaw ? track.fileName : track.title;
                      const displayArtist = showRaw
                        ? track.rawArtist || '<unknown>'
                        : track.artist;

                      return (
                        <li
                          key={track.id}
                          data-track-id={track.id}
                          className={`rounded-2xl transition-colors ${
                            isSelected ? 'bg-white/[0.07]' : ''
                          }`}
                        >
                          <SwipeTrackRow
                            disabled={selectMode}
                            onSwipeQueue={() => queueAddToEnd([track.id])}
                          >
                            <div className="flex items-center">
                              <button
                                type="button"
                                onPointerDown={(e) => handleRowPointerDown(e, track.id)}
                                onPointerMove={handleRowPointerMove}
                                onPointerUp={clearLongPress}
                                onPointerCancel={clearLongPress}
                                onContextMenu={(e) => {
                                  e.preventDefault();
                                  if (!selectMode) {
                                    setSelectMode(true);
                                    setSelectedIds(new Set([track.id]));
                                  }
                                }}
                                onClick={() => {
                                  if (longPressTriggeredRef.current) {
                                    longPressTriggeredRef.current = false;
                                    return;
                                  }
                                  if (selectMode) {
                                    toggleSelectTrack(track.id);
                                  } else {
                                    playTrack(track);
                                  }
                                }}
                                className="coda-press group flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl px-2 py-2.5 text-left hover:bg-white/[0.04] cursor-pointer sm:px-3"
                              >
                                {selectMode && (
                                  <span
                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full ring-1 transition-colors"
                                    style={
                                      isSelected
                                        ? {
                                            backgroundColor: accent.hex,
                                            color: accent.inkHex,
                                            borderColor: accent.hex,
                                          }
                                        : { borderColor: 'rgba(255,255,255,0.28)' }
                                    }
                                    aria-hidden="true"
                                  >
                                    {isSelected && <IconCheck size={14} />}
                                  </span>
                                )}

                                <div className="relative h-[52px] w-[52px] shrink-0">
                                  <ArtworkStage
                                    artworkUrl={track.artworkUrl}
                                    artworkScale={track.artworkScale}
                                    alt={`${track.title} album art`}
                                    title={track.title}
                                    accentHex={track.fallbackAccent}
                                    roundedClass="rounded-[12px]"
                                    className="h-full w-full"
                                  />
                                  {isActive && !selectMode && (
                                    <div className="absolute inset-0 flex items-center justify-center rounded-[12px] bg-black/48">
                                      {isPlaying ? (
                                        <div className="flex h-4 items-end gap-[3px]" aria-hidden="true">
                                          <span
                                            className="eq-bar-1 h-full w-[3px] rounded-full"
                                            style={{ backgroundColor: accent.hex }}
                                          />
                                          <span
                                            className="eq-bar-2 h-full w-[3px] rounded-full"
                                            style={{ backgroundColor: accent.hex }}
                                          />
                                          <span
                                            className="eq-bar-3 h-full w-[3px] rounded-full"
                                            style={{ backgroundColor: accent.hex }}
                                          />
                                        </div>
                                      ) : (
                                        <span
                                          className="h-2 w-2 rounded-full"
                                          style={{ backgroundColor: accent.hex }}
                                          aria-hidden="true"
                                        />
                                      )}
                                    </div>
                                  )}
                                </div>

                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`truncate font-display text-[15px] leading-snug tracking-[-0.012em] accent-transition ${
                                      isActive
                                        ? 'font-semibold'
                                        : 'font-medium text-[#ECECEF] group-hover:text-white'
                                    }`}
                                    style={isActive ? { color: accent.hex } : undefined}
                                  >
                                    {displayTitle}
                                  </p>
                                  <p className="mt-0.5 truncate text-[13px] text-[#9A9AA3]">
                                    {displayArtist}
                                    {!showRaw && track.album && track.album !== 'On this device' && (
                                      <>
                                        <span className="mx-1.5 text-[#52525B]" aria-hidden="true">
                                          ·
                                        </span>
                                        <span className="text-[#7C7C85]">{track.album}</span>
                                      </>
                                    )}
                                  </p>
                                </div>

                                {isFav && (
                                  <IconHeart
                                    size={15}
                                    filled
                                    className="shrink-0"
                                    style={{ color: accent.hex }}
                                  />
                                )}

                                <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-[#787882]">
                                  {formatTime(track.duration)}
                                </span>
                              </button>

                              {!selectMode && (
                                <button
                                  type="button"
                                  onClick={() => setSongMenuTrack(track)}
                                  aria-label={`More options for ${track.title}`}
                                  className="coda-press flex h-11 w-10 shrink-0 items-center justify-center rounded-full text-[#7C7C85] hover:bg-white/[0.07] hover:text-white cursor-pointer"
                                >
                                  <IconMoreVertical size={20} />
                                </button>
                              )}
                            </div>
                          </SwipeTrackRow>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </section>

          {/* Calm Resting Artwork Stage on Tablet Landscape & Desktop */}
          {currentTrack && (
            <aside className="hidden lg:block sticky top-12 pt-4">
              <button
                type="button"
                onClick={() => setFullOpen(true)}
                className="coda-press group block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-[32px] cursor-pointer"
                aria-label="Expand now playing"
              >
                <div className="relative">
                  <div
                    className="pointer-events-none absolute -inset-2.5 rounded-[36px] blur-[28px]"
                    style={{
                      backgroundColor: `rgba(${accent.rgb}, ${isPlaying ? 0.28 : 0.14})`,
                      transition: 'background-color 600ms ease',
                    }}
                    aria-hidden="true"
                  />
                  <ArtworkStage
                    artworkUrl={currentTrack.artworkUrl}
                    artworkScale={currentTrack.artworkScale}
                    alt={`${currentTrack.title} cover artwork`}
                    title={currentTrack.title}
                    accentHex={accent.hex}
                    pausedScale
                    isPlaying={isPlaying}
                    roundedClass="rounded-[30px]"
                    className="w-full"
                    shadow
                  />
                </div>
              </button>

              <div className="mt-6 flex items-start justify-between gap-4 px-1">
                <div className="min-w-0">
                  <p className="truncate font-display text-[20px] font-semibold tracking-[-0.02em] text-[#F4F4F6]">
                    {showRaw ? currentTrack.fileName : currentTrack.title}
                  </p>
                  <p className="mt-1 truncate text-[14.5px] text-[#A1A1AA]">
                    {showRaw ? currentTrack.rawArtist || '<unknown>' : currentTrack.artist}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="coda-press flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-lg cursor-pointer accent-transition"
                  style={{
                    backgroundColor: accent.hex,
                    color: accent.inkHex,
                  }}
                >
                  <PlayPauseIcon isPlaying={isPlaying} className="h-5 w-5" />
                </button>
              </div>
            </aside>
          )}
        </main>
      </div>

      {/* A-Z Alphabet scroller (only when sorted by name or artist) */}
      <AlphabetScroller
        visible={showAlphabetScroller}
        letters={alphabetLetters}
        isScrolling={isLibraryScrolling}
        onSelectLetter={(letter) => {
          const match = visibleTracks.find((t) => {
            const val = settings.librarySort === 'artist' ? t.artist : t.title;
            const ch = val.trim().charAt(0).toUpperCase();
            return (/[A-Z]/.test(ch) ? ch : '#') === letter;
          });
          if (match) {
            const el = document.querySelector(`[data-track-id="${CSS.escape(match.id)}"]`);
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }}
      />

      {/* 5-second glassy Undo pill bar */}
      {pendingUndo && (
        <div
          className="fixed inset-x-0 z-[60] flex justify-center px-4"
          style={{
            bottom: currentTrack
              ? 'calc(154px + max(8px, env(safe-area-inset-bottom)))'
              : 'calc(80px + max(8px, env(safe-area-inset-bottom)))',
          }}
        >
          <div className="coda-glass flex items-center gap-3 rounded-full py-2 pr-2 pl-4 shadow-2xl">
            <span className="text-[13.5px] font-medium text-white">{pendingUndo.label}</span>
            <button
              type="button"
              onClick={triggerUndo}
              className="coda-press inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#111316] cursor-pointer"
            >
              <IconUndo size={14} />
              Undo
            </button>
          </div>
        </div>
      )}

      {/* Quiet transient toast above mini player & bottom bar */}
      {toast && !pendingUndo && (
        <div
          className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
          style={{
            bottom: currentTrack
              ? 'calc(152px + max(8px, env(safe-area-inset-bottom)))'
              : 'calc(80px + max(8px, env(safe-area-inset-bottom)))',
          }}
        >
          <div className="coda-glass rounded-full px-4 py-2 text-[13px] font-medium text-[#F4F4F6] shadow-lg">
            {toast}
          </div>
        </div>
      )}

      {/* Bottom Mini Player (floats cleanly above bottom navigation bar) */}
      {currentTrack && (
        <MiniPlayer
          track={currentTrack}
          isPlaying={isPlaying}
          progress={progress}
          accent={accent}
          showRaw={showRaw}
          onOpen={() => setFullOpen(true)}
          onTogglePlay={togglePlayPause}
          onNext={() => handleNext(false)}
          onPrev={() => handlePrev()}
        />
      )}

      {/* Persistent 4-tab Bottom Bar: Home, Library, Gem, Playlists */}
      <BottomNav
        activeTab={
          (activeTab === 'tracks' || activeTab === 'podcasts' ? 'library' : activeTab) as NavTab
        }
        accent={accent}
        onSelect={(tab) => {
          if (tab === 'home') {
            setActiveTab('home');
          } else if (tab === 'library') {
            setActiveTab((prev) => (prev === 'podcasts' ? 'podcasts' : 'tracks'));
          } else if (tab === 'gem') {
            setActiveTab('gem');
          } else {
            setActiveTab('playlists');
            setOpenPlaylistId(null);
          }
        }}
      />

      {/* Redesigned Now Playing Screen */}
      {currentTrack && (
        <FullPlayerSheet
          open={fullOpen}
          track={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          shuffle={shuffle}
          repeatMode={repeatMode}
          isFavorite={favoriteIds.has(currentTrack.id)}
          accent={accent}
          showRaw={showRaw}
          hasLyrics={Boolean(
            lyricsMap[currentTrack.id]?.syncedLyrics || lyricsMap[currentTrack.id]?.plainLyrics
          )}
          queueCount={upNextTracks.length}
          eqEnabled={eqSettings.enabled}
          sleepOption={sleepOption}
          sleepMinutesLeft={sleepMinutesLeft}
          playbackSpeed={playbackSpeed}
          pitchSemitones={pitchSemitones}
          onClose={() => setFullOpen(false)}
          onTogglePlay={togglePlayPause}
          onPrev={handlePrev}
          onNext={() => handleNext(false)}
          onSkipRelative={handleSkipRelative}
          onSeek={handleSeek}
          onToggleShuffle={() => setShuffle((s) => !s)}
          onCycleRepeat={cycleRepeat}
          onToggleFavorite={() => toggleFavorite(currentTrack.id)}
          onChangeSpeed={setPlaybackSpeed}
          onChangePitch={setPitchSemitones}
          onToggleEq={(enabled) => {
            ensureAudioEngine();
            setEqSettings((prev) => ({ ...prev, enabled }));
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onEditSong={() => setEditSongTrack(currentTrack)}
          onOpenLyrics={() => setLyricsOpen(true)}
          onOpenQueue={() => setQueueOpen(true)}
          onOpenEqualizer={() => setEqOpen(true)}
          onOpenSleepSheet={() => setSleepSheetOpen(true)}
          onFindArtwork={() => runArtworkLookup([currentTrack], false)}
          onFindLyrics={() => runLyricsLookup([currentTrack], false)}
            onTriggerAddFiles={() => fileInputRef.current?.click()}
          onTriggerAddFolder={addFolder}
        />
      )}

      {/* Queue bottom sheet with drag handles */}
      <QueueSheet
        open={queueOpen}
        currentTrack={currentTrack}
        upNextTracks={upNextTracks}
        accent={accent}
        showRaw={showRaw}
        onClose={() => setQueueOpen(false)}
        onPlayTrack={(t) => playTrack(t)}
        onRemoveQueued={(idx) => setUpNextIds((prev) => prev.filter((_, i) => i !== idx))}
        onReorderQueue={reorderQueue}
        onClearQueue={() => {
          setUpNextIds([]);
          showToast('Queue cleared');
        }}
      />

      {/* First-found podcast prompt: "Remove podcasts from Tracks?" */}
      <ActionBottomSheet
        open={podcastPromptOpen}
        title="Remove podcasts from Tracks?"
        onClose={() => {
          updateSettings({ podcastPromptAnswered: true });
          setPodcastPromptOpen(false);
        }}
      >
        <div className="px-3 pb-3 pt-2">
          <p className="text-[14.5px] leading-relaxed text-[#B4B4BC]">
            Audio 10 minutes or longer was found. Hide those items from Tracks and keep them in Podcasts instead? Nothing is deleted.
          </p>
          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                updateSettings({ hidePodcasts: false, podcastPromptAnswered: true });
                setPodcastPromptOpen(false);
              }}
              className="coda-press h-11 rounded-full px-5 text-[14px] font-medium text-[#D4D4D8] hover:bg-white/[0.08] cursor-pointer whitespace-nowrap"
            >
              Keep in Tracks
            </button>
            <button
              type="button"
              onClick={() => {
                updateSettings({ hidePodcasts: true, podcastPromptAnswered: true });
                setPodcastPromptOpen(false);
                showToast('Podcasts hidden from Tracks');
              }}
              className="coda-press h-11 rounded-full px-5 text-[14px] font-medium cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: accent.hex, color: accent.inkHex }}
            >
              Hide podcasts
            </button>
          </div>
        </div>
      </ActionBottomSheet>

      {/* "Ignore audio shorter than" picker sheet */}
      <ActionBottomSheet
        open={ignoreSheetOpen}
        title="Ignore audio shorter than"
        onClose={() => setIgnoreSheetOpen(false)}
      >
        {IGNORE_SHORTER_OPTIONS.map((min) => {
          const active = ignoreShorterMin === min;
          const label = min === 0 ? 'Off' : `${min} minutes`;
          return (
            <button
              key={min}
              type="button"
              onClick={() => {
                updateSettings({ ignoreShorterMin: min });
                setIgnoreSheetOpen(false);
                showToast(min === 0 ? 'Showing all lengths' : `Ignoring audio under ${min} min`);
              }}
              className="coda-press flex min-h-[48px] w-full items-center justify-between rounded-2xl px-4 py-2.5 text-left text-[15px] hover:bg-white/[0.06] cursor-pointer"
            >
              <span className={active ? 'font-semibold text-white' : 'text-[#ECECEF]'}>
                {label}
              </span>
              {active && <IconCheck size={19} style={{ color: accent.hex }} />}
            </button>
          );
        })}
      </ActionBottomSheet>

      {/* Sleep timer picker sheet (Off, 15, 30, 45, 60, custom minutes, Finish current song) */}
      <ActionBottomSheet
        open={sleepSheetOpen}
        title="Sleep timer"
        subtitle={
          sleepOption === 'end'
            ? 'Pauses after current song'
            : sleepMinutesLeft !== null
            ? `${sleepMinutesLeft} min left`
            : undefined
        }
        onClose={() => setSleepSheetOpen(false)}
      >
        {([
          { label: 'Off', value: null as SleepOption },
          { label: '15 minutes', value: 15 as SleepOption },
          { label: '30 minutes', value: 30 as SleepOption },
          { label: '45 minutes', value: 45 as SleepOption },
          { label: '60 minutes', value: 60 as SleepOption },
          { label: 'Finish current song', value: 'end' as SleepOption },
        ]).map((opt) => {
          const active = sleepOption === opt.value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              onClick={() => {
                selectSleepOption(opt.value);
                setSleepSheetOpen(false);
              }}
              className="coda-press flex min-h-[48px] w-full items-center justify-between rounded-2xl px-4 py-2.5 text-left text-[15px] hover:bg-white/[0.06] cursor-pointer"
            >
              <span className={active ? 'font-semibold text-white' : 'text-[#ECECEF]'}>
                {opt.label}
              </span>
              {active && <IconCheck size={19} style={{ color: accent.hex }} />}
            </button>
          );
        })}

        <form
          className="mt-2 flex items-center gap-2 border-t border-white/[0.07] px-2 pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            const mins = Math.max(1, Math.min(480, Math.round(Number(customSleepInput))));
            if (!Number.isFinite(mins)) return;
            selectSleepOption(mins);
            setSleepSheetOpen(false);
          }}
        >
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={480}
            value={customSleepInput}
            onChange={(e) => setCustomSleepInput(e.target.value)}
            placeholder="Custom min"
            aria-label="Custom sleep timer minutes"
            className="h-11 flex-1 rounded-full bg-white/[0.06] px-4 font-mono text-[14px] text-white outline-none ring-1 ring-white/[0.08] focus:ring-[var(--accent)]"
          />
          <button
            type="submit"
            className="coda-press h-11 rounded-full bg-[var(--accent)] px-5 text-[13.5px] font-semibold text-[#111316] cursor-pointer"
          >
            Set
          </button>
        </form>
      </ActionBottomSheet>

      {/* SONG THREE-DOTS BOTTOM SHEET */}
      <ActionBottomSheet
        open={Boolean(songMenuTrack)}
        title={songMenuTrack ? (showRaw ? songMenuTrack.fileName : songMenuTrack.title) : undefined}
        subtitle={songMenuTrack?.artist}
        onClose={() => setSongMenuTrack(null)}
      >
        {songMenuTrack && (
          <>
            <SheetRow
              icon={<IconPlayNext size={20} />}
              label="Play next"
              onClick={() => {
                queuePlayNext([songMenuTrack.id]);
                setSongMenuTrack(null);
              }}
            />
            <SheetRow
              icon={<IconAddQueue size={20} />}
              label="Add to queue"
              onClick={() => {
                queueAddToEnd([songMenuTrack.id]);
                setSongMenuTrack(null);
              }}
            />
            <SheetRow
              icon={<IconPlaylist size={20} />}
              label="Add to playlist"
              onClick={() => {
                setPlaylistPickerTrackIds([songMenuTrack.id]);
                setSongMenuTrack(null);
              }}
            />
            <SheetDivider />
            <SheetRow
              icon={<IconArtwork size={20} />}
              label="Find artwork"
              description="Search iTunes using cleaned title and artist"
              onClick={() => {
                const target = songMenuTrack;
                setSongMenuTrack(null);
                runArtworkLookup([target], false);
              }}
            />
            <SheetRow
              icon={<IconLyrics size={20} />}
              label="Find lyrics"
              description="Search LRCLIB and save offline"
              onClick={() => {
                const target = songMenuTrack;
                setSongMenuTrack(null);
                runLyricsLookup([target], false);
              }}
            />
            <SheetDivider />
            <SheetRow
              icon={<IconEdit size={20} />}
              label="Edit"
              description="Title, artist, album, and artwork"
              onClick={() => {
                const target = songMenuTrack;
                setSongMenuTrack(null);
                setEditSongTrack(target);
              }}
            />
            <SheetRow
              icon={<IconScissors size={20} />}
              label="Trim"
              description="Save a trimmed copy and keep the original"
              onClick={() => {
                const target = songMenuTrack;
                setSongMenuTrack(null);
                setTrimTrack(target);
              }}
            />
            <SheetRow
              icon={<IconShare size={20} />}
              label="Share"
              onClick={() => {
                const target = songMenuTrack;
                setSongMenuTrack(null);
                handleShareTrack(target);
              }}
            />
            <SheetRow
              icon={<IconTrash size={20} />}
              label="Delete"
              destructive
              onClick={() => {
                const target = songMenuTrack;
                setSongMenuTrack(null);
                setConfirmState({
                  title: 'Delete song?',
                  message: `Remove "${target.title}" from Coda? Original files on your device are not renamed.`,
                  confirmLabel: 'Delete',
                  onConfirm: () => {
                    deleteTracksConfirmed([target.id]);
                    setConfirmState(null);
                  },
                });
              }}
            />
          </>
        )}
      </ActionBottomSheet>

      {/* MULTI-SELECT THREE-DOTS BOTTOM SHEET */}
      <ActionBottomSheet
        open={multiMenuOpen}
        title={`${selectedTracks.length} selected`}
        onClose={() => setMultiMenuOpen(false)}
      >
        <SheetRow
          icon={<IconPlayNext size={20} />}
          label="Play next"
          onClick={() => {
            queuePlayNext(selectedTracks.map((t) => t.id));
            setMultiMenuOpen(false);
            setSelectMode(false);
            setSelectedIds(new Set());
          }}
        />
        <SheetRow
          icon={<IconAddQueue size={20} />}
          label="Add to queue"
          onClick={() => {
            queueAddToEnd(selectedTracks.map((t) => t.id));
            setMultiMenuOpen(false);
            setSelectMode(false);
            setSelectedIds(new Set());
          }}
        />
        <SheetRow
          icon={<IconPlaylist size={20} />}
          label="Add to playlist"
          onClick={() => {
            setPlaylistPickerTrackIds(selectedTracks.map((t) => t.id));
            setMultiMenuOpen(false);
          }}
        />
        <SheetDivider />
        <SheetRow
          icon={<IconArtwork size={20} />}
          label="Find artwork"
          description="Fill missing artwork only"
          onClick={() => {
            const batch = [...selectedTracks];
            setMultiMenuOpen(false);
            setSelectMode(false);
            setSelectedIds(new Set());
            runArtworkLookup(batch, true);
          }}
        />
        <SheetRow
          icon={<IconLyrics size={20} />}
          label="Find lyrics"
          description="Skip songs that already have lyrics"
          onClick={() => {
            const batch = [...selectedTracks];
            setMultiMenuOpen(false);
            setSelectMode(false);
            setSelectedIds(new Set());
            runLyricsLookup(batch, true);
          }}
        />
        <SheetRow
          icon={<IconEdit size={20} />}
          label="Batch rename"
          description="Update names in Coda only, with preview & undo"
          onClick={() => {
            setMultiMenuOpen(false);
            setBatchRenameOpen(true);
          }}
        />
        <SheetDivider />
        <SheetRow
          icon={<IconTrash size={20} />}
          label="Delete selected"
          destructive
          onClick={() => {
            const ids = selectedTracks.map((t) => t.id);
            setMultiMenuOpen(false);
            setConfirmState({
              title: `Delete ${ids.length} songs?`,
              message: 'These songs will be removed from your Coda library and playlists.',
              confirmLabel: 'Delete',
              onConfirm: () => {
                deleteTracksConfirmed(ids);
                setConfirmState(null);
              },
            });
          }}
        />
      </ActionBottomSheet>

      {/* PLAYLIST THREE-DOTS BOTTOM SHEET */}
      <ActionBottomSheet
        open={Boolean(playlistMenuTarget)}
        title={playlistMenuTarget?.name}
        subtitle={
          playlistMenuTarget
            ? `${playlistMenuTarget.trackIds.length} ${
                playlistMenuTarget.trackIds.length === 1 ? 'song' : 'songs'
              }`
            : undefined
        }
        onClose={() => setPlaylistMenuTarget(null)}
      >
        {playlistMenuTarget && (() => {
          const plTracks = playlistMenuTarget.trackIds
            .map((id) => tracks.find((t) => t.id === id))
            .filter((t): t is Track => Boolean(t));
          return (
            <>
              <SheetRow
                icon={<IconPlay size={18} />}
                label="Play"
                disabled={plTracks.length === 0}
                onClick={() => {
                  if (plTracks.length > 0) {
                    contextIdsRef.current = plTracks.map((t) => t.id);
                    setUpNextIds(plTracks.slice(1).map((t) => t.id));
                    playTrack(plTracks[0]);
                  }
                  setPlaylistMenuTarget(null);
                }}
              />
              <SheetRow
                icon={<IconPlus size={20} />}
                label="Add songs"
                onClick={() => {
                  const target = playlistMenuTarget;
                  setPlaylistMenuTarget(null);
                  setAddSongsTarget({
                    playlistId: target.id,
                    name: target.name,
                    existingTrackIds: target.trackIds,
                  });
                }}
              />
              <SheetRow
                icon={<IconPlayNext size={20} />}
                label="Play next"
                disabled={plTracks.length === 0}
                onClick={() => {
                  queuePlayNext(plTracks.map((t) => t.id));
                  setPlaylistMenuTarget(null);
                }}
              />
              <SheetRow
                icon={<IconAddQueue size={20} />}
                label="Add to queue"
                disabled={plTracks.length === 0}
                onClick={() => {
                  queueAddToEnd(plTracks.map((t) => t.id));
                  setPlaylistMenuTarget(null);
                }}
              />
              <SheetDivider />
              <SheetRow
                icon={<IconArtwork size={20} />}
                label="Find artwork"
                description="Fill missing artwork only"
                disabled={plTracks.length === 0}
                onClick={() => {
                  setPlaylistMenuTarget(null);
                  runArtworkLookup(plTracks, true);
                }}
              />
              <SheetRow
                icon={<IconLyrics size={20} />}
                label="Find lyrics"
                description="Skip songs that already have lyrics"
                disabled={plTracks.length === 0}
                onClick={() => {
                  setPlaylistMenuTarget(null);
                  runLyricsLookup(plTracks, true);
                }}
              />
              <SheetDivider />
              <SheetRow
                icon={<IconEdit size={20} />}
                label="Rename playlist"
                onClick={() => {
                  setRenameInput(playlistMenuTarget.name);
                  setRenamePlaylistTarget(playlistMenuTarget);
                  setPlaylistMenuTarget(null);
                }}
              />
              <SheetRow
                icon={<IconTrash size={20} />}
                label="Delete playlist"
                destructive
                onClick={() => {
                  const target = playlistMenuTarget;
                  setPlaylistMenuTarget(null);
                  setConfirmState({
                    title: 'Delete playlist?',
                    message: `Remove "${target.name}"? Songs remain in your library.`,
                    confirmLabel: 'Delete',
                    onConfirm: () => {
                      persistPlaylists(playlists.filter((p) => p.id !== target.id));
                      if (openPlaylistId === target.id) setOpenPlaylistId(null);
                      setConfirmState(null);
                      showToast('Playlist deleted');
                    },
                  });
                }}
              />
            </>
          );
        })()}
      </ActionBottomSheet>

      {/* ADD TO / CREATE PLAYLIST SHEET */}
      <ActionBottomSheet
        open={playlistPickerTrackIds !== null}
        title={
          playlistPickerTrackIds && playlistPickerTrackIds.length > 0
            ? 'Add to playlist'
            : 'New playlist'
        }
        onClose={() => {
          setPlaylistPickerTrackIds(null);
          setNewPlaylistName('');
        }}
      >
        <div className="space-y-3 px-2 pb-2 pt-1">
          <form
            className="flex items-center gap-2 px-1"
            onSubmit={(e) => {
              e.preventDefault();
              createPlaylistAndOptionallyAdd(newPlaylistName, playlistPickerTrackIds ?? []);
            }}
          >
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Playlist name"
              className="h-11 flex-1 rounded-xl bg-white/[0.06] px-3.5 text-[14.5px] text-white placeholder-[#787882] ring-1 ring-white/[0.08] focus:outline-none focus:ring-white/25"
            />
            <button
              type="submit"
              disabled={!newPlaylistName.trim()}
              className="coda-press h-11 shrink-0 rounded-xl px-4 text-[14px] font-medium disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: accent.hex, color: accent.inkHex }}
            >
              Create
            </button>
          </form>

          {playlistPickerTrackIds &&
            playlistPickerTrackIds.length > 0 &&
            playlists.length > 0 && (
              <div className="pt-1">
                {playlists.map((pl) => (
                  <SheetRow
                    key={pl.id}
                    icon={<IconPlaylist size={20} />}
                    label={pl.name}
                    description={`${pl.trackIds.length} ${pl.trackIds.length === 1 ? 'song' : 'songs'}`}
                    onClick={() => addTracksToPlaylist(pl.id, playlistPickerTrackIds)}
                  />
                ))}
              </div>
            )}
        </div>
      </ActionBottomSheet>

      {/* RENAME PLAYLIST SHEET */}
      <ActionBottomSheet
        open={Boolean(renamePlaylistTarget)}
        title="Rename playlist"
        onClose={() => setRenamePlaylistTarget(null)}
      >
        <form
          className="flex items-center gap-2 px-3 pb-3 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!renamePlaylistTarget || !renameInput.trim()) return;
            persistPlaylists(
              playlists.map((p) =>
                p.id === renamePlaylistTarget.id ? { ...p, name: renameInput.trim() } : p
              )
            );
            setRenamePlaylistTarget(null);
            showToast('Playlist renamed');
          }}
        >
          <input
            type="text"
            value={renameInput}
            onChange={(e) => setRenameInput(e.target.value)}
            className="h-11 flex-1 rounded-xl bg-white/[0.06] px-3.5 text-[14.5px] text-white ring-1 ring-white/[0.08] focus:outline-none focus:ring-white/25"
            autoFocus
          />
          <button
            type="submit"
            disabled={!renameInput.trim()}
            className="coda-press h-11 shrink-0 rounded-xl px-5 text-[14px] font-medium disabled:opacity-40 cursor-pointer"
            style={{ backgroundColor: accent.hex, color: accent.inkHex }}
          >
            Save
          </button>
        </form>
      </ActionBottomSheet>

      {/* EQUALISER SHEET */}
      <EqualizerSheet
        open={eqOpen}
        eq={eqSettings}
        accent={accent}
        onClose={() => setEqOpen(false)}
        onChange={(next) => {
          ensureAudioEngine();
          setEqSettings(next);
        }}
      />

      {/* LYRICS FULL SHEET */}
      {currentTrack && (
        <LyricsSheet
          open={lyricsOpen}
          track={currentTrack}
          savedLyrics={lyricsMap[currentTrack.id] ?? null}
          isPlaying={isPlaying}
          currentTime={currentTime}
          accent={accent}
          onClose={() => setLyricsOpen(false)}
          onSeek={handleSeek}
          onTogglePlay={togglePlayPause}
          onFindLyrics={() => runLyricsLookup([currentTrack], false)}
          onSaveLyrics={saveLyricsForTrack}
          onClearLyrics={() => clearLyricsForTrack(currentTrack.id)}
        />
      )}

      {/* CONFIRMATION SHEET */}
      <ConfirmSheet
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        message={confirmState?.message ?? ''}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => confirmState?.onConfirm()}
      />

      {/* BATCH LOOKUP PROGRESS OVERLAY */}
      <LookupProgressOverlay
        state={lookupProgress}
        accent={accent}
        onCancel={() => {
          lookupAbortRef.current?.abort();
          setLookupProgress(null);
        }}
      />

      {/* ARTWORK CANDIDATE CHOOSER */}
      <ArtworkChooserModal
        track={activeReviewArtwork?.track ?? null}
        candidates={activeReviewArtwork?.candidates ?? []}
        remainingCount={artworkReviewQueue.length}
        accent={accent}
        onSelect={async (cand) => {
          if (!activeReviewArtwork) return;
          await applyArtworkForTrack(activeReviewArtwork.track.id, cand.artworkUrl);
          setArtworkReviewQueue((prev) => prev.slice(1));
          showToast('Artwork saved offline');
        }}
        onSkip={() => setArtworkReviewQueue((prev) => prev.slice(1))}
        onCloseAll={() => setArtworkReviewQueue([])}
      />

      {/* LYRICS CANDIDATE CHOOSER */}
      <LyricsChooserModal
        track={activeReviewLyrics?.track ?? null}
        candidates={activeReviewLyrics?.candidates ?? []}
        remainingCount={lyricsReviewQueue.length}
        accent={accent}
        onSelect={(cand) => {
          if (!activeReviewLyrics) return;
          saveLyricsForTrack({
            trackId: activeReviewLyrics.track.id,
            syncedLyrics: cand.syncedLyrics,
            plainLyrics: cand.plainLyrics,
            source: 'lrclib',
            updatedAt: Date.now(),
          });
          setLyricsReviewQueue((prev) => prev.slice(1));
        }}
        onSkip={() => setLyricsReviewQueue((prev) => prev.slice(1))}
        onCloseAll={() => setLyricsReviewQueue([])}
      />

      {/* NEW PLAYLIST NAME PROMPT (OK opens Add songs screen) */}
      <ActionBottomSheet
        open={newPlaylistPromptOpen}
        title="New playlist"
        onClose={() => {
          setNewPlaylistPromptOpen(false);
          setNewPlaylistName('');
        }}
      >
        <form
          className="px-3 pb-3 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            const created = createPlaylistAndOptionallyAdd(newPlaylistName, []);
            if (!created) return;
            setNewPlaylistPromptOpen(false);
            setOpenPlaylistId(created.id);
            setAddSongsTarget({
              playlistId: created.id,
              name: created.name,
              existingTrackIds: [],
            });
          }}
        >
          <input
            type="text"
            value={newPlaylistName}
            onChange={(e) => setNewPlaylistName(e.target.value)}
            placeholder="Playlist name"
            autoFocus
            className="h-12 w-full rounded-xl bg-white/[0.06] px-4 text-[15px] text-white placeholder-[#787882] ring-1 ring-white/[0.08] focus:outline-none focus:ring-white/25"
          />
          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setNewPlaylistPromptOpen(false);
                setNewPlaylistName('');
              }}
              className="coda-press h-10 rounded-full px-5 text-[14px] font-medium text-[#D4D4D8] hover:bg-white/[0.08] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newPlaylistName.trim()}
              className="coda-press h-10 rounded-full px-6 text-[14px] font-semibold disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: accent.hex, color: accent.inkHex }}
            >
              OK
            </button>
          </div>
        </form>
      </ActionBottomSheet>

      {/* FULL-SCREEN ADD SONGS PICKER */}
      <AddSongsScreen
        open={Boolean(addSongsTarget)}
        playlistName={addSongsTarget?.name ?? ''}
        excludePlaylistId={addSongsTarget?.playlistId ?? null}
        existingTrackIds={addSongsTarget?.existingTrackIds ?? []}
        tracks={tracks}
        playlists={playlists}
        favoriteIds={favoriteIds}
        trackStats={trackStats}
        accent={accent}
        showRaw={showRaw}
        onImportFolder={() =>
          new Promise<string[]>((resolve) => {
            folderPickerForAddSongsRef.current = resolve;
            // Fallback clear if user cancels OS folder picker without triggering onChange
            const onFocus = () => {
              window.setTimeout(() => {
                if (folderPickerForAddSongsRef.current === resolve) {
                  folderPickerForAddSongsRef.current = null;
                  resolve([]);
                }
              }, 800);
            };
            window.addEventListener('focus', onFocus, { once: true });
            if (native()) {
              addFolder();
              folderPickerForAddSongsRef.current = null;
              resolve([]);
              return;
            }
            folderInputRef.current?.click();
          })
        }
        onConfirm={(ids) => {
          if (addSongsTarget && ids.length > 0) {
            addTracksToPlaylist(addSongsTarget.playlistId, ids);
          }
          setAddSongsTarget(null);
        }}
        onClose={() => setAddSongsTarget(null)}
      />

      {/* AUTO PLAYLIST COUNT PROMPT (one number field capped at eligible songs) */}
      <ActionBottomSheet
        open={autoPlaylistPromptOpen}
        title="Auto playlist"
        onClose={() => setAutoPlaylistPromptOpen(false)}
      >
        <form
          className="px-3 pb-3 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            const max = autoPlaylistPool.length;
            if (max === 0) return;
            const parsed = Math.floor(Number(autoCountInput));
            const count = Number.isFinite(parsed) && parsed > 0 ? Math.min(max, parsed) : max;
            setAutoPlaylistRequestedCount(count);
            setAutoPlaylistTracks(generateAutoPlaylist(count));
            setAutoPlaylistPromptOpen(false);
          }}
        >
          <p className="text-[13.5px] text-[#9A9AA3]">
            {autoPlaylistPool.length === 0
              ? 'No eligible songs available right now.'
              : `How many songs? Up to ${autoPlaylistPool.length} available (podcasts and filtered audio left out).`}
          </p>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={Math.max(1, autoPlaylistPool.length)}
            value={autoCountInput}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === '') {
                setAutoCountInput('');
                return;
              }
              const n = Math.floor(Number(raw));
              if (!Number.isFinite(n)) return;
              const capped = Math.min(Math.max(1, autoPlaylistPool.length), Math.max(1, n));
              setAutoCountInput(String(capped));
            }}
            placeholder={autoPlaylistPool.length > 0 ? `1 – ${autoPlaylistPool.length}` : '0'}
            disabled={autoPlaylistPool.length === 0}
            autoFocus
            className="mt-3 h-12 w-full rounded-xl bg-white/[0.06] px-4 font-mono text-[16px] tabular-nums text-white placeholder-[#787882] ring-1 ring-white/[0.08] focus:outline-none focus:ring-white/25 disabled:opacity-40"
          />
          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setAutoPlaylistPromptOpen(false)}
              className="coda-press h-10 rounded-full px-5 text-[14px] font-medium text-[#D4D4D8] hover:bg-white/[0.08] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={autoPlaylistPool.length === 0}
              className="coda-press h-10 rounded-full px-6 text-[14px] font-semibold disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: accent.hex, color: accent.inkHex }}
            >
              Create
            </button>
          </div>
        </form>
      </ActionBottomSheet>

      {/* AUTO PLAYLIST GENERATED LIST */}
      <AutoPlaylistPreview
        open={Boolean(autoPlaylistTracks)}
        tracks={autoPlaylistTracks ?? []}
        accent={accent}
        showRaw={showRaw}
        onShuffleAgain={() =>
          setAutoPlaylistTracks(generateAutoPlaylist(autoPlaylistRequestedCount))
        }
        onPlay={(list) => {
          if (list.length > 0) {
            contextIdsRef.current = list.map((t) => t.id);
            setUpNextIds(list.slice(1).map((t) => t.id));
            playTrack(list[0]);
            setAutoPlaylistTracks(null);
            showToast(`Playing ${list.length} shuffled ${list.length === 1 ? 'song' : 'songs'}`);
          }
        }}
        onSave={(name, list) => {
          const created = createPlaylistAndOptionallyAdd(
            name,
            list.map((t) => t.id)
          );
          if (created) {
            setAutoPlaylistTracks(null);
            setOpenPlaylistId(created.id);
          }
        }}
        onClose={() => setAutoPlaylistTracks(null)}
      />

      {/* Settings Sheet */}
      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={updateSettings}
        geminiKey={geminiKey}
        onSaveGeminiKey={saveGeminiKey}
        eqEnabled={eqSettings.enabled}
        onToggleEq={(enabled) => {
          ensureAudioEngine();
          setEqSettings((prev) => ({ ...prev, enabled }));
        }}
        onOpenEq={() => {
          setSettingsOpen(false);
          setEqOpen(true);
        }}
        onOpenDuplicates={() => {
          setSettingsOpen(false);
          setDuplicatesOpen(true);
        }}
        onOpenStats={() => {
          setSettingsOpen(false);
          setStatsOpen(true);
        }}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        duplicateCount={duplicateGroups.length}
        hiddenCount={hiddenTrackIds.length}
        onRestoreHidden={() => {
          setHiddenTrackIds([]);
          saveHiddenTrackIds([]);
          showToast('Hidden tracks restored');
        }}
      />

      {/* Edit Song Info Sheet */}
      <EditSongSheet
        open={Boolean(editSongTrack)}
        track={editSongTrack}
        existingEdit={editSongTrack ? trackEdits[editSongTrack.id] : undefined}
        onClose={() => setEditSongTrack(null)}
        onSave={handleSaveSongEdit}
        onRestoreOriginal={handleRestoreSongOriginal}
      />

      {/* Duplicates Screen */}
      <DuplicatesScreen
        open={duplicatesOpen}
        onClose={() => setDuplicatesOpen(false)}
        groups={duplicateGroups}
        onHideTracks={hideTracksWithUndo}
        onDeleteTracks={(ids) => {
          setDuplicatesOpen(false);
          deleteTracksConfirmed(ids);
        }}
      />

      {/* Listening Stats Screen */}
      <StatsScreen
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        events={playEvents}
        tracks={tracks}
        accentHex={accent.hex}
        onOpenSoundCapsule={() => setSoundCapsuleOpen(true)}
      />

      {/* Monthly Sound Capsule Screen (opened from Stats, no top artist) */}
      <SoundCapsuleScreen
        open={soundCapsuleOpen}
        onClose={() => setSoundCapsuleOpen(false)}
        events={playEvents}
        tracks={tracks}
        accent={accent}
        onPlayTrack={(track) => {
          setSoundCapsuleOpen(false);
          setStatsOpen(false);
          playTrack(track);
        }}
        onNotify={(msg) => showToast(msg)}
      />

      {/* Suggested Songs Sheet for imported Gem playlists */}
      <SuggestedSongsSheet
        open={suggestedSongsOpen}
        playlist={openPlaylist}
        tracks={tracks}
        accent={accent}
        onClose={() => setSuggestedSongsOpen(false)}
      />

      {/* Trim Audio Sheet */}
      <TrimSheet
        open={Boolean(trimTrack)}
        track={trimTrack}
        accent={accent}
        onClose={() => setTrimTrack(null)}
        onSaveCopy={(original, trimmedUrl, newDurationSec, newSizeBytes) => {
          const copyTrack: Track = {
            ...original,
            id: `trim-${Date.now()}`,
            fileName: `${original.fileName.replace(/\.[^.]+$/, '')}_trimmed.wav`,
            title: `${original.title} (trimmed)`,
            rawTitle: `${original.title} (trimmed)`,
            audioUrl: trimmedUrl,
            virtualLoop: false,
            duration: newDurationSec,
            formatLabel: 'WAV',
            fileSize: newSizeBytes,
            source: 'library',
            addedAt: Date.now(),
            modifiedAt: Date.now(),
          };
          setTracks((prev) => [copyTrack, ...prev]);
          showToast(`Saved "${copyTrack.title}" (original kept)`);
        }}
      />

      {/* Batch Rename Sheet (in-app only with 5s Undo) */}
      <BatchRenameSheet
        open={batchRenameOpen}
        tracks={selectedTracks}
        accent={accent}
        onClose={() => setBatchRenameOpen(false)}
        onApply={(patches: BatchRenamePatch[]) => {
          if (patches.length === 0) return;
          const prevEditsSnapshot = { ...trackEdits };
          const nextEdits = { ...trackEdits };
          for (const p of patches) {
            const existing = nextEdits[p.trackId];
            nextEdits[p.trackId] = {
              trackId: p.trackId,
              title: p.title,
              artist: p.artist ?? existing?.artist,
              album: p.album ?? existing?.album,
              artworkUrl: existing?.artworkUrl,
              updatedAt: Date.now(),
            };
          }
          setTrackEdits(nextEdits);
          saveTrackEdits(nextEdits);
          setSelectMode(false);
          setSelectedIds(new Set());
          // Provide 5s undo pill restoring prior edits snapshot
          if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
          setPendingUndo({
            id: Date.now(),
            label: `Renamed ${patches.length} ${patches.length === 1 ? 'song' : 'songs'}`,
            trackIds: [],
            commit: () => {
              // already applied
            },
          });
          // Store snapshot restore on Undo click via ref
          batchRenameUndoRef.current = () => {
            setTrackEdits(prevEditsSnapshot);
            saveTrackEdits(prevEditsSnapshot);
            showToast('Rename undone');
          };
          undoTimerRef.current = window.setTimeout(() => {
            batchRenameUndoRef.current = null;
            setPendingUndo(null);
          }, 5000);
        }}
      />

      {/* Sort Sheet (11 options + asc/desc remembered) */}
      <SortSheet
        open={sortSheetOpen}
        sort={settings.librarySort}
        direction={settings.librarySortDir}
        accent={accent}
        onClose={() => setSortSheetOpen(false)}
        onSelect={(sort: LibrarySort, direction: SortDirection) => {
          if (sort === 'random') setRandomSortSeed(Date.now());
          updateSettings({ librarySort: sort, librarySortDir: direction });
        }}
      />

      {/* Android Kotlin + Compose + Media3 Source Modal */}
    </div>
  );
}

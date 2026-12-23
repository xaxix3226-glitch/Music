import React, { useEffect, useRef, useState } from 'react';
import type {
  AccentPalette,
  PlaybackSpeed,
  RepeatMode,
  SleepOption,
  Track,
} from '../types/audio';
import { PLAYBACK_SPEEDS, PODCAST_THRESHOLD_SEC } from '../types/audio';
import { formatTime } from '../lib/metadataCleaner';
import { ArtworkStage } from './ArtworkStage';
import { PlayPauseIcon } from './PlayPauseIcon';
import {
  IconArtwork,
  IconBack15,
  IconChevronDown,
  IconCode,
  IconEdit,
  IconEqualizer,
  IconFolder,
  IconForward30,
  IconHeart,
  IconInfo,
  IconLyrics,
  IconMoon,
  IconMore,
  IconMusic,
  IconPitch,
  IconQueue,
  IconRepeat,
  IconSettings,
  IconShuffle,
  IconSkipNext,
  IconSkipPrev,
  IconSpeed,
} from './Icons';

interface FullPlayerSheetProps {
  open: boolean;
  track: Track;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isFavorite: boolean;
  accent: AccentPalette;
  showRaw: boolean;
  hasLyrics: boolean;
  queueCount: number;
  eqEnabled: boolean;
  sleepOption: SleepOption;
  sleepMinutesLeft: number | null;
  playbackSpeed: PlaybackSpeed;
  pitchSemitones: number;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSkipRelative: (deltaSec: number) => void;
  onSeek: (time: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: () => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onChangePitch: (semitones: number) => void;
  onToggleEq: (enabled: boolean) => void;
  onOpenSettings: () => void;
  onEditSong: () => void;
  onOpenLyrics: () => void;
  onOpenQueue: () => void;
  onOpenEqualizer: () => void;
  onOpenSleepSheet: () => void;
  onFindArtwork: () => void;
  onFindLyrics: () => void;
  onOpenAndroidSource: () => void;
  onTriggerAddFiles: () => void;
  onTriggerAddFolder: () => void;
}

interface BgLayer {
  key: string;
  url: string | null;
  accentHex: string;
}

export function FullPlayerSheet({
  open,
  track,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeatMode,
  isFavorite,
  accent,
  showRaw,
  hasLyrics,
  queueCount,
  eqEnabled,
  sleepOption,
  sleepMinutesLeft,
  playbackSpeed,
  pitchSemitones,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSkipRelative,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onChangeSpeed,
  onChangePitch,
  onToggleEq,
  onOpenSettings,
  onEditSong,
  onOpenLyrics,
  onOpenQueue,
  onOpenEqualizer,
  onOpenSleepSheet,
  onFindArtwork,
  onFindLyrics,
  onOpenAndroidSource,
  onTriggerAddFiles,
  onTriggerAddFolder,
}: FullPlayerSheetProps) {
  // Double-buffered heavily blurred background layers for smooth crossfade
  const [bgLayers, setBgLayers] = useState<BgLayer[]>([
    { key: track.artworkUrl ?? track.id, url: track.artworkUrl, accentHex: accent.hex },
  ]);

  // Vertical swipe-down to close
  const [dragY, setDragY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const sheetStartYRef = useRef(0);
  const sheetLastYRef = useRef(0);
  const sheetStartTimeRef = useRef(0);
  const sheetPointerIdRef = useRef<number | null>(null);

  // Horizontal swipe on artwork to change songs with sliding transition
  const [artOffsetX, setArtOffsetX] = useState(0);
  const [artDragging, setArtDragging] = useState(false);
  const [artSlideAnim, setArtSlideAnim] = useState<'none' | 'in-from-right' | 'in-from-left'>('none');
  const artStartXRef = useRef(0);
  const artStartYRef = useRef(0);
  const artLastXRef = useRef(0);
  const artStartTimeRef = useRef(0);
  const artPointerIdRef = useRef<number | null>(null);
  const lastTrackIdRef = useRef(track.id);

  // Thick seek bar dragging state
  const [scrubValue, setScrubValue] = useState<number | null>(null);
  const [isSeeking, setIsSeeking] = useState(false);
  const seekTrackRef = useRef<HTMLDivElement | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isPodcast = track.duration >= PODCAST_THRESHOLD_SEC;

  // Crossfade background artwork smoothly on track change
  useEffect(() => {
    const key = track.artworkUrl ?? track.id;
    setBgLayers((prev) => {
      const top = prev[prev.length - 1];
      if (top && top.key === key) return prev;
      return [...prev.slice(-1), { key, url: track.artworkUrl, accentHex: accent.hex }];
    });
    const timer = window.setTimeout(() => {
      setBgLayers((prev) => (prev.length > 1 ? [prev[prev.length - 1]] : prev));
    }, 680);
    return () => window.clearTimeout(timer);
  }, [track.artworkUrl, track.id, accent.hex]);

  // Subtle horizontal slide reset when track changes externally
  useEffect(() => {
    if (lastTrackIdRef.current !== track.id) {
      lastTrackIdRef.current = track.id;
      if (artSlideAnim !== 'none') {
        const id = requestAnimationFrame(() => setArtSlideAnim('none'));
        return () => cancelAnimationFrame(id);
      }
    }
  }, [track.id, artSlideAnim]);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      setIsDraggingSheet(false);
      setArtOffsetX(0);
      setArtDragging(false);
      setMenuOpen(false);
      setDetailsOpen(false);
      setScrubValue(null);
      setIsSeeking(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuOpen) setMenuOpen(false);
        else if (detailsOpen) setDetailsOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, menuOpen, detailsOpen, onClose]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  // Sheet vertical swipe-down handlers
  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, input, a, [data-no-drag]')) return;
    sheetPointerIdRef.current = e.pointerId;
    sheetStartYRef.current = e.clientY;
    sheetLastYRef.current = e.clientY;
    sheetStartTimeRef.current = performance.now();
    setIsDraggingSheet(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSheet || sheetPointerIdRef.current !== e.pointerId) return;
    const delta = Math.max(0, e.clientY - sheetStartYRef.current);
    sheetLastYRef.current = e.clientY;
    setDragY(delta);
  };

  const handleSheetPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSheet || sheetPointerIdRef.current !== e.pointerId) return;
    const elapsed = Math.max(1, performance.now() - sheetStartTimeRef.current);
    const delta = Math.max(0, sheetLastYRef.current - sheetStartYRef.current);
    const velocity = delta / elapsed;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    sheetPointerIdRef.current = null;
    setIsDraggingSheet(false);

    if (delta > 115 || (delta > 52 && velocity > 0.5)) {
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
  };

  // Horizontal artwork swipe handlers to change song with sliding transition
  const handleArtPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    artPointerIdRef.current = e.pointerId;
    artStartXRef.current = e.clientX;
    artStartYRef.current = e.clientY;
    artLastXRef.current = e.clientX;
    artStartTimeRef.current = performance.now();
    setArtDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleArtPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!artDragging || artPointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - artStartXRef.current;
    const dy = e.clientY - artStartYRef.current;
    artLastXRef.current = e.clientX;

    // Allow subtle downward swipe-close if clearly vertical
    if (Math.abs(dy) > Math.abs(dx) * 1.4 && dy > 24 && Math.abs(dx) < 18) {
      setArtOffsetX(0);
      setDragY(dy - 24);
      return;
    }

    setDragY(0);
    setArtOffsetX(dx * 0.92);
  };

  const handleArtPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!artDragging || artPointerIdRef.current !== e.pointerId) return;
    const dx = artLastXRef.current - artStartXRef.current;
    const elapsed = Math.max(1, performance.now() - artStartTimeRef.current);
    const velocity = Math.abs(dx) / elapsed;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    artPointerIdRef.current = null;
    setArtDragging(false);

    if (dragY > 100) {
      setDragY(0);
      setArtOffsetX(0);
      onClose();
      return;
    }
    setDragY(0);

    if (dx < -64 || (dx < -28 && velocity > 0.45)) {
      setArtSlideAnim('in-from-right');
      setArtOffsetX(0);
      onNext();
    } else if (dx > 64 || (dx > 28 && velocity > 0.45)) {
      setArtSlideAnim('in-from-left');
      setArtOffsetX(0);
      onPrev();
    } else {
      setArtOffsetX(0);
    }
  };

  // Interactive thick seek bar pointer handler
  const computeSeekTime = (clientX: number) => {
    const el = seekTrackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return ratio * safeDuration;
  };

  const effectiveTime = scrubValue ?? currentTime;
  const safeDuration = duration > 0 ? duration : track.duration || 1;
  const progressPct = Math.max(0, Math.min(100, (effectiveTime / safeDuration) * 100));
  const dragOpacity = open ? Math.max(0.25, 1 - dragY / 520) : 0;

  // Sleep timer value shown ONLY while running
  const sleepRunningLabel =
    sleepOption === 'end'
      ? 'End'
      : sleepMinutesLeft !== null
      ? `${sleepMinutesLeft}m`
      : null;

  const cycleSpeed = () => {
    const idx = PLAYBACK_SPEEDS.indexOf(playbackSpeed as (typeof PLAYBACK_SPEEDS)[number]);
    onChangeSpeed(PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length]);
  };

  const artTransform =
    artSlideAnim === 'in-from-right'
      ? 'translate3d(42px, 0, 0) scale(0.96)'
      : artSlideAnim === 'in-from-left'
      ? 'translate3d(-42px, 0, 0) scale(0.96)'
      : `translate3d(${artOffsetX}px, 0, 0) rotate(${artOffsetX * 0.018}deg)`;

  const artOpacity = artDragging ? Math.max(0.55, 1 - Math.abs(artOffsetX) / 420) : 1;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col ${open ? 'pointer-events-auto' : 'pointer-events-none'}`}
      aria-hidden={!open}
      role="dialog"
      aria-modal="true"
      aria-label="Now playing"
    >
      {/* Dimming scrim */}
      <div
        className="absolute inset-0 bg-black/80"
        style={{
          opacity: dragOpacity,
          transition: isDraggingSheet ? 'none' : 'opacity 380ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        onClick={onClose}
      />

      {/* Redesigned Now Playing Screen */}
      <div
        onPointerDown={handleSheetPointerDown}
        onPointerMove={handleSheetPointerMove}
        onPointerUp={handleSheetPointerEnd}
        onPointerCancel={handleSheetPointerEnd}
        className="relative flex h-full w-full flex-col overflow-hidden bg-[#101012] touch-pan-x select-none"
        style={{
          transform: open ? `translate3d(0, ${dragY}px, 0)` : 'translate3d(0, 100%, 0)',
          transition: isDraggingSheet
            ? 'none'
            : 'transform 430ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'transform',
        }}
      >
        {/* Heavily blurred, darkened copy of current artwork crossfading as background */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {bgLayers.map((layer, index) => {
            const incoming = index === bgLayers.length - 1;
            return (
              <div
                key={layer.key}
                className="absolute inset-0"
                style={{
                  opacity: incoming ? 1 : 0,
                  transition: 'opacity 640ms cubic-bezier(0.22, 1, 0.36, 1)',
                  willChange: 'opacity',
                }}
              >
                {layer.url ? (
                  <img
                    src={layer.url}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full scale-[1.28] object-cover blur-[56px] brightness-[0.38] saturate-[1.15]"
                    draggable={false}
                  />
                ) : (
                  <div
                    className="h-full w-full"
                    style={{
                      background: `radial-gradient(circle at 50% 28%, ${layer.accentHex}44, #101012 72%)`,
                    }}
                  />
                )}
              </div>
            );
          })}
          {/* Soft dark scrim so foreground typography & controls always have crisp contrast */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/28 via-[#0d0d10]/48 to-[#0b0b0e]/88" />
        </div>

        {/* Top bar: handle, collapse chevron, album name, ⋯ menu */}
        <div className="relative z-20 flex shrink-0 flex-col items-center px-5 pt-3 sm:px-8">
          <div className="h-1 w-10 rounded-full bg-white/25" aria-hidden="true" />
          <div className="mt-1.5 flex w-full max-w-5xl items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="coda-press flex h-11 w-11 items-center justify-center rounded-full text-white/80 hover:bg-white/[0.1] hover:text-white cursor-pointer"
              aria-label="Collapse player"
            >
              <IconChevronDown size={24} />
            </button>

            <p className="min-w-0 truncate px-3 text-center text-[13px] font-medium tracking-[0.01em] text-white/65">
              {isPodcast ? 'Podcasts' : track.album}
            </p>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="coda-press flex h-11 w-11 items-center justify-center rounded-full text-white/80 hover:bg-white/[0.1] hover:text-white cursor-pointer"
                aria-label="More options"
                aria-expanded={menuOpen}
              >
                <IconMore size={22} />
              </button>

              {menuOpen && (
                <div
                  data-no-drag
                  className="coda-glass absolute right-0 top-12 z-40 w-[290px] max-h-[78dvh] overflow-y-auto rounded-[28px] p-2.5 shadow-[0_26px_64px_rgba(0,0,0,0.82)]"
                  style={{ animation: 'sheet-in 190ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                >
                  {/* Speed slider (0.5x – 2x, step 0.05) + Reset */}
                  <div className="rounded-2xl bg-white/[0.045] px-3 py-2.5">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="flex items-center gap-2 font-medium text-zinc-200">
                        <IconSpeed size={16} className="text-zinc-400" />
                        Speed
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[12px] tabular-nums text-[var(--accent)]">
                          {playbackSpeed.toFixed(2).replace(/\.00$/, '')}×
                        </span>
                        {Math.abs(playbackSpeed - 1) > 0.001 && (
                          <button
                            type="button"
                            onClick={() => onChangeSpeed(1)}
                            className="coda-press rounded-full bg-white/[0.09] px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-white/[0.16] cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2}
                      step={0.05}
                      value={playbackSpeed}
                      aria-label="Playback speed"
                      onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
                      className="coda-range mt-1"
                    />
                  </div>

                  {/* Pitch slider (-6 .. +6 semitones) + Reset */}
                  <div className="mt-2 rounded-2xl bg-white/[0.045] px-3 py-2.5">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="flex items-center gap-2 font-medium text-zinc-200">
                        <IconPitch size={16} className="text-zinc-400" />
                        Pitch
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[12px] tabular-nums text-[var(--accent)]">
                          {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} st
                        </span>
                        {pitchSemitones !== 0 && (
                          <button
                            type="button"
                            onClick={() => onChangePitch(0)}
                            className="coda-press rounded-full bg-white/[0.09] px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-white/[0.16] cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={-6}
                      max={6}
                      step={1}
                      value={pitchSemitones}
                      aria-label="Pitch semitones"
                      onChange={(e) => onChangePitch(parseInt(e.target.value, 10))}
                      className="coda-range mt-1"
                    />
                  </div>

                  <div className="my-2 h-px bg-white/[0.07]" />

                  {/* Equaliser row with switch */}
                  <div className="flex items-center justify-between gap-2 rounded-2xl px-3 py-2 hover:bg-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenEqualizer();
                      }}
                      className="coda-press flex flex-1 items-center gap-3 text-left text-[14px] text-[#ECECEF] cursor-pointer"
                    >
                      <IconEqualizer size={19} className="text-[#A1A1AA]" />
                      <span>Equaliser</span>
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={eqEnabled}
                      aria-label="Toggle equaliser"
                      onClick={() => onToggleEq(!eqEnabled)}
                      className={`coda-press relative h-6 w-10 shrink-0 rounded-full border transition-colors duration-250 cursor-pointer ${
                        eqEnabled
                          ? 'border-transparent bg-[var(--accent)]'
                          : 'border-white/15 bg-white/[0.08]'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 h-4.5 w-4.5 rounded-full bg-white transition-transform duration-250 ${
                          eqEnabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Sleep timer shows time left ONLY while running */}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSleepSheet();
                    }}
                    className="coda-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <IconMoon size={19} className="text-[#A1A1AA]" />
                    <span className="flex-1 whitespace-nowrap">Sleep timer</span>
                    {sleepRunningLabel && (
                      <span
                        className="font-mono text-[12px] tabular-nums"
                        style={{ color: accent.hex }}
                      >
                        {sleepRunningLabel}
                      </span>
                    )}
                  </button>

                  <div className="my-1.5 h-px bg-white/[0.07]" />

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEditSong();
                    }}
                    className="coda-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <IconEdit size={19} className="text-[#A1A1AA]" />
                    <span className="whitespace-nowrap">Edit song</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onFindArtwork();
                    }}
                    className="coda-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <IconArtwork size={19} className="text-[#A1A1AA]" />
                    <span className="whitespace-nowrap">Find artwork</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onFindLyrics();
                    }}
                    className="coda-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <IconLyrics size={19} className="text-[#A1A1AA]" />
                    <span className="whitespace-nowrap">Find lyrics</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDetailsOpen((v) => !v);
                      setMenuOpen(false);
                    }}
                    className="coda-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <IconInfo size={19} className="text-[#A1A1AA]" />
                    <span className="flex-1 whitespace-nowrap">Track details</span>
                  </button>

                  <div className="my-1.5 h-px bg-white/[0.07]" />

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="coda-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <IconSettings size={19} className="text-[#A1A1AA]" />
                    <span className="whitespace-nowrap">Settings</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onTriggerAddFiles();
                    }}
                    className="coda-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <IconMusic size={19} className="text-[#A1A1AA]" />
                    <span className="whitespace-nowrap">Add audio files</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onTriggerAddFolder();
                    }}
                    className="coda-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <IconFolder size={19} className="text-[#A1A1AA]" />
                    <span className="whitespace-nowrap">Open folder</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAndroidSource();
                    }}
                    className="coda-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <IconCode size={19} className="text-[#A1A1AA]" />
                    <span className="whitespace-nowrap">Android Kotlin source</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Main Content — Balanced with NO empty bands across phones & tablets */}
        <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col justify-between px-6 pb-safe pt-3 sm:px-10 lg:flex-row lg:items-center lg:gap-16 lg:pb-10 lg:pt-6">
          {/* Nearly full-width artwork with soft self-color glow & horizontal swipe */}
          <div className="flex flex-1 items-center justify-center lg:flex-none lg:w-[440px]">
            <div
              data-no-drag
              onPointerDown={handleArtPointerDown}
              onPointerMove={handleArtPointerMove}
              onPointerUp={handleArtPointerEnd}
              onPointerCancel={handleArtPointerEnd}
              className="relative w-full max-w-[430px] touch-none cursor-grab active:cursor-grabbing"
              style={{
                transform: artTransform,
                opacity: artOpacity,
                transition: artDragging
                  ? 'none'
                  : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease-out',
                willChange: 'transform, opacity',
              }}
            >
              {/* Soft glow in the artwork's own colour */}
              <div
                className="pointer-events-none absolute -inset-3 rounded-[38px] blur-[34px]"
                style={{
                  backgroundColor: `rgba(${accent.rgb}, ${isPlaying ? 0.34 : 0.18})`,
                  transition:
                    'background-color 650ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease',
                }}
                aria-hidden="true"
              />

              {/* Shrinks gently on pause & springs back on play */}
              <div
                className="relative"
                style={{
                  transform: isPlaying ? 'scale(1)' : 'scale(0.90)',
                  transition: isPlaying
                    ? 'transform 460ms cubic-bezier(0.34, 1.42, 0.64, 1)'
                    : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
                  willChange: 'transform',
                }}
              >
                <ArtworkStage
                  artworkUrl={track.artworkUrl}
                  artworkScale={track.artworkScale}
                  alt={`${track.title} artwork`}
                  title={track.title}
                  accentHex={accent.hex}
                  roundedClass="rounded-[28px]"
                  className="w-full"
                  shadow
                />
              </div>
            </div>
          </div>

          {/* Lower Third: Left-aligned Title/Artist + Heart · Thick Seek Bar · Large Controls · Bottom Lyrics & Queue */}
          <div className="flex w-full shrink-0 flex-col pt-6 pb-3 lg:max-w-[420px] lg:py-0">
            {/* Title, Artist & Favourite Heart */}
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h2
                  className="truncate font-display text-[25px] font-semibold leading-tight tracking-[-0.025em] text-white sm:text-[29px]"
                >
                  {showRaw ? track.fileName : track.title}
                </h2>
                <p className="mt-1 truncate text-[16px] font-normal text-white/65 sm:text-[17.5px]">
                  {showRaw ? track.rawArtist || '<unknown>' : track.artist}
                </p>
              </div>

              <button
                type="button"
                data-no-drag
                onClick={onToggleFavorite}
                aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
                aria-pressed={isFavorite}
                className="coda-press flex h-12 w-12 shrink-0 items-center justify-center rounded-full hover:bg-white/[0.08] cursor-pointer"
                style={{ color: isFavorite ? accent.hex : 'rgba(255,255,255,0.72)' }}
              >
                <IconHeart size={24} filled={isFavorite} />
              </button>
            </div>

            {detailsOpen && (
              <div
                data-no-drag
                className="mt-3 rounded-2xl bg-black/30 p-3 text-[12px] text-white/70 ring-1 ring-white/[0.08]"
              >
                <p className="truncate font-mono text-[11px] text-white/85">{track.fileName}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 text-white/55">
                  <span>{track.formatLabel}</span>
                  {track.bitrateLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{track.bitrateLabel}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{accent.hex}</span>
                </div>
              </div>
            )}

            {/* Thick Seek Bar (thickens smoothly when dragged) */}
            <div className="mt-6" data-no-drag>
              <div
                ref={seekTrackRef}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setIsSeeking(true);
                  setScrubValue(computeSeekTime(e.clientX));
                }}
                onPointerMove={(e) => {
                  if (!isSeeking) return;
                  setScrubValue(computeSeekTime(e.clientX));
                }}
                onPointerUp={(e) => {
                  if (!isSeeking) return;
                  const finalTime = computeSeekTime(e.clientX);
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  setIsSeeking(false);
                  setScrubValue(null);
                  onSeek(finalTime);
                }}
                onPointerCancel={() => {
                  setIsSeeking(false);
                  setScrubValue(null);
                }}
                role="slider"
                tabIndex={0}
                aria-label="Seek position"
                aria-valuemin={0}
                aria-valuemax={Math.round(safeDuration)}
                aria-valuenow={Math.round(effectiveTime)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') onSeek(Math.min(safeDuration, effectiveTime + 5));
                  if (e.key === 'ArrowLeft') onSeek(Math.max(0, effectiveTime - 5));
                }}
                className="flex h-10 w-full items-center cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg"
              >
                <div
                  className="relative w-full overflow-hidden rounded-full bg-white/[0.18]"
                  style={{
                    height: isSeeking ? '12px' : '6px',
                    transition: 'height 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <div
                    className="h-full rounded-full accent-transition"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: isSeeking ? accent.hex : 'rgba(255,255,255,0.92)',
                      transition: isSeeking
                        ? 'background-color 180ms ease'
                        : 'width 120ms linear, background-color 550ms ease',
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between font-mono text-[12px] tabular-nums text-white/60">
                <span>{formatTime(effectiveTime)}</span>
                <span>-{formatTime(Math.max(0, safeDuration - effectiveTime))}</span>
              </div>
            </div>

            {/* Large Transport Controls spaced across lower third */}
            <div className="mt-5 flex items-center justify-between gap-2 sm:mt-6" data-no-drag>
              {isPodcast ? (
                <button
                  type="button"
                  onClick={() => onSkipRelative(-15)}
                  aria-label="Back 15 seconds"
                  className="coda-press flex h-12 w-12 items-center justify-center rounded-full text-white/80 hover:bg-white/[0.1] hover:text-white cursor-pointer"
                >
                  <IconBack15 size={25} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
                  aria-pressed={shuffle}
                  className="coda-press relative flex h-12 w-12 items-center justify-center rounded-full hover:bg-white/[0.1] cursor-pointer"
                  style={{ color: shuffle ? accent.hex : 'rgba(255,255,255,0.68)' }}
                >
                  <IconShuffle size={22} />
                  {shuffle && (
                    <span
                      className="absolute bottom-1.5 h-1 w-1 rounded-full"
                      style={{ backgroundColor: accent.hex }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous"
                className="coda-press flex h-14 w-14 items-center justify-center rounded-full text-white hover:bg-white/[0.1] cursor-pointer"
              >
                <IconSkipPrev size={30} />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="coda-press flex h-[76px] w-[76px] items-center justify-center rounded-full shadow-[0_14px_34px_-10px_rgba(0,0,0,0.65)] cursor-pointer accent-transition"
                style={{
                  backgroundColor: accent.hex,
                  color: accent.inkHex,
                }}
              >
                <PlayPauseIcon isPlaying={isPlaying} className="h-9 w-9" />
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label="Next"
                className="coda-press flex h-14 w-14 items-center justify-center rounded-full text-white hover:bg-white/[0.1] cursor-pointer"
              >
                <IconSkipNext size={30} />
              </button>

              {isPodcast ? (
                <button
                  type="button"
                  onClick={() => onSkipRelative(30)}
                  aria-label="Forward 30 seconds"
                  className="coda-press flex h-12 w-12 items-center justify-center rounded-full text-white/80 hover:bg-white/[0.1] hover:text-white cursor-pointer"
                >
                  <IconForward30 size={25} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onCycleRepeat}
                  aria-label={`Repeat: ${repeatMode}`}
                  aria-pressed={repeatMode !== 'off'}
                  className="coda-press relative flex h-12 w-12 items-center justify-center rounded-full hover:bg-white/[0.1] cursor-pointer"
                  style={{ color: repeatMode !== 'off' ? accent.hex : 'rgba(255,255,255,0.68)' }}
                >
                  <IconRepeat size={22} one={repeatMode === 'one'} />
                  {repeatMode !== 'off' && (
                    <span
                      className="absolute bottom-1.5 h-1 w-1 rounded-full"
                      style={{ backgroundColor: accent.hex }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              )}
            </div>

            {/* Bottom bar: small Lyrics & Queue icons (+ speed button for podcasts) */}
            <div className="mt-6 flex items-center justify-between px-1" data-no-drag>
              <button
                type="button"
                onClick={onOpenLyrics}
                aria-label="Lyrics"
                className="coda-press flex h-11 items-center gap-2 rounded-full px-3 hover:bg-white/[0.1] cursor-pointer"
                style={{ color: hasLyrics ? accent.hex : 'rgba(255,255,255,0.62)' }}
              >
                <IconLyrics size={20} />
              </button>

              {isPodcast && (
                <button
                  type="button"
                  onClick={cycleSpeed}
                  aria-label={`Playback speed ${playbackSpeed}x`}
                  className="coda-press h-9 rounded-full bg-white/[0.08] px-3.5 font-mono text-[12px] font-medium tabular-nums text-white/85 hover:bg-white/[0.14] cursor-pointer"
                >
                  {playbackSpeed}×
                </button>
              )}

              <button
                type="button"
                onClick={onOpenQueue}
                aria-label="Queue"
                className="coda-press relative flex h-11 items-center gap-1.5 rounded-full px-3 hover:bg-white/[0.1] cursor-pointer"
                style={{ color: queueCount > 0 ? accent.hex : 'rgba(255,255,255,0.62)' }}
              >
                <IconQueue size={20} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

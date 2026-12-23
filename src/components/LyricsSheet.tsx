import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconCheck,
  IconChevronDown,
  IconMinus,
  IconMore,
  IconPaste,
  IconPlus,
  IconSearch,
  IconTimer,
  IconTrash,
  IconUndo,
} from './Icons';
import type { AccentPalette, SavedLyrics, Track } from '../types/audio';
import {
  findActiveLyricIndex,
  formatLrcTimestamp,
  looksLikeLrc,
  parseLyrics,
  serializeLrc,
} from '../lib/lyrics';
import { PlayPauseIcon } from './PlayPauseIcon';

type LyricsMode = 'view' | 'paste' | 'sync';

interface LyricsSheetProps {
  open: boolean;
  track: Track;
  savedLyrics: SavedLyrics | null;
  isPlaying: boolean;
  currentTime: number;
  accent: AccentPalette;
  onClose: () => void;
  onSeek: (timeSec: number) => void;
  onTogglePlay: () => void;
  onFindLyrics: () => void;
  onSaveLyrics: (lyrics: SavedLyrics) => void;
  onClearLyrics: () => void;
}

interface SyncRow {
  text: string;
  timeSec: number | null;
}

export function LyricsSheet({
  open,
  track,
  savedLyrics,
  isPlaying,
  currentTime,
  accent,
  onClose,
  onSeek,
  onTogglePlay,
  onFindLyrics,
  onSaveLyrics,
  onClearLyrics,
}: LyricsSheetProps) {
  const [mode, setMode] = useState<LyricsMode>('view');
  const [menuOpen, setMenuOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [syncRows, setSyncRows] = useState<SyncRow[]>([]);
  const [cursorIndex, setCursorIndex] = useState(0);
  const [undoStack, setUndoStack] = useState<{ rows: SyncRow[]; cursor: number }[]>([]);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const syncLineRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const { lines, isSynced } = useMemo(() => parseLyrics(savedLyrics), [savedLyrics]);
  const activeIdx = useMemo(
    () => (isSynced ? findActiveLyricIndex(lines, currentTime) : -1),
    [isSynced, lines, currentTime]
  );

  // Reset mode when closing or changing tracks
  useEffect(() => {
    if (!open) {
      setMode('view');
      setMenuOpen(false);
    }
  }, [open, track.id]);

  // Close menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  // Escape closes menu or exits mode or closes sheet; Space stamps line in sync mode
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuOpen) setMenuOpen(false);
        else if (mode !== 'view') setMode('view');
        else onClose();
      } else if (
        mode === 'sync' &&
        (e.code === 'Space' || e.key === 'Enter') &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        stampCurrentLine();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, menuOpen, mode, onClose, cursorIndex, syncRows, currentTime]);

  // Auto-scroll active synced line smoothly into view
  useEffect(() => {
    if (!open || mode !== 'view' || !isSynced || activeIdx < 0) return;
    const el = lineRefs.current[activeIdx];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [open, mode, isSynced, activeIdx]);

  // Auto-scroll active sync cursor line
  useEffect(() => {
    if (!open || mode !== 'sync') return;
    const el = syncLineRefs.current[cursorIndex];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [open, mode, cursorIndex]);

  const enterPasteMode = () => {
    setPasteText(savedLyrics?.syncedLyrics || savedLyrics?.plainLyrics || '');
    setMode('paste');
    setMenuOpen(false);
  };

  const enterSyncMode = () => {
    const baseText = savedLyrics?.plainLyrics || savedLyrics?.syncedLyrics || '';
    const rawLines = baseText
      .split(/\r?\n/)
      .map((l) => l.replace(/^\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/, '').trim())
      .filter((l) => l.length > 0);

    if (rawLines.length === 0) {
      setPasteText('');
      setMode('paste');
      setMenuOpen(false);
      return;
    }

    const initialRows: SyncRow[] = rawLines.map((text, idx) => ({
      text,
      timeSec: lines[idx]?.timeSec ?? null,
    }));
    setSyncRows(initialRows);
    setCursorIndex(0);
    setUndoStack([]);
    setMode('sync');
    setMenuOpen(false);

    // Start playing from beginning so user can tap immediately as each line starts
    onSeek(0);
    if (!isPlaying) {
      onTogglePlay();
    }
  };

  const handleSavePaste = () => {
    const trimmed = pasteText.trim();
    if (!trimmed) {
      onClearLyrics();
      setMode('view');
      return;
    }
    const isLrc = looksLikeLrc(trimmed);
    onSaveLyrics({
      trackId: track.id,
      syncedLyrics: isLrc ? trimmed : null,
      plainLyrics: isLrc
        ? trimmed
            .split(/\r?\n/)
            .map((l) => l.replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/g, '').trim())
            .filter(Boolean)
            .join('\n')
        : trimmed,
      source: 'pasted',
      updatedAt: Date.now(),
    });
    setMode('view');
  };

  const stampCurrentLine = () => {
    if (cursorIndex >= syncRows.length) return;
    setUndoStack((prev) => [
      ...prev.slice(-30),
      { rows: syncRows.map((r) => ({ ...r })), cursor: cursorIndex },
    ]);
    const stampedTime = Math.max(0, currentTime);
    setSyncRows((prev) =>
      prev.map((row, idx) =>
        idx === cursorIndex ? { ...row, timeSec: stampedTime } : row
      )
    );
    setCursorIndex((c) => Math.min(syncRows.length - 1, c + 1));
  };

  const handleUndo = () => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setSyncRows(last.rows);
      setCursorIndex(last.cursor);
      return prev.slice(0, -1);
    });
  };

  const nudgeLine = (index: number, delta: number) => {
    if (index < 0 || index >= syncRows.length) return;
    if (syncRows[index].timeSec === null) return;
    setSyncRows((prev) =>
      prev.map((row, idx) =>
        idx === index && row.timeSec !== null
          ? { ...row, timeSec: Math.max(0, Number((row.timeSec + delta).toFixed(2))) }
          : row
      )
    );
  };

  const nudgeAll = (delta: number) => {
    setSyncRows((prev) =>
      prev.map((row) =>
        row.timeSec !== null
          ? { ...row, timeSec: Math.max(0, Number((row.timeSec + delta).toFixed(2))) }
          : row
      )
    );
  };

  const handleSaveSync = () => {
    const timed = syncRows
      .filter((r): r is { text: string; timeSec: number } => r.timeSec !== null)
      .map((r) => ({ text: r.text, timeSec: r.timeSec }));

    if (timed.length === 0) {
      setMode('view');
      return;
    }

    onSaveLyrics({
      trackId: track.id,
      syncedLyrics: serializeLrc(timed),
      plainLyrics: syncRows.map((r) => r.text).join('\n'),
      source: 'synced',
      updatedAt: Date.now(),
    });
    setMode('view');
  };

  const lastStampedIndex = (() => {
    if (cursorIndex > 0 && syncRows[cursorIndex - 1]?.timeSec !== null) return cursorIndex - 1;
    for (let i = syncRows.length - 1; i >= 0; i--) {
      if (syncRows[i].timeSec !== null) return i;
    }
    return -1;
  })();

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[58] flex flex-col bg-[#111113]"
      role="dialog"
      aria-modal="true"
      aria-label="Lyrics"
    >
      {/* Subtle top accent tint */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 85% 48% at 50% 0%, rgba(${accent.rgb}, 0.2) 0%, rgba(17, 17, 19, 0) 70%)`,
        }}
      />

      {/* Header */}
      <div className="relative z-10 mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 pt-4 pb-3 sm:px-8">
        <button
          type="button"
          onClick={() => (mode === 'view' ? onClose() : setMode('view'))}
          aria-label="Close lyrics"
          className="coda-press flex h-11 w-11 items-center justify-center rounded-full text-[#D4D4D8] hover:bg-white/[0.08] hover:text-white cursor-pointer"
        >
          <IconChevronDown size={24} />
        </button>

        <div className="min-w-0 flex-1 text-center">
          <p className="truncate font-display text-[15px] font-semibold text-[#F4F4F6]">
            {mode === 'paste'
              ? 'Paste lyrics'
              : mode === 'sync'
              ? 'Sync lyrics'
              : track.title}
          </p>
          <p className="truncate text-[12.5px] text-[#9A9AA3]">
            {mode === 'sync'
              ? 'Tap as each line starts'
              : `${track.artist}${isSynced && mode === 'view' ? ' · Synced' : ''}`}
          </p>
        </div>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Lyrics menu"
            aria-expanded={menuOpen}
            className="coda-press flex h-11 w-11 items-center justify-center rounded-full text-[#D4D4D8] hover:bg-white/[0.08] hover:text-white cursor-pointer"
          >
            <IconMore size={22} />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-12 z-30 w-56 overflow-hidden rounded-2xl bg-[#1e1e23] p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.75)] ring-1 ring-white/[0.09]">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onFindLyrics();
                }}
                className="coda-press flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.07] cursor-pointer"
              >
                <IconSearch size={19} className="text-[#A1A1AA]" />
                <span>Find lyrics</span>
              </button>

              <button
                type="button"
                onClick={enterPasteMode}
                className="coda-press flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.07] cursor-pointer"
              >
                <IconPaste size={19} className="text-[#A1A1AA]" />
                <span>Paste lyrics</span>
              </button>

              <button
                type="button"
                onClick={enterSyncMode}
                className="coda-press flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.07] cursor-pointer"
              >
                <IconTimer size={19} className="text-[#A1A1AA]" />
                <span>Sync lyrics</span>
              </button>

              {savedLyrics && (
                <>
                  <div className="my-1 h-px bg-white/[0.06]" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onClearLyrics();
                    }}
                    className="coda-press flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[14px] text-[#F29C9C] hover:bg-[#F29C9C]/10 cursor-pointer"
                  >
                    <IconTrash size={19} />
                    <span>Clear lyrics</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* VIEW MODE */}
      {mode === 'view' && (
        <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col overflow-y-auto px-6 pb-20 pt-6 sm:px-10">
          {lines.length === 0 ? (
            <div className="my-auto flex flex-col items-center py-12 text-center">
              <p className="font-display text-[20px] font-medium text-[#D4D4D8]">
                No lyrics saved yet
              </p>
              <p className="mt-2 max-w-xs text-[14px] text-[#8E8E98]">
                Look them up on LRCLIB for offline use, or paste your own and sync them as the song plays.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onFindLyrics}
                  className="h-11 rounded-full px-6 text-[14px] font-medium active:scale-95 transition-transform cursor-pointer"
                  style={{ backgroundColor: accent.hex, color: accent.inkHex }}
                >
                  Find lyrics
                </button>
                <button
                  type="button"
                  onClick={enterPasteMode}
                  className="h-11 rounded-full bg-white/[0.08] px-6 text-[14px] font-medium text-[#ECECEF] hover:bg-white/[0.12] cursor-pointer"
                >
                  Paste lyrics
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 py-10">
              {lines.map((line, i) => {
                const isActive = isSynced && i === activeIdx;
                const isPast = isSynced && activeIdx >= 0 && i < activeIdx;
                return (
                  <button
                    key={`${i}-${line.text.slice(0, 12)}`}
                    ref={(el) => {
                      lineRefs.current[i] = el;
                    }}
                    type="button"
                    disabled={!isSynced || line.timeSec === null}
                    onClick={() => {
                      if (line.timeSec !== null) onSeek(line.timeSec);
                    }}
                    className={`block w-full text-left font-display leading-[1.35] tracking-[-0.02em] transition-all duration-300 ${
                      isSynced ? 'cursor-pointer' : 'cursor-default'
                    } ${
                      isActive
                        ? 'text-[26px] font-semibold sm:text-[31px] scale-[1.01] origin-left'
                        : isPast
                        ? 'text-[21px] font-medium text-white/40 sm:text-[24px]'
                        : isSynced
                        ? 'text-[21px] font-medium text-white/62 hover:text-white/85 sm:text-[24px]'
                        : 'text-[20px] font-normal text-[#ECECEF] sm:text-[22px]'
                    }`}
                    style={isActive ? { color: accent.hex } : undefined}
                  >
                    {line.text}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* PASTE MODE */}
      {mode === 'paste' && (
        <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col px-6 pb-8 pt-2 sm:px-10">
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Paste plain lyrics or LRC lines here..."
            className="min-h-0 flex-1 resize-none rounded-2xl bg-[#18181d] p-5 text-[15px] leading-relaxed text-[#F2F2F4] placeholder-[#6B6B73] ring-1 ring-white/[0.08] focus:outline-none focus:ring-white/25"
            autoFocus
          />
          <div className="mt-4 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setMode('view')}
              className="h-11 rounded-full px-5 text-[14px] font-medium text-[#D4D4D8] hover:bg-white/[0.08] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSavePaste}
              className="h-11 rounded-full px-6 text-[14px] font-medium active:scale-95 transition-transform cursor-pointer"
              style={{ backgroundColor: accent.hex, color: accent.inkHex }}
            >
              Save lyrics
            </button>
          </div>
        </div>
      )}

      {/* SYNC MODE */}
      {mode === 'sync' && (
        <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col px-5 pb-safe pt-2 sm:px-8">
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto py-4">
            {syncRows.map((row, idx) => {
              const isCursor = idx === cursorIndex;
              return (
                <button
                  key={`${idx}-${row.text.slice(0, 10)}`}
                  ref={(el) => {
                    syncLineRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => setCursorIndex(idx)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isCursor ? 'bg-white/[0.09]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <span
                    className="w-[74px] shrink-0 font-mono text-[11.5px] tabular-nums"
                    style={{ color: row.timeSec !== null ? accent.hex : '#6B6B73' }}
                  >
                    {row.timeSec !== null ? formatLrcTimestamp(row.timeSec) : '--:--.--'}
                  </span>
                  <span
                    className={`flex-1 text-[15px] leading-snug ${
                      isCursor ? 'font-semibold text-white' : 'text-[#B4B4BC]'
                    }`}
                  >
                    {row.text}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Timing nudge controls */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
            <div className="flex items-center gap-1">
              <span className="mr-1 text-[11.5px] text-[#8E8E98]">Line:</span>
              {[-0.5, -0.1, 0.1, 0.5].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  disabled={lastStampedIndex < 0}
                  onClick={() => nudgeLine(lastStampedIndex, delta)}
                  className="h-8 rounded-lg bg-white/[0.06] px-2 font-mono text-[11.5px] tabular-nums text-[#D4D4D8] hover:bg-white/[0.12] disabled:opacity-35 cursor-pointer"
                >
                  {delta > 0 ? `+${delta}` : delta}s
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <span className="mr-1 text-[11.5px] text-[#8E8E98]">All:</span>
              <button
                type="button"
                onClick={() => nudgeAll(-0.2)}
                aria-label="Shift all lyrics 0.2s earlier"
                className="coda-press flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-[#D4D4D8] hover:bg-white/[0.12] cursor-pointer"
              >
                <IconMinus size={16} />
              </button>
              <button
                type="button"
                onClick={() => nudgeAll(0.2)}
                aria-label="Shift all lyrics 0.2s later"
                className="coda-press flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-[#D4D4D8] hover:bg-white/[0.12] cursor-pointer"
              >
                <IconPlus size={16} />
              </button>
            </div>
          </div>

          {/* Primary tap-to-sync action bar */}
          <div className="mt-3 mb-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="coda-press flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-white hover:bg-white/[0.14] cursor-pointer"
            >
              <PlayPauseIcon isPlaying={isPlaying} className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              aria-label="Undo last timestamp"
              className="coda-press flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[#D4D4D8] hover:bg-white/[0.14] disabled:opacity-35 cursor-pointer"
            >
              <IconUndo size={20} />
            </button>

            <button
              type="button"
              onClick={stampCurrentLine}
              className="coda-press flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-semibold cursor-pointer"
              style={{ backgroundColor: accent.hex, color: accent.inkHex }}
            >
              <span>Tap line</span>
              <span className="font-mono text-[12px] opacity-75 tabular-nums">
                {formatLrcTimestamp(currentTime)}
              </span>
            </button>

            <button
              type="button"
              onClick={handleSaveSync}
              aria-label="Save timings"
              className="coda-press flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/[0.12] text-white hover:bg-white/[0.18] cursor-pointer"
            >
              <IconCheck size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

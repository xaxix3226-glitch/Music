import { useEffect, useRef } from 'react';
import type { AccentPalette, LibrarySort, SleepOption } from '../types/audio';
import {
  IconCheck,
  IconCode,
  IconFolder,
  IconMoon,
  IconMore,
  IconMusic,
  IconSettings,
  IconSort,
  IconTrash,
} from './Icons';

interface SecondaryMenuProps {
  accent: AccentPalette;
  librarySort: LibrarySort;
  sleepOption: SleepOption;
  sleepMinutesLeft: number | null;
  hasImportedTracks: boolean;
  open: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onChangeSort: (sort: LibrarySort) => void;
  onOpenSettings: () => void;
  onOpenSleepSheet: () => void;
  onAddFiles: () => void;
  onAddFolder: () => void;
  onClearImported: () => void;
  onOpenAndroidSource: () => void;
}

const SORT_OPTIONS: { id: LibrarySort; label: string }[] = [
  { id: 'default', label: 'Default order' },
  { id: 'title', label: 'Title' },
  { id: 'artist', label: 'Artist' },
  { id: 'album', label: 'Album' },
  { id: 'date_added', label: 'Date added' },
  { id: 'play_count', label: 'Play count' },
];

export function SecondaryMenu({
  accent,
  librarySort,
  sleepOption,
  sleepMinutesLeft,
  hasImportedTracks,
  open,
  onToggleOpen,
  onClose,
  onChangeSort,
  onOpenSettings,
  onOpenSleepSheet,
  onAddFiles,
  onAddFolder,
  onClearImported,
  onOpenAndroidSource,
}: SecondaryMenuProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const runningSleepText =
    sleepOption === 'end'
      ? 'End'
      : sleepMinutesLeft !== null
      ? `${sleepMinutesLeft}m`
      : null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label="Tracks menu"
        aria-expanded={open}
        className="coda-press flex h-11 w-11 items-center justify-center rounded-full text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white cursor-pointer"
      >
        <IconMore size={22} />
      </button>

      {open && (
        <div
          className="coda-glass absolute right-0 top-12 z-40 w-[264px] overflow-hidden rounded-[24px] p-1.5 shadow-[0_24px_56px_rgba(0,0,0,0.75)]"
          style={{ animation: 'sheet-in 180ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        >
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="coda-press flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[14px] font-medium text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
          >
            <IconSettings size={19} className="text-[#A1A1AA]" />
            <span className="whitespace-nowrap">Settings</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSleepSheet();
            }}
            className="coda-press flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
          >
            <IconMoon size={19} className="text-[#A1A1AA]" />
            <span className="flex-1 whitespace-nowrap">Sleep timer</span>
            {runningSleepText && (
              <span
                className="shrink-0 font-mono text-[12px] tabular-nums"
                style={{ color: accent.hex }}
              >
                {runningSleepText}
              </span>
            )}
          </button>

          <div className="my-1.5 h-px bg-white/[0.06]" />

          <div className="px-3.5 py-1.5 flex items-center gap-2 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
            <IconSort size={14} />
            <span>Sort</span>
          </div>
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onChangeSort(opt.id);
                onClose();
              }}
              className="coda-press flex w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-left text-[13.5px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
            >
              <span>{opt.label}</span>
              {librarySort === opt.id && (
                <IconCheck size={16} style={{ color: accent.hex }} />
              )}
            </button>
          ))}

          <div className="my-1.5 h-px bg-white/[0.06]" />

          <button
            type="button"
            onClick={() => {
              onClose();
              onAddFiles();
            }}
            className="coda-press flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
          >
            <IconMusic size={19} className="text-[#A1A1AA]" />
            <span className="whitespace-nowrap">Add audio files</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onAddFolder();
            }}
            className="coda-press flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
          >
            <IconFolder size={19} className="text-[#A1A1AA]" />
            <span className="whitespace-nowrap">Open folder</span>
          </button>

          {hasImportedTracks && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onClearImported();
              }}
              className="coda-press flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[14px] text-[#E4E4E7] hover:bg-white/[0.08] cursor-pointer"
            >
              <IconTrash size={19} className="text-[#A1A1AA]" />
              <span className="whitespace-nowrap">Reset sample library</span>
            </button>
          )}

          <div className="my-1.5 h-px bg-white/[0.06]" />

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAndroidSource();
            }}
            className="coda-press flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[14px] text-[#ECECEF] hover:bg-white/[0.08] cursor-pointer"
          >
            <IconCode size={19} className="text-[#A1A1AA]" />
            <span className="whitespace-nowrap">Android Kotlin source</span>
          </button>
        </div>
      )}
    </div>
  );
}

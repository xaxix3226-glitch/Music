import { useMemo, useState } from 'react';
import type { DuplicateGroup, Track } from '../types/audio';
import { IconArrowLeft, IconCheck, IconFolder, IconTrash } from './Icons';

interface DuplicatesScreenProps {
  open: boolean;
  onClose: () => void;
  groups: DuplicateGroup[];
  onHideTracks: (ids: string[]) => void;
  onDeleteTracks: (ids: string[]) => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDur(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function DuplicatesScreen({
  open,
  onClose,
  groups,
  onHideTracks,
  onDeleteTracks,
}: DuplicatesScreenProps) {
  const [ticked, setTicked] = useState<Set<string>>(new Set());

  const validTicked = useMemo(() => {
    const present = new Set<string>();
    for (const g of groups) {
      for (const t of g.tracks) present.add(t.id);
    }
    return Array.from(ticked).filter((id) => present.has(id));
  }, [groups, ticked]);

  if (!open) return null;

  const toggle = (id: string) => {
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderTrack = (track: Track) => {
    const isChecked = ticked.has(track.id);
    return (
      <button
        key={track.id}
        type="button"
        onClick={() => toggle(track.id)}
        className={`coda-press flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors duration-200 ${
          isChecked ? 'bg-[var(--accent-soft)]' : 'hover:bg-white/[0.04]'
        }`}
      >
        <div
          className={`flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full border transition-colors ${
            isChecked
              ? 'border-transparent bg-[var(--accent)] text-[#111316]'
              : 'border-white/25 bg-transparent'
          }`}
        >
          {isChecked && <IconCheck size={13} strokeWidth={2.4} />}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[14px] font-medium text-zinc-100">
              {track.formatLabel} · {formatDur(track.duration)}
            </p>
            <span className="shrink-0 font-mono text-[12px] text-zinc-400">
              {formatBytes(track.fileSize)}
            </span>
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-zinc-500">
            <IconFolder size={13} className="shrink-0" />
            <span className="truncate">{track.folderPath || '/Music'}</span>
          </p>
        </div>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[78] flex flex-col bg-[#111113]"
      style={{ animation: 'sheet-in 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
    >
      <header className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3.5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="coda-press flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12]"
        >
          <IconArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-lg font-semibold text-white">Find duplicates</h1>
          <p className="text-[12px] text-zinc-500">
            Matching title, artist, and length within 2 seconds
          </p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5 pb-28">
        {groups.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center text-center">
            <p className="font-display text-base font-medium text-zinc-200">
              No duplicates found
            </p>
            <p className="mt-1 text-[13px] text-zinc-500">
              Your library has unique title, artist, and duration pairs.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-2xl space-y-4">
            {groups.map((group) => (
              <section
                key={group.key}
                className="coda-glass-soft rounded-[24px] p-3"
              >
                <div className="px-2 pb-2">
                  <h2 className="truncate text-[15px] font-semibold text-white">
                    {group.title}
                  </h2>
                  <p className="truncate text-[12px] text-zinc-400">
                    {group.artist} · {group.tracks.length} copies
                  </p>
                </div>
                <div className="space-y-1">{group.tracks.map(renderTrack)}</div>
              </section>
            ))}
          </div>
        )}
      </div>

      {validTicked.length > 0 && (
        <div className="fixed right-0 bottom-0 left-0 z-20 px-4 pb-5 pb-safe">
          <div className="coda-glass mx-auto flex max-w-md items-center justify-between gap-2 rounded-full px-3 py-2 shadow-2xl">
            <span className="pl-3 font-mono text-[12px] text-zinc-200">
              {validTicked.length} ticked
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onHideTracks(validTicked);
                  setTicked(new Set());
                }}
                className="coda-press rounded-full bg-white/[0.1] px-4 py-2 text-[13px] font-medium text-white hover:bg-white/[0.16]"
              >
                Hide
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteTracks(validTicked);
                  setTicked(new Set());
                }}
                className="coda-press inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-4 py-2 text-[13px] font-medium text-rose-200 hover:bg-rose-500/30"
              >
                <IconTrash size={15} />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

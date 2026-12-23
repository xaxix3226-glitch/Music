import { useEffect, useMemo, useState } from 'react';
import type { AccentPalette, Track } from '../types/audio';
import { cleanTrackMetadata } from '../lib/metadataCleaner';
import { IconClose } from './Icons';

export interface BatchRenamePatch {
  trackId: string;
  title: string;
  artist?: string;
  album?: string;
}

interface BatchRenameSheetProps {
  open: boolean;
  tracks: Track[];
  accent: AccentPalette;
  onClose: () => void;
  onApply: (patches: BatchRenamePatch[]) => void;
}

type RenameMode = 'replace' | 'prefix_suffix' | 'clean_split';

export function BatchRenameSheet({
  open,
  tracks,
  accent,
  onClose,
  onApply,
}: BatchRenameSheetProps) {
  const [mode, setMode] = useState<RenameMode>('clean_split');
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');

  useEffect(() => {
    if (open) {
      setFindText('');
      setReplaceText('');
      setPrefix('');
      setSuffix('');
    }
  }, [open]);

  const previews = useMemo<
    {
      track: Track;
      nextTitle: string;
      nextArtist: string;
      nextAlbum: string;
      changed: boolean;
    }[]
  >(() => {
    return tracks.map((t) => {
      let nextTitle = t.title;
      let nextArtist = t.artist;
      let nextAlbum = t.album;

      if (mode === 'clean_split') {
        const cleaned = cleanTrackMetadata({
          fileName: t.fileName,
          rawTitle: t.rawTitle,
          rawArtist: t.rawArtist,
          rawAlbum: t.rawAlbum,
          folderPath: t.folderPath,
        });
        nextTitle = cleaned.title;
        nextArtist = cleaned.artist;
        nextAlbum = cleaned.album;
      } else if (mode === 'replace') {
        if (findText.trim()) {
          const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const re = new RegExp(escaped, 'gi');
          nextTitle = t.title.replace(re, replaceText).trim() || t.title;
        }
      } else if (mode === 'prefix_suffix') {
        nextTitle = `${prefix}${t.title}${suffix}`.trim() || t.title;
      }

      const changed =
        nextTitle !== t.title || nextArtist !== t.artist || nextAlbum !== t.album;
      return { track: t, nextTitle, nextArtist, nextAlbum, changed };
    });
  }, [tracks, mode, findText, replaceText, prefix, suffix]);

  if (!open) return null;

  const changedCount = previews.filter((p) => p.changed).length;

  return (
    <div className="fixed inset-0 z-[78] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-md" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Batch rename"
        className="coda-glass relative z-10 flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[32px] shadow-2xl sm:rounded-[32px]"
        style={{ animation: 'sheet-in 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
      >
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Batch rename</h2>
            <p className="text-[12px] text-zinc-400">
              Changes names in Coda only · {tracks.length} selected
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close batch rename"
            className="coda-press flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] hover:text-white cursor-pointer"
          >
            <IconClose size={18} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 pb-6">
          <div className="grid grid-cols-3 gap-1 rounded-full bg-white/[0.06] p-1">
            {([
              ['clean_split', 'Auto clean'],
              ['replace', 'Replace'],
              ['prefix_suffix', 'Prefix/End'],
            ] as const).map(([key, label]) => {
              const active = mode === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMode(key)}
                  className={`coda-press rounded-full py-2 text-[12px] font-medium cursor-pointer ${
                    active ? 'bg-white/[0.16] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {mode === 'replace' && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={findText}
                onChange={(e) => setFindText(e.target.value)}
                placeholder="Find text"
                className="rounded-full bg-white/[0.07] px-3.5 py-2.5 text-[13px] text-white placeholder-zinc-500 outline-none"
              />
              <input
                type="text"
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                placeholder="Replace with"
                className="rounded-full bg-white/[0.07] px-3.5 py-2.5 text-[13px] text-white placeholder-zinc-500 outline-none"
              />
            </div>
          )}

          {mode === 'prefix_suffix' && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="Prefix"
                className="rounded-full bg-white/[0.07] px-3.5 py-2.5 text-[13px] text-white placeholder-zinc-500 outline-none"
              />
              <input
                type="text"
                value={suffix}
                onChange={(e) => setSuffix(e.target.value)}
                placeholder="Suffix"
                className="rounded-full bg-white/[0.07] px-3.5 py-2.5 text-[13px] text-white placeholder-zinc-500 outline-none"
              />
            </div>
          )}

          {/* Live Preview */}
          <div className="coda-glass-soft divide-y divide-white/[0.06] rounded-[22px]">
            {previews.map((p) => (
              <div key={p.track.id} className="px-4 py-3 text-[12.5px]">
                <p className="truncate text-zinc-500">{p.track.title}</p>
                <p
                  className="mt-0.5 truncate font-medium"
                  style={{ color: p.changed ? accent.hex : '#d4d4d8' }}
                >
                  → {p.nextTitle}
                  {p.nextArtist !== p.track.artist ? ` · ${p.nextArtist}` : ''}
                </p>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={changedCount === 0}
            onClick={() => {
              const patches = previews
                .filter((p) => p.changed)
                .map((p) => ({
                  trackId: p.track.id,
                  title: p.nextTitle,
                  artist: p.nextArtist,
                  album: p.nextAlbum,
                }));
              onApply(patches);
              onClose();
            }}
            className="coda-press h-11 w-full rounded-full text-[13.5px] font-semibold disabled:opacity-40 cursor-pointer"
            style={{ backgroundColor: accent.hex, color: accent.inkHex }}
          >
            Rename {changedCount} {changedCount === 1 ? 'song' : 'songs'}
          </button>
        </div>
      </div>
    </div>
  );
}

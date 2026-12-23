import type { AccentPalette, LibrarySort, SortDirection } from '../types/audio';
import { ActionBottomSheet } from './ActionBottomSheet';
import { IconCheck } from './Icons';

export const TRACK_SORT_OPTIONS: { id: LibrarySort; label: string }[] = [
  { id: 'default', label: 'Default order' },
  { id: 'title', label: 'Title' },
  { id: 'artist', label: 'Artist' },
  { id: 'album', label: 'Album' },
  { id: 'folder', label: 'Folder' },
  { id: 'date_added', label: 'Date added' },
  { id: 'date_modified', label: 'Date modified' },
  { id: 'duration', label: 'Duration' },
  { id: 'size', label: 'Size' },
  { id: 'year', label: 'Year' },
  { id: 'play_count', label: 'Play count' },
  { id: 'random', label: 'Random' },
];

interface SortSheetProps {
  open: boolean;
  sort: LibrarySort;
  direction: SortDirection;
  accent: AccentPalette;
  onClose: () => void;
  onSelect: (sort: LibrarySort, direction: SortDirection) => void;
}

export function SortSheet({
  open,
  sort,
  direction,
  accent,
  onClose,
  onSelect,
}: SortSheetProps) {
  return (
    <ActionBottomSheet open={open} title="Sort tracks" onClose={onClose}>
      <div className="space-y-3 px-2 pb-3">
        {/* Asc / Desc switch */}
        <div className="grid grid-cols-2 gap-1.5 rounded-full bg-white/[0.06] p-1">
          {([
            ['asc', 'Ascending'],
            ['desc', 'Descending'],
          ] as const).map(([dir, label]) => {
            const active = direction === dir;
            return (
              <button
                key={dir}
                type="button"
                onClick={() => onSelect(sort, dir)}
                className={`coda-press rounded-full py-2 text-[13px] font-medium cursor-pointer ${
                  active ? '' : 'text-zinc-300 hover:text-white'
                }`}
                style={active ? { backgroundColor: accent.hex, color: accent.inkHex } : undefined}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="max-h-[50dvh] divide-y divide-white/[0.05] overflow-y-auto rounded-[22px] bg-white/[0.03]">
          {TRACK_SORT_OPTIONS.map((opt) => {
            const active = sort === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onSelect(opt.id, direction);
                  onClose();
                }}
                className="coda-press flex w-full items-center justify-between px-4 py-3 text-left text-[14px] text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
              >
                <span>{opt.label}</span>
                {active && <IconCheck size={17} style={{ color: accent.hex }} />}
              </button>
            );
          })}
        </div>
      </div>
    </ActionBottomSheet>
  );
}

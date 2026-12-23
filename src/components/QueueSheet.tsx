import { useRef, useState } from 'react';
import type { AccentPalette, Track } from '../types/audio';
import { formatTime } from '../lib/metadataCleaner';
import { ArtworkStage } from './ArtworkStage';
import { ActionBottomSheet } from './ActionBottomSheet';
import { IconClose, IconGrip, IconTrash } from './Icons';

interface QueueSheetProps {
  open: boolean;
  currentTrack: Track | null;
  upNextTracks: Track[];
  accent: AccentPalette;
  showRaw: boolean;
  onClose: () => void;
  onPlayTrack: (track: Track) => void;
  onRemoveQueued: (index: number) => void;
  onReorderQueue: (fromIndex: number, toIndex: number) => void;
  onClearQueue: () => void;
}

const ROW_HEIGHT = 60;

export function QueueSheet({
  open,
  currentTrack,
  upNextTracks,
  accent,
  showRaw,
  onClose,
  onPlayTrack,
  onRemoveQueued,
  onReorderQueue,
  onClearQueue,
}: QueueSheetProps) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [dragDeltaY, setDragDeltaY] = useState(0);
  const startYRef = useRef(0);

  const finishDrag = () => {
    if (dragIdx !== null && hoverIdx !== null && dragIdx !== hoverIdx) {
      onReorderQueue(dragIdx, hoverIdx);
    }
    setDragIdx(null);
    setHoverIdx(null);
    setDragDeltaY(0);
  };

  const getRowTransform = (idx: number): string => {
    if (dragIdx === null || hoverIdx === null) return 'translate3d(0, 0, 0)';
    if (idx === dragIdx) {
      return `translate3d(0, ${dragDeltaY}px, 0) scale(1.02)`;
    }
    if (dragIdx < hoverIdx && idx > dragIdx && idx <= hoverIdx) {
      return `translate3d(0, -${ROW_HEIGHT}px, 0)`;
    }
    if (dragIdx > hoverIdx && idx >= hoverIdx && idx < dragIdx) {
      return `translate3d(0, ${ROW_HEIGHT}px, 0)`;
    }
    return 'translate3d(0, 0, 0)';
  };

  return (
    <ActionBottomSheet
      open={open}
      title="Queue"
      subtitle={
        upNextTracks.length === 0
          ? 'No songs queued up next'
          : `${upNextTracks.length} up next · drag handles to reorder`
      }
      onClose={onClose}
    >
      <div className="space-y-3 px-2 pb-3 pt-1">
        {currentTrack && (
          <div>
            <p className="px-2 pb-1.5 text-[12px] font-medium text-[#8E8E98]">Now playing</p>
            <div className="flex items-center gap-3 rounded-2xl bg-white/[0.06] px-2.5 py-2">
              <ArtworkStage
                artworkUrl={currentTrack.artworkUrl}
                artworkScale={currentTrack.artworkScale}
                alt={currentTrack.title}
                title={currentTrack.title}
                accentHex={accent.hex}
                roundedClass="rounded-[12px]"
                className="h-11 w-11 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p
                  className="truncate font-display text-[14.5px] font-semibold"
                  style={{ color: accent.hex }}
                >
                  {showRaw ? currentTrack.fileName : currentTrack.title}
                </p>
                <p className="truncate text-[12.5px] text-[#9A9AA3]">{currentTrack.artist}</p>
              </div>
              <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-[#7C7C85]">
                {formatTime(currentTrack.duration)}
              </span>
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between px-2 pb-1.5">
            <p className="text-[12px] font-medium text-[#8E8E98]">Up next</p>
            {upNextTracks.length > 0 && (
              <button
                type="button"
                onClick={onClearQueue}
                className="coda-press flex items-center gap-1 rounded-full px-2 py-1 text-[12px] text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                <IconTrash size={14} />
                <span>Clear</span>
              </button>
            )}
          </div>

          {upNextTracks.length === 0 ? (
            <p className="px-2 py-6 text-center text-[13.5px] text-[#787882]">
              Swipe any song right or use its menu to queue.
            </p>
          ) : (
            <ul className="relative space-y-0.5 select-none">
              {upNextTracks.map((t, idx) => {
                const isDragging = dragIdx === idx;
                return (
                  <li
                    key={`${t.id}-${idx}`}
                    style={{
                      transform: getRowTransform(idx),
                      transition: isDragging
                        ? 'none'
                        : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                      zIndex: isDragging ? 30 : 1,
                    }}
                    className={`relative flex items-center gap-1 rounded-2xl ${
                      isDragging ? 'bg-white/[0.12] shadow-xl backdrop-blur-md' : ''
                    }`}
                  >
                    <button
                      type="button"
                      aria-label={`Drag to reorder ${t.title}`}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        startYRef.current = e.clientY;
                        setDragIdx(idx);
                        setHoverIdx(idx);
                        setDragDeltaY(0);
                      }}
                      onPointerMove={(e) => {
                        if (dragIdx !== idx) return;
                        const dy = e.clientY - startYRef.current;
                        setDragDeltaY(dy);
                        const offsetSteps = Math.round(dy / ROW_HEIGHT);
                        const nextIdx = Math.max(
                          0,
                          Math.min(upNextTracks.length - 1, idx + offsetSteps)
                        );
                        setHoverIdx(nextIdx);
                      }}
                      onPointerUp={(e) => {
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                        finishDrag();
                      }}
                      onPointerCancel={finishDrag}
                      className="flex h-12 w-8 shrink-0 cursor-grab touch-none items-center justify-center text-[#787882] hover:text-zinc-200 active:cursor-grabbing"
                    >
                      <IconGrip size={18} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onPlayTrack(t);
                        onClose();
                      }}
                      className="coda-press flex min-w-0 flex-1 items-center gap-3 rounded-xl px-1.5 py-2 text-left hover:bg-white/[0.05] cursor-pointer"
                    >
                      <ArtworkStage
                        artworkUrl={t.artworkUrl}
                        artworkScale={t.artworkScale}
                        alt={t.title}
                        title={t.title}
                        accentHex={t.fallbackAccent}
                        roundedClass="rounded-[10px]"
                        className="h-10 w-10 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-[#ECECEF]">
                          {showRaw ? t.fileName : t.title}
                        </p>
                        <p className="truncate text-[12px] text-[#9A9AA3]">{t.artist}</p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#787882]">
                        {formatTime(t.duration)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemoveQueued(idx)}
                      aria-label={`Remove ${t.title} from queue`}
                      className="coda-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#7C7C85] hover:bg-white/[0.08] hover:text-white cursor-pointer"
                    >
                      <IconClose size={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </ActionBottomSheet>
  );
}

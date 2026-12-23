import { useEffect, useState } from 'react';
import type { Track, TrackEdit } from '../types/audio';
import { IconArtwork, IconClose, IconUndo } from './Icons';

interface EditSongSheetProps {
  open: boolean;
  track: Track | null;
  existingEdit: TrackEdit | undefined;
  onClose: () => void;
  onSave: (trackId: string, edit: Omit<TrackEdit, 'trackId' | 'updatedAt'>) => void;
  onRestoreOriginal: (trackId: string) => void;
}

export function EditSongSheet({
  open,
  track,
  existingEdit,
  onClose,
  onSave,
  onRestoreOriginal,
}: EditSongSheetProps) {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [artworkUrl, setArtworkUrl] = useState<string | null>(null);
  const [artChanged, setArtChanged] = useState(false);

  useEffect(() => {
    if (!track || !open) return;
    setTitle(existingEdit?.title ?? track.title);
    setArtist(existingEdit?.artist ?? track.artist);
    setAlbum(existingEdit?.album ?? track.album);
    setArtworkUrl(existingEdit?.artworkUrl !== undefined ? existingEdit.artworkUrl : track.artworkUrl);
    setArtChanged(false);
  }, [track, existingEdit, open]);

  if (!open || !track) return null;

  const handlePickImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setArtworkUrl(reader.result);
        setArtChanged(true);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    onSave(track.id, {
      title: title.trim() || track.title,
      artist: artist.trim() || track.artist,
      album: album.trim() || track.album,
      artworkUrl: artChanged ? artworkUrl : existingEdit?.artworkUrl,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/65 backdrop-blur-md"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit song info"
        className="coda-glass relative z-10 flex w-full max-w-md flex-col overflow-hidden rounded-t-[32px] shadow-2xl sm:rounded-[32px]"
        style={{ animation: 'sheet-in 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-white/15" />
        </div>

        <div className="flex items-center justify-between px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-white">Edit song</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="coda-press flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] hover:text-white"
          >
            <IconClose size={18} />
          </button>
        </div>

        <div className="space-y-4 px-6 pb-6 pb-safe">
          <div className="flex items-center gap-4">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-white/[0.06] ring-1 ring-white/10">
              {artworkUrl ? (
                <img
                  src={artworkUrl}
                  alt={title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-zinc-500">
                  <IconArtwork size={28} />
                </div>
              )}
            </div>
            <div className="flex flex-1 flex-col gap-2">
              <label className="coda-press inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-white/[0.09] px-4 py-2 text-[13px] font-medium text-white hover:bg-white/[0.15]">
                <IconArtwork size={16} />
                Choose from gallery
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePickImage(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <p className="text-[11px] text-zinc-500">
                Saved inside the app. Your file is never modified.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium text-zinc-400">Title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 text-[14px] text-white outline-none transition-colors focus:border-[var(--accent)]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium text-zinc-400">Artist</span>
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                className="w-full rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 text-[14px] text-white outline-none transition-colors focus:border-[var(--accent)]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium text-zinc-400">Album</span>
              <input
                type="text"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                className="w-full rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 text-[14px] text-white outline-none transition-colors focus:border-[var(--accent)]"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                onRestoreOriginal(track.id);
                onClose();
              }}
              className="coda-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-[13px] font-medium text-zinc-300 hover:bg-white/[0.07] hover:text-white"
            >
              <IconUndo size={15} />
              Restore original
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="coda-press rounded-full bg-[var(--accent)] px-6 py-2.5 text-[13px] font-semibold text-[#111316]"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

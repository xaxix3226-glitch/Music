// Keeps songs you add (and trimmed copies) on the device, so they survive a restart.
import type { Track } from '../types/audio';

interface StoredSong {
  track: Track;
  audio: Blob;
  art: Blob | null;
}

const STORE = 'songs';
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  dbPromise ??= new Promise((resolve) => {
    const req = indexedDB.open('coda_files', 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return openDb().then(
    (db) =>
      new Promise((resolve) => {
        if (!db) return resolve(null);
        try {
          const tx = db.transaction(STORE, mode);
          const req = work(tx.objectStore(STORE));
          tx.oncomplete = () => resolve(req.result);
          tx.onerror = tx.onabort = () => resolve(null);
        } catch {
          resolve(null);
        }
      })
  );
}

const savedIds = new Set<string>();

export async function loadStoredSongs(): Promise<Track[]> {
  const rows = ((await run<StoredSong[]>('readonly', (s) => s.getAll())) ?? []) as StoredSong[];
  return rows.map(({ track, audio, art }) => {
    savedIds.add(track.id);
    const artworkUrl = art ? URL.createObjectURL(art) : track.artworkUrl;
    return { ...track, audioUrl: URL.createObjectURL(audio), artworkUrl };
  });
}

let queue: Promise<void> = Promise.resolve();
let storageWarned = false;

/** Makes the stored songs match the library. onFull runs once if the device is out of space. */
export function syncStoredSongs(tracks: Track[], onFull: () => void): void {
  queue = queue.then(async () => {
    const wanted = new Map(
      tracks.filter((t) => t.source === 'library' && t.audioUrl.startsWith('blob:')).map((t) => [t.id, t])
    );
    for (const id of [...savedIds]) {
      if (wanted.has(id)) continue;
      await run('readwrite', (s) => s.delete(id));
      savedIds.delete(id);
    }
    for (const [id, track] of wanted) {
      if (savedIds.has(id)) continue;
      try {
        const audio = await (await fetch(track.audioUrl)).blob();
        const art = track.artworkUrl?.startsWith('blob:') ? await (await fetch(track.artworkUrl)).blob() : null;
        const ok = await run('readwrite', (s) => s.put({ track, audio, art } satisfies StoredSong, id));
        if (ok !== null) savedIds.add(id);
        else if (!storageWarned) {
          storageWarned = true;
          onFull();
        }
      } catch {
        // The song was removed while it was being saved.
      }
    }
  });
}

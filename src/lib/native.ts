// Bridge to the Android shell (android/). Every helper also works in a normal browser.
export interface NativeSong {
  id: string;
  fileName: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  size: number;
  addedMs: number;
  modifiedMs: number;
  year: number;
  folder: string;
  hasArt: boolean;
}

interface CodaNativeBridge {
  listSongs(): string;
  hasLibraryAccess(): boolean;
  requestLibraryAccess(): void;
  updatePlayback(json: string): void;
  saveFile(name: string, mimeType: string, base64: string): boolean;
  shareFile(name: string, mimeType: string, base64: string): void;
  shareText(text: string): void;
}

declare global {
  interface Window {
    CodaNative?: CodaNativeBridge;
    /** Called by Android for notification, headset events. */
    __codaMedia?: (action: string, value?: number) => void;
    __codaHeadsetPress?: (taps: 2 | 3) => void;
    __codaLibraryChanged?: () => void;
    /** Returns true when the app handled the Back button itself. */
    __codaBack?: () => boolean;
  }
}

export const native = (): CodaNativeBridge | undefined =>
  typeof window === 'undefined' ? undefined : window.CodaNative;

export function listNativeSongs(): NativeSong[] {
  try {
    return JSON.parse(native()?.listSongs() || '[]') as NativeSong[];
  } catch {
    return [];
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

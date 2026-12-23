import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { IconCheck, IconClose, IconCopy, IconDownload } from './Icons';
import { ANDROID_SOURCE_FILES } from '../data/androidSource';
import type { AccentPalette } from '../types/audio';

interface AndroidSourceModalProps {
  open: boolean;
  accent: AccentPalette;
  onClose: () => void;
}

export function AndroidSourceModal({ open, accent, onClose }: AndroidSourceModalProps) {
  const [activePath, setActivePath] = useState(ANDROID_SOURCE_FILES[0].path);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeFile =
    ANDROID_SOURCE_FILES.find((f) => f.path === activePath) ?? ANDROID_SOURCE_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure in restricted iframe contexts
    }
  };

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      const zip = new JSZip();
      for (const file of ANDROID_SOURCE_FILES) {
        zip.file(file.path, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'coda-android-media3.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Android Kotlin source project"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[28px] bg-[#141417] shadow-[0_32px_90px_rgba(0,0,0,0.85)] ring-1 ring-white/[0.08] sm:h-[82vh] sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.07] px-6 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-[17px] font-semibold text-[#F4F4F6]">
              Android Kotlin &amp; Media3 Project
            </h2>
            <p className="mt-0.5 truncate text-[12px] text-[#8E8E98]">
              Jetpack Compose · ExoPlayer · MediaSessionService · {ANDROID_SOURCE_FILES.length} files
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={downloading}
              className="coda-press flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium disabled:opacity-60 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: accent.hex,
                color: accent.inkHex,
              }}
            >
              <IconDownload size={16} />
              <span>{downloading ? 'Preparing...' : 'Download zip'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="coda-press flex h-10 w-10 items-center justify-center rounded-full text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white cursor-pointer"
              aria-label="Close source viewer"
            >
              <IconClose size={20} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* File list */}
          <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/[0.06] p-3 md:w-60 md:flex-col md:overflow-x-visible md:overflow-y-auto md:border-b-0 md:border-r">
            {ANDROID_SOURCE_FILES.map((file) => {
              const active = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setActivePath(file.path)}
                  className={`shrink-0 rounded-xl px-3 py-2 text-left text-[13px] transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white/[0.1] font-medium text-white'
                      : 'text-[#A1A1AA] hover:bg-white/[0.05] hover:text-[#E4E4E7]'
                  }`}
                >
                  {file.label}
                </button>
              );
            })}
          </div>

          {/* Code view */}
          <div className="flex min-h-0 flex-1 flex-col bg-[#0f0f12]">
            <div className="flex items-center justify-between border-b border-white/[0.05] px-5 py-2.5">
              <span className="truncate font-mono text-[12px] text-[#8E8E98]">
                {activeFile.path}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="coda-press flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-[#D4D4D8] hover:bg-white/[0.08] cursor-pointer whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <IconCheck size={14} style={{ color: accent.hex }} />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <IconCopy size={14} />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <pre className="min-h-0 flex-1 overflow-auto p-5 font-mono text-[12.5px] leading-[1.6] text-[#D8D8DF]">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

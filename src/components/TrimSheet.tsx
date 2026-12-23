import { useEffect, useRef, useState } from 'react';
import type { AccentPalette, Track } from '../types/audio';
import { IconClose, IconMinus, IconPause, IconPlay, IconPlus } from './Icons';

interface TrimSheetProps {
  open: boolean;
  track: Track | null;
  accent: AccentPalette;
  onClose: () => void;
  onSaveCopy: (original: Track, trimmedUrl: string, newDurationSec: number, newSizeBytes: number) => void;
}

function formatExactTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
}

function parseExactTime(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes(':')) {
    const parts = trimmed.split(':').map((p) => Number(p));
    if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
    return parts[0] * 60 + parts[1];
  }
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function encodeWavSlice(buffer: AudioBuffer, startSec: number, endSec: number): Blob {
  const sr = buffer.sampleRate;
  const startSample = Math.max(0, Math.min(buffer.length - 1, Math.floor(startSec * sr)));
  const endSample = Math.max(startSample + 1, Math.min(buffer.length, Math.floor(endSec * sr)));
  const frameCount = endSample - startSample;
  const numCh = Math.min(2, buffer.numberOfChannels);
  const byteLength = 44 + frameCount * numCh * 2;
  const out = new ArrayBuffer(byteLength);
  const view = new DataView(out);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + frameCount * numCh * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, frameCount * numCh * 2, true);

  const channels = Array.from({ length: numCh }, (_, c) => buffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    for (let c = 0; c < numCh; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][startSample + i] || 0));
      view.setInt16(offset, Math.round(sample * 32767), true);
      offset += 2;
    }
  }
  return new Blob([out], { type: 'audio/wav' });
}

export function TrimSheet({ open, track, accent, onClose, onSaveCopy }: TrimSheetProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [startInput, setStartInput] = useState('0:00.0');
  const [endInput, setEndInput] = useState('0:00.0');
  const [zoom, setZoom] = useState(1);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [isPreviewing, setIsPreviewing] = useState(false);

  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const previewSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<'start' | 'end' | null>(null);

  const stopPreview = () => {
    if (previewTimerRef.current) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    try {
      previewSrcRef.current?.stop();
    } catch {
      // ignore
    }
    previewSrcRef.current = null;
    setIsPreviewing(false);
  };

  useEffect(() => {
    if (!open || !track) {
      stopPreview();
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setPeaks([]);
    setZoom(1);

    (async () => {
      try {
        const res = await fetch(track.audioUrl);
        if (!res.ok) throw new Error('Could not read audio data.');
        const ab = await res.arrayBuffer();
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) throw new Error('This browser does not support audio trimming.');
        const ctx = audioCtxRef.current ?? new AudioCtx();
        audioCtxRef.current = ctx;
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        if (cancelled) return;

        audioBufferRef.current = decoded;
        const dur = Math.max(0.2, decoded.duration);
        setDurationSec(dur);
        setStartSec(0);
        setEndSec(dur);
        setStartInput(formatExactTime(0));
        setEndInput(formatExactTime(dur));

        const ch = decoded.getChannelData(0);
        const buckets = 360;
        const step = Math.max(1, Math.floor(ch.length / buckets));
        const nextPeaks: number[] = [];
        for (let i = 0; i < buckets; i++) {
          let max = 0;
          const base = i * step;
          for (let j = 0; j < step && base + j < ch.length; j += Math.max(1, Math.floor(step / 12))) {
            const v = Math.abs(ch[base + j]);
            if (v > max) max = v;
          }
          nextPeaks.push(Math.min(1, max));
        }
        setPeaks(nextPeaks);
      } catch {
        if (!cancelled) {
          setErrorMsg(
            `This audio format (${track.formatLabel}) cannot be trimmed directly in the browser. Original file is untouched.`
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      stopPreview();
    };
  }, [open, track]);

  // Draw waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0 || durationSec <= 0) return;
    const width = Math.max(320, Math.round(360 * zoom));
    const height = 128;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const startX = (startSec / durationSec) * width;
    const endX = (endSec / durationSec) * width;

    // Selected region wash
    ctx.fillStyle = `${accent.hex}24`;
    ctx.fillRect(startX, 0, Math.max(2, endX - startX), height);

    const barW = Math.max(1.5, width / peaks.length);
    for (let i = 0; i < peaks.length; i++) {
      const x = (i / peaks.length) * width;
      const inRange = x >= startX && x <= endX;
      const amp = Math.max(0.06, peaks[i]) * (height * 0.42);
      ctx.fillStyle = inRange ? accent.hex : 'rgba(255,255,255,0.22)';
      ctx.fillRect(x, height / 2 - amp, Math.max(1, barW - 1), amp * 2);
    }

    // Start & end handles
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.max(0, startX - 1.5), 0, 3, height);
    ctx.fillRect(Math.min(width - 3, endX - 1.5), 0, 3, height);
    ctx.beginPath();
    ctx.arc(Math.max(6, Math.min(width - 6, startX)), 14, 7, 0, Math.PI * 2);
    ctx.fillStyle = accent.hex;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(Math.max(6, Math.min(width - 6, endX)), height - 14, 7, 0, Math.PI * 2);
    ctx.fillStyle = accent.hex;
    ctx.fill();
  }, [peaks, startSec, endSec, durationSec, zoom, accent.hex]);

  if (!open || !track) return null;

  // Set start; if it passes end, move end along
  const applyStart = (next: number) => {
    const clamped = Math.max(0, Math.min(durationSec, next));
    setStartSec(clamped);
    setStartInput(formatExactTime(clamped));
    if (clamped >= endSec) {
      const pushedEnd = Math.min(durationSec, clamped + 0.1);
      setEndSec(pushedEnd);
      setEndInput(formatExactTime(pushedEnd));
    }
  };

  // Set end; if it passes start, move start along
  const applyEnd = (next: number) => {
    const clamped = Math.max(0, Math.min(durationSec, next));
    setEndSec(clamped);
    setEndInput(formatExactTime(clamped));
    if (clamped <= startSec) {
      const pushedStart = Math.max(0, clamped - 0.1);
      setStartSec(pushedStart);
      setStartInput(formatExactTime(pushedStart));
    }
  };

  const clientXToSec = (clientX: number): number => {
    const canvas = canvasRef.current;
    if (!canvas || durationSec <= 0) return 0;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return ratio * durationSec;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (durationSec <= 0) return;
    const sec = clientXToSec(e.clientX);
    const distStart = Math.abs(sec - startSec);
    const distEnd = Math.abs(sec - endSec);
    draggingRef.current = distStart <= distEnd ? 'start' : 'end';
    e.currentTarget.setPointerCapture(e.pointerId);
    if (draggingRef.current === 'start') applyStart(sec);
    else applyEnd(sec);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    const sec = clientXToSec(e.clientX);
    if (draggingRef.current === 'start') applyStart(sec);
    else applyEnd(sec);
  };

  const onPointerUp = () => {
    draggingRef.current = null;
  };

  const togglePreview = () => {
    if (isPreviewing) {
      stopPreview();
      return;
    }
    const buf = audioBufferRef.current;
    const ctx = audioCtxRef.current;
    if (!buf || !ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const len = Math.max(0.1, endSec - startSec);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0, startSec, len);
    previewSrcRef.current = src;
    setIsPreviewing(true);
    previewTimerRef.current = window.setTimeout(() => stopPreview(), len * 1000 + 60);
  };

  const handleSave = () => {
    const buf = audioBufferRef.current;
    if (!buf || endSec - startSec < 0.1) return;
    stopPreview();
    const blob = encodeWavSlice(buf, startSec, endSec);
    const url = URL.createObjectURL(blob);
    onSaveCopy(track, url, Math.max(0.1, endSec - startSec), blob.size);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-md" onClick={() => { stopPreview(); onClose(); }} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Trim audio"
        className="coda-glass relative z-10 w-full max-w-md overflow-hidden rounded-t-[32px] p-5 pb-7 shadow-2xl sm:rounded-[32px]"
        style={{ animation: 'sheet-in 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-semibold text-white">Trim song</h2>
            <p className="truncate text-[12.5px] text-zinc-400">
              {track.title} · keeps original
            </p>
          </div>
          <button
            type="button"
            onClick={() => { stopPreview(); onClose(); }}
            aria-label="Close trim"
            className="coda-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] hover:text-white cursor-pointer"
          >
            <IconClose size={18} />
          </button>
        </div>

        {loading && (
          <p className="py-12 text-center text-[13.5px] text-zinc-400">Reading waveform…</p>
        )}

        {!loading && errorMsg && (
          <div className="coda-glass-soft rounded-[22px] p-4 text-[13.5px] leading-relaxed text-zinc-300">
            {errorMsg}
          </div>
        )}

        {!loading && !errorMsg && peaks.length > 0 && (
          <div className="space-y-4">
            {/* Zoom controls */}
            <div className="flex items-center justify-between text-[12px] text-zinc-400">
              <span>Drag handles to trim</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                  aria-label="Zoom out waveform"
                  className="coda-press flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-zinc-200 hover:bg-white/[0.14] cursor-pointer"
                >
                  <IconMinus size={14} />
                </button>
                <span className="w-10 text-center font-mono tabular-nums">{zoom.toFixed(1)}×</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(6, Number((z + 0.5).toFixed(1))))}
                  aria-label="Zoom in waveform"
                  className="coda-press flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-zinc-200 hover:bg-white/[0.14] cursor-pointer"
                >
                  <IconPlus size={14} />
                </button>
              </div>
            </div>

            {/* Scrollable zoomable waveform */}
            <div
              ref={scrollWrapRef}
              className="overflow-x-auto rounded-[22px] border border-white/[0.08] bg-black/30 p-2"
            >
              <canvas
                ref={canvasRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                className="block touch-none cursor-ew-resize rounded-xl"
              />
            </div>

            {/* Exact time fields */}
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="px-1 text-[11.5px] text-zinc-400">Start</span>
                <input
                  type="text"
                  value={startInput}
                  onChange={(e) => setStartInput(e.target.value)}
                  onBlur={() => {
                    const p = parseExactTime(startInput);
                    if (p !== null) applyStart(p);
                    else setStartInput(formatExactTime(startSec));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const p = parseExactTime(startInput);
                      if (p !== null) applyStart(p);
                    }
                  }}
                  className="w-full rounded-full bg-white/[0.07] px-3.5 py-2 font-mono text-[13px] text-white outline-none focus:bg-white/[0.12] tabular-nums"
                />
              </label>

              <label className="space-y-1">
                <span className="px-1 text-[11.5px] text-zinc-400">End</span>
                <input
                  type="text"
                  value={endInput}
                  onChange={(e) => setEndInput(e.target.value)}
                  onBlur={() => {
                    const p = parseExactTime(endInput);
                    if (p !== null) applyEnd(p);
                    else setEndInput(formatExactTime(endSec));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const p = parseExactTime(endInput);
                      if (p !== null) applyEnd(p);
                    }
                  }}
                  className="w-full rounded-full bg-white/[0.07] px-3.5 py-2 font-mono text-[13px] text-white outline-none focus:bg-white/[0.12] tabular-nums"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={togglePreview}
                className="coda-press flex h-11 items-center gap-2 rounded-full bg-white/[0.08] px-5 text-[13.5px] font-medium text-white hover:bg-white/[0.14] cursor-pointer"
              >
                {isPreviewing ? <IconPause size={16} /> : <IconPlay size={16} />}
                <span>{isPreviewing ? 'Stop' : 'Preview'}</span>
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={endSec - startSec < 0.1}
                className="coda-press h-11 flex-1 rounded-full px-5 text-[13.5px] font-semibold disabled:opacity-40 cursor-pointer"
                style={{ backgroundColor: accent.hex, color: accent.inkHex }}
              >
                Save new copy ({formatExactTime(endSec - startSec)})
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

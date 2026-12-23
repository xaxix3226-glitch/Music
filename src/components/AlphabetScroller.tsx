import { useCallback, useEffect, useRef, useState } from 'react';

interface AlphabetScrollerProps {
  visible: boolean;
  letters: string[];
  isScrolling: boolean;
  onSelectLetter: (letter: string) => void;
}

/**
 * Thin right-edge A-Z handle visible only while scrolling or dragging.
 * Shows a large round glassy letter bubble during drag and fades out 1s after idle.
 */
export function AlphabetScroller({
  visible,
  letters,
  isScrolling,
  onSelectLetter,
}: AlphabetScrollerProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const [shown, setShown] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const [handlePct, setHandlePct] = useState(0);

  const scheduleHide = useCallback(() => {
    if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    fadeTimerRef.current = window.setTimeout(() => {
      setShown(false);
      setActiveLetter(null);
    }, 1000);
  }, []);

  useEffect(() => {
    if (!visible) {
      setShown(false);
      return;
    }
    if (isScrolling) {
      setShown(true);
      if (!dragging) scheduleHide();
    }
  }, [visible, isScrolling, dragging, scheduleHide]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    };
  }, []);

  if (!visible || letters.length === 0) return null;

  const pickAtY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    setHandlePct(ratio * 100);
    const idx = Math.min(letters.length - 1, Math.floor(ratio * letters.length));
    const letter = letters[idx];
    if (letter && letter !== activeLetter) {
      setActiveLetter(letter);
      onSelectLetter(letter);
    }
  };

  return (
    <>
      <div
        ref={trackRef}
        role="slider"
        aria-label="Jump by letter"
        aria-valuetext={activeLetter ?? undefined}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
          setDragging(true);
          setShown(true);
          pickAtY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          pickAtY(e.clientY);
        }}
        onPointerUp={() => {
          setDragging(false);
          scheduleHide();
        }}
        onPointerCancel={() => {
          setDragging(false);
          scheduleHide();
        }}
        className={`fixed top-36 right-1.5 bottom-28 z-30 flex w-7 cursor-grab touch-none items-start justify-center transition-opacity duration-300 ${
          shown || dragging ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div
          style={{ top: `${handlePct}%`, transform: 'translateY(-50%)' }}
          className={`absolute right-0.5 rounded-full bg-[var(--accent)] transition-[width,height] duration-200 ${
            dragging ? 'h-12 w-2 shadow-lg' : 'h-10 w-1.5 opacity-80'
          }`}
        />
      </div>

      {/* Large round letter bubble */}
      <div
        className={`coda-glass pointer-events-none fixed top-1/2 left-1/2 z-40 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-2xl transition-all duration-200 ${
          dragging && activeLetter
            ? 'scale-100 opacity-100'
            : 'scale-90 opacity-0'
        }`}
      >
        <span className="font-display text-4xl font-semibold text-white">
          {activeLetter}
        </span>
      </div>
    </>
  );
}

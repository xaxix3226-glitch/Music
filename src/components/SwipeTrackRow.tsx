import { useRef, useState, type ReactNode } from 'react';
import { IconAddQueue } from './Icons';

interface SwipeTrackRowProps {
  children: ReactNode;
  onSwipeQueue: () => void;
  disabled?: boolean;
}

/**
 * Swipe-right wrapper: reveals a glassy queue icon behind the row.
 * Crossing 1/3 of the row width adds the track to the end of the queue and springs back.
 */
export function SwipeTrackRow({
  children,
  onSwipeQueue,
  disabled = false,
}: SwipeTrackRowProps) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const activeRef = useRef(false);
  const [offsetX, setOffsetX] = useState(0);
  const [thresholdReached, setThresholdReached] = useState(false);

  const reset = () => {
    startXRef.current = null;
    startYRef.current = null;
    activeRef.current = false;
    setOffsetX(0);
    setThresholdReached(false);
  };

  return (
    <div
      ref={rowRef}
      className="relative overflow-hidden rounded-2xl"
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return;
        // Leave left screen edge open for system back gesture / tab swipe
        if (e.clientX < 28) return;
        startXRef.current = e.clientX;
        startYRef.current = e.clientY;
        activeRef.current = false;
      }}
      onPointerMove={(e) => {
        if (disabled || startXRef.current === null || startYRef.current === null) return;
        const dx = e.clientX - startXRef.current;
        const dy = e.clientY - startYRef.current;

        if (!activeRef.current) {
          if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
            reset();
            return;
          }
          // Left swipe belongs to tab navigation, never to queue
          if (dx < -10) {
            reset();
            return;
          }
          if (dx > 14 && dx > Math.abs(dy) * 1.4) {
            activeRef.current = true;
            e.stopPropagation();
          } else {
            return;
          }
        }

        e.stopPropagation();
        const width = rowRef.current?.clientWidth ?? 320;
        const clamped = Math.max(0, Math.min(dx, width * 0.48));
        setOffsetX(clamped);
        setThresholdReached(clamped >= width / 3);
      }}
      onPointerUp={(e) => {
        if (activeRef.current) {
          e.stopPropagation();
          if (thresholdReached) onSwipeQueue();
        }
        reset();
      }}
      onPointerCancel={reset}
      onPointerLeave={() => {
        if (activeRef.current) {
          if (thresholdReached) onSwipeQueue();
          reset();
        }
      }}
    >
      {/* Queue reveal rail */}
      <div
        className={`pointer-events-none absolute inset-y-0 left-0 flex items-center pl-5 transition-opacity duration-150 ${
          offsetX > 6 ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-200 ${
            thresholdReached
              ? 'scale-110 bg-[var(--accent)] text-[#111316]'
              : 'bg-white/[0.1] text-zinc-200'
          }`}
        >
          <IconAddQueue size={18} />
        </div>
      </div>

      {/* Sliding track content */}
      <div
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: activeRef.current
            ? 'none'
            : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative z-10 bg-[#111113]"
      >
        {children}
      </div>
    </div>
  );
}

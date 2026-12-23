interface PlayPauseIconProps {
  isPlaying: boolean;
  className?: string;
}

/**
 * Animated rounded play/pause morphing glyph using GPU-composited opacity & transform.
 * Matches the unified rounded icon set geometry (filled exclusively for play & pause).
 */
export function PlayPauseIcon({ isPlaying, className = 'h-6 w-6' }: PlayPauseIconProps) {
  return (
    <span className={`relative inline-flex items-center justify-center ${className}`} aria-hidden="true">
      {/* Filled rounded play triangle */}
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="absolute inset-0 h-full w-full"
        style={{
          opacity: isPlaying ? 0 : 1,
          transform: isPlaying ? 'scale(0.5) rotate(24deg)' : 'scale(1) translateX(1px)',
          transition:
            'transform 230ms cubic-bezier(0.34, 1.4, 0.64, 1), opacity 170ms ease-out',
        }}
      >
        <path d="M7.2 5.1c0-.9.98-1.46 1.75-.98l10.5 6.9a1.15 1.15 0 0 1 0 1.96l-10.5 6.9c-.77.48-1.75-.08-1.75-.98V5.1z" />
      </svg>

      {/* Filled rounded pause bars */}
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="absolute inset-0 h-full w-full"
        style={{
          opacity: isPlaying ? 1 : 0,
          transform: isPlaying ? 'scale(1) rotate(0deg)' : 'scale(0.5) rotate(-24deg)',
          transition:
            'transform 230ms cubic-bezier(0.34, 1.4, 0.64, 1), opacity 170ms ease-out',
        }}
      >
        <rect x="6.2" y="4.5" width="4.4" height="15" rx="2" />
        <rect x="13.4" y="4.5" width="4.4" height="15" rx="2" />
      </svg>
    </span>
  );
}

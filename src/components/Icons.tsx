import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & {
  filled?: boolean;
  size?: number;
};

/**
 * Single matching rounded icon set with uniform line weight (1.9) and size (22px default).
 * Filled rendering is reserved exclusively for play, pause, and active states.
 */
function Base({
  size = 24,
  filled = false,
  className = '',
  children,
  viewBox = '0 0 24 24',
  ...rest
}: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16.2 16.2L20 20" />
    </Base>
  );
}

export function IconMore(props: IconProps) {
  return (
    <Base {...props} filled={false}>
      <circle cx="5.5" cy="12" r="1.25" fill="currentColor" />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" />
      <circle cx="18.5" cy="12" r="1.25" fill="currentColor" />
    </Base>
  );
}

export function IconMoreVertical(props: IconProps) {
  return (
    <Base {...props} filled={false}>
      <circle cx="12" cy="5.5" r="1.25" fill="currentColor" />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" />
      <circle cx="12" cy="18.5" r="1.25" fill="currentColor" />
    </Base>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M6.5 9.5L12 15l5.5-5.5" />
    </Base>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M9.5 6.5L15 12l-5.5 5.5" />
    </Base>
  );
}

export function IconArrowLeft(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M19 12H5.5" />
      <path d="M11 6.5L5.5 12 11 17.5" />
    </Base>
  );
}

export function IconClose(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M6.5 6.5l11 11" />
      <path d="M17.5 6.5l-11 11" />
    </Base>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M5.5 12.5l4.2 4.2L18.5 7.5" />
    </Base>
  );
}

export function IconPlus(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M12 5.5v13" />
      <path d="M5.5 12h13" />
    </Base>
  );
}

export function IconMinus(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M5.5 12h13" />
    </Base>
  );
}

export function IconHeart({ filled, ...props }: IconProps) {
  return (
    <Base {...props} filled={filled}>
      <path d="M12 19.6s-6.8-4.3-8.4-8.2C2.3 8.1 4.2 5 7.5 5c1.9 0 3.4 1.1 4.5 2.6C13.1 6.1 14.6 5 16.5 5c3.3 0 5.2 3.1 3.9 6.4-1.6 3.9-8.4 8.2-8.4 8.2z" />
    </Base>
  );
}

export function IconPlay(props: IconProps) {
  return (
    <Base {...props} filled stroke="none">
      <path d="M7.2 5.1c0-.9.98-1.46 1.75-.98l10.5 6.9a1.15 1.15 0 0 1 0 1.96l-10.5 6.9c-.77.48-1.75-.08-1.75-.98V5.1z" />
    </Base>
  );
}

export function IconPause(props: IconProps) {
  return (
    <Base {...props} filled stroke="none">
      <rect x="6.2" y="4.5" width="4.4" height="15" rx="2" />
      <rect x="13.4" y="4.5" width="4.4" height="15" rx="2" />
    </Base>
  );
}

export function IconSkipPrev({ filled, ...props }: IconProps) {
  return (
    <Base {...props} filled={filled}>
      <path d="M6.5 6v12" />
      <path d="M17.5 6.6L9.2 12l8.3 5.4V6.6z" />
    </Base>
  );
}

export function IconSkipNext({ filled, ...props }: IconProps) {
  return (
    <Base {...props} filled={filled}>
      <path d="M17.5 6v12" />
      <path d="M6.5 6.6L14.8 12l-8.3 5.4V6.6z" />
    </Base>
  );
}

export function IconShuffle(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M16.5 5h3v3" />
      <path d="M4.5 18.5L19.5 5" />
      <path d="M16.5 19h3v-3" />
      <path d="M13.5 13.5l6 5.5" />
      <path d="M4.5 5.5l5 4.8" />
    </Base>
  );
}

export function IconRepeat({ one = false, ...props }: IconProps & { one?: boolean }) {
  return (
    <Base {...props}>
      <path d="M17 5l2.5 2.5L17 10" />
      <path d="M4.5 11.5v-1a3 3 0 0 1 3-3h12" />
      <path d="M7 19l-2.5-2.5L7 14" />
      <path d="M19.5 12.5v1a3 3 0 0 1-3 3h-12" />
      {one && <path d="M12 10.2v4.1M11 11.2l1-1" strokeWidth={1.8} />}
    </Base>
  );
}

export function IconLyrics(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M5.5 7.5h13" />
      <path d="M5.5 12h9" />
      <path d="M5.5 16.5h6.5" />
      <circle cx="17.5" cy="16.5" r="2" />
    </Base>
  );
}

export function IconQueue(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M5.5 7h13" />
      <path d="M5.5 12h13" />
      <path d="M5.5 17h7.5" />
      <path d="M16.5 15.2l3 1.8-3 1.8v-3.6z" fill="none" />
    </Base>
  );
}

export function IconPlayNext(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M5.5 7.5h9.5" />
      <path d="M5.5 12h9.5" />
      <path d="M5.5 16.5h6.5" />
      <path d="M16 14.5l3 2.5-3 2.5" />
    </Base>
  );
}

export function IconAddQueue(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M5.5 7.5h12" />
      <path d="M5.5 12h8.5" />
      <path d="M5.5 16.5h6.5" />
      <path d="M17 13.5v6" />
      <path d="M14 16.5h6" />
    </Base>
  );
}

export function IconPlaylist(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="4.5" y="5" width="15" height="14" rx="3.2" />
      <path d="M9 10h6" />
      <path d="M9 14h4" />
    </Base>
  );
}

export function IconArtwork(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="4.5" y="4.5" width="15" height="15" rx="3.5" />
      <circle cx="9.2" cy="9.2" r="1.4" />
      <path d="M5 16.5l4.2-4.2a1.5 1.5 0 0 1 2.1 0L19 19" />
    </Base>
  );
}

export function IconShare(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M12 4.5v10" />
      <path d="M8.2 8.2L12 4.5l3.8 3.7" />
      <path d="M5.5 14v3.2a2.3 2.3 0 0 0 2.3 2.3h8.4a2.3 2.3 0 0 0 2.3-2.3V14" />
    </Base>
  );
}

export function IconTrash(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M5.5 7.5h13" />
      <path d="M9.5 7.5V5.8a1.3 1.3 0 0 1 1.3-1.3h2.4a1.3 1.3 0 0 1 1.3 1.3v1.7" />
      <path d="M7.5 7.5l.8 10.2a2 2 0 0 0 2 1.8h3.4a2 2 0 0 0 2-1.8l.8-10.2" />
    </Base>
  );
}

export function IconEdit(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M15.8 5.2l3 3L9.5 17.5H6.5v-3l9.3-9.3z" />
    </Base>
  );
}

export function IconEqualizer(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M6.5 5v14" />
      <path d="M12 5v14" />
      <path d="M17.5 5v14" />
      <circle cx="6.5" cy="14" r="1.9" fill="var(--surface-elevated, #18181d)" />
      <circle cx="12" cy="9" r="1.9" fill="var(--surface-elevated, #18181d)" />
      <circle cx="17.5" cy="15.5" r="1.9" fill="var(--surface-elevated, #18181d)" />
    </Base>
  );
}

export function IconMoon(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M18.5 14.2A6.8 6.8 0 0 1 9.8 5.5a6.8 6.8 0 1 0 8.7 8.7z" />
    </Base>
  );
}

export function IconFolder(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M4.5 8a2.5 2.5 0 0 1 2.5-2.5h3.2l1.8 2h5a2.5 2.5 0 0 1 2.5 2.5v6.5a2.5 2.5 0 0 1-2.5 2.5H7a2.5 2.5 0 0 1-2.5-2.5V8z" />
    </Base>
  );
}

export function IconMusic(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M10 17V6.5l8.5-2v10.5" />
      <circle cx="7.8" cy="17" r="2.2" />
      <circle cx="16.3" cy="15" r="2.2" />
    </Base>
  );
}

export function IconPodcast(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="9" y="4.5" width="6" height="9.5" rx="3" />
      <path d="M6 11a6 6 0 0 0 12 0" />
      <path d="M12 17v2.8" />
    </Base>
  );
}

export function IconInfo(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="12" cy="12" r="7.5" />
      <path d="M12 11.2v4.3" />
      <circle cx="12" cy="8.4" r="0.6" fill="currentColor" stroke="none" />
    </Base>
  );
}

export function IconEye(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M3.5 12s3.3-5.5 8.5-5.5S20.5 12 20.5 12s-3.3 5.5-8.5 5.5S3.5 12 3.5 12z" />
      <circle cx="12" cy="12" r="2.2" />
    </Base>
  );
}

export function IconCode(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M9 8L4.8 12 9 16" />
      <path d="M15 8l4.2 4-4.2 4" />
    </Base>
  );
}

export function IconTimer(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="12" cy="13" r="6.8" />
      <path d="M12 9.5v3.5l2.2 1.6" />
      <path d="M9.5 4h5" />
    </Base>
  );
}

export function IconPaste(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="6" y="6" width="12" height="13.5" rx="2.5" />
      <rect x="9" y="4" width="6" height="3.2" rx="1.2" />
      <path d="M9.5 12h5" />
      <path d="M9.5 15.2h3.5" />
    </Base>
  );
}

export function IconUndo(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M7.5 10H4.5V7" />
      <path d="M5 9.8A7.5 7.5 0 1 1 6.8 16.5" />
    </Base>
  );
}

export function IconBack15(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M7.2 7.5H4.5V4.8" />
      <path d="M5.2 7.5A7.5 7.5 0 1 1 4.8 13.8" />
      <text
        x="12"
        y="15.2"
        textAnchor="middle"
        fontSize="7.4"
        fontWeight="600"
        fill="currentColor"
        stroke="none"
        fontFamily="var(--font-mono)"
      >
        15
      </text>
    </Base>
  );
}

export function IconForward30(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M16.8 7.5h2.7V4.8" />
      <path d="M18.8 7.5A7.5 7.5 0 1 0 19.2 13.8" />
      <text
        x="12"
        y="15.2"
        textAnchor="middle"
        fontSize="7.4"
        fontWeight="600"
        fill="currentColor"
        stroke="none"
        fontFamily="var(--font-mono)"
      >
        30
      </text>
    </Base>
  );
}

export function IconFilter(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M4.5 7h15" />
      <path d="M7.5 12h9" />
      <path d="M10.5 17h3" />
    </Base>
  );
}

export function IconCopy(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="9" y="9" width="10" height="10" rx="2.5" />
      <path d="M15 9V7.5A2.5 2.5 0 0 0 12.5 5h-5A2.5 2.5 0 0 0 5 7.5v5A2.5 2.5 0 0 0 7.5 15H9" />
    </Base>
  );
}

export function IconDownload(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M12 4.5v10.5" />
      <path d="M7.8 11.2L12 15.4l4.2-4.2" />
      <path d="M5.5 17.5v1a1.8 1.8 0 0 0 1.8 1.8h9.4a1.8 1.8 0 0 0 1.8-1.8v-1" />
    </Base>
  );
}

export function IconSort(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M7.5 6.5v11" />
      <path d="M4.8 9.2L7.5 6.5l2.7 2.7" />
      <path d="M16.5 17.5v-11" />
      <path d="M13.8 14.8l2.7 2.7 2.7-2.7" />
    </Base>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </Base>
  );
}

export function IconGrip(props: IconProps) {
  return (
    <Base {...props} filled={false}>
      <circle cx="9.2" cy="7.5" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="7.5" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="9.2" cy="12" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="12" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="9.2" cy="16.5" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="16.5" r="1.05" fill="currentColor" stroke="none" />
    </Base>
  );
}

export function IconDuplicates(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="8.5" y="4.5" width="11" height="12.5" rx="2.8" />
      <path d="M5.5 8.5v8.2A2.8 2.8 0 0 0 8.3 19.5h7.2" />
    </Base>
  );
}

export function IconBackup(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M6.5 18.5h11a4 4 0 0 0 .8-7.92A5.5 5.5 0 0 0 7.6 8.9 3.6 3.6 0 0 0 6.5 18.5z" />
      <path d="M12 11.2v4.3" />
      <path d="M9.8 13.4L12 11.2l2.2 2.2" />
    </Base>
  );
}

export function IconStats(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M6 19.5v-5.5" />
      <path d="M12 19.5V5.5" />
      <path d="M18 19.5v-9.5" />
      <path d="M4.5 19.5h15" />
    </Base>
  );
}

export function IconSpeed(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M5.2 17a7.8 7.8 0 1 1 13.6 0" />
      <path d="M12 13l3.6-3.6" />
      <circle cx="12" cy="13" r="1.2" fill="currentColor" stroke="none" />
    </Base>
  );
}

export function IconPitch(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M4.5 12h3l2.2-5 3.6 10 2.7-7 1.6 2h1.9" />
    </Base>
  );
}

export function IconGem({ filled, ...props }: IconProps) {
  return (
    <Base {...props} filled={filled}>
      <path d="M6.8 5.2h10.4L20.5 9.8 12 19.2 3.5 9.8 6.8 5.2z" />
      <path d="M3.8 9.8h16.4" />
      <path d="M9.4 5.2L12 19.2l2.6-14" />
    </Base>
  );
}

export function IconExternalSearch(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="10.5" cy="10.5" r="5.5" />
      <path d="M14.7 14.7l4.3 4.3" />
    </Base>
  );
}

export function IconScissors(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="6.5" cy="7" r="2.3" />
      <circle cx="6.5" cy="17" r="2.3" />
      <path d="M8.5 8.5L19.5 18" />
      <path d="M8.5 15.5L19.5 6" />
    </Base>
  );
}

export function IconHeadphones(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M4.5 15.5v-3.5a7.5 7.5 0 0 1 15 0v3.5" />
      <rect x="4" y="13.5" width="3.5" height="6" rx="1.6" />
      <rect x="16.5" y="13.5" width="3.5" height="6" rx="1.6" />
    </Base>
  );
}

export function IconHome({ filled, ...props }: IconProps) {
  return (
    <Base {...props} filled={filled}>
      <path d="M4.5 10.6L12 4.5l7.5 6.1v7.6a2.3 2.3 0 0 1-2.3 2.3H6.8a2.3 2.3 0 0 1-2.3-2.3v-7.6z" />
      {!filled && <path d="M9.6 20.5v-5.2a1.4 1.4 0 0 1 1.4-1.4h2a1.4 1.4 0 0 1 1.4 1.4v5.2" />}
      {filled && <rect x="9.6" y="14" width="4.8" height="6.5" rx="1.4" fill="#111113" stroke="none" />}
    </Base>
  );
}

export function IconLibrary({ filled, ...props }: IconProps) {
  return (
    <Base {...props} filled={false}>
      <circle cx="12" cy="12" r="7.5" fill={filled ? 'currentColor' : 'none'} fillOpacity={filled ? 0.2 : 0} />
      <circle cx="12" cy="12" r="2.6" fill={filled ? 'currentColor' : 'none'} />
    </Base>
  );
}

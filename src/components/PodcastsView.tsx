import type { AccentPalette, PlaybackSpeed, Track } from '../types/audio';
import { PLAYBACK_SPEEDS } from '../types/audio';
import { formatTime } from '../lib/metadataCleaner';
import { ArtworkStage } from './ArtworkStage';
import {
  IconBack15,
  IconForward30,
  IconMoreVertical,
  IconPause,
  IconPlay,
  IconPodcast,
} from './Icons';

interface PodcastsViewProps {
  episodes: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  currentTime: number;
  savedPositions: Record<string, number>;
  playbackSpeed: PlaybackSpeed;
  accent: AccentPalette;
  showRaw: boolean;
  onPlayEpisode: (track: Track, resumeSec: number) => void;
  onToggleEpisodePlay?: (track: Track, resumeSec: number) => void;
  onSkipRelative: (deltaSec: number) => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onOpenMenu: (track: Track) => void;
}

function formatTimeLeft(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m left`;
  if (mins >= 1) return `${mins}m ${secs.toString().padStart(2, '0')}s left`;
  return `${secs}s left`;
}

export function PodcastsView({
  episodes,
  currentTrackId,
  isPlaying,
  currentTime,
  savedPositions,
  playbackSpeed,
  accent,
  showRaw,
  onPlayEpisode,
  onToggleEpisodePlay,
  onSkipRelative,
  onChangeSpeed,
  onOpenMenu,
}: PodcastsViewProps) {
  const cycleSpeed = () => {
    const next =
      PLAYBACK_SPEEDS.find((s) => s > playbackSpeed + 0.001) ?? PLAYBACK_SPEEDS[0];
    onChangeSpeed(next);
  };

  if (episodes.length === 0) {
    return (
      <div className="py-20 text-center">
        <IconPodcast size={36} className="mx-auto text-white/25" />
        <p className="mt-3 text-[15px] text-[#A1A1AA]">No podcasts yet</p>
        <p className="mt-1 text-[13px] text-[#787882]">
          Audio files 10 minutes or longer appear here automatically.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1 text-[12.5px] text-[#7E7E87]">
        <span className="tabular-nums">
          {episodes.length} {episodes.length === 1 ? 'episode' : 'episodes'}
        </span>
        <button
          type="button"
          onClick={cycleSpeed}
          aria-label={`Playback speed ${playbackSpeed}x`}
          className="coda-press rounded-full bg-white/[0.06] px-3 py-1 font-mono text-[12px] font-medium tabular-nums text-[#E4E4E7] hover:bg-white/[0.12] cursor-pointer"
        >
          {playbackSpeed}× speed
        </button>
      </div>

      <ul className="space-y-3">
        {episodes.map((ep) => {
          const isActive = ep.id === currentTrackId;
          const pos = isActive ? currentTime : savedPositions[ep.id] ?? 0;
          const ratio = ep.duration > 0 ? Math.max(0, Math.min(1, pos / ep.duration)) : 0;
          const remaining = Math.max(0, ep.duration - pos);
          const started = pos >= 3;

          return (
            <li
              key={ep.id}
              className="rounded-[22px] bg-[#17171c] p-4 ring-1 ring-white/[0.06]"
            >
              <div className="flex items-start gap-3.5">
                <ArtworkStage
                  artworkUrl={ep.artworkUrl}
                  artworkScale={ep.artworkScale}
                  alt={ep.title}
                  title={ep.title}
                  accentHex={ep.fallbackAccent}
                  roundedClass="rounded-[14px]"
                  className="h-14 w-14 shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <p
                    className="truncate font-display text-[15.5px] font-semibold leading-snug tracking-[-0.015em]"
                    style={isActive ? { color: accent.hex } : { color: '#F2F2F4' }}
                  >
                    {showRaw ? ep.fileName : ep.title}
                  </p>
                  <p className="mt-0.5 truncate text-[13px] text-[#9A9AA3]">
                    {showRaw ? ep.rawArtist || '<unknown>' : ep.artist}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenMenu(ep)}
                  aria-label={`More options for ${ep.title}`}
                  className="coda-press flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-[#7C7C85] hover:bg-white/[0.07] hover:text-white cursor-pointer"
                >
                  <IconMoreVertical size={20} />
                </button>
              </div>

              {/* Progress rail + time left */}
              <div className="mt-4">
                <div className="h-[5px] w-full overflow-hidden rounded-full bg-white/[0.1]">
                  <div
                    className="h-full rounded-full transition-[width] duration-200"
                    style={{
                      width: `${ratio * 100}%`,
                      backgroundColor: isActive ? accent.hex : 'rgba(255,255,255,0.45)',
                    }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[11.5px] tabular-nums text-[#8E8E98]">
                  <span>{started ? formatTime(pos) : 'Not started'}</span>
                  <span>{started ? formatTimeLeft(remaining) : formatTime(ep.duration)}</span>
                </div>
              </div>

              {/* Inline podcast controls: -15s, Play/Pause, +30s, Speed */}
              <div className="mt-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isActive) onPlayEpisode(ep, Math.max(0, pos - 15));
                      else onSkipRelative(-15);
                    }}
                    aria-label="Back 15 seconds"
                    className="coda-press flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-[#D4D4D8] hover:bg-white/[0.11] hover:text-white cursor-pointer"
                  >
                    <IconBack15 size={21} />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onToggleEpisodePlay
                        ? onToggleEpisodePlay(ep, pos)
                        : onPlayEpisode(ep, pos)
                    }
                    aria-label={isActive && isPlaying ? 'Pause episode' : 'Play episode'}
                    className="coda-press flex h-10 items-center gap-2 rounded-full px-4 text-[13.5px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: isActive ? accent.hex : 'rgba(255,255,255,0.1)',
                      color: isActive ? accent.inkHex : '#F2F2F4',
                    }}
                  >
                    {isActive && isPlaying ? (
                      <IconPause size={16} />
                    ) : (
                      <IconPlay size={16} />
                    )}
                    <span>{isActive && isPlaying ? 'Pause' : started ? 'Resume' : 'Play'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!isActive) onPlayEpisode(ep, Math.min(ep.duration, pos + 30));
                      else onSkipRelative(30);
                    }}
                    aria-label="Forward 30 seconds"
                    className="coda-press flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-[#D4D4D8] hover:bg-white/[0.11] hover:text-white cursor-pointer"
                  >
                    <IconForward30 size={21} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={cycleSpeed}
                  className="coda-press h-9 rounded-full px-2.5 font-mono text-[12px] font-medium tabular-nums text-[#A1A1AA] hover:bg-white/[0.07] hover:text-white cursor-pointer"
                >
                  {playbackSpeed}×
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

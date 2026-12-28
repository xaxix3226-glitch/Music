import { useMemo, useState } from 'react';
import { blobToBase64, native } from '../lib/native';
import type { AccentPalette, PlayEvent, Track } from '../types/audio';
import { ArtworkStage } from './ArtworkStage';
import {
  IconChevronDown,
  IconChevronRight,
  IconClose,
  IconInfo,
  IconPlay,
  IconShare,
} from './Icons';

interface SoundCapsuleScreenProps {
  open: boolean;
  onClose: () => void;
  events: PlayEvent[];
  tracks: Track[];
  accent: AccentPalette;
  onPlayTrack?: (track: Track) => void;
  onNotify?: (msg: string) => void;
}

type DetailModalKind = 'time' | 'song' | null;

function toMonthKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function splitMonthLabel(monthKey: string): { monthName: string; year: string; full: string } {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return { monthName: monthKey, year: '', full: monthKey };
  const date = new Date(y, m - 1, 1);
  const monthName = new Intl.DateTimeFormat(undefined, { month: 'long' }).format(date);
  return { monthName, year: String(y), full: `${monthName} ${y}` };
}

function formatExactDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m ${rem}s`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function SoundCapsuleScreen({
  open,
  onClose,
  events,
  tracks,
  accent,
  onPlayTrack,
  onNotify,
}: SoundCapsuleScreenProps) {
  const trackById = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  // Only months with real listening history
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const ev of events) {
      if ((ev.listenedSec || 0) > 0 || ev.countedAsPlay) {
        set.add(toMonthKey(ev.playedAt));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [events]);

  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [monthMenuOpen, setMonthMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [detailModal, setDetailModal] = useState<DetailModalKind>(null);
  const [sharing, setSharing] = useState(false);

  const activeMonth =
    selectedMonth && availableMonths.includes(selectedMonth)
      ? selectedMonth
      : availableMonths[0] ?? toMonthKey(Date.now());

  const monthData = useMemo(() => {
    const monthEvents = events.filter((ev) => toMonthKey(ev.playedAt) === activeMonth);
    let totalSec = 0;
    let totalPlays = 0;
    const activeDays = new Set<number>();
    const dailySec = new Map<number, number>();
    const songs = new Map<
      string,
      {
        trackId: string;
        title: string;
        artist: string;
        album: string;
        artworkUrl: string | null;
        artworkScale?: Track['artworkScale'];
        plays: number;
        sec: number;
      }
    >();

    for (const ev of monthEvents) {
      const sec = Math.max(0, ev.listenedSec || 0);
      totalSec += sec;
      if (ev.countedAsPlay) totalPlays += 1;
      const day = new Date(ev.playedAt).getDate();
      if (sec > 0 || ev.countedAsPlay) {
        activeDays.add(day);
        dailySec.set(day, (dailySec.get(day) ?? 0) + sec);
      }
      const live = trackById.get(ev.trackId);
      const entry = songs.get(ev.trackId) ?? {
        trackId: ev.trackId,
        title: live?.title ?? ev.title,
        artist: live?.artist ?? ev.artist,
        album: live?.album ?? '',
        artworkUrl: live?.artworkUrl ?? null,
        artworkScale: live?.artworkScale,
        plays: 0,
        sec: 0,
      };
      entry.sec += sec;
      if (ev.countedAsPlay) entry.plays += 1;
      songs.set(ev.trackId, entry);
    }

    const sortedSongs = Array.from(songs.values())
      .filter((s) => s.sec > 0 || s.plays > 0)
      .sort((a, b) => b.plays - a.plays || b.sec - a.sec);

    const topSong = sortedSongs[0] ?? null;
    const minutes = Math.round(totalSec / 60);
    const activeDayCount = activeDays.size;
    const avgMinPerDay = activeDayCount > 0 ? Math.round(totalSec / 60 / activeDayCount) : 0;

    const [y, m] = activeMonth.split('-').map(Number);
    const daysInMonth = y && m ? new Date(y, m, 0).getDate() : 30;
    const dailyBars = Array.from({ length: daysInMonth }, (_, i) => ({
      day: i + 1,
      sec: dailySec.get(i + 1) ?? 0,
    }));
    const maxDailySec = Math.max(1, ...dailyBars.map((d) => d.sec));

    return {
      hasHistory: monthEvents.length > 0 && (totalSec > 0 || totalPlays > 0),
      totalSec,
      minutes,
      totalPlays,
      sessionCount: monthEvents.length,
      activeDayCount,
      avgMinPerDay,
      topSong,
      dailyBars,
      maxDailySec,
    };
  }, [events, activeMonth, trackById]);

  if (!open) return null;

  const { monthName, year, full } = splitMonthLabel(activeMonth);
  const currentIdx = availableMonths.indexOf(activeMonth);

  const handleShareImage = async () => {
    if (!monthData.hasHistory || sharing) return;
    setSharing(true);
    try {
      const W = 1080;
      const H = 1350;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      // Deep charcoal background with subtle accent glow
      ctx.fillStyle = '#0D0D10';
      ctx.fillRect(0, 0, W, H);
      const glow = ctx.createRadialGradient(W * 0.5, 160, 40, W * 0.5, 220, 760);
      glow.addColorStop(0, `rgba(${accent.rgb}, 0.28)`);
      glow.addColorStop(1, 'rgba(13, 13, 16, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // Header branding
      ctx.fillStyle = '#A1A1AA';
      ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Coda', 76, 108);

      // Title
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 72px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Your Sound Capsule', 76, 224);

      // Month subtitle
      ctx.fillStyle = '#F4F4F6';
      ctx.font = '600 44px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(monthName, 76, 304);
      const mw = ctx.measureText(monthName + ' ').width;
      ctx.fillStyle = '#7E7E89';
      ctx.fillText(year, 76 + mw, 304);

      // Time listened card
      drawRoundedRect(ctx, 76, 368, W - 152, 286, 42);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#D4D4D8';
      ctx.font = '500 32px "DM Sans", system-ui, sans-serif';
      ctx.fillText('Time listened', 124, 444);

      ctx.fillStyle = accent.hex;
      ctx.font = '700 94px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${monthData.minutes.toLocaleString()} minutes`, 124, 578);

      // Top song card (no Top artist card)
      if (monthData.topSong) {
        drawRoundedRect(ctx, 76, 694, W - 152, 512, 42);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#D4D4D8';
        ctx.font = '500 32px "DM Sans", system-ui, sans-serif';
        ctx.fillText('Top song', 124, 770);

        ctx.fillStyle = accent.hex;
        ctx.font = '700 48px "Plus Jakarta Sans", system-ui, sans-serif';
        const titleMax = W - 260;
        let songTitle = monthData.topSong.title;
        while (songTitle.length > 3 && ctx.measureText(songTitle).width > titleMax) {
          songTitle = `${songTitle.slice(0, -2)}…`;
        }
        ctx.fillText(songTitle, 124, 836);

        ctx.fillStyle = '#A1A1AA';
        ctx.font = '500 30px "DM Sans", system-ui, sans-serif';
        ctx.fillText(monthData.topSong.artist, 124, 884);

        const artSize = 264;
        const artX = 124;
        const artY = 918;
        ctx.save();
        drawRoundedRect(ctx, artX, artY, artSize, artSize, 32);
        ctx.clip();
        let drewImg = false;
        if (monthData.topSong.artworkUrl) {
          const img = await loadImage(monthData.topSong.artworkUrl);
          if (img) {
            ctx.drawImage(img, artX, artY, artSize, artSize);
            drewImg = true;
          }
        }
        if (!drewImg) {
          const grad = ctx.createLinearGradient(artX, artY, artX + artSize, artY + artSize);
          grad.addColorStop(0, `rgba(${accent.rgb}, 0.7)`);
          grad.addColorStop(1, '#1B1B22');
          ctx.fillStyle = grad;
          ctx.fillRect(artX, artY, artSize, artSize);
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.font = '700 100px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            (monthData.topSong.title || '♪').charAt(0).toUpperCase(),
            artX + artSize / 2,
            artY + artSize / 2 + 4
          );
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
        }
        ctx.restore();

        const songMins = Math.max(1, Math.round(monthData.topSong.sec / 60));
        ctx.fillStyle = '#F4F4F6';
        ctx.font = '600 36px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(
          `${monthData.topSong.plays} ${monthData.topSong.plays === 1 ? 'play' : 'plays'}`,
          artX + artSize + 44,
          artY + 116
        );
        ctx.fillStyle = '#9A9AA3';
        ctx.font = '500 28px "DM Sans", system-ui, sans-serif';
        ctx.fillText(`${songMins} minutes listened`, artX + artSize + 44, artY + 162);
      }

      // Footer
      ctx.fillStyle = '#6B6B76';
      ctx.font = '500 24px "DM Sans", system-ui, sans-serif';
      ctx.fillText('Based on your local listening history', 76, 1280);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png')
      );
      if (!blob) throw new Error('Could not generate image');
      const file = new File([blob], `coda-sound-capsule-${activeMonth}.png`, {
        type: 'image/png',
      });

      const bridge = native();
      if (bridge) {
        bridge.shareFile(file.name, 'image/png', await blobToBase64(blob));
        return;
      }

      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: `Sound Capsule — ${full}`,
        });
        onNotify?.('Sound Capsule shared');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        onNotify?.('Sound Capsule saved as image');
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        onNotify?.('Could not share Sound Capsule image');
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[82] flex flex-col bg-[#0D0D10]"
      style={{ animation: 'sheet-in 250ms cubic-bezier(0.22, 1, 0.36, 1)' }}
    >
      {/* Ambient artwork-derived glow */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{
          background: `radial-gradient(ellipse 80% 70% at 50% 0%, rgba(${accent.rgb}, 0.22) 0%, rgba(13,13,16,0) 75%)`,
        }}
        aria-hidden="true"
      />

      {/* Top Close + Share pill */}
      <header className="relative z-10 flex items-center justify-between px-4 pt-4 pb-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Sound Capsule"
          className="coda-press flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.08] text-white backdrop-blur-md hover:bg-white/[0.14] cursor-pointer"
        >
          <IconClose size={20} />
        </button>

        <button
          type="button"
          onClick={() => void handleShareImage()}
          disabled={!monthData.hasHistory || sharing}
          className="coda-press flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-[#111113] disabled:opacity-35 cursor-pointer"
        >
          <span>{sharing ? 'Preparing…' : 'Share'}</span>
        </button>
      </header>

      <div className="relative z-10 flex-1 overflow-y-auto px-5 pb-12 pt-5">
        <div className="mx-auto max-w-lg space-y-6">
          <h1 className="font-display text-[36px] font-bold leading-[1.08] tracking-[-0.03em] text-white sm:text-[42px]">
            Your Sound Capsule
          </h1>

          {/* Month switcher row */}
          <div className="relative flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => availableMonths.length > 0 && setMonthMenuOpen((v) => !v)}
                className="coda-press flex items-center gap-2 rounded-full py-1 pr-2 text-left cursor-pointer"
              >
                <span className="font-display text-[22px] font-semibold tracking-[-0.02em] text-white">
                  {monthName} <span className="text-[#7E7E89]">{year}</span>
                </span>
                {availableMonths.length > 1 && (
                  <IconChevronDown
                    size={18}
                    className={`text-[#9A9AA3] transition-transform duration-200 ${
                      monthMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => setInfoOpen((v) => !v)}
                aria-label="About Sound Capsule"
                className="coda-press flex h-8 w-8 items-center justify-center rounded-full text-[#8E8E98] hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <IconInfo size={19} />
              </button>
            </div>

            <div className="flex items-center gap-1">
              {availableMonths.length > 1 && (
                <>
                  <button
                    type="button"
                    disabled={currentIdx >= availableMonths.length - 1}
                    onClick={() => {
                      const next = availableMonths[currentIdx + 1];
                      if (next) setSelectedMonth(next);
                    }}
                    aria-label="Previous month"
                    className="coda-press flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-zinc-200 disabled:opacity-30 cursor-pointer"
                  >
                    <IconChevronRight size={16} className="rotate-180" />
                  </button>
                  <button
                    type="button"
                    disabled={currentIdx <= 0}
                    onClick={() => {
                      const prev = availableMonths[currentIdx - 1];
                      if (prev) setSelectedMonth(prev);
                    }}
                    aria-label="Next month"
                    className="coda-press flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-zinc-200 disabled:opacity-30 cursor-pointer"
                  >
                    <IconChevronRight size={16} />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => void handleShareImage()}
                disabled={!monthData.hasHistory || sharing}
                aria-label="Share Sound Capsule image"
                className="coda-press flex h-9 w-9 items-center justify-center rounded-full text-zinc-200 hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
              >
                <IconShare size={19} />
              </button>
            </div>

            {monthMenuOpen && availableMonths.length > 0 && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMonthMenuOpen(false)} />
                <div className="coda-glass absolute left-0 top-12 z-20 min-w-[220px] rounded-[24px] p-1.5 shadow-2xl">
                  {availableMonths.map((mk) => {
                    const lbl = splitMonthLabel(mk);
                    const active = mk === activeMonth;
                    return (
                      <button
                        key={mk}
                        type="button"
                        onClick={() => {
                          setSelectedMonth(mk);
                          setMonthMenuOpen(false);
                        }}
                        className="coda-press flex w-full items-center justify-between rounded-2xl px-4 py-2.5 text-[14px] text-white hover:bg-white/[0.08] cursor-pointer"
                      >
                        <span>{lbl.full}</span>
                        {active && (
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: accent.hex }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {infoOpen && (
            <div className="coda-glass-soft rounded-[22px] px-4 py-3 text-[13px] leading-relaxed text-[#B4B4BE]">
              Built strictly from your real local listening history. Plays count after 30 seconds,
              and sharing exports a clean picture directly from your device.
            </div>
          )}

          {!monthData.hasHistory ? (
            <div className="coda-glass-soft rounded-[30px] px-6 py-14 text-center">
              <p className="font-display text-lg font-semibold text-white">No history yet</p>
              <p className="mt-2 text-[13.5px] text-[#8E8E98]">
                Listen to songs to unlock your monthly Sound Capsule. Only real listening history is
                shown here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Large Time Listened Card */}
              <button
                type="button"
                onClick={() => setDetailModal('time')}
                className="coda-glass-soft coda-press flex w-full flex-col rounded-[30px] p-6 text-left hover:bg-white/[0.08] cursor-pointer"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-[15px] font-medium text-[#E4E4E7]">Time listened</span>
                  <IconChevronRight size={20} className="text-[#9A9AA3]" />
                </div>
                <p
                  className="mt-6 font-display text-[44px] font-bold leading-none tracking-[-0.03em] tabular-nums sm:text-[52px]"
                  style={{ color: accent.hex }}
                >
                  {monthData.minutes.toLocaleString()} minutes
                </p>
              </button>

              {/* Top Song Card (NO Top Artist) */}
              {monthData.topSong && (
                <button
                  type="button"
                  onClick={() => setDetailModal('song')}
                  className="coda-glass-soft coda-press flex w-full flex-col rounded-[30px] p-6 text-left hover:bg-white/[0.08] cursor-pointer"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-[15px] font-medium text-[#E4E4E7]">Top song</span>
                    <IconChevronRight size={20} className="text-[#9A9AA3]" />
                  </div>

                  <p
                    className="mt-2 truncate font-display text-[26px] font-bold tracking-[-0.02em]"
                    style={{ color: accent.hex }}
                  >
                    {monthData.topSong.title}
                  </p>
                  <p className="mt-0.5 truncate text-[13.5px] text-[#9A9AA3]">
                    {monthData.topSong.artist}
                  </p>

                  <div className="mt-5 flex items-center gap-5">
                    <ArtworkStage
                      artworkUrl={monthData.topSong.artworkUrl}
                      artworkScale={monthData.topSong.artworkScale}
                      alt={monthData.topSong.title}
                      title={monthData.topSong.title}
                      accentHex={accent.hex}
                      roundedClass="rounded-[22px]"
                      className="h-[144px] w-[144px] shrink-0 sm:h-[164px] sm:w-[164px]"
                    />
                    <div className="min-w-0 space-y-2">
                      <div>
                        <p className="font-mono text-2xl font-semibold text-white tabular-nums">
                          {monthData.topSong.plays}
                        </p>
                        <p className="text-[12.5px] text-[#8E8E98]">
                          {monthData.topSong.plays === 1 ? 'play' : 'plays'}
                        </p>
                      </div>
                      <div>
                        <p className="font-mono text-lg font-medium text-[#D4D4D8] tabular-nums">
                          {Math.max(1, Math.round(monthData.topSong.sec / 60))} min
                        </p>
                        <p className="text-[12px] text-[#8E8E98]">listened</p>
                      </div>
                    </div>
                  </div>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Details sheet for Time listened or Top song */}
      {detailModal && (
        <div className="fixed inset-0 z-[86] flex items-end justify-center sm:items-center sm:p-4">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setDetailModal(null)}
          />
          <div
            className="coda-glass relative z-10 w-full max-w-md rounded-t-[30px] p-6 sm:rounded-[30px]"
            style={{ animation: 'sheet-in 220ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                {detailModal === 'time' ? `Time listened · ${full}` : `Top song · ${full}`}
              </h2>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                aria-label="Close details"
                className="coda-press flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12] cursor-pointer"
              >
                <IconClose size={17} />
              </button>
            </div>

            {detailModal === 'time' && (
              <div className="mt-5 space-y-5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="coda-glass-soft rounded-[22px] p-4">
                    <p className="text-[12px] text-[#8E8E98]">Exact duration</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                      {formatExactDuration(monthData.totalSec)}
                    </p>
                  </div>
                  <div className="coda-glass-soft rounded-[22px] p-4">
                    <p className="text-[12px] text-[#8E8E98]">Counted plays</p>
                    <p
                      className="mt-1 font-mono text-lg font-semibold tabular-nums"
                      style={{ color: accent.hex }}
                    >
                      {monthData.totalPlays}
                    </p>
                  </div>
                  <div className="coda-glass-soft rounded-[22px] p-4">
                    <p className="text-[12px] text-[#8E8E98]">Active days</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                      {monthData.activeDayCount}
                    </p>
                  </div>
                  <div className="coda-glass-soft rounded-[22px] p-4">
                    <p className="text-[12px] text-[#8E8E98]">Avg / active day</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                      {monthData.avgMinPerDay} min
                    </p>
                  </div>
                </div>

                <div>
                  <p className="mb-2.5 text-[12px] font-medium text-[#9A9AA3]">Daily breakdown</p>
                  <div className="flex h-24 items-end gap-1 rounded-[22px] bg-white/[0.04] px-3 py-3">
                    {monthData.dailyBars.map((d) => {
                      const pct = d.sec > 0 ? Math.max(10, (d.sec / monthData.maxDailySec) * 100) : 4;
                      return (
                        <div
                          key={d.day}
                          title={`Day ${d.day}: ${Math.round(d.sec / 60)} min`}
                          className="flex-1 rounded-full transition-all"
                          style={{
                            height: `${pct}%`,
                            backgroundColor:
                              d.sec > 0 ? accent.hex : 'rgba(255, 255, 255, 0.08)',
                            opacity: d.sec > 0 ? 0.9 : 1,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {detailModal === 'song' && monthData.topSong && (
              <div className="mt-5 space-y-5">
                <div className="flex items-center gap-4">
                  <ArtworkStage
                    artworkUrl={monthData.topSong.artworkUrl}
                    artworkScale={monthData.topSong.artworkScale}
                    alt={monthData.topSong.title}
                    title={monthData.topSong.title}
                    accentHex={accent.hex}
                    roundedClass="rounded-[20px]"
                    className="h-20 w-20 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-lg font-semibold text-white">
                      {monthData.topSong.title}
                    </p>
                    <p className="truncate text-[13px] text-[#9A9AA3]">
                      {monthData.topSong.artist}
                    </p>
                    {monthData.topSong.album && (
                      <p className="truncate text-[12px] text-[#6B6B76]">
                        {monthData.topSong.album}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="coda-glass-soft rounded-[20px] p-3 text-center">
                    <p className="font-mono text-xl font-semibold text-white tabular-nums">
                      {monthData.topSong.plays}
                    </p>
                    <p className="text-[11px] text-[#8E8E98]">Plays</p>
                  </div>
                  <div className="coda-glass-soft rounded-[20px] p-3 text-center">
                    <p
                      className="font-mono text-xl font-semibold tabular-nums"
                      style={{ color: accent.hex }}
                    >
                      {Math.max(1, Math.round(monthData.topSong.sec / 60))}
                    </p>
                    <p className="text-[11px] text-[#8E8E98]">Minutes</p>
                  </div>
                  <div className="coda-glass-soft rounded-[20px] p-3 text-center">
                    <p className="font-mono text-xl font-semibold text-white tabular-nums">
                      {monthData.totalSec > 0
                        ? `${Math.round((monthData.topSong.sec / monthData.totalSec) * 100)}%`
                        : '0%'}
                    </p>
                    <p className="text-[11px] text-[#8E8E98]">Of month</p>
                  </div>
                </div>

                {trackById.get(monthData.topSong.trackId) && onPlayTrack && (
                  <button
                    type="button"
                    onClick={() => {
                      const t = trackById.get(monthData.topSong!.trackId);
                      if (t) {
                        onPlayTrack(t);
                        setDetailModal(null);
                      }
                    }}
                    className="coda-press flex h-12 w-full items-center justify-center gap-2 rounded-full text-[14.5px] font-semibold cursor-pointer"
                    style={{ backgroundColor: accent.hex, color: accent.inkHex }}
                  >
                    <IconPlay size={16} />
                    <span>Play now</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

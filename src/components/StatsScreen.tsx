import { useMemo, useState } from 'react';
import type { PlayEvent, Track } from '../types/audio';
import { IconArrowLeft, IconCheck, IconChevronDown, IconChevronRight } from './Icons';

interface StatsScreenProps {
  open: boolean;
  onClose: () => void;
  events: PlayEvent[];
  tracks: Track[];
  accentHex?: string;
  onOpenSoundCapsule?: () => void;
}

type StatsViewKey = '7d' | '30d' | 'all' | 'monthly' | 'genres' | 'streak';

const VIEW_OPTIONS: { key: StatsViewKey; label: string }[] = [
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'all', label: 'All time' },
  { key: 'monthly', label: 'Monthly listening history' },
  { key: 'genres', label: 'Favourite genres' },
  { key: 'streak', label: 'Daily listening streak' },
];

function formatListeningTime(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

function toDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function toMonthKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' }).format(
    new Date(y, m - 1, 1)
  );
}

export function StatsScreen({
  open,
  onClose,
  events,
  tracks,
  accentHex,
  onOpenSoundCapsule,
}: StatsScreenProps) {
  const [view, setView] = useState<StatsViewKey>('7d');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const trackById = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const summary = useMemo(() => {
    const now = Date.now();
    const cutoff =
      view === '7d' ? now - 7 * 86_400_000 : view === '30d' ? now - 30 * 86_400_000 : 0;

    const filtered =
      view === '7d' || view === '30d'
        ? events.filter((ev) => ev.playedAt >= cutoff)
        : events;

    let totalSec = 0;
    const songMap = new Map<
      string,
      { id: string; title: string; artist: string; plays: number; sec: number }
    >();

    for (const ev of filtered) {
      totalSec += ev.listenedSec || 0;
      const liveTrack = trackById.get(ev.trackId);
      const title = liveTrack?.title ?? ev.title;
      const artist = liveTrack?.artist ?? ev.artist;

      const s = songMap.get(ev.trackId) ?? {
        id: ev.trackId,
        title,
        artist,
        plays: 0,
        sec: 0,
      };
      s.sec += ev.listenedSec || 0;
      if (ev.countedAsPlay) s.plays += 1;
      songMap.set(ev.trackId, s);
    }

    const topSongs = Array.from(songMap.values())
      .filter((x) => x.plays > 0)
      .sort((a, b) => b.plays - a.plays || b.sec - a.sec)
      .slice(0, 10);

    const totalPlays = filtered.filter((e) => e.countedAsPlay).length;

    // Monthly listening history (last 12 active months)
    const monthMap = new Map<string, { key: string; label: string; sec: number; plays: number }>();
    for (const ev of events) {
      const key = toMonthKey(ev.playedAt);
      const entry = monthMap.get(key) ?? {
        key,
        label: formatMonthLabel(key),
        sec: 0,
        plays: 0,
      };
      entry.sec += ev.listenedSec || 0;
      if (ev.countedAsPlay) entry.plays += 1;
      monthMap.set(key, entry);
    }
    const monthly = Array.from(monthMap.values())
      .sort((a, b) => b.key.localeCompare(a.key))
      .slice(0, 12);
    const maxMonthSec = Math.max(1, ...monthly.map((m) => m.sec));

    // Favourite genres
    const genreMap = new Map<string, { genre: string; sec: number; plays: number }>();
    for (const ev of events) {
      const liveTrack = trackById.get(ev.trackId);
      const rawGenre = (ev.genre || liveTrack?.genre || 'Uncategorised').trim();
      const gKey = rawGenre.toLowerCase();
      const entry = genreMap.get(gKey) ?? { genre: rawGenre, sec: 0, plays: 0 };
      entry.sec += ev.listenedSec || 0;
      if (ev.countedAsPlay) entry.plays += 1;
      genreMap.set(gKey, entry);
    }
    const genres = Array.from(genreMap.values())
      .filter((g) => g.sec > 0 || g.plays > 0)
      .sort((a, b) => b.sec - a.sec || b.plays - a.plays)
      .slice(0, 10);
    const maxGenreSec = Math.max(1, ...genres.map((g) => g.sec));

    // Daily listening streak
    const activeDaySet = new Set<string>();
    for (const ev of events) {
      if ((ev.listenedSec || 0) >= 30 || ev.countedAsPlay) {
        activeDaySet.add(toDayKey(ev.playedAt));
      }
    }

    const sortedDays = Array.from(activeDaySet).sort();
    let longestStreak = 0;
    let run = 0;
    let prevDate: Date | null = null;
    for (const key of sortedDays) {
      const [y, m, d] = key.split('-').map(Number);
      const cur = new Date(y, m - 1, d);
      if (prevDate) {
        const diffDays = Math.round((cur.getTime() - prevDate.getTime()) / 86_400_000);
        run = diffDays === 1 ? run + 1 : 1;
      } else {
        run = 1;
      }
      if (run > longestStreak) longestStreak = run;
      prevDate = cur;
    }

    let currentStreak = 0;
    const today = new Date();
    const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!activeDaySet.has(toDayKey(cursor.getTime()))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (activeDaySet.has(toDayKey(cursor.getTime()))) {
      currentStreak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const last14Days = Array.from({ length: 14 }, (_, idx) => {
      const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (13 - idx));
      const key = toDayKey(dt.getTime());
      const label = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(dt);
      return { key, label, active: activeDaySet.has(key), dayNum: dt.getDate() };
    });

    return {
      totalSec,
      totalPlays,
      topSongs,
      monthly,
      maxMonthSec,
      genres,
      maxGenreSec,
      currentStreak,
      longestStreak,
      totalActiveDays: activeDaySet.size,
      last14Days,
    };
  }, [events, view, trackById]);

  if (!open) return null;

  const activeLabel = VIEW_OPTIONS.find((v) => v.key === view)?.label ?? 'Last 7 days';
  const isRangeView = view === '7d' || view === '30d' || view === 'all';

  return (
    <div
      className="fixed inset-0 z-[78] flex flex-col bg-[#111113]"
      style={{ animation: 'sheet-in 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
    >
      <header className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3.5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="coda-press flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12] cursor-pointer"
        >
          <IconArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-lg font-semibold text-white">Listening stats</h1>
          <p className="text-[12px] text-zinc-500">Plays count after 30 seconds</p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5 pb-12">
        <div className="mx-auto max-w-2xl space-y-6">
          {/* Monthly Sound Capsule entry */}
          {onOpenSoundCapsule && (
            <button
              type="button"
              onClick={onOpenSoundCapsule}
              className="coda-glass-soft coda-press flex w-full items-center justify-between gap-4 rounded-[28px] px-5 py-4 text-left hover:bg-white/[0.08] cursor-pointer"
            >
              <div>
                <p
                  className="font-display text-[17px] font-semibold"
                  style={{ color: accentHex ?? 'var(--accent)' }}
                >
                  Your Sound Capsule
                </p>
                <p className="mt-0.5 text-[12.5px] text-zinc-400">
                  Monthly minutes &amp; top song summary — share as a picture
                </p>
              </div>
              <IconChevronRight size={20} className="shrink-0 text-zinc-300" />
            </button>
          )}

          {/* Stats view dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setDropdownOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={dropdownOpen}
              className="coda-glass-soft coda-press flex w-full items-center justify-between rounded-full px-5 py-3 text-left text-[14px] font-medium text-white cursor-pointer"
            >
              <span>{activeLabel}</span>
              <IconChevronDown
                size={18}
                className={`text-zinc-400 transition-transform duration-200 ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {dropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setDropdownOpen(false)}
                />
                <div
                  role="listbox"
                  className="coda-glass absolute inset-x-0 top-14 z-20 overflow-hidden rounded-[24px] p-1.5 shadow-2xl"
                >
                  {VIEW_OPTIONS.map((opt) => {
                    const active = opt.key === view;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setView(opt.key);
                          setDropdownOpen(false);
                        }}
                        className="coda-press flex w-full items-center justify-between rounded-2xl px-4 py-2.5 text-left text-[14px] text-zinc-100 hover:bg-white/[0.08] cursor-pointer"
                      >
                        <span>{opt.label}</span>
                        {active && <IconCheck size={16} style={{ color: 'var(--accent)' }} />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {isRangeView && (
            <>
              <div className="coda-glass-soft flex items-end justify-between rounded-[28px] px-6 py-5">
                <div>
                  <p className="text-[12px] font-medium text-zinc-400">Listening time</p>
                  <p className="mt-1 font-display text-4xl font-semibold tracking-tight text-white tabular-nums">
                    {formatListeningTime(summary.totalSec)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[12px] text-zinc-400">Plays</p>
                  <p className="font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">
                    {summary.totalPlays}
                  </p>
                </div>
              </div>

              <section className="space-y-2">
                <h2 className="px-2 font-display text-[13px] font-semibold tracking-wide text-zinc-400 uppercase">
                  Top 10 songs
                </h2>
                <div className="coda-glass-soft rounded-[24px] p-2">
                  {summary.topSongs.length === 0 ? (
                    <p className="px-4 py-6 text-center text-[13px] text-zinc-500">
                      Play a song for at least 30 seconds to build stats.
                    </p>
                  ) : (
                    summary.topSongs.map((item, idx) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-3 rounded-2xl px-3 py-2.5"
                      >
                        <span className="w-6 shrink-0 text-center font-mono text-[12px] text-zinc-500 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-medium text-zinc-100">
                            {item.title}
                          </p>
                          <p className="truncate text-[12px] text-zinc-500">{item.artist}</p>
                        </div>
                        <span className="shrink-0 font-mono text-[12px] text-[var(--accent)] tabular-nums">
                          {item.plays}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          )}

          {view === 'monthly' && (
            <section className="space-y-3">
              <div className="coda-glass-soft rounded-[28px] p-5">
                {summary.monthly.length === 0 ? (
                  <p className="py-10 text-center text-[13px] text-zinc-500">
                    Monthly listening history appears once you play songs.
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    {summary.monthly.map((m) => (
                      <div key={m.key} className="space-y-1.5">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-medium text-zinc-100">{m.label}</span>
                          <span className="font-mono text-[12px] text-zinc-400 tabular-nums">
                            {formatListeningTime(m.sec)} · {m.plays} plays
                          </span>
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.max(4, (m.sec / summary.maxMonthSec) * 100)}%`,
                              backgroundColor: 'var(--accent)',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {view === 'genres' && (
            <section className="space-y-3">
              <div className="coda-glass-soft rounded-[28px] p-5">
                {summary.genres.length === 0 ? (
                  <p className="py-10 text-center text-[13px] text-zinc-500">
                    Favourite genres appear once you listen to tagged tracks.
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    {summary.genres.map((g, idx) => (
                      <div key={g.genre} className="space-y-1.5">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="flex items-center gap-2.5 font-medium text-zinc-100">
                            <span className="w-4 font-mono text-[11px] text-zinc-500 tabular-nums">
                              {idx + 1}
                            </span>
                            {g.genre}
                          </span>
                          <span className="font-mono text-[12px] text-zinc-400 tabular-nums">
                            {formatListeningTime(g.sec)} · {g.plays} plays
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.max(5, (g.sec / summary.maxGenreSec) * 100)}%`,
                              backgroundColor: 'var(--accent)',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {view === 'streak' && (
            <section className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="coda-glass-soft rounded-[24px] p-4 text-center">
                  <p className="text-[11px] text-zinc-400">Current</p>
                  <p className="mt-1 font-display text-3xl font-semibold text-[var(--accent)] tabular-nums">
                    {summary.currentStreak}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {summary.currentStreak === 1 ? 'day' : 'days'}
                  </p>
                </div>
                <div className="coda-glass-soft rounded-[24px] p-4 text-center">
                  <p className="text-[11px] text-zinc-400">Longest</p>
                  <p className="mt-1 font-display text-3xl font-semibold text-white tabular-nums">
                    {summary.longestStreak}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {summary.longestStreak === 1 ? 'day' : 'days'}
                  </p>
                </div>
                <div className="coda-glass-soft rounded-[24px] p-4 text-center">
                  <p className="text-[11px] text-zinc-400">Total</p>
                  <p className="mt-1 font-display text-3xl font-semibold text-white tabular-nums">
                    {summary.totalActiveDays}
                  </p>
                  <p className="text-[11px] text-zinc-500">active</p>
                </div>
              </div>

              <div className="coda-glass-soft rounded-[28px] p-5">
                <p className="mb-3 text-[12px] font-medium text-zinc-400">Last 14 days</p>
                <div className="grid grid-cols-7 gap-2">
                  {summary.last14Days.map((day) => (
                    <div
                      key={day.key}
                      className="flex flex-col items-center gap-1 rounded-2xl py-2.5"
                      style={{
                        backgroundColor: day.active
                          ? 'color-mix(in srgb, var(--accent) 22%, transparent)'
                          : 'rgba(255,255,255,0.04)',
                      }}
                    >
                      <span className="text-[10px] text-zinc-500">{day.label}</span>
                      <span
                        className="font-mono text-[12px] font-semibold tabular-nums"
                        style={{ color: day.active ? 'var(--accent)' : '#71717a' }}
                      >
                        {day.dayNum}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

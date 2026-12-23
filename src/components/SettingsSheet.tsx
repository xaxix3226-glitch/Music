import { useState } from 'react';
import {
  CROSSFADE_OPTIONS,
  IGNORE_SHORTER_OPTIONS,
  type AppSettings,
  type HeadsetAction,
  type IgnoreShorterOption,
  type InactivityMinutes,
  type StartScreenOption,
} from '../types/audio';
import {
  IconBackup,
  IconChevronRight,
  IconClose,
  IconCode,
  IconDownload,
  IconDuplicates,
  IconEqualizer,
  IconEye,
  IconGem,
  IconHeadphones,
  IconStats,
} from './Icons';

const HEADSET_ACTION_OPTIONS: { id: HeadsetAction; label: string }[] = [
  { id: 'next', label: 'Next song' },
  { id: 'previous', label: 'Previous song' },
  { id: 'play_pause', label: 'Play / Pause' },
  { id: 'forward_30', label: 'Forward 30s' },
  { id: 'back_15', label: 'Back 15s' },
  { id: 'none', label: 'Do nothing' },
];

const INACTIVITY_OPTIONS: { id: InactivityMinutes; label: string }[] = [
  { id: 0, label: 'Off' },
  { id: 30, label: '30 min' },
  { id: 60, label: '60 min' },
  { id: 90, label: '90 min' },
];

const START_SCREEN_OPTIONS: { id: StartScreenOption; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'tracks', label: 'Tracks' },
  { id: 'podcasts', label: 'Podcasts' },
  { id: 'playlists', label: 'Playlists' },
  { id: 'gem', label: 'Gem' },
];

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  eqEnabled: boolean;
  onToggleEq: (enabled: boolean) => void;
  onOpenEq: () => void;
  onOpenDuplicates: () => void;
  onOpenStats: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onOpenAndroidSource: () => void;
  duplicateCount: number;
  hiddenCount: number;
  onRestoreHidden: () => void;
  geminiKey: string;
  onSaveGeminiKey: (key: string) => void;
}

function GlassSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`coda-press relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-250 ${
        checked
          ? 'border-transparent bg-[var(--accent)]'
          : 'border-white/10 bg-white/[0.08]'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5.5 w-5.5 rounded-full bg-white shadow-sm transition-transform duration-250 ease-out ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function SettingsSheet({
  open,
  onClose,
  settings,
  onUpdateSettings,
  eqEnabled,
  onToggleEq,
  onOpenEq,
  onOpenDuplicates,
  onOpenStats,
  onExportBackup,
  onImportBackup,
  onOpenAndroidSource,
  duplicateCount,
  hiddenCount,
  onRestoreHidden,
  geminiKey,
  onSaveGeminiKey,
}: SettingsSheetProps) {
  const [pickingCrossfade, setPickingCrossfade] = useState(false);
  const [pickingIgnore, setPickingIgnore] = useState(false);
  const [pickingInactivity, setPickingInactivity] = useState(false);
  const [pickingDoublePress, setPickingDoublePress] = useState(false);
  const [pickingTriplePress, setPickingTriplePress] = useState(false);
  const [pickingStartScreen, setPickingStartScreen] = useState(false);
  const [editingKey, setEditingKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');

  if (!open) return null;

  const ignoreLabel = (min: IgnoreShorterOption) => (min === 0 ? 'Off' : `${min} min`);
  const inactivityLabel = (min: InactivityMinutes) => (min === 0 ? 'Off' : `${min} min`);
  const headsetLabel = (id: HeadsetAction) =>
    HEADSET_ACTION_OPTIONS.find((o) => o.id === id)?.label ?? 'Do nothing';
  const startLabel = (id: StartScreenOption) =>
    START_SCREEN_OPTIONS.find((o) => o.id === id)?.label ?? 'Home';

  return (
    <div className="fixed inset-0 z-[72] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-md transition-opacity duration-250"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="coda-glass relative z-10 flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[32px] shadow-2xl sm:rounded-[32px]"
        style={{ animation: 'sheet-in 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-white/15" />
        </div>

        <div className="flex items-center justify-between px-6 py-4">
          <h2 className="font-display text-lg font-semibold tracking-tight text-white">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="coda-press flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] hover:text-white"
          >
            <IconClose size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 pb-6 pb-safe">
          {/* Playback section */}
          <section className="space-y-2">
            <p className="px-2 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              Playback
            </p>
            <div className="coda-glass-soft divide-y divide-white/[0.06] rounded-[24px]">
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-zinc-100">Fade</p>
                  <p className="text-[12px] text-zinc-500">300 ms fade on play and pause</p>
                </div>
                <GlassSwitch
                  label="Fade on play and pause"
                  checked={settings.fadeEnabled}
                  onChange={(next) => onUpdateSettings({ fadeEnabled: next })}
                />
              </div>

              <div className="px-4 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[14px] font-medium text-zinc-100">Crossfade</p>
                      <button
                        type="button"
                        onClick={() => setPickingCrossfade((v) => !v)}
                        className="coda-press rounded-full bg-white/[0.08] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--accent)] hover:bg-white/[0.14]"
                      >
                        {settings.crossfadeSeconds}s
                      </button>
                    </div>
                    <p className="text-[12px] text-zinc-500">Gapless is always on</p>
                  </div>
                  <GlassSwitch
                    label="Crossfade between songs"
                    checked={settings.crossfadeEnabled}
                    onChange={(next) => onUpdateSettings({ crossfadeEnabled: next })}
                  />
                </div>
                {pickingCrossfade && (
                  <div className="mt-3 grid grid-cols-6 gap-1.5">
                    {CROSSFADE_OPTIONS.map((sec) => {
                      const active = settings.crossfadeSeconds === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => {
                            onUpdateSettings({ crossfadeSeconds: sec });
                            setPickingCrossfade(false);
                          }}
                          className={`coda-press rounded-full py-1.5 font-mono text-[12px] transition-colors duration-200 ${
                            active
                              ? 'bg-[var(--accent)] font-semibold text-[#111316]'
                              : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                          }`}
                        >
                          {sec}s
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-zinc-100">Volume levelling</p>
                  <p className="text-[12px] text-zinc-500">ReplayGain or quiet-safe gain boost</p>
                </div>
                <GlassSwitch
                  label="Volume levelling"
                  checked={settings.volumeLevelling}
                  onChange={(next) => onUpdateSettings({ volumeLevelling: next })}
                />
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-zinc-100">Smart shuffle</p>
                  <p className="text-[12px] text-zinc-500">No repeats, spaces out same artist</p>
                </div>
                <GlassSwitch
                  label="Smart shuffle"
                  checked={settings.smartShuffle}
                  onChange={(next) => onUpdateSettings({ smartShuffle: next })}
                />
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <button
                  type="button"
                  onClick={onOpenEq}
                  className="coda-press flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <IconEqualizer size={19} className="shrink-0 text-zinc-300" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-zinc-100">Equaliser</p>
                    <p className="text-[12px] text-zinc-500">Presets, bands and bass boost</p>
                  </div>
                </button>
                <GlassSwitch
                  label="Equaliser"
                  checked={eqEnabled}
                  onChange={onToggleEq}
                />
              </div>
            </div>
          </section>

          {/* Headphones section */}
          <section className="space-y-2">
            <p className="px-2 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              Headphones
            </p>
            <div className="coda-glass-soft divide-y divide-white/[0.06] rounded-[24px]">
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <IconHeadphones size={19} className="shrink-0 text-zinc-300" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-zinc-100">
                      Resume on Bluetooth connect
                    </p>
                    <p className="text-[12px] text-zinc-500">Always pauses on disconnect</p>
                  </div>
                </div>
                <GlassSwitch
                  label="Resume on Bluetooth connect"
                  checked={settings.resumeOnBluetoothConnect}
                  onChange={(next) => onUpdateSettings({ resumeOnBluetoothConnect: next })}
                />
              </div>

              <div className="px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => setPickingDoublePress((v) => !v)}
                  className="coda-press flex w-full items-center justify-between gap-3 text-left"
                >
                  <span className="text-[14px] font-medium text-zinc-100">
                    Headset double press
                  </span>
                  <span className="rounded-full bg-white/[0.08] px-3 py-1 text-[12px] text-[var(--accent)]">
                    {headsetLabel(settings.headsetDoublePress)}
                  </span>
                </button>
                {pickingDoublePress && (
                  <div className="mt-3 grid grid-cols-2 gap-1.5">
                    {HEADSET_ACTION_OPTIONS.map((opt) => {
                      const active = settings.headsetDoublePress === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onUpdateSettings({ headsetDoublePress: opt.id });
                            setPickingDoublePress(false);
                          }}
                          className={`coda-press rounded-full py-1.5 text-[12px] font-medium ${
                            active
                              ? 'bg-[var(--accent)] text-[#111316]'
                              : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => setPickingTriplePress((v) => !v)}
                  className="coda-press flex w-full items-center justify-between gap-3 text-left"
                >
                  <span className="text-[14px] font-medium text-zinc-100">
                    Headset triple press
                  </span>
                  <span className="rounded-full bg-white/[0.08] px-3 py-1 text-[12px] text-[var(--accent)]">
                    {headsetLabel(settings.headsetTriplePress)}
                  </span>
                </button>
                {pickingTriplePress && (
                  <div className="mt-3 grid grid-cols-2 gap-1.5">
                    {HEADSET_ACTION_OPTIONS.map((opt) => {
                      const active = settings.headsetTriplePress === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onUpdateSettings({ headsetTriplePress: opt.id });
                            setPickingTriplePress(false);
                          }}
                          className={`coda-press rounded-full py-1.5 text-[12px] font-medium ${
                            active
                              ? 'bg-[var(--accent)] text-[#111316]'
                              : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => setPickingInactivity((v) => !v)}
                  className="coda-press flex w-full items-center justify-between gap-3 text-left"
                >
                  <span className="text-[14px] font-medium text-zinc-100">
                    Pause after inactivity
                  </span>
                  <span className="rounded-full bg-white/[0.08] px-3 py-1 font-mono text-[12px] text-[var(--accent)]">
                    {inactivityLabel(settings.pauseAfterInactivityMin)}
                  </span>
                </button>
                {pickingInactivity && (
                  <div className="mt-3 grid grid-cols-4 gap-1.5">
                    {INACTIVITY_OPTIONS.map((opt) => {
                      const active = settings.pauseAfterInactivityMin === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onUpdateSettings({ pauseAfterInactivityMin: opt.id });
                            setPickingInactivity(false);
                          }}
                          className={`coda-press rounded-full py-1.5 text-[12px] font-medium ${
                            active
                              ? 'bg-[var(--accent)] text-[#111316]'
                              : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Start and lock screen section */}
          <section className="space-y-2">
            <p className="px-2 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              Start and lock screen
            </p>
            <div className="coda-glass-soft divide-y divide-white/[0.06] rounded-[24px]">
              <div className="px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => setPickingStartScreen((v) => !v)}
                  className="coda-press flex w-full items-center justify-between gap-3 text-left"
                >
                  <span className="text-[14px] font-medium text-zinc-100">
                    Open first
                  </span>
                  <span className="rounded-full bg-white/[0.08] px-3 py-1 text-[12px] text-[var(--accent)]">
                    {startLabel(settings.startScreen)}
                  </span>
                </button>
                {pickingStartScreen && (
                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    {START_SCREEN_OPTIONS.map((opt) => {
                      const active = settings.startScreen === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onUpdateSettings({ startScreen: opt.id });
                            setPickingStartScreen(false);
                          }}
                          className={`coda-press rounded-full py-1.5 text-[12px] font-medium ${
                            active
                              ? 'bg-[var(--accent)] text-[#111316]'
                              : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="px-4 py-3 text-[12px] leading-relaxed text-zinc-400">
                Next song is included in the media notification where supported. On Android 13+ notification permission is required; browsers control lock-screen layout and may not display a separate next-song line.
              </div>
            </div>
          </section>

          {/* Library & scan settings */}
          <section className="space-y-2">
            <p className="px-2 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              Library
            </p>
            <div className="coda-glass-soft divide-y divide-white/[0.06] rounded-[24px]">
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-zinc-100">Hide podcasts from Tracks</p>
                  <p className="text-[12px] text-zinc-500">Keeps 10+ min audio in Podcasts</p>
                </div>
                <GlassSwitch
                  label="Hide podcasts"
                  checked={settings.hidePodcasts}
                  onChange={(next) =>
                    onUpdateSettings({ hidePodcasts: next, podcastPromptAnswered: true })
                  }
                />
              </div>

              <div className="px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => setPickingIgnore((v) => !v)}
                  className="coda-press flex w-full items-center justify-between gap-3 text-left"
                >
                  <span className="text-[14px] font-medium text-zinc-100">
                    Ignore audio shorter than
                  </span>
                  <span className="rounded-full bg-white/[0.08] px-3 py-1 font-mono text-[12px] text-[var(--accent)]">
                    {ignoreLabel(settings.ignoreShorterMin)}
                  </span>
                </button>
                {pickingIgnore && (
                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    {IGNORE_SHORTER_OPTIONS.map((opt) => {
                      const active = settings.ignoreShorterMin === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            onUpdateSettings({ ignoreShorterMin: opt });
                            setPickingIgnore(false);
                          }}
                          className={`coda-press rounded-full py-2 text-[12px] font-medium transition-colors duration-200 ${
                            active
                              ? 'bg-[var(--accent)] text-[#111316]'
                              : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                          }`}
                        >
                          {ignoreLabel(opt)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <IconEye size={19} className="text-zinc-300" />
                  <p className="text-[14px] font-medium text-zinc-100">Show raw filenames</p>
                </div>
                <GlassSwitch
                  label="Show raw filenames"
                  checked={settings.showRaw}
                  onChange={(next) => onUpdateSettings({ showRaw: next })}
                />
              </div>

              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={onRestoreHidden}
                  className="coda-press flex w-full items-center justify-between px-4 py-3.5 text-left text-[13px] font-medium text-[var(--accent)] hover:bg-white/[0.04]"
                >
                  <span>Restore {hiddenCount} hidden {hiddenCount === 1 ? 'track' : 'tracks'}</span>
                  <IconChevronRight size={16} />
                </button>
              )}
            </div>
          </section>

          {/* Gem weekly recommendations */}
          <section className="space-y-2">
            <p className="px-2 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              Gem
            </p>
            <div className="coda-glass-soft rounded-[24px] px-4 py-3.5">
              <div className="flex items-start gap-3">
                <IconGem size={19} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-zinc-100">Weekly recommendations</p>
                  <p className="mt-0.5 text-[12px] text-zinc-400">
                    Song names are sent to Google.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setKeyDraft(geminiKey);
                  setEditingKey((v) => !v);
                }}
                aria-expanded={editingKey}
                className="coda-press mt-3 flex w-full items-center justify-between gap-3 text-left"
              >
                <span className="text-[14px] font-medium text-zinc-100">Gemini API key</span>
                <span className="rounded-full bg-white/[0.08] px-3 py-1 text-[12px] text-[var(--accent)]">
                  {geminiKey ? 'Saved' : 'Add'}
                </span>
              </button>
              {editingKey && (
                <form
                  className="mt-3 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSaveGeminiKey(keyDraft);
                    setEditingKey(false);
                  }}
                >
                  <input
                    type="password"
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                    placeholder="Paste your key"
                    aria-label="Gemini API key"
                    autoComplete="off"
                    spellCheck={false}
                    className="min-w-0 flex-1 rounded-full bg-white/[0.06] px-4 py-2 text-[13px] text-zinc-100 outline-none placeholder:text-zinc-500 focus:bg-white/[0.1]"
                  />
                  <button
                    type="submit"
                    className="coda-press rounded-full bg-[var(--accent)] px-4 py-2 text-[13px] font-medium text-[#111316]"
                  >
                    Save
                  </button>
                </form>
              )}
            </div>
          </section>

          {/* Tools */}
          <section className="space-y-2">
            <p className="px-2 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              Tools
            </p>
            <div className="coda-glass-soft divide-y divide-white/[0.06] rounded-[24px]">
              <button
                type="button"
                onClick={onOpenDuplicates}
                className="coda-press flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-white/[0.04]"
              >
                <span className="flex items-center gap-3">
                  <IconDuplicates size={19} className="text-zinc-300" />
                  <span className="text-[14px] font-medium text-zinc-100">Find duplicates</span>
                </span>
                <span className="flex items-center gap-2 text-[12px] text-zinc-400">
                  {duplicateCount > 0 && (
                    <span className="font-mono text-[var(--accent)]">{duplicateCount}</span>
                  )}
                  <IconChevronRight size={16} />
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenStats}
                className="coda-press flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-white/[0.04]"
              >
                <span className="flex items-center gap-3">
                  <IconStats size={19} className="text-zinc-300" />
                  <span className="text-[14px] font-medium text-zinc-100">Listening stats</span>
                </span>
                <IconChevronRight size={16} className="text-zinc-400" />
              </button>

              <div className="px-4 py-3.5">
                <div className="mb-2.5 flex items-center gap-3">
                  <IconBackup size={19} className="text-zinc-300" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-zinc-100">Backup and Restore</p>
                    <p className="text-[12px] text-zinc-500">
                      Single JSON file. Restore merges cleanly.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className="coda-press flex items-center justify-center gap-2 rounded-full bg-white/[0.08] py-2 text-[13px] font-medium text-zinc-100 hover:bg-white/[0.14]"
                  >
                    <IconDownload size={16} />
                    Export
                  </button>
                  <label className="coda-press flex cursor-pointer items-center justify-center gap-2 rounded-full bg-white/[0.08] py-2 text-[13px] font-medium text-zinc-100 hover:bg-white/[0.14]">
                    <IconBackup size={16} />
                    Restore
                    <input
                      type="file"
                      accept="application/json,.json"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onImportBackup(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenAndroidSource}
                className="coda-press flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-white/[0.04]"
              >
                <span className="flex items-center gap-3">
                  <IconCode size={19} className="text-zinc-300" />
                  <span className="text-[14px] font-medium text-zinc-100">
                    Android Kotlin source
                  </span>
                </span>
                <IconChevronRight size={16} className="text-zinc-400" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

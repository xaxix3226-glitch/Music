import { useState } from 'react';
import type { AccentPalette, CustomEqPreset, EqPresetId, EqSettings } from '../types/audio';
import { EQ_FREQ_LABELS, EQ_PRESETS, FIVE_BAND_INDICES, eqEngine } from '../lib/audioEngine';
import { ActionBottomSheet } from './ActionBottomSheet';
import { IconPlus, IconTrash } from './Icons';

interface EqualizerSheetProps {
  open: boolean;
  eq: EqSettings;
  accent: AccentPalette;
  onClose: () => void;
  onChange: (next: EqSettings) => void;
}

const PRESET_KEYS = Object.keys(EQ_PRESETS) as Exclude<EqPresetId, 'custom'>[];

export function EqualizerSheet({
  open,
  eq,
  accent,
  onClose,
  onChange,
}: EqualizerSheetProps) {
  const [namingPreset, setNamingPreset] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState('');

  const surroundSupported = eqEngine.supportsVirtualSurround();
  const indices = eq.bandMode === 10 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [...FIVE_BAND_INDICES];

  const handleBandChange = (idx: number, val: number) => {
    const nextBands = [...eq.bands];
    nextBands[idx] = val;
    onChange({
      ...eq,
      enabled: true,
      preset: 'custom',
      activeCustomPresetId: null,
      bands: nextBands,
    });
  };

  const handlePreset = (presetKey: Exclude<EqPresetId, 'custom'>) => {
    const preset = EQ_PRESETS[presetKey];
    onChange({
      ...eq,
      enabled: true,
      preset: presetKey,
      activeCustomPresetId: null,
      bands: [...preset.bands],
      bassBoost: preset.bassBoost,
    });
  };

  const handleApplyCustom = (cp: CustomEqPreset) => {
    onChange({
      ...eq,
      enabled: true,
      preset: 'custom',
      activeCustomPresetId: cp.id,
      bands: [...cp.bands],
      bassBoost: cp.bassBoost,
      virtualSurround: cp.virtualSurround,
    });
  };

  const handleSaveCustom = () => {
    const trimmed = presetNameInput.trim();
    if (!trimmed) return;
    const newPreset: CustomEqPreset = {
      id: `eq-custom-${Date.now()}`,
      name: trimmed.slice(0, 32),
      bands: [...eq.bands],
      bassBoost: eq.bassBoost,
      virtualSurround: eq.virtualSurround,
    };
    onChange({
      ...eq,
      enabled: true,
      preset: 'custom',
      activeCustomPresetId: newPreset.id,
      customPresets: [...eq.customPresets, newPreset],
    });
    setPresetNameInput('');
    setNamingPreset(false);
  };

  const handleDeleteCustom = (id: string) => {
    const nextList = eq.customPresets.filter((p) => p.id !== id);
    onChange({
      ...eq,
      activeCustomPresetId: eq.activeCustomPresetId === id ? null : eq.activeCustomPresetId,
      customPresets: nextList,
    });
  };

  const activeCustom =
    eq.preset === 'custom' && eq.activeCustomPresetId
      ? eq.customPresets.find((p) => p.id === eq.activeCustomPresetId)
      : null;

  const subtitle = eq.enabled
    ? activeCustom
      ? activeCustom.name
      : eq.preset === 'custom'
        ? 'Custom'
        : EQ_PRESETS[eq.preset]?.label ?? 'Flat'
    : 'Off';

  return (
    <ActionBottomSheet open={open} title="Equaliser" subtitle={subtitle} onClose={onClose}>
      <div className="space-y-4 px-3 pb-4 pt-2">
        {/* Enable switch & 5/10 band mode */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onChange({ ...eq, enabled: !eq.enabled })}
            className="flex items-center gap-3 rounded-full py-1.5 pr-3 text-left cursor-pointer"
            role="switch"
            aria-checked={eq.enabled}
          >
            <span
              className="relative flex h-7 w-12 items-center rounded-full p-1 transition-colors duration-250"
              style={{
                backgroundColor: eq.enabled ? accent.hex : 'rgba(255,255,255,0.14)',
              }}
            >
              <span
                className="h-5 w-5 rounded-full bg-white shadow transition-transform duration-250"
                style={{
                  transform: eq.enabled ? 'translateX(20px)' : 'translateX(0px)',
                }}
              />
            </span>
            <span className="text-[14px] font-medium text-[#ECECEF]">
              {eq.enabled ? 'Enabled' : 'Disabled'}
            </span>
          </button>

          <div className="flex items-center gap-1 rounded-full bg-white/[0.06] p-1">
            {([5, 10] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChange({ ...eq, bandMode: mode })}
                className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                  eq.bandMode === mode
                    ? 'bg-white/[0.16] text-white'
                    : 'text-[#9A9AA3] hover:text-white'
                }`}
              >
                {mode}-band
              </button>
            ))}
          </div>
        </div>

        {/* Built-in presets + named custom presets */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {PRESET_KEYS.map((key) => {
            const active = eq.enabled && eq.preset === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handlePreset(key)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? '' : 'bg-white/[0.06] text-[#B4B4BC] hover:bg-white/[0.1] hover:text-white'
                }`}
                style={active ? { backgroundColor: accent.hex, color: accent.inkHex } : undefined}
              >
                {EQ_PRESETS[key].label}
              </button>
            );
          })}

          {eq.customPresets.map((cp) => {
            const active = eq.enabled && eq.preset === 'custom' && eq.activeCustomPresetId === cp.id;
            return (
              <div key={cp.id} className="flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => handleApplyCustom(cp)}
                  className={`rounded-l-full py-1.5 pl-3.5 pr-2 text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? ''
                      : 'bg-white/[0.08] text-[#E4E4E7] hover:bg-white/[0.14]'
                  }`}
                  style={active ? { backgroundColor: accent.hex, color: accent.inkHex } : undefined}
                >
                  {cp.name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete preset ${cp.name}`}
                  onClick={() => handleDeleteCustom(cp.id)}
                  className={`rounded-r-full py-1.5 pl-1 pr-2.5 transition-colors cursor-pointer ${
                    active
                      ? 'opacity-80 hover:opacity-100'
                      : 'bg-white/[0.08] text-zinc-400 hover:bg-white/[0.16] hover:text-white'
                  }`}
                  style={active ? { backgroundColor: accent.hex, color: accent.inkHex } : undefined}
                >
                  <IconTrash size={12} />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setNamingPreset((v) => !v)}
            className="coda-press flex shrink-0 items-center gap-1 rounded-full border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-[12.5px] font-medium text-zinc-200 hover:bg-white/[0.12] cursor-pointer whitespace-nowrap"
          >
            <IconPlus size={13} />
            Save preset
          </button>
        </div>

        {/* Save named custom preset form */}
        {namingPreset && (
          <form
            className="flex items-center gap-2 rounded-2xl bg-white/[0.05] p-2"
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveCustom();
            }}
          >
            <input
              type="text"
              value={presetNameInput}
              onChange={(e) => setPresetNameInput(e.target.value)}
              placeholder="Preset name (e.g. Late Night)"
              autoFocus
              maxLength={32}
              className="min-w-0 flex-1 rounded-full bg-white/[0.06] px-3.5 py-2 text-[13px] text-white placeholder-zinc-500 outline-none focus:bg-white/[0.1]"
            />
            <button
              type="submit"
              disabled={!presetNameInput.trim()}
              className="coda-press rounded-full px-4 py-2 text-[12.5px] font-semibold disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: accent.hex, color: accent.inkHex }}
            >
              Save
            </button>
          </form>
        )}

        {/* Band sliders */}
        <div
          className={`grid gap-1.5 pt-2 ${eq.bandMode === 10 ? 'grid-cols-10' : 'grid-cols-5'}`}
        >
          {indices.map((bandIdx) => {
            const val = eq.bands[bandIdx] ?? 0;
            const pct = ((val + 12) / 24) * 100;
            return (
              <div key={bandIdx} className="flex flex-col items-center gap-2">
                <span className="font-mono text-[10px] tabular-nums text-[#8E8E98]">
                  {val > 0 ? `+${Math.round(val)}` : Math.round(val)}
                </span>
                <div className="relative flex h-28 w-full items-center justify-center">
                  <div className="pointer-events-none h-full w-1 overflow-hidden rounded-full bg-white/[0.1]">
                    <div
                      className="w-full rounded-full transition-all duration-150"
                      style={{
                        height: `${pct}%`,
                        marginTop: `${100 - pct}%`,
                        backgroundColor: eq.enabled ? accent.hex : '#52525b',
                      }}
                    />
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={val}
                    aria-label={`${EQ_FREQ_LABELS[bandIdx]} Hz`}
                    onChange={(e) => handleBandChange(bandIdx, parseFloat(e.target.value))}
                    className="absolute h-6 w-24 -rotate-90 cursor-pointer opacity-0"
                  />
                </div>
                <span className="font-mono text-[10.5px] text-[#9A9AA3]">
                  {EQ_FREQ_LABELS[bandIdx]}
                </span>
              </div>
            );
          })}
        </div>

        {/* Bass Boost */}
        <div className="pt-1">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-medium text-[#ECECEF]">Bass boost</span>
            <span className="font-mono text-[12px] tabular-nums text-[#9A9AA3]">
              {eq.bassBoost}%
            </span>
          </div>
          <div className="relative mt-2 flex h-7 items-center">
            <div className="pointer-events-none absolute inset-x-0 h-1 overflow-hidden rounded-full bg-white/[0.12]">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${eq.bassBoost}%`,
                  backgroundColor: eq.enabled ? accent.hex : '#52525b',
                }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={2}
              value={eq.bassBoost}
              aria-label="Bass boost"
              onChange={(e) =>
                onChange({
                  ...eq,
                  enabled: true,
                  preset: 'custom',
                  activeCustomPresetId: null,
                  bassBoost: parseInt(e.target.value, 10),
                })
              }
              className="coda-seek relative z-10"
            />
          </div>
        </div>

        {/* Virtual surround (hidden if unsupported on device) */}
        {surroundSupported && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.04] px-3.5 py-3">
            <div>
              <p className="text-[13.5px] font-medium text-[#ECECEF]">Virtual surround</p>
              <p className="text-[11.5px] text-[#8E8E98]">Subtle stereo widening</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={eq.virtualSurround}
              aria-label="Virtual surround"
              onClick={() =>
                onChange({
                  ...eq,
                  enabled: !eq.virtualSurround ? true : eq.enabled,
                  virtualSurround: !eq.virtualSurround,
                })
              }
              className="coda-press relative h-7 w-12 shrink-0 rounded-full p-1 transition-colors duration-250 cursor-pointer"
              style={{
                backgroundColor: eq.virtualSurround ? accent.hex : 'rgba(255,255,255,0.14)',
              }}
            >
              <span
                className="block h-5 w-5 rounded-full bg-white shadow transition-transform duration-250"
                style={{
                  transform: eq.virtualSurround ? 'translateX(20px)' : 'translateX(0px)',
                }}
              />
            </button>
          </div>
        )}
      </div>
    </ActionBottomSheet>
  );
}

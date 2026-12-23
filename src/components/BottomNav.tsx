import type { AccentPalette } from '../types/audio';
import { IconGem, IconHome, IconLibrary, IconPlaylist } from './Icons';

export type NavTab = 'home' | 'library' | 'gem' | 'playlists';

interface BottomNavProps {
  activeTab: NavTab;
  accent: AccentPalette;
  onSelect: (tab: NavTab) => void;
}

const ITEMS: { id: NavTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'library', label: 'Library' },
  { id: 'gem', label: 'Gem' },
  { id: 'playlists', label: 'Playlists' },
];

export function BottomNav({ activeTab, accent, onSelect }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.10] bg-[#141029]/84 backdrop-blur-[20px]"
      style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto grid max-w-3xl grid-cols-4 px-2.5 pt-1.5 lg:max-w-5xl">
        {ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className="coda-press flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-full py-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35"
            >
              <span
                className="flex h-8 w-16 items-center justify-center rounded-full transition-colors duration-200"
                style={{
                  backgroundColor: active
                    ? `rgba(${accent.rgb}, 0.24)`
                    : 'transparent',
                  color: active ? '#F3F0FF' : '#A9A2C8',
                }}
              >
                {item.id === 'home' && <IconHome size={22} filled={active} />}
                {item.id === 'library' && <IconLibrary size={22} filled={active} />}
                {item.id === 'gem' && (
                  <IconGem
                    size={21}
                    filled={active}
                    style={active ? { color: accent.hex } : undefined}
                  />
                )}
                {item.id === 'playlists' && <IconPlaylist size={22} filled={active} />}
              </span>
              <span
                className={`text-[12px] font-medium leading-none transition-colors duration-200 ${
                  active ? 'text-[#F3F0FF]' : 'text-[#A9A2C8]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

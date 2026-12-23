export type SonoraThemeId =
  | 'aurora'
  | 'lagoon'
  | 'plum'
  | 'emerald'
  | 'sapphire'
  | 'ruby'
  | 'silver'
  | 'pearl';

export interface SonoraThemeSpec {
  id: SonoraThemeId;
  name: string;
  background: string;
  accent: string;
  accentRgb: string;
  secondAccent: string;
  secondAccentRgb: string;
  text: string;
  muted: string;
  glassBg: string;
  glassBorder: string;
  isLight: boolean;
  pattern:
    | 'aurora_arcs'
    | 'rings'
    | 'large_circles'
    | 'diagonal_bands'
    | 'dot_field'
    | 'sunset_glow'
    | 'brushed_lines'
    | 'soft_clouds';
}

export const SONORA_THEMES: Record<SonoraThemeId, SonoraThemeSpec> = {
  aurora: {
    id: 'aurora',
    name: 'Aurora',
    background: '#141029',
    accent: '#9D8CFF',
    accentRgb: '157, 140, 255',
    secondAccent: '#62E6CF',
    secondAccentRgb: '98, 230, 207',
    text: '#F3F0FF',
    muted: '#A9A2C8',
    glassBg: 'rgba(255, 255, 255, 0.08)',
    glassBorder: 'rgba(255, 255, 255, 0.10)',
    isLight: false,
    pattern: 'aurora_arcs',
  },
  lagoon: {
    id: 'lagoon',
    name: 'Lagoon',
    background: '#061F26',
    accent: '#4FD1E0',
    accentRgb: '79, 209, 224',
    secondAccent: '#B8F2A1',
    secondAccentRgb: '184, 242, 161',
    text: '#F3F0FF',
    muted: '#9AB8BE',
    glassBg: 'rgba(255, 255, 255, 0.08)',
    glassBorder: 'rgba(255, 255, 255, 0.10)',
    isLight: false,
    pattern: 'rings',
  },
  plum: {
    id: 'plum',
    name: 'Plum',
    background: '#22101F',
    accent: '#FF8FB8',
    accentRgb: '255, 143, 184',
    secondAccent: '#C3A6FF',
    secondAccentRgb: '195, 166, 255',
    text: '#F3F0FF',
    muted: '#C0A4B8',
    glassBg: 'rgba(255, 255, 255, 0.08)',
    glassBorder: 'rgba(255, 255, 255, 0.10)',
    isLight: false,
    pattern: 'large_circles',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald',
    background: '#07160F',
    accent: '#4ADE9D',
    accentRgb: '74, 222, 157',
    secondAccent: '#E8D9A0',
    secondAccentRgb: '232, 217, 160',
    text: '#F3F0FF',
    muted: '#98B8AA',
    glassBg: 'rgba(255, 255, 255, 0.08)',
    glassBorder: 'rgba(255, 255, 255, 0.10)',
    isLight: false,
    pattern: 'diagonal_bands',
  },
  sapphire: {
    id: 'sapphire',
    name: 'Sapphire',
    background: '#0A1330',
    accent: '#6EA8FF',
    accentRgb: '110, 168, 255',
    secondAccent: '#C9D8FF',
    secondAccentRgb: '201, 216, 255',
    text: '#F3F0FF',
    muted: '#9FB0D6',
    glassBg: 'rgba(255, 255, 255, 0.08)',
    glassBorder: 'rgba(255, 255, 255, 0.10)',
    isLight: false,
    pattern: 'dot_field',
  },
  ruby: {
    id: 'ruby',
    name: 'Ruby',
    background: '#1F0A12',
    accent: '#FF6B81',
    accentRgb: '255, 107, 129',
    secondAccent: '#FFC2D1',
    secondAccentRgb: '255, 194, 209',
    text: '#F3F0FF',
    muted: '#C79FA8',
    glassBg: 'rgba(255, 255, 255, 0.08)',
    glassBorder: 'rgba(255, 255, 255, 0.10)',
    isLight: false,
    pattern: 'sunset_glow',
  },
  silver: {
    id: 'silver',
    name: 'Silver',
    background: '#15171C',
    accent: '#DFE4EE',
    accentRgb: '223, 228, 238',
    secondAccent: '#8D99B3',
    secondAccentRgb: '141, 153, 179',
    text: '#F3F0FF',
    muted: '#A3AAB9',
    glassBg: 'rgba(255, 255, 255, 0.08)',
    glassBorder: 'rgba(255, 255, 255, 0.10)',
    isLight: false,
    pattern: 'brushed_lines',
  },
  pearl: {
    id: 'pearl',
    name: 'Pearl',
    background: '#F3F1F8',
    accent: '#5B45C9',
    accentRgb: '91, 69, 201',
    secondAccent: '#0F8F86',
    secondAccentRgb: '15, 143, 134',
    text: '#16122B',
    muted: '#5D567A',
    glassBg: 'rgba(255, 255, 255, 0.65)',
    glassBorder: 'rgba(22, 18, 43, 0.10)',
    isLight: true,
    pattern: 'soft_clouds',
  },
};

export const DEFAULT_SONORA_THEME: SonoraThemeSpec = SONORA_THEMES.aurora;

/**
 * Generates a rich, deterministic gradient unique to a song based on its title.
 * Used whenever no real or found cover artwork is available.
 */
export function getUniqueSongGradient(title: string): {
  background: string;
  orbColor: string;
  baseHex: string;
} {
  let h = 2166136261;
  const s = (title || 'Sonora').trim().toLowerCase();
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hash = h >>> 0;
  const hue1 = hash % 360;
  const hue2 = (hue1 + 38 + ((hash >>> 8) % 44)) % 360;
  const angle = 115 + ((hash >>> 16) % 130);
  const sat1 = 56 + ((hash >>> 20) % 18);
  const light1 = 48 + ((hash >>> 24) % 12);
  const sat2 = 52 + ((hash >>> 12) % 20);
  const light2 = 34 + ((hash >>> 4) % 12);

  return {
    background: `linear-gradient(${angle}deg, hsl(${hue1}, ${sat1}%, ${light1}%) 0%, hsl(${hue2}, ${sat2}%, ${light2}%) 100%)`,
    orbColor: `hsla(${(hue1 + 20) % 360}, 78%, 78%, 0.34)`,
    baseHex: `hsl(${hue1}, ${sat1}%, ${light1}%)`,
  };
}

/** Returns CSS backgroundImage representing the theme's signature subtle pattern. */
export function getThemePatternStyle(theme: SonoraThemeSpec): string {
  switch (theme.pattern) {
    case 'rings':
      return `repeating-radial-gradient(circle at 82% 22%, rgba(${theme.accentRgb}, 0.08) 0 1px, transparent 1px 44px)`;
    case 'large_circles':
      return `radial-gradient(circle at 88% 18%, rgba(${theme.accentRgb}, 0.14) 0%, transparent 42%), radial-gradient(circle at 12% 72%, rgba(${theme.secondAccentRgb}, 0.11) 0%, transparent 44%)`;
    case 'diagonal_bands':
      return `repeating-linear-gradient(135deg, rgba(${theme.accentRgb}, 0.05) 0 28px, transparent 28px 64px)`;
    case 'dot_field':
      return `radial-gradient(rgba(${theme.secondAccentRgb}, 0.14) 1.2px, transparent 1.2px)`;
    case 'sunset_glow':
      return `radial-gradient(ellipse 80% 55% at 50% 0%, rgba(${theme.accentRgb}, 0.24) 0%, rgba(${theme.secondAccentRgb}, 0.08) 40%, transparent 72%)`;
    case 'brushed_lines':
      return `repeating-linear-gradient(0deg, rgba(${theme.accentRgb}, 0.03) 0 1px, transparent 1px 6px)`;
    case 'soft_clouds':
      return `radial-gradient(circle at 20% 10%, rgba(${theme.accentRgb}, 0.14) 0%, transparent 45%), radial-gradient(circle at 85% 28%, rgba(${theme.secondAccentRgb}, 0.12) 0%, transparent 40%)`;
    case 'aurora_arcs':
    default:
      return `radial-gradient(ellipse 72% 48% at 15% -5%, rgba(${theme.accentRgb}, 0.18) 0%, transparent 65%), radial-gradient(ellipse 65% 45% at 92% 18%, rgba(${theme.secondAccentRgb}, 0.12) 0%, transparent 64%)`;
  }
}

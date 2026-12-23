import type { AccentPalette } from '../types/audio';

const paletteCache = new Map<string, AccentPalette>();

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (h < 60) {
    rn = c; gn = x; bn = 0;
  } else if (h < 120) {
    rn = x; gn = c; bn = 0;
  } else if (h < 180) {
    rn = 0; gn = c; bn = x;
  } else if (h < 240) {
    rn = 0; gn = x; bn = c;
  } else if (h < 300) {
    rn = x; gn = 0; bn = c;
  } else {
    rn = c; gn = 0; bn = x;
  }

  return [
    Math.round((rn + m) * 255),
    Math.round((gn + m) * 255),
    Math.round((bn + m) * 255),
  ];
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(r: number, g: number, b: number): number {
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export function contrastRatio(hexA: string, hexB: string): number {
  const [ar, ag, ab] = hexToRgb(hexA);
  const [br, bg, bb] = hexToRgb(hexB);
  const l1 = relativeLuminance(ar, ag, ab);
  const l2 = relativeLuminance(br, bg, bb);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Normalizes an extracted color so it remains readable on both dark Aurora/charcoal
 * surfaces and the light Pearl (#F3F1F8) theme while avoiding orange-and-black.
 */
export function buildAccentPalette(
  r: number,
  g: number,
  b: number,
  isLightSurface = false
): AccentPalette {
  let [h, s, l] = rgbToHsl(r, g, b);

  // Guard against orange-on-black aesthetic (hue ~12..46 with noticeable saturation)
  if (h >= 12 && h <= 46 && s > 0.14) {
    h = h < 28 ? 342 : 196;
    s = Math.min(s, 0.38);
  }

  s = Math.max(0.2, Math.min(isLightSurface ? 0.62 : 0.46, s * 1.15));
  if (isLightSurface) {
    // Keep accent deep enough for >= 4.5:1 text/icon contrast on Pearl (#F3F1F8)
    l = Math.max(0.28, Math.min(0.42, l > 0.42 ? 0.36 : l));
  } else {
    // Ensure comfortable legibility over deep Aurora/charcoal backgrounds
    l = Math.max(0.58, Math.min(0.76, l < 0.5 ? 0.66 : l));
  }

  const [nr, ng, nb] = hslToRgb(h, s, l);
  const hex = toHex(nr, ng, nb);
  const darkInk = '#101214';
  const lightInk = '#F6F5FA';
  const inkHex = contrastRatio(hex, darkInk) >= contrastRatio(hex, lightInk) ? darkInk : lightInk;

  return {
    hex,
    rgb: `${nr}, ${ng}, ${nb}`,
    inkHex,
    softRgba: `rgba(${nr}, ${ng}, ${nb}, ${isLightSurface ? 0.14 : 0.16})`,
  };
}

export function paletteFromHex(hex: string, isLightSurface = false): AccentPalette {
  const [r, g, b] = hexToRgb(hex);
  return buildAccentPalette(r, g, b, isLightSurface);
}

/**
 * Extracts a single calm accent color from an artwork image URL using a tiny
 * 36x36 offscreen canvas so it stays lightweight even on low-end hardware.
 */
export async function extractAccentFromArtwork(
  imageUrl: string | null,
  fallbackHex: string,
  isLightSurface = false
): Promise<AccentPalette> {
  if (!imageUrl) {
    return paletteFromHex(fallbackHex, isLightSurface);
  }

  const cacheKey = `${imageUrl}|${isLightSurface ? 'light' : 'dark'}`;
  const cached = paletteCache.get(cacheKey);
  if (cached) return cached;

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = imageUrl;
    });

    const size = 36;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return paletteFromHex(fallbackHex, isLightSurface);

    // Crop inward by 16% on each side to ignore any print frame or border
    const sx = img.naturalWidth * 0.16;
    const sy = img.naturalHeight * 0.16;
    const sw = img.naturalWidth * 0.68;
    const sh = img.naturalHeight * 0.68;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);

    const { data } = ctx.getImageData(0, 0, size, size);

    // Bucket into 12 hue slices weighted by saturation & mid-tone suitability
    const buckets = Array.from({ length: 12 }, () => ({
      weight: 0,
      r: 0,
      g: 0,
      b: 0,
    }));

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 200) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const [h, s, l] = rgbToHsl(r, g, b);

      // Ignore near-black, near-white, and desaturated noise
      if (l < 0.14 || l > 0.88) continue;

      const midtoneBoost = 1 - Math.abs(l - 0.52) * 1.3;
      const orangePenalty = h >= 12 && h <= 46 && s > 0.18 ? 0.2 : 1;
      const weight = (s * 2.2 + 0.08) * Math.max(0.15, midtoneBoost) * orangePenalty;
      const bucketIdx = Math.floor((((h % 360) + 360) % 360) / 30);
      const bucket = buckets[bucketIdx];
      bucket.weight += weight;
      bucket.r += r * weight;
      bucket.g += g * weight;
      bucket.b += b * weight;
    }

    let best = buckets[0];
    for (const bucket of buckets) {
      if (bucket.weight > best.weight) best = bucket;
    }

    const palette =
      best.weight > 0.1
        ? buildAccentPalette(
            Math.round(best.r / best.weight),
            Math.round(best.g / best.weight),
            Math.round(best.b / best.weight),
            isLightSurface
          )
        : paletteFromHex(fallbackHex, isLightSurface);

    paletteCache.set(cacheKey, palette);
    return palette;
  } catch {
    const fallback = paletteFromHex(fallbackHex, isLightSurface);
    paletteCache.set(cacheKey, fallback);
    return fallback;
  }
}

import type { Track } from '../types/audio';
import { cleanTrackMetadata } from './metadataCleaner';

interface SampleBlueprint {
  id: string;
  fileName: string;
  rawTitle?: string;
  rawArtist?: string;
  rawAlbum?: string;
  artworkUrl: string;
  artworkScale?: string;
  formatLabel: string;
  bitrateLabel: string;
  fallbackAccent: string;
  /** Audio clip seconds synthesized into WAV */
  clipSec: number;
  /** Displayed logical duration in seconds (matches clipSec for music, >=600s for sample podcasts) */
  durationSec: number;
  virtualLoop?: boolean;
  /** Chord progression frequencies in Hz for gentle ambient Rhodes synthesis */
  chords: number[][];
  tempoBpm: number;
  folderPath: string;
  fileSize: number;
  genre: string;
  year: number;
}

const SAMPLE_BLUEPRINTS: SampleBlueprint[] = [
  {
    id: 'sample-harbour-lights',
    fileName: '01_Nora_Halstead_-_Harbour_Lights_(Official_Video)_(256k).mp3',
    rawTitle: '01_Nora_Halstead_-_Harbour_Lights_(Official_Video)_(256k)',
    rawArtist: '<unknown>',
    rawAlbum: '<unknown>',
    artworkUrl: '/src/assets/images/album_harbour_lights_1797957144008.jpg',
    artworkScale: 'scale-[1.22]',
    formatLabel: 'FLAC',
    bitrateLabel: '920 kbps',
    fallbackAccent: '#6fa4b8',
    clipSec: 36,
    durationSec: 222, // 3:42
    virtualLoop: true,
    chords: [
      [146.83, 220.0, 261.63, 329.63],
      [130.81, 196.0, 246.94, 293.66],
      [110.0, 164.81, 196.0, 246.94],
      [116.54, 174.61, 220.0, 261.63],
    ],
    tempoBpm: 64,
    folderPath: '/Music/Nora Halstead/Harbour Lights',
    fileSize: 25_142_080,
    genre: 'Ambient',
    year: 2024,
  },
  {
    id: 'sample-harbour-lights-copy',
    fileName: 'Nora Halstead - Harbour Lights (Lyrics).mp3',
    rawTitle: 'Nora Halstead - Harbour Lights (Lyrics)',
    rawArtist: '<unknown>',
    rawAlbum: 'Downloads',
    artworkUrl: '/src/assets/images/album_harbour_lights_1797957144008.jpg',
    artworkScale: 'scale-[1.22]',
    formatLabel: 'MP3',
    bitrateLabel: '256 kbps',
    fallbackAccent: '#6fa4b8',
    clipSec: 36,
    durationSec: 223, // within 2s of 222s so Find duplicates detects it
    virtualLoop: true,
    chords: [
      [146.83, 220.0, 261.63, 329.63],
      [130.81, 196.0, 246.94, 293.66],
      [110.0, 164.81, 196.0, 246.94],
      [116.54, 174.61, 220.0, 261.63],
    ],
    tempoBpm: 64,
    folderPath: '/Music/Downloads',
    fileSize: 7_184_512,
    genre: 'Ambient',
    year: 2024,
  },
  {
    id: 'sample-moss-echo',
    fileName: 'tomas_berg_-_fern_and_glass_[Lyrics]_(320kbps).mp3',
    rawTitle: 'fern_and_glass (Lyric Video)',
    rawArtist: 'tomas_berg',
    rawAlbum: 'northern_rooms',
    artworkUrl: '/src/assets/images/album_moss_echo_1797957143869.jpg',
    formatLabel: 'MP3',
    bitrateLabel: '320 kbps',
    fallbackAccent: '#86a38d',
    clipSec: 34,
    durationSec: 254, // 4:14
    virtualLoop: true,
    chords: [
      [164.81, 246.94, 293.66, 369.99],
      [130.81, 196.0, 246.94, 329.63],
      [123.47, 185.0, 220.0, 293.66],
      [146.83, 220.0, 261.63, 329.63],
    ],
    tempoBpm: 60,
    folderPath: '/Music/Tomas Berg/Northern Rooms',
    fileSize: 10_184_320,
    genre: 'Indie',
    year: 2022,
  },
  {
    id: 'sample-cobalt-nocturne',
    fileName: '03. kaito ren - cobalt nocturne (official audio) [HD].flac',
    rawTitle: '<unknown>',
    rawArtist: 'Unknown Artist',
    rawAlbum: 'Late Tide',
    artworkUrl: '/src/assets/images/album_cobalt_nocturne_1797957143963.jpg',
    artworkScale: 'scale-[1.09]',
    formatLabel: 'FLAC',
    bitrateLabel: '1,048 kbps',
    fallbackAccent: '#7e99c9',
    clipSec: 38,
    durationSec: 318, // 5:18
    virtualLoop: true,
    chords: [
      [110.0, 164.81, 220.0, 261.63],
      [174.61, 220.0, 261.63, 329.63],
      [130.81, 196.0, 246.94, 293.66],
      [123.47, 196.0, 246.94, 293.66],
    ],
    tempoBpm: 58,
    folderPath: '/Music/Kaito Ren/Late Tide',
    fileSize: 41_680_440,
    genre: 'Jazz',
    year: 2025,
  },
  {
    id: 'sample-dusty-plum',
    fileName: 'Sable_Choir_-_After_Dusk_(Lyrics)_256k.m4a',
    rawTitle: 'Sable_Choir_-_After_Dusk_(Lyrics)',
    rawArtist: '<unknown>',
    rawAlbum: 'Quiet Weather',
    artworkUrl: '/src/assets/images/album_dusty_plum_1797957144184.jpg',
    artworkScale: 'scale-[1.09]',
    formatLabel: 'M4A',
    bitrateLabel: '256 kbps',
    fallbackAccent: '#b390ab',
    clipSec: 35,
    durationSec: 204, // 3:24
    virtualLoop: true,
    chords: [
      [138.59, 207.65, 246.94, 311.13],
      [110.0, 164.81, 207.65, 246.94],
      [123.47, 185.0, 246.94, 311.13],
      [164.81, 246.94, 311.13, 369.99],
    ],
    tempoBpm: 62,
    folderPath: '/Music/Sable Choir/Quiet Weather',
    fileSize: 6_542_810,
    genre: 'Classical',
    year: 2021,
  },
  {
    id: 'sample-mineral-jade',
    fileName: '05_Hana_Mori_-_Still_Water_Study_(Official_Music_Video).mp3',
    rawTitle: 'Still_Water_Study (256k)',
    rawArtist: 'Hana_Mori',
    rawAlbum: 'Ceramic Hours',
    artworkUrl: '/src/assets/images/album_mineral_jade_1797957144128.jpg',
    formatLabel: 'MP3',
    bitrateLabel: '256 kbps',
    fallbackAccent: '#7eb2a8',
    clipSec: 33,
    durationSec: 288, // 4:48
    virtualLoop: true,
    chords: [
      [146.83, 220.0, 277.18, 329.63],
      [123.47, 185.0, 220.0, 293.66],
      [196.0, 246.94, 293.66, 369.99],
      [164.81, 220.0, 277.18, 329.63],
    ],
    tempoBpm: 66,
    folderPath: '/Music/Hana Mori/Ceramic Hours',
    fileSize: 9_218_100,
    genre: 'Electronic',
    year: 2023,
  },
  {
    id: 'sample-interlude',
    fileName: '06_Elias_Venn_-_Rain_Prelude_(Audio).mp3',
    rawTitle: 'Rain_Prelude',
    rawArtist: 'Elias_Venn',
    rawAlbum: 'Glass Notes',
    artworkUrl: '/src/assets/images/album_silver_rain_1797957146375.jpg',
    formatLabel: 'MP3',
    bitrateLabel: '192 kbps',
    fallbackAccent: '#8db4c9',
    clipSec: 24,
    durationSec: 78, // 1:18 (short track so "Ignore shorter than" filter shows clearly)
    virtualLoop: true,
    chords: [
      [130.81, 196.0, 233.08, 293.66],
      [155.56, 196.0, 233.08, 293.66],
    ],
    tempoBpm: 54,
    folderPath: '/Music/Elias Venn/Glass Notes',
    fileSize: 1_892_400,
    genre: 'Classical',
    year: 2020,
  },
  // Two long-form episodes (>= 10 min) detected automatically as podcasts
  {
    id: 'podcast-field-notes',
    fileName: 'North_Sound_Radio_-_Ep_14_Designing_Quiet_Spaces_(128k).mp3',
    rawTitle: 'Ep_14_Designing_Quiet_Spaces',
    rawArtist: 'North_Sound_Radio',
    rawAlbum: 'Podcasts',
    artworkUrl: '/src/assets/images/album_mineral_jade_1797957144128.jpg',
    formatLabel: 'MP3',
    bitrateLabel: '128 kbps',
    fallbackAccent: '#7eb2a8',
    clipSec: 32,
    durationSec: 1120, // 18:40
    virtualLoop: true,
    chords: [
      [110.0, 164.81, 220.0, 246.94],
      [130.81, 164.81, 196.0, 246.94],
      [123.47, 185.0, 220.0, 293.66],
      [146.83, 196.0, 220.0, 293.66],
    ],
    tempoBpm: 50,
    folderPath: '/Podcasts/North Sound Radio',
    fileSize: 17_920_000,
    genre: 'Podcast',
    year: 2025,
  },
  {
    id: 'podcast-midnight-tape',
    fileName: 'Analog_Journal_-_Ep_09_Tape_Loops_and_Slow_Listening.mp3',
    rawTitle: 'Ep_09_Tape_Loops_and_Slow_Listening',
    rawArtist: 'Analog_Journal',
    rawAlbum: 'Podcasts',
    artworkUrl: '/src/assets/images/album_cobalt_nocturne_1797957143963.jpg',
    artworkScale: 'scale-[1.09]',
    formatLabel: 'M4A',
    bitrateLabel: '128 kbps',
    fallbackAccent: '#7e99c9',
    clipSec: 30,
    durationSec: 1695, // 28:15
    virtualLoop: true,
    chords: [
      [98.0, 146.83, 196.0, 220.0],
      [110.0, 164.81, 196.0, 261.63],
      [123.47, 146.83, 185.0, 246.94],
      [130.81, 196.0, 246.94, 293.66],
    ],
    tempoBpm: 48,
    folderPath: '/Podcasts/Analog Journal',
    fileSize: 27_140_000,
    genre: 'Podcast',
    year: 2024,
  },
];

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Generates a warm, mellow ambient chord-pad WAV blob entirely client-side so
 * bundled tracks and podcasts play real audio immediately with zero external URLs.
 */
function synthesizeAmbientWav(bp: SampleBlueprint): string {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * bp.clipSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const chordLen = bp.clipSec / (bp.chords.length * 2);
  const twoPi = Math.PI * 2;
  const arpPeriod = 60 / bp.tempoBpm;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.floor(t / chordLen) % bp.chords.length;
    const localT = t % chordLen;
    const chord = bp.chords[chordIdx];

    const fadeIn = Math.min(1, localT / 0.85);
    const fadeOut = Math.min(1, (chordLen - localT) / 1.05);
    const masterFadeIn = Math.min(1, t / 0.4);
    const masterFadeOut = Math.min(1, (bp.clipSec - t) / 0.6);
    const env =
      Math.sin(fadeIn * Math.PI * 0.5) *
      Math.sin(fadeOut * Math.PI * 0.5) *
      masterFadeIn *
      masterFadeOut;

    let sample = 0;
    for (let v = 0; v < chord.length; v++) {
      const f = chord[v];
      const tremolo = 0.88 + 0.12 * Math.sin(twoPi * (0.28 + v * 0.07) * t);
      const weight = v === 0 ? 0.34 : 0.17;
      sample += Math.sin(twoPi * f * t) * weight * tremolo;
      sample += Math.sin(twoPi * (f * 1.003) * t + v) * (weight * 0.35);
      sample += Math.sin(twoPi * (f * 2) * t) * (weight * 0.09) * Math.exp(-localT * 0.8);
    }

    const beatIndex = Math.floor(t / arpPeriod);
    const beatT = t % arpPeriod;
    const arpNote = chord[beatIndex % chord.length] * 2;
    const pluckEnv = Math.min(1, beatT / 0.025) * Math.exp(-beatT * 2.4);
    sample += Math.sin(twoPi * arpNote * t) * 0.11 * pluckEnv;

    const finalVal = Math.max(-0.92, Math.min(0.92, sample * env * 0.6));
    view.setInt16(44 + i * 2, Math.round(finalVal * 32767), true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

export function createSampleTracks(): Track[] {
  const baseTime = Date.now() - 1000 * 60 * 60 * 24 * 14;
  return SAMPLE_BLUEPRINTS.map((bp, idx) => {
    const cleaned = cleanTrackMetadata({
      fileName: bp.fileName,
      rawTitle: bp.rawTitle,
      rawArtist: bp.rawArtist,
      rawAlbum: bp.rawAlbum,
    });

    return {
      id: bp.id,
      fileName: bp.fileName,
      rawTitle: bp.rawTitle,
      rawArtist: bp.rawArtist,
      rawAlbum: bp.rawAlbum,
      title: cleaned.title,
      artist: cleaned.artist,
      album: cleaned.album,
      duration: bp.durationSec,
      artworkUrl: bp.artworkUrl,
      hasArtwork: true,
      artworkScale: bp.artworkScale,
      audioUrl: synthesizeAmbientWav(bp),
      virtualLoop: bp.virtualLoop,
      source: 'sample',
      formatLabel: bp.formatLabel,
      bitrateLabel: bp.bitrateLabel,
      fallbackAccent: bp.fallbackAccent,
      addedAt: baseTime + (SAMPLE_BLUEPRINTS.length - idx) * 1000 * 60 * 60 * 36,
      modifiedAt: baseTime + (idx + 1) * 1000 * 60 * 60 * 24,
      genre: bp.genre,
      year: bp.year,
      folderPath: bp.folderPath,
      fileSize: bp.fileSize,
    };
  });
}

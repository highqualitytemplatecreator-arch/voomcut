import type {CaptionPreset} from '../types/editor';
import {encodeAudioBufferToWavBlob} from './audioEngine';

export interface BuiltInMusicTrack {
  id: string;
  title: string;
  genre: string;
  bpm: number;
  duration: number;
}

export const BUILT_IN_MUSIC_TRACKS: BuiltInMusicTrack[] = [
  {
    id: 'lofi-sunset',
    title: 'Lo-Fi Sunset Groove',
    genre: 'Chill',
    bpm: 84,
    duration: 10,
  },
  {
    id: 'neon-synth',
    title: 'Neon Synthwave Pulse',
    genre: 'Electronic',
    bpm: 118,
    duration: 10,
  },
  {
    id: 'upbeat-vlog',
    title: 'Upbeat Creator Vlog',
    genre: 'Pop',
    bpm: 120,
    duration: 10,
  },
  {
    id: 'acoustic-breeze',
    title: 'Acoustic Pluck Bed',
    genre: 'Acoustic',
    bpm: 96,
    duration: 10,
  },
  {
    id: 'cinema-riser',
    title: 'Cinematic Trailer Bed',
    genre: 'Drama',
    bpm: 90,
    duration: 8,
  },
];

const cachedMusicBlobs = new Map<string, Blob>();

/**
 * Generates royalty-free procedural stereo WAV background music loops offline.
 */
export async function generateMusicLoopWavBlob(
  trackId: string
): Promise<{blob: Blob; duration: number; title: string}> {
  const meta =
    BUILT_IN_MUSIC_TRACKS.find((t) => t.id === trackId) ??
    BUILT_IN_MUSIC_TRACKS[0];

  const existing = cachedMusicBlobs.get(meta.id);
  if (existing) {
    return {blob: existing, duration: meta.duration, title: meta.title};
  }

  const sampleRate = 44100;
  const duration = meta.duration;
  const length = Math.floor(sampleRate * duration);
  const offline = new OfflineAudioContext(2, length, sampleRate);
  const beatSec = 60 / meta.bpm;

  const master = offline.createGain();
  master.gain.setValueAtTime(0.45, 0);
  master.connect(offline.destination);

  const chordSets: Record<string, number[][]> = {
    'lofi-sunset': [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 392.0],
    ],
    'neon-synth': [
      [130.81, 196.0, 261.63, 311.13],
      [116.54, 174.61, 233.08, 293.66],
      [103.83, 155.56, 207.65, 261.63],
      [116.54, 174.61, 233.08, 293.66],
    ],
    'upbeat-vlog': [
      [261.63, 329.63, 392.0],
      [196.0, 246.94, 392.0],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 349.23],
    ],
    'acoustic-breeze': [
      [293.66, 369.99, 440.0],
      [246.94, 293.66, 369.99],
      [196.0, 246.94, 293.66],
      [220.0, 277.18, 329.63],
    ],
    'cinema-riser': [
      [110.0, 164.81, 220.0],
      [110.0, 174.61, 220.0],
      [98.0, 146.83, 196.0],
      [110.0, 164.81, 220.0],
    ],
  };

  const chords = chordSets[meta.id] ?? chordSets['lofi-sunset'];
  const barDur = beatSec * 4;

  // Chords / pads / arpeggios
  for (let barStart = 0, barIdx = 0; barStart < duration; barStart += barDur, barIdx++) {
    const freqs = chords[barIdx % chords.length];
    const span = Math.min(barDur, duration - barStart);
    freqs.forEach((f, voiceIdx) => {
      const osc = offline.createOscillator();
      osc.type =
        meta.id === 'neon-synth'
          ? 'sawtooth'
          : meta.id === 'acoustic-breeze'
            ? 'triangle'
            : 'sine';
      osc.frequency.setValueAtTime(f, barStart);

      const filter = offline.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(
        meta.id === 'neon-synth' ? 1400 : 950,
        barStart
      );

      const gain = offline.createGain();
      const startTime =
        meta.id === 'acoustic-breeze'
          ? Math.min(duration - 0.05, barStart + voiceIdx * (beatSec * 0.25))
          : barStart;
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.14 / freqs.length, startTime + 0.08);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        Math.min(duration, barStart + span)
      );

      osc.connect(filter).connect(gain).connect(master);
      osc.start(startTime);
      osc.stop(Math.min(duration, barStart + span + 0.02));
    });
  }

  // Kick & hi-hat groove so Beat Sync detects real rhythmic transients
  for (let t = 0, step = 0; t < duration - 0.08; t += beatSec / 2, step++) {
    const isKick = step % 2 === 0;
    if (isKick && meta.id !== 'cinema-riser') {
      const kick = offline.createOscillator();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(118, t);
      kick.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      const kGain = offline.createGain();
      kGain.gain.setValueAtTime(0.55, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      kick.connect(kGain).connect(master);
      kick.start(t);
      kick.stop(t + 0.19);
    }

    // Crisp transient tick on off-beats / snares
    if (step % 4 === 2 || meta.id === 'upbeat-vlog' || meta.id === 'neon-synth') {
      const hat = offline.createOscillator();
      hat.type = 'triangle';
      hat.frequency.setValueAtTime(step % 4 === 2 ? 420 : 2800, t);
      const hGain = offline.createGain();
      hGain.gain.setValueAtTime(step % 4 === 2 ? 0.18 : 0.08, t);
      hGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      hat.connect(hGain).connect(master);
      hat.start(t);
      hat.stop(t + 0.07);
    }
  }

  const rendered = await offline.startRendering();
  const blob = encodeAudioBufferToWavBlob(rendered);
  cachedMusicBlobs.set(meta.id, blob);
  return {blob, duration, title: meta.title};
}

export const TTS_VOICES: {
  id: 'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Fenrir';
  label: string;
  tone: string;
}[] = [
  {id: 'Kore', label: 'Kore', tone: 'Warm Studio'},
  {id: 'Puck', label: 'Puck', tone: 'Upbeat Creator'},
  {id: 'Zephyr', label: 'Zephyr', tone: 'Bright Narrator'},
  {id: 'Charon', label: 'Charon', tone: 'Deep Trailer'},
  {id: 'Fenrir', label: 'Fenrir', tone: 'Bold Promo'},
];

export const CURATED_STICKER_PRESETS: {
  id: string;
  label: string;
  svg: string;
}[] = [
  {
    id: 'stk-subscribe',
    label: 'Follow Badge',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FF6B00"/><stop offset="100%" stop-color="#FF2E93"/></linearGradient></defs><rect x="10" y="16" width="300" height="88" rx="44" fill="url(#g1)" stroke="#FFFFFF" stroke-width="5"/><polygon points="58,42 58,78 90,60" fill="#FFFFFF"/><text x="195" y="70" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="30" fill="#FFFFFF">FOLLOW</text></svg>`,
  },
  {
    id: 'stk-fire',
    label: 'Fire Hype',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><path d="M92 14C92 14 138 56 138 104C138 134 116 158 88 158C58 158 38 135 38 106C38 80 56 58 66 46C66 46 66 72 80 80C76 54 92 14 92 14Z" fill="#FF6B00" stroke="#FFF" stroke-width="6"/><path d="M90 70C90 70 112 92 112 114C112 130 100 142 88 142C76 142 66 131 66 116C66 100 78 88 90 70Z" fill="#FFCC00"/></svg>`,
  },
  {
    id: 'stk-pov',
    label: 'POV Frame',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 140"><rect x="12" y="16" width="256" height="108" rx="22" fill="#0B0B0F" fill-opacity="0.88" stroke="#FF6B00" stroke-width="6"/><circle cx="48" cy="52" r="10" fill="#FF2E93"/><text x="155" y="84" text-anchor="middle" font-family="monospace" font-weight="900" font-size="48" fill="#FFFFFF">POV:</text></svg>`,
  },
  {
    id: 'stk-sparkle',
    label: 'Sparkle Glow',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><path d="M90 12L106 72L166 88L106 104L90 164L74 104L14 88L74 72Z" fill="#FF2E93" stroke="#FFFFFF" stroke-width="5"/><path d="M142 22L148 44L170 50L148 56L142 78L136 56L114 50L136 44Z" fill="#FFCC00"/></svg>`,
  },
  {
    id: 'stk-rating',
    label: '5-Star Pick',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"><rect x="8" y="12" width="284" height="76" rx="20" fill="#14141C" stroke="#FFCC00" stroke-width="4"/><text x="150" y="63" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="36" fill="#FFCC00">★★★★★</text></svg>`,
  },
  {
    id: 'stk-arrow',
    label: 'Neon Pointer',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 140"><defs><linearGradient id="ag" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#FF6B00"/><stop offset="100%" stop-color="#FF2E93"/></linearGradient></defs><path d="M22 54H132V24L198 70L132 116V86H22Z" fill="url(#ag)" stroke="#FFFFFF" stroke-width="6" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'stk-new',
    label: 'New Drop',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 120"><polygon points="22,26 198,14 184,98 34,106" fill="#FF2E93" stroke="#FFFFFF" stroke-width="5"/><text x="110" y="72" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="34" fill="#FFFFFF">NEW DROP</text></svg>`,
  },
  {
    id: 'stk-rec',
    label: 'REC Hud',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 100"><rect x="10" y="14" width="200" height="72" rx="14" fill="#0B0B0F" fill-opacity="0.82" stroke="#FFFFFF" stroke-width="4"/><circle cx="48" cy="50" r="14" fill="#FF2E93"/><text x="132" y="62" text-anchor="middle" font-family="monospace" font-weight="800" font-size="36" fill="#FFFFFF">REC</text></svg>`,
  },
];

export interface ExpandedTextPreset {
  label: string;
  text: string;
  fontFamily: string;
  color: string;
  fontSize: number;
  captionPreset?: CaptionPreset;
  highlightColor?: string;
}

export const EXPANDED_TEXT_PRESETS: ExpandedTextPreset[] = [
  {
    label: 'Bold Viral Title',
    text: 'WAIT FOR THE DROP',
    fontFamily: 'Impact',
    color: '#FFFFFF',
    fontSize: 82,
    captionPreset: 'pop-bold',
    highlightColor: '#FF6B00',
  },
  {
    label: 'Sunset Gradient Card',
    text: 'Golden Hour Cuts',
    fontFamily: 'Plus Jakarta Sans',
    color: '#FF8C38',
    fontSize: 64,
    captionPreset: 'minimal',
  },
  {
    label: 'Neon Pulse Title',
    text: 'NIGHT CITY VIBES',
    fontFamily: 'JetBrains Mono',
    color: '#FF2E93',
    fontSize: 56,
    captionPreset: 'neon-glow',
    highlightColor: '#FF2E93',
  },
  {
    label: 'Karaoke Reel Hook',
    text: '3 TIPS YOU NEED NOW',
    fontFamily: 'Plus Jakarta Sans',
    color: '#FACC15',
    fontSize: 62,
    captionPreset: 'karaoke',
    highlightColor: '#FF6B00',
  },
  {
    label: 'Editorial Subtitle',
    text: 'Shot on Location',
    fontFamily: 'Georgia',
    color: '#F4F4F8',
    fontSize: 48,
    captionPreset: 'minimal',
  },
  {
    label: 'Creator Callout',
    text: 'Part 2 Coming Soon',
    fontFamily: 'Trebuchet MS',
    color: '#FFFFFF',
    fontSize: 54,
    captionPreset: 'pop-bold',
    highlightColor: '#FF2E93',
  },
];

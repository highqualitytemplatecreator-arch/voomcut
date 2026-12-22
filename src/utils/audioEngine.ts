import {
  DEFAULT_EQ_BANDS,
  DEFAULT_TRACK_AUDIO,
  EQ_BAND_FREQUENCIES,
  type MediaAsset,
  type TimelineClip,
  type TrackAudioSettings,
  type TrackId,
  type VoiceEffectPreset,
} from '../types/editor';

export type SfxPresetId =
  | 'whoosh'
  | 'pop'
  | 'bass-drop'
  | 'click'
  | 'vinyl-scratch'
  | 'ding';

export const SFX_PRESETS: {id: SfxPresetId; name: string; duration: number}[] = [
  {id: 'whoosh', name: 'Whoosh Transition', duration: 0.7},
  {id: 'pop', name: 'Bubble Pop', duration: 0.25},
  {id: 'bass-drop', name: 'Bass Drop', duration: 1.3},
  {id: 'click', name: 'UI Snap Click', duration: 0.14},
  {id: 'vinyl-scratch', name: 'Vinyl Scratch', duration: 0.65},
  {id: 'ding', name: 'Chime Ding', duration: 0.85},
];

export const VOICE_PRESETS: {id: VoiceEffectPreset; label: string}[] = [
  {id: 'normal', label: 'Normal'},
  {id: 'studio-vocal', label: 'Studio Vocal'},
  {id: 'deep-bass', label: 'Deep Bass'},
  {id: 'chipmunk', label: 'Chipmunk'},
  {id: 'radio', label: 'Radio / Walkie'},
  {id: 'echo', label: 'Echo / Reverb'},
];

export function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const wavBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([wavBuffer], {type: 'audio/wav'});
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Decodes an audio or video URL using Web Audio API to compute peak waveform bars
 * and detect silent segments (> 0.6s) for timeline visualization & Smart Cut.
 */
export async function decodeAudioWaveform(
  url: string,
  barCount = 120
): Promise<{
  peaks: number[];
  silentGaps: {start: number; end: number}[];
  beatTimes: number[];
}> {
  try {
    const resp = await fetch(url);
    const arrBuf = await resp.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(arrBuf);
      const data = audioBuffer.getChannelData(0);
      const step = Math.max(1, Math.floor(data.length / barCount));
      const peaks: number[] = [];

      for (let i = 0; i < barCount; i++) {
        const start = i * step;
        const end = Math.min(data.length, start + step);
        let max = 0;
        for (let j = start; j < end; j += Math.max(1, Math.floor(step / 32))) {
          const val = Math.abs(data[j]);
          if (val > max) max = val;
        }
        peaks.push(Math.max(0.06, Math.min(1, max)));
      }

      // Detect silent gaps (>= 0.65s where amplitude stays below 0.025)
      const silentGaps: {start: number; end: number}[] = [];
      const windowSamples = Math.max(1, Math.floor(audioBuffer.sampleRate * 0.1));
      let gapStart: number | null = null;
      for (let s = 0; s < data.length; s += windowSamples) {
        let peak = 0;
        const winEnd = Math.min(data.length, s + windowSamples);
        for (let j = s; j < winEnd; j += 8) {
          const v = Math.abs(data[j]);
          if (v > peak) peak = v;
        }
        const t = s / audioBuffer.sampleRate;
        if (peak < 0.025) {
          if (gapStart === null) gapStart = t;
        } else if (gapStart !== null) {
          if (t - gapStart >= 0.65) {
            silentGaps.push({
              start: Math.round(gapStart * 100) / 100,
              end: Math.round(t * 100) / 100,
            });
          }
          gapStart = null;
        }
      }
      if (gapStart !== null && audioBuffer.duration - gapStart >= 0.65) {
        silentGaps.push({
          start: Math.round(gapStart * 100) / 100,
          end: Math.round(audioBuffer.duration * 100) / 100,
        });
      }

      // Detect musical beat onsets via short-window RMS energy flux
      const beatTimes: number[] = [];
      const hopSamples = Math.max(256, Math.floor(audioBuffer.sampleRate * 0.04));
      const frameEnergies: number[] = [];
      for (let s = 0; s < data.length; s += hopSamples) {
        const winEnd = Math.min(data.length, s + hopSamples);
        let sumSq = 0;
        let count = 0;
        for (let j = s; j < winEnd; j += 4) {
          const val = data[j];
          sumSq += val * val;
          count++;
        }
        frameEnergies.push(Math.sqrt(sumSq / Math.max(1, count)));
      }
      let lastBeatTime = -1;
      for (let idx = 2; idx < frameEnergies.length - 1; idx++) {
        const cur = frameEnergies[idx];
        const prev = frameEnergies[idx - 1];
        const next = frameEnergies[idx + 1];
        const winStart = Math.max(0, idx - 8);
        const winEnd = Math.min(frameEnergies.length, idx + 8);
        let avg = 0;
        for (let k = winStart; k < winEnd; k++) avg += frameEnergies[k];
        avg /= Math.max(1, winEnd - winStart);
        const t = (idx * hopSamples) / audioBuffer.sampleRate;
        if (
          cur > 0.075 &&
          cur >= prev &&
          cur > next &&
          cur > avg * 1.38 &&
          t - lastBeatTime >= 0.28
        ) {
          beatTimes.push(Math.round(t * 100) / 100);
          lastBeatTime = t;
        }
      }

      return {peaks, silentGaps, beatTimes};
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    return {peaks: [], silentGaps: [], beatTimes: []};
  }
}

/**
 * Extracts and downsamples a clip's audio track into a compact 16kHz mono WAV Blob/base64
 * suitable for Extract Audio or Voomcut AI Speech-to-Text captioning.
 */
export async function extractAudioToWav(
  url: string,
  options?: {
    sourceStart?: number;
    sourceDuration?: number;
    targetSampleRate?: number;
  }
): Promise<{blob: Blob; base64: string; duration: number}> {
  const resp = await fetch(url);
  const arrBuf = await resp.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrBuf);
    const startSec = Math.max(0, options?.sourceStart ?? 0);
    const maxAvail = Math.max(0.25, decoded.duration - startSec);
    const spanSec = Math.min(maxAvail, options?.sourceDuration ?? maxAvail);
    const targetRate = options?.targetSampleRate ?? 16000;
    const frameCount = Math.max(1, Math.floor(spanSec * targetRate));

    const offline = new OfflineAudioContext(1, frameCount, targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0, startSec, spanSec);

    const rendered = await offline.startRendering();
    const wavBlob = encodeAudioBufferToWavBlob(rendered);
    const wavArr = await wavBlob.arrayBuffer();
    return {
      blob: wavBlob,
      base64: arrayBufferToBase64(wavArr),
      duration: spanSec,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Procedural Web Audio SFX Synthesizer (Whoosh, Pop, Bass Drop, Click, Vinyl Scratch, Ding)
 */
export async function generateSfxWavBlob(
  presetId: SfxPresetId
): Promise<{blob: Blob; duration: number; name: string}> {
  const meta = SFX_PRESETS.find((s) => s.id === presetId) ?? SFX_PRESETS[0];
  const sampleRate = 44100;
  const duration = meta.duration;
  const length = Math.floor(sampleRate * duration);
  const offline = new OfflineAudioContext(1, length, sampleRate);

  if (presetId === 'whoosh') {
    const noiseBuf = offline.createBuffer(1, length, sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    const noise = offline.createBufferSource();
    noise.buffer = noiseBuf;
    const filter = offline.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.5, 0);
    filter.frequency.setValueAtTime(180, 0);
    filter.frequency.exponentialRampToValueAtTime(3400, duration * 0.45);
    filter.frequency.exponentialRampToValueAtTime(220, duration);

    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.01, 0);
    gain.gain.linearRampToValueAtTime(0.85, duration * 0.4);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);

    noise.connect(filter).connect(gain).connect(offline.destination);
    noise.start(0);
  } else if (presetId === 'pop') {
    const osc = offline.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, 0);
    osc.frequency.exponentialRampToValueAtTime(140, duration);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.9, 0);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(gain).connect(offline.destination);
    osc.start(0);
  } else if (presetId === 'bass-drop') {
    const osc = offline.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, 0);
    osc.frequency.exponentialRampToValueAtTime(34, duration * 0.85);
    const sub = offline.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(65, 0);
    sub.frequency.exponentialRampToValueAtTime(28, duration);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.95, 0);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(gain);
    sub.connect(gain);
    gain.connect(offline.destination);
    osc.start(0);
    sub.start(0);
  } else if (presetId === 'click') {
    const osc = offline.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1900, 0);
    osc.frequency.exponentialRampToValueAtTime(320, 0.04);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.9, 0);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(gain).connect(offline.destination);
    osc.start(0);
  } else if (presetId === 'vinyl-scratch') {
    const osc = offline.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, 0);
    osc.frequency.linearRampToValueAtTime(980, 0.14);
    osc.frequency.linearRampToValueAtTime(190, 0.34);
    osc.frequency.linearRampToValueAtTime(640, 0.5);
    osc.frequency.linearRampToValueAtTime(120, duration);
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, 0);
    bp.Q.setValueAtTime(1.8, 0);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.65, 0);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(bp).connect(gain).connect(offline.destination);
    osc.start(0);
  } else if (presetId === 'ding') {
    const o1 = offline.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(1046.5, 0); // C6
    const o2 = offline.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(1567.98, 0.06); // G6
    const g1 = offline.createGain();
    g1.gain.setValueAtTime(0.6, 0);
    g1.gain.exponentialRampToValueAtTime(0.001, duration);
    const g2 = offline.createGain();
    g2.gain.setValueAtTime(0.001, 0);
    g2.gain.setValueAtTime(0.55, 0.06);
    g2.gain.exponentialRampToValueAtTime(0.001, duration);
    o1.connect(g1).connect(offline.destination);
    o2.connect(g2).connect(offline.destination);
    o1.start(0);
    o2.start(0);
  }

  const rendered = await offline.startRendering();
  return {
    blob: encodeAudioBufferToWavBlob(rendered),
    duration,
    name: meta.name,
  };
}

interface ElementAudioChain {
  source: MediaElementAudioSourceNode;
  eqNodes: BiquadFilterNode[];
  voiceFilter: BiquadFilterNode;
  delayNode: DelayNode;
  delayFeedback: GainNode;
  delayWet: GainNode;
  gainNode: GainNode;
}

class ProAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private exportDest: MediaStreamAudioDestinationNode | null = null;
  private chains = new WeakMap<HTMLMediaElement, ElementAudioChain>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public resume(): void {
    this.ensureContext();
  }

  public startExportAudioStream(): MediaStream | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;
    if (!this.exportDest) {
      const dest = ctx.createMediaStreamDestination();
      this.exportDest = dest;
      this.masterGain.connect(dest);
    }
    return this.exportDest.stream;
  }

  public stopExportAudioStream(): void {
    if (this.exportDest && this.masterGain) {
      try {
        this.masterGain.disconnect(this.exportDest);
      } catch {
        // Ignore already disconnected
      }
      this.exportDest = null;
    }
  }

  private getOrCreateChain(el: HTMLMediaElement): ElementAudioChain | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;
    const existing = this.chains.get(el);
    if (existing) return existing;

    try {
      const source = ctx.createMediaElementSource(el);
      const eqNodes = EQ_BAND_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type =
          idx === 0
            ? 'lowshelf'
            : idx === EQ_BAND_FREQUENCIES.length - 1
              ? 'highshelf'
              : 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.1;
        filter.gain.value = 0;
        return filter;
      });

      const voiceFilter = ctx.createBiquadFilter();
      voiceFilter.type = 'peaking';
      voiceFilter.frequency.value = 1000;
      voiceFilter.gain.value = 0;

      const delayNode = ctx.createDelay(1.0);
      delayNode.delayTime.value = 0.22;
      const delayFeedback = ctx.createGain();
      delayFeedback.gain.value = 0.32;
      const delayWet = ctx.createGain();
      delayWet.gain.value = 0;

      const gainNode = ctx.createGain();
      gainNode.gain.value = 1;

      // Chain: source -> EQ[0..4] -> voiceFilter -> gainNode -> masterGain
      let prev: AudioNode = source;
      for (const eq of eqNodes) {
        prev.connect(eq);
        prev = eq;
      }
      prev.connect(voiceFilter);
      voiceFilter.connect(gainNode);

      // Parallel Echo wet path
      voiceFilter.connect(delayNode);
      delayNode.connect(delayFeedback);
      delayFeedback.connect(delayNode);
      delayNode.connect(delayWet);
      delayWet.connect(gainNode);

      gainNode.connect(this.masterGain);

      const chain: ElementAudioChain = {
        source,
        eqNodes,
        voiceFilter,
        delayNode,
        delayFeedback,
        delayWet,
        gainNode,
      };
      this.chains.set(el, chain);
      return chain;
    } catch {
      return null;
    }
  }

  private hasActiveDialogueAt(
    clip: TimelineClip,
    playhead: number,
    trackSettings: Partial<Record<TrackId, TrackAudioSettings>> | undefined,
    allClips?: TimelineClip[],
    mediaLibrary?: MediaAsset[]
  ): boolean {
    if (!allClips || allClips.length === 0) return false;
    return allClips.some((other) => {
      if (other.id === clip.id) return false;
      if (playhead < other.startTime || playhead >= other.startTime + other.duration) {
        return false;
      }
      if (other.type !== 'video' && other.type !== 'audio') return false;
      const otherTrackCfg = trackSettings?.[other.track] ?? DEFAULT_TRACK_AUDIO;
      if (other.muted || otherTrackCfg.muted || other.volume <= 0.01) {
        return false;
      }
      const isSpeechSource =
        other.track === 'main' ||
        other.track === 'overlay' ||
        (other.track === 'audio' && !other.ducking);
      if (!isSpeechSource) return false;

      // Respect decoded silent gaps so background music swells cleanly between spoken words
      if (mediaLibrary && other.mediaId) {
        const asset = mediaLibrary.find((m) => m.id === other.mediaId);
        if (asset?.silentGaps && asset.silentGaps.length > 0) {
          const localSrcTime =
            (other.sourceStart || 0) +
            Math.max(0, playhead - other.startTime) * Math.max(0.25, other.speed || 1);
          const inSilentGap = asset.silentGaps.some(
            (gap) => localSrcTime >= gap.start && localSrcTime <= gap.end
          );
          if (inSilentGap) return false;
        }
      }
      return true;
    });
  }

  public computeClipGain(
    clip: TimelineClip,
    playhead: number,
    trackSettings: Partial<Record<TrackId, TrackAudioSettings>> | undefined,
    anySoloActive: boolean,
    allClips?: TimelineClip[],
    mediaLibrary?: MediaAsset[]
  ): {gain: number; playbackRateFactor: number; isDucking: boolean} {
    const trackCfg = trackSettings?.[clip.track] ?? DEFAULT_TRACK_AUDIO;
    const isThisSolo = Boolean(clip.solo || trackCfg.solo);
    if (clip.muted || trackCfg.muted || (anySoloActive && !isThisSolo)) {
      return {gain: 0, playbackRateFactor: 1, isDucking: false};
    }

    const localTime = Math.max(0, playhead - clip.startTime);
    const fadeIn = Math.max(0, clip.fadeIn ?? 0);
    const fadeOut = Math.max(0, clip.fadeOut ?? 0);
    let fadeEnv = 1;

    if (fadeIn > 0.02 && localTime < fadeIn) {
      fadeEnv *= Math.max(0, Math.min(1, localTime / fadeIn));
    }
    const timeRemaining = Math.max(0, clip.duration - localTime);
    if (fadeOut > 0.02 && timeRemaining < fadeOut) {
      fadeEnv *= Math.max(0, Math.min(1, timeRemaining / fadeOut));
    }

    const duckingEnabled = Boolean(clip.ducking || trackCfg.ducking);
    const isDucking =
      duckingEnabled &&
      this.hasActiveDialogueAt(
        clip,
        playhead,
        trackSettings,
        allClips,
        mediaLibrary
      );
    const duckMultiplier = isDucking ? 0.26 : 1;

    const totalGain =
      Math.max(0, Math.min(2, clip.volume)) *
      Math.max(0, Math.min(2, trackCfg.volume)) *
      fadeEnv *
      duckMultiplier;

    const rateFactor =
      clip.voicePreset === 'chipmunk'
        ? 1.38
        : clip.voicePreset === 'deep-bass'
          ? 0.82
          : 1;

    return {gain: totalGain, playbackRateFactor: rateFactor, isDucking};
  }

  public syncElementChain(
    el: HTMLMediaElement,
    clip: TimelineClip,
    playhead: number,
    trackSettings: Partial<Record<TrackId, TrackAudioSettings>> | undefined,
    anySoloActive: boolean,
    allClips?: TimelineClip[],
    mediaLibrary?: MediaAsset[]
  ): number {
    const {gain, playbackRateFactor, isDucking} = this.computeClipGain(
      clip,
      playhead,
      trackSettings,
      anySoloActive,
      allClips,
      mediaLibrary
    );

    const chain = this.getOrCreateChain(el);
    if (!chain || !this.ctx) {
      el.volume = Math.max(0, Math.min(1, gain));
      el.muted = gain <= 0.001;
      return playbackRateFactor;
    }

    // Keep HTMLMediaElement unmuted at 1.0 so Web Audio gain node controls 0%..200% boost
    el.muted = false;
    el.volume = 1;

    const now = this.ctx.currentTime;
    chain.gainNode.gain.setTargetAtTime(gain, now, isDucking ? 0.08 : 0.02);

    const bands = clip.eqBands ?? DEFAULT_EQ_BANDS;
    const preset = clip.voicePreset ?? 'normal';

    // Apply 5-band EQ (plus Voice Preset, Noise Reduction & Voice Enhance)
    chain.eqNodes.forEach((node, idx) => {
      let extraGain = 0;
      if (preset === 'deep-bass' && idx === 0) extraGain += 9;
      if (preset === 'deep-bass' && idx >= 3) extraGain += -4;
      if (preset === 'studio-vocal' && idx === 0) extraGain += -3;
      if (preset === 'studio-vocal' && (idx === 2 || idx === 3)) extraGain += 5;
      if (preset === 'chipmunk' && idx === 0) extraGain += -8;
      if (preset === 'chipmunk' && idx >= 3) extraGain += 6;
      if (clip.noiseReduced) {
        if (idx === 0) extraGain += -9;
        if (idx === 1) extraGain += -3;
        if (idx === 4) extraGain += -5;
      }
      if (clip.voiceEnhanced) {
        if (idx === 0) extraGain += -4;
        if (idx === 2 || idx === 3) extraGain += 5.5;
      }
      node.gain.setTargetAtTime(
        Math.max(-18, Math.min(18, (bands[idx] ?? 0) + extraGain)),
        now,
        0.02
      );
    });

    // Voice Filter & Echo Wet
    if (preset === 'radio') {
      chain.voiceFilter.type = 'bandpass';
      chain.voiceFilter.frequency.setTargetAtTime(1450, now, 0.02);
      chain.voiceFilter.Q.setTargetAtTime(2.6, now, 0.02);
      chain.delayWet.gain.setTargetAtTime(0, now, 0.02);
    } else if (preset === 'echo') {
      chain.voiceFilter.type = 'peaking';
      chain.voiceFilter.gain.setTargetAtTime(0, now, 0.02);
      chain.delayWet.gain.setTargetAtTime(0.48, now, 0.02);
    } else {
      chain.voiceFilter.type = 'peaking';
      chain.voiceFilter.gain.setTargetAtTime(0, now, 0.02);
      chain.delayWet.gain.setTargetAtTime(0, now, 0.02);
    }

    return playbackRateFactor;
  }
}

export const proAudioEngine = new ProAudioEngine();

/**
 * Renders an offline 48kHz stereo AudioBuffer for WebCodecs MP4 export,
 * preserving clip/track gains, fade-in/out, ducking, solo/mute, and speed.
 */
export async function renderOfflineProjectAudioMix(
  clips: TimelineClip[],
  totalDuration: number,
  trackSettings: Partial<Record<TrackId, TrackAudioSettings>> | undefined,
  mediaUrls: Map<string, string>,
  sampleRate = 48000
): Promise<AudioBuffer | null> {
  const audibleClips = clips.filter(
    (c) => (c.type === 'video' || c.type === 'audio') && Boolean(c.mediaId)
  );
  if (audibleClips.length === 0 || totalDuration <= 0.05) {
    return null;
  }

  const totalFrames = Math.max(1, Math.ceil(totalDuration * sampleRate));
  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);
  const decodedCache = new Map<string, AudioBuffer | null>();
  const anySoloActive =
    clips.some((c) => Boolean(c.solo)) ||
    Object.values(trackSettings ?? {}).some((ts) => Boolean(ts?.solo));

  let scheduledAny = false;

  for (const clip of audibleClips) {
    if (!clip.mediaId) continue;
    const url = mediaUrls.get(clip.mediaId);
    if (!url) continue;

    let decoded = decodedCache.get(clip.mediaId);
    if (decoded === undefined) {
      try {
        const resp = await fetch(url);
        const arrBuf = await resp.arrayBuffer();
        decoded = await offline.decodeAudioData(arrBuf);
      } catch {
        decoded = null;
      }
      decodedCache.set(clip.mediaId, decoded);
    }
    if (!decoded) continue;

    const src = offline.createBufferSource();
    src.buffer = decoded;
    const rate = Math.max(0.25, Math.min(4, clip.speed || 1));
    src.playbackRate.value = rate;

    const gainNode = offline.createGain();
    const steps = Math.max(4, Math.ceil(clip.duration * 10));
    for (let i = 0; i <= steps; i++) {
      const localT = (i / steps) * clip.duration;
      const timelineT = clip.startTime + localT;
      const {gain} = proAudioEngine.computeClipGain(
        clip,
        timelineT,
        trackSettings,
        anySoloActive,
        clips
      );
      if (i === 0) {
        gainNode.gain.setValueAtTime(gain, clip.startTime);
      } else {
        gainNode.gain.linearRampToValueAtTime(gain, timelineT);
      }
    }

    src.connect(gainNode);
    gainNode.connect(offline.destination);

    const startOffset = Math.max(0, Math.min(decoded.duration - 0.02, clip.sourceStart));
    const sourceSpan = Math.min(
      decoded.duration - startOffset,
      Math.max(0.05, clip.duration * rate)
    );
    src.start(Math.max(0, clip.startTime), startOffset, sourceSpan);
    scheduledAny = true;
  }

  if (!scheduledAny) return null;
  try {
    return await offline.startRendering();
  } catch {
    return null;
  }
}

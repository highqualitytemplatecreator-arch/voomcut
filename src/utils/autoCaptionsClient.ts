import {apiFetch} from '../lib/api';
import {initSupabaseClient} from '../lib/supabase';
import type {CaptionWordTiming} from '../types/editor';

export const FRIENDLY_CAPTIONS_ERROR =
  'network unstable please try again later';

export interface CaptionSegmentResult {
  startTime: number;
  endTime: number;
  text: string;
  words?: CaptionWordTiming[];
}

export interface TranscribeAudioOptions {
  audioBlob: Blob;
  audioBase64?: string;
  mimeType?: string;
  duration: number;
  language?: string;
  signal?: AbortSignal;
}

export interface TranscribeAudioResponse {
  transcript: string;
  captions: CaptionSegmentResult[];
  message?: string;
}

const LANGUAGE_TO_ISO: Record<string, string> = {
  english: 'en',
  spanish: 'es',
  french: 'fr',
  german: 'de',
  portuguese: 'pt',
  hindi: 'hi',
  japanese: 'ja',
  korean: 'ko',
  arabic: 'ar',
  italian: 'it',
  yoruba: 'yo',
  igbo: 'ig',
  hausa: 'ha',
  swahili: 'sw',
};

export function toWhisperLanguageCode(language?: string): string | undefined {
  if (!language) return undefined;
  const trimmed = language.trim().toLowerCase();
  if (!trimmed || trimmed === 'auto-detect' || trimmed === 'auto') {
    return undefined;
  }
  if (trimmed.length === 2) return trimmed;
  return LANGUAGE_TO_ISO[trimmed];
}

function guessAudioFilename(mimeType?: string): string {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'track.mp3';
  if (lower.includes('webm')) return 'track.webm';
  if (lower.includes('ogg')) return 'track.ogg';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'track.m4a';
  return 'track.wav';
}

function sanitizeSegments(
  raw: unknown,
  maxDuration: number
): CaptionSegmentResult[] {
  if (!Array.isArray(raw)) return [];
  const safeMax = Math.max(0.5, Number(maxDuration) || 60);
  const results: CaptionSegmentResult[] = [];
  for (const entry of raw) {
    const seg = entry as {
      startTime?: number;
      endTime?: number;
      text?: string;
      words?: {word?: string; start?: number; end?: number}[];
    };
    const text = typeof seg?.text === 'string' ? seg.text.trim() : '';
    if (!text) continue;
    const startTime = Math.max(
      0,
      Math.min(safeMax - 0.1, Number(seg.startTime) || 0)
    );
    const endTime = Math.max(
      startTime + 0.3,
      Math.min(safeMax, Number(seg.endTime) || startTime + 1.4)
    );
    const words: CaptionWordTiming[] | undefined = Array.isArray(seg.words)
      ? seg.words
          .filter(
            (w) => w && typeof w.word === 'string' && w.word.trim().length > 0
          )
          .map((w) => ({
            word: String(w.word).trim(),
            start: Math.max(0, Math.round((Number(w.start) || 0) * 100) / 100),
            end: Math.max(
              0.05,
              Math.round((Number(w.end) || (Number(w.start) || 0) + 0.25) * 100) /
                100
            ),
          }))
      : undefined;

    const item: CaptionSegmentResult = {
      startTime: Math.round(startTime * 100) / 100,
      endTime: Math.round(endTime * 100) / 100,
      text,
    };
    if (words && words.length > 0) {
      item.words = words;
    }
    results.push(item);
  }
  return results;
}

/**
 * Splits long caption segments into crisp short-form lines matching `maxWordsPerLine`
 * while preserving exact per-word start/end timestamps for Karaoke highlighting.
 */
export function chunkCaptionSegments(
  segments: CaptionSegmentResult[],
  maxWordsPerLine: number,
  options?: {
    offsetSeconds?: number;
    filterFillerWords?: boolean;
    uppercaseHook?: boolean;
    bilingualMode?: boolean;
  }
): CaptionSegmentResult[] {
  const offset = options?.offsetSeconds ?? 0;
  const fillerRegex = /\b(um+|uh+|er+|ah+)\b/gi;
  const limit = Math.max(2, maxWordsPerLine);
  const out: CaptionSegmentResult[] = [];

  for (const seg of segments) {
    const cleanText = options?.filterFillerWords
      ? seg.text.replace(fillerRegex, '').replace(/\s{2,}/g, ' ').trim()
      : seg.text.trim();
    if (!cleanText) continue;

    const segWords = seg.words
      ? options?.filterFillerWords
        ? seg.words.filter((w) => !/^(um+|uh+|er+|ah+)$/i.test(w.word))
        : seg.words
      : undefined;

    if (segWords && segWords.length > 0) {
      for (let i = 0; i < segWords.length; i += limit) {
        const chunk = segWords.slice(i, i + limit);
        const relStart = chunk[0].start;
        const relEnd = Math.max(relStart + 0.35, chunk[chunk.length - 1].end);
        const segStart = seg.startTime + relStart;
        const segEnd = seg.startTime + relEnd;
        let lineText = chunk.map((w) => w.word).join(' ');
        if (options?.uppercaseHook && out.length === 0) {
          lineText = lineText.toUpperCase();
        }
        if (options?.bilingualMode) {
          lineText = `${lineText}\n·`;
        }
        out.push({
          startTime: Math.round((offset + segStart) * 100) / 100,
          endTime: Math.round((offset + segEnd) * 100) / 100,
          text: lineText,
          words: chunk.map((w) => ({
            word:
              options?.uppercaseHook && out.length === 0
                ? w.word.toUpperCase()
                : w.word,
            start: Math.max(0, Math.round((w.start - relStart) * 100) / 100),
            end: Math.max(0.05, Math.round((w.end - relStart) * 100) / 100),
          })),
        });
      }
      continue;
    }

    const rawWords = cleanText.split(/\s+/).filter(Boolean);
    if (rawWords.length <= limit) {
      let lineText = cleanText;
      if (options?.uppercaseHook && out.length === 0) {
        lineText = lineText.toUpperCase();
      }
      if (options?.bilingualMode) {
        lineText = `${lineText}\n·`;
      }
      out.push({
        startTime: Math.round((offset + seg.startTime) * 100) / 100,
        endTime: Math.round((offset + seg.endTime) * 100) / 100,
        text: lineText,
      });
    } else {
      const chunkCount = Math.ceil(rawWords.length / limit);
      const totalSpan = Math.max(0.4, seg.endTime - seg.startTime);
      const sliceSpan = totalSpan / chunkCount;
      for (let i = 0; i < chunkCount; i++) {
        const piece = rawWords.slice(i * limit, (i + 1) * limit);
        const st = seg.startTime + i * sliceSpan;
        const et = Math.max(st + 0.35, seg.startTime + (i + 1) * sliceSpan);
        let lineText = piece.join(' ');
        if (options?.uppercaseHook && out.length === 0) {
          lineText = lineText.toUpperCase();
        }
        if (options?.bilingualMode) {
          lineText = `${lineText}\n·`;
        }
        out.push({
          startTime: Math.round((offset + st) * 100) / 100,
          endTime: Math.round((offset + et) * 100) / 100,
          text: lineText,
        });
      }
    }
  }

  return out;
}

/**
 * Transcribes speech or song lyrics using our unified VoomCut AI Edge Function
 * (`voomcut_ai`). Never throws raw backend, JSON, HTTP status, or provider
 * error strings to the UI.
 */
export async function transcribeAudioForCaptions(
  options: TranscribeAudioOptions
): Promise<TranscribeAudioResponse> {
  const isoLang = toWhisperLanguageCode(options.language);
  const mimeType = options.mimeType || options.audioBlob.type || 'audio/wav';
  const filename = guessAudioFilename(mimeType);

  // 1. Primary path: Supabase Edge Function (`voomcut_ai`)
  try {
    const supabase = await initSupabaseClient();
    if (supabase && !options.signal?.aborted) {
      const form = new FormData();
      form.append('action', 'captions');
      form.append('file', options.audioBlob, filename);
      form.append('duration', String(Math.max(1, options.duration || 8)));
      if (isoLang) form.append('language', isoLang);

      const {data, error} = await supabase.functions.invoke('voomcut_ai', {
        body: form,
      });

      if (!error && data && typeof data === 'object' && !('error' in data)) {
        const payload = data as {
          transcript?: string;
          captions?: unknown;
          message?: string;
        };
        return {
          transcript: typeof payload.transcript === 'string' ? payload.transcript : '',
          captions: sanitizeSegments(payload.captions, options.duration),
          message:
            typeof payload.message === 'string' ? payload.message : undefined,
        };
      }

      // Secondary invoke attempt using JSON base64 payload on the same `voomcut_ai` function
      if (options.audioBase64 && !options.signal?.aborted) {
        const retry = await supabase.functions.invoke('voomcut_ai', {
          body: {
            action: 'captions',
            audioBase64: options.audioBase64,
            mimeType,
            duration: Math.max(1, options.duration || 8),
            language: isoLang,
          },
        });
        if (
          !retry.error &&
          retry.data &&
          typeof retry.data === 'object' &&
          !('error' in retry.data)
        ) {
          const payload = retry.data as {
            transcript?: string;
            captions?: unknown;
            message?: string;
          };
          return {
            transcript:
              typeof payload.transcript === 'string' ? payload.transcript : '',
            captions: sanitizeSegments(payload.captions, options.duration),
            message:
              typeof payload.message === 'string' ? payload.message : undefined,
          };
        }
      }
    }
  } catch {
    // Fall through cleanly to server route
  }

  if (options.signal?.aborted) {
    throw new Error(FRIENDLY_CAPTIONS_ERROR);
  }

  // 2. Fallback path: VoomCut server route `/api/ai/captions`
  try {
    const resp = await apiFetch('/api/ai/captions', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      signal: options.signal,
      body: JSON.stringify({
        audioBase64: options.audioBase64,
        mimeType,
        duration: options.duration,
        language: isoLang,
      }),
    });

    if (!resp.ok) {
      throw new Error(FRIENDLY_CAPTIONS_ERROR);
    }

    const data = (await resp.json().catch(() => null)) as {
      transcript?: string;
      captions?: unknown;
      message?: string;
      error?: string;
    } | null;

    if (!data || data.error) {
      throw new Error(FRIENDLY_CAPTIONS_ERROR);
    }

    return {
      transcript: typeof data.transcript === 'string' ? data.transcript : '',
      captions: sanitizeSegments(data.captions, options.duration),
      message: typeof data.message === 'string' ? data.message : undefined,
    };
  } catch {
    throw new Error(FRIENDLY_CAPTIONS_ERROR);
  }
}

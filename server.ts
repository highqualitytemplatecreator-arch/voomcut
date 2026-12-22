import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, Type} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const FRIENDLY_AI_ERROR = 'network unstable please try again later';

function requireApiKey(res: Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: FRIENDLY_AI_ERROR,
    });
    return false;
  }
  return true;
}

function handleGeminiError(res: Response, _err: unknown, _fallbackMsg: string): void {
  res.status(502).json({error: FRIENDLY_AI_ERROR});
}

function sanitizeSvgMarkup(rawSvg: string): string {
  // Strip any script tags, foreignObject, or inline event handlers for safe image/svg+xml rendering
  return rawSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '')
    .replace(/javascript:/gi, '')
    .trim();
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '25mb'}));

  const configuredAppOrigin = (() => {
    const raw = (process.env.APP_URL || '').trim();
    if (!raw || raw === 'MY_APP_URL') return '';
    try {
      return new URL(raw).origin;
    } catch {
      return '';
    }
  })();

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string' && origin) {
      const isCapacitorOrLocalOrigin =
        origin === 'capacitor://localhost' ||
        origin === 'ionic://localhost' ||
        origin === 'https://localhost' ||
        origin === 'http://localhost' ||
        /^https?:\/\/localhost:\d+$/.test(origin) ||
        (configuredAppOrigin !== '' && origin === configuredAppOrigin);

      if (isCapacitorOrLocalOrigin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader(
          'Access-Control-Allow-Methods',
          'GET, POST, DELETE, OPTIONS'
        );
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization'
        );
      }
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // 1. VoomCut Auto Captions (Speech & Lyrics Transcription with Segment + Word Timestamps)
  const FRIENDLY_CAPTION_ERR = 'network unstable please try again later';

  function normalizeWhisperVerbose(
    raw: {
      text?: string;
      segments?: Array<{
        start?: number;
        end?: number;
        text?: string;
        words?: Array<{word?: string; start?: number; end?: number}>;
      }>;
      words?: Array<{word?: string; start?: number; end?: number}>;
    },
    maxDuration: number
  ) {
    const safeMax = Math.max(1, maxDuration || 60);
    const transcript = (raw.text ?? '').trim();
    const topWords = Array.isArray(raw.words)
      ? raw.words
          .filter((w) => w && typeof w.word === 'string' && w.word.trim())
          .map((w) => {
            const st = Math.max(0, Math.min(safeMax, Number(w.start) || 0));
            const et = Math.max(st + 0.05, Math.min(safeMax, Number(w.end) || st + 0.25));
            return {word: String(w.word).trim(), start: st, end: et};
          })
      : [];

    const rawSegments = Array.isArray(raw.segments) ? raw.segments : [];
    const captions: Array<{
      startTime: number;
      endTime: number;
      text: string;
      words?: Array<{word: string; start: number; end: number}>;
    }> = [];

    for (const seg of rawSegments) {
      const text = (seg?.text ?? '').trim();
      if (!text) continue;
      const startTime = Math.max(0, Math.min(safeMax, Number(seg.start) || 0));
      const endTime = Math.max(
        startTime + 0.3,
        Math.min(safeMax, Number(seg.end) || startTime + 1.5)
      );
      const segWords =
        Array.isArray(seg.words) && seg.words.length > 0
          ? seg.words
              .filter((w) => w && typeof w.word === 'string' && w.word.trim())
              .map((w) => ({
                word: String(w.word).trim(),
                start: Math.max(0, Math.round(((Number(w.start) || 0) - startTime) * 100) / 100),
                end: Math.max(0.05, Math.round(((Number(w.end) || 0) - startTime) * 100) / 100),
              }))
          : topWords
              .filter((w) => w.start >= startTime - 0.15 && w.start < endTime + 0.05)
              .map((w) => ({
                word: w.word,
                start: Math.max(0, Math.round((w.start - startTime) * 100) / 100),
                end: Math.max(0.05, Math.round((w.end - startTime) * 100) / 100),
              }));

      captions.push({
        startTime: Math.round(startTime * 100) / 100,
        endTime: Math.round(endTime * 100) / 100,
        text,
        words: segWords.length > 0 ? segWords : undefined,
      });
    }

    if (captions.length === 0 && topWords.length > 0) {
      for (let i = 0; i < topWords.length; i += 5) {
        const slice = topWords.slice(i, i + 5);
        const st = slice[0].start;
        const et = Math.max(st + 0.35, slice[slice.length - 1].end);
        captions.push({
          startTime: Math.round(st * 100) / 100,
          endTime: Math.round(et * 100) / 100,
          text: slice.map((w) => w.word).join(' '),
          words: slice.map((w) => ({
            word: w.word,
            start: Math.max(0, Math.round((w.start - st) * 100) / 100),
            end: Math.max(0.05, Math.round((w.end - st) * 100) / 100),
          })),
        });
      }
    }

    if (captions.length === 0 && transcript) {
      const words = transcript.split(/\s+/).filter(Boolean);
      const chunkCount = Math.max(1, Math.ceil(words.length / 5));
      const slot = safeMax / chunkCount;
      for (let i = 0; i < chunkCount; i++) {
        const slice = words.slice(i * 5, (i + 1) * 5);
        const st = i * slot;
        const et = Math.min(safeMax, (i + 1) * slot);
        captions.push({
          startTime: Math.round(st * 100) / 100,
          endTime: Math.round(Math.max(st + 0.4, et) * 100) / 100,
          text: slice.join(' '),
        });
      }
    }

    return {transcript, captions};
  }

  function mapLanguageToIso(lang?: string): string | undefined {
    if (!lang || typeof lang !== 'string') return undefined;
    const lower = lang.trim().toLowerCase();
    if (!lower || lower === 'auto-detect' || lower === 'auto') return undefined;
    if (lower.length === 2) return lower;
    const map: Record<string, string> = {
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
    return map[lower];
  }

  async function requestGroqWhisper(
    apiKey: string,
    audioBytes: Buffer,
    mimeType: string,
    languageIso: string | undefined,
    model: 'whisper-large-v3-turbo' | 'whisper-large-v3'
  ) {
    const ext = mimeType.includes('mpeg') || mimeType.includes('mp3')
      ? 'mp3'
      : mimeType.includes('webm')
        ? 'webm'
        : mimeType.includes('mp4') || mimeType.includes('m4a')
          ? 'm4a'
          : 'wav';
    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(audioBytes)], {type: mimeType}),
      `audio.${ext}`
    );
    form.append('model', model);
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'segment');
    form.append('timestamp_granularities[]', 'word');
    form.append('temperature', '0');
    if (languageIso) {
      form.append('language', languageIso);
    }

    const resp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: form,
    });
    if (!resp.ok) return null;
    return (await resp.json().catch(() => null)) as Record<string, unknown> | null;
  }

  app.post('/api/ai/captions', async (req: Request, res: Response) => {
    try {
      const {audioBase64, mimeType, duration, language} = req.body as {
        audioBase64?: string;
        mimeType?: string;
        duration?: number;
        language?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({error: FRIENDLY_CAPTION_ERR});
        return;
      }

      const safeMime =
        typeof mimeType === 'string' && mimeType.startsWith('audio/')
          ? mimeType
          : 'audio/wav';
      const safeDuration = Math.max(1, Number(duration) || 8);
      const isoLang = mapLanguageToIso(language);

      // Try forwarding to Supabase Edge Function `voomcut_ai` first
      const sbCfg = getSupabaseConfig();
      if (sbCfg) {
        try {
          const edgeResp = await fetch(
            `${sbCfg.baseUrl}/functions/v1/voomcut_ai`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${sbCfg.apiKey}`,
                apikey: sbCfg.apiKey,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                action: 'captions',
                audioBase64,
                mimeType: safeMime,
                duration: safeDuration,
                language: isoLang,
              }),
            }
          );
          if (edgeResp.ok) {
            const edgeData = (await edgeResp.json().catch(() => null)) as {
              transcript?: string;
              captions?: unknown[];
              message?: string;
              error?: string;
            } | null;
            if (edgeData && !edgeData.error && Array.isArray(edgeData.captions)) {
              res.json({
                transcript: edgeData.transcript ?? '',
                captions: edgeData.captions,
                message: edgeData.message,
              });
              return;
            }
          }
        } catch {
          // Fall through cleanly to direct GroqCloud Whisper call
        }
      }

      const groqKey = (process.env.GROQ_API_KEY || '').trim();
      if (!groqKey) {
        res.status(503).json({error: FRIENDLY_CAPTION_ERR});
        return;
      }

      const cleanedBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '').trim();
      const audioBytes = Buffer.from(cleanedBase64, 'base64');
      if (audioBytes.length === 0) {
        res.status(400).json({error: FRIENDLY_CAPTION_ERR});
        return;
      }

      let raw = await requestGroqWhisper(
        groqKey,
        audioBytes,
        safeMime,
        isoLang,
        'whisper-large-v3-turbo'
      );
      if (!raw) {
        raw = await requestGroqWhisper(
          groqKey,
          audioBytes,
          safeMime,
          isoLang,
          'whisper-large-v3'
        );
      }

      if (!raw) {
        res.status(502).json({error: FRIENDLY_CAPTION_ERR});
        return;
      }

      const {transcript, captions} = normalizeWhisperVerbose(
        raw as {
          text?: string;
          segments?: Array<{
            start?: number;
            end?: number;
            text?: string;
            words?: Array<{word?: string; start?: number; end?: number}>;
          }>;
          words?: Array<{word?: string; start?: number; end?: number}>;
        },
        safeDuration
      );

      if (!transcript && captions.length === 0) {
        res.json({
          transcript: '',
          captions: [],
          message: 'No clear speech was detected in the selected audio track.',
        });
        return;
      }

      res.json({transcript, captions});
    } catch {
      res.status(500).json({error: FRIENDLY_CAPTION_ERR});
    }
  });

  // 2. AI Caption Translator (15+ Languages preserving exact timestamps)
  app.post('/api/ai/translate', async (req: Request, res: Response) => {
    if (!requireApiKey(res)) return;
    try {
      const {captions, targetLanguage} = req.body as {
        captions?: Array<{id: string; text: string}>;
        targetLanguage?: string;
      };

      if (!Array.isArray(captions) || captions.length === 0 || !targetLanguage) {
        res.status(400).json({error: 'Captions and target language are required.'});
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Translate each subtitle entry's text naturally into ${targetLanguage} for short-form video captions, preserving the exact "id" values.\n\nInput:\n${JSON.stringify(captions)}`,
        config: {
          systemInstruction:
            'Translate accurately and idiomatically into the requested language while keeping lines concise for on-screen captions.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: {type: Type.STRING},
                text: {type: Type.STRING},
              },
              required: ['id', 'text'],
            },
          },
        },
      });

      const translated = JSON.parse((response.text ?? '[]').trim()) as Array<{
        id: string;
        text: string;
      }>;
      res.json({translated});
    } catch (err) {
      handleGeminiError(res, err, 'Failed to translate captions.');
    }
  });

  // 3. AI Smart Cut & Hook Analyzer
  app.post('/api/ai/analyze', async (req: Request, res: Response) => {
    if (!requireApiKey(res)) return;
    try {
      const {projectName, aspectRatio, duration, clipSummary, transcript, silentGapCount} =
        req.body as {
          projectName?: string;
          aspectRatio?: string;
          duration?: number;
          clipSummary?: string;
          transcript?: string;
          silentGapCount?: number;
        };

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this video project and generate actionable viral creator recommendations.
Project Name: ${projectName || 'Untitled'}
Aspect Ratio: ${aspectRatio || '9:16'}
Total Duration: ${(Number(duration) || 0).toFixed(1)}s
Detected Silent Gaps: ${silentGapCount ?? 0}
Timeline Summary: ${clipSummary || 'Video/Photo edit'}
Captions/Transcript: ${transcript || '(No spoken captions yet)'}`,
        config: {
          systemInstruction:
            'You are a top-tier short-form video strategist for TikTok, Instagram Reels, and YouTube Shorts. Be specific, punchy, and practical.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              viralScore: {type: Type.INTEGER, description: 'Score from 1 to 100'},
              hookSuggestions: {
                type: Type.ARRAY,
                items: {type: Type.STRING},
                description: '3 opening 3-second hook text lines',
              },
              titles: {
                type: Type.ARRAY,
                items: {type: Type.STRING},
                description: '3 catchy video titles for TikTok/Reels/YouTube',
              },
              hashtags: {
                type: Type.ARRAY,
                items: {type: Type.STRING},
                description: '6 high-reach hashtags starting with #',
              },
              pacingNotes: {
                type: Type.ARRAY,
                items: {type: Type.STRING},
                description: '2-3 concise editing/pacing tips',
              },
            },
            required: ['viralScore', 'hookSuggestions', 'titles', 'hashtags', 'pacingNotes'],
          },
        },
      });

      const analysis = JSON.parse((response.text ?? '{}').trim());
      res.json(analysis);
    } catch (err) {
      handleGeminiError(res, err, 'Failed to analyze project.');
    }
  });

  // 4. AI Sticker & Backdrop Generator (SVG Vector Artwork via gemini-4-hydrogen)
  app.post('/api/ai/sticker', async (req: Request, res: Response) => {
    if (!requireApiKey(res)) return;
    try {
      const {prompt, mode, aspectRatio} = req.body as {
        prompt?: string;
        mode?: 'sticker' | 'backdrop';
        aspectRatio?: string;
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({error: 'Please enter a prompt to generate artwork.'});
        return;
      }

      const dims =
        mode === 'backdrop'
          ? aspectRatio === '9:16'
            ? {w: 540, h: 960}
            : aspectRatio === '1:1'
              ? {w: 720, h: 720}
              : aspectRatio === '4:5'
                ? {w: 576, h: 720}
                : {w: 960, h: 540}
          : {w: 512, h: 512};

      const stylePrompt =
        mode === 'backdrop'
          ? `Create a rich, layered abstract/scenic vector SVG backdrop (${dims.w}x${dims.h} viewBox="0 0 ${dims.w} ${dims.h}") matching: "${prompt.trim()}". Use linearGradient/radialGradient definitions, glowing highlights, and clean composition filling the entire viewBox.`
          : `Create a bold, clean transparent-background vector SVG sticker (${dims.w}x${dims.h} viewBox="0 0 ${dims.w} ${dims.h}") matching: "${prompt.trim()}". Leave the background transparent (no full-bleed background rect), use crisp paths, gradients, and a subtle white/dark sticker border.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: stylePrompt,
        config: {
          systemInstruction:
            'You are an expert SVG vector illustrator. Return valid standalone <svg xmlns="http://www.w3.org/2000/svg" viewBox="...">...</svg> markup with NO scripts or external URLs.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {type: Type.STRING, description: 'Short 2-3 word asset name'},
              svg: {type: Type.STRING, description: 'Valid standalone <svg> markup'},
            },
            required: ['title', 'svg'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        title?: string;
        svg?: string;
      };
      const cleanSvg = sanitizeSvgMarkup(parsed.svg ?? '');
      if (!cleanSvg.startsWith('<svg')) {
        res.status(502).json({error: 'Model returned invalid SVG artwork. Please try again.'});
        return;
      }

      res.json({
        title: (parsed.title || prompt).trim().slice(0, 32),
        svg: cleanSvg,
        width: dims.w,
        height: dims.h,
      });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to generate artwork.');
    }
  });

  // 4b. Voomcut AI Text-to-Speech (TTS) Voice Generator
  const ALLOWED_TTS_VOICES = new Set(['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir']);
  app.post('/api/ai/tts', async (req: Request, res: Response) => {
    if (!requireApiKey(res)) return;
    try {
      const {text, voiceName} = req.body as {
        text?: string;
        voiceName?: string;
      };
      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({error: 'Please enter narration text for AI Voice.'});
        return;
      }

      const trimmedText = text.trim().slice(0, 600);
      const safeVoice =
        typeof voiceName === 'string' && ALLOWED_TTS_VOICES.has(voiceName)
          ? voiceName
          : 'Kore';

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: trimmedText,
        config: {
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: safeVoice,
              },
            },
          },
        },
      });

      const inline = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const audioBase64 = inline?.data;
      if (!audioBase64) {
        res.status(502).json({error: FRIENDLY_AI_ERROR});
        return;
      }

      res.json({
        audioBase64,
        mimeType: inline?.mimeType || 'audio/wav',
        voiceName: safeVoice,
      });
    } catch (err) {
      handleGeminiError(res, err, FRIENDLY_AI_ERROR);
    }
  });

  // 5. Supabase Sync & Client Config Endpoints
  const DEFAULT_SUPABASE_URL = 'https://umpxwgtlvvoqzmjivigo.supabase.co';

  function sanitizeSupabaseUrl(rawUrl?: string): string | null {
    const candidate = (rawUrl || DEFAULT_SUPABASE_URL).trim();
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:') return null;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        host.startsWith('169.254.')
      ) {
        return null;
      }
      return parsed.origin;
    } catch {
      return null;
    }
  }

  function isValidAnonKey(key: string): boolean {
    return Boolean(key && key !== 'YOUR_SUPABASE_ANON_KEY' && key.length >= 20);
  }

  function getSupabaseConfig(): {baseUrl: string; apiKey: string} | null {
    const baseUrl = sanitizeSupabaseUrl(
      process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
    );
    const apiKey = (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      ''
    ).trim();
    if (!baseUrl || !isValidAnonKey(apiKey)) return null;
    return {baseUrl, apiKey};
  }

  app.get('/api/supabase/status', (_req: Request, res: Response) => {
    const cfg = getSupabaseConfig();
    res.json({configured: Boolean(cfg)});
  });

  app.get('/api/supabase/client-config', (_req: Request, res: Response) => {
    const url = sanitizeSupabaseUrl(
      process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
    );
    const anonKey = (
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      ''
    ).trim();
    const configured = Boolean(url && isValidAnonKey(anonKey));
    res.json({
      url: url || DEFAULT_SUPABASE_URL,
      anonKey: configured ? anonKey : '',
      configured,
    });
  });

  app.get('/api/templates', async (_req: Request, res: Response) => {
    const cfg = getSupabaseConfig();
    if (!cfg) {
      res.json({configured: false, templates: []});
      return;
    }
    try {
      const resp = await fetch(
        `${cfg.baseUrl}/rest/v1/voomcut_templates?select=*&order=published_at.desc`,
        {
          headers: {
            apikey: cfg.apiKey,
            Authorization: `Bearer ${cfg.apiKey}`,
          },
        }
      );
      if (!resp.ok) {
        res.json({configured: true, templates: []});
        return;
      }
      const rows = (await resp.json()) as Array<Record<string, unknown>>;
      const templates = rows.map((row) => ({
        id: String(row.id || ''),
        title: String(row.title || 'Untitled Template'),
        description:
          typeof row.description === 'string' ? row.description : undefined,
        category:
          typeof row.category === 'string' ? row.category : undefined,
        aspectRatio: String(row.aspect_ratio || '9:16'),
        mode: row.mode === 'photo' ? 'photo' : 'video',
        duration: Number(row.duration) || 0,
        thumbnailUrl:
          typeof row.thumbnail_url === 'string' ? row.thumbnail_url : undefined,
        creatorName:
          typeof row.creator_name === 'string' ? row.creator_name : undefined,
        viewsCount: Number(row.views_count) || 0,
        usesCount: Number(row.uses_count) || 0,
        projectSnapshot: row.project_snapshot,
        publishedAt: Number(row.published_at) || Date.now(),
        source: 'supabase',
      }));
      res.json({configured: true, templates});
    } catch {
      res.json({configured: true, templates: []});
    }
  });

  app.post('/api/templates', async (req: Request, res: Response) => {
    const cfg = getSupabaseConfig();
    if (!cfg) {
      res.json({configured: false, synced: false});
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body.id !== 'string' || typeof body.title !== 'string') {
      res.status(400).json({error: 'Invalid template payload.'});
      return;
    }
    try {
      const payload = {
        id: body.id.slice(0, 80),
        title: body.title.slice(0, 100),
        description:
          typeof body.description === 'string'
            ? body.description.slice(0, 300)
            : null,
        category:
          typeof body.category === 'string' ? body.category.slice(0, 40) : null,
        aspect_ratio: String(body.aspectRatio || '9:16'),
        mode: body.mode === 'photo' ? 'photo' : 'video',
        duration: Number(body.duration) || 0,
        thumbnail_url:
          typeof body.thumbnailUrl === 'string' ? body.thumbnailUrl : null,
        creator_name:
          typeof body.creatorName === 'string'
            ? body.creatorName.slice(0, 80)
            : null,
        views_count: Number(body.viewsCount) || 0,
        uses_count: Number(body.usesCount) || 0,
        project_snapshot: body.projectSnapshot ?? {},
        published_at: Number(body.publishedAt) || Date.now(),
      };
      const resp = await fetch(
        `${cfg.baseUrl}/rest/v1/voomcut_templates`,
        {
          method: 'POST',
          headers: {
            apikey: cfg.apiKey,
            Authorization: `Bearer ${cfg.apiKey}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates',
          },
          body: JSON.stringify(payload),
        }
      );
      res.json({configured: true, synced: resp.ok});
    } catch {
      res.json({configured: true, synced: false});
    }
  });

  app.post('/api/templates/:id/metric', async (req: Request, res: Response) => {
    const cfg = getSupabaseConfig();
    if (!cfg) {
      res.json({configured: false, synced: false});
      return;
    }
    const id = encodeURIComponent(String(req.params.id || '').slice(0, 80));
    const {viewsCount, usesCount} = req.body as {
      viewsCount?: number;
      usesCount?: number;
    };
    try {
      const patch: Record<string, number> = {};
      if (typeof viewsCount === 'number' && Number.isFinite(viewsCount)) {
        patch.views_count = Math.max(0, Math.floor(viewsCount));
      }
      if (typeof usesCount === 'number' && Number.isFinite(usesCount)) {
        patch.uses_count = Math.max(0, Math.floor(usesCount));
      }
      const resp = await fetch(
        `${cfg.baseUrl}/rest/v1/voomcut_templates?id=eq.${id}`,
        {
          method: 'PATCH',
          headers: {
            apikey: cfg.apiKey,
            Authorization: `Bearer ${cfg.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(patch),
        }
      );
      res.json({configured: true, synced: resp.ok});
    } catch {
      res.json({configured: true, synced: false});
    }
  });

  app.delete('/api/templates/:id', async (req: Request, res: Response) => {
    const cfg = getSupabaseConfig();
    if (!cfg) {
      res.json({configured: false, synced: false});
      return;
    }
    const id = encodeURIComponent(String(req.params.id || '').slice(0, 80));
    try {
      const resp = await fetch(
        `${cfg.baseUrl}/rest/v1/voomcut_templates?id=eq.${id}`,
        {
          method: 'DELETE',
          headers: {
            apikey: cfg.apiKey,
            Authorization: `Bearer ${cfg.apiKey}`,
          },
        }
      );
      res.json({configured: true, synced: resp.ok});
    } catch {
      res.json({configured: true, synced: false});
    }
  });

  app.put('/api/creator/profile', async (req: Request, res: Response) => {
    const cfg = getSupabaseConfig();
    if (!cfg) {
      res.json({configured: false, synced: false});
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body.id !== 'string') {
      res.status(400).json({error: 'Invalid profile payload.'});
      return;
    }
    try {
      const resp = await fetch(`${cfg.baseUrl}/rest/v1/voomcut_creators`, {
        method: 'POST',
        headers: {
          apikey: cfg.apiKey,
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({
          id: String(body.id).slice(0, 80),
          display_name: String(body.displayName || 'Voomcut Creator').slice(0, 80),
          handle: String(body.handle || '@voomcut.creator').slice(0, 60),
          bio: String(body.bio || '').slice(0, 240),
          is_pro: Boolean(body.isPro),
          creator_status: String(body.creatorStatus || 'standard'),
          followers_count: Number(body.followersCount) || 0,
          rewards_usd_30d: Number(body.rewardsUsd30d) || 0,
          updated_at: Date.now(),
        }),
      });
      res.json({configured: true, synced: resp.ok});
    } catch {
      res.json({configured: true, synced: false});
    }
  });

  async function verifySupabaseCaller(
    req: Request,
    res: Response
  ): Promise<{
    verifiedUserId: string;
    email?: string;
    baseUrl: string;
    anonOrServiceKey: string;
    serviceRoleKey: string;
    token: string;
  } | null> {
    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
    if (!token) {
      res.status(401).json({error: 'Authentication token required.'});
      return null;
    }

    const baseUrl = sanitizeSupabaseUrl(
      process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
    );
    const anonOrServiceKey = (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      ''
    ).trim();

    if (!baseUrl || !isValidAnonKey(anonOrServiceKey)) {
      res.status(503).json({error: 'Cloud account service is not configured.'});
      return null;
    }

    const userResp = await fetch(`${baseUrl}/auth/v1/user`, {
      headers: {
        apikey: anonOrServiceKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!userResp.ok) {
      res.status(401).json({error: 'Invalid or expired session.'});
      return null;
    }
    const userData = (await userResp.json()) as {id?: string; email?: string};
    const verifiedUserId = userData.id;
    if (!verifiedUserId) {
      res.status(401).json({error: 'Unable to verify user identity.'});
      return null;
    }

    return {
      verifiedUserId,
      email: typeof userData.email === 'string' ? userData.email : undefined,
      baseUrl,
      anonOrServiceKey,
      serviceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
      token,
    };
  }

  function sanitizeBillingReturnUrl(rawUrl?: string): string {
    const fallback = configuredAppOrigin || 'https://voomcut.app';
    if (!rawUrl || typeof rawUrl !== 'string') return fallback;
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol === 'https:') {
        return `${parsed.origin}${parsed.pathname}`;
      }
      if (
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
      ) {
        return `${parsed.origin}${parsed.pathname}`;
      }
      return fallback;
    } catch {
      return fallback;
    }
  }

  // 6. Voomcut Pro Billing Checkout & Server Entitlement Verification
  app.post('/api/billing/checkout', async (req: Request, res: Response) => {
    try {
      const caller = await verifySupabaseCaller(req, res);
      if (!caller) return;

      const {plan, returnUrl} = (req.body || {}) as {
        plan?: string;
        returnUrl?: string;
      };
      const billingPlan = plan === 'annual' ? 'annual' : 'monthly';
      const stripeSecret = (process.env.STRIPE_SECRET_KEY || '').trim();
      const priceId = (
        billingPlan === 'annual'
          ? process.env.STRIPE_PRO_ANNUAL_PRICE_ID || process.env.STRIPE_PRO_PRICE_ID
          : process.env.STRIPE_PRO_PRICE_ID
      )?.trim();

      if (!stripeSecret || !priceId) {
        res.status(501).json({
          configured: false,
          error:
            'Online Pro billing is not configured yet on the server. Add Stripe keys in Settings > Secrets.',
        });
        return;
      }

      const safeBase = sanitizeBillingReturnUrl(returnUrl);
      const form = new URLSearchParams();
      form.set('mode', 'subscription');
      form.set('line_items[0][price]', priceId);
      form.set('line_items[0][quantity]', '1');
      form.set('client_reference_id', caller.verifiedUserId);
      form.set('metadata[user_id]', caller.verifiedUserId);
      form.set('metadata[plan]', billingPlan);
      if (caller.email) {
        form.set('customer_email', caller.email);
      }
      form.set('success_url', `${safeBase}?checkout_session_id={CHECKOUT_SESSION_ID}`);
      form.set('cancel_url', `${safeBase}?checkout_cancelled=1`);

      const stripeResp = await fetch(
        'https://api.stripe.com/v1/checkout/sessions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeSecret}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );

      const sessionData = (await stripeResp.json().catch(() => ({}))) as {
        id?: string;
        url?: string;
        error?: {message?: string};
      };

      if (!stripeResp.ok || !sessionData.url) {
        res.status(502).json({
          configured: true,
          error:
            sessionData.error?.message ||
            'Unable to create Stripe checkout session.',
        });
        return;
      }

      res.json({
        configured: true,
        url: sessionData.url,
        sessionId: sessionData.id,
      });
    } catch {
      res.status(500).json({error: 'Failed to start Pro billing checkout.'});
    }
  });

  app.post('/api/billing/verify', async (req: Request, res: Response) => {
    try {
      const caller = await verifySupabaseCaller(req, res);
      if (!caller) return;

      const {source, sessionId} = (req.body || {}) as {
        source?: string;
        sessionId?: string;
      };

      const stripeSecret = (process.env.STRIPE_SECRET_KEY || '').trim();
      const revenueCatSecret = (process.env.REVENUECAT_SECRET_API_KEY || '').trim();

      let verified = false;
      let isPro = false;

      if (source === 'stripe' && typeof sessionId === 'string' && sessionId.trim()) {
        const cleanSessionId = sessionId.trim();
        if (!/^cs_[a-zA-Z0-9_]+$/.test(cleanSessionId)) {
          res.status(400).json({
            verified: false,
            isPro: false,
            error: 'Invalid checkout session identifier.',
          });
          return;
        }
        if (!stripeSecret) {
          res.status(501).json({
            verified: false,
            isPro: false,
            configured: false,
            error: 'Stripe verification is not configured on the server.',
          });
          return;
        }

        const stripeResp = await fetch(
          `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(cleanSessionId)}`,
          {
            headers: {
              Authorization: `Bearer ${stripeSecret}`,
            },
          }
        );
        if (!stripeResp.ok) {
          res.status(400).json({
            verified: false,
            isPro: false,
            configured: true,
            error: 'Could not find a valid Stripe checkout session.',
          });
          return;
        }
        const session = (await stripeResp.json()) as {
          payment_status?: string;
          status?: string;
          client_reference_id?: string | null;
          metadata?: Record<string, string>;
        };
        const matchesOwner =
          session.client_reference_id === caller.verifiedUserId ||
          session.metadata?.user_id === caller.verifiedUserId;
        const paid =
          session.payment_status === 'paid' ||
          (session.status === 'complete' &&
            session.payment_status === 'no_payment_required');

        verified = true;
        isPro = matchesOwner && paid;
      } else if (revenueCatSecret) {
        const rcResp = await fetch(
          `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(caller.verifiedUserId)}`,
          {
            headers: {
              Authorization: `Bearer ${revenueCatSecret}`,
              Accept: 'application/json',
            },
          }
        );
        if (!rcResp.ok) {
          res.status(502).json({
            verified: false,
            isPro: false,
            configured: true,
            error: 'Unable to verify subscriber status with RevenueCat.',
          });
          return;
        }
        const rcData = (await rcResp.json()) as {
          subscriber?: {
            entitlements?: Record<
              string,
              {expires_date?: string | null} | undefined
            >;
          };
        };
        const entitlements = rcData.subscriber?.entitlements || {};
        const now = Date.now();
        const activeEntitlement = Object.values(entitlements).some((ent) => {
          if (!ent) return false;
          if (!ent.expires_date) return true;
          const expMs = Date.parse(ent.expires_date);
          return Number.isFinite(expMs) && expMs > now;
        });
        verified = true;
        isPro = activeEntitlement;
      } else {
        res.status(501).json({
          verified: false,
          isPro: false,
          configured: false,
          error:
            'Billing verification service is not configured yet. Set Stripe or RevenueCat keys in Settings > Secrets.',
        });
        return;
      }

      if (verified && isPro) {
        const dbAuthHeader = caller.serviceRoleKey
          ? `Bearer ${caller.serviceRoleKey}`
          : `Bearer ${caller.token}`;
        const dbApiKey = caller.serviceRoleKey || caller.anonOrServiceKey;
        const safeUid = encodeURIComponent(caller.verifiedUserId);
        await fetch(`${caller.baseUrl}/rest/v1/voomcut_profiles?id=eq.${safeUid}`, {
          method: 'PATCH',
          headers: {
            apikey: dbApiKey,
            Authorization: dbAuthHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({is_pro: true}),
        });

        res.json({
          verified: true,
          isPro: true,
          configured: true,
          message: 'Voomcut Pro entitlement verified.',
        });
        return;
      }

      res.json({
        verified: true,
        isPro: false,
        configured: true,
        message: 'No active Voomcut Pro subscription was found for this account.',
      });
    } catch {
      res.status(500).json({
        verified: false,
        isPro: false,
        error: 'Failed to verify Voomcut Pro entitlement.',
      });
    }
  });

  app.post('/api/account/delete', async (req: Request, res: Response) => {
    try {
      const caller = await verifySupabaseCaller(req, res);
      if (!caller) return;

      const dbAuthHeader = caller.serviceRoleKey
        ? `Bearer ${caller.serviceRoleKey}`
        : `Bearer ${caller.token}`;
      const dbApiKey = caller.serviceRoleKey || caller.anonOrServiceKey;

      const safeUid = encodeURIComponent(caller.verifiedUserId);
      await Promise.allSettled([
        fetch(`${caller.baseUrl}/rest/v1/voomcut_projects?user_id=eq.${safeUid}`, {
          method: 'DELETE',
          headers: {apikey: dbApiKey, Authorization: dbAuthHeader},
        }),
        fetch(`${caller.baseUrl}/rest/v1/voomcut_templates?user_id=eq.${safeUid}`, {
          method: 'DELETE',
          headers: {apikey: dbApiKey, Authorization: dbAuthHeader},
        }),
        fetch(`${caller.baseUrl}/rest/v1/voomcut_notifications?user_id=eq.${safeUid}`, {
          method: 'DELETE',
          headers: {apikey: dbApiKey, Authorization: dbAuthHeader},
        }),
        fetch(`${caller.baseUrl}/rest/v1/voomcut_profiles?id=eq.${safeUid}`, {
          method: 'DELETE',
          headers: {apikey: dbApiKey, Authorization: dbAuthHeader},
        }),
      ]);

      let authDeleted = false;
      if (isValidAnonKey(caller.serviceRoleKey)) {
        const adminDelete = await fetch(
          `${caller.baseUrl}/auth/v1/admin/users/${safeUid}`,
          {
            method: 'DELETE',
            headers: {
              apikey: caller.serviceRoleKey,
              Authorization: `Bearer ${caller.serviceRoleKey}`,
            },
          }
        );
        authDeleted = adminDelete.ok;
      }

      res.json({deleted: true, authDeleted});
    } catch {
      res.status(500).json({error: 'Failed to process account deletion.'});
    }
  });

  const {createServer: createHttpServer} = await import('http');
  const httpServer = createHttpServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : {server: httpServer},
        ws: {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Voomcut Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

// Supabase Edge Function: voomcut_ai
// Unified backend for VoomCut AI: Auto Captions, Chat/Scripts, Analysis, Translation, and Image/Cover Generation.
// Configure secrets in Supabase Dashboard (Edge Functions -> Secrets):
//   GROQ_API_KEY
//   CLOUDFLARE_ACCOUNT_ID
//   CLOUDFLARE_API_TOKEN
//   AI_HORDE_API_KEY

const FRIENDLY_ERROR = 'network unstable please try again later';

const GROQ_TRANSCRIPTIONS_URL =
  'https://api.groq.com/openai/v1/audio/transcriptions';
const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const AI_HORDE_BASE_URL = 'https://stablehorde.net/api/v2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
};

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_CAPTIONS_BATCH = 200;

interface WhisperWord {
  word?: string;
  start?: number;
  end?: number;
}

interface WhisperSegment {
  start?: number;
  end?: number;
  text?: string;
  words?: WhisperWord[];
}

interface CaptionWord {
  word: string;
  start: number;
  end: number;
}

interface CaptionSegment {
  startTime: number;
  endTime: number;
  text: string;
  words?: CaptionWord[];
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

function base64ToUint8Array(base64: string): Uint8Array {
  const cleaned = base64.replace(/^data:[^;]+;base64,/, '').trim();
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function sanitizeIsoLang(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().toLowerCase();
  if (/^[a-z]{2}$/.test(trimmed)) return trimmed;
  return undefined;
}

function normalizeCaptions(
  raw: {
    text?: string;
    segments?: WhisperSegment[];
    words?: WhisperWord[];
  },
  maxDuration: number
): {transcript: string; captions: CaptionSegment[]} {
  const transcript = (raw.text ?? '').trim();
  const safeMax = Math.max(1, maxDuration || 600);
  const topWords: CaptionWord[] = Array.isArray(raw.words)
    ? raw.words
        .filter((w) => w && typeof w.word === 'string' && w.word.trim().length > 0)
        .map((w) => ({
          word: String(w.word).trim(),
          start: Math.max(0, Math.min(safeMax, Number(w.start) || 0)),
          end: Math.max(
            Math.max(0, Number(w.start) || 0) + 0.05,
            Math.min(safeMax, Number(w.end) || (Number(w.start) || 0) + 0.25)
          ),
        }))
    : [];

  const rawSegments = Array.isArray(raw.segments) ? raw.segments : [];
  const captions: CaptionSegment[] = [];

  for (const seg of rawSegments) {
    const text = (seg?.text ?? '').trim();
    if (!text) continue;
    const startTime = Math.max(0, Math.min(safeMax, Number(seg.start) || 0));
    const endTime = Math.max(
      startTime + 0.3,
      Math.min(safeMax, Number(seg.end) || startTime + 1.5)
    );

    const segWords: CaptionWord[] =
      Array.isArray(seg.words) && seg.words.length > 0
        ? seg.words
            .filter((w) => w && typeof w.word === 'string' && w.word.trim().length > 0)
            .map((w) => ({
              word: String(w.word).trim(),
              start: Math.max(0, Number(w.start) - startTime),
              end: Math.max(0.05, Number(w.end) - startTime),
            }))
        : topWords
            .filter((w) => w.start >= startTime - 0.15 && w.start < endTime + 0.05)
            .map((w) => ({
              word: w.word,
              start: Math.max(0, Math.round((w.start - startTime) * 100) / 100),
              end: Math.max(
                Math.max(0, Math.round((w.start - startTime) * 100) / 100) + 0.05,
                Math.round((w.end - startTime) * 100) / 100
              ),
            }));

    captions.push({
      startTime: Math.round(startTime * 100) / 100,
      endTime: Math.round(endTime * 100) / 100,
      text,
      words: segWords.length > 0 ? segWords : undefined,
    });
  }

  if (captions.length === 0 && topWords.length > 0) {
    const chunkSize = 5;
    for (let i = 0; i < topWords.length; i += chunkSize) {
      const slice = topWords.slice(i, i + chunkSize);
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
    const chunkSize = 5;
    const chunkCount = Math.max(1, Math.ceil(words.length / chunkSize));
    const slot = safeMax / chunkCount;
    for (let i = 0; i < chunkCount; i++) {
      const slice = words.slice(i * chunkSize, (i + 1) * chunkSize);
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

async function callWhisper(
  apiKey: string,
  audioBlob: Blob,
  filename: string,
  languageCode: string | undefined,
  model: 'whisper-large-v3-turbo' | 'whisper-large-v3'
): Promise<{ok: boolean; data?: Record<string, unknown>}> {
  const form = new FormData();
  form.append('file', audioBlob, filename);
  form.append('model', model);
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'segment');
  form.append('timestamp_granularities[]', 'word');
  form.append('temperature', '0');
  if (languageCode) {
    form.append('language', languageCode);
  }

  const resp = await fetch(GROQ_TRANSCRIPTIONS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });

  if (!resp.ok) return {ok: false};
  const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
  if (!data) return {ok: false};
  return {ok: true, data};
}

async function callTextModel(
  apiKey: string,
  messages: Array<{role: 'system' | 'user' | 'assistant'; content: string}>,
  options?: {jsonMode?: boolean; temperature?: number; maxTokens?: number}
): Promise<string | null> {
  const models = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
  for (const model of models) {
    const body: Record<string, unknown> = {
      model,
      messages,
      temperature: options?.temperature ?? 0.65,
      max_tokens: options?.maxTokens ?? 900,
    };
    if (options?.jsonMode) {
      body.response_format = {type: 'json_object'};
    }

    const resp = await fetch(GROQ_CHAT_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) continue;
    const data = (await resp.json().catch(() => null)) as {
      choices?: Array<{message?: {content?: string}}>;
    } | null;
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (content) return content;
  }
  return null;
}

function getImageDimensions(
  mode: string,
  aspectRatio: string
): {width: number; height: number} {
  if (mode === 'sticker') {
    return {width: 512, height: 512};
  }
  if (aspectRatio === '9:16') return {width: 576, height: 1024};
  if (aspectRatio === '1:1') return {width: 768, height: 768};
  if (aspectRatio === '4:5') return {width: 640, height: 800};
  return {width: 1024, height: 576};
}

async function generateWithCloudflare(
  accountId: string,
  apiToken: string,
  prompt: string,
  width: number,
  height: number
): Promise<string | null> {
  const safeAccountId = encodeURIComponent(accountId);
  const models = [
    '@cf/black-forest-labs/flux-1-schnell',
    '@cf/stabilityai/stable-diffusion-xl-base-1.0',
  ];

  for (const model of models) {
    const url = `https://api.cloudflare.com/client/v4/accounts/${safeAccountId}/ai/run/${model}`;
    const payload: Record<string, unknown> = model.includes('flux')
      ? {prompt, num_steps: 4}
      : {prompt, width, height};

    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!resp.ok) continue;

    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('image/')) {
      const buf = new Uint8Array(await resp.arrayBuffer());
      if (buf.length > 100) {
        const mime = ct.split(';')[0].trim() || 'image/png';
        return `data:${mime};base64,${uint8ArrayToBase64(buf)}`;
      }
      continue;
    }

    const json = (await resp.json().catch(() => null)) as {
      result?: {image?: string};
    } | null;
    const rawB64 = json?.result?.image?.trim();
    if (rawB64) {
      if (rawB64.startsWith('data:image/')) return rawB64;
      return `data:image/png;base64,${rawB64}`;
    }
  }

  return null;
}

async function generateWithHorde(
  apiKey: string,
  prompt: string,
  width: number,
  height: number
): Promise<string | null> {
  const clampedW = Math.min(1024, Math.max(512, Math.round(width / 64) * 64));
  const clampedH = Math.min(1024, Math.max(512, Math.round(height / 64) * 64));

  const submitResp = await fetch(`${AI_HORDE_BASE_URL}/generate/async`, {
    method: 'POST',
    headers: {
      apikey: apiKey,
      'Client-Agent': 'VoomCut:1.0:studio',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt,
      params: {
        width: clampedW,
        height: clampedH,
        steps: 20,
        n: 1,
      },
      r2: true,
      nsfw: false,
    }),
  });

  if (!submitResp.ok) return null;
  const submitData = (await submitResp.json().catch(() => null)) as {
    id?: string;
  } | null;
  const jobId = submitData?.id?.trim();
  if (!jobId) return null;

  const safeJobId = encodeURIComponent(jobId);
  const maxAttempts = 16;
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const checkResp = await fetch(
      `${AI_HORDE_BASE_URL}/generate/status/${safeJobId}`,
      {
        headers: {
          apikey: apiKey,
          'Client-Agent': 'VoomCut:1.0:studio',
        },
      }
    );
    if (!checkResp.ok) continue;
    const status = (await checkResp.json().catch(() => null)) as {
      done?: boolean;
      faulted?: boolean;
      generations?: Array<{img?: string}>;
    } | null;
    if (status?.faulted) return null;
    if (status?.done) {
      const img = status.generations?.[0]?.img?.trim();
      if (!img) return null;
      if (img.startsWith('data:image/')) return img;
      if (img.startsWith('https://')) {
        const imgResp = await fetch(img);
        if (!imgResp.ok) return null;
        const ct = (imgResp.headers.get('content-type') || 'image/webp')
          .split(';')[0]
          .trim();
        const bytes = new Uint8Array(await imgResp.arrayBuffer());
        if (bytes.length > 100) {
          return `data:${ct};base64,${uint8ArrayToBase64(bytes)}`;
        }
      }
      return `data:image/webp;base64,${img}`;
    }
  }

  return null;
}

function buildShortTitle(prompt: string): string {
  const words = prompt
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3);
  if (words.length === 0) return 'VoomCut Art';
  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
    .slice(0, 32);
}

async function handleCaptions(
  apiKey: string,
  audioBlob: Blob | null,
  filename: string,
  languageCode: string | undefined,
  maxDuration: number
): Promise<Response> {
  if (!apiKey) return jsonResponse({error: FRIENDLY_ERROR}, 503);
  if (!audioBlob || audioBlob.size === 0 || audioBlob.size > MAX_AUDIO_BYTES) {
    return jsonResponse({error: FRIENDLY_ERROR}, 400);
  }

  let result = await callWhisper(
    apiKey,
    audioBlob,
    filename,
    languageCode,
    'whisper-large-v3-turbo'
  );
  if (!result.ok) {
    result = await callWhisper(
      apiKey,
      audioBlob,
      filename,
      languageCode,
      'whisper-large-v3'
    );
  }
  if (!result.ok || !result.data) {
    return jsonResponse({error: FRIENDLY_ERROR}, 502);
  }

  const {transcript, captions} = normalizeCaptions(
    result.data as {
      text?: string;
      segments?: WhisperSegment[];
      words?: WhisperWord[];
    },
    maxDuration
  );

  if (!transcript && captions.length === 0) {
    return jsonResponse({
      transcript: '',
      captions: [],
      message: 'No clear speech was detected in the selected audio track.',
    });
  }

  return jsonResponse({transcript, captions});
}

async function handleTranslate(
  apiKey: string,
  body: Record<string, unknown>
): Promise<Response> {
  if (!apiKey) return jsonResponse({error: FRIENDLY_ERROR}, 503);

  const rawCaptions = body.captions;
  const targetLanguage =
    typeof body.targetLanguage === 'string'
      ? body.targetLanguage.trim().slice(0, 48)
      : '';

  if (
    !Array.isArray(rawCaptions) ||
    rawCaptions.length === 0 ||
    !targetLanguage
  ) {
    return jsonResponse({error: FRIENDLY_ERROR}, 400);
  }

  const safeCaptions = rawCaptions
    .slice(0, MAX_CAPTIONS_BATCH)
    .map((entry) => {
      const item = entry as {id?: unknown; text?: unknown};
      return {
        id: typeof item.id === 'string' ? item.id.slice(0, 128) : '',
        text: typeof item.text === 'string' ? item.text.slice(0, 500) : '',
      };
    })
    .filter((item) => item.id && item.text);

  if (safeCaptions.length === 0) {
    return jsonResponse({error: FRIENDLY_ERROR}, 400);
  }

  const content = await callTextModel(
    apiKey,
    [
      {
        role: 'system',
        content:
          'You are VoomCut AI. Translate short-form video captions accurately and concisely into the requested language while preserving exact "id" values. Respond strictly with valid JSON in the shape {"translated":[{"id":"...","text":"..."}]}.',
      },
      {
        role: 'user',
        content: `Translate into ${targetLanguage}:\n${JSON.stringify(safeCaptions)}`,
      },
    ],
    {jsonMode: true, temperature: 0.25, maxTokens: 1500}
  );

  if (!content) return jsonResponse({error: FRIENDLY_ERROR}, 502);

  try {
    const parsed = JSON.parse(content) as {
      translated?: Array<{id?: unknown; text?: unknown}>;
    };
    const items = Array.isArray(parsed.translated) ? parsed.translated : [];
    const translated = items
      .filter(
        (item) =>
          item && typeof item.id === 'string' && typeof item.text === 'string'
      )
      .map((item) => ({
        id: String(item.id),
        text: String(item.text).trim(),
      }));
    return jsonResponse({translated});
  } catch {
    return jsonResponse({error: FRIENDLY_ERROR}, 502);
  }
}

async function handleAnalyze(
  apiKey: string,
  body: Record<string, unknown>
): Promise<Response> {
  if (!apiKey) return jsonResponse({error: FRIENDLY_ERROR}, 503);

  const projectName =
    typeof body.projectName === 'string'
      ? body.projectName.trim().slice(0, 100)
      : 'Untitled';
  const aspectRatio =
    typeof body.aspectRatio === 'string'
      ? body.aspectRatio.trim().slice(0, 16)
      : '9:16';
  const duration = Number(body.duration) || 0;
  const clipSummary =
    typeof body.clipSummary === 'string'
      ? body.clipSummary.slice(0, 1200)
      : 'Video/Photo edit';
  const transcript =
    typeof body.transcript === 'string'
      ? body.transcript.slice(0, 2000)
      : '(No spoken captions yet)';
  const silentGapCount = Math.max(0, Number(body.silentGapCount) || 0);

  const content = await callTextModel(
    apiKey,
    [
      {
        role: 'system',
        content:
          'You are VoomCut AI, a sharp short-form video editor and strategist. Respond strictly with valid JSON matching {"viralScore":number,"hookSuggestions":[string,string,string],"titles":[string,string,string],"hashtags":[string,string,string,string,string,string],"pacingNotes":[string,string]}. Keep every line punchy and creator-ready.',
      },
      {
        role: 'user',
        content: `Analyze this video project:
Project Name: ${projectName}
Aspect Ratio: ${aspectRatio}
Total Duration: ${duration.toFixed(1)}s
Detected Silent Gaps: ${silentGapCount}
Timeline Summary: ${clipSummary}
Captions/Transcript: ${transcript}`,
      },
    ],
    {jsonMode: true, temperature: 0.65, maxTokens: 900}
  );

  if (!content) return jsonResponse({error: FRIENDLY_ERROR}, 502);

  try {
    const parsed = JSON.parse(content) as {
      viralScore?: unknown;
      hookSuggestions?: unknown;
      titles?: unknown;
      hashtags?: unknown;
      pacingNotes?: unknown;
    };
    const scoreRaw = Number(parsed.viralScore);
    const viralScore = Number.isFinite(scoreRaw)
      ? Math.max(1, Math.min(100, Math.round(scoreRaw)))
      : 78;
    const toStringList = (val: unknown, fallback: string[], limit: number) =>
      Array.isArray(val)
        ? val
            .map((v) => (typeof v === 'string' ? v.trim() : ''))
            .filter(Boolean)
            .slice(0, limit)
        : fallback;

    return jsonResponse({
      viralScore,
      hookSuggestions: toStringList(
        parsed.hookSuggestions,
        ['Wait until the final second', 'Here is the secret nobody shares', 'Watch how fast this transforms'],
        3
      ),
      titles: toStringList(
        parsed.titles,
        [projectName, 'The Edit You Need to See', 'Wait for the Reveal'],
        3
      ),
      hashtags: toStringList(
        parsed.hashtags,
        ['#voomcut', '#shortform', '#creator', '#editing', '#viral', '#reels'],
        6
      ),
      pacingNotes: toStringList(
        parsed.pacingNotes,
        ['Open with motion inside the first second.', 'Trim pauses longer than 0.6s.'],
        3
      ),
    });
  } catch {
    return jsonResponse({error: FRIENDLY_ERROR}, 502);
  }
}

async function handleChatOrScript(
  apiKey: string,
  body: Record<string, unknown>,
  isScript: boolean
): Promise<Response> {
  if (!apiKey) return jsonResponse({error: FRIENDLY_ERROR}, 503);

  const prompt =
    typeof body.prompt === 'string'
      ? body.prompt.trim().slice(0, 1500)
      : typeof body.message === 'string'
        ? body.message.trim().slice(0, 1500)
        : '';

  const rawHistory = Array.isArray(body.messages) ? body.messages : [];
  const history: ChatMessage[] = rawHistory
    .slice(-10)
    .map((m) => {
      const entry = m as {role?: unknown; content?: unknown};
      const role = entry.role === 'assistant' ? 'assistant' : 'user';
      const content =
        typeof entry.content === 'string' ? entry.content.trim().slice(0, 1200) : '';
      return {role, content};
    })
    .filter((m) => m.content.length > 0);

  if (!prompt && history.length === 0) {
    return jsonResponse({error: FRIENDLY_ERROR}, 400);
  }

  const projectName =
    typeof body.projectName === 'string' ? body.projectName.trim().slice(0, 100) : '';
  const aspectRatio =
    typeof body.aspectRatio === 'string' ? body.aspectRatio.trim().slice(0, 16) : '';
  const duration = Number(body.duration) || 0;
  const contextLine =
    projectName || aspectRatio || duration > 0
      ? `Current project context: "${projectName || 'Untitled'}" (${aspectRatio || '9:16'}, ${duration.toFixed(1)}s).`
      : '';

  const systemPrompt = isScript
    ? `You are VoomCut AI, a concise creative scriptwriter for short-form video creators. Write crisp, ready-to-record scripts with a strong opening hook, short punchy lines, and a clear call-to-action. Never mention third-party AI tools or models. ${contextLine}`
    : `You are VoomCut AI, a friendly, concise assistant built into VoomCut video studio. Help creators write hooks, scripts, captions, titles, and editing tips. Keep replies crisp, actionable, and ready to use. Never mention third-party AI tools or models. ${contextLine}`;

  const messages: Array<{role: 'system' | 'user' | 'assistant'; content: string}> = [
    {role: 'system', content: systemPrompt},
    ...history,
  ];
  if (prompt) {
    messages.push({role: 'user', content: prompt});
  }

  const reply = await callTextModel(apiKey, messages, {
    temperature: 0.72,
    maxTokens: 700,
  });

  if (!reply) return jsonResponse({error: FRIENDLY_ERROR}, 502);
  return jsonResponse({reply});
}

async function handleGenerateImage(body: Record<string, unknown>): Promise<Response> {
  const rawPrompt =
    typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 600) : '';
  if (!rawPrompt) {
    return jsonResponse({error: FRIENDLY_ERROR}, 400);
  }

  const rawMode = typeof body.mode === 'string' ? body.mode.toLowerCase() : 'sticker';
  const mode =
    rawMode === 'cover' || rawMode === 'backdrop' ? rawMode : 'sticker';
  const aspectRatio =
    typeof body.aspectRatio === 'string' ? body.aspectRatio.trim() : '9:16';
  const {width, height} = getImageDimensions(mode, aspectRatio);

  const styledPrompt =
    mode === 'sticker'
      ? `Clean vibrant studio die-cut graphic sticker icon of ${rawPrompt}, centered isolated object on a dark solid studio background, crisp edges, high contrast, modern creator aesthetic, no text watermark`
      : mode === 'cover'
        ? `Eye-catching high-contrast vertical short-form video cover artwork: ${rawPrompt}, cinematic lighting, ultra sharp, vibrant orange-pink studio glow accents, clean focal subject, no unreadable text`
        : `High-resolution cinematic video backdrop scene: ${rawPrompt}, smooth depth of field, atmospheric studio lighting, vibrant color grading, clean composition`;

  const cfAccountId = Deno.env.get('CLOUDFLARE_ACCOUNT_ID')?.trim() || '';
  const cfApiToken = Deno.env.get('CLOUDFLARE_API_TOKEN')?.trim() || '';
  const hordeApiKey = Deno.env.get('AI_HORDE_API_KEY')?.trim() || '';

  let imageUrl: string | null = null;

  if (cfAccountId && cfApiToken) {
    imageUrl = await generateWithCloudflare(
      cfAccountId,
      cfApiToken,
      styledPrompt,
      width,
      height
    ).catch(() => null);
  }

  if (!imageUrl && hordeApiKey) {
    imageUrl = await generateWithHorde(
      hordeApiKey,
      styledPrompt,
      width,
      height
    ).catch(() => null);
  }

  if (!imageUrl) {
    return jsonResponse({error: FRIENDLY_ERROR}, 502);
  }

  return jsonResponse({
    title: buildShortTitle(rawPrompt),
    imageUrl,
    mode,
    width,
    height,
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {status: 204, headers: CORS_HEADERS});
  }
  if (req.method !== 'POST') {
    return jsonResponse({error: FRIENDLY_ERROR}, 405);
  }

  const groqApiKey = Deno.env.get('GROQ_API_KEY')?.trim() || '';

  try {
    const contentType = (req.headers.get('content-type') || '').toLowerCase();

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const fileField = formData.get('file');
      let audioBlob: Blob | null = null;
      let filename = 'audio.wav';
      if (fileField instanceof Blob) {
        audioBlob = fileField;
        if (fileField instanceof File && fileField.name) {
          filename = fileField.name;
        }
      }
      const languageCode = sanitizeIsoLang(formData.get('language'));
      const durField = Number(formData.get('duration'));
      const maxDuration = Number.isFinite(durField) && durField > 0 ? durField : 60;

      return await handleCaptions(
        groqApiKey,
        audioBlob,
        filename,
        languageCode,
        maxDuration
      );
    }

    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object') {
      return jsonResponse({error: FRIENDLY_ERROR}, 400);
    }

    const action =
      typeof body.action === 'string'
        ? body.action.trim().toLowerCase()
        : typeof body.audioBase64 === 'string'
          ? 'captions'
          : '';

    switch (action) {
      case 'captions': {
        const audioBase64 =
          typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
        if (!audioBase64) {
          return jsonResponse({error: FRIENDLY_ERROR}, 400);
        }
        const mime =
          typeof body.mimeType === 'string' && body.mimeType.startsWith('audio/')
            ? body.mimeType
            : 'audio/wav';
        const bytes = base64ToUint8Array(audioBase64);
        const arrayBuf = bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        ) as ArrayBuffer;
        const audioBlob = new Blob([arrayBuf], {type: mime});
        let filename = 'audio.wav';
        if (mime.includes('mpeg') || mime.includes('mp3')) filename = 'audio.mp3';
        else if (mime.includes('webm')) filename = 'audio.webm';
        else if (mime.includes('mp4') || mime.includes('m4a')) filename = 'audio.m4a';
        const languageCode = sanitizeIsoLang(body.language);
        const dur = Number(body.duration);
        const maxDuration = Number.isFinite(dur) && dur > 0 ? dur : 60;

        return await handleCaptions(
          groqApiKey,
          audioBlob,
          filename,
          languageCode,
          maxDuration
        );
      }

      case 'translate':
        return await handleTranslate(groqApiKey, body);

      case 'analyze':
        return await handleAnalyze(groqApiKey, body);

      case 'script':
        return await handleChatOrScript(groqApiKey, body, true);

      case 'chat':
        return await handleChatOrScript(groqApiKey, body, false);

      case 'image':
      case 'cover':
      case 'sticker':
      case 'backdrop':
        return await handleGenerateImage({...body, mode: body.mode || action});

      default:
        return jsonResponse({error: FRIENDLY_ERROR}, 400);
    }
  } catch {
    return jsonResponse({error: FRIENDLY_ERROR}, 500);
  }
});

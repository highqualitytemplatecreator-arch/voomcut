import {initSupabaseClient} from '../lib/supabase';

export const VOOMCUT_AI_ERROR = 'network unstable please try again later';

export interface VoomcutAnalysisResult {
  viralScore: number;
  hookSuggestions: string[];
  titles: string[];
  hashtags: string[];
  pacingNotes: string[];
}

export interface VoomcutChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface VoomcutGeneratedImageResult {
  title: string;
  imageUrl?: string;
  svg?: string;
  mode?: 'sticker' | 'backdrop' | 'cover';
  width: number;
  height: number;
}

async function invokeVoomcutAi<T>(
  body: Record<string, unknown> | FormData
): Promise<T> {
  try {
    const supabase = await initSupabaseClient();
    if (!supabase) {
      throw new Error(VOOMCUT_AI_ERROR);
    }

    const {data, error} = await supabase.functions.invoke('voomcut_ai', {
      body,
    });

    if (
      error ||
      !data ||
      typeof data !== 'object' ||
      ('error' in data && (data as {error?: unknown}).error)
    ) {
      throw new Error(VOOMCUT_AI_ERROR);
    }

    return data as T;
  } catch {
    throw new Error(VOOMCUT_AI_ERROR);
  }
}

export async function invokeVoomcutTranslate(options: {
  captions: Array<{id: string; text: string}>;
  targetLanguage: string;
}): Promise<Array<{id: string; text: string}>> {
  const data = await invokeVoomcutAi<{translated?: Array<{id: string; text: string}>}>({
    action: 'translate',
    captions: options.captions,
    targetLanguage: options.targetLanguage,
  });
  return Array.isArray(data.translated) ? data.translated : [];
}

export async function invokeVoomcutAnalyze(options: {
  projectName: string;
  aspectRatio: string;
  duration: number;
  clipSummary: string;
  transcript: string;
  silentGapCount: number;
}): Promise<VoomcutAnalysisResult> {
  return await invokeVoomcutAi<VoomcutAnalysisResult>({
    action: 'analyze',
    projectName: options.projectName,
    aspectRatio: options.aspectRatio,
    duration: options.duration,
    clipSummary: options.clipSummary,
    transcript: options.transcript,
    silentGapCount: options.silentGapCount,
  });
}

export async function invokeVoomcutChatOrScript(options: {
  mode: 'chat' | 'script';
  prompt: string;
  messages?: VoomcutChatMessage[];
  projectName?: string;
  aspectRatio?: string;
  duration?: number;
}): Promise<string> {
  const data = await invokeVoomcutAi<{reply?: string}>({
    action: options.mode,
    prompt: options.prompt,
    messages: options.messages,
    projectName: options.projectName,
    aspectRatio: options.aspectRatio,
    duration: options.duration,
  });
  const reply = typeof data.reply === 'string' ? data.reply.trim() : '';
  if (!reply) {
    throw new Error(VOOMCUT_AI_ERROR);
  }
  return reply;
}

export async function invokeVoomcutGenerateImage(options: {
  prompt: string;
  mode: 'sticker' | 'backdrop' | 'cover';
  aspectRatio: string;
}): Promise<VoomcutGeneratedImageResult> {
  const data = await invokeVoomcutAi<VoomcutGeneratedImageResult>({
    action: options.mode === 'cover' ? 'cover' : 'image',
    prompt: options.prompt,
    mode: options.mode,
    aspectRatio: options.aspectRatio,
  });
  if (!data.imageUrl && !data.svg) {
    throw new Error(VOOMCUT_AI_ERROR);
  }
  return {
    title: data.title || 'VoomCut Art',
    imageUrl: data.imageUrl,
    svg: data.svg,
    mode: data.mode || options.mode,
    width: data.width || 512,
    height: data.height || 512,
  };
}

import {
  AlertCircle,
  Check,
  Copy,
  FileUp,
  Globe,
  Loader2,
  MessageSquare,
  Music,
  Palette,
  PenLine,
  Scissors,
  Send,
  Sparkles,
  Subtitles,
  Wand2,
} from 'lucide-react';
import {useRef, useState} from 'react';
import type {
  AspectRatio,
  CaptionPreset,
  CaptionWordTiming,
  MediaAsset,
  SmartCutMarker,
  TimelineClip,
} from '../types/editor';
import {extractAudioToWav} from '../utils/audioEngine';
import {
  FRIENDLY_CAPTIONS_ERROR,
  transcribeAudioForCaptions,
} from '../utils/autoCaptionsClient';
import {formatShortTimecode} from '../utils/timecode';
import {
  invokeVoomcutAnalyze,
  invokeVoomcutChatOrScript,
  invokeVoomcutGenerateImage,
  invokeVoomcutTranslate,
  VOOMCUT_AI_ERROR,
  type VoomcutAnalysisResult,
  type VoomcutChatMessage,
} from '../utils/voomcutAiClient';

interface AiMagicPanelProps {
  projectName: string;
  aspectRatio: AspectRatio;
  totalDuration: number;
  clips: TimelineClip[];
  selectedClip: TimelineClip | null;
  mediaLibrary: MediaAsset[];
  getAssetUrl: (mediaId?: string) => string | undefined;
  onSmartEnhance: () => void;
  onTrimSilentGaps: () => number;
  onGenerateAiClipMarkers?: () => {clipId: string; markers: SmartCutMarker[]} | null;
  onSplitAllAtAiMarkers?: (clipId: string) => number;
  onJumpToTime?: (time: number) => void;
  onInsertCaptions: (
    segments: {
      startTime: number;
      endTime: number;
      text: string;
      words?: CaptionWordTiming[];
    }[],
    preset: CaptionPreset,
    highlightColor: string
  ) => void;
  onTranslateCaptions: (updates: {id: string; text: string}[]) => void;
  onInsertHookText: (text: string) => void;
  onInsertGeneratedArtwork: (
    title: string,
    svg: string,
    mode: 'sticker' | 'backdrop',
    width: number,
    height: number
  ) => Promise<void>;
  focusSection?: 'all' | 'captions' | 'generate' | 'clipper';
  onOpenAutoCaptionsModal?: () => void;
  onEnterCaptions?: () => void;
  onApplyCaptionTemplateToClip?: (preset: CaptionPreset, highlightColor: string) => void;
  onAutoLyrics?: () => Promise<void>;
}

function parseSrtTimeToSeconds(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

function parseCaptionFileText(
  content: string
): {startTime: number; endTime: number; text: string}[] {
  const normalized = content.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];
  const blocks = normalized
    .replace(/^WEBVTT[^\n]*\n?/i, '')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const timed: {startTime: number; endTime: number; text: string}[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes('-->'));
    if (arrowIdx !== -1) {
      const [startRaw, endRaw] = lines[arrowIdx].split('-->').map((s) => s.trim().split(/\s+/)[0]);
      const startTime = Math.max(0, Math.round(parseSrtTimeToSeconds(startRaw) * 100) / 100);
      const endTime = Math.max(
        startTime + 0.5,
        Math.round(parseSrtTimeToSeconds(endRaw) * 100) / 100
      );
      const text = lines
        .slice(arrowIdx + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .trim();
      if (text) timed.push({startTime, endTime, text});
    }
  }
  if (timed.length > 0) return timed;

  // Fallback for plain .txt scripts: 2.2s per non-empty line
  return normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 60)
    .map((text, idx) => ({
      startTime: Math.round(idx * 2.2 * 100) / 100,
      endTime: Math.round((idx + 1) * 2.2 * 100) / 100,
      text,
    }));
}

const CAPTION_PRESETS: {id: CaptionPreset; label: string}[] = [
  {id: 'pop-bold', label: 'Pop Bold'},
  {id: 'karaoke', label: 'Karaoke'},
  {id: 'neon-glow', label: 'Neon Glow'},
  {id: 'minimal', label: 'Minimal'},
];

const HIGHLIGHT_SWATCHES = ['#FF2E93', '#FF5CAA', '#FF85C0', '#FFFFFF'];

const LANGUAGES = [
  'Spanish',
  'French',
  'Yoruba',
  'Hausa',
  'Igbo',
  'Portuguese',
  'Arabic',
  'Hindi',
  'German',
  'Japanese',
  'Korean',
  'Italian',
  'Swahili',
  'Mandarin',
  'Pidgin',
  'English',
];

type AnalysisResult = VoomcutAnalysisResult;

export function AiMagicPanel({
  projectName,
  aspectRatio,
  totalDuration,
  clips,
  selectedClip,
  mediaLibrary,
  getAssetUrl,
  onSmartEnhance,
  onTrimSilentGaps,
  onGenerateAiClipMarkers,
  onSplitAllAtAiMarkers,
  onJumpToTime,
  onInsertCaptions,
  onTranslateCaptions,
  onInsertHookText,
  onInsertGeneratedArtwork,
  focusSection = 'all',
  onOpenAutoCaptionsModal,
  onEnterCaptions,
  onApplyCaptionTemplateToClip,
  onAutoLyrics,
}: AiMagicPanelProps) {
  const [captionPreset, setCaptionPreset] = useState<CaptionPreset>('karaoke');
  const [highlightColor, setHighlightColor] = useState('#FF2E93');
  const [captionLoading, setCaptionLoading] = useState(false);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const captionFileRef = useRef<HTMLInputElement>(null);

  const [targetLang, setTargetLang] = useState('Spanish');
  const [translateLoading, setTranslateLoading] = useState(false);

  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [artPrompt, setArtPrompt] = useState('');
  const [artMode, setArtMode] = useState<'sticker' | 'backdrop' | 'cover'>('sticker');
  const [artLoading, setArtLoading] = useState(false);

  const [chatMode, setChatMode] = useState<'script' | 'chat'>('script');
  const [chatPrompt, setChatPrompt] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<VoomcutChatMessage[]>([]);
  const chatSendingRef = useRef(false);
  const artGeneratingRef = useRef(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const textClips = clips.filter((c) => c.type === 'text' && c.textStyle?.text);
  const silentGapCount = mediaLibrary.reduce(
    (sum, a) => sum + (a.silentGaps?.length ?? 0),
    0
  );

  const handleGenerateCaptions = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const targetAudioClip =
      (selectedClip &&
      (selectedClip.type === 'video' || selectedClip.type === 'audio') &&
      selectedClip.mediaId
        ? selectedClip
        : null) ||
      clips.find((c) => (c.type === 'audio' || c.type === 'video') && c.mediaId);

    if (!targetAudioClip || !targetAudioClip.mediaId) {
      setErrorMsg('Add a video or audio clip with speech to generate AI captions.');
      return;
    }

    const url = getAssetUrl(targetAudioClip.mediaId);
    if (!url) {
      setErrorMsg('Selected audio track is still loading. Please try again.');
      return;
    }

    setCaptionLoading(true);
    try {
      const targetDuration = Math.min(90, targetAudioClip.duration * targetAudioClip.speed);
      const wav = await extractAudioToWav(url, {
        sourceStart: targetAudioClip.sourceStart,
        sourceDuration: targetDuration,
        targetSampleRate: 16000,
      });

      const data = await transcribeAudioForCaptions({
        audioBlob: wav.blob,
        audioBase64: wav.base64,
        mimeType: 'audio/wav',
        duration: wav.duration || targetDuration,
        language: 'Auto-detect',
      });

      const segs = data.captions ?? [];
      if (segs.length === 0) {
        setStatusMsg(data.message || 'No spoken words or lyrics detected in clip.');
        return;
      }

      const offsetSegs = segs.map((s) => ({
        startTime: Math.round((targetAudioClip.startTime + s.startTime) * 100) / 100,
        endTime: Math.round((targetAudioClip.startTime + s.endTime) * 100) / 100,
        text: s.text,
        words: s.words,
      }));
      onInsertCaptions(offsetSegs, captionPreset, highlightColor);
      setStatusMsg(`Added ${offsetSegs.length} timed caption clips.`);
    } catch {
      setErrorMsg(FRIENDLY_CAPTIONS_ERROR);
    } finally {
      setCaptionLoading(false);
    }
  };

  const handleTranslate = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (textClips.length === 0) {
      setErrorMsg('Add or generate captions on the Text track first.');
      return;
    }
    setTranslateLoading(true);
    try {
      const updates = await invokeVoomcutTranslate({
        captions: textClips.map((c) => ({
          id: c.id,
          text: c.textStyle?.text ?? '',
        })),
        targetLanguage: targetLang,
      });
      onTranslateCaptions(updates);
      setStatusMsg(`Translated ${updates.length} caption layers to ${targetLang}.`);
    } catch {
      setErrorMsg(VOOMCUT_AI_ERROR);
    } finally {
      setTranslateLoading(false);
    }
  };

  const handleAnalyze = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setAnalysisLoading(true);
    try {
      const clipSummary = clips
        .map((c) => `${c.track}:${c.type}(${c.duration.toFixed(1)}s)`)
        .join(', ');
      const transcript = textClips.map((c) => c.textStyle?.text).join(' ');

      const data = await invokeVoomcutAnalyze({
        projectName,
        aspectRatio,
        duration: totalDuration,
        clipSummary,
        transcript,
        silentGapCount,
      });
      setAnalysis(data);
    } catch {
      setErrorMsg(VOOMCUT_AI_ERROR);
    } finally {
      setAnalysisLoading(false);
    }
  };

  const handleChatSend = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const trimmed = chatPrompt.trim();
    if (!trimmed) {
      setErrorMsg('Enter a topic or question for VoomCut AI.');
      return;
    }
    if (chatSendingRef.current) return;
    chatSendingRef.current = true;
    const historyForRequest = chatMessages.slice(-6);
    // Clear input immediately and append user message optimistically
    setChatPrompt('');
    setChatMessages((prev) => [
      ...prev.slice(-7),
      {role: 'user', content: trimmed},
    ]);
    requestAnimationFrame(() => {
      if (chatScrollRef.current) {
        chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }
    });
    setChatLoading(true);
    try {
      const reply = await invokeVoomcutChatOrScript({
        mode: chatMode,
        prompt: trimmed,
        messages: historyForRequest,
        projectName,
        aspectRatio,
        duration: totalDuration,
      });
      setChatMessages((prev) => [
        ...prev.slice(-7),
        {role: 'assistant', content: reply},
      ]);
      requestAnimationFrame(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
        }
      });
    } catch {
      setErrorMsg(VOOMCUT_AI_ERROR);
    } finally {
      setChatLoading(false);
      chatSendingRef.current = false;
    }
  };

  const handleGenerateArt = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const trimmed = artPrompt.trim();
    if (!trimmed) {
      setErrorMsg('Describe a sticker, backdrop, or cover prompt first.');
      return;
    }
    if (artGeneratingRef.current) return;
    artGeneratingRef.current = true;
    setArtPrompt('');
    setArtLoading(true);
    try {
      const data = await invokeVoomcutGenerateImage({
        prompt: trimmed,
        mode: artMode,
        aspectRatio,
      });
      const artworkPayload = data.imageUrl || data.svg || '';
      const insertMode: 'sticker' | 'backdrop' =
        artMode === 'sticker' ? 'sticker' : 'backdrop';
      await onInsertGeneratedArtwork(
        data.title,
        artworkPayload,
        insertMode,
        data.width || 512,
        data.height || 512
      );
      setStatusMsg(`Inserted VoomCut AI ${artMode}: "${data.title}".`);
    } catch {
      setArtPrompt(trimmed);
      setErrorMsg(VOOMCUT_AI_ERROR);
    } finally {
      setArtLoading(false);
      artGeneratingRef.current = false;
    }
  };

  const copyText = (key: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="rounded-xl bg-[#FF2E93]/15 border border-[#FF2E93]/60 p-2.5 flex items-start gap-2 text-[11px] text-white">
          <AlertCircle className="w-4 h-4 text-[#FF2E93] shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl bg-[#14141C] border border-[#FF2E93]/45 p-2.5 flex items-center gap-2 text-[11px] text-[#FF85C0]">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* 1. One-Tap Smart Enhance */}
      {(focusSection === 'all' || focusSection === 'clipper') && (
        <button
          type="button"
          onClick={() => {
            onSmartEnhance();
            setStatusMsg('Applied histogram-balanced Smart Enhance grading.');
          }}
          className="w-full py-2.5 px-3 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-lg shadow-[#FF2E93]/20 hover:opacity-95 cursor-pointer"
        >
          <Wand2 className="w-4 h-4" />
          <span>One-Tap Smart Enhance</span>
        </button>
      )}

      {/* 2. Captions Hub + AI Auto-Captions */}
      {(focusSection === 'all' || focusSection === 'captions') && (
      <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
        <input
          ref={captionFileRef}
          type="file"
          accept=".srt,.vtt,.txt"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              const raw = await file.text();
              const parsed = parseCaptionFileText(raw);
              if (parsed.length === 0) {
                setErrorMsg('No captions found in that .srt, .vtt, or .txt file.');
                return;
              }
              setErrorMsg(null);
              onInsertCaptions(parsed, captionPreset, highlightColor);
              setStatusMsg(`Imported ${parsed.length} caption lines from ${file.name}.`);
            } catch {
              setErrorMsg('Could not read caption file.');
            }
          }}
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Subtitles className="w-3.5 h-3.5 text-[#FF2E93]" />
            <span>Captions Hub</span>
          </div>
          <span className="text-[10px] text-white/55">Voomcut AI</span>
        </div>

        {/* 5-Action Captions Strip */}
        <div className="grid grid-cols-5 gap-1">
          <button
            type="button"
            onClick={() => {
              if (onEnterCaptions) {
                onEnterCaptions();
              } else {
                onInsertHookText('Tap to edit caption');
                setStatusMsg('Inserted editable caption block at playhead.');
              }
            }}
            className="h-14 px-1 rounded-lg bg-[#181822] border border-white/15 hover:border-[#FF2E93] text-white flex flex-col items-center justify-center gap-1 cursor-pointer"
          >
            <PenLine className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
            <span className="text-[9px] font-medium leading-[1.15] text-center">
              Enter captions
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenAutoCaptionsModal) {
                onOpenAutoCaptionsModal();
              } else {
                void handleGenerateCaptions();
              }
            }}
            className="h-14 px-1 rounded-lg voomcut-gradient text-white flex flex-col items-center justify-center gap-1 shadow-sm shadow-[#FF2E93]/25 cursor-pointer"
          >
            <Subtitles className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[9px] font-semibold leading-[1.15] text-center">
              Auto Captions
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onApplyCaptionTemplateToClip) {
                onApplyCaptionTemplateToClip(captionPreset, highlightColor);
                setStatusMsg(`Applied ${CAPTION_PRESETS.find((p) => p.id === captionPreset)?.label ?? captionPreset} template.`);
              } else {
                onInsertHookText('Style Caption Sample');
                setStatusMsg('Added styled caption template preview.');
              }
            }}
            className="h-14 px-1 rounded-lg bg-[#181822] border border-white/15 hover:border-[#FF2E93] text-white flex flex-col items-center justify-center gap-1 cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5 text-[#FF5CAA] shrink-0" />
            <span className="text-[9px] font-medium leading-[1.15] text-center">
              Caption templates
            </span>
          </button>

          <button
            type="button"
            disabled={lyricsLoading || !onAutoLyrics}
            onClick={async () => {
              if (!onAutoLyrics) return;
              setErrorMsg(null);
              setLyricsLoading(true);
              try {
                await onAutoLyrics();
                setStatusMsg('Synced lyric captions to track.');
              } finally {
                setLyricsLoading(false);
              }
            }}
            className="h-14 px-1 rounded-lg bg-[#181822] border border-white/15 hover:border-[#FF2E93] text-white flex flex-col items-center justify-center gap-1 disabled:opacity-45 cursor-pointer"
          >
            <Music className="w-3.5 h-3.5 text-[#FF85C0] shrink-0" />
            <span className="text-[9px] font-medium leading-[1.15] text-center">
              {lyricsLoading ? 'Syncing...' : 'Auto lyrics'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => captionFileRef.current?.click()}
            className="h-14 px-1 rounded-lg bg-[#181822] border border-white/15 hover:border-[#FF2E93] text-white flex flex-col items-center justify-center gap-1 cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
            <span className="text-[9px] font-medium leading-[1.15] text-center">
              Import captions
            </span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {CAPTION_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setCaptionPreset(p.id);
                onApplyCaptionTemplateToClip?.(p.id, highlightColor);
              }}
              className={`h-7 rounded-lg text-[11px] font-medium border cursor-pointer ${
                captionPreset === p.id
                  ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                  : 'bg-[#181822] border-white/15 text-white/70 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <span className="text-[11px] text-white/75">Word Highlight</span>
          <div className="flex items-center gap-1.5">
            {HIGHLIGHT_SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setHighlightColor(c);
                  onApplyCaptionTemplateToClip?.(captionPreset, c);
                }}
                aria-label={`Highlight ${c}`}
                className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                  highlightColor === c
                    ? 'border-[#FF2E93] ring-2 ring-white/40 scale-110'
                    : 'border-white/25'
                }`}
                style={{backgroundColor: c}}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={captionLoading}
          onClick={() => {
            if (onOpenAutoCaptionsModal) {
              onOpenAutoCaptionsModal();
            } else {
              void handleGenerateCaptions();
            }
          }}
          className="w-full h-9 rounded-lg bg-[#181822] hover:bg-white/10 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          {captionLoading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF2E93]" />
              <span>Transcribing Audio...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5 text-[#FF2E93]" />
              <span>Auto Captions Setup</span>
            </>
          )}
        </button>
      </div>
      )}

      {/* 3. AI Caption Translator */}
      {(focusSection === 'all' || focusSection === 'captions') && (
      <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
          <Globe className="w-3.5 h-3.5 text-[#FF2E93]" />
          <span>Voomcut AI Caption Translator</span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            aria-label="Target translation language"
            className="flex-1 h-8 rounded-lg bg-[#181822] border border-white/15 px-2 text-xs text-white focus:outline-none focus:border-[#FF2E93]"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={translateLoading}
            onClick={() => void handleTranslate()}
            className="h-8 px-3 rounded-lg bg-[#181822] hover:bg-white/10 border border-white/15 text-xs font-medium text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {translateLoading ? 'Translating...' : 'Translate'}
          </button>
        </div>
      </div>
      )}

      {/* 4. AI Smart Clipper Markers & Viral Hook Analyzer */}
      {(focusSection === 'all' || focusSection === 'clipper') && (() => {
        const markerClip =
          (selectedClip && (selectedClip.aiMarkers?.length ?? 0) > 0
            ? selectedClip
            : null) ??
          clips.find((c) => (c.aiMarkers?.length ?? 0) > 0) ??
          selectedClip ??
          clips.find((c) => c.track === 'main');
        const clipMarkers = markerClip?.aiMarkers ?? [];

        return (
          <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-[#FF2E93]" />
                <span>Voomcut AI Clipper</span>
              </span>
              {silentGapCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = onTrimSilentGaps();
                    setStatusMsg(
                      trimmed > 0
                        ? `Trimmed ${trimmed} silent segment(s) cleanly.`
                        : 'No overlapping silent pauses found on timeline.'
                    );
                  }}
                  className="px-2 py-1 rounded bg-[#FF2E93]/20 border border-[#FF2E93]/50 text-[10px] font-semibold text-[#FF85C0] hover:text-white cursor-pointer"
                >
                  Trim {silentGapCount} Gaps
                </button>
              )}
            </div>

            {onGenerateAiClipMarkers && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const res = onGenerateAiClipMarkers();
                      if (!res || res.markers.length === 0) {
                        setErrorMsg('Add a video or audio clip of at least 1.5s first.');
                        return;
                      }
                      setErrorMsg(null);
                      setStatusMsg(
                        `Dropped ${res.markers.length} AI smart cut markers onto the timeline. Tap any ★ marker to jump or ✂ to split.`
                      );
                    }}
                    className="w-full h-9 rounded-lg voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md shadow-[#FF2E93]/20 hover:opacity-95 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {clipMarkers.length > 0
                        ? 'Refresh AI Cut Markers'
                        : 'Generate AI Cut Markers'}
                    </span>
                  </button>

                  {markerClip && clipMarkers.length > 0 && onSplitAllAtAiMarkers && (
                    <button
                      type="button"
                      onClick={() => {
                        const pieces = onSplitAllAtAiMarkers(markerClip.id);
                        setStatusMsg(
                          pieces > 1
                            ? `Split clip cleanly into ${pieces} highlight segments.`
                            : 'Select a clip with markers inside bounds to split.'
                        );
                      }}
                      className="w-full h-8 rounded-lg bg-[#181822] hover:bg-white/10 border border-[#FF2E93]/50 text-[11px] font-semibold text-[#FF85C0] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      <span>Split Clip at {clipMarkers.length} AI Markers</span>
                    </button>
                  )}
                </div>

                {markerClip && clipMarkers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {clipMarkers.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          onJumpToTime?.(markerClip.startTime + m.timeOffset)
                        }
                        className={`h-6 px-2 rounded-md border text-[10px] font-mono-tabular flex items-center gap-1 cursor-pointer ${
                          m.kind === 'highlight'
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93]/60 text-[#FF85C0]'
                            : 'bg-[#181822] border-white/15 text-white hover:border-[#FF2E93]'
                        }`}
                      >
                        <span>{m.kind === 'highlight' ? '★' : '✂'}</span>
                        <span>{formatShortTimecode(markerClip.startTime + m.timeOffset)}</span>
                        <span className="text-white/60 font-sans">{m.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={analysisLoading}
              onClick={() => void handleAnalyze()}
              className="w-full h-9 rounded-lg bg-[#181822] hover:bg-white/10 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {analysisLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF2E93]" />
                  <span>Analyzing Pacing...</span>
                </>
              ) : (
                <span>Analyze Timeline & Hooks</span>
              )}
            </button>

        {analysis && (
          <div className="space-y-2.5 pt-1 text-[11px]">
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#181822] border border-white/15">
              <span className="text-white/75">Viral Readiness</span>
              <span className="font-mono-tabular font-bold voomcut-gradient-text text-sm">
                {analysis.viralScore}/100
              </span>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-semibold text-white/55 uppercase">
                Opening Hook Lines
              </span>
              {analysis.hookSuggestions.map((hook, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    onInsertHookText(hook);
                    setStatusMsg('Inserted AI hook onto Text track.');
                  }}
                  className="w-full p-2 rounded-lg bg-[#181822] hover:border-[#FF2E93] border border-white/15 text-left text-white flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="line-clamp-2">{hook}</span>
                  <span className="text-[10px] font-semibold text-[#FF2E93] shrink-0">
                    + Add
                  </span>
                </button>
              ))}
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-semibold text-white/55 uppercase">
                Suggested Titles & Tags
              </span>
              {analysis.titles.slice(0, 2).map((t, i) => (
                <div
                  key={i}
                  className="p-2 rounded-lg bg-[#181822] border border-white/15 flex items-center justify-between gap-2"
                >
                  <span className="text-white truncate">{t}</span>
                  <button
                    type="button"
                    onClick={() => copyText(`t-${i}`, t)}
                    aria-label="Copy title"
                    className="text-white/55 hover:text-white cursor-pointer shrink-0"
                  >
                    {copiedKey === `t-${i}` ? (
                      <Check className="w-3.5 h-3.5 text-[#FF2E93]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => copyText('tags', analysis.hashtags.join(' '))}
                className="w-full p-2 rounded-lg bg-[#181822] border border-white/15 text-left text-[#FF85C0] flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="truncate">{analysis.hashtags.join(' ')}</span>
                {copiedKey === 'tags' ? (
                  <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-white/55 shrink-0" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>
        );
      })()}

      {/* 5. VoomCut AI Chat & Scripts */}
      {(focusSection === 'all' || focusSection === 'generate') && (
      <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <MessageSquare className="w-3.5 h-3.5 text-[#FF2E93]" />
            <span>VoomCut AI Chat & Scripts</span>
          </div>
          <div className="flex items-center gap-1">
            {(['script', 'chat'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setChatMode(m)}
                className={`h-6 px-2 rounded-md text-[10px] font-medium border cursor-pointer ${
                  chatMode === m
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                    : 'bg-[#181822] border-white/15 text-white/65'
                }`}
              >
                {m === 'script' ? 'Script' : 'Chat'}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (chatPrompt.trim()) {
              void handleChatSend();
            }
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            enterKeyHint="send"
            autoComplete="off"
            value={chatPrompt}
            onChange={(e) => setChatPrompt(e.target.value)}
            placeholder={
              chatMode === 'script'
                ? 'e.g. 15s hook script for a travel reel...'
                : 'Ask VoomCut AI for editing ideas...'
            }
            className="flex-1 h-9 rounded-lg bg-[#181822] border border-white/15 px-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
          />
          <button
            type="submit"
            disabled={!chatPrompt.trim()}
            aria-label="Send prompt"
            className="w-9 h-9 rounded-lg bg-[#FF2E93] hover:bg-[#EC4899] text-white flex items-center justify-center shrink-0 disabled:opacity-45 cursor-pointer transition active:scale-95"
          >
            {chatLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </form>

        {chatMessages.length > 0 && (
          <div ref={chatScrollRef} className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
            {chatMessages.slice(-4).map((msg, idx) => (
              <div
                key={idx}
                className={`rounded-lg p-2 text-[11px] leading-relaxed border ${
                  msg.role === 'user'
                    ? 'bg-[#181822] border-white/10 text-white/80'
                    : 'bg-[#0B0B0F] border-[#FF2E93]/35 text-white'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.content}</div>
                {msg.role === 'assistant' && (
                  <div className="flex items-center gap-2 mt-1.5 pt-1 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        const firstLine = msg.content
                          .split('\n')
                          .map((l) => l.trim())
                          .find(Boolean)
                          ?.slice(0, 80);
                        if (firstLine) {
                          onInsertHookText(firstLine);
                          setStatusMsg('Inserted line onto Text track.');
                        }
                      }}
                      className="text-[10px] font-semibold text-[#FF85C0] hover:text-white cursor-pointer"
                    >
                      + Insert Hook
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(`chat-${idx}`, msg.content)}
                      className="text-[10px] text-white/60 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === `chat-${idx}` ? (
                        <>
                          <Check className="w-3 h-3 text-[#FF2E93]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* 6. AI Image, Cover & Sticker Generator */}
      {(focusSection === 'all' || focusSection === 'generate') && (
      <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
          <Sparkles className="w-3.5 h-3.5 text-[#FF2E93]" />
          <span>VoomCut AI Image & Cover</span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setArtMode('sticker')}
            className={`h-7 rounded-lg text-[10px] font-medium border cursor-pointer ${
              artMode === 'sticker'
                ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                : 'bg-[#181822] border-white/15 text-white/75'
            }`}
          >
            Sticker
          </button>
          <button
            type="button"
            onClick={() => setArtMode('backdrop')}
            className={`h-7 rounded-lg text-[10px] font-medium border cursor-pointer ${
              artMode === 'backdrop'
                ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                : 'bg-[#181822] border-white/15 text-white/75'
            }`}
          >
            Backdrop
          </button>
          <button
            type="button"
            onClick={() => setArtMode('cover')}
            className={`h-7 rounded-lg text-[10px] font-medium border cursor-pointer ${
              artMode === 'cover'
                ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                : 'bg-[#181822] border-white/15 text-white/75'
            }`}
          >
            Cover
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (artPrompt.trim()) {
              void handleGenerateArt();
            }
          }}
          className="space-y-2.5"
        >
          <input
            type="text"
            enterKeyHint="send"
            autoComplete="off"
            value={artPrompt}
            onChange={(e) => setArtPrompt(e.target.value)}
            placeholder="e.g. Glowing flame badge, neon skyline, or video cover..."
            className="w-full h-9 rounded-lg bg-[#181822] border border-white/15 px-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
          />

          <button
            type="submit"
            disabled={artLoading || !artPrompt.trim()}
            className="w-full h-9 rounded-lg bg-[#FF2E93] hover:bg-[#EC4899] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {artLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Generating Artwork...</span>
              </>
            ) : (
              <span>
                Generate{' '}
                {artMode === 'sticker'
                  ? 'Sticker'
                  : artMode === 'cover'
                    ? 'Cover'
                    : 'Backdrop'}
              </span>
            )}
          </button>
        </form>
      </div>
      )}
    </div>
  );
}

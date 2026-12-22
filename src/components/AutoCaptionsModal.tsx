import {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Languages,
  Loader2,
  Sliders,
  Sparkles,
  Subtitles,
  X,
} from 'lucide-react';
import type {
  CaptionPreset,
  CaptionWordTiming,
  TimelineClip,
} from '../types/editor';
import {extractAudioToWav} from '../utils/audioEngine';
import {
  chunkCaptionSegments,
  FRIENDLY_CAPTIONS_ERROR,
  transcribeAudioForCaptions,
} from '../utils/autoCaptionsClient';

interface AutoCaptionsModalProps {
  clips: TimelineClip[];
  selectedClip: TimelineClip | null;
  getAssetUrl: (mediaId?: string) => string | undefined;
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
  onClose: () => void;
}

const SPOKEN_LANGUAGES = [
  'Auto-detect',
  'English',
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Hindi',
  'Japanese',
  'Korean',
  'Arabic',
  'Italian',
  'Yoruba',
  'Igbo',
  'Hausa',
  'Swahili',
];

const CAPTION_TEMPLATES: {
  id: CaptionPreset;
  label: string;
  preview: string;
  color: string;
}[] = [
  {id: 'none', label: 'Clean Classic', preview: 'Aa', color: '#FFFFFF'},
  {id: 'pop-bold', label: 'Pop Bold', preview: 'POP', color: '#FF2E93'},
  {id: 'karaoke', label: 'Karaoke Word', preview: 'SING', color: '#FF5CAA'},
  {id: 'neon-glow', label: 'Neon Glow', preview: 'GLOW', color: '#FF85C0'},
  {id: 'minimal', label: 'Minimal Box', preview: 'Sub', color: '#FFFFFF'},
];

const HIGHLIGHT_SWATCHES = ['#FF2E93', '#FF5CAA', '#FF85C0', '#FFFFFF', '#000000'];

export function AutoCaptionsModal({
  clips,
  selectedClip,
  getAssetUrl,
  onInsertCaptions,
  onClose,
}: AutoCaptionsModalProps) {
  const [sourceMode, setSourceMode] = useState<'all' | 'main' | 'audio'>('all');
  const [spokenLanguage, setSpokenLanguage] = useState('Auto-detect');
  const [template, setTemplate] = useState<CaptionPreset>('karaoke');
  const [highlightColor, setHighlightColor] = useState('#FF2E93');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [filterFillerWords, setFilterFillerWords] = useState(true);
  const [uppercaseHook, setUppercaseHook] = useState(false);
  const [bilingualMode, setBilingualMode] = useState(false);
  const [maxWordsPerLine, setMaxWordsPerLine] = useState<3 | 5 | 8>(5);

  // Progress modal state
  const [phase, setPhase] = useState<'config' | 'progress'>('config');
  const [progressPct, setProgressPct] = useState(0);
  const [progressLabel, setProgressLabel] = useState('Preparing audio...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      abortRef.current?.abort();
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, []);

  const pickTargetClip = (): TimelineClip | undefined => {
    if (sourceMode === 'audio') {
      if (selectedClip?.type === 'audio' && selectedClip.mediaId) {
        return selectedClip;
      }
      return (
        clips.find((c) => c.track === 'audio' && c.type === 'audio' && c.mediaId) ??
        clips.find((c) => c.track === 'audio' && c.mediaId) ??
        clips.find((c) => c.type === 'audio' && c.mediaId)
      );
    }

    if (sourceMode === 'main') {
      if (selectedClip?.type === 'video' && selectedClip.mediaId) {
        return selectedClip;
      }
      return clips.find((c) => c.track === 'main' && c.type === 'video' && c.mediaId);
    }

    if (
      selectedClip &&
      (selectedClip.type === 'video' || selectedClip.type === 'audio') &&
      selectedClip.mediaId
    ) {
      return selectedClip;
    }
    return (
      clips.find((c) => c.track === 'audio' && c.mediaId) ??
      clips.find((c) => c.type === 'audio' && c.mediaId) ??
      clips.find((c) => c.type === 'video' && c.mediaId)
    );
  };

  const handleCancelProgress = () => {
    cancelledRef.current = true;
    abortRef.current?.abort();
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setPhase('config');
    setProgressPct(0);
  };

  const handleStartGenerate = async () => {
    setErrorMsg(null);
    const targetClip = pickTargetClip();
    if (!targetClip || !targetClip.mediaId) {
      setErrorMsg(
        sourceMode === 'audio'
          ? 'No audio track clip found. Switch "Generate from" to All or Main video.'
          : 'Add a video or audio clip with speech first.'
      );
      return;
    }

    const mediaUrl = getAssetUrl(targetClip.mediaId);
    if (!mediaUrl) {
      setErrorMsg('Clip audio is still initializing. Please try again in a moment.');
      return;
    }

    cancelledRef.current = false;
    abortRef.current = new AbortController();
    setPhase('progress');
    setProgressPct(8);
    setProgressLabel('Extracting speech track...');

    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setProgressPct((prev) => {
        if (prev >= 90) return prev;
        const step = prev < 40 ? 6 : prev < 75 ? 4 : 1.5;
        return Math.min(91, Math.round(prev + step));
      });
    }, 260);

    try {
      const wav = await extractAudioToWav(mediaUrl, {
        sourceStart: targetClip.sourceStart,
        sourceDuration: Math.min(90, targetClip.duration * targetClip.speed),
        targetSampleRate: 16000,
      });

      if (cancelledRef.current) return;
      setProgressPct((p) => Math.max(p, 42));
      setProgressLabel(
        spokenLanguage === 'Auto-detect'
          ? 'Transcribing speech & lyrics...'
          : `Transcribing ${spokenLanguage}...`
      );

      const data = await transcribeAudioForCaptions({
        audioBlob: wav.blob,
        audioBase64: wav.base64,
        mimeType: 'audio/wav',
        duration: wav.duration || targetClip.duration,
        language: spokenLanguage,
        signal: abortRef.current.signal,
      });

      if (cancelledRef.current) return;
      setProgressPct(94);
      setProgressLabel('Syncing captions to timeline...');

      if (!data.captions || data.captions.length === 0) {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setPhase('config');
        setProgressPct(0);
        setErrorMsg(
          data.message || 'No clear speech was detected in the selected clip.'
        );
        return;
      }

      const formatted = chunkCaptionSegments(data.captions, maxWordsPerLine, {
        offsetSeconds: targetClip.startTime,
        filterFillerWords,
        uppercaseHook,
        bilingualMode,
      });

      if (formatted.length === 0) {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setPhase('config');
        setProgressPct(0);
        setErrorMsg('No clear speech was detected in the selected clip.');
        return;
      }

      if (cancelledRef.current) return;
      setProgressPct(100);
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }

      onInsertCaptions(formatted, template, highlightColor);
      onClose();
    } catch {
      if (cancelledRef.current) return;
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setPhase('config');
      setProgressPct(0);
      setErrorMsg(FRIENDLY_CAPTIONS_ERROR);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auto-captions-title"
    >
      {phase === 'progress' ? (
        <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#09090D] border border-white/15 p-5 space-y-4 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 text-[#FF2E93] animate-spin" />
              <h3
                id="auto-captions-title"
                className="text-sm font-semibold text-white"
              >
                Generating captions...
              </h3>
            </div>
            <span className="text-xs font-mono-tabular font-bold voomcut-gradient-text">
              {progressPct}%
            </span>
          </div>

          <div className="h-2 rounded-full bg-[#14141C] border border-white/15 overflow-hidden">
            <div
              className="h-full voomcut-gradient transition-all duration-200"
              style={{width: `${progressPct}%`}}
            />
          </div>

          <p className="text-xs text-white/70">{progressLabel}</p>

          <button
            type="button"
            onClick={handleCancelProgress}
            className="w-full h-10 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-xs font-semibold text-white cursor-pointer"
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#09090D] border border-white/15 overflow-hidden shadow-2xl max-h-[86dvh] flex flex-col">
          {/* Header */}
          <div className="h-12 px-4 border-b border-white/15 bg-[#0D0D12] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Subtitles className="w-4 h-4 text-[#FF2E93]" />
              <h3
                id="auto-captions-title"
                className="text-sm font-semibold text-white"
              >
                Auto Captions
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Auto Captions"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll p-4 space-y-4">
            {errorMsg && (
              <div className="rounded-xl bg-[#FF2E93]/15 border border-[#FF2E93]/60 p-2.5 flex items-start gap-2 text-xs text-white">
                <AlertCircle className="w-4 h-4 text-[#FF2E93] shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Generate from */}
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-white/75">
                Generate from
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {id: 'all', label: 'All clips'},
                    {id: 'main', label: 'Main video'},
                    {id: 'audio', label: 'Audio track'},
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSourceMode(opt.id)}
                    className={`h-9 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                      sourceMode === opt.id
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                        : 'bg-[#14141C] border-white/15 text-white/70 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Spoken language */}
            <div className="space-y-1.5">
              <label
                htmlFor="auto-caption-lang"
                className="text-xs font-medium text-white/75 flex items-center gap-1.5"
              >
                <Languages className="w-3.5 h-3.5 text-[#FF2E93]" />
                <span>Spoken language</span>
              </label>
              <select
                id="auto-caption-lang"
                value={spokenLanguage}
                onChange={(e) => setSpokenLanguage(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#14141C] border border-white/15 px-3 text-xs font-medium text-white focus:outline-none focus:border-[#FF2E93]"
              >
                {SPOKEN_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            {/* Templates */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white/75">
                  Templates
                </span>
                <div className="flex items-center gap-1.5">
                  {HIGHLIGHT_SWATCHES.map((sw) => (
                    <button
                      key={sw}
                      type="button"
                      onClick={() => setHighlightColor(sw)}
                      aria-label={`Caption accent ${sw}`}
                      className={`w-4 h-4 rounded-full border-2 cursor-pointer ${
                        highlightColor === sw
                          ? 'border-[#FF2E93] ring-2 ring-white/40 scale-110'
                          : 'border-white/25'
                      }`}
                      style={{backgroundColor: sw}}
                    />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {CAPTION_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setTemplate(tpl.id)}
                    className={`rounded-xl border p-2 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                      template === tpl.id
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                        : 'bg-[#14141C] border-white/15 text-white/70 hover:text-white'
                    }`}
                  >
                    <span
                      className="text-xs font-extrabold tracking-tight"
                      style={{color: tpl.color}}
                    >
                      {tpl.preview}
                    </span>
                    <span className="text-[9.5px] font-medium truncate w-full text-center">
                      {tpl.label.split(' ')[0]}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Advanced options */}
            <div className="rounded-xl bg-[#14141C] border border-white/15 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvanced((s) => !s)}
                className="w-full h-10 px-3 flex items-center justify-between text-xs font-medium text-white hover:text-[#FF85C0] cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-[#FF2E93]" />
                  <span>Advanced options</span>
                </span>
                {showAdvanced ? (
                  <ChevronUp className="w-4 h-4 text-white/55" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-white/55" />
                )}
              </button>

              {showAdvanced && (
                <div className="px-3 pb-3 pt-1 border-t border-white/15 space-y-2.5 text-xs">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-white/75">Filter filler words</span>
                    <input
                      type="checkbox"
                      checked={filterFillerWords}
                      onChange={(e) => setFilterFillerWords(e.target.checked)}
                      className="accent-[#FF2E93]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-white/75">Uppercase opening hook</span>
                    <input
                      type="checkbox"
                      checked={uppercaseHook}
                      onChange={(e) => setUppercaseHook(e.target.checked)}
                      className="accent-[#FF2E93]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-white/75">Bilingual dual line</span>
                    <input
                      type="checkbox"
                      checked={bilingualMode}
                      onChange={(e) => setBilingualMode(e.target.checked)}
                      className="accent-[#FF2E93]"
                    />
                  </label>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white/75">Max words / line</span>
                    <div className="flex items-center gap-1">
                      {([3, 5, 8] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setMaxWordsPerLine(cnt)}
                          className={`h-6 px-2 rounded-md border text-[11px] font-mono-tabular cursor-pointer ${
                            maxWordsPerLine === cnt
                              ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                              : 'bg-[#181822] border-white/15 text-white/65'
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Generate CTA */}
          <div className="p-3.5 border-t border-white/15 bg-[#0D0D12] shrink-0">
            <button
              type="button"
              onClick={() => void handleStartGenerate()}
              className="w-full h-11 rounded-xl voomcut-gradient text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-[#FF2E93]/25 cursor-pointer hover:opacity-95"
            >
              <Sparkles className="w-4 h-4" />
              <span>Generate</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import {memo, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  AudioLines,
  Ban,
  Briefcase,
  Check,
  Circle,
  Eraser,
  Film,
  Flame,
  Heart,
  Image as ImageIcon,
  Layers,
  Maximize,
  Mic,
  Music,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Shapes,
  Sparkles,
  Square,
  Star,
  Subtitles,
  Trash2,
  Type,
  Upload,
  Volume2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {apiFetch} from '../lib/api';
import {
  type AspectRatio,
  type CaptionPreset,
  type CaptionWordTiming,
  type ClipFilterState,
  DEFAULT_TEXT_STYLE,
  type MediaAsset,
  type ShapeKind,
  type SmartCutMarker,
  type TimelineClip,
  type TrackId,
} from '../types/editor';
import {
  generateSfxWavBlob,
  SFX_PRESETS,
  type SfxPresetId,
} from '../utils/audioEngine';
import {
  BUILT_IN_MUSIC_TRACKS,
  CURATED_STICKER_PRESETS,
  EXPANDED_TEXT_PRESETS,
  generateMusicLoopWavBlob,
  TTS_VOICES,
} from '../utils/builtInLibrary';
import {
  buildPresetPreviewCssFilter,
  FILTER_CATEGORIES,
  FILTER_PRESETS,
  type FilterCategoryId,
  type FilterLutPreset,
} from '../utils/filters';
import {ANIMATION_PRESETS, BRAND_MUSIC_TRACKS} from '../utils/presetsCatalog';
import {
  ASSET_COASTAL_HIGHWAY,
  FONT_FAMILIES,
  TEXT_COLOR_SWATCHES,
} from '../utils/templates';
import {formatTimecode} from '../utils/timecode';
import {AiMagicPanel} from './AiMagicPanel';
import type {BrushToolSettings} from './CanvasPreview';

export type AssetDrawerTab = 'media' | 'audio' | 'filters' | 'text' | 'shapes' | 'ai';

interface AssetDrawerProps {
  activeTab: AssetDrawerTab;
  onTabChange: (tab: AssetDrawerTab) => void;
  projectName: string;
  aspectRatio: AspectRatio;
  totalDuration: number;
  mediaLibrary: MediaAsset[];
  clips: TimelineClip[];
  selectedClip: TimelineClip | null;
  previewThumbUrl?: string;
  drawMode: boolean;
  brushSettings: BrushToolSettings;
  getAssetUrl: (mediaId?: string) => string | undefined;
  onToggleDrawMode: (enabled: boolean) => void;
  onChangeBrush: (next: BrushToolSettings) => void;
  onUndoStroke: () => void;
  onClearStrokes: () => void;
  onImportFiles: (files: FileList) => void;
  onAddMediaToTimeline: (asset: MediaAsset, targetTrack?: TrackId) => void;
  onAddTextClip: (preset?: {
    text: string;
    fontFamily: string;
    color: string;
    fontSize: number;
    captionPreset?: CaptionPreset;
    highlightColor?: string;
  }) => void;
  onAddShapeClip: (kind: ShapeKind, label?: string) => void;
  onApplyFilterPreset: (filter: ClipFilterState, commit?: boolean) => void;
  onSaveVoiceover: (blob: Blob, duration: number) => Promise<void>;
  onAddSfx: (presetId: SfxPresetId) => Promise<void>;
  onAddAudioBlob?: (
    blob: Blob,
    name: string,
    duration: number,
    mimeType: string
  ) => Promise<void>;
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
  hideTabs?: boolean;
  aiFocusSection?: 'all' | 'captions' | 'generate' | 'clipper';
  aiToolsEnabled?: boolean;
  onUpdateClip?: (
    clipId: string,
    updater: (clip: TimelineClip) => TimelineClip,
    commit?: boolean
  ) => void;
  onExtractAudio?: () => void;
  onSwitchToAiCaptions?: () => void;
  onSwitchToStickers?: () => void;
  onOpenDrawMode?: () => void;
  onSwitchToTts?: () => void;
  onAutoLyrics?: () => Promise<void>;
  onAiTextFx?: () => void;
  preferredAudioTab?: 'mic' | 'tts' | 'library' | 'sfx' | 'brand';
  onOpenAutoCaptionsModal?: () => void;
  onEnterCaptions?: () => void;
  onApplyCaptionTemplateToClip?: (
    preset: CaptionPreset,
    highlightColor: string
  ) => void;
  filterScope?: 'clip' | 'track';
  onChangeFilterScope?: (scope: 'clip' | 'track') => void;
  onAddFilterTrackBar?: (filter: ClipFilterState) => void;
  onApplyFilterToAll?: (filter: ClipFilterState) => void;
  filterTargetClip?: TimelineClip | null;
  onDone?: () => void;
}

const TEXT_PRESETS = EXPANDED_TEXT_PRESETS;

const SHAPE_ITEMS: {
  kind: ShapeKind;
  label: string;
  badgeText?: string;
  icon: typeof Square;
}[] = [
  {kind: 'rectangle', label: 'Rectangle', icon: Square},
  {kind: 'circle', label: 'Circle', icon: Circle},
  {kind: 'arrow', label: 'Arrow', icon: ArrowRight},
  {kind: 'star', label: 'Star', icon: Star},
  {kind: 'badge', label: 'LIVE Badge', badgeText: 'LIVE', icon: Flame},
  {kind: 'lightning', label: 'Bolt', icon: Zap},
  {kind: 'heart', label: 'Heart', icon: Heart},
  {kind: 'frame-corners', label: 'Focus Frame', icon: Maximize},
];

const BRUSH_COLORS = [
  '#FF2E93',
  '#FFFFFF',
  '#FF5CAA',
  '#F472B6',
  '#F9A8D4',
  '#000000',
  '#FF1E8A',
];

const FilterThumbnail = memo(function FilterThumbnail({
  preset,
  thumbSrc,
}: {
  preset?: FilterLutPreset;
  thumbSrc: string;
}) {
  const cssFilter = useMemo(
    () => buildPresetPreviewCssFilter(preset),
    [preset]
  );

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#14141C] vc-live-card">
      <img
        src={thumbSrc || ASSET_COASTAL_HIGHWAY}
        alt={preset?.name ?? 'None'}
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
        style={{filter: cssFilter}}
        className={`w-full h-full object-cover block ${
          preset?.chromaticBoost ? 'vc-target-vhs' : 'vc-target-filter'
        }`}
      />
      <div
        className="absolute inset-0 pointer-events-none vc-filter-sheen"
        style={{
          background:
            'linear-gradient(105deg, transparent 20%, rgba(255,255,255,0.28) 50%, transparent 80%)',
        }}
      />
      {preset?.chromaticBoost && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen opacity-50 vc-target-glitch"
          style={{
            background:
              'linear-gradient(90deg, rgba(34,211,238,0.4) 0%, transparent 45%, rgba(255,46,147,0.4) 100%)',
          }}
        />
      )}
      {preset?.shadowTint && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-soft-light vc-target-fade"
          style={{
            backgroundColor: `rgba(${preset.shadowTint[0]},${preset.shadowTint[1]},${preset.shadowTint[2]},${Math.min(0.65, preset.shadowTint[3] * 1.4)})`,
          }}
        />
      )}
      {preset?.highlightTint && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen vc-target-fade"
          style={{
            backgroundColor: `rgba(${preset.highlightTint[0]},${preset.highlightTint[1]},${preset.highlightTint[2]},${Math.min(0.45, preset.highlightTint[3] * 0.9)})`,
          }}
        />
      )}
      {preset?.duotone && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-color opacity-85"
          style={{
            background: `linear-gradient(135deg, rgb(${preset.duotone.dark.join(',')}), rgb(${preset.duotone.light.join(',')}))`,
          }}
        />
      )}
      {(preset?.vignetteBoost ?? 0) >= 24 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, transparent 48%, rgba(0,0,0,0.68) 100%)',
          }}
        />
      )}
    </div>
  );
});

export function AssetDrawer({
  activeTab,
  onTabChange,
  projectName,
  aspectRatio,
  totalDuration,
  mediaLibrary,
  clips,
  selectedClip,
  previewThumbUrl,
  drawMode,
  brushSettings,
  getAssetUrl,
  onToggleDrawMode,
  onChangeBrush,
  onUndoStroke,
  onClearStrokes,
  onImportFiles,
  onAddMediaToTimeline,
  onAddTextClip,
  onAddShapeClip,
  onApplyFilterPreset,
  onSaveVoiceover,
  onAddSfx,
  onSmartEnhance,
  onTrimSilentGaps,
  onGenerateAiClipMarkers,
  onSplitAllAtAiMarkers,
  onJumpToTime,
  onInsertCaptions,
  onTranslateCaptions,
  onInsertHookText,
  onInsertGeneratedArtwork,
  onAddAudioBlob,
  hideTabs = false,
  aiFocusSection = 'all',
  aiToolsEnabled = true,
  onUpdateClip,
  onExtractAudio,
  onSwitchToAiCaptions,
  onSwitchToStickers,
  onOpenDrawMode,
  onSwitchToTts,
  onAutoLyrics,
  onAiTextFx,
  preferredAudioTab,
  onOpenAutoCaptionsModal,
  onEnterCaptions,
  onApplyCaptionTemplateToClip,
  filterScope,
  onChangeFilterScope,
  onAddFilterTrackBar,
  onApplyFilterToAll,
  filterTargetClip,
  onDone,
}: AssetDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Audio sub-mode: Voiceover Mic | AI Voice | Sounds | SFX | Brand Music
  const [audioStudioTab, setAudioStudioTab] = useState<
    'mic' | 'tts' | 'library' | 'sfx' | 'brand'
  >(preferredAudioTab ?? 'mic');

  useEffect(() => {
    if (preferredAudioTab) {
      setAudioStudioTab(preferredAudioTab);
    }
  }, [preferredAudioTab]);
  const [textEditorSubTab, setTextEditorSubTab] = useState<
    'templates' | 'fonts' | 'styles' | 'effects' | 'animations'
  >('templates');
  const [filterCategory, setFilterCategory] = useState<'all' | FilterCategoryId>('all');
  const [filterSearch, setFilterSearch] = useState('');
  const [lyricsBusy, setLyricsBusy] = useState(false);
  const [ttsText, setTtsText] = useState('');
  const [ttsVoice, setTtsVoice] = useState<'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Fenrir'>('Kore');
  const [ttsBusy, setTtsBusy] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [ttsPreviewUrl, setTtsPreviewUrl] = useState<string | null>(null);
  const [ttsPreviewBlob, setTtsPreviewBlob] = useState<Blob | null>(null);
  const [ttsDuration, setTtsDuration] = useState(4);
  const [musicLoadingId, setMusicLoadingId] = useState<string | null>(null);

  // Voiceover Recorder state
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordElapsed, setRecordElapsed] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const audioPreviewUrlRef = useRef<string | null>(null);
  const ttsPreviewUrlRef = useRef<string | null>(null);
  ttsPreviewUrlRef.current = ttsPreviewUrl;

  const stopAudioPreview = () => {
    audioPreviewRef.current?.pause();
    audioPreviewRef.current = null;
    if (audioPreviewUrlRef.current) {
      URL.revokeObjectURL(audioPreviewUrlRef.current);
      audioPreviewUrlRef.current = null;
    }
  };

  const stopRecordingResources = () => {
    if (meterRafRef.current) cancelAnimationFrame(meterRafRef.current);
    if (timerRef.current) window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    meterCtxRef.current?.close().catch(() => {});
    meterCtxRef.current = null;
    setMicLevel(0);
  };

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop();
      }
      stopRecordingResources();
      stopAudioPreview();
      if (ttsPreviewUrlRef.current) {
        URL.revokeObjectURL(ttsPreviewUrlRef.current);
      }
    };
  }, []);

  const startVoiceoverFlow = async () => {
    setMicError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      streamRef.current = stream;

      // 3-2-1 Countdown
      for (const n of [3, 2, 1]) {
        setCountdown(n);
        await new Promise((r) => setTimeout(r, 750));
        if (!streamRef.current) return;
      }
      setCountdown(null);

      // Live level meter via AnalyserNode
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const aCtx = new AudioCtx();
      meterCtxRef.current = aCtx;
      const src = aCtx.createMediaStreamSource(stream);
      const analyser = aCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const dataArr = new Uint8Array(analyser.frequencyBinCount);

      const updateMeter = () => {
        analyser.getByteFrequencyData(dataArr);
        let sum = 0;
        for (let i = 0; i < dataArr.length; i++) sum += dataArr[i];
        setMicLevel(Math.min(100, Math.round((sum / dataArr.length / 128) * 100)));
        meterRafRef.current = requestAnimationFrame(updateMeter);
      };
      meterRafRef.current = requestAnimationFrame(updateMeter);

      const chunks: BlobPart[] = [];
      const rec = new MediaRecorder(stream);
      recorderRef.current = rec;
      recordStartRef.current = performance.now();
      setRecordElapsed(0);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        setRecordElapsed((performance.now() - recordStartRef.current) / 1000);
      }, 100);

      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = async () => {
        const dur = Math.max(0.5, (performance.now() - recordStartRef.current) / 1000);
        setIsRecording(false);
        stopRecordingResources();
        if (chunks.length > 0) {
          const blob = new Blob(chunks, {type: rec.mimeType || 'audio/webm'});
          await onSaveVoiceover(blob, Math.round(dur * 100) / 100);
        }
      };

      rec.start(100);
    } catch {
      stopRecordingResources();
      setCountdown(null);
      setIsRecording(false);
      setMicError('Microphone access was denied. Enable mic permission to record voiceovers.');
    }
  };

  const stopVoiceover = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  const previewSfx = async (id: SfxPresetId) => {
    stopAudioPreview();
    const {blob} = await generateSfxWavBlob(id);
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audioPreviewRef.current = audio;
    audioPreviewUrlRef.current = url;
    audio.onended = () => {
      if (audioPreviewUrlRef.current === url) {
        URL.revokeObjectURL(url);
        audioPreviewUrlRef.current = null;
      }
    };
    audio.play().catch(() => {
      if (audioPreviewUrlRef.current === url) {
        URL.revokeObjectURL(url);
        audioPreviewUrlRef.current = null;
      }
    });
  };

  const previewMusicLoop = async (trackId: string) => {
    setMusicLoadingId(trackId);
    stopAudioPreview();
    try {
      const {blob} = await generateMusicLoopWavBlob(trackId);
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioPreviewRef.current = audio;
      audioPreviewUrlRef.current = url;
      audio.onended = () => {
        if (audioPreviewUrlRef.current === url) {
          URL.revokeObjectURL(url);
          audioPreviewUrlRef.current = null;
        }
      };
      await audio.play().catch(() => {
        if (audioPreviewUrlRef.current === url) {
          URL.revokeObjectURL(url);
          audioPreviewUrlRef.current = null;
        }
      });
    } finally {
      setMusicLoadingId(null);
    }
  };

  const handleAddMusicLoop = async (trackId: string) => {
    setMusicLoadingId(trackId);
    try {
      const {blob, duration, title} = await generateMusicLoopWavBlob(trackId);
      if (onAddAudioBlob) {
        await onAddAudioBlob(blob, title, duration, 'audio/wav');
      }
    } finally {
      setMusicLoadingId(null);
    }
  };

  const handleGenerateTts = async () => {
    if (!ttsText.trim()) {
      setTtsError('Enter script text to generate Voomcut AI Voice.');
      return;
    }
    setTtsBusy(true);
    setTtsError(null);
    try {
      const resp = await apiFetch('/api/ai/tts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({text: ttsText.trim(), voiceName: ttsVoice}),
      });
      const data = (await resp.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!resp.ok || !data.audioBase64) {
        throw new Error('network unstable please try again later');
      }
      const bin = atob(data.audioBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      const blob = new Blob([bytes], {type: data.mimeType || 'audio/wav'});
      const url = URL.createObjectURL(blob);
      if (ttsPreviewUrl) URL.revokeObjectURL(ttsPreviewUrl);
      setTtsPreviewUrl(url);
      setTtsPreviewBlob(blob);

      const probe = new Audio(url);
      await new Promise<void>((resolve) => {
        probe.onloadedmetadata = () => {
          setTtsDuration(
            Math.max(0.8, Math.round((probe.duration || 4) * 100) / 100)
          );
          resolve();
        };
        probe.onerror = () => resolve();
      });
      probe.play().catch(() => {});
    } catch {
      setTtsError('network unstable please try again later');
    } finally {
      setTtsBusy(false);
    }
  };

  const effectiveFilterClip = filterTargetClip ?? selectedClip;
  const activeFilterId = effectiveFilterClip?.filterPreset?.id ?? 'none';
  const activeFilterIntensity = effectiveFilterClip?.filterPreset?.intensity ?? 85;
  const thumbSource = previewThumbUrl || ASSET_COASTAL_HIGHWAY;

  return (
    <div className="flex flex-col h-full bg-[#09090D] overflow-hidden">
      {!hideTabs && (
        <div className="p-1.5 border-b border-white/15 grid grid-cols-6 gap-0.5 bg-[#0D0D12] shrink-0">
          {(
            [
              {id: 'media', label: 'Media', icon: Film},
              {id: 'audio', label: 'Audio', icon: Mic},
              {id: 'filters', label: 'LUTs', icon: Sparkles},
              {id: 'text', label: 'Text', icon: Type},
              {id: 'shapes', label: 'Draw', icon: Shapes},
              {id: 'ai', label: 'AI ✨', icon: Wand2},
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`h-9 rounded-lg text-[10px] font-medium flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FF2E93]/20 text-white border border-[#FF2E93]/60'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    active ? 'text-[#FF5CAA]' : ''
                  }`}
                />
                <span className="truncate leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex-1 overflow-y-auto voomcut-scroll p-3 space-y-4">
        {/* MEDIA TAB */}
        {activeTab === 'media' && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*,image/*,audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onImportFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-3 px-4 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-lg shadow-[#FF2E93]/20 hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Import Video, Photo or Audio</span>
            </button>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-white">
                  Project Media ({mediaLibrary.length})
                </h3>
              </div>

              {mediaLibrary.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/25 bg-[#14141C] p-6 text-center text-xs text-white/65">
                  No media imported yet. Tap above to load local MP4, WebM, JPG, PNG, MP3, or WAV files.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5">
                  {mediaLibrary.map((asset) => (
                    <div
                      key={asset.id}
                      className="rounded-xl bg-[#14141C] border border-white/15 p-2 flex items-center gap-2.5 hover:border-[#FF2E93] transition-colors"
                    >
                      <div className="w-14 h-12 rounded-lg bg-[#09090D] border border-white/15 overflow-hidden shrink-0 flex items-center justify-center relative">
                        {asset.thumbnailUrl || asset.presetUrl ? (
                          <img
                            src={asset.thumbnailUrl || asset.presetUrl}
                            alt={asset.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : asset.kind === 'audio' ? (
                          <Music className="w-5 h-5 text-[#FF2E93]" />
                        ) : asset.kind === 'video' ? (
                          <Film className="w-5 h-5 text-[#FF5CAA]" />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-white/70" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-white truncate">
                          {asset.name}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-white/60 mt-0.5">
                          {asset.kind.toUpperCase()} · {formatTimecode(asset.duration)}
                        </p>
                      </div>

                      <div className="flex flex-col gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onAddMediaToTimeline(asset)}
                          title="Add to main track"
                          className="px-2.5 py-1 rounded-md bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-[#FF2E93]" />
                          <span>Add</span>
                        </button>
                        {asset.kind !== 'audio' && (
                          <button
                            type="button"
                            onClick={() => onAddMediaToTimeline(asset, 'overlay')}
                            title="Add as PIP overlay"
                            className="px-2.5 py-1 rounded-md bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-white/75 hover:text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                          >
                            <Layers className="w-3 h-3 text-[#FF5CAA]" />
                            <span>PIP</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* 37 REAL-TIME PRESET FILTERS & LUTS TAB */}
        {activeTab === 'filters' && (() => {
          const fq = filterSearch.trim().toLowerCase();
          const filteredPresets = FILTER_PRESETS.filter((p) => {
            if (filterCategory !== 'all' && p.category !== filterCategory) return false;
            if (fq && !p.name.toLowerCase().includes(fq) && !p.category.toLowerCase().includes(fq)) {
              return false;
            }
            return true;
          });
          return (
            <div className="space-y-2">
              {/* Scope Toggle (Selected Clip | Timeline Track) + Track Bar + Apply to all */}
              {(onChangeFilterScope || onAddFilterTrackBar || onApplyFilterToAll) && (
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  {onChangeFilterScope && (
                    <div className="flex-1 min-w-[168px] grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#14141C] border border-white/15">
                      <button
                        type="button"
                        onClick={() => onChangeFilterScope('clip')}
                        className={`h-6 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                          (filterScope ?? 'clip') === 'clip'
                            ? 'bg-[#FF2E93]/20 text-white border border-[#FF2E93]/60'
                            : 'text-white/65 hover:text-white'
                        }`}
                      >
                        <Film className="w-3 h-3 text-[#FF2E93] shrink-0" />
                        <span className="truncate">Selected Clip</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeFilterScope('track')}
                        className={`h-6 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                          filterScope === 'track'
                            ? 'bg-[#FF2E93]/20 text-[#FF85C0] ring-1 ring-[#FF2E93]/60'
                            : 'text-white/65 hover:text-white'
                        }`}
                      >
                        <Layers className="w-3 h-3 text-[#FF2E93] shrink-0" />
                        <span className="truncate">Timeline Track</span>
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-1 shrink-0">
                    {onAddFilterTrackBar && (
                      <button
                        type="button"
                        onClick={() =>
                          onAddFilterTrackBar({
                            id:
                              activeFilterId !== 'none'
                                ? activeFilterId
                                : FILTER_PRESETS[0]?.id ?? 'cinema-warm',
                            intensity:
                              activeFilterId !== 'none' ? activeFilterIntensity : 85,
                          })
                        }
                        title="Add draggable multi-clip Filter bar to timeline"
                        className="h-7 px-2 rounded-lg bg-[#FF2E93]/20 border border-[#FF2E93]/60 hover:border-[#FF2E93] text-[10px] font-semibold text-[#FF85C0] flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Track Bar</span>
                      </button>
                    )}
                    {onApplyFilterToAll && (
                      <button
                        type="button"
                        onClick={() =>
                          onApplyFilterToAll({
                            id: activeFilterId,
                            intensity: activeFilterIntensity,
                          })
                        }
                        title="Apply this filter across every filmstrip clip"
                        className="h-7 px-2 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10px] font-semibold text-[#FF85C0] whitespace-nowrap cursor-pointer"
                      >
                        Apply to all
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Search Bar + ✓ Confirm Button */}
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-white/55 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    placeholder={`Search ${FILTER_PRESETS.length} filters & LUTs...`}
                    className="w-full h-8 pl-8 pr-7 rounded-xl bg-[#14141C] border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
                  />
                  {filterSearch && (
                    <button
                      type="button"
                      onClick={() => setFilterSearch('')}
                      aria-label="Clear filter search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-white/60 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDone?.()}
                  aria-label="Confirm filter"
                  title="Confirm filter"
                  className="w-8 h-8 rounded-xl voomcut-gradient text-white flex items-center justify-center shadow-sm cursor-pointer shrink-0 active:scale-95 transition-transform"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>

              {/* Category Filter Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setFilterCategory('all')}
                  className={`h-6 px-2.5 rounded-lg text-[10.5px] font-medium whitespace-nowrap border cursor-pointer transition-colors ${
                    filterCategory === 'all'
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                      : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                  }`}
                >
                  All
                </button>
                {FILTER_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFilterCategory(cat.id)}
                    className={`h-6 px-2.5 rounded-lg text-[10.5px] font-medium whitespace-nowrap border cursor-pointer transition-colors ${
                      filterCategory === cat.id
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* 4-Column Live Preview Grid */}
              <div className="grid grid-cols-4 gap-2 max-h-[158px] overflow-y-auto voomcut-scroll pr-0.5">
                <button
                  type="button"
                  onClick={() => onApplyFilterPreset({id: 'none', intensity: 100}, true)}
                  className="group flex flex-col items-center gap-1 text-center cursor-pointer focus-visible:outline-none"
                >
                  <div
                    className={`w-full aspect-square rounded-xl border bg-[#14141C] flex items-center justify-center transition-colors ${
                      activeFilterId === 'none'
                        ? 'border-[#FF2E93] ring-2 ring-[#FF2E93]/40 text-[#FF5CAA]'
                        : 'border-white/15 text-white/65 group-hover:text-white group-hover:border-[#FF5CAA]'
                    }`}
                  >
                    <Ban className="w-5 h-5" />
                  </div>
                  <span
                    className={`text-[10px] font-medium leading-tight ${
                      activeFilterId === 'none' ? 'text-white font-semibold' : 'text-white/65'
                    }`}
                  >
                    None
                  </span>
                </button>

                {filteredPresets.map((preset) => {
                  const isActive = activeFilterId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onApplyFilterPreset(
                          {
                            id: preset.id,
                            intensity:
                              activeFilterId === preset.id
                                ? activeFilterIntensity
                                : 85,
                          },
                          true
                        )
                      }
                      className="vc-card-tile group flex flex-col items-center gap-1 text-center cursor-pointer focus-visible:outline-none"
                    >
                      <div
                        className={`w-full aspect-square rounded-xl border relative overflow-hidden bg-[#14141C] transition-all ${
                          isActive
                            ? 'border-[#FF2E93] ring-2 ring-[#FF2E93]/50'
                            : 'border-white/15 group-hover:border-[#FF5CAA]'
                        }`}
                      >
                        <FilterThumbnail preset={preset} thumbSrc={thumbSource} />
                        <span
                          className="absolute bottom-1 right-1 w-2 h-2 rounded-full border border-white/80"
                          style={{background: preset.swatch}}
                        />
                      </div>
                      <span
                        className={`text-[10px] font-medium leading-tight truncate w-full px-0.5 ${
                          isActive ? 'text-white font-semibold' : 'text-white/65'
                        }`}
                      >
                        {preset.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Intensity Slider + Reset */}
              <div className="rounded-xl bg-[#14141C] border border-white/15 px-2.5 py-2 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-white">Intensity</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-[#FF85C0]">
                      {activeFilterId === 'none'
                        ? 'Original'
                        : `${FILTER_PRESETS.find((f) => f.id === activeFilterId)?.name ?? activeFilterId} · ${activeFilterIntensity}%`}
                    </span>
                    {activeFilterId !== 'none' && (
                      <button
                        type="button"
                        onClick={() => onApplyFilterPreset({id: 'none', intensity: 100}, true)}
                        title="Reset filter"
                        className="text-white/65 hover:text-white cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  disabled={activeFilterId === 'none'}
                  value={activeFilterId === 'none' ? 0 : activeFilterIntensity}
                  onChange={(e) =>
                    onApplyFilterPreset(
                      {id: activeFilterId, intensity: Number(e.target.value)},
                      false
                    )
                  }
                  onPointerUp={(e) =>
                    onApplyFilterPreset(
                      {
                        id: activeFilterId,
                        intensity: Number((e.target as HTMLInputElement).value),
                      },
                      true
                    )
                  }
                  className="voomcut-slider w-full disabled:opacity-35"
                />
              </div>
            </div>
          );
        })()}

        {/* TEXT TAB: 8-ACTION HUB + INLINE TEMPLATES / FONTS / STYLES / EFFECTS / ANIMATIONS */}
        {activeTab === 'text' && (
          <div className="space-y-3">
            {/* 8 Requested Text Tools Grid */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => onAiTextFx?.()}
                className="h-12 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FF2E93]" />
                <span className="text-[9.5px] font-medium truncate px-0.5">
                  AI text FX
                </span>
              </button>

              <button
                type="button"
                onClick={() => onAddTextClip()}
                className="h-12 rounded-xl voomcut-gradient text-white flex flex-col items-center justify-center gap-0.5 shadow-md shadow-[#FF2E93]/20 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="text-[9.5px] font-semibold truncate px-0.5">
                  Add text
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onOpenAutoCaptionsModal) {
                    onOpenAutoCaptionsModal();
                  } else {
                    onSwitchToAiCaptions?.();
                  }
                }}
                className="h-12 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              >
                <Subtitles className="w-3.5 h-3.5 text-[#FF2E93]" />
                <span className="text-[9.5px] font-medium truncate px-0.5">
                  Auto Captions
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSwitchToStickers?.()}
                className="h-12 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              >
                <Shapes className="w-3.5 h-3.5 text-[#FF5CAA]" />
                <span className="text-[9.5px] font-medium truncate px-0.5">
                  Stickers
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenDrawMode?.()}
                className="h-12 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-[#FF2E93]" />
                <span className="text-[9.5px] font-medium truncate px-0.5">
                  Draw
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTextEditorSubTab('templates')}
                className={`h-12 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  textEditorSubTab === 'templates'
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#14141C] border-white/15 text-white'
                }`}
              >
                <Type className="w-3.5 h-3.5 text-[#FF2E93]" />
                <span className="text-[9.5px] font-medium truncate px-0.5">
                  Text template
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSwitchToTts?.()}
                className="h-12 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#FF5CAA]" />
                <span className="text-[9.5px] font-medium truncate px-0.5">
                  Text to audio
                </span>
              </button>

              <button
                type="button"
                disabled={lyricsBusy}
                onClick={async () => {
                  if (!onAutoLyrics) return;
                  setLyricsBusy(true);
                  try {
                    await onAutoLyrics();
                  } finally {
                    setLyricsBusy(false);
                  }
                }}
                className="h-12 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-50"
              >
                <Music className="w-3.5 h-3.5 text-[#FF5CAA]" />
                <span className="text-[9.5px] font-medium truncate px-0.5">
                  {lyricsBusy ? 'Syncing...' : 'Auto lyrics'}
                </span>
              </button>
            </div>

            {/* Live Selected Text Input Box */}
            {selectedClip?.type === 'text' && selectedClip.textStyle && onUpdateClip && (
              <div className="rounded-xl bg-[#14141C] border border-white/15 p-2.5 space-y-2">
                <input
                  type="text"
                  value={selectedClip.textStyle.text}
                  onChange={(e) =>
                    onUpdateClip(
                      selectedClip.id,
                      (c) => ({
                        ...c,
                        name: e.target.value || 'Text',
                        textStyle: {
                          ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                          text: e.target.value,
                        },
                      }),
                      false
                    )
                  }
                  onBlur={() => onUpdateClip(selectedClip.id, (c) => c, true)}
                  placeholder="Enter your text..."
                  className="w-full h-9 px-2.5 rounded-lg bg-[#09090D] border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
                />
              </div>
            )}

            {/* Text Studio Editor Sub-Tabs: Templates | Fonts | Styles | Effects | Animations */}
            <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#14141C] border border-white/15">
              {(
                [
                  {id: 'templates', label: 'Templates'},
                  {id: 'fonts', label: 'Fonts'},
                  {id: 'styles', label: 'Styles'},
                  {id: 'effects', label: 'Effects'},
                  {id: 'animations', label: 'Animations'},
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTextEditorSubTab(t.id)}
                  className={`h-7 rounded-lg text-[10px] font-semibold truncate cursor-pointer ${
                    textEditorSubTab === t.id
                      ? 'voomcut-gradient text-white'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {textEditorSubTab === 'templates' && (
              <div className="grid grid-cols-1 gap-1.5">
                {TEXT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onAddTextClip(preset)}
                    className="p-2.5 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p
                        className="text-sm font-bold truncate"
                        style={{
                          fontFamily: preset.fontFamily,
                          color:
                            preset.color.toUpperCase() === '#000000'
                              ? '#FFFFFF'
                              : preset.color,
                        }}
                      >
                        {preset.text}
                      </p>
                      <p className="text-[10px] text-white/60 mt-0.5">
                        {preset.label} · {preset.fontFamily}
                      </p>
                    </div>
                    <Plus className="w-4 h-4 text-[#FF2E93] shrink-0" />
                  </button>
                ))}
              </div>
            )}

            {textEditorSubTab === 'fonts' && (
              <div className="grid grid-cols-2 gap-1.5">
                {FONT_FAMILIES.map((font) => {
                  const active =
                    selectedClip?.type === 'text' &&
                    selectedClip.textStyle?.fontFamily === font.value;
                  return (
                    <button
                      key={font.value}
                      type="button"
                      onClick={() => {
                        if (selectedClip?.type === 'text' && onUpdateClip) {
                          onUpdateClip(
                            selectedClip.id,
                            (c) => ({
                              ...c,
                              textStyle: {
                                ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                                fontFamily: font.value,
                              },
                            }),
                            true
                          );
                        } else {
                          onAddTextClip({
                            text: 'Voomcut Title',
                            fontFamily: font.value,
                            color: '#FFFFFF',
                            fontSize: 64,
                          });
                        }
                      }}
                      style={{fontFamily: font.value}}
                      className={`h-10 px-2.5 rounded-xl border text-xs font-semibold truncate cursor-pointer ${
                        active
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                          : 'bg-[#14141C] border-white/15 text-white/80 hover:border-[#FF5CAA]'
                      }`}
                    >
                      {font.label}
                    </button>
                  );
                })}
              </div>
            )}

            {textEditorSubTab === 'styles' && (
              <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
                {selectedClip?.type === 'text' &&
                selectedClip.textStyle &&
                onUpdateClip ? (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {TEXT_COLOR_SWATCHES.map((sw) => (
                        <button
                          key={sw}
                          type="button"
                          onClick={() =>
                            onUpdateClip(
                              selectedClip.id,
                              (c) => ({
                                ...c,
                                textStyle: {
                                  ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                                  color: sw,
                                },
                              }),
                              true
                            )
                          }
                          aria-label={`Text color ${sw}`}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                            selectedClip.textStyle?.color === sw
                              ? 'border-[#FF2E93] scale-110'
                              : 'border-white/25'
                          }`}
                          style={{backgroundColor: sw}}
                        />
                      ))}
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-white/80">Font Size</span>
                        <span className="font-mono-tabular text-[#FF85C0]">
                          {selectedClip.textStyle.fontSize}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={24}
                        max={128}
                        value={selectedClip.textStyle.fontSize}
                        onChange={(e) =>
                          onUpdateClip(
                            selectedClip.id,
                            (c) => ({
                              ...c,
                              textStyle: {
                                ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                                fontSize: Number(e.target.value),
                              },
                            }),
                            false
                          )
                        }
                        onPointerUp={() => onUpdateClip(selectedClip.id, (c) => c, true)}
                        className="voomcut-slider w-full"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateClip(
                            selectedClip.id,
                            (c) => ({
                              ...c,
                              textStyle: {
                                ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                                outline: !c.textStyle?.outline,
                              },
                            }),
                            true
                          )
                        }
                        className={`h-8 rounded-lg border text-[11px] font-medium cursor-pointer ${
                          selectedClip.textStyle.outline
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                            : 'bg-[#09090D] border-white/15 text-white/75'
                        }`}
                      >
                        Stroke
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateClip(
                            selectedClip.id,
                            (c) => ({
                              ...c,
                              textStyle: {
                                ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                                shadow: !c.textStyle?.shadow,
                              },
                            }),
                            true
                          )
                        }
                        className={`h-8 rounded-lg border text-[11px] font-medium cursor-pointer ${
                          selectedClip.textStyle.shadow
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                            : 'bg-[#09090D] border-white/15 text-white/75'
                        }`}
                      >
                        Shadow
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateClip(
                            selectedClip.id,
                            (c) => {
                              const currentlyPill =
                                c.textStyle?.captionPreset === 'pop-bold';
                              return {
                                ...c,
                                textStyle: {
                                  ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                                  captionPreset: currentlyPill ? 'none' : 'pop-bold',
                                  highlightColor:
                                    c.textStyle?.highlightColor || '#FF2E93',
                                },
                              };
                            },
                            true
                          )
                        }
                        className={`h-8 rounded-lg border text-[11px] font-medium cursor-pointer ${
                          selectedClip.textStyle.captionPreset === 'pop-bold'
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                            : 'bg-[#09090D] border-white/15 text-white/75'
                        }`}
                      >
                        Pill Box
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-white/60 text-center py-2">
                    Tap Add text or select a text layer to customize font styles.
                  </p>
                )}
              </div>
            )}

            {textEditorSubTab === 'effects' && (
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    {id: 'none', label: 'Clean Classic', accent: '#FFFFFF'},
                    {id: 'pop-bold', label: 'Voomcut Pop Pill', accent: '#FF5CAA'},
                    {id: 'neon-glow', label: 'Neon Pink Glow', accent: '#FF2E93'},
                    {id: 'karaoke', label: 'Karaoke Spotlight', accent: '#F472B6'},
                    {id: 'minimal', label: 'Minimal Subtitle', accent: '#FF1E8A'},
                  ] as const
                ).map((ef) => {
                  const active =
                    selectedClip?.type === 'text' &&
                    (selectedClip.textStyle?.captionPreset ?? 'none') === ef.id;
                  return (
                    <button
                      key={ef.id}
                      type="button"
                      onClick={() => {
                        if (selectedClip?.type === 'text' && onUpdateClip) {
                          onUpdateClip(
                            selectedClip.id,
                            (c) => ({
                              ...c,
                              textStyle: {
                                ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                                captionPreset: ef.id,
                                highlightColor: ef.accent,
                              },
                            }),
                            true
                          );
                        } else {
                          onAddTextClip({
                            text: ef.label.toUpperCase(),
                            fontFamily: 'Plus Jakarta Sans',
                            color: '#FFFFFF',
                            fontSize: 60,
                            captionPreset: ef.id,
                            highlightColor: ef.accent,
                          });
                        }
                      }}
                      className={`h-10 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-2 cursor-pointer ${
                        active
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                          : 'bg-[#14141C] border-white/15 text-white/80 hover:border-[#FF5CAA]'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                        style={{backgroundColor: ef.accent}}
                      />
                      <span className="truncate">{ef.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {textEditorSubTab === 'animations' && (
              <div className="grid grid-cols-3 gap-1.5">
                {ANIMATION_PRESETS.filter((p) => p.mode === 'in' || p.mode === 'combo')
                  .slice(0, 9)
                  .map((anim) => {
                    const slotKey = anim.mode;
                    const active =
                      selectedClip?.type === 'text' &&
                      selectedClip.animation?.[slotKey]?.id === anim.id;
                    return (
                      <button
                        key={anim.id}
                        type="button"
                        onClick={() => {
                          if (selectedClip?.type === 'text' && onUpdateClip) {
                            onUpdateClip(
                              selectedClip.id,
                              (c) => ({
                                ...c,
                                animation: {
                                  ...(c.animation ?? {}),
                                  [slotKey]: {
                                    id: anim.id,
                                    duration: slotKey === 'combo' ? 1.5 : 0.6,
                                  },
                                },
                              }),
                              true
                            );
                          }
                        }}
                        className={`h-9 px-2 rounded-xl border text-[10px] font-semibold truncate cursor-pointer ${
                          active
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                            : 'bg-[#14141C] border-white/15 text-white/80 hover:border-[#FF5CAA]'
                        }`}
                      >
                        {anim.label}
                      </button>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* SHAPES, STICKERS & DOODLE BRUSH TAB */}
        {activeTab === 'shapes' && (
          <div className="space-y-5">
            {/* Freehand Draw / Neon Brush Controls */}
            <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Pencil className="w-3.5 h-3.5 text-[#FF2E93]" />
                  <span>Doodle & Neon Brush</span>
                </span>
                <button
                  type="button"
                  onClick={() => onToggleDrawMode(!drawMode)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                    drawMode
                      ? 'voomcut-gradient text-white shadow-md shadow-[#FF2E93]/30'
                      : 'bg-[#09090D] border border-white/15 text-white hover:border-[#FF2E93]'
                  }`}
                >
                  {drawMode ? 'Done Drawing' : 'Draw on Canvas'}
                </button>
              </div>

              {/* Brush Mode: Ink / Neon / Eraser */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onChangeBrush({...brushSettings, neon: false, eraser: false})
                  }
                  className={`h-8 rounded-lg text-[11px] font-medium border cursor-pointer ${
                    !brushSettings.neon && !brushSettings.eraser
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                      : 'bg-[#09090D] border-white/15 text-white/75'
                  }`}
                >
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeBrush({...brushSettings, neon: true, eraser: false})
                  }
                  className={`h-8 rounded-lg text-[11px] font-medium border cursor-pointer ${
                    brushSettings.neon && !brushSettings.eraser
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                      : 'bg-[#09090D] border-white/15 text-white/75'
                  }`}
                >
                  Neon Glow
                </button>
                <button
                  type="button"
                  onClick={() => onChangeBrush({...brushSettings, eraser: true})}
                  className={`h-8 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 cursor-pointer ${
                    brushSettings.eraser
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                      : 'bg-[#09090D] border-white/15 text-white/75'
                  }`}
                >
                  <Eraser className="w-3 h-3" />
                  <span>Eraser</span>
                </button>
              </div>

              {/* Brush Color Swatches */}
              {!brushSettings.eraser && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {BRUSH_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        onChangeBrush({...brushSettings, color: c, eraser: false})
                      }
                      aria-label={`Brush color ${c}`}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                        brushSettings.color === c
                          ? 'border-[#FF2E93] scale-110'
                          : 'border-white/25'
                      }`}
                      style={{backgroundColor: c}}
                    />
                  ))}
                  <input
                    type="color"
                    value={brushSettings.color}
                    onChange={(e) =>
                      onChangeBrush({
                        ...brushSettings,
                        color: e.target.value,
                        eraser: false,
                      })
                    }
                    aria-label="Custom brush color"
                    className="w-6 h-6 rounded-full bg-transparent border border-white/25 cursor-pointer"
                  />
                </div>
              )}

              {/* Size & Opacity */}
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">Brush Size</span>
                  <span className="font-mono-tabular text-[#FF85C0]">
                    {brushSettings.size}px
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={64}
                  value={brushSettings.size}
                  onChange={(e) =>
                    onChangeBrush({...brushSettings, size: Number(e.target.value)})
                  }
                  className="voomcut-slider w-full"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">Opacity</span>
                  <span className="font-mono-tabular text-[#FF85C0]">
                    {Math.round(brushSettings.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(brushSettings.opacity * 100)}
                  onChange={(e) =>
                    onChangeBrush({
                      ...brushSettings,
                      opacity: Number(e.target.value) / 100,
                    })
                  }
                  className="voomcut-slider w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={onUndoStroke}
                  className="h-8 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-white text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Undo Stroke</span>
                </button>
                <button
                  type="button"
                  onClick={onClearStrokes}
                  className="h-8 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] hover:text-[#FF85C0] text-white text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear Ink</span>
                </button>
              </div>
            </div>

            {/* Curated Built-In Stickers */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-white">
                  Voomcut Stickers
                </h3>
                <span className="text-[10px] text-white/55">Vector SVG</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {CURATED_STICKER_PRESETS.map((stk) => (
                  <button
                    key={stk.id}
                    type="button"
                    onClick={() =>
                      void onInsertGeneratedArtwork(
                        stk.label,
                        stk.svg,
                        'sticker',
                        320,
                        180
                      )
                    }
                    className="p-1.5 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] flex flex-col items-center gap-1 cursor-pointer transition-colors"
                  >
                    <img
                      src={`data:image/svg+xml;utf8,${encodeURIComponent(stk.svg)}`}
                      alt={stk.label}
                      className="w-10 h-10 object-contain"
                    />
                    <span className="text-[9px] text-white/80 truncate w-full text-center">
                      {stk.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Vector Shapes */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-white">
                Vector Shapes
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {SHAPE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => onAddShapeClip(item.kind, item.badgeText)}
                      className="p-2.5 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] flex items-center gap-2 text-left transition-colors cursor-pointer"
                    >
                      <div className="w-8 h-8 rounded-lg bg-[#FF2E93]/20 flex items-center justify-center text-[#FF2E93] shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-medium text-white truncate">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* PRO AUDIO STUDIO: EXTRACT, SOUNDS, SOUND FX, RECORD, TEXT TO AUDIO, BRAND MUSIC */}
        {activeTab === 'audio' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onExtractAudio?.()}
                className="h-11 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              >
                <AudioLines className="w-3.5 h-3.5 text-[#FF2E93]" />
                <span className="text-[10px] font-medium">Extract</span>
              </button>
              <button
                type="button"
                onClick={() => setAudioStudioTab('library')}
                className={`h-11 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  audioStudioTab === 'library'
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#14141C] border-white/15 text-white'
                }`}
              >
                <Music className="w-3.5 h-3.5 text-[#FF2E93]" />
                <span className="text-[10px] font-medium">Sounds</span>
              </button>
              <button
                type="button"
                onClick={() => setAudioStudioTab('sfx')}
                className={`h-11 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  audioStudioTab === 'sfx'
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#14141C] border-white/15 text-white'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5 text-[#FF5CAA]" />
                <span className="text-[10px] font-medium">Sound FX</span>
              </button>
              <button
                type="button"
                onClick={() => setAudioStudioTab('mic')}
                className={`h-11 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  audioStudioTab === 'mic'
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#14141C] border-white/15 text-white'
                }`}
              >
                <Mic className="w-3.5 h-3.5 text-[#FF2E93]" />
                <span className="text-[10px] font-medium">Record</span>
              </button>
              <button
                type="button"
                onClick={() => setAudioStudioTab('tts')}
                className={`h-11 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  audioStudioTab === 'tts'
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#14141C] border-white/15 text-white'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5 text-[#FF5CAA]" />
                <span className="text-[10px] font-medium">Text to audio</span>
              </button>
              <button
                type="button"
                onClick={() => setAudioStudioTab('brand')}
                className={`h-11 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  audioStudioTab === 'brand'
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#14141C] border-white/15 text-white'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5 text-[#FF5CAA]" />
                <span className="text-[10px] font-medium">Brand music</span>
              </button>
            </div>

            {audioStudioTab === 'mic' && (
              <div className="rounded-xl bg-[#14141C] border border-white/15 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Mic className="w-4 h-4 text-[#FF2E93]" />
                    <span>Microphone Recorder</span>
                  </span>
                  {isRecording && (
                    <span className="text-[11px] font-mono-tabular text-[#FF85C0] flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#FF2E93] animate-pulse" />
                      REC {recordElapsed.toFixed(1)}s
                    </span>
                  )}
                </div>

                {micError && (
                  <p className="text-[11px] text-[#FF85C0] leading-snug">{micError}</p>
                )}

                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-white/65">
                    <span>Mic Input Level</span>
                    <span className="font-mono-tabular">{micLevel}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full voomcut-gradient transition-all duration-75"
                      style={{width: `${micLevel}%`}}
                    />
                  </div>
                </div>

                {countdown !== null ? (
                  <div className="h-10 rounded-xl bg-[#FF2E93]/20 border border-[#FF2E93] flex items-center justify-center text-sm font-bold text-[#FF85C0]">
                    Starting in {countdown}...
                  </div>
                ) : isRecording ? (
                  <button
                    type="button"
                    onClick={stopVoiceover}
                    className="w-full h-10 rounded-xl bg-[#FF2E93] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop & Place at Playhead</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startVoiceoverFlow()}
                    className="w-full h-10 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-md shadow-[#FF2E93]/20 hover:opacity-95 cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                    <span>Record Voiceover (3-2-1)</span>
                  </button>
                )}
              </div>
            )}

            {audioStudioTab === 'tts' && !aiToolsEnabled && (
              <div className="rounded-xl bg-[#14141C] border border-white/15 p-3.5 space-y-1.5">
                <div className="text-xs font-semibold text-[#FF85C0]">
                  Voomcut AI Voice Paused
                </div>
                <p className="text-[11px] text-white/65 leading-relaxed">
                  Voomcut AI speech tools are temporarily paused by admin settings. You can still record live microphone voiceovers or add music and SFX tracks.
                </p>
              </div>
            )}

            {audioStudioTab === 'tts' && aiToolsEnabled && (
              <div className="rounded-xl bg-[#14141C] border border-white/15 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Wand2 className="w-4 h-4 text-[#FF2E93]" />
                    <span>Voomcut AI Text-to-Speech</span>
                  </span>
                </div>

                <textarea
                  rows={3}
                  maxLength={600}
                  value={ttsText}
                  onChange={(e) => setTtsText(e.target.value)}
                  placeholder="Type narration script for Voomcut AI Voice..."
                  className="w-full rounded-lg bg-[#09090D] border border-white/15 p-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93] resize-none"
                />

                <div className="grid grid-cols-2 gap-1.5">
                  {TTS_VOICES.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setTtsVoice(v.id)}
                      className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                        ttsVoice === v.id
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                          : 'bg-[#09090D] border-white/15 text-white/80 hover:border-[#FF5CAA]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold">{v.label}</div>
                      <div className="text-[9px] text-white/60">{v.tone}</div>
                    </button>
                  ))}
                </div>

                {ttsError && (
                  <p className="text-[11px] text-[#FF85C0] leading-snug">{ttsError}</p>
                )}

                <button
                  type="button"
                  disabled={ttsBusy}
                  onClick={() => void handleGenerateTts()}
                  className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{ttsBusy ? 'Synthesizing Voice...' : 'Generate AI Voice'}</span>
                </button>

                {ttsPreviewUrl && ttsPreviewBlob && (
                  <div className="rounded-lg bg-[#09090D] border border-white/15 p-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-white font-mono-tabular truncate">
                      {ttsVoice} · {ttsDuration.toFixed(1)}s
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          audioPreviewRef.current?.pause();
                          const a = new Audio(ttsPreviewUrl);
                          audioPreviewRef.current = a;
                          a.play().catch(() => {});
                        }}
                        className="w-7 h-7 rounded-lg bg-[#14141C] border border-white/15 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
                        aria-label="Preview generated voice"
                      >
                        <Play className="w-3 h-3 fill-current" />
                      </button>
                      {onAddAudioBlob && (
                        <button
                          type="button"
                          onClick={() =>
                            void onAddAudioBlob(
                              ttsPreviewBlob,
                              `AI Voice (${ttsVoice})`,
                              ttsDuration,
                              'audio/wav'
                            )
                          }
                          className="h-7 px-2.5 rounded-lg voomcut-gradient text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Track</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {audioStudioTab === 'library' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-[#FF2E93]" />
                    <span>Voomcut Sounds Library</span>
                  </h3>
                  <span className="text-[10px] text-white/55">Royalty-Free</span>
                </div>

                <div className="space-y-1.5">
                  {BUILT_IN_MUSIC_TRACKS.map((track) => (
                    <div
                      key={track.id}
                      className="rounded-xl bg-[#14141C] border border-white/15 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">
                          {track.title}
                        </p>
                        <p className="text-[10px] font-mono-tabular text-white/60">
                          {track.genre} · {track.bpm} BPM · {track.duration}s
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={musicLoadingId === track.id}
                          onClick={() => void previewMusicLoop(track.id)}
                          aria-label={`Preview ${track.title}`}
                          className="w-7 h-7 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-white/75 flex items-center justify-center cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                        </button>
                        <button
                          type="button"
                          disabled={musicLoadingId === track.id}
                          onClick={() => void handleAddMusicLoop(track.id)}
                          className="h-7 px-2.5 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-[#FF2E93]" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {audioStudioTab === 'sfx' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-[#FF2E93]" />
                    <span>Instant Sound FX Library</span>
                  </h3>
                  <span className="text-[10px] text-white/55">Offline WAV</span>
                </div>

                <div className="space-y-1.5">
                  {SFX_PRESETS.map((sfx) => (
                    <div
                      key={sfx.id}
                      className="rounded-xl bg-[#14141C] border border-white/15 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">
                          {sfx.name}
                        </p>
                        <p className="text-[10px] font-mono-tabular text-white/60">
                          {sfx.duration.toFixed(2)}s
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void previewSfx(sfx.id)}
                          title={`Preview ${sfx.name}`}
                          aria-label={`Preview ${sfx.name}`}
                          className="w-7 h-7 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-white/75 flex items-center justify-center cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onAddSfx(sfx.id)}
                          className="h-7 px-2.5 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-[#FF2E93]" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {audioStudioTab === 'brand' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#FF2E93]" />
                    <span>Voomcut Brand Music (Commercial Safe)</span>
                  </h3>
                  <span className="text-[10px] text-[#FF85C0]">Cleared</span>
                </div>

                <div className="space-y-1.5">
                  {BRAND_MUSIC_TRACKS.map((bm, idx) => {
                    const mappedLoopId =
                      idx === 0
                        ? 'upbeat-vlog'
                        : idx === 1
                          ? 'acoustic-breeze'
                          : 'cinema-riser';
                    return (
                      <div
                        key={bm.id}
                        className="rounded-xl bg-[#14141C] border border-white/15 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">
                            {bm.title}
                          </p>
                          <p className="text-[10px] font-mono-tabular text-white/60">
                            Commercial · {bm.bpm} BPM · {bm.duration}s
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={musicLoadingId === mappedLoopId}
                            onClick={() => void previewMusicLoop(mappedLoopId)}
                            className="w-7 h-7 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-white/75 flex items-center justify-center cursor-pointer"
                            aria-label={`Preview ${bm.title}`}
                          >
                            <Play className="w-3 h-3 fill-current" />
                          </button>
                          <button
                            type="button"
                            disabled={musicLoadingId === mappedLoopId}
                            onClick={async () => {
                              setMusicLoadingId(mappedLoopId);
                              try {
                                const res = await generateMusicLoopWavBlob(mappedLoopId);
                                if (onAddAudioBlob) {
                                  await onAddAudioBlob(
                                    res.blob,
                                    bm.title,
                                    bm.duration,
                                    'audio/wav'
                                  );
                                }
                              } finally {
                                setMusicLoadingId(null);
                              }
                            }}
                            className="h-7 px-2.5 rounded-lg voomcut-gradient text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Use</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* AI MAGIC SUITE TAB */}
        {activeTab === 'ai' &&
          (!aiToolsEnabled ? (
            <div className="p-3.5">
              <div className="rounded-xl bg-[#14141C] border border-white/15 p-4 space-y-1.5">
                <div className="text-xs font-semibold text-[#FF85C0]">
                  Voomcut AI Tools Paused
                </div>
                <p className="text-[11px] text-white/65 leading-relaxed">
                  Voomcut AI tools are temporarily unavailable via live studio settings. All manual timeline, grading, filters, audio, and export tools remain active.
                </p>
              </div>
            </div>
          ) : (
            <AiMagicPanel
              projectName={projectName}
              aspectRatio={aspectRatio}
              totalDuration={totalDuration}
              clips={clips}
              selectedClip={selectedClip}
              mediaLibrary={mediaLibrary}
              getAssetUrl={getAssetUrl}
              onSmartEnhance={onSmartEnhance}
              onTrimSilentGaps={onTrimSilentGaps}
              onGenerateAiClipMarkers={onGenerateAiClipMarkers}
              onSplitAllAtAiMarkers={onSplitAllAtAiMarkers}
              onJumpToTime={onJumpToTime}
              onInsertCaptions={onInsertCaptions}
              onTranslateCaptions={onTranslateCaptions}
              onInsertHookText={onInsertHookText}
              onInsertGeneratedArtwork={onInsertGeneratedArtwork}
              focusSection={aiFocusSection}
              onOpenAutoCaptionsModal={onOpenAutoCaptionsModal}
              onEnterCaptions={onEnterCaptions}
              onApplyCaptionTemplateToClip={onApplyCaptionTemplateToClip}
              onAutoLyrics={onAutoLyrics}
            />
          ))}
      </div>
    </div>
  );
}

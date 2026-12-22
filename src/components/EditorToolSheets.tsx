import {type ReactNode, useRef, useState} from 'react';
import {
  Activity,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  AudioLines,
  Box,
  Camera,
  Check,
  ChevronLeft,
  ChevronsLeft,
  Copy,
  Crop,
  Crosshair,
  Diamond,
  Droplet,
  Expand,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal,
  FlipVertical,
  Gauge,
  Grid3X3,
  KeyRound,
  Languages,
  Layers,
  Lightbulb,
  Lock,
  Mic,
  Palette,
  Pipette,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  Shapes,
  Sliders,
  Snowflake,
  Sparkles,
  Subtitles,
  SunMedium,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserMinus,
  Volume2,
  VolumeX,
  Wand2,
  Wind,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  type AspectRatio,
  type BeatAutoCutPreset,
  type BlendMode,
  type CanvasFrameSettings,
  type ClipAdjustments,
  type ClipCrop,
  type ClipFilterState,
  type ClipMask,
  type ClipTransition,
  type CropAspectPreset,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_CHROMA_KEY,
  DEFAULT_CROP,
  DEFAULT_MASK,
  DEFAULT_TRANSFORM,
  DEFAULT_VIDEO_EFFECTS,
  type MaskShapeType,
  type MediaAsset,
  type TimelineClip,
  type WatermarkMode,
} from '../types/editor';
import {VOICE_PRESETS} from '../utils/audioEngine';
import {FILTER_PRESETS} from '../utils/filters';
import {
  formatShortTimecode,
  getCanvasDimensions,
  SPEED_RAMP_PRESETS,
} from '../utils/timecode';
import {findClipTransitionSeam} from '../utils/transitions';
import {TransitionCatalogBody} from './TransitionPicker';

export type EditorDockTool =
  | 'edit'
  | 'audio'
  | 'text'
  | 'effects'
  | 'animations'
  | 'overlay'
  | 'captions'
  | 'filters'
  | 'adjust'
  | 'stickers'
  | 'generate-media'
  | 'ai-avatar'
  | 'aspect-ratio'
  | 'background';

export const EDITOR_DOCK_TOOLS: {
  id: EditorDockTool;
  label: string;
  badge?: string;
  sparkle?: boolean;
}[] = [
  {id: 'edit', label: 'Edit'},
  {id: 'audio', label: 'Audio'},
  {id: 'text', label: 'Text'},
  {id: 'effects', label: 'Effects'},
  {id: 'overlay', label: 'Overlay'},
  {id: 'captions', label: 'Captions'},
  {id: 'filters', label: 'Filters'},
  {id: 'adjust', label: 'Adjust'},
  {id: 'stickers', label: 'Stickers'},
  {id: 'generate-media', label: 'Generate media', badge: 'AI'},
  {id: 'ai-avatar', label: 'AI avatar', sparkle: true},
  {id: 'aspect-ratio', label: 'Aspect ratio'},
  {id: 'background', label: 'Background'},
];

export const PRIMARY_EDITOR_DOCK_TOOLS = EDITOR_DOCK_TOOLS;

const ASPECT_OPTIONS: {
  ratio: AspectRatio;
  label: string;
  desc: string;
}[] = [
  {ratio: '9:16', label: '9:16', desc: 'Reels & Shorts'},
  {ratio: '16:9', label: '16:9', desc: 'Widescreen'},
  {ratio: '4:5', label: '4:5', desc: 'Feed Portrait'},
  {ratio: '1:1', label: '1:1', desc: 'Square'},
  {ratio: '3:4', label: '3:4', desc: 'Classic Card'},
];

const BLEND_MODES: {id: BlendMode; label: string}[] = [
  {id: 'normal', label: 'Normal'},
  {id: 'screen', label: 'Screen'},
  {id: 'multiply', label: 'Multiply'},
  {id: 'overlay', label: 'Overlay'},
  {id: 'lighten', label: 'Lighten'},
  {id: 'soft-light', label: 'Soft Light'},
];

type EditSubPanel =
  | 'none'
  | 'trim'
  | 'fade'
  | 'volume'
  | 'speed'
  | 'beats'
  | 'adjust'
  | 'filters'
  | 'retouch'
  | 'removebg'
  | 'relight'
  | 'opacity'
  | 'blend'
  | 'motionblur'
  | 'lipsync'
  | 'transform'
  | 'autoreframe'
  | 'stabilize'
  | 'audiofx'
  | 'mask'
  | 'airemix'
  | 'crossfade'
  | 'effectfx';

const MASK_SHAPES_QUICK: {id: MaskShapeType; label: string}[] = [
  {id: 'none', label: 'None'},
  {id: 'circle', label: 'Circle'},
  {id: 'rectangle', label: 'Rect'},
  {id: 'split-h', label: 'Split H'},
  {id: 'split-v', label: 'Split V'},
  {id: 'heart', label: 'Heart'},
  {id: 'star', label: 'Star'},
];

const RETOUCH_FIELDS: {
  key: 'smooth' | 'brighten' | 'clarity';
  label: string;
}[] = [
  {key: 'smooth', label: 'Smooth'},
  {key: 'brighten', label: 'Brighten'},
  {key: 'clarity', label: 'Clarity'},
];

type QuickAdjustKey =
  | 'brightness'
  | 'contrast'
  | 'saturation'
  | 'temperature'
  | 'clarity'
  | 'vignette';

const QUICK_ADJUST_FIELDS: {
  key: QuickAdjustKey;
  label: string;
  min: number;
  max: number;
}[] = [
  {key: 'brightness', label: 'Bright', min: -100, max: 100},
  {key: 'contrast', label: 'Contrast', min: -100, max: 100},
  {key: 'saturation', label: 'Saturate', min: -100, max: 100},
  {key: 'temperature', label: 'Warmth', min: -100, max: 100},
  {key: 'clarity', label: 'Sharpen', min: -100, max: 100},
  {key: 'vignette', label: 'Vignette', min: 0, max: 100},
];

type QuickTransformKey = 'scale' | 'x' | 'y' | 'rotation' | 'opacity';

export function EditQuickPanel({
  clip,
  selectionKind = 'clip',
  watermarkMode = 'outro',
  playhead = 0,
  cropModeActive,
  onSplit,
  onDuplicate,
  onDelete,
  onDeleteEffect,
  onCopyEffectToAll,
  onDeleteEnding,
  onChangeWatermarkMode,
  onPreviewEnding,
  onFreezeFrame,
  onToggleCrop,
  onUpdateClip,
  onOpenAnimations,
  onOpenEffects,
  onOpenAdjust,
  onOpenFilters,
  onRunAiCutout,
  onToggleEyedropper,
  onUpdateCanvasFrame,
  onBeatAutoCut,
  onOpenSpeedCurve,
  onReplaceClip,
  onToggleOverlayTrack,
  onExtractAudio,
  onExtractAudioFromGallery,
  onTrackMotion,
  onAutoReframe,
  onLipSyncClip,
  onOpenTranslator,
  onOpenTransitions,
  onEditCaptions,
  onOpenTextStyle,
  onOpenKeyframes,
  onToggleChannelKeyframe,
  onApplyFilterToAll,
  onApplyAdjustToAll,
  onPreviewTime,
  allClips,
  onAddOverlay,
  onToggleCollapse,
  onBack,
}: {
  clip: TimelineClip | null;
  selectionKind?: 'clip' | 'effect' | 'ending';
  watermarkMode?: WatermarkMode;
  playhead?: number;
  cropModeActive: boolean;
  onSplit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDeleteEffect?: () => void;
  onCopyEffectToAll?: () => void;
  onDeleteEnding?: () => void;
  onChangeWatermarkMode?: (mode: WatermarkMode) => void;
  onPreviewEnding?: () => void;
  onFreezeFrame: () => void;
  onToggleCrop: () => void;
  onUpdateClip: (
    clipId: string,
    updater: (clip: TimelineClip) => TimelineClip,
    commit?: boolean
  ) => void;
  onOpenAnimations?: () => void;
  onOpenEffects: () => void;
  onOpenAdjust?: () => void;
  onOpenFilters?: () => void;
  onRunAiCutout?: (
    clipId: string,
    threshold?: number,
    softness?: number
  ) => void | Promise<void>;
  onToggleEyedropper?: () => void;
  onUpdateCanvasFrame?: (
    updater: (prev: CanvasFrameSettings) => CanvasFrameSettings,
    commit?: boolean
  ) => void;
  onBeatAutoCut?: (clipId: string, preset?: BeatAutoCutPreset) => void | Promise<void>;
  onOpenSpeedCurve?: () => void;
  onReplaceClip?: (clipId: string) => void;
  onToggleOverlayTrack?: (clipId: string) => void;
  onExtractAudio?: (clipId: string) => void;
  onExtractAudioFromGallery?: () => void;
  onTrackMotion?: (clipId: string) => Promise<void>;
  onAutoReframe?: (
    clipId: string,
    focus: 'center' | 'upper' | 'action'
  ) => void;
  onLipSyncClip?: (clipId: string, script: string) => Promise<void>;
  onOpenTranslator?: () => void;
  onOpenTransitions?: () => void;
  onEditCaptions?: () => void;
  onOpenTextStyle?: () => void;
  onOpenKeyframes?: () => void;
  onToggleChannelKeyframe?: (
    clipId: string,
    channel: 'position' | 'scale' | 'rotation' | 'opacity'
  ) => void;
  onApplyFilterToAll?: (filter: ClipFilterState) => void;
  onApplyAdjustToAll?: (
    adjustments: ClipAdjustments,
    filterPreset?: ClipFilterState
  ) => void;
  onPreviewTime?: (time: number) => void;
  allClips?: TimelineClip[];
  onAddOverlay?: () => void;
  onToggleCollapse?: () => void;
  onBack?: () => void;
}) {
  const [subPanel, setSubPanel] = useState<EditSubPanel>('none');
  const [adjustKey, setAdjustKey] = useState<QuickAdjustKey>('brightness');
  const [retouchKey, setRetouchKey] = useState<'smooth' | 'brighten' | 'clarity'>('smooth');
  const [transformKey, setTransformKey] = useState<QuickTransformKey>('scale');
  const [lipScript, setLipScript] = useState(clip?.lipSyncScript ?? '');
  const [lipBusy, setLipBusy] = useState(false);
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [cutoutBusy, setCutoutBusy] = useState(false);
  const [cutoutError, setCutoutError] = useState<string | null>(null);
  const [cutoutTab, setCutoutTab] = useState<'auto' | 'custom' | 'chroma' | 'bg' | 'stroke'>('auto');
  const [cutoutThresh, setCutoutThresh] = useState(clip?.aiCutout?.threshold ?? 48);
  const [cutoutSoftness, setCutoutSoftness] = useState(clip?.aiCutout?.softness ?? 3);

  const triggerCutout = async (
    clipId: string,
    threshold?: number,
    softness?: number
  ) => {
    if (!onRunAiCutout || cutoutBusy) return;
    setCutoutError(null);
    setCutoutBusy(true);
    try {
      await onRunAiCutout(clipId, threshold, softness);
    } catch {
      setCutoutError('Select a loaded photo or video clip to remove background.');
    } finally {
      setCutoutBusy(false);
    }
  };

  const toggleSub = (panel: EditSubPanel) =>
    setSubPanel((prev) => (prev === panel ? 'none' : panel));

  const runInstant = (fn: () => void) => {
    setSubPanel('none');
    fn();
  };

  const canTrimToPlayhead =
    Boolean(clip) &&
    !clip?.locked &&
    playhead > (clip?.startTime ?? 0) + 0.25 &&
    playhead < (clip?.startTime ?? 0) + (clip?.duration ?? 0) - 0.25;

  const trimStartToPlayhead = () => {
    if (!clip || !canTrimToPlayhead) return;
    const delta = playhead - clip.startTime;
    onUpdateClip(
      clip.id,
      (c) => {
        const nextDur = Math.max(0.25, Math.round((c.duration - delta) * 100) / 100);
        const nextSrc =
          c.type === 'video' || c.type === 'audio'
            ? Math.min(
                c.sourceDuration - 0.25,
                Math.round((c.sourceStart + delta * c.speed) * 100) / 100
              )
            : c.sourceStart;
        return {
          ...c,
          startTime: Math.round(playhead * 100) / 100,
          duration: nextDur,
          sourceStart: nextSrc,
        };
      },
      true
    );
  };

  const trimEndToPlayhead = () => {
    if (!clip || !canTrimToPlayhead) return;
    const nextDur = Math.max(
      0.25,
      Math.round((playhead - clip.startTime) * 100) / 100
    );
    onUpdateClip(clip.id, (c) => ({...c, duration: nextDur}), true);
  };

  const nudgeDuration = (deltaSec: number) => {
    if (!clip || clip.locked) return;
    onUpdateClip(
      clip.id,
      (c) => {
        const maxTimeline =
          c.type === 'video' || c.type === 'audio'
            ? Math.max(0.25, (c.sourceDuration - c.sourceStart) / Math.max(0.25, c.speed))
            : 120;
        const nextDur = Math.max(
          0.25,
          Math.min(maxTimeline, Math.round((c.duration + deltaSec) * 100) / 100)
        );
        return {...c, duration: nextDur};
      },
      true
    );
  };

  const isFxEffectClip = Boolean(clip && clip.type === 'effect');
  const isFxFilterClip = Boolean(clip && clip.type === 'filter');
  const isVisual = Boolean(
    clip &&
      clip.type !== 'audio' &&
      clip.type !== 'effect' &&
      clip.type !== 'filter'
  );
  const isMedia = Boolean(clip && (clip.type === 'video' || clip.type === 'image'));
  const isAv = Boolean(clip && (clip.type === 'video' || clip.type === 'audio'));
  const crossFadeSeam = clip
    ? findClipTransitionSeam(allClips ?? [clip], clip.id, playhead)
    : null;
  const hasCrossFade = crossFadeSeam?.from.transitionOut?.id === 'cross-dissolve';

  const isTextClip = Boolean(clip && clip.type === 'text');

  type QuickToolBtn = {
    id: string;
    label: string;
    title?: string;
    badge?: string;
    icon: ReactNode;
    disabled?: boolean;
    active?: boolean;
    onClick: () => void;
  };

  const isAudioClip = Boolean(clip && clip.type === 'audio');
  const isOverlayClip = Boolean(
    clip &&
      clip.track === 'overlay' &&
      clip.type !== 'audio' &&
      clip.type !== 'text'
  );
  const isEffectSelection = Boolean(
    clip && (isFxEffectClip || (selectionKind === 'effect' && clip.effectPreset))
  );
  const isEndingSelection = selectionKind === 'ending';

  const endingTools: QuickToolBtn[] = [
    {
      id: 'preview-ending',
      label: 'Play Burn',
      icon: <Sparkles className="w-4 h-4 text-[#FF2E93]" />,
      onClick: () => runInstant(() => onPreviewEnding?.()),
    },
    {
      id: 'mode-outro',
      label: 'Ending Only',
      icon: <Film className="w-4 h-4 text-[#FF85C0]" />,
      active: watermarkMode === 'outro',
      onClick: () => runInstant(() => onChangeWatermarkMode?.('outro')),
    },
    {
      id: 'mode-both',
      label: 'Stamp + End',
      icon: <Layers className="w-4 h-4 text-[#FF5CAA]" />,
      active: watermarkMode === 'both',
      onClick: () => runInstant(() => onChangeWatermarkMode?.('both')),
    },
    {
      id: 'delete-ending',
      label: 'Delete',
      icon: <Trash2 className="w-4 h-4 text-[#FF5CAA]" />,
      onClick: () => runInstant(() => onDeleteEnding?.()),
    },
  ];

  const effectTools: QuickToolBtn[] = [
    {
      id: 'split-fx',
      label: 'Split',
      icon: <Scissors className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !clip || Boolean(clip.locked),
      onClick: () => runInstant(onSplit),
    },
    {
      id: 'change-fx',
      label: 'Change FX',
      icon: <Sparkles className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !clip,
      onClick: () => runInstant(onOpenEffects),
    },
    {
      id: 'intensity-fx',
      label: 'Intensity',
      icon: <Sliders className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !clip?.effectPreset,
      active: subPanel === 'effectfx',
      onClick: () => toggleSub('effectfx'),
    },
    isFxEffectClip
      ? {
          id: 'duplicate-fx',
          label: 'Duplicate',
          icon: <Copy className="w-4 h-4 text-white/85" />,
          disabled: !clip,
          onClick: () => runInstant(onDuplicate),
        }
      : {
          id: 'apply-all-fx',
          label: 'Copy FX All',
          icon: <Copy className="w-4 h-4 text-white/85" />,
          disabled: !clip?.effectPreset,
          onClick: () => runInstant(() => onCopyEffectToAll?.()),
        },
    {
      id: 'delete-fx',
      label: isFxEffectClip ? 'Delete' : 'Delete FX',
      icon: <Trash2 className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !clip?.effectPreset || Boolean(clip?.locked),
      onClick: () =>
        runInstant(() => (isFxEffectClip ? onDelete() : onDeleteEffect?.())),
    },
  ];

  const filterBarTools: QuickToolBtn[] = [
    {
      id: 'split-flt',
      label: 'Split',
      icon: <Scissors className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !clip || Boolean(clip.locked),
      onClick: () => runInstant(onSplit),
    },
    {
      id: 'filters-bar',
      label: 'Filters',
      icon: <Palette className="w-4 h-4 text-[#FF85C0]" />,
      active:
        subPanel === 'filters' ||
        Boolean(clip?.filterPreset && clip.filterPreset.id !== 'none'),
      onClick: () => toggleSub('filters'),
    },
    {
      id: 'adjust-bar',
      label: 'Adjust',
      icon: <SunMedium className="w-4 h-4 text-[#FF5CAA]" />,
      active: subPanel === 'adjust',
      onClick: () => toggleSub('adjust'),
    },
    {
      id: 'apply-all-flt',
      label: 'Apply to all',
      icon: <Copy className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !clip,
      onClick: () =>
        runInstant(() => {
          if (clip) onApplyAdjustToAll?.(clip.adjustments, clip.filterPreset);
        }),
    },
    {
      id: 'duplicate-flt',
      label: 'Duplicate',
      icon: <Copy className="w-4 h-4 text-white/85" />,
      disabled: !clip,
      onClick: () => runInstant(onDuplicate),
    },
    {
      id: 'delete-flt',
      label: 'Delete',
      icon: <Trash2 className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !clip || Boolean(clip.locked),
      onClick: () => runInstant(onDelete),
    },
  ];

  const audioTools: QuickToolBtn[] = [
    {
      id: 'split',
      label: 'Split',
      icon: <Scissors className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !clip || Boolean(clip.locked),
      onClick: () => runInstant(onSplit),
    },
    {
      id: 'volume',
      label: 'Volume',
      icon: clip?.muted ? (
        <VolumeX className="w-4 h-4 text-[#FF5CAA]" />
      ) : (
        <Volume2 className="w-4 h-4 text-[#FF85C0]" />
      ),
      active: subPanel === 'volume' || Boolean(clip?.muted),
      onClick: () => toggleSub('volume'),
    },
    {
      id: 'fade',
      label: 'Fade',
      icon: <Activity className="w-4 h-4 text-[#FF5CAA]" />,
      active:
        subPanel === 'fade' ||
        (clip?.fadeIn ?? 0) > 0.05 ||
        (clip?.fadeOut ?? 0) > 0.05,
      onClick: () => toggleSub('fade'),
    },
    {
      id: 'audio-effects',
      label: 'Audio effects',
      icon: <AudioLines className="w-4 h-4 text-[#FF2E93]" />,
      active:
        subPanel === 'audiofx' ||
        Boolean(clip?.voicePreset && clip.voicePreset !== 'normal'),
      onClick: () => toggleSub('audiofx'),
    },
    {
      id: 'speed',
      label: 'Speed',
      icon: <Gauge className="w-4 h-4 text-[#FF85C0]" />,
      active: subPanel === 'speed' || Math.abs((clip?.speed ?? 1) - 1) > 0.05,
      onClick: () => toggleSub('speed'),
    },
    {
      id: 'trim',
      label: 'Trim',
      icon: <Scissors className="w-4 h-4 text-white/85" />,
      active: subPanel === 'trim',
      onClick: () => toggleSub('trim'),
    },
    {
      id: 'beats',
      label: 'Beats',
      icon: <AudioLines className="w-4 h-4 text-[#FF5CAA]" />,
      active: subPanel === 'beats',
      onClick: () => toggleSub('beats'),
    },
    {
      id: 'reduce-noise',
      label: 'Reduce noise',
      icon: <Activity className="w-4 h-4 text-[#FF85C0]" />,
      active: Boolean(clip?.noiseReduced),
      onClick: () =>
        runInstant(() => {
          if (clip) {
            onUpdateClip(
              clip.id,
              (c) => ({...c, noiseReduced: !c.noiseReduced}),
              true
            );
          }
        }),
    },
    {
      id: 'duplicate',
      label: 'Duplicate',
      icon: <Copy className="w-4 h-4 text-white/85" />,
      disabled: !clip,
      onClick: () => runInstant(onDuplicate),
    },
    {
      id: 'delete',
      label: 'Delete',
      icon: <Trash2 className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !clip || Boolean(clip.locked),
      onClick: () => runInstant(onDelete),
    },
  ];

  const captionTools: QuickToolBtn[] = [
    {
      id: 'split',
      label: 'Split',
      icon: <Scissors className="w-4 h-4 text-[#FF2E93]" />,
      onClick: () => runInstant(onSplit),
    },
    {
      id: 'style',
      label: 'Style',
      icon: <Palette className="w-4 h-4 text-[#FF5CAA]" />,
      onClick: () =>
        runInstant(() => {
          if (onOpenTextStyle) onOpenTextStyle();
          else onOpenAdjust?.();
        }),
    },
    {
      id: 'edit-captions',
      label: 'Edit text',
      badge: 'New',
      icon: <Subtitles className="w-4 h-4 text-[#FF85C0]" />,
      onClick: () => runInstant(() => onEditCaptions?.()),
    },
    {
      id: 'duplicate',
      label: 'Duplicate',
      icon: <Copy className="w-4 h-4 text-white/85" />,
      onClick: () => runInstant(onDuplicate),
    },
    {
      id: 'delete',
      label: 'Delete',
      icon: <Trash2 className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !clip || Boolean(clip.locked),
      onClick: () => runInstant(onDelete),
    },
    {
      id: 'animations',
      label: 'Animations',
      icon: <Sparkles className="w-4 h-4 text-[#FF2E93]" />,
      onClick: () => runInstant(() => onOpenAnimations?.()),
    },
    {
      id: 'effects',
      label: 'Effects',
      icon: <Wand2 className="w-4 h-4 text-[#FF85C0]" />,
      onClick: () => runInstant(onOpenEffects),
    },
    {
      id: 'opacity',
      label: 'Opacity',
      icon: <Droplet className="w-4 h-4 text-[#FF5CAA]" />,
      active: subPanel === 'opacity' || (clip?.transform.opacity ?? 1) < 0.99,
      onClick: () => toggleSub('opacity'),
    },
    {
      id: 'transform',
      label: 'Transform',
      icon: <Sliders className="w-4 h-4 text-[#FF85C0]" />,
      active: subPanel === 'transform',
      onClick: () => toggleSub('transform'),
    },
    {
      id: 'ai-extend',
      label: 'AI extend',
      icon: <Plus className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !clip || Boolean(clip.locked),
      onClick: () => runInstant(() => nudgeDuration(1.5)),
    },
    {
      id: 'translator',
      label: 'Translator',
      icon: <Languages className="w-4 h-4 text-white/85" />,
      onClick: () => runInstant(() => onOpenTranslator?.()),
    },
  ];

  const clipTools: QuickToolBtn[] = [
    {
      id: 'split',
      label: 'Split',
      icon: <Scissors className="w-4 h-4 text-[#FF2E93]" />,
      onClick: () => runInstant(onSplit),
    },
    {
      id: 'delete',
      label: 'Delete',
      icon: <Trash2 className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !clip || Boolean(clip.locked),
      onClick: () => runInstant(onDelete),
    },
    {
      id: 'edit',
      label: 'Trim',
      icon: <Scissors className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !clip,
      active: subPanel === 'trim',
      onClick: () => toggleSub('trim'),
    },
    {
      id: 'fade',
      label: 'Fade',
      icon: <Activity className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isAv,
      active:
        subPanel === 'fade' ||
        (clip?.fadeIn ?? 0) > 0.05 ||
        (clip?.fadeOut ?? 0) > 0.05,
      onClick: () => toggleSub('fade'),
    },
    {
      id: 'volume',
      label: 'Volume',
      icon: clip?.muted ? (
        <VolumeX className="w-4 h-4 text-[#FF5CAA]" />
      ) : (
        <Volume2 className="w-4 h-4 text-[#FF85C0]" />
      ),
      disabled: !isAv,
      active: subPanel === 'volume' || Boolean(clip?.muted),
      onClick: () => toggleSub('volume'),
    },
    {
      id: 'audio-effects',
      label: 'Audio effects',
      icon: <AudioLines className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !isAv,
      active:
        subPanel === 'audiofx' ||
        Boolean(clip?.voicePreset && clip.voicePreset !== 'normal'),
      onClick: () => toggleSub('audiofx'),
    },
    {
      id: 'adjust',
      label: 'Adjust',
      icon: <SunMedium className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isVisual,
      active: subPanel === 'adjust',
      onClick: () => toggleSub('adjust'),
    },
    {
      id: 'replace',
      label: 'Replace',
      icon: <RefreshCw className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isMedia,
      onClick: () => runInstant(() => clip && onReplaceClip?.(clip.id)),
    },
    {
      id: 'duplicate',
      label: 'Duplicate',
      icon: <Copy className="w-4 h-4 text-white/85" />,
      disabled: !clip,
      onClick: () => runInstant(onDuplicate),
    },
    {
      id: 'object',
      label: 'Object',
      icon: <Box className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !isMedia,
      active:
        subPanel === 'removebg' ||
        Boolean(clip?.aiCutout?.enabled) ||
        Boolean(clip?.motionTrackSourceId),
      onClick: () => {
        if (!clip) return;
        if (!clip.aiCutout?.enabled) {
          void triggerCutout(clip.id);
        }
        toggleSub('removebg');
      },
    },
    {
      id: 'animations',
      label: 'Animations',
      icon: <Sparkles className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isVisual,
      onClick: () => runInstant(() => onOpenAnimations?.()),
    },
    {
      id: 'effects',
      label: 'Effects',
      icon: <Wand2 className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isVisual,
      onClick: () => runInstant(onOpenEffects),
    },
    {
      id: 'cross-fade',
      label: 'Cross-Fade',
      title: 'Cross-Fade Transition (T)',
      icon: <ArrowLeftRight className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !isMedia,
      active: subPanel === 'crossfade' || Boolean(hasCrossFade),
      onClick: () => toggleSub('crossfade'),
    },
    {
      id: 'speed',
      label: 'Speed',
      icon: <Gauge className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isAv,
      active:
        subPanel === 'speed' ||
        Boolean(clip?.speedCurve && clip.speedCurve.length >= 2) ||
        Math.abs((clip?.speed ?? 1) - 1) > 0.05,
      onClick: () => toggleSub('speed'),
    },
    {
      id: 'beats',
      label: 'Beats',
      icon: <AudioLines className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isAv,
      active: subPanel === 'beats',
      onClick: () => toggleSub('beats'),
    },
    {
      id: 'crop',
      label: 'Crop',
      icon: <Crop className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isMedia,
      active: cropModeActive,
      onClick: () => runInstant(onToggleCrop),
    },
    {
      id: 'overlay',
      label: 'Overlay',
      icon: <Layers className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isMedia,
      active: clip?.track === 'overlay',
      onClick: () => runInstant(() => clip && onToggleOverlayTrack?.(clip.id)),
    },
    {
      id: 'filters',
      label: 'Filters',
      icon: <Palette className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !isVisual,
      active:
        subPanel === 'filters' ||
        Boolean(clip?.filterPreset && clip.filterPreset.id !== 'none'),
      onClick: () => toggleSub('filters'),
    },
    {
      id: 'retouch',
      label: 'Retouch',
      icon: <Sparkles className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isMedia,
      active:
        subPanel === 'retouch' ||
        Boolean(
          clip?.retouch &&
            (clip.retouch.smooth > 0 ||
              clip.retouch.brighten > 0 ||
              clip.retouch.clarity > 0)
        ),
      onClick: () => toggleSub('retouch'),
    },
    {
      id: 'video-quality',
      label: 'Video quality',
      icon: <Film className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isMedia,
      active: Boolean(clip?.videoQualityEnhanced),
      onClick: () =>
        runInstant(() => {
          if (clip) {
            onUpdateClip(
              clip.id,
              (c) => ({...c, videoQualityEnhanced: !c.videoQualityEnhanced}),
              true
            );
          }
        }),
    },
    {
      id: 'remove-bg',
      label: 'Remove BG',
      icon: <UserMinus className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !isMedia,
      active: subPanel === 'removebg' || Boolean(clip?.aiCutout?.enabled),
      onClick: () => {
        if (!clip) return;
        if (!clip.aiCutout?.enabled) {
          void triggerCutout(clip.id);
          setSubPanel('removebg');
        } else {
          toggleSub('removebg');
        }
      },
    },
    {
      id: 'eye-contact',
      label: 'Eye contact',
      icon: <Eye className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isMedia,
      active: Boolean(clip?.eyeContactCorrected),
      onClick: () =>
        runInstant(() => {
          if (clip) {
            onUpdateClip(
              clip.id,
              (c) => ({...c, eyeContactCorrected: !c.eyeContactCorrected}),
              true
            );
          }
        }),
    },
    {
      id: 'relight',
      label: 'Relight',
      icon: <Lightbulb className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isVisual,
      active: subPanel === 'relight' || Boolean(clip?.relight?.enabled),
      onClick: () => toggleSub('relight'),
    },
    {
      id: 'opacity',
      label: 'Opacity',
      icon: <Droplet className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isVisual,
      active: subPanel === 'opacity' || (clip?.transform.opacity ?? 1) < 0.99,
      onClick: () => toggleSub('opacity'),
    },
    {
      id: 'motion-blur',
      label: 'Motion blur',
      icon: <Wind className="w-4 h-4 text-white/85" />,
      disabled: !isVisual,
      active:
        subPanel === 'motionblur' || (clip?.videoEffects?.motionBlur ?? 0) > 0,
      onClick: () => toggleSub('motionblur'),
    },
    {
      id: 'lip-sync',
      label: 'Lip sync',
      icon: <Mic className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !clip,
      active: subPanel === 'lipsync' || Boolean(clip?.lipSyncScript),
      onClick: () => {
        setLipScript(clip?.lipSyncScript ?? '');
        toggleSub('lipsync');
      },
    },
    {
      id: 'transform',
      label: 'Transform',
      icon: <Sliders className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isVisual,
      active: subPanel === 'transform',
      onClick: () => toggleSub('transform'),
    },
    {
      id: 'keyframes',
      label: 'Keyframes',
      icon: <KeyRound className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !isVisual,
      active: Boolean(clip && clip.keyframes.length > 0),
      onClick: () => runInstant(() => onOpenKeyframes?.()),
    },
    {
      id: 'auto-reframe',
      label: 'Auto reframe',
      icon: <Expand className="w-4 h-4 text-white/85" />,
      disabled: !isMedia,
      active: subPanel === 'autoreframe' || Boolean(clip?.autoReframe?.enabled),
      onClick: () => toggleSub('autoreframe'),
    },
    {
      id: 'stabilize',
      label: 'Stabilize',
      icon: <Crosshair className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isMedia,
      active: subPanel === 'stabilize' || (clip?.stabilize ?? 0) > 0,
      onClick: () => toggleSub('stabilize'),
    },
    {
      id: 'camera-track',
      label: trackingBusy ? 'Tracking...' : 'Camera track',
      icon: <Camera className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !isVisual || trackingBusy,
      active: Boolean(clip?.motionTrackSourceId),
      onClick: async () => {
        if (!clip || !onTrackMotion) return;
        setSubPanel('none');
        if (clip.motionTrackSourceId) {
          onUpdateClip(
            clip.id,
            (c) => ({...c, motionTrackSourceId: undefined, keyframes: []}),
            true
          );
          return;
        }
        setTrackingBusy(true);
        try {
          await onTrackMotion(clip.id);
        } finally {
          setTrackingBusy(false);
        }
      },
    },
    {
      id: 'extract-audio',
      label: 'Extract audio',
      icon: <AudioLines className="w-4 h-4 text-[#FF5CAA]" />,
      onClick: () =>
        runInstant(() => {
          if (onExtractAudioFromGallery) {
            onExtractAudioFromGallery();
          } else if (clip) {
            onExtractAudio?.(clip.id);
          }
        }),
    },
    {
      id: 'reduce-noise',
      label: 'Reduce noise',
      icon: <Activity className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isAv,
      active: Boolean(clip?.noiseReduced),
      onClick: () =>
        runInstant(() => {
          if (clip) {
            onUpdateClip(
              clip.id,
              (c) => ({...c, noiseReduced: !c.noiseReduced}),
              true
            );
          }
        }),
    },
    {
      id: 'freeze',
      label: 'Freeze',
      icon: <Snowflake className="w-4 h-4 text-white/85" />,
      disabled: !isMedia,
      onClick: () => runInstant(onFreezeFrame),
    },
    {
      id: 'reverse',
      label: 'Reverse',
      icon: <RotateCcw className="w-4 h-4 text-white/85" />,
      disabled: clip?.type !== 'video',
      active: Boolean(clip?.reversed),
      onClick: () =>
        runInstant(() => {
          if (clip) {
            onUpdateClip(clip.id, (c) => ({...c, reversed: !c.reversed}), true);
          }
        }),
    },
    {
      id: 'mask',
      label: 'Mask',
      icon: <Shapes className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !isVisual,
      active:
        subPanel === 'mask' ||
        Boolean(clip?.mask && clip.mask.type !== 'none'),
      onClick: () => toggleSub('mask'),
    },
    {
      id: 'rotate-flip',
      label: 'Rotate/Flip',
      icon: <RotateCw className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isVisual,
      active:
        Boolean(clip?.transform.flipH || clip?.transform.flipV) ||
        Math.abs(clip?.transform.rotation ?? 0) > 0.5,
      onClick: () => {
        setTransformKey('rotation');
        setSubPanel((prev) =>
          prev === 'transform' && transformKey === 'rotation'
            ? 'none'
            : 'transform'
        );
      },
    },
    {
      id: 'scale',
      label: 'Scale',
      icon: <ZoomIn className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isVisual,
      active: Math.abs((clip?.transform.scale ?? 1) - 1) > 0.02,
      onClick: () => {
        setTransformKey('scale');
        setSubPanel((prev) =>
          prev === 'transform' && transformKey === 'scale'
            ? 'none'
            : 'transform'
        );
      },
    },
    {
      id: 'enhance-voice',
      label: 'Enhance voice',
      icon: <Mic className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isAv,
      active: Boolean(clip?.voiceEnhanced),
      onClick: () =>
        runInstant(() => {
          if (clip) {
            onUpdateClip(
              clip.id,
              (c) => ({...c, voiceEnhanced: !c.voiceEnhanced}),
              true
            );
          }
        }),
    },
    {
      id: 'ai-remove',
      label: 'AI remove',
      icon: <UserCheck className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isMedia,
      active: Boolean(clip?.aiCutout?.enabled),
      onClick: () => {
        if (!clip) return;
        void triggerCutout(clip.id, 52, 3.0);
        setSubPanel('removebg');
      },
    },
    {
      id: 'ai-expand',
      label: 'AI expand',
      icon: <Expand className="w-4 h-4 text-white/85" />,
      disabled: !isMedia,
      active: Boolean(clip?.aiExpanded),
      onClick: () =>
        runInstant(() => {
          if (clip) {
            onUpdateClip(
              clip.id,
              (c) => ({...c, aiExpanded: !c.aiExpanded}),
              true
            );
          }
        }),
    },
    {
      id: 'ai-remix',
      label: 'AI remix',
      icon: <Wand2 className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !isVisual,
      active:
        subPanel === 'airemix' ||
        Boolean(clip?.aiRemixedStyle && clip.aiRemixedStyle !== 'none'),
      onClick: () => toggleSub('airemix'),
    },
    {
      id: 'highlight',
      label: 'Highlight',
      icon: <Sparkles className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isVisual,
      active: Boolean(clip?.aiHighlightApplied),
      onClick: () =>
        runInstant(() => {
          if (clip) {
            onUpdateClip(
              clip.id,
              (c) => ({...c, aiHighlightApplied: !c.aiHighlightApplied}),
              true
            );
          }
        }),
    },
    {
      id: 'ai-extend',
      label: 'AI extend',
      icon: <Plus className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !clip || Boolean(clip.locked),
      onClick: () => runInstant(() => nudgeDuration(2.0)),
    },
    {
      id: 'translator',
      label: 'Translator',
      icon: <Languages className="w-4 h-4 text-white/85" />,
      disabled: !clip,
      onClick: () => runInstant(() => onOpenTranslator?.()),
    },
  ];

  const overlayTools: QuickToolBtn[] = [
    {
      id: 'split',
      label: 'Split',
      icon: <Scissors className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !clip || Boolean(clip.locked),
      onClick: () => runInstant(onSplit),
    },
    {
      id: 'animations',
      label: 'Animations',
      icon: <Sparkles className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isVisual,
      onClick: () => runInstant(() => onOpenAnimations?.()),
    },
    {
      id: 'effects',
      label: 'Effects',
      icon: <Wand2 className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isVisual,
      onClick: () => runInstant(onOpenEffects),
    },
    {
      id: 'replace',
      label: 'Replace',
      icon: <RefreshCw className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isMedia,
      onClick: () => runInstant(() => clip && onReplaceClip?.(clip.id)),
    },
    {
      id: 'crop',
      label: 'Crop',
      icon: <Crop className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isMedia,
      active: cropModeActive,
      onClick: () => runInstant(onToggleCrop),
    },
    {
      id: 'duplicate',
      label: 'Duplicate',
      icon: <Copy className="w-4 h-4 text-white/85" />,
      disabled: !clip,
      onClick: () => runInstant(onDuplicate),
    },
    {
      id: 'maintrack',
      label: 'Maintrack',
      title: 'Move selected overlay to Main Track',
      icon: <Layers className="w-4 h-4 text-white/85" />,
      disabled: !isMedia,
      onClick: () => runInstant(() => clip && onToggleOverlayTrack?.(clip.id)),
    },
    {
      id: 'add-overlay',
      label: '+ Add overlay',
      title: 'Add another overlay layer from gallery',
      icon: <Plus className="w-4 h-4 text-[#FF5CAA]" />,
      onClick: () => runInstant(() => onAddOverlay?.()),
    },
    {
      id: 'filters',
      label: 'Filters',
      icon: <Palette className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isVisual,
      active:
        subPanel === 'filters' ||
        Boolean(clip?.filterPreset && clip.filterPreset.id !== 'none'),
      onClick: () => toggleSub('filters'),
    },
    {
      id: 'adjust',
      label: 'Adjust',
      icon: <SunMedium className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isVisual,
      active: subPanel === 'adjust',
      onClick: () => toggleSub('adjust'),
    },
    {
      id: 'blend-opacity',
      label: 'Blend / Opacity',
      icon: <Droplet className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !isVisual,
      active:
        subPanel === 'blend' ||
        (clip?.transform.opacity ?? 1) < 0.99 ||
        Boolean(clip?.blendMode && clip.blendMode !== 'normal'),
      onClick: () => toggleSub('blend'),
    },
    {
      id: 'mask',
      label: 'Mask',
      icon: <Shapes className="w-4 h-4 text-[#FF2E93]" />,
      disabled: !isVisual,
      active:
        subPanel === 'mask' ||
        Boolean(clip?.mask && clip.mask.type !== 'none'),
      onClick: () => toggleSub('mask'),
    },
    {
      id: 'remove-bg',
      label: 'Remove BG',
      icon: <UserMinus className="w-4 h-4 text-[#FF85C0]" />,
      disabled: !isMedia,
      active: subPanel === 'removebg' || Boolean(clip?.aiCutout?.enabled),
      onClick: () => {
        if (!clip) return;
        if (!clip.aiCutout?.enabled) {
          void triggerCutout(clip.id);
          setSubPanel('removebg');
        } else {
          toggleSub('removebg');
        }
      },
    },
    {
      id: 'delete',
      label: 'Delete',
      icon: <Trash2 className="w-4 h-4 text-[#FF5CAA]" />,
      disabled: !clip || Boolean(clip.locked),
      onClick: () => runInstant(onDelete),
    },
  ];

  const editTools = isEndingSelection
    ? endingTools
    : isFxFilterClip
      ? filterBarTools
      : isEffectSelection
        ? effectTools
        : isAudioClip
          ? audioTools
          : isTextClip
            ? captionTools
            : isOverlayClip
              ? overlayTools
              : clipTools;

  const activeAdjustDef =
    QUICK_ADJUST_FIELDS.find((f) => f.key === adjustKey) ??
    QUICK_ADJUST_FIELDS[0];
  const activeFilterId = clip?.filterPreset?.id ?? 'none';
  const activeFilterIntensity = clip?.filterPreset?.intensity ?? 85;

  const transformFieldMeta = (() => {
    const tr = clip?.transform ?? DEFAULT_TRANSFORM;
    if (transformKey === 'x') {
      return {label: 'X Pos', min: -100, max: 100, val: Math.round(tr.x), unit: '%'};
    }
    if (transformKey === 'y') {
      return {label: 'Y Pos', min: -100, max: 100, val: Math.round(tr.y), unit: '%'};
    }
    if (transformKey === 'rotation') {
      return {
        label: 'Rotate',
        min: -180,
        max: 180,
        val: Math.round(tr.rotation),
        unit: '°',
      };
    }
    if (transformKey === 'opacity') {
      return {
        label: 'Opacity',
        min: 0,
        max: 100,
        val: Math.round(tr.opacity * 100),
        unit: '%',
      };
    }
    return {
      label: 'Scale',
      min: 20,
      max: 250,
      val: Math.round(tr.scale * 100),
      unit: '%',
    };
  })();

  return (
    <div className="bg-[#09090D] border-t border-white/15 shrink-0">
      {/* Slim Contextual Control Strip (shown ONLY when a slider/picker tool is active) */}
      {clip && subPanel !== 'none' && (
        <div className="px-3 py-2 bg-[#0D0D12] border-b border-white/15 space-y-2">
          {subPanel === 'trim' && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <span className="text-[11px] font-mono-tabular text-[#FF85C0] shrink-0 pr-1">
                {clip.duration.toFixed(2)}s
              </span>
              <button
                type="button"
                disabled={!canTrimToPlayhead}
                onClick={trimStartToPlayhead}
                className="h-8 px-3 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[11px] font-medium text-white disabled:opacity-35 whitespace-nowrap cursor-pointer shrink-0"
              >
                Trim In
              </button>
              <button
                type="button"
                disabled={!canTrimToPlayhead}
                onClick={trimEndToPlayhead}
                className="h-8 px-3 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[11px] font-medium text-white disabled:opacity-35 whitespace-nowrap cursor-pointer shrink-0"
              >
                Trim Out
              </button>
              <button
                type="button"
                disabled={Boolean(clip.locked) || clip.duration <= 0.35}
                onClick={() => nudgeDuration(-0.2)}
                className="h-8 px-3 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[11px] font-mono-tabular text-white disabled:opacity-35 cursor-pointer shrink-0"
              >
                -0.2s
              </button>
              <button
                type="button"
                disabled={Boolean(clip.locked)}
                onClick={() => nudgeDuration(0.2)}
                className="h-8 px-3 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[11px] font-mono-tabular text-white disabled:opacity-35 cursor-pointer shrink-0"
              >
                +0.2s
              </button>
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                aria-label="Close trim strip"
                className="ml-auto w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {subPanel === 'fade' && isAv && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                <span className="text-[11px] font-medium text-[#FF85C0] shrink-0">
                  Fade
                </span>
                {[0, 0.5, 1.0, 2.0].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({...c, fadeIn: sec, fadeOut: sec}),
                        true
                      )
                    }
                    className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-mono-tabular cursor-pointer shrink-0 ${
                      Math.abs((clip.fadeIn ?? 0) - sec) < 0.05 &&
                      Math.abs((clip.fadeOut ?? 0) - sec) < 0.05
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {sec === 0 ? 'Off' : `${sec.toFixed(1)}s`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  aria-label="Close fade strip"
                  className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] text-white/75 shrink-0">
                    In
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.min(4, Math.max(0.5, clip.duration / 2))}
                    step={0.1}
                    value={clip.fadeIn ?? 0}
                    onChange={(e) =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({...c, fadeIn: Number(e.target.value)}),
                        false
                      )
                    }
                    onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                    className="voomcut-slider flex-1"
                  />
                  <span className="text-[10.5px] font-mono-tabular text-[#FF85C0] w-8 text-right shrink-0">
                    {(clip.fadeIn ?? 0).toFixed(1)}s
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] text-white/75 shrink-0">
                    Out
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.min(4, Math.max(0.5, clip.duration / 2))}
                    step={0.1}
                    value={clip.fadeOut ?? 0}
                    onChange={(e) =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({...c, fadeOut: Number(e.target.value)}),
                        false
                      )
                    }
                    onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                    className="voomcut-slider flex-1"
                  />
                  <span className="text-[10.5px] font-mono-tabular text-[#FF5CAA] w-8 text-right shrink-0">
                    {(clip.fadeOut ?? 0).toFixed(1)}s
                  </span>
                </div>
              </div>
            </div>
          )}

          {subPanel === 'volume' && isAv && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(clip.id, (c) => ({...c, muted: !c.muted}), true)
                }
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  clip.muted
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#14141C] border-white/15 text-white'
                }`}
              >
                {clip.muted ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#FF2E93]" />
                )}
                <span className="font-mono-tabular">
                  {clip.muted ? 'Muted' : `${Math.round(clip.volume * 100)}%`}
                </span>
              </button>
              <input
                type="range"
                min={0}
                max={200}
                value={Math.round(clip.volume * 100)}
                onChange={(e) =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({
                      ...c,
                      muted: Number(e.target.value) === 0,
                      volume: Number(e.target.value) / 100,
                    }),
                    false
                  )
                }
                onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                className="voomcut-slider flex-1 min-w-[70px]"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({...c, ducking: !c.ducking}),
                    true
                  )
                }
                aria-pressed={Boolean(clip.ducking)}
                title="Automatically lower volume during speech"
                className={`h-8 px-2.5 rounded-lg border text-[10.5px] font-medium whitespace-nowrap flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                  clip.ducking
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                }`}
              >
                <AudioLines className="w-3 h-3" />
                <span>{clip.ducking ? 'Duck On' : 'Auto Duck'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({...c, noiseReduced: !c.noiseReduced}),
                    true
                  )
                }
                aria-pressed={Boolean(clip.noiseReduced)}
                className={`h-8 px-2.5 rounded-lg border text-[10.5px] font-medium whitespace-nowrap flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                  clip.noiseReduced
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                }`}
              >
                <Activity className="w-3 h-3" />
                <span>Reduce noise</span>
              </button>
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                aria-label="Close volume strip"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {subPanel === 'beats' && isAv && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="text-[10.5px] font-semibold text-[#FF85C0] whitespace-nowrap shrink-0 pr-1 flex items-center gap-1">
                <AudioLines className="w-3.5 h-3.5" />
                <span>Beat Auto-Cut</span>
              </span>
              {(
                [
                  {id: 'fast' as const, label: 'Fast Reels', hint: '0.4s'},
                  {id: 'balanced' as const, label: 'Balanced', hint: '0.8s'},
                  {id: 'cinematic' as const, label: 'Drop Cut', hint: '1.5s'},
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    void onBeatAutoCut?.(clip.id, preset.id);
                    setSubPanel('none');
                  }}
                  className="h-7 px-2.5 rounded-lg bg-[#14141C] hover:bg-[#FF2E93]/20 border border-white/15 hover:border-[#FF2E93] text-[10.5px] font-semibold text-white flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                >
                  <span>{preset.label}</span>
                  <span className="text-[9.5px] font-mono-tabular text-[#FF85C0]">
                    {preset.hint}
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                aria-label="Close beats strip"
                className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {subPanel === 'speed' && isAv && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                <span className="text-[11px] font-mono-tabular text-[#FF85C0] shrink-0 pr-1">
                  {clip.speed.toFixed(2)}x
                </span>
                {[0.5, 1, 1.5, 2, 3].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        clip.id,
                        (c) => {
                          const baseSrc = c.duration * c.speed;
                          const nextDur = Math.max(
                            0.25,
                            Math.round((baseSrc / spd) * 100) / 100
                          );
                          return {...c, speed: spd, duration: nextDur};
                        },
                        true
                      )
                    }
                    className={`h-7 px-2.5 rounded-lg text-[10.5px] font-mono-tabular font-semibold border cursor-pointer shrink-0 ${
                      Math.abs(clip.speed - spd) < 0.05
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({...c, pitchLocked: !(c.pitchLocked ?? true)}),
                      true
                    )
                  }
                  className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                    (clip.pitchLocked ?? true)
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#14141C] border-white/15 text-white/75'
                  }`}
                >
                  {(clip.pitchLocked ?? true) ? 'Pitch Lock' : 'Pitch Free'}
                </button>
                {onOpenSpeedCurve && (
                  <button
                    type="button"
                    onClick={() => runInstant(onOpenSpeedCurve)}
                    className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] font-medium text-[#FF85C0] whitespace-nowrap cursor-pointer shrink-0"
                  >
                    Curve
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  aria-label="Close speed strip"
                  className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0.25}
                  max={4}
                  step={0.05}
                  value={clip.speed}
                  onChange={(e) => {
                    const spd = Number(e.target.value);
                    onUpdateClip(
                      clip.id,
                      (c) => {
                        const baseSrc = c.duration * c.speed;
                        const nextDur = Math.max(
                          0.25,
                          Math.round((baseSrc / spd) * 100) / 100
                        );
                        return {...c, speed: spd, duration: nextDur};
                      },
                      false
                    );
                  }}
                  onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                  className="voomcut-slider flex-1"
                />
                {SPEED_RAMP_PRESETS.slice(0, 3).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({...c, speedRamp: preset.id}),
                        true
                      )
                    }
                    className={`h-7 px-2 rounded-lg border text-[10px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                      (clip.speedRamp ?? 'none') === preset.id
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#14141C] border-white/15 text-white/75'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {subPanel === 'retouch' && isMedia && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {RETOUCH_FIELDS.map((field) => (
                  <button
                    key={field.key}
                    type="button"
                    onClick={() => setRetouchKey(field.key)}
                    className={`h-7 px-2.5 rounded-lg text-[10.5px] font-medium whitespace-nowrap border cursor-pointer shrink-0 ${
                      retouchKey === field.key
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {field.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        retouch: {smooth: 45, brighten: 30, clarity: 25},
                      }),
                      true
                    )
                  }
                  className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] font-medium text-[#FF85C0] whitespace-nowrap cursor-pointer shrink-0"
                >
                  Auto Glow
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({...c, retouch: {smooth: 0, brighten: 0, clarity: 0}}),
                      true
                    )
                  }
                  className="h-7 px-2 text-[10.5px] text-white/75 hover:text-white cursor-pointer shrink-0"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  aria-label="Close retouch strip"
                  className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={clip.retouch?.[retouchKey] ?? 0}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        retouch: {
                          smooth: c.retouch?.smooth ?? 0,
                          brighten: c.retouch?.brighten ?? 0,
                          clarity: c.retouch?.clarity ?? 0,
                          [retouchKey]: val,
                        },
                      }),
                      false
                    );
                  }}
                  onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                  className="voomcut-slider flex-1"
                />
                <span className="text-[11px] font-mono-tabular text-[#FF85C0] w-9 text-right shrink-0">
                  {clip.retouch?.[retouchKey] ?? 0}%
                </span>
              </div>
            </div>
          )}

          {subPanel === 'relight' && isVisual && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    {id: 'off', label: 'Off'},
                    {id: 'studio', label: 'Studio'},
                    {id: 'warm', label: 'Warm'},
                    {id: 'cool', label: 'Cool'},
                    {id: 'neon', label: 'Neon'},
                  ] as const
                ).map((item) => {
                  const active =
                    item.id === 'off'
                      ? !clip.relight?.enabled
                      : clip.relight?.enabled && clip.relight.preset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) =>
                            item.id === 'off'
                              ? {
                                  ...c,
                                  relight: {
                                    enabled: false,
                                    preset: 'studio',
                                    direction: c.relight?.direction ?? 'left',
                                    intensity: 60,
                                  },
                                }
                              : {
                                  ...c,
                                  relight: {
                                    enabled: true,
                                    preset: item.id,
                                    direction: c.relight?.direction ?? 'left',
                                    intensity: c.relight?.intensity ?? 65,
                                  },
                                },
                          true
                        )
                      }
                      className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                        active
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                          : 'bg-[#14141C] border-white/15 text-white/75'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
                {clip.relight?.enabled &&
                  (['left', 'center', 'right', 'rim'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({
                            ...c,
                            relight: {
                              enabled: true,
                              preset: c.relight?.preset ?? 'studio',
                              direction: dir,
                              intensity: c.relight?.intensity ?? 65,
                            },
                          }),
                          true
                        )
                      }
                      className={`h-7 px-2 rounded-lg border text-[10px] capitalize cursor-pointer shrink-0 ${
                        (clip.relight?.direction ?? 'left') === dir
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                          : 'bg-[#14141C] border-white/15 text-white/75'
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  aria-label="Close relight strip"
                  className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {clip.relight?.enabled && (
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] text-white/75 shrink-0">
                    Intensity
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={clip.relight.intensity}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          relight: {
                            enabled: true,
                            preset: c.relight?.preset ?? 'studio',
                            direction: c.relight?.direction ?? 'left',
                            intensity: val,
                          },
                        }),
                        false
                      );
                    }}
                    onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                    className="voomcut-slider flex-1"
                  />
                  <span className="text-[11px] font-mono-tabular text-[#FF85C0] w-9 text-right shrink-0">
                    {clip.relight.intensity}%
                  </span>
                </div>
              )}
            </div>
          )}

          {subPanel === 'removebg' && isMedia && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  disabled={cutoutBusy}
                  onClick={() => {
                    setCutoutTab('auto');
                    void triggerCutout(clip.id, cutoutThresh, cutoutSoftness);
                  }}
                  className={`h-8 px-3 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
                    cutoutTab === 'auto' || clip.aiCutout?.enabled
                      ? 'voomcut-gradient text-white shadow-sm'
                      : 'bg-[#14141C] border border-white/15 text-white'
                  }`}
                >
                  <span>
                    {cutoutBusy
                      ? 'Cutting out...'
                      : clip.aiCutout?.enabled
                        ? 'Auto applied'
                        : 'Auto removal'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCutoutTab('custom')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                    cutoutTab === 'custom'
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#14141C] border-white/15 text-white'
                  }`}
                >
                  Custom removal
                </button>

                <button
                  type="button"
                  onClick={() => setCutoutTab('chroma')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                    cutoutTab === 'chroma' || clip.chromaKey?.enabled
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#14141C] border-white/15 text-white'
                  }`}
                >
                  Chroma key
                </button>

                <button
                  type="button"
                  onClick={() => setCutoutTab('bg')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                    cutoutTab === 'bg'
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#14141C] border-white/15 text-white'
                  }`}
                >
                  Change BG
                </button>

                <button
                  type="button"
                  onClick={() => setCutoutTab('stroke')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                    cutoutTab === 'stroke' || (clip.aiCutout?.strokeWidth ?? 0) > 0
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#14141C] border-white/15 text-white'
                  }`}
                >
                  Stroke
                </button>

                {(clip.aiCutout?.enabled || clip.chromaKey?.enabled) && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          aiCutout: c.aiCutout
                            ? {...c.aiCutout, enabled: false}
                            : undefined,
                          chromaKey: c.chromaKey
                            ? {...c.chromaKey, enabled: false}
                            : undefined,
                        }),
                        true
                      )
                    }
                    className="h-8 px-3 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[11px] text-[#FF85C0] whitespace-nowrap cursor-pointer shrink-0"
                  >
                    Restore
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  aria-label="Close remove bg strip"
                  className="ml-auto w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {cutoutBusy && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10.5px] text-[#FF85C0]">
                    <span>Voomcut AI segmenting subject...</span>
                    <span className="font-mono-tabular">AI Cutout</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div className="h-full w-2/3 voomcut-gradient animate-pulse rounded-full" />
                  </div>
                </div>
              )}

              {cutoutError && (
                <div className="rounded-lg bg-[#FF2E93]/15 border border-[#FF2E93]/50 px-2.5 py-1.5 text-[10.5px] text-[#FF85C0]">
                  {cutoutError}
                </div>
              )}

              {cutoutTab === 'custom' && (
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-[10.5px] text-white/75">Threshold</span>
                  <input
                    type="range"
                    min={15}
                    max={85}
                    value={cutoutThresh}
                    onChange={(e) => setCutoutThresh(Number(e.target.value))}
                    className="voomcut-slider flex-1 min-w-[90px]"
                  />
                  <span className="text-[10.5px] text-white/75">Soft</span>
                  <input
                    type="range"
                    min={0}
                    max={14}
                    step={0.5}
                    value={cutoutSoftness}
                    onChange={(e) => setCutoutSoftness(Number(e.target.value))}
                    className="voomcut-slider w-20"
                  />
                  <button
                    type="button"
                    disabled={cutoutBusy}
                    onClick={() => {
                      void triggerCutout(clip.id, cutoutThresh, cutoutSoftness);
                    }}
                    className="h-7 px-2.5 rounded-lg voomcut-gradient text-[10.5px] font-semibold text-white cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              )}

              {cutoutTab === 'chroma' && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {onToggleEyedropper && (
                    <button
                      type="button"
                      onClick={() => runInstant(onToggleEyedropper)}
                      className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] text-white flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Pipette className="w-3 h-3 text-[#FF2E93]" />
                      <span>Pick Color</span>
                    </button>
                  )}
                  {['#00FF00', '#00BFFF', '#FFFFFF', '#FF2E93'].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({
                            ...c,
                            chromaKey: {
                              ...(c.chromaKey ?? DEFAULT_CHROMA_KEY),
                              enabled: true,
                              color: hex,
                            },
                          }),
                          true
                        )
                      }
                      aria-label={`Chroma key ${hex}`}
                      className={`w-6 h-6 rounded-full border-2 shrink-0 cursor-pointer ${
                        clip.chromaKey?.enabled && clip.chromaKey.color === hex
                          ? 'border-[#FF2E93] scale-110'
                          : 'border-white/30'
                      }`}
                      style={{backgroundColor: hex}}
                    />
                  ))}
                  <span className="text-[10.5px] text-white/75 shrink-0">Tol</span>
                  <input
                    type="range"
                    min={8}
                    max={90}
                    value={clip.chromaKey?.tolerance ?? 38}
                    onChange={(e) => {
                      const tol = Number(e.target.value);
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          chromaKey: {
                            ...(c.chromaKey ?? DEFAULT_CHROMA_KEY),
                            enabled: true,
                            tolerance: tol,
                          },
                        }),
                        false
                      );
                    }}
                    onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                    className="voomcut-slider flex-1 min-w-[80px]"
                  />
                </div>
              )}

              {cutoutTab === 'bg' && onUpdateCanvasFrame && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCanvasFrame(
                        (prev) => ({
                          ...prev,
                          backgroundType: 'solid',
                          backgroundColor: '#FFFFFF',
                        }),
                        true
                      )
                    }
                    className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] text-white cursor-pointer shrink-0"
                  >
                    Studio White
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCanvasFrame(
                        (prev) => ({
                          ...prev,
                          backgroundType: 'blur',
                          blurAmount: 26,
                        }),
                        true
                      )
                    }
                    className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] text-white cursor-pointer shrink-0"
                  >
                    Blur Backdrop
                  </button>
                  {(
                    [
                      {id: 'voomcut', label: 'Voomcut Glow'},
                      {id: 'sunset', label: 'Sunset'},
                      {id: 'midnight', label: 'Rose Velvet'},
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() =>
                        onUpdateCanvasFrame(
                          (prev) => ({
                            ...prev,
                            backgroundType: 'gradient',
                            gradientId: g.id,
                          }),
                          true
                        )
                      }
                      className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] text-white cursor-pointer shrink-0"
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              )}

              {cutoutTab === 'stroke' && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {['#FFFFFF', '#FF2E93', '#FF1E8A', '#F472B6', '#000000'].map(
                    (col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() =>
                          onUpdateClip(
                            clip.id,
                            (c) => ({
                              ...c,
                              aiCutout: {
                                ...(c.aiCutout ?? {
                                  enabled: true,
                                  threshold: cutoutThresh,
                                  softness: cutoutSoftness,
                                }),
                                strokeColor: col,
                                strokeWidth: c.aiCutout?.strokeWidth || 6,
                              },
                            }),
                            true
                          )
                        }
                        aria-label={`Stroke color ${col}`}
                        className={`w-5 h-5 rounded-full border-2 shrink-0 cursor-pointer ${
                          (clip.aiCutout?.strokeColor ?? '#FFFFFF') === col
                            ? 'border-white scale-110 ring-1 ring-[#FF2E93]'
                            : 'border-white/30'
                        }`}
                        style={{backgroundColor: col}}
                      />
                    )
                  )}
                  <span className="text-[10.5px] text-white/75 shrink-0">
                    Outline
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={14}
                    step={1}
                    value={clip.aiCutout?.strokeWidth ?? 0}
                    onChange={(e) => {
                      const sw = Number(e.target.value);
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          aiCutout: {
                            ...(c.aiCutout ?? {
                              enabled: false,
                              threshold: cutoutThresh,
                              softness: cutoutSoftness,
                            }),
                            strokeWidth: sw,
                          },
                        }),
                        false
                      );
                    }}
                    onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                    className="voomcut-slider flex-1 min-w-[80px]"
                  />
                  <span className="text-[10.5px] font-mono-tabular text-[#FF85C0] w-7 text-right shrink-0">
                    {clip.aiCutout?.strokeWidth ?? 0}px
                  </span>
                </div>
              )}
            </div>
          )}

          {subPanel === 'autoreframe' && isMedia && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <span className="text-[11px] font-medium text-[#FF85C0] shrink-0">
                Auto Reframe:
              </span>
              {(
                [
                  {id: 'center', label: 'Center Fit'},
                  {id: 'upper', label: 'Portrait Subject'},
                  {id: 'action', label: 'Action Fill'},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onAutoReframe?.(clip.id, opt.id)}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                    clip.autoReframe?.enabled && clip.autoReframe.focus === opt.id
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#14141C] border-white/15 text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({
                      ...c,
                      autoReframe: {enabled: false, focus: 'center'},
                      transform: {...c.transform, scale: 1, x: 0, y: 0},
                    }),
                    true
                  )
                }
                className="h-8 px-2.5 rounded-lg text-[11px] text-white/75 hover:text-white cursor-pointer shrink-0"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                aria-label="Close auto reframe strip"
                className="ml-auto w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {subPanel === 'stabilize' && isMedia && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-[#FF85C0] shrink-0">
                Stabilize
              </span>
              {[
                {label: 'Off', val: 0},
                {label: 'Minimal', val: 35},
                {label: 'Balanced', val: 65},
                {label: 'Locked', val: 95},
              ].map((st) => (
                <button
                  key={st.label}
                  type="button"
                  onClick={() =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({...c, stabilize: st.val}),
                      true
                    )
                  }
                  className={`h-7 px-2 rounded-lg border text-[10.5px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                    Math.abs((clip.stabilize ?? 0) - st.val) <= 10
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#14141C] border-white/15 text-white/75'
                  }`}
                >
                  {st.label}
                </button>
              ))}
              <input
                type="range"
                min={0}
                max={100}
                value={clip.stabilize ?? 0}
                onChange={(e) =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({...c, stabilize: Number(e.target.value)}),
                    false
                  )
                }
                onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                className="voomcut-slider flex-1 min-w-[60px]"
              />
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                aria-label="Close stabilize strip"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {subPanel === 'mask' && isVisual && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {MASK_SHAPES_QUICK.map((shape) => {
                  const active = (clip.mask?.type ?? 'none') === shape.id;
                  return (
                    <button
                      key={shape.id}
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) => {
                            const cur: ClipMask = c.mask ?? {...DEFAULT_MASK};
                            return {
                              ...c,
                              mask: {...cur, type: shape.id},
                            };
                          },
                          true
                        )
                      }
                      className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                        active
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                          : 'bg-[#14141C] border-white/15 text-white/75'
                      }`}
                    >
                      {shape.label}
                    </button>
                  );
                })}
                {(clip.mask?.type ?? 'none') !== 'none' && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        clip.id,
                        (c) => {
                          const cur: ClipMask = c.mask ?? {...DEFAULT_MASK};
                          return {...c, mask: {...cur, invert: !cur.invert}};
                        },
                        true
                      )
                    }
                    className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                      clip.mask?.invert
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#14141C] border-white/15 text-white/75'
                    }`}
                  >
                    Invert
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  aria-label="Close mask strip"
                  className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {(clip.mask?.type ?? 'none') !== 'none' && (
                <div className="flex items-center gap-3">
                  <span className="text-[10.5px] text-white/75 shrink-0">
                    Size
                  </span>
                  <input
                    type="range"
                    min={15}
                    max={140}
                    value={clip.mask?.size ?? 72}
                    onChange={(e) =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          mask: {
                            ...(c.mask ?? DEFAULT_MASK),
                            size: Number(e.target.value),
                          },
                        }),
                        false
                      )
                    }
                    onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                    className="voomcut-slider flex-1"
                  />
                  <span className="text-[10.5px] text-white/75 shrink-0">
                    Feather
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={clip.mask?.feather ?? 6}
                    onChange={(e) =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          mask: {
                            ...(c.mask ?? DEFAULT_MASK),
                            feather: Number(e.target.value),
                          },
                        }),
                        false
                      )
                    }
                    onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                    className="voomcut-slider flex-1"
                  />
                </div>
              )}
            </div>
          )}

          {subPanel === 'opacity' && isVisual && (
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-medium text-white shrink-0">
                Opacity
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(clip.transform.opacity * 100)}
                onChange={(e) =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({
                      ...c,
                      transform: {
                        ...c.transform,
                        opacity: Number(e.target.value) / 100,
                      },
                    }),
                    false
                  )
                }
                onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                className="voomcut-slider flex-1"
              />
              <span className="text-[11px] font-mono-tabular text-[#FF85C0] w-10 text-right shrink-0">
                {Math.round(clip.transform.opacity * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                aria-label="Close opacity strip"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {subPanel === 'blend' && isVisual && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {BLEND_MODES.map((bm) => {
                  const active = (clip.blendMode ?? 'normal') === bm.id;
                  return (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({...c, blendMode: bm.id}),
                          true
                        )
                      }
                      className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                        active
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                          : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      {bm.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  aria-label="Close blend and opacity strip"
                  className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-medium text-white shrink-0">
                  Opacity
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(clip.transform.opacity * 100)}
                  onChange={(e) =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        transform: {
                          ...c.transform,
                          opacity: Number(e.target.value) / 100,
                        },
                      }),
                      false
                    )
                  }
                  onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                  className="voomcut-slider flex-1"
                />
                <span className="text-[11px] font-mono-tabular text-[#FF85C0] w-10 text-right shrink-0">
                  {Math.round(clip.transform.opacity * 100)}%
                </span>
              </div>
            </div>
          )}

          {subPanel === 'motionblur' && isVisual && (
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-medium text-white/75 shrink-0">
                Motion Blur
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={clip.videoEffects?.motionBlur ?? 0}
                onChange={(e) =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({
                      ...c,
                      videoEffects: {
                        ...(c.videoEffects ?? DEFAULT_VIDEO_EFFECTS),
                        motionBlur: Number(e.target.value),
                      },
                    }),
                    false
                  )
                }
                onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                className="voomcut-slider flex-1"
              />
              <span className="text-[11px] font-mono-tabular text-[#FF85C0] w-9 text-right shrink-0">
                {clip.videoEffects?.motionBlur ?? 0}%
              </span>
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                aria-label="Close motion blur strip"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {subPanel === 'adjust' && (isVisual || isFxFilterClip) && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {QUICK_ADJUST_FIELDS.map((field) => (
                  <button
                    key={field.key}
                    type="button"
                    onClick={() => setAdjustKey(field.key)}
                    className={`h-7 px-2.5 rounded-lg text-[10.5px] font-medium whitespace-nowrap border cursor-pointer shrink-0 ${
                      adjustKey === field.key
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {field.label}
                  </button>
                ))}
                {onApplyAdjustToAll && (
                  <button
                    type="button"
                    onClick={() =>
                      onApplyAdjustToAll(clip.adjustments, clip.filterPreset)
                    }
                    className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] font-medium text-[#FF85C0] whitespace-nowrap cursor-pointer shrink-0"
                  >
                    Apply to all
                  </button>
                )}
                {onOpenAdjust && (
                  <button
                    type="button"
                    onClick={() => runInstant(onOpenAdjust)}
                    className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] font-medium text-[#FF85C0] whitespace-nowrap cursor-pointer shrink-0"
                  >
                    Full Color
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({...c, adjustments: {...DEFAULT_ADJUSTMENTS}}),
                      true
                    )
                  }
                  className="h-7 px-2 text-[10.5px] text-white/75 hover:text-white cursor-pointer shrink-0"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  aria-label="Close adjust strip"
                  className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={activeAdjustDef.min}
                  max={activeAdjustDef.max}
                  value={clip.adjustments[activeAdjustDef.key] ?? 0}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        adjustments: {
                          ...c.adjustments,
                          [activeAdjustDef.key]: val,
                        } as ClipAdjustments,
                      }),
                      false
                    );
                  }}
                  onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                  className="voomcut-slider flex-1"
                />
                <span className="text-[11px] font-mono-tabular text-[#FF85C0] w-9 text-right shrink-0">
                  {clip.adjustments[activeAdjustDef.key] ?? 0}
                </span>
              </div>
            </div>
          )}

          {subPanel === 'filters' && (isVisual || isFxFilterClip) && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({...c, filterPreset: {id: 'none', intensity: 100}}),
                      true
                    )
                  }
                  className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                    activeFilterId === 'none'
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#14141C] border-white/15 text-white/75'
                  }`}
                >
                  Original
                </button>
                {FILTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          filterPreset: {
                            id: preset.id,
                            intensity:
                              activeFilterId === preset.id
                                ? activeFilterIntensity
                                : 85,
                          },
                        }),
                        true
                      )
                    }
                    className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer shrink-0 ${
                      activeFilterId === preset.id
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#14141C] border-white/15 text-white'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{background: preset.swatch}}
                    />
                    <span>{preset.name}</span>
                  </button>
                ))}
                {onApplyFilterToAll && (
                  <button
                    type="button"
                    onClick={() =>
                      onApplyFilterToAll({
                        id: activeFilterId,
                        intensity: activeFilterIntensity,
                      })
                    }
                    className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] font-medium text-[#FF85C0] whitespace-nowrap cursor-pointer shrink-0"
                  >
                    Apply to all
                  </button>
                )}
                {onOpenFilters && (
                  <button
                    type="button"
                    onClick={() => runInstant(onOpenFilters)}
                    className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] font-medium text-[#FF85C0] whitespace-nowrap cursor-pointer shrink-0"
                  >
                    All Filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  aria-label="Close filters strip"
                  className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {activeFilterId !== 'none' && (
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] text-white/75 shrink-0">
                    Intensity
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={activeFilterIntensity}
                    onChange={(e) =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          filterPreset: {
                            id: activeFilterId,
                            intensity: Number(e.target.value),
                          },
                        }),
                        false
                      )
                    }
                    onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                    className="voomcut-slider flex-1"
                  />
                  <span className="text-[11px] font-mono-tabular text-[#FF85C0] w-9 text-right shrink-0">
                    {activeFilterIntensity}%
                  </span>
                </div>
              )}
            </div>
          )}

          {subPanel === 'transform' && isVisual && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    {id: 'scale', label: 'Scale'},
                    {id: 'x', label: 'X Pos'},
                    {id: 'y', label: 'Y Pos'},
                    {id: 'rotation', label: 'Rotate'},
                    {id: 'opacity', label: 'Opacity'},
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTransformKey(item.id)}
                    className={`h-7 px-2.5 rounded-lg text-[10.5px] font-medium whitespace-nowrap border cursor-pointer shrink-0 ${
                      transformKey === item.id
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        transform: {
                          ...c.transform,
                          rotation: ((c.transform.rotation + 90 + 540) % 360) - 180,
                        },
                      }),
                      true
                    )
                  }
                  className="h-7 px-2 rounded-lg bg-[#14141C] border border-white/15 text-[10.5px] text-white flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>90°</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        transform: {...c.transform, flipH: !c.transform.flipH},
                      }),
                      true
                    )
                  }
                  className={`h-7 px-2 rounded-lg border text-[10.5px] flex items-center gap-1 cursor-pointer shrink-0 ${
                    clip.transform.flipH
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#14141C] border-white/15 text-white'
                  }`}
                >
                  <FlipHorizontal className="w-3 h-3" />
                  <span>Flip H</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        transform: {...c.transform, flipV: !c.transform.flipV},
                      }),
                      true
                    )
                  }
                  className={`h-7 px-2 rounded-lg border text-[10.5px] flex items-center gap-1 cursor-pointer shrink-0 ${
                    clip.transform.flipV
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#14141C] border-white/15 text-white'
                  }`}
                >
                  <FlipVertical className="w-3 h-3" />
                  <span>Flip V</span>
                </button>
                {onToggleChannelKeyframe && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleChannelKeyframe(
                        clip.id,
                        transformKey === 'x' || transformKey === 'y'
                          ? 'position'
                          : transformKey
                      )
                    }
                    title={`Toggle ${transformFieldMeta.label} keyframe at playhead`}
                    className="h-7 px-2 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] font-medium text-[#FF85C0] flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Diamond className="w-2.5 h-2.5" />
                    <span>+Key</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({...c, transform: {...DEFAULT_TRANSFORM}}),
                      true
                    )
                  }
                  className="h-7 px-2 text-[10.5px] font-medium text-[#FF85C0] hover:underline cursor-pointer shrink-0"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  aria-label="Close transform strip"
                  className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={transformFieldMeta.min}
                  max={transformFieldMeta.max}
                  value={transformFieldMeta.val}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        transform: {
                          ...c.transform,
                          ...(transformKey === 'scale'
                            ? {scale: num / 100}
                            : transformKey === 'opacity'
                              ? {opacity: num / 100}
                              : {[transformKey]: num}),
                        },
                      }),
                      false
                    );
                  }}
                  onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                  className="voomcut-slider flex-1"
                />
                <span className="text-[11px] font-mono-tabular text-[#FF85C0] w-11 text-right shrink-0">
                  {transformFieldMeta.val}
                  {transformFieldMeta.unit}
                </span>
              </div>
            </div>
          )}

          {subPanel === 'audiofx' && isAv && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <span className="text-[11px] font-semibold text-[#FF2E93] shrink-0">
                Voice FX:
              </span>
              {VOICE_PRESETS.map((vp) => {
                const active = (clip.voicePreset ?? 'normal') === vp.id;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({...c, voicePreset: vp.id}),
                        true
                      )
                    }
                    className={`h-8 px-3 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                      active
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {vp.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                aria-label="Close audio fx strip"
                className="ml-auto w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {subPanel === 'lipsync' && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={lipScript}
                onChange={(e) => setLipScript(e.target.value)}
                placeholder="Spoken dialogue for AI lip sync..."
                className="flex-1 h-8 rounded-lg bg-[#14141C] border border-white/15 px-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
              />
              <button
                type="button"
                disabled={lipBusy || !lipScript.trim()}
                onClick={async () => {
                  if (!onLipSyncClip || !lipScript.trim()) return;
                  setLipBusy(true);
                  try {
                    await onLipSyncClip(clip.id, lipScript.trim());
                    setSubPanel('none');
                  } finally {
                    setLipBusy(false);
                  }
                }}
                className="h-8 px-3 rounded-lg voomcut-gradient text-white text-[11px] font-semibold disabled:opacity-45 cursor-pointer shrink-0"
              >
                {lipBusy ? 'Syncing...' : 'Sync'}
              </button>
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                aria-label="Close lip sync strip"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {subPanel === 'airemix' && isVisual && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <span className="text-[11px] font-semibold text-[#FF2E93] shrink-0">
                AI Remix:
              </span>
              {(
                [
                  {id: 'none', label: 'Original'},
                  {id: 'cyber-neon', label: 'Cyber Neon'},
                  {id: 'sunset-film', label: 'Sunset Film'},
                  {id: 'anime-pop', label: 'Anime Pop'},
                  {id: 'monochrome-pro', label: 'Noir Pro'},
                ] as const
              ).map((styleOpt) => {
                const active =
                  (clip.aiRemixedStyle ?? 'none') === styleOpt.id;
                return (
                  <button
                    key={styleOpt.id}
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({...c, aiRemixedStyle: styleOpt.id}),
                        true
                      )
                    }
                    className={`h-8 px-3 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer shrink-0 ${
                      active
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {styleOpt.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                aria-label="Close AI remix strip"
                className="ml-auto w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {subPanel === 'crossfade' && isMedia && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {crossFadeSeam ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (hasCrossFade) {
                          onUpdateClip(
                            crossFadeSeam.from.id,
                            (c) => ({...c, transitionOut: undefined}),
                            true
                          );
                        } else {
                          const dur =
                            crossFadeSeam.from.transitionOut?.duration ?? 0.6;
                          onUpdateClip(
                            crossFadeSeam.from.id,
                            (c) => ({
                              ...c,
                              transitionOut: {
                                id: 'cross-dissolve',
                                duration: dur,
                              },
                            }),
                            true
                          );
                          onPreviewTime?.(
                            Math.max(0, crossFadeSeam.seamTime - 0.15)
                          );
                        }
                      }}
                      title="Toggle Cross-Fade (Shortcut: T)"
                      className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-semibold whitespace-nowrap flex items-center gap-1.5 cursor-pointer shrink-0 ${
                        hasCrossFade
                          ? 'voomcut-gradient border-transparent text-white'
                          : 'bg-[#14141C] border-white/15 hover:border-[#FF2E93] text-white'
                      }`}
                    >
                      <span>{hasCrossFade ? 'Cross-Fade On' : 'Apply Cross-Fade'}</span>
                      <span
                        className={`px-1 rounded font-mono-tabular text-[9px] ${
                          hasCrossFade
                            ? 'bg-white/25 text-white'
                            : 'bg-[#FF2E93]/20 text-[#FF85C0]'
                        }`}
                      >
                        T
                      </span>
                    </button>
                    {[0.3, 0.6, 1.0, 1.5].map((dur) => (
                      <button
                        key={dur}
                        type="button"
                        onClick={() =>
                          onUpdateClip(
                            crossFadeSeam.from.id,
                            (c) => ({
                              ...c,
                              transitionOut: {
                                id: 'cross-dissolve',
                                duration: dur,
                              },
                            }),
                            true
                          )
                        }
                        className={`h-7 px-2 rounded-lg border text-[10.5px] font-mono-tabular cursor-pointer shrink-0 ${
                          hasCrossFade &&
                          Math.abs(
                            (crossFadeSeam.from.transitionOut?.duration ?? 0.6) -
                              dur
                          ) < 0.05
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                            : 'bg-[#14141C] border-white/15 text-white/75'
                        }`}
                      >
                        {dur.toFixed(1)}s
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        onPreviewTime?.(Math.max(0, crossFadeSeam.seamTime - 0.15))
                      }
                      className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] text-white whitespace-nowrap cursor-pointer shrink-0"
                    >
                      Preview
                    </button>
                    {onOpenTransitions && (
                      <button
                        type="button"
                        onClick={() => runInstant(onOpenTransitions)}
                        className="h-7 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10.5px] text-[#FF85C0] whitespace-nowrap cursor-pointer shrink-0"
                      >
                        All FX
                      </button>
                    )}
                  </>
                ) : (
                  <span className="text-[11px] text-white/75 whitespace-nowrap">
                    Add or split a clip to place 2 video clips side-by-side for Cross-Fade (T).
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  aria-label="Close cross-fade strip"
                  className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {crossFadeSeam && hasCrossFade && (
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] text-white/75 truncate max-w-[140px] shrink-0">
                    {crossFadeSeam.from.name} → {crossFadeSeam.to.name}
                  </span>
                  <input
                    type="range"
                    min={0.1}
                    max={2.0}
                    step={0.1}
                    value={crossFadeSeam.from.transitionOut?.duration ?? 0.6}
                    onChange={(e) => {
                      const nextDur = Number(e.target.value);
                      onUpdateClip(
                        crossFadeSeam.from.id,
                        (c) => ({
                          ...c,
                          transitionOut: {
                            id: 'cross-dissolve',
                            duration: nextDur,
                          },
                        }),
                        false
                      );
                    }}
                    onPointerUp={() =>
                      onUpdateClip(crossFadeSeam.from.id, (c) => c, true)
                    }
                    className="voomcut-slider flex-1"
                  />
                  <span className="text-[11px] font-mono-tabular text-[#FF85C0] w-9 text-right shrink-0">
                    {(crossFadeSeam.from.transitionOut?.duration ?? 0.6).toFixed(1)}s
                  </span>
                </div>
              )}
            </div>
          )}

          {subPanel === 'effectfx' && clip.effectPreset && (
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-medium text-[#FF85C0] shrink-0">
                Intensity
              </span>
              <input
                type="range"
                min={5}
                max={100}
                value={clip.effectPreset.intensity ?? 80}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateClip(
                    clip.id,
                    (c) => ({
                      ...c,
                      effectPreset: c.effectPreset
                        ? {...c.effectPreset, intensity: val}
                        : undefined,
                    }),
                    false
                  );
                }}
                onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                className="voomcut-slider flex-1 min-w-[70px]"
              />
              <span className="text-[11px] font-mono-tabular text-[#FF85C0] w-9 text-right shrink-0">
                {clip.effectPreset.intensity ?? 80}%
              </span>
              <span className="text-[11px] font-medium text-white/75 shrink-0">
                Speed
              </span>
              <input
                type="range"
                min={0.25}
                max={3}
                step={0.05}
                value={clip.effectPreset.speed ?? 1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateClip(
                    clip.id,
                    (c) => ({
                      ...c,
                      effectPreset: c.effectPreset
                        ? {...c.effectPreset, speed: val}
                        : undefined,
                    }),
                    false
                  );
                }}
                onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
                className="voomcut-slider w-20 sm:w-28"
              />
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                aria-label="Close effect intensity strip"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Single Horizontal Scrollable Line of Compact Edit Tools */}
      <div className="flex items-center h-[54px] px-2">
        {(onToggleCollapse || onBack) && (
          <>
            <button
              type="button"
              onClick={onToggleCollapse ?? onBack}
              aria-label={
                onToggleCollapse
                  ? 'Collapse contextual tool strip'
                  : 'Back to main editor dock'
              }
              title={
                onToggleCollapse
                  ? 'Minimize tool row (keep selection)'
                  : 'Back to main toolbar'
              }
              className="w-8 h-[44px] rounded-xl bg-[#14141C] hover:bg-[#181822] border border-white/15 text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation transition-colors"
            >
              {onToggleCollapse ? (
                <ChevronsLeft className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
            <div
              className="w-px h-6 bg-white/15 mx-1.5 shrink-0"
              aria-hidden="true"
            />
          </>
        )}
        <div
          role="toolbar"
          aria-label="Edit tools"
          className="flex-1 min-w-0 flex flex-row flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar px-0.5 py-1 touch-pan-x"
        >
          {editTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              disabled={tool.disabled}
              onClick={tool.onClick}
              title={tool.title ?? tool.label}
              className={`relative shrink-0 min-w-[54px] h-[44px] px-2 rounded-xl flex flex-col items-center justify-center gap-[3px] cursor-pointer transition-colors disabled:opacity-35 disabled:pointer-events-none ${
                tool.active
                  ? 'bg-[#FF2E93]/20 ring-1 ring-[#FF2E93] text-[#FF85C0]'
                  : 'text-white/85 hover:text-white hover:bg-[#14141C]'
              }`}
            >
              {tool.badge && (
                <span className="absolute top-0 right-1 px-1 py-0.2 rounded voomcut-gradient text-[7px] font-bold text-white leading-tight">
                  {tool.badge}
                </span>
              )}
              {tool.icon}
              <span className="text-[10px] font-medium whitespace-nowrap leading-none">
                {tool.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. OVERLAY / PIP PANEL                                                     */
/* -------------------------------------------------------------------------- */
export function OverlayPipPanel({
  mediaLibrary,
  clips,
  selectedClip,
  onImportOverlayFiles,
  onAddAsOverlay,
  onSelectClip,
  onUpdateClip,
  onMoveLayerOrder,
  onToggleEyedropper,
}: {
  mediaLibrary: MediaAsset[];
  clips: TimelineClip[];
  selectedClip: TimelineClip | null;
  onImportOverlayFiles: (files: FileList) => void;
  onAddAsOverlay: (asset: MediaAsset) => void;
  onSelectClip: (clipId: string) => void;
  onUpdateClip: (
    clipId: string,
    updater: (clip: TimelineClip) => TimelineClip,
    commit?: boolean
  ) => void;
  onMoveLayerOrder: (clipId: string, dir: 'up' | 'down') => void;
  onToggleEyedropper: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const overlayAssets = mediaLibrary.filter((m) => m.kind !== 'audio');
  const overlayClips = clips.filter((c) => c.track === 'overlay');

  return (
    <div className="p-3 space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept="video/*,image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportOverlayFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="w-full h-10 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-md shadow-[#FF2E93]/20 cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        <span>Add Overlay / Picture-in-Picture</span>
      </button>

      {/* Active Overlay Clip Controls */}
      {selectedClip && selectedClip.track === 'overlay' && (
        <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white truncate">
              {selectedClip.name}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onMoveLayerOrder(selectedClip.id, 'up')}
                title="Bring Forward"
                className="w-7 h-7 rounded-lg bg-[#09090D] border border-white/15 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMoveLayerOrder(selectedClip.id, 'down')}
                title="Send Backward"
                className="w-7 h-7 rounded-lg bg-[#09090D] border border-white/15 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleEyedropper}
                title="Pick Chroma Key color"
                className="h-7 px-2 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-[10px] text-[#FF85C0] flex items-center gap-1 cursor-pointer"
              >
                <Pipette className="w-3 h-3" />
                <span>Key</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {BLEND_MODES.map((bm) => (
              <button
                key={bm.id}
                type="button"
                onClick={() =>
                  onUpdateClip(selectedClip.id, (c) => ({...c, blendMode: bm.id}), true)
                }
                className={`h-7 rounded-lg text-[10px] font-medium border cursor-pointer ${
                  (selectedClip.blendMode ?? 'normal') === bm.id
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#09090D] border-white/15 text-white/75'
                }`}
              >
                {bm.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Existing Overlay Layers */}
      {overlayClips.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold text-white/75">
            Active Overlay Layers ({overlayClips.length})
          </span>
          <div className="space-y-1">
            {overlayClips.map((c) => (
              <div
                key={c.id}
                onClick={() => onSelectClip(c.id)}
                className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer ${
                  selectedClip?.id === c.id
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93]'
                    : 'bg-[#14141C] border-white/15'
                }`}
              >
                <span className="text-xs text-white font-medium truncate">{c.name}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateClip(c.id, (cl) => ({...cl, hidden: !cl.hidden}), true);
                    }}
                    className="w-6 h-6 rounded flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                  >
                    {c.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateClip(c.id, (cl) => ({...cl, locked: !cl.locked}), true);
                    }}
                    className="w-6 h-6 rounded flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                  >
                    {c.locked ? <Lock className="w-3.5 h-3.5 text-[#FF2E93]" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Project Media Quick-Add as Overlay */}
      {overlayAssets.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold text-white/75">
            Place Media on Overlay Track
          </span>
          <div className="grid grid-cols-2 gap-2">
            {overlayAssets.slice(0, 6).map((asset) => (
              <button
                key={asset.id}
                type="button"
                onClick={() => onAddAsOverlay(asset)}
                className="p-2 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] flex items-center gap-2 text-left cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                <span className="text-[11px] text-white truncate">{asset.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. ASPECT RATIO PANEL                                                      */
/* -------------------------------------------------------------------------- */
export function AspectRatioPanel({
  aspectRatio,
  showSafeZones,
  onSelectRatio,
  onToggleSafeZones,
}: {
  aspectRatio: AspectRatio;
  showSafeZones: boolean;
  onSelectRatio: (ratio: AspectRatio) => void;
  onToggleSafeZones: () => void;
}) {
  return (
    <div className="p-2.5 space-y-2">
      <div className="flex flex-row flex-nowrap gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {ASPECT_OPTIONS.map((opt) => {
          const active = aspectRatio === opt.ratio;
          const dims = getCanvasDimensions(opt.ratio, '1080p');
          return (
            <button
              key={opt.ratio}
              type="button"
              onClick={() => onSelectRatio(opt.ratio)}
              className={`shrink-0 min-w-[92px] p-2 rounded-xl border text-left transition-all cursor-pointer ${
                active
                  ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white shadow-sm'
                  : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white hover:border-white/30'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold font-mono-tabular text-white">
                  {opt.label}
                </span>
                {active && <Check className="w-3 h-3 text-[#FF2E93]" />}
              </div>
              <p className="text-[10px] font-medium text-white/75 truncate">
                {opt.desc}
              </p>
              <p className="text-[9px] font-mono-tabular text-[#FF85C0]">
                {dims.width}×{dims.height}
              </p>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onToggleSafeZones}
        className={`w-full h-8 rounded-xl border text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
          showSafeZones
            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
            : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
        }`}
      >
        <Grid3X3 className="w-3.5 h-3.5" />
        <span>{showSafeZones ? 'Safe-Zone Guides: ON' : 'Show Safe-Zone Guides'}</span>
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. VOOMCUT AI AVATAR / PRESENTER PANEL                                     */
/* -------------------------------------------------------------------------- */
const AVATAR_STYLES = [
  {id: 'studio', label: 'Studio Host', glyph: '🎙️'},
  {id: 'creator', label: 'Creator Card', glyph: '⚡'},
  {id: 'tech', label: 'Tech Review', glyph: '🎬'},
  {id: 'live', label: 'Spotlight', glyph: '✨'},
] as const;

const AVATAR_THEMES = [
  {id: 'voomcut', label: 'Voomcut', c1: '#FF5CAA', c2: '#FF2E93'},
  {id: 'blush', label: 'Soft Blush', c1: '#F9A8D4', c2: '#F472B6'},
  {id: 'berry', label: 'Rose Berry', c1: '#FF2E93', c2: '#FF1E8A'},
] as const;

export function AiAvatarPanel({
  onInsertAvatarOverlay,
}: {
  onInsertAvatarOverlay: (
    title: string,
    svg: string,
    mode: 'sticker' | 'backdrop',
    width: number,
    height: number
  ) => Promise<void>;
}) {
  const [styleId, setStyleId] = useState<(typeof AVATAR_STYLES)[number]['id']>('studio');
  const [themeId, setThemeId] = useState<(typeof AVATAR_THEMES)[number]['id']>('voomcut');
  const [name, setName] = useState('Voomcut Host');
  const [tagline, setTagline] = useState('AI Presenter Overlay');
  const [inserting, setInserting] = useState(false);

  const activeTheme = AVATAR_THEMES.find((t) => t.id === themeId) ?? AVATAR_THEMES[0];
  const safeName = name.trim() || 'Voomcut Host';
  const safeTagline = tagline.trim() || 'AI Presenter';

  const handleInsert = async () => {
    setInserting(true);
    try {
      const esc = (s: string) =>
        s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const roleLabel =
        styleId === 'studio'
          ? 'STUDIO HOST'
          : styleId === 'creator'
            ? 'CREATOR'
            : styleId === 'tech'
              ? 'TECH AI'
              : 'SPOTLIGHT';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="220" viewBox="0 0 640 220">
        <defs>
          <linearGradient id="vcg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${activeTheme.c1}"/>
            <stop offset="100%" stop-color="${activeTheme.c2}"/>
          </linearGradient>
        </defs>
        <rect x="12" y="16" width="616" height="188" rx="32" fill="#09090D" fill-opacity="0.96" stroke="url(#vcg)" stroke-width="4"/>
        <circle cx="106" cy="110" r="54" fill="url(#vcg)"/>
        <circle cx="106" cy="96" r="20" fill="#FFFFFF"/>
        <path d="M72 146 C72 124, 140 124, 140 146" fill="#FFFFFF"/>
        <rect x="186" y="48" width="136" height="30" rx="15" fill="url(#vcg)"/>
        <text x="254" y="68" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="13" font-weight="700">${roleLabel}</text>
        <text x="186" y="122" fill="#FFFFFF" font-family="sans-serif" font-size="34" font-weight="700">${esc(safeName.slice(0, 22))}</text>
        <text x="186" y="160" fill="rgba(255,255,255,0.75)" font-family="sans-serif" font-size="21">${esc(safeTagline.slice(0, 32))}</text>
      </svg>`;
      await onInsertAvatarOverlay(
        `${safeName} Avatar`,
        svg,
        'sticker',
        640,
        220
      );
    } finally {
      setInserting(false);
    }
  };

  return (
    <div className="p-3 space-y-3">
      <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
          <UserCheck className="w-4 h-4 text-[#FF2E93]" />
          <span>Voomcut AI Avatar Presenter</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {AVATAR_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStyleId(st.id)}
              className={`h-8 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1.5 cursor-pointer ${
                styleId === st.id
                  ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                  : 'bg-[#09090D] border-white/15 text-white/75'
              }`}
            >
              <span>{st.glyph}</span>
              <span>{st.label}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Presenter Name"
            className="h-8 rounded-lg bg-[#09090D] border border-white/15 px-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
          />
          <input
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Role or caption"
            className="h-8 rounded-lg bg-[#09090D] border border-white/15 px-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {AVATAR_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setThemeId(t.id)}
              className={`flex-1 h-7 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1.5 cursor-pointer ${
                themeId === t.id
                  ? 'border-[#FF2E93] text-[#FF85C0] bg-[#FF2E93]/20'
                  : 'border-white/15 text-white/75 bg-[#09090D]'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{background: `linear-gradient(135deg, ${t.c1}, ${t.c2})`}}
              />
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={inserting}
          onClick={() => void handleInsert()}
          className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{inserting ? 'Adding Presenter...' : 'Insert AI Avatar Overlay'}</span>
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. COVER FRAME PICKER MODAL                                                */
/* -------------------------------------------------------------------------- */
export function CoverPickerModal({
  currentCoverUrl,
  onCaptureCanvasFrame,
  onUploadCoverUrl,
  onClearCover,
  onClose,
}: {
  currentCoverUrl?: string;
  onCaptureCanvasFrame: () => void;
  onUploadCoverUrl: (dataUrl: string) => void;
  onClearCover: () => void;
  onClose: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadCoverUrl(reader.result);
      }
    };
    reader.onerror = () => {
      // Ignore unreadable image files safely
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Project Cover"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#09090D] border border-white/15 shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-white/15 bg-[#0D0D12] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Project Cover</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cover picker"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="aspect-video w-full rounded-xl bg-[#14141C] border border-white/15 overflow-hidden flex items-center justify-center">
            {currentCoverUrl ? (
              <img
                src={currentCoverUrl}
                alt="Project Cover"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs text-white/60">No cover frame captured yet</span>
            )}
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => {
              onCaptureCanvasFrame();
              onClose();
            }}
            className="w-full h-10 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Use Current Playhead Frame</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-9 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-xs font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#FF2E93]" />
              <span>Upload Photo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClearCover();
                onClose();
              }}
              className="h-9 rounded-xl bg-[#14141C] border border-white/15 text-xs font-medium text-white/75 hover:text-white cursor-pointer"
            >
              Reset Cover
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. QUICK SEARCH MODAL (TOOLS & CLIPS)                                      */
/* -------------------------------------------------------------------------- */
export function ToolClipSearchModal({
  clips,
  onSelectTool,
  onJumpToClip,
  onClose,
}: {
  clips: TimelineClip[];
  onSelectTool: (tool: EditorDockTool) => void;
  onJumpToClip: (clip: TimelineClip) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const matchingTools = EDITOR_DOCK_TOOLS.filter((t) =>
    t.label.toLowerCase().includes(q)
  );
  const matchingClips = clips.filter((c) => {
    const label = c.type === 'text' ? c.textStyle?.text || c.name : c.name;
    return (
      label.toLowerCase().includes(q) || c.track.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center p-4 pt-14"
      role="dialog"
      aria-modal="true"
      aria-label="Search tools and clips"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#09090D] border border-white/15 shadow-2xl overflow-hidden">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.blur();
          }}
          className="p-3 border-b border-white/15 bg-[#0D0D12] flex items-center gap-2"
        >
          <Search className="w-4 h-4 text-[#FF2E93] shrink-0" />
          <input
            type="search"
            enterKeyHint="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools, effects, or timeline clips..."
            className="flex-1 bg-transparent text-xs text-white placeholder-white/40 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        <div className="max-h-[55dvh] overflow-y-auto voomcut-scroll p-3 space-y-3">
          {matchingTools.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
                Editor Tools
              </span>
              <div className="flex flex-wrap gap-1.5">
                {matchingTools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      onSelectTool(tool.id);
                      onClose();
                    }}
                    className="h-8 px-3 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{tool.label}</span>
                    {tool.badge && (
                      <span className="px-1 rounded voomcut-gradient text-[8px] font-bold text-white">
                        {tool.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingClips.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
                Timeline Clips ({matchingClips.length})
              </span>
              <div className="space-y-1">
                {matchingClips.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onJumpToClip(c);
                      onClose();
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <span className="text-xs text-white font-medium truncate">
                      {c.type === 'text' ? c.textStyle?.text || c.name : c.name}
                    </span>
                    <span className="text-[10px] font-mono-tabular text-[#FF85C0] shrink-0 uppercase">
                      {c.track} · {formatShortTimecode(c.startTime)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingTools.length === 0 && matchingClips.length === 0 && (
            <p className="text-xs text-center text-white/60 py-4">
              No matching tools or clips found.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. COMPACT IN-DRAWER TRANSITIONS PANEL                                     */
/* -------------------------------------------------------------------------- */
export function TransitionsDrawerPanel({
  clips,
  selectedClipId,
  fromThumbUrl,
  toThumbUrl,
  onApplyTransition,
  onApplyToAll,
  onPreviewSeam,
  onDone,
}: {
  clips: TimelineClip[];
  selectedClipId: string | null;
  fromThumbUrl?: string;
  toThumbUrl?: string;
  onApplyTransition: (
    fromClipId: string,
    transition: ClipTransition | undefined,
    commit?: boolean
  ) => void;
  onApplyToAll?: (transition: ClipTransition | undefined) => void;
  onPreviewSeam: (seamTime: number, duration?: number) => void;
  onDone?: () => void;
}) {
  // Find adjacent clip pairs on main track (and overlay if any)
  const seams = (['main', 'overlay'] as const).flatMap((track) => {
    const ordered = clips
      .filter((c) => c.track === track)
      .sort((a, b) => a.startTime - b.startTime);
    const pairs: {from: TimelineClip; to: TimelineClip; seamTime: number}[] = [];
    for (let i = 0; i < ordered.length - 1; i++) {
      const a = ordered[i];
      const b = ordered[i + 1];
      const seamTime = a.startTime + a.duration;
      if (Math.abs(seamTime - b.startTime) <= 0.12) {
        pairs.push({from: a, to: b, seamTime});
      }
    }
    return pairs;
  });

  const activeSeam =
    seams.find(
      (s) => s.from.id === selectedClipId || s.to.id === selectedClipId
    ) ?? seams[0];

  const [duration, setDuration] = useState<number>(
    activeSeam?.from.transitionOut?.duration ?? 0.6
  );

  if (!activeSeam) {
    return (
      <div className="p-3.5">
        <div className="rounded-xl bg-[#14141C] border border-white/15 p-4 text-center space-y-1.5">
          <div className="text-xs font-semibold text-white">
            No Clip Seams Yet
          </div>
          <p className="text-[11px] text-white/70 leading-relaxed">
            Add 2 or more clips next to each other (or split a clip) to apply transitions between cuts.
          </p>
        </div>
      </div>
    );
  }

  const currentId = activeSeam.from.transitionOut?.id;

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-3 pt-2 pb-1 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex items-center gap-1.5">
          <span className="text-[10px] text-white/70 shrink-0">Cut Join:</span>
          <span className="text-xs font-semibold text-white truncate">
            {activeSeam.from.name} → {activeSeam.to.name}
          </span>
        </div>
      </div>
      <TransitionCatalogBody
        selectedId={currentId}
        duration={duration}
        fromThumbUrl={fromThumbUrl}
        toThumbUrl={toThumbUrl}
        onSelectTransition={(tr) => {
          if (!tr) {
            onApplyTransition(activeSeam.from.id, undefined, true);
            return;
          }
          onApplyTransition(activeSeam.from.id, tr, true);
          onPreviewSeam(activeSeam.seamTime, tr.duration);
        }}
        onChangeDuration={(next, commit) => {
          setDuration(next);
          if (currentId) {
            onApplyTransition(
              activeSeam.from.id,
              {id: currentId, duration: next},
              commit
            );
            if (commit) onPreviewSeam(activeSeam.seamTime, next);
          }
        }}
        onApplyToAll={onApplyToAll}
        onRemove={() => onApplyTransition(activeSeam.from.id, undefined, true)}
        onConfirm={onDone}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. INTERACTIVE RESIZE / CROP & AI EXPAND BOTTOM SHEET                      */
/* -------------------------------------------------------------------------- */
const RESIZE_ASPECT_BUTTONS: {id: CropAspectPreset; label: string; ratio: number | null}[] = [
  {id: 'free', label: 'Custom', ratio: null},
  {id: '9:16', label: '9:16', ratio: 9 / 16},
  {id: '16:9', label: '16:9', ratio: 16 / 9},
  {id: '1:1', label: '1:1', ratio: 1},
  {id: '4:3', label: '4:3', ratio: 4 / 3},
];

export function ResizeCropSheet({
  clip,
  canvasAspectRatio,
  onUpdateClip,
  onCancel,
  onConfirm,
}: {
  clip: TimelineClip;
  canvasAspectRatio: AspectRatio;
  onUpdateClip: (
    clipId: string,
    updater: (clip: TimelineClip) => TimelineClip,
    commit?: boolean
  ) => void;
  onCancel: (originalCrop: ClipCrop | undefined, originalExpanded: boolean | undefined) => void;
  onConfirm: () => void;
}) {
  const [tab, setTab] = useState<'crop' | 'ai-expand'>('crop');
  const initialSnapshotRef = useRef<{
    crop: ClipCrop | undefined;
    aiExpanded: boolean | undefined;
  }>({
    crop: clip.crop ? {...clip.crop} : undefined,
    aiExpanded: clip.aiExpanded,
  });

  const currentCrop = clip.crop ?? DEFAULT_CROP;
  const rotateDeg = Math.max(-20, Math.min(20, currentCrop.straighten ?? 0));

  const applyPreset = (preset: CropAspectPreset, targetRatio: number | null) => {
    if (!targetRatio) {
      onUpdateClip(
        clip.id,
        (c) => ({
          ...c,
          crop: {
            ...(c.crop ?? DEFAULT_CROP),
            aspectPreset: 'free',
          },
        }),
        true
      );
      return;
    }

    const canvasDims = getCanvasDimensions(canvasAspectRatio, '1080p');
    const canvasRatio = canvasDims.width / Math.max(1, canvasDims.height);
    const boxRatio = targetRatio / canvasRatio;

    let w = 0.88;
    let h = w / boxRatio;
    if (h > 0.88) {
      h = 0.88;
      w = h * boxRatio;
    }
    const x = Math.max(0, (1 - w) / 2);
    const y = Math.max(0, (1 - h) / 2);

    onUpdateClip(
      clip.id,
      (c) => ({
        ...c,
        crop: {
          ...(c.crop ?? DEFAULT_CROP),
          x: Math.round(x * 1000) / 1000,
          y: Math.round(y * 1000) / 1000,
          width: Math.round(w * 1000) / 1000,
          height: Math.round(h * 1000) / 1000,
          aspectPreset: preset,
        },
      }),
      true
    );
  };

  return (
    <section
      aria-label="Resize and crop"
      className="fixed inset-x-0 bottom-0 z-45 rounded-t-2xl bg-[#09090D] border-t border-white/15 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)]"
    >
      {/* Header: × | Crop / AI expand | ✓ */}
      <div className="h-11 px-3 border-b border-white/15 bg-[#0D0D12] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() =>
            onCancel(
              initialSnapshotRef.current.crop,
              initialSnapshotRef.current.aiExpanded
            )
          }
          aria-label="Cancel crop"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-[#181822] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-4">
          {(
            [
              {id: 'crop', label: 'Crop'},
              {id: 'ai-expand', label: 'AI expand'},
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative h-11 px-1 text-xs font-semibold cursor-pointer ${
                  active ? 'text-white' : 'text-white/60 hover:text-white'
                }`}
              >
                <span>{t.label}</span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full voomcut-gradient" />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onConfirm}
          aria-label="Apply crop"
          className="w-8 h-8 rounded-lg voomcut-gradient text-white flex items-center justify-center shadow-sm cursor-pointer active:scale-95"
        >
          <Check className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>

      {tab === 'crop' ? (
        <div className="px-3.5 py-3 space-y-3">
          {/* Rotate (-20° to +20°) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-white">Rotate</span>
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular text-[#FF85C0]">
                  {rotateDeg > 0 ? `+${rotateDeg}°` : `${rotateDeg}°`}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        transform: {
                          ...c.transform,
                          rotation: ((c.transform.rotation + 90 + 540) % 360) - 180,
                        },
                      }),
                      true
                    )
                  }
                  title="Rotate 90°"
                  className="h-6 px-2 rounded-md bg-[#14141C] border border-white/15 text-[10px] text-white hover:border-[#FF2E93] flex items-center gap-1 cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>90°</span>
                </button>
              </div>
            </div>
            <input
              type="range"
              min={-20}
              max={20}
              step={1}
              value={rotateDeg}
              aria-label="Rotate angle"
              onChange={(e) => {
                const deg = Number(e.target.value);
                onUpdateClip(
                  clip.id,
                  (c) => ({
                    ...c,
                    crop: {...(c.crop ?? DEFAULT_CROP), straighten: deg},
                  }),
                  false
                );
              }}
              onPointerUp={() => onUpdateClip(clip.id, (c) => c, true)}
              className="voomcut-slider w-full"
            />
          </div>

          {/* Aspect Presets + Reset */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {RESIZE_ASPECT_BUTTONS.map((opt) => {
              const active = (currentCrop.aspectPreset ?? 'free') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyPreset(opt.id, opt.ratio)}
                  className={`h-8 px-3 rounded-xl border text-[11px] font-semibold whitespace-nowrap cursor-pointer shrink-0 transition-colors ${
                    active
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() =>
                onUpdateClip(
                  clip.id,
                  (c) => ({...c, crop: {...DEFAULT_CROP}}),
                  true
                )
              }
              className="ml-auto h-8 px-3 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[11px] font-medium text-[#FF85C0] flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="px-3.5 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-white">
                AI Expand Outpainting
              </div>
              <p className="text-[10.5px] text-white/70">
                Seamlessly extend frame edges cleanly to fit vertical or widescreen frames.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateClip(
                  clip.id,
                  (c) => ({...c, aiExpanded: !c.aiExpanded}),
                  true
                )
              }
              className={`h-8 px-3.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 ${
                clip.aiExpanded
                  ? 'voomcut-gradient text-white shadow-sm'
                  : 'bg-[#14141C] border border-white/15 text-white'
              }`}
            >
              {clip.aiExpanded ? 'Expanded ON' : 'AI Expand'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

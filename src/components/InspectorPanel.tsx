import {useState} from 'react';
import {
  AudioLines,
  ArrowLeftRight,
  Blend,
  ChevronLeft,
  ChevronRight,
  Crop,
  Crosshair,
  Eye,
  FlipHorizontal,
  FlipVertical,
  Frame,
  Gauge,
  KeyRound,
  Loader2,
  Lock,
  Maximize2,
  Move,
  Pipette,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Shapes,
  Sliders,
  Snowflake,
  Sparkles,
  SplitSquareHorizontal,
  SunMedium,
  Trash2,
  TrendingUp,
  Type,
  UserMinus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  type BeatAutoCutPreset,
  type BlendMode,
  type CanvasFrameSettings,
  type CaptionPreset,
  type ClipAdjustments,
  type ClipChromaKey,
  type ClipCrop,
  type ClipFilterState,
  type ClipMask,
  type ClipTransform,
  type ClipVideoEffects,
  type CropAspectPreset,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_CANVAS_FRAME,
  DEFAULT_CHROMA_KEY,
  DEFAULT_CROP,
  DEFAULT_EQ_BANDS,
  DEFAULT_HSL_MIXER,
  DEFAULT_MASK,
  DEFAULT_TRACK_AUDIO,
  DEFAULT_TRANSFORM,
  DEFAULT_VIDEO_EFFECTS,
  type EasingType,
  EQ_BAND_LABELS,
  HSL_CHANNELS,
  type HslChannelId,
  type KeyframeChannel,
  type MaskShapeType,
  type SpeedCurvePoint,
  type TimelineClip,
  type TrackAudioSettings,
  type TrackId,
} from '../types/editor';
import {VOICE_PRESETS} from '../utils/audioEngine';
import {interpolateClipProperties} from '../utils/canvasRenderer';
import {
  clampLocalOffset,
  getKeyframeAtTime,
  hasAnyChannelKeyframe,
  keyframeHasChannel,
  KEYFRAME_MOTION_PRESETS,
  retimeClipKeyframe,
  toggleChannelKeyframe,
  TRANSFORM_KEYFRAME_CHANNELS,
  upsertChannelKeyframeValues,
} from '../utils/keyframes';
import {FONT_FAMILIES, TEXT_COLOR_SWATCHES} from '../utils/templates';
import {
  formatTimecode,
  generateId,
  SPEED_RAMP_PRESETS,
} from '../utils/timecode';
import {
  EASING_CURVES,
  type EasingCategory,
  evaluateEasing,
  findClipTransitionSeam,
  getDefaultBezierHandles,
} from '../utils/transitions';

export type InspectorTab =
  | 'transform'
  | 'adjust'
  | 'fx'
  | 'frame'
  | 'speed'
  | 'text'
  | 'shape'
  | 'keyframes';

interface InspectorPanelProps {
  clip: TimelineClip | null;
  playhead: number;
  activeTab: InspectorTab;
  canvasFrame: CanvasFrameSettings;
  compareMode: boolean;
  cropModeClipId: string | null;
  eyedropperActive: boolean;
  trackSettings?: Partial<Record<TrackId, TrackAudioSettings>>;
  onUpdateTrackAudio?: (
    track: TrackId,
    patch: Partial<TrackAudioSettings>
  ) => void;
  onTabChange: (tab: InspectorTab) => void;
  onUpdateClip: (
    clipId: string,
    updater: (clip: TimelineClip) => TimelineClip,
    commit?: boolean
  ) => void;
  onUpdateCanvasFrame: (
    updater: (prev: CanvasFrameSettings) => CanvasFrameSettings,
    commit?: boolean
  ) => void;
  onToggleCompare: () => void;
  onToggleCropMode: (clipId: string | null) => void;
  onToggleEyedropper: () => void;
  onFreezeFrame: () => void;
  onExtractAudio?: (clipId: string) => void;
  onRunAiCutout?: (clipId: string, threshold?: number, softness?: number) => Promise<void>;
  onTrackMotion?: (clipId: string) => Promise<void>;
  onBeatAutoCut?: (clipId: string, preset?: BeatAutoCutPreset) => void | Promise<void>;
  onScrub: (time: number) => void;
  allClips?: TimelineClip[];
  onOpenTransitions?: () => void;
  onOpenGraphEditor?: () => void;
  onApplyAdjustToAll?: (
    adjustments: ClipAdjustments,
    filterPreset?: ClipFilterState
  ) => void;
  onAddFilterTrackBar?: () => void;
  hideTabs?: boolean;
}

interface KeyframeDiamondButtonProps {
  active: boolean;
  hasAny: boolean;
  onClick: () => void;
  title?: string;
}

function KeyframeDiamondButton({
  active,
  hasAny,
  onClick,
  title = 'Toggle keyframe at playhead',
}: KeyframeDiamondButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`w-5 h-5 rounded flex items-center justify-center cursor-pointer transition-all shrink-0 ${
        active
          ? 'bg-[#FF2E93]/25 ring-1 ring-[#FF2E93] shadow-[0_0_8px_rgba(255,46,147,0.45)]'
          : hasAny
            ? 'hover:bg-[#FF2E93]/20 text-[#FF5CAA]'
            : 'hover:bg-white/10 text-white/50 hover:text-white'
      }`}
    >
      <span
        className={`block w-2 h-2 rotate-45 transition-colors ${
          active
            ? 'voomcut-gradient'
            : hasAny
              ? 'border border-[#FF2E93] bg-[#FF2E93]/35'
              : 'border border-current'
        }`}
      />
    </button>
  );
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  displayValue?: string;
  onChange: (val: number, commit: boolean) => void;
  keyframeSlot?: React.ReactNode;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  displayValue,
  onChange,
  keyframeSlot,
}: SliderRowProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {keyframeSlot}
          <span className="text-white/80 font-medium truncate">{label}</span>
        </div>
        <span className="font-mono-tabular text-[#FF85C0] font-semibold shrink-0">
          {displayValue ?? `${value}${unit}`}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value), false)}
        onPointerUp={(e) => onChange(Number((e.target as HTMLInputElement).value), true)}
        onKeyUp={(e) => onChange(Number((e.target as HTMLInputElement).value), true)}
        className="voomcut-slider w-full"
      />
    </div>
  );
}

const DEFAULT_CURVE_POINTS: SpeedCurvePoint[] = [
  {x: 0, y: 1},
  {x: 0.25, y: 1},
  {x: 0.5, y: 1},
  {x: 0.75, y: 1},
  {x: 1, y: 1},
];

const CURVE_PRESETS: {label: string; points: SpeedCurvePoint[]}[] = [
  {
    label: 'Smooth',
    points: [
      {x: 0, y: 1},
      {x: 0.25, y: 1},
      {x: 0.5, y: 1},
      {x: 0.75, y: 1},
      {x: 1, y: 1},
    ],
  },
  {
    label: 'Hero',
    points: [
      {x: 0, y: 2.2},
      {x: 0.28, y: 0.5},
      {x: 0.55, y: 0.4},
      {x: 0.78, y: 0.85},
      {x: 1, y: 2.3},
    ],
  },
  {
    label: 'Jump Cut',
    points: [
      {x: 0, y: 0.7},
      {x: 0.25, y: 2.6},
      {x: 0.5, y: 0.6},
      {x: 0.75, y: 2.6},
      {x: 1, y: 0.75},
    ],
  },
  {
    label: 'Flash',
    points: [
      {x: 0, y: 0.8},
      {x: 0.3, y: 2.8},
      {x: 0.5, y: 1.0},
      {x: 0.72, y: 2.8},
      {x: 1, y: 0.8},
    ],
  },
];

function speedToY(speed: number, height: number): number {
  const clamped = Math.max(0.25, Math.min(4, speed));
  const norm = (clamped - 0.25) / 3.75;
  return height - 10 - norm * (height - 20);
}

function yToSpeed(py: number, height: number): number {
  const norm = Math.max(0, Math.min(1, (height - 10 - py) / Math.max(1, height - 20)));
  return Math.round((0.25 + norm * 3.75) * 20) / 20;
}

function SpeedCurveEditor({
  points,
  onChange,
}: {
  points?: SpeedCurvePoint[];
  onChange: (nextPoints: SpeedCurvePoint[] | undefined, commit: boolean) => void;
}) {
  const activePts =
    points && points.length >= 2 ? points : DEFAULT_CURVE_POINTS;
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const svgW = 240;
  const svgH = 110;

  const updatePointAt = (
    idx: number,
    clientX: number,
    clientY: number,
    svgEl: SVGSVGElement,
    commit: boolean
  ) => {
    const rect = svgEl.getBoundingClientRect();
    const relX = Math.max(0, Math.min(svgW, ((clientX - rect.left) / rect.width) * svgW));
    const relY = Math.max(0, Math.min(svgH, ((clientY - rect.top) / rect.height) * svgH));

    const prevX = idx === 0 ? 0 : activePts[idx - 1].x + 0.06;
    const nextX = idx === activePts.length - 1 ? 1 : activePts[idx + 1].x - 0.06;
    const clampedX =
      idx === 0
        ? 0
        : idx === activePts.length - 1
          ? 1
          : Math.max(prevX, Math.min(nextX, relX / svgW));
    const nextSpeed = yToSpeed(relY, svgH);

    const updated = activePts.map((pt, i) =>
      i === idx
        ? {x: Math.round(clampedX * 100) / 100, y: nextSpeed}
        : pt
    );
    onChange(updated, commit);
  };

  // Sample smooth Hermite polyline path for SVG visualization
  const pathCommands: string[] = [];
  const sampleSteps = 32;
  for (let s = 0; s <= sampleSteps; s++) {
    const t = s / sampleSteps;
    let speed = activePts[0].y;
    for (let i = 0; i < activePts.length - 1; i++) {
      const a = activePts[i];
      const b = activePts[i + 1];
      if (t >= a.x && t <= b.x) {
        const u = (t - a.x) / Math.max(0.0001, b.x - a.x);
        const smooth = u * u * (3 - 2 * u);
        speed = a.y + (b.y - a.y) * smooth;
        break;
      }
    }
    const px = t * svgW;
    const py = speedToY(speed, svgH);
    pathCommands.push(`${s === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
  }

  return (
    <div className="rounded-xl bg-[#14141C] border border-white/15 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-white">
          Custom Bezier Curve
        </span>
        <button
          type="button"
          onClick={() => onChange(undefined, true)}
          className="text-[10px] text-white/60 hover:text-white cursor-pointer"
        >
          Reset Curve
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1">
        {CURVE_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => onChange(preset.points, true)}
            className="h-6 rounded-md bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-[10px] text-white/75 hover:text-white cursor-pointer"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-[110px] rounded-lg bg-[#09090D] border border-white/15 touch-none select-none"
        onPointerMove={(e) => {
          if (draggingIdx === null) return;
          updatePointAt(draggingIdx, e.clientX, e.clientY, e.currentTarget, false);
        }}
        onPointerUp={(e) => {
          if (draggingIdx === null) return;
          updatePointAt(draggingIdx, e.clientX, e.clientY, e.currentTarget, true);
          setDraggingIdx(null);
        }}
        onPointerCancel={() => setDraggingIdx(null)}
      >
        <defs>
          <linearGradient id="voomcutCurveGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FF85C0" />
            <stop offset="100%" stopColor="#FF2E93" />
          </linearGradient>
        </defs>
        {/* 1.0x reference line */}
        <line
          x1={0}
          y1={speedToY(1, svgH)}
          x2={svgW}
          y2={speedToY(1, svgH)}
          stroke="rgba(255,255,255,0.22)"
          strokeDasharray="4 4"
          strokeWidth={1}
        />
        <line
          x1={0}
          y1={speedToY(2, svgH)}
          x2={svgW}
          y2={speedToY(2, svgH)}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={1}
        />
        <path
          d={pathCommands.join(' ')}
          fill="none"
          stroke="url(#voomcutCurveGrad)"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        {activePts.map((pt, idx) => {
          const cx = pt.x * svgW;
          const cy = speedToY(pt.y, svgH);
          const active = draggingIdx === idx;
          return (
            <g
              key={idx}
              className="cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => {
                e.stopPropagation();
                (e.currentTarget.ownerSVGElement as SVGSVGElement)?.setPointerCapture(
                  e.pointerId
                );
                setDraggingIdx(idx);
              }}
            >
              <circle
                cx={cx}
                cy={cy}
                r={active ? 7 : 5.5}
                fill={active ? '#FF1E8A' : '#FF5CAA'}
                stroke="#FFFFFF"
                strokeWidth={1.5}
              />
            </g>
          );
        })}
      </svg>

      <div className="flex items-center justify-between text-[10px] font-mono-tabular text-white/55">
        <span>0.25x</span>
        <span>1.0x Midline</span>
        <span>4.0x</span>
      </div>
    </div>
  );
}

const CROP_PRESETS: {id: CropAspectPreset; label: string; ratio: number | null}[] = [
  {id: 'free', label: 'Free', ratio: null},
  {id: '1:1', label: '1:1', ratio: 1},
  {id: '4:5', label: '4:5', ratio: 4 / 5},
  {id: '9:16', label: '9:16', ratio: 9 / 16},
  {id: '16:9', label: '16:9', ratio: 16 / 9},
  {id: '3:4', label: '3:4', ratio: 3 / 4},
  {id: '4:3', label: '4:3', ratio: 4 / 3},
];

const BLEND_MODES: {id: BlendMode; label: string}[] = [
  {id: 'normal', label: 'Normal'},
  {id: 'screen', label: 'Screen'},
  {id: 'multiply', label: 'Multiply'},
  {id: 'overlay', label: 'Overlay'},
  {id: 'lighten', label: 'Lighten'},
  {id: 'darken', label: 'Darken'},
  {id: 'color-dodge', label: 'Color Dodge'},
  {id: 'difference', label: 'Difference'},
  {id: 'soft-light', label: 'Soft Light'},
];

const MASK_SHAPES: {id: MaskShapeType; label: string}[] = [
  {id: 'none', label: 'None'},
  {id: 'circle', label: 'Circle'},
  {id: 'rectangle', label: 'Rect'},
  {id: 'split-h', label: 'Split H'},
  {id: 'split-v', label: 'Split V'},
  {id: 'heart', label: 'Heart'},
  {id: 'star', label: 'Star'},
];

const FRAME_COLORS = [
  '#000000',
  '#FFFFFF',
  '#14141C',
  '#FF5CAA',
  '#FF2E93',
  '#FFE4F1',
];

export function InspectorPanel({
  clip,
  playhead,
  activeTab,
  canvasFrame,
  compareMode,
  cropModeClipId,
  eyedropperActive,
  trackSettings,
  onUpdateTrackAudio,
  onTabChange,
  onUpdateClip,
  onUpdateCanvasFrame,
  onToggleCompare,
  onToggleCropMode,
  onToggleEyedropper,
  onFreezeFrame,
  onExtractAudio,
  onRunAiCutout,
  onTrackMotion,
  onBeatAutoCut,
  onScrub,
  allClips,
  onOpenTransitions,
  onOpenGraphEditor,
  onApplyAdjustToAll,
  onAddFilterTrackBar,
  hideTabs = false,
}: InspectorPanelProps) {
  const [selectedHslChannel, setSelectedHslChannel] = useState<HslChannelId>('orange');
  const [adjustSection, setAdjustSection] = useState<'basic' | 'tone' | 'hsl'>('basic');
  const [fxSection, setFxSection] = useState<'mask' | 'chroma' | 'video' | 'cutout'>('video');
  const [defaultEasing, setDefaultEasing] = useState<EasingType>('ease-in-out');
  const [easingCategory, setEasingCategory] = useState<'All' | EasingCategory>('All');
  const [autoKeyEnabled, setAutoKeyEnabled] = useState(true);
  const [selectedKfId, setSelectedKfId] = useState<string | null>(null);
  const [cutoutBusy, setCutoutBusy] = useState(false);
  const [trackingBusy, setTrackingBusy] = useState(false);

  if (!clip && activeTab !== 'frame') {
    return (
      <div className="h-full bg-[#09090D] flex flex-col">
        {!hideTabs && (
          <div className="p-2 border-b border-white/15 flex items-center gap-1 bg-[#0D0D12] shrink-0">
            <button
              type="button"
              onClick={() => onTabChange('frame')}
              className="flex-1 h-9 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <Frame className="w-3.5 h-3.5 text-[#FF2E93]" />
              <span>Canvas Frame</span>
            </button>
          </div>
        )}
        <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-2">
          <div className="w-11 h-11 rounded-xl bg-[#14141C] border border-white/15 flex items-center justify-center text-[#FF2E93]">
            <Sliders className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-white">No Clip Selected</h3>
          <p className="text-xs text-white/60 max-w-[220px]">
            Tap any clip on the timeline or canvas to adjust transform, color grading, chroma key, masks, or keyframes.
          </p>
        </div>
      </div>
    );
  }

  const localOffset = clip ? clampLocalOffset(clip, playhead) : 0;
  const isPlayheadInsideClip = clip
    ? playhead >= clip.startTime - 0.02 && playhead <= clip.startTime + clip.duration + 0.02
    : false;
  const keyframeAtPlayhead = clip
    ? getKeyframeAtTime(clip.keyframes, localOffset)
    : undefined;
  const interp = clip ? interpolateClipProperties(clip, playhead) : null;

  const hasChannelAtPlayhead = (channel: KeyframeChannel) =>
    Boolean(clip && getKeyframeAtTime(clip.keyframes, localOffset, channel));

  const hasChannelAny = (channel: KeyframeChannel) =>
    Boolean(clip && hasAnyChannelKeyframe(clip.keyframes, channel));

  const toggleChannelAtPlayhead = (channel: KeyframeChannel) => {
    if (!clip) return;
    onUpdateClip(
      clip.id,
      (c) => ({
        ...c,
        keyframes: toggleChannelKeyframe(c, playhead, channel, defaultEasing),
      }),
      true
    );
  };

  const updateTransform = (patch: Partial<ClipTransform>, commit = false) => {
    if (!clip) return;
    onUpdateClip(
      clip.id,
      (c) => {
        const nextTransform = {...c.transform, ...patch};
        const touchedChannels: KeyframeChannel[] = [];
        if (patch.x !== undefined || patch.y !== undefined) {
          touchedChannels.push('position');
        }
        if (patch.scale !== undefined) {
          touchedChannels.push('scale');
        }
        if (patch.rotation !== undefined) {
          touchedChannels.push('rotation');
        }
        if (patch.opacity !== undefined) {
          touchedChannels.push('opacity');
        }
        const shouldAutoKey =
          touchedChannels.length > 0 &&
          isPlayheadInsideClip &&
          (touchedChannels.some((ch) => hasAnyChannelKeyframe(c.keyframes, ch)) ||
            (c.keyframes.length > 0 && autoKeyEnabled));
        return {
          ...c,
          transform: nextTransform,
          keyframes: shouldAutoKey
            ? upsertChannelKeyframeValues(
                c,
                playhead,
                touchedChannels,
                {
                  scale: patch.scale,
                  x: patch.x,
                  y: patch.y,
                  rotation: patch.rotation,
                  opacity: patch.opacity,
                },
                defaultEasing
              )
            : c.keyframes,
        };
      },
      commit
    );
  };

  const updateAdjustment = (patch: Partial<ClipAdjustments>, commit = false) => {
    if (!clip) return;
    onUpdateClip(
      clip.id,
      (c) => {
        const nextAdj = {...c.adjustments, ...patch};
        const shouldAutoKey =
          patch.blur !== undefined &&
          isPlayheadInsideClip &&
          (hasAnyChannelKeyframe(c.keyframes, 'blur') ||
            (c.keyframes.length > 0 && autoKeyEnabled));
        return {
          ...c,
          adjustments: nextAdj,
          keyframes: shouldAutoKey
            ? upsertChannelKeyframeValues(
                c,
                playhead,
                ['blur'],
                {blur: patch.blur},
                defaultEasing
              )
            : c.keyframes,
        };
      },
      commit
    );
  };

  const updateFilterIntensity = (intensity: number, commit = false) => {
    if (!clip) return;
    onUpdateClip(
      clip.id,
      (c) => {
        const nextFilter = {
          id: c.filterPreset?.id ?? 'none',
          intensity,
        };
        const shouldAutoKey =
          isPlayheadInsideClip &&
          (hasAnyChannelKeyframe(c.keyframes, 'filter') ||
            (c.keyframes.length > 0 && autoKeyEnabled));
        return {
          ...c,
          filterPreset: nextFilter,
          keyframes: shouldAutoKey
            ? upsertChannelKeyframeValues(
                c,
                playhead,
                ['filter'],
                {filterIntensity: intensity},
                defaultEasing
              )
            : c.keyframes,
        };
      },
      commit
    );
  };

  const updateHslChannel = (
    channel: HslChannelId,
    field: 'h' | 's' | 'l',
    value: number,
    commit = false
  ) => {
    if (!clip) return;
    onUpdateClip(
      clip.id,
      (c) => {
        const currentHsl = c.adjustments.hsl ?? structuredClone(DEFAULT_HSL_MIXER);
        return {
          ...c,
          adjustments: {
            ...c.adjustments,
            hsl: {
              ...currentHsl,
              [channel]: {
                ...currentHsl[channel],
                [field]: value,
              },
            },
          },
        };
      },
      commit
    );
  };

  const updateCrop = (patch: Partial<ClipCrop>, commit = false) => {
    if (!clip) return;
    onUpdateClip(
      clip.id,
      (c) => ({
        ...c,
        crop: {...(c.crop ?? DEFAULT_CROP), ...patch},
      }),
      commit
    );
  };

  const updateMask = (patch: Partial<ClipMask>, commit = false) => {
    if (!clip) return;
    onUpdateClip(
      clip.id,
      (c) => ({
        ...c,
        mask: {...(c.mask ?? DEFAULT_MASK), ...patch},
      }),
      commit
    );
  };

  const updateChromaKey = (patch: Partial<ClipChromaKey>, commit = false) => {
    if (!clip) return;
    onUpdateClip(
      clip.id,
      (c) => ({
        ...c,
        chromaKey: {...(c.chromaKey ?? DEFAULT_CHROMA_KEY), ...patch},
      }),
      commit
    );
  };

  const updateVideoEffects = (patch: Partial<ClipVideoEffects>, commit = false) => {
    if (!clip) return;
    onUpdateClip(
      clip.id,
      (c) => ({
        ...c,
        videoEffects: {...(c.videoEffects ?? DEFAULT_VIDEO_EFFECTS), ...patch},
      }),
      commit
    );
  };

  const handleSpeedChange = (nextSpeed: number, commit = false) => {
    if (!clip) return;
    onUpdateClip(
      clip.id,
      (c) => {
        if (c.type === 'video' || c.type === 'audio') {
          const baseSourceSpan = c.duration * c.speed;
          const nextDuration = Math.max(
            0.25,
            Math.round((baseSourceSpan / nextSpeed) * 100) / 100
          );
          return {...c, speed: nextSpeed, duration: nextDuration};
        }
        return {...c, speed: nextSpeed};
      },
      commit
    );
  };

  const handleAddKeyframe = () => {
    if (!clip) return;
    onUpdateClip(
      clip.id,
      (c) => ({
        ...c,
        keyframes: upsertChannelKeyframeValues(
          c,
          playhead,
          [...TRANSFORM_KEYFRAME_CHANNELS],
          {},
          defaultEasing
        ),
      }),
      true
    );
  };

  const tabs: {id: InspectorTab; label: string; icon: typeof Sliders}[] =
    clip?.type === 'text'
      ? [
          {id: 'text', label: 'Text', icon: Type},
          {id: 'transform', label: 'Transform', icon: Sliders},
          {id: 'fx', label: 'Mask', icon: Sparkles},
          {id: 'frame', label: 'Frame', icon: Frame},
          {id: 'keyframes', label: 'Keys', icon: KeyRound},
        ]
      : clip?.type === 'shape'
        ? [
            {id: 'shape', label: 'Shape', icon: Shapes},
            {id: 'transform', label: 'Transform', icon: Sliders},
            {id: 'fx', label: 'Mask', icon: Sparkles},
            {id: 'frame', label: 'Frame', icon: Frame},
            {id: 'keyframes', label: 'Keys', icon: KeyRound},
          ]
        : clip?.type === 'filter'
          ? [
              {id: 'adjust', label: 'Color', icon: SunMedium},
              {id: 'keyframes', label: 'Keys', icon: KeyRound},
            ]
          : [
              {id: 'transform', label: 'Move', icon: Sliders},
              {id: 'adjust', label: 'Color', icon: SunMedium},
              {id: 'fx', label: 'FX/Key', icon: Sparkles},
              {id: 'frame', label: 'Frame', icon: Frame},
              {id: 'speed', label: 'Speed', icon: Gauge},
              {id: 'keyframes', label: 'Keys', icon: KeyRound},
            ];

  const effectiveTab = tabs.some((t) => t.id === activeTab)
    ? activeTab
    : tabs[0].id;

  const hslValues = (clip?.adjustments.hsl ?? DEFAULT_HSL_MIXER)[selectedHslChannel];
  const currentCrop = clip?.crop ?? DEFAULT_CROP;
  const currentMask = clip?.mask ?? DEFAULT_MASK;
  const currentChroma = clip?.chromaKey ?? DEFAULT_CHROMA_KEY;
  const currentFx = clip?.videoEffects ?? DEFAULT_VIDEO_EFFECTS;
  const isCropActive = Boolean(clip && cropModeClipId === clip.id);

  const displayTransform = interp?.transform ?? clip?.transform ?? DEFAULT_TRANSFORM;
  const displayBlur = interp?.blur ?? clip?.adjustments.blur ?? 0;
  const displayFilterInt =
    interp?.filterIntensity ?? clip?.filterPreset?.intensity ?? 100;
  const transitionSeam = clip
    ? findClipTransitionSeam(allClips ?? [clip], clip.id, playhead)
    : null;
  const isCrossFadeActive =
    transitionSeam?.from.transitionOut?.id === 'cross-dissolve';
  const crossFadeDuration = transitionSeam?.from.transitionOut?.duration ?? 0.6;

  const renderCrossFadeCard = () => {
    if (!clip || clip.type === 'audio' || clip.type === 'text' || clip.type === 'shape') {
      return null;
    }
    return (
      <div className="pt-3 border-t border-white/15 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-white flex items-center gap-1.5">
            <Blend className="w-3.5 h-3.5 text-[#FF2E93]" />
            <span>Cross-Fade Transition</span>
          </span>
          <span
            title="Keyboard shortcut: T"
            className="px-1.5 py-0.5 rounded bg-[#14141C] border border-white/15 text-[9.5px] font-mono-tabular text-white/75"
          >
            Shortcut: T
          </span>
        </div>

        {transitionSeam ? (
          <div className="rounded-xl bg-[#14141C] border border-white/15 p-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] text-white/60 block">
                  Between Adjacent Clips
                </span>
                <span className="text-[11px] font-medium text-white truncate block">
                  {transitionSeam.from.name} → {transitionSeam.to.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (isCrossFadeActive) {
                    onUpdateClip(
                      transitionSeam.from.id,
                      (c) => ({...c, transitionOut: undefined}),
                      true
                    );
                  } else {
                    onUpdateClip(
                      transitionSeam.from.id,
                      (c) => ({
                        ...c,
                        transitionOut: {
                          id: 'cross-dissolve',
                          duration: crossFadeDuration,
                        },
                      }),
                      true
                    );
                    onScrub(Math.max(0, transitionSeam.seamTime - 0.15));
                  }
                }}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                  isCrossFadeActive
                    ? 'voomcut-gradient text-white shadow-sm'
                    : 'bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-white'
                }`}
              >
                {isCrossFadeActive ? 'Cross-Fade On' : 'Apply Cross-Fade'}
              </button>
            </div>

            {transitionSeam.from.transitionOut && (
              <>
                <div className="grid grid-cols-4 gap-1">
                  {[0.3, 0.6, 1.0, 1.5].map((dur) => (
                    <button
                      key={dur}
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          transitionSeam.from.id,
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
                      className={`h-7 rounded-lg text-[10.5px] font-mono-tabular border cursor-pointer ${
                        isCrossFadeActive && Math.abs(crossFadeDuration - dur) < 0.05
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                          : 'bg-[#09090D] border-white/15 text-white/70 hover:text-white'
                      }`}
                    >
                      {dur.toFixed(1)}s
                    </button>
                  ))}
                </div>

                <SliderRow
                  label="Duration"
                  value={Math.round(crossFadeDuration * 10) / 10}
                  min={0.1}
                  max={2.0}
                  step={0.1}
                  unit="s"
                  onChange={(v, commit) =>
                    onUpdateClip(
                      transitionSeam.from.id,
                      (c) => ({
                        ...c,
                        transitionOut: {
                          id: 'cross-dissolve',
                          duration: v,
                        },
                      }),
                      commit
                    )
                  }
                />
              </>
            )}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() =>
                  onScrub(Math.max(0, transitionSeam.seamTime - 0.15))
                }
                className="h-7 px-2.5 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-[10.5px] font-medium text-white cursor-pointer"
              >
                Preview Cut
              </button>
              <div className="flex items-center gap-1.5">
                {transitionSeam.from.transitionOut && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        transitionSeam.from.id,
                        (c) => ({...c, transitionOut: undefined}),
                        true
                      )
                    }
                    className="h-7 px-2 rounded-lg text-[10.5px] text-[#FF85C0] hover:bg-[#FF2E93]/20 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
                {onOpenTransitions && (
                  <button
                    type="button"
                    onClick={onOpenTransitions}
                    className="h-7 px-2.5 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-[10.5px] font-semibold text-[#FF85C0] cursor-pointer"
                  >
                    More FX
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-white/60 leading-relaxed rounded-xl bg-[#14141C] border border-white/15 px-2.5 py-2">
            Place two video clips next to each other (or split a clip with Ctrl+B) to apply Cross-Fade (T).
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-[#09090D] overflow-hidden">
      {!hideTabs && (
        <div className="p-1.5 border-b border-white/15 flex items-center gap-0.5 bg-[#0D0D12] shrink-0 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = effectiveTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`flex-1 min-w-[44px] h-9 px-1 rounded-lg text-[10px] font-medium flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#FF2E93]/20 text-white border border-[#FF2E93]/60 font-semibold'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#FF5CAA]' : ''}`} />
                <span className="truncate leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {clip?.locked && effectiveTab !== 'frame' && (
        <div className="px-3 py-2 bg-[#FF2E93]/15 border-b border-[#FF2E93]/40 flex items-center gap-2 text-[11px] text-white shrink-0">
          <Lock className="w-3.5 h-3.5 shrink-0 text-[#FF5CAA]" />
          <span>Layer is locked. Unlock in Layers to drag on canvas.</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto voomcut-scroll p-4 space-y-4">
        {/* TRANSFORM & CROP TAB */}
        {effectiveTab === 'transform' && clip && (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">Transform</span>
              <div className="flex items-center gap-2">
                {!hideTabs && (
                  <button
                    type="button"
                    onClick={() => onTabChange('keyframes')}
                    title="Open keyframe animation controls"
                    className="px-2 py-0.5 rounded-md bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[10px] font-semibold text-[#FF85C0] flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-2.5 h-2.5" />
                    <span>
                      Keys{clip.keyframes.length > 0 ? ` (${clip.keyframes.length})` : ''}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const nextRot = ((clip.transform.rotation + 90 + 180) % 360) - 180;
                    updateTransform({rotation: nextRot}, true);
                  }}
                  title="Rotate 90°"
                  className="text-xs text-white/70 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateTransform({...DEFAULT_TRANSFORM}, true)}
                  className="text-xs text-white/60 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <SliderRow
              label="Scale"
              value={Math.round(displayTransform.scale * 100)}
              min={10}
              max={300}
              unit="%"
              keyframeSlot={
                <KeyframeDiamondButton
                  active={hasChannelAtPlayhead('scale')}
                  hasAny={hasChannelAny('scale')}
                  onClick={() => toggleChannelAtPlayhead('scale')}
                  title="Toggle Scale keyframe at playhead"
                />
              }
              onChange={(v, commit) => updateTransform({scale: v / 100}, commit)}
            />

            <SliderRow
              label="Position X"
              value={Math.round(displayTransform.x)}
              min={-100}
              max={100}
              unit="%"
              keyframeSlot={
                <KeyframeDiamondButton
                  active={hasChannelAtPlayhead('position')}
                  hasAny={hasChannelAny('position')}
                  onClick={() => toggleChannelAtPlayhead('position')}
                  title="Toggle Position keyframe at playhead"
                />
              }
              onChange={(v, commit) => updateTransform({x: v}, commit)}
            />

            <SliderRow
              label="Position Y"
              value={Math.round(displayTransform.y)}
              min={-100}
              max={100}
              unit="%"
              keyframeSlot={
                <KeyframeDiamondButton
                  active={hasChannelAtPlayhead('position')}
                  hasAny={hasChannelAny('position')}
                  onClick={() => toggleChannelAtPlayhead('position')}
                  title="Toggle Position keyframe at playhead"
                />
              }
              onChange={(v, commit) => updateTransform({y: v}, commit)}
            />

            <SliderRow
              label="Rotation"
              value={Math.round(displayTransform.rotation)}
              min={-180}
              max={180}
              unit="°"
              keyframeSlot={
                <KeyframeDiamondButton
                  active={hasChannelAtPlayhead('rotation')}
                  hasAny={hasChannelAny('rotation')}
                  onClick={() => toggleChannelAtPlayhead('rotation')}
                  title="Toggle Rotation keyframe at playhead"
                />
              }
              onChange={(v, commit) => updateTransform({rotation: v}, commit)}
            />

            <SliderRow
              label="Opacity"
              value={Math.round(displayTransform.opacity * 100)}
              min={0}
              max={100}
              unit="%"
              keyframeSlot={
                <KeyframeDiamondButton
                  active={hasChannelAtPlayhead('opacity')}
                  hasAny={hasChannelAny('opacity')}
                  onClick={() => toggleChannelAtPlayhead('opacity')}
                  title="Toggle Opacity keyframe at playhead"
                />
              }
              onChange={(v, commit) => updateTransform({opacity: v / 100}, commit)}
            />

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => updateTransform({flipH: !clip.transform.flipH}, true)}
                className={`h-9 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  clip.transform.flipH
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                    : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                }`}
              >
                <FlipHorizontal className="w-4 h-4" />
                <span>Flip H</span>
              </button>
              <button
                type="button"
                onClick={() => updateTransform({flipV: !clip.transform.flipV}, true)}
                className={`h-9 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  clip.transform.flipV
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                    : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                }`}
              >
                <FlipVertical className="w-4 h-4" />
                <span>Flip V</span>
              </button>
            </div>

            {/* Motion Tracking for Overlays / Text / Stickers */}
            {onTrackMotion &&
              (clip.track === 'overlay' ||
                clip.type === 'text' ||
                clip.type === 'shape' ||
                clip.type === 'doodle') && (
                <div className="pt-2 border-t border-white/15 space-y-1.5">
                  <button
                    type="button"
                    disabled={trackingBusy}
                    onClick={async () => {
                      setTrackingBusy(true);
                      try {
                        await onTrackMotion(clip.id);
                      } finally {
                        setTrackingBusy(false);
                      }
                    }}
                    className="w-full h-9 rounded-lg voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {trackingBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Crosshair className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {trackingBusy ? 'Tracking Subject...' : 'Track Subject Motion'}
                    </span>
                  </button>
                  <p className="text-[10px] text-white/60 leading-snug">
                    Locks layer position onto main clip movement using motion keyframes.
                  </p>
                </div>
              )}

            {/* Compositing Blend Mode */}
            <div className="space-y-1.5 pt-2 border-t border-white/15">
              <label className="text-xs font-medium text-white/80">Blend Mode</label>
              <select
                value={clip.blendMode ?? 'normal'}
                onChange={(e) =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({...c, blendMode: e.target.value as BlendMode}),
                    true
                  )
                }
                className="w-full h-9 rounded-lg bg-[#14141C] border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:border-[#FF2E93]"
              >
                {BLEND_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Crop & Straighten (for photo/video clips) */}
            {(clip.type === 'image' || clip.type === 'video') && (
              <div className="pt-3 border-t border-white/15 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Crop className="w-3.5 h-3.5 text-[#FF2E93]" />
                    <span>Crop & Straighten</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onToggleCropMode(isCropActive ? null : clip.id)
                      }
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        isCropActive
                          ? 'voomcut-gradient text-white'
                          : 'bg-[#14141C] border border-white/15 text-white hover:border-[#FF2E93]'
                      }`}
                    >
                      {isCropActive ? 'Apply Crop' : 'Edit Box'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCrop({...DEFAULT_CROP}, true)}
                      title="Reset crop"
                      className="text-white/60 hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Aspect Presets */}
                <div className="grid grid-cols-3 gap-1.5">
                  {CROP_PRESETS.map((preset) => {
                    const active = currentCrop.aspectPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          if (!preset.ratio) {
                            updateCrop({aspectPreset: 'free'}, true);
                          } else {
                            const w = preset.ratio >= 1 ? 0.9 : 0.9 * preset.ratio;
                            const h = preset.ratio >= 1 ? 0.9 / preset.ratio : 0.9;
                            updateCrop(
                              {
                                aspectPreset: preset.id,
                                width: Math.min(1, w),
                                height: Math.min(1, h),
                                x: (1 - Math.min(1, w)) / 2,
                                y: (1 - Math.min(1, h)) / 2,
                              },
                              true
                            );
                          }
                        }}
                        className={`h-8 rounded-lg text-[11px] font-mono-tabular border cursor-pointer ${
                          active
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                            : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <SliderRow
                  label="Straighten"
                  value={Math.round(currentCrop.straighten)}
                  min={-45}
                  max={45}
                  unit="°"
                  onChange={(v, commit) => updateCrop({straighten: v}, commit)}
                />
              </div>
            )}

            {renderCrossFadeCard()}
          </>
        )}

        {/* PRO COLOR GRADING & ADJUST TAB */}
        {effectiveTab === 'adjust' && clip && (
          <>
            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleCompare}
                  className={`h-7 px-2 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                    compareMode
                      ? 'voomcut-gradient border-transparent text-white'
                      : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                  }`}
                >
                  <SplitSquareHorizontal className="w-3 h-3" />
                  <span>{compareMode ? 'Split On' : 'Compare'}</span>
                </button>

                {onApplyAdjustToAll && (
                  <button
                    type="button"
                    onClick={() =>
                      onApplyAdjustToAll(clip.adjustments, clip.filterPreset)
                    }
                    title="Apply color adjustments & filter to every visual clip on the filmstrip"
                    className="h-7 px-2 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[11px] font-semibold text-[#FF85C0] hover:text-white cursor-pointer transition-colors"
                  >
                    Apply to all
                  </button>
                )}

                {onAddFilterTrackBar && clip.type !== 'filter' && (
                  <button
                    type="button"
                    onClick={onAddFilterTrackBar}
                    title="Add adjustable Filter/Color bar across multiple clips on the timeline"
                    className="h-7 px-2 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[11px] font-semibold text-[#FF5CAA] hover:text-white cursor-pointer transition-colors"
                  >
                    + Track Bar
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => updateAdjustment({...DEFAULT_ADJUSTMENTS}, true)}
                className="text-[11px] text-white/60 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset All</span>
              </button>
            </div>

            {clip.filterPreset && clip.filterPreset.id !== 'none' && (
              <div className="rounded-xl bg-[#14141C] border border-white/15 p-2.5">
                <SliderRow
                  label="Filter Intensity"
                  value={Math.round(displayFilterInt)}
                  min={0}
                  max={100}
                  unit="%"
                  keyframeSlot={
                    <KeyframeDiamondButton
                      active={hasChannelAtPlayhead('filter')}
                      hasAny={hasChannelAny('filter')}
                      onClick={() => toggleChannelAtPlayhead('filter')}
                      title="Toggle Filter Intensity keyframe"
                    />
                  }
                  onChange={(v, commit) => updateFilterIntensity(v, commit)}
                />
              </div>
            )}

            {/* Sub-section Switcher: Basic / Tone & Detail / HSL */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#14141C] border border-white/15 rounded-lg">
              {(
                [
                  {id: 'basic', label: 'Light'},
                  {id: 'tone', label: 'Tone / Detail'},
                  {id: 'hsl', label: 'HSL Mixer'},
                ] as const
              ).map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setAdjustSection(sec.id)}
                  className={`h-7 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                    adjustSection === sec.id
                      ? 'bg-[#FF2E93]/25 text-white font-semibold'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>

            {adjustSection === 'basic' && (
              <div className="space-y-3.5">
                <SliderRow
                  label="Brightness"
                  value={clip.adjustments.brightness}
                  min={-100}
                  max={100}
                  onChange={(v, commit) => updateAdjustment({brightness: v}, commit)}
                />
                <SliderRow
                  label="Contrast"
                  value={clip.adjustments.contrast}
                  min={-100}
                  max={100}
                  onChange={(v, commit) => updateAdjustment({contrast: v}, commit)}
                />
                <SliderRow
                  label="Saturation"
                  value={clip.adjustments.saturation}
                  min={-100}
                  max={100}
                  onChange={(v, commit) => updateAdjustment({saturation: v}, commit)}
                />
                <SliderRow
                  label="Exposure"
                  value={clip.adjustments.exposure}
                  min={-100}
                  max={100}
                  onChange={(v, commit) => updateAdjustment({exposure: v}, commit)}
                />
                <SliderRow
                  label="Temperature"
                  value={clip.adjustments.temperature}
                  min={-100}
                  max={100}
                  onChange={(v, commit) => updateAdjustment({temperature: v}, commit)}
                />
                <SliderRow
                  label="Hue Rotate"
                  value={clip.adjustments.hueRotate}
                  min={-180}
                  max={180}
                  unit="°"
                  onChange={(v, commit) => updateAdjustment({hueRotate: v}, commit)}
                />
                <SliderRow
                  label="Blur"
                  value={Math.round(displayBlur * 10) / 10}
                  min={0}
                  max={25}
                  step={0.5}
                  unit="px"
                  keyframeSlot={
                    <KeyframeDiamondButton
                      active={hasChannelAtPlayhead('blur')}
                      hasAny={hasChannelAny('blur')}
                      onClick={() => toggleChannelAtPlayhead('blur')}
                      title="Toggle Blur keyframe"
                    />
                  }
                  onChange={(v, commit) => updateAdjustment({blur: v}, commit)}
                />
                <SliderRow
                  label="Vignette"
                  value={clip.adjustments.vignette}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v, commit) => updateAdjustment({vignette: v}, commit)}
                />
              </div>
            )}

            {adjustSection === 'tone' && (
              <div className="space-y-3.5">
                <SliderRow
                  label="Highlights"
                  value={clip.adjustments.highlights}
                  min={-100}
                  max={100}
                  onChange={(v, commit) => updateAdjustment({highlights: v}, commit)}
                />
                <SliderRow
                  label="Shadows"
                  value={clip.adjustments.shadows}
                  min={-100}
                  max={100}
                  onChange={(v, commit) => updateAdjustment({shadows: v}, commit)}
                />
                <SliderRow
                  label="Whites"
                  value={clip.adjustments.whites}
                  min={-100}
                  max={100}
                  onChange={(v, commit) => updateAdjustment({whites: v}, commit)}
                />
                <SliderRow
                  label="Blacks"
                  value={clip.adjustments.blacks}
                  min={-100}
                  max={100}
                  onChange={(v, commit) => updateAdjustment({blacks: v}, commit)}
                />
                <SliderRow
                  label="Sharpen / Clarity"
                  value={clip.adjustments.clarity}
                  min={-100}
                  max={100}
                  onChange={(v, commit) => updateAdjustment({clarity: v}, commit)}
                />
                <SliderRow
                  label="Film Grain"
                  value={clip.adjustments.grain}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v, commit) => updateAdjustment({grain: v}, commit)}
                />
                <SliderRow
                  label="Chromatic Aberration"
                  value={clip.adjustments.chromatic}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v, commit) => updateAdjustment({chromatic: v}, commit)}
                />
              </div>
            )}

            {adjustSection === 'hsl' && (
              <div className="space-y-4">
                <div className="grid grid-cols-4 gap-1.5">
                  {HSL_CHANNELS.map((ch) => {
                    const active = selectedHslChannel === ch.id;
                    const vals = (clip.adjustments.hsl ?? DEFAULT_HSL_MIXER)[ch.id];
                    const modified = vals.h !== 0 || vals.s !== 0 || vals.l !== 0;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setSelectedHslChannel(ch.id)}
                        className={`h-9 rounded-lg border px-1.5 flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                            : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{backgroundColor: ch.color}}
                        />
                        <span className="truncate">{ch.label}</span>
                        {modified && (
                          <span className="w-1 h-1 rounded-full bg-[#FF2E93] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white capitalize">
                      {selectedHslChannel} Channel
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        updateHslChannel(selectedHslChannel, 'h', 0, false);
                        updateHslChannel(selectedHslChannel, 's', 0, false);
                        updateHslChannel(selectedHslChannel, 'l', 0, true);
                      }}
                      className="text-[11px] text-white/60 hover:text-white cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>

                  <SliderRow
                    label="Hue"
                    value={hslValues.h}
                    min={-30}
                    max={30}
                    unit="°"
                    onChange={(v, commit) =>
                      updateHslChannel(selectedHslChannel, 'h', v, commit)
                    }
                  />
                  <SliderRow
                    label="Saturation"
                    value={hslValues.s}
                    min={-100}
                    max={100}
                    onChange={(v, commit) =>
                      updateHslChannel(selectedHslChannel, 's', v, commit)
                    }
                  />
                  <SliderRow
                    label="Luminance"
                    value={hslValues.l}
                    min={-100}
                    max={100}
                    onChange={(v, commit) =>
                      updateHslChannel(selectedHslChannel, 'l', v, commit)
                    }
                  />
                </div>
              </div>
            )}
          </>
        )}

        {/* BATCH 3: FX, AI CUTOUT, CHROMA KEY & SHAPE MASKS TAB */}
        {effectiveTab === 'fx' && clip && (
          <div className="space-y-4">
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#14141C] border border-white/15 rounded-lg">
              {(
                [
                  {id: 'video', label: 'FX'},
                  {id: 'cutout', label: 'Cutout'},
                  {id: 'chroma', label: 'Chroma'},
                  {id: 'mask', label: 'Mask'},
                ] as const
              ).map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setFxSection(sec.id)}
                  className={`h-7 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                    fxSection === sec.id
                      ? 'bg-[#FF2E93]/25 text-white font-semibold'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>

            {fxSection === 'video' && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Dynamic Video Effects
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateVideoEffects({...DEFAULT_VIDEO_EFFECTS}, true)
                    }
                    className="text-xs text-white/60 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                <SliderRow
                  label="Camera Shake"
                  value={currentFx.shake}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v, commit) => updateVideoEffects({shake: v}, commit)}
                />

                <SliderRow
                  label="Pulse Beat"
                  value={currentFx.pulse}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v, commit) => updateVideoEffects({pulse: v}, commit)}
                />

                <SliderRow
                  label="VHS Scanlines"
                  value={currentFx.vhs}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v, commit) => updateVideoEffects({vhs: v}, commit)}
                />

                <SliderRow
                  label="Neon Edge Glow"
                  value={currentFx.neonEdge}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v, commit) => updateVideoEffects({neonEdge: v}, commit)}
                />

                <SliderRow
                  label="Motion Blur"
                  value={currentFx.motionBlur}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v, commit) => updateVideoEffects({motionBlur: v}, commit)}
                />

                <div className="space-y-1.5 pt-1">
                  <span className="text-xs font-medium text-white/80 block">
                    Mirror Split
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        {val: 0, label: 'Off'},
                        {val: 2, label: '2x Split'},
                        {val: 4, label: '4x Grid'},
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() =>
                          updateVideoEffects({mirrorSplit: opt.val}, true)
                        }
                        className={`h-8 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                          currentFx.mirrorSplit === opt.val
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                            : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {fxSection === 'cutout' && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-white block">
                      AI Cutout / BG Remove
                    </span>
                    <span className="text-[11px] text-white/60">
                      Isolate foreground subject without a green screen
                    </span>
                  </div>
                  {clip.aiCutout?.engine && (
                    <span className="px-2 py-0.5 rounded bg-[#FF2E93]/20 border border-[#FF2E93]/50 text-[10px] font-mono-tabular text-[#FF85C0] font-semibold uppercase shrink-0">
                      {clip.aiCutout.engine}
                    </span>
                  )}
                </div>

                {(clip.type === 'image' || clip.type === 'video') && onRunAiCutout ? (
                  <>
                    <button
                      type="button"
                      disabled={cutoutBusy}
                      onClick={async () => {
                        setCutoutBusy(true);
                        try {
                          await onRunAiCutout(
                            clip.id,
                            clip.aiCutout?.threshold ?? 48,
                            clip.aiCutout?.softness ?? 2.5
                          );
                        } finally {
                          setCutoutBusy(false);
                        }
                      }}
                      className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {cutoutBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserMinus className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {cutoutBusy
                          ? 'Segmenting Frame...'
                          : clip.aiCutout?.enabled
                            ? 'Re-Run AI Cutout'
                            : 'Remove Background'}
                      </span>
                    </button>

                    <SliderRow
                      label="Cutout Sensitivity"
                      value={clip.aiCutout?.threshold ?? 48}
                      min={10}
                      max={90}
                      unit="%"
                      onChange={(v, commit) =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({
                            ...c,
                            aiCutout: {
                              enabled: c.aiCutout?.enabled ?? false,
                              maskDataUrl: c.aiCutout?.maskDataUrl,
                              engine: c.aiCutout?.engine,
                              threshold: v,
                              softness: c.aiCutout?.softness ?? 2.5,
                            },
                          }),
                          commit
                        )
                      }
                    />

                    <SliderRow
                      label="Edge Softness"
                      value={Math.round((clip.aiCutout?.softness ?? 2.5) * 10) / 10}
                      min={0}
                      max={15}
                      step={0.5}
                      unit="px"
                      onChange={(v, commit) =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({
                            ...c,
                            aiCutout: {
                              enabled: c.aiCutout?.enabled ?? false,
                              maskDataUrl: c.aiCutout?.maskDataUrl,
                              engine: c.aiCutout?.engine,
                              threshold: c.aiCutout?.threshold ?? 48,
                              softness: v,
                            },
                          }),
                          commit
                        )
                      }
                    />

                    {clip.aiCutout?.maskDataUrl && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateClip(
                              clip.id,
                              (c) => ({
                                ...c,
                                aiCutout: c.aiCutout
                                  ? {...c.aiCutout, enabled: !c.aiCutout.enabled}
                                  : undefined,
                              }),
                              true
                            )
                          }
                          className={`h-8 rounded-lg border text-xs font-medium cursor-pointer ${
                            clip.aiCutout.enabled
                              ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                              : 'bg-[#14141C] border-white/15 text-white/75'
                          }`}
                        >
                          {clip.aiCutout.enabled ? 'Cutout Active' : 'Cutout Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateClip(
                              clip.id,
                              (c) => ({...c, aiCutout: undefined}),
                              true
                            )
                          }
                          className="h-8 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-xs font-medium text-white/75 hover:text-[#FF85C0] cursor-pointer"
                        >
                          Clear Cutout
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-white/60 rounded-xl bg-[#14141C] border border-white/15 p-3">
                    Select a photo or video clip on the timeline to run AI background removal.
                  </p>
                )}
              </div>
            )}

            {fxSection === 'chroma' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-white block">
                      Chroma Key (Green Screen)
                    </span>
                    <span className="text-[11px] text-white/60">
                      Remove backdrop pixels cleanly in real time
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateChromaKey({enabled: !currentChroma.enabled}, true)
                    }
                    className={`px-3 h-8 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      currentChroma.enabled
                        ? 'voomcut-gradient text-white'
                        : 'bg-[#14141C] border border-white/15 text-white/75'
                    }`}
                  >
                    {currentChroma.enabled ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-white/80">Key Color</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onToggleEyedropper}
                        className={`h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                          eyedropperActive
                            ? 'voomcut-gradient border-transparent text-white'
                            : 'bg-[#09090D] border-white/15 text-white/75 hover:text-white'
                        }`}
                      >
                        <Pipette className="w-3.5 h-3.5" />
                        <span>{eyedropperActive ? 'Click Canvas' : 'Pick Color'}</span>
                      </button>
                      <input
                        type="color"
                        value={currentChroma.color}
                        onChange={(e) =>
                          updateChromaKey(
                            {color: e.target.value, enabled: true},
                            true
                          )
                        }
                        aria-label="Chroma key color"
                        className="w-8 h-8 rounded bg-transparent border border-white/15 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {[
                      {label: 'Green', hex: '#00FF00'},
                      {label: 'Studio Green', hex: '#00B140'},
                      {label: 'Blue', hex: '#0047BB'},
                      {label: 'Cyan', hex: '#00FFFF'},
                    ].map((preset) => (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() =>
                          updateChromaKey(
                            {color: preset.hex, enabled: true},
                            true
                          )
                        }
                        className={`flex-1 h-7 rounded-md border text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer ${
                          currentChroma.color.toUpperCase() === preset.hex
                            ? 'border-[#FF2E93] text-white bg-[#FF2E93]/20 font-semibold'
                            : 'border-white/15 text-white/75 bg-[#09090D] hover:text-white'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/25"
                          style={{backgroundColor: preset.hex}}
                        />
                        <span className="truncate">{preset.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <SliderRow
                  label="Intensity / Tolerance"
                  value={currentChroma.tolerance}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v, commit) =>
                    updateChromaKey({tolerance: v, enabled: true}, commit)
                  }
                />

                <SliderRow
                  label="Edge Feather / Shadow"
                  value={currentChroma.feather}
                  min={0}
                  max={60}
                  unit="%"
                  onChange={(v, commit) =>
                    updateChromaKey({feather: v, enabled: true}, commit)
                  }
                />
              </div>
            )}

            {fxSection === 'mask' && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Shape Mask</span>
                  <button
                    type="button"
                    onClick={() => updateMask({...DEFAULT_MASK}, true)}
                    className="text-xs text-white/60 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {MASK_SHAPES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updateMask({type: m.id}, true)}
                      className={`h-8 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                        currentMask.type === m.id
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                          : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {currentMask.type !== 'none' && (
                  <>
                    <SliderRow
                      label="Mask Size"
                      value={currentMask.size}
                      min={10}
                      max={150}
                      unit="%"
                      onChange={(v, commit) => updateMask({size: v}, commit)}
                    />
                    <SliderRow
                      label="Mask X"
                      value={currentMask.x}
                      min={-50}
                      max={50}
                      unit="%"
                      onChange={(v, commit) => updateMask({x: v}, commit)}
                    />
                    <SliderRow
                      label="Mask Y"
                      value={currentMask.y}
                      min={-50}
                      max={50}
                      unit="%"
                      onChange={(v, commit) => updateMask({y: v}, commit)}
                    />
                    <SliderRow
                      label="Rotation"
                      value={currentMask.rotation}
                      min={-180}
                      max={180}
                      unit="°"
                      onChange={(v, commit) => updateMask({rotation: v}, commit)}
                    />
                    <SliderRow
                      label="Edge Feather"
                      value={currentMask.feather}
                      min={0}
                      max={60}
                      unit="px"
                      onChange={(v, commit) => updateMask({feather: v}, commit)}
                    />

                    <button
                      type="button"
                      onClick={() => updateMask({invert: !currentMask.invert}, true)}
                      className={`w-full h-9 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                        currentMask.invert
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0] font-semibold'
                          : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      {currentMask.invert ? 'Inverted Mask (Cutout)' : 'Invert Mask'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* CANVAS BACKGROUND & FRAMING TAB */}
        {effectiveTab === 'frame' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">
                Canvas Background & Frame
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateCanvasFrame(() => ({...DEFAULT_CANVAS_FRAME}), true)
                }
                className="text-xs text-white/60 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  {id: 'solid', label: 'Solid'},
                  {id: 'blur', label: 'Auto-Blur'},
                  {id: 'gradient', label: 'Gradient'},
                ] as const
              ).map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() =>
                    onUpdateCanvasFrame(
                      (prev) => ({
                        ...prev,
                        backgroundType: bg.id,
                        padding: prev.padding === 0 && bg.id !== 'solid' ? 6 : prev.padding,
                      }),
                      true
                    )
                  }
                  className={`h-9 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    canvasFrame.backgroundType === bg.id
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                      : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                  }`}
                >
                  {bg.label}
                </button>
              ))}
            </div>

            {canvasFrame.backgroundType === 'solid' && (
              <div className="flex items-center gap-2 flex-wrap">
                {FRAME_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() =>
                      onUpdateCanvasFrame(
                        (prev) => ({...prev, backgroundColor: col}),
                        true
                      )
                    }
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                      canvasFrame.backgroundColor === col
                        ? 'border-[#FF2E93] scale-110 ring-2 ring-[#FF2E93]/35'
                        : 'border-white/25'
                    }`}
                    style={{backgroundColor: col}}
                    aria-label={`Background ${col}`}
                  />
                ))}
                <input
                  type="color"
                  value={canvasFrame.backgroundColor}
                  onChange={(e) =>
                    onUpdateCanvasFrame(
                      (prev) => ({...prev, backgroundColor: e.target.value}),
                      true
                    )
                  }
                  aria-label="Custom background color"
                  className="w-7 h-7 rounded-full bg-transparent border border-white/15 cursor-pointer"
                />
              </div>
            )}

            {canvasFrame.backgroundType === 'gradient' && (
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: 'voomcut',
                      label: 'Voomcut',
                      bg: 'linear-gradient(135deg, #FF85C0 0%, #FF2E93 100%)',
                    },
                    {
                      id: 'sunset',
                      label: 'Sunset Dusk',
                      bg: 'linear-gradient(135deg, #F59E0B 0%, #9333EA 100%)',
                    },
                    {
                      id: 'rose-gold',
                      label: 'Rose Gold',
                      bg: 'linear-gradient(135deg, #FB7185 0%, #FDE68A 100%)',
                    },
                    {
                      id: 'midnight',
                      label: 'Midnight',
                      bg: 'linear-gradient(135deg, #0F172A 0%, #1E1B4B 100%)',
                    },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      onUpdateCanvasFrame(
                        (prev) => ({...prev, gradientId: g.id}),
                        true
                      )
                    }
                    className={`h-10 rounded-lg border px-2.5 flex items-center gap-2 text-xs font-medium cursor-pointer ${
                      canvasFrame.gradientId === g.id
                        ? 'border-[#FF2E93] text-white bg-[#FF2E93]/20 font-semibold'
                        : 'border-white/15 text-white/75 bg-[#14141C] hover:text-white'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-md shrink-0"
                      style={{background: g.bg}}
                    />
                    <span className="truncate">{g.label}</span>
                  </button>
                ))}
              </div>
            )}

            {canvasFrame.backgroundType === 'blur' && (
              <SliderRow
                label="Background Blur"
                value={canvasFrame.blurAmount}
                min={4}
                max={40}
                unit="px"
                onChange={(v, commit) =>
                  onUpdateCanvasFrame((prev) => ({...prev, blurAmount: v}), commit)
                }
              />
            )}

            <div className="pt-2 border-t border-white/15 space-y-3.5">
              <SliderRow
                label="Frame Padding"
                value={canvasFrame.padding}
                min={0}
                max={20}
                unit="%"
                onChange={(v, commit) =>
                  onUpdateCanvasFrame((prev) => ({...prev, padding: v}), commit)
                }
              />
              <SliderRow
                label="Corner Radius"
                value={canvasFrame.borderRadius}
                min={0}
                max={64}
                unit="px"
                onChange={(v, commit) =>
                  onUpdateCanvasFrame((prev) => ({...prev, borderRadius: v}), commit)
                }
              />
              <SliderRow
                label="Border Thickness"
                value={canvasFrame.borderWidth}
                min={0}
                max={20}
                unit="px"
                onChange={(v, commit) =>
                  onUpdateCanvasFrame((prev) => ({...prev, borderWidth: v}), commit)
                }
              />
              {canvasFrame.borderWidth > 0 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/80">Border Color</span>
                  <input
                    type="color"
                    value={canvasFrame.borderColor}
                    onChange={(e) =>
                      onUpdateCanvasFrame(
                        (prev) => ({...prev, borderColor: e.target.value}),
                        true
                      )
                    }
                    className="w-8 h-7 rounded bg-transparent border border-white/15 cursor-pointer"
                  />
                </div>
              )}
              <SliderRow
                label="Drop Shadow"
                value={canvasFrame.shadow}
                min={0}
                max={100}
                unit="%"
                onChange={(v, commit) =>
                  onUpdateCanvasFrame((prev) => ({...prev, shadow: v}), commit)
                }
              />
            </div>
          </div>
        )}

        {/* SHAPE / STICKER INSPECTOR TAB */}
        {effectiveTab === 'shape' && clip?.shapeStyle && (
          <div className="space-y-4">
            <span className="text-xs font-semibold text-white block">
              Vector Shape Style
            </span>

            {clip.shapeStyle.kind === 'badge' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-white/80">Badge Label</label>
                <input
                  type="text"
                  value={clip.shapeStyle.label ?? ''}
                  onChange={(e) => {
                    const label = e.target.value;
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        name: label || 'Badge',
                        shapeStyle: c.shapeStyle ? {...c.shapeStyle, label} : undefined,
                      }),
                      false
                    );
                  }}
                  onBlur={() => onUpdateClip(clip.id, (c) => c, true)}
                  className="w-full h-9 rounded-lg bg-[#14141C] border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:border-[#FF2E93]"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-xs text-white/80 block">Fill Color</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={
                      clip.shapeStyle.fillColor === 'transparent'
                        ? '#FF2E93'
                        : clip.shapeStyle.fillColor
                    }
                    onChange={(e) =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          shapeStyle: c.shapeStyle
                            ? {...c.shapeStyle, fillColor: e.target.value}
                            : undefined,
                        }),
                        true
                      )
                    }
                    className="w-9 h-8 rounded bg-transparent border border-white/15 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          shapeStyle: c.shapeStyle
                            ? {...c.shapeStyle, fillColor: 'transparent'}
                            : undefined,
                        }),
                        true
                      )
                    }
                    className="text-[11px] px-2 py-1 rounded bg-[#14141C] border border-white/15 text-white/75 hover:text-white cursor-pointer"
                  >
                    None
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-white/80 block">Stroke Color</span>
                <input
                  type="color"
                  value={clip.shapeStyle.strokeColor}
                  onChange={(e) =>
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        shapeStyle: c.shapeStyle
                          ? {...c.shapeStyle, strokeColor: e.target.value}
                          : undefined,
                      }),
                      true
                    )
                  }
                  className="w-9 h-8 rounded bg-transparent border border-white/15 cursor-pointer"
                />
              </div>
            </div>

            <SliderRow
              label="Stroke Width"
              value={clip.shapeStyle.strokeWidth}
              min={0}
              max={24}
              unit="px"
              onChange={(v, commit) =>
                onUpdateClip(
                  clip.id,
                  (c) => ({
                    ...c,
                    shapeStyle: c.shapeStyle
                      ? {...c.shapeStyle, strokeWidth: v}
                      : undefined,
                  }),
                  commit
                )
              }
            />

            {clip.shapeStyle.kind === 'rectangle' && (
              <SliderRow
                label="Corner Radius"
                value={clip.shapeStyle.cornerRadius}
                min={0}
                max={48}
                unit="px"
                onChange={(v, commit) =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({
                      ...c,
                      shapeStyle: c.shapeStyle
                        ? {...c.shapeStyle, cornerRadius: v}
                        : undefined,
                    }),
                    commit
                  )
                }
              />
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-white/80">Blend Mode</label>
              <select
                value={clip.blendMode ?? 'normal'}
                onChange={(e) =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({...c, blendMode: e.target.value as BlendMode}),
                    true
                  )
                }
                className="w-full h-9 rounded-lg bg-[#14141C] border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:border-[#FF2E93]"
              >
                {BLEND_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* SPEED, FREEZE FRAME, REVERSE & AUDIO TAB */}
        {effectiveTab === 'speed' && clip && (
          <div className="space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  Playback Speed
                </span>
                <span className="font-mono-tabular text-xs text-[#FF85C0] font-semibold">
                  {clip.speed.toFixed(2)}x
                </span>
              </div>

              <input
                type="range"
                min={0.25}
                max={4}
                step={0.05}
                value={clip.speed}
                onChange={(e) => handleSpeedChange(Number(e.target.value), false)}
                onPointerUp={(e) =>
                  handleSpeedChange(Number((e.target as HTMLInputElement).value), true)
                }
                className="voomcut-slider w-full"
              />

              <div className="grid grid-cols-4 gap-1.5">
                {[0.5, 1, 1.5, 2].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSpeedChange(preset, true)}
                    className={`h-8 rounded-lg text-xs font-mono-tabular border cursor-pointer transition-colors ${
                      Math.abs(clip.speed - preset) < 0.02
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {preset}x
                  </button>
                ))}
              </div>

              {/* Pitch Lock & Speed Ramp */}
              {(clip.type === 'video' || clip.type === 'audio') && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-white/80">
                      Speed Ramp Curve
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({...c, pitchLocked: !(c.pitchLocked ?? true)}),
                          true
                        )
                      }
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold cursor-pointer ${
                        (clip.pitchLocked ?? true)
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                          : 'bg-[#14141C] border-white/15 text-white/60'
                      }`}
                    >
                      Pitch {(clip.pitchLocked ?? true) ? 'Locked' : 'Free'}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SPEED_RAMP_PRESETS.map((ramp) => {
                      const active = (clip.speedRamp ?? 'none') === ramp.id;
                      return (
                        <button
                          key={ramp.id}
                          type="button"
                          onClick={() =>
                            onUpdateClip(
                              clip.id,
                              (c) => ({...c, speedRamp: ramp.id}),
                              true
                            )
                          }
                          className={`h-7 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                              : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                          }`}
                        >
                          {ramp.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Interactive Bezier Speed Curve */}
                  <SpeedCurveEditor
                    points={clip.speedCurve}
                    onChange={(nextCurve, commit) =>
                      onUpdateClip(
                        clip.id,
                        (c) => ({...c, speedCurve: nextCurve}),
                        commit
                      )
                    }
                  />
                </div>
              )}
            </div>

            {/* Freeze Frame, Reverse & Beat Auto-Cut */}
            {(clip.type === 'video' || clip.type === 'image' || clip.type === 'audio') && (
              <div className="pt-3 border-t border-white/15 space-y-2.5">
                <span className="text-xs font-semibold text-white block">
                  Time, Reverse & Beat Sync
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(clip.type === 'video' || clip.type === 'image') && (
                    <button
                      type="button"
                      onClick={onFreezeFrame}
                      className="h-9 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-xs font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Snowflake className="w-3.5 h-3.5 text-[#FF1E8A]" />
                      <span>Freeze 3s</span>
                    </button>
                  )}

                  {clip.type === 'video' && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({...c, reversed: !c.reversed}),
                          true
                        )
                      }
                      className={`h-9 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        clip.reversed
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0] font-semibold'
                          : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>{clip.reversed ? 'Reversed' : 'Reverse'}</span>
                    </button>
                  )}

                  {(clip.type === 'audio' || clip.type === 'video') && onBeatAutoCut && (
                    <div className="col-span-2 rounded-xl bg-[#14141C] border border-white/15 p-2 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                        <Scissors className="w-3.5 h-3.5 text-[#FF1E8A]" />
                        <span>Beat Sync Auto-Cut Presets</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            {id: 'fast' as const, label: 'Fast Reels'},
                            {id: 'balanced' as const, label: 'Balanced'},
                            {id: 'cinematic' as const, label: 'Drop Cut'},
                          ] as const
                        ).map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => void onBeatAutoCut(clip.id, preset.id)}
                            className="h-7 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] hover:bg-[#FF2E93]/15 text-[10.5px] font-semibold text-white cursor-pointer transition-colors"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {(clip.type === 'video' || clip.type === 'audio') && (
              <div className="pt-3 border-t border-white/15 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    Pro Audio Mixing
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClip(clip.id, (c) => ({...c, solo: !c.solo}), true)
                      }
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        clip.solo
                          ? 'bg-[#FF1E8A] text-white'
                          : 'bg-[#14141C] border border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      Solo
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClip(clip.id, (c) => ({...c, muted: !c.muted}), true)
                      }
                      className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                        clip.muted
                          ? 'bg-[#FF2E93]/20 text-[#FF85C0]'
                          : 'bg-[#14141C] border border-white/15 text-white/75'
                      }`}
                    >
                      {clip.muted ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5" />
                          <span>Muted</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>On</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Audio Ducking Controls */}
                <div className="rounded-xl bg-[#14141C] border border-white/15 p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-white">
                      Audio Ducking
                    </div>
                    <div className="text-[10px] text-white/60 truncate">
                      Lower music automatically during speech
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({...c, ducking: !c.ducking}),
                          true
                        )
                      }
                      className={`px-2 py-1 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                        clip.ducking
                          ? 'voomcut-gradient border-transparent text-white'
                          : 'bg-[#09090D] border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      {clip.ducking ? 'Clip Duck On' : 'Duck Clip'}
                    </button>
                    {onUpdateTrackAudio && clip.track === 'audio' && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTrackAudio('audio', {
                            ducking: !(trackSettings?.audio ?? DEFAULT_TRACK_AUDIO).ducking,
                          })
                        }
                        className={`px-2 py-1 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                          (trackSettings?.audio ?? DEFAULT_TRACK_AUDIO).ducking
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                            : 'bg-[#09090D] border-white/15 text-white/75 hover:text-white'
                        }`}
                      >
                        Track
                      </button>
                    )}
                  </div>
                </div>

                <SliderRow
                  label="Volume Boost"
                  value={Math.round(clip.volume * 100)}
                  min={0}
                  max={200}
                  unit="%"
                  onChange={(v, commit) =>
                    onUpdateClip(clip.id, (c) => ({...c, volume: v / 100}), commit)
                  }
                />

                <div className="grid grid-cols-2 gap-3">
                  <SliderRow
                    label="Fade In"
                    value={Math.round((clip.fadeIn ?? 0) * 10) / 10}
                    min={0}
                    max={5}
                    step={0.1}
                    unit="s"
                    onChange={(v, commit) =>
                      onUpdateClip(clip.id, (c) => ({...c, fadeIn: v}), commit)
                    }
                  />
                  <SliderRow
                    label="Fade Out"
                    value={Math.round((clip.fadeOut ?? 0) * 10) / 10}
                    min={0}
                    max={5}
                    step={0.1}
                    unit="s"
                    onChange={(v, commit) =>
                      onUpdateClip(clip.id, (c) => ({...c, fadeOut: v}), commit)
                    }
                  />
                </div>

                {clip.type === 'video' && onExtractAudio && (
                  <button
                    type="button"
                    onClick={() => onExtractAudio(clip.id)}
                    className="w-full h-9 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-xs font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <AudioLines className="w-3.5 h-3.5 text-[#FF1E8A]" />
                    <span>Extract Audio to Track</span>
                  </button>
                )}

                {/* Voice Changer Presets */}
                <div className="space-y-1.5 pt-2 border-t border-white/15">
                  <span className="text-xs font-medium text-white/80 block">
                    Voice Effects & FX
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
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
                          className={`h-8 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                              : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                          }`}
                        >
                          {vp.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 5-Band Equalizer */}
                <div className="space-y-2 pt-2 border-t border-white/15">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-white/80">
                      5-Band Equalizer
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({...c, eqBands: [...DEFAULT_EQ_BANDS]}),
                          true
                        )
                      }
                      className="text-[11px] text-white/60 hover:text-white cursor-pointer"
                    >
                      Reset EQ
                    </button>
                  </div>

                  <div className="space-y-2">
                    {EQ_BAND_LABELS.map((bandLabel, bIdx) => {
                      const bands = clip.eqBands ?? DEFAULT_EQ_BANDS;
                      const val = bands[bIdx] ?? 0;
                      return (
                        <SliderRow
                          key={bandLabel}
                          label={bandLabel}
                          value={val}
                          min={-12}
                          max={12}
                          step={1}
                          unit="dB"
                          onChange={(nextVal, commit) =>
                            onUpdateClip(
                              clip.id,
                              (c) => {
                                const next = [...(c.eqBands ?? DEFAULT_EQ_BANDS)] as [
                                  number,
                                  number,
                                  number,
                                  number,
                                  number,
                                ];
                                next[bIdx] = nextVal;
                                return {...c, eqBands: next};
                              },
                              commit
                            )
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TEXT OVERLAY TAB */}
        {effectiveTab === 'text' && clip?.textStyle && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-white/80">Text Content</label>
              <textarea
                rows={3}
                value={clip.textStyle.text}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateClip(
                    clip.id,
                    (c) => ({
                      ...c,
                      name: val.split('\n')[0] || 'Text',
                      textStyle: c.textStyle ? {...c.textStyle, text: val} : undefined,
                    }),
                    false
                  );
                }}
                onBlur={() => onUpdateClip(clip.id, (c) => c, true)}
                className="w-full rounded-lg bg-[#14141C] border border-white/15 p-2.5 text-sm text-white focus:outline-none focus:border-[#FF2E93] resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-white/80">Font Family</label>
              <select
                value={clip.textStyle.fontFamily}
                onChange={(e) => {
                  const fontFamily = e.target.value;
                  onUpdateClip(
                    clip.id,
                    (c) => ({
                      ...c,
                      textStyle: c.textStyle ? {...c.textStyle, fontFamily} : undefined,
                    }),
                    true
                  );
                }}
                className="w-full h-9 rounded-lg bg-[#14141C] border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:border-[#FF2E93]"
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <SliderRow
              label="Font Size"
              value={clip.textStyle.fontSize}
              min={20}
              max={140}
              unit="px"
              onChange={(v, commit) =>
                onUpdateClip(
                  clip.id,
                  (c) => ({
                    ...c,
                    textStyle: c.textStyle ? {...c.textStyle, fontSize: v} : undefined,
                  }),
                  commit
                )
              }
            />

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-white/80 block">
                Color Swatch
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {TEXT_COLOR_SWATCHES.map((swatch) => {
                  const selected = clip.textStyle?.color === swatch;
                  return (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({
                            ...c,
                            textStyle: c.textStyle
                              ? {...c.textStyle, color: swatch}
                              : undefined,
                          }),
                          true
                        )
                      }
                      aria-label={`Color ${swatch}`}
                      className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                        selected
                          ? 'border-[#FF2E93] scale-110 ring-2 ring-[#FF2E93]/35'
                          : 'border-white/25 hover:scale-105'
                      }`}
                      style={{backgroundColor: swatch}}
                    />
                  );
                })}
              </div>
            </div>

            {/* Animated Caption Preset & Highlight */}
            <div className="pt-2 border-t border-white/15 space-y-2.5">
              <span className="text-xs font-medium text-white/80 block">
                Caption Animation Preset
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {id: 'none', label: 'None'},
                    {id: 'pop-bold', label: 'Pop Bold'},
                    {id: 'karaoke', label: 'Karaoke'},
                    {id: 'neon-glow', label: 'Neon Glow'},
                    {id: 'minimal', label: 'Minimal'},
                  ] as {id: CaptionPreset; label: string}[]
                ).map((preset) => {
                  const active = (clip.textStyle?.captionPreset ?? 'none') === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({
                            ...c,
                            textStyle: c.textStyle
                              ? {...c.textStyle, captionPreset: preset.id}
                              : undefined,
                          }),
                          true
                        )
                      }
                      className={`h-8 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        active
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                          : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-white/80">Highlight Color</span>
                <div className="flex items-center gap-1.5">
                  {['#FF2E93', '#FF85C0', '#FACC15', '#FFFFFF'].map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          clip.id,
                          (c) => ({
                            ...c,
                            textStyle: c.textStyle
                              ? {...c.textStyle, highlightColor: col}
                              : undefined,
                          }),
                          true
                        )
                      }
                      aria-label={`Highlight ${col}`}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        (clip.textStyle?.highlightColor ?? '#FF2E93') === col
                          ? 'border-[#FF2E93] scale-110 ring-2 ring-[#FF2E93]/35'
                          : 'border-white/25'
                      }`}
                      style={{backgroundColor: col}}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({
                      ...c,
                      textStyle: c.textStyle
                        ? {...c.textStyle, shadow: !c.textStyle.shadow}
                        : undefined,
                    }),
                    true
                  )
                }
                className={`h-9 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  clip.textStyle.shadow
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                    : 'bg-[#14141C] border-white/15 text-white/75'
                }`}
              >
                Drop Shadow
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(
                    clip.id,
                    (c) => ({
                      ...c,
                      textStyle: c.textStyle
                        ? {...c.textStyle, outline: !c.textStyle.outline}
                        : undefined,
                    }),
                    true
                  )
                }
                className={`h-9 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  clip.textStyle.outline
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                    : 'bg-[#14141C] border-white/15 text-white/75'
                }`}
              >
                Outline Stroke
              </button>
            </div>
          </div>
        )}

        {/* KEYFRAMES TAB — 4-Track Per-Parameter Animation Studio */}
        {effectiveTab === 'keyframes' && clip && (() => {
          const sortedKfs = [...clip.keyframes].sort((a, b) => a.timeOffset - b.timeOffset);
          const prevKf = [...sortedKfs].reverse().find((k) => k.timeOffset < localOffset - 0.04);
          const nextKf = sortedKfs.find((k) => k.timeOffset > localOffset + 0.04);
          const activeKf =
            keyframeAtPlayhead ??
            sortedKfs.find((k) => k.id === selectedKfId) ??
            null;
          const activeEasing: EasingType = activeKf?.easing ?? defaultEasing;

          const startTrackDiamondDrag = (
            e: React.PointerEvent<HTMLButtonElement>,
            kfId: string,
            origOffset: number
          ) => {
            e.stopPropagation();
            const btn = e.currentTarget;
            const trackEl = btn.parentElement;
            if (!trackEl) return;
            const rect = trackEl.getBoundingClientRect();
            const startX = e.clientX;
            let dragged = false;
            btn.setPointerCapture(e.pointerId);

            const computeOffset = (clientX: number) => {
              const dx = clientX - startX;
              const dt = (dx / Math.max(40, rect.width)) * clip.duration;
              return Math.max(
                0,
                Math.min(clip.duration, Math.round((origOffset + dt) * 100) / 100)
              );
            };

            const onMove = (ev: PointerEvent) => {
              if (!dragged && Math.abs(ev.clientX - startX) >= 3) dragged = true;
              if (!dragged) return;
              const nextOffset = computeOffset(ev.clientX);
              onUpdateClip(
                clip.id,
                (c) => ({
                  ...c,
                  keyframes: retimeClipKeyframe(c, kfId, nextOffset),
                }),
                false
              );
            };

            const onUp = (ev: PointerEvent) => {
              if (btn.hasPointerCapture(ev.pointerId)) {
                btn.releasePointerCapture(ev.pointerId);
              }
              btn.removeEventListener('pointermove', onMove);
              btn.removeEventListener('pointerup', onUp);
              btn.removeEventListener('pointercancel', onUp);
              if (dragged) {
                const finalOffset = computeOffset(ev.clientX);
                onUpdateClip(
                  clip.id,
                  (c) => ({
                    ...c,
                    keyframes: retimeClipKeyframe(c, kfId, finalOffset),
                  }),
                  true
                );
                setSelectedKfId(kfId);
                onScrub(clip.startTime + finalOffset);
              } else {
                setSelectedKfId(kfId);
                onScrub(clip.startTime + origOffset);
              }
            };

            btn.addEventListener('pointermove', onMove);
            btn.addEventListener('pointerup', onUp);
            btn.addEventListener('pointercancel', onUp);
          };

          const updateChannelValueWithAutoKey = (
            channel: KeyframeChannel,
            patch: Partial<ClipTransform>
          ) => {
            onUpdateClip(
              clip.id,
              (c) => ({
                ...c,
                transform: {...c.transform, ...patch},
                keyframes:
                  autoKeyEnabled || hasAnyChannelKeyframe(c.keyframes, channel)
                    ? upsertChannelKeyframeValues(
                        c,
                        playhead,
                        [channel],
                        patch,
                        defaultEasing
                      )
                    : c.keyframes,
              }),
              true
            );
          };

          const channelTracks: {
            channel: 'position' | 'scale' | 'rotation' | 'opacity';
            label: string;
            icon: typeof Move;
            readout: string;
          }[] = [
            {
              channel: 'position',
              label: 'Position',
              icon: Move,
              readout: `X:${Math.round(displayTransform.x)}% Y:${Math.round(displayTransform.y)}%`,
            },
            {
              channel: 'scale',
              label: 'Scale',
              icon: Maximize2,
              readout: `${Math.round(displayTransform.scale * 100)}%`,
            },
            {
              channel: 'rotation',
              label: 'Rotation',
              icon: RotateCw,
              readout: `${Math.round(displayTransform.rotation)}°`,
            },
            {
              channel: 'opacity',
              label: 'Opacity',
              icon: Eye,
              readout: `${Math.round(displayTransform.opacity * 100)}%`,
            },
          ];

          // Build SVG points for active easing curve preview (supports overshoot/elastic curves)
          const curvePathPoints = Array.from({length: 33})
            .map((_, idx) => {
              const t = idx / 32;
              const v = Math.max(
                -0.2,
                Math.min(1.3, evaluateEasing(t, activeEasing, activeKf?.bezier))
              );
              const x = 4 + t * 56;
              const y = 24 - v * 16;
              return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');

          return (
            <div className="space-y-3">
              {/* Keyframe Transport & Auto-Key Controls */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl bg-[#14141C] border border-white/15 p-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!prevKf}
                    onClick={() => prevKf && onScrub(clip.startTime + prevKf.timeOffset)}
                    title="Previous keyframe"
                    aria-label="Previous keyframe"
                    className="w-7 h-7 rounded-lg bg-[#09090D] border border-white/15 flex items-center justify-center text-white/75 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 py-1 rounded-md bg-[#09090D] border border-white/15 text-[10px] font-mono-tabular text-[#FF85C0] font-semibold">
                    +{localOffset.toFixed(2)}s / {clip.duration.toFixed(1)}s
                  </span>
                  <button
                    type="button"
                    disabled={!nextKf}
                    onClick={() => nextKf && onScrub(clip.startTime + nextKf.timeOffset)}
                    title="Next keyframe"
                    aria-label="Next keyframe"
                    className="w-7 h-7 rounded-lg bg-[#09090D] border border-white/15 flex items-center justify-center text-white/75 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAutoKeyEnabled((v) => !v)}
                    title="Automatically create or update channel keyframes when dragging sliders or canvas handles"
                    className={`h-7 px-2 rounded-lg border text-[10px] font-semibold cursor-pointer transition-colors ${
                      autoKeyEnabled
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#09090D] border-white/15 text-white/60 hover:text-white'
                    }`}
                  >
                    Auto-Key {autoKeyEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={handleAddKeyframe}
                    className="h-7 px-2.5 rounded-lg voomcut-gradient text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer hover:opacity-95"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Key All</span>
                  </button>
                  {onOpenGraphEditor && (
                    <button
                      type="button"
                      onClick={onOpenGraphEditor}
                      title="Open Bezier Graph Editor overlay on video canvas"
                      className="h-7 px-2 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-white/75 hover:text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <TrendingUp className="w-3 h-3 text-[#FF1E8A]" />
                      <span>Graph</span>
                    </button>
                  )}
                  {sortedKfs.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClip(clip.id, (c) => ({...c, keyframes: []}), true)
                      }
                      title="Clear all keyframes"
                      aria-label="Clear all keyframes"
                      className="w-7 h-7 rounded-lg bg-[#09090D] border border-white/15 flex items-center justify-center text-white/60 hover:text-[#FF1E8A] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* 4 Independent Parameter Dope-Sheet Rows */}
              <div className="space-y-2">
                {channelTracks.map((track) => {
                  const ChannelIcon = track.icon;
                  const channelKfs = sortedKfs.filter((k) =>
                    keyframeHasChannel(k, track.channel)
                  );
                  const activeAtPlayhead = hasChannelAtPlayhead(track.channel);
                  const playheadPct =
                    (localOffset / Math.max(0.01, clip.duration)) * 100;

                  return (
                    <div
                      key={track.channel}
                      className="rounded-xl bg-[#14141C] border border-white/15 p-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <ChannelIcon className="w-3.5 h-3.5 text-[#FF1E8A] shrink-0" />
                          <span className="text-[11px] font-semibold text-white">
                            {track.label}
                          </span>
                          <span className="text-[10px] font-mono-tabular text-white/60 truncate">
                            {track.readout}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {channelKfs.length > 0 && (
                            <span className="text-[9px] font-mono-tabular text-[#FF85C0] bg-[#FF2E93]/20 px-1.5 py-0.5 rounded font-semibold">
                              {channelKfs.length}
                            </span>
                          )}
                          <KeyframeDiamondButton
                            active={activeAtPlayhead}
                            hasAny={channelKfs.length > 0}
                            onClick={() => toggleChannelAtPlayhead(track.channel)}
                            title={`${activeAtPlayhead ? 'Remove' : 'Add'} ${track.label} keyframe`}
                          />
                        </div>
                      </div>

                      {/* Interactive Mini Dope-Sheet Timeline Track */}
                      <div
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const ratio = Math.max(
                            0,
                            Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))
                          );
                          onScrub(
                            clip.startTime +
                              Math.round(ratio * clip.duration * 100) / 100
                          );
                        }}
                        className="relative h-5 rounded-md bg-[#09090D] border border-white/15 cursor-pointer select-none overflow-hidden"
                      >
                        {/* Connecting span bar if >= 2 keyframes */}
                        {channelKfs.length >= 2 && (
                          <div
                            style={{
                              left: `${(channelKfs[0].timeOffset / Math.max(0.01, clip.duration)) * 100}%`,
                              right: `${
                                100 -
                                (channelKfs[channelKfs.length - 1].timeOffset /
                                  Math.max(0.01, clip.duration)) *
                                  100
                              }%`,
                            }}
                            className="absolute top-1/2 -translate-y-1/2 h-[2px] voomcut-gradient opacity-55 pointer-events-none"
                          />
                        )}

                        {/* Playhead indicator */}
                        <div
                          style={{left: `${playheadPct}%`}}
                          className="absolute inset-y-0 w-[1.5px] bg-[#FF1E8A]/80 pointer-events-none z-10"
                        />

                        {/* Draggable Keyframe Diamonds */}
                        {channelKfs.map((kf) => {
                          const pct =
                            (kf.timeOffset / Math.max(0.01, clip.duration)) * 100;
                          const isAtHead = Math.abs(kf.timeOffset - localOffset) <= 0.08;
                          const isSel = selectedKfId === kf.id;
                          return (
                            <button
                              key={`${track.channel}-${kf.id}`}
                              type="button"
                              onPointerDown={(e) =>
                                startTrackDiamondDrag(e, kf.id, kf.timeOffset)
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                if (e.shiftKey || e.altKey) {
                                  toggleChannelAtPlayhead(track.channel);
                                }
                              }}
                              title={`${track.label} @ +${kf.timeOffset.toFixed(2)}s (Drag horizontally to retime)`}
                              style={{left: `${pct}%`}}
                              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 border z-20 cursor-ew-resize touch-none transition-transform ${
                                isAtHead || isSel
                                  ? 'voomcut-gradient border-white scale-115 shadow-[0_0_6px_rgba(255,46,147,0.75)]'
                                  : 'bg-[#FF5CAA] border-white hover:scale-125'
                              }`}
                            />
                          );
                        })}
                      </div>

                      {/* Inline Quick Value Sliders per Channel */}
                      {track.channel === 'position' && (
                        <div className="grid grid-cols-2 gap-2 pt-0.5">
                          <label className="flex items-center gap-1.5 text-[10px] text-white/75">
                            <span className="w-3 font-semibold text-white">X</span>
                            <input
                              type="range"
                              min={-100}
                              max={100}
                              value={Math.round(displayTransform.x)}
                              onChange={(e) =>
                                updateTransform({x: Number(e.target.value)}, false)
                              }
                              onPointerUp={(e) =>
                                updateChannelValueWithAutoKey('position', {
                                  x: Number((e.target as HTMLInputElement).value),
                                })
                              }
                              aria-label="Keyframe Position X"
                              className="voomcut-slider flex-1"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-[10px] text-white/75">
                            <span className="w-3 font-semibold text-white">Y</span>
                            <input
                              type="range"
                              min={-100}
                              max={100}
                              value={Math.round(displayTransform.y)}
                              onChange={(e) =>
                                updateTransform({y: Number(e.target.value)}, false)
                              }
                              onPointerUp={(e) =>
                                updateChannelValueWithAutoKey('position', {
                                  y: Number((e.target as HTMLInputElement).value),
                                })
                              }
                              aria-label="Keyframe Position Y"
                              className="voomcut-slider flex-1"
                            />
                          </label>
                        </div>
                      )}

                      {track.channel === 'scale' && (
                        <input
                          type="range"
                          min={10}
                          max={300}
                          value={Math.round(displayTransform.scale * 100)}
                          onChange={(e) =>
                            updateTransform(
                              {scale: Number(e.target.value) / 100},
                              false
                            )
                          }
                          onPointerUp={(e) =>
                            updateChannelValueWithAutoKey('scale', {
                              scale:
                                Number((e.target as HTMLInputElement).value) / 100,
                            })
                          }
                          aria-label="Keyframe Scale"
                          className="voomcut-slider w-full"
                        />
                      )}

                      {track.channel === 'rotation' && (
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={Math.round(displayTransform.rotation)}
                          onChange={(e) =>
                            updateTransform({rotation: Number(e.target.value)}, false)
                          }
                          onPointerUp={(e) =>
                            updateChannelValueWithAutoKey('rotation', {
                              rotation: Number((e.target as HTMLInputElement).value),
                            })
                          }
                          aria-label="Keyframe Rotation"
                          className="voomcut-slider w-full"
                        />
                      )}

                      {track.channel === 'opacity' && (
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(displayTransform.opacity * 100)}
                          onChange={(e) =>
                            updateTransform(
                              {opacity: Number(e.target.value) / 100},
                              false
                            )
                          }
                          onPointerUp={(e) =>
                            updateChannelValueWithAutoKey('opacity', {
                              opacity:
                                Number((e.target as HTMLInputElement).value) / 100,
                            })
                          }
                          aria-label="Keyframe Opacity"
                          className="voomcut-slider w-full"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Visual Easing Curve Graph + Custom Ease-In / Ease-Out / Bounce Presets */}
              <div className="rounded-xl bg-[#14141C] border border-white/15 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-white block">
                      Segment Easing Curve
                    </span>
                    <span className="text-[10px] text-white/60 block truncate">
                      {activeKf
                        ? `Editing keyframe at +${activeKf.timeOffset.toFixed(2)}s`
                        : 'Default curve for next keyframes'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {sortedKfs.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetBezier =
                            activeEasing === 'bezier'
                              ? activeKf?.bezier ?? getDefaultBezierHandles('bezier')
                              : undefined;
                          onUpdateClip(
                            clip.id,
                            (c) => ({
                              ...c,
                              keyframes: c.keyframes.map((k) => ({
                                ...k,
                                easing: activeEasing,
                                ...(targetBezier ? {bezier: targetBezier} : {}),
                              })),
                            }),
                            true
                          );
                        }}
                        title="Apply active easing curve to all keyframes on this clip"
                        className="h-7 px-2 rounded-md bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-[9.5px] font-semibold text-white/75 hover:text-white cursor-pointer transition-colors"
                      >
                        Apply All
                      </button>
                    )}
                    <svg
                      width={64}
                      height={30}
                      viewBox="0 0 64 30"
                      className="rounded-md bg-[#09090D] border border-white/15 shrink-0"
                    >
                      <line
                        x1={4}
                        y1={24}
                        x2={60}
                        y2={8}
                        stroke="rgba(255,255,255,0.18)"
                        strokeWidth={1}
                        strokeDasharray="2 2"
                      />
                      <path
                        d={curvePathPoints}
                        fill="none"
                        stroke="#FF1E8A"
                        strokeWidth={1.8}
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>

                {/* Compact Easing Category Switcher */}
                <div className="grid grid-cols-5 gap-1">
                  {(['All', 'Ease In', 'Ease Out', 'Bounce', 'Basic'] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setEasingCategory(cat)}
                        className={`h-6 rounded-md text-[9.5px] font-medium cursor-pointer transition-colors ${
                          easingCategory === cat
                            ? 'bg-[#FF2E93]/20 border border-[#FF2E93] text-white font-semibold'
                            : 'bg-[#09090D] border border-white/15 text-white/60 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>

                {/* Easing Curve Preset Grid with Live Mini SVG Curves */}
                <div className="grid grid-cols-3 gap-1">
                  {EASING_CURVES.filter(
                    (curve) =>
                      easingCategory === 'All' || curve.category === easingCategory
                  ).map((curve) => {
                    const isSelected = activeEasing === curve.id;
                    const miniPath = Array.from({length: 17})
                      .map((_, i) => {
                        const t = i / 16;
                        const v = Math.max(
                          -0.18,
                          Math.min(1.25, evaluateEasing(t, curve.id, curve.bezier))
                        );
                        const x = 2 + t * 20;
                        const y = 13 - v * 9;
                        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ');
                    return (
                      <button
                        key={curve.id}
                        type="button"
                        onClick={() => {
                          setDefaultEasing(curve.id);
                          const nextBezier =
                            curve.id === 'bezier'
                              ? activeKf?.bezier ?? getDefaultBezierHandles('bezier')
                              : curve.bezier;
                          if (activeKf) {
                            onUpdateClip(
                              clip.id,
                              (c) => ({
                                ...c,
                                keyframes: c.keyframes.map((k) =>
                                  k.id === activeKf.id
                                    ? {
                                        ...k,
                                        easing: curve.id,
                                        ...(nextBezier ? {bezier: nextBezier} : {}),
                                      }
                                    : k
                                ),
                              }),
                              true
                            );
                          } else if (sortedKfs.length > 0) {
                            const lastId = sortedKfs[sortedKfs.length - 1].id;
                            onUpdateClip(
                              clip.id,
                              (c) => ({
                                ...c,
                                keyframes: c.keyframes.map((k) =>
                                  k.id === lastId
                                    ? {
                                        ...k,
                                        easing: curve.id,
                                        ...(nextBezier ? {bezier: nextBezier} : {}),
                                      }
                                    : k
                                ),
                              }),
                              true
                            );
                          }
                        }}
                        className={`h-8 px-1.5 rounded-lg border flex items-center gap-1.5 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                            : 'bg-[#09090D] border-white/15 text-white/75 hover:text-white'
                        }`}
                      >
                        <svg
                          width={24}
                          height={16}
                          viewBox="0 0 24 16"
                          className="shrink-0 opacity-90"
                        >
                          <path
                            d={miniPath}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={1.5}
                            strokeLinecap="round"
                          />
                        </svg>
                        <span className="text-[9.5px] font-medium truncate">
                          {curve.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Cubic-Bezier Fine-Tune Handles when Custom Bezier is selected */}
                {activeEasing === 'bezier' && (() => {
                  const bezierVals =
                    activeKf?.bezier ?? getDefaultBezierHandles('bezier');
                  const updateBezierPoint = (
                    idx: 0 | 1 | 2 | 3,
                    val: number,
                    commit: boolean
                  ) => {
                    const next: [number, number, number, number] = [
                      bezierVals[0],
                      bezierVals[1],
                      bezierVals[2],
                      bezierVals[3],
                    ];
                    next[idx] = Math.round(val * 100) / 100;
                    const targetKfId =
                      activeKf?.id ?? sortedKfs[sortedKfs.length - 1]?.id;
                    if (!targetKfId) return;
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        keyframes: c.keyframes.map((k) =>
                          k.id === targetKfId
                            ? {...k, easing: 'bezier', bezier: next}
                            : k
                        ),
                      }),
                      commit
                    );
                  };
                  return (
                    <div className="pt-1.5 border-t border-white/15 grid grid-cols-2 gap-x-2.5 gap-y-1">
                      {(
                        [
                          {idx: 0 as const, label: 'In X1', min: 0, max: 1},
                          {idx: 1 as const, label: 'In Y1', min: -0.4, max: 1.5},
                          {idx: 2 as const, label: 'Out X2', min: 0, max: 1},
                          {idx: 3 as const, label: 'Out Y2', min: -0.4, max: 1.5},
                        ] as const
                      ).map((p) => (
                        <div key={p.label} className="space-y-0.5">
                          <div className="flex items-center justify-between text-[9px] font-mono-tabular">
                            <span className="text-white/60">{p.label}</span>
                            <span className="text-[#FF85C0] font-semibold">
                              {bezierVals[p.idx].toFixed(2)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={p.min}
                            max={p.max}
                            step={0.02}
                            value={bezierVals[p.idx]}
                            onChange={(e) =>
                              updateBezierPoint(p.idx, Number(e.target.value), false)
                            }
                            onPointerUp={(e) =>
                              updateBezierPoint(
                                p.idx,
                                Number((e.target as HTMLInputElement).value),
                                true
                              )
                            }
                            className="voomcut-slider w-full"
                          />
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* Quick Motion Presets */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-white/80 block">
                  Quick Motion Presets
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {KEYFRAME_MOTION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        const built = preset.build(clip);
                        onUpdateClip(
                          clip.id,
                          (c) => ({
                            ...c,
                            keyframes: built,
                          }),
                          true
                        );
                        onScrub(clip.startTime);
                      }}
                      title={preset.desc}
                      className="px-2 py-1.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-left cursor-pointer transition-colors"
                    >
                      <span className="text-[10px] font-semibold text-white block truncate">
                        {preset.label}
                      </span>
                      <span className="text-[9px] text-white/55 block truncate">
                        {preset.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {onTrackMotion &&
                (clip.track === 'overlay' ||
                  clip.type === 'text' ||
                  clip.type === 'shape' ||
                  clip.type === 'doodle') && (
                  <button
                    type="button"
                    disabled={trackingBusy}
                    onClick={async () => {
                      setTrackingBusy(true);
                      try {
                        await onTrackMotion(clip.id);
                      } finally {
                        setTrackingBusy(false);
                      }
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {trackingBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF1E8A]" />
                    ) : (
                      <Crosshair className="w-3.5 h-3.5 text-[#FF1E8A]" />
                    )}
                    <span>
                      {trackingBusy ? 'Tracking Motion...' : 'Auto-Track Main Subject'}
                    </span>
                  </button>
                )}

              {/* Keyframe Timestamp List */}
              {sortedKfs.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-white/80 block">
                    Keyframes ({sortedKfs.length})
                  </span>
                  <div className="space-y-1.5">
                    {sortedKfs.map((kf) => {
                      const channels = TRANSFORM_KEYFRAME_CHANNELS.filter((ch) =>
                        keyframeHasChannel(kf, ch)
                      );
                      const isAtHead = Math.abs(kf.timeOffset - localOffset) <= 0.08;
                      return (
                        <div
                          key={kf.id}
                          className={`rounded-lg bg-[#14141C] border p-2 flex items-center justify-between gap-2 ${
                            isAtHead || selectedKfId === kf.id
                              ? 'border-[#FF2E93]'
                              : 'border-white/15'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedKfId(kf.id);
                              onScrub(clip.startTime + kf.timeOffset);
                            }}
                            className="text-left min-w-0 flex-1 cursor-pointer flex items-center gap-2"
                          >
                            <span className="w-2 h-2 rotate-45 voomcut-gradient shrink-0" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[11px] font-mono-tabular text-[#FF85C0] font-semibold">
                                  +{formatTimecode(kf.timeOffset)}
                                </span>
                                {channels.map((ch) => (
                                  <span
                                    key={ch}
                                    className="px-1 py-0.2 rounded bg-[#FF2E93]/20 text-[9px] text-white font-medium uppercase"
                                  >
                                    {ch === 'position'
                                      ? 'Pos'
                                      : ch === 'scale'
                                        ? 'Scale'
                                        : ch === 'rotation'
                                          ? 'Rot'
                                          : 'Op'}
                                  </span>
                                ))}
                              </div>
                              <p className="text-[10px] font-mono-tabular text-white/60 truncate">
                                {Math.round(kf.scale * 100)}% · {Math.round(kf.x)},
                                {Math.round(kf.y)} · {Math.round(kf.rotation ?? 0)}° ·{' '}
                                {Math.round(kf.opacity * 100)}%
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onUpdateClip(
                                clip.id,
                                (c) => ({
                                  ...c,
                                  keyframes: c.keyframes.filter(
                                    (item) => item.id !== kf.id
                                  ),
                                }),
                                true
                              )
                            }
                            aria-label="Delete keyframe"
                            className="w-6 h-6 rounded flex items-center justify-center text-white/60 hover:text-[#FF1E8A] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}

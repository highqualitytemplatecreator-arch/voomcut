import type {
  BezierControlPoints,
  ClipKeyframe,
  ClipTransform,
  EasingType,
  KeyframeChannel,
  TimelineClip,
} from '../types/editor';
import {generateId} from './timecode';
import {evaluateEasing} from './transitions';

export const TRANSFORM_KEYFRAME_CHANNELS: KeyframeChannel[] = [
  'position',
  'scale',
  'rotation',
  'opacity',
];

export const ALL_KEYFRAME_CHANNELS: KeyframeChannel[] = [
  'position',
  'scale',
  'rotation',
  'opacity',
  'filter',
  'blur',
];

const KEYFRAME_MATCH_EPSILON = 0.08;

export function keyframeHasChannel(
  kf: ClipKeyframe,
  channel: KeyframeChannel
): boolean {
  if (!kf.channels || kf.channels.length === 0) {
    if (channel === 'filter') return kf.filterIntensity !== undefined;
    if (channel === 'blur') return kf.blur !== undefined;
    return true;
  }
  return kf.channels.includes(channel);
}

export function getKeyframeChannels(kf: ClipKeyframe): KeyframeChannel[] {
  if (kf.channels && kf.channels.length > 0) return kf.channels;
  const list: KeyframeChannel[] = ['position', 'scale', 'rotation', 'opacity'];
  if (kf.filterIntensity !== undefined) list.push('filter');
  if (kf.blur !== undefined) list.push('blur');
  return list;
}

export function clampLocalOffset(clip: TimelineClip, playhead: number): number {
  return Math.max(
    0,
    Math.min(clip.duration, Math.round((playhead - clip.startTime) * 100) / 100)
  );
}

export function getKeyframeAtTime(
  keyframes: ClipKeyframe[],
  localOffset: number,
  channel?: KeyframeChannel
): ClipKeyframe | undefined {
  return keyframes.find(
    (k) =>
      Math.abs(k.timeOffset - localOffset) <= KEYFRAME_MATCH_EPSILON &&
      (!channel || keyframeHasChannel(k, channel))
  );
}

export function hasAnyChannelKeyframe(
  keyframes: ClipKeyframe[],
  channel: KeyframeChannel
): boolean {
  return keyframes.some((k) => keyframeHasChannel(k, channel));
}

function interpolateSingleChannel(
  sorted: ClipKeyframe[],
  localTime: number,
  channel: KeyframeChannel,
  getter: (k: ClipKeyframe) => number,
  fallback: number
): number {
  const keys = sorted.filter((k) => keyframeHasChannel(k, channel));
  if (keys.length === 0) return fallback;
  if (keys.length === 1 || localTime <= keys[0].timeOffset) {
    return getter(keys[0]);
  }
  const last = keys[keys.length - 1];
  if (localTime >= last.timeOffset) {
    return getter(last);
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (localTime >= a.timeOffset && localTime <= b.timeOffset) {
      const span = Math.max(0.0001, b.timeOffset - a.timeOffset);
      const rawT = (localTime - a.timeOffset) / span;
      const eased = evaluateEasing(
        rawT,
        b.easing ?? a.easing ?? 'ease-in-out',
        b.bezier ?? a.bezier
      );
      const va = getter(a);
      const vb = getter(b);
      return va + (vb - va) * eased;
    }
  }
  return fallback;
}

export interface InterpolatedProperties {
  transform: ClipTransform;
  filterIntensity: number;
  blur: number;
}

export function interpolateClipPropertiesEngine(
  clip: TimelineClip,
  playhead: number
): InterpolatedProperties {
  const baseTransform = clip.transform;
  const baseFilter = clip.filterPreset?.intensity ?? 100;
  const baseBlur = clip.adjustments.blur;

  if (!clip.keyframes || clip.keyframes.length === 0) {
    return {
      transform: baseTransform,
      filterIntensity: baseFilter,
      blur: baseBlur,
    };
  }

  const sorted = [...clip.keyframes].sort((a, b) => a.timeOffset - b.timeOffset);
  const localTime = Math.max(0, playhead - clip.startTime);

  const scale = interpolateSingleChannel(
    sorted,
    localTime,
    'scale',
    (k) => k.scale,
    baseTransform.scale
  );
  const x = interpolateSingleChannel(
    sorted,
    localTime,
    'position',
    (k) => k.x,
    baseTransform.x
  );
  const y = interpolateSingleChannel(
    sorted,
    localTime,
    'position',
    (k) => k.y,
    baseTransform.y
  );
  const rotation = interpolateSingleChannel(
    sorted,
    localTime,
    'rotation',
    (k) => k.rotation ?? baseTransform.rotation,
    baseTransform.rotation
  );
  const opacity = interpolateSingleChannel(
    sorted,
    localTime,
    'opacity',
    (k) => k.opacity,
    baseTransform.opacity
  );
  const filterIntensity = interpolateSingleChannel(
    sorted,
    localTime,
    'filter',
    (k) => k.filterIntensity ?? baseFilter,
    baseFilter
  );
  const blur = interpolateSingleChannel(
    sorted,
    localTime,
    'blur',
    (k) => k.blur ?? baseBlur,
    baseBlur
  );

  return {
    transform: {
      ...baseTransform,
      scale,
      x,
      y,
      rotation,
      opacity,
    },
    filterIntensity,
    blur,
  };
}

/**
 * Inserts or updates keyframe values for specific parameter channels at the playhead,
 * sampling current interpolated values cleanly for untouched parameters.
 */
export function upsertChannelKeyframeValues(
  clip: TimelineClip,
  playhead: number,
  targetChannels: KeyframeChannel[],
  overrides?: Partial<ClipKeyframe>,
  easing: EasingType = 'ease-in-out'
): ClipKeyframe[] {
  const offset = clampLocalOffset(clip, playhead);
  const currentInterp = interpolateClipPropertiesEngine(clip, playhead);
  const existing = clip.keyframes.find(
    (k) => Math.abs(k.timeOffset - offset) <= KEYFRAME_MATCH_EPSILON
  );

  const mergedChannels = Array.from(
    new Set<KeyframeChannel>([
      ...(existing ? getKeyframeChannels(existing) : []),
      ...targetChannels,
    ])
  );

  const nextKf: ClipKeyframe = {
    id: existing?.id ?? generateId('kf'),
    timeOffset: existing?.timeOffset ?? offset,
    scale: overrides?.scale ?? existing?.scale ?? currentInterp.transform.scale,
    x: overrides?.x ?? existing?.x ?? currentInterp.transform.x,
    y: overrides?.y ?? existing?.y ?? currentInterp.transform.y,
    opacity:
      overrides?.opacity ?? existing?.opacity ?? currentInterp.transform.opacity,
    rotation:
      overrides?.rotation ??
      existing?.rotation ??
      currentInterp.transform.rotation,
    filterIntensity:
      overrides?.filterIntensity ??
      existing?.filterIntensity ??
      currentInterp.filterIntensity,
    blur: overrides?.blur ?? existing?.blur ?? currentInterp.blur,
    easing: overrides?.easing ?? existing?.easing ?? easing,
    bezier: overrides?.bezier ?? existing?.bezier,
    channels: mergedChannels,
  };

  return [
    ...clip.keyframes.filter(
      (k) =>
        k.id !== nextKf.id &&
        Math.abs(k.timeOffset - offset) > KEYFRAME_MATCH_EPSILON
    ),
    nextKf,
  ].sort((a, b) => a.timeOffset - b.timeOffset);
}

/**
 * Toggles a single keyframe parameter channel (or all 4 transform channels) at playhead.
 * Removing a channel leaves other channels on the same timestamp intact.
 */
export function toggleChannelKeyframe(
  clip: TimelineClip,
  playhead: number,
  channel: KeyframeChannel | 'all',
  easing: EasingType = 'ease-in-out'
): ClipKeyframe[] {
  const offset = clampLocalOffset(clip, playhead);
  const existing = clip.keyframes.find(
    (k) => Math.abs(k.timeOffset - offset) <= KEYFRAME_MATCH_EPSILON
  );

  if (channel === 'all') {
    if (existing) {
      return clip.keyframes.filter((k) => k.id !== existing.id);
    }
    return upsertChannelKeyframeValues(
      clip,
      playhead,
      TRANSFORM_KEYFRAME_CHANNELS,
      undefined,
      easing
    );
  }

  if (existing && keyframeHasChannel(existing, channel)) {
    const remainingChannels = getKeyframeChannels(existing).filter(
      (c) => c !== channel
    );
    if (remainingChannels.length === 0) {
      return clip.keyframes.filter((k) => k.id !== existing.id);
    }
    return clip.keyframes.map((k) =>
      k.id === existing.id ? {...k, channels: remainingChannels} : k
    );
  }

  return upsertChannelKeyframeValues(clip, playhead, [channel], undefined, easing);
}

/**
 * Retimes a specific keyframe safely inside [0, clip.duration].
 */
export function retimeClipKeyframe(
  clip: TimelineClip,
  keyframeId: string,
  newOffset: number
): ClipKeyframe[] {
  const clamped = Math.max(
    0,
    Math.min(clip.duration, Math.round(newOffset * 100) / 100)
  );
  return clip.keyframes
    .map((k) => (k.id === keyframeId ? {...k, timeOffset: clamped} : k))
    .sort((a, b) => a.timeOffset - b.timeOffset);
}

export interface MotionPathSample {
  x: number;
  y: number;
  timeOffset: number;
  isKeyframe: boolean;
  keyframeId?: string;
}

/**
 * Samples the interpolated (x, y) motion path across clip duration when 2+ position
 * keyframes exist, plus keyframe dot coordinates for live canvas previewing.
 */
export function sampleClipMotionPath(
  clip: TimelineClip,
  steps = 28
): MotionPathSample[] {
  const posKeys = [...clip.keyframes]
    .filter((k) => keyframeHasChannel(k, 'position'))
    .sort((a, b) => a.timeOffset - b.timeOffset);

  if (posKeys.length < 2 || clip.duration <= 0) return [];

  const firstT = posKeys[0].timeOffset;
  const lastT = posKeys[posKeys.length - 1].timeOffset;
  const span = Math.max(0.01, lastT - firstT);
  const samples: MotionPathSample[] = [];

  for (let i = 0; i <= steps; i++) {
    const localT = firstT + (span * i) / steps;
    const interp = interpolateClipPropertiesEngine(clip, clip.startTime + localT);
    samples.push({
      x: interp.transform.x,
      y: interp.transform.y,
      timeOffset: localT,
      isKeyframe: false,
    });
  }

  for (const kf of posKeys) {
    samples.push({
      x: kf.x,
      y: kf.y,
      timeOffset: kf.timeOffset,
      isKeyframe: true,
      keyframeId: kf.id,
    });
  }

  return samples;
}

export type GraphChannelId = 'position' | 'scale' | 'rotation' | 'opacity';

export interface GraphChannelMeta {
  id: GraphChannelId;
  label: string;
  color: string;
  secondaryColor?: string;
  min: number;
  max: number;
  unit: string;
}

export const GRAPH_CHANNEL_META: Record<GraphChannelId, GraphChannelMeta> = {
  position: {
    id: 'position',
    label: 'Position',
    color: '#FF1E8A',
    secondaryColor: '#F9A8D4',
    min: -100,
    max: 100,
    unit: '%',
  },
  scale: {
    id: 'scale',
    label: 'Scale',
    color: '#FF2E93',
    min: 10,
    max: 300,
    unit: '%',
  },
  rotation: {
    id: 'rotation',
    label: 'Rotation',
    color: '#DB2777',
    min: -180,
    max: 180,
    unit: '°',
  },
  opacity: {
    id: 'opacity',
    label: 'Opacity',
    color: '#A855F7',
    min: 0,
    max: 100,
    unit: '%',
  },
};

export interface BezierPresetOption {
  id: string;
  label: string;
  easing: EasingType;
  bezier: BezierControlPoints;
}

export const BEZIER_QUICK_PRESETS: BezierPresetOption[] = [
  {id: 'linear', label: 'Linear', easing: 'linear', bezier: [0, 0, 1, 1]},
  {id: 'ease-in-quad', label: 'In Gentle', easing: 'ease-in-quad', bezier: [0.11, 0, 0.5, 0]},
  {id: 'ease-in', label: 'Ease In', easing: 'ease-in', bezier: [0.42, 0, 1, 1]},
  {id: 'ease-in-expo', label: 'In Snap', easing: 'ease-in-expo', bezier: [0.7, 0, 0.84, 0]},
  {id: 'ease-out-quad', label: 'Out Gentle', easing: 'ease-out-quad', bezier: [0.5, 1, 0.89, 1]},
  {id: 'ease-out', label: 'Ease Out', easing: 'ease-out', bezier: [0, 0, 0.58, 1]},
  {id: 'ease-out-expo', label: 'Out Snap', easing: 'ease-out-expo', bezier: [0.16, 1, 0.3, 1]},
  {
    id: 'ease-in-out',
    label: 'Ease I/O',
    easing: 'ease-in-out',
    bezier: [0.42, 0, 0.58, 1],
  },
  {
    id: 'ease-back-out',
    label: 'Overshoot',
    easing: 'ease-back-out',
    bezier: [0.34, 1.56, 0.64, 1],
  },
  {id: 'bounce-soft', label: 'Soft Bounce', easing: 'bounce-soft', bezier: [0.3, 1.2, 0.5, 1]},
  {id: 'bounce', label: 'Bounce', easing: 'bounce', bezier: [0.3, 1.35, 0.5, 1]},
  {id: 'elastic-bounce', label: 'Elastic', easing: 'elastic-bounce', bezier: [0.22, 1.45, 0.45, 1]},
];

export function getGraphChannelDisplayValue(
  clip: TimelineClip,
  channel: GraphChannelId,
  playhead: number
): number {
  const interp = interpolateClipPropertiesEngine(clip, playhead);
  switch (channel) {
    case 'position':
      return Math.round(interp.transform.x);
    case 'scale':
      return Math.round(interp.transform.scale * 100);
    case 'rotation':
      return Math.round(interp.transform.rotation);
    case 'opacity':
      return Math.round(interp.transform.opacity * 100);
  }
}

export function getKeyframeChannelDisplayValue(
  kf: ClipKeyframe,
  channel: GraphChannelId
): number {
  switch (channel) {
    case 'position':
      return Math.round(kf.x);
    case 'scale':
      return Math.round(kf.scale * 100);
    case 'rotation':
      return Math.round(kf.rotation ?? 0);
    case 'opacity':
      return Math.round(kf.opacity * 100);
  }
}

export function patchKeyframeChannelValue(
  kf: ClipKeyframe,
  channel: GraphChannelId,
  displayVal: number
): Partial<ClipKeyframe> {
  const meta = GRAPH_CHANNEL_META[channel];
  const clamped = Math.max(meta.min, Math.min(meta.max, displayVal));
  switch (channel) {
    case 'position':
      return {x: Math.round(clamped * 10) / 10};
    case 'scale':
      return {scale: Math.round((clamped / 100) * 100) / 100};
    case 'rotation':
      return {rotation: Math.round(clamped)};
    case 'opacity':
      return {opacity: Math.round((clamped / 100) * 100) / 100};
  }
}

export interface GraphCurveSample {
  timeOffset: number;
  value: number;
  secondaryValue?: number;
}

/**
 * Samples a continuous curve across [0, clip.duration] for any transform channel,
 * reflecting the real easing / cubic-bezier handles between keyframes.
 */
export function sampleChannelGraphCurve(
  clip: TimelineClip,
  channel: GraphChannelId,
  steps = 64
): GraphCurveSample[] {
  const dur = Math.max(0.1, clip.duration);
  const out: GraphCurveSample[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (dur * i) / steps;
    const interp = interpolateClipPropertiesEngine(clip, clip.startTime + t);
    if (channel === 'position') {
      out.push({
        timeOffset: t,
        value: interp.transform.x,
        secondaryValue: interp.transform.y,
      });
    } else if (channel === 'scale') {
      out.push({timeOffset: t, value: interp.transform.scale * 100});
    } else if (channel === 'rotation') {
      out.push({timeOffset: t, value: interp.transform.rotation});
    } else {
      out.push({timeOffset: t, value: interp.transform.opacity * 100});
    }
  }
  return out;
}

export interface KeyframePresetDef {
  id: string;
  label: string;
  desc: string;
  build: (clip: TimelineClip) => ClipKeyframe[];
}

export const KEYFRAME_MOTION_PRESETS: KeyframePresetDef[] = [
  {
    id: 'ken-burns-in',
    label: 'Slow Push',
    desc: '1.0x → 1.24x ease-in-out scale',
    build: (clip) => [
      {
        id: generateId('kf'),
        timeOffset: 0,
        scale: 1,
        x: clip.transform.x,
        y: clip.transform.y,
        opacity: clip.transform.opacity,
        rotation: clip.transform.rotation,
        easing: 'ease-in-out',
        channels: ['scale'],
      },
      {
        id: generateId('kf'),
        timeOffset: Math.round(clip.duration * 100) / 100,
        scale: 1.24,
        x: clip.transform.x,
        y: clip.transform.y,
        opacity: clip.transform.opacity,
        rotation: clip.transform.rotation,
        easing: 'ease-in-out',
        channels: ['scale'],
      },
    ],
  },
  {
    id: 'slide-pan',
    label: 'Slide In',
    desc: 'Smooth left-to-center glide + fade',
    build: (clip) => [
      {
        id: generateId('kf'),
        timeOffset: 0,
        scale: clip.transform.scale,
        x: -36,
        y: clip.transform.y,
        opacity: 0.15,
        rotation: clip.transform.rotation,
        easing: 'ease-out',
        channels: ['position', 'opacity'],
      },
      {
        id: generateId('kf'),
        timeOffset: Math.min(clip.duration, Math.round(clip.duration * 0.45 * 100) / 100),
        scale: clip.transform.scale,
        x: 0,
        y: clip.transform.y,
        opacity: 1,
        rotation: clip.transform.rotation,
        easing: 'ease-out',
        channels: ['position', 'opacity'],
      },
    ],
  },
  {
    id: 'fade-in-out',
    label: 'Fade Arc',
    desc: '0% → 100% → 0% opacity envelope',
    build: (clip) => [
      {
        id: generateId('kf'),
        timeOffset: 0,
        scale: clip.transform.scale,
        x: clip.transform.x,
        y: clip.transform.y,
        opacity: 0,
        rotation: clip.transform.rotation,
        easing: 'ease-out',
        channels: ['opacity'],
      },
      {
        id: generateId('kf'),
        timeOffset: Math.round(clip.duration * 0.25 * 100) / 100,
        scale: clip.transform.scale,
        x: clip.transform.x,
        y: clip.transform.y,
        opacity: 1,
        rotation: clip.transform.rotation,
        easing: 'ease-in-out',
        channels: ['opacity'],
      },
      {
        id: generateId('kf'),
        timeOffset: Math.round(clip.duration * 0.78 * 100) / 100,
        scale: clip.transform.scale,
        x: clip.transform.x,
        y: clip.transform.y,
        opacity: 1,
        rotation: clip.transform.rotation,
        easing: 'ease-in',
        channels: ['opacity'],
      },
      {
        id: generateId('kf'),
        timeOffset: Math.round(clip.duration * 100) / 100,
        scale: clip.transform.scale,
        x: clip.transform.x,
        y: clip.transform.y,
        opacity: 0,
        rotation: clip.transform.rotation,
        easing: 'ease-in',
        channels: ['opacity'],
      },
    ],
  },
  {
    id: 'pop-spin',
    label: 'Spin Pop',
    desc: 'Bounce scale & -18° → 0° twist',
    build: (clip) => [
      {
        id: generateId('kf'),
        timeOffset: 0,
        scale: 0.45,
        x: clip.transform.x,
        y: clip.transform.y,
        opacity: 0,
        rotation: -18,
        easing: 'bounce',
        channels: ['scale', 'rotation', 'opacity'],
      },
      {
        id: generateId('kf'),
        timeOffset: Math.min(clip.duration, Math.round(clip.duration * 0.38 * 100) / 100),
        scale: 1,
        x: clip.transform.x,
        y: clip.transform.y,
        opacity: 1,
        rotation: 0,
        easing: 'bounce',
        channels: ['scale', 'rotation', 'opacity'],
      },
    ],
  },
  {
    id: 'float-orbit',
    label: 'Float Orbit',
    desc: 'Diagonal drift with gentle tilt',
    build: (clip) => [
      {
        id: generateId('kf'),
        timeOffset: 0,
        scale: 1.06,
        x: -10,
        y: 6,
        opacity: 1,
        rotation: -4,
        easing: 'ease-in-out',
        channels: ['position', 'scale', 'rotation'],
      },
      {
        id: generateId('kf'),
        timeOffset: Math.round(clip.duration * 0.5 * 100) / 100,
        scale: 1.14,
        x: 10,
        y: -6,
        opacity: 1,
        rotation: 4,
        easing: 'ease-in-out',
        channels: ['position', 'scale', 'rotation'],
      },
      {
        id: generateId('kf'),
        timeOffset: Math.round(clip.duration * 100) / 100,
        scale: 1.06,
        x: -6,
        y: 2,
        opacity: 1,
        rotation: -2,
        easing: 'ease-in-out',
        channels: ['position', 'scale', 'rotation'],
      },
    ],
  },
  {
    id: 'zoom-reveal',
    label: 'Zoom Out',
    desc: 'Dramatic 1.6x → 1.0x pullback',
    build: (clip) => [
      {
        id: generateId('kf'),
        timeOffset: 0,
        scale: 1.6,
        x: clip.transform.x,
        y: clip.transform.y,
        opacity: 0.25,
        rotation: clip.transform.rotation,
        easing: 'ease-out',
        channels: ['scale', 'opacity'],
      },
      {
        id: generateId('kf'),
        timeOffset: Math.min(clip.duration, Math.round(clip.duration * 0.55 * 100) / 100),
        scale: 1,
        x: clip.transform.x,
        y: clip.transform.y,
        opacity: 1,
        rotation: clip.transform.rotation,
        easing: 'ease-out',
        channels: ['scale', 'opacity'],
      },
    ],
  },
];

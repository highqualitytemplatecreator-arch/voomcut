import {
  type AspectRatio,
  type BlendMode,
  type CanvasFrameSettings,
  type ClipAdjustments,
  type ClipMask,
  type ClipShapeStyle,
  type ClipTransform,
  type ClipVideoEffects,
  DEFAULT_CANVAS_FRAME,
  type DoodleStroke,
  HSL_CHANNELS,
  type HslMixer,
  type MediaAsset,
  type TimelineClip,
  type TransitionType,
} from '../types/editor';
import {type FilterLutPreset, getFilterPresetById} from './filters';
import {
  type EffectPresetDef,
  getAnimationPresetById,
  getEffectPresetById,
} from './presetsCatalog';
import {interpolateClipPropertiesEngine} from './keyframes';
import {evaluateEasing, getTransitionMeta} from './transitions';

export interface LoadedMediaEntry {
  asset: MediaAsset;
  url: string;
  isObjectUrl: boolean;
  image?: HTMLImageElement;
  video?: HTMLVideoElement;
  audio?: HTMLAudioElement;
  proxyUrl?: string;
  proxyIsObjectUrl?: boolean;
  proxyImage?: HTMLImageElement;
  proxyVideo?: HTMLVideoElement;
  usingProxy?: boolean;
}

export interface InterpolatedClipValues {
  transform: ClipTransform;
  filterIntensity: number;
  blur: number;
}

// Reusable scratch canvases to prevent per-frame GC stalls
let scratchCanvas: HTMLCanvasElement | null = null;
let scratchCtx: CanvasRenderingContext2D | null = null;
let doodleCanvas: HTMLCanvasElement | null = null;
let doodleCtx: CanvasRenderingContext2D | null = null;
let layerCanvas: HTMLCanvasElement | null = null;
let layerCtx: CanvasRenderingContext2D | null = null;
let maskCanvas: HTMLCanvasElement | null = null;
let maskCtx: CanvasRenderingContext2D | null = null;
let transCanvasA: HTMLCanvasElement | null = null;
let transCtxA: CanvasRenderingContext2D | null = null;
let transCanvasB: HTMLCanvasElement | null = null;
let transCtxB: CanvasRenderingContext2D | null = null;

function ensureBuffer(
  existingCanvas: HTMLCanvasElement | null,
  existingCtx: CanvasRenderingContext2D | null,
  w: number,
  h: number,
  willReadFrequently = false
): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  let c = existingCanvas;
  let cx = existingCtx;
  if (!c) {
    c = document.createElement('canvas');
    cx = c.getContext('2d', willReadFrequently ? {willReadFrequently: true} : undefined);
  }
  if (!cx) return null;
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return [c, cx];
}

function getScratch(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  const res = ensureBuffer(scratchCanvas, scratchCtx, w, h, true);
  if (!res) return null;
  scratchCanvas = res[0];
  scratchCtx = res[1];
  return res;
}

function getDoodleBuffer(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  const res = ensureBuffer(doodleCanvas, doodleCtx, w, h);
  if (!res) return null;
  doodleCanvas = res[0];
  doodleCtx = res[1];
  return res;
}

function getLayerBuffer(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  const res = ensureBuffer(layerCanvas, layerCtx, w, h);
  if (!res) return null;
  layerCanvas = res[0];
  layerCtx = res[1];
  return res;
}

function getMaskBuffer(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  const res = ensureBuffer(maskCanvas, maskCtx, w, h);
  if (!res) return null;
  maskCanvas = res[0];
  maskCtx = res[1];
  return res;
}

const cutoutMaskCache = new Map<string, HTMLImageElement>();

function getCutoutMaskImage(dataUrl: string): HTMLImageElement | null {
  if (typeof Image === 'undefined' || !dataUrl) return null;
  const cached = cutoutMaskCache.get(dataUrl);
  if (cached) return cached;
  const img = new Image();
  img.src = dataUrl;
  if (cutoutMaskCache.size > 40) {
    const firstKey = cutoutMaskCache.keys().next().value;
    if (firstKey) cutoutMaskCache.delete(firstKey);
  }
  cutoutMaskCache.set(dataUrl, img);
  return img;
}

function getTransBuffers(
  w: number,
  h: number
): [
  HTMLCanvasElement,
  CanvasRenderingContext2D,
  HTMLCanvasElement,
  CanvasRenderingContext2D,
] | null {
  const a = ensureBuffer(transCanvasA, transCtxA, w, h);
  const b = ensureBuffer(transCanvasB, transCtxB, w, h);
  if (!a || !b) return null;
  transCanvasA = a[0];
  transCtxA = a[1];
  transCanvasB = b[0];
  transCtxB = b[1];
  return [a[0], a[1], b[0], b[1]];
}

export function interpolateClipProperties(
  clip: TimelineClip,
  playhead: number
): InterpolatedClipValues {
  return interpolateClipPropertiesEngine(clip, playhead);
}

export function interpolateTransform(
  clip: TimelineClip,
  playhead: number
): ClipTransform {
  return interpolateClipProperties(clip, playhead).transform;
}

export function getActiveVisualClips(
  clips: TimelineClip[],
  playhead: number,
  includeHidden = false
): TimelineClip[] {
  const trackOrder: Record<TimelineClip['track'], number> = {
    main: 0,
    overlay: 1,
    text: 2,
    audio: -1,
    fx: -1,
  };

  return clips
    .filter(
      (c) =>
        c.track !== 'audio' &&
        c.track !== 'fx' &&
        c.type !== 'effect' &&
        c.type !== 'filter' &&
        (includeHidden || !c.hidden) &&
        playhead >= c.startTime - 0.001 &&
        playhead <= c.startTime + c.duration + 0.001
    )
    .sort((a, b) => {
      const zDiff =
        (a.zIndex ?? trackOrder[a.track] * 100) -
        (b.zIndex ?? trackOrder[b.track] * 100);
      if (zDiff !== 0) return zDiff;
      return trackOrder[a.track] - trackOrder[b.track];
    });
}

export function getActiveAdjustmentClips(
  clips: TimelineClip[],
  playhead: number,
  includeHidden = false
): TimelineClip[] {
  return clips
    .filter(
      (c) =>
        (c.track === 'fx' || c.type === 'effect' || c.type === 'filter') &&
        (includeHidden || !c.hidden) &&
        playhead >= c.startTime - 0.001 &&
        playhead <= c.startTime + c.duration + 0.001
    )
    .sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'filter' ? -1 : 1;
      }
      return a.startTime - b.startTime;
    });
}

function mapBlendMode(mode?: BlendMode): GlobalCompositeOperation {
  switch (mode) {
    case 'multiply':
      return 'multiply';
    case 'screen':
      return 'screen';
    case 'overlay':
      return 'overlay';
    case 'lighten':
      return 'lighten';
    case 'darken':
      return 'darken';
    case 'color-dodge':
      return 'color-dodge';
    case 'difference':
      return 'difference';
    case 'soft-light':
      return 'soft-light';
    default:
      return 'source-over';
  }
}

function hasHslEdits(hsl?: HslMixer): boolean {
  if (!hsl) return false;
  for (const ch of HSL_CHANNELS) {
    const v = hsl[ch.id];
    if (v && (v.h !== 0 || v.s !== 0 || v.l !== 0)) return true;
  }
  return false;
}

interface AnimationEvalResult {
  transform: ClipTransform;
  flashBoost: number;
  glitchIntensity: number;
  irisRatio: number | null;
  blurBoost: number;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c;
}

function applyClipAnimation(
  clip: TimelineClip,
  playhead: number,
  base: ClipTransform
): AnimationEvalResult {
  let transform = {...base};
  let flashBoost = 0;
  let glitchIntensity = 0;
  let irisRatio: number | null = null;
  let blurBoost = 0;

  const anim = clip.animation;
  if (!anim) {
    return {transform, flashBoost, glitchIntensity, irisRatio, blurBoost};
  }

  const localTime = Math.max(0, playhead - clip.startTime);
  const clipDur = Math.max(0.15, clip.duration);
  const remaining = Math.max(0, clipDur - localTime);

  // 1. IN ANIMATION
  if (anim.in && anim.in.id !== 'none') {
    const dur = Math.min(clipDur * 0.8, Math.max(0.15, anim.in.duration || 0.5));
    if (localTime < dur) {
      const p = Math.max(0, Math.min(1, localTime / dur));
      const e = easeOutCubic(p);
      switch (anim.in.id) {
        case 'fade-in':
          transform.opacity *= e;
          break;
        case 'pop-in': {
          const overshoot = p < 0.7 ? (p / 0.7) * 1.12 : 1.12 - ((p - 0.7) / 0.3) * 0.12;
          transform.scale *= Math.max(0.12, overshoot);
          transform.opacity *= Math.min(1, p * 2.2);
          break;
        }
        case 'bounce-in': {
          const damp = Math.exp(-5.2 * p) * Math.cos(p * Math.PI * 3.5);
          transform.scale *= Math.max(0.2, 1 - damp * 0.65);
          transform.opacity *= Math.min(1, p * 2.5);
          break;
        }
        case 'slide-up':
          transform.y += (1 - e) * 38;
          transform.opacity *= Math.min(1, p * 1.8);
          break;
        case 'slide-down':
          transform.y -= (1 - e) * 38;
          transform.opacity *= Math.min(1, p * 1.8);
          break;
        case 'slide-left':
          transform.x += (1 - e) * 52;
          transform.opacity *= Math.min(1, p * 1.8);
          break;
        case 'slide-right':
          transform.x -= (1 - e) * 52;
          transform.opacity *= Math.min(1, p * 1.8);
          break;
        case 'zoom-in-anim':
          transform.scale *= 0.45 + 0.55 * e;
          transform.opacity *= e;
          break;
        case 'spin-in':
          transform.rotation -= (1 - e) * 180;
          transform.scale *= 0.4 + 0.6 * e;
          transform.opacity *= Math.min(1, p * 1.6);
          break;
        case 'flash-in':
          flashBoost += (1 - e) * 130;
          transform.opacity *= Math.min(1, p * 2.4);
          break;
        case 'glitch-in':
          glitchIntensity = Math.max(glitchIntensity, (1 - p) * 0.85);
          transform.x += Math.sin(playhead * 55) * (1 - p) * 4.5;
          transform.opacity *= Math.min(1, p * 2.2);
          break;
        case 'iris-in':
          irisRatio = Math.max(0.03, e);
          break;
        case 'tilt-3d-in':
          transform.rotation += (1 - e) * 28;
          transform.scale *= 0.65 + 0.35 * e;
          transform.y += (1 - e) * 12;
          transform.opacity *= e;
          break;
        case 'shake-in':
          transform.x += Math.sin(playhead * 48) * (1 - e) * 5;
          transform.y += Math.cos(playhead * 52) * (1 - e) * 4;
          transform.scale *= 1 + (1 - e) * 0.14;
          break;
        case 'blur-in':
          blurBoost += (1 - e) * 16;
          transform.scale *= 1 + (1 - e) * 0.12;
          transform.opacity *= Math.min(1, p * 1.9);
          break;
        default: {
          const m = getAnimationPresetById(anim.in.id)?.motion;
          if (m) {
            if (m.dx) transform.x += (1 - e) * m.dx;
            if (m.dy) transform.y += (1 - e) * m.dy;
            if (m.rotDeg) transform.rotation += (1 - e) * m.rotDeg;
            if (m.scaleFrom !== undefined) {
              if (m.overshoot !== undefined && p < 0.7) {
                const sub = p / 0.7;
                transform.scale *= Math.max(0.08, m.scaleFrom + (m.overshoot - m.scaleFrom) * sub);
              } else if (m.overshoot !== undefined) {
                const sub = (p - 0.7) / 0.3;
                transform.scale *= Math.max(0.08, m.overshoot + (1 - m.overshoot) * sub);
              } else {
                transform.scale *= Math.max(0.08, m.scaleFrom + (1 - m.scaleFrom) * e);
              }
            }
            if (m.bounce) {
              const damp = Math.exp(-4.8 * p) * Math.cos(p * Math.PI * 3.2);
              transform.y -= Math.abs(damp) * 10;
              transform.scale *= Math.max(0.25, 1 - damp * 0.25);
            }
            if (m.opacityFrom !== undefined) {
              transform.opacity *= m.opacityFrom + (1 - m.opacityFrom) * Math.min(1, p * 1.6);
            }
            if (m.blurPx) blurBoost += (1 - e) * m.blurPx;
            if (m.flash) flashBoost += (1 - e) * m.flash;
            if (m.glitch) {
              glitchIntensity = Math.max(glitchIntensity, (1 - p) * m.glitch);
              transform.x += Math.sin(playhead * 55) * (1 - p) * 3.5;
            }
            if (m.iris) irisRatio = Math.max(0.03, e);
          }
          break;
        }
      }
    }
  }

  // 2. OUT ANIMATION
  if (anim.out && anim.out.id !== 'none') {
    const dur = Math.min(clipDur * 0.8, Math.max(0.15, anim.out.duration || 0.5));
    if (remaining < dur) {
      const p = Math.max(0, Math.min(1, 1 - remaining / dur)); // 0 -> 1 as exiting
      const e = easeInCubic(p);
      switch (anim.out.id) {
        case 'fade-out':
          transform.opacity *= 1 - e;
          break;
        case 'pop-out':
          transform.scale *= Math.max(0.05, 1 - e * 0.88);
          transform.opacity *= 1 - e;
          break;
        case 'slide-out-down':
          transform.y += e * 42;
          transform.opacity *= 1 - e * 0.85;
          break;
        case 'slide-out-up':
          transform.y -= e * 42;
          transform.opacity *= 1 - e * 0.85;
          break;
        case 'slide-out-left':
          transform.x -= e * 56;
          transform.opacity *= 1 - e * 0.85;
          break;
        case 'slide-out-right':
          transform.x += e * 56;
          transform.opacity *= 1 - e * 0.85;
          break;
        case 'zoom-out-anim':
          transform.scale *= Math.max(0.2, 1 - e * 0.65);
          transform.opacity *= 1 - e;
          break;
        case 'spin-out':
          transform.rotation += e * 180;
          transform.scale *= Math.max(0.15, 1 - e * 0.75);
          transform.opacity *= 1 - e;
          break;
        case 'flash-out':
          flashBoost += e * 135;
          transform.opacity *= 1 - e;
          break;
        case 'glitch-out':
          glitchIntensity = Math.max(glitchIntensity, p * 0.9);
          transform.x += Math.sin(playhead * 60) * p * 5;
          transform.opacity *= 1 - e;
          break;
        case 'iris-out':
          irisRatio = Math.max(0.02, 1 - e);
          break;
        case 'blur-out':
          blurBoost += e * 18;
          transform.scale *= 1 + e * 0.14;
          transform.opacity *= 1 - e;
          break;
        default: {
          const m = getAnimationPresetById(anim.out.id)?.motion;
          if (m) {
            if (m.dx) transform.x += e * m.dx;
            if (m.dy) transform.y += e * m.dy;
            if (m.rotDeg) transform.rotation += e * m.rotDeg;
            if (m.scaleTo !== undefined) {
              if (m.overshoot !== undefined && p < 0.35) {
                const sub = p / 0.35;
                transform.scale *= 1 + (m.overshoot - 1) * sub;
              } else {
                const base = m.overshoot ?? 1;
                const sub = m.overshoot !== undefined ? (p - 0.35) / 0.65 : e;
                transform.scale *= Math.max(0.04, base + (m.scaleTo - base) * sub);
              }
            }
            if (m.bounce) {
              const damp = Math.exp(-3.6 * p) * Math.cos(p * Math.PI * 2.8);
              transform.y += Math.abs(damp) * 9;
            }
            if (m.opacityFrom !== undefined) {
              transform.opacity *= 1 - (1 - m.opacityFrom) * e;
            } else {
              transform.opacity *= 1 - e;
            }
            if (m.blurPx) blurBoost += e * m.blurPx;
            if (m.flash) flashBoost += e * m.flash;
            if (m.glitch) {
              glitchIntensity = Math.max(glitchIntensity, p * m.glitch);
              transform.x += Math.sin(playhead * 58) * p * 4;
            }
            if (m.iris) irisRatio = Math.max(0.02, 1 - e);
          }
          break;
        }
      }
    }
  }

  // 3. COMBO ANIMATION (Continuous across clip duration)
  if (anim.combo && anim.combo.id !== 'none') {
    const norm = Math.max(0, Math.min(1, localTime / clipDur));
    switch (anim.combo.id) {
      case 'combo-pendulum':
        transform.rotation += Math.sin(norm * Math.PI * 4) * 7;
        break;
      case 'combo-bounce':
        transform.y -= Math.abs(Math.sin(norm * Math.PI * 4)) * 5.5;
        transform.scale *= 1 + Math.abs(Math.sin(norm * Math.PI * 4)) * 0.06;
        break;
      case 'combo-zoom-rock':
        transform.scale *= 1 + Math.sin(norm * Math.PI) * 0.14;
        transform.rotation += Math.sin(norm * Math.PI * 2) * 5;
        break;
      case 'combo-glitch-pulse':
        if (Math.sin(playhead * 19) > 0.72) {
          glitchIntensity = Math.max(glitchIntensity, 0.55);
          transform.x += Math.cos(playhead * 73) * 2.5;
        }
        break;
      case 'combo-glow-breathe':
        flashBoost += Math.pow(Math.sin(norm * Math.PI * 3), 2) * 28;
        break;
      case 'combo-wipe-loop':
        if (norm < 0.25) irisRatio = Math.max(0.05, norm / 0.25);
        else if (norm > 0.75) irisRatio = Math.max(0.05, (1 - norm) / 0.25);
        break;
      case 'combo-spin-pop':
        if (norm < 0.25) {
          const p = norm / 0.25;
          transform.rotation -= (1 - p) * 120;
          transform.scale *= 0.6 + 0.4 * p;
        } else if (norm > 0.75) {
          const p = (norm - 0.75) / 0.25;
          transform.rotation += p * 120;
          transform.scale *= Math.max(0.15, 1 - p * 0.8);
          transform.opacity *= 1 - p;
        }
        break;
      case 'combo-float':
        transform.y += Math.sin(norm * Math.PI * 4) * 3.8;
        transform.x += Math.cos(norm * Math.PI * 2) * 2.0;
        break;
      case 'combo-heartbeat': {
        const beat = Math.pow(Math.abs(Math.sin(norm * Math.PI * 6)), 6);
        transform.scale *= 1 + beat * 0.14;
        flashBoost += beat * 16;
        break;
      }
      case 'combo-vortex':
        transform.rotation += Math.sin(norm * Math.PI * 2) * 14;
        transform.scale *= 1.04 + Math.sin(norm * Math.PI * 2) * 0.12;
        break;
      case 'combo-elastic':
        transform.y -= Math.abs(Math.sin(norm * Math.PI * 3)) * 4.5;
        transform.rotation += Math.sin(norm * Math.PI * 6) * 3.5;
        break;
      default: {
        const m = getAnimationPresetById(anim.combo.id)?.motion;
        if (m) {
          const cycles = Math.max(1, m.cycles ?? 3);
          const wave = Math.sin(norm * Math.PI * 2 * cycles);
          const absWave = Math.abs(Math.sin(norm * Math.PI * cycles));
          if (m.dx) transform.x += wave * m.dx;
          if (m.dy) transform.y += wave * m.dy;
          if (m.rotDeg) transform.rotation += wave * m.rotDeg;
          if (m.scaleTo !== undefined) {
            const delta = m.scaleTo - 1;
            transform.scale *= Math.max(0.2, 1 + absWave * delta);
          }
          if (m.opacityFrom !== undefined) {
            transform.opacity *= m.opacityFrom + (1 - m.opacityFrom) * (0.5 + 0.5 * wave);
          }
          if (m.blurPx) blurBoost += absWave * m.blurPx;
          if (m.flash) flashBoost += Math.pow(absWave, 2) * m.flash;
          if (m.glitch && Math.sin(playhead * 21) > 0.6) {
            glitchIntensity = Math.max(glitchIntensity, m.glitch);
            transform.x += Math.cos(playhead * 67) * 2.5;
          }
          if (m.iris) {
            irisRatio = Math.max(0.25, 1 - absWave * 0.45);
          }
        }
        break;
      }
    }
  }

  return {transform, flashBoost, glitchIntensity, irisRatio, blurBoost};
}

function needsPixelGrading(
  clip: TimelineClip,
  preset: FilterLutPreset | undefined,
  intensity: number,
  glitchIntensity = 0
): boolean {
  const a = clip.adjustments;
  const fx = clip.videoEffects;
  const ep = clip.effectPreset;
  const epDef = ep && ep.intensity > 0 ? getEffectPresetById(ep.id) : undefined;
  if (glitchIntensity > 0.05) return true;
  if (clip.chromaKey?.enabled) return true;
  if (clip.videoQualityEnhanced || clip.aiHighlightApplied) return true;
  if (clip.aiRemixedStyle && clip.aiRemixedStyle !== 'none') return true;
  if (fx && (fx.neonEdge > 0 || fx.vhs > 0)) return true;
  if (epDef) {
    const p = epDef.params;
    if (
      p.vhs ||
      p.neonEdge ||
      p.rgbSplit ||
      p.clarity ||
      p.duotone ||
      p.posterize ||
      p.halftone ||
      p.shadowTint ||
      p.highlightTint
    ) {
      return true;
    }
  }
  if (
    a.highlights !== 0 ||
    a.shadows !== 0 ||
    a.whites !== 0 ||
    a.blacks !== 0 ||
    a.clarity !== 0 ||
    a.grain > 0 ||
    a.chromatic > 0 ||
    hasHslEdits(a.hsl)
  ) {
    return true;
  }
  if (
    preset &&
    intensity > 0 &&
    (preset.duotone ||
      preset.fadeLift ||
      preset.shadowTint ||
      preset.highlightTint ||
      preset.chromaticBoost)
  ) {
    return true;
  }
  return false;
}

function buildCssFilter(
  clip: TimelineClip,
  canvasWidth: number,
  preset: FilterLutPreset | undefined,
  intensity: number,
  blurOverride?: number,
  brightnessBoost = 0,
  epDef?: EffectPresetDef
): string {
  const {brightness, contrast, saturation, exposure, hueRotate} = clip.adjustments;
  const blur = blurOverride ?? clip.adjustments.blur;

  const pFactor = preset ? intensity / 100 : 0;
  const pBright = preset ? preset.brightness * pFactor : 0;
  const pContrast = preset ? preset.contrast * pFactor : 0;
  const pSat = preset ? preset.saturation * pFactor : 0;
  const pSepia = preset?.sepia ? preset.sepia * pFactor : 0;
  const pGray = preset?.grayscale ? preset.grayscale * pFactor : 0;
  const pHue = preset?.hueRotate ? preset.hueRotate * pFactor : 0;

  let fxBright = 0;
  let fxContrast = 0;
  let fxSat = 0;
  let fxSepia = 0;
  let fxGray = 0;
  let fxHue = 0;
  let fxBlur = 0;

  if (clip.videoQualityEnhanced) {
    fxContrast += 10;
    fxSat += 8;
  }
  if (clip.retouch) {
    fxBright += (clip.retouch.brighten ?? 0) * 0.16;
    fxContrast += (clip.retouch.clarity ?? 0) * 0.12 - (clip.retouch.smooth ?? 0) * 0.05;
    fxSat += (clip.retouch.brighten ?? 0) * 0.06;
  }
  if (clip.relight?.enabled && clip.relight.intensity > 0) {
    fxBright += (clip.relight.intensity / 100) * 6;
    fxContrast += (clip.relight.intensity / 100) * 8;
  }
  if (clip.aiHighlightApplied) {
    fxBright += 10;
    fxContrast += 14;
    fxSat += 12;
  }
  if (clip.aiRemixedStyle === 'cyber-neon') {
    fxContrast += 18;
    fxSat += 28;
    fxHue += -18;
  } else if (clip.aiRemixedStyle === 'sunset-film') {
    fxBright += 6;
    fxSat += 18;
    fxSepia += 24;
  } else if (clip.aiRemixedStyle === 'anime-pop') {
    fxContrast += 22;
    fxSat += 36;
  } else if (clip.aiRemixedStyle === 'monochrome-pro') {
    fxGray += 100;
    fxContrast += 20;
  }

  const ep = clip.effectPreset;
  const resolvedEp = ep && ep.intensity > 0 ? epDef ?? getEffectPresetById(ep.id) : undefined;
  if (ep && resolvedEp) {
    const k = ep.intensity / 100;
    const p = resolvedEp.params;
    if (p.bright) fxBright += p.bright * k;
    if (p.contrast) fxContrast += p.contrast * k;
    if (p.sat) fxSat += p.sat * k;
    if (p.sepia) fxSepia += p.sepia * k;
    if (p.gray) fxGray += p.gray * k;
    if (p.hue) fxHue += p.hue * k;
    if (p.blur) fxBlur += p.blur * k;
  }

  const brightPct = Math.max(
    0,
    100 + brightness + exposure * 0.65 + pBright + brightnessBoost + fxBright
  );
  const contrastPct = Math.max(
    0,
    100 + contrast + exposure * 0.15 + pContrast + fxContrast
  );
  const satPct = Math.max(0, 100 + saturation + pSat + fxSat);
  const blurPx = Math.max(0, ((blur + fxBlur) * canvasWidth) / 1080);
  const totalHue = hueRotate + pHue + fxHue;
  const totalSepia = Math.min(100, pSepia + fxSepia);
  const totalGray = Math.min(100, pGray + fxGray);

  const parts = [
    `brightness(${brightPct.toFixed(1)}%)`,
    `contrast(${contrastPct.toFixed(1)}%)`,
    `saturate(${satPct.toFixed(1)}%)`,
  ];
  if (totalSepia > 0.5) parts.push(`sepia(${totalSepia.toFixed(1)}%)`);
  if (totalGray > 0.5) parts.push(`grayscale(${totalGray.toFixed(1)}%)`);
  if (Math.abs(totalHue) > 0.1) parts.push(`hue-rotate(${totalHue.toFixed(1)}deg)`);
  if (blurPx > 0.05) parts.push(`blur(${blurPx.toFixed(2)}px)`);

  return parts.join(' ');
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hue2rgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s <= 0.0001) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hn = (((h % 360) + 360) % 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, hn) * 255),
    Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  ];
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 255,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
    ];
  }
  return [0, 255, 0];
}

function applyPixelGrading(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  clip: TimelineClip,
  preset: FilterLutPreset | undefined,
  intensity: number,
  playhead: number,
  glitchIntensity = 0
): void {
  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(0, 0, w, h);
  } catch {
    return;
  }
  const data = imgData.data;
  const adj = clip.adjustments;
  const pFactor = preset ? intensity / 100 : 0;
  const fx = clip.videoEffects;
  const ep = clip.effectPreset;
  const epK = ep ? Math.max(0, Math.min(1, ep.intensity / 100)) : 0;
  const epDef = ep && epK > 0 ? getEffectPresetById(ep.id) : undefined;
  const epP = epDef?.params;

  const hasHsl = hasHslEdits(adj.hsl);
  const highlights = adj.highlights / 100;
  const shadows = adj.shadows / 100;
  const whites = adj.whites / 100;
  const blacks = adj.blacks / 100;
  const fadeLift = (preset?.fadeLift ?? 0) * pFactor;
  const shadowTint = preset?.shadowTint ?? epP?.shadowTint;
  const highlightTint = preset?.highlightTint ?? epP?.highlightTint;
  const duotone =
    preset?.duotone ??
    epP?.duotone ??
    (clip.aiRemixedStyle === 'cyber-neon'
      ? {dark: [14, 16, 48] as [number, number, number], light: [255, 62, 165] as [number, number, number]}
      : undefined);
  const grainAmp = adj.grain * 0.45;
  const vhsAmt = Math.max(
    (fx?.vhs ?? 0) / 100,
    epP?.vhs ? epK * epP.vhs : 0
  );
  const neonAmt = Math.max(
    (fx?.neonEdge ?? 0) / 100,
    epP?.neonEdge ? epK * epP.neonEdge : 0
  );
  const customNeonColor = epP?.neonColor;
  const rgbSplitExtra =
    (epP?.rgbSplit ? epK * epP.rgbSplit : 0) + glitchIntensity * 55;
  const chromaticPx = Math.round(
    ((adj.chromatic + (preset?.chromaticBoost ?? 0) * pFactor + vhsAmt * 28 + rgbSplitExtra) / 100) *
      Math.max(2, w * 0.012)
  );
  const clarityAmt =
    adj.clarity / 100 +
    (clip.videoQualityEnhanced ? 0.28 : 0) +
    (epP?.clarity ? epK * epP.clarity : 0);

  const chroma = clip.chromaKey?.enabled ? clip.chromaKey : null;
  const [keyR, keyG, keyB] = chroma ? parseHexColor(chroma.color) : [0, 255, 0];
  const tolDist = chroma ? (chroma.tolerance / 100) * 210 + 18 : 0;
  const featherDist = chroma ? Math.max(4, (chroma.feather / 100) * 140) : 0;

  const copy =
    chromaticPx > 0 ||
    Math.abs(clarityAmt) > 0.01 ||
    neonAmt > 0 ||
    vhsAmt > 0
      ? new Uint8ClampedArray(data)
      : null;

  for (let y = 0; y < h; y++) {
    const vhsJitter =
      vhsAmt > 0
        ? Math.round(
            Math.sin(y * 0.12 + playhead * 24) * vhsAmt * 5 +
              (Math.sin(playhead * 17 + y * 0.03) > 0.94 ? vhsAmt * 14 : 0)
          )
        : 0;
    const isScanline = vhsAmt > 0 && y % 3 === 0;

    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] === 0) continue;

      let r = data[idx];
      let g = data[idx + 1];
      let b = data[idx + 2];
      let alpha = data[idx + 3];

      // 0. VHS Tracking Wave & Chromatic RGB Split
      if (copy && (chromaticPx > 0 || vhsAmt > 0)) {
        const edgeScale = Math.abs(x / w - 0.5) * 2;
        const shift = Math.round(chromaticPx * (0.35 + edgeScale * 0.65));
        const baseX = Math.max(0, Math.min(w - 1, x + vhsJitter));
        const rx = Math.max(0, Math.min(w - 1, baseX - shift));
        const bx = Math.max(0, Math.min(w - 1, baseX + shift));
        r = copy[(y * w + rx) * 4];
        g = copy[(y * w + baseX) * 4 + 1];
        b = copy[(y * w + bx) * 4 + 2];
      }

      // 1. Chroma Key Removal (Green / Blue / Custom Color Screen)
      if (chroma) {
        const dr = r - keyR;
        const dg = g - keyG;
        const db = b - keyB;
        const dist = Math.sqrt(dr * dr * 0.9 + dg * dg * 1.15 + db * db * 0.95);
        if (dist <= tolDist) {
          alpha = 0;
        } else if (dist < tolDist + featherDist) {
          const ratio = (dist - tolDist) / featherDist;
          alpha = Math.round(alpha * ratio * ratio);
          // Subtle spill suppression on feathered rim
          if (keyG >= keyR && keyG >= keyB && g > r && g > b) {
            g = Math.round((r + b) * 0.5 + (g - (r + b) * 0.5) * ratio);
          } else if (keyB >= keyR && keyB >= keyG && b > r && b > g) {
            b = Math.round((r + g) * 0.5 + (b - (r + g) * 0.5) * ratio);
          }
        }
        if (alpha === 0) {
          data[idx + 3] = 0;
          continue;
        }
      }

      // 2. Clarity / Sharpen local contrast (fast 4-neighbor kernel)
      if (copy && Math.abs(clarityAmt) > 0.01 && x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        const up = ((y - 1) * w + x) * 4;
        const dn = ((y + 1) * w + x) * 4;
        const lf = (y * w + (x - 1)) * 4;
        const rt = (y * w + (x + 1)) * 4;
        const avgR = (copy[up] + copy[dn] + copy[lf] + copy[rt]) * 0.25;
        const avgG = (copy[up + 1] + copy[dn + 1] + copy[lf + 1] + copy[rt + 1]) * 0.25;
        const avgB = (copy[up + 2] + copy[dn + 2] + copy[lf + 2] + copy[rt + 2]) * 0.25;
        const gain = clarityAmt * 0.85;
        r = Math.max(0, Math.min(255, r + (r - avgR) * gain));
        g = Math.max(0, Math.min(255, g + (g - avgG) * gain));
        b = Math.max(0, Math.min(255, b + (b - avgB) * gain));
      }

      // 3. Tone Sliders (Highlights, Shadows, Whites, Blacks)
      if (highlights !== 0 || shadows !== 0 || whites !== 0 || blacks !== 0) {
        const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        let delta = 0;
        if (shadows !== 0) delta += shadows * Math.pow(1 - luma, 1.8) * 90;
        if (highlights !== 0) delta += highlights * Math.pow(luma, 1.8) * 90;
        if (blacks !== 0) delta += blacks * Math.max(0, 1 - luma * 2.8) * 75;
        if (whites !== 0) delta += whites * Math.max(0, (luma - 0.6) * 2.5) * 75;
        r = Math.max(0, Math.min(255, r + delta));
        g = Math.max(0, Math.min(255, g + delta));
        b = Math.max(0, Math.min(255, b + delta));
      }

      // 4. 8-Channel HSL Selective Color Mixer
      if (hasHsl && adj.hsl) {
        const [hue, sat, lig] = rgbToHsl(r, g, b);
        if (sat > 0.04) {
          let dh = 0;
          let ds = 0;
          let dl = 0;
          for (const ch of HSL_CHANNELS) {
            const vals = adj.hsl[ch.id];
            if (!vals || (vals.h === 0 && vals.s === 0 && vals.l === 0)) continue;
            let diff = Math.abs(hue - ch.hueCenter);
            if (diff > 180) diff = 360 - diff;
            if (diff < 42) {
              const weight = 1 - diff / 42;
              dh += vals.h * weight;
              ds += (vals.s / 100) * weight;
              dl += (vals.l / 100) * weight;
            }
          }
          if (dh !== 0 || ds !== 0 || dl !== 0) {
            const nextH = hue + dh;
            const nextS = Math.max(0, Math.min(1, sat + ds * sat));
            const nextL = Math.max(0, Math.min(1, lig + dl * 0.35));
            const [nr, ng, nb] = hslToRgb(nextH, nextS, nextL);
            r = nr;
            g = ng;
            b = nb;
          }
        }
      }

      // 5. Duotone / Remix / Posterize / Halftone Mapping
      if (duotone && (pFactor > 0 || epK > 0 || (clip.aiRemixedStyle && clip.aiRemixedStyle !== 'none'))) {
        const mixAmt = preset?.duotone && pFactor > 0 ? pFactor : epK > 0 ? epK * 0.68 : 0.65;
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const dr = duotone.dark[0] + (duotone.light[0] - duotone.dark[0]) * lum;
        const dg = duotone.dark[1] + (duotone.light[1] - duotone.dark[1]) * lum;
        const db = duotone.dark[2] + (duotone.light[2] - duotone.dark[2]) * lum;
        r = r + (dr - r) * mixAmt;
        g = g + (dg - g) * mixAmt;
        b = b + (db - b) * mixAmt;
      }

      if (epP?.posterize && epK > 0) {
        const steps = epP.posterize;
        const pr = Math.round((r / 255) * steps) * (255 / steps);
        const pg = Math.round((g / 255) * steps) * (255 / steps);
        const pb = Math.round((b / 255) * steps) * (255 / steps);
        const dot = epP.halftone && x % 6 < 2 && y % 6 < 2 ? 0.85 : 1;
        const blend = epP.halftone ? epK : epK * 0.74;
        r = r + (pr * dot - r) * blend;
        g = g + (pg * dot - g) * blend;
        b = b + (pb * dot - b) * blend;
      }

      // 6. Shadow & Highlight Split Toning (LUT preset or Effect tint)
      const tintMix = pFactor > 0 && (preset?.shadowTint || preset?.highlightTint) ? pFactor : epK * 0.85;
      if ((shadowTint || highlightTint) && tintMix > 0) {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (shadowTint) {
          const sw = (1 - lum) * shadowTint[3] * tintMix;
          r = r + (shadowTint[0] - r) * sw;
          g = g + (shadowTint[1] - g) * sw;
          b = b + (shadowTint[2] - b) * sw;
        }
        if (highlightTint) {
          const hw = lum * highlightTint[3] * tintMix;
          r = r + (highlightTint[0] - r) * hw;
          g = g + (highlightTint[1] - g) * hw;
          b = b + (highlightTint[2] - b) * hw;
        }
      }

      // 7. Matte Black-Point Fade Lift
      if (fadeLift > 0) {
        r = Math.min(255, fadeLift + r * (1 - fadeLift / 255));
        g = Math.min(255, fadeLift + g * (1 - fadeLift / 255));
        b = Math.min(255, fadeLift + b * (1 - fadeLift / 255));
      }

      // 8. Neon Edge Glow (Sobel edge + custom or Voomcut gradient neon)
      if (copy && neonAmt > 0 && x < w - 1 && y < h - 1) {
        const right = (y * w + (x + 1)) * 4;
        const down = ((y + 1) * w + x) * 4;
        const gx = Math.abs(copy[idx] - copy[right]) + Math.abs(copy[idx + 1] - copy[right + 1]);
        const gy = Math.abs(copy[idx] - copy[down]) + Math.abs(copy[idx + 1] - copy[down + 1]);
        const edge = Math.min(1, ((gx + gy) / 160) * neonAmt);
        if (edge > 0.08) {
          const mixT = x / w;
          const nr = customNeonColor ? customNeonColor[0] : 255;
          const ng = customNeonColor ? customNeonColor[1] : 107 + (46 - 107) * mixT;
          const nb = customNeonColor ? customNeonColor[2] : 147 * mixT;
          r = Math.min(255, r * (1 - edge * 0.4) + nr * edge * 1.15);
          g = Math.min(255, g * (1 - edge * 0.4) + ng * edge * 1.15);
          b = Math.min(255, b * (1 - edge * 0.4) + nb * edge * 1.15);
        }
      }

      // 9. VHS Scanlines darkening + static noise
      if (isScanline) {
        const dark = 1 - vhsAmt * 0.34;
        r *= dark;
        g *= dark;
        b *= dark;
      }

      // 10. Film Grain + VHS static
      const totalNoiseAmp = grainAmp + vhsAmt * 22;
      if (totalNoiseAmp > 0) {
        const hash = Math.sin(x * 12.9898 + y * 78.233 + playhead * 31.7) * 43758.5453;
        const noise = (hash - Math.floor(hash) - 0.5) * totalNoiseAmp;
        r = Math.max(0, Math.min(255, r + noise));
        g = Math.max(0, Math.min(255, g + noise));
        b = Math.max(0, Math.min(255, b + noise));
      }

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = alpha;
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

function drawMaskShapePath(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mask: ClipMask
): void {
  const cx = w / 2 + (mask.x / 100) * w;
  const cy = h / 2 + (mask.y / 100) * h;
  const minDim = Math.min(w, h);
  const radius = Math.max(8, (mask.size / 100) * minDim * 0.5);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((mask.rotation * Math.PI) / 180);
  ctx.beginPath();

  if (mask.type === 'circle') {
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
  } else if (mask.type === 'rectangle') {
    const rw = radius * 2.2;
    const rh = radius * 1.5;
    ctx.roundRect(-rw / 2, -rh / 2, rw, rh, Math.min(24, radius * 0.18));
  } else if (mask.type === 'split-h') {
    const big = Math.max(w, h) * 2;
    ctx.rect(-big / 2, -big, big, big);
  } else if (mask.type === 'split-v') {
    const big = Math.max(w, h) * 2;
    ctx.rect(-big, -big / 2, big, big);
  } else if (mask.type === 'star') {
    const spikes = 5;
    const outerR = radius * 1.15;
    const innerR = outerR * 0.45;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (mask.type === 'heart') {
    const k = radius * 1.05;
    ctx.moveTo(0, k * 0.78);
    ctx.bezierCurveTo(-k * 1.25, k * 0.05, -k * 1.1, -k * 0.92, 0, -k * 0.35);
    ctx.bezierCurveTo(k * 1.1, -k * 0.92, k * 1.25, k * 0.05, 0, k * 0.78);
    ctx.closePath();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();
}

function drawSourceWithMirror(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mirrorSplit: 0 | 2 | 4
): void {
  if (mirrorSplit === 2) {
    // 2x Left-Right Symmetrical Mirror
    const halfW = dw / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, halfW + 0.5, dh);
    ctx.clip();
    ctx.drawImage(source, sx, sy, sw * 0.5, sh, dx, dy, halfW, dh);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(dx + halfW - 0.5, dy, halfW + 0.5, dh);
    ctx.clip();
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(source, sx, sy, sw * 0.5, sh, 0, 0, halfW, dh);
    ctx.restore();
    return;
  }

  if (mirrorSplit === 4) {
    // 4x Kaleidoscope Quadrant Mirror
    const halfW = dw / 2;
    const halfH = dh / 2;
    const qSw = sw * 0.5;
    const qSh = sh * 0.5;
    const quads = [
      {mx: 1, my: 1, ox: dx, oy: dy},
      {mx: -1, my: 1, ox: dx + dw, oy: dy},
      {mx: 1, my: -1, ox: dx, oy: dy + dh},
      {mx: -1, my: -1, ox: dx + dw, oy: dy + dh},
    ];
    for (const q of quads) {
      ctx.save();
      ctx.translate(q.ox, q.oy);
      ctx.scale(q.mx, q.my);
      ctx.drawImage(source, sx, sy, qSw, qSh, 0, 0, halfW, halfH);
      ctx.restore();
    }
    return;
  }

  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawCanvasBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: CanvasFrameSettings,
  mainClip: TimelineClip | undefined,
  mediaCache: Map<string, LoadedMediaEntry>,
  preferProxy = false
): void {
  ctx.fillStyle = frame.backgroundColor || '#050508';
  ctx.fillRect(0, 0, width, height);

  if (frame.backgroundType === 'gradient') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    if (frame.gradientId === 'voomcut') {
      grad.addColorStop(0, '#18D92A');
      grad.addColorStop(0.5, '#FFFFFF');
      grad.addColorStop(1, '#FF2E93');
    } else if (frame.gradientId === 'sunset') {
      grad.addColorStop(0, '#F59E0B');
      grad.addColorStop(1, '#9333EA');
    } else if (frame.gradientId === 'rose-gold') {
      grad.addColorStop(0, '#FB7185');
      grad.addColorStop(1, '#FDBA74');
    } else {
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(1, '#1E1B4B');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (frame.backgroundType === 'blur' && mainClip?.mediaId) {
    const media = mediaCache.get(mainClip.mediaId);
    const sourceEl =
      mainClip.type === 'image'
        ? preferProxy
          ? media?.proxyImage ?? media?.image
          : media?.image ?? media?.proxyImage
        : mainClip.type === 'video'
          ? preferProxy && media?.proxyVideo && media.proxyVideo.readyState >= 2
            ? media.proxyVideo
            : media?.video ?? media?.proxyVideo
          : undefined;
    if (sourceEl) {
      const srcW =
        sourceEl instanceof HTMLImageElement
          ? sourceEl.naturalWidth
          : sourceEl.videoWidth;
      const srcH =
        sourceEl instanceof HTMLImageElement
          ? sourceEl.naturalHeight
          : sourceEl.videoHeight;
      if (srcW > 0 && srcH > 0) {
        ctx.save();
        if ('filter' in ctx) {
          ctx.filter = `blur(${Math.max(4, (frame.blurAmount * width) / 1080)}px) brightness(0.68)`;
        }
        const srcAspect = srcW / srcH;
        const boxAspect = width / height;
        let dw = width;
        let dh = height;
        if (srcAspect > boxAspect) {
          dh = height * 1.15;
          dw = dh * srcAspect;
        } else {
          dw = width * 1.15;
          dh = dw / srcAspect;
        }
        ctx.drawImage(sourceEl, (width - dw) / 2, (height - dh) / 2, dw, dh);
        ctx.restore();
      }
    }
  }
}

function renderEffectPresetOverlays(
  drawCtx: CanvasRenderingContext2D,
  drawW: number,
  drawH: number,
  canvasWidth: number,
  epP: EffectPresetDef['params'],
  epK: number,
  fxTime: number
): void {
  drawCtx.filter = 'none';
  if (epP.rollFilm) {
    const offset = ((fxTime * 140) % 44) - 22;
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'source-over';
    drawCtx.fillStyle = `rgba(10, 10, 14, ${(0.88 * epK).toFixed(2)})`;
    drawCtx.fillRect(-drawW / 2, -drawH / 2, drawW * 0.07, drawH);
    drawCtx.fillRect(drawW / 2 - drawW * 0.07, -drawH / 2, drawW * 0.07, drawH);
    drawCtx.fillStyle = `rgba(245, 240, 232, ${(0.45 * epK).toFixed(2)})`;
    for (let y = -drawH / 2 + offset; y < drawH / 2; y += 44) {
      drawCtx.fillRect(-drawW / 2 + drawW * 0.02, y, drawW * 0.03, 18);
      drawCtx.fillRect(drawW / 2 - drawW * 0.05, y, drawW * 0.03, 18);
    }
    drawCtx.fillStyle = `rgba(0, 0, 0, ${(0.72 * epK).toFixed(2)})`;
    const barY = (((fxTime * 0.85) % 1) - 0.5) * drawH;
    drawCtx.fillRect(-drawW / 2, barY - 6, drawW, 12);
    drawCtx.restore();
  }

  if (epP.slantedSlice) {
    const shift = Math.sin(fxTime * 8) * drawW * 0.045 * epK;
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'screen';
    drawCtx.fillStyle = `rgba(255, 46, 147, ${(0.22 * epK).toFixed(2)})`;
    drawCtx.beginPath();
    drawCtx.moveTo(-drawW / 2, -drawH * 0.15 + shift);
    drawCtx.lineTo(drawW / 2, -drawH * 0.35 + shift);
    drawCtx.lineTo(drawW / 2, -drawH * 0.27 + shift);
    drawCtx.lineTo(-drawW / 2, -drawH * 0.07 + shift);
    drawCtx.closePath();
    drawCtx.fill();
    drawCtx.fillStyle = `rgba(34, 211, 238, ${(0.22 * epK).toFixed(2)})`;
    drawCtx.beginPath();
    drawCtx.moveTo(-drawW / 2, drawH * 0.15 - shift);
    drawCtx.lineTo(drawW / 2, drawH * 0.02 - shift);
    drawCtx.lineTo(drawW / 2, drawH * 0.09 - shift);
    drawCtx.lineTo(-drawW / 2, drawH * 0.22 - shift);
    drawCtx.closePath();
    drawCtx.fill();
    drawCtx.restore();
  }

  if (epP.glassBreak) {
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'screen';
    drawCtx.strokeStyle = `rgba(215, 244, 255, ${(0.65 * epK).toFixed(2)})`;
    drawCtx.lineWidth = Math.max(1.5, canvasWidth * 0.0022);
    const rays = 10;
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + 0.25;
      drawCtx.beginPath();
      drawCtx.moveTo(0, 0);
      drawCtx.lineTo(Math.cos(ang) * drawW * 0.65, Math.sin(ang) * drawH * 0.65);
      drawCtx.stroke();
    }
    drawCtx.beginPath();
    drawCtx.arc(0, 0, Math.min(drawW, drawH) * 0.18, 0, Math.PI * 2);
    drawCtx.stroke();
    drawCtx.restore();
  }

  if (epP.redLight) {
    const pulse = 0.72 + 0.28 * Math.sin(fxTime * 6.0);
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'screen';
    const rGrad = drawCtx.createRadialGradient(0, 0, drawW * 0.05, 0, 0, Math.max(drawW, drawH) * 0.7);
    rGrad.addColorStop(0, `rgba(255, 34, 48, ${(epP.redLight * 0.58 * pulse * epK).toFixed(2)})`);
    rGrad.addColorStop(1, `rgba(180, 10, 24, ${(epP.redLight * 0.25 * epK).toFixed(2)})`);
    drawCtx.fillStyle = rGrad;
    drawCtx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    drawCtx.restore();
  }

  if (epP.colorBeams || epP.stageBeams) {
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'screen';
    const phase = fxTime * 1.9;
    const colors = epP.stageBeams
      ? ['rgba(168,85,247,0.34)', 'rgba(56,189,248,0.3)']
      : ['rgba(255,46,147,0.36)', 'rgba(34,211,238,0.34)', 'rgba(255,107,0,0.3)'];
    colors.forEach((col, idx) => {
      const angle = Math.sin(phase + idx * 1.8) * 0.45;
      drawCtx.save();
      drawCtx.translate((idx - 1) * drawW * 0.22, -drawH * 0.52);
      drawCtx.rotate(angle);
      drawCtx.fillStyle = col;
      drawCtx.beginPath();
      drawCtx.moveTo(-drawW * 0.04, 0);
      drawCtx.lineTo(drawW * 0.04, 0);
      drawCtx.lineTo(drawW * 0.28, drawH * 1.2);
      drawCtx.lineTo(-drawW * 0.28, drawH * 1.2);
      drawCtx.closePath();
      drawCtx.fill();
      drawCtx.restore();
    });
    drawCtx.restore();
  }

  if (epP.pulsingRays) {
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'screen';
    const rayPulse = 0.45 + 0.55 * Math.abs(Math.sin(fxTime * Math.PI * 1.6));
    drawCtx.rotate(fxTime * 0.35);
    drawCtx.fillStyle = `rgba(255, 224, 130, ${(0.26 * rayPulse * epK).toFixed(2)})`;
    for (let i = 0; i < 8; i++) {
      drawCtx.rotate(Math.PI / 4);
      drawCtx.beginPath();
      drawCtx.moveTo(0, 0);
      drawCtx.lineTo(-drawW * 0.09, -Math.max(drawW, drawH));
      drawCtx.lineTo(drawW * 0.09, -Math.max(drawW, drawH));
      drawCtx.closePath();
      drawCtx.fill();
    }
    drawCtx.restore();
  }

  if (epP.slashReveal) {
    const sweep = ((fxTime * 0.9) % 1) * (drawW * 1.8) - drawW * 0.9;
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'screen';
    const sGrad = drawCtx.createLinearGradient(sweep - drawW * 0.2, -drawH * 0.4, sweep + drawW * 0.2, drawH * 0.4);
    sGrad.addColorStop(0, 'rgba(255,255,255,0)');
    sGrad.addColorStop(0.5, `rgba(255, 210, 150, ${(0.65 * epK).toFixed(2)})`);
    sGrad.addColorStop(1, 'rgba(255,255,255,0)');
    drawCtx.fillStyle = sGrad;
    drawCtx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    drawCtx.restore();
  }

  if (epP.panelStrobe) {
    const activePanel = Math.floor(fxTime * 5.5) % 4;
    const col = activePanel % 2;
    const row = Math.floor(activePanel / 2);
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'screen';
    drawCtx.fillStyle = `rgba(255, 255, 255, ${(0.28 * epK).toFixed(2)})`;
    drawCtx.fillRect(
      -drawW / 2 + col * (drawW / 2),
      -drawH / 2 + row * (drawH / 2),
      drawW / 2,
      drawH / 2
    );
    drawCtx.restore();
  }

  if (epP.rainbowFrame) {
    const hueShift = Math.round((fxTime * 140) % 360);
    const rbGrad = drawCtx.createLinearGradient(-drawW / 2, -drawH / 2, drawW / 2, drawH / 2);
    rbGrad.addColorStop(0, `hsl(${hueShift}, 95%, 60%)`);
    rbGrad.addColorStop(0.5, `hsl(${(hueShift + 120) % 360}, 95%, 60%)`);
    rbGrad.addColorStop(1, `hsl(${(hueShift + 240) % 360}, 95%, 60%)`);
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'source-over';
    drawCtx.strokeStyle = rbGrad;
    drawCtx.lineWidth = Math.max(8, Math.min(drawW, drawH) * 0.035) * epK;
    drawCtx.strokeRect(-drawW / 2, -drawH / 2, drawW, drawH);
    drawCtx.restore();
  }

  if (epP.astral) {
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'screen';
    const aGrad = drawCtx.createRadialGradient(
      Math.sin(fxTime * 2.2) * drawW * 0.08,
      0,
      drawW * 0.05,
      0,
      0,
      Math.max(drawW, drawH) * 0.65
    );
    aGrad.addColorStop(0, `rgba(192, 132, 252, ${(0.42 * epK).toFixed(2)})`);
    aGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    drawCtx.fillStyle = aGrad;
    drawCtx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    drawCtx.restore();
  }

  if (epP.fisheye) {
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'multiply';
    const fGrad = drawCtx.createRadialGradient(0, 0, Math.min(drawW, drawH) * 0.25, 0, 0, Math.max(drawW, drawH) * 0.56);
    fGrad.addColorStop(0, 'rgba(255,255,255,1)');
    fGrad.addColorStop(1, `rgba(12,12,18,${(0.78 * epK).toFixed(2)})`);
    drawCtx.fillStyle = fGrad;
    drawCtx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    drawCtx.restore();
  }

  if (epP.lightLeakColor || epP.bloom) {
    drawCtx.globalCompositeOperation = 'screen';
    if (epP.lightLeakColor) {
      const [lr, lg, lb] = epP.lightLeakColor;
      const leakAlpha = (epP.lightLeakAlpha ?? 0.45) * epK;
      const lx = Math.sin(fxTime * 1.4) * drawW * 0.28 - drawW * 0.18;
      const ly = Math.cos(fxTime * 1.1) * drawH * 0.22 - drawH * 0.15;
      const grad = drawCtx.createRadialGradient(
        lx,
        ly,
        drawW * 0.02,
        lx,
        ly,
        Math.max(drawW, drawH) * 0.72
      );
      grad.addColorStop(0, `rgba(${lr}, ${lg}, ${lb}, ${leakAlpha.toFixed(2)})`);
      grad.addColorStop(0.55, `rgba(${lr}, ${lg}, ${lb}, ${(leakAlpha * 0.35).toFixed(2)})`);
      grad.addColorStop(1, `rgba(${lr}, ${lg}, ${lb}, 0)`);
      drawCtx.fillStyle = grad;
      drawCtx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    }
    if (epP.bloom) {
      const bAlpha = Math.min(0.42, epP.bloom * epK * 0.48);
      const bGrad = drawCtx.createRadialGradient(
        0,
        0,
        drawW * 0.04,
        0,
        0,
        Math.max(drawW, drawH) * 0.65
      );
      bGrad.addColorStop(0, `rgba(255, 240, 224, ${bAlpha.toFixed(2)})`);
      bGrad.addColorStop(1, 'rgba(255, 240, 224, 0)');
      drawCtx.fillStyle = bGrad;
      drawCtx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    }
  }
}

function applyTimelineAdjustmentLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  adjClip: TimelineClip,
  playhead: number
): number {
  const localT = Math.max(0, playhead - adjClip.startTime);
  const remT = Math.max(0, adjClip.duration - localT);
  let env = 1;
  if ((adjClip.fadeIn ?? 0) > 0.02 && localT < (adjClip.fadeIn ?? 0)) {
    env *= Math.max(0, Math.min(1, localT / (adjClip.fadeIn ?? 1)));
  }
  if ((adjClip.fadeOut ?? 0) > 0.02 && remT < (adjClip.fadeOut ?? 0)) {
    env *= Math.max(0, Math.min(1, remT / (adjClip.fadeOut ?? 1)));
  }
  if (env <= 0.005) return 0;

  if (adjClip.type === 'filter') {
    const preset = getFilterPresetById(adjClip.filterPreset?.id);
    const intensity = (adjClip.filterPreset?.intensity ?? 100) * env;
    const rawAdj = adjClip.adjustments;
    const effAdj: ClipAdjustments =
      env >= 0.999
        ? rawAdj
        : {
            ...rawAdj,
            brightness: rawAdj.brightness * env,
            contrast: rawAdj.contrast * env,
            saturation: rawAdj.saturation * env,
            exposure: rawAdj.exposure * env,
            temperature: rawAdj.temperature * env,
            hueRotate: rawAdj.hueRotate * env,
            vignette: rawAdj.vignette * env,
            highlights: rawAdj.highlights * env,
            shadows: rawAdj.shadows * env,
            whites: rawAdj.whites * env,
            blacks: rawAdj.blacks * env,
            clarity: rawAdj.clarity * env,
            grain: rawAdj.grain * env,
            chromatic: rawAdj.chromatic * env,
            blur: rawAdj.blur * env,
          };
    const effClip: TimelineClip = {...adjClip, adjustments: effAdj};

    const layerBuf = getLayerBuffer(width, height);
    if (layerBuf) {
      const [lCanv, lCtx] = layerBuf;
      lCtx.save();
      lCtx.setTransform(1, 0, 0, 1, 0, 0);
      lCtx.clearRect(0, 0, width, height);
      lCtx.drawImage(ctx.canvas, 0, 0, width, height);
      lCtx.restore();

      const cssFilter = buildCssFilter(
        effClip,
        width,
        preset,
        intensity,
        effAdj.blur,
        0,
        undefined
      );
      const usePixelPass = needsPixelGrading(effClip, preset, intensity, 0);

      if (usePixelPass) {
        const maxBuf = 720;
        const scaleRatio = Math.min(1, maxBuf / Math.max(width, height, 1));
        const bw = Math.max(4, Math.round(width * scaleRatio));
        const bh = Math.max(4, Math.round(height * scaleRatio));
        const scratch = getScratch(bw, bh);
        if (scratch) {
          const [sCanv, sCtx] = scratch;
          sCtx.save();
          sCtx.clearRect(0, 0, bw, bh);
          if ('filter' in sCtx) {
            sCtx.filter = cssFilter;
          }
          sCtx.drawImage(lCanv, 0, 0, bw, bh);
          sCtx.filter = 'none';
          applyPixelGrading(sCtx, bw, bh, effClip, preset, intensity, playhead, 0);
          sCtx.restore();

          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.drawImage(sCanv, 0, 0, width, height);
          ctx.restore();
        }
      } else {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        if ('filter' in ctx) {
          ctx.filter = cssFilter;
        }
        ctx.drawImage(lCanv, 0, 0, width, height);
        ctx.restore();
      }
    }

    if (effAdj.temperature !== 0) {
      ctx.save();
      ctx.globalCompositeOperation = effAdj.temperature > 0 ? 'soft-light' : 'color';
      const tIntensity = Math.min(0.45, Math.abs(effAdj.temperature) / 180);
      ctx.fillStyle =
        effAdj.temperature > 0
          ? `rgba(255, 132, 36, ${tIntensity})`
          : `rgba(56, 152, 255, ${tIntensity})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    return Math.max(
      0,
      effAdj.vignette +
        (preset?.vignetteBoost ? (preset.vignetteBoost * intensity) / 100 : 0)
    );
  }

  // Track-level Effect bar
  const ep = adjClip.effectPreset;
  if (!ep || !ep.id || ep.id === 'none') return 0;
  const epK = Math.max(0, Math.min(1, (ep.intensity / 100) * env));
  if (epK <= 0.005) return 0;

  const epDef = getEffectPresetById(ep.id);
  const epP = epDef?.params;
  if (!epDef || !epP) return 0;

  const fxTime = playhead * (ep.speed ?? 1);
  let dx = 0;
  let dy = 0;
  let rotDeg = 0;
  let scale = 1;
  let pulseBrightnessBoost = 0;

  if (epP.shakeAmp) {
    const freq = epP.shakeFreq ?? 1;
    dx +=
      (Math.sin(fxTime * 42.1 * freq) * 0.65 +
        Math.sin(fxTime * 71.9 * freq) * 0.35) *
      epK *
      epP.shakeAmp;
    dy +=
      (Math.cos(fxTime * 47.3 * freq) * 0.65 +
        Math.cos(fxTime * 61.7 * freq) * 0.35) *
      epK *
      epP.shakeAmp;
    rotDeg += Math.sin(fxTime * 33.4 * freq) * epK * (epP.shakeAmp * 0.72);
    scale *= 1 + epK * 0.06;
  }
  if (epP.wobbleAmp) {
    dx += Math.sin(fxTime * 8.2) * epK * epP.wobbleAmp * 0.9;
    dy += Math.cos(fxTime * 6.5) * epK * epP.wobbleAmp * 0.65;
    rotDeg += Math.sin(fxTime * 5.8) * epK * epP.wobbleAmp * 0.95;
    scale *= 1 + epK * 0.05;
  }
  if (epP.pulseAmp) {
    const hz = epP.pulseHz ?? 2;
    const beat = Math.pow(Math.abs(Math.sin(fxTime * Math.PI * hz)), 4);
    scale *= 1 + beat * epK * epP.pulseAmp;
  }
  if (epP.strobeAmp) {
    const hz = epP.strobeHz ?? 3;
    const strobe = Math.pow(Math.max(0, Math.sin(fxTime * Math.PI * 2 * hz)), 3);
    pulseBrightnessBoost += epP.blackFlash
      ? -strobe * epK * Math.min(72, epP.strobeAmp)
      : strobe * epK * epP.strobeAmp;
  }
  if (epP.zoomPunch || epP.fisheye) {
    const punch = epP.zoomPunch ?? (epP.fisheye ? 0.16 : 0);
    scale *= 1 + epK * punch;
  }
  if (epP.collision) {
    const impact = Math.pow(Math.max(0, Math.sin(fxTime * Math.PI * 3.0)), 6);
    scale *= 1 + impact * epK * 0.14;
    rotDeg += impact * epK * 3.5 * Math.sign(Math.sin(fxTime * 9));
  }
  if (epP.spinBlur) {
    rotDeg += Math.sin(fxTime * 4.5) * 8 * epK;
    scale *= 1 + epK * 0.08;
  }

  const effClip: TimelineClip = {
    ...adjClip,
    effectPreset: {...ep, intensity: Math.round(epK * 100)},
  };
  const cssFilter = buildCssFilter(
    effClip,
    width,
    undefined,
    0,
    undefined,
    pulseBrightnessBoost,
    epDef
  );
  const usePixelPass = needsPixelGrading(effClip, undefined, 0, 0);
  const effMotionBlur = epP.motionBlur ? Math.round(epK * epP.motionBlur) : 0;
  const hasFilterOrTransform =
    usePixelPass ||
    effMotionBlur > 0 ||
    Math.abs(dx) > 0.01 ||
    Math.abs(dy) > 0.01 ||
    Math.abs(rotDeg) > 0.05 ||
    Math.abs(scale - 1) > 0.002 ||
    Math.abs(pulseBrightnessBoost) > 0.1 ||
    cssFilter !== 'brightness(100.0%) contrast(100.0%) saturate(100.0%)';

  if (hasFilterOrTransform) {
    const layerBuf = getLayerBuffer(width, height);
    if (layerBuf) {
      const [lCanv, lCtx] = layerBuf;
      lCtx.save();
      lCtx.setTransform(1, 0, 0, 1, 0, 0);
      lCtx.clearRect(0, 0, width, height);
      lCtx.drawImage(ctx.canvas, 0, 0, width, height);
      lCtx.restore();

      let drawSrc: HTMLCanvasElement = lCanv;
      if (usePixelPass) {
        const maxBuf = 720;
        const scaleRatio = Math.min(1, maxBuf / Math.max(width, height, 1));
        const bw = Math.max(4, Math.round(width * scaleRatio));
        const bh = Math.max(4, Math.round(height * scaleRatio));
        const scratch = getScratch(bw, bh);
        if (scratch) {
          const [sCanv, sCtx] = scratch;
          sCtx.save();
          sCtx.clearRect(0, 0, bw, bh);
          if ('filter' in sCtx) {
            sCtx.filter = cssFilter;
          }
          sCtx.drawImage(lCanv, 0, 0, bw, bh);
          sCtx.filter = 'none';
          applyPixelGrading(sCtx, bw, bh, effClip, undefined, 0, fxTime, 0);
          sCtx.restore();
          drawSrc = sCanv;
        }
      }

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(width / 2 + (dx / 100) * width, height / 2 + (dy / 100) * height);
      if (Math.abs(rotDeg) > 0.01) {
        ctx.rotate((rotDeg * Math.PI) / 180);
      }
      if (Math.abs(scale - 1) > 0.001) {
        ctx.scale(scale, scale);
      }
      if (!usePixelPass && 'filter' in ctx) {
        ctx.filter = cssFilter;
      }
      if (effMotionBlur > 0) {
        const taps = 4;
        const spread = (effMotionBlur / 100) * width * 0.045;
        for (let t = -taps; t <= taps; t++) {
          ctx.globalAlpha = t === 0 ? 0.5 : 0.09;
          ctx.drawImage(
            drawSrc,
            -width / 2 + (t / taps) * spread,
            -height / 2,
            width,
            height
          );
        }
      } else {
        ctx.drawImage(drawSrc, -width / 2, -height / 2, width, height);
      }
      ctx.restore();
    }
  }

  ctx.save();
  ctx.translate(width / 2, height / 2);
  renderEffectPresetOverlays(ctx, width, height, width, epP, epK, fxTime);
  ctx.restore();

  return epP.vignette ? epP.vignette * epK : 0;
}

function renderVisualClip(
  targetCtx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clip: TimelineClip,
  playhead: number,
  mediaCache: Map<string, LoadedMediaEntry>,
  frame: CanvasFrameSettings,
  options?: {
    selectedClipId?: string | null;
    rawMode?: boolean;
    activeCropClipId?: string | null;
    ignoreBlendMode?: boolean;
    preferProxy?: boolean;
  }
): number {
  const interp = interpolateClipProperties(clip, playhead);
  let transform = interp.transform;
  const fx: ClipVideoEffects | undefined = options?.rawMode
    ? undefined
    : clip.videoEffects;
  const ep = options?.rawMode ? undefined : clip.effectPreset;
  const epK = ep ? Math.max(0, Math.min(1, ep.intensity / 100)) : 0;
  const epDef = ep && epK > 0 ? getEffectPresetById(ep.id) : undefined;
  const epP = epDef?.params;

  const animRes = options?.rawMode
    ? null
    : applyClipAnimation(clip, playhead, transform);
  if (animRes) {
    transform = animRes.transform;
  }

  if (!options?.rawMode && clip.eyeContactCorrected) {
    transform = {
      ...transform,
      scale: transform.scale * 1.06,
      y: transform.y - 1.5,
    };
  }

  if (!options?.rawMode && clip.stabilize && clip.stabilize > 0) {
    const stabRatio = Math.max(0, Math.min(1, clip.stabilize / 100));
    transform = {
      ...transform,
      scale: transform.scale * (1 + stabRatio * 0.12),
    };
  }

  // Dynamic Motion FX: Camera Shake, Pulse Beat & Data-Driven Effect Presets
  let pulseBrightnessBoost = animRes?.flashBoost ?? 0;
  const glitchIntensity = animRes?.glitchIntensity ?? 0;
  if (fx) {
    if (fx.shake > 0) {
      const s = fx.shake / 100;
      const sx =
        (Math.sin(playhead * 37.3) * 0.6 + Math.sin(playhead * 63.1) * 0.4) *
        s *
        3.2;
      const sy =
        (Math.cos(playhead * 41.7) * 0.6 + Math.cos(playhead * 59.3) * 0.4) *
        s *
        3.2;
      const sr = Math.sin(playhead * 29.5) * s * 2.4;
      transform = {
        ...transform,
        x: transform.x + sx,
        y: transform.y + sy,
        rotation: transform.rotation + sr,
        scale: transform.scale * (1 + s * 0.05),
      };
    }
    if (fx.pulse > 0) {
      const p = fx.pulse / 100;
      const beat = Math.pow(Math.abs(Math.sin(playhead * Math.PI * 2)), 4);
      transform = {
        ...transform,
        scale: transform.scale * (1 + beat * p * 0.14),
      };
      pulseBrightnessBoost += beat * p * 22;
    }
  }
  if (epP && epK > 0) {
    const fxTime = playhead * (ep?.speed ?? 1);
    if (epP.shakeAmp) {
      const freq = epP.shakeFreq ?? 1;
      const sx =
        (Math.sin(fxTime * 42.1 * freq) * 0.65 +
          Math.sin(fxTime * 71.9 * freq) * 0.35) *
        epK *
        epP.shakeAmp;
      const sy =
        (Math.cos(fxTime * 47.3 * freq) * 0.65 +
          Math.cos(fxTime * 61.7 * freq) * 0.35) *
        epK *
        epP.shakeAmp;
      const sr = Math.sin(fxTime * 33.4 * freq) * epK * (epP.shakeAmp * 0.72);
      transform = {
        ...transform,
        x: transform.x + sx,
        y: transform.y + sy,
        rotation: transform.rotation + sr,
        scale: transform.scale * (1 + epK * 0.06),
      };
    }
    if (epP.wobbleAmp) {
      const wx = Math.sin(fxTime * 8.2) * epK * epP.wobbleAmp * 0.9;
      const wy = Math.cos(fxTime * 6.5) * epK * epP.wobbleAmp * 0.65;
      const wr = Math.sin(fxTime * 5.8) * epK * epP.wobbleAmp * 0.95;
      transform = {
        ...transform,
        x: transform.x + wx,
        y: transform.y + wy,
        rotation: transform.rotation + wr,
        scale: transform.scale * (1 + epK * 0.05),
      };
    }
    if (epP.pulseAmp) {
      const hz = epP.pulseHz ?? 2;
      const beat = Math.pow(Math.abs(Math.sin(fxTime * Math.PI * hz)), 4);
      transform = {
        ...transform,
        scale: transform.scale * (1 + beat * epK * epP.pulseAmp),
      };
    }
    if (epP.strobeAmp) {
      const hz = epP.strobeHz ?? 3;
      const strobe = Math.pow(Math.max(0, Math.sin(fxTime * Math.PI * 2 * hz)), 3);
      pulseBrightnessBoost += epP.blackFlash
        ? -strobe * epK * Math.min(72, epP.strobeAmp)
        : strobe * epK * epP.strobeAmp;
    }
    if (epP.zoomPunch || epP.fisheye) {
      const punch = epP.zoomPunch ?? (epP.fisheye ? 0.16 : 0);
      transform = {
        ...transform,
        scale: transform.scale * (1 + epK * punch),
      };
    }
    if (epP.collision) {
      const impact = Math.pow(Math.max(0, Math.sin(fxTime * Math.PI * 3.0)), 6);
      transform = {
        ...transform,
        scale: transform.scale * (1 + impact * epK * 0.14),
        rotation: transform.rotation + (impact * epK * 3.5 * Math.sign(Math.sin(fxTime * 9))),
      };
    }
    if (epP.spinBlur) {
      const spin = Math.sin(fxTime * 4.5) * 8 * epK;
      transform = {
        ...transform,
        rotation: transform.rotation + spin,
        scale: transform.scale * (1 + epK * 0.08),
      };
    }
  }

  const hasMask =
    !options?.rawMode && Boolean(clip.mask && clip.mask.type !== 'none');
  const hasCutout =
    !options?.rawMode &&
    Boolean(clip.aiCutout?.enabled && clip.aiCutout?.maskDataUrl);
  const hasLayerIsolation = hasMask || hasCutout;

  // If masked or AI-cutout, draw clip isolated into layerCanvas first
  let drawCtx = targetCtx;
  let layerBuf: [HTMLCanvasElement, CanvasRenderingContext2D] | null = null;
  if (hasLayerIsolation) {
    layerBuf = getLayerBuffer(width, height);
    if (layerBuf) {
      drawCtx = layerBuf[1];
      drawCtx.clearRect(0, 0, width, height);
    }
  }

  let clipVignette = 0;
  let cutoutRect: {
    cx: number;
    cy: number;
    rotDeg: number;
    scaleX: number;
    scaleY: number;
    drawW: number;
    drawH: number;
    cropX: number;
    cropY: number;
    cropW: number;
    cropH: number;
  } | null = null;

  if (clip.type === 'text' && clip.textStyle) {
    drawTextClip(
      drawCtx,
      width,
      height,
      clip,
      playhead,
      transform,
      options?.rawMode || hasLayerIsolation || options?.ignoreBlendMode
    );
  } else if (clip.type === 'shape' && clip.shapeStyle) {
    drawShapeClip(
      drawCtx,
      width,
      height,
      clip,
      transform,
      hasLayerIsolation || options?.ignoreBlendMode
    );
  } else if (clip.type === 'doodle' && clip.doodleStrokes) {
    drawDoodleClip(
      drawCtx,
      width,
      height,
      clip,
      transform,
      hasLayerIsolation || options?.ignoreBlendMode
    );
  } else if (clip.mediaId) {
    const media = mediaCache.get(clip.mediaId);
    let sourceEl: HTMLImageElement | HTMLVideoElement | null = null;
    let srcW = 0;
    let srcH = 0;

    const imgCandidate = options?.preferProxy
      ? media?.proxyImage ?? media?.image
      : media?.image ?? media?.proxyImage;
    const vidCandidate =
      options?.preferProxy && media?.proxyVideo && media.proxyVideo.readyState >= 2
        ? media.proxyVideo
        : media?.video && media.video.readyState >= 2
          ? media.video
          : media?.proxyVideo && media.proxyVideo.readyState >= 2
            ? media.proxyVideo
            : undefined;

    if (
      clip.type === 'image' &&
      imgCandidate &&
      imgCandidate.complete &&
      imgCandidate.naturalWidth > 0
    ) {
      sourceEl = imgCandidate;
      srcW = imgCandidate.naturalWidth;
      srcH = imgCandidate.naturalHeight;
    } else if (clip.type === 'video' && vidCandidate) {
      sourceEl = vidCandidate;
      srcW = vidCandidate.videoWidth || 1280;
      srcH = vidCandidate.videoHeight || 720;
    }

    if (sourceEl && srcW > 0 && srcH > 0) {
      const editingCrop = options?.activeCropClipId === clip.id;
      const crop = !editingCrop && clip.crop ? clip.crop : null;
      const sx = crop ? Math.max(0, Math.min(0.95, crop.x)) * srcW : 0;
      const sy = crop ? Math.max(0, Math.min(0.95, crop.y)) * srcH : 0;
      const sw = crop
        ? Math.max(4, Math.min(srcW - sx, crop.width * srcW))
        : srcW;
      const sh = crop
        ? Math.max(4, Math.min(srcH - sy, crop.height * srcH))
        : srcH;

      const isOverlay = clip.track === 'overlay';
      const padScale =
        !isOverlay && !options?.rawMode && frame.padding > 0
          ? Math.max(0.4, 1 - (frame.padding * 2) / 100)
          : 1;
      const baseBoxW = (isOverlay ? width * 0.52 : width) * padScale;
      const baseBoxH = (isOverlay ? height * 0.52 : height) * padScale;

      const srcAspect = sw / sh;
      const boxAspect = baseBoxW / baseBoxH;

      let drawW: number;
      let drawH: number;
      if (isOverlay || (!options?.rawMode && frame.padding > 0)) {
        if (srcAspect > boxAspect) {
          drawW = baseBoxW;
          drawH = baseBoxW / srcAspect;
        } else {
          drawH = baseBoxH;
          drawW = baseBoxH * srcAspect;
        }
      } else {
        if (srcAspect > boxAspect) {
          drawH = baseBoxH;
          drawW = baseBoxH * srcAspect;
        } else {
          drawW = baseBoxW;
          drawH = baseBoxW / srcAspect;
        }
      }

      if (!options?.rawMode && clip.aiExpanded && !hasLayerIsolation) {
        drawCtx.save();
        if ('filter' in drawCtx) {
          drawCtx.filter = `blur(${Math.max(12, Math.round(width * 0.025))}px) brightness(0.75) saturate(1.18)`;
        }
        const coverScale = Math.max(width / Math.max(1, drawW), height / Math.max(1, drawH)) * 1.12;
        drawCtx.drawImage(
          sourceEl,
          sx,
          sy,
          sw,
          sh,
          (width - drawW * coverScale) / 2,
          (height - drawH * coverScale) / 2,
          drawW * coverScale,
          drawH * coverScale
        );
        drawCtx.restore();
      }

      const preset = options?.rawMode
        ? undefined
        : getFilterPresetById(clip.filterPreset?.id);
      const intensity = interp.filterIntensity;
      if (!options?.rawMode) {
        clipVignette =
          clip.adjustments.vignette +
          (preset?.vignetteBoost ? (preset.vignetteBoost * intensity) / 100 : 0) +
          (epP?.vignette ? epP.vignette * epK : 0);
      }

      drawCtx.save();
      const cx = width / 2 + (transform.x / 100) * width;
      const cy = height / 2 + (transform.y / 100) * height;
      const straightenDeg = crop?.straighten ?? 0;

      const rotDeg = transform.rotation + straightenDeg;
      const scaleX = transform.scale * (transform.flipH ? -1 : 1);
      const scaleY = transform.scale * (transform.flipV ? -1 : 1);

      cutoutRect = {
        cx,
        cy,
        rotDeg,
        scaleX,
        scaleY,
        drawW,
        drawH,
        cropX: crop ? Math.max(0, Math.min(0.95, crop.x)) : 0,
        cropY: crop ? Math.max(0, Math.min(0.95, crop.y)) : 0,
        cropW: crop ? Math.max(0.05, Math.min(1, crop.width)) : 1,
        cropH: crop ? Math.max(0.05, Math.min(1, crop.height)) : 1,
      };

      drawCtx.translate(cx, cy);
      drawCtx.rotate((rotDeg * Math.PI) / 180);
      drawCtx.scale(scaleX, scaleY);
      if (!hasLayerIsolation) {
        drawCtx.globalAlpha = Math.max(0, Math.min(1, transform.opacity));
        if (!options?.rawMode && !options?.ignoreBlendMode) {
          drawCtx.globalCompositeOperation = mapBlendMode(clip.blendMode);
        }
      }

      const frameRadius =
        !isOverlay && !options?.rawMode
          ? (frame.borderRadius * Math.min(width, height)) / 1080
          : 0;

      if (!isOverlay && !options?.rawMode && frame.shadow > 0) {
        drawCtx.shadowColor = `rgba(0, 0, 0, ${(frame.shadow / 100) * 0.78})`;
        drawCtx.shadowBlur = (frame.shadow / 100) * 48;
        drawCtx.shadowOffsetY = (frame.shadow / 100) * 16;
      } else if (!options?.rawMode && epP && epK > 0 && epP.edgeGlowColor) {
        drawCtx.shadowColor = epP.edgeGlowColor;
        drawCtx.shadowBlur = Math.round(36 * epK);
      }

      if (frameRadius > 0) {
        drawCtx.beginPath();
        drawCtx.roundRect(-drawW / 2, -drawH / 2, drawW, drawH, frameRadius);
        if (!isOverlay && !options?.rawMode && frame.shadow > 0) {
          drawCtx.fillStyle = '#000000';
          drawCtx.fill();
          drawCtx.shadowColor = 'transparent';
          drawCtx.shadowBlur = 0;
          drawCtx.shadowOffsetY = 0;
        }
        drawCtx.clip();
      }

      if (animRes?.irisRatio !== null && animRes?.irisRatio !== undefined) {
        const irisR = Math.max(4, animRes.irisRatio * Math.hypot(drawW, drawH) * 0.56);
        drawCtx.beginPath();
        drawCtx.arc(0, 0, irisR, 0, Math.PI * 2);
        drawCtx.clip();
      }

      const usePixelPass =
        !options?.rawMode &&
        needsPixelGrading(clip, preset, intensity, glitchIntensity);
      const mirrorSplit = (fx?.mirrorSplit || epP?.prismSplit || 0) as 0 | 2 | 4;
      const effMotionBlur = Math.max(
        fx?.motionBlur ?? 0,
        epP?.motionBlur ? Math.round(epK * epP.motionBlur) : 0
      );
      const effBlur = interp.blur + (animRes?.blurBoost ?? 0);

      if (usePixelPass) {
        const maxBuf = 720;
        const scaleRatio = Math.min(1, maxBuf / Math.max(drawW, drawH, 1));
        const bw = Math.max(4, Math.round(drawW * scaleRatio));
        const bh = Math.max(4, Math.round(drawH * scaleRatio));
        const scratch = getScratch(bw, bh);
        if (scratch) {
          const [sCanv, sCtx] = scratch;
          sCtx.save();
          sCtx.clearRect(0, 0, bw, bh);
          if ('filter' in sCtx) {
            sCtx.filter = buildCssFilter(
              clip,
              width,
              preset,
              intensity,
              effBlur,
              pulseBrightnessBoost,
              epDef
            );
          }
          drawSourceWithMirror(sCtx, sourceEl, sx, sy, sw, sh, 0, 0, bw, bh, mirrorSplit);
          sCtx.filter = 'none';
          applyPixelGrading(
            sCtx,
            bw,
            bh,
            clip,
            preset,
            intensity,
            playhead,
            glitchIntensity
          );
          sCtx.restore();

          if (effMotionBlur > 0) {
            const taps = 4;
            const spread = (effMotionBlur / 100) * drawW * 0.045;
            const baseAlpha = drawCtx.globalAlpha;
            for (let t = -taps; t <= taps; t++) {
              drawCtx.globalAlpha = baseAlpha * (t === 0 ? 0.5 : 0.09);
              drawCtx.drawImage(
                sCanv,
                -drawW / 2 + (t / taps) * spread,
                -drawH / 2,
                drawW,
                drawH
              );
            }
            drawCtx.globalAlpha = baseAlpha;
          } else {
            drawCtx.drawImage(sCanv, -drawW / 2, -drawH / 2, drawW, drawH);
          }
        }
      } else {
        if (!options?.rawMode && 'filter' in drawCtx) {
          drawCtx.filter = buildCssFilter(
            clip,
            width,
            preset,
            intensity,
            effBlur,
            pulseBrightnessBoost,
            epDef
          );
        }
        if (effMotionBlur > 0) {
          const taps = 4;
          const spread = (effMotionBlur / 100) * drawW * 0.045;
          const baseAlpha = drawCtx.globalAlpha;
          for (let t = -taps; t <= taps; t++) {
            drawCtx.globalAlpha = baseAlpha * (t === 0 ? 0.5 : 0.09);
            drawSourceWithMirror(
              drawCtx,
              sourceEl,
              sx,
              sy,
              sw,
              sh,
              -drawW / 2 + (t / taps) * spread,
              -drawH / 2,
              drawW,
              drawH,
              mirrorSplit
            );
          }
          drawCtx.globalAlpha = baseAlpha;
        } else {
          drawSourceWithMirror(
            drawCtx,
            sourceEl,
            sx,
            sy,
            sw,
            sh,
            -drawW / 2,
            -drawH / 2,
            drawW,
            drawH,
            mirrorSplit
          );
        }
      }

      // Light Leak, Optical Bloom, Beams, Rays, Flash, Slice & Creative Overlays
      if (!options?.rawMode && epP && epK > 0) {
        const fxTime = playhead * (ep?.speed ?? 1);
        renderEffectPresetOverlays(drawCtx, drawW, drawH, width, epP, epK, fxTime);
      }

      // Temperature tint wash (only inside non-transparent pixels if chroma-keyed)
      const temp = options?.rawMode ? 0 : clip.adjustments.temperature;
      if (temp !== 0 && !clip.chromaKey?.enabled) {
        drawCtx.filter = 'none';
        drawCtx.globalCompositeOperation = temp > 0 ? 'soft-light' : 'color';
        const tIntensity = Math.min(0.45, Math.abs(temp) / 180);
        drawCtx.fillStyle =
          temp > 0
            ? `rgba(255, 132, 36, ${tIntensity})`
            : `rgba(56, 152, 255, ${tIntensity})`;
        drawCtx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
      }

      // Live Portrait Retouch Soft Glow Pass
      if (!options?.rawMode && clip.retouch && (clip.retouch.smooth > 0 || clip.retouch.brighten > 0)) {
        drawCtx.filter = 'none';
        drawCtx.globalCompositeOperation = 'soft-light';
        const glowAlpha = Math.min(
          0.34,
          ((clip.retouch.smooth ?? 0) * 0.002 + (clip.retouch.brighten ?? 0) * 0.0014)
        );
        const rGrad = drawCtx.createRadialGradient(
          0,
          -drawH * 0.06,
          drawW * 0.04,
          0,
          -drawH * 0.06,
          Math.max(drawW, drawH) * 0.56
        );
        rGrad.addColorStop(0, `rgba(255, 244, 236, ${glowAlpha.toFixed(3)})`);
        rGrad.addColorStop(1, 'rgba(255, 244, 236, 0)');
        drawCtx.fillStyle = rGrad;
        drawCtx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
      }

      // Live Studio Relight Directional Pass
      if (!options?.rawMode && clip.relight?.enabled && clip.relight.intensity > 0) {
        const k = Math.max(0, Math.min(1, clip.relight.intensity / 100));
        const rgb =
          clip.relight.preset === 'warm'
            ? '255, 168, 92'
            : clip.relight.preset === 'cool'
              ? '96, 198, 255'
              : clip.relight.preset === 'neon'
                ? '255, 62, 165'
                : '255, 246, 228';
        const lx =
          clip.relight.direction === 'left'
            ? -drawW * 0.36
            : clip.relight.direction === 'right'
              ? drawW * 0.36
              : 0;
        const ly =
          clip.relight.direction === 'rim'
            ? -drawH * 0.38
            : -drawH * 0.1;

        drawCtx.filter = 'none';
        drawCtx.globalCompositeOperation = 'screen';
        const lGrad = drawCtx.createRadialGradient(
          lx,
          ly,
          drawW * 0.02,
          lx,
          ly,
          Math.max(drawW, drawH) * 0.78
        );
        lGrad.addColorStop(0, `rgba(${rgb}, ${(0.46 * k).toFixed(3)})`);
        lGrad.addColorStop(0.55, `rgba(${rgb}, ${(0.18 * k).toFixed(3)})`);
        lGrad.addColorStop(1, `rgba(${rgb}, 0)`);
        drawCtx.fillStyle = lGrad;
        drawCtx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
      }

      // Frame border stroke
      if (!isOverlay && !options?.rawMode && frame.borderWidth > 0) {
        drawCtx.filter = 'none';
        drawCtx.globalCompositeOperation = 'source-over';
        drawCtx.strokeStyle = frame.borderColor || '#FFFFFF';
        drawCtx.lineWidth = (frame.borderWidth * Math.min(width, height)) / 540;
        if (frameRadius > 0) {
          drawCtx.beginPath();
          drawCtx.roundRect(-drawW / 2, -drawH / 2, drawW, drawH, frameRadius);
          drawCtx.stroke();
        } else {
          drawCtx.strokeRect(-drawW / 2, -drawH / 2, drawW, drawH);
        }
      }

      // Selected PIP dashed border
      if (
        isOverlay &&
        options?.selectedClipId &&
        clip.id === options.selectedClipId
      ) {
        drawCtx.filter = 'none';
        drawCtx.globalCompositeOperation = 'source-over';
        drawCtx.strokeStyle = '#FF2E93';
        drawCtx.lineWidth = Math.max(2, width / 320);
        drawCtx.setLineDash([8, 6]);
        drawCtx.strokeRect(-drawW / 2, -drawH / 2, drawW, drawH);
      }

      drawCtx.restore();
    }
  }

  // Composite AI Cutout + Feathered Shape Mask onto targetCtx
  if (hasLayerIsolation && layerBuf) {
    const [lCanv, lCtx] = layerBuf;

    if (hasCutout && clip.aiCutout?.maskDataUrl && cutoutRect) {
      const cutoutImg = getCutoutMaskImage(clip.aiCutout.maskDataUrl);
      if (cutoutImg && cutoutImg.complete && cutoutImg.naturalWidth > 0) {
        const maskBuf = getMaskBuffer(width, height);
        if (maskBuf) {
          const [mCanv, mCtx] = maskBuf;
          mCtx.save();
          mCtx.clearRect(0, 0, width, height);
          mCtx.translate(cutoutRect.cx, cutoutRect.cy);
          mCtx.rotate((cutoutRect.rotDeg * Math.PI) / 180);
          mCtx.scale(cutoutRect.scaleX, cutoutRect.scaleY);
          const edgeBlur = Math.max(0, clip.aiCutout.softness ?? 0);
          if ('filter' in mCtx && edgeBlur > 0.2) {
            mCtx.filter = `blur(${edgeBlur.toFixed(1)}px)`;
          }
          const mw = cutoutImg.naturalWidth;
          const mh = cutoutImg.naturalHeight;
          mCtx.drawImage(
            cutoutImg,
            cutoutRect.cropX * mw,
            cutoutRect.cropY * mh,
            cutoutRect.cropW * mw,
            cutoutRect.cropH * mh,
            -cutoutRect.drawW / 2,
            -cutoutRect.drawH / 2,
            cutoutRect.drawW,
            cutoutRect.drawH
          );
          mCtx.restore();

          lCtx.save();
          lCtx.globalCompositeOperation = 'destination-in';
          lCtx.drawImage(mCanv, 0, 0, width, height);
          lCtx.restore();
        }
      }
    }

    if (hasMask && clip.mask) {
      const maskBuf = getMaskBuffer(width, height);
      if (maskBuf) {
        const [mCanv, mCtx] = maskBuf;
        mCtx.save();
        mCtx.clearRect(0, 0, width, height);
        const featherPx = Math.max(0, (clip.mask.feather * Math.min(width, height)) / 1080);
        if ('filter' in mCtx && featherPx > 0.2) {
          mCtx.filter = `blur(${featherPx.toFixed(1)}px)`;
        }
        drawMaskShapePath(mCtx, width, height, clip.mask);
        mCtx.restore();

        lCtx.save();
        lCtx.globalCompositeOperation = clip.mask.invert
          ? 'destination-out'
          : 'destination-in';
        lCtx.drawImage(mCanv, 0, 0, width, height);
        lCtx.restore();
      }
    }

    targetCtx.save();
    targetCtx.globalAlpha = Math.max(0, Math.min(1, transform.opacity));
    if (!options?.rawMode && !options?.ignoreBlendMode) {
      targetCtx.globalCompositeOperation = mapBlendMode(clip.blendMode);
    }
    const cutoutStroke = hasCutout ? Math.max(0, clip.aiCutout?.strokeWidth ?? 0) : 0;
    if (cutoutStroke > 0.2) {
      const scaledStroke = Math.max(1, (cutoutStroke * Math.min(width, height)) / 1080);
      targetCtx.shadowColor = clip.aiCutout?.strokeColor || '#FFFFFF';
      targetCtx.shadowBlur = scaledStroke * 1.4;
      for (const [ox, oy] of [
        [-scaledStroke, 0],
        [scaledStroke, 0],
        [0, -scaledStroke],
        [0, scaledStroke],
      ]) {
        targetCtx.drawImage(lCanv, ox, oy, width, height);
      }
      targetCtx.shadowBlur = 0;
    }
    targetCtx.drawImage(lCanv, 0, 0, width, height);
    targetCtx.restore();
  }

  return clipVignette;
}

interface ActiveTransitionMatch {
  clipA: TimelineClip;
  clipB: TimelineClip;
  type: TransitionType;
  progress: number; // 0 to 1
  cutTime: number;
}

function findActiveTransitions(
  clips: TimelineClip[],
  playhead: number
): ActiveTransitionMatch[] {
  const matches: ActiveTransitionMatch[] = [];
  for (const track of ['main', 'overlay'] as const) {
    const sorted = clips
      .filter((c) => c.track === track && !c.hidden)
      .sort((a, b) => a.startTime - b.startTime);

    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (!a.transitionOut) continue;
      const aEnd = a.startTime + a.duration;
      if (Math.abs(aEnd - b.startTime) > 0.08) continue;

      const maxSafeHalf = Math.min(
        a.duration * 0.45,
        b.duration * 0.45,
        a.transitionOut.duration / 2
      );
      if (maxSafeHalf <= 0.02) continue;

      const winStart = aEnd - maxSafeHalf;
      const winEnd = aEnd + maxSafeHalf;
      if (playhead >= winStart && playhead <= winEnd) {
        const progress = Math.max(
          0,
          Math.min(1, (playhead - winStart) / Math.max(0.001, winEnd - winStart))
        );
        matches.push({
          clipA: a,
          clipB: b,
          type: a.transitionOut.id,
          progress,
          cutTime: aEnd,
        });
      }
    }
  }
  return matches;
}

function compositeTransitionFrames(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  canvA: HTMLCanvasElement,
  canvB: HTMLCanvasElement,
  type: TransitionType,
  p: number
): void {
  const meta = getTransitionMeta(type);
  const spec = meta?.engine;
  const ease = evaluateEasing(p, spec?.easing ?? 'ease-in-out');

  const mode = spec?.mode ?? (
    type === 'fade-black' || type === 'fade-white'
      ? 'dip-color'
      : type === 'flash'
        ? 'flash-cut'
        : type === 'slide-left' || type === 'slide-right' || type === 'slide-up' || type === 'slide-down'
          ? 'slide'
          : type === 'push-left'
            ? 'push'
            : type === 'zoom-in' || type === 'zoom-out'
              ? 'zoom'
              : type === 'spin-360'
                ? 'spin'
                : type === 'whip-pan'
                  ? 'whip'
                  : type === 'glitch-rgb'
                    ? 'glitch'
                    : type === 'wipe-diagonal'
                      ? 'wipe-diag'
                      : type === 'circle-iris'
                        ? 'iris'
                        : 'dissolve'
  );

  switch (mode) {
    case 'dissolve': {
      ctx.save();
      ctx.globalAlpha = 1 - ease;
      ctx.drawImage(canvA, 0, 0, w, h);
      if (spec?.additive) {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.globalAlpha = ease;
      if (spec?.zoomB && spec.zoomB !== 1) {
        const s = spec.zoomB + (1 - spec.zoomB) * ease;
        ctx.translate(w / 2, h / 2);
        ctx.scale(s, s);
        ctx.drawImage(canvB, -w / 2, -h / 2, w, h);
      } else {
        ctx.drawImage(canvB, 0, 0, w, h);
      }
      if (spec?.flashColor && spec.flashPeak) {
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = spec.flashColor;
        ctx.globalAlpha = Math.sin(p * Math.PI) * spec.flashPeak;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
      break;
    }

    case 'dip-color': {
      const col =
        spec?.dipColor ?? (type === 'fade-white' ? '#FFFFFF' : '#000000');
      ctx.save();
      if (p < 0.5) {
        const k = p * 2;
        if (spec?.zoomA) {
          const s = 1 + k * spec.zoomA;
          ctx.translate(w / 2, h / 2);
          ctx.scale(s, s);
          ctx.drawImage(canvA, -w / 2, -h / 2, w, h);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        } else {
          ctx.drawImage(canvA, 0, 0, w, h);
        }
        ctx.fillStyle = col;
        ctx.globalAlpha = k;
        ctx.fillRect(0, 0, w, h);
      } else {
        const k = (p - 0.5) * 2;
        ctx.drawImage(canvB, 0, 0, w, h);
        ctx.fillStyle = col;
        ctx.globalAlpha = 1 - k;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
      break;
    }

    case 'flash-cut': {
      const flashCol = spec?.flashColor ?? '#FFFFFF';
      const peak = spec?.flashPeak ?? 1.0;
      ctx.save();
      if (spec?.zoomA && p < 0.5) {
        const s = 1 + p * 2 * spec.zoomA;
        ctx.translate(w / 2, h / 2);
        ctx.scale(s, s);
        ctx.drawImage(canvA, -w / 2, -h / 2, w, h);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      } else {
        const shake = spec?.shakeAmp ? Math.sin(p * 42) * w * spec.shakeAmp * Math.sin(p * Math.PI) : 0;
        ctx.drawImage(p < 0.5 ? canvA : canvB, shake, 0, w, h);
      }
      const flashAlpha = Math.max(0, 1 - Math.abs(p - 0.5) * 2.4) * peak;
      ctx.fillStyle = flashCol;
      ctx.globalAlpha = Math.min(1, flashAlpha * 1.1);
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'slide': {
      const dx = spec?.dirX ?? (type === 'slide-left' ? -1 : type === 'slide-right' ? 1 : 0);
      const dy = spec?.dirY ?? (type === 'slide-up' ? -1 : type === 'slide-down' ? 1 : 0);
      ctx.save();
      ctx.drawImage(canvA, 0, 0, w, h);
      ctx.drawImage(canvB, -dx * (1 - ease) * w, -dy * (1 - ease) * h, w, h);
      ctx.restore();
      break;
    }

    case 'push': {
      const dx = spec?.dirX ?? -1;
      const dy = spec?.dirY ?? 0;
      ctx.save();
      ctx.drawImage(canvA, dx * ease * w, dy * ease * h, w, h);
      ctx.drawImage(canvB, -dx * (1 - ease) * w, -dy * (1 - ease) * h, w, h);
      ctx.restore();
      break;
    }

    case 'zoom': {
      const zA = spec?.zoomA ?? (type === 'zoom-out' ? -0.45 : 0.85);
      const zB = spec?.zoomB ?? (type === 'zoom-out' ? 1.6 : 0.65);
      ctx.save();
      const sA = Math.max(0.15, 1 + ease * zA);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(sA, sA);
      ctx.globalAlpha = Math.max(0, 1 - ease * 1.2);
      ctx.drawImage(canvA, -w / 2, -h / 2, w, h);
      ctx.restore();

      const sB = Math.max(0.1, zB + ease * (1 - zB));
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(sB, sB);
      ctx.globalAlpha = ease;
      ctx.drawImage(canvB, -w / 2, -h / 2, w, h);
      ctx.restore();
      ctx.restore();
      break;
    }

    case 'spin': {
      const totalRad = ((spec?.rotDeg ?? 360) * Math.PI) / 180;
      const zA = spec?.zoomA ?? -0.35;
      const zB = spec?.zoomB ?? 0.65;
      ctx.save();
      if (p < 0.5) {
        const k = evaluateEasing(p * 2, 'ease-in');
        ctx.translate(w / 2, h / 2);
        ctx.rotate(k * (totalRad * 0.5));
        const s = Math.max(0.15, 1 + k * zA);
        ctx.scale(s, s);
        ctx.globalAlpha = Math.max(0.1, 1 - k * 0.3);
        ctx.drawImage(canvA, -w / 2, -h / 2, w, h);
      } else {
        const k = evaluateEasing((p - 0.5) * 2, 'ease-out');
        ctx.translate(w / 2, h / 2);
        ctx.rotate((-1 + k) * (totalRad * 0.5));
        const s = Math.max(0.15, zB + k * (1 - zB));
        ctx.scale(s, s);
        ctx.globalAlpha = 0.7 + k * 0.3;
        ctx.drawImage(canvB, -w / 2, -h / 2, w, h);
      }
      ctx.restore();
      break;
    }

    case 'whip': {
      const dx = spec?.dirX ?? -1;
      const dy = spec?.dirY ?? 0;
      const taps = Math.min(4, Math.max(2, Math.round((spec?.blurTaps ?? 5) / 2)));
      ctx.save();
      const blurStrength = Math.sin(p * Math.PI) * 0.055;
      const oxA = dx * ease * w;
      const oyA = dy * ease * h;
      const oxB = -dx * (1 - ease) * w;
      const oyB = -dy * (1 - ease) * h;
      for (let tap = -taps; tap <= taps; tap++) {
        ctx.globalAlpha = tap === 0 ? 0.55 : 0.12;
        ctx.drawImage(canvA, oxA + dx * tap * w * blurStrength, oyA + dy * tap * h * blurStrength, w, h);
        ctx.drawImage(canvB, oxB + dx * tap * w * blurStrength, oyB + dy * tap * h * blurStrength, w, h);
      }
      ctx.restore();
      break;
    }

    case 'glitch': {
      const slices = spec?.glitchSlices ?? 10;
      const shiftFactor = spec?.glitchShift ?? 0.09;
      ctx.save();
      const base = p < 0.5 ? canvA : canvB;
      const alt = p < 0.5 ? canvB : canvA;
      ctx.drawImage(base, 0, 0, w, h);
      const glitchPower = Math.sin(p * Math.PI);
      const sliceH = Math.ceil(h / slices);
      for (let s = 0; s < slices; s++) {
        const seed = Math.sin(s * 19.3 + p * 47.1);
        const shift = seed * w * shiftFactor * glitchPower;
        const srcCanv = Math.abs(seed) > 0.3 ? alt : base;
        ctx.drawImage(srcCanv, 0, s * sliceH, w, sliceH, shift, s * sliceH, w, sliceH);
      }
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.28 * glitchPower;
      ctx.fillStyle = spec?.flashColor ?? '#FF2E93';
      ctx.fillRect(0, ((p * 7) % 1) * h, w, Math.max(4, h * 0.04));
      ctx.fillStyle = '#00F0FF';
      ctx.fillRect(0, ((p * 3 + 0.4) % 1) * h, w, Math.max(3, h * 0.03));
      ctx.restore();
      break;
    }

    case 'wipe-diag': {
      const rev = (spec?.dirX ?? 1) < 0;
      ctx.save();
      ctx.drawImage(canvA, 0, 0, w, h);
      ctx.beginPath();
      const k = ease * 2;
      if (!rev) {
        ctx.moveTo(0, 0);
        ctx.lineTo(k * w, 0);
        ctx.lineTo(0, k * h);
      } else {
        ctx.moveTo(w, 0);
        ctx.lineTo(w - k * w, 0);
        ctx.lineTo(w, k * h);
      }
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(canvB, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'wipe-line': {
      const dx = spec?.dirX ?? 1;
      const dy = spec?.dirY ?? 0;
      ctx.save();
      ctx.drawImage(canvA, 0, 0, w, h);
      ctx.beginPath();
      if (dx > 0) ctx.rect(0, 0, ease * w, h);
      else if (dx < 0) ctx.rect((1 - ease) * w, 0, ease * w, h);
      else if (dy > 0) ctx.rect(0, 0, w, ease * h);
      else ctx.rect(0, (1 - ease) * h, w, ease * h);
      ctx.clip();
      ctx.drawImage(canvB, 0, 0, w, h);
      if (spec?.flashColor && spec.flashPeak) {
        ctx.fillStyle = spec.flashColor;
        ctx.globalAlpha = Math.sin(p * Math.PI) * spec.flashPeak;
        const barX = dx > 0 ? ease * w - 4 : dx < 0 ? (1 - ease) * w - 4 : 0;
        const barY = dy > 0 ? ease * h - 4 : dy < 0 ? (1 - ease) * h - 4 : 0;
        ctx.fillRect(dx !== 0 ? barX : 0, dy !== 0 ? barY : 0, dx !== 0 ? 8 : w, dy !== 0 ? 8 : h);
      }
      ctx.restore();
      break;
    }

    case 'iris': {
      const shape = spec?.irisShape ?? 'circle';
      ctx.save();
      ctx.drawImage(canvA, 0, 0, w, h);
      ctx.beginPath();
      if (shape === 'diamond') {
        const rw = ease * w * 1.1;
        const rh = ease * h * 1.1;
        ctx.moveTo(w / 2, h / 2 - rh);
        ctx.lineTo(w / 2 + rw, h / 2);
        ctx.lineTo(w / 2, h / 2 + rh);
        ctx.lineTo(w / 2 - rw, h / 2);
        ctx.closePath();
      } else if (shape === 'rect') {
        const rw = ease * w;
        const rh = ease * h;
        ctx.rect((w - rw) / 2, (h - rh) / 2, rw, rh);
      } else {
        const maxR = Math.hypot(w, h) * 0.52;
        ctx.arc(w / 2, h / 2, Math.max(1, ease * maxR), 0, Math.PI * 2);
      }
      ctx.clip();
      ctx.drawImage(canvB, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'split': {
      const axis = spec?.splitAxis ?? 'h';
      ctx.save();
      ctx.drawImage(canvA, 0, 0, w, h);
      ctx.beginPath();
      if (axis === 'h') {
        const halfW = (ease * w) / 2;
        ctx.rect(w / 2 - halfW, 0, halfW * 2, h);
      } else {
        const halfH = (ease * h) / 2;
        ctx.rect(0, h / 2 - halfH, w, halfH * 2);
      }
      ctx.clip();
      ctx.drawImage(canvB, 0, 0, w, h);
      if (spec?.dipColor && spec.flashPeak) {
        ctx.fillStyle = spec.dipColor;
        ctx.globalAlpha = Math.sin(p * Math.PI) * spec.flashPeak;
        ctx.fillRect(0, h / 2 - 2, w, 4);
      }
      ctx.restore();
      break;
    }

    case 'blinds': {
      const count = spec?.blindsCount ?? 6;
      const vert = spec?.splitAxis === 'v';
      ctx.save();
      ctx.drawImage(canvA, 0, 0, w, h);
      ctx.beginPath();
      if (!vert) {
        const slotW = w / count;
        for (let i = 0; i < count; i++) {
          ctx.rect(i * slotW, 0, slotW * ease, h);
        }
      } else {
        const slotH = h / count;
        for (let i = 0; i < count; i++) {
          ctx.rect(0, i * slotH, w, slotH * ease);
        }
      }
      ctx.clip();
      ctx.drawImage(canvB, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'clock': {
      ctx.save();
      ctx.drawImage(canvA, 0, 0, w, h);
      const r = Math.hypot(w, h) * 0.6;
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2);
      ctx.arc(w / 2, h / 2, r, -Math.PI / 2, -Math.PI / 2 + ease * Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(canvB, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'blur-mix': {
      const taps = Math.min(4, Math.max(2, Math.round((spec?.blurTaps ?? 6) / 2)));
      const spread = Math.sin(p * Math.PI) * 0.022;
      const zA = spec?.zoomA ?? 0;
      const zB = spec?.zoomB ?? 1;
      ctx.save();
      ctx.globalAlpha = (1 - ease) / taps;
      for (let i = -taps; i <= taps; i++) {
        const s = 1 + ease * zA;
        ctx.drawImage(canvA, i * w * spread, i * h * spread * 0.4, w * s, h * s);
      }
      ctx.globalAlpha = ease / taps;
      for (let i = -taps; i <= taps; i++) {
        const s = zB + ease * (1 - zB);
        ctx.drawImage(canvB, i * w * spread, i * h * spread * 0.4, w * s, h * s);
      }
      if (spec?.flashColor && spec.flashPeak) {
        ctx.fillStyle = spec.flashColor;
        ctx.globalAlpha = Math.sin(p * Math.PI) * spec.flashPeak;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
      break;
    }

    case 'shake-cut': {
      const amp = (spec?.shakeAmp ?? 0.08) * Math.sin(p * Math.PI);
      const dx = Math.sin(p * 62) * w * amp;
      const dy = Math.cos(p * 54) * h * amp * 0.85;
      const rot = spec?.rotDeg ? (Math.sin(p * 44) * spec.rotDeg * Math.PI) / 180 * Math.sin(p * Math.PI) : 0;
      ctx.save();
      ctx.translate(w / 2 + dx, h / 2 + dy);
      if (rot) ctx.rotate(rot);
      const s = 1 + amp * 1.6;
      ctx.scale(s, s);
      ctx.drawImage(p < 0.5 ? canvA : canvB, -w / 2, -h / 2, w, h);
      if (spec?.glitchSlices) {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.24 * Math.sin(p * Math.PI);
        ctx.drawImage(p < 0.5 ? canvB : canvA, -w / 2 + 8, -h / 2, w, h);
      }
      ctx.restore();
      break;
    }

    case 'flip-3d': {
      const axis = spec?.flipAxis ?? 'y';
      const squash = Math.abs(Math.cos(ease * Math.PI));
      const frame = ease < 0.5 ? canvA : canvB;
      ctx.save();
      ctx.fillStyle = '#050508';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      if (axis === 'y') ctx.scale(Math.max(0.03, squash), 1 - (1 - squash) * 0.08);
      else ctx.scale(1 - (1 - squash) * 0.08, Math.max(0.03, squash));
      ctx.drawImage(frame, -w / 2, -h / 2, w, h);
      ctx.fillStyle = '#000000';
      ctx.globalAlpha = (1 - squash) * 0.45;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
      break;
    }

    case 'cube-3d': {
      const dx = spec?.dirX ?? -1;
      const dy = spec?.dirY ?? 0;
      ctx.save();
      ctx.fillStyle = '#050508';
      ctx.fillRect(0, 0, w, h);
      if (dx !== 0) {
        const wA = Math.max(1, (1 - ease) * w);
        const wB = Math.max(1, ease * w);
        if (dx < 0) {
          ctx.drawImage(canvA, 0, 0, wA, h);
          ctx.drawImage(canvB, wA, 0, wB, h);
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.globalAlpha = ease;
          ctx.fillRect(0, 0, wA, h);
          ctx.globalAlpha = 1 - ease;
          ctx.fillRect(wA, 0, wB, h);
        } else {
          ctx.drawImage(canvB, 0, 0, wB, h);
          ctx.drawImage(canvA, wB, 0, wA, h);
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.globalAlpha = 1 - ease;
          ctx.fillRect(0, 0, wB, h);
          ctx.globalAlpha = ease;
          ctx.fillRect(wB, 0, wA, h);
        }
      } else {
        const hA = Math.max(1, (1 - ease) * h);
        const hB = Math.max(1, ease * h);
        if (dy < 0) {
          ctx.drawImage(canvA, 0, 0, w, hA);
          ctx.drawImage(canvB, 0, hA, w, hB);
        } else {
          ctx.drawImage(canvB, 0, 0, w, hB);
          ctx.drawImage(canvA, 0, hB, w, hA);
        }
      }
      ctx.restore();
      break;
    }

    case 'light-leak': {
      const col = spec?.lightColor ?? '#FF8C38';
      ctx.save();
      ctx.globalAlpha = 1 - ease;
      ctx.drawImage(canvA, 0, 0, w, h);
      ctx.globalAlpha = ease;
      ctx.drawImage(canvB, 0, 0, w, h);
      const glow = Math.sin(p * Math.PI);
      const grad = ctx.createRadialGradient(w * (0.2 + p * 0.6), h * 0.35, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = glow * 0.85;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'pixelate': {
      const block = Math.max(4, Math.round((spec?.pixelBlock ?? 16) * Math.sin(p * Math.PI)));
      const sw = Math.max(8, Math.round(w / block));
      const sh = Math.max(8, Math.round(h / block));
      const frame = p < 0.5 ? canvA : canvB;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(frame, 0, 0, sw, sh);
      ctx.drawImage(ctx.canvas, 0, 0, sw, sh, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'prism': {
      const shift = Math.sin(p * Math.PI) * w * (spec?.prismSplit ?? 0.08);
      ctx.save();
      ctx.globalAlpha = 1 - ease;
      ctx.drawImage(canvA, -shift, 0, w, h);
      ctx.globalAlpha = ease;
      ctx.drawImage(canvB, shift, 0, w, h);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.55;
      ctx.drawImage(canvA, shift * 0.7, -shift * 0.25, w, h);
      ctx.drawImage(canvB, -shift * 0.7, shift * 0.25, w, h);
      if (spec?.flashColor && spec.flashPeak) {
        ctx.fillStyle = spec.flashColor;
        ctx.globalAlpha = Math.sin(p * Math.PI) * spec.flashPeak;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
      break;
    }
  }
}

export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clips: TimelineClip[],
  playhead: number,
  mediaCache: Map<string, LoadedMediaEntry>,
  options?: {
    showSafeZones?: boolean;
    aspectRatio?: AspectRatio;
    selectedClipId?: string | null;
    canvasFrame?: CanvasFrameSettings;
    rawMode?: boolean;
    activeCropClipId?: string | null;
    preferProxy?: boolean;
  }
): void {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  const frame = options?.canvasFrame ?? DEFAULT_CANVAS_FRAME;
  const activeClips = getActiveVisualClips(clips, playhead);
  const mainClip = activeClips.find((c) => c.track === 'main');

  // 1. Background Fill / Auto-Blur / Gradient
  if (options?.rawMode) {
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, width, height);
  } else {
    drawCanvasBackground(
      ctx,
      width,
      height,
      frame,
      mainClip,
      mediaCache,
      Boolean(options?.preferProxy)
    );
  }

  // 2. Detect Active Clip Transitions
  const activeTransitions = options?.rawMode
    ? []
    : findActiveTransitions(clips, playhead);
  const transitionHandledIds = new Set<string>();
  activeTransitions.forEach((tr) => {
    transitionHandledIds.add(tr.clipA.id);
    transitionHandledIds.add(tr.clipB.id);
  });

  let maxVignette = 0;

  // Render active clips (and transition pairs at the outgoing clip's z-order slot)
  const orderedWithTransitions = [...activeClips];
  for (const tr of activeTransitions) {
    if (
      !orderedWithTransitions.some((c) => c.id === tr.clipA.id) &&
      !orderedWithTransitions.some((c) => c.id === tr.clipB.id)
    ) {
      orderedWithTransitions.unshift(tr.clipA);
    }
  }

  const renderedTransitionKeys = new Set<string>();

  for (const clip of orderedWithTransitions) {
    const tr = activeTransitions.find(
      (m) => m.clipA.id === clip.id || m.clipB.id === clip.id
    );
    if (tr) {
      const key = `${tr.clipA.id}_${tr.clipB.id}`;
      if (renderedTransitionKeys.has(key)) continue;
      renderedTransitionKeys.add(key);

      const bufs = getTransBuffers(width, height);
      if (bufs) {
        const [cA, ctxA, cB, ctxB] = bufs;
        ctxA.clearRect(0, 0, width, height);
        ctxB.clearRect(0, 0, width, height);

        const timeA = Math.min(playhead, tr.clipA.startTime + tr.clipA.duration - 0.002);
        const timeB = Math.max(playhead, tr.clipB.startTime + 0.002);

        const vigA = renderVisualClip(ctxA, width, height, tr.clipA, timeA, mediaCache, frame, {
          ...options,
          ignoreBlendMode: true,
        });
        const vigB = renderVisualClip(ctxB, width, height, tr.clipB, timeB, mediaCache, frame, {
          ...options,
          ignoreBlendMode: true,
        });
        maxVignette = Math.max(maxVignette, vigA * (1 - tr.progress) + vigB * tr.progress);

        compositeTransitionFrames(ctx, width, height, cA, cB, tr.type, tr.progress);
      }
      continue;
    }

    if (transitionHandledIds.has(clip.id)) continue;

    const vig = renderVisualClip(
      ctx,
      width,
      height,
      clip,
      playhead,
      mediaCache,
      frame,
      options
    );
    maxVignette = Math.max(maxVignette, vig);
  }

  // 3. Active Timeline Track-Level Filter & Effect Adjustment Layers
  if (!options?.rawMode) {
    const activeAdjustments = getActiveAdjustmentClips(clips, playhead);
    for (const adjClip of activeAdjustments) {
      const trackVig = applyTimelineAdjustmentLayer(
        ctx,
        width,
        height,
        adjClip,
        playhead
      );
      maxVignette = Math.max(maxVignette, trackVig);
    }
  }

  // Global Vignette
  if (!options?.rawMode && maxVignette > 0) {
    const cx = width / 2;
    const cy = height / 2;
    const maxDim = Math.max(width, height);
    const grad = ctx.createRadialGradient(
      cx,
      cy,
      maxDim * 0.25,
      cx,
      cy,
      maxDim * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(
      1,
      `rgba(0,0,0,${Math.min(0.92, (maxVignette / 100) * 0.88)})`
    );
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  if (options?.showSafeZones) {
    drawSafeZones(ctx, width, height, options.aspectRatio ?? '16:9');
  }

  ctx.restore();
}

function drawTextClip(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clip: TimelineClip,
  playhead: number,
  transform: ClipTransform,
  ignoreBlend?: boolean
): void {
  const style = clip.textStyle;
  if (!style) return;

  const preset = style.captionPreset ?? 'none';
  const highlight = style.highlightColor ?? '#FF2E93';
  const localProgress = Math.max(
    0,
    Math.min(0.999, (playhead - clip.startTime) / Math.max(0.15, clip.duration))
  );

  ctx.save();
  const cx = width / 2 + (transform.x / 100) * width;
  const cy = height / 2 + (transform.y / 100) * height;
  ctx.translate(cx, cy);
  ctx.rotate((transform.rotation * Math.PI) / 180);

  let animScale = 1;
  if (preset === 'pop-bold') {
    const enter = Math.min(1, ((playhead - clip.startTime) / 0.14));
    animScale = enter < 1 ? 0.85 + enter * 0.25 : 1 + Math.sin(localProgress * Math.PI * 4) * 0.025;
  }

  ctx.scale(
    transform.scale * animScale * (transform.flipH ? -1 : 1),
    transform.scale * animScale * (transform.flipV ? -1 : 1)
  );
  if (!ignoreBlend) {
    ctx.globalAlpha = Math.max(0, Math.min(1, transform.opacity));
    ctx.globalCompositeOperation = mapBlendMode(clip.blendMode);
  }

  const scaledFontSize = (style.fontSize * Math.min(width, height)) / 1080;
  ctx.font = `${style.fontWeight} ${scaledFontSize}px "${style.fontFamily}", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lines = style.text.split('\n');
  const lineHeight = scaledFontSize * 1.24;
  const totalHeight = lines.length * lineHeight;

  if (preset === 'minimal') {
    const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), scaledFontSize * 2);
    const padX = scaledFontSize * 0.55;
    const padY = scaledFontSize * 0.35;
    ctx.save();
    ctx.fillStyle = 'rgba(11, 11, 15, 0.72)';
    ctx.beginPath();
    ctx.roundRect(
      -maxLineW / 2 - padX,
      -totalHeight / 2 - padY,
      maxLineW + padX * 2,
      totalHeight + padY * 2,
      scaledFontSize * 0.32
    );
    ctx.fill();
    ctx.restore();
  }

  if (style.shadow && preset !== 'neon-glow') {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = Math.max(6, scaledFontSize * 0.22);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(2, scaledFontSize * 0.06);
  }

  // Word-level timing across all words (uses exact Whisper timestamps when available)
  const wordsPerLine = lines.map((l) => l.split(/\s+/).filter(Boolean));
  const totalWords = Math.max(
    1,
    wordsPerLine.reduce((acc, w) => acc + w.length, 0)
  );
  const clipLocalTime = Math.max(0, playhead - clip.startTime);
  let activeWordGlobal = Math.floor(localProgress * totalWords);
  if (Array.isArray(style.wordTimings) && style.wordTimings.length > 0) {
    const timings = style.wordTimings;
    let foundIdx = -1;
    for (let i = 0; i < timings.length; i++) {
      const wt = timings[i];
      if (clipLocalTime >= wt.start && clipLocalTime <= wt.end) {
        foundIdx = i;
        break;
      }
      if (clipLocalTime > wt.end) {
        foundIdx = i;
      }
    }
    if (foundIdx >= 0) {
      activeWordGlobal = Math.min(totalWords - 1, foundIdx);
    } else if (clipLocalTime < timings[0].start) {
      activeWordGlobal = -1;
    }
  }
  let wordCounter = 0;

  lines.forEach((line, idx) => {
    const y = -totalHeight / 2 + lineHeight * (idx + 0.5);
    const words = wordsPerLine[idx];

    if (preset === 'none' || preset === 'minimal' || words.length === 0) {
      if (style.outline) {
        ctx.lineWidth = Math.max(2, scaledFontSize * 0.1);
        ctx.strokeStyle = '#0B0B0F';
        ctx.lineJoin = 'round';
        ctx.strokeText(line, 0, y);
      }
      ctx.fillStyle = style.color;
      ctx.fillText(line, 0, y);
      wordCounter += words.length;
      return;
    }

    // Word-by-word rendering for Karaoke, Pop Bold, and Neon Glow
    const spaceW = ctx.measureText(' ').width;
    const wordWidths = words.map((w) => ctx.measureText(w).width);
    const lineW =
      wordWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, words.length - 1);
    let cursorX = -lineW / 2;

    words.forEach((word, wIdx) => {
      const wW = wordWidths[wIdx];
      const wCenter = cursorX + wW / 2;
      const isCurrent = wordCounter === activeWordGlobal;
      const isSpoken = wordCounter < activeWordGlobal;

      ctx.save();
      if (preset === 'karaoke' && isCurrent) {
        const pillPadX = scaledFontSize * 0.22;
        const pillPadY = scaledFontSize * 0.16;
        const grad = ctx.createLinearGradient(
          wCenter - wW / 2 - pillPadX,
          y,
          wCenter + wW / 2 + pillPadX,
          y
        );
        grad.addColorStop(0, '#FF85C0');
        grad.addColorStop(1, '#FF2E93');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(
          wCenter - wW / 2 - pillPadX,
          y - scaledFontSize * 0.55 - pillPadY * 0.4,
          wW + pillPadX * 2,
          scaledFontSize * 1.1 + pillPadY * 0.8,
          scaledFontSize * 0.24
        );
        ctx.fill();
      }

      if (preset === 'neon-glow') {
        ctx.shadowColor = isCurrent ? '#FF2E93' : highlight;
        ctx.shadowBlur = isCurrent ? scaledFontSize * 0.55 : scaledFontSize * 0.25;
      }

      if (preset === 'pop-bold' && isCurrent) {
        ctx.translate(wCenter, y);
        ctx.scale(1.12, 1.12);
        ctx.translate(-wCenter, -y);
      }

      if (style.outline || preset === 'pop-bold') {
        ctx.lineWidth = Math.max(2.5, scaledFontSize * 0.12);
        ctx.strokeStyle = '#0B0B0F';
        ctx.lineJoin = 'round';
        ctx.strokeText(word, wCenter, y);
      }

      ctx.fillStyle =
        preset === 'karaoke'
          ? isCurrent
            ? '#FFFFFF'
            : isSpoken
              ? highlight
              : style.color
          : isCurrent
            ? highlight
            : style.color;
      ctx.fillText(word, wCenter, y);
      ctx.restore();

      cursorX += wW + spaceW;
      wordCounter += 1;
    });
  });

  ctx.restore();
}

function drawShapeClip(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clip: TimelineClip,
  transform: ClipTransform,
  ignoreBlend?: boolean
): void {
  const s: ClipShapeStyle | undefined = clip.shapeStyle;
  if (!s) return;

  ctx.save();
  const cx = width / 2 + (transform.x / 100) * width;
  const cy = height / 2 + (transform.y / 100) * height;
  ctx.translate(cx, cy);
  ctx.rotate((transform.rotation * Math.PI) / 180);
  ctx.scale(
    transform.scale * (transform.flipH ? -1 : 1),
    transform.scale * (transform.flipV ? -1 : 1)
  );
  if (!ignoreBlend) {
    ctx.globalAlpha = Math.max(0, Math.min(1, transform.opacity));
    ctx.globalCompositeOperation = mapBlendMode(clip.blendMode);
  }

  const unit = (s.size * Math.min(width, height)) / 1080;
  const half = unit / 2;
  const sw = (s.strokeWidth * Math.min(width, height)) / 1080;
  const radius = (s.cornerRadius * Math.min(width, height)) / 1080;

  ctx.fillStyle = s.fillColor;
  ctx.strokeStyle = s.strokeColor;
  ctx.lineWidth = sw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  if (s.kind === 'rectangle' || s.kind === 'badge') {
    const w = s.kind === 'badge' ? unit * 1.45 : unit * 1.2;
    const h = s.kind === 'badge' ? unit * 0.56 : unit * 0.9;
    const r = s.kind === 'badge' ? h / 2 : Math.min(radius, h / 2);
    ctx.roundRect(-w / 2, -h / 2, w, h, r);
    if (s.fillColor !== 'transparent') ctx.fill();
    if (sw > 0) ctx.stroke();
    if (s.kind === 'badge' && s.label) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${h * 0.42}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.label, 0, 1);
    }
  } else if (s.kind === 'circle') {
    ctx.arc(0, 0, half, 0, Math.PI * 2);
    if (s.fillColor !== 'transparent') ctx.fill();
    if (sw > 0) ctx.stroke();
  } else if (s.kind === 'star') {
    const spikes = 5;
    const outerR = half;
    const innerR = half * 0.44;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (s.fillColor !== 'transparent') ctx.fill();
    if (sw > 0) ctx.stroke();
  } else if (s.kind === 'arrow') {
    const aw = unit * 1.25;
    const ah = unit * 0.72;
    ctx.moveTo(-aw / 2, -ah * 0.22);
    ctx.lineTo(aw * 0.08, -ah * 0.22);
    ctx.lineTo(aw * 0.08, -ah * 0.5);
    ctx.lineTo(aw / 2, 0);
    ctx.lineTo(aw * 0.08, ah * 0.5);
    ctx.lineTo(aw * 0.08, ah * 0.22);
    ctx.lineTo(-aw / 2, ah * 0.22);
    ctx.closePath();
    if (s.fillColor !== 'transparent') ctx.fill();
    if (sw > 0) ctx.stroke();
  } else if (s.kind === 'lightning') {
    ctx.moveTo(half * 0.12, -half);
    ctx.lineTo(-half * 0.55, half * 0.08);
    ctx.lineTo(-half * 0.04, half * 0.08);
    ctx.lineTo(-half * 0.2, half);
    ctx.lineTo(half * 0.55, -half * 0.1);
    ctx.lineTo(half * 0.04, -half * 0.1);
    ctx.closePath();
    if (s.fillColor !== 'transparent') ctx.fill();
    if (sw > 0) ctx.stroke();
  } else if (s.kind === 'heart') {
    const k = half * 0.88;
    ctx.moveTo(0, k * 0.75);
    ctx.bezierCurveTo(-k * 1.2, k * 0.05, -k * 1.1, -k * 0.9, 0, -k * 0.35);
    ctx.bezierCurveTo(k * 1.1, -k * 0.9, k * 1.2, k * 0.05, 0, k * 0.75);
    ctx.closePath();
    if (s.fillColor !== 'transparent') ctx.fill();
    if (sw > 0) ctx.stroke();
  } else if (s.kind === 'frame-corners') {
    const len = half * 0.45;
    ctx.moveTo(-half, -half + len);
    ctx.lineTo(-half, -half);
    ctx.lineTo(-half + len, -half);
    ctx.moveTo(half - len, -half);
    ctx.lineTo(half, -half);
    ctx.lineTo(half, -half + len);
    ctx.moveTo(half, half - len);
    ctx.lineTo(half, half);
    ctx.lineTo(half - len, half);
    ctx.moveTo(-half + len, half);
    ctx.lineTo(-half, half);
    ctx.lineTo(-half, half - len);
    ctx.strokeStyle = s.fillColor !== 'transparent' ? s.fillColor : s.strokeColor;
    ctx.lineWidth = Math.max(3, sw || unit * 0.08);
    ctx.stroke();
  }

  ctx.restore();
}

function drawDoodleClip(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clip: TimelineClip,
  transform: ClipTransform,
  ignoreBlend?: boolean
): void {
  const strokes: DoodleStroke[] | undefined = clip.doodleStrokes;
  if (!strokes || strokes.length === 0) return;

  const buf = getDoodleBuffer(width, height);
  if (!buf) return;
  const [dCanv, dCtx] = buf;

  dCtx.save();
  dCtx.clearRect(0, 0, width, height);
  const scaleBase = Math.min(width, height) / 1080;

  for (const st of strokes) {
    if (st.points.length === 0) continue;
    dCtx.save();
    dCtx.lineCap = 'round';
    dCtx.lineJoin = 'round';
    dCtx.lineWidth = Math.max(1.5, st.size * scaleBase);

    if (st.eraser) {
      dCtx.globalCompositeOperation = 'destination-out';
      dCtx.strokeStyle = 'rgba(0,0,0,1)';
      dCtx.globalAlpha = 1;
    } else {
      dCtx.globalCompositeOperation = 'source-over';
      dCtx.strokeStyle = st.color;
      dCtx.globalAlpha = st.opacity;
      if (st.neon) {
        dCtx.shadowColor = st.color;
        dCtx.shadowBlur = Math.max(8, st.size * scaleBase * 1.6);
      }
    }

    dCtx.beginPath();
    const p0 = st.points[0];
    dCtx.moveTo(p0.x * width, p0.y * height);
    if (st.points.length === 1) {
      dCtx.lineTo(p0.x * width + 0.1, p0.y * height + 0.1);
    } else {
      for (let i = 1; i < st.points.length - 1; i++) {
        const curr = st.points[i];
        const next = st.points[i + 1];
        const mx = ((curr.x + next.x) * 0.5) * width;
        const my = ((curr.y + next.y) * 0.5) * height;
        dCtx.quadraticCurveTo(curr.x * width, curr.y * height, mx, my);
      }
      const last = st.points[st.points.length - 1];
      dCtx.lineTo(last.x * width, last.y * height);
    }
    dCtx.stroke();
    dCtx.restore();
  }
  dCtx.restore();

  ctx.save();
  const cx = width / 2 + (transform.x / 100) * width;
  const cy = height / 2 + (transform.y / 100) * height;
  ctx.translate(cx, cy);
  ctx.rotate((transform.rotation * Math.PI) / 180);
  ctx.scale(
    transform.scale * (transform.flipH ? -1 : 1),
    transform.scale * (transform.flipV ? -1 : 1)
  );
  if (!ignoreBlend) {
    ctx.globalAlpha = Math.max(0, Math.min(1, transform.opacity));
    ctx.globalCompositeOperation = mapBlendMode(clip.blendMode);
  }
  ctx.drawImage(dCanv, -width / 2, -height / 2, width, height);
  ctx.restore();
}

function drawSafeZones(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  aspectRatio: AspectRatio
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = Math.max(1, Math.round(Math.min(width, height) / 720));

  for (let i = 1; i <= 2; i++) {
    const x = (width * i) / 3;
    const y = (height * i) / 3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = 'rgba(255, 107, 0, 0.65)';
  const padX = aspectRatio === '16:9' ? width * 0.06 : width * 0.08;
  const padTop = aspectRatio === '9:16' ? height * 0.12 : height * 0.08;
  const padBottom = aspectRatio === '9:16' ? height * 0.2 : height * 0.08;
  ctx.strokeRect(padX, padTop, width - padX * 2, height - padTop - padBottom);

  ctx.setLineDash([]);
  const fontSize = Math.max(11, Math.round(Math.min(width, height) * 0.022));
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = 'rgba(255, 107, 0, 0.9)';
  ctx.fillText(`SAFE ZONE · ${aspectRatio}`, padX + 8, padTop + fontSize + 6);

  ctx.restore();
}

/**
 * Analyzes canvas RGBA luminance histogram and saturation to compute
 * balanced One-Tap Smart Enhance color grading parameters.
 */
export function computeAutoEnhanceAdjustments(
  canvas: HTMLCanvasElement
): Partial<ClipAdjustments> {
  try {
    const w = 160;
    const h = 90;
    const temp = document.createElement('canvas');
    temp.width = w;
    temp.height = h;
    const tCtx = temp.getContext('2d', {willReadFrequently: true});
    if (!tCtx) {
      return {exposure: 8, contrast: 14, saturation: 12, shadows: 14, highlights: -10, clarity: 16};
    }
    tCtx.drawImage(canvas, 0, 0, w, h);
    const data = tCtx.getImageData(0, 0, w, h).data;
    const lumas: number[] = [];
    let satSum = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 8) {
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      lumas.push(luma);
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      satSum += max === 0 ? 0 : (max - min) / max;
      count++;
    }

    if (count === 0) {
      return {exposure: 8, contrast: 14, saturation: 12, shadows: 14, highlights: -10, clarity: 16};
    }

    lumas.sort((a, b) => a - b);
    const meanLuma = lumas.reduce((a, b) => a + b, 0) / lumas.length;
    const p5 = lumas[Math.floor(lumas.length * 0.05)] ?? 0.05;
    const p95 = lumas[Math.floor(lumas.length * 0.95)] ?? 0.92;
    const meanSat = satSum / count;

    const exposure = Math.max(-25, Math.min(28, Math.round((0.48 - meanLuma) * 55)));
    const dynamicRange = p95 - p5;
    const contrast = Math.max(4, Math.min(28, Math.round((0.82 - dynamicRange) * 40 + 8)));
    const shadows = p5 < 0.12 ? Math.min(28, Math.round((0.14 - p5) * 160)) : 8;
    const highlights = p95 > 0.86 ? Math.max(-28, Math.round((0.84 - p95) * 140)) : -6;
    const saturation = Math.max(6, Math.min(26, Math.round((0.46 - meanSat) * 45 + 10)));

    return {
      exposure,
      contrast,
      shadows,
      highlights,
      saturation,
      clarity: 16,
    };
  } catch {
    return {exposure: 8, contrast: 14, saturation: 12, shadows: 14, highlights: -10, clarity: 16};
  }
}

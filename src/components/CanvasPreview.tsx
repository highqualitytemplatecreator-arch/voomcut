import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Diamond,
  Film,
  ImagePlus,
  MoveHorizontal,
  Pencil,
  RotateCw,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  type AspectRatio,
  type CanvasFrameSettings,
  type ClipCrop,
  type ClipKeyframe,
  DEFAULT_CROP,
  type DoodleStroke,
  type KeyframeChannel,
  type TimelineClip,
  type WatermarkMode,
} from '../types/editor';
import {CanvasGraphOverlay} from './CanvasGraphOverlay';
import {
  getActiveVisualClips,
  interpolateTransform,
  type LoadedMediaEntry,
  renderFrameToCanvas,
} from '../utils/canvasRenderer';
import {
  clampLocalOffset,
  getKeyframeAtTime,
  hasAnyChannelKeyframe,
  sampleClipMotionPath,
} from '../utils/keyframes';
import {generateId, getCanvasDimensions, getProjectDuration} from '../utils/timecode';
import {
  hasCornerWatermark,
  hasEndingOutro,
  renderVoomcutOutroFrame,
} from '../utils/watermark';

export interface BrushToolSettings {
  color: string;
  size: number;
  opacity: number;
  neon: boolean;
  eraser: boolean;
}

interface CanvasPreviewProps {
  aspectRatio: AspectRatio;
  clips: TimelineClip[];
  playhead: number;
  isPlaying: boolean;
  selectedClipId: string | null;
  showSafeZones: boolean;
  canvasFrame?: CanvasFrameSettings;
  compareMode: boolean;
  cropModeClipId: string | null;
  drawMode: boolean;
  eyedropperMode?: boolean;
  keyframeModeActive?: boolean;
  graphEditorOpen?: boolean;
  brushSettings: BrushToolSettings;
  mediaCache: Map<string, LoadedMediaEntry>;
  mediaVersion: number;
  preferProxy?: boolean;
  watermarkMode?: WatermarkMode;
  onChangeWatermarkMode?: (mode: WatermarkMode) => void;
  onSelectClip: (clipId: string | null) => void;
  onScrub?: (time: number) => void;
  onToggleGraphEditor?: () => void;
  onUpdateClipKeyframes?: (
    clipId: string,
    keyframes: ClipKeyframe[],
    commit?: boolean
  ) => void;
  onToggleChannelKeyframe?: (
    clipId: string,
    channel: KeyframeChannel | 'all'
  ) => void;
  onUpdateClipPosition: (
    clipId: string,
    x: number,
    y: number,
    commit?: boolean
  ) => void;
  onUpdateClipTransform?: (
    clipId: string,
    patch: {x?: number; y?: number; scale?: number; rotation?: number; opacity?: number},
    commit?: boolean
  ) => void;
  onUpdateCrop: (clipId: string, crop: ClipCrop, commit?: boolean) => void;
  onDrawStroke: (stroke: DoodleStroke, isStart: boolean, commit: boolean) => void;
  onPickChromaColor?: (hex: string) => void;
  onRequestEditClip?: (clipId: string) => void;
  onRequestImport: () => void;
  canvasRefExternal?: React.RefObject<HTMLCanvasElement | null>;
}

const ASPECT_RATIO_MAP: Record<string, number> = {
  '1:1': 1,
  '4:5': 4 / 5,
  '9:16': 9 / 16,
  '16:9': 16 / 9,
  '3:4': 3 / 4,
  '4:3': 4 / 3,
};

export function CanvasPreview({
  aspectRatio,
  clips,
  playhead,
  isPlaying,
  selectedClipId,
  showSafeZones,
  canvasFrame,
  compareMode,
  cropModeClipId,
  drawMode,
  eyedropperMode,
  keyframeModeActive = false,
  graphEditorOpen = false,
  brushSettings,
  mediaCache,
  mediaVersion,
  preferProxy = true,
  watermarkMode = 'outro',
  onChangeWatermarkMode,
  onSelectClip,
  onScrub,
  onToggleGraphEditor,
  onUpdateClipKeyframes,
  onToggleChannelKeyframe,
  onUpdateClipPosition,
  onUpdateClipTransform,
  onUpdateCrop,
  onDrawStroke,
  onPickChromaColor,
  onRequestEditClip,
  onRequestImport,
  canvasRefExternal,
}: CanvasPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const internalCanvasRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = canvasRefExternal ?? internalCanvasRef;
  const [boxSize, setBoxSize] = useState({width: 640, height: 360});
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [pinchScaleReadout, setPinchScaleReadout] = useState<number | null>(null);
  const [gizmoReadout, setGizmoReadout] = useState<string | null>(null);
  const [snapGuide, setSnapGuide] = useState<{x: boolean; y: boolean}>({
    x: false,
    y: false,
  });
  const [showOpacityScrub, setShowOpacityScrub] = useState(false);

  const dragStateRef = useRef<{
    clipId: string;
    clipType: TimelineClip['type'];
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const pinchStateRef = useRef<{
    clipId: string;
    startDist: number;
    startMidX: number;
    startMidY: number;
    origScale: number;
    origX: number;
    origY: number;
    startAngle: number;
    origRotation: number;
    lastScale: number;
    lastX: number;
    lastY: number;
    lastRotation: number;
  } | null>(null);
  const pinchCooldownUntilRef = useRef<number>(0);

  const latestPinchDepsRef = useRef({
    clips,
    playhead,
    selectedClipId,
    cropModeClipId,
    drawMode,
    eyedropperMode,
    onSelectClip,
    onUpdateClipPosition,
    onUpdateClipTransform,
  });
  latestPinchDepsRef.current = {
    clips,
    playhead,
    selectedClipId,
    cropModeClipId,
    drawMode,
    eyedropperMode,
    onSelectClip,
    onUpdateClipPosition,
    onUpdateClipTransform,
  };

  const activeStrokeRef = useRef<DoodleStroke | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const pad = 16;
      const hudReserve = keyframeModeActive ? 36 : 0;
      const availW = Math.max(120, rect.width - pad);
      const isCompactViewport =
        typeof window !== 'undefined' && window.innerWidth < 1024;
      const maxMobileH =
        typeof window !== 'undefined' && isCompactViewport
          ? Math.round(window.innerHeight * 0.435)
          : Infinity;
      const availH = Math.max(
        110,
        Math.min(rect.height - pad - hudReserve, maxMobileH)
      );
      const dims = getCanvasDimensions(aspectRatio, '1080p');
      const targetRatio = dims.width / dims.height;

      let w = availW;
      let h = w / targetRatio;
      if (h > availH) {
        h = availH;
        w = h * targetRatio;
      }
      setBoxSize({width: Math.floor(w), height: Math.floor(h)});
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [aspectRatio, keyframeModeActive]);

  // Render canvas frame (with optional Before/After Split-Screen)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxPreviewEdge = preferProxy ? 1080 : 1920;
    const rawW = Math.max(2, Math.round(boxSize.width * dpr));
    const rawH = Math.max(2, Math.round(boxSize.height * dpr));
    const downscale = Math.min(1, maxPreviewEdge / Math.max(rawW, rawH));
    const renderW = Math.max(2, Math.round(rawW * downscale));
    const renderH = Math.max(2, Math.round(rawH * downscale));

    if (canvas.width !== renderW || canvas.height !== renderH) {
      canvas.width = renderW;
      canvas.height = renderH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const projectClipsDuration = getProjectDuration(clips);
    const inEndingOutro =
      clips.length > 0 &&
      hasEndingOutro(watermarkMode) &&
      playhead > projectClipsDuration + 0.01;

    if (inEndingOutro && !cropModeClipId) {
      renderVoomcutOutroFrame(
        ctx,
        renderW,
        renderH,
        Math.max(0, playhead - projectClipsDuration)
      );
      return;
    }

    renderFrameToCanvas(ctx, renderW, renderH, clips, playhead, mediaCache, {
      showSafeZones,
      aspectRatio,
      selectedClipId,
      canvasFrame,
      activeCropClipId: cropModeClipId,
      preferProxy,
    });

    if (compareMode && !cropModeClipId) {
      const splitX = Math.round(renderW * splitRatio);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, renderH);
      ctx.clip();
      renderFrameToCanvas(ctx, renderW, renderH, clips, playhead, mediaCache, {
        showSafeZones,
        aspectRatio,
        selectedClipId: null,
        canvasFrame,
        rawMode: true,
        activeCropClipId: cropModeClipId,
        preferProxy,
      });
      ctx.restore();
    }
  }, [
    boxSize,
    clips,
    playhead,
    isPlaying,
    selectedClipId,
    showSafeZones,
    aspectRatio,
    canvasFrame,
    compareMode,
    splitRatio,
    cropModeClipId,
    watermarkMode,
    mediaCache,
    mediaVersion,
    preferProxy,
    canvasRef,
  ]);

  // Native non-passive two-finger pinch-to-zoom + midpoint pan on preview canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.max(8, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
    const getTouchAngle = (t1: Touch, t2: Touch) =>
      Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX);

    const onTouchStart = (e: TouchEvent) => {
      const deps = latestPinchDepsRef.current;
      if (
        e.touches.length !== 2 ||
        deps.cropModeClipId ||
        deps.drawMode ||
        deps.eyedropperMode
      ) {
        return;
      }
      e.preventDefault();
      // Cancel any single-finger drag or stroke in progress
      dragStateRef.current = null;
      activeStrokeRef.current = null;

      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = getTouchDist(t1, t2);
      const angle = getTouchAngle(t1, t2);
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;

      const active = getActiveVisualClips(deps.clips, deps.playhead);
      if (active.length === 0) return;

      const rect = canvas.getBoundingClientRect();
      const normX = ((midX - rect.left) / Math.max(1, rect.width) - 0.5) * 100;
      const normY = ((midY - rect.top) / Math.max(1, rect.height) - 0.5) * 100;

      let target = active.find((c) => c.id === deps.selectedClipId && !c.locked);
      if (!target) {
        for (let i = active.length - 1; i >= 0; i--) {
          const c = active[i];
          if (c.locked) continue;
          const tr = interpolateTransform(c, deps.playhead);
          if (c.type === 'text' || c.type === 'shape' || c.track === 'overlay') {
            const rx = c.type === 'text' ? 30 * tr.scale : 26 * tr.scale;
            const ry = c.type === 'text' ? 16 * tr.scale : 26 * tr.scale;
            if (Math.abs(normX - tr.x) <= rx && Math.abs(normY - tr.y) <= ry) {
              target = c;
              break;
            }
          }
        }
      }
      if (!target) {
        target = [...active].reverse().find((c) => !c.locked);
      }
      if (!target) return;

      deps.onSelectClip(target.id);
      const tr = interpolateTransform(target, deps.playhead);
      pinchStateRef.current = {
        clipId: target.id,
        startDist: dist,
        startMidX: midX,
        startMidY: midY,
        origScale: tr.scale,
        origX: tr.x,
        origY: tr.y,
        startAngle: angle,
        origRotation: tr.rotation,
        lastScale: tr.scale,
        lastX: tr.x,
        lastY: tr.y,
        lastRotation: tr.rotation,
      };
      setPinchScaleReadout(tr.scale);
    };

    const onTouchMove = (e: TouchEvent) => {
      const pinch = pinchStateRef.current;
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();

      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = getTouchDist(t1, t2);
      const curAngle = getTouchAngle(t1, t2);
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;

      const rect = canvas.getBoundingClientRect();
      const ratio = dist / pinch.startDist;
      const nextScale = Math.max(
        0.15,
        Math.min(4.0, Math.round(pinch.origScale * ratio * 100) / 100)
      );
      const dxPct = ((midX - pinch.startMidX) / Math.max(1, rect.width)) * 100;
      const dyPct = ((midY - pinch.startMidY) / Math.max(1, rect.height)) * 100;
      const nextX = Math.max(
        -100,
        Math.min(100, Math.round((pinch.origX + dxPct) * 10) / 10)
      );
      const nextY = Math.max(
        -100,
        Math.min(100, Math.round((pinch.origY + dyPct) * 10) / 10)
      );
      let dAngleDeg = ((curAngle - pinch.startAngle) * 180) / Math.PI;
      while (dAngleDeg > 180) dAngleDeg -= 360;
      while (dAngleDeg < -180) dAngleDeg += 360;
      let nextRotation = pinch.origRotation + dAngleDeg;
      while (nextRotation > 180) nextRotation -= 360;
      while (nextRotation < -180) nextRotation += 360;
      for (const snap of [-180, -90, -45, 0, 45, 90, 180]) {
        if (Math.abs(nextRotation - snap) <= 2.5) {
          nextRotation = snap;
          break;
        }
      }
      nextRotation = Math.round(nextRotation);

      pinch.lastScale = nextScale;
      pinch.lastX = nextX;
      pinch.lastY = nextY;
      pinch.lastRotation = nextRotation;
      setPinchScaleReadout(nextScale);

      const deps = latestPinchDepsRef.current;
      if (deps.onUpdateClipTransform) {
        deps.onUpdateClipTransform(
          pinch.clipId,
          {scale: nextScale, x: nextX, y: nextY, rotation: nextRotation},
          false
        );
      } else {
        deps.onUpdateClipPosition(pinch.clipId, nextX, nextY, false);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const pinch = pinchStateRef.current;
      if (!pinch || e.touches.length >= 2) return;
      const deps = latestPinchDepsRef.current;
      if (deps.onUpdateClipTransform) {
        deps.onUpdateClipTransform(
          pinch.clipId,
          {
            scale: pinch.lastScale,
            x: pinch.lastX,
            y: pinch.lastY,
            rotation: pinch.lastRotation,
          },
          true
        );
      } else {
        deps.onUpdateClipPosition(pinch.clipId, pinch.lastX, pinch.lastY, true);
      }
      pinchStateRef.current = null;
      pinchCooldownUntilRef.current = Date.now() + 200;
      setPinchScaleReadout(null);
    };

    canvas.addEventListener('touchstart', onTouchStart, {passive: false});
    canvas.addEventListener('touchmove', onTouchMove, {passive: false});
    canvas.addEventListener('touchend', onTouchEnd, {passive: false});
    canvas.addEventListener('touchcancel', onTouchEnd, {passive: false});
    return () => {
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [canvasRef]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (cropModeClipId) return;
    if (pinchStateRef.current || Date.now() < pinchCooldownUntilRef.current) return;

    const rect = canvas.getBoundingClientRect();

    // Chroma Key Eyedropper mode
    if (eyedropperMode && onPickChromaColor) {
      const px = Math.max(
        0,
        Math.min(
          canvas.width - 1,
          Math.floor(((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width)
        )
      );
      const py = Math.max(
        0,
        Math.min(
          canvas.height - 1,
          Math.floor(((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height)
        )
      );
      const ctx = canvas.getContext('2d');
      if (ctx) {
        try {
          const pixel = ctx.getImageData(px, py, 1, 1).data;
          const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
          onPickChromaColor(`#${toHex(pixel[0])}${toHex(pixel[1])}${toHex(pixel[2])}`);
        } catch {
          // Fallback green if media frame is CORS-restricted
          onPickChromaColor('#00FF00');
        }
      }
      return;
    }

    // Freehand Draw / Neon Brush mode
    if (drawMode) {
      canvas.setPointerCapture(e.pointerId);
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const stroke: DoodleStroke = {
        id: generateId('stroke'),
        points: [{x: nx, y: ny}],
        color: brushSettings.color,
        size: brushSettings.size,
        opacity: brushSettings.opacity,
        neon: brushSettings.neon,
        eraser: brushSettings.eraser,
      };
      activeStrokeRef.current = stroke;
      onDrawStroke(stroke, true, false);
      return;
    }

    const normX = ((e.clientX - rect.left) / rect.width - 0.5) * 100;
    const normY = ((e.clientY - rect.top) / rect.height - 0.5) * 100;

    const active = getActiveVisualClips(clips, playhead);
    if (active.length === 0) return;

    let hitClip: TimelineClip | undefined;
    for (let i = active.length - 1; i >= 0; i--) {
      const c = active[i];
      if (c.locked) continue;
      const t = interpolateTransform(c, playhead);
      if (c.type === 'text' || c.type === 'shape' || c.track === 'overlay') {
        const hitRadiusX = c.type === 'text' ? 28 * t.scale : 24 * t.scale;
        const hitRadiusY = c.type === 'text' ? 14 * t.scale : 24 * t.scale;
        if (
          Math.abs(normX - t.x) <= hitRadiusX &&
          Math.abs(normY - t.y) <= hitRadiusY
        ) {
          hitClip = c;
          break;
        }
      }
    }

    if (!hitClip) {
      const selectedActive = active.find((c) => c.id === selectedClipId && !c.locked);
      hitClip = selectedActive ?? [...active].reverse().find((c) => !c.locked);
    }

    if (!hitClip) return;
    onSelectClip(hitClip.id);
    if (hitClip.locked) {
      if (hitClip.type === 'text') {
        onRequestEditClip?.(hitClip.id);
      }
      return;
    }

    const t = interpolateTransform(hitClip, playhead);
    canvas.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      clipId: hitClip.id,
      clipType: hitClip.type,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: t.x,
      origY: t.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    if (drawMode && activeStrokeRef.current) {
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const pts = activeStrokeRef.current.points;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(nx - last.x, ny - last.y) > 0.004) {
        const updated: DoodleStroke = {
          ...activeStrokeRef.current,
          points: [...pts, {x: nx, y: ny}],
        };
        activeStrokeRef.current = updated;
        onDrawStroke(updated, false, false);
      }
      return;
    }

    if (pinchStateRef.current) return;
    const drag = dragStateRef.current;
    if (!drag) return;

    const dxPx = e.clientX - drag.startClientX;
    const dyPx = e.clientY - drag.startClientY;
    if (!drag.moved) {
      if (Math.hypot(dxPx, dyPx) < 5) return;
      drag.moved = true;
    }

    const dxPct = (dxPx / rect.width) * 100;
    const dyPct = (dyPx / rect.height) * 100;

    let nextX = Math.max(-100, Math.min(100, Math.round((drag.origX + dxPct) * 10) / 10));
    let nextY = Math.max(-100, Math.min(100, Math.round((drag.origY + dyPct) * 10) / 10));
    const snapAnchors = showSafeZones ? [-16.7, 0, 16.7] : [0];
    let snapX = false;
    let snapY = false;
    for (const anchor of snapAnchors) {
      if (Math.abs(nextX - anchor) <= 1.6) {
        nextX = anchor;
        snapX = anchor === 0;
        break;
      }
    }
    for (const anchor of snapAnchors) {
      if (Math.abs(nextY - anchor) <= 1.6) {
        nextY = anchor;
        snapY = anchor === 0;
        break;
      }
    }
    setSnapGuide({x: snapX, y: snapY});
    onUpdateClipPosition(drag.clipId, nextX, nextY, false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    setSnapGuide({x: false, y: false});
    if (drawMode && activeStrokeRef.current) {
      if (canvas && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      onDrawStroke(activeStrokeRef.current, false, true);
      activeStrokeRef.current = null;
      return;
    }

    const drag = dragStateRef.current;
    if (!drag) return;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    if (pinchStateRef.current || Date.now() < pinchCooldownUntilRef.current) {
      dragStateRef.current = null;
      return;
    }
    if (drag.moved && canvas) {
      const rect = canvas.getBoundingClientRect();
      const dxPct = ((e.clientX - drag.startClientX) / rect.width) * 100;
      const dyPct = ((e.clientY - drag.startClientY) / rect.height) * 100;
      let nextX = Math.max(-100, Math.min(100, Math.round((drag.origX + dxPct) * 10) / 10));
      let nextY = Math.max(-100, Math.min(100, Math.round((drag.origY + dyPct) * 10) / 10));
      const snapAnchors = showSafeZones ? [-16.7, 0, 16.7] : [0];
      for (const anchor of snapAnchors) {
        if (Math.abs(nextX - anchor) <= 1.6) {
          nextX = anchor;
          break;
        }
      }
      for (const anchor of snapAnchors) {
        if (Math.abs(nextY - anchor) <= 1.6) {
          nextY = anchor;
          break;
        }
      }
      onUpdateClipPosition(drag.clipId, nextX, nextY, true);
    } else if (!drag.moved && drag.clipType === 'text') {
      onRequestEditClip?.(drag.clipId);
    }
    dragStateRef.current = null;
  };

  // Interactive Corner Scale & Top-Stem Rotation Gizmo Handlers
  const startGizmoScale = (
    e: React.PointerEvent<HTMLButtonElement>,
    targetClip: TimelineClip,
    origTransform: ReturnType<typeof interpolateTransform>
  ) => {
    e.stopPropagation();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const btn = e.currentTarget;
    btn.setPointerCapture(e.pointerId);

    const rect = canvas.getBoundingClientRect();
    const centerX = rect.left + ((50 + origTransform.x) / 100) * rect.width;
    const centerY = rect.top + ((50 + origTransform.y) / 100) * rect.height;
    const startDist = Math.max(10, Math.hypot(e.clientX - centerX, e.clientY - centerY));

    const computeScale = (cx: number, cy: number) => {
      const curDist = Math.max(6, Math.hypot(cx - centerX, cy - centerY));
      return Math.max(
        0.15,
        Math.min(3.0, Math.round(origTransform.scale * (curDist / startDist) * 100) / 100)
      );
    };

    const onMove = (ev: PointerEvent) => {
      const nextScale = computeScale(ev.clientX, ev.clientY);
      setGizmoReadout(`${Math.round(nextScale * 100)}%`);
      onUpdateClipTransform?.(targetClip.id, {scale: nextScale}, false);
    };
    const onUp = (ev: PointerEvent) => {
      if (btn.hasPointerCapture(ev.pointerId)) btn.releasePointerCapture(ev.pointerId);
      const nextScale = computeScale(ev.clientX, ev.clientY);
      onUpdateClipTransform?.(targetClip.id, {scale: nextScale}, true);
      setGizmoReadout(null);
      btn.removeEventListener('pointermove', onMove);
      btn.removeEventListener('pointerup', onUp);
      btn.removeEventListener('pointercancel', onUp);
    };

    btn.addEventListener('pointermove', onMove);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
  };

  const startGizmoRotate = (
    e: React.PointerEvent<HTMLButtonElement>,
    targetClip: TimelineClip,
    origTransform: ReturnType<typeof interpolateTransform>
  ) => {
    e.stopPropagation();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const btn = e.currentTarget;
    btn.setPointerCapture(e.pointerId);

    const rect = canvas.getBoundingClientRect();
    const centerX = rect.left + ((50 + origTransform.x) / 100) * rect.width;
    const centerY = rect.top + ((50 + origTransform.y) / 100) * rect.height;
    const startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX);

    const computeRot = (cx: number, cy: number) => {
      const curAngle = Math.atan2(cy - centerY, cx - centerX);
      let deg = origTransform.rotation + ((curAngle - startAngle) * 180) / Math.PI;
      while (deg > 180) deg -= 360;
      while (deg < -180) deg += 360;
      for (const snap of [-180, -90, -45, 0, 45, 90, 180]) {
        if (Math.abs(deg - snap) <= 3) {
          deg = snap;
          break;
        }
      }
      return Math.round(deg);
    };

    const onMove = (ev: PointerEvent) => {
      const nextRot = computeRot(ev.clientX, ev.clientY);
      setGizmoReadout(`${nextRot}°`);
      onUpdateClipTransform?.(targetClip.id, {rotation: nextRot}, false);
    };
    const onUp = (ev: PointerEvent) => {
      if (btn.hasPointerCapture(ev.pointerId)) btn.releasePointerCapture(ev.pointerId);
      const nextRot = computeRot(ev.clientX, ev.clientY);
      onUpdateClipTransform?.(targetClip.id, {rotation: nextRot}, true);
      setGizmoReadout(null);
      btn.removeEventListener('pointermove', onMove);
      btn.removeEventListener('pointerup', onUp);
      btn.removeEventListener('pointercancel', onUp);
    };

    btn.addEventListener('pointermove', onMove);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
  };

  // Interactive Split Compare Handle Drag
  const startSplitDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);

    const updateSplit = (clientX: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.max(0.05, Math.min(0.95, (clientX - rect.left) / rect.width));
      setSplitRatio(ratio);
    };

    const onMove = (ev: PointerEvent) => updateSplit(ev.clientX);
    const onUp = (ev: PointerEvent) => {
      if (target.hasPointerCapture(ev.pointerId)) {
        target.releasePointerCapture(ev.pointerId);
      }
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
    };

    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  // Interactive Crop Box Overlay Dragging
  const cropClip = cropModeClipId
    ? clips.find((c) => c.id === cropModeClipId) ?? null
    : null;
  const currentCrop = cropClip?.crop ?? DEFAULT_CROP;

  const startCropInteraction = (
    e: React.PointerEvent<HTMLElement>,
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    e.stopPropagation();
    if (!cropClip) return;
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);

    const startX = e.clientX;
    const startY = e.clientY;
    const orig = {...currentCrop};
    const boxAspect = boxSize.width / Math.max(1, boxSize.height);
    const lockedRatio =
      orig.aspectPreset !== 'free'
        ? ASPECT_RATIO_MAP[orig.aspectPreset] / boxAspect
        : null;

    const computeNext = (clientX: number, clientY: number): ClipCrop => {
      const dx = (clientX - startX) / Math.max(1, boxSize.width);
      const dy = (clientY - startY) / Math.max(1, boxSize.height);

      if (mode === 'move') {
        const nx = Math.max(0, Math.min(1 - orig.width, orig.x + dx));
        const ny = Math.max(0, Math.min(1 - orig.height, orig.y + dy));
        return {...orig, x: nx, y: ny};
      }

      let nx = orig.x;
      let ny = orig.y;
      let nw = orig.width;
      let nh = orig.height;
      const minSize = 0.15;

      if (mode === 'se') {
        nw = Math.max(minSize, Math.min(1 - orig.x, orig.width + dx));
        nh = lockedRatio
          ? Math.max(minSize, Math.min(1 - orig.y, nw / lockedRatio))
          : Math.max(minSize, Math.min(1 - orig.y, orig.height + dy));
        if (lockedRatio) nw = nh * lockedRatio;
      } else if (mode === 'sw') {
        const right = orig.x + orig.width;
        nw = Math.max(minSize, Math.min(right, orig.width - dx));
        nh = lockedRatio
          ? Math.max(minSize, Math.min(1 - orig.y, nw / lockedRatio))
          : Math.max(minSize, Math.min(1 - orig.y, orig.height + dy));
        if (lockedRatio) nw = nh * lockedRatio;
        nx = right - nw;
      } else if (mode === 'ne') {
        const bottom = orig.y + orig.height;
        nw = Math.max(minSize, Math.min(1 - orig.x, orig.width + dx));
        nh = lockedRatio
          ? Math.max(minSize, Math.min(bottom, nw / lockedRatio))
          : Math.max(minSize, Math.min(bottom, orig.height - dy));
        if (lockedRatio) nw = nh * lockedRatio;
        ny = bottom - nh;
      } else if (mode === 'nw') {
        const right = orig.x + orig.width;
        const bottom = orig.y + orig.height;
        nw = Math.max(minSize, Math.min(right, orig.width - dx));
        nh = lockedRatio
          ? Math.max(minSize, Math.min(bottom, nw / lockedRatio))
          : Math.max(minSize, Math.min(bottom, orig.height - dy));
        if (lockedRatio) nw = nh * lockedRatio;
        nx = right - nw;
        ny = bottom - nh;
      }

      return {
        ...orig,
        x: Math.max(0, Math.min(1 - minSize, nx)),
        y: Math.max(0, Math.min(1 - minSize, ny)),
        width: Math.max(minSize, Math.min(1, nw)),
        height: Math.max(minSize, Math.min(1, nh)),
      };
    };

    const onMove = (ev: PointerEvent) => {
      onUpdateCrop(cropClip.id, computeNext(ev.clientX, ev.clientY), false);
    };
    const onUp = (ev: PointerEvent) => {
      if (target.hasPointerCapture(ev.pointerId)) {
        target.releasePointerCapture(ev.pointerId);
      }
      onUpdateCrop(cropClip.id, computeNext(ev.clientX, ev.clientY), true);
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
    };

    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  const activeVisual = getActiveVisualClips(clips, playhead);
  const selectedActiveClip =
    activeVisual.find(
      (c) =>
        c.id === selectedClipId &&
        !c.locked &&
        !cropModeClipId &&
        !drawMode &&
        !eyedropperMode
    ) ?? null;

  const showTransformGizmo = Boolean(
    selectedActiveClip &&
      (keyframeModeActive ||
        selectedActiveClip.track === 'overlay' ||
        selectedActiveClip.type === 'text' ||
        selectedActiveClip.type === 'shape' ||
        selectedActiveClip.keyframes.length > 0 ||
        selectedActiveClip.transform.scale !== 1 ||
        selectedActiveClip.transform.x !== 0 ||
        selectedActiveClip.transform.y !== 0 ||
        selectedActiveClip.transform.rotation !== 0)
  );

  const selectedBoxTransform = selectedActiveClip
    ? interpolateTransform(selectedActiveClip, playhead)
    : null;

  const motionPathSamples = useMemo(
    () => (selectedActiveClip ? sampleClipMotionPath(selectedActiveClip) : []),
    [selectedActiveClip]
  );

  const hudLocalOffset = selectedActiveClip
    ? clampLocalOffset(selectedActiveClip, playhead)
    : 0;

  return (
    <div
      ref={containerRef}
      onClick={(e) => {
        if (
          e.target === e.currentTarget &&
          !cropModeClipId &&
          !drawMode &&
          !eyedropperMode
        ) {
          onSelectClip(null);
        }
      }}
      className="relative flex-1 min-h-0 w-full flex flex-col items-center justify-center bg-[#000000] overflow-hidden select-none px-4 py-2 gap-1.5"
    >
      <div
        className="relative shadow-2xl shadow-black/75 ring-1 ring-white/15 rounded-md overflow-hidden bg-black shrink-0"
        style={{
          width: boxSize.width,
          height: boxSize.height,
          aspectRatio: aspectRatio.replace(':', '/'),
        }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-full block touch-none ${
            drawMode || eyedropperMode
              ? 'cursor-crosshair'
              : 'cursor-grab active:cursor-grabbing'
          }`}
        />

        {(pinchScaleReadout !== null || gizmoReadout !== null) && (
          <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-30 px-2.5 py-0.5 rounded-full bg-black/90 border border-[#FF2E93] text-[11px] font-mono-tabular font-semibold text-white shadow-lg">
            {gizmoReadout ?? `${pinchScaleReadout?.toFixed(2)}x`}
          </div>
        )}

        {/* Center Snap Crosshair Guides */}
        {snapGuide.x && (
          <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-[1px] bg-[#FF2E93]/85 z-20" />
        )}
        {snapGuide.y && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1px] bg-[#FF2E93]/85 z-20" />
        )}

        {/* Live Keyframe Motion Path Trail (SVG) */}
        {selectedActiveClip && motionPathSamples.length > 0 && !isPlaying && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full z-20"
          >
            <polyline
              fill="none"
              stroke="#FF2E93"
              strokeWidth="0.65"
              strokeDasharray="1.8 1.4"
              strokeOpacity="0.9"
              points={motionPathSamples
                .filter((s) => !s.isKeyframe)
                .map((s) => `${50 + s.x},${50 + s.y}`)
                .join(' ')}
            />
          </svg>
        )}

        {selectedActiveClip &&
          motionPathSamples
            .filter((s) => s.isKeyframe)
            .map((dot) => {
              const activeDot = Math.abs(dot.timeOffset - hudLocalOffset) <= 0.08;
              return (
                <button
                  key={dot.keyframeId ?? dot.timeOffset}
                  type="button"
                  title={`Jump to position keyframe (+${dot.timeOffset.toFixed(2)}s)`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onScrub?.(selectedActiveClip.startTime + dot.timeOffset);
                  }}
                  style={{
                    left: `${50 + dot.x}%`,
                    top: `${50 + dot.y}%`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 rotate-45 border z-25 cursor-pointer transition-transform hover:scale-125 ${
                    activeDot
                      ? 'voomcut-gradient border-white shadow-[0_0_8px_rgba(255,46,147,0.8)]'
                      : 'bg-white border-[#FF2E93]'
                  }`}
                />
              );
            })}

        {/* Interactive Layer Transform Box + Corner Scale + Top Rotation Stem */}
        {showTransformGizmo && selectedActiveClip && selectedBoxTransform && !isPlaying && (
          <div
            className="pointer-events-none absolute border border-dashed border-[#FF2E93]/90 rounded bg-[#FF2E93]/5 z-20"
            style={{
              left: `${50 + selectedBoxTransform.x}%`,
              top: `${50 + selectedBoxTransform.y}%`,
              width:
                selectedActiveClip.type === 'text'
                  ? '46%'
                  : selectedActiveClip.type === 'shape'
                    ? '34%'
                    : selectedActiveClip.track === 'overlay'
                      ? '46%'
                      : '72%',
              height:
                selectedActiveClip.type === 'text'
                  ? '18%'
                  : selectedActiveClip.type === 'shape'
                    ? '24%'
                    : selectedActiveClip.track === 'overlay'
                      ? '46%'
                      : '72%',
              transform: `translate(-50%, -50%) rotate(${selectedBoxTransform.rotation}deg) scale(${selectedBoxTransform.scale})`,
            }}
          >
            {/* Top Rotation Stem Handle */}
            {onUpdateClipTransform && (
              <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 flex flex-col items-center">
                <button
                  type="button"
                  onPointerDown={(e) =>
                    startGizmoRotate(e, selectedActiveClip, selectedBoxTransform)
                  }
                  aria-label="Rotate layer on canvas"
                  title="Drag to rotate"
                  className="pointer-events-auto w-4 h-4 rounded-full bg-[#121218] border border-[#FF2E93] text-white flex items-center justify-center shadow cursor-grab active:cursor-grabbing touch-none"
                >
                  <RotateCw className="w-2.5 h-2.5 text-[#FF2E93]" />
                </button>
                <span className="w-[1px] h-2 bg-[#FF2E93]/80" />
              </div>
            )}

            {/* 4 Corner Scale Handles */}
            {onUpdateClipTransform ? (
              (
                [
                  '-top-1.5 -left-1.5 cursor-nwse-resize',
                  '-top-1.5 -right-1.5 cursor-nesw-resize',
                  '-bottom-1.5 -left-1.5 cursor-nesw-resize',
                  '-bottom-1.5 -right-1.5 cursor-nwse-resize',
                ] as const
              ).map((posCls, idx) => (
                <button
                  key={idx}
                  type="button"
                  onPointerDown={(e) =>
                    startGizmoScale(e, selectedActiveClip, selectedBoxTransform)
                  }
                  aria-label="Scale layer on canvas"
                  title="Drag corner to scale"
                  className={`pointer-events-auto absolute ${posCls} w-3 h-3 rounded-full voomcut-gradient border border-white shadow touch-none`}
                />
              ))
            ) : (
              <>
                <span className="block w-2 h-2 rounded-full voomcut-gradient absolute -top-1 -left-1" />
                <span className="block w-2 h-2 rounded-full voomcut-gradient absolute -top-1 -right-1" />
                <span className="block w-2 h-2 rounded-full voomcut-gradient absolute -bottom-1 -left-1" />
                <span className="block w-2 h-2 rounded-full voomcut-gradient absolute -bottom-1 -right-1" />
              </>
            )}

            {selectedActiveClip.type === 'text' && onRequestEditClip && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onRequestEditClip(selectedActiveClip.id);
                }}
                aria-label="Edit selected text"
                className={`pointer-events-auto absolute ${
                  onUpdateClipTransform ? '-top-11' : '-top-7'
                } left-1/2 -translate-x-1/2 h-6 px-2.5 rounded-full voomcut-gradient text-white text-[10px] font-semibold flex items-center gap-1 shadow-lg whitespace-nowrap cursor-pointer hover:opacity-95`}
              >
                <Pencil className="w-2.5 h-2.5" />
                <span>Edit</span>
              </button>
            )}
          </div>
        )}

        {/* Before / After Split-Screen Overlay */}
        {compareMode && !cropModeClipId && (
          <>
            <div className="pointer-events-none absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/85 text-[10px] font-mono-tabular font-semibold text-white border border-white/25">
              BEFORE
            </div>
            <div className="pointer-events-none absolute top-2.5 right-2.5 px-2 py-0.5 rounded voomcut-gradient text-[10px] font-mono-tabular font-semibold text-white">
              AFTER
            </div>
            <div
              onPointerDown={startSplitDrag}
              style={{left: `${splitRatio * 100}%`}}
              className="absolute inset-y-0 -translate-x-1/2 w-6 flex items-center justify-center cursor-ew-resize touch-none z-30"
            >
              <div className="w-[2px] h-full voomcut-gradient shadow-[0_0_10px_rgba(255,46,147,0.8)]" />
              <div className="absolute w-8 h-8 rounded-full voomcut-gradient border-2 border-white shadow-lg flex items-center justify-center text-white">
                <MoveHorizontal className="w-4 h-4" />
              </div>
            </div>
          </>
        )}

        {/* Interactive Crop Box Mode Overlay */}
        {cropClip && (
          <div className="absolute inset-0 z-30">
            <div
              onPointerDown={(e) => startCropInteraction(e, 'move')}
              style={{
                left: `${currentCrop.x * 100}%`,
                top: `${currentCrop.y * 100}%`,
                width: `${currentCrop.width * 100}%`,
                height: `${currentCrop.height * 100}%`,
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.72)',
              }}
              className="absolute border-2 border-white cursor-move touch-none"
            >
              {/* Rule-of-thirds grid */}
              <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                <div className="border-r border-b border-white/35" />
                <div className="border-r border-b border-white/35" />
                <div className="border-b border-white/35" />
                <div className="border-r border-b border-white/35" />
                <div className="border-r border-b border-white/35" />
                <div className="border-b border-white/35" />
                <div className="border-r border-white/35" />
                <div className="border-r border-white/35" />
                <div />
              </div>

              {/* 4 Corner Crop Handles */}
              {(
                [
                  {pos: 'nw', cls: '-top-2 -left-2 cursor-nwse-resize'},
                  {pos: 'ne', cls: '-top-2 -right-2 cursor-nesw-resize'},
                  {pos: 'sw', cls: '-bottom-2 -left-2 cursor-nesw-resize'},
                  {pos: 'se', cls: '-bottom-2 -right-2 cursor-nwse-resize'},
                ] as const
              ).map((corner) => (
                <button
                  key={corner.pos}
                  type="button"
                  aria-label={`Crop corner ${corner.pos}`}
                  onPointerDown={(e) => startCropInteraction(e, corner.pos)}
                  className={`absolute ${corner.cls} w-4 h-4 rounded-sm voomcut-gradient border border-white shadow touch-none`}
                />
              ))}
            </div>
          </div>
        )}

        {/* Live Voomcut Ending Outro Action Overlay (canvas renders live thunder/burn animation) */}
        {clips.length > 0 &&
          hasEndingOutro(watermarkMode) &&
          playhead > getProjectDuration(clips) + 0.01 &&
          !cropModeClipId &&
          onChangeWatermarkMode && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onChangeWatermarkMode(
                  watermarkMode === 'both' ? 'voomcut' : 'none'
                );
              }}
              className="absolute bottom-3 right-3 z-25 h-7 px-2.5 rounded-full bg-black/85 border border-white/25 hover:border-[#FF2E93] text-[10px] font-medium text-white hover:text-[#FF5CAA] flex items-center gap-1 cursor-pointer backdrop-blur-sm shadow-lg"
            >
              <X className="w-3 h-3" />
              <span>Remove ending</span>
            </button>
          )}

        {/* Live Voomcut Corner Watermark Stamp */}
        {clips.length > 0 &&
          hasCornerWatermark(watermarkMode) &&
          !cropModeClipId &&
          !(
            hasEndingOutro(watermarkMode) &&
            playhead > getProjectDuration(clips) + 0.01
          ) && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-2.5 right-2.5 z-25 flex items-center gap-1.5 pl-1.5 pr-1.5 py-1 rounded-lg bg-black/80 backdrop-blur-sm border border-white/25 shadow-md"
            >
              <span className="w-4 h-4 rounded voomcut-gradient flex items-center justify-center shrink-0">
                <span className="w-0 h-0 border-l-[5px] border-l-white border-y-[3px] border-y-transparent ml-[1px]" />
              </span>
              <span className="text-[10.5px] font-bold tracking-tight text-white/95 leading-none">
                Voomcut
              </span>
              {onChangeWatermarkMode && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeWatermarkMode(
                      watermarkMode === 'both' ? 'outro' : 'none'
                    );
                  }}
                  title="Remove Voomcut corner watermark"
                  aria-label="Remove corner watermark"
                  className="w-3.5 h-3.5 rounded-full bg-white/15 hover:bg-[#FF2E93] text-white/85 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          )}

        {/* Empty timeline callout */}
        {clips.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-[#09090D]/95">
            <div className="w-12 h-12 rounded-xl bg-[#14141C] border border-white/15 flex items-center justify-center text-[#FF2E93] mb-3">
              <Film className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-white">Canvas Ready</p>
            <p className="text-xs text-white/65 mt-1 max-w-[240px]">
              Import local videos, photos, or audio to begin editing on the timeline.
            </p>
            <button
              type="button"
              onClick={onRequestImport}
              className="mt-4 h-11 px-4 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:opacity-95 shadow-lg shadow-[#FF2E93]/25 touch-manipulation"
            >
              <ImagePlus className="w-4 h-4" />
              <span>Pick from Gallery</span>
            </button>
          </div>
        )}
      </div>

      {/* Compact Canvas Parameter Keyframe Quick-Bar (Position, Scale, Rotation, Opacity) */}
      {keyframeModeActive &&
        selectedActiveClip &&
        selectedBoxTransform &&
        onToggleChannelKeyframe && (
          <div className="relative flex items-center gap-1 px-2 h-8 rounded-xl bg-[#111117]/95 border border-white/15 shadow-lg shadow-black/50 max-w-full overflow-x-auto no-scrollbar shrink-0">
            {(
              [
                {
                  ch: 'position' as KeyframeChannel,
                  label: 'Pos',
                  val: `${Math.round(selectedBoxTransform.x)},${Math.round(selectedBoxTransform.y)}`,
                },
                {
                  ch: 'scale' as KeyframeChannel,
                  label: 'Scale',
                  val: `${Math.round(selectedBoxTransform.scale * 100)}%`,
                },
                {
                  ch: 'rotation' as KeyframeChannel,
                  label: 'Rot',
                  val: `${Math.round(selectedBoxTransform.rotation)}°`,
                },
                {
                  ch: 'opacity' as KeyframeChannel,
                  label: 'Opacity',
                  val: `${Math.round(selectedBoxTransform.opacity * 100)}%`,
                },
              ] as const
            ).map((item) => {
              const isAtPlayhead = Boolean(
                getKeyframeAtTime(
                  selectedActiveClip.keyframes,
                  hudLocalOffset,
                  item.ch
                )
              );
              const hasAny = hasAnyChannelKeyframe(
                selectedActiveClip.keyframes,
                item.ch
              );
              return (
                <div
                  key={item.ch}
                  className="flex items-center gap-1 bg-[#181822] border border-white/15 rounded-lg px-1.5 h-6 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() =>
                      item.ch === 'opacity'
                        ? setShowOpacityScrub((v) => !v)
                        : onToggleChannelKeyframe(selectedActiveClip.id, item.ch)
                    }
                    className="text-[10px] font-medium text-white/80 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <span>{item.label}</span>
                    <span className="font-mono-tabular text-[#FF5CAA]">
                      {item.val}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onToggleChannelKeyframe(selectedActiveClip.id, item.ch)
                    }
                    title={`${isAtPlayhead ? 'Remove' : 'Key'} ${item.label} at +${hudLocalOffset.toFixed(2)}s`}
                    aria-label={`Toggle ${item.label} keyframe`}
                    className={`w-4 h-4 rounded flex items-center justify-center cursor-pointer ${
                      isAtPlayhead
                        ? 'text-[#FF2E93]'
                        : hasAny
                          ? 'text-[#FF85C0] hover:text-[#FF2E93]'
                          : 'text-white/50 hover:text-white'
                    }`}
                  >
                    <Diamond
                      className={`w-2.5 h-2.5 ${
                        isAtPlayhead
                          ? 'fill-[#FF2E93]'
                          : hasAny
                            ? 'fill-[#FF2E93]/40'
                            : ''
                      }`}
                    />
                  </button>
                </div>
              );
            })}

            {showOpacityScrub && onUpdateClipTransform && (
              <div className="flex items-center gap-1.5 pl-1 border-l border-white/15 shrink-0">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(selectedBoxTransform.opacity * 100)}
                  onChange={(e) =>
                    onUpdateClipTransform(
                      selectedActiveClip.id,
                      {opacity: Number(e.target.value) / 100},
                      false
                    )
                  }
                  onPointerUp={(e) =>
                    onUpdateClipTransform(
                      selectedActiveClip.id,
                      {
                        opacity:
                          Number((e.target as HTMLInputElement).value) / 100,
                      },
                      true
                    )
                  }
                  aria-label="Canvas opacity scrub"
                  className="voomcut-slider w-16"
                />
              </div>
            )}

            {onToggleGraphEditor && (
              <button
                type="button"
                onClick={onToggleGraphEditor}
                title="Open Bezier Curve Graph Editor overlay"
                aria-label="Toggle Graph Editor overlay"
                className={`h-6 px-2 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                  graphEditorOpen
                    ? 'voomcut-gradient text-white shadow-sm'
                    : 'bg-[#181822] border border-white/15 text-white hover:border-[#FF2E93]'
                }`}
              >
                <TrendingUp className="w-3 h-3" />
                <span>Graph</span>
              </button>
            )}
          </div>
        )}

      {/* Advanced Graph Editor UI Overlay on Video Canvas */}
      {graphEditorOpen &&
        selectedActiveClip &&
        onScrub &&
        onUpdateClipKeyframes &&
        onToggleChannelKeyframe &&
        onToggleGraphEditor && (
          <CanvasGraphOverlay
            clip={selectedActiveClip}
            playhead={playhead}
            onScrub={onScrub}
            onUpdateKeyframes={onUpdateClipKeyframes}
            onToggleChannelKeyframe={onToggleChannelKeyframe}
            onClose={onToggleGraphEditor}
          />
        )}
    </div>
  );
}

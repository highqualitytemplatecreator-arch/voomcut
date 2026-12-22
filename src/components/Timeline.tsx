import {memo, useEffect, useMemo, useRef, useState} from 'react';
import {
  Image as ImageIcon,
  Layers,
  Lock,
  Music,
  Pencil,
  Plus,
  Scissors,
  Shapes,
  Sliders,
  Sparkles,
  Type,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ClipKeyframe,
  MediaAsset,
  SmartCutMarker,
  TimelineClip,
  TrackAudioSettings,
  TrackId,
  WatermarkMode,
} from '../types/editor';
import {
  getCachedFilmstripFrame,
  quantizeFilmstripTime,
  requestFilmstripFrame,
  setFilmstripExtractionPaused,
  subscribeFilmstripMedia,
} from '../utils/filmstripCache';
import {getFilterPresetById} from '../utils/filters';
import {resetSnapHaptic, triggerSnapHaptic} from '../utils/haptics';
import {keyframeHasChannel, TRANSFORM_KEYFRAME_CHANNELS} from '../utils/keyframes';
import {
  getAnimationPresetById,
  getEffectPresetById,
} from '../utils/presetsCatalog';
import {getProjectDuration} from '../utils/timecode';
import {hasEndingOutro, VOOMCUT_OUTRO_DURATION} from '../utils/watermark';

export const TIMELINE_MIN_ZOOM = 16;
export const TIMELINE_MAX_ZOOM = 200;
export const TIMELINE_DEFAULT_ZOOM = 68;

const clampTimelineZoom = (z: number) =>
  Math.max(TIMELINE_MIN_ZOOM, Math.min(TIMELINE_MAX_ZOOM, Math.round(z)));

const formatSnapTimecode = (sec: number): string => {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${mins}:${whole.toString().padStart(2, '0')}.${tenths}`;
};

type SnapTargetKind = 'start' | 'playhead' | 'clip' | 'beat' | 'ai';

interface SnapPoint {
  time: number;
  kind: SnapTargetKind;
}

const SNAP_PRIORITY: Record<SnapTargetKind, number> = {
  playhead: 5,
  clip: 4,
  ai: 3,
  beat: 2,
  start: 1,
};

const SNAP_LABELS: Record<SnapTargetKind, string> = {
  start: '00:00',
  playhead: 'Playhead',
  clip: 'Clip',
  beat: 'Beat',
  ai: 'AI Cut',
};

function collectTimelineSnapPoints(
  clips: TimelineClip[],
  mediaMap: Map<string, MediaAsset>,
  excludeClipId: string,
  playhead: number
): SnapPoint[] {
  const raw: SnapPoint[] = [
    {time: 0, kind: 'start'},
    {time: Math.max(0, Number.isFinite(playhead) ? playhead : 0), kind: 'playhead'},
  ];

  for (const c of clips) {
    if (c.id !== excludeClipId) {
      raw.push(
        {time: c.startTime, kind: 'clip'},
        {time: c.startTime + c.duration, kind: 'clip'}
      );
    }

    // Beat markers from audio or video media assets mapped onto timeline coordinates
    if (c.mediaId && (c.type === 'audio' || c.type === 'video')) {
      const asset = mediaMap.get(c.mediaId);
      if (asset?.beatTimes?.length) {
        const rate = Math.max(0.25, c.speed || 1);
        const srcStart = Number.isFinite(c.sourceStart) ? c.sourceStart : 0;
        const clipEnd = c.startTime + c.duration;
        for (const srcSec of asset.beatTimes) {
          if (!Number.isFinite(srcSec) || srcSec < srcStart - 0.02) continue;
          const t = c.startTime + (srcSec - srcStart) / rate;
          if (Number.isFinite(t) && t >= c.startTime && t <= clipEnd + 0.02) {
            raw.push({time: Math.round(t * 100) / 100, kind: 'beat'});
          }
        }
      }
    }

    // AI Clipper cut & highlight markers
    if (c.aiMarkers?.length) {
      for (const m of c.aiMarkers) {
        if (!Number.isFinite(m.timeOffset)) continue;
        const t = c.startTime + m.timeOffset;
        if (t >= c.startTime && t <= c.startTime + c.duration) {
          raw.push({time: Math.round(t * 100) / 100, kind: 'ai'});
        }
      }
    }
  }

  // Sort and deduplicate nearby points within 0.015s keeping highest priority
  raw.sort((a, b) => a.time - b.time);
  const deduped: SnapPoint[] = [];
  for (const pt of raw) {
    const prev = deduped[deduped.length - 1];
    if (prev && Math.abs(prev.time - pt.time) < 0.015) {
      if (SNAP_PRIORITY[pt.kind] > SNAP_PRIORITY[prev.kind]) {
        deduped[deduped.length - 1] = pt;
      }
    } else {
      deduped.push(pt);
    }
  }
  return deduped;
}

function findClosestSnap(
  targetTime: number,
  points: SnapPoint[],
  thresholdSec: number
): {point: SnapPoint; dist: number} | null {
  let best: {point: SnapPoint; dist: number} | null = null;
  for (const pt of points) {
    const dist = Math.abs(targetTime - pt.time);
    if (dist <= thresholdSec) {
      if (
        !best ||
        dist < best.dist - 0.005 ||
        (Math.abs(dist - best.dist) <= 0.005 &&
          SNAP_PRIORITY[pt.kind] > SNAP_PRIORITY[best.point.kind])
      ) {
        best = {point: pt, dist};
      }
    }
  }
  return best;
}

/**
 * Hysteresis-aware magnetic snap lookup: locks within enterSec and holds
 * steadily until dragged beyond releaseSec so touch dragging never chatters.
 */
function findSnapWithHysteresis(
  targetTime: number,
  points: SnapPoint[],
  enterSec: number,
  releaseSec: number,
  activeLock: SnapPoint | null
): {point: SnapPoint; dist: number} | null {
  if (activeLock) {
    const lockDist = Math.abs(targetTime - activeLock.time);
    if (lockDist <= releaseSec) {
      // Allow a closer higher-priority point inside enterSec to take over smoothly
      const closer = findClosestSnap(targetTime, points, Math.min(enterSec, lockDist * 0.72));
      if (closer && Math.abs(closer.point.time - activeLock.time) > 0.015) {
        return closer;
      }
      return {point: activeLock, dist: lockDist};
    }
  }
  return findClosestSnap(targetTime, points, enterSec);
}

function assignClipLanes(trackClips: TimelineClip[]): {
  laneById: Map<string, number>;
  laneCount: number;
} {
  const laneById = new Map<string, number>();
  if (trackClips.length === 0) return {laneById, laneCount: 1};
  const sorted = [...trackClips].sort(
    (a, b) => a.startTime - b.startTime || b.duration - a.duration
  );
  const laneEnds: number[] = [];
  for (const clip of sorted) {
    let assigned = -1;
    for (let i = 0; i < laneEnds.length; i++) {
      if (laneEnds[i] <= clip.startTime + 0.02) {
        assigned = i;
        break;
      }
    }
    if (assigned === -1) {
      assigned = laneEnds.length;
      laneEnds.push(clip.startTime + clip.duration);
    } else {
      laneEnds[assigned] = clip.startTime + clip.duration;
    }
    laneById.set(clip.id, assigned);
  }
  return {laneById, laneCount: Math.max(1, laneEnds.length)};
}

interface TimelineProps {
  clips: TimelineClip[];
  mediaLibrary: MediaAsset[];
  playhead: number;
  isPlaying?: boolean;
  selectedClipId: string | null;
  selectionKind?: 'clip' | 'effect' | 'ending';
  zoom: number; // px per second
  snapEnabled?: boolean;
  onToggleSnap?: () => void;
  magneticMainTrack?: boolean;
  onToggleMagneticMainTrack?: () => void;
  getAssetUrl?: (mediaId?: string) => string | undefined;
  trackSettings?: Partial<Record<TrackId, TrackAudioSettings>>;
  coverThumbUrl?: string;
  watermarkMode?: WatermarkMode;
  onChangeWatermarkMode?: (mode: WatermarkMode) => void;
  onUpdateTrackAudio?: (track: TrackId, patch: Partial<TrackAudioSettings>) => void;
  onToggleMuteClip?: () => void;
  onOpenAiClipper?: () => void;
  onOpenCoverPicker?: () => void;
  onOpenAudioTool?: () => void;
  onOpenTextTool?: () => void;
  onOpenOverlayTool?: () => void;
  onOpenEffectsTool?: () => void;
  onOpenFiltersTool?: () => void;
  onRequestImport?: () => void;
  onChangeZoom: (zoom: number) => void;
  onScrub: (time: number) => void;
  onSelectClip: (clipId: string | null) => void;
  onSelectEffectClip?: (clipId: string) => void;
  onSelectEnding?: () => void;
  onEditTextClip?: (clipId: string) => void;
  onSplitClipAtTime?: (clipId: string, time: number) => void;
  onOpenTransitionPicker: (fromClipId: string, toClipId: string) => void;
  onDeleteKeyframe: (clipId: string, keyframeId: string) => void;
  onRetimeKeyframe?: (
    clipId: string,
    keyframeId: string,
    newTimeOffset: number,
    commit?: boolean
  ) => void;
  onMoveClip: (clipId: string, newStartTime: number, commit?: boolean) => void;
  onReorderMainClip?: (clipId: string, toIndex: number) => void;
  onTrimClip: (
    clipId: string,
    edge: 'left' | 'right',
    newStartTime: number,
    newDuration: number,
    newSourceStart: number,
    commit?: boolean
  ) => void;
}

interface ClipWaveformBarsProps {
  widthPx: number;
  volume: number;
  peaks?: number[];
}

const EMPTY_PEAKS: number[] = [];

const ClipWaveformBars = memo(function ClipWaveformBars({
  widthPx,
  volume,
  peaks = EMPTY_PEAKS,
}: ClipWaveformBarsProps) {
  const barCount = Math.max(8, Math.min(72, Math.floor(widthPx / 4.5)));
  const volScale = Math.max(0.12, Math.min(1.5, volume));

  return (
    <div className="absolute inset-x-1 bottom-0.5 h-3 items-end opacity-75 pointer-events-none flex gap-[1.5px] overflow-hidden">
      {Array.from({length: barCount}).map((_, idx) => {
        const rawPeak =
          peaks.length > 0
            ? peaks[Math.floor((idx / barCount) * peaks.length)] ?? 0.25
            : (24 + ((idx * 37 + (idx % 3) * 19) % 62)) / 100;
        const h = Math.max(16, Math.min(96, Math.round(rawPeak * 88 * volScale)));
        return (
          <span
            key={idx}
            className="flex-1 min-w-[2px] rounded-full"
            style={{
              height: `${h}%`,
              background: 'linear-gradient(to top, #FF6B00 0%, #FF5CAA 100%)',
            }}
          />
        );
      })}
    </div>
  );
});

const TILE_W = 34;

interface ClipFilmstripStripProps {
  mediaId?: string;
  mediaUrl?: string;
  fallbackThumb?: string;
  isVideo: boolean;
  isMainMedia: boolean;
  leftPx: number;
  widthPx: number;
  duration: number;
  sourceStart: number;
  speed: number;
  zoom: number;
  visibleMinPx: number;
  visibleMaxPx: number;
}

const ClipFilmstripStrip = memo(function ClipFilmstripStrip({
  mediaId,
  mediaUrl,
  fallbackThumb,
  isVideo,
  isMainMedia,
  leftPx,
  widthPx,
  duration,
  sourceStart,
  speed,
  zoom,
  visibleMinPx,
  visibleMaxPx,
}: ClipFilmstripStripProps) {
  const [, setRevision] = useState(0);

  useEffect(() => {
    if (!isVideo || !mediaId || !mediaUrl) return;
    return subscribeFilmstripMedia(mediaId, () => {
      setRevision((r) => (r + 1) % 100000);
    });
  }, [isVideo, mediaId, mediaUrl]);

  const tileCount = Math.max(1, Math.ceil(widthPx / TILE_W));
  const rate = Math.max(0.25, speed || 1);
  const secPerTile = (TILE_W / Math.max(12, zoom)) * rate;

  return (
    <div
      className={`absolute inset-0 pointer-events-none overflow-hidden ${
        isMainMedia ? 'opacity-90' : 'opacity-70'
      }`}
    >
      {/* Static fallback base so frames never flash blank */}
      {fallbackThumb && (
        <div
          className="absolute inset-0 bg-repeat-x"
          style={{
            backgroundImage: `url(${fallbackThumb})`,
            backgroundSize: `${TILE_W}px 100%`,
          }}
        />
      )}

      {/* Per-timestamp extracted frames for visible viewport tiles */}
      {isVideo &&
        mediaId &&
        mediaUrl &&
        Array.from({length: tileCount}).map((_, idx) => {
          const tileStartInTrack = leftPx + idx * TILE_W;
          const tileEndInTrack = tileStartInTrack + TILE_W;
          if (tileEndInTrack < visibleMinPx || tileStartInTrack > visibleMaxPx) {
            return null;
          }
          const rawSrcTime =
            sourceStart +
            (((idx + 0.5) * TILE_W) / Math.max(TILE_W, widthPx)) *
              duration *
              rate;
          const qTime = quantizeFilmstripTime(rawSrcTime, secPerTile);
          const frameUrl =
            getCachedFilmstripFrame(mediaId, qTime) ??
            requestFilmstripFrame(mediaId, mediaUrl, qTime);
          if (!frameUrl) return null;
          return (
            <img
              key={idx}
              src={frameUrl}
              alt=""
              decoding="async"
              draggable={false}
              className="absolute top-0 bottom-0 left-0 object-cover select-none"
              style={{
                transform: `translate3d(${idx * TILE_W}px, 0, 0)`,
                width: Math.min(TILE_W, Math.max(12, widthPx - idx * TILE_W)),
                height: '100%',
              }}
            />
          );
        })}

      {/* Subtle frame dividers matching NLE filmstrip */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `repeating-linear-gradient(to right, transparent 0 ${TILE_W - 1}px, rgba(255,255,255,0.22) ${TILE_W - 1}px ${TILE_W}px)`,
        }}
      />
    </div>
  );
});

export const Timeline = memo(function Timeline({
  clips,
  mediaLibrary,
  playhead,
  isPlaying = false,
  selectedClipId,
  selectionKind = 'clip',
  zoom,
  magneticMainTrack = true,
  getAssetUrl,
  trackSettings,
  coverThumbUrl,
  watermarkMode = 'outro',
  onChangeWatermarkMode,
  onUpdateTrackAudio,
  onToggleMuteClip,
  onOpenAiClipper,
  onOpenCoverPicker,
  onOpenAudioTool,
  onOpenTextTool,
  onOpenOverlayTool,
  onOpenEffectsTool,
  onOpenFiltersTool,
  onRequestImport,
  onChangeZoom,
  onScrub,
  onSelectClip,
  onSelectEffectClip,
  onSelectEnding,
  onEditTextClip,
  onSplitClipAtTime,
  onOpenTransitionPicker,
  onDeleteKeyframe,
  onRetimeKeyframe,
  onMoveClip,
  onReorderMainClip,
  onTrimClip,
}: TimelineProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(390);
  const [scrollWindowPx, setScrollWindowPx] = useState(0);
  const [snapGuide, setSnapGuide] = useState<SnapPoint | null>(null);
  const [reorderTarget, setReorderTarget] = useState<{
    clipId: string;
    insertPx: number;
  } | null>(null);
  const [collapsedReorder, setCollapsedReorder] = useState<{
    clipId: string;
    origIndex: number;
    targetIndex: number;
    stripLeftPx: number;
  } | null>(null);
  const [activeTrimHud, setActiveTrimHud] = useState<{
    clipId: string;
    edge: 'left' | 'right';
    xPx: number;
    track: TrackId;
    duration: number;
    delta: number;
    snappedKind?: SnapTargetKind | null;
  } | null>(null);
  const [pinchZoomReadout, setPinchZoomReadout] = useState<number | null>(null);
  const [isPinchingUi, setIsPinchingUi] = useState(false);

  const isPinchingRef = useRef(false);
  const pinchRafRef = useRef<number | null>(null);
  const pendingPinchZoomRef = useRef<{
    zoom: number;
    anchorTime: number;
    midOffsetPx: number;
  } | null>(null);
  const wheelRafRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const pendingWheelZoomRef = useRef<{
    zoom: number;
    anchorTime: number;
    cursorOffsetPx: number;
  } | null>(null);
  const pinchCooldownUntilRef = useRef(0);
  const userScrollingUntilRef = useRef(0);
  const syncingScrollRef = useRef(false);
  const lastProgrammaticScrollLeftRef = useRef(0);
  const lastProgrammaticScrollTimeRef = useRef(0);
  const playheadRef = useRef(playhead);
  playheadRef.current = playhead;
  const bgDraggedRef = useRef(false);
  const activeDragCancelRef = useRef<(() => void) | null>(null);
  const zoomReadoutTimerRef = useRef<number | null>(null);
  // Magnetic snapping always runs silently in the background
  const autoSnapActive = true;

  useEffect(() => {
    setFilmstripExtractionPaused(isPlaying || isPinchingUi);
  }, [isPlaying, isPinchingUi]);

  const outroEnabled = hasEndingOutro(watermarkMode);
  const rawProjectDuration = useMemo(() => getProjectDuration(clips), [clips]);
  const displayProjectDuration =
    rawProjectDuration + (outroEnabled && clips.length > 0 ? VOOMCUT_OUTRO_DURATION : 0);

  const totalDuration = useMemo(
    () => Math.max(18, Math.ceil(displayProjectDuration + 6)),
    [displayProjectDuration]
  );

  const centerAnchorPx = Math.max(
    160,
    Math.min(205, Math.round(viewportWidth * 0.44))
  );
  const leftControlsWidth = 132;

  const latestZoomDepsRef = useRef({
    zoom,
    playhead,
    centerAnchorPx,
    onChangeZoom,
  });
  latestZoomDepsRef.current = {zoom, playhead, centerAnchorPx, onChangeZoom};

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const updateSize = () => {
      if (container.clientWidth > 0) {
        setViewportWidth(container.clientWidth);
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (zoomReadoutTimerRef.current !== null) {
        window.clearTimeout(zoomReadoutTimerRef.current);
      }
      if (pinchRafRef.current !== null) {
        cancelAnimationFrame(pinchRafRef.current);
      }
      if (wheelRafRef.current !== null) {
        cancelAnimationFrame(wheelRafRef.current);
      }
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    let pinchData: {
      startDist: number;
      startZoom: number;
      anchorTime: number;
      lastZoom: number;
    } | null = null;

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.max(12, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));

    const flushPinchFrame = () => {
      pinchRafRef.current = null;
      const pending = pendingPinchZoomRef.current;
      if (!pending || !scrollContainerRef.current) return;
      pendingPinchZoomRef.current = null;
      const {zoom: nextZoom, anchorTime, midOffsetPx} = pending;
      setPinchZoomReadout(nextZoom);
      latestZoomDepsRef.current.onChangeZoom(nextZoom);

      const el = scrollContainerRef.current;
      const targetScroll = Math.max(0, anchorTime * nextZoom - midOffsetPx);
      syncingScrollRef.current = true;
      lastProgrammaticScrollLeftRef.current = targetScroll;
      lastProgrammaticScrollTimeRef.current = performance.now();
      el.scrollLeft = targetScroll;
      requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
    };

    const flushWheelFrame = () => {
      wheelRafRef.current = null;
      const pending = pendingWheelZoomRef.current;
      if (!pending || !scrollContainerRef.current) return;
      pendingWheelZoomRef.current = null;
      const {zoom: nextZoom, anchorTime, cursorOffsetPx} = pending;
      latestZoomDepsRef.current.onChangeZoom(nextZoom);

      const el = scrollContainerRef.current;
      const targetScroll = Math.max(0, anchorTime * nextZoom - cursorOffsetPx);
      syncingScrollRef.current = true;
      lastProgrammaticScrollLeftRef.current = targetScroll;
      lastProgrammaticScrollTimeRef.current = performance.now();
      el.scrollLeft = targetScroll;
      requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      isPinchingRef.current = true;
      setIsPinchingUi(true);
      bgDraggedRef.current = true;
      activeDragCancelRef.current?.();
      activeDragCancelRef.current = null;

      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const rect = container.getBoundingClientRect();
      const midX = (t1.clientX + t2.clientX) / 2;
      const currentZoom = latestZoomDepsRef.current.zoom;
      const anchorOffset = latestZoomDepsRef.current.centerAnchorPx;
      const anchorTime = Math.max(
        0,
        (midX - rect.left - anchorOffset + container.scrollLeft) / currentZoom
      );

      pinchData = {
        startDist: getTouchDist(t1, t2),
        startZoom: currentZoom,
        anchorTime,
        lastZoom: currentZoom,
      };
      setPinchZoomReadout(currentZoom);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!pinchData || e.touches.length !== 2) return;
      e.preventDefault();
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = getTouchDist(t1, t2);
      const midX = (t1.clientX + t2.clientX) / 2;
      const rect = container.getBoundingClientRect();

      const scaleRatio = dist / pinchData.startDist;
      const nextZoom = clampTimelineZoom(pinchData.startZoom * scaleRatio);
      const anchorOffset = latestZoomDepsRef.current.centerAnchorPx;
      const midOffsetPx = midX - rect.left - anchorOffset;

      pinchData.lastZoom = nextZoom;
      pendingPinchZoomRef.current = {
        zoom: nextZoom,
        anchorTime: pinchData.anchorTime,
        midOffsetPx,
      };
      if (pinchRafRef.current === null) {
        pinchRafRef.current = requestAnimationFrame(flushPinchFrame);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!pinchData || e.touches.length >= 2) return;
      const finalZoom = pinchData.lastZoom;
      pinchData = null;
      isPinchingRef.current = false;
      setIsPinchingUi(false);
      pinchCooldownUntilRef.current = Date.now() + 260;
      userScrollingUntilRef.current = Date.now() + 420;
      window.setTimeout(() => {
        bgDraggedRef.current = false;
      }, 60);
      if (pinchRafRef.current !== null) {
        cancelAnimationFrame(pinchRafRef.current);
        flushPinchFrame();
      }
      if (zoomReadoutTimerRef.current !== null) {
        window.clearTimeout(zoomReadoutTimerRef.current);
      }
      setPinchZoomReadout(finalZoom);
      zoomReadoutTimerRef.current = window.setTimeout(() => {
        setPinchZoomReadout(null);
      }, 420);
    };

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = container.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const prevZoom =
        pendingWheelZoomRef.current?.zoom ?? latestZoomDepsRef.current.zoom;
      const anchorOffset = latestZoomDepsRef.current.centerAnchorPx;
      const cursorOffsetPx = cursorX - anchorOffset;
      const anchorTime = Math.max(
        0,
        (cursorOffsetPx + container.scrollLeft) / prevZoom
      );
      const factor = Math.exp(-e.deltaY * 0.0028);
      const nextZoom = clampTimelineZoom(prevZoom * factor);
      setPinchZoomReadout(nextZoom);
      if (zoomReadoutTimerRef.current !== null) {
        window.clearTimeout(zoomReadoutTimerRef.current);
      }
      zoomReadoutTimerRef.current = window.setTimeout(() => {
        setPinchZoomReadout(null);
      }, 620);
      userScrollingUntilRef.current = Date.now() + 360;
      pendingWheelZoomRef.current = {
        zoom: nextZoom,
        anchorTime,
        cursorOffsetPx,
      };
      if (wheelRafRef.current === null) {
        wheelRafRef.current = requestAnimationFrame(flushWheelFrame);
      }
    };

    container.addEventListener('touchstart', onTouchStart, {passive: false});
    container.addEventListener('touchmove', onTouchMove, {passive: false});
    container.addEventListener('touchend', onTouchEnd, {passive: false});
    container.addEventListener('touchcancel', onTouchEnd, {passive: false});
    container.addEventListener('wheel', onWheel, {passive: false});
    return () => {
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('touchcancel', onTouchEnd);
      container.removeEventListener('wheel', onWheel);
    };
  }, []);

  const timelineWidthPx = Math.max(520, totalDuration * zoom);
  const playheadLeftPx = playhead * zoom;
  const scrollableWidthPx =
    centerAnchorPx + timelineWidthPx + Math.max(240, Math.ceil(viewportWidth * 0.55));

  useEffect(() => {
    if (isPinchingRef.current) return;
    if (Date.now() < userScrollingUntilRef.current) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const maxScroll = Math.max(0, scrollableWidthPx - viewportWidth);
    const targetScroll = Math.min(maxScroll, Math.max(0, playheadLeftPx));
    if (Math.abs(container.scrollLeft - targetScroll) >= 0.75) {
      syncingScrollRef.current = true;
      lastProgrammaticScrollLeftRef.current = targetScroll;
      lastProgrammaticScrollTimeRef.current = performance.now();
      container.scrollLeft = targetScroll;
      const quantizedWindow = Math.floor(targetScroll / 112) * 112;
      setScrollWindowPx((prev) =>
        prev === quantizedWindow ? prev : quantizedWindow
      );
      requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
    }
  }, [isPlaying, playhead, playheadLeftPx, scrollableWidthPx, viewportWidth]);

  const mediaMap = useMemo(() => {
    const map = new Map<string, MediaAsset>();
    mediaLibrary.forEach((m) => map.set(m.id, m));
    return map;
  }, [mediaLibrary]);

  const overlayClips = useMemo(
    () => clips.filter((c) => c.track === 'overlay'),
    [clips]
  );
  const mainClips = useMemo(() => clips.filter((c) => c.track === 'main'), [clips]);
  const audioClips = useMemo(
    () => clips.filter((c) => c.track === 'audio'),
    [clips]
  );
  const textClips = useMemo(() => clips.filter((c) => c.track === 'text'), [clips]);

  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) ?? null,
    [clips, selectedClipId]
  );

  const activeMuteTarget = useMemo(() => {
    if (selectedClip && (selectedClip.type === 'video' || selectedClip.type === 'audio')) {
      return selectedClip;
    }
    return (
      mainClips.find(
        (c) => playhead >= c.startTime && playhead <= c.startTime + c.duration
      ) ?? mainClips[0]
    );
  }, [mainClips, playhead, selectedClip]);

  const isClipMuted = Boolean(
    activeMuteTarget?.muted ||
      (activeMuteTarget
        ? trackSettings?.[activeMuteTarget.track]?.muted
        : trackSettings?.main?.muted)
  );

  const mainEndPx = useMemo(() => {
    if (mainClips.length === 0) return 0;
    const maxEnd = mainClips.reduce(
      (max, c) => Math.max(max, c.startTime + c.duration),
      0
    );
    return maxEnd * zoom;
  }, [mainClips, zoom]);

  const audioEndPx = useMemo(() => {
    if (audioClips.length === 0) return 0;
    const maxEnd = audioClips.reduce(
      (max, c) => Math.max(max, c.startTime + c.duration),
      0
    );
    return maxEnd * zoom;
  }, [audioClips, zoom]);

  const textEndPx = useMemo(() => {
    if (textClips.length === 0) return 0;
    const maxEnd = textClips.reduce(
      (max, c) => Math.max(max, c.startTime + c.duration),
      0
    );
    return maxEnd * zoom;
  }, [textClips, zoom]);

  const effectClips = useMemo(
    () =>
      clips.filter(
        (c) => c.type === 'effect' || (c.track === 'fx' && c.type !== 'filter')
      ),
    [clips]
  );

  const filterClips = useMemo(
    () => clips.filter((c) => c.type === 'filter'),
    [clips]
  );

  const effectEndPx = useMemo(() => {
    if (effectClips.length === 0) return 0;
    const maxEnd = effectClips.reduce(
      (max, c) => Math.max(max, c.startTime + c.duration),
      0
    );
    return maxEnd * zoom;
  }, [effectClips, zoom]);

  const filterEndPx = useMemo(() => {
    if (filterClips.length === 0) return 0;
    const maxEnd = filterClips.reduce(
      (max, c) => Math.max(max, c.startTime + c.duration),
      0
    );
    return maxEnd * zoom;
  }, [filterClips, zoom]);

  const overlayLanes = useMemo(
    () => assignClipLanes(overlayClips),
    [overlayClips]
  );
  const audioLanes = useMemo(() => assignClipLanes(audioClips), [audioClips]);
  const textLanes = useMemo(() => assignClipLanes(textClips), [textClips]);
  const effectLanes = useMemo(() => assignClipLanes(effectClips), [effectClips]);
  const filterLanes = useMemo(() => assignClipLanes(filterClips), [filterClips]);

  const LANE_H = 30;
  const MAIN_TRACK_H = 46;
  const overlayRowHeight =
    overlayClips.length > 0 ? overlayLanes.laneCount * LANE_H : 0;
  const effectRowHeight =
    effectClips.length > 0 ? effectLanes.laneCount * LANE_H : 0;
  const filterRowHeight =
    filterClips.length > 0 ? filterLanes.laneCount * LANE_H : 0;
  const audioRowHeight =
    audioClips.length > 0 ? audioLanes.laneCount * LANE_H : 0;
  const textRowHeight =
    textClips.length > 0 ? textLanes.laneCount * LANE_H : 0;

  const visibleMinPx = scrollWindowPx - centerAnchorPx - 140;
  const visibleMaxPx = scrollWindowPx + (viewportWidth - centerAnchorPx) + 140;

  const handleTimelineContainerScroll = () => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const container = scrollContainerRef.current;
      if (!container) return;
      const curScroll = container.scrollLeft;
      const quantizedWindow = Math.floor(curScroll / 112) * 112;
      setScrollWindowPx((prev) =>
        prev === quantizedWindow ? prev : quantizedWindow
      );
      const isProgrammaticEcho =
        syncingScrollRef.current ||
        (Math.abs(curScroll - lastProgrammaticScrollLeftRef.current) < 2 &&
          performance.now() - lastProgrammaticScrollTimeRef.current < 120);
      if (isProgrammaticEcho || isPinchingRef.current) return;
      userScrollingUntilRef.current = Date.now() + 220;
      const maxScrub = Math.max(displayProjectDuration, totalDuration);
      const nextTime = Math.max(0, Math.min(maxScrub, curScroll / zoom));
      const roundedTime = Math.round(nextTime * 1000) / 1000;
      if (Math.abs(roundedTime - playheadRef.current) >= 0.002) {
        onScrub(roundedTime);
      }
    });
  };

  const startBackgroundPanScrub = (
    e: React.PointerEvent<HTMLDivElement>,
    allowTapJump = false
  ) => {
    bgDraggedRef.current = false;
    if (e.pointerType === 'touch' && !allowTapJump) return;
    const container = scrollContainerRef.current;
    const target = e.currentTarget;
    if (!container) return;
    if (isPinchingRef.current || Date.now() < pinchCooldownUntilRef.current) return;

    const startX = e.clientX;
    const startScrollLeft = container.scrollLeft;
    let captured = false;

    const scrubSnapPoints = allowTapJump
      ? collectTimelineSnapPoints(clips, mediaMap, '__playhead__', -9999)
      : [];
    const isTouchScrub = e.pointerType === 'touch';
    let lastSnapKey: string | null = null;
    let activeSnapLock: SnapPoint | null = null;

    const cleanupScrub = (ev?: PointerEvent) => {
      if (captured && ev && target.hasPointerCapture(ev.pointerId)) {
        target.releasePointerCapture(ev.pointerId);
      }
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      activeDragCancelRef.current = null;
      activeSnapLock = null;
      setSnapGuide(null);
      resetSnapHaptic();
    };

    const onMove = (ev: PointerEvent) => {
      if (isPinchingRef.current || Date.now() < pinchCooldownUntilRef.current) {
        cleanupScrub(ev);
        return;
      }
      const dx = ev.clientX - startX;
      if (!bgDraggedRef.current) {
        if (Math.abs(dx) < (isTouchScrub ? 3 : 4)) return;
        bgDraggedRef.current = true;
        try {
          target.setPointerCapture(ev.pointerId);
          captured = true;
        } catch {
          // Ignore capture failures
        }
      }

      userScrollingUntilRef.current = Date.now() + 300;
      const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
      const rawScroll = Math.max(0, Math.min(maxScroll, startScrollLeft - dx));
      let nextTime = Math.max(0, Math.min(totalDuration, rawScroll / zoom));
      let snappedPoint: SnapPoint | null = null;

      if (allowTapJump && autoSnapActive) {
        const enterSec = Math.min(0.32, (isTouchScrub ? 10 : 7) / zoom);
        const releaseSec = Math.min(0.46, (isTouchScrub ? 15 : 11) / zoom);
        const match = findSnapWithHysteresis(
          nextTime,
          scrubSnapPoints,
          enterSec,
          releaseSec,
          activeSnapLock
        );
        if (match) {
          nextTime = Math.max(0, Math.min(totalDuration, match.point.time));
          snappedPoint = match.point;
        }
      }
      activeSnapLock = snappedPoint;

      setSnapGuide(snappedPoint);
      if (snappedPoint) {
        const snapKey = `scrub:${snappedPoint.kind}:${snappedPoint.time.toFixed(2)}`;
        if (snapKey !== lastSnapKey) {
          lastSnapKey = snapKey;
          triggerSnapHaptic(snapKey);
        }
      } else {
        lastSnapKey = null;
        resetSnapHaptic();
      }

      syncingScrollRef.current = true;
      container.scrollLeft = Math.max(0, Math.min(maxScroll, nextTime * zoom));
      requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
      onScrub(Math.round(nextTime * 1000) / 1000);
    };

    const onUp = (ev: PointerEvent) => {
      const dragged = bgDraggedRef.current;
      cleanupScrub(ev);
      if (!dragged && allowTapJump) {
        const rect = container.getBoundingClientRect();
        const xInTimeCoord =
          ev.clientX - rect.left - centerAnchorPx + container.scrollLeft;
        const t = Math.max(0, Math.min(displayProjectDuration, xInTimeCoord / zoom));
        userScrollingUntilRef.current = 0;
        onScrub(Math.round(t * 1000) / 1000);
        onSelectClip(null);
      }
      window.setTimeout(() => {
        bgDraggedRef.current = false;
      }, 0);
    };

    activeDragCancelRef.current = () => cleanupScrub();

    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  const startClipDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    clip: TimelineClip
  ) => {
    e.stopPropagation();
    if (isPinchingRef.current || Date.now() < pinchCooldownUntilRef.current) return;
    const wasAlreadySelected =
      clip.id === selectedClipId && selectionKind === 'clip';
    const isTouchUnselected = !wasAlreadySelected && e.pointerType === 'touch';
    const scrollAtStart = scrollContainerRef.current?.scrollLeft ?? 0;
    if (!isTouchUnselected) {
      onSelectClip(clip.id);
    }
    if (clip.locked) {
      if (!isTouchUnselected && clip.type === 'text') {
        onEditTextClip?.(clip.id);
      }
      return;
    }
    const target = e.currentTarget;
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    const origStart = clip.startTime;
    const isTouchPointer = e.pointerType === 'touch';
    const DRAG_THRESHOLD_PX = isTouchPointer ? 6 : 5;
    let hasDragged = false;
    let collapsedActive = false;
    let currentCollapsedTarget = 0;
    let lastSnapKey: string | null = null;
    let activeSnapLock: {point: SnapPoint; edge: 'left' | 'right'} | null = null;

    const isMainReorder =
      Boolean(onReorderMainClip) &&
      clip.track === 'main' &&
      mainClips.length > 1;

    const sortedMain = isMainReorder
      ? [...mainClips].sort((a, b) => a.startTime - b.startTime)
      : [];
    const origIndex = sortedMain.findIndex((c) => c.id === clip.id);
    currentCollapsedTarget = Math.max(0, origIndex);
    const otherMains = sortedMain.filter((c) => c.id !== clip.id);

    const snapPoints = collectTimelineSnapPoints(
      clips,
      mediaMap,
      clip.id,
      playhead
    );

    const computeCollapsedSlot = (clientX: number) => {
      const container = scrollContainerRef.current;
      const rect = container?.getBoundingClientRect();
      const stripOriginLeft = rect ? rect.left : 0;
      const count = sortedMain.length;
      const gap = 6;
      const tileSize = Math.min(
        52,
        Math.max(36, Math.floor((viewportWidth - 36 - (count - 1) * gap) / Math.max(1, count)))
      );
      const totalStripW = count * tileSize + Math.max(0, count - 1) * gap;
      const padLeft = Math.max(14, (viewportWidth - totalStripW) / 2);
      const relX = clientX - stripOriginLeft - padLeft;
      const idx = Math.max(
        0,
        Math.min(count - 1, Math.floor(relX / (tileSize + gap)))
      );
      return idx;
    };

    let longPressTimer: number | null = isMainReorder
      ? window.setTimeout(() => {
          longPressTimer = null;
          if (hasDragged || isPinchingRef.current) return;
          collapsedActive = true;
          hasDragged = true;
          bgDraggedRef.current = true;
          try {
            target.setPointerCapture(pointerId);
          } catch {
            // Ignore capture errors
          }
          const curScroll = scrollContainerRef.current?.scrollLeft ?? 0;
          const stripLeftPx = curScroll - centerAnchorPx;
          triggerSnapHaptic('reorder-collapse');
          currentCollapsedTarget = Math.max(0, origIndex);
          setCollapsedReorder({
            clipId: clip.id,
            origIndex: Math.max(0, origIndex),
            targetIndex: Math.max(0, origIndex),
            stripLeftPx,
          });
        }, 360)
      : null;

    const cancelLongPress = () => {
      if (longPressTimer !== null) {
        window.clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    };

    const computeReorderSlot = (clientX: number) => {
      const dx = clientX - startX;
      const rawStart = Math.max(0, origStart + dx / zoom);
      const dragCenter = rawStart + clip.duration / 2;
      let targetIndex = otherMains.length;
      for (let i = 0; i < otherMains.length; i++) {
        const otherCenter = otherMains[i].startTime + otherMains[i].duration / 2;
        if (dragCenter < otherCenter) {
          targetIndex = i;
          break;
        }
      }
      const dropTime =
        targetIndex === 0
          ? 0
          : otherMains[targetIndex - 1].startTime +
            otherMains[targetIndex - 1].duration;
      return {
        rawStart: Math.round(rawStart * 100) / 100,
        targetIndex,
        dropTime,
      };
    };

    const computeNextStart = (clientX: number) => {
      const dx = clientX - startX;
      let next = Math.max(0, origStart + dx / zoom);
      let snappedPoint: SnapPoint | null = null;
      let nextLock: {point: SnapPoint; edge: 'left' | 'right'} | null = null;
      if (autoSnapActive) {
        const enterSec = Math.min(0.36, (isTouchPointer ? 12 : 9) / zoom);
        const releaseSec = Math.min(0.52, (isTouchPointer ? 18 : 14) / zoom);
        const leftMatch = findSnapWithHysteresis(
          next,
          snapPoints,
          enterSec,
          releaseSec,
          activeSnapLock?.edge === 'left' ? activeSnapLock.point : null
        );
        const rightMatch = findSnapWithHysteresis(
          next + clip.duration,
          snapPoints,
          enterSec,
          releaseSec,
          activeSnapLock?.edge === 'right' ? activeSnapLock.point : null
        );
        if (leftMatch && (!rightMatch || leftMatch.dist <= rightMatch.dist)) {
          next = leftMatch.point.time;
          snappedPoint = leftMatch.point;
          nextLock = {point: leftMatch.point, edge: 'left'};
        } else if (rightMatch) {
          next = Math.max(0, rightMatch.point.time - clip.duration);
          snappedPoint = rightMatch.point;
          nextLock = {point: rightMatch.point, edge: 'right'};
        }
      }
      activeSnapLock = nextLock;
      return {
        nextStart: Math.round(next * 100) / 100,
        snappedPoint,
      };
    };

    const cleanupListeners = (ev?: PointerEvent) => {
      cancelLongPress();
      if (ev && target.hasPointerCapture(ev.pointerId)) {
        target.releasePointerCapture(ev.pointerId);
      }
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      activeDragCancelRef.current = null;
      activeSnapLock = null;
      setSnapGuide(null);
      setReorderTarget(null);
      setCollapsedReorder(null);
      resetSnapHaptic();
      window.setTimeout(() => {
        bgDraggedRef.current = false;
      }, 0);
    };

    const onMove = (ev: PointerEvent) => {
      if (isPinchingRef.current || Date.now() < pinchCooldownUntilRef.current) {
        if (hasDragged && !collapsedActive) onMoveClip(clip.id, origStart, false);
        cleanupListeners(ev);
        return;
      }

      if (collapsedActive) {
        const idx = computeCollapsedSlot(ev.clientX);
        if (idx !== currentCollapsedTarget) {
          currentCollapsedTarget = idx;
          triggerSnapHaptic(`collapsed-slot:${idx}`);
          setCollapsedReorder((prev) =>
            prev ? {...prev, targetIndex: idx} : prev
          );
        }
        return;
      }

      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      if (!hasDragged) {
        if (
          Math.hypot(dx, dy) > 6 ||
          Math.abs((scrollContainerRef.current?.scrollLeft ?? 0) - scrollAtStart) > 3
        ) {
          cancelLongPress();
        }
        if (isTouchUnselected) {
          return;
        }
        // Yield cleanly to vertical track scrolling when user swipes vertically
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) * 1.25) {
          cancelLongPress();
          cleanupListeners(ev);
          return;
        }
        if (Math.abs(dx) < DRAG_THRESHOLD_PX) return;
        hasDragged = true;
        bgDraggedRef.current = true;
        cancelLongPress();
        try {
          target.setPointerCapture(ev.pointerId);
        } catch {
          // Ignore if pointer already released
        }
      }

      if (isMainReorder) {
        const {rawStart, dropTime} = computeReorderSlot(ev.clientX);
        setReorderTarget({clipId: clip.id, insertPx: dropTime * zoom});
        onMoveClip(clip.id, rawStart, false);
        const slotKey = `slot:${dropTime.toFixed(2)}`;
        if (slotKey !== lastSnapKey) {
          lastSnapKey = slotKey;
          triggerSnapHaptic(slotKey);
        }
      } else {
        const {nextStart, snappedPoint} = computeNextStart(ev.clientX);
        setSnapGuide(snappedPoint);
        if (snappedPoint) {
          const snapKey = `${snappedPoint.kind}:${snappedPoint.time.toFixed(2)}`;
          if (snapKey !== lastSnapKey) {
            lastSnapKey = snapKey;
            triggerSnapHaptic(snapKey);
          }
        } else {
          lastSnapKey = null;
          resetSnapHaptic();
        }
        onMoveClip(clip.id, nextStart, false);
      }
    };

    const onCancel = (ev: PointerEvent) => {
      if (hasDragged && !collapsedActive) {
        onMoveClip(clip.id, origStart, false);
      }
      cleanupListeners(ev);
    };

    const onUp = (ev: PointerEvent) => {
      if (collapsedActive && onReorderMainClip) {
        const finalIdx = currentCollapsedTarget;
        cleanupListeners(ev);
        if (finalIdx !== origIndex) {
          onReorderMainClip(clip.id, finalIdx);
        }
        return;
      }
      if (!hasDragged) {
        const didScroll =
          Math.abs((scrollContainerRef.current?.scrollLeft ?? 0) - scrollAtStart) > 3;
        const movedFinger = Math.hypot(ev.clientX - startX, ev.clientY - startY) > 7;
        cleanupListeners(ev);
        if (!didScroll && !movedFinger) {
          onSelectClip(clip.id);
        }
        return;
      }
      if (isMainReorder && onReorderMainClip) {
        const {targetIndex} = computeReorderSlot(ev.clientX);
        cleanupListeners(ev);
        if (targetIndex !== origIndex) {
          onReorderMainClip(clip.id, targetIndex);
        } else {
          onMoveClip(clip.id, origStart, false);
        }
        return;
      }
      const {nextStart} = computeNextStart(ev.clientX);
      cleanupListeners(ev);
      onMoveClip(clip.id, nextStart, true);
    };

    activeDragCancelRef.current = () => {
      if (hasDragged && !collapsedActive) onMoveClip(clip.id, origStart, false);
      cleanupListeners();
    };

    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onCancel);
  };

  const startTrimDrag = (
    e: React.PointerEvent<HTMLButtonElement>,
    clip: TimelineClip,
    edge: 'left' | 'right'
  ) => {
    e.stopPropagation();
    if (isPinchingRef.current || Date.now() < pinchCooldownUntilRef.current) return;
    onSelectClip(clip.id);
    if (clip.locked) return;
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const isTouchTrim = e.pointerType === 'touch';
    const startX = e.clientX;
    const startY = e.clientY;
    const origStart = clip.startTime;
    const origDur = clip.duration;
    const origSrcStart = clip.sourceStart;
    const DRAG_THRESHOLD_PX = isTouchTrim ? 5 : 4;
    let hasTrimmed = false;
    let lastSnapKey: string | null = null;
    let activeSnapLock: SnapPoint | null = null;
    const isMagneticMain = magneticMainTrack && clip.track === 'main';

    const maxPlayableDur =
      clip.type === 'video' || clip.type === 'audio'
        ? (clip.sourceDuration - origSrcStart) / clip.speed
        : 3600;

    const snapPoints = collectTimelineSnapPoints(
      clips,
      mediaMap,
      clip.id,
      playhead
    );

    const computeTrim = (clientX: number) => {
      let dt = (clientX - startX) / zoom;
      let snappedPoint: SnapPoint | null = null;
      const enterSec = Math.min(0.36, (isTouchTrim ? 12 : 9) / zoom);
      const releaseSec = Math.min(0.52, (isTouchTrim ? 18 : 14) / zoom);

      if (edge === 'left') {
        if (autoSnapActive && !isMagneticMain) {
          const rawStart = origStart + dt;
          const match = findSnapWithHysteresis(
            rawStart,
            snapPoints,
            enterSec,
            releaseSec,
            activeSnapLock
          );
          if (match) {
            dt = match.point.time - origStart;
            snappedPoint = match.point;
          }
        }
        activeSnapLock = snappedPoint;
        const minDelta =
          clip.type === 'video' || clip.type === 'audio'
            ? isMagneticMain
              ? -(origSrcStart / clip.speed)
              : -Math.min(origStart, origSrcStart / clip.speed)
            : isMagneticMain
              ? -30
              : -origStart;
        const maxDelta = origDur - 0.25;
        const clampedDt = Math.max(minDelta, Math.min(maxDelta, dt));
        const nextStart = Math.round((origStart + clampedDt) * 100) / 100;
        const nextDur = Math.round((origDur - clampedDt) * 100) / 100;
        const nextSrcStart =
          clip.type === 'video' || clip.type === 'audio'
            ? Math.max(
                0,
                Math.round((origSrcStart + clampedDt * clip.speed) * 100) / 100
              )
            : origSrcStart;
        return {nextStart, nextDur, nextSrcStart, snappedPoint};
      } else {
        if (autoSnapActive) {
          const rawEnd = origStart + origDur + dt;
          const match = findSnapWithHysteresis(
            rawEnd,
            snapPoints,
            enterSec,
            releaseSec,
            activeSnapLock
          );
          if (match) {
            dt = match.point.time - (origStart + origDur);
            snappedPoint = match.point;
          }
        }
        activeSnapLock = snappedPoint;
        const nextDur = Math.max(
          0.25,
          Math.min(maxPlayableDur, Math.round((origDur + dt) * 100) / 100)
        );
        return {
          nextStart: origStart,
          nextDur,
          nextSrcStart: origSrcStart,
          snappedPoint,
        };
      }
    };

    const cleanupTrim = (ev?: PointerEvent) => {
      if (ev && target.hasPointerCapture(ev.pointerId)) {
        target.releasePointerCapture(ev.pointerId);
      }
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      activeDragCancelRef.current = null;
      activeSnapLock = null;
      setSnapGuide(null);
      setActiveTrimHud(null);
      resetSnapHaptic();
      window.setTimeout(() => {
        bgDraggedRef.current = false;
      }, 0);
    };

    const onMove = (ev: PointerEvent) => {
      if (isPinchingRef.current || Date.now() < pinchCooldownUntilRef.current) {
        if (hasTrimmed) {
          onTrimClip(clip.id, edge, origStart, origDur, origSrcStart, false);
        }
        cleanupTrim(ev);
        return;
      }
      if (!hasTrimmed) {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (isTouchTrim && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.25) {
          cleanupTrim(ev);
          return;
        }
        if (Math.abs(dx) < DRAG_THRESHOLD_PX) return;
        hasTrimmed = true;
        bgDraggedRef.current = true;
      }
      const {nextStart, nextDur, nextSrcStart, snappedPoint} = computeTrim(
        ev.clientX
      );
      setSnapGuide(snappedPoint);
      if (snappedPoint) {
        const snapKey = `${snappedPoint.kind}:${snappedPoint.time.toFixed(2)}`;
        if (snapKey !== lastSnapKey) {
          lastSnapKey = snapKey;
          triggerSnapHaptic(snapKey);
        }
      } else {
        lastSnapKey = null;
        resetSnapHaptic();
      }
      const handlePx =
        edge === 'left'
          ? (isMagneticMain ? origStart : nextStart) * zoom
          : ((isMagneticMain ? origStart : nextStart) + nextDur) * zoom;
      setActiveTrimHud({
        clipId: clip.id,
        edge,
        xPx: handlePx,
        track: clip.track,
        duration: nextDur,
        delta: Math.round((nextDur - origDur) * 10) / 10,
        snappedKind: snappedPoint?.kind ?? null,
      });
      onTrimClip(clip.id, edge, nextStart, nextDur, nextSrcStart, false);
    };

    const onUp = (ev: PointerEvent) => {
      if (!hasTrimmed) {
        cleanupTrim(ev);
        return;
      }
      const {nextStart, nextDur, nextSrcStart} = computeTrim(ev.clientX);
      cleanupTrim(ev);
      onTrimClip(clip.id, edge, nextStart, nextDur, nextSrcStart, true);
    };

    activeDragCancelRef.current = () => {
      if (hasTrimmed) {
        onTrimClip(clip.id, edge, origStart, origDur, origSrcStart, false);
      }
      cleanupTrim();
    };

    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  const startKeyframeDrag = (
    e: React.PointerEvent<HTMLButtonElement>,
    clip: TimelineClip,
    kf: ClipKeyframe
  ) => {
    e.stopPropagation();
    const btn = e.currentTarget;
    btn.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const origOffset = kf.timeOffset;
    let moved = false;

    const computeOffset = (clientX: number) => {
      const dt = (clientX - startX) / Math.max(10, zoom);
      return Math.max(
        0,
        Math.min(clip.duration, Math.round((origOffset + dt) * 100) / 100)
      );
    };

    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - startX) >= 3) {
        moved = true;
        bgDraggedRef.current = true;
      }
      if (!moved || !onRetimeKeyframe) return;
      const nextOffset = computeOffset(ev.clientX);
      onRetimeKeyframe(clip.id, kf.id, nextOffset, false);
    };

    const onUp = (ev: PointerEvent) => {
      if (btn.hasPointerCapture(ev.pointerId)) {
        btn.releasePointerCapture(ev.pointerId);
      }
      btn.removeEventListener('pointermove', onMove);
      btn.removeEventListener('pointerup', onUp);
      btn.removeEventListener('pointercancel', onUp);
      window.setTimeout(() => {
        bgDraggedRef.current = false;
      }, 0);
      if (moved && onRetimeKeyframe) {
        const finalOffset = computeOffset(ev.clientX);
        onRetimeKeyframe(clip.id, kf.id, finalOffset, true);
        onSelectClip(clip.id);
        onScrub(clip.startTime + finalOffset);
      } else if (ev.shiftKey || ev.altKey) {
        onDeleteKeyframe(clip.id, kf.id);
      } else {
        onSelectClip(clip.id);
        onScrub(clip.startTime + origOffset);
      }
    };

    btn.addEventListener('pointermove', onMove);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
  };

  const renderClipBlock = (clip: TimelineClip, laneIndex = 0) => {
    const isSelected = clip.id === selectedClipId && selectionKind === 'clip';
    const leftPx = clip.startTime * zoom;
    const widthPx = Math.max(26, clip.duration * zoom);
    const asset = clip.mediaId ? mediaMap.get(clip.mediaId) : undefined;
    const thumb = asset?.thumbnailUrl || asset?.presetUrl;
    const mediaUrl = getAssetUrl?.(clip.mediaId) || asset?.presetUrl;
    const isMainMedia = clip.track === 'main' && (clip.type === 'video' || clip.type === 'image');
    const isOverlayMedia = clip.track === 'overlay' && (clip.type === 'video' || clip.type === 'image');
    const isVisualMediaStrip = isMainMedia || isOverlayMedia;
    const isStackedTrack = clip.track !== 'main';
    const isAudioBar = clip.type === 'audio';
    const clipStyle = isStackedTrack
      ? {
          left: 0,
          transform: `translate3d(${leftPx}px, 0, 0)`,
          width: widthPx,
          top: laneIndex * LANE_H + 2,
          height: 26,
        }
      : {
          left: 0,
          transform: `translate3d(${leftPx}px, 0, 0)`,
          width: widthPx,
          top: 3,
          bottom: 3,
        };
    const hasBatch3Fx = Boolean(
      clip.chromaKey?.enabled ||
        (clip.mask && clip.mask.type !== 'none') ||
        (clip.videoEffects &&
          (clip.videoEffects.shake > 0 ||
            clip.videoEffects.pulse > 0 ||
            clip.videoEffects.vhs > 0 ||
            clip.videoEffects.neonEdge > 0 ||
            clip.videoEffects.mirrorSplit > 0 ||
            clip.videoEffects.motionBlur > 0))
    );

    const isEffectBar = clip.type === 'effect';
    const isFilterBar = clip.type === 'filter';
    const isFxBar = isEffectBar || isFilterBar;
    const clipAnimId =
      clip.animation?.combo?.id && clip.animation.combo.id !== 'none'
        ? clip.animation.combo.id
        : clip.animation?.in?.id && clip.animation.in.id !== 'none'
          ? clip.animation.in.id
          : clip.animation?.out?.id && clip.animation.out.id !== 'none'
            ? clip.animation.out.id
            : undefined;
    const clipAnimLabel = clipAnimId
      ? (getAnimationPresetById(clipAnimId)?.label ?? 'Anim')
      : null;
    const clipFilterDef =
      !isFxBar && clip.filterPreset && clip.filterPreset.id !== 'none'
        ? getFilterPresetById(clip.filterPreset.id)
        : undefined;
    const clipFilterLabel = clipFilterDef?.name ?? (clip.filterPreset && clip.filterPreset.id !== 'none' ? clip.filterPreset.id : null);
    const clipEffectDef =
      !isFxBar && clip.effectPreset && clip.effectPreset.id !== 'none'
        ? getEffectPresetById(clip.effectPreset.id)
        : undefined;
    const clipEffectLabel = clipEffectDef?.label ?? (clip.effectPreset && clip.effectPreset.id !== 'none' ? clip.effectPreset.id : null);
    const hasClipLayerBadges = Boolean(clipAnimLabel || clipFilterLabel || clipEffectLabel);

    const fxBarEffectDef = isEffectBar
      ? getEffectPresetById(clip.effectPreset?.id)
      : undefined;
    const fxBarFilterDef = isFilterBar
      ? getFilterPresetById(clip.filterPreset?.id)
      : undefined;

    return (
      <div
        key={clip.id}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => startClipDrag(e, clip)}
        onClick={(e) => {
          e.stopPropagation();
          if (e.detail === 0) {
            onSelectClip(clip.id);
          }
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (clip.type === 'text') {
            onEditTextClip?.(clip.id);
          } else if (isEffectBar) {
            onOpenEffectsTool?.();
          } else if (isFilterBar) {
            onOpenFiltersTool?.();
          }
        }}
        style={clipStyle}
        className={`absolute overflow-hidden cursor-grab active:cursor-grabbing flex items-center select-none ${
          isAudioBar
            ? 'rounded-full'
            : isVisualMediaStrip
              ? 'rounded-md'
              : 'rounded-lg'
        } ${isSelected ? 'touch-none will-change-transform' : 'touch-pan-x touch-pan-y'} ${
          reorderTarget?.clipId === clip.id
            ? 'ring-2 ring-[#FF6B00] opacity-95 shadow-2xl z-30'
            : isSelected
              ? isAudioBar
                ? 'ring-2 ring-white shadow-[0_0_12px_rgba(16,185,129,0.6)] z-20'
                : 'ring-2 ring-[#FF2E93] shadow-[0_0_16px_rgba(255,107,0,0.35),0_0_12px_rgba(255,46,147,0.48)] z-20'
              : isAudioBar
                ? 'ring-1 ring-[#34D399]/55 hover:ring-white/80'
                : isVisualMediaStrip
                  ? 'ring-1 ring-white/20 hover:ring-[#FF2E93]'
                  : isEffectBar
                    ? 'ring-1 ring-[#FF6B00]/60 hover:ring-[#FF2E93]'
                    : isFilterBar
                      ? 'ring-1 ring-[#FF2E93]/45 hover:ring-[#FF6B00]'
                      : 'ring-1 ring-white/20 hover:ring-[#FF2E93]'
        } ${
          isAudioBar
            ? 'bg-gradient-to-r from-[#10B981] to-[#16A34A]'
            : clip.type === 'text'
              ? 'bg-[#16161F]'
              : isEffectBar
                ? 'bg-[#1E1016]'
                : isFilterBar
                  ? 'bg-[#14141D]'
                  : 'bg-[#14141C]'
        }`}
      >
        {/* Per-Timestamp Video Filmstrip Frame Thumbnails */}
        {(thumb || (clip.type === 'video' && mediaUrl)) &&
          (clip.type === 'image' || clip.type === 'video') && (
            <ClipFilmstripStrip
              mediaId={clip.mediaId}
              mediaUrl={mediaUrl}
              fallbackThumb={thumb}
              isVideo={clip.type === 'video'}
              isMainMedia={isVisualMediaStrip}
              leftPx={leftPx}
              widthPx={widthPx}
              duration={clip.duration}
              sourceStart={clip.sourceStart}
              speed={clip.speed}
              zoom={zoom}
              visibleMinPx={visibleMinPx}
              visibleMaxPx={visibleMaxPx}
            />
          )}

        {/* Audio Waveform Bars (video clips only — audio lane renders as clean solid green pill) */}
        {clip.type === 'video' &&
          !clip.muted &&
          (asset?.waveformPeaks?.length ?? 0) > 0 && (
            <ClipWaveformBars
              widthPx={widthPx}
              volume={clip.volume}
              peaks={asset?.waveformPeaks}
            />
          )}

        {/* AI Clipper Smart Cut & Highlight Markers */}
        {clip.aiMarkers && clip.aiMarkers.length > 0 && (
          <div className="absolute inset-x-1 top-0 bottom-0 pointer-events-none z-20">
            {clip.aiMarkers.map((marker: SmartCutMarker) => {
              if (marker.timeOffset <= 0.05 || marker.timeOffset >= clip.duration - 0.05) {
                return null;
              }
              const pct = (marker.timeOffset / Math.max(0.01, clip.duration)) * 100;
              const markerTime = clip.startTime + marker.timeOffset;
              const aligned = Math.abs(playhead - markerTime) <= 0.09;
              return (
                <button
                  key={marker.id}
                  type="button"
                  title={`${marker.label} (+${marker.timeOffset.toFixed(1)}s) — Tap to jump, tap again to split`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectClip(clip.id);
                    if (aligned && onSplitClipAtTime) {
                      onSplitClipAtTime(clip.id, markerTime);
                    } else {
                      onScrub(markerTime);
                    }
                  }}
                  style={{left: `${Math.max(2, Math.min(98, pct))}%`}}
                  className="pointer-events-auto absolute top-0 bottom-0 -translate-x-1/2 w-3 flex flex-col items-center cursor-pointer group/aim"
                >
                  <span
                    className={`mt-0.5 px-1 h-3 rounded-full text-[7px] font-bold leading-none flex items-center justify-center shadow transition-transform group-hover/aim:scale-110 ${
                      aligned
                        ? 'voomcut-gradient text-white ring-1 ring-white'
                        : marker.kind === 'highlight'
                          ? 'bg-[#FF2E93] text-white'
                          : 'bg-[#DB2777] text-white'
                    }`}
                  >
                    {aligned ? '✂' : '★'}
                  </span>
                  <span
                    className={`w-[1.5px] flex-1 ${
                      aligned ? 'bg-white' : 'bg-[#FF2E93]/75'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        )}

        {/* Fade Curves */}
        {(clip.type === 'audio' || clip.type === 'video') &&
          ((clip.fadeIn ?? 0) > 0.05 || (clip.fadeOut ?? 0) > 0.05) && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
            >
              {(clip.fadeIn ?? 0) > 0.05 &&
                (() => {
                  const wPct = Math.min(
                    50,
                    ((clip.fadeIn ?? 0) / Math.max(0.1, clip.duration)) * 100
                  );
                  return (
                    <polygon points={`0,0 ${wPct},0 0,100`} fill="rgba(0,0,0,0.62)" />
                  );
                })()}
              {(clip.fadeOut ?? 0) > 0.05 &&
                (() => {
                  const wPct = Math.min(
                    50,
                    ((clip.fadeOut ?? 0) / Math.max(0.1, clip.duration)) * 100
                  );
                  return (
                    <polygon
                      points={`${100 - wPct},0 100,0 100,100`}
                      fill="rgba(0,0,0,0.62)"
                    />
                  );
                })()}
            </svg>
          )}

        {/* Clip Label (suppressed on main & overlay thumbnail strips for clean edge-to-edge frames) */}
        {(!isVisualMediaStrip ||
          clip.locked ||
          (clip.muted && clip.type === 'video') ||
          hasBatch3Fx ||
          clip.speed !== 1 ||
          isSelected) && (
          <div className={`relative z-10 ${isAudioBar ? 'px-2.5' : 'px-1.5'} flex items-center gap-1 min-w-0 flex-1 pointer-events-none`}>
            {clip.locked && <Lock className={`w-2.5 h-2.5 shrink-0 ${isAudioBar ? 'text-white' : 'text-[#FF1E8A]'}`} />}
            {isAudioBar && <Music className="w-2.5 h-2.5 text-white shrink-0" />}
            {clip.type === 'text' && <Type className="w-2.5 h-2.5 text-[#FF1E8A] shrink-0" />}
            {clip.type === 'shape' && <Shapes className="w-2.5 h-2.5 text-[#FF1E8A] shrink-0" />}
            {clip.type === 'doodle' && <Pencil className="w-2.5 h-2.5 text-[#FF1E8A] shrink-0" />}
            {isEffectBar && <Sparkles className="w-2.5 h-2.5 text-[#FF2E93] shrink-0" />}
            {isFilterBar &&
              (fxBarFilterDef?.swatch ? (
                <span
                  className="w-2 h-2 rounded-full border border-white/80 shrink-0"
                  style={{background: fxBarFilterDef.swatch}}
                />
              ) : (
                <Sliders className="w-2.5 h-2.5 text-[#FF5CAA] shrink-0" />
              ))}
            {clip.type === 'image' && !isVisualMediaStrip && (
              <ImageIcon className="w-2.5 h-2.5 text-[#FF1E8A] shrink-0" />
            )}
            {!isVisualMediaStrip && (
              <span
                className={`truncate ${
                  isAudioBar
                    ? 'text-[10px] font-semibold text-white'
                    : 'text-[9.5px] font-semibold text-white/95'
                }`}
              >
                {clip.type === 'text'
                  ? clip.textStyle?.text || clip.name
                  : isEffectBar
                    ? fxBarEffectDef?.label ?? clip.name
                    : isFilterBar
                      ? fxBarFilterDef && fxBarFilterDef.id !== 'none'
                        ? fxBarFilterDef.name
                        : clip.name || 'Adjust'
                      : clip.name}
              </span>
            )}
            {isEffectBar && widthPx >= 64 && (
              <span className="ml-auto text-[8px] font-mono-tabular text-[#FF85C0] font-semibold shrink-0">
                {clip.effectPreset?.intensity ?? 80}%
              </span>
            )}
            {isFilterBar && widthPx >= 64 && (
              <span className="ml-auto text-[8px] font-mono-tabular text-white/80 font-semibold shrink-0">
                {fxBarFilterDef && fxBarFilterDef.id !== 'none'
                  ? `${clip.filterPreset?.intensity ?? 85}%`
                  : 'ADJ'}
              </span>
            )}
            {isVisualMediaStrip && isSelected && (
              <span className="text-[8px] font-mono-tabular font-semibold px-1 py-[0.5px] rounded bg-black/85 border border-white/20 text-white shrink-0">
                {clip.duration.toFixed(1)}s
              </span>
            )}
            {clip.muted && (clip.type === 'video' || clip.type === 'audio') && (
              <span className="text-[7.5px] font-mono-tabular font-semibold px-1 rounded bg-black/85 border border-white/20 text-white/90 shrink-0">
                MUTE
              </span>
            )}
            {hasBatch3Fx && (
              <span className="text-[7.5px] font-mono-tabular font-semibold px-1 rounded bg-[#FF2E93]/25 border border-[#FF2E93]/60 text-[#FF85C0] shrink-0">
                FX
              </span>
            )}
            {clip.speed !== 1 && (
              <span className="text-[8.5px] font-mono-tabular text-[#FF85C0] font-semibold shrink-0">
                {clip.speed}x
              </span>
            )}
          </div>
        )}

        {/* Clip-Level Indicator Pills (Animation / Filter / Effect) Inside Selected Visual Clip */}
        {!isFxBar && hasClipLayerBadges && isSelected && widthPx >= 46 && (
          <div className="pointer-events-none absolute left-2.5 right-2.5 bottom-1 z-20 flex items-center gap-1 overflow-hidden">
            {clipAnimLabel && (
              <span className="px-1 py-[1px] rounded bg-[#FF1E8A]/95 text-[7.5px] font-semibold text-white leading-none truncate max-w-[58px] shadow-sm">
                {widthPx >= 95 ? clipAnimLabel : 'Anim'}
              </span>
            )}
            {clipFilterLabel && (
              <span className="px-1 py-[1px] rounded bg-white text-[7.5px] font-semibold text-black leading-none truncate max-w-[58px] shadow-sm">
                {widthPx >= 95 ? clipFilterLabel : 'LUT'}
              </span>
            )}
            {clipEffectLabel && (
              <span className="px-1 py-[1px] rounded bg-[#14141C]/95 border border-[#FF2E93] text-[7.5px] font-semibold text-[#FF85C0] leading-none truncate max-w-[58px] shadow-sm">
                {widthPx >= 95 ? clipEffectLabel : 'FX'}
              </span>
            )}
          </div>
        )}

        {/* Subtle Micro Dots on Unselected Visual Clips with Embedded Anim / Filter / Effect */}
        {!isFxBar && hasClipLayerBadges && !isSelected && widthPx >= 28 && (
          <div className="pointer-events-none absolute left-1.5 bottom-1 z-20 flex items-center gap-[3px]">
            {clipAnimLabel && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF1E8A] ring-1 ring-white/90" />
            )}
            {clipFilterLabel && (
              <span className="w-1.5 h-1.5 rounded-full bg-white ring-1 ring-[#FF2E93]" />
            )}
            {clipEffectLabel && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF85C0] ring-1 ring-black/80" />
            )}
          </div>
        )}

        {/* Inline Edit Trigger on Text / Caption Clip */}
        {isSelected && clip.type === 'text' && widthPx >= 50 && onEditTextClip && (
          <button
            type="button"
            title="Edit text wording, timing & style"
            aria-label="Edit text clip"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onEditTextClip(clip.id);
            }}
            className="relative z-20 mr-2.5 w-4 h-4 rounded-full voomcut-gradient text-white flex items-center justify-center shadow hover:scale-105 cursor-pointer shrink-0"
          >
            <Pencil className="w-2 h-2" />
          </button>
        )}

        {/* Keyframe Diamonds (click to jump, drag to retime, Shift+Click to delete) */}
        {clip.keyframes.length > 0 && (
          <div className="absolute inset-x-2 bottom-0.5 h-2.5 pointer-events-none z-20">
            {clip.keyframes.map((kf) => {
              const pct = Math.max(
                0,
                Math.min(100, (kf.timeOffset / Math.max(0.01, clip.duration)) * 100)
              );
              const isNearPlayhead =
                Math.abs(playhead - (clip.startTime + kf.timeOffset)) < 0.08;
              const channelLabels = TRANSFORM_KEYFRAME_CHANNELS.filter((ch) =>
                keyframeHasChannel(kf, ch)
              )
                .map((ch) =>
                  ch === 'position'
                    ? 'Pos'
                    : ch === 'scale'
                      ? 'Scale'
                      : ch === 'rotation'
                        ? 'Rot'
                        : 'Opacity'
                )
                .join(' · ');
              return (
                <button
                  key={kf.id}
                  type="button"
                  title={`${channelLabels || 'Keyframe'} at +${kf.timeOffset.toFixed(2)}s (Drag to retime, Click to jump, Shift+Click to delete)`}
                  onPointerDown={(e) => startKeyframeDrag(e, clip, kf)}
                  onClick={(e) => e.stopPropagation()}
                  style={{left: `${pct}%`}}
                  className={`pointer-events-auto absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rotate-45 border transition-transform cursor-ew-resize touch-none ${
                    isNearPlayhead
                      ? 'voomcut-gradient border-white scale-115'
                      : 'bg-[#FF5CAA] border-white hover:scale-125'
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Left & Right Glowing Trim Brackets (wider invisible touch targets when selected) */}
        <button
          type="button"
          onPointerDown={(e) => startTrimDrag(e, clip, 'left')}
          onClick={(e) => e.stopPropagation()}
          aria-label="Trim clip start"
          style={
            isSelected &&
            !(activeTrimHud?.clipId === clip.id && activeTrimHud.edge === 'left')
              ? {background: 'linear-gradient(180deg, #FF6B00 0%, #FF2E93 100%)'}
              : undefined
          }
          className={`absolute left-0 top-0 bottom-0 rounded-l-[5px] ${
            widthPx >= 38 ? 'w-3' : 'w-2'
          } z-20 cursor-ew-resize flex items-center justify-center touch-none transition-all before:content-[''] before:absolute before:inset-y-0 before:-left-2.5 before:-right-1.5 ${
            isSelected
              ? activeTrimHud?.clipId === clip.id && activeTrimHud.edge === 'left'
                ? 'opacity-100 bg-white text-[#FF2E93] pointer-events-auto shadow-[0_0_12px_rgba(255,107,0,0.8)]'
                : 'opacity-100 pointer-events-auto shadow-[0_0_10px_rgba(255,107,0,0.55)]'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <span
            className={`w-[2px] h-3 rounded-full ${
              activeTrimHud?.clipId === clip.id && activeTrimHud.edge === 'left'
                ? 'bg-[#FF2E93]'
                : 'bg-white'
            }`}
          />
        </button>

        <button
          type="button"
          onPointerDown={(e) => startTrimDrag(e, clip, 'right')}
          onClick={(e) => e.stopPropagation()}
          aria-label="Trim clip end"
          style={
            isSelected &&
            !(activeTrimHud?.clipId === clip.id && activeTrimHud.edge === 'right')
              ? {background: 'linear-gradient(180deg, #FF6B00 0%, #FF2E93 100%)'}
              : undefined
          }
          className={`absolute right-0 top-0 bottom-0 rounded-r-[5px] ${
            widthPx >= 38 ? 'w-3' : 'w-2'
          } z-20 cursor-ew-resize flex items-center justify-center touch-none transition-all before:content-[''] before:absolute before:inset-y-0 before:-left-1.5 before:-right-2.5 ${
            isSelected
              ? activeTrimHud?.clipId === clip.id && activeTrimHud.edge === 'right'
                ? 'opacity-100 bg-white text-[#FF2E93] pointer-events-auto shadow-[0_0_12px_rgba(255,107,0,0.8)]'
                : 'opacity-100 pointer-events-auto shadow-[0_0_10px_rgba(255,107,0,0.55)]'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <span
            className={`w-[2px] h-3 rounded-full ${
              activeTrimHud?.clipId === clip.id && activeTrimHud.edge === 'right'
                ? 'bg-[#FF2E93]'
                : 'bg-white'
            }`}
          />
        </button>
      </div>
    );
  };

  const renderTransitionSeams = (trackClips: TimelineClip[]) =>
    [...trackClips]
      .sort((a, b) => a.startTime - b.startTime)
      .map((clipA, idx, arr) => {
        const clipB = arr[idx + 1];
        if (!clipB) return null;
        if (clipA.duration * zoom < 24 || clipB.duration * zoom < 24) return null;
        const seamTime = clipA.startTime + clipA.duration;
        if (Math.abs(seamTime - clipB.startTime) > 0.08) return null;
        const seamLeftPx = seamTime * zoom;
        const hasTrans = Boolean(clipA.transitionOut);

        return (
          <button
            key={`tr_${clipA.id}_${clipB.id}`}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenTransitionPicker(clipA.id, clipB.id);
            }}
            title={
              hasTrans
                ? `Transition: ${clipA.transitionOut?.id} (${clipA.transitionOut?.duration.toFixed(1)}s)`
                : 'Add clip transition'
            }
            aria-label={hasTrans ? 'Edit transition' : 'Add transition'}
            style={{
              left: seamLeftPx,
              ...(hasTrans
                ? {background: 'linear-gradient(135deg, #FF6B00 0%, #FF2E93 100%)'}
                : {}),
            }}
            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-[19px] h-[19px] rounded-[5px] flex items-center justify-center border shadow-md cursor-pointer transition-transform hover:scale-110 active:scale-95 ${
              hasTrans
                ? 'text-white border-white shadow-[#FF2E93]/45'
                : 'bg-[#14141C] text-white/90 border-white/35 hover:text-white hover:border-[#FF6B00]'
            }`}
          >
            <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 fill-current" aria-hidden="true">
              <path d="M1.5 2.5L5.5 6L1.5 9.5V2.5ZM10.5 2.5L6.5 6L10.5 9.5V2.5Z" />
            </svg>
          </button>
        );
      });

  const endingCardWidthPx = Math.max(76, VOOMCUT_OUTRO_DURATION * zoom);
  const mainTrackTopPx = 0;

  const sortedMainForCollapse = useMemo(
    () =>
      collapsedReorder
        ? [...mainClips].sort((a, b) => a.startTime - b.startTime)
        : [],
    [collapsedReorder, mainClips]
  );

  const trimHudTopPx = useMemo(() => {
    if (!activeTrimHud) return 0;
    const activeClipObj = clips.find((c) => c.id === activeTrimHud.clipId);
    const isFilterClip = activeClipObj?.type === 'filter';
    const rowBase =
      activeTrimHud.track === 'main'
        ? 0
        : activeTrimHud.track === 'overlay'
          ? MAIN_TRACK_H
          : activeTrimHud.track === 'fx'
            ? MAIN_TRACK_H + overlayRowHeight + (isFilterClip ? effectRowHeight : 0)
            : activeTrimHud.track === 'audio'
              ? MAIN_TRACK_H + overlayRowHeight + effectRowHeight + filterRowHeight
              : MAIN_TRACK_H +
                overlayRowHeight +
                effectRowHeight +
                filterRowHeight +
                audioRowHeight;
    return Math.max(-18, rowBase - 18);
  }, [
    activeTrimHud,
    audioRowHeight,
    clips,
    effectRowHeight,
    filterRowHeight,
    overlayRowHeight,
  ]);

  return (
    <div className="flex flex-col flex-1 min-h-[156px] lg:flex-none bg-[#0B0B0F] border-t border-white/12 select-none w-full overflow-hidden">
      {/* Unified Horizontally Scrolling Multi-Track Timeline */}
      <div
        onClick={() => {
          if (!bgDraggedRef.current) onSelectClip(null);
        }}
        className="relative flex-1 min-h-0 lg:max-h-[276px] overflow-y-auto overscroll-y-contain voomcut-scroll flex flex-col"
      >
        {/* Fixed Center Crisp White Playhead Line */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 z-30 -translate-x-1/2 flex flex-col items-center"
          style={{left: centerAnchorPx}}
        >
          <span
            className="w-2.5 h-2 rounded-b-[4px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.75)] shrink-0"
            aria-hidden="true"
          />
          <span className="flex-1 w-[2px] rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.72)]" />
        </div>

        {/* Scrollable Timeline Canvas */}
        <div
          ref={scrollContainerRef}
          onScroll={handleTimelineContainerScroll}
          onWheel={() => {
            userScrollingUntilRef.current = Date.now() + 900;
          }}
          onTouchStart={() => {
            bgDraggedRef.current = false;
          }}
          onTouchMove={() => {
            if (!isPinchingRef.current) {
              bgDraggedRef.current = true;
              userScrollingUntilRef.current = Date.now() + 900;
            }
          }}
          onClick={() => {
            if (!bgDraggedRef.current) onSelectClip(null);
          }}
          className="relative w-full flex-1 overflow-x-auto overscroll-x-contain will-change-scroll no-scrollbar bg-[#0B0B0F] touch-pan-x touch-pan-y"
        >
          <div
            className="relative min-h-full transform-gpu"
            style={{width: scrollableWidthPx, contain: 'layout style'}}
          >
            {/* Track Rows Container flush at top starting at t = 0 (centerAnchorPx) */}
            <div
              className="relative"
              style={{marginLeft: centerAnchorPx, width: timelineWidthPx}}
            >
              {/* Left Track Controls Group Inside Scroll Canvas (scrolls smoothly to the left with clips) */}
              <div
                className="absolute top-0 bottom-0 flex flex-col z-20"
                style={{left: -(leftControlsWidth + 6), width: leftControlsWidth}}
              >
                {/* Compact Main Track Controls beside Main Filmstrip */}
                <div className="h-[46px] pr-1 py-[2px] border-b border-white/10 flex items-center justify-end gap-[4px] shrink-0">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleMuteClip?.();
                    }}
                    title={isClipMuted ? 'Unmute clip audio' : 'Mute clip audio'}
                    className={`w-[40px] h-[40px] shrink-0 rounded-[7px] border flex flex-col items-center justify-center gap-[2px] px-0.5 cursor-pointer transition-colors ${
                      isClipMuted
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#14141C] border-white/15 text-white/85 hover:text-white hover:border-[#FF6B00]'
                    }`}
                  >
                    {isClipMuted ? (
                      <VolumeX className="w-3 h-3 shrink-0" />
                    ) : (
                      <Volume2 className="w-3 h-3 shrink-0" />
                    )}
                    <span className="text-[9px] tracking-[-0.04em] font-medium leading-none text-center whitespace-nowrap">
                      {isClipMuted ? 'Unmute' : 'Mute clip'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenAiClipper?.();
                    }}
                    title="VoomCut AI clipper"
                    className="relative w-[40px] h-[40px] shrink-0 rounded-[7px] bg-[#14141C] border border-white/15 hover:border-[#FF6B00] text-white/85 hover:text-white flex flex-col items-center justify-center gap-[2px] px-0.5 cursor-pointer transition-colors"
                  >
                    <Scissors className="w-3 h-3 text-[#FF6B00] shrink-0" />
                    <span className="text-[9px] tracking-[-0.04em] font-medium leading-none text-center whitespace-nowrap">
                      AI cut
                    </span>
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenCoverPicker?.();
                    }}
                    title="Set project cover frame"
                    className="relative w-[40px] h-[40px] shrink-0 rounded-[7px] overflow-hidden border border-white/20 hover:border-[#FF2E93] bg-[#14141C] flex items-center justify-center cursor-pointer group"
                  >
                    {coverThumbUrl ? (
                      <img
                        src={coverThumbUrl}
                        alt="Cover"
                        className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#FF6B00]/40 via-[#FF2E93]/35 to-[#14141C]" />
                    )}
                    <span className="absolute inset-x-0 bottom-0 py-[1px] bg-black/80 text-center text-[9px] tracking-[-0.02em] font-semibold text-white leading-tight">
                      Cover
                    </span>
                  </button>
                </div>

                {/* Auto-Shown Overlay Badge */}
                {overlayClips.length > 0 && (
                  <div
                    style={{height: overlayRowHeight}}
                    className="pr-1 border-b border-white/10 flex items-center justify-end gap-[4px] shrink-0"
                  >
                    <div className="w-[40px] flex items-center justify-center shrink-0">
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenOverlayTool?.();
                        }}
                        title="Add overlay media"
                        aria-label="Overlay track"
                        className="w-[26px] h-[26px] rounded-[6px] bg-[#14141C] border border-white/15 hover:border-[#FF6B00] text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Layers className="w-3 h-3 text-[#FF6B00]" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Auto-Shown Effects Badge */}
                {effectClips.length > 0 && (
                  <div
                    style={{height: effectRowHeight}}
                    className="pr-1 border-b border-white/10 flex items-center justify-end gap-[4px] shrink-0"
                  >
                    <div className="w-[40px] flex items-center justify-center shrink-0">
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenEffectsTool?.();
                        }}
                        title="Effects track"
                        aria-label="Effects track"
                        className="w-[26px] h-[26px] rounded-[6px] bg-[#14141C] border border-white/15 hover:border-[#FF6B00] text-[#FF85C0] flex items-center justify-center gap-0.5 text-[7.5px] font-semibold cursor-pointer transition-colors"
                      >
                        <Sparkles className="w-2.5 h-2.5 text-[#FF6B00]" />
                        <span>FX</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Auto-Shown Filters Badge */}
                {filterClips.length > 0 && (
                  <div
                    style={{height: filterRowHeight}}
                    className="pr-1 border-b border-white/10 flex items-center justify-end gap-[4px] shrink-0"
                  >
                    <div className="w-[40px] flex items-center justify-center shrink-0">
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenFiltersTool?.();
                        }}
                        title="Filters track"
                        aria-label="Filters track"
                        className="w-[26px] h-[26px] rounded-[6px] bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white/90 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Sliders className="w-2.5 h-2.5 text-[#FF2E93]" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Auto-Shown Audio / Music Track Badge */}
                {audioClips.length > 0 && (
                  <div
                    style={{height: audioRowHeight}}
                    className="pr-1 border-b border-white/10 flex items-center justify-end gap-[4px] shrink-0"
                  >
                    {onUpdateTrackAudio && (
                      <div className="w-[40px] flex items-center justify-center shrink-0">
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateTrackAudio('audio', {
                              muted: !trackSettings?.audio?.muted,
                            });
                          }}
                          title={
                            trackSettings?.audio?.muted
                              ? 'Unmute audio track'
                              : 'Mute audio track'
                          }
                          aria-label={
                            trackSettings?.audio?.muted
                              ? 'Unmute audio track'
                              : 'Mute audio track'
                          }
                          className={`w-[24px] h-[24px] rounded-[6px] border flex items-center justify-center cursor-pointer transition-colors ${
                            trackSettings?.audio?.muted
                              ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                              : 'bg-[#14141C] border-white/15 text-white/80 hover:text-white hover:border-[#FF6B00]'
                          }`}
                        >
                          {trackSettings?.audio?.muted ? (
                            <VolumeX className="w-2.5 h-2.5" />
                          ) : (
                            <Volume2 className="w-2.5 h-2.5" />
                          )}
                        </button>
                      </div>
                    )}
                    <div className="w-[40px] flex items-center justify-center shrink-0">
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenAudioTool?.();
                        }}
                        title="Audio track tools"
                        aria-label="Audio track"
                        className="w-[26px] h-[26px] rounded-[6px] bg-[#14141C] border border-white/15 hover:border-[#FF6B00] text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Music className="w-3 h-3 text-[#FF6B00]" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Auto-Shown Text / Captions Track Badge */}
                {textClips.length > 0 && (
                  <div
                    style={{height: textRowHeight}}
                    className="pr-1 flex items-center justify-end gap-[4px] shrink-0"
                  >
                    <div className="w-[40px] flex items-center justify-center shrink-0">
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenTextTool?.();
                        }}
                        title="Text & Captions track"
                        aria-label="Text track"
                        className="w-[26px] h-[26px] rounded-[6px] bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white flex items-center justify-center text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        T
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Compact 46px Main Video / Photo Track + Standard Ending Card */}
              <div
                onPointerDown={(e) => startBackgroundPanScrub(e, false)}
                onClick={() => {
                  if (!bgDraggedRef.current) onSelectClip(null);
                }}
                className="relative h-[46px] border-b border-white/10 bg-[#101016]"
                style={{contain: 'layout style'}}
              >
                {mainClips.length === 0 ? (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRequestImport?.();
                    }}
                    className="absolute left-2 top-1.5 bottom-1.5 px-3 rounded-lg bg-[#14141C] border border-dashed border-white/25 hover:border-[#FF6B00] text-[10.5px] font-semibold text-white/80 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#FF6B00]" />
                    <span>Add video or photo</span>
                  </button>
                ) : (
                  mainClips.map((c) => renderClipBlock(c, 0))
                )}
                {renderTransitionSeams(mainClips)}

                {/* Main-Track Drag-and-Drop Reorder Insertion Indicator */}
                {reorderTarget && !collapsedReorder && (
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 -translate-x-1/2 w-[3px] rounded-full voomcut-gradient shadow-[0_0_12px_rgba(255,46,147,0.95)] z-30"
                    style={{left: reorderTarget.insertPx}}
                  >
                    <span className="block w-2.5 h-2.5 -ml-[3.5px] -mt-1 rounded-full bg-white ring-2 ring-[#FF1E8A]" />
                  </div>
                )}

                {/* Long-Press Collapsed Reorder Strip (compact square clip tiles across visible viewport) */}
                {collapsedReorder && sortedMainForCollapse.length > 1 && (
                  <div
                    className="pointer-events-none absolute inset-y-0 z-40 bg-[#0B0B10]/95 border-y border-[#FF2E93] flex items-center justify-center gap-1.5 px-3 shadow-2xl"
                    style={{
                      left: collapsedReorder.stripLeftPx,
                      width: viewportWidth,
                    }}
                  >
                    {(() => {
                      const count = sortedMainForCollapse.length;
                      const tileSize = Math.min(
                        36,
                        Math.max(
                          28,
                          Math.floor(
                            (viewportWidth - 36 - (count - 1) * 6) /
                              Math.max(1, count)
                          )
                        )
                      );
                      return sortedMainForCollapse.map((mc, idx) => {
                        const asset = mc.mediaId
                          ? mediaMap.get(mc.mediaId)
                          : undefined;
                        const tileThumb = asset?.thumbnailUrl || asset?.presetUrl;
                        const isDragging = mc.id === collapsedReorder.clipId;
                        const isSlotTarget = idx === collapsedReorder.targetIndex;
                        return (
                          <div
                            key={mc.id}
                            className="relative flex items-center shrink-0"
                          >
                            {isSlotTarget && !isDragging && (
                              <span className="w-[3px] h-8 -ml-1 mr-1 rounded-full voomcut-gradient shadow-[0_0_10px_rgba(255,46,147,0.9)]" />
                            )}
                            <div
                              style={{width: tileSize, height: tileSize}}
                              className={`relative rounded-md overflow-hidden bg-[#14141C] transition-transform ${
                                isDragging
                                  ? 'ring-2 ring-[#FF1E8A] scale-105 shadow-[0_0_16px_rgba(255,46,147,0.55)] z-10'
                                  : isSlotTarget
                                    ? 'ring-1 ring-[#FF2E93]'
                                    : 'ring-1 ring-white/20 opacity-90'
                              }`}
                            >
                              {tileThumb && (
                                <img
                                  src={tileThumb}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                              )}
                              <span className="absolute top-0.5 left-0.5 px-1 rounded bg-black/85 text-[7px] font-mono-tabular font-bold text-white">
                                {idx + 1}
                              </span>
                              <span className="absolute inset-x-0 bottom-0 py-[0.5px] bg-black/85 text-center text-[7px] font-mono-tabular text-white">
                                {mc.duration.toFixed(1)}s
                              </span>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}

                {/* Internal Standard Voomcut Burn-In Ending Card Flush at Clip End */}
                {outroEnabled && mainClips.length > 0 && (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onScrub(rawProjectDuration + 0.35);
                      onSelectEnding?.();
                    }}
                    style={{
                      left: mainEndPx,
                      width: endingCardWidthPx,
                    }}
                    title="Voomcut Standard Ending — Tap to preview, switch mode, or delete"
                    className={`absolute top-[3px] bottom-[3px] rounded-md bg-[#14141C] px-1.5 flex items-center justify-between gap-1 cursor-pointer z-10 overflow-hidden transition-shadow ${
                      selectionKind === 'ending'
                        ? 'ring-2 ring-[#FF1E8A] shadow-[0_0_12px_rgba(255,30,138,0.4)] z-20'
                        : 'border border-white/20 hover:border-[#FF2E93]'
                    }`}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="w-3 h-3 rounded voomcut-gradient flex items-center justify-center shrink-0">
                        <span className="w-0 h-0 border-l-[3.5px] border-l-white border-y-[2px] border-y-transparent ml-[1px]" />
                      </span>
                      <div className="min-w-0 leading-tight">
                        <div className="text-[8.5px] font-bold text-white truncate">
                          Voomcut
                        </div>
                        <div className="text-[7px] text-[#FF5CAA] font-semibold truncate">
                          Ending
                        </div>
                      </div>
                    </div>
                    {onChangeWatermarkMode && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onChangeWatermarkMode(
                            watermarkMode === 'both' ? 'voomcut' : 'none'
                          );
                        }}
                        title="Delete Ending"
                        aria-label="Remove ending card"
                        className="w-3.5 h-3.5 rounded bg-black/70 hover:bg-[#FF2E93] text-white/80 hover:text-white border border-white/20 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                )}

                {/* Ending card ends cleanly; (+) button floats anchored on the right edge */}
              </div>

              {/* Multi-Lane Overlay Track Directly Beneath Main Video Track (and above FX / Audio / Text) */}
              {overlayClips.length > 0 && (
                <div
                  style={{height: overlayRowHeight, contain: 'layout style'}}
                  onPointerDown={(e) => startBackgroundPanScrub(e, false)}
                  onClick={() => {
                    if (!bgDraggedRef.current) onSelectClip(null);
                  }}
                  className="relative border-b border-white/10 bg-[#050508]"
                >
                  {overlayLanes.laneCount > 1 &&
                    Array.from({length: overlayLanes.laneCount - 1}).map((_, i) => (
                      <div
                        key={`ov-lane-${i}`}
                        style={{top: (i + 1) * LANE_H}}
                        className="pointer-events-none absolute inset-x-0 border-t border-white/10"
                      />
                    ))}
                  {overlayClips.map((c) =>
                    renderClipBlock(c, overlayLanes.laneById.get(c.id) ?? 0)
                  )}
                  {renderTransitionSeams(overlayClips)}
                </div>
              )}

              {/* Auto-Shown Effects Track (hidden when empty) */}
              {effectClips.length > 0 && (
                <div
                  style={{height: effectRowHeight, contain: 'layout style'}}
                  onPointerDown={(e) => startBackgroundPanScrub(e, false)}
                  onClick={() => {
                    if (!bgDraggedRef.current) onSelectClip(null);
                  }}
                  className="relative border-b border-white/10 bg-[#0B0B0F]"
                >
                  {effectLanes.laneCount > 1 &&
                    Array.from({length: effectLanes.laneCount - 1}).map((_, i) => (
                      <div
                        key={`fx-lane-${i}`}
                        style={{top: (i + 1) * LANE_H}}
                        className="pointer-events-none absolute inset-x-0 border-t border-white/10"
                      />
                    ))}
                  {effectClips.map((c) =>
                    renderClipBlock(c, effectLanes.laneById.get(c.id) ?? 0)
                  )}
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenEffectsTool?.();
                    }}
                    style={{left: effectEndPx + 8, top: 2, height: 26}}
                    className="absolute px-2 rounded-md bg-[#14141C] hover:bg-[#1E141D] border border-white/15 hover:border-[#FF6B00] text-[10px] font-medium text-white/80 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Plus className="w-2.5 h-2.5 text-[#FF6B00]" />
                    <span>Effect</span>
                  </button>
                </div>
              )}

              {/* Auto-Shown Filters Track (hidden when empty) */}
              {filterClips.length > 0 && (
                <div
                  style={{height: filterRowHeight, contain: 'layout style'}}
                  onPointerDown={(e) => startBackgroundPanScrub(e, false)}
                  onClick={() => {
                    if (!bgDraggedRef.current) onSelectClip(null);
                  }}
                  className="relative border-b border-white/10 bg-[#0B0B0F]"
                >
                  {filterLanes.laneCount > 1 &&
                    Array.from({length: filterLanes.laneCount - 1}).map((_, i) => (
                      <div
                        key={`flt-lane-${i}`}
                        style={{top: (i + 1) * LANE_H}}
                        className="pointer-events-none absolute inset-x-0 border-t border-white/10"
                      />
                    ))}
                  {filterClips.map((c) =>
                    renderClipBlock(c, filterLanes.laneById.get(c.id) ?? 0)
                  )}
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenFiltersTool?.();
                    }}
                    style={{left: filterEndPx + 8, top: 2, height: 26}}
                    className="absolute px-2 rounded-md bg-[#14141C] hover:bg-[#1E141D] border border-white/15 hover:border-[#FF2E93] text-[10px] font-medium text-white/80 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Plus className="w-2.5 h-2.5 text-[#FF2E93]" />
                    <span>Filter</span>
                  </button>
                </div>
              )}

              {/* Auto-Shown Audio / Music Track (hidden when empty) */}
              {audioClips.length > 0 && (
                <div
                  style={{height: audioRowHeight, contain: 'layout style'}}
                  onPointerDown={(e) => startBackgroundPanScrub(e, false)}
                  onClick={() => {
                    if (!bgDraggedRef.current) onSelectClip(null);
                  }}
                  className="relative border-b border-white/10 bg-[#0B0B0F]"
                >
                  {audioLanes.laneCount > 1 &&
                    Array.from({length: audioLanes.laneCount - 1}).map((_, i) => (
                      <div
                        key={`aud-lane-${i}`}
                        style={{top: (i + 1) * LANE_H}}
                        className="pointer-events-none absolute inset-x-0 border-t border-white/10"
                      />
                    ))}
                  {audioClips.map((c) =>
                    renderClipBlock(c, audioLanes.laneById.get(c.id) ?? 0)
                  )}
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenAudioTool?.();
                    }}
                    style={{left: audioEndPx + 8, top: 2, height: 26}}
                    className="absolute px-2 rounded-full bg-[#14141C] hover:bg-[#0D231B] border border-[#10B981]/50 hover:border-[#34D399] text-[10px] font-medium text-white/90 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Plus className="w-2.5 h-2.5 text-[#10B981]" />
                    <span>Audio</span>
                  </button>
                </div>
              )}

              {/* Auto-Shown Text / Captions Track (hidden when empty) */}
              {textClips.length > 0 && (
                <div
                  style={{height: textRowHeight, contain: 'layout style'}}
                  onPointerDown={(e) => startBackgroundPanScrub(e, false)}
                  onClick={() => {
                    if (!bgDraggedRef.current) onSelectClip(null);
                  }}
                  className="relative bg-[#0B0B0F]"
                >
                  {textLanes.laneCount > 1 &&
                    Array.from({length: textLanes.laneCount - 1}).map((_, i) => (
                      <div
                        key={`txt-lane-${i}`}
                        style={{top: (i + 1) * LANE_H}}
                        className="pointer-events-none absolute inset-x-0 border-t border-white/10"
                      />
                    ))}
                  {textClips.map((c) =>
                    renderClipBlock(c, textLanes.laneById.get(c.id) ?? 0)
                  )}
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenTextTool?.();
                    }}
                    style={{left: textEndPx + 8, top: 2, height: 26}}
                    className="absolute px-2 rounded-md bg-[#14141C] hover:bg-[#1E141D] border border-white/15 hover:border-[#FF2E93] text-[10px] font-medium text-white/80 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Plus className="w-2.5 h-2.5 text-[#FF2E93]" />
                    <span>Text</span>
                  </button>
                </div>
              )}

              {/* Floating Live Trim Duration Badge Above Active Trim Handle */}
              {activeTrimHud && (
                <div
                  className="pointer-events-none absolute -translate-x-1/2 z-40 px-2 py-[2px] rounded-full bg-[#0B0B10]/95 border border-[#FF2E93] shadow-[0_2px_12px_rgba(255,46,147,0.35)] flex items-center gap-1 whitespace-nowrap"
                  style={{
                    left: activeTrimHud.xPx,
                    top: trimHudTopPx,
                  }}
                >
                  <span className="text-[10px] font-mono-tabular font-semibold text-white">
                    {activeTrimHud.duration.toFixed(1)}s
                  </span>
                  <span
                    className={`text-[9.5px] font-mono-tabular font-medium ${
                      activeTrimHud.delta > 0.04
                        ? 'text-[#FF85C0]'
                        : activeTrimHud.delta < -0.04
                          ? 'text-[#FF1E8A]'
                          : 'text-white/70'
                    }`}
                  >
                    ({activeTrimHud.delta >= 0 ? '+' : ''}
                    {activeTrimHud.delta.toFixed(1)}s)
                  </span>
                  {activeTrimHud.snappedKind && (
                    <span className="ml-0.5 pl-1 border-l border-white/20 text-[8px] font-semibold text-[#FF85C0]">
                      {SNAP_LABELS[activeTrimHud.snappedKind]}
                    </span>
                  )}
                </div>
              )}

              {/* Snap Guide Line + Smart Target Tag */}
              {snapGuide !== null && (
                <div
                  className="pointer-events-none absolute -top-1 bottom-0 z-30"
                  style={{left: snapGuide.time * zoom}}
                >
                  <span
                    className={`absolute top-0 -translate-x-1/2 w-2 h-2 rounded-full ring-2 ${
                      snapGuide.kind === 'beat'
                        ? 'bg-white ring-[#FF6B00]'
                        : 'bg-[#FF6B00] ring-white'
                    }`}
                  />
                  <div
                    className="w-[1.5px] h-full"
                    style={{
                      background:
                        snapGuide.kind === 'beat'
                          ? '#FFFFFF'
                          : 'linear-gradient(180deg, #FF6B00 0%, #FF2E93 100%)',
                      boxShadow:
                        snapGuide.kind === 'beat'
                          ? '0 0 9px rgba(255,255,255,0.85)'
                          : '0 0 9px rgba(255,107,0,0.65), 0 0 9px rgba(255,46,147,0.75)',
                    }}
                  />
                  <span
                    style={
                      snapGuide.kind === 'beat'
                        ? undefined
                        : {background: 'linear-gradient(90deg, #FF6B00 0%, #FF2E93 100%)'}
                    }
                    className={`absolute top-2.5 -translate-x-1/2 px-1.5 py-[1px] rounded-full text-[8.5px] font-mono-tabular font-semibold whitespace-nowrap shadow-lg flex items-center gap-1 ${
                      snapGuide.kind === 'beat'
                        ? 'bg-white text-black border border-[#FF6B00]/50'
                        : 'text-white ring-1 ring-white/40'
                    }`}
                  >
                    <span>{SNAP_LABELS[snapGuide.kind]}</span>
                    {snapGuide.kind !== 'start' && (
                      <span className="opacity-85">
                        {formatSnapTimecode(snapGuide.time)}
                      </span>
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* Fixed Floating (+) Media Button (26px x 26px) on Right Edge of Main Filmstrip */}
            <div
              className="pointer-events-none absolute left-0 right-0 flex items-center justify-end z-20"
              style={{top: mainTrackTopPx, height: MAIN_TRACK_H}}
            >
              <div className="sticky right-2 h-[46px] flex items-center justify-end">
                <div className="pointer-events-none absolute inset-y-0 -right-2 w-8 bg-gradient-to-l from-[#0B0B0F] via-[#0B0B0F]/85 to-transparent" />
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRequestImport?.();
                  }}
                  title="Append media clip"
                  aria-label="Append media clip"
                  style={{background: 'linear-gradient(135deg, #FF6B00 0%, #FF2E93 100%)'}}
                  className="pointer-events-auto relative w-[26px] h-[26px] rounded-[6px] text-white shadow-[0_2px_10px_rgba(255,46,147,0.38)] ring-1 ring-white hover:opacity-95 active:scale-95 flex items-center justify-center cursor-pointer transition-transform touch-manipulation"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Floating Two-Finger Pinch / Wheel Zoom Readout */}
        {pinchZoomReadout !== null && (
          <div className="pointer-events-none absolute top-2 right-3 z-40 px-2.5 py-0.5 rounded-full bg-[#0B0B10]/95 border border-[#FF2E93] text-[10px] font-mono-tabular font-semibold text-white shadow-[0_2px_12px_rgba(255,46,147,0.32)] flex items-center gap-1.5">
            <span>{(pinchZoomReadout / TIMELINE_DEFAULT_ZOOM).toFixed(2)}x</span>
            <span className="text-[#FF85C0] font-medium">
              {Math.round((pinchZoomReadout / TIMELINE_DEFAULT_ZOOM) * 100)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
});

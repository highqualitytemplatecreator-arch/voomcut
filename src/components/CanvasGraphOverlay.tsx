import {useMemo, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BezierControlPoints,
  ClipKeyframe,
  EasingType,
  KeyframeChannel,
  TimelineClip,
} from '../types/editor';
import {
  BEZIER_QUICK_PRESETS,
  clampLocalOffset,
  getGraphChannelDisplayValue,
  getKeyframeChannelDisplayValue,
  GRAPH_CHANNEL_META,
  type GraphChannelId,
  keyframeHasChannel,
  patchKeyframeChannelValue,
  retimeClipKeyframe,
  sampleChannelGraphCurve,
  TRANSFORM_KEYFRAME_CHANNELS,
  upsertChannelKeyframeValues,
} from '../utils/keyframes';
import {evaluateEasing, getDefaultBezierHandles} from '../utils/transitions';

interface CanvasGraphOverlayProps {
  clip: TimelineClip;
  playhead: number;
  onScrub: (time: number) => void;
  onUpdateKeyframes: (
    clipId: string,
    keyframes: ClipKeyframe[],
    commit?: boolean
  ) => void;
  onToggleChannelKeyframe: (
    clipId: string,
    channel: KeyframeChannel | 'all'
  ) => void;
  onClose: () => void;
}

type GraphTabChannel = 'all' | GraphChannelId;
type GraphViewMode = 'curves' | 'timing';

const ALL_CHANNELS: GraphChannelId[] = [
  'position',
  'scale',
  'rotation',
  'opacity',
];

const SVG_W = 460;
const SVG_H = 148;
const PAD_L = 34;
const PAD_R = 14;
const PAD_T = 14;
const PAD_B = 22;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

export function CanvasGraphOverlay({
  clip,
  playhead,
  onScrub,
  onUpdateKeyframes,
  onToggleChannelKeyframe,
  onClose,
}: CanvasGraphOverlayProps) {
  const [activeChannel, setActiveChannel] = useState<GraphTabChannel>(() => {
    const firstActive = ALL_CHANNELS.find((ch) =>
      clip.keyframes.some((k) => keyframeHasChannel(k, ch))
    );
    return firstActive ?? 'scale';
  });
  const [viewMode, setViewMode] = useState<GraphViewMode>('curves');
  const [expanded, setExpanded] = useState(false);
  const [selectedKfId, setSelectedKfId] = useState<string | null>(null);
  const [dragReadout, setDragReadout] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const dur = Math.max(0.1, clip.duration);
  const localOffset = clampLocalOffset(clip, playhead);

  const sortedKfs = useMemo(
    () => [...clip.keyframes].sort((a, b) => a.timeOffset - b.timeOffset),
    [clip.keyframes]
  );

  // Determine which channel to focus for single-curve editing & Bezier handles
  const focusChannel: GraphChannelId =
    activeChannel === 'all' ? 'scale' : activeChannel;

  const channelKfs = useMemo(() => {
    if (activeChannel === 'all') return sortedKfs;
    return sortedKfs.filter((k) => keyframeHasChannel(k, activeChannel));
  }, [sortedKfs, activeChannel]);

  // Active keyframe (selected or nearest playhead)
  const activeKf = useMemo(() => {
    if (selectedKfId) {
      const found = sortedKfs.find((k) => k.id === selectedKfId);
      if (found) return found;
    }
    const atHead = channelKfs.find(
      (k) => Math.abs(k.timeOffset - localOffset) <= 0.08
    );
    if (atHead) return atHead;
    return channelKfs[channelKfs.length - 1] ?? sortedKfs[sortedKfs.length - 1] ?? null;
  }, [selectedKfId, sortedKfs, channelKfs, localOffset]);

  // Determine active segment [segStartKf, segEndKf] for Bezier handle editing
  const activeSegment = useMemo(() => {
    const keys =
      activeChannel === 'all'
        ? sortedKfs
        : sortedKfs.filter((k) => keyframeHasChannel(k, activeChannel));
    if (keys.length < 2) return null;

    if (activeKf) {
      const idx = keys.findIndex((k) => k.id === activeKf.id);
      if (idx > 0) {
        return {start: keys[idx - 1], end: keys[idx]};
      }
      if (idx === 0) {
        return {start: keys[0], end: keys[1]};
      }
    }

    for (let i = 0; i < keys.length - 1; i++) {
      if (
        localOffset >= keys[i].timeOffset &&
        localOffset <= keys[i + 1].timeOffset
      ) {
        return {start: keys[i], end: keys[i + 1]};
      }
    }
    return {start: keys[keys.length - 2], end: keys[keys.length - 1]};
  }, [activeChannel, sortedKfs, activeKf, localOffset]);

  const activeEasing: EasingType =
    activeSegment?.end.easing ?? activeKf?.easing ?? 'ease-in-out';

  const activeBezier: BezierControlPoints =
    activeSegment?.end.bezier ??
    activeKf?.bezier ??
    getDefaultBezierHandles(activeEasing);

  const timeToX = (t: number) => PAD_L + (Math.max(0, Math.min(dur, t)) / dur) * PLOT_W;

  const valueToY = (val: number, ch: GraphChannelId) => {
    const meta = GRAPH_CHANNEL_META[ch];
    const norm = (val - meta.min) / Math.max(1, meta.max - meta.min);
    return PAD_T + (1 - Math.max(-0.15, Math.min(1.15, norm))) * PLOT_H;
  };

  const yToValue = (ySvg: number, ch: GraphChannelId) => {
    const meta = GRAPH_CHANNEL_META[ch];
    const norm = 1 - (ySvg - PAD_T) / Math.max(1, PLOT_H);
    const clampedNorm = Math.max(0, Math.min(1, norm));
    return meta.min + clampedNorm * (meta.max - meta.min);
  };

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return {x: PAD_L, y: PAD_T};
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * SVG_W;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * SVG_H;
    return {x, y};
  };

  // Sample curves for 'curves' mode
  const curvesToRender = useMemo(() => {
    const channels = activeChannel === 'all' ? ALL_CHANNELS : [activeChannel];
    return channels.map((ch) => {
      const meta = GRAPH_CHANNEL_META[ch];
      const samples = sampleChannelGraphCurve(clip, ch, 72);
      const primaryD = samples
        .map((s, idx) => {
          const x = timeToX(s.timeOffset);
          const y = valueToY(s.value, ch);
          return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
      const secondaryD =
        ch === 'position' && activeChannel === 'position'
          ? samples
              .map((s, idx) => {
                const x = timeToX(s.timeOffset);
                const y = valueToY(s.secondaryValue ?? 0, ch);
                return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ')
          : null;
      return {
        channel: ch,
        meta,
        primaryD,
        secondaryD,
      };
    });
  }, [clip, activeChannel, dur]);

  // Scrubbing playhead by dragging anywhere on plot background
  const startBackgroundScrub = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    svg.setPointerCapture(e.pointerId);

    const updateScrub = (clientX: number) => {
      const {x} = clientToSvg(clientX, 0);
      const ratio = Math.max(0, Math.min(1, (x - PAD_L) / PLOT_W));
      onScrub(clip.startTime + Math.round(ratio * dur * 100) / 100);
    };

    updateScrub(e.clientX);

    const onMove = (ev: PointerEvent) => updateScrub(ev.clientX);
    const onUp = (ev: PointerEvent) => {
      if (svg.hasPointerCapture(ev.pointerId)) {
        svg.releasePointerCapture(ev.pointerId);
      }
      svg.removeEventListener('pointermove', onMove);
      svg.removeEventListener('pointerup', onUp);
      svg.removeEventListener('pointercancel', onUp);
    };

    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', onUp);
  };

  // Dragging a keyframe node in Curves mode (horizontal = timeOffset, vertical = value if single channel)
  const startNodeDrag = (
    e: React.PointerEvent<SVGGElement>,
    kf: ClipKeyframe,
    ch: GraphChannelId
  ) => {
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    setSelectedKfId(kf.id);

    const allowVertical = activeChannel !== 'all';

    const applyAtPointer = (
      clientX: number,
      clientY: number,
      commit: boolean
    ) => {
      const {x, y} = clientToSvg(clientX, clientY);
      const ratioT = Math.max(0, Math.min(1, (x - PAD_L) / PLOT_W));
      const nextOffset = Math.round(ratioT * dur * 100) / 100;

      let nextKfs = retimeClipKeyframe(clip, kf.id, nextOffset);
      if (allowVertical) {
        const nextDisplayVal = yToValue(y, ch);
        const valPatch = patchKeyframeChannelValue(kf, ch, nextDisplayVal);
        nextKfs = nextKfs.map((item) =>
          item.id === kf.id ? {...item, ...valPatch} : item
        );
        const unit = GRAPH_CHANNEL_META[ch].unit;
        setDragReadout(
          `+${nextOffset.toFixed(2)}s · ${Math.round(nextDisplayVal)}${unit}`
        );
      } else {
        setDragReadout(`+${nextOffset.toFixed(2)}s`);
      }

      onUpdateKeyframes(clip.id, nextKfs, commit);
      if (commit) {
        onScrub(clip.startTime + nextOffset);
      }
    };

    const onMove = (ev: PointerEvent) =>
      applyAtPointer(ev.clientX, ev.clientY, false);
    const onUp = (ev: PointerEvent) => {
      if (el.hasPointerCapture(ev.pointerId)) {
        el.releasePointerCapture(ev.pointerId);
      }
      applyAtPointer(ev.clientX, ev.clientY, true);
      setDragReadout(null);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
    };

    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
  };

  // Dragging cubic-bezier handle P1 (x1, y1) or P2 (x2, y2) on Curves or Timing view
  const startBezierHandleDrag = (
    e: React.PointerEvent<SVGCircleElement>,
    handleIdx: 1 | 2
  ) => {
    e.stopPropagation();
    if (!activeSegment) return;
    const circle = e.currentTarget;
    circle.setPointerCapture(e.pointerId);

    const {start, end} = activeSegment;
    const ch = focusChannel;

    const computeHandleCoords = (clientX: number, clientY: number): BezierControlPoints => {
      const {x, y} = clientToSvg(clientX, clientY);
      const base: BezierControlPoints = [...activeBezier];

      if (viewMode === 'timing') {
        // Timing view maps 0..1 normalized across [PAD_L..PAD_L+PLOT_W], Y 0..1 inside padded box
        const tTop = PAD_T + 18;
        const tBot = PAD_T + PLOT_H - 18;
        const nx = Math.max(0.02, Math.min(0.98, (x - PAD_L) / PLOT_W));
        const ny = Math.max(
          -0.45,
          Math.min(1.45, 1 - (y - tTop) / Math.max(20, tBot - tTop))
        );
        if (handleIdx === 1) {
          base[0] = Math.round(nx * 100) / 100;
          base[1] = Math.round(ny * 100) / 100;
        } else {
          base[2] = Math.round(nx * 100) / 100;
          base[3] = Math.round(ny * 100) / 100;
        }
        return base;
      }

      // Curves view maps between segment start & end coordinates
      const xA = timeToX(start.timeOffset);
      const xB = timeToX(end.timeOffset);
      const valA = getKeyframeChannelDisplayValue(start, ch);
      const valB = getKeyframeChannelDisplayValue(end, ch);
      const yA = valueToY(valA, ch);
      const yB = valueToY(valB, ch);

      const nx = Math.max(
        0.02,
        Math.min(0.98, (x - xA) / Math.max(12, xB - xA))
      );
      let ny: number;
      if (Math.abs(yB - yA) >= 10) {
        ny = Math.max(-0.45, Math.min(1.45, (y - yA) / (yB - yA)));
      } else {
        ny = Math.max(
          -0.45,
          Math.min(1.45, handleIdx === 1 ? (yA - y) / 40 : 1 - (y - yB) / 40)
        );
      }

      if (handleIdx === 1) {
        base[0] = Math.round(nx * 100) / 100;
        base[1] = Math.round(ny * 100) / 100;
      } else {
        base[2] = Math.round(nx * 100) / 100;
        base[3] = Math.round(ny * 100) / 100;
      }
      return base;
    };

    const applyHandles = (nextBezier: BezierControlPoints, commit: boolean) => {
      setDragReadout(
        `bezier(${nextBezier[0].toFixed(2)}, ${nextBezier[1].toFixed(2)}, ${nextBezier[2].toFixed(2)}, ${nextBezier[3].toFixed(2)})`
      );
      const nextKfs = clip.keyframes.map((k) =>
        k.id === end.id ? {...k, easing: 'bezier' as EasingType, bezier: nextBezier} : k
      );
      onUpdateKeyframes(clip.id, nextKfs, commit);
    };

    const onMove = (ev: PointerEvent) =>
      applyHandles(computeHandleCoords(ev.clientX, ev.clientY), false);
    const onUp = (ev: PointerEvent) => {
      if (circle.hasPointerCapture(ev.pointerId)) {
        circle.releasePointerCapture(ev.pointerId);
      }
      applyHandles(computeHandleCoords(ev.clientX, ev.clientY), true);
      setDragReadout(null);
      circle.removeEventListener('pointermove', onMove);
      circle.removeEventListener('pointerup', onUp);
      circle.removeEventListener('pointercancel', onUp);
    };

    circle.addEventListener('pointermove', onMove);
    circle.addEventListener('pointerup', onUp);
    circle.addEventListener('pointercancel', onUp);
  };

  const applyPresetCurve = (
    easing: EasingType,
    bezier?: BezierControlPoints
  ) => {
    const targetId = activeSegment?.end.id ?? activeKf?.id;
    if (!targetId) {
      // If fewer than 2 keyframes, add one at playhead or start so user immediately gets a curve
      const next = upsertChannelKeyframeValues(
        clip,
        playhead,
        activeChannel === 'all' ? TRANSFORM_KEYFRAME_CHANNELS : [activeChannel],
        undefined,
        easing
      ).map((k) => (bezier ? {...k, bezier} : k));
      onUpdateKeyframes(clip.id, next, true);
      return;
    }
    const nextKfs = clip.keyframes.map((k) =>
      k.id === targetId
        ? {...k, easing, ...(bezier ? {bezier} : {})}
        : k
    );
    onUpdateKeyframes(clip.id, nextKfs, true);
  };

  const nudgeSelectedTiming = (deltaSec: number) => {
    if (!activeKf) return;
    const nextOffset = Math.max(
      0,
      Math.min(dur, Math.round((activeKf.timeOffset + deltaSec) * 100) / 100)
    );
    onUpdateKeyframes(
      clip.id,
      retimeClipKeyframe(clip, activeKf.id, nextOffset),
      true
    );
    onScrub(clip.startTime + nextOffset);
  };

  const isPlayheadAtKf = Boolean(
    channelKfs.find((k) => Math.abs(k.timeOffset - localOffset) <= 0.08)
  );

  // Normalized timing view coordinates
  const tTop = PAD_T + 22;
  const tBot = PAD_T + PLOT_H - 18;
  const timingCurvePath = useMemo(() => {
    const pts: string[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const v = Math.max(-0.22, Math.min(1.28, evaluateEasing(t, activeEasing, activeBezier)));
      const x = PAD_L + t * PLOT_W;
      const y = tBot - v * (tBot - tTop);
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [activeEasing, activeBezier, tBot, tTop]);

  // Compute Bezier handle SVG positions for current view mode
  const handleCoords = useMemo(() => {
    if (viewMode === 'timing') {
      const [x1, y1, x2, y2] = activeBezier;
      return {
        ax: PAD_L,
        ay: tBot,
        bx: PAD_L + PLOT_W,
        by: tTop,
        p1x: PAD_L + x1 * PLOT_W,
        p1y: tBot - y1 * (tBot - tTop),
        p2x: PAD_L + x2 * PLOT_W,
        p2y: tBot - y2 * (tBot - tTop),
      };
    }

    if (!activeSegment) return null;
    const ch = focusChannel;
    const ax = timeToX(activeSegment.start.timeOffset);
    const bx = timeToX(activeSegment.end.timeOffset);
    const ay = valueToY(
      getKeyframeChannelDisplayValue(activeSegment.start, ch),
      ch
    );
    const by = valueToY(
      getKeyframeChannelDisplayValue(activeSegment.end, ch),
      ch
    );
    const [x1, y1, x2, y2] = activeBezier;
    const p1x = ax + x1 * (bx - ax);
    const p2x = ax + x2 * (bx - ax);
    const p1y =
      Math.abs(by - ay) >= 10 ? ay + y1 * (by - ay) : ay - y1 * 32;
    const p2y =
      Math.abs(by - ay) >= 10 ? ay + y2 * (by - ay) : by + (1 - y2) * 32;

    return {ax, ay, bx, by, p1x, p1y, p2x, p2y};
  }, [viewMode, activeBezier, activeSegment, focusChannel, tBot, tTop, dur]);

  const activeMeta = GRAPH_CHANNEL_META[focusChannel];
  const liveDisplayVal = getGraphChannelDisplayValue(clip, focusChannel, playhead);
  const playheadX = timeToX(localOffset);

  const prevKf = [...channelKfs]
    .reverse()
    .find((k) => k.timeOffset < localOffset - 0.04);
  const nextKf = channelKfs.find((k) => k.timeOffset > localOffset + 0.04);

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute inset-x-2 bottom-2 z-40 rounded-xl bg-[#0D0D12]/95 backdrop-blur-md border border-white/15 shadow-2xl shadow-black/60 flex flex-col overflow-hidden select-none"
    >
      {/* Top Bar: Channels, Live Value, Curves/Timing Switch, Expand/Close */}
      <div className="px-2.5 py-1.5 border-b border-white/12 bg-[#14141C] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 shrink-0">
          {(
            [
              {id: 'all' as const, label: 'All', accent: '#FFFFFF'},
              {id: 'position' as const, label: 'Pos', accent: '#FF2E93'},
              {id: 'scale' as const, label: 'Scale', accent: '#FF5CAA'},
              {id: 'rotation' as const, label: 'Rot', accent: '#FF85C0'},
              {id: 'opacity' as const, label: 'Opacity', accent: '#FFFFFF'},
            ] as const
          ).map((tab) => {
            const isSel = activeChannel === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveChannel(tab.id)}
                className={`h-6 px-2 rounded-md text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                  isSel
                    ? 'bg-[#FF2E93]/20 text-white border border-[#FF2E93]'
                    : 'text-white/70 hover:text-white hover:bg-white/10'
                }`}
              >
                {tab.id !== 'all' && (
                  <span
                    className="w-2 h-[2px] rounded-full shrink-0"
                    style={{backgroundColor: tab.accent}}
                  />
                )}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-mono-tabular text-white/75 whitespace-nowrap">
            {dragReadout ??
              `${activeMeta.label} ${liveDisplayVal}${activeMeta.unit} · +${localOffset.toFixed(2)}s`}
          </span>

          <div className="flex items-center bg-[#09090D] border border-white/15 rounded-md p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('curves')}
              className={`h-5 px-1.5 rounded text-[9px] font-semibold cursor-pointer ${
                viewMode === 'curves'
                  ? 'voomcut-gradient text-white'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Curves
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timing')}
              className={`h-5 px-1.5 rounded text-[9px] font-semibold cursor-pointer ${
                viewMode === 'timing'
                  ? 'voomcut-gradient text-white'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Bezier
            </button>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? 'Compact graph' : 'Expand graph'}
            aria-label={expanded ? 'Compact graph' : 'Expand graph'}
            className="w-6 h-6 rounded-md flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            {expanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close Graph Editor"
            aria-label="Close Graph Editor"
            className="w-6 h-6 rounded-md flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive SVG Curve & Bezier Canvas */}
      <div className={`relative w-full ${expanded ? 'h-[195px]' : 'h-[132px]'}`}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          preserveAspectRatio="none"
          onPointerDown={startBackgroundScrub}
          className="w-full h-full touch-none cursor-crosshair block"
        >
          {/* Gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y =
              viewMode === 'timing'
                ? tBot - frac * (tBot - tTop)
                : PAD_T + frac * PLOT_H;
            return (
              <line
                key={`hy-${frac}`}
                x1={PAD_L}
                y1={y}
                x2={PAD_L + PLOT_W}
                y2={y}
                stroke={
                  frac === 0.5 || frac === 0 || frac === 1
                    ? 'rgba(255,255,255,0.16)'
                    : 'rgba(255,255,255,0.07)'
                }
                strokeWidth={1}
              />
            );
          })}

          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const x = PAD_L + frac * PLOT_W;
            const secLabel =
              viewMode === 'timing'
                ? `${Math.round(frac * 100)}%`
                : `${(frac * dur).toFixed(1)}s`;
            return (
              <g key={`vx-${frac}`}>
                <line
                  x1={x}
                  y1={PAD_T}
                  x2={x}
                  y2={PAD_T + PLOT_H}
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={SVG_H - 6}
                  textAnchor="middle"
                  fill="rgba(255,255,255,0.55)"
                  fontSize="8.5"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  {secLabel}
                </text>
              </g>
            );
          })}

          {/* Y Axis Labels */}
          {viewMode === 'timing' ? (
            <>
              <text
                x={PAD_L - 4}
                y={tTop + 3}
                textAnchor="end"
                fill="rgba(255,255,255,0.65)"
                fontSize="8.5"
                fontFamily="ui-monospace, monospace"
              >
                1.0
              </text>
              <text
                x={PAD_L - 4}
                y={(tTop + tBot) / 2 + 3}
                textAnchor="end"
                fill="rgba(255,255,255,0.5)"
                fontSize="8.5"
                fontFamily="ui-monospace, monospace"
              >
                0.5
              </text>
              <text
                x={PAD_L - 4}
                y={tBot + 3}
                textAnchor="end"
                fill="rgba(255,255,255,0.65)"
                fontSize="8.5"
                fontFamily="ui-monospace, monospace"
              >
                0.0
              </text>
            </>
          ) : (
            <>
              <text
                x={PAD_L - 4}
                y={PAD_T + 6}
                textAnchor="end"
                fill="rgba(255,255,255,0.65)"
                fontSize="8.5"
                fontFamily="ui-monospace, monospace"
              >
                {activeChannel === 'all'
                  ? '100%'
                  : `${activeMeta.max}${activeMeta.unit}`}
              </text>
              <text
                x={PAD_L - 4}
                y={PAD_T + PLOT_H / 2 + 3}
                textAnchor="end"
                fill="rgba(255,255,255,0.5)"
                fontSize="8.5"
                fontFamily="ui-monospace, monospace"
              >
                {activeChannel === 'all'
                  ? '50%'
                  : `${Math.round((activeMeta.min + activeMeta.max) / 2)}`}
              </text>
              <text
                x={PAD_L - 4}
                y={PAD_T + PLOT_H}
                textAnchor="end"
                fill="rgba(255,255,255,0.65)"
                fontSize="8.5"
                fontFamily="ui-monospace, monospace"
              >
                {activeChannel === 'all'
                  ? '0%'
                  : `${activeMeta.min}${activeMeta.unit}`}
              </text>
            </>
          )}

          {/* Plot Curves */}
          {viewMode === 'timing' ? (
            <>
              <line
                x1={PAD_L}
                y1={tBot}
                x2={PAD_L + PLOT_W}
                y2={tTop}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <path
                d={timingCurvePath}
                fill="none"
                stroke="#FF2E93"
                strokeWidth={2.4}
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              {curvesToRender.map((curve) => (
                <g key={curve.channel}>
                  {curve.secondaryD && (
                    <path
                      d={curve.secondaryD}
                      fill="none"
                      stroke={curve.meta.secondaryColor ?? '#F472B6'}
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                      opacity={0.85}
                    />
                  )}
                  <path
                    d={curve.primaryD}
                    fill="none"
                    stroke={curve.meta.color}
                    strokeWidth={activeChannel === 'all' ? 1.8 : 2.3}
                    strokeLinecap="round"
                  />
                </g>
              ))}
            </>
          )}

          {/* Bezier Tangent Control Handles (Active Segment) */}
          {handleCoords &&
            (viewMode === 'timing' ||
              activeEasing === 'bezier' ||
              activeSegment !== null) && (
              <g>
                <line
                  x1={handleCoords.ax}
                  y1={handleCoords.ay}
                  x2={handleCoords.p1x}
                  y2={handleCoords.p1y}
                  stroke="#FF2E93"
                  strokeWidth={1.2}
                  strokeDasharray="2.5 2.5"
                  opacity={0.85}
                />
                <line
                  x1={handleCoords.bx}
                  y1={handleCoords.by}
                  x2={handleCoords.p2x}
                  y2={handleCoords.p2y}
                  stroke="#DB2777"
                  strokeWidth={1.2}
                  strokeDasharray="2.5 2.5"
                  opacity={0.85}
                />
                <circle
                  cx={handleCoords.p1x}
                  cy={handleCoords.p1y}
                  r={5.5}
                  fill="#FFFFFF"
                  stroke="#FF2E93"
                  strokeWidth={2}
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => startBezierHandleDrag(e, 1)}
                />
                <circle
                  cx={handleCoords.p2x}
                  cy={handleCoords.p2y}
                  r={5.5}
                  fill="#09090D"
                  stroke="#FF2E93"
                  strokeWidth={2}
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => startBezierHandleDrag(e, 2)}
                />
              </g>
            )}

          {/* Keyframe Nodes in Curves View */}
          {viewMode === 'curves' &&
            (activeChannel === 'all' ? ALL_CHANNELS : [activeChannel]).map((ch) => {
              const meta = GRAPH_CHANNEL_META[ch];
              const kfs = sortedKfs.filter((k) => keyframeHasChannel(k, ch));
              return kfs.map((kf) => {
                const cx = timeToX(kf.timeOffset);
                const cy = valueToY(
                  getKeyframeChannelDisplayValue(kf, ch),
                  ch
                );
                const isSelected = activeKf?.id === kf.id;
                const isAtHead = Math.abs(kf.timeOffset - localOffset) <= 0.08;
                return (
                  <g
                    key={`node-${ch}-${kf.id}`}
                    transform={`translate(${cx}, ${cy})`}
                    onPointerDown={(e) => startNodeDrag(e, kf, ch)}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <circle r={9} fill="transparent" />
                    <polygon
                      points="0,-5 5,0 0,5 -5,0"
                      fill={isSelected || isAtHead ? '#FF2E93' : meta.color}
                      stroke="#FFFFFF"
                      strokeWidth={1.6}
                    />
                  </g>
                );
              });
            })}

          {/* Vertical Playhead Line (Curves View) */}
          {viewMode === 'curves' && (
            <g className="pointer-events-none">
              <line
                x1={playheadX}
                y1={PAD_T}
                x2={playheadX}
                y2={PAD_T + PLOT_H}
                stroke="#FF2E93"
                strokeWidth={1.4}
                opacity={0.95}
              />
              <polygon
                points={`${playheadX - 4},${PAD_T - 2} ${playheadX + 4},${PAD_T - 2} ${playheadX},${PAD_T + 4}`}
                fill="#FFFFFF"
              />
            </g>
          )}
        </svg>

        {sortedKfs.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="px-2.5 py-1 rounded-md bg-[#14141C]/95 border border-white/15 text-[10px] text-white/75">
              Tap + Key below to plot your first curve point
            </span>
          </div>
        )}
      </div>

      {/* Bottom Timing & Interpolation Curve Strip */}
      <div className="px-2.5 py-1.5 border-t border-white/12 bg-[#14141C] flex flex-wrap items-center justify-between gap-1.5">
        {/* Curve Presets */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
          {BEZIER_QUICK_PRESETS.map((preset) => {
            const isSel =
              activeEasing === preset.easing &&
              (preset.easing !== 'bezier' ||
                (Math.abs(activeBezier[0] - preset.bezier[0]) < 0.04 &&
                  Math.abs(activeBezier[1] - preset.bezier[1]) < 0.04));
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPresetCurve(preset.easing, preset.bezier)}
                className={`h-6 px-2 rounded-md border text-[10px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  isSel
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                    : 'bg-[#0D0D12] border-white/15 text-white/70 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Precision Timing Nudge & Key Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!prevKf}
            onClick={() =>
              prevKf && onScrub(clip.startTime + prevKf.timeOffset)
            }
            title="Previous keyframe"
            aria-label="Previous keyframe"
            className="w-6 h-6 rounded-md bg-[#0D0D12] border border-white/15 flex items-center justify-center text-white/75 hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={!nextKf}
            onClick={() =>
              nextKf && onScrub(clip.startTime + nextKf.timeOffset)
            }
            title="Next keyframe"
            aria-label="Next keyframe"
            className="w-6 h-6 rounded-md bg-[#0D0D12] border border-white/15 flex items-center justify-center text-white/75 hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <ChevronRight className="w-3 h-3" />
          </button>

          {activeKf && (
            <div className="flex items-center bg-[#0D0D12] border border-white/15 rounded-md h-6 px-1 gap-1">
              <button
                type="button"
                onClick={() => nudgeSelectedTiming(-0.05)}
                title="Nudge keyframe timing -0.05s"
                className="text-[10px] font-mono-tabular text-white/75 hover:text-white px-1 cursor-pointer"
              >
                -50ms
              </button>
              <span className="text-[10px] font-mono-tabular text-[#FF5CAA]">
                +{activeKf.timeOffset.toFixed(2)}s
              </span>
              <button
                type="button"
                onClick={() => nudgeSelectedTiming(0.05)}
                title="Nudge keyframe timing +0.05s"
                className="text-[10px] font-mono-tabular text-white/75 hover:text-white px-1 cursor-pointer"
              >
                +50ms
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              onToggleChannelKeyframe(
                clip.id,
                activeChannel === 'all' ? 'all' : activeChannel
              )
            }
            className={`h-6 px-2 rounded-md text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
              isPlayheadAtKf
                ? 'bg-[#FF2E93]/20 border border-[#FF2E93] text-[#FF85C0]'
                : 'voomcut-gradient text-white'
            }`}
          >
            {isPlayheadAtKf ? (
              <>
                <Trash2 className="w-2.5 h-2.5" />
                <span>Del Key</span>
              </>
            ) : (
              <>
                <Plus className="w-2.5 h-2.5" />
                <span>Key</span>
              </>
            )}
          </button>

          {activeEasing === 'bezier' && activeSegment && (
            <button
              type="button"
              onClick={() =>
                applyPresetCurve('ease-in-out', [0.42, 0, 0.58, 1])
              }
              title="Reset Bezier handles"
              aria-label="Reset Bezier handles"
              className="w-6 h-6 rounded-md bg-[#0D0D12] border border-white/15 flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

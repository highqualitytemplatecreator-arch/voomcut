import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  Check,
  Move,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export type ProfileCropMode = 'avatar' | 'cover';

interface ProfileImageCropModalProps {
  mode: ProfileCropMode;
  imageSrc: string;
  onCancel: () => void;
  onConfirm: (result: {blob: Blob; dataUrl: string}) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.1;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function ProfileImageCropModal({
  mode,
  imageSrc,
  onCancel,
  onConfirm,
}: ProfileImageCropModalProps) {
  const isAvatar = mode === 'avatar';
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const activePointersRef = useRef<Map<number, {x: number; y: number}>>(
    new Map()
  );
  const dragStartRef = useRef<{
    x: number;
    y: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const pinchStartRef = useRef<{dist: number; zoom: number} | null>(null);

  const [stageSize, setStageSize] = useState({w: 320, h: isAvatar ? 320 : 120});
  const [naturalSize, setNaturalSize] = useState<{w: number; h: number} | null>(
    null
  );
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({x: 0, y: 0});
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Desired crop frame dimensions inside the stage
  const frameSize = isAvatar
    ? (() => {
        const dim = Math.max(140, Math.min(stageSize.w - 32, stageSize.h - 32, 260));
        return {w: dim, h: dim};
      })()
    : (() => {
        const maxW = Math.max(220, stageSize.w - 24);
        // Match the wide hero banner (~3.2 : 1 ratio) on CreatorPublicProfileScreen
        const ratio = 3.15;
        const w = maxW;
        const h = Math.round(w / ratio);
        return {w, h};
      })();

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({w: rect.width, h: rect.height});
      }
    };
    measure();
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measure)
        : null;
    ro?.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // Compute the base "cover" scale so the image always fills the entire crop frame at zoom = 1
  const baseScale = naturalSize
    ? Math.max(frameSize.w / naturalSize.w, frameSize.h / naturalSize.h)
    : 1;

  const getClampedOffset = useCallback(
    (nextX: number, nextY: number, nextZoom: number) => {
      if (!naturalSize) return {x: 0, y: 0};
      const dispW = naturalSize.w * baseScale * nextZoom;
      const dispH = naturalSize.h * baseScale * nextZoom;
      const maxX = Math.max(0, (dispW - frameSize.w) / 2);
      const maxY = Math.max(0, (dispH - frameSize.h) / 2);
      return {
        x: clamp(nextX, -maxX, maxX),
        y: clamp(nextY, -maxY, maxY),
      };
    },
    [naturalSize, baseScale, frameSize.w, frameSize.h]
  );

  // Re-clamp offset whenever zoom or container dimensions change
  useEffect(() => {
    setOffset((prev) => getClampedOffset(prev.x, prev.y, zoom));
  }, [zoom, getClampedOffset]);

  const applyZoom = (nextZoom: number) => {
    const clamped = clamp(Number(nextZoom.toFixed(2)), MIN_ZOOM, MAX_ZOOM);
    setZoom(clamped);
    setOffset((prev) => getClampedOffset(prev.x, prev.y, clamped));
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({x: 0, y: 0});
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});

    if (activePointersRef.current.size === 1) {
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        offsetX: offset.x,
        offsetY: offset.y,
      };
      pinchStartRef.current = null;
      setIsDragging(true);
    } else if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = {dist: Math.max(1, dist), zoom};
      dragStartRef.current = null;
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId) || !naturalSize) return;
    activePointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const scaleFactor = dist / pinchStartRef.current.dist;
      applyZoom(pinchStartRef.current.zoom * scaleFactor);
      return;
    }

    if (activePointersRef.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      setOffset(
        getClampedOffset(
          dragStartRef.current.offsetX + dx,
          dragStartRef.current.offsetY + dy,
          zoom
        )
      );
    }
  };

  const handlePointerUpOrCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (activePointersRef.current.size === 1) {
      const remaining = Array.from(activePointersRef.current.values())[0];
      dragStartRef.current = {
        x: remaining.x,
        y: remaining.y,
        offsetX: offset.x,
        offsetY: offset.y,
      };
    } else if (activePointersRef.current.size === 0) {
      dragStartRef.current = null;
      setIsDragging(false);
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
    applyZoom(zoom + delta);
  };

  const handleApply = async () => {
    const imgEl = imgRef.current;
    if (!imgEl || !naturalSize) {
      setErrorMsg('Wait for the image to finish loading.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const outW = isAvatar ? 512 : 1280;
      const outH = isAvatar ? 512 : Math.round(1280 * (frameSize.h / frameSize.w));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setErrorMsg('Unable to prepare image crop.');
        return;
      }

      const scale = baseScale * zoom;
      const dispW = naturalSize.w * scale;
      const dispH = naturalSize.h * scale;

      // Top-left of displayed image relative to the crop frame's top-left
      const imgLeftInFrame = frameSize.w / 2 - dispW / 2 + offset.x;
      const imgTopInFrame = frameSize.h / 2 - dispH / 2 + offset.y;

      // Convert crop frame coordinates into natural source image pixels
      const srcX = clamp(-imgLeftInFrame / scale, 0, naturalSize.w);
      const srcY = clamp(-imgTopInFrame / scale, 0, naturalSize.h);
      const srcW = clamp(frameSize.w / scale, 1, naturalSize.w - srcX);
      const srcH = clamp(frameSize.h / scale, 1, naturalSize.h - srcY);

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outW, outH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(imgEl, srcX, srcY, srcW, srcH, 0, 0, outW, outH);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
      );
      if (!blob) {
        setErrorMsg('Could not export cropped photo. Try another image.');
        return;
      }

      onConfirm({blob, dataUrl});
    } catch {
      setErrorMsg(
        'This photo cannot be cropped here due to browser security rules. Please pick it directly from your device.'
      );
    } finally {
      setSaving(false);
    }
  };

  const renderedScale = baseScale * zoom;
  const renderedW = naturalSize ? naturalSize.w * renderedScale : 0;
  const renderedH = naturalSize ? naturalSize.h * renderedScale : 0;

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#111118]/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isAvatar ? 'Adjust profile picture' : 'Adjust cover photo'}
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)] flex flex-col max-h-[94dvh]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#FBCFE8] bg-[#FFF5FA] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-[#831843] leading-tight">
              {isAvatar ? 'Adjust Profile Picture' : 'Adjust Cover Photo'}
            </h2>
            <p className="text-[11px] text-[#9D174D] flex items-center gap-1 mt-0.5">
              <Move className="w-3 h-3 text-[#FF1E8A] shrink-0" />
              <span>Drag to reposition · Pinch or slide to zoom</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel crop"
            className="w-8 h-8 rounded-full bg-white border border-[#FBCFE8] flex items-center justify-center text-[#9D174D] hover:text-[#FF1E8A] hover:border-[#FF1E8A] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Crop Stage */}
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onWheel={handleWheel}
          className={`relative w-full ${
            isAvatar ? 'h-[300px] sm:h-[330px]' : 'h-[240px] sm:h-[270px]'
          } bg-[#18181F] overflow-hidden select-none touch-none flex items-center justify-center ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {/* Draggable / Zoomable Photo */}
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Crop preview"
            crossOrigin={imageSrc.startsWith('http') ? 'anonymous' : undefined}
            draggable={false}
            onLoad={(e) => {
              const target = e.currentTarget;
              setNaturalSize({
                w: target.naturalWidth || 1,
                h: target.naturalHeight || 1,
              });
              setZoom(1);
              setOffset({x: 0, y: 0});
              setErrorMsg(null);
            }}
            onError={() =>
              setErrorMsg(
                'Could not load this photo for cropping. Please select another image.'
              )
            }
            className="pointer-events-none max-w-none max-h-none absolute will-change-transform"
            style={
              naturalSize
                ? {
                    width: `${renderedW}px`,
                    height: `${renderedH}px`,
                    left: '50%',
                    top: '50%',
                    transform: `translate(-50%, -50%) translate3d(${offset.x}px, ${offset.y}px, 0)`,
                  }
                : {opacity: 0}
            }
          />

          {/* Dimmed Outside Mask with Crisp Crop Cutout */}
          <div
            aria-hidden="true"
            className={`pointer-events-none relative z-10 shrink-0 border-2 border-white shadow-[0_0_0_9999px_rgba(17,17,24,0.62)] ${
              isAvatar ? 'rounded-full aspect-square' : 'rounded-xl'
            }`}
            style={{
              width: `${frameSize.w}px`,
              height: `${frameSize.h}px`,
            }}
          >
            {/* Subtle Rule-of-Thirds Alignment Guides while dragging */}
            <div
              className={`absolute inset-0 transition-opacity duration-150 ${
                isDragging ? 'opacity-70' : 'opacity-25'
              } ${isAvatar ? 'rounded-full overflow-hidden' : 'rounded-xl overflow-hidden'}`}
            >
              <div className="absolute inset-y-0 left-1/3 w-px bg-white/60" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-white/60" />
              <div className="absolute inset-x-0 top-1/3 h-px bg-white/60" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-white/60" />
            </div>

            {/* Cover-only preview curve showing where the profile arch & avatar overlap */}
            {!isAvatar && (
              <>
                <svg
                  className="absolute bottom-0 inset-x-0 w-full h-7 pointer-events-none opacity-85"
                  viewBox="0 0 430 36"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M0 36 Q215 -14 430 36 Z"
                    fill="rgba(255,255,255,0.22)"
                  />
                  <path
                    d="M0 36 Q215 -14 430 36"
                    fill="none"
                    stroke="rgba(255,255,255,0.75)"
                    strokeWidth="2"
                    strokeDasharray="6 4"
                  />
                </svg>
                <div className="absolute left-1/2 -bottom-4 -translate-x-1/2 w-10 h-10 rounded-full border-2 border-white/80 bg-[#FF1E8A]/35 backdrop-blur-xs" />
              </>
            )}
          </div>

          {/* Live Zoom Badge */}
          <div className="absolute top-2.5 right-2.5 z-20 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-white font-mono-tabular text-[10.5px] font-bold pointer-events-none">
            {zoom.toFixed(1)}×
          </div>
        </div>

        {/* Zoom Controls & Actions */}
        <div className="p-4 space-y-3 bg-white shrink-0">
          {errorMsg && (
            <div className="rounded-xl bg-[#FFE4F1] border border-[#FF1E8A]/40 px-3 py-2 text-[11px] font-medium text-[#831843]">
              {errorMsg}
            </div>
          )}

          {/* Smooth Zoom Slider Row */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => applyZoom(zoom - 0.2)}
              disabled={zoom <= MIN_ZOOM}
              aria-label="Zoom out"
              className="w-8 h-8 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF1E8A] text-[#831843] disabled:opacity-40 flex items-center justify-center cursor-pointer shrink-0 touch-manipulation"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.05}
              value={zoom}
              onChange={(e) => applyZoom(parseFloat(e.target.value))}
              aria-label="Zoom level"
              className="flex-1 accent-[#FF1E8A] h-1.5 rounded-full cursor-pointer"
            />

            <button
              type="button"
              onClick={() => applyZoom(zoom + 0.2)}
              disabled={zoom >= MAX_ZOOM}
              aria-label="Zoom in"
              className="w-8 h-8 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF1E8A] text-[#831843] disabled:opacity-40 flex items-center justify-center cursor-pointer shrink-0 touch-manipulation"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset position and zoom"
              className="h-8 px-2.5 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF1E8A] text-[11px] font-semibold text-[#9D174D] flex items-center gap-1 cursor-pointer shrink-0 touch-manipulation"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          {!isAvatar && (
            <p className="text-[10.5px] text-[#9D174D] text-center">
              Keep key faces or text above the dashed arch where your avatar overlaps.
            </p>
          )}

          {/* Cancel / Apply Footer Buttons */}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="flex-1 h-10 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF1E8A] text-xs font-bold text-[#831843] cursor-pointer touch-manipulation"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleApply()}
              disabled={saving || !naturalSize}
              className="flex-1 h-10 rounded-full voomcut-gradient text-white text-xs font-bold shadow-[0_6px_16px_rgba(255,30,138,0.28)] hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>
                {saving
                  ? 'Applying...'
                  : isAvatar
                    ? 'Use Picture'
                    : 'Use Cover'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronLeft,
  Film,
  ImagePlus,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type {
  AspectRatio,
  CanvasFrameSettings,
  MediaAsset,
  TimelineClip,
} from '../types/editor';
import {
  type LoadedMediaEntry,
  renderFrameToCanvas,
} from '../utils/canvasRenderer';
import {
  quantizeFilmstripTime,
  requestFilmstripFrame,
  subscribeFilmstripMedia,
} from '../utils/filmstripCache';
import {
  formatShortTimecode,
  getCanvasDimensions,
  getProjectDuration,
} from '../utils/timecode';
import {UnifiedMediaPicker} from './UnifiedMediaPicker';

interface CoverPickerScreenProps {
  aspectRatio: AspectRatio;
  clips: TimelineClip[];
  mediaLibrary: MediaAsset[];
  initialPlayhead: number;
  currentCoverUrl?: string;
  canvasFrame?: CanvasFrameSettings;
  mediaCache: Map<string, LoadedMediaEntry>;
  onSaveCover: (dataUrl: string) => void;
  onClearCover?: () => void;
  onClose: () => void;
}

const TILE_WIDTH = 44;
const TILE_HEIGHT = 60;
const MIN_TILES = 10;

interface FilmstripTile {
  key: string;
  timeSec: number;
  thumbUrl?: string;
}

export function CoverPickerScreen({
  aspectRatio,
  clips,
  mediaLibrary,
  initialPlayhead,
  currentCoverUrl,
  canvasFrame,
  mediaCache,
  onSaveCover,
  onClearCover,
  onClose,
}: CoverPickerScreenProps) {
  const totalDuration = useMemo(
    () => Math.max(0.5, getProjectDuration(clips)),
    [clips]
  );

  const clampedInitial = Math.min(
    Math.max(0, initialPlayhead),
    Math.max(0, totalDuration - 0.05)
  );

  const [scrubTime, setScrubTime] = useState<number>(clampedInitial);
  const [customUploadUrl, setCustomUploadUrl] = useState<string | null>(null);
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [frameTick, setFrameTick] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stripScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  const visualClips = useMemo(
    () =>
      clips
        .filter((c) => c.track === 'main' && c.type !== 'audio')
        .sort((a, b) => a.startTime - b.startTime),
    [clips]
  );

  const assetMap = useMemo(() => {
    const map = new Map<string, MediaAsset>();
    mediaLibrary.forEach((m) => map.set(m.id, m));
    return map;
  }, [mediaLibrary]);

  // Subscribe to background video frame extractions so filmstrip tiles sharpen live
  useEffect(() => {
    const unsubs: (() => void)[] = [];
    const seen = new Set<string>();
    for (const c of visualClips) {
      if (c.mediaId && !seen.has(c.mediaId)) {
        seen.add(c.mediaId);
        unsubs.push(
          subscribeFilmstripMedia(c.mediaId, () => {
            setFrameTick((t) => t + 1);
          })
        );
      }
    }
    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [visualClips]);

  // Tile count scales smoothly with project duration
  const tileCount = useMemo(
    () => Math.min(48, Math.max(MIN_TILES, Math.round(totalDuration * 2.2))),
    [totalDuration]
  );
  const stripWidth = tileCount * TILE_WIDTH;

  const tiles = useMemo<FilmstripTile[]>(() => {
    const out: FilmstripTile[] = [];
    const secPerTile = totalDuration / tileCount;

    for (let i = 0; i < tileCount; i++) {
      const t = Math.min(totalDuration - 0.02, (i + 0.5) * secPerTile);
      const clip =
        visualClips.find((c) => t >= c.startTime && t < c.startTime + c.duration) ??
        visualClips[visualClips.length - 1];
      let thumbUrl: string | undefined;

      if (clip) {
        const asset = clip.mediaId ? assetMap.get(clip.mediaId) : undefined;
        const cachedEntry = clip.mediaId ? mediaCache.get(clip.mediaId) : undefined;

        if (clip.type === 'video' && clip.mediaId && cachedEntry?.url) {
          const speed = Math.max(0.1, clip.speed || 1);
          const sourceSec = (clip.sourceStart || 0) + (t - clip.startTime) * speed;
          const q = quantizeFilmstripTime(sourceSec, secPerTile);
          thumbUrl =
            requestFilmstripFrame(clip.mediaId, cachedEntry.url, q) ||
            asset?.thumbnailUrl ||
            asset?.presetUrl;
        } else {
          thumbUrl =
            asset?.thumbnailUrl ||
            asset?.presetUrl ||
            (clip.type === 'image' ? cachedEntry?.url : undefined);
        }
      }

      out.push({
        key: `tile-${i}-${frameTick >= 0 ? '' : ''}`,
        timeSec: t,
        thumbUrl,
      });
    }
    return out;
  }, [totalDuration, tileCount, visualClips, assetMap, mediaCache, frameTick]);

  // Align scroll position cleanly to initial playhead when opened
  useEffect(() => {
    const el = stripScrollRef.current;
    if (!el || stripWidth <= 0) return;
    const ratio = totalDuration > 0 ? clampedInitial / totalDuration : 0;
    el.scrollLeft = Math.max(0, Math.min(stripWidth, ratio * stripWidth));
  }, [clampedInitial, stripWidth, totalDuration]);

  // Render live canvas preview at scrubTime
  useEffect(() => {
    if (customUploadUrl) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const dims = getCanvasDimensions(aspectRatio, '720p');
    const maxEdge = 720;
    const scale = Math.min(1, maxEdge / Math.max(1, dims.width, dims.height));
    canvas.width = Math.max(64, Math.round(dims.width * scale));
    canvas.height = Math.max(64, Math.round(dims.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    try {
      renderFrameToCanvas(
        ctx,
        canvas.width,
        canvas.height,
        clips,
        scrubTime,
        mediaCache,
        {canvasFrame}
      );
    } catch {
      ctx.fillStyle = '#14141C';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }, [aspectRatio, canvasFrame, clips, customUploadUrl, mediaCache, scrubTime]);

  const handleStripScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = stripScrollRef.current;
      if (!el) return;
      const ratio = Math.min(1, Math.max(0, el.scrollLeft / Math.max(1, stripWidth)));
      const nextTime = Math.min(totalDuration - 0.02, ratio * totalDuration);
      setCustomUploadUrl(null);
      setScrubTime(Math.max(0, nextTime));
    });
  }, [stripWidth, totalDuration]);

  const jumpToTime = (timeSec: number) => {
    const el = stripScrollRef.current;
    const clamped = Math.min(Math.max(0, timeSec), Math.max(0, totalDuration - 0.02));
    setCustomUploadUrl(null);
    setScrubTime(clamped);
    if (el) {
      el.scrollTo({
        left: (clamped / Math.max(0.01, totalDuration)) * stripWidth,
        behavior: 'smooth',
      });
    }
  };

  const handlePickPhotoFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setErrorText(null);
    const reader = new FileReader();
    const dataUrl = await new Promise<string | null>((resolve) => {
      reader.onload = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
    if (!dataUrl) {
      setErrorText('Unable to load that photo. Please try another.');
      return;
    }
    setCustomUploadUrl(dataUrl);
  };

  const handleSave = () => {
    setErrorText(null);
    setIsSaving(true);
    try {
      if (customUploadUrl) {
        onSaveCover(customUploadUrl);
        onClose();
        return;
      }

      const dims = getCanvasDimensions(aspectRatio, '720p');
      const maxEdge = 720;
      const scale = Math.min(1, maxEdge / Math.max(1, dims.width, dims.height));
      const out = document.createElement('canvas');
      out.width = Math.max(64, Math.round(dims.width * scale));
      out.height = Math.max(64, Math.round(dims.height * scale));
      const ctx = out.getContext('2d');
      if (ctx) {
        renderFrameToCanvas(
          ctx,
          out.width,
          out.height,
          clips,
          scrubTime,
          mediaCache,
          {canvasFrame}
        );
        const captured = out.toDataURL('image/jpeg', 0.88);
        onSaveCover(captured);
        onClose();
        return;
      }
      if (currentCoverUrl) {
        onSaveCover(currentCoverUrl);
        onClose();
      }
    } catch {
      setErrorText('Unable to capture cover frame. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#0B0B0F] text-white flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
      role="dialog"
      aria-modal="true"
      aria-label="Edit cover"
    >
      {/* Top Bar */}
      <header className="h-12 px-3 sm:px-5 border-b border-white/10 bg-[#0B0B0F]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to timeline"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white/80 hover:text-white hover:bg-[#14141C] cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <h2 className="text-sm font-semibold text-white">Cover</h2>

        <button
          type="button"
          disabled={isSaving}
          onClick={handleSave}
          className="h-8 px-4 rounded-xl bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md shadow-[#FF2E93]/25 cursor-pointer disabled:opacity-50 shrink-0"
        >
          {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
          <span>Save</span>
        </button>
      </header>

      {/* Center: Live Frame Preview matching Project Aspect Ratio */}
      <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-5 py-5 overflow-hidden">
        <div
          className="relative rounded-2xl overflow-hidden bg-[#14141C] border border-white/15 shadow-2xl max-h-[54dvh] max-w-full flex items-center justify-center"
          style={{aspectRatio: aspectRatio.replace(':', '/')}}
        >
          {customUploadUrl ? (
            <img
              src={customUploadUrl}
              alt="Custom cover preview"
              className="w-full h-full object-cover block"
            />
          ) : clips.length === 0 ? (
            <div className="w-52 h-72 flex flex-col items-center justify-center gap-2 text-white/60">
              <Film className="w-8 h-8 text-[#FF2E93]" />
              <span className="text-xs">No clips on timeline</span>
            </div>
          ) : (
            <canvas
              ref={previewCanvasRef}
              className="w-full h-full object-contain block"
            />
          )}
        </div>

        <div className="mt-3 flex items-center gap-2 text-[11px] font-mono-tabular text-white/65">
          {customUploadUrl ? (
            <span className="px-2.5 py-0.5 rounded-full bg-[#14141C] border border-[#FF2E93]/40 text-[#FF85C0]">
              Custom photo selected
            </span>
          ) : (
            <span className="px-2.5 py-0.5 rounded-full bg-[#14141C] border border-white/10">
              {formatShortTimecode(scrubTime)} / {formatShortTimecode(totalDuration)}
            </span>
          )}
        </div>

        {errorText && (
          <p className="mt-2 text-xs text-[#FF85C0] bg-[#14141C] border border-[#FF2E93]/50 rounded-xl px-3 py-1.5">
            {errorText}
          </p>
        )}
      </main>

      {/* Bottom Interactive Filmstrip Scrubber + Gallery Upload */}
      <footer className="border-t border-white/10 bg-[#14141C]/95 px-3 sm:px-5 pt-3.5 pb-4 space-y-3.5 shrink-0">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-white/60 px-1">
            <span>Drag filmstrip to pick frame</span>
            <span className="font-mono-tabular text-[#FF85C0]">{aspectRatio}</span>
          </div>

          <div className="relative h-[68px] w-full overflow-hidden rounded-xl bg-[#0B0B0F] border border-white/10">
            {/* Fixed center selector frame */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center"
              style={{width: TILE_WIDTH + 4}}
            >
              <div className="w-full h-full rounded-lg border-2 border-[#FF6B00] ring-1 ring-[#FF2E93] shadow-[0_0_16px_rgba(255,46,147,0.45)]" />
              <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[2px] bg-white shadow" />
            </div>

            {/* Smooth scrollable horizontal filmstrip */}
            <div
              ref={stripScrollRef}
              onScroll={handleStripScroll}
              className="h-full overflow-x-auto overflow-y-hidden no-scrollbar flex items-center touch-pan-x"
              style={{WebkitOverflowScrolling: 'touch'}}
            >
              <div className="shrink-0" style={{width: 'calc(50% - 2px)'}} />
              <div
                className="flex items-center shrink-0 overflow-hidden rounded-lg"
                style={{width: stripWidth, height: TILE_HEIGHT}}
              >
                {tiles.map((tile) => (
                  <button
                    key={tile.key}
                    type="button"
                    onClick={() => jumpToTime(tile.timeSec)}
                    aria-label={`Select frame at ${formatShortTimecode(tile.timeSec)}`}
                    className="h-full shrink-0 bg-[#14141C] border-r border-white/5 overflow-hidden cursor-pointer relative"
                    style={{width: TILE_WIDTH}}
                  >
                    {tile.thumbUrl ? (
                      <img
                        src={tile.thumbUrl}
                        alt=""
                        draggable={false}
                        className="w-full h-full object-cover pointer-events-none select-none"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#1A1A26] to-[#14141C]" />
                    )}
                  </button>
                ))}
              </div>
              <div className="shrink-0" style={{width: 'calc(50% - 2px)'}} />
            </div>
          </div>
        </div>

        {/* Upload from Phone + Reset Row */}
        <div className="max-w-md mx-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPhotoPicker(true)}
            className="flex-1 h-10 rounded-xl bg-[#0B0B0F] border border-[#FF2E93]/45 hover:border-[#FF6B00] text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
          >
            <ImagePlus className="w-4 h-4 text-[#FF6B00]" />
            <span>Select from gallery</span>
          </button>

          {(customUploadUrl || onClearCover) && (
            <button
              type="button"
              onClick={() => {
                if (customUploadUrl) {
                  setCustomUploadUrl(null);
                } else {
                  onClearCover?.();
                  onClose();
                }
              }}
              className="h-10 px-4 rounded-xl bg-[#0B0B0F] border border-white/15 hover:border-white/35 text-xs font-medium text-white/75 hover:text-white flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </footer>

      {showPhotoPicker && (
        <UnifiedMediaPicker
          title="Select Cover Photo"
          multiple={false}
          allowedKinds="photo"
          confirmLabel="Use Photo"
          includeAllProjectsMedia={false}
          showStockLibrary
          seedAssets={mediaLibrary}
          onConfirmFiles={handlePickPhotoFiles}
          onClose={() => setShowPhotoPicker(false)}
        />
      )}
    </div>
  );
}

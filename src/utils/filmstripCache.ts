// Lightweight LRU offscreen video frame extractor for timeline filmstrips.
// Decodes sequential timestamps on demand for visible tiles only so scrolling
// and zooming stay smooth at 60fps on both mobile and desktop.

const MAX_CACHE_ENTRIES = 320;
const MAX_QUEUE_SIZE = 48;
const THUMB_WIDTH = 96;
const THUMB_HEIGHT = 54;

interface FrameJob {
  key: string;
  mediaId: string;
  url: string;
  timeSec: number;
}

const frameCache = new Map<string, string>();
const failedUrls = new Set<string>();
const pendingKeys = new Set<string>();
const jobQueue: FrameJob[] = [];
const listeners = new Map<string, Set<() => void>>();
const notifyTimers = new Map<string, number>();

let workerRunning = false;
let extractionPaused = false;
let sharedVideo: HTMLVideoElement | null = null;
let sharedVideoUrl = '';
let sharedCanvas: HTMLCanvasElement | null = null;
let sharedCtx: CanvasRenderingContext2D | null = null;

export function makeFilmstripKey(mediaId: string, timeSec: number): string {
  return `${mediaId}@${timeSec.toFixed(2)}`;
}

export function quantizeFilmstripTime(
  rawSourceTime: number,
  secPerTile: number
): number {
  const step =
    secPerTile < 0.35
      ? 0.25
      : secPerTile < 0.85
        ? 0.5
        : secPerTile < 2.2
          ? 1
          : 2;
  return Math.max(0, Math.round(rawSourceTime / step) * step);
}

export function getCachedFilmstripFrame(
  mediaId: string,
  quantizedSec: number
): string | undefined {
  const key = makeFilmstripKey(mediaId, quantizedSec);
  const hit = frameCache.get(key);
  if (hit) {
    // Refresh LRU order
    frameCache.delete(key);
    frameCache.set(key, hit);
  }
  return hit;
}

export function subscribeFilmstripMedia(
  mediaId: string,
  listener: () => void
): () => void {
  let set = listeners.get(mediaId);
  if (!set) {
    set = new Set();
    listeners.set(mediaId, set);
  }
  set.add(listener);
  return () => {
    const current = listeners.get(mediaId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      listeners.delete(mediaId);
    }
  };
}

export function setFilmstripExtractionPaused(paused: boolean): void {
  extractionPaused = paused;
  if (!paused && jobQueue.length > 0 && !workerRunning) {
    void processNextJob();
  }
}

export function requestFilmstripFrame(
  mediaId: string,
  url: string,
  quantizedSec: number
): string | undefined {
  if (!mediaId || !url || failedUrls.has(url)) return undefined;
  const cached = getCachedFilmstripFrame(mediaId, quantizedSec);
  if (cached) return cached;

  const key = makeFilmstripKey(mediaId, quantizedSec);
  if (pendingKeys.has(key)) return undefined;

  pendingKeys.add(key);
  // Push most recently visible tile first (LIFO friendly via push/pop)
  jobQueue.push({key, mediaId, url, timeSec: quantizedSec});

  if (jobQueue.length > MAX_QUEUE_SIZE) {
    const dropped = jobQueue.shift();
    if (dropped) pendingKeys.delete(dropped.key);
  }

  if (!workerRunning && !extractionPaused) {
    void processNextJob();
  }
  return undefined;
}

function scheduleMediaNotify(mediaId: string) {
  if (notifyTimers.has(mediaId)) return;
  const timer = window.setTimeout(() => {
    notifyTimers.delete(mediaId);
    const subs = listeners.get(mediaId);
    if (!subs) return;
    subs.forEach((cb) => cb());
  }, 45);
  notifyTimers.set(mediaId, timer);
}

function storeCachedFrame(key: string, dataUrl: string) {
  if (frameCache.has(key)) {
    frameCache.delete(key);
  } else if (frameCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = frameCache.keys().next().value;
    if (oldestKey) frameCache.delete(oldestKey);
  }
  frameCache.set(key, dataUrl);
}

function ensureDecoderElements(): {
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
} {
  if (!sharedVideo) {
    sharedVideo = document.createElement('video');
    sharedVideo.muted = true;
    sharedVideo.playsInline = true;
    sharedVideo.preload = 'auto';
  }
  if (!sharedCanvas) {
    sharedCanvas = document.createElement('canvas');
    sharedCanvas.width = THUMB_WIDTH;
    sharedCanvas.height = THUMB_HEIGHT;
    sharedCtx = sharedCanvas.getContext('2d', {willReadFrequently: false});
  }
  return {video: sharedVideo, canvas: sharedCanvas, ctx: sharedCtx};
}

function waitForMetadata(video: HTMLVideoElement, url: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (sharedVideoUrl === url && video.readyState >= 1) {
      resolve(true);
      return;
    }

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener('loadedmetadata', onReady);
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onError);
      resolve(ok);
    };

    const onReady = () => finish(true);
    const onError = () => finish(false);

    const timer = window.setTimeout(() => finish(false), 4000);

    video.addEventListener('loadedmetadata', onReady);
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('error', onError);

    sharedVideoUrl = url;
    if (!url.startsWith('blob:') && !url.startsWith('data:')) {
      video.crossOrigin = 'anonymous';
    } else {
      video.removeAttribute('crossorigin');
    }
    video.src = url;
    video.load();
  });
}

function seekVideoFrame(
  video: HTMLVideoElement,
  targetTime: number
): Promise<boolean> {
  return new Promise((resolve) => {
    const maxT =
      Number.isFinite(video.duration) && video.duration > 0.1
        ? Math.max(0, video.duration - 0.05)
        : targetTime;
    const clamped = Math.max(0, Math.min(maxT, targetTime));

    if (Math.abs(video.currentTime - clamped) < 0.04 && video.readyState >= 2) {
      resolve(true);
      return;
    }

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      resolve(ok);
    };

    const onSeeked = () => finish(true);
    const onError = () => finish(false);
    const timer = window.setTimeout(() => finish(false), 1800);

    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onError);
    try {
      video.currentTime = clamped;
    } catch {
      finish(false);
    }
  });
}

async function processNextJob(): Promise<void> {
  if (workerRunning || extractionPaused) return;
  workerRunning = true;

  try {
    const {video, canvas, ctx} = ensureDecoderElements();

    while (jobQueue.length > 0 && !extractionPaused) {
      // Take most recently requested visible frame first
      const job = jobQueue.pop();
      if (!job) break;
      pendingKeys.delete(job.key);

      if (frameCache.has(job.key) || failedUrls.has(job.url) || !ctx) {
        continue;
      }

      const loaded = await waitForMetadata(video, job.url);
      if (!loaded) {
        failedUrls.add(job.url);
        continue;
      }

      const seeked = await seekVideoFrame(video, job.timeSec);
      if (!seeked || video.videoWidth <= 0 || video.videoHeight <= 0) {
        continue;
      }

      try {
        // Cover-crop onto tiny 96x54 canvas matching timeline tile aspect
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const targetRatio = THUMB_WIDTH / THUMB_HEIGHT;
        const srcRatio = vw / vh;
        let sx = 0;
        let sy = 0;
        let sw = vw;
        let sh = vh;
        if (srcRatio > targetRatio) {
          sw = vh * targetRatio;
          sx = (vw - sw) / 2;
        } else {
          sh = vw / targetRatio;
          sy = (vh - sh) / 2;
        }
        ctx.drawImage(video, sx, sy, sw, sh, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.56);
        storeCachedFrame(job.key, dataUrl);
        scheduleMediaNotify(job.mediaId);
      } catch {
        // SecurityError from tainted cross-origin stream or draw error
        failedUrls.add(job.url);
      }

      // Yield briefly to keep main thread responsive
      await new Promise<void>((r) => window.setTimeout(r, 12));
    }
  } finally {
    workerRunning = false;
    if (jobQueue.length > 0 && !extractionPaused) {
      void processNextJob();
    }
  }
}

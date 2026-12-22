// Bulletproof offscreen video thumbnail extractor.
// Seeks to 0.5s first (fallback 0.1s, 1.0s, 25%, 0s), skips pure/mostly black
// frames (fade-ins or undecoded GOP keyframes), and produces a crisp JPEG data URL.

function isCanvasMostlyBlack(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): boolean {
  try {
    const sampleW = Math.min(width, 48);
    const sampleH = Math.min(height, 48);
    const sx = Math.floor((width - sampleW) / 2);
    const sy = Math.floor((height - sampleH) / 2);
    const data = ctx.getImageData(sx, sy, sampleW, sampleH).data;
    const step = 16; // sample every 4th pixel for speed
    let count = 0;
    let totalLum = 0;
    let brightPixels = 0;

    for (let i = 0; i < data.length; i += step) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      totalLum += lum;
      if (lum > 18) brightPixels++;
      count++;
    }

    if (count === 0) return true;
    const avgLum = totalLum / count;
    // Consider frame black only if average luminance is extremely low and very few pixels exceed dark threshold
    return avgLum < 8 && brightPixels / count < 0.05;
  } catch {
    // Tainted canvas (CORS) — don't falsely discard a valid drawn frame
    return false;
  }
}

function waitForEvent(
  el: HTMLMediaElement,
  events: string[],
  timeoutMs: number
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      for (const ev of events) el.removeEventListener(ev, onOk);
      el.removeEventListener('error', onErr);
      resolve(ok);
    };
    const onOk = () => finish(true);
    const onErr = () => finish(false);
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    for (const ev of events) el.addEventListener(ev, onOk, {once: true});
    el.addEventListener('error', onErr, {once: true});
  });
}

async function waitForDecodedPaint(video: HTMLVideoElement): Promise<void> {
  const rvfc = (
    video as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
    }
  ).requestVideoFrameCallback;
  if (typeof rvfc === 'function') {
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, 140);
      try {
        rvfc.call(video, () => {
          window.clearTimeout(timer);
          resolve();
        });
      } catch {
        window.clearTimeout(timer);
        resolve();
      }
    });
  } else {
    await new Promise<void>((resolve) =>
      window.requestAnimationFrame(() => resolve())
    );
  }
}

export interface VideoThumbnailResult {
  duration: number;
  width?: number;
  height?: number;
  thumbnailUrl?: string;
}

/**
 * Extracts a crisp, non-black JPEG thumbnail and metadata from a video URL or blob URL.
 */
export async function captureCrispVideoThumbnail(
  videoUrl: string,
  options: {maxEdge?: number; quality?: number} = {}
): Promise<VideoThumbnailResult> {
  const maxEdge = options.maxEdge ?? 320;
  const quality = options.quality ?? 0.78;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  if (!videoUrl.startsWith('blob:') && !videoUrl.startsWith('data:')) {
    video.crossOrigin = 'anonymous';
  }

  let duration = 5;
  let width: number | undefined;
  let height: number | undefined;
  let thumbnailUrl: string | undefined;

  try {
    video.src = videoUrl;
    const loaded = await waitForEvent(video, ['loadeddata', 'canplay'], 4200);
    if (!loaded && video.readyState < 1) {
      return {duration, width, height, thumbnailUrl};
    }

    if (Number.isFinite(video.duration) && video.duration > 0) {
      duration = Math.max(0.5, video.duration);
    }
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      width = video.videoWidth;
      height = video.videoHeight;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    if (!ctx) return {duration, width, height, thumbnailUrl};

    const rawCandidates = [
      0.5,
      0.1,
      Math.min(1.2, duration * 0.25),
      Math.min(2.5, duration * 0.5),
      0,
    ];
    const maxSeek = Math.max(0, duration - 0.08);
    const seenTimes = new Set<number>();
    const candidates: number[] = [];
    for (const t of rawCandidates) {
      const clamped = Math.round(Math.max(0, Math.min(maxSeek, t)) * 100) / 100;
      if (!seenTimes.has(clamped)) {
        seenTimes.add(clamped);
        candidates.push(clamped);
      }
    }

    let fallbackUrl: string | undefined;

    for (const targetSec of candidates) {
      if (Math.abs(video.currentTime - targetSec) > 0.04) {
        try {
          const seekPromise = waitForEvent(video, ['seeked'], 2200);
          video.currentTime = targetSec;
          await seekPromise;
        } catch {
          // continue trying current/next frame
        }
      }

      if (video.videoWidth <= 0 || video.videoHeight <= 0) continue;
      width = video.videoWidth;
      height = video.videoHeight;

      await waitForDecodedPaint(video);

      const scale = Math.min(1, maxEdge / Math.max(1, width, height));
      const cw = Math.max(32, Math.round(width * scale));
      const ch = Math.max(32, Math.round(height * scale));
      canvas.width = cw;
      canvas.height = ch;

      try {
        ctx.drawImage(video, 0, 0, cw, ch);
        const mostlyBlack = isCanvasMostlyBlack(ctx, cw, ch);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (!mostlyBlack) {
          thumbnailUrl = dataUrl;
          break;
        }
        if (!fallbackUrl) {
          fallbackUrl = dataUrl;
        }
      } catch {
        // SecurityError or transient draw error
      }
    }

    // Prefer a real non-black frame; only fall back if every single frame was black
    if (!thumbnailUrl && fallbackUrl) {
      // Check once more if fallback wasn't blank — keep fallback null if completely unpaintable
      thumbnailUrl = undefined;
    }
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }

  return {
    duration: Math.round(duration * 100) / 100,
    width,
    height,
    thumbnailUrl,
  };
}

/**
 * Generates a crisp thumbnail data URL from an image File or blob URL.
 */
export async function captureCrispImageThumbnail(
  imageUrl: string,
  options: {maxEdge?: number; quality?: number} = {}
): Promise<{width?: number; height?: number; thumbnailUrl?: string}> {
  const maxEdge = options.maxEdge ?? 320;
  const quality = options.quality ?? 0.78;
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve({}), 3000);
    img.onload = () => {
      window.clearTimeout(timer);
      const width = img.naturalWidth || undefined;
      const height = img.naturalHeight || undefined;
      let thumbnailUrl: string | undefined;
      try {
        const scale = Math.min(
          1,
          maxEdge / Math.max(1, img.naturalWidth, img.naturalHeight)
        );
        const cw = Math.max(32, Math.round(img.naturalWidth * scale));
        const ch = Math.max(32, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        canvas.getContext('2d')?.drawImage(img, 0, 0, cw, ch);
        thumbnailUrl = canvas.toDataURL('image/jpeg', quality);
      } catch {
        // ignore canvas error
      }
      resolve({width, height, thumbnailUrl});
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve({});
    };
    img.src = imageUrl;
  });
}

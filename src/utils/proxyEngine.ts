import {ArrayBufferTarget, Muxer} from 'mp4-muxer';
import type {MediaAsset, TimelineClip} from '../types/editor';
import type {LoadedMediaEntry} from './canvasRenderer';
import {getMediaBlob} from './db';

export function shouldGenerateImageProxy(
  width: number,
  height: number,
  fileSizeBytes?: number
): boolean {
  return Math.max(width, height) > 1280 || (fileSizeBytes ?? 0) > 1_500_000;
}

export function shouldGenerateVideoProxy(
  width: number,
  height: number,
  fileSizeBytes?: number,
  duration?: number
): boolean {
  const isHeavy =
    Math.max(width, height) > 960 || (fileSizeBytes ?? 0) > 10_000_000;
  return isHeavy && (duration ?? 0) > 0 && (duration ?? 0) <= 60;
}

export async function createImageProxyBlob(
  img: HTMLImageElement,
  maxDim = 960
): Promise<Blob | null> {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (srcW <= 0 || srcH <= 0) return null;

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(2, Math.round(srcW * scale));
  const h = Math.max(2, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.82);
  });
}

async function pickProxyVideoCodec(
  width: number,
  height: number,
  fps: number
): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  const candidates = ['avc1.42001e', 'avc1.42E01E', 'avc1.4d001f'];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: 900_000,
        framerate: fps,
      });
      if (support.supported) return codec;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

/**
 * Generates a lightweight <=640px H.264 MP4 proxy video in the background using WebCodecs
 * so timeline scrubbing & preview playback avoid heavy 1080p/4K decoder stalls.
 */
export async function createVideoProxyBlob(
  sourceUrl: string,
  srcW: number,
  srcH: number,
  duration: number,
  maxDim = 640
): Promise<Blob | null> {
  if (
    typeof VideoEncoder === 'undefined' ||
    typeof VideoFrame === 'undefined' ||
    srcW <= 0 ||
    srcH <= 0 ||
    duration <= 0
  ) {
    return null;
  }

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  // H.264 requires even dimensions
  const width = Math.max(16, Math.floor((srcW * scale) / 2) * 2);
  const height = Math.max(16, Math.floor((srcH * scale) / 2) * 2);
  const fps = 15;
  const codec = await pickProxyVideoCodec(width, height, fps);
  if (!codec) return null;

  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = sourceUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('timeout')), 6000);
      video.onloadeddata = () => {
        clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timeout);
        reject(new Error('load failed'));
      };
    });

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width,
        height,
      },
      fastStart: 'in-memory',
    });

    let encoderErrored = false;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
      },
      error: () => {
        encoderErrored = true;
      },
    });

    encoder.configure({
      codec,
      width,
      height,
      bitrate: 850_000,
      framerate: fps,
    });

    const safeDur = Math.min(duration, video.duration || duration);
    const totalFrames = Math.max(1, Math.floor(safeDur * fps));

    for (let i = 0; i < totalFrames; i++) {
      if (encoderErrored) break;
      const t = Math.min(safeDur - 0.01, i / fps);
      if (Math.abs(video.currentTime - t) > 0.02) {
        await new Promise<void>((resolve) => {
          const onSeek = () => {
            video.removeEventListener('seeked', onSeek);
            resolve();
          };
          video.addEventListener('seeked', onSeek);
          video.currentTime = t;
          setTimeout(() => {
            video.removeEventListener('seeked', onSeek);
            resolve();
          }, 180);
        });
      }

      ctx.drawImage(video, 0, 0, width, height);
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((i / fps) * 1_000_000),
        duration: Math.round((1 / fps) * 1_000_000),
      });
      encoder.encode(frame, {keyFrame: i % 30 === 0});
      frame.close();

      // Yield periodically so editor interaction stays silky smooth
      if (i % 4 === 0) {
        await new Promise<void>((r) => setTimeout(r, 0));
      }
    }

    if (encoderErrored) {
      try {
        encoder.close();
      } catch {
        // Ignore
      }
      return null;
    }

    await encoder.flush();
    encoder.close();
    muxer.finalize();

    return new Blob([target.buffer], {type: 'video/mp4'});
  } catch {
    return null;
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
}

export function preloadUpcomingTimelineClips(
  clips: TimelineClip[],
  currentTime: number,
  previewCache: Map<string, LoadedMediaEntry>,
  lookaheadSec = 4
): void {
  const windowEnd = currentTime + Math.max(0.5, lookaheadSec);
  for (const clip of clips) {
    if (clip.type !== 'video' || !clip.mediaId) continue;
    const clipEnd = clip.startTime + clip.duration;
    if (clipEnd < currentTime - 0.1 || clip.startTime > windowEnd) continue;
    const entry = previewCache.get(clip.mediaId);
    if (!entry) continue;
    const targetVideo = entry.proxyVideo ?? entry.video;
    if (targetVideo) {
      if (targetVideo.preload !== 'auto') {
        targetVideo.preload = 'auto';
      }
      if (targetVideo.readyState === 0 && targetVideo.networkState === 0) {
        try {
          targetVideo.load();
        } catch {
          // Ignore browsers blocking pre-load
        }
      }
    }
  }
}

export async function resolveFullResolutionMediaCache(
  mediaLibrary: MediaAsset[],
  previewCache: Map<string, LoadedMediaEntry>
): Promise<{
  exportCache: Map<string, LoadedMediaEntry>;
  cleanup: () => void;
}> {
  const exportCache = new Map<string, LoadedMediaEntry>();
  const tempUrls: string[] = [];
  const tempElements: HTMLVideoElement[] = [];

  for (const asset of mediaLibrary) {
    const existing = previewCache.get(asset.id);
    if (existing && (asset.kind === 'audio' || (!existing.usingProxy && (existing.image || existing.video)))) {
      exportCache.set(asset.id, existing);
      continue;
    }

    let url = existing?.url || asset.presetUrl || '';
    let isTempUrl = false;
    if (!url) {
      const fullBlob = await getMediaBlob(asset.id);
      if (fullBlob) {
        url = URL.createObjectURL(fullBlob);
        tempUrls.push(url);
        isTempUrl = true;
      }
    }

    if (!url) {
      if (existing) exportCache.set(asset.id, existing);
      continue;
    }

    const nextEntry: LoadedMediaEntry = {
      asset,
      url,
      isObjectUrl: isTempUrl || Boolean(existing?.isObjectUrl),
      audio: existing?.audio,
    };

    if (asset.kind === 'image') {
      if (existing?.image && existing.image.naturalWidth > 0) {
        nextEntry.image = existing.image;
      } else {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve) => {
          img.onload = () => {
            nextEntry.image = img;
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        });
      }
    } else if (asset.kind === 'video') {
      if (existing?.video && existing.video.readyState >= 2) {
        nextEntry.video = existing.video;
      } else {
        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.preload = 'auto';
        video.playsInline = true;
        video.src = url;
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 4000);
          video.onloadeddata = () => {
            clearTimeout(timer);
            nextEntry.video = video;
            resolve();
          };
          video.onerror = () => {
            clearTimeout(timer);
            resolve();
          };
        });
        tempElements.push(video);
      }
    }

    exportCache.set(asset.id, nextEntry);
  }

  return {
    exportCache,
    cleanup: () => {
      for (const v of tempElements) {
        v.pause();
        v.removeAttribute('src');
        v.load();
      }
      for (const u of tempUrls) {
        URL.revokeObjectURL(u);
      }
    },
  };
}

import type {ClipKeyframe, TimelineClip} from '../types/editor';
import {generateId} from './timecode';

function seekVideoSafe(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(video.duration || timeSec, timeSec));
    if (Math.abs(video.currentTime - clamped) < 0.02) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      video.removeEventListener('seeked', onSeek);
      resolve();
    }, 240);
    const onSeek = () => {
      clearTimeout(timer);
      video.removeEventListener('seeked', onSeek);
      resolve();
    };
    video.addEventListener('seeked', onSeek);
    video.currentTime = clamped;
  });
}

function sampleLumaGrid(
  source: HTMLVideoElement | HTMLImageElement,
  w: number,
  h: number,
  workCanvas: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D
): Float32Array {
  const luma = new Float32Array(w * h);
  try {
    workCtx.clearRect(0, 0, w, h);
    workCtx.drawImage(source, 0, 0, w, h);
    const data = workCtx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < luma.length; i++) {
      const off = i * 4;
      luma[i] = data[off] * 0.299 + data[off + 1] * 0.587 + data[off + 2] * 0.114;
    }
  } catch {
    // Graceful neutral luma grid if CORS-tainted media blocks pixel reads
  }
  return luma;
}

/**
 * Tracks visual subject movement across the overlapping video clip via 2D SAD block matching
 * and converts tracked offsets into smooth ClipKeyframe[] coordinates for text, sticker, or PIP layers.
 */
export async function trackMotionAcrossClip(
  videoEl: HTMLVideoElement | null,
  imageEl: HTMLImageElement | null,
  targetClip: TimelineClip,
  sourceClip: TimelineClip,
  startPointPct?: {x: number; y: number},
  sampleCount = 8
): Promise<ClipKeyframe[]> {
  const baseX = startPointPct?.x ?? targetClip.transform.x;
  const baseY = startPointPct?.y ?? targetClip.transform.y;
  const overlapStart = Math.max(targetClip.startTime, sourceClip.startTime);
  const overlapEnd = Math.min(
    targetClip.startTime + targetClip.duration,
    sourceClip.startTime + sourceClip.duration
  );
  const trackSpan = Math.max(0.2, overlapEnd - overlapStart);
  const steps = Math.max(4, Math.min(12, sampleCount));

  // If no playable video element is available (e.g., static image backdrop), generate gentle lock-on curve
  if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth <= 0) {
    const keyframes: ClipKeyframe[] = [];
    for (let i = 0; i < steps; i++) {
      const ratio = i / Math.max(1, steps - 1);
      const timelineT = overlapStart + ratio * trackSpan;
      const offset = Math.max(
        0,
        Math.min(targetClip.duration, timelineT - targetClip.startTime)
      );
      keyframes.push({
        id: generateId('kf'),
        timeOffset: Math.round(offset * 100) / 100,
        scale: targetClip.transform.scale,
        x: Math.round(baseX * 100) / 100,
        y: Math.round(baseY * 100) / 100,
        opacity: targetClip.transform.opacity,
        rotation: targetClip.transform.rotation,
        easing: 'ease-in-out',
      });
    }
    if (imageEl) {
      // Reference unused param cleanly when image-only
      void imageEl.complete;
    }
    return keyframes;
  }

  const w = 160;
  const h = Math.max(90, Math.round((videoEl.videoHeight / Math.max(1, videoEl.videoWidth)) * w));
  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const workCtx = workCanvas.getContext('2d', {willReadFrequently: true});
  if (!workCtx) {
    return [];
  }

  const savedTime = videoEl.currentTime;
  const wasPlaying = !videoEl.paused;
  if (wasPlaying) videoEl.pause();

  const patchRadius = 11;
  const searchRadius = 16;

  // Map % position (-50..50 around center) into pixel coordinates inside work grid
  let curPx = Math.max(
    patchRadius + 2,
    Math.min(w - patchRadius - 3, Math.round(((baseX + 50) / 100) * w))
  );
  let curPy = Math.max(
    patchRadius + 2,
    Math.min(h - patchRadius - 3, Math.round(((baseY + 50) / 100) * h))
  );

  let prevLuma: Float32Array | null = null;
  const keyframes: ClipKeyframe[] = [];

  try {
    for (let i = 0; i < steps; i++) {
      const ratio = i / Math.max(1, steps - 1);
      const timelineT = overlapStart + ratio * trackSpan;
      const srcLocal = Math.max(0, timelineT - sourceClip.startTime);
      const srcTime = Math.max(
        0,
        Math.min(
          videoEl.duration || sourceClip.sourceDuration,
          sourceClip.sourceStart + srcLocal * (sourceClip.speed || 1)
        )
      );

      await seekVideoSafe(videoEl, srcTime);
      const curLuma = sampleLumaGrid(videoEl, w, h, workCanvas, workCtx);

      if (prevLuma) {
        let bestDx = 0;
        let bestDy = 0;
        let bestSad = Number.POSITIVE_INFINITY;

        const maxShiftX = searchRadius;
        const maxShiftY = searchRadius;

        for (let dy = -maxShiftY; dy <= maxShiftY; dy += 2) {
          const candY = curPy + dy;
          if (candY < patchRadius || candY >= h - patchRadius) continue;
          for (let dx = -maxShiftX; dx <= maxShiftX; dx += 2) {
            const candX = curPx + dx;
            if (candX < patchRadius || candX >= w - patchRadius) continue;

            let sad = 0;
            for (let py = -patchRadius; py <= patchRadius; py += 2) {
              const rowPrev = (curPy + py) * w;
              const rowCand = (candY + py) * w;
              for (let px = -patchRadius; px <= patchRadius; px += 2) {
                sad += Math.abs(
                  prevLuma[rowPrev + curPx + px] - curLuma[rowCand + candX + px]
                );
              }
            }
            if (sad < bestSad) {
              bestSad = sad;
              bestDx = dx;
              bestDy = dy;
            }
          }
        }

        // Clamp per-step jump so rapid scene cuts don't fling the overlay off-canvas
        curPx = Math.max(
          patchRadius + 2,
          Math.min(w - patchRadius - 3, curPx + bestDx)
        );
        curPy = Math.max(
          patchRadius + 2,
          Math.min(h - patchRadius - 3, curPy + bestDy)
        );
      }

      prevLuma = curLuma;

      const pctX = (curPx / w) * 100 - 50;
      const pctY = (curPy / h) * 100 - 50;
      const timeOffset = Math.max(
        0,
        Math.min(targetClip.duration, timelineT - targetClip.startTime)
      );

      keyframes.push({
        id: generateId('kf'),
        timeOffset: Math.round(timeOffset * 100) / 100,
        scale: targetClip.transform.scale,
        x: Math.round(Math.max(-95, Math.min(95, pctX)) * 100) / 100,
        y: Math.round(Math.max(-95, Math.min(95, pctY)) * 100) / 100,
        opacity: targetClip.transform.opacity,
        rotation: targetClip.transform.rotation,
        easing: 'linear',
      });
    }
  } finally {
    await seekVideoSafe(videoEl, savedTime);
  }

  return keyframes;
}

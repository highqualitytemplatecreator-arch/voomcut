import type {TimelineClip, VoomcutProject} from '../types/editor';
import {getMediaBlob} from './db';
import {formatTimecode, getProjectDuration} from './timecode';

export type ProjectCoverTheme =
  | 'auto'
  | 'studio'
  | 'sunset'
  | 'neon'
  | 'cinema';

export const PROJECT_COVER_THEMES: {
  id: ProjectCoverTheme;
  label: string;
  bgStart: string;
  bgEnd: string;
  glowA: string;
  glowB: string;
}[] = [
  {
    id: 'auto',
    label: 'From Media',
    bgStart: '#FFFFFF',
    bgEnd: '#FFE4F1',
    glowA: 'rgba(255,46,147,0.22)',
    glowB: 'rgba(255,112,184,0.24)',
  },
  {
    id: 'studio',
    label: 'Voomcut Pink',
    bgStart: '#FFF5FA',
    bgEnd: '#FFD6EB',
    glowA: 'rgba(255,46,147,0.28)',
    glowB: 'rgba(219,39,119,0.22)',
  },
  {
    id: 'sunset',
    label: 'Blush Rose',
    bgStart: '#FFF0F7',
    bgEnd: '#FBCFE8',
    glowA: 'rgba(255,92,170,0.34)',
    glowB: 'rgba(255,255,255,0.45)',
  },
  {
    id: 'neon',
    label: 'Neon Pink',
    bgStart: '#FF2E93',
    bgEnd: '#BE185D',
    glowA: 'rgba(255,255,255,0.28)',
    glowB: 'rgba(255,142,199,0.34)',
  },
  {
    id: 'cinema',
    label: 'Pearl Berry',
    bgStart: '#FFFFFF',
    bgEnd: '#F9A8D4',
    glowA: 'rgba(236,72,153,0.25)',
    glowB: 'rgba(255,46,147,0.18)',
  },
];

const THUMB_W = 640;
const THUMB_H = 360;

function drawCoverImageToCanvas(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  targetW = THUMB_W,
  targetH = THUMB_H
) {
  if (srcW <= 0 || srcH <= 0) return;
  const srcRatio = srcW / srcH;
  const dstRatio = targetW / targetH;
  let drawW = targetW;
  let drawH = targetH;
  let offsetX = 0;
  let offsetY = 0;

  if (srcRatio > dstRatio) {
    drawH = targetH;
    drawW = targetH * srcRatio;
    offsetX = (targetW - drawW) / 2;
  } else {
    drawW = targetW;
    drawH = targetW / srcRatio;
    offsetY = (targetH - drawH) / 2;
  }
  ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
}

async function drawImageUrlToCanvas(
  ctx: CanvasRenderingContext2D,
  url: string,
  targetW = THUMB_W,
  targetH = THUMB_H
): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), 3500);
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      try {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          drawCoverImageToCanvas(
            ctx,
            img,
            img.naturalWidth,
            img.naturalHeight,
            targetW,
            targetH
          );
          finish(true);
          return;
        }
      } catch {
        // Ignore cross-origin taint errors
      }
      finish(false);
    };
    img.onerror = () => finish(false);
    img.src = url;
  });
}

async function drawBlobMediaToCanvas(
  ctx: CanvasRenderingContext2D,
  blob: Blob,
  kind: 'video' | 'image'
): Promise<boolean> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    if (kind === 'image') {
      return await drawImageUrlToCanvas(ctx, objectUrl);
    }

    return await new Promise<boolean>((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.playsInline = true;
      video.muted = true;

      let settled = false;
      let seekRequested = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        video.onloadeddata = null;
        video.onseeked = null;
        video.onerror = null;
        video.pause();
        video.removeAttribute('src');
        video.load();
        resolve(ok);
      };
      const timer = window.setTimeout(() => finish(false), 4500);

      const capture = () => {
        try {
          if (video.videoWidth > 0 && video.videoHeight > 0) {
            drawCoverImageToCanvas(
              ctx,
              video,
              video.videoWidth,
              video.videoHeight
            );
            finish(true);
            return;
          }
        } catch {
          // Ignore canvas capture error
        }
        finish(false);
      };

      video.onloadeddata = () => {
        const dur = Number.isFinite(video.duration) ? video.duration : 1;
        const target = Math.min(0.25, Math.max(0.05, dur * 0.15));
        if (!seekRequested && target > 0.02) {
          seekRequested = true;
          video.currentTime = target;
        } else {
          capture();
        }
      };
      video.onseeked = capture;
      video.onerror = () => finish(false);
      video.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function drawStyledCoverCanvas(
  ctx: CanvasRenderingContext2D,
  project: VoomcutProject,
  themeId: ProjectCoverTheme
) {
  const theme =
    PROJECT_COVER_THEMES.find((t) => t.id === themeId) ??
    PROJECT_COVER_THEMES[1];

  // Base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, THUMB_W, THUMB_H);
  baseGrad.addColorStop(0, theme.bgStart);
  baseGrad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, THUMB_W, THUMB_H);

  // Glows with transparent pink fade (no black rgba)
  const glow1 = ctx.createRadialGradient(130, 86, 10, 130, 86, 260);
  glow1.addColorStop(0, theme.glowA);
  glow1.addColorStop(1, 'rgba(255,46,147,0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, THUMB_W, THUMB_H);

  const glow2 = ctx.createRadialGradient(520, 270, 12, 520, 270, 270);
  glow2.addColorStop(0, theme.glowB);
  glow2.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, THUMB_W, THUMB_H);

  const isNeonDarkPink = theme.id === 'neon';

  // Subtle grid pattern
  ctx.strokeStyle = isNeonDarkPink ? 'rgba(255,255,255,0.12)' : 'rgba(255,46,147,0.08)';
  ctx.lineWidth = 1;
  for (let x = 40; x < THUMB_W; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, THUMB_H);
    ctx.stroke();
  }
  for (let y = 40; y < THUMB_H; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(THUMB_W, y);
    ctx.stroke();
  }

  // Miniature timeline strip preview across center-bottom
  const duration = Math.max(1, getProjectDuration(project.clips));
  const barX = 44;
  const barW = THUMB_W - 88;
  const barY = 232;

  ctx.fillStyle = isNeonDarkPink ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, 56, 10);
  ctx.fill();

  const renderTrackClips = (
    clips: TimelineClip[],
    y: number,
    h: number,
    color: string
  ) => {
    for (const c of clips.slice(0, 12)) {
      const cx = barX + 10 + (c.startTime / duration) * (barW - 20);
      const cw = Math.max(14, (c.duration / duration) * (barW - 20) - 3);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(cx, y, Math.min(cw, barX + barW - 10 - cx), h, 4);
      ctx.fill();
    }
  };

  const mainClips = project.clips.filter((c) => c.track === 'main');
  const overlayOrText = project.clips.filter(
    (c) => c.track === 'overlay' || c.track === 'text'
  );
  const audioClips = project.clips.filter((c) => c.track === 'audio');

  if (project.clips.length === 0) {
    const accentGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    accentGrad.addColorStop(0, 'rgba(255,46,147,0.72)');
    accentGrad.addColorStop(1, 'rgba(255,112,184,0.72)');
    ctx.fillStyle = accentGrad;
    ctx.beginPath();
    ctx.roundRect(barX + 12, barY + 12, barW * 0.44, 14, 4);
    ctx.roundRect(barX + 12 + barW * 0.47, barY + 12, barW * 0.34, 14, 4);
    ctx.fill();

    ctx.fillStyle = 'rgba(244,114,182,0.35)';
    ctx.beginPath();
    ctx.roundRect(barX + 12, barY + 32, barW * 0.68, 10, 4);
    ctx.fill();
  } else {
    renderTrackClips(mainClips, barY + 9, 16, 'rgba(255,46,147,0.88)');
    renderTrackClips(overlayOrText, barY + 29, 9, 'rgba(219,39,119,0.72)');
    renderTrackClips(audioClips, barY + 41, 7, 'rgba(244,114,182,0.82)');
  }

  // Playhead line over mini timeline
  ctx.strokeStyle = isNeonDarkPink ? '#FFFFFF' : '#DB2777';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(barX + barW * 0.32, barY - 6);
  ctx.lineTo(barX + barW * 0.32, barY + 62);
  ctx.stroke();

  // Top-left format badge
  const modeLabel = `${project.aspectRatio} · ${project.mode === 'photo' ? 'PHOTO' : 'VIDEO'}`;
  ctx.font = '600 18px Inter, system-ui, -apple-system, sans-serif';
  const badgeW = Math.ceil(ctx.measureText(modeLabel).width) + 28;
  ctx.fillStyle = isNeonDarkPink ? 'rgba(255,255,255,0.92)' : '#FFFFFF';
  ctx.strokeStyle = 'rgba(255,46,147,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(44, 38, badgeW, 34, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#DB2777';
  ctx.textBaseline = 'middle';
  ctx.fillText(modeLabel, 58, 55);

  // Project Title (truncated cleanly)
  const textClipHeading = project.clips.find(
    (c) => c.type === 'text' && c.textStyle?.text?.trim()
  )?.textStyle?.text;
  const primaryTitle = (project.name || 'Voomcut Project').trim();
  ctx.fillStyle = isNeonDarkPink ? '#FFFFFF' : '#831843';
  ctx.font = '700 34px Inter, system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'alphabetic';

  let clippedTitle = primaryTitle;
  while (
    clippedTitle.length > 4 &&
    ctx.measureText(clippedTitle).width > THUMB_W - 88
  ) {
    clippedTitle = `${clippedTitle.slice(0, -2)}…`;
  }
  ctx.fillText(clippedTitle, 44, 154);

  const subLine = textClipHeading
    ? `"${textClipHeading.trim().slice(0, 42)}"`
    : `${project.clips.length} ${project.clips.length === 1 ? 'clip' : 'clips'} · ${formatTimecode(getProjectDuration(project.clips))}`;
  ctx.fillStyle = isNeonDarkPink ? '#FFE4F1' : '#9D174D';
  ctx.font = '500 20px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(subLine, 44, 190);
}

/**
 * Resizes and center-crops an uploaded cover image into a compact 640x360 JPEG data URL.
 */
export async function resizeUploadedThumbnailFile(
  file: File,
  width = THUMB_W,
  height = THUMB_H
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    const ok = await drawImageUrlToCanvas(ctx, objectUrl, width, height);
    if (!ok) {
      throw new Error('Could not read the selected image.');
    }
    return canvas.toDataURL('image/jpeg', 0.84);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Generates a crisp 16:9 thumbnail data URL for a VoomcutProject.
 * When `theme === 'auto'`, attempts to capture a frame from the project's
 * first video/image asset stored locally or via preset URL, falling back to a
 * styled Voomcut studio cover graphic.
 */
export async function generateProjectThumbnailDataUrl(
  project: VoomcutProject,
  theme: ProjectCoverTheme = 'auto'
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = THUMB_W;
  canvas.height = THUMB_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  if (theme === 'auto') {
    const orderedMediaIds = [
      ...project.clips
        .filter((c) => (c.type === 'video' || c.type === 'image') && c.mediaId)
        .map((c) => c.mediaId!),
      ...project.mediaLibrary
        .filter((m) => m.kind === 'video' || m.kind === 'image')
        .map((m) => m.id),
    ];

    const seen = new Set<string>();
    for (const mediaId of orderedMediaIds) {
      if (seen.has(mediaId)) continue;
      seen.add(mediaId);
      const asset = project.mediaLibrary.find((m) => m.id === mediaId);
      if (!asset || asset.kind === 'audio') continue;

      const blob = await getMediaBlob(asset.id);
      if (blob) {
        const drew = await drawBlobMediaToCanvas(
          ctx,
          blob,
          asset.kind === 'video' ? 'video' : 'image'
        );
        if (drew) {
          // Subtle bottom legibility gradient matching Voomcut card chrome
          const scrim = ctx.createLinearGradient(0, THUMB_H * 0.55, 0, THUMB_H);
          scrim.addColorStop(0, 'rgba(131,24,67,0)');
          scrim.addColorStop(1, 'rgba(131,24,67,0.42)');
          ctx.fillStyle = scrim;
          ctx.fillRect(0, THUMB_H * 0.55, THUMB_W, THUMB_H * 0.45);
          return canvas.toDataURL('image/jpeg', 0.8);
        }
      }

      const fallbackUrl = asset.thumbnailUrl || asset.presetUrl;
      if (fallbackUrl) {
        const drewUrl = await drawImageUrlToCanvas(ctx, fallbackUrl);
        if (drewUrl) {
          return canvas.toDataURL('image/jpeg', 0.8);
        }
      }
    }
  }

  drawStyledCoverCanvas(
    ctx,
    project,
    theme === 'auto' ? 'studio' : theme
  );
  return canvas.toDataURL('image/jpeg', 0.82);
}

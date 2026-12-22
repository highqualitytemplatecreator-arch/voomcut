import type {
  AspectRatio,
  ExportFps,
  ExportResolution,
  SpeedRampPreset,
  TimelineClip,
  VoomcutProject,
} from '../types/editor';

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe - Math.floor(safe)) * 100);
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  const cc = String(centis).padStart(2, '0');
  return `${mm}:${ss}.${cc}`;
}

export function formatShortTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatRelativeTime(timestamp: number): string {
  const now = new Date();
  const target = new Date(timestamp);
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / 86400000);
  if (dayDiff <= 0) return 'Today';
  if (dayDiff === 1) return 'Yesterday';
  if (dayDiff < 30) return `${dayDiff}d ago`;
  return target.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatProjectSizeMb(project: VoomcutProject): string {
  let bytes = 0;
  try {
    bytes += new Blob([JSON.stringify(project)]).size;
  } catch {
    bytes += 45_000;
  }
  const duration = getProjectDuration(project.clips);
  const mediaBytes = project.mediaLibrary.reduce((sum, item) => {
    const dur = Math.max(1, item.duration || duration || 4);
    if (item.kind === 'video') return sum + dur * 420_000;
    if (item.kind === 'audio') return sum + dur * 24_000;
    return sum + 380_000;
  }, 0);
  const totalBytes = Math.max(bytes, mediaBytes + bytes);
  const mb = totalBytes / (1024 * 1024);
  if (mb < 1) return `${Math.max(0.1, mb).toFixed(1)} MB`;
  if (mb < 10) return `${mb.toFixed(1)} MB`;
  return `${Math.round(mb)} MB`;
}

export function getProjectDuration(clips: TimelineClip[]): number {
  if (clips.length === 0) return 0;
  return clips.reduce((max, clip) => Math.max(max, clip.startTime + clip.duration), 0);
}

export const SPEED_RAMP_PRESETS: {
  id: SpeedRampPreset;
  label: string;
  curve: [number, number, number, number, number];
}[] = [
  {id: 'none', label: 'Normal', curve: [1, 1, 1, 1, 1]},
  {id: 'montage', label: 'Montage', curve: [1.8, 1.3, 0.55, 1.4, 2.0]},
  {id: 'hero-slowmo', label: 'Hero Slow', curve: [2.1, 0.7, 0.35, 0.8, 2.1]},
  {id: 'bullet-time', label: 'Bullet', curve: [2.4, 0.45, 0.3, 0.45, 2.4]},
  {id: 'flash', label: 'Flash Cut', curve: [0.75, 2.4, 1.1, 2.4, 0.75]},
];

function getRampCurve(preset?: SpeedRampPreset): number[] {
  const found = SPEED_RAMP_PRESETS.find((p) => p.id === preset);
  return found ? found.curve : [1, 1, 1, 1, 1];
}

export function evaluateSpeedRampRate(
  clip: TimelineClip,
  localTimelineTime: number
): number {
  const baseSpeed = Math.max(0.25, Math.min(4, clip.speed || 1));
  if (clip.duration <= 0.05) {
    return baseSpeed;
  }

  const progress = Math.max(0, Math.min(1, localTimelineTime / clip.duration));

  // Custom Bezier / smooth Hermite speed curve takes priority when defined
  if (clip.speedCurve && clip.speedCurve.length >= 2) {
    const pts = [...clip.speedCurve].sort((a, b) => a.x - b.x);
    if (progress <= pts[0].x) {
      return Math.max(0.25, Math.min(4.5, pts[0].y));
    }
    if (progress >= pts[pts.length - 1].x) {
      return Math.max(0.25, Math.min(4.5, pts[pts.length - 1].y));
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (progress >= a.x && progress <= b.x) {
        const span = Math.max(0.0001, b.x - a.x);
        const u = (progress - a.x) / span;
        // Smooth cubic Hermite ease between control points
        const smooth = u * u * (3 - 2 * u);
        const val = a.y + (b.y - a.y) * smooth;
        return Math.max(0.25, Math.min(4.5, val));
      }
    }
  }

  if (!clip.speedRamp || clip.speedRamp === 'none') {
    return baseSpeed;
  }
  const curve = getRampCurve(clip.speedRamp);
  const segCount = curve.length - 1;
  const scaled = progress * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const t = scaled - idx;
  const smoothT = t * t * (3 - 2 * t);
  const factor = curve[idx] + (curve[idx + 1] - curve[idx]) * smoothT;
  return Math.max(0.2, Math.min(4.5, baseSpeed * factor));
}

export function getSpeedRampedSourceOffset(
  clip: TimelineClip,
  localTimelineTime: number
): number {
  const clamped = Math.max(0, Math.min(clip.duration, localTimelineTime));
  const baseSpeed = Math.max(0.25, Math.min(4, clip.speed || 1));
  const hasCustomCurve = Boolean(clip.speedCurve && clip.speedCurve.length >= 2);
  if (
    (!hasCustomCurve && (!clip.speedRamp || clip.speedRamp === 'none')) ||
    clip.duration <= 0.05
  ) {
    return clamped * baseSpeed;
  }
  const steps = 20;
  const dt = clamped / steps;
  let sourceOffset = 0;
  for (let i = 0; i < steps; i++) {
    sourceOffset += evaluateSpeedRampRate(clip, (i + 0.5) * dt) * dt;
  }
  return sourceOffset;
}

export function getCanvasDimensions(
  aspectRatio: AspectRatio,
  resolution: ExportResolution = '1080p'
): {width: number; height: number} {
  const shortSide =
    resolution === '4k'
      ? 2160
      : resolution === '2k'
        ? 1440
        : resolution === '1080p'
          ? 1080
          : resolution === '720p'
            ? 720
            : 480;

  switch (aspectRatio) {
    case '9:16':
      return {width: shortSide, height: Math.round((shortSide * 16) / 9)};
    case '16:9':
      return {width: Math.round((shortSide * 16) / 9), height: shortSide};
    case '1:1':
      return {width: shortSide, height: shortSide};
    case '4:5':
      return {width: shortSide, height: Math.round((shortSide * 5) / 4)};
    case '3:4':
      return {width: shortSide, height: Math.round((shortSide * 4) / 3)};
  }
}

export function clampExportFps(fps: number): number {
  if (!Number.isFinite(fps)) return 30;
  return Math.max(15, Math.min(120, Math.round(fps * 100) / 100));
}

export function getRecommendedBitrateMbps(
  resolution: ExportResolution,
  fps: number
): 5 | 10 | 20 | 50 | 100 {
  if (resolution === '4k') return fps >= 48 ? 50 : 20;
  if (resolution === '2k') return 20;
  if (resolution === '1080p') return fps >= 50 ? 20 : 10;
  return 5;
}

export function estimateExportSizeMb(params: {
  durationSec: number;
  format: 'video' | 'gif';
  resolution: ExportResolution;
  fps: ExportFps;
  bitrateMbps: number;
  aiUltraHd?: boolean;
  gifQuality?: '360p' | '480p';
  gifFps?: 12 | 15 | 24;
  watermarkMode?: 'voomcut' | 'outro' | 'both' | 'none';
}): number {
  const outroSec =
    params.watermarkMode === 'outro' || params.watermarkMode === 'both' ? 2.0 : 0;
  const dur = Math.max(1, params.durationSec + outroSec);
  if (params.format === 'gif') {
    const gf = params.gifFps ?? 15;
    const gq = params.gifQuality ?? '360p';
    const resMult = params.resolution === '480p' || gq === '480p' ? 0.042 : 0.024;
    return Math.max(0.6, Math.min(10, dur) * gf * resMult);
  }
  const resFactor =
    params.resolution === '4k'
      ? 1.15
      : params.resolution === '2k'
        ? 1.08
        : params.resolution === '1080p'
          ? 1.0
          : params.resolution === '720p'
            ? 0.92
            : 0.84;
  const safeFps = clampExportFps(params.fps);
  const fpsFactor = Math.max(0.85, Math.min(1.45, 0.82 + (safeFps / 30) * 0.18));
  const uhdFactor = params.aiUltraHd ? 1.08 : 1.0;
  const audioMbps = 0.128;
  const effectiveMbps = params.bitrateMbps * resFactor * fpsFactor * uhdFactor + audioMbps;
  return Math.max(0.5, (dur * effectiveMbps) / 8);
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

import type {WatermarkMode} from '../types/editor';

export const VOOMCUT_OUTRO_DURATION = 2.0;

export const DEFAULT_WATERMARK_MODE: WatermarkMode = 'outro';

export function hasCornerWatermark(mode: WatermarkMode = DEFAULT_WATERMARK_MODE): boolean {
  return mode === 'voomcut' || mode === 'both';
}

export function hasEndingOutro(mode: WatermarkMode = DEFAULT_WATERMARK_MODE): boolean {
  return mode === 'outro' || mode === 'both';
}

export function getWatermarkLabel(mode: WatermarkMode = DEFAULT_WATERMARK_MODE): string {
  switch (mode) {
    case 'voomcut':
      return 'Voomcut Stamp';
    case 'outro':
      return 'Ending Card';
    case 'both':
      return 'Stamp + Ending';
    case 'none':
      return 'None';
  }
}

export function getNextWatermarkMode(mode: WatermarkMode = DEFAULT_WATERMARK_MODE): WatermarkMode {
  switch (mode) {
    case 'voomcut':
      return 'outro';
    case 'outro':
      return 'both';
    case 'both':
      return 'none';
    case 'none':
      return 'voomcut';
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawVoomcutEmblem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
): void {
  ctx.save();
  const radius = size * 0.24;
  const grad = ctx.createLinearGradient(x, y, x + size, y + size);
  grad.addColorStop(0, '#DB2777');
  grad.addColorStop(1, '#FF2E93');

  drawRoundedRectPath(ctx, x, y, size, size, radius);
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp studio cut play symbol inside emblem
  ctx.fillStyle = '#FFFFFF';
  const pad = size * 0.28;
  const ix = x + pad;
  const iy = y + pad;
  const iw = size - pad * 2;
  const ih = size - pad * 2;

  ctx.beginPath();
  ctx.moveTo(ix, iy);
  ctx.lineTo(ix + iw * 0.92, iy + ih * 0.5);
  ctx.lineTo(ix, iy + ih);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a sleek studio corner brand stamp strictly branded as "Voomcut".
 */
export function drawVoomcutCornerWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  watermarkMode: WatermarkMode = DEFAULT_WATERMARK_MODE,
  labelOverride?: string
): void {
  if (!hasCornerWatermark(watermarkMode)) return;

  const label = labelOverride || 'Voomcut';
  const minSide = Math.min(width, height);
  const fontSize = Math.max(11, Math.round(minSide * 0.026));
  const iconSize = Math.round(fontSize * 1.18);
  const padX = Math.round(fontSize * 0.55);
  const padY = Math.round(fontSize * 0.36);
  const gap = Math.round(fontSize * 0.42);
  const margin = Math.max(12, Math.round(minSide * 0.028));

  ctx.save();
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
  const textWidth = ctx.measureText(label).width;
  const pillW = padX * 2 + iconSize + gap + textWidth;
  const pillH = Math.max(iconSize + padY * 1.6, Math.round(fontSize * 1.65));
  const pillX = width - margin - pillW;
  const pillY = height - margin - pillH;

  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH * 0.32);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fill();
  ctx.lineWidth = Math.max(1, minSide * 0.0018);
  ctx.strokeStyle = 'rgba(255, 46, 147, 0.45)';
  ctx.stroke();

  const iconX = pillX + padX;
  const iconY = pillY + (pillH - iconSize) / 2;
  drawVoomcutEmblem(ctx, iconX, iconY, iconSize);

  ctx.shadowColor = 'rgba(255, 46, 147, 0.18)';
  ctx.shadowBlur = 3;
  ctx.fillStyle = '#831843';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label, iconX + iconSize + gap, pillY + pillH / 2 + 0.5);
  ctx.restore();
}

/**
 * Draws the Voomcut Template corner watermark (for published/previewed templates).
 */
export function drawVoomcutTemplateWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  creatorName?: string
): void {
  const cleanCreator = creatorName?.trim();
  const label = cleanCreator
    ? `Voomcut Template · ${cleanCreator.slice(0, 14)}`
    : 'Voomcut Template';
  drawVoomcutCornerWatermark(ctx, width, height, 'voomcut', label);
}

// Deterministic fast hash for repeatable electric bolts & spark particles across scrub/export
function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function drawLightningBolt(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  displace: number,
  seed: number,
  alpha: number,
  minSide: number,
  primaryColor: string
): void {
  if (alpha <= 0.02) return;
  const segments = 9;
  const pts: {x: number; y: number}[] = [];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const envelope = Math.sin(t * Math.PI);
    const jitter =
      i === 0 || i === segments
        ? 0
        : (hash01(seed + i * 3.7) - 0.5) * 2 * displace * envelope;
    pts.push({
      x: x1 + dx * t + nx * jitter,
      y: y1 + dy * t + ny * jitter,
    });
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer electric plasma glow
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.strokeStyle = primaryColor;
  ctx.globalAlpha = alpha * 0.55;
  ctx.lineWidth = Math.max(3, minSide * 0.012);
  ctx.shadowColor = primaryColor;
  ctx.shadowBlur = Math.max(8, minSide * 0.03);
  ctx.stroke();

  // Razor-sharp white-cyan core
  ctx.strokeStyle = '#F0F9FF';
  ctx.globalAlpha = alpha * 0.95;
  ctx.lineWidth = Math.max(1.2, minSide * 0.0038);
  ctx.shadowBlur = Math.max(4, minSide * 0.015);
  ctx.stroke();

  // Forked thunder branches
  for (let i = 2; i < pts.length - 2; i += 3) {
    if (hash01(seed + i * 11.3) > 0.35) {
      const p = pts[i];
      const angle =
        Math.atan2(dy, dx) + (hash01(seed + i * 17.9) - 0.5) * 1.45;
      const bLen = len * (0.16 + hash01(seed + i * 23.1) * 0.16);
      const midX = p.x + Math.cos(angle) * bLen * 0.5 + nx * displace * 0.25;
      const midY = p.y + Math.sin(angle) * bLen * 0.5 + ny * displace * 0.25;
      const endX = p.x + Math.cos(angle) * bLen;
      const endY = p.y + Math.sin(angle) * bLen;

      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(midX, midY);
      ctx.lineTo(endX, endY);
      ctx.strokeStyle = primaryColor;
      ctx.globalAlpha = alpha * 0.45;
      ctx.lineWidth = Math.max(1.5, minSide * 0.006);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = Math.max(0.8, minSide * 0.0022);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawSparkFlare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  color: string
): void {
  if (alpha <= 0.02 || radius <= 0.5) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;

  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 1.6);
  glow.addColorStop(0, '#FFFFFF');
  glow.addColorStop(0.28, color);
  glow.addColorStop(1, 'rgba(255, 46, 147, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.6, 0, Math.PI * 2);
  ctx.fill();

  // 4-point star glint
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(x - radius * 1.9, y);
  ctx.lineTo(x - radius * 0.2, y - radius * 0.2);
  ctx.lineTo(x, y - radius * 1.9);
  ctx.lineTo(x + radius * 0.2, y - radius * 0.2);
  ctx.lineTo(x + radius * 1.9, y);
  ctx.lineTo(x + radius * 0.2, y + radius * 0.2);
  ctx.lineTo(x, y + radius * 1.9);
  ctx.lineTo(x - radius * 0.2, y + radius * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * Renders the 2.0s animated VoomCut studio ending watermark slate:
 * Dark studio backdrop, large soft-glowing VC shadow monogram,
 * VoomCut wordmark dropping smoothly into place with subtle bounce,
 * and two quick spark/flash light sweeps across the text and VC shadow.
 */
export function renderVoomcutOutroFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  localSec: number
): void {
  const p = clamp01(localSec / VOOMCUT_OUTRO_DURATION);
  const minSide = Math.min(width, height);
  const cx = width * 0.5;
  const cy = height * 0.5;

  // Smooth fade-in at entry and crisp dissolve at very end
  const fadeIn = clamp01(p / 0.12);
  const fadeOut = p > 0.86 ? clamp01((1 - p) / 0.14) : 1;
  const masterAlpha = fadeIn * fadeOut;

  // Two quick spark/flash light sweeps across the wordmark & VC shadow
  const sweep1T = p >= 0.34 && p <= 0.54 ? (p - 0.34) / 0.2 : -1;
  const sweep2T = p >= 0.60 && p <= 0.80 ? (p - 0.60) / 0.2 : -1;
  const sweep1Energy = sweep1T >= 0 ? Math.sin(sweep1T * Math.PI) : 0;
  const sweep2Energy = sweep2T >= 0 ? Math.sin(sweep2T * Math.PI) : 0;
  const flashBoost = Math.max(sweep1Energy, sweep2Energy);

  ctx.save();

  // 1. Dark Studio Backdrop (#0B0B0F)
  ctx.fillStyle = '#0B0B0F';
  ctx.fillRect(0, 0, width, height);

  // Soft ambient radial glow behind VC monogram (#FF6B00 -> #FF2E93)
  const haloRadius = Math.max(width, height) * 0.52;
  const bgGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloRadius);
  bgGlow.addColorStop(0, `rgba(255, 46, 147, ${0.18 + flashBoost * 0.14})`);
  bgGlow.addColorStop(0.35, `rgba(255, 107, 0, ${0.11 + flashBoost * 0.08})`);
  bgGlow.addColorStop(0.75, 'rgba(20, 20, 28, 0.25)');
  bgGlow.addColorStop(1, 'rgba(11, 11, 15, 0)');
  ctx.fillStyle = bgGlow;
  ctx.fillRect(0, 0, width, height);

  ctx.globalAlpha = masterAlpha;

  // 2. Large Soft-Glowing Shadow Monogram "VC" in Background
  const monogramSize = Math.max(120, Math.round(minSide * 0.52));
  const monogramEase = 1 - Math.pow(1 - clamp01(p / 0.28), 3);
  const monogramScale = 0.9 + monogramEase * 0.1;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(monogramScale, monogramScale);
  ctx.font = `900 ${monogramSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Wide soft outer shadow glow
  ctx.shadowColor = `rgba(255, 46, 147, ${0.28 + flashBoost * 0.35})`;
  ctx.shadowBlur = Math.max(28, minSide * 0.09);
  ctx.fillStyle = `rgba(255, 255, 255, ${0.055 + flashBoost * 0.045})`;
  ctx.fillText('VC', 0, 0);

  // Subtle metallic outline echoing VoomCut accent
  const vcStrokeGrad = ctx.createLinearGradient(
    -monogramSize * 0.55,
    -monogramSize * 0.35,
    monogramSize * 0.55,
    monogramSize * 0.35
  );
  vcStrokeGrad.addColorStop(0, `rgba(255, 107, 0, ${0.24 + flashBoost * 0.28})`);
  vcStrokeGrad.addColorStop(0.5, `rgba(255, 255, 255, ${0.14 + flashBoost * 0.3})`);
  vcStrokeGrad.addColorStop(1, `rgba(255, 46, 147, ${0.24 + flashBoost * 0.28})`);
  ctx.lineWidth = Math.max(1.5, minSide * 0.0045);
  ctx.strokeStyle = vcStrokeGrad;
  ctx.strokeText('VC', 0, 0);
  ctx.restore();

  // 3. "VoomCut" Wordmark Drops/Falls Smoothly into Place with Subtle Bounce
  const titleSize = Math.max(30, Math.round(minSide * 0.096));
  const dropP = clamp01((p - 0.05) / 0.26);
  const dropEased = dropP > 0 ? easeOutBack(dropP) : 0;
  const fallOffsetY = (1 - dropEased) * (-height * 0.16);
  const titleScale = dropP > 0 ? 1.12 - 0.12 * Math.min(1.06, dropEased) : 1.12;
  const titleAlpha = clamp01((p - 0.04) / 0.11) * masterAlpha;

  if (titleAlpha > 0.01) {
    ctx.save();
    ctx.translate(cx, cy + fallOffsetY);
    ctx.scale(titleScale, titleScale);
    ctx.globalAlpha = titleAlpha;
    ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Crisp drop shadow separating VoomCut cleanly from VC monogram
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = Math.max(14, minSide * 0.035);
    ctx.shadowOffsetY = Math.max(3, titleSize * 0.08);

    const wordMetrics = ctx.measureText('VoomCut');
    const wordW = wordMetrics.width;

    // White "Voom" + glowing orange-to-pink "Cut"
    const voomW = ctx.measureText('Voom').width;
    const startX = -wordW / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Voom', startX, 0);

    const cutGrad = ctx.createLinearGradient(
      startX + voomW,
      -titleSize * 0.45,
      startX + wordW,
      titleSize * 0.45
    );
    cutGrad.addColorStop(0, '#FF6B00');
    cutGrad.addColorStop(1, '#FF2E93');
    ctx.fillStyle = cutGrad;
    ctx.fillText('Cut', startX + voomW, 0);
    ctx.restore();
  }

  // 4. Two Quick Spark / Flash Light Sweeps Across "VoomCut" & "VC" Shadow
  const activeSweeps = [sweep1T, sweep2T].filter((t) => t >= 0);
  const sweepSpan = Math.max(minSide * 0.62, titleSize * 6.2);

  for (let idx = 0; idx < activeSweeps.length; idx++) {
    const st = activeSweeps[idx];
    const alpha = Math.sin(st * Math.PI);
    const sweepX = cx - sweepSpan * 0.58 + st * sweepSpan * 1.16;
    const bandW = Math.max(24, minSide * 0.11);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Diagonal bright sheen sweeping across the logo & VC shadow
    const beamGrad = ctx.createLinearGradient(
      sweepX - bandW,
      cy - titleSize * 1.1,
      sweepX + bandW,
      cy + titleSize * 1.1
    );
    beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    beamGrad.addColorStop(
      0.38,
      idx === 0
        ? `rgba(255, 107, 0, ${alpha * 0.34})`
        : `rgba(255, 46, 147, ${alpha * 0.38})`
    );
    beamGrad.addColorStop(0.5, `rgba(255, 255, 255, ${alpha * 0.68})`);
    beamGrad.addColorStop(
      0.62,
      idx === 0
        ? `rgba(255, 46, 147, ${alpha * 0.34})`
        : `rgba(255, 107, 0, ${alpha * 0.34})`
    );
    beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(sweepX - bandW * 0.45, cy - monogramSize * 0.48);
    ctx.lineTo(sweepX + bandW * 0.95, cy - monogramSize * 0.48);
    ctx.lineTo(sweepX + bandW * 0.35, cy + monogramSize * 0.48);
    ctx.lineTo(sweepX - bandW * 1.05, cy + monogramSize * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Crisp 4-point spark flare riding the sweep crest across the text
    const flareY = cy + (idx === 0 ? -titleSize * 0.16 : titleSize * 0.14);
    drawSparkFlare(
      ctx,
      sweepX,
      flareY,
      minSide * (0.022 + alpha * 0.026),
      alpha * masterAlpha,
      idx === 0 ? '#FF6B00' : '#FF2E93'
    );

    // Subtle secondary micro-spark trailing behind
    drawSparkFlare(
      ctx,
      sweepX - bandW * 0.48,
      cy + (idx === 0 ? titleSize * 0.24 : -titleSize * 0.22),
      minSide * (0.011 + alpha * 0.012),
      alpha * 0.72 * masterAlpha,
      '#FFFFFF'
    );
  }

  // 5. Crisp Accent Divider Glow Line under VoomCut
  const lineP = clamp01((p - 0.24) / 0.2);
  if (lineP > 0.01) {
    const lineW = titleSize * 1.9 * (1 - Math.pow(1 - lineP, 3));
    const lineY = cy + titleSize * 0.72;
    const lineGrad = ctx.createLinearGradient(cx - lineW / 2, lineY, cx + lineW / 2, lineY);
    lineGrad.addColorStop(0, '#FF6B00');
    lineGrad.addColorStop(1, '#FF2E93');
    ctx.save();
    ctx.globalAlpha = masterAlpha * 0.9;
    ctx.fillStyle = lineGrad;
    drawRoundedRectPath(
      ctx,
      cx - lineW / 2,
      lineY - Math.max(1.5, titleSize * 0.03),
      lineW,
      Math.max(3, titleSize * 0.06),
      99
    );
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

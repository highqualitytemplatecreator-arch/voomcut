export interface AiCutoutResult {
  maskDataUrl: string;
  engine: 'webgpu' | 'canvas';
}

interface GpuNavigatorLike {
  gpu?: {
    requestAdapter: () => Promise<{
      requestDevice: () => Promise<{
        createShaderModule: (desc: {code: string}) => unknown;
        createBuffer: (desc: {size: number; usage: number}) => {
          destroy?: () => void;
          mapAsync: (mode: number) => Promise<void>;
          getMappedRange: () => ArrayBuffer;
          unmap: () => void;
        };
        createBindGroupLayout: (desc: unknown) => unknown;
        createPipelineLayout: (desc: unknown) => unknown;
        createComputePipeline: (desc: unknown) => unknown;
        createBindGroup: (desc: unknown) => unknown;
        createCommandEncoder: () => {
          beginComputePass: () => {
            setPipeline: (p: unknown) => void;
            setBindGroup: (idx: number, bg: unknown) => void;
            dispatchWorkgroups: (x: number) => void;
            end: () => void;
          };
          copyBufferToBuffer: (
            src: unknown,
            srcOffset: number,
            dst: unknown,
            dstOffset: number,
            size: number
          ) => void;
          finish: () => unknown;
        };
        queue: {
          writeBuffer: (buf: unknown, offset: number, data: BufferSource) => void;
          submit: (cmds: unknown[]) => void;
        };
        destroy?: () => void;
      }>;
    } | null>;
  };
}

/**
 * Downscales any video/image/canvas frame into a fast working buffer for segmentation.
 */
function rasterizeSourceToRgba(
  source: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement,
  maxDim = 320
): {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
} | null {
  let srcW = 0;
  let srcH = 0;
  if (source instanceof HTMLVideoElement) {
    srcW = source.videoWidth;
    srcH = source.videoHeight;
  } else if (source instanceof HTMLImageElement) {
    srcW = source.naturalWidth || source.width;
    srcH = source.naturalHeight || source.height;
  } else {
    srcW = source.width;
    srcH = source.height;
  }
  if (srcW <= 0 || srcH <= 0) return null;

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const width = Math.max(32, Math.round(srcW * scale));
  const height = Math.max(32, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) return null;

  try {
    ctx.drawImage(source, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, height);
    return {width, height, rgba: imgData.data};
  } catch {
    return null;
  }
}

/**
 * Estimates perimeter backdrop color clusters + center subject color statistics.
 */
function sampleBackdropStats(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): {
  borderSamples: [number, number, number][];
  centerMean: [number, number, number];
} {
  const borderSamples: [number, number, number][] = [];
  const stepX = Math.max(1, Math.floor(width / 16));
  const stepY = Math.max(1, Math.floor(height / 16));

  const pushPx = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (rgba[idx + 3] < 20) return;
    borderSamples.push([rgba[idx], rgba[idx + 1], rgba[idx + 2]]);
  };

  for (let x = 0; x < width; x += stepX) {
    pushPx(x, 1);
    pushPx(x, Math.max(1, height - 2));
  }
  for (let y = 0; y < height; y += stepY) {
    pushPx(1, y);
    pushPx(Math.max(1, width - 2), y);
  }

  // Fallback dark studio neutral if transparent edges
  if (borderSamples.length === 0) {
    borderSamples.push([18, 18, 26]);
  }

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  const x0 = Math.floor(width * 0.34);
  const x1 = Math.ceil(width * 0.66);
  const y0 = Math.floor(height * 0.25);
  const y1 = Math.ceil(height * 0.75);

  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const idx = (y * width + x) * 4;
      sumR += rgba[idx];
      sumG += rgba[idx + 1];
      sumB += rgba[idx + 2];
      count++;
    }
  }

  const centerMean: [number, number, number] =
    count > 0 ? [sumR / count, sumG / count, sumB / count] : [128, 128, 128];

  return {borderSamples, centerMean};
}

/**
 * Runs real WebGPU WGSL compute shader foreground/background score evaluation when available.
 */
async function tryWebGpuSegmentation(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  borderSamples: [number, number, number][],
  centerMean: [number, number, number],
  threshold: number
): Promise<Uint8Array | null> {
  const gpu = (navigator as unknown as GpuNavigatorLike).gpu;
  if (!gpu || typeof gpu.requestAdapter !== 'function') return null;

  let device: Awaited<ReturnType<NonNullable<Awaited<ReturnType<NonNullable<GpuNavigatorLike['gpu']>['requestAdapter']>>>['requestDevice']>> | null = null;

  try {
    const adapter = await gpu.requestAdapter();
    if (!adapter) return null;
    device = await adapter.requestDevice();

    const pixelCount = width * height;
    const packedPixels = new Uint32Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
      const off = i * 4;
      packedPixels[i] =
        (rgba[off] & 0xff) |
        ((rgba[off + 1] & 0xff) << 8) |
        ((rgba[off + 2] & 0xff) << 16) |
        ((rgba[off + 3] & 0xff) << 24);
    }

    // Use up to 16 representative perimeter color samples
    const maxSamples = 16;
    const flatPalette = new Float32Array(maxSamples * 4);
    const sampleStep = Math.max(1, Math.floor(borderSamples.length / maxSamples));
    let sampleCount = 0;
    for (let i = 0; i < borderSamples.length && sampleCount < maxSamples; i += sampleStep) {
      const [r, g, b] = borderSamples[i];
      flatPalette[sampleCount * 4] = r;
      flatPalette[sampleCount * 4 + 1] = g;
      flatPalette[sampleCount * 4 + 2] = b;
      flatPalette[sampleCount * 4 + 3] = 1;
      sampleCount++;
    }

    const paramsData = new Float32Array([
      width,
      height,
      sampleCount,
      threshold,
      centerMean[0],
      centerMean[1],
      centerMean[2],
      0,
    ]);

    const WGSL_STORAGE = 0x80;
    const WGSL_UNIFORM = 0x40;
    const WGSL_COPY_SRC = 0x04;
    const WGSL_COPY_DST = 0x08;
    const WGSL_MAP_READ = 0x01;

    const pixelBuf = device.createBuffer({
      size: packedPixels.byteLength,
      usage: WGSL_STORAGE | WGSL_COPY_DST,
    });
    const paletteBuf = device.createBuffer({
      size: flatPalette.byteLength,
      usage: WGSL_STORAGE | WGSL_COPY_DST,
    });
    const paramsBuf = device.createBuffer({
      size: paramsData.byteLength,
      usage: WGSL_UNIFORM | WGSL_COPY_DST,
    });
    const outBuf = device.createBuffer({
      size: pixelCount * 4,
      usage: WGSL_STORAGE | WGSL_COPY_SRC,
    });
    const readBuf = device.createBuffer({
      size: pixelCount * 4,
      usage: WGSL_MAP_READ | WGSL_COPY_DST,
    });

    device.queue.writeBuffer(pixelBuf, 0, packedPixels);
    device.queue.writeBuffer(paletteBuf, 0, flatPalette);
    device.queue.writeBuffer(paramsBuf, 0, paramsData);

    const shaderCode = `
      struct Params {
        width: f32,
        height: f32,
        sampleCount: f32,
        threshold: f32,
        centerR: f32,
        centerG: f32,
        centerB: f32,
        pad: f32,
      };
      @group(0) @binding(0) var<storage, read> pixels: array<u32>;
      @group(0) @binding(1) var<storage, read> borderCols: array<vec4<f32>>;
      @group(0) @binding(2) var<uniform> params: Params;
      @group(0) @binding(3) var<storage, read_write> outMask: array<u32>;

      @compute @workgroup_size(64)
      fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
        let idx = gid.x;
        let w = u32(params.width);
        let h = u32(params.height);
        if (idx >= w * h) { return; }

        let p = pixels[idx];
        let r = f32(p & 255u);
        let g = f32((p >> 8u) & 255u);
        let b = f32((p >> 16u) & 255u);
        let a = f32((p >> 24u) & 255u);
        if (a < 16.0) {
          outMask[idx] = 0u;
          return;
        }

        let x = f32(idx % w);
        let y = f32(idx / w);
        let nx = (x / max(1.0, params.width - 1.0)) * 2.0 - 1.0;
        let ny = (y / max(1.0, params.height - 1.0)) * 2.0 - 1.0;
        let radialDist = sqrt(nx * nx * 0.85 + ny * ny * 0.72);
        let centerPrior = clamp(1.15 - radialDist, 0.0, 1.0);

        var minBgDist = 442.0;
        let count = u32(params.sampleCount);
        for (var i = 0u; i < count; i = i + 1u) {
          let bc = borderCols[i];
          let dr = r - bc.x;
          let dg = g - bc.y;
          let db = b - bc.z;
          let d = sqrt(dr * dr + dg * dg + db * db);
          if (d < minBgDist) { minBgDist = d; }
        }

        let cDr = r - params.centerR;
        let cDg = g - params.centerG;
        let cDb = b - params.centerB;
        let centerColorDist = sqrt(cDr * cDr + cDg * cDg + cDb * cDb);
        let fgAffinity = clamp(1.0 - centerColorDist / 260.0, 0.0, 1.0);

        let bgNormalized = minBgDist / 140.0;
        let score = bgNormalized * 0.68 + centerPrior * 0.42 + fgAffinity * 0.22;
        let cutoff = 0.34 + (params.threshold / 100.0) * 0.62;

        var alpha = clamp((score - (cutoff - 0.14)) / 0.28, 0.0, 1.0);
        outMask[idx] = u32(round(alpha * 255.0));
      }
    `;

    const module = device.createShaderModule({code: shaderCode});
    const layout = device.createBindGroupLayout({
      entries: [
        {binding: 0, visibility: 4, buffer: {type: 'read-only-storage'}},
        {binding: 1, visibility: 4, buffer: {type: 'read-only-storage'}},
        {binding: 2, visibility: 4, buffer: {type: 'uniform'}},
        {binding: 3, visibility: 4, buffer: {type: 'storage'}},
      ],
    });
    const pipeline = device.createComputePipeline({
      layout: device.createPipelineLayout({bindGroupLayouts: [layout]}),
      compute: {module, entryPoint: 'main'},
    });
    const bindGroup = device.createBindGroup({
      layout,
      entries: [
        {binding: 0, resource: {buffer: pixelBuf}},
        {binding: 1, resource: {buffer: paletteBuf}},
        {binding: 2, resource: {buffer: paramsBuf}},
        {binding: 3, resource: {buffer: outBuf}},
      ],
    });

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(Math.ceil(pixelCount / 64));
    pass.end();
    encoder.copyBufferToBuffer(outBuf, 0, readBuf, 0, pixelCount * 4);
    device.queue.submit([encoder.finish()]);

    await readBuf.mapAsync(0x0001);
    const mapped = new Uint32Array(readBuf.getMappedRange());
    const alphaOut = new Uint8Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
      alphaOut[i] = mapped[i] & 0xff;
    }
    readBuf.unmap();

    pixelBuf.destroy?.();
    paletteBuf.destroy?.();
    paramsBuf.destroy?.();
    outBuf.destroy?.();
    readBuf.destroy?.();
    return alphaOut;
  } catch {
    return null;
  } finally {
    device?.destroy?.();
  }
}

/**
 * Fast multi-cue CPU fallback segmentation (color distance + center saliency + edge gradient).
 */
function runCanvasCpuSegmentation(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  borderSamples: [number, number, number][],
  centerMean: [number, number, number],
  threshold: number
): Uint8Array {
  const pixelCount = width * height;
  const alphaOut = new Uint8Array(pixelCount);

  // Sample up to 24 border colors to keep per-pixel loop sub-20ms
  const palette: [number, number, number][] = [];
  const step = Math.max(1, Math.floor(borderSamples.length / 24));
  for (let i = 0; i < borderSamples.length; i += step) {
    palette.push(borderSamples[i]);
  }

  const cutoff = 0.34 + (threshold / 100) * 0.62;

  for (let y = 0; y < height; y++) {
    const ny = (y / Math.max(1, height - 1)) * 2 - 1;
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const off = idx * 4;
      const a = rgba[off + 3];
      if (a < 16) {
        alphaOut[idx] = 0;
        continue;
      }
      const r = rgba[off];
      const g = rgba[off + 1];
      const b = rgba[off + 2];

      let minBgSq = 195075;
      for (let k = 0; k < palette.length; k++) {
        const dr = r - palette[k][0];
        const dg = g - palette[k][1];
        const db = b - palette[k][2];
        const dSq = dr * dr + dg * dg + db * db;
        if (dSq < minBgSq) minBgSq = dSq;
      }

      const nx = (x / Math.max(1, width - 1)) * 2 - 1;
      const radialDist = Math.sqrt(nx * nx * 0.85 + ny * ny * 0.72);
      const centerPrior = Math.max(0, Math.min(1, 1.15 - radialDist));

      const cdr = r - centerMean[0];
      const cdg = g - centerMean[1];
      const cdb = b - centerMean[2];
      const centerColorDist = Math.sqrt(cdr * cdr + cdg * cdg + cdb * cdb);
      const fgAffinity = Math.max(0, Math.min(1, 1 - centerColorDist / 260));

      const bgDist = Math.sqrt(minBgSq);
      const score = (bgDist / 140) * 0.68 + centerPrior * 0.42 + fgAffinity * 0.22;
      const alpha = Math.max(0, Math.min(1, (score - (cutoff - 0.14)) / 0.28));
      alphaOut[idx] = Math.round(alpha * 255);
    }
  }

  return alphaOut;
}

/**
 * 3x3 morphological cleanup + matte feathering so subject edges stay clean.
 */
function smoothAlphaMask(
  alpha: Uint8Array,
  width: number,
  height: number
): Uint8Array {
  const out = new Uint8Array(alpha.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          const weight = dx === 0 && dy === 0 ? 4 : 1;
          sum += alpha[yy * width + xx] * weight;
          cnt += weight;
        }
      }
      const avg = sum / Math.max(1, cnt);
      // Slight contrast boost to remove wispy border speckles
      const boosted = Math.max(0, Math.min(255, (avg - 128) * 1.35 + 128));
      out[y * width + x] = Math.round(boosted);
    }
  }
  return out;
}

export async function runAiCutoutOnSource(
  source: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement,
  options?: {threshold?: number; softness?: number}
): Promise<AiCutoutResult> {
  const raster = rasterizeSourceToRgba(source, 320);
  if (!raster) {
    throw new Error('Select a loaded photo or video frame to run AI Cutout.');
  }

  const threshold = Math.max(5, Math.min(95, options?.threshold ?? 48));
  const softness = Math.max(0, Math.min(20, options?.softness ?? 2.5));
  const {width, height, rgba} = raster;
  const {borderSamples, centerMean} = sampleBackdropStats(rgba, width, height);

  let engine: 'webgpu' | 'canvas' = 'canvas';
  let rawAlpha = await tryWebGpuSegmentation(
    rgba,
    width,
    height,
    borderSamples,
    centerMean,
    threshold
  );

  if (rawAlpha) {
    engine = 'webgpu';
  } else {
    rawAlpha = runCanvasCpuSegmentation(
      rgba,
      width,
      height,
      borderSamples,
      centerMean,
      threshold
    );
  }

  const cleanedAlpha = smoothAlphaMask(rawAlpha, width, height);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const mCtx = maskCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Unable to create segmentation mask canvas.');
  }

  const outData = mCtx.createImageData(width, height);
  for (let i = 0; i < cleanedAlpha.length; i++) {
    const off = i * 4;
    outData.data[off] = 255;
    outData.data[off + 1] = 255;
    outData.data[off + 2] = 255;
    outData.data[off + 3] = cleanedAlpha[i];
  }
  mCtx.putImageData(outData, 0, 0);

  if (softness > 0.4) {
    const softCanvas = document.createElement('canvas');
    softCanvas.width = width;
    softCanvas.height = height;
    const sCtx = softCanvas.getContext('2d');
    if (sCtx) {
      sCtx.filter = `blur(${(softness * 0.45).toFixed(1)}px)`;
      sCtx.drawImage(maskCanvas, 0, 0);
      return {
        maskDataUrl: softCanvas.toDataURL('image/png'),
        engine,
      };
    }
  }

  return {
    maskDataUrl: maskCanvas.toDataURL('image/png'),
    engine,
  };
}

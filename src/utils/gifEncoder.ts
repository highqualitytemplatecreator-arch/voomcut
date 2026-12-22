// Pure-TypeScript Animated GIF89a Encoder using 256-color quantization + LZW compression

function buildPaletteAndIndices(
  rgba: Uint8ClampedArray,
  pixelCount: number
): {palette: Uint8Array; indices: Uint8Array} {
  // 6x8x5 uniform-ish RGB palette (240 colors) + 16 grayscale levels = 256 colors
  const palette = new Uint8Array(256 * 3);
  let pIdx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 8; g++) {
      for (let b = 0; b < 5; b++) {
        palette[pIdx++] = Math.round((r / 5) * 255);
        palette[pIdx++] = Math.round((g / 7) * 255);
        palette[pIdx++] = Math.round((b / 4) * 255);
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const v = Math.round((i / 15) * 255);
    palette[pIdx++] = v;
    palette[pIdx++] = v;
    palette[pIdx++] = v;
  }

  const indices = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
    if (maxDiff < 10) {
      const grayIdx = 240 + Math.min(15, Math.round(((r + g + b) / (3 * 255)) * 15));
      indices[i] = grayIdx;
    } else {
      const ri = Math.min(5, Math.round((r / 255) * 5));
      const gi = Math.min(7, Math.round((g / 255) * 7));
      const bi = Math.min(4, Math.round((b / 255) * 4));
      indices[i] = ri * 40 + gi * 5 + bi;
    }
  }

  return {palette, indices};
}

function lzwEncode(minCodeSize: number, indices: Uint8Array): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  const out: number[] = [];

  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  let dict = new Map<number, number>();

  const resetDict = () => {
    dict = new Map<number, number>();
    codeSize = minCodeSize + 1;
    nextCode = endCode + 1;
  };

  let bitBuf = 0;
  let bitCount = 0;

  const writeBits = (code: number, size: number) => {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      out.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  writeBits(clearCode, codeSize);
  let prefix = indices.length > 0 ? indices[0] : 0;

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const existing = dict.get(key);
    if (existing !== undefined) {
      prefix = existing;
    } else {
      writeBits(prefix, codeSize);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        writeBits(clearCode, codeSize);
        resetDict();
      }
      prefix = k;
    }
  }

  writeBits(prefix, codeSize);
  writeBits(endCode, codeSize);
  if (bitCount > 0) {
    out.push(bitBuf & 0xff);
  }

  return new Uint8Array(out);
}

export interface GifFrameInput {
  rgba: Uint8ClampedArray;
  delayMs: number;
}

export function encodeAnimatedGif(
  width: number,
  height: number,
  frames: GifFrameInput[]
): Blob {
  const bytes: number[] = [];
  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  };
  const pushU16 = (v: number) => {
    bytes.push(v & 0xff, (v >> 8) & 0xff);
  };

  // GIF89a Header
  pushStr('GIF89a');
  // Logical Screen Descriptor
  pushU16(width);
  pushU16(height);
  bytes.push(0x80 | 0x70 | 0x07); // global color table bit (0, we use local per frame) -> actually set 0x70 no global
  bytes[bytes.length - 1] = 0x70;
  bytes.push(0); // bg color index
  bytes.push(0); // pixel aspect ratio

  // Netscape 2.0 Looping Application Extension
  bytes.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  const pixelCount = width * height;

  for (const frame of frames) {
    const {palette, indices} = buildPaletteAndIndices(frame.rgba, pixelCount);
    const delayCs = Math.max(2, Math.round(frame.delayMs / 10));

    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    pushU16(delayCs);
    bytes.push(0x00, 0x00);

    // Image Descriptor with Local Color Table (256 colors => size 7)
    bytes.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    bytes.push(0x87); // Local Color Table flag + size 7 (2^(7+1) = 256)

    for (let i = 0; i < palette.length; i++) {
      bytes.push(palette[i]);
    }

    const minCodeSize = 8;
    bytes.push(minCodeSize);
    const lzw = lzwEncode(minCodeSize, indices);
    for (let offset = 0; offset < lzw.length; offset += 255) {
      const chunkLen = Math.min(255, lzw.length - offset);
      bytes.push(chunkLen);
      for (let j = 0; j < chunkLen; j++) {
        bytes.push(lzw[offset + j]);
      }
    }
    bytes.push(0x00); // Block terminator
  }

  bytes.push(0x3b); // GIF Trailer
  return new Blob([new Uint8Array(bytes)], {type: 'image/gif'});
}

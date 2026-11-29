import {
  convertIndexedToRgb,
  decode as decodePng,
  hasPngSignature,
  type DecodedPng,
} from "fast-png";

import {
  base64ToUint8Array,
  decodeJpegBytesToRgba,
  isJpegBytes,
} from "./base64-jpeg";
import {
  analyzeGlobalLaplacianBlur,
  type BlurAnalysisResult,
  type LaplacianBlurConfig,
  type RgbaImageBuffer,
} from "./laplacian-blur-detector";

export type SupportedImageMimeType = "image/jpeg" | "image/png";

/**
 * Checks whether a byte buffer starts with the 8-byte PNG signature.
 */
export function isPngBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && hasPngSignature(bytes);
}

/**
 * Detects whether a raw image buffer is JPEG or PNG from its magic bytes.
 */
export function detectImageMimeType(
  bytes: Uint8Array,
): SupportedImageMimeType | null {
  if (isJpegBytes(bytes)) return "image/jpeg";
  if (isPngBytes(bytes)) return "image/png";
  return null;
}

function unpackSubByteGrayscale(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  depth: 1 | 2 | 4,
): Uint8Array {
  const out = new Uint8Array(width * height);
  const maxSample = (1 << depth) - 1;
  const mask = maxSample;
  const rowBytes = Math.ceil((width * depth) / 8);

  for (let y = 0; y < height; y++) {
    const rowStart = y * rowBytes;
    const outRow = y * width;
    for (let x = 0; x < width; x++) {
      const bitIndex = x * depth;
      const byteVal = data[rowStart + (bitIndex >> 3)] ?? 0;
      const shift = 8 - depth - (bitIndex & 7);
      const sample = (byteVal >> shift) & mask;
      out[outRow + x] = Math.round((sample * 255) / maxSample);
    }
  }

  return out;
}

function normalizeDecodedPngToRgba(decoded: DecodedPng): RgbaImageBuffer {
  const { width, height, depth, channels, palette, transparency } = decoded;
  const pixelCount = width * height;
  const rgba = new Uint8ClampedArray(pixelCount * 4);

  if (palette && palette.length > 0) {
    const indexed = convertIndexedToRgb(decoded);
    const paletteChannels = palette[0]?.length ?? 3;
    for (let i = 0; i < pixelCount; i++) {
      const src = i * paletteChannels;
      const dst = i * 4;
      rgba[dst] = indexed[src] ?? 0;
      rgba[dst + 1] = indexed[src + 1] ?? 0;
      rgba[dst + 2] = indexed[src + 2] ?? 0;
      rgba[dst + 3] = paletteChannels >= 4 ? (indexed[src + 3] ?? 255) : 255;
    }
    return { width, height, data: rgba };
  }

  if (depth < 8 && channels === 1) {
    const gray = unpackSubByteGrayscale(
      decoded.data as Uint8Array | Uint8ClampedArray,
      width,
      height,
      depth as 1 | 2 | 4,
    );
    const maxSample = (1 << depth) - 1;
    const transparentSample =
      transparency && transparency.length >= 1 ? transparency[0] : -1;
    const transparentByte =
      transparentSample >= 0
        ? Math.round((transparentSample * 255) / maxSample)
        : -1;

    for (let i = 0; i < pixelCount; i++) {
      const g = gray[i] ?? 0;
      const dst = i * 4;
      rgba[dst] = g;
      rgba[dst + 1] = g;
      rgba[dst + 2] = g;
      rgba[dst + 3] = g === transparentByte ? 0 : 255;
    }
    return { width, height, data: rgba };
  }

  const rawData = decoded.data;
  const shift16 = depth === 16 ? 8 : 0;

  for (let i = 0; i < pixelCount; i++) {
    const src = i * channels;
    const dst = i * 4;

    if (channels === 1) {
      const rawG = rawData[src] ?? 0;
      const g = rawG >> shift16;
      const isTransparent =
        transparency && transparency.length >= 1 && rawG === transparency[0];
      rgba[dst] = g;
      rgba[dst + 1] = g;
      rgba[dst + 2] = g;
      rgba[dst + 3] = isTransparent ? 0 : 255;
    } else if (channels === 2) {
      const g = (rawData[src] ?? 0) >> shift16;
      const a = (rawData[src + 1] ?? 255) >> shift16;
      rgba[dst] = g;
      rgba[dst + 1] = g;
      rgba[dst + 2] = g;
      rgba[dst + 3] = a;
    } else if (channels === 3) {
      const rawR = rawData[src] ?? 0;
      const rawG = rawData[src + 1] ?? 0;
      const rawB = rawData[src + 2] ?? 0;
      const isTransparent =
        transparency &&
        transparency.length >= 3 &&
        rawR === transparency[0] &&
        rawG === transparency[1] &&
        rawB === transparency[2];
      rgba[dst] = rawR >> shift16;
      rgba[dst + 1] = rawG >> shift16;
      rgba[dst + 2] = rawB >> shift16;
      rgba[dst + 3] = isTransparent ? 0 : 255;
    } else {
      rgba[dst] = (rawData[src] ?? 0) >> shift16;
      rgba[dst + 1] = (rawData[src + 1] ?? 0) >> shift16;
      rgba[dst + 2] = (rawData[src + 2] ?? 0) >> shift16;
      rgba[dst + 3] = (rawData[src + 3] ?? 255) >> shift16;
    }
  }

  return { width, height, data: rgba };
}

/**
 * Decodes raw PNG bytes into an RGBA pixel buffer using pure JS (`fast-png`).
 */
export function decodePngBytesToRgba(bytes: Uint8Array): RgbaImageBuffer {
  if (!isPngBytes(bytes)) {
    throw new Error("Invalid or empty PNG payload.");
  }

  const decoded = decodePng(bytes);
  return normalizeDecodedPngToRgba(decoded);
}

/**
 * Decodes a PNG base64 payload (or data URI) into an RGBA pixel buffer using pure JS.
 */
export function decodePngBase64ToRgba(base64: string): RgbaImageBuffer {
  return decodePngBytesToRgba(base64ToUint8Array(base64));
}

/**
 * Decodes raw JPEG or PNG bytes into an RGBA pixel buffer using pure JS.
 */
export function decodeImageBytesToRgba(bytes: Uint8Array): RgbaImageBuffer {
  const mimeType = detectImageMimeType(bytes);
  if (mimeType === "image/jpeg") {
    return decodeJpegBytesToRgba(bytes);
  }
  if (mimeType === "image/png") {
    return decodePngBytesToRgba(bytes);
  }
  throw new Error(
    "Unsupported or empty image payload. Expected JPEG or PNG bytes.",
  );
}

/**
 * Decodes a JPEG or PNG base64 payload (or data URI) into an RGBA pixel buffer using pure JS.
 */
export function decodeImageBase64ToRgba(base64: string): RgbaImageBuffer {
  return decodeImageBytesToRgba(base64ToUint8Array(base64));
}

/**
 * Decodes raw PNG bytes and runs Global Laplacian blur analysis.
 */
export function analyzePngBytesBlur(
  bytes: Uint8Array,
  config?: Partial<LaplacianBlurConfig>,
): BlurAnalysisResult {
  const rgba = decodePngBytesToRgba(bytes);
  return analyzeGlobalLaplacianBlur(rgba, config);
}

/**
 * Decodes a PNG base64 payload (or data URI) and runs Global Laplacian blur analysis.
 */
export function analyzePngBase64Blur(
  base64: string,
  config?: Partial<LaplacianBlurConfig>,
): BlurAnalysisResult {
  const rgba = decodePngBase64ToRgba(base64);
  return analyzeGlobalLaplacianBlur(rgba, config);
}

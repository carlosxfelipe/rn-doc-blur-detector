import {
  type BlurLocale,
  resizeRgbaIfNeeded,
  type RgbaImageBuffer,
  toGrayscaleLuminance,
} from "./laplacian-blur-detector";

export type DocumentFramingProfile = "off" | "auto" | "a4" | "id-card";

export type ActiveFramingProfile = Exclude<DocumentFramingProfile, "off">;

export type FramingStatus = "good" | "warning" | "poor" | "insufficient";

export type FramingEdge = "top" | "right" | "bottom" | "left";

export interface DocumentFramingMessages {
  unavailableLabel: string;
  unavailableReason: string;
  insufficientLabel: string;
  insufficientReason: string;
  notDetectedLabel: string;
  notDetectedReason: string;
  notDetectedIssue: string;
  unusualAspectLabel: string;
  clippedLabel: string;
  poorLabel: string;
  warningLabel: string;
  goodLabel: string;
  fullPageGoodReason: string;
  fullPageAspectIssue: string;
  severeClippedIssue: string;
  minorClippedIssue: string;
  tooFarIssue: string;
  tiltedIssue: string;
  offCenterIssue: string;
  aspectMismatchIssue: string;
  goodReason: string;
  edgeTop: string;
  edgeRight: string;
  edgeBottom: string;
  edgeLeft: string;
  profileAuto: string;
  profileA4: string;
  profileIdCard: string;
}

export interface DocumentFramingConfig {
  profile: DocumentFramingProfile;
  locale: BlurLocale;
  messages?: Partial<DocumentFramingMessages>;
  maxAnalysisDim: number;
  minAreaCoverage: number;
  minEdgeMarginRatio: number;
  maxCenterOffsetRatio: number;
  maxSkewDegrees: number;
  minAspectRatio: number;
  maxAspectRatio: number;
}

export interface NormalizedBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DocumentFramingMetrics {
  boundingBox: NormalizedBoundingBox | null;
  areaCoverage: number;
  margins: Record<FramingEdge, number>;
  clippedEdges: FramingEdge[];
  centerOffset: number;
  aspectRatio: number;
  skewDegrees: number;
  isFullPageScan: boolean;
  elapsedMs: number;
}

export interface DocumentFramingResult {
  status: FramingStatus;
  profile: ActiveFramingProfile;
  label: string;
  reason: string;
  score: number;
  issues: string[];
  metrics: DocumentFramingMetrics;
}

interface EdgeStats {
  meanLum: number;
  stdLum: number;
  strongEdgeRatio: number;
}

interface SpanRange {
  start: number;
  end: number;
  totalEnergy: number;
}

interface BoxGeometry {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cx: number;
  cy: number;
  skewDegrees: number;
  principalAspect: number;
}

export const FRAMING_PROFILE_DEFAULTS: Record<
  ActiveFramingProfile,
  Omit<DocumentFramingConfig, "profile" | "locale" | "maxAnalysisDim">
> = {
  auto: {
    minAreaCoverage: 0.18,
    minEdgeMarginRatio: 0.005,
    maxCenterOffsetRatio: 0.28,
    maxSkewDegrees: 25,
    minAspectRatio: 1.04,
    maxAspectRatio: 2.35,
  },
  a4: {
    minAreaCoverage: 0.24,
    minEdgeMarginRatio: 0.005,
    maxCenterOffsetRatio: 0.26,
    maxSkewDegrees: 24,
    minAspectRatio: 1.06,
    maxAspectRatio: 2.05,
  },
  "id-card": {
    minAreaCoverage: 0.15,
    minEdgeMarginRatio: 0.005,
    maxCenterOffsetRatio: 0.28,
    maxSkewDegrees: 25,
    minAspectRatio: 1.1,
    maxAspectRatio: 2.15,
  },
};

export const FRAMING_MESSAGES_BY_LOCALE: Record<
  BlurLocale,
  DocumentFramingMessages
> = {
  "pt-BR": {
    unavailableLabel: "Enquadramento Indisponível",
    unavailableReason: "Buffer de imagem inválido ou vazio.",
    insufficientLabel: "Conteúdo Insuficiente",
    insufficientReason:
      "Imagem em branco ou sem contraste suficiente para identificar o documento.",
    notDetectedLabel: "Documento Não Detectado",
    notDetectedReason:
      "Não foi possível localizar o documento na imagem. Aproxime e use boa iluminação.",
    notDetectedIssue: "Baixo contraste de texto ou bordas na área central.",
    unusualAspectLabel: "Proporção Atípica",
    clippedLabel: "Documento Cortado",
    poorLabel: "Enquadramento Inadequado",
    warningLabel: "Ajuste de Enquadramento",
    goodLabel: "Enquadramento Adequado",
    fullPageGoodReason:
      "Documento digitalizado ou página completa com margens preservadas.",
    fullPageAspectIssue:
      "Proporção ({ratio}:1) diferente do esperado para {profile}.",
    severeClippedIssue:
      "Documento cortado na borda ({edges}). Afaste um pouco a câmera para mostrar os 4 cantos.",
    minorClippedIssue:
      "Pequena parte próxima ou fora da borda ({edges}). Ajuste levemente se algum dado estiver cortado.",
    tooFarIssue:
      "Documento muito distante ({pct}% do quadro). Aproxime a câmera.",
    tiltedIssue:
      "Documento bastante inclinado (~{deg}°). Se possível, alinhe um pouco mais ao quadro.",
    offCenterIssue: "Documento descentralizado. Centralize na área de captura.",
    aspectMismatchIssue:
      "Proporção detectada ({ratio}:1) fora do padrão esperado para {profile}.",
    goodReason:
      "Documento bem enquadrado ({pct}% do quadro, bordas preservadas).",
    edgeTop: "superior",
    edgeRight: "direita",
    edgeBottom: "inferior",
    edgeLeft: "esquerda",
    profileAuto: "documento",
    profileA4: "folha A4 / contrato",
    profileIdCard: "identidade",
  },
  en: {
    unavailableLabel: "Framing Unavailable",
    unavailableReason: "Invalid or empty image buffer.",
    insufficientLabel: "Insufficient Content",
    insufficientReason:
      "Blank image or insufficient contrast to locate a document.",
    notDetectedLabel: "Document Not Detected",
    notDetectedReason:
      "Could not locate a document in the image. Move closer with even lighting.",
    notDetectedIssue: "Low text or border contrast in the capture area.",
    unusualAspectLabel: "Unusual Aspect Ratio",
    clippedLabel: "Clipped Document",
    poorLabel: "Poor Framing",
    warningLabel: "Adjust Framing",
    goodLabel: "Good Framing",
    fullPageGoodReason: "Clean full-page scan or PDF with preserved margins.",
    fullPageAspectIssue:
      "Aspect ratio ({ratio}:1) differs from expected {profile}.",
    severeClippedIssue:
      "Document clipped at frame edge ({edges}). Move back slightly to capture all 4 corners.",
    minorClippedIssue:
      "Small part near or outside frame edge ({edges}). Adjust slightly if important content is cut off.",
    tooFarIssue: "Document too far ({pct}% of frame). Move closer.",
    tiltedIssue:
      "Document noticeably tilted (~{deg}°). Align closer to the frame if possible.",
    offCenterIssue: "Document off-center. Center it within the capture area.",
    aspectMismatchIssue:
      "Detected aspect ratio ({ratio}:1) outside expected range for {profile}.",
    goodReason: "Document well framed ({pct}% of frame, edges preserved).",
    edgeTop: "top",
    edgeRight: "right",
    edgeBottom: "bottom",
    edgeLeft: "left",
    profileAuto: "document",
    profileA4: "A4 sheet / contract",
    profileIdCard: "ID card",
  },
};

function resolveFramingMessages(
  locale: BlurLocale = "pt-BR",
  overrides?: Partial<DocumentFramingMessages>,
): DocumentFramingMessages {
  return {
    ...FRAMING_MESSAGES_BY_LOCALE[locale],
    ...overrides,
  };
}

function formatFramingMessage(
  template: string,
  params: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  );
}

function getEdgeLabel(
  messages: DocumentFramingMessages,
  edge: FramingEdge,
): string {
  switch (edge) {
    case "top":
      return messages.edgeTop;
    case "right":
      return messages.edgeRight;
    case "bottom":
      return messages.edgeBottom;
    case "left":
      return messages.edgeLeft;
  }
}

function getProfileLabel(
  messages: DocumentFramingMessages,
  profile: ActiveFramingProfile,
): string {
  switch (profile) {
    case "auto":
      return messages.profileAuto;
    case "a4":
      return messages.profileA4;
    case "id-card":
      return messages.profileIdCard;
  }
}

function nowMs(): number {
  const perf = (globalThis as { performance?: { now: () => number } })
    .performance;
  return perf ? perf.now() : Date.now();
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Resolves a framing profile or partial config into a complete `DocumentFramingConfig`.
 */
export function resolveFramingConfig(
  input?: DocumentFramingProfile | Partial<DocumentFramingConfig>,
  locale: BlurLocale = "pt-BR",
): DocumentFramingConfig {
  const profile: DocumentFramingProfile =
    typeof input === "string" ? input : (input?.profile ?? "auto");
  const activeProfile: ActiveFramingProfile =
    profile === "off" ? "auto" : profile;
  const defaults = FRAMING_PROFILE_DEFAULTS[activeProfile];
  const overrides = typeof input === "object" && input !== null ? input : {};

  return {
    profile,
    locale: overrides.locale ?? locale,
    messages: overrides.messages,
    maxAnalysisDim: overrides.maxAnalysisDim ?? 240,
    minAreaCoverage: overrides.minAreaCoverage ?? defaults.minAreaCoverage,
    minEdgeMarginRatio:
      overrides.minEdgeMarginRatio ?? defaults.minEdgeMarginRatio,
    maxCenterOffsetRatio:
      overrides.maxCenterOffsetRatio ?? defaults.maxCenterOffsetRatio,
    maxSkewDegrees: overrides.maxSkewDegrees ?? defaults.maxSkewDegrees,
    minAspectRatio: overrides.minAspectRatio ?? defaults.minAspectRatio,
    maxAspectRatio: overrides.maxAspectRatio ?? defaults.maxAspectRatio,
  };
}

function computeSobelGradient(
  lum: Float32Array,
  width: number,
  height: number,
): Uint8Array {
  const grad = new Uint8Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    const rowUp = (y - 1) * width;
    const row = y * width;
    const rowDn = (y + 1) * width;
    for (let x = 1; x < width - 1; x++) {
      const gx =
        -lum[rowUp + x - 1] +
        lum[rowUp + x + 1] -
        2 * lum[row + x - 1] +
        2 * lum[row + x + 1] -
        lum[rowDn + x - 1] +
        lum[rowDn + x + 1];
      const gy =
        -lum[rowUp + x - 1] -
        2 * lum[rowUp + x] -
        lum[rowUp + x + 1] +
        lum[rowDn + x - 1] +
        2 * lum[rowDn + x] +
        lum[rowDn + x + 1];
      grad[row + x] = Math.min(
        255,
        Math.round((Math.abs(gx) + Math.abs(gy)) * 0.25),
      );
    }
  }
  return grad;
}

function computeEdgeStats(
  lum: Float32Array,
  grad: Uint8Array,
  width: number,
  height: number,
): Record<FramingEdge, EdgeStats> {
  const strip = Math.max(2, Math.round(Math.min(width, height) * 0.025));

  const measureRegion = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): EdgeStats => {
    let sum = 0;
    let sqSum = 0;
    let strongEdges = 0;
    let count = 0;

    for (let y = y0; y < y1; y++) {
      const row = y * width;
      for (let x = x0; x < x1; x++) {
        const idx = row + x;
        const l = lum[idx];
        sum += l;
        sqSum += l * l;
        if (grad[idx] >= 28) strongEdges++;
        count++;
      }
    }

    if (count === 0) {
      return { meanLum: 0, stdLum: 0, strongEdgeRatio: 0 };
    }
    const mean = sum / count;
    const variance = Math.max(0, sqSum / count - mean * mean);
    return {
      meanLum: mean,
      stdLum: Math.sqrt(variance),
      strongEdgeRatio: strongEdges / count,
    };
  };

  return {
    top: measureRegion(0, 0, width, strip),
    bottom: measureRegion(0, height - strip, width, height),
    left: measureRegion(0, 0, strip, height),
    right: measureRegion(width - strip, 0, width, height),
  };
}

function smooth1D(values: Float32Array, radius: number): Float32Array {
  const n = values.length;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let count = 0;
    const lo = Math.max(0, i - radius);
    const hi = Math.min(n - 1, i + radius);
    for (let j = lo; j <= hi; j++) {
      sum += values[j];
      count++;
    }
    out[i] = count > 0 ? sum / count : 0;
  }
  return out;
}

function findDominantSpan(
  profile: Float32Array,
  maxGap: number,
  minThresh = 3.0,
  peakFactor = 0.16,
): SpanRange | null {
  const n = profile.length;
  if (n === 0) return null;

  let peak = 0;
  for (let i = 0; i < n; i++) {
    if (profile[i] > peak) peak = profile[i];
  }
  if (peak < 2) return null;

  // Avoid percentile floors because a wide document (>90% of axis) puts p10/p25 inside the document itself.
  const thresh = Math.max(minThresh, peak * peakFactor);

  let best: SpanRange | null = null;
  let i = 0;

  while (i < n) {
    if (profile[i] < thresh) {
      i++;
      continue;
    }

    const start = i;
    let end = i;
    let energy = profile[i];
    let gap = 0;
    i++;

    while (i < n) {
      if (profile[i] >= thresh) {
        end = i;
        energy += profile[i];
        gap = 0;
      } else {
        gap++;
        if (gap > maxGap) break;
      }
      i++;
    }

    if (!best || energy > best.totalEnergy) {
      best = { start, end, totalEnergy: energy };
    }
  }

  return best;
}

function matchesSurfaceRgb(
  rgba: Uint8Array | Uint8ClampedArray,
  pixelOffset: number,
  surface: { r: number; g: number; b: number },
  avgTol = 28,
  maxChannelTol = 38,
): boolean {
  const dr = Math.abs(rgba[pixelOffset] - surface.r);
  const dg = Math.abs(rgba[pixelOffset + 1] - surface.g);
  const db = Math.abs(rgba[pixelOffset + 2] - surface.b);
  return (dr + dg + db) / 3 <= avgTol && Math.max(dr, dg, db) <= maxChannelTol;
}

function medianOfSorted(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function estimateSurfaceColor(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { r: number; g: number; b: number } {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const ix0 = Math.max(0, Math.round(x0 + (x1 - x0) * 0.2));
  const ix1 = Math.min(width - 1, Math.round(x1 - (x1 - x0) * 0.2));
  const iy0 = Math.max(0, Math.round(y0 + (y1 - y0) * 0.2));
  const iy1 = Math.round(y1 - (y1 - y0) * 0.2);

  const stepY = Math.max(1, Math.floor((iy1 - iy0) / 16));
  const stepX = Math.max(1, Math.floor((ix1 - ix0) / 16));

  for (let y = iy0; y <= iy1; y += stepY) {
    for (let x = ix0; x <= ix1; x += stepX) {
      const p = (y * width + x) * 4;
      rs.push(rgba[p]);
      gs.push(rgba[p + 1]);
      bs.push(rgba[p + 2]);
    }
  }

  return {
    r: medianOfSorted(rs),
    g: medianOfSorted(gs),
    b: medianOfSorted(bs),
  };
}

function expandToDocumentMargins(
  rgba: Uint8Array | Uint8ClampedArray,
  grad: Uint8Array,
  width: number,
  height: number,
  spanX: SpanRange,
  spanY: SpanRange,
): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = spanX.start;
  let maxX = spanX.end;
  let minY = spanY.start;
  let maxY = spanY.end;

  const surface = estimateSurfaceColor(rgba, width, minX, minY, maxX, maxY);
  const maxExpand = Math.round(Math.min(width, height) * 0.35);

  const lineMatchesSurface = (
    fixedCoord: number,
    isRow: boolean,
    from: number,
    to: number,
  ): boolean => {
    let matches = 0;
    let strongBorder = 0;
    let total = 0;
    for (let k = from; k <= to; k++) {
      const x = isRow ? k : fixedCoord;
      const y = isRow ? fixedCoord : k;
      const idx = y * width + x;
      if (matchesSurfaceRgb(rgba, idx * 4, surface)) matches++;
      if (grad[idx] >= 26) strongBorder++;
      total++;
    }
    if (total === 0) return false;
    return matches / total >= 0.56 && strongBorder / total < 0.35;
  };

  for (let step = 0; step < maxExpand && minY > 0; step++) {
    if (!lineMatchesSurface(minY - 1, true, minX, maxX)) break;
    minY--;
  }
  for (let step = 0; step < maxExpand && maxY < height - 1; step++) {
    if (!lineMatchesSurface(maxY + 1, true, minX, maxX)) break;
    maxY++;
  }
  for (let step = 0; step < maxExpand && minX > 0; step++) {
    if (!lineMatchesSurface(minX - 1, false, minY, maxY)) break;
    minX--;
  }
  for (let step = 0; step < maxExpand && maxX < width - 1; step++) {
    if (!lineMatchesSurface(maxX + 1, false, minY, maxY)) break;
    maxX++;
  }

  return { minX, minY, maxX, maxY };
}

function locateDocumentBox(
  rgba: Uint8Array | Uint8ClampedArray,
  grad: Uint8Array,
  width: number,
  height: number,
): BoxGeometry | null {
  const rowEnergy = new Float32Array(height);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    let sum = 0;
    for (let x = 1; x < width - 1; x++) {
      const g = grad[row + x];
      sum += g >= 16 ? Math.min(48, g) : 0;
    }
    rowEnergy[y] = sum / Math.max(1, width - 2);
  }

  const smoothRows = smooth1D(rowEnergy, 2);
  const spanY = findDominantSpan(
    smoothRows,
    Math.max(3, Math.round(height * 0.05)),
    3.0,
    0.18,
  );
  if (!spanY || spanY.end - spanY.start + 1 < height * 0.08) {
    return null;
  }

  const colEnergy = new Float32Array(width);
  const bandHeight = Math.max(1, spanY.end - spanY.start + 1);
  for (let x = 1; x < width - 1; x++) {
    let sum = 0;
    for (let y = spanY.start; y <= spanY.end; y++) {
      const g = grad[y * width + x];
      sum += g >= 16 ? Math.min(48, g) : 0;
    }
    colEnergy[x] = sum / bandHeight;
  }

  const smoothCols = smooth1D(colEnergy, 2);
  const seedSpanX = findDominantSpan(
    smoothCols,
    Math.max(3, Math.round(width * 0.05)),
    2.5,
    0.15,
  );
  if (!seedSpanX || seedSpanX.end - seedSpanX.start + 1 < width * 0.05) {
    return null;
  }

  const coreSurface = estimateSurfaceColor(
    rgba,
    width,
    seedSpanX.start,
    spanY.start,
    seedSpanX.end,
    spanY.end,
  );
  const combinedCols = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    let surfCount = 0;
    for (let y = spanY.start; y <= spanY.end; y++) {
      if (matchesSurfaceRgb(rgba, (y * width + x) * 4, coreSurface)) {
        surfCount++;
      }
    }
    const surfRatio = surfCount / bandHeight;
    combinedCols[x] = Math.max(
      smoothCols[x],
      surfRatio >= 0.42 ? 8 + surfRatio * 12 : 0,
    );
  }

  const spanX = findDominantSpan(
    smooth1D(combinedCols, 1),
    Math.max(4, Math.round(width * 0.08)),
    5.0,
    0.16,
  );
  if (!spanX || spanX.end - spanX.start + 1 < width * 0.08) {
    return null;
  }

  const refinedRowEnergy = new Float32Array(height);
  const bandWidth = Math.max(1, spanX.end - spanX.start + 1);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    let surfCount = 0;
    for (let x = spanX.start; x <= spanX.end; x++) {
      const idx = row + x;
      const g = grad[idx];
      sum += g >= 16 ? Math.min(48, g) : 0;
      if (matchesSurfaceRgb(rgba, idx * 4, coreSurface)) {
        surfCount++;
      }
    }
    const avgGrad = sum / bandWidth;
    const surfRatio = surfCount / bandWidth;
    refinedRowEnergy[y] = Math.max(
      avgGrad,
      surfRatio >= 0.52 ? 5 + surfRatio * 8 : 0,
    );
  }
  const refinedSpanY =
    findDominantSpan(
      smooth1D(refinedRowEnergy, 1),
      Math.max(3, Math.round(height * 0.05)),
      4.5,
      0.16,
    ) ?? spanY;

  const { minX, minY, maxX, maxY } = expandToDocumentMargins(
    rgba,
    grad,
    width,
    height,
    spanX,
    refinedSpanY,
  );

  const surface = estimateSurfaceColor(rgba, width, minX, minY, maxX, maxY);
  let count = 0;
  let sumX = 0;
  let sumY = 0;
  const activePts: number[] = [];

  for (let y = minY; y <= maxY; y++) {
    const row = y * width;
    for (let x = minX; x <= maxX; x++) {
      const idx = row + x;
      if (grad[idx] >= 20 || matchesSurfaceRgb(rgba, idx * 4, surface)) {
        sumX += x;
        sumY += y;
        activePts.push(idx);
        count++;
      }
    }
  }

  if (count < 16) {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    return {
      minX,
      minY,
      maxX,
      maxY,
      cx,
      cy,
      skewDegrees: 0,
      principalAspect: Math.max(bw, bh) / Math.max(1, Math.min(bw, bh)),
    };
  }

  const cx = sumX / count;
  const cy = sumY / count;
  let mu20 = 0;
  let mu02 = 0;
  let mu11 = 0;

  for (let i = 0; i < activePts.length; i++) {
    const idx = activePts[i];
    const dx = (idx % width) - cx;
    const dy = Math.floor(idx / width) - cy;
    mu20 += dx * dx;
    mu02 += dy * dy;
    mu11 += dx * dy;
  }
  mu20 /= count;
  mu02 /= count;
  mu11 /= count;

  const common = Math.sqrt((mu20 - mu02) ** 2 + 4 * mu11 * mu11);
  const lambda1 = (mu20 + mu02 + common) / 2;
  const lambda2 = Math.max(1e-6, (mu20 + mu02 - common) / 2);
  const principalAspect = Math.sqrt(lambda1 / lambda2);

  const thetaRad = 0.5 * Math.atan2(2 * mu11, mu20 - mu02);
  const absDeg = Math.abs((thetaRad * 180) / Math.PI);
  const rawSkew = Math.min(absDeg, Math.abs(90 - absDeg));
  // PCA angle is ill-conditioned when the projected shape is nearly square/isotropic.
  const anisotropy = clamp01((principalAspect - 1.05) / 0.15);
  const skewDegrees = rawSkew * anisotropy;

  return {
    minX,
    minY,
    maxX,
    maxY,
    cx,
    cy,
    skewDegrees,
    principalAspect,
  };
}

type EdgeClipSeverity = "none" | "minor" | "major";

function measureBorderSurfaceContinuity(
  rgba: Uint8Array | Uint8ClampedArray,
  grad: Uint8Array,
  width: number,
  height: number,
  box: BoxGeometry,
): Record<FramingEdge, EdgeClipSeverity> {
  const surface = estimateSurfaceColor(
    rgba,
    width,
    box.minX,
    box.minY,
    box.maxX,
    box.maxY,
  );
  const rim = 2;

  const checkEdge = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): EdgeClipSeverity => {
    let surfMatch = 0;
    let innerEdgeActivity = 0;
    let total = 0;

    for (let y = y0; y <= y1; y++) {
      const row = y * width;
      for (let x = x0; x <= x1; x++) {
        const idx = row + x;
        if (matchesSurfaceRgb(rgba, idx * 4, surface, 28, 38)) surfMatch++;
        if (grad[idx] >= 30) innerEdgeActivity++;
        total++;
      }
    }
    if (total === 0) return "none";
    const surfRatio = surfMatch / total;
    const edgeRatio = innerEdgeActivity / total;
    if (surfRatio >= 0.72) {
      return "major";
    }
    if (surfRatio >= 0.58 || (surfRatio >= 0.45 && edgeRatio >= 0.14)) {
      return "minor";
    }
    return "none";
  };

  return {
    top: checkEdge(box.minX, 0, box.maxX, Math.min(height - 1, rim - 1)),
    bottom: checkEdge(
      box.minX,
      Math.max(0, height - rim),
      box.maxX,
      height - 1,
    ),
    left: checkEdge(0, box.minY, Math.min(width - 1, rim - 1), box.maxY),
    right: checkEdge(Math.max(0, width - rim), box.minY, width - 1, box.maxY),
  };
}

/**
 * Evaluates document framing (area coverage, border clipping, centering,
 * skew angle, and aspect ratio) from an RGBA pixel buffer.
 */
export function analyzeDocumentFraming(
  image: RgbaImageBuffer,
  userConfig?: DocumentFramingProfile | Partial<DocumentFramingConfig>,
): DocumentFramingResult {
  const t0 = nowMs();
  const cfg = resolveFramingConfig(userConfig);
  const activeProfile: ActiveFramingProfile =
    cfg.profile === "off" ? "auto" : cfg.profile;
  const messages = resolveFramingMessages(cfg.locale, cfg.messages);

  const emptyMetrics = (elapsedMs: number): DocumentFramingMetrics => ({
    boundingBox: null,
    areaCoverage: 0,
    margins: { top: 0, right: 0, bottom: 0, left: 0 },
    clippedEdges: [],
    centerOffset: 0,
    aspectRatio: 0,
    skewDegrees: 0,
    isFullPageScan: false,
    elapsedMs: roundTo(elapsedMs, 1),
  });

  if (
    image.width <= 0 ||
    image.height <= 0 ||
    image.data.length < image.width * image.height * 4
  ) {
    return {
      status: "insufficient",
      profile: activeProfile,
      label: messages.unavailableLabel,
      reason: messages.unavailableReason,
      score: 0,
      issues: [],
      metrics: emptyMetrics(nowMs() - t0),
    };
  }

  const prepared = resizeRgbaIfNeeded(image, cfg.maxAnalysisDim);
  const { width, height, data } = prepared;
  const { lum, contrast, stdDev } = toGrayscaleLuminance(data, width, height);

  if (width < 24 || height < 24 || contrast < 20 || stdDev < 4.5) {
    return {
      status: "insufficient",
      profile: activeProfile,
      label: messages.insufficientLabel,
      reason: messages.insufficientReason,
      score: 0,
      issues: [],
      metrics: emptyMetrics(nowMs() - t0),
    };
  }

  const grad = computeSobelGradient(lum, width, height);
  const edgeStats = computeEdgeStats(lum, grad, width, height);
  const edges: FramingEdge[] = ["top", "right", "bottom", "left"];

  const isFullPageScan = edges.every(
    (e) =>
      edgeStats[e].meanLum >= 180 &&
      edgeStats[e].stdLum < 22 &&
      edgeStats[e].strongEdgeRatio < 0.08,
  );

  if (isFullPageScan) {
    const aspectRatio = Math.max(width, height) / Math.min(width, height);
    const issues: string[] = [];
    let score = 100;

    if (
      activeProfile !== "auto" &&
      (aspectRatio < cfg.minAspectRatio || aspectRatio > cfg.maxAspectRatio)
    ) {
      score -= 25;
      issues.push(
        formatFramingMessage(messages.fullPageAspectIssue, {
          ratio: roundTo(aspectRatio),
          profile: getProfileLabel(messages, activeProfile),
        }),
      );
    }

    const status: FramingStatus = issues.length > 0 ? "warning" : "good";
    return {
      status,
      profile: activeProfile,
      label:
        status === "good" ? messages.goodLabel : messages.unusualAspectLabel,
      reason: issues[0] ?? messages.fullPageGoodReason,
      score,
      issues,
      metrics: {
        boundingBox: { x: 0, y: 0, width: 1, height: 1 },
        areaCoverage: 1,
        margins: { top: 0, right: 0, bottom: 0, left: 0 },
        clippedEdges: [],
        centerOffset: 0,
        aspectRatio: roundTo(aspectRatio),
        skewDegrees: 0,
        isFullPageScan: true,
        elapsedMs: roundTo(nowMs() - t0, 1),
      },
    };
  }

  const box = locateDocumentBox(data, grad, width, height);
  if (!box) {
    return {
      status: "poor",
      profile: activeProfile,
      label: messages.notDetectedLabel,
      reason: messages.notDetectedReason,
      score: 20,
      issues: [messages.notDetectedIssue],
      metrics: emptyMetrics(nowMs() - t0),
    };
  }

  const normX = box.minX / width;
  const normY = box.minY / height;
  const normW = (box.maxX - box.minX + 1) / width;
  const normH = (box.maxY - box.minY + 1) / height;

  const margins: Record<FramingEdge, number> = {
    top: clamp01(normY),
    left: clamp01(normX),
    bottom: clamp01(1 - (normY + normH)),
    right: clamp01(1 - (normX + normW)),
  };

  const borderContinuity = measureBorderSurfaceContinuity(
    data,
    grad,
    width,
    height,
    box,
  );
  const clippedEdges = edges.filter(
    (edge) =>
      margins[edge] <= cfg.minEdgeMarginRatio &&
      borderContinuity[edge] !== "none",
  );
  const majorClippedEdges = clippedEdges.filter(
    (edge) => borderContinuity[edge] === "major",
  );
  const minorClippedEdges = clippedEdges.filter(
    (edge) => borderContinuity[edge] === "minor",
  );

  const areaCoverage = clamp01(normW * normH);
  const normCx = box.cx / width;
  const normCy = box.cy / height;
  const centerOffset = Math.hypot(normCx - 0.5, normCy - 0.5);

  const bwPx = box.maxX - box.minX + 1;
  const bhPx = box.maxY - box.minY + 1;
  const bboxAspect = Math.max(bwPx, bhPx) / Math.max(1, Math.min(bwPx, bhPx));
  const aspectRatio = box.skewDegrees > 10 ? box.principalAspect : bboxAspect;

  const issues: string[] = [];
  let score = 100;

  const hasSevereClip =
    majorClippedEdges.length > 0 || minorClippedEdges.length >= 2;

  if (hasSevereClip) {
    score -= Math.min(
      55,
      majorClippedEdges.length * 25 + minorClippedEdges.length * 15,
    );
    const edgeNames = clippedEdges
      .map((e) => getEdgeLabel(messages, e))
      .join(", ");
    issues.push(
      formatFramingMessage(messages.severeClippedIssue, { edges: edgeNames }),
    );
  } else if (minorClippedEdges.length === 1) {
    score -= 12;
    const edgeNames = minorClippedEdges
      .map((e) => getEdgeLabel(messages, e))
      .join(", ");
    issues.push(
      formatFramingMessage(messages.minorClippedIssue, { edges: edgeNames }),
    );
  }

  if (areaCoverage < cfg.minAreaCoverage) {
    const deficit = (cfg.minAreaCoverage - areaCoverage) / cfg.minAreaCoverage;
    score -= Math.round(20 + deficit * 25);
    issues.push(
      formatFramingMessage(messages.tooFarIssue, {
        pct: Math.round(areaCoverage * 100),
      }),
    );
  }

  if (box.skewDegrees > cfg.maxSkewDegrees) {
    const excess = Math.min(1, (box.skewDegrees - cfg.maxSkewDegrees) / 25);
    score -= Math.round(10 + excess * 15);
    issues.push(
      formatFramingMessage(messages.tiltedIssue, {
        deg: Math.round(box.skewDegrees),
      }),
    );
  }

  if (centerOffset > cfg.maxCenterOffsetRatio) {
    score -= 12;
    issues.push(messages.offCenterIssue);
  }

  if (
    activeProfile !== "auto" &&
    clippedEdges.length === 0 &&
    (aspectRatio < cfg.minAspectRatio || aspectRatio > cfg.maxAspectRatio)
  ) {
    score -= 15;
    issues.push(
      formatFramingMessage(messages.aspectMismatchIssue, {
        ratio: roundTo(aspectRatio),
        profile: getProfileLabel(messages, activeProfile),
      }),
    );
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let status: FramingStatus = "good";
  if (
    hasSevereClip ||
    areaCoverage < cfg.minAreaCoverage * 0.72 ||
    score < 55
  ) {
    status = "poor";
  } else if (issues.length > 0 || score < 80) {
    status = "warning";
  }

  let label: string;
  if (status === "good") {
    label = messages.goodLabel;
  } else if (status === "warning") {
    label = messages.warningLabel;
  } else if (hasSevereClip) {
    label = messages.clippedLabel;
  } else {
    label = messages.poorLabel;
  }

  const reason =
    issues[0] ??
    formatFramingMessage(messages.goodReason, {
      pct: Math.round(areaCoverage * 100),
    });

  return {
    status,
    profile: activeProfile,
    label,
    reason,
    score,
    issues,
    metrics: {
      boundingBox: {
        x: roundTo(normX, 3),
        y: roundTo(normY, 3),
        width: roundTo(normW, 3),
        height: roundTo(normH, 3),
      },
      areaCoverage: roundTo(areaCoverage, 3),
      margins: {
        top: roundTo(margins.top, 3),
        right: roundTo(margins.right, 3),
        bottom: roundTo(margins.bottom, 3),
        left: roundTo(margins.left, 3),
      },
      clippedEdges,
      centerOffset: roundTo(centerOffset, 3),
      aspectRatio: roundTo(aspectRatio, 2),
      skewDegrees: roundTo(box.skewDegrees, 1),
      isFullPageScan: false,
      elapsedMs: roundTo(nowMs() - t0, 1),
    },
  };
}

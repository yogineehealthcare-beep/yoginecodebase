export type BannerAdaptationStatus =
  | 'matched'
  | 'adapted'
  | 'needs_manual_composition';

export interface BannerAdaptationAnalysis {
  status: BannerAdaptationStatus;
  originalWidth: number;
  originalHeight: number;
  originalRatio: number;
  trimmedWidth: number;
  trimmedHeight: number;
  hadBlankPanels: boolean;
  targetWidth: number;
  targetHeight: number;
  targetRatio: number;
  adaptedWidth?: number;
  adaptedHeight?: number;
  adaptedRatio?: number;
  adaptedPreviewUrl?: string;
  adaptedBlob?: Blob;
  canAdapt: boolean;
  needsManualComposition: boolean;
  reason: string;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Unable to load image pixels for analysis (${src})`));
    img.src = src;
  });
}

function isBlankWhiteOrTransparent(r: number, g: number, b: number, a: number): boolean {
  if (a <= 12) return true;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return min >= 246 && max - min <= 10;
}

function lum(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * Inspects outer boundary strips along the extension axis to verify whether only
 * natural background pixels exist near the border (safe to extend seamlessly) or
 * foreground subjects/text/portraits are flush against the edge (flag for manual composition).
 */
function checkEdgeBackgroundSafety(
  data: Uint8ClampedArray,
  imgW: number,
  _imgH: number,
  cropX: number,
  cropY: number,
  trimW: number,
  trimH: number,
  axis: 'horizontal' | 'vertical',
): { safe: boolean; reason?: string } {
  const sampleBand = 8;

  if (axis === 'horizontal') {
    const yStart = 0;
    const yEnd = trimH;
    for (const side of ['left', 'right'] as const) {
      let sharpEdgeCount = 0;
      const colRanges: number[] = [];
      for (let step = 0; step < sampleBand; step++) {
        const x = side === 'left' ? cropX + step : cropX + trimW - 1 - step;
        let minL = 255;
        let maxL = 0;
        let stepGrad = 0;
        for (let y = yStart; y < yEnd; y++) {
          const idx = ((cropY + y) * imgW + x) * 4;
          const L = lum(data[idx], data[idx + 1], data[idx + 2]);
          if (L < minL) minL = L;
          if (L > maxL) maxL = L;
          if (y > yStart + 1) {
            const pIdx = ((cropY + y - 2) * imgW + x) * 4;
            const prevL = lum(data[pIdx], data[pIdx + 1], data[pIdx + 2]);
            if (Math.abs(L - prevL) > 22) {
              stepGrad++;
            }
          }
        }
        colRanges.push(maxL - minL);
        if (step < 3 && stepGrad > (yEnd - yStart) * 0.06) {
          sharpEdgeCount++;
        }
      }

      const outerMaxRange = Math.max(...colRanges.slice(0, 3));
      // Reject high-contrast edges or foliage bordering left/right frame to avoid horizontal streaking
      if (sharpEdgeCount >= 2 || outerMaxRange > 85) {
        return {
          safe: false,
          reason: `Foreground elements or multi-tone foliage touch the ${side} border of the artwork.`,
        };
      }
    }
    return { safe: true };
  }

  // Vertical safety check (top/bottom edges)
  const xStart = 0;
  const xEnd = trimW;
  for (const side of ['top', 'bottom'] as const) {
    let sharpCount = 0;
    let maxRowRange = 0;
    for (let step = 0; step < sampleBand; step++) {
      const y = side === 'top' ? cropY + step : cropY + trimH - 1 - step;
      let minL = 255;
      let maxL = 0;
      let gradHits = 0;
      for (let x = xStart; x < xEnd; x++) {
        const idx = (y * imgW + (cropX + x)) * 4;
        const L = lum(data[idx], data[idx + 1], data[idx + 2]);
        if (L < minL) minL = L;
        if (L > maxL) maxL = L;
        if (x > xStart + 1) {
          const pIdx = (y * imgW + (cropX + x - 2)) * 4;
          const prevL = lum(data[pIdx], data[pIdx + 1], data[pIdx + 2]);
          if (Math.abs(L - prevL) > 22) gradHits++;
        }
      }
      if (step < 3) {
        maxRowRange = Math.max(maxRowRange, maxL - minL);
        if (gradHits > (xEnd - xStart) * 0.06) sharpCount++;
      }
    }
    if (sharpCount >= 2 || maxRowRange > 90) {
      return {
        safe: false,
        reason: `Foreground content touches the ${side} edge of the banner.`,
      };
    }
  }

  return { safe: true };
}

export async function analyzeAndAdaptBannerImage(
  imageUrl: string,
  detectedContainerWidth: number,
  detectedContainerHeight: number,
  preferredMime = 'image/png',
): Promise<BannerAdaptationAnalysis> {
  const img = await loadImageElement(imageUrl);
  const origW = img.naturalWidth;
  const origH = img.naturalHeight;
  const origRatio = origW / Math.max(1, origH);
  const targetRatio = detectedContainerWidth / Math.max(1, detectedContainerHeight);

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = origW;
  srcCanvas.height = origH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) {
    throw new Error('Browser canvas 2D context unavailable.');
  }
  srcCtx.drawImage(img, 0, 0);
  const srcData = srcCtx.getImageData(0, 0, origW, origH).data;

  // 1. Detect accidental uniform solid-white or transparent blank margins (>= 6px)
  const isColBlank = (x: number) => {
    let blank = 0;
    for (let y = 0; y < origH; y += 2) {
      const idx = (y * origW + x) * 4;
      if (isBlankWhiteOrTransparent(srcData[idx], srcData[idx + 1], srcData[idx + 2], srcData[idx + 3])) {
        blank++;
      }
    }
    return blank / Math.ceil(origH / 2) >= 0.985;
  };
  const isRowBlank = (y: number, x0: number, x1: number) => {
    let blank = 0;
    let total = 0;
    for (let x = x0; x <= x1; x += 2) {
      const idx = (y * origW + x) * 4;
      total++;
      if (isBlankWhiteOrTransparent(srcData[idx], srcData[idx + 1], srcData[idx + 2], srcData[idx + 3])) {
        blank++;
      }
    }
    return total > 0 && blank / total >= 0.985;
  };

  let trimL = 0;
  while (trimL < origW * 0.3 && isColBlank(trimL)) trimL++;
  let trimR = origW - 1;
  while (trimR > trimL + 20 && isColBlank(trimR)) trimR--;
  if (trimL < 6) trimL = 0;
  if (origW - 1 - trimR < 6) trimR = origW - 1;

  let trimT = 0;
  while (trimT < origH * 0.25 && isRowBlank(trimT, trimL, trimR)) trimT++;
  let trimB = origH - 1;
  while (trimB > trimT + 20 && isRowBlank(trimB, trimL, trimR)) trimB--;
  if (trimT < 6) trimT = 0;
  if (origH - 1 - trimB < 6) trimB = origH - 1;

  const trimW = trimR - trimL + 1;
  const trimH = trimB - trimT + 1;
  const trimRatio = trimW / Math.max(1, trimH);
  const hadBlankPanels = trimL > 0 || trimR < origW - 1 || trimT > 0 || trimB < origH - 1;

  // Already fits container within tolerance & no blank sidebars
  if (!hadBlankPanels && Math.abs(trimRatio - targetRatio) / targetRatio <= 0.05) {
    return {
      status: 'matched',
      originalWidth: origW,
      originalHeight: origH,
      originalRatio: origRatio,
      trimmedWidth: trimW,
      trimmedHeight: trimH,
      hadBlankPanels: false,
      targetWidth: detectedContainerWidth,
      targetHeight: detectedContainerHeight,
      targetRatio,
      canAdapt: false,
      needsManualComposition: false,
      reason: `Original image (${origW}×${origH} px, ${origRatio.toFixed(2)}:1) matches the detected container (${targetRatio.toFixed(2)}:1).`,
    };
  }

  // Compute exact container-matched output dimensions without scaling or cropping artwork
  const axis: 'horizontal' | 'vertical' = trimRatio < targetRatio ? 'horizontal' : 'vertical';
  const newW = axis === 'horizontal' ? Math.max(trimW, Math.round(trimH * targetRatio)) : trimW;
  const newH = axis === 'vertical' ? Math.max(trimH, Math.round(trimW / targetRatio)) : trimH;
  const expansion = Math.max(newW / trimW, newH / trimH);

  // Check if extreme aspect transformation (> 1.72x, e.g., portrait mobile poster into landscape hero)
  if (expansion > 1.72) {
    return {
      status: 'needs_manual_composition',
      originalWidth: origW,
      originalHeight: origH,
      originalRatio: origRatio,
      trimmedWidth: trimW,
      trimmedHeight: trimH,
      hadBlankPanels,
      targetWidth: detectedContainerWidth,
      targetHeight: detectedContainerHeight,
      targetRatio,
      canAdapt: false,
      needsManualComposition: true,
      reason: `Original image (${origW}×${origH} px, ${origRatio.toFixed(2)}:1) differs too sharply from the ${targetRatio.toFixed(2)}:1 container (${expansion.toFixed(2)}× expansion needed). Flagged for manual composition so foreground text and bottle remain legible.`,
    };
  }

  const edgeCheck = checkEdgeBackgroundSafety(
    srcData,
    origW,
    origH,
    trimL,
    trimT,
    trimW,
    trimH,
    axis,
  );

  if (!edgeCheck.safe) {
    return {
      status: 'needs_manual_composition',
      originalWidth: origW,
      originalHeight: origH,
      originalRatio: origRatio,
      trimmedWidth: trimW,
      trimmedHeight: trimH,
      hadBlankPanels,
      targetWidth: detectedContainerWidth,
      targetHeight: detectedContainerHeight,
      targetRatio,
      canAdapt: false,
      needsManualComposition: true,
      reason: hadBlankPanels
        ? `Detected blank outer panels (${origW}×${origH} -> ${trimW}×${trimH} px), and ${edgeCheck.reason} Cannot extend background cleanly without visual seams; flagged for manual composition.`
        : `${edgeCheck.reason} Cannot seamlessly extend natural background without leaving a visual seam; flagged for manual composition.`,
    };
  }

  // Seamless natural background outpainting on canvas (no crop, no stretch, no blur, no blank panels)
  const outCanvas = document.createElement('canvas');
  outCanvas.width = newW;
  outCanvas.height = newH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Failed to create output canvas context.');
  }

  const outImage = outCtx.createImageData(newW, newH);
  const out = outImage.data;

  const padLeft = Math.floor((newW - trimW) / 2);
  const padTop = Math.floor((newH - trimH) / 2);
  const stripDepth = 28;

  if (axis === 'horizontal') {
    const padRight = newW - trimW - padLeft;
    // Precompute smooth outer row background tones for left & right strips
    const leftTone = new Float32Array(trimH * 3);
    const rightTone = new Float32Array(trimH * 3);
    const sampleCols = Math.min(20, Math.floor(trimW * 0.04));

    for (let y = 0; y < trimH; y++) {
      let lr = 0;
      let lg = 0;
      let lb = 0;
      let rr = 0;
      let rg = 0;
      let rb = 0;
      for (let s = 0; s < sampleCols; s++) {
        const li = ((trimT + y) * origW + (trimL + s)) * 4;
        const ri = ((trimT + y) * origW + (trimR - s)) * 4;
        lr += srcData[li];
        lg += srcData[li + 1];
        lb += srcData[li + 2];
        rr += srcData[ri];
        rg += srcData[ri + 1];
        rb += srcData[ri + 2];
      }
      leftTone[y * 3] = lr / sampleCols;
      leftTone[y * 3 + 1] = lg / sampleCols;
      leftTone[y * 3 + 2] = lb / sampleCols;
      rightTone[y * 3] = rr / sampleCols;
      rightTone[y * 3 + 1] = rg / sampleCols;
      rightTone[y * 3 + 2] = rb / sampleCols;
    }

    for (let y = 0; y < trimH; y++) {
      // Fill Left extended area seamlessly with cosine-feathered reflection -> smooth row ambiance
      for (let dx = 0; dx < padLeft; dx++) {
        const distFromSeam = padLeft - 1 - dx;
        const reflectCol = Math.min(trimW - 1, distFromSeam % (stripDepth * 2));
        const refIdx = ((trimT + y) * origW + (trimL + reflectCol)) * 4;
        const tBlend = distFromSeam < stripDepth ? 0.5 * (1 + Math.cos((distFromSeam / stripDepth) * Math.PI)) : 0;
        const tr = leftTone[y * 3];
        const tg = leftTone[y * 3 + 1];
        const tb = leftTone[y * 3 + 2];

        const outIdx = (y * newW + dx) * 4;
        out[outIdx] = Math.round(srcData[refIdx] * tBlend + tr * (1 - tBlend));
        out[outIdx + 1] = Math.round(srcData[refIdx + 1] * tBlend + tg * (1 - tBlend));
        out[outIdx + 2] = Math.round(srcData[refIdx + 2] * tBlend + tb * (1 - tBlend));
        out[outIdx + 3] = 255;
      }

      // Copy untouched crisp trimmed artwork 1:1
      for (let x = 0; x < trimW; x++) {
        const sIdx = ((trimT + y) * origW + (trimL + x)) * 4;
        const dIdx = (y * newW + (padLeft + x)) * 4;
        out[dIdx] = srcData[sIdx];
        out[dIdx + 1] = srcData[sIdx + 1];
        out[dIdx + 2] = srcData[sIdx + 2];
        out[dIdx + 3] = srcData[sIdx + 3];
      }

      // Fill Right extended area seamlessly
      for (let dx = 0; dx < padRight; dx++) {
        const reflectOffset = Math.min(trimW - 1, dx % (stripDepth * 2));
        const refIdx = ((trimT + y) * origW + (trimR - reflectOffset)) * 4;
        const tBlend = dx < stripDepth ? 0.5 * (1 + Math.cos((dx / stripDepth) * Math.PI)) : 0;
        const tr = rightTone[y * 3];
        const tg = rightTone[y * 3 + 1];
        const tb = rightTone[y * 3 + 2];

        const outIdx = (y * newW + (padLeft + trimW + dx)) * 4;
        out[outIdx] = Math.round(srcData[refIdx] * tBlend + tr * (1 - tBlend));
        out[outIdx + 1] = Math.round(srcData[refIdx + 1] * tBlend + tg * (1 - tBlend));
        out[outIdx + 2] = Math.round(srcData[refIdx + 2] * tBlend + tb * (1 - tBlend));
        out[outIdx + 3] = 255;
      }
    }
  } else {
    const padBottom = newH - trimH - padTop;
    // Sample outermost 2 border rows smoothed horizontally + clean outer corner tone for natural shadow falloff
    const edgeRows = Math.min(2, trimH);
    const topTone = new Float32Array(trimW * 3);
    const botTone = new Float32Array(trimW * 3);
    const cornerSpan = Math.max(8, Math.floor(trimW * 0.08));

    const avgCornerRow = (yBase: number, dir: 1 | -1): [number, number, number] => {
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (let s = 0; s < edgeRows; s++) {
        const y = yBase + s * dir;
        for (let x = 0; x < trimW; x++) {
          if (x >= cornerSpan && x < trimW - cornerSpan) continue;
          const i = (y * origW + (trimL + x)) * 4;
          r += srcData[i];
          g += srcData[i + 1];
          b += srcData[i + 2];
          count++;
        }
      }
      return [r / Math.max(1, count), g / Math.max(1, count), b / Math.max(1, count)];
    };

    const [topCornerR, topCornerG, topCornerB] = avgCornerRow(trimT, 1);
    const [botCornerR, botCornerG, botCornerB] = avgCornerRow(trimB, -1);

    for (let x = 0; x < trimW; x++) {
      let tr = 0;
      let tg = 0;
      let tb = 0;
      let br = 0;
      let bg = 0;
      let bb = 0;
      let cnt = 0;
      const xMin = Math.max(0, x - 3);
      const xMax = Math.min(trimW - 1, x + 3);
      for (let s = 0; s < edgeRows; s++) {
        for (let xx = xMin; xx <= xMax; xx++) {
          const ti = ((trimT + s) * origW + (trimL + xx)) * 4;
          const bi = ((trimB - s) * origW + (trimL + xx)) * 4;
          tr += srcData[ti];
          tg += srcData[ti + 1];
          tb += srcData[ti + 2];
          br += srcData[bi];
          bg += srcData[bi + 1];
          bb += srcData[bi + 2];
          cnt++;
        }
      }
      topTone[x * 3] = tr / cnt;
      topTone[x * 3 + 1] = tg / cnt;
      topTone[x * 3 + 2] = tb / cnt;
      botTone[x * 3] = br / cnt;
      botTone[x * 3 + 1] = bg / cnt;
      botTone[x * 3 + 2] = bb / cnt;
    }

    const fadeDistTop = Math.max(12, Math.min(28, padTop));
    for (let dy = 0; dy < padTop; dy++) {
      const dist = padTop - 1 - dy;
      const tEdge = dist < fadeDistTop ? 0.5 * (1 + Math.cos((dist / fadeDistTop) * Math.PI)) : 0;
      for (let x = 0; x < trimW; x++) {
        // Blend smoothly from topTone[x] at dist=0 into outer background (preserving uniform top panel look without leaf echoes)
        const targetR = topCornerR * 0.45 + topTone[x * 3] * 0.55;
        const targetG = topCornerG * 0.45 + topTone[x * 3 + 1] * 0.55;
        const targetB = topCornerB * 0.45 + topTone[x * 3 + 2] * 0.55;
        const oIdx = (dy * newW + x) * 4;
        out[oIdx] = Math.round(topTone[x * 3] * tEdge + targetR * (1 - tEdge));
        out[oIdx + 1] = Math.round(topTone[x * 3 + 1] * tEdge + targetG * (1 - tEdge));
        out[oIdx + 2] = Math.round(topTone[x * 3 + 2] * tEdge + targetB * (1 - tEdge));
        out[oIdx + 3] = 255;
      }
    }

    for (let y = 0; y < trimH; y++) {
      for (let x = 0; x < trimW; x++) {
        const sIdx = ((trimT + y) * origW + (trimL + x)) * 4;
        const oIdx = ((padTop + y) * newW + x) * 4;
        out[oIdx] = srcData[sIdx];
        out[oIdx + 1] = srcData[sIdx + 1];
        out[oIdx + 2] = srcData[sIdx + 2];
        out[oIdx + 3] = srcData[sIdx + 3];
      }
    }

    const fadeDistBot = Math.max(14, Math.min(34, padBottom));
    for (let dy = 0; dy < padBottom; dy++) {
      const tEdge = dy < fadeDistBot ? 0.5 * (1 + Math.cos((dy / fadeDistBot) * Math.PI)) : 0;
      for (let x = 0; x < trimW; x++) {
        // Fade soft drop shadow naturally into pure clean corner backdrop color
        const oIdx = ((padTop + trimH + dy) * newW + x) * 4;
        out[oIdx] = Math.round(botTone[x * 3] * tEdge + botCornerR * (1 - tEdge));
        out[oIdx + 1] = Math.round(botTone[x * 3 + 1] * tEdge + botCornerG * (1 - tEdge));
        out[oIdx + 2] = Math.round(botTone[x * 3 + 2] * tEdge + botCornerB * (1 - tEdge));
        out[oIdx + 3] = 255;
      }
    }
  }

  outCtx.putImageData(outImage, 0, 0);

  const mimeOut = preferredMime === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode adapted image'))),
      mimeOut,
      0.95,
    );
  });

  const adaptedPreviewUrl = URL.createObjectURL(blob);
  const adaptedRatio = newW / newH;

  return {
    status: 'adapted',
    originalWidth: origW,
    originalHeight: origH,
    originalRatio: origRatio,
    trimmedWidth: trimW,
    trimmedHeight: trimH,
    hadBlankPanels,
    targetWidth: detectedContainerWidth,
    targetHeight: detectedContainerHeight,
    targetRatio,
    adaptedWidth: newW,
    adaptedHeight: newH,
    adaptedRatio,
    adaptedPreviewUrl,
    adaptedBlob: blob,
    canAdapt: true,
    needsManualComposition: false,
    reason: hadBlankPanels
      ? `Removed empty solid/transparent side panels (${origW}×${origH} -> ${trimW}×${trimH} px) and seamlessly extended natural background to ${newW}×${newH} px (${adaptedRatio.toFixed(2)}:1).`
      : `Seamlessly extended natural background from ${origW}×${origH} px (${origRatio.toFixed(2)}:1) to ${newW}×${newH} px (${adaptedRatio.toFixed(2)}:1) with original artwork preserved.`,
  };
}

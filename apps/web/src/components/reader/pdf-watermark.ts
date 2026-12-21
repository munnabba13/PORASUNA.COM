"use client";

export type CanvasWatermarkMode = "android_heavy" | "ios_light";

export interface DrawHeavyWatermarkOptions {
  lines: string[];
  cssWidth: number;
  cssHeight: number;
  /** Optional angle in radians (defaults to ~ -28 degrees). */
  angleRad?: number;
  /** `"android_heavy"` (~46-54% opacity + bands) or `"ios_light"` (~8-12% opacity, clean). */
  mode?: CanvasWatermarkMode;
}

/**
 * Draws a diagonal forensic watermark directly onto the PDF page `<canvas>` pixels so
 * removing/hiding DOM overlays cannot clean the page.
 *
 * - `"android_heavy"`: dense ~46-54% opacity alternating crimson/slate text + crossing bands
 *   (Android "Desktop site" bypass deterrent).
 * - `"ios_light"`: balanced ~15-18% opacity well-spaced text with no heavy bands (iPhone/iPad
 *   forensic traceability & gentle deterrent while staying readable).
 *
 * Designed for light source PDF canvases (including when CSS `invert()` is active in dark mode,
 * which flips dark marks into light marks with preserved contrast).
 */
export function drawHeavyWatermarkOnCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  options: DrawHeavyWatermarkOptions
): void {
  const lines = options.lines.map((l) => l.trim()).filter(Boolean);
  if (!lines.length || canvasWidth <= 0 || canvasHeight <= 0) {
    return;
  }

  const mode: CanvasWatermarkMode = options.mode || "android_heavy";
  const isLight = mode === "ios_light";

  const dpr =
    options.cssWidth > 0 ? Math.max(1, canvasWidth / options.cssWidth) : 1;
  const cssW = options.cssWidth > 0 ? options.cssWidth : canvasWidth / dpr;
  const cssH = options.cssHeight > 0 ? options.cssHeight : canvasHeight / dpr;

  const primaryFontSize = isLight
    ? Math.max(10.5, Math.min(14.5, cssW * 0.02))
    : Math.max(12, Math.min(20, cssW * 0.028));
  const secondaryFontSize = isLight
    ? Math.max(9.5, primaryFontSize * 0.86)
    : Math.max(10.5, primaryFontSize * 0.82);
  const lineGap = primaryFontSize * (isLight ? 1.32 : 1.28);
  const angle = options.angleRad ?? -0.49; // ~ -28deg

  const colStep = isLight
    ? Math.max(290, cssW * 0.56)
    : Math.max(200, cssW * 0.44);
  const rowStep = isLight
    ? Math.max(150, lines.length * lineGap + 68)
    : Math.max(92, lines.length * lineGap + 24);
  const diag = Math.hypot(cssW, cssH);

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.translate(cssW / 2, cssH / 2);
  ctx.rotate(angle);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (!isLight) {
    // 1. Translucent diagonal deterrent bands to disrupt clean reading/cropping
    const bandStep = Math.max(110, rowStep * 1.05);
    const bandHeight = Math.max(22, primaryFontSize * 1.55);
    ctx.fillStyle = "rgba(153, 27, 27, 0.14)";
    for (let y = -diag; y <= diag; y += bandStep) {
      ctx.fillRect(-diag, y - bandHeight / 2, diag * 2, bandHeight);
    }

    // 2. Subtle cross-hatch lines for anti-inpainting texture
    ctx.strokeStyle = "rgba(15, 23, 42, 0.18)";
    ctx.lineWidth = 1;
    for (let y = -diag; y <= diag; y += bandStep / 2) {
      ctx.beginPath();
      ctx.moveTo(-diag, y);
      ctx.lineTo(diag, y);
      ctx.stroke();
    }
  }

  // 3. Tiled forensic text (light ~8-12% for iOS, heavy ~46-54% for Android Desktop site)
  let rowIndex = 0;
  for (let y = -diag; y <= diag; y += rowStep) {
    const xShift = rowIndex % 2 === 0 ? 0 : colStep / 2;
    let colIndex = 0;
    for (let x = -diag; x <= diag; x += colStep) {
      const useCrimson = (rowIndex + colIndex) % 2 === 0;
      const blockHeight = (lines.length - 1) * lineGap;
      const startY = y - blockHeight / 2;

      lines.forEach((line, idx) => {
        const isCta = idx === 0;
        const size = isCta ? primaryFontSize : secondaryFontSize;
        ctx.font = `${isLight ? (isCta ? 600 : 500) : isCta ? 800 : 700} ${size}px "Hind Siliguri", "Noto Sans Bengali", sans-serif`;
        if (isLight) {
          ctx.fillStyle = useCrimson
            ? isCta
              ? "rgba(153, 27, 27, 0.17)"
              : "rgba(127, 29, 29, 0.15)"
            : isCta
            ? "rgba(15, 23, 42, 0.18)"
            : "rgba(30, 41, 59, 0.15)";
        } else {
          ctx.fillStyle = useCrimson
            ? isCta
              ? "rgba(153, 27, 27, 0.54)"
              : "rgba(127, 29, 29, 0.48)"
            : isCta
            ? "rgba(15, 23, 42, 0.52)"
            : "rgba(30, 41, 59, 0.46)";
        }
        ctx.fillText(line, x + xShift, startY + idx * lineGap);
      });
      colIndex += 1;
    }
    rowIndex += 1;
  }

  ctx.restore();
}

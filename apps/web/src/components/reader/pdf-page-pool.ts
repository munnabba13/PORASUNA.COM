import type { ReaderTheme } from "./reader-preferences";

export interface PooledPdfPage {
  canvas: HTMLCanvasElement;
  cssWidth: number;
  cssHeight: number;
}

export interface PdfRenderParams {
  dpr: number;
  background: string;
  unscaledViewport: any;
  renderViewport: any;
}

const MAX_POOL_ENTRIES = 12;
const docPoolRegistry = new WeakMap<object, Map<string, PooledPdfPage>>();

function getDocPool(pdfDoc: object): Map<string, PooledPdfPage> {
  let pool = docPoolRegistry.get(pdfDoc);
  if (!pool) {
    pool = new Map<string, PooledPdfPage>();
    docPoolRegistry.set(pdfDoc, pool);
  }
  return pool;
}

function releaseCanvasBuffer(canvas: HTMLCanvasElement): void {
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {}
}

/** Deterministic key combining page index and active visual rendering parameters. */
export function buildPdfPageCacheKey(
  pageNumber: number,
  scale: number,
  theme: ReaderTheme,
  crispVector: boolean
): string {
  return `${pageNumber}|${scale.toFixed(2)}|${theme}|${crispVector ? 1 : 0}`;
}

/** Shared viewport & DPR math used by both live page rendering and background warming. */
export function computePdfRenderParams(
  page: any,
  scale: number,
  theme: ReaderTheme,
  crispVector: boolean
): PdfRenderParams {
  const baseDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  const dpr = crispVector ? Math.min(3.5, Math.max(baseDpr * 1.6, 2.2)) : baseDpr;
  const background =
    theme === "sepia"
      ? "#fbf0d9"
      : theme === "ash"
      ? "#f1f4f8"
      : theme === "sage"
      ? "#eaf2ec"
      : "#ffffff";
  return {
    dpr,
    background,
    unscaledViewport: page.getViewport({ scale }),
    renderViewport: page.getViewport({ scale: scale * dpr }),
  };
}

export function getPooledPdfPage(pdfDoc: any, cacheKey: string): PooledPdfPage | null {
  if (!pdfDoc || typeof pdfDoc !== "object") return null;
  const pool = getDocPool(pdfDoc);
  const entry = pool.get(cacheKey);
  if (!entry) return null;

  // Promote key as most-recently-used
  pool.delete(cacheKey);
  pool.set(cacheKey, entry);
  return entry;
}

export function storePooledPdfPage(
  pdfDoc: any,
  cacheKey: string,
  sourceCanvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number
): void {
  if (!pdfDoc || typeof pdfDoc !== "object" || typeof document === "undefined") return;
  if (sourceCanvas.width === 0 || sourceCanvas.height === 0) return;

  const pool = getDocPool(pdfDoc);
  const existing = pool.get(cacheKey);
  if (existing) {
    releaseCanvasBuffer(existing.canvas);
    pool.delete(cacheKey);
  }

  // Clone into an independent offscreen canvas so DOM unmount never blanks the cache
  const snapshot = document.createElement("canvas");
  snapshot.width = sourceCanvas.width;
  snapshot.height = sourceCanvas.height;
  const ctx = snapshot.getContext("2d", { alpha: true });
  if (!ctx) return;
  ctx.drawImage(sourceCanvas, 0, 0);

  pool.set(cacheKey, {
    canvas: snapshot,
    cssWidth,
    cssHeight,
  });

  // Enforce bounded memory footprint via LRU eviction
  while (pool.size > MAX_POOL_ENTRIES) {
    const oldestKey = pool.keys().next().value;
    if (oldestKey === undefined) break;
    const oldest = pool.get(oldestKey);
    pool.delete(oldestKey);
    if (oldest) releaseCanvasBuffer(oldest.canvas);
  }
}

export function clearPdfPagePool(pdfDoc: any): void {
  if (!pdfDoc || typeof pdfDoc !== "object") return;
  const pool = docPoolRegistry.get(pdfDoc);
  if (!pool) return;
  pool.forEach((entry) => releaseCanvasBuffer(entry.canvas));
  pool.clear();
}

/**
 * Quietly pre-renders nearby pages into the LRU canvas pool so scrolling up/down
 * or turning pages in Flip/Spread modes displays crisp pages without loading spinners.
 */
export async function warmPdfPagesPool(
  pdfDoc: any,
  pageNumbers: number[],
  opts: { scale: number; theme: ReaderTheme; crispVector: boolean },
  isCancelled: () => boolean
): Promise<void> {
  if (!pdfDoc || typeof pdfDoc.getPage !== "function" || typeof document === "undefined") {
    return;
  }

  const totalPages = Number(pdfDoc.numPages || 0);
  for (const pageNum of pageNumbers) {
    if (isCancelled()) return;
    if (pageNum < 1 || pageNum > totalPages) continue;

    const cacheKey = buildPdfPageCacheKey(pageNum, opts.scale, opts.theme, opts.crispVector);
    if (getPooledPdfPage(pdfDoc, cacheKey)) continue;

    let page: any = null;
    const offscreen = document.createElement("canvas");
    try {
      page = await pdfDoc.getPage(pageNum);
      if (isCancelled()) return;

      const { background, unscaledViewport, renderViewport } = computePdfRenderParams(
        page,
        opts.scale,
        opts.theme,
        opts.crispVector
      );
      offscreen.width = renderViewport.width;
      offscreen.height = renderViewport.height;
      const ctx = offscreen.getContext("2d", { alpha: true });
      if (!ctx) continue;

      const task = page.render({
        canvasContext: ctx,
        viewport: renderViewport,
        intent: "display",
        background,
      });
      await task.promise;
      if (isCancelled()) return;

      storePooledPdfPage(
        pdfDoc,
        cacheKey,
        offscreen,
        unscaledViewport.width,
        unscaledViewport.height
      );
    } catch {
      // Non-critical pre-render errors shouldn't disrupt foreground reading
    } finally {
      releaseCanvasBuffer(offscreen);
      if (page && typeof page.cleanup === "function") {
        try {
          page.cleanup();
        } catch {}
      }
    }

    // Yield briefly between adjacent pages to keep UI input responsive
    await new Promise<void>((resolve) => setTimeout(resolve, 25));
  }
}

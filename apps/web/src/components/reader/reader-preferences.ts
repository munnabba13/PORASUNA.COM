import { apiClient } from "@/lib/api-client";

export type ReaderTheme = "dark" | "light" | "sepia" | "ash" | "sage";
export type PageLayoutMode = "vertical" | "flip" | "spread";
export type FontFamilyOption = "system" | "hind-siliguri" | "solaiman-lipi" | "noto-serif-bengali";
export type PageMarginOption = "compact" | "normal" | "wide";

export interface ReaderPreferencesSnapshot {
  theme: ReaderTheme;
  brightness: number;
  warmth: number;
  readingSpeed: number;
  ttsRate: number;
  layoutMode: PageLayoutMode;
  pdfScale: number;
  pdfFitWidth: boolean;
  htmlScale: number;
  htmlFitWidth: boolean;
  fontSize: number;
  lineHeight: number;
  fontFamily: FontFamilyOption;
  pageMargin: PageMarginOption;
  isReflowMode: boolean;
  pdfDarkInvert: boolean;
  crispVector: boolean;
  updatedAt: number | null;
}

export const DEFAULT_READER_PREFERENCES: ReaderPreferencesSnapshot = {
  theme: "dark",
  brightness: 100,
  warmth: 0,
  readingSpeed: 1.0,
  ttsRate: 1.0,
  layoutMode: "vertical",
  pdfScale: 1.15,
  pdfFitWidth: false,
  htmlScale: 1.0,
  htmlFitWidth: false,
  fontSize: 100,
  lineHeight: 1.6,
  fontFamily: "system",
  pageMargin: "normal",
  isReflowMode: false,
  pdfDarkInvert: true,
  crispVector: false,
  updatedAt: null,
};

const PREF_STORAGE_KEYS = {
  theme: "porasuna_reader_theme",
  brightness: "porasuna_reader_brightness",
  warmth: "porasuna_reader_warmth",
  readingSpeed: "porasuna_reader_speed",
  ttsRate: "porasuna_reader_tts_rate",
  layoutMode: "porasuna_reader_layout",
  pdfScale: "porasuna_reader_pdf_scale",
  pdfFitWidth: "porasuna_reader_pdf_fit_width",
  htmlScale: "porasuna_reader_html_scale",
  htmlFitWidth: "porasuna_reader_html_fit_width",
  fontSize: "porasuna_reader_font_size",
  lineHeight: "porasuna_reader_line_height",
  fontFamily: "porasuna_reader_font_family",
  pageMargin: "porasuna_reader_margin",
  isReflowMode: "porasuna_reader_reflow",
  pdfDarkInvert: "porasuna_reader_pdf_dark_invert",
  crispVector: "porasuna_reader_crisp_vector",
  updatedAt: "porasuna_reader_prefs_updated_at",
} as const;

function readStorageItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageItem(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function clampFloat(val: number, min: number, max: number, decimals: number): number {
  return parseFloat(Math.max(min, Math.min(max, val)).toFixed(decimals));
}

function clampInt(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function readBoundedFloat(key: string, fallback: number, min: number, max: number, decimals: number): number {
  const saved = readStorageItem(key);
  if (saved !== null) {
    const val = parseFloat(saved);
    if (!Number.isNaN(val) && val >= min && val <= max) {
      return parseFloat(val.toFixed(decimals));
    }
  }
  return fallback;
}

function readBoundedInt(key: string, fallback: number, min: number, max: number): number {
  const saved = readStorageItem(key);
  if (saved !== null) {
    const val = parseInt(saved, 10);
    if (!Number.isNaN(val) && val >= min && val <= max) {
      return val;
    }
  }
  return fallback;
}

function readBoolean(key: string, fallback: boolean): boolean {
  const saved = readStorageItem(key);
  if (saved === "true") return true;
  if (saved === "false") return false;
  return fallback;
}

export function loadSavedReaderTheme(fallback: ReaderTheme): ReaderTheme {
  const saved = readStorageItem(PREF_STORAGE_KEYS.theme);
  if (saved === "dark" || saved === "light" || saved === "sepia") return saved;
  return fallback;
}

export function saveReaderTheme(theme: ReaderTheme): void {
  writeStorageItem(PREF_STORAGE_KEYS.theme, theme);
}

export function loadSavedBrightness(): number {
  const saved = readStorageItem(PREF_STORAGE_KEYS.brightness);
  if (saved) {
    const val = parseInt(saved, 10);
    if ([100, 108, 118].includes(val)) return val;
  }
  return 100;
}

export function saveBrightness(val: number): void {
  writeStorageItem(PREF_STORAGE_KEYS.brightness, String(val));
}

export function loadSavedWarmth(): number {
  return readBoundedInt(PREF_STORAGE_KEYS.warmth, 0, 0, 60);
}

export function saveWarmth(val: number): void {
  writeStorageItem(PREF_STORAGE_KEYS.warmth, String(clampInt(val, 0, 60)));
}

export function loadSavedReadingSpeed(): number {
  return readBoundedFloat(PREF_STORAGE_KEYS.readingSpeed, 1.0, 0.1, 2.5, 1);
}

export function saveReadingSpeed(speed: number): void {
  writeStorageItem(PREF_STORAGE_KEYS.readingSpeed, clampFloat(speed, 0.1, 2.5, 1).toFixed(1));
}

export function loadSavedTtsRate(): number {
  return readBoundedFloat(PREF_STORAGE_KEYS.ttsRate, 1.0, 0.5, 2.5, 2);
}

export function saveTtsRate(rate: number): void {
  writeStorageItem(PREF_STORAGE_KEYS.ttsRate, clampFloat(rate, 0.5, 2.5, 2).toString());
}

export function loadSavedLayoutMode(fallback: PageLayoutMode = "vertical"): PageLayoutMode {
  const saved = readStorageItem(PREF_STORAGE_KEYS.layoutMode);
  if (saved === "vertical" || saved === "flip" || saved === "spread") return saved;
  return fallback;
}

export function saveLayoutMode(mode: PageLayoutMode): void {
  writeStorageItem(PREF_STORAGE_KEYS.layoutMode, mode);
}

export function loadSavedPdfScale(fallback: number = 1.15): number {
  return readBoundedFloat(PREF_STORAGE_KEYS.pdfScale, fallback, 0.35, 3.0, 2);
}

export function savePdfScale(scale: number): void {
  writeStorageItem(PREF_STORAGE_KEYS.pdfScale, clampFloat(scale, 0.35, 3.0, 2).toFixed(2));
}

export function loadSavedPdfFitWidth(fallback: boolean = false): boolean {
  return readBoolean(PREF_STORAGE_KEYS.pdfFitWidth, fallback);
}

export function savePdfFitWidth(enabled: boolean): void {
  writeStorageItem(PREF_STORAGE_KEYS.pdfFitWidth, String(Boolean(enabled)));
}

export function loadSavedHtmlScale(fallback: number = 1.0): number {
  return readBoundedFloat(PREF_STORAGE_KEYS.htmlScale, fallback, 0.25, 2.5, 2);
}

export function saveHtmlScale(scale: number): void {
  writeStorageItem(PREF_STORAGE_KEYS.htmlScale, clampFloat(scale, 0.25, 2.5, 2).toFixed(2));
}

export function loadSavedHtmlFitWidth(fallback: boolean = false): boolean {
  return readBoolean(PREF_STORAGE_KEYS.htmlFitWidth, fallback);
}

export function saveHtmlFitWidth(enabled: boolean): void {
  writeStorageItem(PREF_STORAGE_KEYS.htmlFitWidth, String(Boolean(enabled)));
}

export function loadSavedFontSize(): number {
  return readBoundedInt(PREF_STORAGE_KEYS.fontSize, 100, 75, 160);
}

export function saveFontSize(size: number): void {
  writeStorageItem(PREF_STORAGE_KEYS.fontSize, String(clampInt(size, 75, 160)));
}

export function loadSavedLineHeight(): number {
  return readBoundedFloat(PREF_STORAGE_KEYS.lineHeight, 1.6, 1.2, 2.4, 1);
}

export function saveLineHeight(lh: number): void {
  writeStorageItem(PREF_STORAGE_KEYS.lineHeight, clampFloat(lh, 1.2, 2.4, 1).toFixed(1));
}

export function loadSavedFontFamily(): FontFamilyOption {
  const saved = readStorageItem(PREF_STORAGE_KEYS.fontFamily) as FontFamilyOption | null;
  if (saved && ["system", "hind-siliguri", "solaiman-lipi", "noto-serif-bengali"].includes(saved)) {
    return saved;
  }
  return "system";
}

export function saveFontFamily(font: FontFamilyOption): void {
  writeStorageItem(PREF_STORAGE_KEYS.fontFamily, font);
}

export function loadSavedPageMargin(): PageMarginOption {
  const saved = readStorageItem(PREF_STORAGE_KEYS.pageMargin);
  if (saved === "compact" || saved === "normal" || saved === "wide") return saved;
  return "normal";
}

export function savePageMargin(margin: PageMarginOption): void {
  writeStorageItem(PREF_STORAGE_KEYS.pageMargin, margin);
}

export function loadSavedReflow(): boolean {
  return readBoolean(PREF_STORAGE_KEYS.isReflowMode, false);
}

export function saveReflow(reflow: boolean): void {
  writeStorageItem(PREF_STORAGE_KEYS.isReflowMode, String(Boolean(reflow)));
}

export function loadSavedPdfDarkInvert(): boolean {
  return readBoolean(PREF_STORAGE_KEYS.pdfDarkInvert, true);
}

export function savePdfDarkInvert(enabled: boolean): void {
  writeStorageItem(PREF_STORAGE_KEYS.pdfDarkInvert, String(Boolean(enabled)));
}

export function loadSavedCrispVector(): boolean {
  return readBoolean(PREF_STORAGE_KEYS.crispVector, false);
}

export function saveCrispVector(enabled: boolean): void {
  writeStorageItem(PREF_STORAGE_KEYS.crispVector, String(Boolean(enabled)));
}

export function loadSavedPrefsUpdatedAt(): number | null {
  const raw = readStorageItem(PREF_STORAGE_KEYS.updatedAt);
  if (!raw) return null;
  const parsed = parseInt(raw, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

export function savePrefsUpdatedAt(ts: number): void {
  writeStorageItem(PREF_STORAGE_KEYS.updatedAt, String(Math.round(ts)));
}

/** Loads all locally stored reader preferences as one typed snapshot. */
export function loadAllSavedReaderPreferences(
  themeFallback: ReaderTheme = "dark"
): ReaderPreferencesSnapshot {
  return {
    theme: loadSavedReaderTheme(themeFallback),
    brightness: loadSavedBrightness(),
    warmth: loadSavedWarmth(),
    readingSpeed: loadSavedReadingSpeed(),
    ttsRate: loadSavedTtsRate(),
    layoutMode: loadSavedLayoutMode("vertical"),
    pdfScale: loadSavedPdfScale(1.15),
    pdfFitWidth: loadSavedPdfFitWidth(false),
    htmlScale: loadSavedHtmlScale(1.0),
    htmlFitWidth: loadSavedHtmlFitWidth(false),
    fontSize: loadSavedFontSize(),
    lineHeight: loadSavedLineHeight(),
    fontFamily: loadSavedFontFamily(),
    pageMargin: loadSavedPageMargin(),
    isReflowMode: loadSavedReflow(),
    pdfDarkInvert: loadSavedPdfDarkInvert(),
    crispVector: loadSavedCrispVector(),
    updatedAt: loadSavedPrefsUpdatedAt(),
  };
}

const SNAPSHOT_WRITERS: {
  [K in keyof Omit<ReaderPreferencesSnapshot, "updatedAt">]: (v: any) => void;
} = {
  theme: saveReaderTheme,
  brightness: saveBrightness,
  warmth: saveWarmth,
  readingSpeed: saveReadingSpeed,
  ttsRate: saveTtsRate,
  layoutMode: saveLayoutMode,
  pdfScale: savePdfScale,
  pdfFitWidth: savePdfFitWidth,
  htmlScale: saveHtmlScale,
  htmlFitWidth: saveHtmlFitWidth,
  fontSize: saveFontSize,
  lineHeight: saveLineHeight,
  fontFamily: saveFontFamily,
  pageMargin: savePageMargin,
  isReflowMode: saveReflow,
  pdfDarkInvert: savePdfDarkInvert,
  crispVector: saveCrispVector,
};

/** Writes any partial or full reader preference snapshot into localStorage cleanly. */
export function saveReaderPreferencesSnapshot(
  patch: Partial<ReaderPreferencesSnapshot>
): void {
  for (const key of Object.keys(SNAPSHOT_WRITERS) as Array<keyof typeof SNAPSHOT_WRITERS>) {
    const val = patch[key];
    if (val !== undefined && val !== null) {
      SNAPSHOT_WRITERS[key](val);
    }
  }
  if (typeof patch.updatedAt === "number" && !Number.isNaN(patch.updatedAt)) {
    savePrefsUpdatedAt(patch.updatedAt);
  }
}

/** Sanitizes untrusted server or storage payload into valid bounded preferences. */
export function sanitizeReaderPreferencesPayload(
  raw: Partial<ReaderPreferencesSnapshot> | null | undefined,
  themeFallback: ReaderTheme = "dark"
): ReaderPreferencesSnapshot {
  const base: ReaderPreferencesSnapshot = {
    ...DEFAULT_READER_PREFERENCES,
    theme: themeFallback,
  };
  if (!raw || typeof raw !== "object") return base;

  return {
    theme:
      raw.theme === "dark" ||
      raw.theme === "light" ||
      raw.theme === "sepia" ||
      raw.theme === "ash" ||
      raw.theme === "sage"
        ? raw.theme
        : base.theme,
    brightness: [100, 108, 118].includes(Number(raw.brightness)) ? Number(raw.brightness) : base.brightness,
    warmth: raw.warmth !== undefined ? clampInt(Number(raw.warmth) || 0, 0, 60) : base.warmth,
    readingSpeed:
      raw.readingSpeed !== undefined ? clampFloat(Number(raw.readingSpeed) || 1.0, 0.1, 2.5, 1) : base.readingSpeed,
    ttsRate: raw.ttsRate !== undefined ? clampFloat(Number(raw.ttsRate) || 1.0, 0.5, 2.5, 2) : base.ttsRate,
    layoutMode:
      raw.layoutMode === "vertical" || raw.layoutMode === "flip" || raw.layoutMode === "spread"
        ? raw.layoutMode
        : base.layoutMode,
    pdfScale: raw.pdfScale !== undefined ? clampFloat(Number(raw.pdfScale) || 1.15, 0.35, 3.0, 2) : base.pdfScale,
    pdfFitWidth: raw.pdfFitWidth !== undefined ? Boolean(raw.pdfFitWidth) : base.pdfFitWidth,
    htmlScale: raw.htmlScale !== undefined ? clampFloat(Number(raw.htmlScale) || 1.0, 0.25, 2.5, 2) : base.htmlScale,
    htmlFitWidth: raw.htmlFitWidth !== undefined ? Boolean(raw.htmlFitWidth) : base.htmlFitWidth,
    fontSize: raw.fontSize !== undefined ? clampInt(Number(raw.fontSize) || 100, 75, 160) : base.fontSize,
    lineHeight: raw.lineHeight !== undefined ? clampFloat(Number(raw.lineHeight) || 1.6, 1.2, 2.4, 1) : base.lineHeight,
    fontFamily:
      raw.fontFamily && ["system", "hind-siliguri", "solaiman-lipi", "noto-serif-bengali"].includes(raw.fontFamily)
        ? raw.fontFamily
        : base.fontFamily,
    pageMargin:
      raw.pageMargin === "compact" || raw.pageMargin === "normal" || raw.pageMargin === "wide"
        ? raw.pageMargin
        : base.pageMargin,
    isReflowMode: raw.isReflowMode !== undefined ? Boolean(raw.isReflowMode) : base.isReflowMode,
    pdfDarkInvert: raw.pdfDarkInvert !== undefined ? Boolean(raw.pdfDarkInvert) : base.pdfDarkInvert,
    crispVector: raw.crispVector !== undefined ? Boolean(raw.crispVector) : base.crispVector,
    updatedAt: typeof raw.updatedAt === "number" && !Number.isNaN(raw.updatedAt) ? raw.updatedAt : null,
  };
}

/** Loads reader preferences from the user's cloud profile. Returns null if unavailable/unauthenticated. */
export async function loadFromCloud(
  themeFallback: ReaderTheme = "dark"
): Promise<ReaderPreferencesSnapshot | null> {
  try {
    const res: any = await apiClient.get<ReaderPreferencesSnapshot>("/reader/preferences");
    if (res?.success && res?.data) {
      return sanitizeReaderPreferencesPayload(res.data, themeFallback);
    }
    return null;
  } catch {
    return null;
  }
}

/** Saves partial or full reader preferences to the user's cloud profile. */
export async function saveToCloud(
  patch: Partial<ReaderPreferencesSnapshot>
): Promise<ReaderPreferencesSnapshot | null> {
  try {
    const res: any = await apiClient.patch<ReaderPreferencesSnapshot>("/reader/preferences", patch);
    if (res?.success && res?.data) {
      return sanitizeReaderPreferencesPayload(res.data);
    }
    return null;
  } catch {
    return null;
  }
}

export function getFontFamilyCss(font: FontFamilyOption): string | null {
  switch (font) {
    case "hind-siliguri":
      return "'Hind Siliguri', 'Noto Sans Bengali', system-ui, sans-serif";
    case "solaiman-lipi":
      return "'SolaimanLipi', 'Siyam Rupali', 'Kalpurush', 'Hind Siliguri', sans-serif";
    case "noto-serif-bengali":
      return "'Noto Serif Bengali', 'SolaimanLipi', Georgia, serif";
    default:
      return null;
  }
}

export function getMarginPx(margin: PageMarginOption, isMobile: boolean): number {
  switch (margin) {
    case "compact":
      return isMobile ? 10 : 18;
    case "wide":
      return isMobile ? 24 : 44;
    default:
      return isMobile ? 16 : 28;
  }
}

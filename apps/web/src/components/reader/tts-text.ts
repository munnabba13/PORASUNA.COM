import type { PageLayoutMode } from "./reader-preferences";

export type TtsLang = "bn" | "en";
export type TtsReadingMode = "reading" | "teacher" | "dialogue" | "revision";

export interface BilingualSegment {
  lang: TtsLang;
  text: string;
}

export interface ReadableChunk {
  id: string;
  text: string;
  speechText: string;
  elementId?: string;
  pageNumber?: number;
  heading?: string;
  speaker?: "teacher" | "student";
  speakerLabel?: string;
  voiceGender?: "female" | "male";
  bullets?: string[];
  highlight?: string;
}

export interface ReadablePageContent {
  chunks: ReadableChunk[];
  initialIndex: number;
  activePageNumber?: number;
}

const BN_CHAR_RE = /[\u0980-\u09FF]/;
const EN_LETTER_RE = /[A-Za-z]/;
const DIGIT_RE = /[\d০-৯]/;

const ASCII_TO_BN_DIGIT: Record<string, string> = {
  "0": "০",
  "1": "১",
  "2": "২",
  "3": "৩",
  "4": "৪",
  "5": "৫",
  "6": "৬",
  "7": "৭",
  "8": "৮",
  "9": "৯",
};

const BN_TO_ASCII_DIGIT: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

export function toBengaliDigitsStr(str: string): string {
  return str.replace(/[0-9]/g, (d) => ASCII_TO_BN_DIGIT[d] ?? d);
}

/**
 * Decodes Unicode Mathematical Alphanumeric Symbols (U+1D400..U+1D7FF) and
 * common MathJax codepoints back into plain ASCII letters/digits.
 */
function decodeMathCodePoint(cp: number): string {
  if (cp === 0x210e) return "h"; // Planck constant = italic h
  if (cp === 0x2113) return "l";
  if (cp === 0x2212) return "-";
  if (cp === 0x00d7) return "×";
  if (cp === 0x00f7) return "÷";
  if (cp === 0x2264) return "≤";
  if (cp === 0x2265) return "≥";
  if (cp === 0x2260) return "≠";
  if (cp === 0x2211) return "∑";
  if (cp === 0x221a) return "√";
  if (cp === 0x03c0) return "pi";
  if (cp === 0x03b8) return "theta";
  if (cp === 0x03b1) return "alpha";
  if (cp === 0x03b2) return "beta";

  // 13 letter blocks of 52 chars (A-Z, a-z) from U+1D400..U+1D6A3
  if (cp >= 0x1d400 && cp <= 0x1d6a3) {
    const offset = (cp - 0x1d400) % 52;
    return offset < 26
      ? String.fromCharCode(65 + offset)
      : String.fromCharCode(97 + (offset - 26));
  }
  // 5 digit blocks of 10 chars from U+1D7CE..U+1D7FF
  if (cp >= 0x1d7ce && cp <= 0x1d7ff) {
    const offset = (cp - 0x1d7ce) % 10;
    return String.fromCharCode(48 + offset);
  }
  if (cp >= 0x20 && cp <= 0x10ffff) {
    try {
      return String.fromCodePoint(cp);
    } catch {
      return "";
    }
  }
  return "";
}

function normalizeUnicodeMathChars(str: string): string {
  let out = "";
  for (const ch of str) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined && ((cp >= 0x1d400 && cp <= 0x1d7ff) || cp === 0x210e || cp === 0x2113)) {
      out += decodeMathCodePoint(cp);
    } else {
      out += ch;
    }
  }
  return out;
}

const SKIP_ELEMENT_SELECTOR = [
  "script",
  "style",
  "noscript",
  "template",
  ".pagedjs_margin",
  ".pagedjs_margin-top",
  ".pagedjs_margin-bottom",
  ".pagedjs_margin-left",
  ".pagedjs_margin-right",
  ".run-porasuna",
  ".back-to-toc",
  ".toc-return-btn",
  ".pinned-page-toc-btn",
  ".mg-back-pill",
  ".footer-rule",
  ".quick-nav-bar",
  ".hero-orb",
  ".hero-strip",
  ".mg-orb",
  ".mg-banner-stripe",
  ".type-badge",
  "mjx-assistive-mml",
  "#MJX-SVG-global-cache",
  '[aria-hidden="true"]',
].join(", ");

const CHROME_LINE_PATTERNS: RegExp[] = [
  /^porasuna\.com$/i,
  /^↑\s*সূচি(পত্রে যান)?$/i,
  /^↑\s*মাস্টার সূচিতে যান$/i,
  /^page\s+\d+\s*\/\s*\d+$/i,
  /^পৃষ্ঠা\s+[০-৯0-9]+\s*\/\s*[০-৯0-9]+$/,
  /^MUNNA\s+SIR\s*:\s*\d+$/i,
];

export function isChromeNoiseLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  return CHROME_LINE_PATTERNS.some((re) => re.test(trimmed));
}

function extractMathJaxText(mjxEl: Element): string {
  const mml = mjxEl.querySelector("mjx-assistive-mml math");
  if (mml) {
    const raw = (mml.textContent || "").replace(/\s+/g, " ").trim();
    const norm = normalizeUnicodeMathChars(raw);
    if (norm) return ` ${norm} `;
  }
  const uses = mjxEl.querySelectorAll("svg use[data-c], svg text");
  if (uses.length > 0) {
    let buf = "";
    uses.forEach((node) => {
      if (node.tagName.toLowerCase() === "text") {
        buf += node.textContent || "";
      } else {
        const hex = node.getAttribute("data-c");
        if (hex) {
          const cp = parseInt(hex, 16);
          if (!Number.isNaN(cp)) buf += decodeMathCodePoint(cp);
        }
      }
    });
    const clean = buf.replace(/\s+/g, " ").trim();
    if (clean) return ` ${clean} `;
  }
  return "";
}

function extractCleanElementText(el: Element, win?: Window | null): string {
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.nodeValue || "";
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const elem = node as Element;
    const tag = elem.tagName.toLowerCase();

    if (tag === "mjx-container") {
      return extractMathJaxText(elem);
    }
    if (elem.matches(SKIP_ELEMENT_SELECTOR)) {
      return "";
    }
    if (win) {
      try {
        const cs = win.getComputedStyle(elem);
        if (cs.display === "none" || cs.visibility === "hidden") return "";
      } catch {}
    }
    if (tag === "br") return "\n";
    if (elem.classList.contains("bengali-frac")) {
      const num = (elem.querySelector(".num")?.textContent || "").trim();
      const den = (elem.querySelector(".den")?.textContent || "").trim();
      if (num && den) return ` ${num} ভাগ ${den} `;
    }

    let out = "";
    elem.childNodes.forEach((child) => {
      out += walk(child);
    });

    if (
      tag === "p" ||
      tag === "div" ||
      tag === "li" ||
      tag === "tr" ||
      tag === "h1" ||
      tag === "h2" ||
      tag === "h3" ||
      tag === "h4" ||
      tag === "h5" ||
      tag === "h6"
    ) {
      out += " ";
    }
    return out;
  };

  return normalizeUnicodeMathChars(walk(el))
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

/**
 * Normalizes a clean display string into crisp, natural-sounding speech text
 * for Bangla + English dual-language synthesis.
 */
export function normalizeTextForSpeech(raw: string): string {
  let s = (raw || "").trim();
  if (!s) return "";

  // Strip decorative emojis & UI arrows
  s = s.replace(/[↑↓→←•★☆🔹📌📐🎯📚📝🏷️✏️📅🖨️💡📰⚡📑]+/g, " ");
  s = s.replace(/\bporasuna\.com\b/gi, " ");

  // Normalize CQ question marks like "কর। [২]" -> "কর, ২ নম্বর।" (keeps marks attached to same sentence)
  s = s.replace(/([।.!?])\s*\[([০-৯0-9]+)\]/g, ", $2 নম্বর$1");
  s = s.replace(/\[([০-৯0-9]+)\]/g, (_, num) => ` — ${num} নম্বর`);

  // Normalize sub-question labels at start ("ক." -> "ক," so sentence splitter doesn't break)
  s = s.replace(/(^|\s)([কখগঘঙচছজঝ])\.(?=\s)/g, "$1$2,");

  // Normalize hyphenated Bengali labels like "প্রশ্ন-২২", "বোর্ড-২০২৪"
  s = s.replace(/([\u0980-\u09FF]+)\s*[-–—]\s*([০-৯0-9]+)/g, "$1 $2");

  // Normalize year/number ranges in Bangla context: "31-40" -> "৩১ থেকে ৪০", "২০২৭-২০২৮" -> "২০২৭ থেকে ২০২৮"
  s = s.replace(
    /(^|[\s,:(])([০-৯0-9]+)\s*[-–—]\s*([০-৯0-9]+)(?=$|[\s,।)!?])/g,
    (_, lead, a, b) => `${lead}${a} থেকে ${b}`
  );

  // Math symbols
  s = s.replace(/[⟹⇒]/g, " অতএব ");
  s = s.replace(/×/g, " গুণ ");
  s = s.replace(/÷/g, " ভাগ ");
  s = s.replace(/≠/g, " অসমান ");
  s = s.replace(/≤/g, " ছোট বা সমান ");
  s = s.replace(/≥/g, " বড় বা সমান ");

  // Clean percentage
  s = s.replace(/([০-৯]+)%/g, "$1 শতাংশ");
  s = s.replace(/(\d+)%/g, "$1 percent");

  s = s.replace(/\s+/g, " ").trim();
  return s;
}

const ABBREV_END_RE =
  /(?:^|\s)(?:[কখগঘঙচছজঝ]|[০-৯]+|\d+|[A-Za-z]|Dr|Mr|Mrs|Ms|Prof|vs|etc|Fig|Eq|No|e\.g|i\.e|a\.m|p\.m|নং|ড|মো|প্র)\.\s*$/i;

/**
 * Splits a clean paragraph into well-formed sentences without breaking on
 * list markers (ক., 1., a.), decimals (3.14), or abbreviations (Dr., e.g.).
 */
export function splitCleanSentences(rawText: string): string[] {
  const text = rawText
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/([।.!?])\s*(\[[০-৯0-9]+\])/g, " $2$1")
    .trim();
  if (!text) return [];

  const out: string[] = [];
  let buf = "";

  const lines = text.split(/\n+/);
  for (const line of lines) {
    const trimmedLine = line.trim();
    if (!trimmedLine || isChromeNoiseLine(trimmedLine)) continue;

    // Scan sentence boundaries within line
    let start = 0;
    for (let i = 0; i < trimmedLine.length; i++) {
      const ch = trimmedLine[i];
      const next = trimmedLine[i + 1] ?? "";

      const isDari = ch === "।" || ch === "॥";
      const isPunct = ch === "!" || ch === "?";
      const isPeriodBreak =
        ch === "." &&
        (next === "" || /\s/.test(next)) &&
        !(i > 0 && /\d/.test(trimmedLine[i - 1]) && /\d/.test(next));

      if (isDari || isPunct || (isPeriodBreak && !ABBREV_END_RE.test(trimmedLine.slice(start, i + 1)))) {
        const segment = `${buf} ${trimmedLine.slice(start, i + 1)}`.trim();
        buf = "";
        start = i + 1;
        if (segment.length > 1) {
          out.push(segment);
        } else if (segment.length === 1) {
          buf = segment;
        }
      }
    }

    const tail = `${buf} ${trimmedLine.slice(start)}`.trim();
    buf = "";
    if (tail) {
      // Keep single line intact as a sentence if it ends cleanly or is a standalone heading/row
      if (tail.length <= 2 && out.length > 0) {
        out[out.length - 1] = `${out[out.length - 1]} ${tail}`;
      } else {
        out.push(tail);
      }
    }
  }

  return out.filter((s) => !isChromeNoiseLine(s) && (BN_CHAR_RE.test(s) || EN_LETTER_RE.test(s) || DIGIT_RE.test(s)));
}

/**
 * Splits mixed Bangla + English text into pure 'bn' and pure 'en' segments so each
 * language is pronounced with its native voice (including English words, letters, and times).
 */
export function segmentBilingualText(rawSpeechText: string): BilingualSegment[] {
  const text = rawSpeechText.replace(/\s+/g, " ").trim();
  if (!text) return [];

  const hasBn = BN_CHAR_RE.test(text);
  const hasEn = EN_LETTER_RE.test(text);

  if (!hasBn) {
    return hasEn || /\d/.test(text) ? [{ lang: "en", text }] : [];
  }
  if (!hasEn) {
    return [{ lang: "bn", text: toBengaliDigitsStr(text) }];
  }

  const enSpanRe =
    /(?:\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)\b|[A-Za-z]+(?:[A-Za-z0-9'’./:+#%&=_-]*[A-Za-z0-9%])?(?:\s+(?:[A-Za-z]+(?:[A-Za-z0-9'’./:+#%&=_-]*[A-Za-z0-9%])?|\d+(?:[:./-]\d+)?(?:\s*(?:am|pm|a\.m\.|p\.m\.))?|[=+×÷*/<>-]+\s*[A-Za-z0-9]+))*)/gi;

  const segments: BilingualSegment[] = [];
  let pos = 0;
  let match: RegExpExecArray | null;

  while ((match = enSpanRe.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;

    if (start > pos) {
      let bnChunk = text.slice(pos, start).trim();
      bnChunk = bnChunk.replace(/^[\-–—()[\]]+\s*|\s*[\-–—()[\]]+$/g, "").trim();
      if (bnChunk && (BN_CHAR_RE.test(bnChunk) || DIGIT_RE.test(bnChunk))) {
        segments.push({ lang: "bn", text: toBengaliDigitsStr(bnChunk) });
      }
    }

    let enChunk = match[0].trim().replace(/^[\-–—()[\]]+|[\-–—()[\]]+$/g, "").trim();
    if (enChunk && (EN_LETTER_RE.test(enChunk) || /\d/.test(enChunk))) {
      if (enChunk === "a") enChunk = "A";
      segments.push({ lang: "en", text: enChunk });
    }

    pos = end;
  }

  if (pos < text.length) {
    let tail = text.slice(pos).trim().replace(/^[\-–—()[\]]+\s*/, "").trim();
    if (tail && (BN_CHAR_RE.test(tail) || DIGIT_RE.test(tail))) {
      segments.push({ lang: "bn", text: toBengaliDigitsStr(tail) });
    }
  }

  // Merge consecutive segments with same language
  const merged: BilingualSegment[] = [];
  for (const seg of segments) {
    const prev = merged[merged.length - 1];
    if (prev && prev.lang === seg.lang) {
      prev.text = `${prev.text} ${seg.text}`.trim();
    } else {
      merged.push({ ...seg });
    }
  }

  return merged;
}

const ATOMIC_BLOCK_SELECTOR = [
  ".hero-title",
  ".hero-subtitle",
  ".hero-section-pill",
  ".analysis-title",
  ".analysis-list > div",
  ".analysis-tip",
  ".section-bar",
  ".formula-group-title",
  ".formula-row-single",
  ".sugg-row",
  ".mg-banner-title",
  ".mg-banner-sub",
  ".mg-toc-head h2",
  ".mg-toc-item",
  ".mg-chapter-bar",
  ".question-header",
  ".stem-block",
  "table tr",
  ".part-row",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "li",
  "blockquote",
  "figcaption",
].join(", ");

function formatTableRowDisplay(tr: Element, win?: Window | null): string {
  const cells = Array.from(tr.querySelectorAll("th, td"))
    .map((cell) => extractCleanElementText(cell, win).replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (cells.length === 0) return "";
  if (tr.querySelector("th") && cells.length > 1) {
    return `${cells[0]}: ${cells.slice(1).join(", ")}।`;
  }
  return `${cells.join(", ")}।`;
}

function formatQuestionHeaderDisplay(header: Element, win?: Window | null): string {
  const serial = header.querySelector(".q-serial");
  const board = header.querySelector(".board-tag");
  if (serial || board) {
    const parts = [
      serial ? extractCleanElementText(serial, win) : "",
      board ? extractCleanElementText(board, win) : "",
    ].filter(Boolean);
    if (parts.length > 0) return `${parts.join(", ")}।`;
  }
  const clean = extractCleanElementText(header, win);
  return clean ? `${clean}${/[।.!?]$/.test(clean) ? "" : "।"}` : "";
}

function formatPartRowDisplay(row: Element, win?: Window | null): string {
  const label = row.querySelector(".part-label");
  const textEl = row.querySelector(".part-text");
  const marksEl = row.querySelector(".marks-br, .marks-badge");
  if (label && textEl) {
    const lbl = extractCleanElementText(label, win);
    const txt = extractCleanElementText(textEl, win);
    const mrk = marksEl ? extractCleanElementText(marksEl, win) : "";
    return `${lbl} ${txt}${mrk ? ` ${mrk}` : ""}`.trim();
  }
  return extractCleanElementText(row, win);
}

function extractBlocksFromRoot(
  root: Element,
  doc: Document,
  win: Window | null,
  pageNumber: number | undefined,
  coordMult: number,
  topClearance: number,
  viewportH: number
): { chunks: ReadableChunk[]; firstVisibleIdx: number } {
  const rawNodes = Array.from(root.querySelectorAll(ATOMIC_BLOCK_SELECTOR));

  // Filter out skipped elements and nested child blocks whose parent is already in rawNodes
  const blockSet = new Set(rawNodes);
  const atomicEls = rawNodes.filter((el) => {
    if (el.closest(SKIP_ELEMENT_SELECTOR)) return false;
    if (win) {
      try {
        const cs = win.getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return false;
      } catch {}
    }
    let parent = el.parentElement;
    while (parent && parent !== root) {
      if (blockSet.has(parent)) return false;
      parent = parent.parentElement;
    }
    return true;
  });

  // Fallback for plain HTML documents with bare text divs
  const targets =
    atomicEls.length > 0
      ? atomicEls
      : Array.from(root.querySelectorAll("div, section, article")).filter((el) => {
          if (el.closest(SKIP_ELEMENT_SELECTOR)) return false;
          return el.children.length === 0 && (el.textContent || "").trim().length > 1;
        });

  const chunks: ReadableChunk[] = [];
  let firstVisibleIdx = -1;
  let seq = 0;

  for (const el of targets) {
    let rawText = "";
    if (el.matches("table tr")) {
      rawText = formatTableRowDisplay(el, win);
    } else if (el.classList.contains("question-header")) {
      rawText = formatQuestionHeaderDisplay(el, win);
    } else if (el.classList.contains("part-row")) {
      rawText = formatPartRowDisplay(el, win);
    } else {
      rawText = extractCleanElementText(el, win);
    }

    if (!rawText || isChromeNoiseLine(rawText)) continue;

    // Assign stable highlight attribute on live element
    let elId = el.getAttribute("data-porasuna-tts-id");
    if (!elId) {
      elId = `tts-blk-${pageNumber || 0}-${seq}-${Math.random().toString(36).slice(2, 6)}`;
      el.setAttribute("data-porasuna-tts-id", elId);
    }

    let isVisibleInViewport = false;
    try {
      const rect = el.getBoundingClientRect();
      const vTop = rect.top * coordMult;
      const vBottom = rect.bottom * coordMult;
      if (rect.height > 0 && vBottom > topClearance + 14 && vTop < viewportH - 12) {
        isVisibleInViewport = true;
      }
    } catch {}

    const sentences = splitCleanSentences(rawText);
    for (const s of sentences) {
      const speechText = normalizeTextForSpeech(s);
      if (!speechText) continue;
      const idx = chunks.length;
      if (isVisibleInViewport && firstVisibleIdx === -1) {
        firstVisibleIdx = idx;
      }
      chunks.push({
        id: `${elId}:${seq++}`,
        text: s,
        speechText,
        elementId: elId,
        pageNumber,
      });
    }
  }

  // Last-resort plain innerText fallback if structured selectors yielded nothing
  if (chunks.length === 0) {
    const clone = root.cloneNode(true) as Element;
    clone.querySelectorAll(SKIP_ELEMENT_SELECTOR).forEach((n) => n.remove());
    const fallbackText = ((clone as HTMLElement).innerText || clone.textContent || "").trim();
    for (const s of splitCleanSentences(fallbackText)) {
      const speechText = normalizeTextForSpeech(s);
      if (!speechText) continue;
      chunks.push({
        id: `fallback-${pageNumber || 0}-${seq++}`,
        text: s,
        speechText,
        pageNumber,
      });
    }
  }

  return {
    chunks,
    firstVisibleIdx: firstVisibleIdx >= 0 ? firstVisibleIdx : 0,
  };
}

/**
 * Extracts clean, screen-synchronized readable blocks from HtmlReader's iframe document.
 * Automatically picks the page & block currently visible in the user's viewport.
 */
export function extractHtmlReadableContent(
  iframeDoc: Document,
  opts: {
    layoutMode: PageLayoutMode;
    isReflowMode: boolean;
    currentPage: number;
    isDesktopViewport: boolean;
    isHudVisible: boolean;
    preferExplicitPage?: boolean;
  }
): ReadablePageContent {
  const win = iframeDoc.defaultView || null;
  const viewportH = win?.innerHeight || 800;
  const topClearance = opts.isHudVisible ? 52 : 10;

  const pagedPagesContainer = iframeDoc.querySelector(".pagedjs_pages") as HTMLElement | null;
  const pagedPages = Array.from(iframeDoc.querySelectorAll(".pagedjs_page")) as HTMLElement[];

  // Calibrate CSS zoom behavior across modern vs legacy Blink/WebKit
  let coordMult = 1;
  if (pagedPagesContainer && pagedPages.length > 0) {
    const cssZoom = parseFloat((pagedPagesContainer.style as any)?.zoom || "1") || 1;
    const sample = pagedPages[0];
    const rectW = sample.getBoundingClientRect().width;
    const offW = sample.offsetWidth;
    if (offW > 0 && Math.abs(cssZoom - 1) > 0.02) {
      const alreadyScaled = Math.abs(rectW / offW - cssZoom) < 0.15;
      coordMult = alreadyScaled ? 1 : cssZoom;
    }
  }

  if (pagedPages.length > 0) {
    const isDiscreteMode = !opts.isReflowMode && opts.layoutMode !== "vertical";

    if (isDiscreteMode) {
      // Flip / Two-page spread: read visible active page(s)
      const visiblePages = pagedPages
        .map((el, idx) => ({ el, pageNum: idx + 1 }))
        .filter((item) => item.el.getAttribute("data-porasuna-visible") === "true");

      const targets =
        visiblePages.length > 0
          ? visiblePages
          : pagedPages[opts.currentPage - 1]
          ? [{ el: pagedPages[opts.currentPage - 1], pageNum: opts.currentPage }]
          : [];

      const allChunks: ReadableChunk[] = [];
      let initialIndex = 0;
      let foundVisible = false;

      for (const target of targets) {
        const contentRoot = target.el.querySelector(".pagedjs_page_content") || target.el;
        const res = extractBlocksFromRoot(
          contentRoot,
          iframeDoc,
          win,
          target.pageNum,
          coordMult,
          topClearance,
          viewportH
        );
        if (!foundVisible && res.chunks.length > 0) {
          initialIndex = allChunks.length + res.firstVisibleIdx;
          foundVisible = true;
        }
        allChunks.push(...res.chunks);
      }

      return {
        chunks: allChunks,
        initialIndex,
        activePageNumber: targets[0]?.pageNum ?? opts.currentPage,
      };
    }

    // Vertical / Reflow mode: pick the page actually showing readable content in the viewport
    // (unless explicitly advancing to a specific new page)
    let chosenIdx = Math.max(0, Math.min(pagedPages.length - 1, opts.currentPage - 1));
    if (!opts.preferExplicitPage) {
      let bestCandidateIdx = -1;

      for (let i = 0; i < pagedPages.length; i++) {
        const pEl = pagedPages[i];
        const rect = pEl.getBoundingClientRect();
        const vTop = rect.top * coordMult;
        const vBottom = rect.bottom * coordMult;

        // First page that has substantial visible height inside viewport
        if (vBottom > topClearance + 48 && vTop < viewportH - 30) {
          bestCandidateIdx = i;
          break;
        }
      }

      if (bestCandidateIdx >= 0) {
        chosenIdx = bestCandidateIdx;
      }
    }

    // Extract from chosen page; if its visible content is only trailing empty space, try next page
    for (let offset = 0; offset <= 1 && chosenIdx + offset < pagedPages.length; offset++) {
      const idx = chosenIdx + offset;
      const targetEl = pagedPages[idx];
      const contentRoot = targetEl.querySelector(".pagedjs_page_content") || targetEl;
      const res = extractBlocksFromRoot(
        contentRoot,
        iframeDoc,
        win,
        idx + 1,
        coordMult,
        topClearance,
        viewportH
      );

      if (opts.preferExplicitPage) {
        return {
          chunks: res.chunks,
          initialIndex: 0,
          activePageNumber: idx + 1,
        };
      }

      // Check whether any extracted chunk on this page is actually visible in the viewport
      const hasVisibleChunk = res.chunks.some((c) => {
        if (!c.elementId) return false;
        const el = iframeDoc.querySelector(`[data-porasuna-tts-id="${c.elementId}"]`);
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.bottom * coordMult > topClearance + 14 && r.top * coordMult < viewportH - 12;
      });

      if (hasVisibleChunk || offset === 1 || idx === pagedPages.length - 1) {
        return {
          chunks: res.chunks,
          initialIndex: res.firstVisibleIdx,
          activePageNumber: idx + 1,
        };
      }
    }
  }

  // Continuous non-Paged.js HTML document: extract around current scroll viewport
  const body = iframeDoc.body;
  if (!body) return { chunks: [], initialIndex: 0 };

  const bodyZoom = parseFloat((body.style as any)?.zoom || "1") || 1;
  let bodyCoordMult = 1;
  if (Math.abs(bodyZoom - 1) > 0.02 && body.offsetWidth > 0) {
    const alreadyScaled = Math.abs(body.getBoundingClientRect().width / body.offsetWidth - bodyZoom) < 0.15;
    bodyCoordMult = alreadyScaled ? 1 : bodyZoom;
  }
  const full = extractBlocksFromRoot(
    body,
    iframeDoc,
    win,
    opts.currentPage,
    bodyCoordMult,
    topClearance,
    viewportH
  );

  // Slice window around visible block so giant continuous HTML books stay snappy
  const startSlice = Math.max(0, full.firstVisibleIdx - 3);
  const endSlice = Math.min(full.chunks.length, startSlice + 90);
  return {
    chunks: full.chunks.slice(startSlice, endSlice),
    initialIndex: Math.max(0, full.firstVisibleIdx - startSlice),
    activePageNumber: opts.currentPage,
  };
}

/**
 * Reconstructs clean lines with PDF Y-coordinates from a PDF.js page and detects
 * which sentence corresponds to the visible top of the user's scrolled PDF viewport.
 */
export async function extractPdfReadableContent(
  pdfPage: any,
  opts: {
    pageNumber: number;
    pageElement: HTMLElement | null;
    scrollContainer: HTMLElement | null;
    isHudVisible: boolean;
  }
): Promise<ReadablePageContent> {
  const viewport = pdfPage.getViewport({ scale: 1.0 });
  const tc = await pdfPage.getTextContent();
  const items: any[] = tc?.items || [];

  interface PdfLine {
    text: string;
    pdfY: number;
  }

  const lines: PdfLine[] = [];
  let curLine = "";
  let curY: number | null = null;
  let lastEndX: number | null = null;

  for (const item of items) {
    const str = String(item?.str ?? "");
    const transform = Array.isArray(item?.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
    const x = Number(transform[4] || 0);
    const y = Number(transform[5] || 0);
    const w = Number(item?.width || 0);

    if (curY !== null && Math.abs(y - curY) > 4.5) {
      if (curLine.trim()) {
        lines.push({ text: curLine.trim(), pdfY: curY });
      }
      curLine = str;
      curY = y;
      lastEndX = x + w;
    } else {
      if (curY === null) curY = y;
      if (curLine && str && lastEndX !== null) {
        const gap = x - lastEndX;
        if (gap > 2.2 && !curLine.endsWith(" ") && !str.startsWith(" ")) {
          curLine += " ";
        }
      }
      curLine += str;
      lastEndX = x + w;
    }

    if (item?.hasEOL) {
      if (curLine.trim()) {
        lines.push({ text: curLine.trim(), pdfY: curY ?? y });
      }
      curLine = "";
      curY = null;
      lastEndX = null;
    }
  }
  if (curLine.trim() && curY !== null) {
    lines.push({ text: curLine.trim(), pdfY: curY });
  }

  // Filter PDF running headers/footers (e.g. porasuna.com, Page X / Y, bottom pinned buttons)
  const cleanLines = lines.filter((l) => !isChromeNoiseLine(l.text));

  // Determine which PDF Y coordinate is currently at the top of the visible viewport
  let visibleTopPdfY = viewport.height;
  if (opts.pageElement && opts.scrollContainer) {
    const pRect = opts.pageElement.getBoundingClientRect();
    const cRect = opts.scrollContainer.getBoundingClientRect();
    const topClearance = cRect.top + (opts.isHudVisible ? 56 : 12);
    if (pRect.height > 0 && pRect.top < topClearance) {
      const scrolledRatio = Math.max(0, Math.min(0.95, (topClearance - pRect.top) / pRect.height));
      visibleTopPdfY = viewport.height * (1 - scrolledRatio);
    }
  }

  // Group adjacent lines into sentences while preserving starting Y coordinate
  const chunks: ReadableChunk[] = [];
  let initialIndex = 0;
  let foundVisible = false;
  let buffer = "";
  let bufferPdfY: number | null = null;
  let seq = 0;

  const flushBuffer = () => {
    const trimmed = buffer.replace(/\s+/g, " ").trim();
    if (!trimmed) {
      buffer = "";
      bufferPdfY = null;
      return;
    }
    for (const s of splitCleanSentences(trimmed)) {
      const speechText = normalizeTextForSpeech(s);
      if (!speechText) continue;
      const idx = chunks.length;
      if (!foundVisible && bufferPdfY !== null && bufferPdfY <= visibleTopPdfY + 18) {
        initialIndex = idx;
        foundVisible = true;
      }
      chunks.push({
        id: `pdf-p${opts.pageNumber}-${seq++}`,
        text: s,
        speechText,
        pageNumber: opts.pageNumber,
      });
    }
    buffer = "";
    bufferPdfY = null;
  };

  for (let i = 0; i < cleanLines.length; i++) {
    const line = cleanLines[i];
    const prev = i > 0 ? cleanLines[i - 1] : null;
    const verticalGap = prev ? Math.abs(prev.pdfY - line.pdfY) : 0;

    if (prev && (verticalGap > 20 || /[।.!?]$/.test(prev.text))) {
      flushBuffer();
    }
    if (bufferPdfY === null) bufferPdfY = line.pdfY;
    buffer = buffer ? `${buffer} ${line.text}` : line.text;
  }
  flushBuffer();

  return {
    chunks,
    initialIndex,
    activePageNumber: opts.pageNumber,
  };
}

/**
 * Pure client-side fallback for Teacher Presentation, Teacher-Student Dialogue,
 * and Quick Exam Revision modes when offline or backend mode-prep is unreachable.
 */
export function buildLocalModeFallbackChunks(
  rawText: string,
  mode: TtsReadingMode,
  pageNumber: number
): ReadableChunk[] {
  const sentences = splitCleanSentences(rawText);
  if (sentences.length === 0) return [];

  if (mode === "reading") {
    return sentences
      .map((s, i) => ({
        id: `local-read-${pageNumber}-${i}`,
        text: s,
        speechText: normalizeTextForSpeech(s),
        pageNumber,
      }))
      .filter((c) => Boolean(c.speechText));
  }

  if (mode === "teacher") {
    const groupSize = Math.max(1, Math.ceil(sentences.length / 3));
    const chunks: ReadableChunk[] = [];
    for (let i = 0; i < sentences.length; i += groupSize) {
      const grp = sentences.slice(i, i + groupSize);
      const stepNum = chunks.length + 1;
      const body = grp.join(" ");
      const intro =
        stepNum === 1
          ? "প্রিয় শিক্ষার্থী, এই অংশটি মনোযোগ দিয়ে দেখো। "
          : "এবার পরবর্তী ধাপটি বুঝে নেওয়া যাক। ";
      chunks.push({
        id: `local-teacher-${pageNumber}-${stepNum}`,
        heading: stepNum === 1 ? "পাঠ পরিচিতি ও মূল ধারণা" : `ধাপ ${stepNum}: বিস্তারিত বিশ্লেষণ`,
        speaker: "teacher",
        speakerLabel: "শিক্ষক",
        voiceGender: "male",
        bullets: grp.slice(0, 3),
        text: body,
        speechText: normalizeTextForSpeech(`${intro}${body}`),
        pageNumber,
      });
    }
    return chunks;
  }

  if (mode === "dialogue") {
    const first = sentences[0];
    const rest = sentences.slice(1).join(" ") || first;
    const summary = sentences[sentences.length - 1] || first;
    return [
      {
        id: `local-dlg-${pageNumber}-0`,
        heading: "আলোচনার শুরু",
        speaker: "teacher",
        speakerLabel: "শিক্ষক",
        voiceGender: "male",
        bullets: [first],
        text: `আজকে আমরা এই অংশটি সহজভাবে বুঝব: ${first}`,
        speechText: normalizeTextForSpeech(`আজকে আমরা এই অংশটি সহজভাবে বুঝব। ${first}`),
        pageNumber,
      },
      {
        id: `local-dlg-${pageNumber}-1`,
        heading: "শিক্ষার্থীর প্রশ্ন",
        speaker: "student",
        speakerLabel: "শিক্ষার্থী",
        voiceGender: "female",
        bullets: ["মূল কথা ও সমাধানের ধাপগুলো কী?"],
        text: "স্যার, এই অংশের মূল কথা ও পরের ধাপগুলো একটু সহজ করে বুঝিয়ে দেবেন?",
        speechText: "স্যার, এই অংশের মূল কথা ও পরের ধাপগুলো একটু সহজ করে বুঝিয়ে দেবেন?",
        pageNumber,
      },
      {
        id: `local-dlg-${pageNumber}-2`,
        heading: "শিক্ষকের ব্যাখ্যা",
        speaker: "teacher",
        speakerLabel: "শিক্ষক",
        voiceGender: "male",
        bullets: sentences.slice(1, 3),
        text: `অবশ্যই! লক্ষ্য করো: ${rest}`,
        speechText: normalizeTextForSpeech(`অবশ্যই! লক্ষ্য করো। ${rest}`),
        pageNumber,
      },
      {
        id: `local-dlg-${pageNumber}-3`,
        heading: "সারসংক্ষেপ",
        speaker: "teacher",
        speakerLabel: "শিক্ষক",
        voiceGender: "male",
        bullets: [summary],
        text: `পরীক্ষার জন্য মনে রাখবে: ${summary}`,
        speechText: normalizeTextForSpeech(`পরীক্ষার জন্য মনে রাখবে। ${summary}`),
        pageNumber,
      },
    ];
  }

  // mode === "revision"
  const prioritized: string[] = [];
  for (const s of sentences) {
    if (/[=+\-×÷≤≥≠∑√?]|^[কখগঘ]\./.test(s)) {
      prioritized.push(s);
    }
  }
  for (const s of sentences) {
    if (!prioritized.includes(s)) {
      prioritized.push(s);
    }
  }
  const selected = prioritized.slice(0, 6);
  const revChunks: ReadableChunk[] = [];
  for (let i = 0; i < selected.length; i += 2) {
    const grp = selected.slice(i, i + 2);
    const cardIdx = revChunks.length + 1;
    const joined = grp.join(" ");
    revChunks.push({
      id: `local-rev-${pageNumber}-${cardIdx}`,
      heading: `রিভিশন কার্ড ${cardIdx}`,
      speaker: "teacher",
      speakerLabel: "রিভিশন",
      voiceGender: "female",
      bullets: grp,
      highlight: grp.find((g) => /[=×÷∑√]/.test(g)) || "",
      text: joined,
      speechText: normalizeTextForSpeech(`রিভিশন পয়েন্ট ${cardIdx}। ${joined}`).slice(0, 850),
      pageNumber,
    });
  }
  return revChunks;
}

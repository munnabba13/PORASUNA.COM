"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Sparkles,
  X,
  Send,
  Trash2,
  Loader2,
  ListChecks,
  HelpCircle,
  FileText,
  BookOpen,
  StickyNote,
  Layers,
  Volume2,
  Square,
  Copy,
  Check,
  AlertTriangle,
  Zap,
  RotateCcw,
  WifiOff,
  Mic,
  MicOff,
} from "lucide-react";
import { apiClient, PorasunaApiError } from "@/lib/api-client";
import { toBengaliNumerals } from "@/lib/utils";
import type { StudyNoteColor, StudyNoteType } from "@/hooks/useStudyTools";

export interface AiCitation {
  page_number: number;
  snippet?: string;
}

export interface AiQuotaData {
  enabled: boolean;
  configured: boolean;
  allow_answer_copy: boolean;
  rag_enabled?: boolean;
  rag_indexed?: boolean;
  rag_chunks_count?: number;
  model: string;
  used_today: number;
  daily_limit: number;
  remaining_today: number;
  resets_at: string;
  seconds_until_reset?: number;
  reset_in_text?: string;
  reset_time_bn?: string;
  disabled_message?: string;
  quota_exhausted_message?: string;
  is_sample: boolean;
}

interface AiAskResponseData {
  answer: string;
  action: string;
  page_number: number;
  source: string;
  citations?: AiCitation[];
  cached: boolean;
  allow_answer_copy?: boolean;
  model: string;
  used_today?: number;
  remaining_today: number;
  daily_limit: number;
  resets_at: string;
  seconds_until_reset?: number;
  reset_in_text?: string;
  reset_time_bn?: string;
}

type AiActionId =
  | "explain_page"
  | "key_points"
  | "generate_mcq"
  | "generate_cq"
  | "vocab_meaning"
  | "custom";

interface RetryPayload {
  action: AiActionId;
  question: string;
  label: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  action: AiActionId;
  pageNumber: number;
  promptLabel?: string;
  cached?: boolean;
  citations?: AiCitation[];
  source?: string;
  noPageText?: boolean;
  failed?: boolean;
  errorText?: string;
  retryPayload?: RetryPayload;
  savedNote?: boolean;
  savedCard?: boolean;
}

const MAX_QUESTION_CHARS = 600;
const MAX_CONTEXT_CHARS = 4500;
const MAX_NOTE_SAVE_CHARS = 3000;
const TTS_CHUNK_CHARS = 850;
const MAX_TTS_CHUNKS = 3;

const QUICK_ACTIONS: ReadonlyArray<{
  id: Exclude<AiActionId, "custom">;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "explain_page", label: "এই পেজ বুঝিয়ে দাও", Icon: Sparkles },
  { id: "key_points", label: "মূল সূত্র ও পয়েন্ট", Icon: ListChecks },
  { id: "generate_mcq", label: "৩টি MCQ বানাও", Icon: HelpCircle },
  { id: "generate_cq", label: "CQ গাইডলাইন", Icon: FileText },
  { id: "vocab_meaning", label: "কঠিন শব্দের অর্থ", Icon: BookOpen },
];

interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  ebookId: string;
  isSample?: boolean;
  currentPage: number;
  totalPages: number;
  getPageText: () => Promise<string>;
  onJumpToPage?: (page: number) => void;
  onAddStudyNote?: (payload: {
    page_number: number;
    note_type?: StudyNoteType;
    color?: StudyNoteColor;
    quote_text?: string;
    note_text?: string;
  }) => Promise<any>;
  onNotify?: (message: string, isError?: boolean) => void;
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
  "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾",
  "n": "ⁿ", "i": "ⁱ", "x": "ˣ", "a": "ᵃ", "b": "ᵇ",
};

const SUBSCRIPT_MAP: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
  "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
  "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎",
};

function toSuperscript(expr: string): string {
  return expr
    .split("")
    .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
    .join("");
}

function toSubscript(expr: string): string {
  return expr
    .split("")
    .map((ch) => SUBSCRIPT_MAP[ch] ?? ch)
    .join("");
}

/**
 * Convert raw LaTeX expressions (e.g. `\sqrt{3}`, `\frac{a}{b}`, `n^2`) into
 * crisp textbook Unicode math notation with zero dangerouslySetInnerHTML.
 */
function formatMathExpression(raw: string): string {
  let out = raw;
  out = out.replace(/\\(?:text|mathrm|mathbf|mathit)\{([^{}]+)\}/g, "$1");
  out = out.replace(/\\left\s*([()[\]{}|])/g, "$1");
  out = out.replace(/\\right\s*([()[\]{}|])/g, "$1");
  // Fractions: \frac{a}{b} -> (a/b)
  for (let pass = 0; pass < 3; pass++) {
    out = out.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1/$2)");
  }
  // Roots: \sqrt[n]{x} and \sqrt{x}
  out = out.replace(/\\sqrt\[([^{}\]]+)\]\{([^{}]+)\}/g, (_, n, x) => `${toSuperscript(n)}√(${x})`);
  out = out.replace(/\\sqrt\{([^{}]+)\}/g, (_, x) => (x.length <= 2 ? `√${x}` : `√(${x})`));
  out = out.replace(/\\sqrt\s+([a-zA-Z0-9])/g, "√$1");
  // Common LaTeX symbols & Greek letters
  const replacements: ReadonlyArray<[RegExp, string]> = [
    [/\\times\b/g, "×"],
    [/\\div\b/g, "÷"],
    [/\\pm\b/g, "±"],
    [/\\mp\b/g, "∓"],
    [/\\cdot\b/g, "·"],
    [/\\leq?\b/g, "≤"],
    [/\\geq?\b/g, "≥"],
    [/\\neq?\b/g, "≠"],
    [/\\approx\b/g, "≈"],
    [/\\equiv\b/g, "≡"],
    [/\\propto\b/g, "∝"],
    [/\\implies\b|\\Rightarrow\b/g, "⇒"],
    [/\\iff\b|\\Leftrightarrow\b/g, "⇔"],
    [/\\rightarrow\b|\\to\b/g, "→"],
    [/\\leftarrow\b/g, "←"],
    [/\\infty\b/g, "∞"],
    [/\\sum\b/g, "∑"],
    [/\\int\b/g, "∫"],
    [/\\partial\b/g, "∂"],
    [/\\degree\b|\\circ\b/g, "°"],
    [/\\pi\b/g, "π"],
    [/\\theta\b/g, "θ"],
    [/\\alpha\b/g, "α"],
    [/\\beta\b/g, "β"],
    [/\\gamma\b/g, "γ"],
    [/\\lambda\b/g, "λ"],
    [/\\omega\b/g, "ω"],
    [/\\mu\b/g, "μ"],
    [/\\sigma\b/g, "σ"],
    [/\\Delta\b/g, "Δ"],
    [/\\Omega\b/g, "Ω"],
    [/\\in\b/g, "∈"],
    [/\\notin\b/g, "∉"],
    [/\\subset\b/g, "⊂"],
    [/\\cup\b/g, "∪"],
    [/\\cap\b/g, "∩"],
    [/\\therefore\b/g, "∴"],
    [/\\because\b/g, "∵"],
  ];
  for (const [re, sym] of replacements) {
    out = out.replace(re, sym);
  }
  // Superscripts & subscripts
  out = out.replace(/\^\{([^{}]+)\}/g, (_, e) => {
    const conv = toSuperscript(e);
    return conv === e ? `^(${e})` : conv;
  });
  out = out.replace(/\^([0-9+\-nixab])/g, (_, e) => toSuperscript(e));
  out = out.replace(/_\{([^{}]+)\}/g, (_, e) => {
    const conv = toSubscript(e);
    return conv === e ? `_${e}` : conv;
  });
  out = out.replace(/_([0-9+\-])/g, (_, e) => toSubscript(e));
  // Clean stray backslashes before spaces/punctuation
  out = out.replace(/\\[,;! ]/g, " ");
  out = out.replace(/\\([{}])/g, "$1");
  return out;
}

function looksLikeMath(text: string): boolean {
  return (
    /\\(sqrt|frac|times|div|pm|leq?|geq?|neq?|Rightarrow|implies|propto|pi|theta|alpha|beta|Delta|cdot|infty|sum)/.test(
      text
    ) || /[=^√×÷±≤≥≠⇒∝πθ]/.test(text)
  );
}

/**
 * Pure React JSX inline formatter (XSS-safe; zero dangerouslySetInnerHTML).
 * Supports **bold**, *italic*, `code/math` (auto-converting LaTeX like \sqrt{3}
 * and n^2 into crisp textbook Unicode math), and balanced inline $math$.
 */
function renderInlineTokens(line: string, keyPrefix: string): React.ReactNode[] {
  const normalizedLine = line.replace(
    /\\(?:sqrt(?:\[[^\]]+\])?\{[^{}]+\}|frac\{[^{}]+\}\{[^{}]+\}|times\b|div\b|pm\b|leq?\b|geq?\b|neq?\b|Rightarrow\b|implies\b|propto\b|pi\b|theta\b|alpha\b|beta\b|Delta\b|cdot\b|infty\b|therefore\b|because\b)/g,
    (match) => formatMathExpression(match)
  );
  const parts = normalizedLine.split(
    /(\*\*[^*]+\*\*|`[^`]+`|\$(?!\s)(?:[^$\\]|\\.)+?(?<!\s)\$|\*(?!\s)[^*\n]+?(?<!\s)\*)/g
  );
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-white">
          {renderInlineTokens(part.slice(2, -2), `${key}-b`)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      const inner = part.slice(1, -1);
      const formatted = formatMathExpression(inner);
      if (looksLikeMath(inner) || looksLikeMath(formatted)) {
        return (
          <span
            key={key}
            className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-teal-950/75 border border-teal-400/35 text-teal-100 font-serif tracking-wide text-[13.5px] leading-snug"
          >
            {formatted}
          </span>
        );
      }
      return (
        <code
          key={key}
          className="px-1 py-0.5 rounded bg-slate-950/90 border border-slate-700/80 text-emerald-300 font-mono text-[12px]"
        >
          {formatted}
        </code>
      );
    }
    if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
      const inner = part.slice(1, -1);
      // Avoid mis-styling currency values like "$100" (requires non-digit or math symbol)
      if (!/^\d+(?:[.,]\d+)?$/.test(inner)) {
        return (
          <span
            key={key}
            className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-teal-950/75 border border-teal-400/35 text-teal-100 font-serif tracking-wide text-[13.5px] leading-snug"
          >
            {formatMathExpression(inner)}
          </span>
        );
      }
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={key} className="italic text-slate-200">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function isTableRow(line: string): boolean {
  const t = line.trim();
  return t.startsWith("|") && t.endsWith("|") && t.split("|").length >= 3;
}

function isTableSeparator(line: string): boolean {
  const t = line.trim();
  return /^\|(?:\s*:?-{2,}:?\s*\|)+$/.test(t);
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .slice(1, -1)
    .split("|")
    .map((c) => c.trim());
}

function SafeAssistantText({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: { kind: "ul" | "ol"; content: string; marker?: string }[] = [];

  const flushList = (keyBase: number) => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].kind === "ol";
    const ListTag = isOrdered ? "ol" : "ul";
    blocks.push(
      <ListTag
        key={`list-${keyBase}`}
        className={
          isOrdered
            ? "my-1.5 pl-4 space-y-1 list-none"
            : "my-1.5 pl-4 space-y-1 list-disc marker:text-emerald-400"
        }
      >
        {listItems.map((item, idx) => (
          <li key={`li-${keyBase}-${idx}`} className="leading-relaxed">
            {isOrdered && item.marker ? (
              <span className="font-semibold text-emerald-300 mr-1.5">{item.marker}</span>
            ) : null}
            {renderInlineTokens(item.content, `li-${keyBase}-${idx}`)}
          </li>
        ))}
      </ListTag>
    );
    listItems = [];
  };

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      flushList(i);
      i++;
      continue;
    }

    // Fenced code / formula block (``` ... ```)
    if (trimmed.startsWith("```")) {
      flushList(i);
      const codeLines: string[] = [];
      const startIdx = i;
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // consume closing fence
      blocks.push(
        <pre
          key={`code-${startIdx}`}
          className="my-1.5 p-2.5 rounded-xl bg-slate-950 border border-slate-700/80 text-emerald-200 font-mono text-[12px] overflow-x-auto leading-relaxed whitespace-pre-wrap break-words"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      continue;
    }

    // Display math block ($$ ... $$)
    if (trimmed.startsWith("$$")) {
      flushList(i);
      const startIdx = i;
      if (trimmed.endsWith("$$") && trimmed.length > 4) {
        const expr = formatMathExpression(trimmed.slice(2, -2).trim());
        blocks.push(
          <div
            key={`math-${startIdx}`}
            className="my-1.5 px-3 py-2 rounded-xl bg-teal-950/75 border border-teal-400/35 text-teal-100 font-serif text-[14.5px] tracking-wide overflow-x-auto text-center"
          >
            {expr}
          </div>
        );
        i++;
        continue;
      }
      const mathLines: string[] = [trimmed.slice(2)];
      i++;
      while (i < lines.length) {
        const lt = lines[i].trim();
        if (lt.endsWith("$$")) {
          if (lt.length > 2) mathLines.push(lt.slice(0, -2));
          i++;
          break;
        }
        mathLines.push(lines[i]);
        i++;
      }
      blocks.push(
        <div
          key={`math-${startIdx}`}
          className="my-1.5 px-3 py-2 rounded-xl bg-teal-950/75 border border-teal-400/35 text-teal-100 font-serif text-[14.5px] tracking-wide overflow-x-auto text-center whitespace-pre-wrap"
        >
          {formatMathExpression(mathLines.join("\n").trim())}
        </div>
      );
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushList(i);
      blocks.push(<hr key={`hr-${i}`} className="my-2 border-slate-800" />);
      i++;
      continue;
    }

    // Markdown table
    if (
      isTableRow(trimmed) &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      flushList(i);
      const startIdx = i;
      const headers = parseTableCells(trimmed);
      i += 2; // skip header & separator
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(parseTableCells(lines[i]));
        i++;
      }
      blocks.push(
        <div key={`tbl-${startIdx}`} className="my-2 overflow-x-auto rounded-lg border border-slate-700/80">
          <table className="w-full text-[11px] text-left border-collapse">
            <thead className="bg-slate-800/90 text-emerald-300">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-2 py-1.5 font-semibold border-b border-slate-700 whitespace-nowrap">
                    {renderInlineTokens(h, `th-${startIdx}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/90 bg-slate-950/60">
              {rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  {r.map((cell, cIdx) => (
                    <td key={cIdx} className="px-2 py-1.5 text-slate-200 align-top">
                      {renderInlineTokens(cell, `td-${startIdx}-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList(i);
      blocks.push(
        <p key={`h-${i}`} className="font-semibold text-emerald-300 text-[13px] pt-1.5 pb-0.5">
          {renderInlineTokens(headingMatch[2], `h-${i}`)}
        </p>
      );
      i++;
      continue;
    }

    // Bullet lists
    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].kind !== "ul") flushList(i);
      listItems.push({ kind: "ul", content: bulletMatch[1] });
      i++;
      continue;
    }

    // Numbered / Bengali MCQ option lists
    const orderedMatch = trimmed.match(/^([0-9০-৯]+[.)]|[কখগঘ][.)])\s+(.+)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && listItems[0].kind !== "ol") flushList(i);
      listItems.push({ kind: "ol", marker: orderedMatch[1], content: orderedMatch[2] });
      i++;
      continue;
    }

    flushList(i);
    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed my-1">
        {renderInlineTokens(trimmed, `p-${i}`)}
      </p>
    );
    i++;
  }

  flushList(lines.length);
  return <div className="space-y-0.5 text-[13px] text-slate-100 break-words">{blocks}</div>;
}

function splitAiTextForTts(raw: string): string[] {
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$?([^$]+)\$\$?/g, " $1 ")
    .replace(/^\|?\s*:?-{2,}:?\s*\|.*$/gm, " ")
    .replace(/\|/g, " ")
    .replace(/^[-*•#>]+\s*/gm, "")
    .replace(/[*`_~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return [];
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < cleaned.length && chunks.length < MAX_TTS_CHUNKS) {
    let end = Math.min(cleaned.length, cursor + TTS_CHUNK_CHARS);
    if (end < cleaned.length) {
      const slice = cleaned.slice(cursor, end);
      const breakPos = Math.max(slice.lastIndexOf("।"), slice.lastIndexOf("."), slice.lastIndexOf(" "));
      if (breakPos > TTS_CHUNK_CHARS * 0.4) {
        end = cursor + breakPos + 1;
      }
    }
    const piece = cleaned.slice(cursor, end).trim();
    if (piece) chunks.push(piece);
    cursor = end;
  }
  return chunks;
}

function formatResetTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "শীঘ্রই";
    return dt.toLocaleTimeString("bn-BD", {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "শীঘ্রই";
  }
}

function formatCountdownBn(iso: string, nowMs: number): { text: string; expired: boolean } {
  try {
    const target = new Date(iso).getTime();
    if (Number.isNaN(target)) return { text: "শীঘ্রই", expired: false };
    const diffSec = Math.floor((target - nowMs) / 1000);
    if (diffSec <= 0) return { text: "এখনই", expired: true };
    const totalMins = Math.ceil(diffSec / 60);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hrs > 0 && mins > 0) {
      return { text: `${toBengaliNumerals(hrs)} ঘণ্টা ${toBengaliNumerals(mins)} মিনিট পর`, expired: false };
    }
    if (hrs > 0) {
      return { text: `${toBengaliNumerals(hrs)} ঘণ্টা পর`, expired: false };
    }
    return { text: `${toBengaliNumerals(Math.max(1, mins))} মিনিট পর`, expired: false };
  } catch {
    return { text: "শীঘ্রই", expired: false };
  }
}

export function AiAssistantDrawer({
  isOpen,
  onClose,
  ebookId,
  isSample = false,
  currentPage,
  totalPages,
  getPageText,
  onJumpToPage,
  onAddStudyNote,
  onNotify,
}: AiAssistantDrawerProps) {
  const [quota, setQuota] = useState<AiQuotaData | null>(null);
  const [loadingQuota, setLoadingQuota] = useState<boolean>(false);
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState<string>("");
  const [asking, setAsking] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastAskedPage, setLastAskedPage] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceLang, setVoiceLang] = useState<"bn-BD" | "en-US">("bn-BD");
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioSessionRef = useRef<number>(0);
  const recognitionRef = useRef<any>(null);
  const voiceBaseTextRef = useRef<string>("");
  const scrollBottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const stopVoiceTyping = useCallback(() => {
    try {
      recognitionRef.current?.stop?.();
    } catch {}
    recognitionRef.current = null;
    setIsListening(false);
    setVoiceStatus(null);
  }, []);

  const toggleVoiceTyping = useCallback(() => {
    if (isListening) {
      stopVoiceTyping();
      return;
    }
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      onNotify?.(
        "এই ব্রাউজারে ভয়েস টাইপিং সাপোর্ট করে না। অনুগ্রহ করে Chrome, Safari বা Edge ব্যবহার করুন।",
        true
      );
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = voiceLang;
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      voiceBaseTextRef.current = question.trim() ? `${question.trim()} ` : "";

      rec.onstart = () => {
        setIsListening(true);
        setVoiceStatus(
          voiceLang === "bn-BD"
            ? "শুনছি... বাংলায় প্রশ্ন বলুন"
            : "Listening... speak your question"
        );
      };
      rec.onresult = (event: any) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = 0; i < event.results.length; i++) {
          const transcript = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) finalChunk += transcript;
          else interimChunk += transcript;
        }
        const combined = `${voiceBaseTextRef.current}${finalChunk}${interimChunk}`.slice(
          0,
          MAX_QUESTION_CHARS
        );
        setQuestion(combined);
      };
      rec.onerror = (event: any) => {
        const code = event?.error;
        if (code === "not-allowed" || code === "service-not-allowed") {
          onNotify?.("মাইক্রোফোনের অনুমতি দিন, তারপর আবার চেষ্টা করুন।", true);
        } else if (code === "no-speech") {
          onNotify?.("কোনো কথা শোনা যায়নি। আবার চেষ্টা করুন।", true);
        } else if (code !== "aborted") {
          onNotify?.("ভয়েস টাইপিং চালু করা যায়নি।", true);
        }
        stopVoiceTyping();
      };
      rec.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
        setVoiceStatus(null);
      };
      recognitionRef.current = rec;
      rec.start();
    } catch {
      stopVoiceTyping();
      onNotify?.("ভয়েস টাইপিং চালু করা যায়নি।", true);
    }
  }, [isListening, voiceLang, question, onNotify, stopVoiceTyping]);

  const stopAudio = useCallback(() => {
    audioSessionRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setPlayingId(null);
    setLoadingAudioId(null);
  }, []);

  // Reset/restore conversation cleanly when active book changes (persisted in sessionStorage)
  useEffect(() => {
    stopAudio();
    stopVoiceTyping();
    setQuota(null);
    setQuotaError(null);
    setErrorMsg(null);
    setQuestion("");
    setLastAskedPage(null);
    if (typeof window !== "undefined" && ebookId) {
      try {
        const saved = window.sessionStorage.getItem(
          `porasuna_ai_chat_${ebookId}_${isSample ? "sample" : "full"}`
        );
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setMessages(parsed.slice(-20));
            return;
          }
        }
      } catch {}
    }
    setMessages([]);
  }, [ebookId, isSample, stopAudio, stopVoiceTyping]);

  useEffect(() => {
    if (typeof window === "undefined" || !ebookId) return;
    try {
      const key = `porasuna_ai_chat_${ebookId}_${isSample ? "sample" : "full"}`;
      if (messages.length === 0) {
        window.sessionStorage.removeItem(key);
      } else {
        window.sessionStorage.setItem(key, JSON.stringify(messages.slice(-20)));
      }
    } catch {}
  }, [messages, ebookId, isSample]);

  useEffect(() => {
    if (!isOpen) {
      stopAudio();
      stopVoiceTyping();
    }
  }, [isOpen, stopAudio, stopVoiceTyping]);

  useEffect(() => {
    return () => {
      stopAudio();
      stopVoiceTyping();
    };
  }, [stopAudio, stopVoiceTyping]);

  // Close drawer with Escape (only when not exiting browser fullscreen)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  // Auto-focus composer on desktop only (avoid aggressive mobile keyboard popup)
  useEffect(() => {
    if (!isOpen) return;
    if (typeof window !== "undefined" && window.innerWidth >= 640) {
      const t = setTimeout(() => textareaRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  const loadQuota = useCallback(async () => {
    if (!ebookId) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setQuotaError("আপনি অফলাইনে আছেন। AI ব্যবহার করতে ইন্টারনেট সংযোগ প্রয়োজন।");
      return;
    }
    setLoadingQuota(true);
    setQuotaError(null);
    try {
      const res = await apiClient.get<AiQuotaData>(
        `/ebooks/${encodeURIComponent(ebookId)}/ai-quota?is_sample=${isSample ? "true" : "false"}`
      );
      if (res?.success && res.data) {
        setQuota(res.data);
      }
    } catch (err) {
      const msg =
        err instanceof PorasunaApiError
          ? err.message
          : "AI কোটা তথ্য লোড করা যায়নি। ইন্টারনেট সংযোগ যাচাই করুন।";
      setQuotaError(msg);
    } finally {
      setLoadingQuota(false);
    }
  }, [ebookId, isSample]);

  useEffect(() => {
    if (isOpen && ebookId) {
      loadQuota();
    }
  }, [isOpen, ebookId, loadQuota]);

  // Live ticking countdown when quota is exhausted; auto-reloads quota at reset
  useEffect(() => {
    if (!isOpen || !quota || quota.remaining_today > 0) return;
    setNowMs(Date.now());
    const timer = setInterval(() => {
      const nextNow = Date.now();
      setNowMs(nextNow);
      const target = new Date(quota.resets_at).getTime();
      if (!Number.isNaN(target) && nextNow >= target) {
        clearInterval(timer);
        loadQuota();
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [isOpen, quota, loadQuota]);

  useEffect(() => {
    if (isOpen) {
      scrollBottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages.length, asking, isOpen]);

  const sendAsk = useCallback(
    async (
      action: AiActionId,
      customText?: string,
      chipLabel?: string,
      retryMessageId?: string
    ) => {
      if (asking || !ebookId) return;
      if (quota && (!quota.enabled || !quota.configured)) return;

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setErrorMsg("আপনি বর্তমানে অফলাইনে আছেন। AI অ্যাসিস্ট্যান্ট ব্যবহার করতে ইন্টারনেট সংযোগ প্রয়োজন।");
        return;
      }

      const trimmedQuestion = (customText ?? "").trim().slice(0, MAX_QUESTION_CHARS);
      if (action === "custom" && !trimmedQuestion) return;

      setErrorMsg(null);
      setAsking(true);

      const userLabel = chipLabel || trimmedQuestion;
      const targetUserId =
        retryMessageId || `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const retryPayload: RetryPayload = {
        action,
        question: trimmedQuestion,
        label: userLabel,
      };

      // Only pass valid completed turns into multi-turn conversation history
      const historySnapshot = messages
        .filter((m) => !m.failed && m.id !== retryMessageId)
        .slice(-4)
        .map((m) => ({ role: m.role, text: m.text.slice(0, 600) }));

      if (retryMessageId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === retryMessageId
              ? { ...m, failed: false, errorText: undefined }
              : m
          )
        );
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: targetUserId,
            role: "user",
            text: userLabel,
            action,
            pageNumber: currentPage,
            retryPayload,
          },
        ]);
        if (action === "custom") {
          setQuestion("");
        }
      }

      try {
        let rawPageText = "";
        try {
          rawPageText = (await getPageText()) || "";
        } catch {
          rawPageText = "";
        }
        const cleanContext = rawPageText.replace(/\s+/g, " ").trim().slice(0, MAX_CONTEXT_CHARS);
        const noPageText = cleanContext.length < 20;

        const res = await apiClient.post<AiAskResponseData>(
          `/ebooks/${encodeURIComponent(ebookId)}/ai-ask`,
          {
            question: action === "custom" ? trimmedQuestion : "",
            action,
            page_number: Math.max(1, currentPage || 1),
            page_context: cleanContext,
            selected_text: "",
            conversation: action === "custom" ? historySnapshot : [],
            is_sample: isSample,
          }
        );

        if (res?.success && res.data) {
          const d = res.data;
          setLastAskedPage(d.page_number || currentPage);
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              role: "assistant",
              text: d.answer,
              action,
              pageNumber: d.page_number || currentPage,
              promptLabel: userLabel,
              cached: Boolean(d.cached),
              citations: Array.isArray(d.citations) ? d.citations : [],
              source: d.source,
              noPageText: noPageText && (!Array.isArray(d.citations) || d.citations.length === 0),
            },
          ]);
          setQuota((prev) =>
            prev
              ? {
                  ...prev,
                  remaining_today: d.remaining_today,
                  daily_limit: d.daily_limit,
                  used_today:
                    typeof d.used_today === "number"
                      ? d.used_today
                      : Math.max(0, d.daily_limit - d.remaining_today),
                  resets_at: d.resets_at || prev.resets_at,
                  seconds_until_reset: d.seconds_until_reset ?? prev.seconds_until_reset,
                  reset_in_text: d.reset_in_text || prev.reset_in_text,
                  reset_time_bn: d.reset_time_bn || prev.reset_time_bn,
                  allow_answer_copy:
                    typeof d.allow_answer_copy === "boolean"
                      ? d.allow_answer_copy
                      : prev.allow_answer_copy,
                }
              : prev
          );
        }
      } catch (err) {
        const msg =
          err instanceof PorasunaApiError
            ? err.message
            : "AI থেকে উত্তর পাওয়া যায়নি। ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === targetUserId
              ? { ...m, failed: true, errorText: msg, retryPayload }
              : m
          )
        );
        if (err instanceof PorasunaApiError && err.code === "AI_DAILY_LIMIT_REACHED") {
          setQuota((prev) =>
            prev
              ? {
                  ...prev,
                  remaining_today: 0,
                  used_today:
                    typeof err.details?.used_today === "number"
                      ? err.details.used_today
                      : prev.daily_limit,
                  resets_at: err.details?.resets_at || prev.resets_at,
                  seconds_until_reset: err.details?.seconds_until_reset ?? prev.seconds_until_reset,
                  reset_in_text: err.details?.reset_in_text || prev.reset_in_text,
                  reset_time_bn: err.details?.reset_time_bn || prev.reset_time_bn,
                }
              : prev
          );
        }
      } finally {
        setAsking(false);
      }
    },
    [asking, ebookId, quota, messages, currentPage, getPageText, isSample]
  );

  const handleSaveNote = async (msg: ChatMessage, noteType: "note" | "flashcard") => {
    if (!onAddStudyNote || isSample) return;
    const key = `${msg.id}-${noteType}`;
    setSavingKey(key);
    try {
      const saved = await onAddStudyNote({
        page_number: msg.pageNumber,
        note_type: noteType,
        color: noteType === "flashcard" ? "emerald" : "sky",
        quote_text: (msg.promptLabel || `পৃষ্ঠা ${msg.pageNumber}`).slice(0, 240),
        note_text: msg.text.slice(0, MAX_NOTE_SAVE_CHARS),
      });
      if (saved) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? {
                  ...m,
                  savedNote: noteType === "note" ? true : m.savedNote,
                  savedCard: noteType === "flashcard" ? true : m.savedCard,
                }
              : m
          )
        );
        onNotify?.(
          noteType === "flashcard"
            ? "ফ্ল্যাশকার্ড হিসেবে সংরক্ষণ হয়েছে"
            : "স্টাডি নোটে সংরক্ষণ হয়েছে"
        );
      } else {
        onNotify?.("সংরক্ষণ করা যায়নি। পুনরায় চেষ্টা করুন।", true);
      }
    } catch {
      onNotify?.("সংরক্ষণ করা যায়নি। পুনরায় চেষ্টা করুন।", true);
    } finally {
      setSavingKey(null);
    }
  };

  const handleListen = async (msg: ChatMessage) => {
    if (playingId === msg.id || loadingAudioId === msg.id) {
      stopAudio();
      return;
    }
    stopAudio();
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      onNotify?.("অডিও শুনতে ইন্টারনেট সংযোগ প্রয়োজন।", true);
      return;
    }
    const chunks = splitAiTextForTts(msg.text);
    if (chunks.length === 0) return;

    const mySession = audioSessionRef.current;
    setLoadingAudioId(msg.id);

    const playChunk = async (idx: number) => {
      if (audioSessionRef.current !== mySession) return;
      if (idx >= chunks.length) {
        stopAudio();
        return;
      }
      try {
        const { blob } = await apiClient.postBinary(
          `/ebooks/${encodeURIComponent(ebookId)}/tts`,
          {
            text: chunks[idx],
            is_sample: isSample,
            voice_gender: "female",
          }
        );
        if (audioSessionRef.current !== mySession) return;
        if (audioUrlRef.current) {
          URL.revokeObjectURL(audioUrlRef.current);
          audioUrlRef.current = null;
        }
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          playChunk(idx + 1);
        };
        audio.onerror = () => {
          if (audioSessionRef.current === mySession) {
            stopAudio();
            onNotify?.("অডিও প্লে করা যায়নি।", true);
          }
        };
        setLoadingAudioId(null);
        setPlayingId(msg.id);
        await audio.play();
      } catch {
        if (audioSessionRef.current === mySession) {
          stopAudio();
          onNotify?.("অডিও ইঞ্জিন এই মুহূর্তে ব্যস্ত বা অফলাইন।", true);
        }
      }
    };

    await playChunk(0);
  };

  const handleCopy = async (msg: ChatMessage) => {
    if (!quota?.allow_answer_copy) return;
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1500);
    } catch {
      onNotify?.("কপি করা সম্ভব হয়নি।", true);
    }
  };

  if (!isOpen) return null;

  const isUnavailable = Boolean(quota && (!quota.enabled || !quota.configured));
  const isQuotaExhausted = Boolean(
    quota && quota.enabled && quota.configured && quota.remaining_today <= 0
  );
  const allowCopy = Boolean(quota?.allow_answer_copy);
  const pageChangedSinceLastAsk =
    messages.length > 0 && lastAskedPage !== null && lastAskedPage !== currentPage;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="AI স্টাডি অ্যাসিস্ট্যান্ট"
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-xs"
        onClick={onClose}
      />
      <aside className="relative z-10 w-full sm:max-w-md h-[100dvh] bg-slate-950/95 border-l border-slate-800 shadow-2xl flex flex-col text-slate-100 backdrop-blur-xl">
        {/* Header */}
        <div className="px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500/25 to-teal-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white truncate">
                AI স্টাডি অ্যাসিস্ট্যান্ট
              </h3>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-0.5">
                <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-emerald-300 font-mono">
                  পৃষ্ঠা {toBengaliNumerals(Math.max(1, currentPage))}
                  {totalPages > 0 ? `/${toBengaliNumerals(totalPages)}` : ""}
                </span>
                {loadingQuota ? (
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Loader2 className="w-2.5 h-2.5 animate-spin" /> যাচাই হচ্ছে...
                  </span>
                ) : quota && quota.enabled && quota.configured ? (
                  <span
                    title={`মোট দৈনিক লিমিট: ${quota.daily_limit} | আজ করেছেন: ${quota.used_today} | বাকি: ${quota.remaining_today} | রিসেট: ${quota.reset_time_bn || formatResetTime(quota.resets_at)}`}
                    className={`px-1.5 py-0.5 rounded border font-mono ${
                      quota.remaining_today <= 2
                        ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                        : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    }`}
                  >
                    মোট: {toBengaliNumerals(quota.daily_limit)} • করেছেন: {toBengaliNumerals(quota.used_today)} • বাকি: {toBengaliNumerals(quota.remaining_today)}
                  </span>
                ) : null}
                {quota?.rag_indexed && !isSample && (
                  <span
                    title={`পুরো বইয়ের ${toBengaliNumerals(quota.rag_chunks_count || 0)}টি অংশ ইনডেক্স করা আছে`}
                    className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-sky-300 font-medium"
                  >
                    পুরো বই RAG
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  setMessages([]);
                  setErrorMsg(null);
                  setLastAskedPage(null);
                }}
                title="চ্যাট মুছুন"
                aria-label="চ্যাট মুছুন"
                className="p-2 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-800/80 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="বন্ধ করুন"
              aria-label="AI অ্যাসিস্ট্যান্ট বন্ধ করুন"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quota Load Error Banner */}
        {quotaError && !quota && (
          <div className="mx-3 mt-2.5 p-2.5 rounded-xl bg-rose-950/35 border border-rose-500/35 text-xs text-rose-200 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-start gap-2 min-w-0">
              <WifiOff className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{quotaError}</p>
            </div>
            <button
              type="button"
              onClick={loadQuota}
              disabled={loadingQuota}
              className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-[10px] font-semibold shrink-0 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> চেষ্টা করুন
            </button>
          </div>
        )}

        {/* Status Banners */}
        {isUnavailable && quota && (
          <div className="mx-3 mt-2.5 p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/35 text-xs text-amber-200 flex items-start gap-2 shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              {!quota.enabled
                ? quota.disabled_message || "AI স্টাডি অ্যাসিস্ট্যান্ট বর্তমানে সাময়িকভাবে বন্ধ আছে।"
                : "AI স্টাডি অ্যাসিস্ট্যান্ট এখনো কনফিগার করা হয়নি। সার্ভারে GEMINI_API_KEY যুক্ত হলেই এটি সচল হবে।"}
            </p>
          </div>
        )}

        {isQuotaExhausted && quota && (() => {
          const countdown = formatCountdownBn(quota.resets_at, nowMs);
          return (
            <div className="mx-3 mt-2.5 p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/35 text-xs text-amber-200 flex items-start gap-2 shrink-0">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed space-y-1">
                <p>
                  {quota.quota_exhausted_message ||
                    `আজকের নতুন প্রশ্নের সীমা (${toBengaliNumerals(quota.daily_limit)}টি) শেষ হয়েছে (ব্যবহার করেছেন: ${toBengaliNumerals(quota.used_today)}/${toBengaliNumerals(quota.daily_limit)})।`}
                </p>
                <p className="text-[11px] font-semibold text-amber-300">
                  {countdown.expired
                    ? "কোটা রিসেট হয়েছে — রিফ্রেশ হচ্ছে..."
                    : `আবার প্রশ্ন করতে পারবেন: ঠিক ${countdown.text} (${quota.reset_time_bn || formatResetTime(quota.resets_at)} থেকে)।`}
                </p>
                <p className="text-[10px] text-amber-200/80">
                  তবে আগে তৈরি ক্যাশড দ্রুত উত্তর এখনো দেখতে পারবেন।
                </p>
              </div>
            </div>
          );
        })()}

        {pageChangedSinceLastAsk && (
          <div className="mx-3 mt-2 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] text-slate-300 flex items-center justify-between shrink-0">
            <span>
              আপনি এখন <strong className="text-emerald-300">পৃষ্ঠা {toBengaliNumerals(currentPage)}</strong>-এ আছেন — নতুন প্রশ্ন এই পৃষ্ঠা থেকে হবে
            </span>
          </div>
        )}

        {/* Quick Action Chips */}
        <div className="px-3 py-2.5 border-b border-slate-800/80 shrink-0">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_ACTIONS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                disabled={asking || isUnavailable}
                onClick={() => sendAsk(id, "", label)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-slate-900 hover:bg-emerald-600/20 border border-slate-700/80 hover:border-emerald-500/50 text-[11px] font-medium text-slate-200 hover:text-emerald-200 transition disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Icon className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 space-y-3">
          {messages.length === 0 && !asking && (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 text-slate-400">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center mb-3">
                <Sparkles className="w-6 h-6 text-emerald-400" />
              </div>
              <h4 className="text-sm font-semibold text-slate-200 mb-1">
                এই পৃষ্ঠা নিয়ে যা জানতে চান জিজ্ঞাসা করুন
              </h4>
              <p className="text-xs leading-relaxed text-slate-400 max-w-xs">
                উপরের যেকোনো দ্রুত বাটনে ক্লিক করুন অথবা নিচে নিজের প্রশ্ন লিখুন। উত্তরগুলো সরাসরি{" "}
                <strong className="text-slate-300">পৃষ্ঠা {toBengaliNumerals(Math.max(1, currentPage))}</strong>{" "}
                থেকে ব্যাখ্যা করে দেওয়া হবে।
              </p>
              {isSample && (
                <p className="mt-3 text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                  নমুনা প্রিভিউ: দৈনিক সীমিত প্রশ্ন করা যাবে; নোট ও ফ্ল্যাশকার্ড সেভ করতে সম্পূর্ণ বইটি কিনুন।
                </p>
              )}
            </div>
          )}

          {messages.map((msg) =>
            msg.role === "user" ? (
              <div key={msg.id} className="flex flex-col items-end gap-1">
                <div
                  className={`max-w-[85%] rounded-2xl rounded-tr-sm border px-3 py-2 text-[13px] leading-relaxed break-words ${
                    msg.failed
                      ? "bg-rose-950/40 border-rose-500/45 text-rose-100"
                      : "bg-emerald-600/25 border-emerald-500/35 text-emerald-50"
                  }`}
                >
                  {msg.text}
                </div>
                {msg.failed && (
                  <div className="max-w-[90%] flex flex-wrap items-center justify-end gap-1.5 text-[10px] text-rose-300">
                    <span>{msg.errorText || "পাঠানো যায়নি"}</span>
                    {msg.retryPayload && (
                      <button
                        type="button"
                        disabled={asking}
                        onClick={() =>
                          sendAsk(
                            msg.retryPayload!.action,
                            msg.retryPayload!.question,
                            msg.retryPayload!.label,
                            msg.id
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-100 font-semibold transition disabled:opacity-40"
                      >
                        <RotateCcw className="w-2.5 h-2.5" /> আবার চেষ্টা করুন
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div key={msg.id} className="flex justify-start">
                <div className="w-full max-w-[96%] rounded-2xl rounded-tl-sm bg-slate-900/90 border border-slate-800 px-3 py-2.5 space-y-2 shadow-sm">
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-300">
                      <Sparkles className="w-3 h-3" /> পৃষ্ঠা {toBengaliNumerals(msg.pageNumber)}
                    </span>
                    {msg.cached && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-medium">
                        <Zap className="w-2.5 h-2.5" /> তাৎক্ষণিক ক্যাশ
                      </span>
                    )}
                  </div>

                  {msg.noPageText && (
                    <div className="px-2 py-1 rounded-lg bg-slate-950/90 border border-slate-800 text-[10px] text-slate-400 leading-snug">
                      এই পৃষ্ঠায় পর্যাপ্ত পাঠ্য টেক্সট পাওয়া যায়নি (স্ক্যানকৃত ছবি হতে পারে) — সাধারণ ধারণা দিয়ে উত্তর দেওয়া হয়েছে।
                    </div>
                  )}

                  {/* Answer body — protected with select-none unless allow_answer_copy is enabled */}
                  <div
                    className={allowCopy ? "select-text" : "select-none"}
                    style={
                      allowCopy
                        ? undefined
                        : { userSelect: "none", WebkitUserSelect: "none" }
                    }
                  >
                    <SafeAssistantText text={msg.text} />
                  </div>

                  {/* Clickable Book-Wide RAG Page Citations */}
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="pt-1 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] text-slate-400">তথ্যসূত্র:</span>
                      {msg.citations.map((cit) => (
                        <button
                          key={`${msg.id}-cit-${cit.page_number}`}
                          type="button"
                          title={cit.snippet || `পৃষ্ঠা ${cit.page_number}-এ যান`}
                          onClick={() => {
                            onJumpToPage?.(cit.page_number);
                            if (typeof window !== "undefined" && window.innerWidth < 640) {
                              onClose();
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-[10px] font-semibold text-sky-300 transition"
                        >
                          <BookOpen className="w-2.5 h-2.5" />
                          <span>পৃষ্ঠা {toBengaliNumerals(cit.page_number)}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Per-answer actions */}
                  <div className="pt-1.5 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isSample || !onAddStudyNote || savingKey === `${msg.id}-note` || msg.savedNote}
                      onClick={() => handleSaveNote(msg, "note")}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-sky-600/20 border border-slate-700/80 hover:border-sky-500/40 text-[10px] text-slate-300 hover:text-sky-200 transition disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {msg.savedNote ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : savingKey === `${msg.id}-note` ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <StickyNote className="w-3 h-3 text-sky-400" />
                      )}
                      <span>{msg.savedNote ? "নোটে সেভড" : "নোটে সেভ"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSample || !onAddStudyNote || savingKey === `${msg.id}-flashcard` || msg.savedCard}
                      onClick={() => handleSaveNote(msg, "flashcard")}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-emerald-600/20 border border-slate-700/80 hover:border-emerald-500/40 text-[10px] text-slate-300 hover:text-emerald-200 transition disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {msg.savedCard ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : savingKey === `${msg.id}-flashcard` ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Layers className="w-3 h-3 text-emerald-400" />
                      )}
                      <span>{msg.savedCard ? "কার্ড সেভড" : "ফ্ল্যাশকার্ড"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleListen(msg)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] transition ${
                        playingId === msg.id
                          ? "bg-emerald-600/25 border-emerald-500/50 text-emerald-200"
                          : "bg-slate-800/80 hover:bg-slate-700 border-slate-700/80 text-slate-300"
                      }`}
                    >
                      {loadingAudioId === msg.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : playingId === msg.id ? (
                        <Square className="w-3 h-3" />
                      ) : (
                        <Volume2 className="w-3 h-3 text-amber-300" />
                      )}
                      <span>{playingId === msg.id ? "থামান" : "শুনুন"}</span>
                    </button>

                    {allowCopy && (
                      <button
                        type="button"
                        onClick={() => handleCopy(msg)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700/80 text-[10px] text-slate-300 transition ml-auto"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === msg.id ? "কপি হয়েছে" : "কপি"}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          )}

          {asking && (
            <div className="flex justify-start" aria-live="polite">
              <div className="rounded-2xl rounded-tl-sm bg-slate-900 border border-slate-800 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>বইয়ের এই পৃষ্ঠা বিশ্লেষণ করে উত্তর তৈরি হচ্ছে...</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{errorMsg}</p>
            </div>
          )}

          <div ref={scrollBottomRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            stopVoiceTyping();
            sendAsk("custom", question);
          }}
          className="px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-800 bg-slate-950/95 shrink-0 space-y-1.5"
        >
          {voiceStatus && (
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-rose-950/60 border border-rose-500/40 text-[11px] text-rose-200 animate-pulse">
              <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
              <span>{voiceStatus}</span>
            </div>
          )}
          <div className="flex items-end gap-1.5">
            <textarea
              ref={textareaRef}
              value={question}
              onChange={(e) => setQuestion(e.target.value.slice(0, MAX_QUESTION_CHARS))}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  stopVoiceTyping();
                  sendAsk("custom", question);
                }
              }}
              rows={2}
              maxLength={MAX_QUESTION_CHARS}
              disabled={asking || isUnavailable || isQuotaExhausted}
              placeholder="এই পৃষ্ঠা থেকে যা জানতে চান লিখুন বা মাইকে বলুন..."
              className="flex-1 resize-none rounded-xl bg-slate-900 border border-slate-700/90 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/40 px-3 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 disabled:opacity-50"
            />
            <button
              type="button"
              onClick={toggleVoiceTyping}
              disabled={asking || isUnavailable || isQuotaExhausted}
              title={
                isListening
                  ? "ভয়েস টাইপিং বন্ধ করুন"
                  : `ভয়েস টাইপিং শুরু করুন (${voiceLang === "bn-BD" ? "বাংলা" : "English"})`
              }
              aria-label="ভয়েস টাইপিং"
              className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 transition disabled:opacity-45 ${
                isListening
                  ? "bg-rose-600 hover:bg-rose-500 border-rose-400 text-white animate-pulse"
                  : "bg-slate-900 hover:bg-slate-800 border-slate-700 text-emerald-300"
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <button
              type="submit"
              disabled={asking || isUnavailable || isQuotaExhausted || !question.trim()}
              title="প্রশ্ন পাঠান"
              aria-label="প্রশ্ন পাঠান"
              className="h-10 w-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white flex items-center justify-center shrink-0 transition"
            >
              {asking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-500 px-0.5 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="truncate">Enter পাঠাতে • Shift+Enter নতুন লাইন</span>
              <button
                type="button"
                onClick={() => {
                  stopVoiceTyping();
                  setVoiceLang((l) => (l === "bn-BD" ? "en-US" : "bn-BD"));
                }}
                title="ভয়েস টাইপিংয়ের ভাষা বদলান"
                className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-300 font-semibold shrink-0 hover:bg-slate-800"
              >
                {voiceLang === "bn-BD" ? "🎤 বাং" : "🎤 EN"}
              </button>
            </div>
            <span
              className={`font-mono shrink-0 ${
                question.length >= MAX_QUESTION_CHARS - 50 ? "text-amber-400" : ""
              }`}
            >
              {toBengaliNumerals(question.length)}/{toBengaliNumerals(MAX_QUESTION_CHARS)}
            </span>
          </div>
        </form>
      </aside>
    </div>
  );
}

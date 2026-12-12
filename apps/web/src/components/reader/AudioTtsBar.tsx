"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Volume2,
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  X,
  Loader2,
  LocateFixed,
  BookOpen,
  Presentation,
  MessagesSquare,
  Zap,
  Sparkles,
} from "lucide-react";
import { toBengaliNumerals } from "@/lib/utils";
import { apiClient } from "@/lib/api-client";
import { getDeviceFingerprint } from "@/lib/fingerprint";
import {
  ReadableChunk,
  ReadablePageContent,
  TtsLang,
  TtsReadingMode,
  buildLocalModeFallbackChunks,
  normalizeTextForSpeech,
  segmentBilingualText,
  splitCleanSentences,
} from "./tts-text";

interface AudioTtsBarProps {
  isOpen: boolean;
  onClose: () => void;
  currentPage: number;
  totalPages: number;
  isHudVisible: boolean;
  ebookId?: string;
  isSample?: boolean;
  /** Async extractor returning clean readable text of the current active page */
  getPageText: () => Promise<string>;
  /** Viewport-aware structured extractor returning chunks & visible starting index */
  getReadableContent?: (preferExplicitPage?: boolean) => Promise<ReadablePageContent>;
  /** Optional visual highlighter for the currently spoken block */
  onHighlightChunk?: (chunk: ReadableChunk | null) => void;
  onNextPage?: () => void;
  rate?: number;
  onChangeRate?: (rate: number) => void;
}

const MAX_AUDIO_CACHE = 32;
const VOICE_GENDER_STORAGE_KEY = "porasuna_reader_tts_voice_gender";
const READING_MODE_STORAGE_KEY = "porasuna_reader_tts_mode";
const DIALOGUE_DUET_STORAGE_KEY = "porasuna_reader_tts_dialogue_duet";

export type TtsVoiceGender = "female" | "male";

const MALE_VOICE_HINTS = ["pradeep", "bashkar", "andrew", "guy", "david", "george", "mark", "ryan", "male"];
const FEMALE_VOICE_HINTS = ["nabanita", "tanishaa", "aria", "ava", "zira", "jenny", "sara", "female"];

function rankVoice(
  v: SpeechSynthesisVoice,
  targetPrefix: "bn" | "en",
  preferredGender: TtsVoiceGender = "female"
): number {
  const lang = v.lang.toLowerCase();
  if (!lang.startsWith(targetPrefix)) return -1;
  let score = 10;
  const name = v.name.toLowerCase();
  if (targetPrefix === "bn") {
    if (lang === "bn-bd" || lang === "bn_bd") score += 20;
    else if (lang === "bn-in" || lang === "bn_in") score += 10;
  } else {
    if (lang === "en-us" || lang === "en_us") score += 12;
    else if (lang === "en-gb" || lang === "en_gb") score += 10;
  }
  if (name.includes("natural")) score += 30;
  if (name.includes("neural") || name.includes("online")) score += 20;
  if (name.includes("google")) score += 15;
  if (v.localService) score += 2;

  const matchesMale = MALE_VOICE_HINTS.some((h) => name.includes(h));
  const matchesFemale = FEMALE_VOICE_HINTS.some((h) => name.includes(h));
  if (preferredGender === "male") {
    if (matchesMale) score += 25;
    if (matchesFemale) score -= 12;
  } else {
    if (matchesFemale) score += 25;
    if (matchesMale) score -= 12;
  }
  return score;
}

function pickBestVoices(
  allVoices: SpeechSynthesisVoice[],
  preferredGender: TtsVoiceGender = "female"
): {
  bnVoice: SpeechSynthesisVoice | null;
  enVoice: SpeechSynthesisVoice | null;
} {
  // Strictly restrict to Bengali (bn) and English (en) only
  const bnCandidates = allVoices
    .map((v) => ({ v, score: rankVoice(v, "bn", preferredGender) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const enCandidates = allVoices
    .map((v) => ({ v, score: rankVoice(v, "en", preferredGender) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return {
    bnVoice: bnCandidates[0]?.v ?? null,
    enVoice: enCandidates[0]?.v ?? null,
  };
}

export function AudioTtsBar({
  isOpen,
  onClose,
  currentPage,
  totalPages,
  isHudVisible,
  ebookId,
  isSample = false,
  getPageText,
  getReadableContent,
  onHighlightChunk,
  onNextPage,
  rate: controlledRate,
  onChangeRate,
}: AudioTtsBarProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [internalRate, setInternalRate] = useState<number>(1.0);
  const rate = controlledRate ?? internalRate;

  const [chunks, setChunks] = useState<ReadableChunk[]>([]);
  const [chunkIdx, setChunkIdx] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [activeEngine, setActiveEngine] = useState<"hd" | "local">("hd");
  const [activeLang, setActiveLang] = useState<TtsLang | null>(null);
  const [displayPageNum, setDisplayPageNum] = useState<number>(currentPage);
  const [voiceGender, setVoiceGender] = useState<TtsVoiceGender>("female");
  const [dialogueDuet, setDialogueDuet] = useState<boolean>(false);
  const [readingMode, setReadingMode] = useState<TtsReadingMode>("reading");
  const [modeEngine, setModeEngine] = useState<"standard" | "gemini-ai" | "smart-local">("standard");
  const [isPreparingMode, setIsPreparingMode] = useState<boolean>(false);

  const isPlayingRef = useRef(false);
  const rateRef = useRef(rate);
  const voiceGenderRef = useRef<TtsVoiceGender>("female");
  const dialogueDuetRef = useRef<boolean>(false);
  const readingModeRef = useRef<TtsReadingMode>("reading");
  const modePrepTokenRef = useRef<number>(0);
  const chunksRef = useRef<ReadableChunk[]>([]);
  const chunkIdxRef = useRef<number>(0);
  const playbackTokenRef = useRef<number>(0);
  const autoAdvanceRef = useRef<boolean>(false);
  const userSteppedManuallyRef = useRef<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isAudioPausedRef = useRef<boolean>(false);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const inFlightFetchRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const cloudUnavailableUntilRef = useRef<number>(0);
  const fingerprintRef = useRef<string | null>(null);

  const bnVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const enVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  rateRef.current = rate;
  voiceGenderRef.current = voiceGender;
  dialogueDuetRef.current = dialogueDuet;
  readingModeRef.current = readingMode;
  chunkIdxRef.current = chunkIdx;

  // Load persisted voice gender, duet & reading mode preferences on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedGender = window.localStorage.getItem(VOICE_GENDER_STORAGE_KEY);
      if (savedGender === "male" || savedGender === "female") {
        setVoiceGender(savedGender);
        voiceGenderRef.current = savedGender;
      }
      const savedDuet = window.localStorage.getItem(DIALOGUE_DUET_STORAGE_KEY);
      if (savedDuet === "false") {
        setDialogueDuet(false);
        dialogueDuetRef.current = false;
      } else if (savedDuet === "true") {
        setDialogueDuet(true);
        dialogueDuetRef.current = true;
      }
      const savedMode = window.localStorage.getItem(READING_MODE_STORAGE_KEY);
      if (
        savedMode === "reading" ||
        savedMode === "teacher" ||
        savedMode === "dialogue" ||
        savedMode === "revision"
      ) {
        setReadingMode(savedMode);
        readingModeRef.current = savedMode;
      }
    } catch {}
  }, []);

  const isSpeechSynthSupported =
    typeof window !== "undefined" && typeof window.speechSynthesis !== "undefined";

  // Discover Bengali & English local voices asynchronously (never lock onto stale initial list)
  useEffect(() => {
    if (!isSpeechSynthSupported) return;
    const refreshVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      const { bnVoice, enVoice } = pickBestVoices(list, voiceGender);
      bnVoiceRef.current = bnVoice;
      enVoiceRef.current = enVoice;
    };
    refreshVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", refreshVoices);
    };
  }, [isSpeechSynthSupported, voiceGender]);

  // Clean up audio object URLs on unmount
  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      cache.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      });
      cache.clear();
    };
  }, []);

  const stopActivePlaybackOnly = useCallback(
    (resetPausedAudio: boolean = true) => {
      playbackTokenRef.current += 1;
      isPlayingRef.current = false;
      setIsPlaying(false);
      setIsBuffering(false);
      setActiveLang(null);
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          if (resetPausedAudio) {
            audioRef.current.currentTime = 0;
            audioRef.current.removeAttribute("src");
          }
        } catch {}
      }
      if (resetPausedAudio) {
        isAudioPausedRef.current = false;
      }
      if (isSpeechSynthSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
      activeUtteranceRef.current = null;
    },
    [isSpeechSynthSupported]
  );

  const stopSpeech = useCallback(() => {
    autoAdvanceRef.current = false;
    userSteppedManuallyRef.current = false;
    stopActivePlaybackOnly(true);
    onHighlightChunk?.(null);
  }, [stopActivePlaybackOnly, onHighlightChunk]);

  // Clean up when bar closes or unmounts
  useEffect(() => {
    if (!isOpen) {
      stopSpeech();
    }
    return () => {
      playbackTokenRef.current += 1;
      if (audioRef.current) {
        try {
          audioRef.current.pause();
        } catch {}
      }
      if (isSpeechSynthSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    };
  }, [isOpen, stopSpeech, isSpeechSynthSupported]);

  const getCachedOrFetchAudioUrl = useCallback(
    async (speechText: string, genderOverride?: TtsVoiceGender): Promise<string | null> => {
      if (!ebookId) return null;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
      if (Date.now() < cloudUnavailableUntilRef.current) return null;

      const normalized = speechText.trim();
      if (!normalized) return null;

      const gender = genderOverride ?? voiceGenderRef.current;
      const cacheKey = `${gender}::${normalized}`;

      const existingUrl = audioCacheRef.current.get(cacheKey);
      if (existingUrl) {
        // LRU touch
        audioCacheRef.current.delete(cacheKey);
        audioCacheRef.current.set(cacheKey, existingUrl);
        return existingUrl;
      }

      const pending = inFlightFetchRef.current.get(cacheKey);
      if (pending) return pending;

      const task = (async (): Promise<string | null> => {
        try {
          if (!fingerprintRef.current) {
            fingerprintRef.current = await getDeviceFingerprint();
          }
          const { blob } = await apiClient.postBinary(
            `/ebooks/${encodeURIComponent(ebookId)}/tts`,
            { text: normalized, is_sample: Boolean(isSample), voice_gender: gender },
            { deviceFingerprint: fingerprintRef.current }
          );
          if (!blob || blob.size < 64) return null;
          const url = URL.createObjectURL(blob);

          const cache = audioCacheRef.current;
          cache.set(cacheKey, url);
          while (cache.size > MAX_AUDIO_CACHE) {
            const oldestKey = cache.keys().next().value;
            if (oldestKey !== undefined) {
              const oldUrl = cache.get(oldestKey);
              cache.delete(oldestKey);
              if (oldUrl) {
                try {
                  URL.revokeObjectURL(oldUrl);
                } catch {}
              }
            } else {
              break;
            }
          }
          return url;
        } catch (err: any) {
          const status = err?.status;
          // Temporarily pause cloud attempts on service unavailability/auth failure
          if (status === 503 || status === 429 || status === 401 || status === 403 || !status) {
            cloudUnavailableUntilRef.current = Date.now() + 5_000;
          }
          return null;
        } finally {
          inFlightFetchRef.current.delete(cacheKey);
        }
      })();

      inFlightFetchRef.current.set(cacheKey, task);
      return task;
    },
    [ebookId, isSample]
  );

  const resolveChunkVoiceGender = useCallback(
    (chunk?: ReadableChunk | null, index: number = chunkIdxRef.current): TtsVoiceGender => {
      if (dialogueDuetRef.current) {
        if (readingModeRef.current === "dialogue" && chunk?.voiceGender) {
          return chunk.voiceGender;
        }
        // Standard, Teacher & Revision Duet Mode: alternate line-by-line (Male -> Female -> Male...)
        return index % 2 === 0 ? "male" : "female";
      }
      return voiceGenderRef.current;
    },
    []
  );

  const prefetchAround = useCallback(
    (idx: number) => {
      const list = chunksRef.current;
      [idx + 1, idx + 2].forEach((nextIdx) => {
        if (nextIdx >= 0 && nextIdx < list.length) {
          const c = list[nextIdx];
          void getCachedOrFetchAudioUrl(c.speechText, resolveChunkVoiceGender(c, nextIdx));
        }
      });
    },
    [getCachedOrFetchAudioUrl, resolveChunkVoiceGender]
  );

  const handleSentenceCompleted = useCallback(
    (completedIdx: number, token: number) => {
      if (token !== playbackTokenRef.current || !isPlayingRef.current) return;
      const list = chunksRef.current;
      const next = completedIdx + 1;
      if (next < list.length) {
        void speakAtRef.current(next);
      } else {
        const lastPage = list[list.length - 1]?.pageNumber ?? displayPageNum;
        if (lastPage < totalPages && onNextPage) {
          autoAdvanceRef.current = true;
          onNextPage();
        } else {
          stopSpeech();
        }
      }
    },
    [displayPageNum, totalPages, onNextPage, stopSpeech]
  );

  const speakSegmentsViaWebSpeech = useCallback(
    (chunk: ReadableChunk, idx: number, token: number, genderOverride?: TtsVoiceGender) => {
      if (!isSpeechSynthSupported) {
        setStatusMsg("আপনার ব্রাউজারে অডিও TTS সাপোর্ট নেই।");
        stopSpeech();
        return;
      }

      // Refresh voices just in case browser loaded them lazily
      const { bnVoice, enVoice } = pickBestVoices(
        window.speechSynthesis.getVoices() || [],
        genderOverride ?? voiceGenderRef.current
      );
      bnVoiceRef.current = bnVoice;
      enVoiceRef.current = enVoice;

      const segments = segmentBilingualText(chunk.speechText);
      if (segments.length === 0) {
        handleSentenceCompleted(idx, token);
        return;
      }

      const needsBn = segments.some((s) => s.lang === "bn");
      if (needsBn && !bnVoice) {
        // Never feed Bangla text into an English voice (like Microsoft George)
        setStatusMsg(
          "এই ব্রাউজারে লোকাল বাংলা ভয়েস নেই। পিওর বাংলা অডিও শুনতে ইন্টারনেট সংযোগ চালু রাখুন বা Microsoft Edge ব্যবহার করুন।"
        );
        stopSpeech();
        return;
      }

      setActiveEngine("local");
      window.speechSynthesis.cancel();

      const speakSeg = (segIdx: number) => {
        if (token !== playbackTokenRef.current || !isPlayingRef.current) return;
        if (segIdx >= segments.length) {
          handleSentenceCompleted(idx, token);
          return;
        }

        const seg = segments[segIdx];
        // Skip empty/unpronounceable segments
        if (!seg.text.trim()) {
          speakSeg(segIdx + 1);
          return;
        }

        const utter = new SpeechSynthesisUtterance(seg.text);
        utter.rate = rateRef.current;
        setActiveLang(seg.lang);

        if (seg.lang === "bn" && bnVoice) {
          utter.voice = bnVoice;
          utter.lang = bnVoice.lang || "bn-BD";
        } else if (seg.lang === "en") {
          if (enVoice) {
            utter.voice = enVoice;
            utter.lang = enVoice.lang || "en-US";
          } else {
            utter.lang = "en-US";
          }
        }

        utter.onend = () => {
          if (token !== playbackTokenRef.current || !isPlayingRef.current) return;
          speakSeg(segIdx + 1);
        };
        utter.onerror = (ev: SpeechSynthesisErrorEvent) => {
          if (token !== playbackTokenRef.current) return;
          if (ev?.error === "interrupted" || ev?.error === "canceled") return;
          setStatusMsg("অডিও রিড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।");
          stopSpeech();
        };

        activeUtteranceRef.current = utter;
        window.speechSynthesis.speak(utter);
      };

      speakSeg(0);
    },
    [isSpeechSynthSupported, handleSentenceCompleted, stopSpeech]
  );

  const speakAt = useCallback(
    async (index: number) => {
      const list = chunksRef.current;
      if (!list || list.length === 0) {
        setStatusMsg("এই পৃষ্ঠায় পড়ার মতো টেক্সট পাওয়া যায়নি।");
        stopSpeech();
        return;
      }

      if (index < 0 || index >= list.length) {
        const lastPage = list[list.length - 1]?.pageNumber ?? displayPageNum;
        if (lastPage < totalPages && onNextPage) {
          autoAdvanceRef.current = true;
          onNextPage();
        } else {
          stopSpeech();
        }
        return;
      }

      stopActivePlaybackOnly(true);
      const token = playbackTokenRef.current;
      isPlayingRef.current = true;
      setIsPlaying(true);
      setStatusMsg("");

      const chunk = list[index];
      setChunkIdx(index);
      chunkIdxRef.current = index;
      if (chunk.pageNumber) setDisplayPageNum(chunk.pageNumber);
      onHighlightChunk?.(chunk);

      // Determine primary display language indicator for this chunk
      const segs = segmentBilingualText(chunk.speechText);
      const hasBn = segs.some((s) => s.lang === "bn");
      setActiveLang(hasBn ? "bn" : "en");

      const effectiveGender = resolveChunkVoiceGender(chunk, index);

      // 1. Try HD Cloud / Neural Bilingual Audio
      if (ebookId && Date.now() >= cloudUnavailableUntilRef.current) {
        setIsBuffering(true);
        const audioUrl = await getCachedOrFetchAudioUrl(chunk.speechText, effectiveGender);
        if (token !== playbackTokenRef.current || !isPlayingRef.current) return;
        setIsBuffering(false);

        if (audioUrl) {
          setActiveEngine("hd");
          if (!audioRef.current) {
            audioRef.current = new Audio();
          }
          const audio = audioRef.current;
          audio.src = audioUrl;
          audio.playbackRate = rateRef.current;
          isAudioPausedRef.current = false;

          audio.onended = () => {
            handleSentenceCompleted(index, token);
          };
          audio.onerror = () => {
            if (token !== playbackTokenRef.current || !isPlayingRef.current) return;
            speakSegmentsViaWebSpeech(chunk, index, token, effectiveGender);
          };

          try {
            await audio.play();
            prefetchAround(index);
            return;
          } catch {
            if (token !== playbackTokenRef.current || !isPlayingRef.current) return;
          }
        }
      }

      // 2. Seamless Fallback: Browser Bilingual Web Speech API (bn + en only)
      speakSegmentsViaWebSpeech(chunk, index, token, effectiveGender);
    },
    [
      displayPageNum,
      totalPages,
      onNextPage,
      stopSpeech,
      stopActivePlaybackOnly,
      onHighlightChunk,
      ebookId,
      getCachedOrFetchAudioUrl,
      handleSentenceCompleted,
      speakSegmentsViaWebSpeech,
      prefetchAround,
      resolveChunkVoiceGender,
    ]
  );

  const speakAtRef = useRef(speakAt);
  speakAtRef.current = speakAt;

  const extractCurrentScreenChunks = useCallback(
    async (preferExplicitPage: boolean = false): Promise<ReadablePageContent & { stale?: boolean }> => {
      const reqToken = ++modePrepTokenRef.current;
      let baseContent: ReadablePageContent | null = null;
      if (getReadableContent) {
        const content = await getReadableContent(preferExplicitPage);
        if (reqToken !== modePrepTokenRef.current) {
          return { chunks: [], initialIndex: 0, activePageNumber: currentPage, stale: true };
        }
        if (content && content.chunks.length > 0) {
          baseContent = content;
        }
      }
      if (!baseContent) {
        const raw = (await getPageText()).trim();
        if (reqToken !== modePrepTokenRef.current) {
          return { chunks: [], initialIndex: 0, activePageNumber: currentPage, stale: true };
        }
        const sentences = splitCleanSentences(raw);
        const fallbackChunks: ReadableChunk[] = sentences
          .map((s, i) => ({
            id: `page-${currentPage}-${i}`,
            text: s,
            speechText: normalizeTextForSpeech(s),
            pageNumber: currentPage,
          }))
          .filter((c) => Boolean(c.speechText));

        baseContent = {
          chunks: fallbackChunks,
          initialIndex: 0,
          activePageNumber: currentPage,
        };
      }

      const activeMode = readingModeRef.current;
      if (activeMode === "reading" || baseContent.chunks.length === 0) {
        setModeEngine("standard");
        return baseContent;
      }

      const activePage = baseContent.activePageNumber ?? currentPage;
      const startAt = Math.max(0, Math.min(baseContent.chunks.length - 1, baseContent.initialIndex));
      const visibleText = baseContent.chunks
        .slice(startAt)
        .map((c) => c.text)
        .join(" ")
        .trim()
        .slice(0, 3500);

      if (!visibleText) {
        return baseContent;
      }

      setIsPreparingMode(true);
      try {
        if (ebookId && (typeof navigator === "undefined" || navigator.onLine !== false)) {
          if (!fingerprintRef.current) {
            fingerprintRef.current = await getDeviceFingerprint();
          }
          const resp = await apiClient.post<{
            mode: TtsReadingMode;
            engine: "gemini-ai" | "smart-local";
            title: string;
            steps: Array<{
              id?: string;
              heading?: string;
              speaker?: "teacher" | "student";
              speakerLabel?: string;
              voiceGender?: "female" | "male";
              bullets?: string[];
              highlight?: string;
              text?: string;
              speechText?: string;
            }>;
          }>(
            `/ebooks/${encodeURIComponent(ebookId)}/tts/prepare-mode`,
            {
              text: visibleText,
              mode: activeMode,
              is_sample: Boolean(isSample),
            },
            { deviceFingerprint: fingerprintRef.current }
          );

          const modePayload = resp?.data;
          if (reqToken !== modePrepTokenRef.current) {
            return { chunks: [], initialIndex: 0, activePageNumber: activePage, stale: true };
          }
          if (modePayload?.steps && modePayload.steps.length > 0) {
            setModeEngine(modePayload.engine === "gemini-ai" ? "gemini-ai" : "smart-local");
            const modeChunks: ReadableChunk[] = modePayload.steps.map((s, idx) => ({
              id: s.id || `${activeMode}-${activePage}-${idx}`,
              heading: s.heading || "",
              speaker: s.speaker === "student" ? "student" : "teacher",
              speakerLabel: s.speakerLabel || (s.speaker === "student" ? "শিক্ষার্থী" : "শিক্ষক"),
              voiceGender: s.voiceGender === "female" ? "female" : "male",
              bullets: Array.isArray(s.bullets) ? s.bullets : [],
              highlight: s.highlight || "",
              text: s.text || s.speechText || "",
              speechText: normalizeTextForSpeech(s.speechText || s.text || "").slice(0, 850),
              pageNumber: activePage,
            }));
            return {
              chunks: modeChunks.filter((c) => Boolean(c.speechText)),
              initialIndex: 0,
              activePageNumber: activePage,
            };
          }
        }
      } catch {
        // Seamlessly fall back to client-side smart presentation generator
      } finally {
        if (reqToken === modePrepTokenRef.current) {
          setIsPreparingMode(false);
        }
      }

      if (reqToken !== modePrepTokenRef.current) {
        return { chunks: [], initialIndex: 0, activePageNumber: activePage, stale: true };
      }

      setModeEngine("smart-local");
      return {
        chunks: buildLocalModeFallbackChunks(visibleText, activeMode, activePage),
        initialIndex: 0,
        activePageNumber: activePage,
      };
    },
    [getReadableContent, getPageText, currentPage, ebookId, isSample]
  );

  // Extract & synchronize screen text whenever bar opens or page changes
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    async function prepareContent() {
      const shouldAutoContinue = autoAdvanceRef.current;
      autoAdvanceRef.current = false;
      userSteppedManuallyRef.current = false;

      const content = await extractCurrentScreenChunks(shouldAutoContinue);
      if (cancelled || content.stale) return;

      chunksRef.current = content.chunks;
      setChunks(content.chunks);
      const startIdx = shouldAutoContinue
        ? 0
        : Math.max(0, Math.min(Math.max(0, content.chunks.length - 1), content.initialIndex));
      setChunkIdx(startIdx);
      chunkIdxRef.current = startIdx;
      setDisplayPageNum(content.activePageNumber ?? currentPage);

      if (content.chunks.length === 0) {
        setStatusMsg("এই পৃষ্ঠায় পড়ার মতো টেক্সট পাওয়া যায়নি।");
        stopSpeech();
        return;
      }

      setStatusMsg("");
      if (shouldAutoContinue && isPlayingRef.current) {
        void speakAtRef.current(0);
      } else if (!isPlayingRef.current) {
        onHighlightChunk?.(content.chunks[startIdx] ?? null);
      }
    }

    void prepareContent();
    return () => {
      cancelled = true;
    };
  }, [isOpen, currentPage, extractCurrentScreenChunks, stopSpeech, onHighlightChunk]);

  const handleSyncToScreen = async () => {
    const wasPlaying = isPlayingRef.current;
    userSteppedManuallyRef.current = false;
    stopActivePlaybackOnly(true);
    const content = await extractCurrentScreenChunks(false);
    if (content.stale) return;
    chunksRef.current = content.chunks;
    setChunks(content.chunks);
    const idx = Math.max(0, Math.min(Math.max(0, content.chunks.length - 1), content.initialIndex));
    setChunkIdx(idx);
    chunkIdxRef.current = idx;
    setDisplayPageNum(content.activePageNumber ?? currentPage);

    if (content.chunks.length === 0) {
      setStatusMsg("বর্তমান স্ক্রিনে পড়ার মতো টেক্সট পাওয়া যায়নি।");
      onHighlightChunk?.(null);
      return;
    }
    setStatusMsg("");
    onHighlightChunk?.(content.chunks[idx]);
    if (wasPlaying) {
      void speakAt(idx);
    }
  };

  const handlePlayPause = async () => {
    if (isPlaying) {
      userSteppedManuallyRef.current = true;
      // Pause cleanly at current millisecond when using HTMLAudioElement
      if (audioRef.current && activeEngine === "hd" && !audioRef.current.paused) {
        playbackTokenRef.current += 1;
        audioRef.current.pause();
        isAudioPausedRef.current = true;
        isPlayingRef.current = false;
        setIsPlaying(false);
        return;
      }
      stopActivePlaybackOnly(true);
      return;
    }

    // Resume from paused millisecond if HTMLAudioElement is holding the exact current chunk
    if (
      isAudioPausedRef.current &&
      audioRef.current &&
      audioRef.current.src &&
      audioRef.current.paused &&
      !audioRef.current.ended
    ) {
      const token = ++playbackTokenRef.current;
      isPlayingRef.current = true;
      setIsPlaying(true);
      isAudioPausedRef.current = false;
      audioRef.current.playbackRate = rateRef.current;
      audioRef.current.onended = () => handleSentenceCompleted(chunkIdxRef.current, token);
      try {
        await audioRef.current.play();
        return;
      } catch {
        isAudioPausedRef.current = false;
      }
    }

    // Fresh start from screen: always re-sync to what's currently visible on screen
    if (!userSteppedManuallyRef.current || chunksRef.current.length === 0) {
      const content = await extractCurrentScreenChunks(false);
    if (content.stale) return;
      chunksRef.current = content.chunks;
      setChunks(content.chunks);
      const startIdx = Math.max(
        0,
        Math.min(Math.max(0, content.chunks.length - 1), content.initialIndex)
      );
      setChunkIdx(startIdx);
      chunkIdxRef.current = startIdx;
      setDisplayPageNum(content.activePageNumber ?? currentPage);
      void speakAt(startIdx);
      return;
    }

    void speakAt(chunkIdxRef.current);
  };

  const handleRateChange = (nextRate: number) => {
    setInternalRate(nextRate);
    onChangeRate?.(nextRate);
    rateRef.current = nextRate;

    if (audioRef.current && activeEngine === "hd" && !audioRef.current.paused) {
      // Live speed adjustment without restarting the sentence!
      audioRef.current.playbackRate = nextRate;
      return;
    }
    if (isPlayingRef.current) {
      void speakAt(chunkIdxRef.current);
    }
  };

  const handleVoiceGenderChange = (nextGender: TtsVoiceGender) => {
    const wasDuet = dialogueDuetRef.current;
    if (nextGender === voiceGender && !wasDuet) {
      return;
    }
    setDialogueDuet(false);
    dialogueDuetRef.current = false;
    setVoiceGender(nextGender);
    voiceGenderRef.current = nextGender;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(VOICE_GENDER_STORAGE_KEY, nextGender);
        window.localStorage.setItem(DIALOGUE_DUET_STORAGE_KEY, "false");
      } catch {}
    }

    isAudioPausedRef.current = false;
    if (isPlayingRef.current) {
      void speakAt(chunkIdxRef.current);
    }
  };

  const handleEnableDialogueDuet = () => {
    if (dialogueDuetRef.current) return;
    setDialogueDuet(true);
    dialogueDuetRef.current = true;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(DIALOGUE_DUET_STORAGE_KEY, "true");
      } catch {}
    }
    isAudioPausedRef.current = false;
    if (isPlayingRef.current) {
      void speakAt(chunkIdxRef.current);
    }
  };

  const handleReadingModeChange = async (nextMode: TtsReadingMode) => {
    if (nextMode === readingMode) return;
    const wasPlaying = isPlayingRef.current;
    stopActivePlaybackOnly(true);
    setReadingMode(nextMode);
    readingModeRef.current = nextMode;
    userSteppedManuallyRef.current = false;

    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(READING_MODE_STORAGE_KEY, nextMode);
      } catch {}
    }

    const content = await extractCurrentScreenChunks(false);
    if (content.stale) return;
    chunksRef.current = content.chunks;
    setChunks(content.chunks);
    const startIdx = Math.max(
      0,
      Math.min(Math.max(0, content.chunks.length - 1), content.initialIndex)
    );
    setChunkIdx(startIdx);
    chunkIdxRef.current = startIdx;
    setDisplayPageNum(content.activePageNumber ?? currentPage);

    if (content.chunks.length === 0) {
      setStatusMsg("বর্তমান স্ক্রিনে পড়ার মতো টেক্সট পাওয়া যায়নি।");
      onHighlightChunk?.(null);
      return;
    }

    setStatusMsg("");
    onHighlightChunk?.(content.chunks[startIdx] ?? null);
    if (wasPlaying) {
      void speakAt(startIdx);
    }
  };

  if (!isOpen) return null;

  const activeChunk = chunks[chunkIdx];
  const progressPct =
    chunks.length > 0 ? Math.min(100, Math.round(((chunkIdx + 1) / chunks.length) * 100)) : 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`fixed ${
        isHudVisible ? "bottom-32 sm:bottom-24" : "bottom-5"
      } left-1/2 -translate-x-1/2 z-40 w-[94vw] max-w-xl max-h-[65vh] overflow-y-auto bg-slate-900/95 border border-emerald-500/40 backdrop-blur-md px-3.5 py-2.5 rounded-2xl shadow-2xl text-slate-100 space-y-2 animate-in fade-in slide-in-from-bottom-3 duration-200 transition-all`}
    >
      {/* Top Progress Accent Line */}
      {chunks.length > 0 && (
        <div className="w-full h-0.5 bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Volume2
            className={`w-4 h-4 shrink-0 ${
              isPlaying ? "text-emerald-400 animate-pulse" : "text-emerald-400"
            }`}
          />
          <span className="text-xs font-semibold text-white truncate">
            অডিও রিডার • পৃষ্ঠা {toBengaliNumerals(displayPageNum)}
          </span>
          {chunks.length > 0 && (
            <span className="text-[10px] text-slate-400 font-mono shrink-0">
              বাক্য {toBengaliNumerals(Math.min(chunkIdx + 1, chunks.length))}/
              {toBengaliNumerals(chunks.length)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handleSyncToScreen}
            className="px-2 py-1 rounded-lg bg-slate-800/90 hover:bg-emerald-500/20 border border-slate-700/80 text-[10px] font-medium text-slate-300 hover:text-emerald-300 flex items-center gap-1 transition"
            title="বর্তমানে স্ক্রিনে যা দেখা যাচ্ছে সেখান থেকে পড়ুন"
          >
            <LocateFixed className="w-3 h-3" />
            <span className="hidden sm:inline">স্ক্রিন সিঙ্ক</span>
          </button>

          <button
            onClick={() => {
              stopSpeech();
              onClose();
            }}
            className="p-1 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition"
            title="অডিও রিডার বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Reading Modes Selector Strip */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: "reading", label: "সাধারণ", icon: BookOpen },
            { id: "teacher", label: "টিচার মোড", icon: Presentation },
            { id: "dialogue", label: "কথোপকথন", icon: MessagesSquare },
            { id: "revision", label: "দ্রুত রিভিশন", icon: Zap },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = readingMode === item.id;
          return (
            <button
              key={item.id}
              onClick={() => void handleReadingModeChange(item.id)}
              disabled={isPreparingMode}
              className={`px-2 py-1 rounded-lg text-[10px] font-medium flex items-center gap-1 shrink-0 transition border ${
                active
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                  : "bg-slate-950/60 text-slate-400 hover:text-slate-200 border-slate-800/80"
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{item.label}</span>
            </button>
          );
        })}

        {readingMode !== "reading" && (
          <span className="ml-auto inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-400/30 text-[9px] text-indigo-300 shrink-0">
            <Sparkles className="w-2.5 h-2.5" />
            {isPreparingMode
              ? "প্রস্তুত হচ্ছে..."
              : modeEngine === "gemini-ai"
              ? "AI টিচার"
              : "স্মার্ট টিচার"}
          </span>
        )}
      </div>

      {/* Warning / Status Notice */}
      {statusMsg && (
        <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1">
          {statusMsg}
        </p>
      )}

      {/* Presentation / Whiteboard / Dialogue Card for Non-Standard Modes */}
      {activeChunk && readingMode !== "reading" ? (
        <div className="bg-slate-950/85 border border-emerald-500/30 rounded-xl p-2.5 space-y-1.5 shadow-inner">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {activeChunk.speakerLabel && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-semibold shrink-0 ${
                    activeChunk.speaker === "student"
                      ? "bg-pink-500/20 text-pink-300 border border-pink-500/30"
                      : "bg-sky-500/20 text-sky-300 border border-sky-500/30"
                  }`}
                >
                  {activeChunk.speakerLabel}
                </span>
              )}
              {activeChunk.heading && (
                <span className="text-[11px] font-semibold text-emerald-300 truncate">
                  {activeChunk.heading}
                </span>
              )}
            </div>
            <span className="text-[9px] text-slate-400 shrink-0">
              {resolveChunkVoiceGender(activeChunk, chunkIdx) === "female" ? "নারী কণ্ঠ" : "পুরুষ কণ্ঠ"}
            </span>
          </div>

          <p className="text-[11px] text-slate-100 leading-relaxed line-clamp-3">
            {activeChunk.text}
          </p>

          {activeChunk.bullets && activeChunk.bullets.length > 0 && (
            <ul className="space-y-0.5 pl-3 border-l-2 border-emerald-500/40">
              {activeChunk.bullets.slice(0, 3).map((b, i) => (
                <li key={i} className="text-[10px] text-slate-300 leading-snug line-clamp-1">
                  • {b}
                </li>
              ))}
            </ul>
          )}

          {activeChunk.highlight && (
            <div className="text-[10px] font-mono text-amber-200 bg-amber-500/10 border border-amber-500/25 rounded px-2 py-0.5 truncate">
              মূল সূত্র/তথ্য: {activeChunk.highlight}
            </div>
          )}
        </div>
      ) : (
        activeChunk && (
          <p className="text-[11px] text-slate-200 bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5 line-clamp-2 leading-relaxed">
            {activeChunk.text}
          </p>
        )
      )}

      {/* Bottom Controls Row: Playback + Speed + Clean Bilingual Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Playback controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              userSteppedManuallyRef.current = true;
              const prev = Math.max(0, chunkIdx - 1);
              setChunkIdx(prev);
              chunkIdxRef.current = prev;
              onHighlightChunk?.(chunksRef.current[prev] ?? null);
              if (isPlaying) void speakAt(prev);
              else isAudioPausedRef.current = false;
            }}
            disabled={chunkIdx <= 0}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 transition"
            title="আগের বাক্য"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handlePlayPause}
            className={`px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition ${
              isPlaying
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                : "bg-emerald-600 hover:bg-emerald-700 text-white"
            }`}
          >
            {isBuffering ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>{isPlaying ? "বিরতি" : "শুনুন"}</span>
          </button>

          <button
            onClick={stopSpeech}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
            title="থামান"
          >
            <Square className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => {
              userSteppedManuallyRef.current = true;
              const next = Math.min(Math.max(0, chunks.length - 1), chunkIdx + 1);
              setChunkIdx(next);
              chunkIdxRef.current = next;
              onHighlightChunk?.(chunksRef.current[next] ?? null);
              if (isPlaying) void speakAt(next);
              else isAudioPausedRef.current = false;
            }}
            disabled={chunkIdx >= chunks.length - 1}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 transition"
            title="পরের বাক্য"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Speed pills (0.75x - 2.0x) */}
        <div className="flex items-center gap-1 bg-slate-950/70 p-0.5 rounded-lg border border-slate-800">
          {[0.75, 1.0, 1.25, 1.5, 2.0].map((r) => (
            <button
              key={r}
              onClick={() => handleRateChange(r)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition ${
                rate === r
                  ? "bg-emerald-600 text-white font-bold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {r}x
            </button>
          ))}
        </div>

        {/* Global Voice Mode Selector across ALL modes: Duet (alternating) | Female | Male */}
        <div
          className="flex items-center gap-0.5 bg-slate-950/70 p-0.5 rounded-lg border border-slate-800 shrink-0"
          title={
            readingMode === "dialogue"
              ? "ডুয়েট (শিক্ষক পুরুষ + শিক্ষার্থী নারী) অথবা নির্দিষ্ট কণ্ঠে ফিক্স করুন"
              : "ডুয়েট (পুরুষ ও নারী কণ্ঠে পালাক্রমে) অথবা একক কণ্ঠে ফিক্স করুন"
          }
        >
          <button
            onClick={handleEnableDialogueDuet}
            className={`px-2 py-0.5 rounded text-[10px] font-medium transition ${
              dialogueDuet
                ? "bg-indigo-600 text-white font-semibold"
                : "text-slate-400 hover:text-white"
            }`}
            title={
              readingMode === "dialogue"
                ? "ডুয়েট: শিক্ষক পুরুষ ও শিক্ষার্থী নারী কণ্ঠে পড়বে"
                : "ডুয়েট: ১ম লাইন পুরুষ এবং ২য় লাইন নারী কণ্ঠে পালাক্রমে পড়বে"
            }
          >
            ডুয়েট
          </button>
          <button
            onClick={() => handleVoiceGenderChange("female")}
            className={`px-2 py-0.5 rounded text-[10px] font-medium transition ${
              !dialogueDuet && voiceGender === "female"
                ? "bg-emerald-600 text-white font-semibold"
                : "text-slate-400 hover:text-white"
            }`}
            title="সব লাইন শুধুমাত্র নারী কণ্ঠে ফিক্স করুন"
          >
            নারী
          </button>
          <button
            onClick={() => handleVoiceGenderChange("male")}
            className={`px-2 py-0.5 rounded text-[10px] font-medium transition ${
              !dialogueDuet && voiceGender === "male"
                ? "bg-sky-600 text-white font-semibold"
                : "text-slate-400 hover:text-white"
            }`}
            title="সব লাইন শুধুমাত্র পুরুষ কণ্ঠে ফিক্স করুন"
          >
            পুরুষ
          </button>
        </div>

        {/* Bilingual Status Pill (Bangla + English only — zero raw OS voice clutter) */}
        <div
          className="flex items-center gap-1.5 bg-slate-950/70 border border-slate-800 rounded-lg px-2 py-1 text-[10px] text-slate-300 shrink-0"
          title="বাংলা এবং ইংরেজি অটো-ভয়েস সক্রিয়"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isPlaying
                ? "bg-emerald-400 animate-ping"
                : "bg-emerald-500/70"
            }`}
          />
          <span className={activeLang === "bn" ? "text-emerald-300 font-semibold" : ""}>
            বাংলা
          </span>
          <span className="text-slate-600">•</span>
          <span className={activeLang === "en" ? "text-sky-300 font-semibold" : ""}>
            EN
          </span>
          <span className="text-[9px] text-slate-400 border-l border-slate-700 pl-1">
            {activeEngine === "hd" ? "HD" : "লোকাল"}
          </span>
        </div>
      </div>
    </div>
  );
}

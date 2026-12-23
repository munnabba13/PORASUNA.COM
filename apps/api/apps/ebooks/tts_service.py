# -*- coding: utf-8 -*-
"""
apps/ebooks/tts_service.py
Bilingual (Pure Bangla + Pure English) Neural & Cloud Text-to-Speech Synthesizer.
Routes Bangla segments to pure Bangladeshi Bengali voice and English words,
letters, acronyms, and times to pure English voice, returning a seamless MP3 stream.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import re
import threading
import urllib.parse
import urllib.request
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from typing import List, Optional, Tuple

logger = logging.getLogger(__name__)

# Voices strictly restricted to Bangla & English (Female & Male Neural Voices)
EDGE_VOICE_BN = "bn-BD-NabanitaNeural"
EDGE_VOICE_EN = "en-US-AriaNeural"

EDGE_VOICES = {
    "female": {
        "bn": ["bn-BD-NabanitaNeural", "bn-IN-TanishaaNeural"],
        "en": ["en-US-AriaNeural", "en-US-AvaNeural"],
    },
    "male": {
        "bn": ["bn-BD-PradeepNeural", "bn-IN-BashkarNeural"],
        "en": ["en-US-AndrewNeural", "en-US-GuyNeural"],
    },
}


def normalize_voice_gender(voice_gender: Optional[str]) -> str:
    return "male" if (voice_gender or "").strip().lower() == "male" else "female"

_BN_CHAR_RE = re.compile(r"[\u0980-\u09FF]")
_EN_LETTER_RE = re.compile(r"[A-Za-z]")

# Matches English runs:
# 1) Time with AM/PM like "10:30 AM", "9:05 p.m."
# 2) English words/letters with optional numbers/connectors (e.g. "Ogive Curve", "SSC 2025", "A = 50", "X", "f1")
_EN_SPAN_RE = re.compile(
    r"(?:"
    r"\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)\b"
    r"|"
    r"[A-Za-z]+(?:[A-Za-z0-9'’./:+#%&=_-]*[A-Za-z0-9%])?(?:\s+(?:[A-Za-z]+(?:[A-Za-z0-9'’./:+#%&=_-]*[A-Za-z0-9%])?|\d+(?:[:./-]\d+)?(?:\s*(?:am|pm|a\.m\.|p\.m\.))?|[=+×÷*/<>-]+\s*[A-Za-z0-9]+))*"
    r")",
    re.IGNORECASE,
)

_ASCII_TO_BN_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
_DECORATIVE_STRIP_RE = re.compile(r"[↑↓→←•★☆🔹📌📐🎯📚📝🏷️✏️📅🖨️💡📰⚡📑]+")
_SPEAKABLE_RE = re.compile(r"[\u0980-\u09FFA-Za-z0-9]")

# Thread-safe in-memory LRU cache for synthesized MP3 clips
_TTS_CACHE: "OrderedDict[str, Tuple[bytes, str]]" = OrderedDict()
_TTS_CACHE_LOCK = threading.Lock()
_TTS_CACHE_MAX_ITEMS = 256


def _to_bengali_digits(text: str) -> str:
    return text.translate(_ASCII_TO_BN_DIGITS)


def _clean_input_text(raw: str) -> str:
    text = (raw or "").strip()
    text = _DECORATIVE_STRIP_RE.sub(" ", text)
    text = re.sub(r"[\x00-\x1f\x7f]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def segment_bilingual_text(raw_text: str) -> List[Tuple[str, str]]:
    """
    Splits mixed Bangla/English text into ordered (lang, text) pairs where
    lang is strictly 'bn' or 'en'.
    """
    text = _clean_input_text(raw_text)
    if not text:
        return []

    has_bn = bool(_BN_CHAR_RE.search(text))
    has_en = bool(_EN_LETTER_RE.search(text))

    if not has_bn:
        # Pure English / numbers / symbols -> pure English
        return [("en", text)] if (has_en or re.search(r"\d", text)) else []

    if not has_en:
        # Pure Bangla (convert any stray ASCII digits like 30 -> ৩০)
        return [("bn", _to_bengali_digits(text))]

    segments: List[Tuple[str, str]] = []
    pos = 0

    for m in _EN_SPAN_RE.finditer(text):
        start, end = m.span()
        if start > pos:
            bn_chunk = text[pos:start].strip()
            # Trim dangling connector hyphen/brackets between Bangla and English (e.g. "X-অক্ষ", "(Ogive Curve)")
            bn_chunk = re.sub(r"^[\-–—()\[\]]+\s*|\s*[\-–—()\[\]]+$", "", bn_chunk).strip()
            if bn_chunk and (_BN_CHAR_RE.search(bn_chunk) or re.search(r"[\d০-৯]", bn_chunk)):
                segments.append(("bn", _to_bengali_digits(bn_chunk)))

        en_chunk = m.group(0).strip()
        # Strip trailing hyphen/punctuation left from mixed joins like "X-" or "SSC-"
        en_chunk = re.sub(r"^[\-–—()\[\]]+|[\-–—()\[\]]+$", "", en_chunk).strip()
        if en_chunk and (_EN_LETTER_RE.search(en_chunk) or re.search(r"\d", en_chunk)):
            # Single lowercase 'a' in mixed Bangla/math context is letter 'A'
            if en_chunk == "a":
                en_chunk = "A"
            segments.append(("en", en_chunk))

        pos = end

    if pos < len(text):
        tail = text[pos:].strip()
        tail = re.sub(r"^[\-–—()\[\]]+\s*", "", tail).strip()
        if tail and (_BN_CHAR_RE.search(tail) or re.search(r"[\d০-৯]", tail)):
            segments.append(("bn", _to_bengali_digits(tail)))

    # Merge adjacent segments with identical language
    merged: List[Tuple[str, str]] = []
    for lang, seg_text in segments:
        if merged and merged[-1][0] == lang:
            prev_lang, prev_text = merged[-1]
            merged[-1] = (prev_lang, f"{prev_text} {seg_text}".strip())
        else:
            merged.append((lang, seg_text))

    return merged


def _strip_mp3_tags(data: bytes) -> bytes:
    """Strips optional ID3v2 header and ID3v1 footer for seamless frame concatenation."""
    if not data:
        return b""
    out = data
    if len(out) > 10 and out[:3] == b"ID3":
        # Synchsafe 28-bit size in bytes 6..9
        size = (
            ((out[6] & 0x7F) << 21)
            | ((out[7] & 0x7F) << 14)
            | ((out[8] & 0x7F) << 7)
            | (out[9] & 0x7F)
        )
        offset = 10 + size
        if offset < len(out):
            out = out[offset:]
    if len(out) > 128 and out[-128:-125] == b"TAG":
        out = out[:-128]
    return out


def _split_long_chunk(text: str, max_len: int = 180) -> List[str]:
    if len(text) <= max_len:
        return [text]
    words = text.split()
    chunks: List[str] = []
    cur = ""
    for w in words:
        candidate = f"{cur} {w}".strip() if cur else w
        if len(candidate) <= max_len:
            cur = candidate
        else:
            if cur:
                chunks.append(cur)
            if len(w) > max_len:
                for i in range(0, len(w), max_len):
                    chunks.append(w[i : i + max_len])
                cur = ""
            else:
                cur = w
    if cur:
        chunks.append(cur)
    return chunks


def _run_coro_sync(coro):
    """Safely executes an async coroutine from either WSGI or ASGI sync-worker context."""
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)
    with ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


def _synthesize_edge_tts_segments(
    segments: List[Tuple[str, str]], voice_gender: str = "female"
) -> Optional[bytes]:
    try:
        import edge_tts  # type: ignore
    except ImportError:
        return None

    gender = normalize_voice_gender(voice_gender)
    voice_pair = EDGE_VOICES.get(gender, EDGE_VOICES["female"])

    async def _synth_one(idx: int, lang: str, seg_text: str, sem: asyncio.Semaphore) -> Tuple[int, bytes]:
        cleaned_seg = seg_text.strip()
        if not cleaned_seg or not _SPEAKABLE_RE.search(cleaned_seg):
            return (idx, b"")
        candidates = voice_pair["bn"] if lang == "bn" else voice_pair["en"]
        async with sem:
            for voice in candidates:
                try:
                    comm = edge_tts.Communicate(cleaned_seg, voice=voice)

                    async def _stream_voice() -> bytes:
                        seg_buf = bytearray()
                        async for chunk in comm.stream():
                            if chunk.get("type") == "audio" and chunk.get("data"):
                                seg_buf.extend(chunk["data"])
                        return _strip_mp3_tags(bytes(seg_buf))

                    cleaned = await asyncio.wait_for(_stream_voice(), timeout=12.0)
                    if cleaned:
                        return (idx, cleaned)
                except Exception as exc:
                    logger.warning("edge_tts synthesis failed for voice=%s lang=%s: %s", voice, lang, exc)
                    continue
        return (idx, b"")

    async def _synth_all() -> bytes:
        # Synthesize Bangla/English segments concurrently (bounded) so mixed pages
        # return in a few seconds instead of timing out sequentially at 35s+.
        sem = asyncio.Semaphore(4)
        tasks = [
            _synth_one(i, lang, seg_text, sem)
            for i, (lang, seg_text) in enumerate(segments)
        ]
        results = await asyncio.gather(*tasks)
        results.sort(key=lambda pair: pair[0])
        return b"".join(data for _, data in results if data)

    try:
        audio_bytes = _run_coro_sync(_synth_all())
        return audio_bytes if len(audio_bytes) > 64 else None
    except Exception as exc:
        logger.warning("edge_tts async runner failed: %s", exc)
        return None


def _synthesize_google_tts_segments(segments: List[Tuple[str, str]]) -> Optional[bytes]:
    base_url = "https://translate.google.com/translate_tts"
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Referer": "https://translate.google.com/",
    }
    buffers: List[bytes] = []
    try:
        for lang, seg_text in segments:
            tl = "bn" if lang == "bn" else "en"
            for piece in _split_long_chunk(seg_text, max_len=175):
                query = urllib.parse.urlencode(
                    {
                        "ie": "UTF-8",
                        "client": "tw-ob",
                        "tl": tl,
                        "q": piece,
                    }
                )
                req = urllib.request.Request(f"{base_url}?{query}", headers=headers)
                with urllib.request.urlopen(req, timeout=8.0) as resp:
                    if getattr(resp, "status", 200) != 200:
                        return None
                    content = resp.read()
                if not content:
                    return None
                cleaned = _strip_mp3_tags(content)
                if cleaned:
                    buffers.append(cleaned)
        joined = b"".join(buffers)
        return joined if len(joined) > 64 else None
    except Exception as exc:
        logger.warning("google_tts fallback failed: %s", exc)
        return None


def synthesize_bilingual_speech(
    raw_text: str, voice_gender: str = "female"
) -> Tuple[bytes, str]:
    """
    Synthesizes bilingual (Bangla + English) MP3 bytes using Edge Neural TTS
    with automatic Google Cloud TTS fallback.
    Supports 'female' and 'male' neural voices.
    Returns (mp3_bytes, engine_label).
    """
    segments = segment_bilingual_text(raw_text)
    if not segments:
        raise ValueError("পাঠযোগ্য কোনো বাংলা বা ইংরেজি টেক্সট পাওয়া যায়নি।")

    gender = normalize_voice_gender(voice_gender)
    cache_key = hashlib.sha256(
        (f"{gender}|" + "|".join(f"{lang}:{txt}" for lang, txt in segments)).encode("utf-8")
    ).hexdigest()

    with _TTS_CACHE_LOCK:
        cached = _TTS_CACHE.get(cache_key)
        if cached is not None:
            _TTS_CACHE.move_to_end(cache_key)
            return cached

    audio_bytes = _synthesize_edge_tts_segments(segments, voice_gender=gender)
    engine = "edge-neural"
    if not audio_bytes:
        audio_bytes = _synthesize_google_tts_segments(segments)
        engine = "cloud-tts"

    if not audio_bytes:
        raise RuntimeError("TTS অডিও সার্ভিস এই মুহূর্তে উপলব্ধ নয়।")

    with _TTS_CACHE_LOCK:
        _TTS_CACHE[cache_key] = (audio_bytes, engine)
        while len(_TTS_CACHE) > _TTS_CACHE_MAX_ITEMS:
            _TTS_CACHE.popitem(last=False)

    return audio_bytes, engine

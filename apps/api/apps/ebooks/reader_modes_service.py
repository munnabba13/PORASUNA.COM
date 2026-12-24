# -*- coding: utf-8 -*-
"""
apps/ebooks/reader_modes_service.py
Hybrid Reader Modes Engine (Gemini AI Free/Pro Tier + Smart Rule-Based Local Fallback).
Supports:
  - teacher  : Step-by-step Teacher Presentation / Whiteboard explanation
  - dialogue : Teacher (Male) & Student (Female) interactive Q&A conversation
  - revision : Quick Exam Revision flashcards & high-yield bullet summary
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import urllib.error
import urllib.request
from collections import OrderedDict
from typing import Any, Dict, List, Optional, Tuple

from django.conf import settings

VALID_READER_MODES = {"reading", "teacher", "dialogue", "revision"}

_MODE_CACHE: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
_MODE_CACHE_LOCK = threading.Lock()
_MODE_CACHE_MAX_ITEMS = 128

_SENTENCE_SPLIT_RE = re.compile(
    r"(?<=[।!?])\s+|(?<!\b[A-Za-z0-9])(?<![\u0995-\u09B9০-৯])\.\s+"
)
_LIST_ITEM_START_RE = re.compile(r"\s+(?=(?:[কখগঘঙচ]|[০-৯]+|[0-9]+)\.\s)")
_QUESTION_MARKER_RE = re.compile(r"(?:^|\s)(?:[কখগঘ]\.|প্রশ্ন[-–—\s]*[\d০-৯]*|উদ্দীপক|\?)")
_FORMULA_HINT_RE = re.compile(r"(?:[=+×÷≤≥≠∑√]|\b[A-Za-z]\s*=)")
_MARKS_TAG_RE = re.compile(r"\s*\[[০-৯0-9]+\]")


def normalize_reader_mode(mode: Optional[str]) -> str:
    m = (mode or "").strip().lower()
    return m if m in VALID_READER_MODES else "reading"


def _clean_text(raw: str) -> str:
    text = re.sub(r"\s+", " ", (raw or "")).strip()
    return text[:3500]


def _for_speech(text: str) -> str:
    cleaned = _MARKS_TAG_RE.sub("", text or "")
    return re.sub(r"\s+", " ", cleaned).strip()


def _split_sentences(text: str) -> List[str]:
    # Split cleanly at full sentences or list markers (ক., খ., গ., ঘ.) without detaching prefix from question
    raw_parts = _SENTENCE_SPLIT_RE.split(text)
    parts: List[str] = []
    for rp in raw_parts:
        for sub in _LIST_ITEM_START_RE.split(rp):
            s = sub.strip()
            if s:
                parts.append(s)
    if not parts and text:
        return [text]
    return parts


def _extract_highlights(sentences: List[str]) -> List[str]:
    highlights: List[str] = []
    for s in sentences:
        if _FORMULA_HINT_RE.search(s) or _QUESTION_MARKER_RE.search(s):
            snippet = s[:120] + ("..." if len(s) > 120 else "")
            if snippet not in highlights:
                highlights.append(snippet)
        if len(highlights) >= 3:
            break
    if not highlights and sentences:
        highlights.append(sentences[0][:120] + ("..." if len(sentences[0]) > 120 else ""))
    return highlights


def _group_sentences(sentences: List[str], max_groups: int = 4) -> List[List[str]]:
    if not sentences:
        return []
    if len(sentences) <= max_groups:
        return [[s] for s in sentences]
    chunk_size = max(1, (len(sentences) + max_groups - 1) // max_groups)
    return [sentences[i : i + chunk_size] for i in range(0, len(sentences), chunk_size)][:max_groups]


def _partition_academic_blocks(sentences: List[str]) -> Tuple[List[str], List[str]]:
    """Separates stem/context lines from sub-questions (ক., খ., গ., ঘ.)."""
    stem: List[str] = []
    questions: List[str] = []
    in_questions = False
    for s in sentences:
        if re.match(r"^[কখগঘঙচ]\.", s):
            in_questions = True
            questions.append(s)
        elif in_questions:
            questions.append(s)
        else:
            stem.append(s)
    return stem, questions


def _build_smart_local_mode(text: str, mode: str) -> Dict[str, Any]:
    sentences = _split_sentences(text)
    highlights = _extract_highlights(sentences)
    stem_lines, question_lines = _partition_academic_blocks(sentences)

    if mode == "teacher":
        steps: List[Dict[str, Any]] = []
        stem_body = " ".join(stem_lines).strip()
        if stem_body:
            steps.append(
                {
                    "id": "teacher-0",
                    "heading": "উদ্দীপক ও মূল তথ্য",
                    "speaker": "teacher",
                    "speakerLabel": "শিক্ষক",
                    "voiceGender": "male",
                    "bullets": [s[:140] + ("..." if len(s) > 140 else "") for s in stem_lines[:3]],
                    "highlight": next((s[:120] for s in stem_lines if _FORMULA_HINT_RE.search(s)), ""),
                    "text": stem_body[:480],
                    "speechText": _for_speech(f"প্রিয় শিক্ষার্থী, উদ্দীপক ও মূল তথ্যটি মনোযোগ দিয়ে দেখো। {stem_body}")[:650],
                }
            )

        q_groups = _group_sentences(question_lines, max_groups=3) if question_lines else (
            [] if stem_body else _group_sentences(sentences, max_groups=4)
        )
        for idx, grp in enumerate(q_groups):
            body = " ".join(grp).strip()
            step_num = len(steps) + 1
            q_match = re.match(r"^([কখগঘঙচ])\.", grp[0])
            heading = (
                f"প্রশ্ন ({q_match.group(1)})-এর ব্যাখ্যা"
                if q_match
                else f"ধাপ {step_num}: বিস্তারিত বিশ্লেষণ"
            )
            intro = (
                f"এবার প্রশ্ন {q_match.group(1)} অংশটি বুঝে নেওয়া যাক। "
                if q_match
                else "এবার পরবর্তী অংশটি লক্ষ্য করো। "
            )
            steps.append(
                {
                    "id": f"teacher-{len(steps)}",
                    "heading": heading,
                    "speaker": "teacher",
                    "speakerLabel": "শিক্ষক",
                    "voiceGender": "male",
                    "bullets": [s[:140] + ("..." if len(s) > 140 else "") for s in grp[:3]],
                    "highlight": next((s[:120] for s in grp if _FORMULA_HINT_RE.search(s)), ""),
                    "text": body[:480],
                    "speechText": _for_speech(f"{intro}{body}")[:650],
                }
            )

        if not steps:
            steps.append(
                {
                    "id": "teacher-0",
                    "heading": "পাঠ বিশ্লেষণ",
                    "speaker": "teacher",
                    "speakerLabel": "শিক্ষক",
                    "voiceGender": "male",
                    "bullets": [text[:140]],
                    "highlight": highlights[0] if highlights else "",
                    "text": text[:480],
                    "speechText": _for_speech(f"প্রিয় শিক্ষার্থী, এই অংশটি লক্ষ্য করো। {text}")[:650],
                }
            )

        return {
            "mode": "teacher",
            "engine": "smart-local",
            "title": "টিচার প্রেজেন্টেশন",
            "steps": steps,
        }

    if mode == "dialogue":
        stem_summary = " ".join(stem_lines[:3]).strip() or (sentences[0] if sentences else text)
        q_part1 = " ".join(question_lines[:2]).strip() or (" ".join(sentences[1:3]).strip() or stem_summary)
        q_part2 = " ".join(question_lines[2:4]).strip() or (highlights[0] if highlights else stem_summary)

        steps = [
            {
                "id": "dlg-0",
                "heading": "আলোচনার শুরু (মূল বিষয়)",
                "speaker": "teacher",
                "speakerLabel": "শিক্ষক",
                "voiceGender": "male",
                "bullets": [s[:130] + ("..." if len(s) > 130 else "") for s in (stem_lines or sentences)[:2]],
                "highlight": "",
                "text": stem_summary[:450],
                "speechText": _for_speech(f"আজকে আমরা যে বিষয়টি বুঝব তা হলো। {stem_summary}")[:650],
            },
            {
                "id": "dlg-1",
                "heading": "শিক্ষার্থীর প্রশ্ন",
                "speaker": "student",
                "speakerLabel": "শিক্ষার্থী",
                "voiceGender": "female",
                "bullets": ["মূল তথ্য ও প্রশ্নগুলো কীভাবে সমাধান করব?"],
                "highlight": "",
                "text": "স্যার, এই উদ্দীপক ও তথ্য থেকে পরীক্ষার প্রশ্নগুলো কীভাবে ধাপে ধাপে সমাধান করব?",
                "speechText": "স্যার, এই উদ্দীপক ও তথ্য থেকে পরীক্ষার প্রশ্নগুলো কীভাবে ধাপে ধাপে সমাধান করব?",
            },
            {
                "id": "dlg-2",
                "heading": "শিক্ষকের সমাধান ও ব্যাখ্যা",
                "speaker": "teacher",
                "speakerLabel": "শিক্ষক",
                "voiceGender": "male",
                "bullets": [s[:130] for s in (question_lines[:2] if question_lines else sentences[1:3])],
                "highlight": highlights[0] if highlights else "",
                "text": q_part1[:450],
                "speechText": _for_speech(f"খুব ভালো প্রশ্ন! মনোযোগ দিয়ে দেখো। {q_part1}")[:650],
            },
            {
                "id": "dlg-3",
                "heading": "শিক্ষার্থীর নিশ্চিতকরণ",
                "speaker": "student",
                "speakerLabel": "শিক্ষার্থী",
                "voiceGender": "female",
                "bullets": ["সবচেয়ে জরুরি পয়েন্ট কী মনে রাখব?"],
                "highlight": "",
                "text": "বুঝেছি স্যার! তাহলে এখান থেকে পরীক্ষার জন্য সবচেয়ে গুরুত্বপূর্ণ কোন বিষয়টি মনে রাখব?",
                "speechText": "বুঝেছি স্যার! তাহলে এখান থেকে পরীক্ষার জন্য সবচেয়ে গুরুত্বপূর্ণ কোন বিষয়টি মনে রাখব?",
            },
            {
                "id": "dlg-4",
                "heading": "শিক্ষকের সারসংক্ষেপ",
                "speaker": "teacher",
                "speakerLabel": "শিক্ষক",
                "voiceGender": "male",
                "bullets": highlights[:2] if highlights else [q_part2[:130]],
                "highlight": highlights[0] if highlights else "",
                "text": q_part2[:450],
                "speechText": _for_speech(f"পরীক্ষার জন্য বিশেষভাবে মনে রাখবে। {q_part2}")[:650],
            },
        ]
        return {
            "mode": "dialogue",
            "engine": "smart-local",
            "title": "শিক্ষক-শিক্ষার্থী কথোপকথন",
            "steps": steps,
        }

    # mode == "revision"
    prioritized: List[str] = []
    for s in sentences:
        if _FORMULA_HINT_RE.search(s) or _QUESTION_MARKER_RE.search(s):
            prioritized.append(s)
    for s in sentences:
        if s not in prioritized:
            prioritized.append(s)

    selected = prioritized[:6]
    groups = _group_sentences(selected, max_groups=3)
    steps = []
    for idx, grp in enumerate(groups):
        joined = " ".join(grp).strip()
        steps.append(
            {
                "id": f"rev-{idx}",
                "heading": f"রিভিশন কার্ড {idx + 1}",
                "speaker": "teacher",
                "speakerLabel": "রিভিশন",
                "voiceGender": "female",
                "bullets": [s[:140] + ("..." if len(s) > 140 else "") for s in grp],
                "highlight": next((s[:110] for s in grp if _FORMULA_HINT_RE.search(s)), ""),
                "text": joined[:450],
                "speechText": _for_speech(f"রিভিশন পয়েন্ট {idx + 1}। {joined}")[:650],
            }
        )
    return {
        "mode": "revision",
        "engine": "smart-local",
        "title": "দ্রুত পরীক্ষার রিভিশন",
        "steps": steps,
    }


def _build_gemini_prompt(text: str, mode: str) -> str:
    common_rules = (
        "Return ONLY valid JSON with key 'steps' (an array of 3 to 5 objects). "
        "Each step object must have: "
        "'heading' (short Bangla title), "
        "'speaker' ('teacher' or 'student'), "
        "'speakerLabel' ('শিক্ষক' or 'শিক্ষার্থী' or 'রিভিশন'), "
        "'voiceGender' ('male' or 'female'), "
        "'bullets' (array of 1 to 3 concise Bangla/English key points), "
        "'highlight' (important formula, keyword, or empty string), "
        "'text' (display text for presentation card), "
        "'speechText' (natural spoken script in pure Bangla, keeping English terms/letters/formulas in English). "
        "Do NOT use markdown fences or emojis inside speechText."
    )

    if mode == "teacher":
        role_desc = (
            "You are an expert Bangladeshi school/college teacher explaining this book page to a student "
            "like a clear classroom whiteboard presentation. Set speaker='teacher', speakerLabel='শিক্ষক', voiceGender='male'."
        )
    elif mode == "dialogue":
        role_desc = (
            "Create a natural 4-to-5 turn educational dialogue between a Bangladeshi Teacher "
            "(speaker='teacher', speakerLabel='শিক্ষক', voiceGender='male') and a curious Student "
            "(speaker='student', speakerLabel='শিক্ষার্থী', voiceGender='female') explaining the concepts on this page."
        )
    else:
        role_desc = (
            "Create 2 to 4 crisp Quick Exam Revision flashcards summarizing the highest-yield formulas, "
            "definitions, board question points, and facts from this page. "
            "Set speaker='teacher', speakerLabel='রিভিশন', voiceGender='female'."
        )

    return f"{role_desc}\n{common_rules}\n\nPAGE CONTENT:\n{text}"


def _try_gemini_mode(text: str, mode: str) -> Optional[Dict[str, Any]]:
    api_key = (os.environ.get("GEMINI_API_KEY") or getattr(settings, "GEMINI_API_KEY", "") or "").strip()
    if not api_key:
        return None

    raw_model = (os.environ.get("GEMINI_TTS_MODEL") or "gemini-3.5-flash-lite").strip()
    model = raw_model if re.match(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$", raw_model) else "gemini-3.5-flash-lite"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "contents": [{"parts": [{"text": _build_gemini_prompt(text, mode)}]}],
        "generationConfig": {
            "temperature": 0.4,
            "maxOutputTokens": 1200,
            "responseMimeType": "application/json",
        },
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=9.0) as resp:
            if getattr(resp, "status", 200) != 200:
                return None
            raw_json = json.loads(resp.read().decode("utf-8"))
        candidates = raw_json.get("candidates") or []
        parts = candidates[0]["content"]["parts"]
        text_out = parts[0]["text"]
        parsed = json.loads(text_out)
        raw_steps = parsed.get("steps")
        if not isinstance(raw_steps, list) or not raw_steps:
            return None

        cleaned_steps: List[Dict[str, Any]] = []
        for idx, item in enumerate(raw_steps[:6]):
            if not isinstance(item, dict):
                continue
            speech = str(item.get("speechText") or item.get("text") or "").strip()
            if not speech:
                continue
            speaker = "student" if str(item.get("speaker")).lower() == "student" else "teacher"
            voice_gender = "female" if str(item.get("voiceGender")).lower() == "female" else "male"
            if mode == "dialogue":
                voice_gender = "female" if speaker == "student" else "male"
            bullets_raw = item.get("bullets") or []
            bullets = [str(b).strip() for b in bullets_raw if str(b).strip()][:3]
            cleaned_steps.append(
                {
                    "id": f"ai-{mode}-{idx}",
                    "heading": str(item.get("heading") or f"ধাপ {idx + 1}").strip()[:80],
                    "speaker": speaker,
                    "speakerLabel": str(
                        item.get("speakerLabel")
                        or ("শিক্ষার্থী" if speaker == "student" else ("রিভিশন" if mode == "revision" else "শিক্ষক"))
                    ).strip()[:24],
                    "voiceGender": voice_gender,
                    "bullets": bullets,
                    "highlight": str(item.get("highlight") or "").strip()[:140],
                    "text": str(item.get("text") or speech).strip()[:500],
                    "speechText": speech[:750],
                }
            )
        if not cleaned_steps:
            return None

        title_map = {
            "teacher": "AI টিচার প্রেজেন্টেশন",
            "dialogue": "AI শিক্ষক-শিক্ষার্থী কথোপকথন",
            "revision": "AI দ্রুত পরীক্ষার রিভিশন",
        }
        return {
            "mode": mode,
            "engine": "gemini-ai",
            "title": title_map.get(mode, "AI রিডার"),
            "steps": cleaned_steps,
        }
    except (urllib.error.URLError, KeyError, IndexError, ValueError, TypeError, TimeoutError):
        return None
    except Exception:
        return None


def prepare_reader_mode_content(raw_text: str, mode: str) -> Dict[str, Any]:
    """
    Hybrid Reader Mode Generator:
    1) Uses Gemini AI if GEMINI_API_KEY is configured and responsive.
    2) Seamlessly falls back to Smart Rule-Based Local Presentation Engine (100% free).
    """
    norm_mode = normalize_reader_mode(mode)
    clean = _clean_text(raw_text)
    if not clean:
        raise ValueError("বিশ্লেষণ করার মতো কোনো টেক্সট পাওয়া যায়নি।")

    if norm_mode == "reading":
        sentences = _split_sentences(clean)
        return {
            "mode": "reading",
            "engine": "standard",
            "title": "সাধারণ পাঠ",
            "steps": [
                {
                    "id": f"read-{i}",
                    "heading": "",
                    "speaker": "teacher",
                    "speakerLabel": "পাঠক",
                    "voiceGender": "female",
                    "bullets": [],
                    "highlight": "",
                    "text": s,
                    "speechText": s,
                }
                for i, s in enumerate(sentences)
            ],
        }

    cache_key = hashlib.sha256(f"{norm_mode}|{clean}".encode("utf-8")).hexdigest()
    with _MODE_CACHE_LOCK:
        cached = _MODE_CACHE.get(cache_key)
        if cached is not None:
            _MODE_CACHE.move_to_end(cache_key)
            return cached

    result = _try_gemini_mode(clean, norm_mode)
    if result is None:
        result = _build_smart_local_mode(clean, norm_mode)

    with _MODE_CACHE_LOCK:
        _MODE_CACHE[cache_key] = result
        while len(_MODE_CACHE) > _MODE_CACHE_MAX_ITEMS:
            _MODE_CACHE.popitem(last=False)

    return result

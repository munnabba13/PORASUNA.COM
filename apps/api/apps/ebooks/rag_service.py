"""
Book-Wide Hybrid RAG Service (Phase 2).

Combines:
1. Page-by-page PDF extraction (`pypdf`) and stdlib HTML extraction (`HTMLParser`).
2. Overlapping chunking with chapter heading tracking.
3. Optional Gemini batch embeddings (`text-embedding-004`, `x-goog-api-key` header)
   with graceful fallback to bilingual keyword retrieval when no API key is set.
4. Hybrid retrieval returning top-k relevant chunks + short clickable page citations.

Security:
- Raw full-book chunk lists are NEVER exposed through public endpoints.
- Callers MUST restrict RAG retrieval to entitled/free full-book requests
  (`is_sample=False`).
"""
from __future__ import annotations

import hashlib
import io
import json
import logging
import math
import os
import re
import urllib.error
import urllib.request
from html.parser import HTMLParser
from typing import Any, Dict, List, Optional, Tuple

from django.conf import settings
from django.db import transaction

from apps.core_platform.exceptions import PorasunaException
from apps.core_platform.storage.factory import get_storage_provider
from apps.ebooks.models import EBook, EBookContentChunk, EBookFile

logger = logging.getLogger(__name__)

DEFAULT_EMBEDDING_MODEL = "text-embedding-004"
_MODEL_NAME_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$")
_TOKEN_RE = re.compile(r"[\u0980-\u09ff]+|[a-z0-9]+")

CHUNK_TARGET_CHARS = 750
CHUNK_OVERLAP_CHARS = 120
MAX_INDEX_FILE_BYTES = 120 * 1024 * 1024
MAX_PDF_PAGES = 1500
MAX_CHUNKS_PER_BOOK = 1200
MAX_EMBED_CHUNKS = 300
EMBED_BATCH_SIZE = 20

_STOPWORDS = frozenset(
    {
        "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
        "what", "when", "where", "which", "who", "whom", "whose", "why", "how",
        "is", "it", "in", "on", "of", "to", "at", "by", "as", "an", "be", "or",
        "into", "about", "explain", "tell", "give", "show", "me", "please",
        "এই", "ওই", "কি", "কী", "কেন", "কখন", "কোথায়", "কীভাবে", "হয়", "হয়",
        "হবে", "করে", "করা", "এবং", "বা", "না", "এর", "থেকে", "জন্য", "সাথে",
        "দিয়ে", "দিয়ে", "একটি", "দাও", "বলো", "বুঝিয়ে", "বুঝিয়ে", "সম্পর্কে",
    }
)


def _get_str_env(name: str, default: str = "") -> str:
    val = os.environ.get(name)
    if val is not None:
        return val.strip()
    setting_val = getattr(settings, name, default)
    return str(setting_val if setting_val is not None else default).strip()


def _get_embedding_model() -> str:
    raw = _get_str_env("GEMINI_EMBEDDING_MODEL", DEFAULT_EMBEDDING_MODEL)
    if raw and _MODEL_NAME_RE.match(raw):
        return raw
    return DEFAULT_EMBEDDING_MODEL


def _normalize_ws(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def _tokenize(text: str) -> List[str]:
    tokens = _TOKEN_RE.findall((text or "").lower())
    return [t for t in tokens if len(t) >= 2 and t not in _STOPWORDS]


class _HtmlPageExtractor(HTMLParser):
    """Lightweight stdlib HTML -> [(page_number, chapter_title, text)] parser."""

    _SKIP_TAGS = frozenset({"script", "style", "noscript", "svg", "mjx-assistive-mml", "head"})
    _BLOCK_TAGS = frozenset(
        {"p", "div", "section", "article", "li", "tr", "br", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre"}
    )
    _HEADING_TAGS = frozenset({"h1", "h2", "h3"})
    _PAGE_CLASSES = frozenset({"pagedjs_page", "sheet-container", "mg-front"})

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._skip_depth = 0
        self._in_heading = False
        self._heading_buf: List[str] = []
        self._current_chapter = ""
        self._pages: List[Tuple[int, str, List[str]]] = []
        self._cur_page_num = 1
        self._cur_buf: List[str] = []
        self._saw_explicit_pages = False

    def _flush_page(self) -> None:
        text = _normalize_ws(" ".join(self._cur_buf))
        if text:
            self._pages.append((self._cur_page_num, self._current_chapter, [text]))
            self._cur_page_num += 1
        self._cur_buf = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        if t in self._SKIP_TAGS:
            self._skip_depth += 1
            return
        if self._skip_depth > 0:
            return

        attr_map = dict(attrs)
        cls_tokens = set((attr_map.get("class") or "").lower().split())
        if cls_tokens & self._PAGE_CLASSES:
            self._saw_explicit_pages = True
            if self._cur_buf:
                self._flush_page()

        if t in self._HEADING_TAGS:
            self._in_heading = True
            self._heading_buf = []
        if t in self._BLOCK_TAGS:
            self._cur_buf.append("\n")

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in self._SKIP_TAGS and self._skip_depth > 0:
            self._skip_depth -= 1
            return
        if self._skip_depth > 0:
            return
        if t in self._HEADING_TAGS and self._in_heading:
            heading = _normalize_ws(" ".join(self._heading_buf))
            if heading:
                self._current_chapter = heading[:250]
            self._in_heading = False
            self._heading_buf = []
        if t in self._BLOCK_TAGS:
            self._cur_buf.append("\n")

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0:
            return
        cleaned = data.strip()
        if not cleaned:
            return
        self._cur_buf.append(cleaned)
        if self._in_heading:
            self._heading_buf.append(cleaned)

    def get_pages(self) -> List[Tuple[int, str, str]]:
        if self._cur_buf:
            self._flush_page()
        if self._saw_explicit_pages:
            return [(p, ch, " ".join(parts)) for p, ch, parts in self._pages]

        # No explicit page containers: partition into ~1800-char virtual pages.
        combined = " ".join(" ".join(parts) for _, _, parts in self._pages)
        combined = _normalize_ws(combined)
        if not combined:
            return []
        default_chapter = self._pages[0][1] if self._pages else ""
        out: List[Tuple[int, str, str]] = []
        page_size = 1800
        cursor = 0
        pnum = 1
        while cursor < len(combined) and pnum <= MAX_PDF_PAGES:
            end = min(len(combined), cursor + page_size)
            if end < len(combined):
                split_pos = max(combined.rfind("।", cursor, end), combined.rfind(".", cursor, end), combined.rfind(" ", cursor, end))
                if split_pos > cursor + int(page_size * 0.5):
                    end = split_pos + 1
            seg = combined[cursor:end].strip()
            if seg:
                out.append((pnum, default_chapter, seg))
                pnum += 1
            cursor = end
        return out


def extract_pages_from_bytes(raw_bytes: bytes, file_format: str) -> List[Tuple[int, str, str]]:
    """Return list of (page_number, chapter_title, cleaned_text)."""
    fmt = (file_format or "").strip().lower()
    if fmt == "pdf":
        import pypdf

        reader = pypdf.PdfReader(io.BytesIO(raw_bytes))
        pages: List[Tuple[int, str, str]] = []
        for idx, page in enumerate(reader.pages[:MAX_PDF_PAGES], start=1):
            try:
                text = _normalize_ws(page.extract_text() or "")
            except Exception:
                text = ""
            if text:
                pages.append((idx, "", text))
        return pages

    # Default: HTML / XHTML content
    decoded = raw_bytes.decode("utf-8", errors="ignore")
    parser = _HtmlPageExtractor()
    parser.feed(decoded)
    return parser.get_pages()


def split_page_into_chunks(
    text: str,
    target_chars: int = CHUNK_TARGET_CHARS,
    overlap_chars: int = CHUNK_OVERLAP_CHARS,
) -> List[str]:
    clean = _normalize_ws(text)
    if not clean:
        return []
    if len(clean) <= target_chars:
        return [clean]

    chunks: List[str] = []
    start = 0
    while start < len(clean):
        end = min(len(clean), start + target_chars)
        if end < len(clean):
            break_pos = max(
                clean.rfind("।", start, end),
                clean.rfind(".", start, end),
                clean.rfind(" ", start, end),
            )
            if break_pos > start + int(target_chars * 0.45):
                end = break_pos + 1
        piece = clean[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= len(clean):
            break
        start = max(start + 1, end - overlap_chars)
    return chunks


def _call_gemini_batch_embed(texts: List[str], timeout_seconds: float = 15.0) -> List[List[float]]:
    api_key = _get_str_env("GEMINI_API_KEY", "")
    if not api_key or not texts:
        return []

    model = _get_embedding_model()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:batchEmbedContents"
    requests_body = [
        {
            "model": f"models/{model}",
            "content": {"parts": [{"text": t[:1500]}]},
        }
        for t in texts
    ]
    req = urllib.request.Request(
        url,
        data=json.dumps({"requests": requests_body}).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout_seconds) as resp:
            if getattr(resp, "status", 200) != 200:
                return []
            data = json.loads(resp.read().decode("utf-8"))
        embeddings = data.get("embeddings") or []
        out: List[List[float]] = []
        for emb in embeddings:
            vals = emb.get("values") if isinstance(emb, dict) else None
            if isinstance(vals, list) and vals:
                out.append([float(v) for v in vals])
            else:
                out.append([])
        return out if len(out) == len(texts) else []
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, ValueError, TypeError, OSError) as exc:
        logger.warning("Gemini batch embedding skipped: type=%s model=%s", type(exc).__name__, model)
        return []


def embed_query_text(query: str) -> Optional[List[float]]:
    clean = _normalize_ws(query)[:600]
    if not clean:
        return None
    result = _call_gemini_batch_embed([clean], timeout_seconds=5.0)
    if result and result[0]:
        return result[0]
    return None


def _cosine_similarity(vec_a: List[float], vec_b: List[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = 0.0
    norm_a = 0.0
    norm_b = 0.0
    for a, b in zip(vec_a, vec_b):
        dot += a * b
        norm_a += a * a
        norm_b += b * b
    if norm_a <= 0.0 or norm_b <= 0.0:
        return 0.0
    return dot / (math.sqrt(norm_a) * math.sqrt(norm_b))


def get_rag_index_status(ebook_id: str) -> Dict[str, Any]:
    qs = EBookContentChunk.objects.filter(ebook_id=ebook_id)
    total = qs.count()
    if total == 0:
        return {
            "ebook_id": str(ebook_id),
            "indexed": False,
            "chunks_count": 0,
            "pages_indexed": 0,
            "embeddings_count": 0,
            "last_indexed_at": None,
        }
    pages_indexed = qs.values("page_number").distinct().count()
    latest = qs.order_by("-created_at").values_list("created_at", flat=True).first()
    # Count non-empty embeddings safely across SQLite & PostgreSQL
    embeddings_count = qs.exclude(embedding_json=[]).count()
    return {
        "ebook_id": str(ebook_id),
        "indexed": True,
        "chunks_count": total,
        "pages_indexed": pages_indexed,
        "embeddings_count": embeddings_count,
        "last_indexed_at": latest.isoformat() if latest else None,
    }


def _read_ebook_file_bytes(file_obj: EBookFile) -> bytes:
    provider = get_storage_provider(file_obj.storage_provider)
    buf = io.BytesIO()
    total = 0
    for chunk in provider.download_stream(file_obj.file_path_or_id):
        total += len(chunk)
        if total > MAX_INDEX_FILE_BYTES:
            raise PorasunaException(
                code="RAG_FILE_TOO_LARGE",
                message="বইটির ফাইল ইনডেক্সিং সীমার চেয়ে বড়।",
                status=400,
            )
        buf.write(chunk)
    return buf.getvalue()


def index_ebook_for_rag(
    ebook: EBook,
    *,
    file_obj: Optional[EBookFile] = None,
    generate_embeddings: bool = True,
) -> Dict[str, Any]:
    """Extract, chunk, optionally embed, and atomically store EBookContentChunk rows."""
    target_file = file_obj or (
        EBookFile.objects.filter(ebook=ebook, is_sample=False).order_by("-uploaded_at").first()
    )
    if target_file is None:
        raise PorasunaException(
            code="RAG_NO_FILE",
            message="এই বইটির মূল HTML বা PDF ফাইল পাওয়া যায়নি।",
            status=404,
        )

    raw_bytes = _read_ebook_file_bytes(target_file)
    try:
        pages = extract_pages_from_bytes(raw_bytes, target_file.file_format)
    except Exception as exc:
        logger.warning("RAG text extraction failed: ebook=%s err=%s", ebook.id, type(exc).__name__)
        raise PorasunaException(
            code="RAG_EXTRACTION_FAILED",
            message="বইয়ের ফাইল থেকে টেক্সট এক্সট্র্যাক্ট করা যায়নি।",
            status=400,
        )

    chunk_specs: List[Tuple[int, str, int, str, str]] = []
    chunk_idx = 0
    for page_num, chapter_title, page_text in pages:
        for piece in split_page_into_chunks(page_text):
            if len(chunk_specs) >= MAX_CHUNKS_PER_BOOK:
                break
            content_hash = hashlib.sha256(piece.encode("utf-8")).hexdigest()
            chunk_specs.append((page_num, chapter_title, chunk_idx, piece, content_hash))
            chunk_idx += 1
        if len(chunk_specs) >= MAX_CHUNKS_PER_BOOK:
            break

    if not chunk_specs:
        raise PorasunaException(
            code="RAG_EMPTY_TEXT",
            message="এই বইটিতে সার্চযোগ্য কোনো পাঠ্য টেক্সট পাওয়া যায়নি (হয়তো স্ক্যানকৃত ছবি)।",
            status=400,
        )

    embeddings: List[List[float]] = [[] for _ in chunk_specs]
    embeddings_created = 0
    if generate_embeddings and _get_str_env("GEMINI_API_KEY", ""):
        embed_limit = min(len(chunk_specs), MAX_EMBED_CHUNKS)
        for start in range(0, embed_limit, EMBED_BATCH_SIZE):
            batch_texts = [spec[3] for spec in chunk_specs[start : start + EMBED_BATCH_SIZE]]
            batch_vecs = _call_gemini_batch_embed(batch_texts)
            if not batch_vecs:
                break
            for offset, vec in enumerate(batch_vecs):
                if vec:
                    embeddings[start + offset] = vec
                    embeddings_created += 1

    models_to_create = [
        EBookContentChunk(
            ebook=ebook,
            file_id=target_file.id,
            page_number=page_num,
            chapter_title=chapter_title,
            chunk_index=cidx,
            content=piece,
            token_estimate=max(1, len(piece) // 4),
            embedding_json=embeddings[cidx],
            content_hash=chash,
        )
        for page_num, chapter_title, cidx, piece, chash in chunk_specs
    ]

    with transaction.atomic():
        EBookContentChunk.objects.filter(ebook=ebook).delete()
        EBookContentChunk.objects.bulk_create(models_to_create, batch_size=250)

    status = get_rag_index_status(str(ebook.id))
    status["file_id"] = str(target_file.id)
    status["embeddings_created"] = embeddings_created
    logger.info(
        "rag_index ebook=%s pages=%s chunks=%s embeddings=%s",
        ebook.id,
        status["pages_indexed"],
        status["chunks_count"],
        embeddings_created,
    )
    return status


def retrieve_relevant_chunks(
    ebook_id: str,
    query: str,
    *,
    current_page: int = 1,
    top_k: int = 5,
    max_total_chars: int = 3600,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Hybrid retrieval across EBookContentChunk rows for an entitled full book.
    Returns (selected_chunks, deduplicated_citations).
    """
    rows = list(
        EBookContentChunk.objects.filter(ebook_id=ebook_id).only(
            "id", "page_number", "chapter_title", "chunk_index", "content", "embedding_json"
        )
    )
    if not rows:
        return [], []

    norm_query = _normalize_ws(query).lower()
    query_tokens = _tokenize(norm_query)
    query_token_set = set(query_tokens)

    has_embeddings = any(bool(r.embedding_json) for r in rows)
    query_vec = embed_query_text(query) if has_embeddings else None

    kw_scores: List[float] = []
    vec_scores: List[float] = []

    for row in rows:
        content_lower = (row.content or "").lower()
        chapter_lower = (row.chapter_title or "").lower()
        kw = 0.0
        if query_token_set:
            doc_tokens = set(_tokenize(content_lower))
            overlap = len(query_token_set & doc_tokens)
            kw += overlap / len(query_token_set)
            if chapter_lower:
                ch_tokens = set(_tokenize(chapter_lower))
                kw += 0.35 * (len(query_token_set & ch_tokens) / len(query_token_set))
        if len(norm_query) >= 4 and norm_query in content_lower:
            kw += 0.5
        if abs(row.page_number - current_page) <= 1 and kw > 0:
            kw += 0.08
        kw_scores.append(kw)

        if query_vec and row.embedding_json:
            vec_scores.append(max(0.0, _cosine_similarity(query_vec, row.embedding_json)))
        else:
            vec_scores.append(0.0)

    max_kw = max(kw_scores) if kw_scores else 0.0
    max_vec = max(vec_scores) if vec_scores else 0.0

    scored: List[Tuple[float, EBookContentChunk]] = []
    for idx, row in enumerate(rows):
        norm_kw = (kw_scores[idx] / max_kw) if max_kw > 0 else 0.0
        norm_vec = (vec_scores[idx] / max_vec) if max_vec > 0 else 0.0
        if query_vec and max_vec > 0:
            score = (0.65 * norm_vec) + (0.35 * norm_kw)
        else:
            score = norm_kw
        if score > 0.0:
            scored.append((score, row))

    scored.sort(key=lambda item: (-item[0], abs(item[1].page_number - current_page)))

    selected: List[Dict[str, Any]] = []
    citations: List[Dict[str, Any]] = []
    seen_pages = set()
    used_chars = 0

    for score, row in scored:
        if len(selected) >= top_k:
            break
        text = (row.content or "").strip()
        if not text:
            continue
        remaining = max_total_chars - used_chars
        if remaining < 120:
            break
        bounded = text[:remaining]
        selected.append(
            {
                "page_number": row.page_number,
                "chapter_title": row.chapter_title or "",
                "content": bounded,
                "score": round(score, 4),
            }
        )
        used_chars += len(bounded)
        if row.page_number not in seen_pages and len(citations) < 6:
            seen_pages.add(row.page_number)
            snippet = _normalize_ws(text)[:90]
            citations.append(
                {
                    "page_number": row.page_number,
                    "snippet": f"{snippet}..." if len(text) > 90 else snippet,
                }
            )

    citations.sort(key=lambda c: c["page_number"])
    return selected, citations

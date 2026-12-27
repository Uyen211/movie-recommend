from __future__ import annotations

import hashlib
import re
import unicodedata
from urllib.parse import urlparse


def normalize_vi_search(text: str) -> str:
    """Normalize Vietnamese/Latin text for diacritic-insensitive search without altering stored text."""
    if not text:
        return ""
    s = unicodedata.normalize("NFC", text).strip().lower()
    s = s.replace("đ", "d")
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = re.sub(r"\s+", " ", s)
    return s.strip()


def normalize_nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text).strip()


def validate_safe_http_url(url: str | None) -> str | None:
    """Allow only http:// or https:// URLs; reject javascript:, data:, file:, etc. Zero SSRF fetching."""
    if url is None:
        return None
    cleaned = url.strip()
    if not cleaned:
        return None
    if len(cleaned) > 2048:
        raise ValueError("URL quá dài (tối đa 2048 ký tự)")
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        raise ValueError("Chỉ chấp nhận đường dẫn http:// hoặc https:// hợp lệ")
    return cleaned


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()

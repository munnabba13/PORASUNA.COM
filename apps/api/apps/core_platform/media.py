# -*- coding: utf-8 -*-
import re
from typing import Optional


def resolve_media_url(url: Optional[str]) -> Optional[str]:
    """Converts Google Drive sharing links into embeddable thumbnail URLs consistently."""
    if not url:
        return None
    if "drive.google.com" in url:
        match = re.search(r"/file/d/([a-zA-Z0-9_-]+)", url) or re.search(r"[?&]id=([a-zA-Z0-9_-]+)", url)
        if match:
            return f"https://drive.google.com/thumbnail?id={match.group(1)}&sz=w800"
    return url

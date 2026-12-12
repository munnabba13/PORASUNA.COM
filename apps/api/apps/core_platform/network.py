# -*- coding: utf-8 -*-
"""
Network & client-IP utilities for PORASUNA.
Prevents X-Forwarded-For spoofing by only trusting forwarding headers when the
immediate peer (REMOTE_ADDR) belongs to configured settings.TRUSTED_PROXY_IPS.
"""

import ipaddress
from typing import Iterable, List, Optional, Union
from django.conf import settings

IPNet = Union[ipaddress.IPv4Network, ipaddress.IPv6Network]


def _normalize_ip(raw_ip: Optional[str]) -> Optional[str]:
    candidate = (raw_ip or "").strip()
    if not candidate:
        return None
    # Strip IPv4 port suffix if present (e.g. "203.0.113.5:54321")
    if candidate.count(":") == 1 and "." in candidate:
        candidate = candidate.split(":", 1)[0].strip()
    elif candidate.startswith("[") and "]" in candidate:
        candidate = candidate[1:candidate.index("]")].strip()
    try:
        return str(ipaddress.ip_address(candidate))
    except ValueError:
        return None


def _parse_trusted_proxy_networks(raw_entries: Optional[Iterable[str]]) -> List[IPNet]:
    nets: List[IPNet] = []
    for entry in raw_entries or ():
        val = (entry or "").strip()
        if not val:
            continue
        try:
            nets.append(ipaddress.ip_network(val, strict=False))
        except ValueError:
            continue
    return nets


def _is_trusted_proxy(ip_str: Optional[str], trusted_nets: List[IPNet]) -> bool:
    if not ip_str or not trusted_nets:
        return False
    try:
        ip_obj = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    return any(ip_obj in net for net in trusted_nets)


def get_trusted_client_ip(request, default: str = "127.0.0.1") -> str:
    """
    Extracts the real client IP address safely:
    1. Reads and validates REMOTE_ADDR.
    2. Only inspects X-Forwarded-For when REMOTE_ADDR is in settings.TRUSTED_PROXY_IPS.
    3. Walks X-Forwarded-For right-to-left (appended proxy order), skipping known proxies,
       so forged client-supplied left-hand entries are ignored when behind a proxy.
    """
    meta = getattr(request, "META", {}) or {}
    remote_ip = _normalize_ip(meta.get("REMOTE_ADDR")) or default

    raw_trusted = getattr(settings, "TRUSTED_PROXY_IPS", ["127.0.0.1", "::1"])
    trusted_nets = _parse_trusted_proxy_networks(raw_trusted)

    if not _is_trusted_proxy(remote_ip, trusted_nets):
        return remote_ip

    xff = (meta.get("HTTP_X_FORWARDED_FOR") or "").strip()
    if xff:
        hops = [h.strip() for h in xff.split(",") if h.strip()]
        for raw_hop in reversed(hops):
            hop_ip = _normalize_ip(raw_hop)
            if not hop_ip:
                continue
            if not _is_trusted_proxy(hop_ip, trusted_nets):
                return hop_ip

    cf_ip = _normalize_ip(meta.get("HTTP_CF_CONNECTING_IP"))
    if cf_ip and not _is_trusted_proxy(cf_ip, trusted_nets):
        return cf_ip

    real_ip = _normalize_ip(meta.get("HTTP_X_REAL_IP"))
    if real_ip and not _is_trusted_proxy(real_ip, trusted_nets):
        return real_ip

    return remote_ip

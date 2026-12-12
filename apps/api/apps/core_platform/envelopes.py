# -*- coding: utf-8 -*-
import datetime
from typing import Any, Dict, Generic, List, Optional, TypeVar
from pydantic import BaseModel, Field

T = TypeVar("T")

class PaginationMeta(BaseModel):
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1)
    total: int = Field(default=0, ge=0)
    total_pages: int = Field(default=0, ge=0)

class MetaResponse(BaseModel):
    timestamp: str = Field(default_factory=lambda: datetime.datetime.now(datetime.timezone.utc).isoformat())
    request_id: str
    pagination: Optional[PaginationMeta] = None

class SuccessResponse(BaseModel, Generic[T]):
    success: bool = True
    data: T
    meta: MetaResponse

class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Optional[Dict[str, Any]] = None
    request_id: str
    timestamp: str = Field(default_factory=lambda: datetime.datetime.now(datetime.timezone.utc).isoformat())

class ErrorResponse(BaseModel):
    success: bool = False
    error: ErrorDetail

def build_success_envelope(data: Any, request=None, pagination: Optional[Dict[str, int]] = None, request_id: Optional[str] = None) -> Dict[str, Any]:
    req_id = request_id or (getattr(request, "id", None) if request else None) or "req_system"
    meta = {
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "request_id": req_id,
    }
    if pagination:
        meta["pagination"] = pagination

    return {
        "success": True,
        "data": data,
        "meta": meta,
    }

def build_error_envelope(code: str, message: str, details: Optional[Dict[str, Any]] = None, request=None, request_id: Optional[str] = None) -> Dict[str, Any]:
    req_id = request_id or (getattr(request, "id", None) if request else None) or "req_system"
    return {
        "success": False,
        "error": {
            "code": code,
            "message": message,
            "details": details or {},
            "request_id": req_id,
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
    }

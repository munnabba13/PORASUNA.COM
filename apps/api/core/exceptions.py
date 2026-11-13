"""
Global Exception Classes & Handlers for PORASUNA.
Standardizes HTTP error envelopes and error codes.
"""

from typing import Any, Optional

class PorasunaException(Exception):
    """Base exception for all domain business errors in PORASUNA."""
    default_code: str = "INTERNAL_SERVER_ERROR"
    default_message: str = "একটি অভ্যন্তরীণ ত্রুটি ঘটেছে।"
    default_status: int = 500

    def __init__(self, message: Optional[str] = None, code: Optional[str] = None, status: Optional[int] = None, data: Optional[Any] = None):
        super().__init__(message or self.default_message)
        self.message = message or self.default_message
        self.code = code or self.default_code
        self.status = status or self.default_status
        self.data = data or {}

class DeviceLimitReachedException(PorasunaException):
    default_code = "DEVICE_LIMIT_REACHED"
    default_message = "আপনার ২-ডিভাইস সীমা পূর্ণ হয়েছে। নতুন ডিভাইস যুক্ত করতে পুরাতন একটি ডিভাইস প্রতিস্থাপন করুন।"
    default_status = 409

class RateLimitExceededException(PorasunaException):
    default_code = "RATE_LIMIT_EXCEEDED"
    default_message = "অনেক বেশি অনুরোধ করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।"
    default_status = 429

class UnauthorizedAccessException(PorasunaException):
    default_code = "UNAUTHORIZED"
    default_message = "অনুমোদিত নয়। অনুগ্রহ করে লগইন করুন।"
    default_status = 401

class ForbiddenException(PorasunaException):
    default_code = "FORBIDDEN"
    default_message = "আপনার এই কার্য সম্পাদনের অনুমতি নেই।"
    default_status = 403

class ResourceNotFoundException(PorasunaException):
    default_code = "NOT_FOUND"
    default_message = "অনুরোধকৃত রিসোর্সটি পাওয়া যায়নি।"
    default_status = 404

class InvalidTransactionException(PorasunaException):
    default_code = "INVALID_TRANSACTION"
    default_message = "লেনদেনটি ত্রুটিপূর্ণ অথবা ডাবল-এন্ট্রি ব্যালেন্স অসামঞ্জস্যপূর্ণ।"
    default_status = 400

class MakerCheckerViolationException(PorasunaException):
    default_code = "MAKER_CHECKER_VIOLATION"
    default_message = "ভাউচার প্রস্তুতকারক নিজে অনুমোদন করতে পারবেন না।"
    default_status = 403


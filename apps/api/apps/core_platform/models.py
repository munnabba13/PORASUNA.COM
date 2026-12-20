# -*- coding: utf-8 -*-
"""
apps/core_platform/models.py
Domain 5: Core Platform, Transactional Outbox, Audit Logs & Platform Settings.
Reconciled with PRD v2.0.0, Database Specification v2.0.0, and Architecture v4.0.0 (24-table schema).
"""

import uuid
from typing import Any, Dict
from django.db import models
from django.db.models import Q
from django.conf import settings


class TransactionalOutboxEvent(models.Model):
    """
    Transactional Outbox event store ensuring guaranteed at-least-once message delivery.
    Guarantees that state changes and events are committed atomically in the same DB transaction.
    """
    STATUS_CHOICES = (
        ("PENDING", "অপেক্ষমান (Pending Dispatch)"),
        ("PROCESSING", "প্রক্রিয়াকরণাধীন (Processing)"),
        ("DISPATCHED", "প্রেরিত (Successfully Dispatched)"),
        ("FAILED", "ব্যর্থ (Failed)"),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event_type = models.CharField(max_length=120, db_index=True)
    payload = models.JSONField(default=dict)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="PENDING", db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)
    dispatched_at = models.DateTimeField(null=True, blank=True)
    next_retry_at = models.DateTimeField(null=True, blank=True, db_index=True)
    retry_count = models.IntegerField(default=0)
    error_log = models.TextField(blank=True, default="")

    class Meta:
        db_table = "transactional_outbox_events"
        ordering = ["created_at"]
        verbose_name = "আউটবক্স ট্রানজ্যাকশন ইভেন্ট (Transactional Outbox Event)"
        verbose_name_plural = "আউটবক্স ট্রানজ্যাকশন ইভেন্টস (Transactional Outbox Events)"

    def __str__(self):
        return f"OutboxEvent({self.event_type}, {self.status}, {self.id})"


class AuditLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    actor_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='audit_actions'
    )
    action = models.CharField(max_length=100)  # EBOOK_UPLOAD, DEVICE_RESET, REFUND_APPROVE, LOGIN, etc.
    resource_type = models.CharField(max_length=50)
    resource_id = models.CharField(max_length=100)
    ip_address = models.GenericIPAddressField()
    user_agent = models.TextField()
    payload = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'audit_logs'
        verbose_name = 'সিকিউরিটি ও অডিট লগ (Security & Audit Log)'
        verbose_name_plural = 'সিকিউরিটি ও অডিট লগসমূহ (Security & Audit Logs)'
        indexes = [
            models.Index(fields=['actor_user', '-created_at'], name='idx_audit_actor_created'),
            models.Index(fields=['resource_type', 'resource_id'], name='idx_audit_resource'),
        ]

    def __str__(self):
        return f"{self.action} on {self.resource_type}:{self.resource_id} by {self.actor_user_id or 'System'}"


class PlatformSetting(models.Model):
    id = models.CharField(max_length=100, primary_key=True)
    value = models.JSONField(default=dict)
    description = models.TextField(null=True, blank=True)
    is_public = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'platform_settings'
        verbose_name = 'প্ল্যাটফর্ম কনফিগারেশন সেটিং (Platform Setting)'
        verbose_name_plural = 'প্ল্যাটফর্ম কনফিগারেশন সেটিংস (Platform Settings)'

    def __str__(self):
        return f"Setting: {self.id}"


class StudentTestimonial(models.Model):
    """
    Student / Reader Testimonials displayed on the homepage and moderated by Admins.
    Supports both admin-curated testimonials and logged-in student submissions.
    """
    STATUS_CHOICES = (
        ("PENDING", "অপেক্ষমান (Pending)"),
        ("APPROVED", "অনুমোদিত (Approved)"),
        ("REJECTED", "প্রত্যাখ্যাত (Rejected)"),
    )
    AVATAR_COLOR_CHOICES = (
        ("emerald", "Emerald"),
        ("blue", "Blue"),
        ("purple", "Purple"),
        ("amber", "Amber"),
        ("rose", "Rose"),
        ("teal", "Teal"),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="testimonials",
    )
    student_name = models.CharField(max_length=120)
    student_name_en = models.CharField(max_length=120, blank=True, default="")
    role_label = models.CharField(max_length=160, blank=True, default="")
    role_label_en = models.CharField(max_length=160, blank=True, default="")
    quote = models.TextField()
    quote_en = models.TextField(blank=True, default="")
    rating = models.PositiveSmallIntegerField(default=5)
    avatar_color = models.CharField(max_length=20, choices=AVATAR_COLOR_CHOICES, default="emerald")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="PENDING", db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    is_featured = models.BooleanField(default=False)
    display_order = models.IntegerField(default=0, db_index=True)
    moderated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="moderated_testimonials",
    )
    moderated_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.CharField(max_length=255, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "student_testimonials"
        ordering = ["display_order", "-is_featured", "-created_at"]
        verbose_name = "শিক্ষার্থী প্রতিক্রিয়া (Student Testimonial)"
        verbose_name_plural = "শিক্ষার্থী প্রতিক্রিয়াসমূহ (Student Testimonials)"
        indexes = [
            models.Index(fields=["status", "is_active", "display_order"], name="idx_testimonial_pub"),
            models.Index(fields=["user", "-created_at"], name="idx_testimonial_user"),
        ]

    def __str__(self):
        return f"{self.student_name} ({self.rating}★, {self.status})"


class PushDeviceToken(models.Model):
    """
    Registered mobile/web push token bound to a specific UserDevice fingerprint.
    Automatically deactivated when the underlying device slot is swapped,
    disconnected, or logged out.
    """
    PLATFORM_CHOICES = (
        ("ANDROID", "Android (FCM)"),
        ("IOS", "iOS (APNs/FCM)"),
        ("WEB", "Web Push"),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="push_device_tokens",
    )
    device_fingerprint = models.CharField(max_length=64, db_index=True)
    device_name = models.CharField(max_length=128, blank=True, default="")
    platform = models.CharField(max_length=16, choices=PLATFORM_CHOICES, default="ANDROID")
    fcm_token = models.CharField(max_length=512, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    last_seen_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "push_device_tokens"
        constraints = [
            models.UniqueConstraint(
                fields=["user", "device_fingerprint"],
                name="uniq_push_token_user_device",
            ),
        ]
        indexes = [
            models.Index(fields=["user", "is_active"], name="idx_push_token_user_active"),
        ]

    def __str__(self):
        return f"PushToken({self.platform}, user={self.user_id}, active={self.is_active})"


class UserNotification(models.Model):
    """
    Persistent notification inbox entries created idempotently from TransactionalOutboxEvent
    dispatches (`ORDER_PURCHASE_COMPLETED`, `ORDER_REFUND_COMPLETED`, `USER_DEVICE_SWAPPED`).
    """
    CATEGORY_CHOICES = (
        ("ORDER", "Order"),
        ("REFUND", "Refund"),
        ("SECURITY", "Security"),
        ("ANNOUNCEMENT", "Announcement"),
        ("SYSTEM", "System"),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    category = models.CharField(max_length=32, choices=CATEGORY_CHOICES, default="SYSTEM", db_index=True)
    title = models.CharField(max_length=200)
    body = models.TextField(blank=True, default="")
    deep_link = models.CharField(max_length=300, blank=True, default="")
    outbox_event_id = models.UUIDField(null=True, blank=True, db_index=True)
    metadata = models.JSONField(default=dict, blank=True)
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "user_notifications"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "outbox_event_id"],
                condition=Q(outbox_event_id__isnull=False),
                name="uniq_user_outbox_notif",
            ),
        ]
        indexes = [
            models.Index(fields=["user", "is_read", "-created_at"], name="idx_user_notif_unread"),
        ]

    def __str__(self):
        return f"Notification({self.category}, user={self.user_id}, read={self.is_read})"


class AppRelease(models.Model):
    """
    Versioned direct-download application package metadata stored privately
    outside public web roots. A partial unique constraint enforces at most one
    active public release per platform.
    """
    PLATFORM_CHOICES = (
        ("ANDROID", "Android APK"),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    platform = models.CharField(max_length=16, choices=PLATFORM_CHOICES, default="ANDROID", db_index=True)
    version_name = models.CharField(max_length=32)
    version_code = models.PositiveIntegerField(default=1)
    storage_path = models.CharField(max_length=500)
    original_filename = models.CharField(max_length=255, blank=True, default="")
    file_size_bytes = models.BigIntegerField(default=0)
    sha256_checksum = models.CharField(max_length=64, db_index=True)
    mime_type = models.CharField(max_length=100, default="application/vnd.android.package-archive")
    min_android_version = models.CharField(max_length=32, default="Android 6.0+")
    release_notes = models.TextField(blank=True, default="")
    release_notes_en = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=False, db_index=True)
    is_archived = models.BooleanField(default=False, db_index=True)
    download_count = models.PositiveIntegerField(default=0)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_app_releases",
    )
    released_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "app_releases"
        ordering = ["-is_active", "-version_code", "-created_at"]
        verbose_name = "অ্যাপ রিলিজ (App Release)"
        verbose_name_plural = "অ্যাপ রিলিজসমূহ (App Releases)"
        constraints = [
            models.UniqueConstraint(
                fields=["platform"],
                condition=Q(is_active=True),
                name="uniq_active_app_release_per_platform",
            ),
        ]
        indexes = [
            models.Index(fields=["platform", "is_active", "-version_code"], name="idx_app_rel_active"),
        ]

    def __str__(self):
        state = "ACTIVE" if self.is_active else ("ARCHIVED" if self.is_archived else "INACTIVE")
        return f"AppRelease({self.platform} v{self.version_name} [{state}])"


class AppDownloadEvent(models.Model):
    """
    Privacy-minimal telemetry for direct APK downloads and iOS PWA install
    guidance interactions. Deliberately avoids storing user PII or raw IPs.
    """
    EVENT_TYPES = (
        ("APK_DOWNLOAD_STARTED", "APK Download Started"),
        ("APK_DOWNLOAD_ERROR", "APK Download Error"),
        ("PWA_GUIDE_VIEW", "PWA Guide View"),
        ("PWA_INSTALL_CLICK", "PWA Install Click"),
        ("PWA_STANDALONE_LAUNCH", "PWA Standalone Launch"),
    )
    PLATFORM_CHOICES = (
        ("ANDROID", "Android"),
        ("IOS", "iOS"),
        ("DESKTOP", "Desktop"),
        ("OTHER", "Other"),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    release = models.ForeignKey(
        AppRelease,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="download_events",
    )
    event_type = models.CharField(max_length=32, choices=EVENT_TYPES, db_index=True)
    platform = models.CharField(max_length=16, choices=PLATFORM_CHOICES, default="OTHER", db_index=True)
    device_category = models.CharField(max_length=32, blank=True, default="OTHER")
    browser_family = models.CharField(max_length=32, blank=True, default="other")
    version_name = models.CharField(max_length=32, blank=True, default="")
    status_code = models.PositiveSmallIntegerField(null=True, blank=True)
    error_code = models.CharField(max_length=64, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "app_download_events"
        ordering = ["-created_at"]
        verbose_name = "অ্যাপ ডাউনলোড ইভেন্ট (App Download Event)"
        verbose_name_plural = "অ্যাপ ডাউনলোড ইভেন্টস (App Download Events)"
        indexes = [
            models.Index(fields=["event_type", "-created_at"], name="idx_app_dl_event_type"),
            models.Index(fields=["release", "-created_at"], name="idx_app_dl_release"),
        ]

    def __str__(self):
        return f"AppDownloadEvent({self.event_type}, {self.platform}, v={self.version_name or '-'})"


class PWAConfiguration(models.Model):
    """
    Singleton configuration controlling iOS PWA guidance, Android APK distribution
    availability, upload limits, and bilingual installation instructions.
    """
    id = models.CharField(max_length=32, primary_key=True, default="default")
    enabled = models.BooleanField(default=True)
    apk_distribution_enabled = models.BooleanField(default=True)
    show_ios_guide = models.BooleanField(default=True)
    install_prompt_banner_enabled = models.BooleanField(default=False)
    app_name = models.CharField(max_length=120, default="পড়াশুনা.com")
    app_name_en = models.CharField(max_length=120, default="PORASUNA.com")
    short_name = models.CharField(max_length=60, default="পড়াশুনা.com")
    description = models.TextField(default="বাংলাদেশের সেরা ডিজিটাল ই-বুক মার্কেটপ্লেস ও স্মার্ট রিডার।")
    description_en = models.TextField(default="Bangladesh's premier digital e-book marketplace and protected reader.")
    theme_color = models.CharField(max_length=16, default="#075E59")
    background_color = models.CharField(max_length=16, default="#FFFFFF")
    display_mode = models.CharField(max_length=24, default="standalone")
    max_apk_upload_mb = models.PositiveIntegerField(default=200)
    android_install_notes = models.TextField(
        blank=True,
        default="APK ডাউনলোড শেষে ফাইলটি খুলুন। ব্রাউজার অনুমতি চাইলে 'Allow from this source' চালু করে Install ট্যাপ করুন।",
    )
    android_install_notes_en = models.TextField(
        blank=True,
        default="Open the downloaded APK file. If prompted by Android, enable 'Allow from this source' for your browser and tap Install.",
    )
    ios_install_notes = models.TextField(
        blank=True,
        default="iPhone বা iPad-এ Safari ব্রাউজার দিয়ে খুলে Share বাটনে ট্যাপ করুন এবং 'Add to Home Screen' বেছে নিন।",
    )
    ios_install_notes_en = models.TextField(
        blank=True,
        default="Open Porasuna in Safari on iPhone or iPad, tap the Share icon, then choose 'Add to Home Screen'.",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_pwa_configs",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "pwa_configurations"
        verbose_name = "PWA কনফিগারেশন (PWA Configuration)"
        verbose_name_plural = "PWA কনফিগারেশন (PWA Configurations)"

    def __str__(self):
        return f"PWAConfiguration(enabled={self.enabled}, apk={self.apk_distribution_enabled})"


__all__ = [
    "TransactionalOutboxEvent",
    "AuditLog",
    "PlatformSetting",
    "StudentTestimonial",
    "PushDeviceToken",
    "UserNotification",
    "AppRelease",
    "AppDownloadEvent",
    "PWAConfiguration",
]

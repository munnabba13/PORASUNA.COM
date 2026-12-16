# -*- coding: utf-8 -*-
"""
apps/core_platform/models.py
Domain 5: Core Platform, Transactional Outbox, Audit Logs & Platform Settings.
Reconciled with PRD v2.0.0, Database Specification v2.0.0, and Architecture v4.0.0 (24-table schema).
"""

import uuid
from typing import Any, Dict
from django.db import models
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


__all__ = ["TransactionalOutboxEvent", "AuditLog", "PlatformSetting", "StudentTestimonial"]

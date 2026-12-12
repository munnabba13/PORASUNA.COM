# -*- coding: utf-8 -*-
"""
apps/marketing/models.py
Domain 4: Marketing Campaigns, UTM Attribution, Ad Spend, Meta CAPI & GA4 Server Events.
Reconciled with PRD v2.0.0, Database Specification v2.0.0, and Architecture v4.0.0 (24-table schema).
"""

import uuid
from django.db import models
from django.conf import settings


class MarketingCampaign(models.Model):
    PLATFORMS = [
        ('facebook', 'Facebook / Meta Ads'),
        ('google', 'Google Ads'),
        ('direct', 'Direct / Organic'),
        ('other', 'Other Campaign'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    utm_source = models.CharField(max_length=50)
    utm_medium = models.CharField(max_length=50)
    utm_campaign = models.CharField(max_length=100)
    utm_content = models.CharField(max_length=100, null=True, blank=True)
    platform = models.CharField(max_length=30, choices=PLATFORMS, default='facebook')
    daily_ad_spend = models.DecimalField(max_digits=14, decimal_places=2, default=0.00)
    recorded_date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'marketing_campaigns'
        verbose_name = 'মার্কেটিং ক্যাম্পেইন ও ব্যয় (Marketing Campaign)'
        verbose_name_plural = 'মার্কেটিং ক্যাম্পেইন ও ব্যয়সমূহ (Marketing Campaigns)'
        indexes = [
            models.Index(fields=['utm_source', 'utm_campaign', 'recorded_date'], name='idx_mkt_camp_src_date'),
        ]

    def __str__(self):
        return f"{self.platform} | {self.utm_campaign} ({self.recorded_date}): BDT {self.daily_ad_spend}"


class MarketingEvent(models.Model):
    PLATFORM_CHOICES = [
        ('meta_capi', 'Meta Conversions API (CAPI)'),
        ('ga4', 'Google Analytics 4 Measurement Protocol'),
    ]

    STATUS_CHOICES = [
        ('PENDING', 'পেন্ডিং (Pending)'),
        ('SENT', 'সফলভাবে প্রেরিত (Sent)'),
        ('FAILED', 'ব্যর্থ (Failed)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event_id = models.CharField(max_length=100, unique=True)  # Deduplication ID (str(order.uuid))
    event_name = models.CharField(max_length=50)  # Purchase, AddToCart, ViewContent, InitiateCheckout
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='marketing_events'
    )
    order = models.ForeignKey(
        'commerce.Order',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='marketing_events'
    )
    platform = models.CharField(max_length=30, choices=PLATFORM_CHOICES, default='meta_capi')
    utm_source = models.CharField(max_length=50, null=True, blank=True)
    utm_campaign = models.CharField(max_length=100, null=True, blank=True)
    event_data = models.JSONField(default=dict)
    is_server_verified = models.BooleanField(default=True)
    capi_status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    dispatched_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'marketing_events'
        verbose_name = 'মার্কেটিং অ্যাট্রিবিউশন ইভেন্ট (Marketing Event)'
        verbose_name_plural = 'মার্কেটিং অ্যাট্রিবিউশন ইভেন্টসমূহ (Marketing Events)'
        indexes = [
            models.Index(fields=['event_name', 'capi_status'], name='idx_mkt_evt_name_status'),
            models.Index(fields=['order', 'event_name'], name='idx_mkt_evt_ord_name'),
        ]

    def __str__(self):
        return f"{self.event_name} ({self.platform}) - EventID: {self.event_id} [{self.capi_status}]"

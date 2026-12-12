# -*- coding: utf-8 -*-
from django.contrib import admin
from .models import MarketingCampaign, MarketingEvent


@admin.register(MarketingCampaign)
class MarketingCampaignAdmin(admin.ModelAdmin):
    list_display = ('utm_campaign', 'platform', 'utm_source', 'utm_medium', 'daily_ad_spend', 'recorded_date', 'created_at')
    list_filter = ('platform', 'recorded_date', 'created_at')
    search_fields = ('utm_campaign', 'utm_source', 'utm_medium', 'utm_content')
    date_hierarchy = 'recorded_date'
    ordering = ('-recorded_date',)
    readonly_fields = ('id', 'created_at')


@admin.register(MarketingEvent)
class MarketingEventAdmin(admin.ModelAdmin):
    list_display = ('event_name', 'platform', 'event_id', 'order', 'user', 'is_server_verified', 'capi_status', 'dispatched_at', 'created_at')
    list_filter = ('capi_status', 'platform', 'event_name', 'is_server_verified', 'created_at')
    search_fields = ('event_id', 'order__order_number', 'user__email', 'user__phone', 'utm_campaign', 'utm_source')
    readonly_fields = ('id', 'created_at', 'dispatched_at')
    date_hierarchy = 'created_at'
    ordering = ('-created_at',)

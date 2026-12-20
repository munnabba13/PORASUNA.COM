# -*- coding: utf-8 -*-
from django.contrib import admin
from .models import (
    AuditLog,
    PlatformSetting,
    TransactionalOutboxEvent,
    StudentTestimonial,
    AppRelease,
    AppDownloadEvent,
    PWAConfiguration,
)


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ('action', 'actor_user', 'resource_type', 'resource_id', 'ip_address', 'created_at')
    list_filter = ('action', 'resource_type', 'created_at')
    search_fields = ('action', 'resource_type', 'resource_id', 'actor_user__email', 'actor_user__phone', 'ip_address')
    readonly_fields = ('id', 'actor_user', 'action', 'resource_type', 'resource_id', 'ip_address', 'user_agent', 'payload', 'created_at')
    date_hierarchy = 'created_at'
    ordering = ('-created_at',)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(PlatformSetting)
class PlatformSettingAdmin(admin.ModelAdmin):
    list_display = ('id', 'is_public', 'description', 'updated_at')
    list_filter = ('is_public', 'updated_at')
    search_fields = ('id', 'description')
    readonly_fields = ('updated_at',)


@admin.register(TransactionalOutboxEvent)
class TransactionalOutboxEventAdmin(admin.ModelAdmin):
    list_display = ('event_type', 'status', 'retry_count', 'dispatched_at', 'created_at')
    list_filter = ('status', 'event_type', 'created_at')
    search_fields = ('event_type', 'id', 'error_log')
    readonly_fields = ('id', 'created_at', 'dispatched_at')
    date_hierarchy = 'created_at'
    ordering = ('-created_at',)


@admin.register(StudentTestimonial)
class StudentTestimonialAdmin(admin.ModelAdmin):
    list_display = ('student_name', 'rating', 'status', 'is_active', 'is_featured', 'display_order', 'created_at')
    list_filter = ('status', 'is_active', 'is_featured', 'rating', 'created_at')
    search_fields = ('student_name', 'student_name_en', 'role_label', 'quote', 'user__email', 'user__phone')
    readonly_fields = ('id', 'created_at', 'updated_at', 'moderated_at')
    ordering = ('display_order', '-is_featured', '-created_at')


@admin.register(AppRelease)
class AppReleaseAdmin(admin.ModelAdmin):
    list_display = ('platform', 'version_name', 'version_code', 'is_active', 'is_archived', 'download_count', 'released_at')
    list_filter = ('platform', 'is_active', 'is_archived')
    search_fields = ('version_name', 'original_filename', 'sha256_checksum')
    readonly_fields = ('id', 'storage_path', 'sha256_checksum', 'file_size_bytes', 'download_count', 'created_at', 'updated_at')


@admin.register(AppDownloadEvent)
class AppDownloadEventAdmin(admin.ModelAdmin):
    list_display = ('event_type', 'platform', 'device_category', 'browser_family', 'version_name', 'status_code', 'created_at')
    list_filter = ('event_type', 'platform', 'device_category')
    readonly_fields = ('id', 'created_at')
    ordering = ('-created_at',)


@admin.register(PWAConfiguration)
class PWAConfigurationAdmin(admin.ModelAdmin):
    list_display = ('id', 'enabled', 'apk_distribution_enabled', 'show_ios_guide', 'max_apk_upload_mb', 'updated_at')
    readonly_fields = ('updated_at',)

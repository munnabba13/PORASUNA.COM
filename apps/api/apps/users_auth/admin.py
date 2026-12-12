# -*- coding: utf-8 -*-
from django.contrib import admin
from .models import (
    User, Role, UserRole, UserDevice, UserSession,
    StaffProfile, SupportDeviceResetAudit, OTPVerification, GlobalAuthSetting
)


class UserRoleInline(admin.TabularInline):
    model = UserRole
    fk_name = 'user'
    extra = 1
    fields = ('role', 'assigned_by', 'assigned_at')
    readonly_fields = ('assigned_at',)


class UserDeviceInline(admin.TabularInline):
    model = UserDevice
    extra = 0
    fields = ('slot_number', 'device_name', 'device_type', 'is_active', 'ip_address', 'last_active_at')
    readonly_fields = ('last_active_at',)


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ('email', 'phone', 'first_name', 'last_name', 'is_active', 'is_staff', 'is_superuser', 'created_at')
    list_filter = ('is_active', 'is_staff', 'is_superuser', 'email_verified', 'phone_verified', 'created_at')
    search_fields = ('email', 'phone', 'first_name', 'last_name')
    ordering = ('-created_at',)
    readonly_fields = ('id', 'created_at', 'updated_at', 'last_login')
    inlines = [UserRoleInline, UserDeviceInline]
    date_hierarchy = 'created_at'


@admin.register(Role)
class RoleAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'is_system_role', 'created_at')
    list_filter = ('is_system_role', 'created_at')
    search_fields = ('id', 'name', 'description')
    readonly_fields = ('created_at',)


@admin.register(UserRole)
class UserRoleAdmin(admin.ModelAdmin):
    list_display = ('user', 'role', 'assigned_by', 'assigned_at')
    list_filter = ('role', 'assigned_at')
    search_fields = ('user__email', 'user__phone', 'role__name')
    readonly_fields = ('assigned_at',)
    date_hierarchy = 'assigned_at'


@admin.register(UserDevice)
class UserDeviceAdmin(admin.ModelAdmin):
    list_display = ('user', 'device_name', 'device_type', 'slot_number', 'is_active', 'ip_address', 'last_active_at')
    list_filter = ('is_active', 'slot_number', 'device_type')
    search_fields = ('user__email', 'user__phone', 'device_name', 'device_fingerprint', 'ip_address')
    readonly_fields = ('id', 'registered_at', 'last_active_at')
    date_hierarchy = 'last_active_at'


@admin.register(UserSession)
class UserSessionAdmin(admin.ModelAdmin):
    list_display = ('user', 'device', 'ip_address', 'is_revoked', 'expires_at', 'created_at')
    list_filter = ('is_revoked', 'created_at', 'expires_at')
    search_fields = ('user__email', 'user__phone', 'ip_address', 'refresh_token_hash')
    readonly_fields = ('id', 'created_at')
    date_hierarchy = 'created_at'


@admin.register(StaffProfile)
class StaffProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'employee_code', 'department', 'designation', 'created_at')
    search_fields = (
        'user__email', 'user__phone', 'user__first_name', 'user__last_name',
        'employee_code', 'department', 'designation',
    )
    list_filter = ('department', 'user__is_active', 'user__is_staff', 'user__is_superuser', 'created_at')
    readonly_fields = ('id', 'created_at')
    date_hierarchy = 'created_at'


@admin.register(SupportDeviceResetAudit)
class SupportDeviceResetAuditAdmin(admin.ModelAdmin):
    list_display = ('user', 'agent', 'reason', 'ip_address', 'otp_verified_at', 'created_at')
    list_filter = ('created_at', 'otp_verified_at')
    search_fields = (
        'user__email', 'user__phone', 'user__first_name', 'user__last_name',
        'agent__email', 'agent__phone', 'agent__first_name', 'agent__last_name',
        'reason', 'ip_address', 'user_agent',
    )
    readonly_fields = ('id', 'created_at')
    date_hierarchy = 'created_at'


@admin.register(OTPVerification)
class OTPVerificationAdmin(admin.ModelAdmin):
    list_display = ('phone', 'email', 'otp_purpose', 'attempts_count', 'is_consumed', 'expires_at', 'created_at')
    list_filter = ('otp_purpose', 'is_consumed', 'created_at')
    search_fields = ('phone', 'email')
    readonly_fields = ('id', 'created_at')
    date_hierarchy = 'created_at'


@admin.register(GlobalAuthSetting)
class GlobalAuthSettingAdmin(admin.ModelAdmin):
    list_display = ('key', 'value', 'description', 'updated_at')
    search_fields = ('key', 'description')
    readonly_fields = ('updated_at',)

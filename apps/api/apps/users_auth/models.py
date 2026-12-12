# -*- coding: utf-8 -*-
"""
apps/users_auth/models.py
Domain 1: Users, Roles, Hardware Devices & Sessions.
Reconciled with PRD v2.0.0, Database Specification v2.0.0, and Architecture v4.0.0 (24-table schema).
"""

import uuid
from django.db import models
from django.db.models.functions import Lower
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin, BaseUserManager


class Role(models.Model):
    id = models.CharField(max_length=30, primary_key=True)
    name = models.CharField(max_length=100)
    description = models.TextField(null=True, blank=True)
    is_system_role = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'roles'
        verbose_name = 'সিস্টেম ভূমিকা (Role)'
        verbose_name_plural = 'সিস্টেম ভূমিকাসমূহ (Roles)'

    def __str__(self):
        return f"{self.name} ({self.id})"


class UserManager(BaseUserManager):
    @classmethod
    def normalize_email(cls, email):
        if not email:
            return email
        return str(email).strip().lower()

    def create_user(self, email=None, phone=None, password=None, **extra_fields):
        if not email and not phone:
            raise ValueError('Either email or phone is required for registration.')
        if email:
            email = self.normalize_email(email)
        user = self.model(email=email, phone=phone, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email=None, phone=None, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('is_active', True)
        return self.create_user(email=email, phone=phone, password=password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    legacy_id = models.BigIntegerField(unique=True, null=True, blank=True)
    email = models.EmailField(unique=True, null=True, blank=True)
    phone = models.CharField(max_length=20, unique=True, null=True, blank=True)
    password = models.CharField(max_length=255, db_column='password_hash')
    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100, null=True, blank=True)
    avatar_url = models.TextField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    email_verified = models.BooleanField(default=False)
    phone_verified = models.BooleanField(default=False)
    curriculum_type = models.CharField(max_length=30, blank=True, default="")
    grade_level = models.CharField(max_length=30, blank=True, default="")
    totp_secret = models.CharField(max_length=64, blank=True, default="")
    totp_enabled = models.BooleanField(default=False)
    token_version = models.PositiveIntegerField(default=0)
    last_login = models.DateTimeField(null=True, blank=True, db_column='last_login_at')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    groups = models.ManyToManyField(
        'auth.Group',
        related_name='porasuna_users',
        blank=True
    )
    user_permissions = models.ManyToManyField(
        'auth.Permission',
        related_name='porasuna_users_permissions',
        blank=True
    )

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = []

    class Meta:
        db_table = 'users'
        verbose_name = 'ব্যবহারকারী (User)'
        verbose_name_plural = 'ব্যবহারকারীগণ (Users)'
        indexes = [
            models.Index(fields=['email'], name='idx_users_email'),
            models.Index(fields=['phone'], name='idx_users_phone'),
            models.Index(fields=['-created_at'], name='idx_users_created_at'),
        ]
        constraints = [
            models.UniqueConstraint(
                Lower('email'),
                condition=models.Q(email__isnull=False),
                name='uniq_users_email_lower',
            ),
        ]

    def __str__(self):
        return f"{self.first_name} ({self.email or self.phone})"

    def get_full_name(self):
        full = f"{self.first_name or ''} {self.last_name or ''}".strip()
        return full if full else (self.email.split('@')[0] if self.email else "User")

    def get_short_name(self):
        return self.first_name or (self.email.split('@')[0] if self.email else "User")


class UserRole(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='user_roles')
    role = models.ForeignKey(Role, on_delete=models.RESTRICT, related_name='role_assignments')
    assigned_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='roles_assigned')
    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'user_roles'
        unique_together = ('user', 'role')
        verbose_name = 'ইউজার রোল বরাদ্দ (User Role)'
        verbose_name_plural = 'ইউজার রোল বরাদ্দসমূহ (User Roles)'

    def __str__(self):
        return f"{self.user} -> {self.role.name}"


class UserDevice(models.Model):
    DEVICE_TYPES = [
        ('WEB', 'ওয়েব ব্রাউজার (Web Browser)'),
        ('ANDROID', 'অ্যান্ড্রয়েড অ্যাপ (Android App)'),
        ('IOS', 'আইওএস অ্যাপ (iOS App)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='devices')
    device_fingerprint = models.CharField(max_length=64)
    device_name = models.CharField(max_length=128)
    device_type = models.CharField(max_length=30, choices=DEVICE_TYPES, default='WEB')
    user_agent = models.TextField()
    ip_address = models.GenericIPAddressField()
    slot_number = models.SmallIntegerField(default=1)
    is_active = models.BooleanField(default=True)
    registered_at = models.DateTimeField(auto_now_add=True)
    last_active_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'user_devices'
        unique_together = [('user', 'device_fingerprint')]
        verbose_name = 'নিবন্ধিত ডিভাইস (User Device)'
        verbose_name_plural = 'নিবন্ধিত ডিভাইসসমূহ (User Devices)'
        indexes = [
            models.Index(fields=['user', 'is_active'], name='idx_user_devices_active'),
        ]

    def __str__(self):
        return f"{self.device_name} (Slot {self.slot_number}) - {self.user.email or self.user.phone}"


class UserSession(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='sessions')
    device = models.ForeignKey(UserDevice, on_delete=models.CASCADE, null=True, blank=True, related_name='sessions')
    refresh_token_hash = models.CharField(max_length=64, unique=True)
    ip_address = models.GenericIPAddressField()
    expires_at = models.DateTimeField()
    is_revoked = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'user_sessions'
        verbose_name = 'ইউজার সেশন (User Session)'
        verbose_name_plural = 'ইউজার সেশনসমূহ (User Sessions)'
        indexes = [
            models.Index(fields=['user', 'is_revoked', 'expires_at'], name='idx_sess_user_active'),
            models.Index(fields=['is_revoked', 'expires_at'], name='idx_sess_active_exp'),
        ]

    def __str__(self):
        return f"Session {self.id} for {self.user.email or self.user.phone} ({'Revoked' if self.is_revoked else 'Active'})"


class GlobalAuthSetting(models.Model):
    key = models.CharField(max_length=100, unique=True, primary_key=True)
    value = models.JSONField(default=dict)
    description = models.CharField(max_length=255, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'auth_system_settings'
        verbose_name = 'সিস্টেম সিকিউরিটি সেটিংস'
        verbose_name_plural = 'সিস্টেম সিকিউরিটি সেটিংসসমূহ'

    def __str__(self):
        return f"{self.key}: {self.value}"

    @classmethod
    def get_setting(cls, key: str, default=None):
        setting = cls.objects.filter(key=key).first()
        if setting and setting.value is not None:
            return setting.value
        return default

    @classmethod
    def set_setting(cls, key: str, value, description: str = ""):
        obj, _ = cls.objects.update_or_create(
            key=key,
            defaults={"value": value, "description": description}
        )
        return obj

    @classmethod
    def is_otp_enabled(cls) -> bool:
        val = cls.get_setting("otp_enabled", True)
        if isinstance(val, dict):
            return bool(val.get("enabled", True))
        return bool(val)

    @classmethod
    def is_email_otp_enabled(cls) -> bool:
        val = cls.get_setting("email_otp_enabled", True)
        if isinstance(val, dict):
            return bool(val.get("enabled", True))
        return bool(val)

    @classmethod
    def is_mobile_otp_enabled(cls) -> bool:
        val = cls.get_setting("mobile_otp_enabled", False)
        if isinstance(val, dict):
            return bool(val.get("enabled", False))
        return bool(val)

    @classmethod
    def is_otp_test_mode_enabled(cls) -> bool:
        val = cls.get_setting("otp_test_mode_enabled", False)
        if isinstance(val, dict):
            return bool(val.get("enabled", False))
        return bool(val)

    @classmethod
    def is_google_login_enabled(cls) -> bool:
        val = cls.get_setting("google_login_enabled", True)
        if isinstance(val, dict):
            return bool(val.get("enabled", True))
        return bool(val)

    @classmethod
    def is_facebook_login_enabled(cls) -> bool:
        val = cls.get_setting("facebook_login_enabled", True)
        if isinstance(val, dict):
            return bool(val.get("enabled", True))
        return bool(val)

    @classmethod
    def get_otp_smtp_config(cls) -> dict:
        raw = cls.get_setting("otp_smtp_config", {})
        return raw if isinstance(raw, dict) else {}

    @classmethod
    def get_otp_policy(cls) -> dict:
        raw = cls.get_setting("otp_policy", {})
        cfg = raw if isinstance(raw, dict) else {}
        def _clamp_int(val, default, lo, hi):
            try:
                return max(lo, min(hi, int(val)))
            except (TypeError, ValueError):
                return default
        return {
            "otp_enabled": cls.is_otp_enabled(),
            "email_otp_enabled": cls.is_email_otp_enabled(),
            "mobile_otp_enabled": cls.is_mobile_otp_enabled(),
            "otp_test_mode_enabled": cls.is_otp_test_mode_enabled(),
            "expiry_seconds": _clamp_int(cfg.get("expiry_seconds"), 180, 60, 900),
            "max_attempts": _clamp_int(cfg.get("max_attempts"), 3, 1, 10),
            "rate_limit_max": _clamp_int(cfg.get("rate_limit_max"), 3, 1, 20),
            "rate_limit_window_minutes": _clamp_int(cfg.get("rate_limit_window_minutes"), 15, 1, 120),
        }

    @classmethod
    def get_device_reset_policy(cls) -> dict:
        raw = cls.get_setting("device_reset_policy", {})
        cfg = raw if isinstance(raw, dict) else {}
        def _clamp_int(val, default, lo, hi):
            try:
                return max(lo, min(hi, int(val)))
            except (TypeError, ValueError):
                return default
        def _to_bool(val, default):
            if isinstance(val, bool):
                return val
            if isinstance(val, str):
                return val.strip().lower() in ("1", "true", "yes")
            if isinstance(val, (int, float)):
                return bool(val)
            return default
        return {
            "allow_staff_reset": _to_bool(cfg.get("allow_staff_reset"), True),
            "require_otp_verification": _to_bool(cfg.get("require_otp_verification"), False),
            "monthly_abuse_threshold": _clamp_int(cfg.get("monthly_abuse_threshold"), 3, 2, 20),
            "monthly_swap_limit": _clamp_int(cfg.get("monthly_swap_limit"), 2, 1, 20),
            "require_reason_min_length": _clamp_int(cfg.get("require_reason_min_length"), 5, 3, 100),
            "max_devices_per_user": _clamp_int(cfg.get("max_devices_per_user"), 2, 1, 5),
        }


class OTPVerification(models.Model):
    PURPOSE_CHOICES = [
        ('LOGIN', 'লগইন (Login)'),
        ('REGISTRATION', 'নিবন্ধন (Registration)'),
        ('PASSWORD_RESET', 'পাসওয়ার্ড রিসেট (Password Reset)'),
        ('DEVICE_SWAP', 'ডিভাইস সোয়াপ (Device Swap Challenge)'),
    ]
    CHANNEL_CHOICES = [
        ('EMAIL', 'ইমেইল (Email)'),
        ('SMS', 'মোবাইল এসএমএস (SMS)'),
        ('BOTH', 'উভয় (Both)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    phone = models.CharField(max_length=20, null=True, blank=True)
    email = models.EmailField(null=True, blank=True)
    channel = models.CharField(max_length=20, choices=CHANNEL_CHOICES, default='EMAIL')
    raw_code = models.CharField(max_length=10, null=True, blank=True, help_text="অ্যাডমিন ও সাপোর্ট ওভারসাইটের জন্য ওটিপি কোড")
    otp_code_hash = models.CharField(max_length=64)
    otp_purpose = models.CharField(max_length=30, choices=PURPOSE_CHOICES, default='LOGIN')
    attempts_count = models.SmallIntegerField(default=0)
    expires_at = models.DateTimeField()
    is_consumed = models.BooleanField(default=False)
    used_for_login_at = models.DateTimeField(null=True, blank=True)
    ip_address = models.GenericIPAddressField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'otp_verifications'
        verbose_name = 'ওটিপি ভেরিফিকেশন (OTP Verification)'
        verbose_name_plural = 'ওটিপি ভেরিফিকেশন চ্যালেঞ্জসমূহ (OTP Verifications)'
        indexes = [
            models.Index(fields=['email', 'otp_purpose', 'is_consumed', '-created_at'], name='idx_otp_email_purpose'),
            models.Index(fields=['phone', 'otp_purpose', 'is_consumed', '-created_at'], name='idx_otp_phone_purpose'),
            models.Index(fields=['is_consumed', 'expires_at'], name='idx_otp_active_exp'),
        ]

    def __str__(self):
        return f"OTP ({self.otp_purpose}) for {self.phone or self.email} [{('Consumed' if self.is_consumed else 'Pending')}]"


class StaffProfile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.RESTRICT, related_name='staff_profile')
    employee_code = models.CharField(max_length=50, unique=True)
    department = models.CharField(max_length=100)
    designation = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'staff_profiles'
        verbose_name = 'স্টাফ প্রোফাইল (Staff Profile)'
        verbose_name_plural = 'স্টাফ প্রোফাইলসমূহ (Staff Profiles)'

    def __str__(self):
        return f"{self.user.first_name} - {self.designation} ({self.employee_code})"


class SupportDeviceResetAudit(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.RESTRICT, related_name='device_resets_received')
    agent = models.ForeignKey(User, on_delete=models.RESTRICT, related_name='device_resets_performed')
    otp_verified_at = models.DateTimeField(null=True, blank=True)
    reason = models.TextField()
    ip_address = models.GenericIPAddressField()
    user_agent = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'support_device_reset_audits'
        verbose_name = 'ডিভাইস রিসেট সাপোর্ট অডিট (Support Device Reset Audit)'
        verbose_name_plural = 'ডিভাইস রিসেট সাপোর্ট অডিটসমূহ (Support Device Reset Audits)'
        indexes = [
            models.Index(fields=['user'], name='idx_dev_rst_aud_usr'),
            models.Index(fields=['agent'], name='idx_dev_rst_aud_agt'),
            models.Index(fields=['-created_at'], name='idx_dev_rst_aud_crt'),
        ]

    def __str__(self):
        return f"Device Reset for {self.user} by {self.agent} at {self.created_at}"

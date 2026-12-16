# -*- coding: utf-8 -*-
"""
apps/commerce/models.py
Domain 3: Digital E-Book Commerce, Orders, bKash Payments, Invoices, Refunds & Coupons.
Reconciled with PRD v2.0.0, Database Specification v2.0.0, and Architecture v4.0.0 (24-table schema).
"""

import uuid
from decimal import Decimal
from django.db import models
from django.conf import settings


class Order(models.Model):
    ORDER_STATUS_CHOICES = [
        ('PENDING', 'পেন্ডিং (Pending)'),
        ('PROCESSING', 'প্রক্রিয়াকরণাধীন (Processing)'),
        ('COMPLETED', 'সম্পন্ন (Completed)'),
        ('FAILED', 'ব্যর্থ (Failed)'),
        ('CANCELLED', 'বাতিল (Cancelled)'),
        ('REFUNDED', 'রিফান্ডকৃত (Refunded)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order_number = models.CharField(max_length=32, unique=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='orders')
    order_status = models.CharField(max_length=30, choices=ORDER_STATUS_CHOICES, default='PENDING')
    subtotal_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0.00)
    discount_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0.00)
    payable_amount = models.DecimalField(max_digits=14, decimal_places=2)
    currency = models.CharField(max_length=3, default='BDT')
    base_currency = models.CharField(max_length=3, default='BDT')
    fx_rate_snapshot = models.DecimalField(max_digits=14, decimal_places=6, default=Decimal('1.000000'))
    base_payable_amount = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    utm_source = models.CharField(max_length=100, null=True, blank=True)
    utm_campaign = models.CharField(max_length=150, null=True, blank=True)
    combo = models.ForeignKey('ebooks.EBookCombo', null=True, blank=True, on_delete=models.SET_NULL, related_name='orders', verbose_name='কম্বো অফার রেফারেন্স (Combo Reference)')
    combo_title = models.CharField(max_length=255, null=True, blank=True, verbose_name='কম্বো নাম (Combo Title)')
    coupon = models.ForeignKey(
        'commerce.Coupon',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='orders',
        verbose_name='ব্যবহৃত কুপন (Applied Coupon)',
    )
    coupon_reservation_id = models.UUIDField(null=True, blank=True)
    referral_partner = models.ForeignKey(
        'commerce.ReferralPartner',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='attributed_orders',
        verbose_name='রেফারেল পার্টনার (Referral Partner)'
    )
    ATTRIBUTION_SOURCE_CHOICES = [
        ('NONE', 'কোনোটি নয় (None)'),
        ('COUPON', 'কুপন কোড (Coupon Code)'),
        ('REFERRAL_LINK', 'রেফারেল লিংক (Referral Link)'),
        ('USER_ATTRIBUTION', 'ইউজার সাইন-আপ অ্যাট্রিবিউশন (User Attribution)'),
    ]
    attribution_source = models.CharField(
        max_length=30,
        choices=ATTRIBUTION_SOURCE_CHOICES,
        default='NONE',
        verbose_name='অ্যাট্রিবিউশন উৎস (Attribution Source)'
    )
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'orders'
        verbose_name = 'গ্রাহক অর্ডার (Customer Order)'
        verbose_name_plural = 'গ্রাহক অর্ডারসমূহ (Customer Orders)'
        indexes = [
            models.Index(fields=['user', 'order_status'], name='idx_orders_user_status'),
            models.Index(fields=['order_status', '-created_at'], name='idx_orders_status_created'),
        ]

    def __str__(self):
        return f"Order {self.order_number} ({self.order_status}) - BDT {self.payable_amount}"


class OrderItem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items')
    ebook = models.ForeignKey('ebooks.EBook', on_delete=models.RESTRICT, related_name='order_items')
    unit_price = models.DecimalField(max_digits=14, decimal_places=2)
    final_price = models.DecimalField(max_digits=14, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'order_items'
        unique_together = ('order', 'ebook')
        verbose_name = 'অর্ডার আইটেম (Order Item)'
        verbose_name_plural = 'অর্ডার আইটেমসমূহ (Order Items)'

    def __str__(self):
        return f"{self.ebook.title} in {self.order.order_number}"


class PaymentReceivingAccount(models.Model):
    """
    Historical & active Personal bKash / Personal Nagad receiving account numbers.
    Guarantees every change creates/updates durable account history with zero loss of prior records.
    """
    METHOD_CHOICES = [
        ('BKASH', 'বিকাশ (Personal bKash)'),
        ('NAGAD', 'নগদ (Personal Nagad)'),
    ]
    ACCOUNT_TYPE_CHOICES = [
        ('personal', 'পার্সোনাল (Personal)'),
        ('merchant', 'মার্চেন্ট (Merchant)'),
        ('agent', 'এজেন্ট (Agent)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    method = models.CharField(max_length=20, choices=METHOD_CHOICES, db_index=True)
    account_number = models.CharField(max_length=20, db_index=True)
    account_type = models.CharField(max_length=20, choices=ACCOUNT_TYPE_CHOICES, default='personal')
    label = models.CharField(max_length=120, blank=True, default='')
    is_active = models.BooleanField(default=True, db_index=True)
    activated_at = models.DateTimeField(null=True, blank=True)
    deactivated_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_receiving_accounts',
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='updated_receiving_accounts',
    )
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'payment_receiving_accounts'
        verbose_name = 'পেমেন্ট রিসিভিং অ্যাকাউন্ট (Payment Receiving Account)'
        verbose_name_plural = 'পেমেন্ট রিসিভিং অ্যাকাউন্টসমূহ (Payment Receiving Accounts)'
        indexes = [
            models.Index(fields=['method', 'is_active'], name='idx_recv_acc_method_active'),
            models.Index(fields=['method', 'account_type', 'is_active'], name='idx_recv_method_type_active'),
            models.Index(fields=['method', '-activated_at'], name='idx_recv_acc_method_act_dt'),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=['method', 'account_type', 'account_number'],
                name='uniq_recv_acc_method_type_num',
            ),
            models.UniqueConstraint(
                fields=['method', 'account_type'],
                condition=models.Q(is_active=True),
                name='uniq_active_recv_acc_method_type',
            ),
        ]

    def __str__(self):
        status_txt = "Active" if self.is_active else "Historical"
        return f"{self.method} {self.account_number} ({self.account_type}, {status_txt})"


class PaymentReceivingAccountPeriod(models.Model):
    """
    Usage window ledger for PaymentReceivingAccount.
    Preserves distinct historical periods whenever an account number is deactivated or later reactivated.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    account = models.ForeignKey(
        PaymentReceivingAccount,
        on_delete=models.CASCADE,
        related_name='periods',
    )
    activated_at = models.DateTimeField()
    deactivated_at = models.DateTimeField(null=True, blank=True)
    activated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='activated_receiving_periods',
    )
    deactivated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='deactivated_receiving_periods',
    )
    reason = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'payment_receiving_account_periods'
        ordering = ['-activated_at']
        verbose_name = 'রিসিভিং অ্যাকাউন্ট ব্যবহারের সময়কাল (Account Period)'
        verbose_name_plural = 'রিসিভিং অ্যাকাউন্ট ব্যবহারের সময়কালসমূহ (Account Periods)'
        indexes = [
            models.Index(fields=['account', '-activated_at'], name='idx_recv_per_acc_act'),
        ]

    def __str__(self):
        end_str = self.deactivated_at.isoformat() if self.deactivated_at else "Active"
        return f"{self.account.method}:{self.account.account_number} [{self.activated_at.isoformat()} -> {end_str}]"


class PaymentQRCode(models.Model):
    """
    Backend-controlled Payment QR Code poster for Personal & Merchant bKash / Nagad.
    Maintains strict per-channel isolation, active/enabled state, receiving-account snapshot linkage,
    and historical replacement records without exposing internal filesystem paths.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    method = models.CharField(
        max_length=20,
        choices=PaymentReceivingAccount.METHOD_CHOICES,
        db_index=True,
    )
    account_type = models.CharField(
        max_length=20,
        choices=PaymentReceivingAccount.ACCOUNT_TYPE_CHOICES,
        default='personal',
        db_index=True,
    )
    gateway_key = models.CharField(max_length=30, db_index=True)
    receiving_account = models.ForeignKey(
        PaymentReceivingAccount,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='qr_codes',
    )
    receiving_account_number_snapshot = models.CharField(max_length=20, blank=True, default='')
    title = models.CharField(max_length=120, blank=True, default='')
    storage_key = models.CharField(max_length=255, blank=True, default='')
    original_filename = models.CharField(max_length=255, blank=True, default='')
    mime_type = models.CharField(max_length=50, default='image/png')
    file_size_bytes = models.PositiveIntegerField(default=0)
    width = models.PositiveIntegerField(default=0)
    height = models.PositiveIntegerField(default=0)
    sha256_hash = models.CharField(max_length=64, blank=True, default='', db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    is_enabled = models.BooleanField(default=True, db_index=True)
    replaced_by = models.ForeignKey(
        'self',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='replaces',
    )
    deactivated_at = models.DateTimeField(null=True, blank=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='uploaded_payment_qr_codes',
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='updated_payment_qr_codes',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'payment_qr_codes'
        ordering = ['-created_at']
        verbose_name = 'পেমেন্ট QR কোড পোস্টার (Payment QR Code)'
        verbose_name_plural = 'পেমেন্ট QR কোড পোস্টারসমূহ (Payment QR Codes)'
        constraints = [
            models.UniqueConstraint(
                fields=['method', 'account_type'],
                condition=models.Q(is_active=True),
                name='uniq_active_qr_per_method_type',
            ),
        ]
        indexes = [
            models.Index(fields=['gateway_key', 'is_active', 'is_enabled'], name='idx_qr_gw_active_enabled'),
            models.Index(fields=['receiving_account', '-created_at'], name='idx_qr_recv_acc_created'),
        ]

    def __str__(self):
        state = "Active/Enabled" if (self.is_active and self.is_enabled) else ("Disabled" if self.is_active else "Historical")
        return f"{self.gateway_key} QR ({state}) [{self.receiving_account_number_snapshot or 'N/A'}]"


class Payment(models.Model):
    STATUS_CHOICES = [
        ('INITIATED', 'শুরুকৃত (Initiated)'),
        ('PENDING', 'পেন্ডিং (Pending)'),
        ('SUBMITTED', 'তথ্য জমা হয়েছে (Submitted)'),
        ('PROCESSING', 'প্রক্রিয়াকরণাধীন (Processing)'),
        ('SUCCESS', 'সফল (Success)'),
        ('FAILED', 'ব্যর্থ (Failed)'),
        ('CANCELLED', 'বাতিল (Cancelled)'),
        ('REJECTED', 'প্রত্যাখ্যাত (Rejected)'),
        ('REFUNDED', 'রিফান্ডকৃত (Refunded)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(Order, on_delete=models.RESTRICT, related_name='payments')
    gateway = models.CharField(max_length=30, default='bkash')
    transaction_id = models.CharField(max_length=100, null=True, blank=True, unique=True)
    payment_id = models.CharField(max_length=100, unique=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    currency = models.CharField(max_length=3, default='BDT')
    settlement_currency = models.CharField(max_length=3, default='BDT')
    fx_rate_snapshot = models.DecimalField(max_digits=14, decimal_places=6, default=Decimal('1.000000'))
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='PENDING')
    receiving_account = models.ForeignKey(
        PaymentReceivingAccount,
        on_delete=models.RESTRICT,
        null=True,
        blank=True,
        related_name='payments',
    )
    receiving_account_period = models.ForeignKey(
        PaymentReceivingAccountPeriod,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='payments',
    )
    qr_code = models.ForeignKey(
        PaymentQRCode,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='payments',
    )
    receiving_account_number = models.CharField(max_length=20, null=True, blank=True, db_index=True)
    sender_phone = models.CharField(max_length=20, null=True, blank=True, db_index=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    raw_gateway_response = models.JSONField(null=True, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='verified_payments',
    )
    rejected_at = models.DateTimeField(null=True, blank=True)
    rejected_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='rejected_payments',
    )
    rejection_reason = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'payments'
        verbose_name = 'পেমেন্ট ট্রানজ্যাকশন (Payment Transaction)'
        verbose_name_plural = 'পেমেন্ট ট্রানজ্যাকশনসমূহ (Payment Transactions)'
        indexes = [
            models.Index(fields=['transaction_id'], name='idx_payments_trx'),
            models.Index(fields=['status', '-created_at'], name='idx_payments_status_created'),
            models.Index(fields=['receiving_account', 'status', '-created_at'], name='idx_pay_recv_acc_status'),
            models.Index(fields=['gateway', 'receiving_account_number', 'status'], name='idx_pay_gw_recv_num_st'),
            models.Index(fields=['gateway', '-created_at'], name='idx_pay_gw_created'),
        ]

    def __str__(self):
        return f"{self.gateway.upper()} Payment {self.payment_id} ({self.status}) - BDT {self.amount}"


class Invoice(models.Model):
    RECEIPT_STATUS_CHOICES = [
        ('PENDING_VERIFICATION', 'যাচাই অপেক্ষমাণ (Pending Slip)'),
        ('ISSUED', 'ইস্যুকৃত অফিসিয়াল রিসিট (Issued)'),
        ('PARTIALLY_REFUNDED', 'আংশিক রিফান্ডকৃত (Partially Refunded)'),
        ('REFUNDED', 'রিফান্ডকৃত (Refunded)'),
        ('CANCELLED', 'বাতিল (Cancelled)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoice_number = models.CharField(max_length=32, unique=True)
    order = models.ForeignKey(Order, on_delete=models.RESTRICT, related_name='invoices')
    payment = models.OneToOneField(
        Payment,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='receipt',
    )
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='invoices')
    total_amount = models.DecimalField(max_digits=14, decimal_places=2)
    fx_rate_snapshot = models.DecimalField(max_digits=14, decimal_places=6, default=Decimal('1.000000'))
    receipt_status = models.CharField(
        max_length=30,
        choices=RECEIPT_STATUS_CHOICES,
        default='ISSUED',
        db_index=True,
    )
    payment_method_snapshot = models.CharField(max_length=20, blank=True, default='')
    account_type_snapshot = models.CharField(max_length=20, blank=True, default='')
    gateway_snapshot = models.CharField(max_length=30, blank=True, default='', db_index=True)
    receiving_account = models.ForeignKey(
        PaymentReceivingAccount,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='receipts',
    )
    receiving_account_number_snapshot = models.CharField(max_length=20, blank=True, default='', db_index=True)
    transaction_id_snapshot = models.CharField(max_length=100, blank=True, default='')
    sender_phone_snapshot = models.CharField(max_length=20, blank=True, default='')
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by_name = models.CharField(max_length=150, blank=True, default='')
    refunded_at = models.DateTimeField(null=True, blank=True)
    refund_reference = models.CharField(max_length=100, blank=True, default='')
    refunded_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    pdf_url = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'invoices'
        verbose_name = 'গ্রাহক ইনভয়েস ও পেমেন্ট রিসিট (Invoice & Receipt)'
        verbose_name_plural = 'গ্রাহক ইনভয়েস ও রিসিটসমূহ (Invoices & Receipts)'
        indexes = [
            models.Index(fields=['receipt_status', '-created_at'], name='idx_inv_receipt_status_dt'),
            models.Index(fields=['gateway_snapshot', 'account_type_snapshot'], name='idx_inv_gw_acctype'),
        ]

    def __str__(self):
        return f"Invoice {self.invoice_number} (BDT {self.total_amount})"


class Refund(models.Model):
    STATUS_CHOICES = [
        ('PENDING', 'পেন্ডিং (Pending)'),
        ('COMPLETED', 'সম্পন্ন (Completed)'),
        ('REJECTED', 'বাতিল (Rejected)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(Order, on_delete=models.RESTRICT, related_name='refunds')
    payment = models.ForeignKey(Payment, on_delete=models.RESTRICT, related_name='refunds')
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    reason = models.TextField()
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='COMPLETED')
    gateway_refund_id = models.CharField(max_length=100, null=True, blank=True)
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='approved_refunds')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'refunds'
        verbose_name = 'পেমেন্ট রিফান্ড (Payment Refund)'
        verbose_name_plural = 'পেমেন্ট রিফান্ডসমূহ (Payment Refunds)'

    def __str__(self):
        return f"Refund BDT {self.amount} for {self.order.order_number}"


class Coupon(models.Model):
    DISCOUNT_TYPES = [
        ('PERCENTAGE', 'শতাংশ ছাড় (Percentage)'),
        ('FIXED_AMOUNT', 'নির্দিষ্ট পরিমাণ ছাড় (Fixed Amount)'),
    ]
    COMMISSION_BASIS_CHOICES = [
        ('PRODUCT_PRICE', 'মূল মূল্য ভিত্তিক (Product Price)'),
        ('DISCOUNTED_PRICE', 'ছাড় পরবর্তী বিক্রয়মূল্য (Discounted Price)'),
        ('NET_REVENUE', 'নিট আয় ভিত্তিক (Net Revenue)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=50, unique=True)
    partner = models.ForeignKey(
        'commerce.ReferralPartner',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='coupons',
        verbose_name='কুপন মালিক / রেফারেল পার্টনার (Coupon Owner)'
    )
    discount_type = models.CharField(max_length=20, choices=DISCOUNT_TYPES)
    discount_value = models.DecimalField(max_digits=14, decimal_places=2)
    max_discount_cap = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    min_order_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0.00)
    commission_type = models.CharField(
        max_length=20,
        choices=DISCOUNT_TYPES,
        null=True,
        blank=True,
        verbose_name='কমিশনের ধরন (Commission Type)'
    )
    commission_rate = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
        verbose_name='কমিশন হার / পরিমাণ (Commission Rate)'
    )
    commission_basis = models.CharField(
        max_length=30,
        choices=COMMISSION_BASIS_CHOICES,
        default='DISCOUNTED_PRICE',
        verbose_name='কমিশন গণনার ভিত্তি (Commission Calculation Basis)'
    )
    commission_enabled = models.BooleanField(
        default=True,
        verbose_name='কমিশন প্রযোজ্য (Commission Eligible)'
    )
    allow_self_referral = models.BooleanField(
        default=False,
        verbose_name='নিজস্ব ব্যবহারে কমিশন অনুমতি (Allow Self-Referral)'
    )
    applicable_ebooks = models.ManyToManyField(
        'ebooks.EBook',
        blank=True,
        related_name='applicable_coupons',
        verbose_name='প্রযোজ্য ই-বুকসমূহ (Applicable E-Books)'
    )
    applicable_combos = models.ManyToManyField(
        'ebooks.EBookCombo',
        blank=True,
        related_name='applicable_coupons',
        verbose_name='প্রযোজ্য কম্বোসমূহ (Applicable Combos)'
    )
    applicable_categories = models.ManyToManyField(
        'ebooks.EBookCategory',
        blank=True,
        related_name='applicable_coupons',
        verbose_name='প্রযোজ্য ক্যাটাগরিসমূহ (Applicable Categories)'
    )
    valid_from = models.DateTimeField()
    valid_until = models.DateTimeField()
    usage_limit_total = models.IntegerField(null=True, blank=True)
    usage_limit_per_user = models.IntegerField(default=1)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'coupons'
        verbose_name = 'ডিসকাউন্ট কুপন (Discount Coupon)'
        verbose_name_plural = 'ডিসকাউন্ট কুপনসমূহ (Discount Coupons)'

    def __str__(self):
        return f"{self.code} ({self.discount_value}{'%' if self.discount_type == 'PERCENTAGE' else ' BDT'})"


class CouponReservation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    coupon = models.ForeignKey(Coupon, on_delete=models.CASCADE, related_name='reservations')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='coupon_reservations')
    reserved_until = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'coupon_reservations'
        verbose_name = 'কুপন স্লট রিজার্ভেশন (Coupon Reservation)'
        verbose_name_plural = 'কুপন স্লট রিজার্ভেশনসমূহ (Coupon Reservations)'

    def __str__(self):
        return f"Reservation of {self.coupon.code} for {self.user.email or self.user.phone}"


class CouponUsage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    coupon = models.ForeignKey(Coupon, on_delete=models.RESTRICT, related_name='usages')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='coupon_usages')
    order = models.OneToOneField(Order, on_delete=models.RESTRICT, related_name='coupon_usage')
    discount_applied_amount = models.DecimalField(max_digits=14, decimal_places=2)
    used_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'coupon_usages'
        verbose_name = 'কুপন ব্যবহার হিস্ট্রি (Coupon Usage)'
        verbose_name_plural = 'কুপন ব্যবহার হিস্ট্রিসমূহ (Coupon Usages)'

    def __str__(self):
        return f"{self.coupon.code} used in {self.order.order_number}"


class ReferralPartner(models.Model):
    PARTNER_TYPES = [
        ('ADMIN', 'অ্যাডমিন (Admin)'),
        ('STUDENT', 'শিক্ষার্থী (Student / Existing User)'),
        ('TEACHER', 'শিক্ষক / ইনস্ট্রাক্টর (Teacher / Instructor)'),
        ('AUTHOR', 'লেখক (Author / Writer)'),
        ('YOUTUBER', 'ইউটিউবার / কনটেন্ট ক্রিয়েটর (YouTuber / Creator)'),
        ('INSTITUTION', 'শিক্ষা প্রতিষ্ঠান (Educational Institution)'),
        ('AFFILIATE', 'অ্যাফিলিয়েট মার্কেটার (Affiliate / Promoter)'),
        ('OTHER', 'অন্যান্য (Other Promoter)'),
    ]
    COMMISSION_TYPES = [
        ('PERCENTAGE', 'শতাংশ (Percentage)'),
        ('FIXED_AMOUNT', 'নির্দিষ্ট পরিমাণ (Fixed Amount)'),
    ]
    PAYOUT_METHODS = [
        ('BKASH', 'বিকাশ (bKash)'),
        ('NAGAD', 'নগদ (Nagad)'),
        ('BANK', 'ব্যাংক ট্রান্সফার (Bank Transfer)'),
        ('OTHER', 'অন্যান্য (Other)'),
    ]
    STATUS_CHOICES = [
        ('ACTIVE', 'সক্রিয় (Active)'),
        ('SUSPENDED', 'স্থগিত (Suspended)'),
        ('INACTIVE', 'নিষ্ক্রিয় (Inactive)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    partner_code = models.CharField(max_length=64, unique=True, verbose_name='রেফারেল কোড (Partner Code)')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='referral_partner_profiles',
        verbose_name='নিবন্ধিত ইউজার অ্যাকাউন্ট (Registered User - Optional)'
    )
    display_name = models.CharField(max_length=150, verbose_name='পার্টনারের নাম (Display Name)')
    partner_type = models.CharField(max_length=30, choices=PARTNER_TYPES, default='TEACHER')
    phone = models.CharField(max_length=32, blank=True, default='')
    email = models.EmailField(blank=True, default='')
    organization_name = models.CharField(max_length=200, blank=True, default='')
    default_commission_type = models.CharField(max_length=20, choices=COMMISSION_TYPES, default='PERCENTAGE')
    default_commission_rate = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('10.00'))
    commission_on_link_without_coupon = models.BooleanField(
        default=True,
        verbose_name='কুপন ছাড়া রেফারেল লিংকে কমিশন প্রযোজ্য'
    )
    payout_method = models.CharField(max_length=30, choices=PAYOUT_METHODS, default='BKASH')
    payout_account_details = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='ACTIVE')
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'referral_partners'
        verbose_name = 'রেফারেল পার্টনার (Referral Partner)'
        verbose_name_plural = 'রেফারেল পার্টনারসমূহ (Referral Partners)'
        indexes = [
            models.Index(fields=['status', 'partner_type'], name='idx_partner_status_type'),
            models.Index(fields=['user', 'status'], name='idx_partner_user_status'),
        ]

    def save(self, *args, **kwargs):
        if self.partner_code:
            self.partner_code = self.partner_code.strip().lower()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.display_name} (@{self.partner_code} - {self.partner_type})"


class ReferralClick(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    partner = models.ForeignKey(ReferralPartner, on_delete=models.CASCADE, related_name='clicks')
    visitor_token = models.CharField(max_length=128, db_index=True)
    landing_path = models.CharField(max_length=500, blank=True, default='/')
    referrer_url = models.TextField(blank=True, default='')
    ip_hash = models.CharField(max_length=64, blank=True, default='')
    user_agent = models.TextField(blank=True, default='')
    attributed_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='referral_clicks'
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'referral_clicks'
        verbose_name = 'রেফারেল ক্লিক লগ (Referral Click)'
        verbose_name_plural = 'রেফারেল ক্লিক লগসমূহ (Referral Clicks)'
        indexes = [
            models.Index(fields=['partner', '-created_at'], name='idx_refclick_partner_created'),
        ]

    def __str__(self):
        return f"Click -> {self.partner.partner_code} ({self.visitor_token[:10]})"


class UserReferralAttribution(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='referral_attribution'
    )
    partner = models.ForeignKey(
        ReferralPartner,
        on_delete=models.RESTRICT,
        related_name='attributed_users'
    )
    referral_click = models.ForeignKey(
        ReferralClick,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='user_attributions'
    )
    attribution_window_days = models.IntegerField(default=30)
    attributed_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    class Meta:
        db_table = 'user_referral_attributions'
        verbose_name = 'ইউজার রেফারেল অ্যাট্রিবিউশন (User Referral Attribution)'
        verbose_name_plural = 'ইউজার রেফারেল অ্যাট্রিবিউশনসমূহ (User Referral Attributions)'

    def __str__(self):
        return f"User {self.user_id} attributed to {self.partner.partner_code}"


class PartnerPayout(models.Model):
    STATUS_CHOICES = [
        ('PROCESSING', 'প্রক্রিয়াকরণাধীন (Processing)'),
        ('PAID', 'পরিশোধিত (Paid)'),
        ('FAILED', 'ব্যর্থ (Failed)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    payout_reference = models.CharField(max_length=64, unique=True)
    partner = models.ForeignKey(ReferralPartner, on_delete=models.RESTRICT, related_name='payouts')
    total_amount = models.DecimalField(max_digits=14, decimal_places=2)
    fx_rate_snapshot = models.DecimalField(max_digits=14, decimal_places=6, default=Decimal('1.000000'))
    payment_method = models.CharField(max_length=30, default='BKASH')
    account_number = models.CharField(max_length=100, blank=True, default='')
    transaction_reference = models.CharField(max_length=150, blank=True, default='')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PROCESSING')
    notes = models.TextField(blank=True, default='')
    paid_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='processed_partner_payouts'
    )
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'partner_payouts'
        verbose_name = 'পার্টনার পেমেন্ট (Partner Payout)'
        verbose_name_plural = 'পার্টনার পেমেন্টসমূহ (Partner Payouts)'
        indexes = [
            models.Index(fields=['partner', '-created_at'], name='idx_payout_partner_created'),
            models.Index(fields=['status', '-created_at'], name='idx_payout_status_created'),
        ]

    def __str__(self):
        return f"Payout {self.payout_reference} ({self.partner.partner_code}) - BDT {self.total_amount}"


class CommissionRecord(models.Model):
    STATUS_CHOICES = [
        ('PENDING', 'পেন্ডিং / কুলিং-অফ (Pending)'),
        ('APPROVED', 'অনুমোদিত (Approved)'),
        ('PAYABLE', 'পরিশোধযোগ্য (Payable)'),
        ('PAID', 'পরিশোধিত (Paid)'),
        ('REVERSED', 'রিভার্সড / রিফান্ড সমন্বয় (Reversed)'),
        ('REJECTED', 'বাতিল (Rejected)'),
    ]
    ATTRIBUTION_SOURCES = [
        ('COUPON', 'কুপন কোড (Coupon Code)'),
        ('REFERRAL_LINK', 'রেফারেল লিংক (Referral Link)'),
        ('USER_ATTRIBUTION', 'ইউজার অ্যাট্রিবিউশন (User Attribution)'),
    ]
    CALCULATION_BASIS_CHOICES = [
        ('PRODUCT_PRICE', 'মূল মূল্য (Product Price)'),
        ('DISCOUNTED_PRICE', 'ছাড় পরবর্তী বিক্রয়মূল্য (Discounted Price)'),
        ('NET_REVENUE', 'নিট আয় (Net Revenue)'),
    ]
    COMMISSION_TYPES = [
        ('PERCENTAGE', 'শতাংশ (Percentage)'),
        ('FIXED_AMOUNT', 'নির্দিষ্ট পরিমাণ (Fixed Amount)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.OneToOneField(
        Order,
        on_delete=models.RESTRICT,
        related_name='commission_record',
        verbose_name='সংশ্লিষ্ট অর্ডার (Order - Unique)'
    )
    partner = models.ForeignKey(
        ReferralPartner,
        on_delete=models.RESTRICT,
        related_name='commissions'
    )
    coupon = models.ForeignKey(
        Coupon,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='commissions'
    )
    attribution_source = models.CharField(max_length=30, choices=ATTRIBUTION_SOURCES, default='COUPON')
    order_subtotal = models.DecimalField(max_digits=14, decimal_places=2)
    discount_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    net_payable_amount = models.DecimalField(max_digits=14, decimal_places=2)
    gateway_fee_deducted = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    calculation_basis = models.CharField(max_length=30, choices=CALCULATION_BASIS_CHOICES, default='DISCOUNTED_PRICE')
    commission_type = models.CharField(max_length=20, choices=COMMISSION_TYPES, default='PERCENTAGE')
    commission_rate = models.DecimalField(max_digits=14, decimal_places=2)
    commission_amount = models.DecimalField(max_digits=14, decimal_places=2)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    cooling_off_until = models.DateTimeField(null=True, blank=True)
    payout = models.ForeignKey(
        PartnerPayout,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='commission_records'
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='approved_commissions'
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    reversed_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'commission_records'
        verbose_name = 'বিক্রয় কমিশন রেকর্ড (Commission Record)'
        verbose_name_plural = 'বিক্রয় কমিশন রেকর্ডসমূহ (Commission Records)'
        indexes = [
            models.Index(fields=['partner', 'status'], name='idx_comm_partner_status'),
            models.Index(fields=['status', '-created_at'], name='idx_comm_status_created'),
            models.Index(fields=['coupon', '-created_at'], name='idx_comm_coupon_created'),
        ]

    def __str__(self):
        return f"Commission {self.order.order_number} -> {self.partner.partner_code}: BDT {self.commission_amount} ({self.status})"


class CommissionAdjustment(models.Model):
    ADJUSTMENT_TYPES = [
        ('MANUAL_BONUS', 'ম্যানুয়াল বোনাস যোগ (Manual Bonus)'),
        ('MANUAL_DEDUCTION', 'ম্যানুয়াল কর্তন (Manual Deduction)'),
        ('REFUND_CLAWBACK', 'রিফান্ড সমন্বয় (Refund Clawback)'),
        ('CHARGEBACK_CLAWBACK', 'চার্জব্যাক সমন্বয় (Chargeback Clawback)'),
        ('STATUS_CHANGE', 'স্ট্যাটাস পরিবর্তন লগ (Status Change)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    commission_record = models.ForeignKey(
        CommissionRecord,
        on_delete=models.RESTRICT,
        related_name='adjustments'
    )
    partner = models.ForeignKey(
        ReferralPartner,
        on_delete=models.RESTRICT,
        related_name='commission_adjustments'
    )
    adjustment_type = models.CharField(max_length=30, choices=ADJUSTMENT_TYPES)
    amount_delta = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    previous_status = models.CharField(max_length=20, blank=True, default='')
    new_status = models.CharField(max_length=20, blank=True, default='')
    reason = models.TextField()
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='commission_adjustments'
    )
    payout = models.ForeignKey(
        PartnerPayout,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='adjustments'
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'commission_adjustments'
        verbose_name = 'কমিশন লেজার অ্যাডজাস্টমেন্ট (Commission Adjustment)'
        verbose_name_plural = 'কমিশন লেজার অ্যাডজাস্টমেন্টসমূহ (Commission Adjustments)'
        indexes = [
            models.Index(fields=['partner', '-created_at'], name='idx_commadj_partner_created'),
            models.Index(fields=['commission_record', '-created_at'], name='idx_commadj_rec_created'),
        ]

    def __str__(self):
        return f"{self.adjustment_type} ({self.amount_delta}) on {self.commission_record_id}"


class Account(models.Model):
    """
    Chart of Accounts entry for strict double-entry general ledger accounting.
    """
    ACCOUNT_TYPES = [
        ('ASSET', 'সম্পদ (Asset)'),
        ('LIABILITY', 'দায় (Liability)'),
        ('EQUITY', 'মূলধন (Equity)'),
        ('REVENUE', 'আয় (Revenue)'),
        ('EXPENSE', 'ব্যয় (Expense)'),
    ]
    NORMAL_BALANCES = [
        ('DEBIT', 'ডেবিট (Debit)'),
        ('CREDIT', 'ক্রেডিট (Credit)'),
    ]
    ACCOUNT_SCOPES = [
        ('GL', 'সাধারণ লেজার (General Ledger)'),
        ('CONTROL', 'কন্ট্রোল অ্যাকাউন্ট (Control Account)'),
        ('SUB_LEDGER', 'সাব-লেজার / চাইল্ড অ্যাকাউন্ট (Sub-Ledger Account)'),
    ]
    PARTY_CATEGORIES = [
        ('', 'কোনোটি নয় (None)'),
        ('STUDENT', 'শিক্ষার্থী (Student)'),
        ('PARTNER', 'পার্টনার (Partner)'),
        ('CUSTOMER', 'গ্রাহক (Customer)'),
        ('VENDOR', 'ভেন্ডর / সরবরাহকারী (Vendor)'),
        ('EMPLOYEE', 'কর্মচারী (Employee)'),
        ('OTHER', 'অন্যান্য পার্টি (Other Party)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=150)
    account_type = models.CharField(max_length=20, choices=ACCOUNT_TYPES, db_index=True)
    normal_balance = models.CharField(max_length=10, choices=NORMAL_BALANCES)
    account_scope = models.CharField(max_length=20, choices=ACCOUNT_SCOPES, default='GL', db_index=True)
    party_category = models.CharField(max_length=20, choices=PARTY_CATEGORIES, blank=True, default='', db_index=True)
    parent = models.ForeignKey(
        'self',
        null=True,
        blank=True,
        on_delete=models.RESTRICT,
        related_name='children',
    )
    description = models.TextField(blank=True, default='')
    is_system = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounting_accounts'
        ordering = ['code']
        verbose_name = 'হিসাব খাত (Chart of Account)'
        verbose_name_plural = 'হিসাব খাতসমূহ (Chart of Accounts)'

    def __str__(self):
        return f"{self.code} - {self.name} ({self.account_type})"


class AccountingParty(models.Model):
    """
    Individual Sub-Ledger Party profile (Students, Partners, Customers, Vendors, Employees, Others)
    linked to a General Ledger Control Account and chronological JournalLines.
    """
    CATEGORY_CHOICES = [
        ('STUDENT', 'শিক্ষার্থী (Student)'),
        ('PARTNER', 'পার্টনার (Partner)'),
        ('CUSTOMER', 'গ্রাহক (Customer)'),
        ('VENDOR', 'ভেন্ডর / সরবরাহকারী (Vendor)'),
        ('EMPLOYEE', 'কর্মচারী (Employee)'),
        ('OTHER', 'অন্যান্য পার্টি (Other Party)'),
    ]
    STATUS_CHOICES = [
        ('ACTIVE', 'সক্রিয় (Active)'),
        ('INACTIVE', 'নিষ্ক্রিয় (Inactive)'),
    ]
    BALANCE_TYPE_CHOICES = [
        ('DEBIT', 'ডেবিট (Debit / Receivable)'),
        ('CREDIT', 'ক্রেডিট (Credit / Payable)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    party_code = models.CharField(max_length=32, unique=True)
    full_name = models.CharField(max_length=200, db_index=True)
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, db_index=True)
    contact_number = models.CharField(max_length=30, blank=True, default='', db_index=True)
    email = models.EmailField(blank=True, default='')
    address = models.TextField(blank=True, default='')
    reference_number = models.CharField(max_length=100, blank=True, default='', db_index=True)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='ACTIVE', db_index=True)
    opening_balance = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    opening_balance_type = models.CharField(max_length=10, choices=BALANCE_TYPE_CHOICES, default='DEBIT')
    opening_balance_date = models.DateField(null=True, blank=True)
    control_account = models.ForeignKey(
        Account,
        null=True,
        blank=True,
        on_delete=models.RESTRICT,
        related_name='subledger_parties',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='accounting_parties',
    )
    partner = models.OneToOneField(
        ReferralPartner,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='accounting_party',
    )
    notes = models.TextField(blank=True, default='')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='created_accounting_parties',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'accounting_parties'
        ordering = ['category', 'party_code']
        verbose_name = 'পার্টি সাব-লেজার প্রোফাইল (Party Profile)'
        verbose_name_plural = 'পার্টি সাব-লেজার প্রোফাইলসমূহ (Party Profiles)'
        indexes = [
            models.Index(fields=['category', 'status'], name='idx_acct_party_cat_status'),
            models.Index(fields=['category', 'user'], name='idx_acct_party_cat_user'),
            models.Index(fields=['full_name'], name='idx_acct_party_name'),
        ]

    def __str__(self):
        return f"{self.party_code} - {self.full_name} ({self.category})"


class FinancialPeriod(models.Model):
    """
    Monthly accounting period supporting controlled period close & lock controls.
    OPEN allows normal journal entries; CLOSED blocks normal postings (adjustments only);
    LOCKED is immutable against all new entries.
    """
    STATUS_CHOICES = [
        ('OPEN', 'খোলা (Open)'),
        ('CLOSED', 'বন্ধ / ক্লোজড (Closed)'),
        ('LOCKED', 'লককৃত / অপরিবর্তনীয় (Locked)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    period_key = models.CharField(max_length=7, unique=True)  # Format: YYYY-MM
    start_date = models.DateField()
    end_date = models.DateField()
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='OPEN', db_index=True)
    closing_snapshot = models.JSONField(default=dict, blank=True)
    notes = models.TextField(blank=True, default='')
    closed_at = models.DateTimeField(null=True, blank=True)
    closed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='closed_financial_periods',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'financial_periods'
        ordering = ['-period_key']
        verbose_name = 'আর্থিক সময়কাল (Financial Period)'
        verbose_name_plural = 'আর্থিক সময়কালসমূহ (Financial Periods)'

    def __str__(self):
        return f"{self.period_key} ({self.status})"


class JournalEntry(models.Model):
    """
    Immutable double-entry general ledger journal header.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    entry_number = models.CharField(max_length=40, unique=True)
    entry_date = models.DateField(db_index=True)
    period = models.ForeignKey(
        FinancialPeriod,
        on_delete=models.RESTRICT,
        related_name='journal_entries',
    )
    source_type = models.CharField(max_length=40, db_index=True)
    source_id = models.CharField(max_length=100, db_index=True)
    idempotency_key = models.CharField(max_length=120, unique=True)
    description = models.TextField()
    is_adjusting = models.BooleanField(default=False)
    currency = models.CharField(max_length=3, default='BDT')
    fx_rate_snapshot = models.DecimalField(max_digits=14, decimal_places=6, default=Decimal('1.000000'))
    order = models.ForeignKey(
        Order,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='journal_entries',
    )
    payment = models.ForeignKey(
        Payment,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='journal_entries',
    )
    refund = models.ForeignKey(
        Refund,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='journal_entries',
    )
    payout = models.ForeignKey(
        PartnerPayout,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='journal_entries',
    )
    posted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='posted_journal_entries',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'accounting_journal_entries'
        ordering = ['-entry_date', '-created_at']
        verbose_name = 'জার্নাল এন্ট্রি (Journal Entry)'
        verbose_name_plural = 'জার্নাল এন্ট্রিসমূহ (Journal Entries)'
        indexes = [
            models.Index(fields=['source_type', 'source_id'], name='idx_jrnl_source'),
            models.Index(fields=['period', 'entry_date'], name='idx_jrnl_period_date'),
        ]

    def __str__(self):
        return f"{self.entry_number} [{self.source_type}] ({self.entry_date})"


class JournalLine(models.Model):
    """
    Individual debit or credit leg belonging to a JournalEntry.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journal_entry = models.ForeignKey(
        JournalEntry,
        on_delete=models.CASCADE,
        related_name='lines',
    )
    account = models.ForeignKey(
        Account,
        on_delete=models.RESTRICT,
        related_name='journal_lines',
    )
    party = models.ForeignKey(
        AccountingParty,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='journal_lines',
    )
    debit = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    credit = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    memo = models.CharField(max_length=255, blank=True, default='')

    class Meta:
        db_table = 'accounting_journal_lines'
        verbose_name = 'জার্নাল লাইন (Journal Line)'
        verbose_name_plural = 'জার্নাল লাইনসমূহ (Journal Lines)'
        indexes = [
            models.Index(fields=['account', 'journal_entry'], name='idx_jrnl_line_acc_entry'),
            models.Index(fields=['party', 'journal_entry'], name='idx_jrnl_line_party_entry'),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(debit__gte=Decimal('0.00')) & models.Q(credit__gte=Decimal('0.00')),
                name='chk_journal_line_non_negative',
            ),
            models.CheckConstraint(
                condition=~(models.Q(debit__gt=Decimal('0.00')) & models.Q(credit__gt=Decimal('0.00'))),
                name='chk_journal_line_single_side',
            ),
        ]

    def __str__(self):
        side = f"Dr {self.debit}" if self.debit > 0 else f"Cr {self.credit}"
        return f"{self.account.code}: {side}"


class SettlementBatch(models.Model):
    """
    Uploaded MFS / bank CSV settlement statement batch for automated reconciliation.
    """
    STATUS_CHOICES = [
        ('PROCESSING', 'প্রক্রিয়াকরণাধীন (Processing)'),
        ('RECONCILED', 'সম্পূর্ণ মিলিত (Reconciled)'),
        ('DISCREPANCIES', 'অসঙ্গতি শনাক্ত (Discrepancies Found)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    batch_reference = models.CharField(max_length=60, unique=True)
    gateway = models.CharField(max_length=30, db_index=True)
    statement_date = models.DateField(db_index=True)
    filename = models.CharField(max_length=255, blank=True, default='')
    file_sha256 = models.CharField(max_length=64, blank=True, default='', db_index=True)
    total_rows = models.PositiveIntegerField(default=0)
    matched_count = models.PositiveIntegerField(default=0)
    discrepancy_count = models.PositiveIntegerField(default=0)
    total_gross_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    total_fee_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    total_net_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PROCESSING', db_index=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='uploaded_settlement_batches',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'settlement_batches'
        ordering = ['-created_at']
        verbose_name = 'সেটেলমেন্ট রিকনসিলিয়েশন ব্যাচ (Settlement Batch)'
        verbose_name_plural = 'সেটেলমেন্ট রিকনসিলিয়েশন ব্যাচসমূহ (Settlement Batches)'

    def __str__(self):
        return f"{self.batch_reference} ({self.gateway}, {self.status})"


class SettlementStatementRow(models.Model):
    """
    Line-level settlement statement record matched against internal Payment transactions.
    """
    MATCH_STATUS_CHOICES = [
        ('MATCHED', 'মিলিত (Matched)'),
        ('UNMATCHED_EXTERNAL', 'শুধুমাত্র স্টেটমেন্টে আছে (Unmatched External)'),
        ('MISSING_REMOTE', 'স্টেটমেন্টে অনুপস্থিত (Missing Remote)'),
        ('AMOUNT_MISMATCH', 'পরিমাণ অমিল (Amount Mismatch)'),
        ('FEE_VARIANCE', 'ফি পার্থক্য (Fee Variance)'),
        ('DUPLICATE_ROW', 'ডুপ্লিকেট সারি (Duplicate Statement Row)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    batch = models.ForeignKey(
        SettlementBatch,
        on_delete=models.CASCADE,
        related_name='rows',
    )
    row_number = models.PositiveIntegerField(default=1)
    transaction_id = models.CharField(max_length=120, blank=True, default='', db_index=True)
    receiving_account_number = models.CharField(max_length=30, blank=True, default='')
    gross_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    fee_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    net_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    settled_at = models.DateTimeField(null=True, blank=True)
    matched_payment = models.ForeignKey(
        Payment,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='settlement_rows',
    )
    match_status = models.CharField(max_length=30, choices=MATCH_STATUS_CHOICES, default='UNMATCHED_EXTERNAL', db_index=True)
    discrepancy_notes = models.TextField(blank=True, default='')
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='resolved_settlement_rows',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'settlement_statement_rows'
        ordering = ['row_number', 'created_at']
        verbose_name = 'সেটেলমেন্ট সারি (Settlement Statement Row)'
        verbose_name_plural = 'সেটেলমেন্ট সারিসমূহ (Settlement Statement Rows)'
        indexes = [
            models.Index(fields=['batch', 'match_status'], name='idx_settle_batch_status'),
        ]

    def __str__(self):
        return f"Row {self.row_number} [{self.transaction_id or '-'}] -> {self.match_status}"


class RiskAlert(models.Model):
    """
    Automated fraud, velocity burst, and duplicate TrxID probe monitoring alert log.
    """
    ALERT_TYPES = [
        ('VELOCITY_USER', 'অ্যাকাউন্ট চেকআউট ভেলোসিটি (User Checkout Velocity)'),
        ('VELOCITY_IP', 'আইপি অ্যাড্রেস ভেলোসিটি (IP Velocity Burst)'),
        ('DUPLICATE_TRX_PROBE', 'ডুপ্লিকেট TrxID চেষ্টা (Duplicate TrxID Probe)'),
        ('SENDER_PHONE_FANOUT', 'একই প্রেরক নম্বর একাধিক অ্যাকাউন্ট (Sender Phone Fan-Out)'),
        ('HIGH_AMOUNT_ANOMALY', 'উচ্চমূল্যের অস্বাভাবিক অর্ডার (High Amount Anomaly)'),
    ]
    SEVERITY_CHOICES = [
        ('LOW', 'Low'),
        ('MEDIUM', 'Medium'),
        ('HIGH', 'High'),
        ('CRITICAL', 'Critical'),
    ]
    STATUS_CHOICES = [
        ('OPEN', 'পর্যালোচনার অপেক্ষায় (Open)'),
        ('REVIEWED_SAFE', 'নিরাপদ (Reviewed Safe)'),
        ('CONFIRMED_FRAUD', 'ফ্রড নিশ্চিত (Confirmed Fraud)'),
        ('BLOCKED', 'স্বয়ংক্রিয়ভাবে ব্লকড (Auto-Blocked)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    alert_type = models.CharField(max_length=40, choices=ALERT_TYPES, db_index=True)
    severity = models.CharField(max_length=15, choices=SEVERITY_CHOICES, default='MEDIUM', db_index=True)
    risk_score = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=25, choices=STATUS_CHOICES, default='OPEN', db_index=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='commerce_risk_alerts',
    )
    order = models.ForeignKey(
        Order,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='risk_alerts',
    )
    payment = models.ForeignKey(
        Payment,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='risk_alerts',
    )
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    signal_payload = models.JSONField(default=dict, blank=True)
    review_notes = models.TextField(blank=True, default='')
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='reviewed_risk_alerts',
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'commerce_risk_alerts'
        ordering = ['-created_at']
        verbose_name = 'ফ্রড ও রিস্ক অ্যালার্ট (Fraud & Risk Alert)'
        verbose_name_plural = 'ফ্রড ও রিস্ক অ্যালার্টসমূহ (Fraud & Risk Alerts)'
        indexes = [
            models.Index(fields=['status', 'severity', '-created_at'], name='idx_risk_st_sev_created'),
            models.Index(fields=['alert_type', '-created_at'], name='idx_risk_type_created'),
        ]

    def __str__(self):
        return f"[{self.severity}] {self.alert_type} (score={self.risk_score})"


class IncomingSmsPayment(models.Model):
    """
    Stores incoming MFS (bKash / Nagad) payment confirmation SMS records pushed
    by the dedicated Android SMS Listener webhook for automatic TrxID verification.
    """
    PROVIDER_CHOICES = [
        ('BKASH', 'bKash'),
        ('NAGAD', 'Nagad'),
        ('UNKNOWN', 'Unknown'),
    ]
    STATUS_CHOICES = [
        ('UNUSED', 'অব্যবহৃত (Unused)'),
        ('MATCHED', 'ম্যাচড ও অনুমোদিত (Matched)'),
        ('UNPARSED', 'পার্স ব্যর্থ (Unparsed)'),
        ('IGNORED', 'উপেক্ষিত (Ignored)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    provider = models.CharField(max_length=20, choices=PROVIDER_CHOICES, db_index=True)
    sender_id = models.CharField(max_length=64, blank=True, default='')
    receiver_number = models.CharField(max_length=20, blank=True, default='', db_index=True)
    trx_id = models.CharField(max_length=64, null=True, blank=True, unique=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    payer_phone = models.CharField(max_length=20, blank=True, default='', db_index=True)
    reference_text = models.CharField(max_length=120, blank=True, default='')
    raw_sms = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='UNUSED', db_index=True)
    matched_payment = models.ForeignKey(
        Payment,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='matched_sms_records',
    )
    matched_order = models.ForeignKey(
        Order,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='matched_sms_records',
    )
    matched_at = models.DateTimeField(null=True, blank=True)
    received_at = models.DateTimeField(null=True, blank=True)
    webhook_ip = models.GenericIPAddressField(null=True, blank=True)
    device_id = models.CharField(max_length=100, blank=True, default='')
    parse_notes = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'commerce_incoming_sms_payments'
        ordering = ['-created_at']
        verbose_name = 'ইনকামিং এসএমএস পেমেন্ট (Incoming SMS Payment)'
        verbose_name_plural = 'ইনকামিং এসএমএস পেমেন্টসমূহ (Incoming SMS Payments)'
        indexes = [
            models.Index(fields=['status', '-created_at'], name='idx_sms_pay_st_created'),
            models.Index(fields=['provider', 'trx_id'], name='idx_sms_pay_prov_trx'),
            models.Index(fields=['payer_phone', '-created_at'], name='idx_sms_pay_phone_created'),
        ]

    def __str__(self):
        amt = f"BDT {self.amount}" if self.amount is not None else "N/A"
        return f"{self.provider} SMS [{self.trx_id or 'UNPARSED'}] ({amt}) - {self.status}"


class PartnerApplication(models.Model):
    """
    Self-service onboarding applications for Teachers, Authors, Institutions,
    and Content Creators requesting a Partner / Author account.
    """
    APPLICANT_TYPES = [
        ('TEACHER', 'শিক্ষক / ইনস্ট্রাক্টর (Teacher / Instructor)'),
        ('AUTHOR', 'লেখক (Author / Writer)'),
        ('INSTITUTION', 'শিক্ষা প্রতিষ্ঠান (Educational Institution)'),
        ('YOUTUBER', 'ইউটিউবার / কনটেন্ট ক্রিয়েটর (YouTuber / Creator)'),
    ]
    PAYOUT_METHODS = [
        ('BKASH', 'বিকাশ (bKash)'),
        ('NAGAD', 'নগদ (Nagad)'),
        ('BANK', 'ব্যাংক ট্রান্সফার (Bank Transfer)'),
    ]
    STATUS_CHOICES = [
        ('PENDING', 'অপেক্ষমান (Pending Review)'),
        ('APPROVED', 'অনুমোদিত (Approved)'),
        ('REJECTED', 'প্রত্যাখ্যাত (Rejected)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='partner_applications',
    )
    applicant_type = models.CharField(max_length=30, choices=APPLICANT_TYPES, default='TEACHER', db_index=True)
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=32, blank=True, default='')
    email = models.EmailField(blank=True, default='')
    organization_or_pen_name = models.CharField(max_length=200, blank=True, default='')
    expertise_or_genre = models.CharField(max_length=200, blank=True, default='')
    bio_or_proposal = models.TextField(blank=True, default='')
    portfolio_url = models.CharField(max_length=500, blank=True, default='')
    payout_method = models.CharField(max_length=30, choices=PAYOUT_METHODS, default='BKASH')
    payout_account = models.CharField(max_length=64, blank=True, default='')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING', db_index=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='reviewed_partner_applications',
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    admin_notes = models.TextField(blank=True, default='')
    created_partner = models.ForeignKey(
        ReferralPartner,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='source_applications',
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'partner_applications'
        ordering = ['-created_at']
        verbose_name = 'শিক্ষক ও লেখক আবেদন (Partner Application)'
        verbose_name_plural = 'শিক্ষক ও লেখক আবেদনসমূহ (Partner Applications)'
        indexes = [
            models.Index(fields=['status', 'applicant_type', '-created_at'], name='idx_partner_app_status'),
            models.Index(fields=['user', '-created_at'], name='idx_partner_app_user'),
        ]

    def __str__(self):
        return f"{self.full_name} ({self.applicant_type} - {self.status})"

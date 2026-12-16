# -*- coding: utf-8 -*-
"""
apps/commerce/admin.py
Admin Dashboard Configuration for Domain 3: Digital E-Book Commerce & bKash Payment.
Customized with rich Bengali UI controls, inline relations, fulfillment/refund actions,
real-time transaction badges, and direct invoice inspection.
"""

import uuid
import json
from decimal import Decimal
from django.contrib import admin
from django.utils import timezone
from django.utils.html import format_html, mark_safe
from django.urls import reverse

from .models import (
    Order, OrderItem, Payment, PaymentQRCode, PaymentReceivingAccount, PaymentReceivingAccountPeriod, Invoice,
    Refund, Coupon, CouponReservation, CouponUsage,
    ReferralPartner, ReferralClick, UserReferralAttribution,
    PartnerPayout, CommissionRecord, CommissionAdjustment,
    Account, FinancialPeriod, JournalEntry, JournalLine,
    SettlementBatch, SettlementStatementRow, RiskAlert, IncomingSmsPayment, PartnerApplication,
)
from .services import OrderFulfillmentService, CouponService


# =============================================================================
# Helper Utilities for Badges & Currency Formatting
# =============================================================================

def _render_badge(text: str, bg_color: str, text_color: str = "#ffffff") -> str:
    return format_html(
        '<span style="background-color: {}; color: {}; padding: 3px 9px; '
        'border-radius: 12px; font-weight: 600; font-size: 11px; display: inline-block; '
        'letter-spacing: 0.3px; line-height: 1.2;">{}</span>',
        bg_color, text_color, text
    )


def _format_bdt(amount) -> str:
    if amount is None:
        return "৳0.00"
    return f"৳{Decimal(str(amount)):,.2f}"


# =============================================================================
# Inlines for Order Admin
# =============================================================================

class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    can_delete = False
    fields = ('ebook_display', 'unit_price_display', 'final_price_display', 'created_at')
    readonly_fields = ('ebook_display', 'unit_price_display', 'final_price_display', 'created_at')

    def ebook_display(self, obj):
        return format_html('<strong>{}</strong>', obj.ebook.title)
    ebook_display.short_description = "বইয়ের শিরোনাম"

    def unit_price_display(self, obj):
        return _format_bdt(obj.unit_price)
    unit_price_display.short_description = "মূল মূল্য"

    def final_price_display(self, obj):
        return _format_bdt(obj.final_price)
    final_price_display.short_description = "ছাড়কৃত বিক্রয়মূল্য"


class PaymentInline(admin.TabularInline):
    model = Payment
    extra = 0
    can_delete = False
    fields = ('payment_id', 'gateway_badge', 'transaction_id', 'amount_display', 'status_badge', 'verified_at', 'created_at')
    readonly_fields = ('payment_id', 'gateway_badge', 'transaction_id', 'amount_display', 'status_badge', 'verified_at', 'created_at')

    def gateway_badge(self, obj):
        colors = {
            'bkash': '#E2136E',
            'manual_bkash': '#E2136E',
            'merchant_bkash': '#be185d',
            'nagad': '#F7941D',
            'manual_nagad': '#F7941D',
            'merchant_nagad': '#c2410c',
            'promo_free': '#0d9488',
            'manual_admin': '#4f46e5',
        }
        bg = colors.get(obj.gateway, '#475569')
        label = obj.gateway.replace('_', ' ').upper()
        return _render_badge(label, bg)
    gateway_badge.short_description = "গেটওয়ে"

    def amount_display(self, obj):
        return _format_bdt(obj.amount)
    amount_display.short_description = "পরিমাণ"

    def status_badge(self, obj):
        status_map = {
            'SUCCESS': ('সফল (SUCCESS)', '#16a34a'),
            'PENDING': ('পেন্ডিং (PENDING)', '#ea580c'),
            'FAILED': ('ব্যর্থ (FAILED)', '#dc2626'),
            'REFUNDED': ('রিফান্ডকৃত (REFUNDED)', '#7c3aed'),
        }
        text, color = status_map.get(obj.status, (obj.status, '#64748b'))
        return _render_badge(text, color)
    status_badge.short_description = "স্ট্যাটাস"


class InvoiceInline(admin.TabularInline):
    model = Invoice
    extra = 0
    can_delete = False
    fields = ('invoice_number', 'total_amount_display', 'view_invoice_action', 'created_at')
    readonly_fields = ('invoice_number', 'total_amount_display', 'view_invoice_action', 'created_at')

    def total_amount_display(self, obj):
        return _format_bdt(obj.total_amount)
    total_amount_display.short_description = "ইনভয়েস মূল্য"

    def view_invoice_action(self, obj):
        url = f"/api/v1/orders/{obj.order_id}/invoice"
        return format_html(
            '<a href="{}" target="_blank" style="background:#2563eb; color:#ffffff; padding:3px 9px; '
            'border-radius:4px; text-decoration:none; font-weight:bold; font-size:11px;">📄 ইনভয়েস দেখুন / প্রিন্ট</a>',
            url
        )
    view_invoice_action.short_description = "ভিউ / প্রিন্ট"


class RefundInline(admin.TabularInline):
    model = Refund
    extra = 0
    can_delete = False
    fields = ('amount_display', 'status_badge', 'reason', 'approved_by', 'gateway_refund_id', 'created_at')
    readonly_fields = ('amount_display', 'status_badge', 'reason', 'approved_by', 'gateway_refund_id', 'created_at')

    def amount_display(self, obj):
        return _format_bdt(obj.amount)
    amount_display.short_description = "রিফান্ড পরিমাণ"

    def status_badge(self, obj):
        status_map = {
            'COMPLETED': ('সম্পন্ন (COMPLETED)', '#16a34a'),
            'PENDING': ('পেন্ডিং (PENDING)', '#ea580c'),
            'REJECTED': ('বাতিল (REJECTED)', '#dc2626'),
        }
        text, color = status_map.get(obj.status, (obj.status, '#64748b'))
        return _render_badge(text, color)
    status_badge.short_description = "স্ট্যাটাস"


# =============================================================================
# Inline for Coupon Admin (Usage History)
# =============================================================================

class CouponUsageInline(admin.TabularInline):
    model = CouponUsage
    extra = 0
    can_delete = False
    fields = ('user_display', 'order_link', 'discount_applied_display', 'used_at')
    readonly_fields = ('user_display', 'order_link', 'discount_applied_display', 'used_at')

    def user_display(self, obj):
        return f"{obj.user.email or obj.user.phone}"
    user_display.short_description = "গ্রাহক"

    def order_link(self, obj):
        order_url = reverse('admin:commerce_order_change', args=[obj.order.id])
        return format_html('<a href="{}"><strong>{}</strong></a>', order_url, obj.order.order_number)
    order_link.short_description = "অর্ডার নম্বর"

    def discount_applied_display(self, obj):
        return _format_bdt(obj.discount_applied_amount)
    discount_applied_display.short_description = "ছাড় প্রাপ্ত"


# =============================================================================
# 1. Order Admin (গ্রাহক অর্ডার)
# =============================================================================

@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = (
        'order_number',
        'user_info',
        'order_status_badge',
        'payable_amount_display',
        'payment_method_display',
        'invoice_link_display',
        'completed_at',
        'created_at'
    )
    list_filter = ('order_status', 'currency', 'created_at')
    search_fields = (
        'order_number',
        'user__email',
        'user__phone',
        'user__first_name',
        'user__last_name',
        'utm_source',
        'utm_campaign'
    )
    readonly_fields = ('id', 'order_number', 'completed_at', 'created_at', 'updated_at')
    inlines = [OrderItemInline, PaymentInline, InvoiceInline, RefundInline]
    date_hierarchy = 'created_at'
    ordering = ('-created_at',)
    actions = ['approve_orders', 'reject_orders', 'refund_orders']

    fieldsets = (
        ('অর্ডার পরিচিতি ও গ্রাহক তথ্য', {
            'fields': ('id', 'order_number', 'user', 'order_status')
        }),
        ('আর্থিক বিবরণী', {
            'fields': ('subtotal_amount', 'discount_amount', 'payable_amount', 'currency')
        }),
        ('মার্কেটিং অ্যাট্রিবিউশন ও ট্র্যাকিং', {
            'fields': ('utm_source', 'utm_campaign'),
            'classes': ('collapse',)
        }),
        ('টাইমস্ট্যাম্প ও ইতিহাস', {
            'fields': ('completed_at', 'created_at', 'updated_at')
        }),
    )

    def user_info(self, obj):
        name = f"{obj.user.first_name} {obj.user.last_name or ''}".strip()
        contact = obj.user.email or obj.user.phone or "-"
        if name:
            return format_html('<div><strong>{}</strong><br><span style="color:#64748b; font-size:11px;">{}</span></div>', name, contact)
        return contact
    user_info.short_description = "গ্রাহক"

    def payable_amount_display(self, obj):
        return format_html('<strong>{}</strong>', _format_bdt(obj.payable_amount))
    payable_amount_display.short_description = "প্রদেয় মূল্য"

    def payment_method_display(self, obj):
        p = obj.payments.first()
        if p:
            colors = {
                'bkash': '#E2136E',
                'manual_bkash': '#E2136E',
                'merchant_bkash': '#be185d',
                'nagad': '#F7941D',
                'manual_nagad': '#F7941D',
                'merchant_nagad': '#c2410c',
                'promo_free': '#0d9488',
                'manual_admin': '#4f46e5',
            }
            bg = colors.get(p.gateway, '#475569')
            trx_text = f" ({p.transaction_id})" if p.transaction_id else ""
            label = p.gateway.replace('_', ' ').upper() + trx_text
            return _render_badge(label, bg)
        return mark_safe('<span style="color:#94a3b8;">-</span>')
    payment_method_display.short_description = "পেমেন্ট মাধ্যম"

    def order_status_badge(self, obj):
        status_map = {
            'COMPLETED': ('সম্পন্ন (COMPLETED)', '#16a34a'),
            'PENDING': ('পেন্ডিং (PENDING)', '#ea580c'),
            'PROCESSING': ('প্রক্রিয়াধীন (PROCESSING)', '#0284c7'),
            'REFUNDED': ('রিফান্ডকৃত (REFUNDED)', '#7c3aed'),
            'FAILED': ('ব্যর্থ (FAILED)', '#dc2626'),
            'CANCELLED': ('বাতিল (CANCELLED)', '#64748b'),
        }
        text, color = status_map.get(obj.order_status, (obj.order_status, '#475569'))
        return _render_badge(text, color)
    order_status_badge.short_description = "অর্ডার স্ট্যাটাস"

    def invoice_link_display(self, obj):
        invoice = obj.invoices.first()
        if invoice:
            url = f"/api/v1/orders/{obj.id}/invoice"
            return format_html(
                '<a href="{}" target="_blank" style="background:#2563eb; color:#ffffff; padding:2px 8px; '
                'border-radius:4px; text-decoration:none; font-weight:600; font-size:11px;">📄 {}</a>',
                url, invoice.invoice_number
            )
        return mark_safe('<span style="color:#94a3b8;">অপ্রস্তুত</span>')
    invoice_link_display.short_description = "ইনভয়েস"

    @admin.action(description='✅ নির্বাচিত অর্ডার অনুমোদন করুন (Approve & Unlock E-Books)')
    def approve_orders(self, request, queryset):
        count = 0
        for order in queryset:
            if order.order_status == 'COMPLETED':
                continue
            payment = (
                order.payments.filter(status__in=('PENDING', 'SUBMITTED', 'PROCESSING', 'INITIATED'))
                .order_by('-created_at')
                .first()
                or order.payments.order_by('-created_at').first()
            )
            if not payment:
                payment = Payment.objects.create(
                    order=order,
                    gateway='manual_admin',
                    payment_id=f"ADMIN_{uuid.uuid4().hex[:10].upper()}",
                    amount=order.payable_amount,
                    currency=order.currency,
                    status='PENDING'
                )
            elif payment.status in ('FAILED', 'REJECTED', 'CANCELLED', 'REFUNDED'):
                continue
            trx = payment.transaction_id or f"ORD_{order.order_number}"
            OrderFulfillmentService.fulfill_order(
                payment,
                trx,
                {"approved_by": getattr(request.user, 'email', 'admin'), "admin_action": "order_manual_approve"},
                verified_by=request.user,
            )
            count += 1
        self.message_user(request, f"{count}টি অর্ডার সফলভাবে অনুমোদিত হয়েছে এবং বই শিক্ষার্থীর অ্যাকাউন্টে সক্রিয় হয়েছে।")

    @admin.action(description='❌ নির্বাচিত অর্ডার বাতিল করুন (Reject & Cancel)')
    def reject_orders(self, request, queryset):
        count = 0
        for order in queryset.filter(order_status='PENDING'):
            res = OrderFulfillmentService.cancel_order(
                order,
                request.user,
                "Django Admin থেকে অর্ডার বাতিলকৃত।",
                mode="django_admin",
            )
            if not res.get("already_cancelled"):
                count += 1
        self.message_user(request, f"{count}টি পেন্ডিং অর্ডার বাতিল করা হয়েছে।")

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.action(description='🔄 নির্বাচিত অর্ডার রিফান্ড করুন (Refund & Revoke Access)')
    def refund_orders(self, request, queryset):
        count = 0
        for order in queryset.filter(order_status='COMPLETED'):
            try:
                OrderFulfillmentService.refund_order(
                    order_id=str(order.id),
                    reason="অ্যাডমিন প্যানেল থেকে রিফান্ড প্রক্রিয়া করা হয়েছে।",
                    approved_by=request.user
                )
                count += 1
            except Exception as e:
                self.message_user(request, f"অর্ডার {order.order_number} রিফান্ডে সমস্যা: {str(e)}", level='ERROR')
        self.message_user(request, f"{count}টি অর্ডার সফলভাবে রিফান্ড করা হয়েছে এবং শিক্ষার্থীর বই অ্যাক্সেস প্রত্যাহার করা হয়েছে।")


# =============================================================================
# 2. OrderItem Admin (অর্ডার আইটেম)
# =============================================================================

@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):
    list_display = ('order_link', 'ebook_display', 'unit_price_display', 'final_price_display', 'discount_given_display', 'created_at')
    list_filter = ('order__order_status', 'created_at')
    search_fields = ('order__order_number', 'ebook__title', 'order__user__email', 'order__user__phone')
    readonly_fields = ('id', 'order', 'ebook', 'unit_price', 'final_price', 'created_at')
    date_hierarchy = 'created_at'

    def order_link(self, obj):
        order_url = reverse('admin:commerce_order_change', args=[obj.order.id])
        return format_html('<a href="{}"><strong>{}</strong></a>', order_url, obj.order.order_number)
    order_link.short_description = "অর্ডার নম্বর"

    def ebook_display(self, obj):
        return obj.ebook.title
    ebook_display.short_description = "ই-বুকের নাম"

    def unit_price_display(self, obj):
        return _format_bdt(obj.unit_price)
    unit_price_display.short_description = "একক মূল্য"

    def final_price_display(self, obj):
        return _format_bdt(obj.final_price)
    final_price_display.short_description = "বিক্রয়মূল্য"

    def discount_given_display(self, obj):
        diff = obj.unit_price - obj.final_price
        if diff > Decimal("0.00"):
            return format_html('<span style="color:#16a34a; font-weight:600;">-{}</span>', _format_bdt(diff))
        return "৳0.00"
    discount_given_display.short_description = "ছাড়"


# =============================================================================
# 3. Payment Admin (পেমেন্ট ট্রানজ্যাকশন)
# =============================================================================

@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = (
        'payment_id',
        'order_link',
        'gateway_badge',
        'sender_phone_display',
        'transaction_id',
        'amount_display',
        'status_badge',
        'verified_at',
        'created_at'
    )
    list_filter = ('status', 'gateway', 'created_at')
    search_fields = (
        'payment_id',
        'transaction_id',
        'order__order_number',
        'order__user__email',
        'order__user__phone'
    )
    readonly_fields = ('id', 'created_at', 'verified_at', 'raw_gateway_response_pretty')
    date_hierarchy = 'created_at'
    ordering = ('-created_at',)
    actions = ['approve_payments', 'reject_payments', 'refund_payments']

    fieldsets = (
        ('পেমেন্ট ও অর্ডার বিবরণ', {
            'fields': ('id', 'order', 'gateway', 'payment_id', 'amount', 'currency', 'status')
        }),
        ('ভেরিফিকেশন ও ট্রানজ্যাকশন', {
            'fields': ('transaction_id', 'verified_at', 'created_at')
        }),
        ('গেটওয়ে কাঁচা রেসপন্স', {
            'fields': ('raw_gateway_response_pretty',)
        }),
    )

    def order_link(self, obj):
        order_url = reverse('admin:commerce_order_change', args=[obj.order.id])
        contact = obj.order.user.email or obj.order.user.phone or "-"
        return format_html(
            '<a href="{}"><strong>{}</strong></a><br><span style="color:#64748b; font-size:11px;">{}</span>',
            order_url, obj.order.order_number, contact
        )
    order_link.short_description = "অর্ডার ও গ্রাহক"

    def sender_phone_display(self, obj):
        if obj.raw_gateway_response and isinstance(obj.raw_gateway_response, dict):
            phone = obj.raw_gateway_response.get("sender_phone")
            if phone:
                return format_html('<strong>{}</strong>', phone)
        return "-"
    sender_phone_display.short_description = "প্রেরক মোবাইল"

    def amount_display(self, obj):
        return format_html('<strong>{}</strong>', _format_bdt(obj.amount))
    amount_display.short_description = "পরিমাণ"

    def gateway_badge(self, obj):
        colors = {
            'bkash': '#E2136E',
            'manual_bkash': '#E2136E',
            'merchant_bkash': '#be185d',
            'nagad': '#F7941D',
            'manual_nagad': '#F7941D',
            'merchant_nagad': '#c2410c',
            'promo_free': '#0d9488',
            'manual_admin': '#4f46e5',
        }
        color = colors.get(obj.gateway, '#475569')
        label = obj.gateway.replace('_', ' ').upper()
        return _render_badge(label, color)
    gateway_badge.short_description = "গেটওয়ে / মেথড"

    def status_badge(self, obj):
        status_map = {
            'SUCCESS': ('সফল (SUCCESS)', '#16a34a'),
            'PENDING': ('পেন্ডিং (PENDING)', '#ea580c'),
            'FAILED': ('ব্যর্থ (FAILED)', '#dc2626'),
            'REFUNDED': ('রিফান্ডকৃত (REFUNDED)', '#7c3aed'),
        }
        text, color = status_map.get(obj.status, (obj.status, '#64748b'))
        return _render_badge(text, color)
    status_badge.short_description = "স্ট্যাটাস"

    def raw_gateway_response_pretty(self, obj):
        if not obj.raw_gateway_response:
            return "কোনো তথ্য নেই।"
        pretty_json = json.dumps(obj.raw_gateway_response, indent=2, ensure_ascii=False)
        return format_html(
            '<pre style="background:#0f172a; color:#38bdf8; padding:12px; border-radius:6px; '
            'font-family:monospace; font-size:12px; max-height:300px; overflow-y:auto;">{}</pre>',
            pretty_json
        )
    raw_gateway_response_pretty.short_description = "কাঁচা গেটওয়ে রেসপন্স (JSON)"

    @admin.action(description='✅ নির্বাচিত পেমেন্ট অনুমোদন করুন (Approve & Unlock E-Books)')
    def approve_payments(self, request, queryset):
        count = 0
        for payment in queryset:
            if payment.status in ('PENDING', 'SUBMITTED', 'PROCESSING', 'INITIATED'):
                trx = payment.transaction_id or f"APPR_{uuid.uuid4().hex[:8].upper()}"
                OrderFulfillmentService.fulfill_order(
                    payment,
                    trx,
                    {"approved_by": getattr(request.user, 'email', 'admin'), "admin_action": "manual_approve", "prev_resp": payment.raw_gateway_response},
                    verified_by=request.user,
                )
                count += 1
        self.message_user(request, f"{count}টি পেমেন্ট সফলভাবে অনুমোদিত হয়েছে এবং বই শিক্ষার্থীর লাইব্রেরিতে সক্রিয় হয়েছে।")

    @admin.action(description='❌ নির্বাচিত পেমেন্ট বাতিল করুন (Reject Payment)')
    def reject_payments(self, request, queryset):
        count = 0
        for payment in queryset:
            if payment.status in ('PENDING', 'SUBMITTED', 'PROCESSING', 'INITIATED'):
                res = OrderFulfillmentService.reject_payment(
                    payment,
                    request.user,
                    "Django Admin থেকে পেমেন্ট বাতিলকৃত।",
                    mode="django_admin",
                )
                if not res.get("already_rejected"):
                    count += 1
        self.message_user(request, f"{count}টি পেমেন্ট বাতিল করা হয়েছে।")

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.action(description='🔄 নির্বাচিত সফল পেমেন্ট রিফান্ড করুন (Refund & Revoke)')
    def refund_payments(self, request, queryset):
        count = 0
        for payment in queryset.filter(status='SUCCESS'):
            try:
                OrderFulfillmentService.refund_order(
                    order_id=str(payment.order.id),
                    reason="অ্যাডমিন কর্তৃক পেমেন্ট সেকশন থেকে রিফান্ড।",
                    approved_by=request.user
                )
                count += 1
            except Exception as e:
                self.message_user(request, f"পেমেন্ট {payment.payment_id} রিফান্ডে সমস্যা: {str(e)}", level='ERROR')
        self.message_user(request, f"{count}টি পেমেন্ট রিফান্ড সম্পন্ন হয়েছে এবং সংশ্লিষ্ট বই অ্যাক্সেস বাতিল হয়েছে।")


# =============================================================================
# 4. Invoice Admin (গ্রাহক ইনভয়েস)
# =============================================================================

@admin.register(Invoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = (
        'invoice_number',
        'order_link',
        'customer_info',
        'payment_method_snapshot',
        'account_type_snapshot',
        'receiving_account_number_snapshot',
        'receipt_status',
        'total_amount_display',
        'view_invoice_button',
        'created_at'
    )
    list_filter = ('receipt_status', 'account_type_snapshot', 'payment_method_snapshot', 'created_at')
    search_fields = (
        'invoice_number',
        'order__order_number',
        'transaction_id_snapshot',
        'receiving_account_number_snapshot',
        'user__email',
        'user__phone',
    )
    readonly_fields = (
        'id',
        'invoice_number',
        'order',
        'payment',
        'user',
        'total_amount',
        'receipt_status',
        'payment_method_snapshot',
        'account_type_snapshot',
        'gateway_snapshot',
        'receiving_account',
        'receiving_account_number_snapshot',
        'transaction_id_snapshot',
        'sender_phone_snapshot',
        'verified_at',
        'verified_by_name',
        'refunded_at',
        'refund_reference',
        'refunded_amount',
        'pdf_url',
        'view_invoice_action',
        'created_at',
    )
    date_hierarchy = 'created_at'

    def order_link(self, obj):
        order_url = reverse('admin:commerce_order_change', args=[obj.order.id])
        return format_html('<a href="{}"><strong>{}</strong></a>', order_url, obj.order.order_number)
    order_link.short_description = "অর্ডার নম্বর"

    def customer_info(self, obj):
        name = f"{obj.user.first_name} {obj.user.last_name or ''}".strip()
        contact = obj.user.email or obj.user.phone or "-"
        if name:
            return format_html('{} <br><span style="color:#64748b; font-size:11px;">{}</span>', name, contact)
        return contact
    customer_info.short_description = "গ্রাহক"

    def total_amount_display(self, obj):
        return format_html('<strong>{}</strong>', _format_bdt(obj.total_amount))
    total_amount_display.short_description = "ইনভয়েস মূল্য"

    def view_invoice_button(self, obj):
        url = f"/api/v1/orders/{obj.order_id}/invoice"
        return format_html(
            '<a href="{}" target="_blank" style="background:#2563eb; color:#ffffff; padding:4px 10px; '
            'border-radius:4px; text-decoration:none; font-weight:bold; font-size:11px; display:inline-block;">'
            '📄 ইনভয়েস দেখুন / প্রিন্ট</a>',
            url
        )
    view_invoice_button.short_description = "প্রিন্ট ও ভিউ"

    def view_invoice_action(self, obj):
        url = f"/api/v1/orders/{obj.order_id}/invoice"
        return format_html(
            '<a href="{}" target="_blank" style="background:#2563eb; color:#ffffff; padding:6px 14px; '
            'border-radius:6px; text-decoration:none; font-weight:bold; font-size:13px; display:inline-block;">'
            '📄 নতুন উইন্ডোতে অফিসিয়াল ইনভয়েস দেখুন ও প্রিন্ট করুন</a>',
            url
        )
    view_invoice_action.short_description = "ইনভয়েস লিংক"

    def has_delete_permission(self, request, obj=None):
        return False


# =============================================================================
# 5. Refund Admin (পেমেন্ট রিফান্ড)
# =============================================================================

@admin.register(Refund)
class RefundAdmin(admin.ModelAdmin):
    list_display = (
        'order_link',
        'payment_link',
        'amount_display',
        'status_badge',
        'reason',
        'approved_by_display',
        'gateway_refund_id',
        'created_at'
    )
    list_filter = ('status', 'created_at')
    search_fields = ('order__order_number', 'gateway_refund_id', 'order__user__email', 'reason')
    readonly_fields = ('id', 'created_at', 'gateway_refund_id', 'approved_by')
    date_hierarchy = 'created_at'

    def order_link(self, obj):
        order_url = reverse('admin:commerce_order_change', args=[obj.order.id])
        return format_html('<a href="{}"><strong>{}</strong></a>', order_url, obj.order.order_number)
    order_link.short_description = "অর্ডার নম্বর"

    def payment_link(self, obj):
        p_url = reverse('admin:commerce_payment_change', args=[obj.payment.id])
        return format_html('<a href="{}">{}</a>', p_url, obj.payment.payment_id)
    payment_link.short_description = "পেমেন্ট রেকর্ড"

    def amount_display(self, obj):
        return format_html('<strong>{}</strong>', _format_bdt(obj.amount))
    amount_display.short_description = "রিফান্ড পরিমাণ"

    def status_badge(self, obj):
        status_map = {
            'COMPLETED': ('সম্পন্ন (COMPLETED)', '#16a34a'),
            'PENDING': ('পেন্ডিং (PENDING)', '#ea580c'),
            'REJECTED': ('বাতিল (REJECTED)', '#dc2626'),
        }
        text, color = status_map.get(obj.status, (obj.status, '#64748b'))
        return _render_badge(text, color)
    status_badge.short_description = "স্ট্যাটাস"

    def approved_by_display(self, obj):
        if obj.approved_by:
            return obj.approved_by.email or obj.approved_by.phone
        return "-"
    approved_by_display.short_description = "অনুমোদনকারী"

    def save_model(self, request, obj, form, change):
        from django.db import models as dj_models, transaction
        from django.core.exceptions import ValidationError

        if not obj.approved_by_id:
            obj.approved_by = request.user
        if not obj.gateway_refund_id:
            obj.gateway_refund_id = f"REF_{uuid.uuid4().hex[:8].upper()}"

        with transaction.atomic():
            order = Order.objects.select_for_update().get(id=obj.order_id)
            payment = Payment.objects.select_for_update().filter(id=obj.payment_id).first() if obj.payment_id else None

            if obj.status in ('COMPLETED', 'PENDING'):
                existing_reserved = (
                    Refund.objects.filter(order=order, status__in=('COMPLETED', 'PENDING'))
                    .exclude(id=obj.id)
                    .aggregate(s=dj_models.Sum('amount'))['s']
                    or Decimal("0.00")
                )
                if existing_reserved + (obj.amount or Decimal("0.00")) > order.payable_amount:
                    raise ValidationError("সর্বমোট রিফান্ডের পরিমাণ অর্ডারের প্রদেয় মূল্যের চেয়ে বেশি হতে পারবে না।")

            super().save_model(request, obj, form, change)

            if obj.status == 'COMPLETED':
                now = timezone.now()
                existing_completed = (
                    Refund.objects.filter(order=order, status='COMPLETED')
                    .exclude(id=obj.id)
                    .aggregate(s=dj_models.Sum('amount'))['s']
                    or Decimal("0.00")
                )
                cumulative_refunded = existing_completed + (obj.amount or Decimal("0.00"))
                is_full_refund = cumulative_refunded >= order.payable_amount

                if is_full_refund:
                    if order.order_status != 'REFUNDED':
                        order.order_status = 'REFUNDED'
                        order.save(update_fields=['order_status'])
                    if payment and payment.status != 'REFUNDED':
                        payment.status = 'REFUNDED'
                        payment.save(update_fields=['status'])
                    from apps.ebooks.models import BookEntitlement
                    BookEntitlement.objects.filter(order=order, user=order.user).update(
                        status='REVOKED',
                        revoked_at=now,
                    )

                OrderFulfillmentService.create_or_update_receipt_for_payment(
                    order,
                    payment,
                    receipt_status='REFUNDED' if is_full_refund else 'PARTIALLY_REFUNDED',
                    refunded_amount=cumulative_refunded,
                    refund_reference=obj.gateway_refund_id,
                    refunded_at=now,
                )

                from apps.commerce.commission_services import CommissionService
                CommissionService.reverse_for_order(
                    order=order,
                    reason=obj.reason or "Django Admin রিফান্ড সম্পন্ন",
                    actor=request.user,
                    partial_refund_amount=None if is_full_refund else obj.amount,
                )

                from apps.commerce.accounting import post_refund_issued_entry
                post_refund_issued_entry(order, payment, obj, actor=request.user)

    def has_delete_permission(self, request, obj=None):
        return False


# =============================================================================
# 6. Coupon Admin (ডিসকাউন্ট কুপন)
# =============================================================================

@admin.register(Coupon)
class CouponAdmin(admin.ModelAdmin):
    list_display = (
        'code',
        'discount_badge',
        'min_order_amount_display',
        'max_discount_cap_display',
        'usage_progress',
        'validity_badge',
        'is_active',
        'created_at'
    )
    list_filter = ('discount_type', 'is_active', 'valid_from', 'valid_until')
    search_fields = ('code',)
    ordering = ('-created_at',)
    inlines = [CouponUsageInline]
    actions = ['activate_coupons', 'deactivate_coupons']

    fieldsets = (
        ('কুপন কোড ও ছাড়ের নিয়ম', {
            'fields': ('code', 'discount_type', 'discount_value', 'max_discount_cap', 'min_order_amount')
        }),
        ('ব্যবহারের সীমা ও শর্তাবলী', {
            'fields': ('usage_limit_total', 'usage_limit_per_user', 'is_active')
        }),
        ('মেয়াদকাল', {
            'fields': ('valid_from', 'valid_until')
        }),
    )

    def discount_badge(self, obj):
        if obj.discount_type == 'PERCENTAGE':
            text = f"{obj.discount_value}% ছাড়"
            bg = "#0284c7"
        else:
            text = f"৳{obj.discount_value} ছাড়"
            bg = "#059669"
        return _render_badge(text, bg)
    discount_badge.short_description = "ছাড়ের হার"

    def min_order_amount_display(self, obj):
        return _format_bdt(obj.min_order_amount)
    min_order_amount_display.short_description = "সর্বনিম্ন অর্ডার"

    def max_discount_cap_display(self, obj):
        if obj.max_discount_cap:
            return _format_bdt(obj.max_discount_cap)
        return "সীমাহীন"
    max_discount_cap_display.short_description = "সর্বোচ্চ ক্যাপ"

    def usage_progress(self, obj):
        count = obj.usages.count()
        total = obj.usage_limit_total
        total_str = str(total) if total else "অসীম"
        return format_html('<strong>{}</strong> / {} বার', count, total_str)
    usage_progress.short_description = "ব্যবহারের অগ্রগতি"

    def validity_badge(self, obj):
        now = timezone.now()
        if not obj.is_active:
            return _render_badge("নিষ্ক্রিয় (Inactive)", "#64748b")
        elif obj.valid_from > now:
            return _render_badge("আসন্ন (Upcoming)", "#f59e0b")
        elif obj.valid_until < now:
            return _render_badge("মেয়াদোত্তীর্ণ (Expired)", "#dc2626")
        else:
            return _render_badge("চলমান (Active)", "#16a34a")
    validity_badge.short_description = "মেয়াদ স্ট্যাটাস"

    @admin.action(description='✅ নির্বাচিত কুপন সক্রিয় করুন (Activate)')
    def activate_coupons(self, request, queryset):
        count = queryset.update(is_active=True)
        self.message_user(request, f"{count}টি কুপন সক্রিয় করা হয়েছে।")

    @admin.action(description='❌ নির্বাচিত কুপন নিষ্ক্রিয় করুন (Deactivate)')
    def deactivate_coupons(self, request, queryset):
        count = queryset.update(is_active=False)
        self.message_user(request, f"{count}টি কুপন নিষ্ক্রিয় করা হয়েছে।")


# =============================================================================
# 7. CouponReservation Admin (কুপন স্লট লক)
# =============================================================================

@admin.register(CouponReservation)
class CouponReservationAdmin(admin.ModelAdmin):
    list_display = (
        'coupon_code_display',
        'user_info',
        'reserved_until',
        'reservation_status_badge',
        'created_at'
    )
    list_filter = ('reserved_until', 'created_at')
    search_fields = ('coupon__code', 'user__email', 'user__phone')
    readonly_fields = ('id', 'coupon', 'user', 'reserved_until', 'created_at')
    date_hierarchy = 'created_at'
    actions = ['clear_expired_reservations']

    def coupon_code_display(self, obj):
        return format_html('<strong>{}</strong>', obj.coupon.code)
    coupon_code_display.short_description = "কুপন কোড"

    def user_info(self, obj):
        return obj.user.email or obj.user.phone
    user_info.short_description = "গ্রাহক"

    def reservation_status_badge(self, obj):
        if obj.reserved_until > timezone.now():
            return _render_badge("🔒 লক সংরক্ষিত (Active)", "#ea580c")
        return _render_badge("⏰ মেয়াদোত্তীর্ণ (Expired)", "#64748b")
    reservation_status_badge.short_description = "রিজার্ভেশন স্ট্যাটাস"

    @admin.action(description='🧹 মেয়াদোত্তীর্ণ রিজার্ভেশন মুছে ফেলুন (Release Expired Locks)')
    def clear_expired_reservations(self, request, queryset):
        expired = queryset.filter(reserved_until__lte=timezone.now())
        count = expired.count()
        expired.delete()
        self.message_user(request, f"{count}টি মেয়াদোত্তীর্ণ কুপন স্লট লক অবমুক্ত করা হয়েছে।")


# =============================================================================
# 8. CouponUsage Admin (কুপন ব্যবহার হিস্ট্রি)
# =============================================================================

@admin.register(CouponUsage)
class CouponUsageAdmin(admin.ModelAdmin):
    list_display = (
        'coupon_code_display',
        'user_info',
        'order_link',
        'discount_applied_display',
        'used_at'
    )
    list_filter = ('coupon', 'used_at')
    search_fields = ('coupon__code', 'user__email', 'user__phone', 'order__order_number')
    readonly_fields = ('id', 'coupon', 'user', 'order', 'discount_applied_amount', 'used_at')
    date_hierarchy = 'used_at'

    def coupon_code_display(self, obj):
        return format_html('<strong>{}</strong>', obj.coupon.code)
    coupon_code_display.short_description = "কুপন কোড"

    def user_info(self, obj):
        return obj.user.email or obj.user.phone
    user_info.short_description = "গ্রাহক"

    def order_link(self, obj):
        order_url = reverse('admin:commerce_order_change', args=[obj.order.id])
        return format_html('<a href="{}"><strong>{}</strong></a>', order_url, obj.order.order_number)
    order_link.short_description = "অর্ডার নম্বর"

    def discount_applied_display(self, obj):
        return format_html('<span style="color:#16a34a; font-weight:600;">{}</span>', _format_bdt(obj.discount_applied_amount))
    discount_applied_display.short_description = "ছাড় প্রয়োগ"

    def has_delete_permission(self, request, obj=None):
        return False


# =============================================================================
# 9. Referral Partner, Tracking & Commission Ledger Admin (Phase 1)
# =============================================================================

@admin.register(ReferralPartner)
class ReferralPartnerAdmin(admin.ModelAdmin):
    list_display = ('display_name', 'partner_code', 'partner_type', 'default_commission_type', 'default_commission_rate', 'status', 'created_at')
    list_filter = ('status', 'partner_type', 'default_commission_type')
    search_fields = ('display_name', 'partner_code', 'phone', 'email', 'organization_name')
    readonly_fields = ('id', 'created_at', 'updated_at')


@admin.register(PartnerApplication)
class PartnerApplicationAdmin(admin.ModelAdmin):
    list_display = ('full_name', 'applicant_type', 'organization_or_pen_name', 'phone', 'status', 'created_at')
    list_filter = ('status', 'applicant_type', 'created_at')
    search_fields = ('full_name', 'email', 'phone', 'organization_or_pen_name', 'expertise_or_genre')
    readonly_fields = ('id', 'created_at', 'updated_at', 'reviewed_at')


@admin.register(ReferralClick)
class ReferralClickAdmin(admin.ModelAdmin):
    list_display = ('partner', 'visitor_token', 'landing_path', 'attributed_user', 'created_at')
    list_filter = ('partner', 'created_at')
    search_fields = ('partner__partner_code', 'visitor_token', 'landing_path')
    readonly_fields = ('id', 'created_at')


@admin.register(UserReferralAttribution)
class UserReferralAttributionAdmin(admin.ModelAdmin):
    list_display = ('user', 'partner', 'attribution_window_days', 'attributed_at', 'expires_at')
    list_filter = ('partner', 'attributed_at')
    search_fields = ('user__email', 'user__phone', 'partner__partner_code')
    readonly_fields = ('id', 'attributed_at')


@admin.register(PartnerPayout)
class PartnerPayoutAdmin(admin.ModelAdmin):
    list_display = ('payout_reference', 'partner', 'total_amount', 'payment_method', 'status', 'paid_at', 'created_at')
    list_filter = ('status', 'payment_method', 'created_at')
    search_fields = ('payout_reference', 'partner__partner_code', 'partner__display_name', 'transaction_reference')
    readonly_fields = ('id', 'created_at')


@admin.register(CommissionRecord)
class CommissionRecordAdmin(admin.ModelAdmin):
    list_display = ('order', 'partner', 'coupon', 'attribution_source', 'calculation_basis', 'commission_amount', 'status', 'cooling_off_until', 'created_at')
    list_filter = ('status', 'attribution_source', 'calculation_basis', 'created_at')
    search_fields = ('order__order_number', 'partner__partner_code', 'partner__display_name', 'coupon__code')
    readonly_fields = ('id', 'order', 'created_at', 'updated_at')

    def has_delete_permission(self, request, obj=None):
        if obj and obj.status in ('APPROVED', 'PAYABLE', 'PAID'):
            return False
        return super().has_delete_permission(request, obj)


@admin.register(CommissionAdjustment)
class CommissionAdjustmentAdmin(admin.ModelAdmin):
    list_display = ('commission_record', 'partner', 'adjustment_type', 'amount_delta', 'previous_status', 'new_status', 'actor', 'created_at')
    list_filter = ('adjustment_type', 'created_at')
    search_fields = ('partner__partner_code', 'reason')
    readonly_fields = ('id', 'commission_record', 'partner', 'adjustment_type', 'amount_delta', 'previous_status', 'new_status', 'reason', 'actor', 'payout', 'created_at')

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(PaymentReceivingAccount)
class PaymentReceivingAccountAdmin(admin.ModelAdmin):
    list_display = ('method', 'account_number', 'account_type', 'label', 'is_active', 'activated_at', 'deactivated_at', 'updated_at')
    list_filter = ('method', 'account_type', 'is_active')
    search_fields = ('account_number', 'label', 'notes')
    readonly_fields = ('id', 'created_at', 'updated_at')

    def has_delete_permission(self, request, obj=None):
        # Historical receiving accounts must not be deleted once referenced or used
        if obj and obj.payments.exists():
            return False
        return super().has_delete_permission(request, obj)


@admin.register(PaymentReceivingAccountPeriod)
class PaymentReceivingAccountPeriodAdmin(admin.ModelAdmin):
    list_display = ('account', 'activated_at', 'deactivated_at', 'activated_by', 'deactivated_by', 'reason')
    list_filter = ('account__method', 'activated_at')
    search_fields = ('account__account_number', 'reason')
    readonly_fields = ('id', 'created_at')

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(PaymentQRCode)
class PaymentQRCodeAdmin(admin.ModelAdmin):
    list_display = (
        'gateway_key',
        'method',
        'account_type',
        'receiving_account_number_snapshot',
        'is_active',
        'is_enabled',
        'mime_type',
        'width',
        'height',
        'uploaded_by',
        'updated_at',
    )
    list_filter = ('gateway_key', 'method', 'account_type', 'is_active', 'is_enabled')
    search_fields = ('gateway_key', 'receiving_account_number_snapshot', 'title', 'original_filename')
    readonly_fields = ('id', 'sha256_hash', 'storage_key', 'created_at', 'updated_at')

    def has_delete_permission(self, request, obj=None):
        if obj and obj.payments.exists():
            return False
        return super().has_delete_permission(request, obj)


@admin.register(Account)
class AccountAdmin(admin.ModelAdmin):
    list_display = ('code', 'name', 'account_type', 'normal_balance', 'is_system', 'is_active')
    list_filter = ('account_type', 'normal_balance', 'is_system', 'is_active')
    search_fields = ('code', 'name')
    ordering = ('code',)

    def has_delete_permission(self, request, obj=None):
        if obj and (obj.is_system or obj.journal_lines.exists()):
            return False
        return super().has_delete_permission(request, obj)


@admin.register(FinancialPeriod)
class FinancialPeriodAdmin(admin.ModelAdmin):
    list_display = ('period_key', 'start_date', 'end_date', 'status', 'closed_at', 'closed_by')
    list_filter = ('status',)
    search_fields = ('period_key', 'notes')
    readonly_fields = ('id', 'closing_snapshot', 'closed_at', 'closed_by', 'created_at', 'updated_at')

    def has_delete_permission(self, request, obj=None):
        return False


class JournalLineInline(admin.TabularInline):
    model = JournalLine
    extra = 0
    can_delete = False
    readonly_fields = ('account', 'debit', 'credit', 'memo')


@admin.register(JournalEntry)
class JournalEntryAdmin(admin.ModelAdmin):
    list_display = ('entry_number', 'entry_date', 'period', 'source_type', 'source_id', 'is_adjusting', 'created_at')
    list_filter = ('source_type', 'is_adjusting', 'period')
    search_fields = ('entry_number', 'source_id', 'idempotency_key', 'description')
    readonly_fields = ('id', 'entry_number', 'entry_date', 'period', 'source_type', 'source_id', 'idempotency_key', 'description', 'is_adjusting', 'currency', 'fx_rate_snapshot', 'order', 'payment', 'refund', 'payout', 'posted_by', 'created_at')
    inlines = [JournalLineInline]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class SettlementStatementRowInline(admin.TabularInline):
    model = SettlementStatementRow
    extra = 0
    can_delete = False
    readonly_fields = ('row_number', 'transaction_id', 'receiving_account_number', 'gross_amount', 'fee_amount', 'net_amount', 'match_status', 'matched_payment', 'discrepancy_notes')


@admin.register(SettlementBatch)
class SettlementBatchAdmin(admin.ModelAdmin):
    list_display = ('batch_reference', 'gateway', 'statement_date', 'total_rows', 'matched_count', 'discrepancy_count', 'status', 'created_at')
    list_filter = ('gateway', 'status', 'statement_date')
    search_fields = ('batch_reference', 'filename', 'file_sha256')
    readonly_fields = ('id', 'batch_reference', 'file_sha256', 'created_at')
    inlines = [SettlementStatementRowInline]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(RiskAlert)
class RiskAlertAdmin(admin.ModelAdmin):
    list_display = ('alert_type', 'severity', 'risk_score', 'status', 'user', 'order', 'ip_address', 'created_at')
    list_filter = ('alert_type', 'severity', 'status', 'created_at')
    search_fields = ('user__email', 'order__order_number', 'ip_address', 'review_notes')
    readonly_fields = ('id', 'signal_payload', 'created_at', 'reviewed_at')


@admin.register(IncomingSmsPayment)
class IncomingSmsPaymentAdmin(admin.ModelAdmin):
    list_display = (
        'provider_badge', 'trx_id', 'amount_display', 'payer_phone',
        'receiver_number', 'status_badge', 'matched_order', 'created_at',
    )
    list_filter = ('status', 'provider', 'created_at')
    search_fields = ('trx_id', 'payer_phone', 'receiver_number', 'raw_sms', 'matched_order__order_number')
    readonly_fields = (
        'id', 'provider', 'sender_id', 'receiver_number', 'trx_id', 'amount',
        'payer_phone', 'reference_text', 'raw_sms', 'matched_payment', 'matched_order',
        'matched_at', 'received_at', 'webhook_ip', 'device_id', 'parse_notes', 'created_at',
    )

    def provider_badge(self, obj):
        color = '#E2136E' if obj.provider == 'BKASH' else ('#F7941D' if obj.provider == 'NAGAD' else '#64748b')
        return _render_badge(obj.provider, color)
    provider_badge.short_description = "প্রোভাইডার"

    def amount_display(self, obj):
        return _format_bdt(obj.amount)
    amount_display.short_description = "পরিমাণ"

    def status_badge(self, obj):
        colors = {
            'MATCHED': '#16a34a',
            'UNUSED': '#2563eb',
            'UNPARSED': '#d97706',
            'IGNORED': '#64748b',
        }
        return _render_badge(obj.status, colors.get(obj.status, '#475569'))
    status_badge.short_description = "স্ট্যাটাস"

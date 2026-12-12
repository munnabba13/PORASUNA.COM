# PORASUNA — Complete API Endpoint Inventory (`API_ENDPOINT_INVENTORY.md`)

> **Verified Totals:** **353 Django Ninja REST Endpoints** under `/api/v1` + **6 Root URL Dispatch Rules** (`config/urls.py`)  
> **Note:** Counts include intentional route aliases registered for backwards-compatibility (`@router` stacked decorators).  
> **Digital & Smart Meter Endpoints:** `0` (`Not Implemented`).

---

## 1. Root Django URL Routes (`porasuna.com/apps/api/config/urls.py`)

| Method | Root Path | Handler | Purpose | Auth |
| :--- | :--- | :--- | :--- | :--- |
| `*` | `/admin/` | Django `admin.site.urls` | Built-in Django ORM Administration panel | Django Staff Session |
| `*` | `/api/v1/` | `config.api.api.urls` | Unified Django Ninja v1.0.0 REST API (`/api/v1/docs`) | Mixed (Public / JWT / Cookie / Capability) |
| `GET` | `/health/ready` | `core_platform.health.ready` | Container/load-balancer readiness alias | Public |
| `GET` | `/health/live` | `core_platform.health.live` | Container/load-balancer liveness alias | Public |
| `GET` | `/static/*` | `django.views.static.serve` | Django static fallback assets (`STATIC_ROOT`) | Public |
| `GET` | `/media/*` | `django.views.static.serve` | Uploaded public media (covers; **never** `/data/`) | Public |

---

## 2. Endpoint Distribution by Router File

| Router Source File | Endpoints | Domain |
| :--- | :---: | :--- |
| `apps/api/apps/commerce/api.py` | 102 | Cart, Checkout, bKash/Nagad/Manual MFS, QR Vault, Refunds, Ledger, Recon & Fraud |
| `apps/api/apps/commerce/commission_api.py` | 13 | Referral Partners, Click Attribution, Commission Ledger & Payout Batches |
| `apps/api/apps/core_platform/api.py` | 30 | Core Platform, Health, Public CMS, Audit Logs & Outbox |
| `apps/api/apps/ebooks/api.py` | 80 | E-Books, Combos, Dual Storage, DRM Streams, Reader Progress & TTS |
| `apps/api/apps/marketing/api.py` | 21 | Marketing Campaigns, Meta CAPI / Pixel Sync & ROAS BI |
| `apps/api/apps/users_auth/routers/admin_devices.py` | 8 | Admin Device Registry & Conflicts |
| `apps/api/apps/users_auth/routers/admin_otp.py` | 12 | Admin OTP Audit & Settings |
| `apps/api/apps/users_auth/routers/admin_resets.py` | 7 | Admin Support Device Reset Execution & History |
| `apps/api/apps/users_auth/routers/admin_roles.py` | 16 | Admin Dynamic RBAC Roles & Capabilities Matrix |
| `apps/api/apps/users_auth/routers/admin_sessions.py` | 10 | Admin Active Session & Token Revocation |
| `apps/api/apps/users_auth/routers/admin_staff_groups.py` | 18 | Admin Staff Profiles & Django Groups |
| `apps/api/apps/users_auth/routers/admin_users.py` | 9 | Admin User Governance |
| `apps/api/apps/users_auth/routers/auth.py` | 27 | Customer Auth, OTP, OAuth, TOTP, Devices & Profile |
| **Total `/api/v1` Endpoints** | **353** | Across 5 active Django apps |

---

## `apps/api/apps/commerce/api.py` (102 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/coupon-reservations` | `admin_list_coupon_reservations_endpoint` (`L3841`) | Staff + Capability (`orders.view_order_details`) |
| `POST` | `/api/v1/admin/coupon-reservations` | `admin_create_coupon_reservation_endpoint` (`L3911`) | Staff + Capability (`orders.manage_all`) |
| `POST` | `/api/v1/admin/coupon-reservations/clear-expired` | `admin_clear_expired_coupon_reservations_endpoint` (`L3876`) | Staff + Capability (`orders.manage_all`) |
| `GET` | `/api/v1/admin/coupon-reservations/options` | `admin_coupon_reservation_options_endpoint` (`L3887`) | Staff + Capability (`orders.view_order_details`) |
| `DELETE` | `/api/v1/admin/coupon-reservations/{reservation_id}` | `admin_release_coupon_reservation_endpoint` (`L3969`) | Staff + Capability (`orders.manage_all`) |
| `POST` | `/api/v1/admin/coupon-reservations/{reservation_id}/extend` | `admin_extend_coupon_reservation_endpoint` (`L3953`) | Staff + Capability (`orders.manage_all`) |
| `GET` | `/api/v1/admin/coupon-usages` | `admin_list_coupon_usages_endpoint` (`L3529`) | Staff + Capability (`orders.view_order_details`) |
| `POST` | `/api/v1/admin/coupon-usages` | `admin_create_coupon_usage_endpoint` (`L3608`) | Staff + Capability (`orders.manage_all`) |
| `GET` | `/api/v1/admin/coupon-usages/options` | `admin_coupon_usages_options_endpoint` (`L3571`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/coupon-usages/{usage_id}` | `admin_delete_coupon_usage_endpoint` (`L3657`) | Staff + Capability (`orders.manage_all`) |
| `GET` | `/api/v1/admin/coupons` | `admin_list_coupons_endpoint` (`L2854`) | Staff + Capability (`orders.view_order_details`) |
| `POST` | `/api/v1/admin/coupons` | `admin_create_coupon_endpoint` (`L2951`) | Staff + Capability (`orders.manage_all`) |
| `POST` | `/api/v1/admin/coupons/bulk-action` | `admin_bulk_coupons_endpoint` (`L3007`) | Staff + Capability (`orders.manage_all`) |
| `GET` | `/api/v1/admin/coupons/options` | `admin_coupon_options_endpoint` (`L2816`) | Staff + Capability (`orders.view_order_details`) |
| `DELETE` | `/api/v1/admin/coupons/{coupon_id}` | `admin_delete_coupon_endpoint` (`L3141`) | Staff + Capability (`orders.manage_all`) |
| `PATCH` | `/api/v1/admin/coupons/{coupon_id}` | `admin_update_coupon_endpoint` (`L3031`) | Staff + Capability (`orders.manage_all`) |
| `POST` | `/api/v1/admin/coupons/{coupon_id}/toggle` | `admin_toggle_coupon_endpoint` (`L3125`) | Staff + Capability (`orders.manage_all`) |
| `GET` | `/api/v1/admin/coupons/{coupon_id}/usages` | `admin_coupon_detail_usages_endpoint` (`L3102`) | Staff + Capability (`orders.view_order_details`) |
| `GET` | `/api/v1/admin/finance/accounts` | `admin_finance_accounts_endpoint` (`L4562`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/config` | `admin_get_finance_config_endpoint` (`L3986`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/finance/config` | `admin_save_finance_config_endpoint` (`L3994`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/coupons` | `admin_finance_coupons_endpoint` (`L4073`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/currency-rates` | `admin_get_currency_fx_rates_endpoint` (`L4837`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/finance/currency-rates` | `admin_update_currency_fx_rates_endpoint` (`L4846`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/gateways` | `admin_finance_gateways_endpoint` (`L4166`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/journal` | `admin_finance_journal_endpoint` (`L4585`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/finance/journal/adjust` | `admin_finance_journal_adjust_endpoint` (`L4636`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/finance/ledger/backfill` | `admin_finance_ledger_backfill_endpoint` (`L4700`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/periods` | `admin_finance_periods_endpoint` (`L4677`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/finance/periods/{period_key}/close` | `admin_finance_period_close_endpoint` (`L4685`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/products` | `admin_finance_products_endpoint` (`L4028`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/receiving-accounts` | `admin_finance_receiving_accounts_endpoint` (`L4294`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/receiving-accounts/{account_id}/transactions` | `admin_finance_receiving_account_transactions_endpoint` (`L4433`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/reconciliation/batches` | `admin_finance_reconciliation_batches_endpoint` (`L4747`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/reconciliation/batches/{batch_id}` | `admin_finance_reconciliation_batch_detail_endpoint` (`L4763`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/finance/reconciliation/import` | `admin_finance_reconciliation_import_endpoint` (`L4718`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/finance/reconciliation/rows/{row_id}/resolve` | `admin_finance_reconciliation_row_resolve_endpoint` (`L4771`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/refunds` | `admin_finance_refunds_endpoint` (`L4120`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/risk-alerts` | `admin_list_risk_alerts_endpoint` (`L4805`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/finance/risk-alerts/{alert_id}/review` | `admin_review_risk_alert_endpoint` (`L4822`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/statements` | `admin_finance_statements_endpoint` (`L4216`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/summary` | `admin_financial_summary_endpoint` (`L4010`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/finance/trial-balance` | `admin_finance_trial_balance_endpoint` (`L4571`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/gateways/capabilities` | `admin_gateway_capabilities_endpoint` (`L4797`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/invoices` | `admin_list_invoices_endpoint` (`L2635`) | Staff + Capability (`orders.view_order_details`) |
| `POST` | `/api/v1/admin/invoices` | `admin_create_invoice_endpoint` (`L2732`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/invoices/options` | `admin_invoices_options_endpoint` (`L2713`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/invoices/{invoice_id}` | `admin_delete_invoice_endpoint` (`L2798`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/manual-payments/accounts` | `admin_list_manual_receiving_accounts_endpoint` (`L1986`) | Staff + Capability (`orders.view_order_details`) |
| `POST` | `/api/v1/admin/manual-payments/accounts` | `admin_save_manual_receiving_account_endpoint` (`L1993`) | Staff + Capability (`settings.system_configuration`) |
| `POST` | `/api/v1/admin/manual-payments/accounts/{account_id}/activate` | `admin_reactivate_manual_receiving_account_endpoint` (`L2016`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/manual-payments/qr` | `admin_list_payment_qr_codes_endpoint` (`L2075`) | Staff + Capability (`orders.view_order_details`) |
| `POST` | `/api/v1/admin/manual-payments/qr` | `admin_upload_payment_qr_code_endpoint` (`L2086`) | Staff + Capability (`settings.system_configuration`) |
| `DELETE` | `/api/v1/admin/manual-payments/qr/{qr_id}` | `admin_delete_payment_qr_code_endpoint` (`L2152`) | Staff + Capability (`settings.system_configuration`) |
| `PATCH` | `/api/v1/admin/manual-payments/qr/{qr_id}` | `admin_update_payment_qr_code_endpoint` (`L2130`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/manual-payments/qr/{qr_id}/image` | `admin_preview_payment_qr_image_endpoint` (`L2172`) | Staff + Capability (`orders.view_order_details`) |
| `PATCH` | `/api/v1/admin/manual-payments/settings` | `admin_toggle_manual_payment_settings_endpoint` (`L2039`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/order-items` | `admin_list_order_items_endpoint` (`L3668`) | Staff + Capability (`orders.view_order_details`) |
| `POST` | `/api/v1/admin/order-items` | `admin_create_order_item_endpoint` (`L3749`) | Staff + Capability (`orders.manage_all`) |
| `GET` | `/api/v1/admin/order-items/options` | `admin_order_items_options_endpoint` (`L3713`) | Staff + Capability (`orders.view_order_details`) |
| `DELETE` | `/api/v1/admin/order-items/{item_id}` | `admin_delete_order_item_endpoint` (`L3821`) | Staff + Capability (`orders.manage_all`) |
| `PATCH` | `/api/v1/admin/order-items/{item_id}` | `admin_update_order_item_endpoint` (`L3797`) | Staff + Capability (`orders.manage_all`) |
| `GET` | `/api/v1/admin/orders` | `admin_list_orders_endpoint` (`L1355`) | Staff + Capability (`orders.view_order_details`) |
| `POST` | `/api/v1/admin/orders` | `admin_create_order_endpoint` (`L1623`) | Staff + Capability (`orders.manage_all`) |
| `POST` | `/api/v1/admin/orders/bulk-action` | `admin_bulk_orders_endpoint` (`L1796`) | Staff + Capability (`admin capability`) |
| `GET` | `/api/v1/admin/orders/options` | `admin_orders_options_endpoint` (`L1568`) | Staff + Capability (`orders.view_order_details`) |
| `PATCH` | `/api/v1/admin/orders/{order_id}` | `admin_update_order_endpoint` (`L1886`) | Staff + Capability (`orders.manage_all`) |
| `POST` | `/api/v1/admin/orders/{order_id}/approve` | `admin_approve_order_endpoint` (`L1916`) | Staff + Capability (`orders.manage_all`) |
| `POST` | `/api/v1/admin/orders/{order_id}/cancel` | `admin_cancel_order_endpoint` (`L1964`) | Staff + Capability (`orders.manage_all`) |
| `POST` | `/api/v1/admin/orders/{order_id}/refund` | `admin_refund_endpoint` (`L1302`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/payments` | `admin_list_payments_endpoint` (`L2184`) | Staff + Capability (`orders.view_order_details`) |
| `POST` | `/api/v1/admin/payments/bulk-action` | `admin_bulk_payments_endpoint` (`L2321`) | Staff + Capability (`finance.view_and_refund`, `orders.manage_all`) |
| `POST` | `/api/v1/admin/payments/reconcile-pending` | `admin_reconcile_pending_payments_endpoint` (`L2402`) | Staff + Capability (`orders.manage_all`) |
| `POST` | `/api/v1/admin/payments/{payment_id}/approve` | `admin_approve_payment_endpoint` (`L2458`) | Staff + Capability (`orders.manage_all`) |
| `POST` | `/api/v1/admin/payments/{payment_id}/query-gateway` | `admin_query_payment_gateway_endpoint` (`L2442`) | Staff + Capability (`orders.view_order_details`) |
| `POST` | `/api/v1/admin/payments/{payment_id}/recover` | `admin_recover_payment_endpoint` (`L2522`) | Staff + Capability (`orders.manage_all`) |
| `POST` | `/api/v1/admin/payments/{payment_id}/reject` | `admin_reject_payment_endpoint` (`L2499`) | Staff + Capability (`orders.manage_all`) |
| `GET` | `/api/v1/admin/refunds` | `admin_list_refunds_endpoint` (`L3154`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/refunds` | `admin_create_refund_endpoint` (`L3304`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/refunds/options` | `admin_refunds_options_endpoint` (`L3284`) | Staff + Capability (`finance.view_and_refund`) |
| `DELETE` | `/api/v1/admin/refunds/{refund_id}` | `admin_delete_refund_endpoint` (`L3512`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/refunds/{refund_id}/approve` | `admin_approve_refund_endpoint` (`L3411`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/refunds/{refund_id}/reject` | `admin_reject_refund_endpoint` (`L3484`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/cart` | `get_cart_endpoint` (`L341`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/cart/items` | `add_cart_item_endpoint` (`L348`) | Authenticated User (JWT/Cookie) |
| `DELETE` | `/api/v1/cart/items/{ebook_id}` | `remove_cart_item_endpoint` (`L355`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/checkout` | `create_order_endpoint` (`L466`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/checkout/bkash/callback` | `bkash_callback_endpoint` (`L901`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/checkout/bkash/create-payment` | `bkash_create_payment_endpoint` (`L590`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/checkout/combo` | `checkout_combo_endpoint` (`L527`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/checkout/create-order` | `create_order_endpoint` (`L466`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/checkout/manual` | `manual_checkout_endpoint` (`L616`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/checkout/merchant` | `manual_checkout_endpoint` (`L616`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/checkout/nagad/create-payment` | `nagad_checkout_endpoint` (`L825`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/coupons/apply` | `apply_coupon_endpoint` (`L366`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/orders` | `list_orders_endpoint` (`L987`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/orders/{order_id}` | `get_order_endpoint` (`L1050`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/orders/{order_id}/invoice` | `get_invoice_endpoint` (`L1097`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/payments/bkash/callback` | `bkash_callback_endpoint` (`L901`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/public/payment-qr/{qr_id}` | `public_serve_payment_qr_endpoint` (`L2063`) | Public |
| `POST` | `/api/v1/referrals/bind` | `bind_referral_user_endpoint` (`L572`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/referrals/track` | `track_referral_click_endpoint` (`L540`) | Public + Optional Auth |

---

## `apps/api/apps/commerce/commission_api.py` (13 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/commissions` | `admin_list_commissions` (`L483`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/commissions/{commission_id}/adjust` | `admin_adjust_commission` (`L605`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/partners` | `admin_list_partners` (`L370`) | Staff + Capability (`orders.view_order_details`) |
| `POST` | `/api/v1/admin/partners` | `admin_create_partner` (`L399`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/partners/user-suggestions` | `admin_partner_user_suggestions` (`L338`) | Staff + Capability (`orders.view_order_details`) |
| `PATCH` | `/api/v1/admin/partners/{partner_id}` | `admin_update_partner` (`L430`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/payouts` | `admin_list_payouts` (`L627`) | Staff + Capability (`finance.view_and_refund`) |
| `POST` | `/api/v1/admin/payouts/settle` | `admin_settle_payout` (`L654`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/reports/commissions` | `admin_commission_reports` (`L753`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/admin/reports/commissions/export` | `admin_export_commission_reports` (`L765`) | Staff + Capability (`finance.view_and_refund`) |
| `GET` | `/api/v1/partner/commissions` | `partner_commissions_endpoint` (`L908`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/partner/overview` | `partner_overview_endpoint` (`L839`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/partner/payouts` | `partner_payouts_endpoint` (`L944`) | Authenticated User (JWT/Cookie) |

---

## `apps/api/apps/core_platform/api.py` (30 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/audit-logs` | `admin_list_audit_logs` (`L613`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/audit-logs/export.csv` | `admin_export_audit_logs_csv` (`L580`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/audit-logs/options` | `admin_audit_logs_options` (`L560`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/outbox-events` | `admin_list_outbox_events` (`L773`) | Staff + Capability (`settings.system_configuration`) |
| `POST` | `/api/v1/admin/outbox-events` | `admin_create_outbox_event` (`L837`) | Staff + Capability (`settings.system_configuration`) |
| `POST` | `/api/v1/admin/outbox-events/dispatch-all` | `admin_dispatch_all_outbox_events` (`L743`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/outbox-events/export.csv` | `admin_export_outbox_events_csv` (`L712`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/outbox-events/options` | `admin_outbox_events_options` (`L696`) | Staff + Capability (`settings.system_configuration`) |
| `POST` | `/api/v1/admin/outbox-events/retry-failed` | `admin_retry_failed_outbox_events` (`L753`) | Staff + Capability (`settings.system_configuration`) |
| `DELETE` | `/api/v1/admin/outbox-events/{event_id}` | `admin_delete_outbox_event` (`L888`) | Staff + Capability (`settings.system_configuration`) |
| `POST` | `/api/v1/admin/outbox-events/{event_id}/dispatch` | `admin_dispatch_single_outbox_event` (`L871`) | Staff + Capability (`settings.system_configuration`) |
| `POST` | `/api/v1/admin/outbox-events/{event_id}/retry` | `admin_retry_single_outbox_event` (`L852`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/platform-settings` | `admin_list_platform_settings` (`L197`) | Staff + Capability (`settings.system_configuration`) |
| `POST` | `/api/v1/admin/platform-settings` | `admin_save_platform_setting` (`L375`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/platform-settings/export-bundle` | `admin_export_cms_bundle` (`L277`) | Staff + Capability (`settings.system_configuration`) |
| `POST` | `/api/v1/admin/platform-settings/import-bundle` | `admin_import_cms_bundle` (`L300`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/platform-settings/live-stats-metrics` | `admin_live_stats_metrics` (`L267`) | Staff + Capability (`settings.system_configuration | reports.view_analytics`) |
| `GET` | `/api/v1/admin/platform-settings/summary` | `admin_platform_settings_summary` (`L255`) | Staff + Capability (`settings.system_configuration`) |
| `DELETE` | `/api/v1/admin/platform-settings/{setting_id}` | `admin_delete_platform_setting` (`L490`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/platform-settings/{setting_id}/history` | `admin_get_platform_setting_history` (`L431`) | Staff + Capability (`settings.system_configuration`) |
| `POST` | `/api/v1/admin/platform-settings/{setting_id}/toggle-public` | `admin_toggle_platform_setting_public` (`L455`) | Staff + Capability (`settings.system_configuration`) |
| `GET` | `/api/v1/admin/system/health` | `admin_system_health_endpoint` (`L83`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/health` | `get_health` (`L55`) | Public |
| `GET` | `/api/v1/health/live` | `get_health_live` (`L61`) | Public |
| `GET` | `/api/v1/health/ready` | `get_deep_health` (`L75`) | Public |
| `GET` | `/api/v1/public/settings` | `public_get_platform_settings` (`L175`) | Public |
| `GET` | `/api/v1/ready` | `get_ready` (`L67`) | Public |
| `GET` | `/api/v1/test/envelope` | `test_success_envelope` (`L133`) | Public |
| `POST` | `/api/v1/test/error` | `test_error_envelope` (`L139`) | Public |
| `POST` | `/api/v1/test/idempotent-mutation` | `test_idempotent_mutation` (`L145`) | Public |

---

## `apps/api/apps/ebooks/api.py` (80 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/authors` | `admin_list_authors_endpoint` (`L2346`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/authors` | `admin_create_author_endpoint` (`L2391`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/authors/bulk-action` | `admin_bulk_authors_endpoint` (`L2463`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/authors/{author_id}` | `admin_delete_author_endpoint` (`L2445`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/authors/{author_id}` | `admin_update_author_endpoint` (`L2419`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/categories` | `admin_list_categories_endpoint` (`L2190`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/categories` | `admin_create_category_endpoint` (`L2261`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/categories/bulk-action` | `admin_bulk_categories_endpoint` (`L2234`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/categories/{category_id}` | `admin_delete_category_endpoint` (`L2324`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/categories/{category_id}` | `admin_update_category_endpoint` (`L2296`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/combos` | `admin_list_combos_endpoint` (`L3411`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/combos` | `admin_create_combo_endpoint` (`L3427`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/combos/bulk-action` | `admin_bulk_combos_endpoint` (`L3471`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/combos/{combo_id}` | `admin_delete_combo_endpoint` (`L3567`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/combos/{combo_id}` | `admin_update_combo_endpoint` (`L3492`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/combos/{combo_id}/duplicate` | `admin_duplicate_combo_endpoint` (`L3537`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/ebooks` | `admin_list_ebooks_endpoint` (`L2494`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/ebooks` | `admin_create_ebook_endpoint` (`L2689`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/ebooks/bulk-action` | `admin_bulk_ebooks_endpoint` (`L2661`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/ebooks/upload-cover` | `admin_upload_cover_image` (`L2603`) | Staff + Capability (`ebooks.upload_and_delete | ebooks.view_and_edit`) |
| `DELETE` | `/api/v1/admin/ebooks/{ebook_id}` | `admin_delete_ebook_endpoint` (`L2786`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/ebooks/{ebook_id}` | `admin_update_ebook_endpoint` (`L2738`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/ebooks/{ebook_id}/duplicate` | `admin_duplicate_ebook_endpoint` (`L2800`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/ebooks/{ebook_id}/sample-pages` | `admin_update_sample_pages` (`L2970`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/ebooks/{ebook_id}/upload` | `upload_ebook_file` (`L502`) | Staff + Capability (`ebooks.upload_and_delete`) |
| `GET` | `/api/v1/admin/entitlements` | `admin_list_entitlements_endpoint` (`L3073`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/entitlements` | `admin_grant_entitlement_endpoint` (`L3156`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/entitlements/bulk-action` | `admin_bulk_entitlements_endpoint` (`L3129`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/entitlements/{entitlement_id}` | `admin_delete_entitlement_endpoint` (`L3224`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/entitlements/{entitlement_id}/toggle-download` | `admin_toggle_entitlement_download_endpoint` (`L3203`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/entitlements/{entitlement_id}/toggle-status` | `admin_toggle_entitlement_status_endpoint` (`L3183`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/files` | `admin_list_files_endpoint` (`L2840`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/files/bulk-delete` | `admin_bulk_delete_files_endpoint` (`L3023`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/files/link` | `admin_link_file_endpoint` (`L2900`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/files/sync-metadata` | `admin_sync_files_metadata_endpoint` (`L2990`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/files/{file_id}` | `admin_delete_file_endpoint` (`L3059`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/files/{file_id}/preview-token` | `admin_file_preview_token_endpoint` (`L3035`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/progress` | `admin_list_progress_endpoint` (`L3238`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/progress/bulk-reset` | `admin_bulk_reset_progress_endpoint` (`L3286`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/progress/{progress_id}` | `admin_delete_progress_endpoint` (`L3298`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/storage/connections` | `list_storage_connections` (`L614`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/storage/connections` | `create_storage_connection` (`L647`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/storage/connections/test` | `test_storage_connections` (`L672`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/storage/connections/{conn_id}` | `delete_storage_connection` (`L736`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/storage/connections/{conn_id}` | `update_storage_connection` (`L713`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/authors` | `list_authors` (`L103`) | Public |
| `GET` | `/api/v1/catalog/ebooks` | `list_ebooks` (`L121`) | Public |
| `GET` | `/api/v1/catalog/ebooks/{ebook_id}` | `get_ebook_details` (`L320`) | Public |
| `GET` | `/api/v1/categories` | `list_categories` (`L85`) | Public |
| `GET` | `/api/v1/combos` | `list_public_combos` (`L3383`) | Public |
| `GET` | `/api/v1/combos/{combo_id_or_slug}` | `get_public_combo_detail` (`L3392`) | Public |
| `GET` | `/api/v1/ebooks` | `list_ebooks` (`L121`) | Public |
| `GET` | `/api/v1/ebooks/my-library` | `get_library_endpoint` (`L1431`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/ebooks/{ebook_id}` | `get_ebook_details` (`L320`) | Public |
| `GET` | `/api/v1/ebooks/{ebook_id}/bookmarks` | `list_bookmarks_endpoint` (`L1659`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/ebooks/{ebook_id}/bookmarks` | `create_bookmark_endpoint` (`L1670`) | Authenticated User (JWT/Cookie) |
| `DELETE` | `/api/v1/ebooks/{ebook_id}/bookmarks/{bookmark_id}` | `delete_bookmark_endpoint` (`L1694`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/ebooks/{ebook_id}/cipher-stream` | `cipher_stream_endpoint` (`L1289`) | Signed Stream Token (`900s` HMAC + Device FP) |
| `GET` | `/api/v1/ebooks/{ebook_id}/progress` | `get_reading_progress_endpoint` (`L1479`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/ebooks/{ebook_id}/progress` | `save_reading_progress_endpoint` (`L1514`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/ebooks/{ebook_id}/read-stream` | `read_stream` (`L1216`) | Signed Stream Token (`900s` HMAC + Device FP) |
| `GET` | `/api/v1/ebooks/{ebook_id}/read-token` | `generate_read_token` (`L903`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/ebooks/{ebook_id}/reading-progress` | `get_reading_progress_endpoint` (`L1479`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/ebooks/{ebook_id}/reading-progress` | `save_reading_progress_endpoint` (`L1514`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/ebooks/{ebook_id}/sample-stream` | `sample_stream_endpoint` (`L1346`) | Public |
| `POST` | `/api/v1/ebooks/{ebook_id}/study-heartbeat` | `post_study_heartbeat_endpoint` (`L1920`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/ebooks/{ebook_id}/study-notes` | `list_study_notes_endpoint` (`L1704`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/ebooks/{ebook_id}/study-notes` | `create_study_note_endpoint` (`L1719`) | Authenticated User (JWT/Cookie) |
| `DELETE` | `/api/v1/ebooks/{ebook_id}/study-notes/{note_id}` | `delete_study_note_endpoint` (`L1776`) | Authenticated User (JWT/Cookie) |
| `PATCH` | `/api/v1/ebooks/{ebook_id}/study-notes/{note_id}` | `update_study_note_endpoint` (`L1752`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/ebooks/{ebook_id}/study-stats` | `get_study_stats_endpoint` (`L1786`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/ebooks/{ebook_id}/tts` | `synthesize_ebook_tts_endpoint` (`L2013`) | Entitlement / Public Sample Rate-Limited (`120/m` Auth, `60/m` Sample) |
| `POST` | `/api/v1/ebooks/{ebook_id}/tts/prepare-mode` | `prepare_ebook_tts_mode_endpoint` (`L2054`) | Entitlement / Public Sample Rate-Limited (`120/m` Auth, `60/m` Sample) |
| `GET` | `/api/v1/health` | `ebooks_health` (`L80`) | Public |
| `GET` | `/api/v1/library` | `get_library_endpoint` (`L1431`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/library/my-books` | `get_library_endpoint` (`L1431`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/reader/preferences` | `get_reader_preferences_endpoint` (`L1885`) | Authenticated User (JWT/Cookie) |
| `PATCH` | `/api/v1/reader/preferences` | `update_reader_preferences_endpoint` (`L1900`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/reader/preferences` | `update_reader_preferences_endpoint` (`L1900`) | Authenticated User (JWT/Cookie) |
| `PUT` | `/api/v1/reader/preferences` | `update_reader_preferences_endpoint` (`L1900`) | Authenticated User (JWT/Cookie) |

---

## `apps/api/apps/marketing/api.py` (21 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/analytics/campaigns` | `get_campaigns_analytics` (`L263`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/analytics/dashboard` | `get_analytics_dashboard` (`L243`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/analytics/events` | `get_recent_marketing_events` (`L293`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/analytics/referrals-coupons` | `get_referrals_coupons_analytics` (`L278`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/dashboard/stats` | `get_admin_dashboard_stats` (`L131`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/marketing/campaigns` | `admin_list_marketing_campaigns` (`L644`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/marketing/campaigns` | `admin_create_marketing_campaign` (`L748`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/marketing/campaigns/bulk-action` | `admin_bulk_marketing_campaigns` (`L733`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/marketing/campaigns/{campaign_id}` | `admin_delete_marketing_campaign` (`L812`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/marketing/campaigns/{campaign_id}` | `admin_update_marketing_campaign` (`L779`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/marketing/events` | `get_recent_marketing_events` (`L293`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/marketing/events` | `admin_create_marketing_event` (`L505`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/marketing/events/bulk-action` | `admin_bulk_marketing_events` (`L432`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/marketing/events/options` | `get_marketing_events_options` (`L389`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/marketing/events/test-dispatch` | `admin_test_marketing_dispatch` (`L472`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/marketing/events/{event_id}` | `admin_delete_marketing_event` (`L624`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/marketing/events/{event_id}` | `admin_update_marketing_event` (`L587`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/marketing/events/{event_id}/retry` | `admin_retry_marketing_event` (`L559`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/health` | `marketing_health` (`L117`) | Public |
| `POST` | `/api/v1/marketing/events` | `sync_browser_pixel_event` (`L831`) | Public |
| `POST` | `/api/v1/marketing/events/pixel-sync` | `sync_browser_pixel_event` (`L831`) | Public |

---

## `apps/api/apps/users_auth/routers/admin_devices.py` (8 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/devices` | `admin_list_devices_endpoint` (`L173`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/devices` | `admin_create_device_endpoint` (`L376`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/devices/bulk-action` | `admin_bulk_device_action_endpoint` (`L655`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/devices/resolve-conflicts` | `admin_resolve_device_conflicts_endpoint` (`L580`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/devices/{device_id}` | `admin_delete_device_endpoint` (`L770`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/devices/{device_id}` | `admin_get_device_detail_endpoint` (`L450`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/devices/{device_id}` | `admin_update_device_endpoint` (`L510`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/devices/{device_id}/toggle-active` | `admin_toggle_device_active_endpoint` (`L729`) | Staff/Admin (`is_staff` or `is_superuser`) |

---

## `apps/api/apps/users_auth/routers/admin_otp.py` (12 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/admin/otp/bulk-action` | `admin_bulk_otp_action_endpoint` (`L558`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/otp/cleanup` | `admin_cleanup_otp_logs_endpoint` (`L503`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/otp/logs` | `admin_list_otp_logs_endpoint` (`L298`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/otp/rate-limit/clear` | `admin_clear_otp_rate_limit_endpoint` (`L451`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/otp/send-test` | `admin_send_test_otp_endpoint` (`L432`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/otp/settings` | `admin_get_otp_settings_endpoint` (`L136`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/otp/settings` | `admin_update_otp_settings_endpoint` (`L158`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/otp/{otp_id}` | `admin_delete_otp_endpoint` (`L760`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/otp/{otp_id}` | `admin_get_otp_detail_endpoint` (`L603`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/otp/{otp_id}` | `admin_update_otp_endpoint` (`L676`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/otp/{otp_id}/invalidate` | `admin_invalidate_otp_endpoint` (`L723`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/otp/{otp_id}/resend` | `admin_resend_otp_endpoint` (`L740`) | Staff/Admin (`is_staff` or `is_superuser`) |

---

## `apps/api/apps/users_auth/routers/admin_resets.py` (7 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/resets` | `admin_list_resets_endpoint` (`L370`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/resets/execute` | `admin_execute_reset_endpoint` (`L312`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/resets/lookup-user` | `admin_lookup_reset_user_endpoint` (`L229`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/resets/policy` | `admin_get_reset_policy_endpoint` (`L190`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/resets/policy` | `admin_update_reset_policy_endpoint` (`L197`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/resets/policy` | `admin_update_reset_policy_endpoint` (`L197`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/resets/{reset_id}` | `admin_reset_detail_endpoint` (`L580`) | Staff/Admin (`is_staff` or `is_superuser`) |

---

## `apps/api/apps/users_auth/routers/admin_roles.py` (16 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/roles` | `admin_list_roles_endpoint` (`L98`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/roles` | `admin_create_role_endpoint` (`L186`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/roles/{role_id}` | `admin_delete_role_endpoint` (`L485`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/roles/{role_id}` | `admin_role_detail_endpoint` (`L378`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/roles/{role_id}` | `admin_update_role_endpoint` (`L433`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/roles/{role_id}/clone` | `admin_clone_role_endpoint` (`L337`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/roles/{role_id}/member-candidates` | `admin_role_member_candidates_endpoint` (`L236`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/roles/{role_id}/members` | `admin_role_members_mutation_endpoint` (`L271`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/user-roles` | `admin_list_user_roles_endpoint` (`L625`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/user-roles` | `admin_assign_user_role_endpoint` (`L806`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/user-roles/bulk-action` | `admin_bulk_user_role_action_endpoint` (`L897`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/user-roles/export.csv` | `admin_export_user_roles_csv` (`L542`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/user-roles/user-candidates` | `admin_user_role_candidates_endpoint` (`L771`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/user-roles/{id}` | `admin_delete_user_role_endpoint` (`L1102`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/user-roles/{id}` | `admin_get_user_role_detail_endpoint` (`L954`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/user-roles/{id}` | `admin_update_user_role_endpoint` (`L1041`) | Staff/Admin (`is_staff` or `is_superuser`) |

---

## `apps/api/apps/users_auth/routers/admin_sessions.py` (10 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/sessions` | `admin_list_sessions_endpoint` (`L112`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/sessions/bulk-action` | `admin_bulk_session_action_endpoint` (`L441`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/sessions/bulk-revoke` | `admin_bulk_revoke_sessions_endpoint` (`L425`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/sessions/cleanup` | `admin_cleanup_sessions_endpoint` (`L353`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/sessions/{session_id}` | `admin_delete_session_endpoint` (`L735`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/sessions/{session_id}` | `admin_get_session_detail_endpoint` (`L521`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/sessions/{session_id}` | `admin_update_session_endpoint` (`L598`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/sessions/{session_id}/extend` | `admin_extend_session_endpoint` (`L707`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/sessions/{session_id}/restore` | `admin_restore_session_endpoint` (`L683`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/sessions/{session_id}/revoke` | `admin_revoke_session_endpoint` (`L654`) | Staff/Admin (`is_staff` or `is_superuser`) |

---

## `apps/api/apps/users_auth/routers/admin_staff_groups.py` (18 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/groups` | `admin_list_groups_endpoint` (`L1080`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/groups` | `admin_create_group_endpoint` (`L1108`) | Staff + Capability (`users.manage_all`) |
| `POST` | `/api/v1/admin/groups/bulk-delete` | `admin_bulk_delete_groups_endpoint` (`L1056`) | Staff + Capability (`users.manage_all`) |
| `GET` | `/api/v1/admin/groups/overview` | `admin_groups_overview_endpoint` (`L931`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/groups/permissions` | `admin_list_permissions_endpoint` (`L905`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/groups/{group_id}` | `admin_delete_group_endpoint` (`L1334`) | Staff + Capability (`users.manage_all`) |
| `GET` | `/api/v1/admin/groups/{group_id}` | `admin_group_detail_endpoint` (`L1243`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/groups/{group_id}` | `admin_update_group_endpoint` (`L1292`) | Staff + Capability (`users.manage_all`) |
| `POST` | `/api/v1/admin/groups/{group_id}/clone` | `admin_clone_group_endpoint` (`L1140`) | Staff + Capability (`users.manage_all`) |
| `GET` | `/api/v1/admin/groups/{group_id}/member-candidates` | `admin_group_member_candidates_endpoint` (`L1169`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/groups/{group_id}/members` | `admin_update_group_members_endpoint` (`L1205`) | Staff + Capability (`users.manage_all`) |
| `GET` | `/api/v1/admin/staff-profiles` | `admin_list_staff_profiles_endpoint` (`L282`) | Staff + Capability (`users.manage_all | roles.assign_and_manage`) |
| `POST` | `/api/v1/admin/staff-profiles` | `admin_create_staff_profile_endpoint` (`L449`) | Staff + Capability (`users.manage_all`) |
| `POST` | `/api/v1/admin/staff-profiles/bulk-action` | `admin_bulk_staff_action_endpoint` (`L199`) | Staff + Capability (`users.manage_all`) |
| `GET` | `/api/v1/admin/staff-profiles/candidates` | `admin_staff_candidates_endpoint` (`L158`) | Staff + Capability (`users.manage_all | roles.assign_and_manage`) |
| `DELETE` | `/api/v1/admin/staff-profiles/{profile_id}` | `admin_delete_staff_profile_endpoint` (`L757`) | Staff + Capability (`users.manage_all`) |
| `GET` | `/api/v1/admin/staff-profiles/{profile_id}` | `admin_staff_profile_detail_endpoint` (`L567`) | Staff + Capability (`users.manage_all | roles.assign_and_manage`) |
| `PATCH` | `/api/v1/admin/staff-profiles/{profile_id}` | `admin_update_staff_profile_endpoint` (`L647`) | Staff + Capability (`users.manage_all`) |

---

## `apps/api/apps/users_auth/routers/admin_users.py` (9 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/users` | `admin_list_users_endpoint` (`L119`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/users` | `admin_create_user_endpoint` (`L354`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/users/bulk-action` | `admin_bulk_user_action_endpoint` (`L439`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `DELETE` | `/api/v1/admin/users/{user_id}` | `admin_delete_user_endpoint` (`L797`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `PATCH` | `/api/v1/admin/users/{user_id}` | `admin_update_user_endpoint` (`L682`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `GET` | `/api/v1/admin/users/{user_id}/details` | `admin_user_details_endpoint` (`L531`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/users/{user_id}/force-logout` | `admin_force_logout_endpoint` (`L777`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/users/{user_id}/reset-device` | `admin_reset_devices_endpoint` (`L53`) | Staff/Admin (`is_staff` or `is_superuser`) |
| `POST` | `/api/v1/admin/users/{user_id}/reset-devices` | `admin_reset_devices_endpoint` (`L53`) | Staff/Admin (`is_staff` or `is_superuser`) |

---

## `apps/api/apps/users_auth/routers/auth.py` (27 Endpoints)

| Methods | Full Path | Python Function (`Line`) | Authorization Classification |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/2fa/disable` | `disable_totp_endpoint` (`L478`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/auth/2fa/enable` | `enable_totp_endpoint` (`L471`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/auth/2fa/setup` | `setup_totp_endpoint` (`L464`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/auth/change-password` | `change_password_endpoint` (`L421`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/auth/device-challenge/swap` | `device_swap_endpoint` (`L181`) | Public |
| `POST` | `/api/v1/auth/device/swap` | `device_swap_endpoint` (`L181`) | Public |
| `GET` | `/api/v1/auth/devices` | `customer_list_devices_endpoint` (`L485`) | Authenticated User (JWT/Cookie) |
| `DELETE` | `/api/v1/auth/devices/{device_id}` | `customer_disconnect_device_endpoint` (`L497`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/auth/forgot-password` | `forgot_password_endpoint` (`L257`) | Public |
| `POST` | `/api/v1/auth/login` | `login_endpoint` (`L86`) | Public |
| `POST` | `/api/v1/auth/logout` | `logout_endpoint` (`L316`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/auth/logout-others` | `logout_other_sessions_endpoint` (`L454`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/auth/me` | `me_endpoint` (`L387`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/auth/me/phone` | `update_my_phone_endpoint` (`L356`) | Authenticated User (JWT/Cookie) |
| `POST` | `/api/v1/auth/otp/request` | `send_otp_endpoint` (`L206`) | Public |
| `POST` | `/api/v1/auth/otp/send` | `send_otp_endpoint` (`L206`) | Public |
| `GET` | `/api/v1/auth/otp/status` | `public_otp_status_endpoint` (`L222`) | Public |
| `POST` | `/api/v1/auth/otp/verify` | `verify_otp_endpoint` (`L241`) | Public |
| `POST` | `/api/v1/auth/refresh` | `refresh_token_endpoint` (`L302`) | Public |
| `POST` | `/api/v1/auth/register` | `register_endpoint` (`L53`) | Public |
| `POST` | `/api/v1/auth/resend-reset-otp` | `resend_reset_otp_endpoint` (`L280`) | Public |
| `POST` | `/api/v1/auth/reset-password` | `reset_password_endpoint` (`L292`) | Public |
| `GET` | `/api/v1/auth/sessions` | `list_my_sessions_endpoint` (`L437`) | Authenticated User (JWT/Cookie) |
| `DELETE` | `/api/v1/auth/sessions/{session_id}` | `revoke_my_session_endpoint` (`L447`) | Authenticated User (JWT/Cookie) |
| `GET` | `/api/v1/auth/social/config` | `social_config_endpoint` (`L122`) | Public |
| `POST` | `/api/v1/auth/social/login` | `social_login_endpoint` (`L150`) | Public |
| `POST` | `/api/v1/auth/verify-reset-otp` | `verify_reset_otp_endpoint` (`L269`) | Public |

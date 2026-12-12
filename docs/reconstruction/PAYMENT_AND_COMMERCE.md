# PORASUNA — Payment Gateways, Manual MFS, Accounting & Commerce Specification (`PAYMENT_AND_COMMERCE.md`)

> **Modules Covered:** `apps/commerce/{models,services,manual_payments,qr_service,accounting,finance,reconciliation,fraud,currency,commission_services,commission_api,api}.py`, `apps/commerce/gateways/*`, `apps/web/src/lib/payment-config.ts`, `apps/web/src/app/{cart,combos,orders,pay/callback,dashboard/finance,dashboard/frontend/payments,dashboard/orders}`  
> **Database Footprint:** `24` Commerce/Ledger/Referral models (`orders`, `order_items`, `payments`, `payment_receiving_accounts`, `payment_receiving_account_periods`, `payment_qr_codes`, `invoices`, `refunds`, `coupons`, `coupon_reservations`, `coupon_usages`, `referral_partners`, `referral_clicks`, `user_referral_attributions`, `commission_records`, `commission_adjustments`, `partner_payouts`, `accounting_accounts`, `financial_periods`, `accounting_journal_entries`, `accounting_journal_lines`, `settlement_batches`, `settlement_statement_rows`, `commerce_risk_alerts`).

---

## 1. Pluggable Gateway Adapter Architecture (`apps/commerce/gateways/`)

`GatewayRegistry` (`gateways/registry.py`) registers adapters implementing `PaymentGatewayAdapter` (`gateways/base.py`) with normalized `GatewayCapabilities`, `GatewayIntentResult`, `GatewayExecutionResult`, and `GatewayRefundResult`:

| `gateway_code` | Adapter Class | Implementation Maturity | Capabilities & Behavior |
| :--- | :--- | :--- | :--- |
| `bkash` | `BKashGatewayAdapter` (`gateways/bkash.py`) | **Fully Implemented (Live S2S + Sandbox Dev Mode)** | Wraps `BKashPaymentGateway` Tokenized Checkout v1.2.0 (`create_payment`, `execute_payment`, mandatory `query_payment` S2S verify, `refund`, webhook HMAC check). Sandbox blocked automatically in prod (`config/settings/prod.py`). |
| `manual_bkash` | `ManualMfsGatewayAdapter("manual_bkash")` (`gateways/manual_mfs.py`) | **Fully Implemented** | Personal bKash (Send Money). Links active `PaymentReceivingAccount` + `PaymentReceivingAccountPeriod` + optional QR poster (`PaymentQRCode`); posts cash debit to CoA `1015`. |
| `merchant_bkash` | `ManualMfsGatewayAdapter("merchant_bkash")` (`gateways/manual_mfs.py`) | **Fully Implemented** | bKash Merchant (Make Payment). Strictly isolated receiving number & QR poster; posts cash debit to CoA `1016`. |
| `manual_nagad` | `ManualMfsGatewayAdapter("manual_nagad")` (`gateways/manual_mfs.py`) | **Fully Implemented** | Personal Nagad (Send Money). Isolated receiving number & QR poster; posts cash debit to CoA `1025`. |
| `merchant_nagad` | `ManualMfsGatewayAdapter("merchant_nagad")` (`gateways/manual_mfs.py`) | **Fully Implemented** | Nagad Merchant (Make Payment). Isolated receiving number & QR poster; posts cash debit to CoA `1026`. |
| `nagad` | `NagadGatewayAdapter` (`gateways/nagad.py`) | **Partially Implemented / Simulated Adapter** | Checks `has_live_nagad_credentials()` (`NAGAD_MERCHANT_ID`, `NAGAD_PRIVATE_KEY`) and `NAGAD_SIMULATED`. Creates `NAG_...` payment intent and fulfills via `OrderFulfillmentService`, **but lacks live outbound Nagad RSA signing & S2S HTTP calls** (`503 NAGAD_GATEWAY_UNAVAILABLE` when unconfigured). |
| `sslcommerz` | `SSLCommerzGatewayAdapter` (`gateways/sslcommerz_stub.py`) | **Stub (`Not Live`)** | Multi-currency interface (`BDT`, `USD`, `EUR`, `GBP`) checking `SSLCOMMERZ_STORE_ID` / `SSLCOMMERZ_STORE_PASSWD`; explicitly raises `503 GATEWAY_NOT_CONFIGURED` or `501 GATEWAY_LIVE_NOT_ENABLED`. |
| *(implicit internal)* `manual_admin` / `promo_free` | Handled inside `services.py` / `finance.py` | **Fully Implemented** | Admin direct override orders (`1030`) & 100%-coupon zero-BDT orders (`payable_amount == 0.00`). |

---

## 2. Authoritative Order Lifecycle & Security Controls

1. **Pre-Checkout Risk & Rate Controls:**
   - `RateLimiterMiddleware` enforces **fail-closed** sliding window limits on `POST /api/v1/coupons/apply` (`15/60s`) and `POST /api/v1/checkout*` (`30/60s`).
   - `IdempotencyMiddleware` enforces payload-hash verification (`24h` TTL) when `Idempotency-Key` is provided (`PorasunaApiClient` attaches UUID keys automatically on financial endpoints).
   - `FraudMonitoringService.evaluate_checkout_risk` scores: duplicate TrxID probes (`+60`), user 15m order burst (`+35`/`+50`), multi-account sender phone fan-out in 24h (`+45`), and high amounts (`>= 10,000 BDT`). When `risk_score >= 90` (`AUTO_BLOCK_SCORE`), blocks checkout (`raise_on_block=True`) and records persistent `RiskAlert`.
2. **Server-Authoritative Pricing & Currency Snapshots (`currency.py`):**
   - Server ignores client amounts, loads `EBook.sale_price`/`price` or `EBookCombo.combo_price` inside Django ORM, applies active `Coupon` discount (`PERCENTAGE` capped by `max_discount_cap` or `FIXED_AMOUNT`, respecting M2M scopes `applicable_ebooks`/`combos`/`categories`), and snapshots `currency`, `base_currency="BDT"`, `fx_rate_snapshot` (`NUMERIC(14,6)`), and `base_payable_amount` (`NUMERIC(14,2)`).
3. **Atomic Fulfillment (`OrderFulfillmentService.fulfill_order`, `commerce/services.py:1232`):**
   - Uses `transaction.atomic()` + `Payment.objects.select_for_update()`.
   - Guards invalid transitions (`REFUNDED`, `FAILED`, `CANCELLED`, `REJECTED`), returns idempotently on replay (`idempotent_replay: True` if already `SUCCESS`+`COMPLETED`).
   - Transitions `Payment -> SUCCESS`, `Order -> COMPLETED`, unlocks `BookEntitlement(status='ACTIVE')` + initializes `ReadingProgress` for each `OrderItem`, issues sequential `Invoice` (`INV-YYYYMMDD-XXXXXX`) with immutable snapshot fields (`receiving_account_number_snapshot`, `transaction_id_snapshot`, `sender_phone_snapshot`, `verified_by_name`), consumes `CouponReservation -> CouponUsage`, creates `CommissionRecord(PENDING)` if referral/partner attributed, writes balanced ledger `JournalEntry`, queues `TransactionalOutboxEvent(ORDER_PURCHASE_COMPLETED)`, and fires Meta CAPI/GA4.

---

## 3. Four-Channel Manual MFS Lifecycle, Receiving Periods & QR Vault

- **Strict Helpline Separation (`commerce/manual_payments.py:25-69`):** `OFFICIAL_SUPPORT_CONTACT_NUMBER = "01570263959"` is dedicated exclusively to customer help banners (`tel:01570263959`) and is programmatically blocked from being registered as a bKash or Nagad receiving account (`SUPPORT_NUMBER_CANNOT_BE_RECEIVING_ACCOUNT`).
- **Four Isolated Channels:** `manual_bkash` (Personal), `merchant_bkash` (Merchant), `manual_nagad` (Personal), `merchant_nagad` (Merchant).
- **Historical Receiving Periods (`PaymentReceivingAccountPeriod`):** Changing/reactivating a channel's active number closes the active period (`deactivated_at`) and opens a new active period while leaving past `Payment` and `Invoice` rows linked to the exact historical receiving account & period in effect when paid.
- **QR Code Poster Pipeline (`commerce/qr_service.py`):**
  - Validates extension (`.png`, `.jpg`, `.jpeg`, `.webp`), size (`<= 5MB`), PIL magic-byte verification (`Image.verify()`), resolution (`120px..1600px`), and max pixels (`25M`), strips EXIF metadata, optimizes contrast, and saves safely via `ServerStorageProvider` into isolated `data/payment_qr_vault` (`0o600`).
  - Tracks full replacement chain (`PaymentQRCode.replaced_by`) and QR `AuditLog` upload history; syncs visibility flags & metadata into `PlatformSetting("payment_gateways_config")`.
- **Frontend Dialog Lifecycle (`/dashboard/frontend/payments`):** Confirmation dialogs (**Activate & Confirm** / **Reactivate Number**) disable double-submit during flight, await the resolved API response before closing, re-fetch updated configuration state with toast confirmation, and remain open with error notice & preserved input if the backend rejects.

---

## 4. Double-Entry General Ledger & Financial Controls (`commerce/accounting.py`)

### 4.1 Default 4-Digit Chart of Accounts (`17` System Accounts)
| Code | Account Name | Type | Normal Balance |
| :---: | :--- | :---: | :---: |
| `1010` | Cash & Bank — bKash Live Gateway | `ASSET` | `DEBIT` |
| `1015` | Cash & MFS — Manual bKash Personal | `ASSET` | `DEBIT` |
| `1016` | Cash & MFS — Manual bKash Merchant | `ASSET` | `DEBIT` |
| `1020` | Cash & Bank — Nagad Live Gateway | `ASSET` | `DEBIT` |
| `1025` | Cash & MFS — Manual Nagad Personal | `ASSET` | `DEBIT` |
| `1026` | Cash & MFS — Manual Nagad Merchant | `ASSET` | `DEBIT` |
| `1030` | Cash & Bank — Manual Admin / Clearing Cash | `ASSET` | `DEBIT` |
| `1090` | Payment Gateway Clearing Receivable | `ASSET` | `DEBIT` |
| `2010` | Partner Commission Payable | `LIABILITY` | `CREDIT` |
| `2020` | Customer Refund Payable | `LIABILITY` | `CREDIT` |
| `2030` | Output VAT / Tax Payable | `LIABILITY` | `CREDIT` |
| `4010` | Digital E-Book & Combo Gross Sales | `REVENUE` | `CREDIT` |
| `4020` | Promotional Sales Discounts | `REVENUE` | `DEBIT` |
| `4030` | Sales Refunds & Allowances | `REVENUE` | `DEBIT` |
| `5010` | Payment Gateway Processing Fees | `EXPENSE` | `DEBIT` |
| `5020` | Partner / Affiliate Commission Expense | `EXPENSE` | `DEBIT` |
| `5100` | Reconciliation Variance / Write-off | `EXPENSE` | `DEBIT` |

### 4.2 Ledger Invariants & Automation
- **Balanced Posting (`post_journal_entry`):** Validates `SUM(debit) == SUM(credit)` (both ORM logic and DB `JournalLine` check constraints), enforces idempotent `event_key` uniqueness, and blocks posting into `CLOSED`/`LOCKED` `FinancialPeriod` rows unless explicit adjustment override is authorized.
- **Automated Journal Triggers:**
  - `post_order_settled_entry`: Routes cash debit (`1010..1030`) + fee expense (`5010`) + promo discount (`4020`) vs gross sales (`4010`) + VAT (`2030`).
  - `post_refund_issued_entry`: Debits `4030` / `2030` and credits cash account (`10xx`) or `2020`.
  - `post_commission_approved_entry` & `post_commission_clawback_entry`: Debits `5020` / credits `2010` on maturation; reverses on clawback.
  - `post_partner_payout_entry`: Debits `2010 Partner Commission Payable` and credits cash account upon disbursement.
- **Historical Backfill & Reconciliation (`reconciliation.py`):**
  - `backfill_historical_ledger` (`manage.py backfill_ledger` or ARQ `workers/bulk_evaluation.py`) idempotently generates missing journals for legacy settled orders.
  - `import_settlement_csv` parses gateway CSVs (`<= 5MB`), computes SHA-256 batch checksums, reconciles TrxIDs vs internal `Payment` rows, and classifies discrepancies (`MISSING_REMOTE`, `UNMATCHED_EXTERNAL`, `AMOUNT_MISMATCH`, `FEE_VARIANCE`, `DUPLICATE_ROW`).

# PORASUNA — Complete Entity-Relationship Diagrams (`DATABASE_ERD.md`)

> **Coverage:** All `50` Django Models & `102` Verified ForeignKey / OneToOne / ManyToMany Links across `core_platform`, `users_auth`, `ebooks`, `commerce`, and `marketing`  
> **Digital & Smart Meter Tables:** `0` (`Not Implemented`)

---

## 1. Cross-Domain High-Level Relationship Overview

```mermaid
erDiagram
    users ||--o{ user_roles : holds
    roles ||--o{ user_roles : grants
    users ||--o{ user_devices : binds
    users ||--o{ user_sessions : opens
    users ||--o{ audit_logs : performs

    users ||--o{ orders : places
    users ||--o{ book_entitlements : owns
    users ||--o{ reading_progress : tracks
    users ||--o| ebook_user_reader_preferences : customizes
    users ||--o| user_referral_attributions : attributed_via

    ebooks ||--o{ ebook_files : stores
    ebooks ||--o{ order_items : sold_in
    ebooks ||--o{ book_entitlements : unlocks
    ebook_combos }o--o{ ebooks : bundles

    orders ||--o{ order_items : contains
    orders ||--o{ payments : settled_by
    orders ||--o{ invoices : bills
    orders ||--o{ refunds : reversed_by
    orders ||--o| coupon_usages : consumes
    orders ||--o| commission_records : accrues
    orders ||--o{ accounting_journal_entries : posts
    orders ||--o{ marketing_events : fires
```

---

## 2. Domain 1 & Domain 2: Core Platform, Identity, RBAC & Devices (`12` Models)

*Stand-alone tables without outbound/inbound FKs in these domains: `transactional_outbox_events`, `platform_settings`, `auth_system_settings`, `otp_verifications`.*

```mermaid
erDiagram
    users ||--o{ user_roles : assigned_roles
    roles ||--o{ user_roles : membership
    users ||--o{ user_roles : assigned_by_actor
    users ||--o{ user_devices : registered_devices
    users ||--o{ user_sessions : sessions
    user_devices ||--o{ user_sessions : bound_device
    users ||--o| staff_profiles : staff_metadata
    users ||--o{ support_device_reset_audits : target_user
    users ||--o{ support_device_reset_audits : support_agent
    users ||--o{ audit_logs : actor_user
```

---

## 3. Domain 3: Digital Books, Combos, Entitlements & Reader State (`12` Models)

*Stand-alone storage catalog table: `storage_connections` (`provider`, `base_path_or_folder_id`).*

```mermaid
erDiagram
    ebook_categories ||--o{ ebook_categories : parent_hierarchy
    ebook_categories ||--o{ ebooks : categorizes
    ebook_authors ||--o{ ebooks : authored_by
    ebooks ||--o{ ebook_files : backed_by_files
    ebook_combos }o--o{ ebooks : includes_ebooks

    users ||--o{ book_entitlements : owns
    ebooks ||--o{ book_entitlements : accessible_ebook
    orders ||--o{ book_entitlements : unlocked_by_order

    users ||--o{ reading_progress : tracks_book
    ebooks ||--o{ reading_progress : progress_for
    users ||--o{ ebook_bookmarks : saves_bookmark
    ebooks ||--o{ ebook_bookmarks : bookmarked_in
    users ||--o{ ebook_study_notes : writes_note
    ebooks ||--o{ ebook_study_notes : noted_in
    users ||--o{ ebook_daily_reading_activity : daily_streak
    ebooks ||--o{ ebook_daily_reading_activity : last_read_ebook
    users ||--o| ebook_user_reader_preferences : reader_theme_prefs
```

---

## 4. Domain 4A: Orders, Manual MFS Receiving Periods, QR Vault & Coupons (`11` Models)

```mermaid
erDiagram
    users ||--o{ orders : places
    ebook_combos ||--o{ orders : optional_combo
    coupons ||--o{ orders : applied_coupon
    referral_partners ||--o{ orders : attributed_partner

    orders ||--o{ order_items : line_items
    ebooks ||--o{ order_items : ordered_book

    users ||--o{ payment_receiving_accounts : created_or_updated_by
    payment_receiving_accounts ||--o{ payment_receiving_account_periods : active_history
    payment_receiving_accounts ||--o{ payment_qr_codes : linked_qr
    payment_qr_codes ||--o{ payment_qr_codes : replaced_by_qr

    orders ||--o{ payments : payments_for
    payment_receiving_accounts ||--o{ payments : received_into_account
    payment_receiving_account_periods ||--o{ payments : pinned_period
    payment_qr_codes ||--o{ payments : scanned_qr
    users ||--o{ payments : verified_or_rejected_by

    orders ||--o{ invoices : bills_order
    payments ||--o| invoices : linked_payment
    users ||--o{ invoices : billed_customer
    payment_receiving_accounts ||--o{ invoices : snapshot_account

    orders ||--o{ refunds : refunds_order
    payments ||--o{ refunds : reverses_payment
    users ||--o{ refunds : approved_by_admin

    coupons }o--o{ ebooks : scoped_ebooks
    coupons }o--o{ ebook_combos : scoped_combos
    coupons }o--o{ ebook_categories : scoped_categories
    coupons ||--o{ coupon_reservations : temp_holds
    users ||--o{ coupon_reservations : reserves
    coupons ||--o{ coupon_usages : redeemed_coupon
    users ||--o{ coupon_usages : redeemer
    orders ||--o| coupon_usages : single_coupon_usage
```

---

## 5. Domain 4B & Domain 5: Referrals, Accounting Ledger, Reconciliation, Risk & Marketing (`15` Models)

*Stand-alone marketing campaign definition table: `marketing_campaigns`.*

```mermaid
erDiagram
    users ||--o{ referral_partners : optional_linked_user
    referral_partners ||--o{ coupons : owns_partner_coupons
    referral_partners ||--o{ referral_clicks : receives_clicks
    users ||--o{ referral_clicks : attributed_click_user

    users ||--o| user_referral_attributions : first_touch_signup
    referral_partners ||--o{ user_referral_attributions : referred_by_partner
    referral_clicks ||--o{ user_referral_attributions : originating_click

    referral_partners ||--o{ partner_payouts : payout_batches
    users ||--o{ partner_payouts : paid_by_admin

    orders ||--o| commission_records : max_1_commission_per_order
    referral_partners ||--o{ commission_records : earned_by
    coupons ||--o{ commission_records : coupon_driver
    partner_payouts ||--o{ commission_records : settled_in_batch
    users ||--o{ commission_records : approved_by_admin

    commission_records ||--o{ commission_adjustments : clawback_or_bonus
    referral_partners ||--o{ commission_adjustments : partner_adj
    partner_payouts ||--o{ commission_adjustments : deducted_in_payout

    financial_periods ||--o{ accounting_journal_entries : contains_entries
    users ||--o{ financial_periods : closed_by
    orders ||--o{ accounting_journal_entries : order_ledger
    payments ||--o{ accounting_journal_entries : payment_ledger
    refunds ||--o{ accounting_journal_entries : refund_ledger
    partner_payouts ||--o{ accounting_journal_entries : payout_ledger

    accounting_journal_entries ||--o{ accounting_journal_lines : debit_credit_legs
    accounting_accounts ||--o{ accounting_journal_lines : coa_account

    users ||--o{ settlement_batches : uploaded_by
    settlement_batches ||--o{ settlement_statement_rows : statement_lines
    payments ||--o{ settlement_statement_rows : matched_payment
    users ||--o{ settlement_statement_rows : resolved_by

    users ||--o{ commerce_risk_alerts : flagged_user
    orders ||--o{ commerce_risk_alerts : flagged_order
    payments ||--o{ commerce_risk_alerts : flagged_payment
    users ||--o{ commerce_risk_alerts : reviewed_by

    users ||--o{ marketing_events : actor
    orders ||--o{ marketing_events : conversion_order
```

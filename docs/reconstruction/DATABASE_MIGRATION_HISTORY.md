# PORASUNA — Database Migration History (`DATABASE_MIGRATION_HISTORY.md`)

> **Totals:** **35 Migrations** chronologically across `5` active apps (`commerce`: 11, `ebooks`: 10, `users_auth`: 6, `core_platform`: 5, `marketing`: 3)  
> **Source Dump:** `scratch/migration_history_dump.json` (extracted via Django MigrationLoader)

---

## 1. Cross-App Migration Order & Schema Evolution Narrative

1. **Foundation Wave (`0001_initial` across all 5 apps):** Initialized `users_auth.User` (`AUTH_USER_MODEL` first), `core_platform` (`PlatformSetting`, `AuditLog`, `TransactionalOutboxEvent`), `ebooks` (`EBookCategory`, `EBookAuthor`, `EBook`, `EBookFile`, `StorageConnection`, `BookEntitlement`, `ReadingProgress`), `commerce` (`Order`, `OrderItem`, `Payment`, `Invoice`, `Refund`, `Coupon`, `CouponReservation`, `CouponUsage`), and `marketing` (`MarketingCampaign`, `MarketingEvent`).
2. **E-Book & Reader Expansion (`ebooks 0002..0010`):** Added cover/sample/combo/study tools (`EBookCombo`, `EBookBookmark`, `EBookStudyNote`, `DailyReadingActivity`, `UserReaderPreference`), `is_free`, sample previews (`sample_pages_spec`), and performance indexes.
3. **Auth Hardening & Governance (`users_auth 0002..0006`):** Added `OTPVerification`, `GlobalAuthSetting`, `StaffProfile`, `SupportDeviceResetAudit`, TOTP MFA & `token_version`, dropped strict `('user', 'slot_number')` device uniqueness constraint, added composite OTP indexes and `uniq_users_email_lower` functional constraint.
4. **Commerce, Affiliates, QR, Ledger & Risk Wave (`commerce 0002..0011`):** Added Referral Partners, Clicks, Attributions, Commissions, Payouts, Coupon product scoping, Manual MFS Receiving Accounts & Periods, Payment QR Codes, 4-digit Double-Entry Accounting (`Account`, `FinancialPeriod`, `JournalEntry`, `JournalLine`), CSV Settlement Reconciliation (`SettlementBatch`, `SettlementStatementRow`), Automated Risk Alerts (`RiskAlert`), and Multi-Currency FX Snapshot columns (`currency`, `base_currency`, `fx_rate_snapshot`, `base_payable_amount`).

---

## 2. Exhaustive App-by-App Migration Log (All 35 Migrations)

### `core_platform` (5 Migrations)

| Migration | Dependencies | Operations Count | Operations Summary |
| :--- | :--- | :---: | :--- |
| `0001_initial` | *(initial)* | 3 | `CreateModel` `AuditLog`; `CreateModel` `PlatformSetting`; `CreateModel` `TransactionalOutboxEvent` |
| `0002_initial` | `core_platform.0001_initial` | 3 | `AddField` `auditlog`; `AddIndex` `auditlog`; `AddIndex` `auditlog` |
| `0003_alter_auditlog_options_alter_platformsetting_options_and_more` | `core_platform.0002_initial` | 5 | `AlterField` `auditlog`; `AlterField` `transactionaloutboxevent` |
| `0004_alter_transactionaloutboxevent_status` | `core_platform.0003_alter_auditlog_options_alter_platformsetting_options_and_more` | 1 | `AlterField` `transactionaloutboxevent` |
| `0005_transactionaloutboxevent_next_retry_at_and_more` | `core_platform.0004_alter_transactionaloutboxevent_status` | 2 | `AddField` `transactionaloutboxevent`; `AddField` `transactionaloutboxevent` |

### `users_auth` (6 Migrations)

| Migration | Dependencies | Operations Count | Operations Summary |
| :--- | :--- | :---: | :--- |
| `0001_initial` | `auth.0012_alter_user_first_name_max_length` | 8 | `CreateModel` `OTPVerification`; `CreateModel` `Role`; `CreateModel` `User`; `CreateModel` `StaffProfile`; `CreateModel` `UserDevice`; `CreateModel` `UserSession`; `CreateModel` `SupportDeviceResetAudit`; `CreateModel` `UserRole` |
| `0002_alter_otpverification_options_alter_role_options_and_more` | `auth.0012_alter_user_first_name_max_length`, `users_auth.0001_initial` | 14 | `AddField` `userdevice`; `AlterField` `otpverification`; `AddIndex` `user`; `AddIndex` `user`; `AddIndex` `user`; `AddIndex` `userdevice` |
| `0003_alter_userdevice_unique_together_and_more` | `users_auth.0002_alter_otpverification_options_alter_role_options_and_more` | 2 | `AlterUniqueTogether` `userdevice`; `AlterField` `userdevice` |
| `0004_globalauthsetting_otpverification_channel_and_more` | `users_auth.0003_alter_userdevice_unique_together_and_more` | 3 | `CreateModel` `GlobalAuthSetting`; `AddField` `otpverification`; `AddField` `otpverification` |
| `0005_otpverification_used_for_login_at_user_token_version` | `users_auth.0004_globalauthsetting_otpverification_channel_and_more` | 2 | `AddField` `otpverification`; `AddField` `user` |
| `0006_user_curriculum_type_user_grade_level_and_more` | `auth.0012_alter_user_first_name_max_length`, `users_auth.0005_otpverification_used_for_login_at_user_token_version` | 10 | `AddField` `user`; `AddField` `user`; `AddField` `user`; `AddField` `user`; `AddIndex` `otpverification`; `AddIndex` `otpverification`; `AddIndex` `otpverification`; `AddIndex` `usersession`; `AddIndex` `usersession`; `AddConstraint` `user` |

### `ebooks` (10 Migrations)

| Migration | Dependencies | Operations Count | Operations Summary |
| :--- | :--- | :---: | :--- |
| `0001_initial` | `commerce.0001_initial` | 7 | `CreateModel` `EBook`; `CreateModel` `EBookAuthor`; `CreateModel` `EBookCategory`; `CreateModel` `EBookFile`; `CreateModel` `ReadingProgress`; `CreateModel` `StorageConnection`; `CreateModel` `BookEntitlement` |
| `0002_initial` | `ebooks.0001_initial` | 15 | `AddField` `bookentitlement`; `AddField` `bookentitlement`; `AddField` `ebook`; `AddField` `ebookcategory`; `AddField` `ebook`; `AddField` `ebookfile`; `AddField` `readingprogress`; `AddField` `readingprogress`; `AddIndex` `bookentitlement`; `AlterUniqueTogether` `bookentitlement` *(+5 more)* |
| `0003_alter_bookentitlement_options_alter_ebook_options_and_more` | `ebooks.0002_initial` | 11 | `AlterField` `ebook`; `AlterField` `ebookcategory`; `AlterField` `ebookcategory`; `AlterField` `storageconnection` |
| `0004_alter_ebookfile_sha256_hash` | `ebooks.0003_alter_bookentitlement_options_alter_ebook_options_and_more` | 1 | `AlterField` `ebookfile` |
| `0005_ebookfile_direct_pdf_file_and_more` | `ebooks.0004_alter_ebookfile_sha256_hash` | 2 | `AddField` `ebookfile`; `AlterField` `ebookfile` |
| `0006_alter_ebookfile_direct_pdf_file_and_more` | `ebooks.0005_ebookfile_direct_pdf_file_and_more` | 3 | `AlterField` `ebookfile`; `AlterField` `ebookfile`; `CreateModel` `EBookCombo` |
| `0007_alter_bookentitlement_order` | `commerce.0004_order_combo_order_combo_title_and_more`, `ebooks.0006_alter_ebookfile_direct_pdf_file_and_more` | 1 | `AlterField` `bookentitlement` |
| `0008_dailyreadingactivity_ebookbookmark_ebookstudynote` | `ebooks.0007_alter_bookentitlement_order` | 3 | `CreateModel` `DailyReadingActivity`; `CreateModel` `EBookBookmark`; `CreateModel` `EBookStudyNote` |
| `0009_user_reader_preferences` | `ebooks.0008_dailyreadingactivity_ebookbookmark_ebookstudynote` | 1 | `CreateModel` `UserReaderPreference` |
| `0010_ebook_sample_pages_spec` | `ebooks.0009_user_reader_preferences` | 1 | `AddField` `ebook` |

### `commerce` (11 Migrations)

| Migration | Dependencies | Operations Count | Operations Summary |
| :--- | :--- | :---: | :--- |
| `0001_initial` | *(initial)* | 8 | `CreateModel` `Coupon`; `CreateModel` `CouponUsage`; `CreateModel` `Invoice`; `CreateModel` `Order`; `CreateModel` `OrderItem`; `CreateModel` `Payment`; `CreateModel` `Refund`; `CreateModel` `CouponReservation` |
| `0002_initial` | `commerce.0001_initial`, `ebooks.0001_initial` | 18 | `AddField` `couponreservation`; `AddField` `couponusage`; `AddField` `couponusage`; `AddField` `invoice`; `AddField` `order`; `AddField` `invoice`; `AddField` `couponusage`; `AddField` `orderitem`; `AddField` `orderitem`; `AddField` `payment` *(+8 more)* |
| `0003_alter_coupon_options_alter_couponreservation_options_and_more` | `commerce.0002_initial` | 8 |  |
| `0004_order_combo_order_combo_title_and_more` | `commerce.0003_alter_coupon_options_alter_couponreservation_options_and_more`, `ebooks.0006_alter_ebookfile_direct_pdf_file_and_more` | 4 | `AddField` `order`; `AddField` `order`; `AlterField` `order`; `AlterField` `payment` |
| `0005_coupon_allow_self_referral_and_more` | `commerce.0004_order_combo_order_combo_title_and_more`, `ebooks.0010_ebook_sample_pages_spec` | 27 | `AddField` `coupon`; `AddField` `coupon`; `AddField` `coupon`; `AddField` `coupon`; `AddField` `coupon`; `AddField` `coupon`; `AddField` `coupon`; `AddField` `coupon`; `AddField` `order`; `CreateModel` `ReferralPartner` *(+17 more)* |
| `0006_payment_receiving_account_number_payment_rejected_at_and_more` | `commerce.0005_coupon_allow_self_referral_and_more`, `core_platform.0004_alter_transactionaloutboxevent_status` | 20 | `AddField` `payment`; `AddField` `payment`; `AddField` `payment`; `AddField` `payment`; `AddField` `payment`; `AddField` `payment`; `AddField` `payment`; `CreateModel` `PaymentReceivingAccount`; `AddField` `payment`; `CreateModel` `PaymentReceivingAccountPeriod` *(+9 more)* |
| `0007_alter_invoice_options_and_more` | `commerce.0006_payment_receiving_account_number_payment_rejected_at_and_more` | 24 | `RemoveConstraint` `paymentreceivingaccount`; `RemoveConstraint` `paymentreceivingaccount`; `AddField` `invoice`; `AddField` `invoice`; `AddField` `invoice`; `AddField` `invoice`; `AddField` `invoice`; `AddField` `invoice`; `AddField` `invoice`; `AddField` `invoice` *(+12 more)* |
| `0008_paymentqrcode_payment_qr_code_and_more` | `commerce.0007_alter_invoice_options_and_more` | 5 | `CreateModel` `PaymentQRCode`; `AddField` `payment`; `AddIndex` `paymentqrcode`; `AddIndex` `paymentqrcode`; `AddConstraint` `paymentqrcode` |
| `0009_order_coupon_order_coupon_reservation_id_and_more` | `commerce.0008_paymentqrcode_payment_qr_code_and_more` | 3 | `AddField` `order`; `AddField` `order`; `AlterField` `couponusage` |
| `0010_account_financialperiod_journalentry_journalline_and_more` | `commerce.0009_order_coupon_order_coupon_reservation_id_and_more` | 11 | `CreateModel` `Account`; `CreateModel` `FinancialPeriod`; `CreateModel` `JournalEntry`; `CreateModel` `JournalLine`; `CreateModel` `SettlementBatch`; `CreateModel` `SettlementStatementRow`; `AddIndex` `journalentry`; `AddIndex` `journalentry`; `AddConstraint` `journalline`; `AddConstraint` `journalline` *(+1 more)* |
| `0011_invoice_fx_rate_snapshot_order_base_currency_and_more` | `commerce.0010_account_financialperiod_journalentry_journalline_and_more` | 8 | `AddField` `invoice`; `AddField` `order`; `AddField` `order`; `AddField` `order`; `AddField` `partnerpayout`; `AddField` `payment`; `AddField` `payment`; `CreateModel` `RiskAlert` |

### `marketing` (3 Migrations)

| Migration | Dependencies | Operations Count | Operations Summary |
| :--- | :--- | :---: | :--- |
| `0001_initial` | `commerce.0001_initial` | 2 | `CreateModel` `MarketingCampaign`; `CreateModel` `MarketingEvent` |
| `0002_initial` | `marketing.0001_initial` | 3 | `AddField` `marketingevent`; `AddIndex` `marketingevent`; `AddIndex` `marketingevent` |
| `0003_alter_marketingcampaign_options_and_more` | `marketing.0002_initial` | 2 |  |

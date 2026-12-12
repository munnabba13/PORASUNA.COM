# PORASUNA — Complete Relational Database Schema (`DATABASE_SCHEMA.md`)

> **Extracted Authoritatively From:** Live Django ORM & 35 Migrations across `apps/api` (`scratch/db_models_dump.json`)  
> **Totals:** **50 Models / Custom Tables** (`core_platform`: 3, `users_auth`: 9, `ebooks`: 12, `commerce`: 24, `marketing`: 2) + Django M2M join tables (`users_groups`, `users_user_permissions`, `ebook_combos_ebooks`, `coupons_applicable_ebooks`, `coupons_applicable_combos`, `commission_records` / `partner_payouts` FK links)  
> **Reconciliation Note:** Earlier `docs/database.md` & `docs/database-schema.md` referenced a stale **24-table** pivot design and non-existent `database/schema.sql`. Notice `User` table name is `users` (not `users_auth`). All monetary fields use fixed-point `DecimalField(max_digits=14, decimal_places=2)` (and `fx_rate_snapshot` uses `14,6`).  
> **Digital & Smart Meter Tables:** `0` (`Not Implemented`).

---

## 1. Global Schema Conventions & PostgreSQL Notes

- **Primary Keys:** Domain entities use `UUIDField(primary_key=True, default=uuid.uuid4)` (`Role`, `PlatformSetting`, `GlobalAuthSetting`, `StorageConnection`, `Account`, `FinancialPeriod` use `CharField` string PKs; link tables `UserRole`, `OrderItem`, `JournalLine` use `BigAutoField` or UUID PKs per table details below).
- **Timezone & Currency:** All timestamps are timezone-aware (`TIMESTAMPTZ` in PostgreSQL, `Asia/Dhaka` display / UTC storage). Monetary amounts use `NUMERIC(14,2)` (`Decimal`); base ledger currency is `BDT` with immutable `fx_rate_snapshot` (`NUMERIC(14,6)`).
- **PgBouncer Pooling:** Production PostgreSQL behind PgBouncer transaction pooling requires `CONN_MAX_AGE = 0` (`config/settings/base.py:95`).
- **External SQL Files Status:** `apps/core_platform/management/commands/apply_db_objects.py` references `database/schema.sql` and `database/roles.sql`, neither of which exists in the live workspace (`database/` directory absent). All schema constraints live in Django models & migrations.
- **ORM Note on Many-to-Many Fields:** Django M2M fields (e.g., `EBookCombo.ebooks`, `Coupon.applicable_ebooks`, `User.groups`) create implicit join tables managed by Django without separate ORM model classes unless specified.

---

## 2. Quick Summary Index (All 50 Models)

| # | App | Model | `db_table` | Fields | Indexes | Constraints | `unique_together` |
| :---: | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| 1 | `core_platform` | `TransactionalOutboxEvent` | `transactional_outbox_events` | 10 | 0 | 0 | — |
| 2 | `core_platform` | `AuditLog` | `audit_logs` | 9 | 2 | 0 | — |
| 3 | `core_platform` | `PlatformSetting` | `platform_settings` | 5 | 0 | 0 | — |
| 4 | `users_auth` | `Role` | `roles` | 5 | 0 | 0 | — |
| 5 | `users_auth` | `User` | `users` | 23 | 3 | 1 | — |
| 6 | `users_auth` | `UserRole` | `user_roles` | 5 | 0 | 0 | (user, role) |
| 7 | `users_auth` | `UserDevice` | `user_devices` | 11 | 1 | 0 | (user, device_fingerprint) |
| 8 | `users_auth` | `UserSession` | `user_sessions` | 8 | 2 | 0 | — |
| 9 | `users_auth` | `GlobalAuthSetting` | `auth_system_settings` | 4 | 0 | 0 | — |
| 10 | `users_auth` | `OTPVerification` | `otp_verifications` | 13 | 3 | 0 | — |
| 11 | `users_auth` | `StaffProfile` | `staff_profiles` | 6 | 0 | 0 | — |
| 12 | `users_auth` | `SupportDeviceResetAudit` | `support_device_reset_audits` | 8 | 3 | 0 | — |
| 13 | `ebooks` | `EBookCategory` | `ebook_categories` | 8 | 0 | 0 | — |
| 14 | `ebooks` | `EBookAuthor` | `ebook_authors` | 7 | 0 | 0 | — |
| 15 | `ebooks` | `EBook` | `ebooks` | 17 | 3 | 0 | — |
| 16 | `ebooks` | `EBookFile` | `ebook_files` | 10 | 0 | 0 | — |
| 17 | `ebooks` | `StorageConnection` | `storage_connections` | 7 | 0 | 0 | — |
| 18 | `ebooks` | `BookEntitlement` | `book_entitlements` | 8 | 1 | 0 | (user, ebook) |
| 19 | `ebooks` | `ReadingProgress` | `reading_progress` | 9 | 1 | 0 | (user, ebook) |
| 20 | `ebooks` | `EBookCombo` | `ebook_combos` | 14 | 0 | 0 | — |
| 21 | `ebooks` | `EBookBookmark` | `ebook_bookmarks` | 9 | 1 | 0 | — |
| 22 | `ebooks` | `EBookStudyNote` | `ebook_study_notes` | 11 | 1 | 0 | — |
| 23 | `ebooks` | `DailyReadingActivity` | `ebook_daily_reading_activity` | 7 | 0 | 0 | (user, activity_date) |
| 24 | `ebooks` | `UserReaderPreference` | `ebook_user_reader_preferences` | 4 | 0 | 0 | — |
| 25 | `commerce` | `Order` | `orders` | 22 | 2 | 0 | — |
| 26 | `commerce` | `OrderItem` | `order_items` | 6 | 0 | 0 | (order, ebook) |
| 27 | `commerce` | `PaymentReceivingAccount` | `payment_receiving_accounts` | 13 | 3 | 2 | — |
| 28 | `commerce` | `PaymentReceivingAccountPeriod` | `payment_receiving_account_periods` | 8 | 1 | 0 | — |
| 29 | `commerce` | `PaymentQRCode` | `payment_qr_codes` | 22 | 2 | 1 | — |
| 30 | `commerce` | `Payment` | `payments` | 23 | 5 | 0 | — |
| 31 | `commerce` | `Invoice` | `invoices` | 22 | 2 | 0 | — |
| 32 | `commerce` | `Refund` | `refunds` | 9 | 0 | 0 | — |
| 33 | `commerce` | `Coupon` | `coupons` | 21 | 0 | 0 | — |
| 34 | `commerce` | `CouponReservation` | `coupon_reservations` | 5 | 0 | 0 | — |
| 35 | `commerce` | `CouponUsage` | `coupon_usages` | 6 | 0 | 0 | — |
| 36 | `commerce` | `ReferralPartner` | `referral_partners` | 17 | 2 | 0 | — |
| 37 | `commerce` | `ReferralClick` | `referral_clicks` | 9 | 1 | 0 | — |
| 38 | `commerce` | `UserReferralAttribution` | `user_referral_attributions` | 7 | 0 | 0 | — |
| 39 | `commerce` | `PartnerPayout` | `partner_payouts` | 13 | 2 | 0 | — |
| 40 | `commerce` | `CommissionRecord` | `commission_records` | 22 | 3 | 0 | — |
| 41 | `commerce` | `CommissionAdjustment` | `commission_adjustments` | 11 | 2 | 0 | — |
| 42 | `commerce` | `Account` | `accounting_accounts` | 9 | 0 | 0 | — |
| 43 | `commerce` | `FinancialPeriod` | `financial_periods` | 11 | 0 | 0 | — |
| 44 | `commerce` | `JournalEntry` | `accounting_journal_entries` | 17 | 2 | 0 | — |
| 45 | `commerce` | `JournalLine` | `accounting_journal_lines` | 6 | 0 | 2 | — |
| 46 | `commerce` | `SettlementBatch` | `settlement_batches` | 15 | 0 | 0 | — |
| 47 | `commerce` | `SettlementStatementRow` | `settlement_statement_rows` | 15 | 1 | 0 | — |
| 48 | `commerce` | `RiskAlert` | `commerce_risk_alerts` | 14 | 2 | 0 | — |
| 49 | `marketing` | `MarketingCampaign` | `marketing_campaigns` | 9 | 1 | 0 | — |
| 50 | `marketing` | `MarketingEvent` | `marketing_events` | 13 | 2 | 0 | — |

---

## Domain 1: Core Platform (`apps.core_platform` — 3 Models)

### `core_platform.TransactionalOutboxEvent` (`db_table = 'transactional_outbox_events')
- **Ordering:** `['created_at']`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `event_type` | `CharField` | — | INDEX, NOT NULL, len=120 |
| `payload` | `JSONField` | `<class 'dict'>` | NOT NULL |
| `status` | `CharField` | `'PENDING'` | INDEX, NOT NULL, len=20, choices=[P, P, D, F] |
| `created_at` | `DateTimeField` | — | INDEX, NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |
| `dispatched_at` | `DateTimeField` | — | NULL |
| `next_retry_at` | `DateTimeField` | — | INDEX, NULL |
| `retry_count` | `IntegerField` | `0` | NOT NULL |
| `error_log` | `TextField` | `''` | NOT NULL |

### `core_platform.AuditLog` (`db_table = 'audit_logs')
- **Indexes:** `[{'name': 'idx_audit_actor_created', 'fields': ['actor_user', '-created_at']}, {'name': 'idx_audit_resource', 'fields': ['resource_type', 'resource_id']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `actor_user` (`actor_user_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `action` | `CharField` | — | NOT NULL, len=100 |
| `resource_type` | `CharField` | — | NOT NULL, len=50 |
| `resource_id` | `CharField` | — | NOT NULL, len=100 |
| `ip_address` | `GenericIPAddressField` | — | NOT NULL |
| `user_agent` | `TextField` | — | NOT NULL |
| `payload` | `JSONField` | `<class 'dict'>` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `core_platform.PlatformSetting` (`db_table = 'platform_settings')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `CharField` | — | PK, UNIQUE, NOT NULL, len=100 |
| `value` | `JSONField` | `<class 'dict'>` | NOT NULL |
| `description` | `TextField` | — | NULL |
| `is_public` | `BooleanField` | `False` | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |

---

## Domain 2: Identity, Devices, Sessions & RBAC (`apps.users_auth` — 9 Models)

### `users_auth.Role` (`db_table = 'roles')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `CharField` | — | PK, UNIQUE, NOT NULL, len=30 |
| `name` | `CharField` | — | NOT NULL, len=100 |
| `description` | `TextField` | — | NULL |
| `is_system_role` | `BooleanField` | `False` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `users_auth.User` (`db_table = 'users')
- **Indexes:** `[{'name': 'idx_users_email', 'fields': ['email']}, {'name': 'idx_users_phone', 'fields': ['phone']}, {'name': 'idx_users_created_at', 'fields': ['-created_at']}]` | **Constraints:** `[{'name': 'uniq_users_email_lower', 'type': 'UniqueConstraint'}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `is_superuser` | `BooleanField` | `False` | NOT NULL |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `legacy_id` | `BigIntegerField` | — | UNIQUE, NULL |
| `email` | `CharField` | — | UNIQUE, NULL, len=254 |
| `phone` | `CharField` | — | UNIQUE, NULL, len=20 |
| `password` | `CharField` | — | NOT NULL, len=255 |
| `first_name` | `CharField` | — | NOT NULL, len=100 |
| `last_name` | `CharField` | — | NULL, len=100 |
| `avatar_url` | `TextField` | — | NULL |
| `is_active` | `BooleanField` | `True` | NOT NULL |
| `is_staff` | `BooleanField` | `False` | NOT NULL |
| `email_verified` | `BooleanField` | `False` | NOT NULL |
| `phone_verified` | `BooleanField` | `False` | NOT NULL |
| `curriculum_type` | `CharField` | `''` | NOT NULL, len=30 |
| `grade_level` | `CharField` | `''` | NOT NULL, len=30 |
| `totp_secret` | `CharField` | `''` | NOT NULL, len=64 |
| `totp_enabled` | `BooleanField` | `False` | NOT NULL |
| `token_version` | `PositiveIntegerField` | `0` | NOT NULL |
| `last_login` | `DateTimeField` | — | NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |
| `groups` | `ManyToManyField` | — | NOT NULL, FK -> `auth.Group` (`None`) |
| `user_permissions` | `ManyToManyField` | — | NOT NULL, FK -> `auth.Permission` (`None`) |

### `users_auth.UserRole` (`db_table = 'user_roles')
- **`unique_together`:** `[['user', 'role']]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `BigAutoField` | — | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`CASCADE`) |
| `role` (`role_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.Role` (`RESTRICT`) |
| `assigned_by` (`assigned_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `assigned_at` | `DateTimeField` | — | NOT NULL |

### `users_auth.UserDevice` (`db_table = 'user_devices')
- **`unique_together`:** `[['user', 'device_fingerprint']]` | **Indexes:** `[{'name': 'idx_user_devices_active', 'fields': ['user', 'is_active']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`CASCADE`) |
| `device_fingerprint` | `CharField` | — | NOT NULL, len=64 |
| `device_name` | `CharField` | — | NOT NULL, len=128 |
| `device_type` | `CharField` | `'WEB'` | NOT NULL, len=30, choices=[W, A, I] |
| `user_agent` | `TextField` | — | NOT NULL |
| `ip_address` | `GenericIPAddressField` | — | NOT NULL |
| `slot_number` | `SmallIntegerField` | `1` | NOT NULL |
| `is_active` | `BooleanField` | `True` | NOT NULL |
| `registered_at` | `DateTimeField` | — | NOT NULL |
| `last_active_at` | `DateTimeField` | — | NOT NULL |

### `users_auth.UserSession` (`db_table = 'user_sessions')
- **Indexes:** `[{'name': 'idx_sess_user_active', 'fields': ['user', 'is_revoked', 'expires_at']}, {'name': 'idx_sess_active_exp', 'fields': ['is_revoked', 'expires_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`CASCADE`) |
| `device` (`device_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.UserDevice` (`CASCADE`) |
| `refresh_token_hash` | `CharField` | — | UNIQUE, NOT NULL, len=64 |
| `ip_address` | `GenericIPAddressField` | — | NOT NULL |
| `expires_at` | `DateTimeField` | — | NOT NULL |
| `is_revoked` | `BooleanField` | `False` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `users_auth.GlobalAuthSetting` (`db_table = 'auth_system_settings')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `key` | `CharField` | — | PK, UNIQUE, NOT NULL, len=100 |
| `value` | `JSONField` | `<class 'dict'>` | NOT NULL |
| `description` | `CharField` | — | NOT NULL, len=255 |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `users_auth.OTPVerification` (`db_table = 'otp_verifications')
- **Indexes:** `[{'name': 'idx_otp_email_purpose', 'fields': ['email', 'otp_purpose', 'is_consumed', '-created_at']}, {'name': 'idx_otp_phone_purpose', 'fields': ['phone', 'otp_purpose', 'is_consumed', '-created_at']}, {'name': 'idx_otp_active_exp', 'fields': ['is_consumed', 'expires_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `phone` | `CharField` | — | NULL, len=20 |
| `email` | `CharField` | — | NULL, len=254 |
| `channel` | `CharField` | `'EMAIL'` | NOT NULL, len=20, choices=[E, S, B] |
| `raw_code` | `CharField` | — | NULL, len=10 |
| `otp_code_hash` | `CharField` | — | NOT NULL, len=64 |
| `otp_purpose` | `CharField` | `'LOGIN'` | NOT NULL, len=30, choices=[L, R, P, D] |
| `attempts_count` | `SmallIntegerField` | `0` | NOT NULL |
| `expires_at` | `DateTimeField` | — | NOT NULL |
| `is_consumed` | `BooleanField` | `False` | NOT NULL |
| `used_for_login_at` | `DateTimeField` | — | NULL |
| `ip_address` | `GenericIPAddressField` | — | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `users_auth.StaffProfile` (`db_table = 'staff_profiles')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `OneToOneField` | — | UNIQUE, INDEX, NOT NULL, FK -> `users_auth.User` (`RESTRICT`) |
| `employee_code` | `CharField` | — | UNIQUE, NOT NULL, len=50 |
| `department` | `CharField` | — | NOT NULL, len=100 |
| `designation` | `CharField` | — | NOT NULL, len=100 |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `users_auth.SupportDeviceResetAudit` (`db_table = 'support_device_reset_audits')
- **Indexes:** `[{'name': 'idx_dev_rst_aud_usr', 'fields': ['user']}, {'name': 'idx_dev_rst_aud_agt', 'fields': ['agent']}, {'name': 'idx_dev_rst_aud_crt', 'fields': ['-created_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`RESTRICT`) |
| `agent` (`agent_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`RESTRICT`) |
| `otp_verified_at` | `DateTimeField` | — | NULL |
| `reason` | `TextField` | — | NOT NULL |
| `ip_address` | `GenericIPAddressField` | — | NOT NULL |
| `user_agent` | `TextField` | — | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

---

## Domain 3: Digital Books, Combos, Entitlements & Reader (`apps.ebooks` — 12 Models)

### `ebooks.EBookCategory` (`db_table = 'ebook_categories')
- **Ordering:** `['display_order', 'name']`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `name` | `CharField` | — | NOT NULL, len=150 |
| `slug` | `SlugField` | — | UNIQUE, INDEX, NOT NULL, len=160 |
| `parent` (`parent_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `ebooks.EBookCategory` (`CASCADE`) |
| `icon_url` | `TextField` | — | NULL |
| `display_order` | `IntegerField` | `0` | NOT NULL |
| `is_active` | `BooleanField` | `True` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `ebooks.EBookAuthor` (`db_table = 'ebook_authors')
- **Ordering:** `['name']`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `name` | `CharField` | — | NOT NULL, len=150 |
| `slug` | `SlugField` | — | UNIQUE, INDEX, NOT NULL, len=170 |
| `bio` | `TextField` | — | NULL |
| `avatar_url` | `TextField` | — | NULL |
| `is_active` | `BooleanField` | `True` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `ebooks.EBook` (`db_table = 'ebooks')
- **Indexes:** `[{'name': 'idx_ebooks_status_pub', 'fields': ['status', 'published_at']}, {'name': 'idx_ebooks_cat_status', 'fields': ['category', 'status']}, {'name': 'idx_ebooks_auth_status', 'fields': ['author', 'status']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `title` | `CharField` | — | NOT NULL, len=255 |
| `slug` | `SlugField` | — | UNIQUE, INDEX, NOT NULL, len=280 |
| `category` (`category_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `ebooks.EBookCategory` (`RESTRICT`) |
| `author` (`author_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `ebooks.EBookAuthor` (`RESTRICT`) |
| `regular_price` | `DecimalField` | — | NOT NULL |
| `sale_price` | `DecimalField` | — | NULL |
| `cover_image_url` | `TextField` | — | NULL |
| `description` | `TextField` | — | NULL |
| `total_pages` | `IntegerField` | `0` | NOT NULL |
| `sample_pages_spec` | `CharField` | `''` | NOT NULL, len=255 |
| `is_downloadable` | `BooleanField` | `False` | NOT NULL |
| `storage_provider` | `CharField` | `'server_local'` | NOT NULL, len=30, choices=[s, g] |
| `status` | `CharField` | `'DRAFT'` | NOT NULL, len=20, choices=[D, P, A] |
| `published_at` | `DateTimeField` | — | NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `ebooks.EBookFile` (`db_table = 'ebook_files')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `ebook` (`ebook_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `ebooks.EBook` (`CASCADE`) |
| `direct_pdf_file` | `FileField` | — | NULL |
| `storage_provider` | `CharField` | `'server_local'` | NOT NULL, len=30 |
| `file_path_or_id` | `TextField` | `''` | NOT NULL |
| `file_format` | `CharField` | `'pdf'` | NOT NULL, len=10, choices=[p, h] |
| `file_size_bytes` | `BigIntegerField` | `0` | NOT NULL |
| `sha256_hash` | `CharField` | `''` | NOT NULL, len=64 |
| `is_sample` | `BooleanField` | `False` | NOT NULL |
| `uploaded_at` | `DateTimeField` | — | NOT NULL |

### `ebooks.StorageConnection` (`db_table = 'storage_connections')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `CharField` | — | PK, UNIQUE, NOT NULL, len=50 |
| `provider` | `CharField` | — | NOT NULL, len=30, choices=[g, s] |
| `credentials_json` | `JSONField` | — | NULL |
| `base_path_or_folder_id` | `TextField` | — | NOT NULL |
| `is_active` | `BooleanField` | `True` | NOT NULL |
| `health_status` | `CharField` | `'HEALTHY'` | NOT NULL, len=20 |
| `last_checked_at` | `DateTimeField` | — | NOT NULL |

### `ebooks.BookEntitlement` (`db_table = 'book_entitlements')
- **`unique_together`:** `[['user', 'ebook']]` | **Indexes:** `[{'name': 'idx_entitlements_user_status', 'fields': ['user', 'status']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`RESTRICT`) |
| `ebook` (`ebook_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `ebooks.EBook` (`RESTRICT`) |
| `order` (`order_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.Order` (`RESTRICT`) |
| `is_download_allowed` | `BooleanField` | `False` | NOT NULL |
| `status` | `CharField` | `'ACTIVE'` | NOT NULL, len=20, choices=[A, R] |
| `granted_at` | `DateTimeField` | — | NOT NULL |
| `revoked_at` | `DateTimeField` | — | NULL |

### `ebooks.ReadingProgress` (`db_table = 'reading_progress')
- **`unique_together`:** `[['user', 'ebook']]` | **Indexes:** `[{'name': 'idx_read_prog_user_upd', 'fields': ['user', 'updated_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`CASCADE`) |
| `ebook` (`ebook_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `ebooks.EBook` (`CASCADE`) |
| `last_read_page` | `IntegerField` | `1` | NOT NULL |
| `total_pages` | `IntegerField` | `1` | NOT NULL |
| `scroll_offset_ratio` | `DecimalField` | `0.0` | NOT NULL |
| `reading_percentage` | `DecimalField` | `0.0` | NOT NULL |
| `last_device_name` | `CharField` | — | NULL, len=128 |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `ebooks.EBookCombo` (`db_table = 'ebook_combos')
- **Ordering:** `['display_order', '-created_at']`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `title` | `CharField` | — | NOT NULL, len=255 |
| `slug` | `SlugField` | — | UNIQUE, INDEX, NOT NULL, len=280 |
| `tagline` | `CharField` | — | NULL, len=255 |
| `description` | `TextField` | — | NULL |
| `cover_image_url` | `TextField` | — | NULL |
| `regular_price` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `combo_price` | `DecimalField` | — | NOT NULL |
| `badge_text` | `CharField` | `'স্পেশাল কম্বো অফার'` | NOT NULL, len=100 |
| `is_active` | `BooleanField` | `True` | NOT NULL |
| `display_order` | `IntegerField` | `0` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |
| `ebooks` | `ManyToManyField` | — | NOT NULL, FK -> `ebooks.EBook` (`None`) |

### `ebooks.EBookBookmark` (`db_table = 'ebook_bookmarks')
- **Ordering:** `['page_number', '-created_at']` | **Indexes:** `[{'name': 'idx_bk_user_ebook_page', 'fields': ['user', 'ebook', 'page_number']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`CASCADE`) |
| `ebook` (`ebook_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `ebooks.EBook` (`CASCADE`) |
| `page_number` | `IntegerField` | `1` | NOT NULL |
| `title` | `CharField` | — | NOT NULL, len=200 |
| `snippet` | `TextField` | `''` | NOT NULL |
| `color` | `CharField` | `'emerald'` | NOT NULL, len=20 |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `ebooks.EBookStudyNote` (`db_table = 'ebook_study_notes')
- **Ordering:** `['page_number', '-created_at']` | **Indexes:** `[{'name': 'idx_sn_user_ebook_page', 'fields': ['user', 'ebook', 'page_number']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`CASCADE`) |
| `ebook` (`ebook_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `ebooks.EBook` (`CASCADE`) |
| `page_number` | `IntegerField` | `1` | NOT NULL |
| `note_type` | `CharField` | `'note'` | NOT NULL, len=20, choices=[h, n, f] |
| `color` | `CharField` | `'yellow'` | NOT NULL, len=20, choices=[y, e, s, r] |
| `quote_text` | `TextField` | `''` | NOT NULL |
| `note_text` | `TextField` | `''` | NOT NULL |
| `is_mastered` | `BooleanField` | `False` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `ebooks.DailyReadingActivity` (`db_table = 'ebook_daily_reading_activity')
- **Ordering:** `['-activity_date']` | **`unique_together`:** `[['user', 'activity_date']]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`CASCADE`) |
| `activity_date` | `DateField` | — | NOT NULL |
| `seconds_spent` | `IntegerField` | `0` | NOT NULL |
| `pages_turned` | `IntegerField` | `0` | NOT NULL |
| `last_ebook` (`last_ebook_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `ebooks.EBook` (`SET_NULL`) |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `ebooks.UserReaderPreference` (`db_table = 'ebook_user_reader_preferences')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `OneToOneField` | — | UNIQUE, INDEX, NOT NULL, FK -> `users_auth.User` (`CASCADE`) |
| `preferences` | `JSONField` | `<class 'dict'>` | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |

---

## Domain 4: Commerce, MFS/QR, Accounting Ledger, Recon, Fraud & Referrals (`apps.commerce` — 24 Models)

### `commerce.Order` (`db_table = 'orders')
- **Indexes:** `[{'name': 'idx_orders_user_status', 'fields': ['user', 'order_status']}, {'name': 'idx_orders_status_created', 'fields': ['order_status', '-created_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `order_number` | `CharField` | — | UNIQUE, NOT NULL, len=32 |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`RESTRICT`) |
| `order_status` | `CharField` | `'PENDING'` | NOT NULL, len=30, choices=[P, P, C, F, C, R] |
| `subtotal_amount` | `DecimalField` | `0.0` | NOT NULL |
| `discount_amount` | `DecimalField` | `0.0` | NOT NULL |
| `payable_amount` | `DecimalField` | — | NOT NULL |
| `currency` | `CharField` | `'BDT'` | NOT NULL, len=3 |
| `base_currency` | `CharField` | `'BDT'` | NOT NULL, len=3 |
| `fx_rate_snapshot` | `DecimalField` | `Decimal('1.000000')` | NOT NULL |
| `base_payable_amount` | `DecimalField` | — | NULL |
| `utm_source` | `CharField` | — | NULL, len=100 |
| `utm_campaign` | `CharField` | — | NULL, len=150 |
| `combo` (`combo_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `ebooks.EBookCombo` (`SET_NULL`) |
| `combo_title` | `CharField` | — | NULL, len=255 |
| `coupon` (`coupon_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.Coupon` (`SET_NULL`) |
| `coupon_reservation_id` | `UUIDField` | — | NULL |
| `referral_partner` (`referral_partner_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.ReferralPartner` (`SET_NULL`) |
| `attribution_source` | `CharField` | `'NONE'` | NOT NULL, len=30, choices=[N, C, R, U] |
| `completed_at` | `DateTimeField` | — | NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `commerce.OrderItem` (`db_table = 'order_items')
- **`unique_together`:** `[['order', 'ebook']]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `order` (`order_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.Order` (`CASCADE`) |
| `ebook` (`ebook_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `ebooks.EBook` (`RESTRICT`) |
| `unit_price` | `DecimalField` | — | NOT NULL |
| `final_price` | `DecimalField` | — | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.PaymentReceivingAccount` (`db_table = 'payment_receiving_accounts')
- **Indexes:** `[{'name': 'idx_recv_acc_method_active', 'fields': ['method', 'is_active']}, {'name': 'idx_recv_method_type_active', 'fields': ['method', 'account_type', 'is_active']}, {'name': 'idx_recv_acc_method_act_dt', 'fields': ['method', '-activated_at']}]` | **Constraints:** `[{'name': 'uniq_recv_acc_method_type_num', 'type': 'UniqueConstraint'}, {'name': 'uniq_active_recv_acc_method_type', 'type': 'UniqueConstraint'}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `method` | `CharField` | — | INDEX, NOT NULL, len=20, choices=[B, N] |
| `account_number` | `CharField` | — | INDEX, NOT NULL, len=20 |
| `account_type` | `CharField` | `'personal'` | NOT NULL, len=20, choices=[p, m, a] |
| `label` | `CharField` | `''` | NOT NULL, len=120 |
| `is_active` | `BooleanField` | `True` | INDEX, NOT NULL |
| `activated_at` | `DateTimeField` | — | NULL |
| `deactivated_at` | `DateTimeField` | — | NULL |
| `created_by` (`created_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `updated_by` (`updated_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `notes` | `TextField` | `''` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `commerce.PaymentReceivingAccountPeriod` (`db_table = 'payment_receiving_account_periods')
- **Ordering:** `['-activated_at']` | **Indexes:** `[{'name': 'idx_recv_per_acc_act', 'fields': ['account', '-activated_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `account` (`account_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.PaymentReceivingAccount` (`CASCADE`) |
| `activated_at` | `DateTimeField` | — | NOT NULL |
| `deactivated_at` | `DateTimeField` | — | NULL |
| `activated_by` (`activated_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `deactivated_by` (`deactivated_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `reason` | `CharField` | `''` | NOT NULL, len=255 |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.PaymentQRCode` (`db_table = 'payment_qr_codes')
- **Ordering:** `['-created_at']` | **Indexes:** `[{'name': 'idx_qr_gw_active_enabled', 'fields': ['gateway_key', 'is_active', 'is_enabled']}, {'name': 'idx_qr_recv_acc_created', 'fields': ['receiving_account', '-created_at']}]` | **Constraints:** `[{'name': 'uniq_active_qr_per_method_type', 'type': 'UniqueConstraint'}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `method` | `CharField` | — | INDEX, NOT NULL, len=20, choices=[B, N] |
| `account_type` | `CharField` | `'personal'` | INDEX, NOT NULL, len=20, choices=[p, m, a] |
| `gateway_key` | `CharField` | — | INDEX, NOT NULL, len=30 |
| `receiving_account` (`receiving_account_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.PaymentReceivingAccount` (`SET_NULL`) |
| `receiving_account_number_snapshot` | `CharField` | `''` | NOT NULL, len=20 |
| `title` | `CharField` | `''` | NOT NULL, len=120 |
| `storage_key` | `CharField` | `''` | NOT NULL, len=255 |
| `original_filename` | `CharField` | `''` | NOT NULL, len=255 |
| `mime_type` | `CharField` | `'image/png'` | NOT NULL, len=50 |
| `file_size_bytes` | `PositiveIntegerField` | `0` | NOT NULL |
| `width` | `PositiveIntegerField` | `0` | NOT NULL |
| `height` | `PositiveIntegerField` | `0` | NOT NULL |
| `sha256_hash` | `CharField` | `''` | INDEX, NOT NULL, len=64 |
| `is_active` | `BooleanField` | `True` | INDEX, NOT NULL |
| `is_enabled` | `BooleanField` | `True` | INDEX, NOT NULL |
| `replaced_by` (`replaced_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.PaymentQRCode` (`SET_NULL`) |
| `deactivated_at` | `DateTimeField` | — | NULL |
| `uploaded_by` (`uploaded_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `updated_by` (`updated_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `commerce.Payment` (`db_table = 'payments')
- **Indexes:** `[{'name': 'idx_payments_trx', 'fields': ['transaction_id']}, {'name': 'idx_payments_status_created', 'fields': ['status', '-created_at']}, {'name': 'idx_pay_recv_acc_status', 'fields': ['receiving_account', 'status', '-created_at']}, {'name': 'idx_pay_gw_recv_num_st', 'fields': ['gateway', 'receiving_account_number', 'status']}, {'name': 'idx_pay_gw_created', 'fields': ['gateway', '-created_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `order` (`order_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.Order` (`RESTRICT`) |
| `gateway` | `CharField` | `'bkash'` | NOT NULL, len=30 |
| `transaction_id` | `CharField` | — | UNIQUE, NULL, len=100 |
| `payment_id` | `CharField` | — | UNIQUE, NOT NULL, len=100 |
| `amount` | `DecimalField` | — | NOT NULL |
| `currency` | `CharField` | `'BDT'` | NOT NULL, len=3 |
| `settlement_currency` | `CharField` | `'BDT'` | NOT NULL, len=3 |
| `fx_rate_snapshot` | `DecimalField` | `Decimal('1.000000')` | NOT NULL |
| `status` | `CharField` | `'PENDING'` | NOT NULL, len=30, choices=[I, P, S, P, S, F, C, R...] |
| `receiving_account` (`receiving_account_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.PaymentReceivingAccount` (`RESTRICT`) |
| `receiving_account_period` (`receiving_account_period_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.PaymentReceivingAccountPeriod` (`SET_NULL`) |
| `qr_code` (`qr_code_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.PaymentQRCode` (`SET_NULL`) |
| `receiving_account_number` | `CharField` | — | INDEX, NULL, len=20 |
| `sender_phone` | `CharField` | — | INDEX, NULL, len=20 |
| `submitted_at` | `DateTimeField` | — | NULL |
| `raw_gateway_response` | `JSONField` | — | NULL |
| `verified_at` | `DateTimeField` | — | NULL |
| `verified_by` (`verified_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `rejected_at` | `DateTimeField` | — | NULL |
| `rejected_by` (`rejected_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `rejection_reason` | `TextField` | `''` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.Invoice` (`db_table = 'invoices')
- **Indexes:** `[{'name': 'idx_inv_receipt_status_dt', 'fields': ['receipt_status', '-created_at']}, {'name': 'idx_inv_gw_acctype', 'fields': ['gateway_snapshot', 'account_type_snapshot']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `invoice_number` | `CharField` | — | UNIQUE, NOT NULL, len=32 |
| `order` (`order_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.Order` (`RESTRICT`) |
| `payment` (`payment_id`) | `OneToOneField` | — | UNIQUE, INDEX, NULL, FK -> `commerce.Payment` (`SET_NULL`) |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`RESTRICT`) |
| `total_amount` | `DecimalField` | — | NOT NULL |
| `fx_rate_snapshot` | `DecimalField` | `Decimal('1.000000')` | NOT NULL |
| `receipt_status` | `CharField` | `'ISSUED'` | INDEX, NOT NULL, len=30, choices=[P, I, P, R, C] |
| `payment_method_snapshot` | `CharField` | `''` | NOT NULL, len=20 |
| `account_type_snapshot` | `CharField` | `''` | NOT NULL, len=20 |
| `gateway_snapshot` | `CharField` | `''` | INDEX, NOT NULL, len=30 |
| `receiving_account` (`receiving_account_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.PaymentReceivingAccount` (`SET_NULL`) |
| `receiving_account_number_snapshot` | `CharField` | `''` | INDEX, NOT NULL, len=20 |
| `transaction_id_snapshot` | `CharField` | `''` | NOT NULL, len=100 |
| `sender_phone_snapshot` | `CharField` | `''` | NOT NULL, len=20 |
| `verified_at` | `DateTimeField` | — | NULL |
| `verified_by_name` | `CharField` | `''` | NOT NULL, len=150 |
| `refunded_at` | `DateTimeField` | — | NULL |
| `refund_reference` | `CharField` | `''` | NOT NULL, len=100 |
| `refunded_amount` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `pdf_url` | `TextField` | — | NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.Refund` (`db_table = 'refunds')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `order` (`order_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.Order` (`RESTRICT`) |
| `payment` (`payment_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.Payment` (`RESTRICT`) |
| `amount` | `DecimalField` | — | NOT NULL |
| `reason` | `TextField` | — | NOT NULL |
| `status` | `CharField` | `'COMPLETED'` | NOT NULL, len=30, choices=[P, C, R] |
| `gateway_refund_id` | `CharField` | — | NULL, len=100 |
| `approved_by` (`approved_by_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`RESTRICT`) |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.Coupon` (`db_table = 'coupons')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `code` | `CharField` | — | UNIQUE, NOT NULL, len=50 |
| `partner` (`partner_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.ReferralPartner` (`SET_NULL`) |
| `discount_type` | `CharField` | — | NOT NULL, len=20, choices=[P, F] |
| `discount_value` | `DecimalField` | — | NOT NULL |
| `max_discount_cap` | `DecimalField` | — | NULL |
| `min_order_amount` | `DecimalField` | `0.0` | NOT NULL |
| `commission_type` | `CharField` | — | NULL, len=20, choices=[P, F] |
| `commission_rate` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `commission_basis` | `CharField` | `'DISCOUNTED_PRICE'` | NOT NULL, len=30, choices=[P, D, N] |
| `commission_enabled` | `BooleanField` | `True` | NOT NULL |
| `allow_self_referral` | `BooleanField` | `False` | NOT NULL |
| `valid_from` | `DateTimeField` | — | NOT NULL |
| `valid_until` | `DateTimeField` | — | NOT NULL |
| `usage_limit_total` | `IntegerField` | — | NULL |
| `usage_limit_per_user` | `IntegerField` | `1` | NOT NULL |
| `is_active` | `BooleanField` | `True` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `applicable_ebooks` | `ManyToManyField` | — | NOT NULL, FK -> `ebooks.EBook` (`None`) |
| `applicable_combos` | `ManyToManyField` | — | NOT NULL, FK -> `ebooks.EBookCombo` (`None`) |
| `applicable_categories` | `ManyToManyField` | — | NOT NULL, FK -> `ebooks.EBookCategory` (`None`) |

### `commerce.CouponReservation` (`db_table = 'coupon_reservations')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `coupon` (`coupon_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.Coupon` (`CASCADE`) |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`CASCADE`) |
| `reserved_until` | `DateTimeField` | — | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.CouponUsage` (`db_table = 'coupon_usages')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `coupon` (`coupon_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.Coupon` (`RESTRICT`) |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `users_auth.User` (`RESTRICT`) |
| `order` (`order_id`) | `OneToOneField` | — | UNIQUE, INDEX, NOT NULL, FK -> `commerce.Order` (`RESTRICT`) |
| `discount_applied_amount` | `DecimalField` | — | NOT NULL |
| `used_at` | `DateTimeField` | — | NOT NULL |

### `commerce.ReferralPartner` (`db_table = 'referral_partners')
- **Indexes:** `[{'name': 'idx_partner_status_type', 'fields': ['status', 'partner_type']}, {'name': 'idx_partner_user_status', 'fields': ['user', 'status']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `partner_code` | `CharField` | — | UNIQUE, NOT NULL, len=64 |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `display_name` | `CharField` | — | NOT NULL, len=150 |
| `partner_type` | `CharField` | `'TEACHER'` | NOT NULL, len=30, choices=[A, S, T, A, Y, I, A, O] |
| `phone` | `CharField` | `''` | NOT NULL, len=32 |
| `email` | `CharField` | `''` | NOT NULL, len=254 |
| `organization_name` | `CharField` | `''` | NOT NULL, len=200 |
| `default_commission_type` | `CharField` | `'PERCENTAGE'` | NOT NULL, len=20, choices=[P, F] |
| `default_commission_rate` | `DecimalField` | `Decimal('10.00')` | NOT NULL |
| `commission_on_link_without_coupon` | `BooleanField` | `True` | NOT NULL |
| `payout_method` | `CharField` | `'BKASH'` | NOT NULL, len=30, choices=[B, N, B, O] |
| `payout_account_details` | `JSONField` | `<class 'dict'>` | NOT NULL |
| `status` | `CharField` | `'ACTIVE'` | NOT NULL, len=20, choices=[A, S, I] |
| `notes` | `TextField` | `''` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `commerce.ReferralClick` (`db_table = 'referral_clicks')
- **Indexes:** `[{'name': 'idx_refclick_partner_created', 'fields': ['partner', '-created_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `partner` (`partner_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.ReferralPartner` (`CASCADE`) |
| `visitor_token` | `CharField` | — | INDEX, NOT NULL, len=128 |
| `landing_path` | `CharField` | `'/'` | NOT NULL, len=500 |
| `referrer_url` | `TextField` | `''` | NOT NULL |
| `ip_hash` | `CharField` | `''` | NOT NULL, len=64 |
| `user_agent` | `TextField` | `''` | NOT NULL |
| `attributed_user` (`attributed_user_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.UserReferralAttribution` (`db_table = 'user_referral_attributions')

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `user` (`user_id`) | `OneToOneField` | — | UNIQUE, INDEX, NOT NULL, FK -> `users_auth.User` (`CASCADE`) |
| `partner` (`partner_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.ReferralPartner` (`RESTRICT`) |
| `referral_click` (`referral_click_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.ReferralClick` (`SET_NULL`) |
| `attribution_window_days` | `IntegerField` | `30` | NOT NULL |
| `attributed_at` | `DateTimeField` | — | NOT NULL |
| `expires_at` | `DateTimeField` | — | NOT NULL |

### `commerce.PartnerPayout` (`db_table = 'partner_payouts')
- **Indexes:** `[{'name': 'idx_payout_partner_created', 'fields': ['partner', '-created_at']}, {'name': 'idx_payout_status_created', 'fields': ['status', '-created_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `payout_reference` | `CharField` | — | UNIQUE, NOT NULL, len=64 |
| `partner` (`partner_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.ReferralPartner` (`RESTRICT`) |
| `total_amount` | `DecimalField` | — | NOT NULL |
| `fx_rate_snapshot` | `DecimalField` | `Decimal('1.000000')` | NOT NULL |
| `payment_method` | `CharField` | `'BKASH'` | NOT NULL, len=30 |
| `account_number` | `CharField` | `''` | NOT NULL, len=100 |
| `transaction_reference` | `CharField` | `''` | NOT NULL, len=150 |
| `status` | `CharField` | `'PROCESSING'` | NOT NULL, len=20, choices=[P, P, F] |
| `notes` | `TextField` | `''` | NOT NULL |
| `paid_by` (`paid_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `paid_at` | `DateTimeField` | — | NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.CommissionRecord` (`db_table = 'commission_records')
- **Indexes:** `[{'name': 'idx_comm_partner_status', 'fields': ['partner', 'status']}, {'name': 'idx_comm_status_created', 'fields': ['status', '-created_at']}, {'name': 'idx_comm_coupon_created', 'fields': ['coupon', '-created_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `order` (`order_id`) | `OneToOneField` | — | UNIQUE, INDEX, NOT NULL, FK -> `commerce.Order` (`RESTRICT`) |
| `partner` (`partner_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.ReferralPartner` (`RESTRICT`) |
| `coupon` (`coupon_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.Coupon` (`SET_NULL`) |
| `attribution_source` | `CharField` | `'COUPON'` | NOT NULL, len=30, choices=[C, R, U] |
| `order_subtotal` | `DecimalField` | — | NOT NULL |
| `discount_amount` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `net_payable_amount` | `DecimalField` | — | NOT NULL |
| `gateway_fee_deducted` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `calculation_basis` | `CharField` | `'DISCOUNTED_PRICE'` | NOT NULL, len=30, choices=[P, D, N] |
| `commission_type` | `CharField` | `'PERCENTAGE'` | NOT NULL, len=20, choices=[P, F] |
| `commission_rate` | `DecimalField` | — | NOT NULL |
| `commission_amount` | `DecimalField` | — | NOT NULL |
| `status` | `CharField` | `'PENDING'` | NOT NULL, len=20, choices=[P, A, P, P, R, R] |
| `cooling_off_until` | `DateTimeField` | — | NULL |
| `payout` (`payout_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.PartnerPayout` (`SET_NULL`) |
| `approved_by` (`approved_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `approved_at` | `DateTimeField` | — | NULL |
| `reversed_at` | `DateTimeField` | — | NULL |
| `notes` | `TextField` | `''` | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `commerce.CommissionAdjustment` (`db_table = 'commission_adjustments')
- **Indexes:** `[{'name': 'idx_commadj_partner_created', 'fields': ['partner', '-created_at']}, {'name': 'idx_commadj_rec_created', 'fields': ['commission_record', '-created_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `commission_record` (`commission_record_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.CommissionRecord` (`RESTRICT`) |
| `partner` (`partner_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.ReferralPartner` (`RESTRICT`) |
| `adjustment_type` | `CharField` | — | NOT NULL, len=30, choices=[M, M, R, C, S] |
| `amount_delta` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `previous_status` | `CharField` | `''` | NOT NULL, len=20 |
| `new_status` | `CharField` | `''` | NOT NULL, len=20 |
| `reason` | `TextField` | — | NOT NULL |
| `actor` (`actor_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `payout` (`payout_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.PartnerPayout` (`SET_NULL`) |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.Account` (`db_table = 'accounting_accounts')
- **Ordering:** `['code']`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `code` | `CharField` | — | UNIQUE, NOT NULL, len=20 |
| `name` | `CharField` | — | NOT NULL, len=150 |
| `account_type` | `CharField` | — | INDEX, NOT NULL, len=20, choices=[A, L, E, R, E] |
| `normal_balance` | `CharField` | — | NOT NULL, len=10, choices=[D, C] |
| `description` | `TextField` | `''` | NOT NULL |
| `is_system` | `BooleanField` | `True` | NOT NULL |
| `is_active` | `BooleanField` | `True` | INDEX, NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.FinancialPeriod` (`db_table = 'financial_periods')
- **Ordering:** `['-period_key']`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `period_key` | `CharField` | — | UNIQUE, NOT NULL, len=7 |
| `start_date` | `DateField` | — | NOT NULL |
| `end_date` | `DateField` | — | NOT NULL |
| `status` | `CharField` | `'OPEN'` | INDEX, NOT NULL, len=15, choices=[O, C, L] |
| `closing_snapshot` | `JSONField` | `<class 'dict'>` | NOT NULL |
| `notes` | `TextField` | `''` | NOT NULL |
| `closed_at` | `DateTimeField` | — | NULL |
| `closed_by` (`closed_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `created_at` | `DateTimeField` | — | NOT NULL |
| `updated_at` | `DateTimeField` | — | NOT NULL |

### `commerce.JournalEntry` (`db_table = 'accounting_journal_entries')
- **Ordering:** `['-entry_date', '-created_at']` | **Indexes:** `[{'name': 'idx_jrnl_source', 'fields': ['source_type', 'source_id']}, {'name': 'idx_jrnl_period_date', 'fields': ['period', 'entry_date']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `entry_number` | `CharField` | — | UNIQUE, NOT NULL, len=40 |
| `entry_date` | `DateField` | — | INDEX, NOT NULL |
| `period` (`period_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.FinancialPeriod` (`RESTRICT`) |
| `source_type` | `CharField` | — | INDEX, NOT NULL, len=40 |
| `source_id` | `CharField` | — | INDEX, NOT NULL, len=100 |
| `idempotency_key` | `CharField` | — | UNIQUE, NOT NULL, len=120 |
| `description` | `TextField` | — | NOT NULL |
| `is_adjusting` | `BooleanField` | `False` | NOT NULL |
| `currency` | `CharField` | `'BDT'` | NOT NULL, len=3 |
| `fx_rate_snapshot` | `DecimalField` | `Decimal('1.000000')` | NOT NULL |
| `order` (`order_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.Order` (`SET_NULL`) |
| `payment` (`payment_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.Payment` (`SET_NULL`) |
| `refund` (`refund_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.Refund` (`SET_NULL`) |
| `payout` (`payout_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.PartnerPayout` (`SET_NULL`) |
| `posted_by` (`posted_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.JournalLine` (`db_table = 'accounting_journal_lines')
- **Constraints:** `[{'name': 'chk_journal_line_non_negative', 'type': 'CheckConstraint'}, {'name': 'chk_journal_line_single_side', 'type': 'CheckConstraint'}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `journal_entry` (`journal_entry_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.JournalEntry` (`CASCADE`) |
| `account` (`account_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.Account` (`RESTRICT`) |
| `debit` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `credit` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `memo` | `CharField` | `''` | NOT NULL, len=255 |

### `commerce.SettlementBatch` (`db_table = 'settlement_batches')
- **Ordering:** `['-created_at']`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `batch_reference` | `CharField` | — | UNIQUE, NOT NULL, len=60 |
| `gateway` | `CharField` | — | INDEX, NOT NULL, len=30 |
| `statement_date` | `DateField` | — | INDEX, NOT NULL |
| `filename` | `CharField` | `''` | NOT NULL, len=255 |
| `file_sha256` | `CharField` | `''` | INDEX, NOT NULL, len=64 |
| `total_rows` | `PositiveIntegerField` | `0` | NOT NULL |
| `matched_count` | `PositiveIntegerField` | `0` | NOT NULL |
| `discrepancy_count` | `PositiveIntegerField` | `0` | NOT NULL |
| `total_gross_amount` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `total_fee_amount` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `total_net_amount` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `status` | `CharField` | `'PROCESSING'` | INDEX, NOT NULL, len=20, choices=[P, R, D] |
| `uploaded_by` (`uploaded_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.SettlementStatementRow` (`db_table = 'settlement_statement_rows')
- **Ordering:** `['row_number', 'created_at']` | **Indexes:** `[{'name': 'idx_settle_batch_status', 'fields': ['batch', 'match_status']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `batch` (`batch_id`) | `ForeignKey` | — | INDEX, NOT NULL, FK -> `commerce.SettlementBatch` (`CASCADE`) |
| `row_number` | `PositiveIntegerField` | `1` | NOT NULL |
| `transaction_id` | `CharField` | `''` | INDEX, NOT NULL, len=120 |
| `receiving_account_number` | `CharField` | `''` | NOT NULL, len=30 |
| `gross_amount` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `fee_amount` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `net_amount` | `DecimalField` | `Decimal('0.00')` | NOT NULL |
| `settled_at` | `DateTimeField` | — | NULL |
| `matched_payment` (`matched_payment_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.Payment` (`SET_NULL`) |
| `match_status` | `CharField` | `'UNMATCHED_EXTERNAL'` | INDEX, NOT NULL, len=30, choices=[M, U, M, A, F, D] |
| `discrepancy_notes` | `TextField` | `''` | NOT NULL |
| `resolved_at` | `DateTimeField` | — | NULL |
| `resolved_by` (`resolved_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `commerce.RiskAlert` (`db_table = 'commerce_risk_alerts')
- **Ordering:** `['-created_at']` | **Indexes:** `[{'name': 'idx_risk_st_sev_created', 'fields': ['status', 'severity', '-created_at']}, {'name': 'idx_risk_type_created', 'fields': ['alert_type', '-created_at']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `alert_type` | `CharField` | — | INDEX, NOT NULL, len=40, choices=[V, V, D, S, H] |
| `severity` | `CharField` | `'MEDIUM'` | INDEX, NOT NULL, len=15, choices=[L, M, H, C] |
| `risk_score` | `PositiveIntegerField` | `0` | NOT NULL |
| `status` | `CharField` | `'OPEN'` | INDEX, NOT NULL, len=25, choices=[O, R, C, B] |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `order` (`order_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.Order` (`SET_NULL`) |
| `payment` (`payment_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.Payment` (`SET_NULL`) |
| `ip_address` | `GenericIPAddressField` | — | NULL |
| `signal_payload` | `JSONField` | `<class 'dict'>` | NOT NULL |
| `review_notes` | `TextField` | `''` | NOT NULL |
| `reviewed_by` (`reviewed_by_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `reviewed_at` | `DateTimeField` | — | NULL |
| `created_at` | `DateTimeField` | — | INDEX, NOT NULL |

---

## Domain 5: Marketing Attribution & Server-Side Events (`apps.marketing` — 2 Models)

### `marketing.MarketingCampaign` (`db_table = 'marketing_campaigns')
- **Indexes:** `[{'name': 'idx_mkt_camp_src_date', 'fields': ['utm_source', 'utm_campaign', 'recorded_date']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `utm_source` | `CharField` | — | NOT NULL, len=50 |
| `utm_medium` | `CharField` | — | NOT NULL, len=50 |
| `utm_campaign` | `CharField` | — | NOT NULL, len=100 |
| `utm_content` | `CharField` | — | NULL, len=100 |
| `platform` | `CharField` | `'facebook'` | NOT NULL, len=30, choices=[f, g, d, o] |
| `daily_ad_spend` | `DecimalField` | `0.0` | NOT NULL |
| `recorded_date` | `DateField` | — | NOT NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

### `marketing.MarketingEvent` (`db_table = 'marketing_events')
- **Indexes:** `[{'name': 'idx_mkt_evt_name_status', 'fields': ['event_name', 'capi_status']}, {'name': 'idx_mkt_evt_ord_name', 'fields': ['order', 'event_name']}]`

| Column / Field (`attname`) | ORM Field Type | Default | Nullability, Keys & Relationships |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` | `uuid.uuid4()` | PK, UNIQUE, NOT NULL |
| `event_id` | `CharField` | — | UNIQUE, NOT NULL, len=100 |
| `event_name` | `CharField` | — | NOT NULL, len=50 |
| `user` (`user_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `users_auth.User` (`SET_NULL`) |
| `order` (`order_id`) | `ForeignKey` | — | INDEX, NULL, FK -> `commerce.Order` (`SET_NULL`) |
| `platform` | `CharField` | `'meta_capi'` | NOT NULL, len=30, choices=[m, g] |
| `utm_source` | `CharField` | — | NULL, len=50 |
| `utm_campaign` | `CharField` | — | NULL, len=100 |
| `event_data` | `JSONField` | `<class 'dict'>` | NOT NULL |
| `is_server_verified` | `BooleanField` | `True` | NOT NULL |
| `capi_status` | `CharField` | `'PENDING'` | NOT NULL, len=20, choices=[P, S, F] |
| `dispatched_at` | `DateTimeField` | — | NULL |
| `created_at` | `DateTimeField` | — | NOT NULL |

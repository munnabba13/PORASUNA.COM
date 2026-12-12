# PORASUNA — Complete Automated Test Inventory (`TEST_INVENTORY.md`)

> **Backend Suite Total:** **158 Test Cases** across `5` files (`apps/*/tests.py`)  
> **Frontend Unit Suite:** `4` Unit Tests (`apps/web/tests/payment-logic.test.ts`) + TypeScript typecheck (`npx tsc --noEmit`)  
> **Frontend E2E Playwright Suite:** `2` Specs (`apps/web/e2e/auth.spec.ts`, `apps/web/e2e/manual-payment.spec.ts`)  
> **Live Verification Status (Executed 2026-12-11 during reconstruction):** Backend `158/158` PASS (`24.406s`, `config.settings.test` SQLite + LocMem); Frontend unit `4/4` PASS (`245.73ms`); `npx tsc --noEmit` `0` errors; Playwright live E2E not executed against running servers during this read-only phase.

---

## 1. Backend Test Suites (`porasuna.com/apps/api/apps/*/tests.py`)

Run command from `porasuna.com/apps/api`:
```bash
python manage.py test apps --settings=config.settings.test --verbosity=1
```

### `apps/api/apps/commerce/tests.py` (38 Tests)

#### `PorasunaCommercePhase4TestCase` (`L36` — 12 tests)
1. `test_coupon_discount_calculation_and_cap_enforcement`
2. `test_customer_cart_management`
3. `test_bkash_checkout_fulfillment_and_entitlements_workflow`
4. `test_bkash_callback_idempotency`
5. `test_admin_order_refund_and_entitlement_revocation`
6. `test_commerce_admin_dashboard_controls_and_actions`
7. `test_modified_dashboard_admin_rest_api_endpoints`
8. `test_enhanced_commerce_admin_parity_and_bugfixes`
9. `test_financial_summary_accounting_accuracy_and_gateways`
10. `test_partial_refund_preserves_access_and_marketing_profit_parity`
11. `test_custom_range_period_comparison_config_royalty_and_exports`
12. `test_failed_and_pending_payment_recovery_workflow`

#### `ReferralCommissionPhase2TestCase` (`L1555` — 7 tests)
1. `test_discounted_price_commission_calculation_and_idempotency`
2. `test_self_referral_blocks_commission`
3. `test_scoped_coupon_rejects_non_matching_ebook`
4. `test_referral_tracking_30_day_window_and_coupon_priority`
5. `test_cooling_off_maturation_and_refund_clawback`
6. `test_partner_rbac_isolation_payout_and_csv_export`
7. `test_paid_clawback_deduction_and_unpaid_reversal_isolation`

#### `ManualPaymentHistoricalAccountingTestCase` (`L1969` — 2 tests)
1. `test_support_number_isolation_and_public_config`
2. `test_historical_number_snapshots_accounting_exports_and_lifecycle`

#### `MerchantPaymentSystemTestCase` (`L2325` — 1 tests)
1. `test_merchant_isolation_simulated_nagad_default_receipts_and_accounting`

#### `PaymentQRCodeSystemTestCase` (`L2580` — 1 tests)
1. `test_qr_upload_validation_isolation_replacement_toggle_and_security`

#### `Phase1SecurityAndAtomicityTests` (`L2832` — 6 tests)
1. `test_callback_blocks_anonymous_cross_user_and_wrong_gateway`
2. `test_rbac_blocks_support_and_blocks_superuser_escalation`
3. `test_cookie_auth_enforces_csrf_on_mutating_endpoints`
4. `test_partial_refund_commission_clawback_and_pending_isolation`
5. `test_coupon_reservation_limit_and_server_subtotal`
6. `test_storage_vault_path_traversal_blocked`

#### `Phase2GatewayQRSyncAndManualTests` (`L3054` — 3 tests)
1. `test_qr_upload_requires_account_and_account_switch_disables_old_qr`
2. `test_unified_reject_cancel_statuses_and_cart_clear_timing`
3. `test_live_bkash_timeout_query_recovery_and_refund_rollback`

#### `Phase3LedgerReconciliationAndScaleTests` (`L3238` — 3 tests)
1. `test_double_entry_lifecycle_trial_balance_and_period_locks`
2. `test_finance_no_250_truncation_and_csv_formula_escaping`
3. `test_automated_settlement_csv_reconciliation_and_discrepancies`

#### `Phase4ScalabilityGatewayFraudCurrencyTests` (`L3561` — 3 tests)
1. `test_pluggable_gateway_registry_and_capabilities_api`
2. `test_fraud_velocity_duplicate_trx_monitoring_and_admin_review`
3. `test_multi_currency_fx_snapshots_and_base_bdt_conversion`

### `apps/api/apps/core_platform/tests.py` (17 Tests)

#### `Phase0FoundationTestCase` (`L16` — 12 tests)
1. `test_01_health_liveness`
2. `test_02_health_readiness`
3. `test_03_universal_success_envelope`
4. `test_04_universal_error_envelope`
5. `test_05_all_61_error_codes_registry`
6. `test_06_request_id_middleware`
7. `test_07_idempotency_workflow`
8. `test_08_idempotency_required_check`
9. `test_09_transactional_outbox_event`
10. `test_10_rate_limiter_logic`
11. `test_11_core_platform_admin_api_endpoints`
12. `test_12_frontend_cms_validation_history_and_seed`

#### `CorePlatformAdminSectionTestCase` (`L490` — 3 tests)
1. `test_platform_setting_toggle_and_delete_create_audit_logs`
2. `test_audit_logs_pagination_options_and_csv_export`
3. `test_outbox_pagination_retry_failed_and_csv_export`

#### `Phase3OutboxHealthAndWorkersTests` (`L596` — 2 tests)
1. `test_outbox_recoverable_failure_resets_to_pending_with_backoff_and_reclaims_stale_locks`
2. `test_health_readiness_handles_missing_exam_cache_and_arq_workers_safe`

### `apps/api/apps/ebooks/tests.py` (38 Tests)

#### `DualStorageEngineTestCase` (`L45` — 4 tests)
1. `test_server_storage_upload_and_stream`
2. `test_server_storage_path_traversal_protection`
3. `test_google_drive_storage_upload_and_stream`
4. `test_storage_factory_singletons`

#### `EBookAPIEndpointsTestCase` (`L112` — 14 tests)
1. `test_storefront_catalog_endpoints`
2. `test_admin_upload_pdf_server_storage`
3. `test_admin_upload_non_pdf_fails`
4. `test_upload_non_staff_forbidden`
5. `test_admin_storage_connections_and_test`
6. `test_read_token_entitlement_required`
7. `test_read_stream_valid_token`
8. `test_read_stream_invalid_or_missing_token_returns_403`
9. `test_read_token_rejects_admin_preview_and_referer_bypass`
10. `test_read_stream_enforces_device_fingerprint_binding`
11. `test_read_token_and_stream_distinguish_sample_vs_full_file`
12. `test_admin_link_file_computes_real_size_sha_and_pages`
13. `test_download_permission_and_reader_identity_watermark`
14. `test_read_stream_http_206_range_for_server_and_google_drive`

#### `ReadingProgressTestCase` (`L555` — 4 tests)
1. `test_get_initial_progress_returns_defaults`
2. `test_save_and_retrieve_reading_progress`
3. `test_ebook_details_lookup_by_slug`
4. `test_library_endpoint_reflects_progress`

#### `AdminDomain2MigrationTestCase` (`L654` — 5 tests)
1. `test_manual_entitlement_without_order_and_toggle_download`
2. `test_clear_sale_price_and_duplicate_ebook`
3. `test_combo_preserves_draft_books_and_supports_duplicate_and_bulk`
4. `test_storage_connection_crud`
5. `test_category_bulk_delete_guard_and_progress_bulk_reset`

#### `StudyToolsCloudSyncTestCase` (`L772` — 3 tests)
1. `test_cloud_bookmarks_crud_and_ownership_isolation`
2. `test_study_notes_highlights_and_flashcard_mastery`
3. `test_reading_heartbeat_and_consecutive_streak`

#### `EnterpriseDrmAndCipherStreamTestCase` (`L878` — 3 tests)
1. `test_admin_preview_token_security_and_file_isolation`
2. `test_order_forensic_metadata_and_aes_gcm_cipher_stream`
3. `test_downloadable_html_and_pdf_clean_drm_without_watermark`

#### `ReaderPreferencesProfileSyncTestCase` (`L1088` — 1 tests)
1. `test_reader_preferences_require_auth_and_persist_to_profile`

#### `BilingualTtsEndpointTests` (`L1152` — 4 tests)
1. `test_bilingual_segmentation_handles_bn_en_letters_and_times`
2. `test_tts_endpoint_access_control_and_sample_playback`
3. `test_tts_supports_male_and_female_voice_selection`
4. `test_hybrid_reader_modes_teacher_dialogue_and_revision`

### `apps/api/apps/marketing/tests.py` (12 Tests)

#### `PIIHashingAndNormalizationTestCase` (`L34` — 2 tests)
1. `test_email_pii_hashing`
2. `test_phone_e164_normalization_and_hashing`

#### `MetaCapiAndGa4TestCase` (`L64` — 2 tests)
1. `test_meta_capi_event_id_deduplication`
2. `test_ga4_measurement_protocol_dispatch`

#### `UTMAttributionMiddlewareTestCase` (`L152` — 1 tests)
1. `test_utm_cookie_capture_and_persistence`

#### `AdminAnalyticsDashboardTestCase` (`L185` — 7 tests)
1. `test_dashboard_metrics_calculation`
2. `test_admin_stats_and_analytics_rbac_enforced`
3. `test_api_analytics_dashboard_endpoint`
4. `test_api_analytics_campaigns_endpoint`
5. `test_api_analytics_referrals_coupons_endpoint`
6. `test_marketing_events_and_campaigns_crud_api`
7. `test_roas_zero_spend_and_enhanced_marketing_endpoints`

### `apps/api/apps/users_auth/tests.py` (53 Tests)

#### `PorasunaAuthPhase3TestCase` (`L27` — 7 tests)
1. `test_smart_two_device_lock_and_swap_challenge_lifecycle`
2. `test_customer_voluntary_device_disconnection`
3. `test_admin_one_click_device_reset_with_audit`
4. `test_otp_abuse_protection_and_rate_limiting`
5. `test_argon2id_password_hashing_and_registration`
6. `test_refresh_token_lifecycle`
7. `test_groups_and_permissions_endpoints`

#### `PorasunaAdminSessionsTestCase` (`L448` — 5 tests)
1. `test_sessions_search_filter_pagination_and_summary`
2. `test_session_revoke_invalidates_jwt_and_restore_extend_edit_delete`
3. `test_session_cleanup_bulk_action_and_refresh_logout_endpoints`
4. `test_email_otp_priority_registration_and_social_login`
5. `test_forgot_and_reset_password_full_security_flow`

#### `PorasunaAdminOTPTestCase` (`L1043` — 2 tests)
1. `test_otp_logs_failed_classification_filters_search_and_pagination`
2. `test_otp_settings_policy_rate_limit_clear_and_detail_actions`

#### `PorasunaAdminResetAuditTestCase` (`L1208` — 2 tests)
1. `test_resets_truthful_otp_vs_bypass_filters_pagination_and_forensics`
2. `test_resets_policy_rbac_enforcement_and_lookup_user`

#### `PorasunaAdminStaffProfilesTestCase` (`L1436` — 2 tests)
1. `test_staff_profiles_search_filters_unprofiled_and_onboarding`
2. `test_staff_detail_update_self_guard_bulk_and_demote_delete`

#### `PorasunaAdminGroupsPermissionsTestCase` (`L1591` — 1 tests)
1. `test_groups_overview_case_insensitive_clone_members_and_bulk_delete`

#### `PorasunaAdminSystemRolesTestCase` (`L1698` — 1 tests)
1. `test_system_roles_capabilities_search_clone_members_and_protection`

#### `UserRoleAllocationManagementTestCase` (`L1787` — 1 tests)
1. `test_user_role_list_search_kpi_assign_swap_detail_and_guardrails`

#### `UserRoleRBACSecurityTestCase` (`L1870` — 4 tests)
1. `test_non_superuser_cannot_assign_super_admin_to_self_or_others`
2. `test_non_superuser_cannot_edit_super_admin_system_role`
3. `test_flag_sync_on_assign_patch_and_delete`
4. `test_kpi_distinct_staff_user_count_and_csv_export`

#### `OTPRoutingAndFallbackTestCase` (`L1991` — 6 tests)
1. `test_masking_helpers`
2. `test_scenario_a_both_enabled_respects_requested_channel`
3. `test_scenario_b_mobile_disabled_email_enabled_controlled_fallback`
4. `test_scenario_c_email_disabled`
5. `test_sms_gateway_failure_performs_controlled_email_fallback`
6. `test_otp_emails_include_brand_logo_cid_and_one_minute_expiry`

#### `PhaseASecurityHardeningTestCase` (`L2194` — 6 tests)
1. `test_token_type_confusion_rejected_by_get_auth_user`
2. `test_durable_token_version_survives_cache_clear`
3. `test_cookie_session_csrf_enforcement_on_mutating_endpoints`
4. `test_registration_rejects_weak_passwords_and_invalid_emails`
5. `test_oauth_audience_and_facebook_debug_token_enforcement`
6. `test_otp_login_purpose_isolation_dual_lookup_and_replay_prevention`

#### `PhaseBRegistrationAndOTPHardeningTestCase` (`L2569` — 4 tests)
1. `test_registration_gated_by_otp_and_rolls_back_on_smtp_failure`
2. `test_concurrent_registration_integrity_error_returns_clean_400`
3. `test_otp_no_raw_code_no_subject_otp_cooldown_and_dynamic_expiry`
4. `test_sms_providers_fail_closed_when_unconfigured_and_format_expiry`

#### `PhaseCSecurityHardeningTestCase` (`L2833` — 5 tests)
1. `test_trusted_proxy_ip_extraction_and_static_fingerprint_rejected`
2. `test_failed_login_turnstile_and_account_ip_lockout`
3. `test_refresh_token_rotation_reuse_detection_and_scoped_logout`
4. `test_dynamic_max_devices_policy_and_monthly_swap_limit`
5. `test_password_reset_enumeration_oracles_closed`

#### `PhaseDPolishAndArchitectureTestCase` (`L3232` — 7 tests)
1. `test_01_cors_tightened_under_debug_and_utm_cookie_secure_flag`
2. `test_02_case_insensitive_email_constraint_and_curriculum_persistence`
3. `test_03_remember_me_session_ttl_and_refresh_preservation`
4. `test_04_sessions_list_logout_others_and_change_password_notification`
5. `test_05_phone_password_recovery_and_reset_notification_email`
6. `test_06_staff_totp_2fa_enrollment_and_login_enforcement`
7. `test_07_arq_cleanup_pruning_and_admin_user_list_performance`

---

## 2. Frontend Unit & Typecheck Suites (`porasuna.com/apps/web`)

### `apps/web/tests/payment-logic.test.ts` (4 Tests — `npm run test:unit`)
1. `payment-config isolates Personal vs Merchant bKash/Nagad providers and receiving numbers` (**PASS**)
2. `getQrPosterForProvider strictly hides QR when disabled or missing URL` (**PASS**)
3. `mobile, TrxID normalization and preferred gateway resolution work accurately` (**PASS**)
4. `order and payment status badge mappers cover SUBMITTED, PROCESSING, REJECTED, CANCELLED, and gateways` (**PASS**)

*Runner Dependency:* `apps/web/tests/register-alias.mjs` resolves `@/*` TypeScript path aliases under Node `--test`.

---

## 3. Frontend Playwright E2E Specs (`porasuna.com/apps/web/e2e/`)

*Requires running Next.js frontend (or configured `PLAYWRIGHT_BASE_URL`) and mocks/routes `/api/v1/*` via `page.route`.*

- `apps/web/e2e/auth.spec.ts` (`147` lines): Password visibility toggle, Remember Me (`localStorage` vs `sessionStorage`), auth flows.
- `apps/web/e2e/manual-payment.spec.ts` (`258` lines): Manual bKash/Nagad isolated instructions, clickable `tel:01570263959` support link, TrxID submission.

---

## 4. Missing Coverage / Known Gaps

- **Digital & Smart Meter:** `0` tests (`Not Implemented`).
- **Live PostgreSQL + PgBouncer + Redis Integration:** Automated tests execute against SQLite + `LocMemCache` via `config.settings.test`; PostgreSQL/Redis race & lock behavior requires container staging integration verification.
- **External Live Gateway Round-Trips:** bKash live HTTP APIs, Google Drive live Service Account uploads, live SMTP/Greenweb/SSL Wireless, and Meta CAPI / Gemini live calls are mocked/fallback-tested locally.
- **Live Playwright E2E Execution:** Not executed during this documentation-only phase; must be run in CI/staging with Next dev/start server active.
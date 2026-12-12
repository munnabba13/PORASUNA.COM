# PORASUNA — Frontend Component, Hook & Library Catalog (`COMPONENT_CATALOG.md`)

> **Total Modules Cataloged:** **102** under `apps/web/src/{components,hooks,lib}`

---

## 1. Shared Components, Custom Hooks & Utility Libraries

| Source File | Category | LOC | Exported Symbols | API Calls Referenced |
| :--- | :--- | :---: | :--- | :--- |
| `apps/web/src/components/auth/auth-split-layout.tsx` | Component | 205 | `AuthSplitLayout` | — |
| `apps/web/src/components/auth/device-swap-modal.tsx` | Component | 198 | `ActiveDevice`, `DeviceSwapModal` | `/auth/device-challenge/swap` |
| `apps/web/src/components/auth/login-form.tsx` | Component | 564 | `LoginForm` | `/auth/login`, `/auth/otp/request` |
| `apps/web/src/components/auth/otp-modal.tsx` | Component | 278 | `OTPModal` | `/auth/otp/request`, `/auth/otp/verify` |
| `apps/web/src/components/auth/phone-required-modal.tsx` | Component | 104 | `PhoneRequiredModal` | `/auth/me/phone` |
| `apps/web/src/components/auth/register-form.tsx` | Component | 456 | `RegisterForm` | `/auth/register` |
| `apps/web/src/components/auth/social-auth-buttons.tsx` | Component | 289 | `SocialAuthButtons` | `/auth/social/login` |
| `apps/web/src/components/brand/BrandLogo.tsx` | Component | 209 | `BrandLogoVariant`, `BrandLogoSurface`, `BrandLogoSize`, `BrandIconProps`, `BrandIcon`, `BrandLogoProps` *(+1)* | — |
| `apps/web/src/components/catalog/SafeCoverImage.tsx` | Component | 55 | `SafeCoverImageProps`, `SafeCoverImage` | — |
| `apps/web/src/components/catalog/SamplePreviewViewer.tsx` | Component | 322 | `SamplePreviewViewer` | — |
| `apps/web/src/components/catalog/ebook-card.tsx` | Component | 671 | `EBookItem`, `EBookCardStyle`, `EBookCardProps`, `BookCoverFallback`, `sortEBooks`, `EBookCard` | `/cart/items` |
| `apps/web/src/components/catalog/ebook-details.tsx` | Component | 414 | `EBookDetailsView` | `/cart/items`, `/ebooks/${slug}` |
| `apps/web/src/components/checkout/ManualPaymentSection.tsx` | Component | 707 | `ManualPaymentSection`, `ManualPaymentSuccessCard` | — |
| `apps/web/src/components/dashboard/CmsSettingUi.tsx` | Component | 375 | `CmsToastBanner`, `CmsConfirmModal`, `CmsLoadingSkeleton`, `CmsHistoryPanel`, `CmsStickySaveBar`, `CmsViewportPreview` | — |
| `apps/web/src/components/dashboard/ebooks/CoverImageInput.tsx` | Component | 187 | `CoverImageInput` | `/admin/ebooks/upload-cover` |
| `apps/web/src/components/dashboard/ebooks/EBookDetailDrawer.tsx` | Component | 385 | `EBookFileSummary`, `EBookDetailItem`, `EBookDetailDrawer` | — |
| `apps/web/src/components/dashboard/ebooks/EbooksModuleNav.tsx` | Component | 136 | `EbooksModuleCounts`, `EbooksModuleNav` | — |
| `apps/web/src/components/dashboard/frontend/PaymentQrManagementSection.tsx` | Component | 566 | `PaymentQrRecord`, `PaymentQrManagementSection` | `/admin/manual-payments/qr`, `/admin/manual-payments/qr/${qr.id}` |
| `apps/web/src/components/dashboard/marketing/EventPayloadDrawer.tsx` | Component | 175 | `EventPayloadDrawer` | — |
| `apps/web/src/components/dashboard/marketing/MarketingNavTabs.tsx` | Component | 92 | `MarketingNavTabs` | — |
| `apps/web/src/components/dashboard/marketing/UtmBuilderModal.tsx` | Component | 193 | `UtmBuilderModal` | `/admin/marketing/events/test-dispatch` |
| `apps/web/src/components/dashboard/marketing/types.ts` | Component | 107 | `MarketingMetrics`, `MarketingEventRecord`, `MarketingCampaignRecord`, `getBackendOrigin`, `formatBDTAmount`, `getCapiStatusStyle` *(+1)* | — |
| `apps/web/src/components/dashboard/orders/CommerceNavTabs.tsx` | Component | 158 | `CommerceNavTabs` | — |
| `apps/web/src/components/dashboard/orders/InvoicePreviewModal.tsx` | Component | 387 | `InvoicePreviewModal` | — |
| `apps/web/src/components/dashboard/orders/ManualOrderModal.tsx` | Component | 412 | `ManualOrderModal` | `/admin/orders` |
| `apps/web/src/components/dashboard/orders/OrderDetailDrawer.tsx` | Component | 425 | `OrderDetailDrawer` | — |
| `apps/web/src/components/dashboard/orders/types.ts` | Component | 203 | `OrderLineItem`, `OrderPaymentItem`, `OrderRefundItem`, `OrderRecord`, `CommerceCounts`, `getBackendOrigin` *(+5)* | — |
| `apps/web/src/components/dashboard/settings/CorePlatformNavTabs.tsx` | Component | 63 | `CorePlatformNavTabs` | — |
| `apps/web/src/components/dashboard/users/AddDeviceModal.tsx` | Component | 416 | `AddDeviceModal` | `/admin/devices`, `/admin/users?page_size=100&ordering=email` |
| `apps/web/src/components/dashboard/users/AddUserModal.tsx` | Component | 478 | `AddUserModal` | `/admin/users` |
| `apps/web/src/components/dashboard/users/DeviceDetailDrawer.tsx` | Component | 614 | `DeviceDetailDrawer` | `/admin/devices/${deviceId}`, `/admin/sessions/${sessionId}/revoke`, `/admin/users/${detail.device.user_id}/reset-devices` |
| `apps/web/src/components/dashboard/users/GroupDetailDrawer.tsx` | Component | 448 | `GroupDetailDrawer` | `/admin/groups/${groupId}`, `/admin/groups/${groupId}/member-candidates${q.toString() ? `, `/admin/groups/${groupId}/members` |
| `apps/web/src/components/dashboard/users/OtpDetailDrawer.tsx` | Component | 707 | `OtpDetailDrawer` | `/admin/otp/${otpId}`, `/admin/otp/${otpId}/invalidate`, `/admin/otp/${otpId}/resend`, `/admin/otp/rate-limit/clear` |
| `apps/web/src/components/dashboard/users/ResetAuditDetailDrawer.tsx` | Component | 541 | `ResetAuditDetailDrawer` | `/admin/resets/${resetId}` |
| `apps/web/src/components/dashboard/users/RoleDetailDrawer.tsx` | Component | 453 | `RoleDetailDrawer` | `/admin/roles/${roleId}`, `/admin/roles/${roleId}/member-candidates${q.toString() ? `, `/admin/roles/${roleId}/members` |
| `apps/web/src/components/dashboard/users/SecuritySubTabs.tsx` | Component | 935 | `DevicesTab`, `RolesGroupsTab`, `StaffTab`, `SecurityAuditTab` | `/admin/devices${q.toString() ? `, `/admin/devices/${deviceId}`, `/admin/devices/${deviceId}/toggle-active`, `/admin/otp/logs` |
| `apps/web/src/components/dashboard/users/SessionDetailDrawer.tsx` | Component | 787 | `SessionDetailDrawer` | `/admin/sessions/${sessionId}`, `/admin/sessions/${sessionId}/extend`, `/admin/sessions/${sid}/revoke`, `/admin/users/${detail.user.id}/force-logout` |
| `apps/web/src/components/dashboard/users/StaffDetailDrawer.tsx` | Component | 667 | `StaffDetailDrawer` | `/admin/staff-profiles/${profileId}`, `/admin/staff-profiles/${profileId}?demote_user=${demote ? `, `/admin/staff-profiles/bulk-action` |
| `apps/web/src/components/dashboard/users/UserDetailDrawer.tsx` | Component | 1148 | `UserDetailDrawer` | `/admin/devices/${deviceId}`, `/admin/devices/${deviceId}/toggle-active`, `/admin/sessions/${sessionId}/revoke`, `/admin/users/${uid}/details` |
| `apps/web/src/components/dashboard/users/UserRoleDetailDrawer.tsx` | Component | 442 | `getRoleBadgeClasses`, `UserRoleDetailDrawer` | `/admin/user-roles`, `/admin/user-roles/${allocationId}`, `/admin/user-roles/${detail.allocation.id}` |
| `apps/web/src/components/dashboard/users/types.ts` | Component | 975 | `RoleRef`, `GroupRef`, `StaffProfileSummary`, `UserItem`, `UserCounts`, `PaginationMeta` *(+19)* | — |
| `apps/web/src/components/finance/FinanceConfigModal.tsx` | Component | 206 | `FinanceConfigModal` | — |
| `apps/web/src/components/finance/FinanceNavTabs.tsx` | Component | 106 | `FinanceNavTabs` | — |
| `apps/web/src/components/finance/FinanceOrderAuditDrawer.tsx` | Component | 245 | `FinanceOrderAuditDrawer` | `/admin/invoices`, `/admin/orders/${order.id}/approve`, `/admin/orders/${order.id}/cancel`, `/admin/orders/${order.id}/refund` |
| `apps/web/src/components/finance/FinanceSharedUi.tsx` | Component | 489 | `FinanceReportHeader`, `KpiDeltaBadge`, `FinancePaginationBar`, `FinanceStatusBanner`, `FinanceLoadingSkeleton`, `FinanceEmptyState` *(+1)* | — |
| `apps/web/src/components/finance/SettlementCsvReconciliationCard.tsx` | Component | 282 | `SettlementCsvReconciliationCard` | `/admin/finance/reconciliation/batches/${batchId}`, `/admin/finance/reconciliation/batches?page_size=10`, `/admin/finance/reconciliation/import`, `/admin/finance/reconciliation/rows/${rowId}/resolve` |
| `apps/web/src/components/layout/Footer.tsx` | Component | 305 | `FooterView`, `Footer` | — |
| `apps/web/src/components/layout/Header.tsx` | Component | 1003 | `Header` | — |
| `apps/web/src/components/layout/NavMoreMenu.tsx` | Component | 230 | `NavMoreMenu` | — |
| `apps/web/src/components/layout/ReferralTracker.tsx` | Component | 84 | `ReferralTracker` | `/referrals/bind` |
| `apps/web/src/components/layout/WhatsAppButton.tsx` | Component | 37 | `WhatsAppButton` | — |
| `apps/web/src/components/layout/useAdaptiveNavbar.ts` | Component | 380 | `AdaptiveNavDensity`, `AdaptiveNavItemConfig`, `NAV_DENSITIES`, `NAV_DENSITY_STYLES`, `AdaptiveNavLayoutState`, `useAdaptiveNavbar` | — |
| `apps/web/src/components/reader/AnnotationLayer.tsx` | Component | 209 | `AnnotationLayer`, `resolveDestinationPage` | — |
| `apps/web/src/components/reader/AudioTtsBar.tsx` | Component | 1270 | `TtsVoiceGender`, `AudioTtsBar` | — |
| `apps/web/src/components/reader/CanvasReader.tsx` | Component | 1849 | `CanvasReaderProps`, `CanvasReader` | — |
| `apps/web/src/components/reader/DrmPrivacyCurtain.tsx` | Component | 124 | `DrmPrivacyCurtain` | — |
| `apps/web/src/components/reader/HtmlReader.tsx` | Component | 2824 | `HtmlReader` | — |
| `apps/web/src/components/reader/PageThumbnailsDrawer.tsx` | Component | 275 | `PageThumbnailsDrawer` | — |
| `apps/web/src/components/reader/PdfPageItem.tsx` | Component | 348 | `PdfPageItem` | — |
| `apps/web/src/components/reader/ReaderEyeCareOverlay.tsx` | Component | 64 | `ReaderEyeCareOverlay` | — |
| `apps/web/src/components/reader/ReaderFooterBar.tsx` | Component | 420 | `ReaderFooterBar` | — |
| `apps/web/src/components/reader/ReaderHeaderBar.tsx` | Component | 293 | `ReaderHeaderBar` | — |
| `apps/web/src/components/reader/ReaderHeaderExtras.tsx` | Component | 567 | `ReaderLayoutToggle`, `ReaderEyeCarePopover`, `HtmlTypographyPopover`, `ReaderAcademicToolbar` | — |
| `apps/web/src/components/reader/ReaderLoadingOverlay.tsx` | Component | 72 | `ReaderLoadingOverlay` | — |
| `apps/web/src/components/reader/ReaderPageClient.tsx` | Component | 179 | `ReaderPageClient` | `/auth/me`, `/ebooks/${ebookId}${detailSuffix}` |
| `apps/web/src/components/reader/ReaderSettingsSheet.tsx` | Component | 780 | `ReaderSettingsSheet` | — |
| `apps/web/src/components/reader/ReaderWatermarkOverlay.tsx` | Component | 28 | `ForensicWatermarkMeta`, `ReaderWatermarkOverlay` | — |
| `apps/web/src/components/reader/RoughPenCanvas.tsx` | Component | 245 | `RoughPenCanvas` | — |
| `apps/web/src/components/reader/StudyNotesDrawer.tsx` | Component | 597 | `StudyNotesDrawer` | — |
| `apps/web/src/components/reader/StudySearchDrawer.tsx` | Component | 285 | `SearchMatchItem`, `StudySearchDrawer` | — |
| `apps/web/src/components/reader/TocDrawer.tsx` | Component | 346 | `TocItem`, `TocDrawer` | — |
| `apps/web/src/components/reader/pdf-page-pool.ts` | Component | 200 | `PooledPdfPage`, `PdfRenderParams`, `buildPdfPageCacheKey`, `computePdfRenderParams`, `getPooledPdfPage`, `storePooledPdfPage` *(+2)* | — |
| `apps/web/src/components/reader/reader-download.ts` | Component | 32 | `downloadProtectedEbook` | — |
| `apps/web/src/components/reader/reader-drm.ts` | Component | 143 | `ReaderSessionInfo`, `resolveBackendOriginUrl`, `acquireReaderSession`, `fetchDecryptedBookBytes` | — |
| `apps/web/src/components/reader/reader-preferences.ts` | Component | 451 | `ReaderTheme`, `PageLayoutMode`, `FontFamilyOption`, `PageMarginOption`, `ReaderPreferencesSnapshot`, `DEFAULT_READER_PREFERENCES` *(+19)* | — |
| `apps/web/src/components/reader/tts-text.ts` | Component | 1047 | `TtsLang`, `TtsReadingMode`, `BilingualSegment`, `ReadableChunk`, `ReadablePageContent`, `toBengaliDigitsStr` *(+7)* | — |
| `apps/web/src/components/ui/badge.tsx` | Component | 30 | `BadgeProps` | — |
| `apps/web/src/components/ui/button.tsx` | Component | 58 | `ButtonProps` | — |
| `apps/web/src/components/ui/card.tsx` | Component | 36 | *(default/internal)* | — |
| `apps/web/src/components/ui/input.tsx` | Component | 23 | `InputProps` | — |
| `apps/web/src/hooks/useCmsSetting.ts` | Hook | 208 | `CmsHistorySnapshot`, `CmsConfirmState`, `useCmsSetting` | `/admin/platform-settings`, `/admin/platform-settings/${settingId}/history?limit=15`, `/public/settings` |
| `apps/web/src/hooks/useFinanceSummary.ts` | Hook | 667 | `FinancePeriodId`, `FINANCE_PERIOD_OPTIONS`, `FinanceConfig`, `ComparisonDelta`, `FinanceComparison`, `FinanceKPIs` *(+17)* | `/admin/finance/config`, `/admin/finance/summary?${query}` |
| `apps/web/src/hooks/useOfflineBookVault.ts` | Hook | 89 | `useOfflineBookVault` | — |
| `apps/web/src/hooks/useReaderDrmShield.ts` | Hook | 697 | `DrmBlackoutReason`, `useReaderDrmShield` | — |
| `apps/web/src/hooks/useReaderPreferences.ts` | Hook | 179 | `UseReaderPreferencesOptions`, `useReaderPreferences` | — |
| `apps/web/src/hooks/useReadingProgress.ts` | Hook | 237 | `ReadingProgressData`, `UseReadingProgressOptions`, `useReadingProgress` | `/ebooks/${ebookId}/reading-progress` |
| `apps/web/src/hooks/useStudyTools.ts` | Hook | 213 | `BookmarkItem`, `StudyNoteColor`, `StudyNoteType`, `StudyNoteItem`, `StudyStatsData`, `useStudyTools` | `/ebooks/${ebookId}/bookmarks`, `/ebooks/${ebookId}/bookmarks/${bookmarkId}`, `/ebooks/${ebookId}/study-heartbeat`, `/ebooks/${ebookId}/study-notes` |
| `apps/web/src/lib/announcements.ts` | Library | 137 | `AnnouncementQueueItem`, `AnnouncementConfig`, `ScheduleStatus`, `ResolvedNoticeItem`, `getScheduleStatus`, `getActiveNotices` *(+1)* | — |
| `apps/web/src/lib/api-client.ts` | Library | 424 | `PaginationMeta`, `MetaEnvelope`, `ApiResponse`, `ApiErrorDetail`, `ApiErrorResponse`, `PorasunaApiError` *(+3)* | — |
| `apps/web/src/lib/auth-context.tsx` | Library | 297 | `AuthProvider`, `useAuth`, `usePostAuthFlow` | `/auth/me`, `/cart`, `/cart/items` |
| `apps/web/src/lib/auth-storage.ts` | Library | 177 | `StoredAuthUser`, `isSessionPersistent`, `getAccessToken`, `getRefreshToken`, `getStoredUserInfo`, `setStoredUserInfo` *(+5)* | — |
| `apps/web/src/lib/export-utils.ts` | Library | 76 | `downloadBlobFile`, `exportToExcelCSV`, `downloadServerCSV`, `downloadServerFile`, `downloadServerXlsx`, `triggerPrintReport` | — |
| `apps/web/src/lib/fingerprint.ts` | Library | 100 | `getDeviceFingerprint`, `getDeviceName` | — |
| `apps/web/src/lib/hero-cms.ts` | Library | 354 | `SlideBadgeIconKey`, `GradeCardIconKey`, `SlideItem`, `GradeCardItem`, `HeroCtaConfig`, `HeroCmsPayload` *(+12)* | — |
| `apps/web/src/lib/language-context.tsx` | Library | 441 | `Language`, `TranslationsDict`, `CATEGORY_GLOSSARY`, `translateCategory`, `translations`, `LanguageProvider` *(+1)* | — |
| `apps/web/src/lib/offline-vault.ts` | Library | 411 | `ServerCipherEnvelope`, `OfflineVaultRecord`, `OfflineVaultSummary`, `DecryptedOfflineBook`, `base64ToUint8Array`, `uint8ArrayToBase64` *(+7)* | — |
| `apps/web/src/lib/payment-config.ts` | Library | 394 | `ManualAccountType`, `PaymentMethodChoice`, `ManualProviderChoice`, `OFFICIAL_SUPPORT_CONTACT`, `OFFICIAL_SUPPORT_TEL`, `PaymentsGatewayConfig` *(+17)* | — |
| `apps/web/src/lib/platform-settings-context.tsx` | Library | 138 | `PlatformSettingsContextValue`, `notifyPlatformSettingsUpdated`, `PlatformSettingsProvider`, `usePlatformSettings` | — |
| `apps/web/src/lib/purchased-books-context.tsx` | Library | 87 | `PurchasedBooksProvider`, `usePurchasedBooks` | `/library` |
| `apps/web/src/lib/reader-auth.ts` | Library | 49 | `checkIsAdminOrStaff` | — |
| `apps/web/src/lib/redirect-utils.ts` | Library | 41 | `getSafeRedirectPath`, `buildAuthRouteWithParams` | — |
| `apps/web/src/lib/utils.ts` | Library | 66 | `cn`, `toBengaliNumerals`, `formatBDT`, `toEnglishStatValue`, `resolveCoverImageUrl` | — |
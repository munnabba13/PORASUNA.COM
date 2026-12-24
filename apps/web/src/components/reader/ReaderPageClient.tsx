"use client";

import React, { useEffect, useState } from "react";
import { CanvasReader } from "./CanvasReader";
import { HtmlReader } from "./HtmlReader";
import { MobileAppReaderGate } from "./MobileAppReaderGate";
import {
  detectAndroidDesktopSite,
  resolveReaderWatermarkMode,
  shouldGateReaderToAndroidApp,
} from "./mobile-app-gate";
import {
  type BrowserFamily,
  detectClientEnvironment,
} from "@/components/pwa/device-detection";
import { apiClient } from "@/lib/api-client";
import { getAccessToken, setStoredUserInfo } from "@/lib/auth-storage";
import { hasOfflineBook } from "@/lib/offline-vault";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import { ReaderLoadingOverlay } from "./ReaderLoadingOverlay";

interface ReaderPageClientProps {
  ebookId: string;
  fileId?: string;
  isSample?: boolean;
  isAdminPreview?: boolean;
  requestedAdminPreview?: boolean;
  onClose?: () => void;
  onBuyNow?: () => void;
}

export function ReaderPageClient({
  ebookId,
  fileId: initialFileId,
  isSample: initialIsSample = false,
  isAdminPreview: initialIsAdminPreview = false,
  requestedAdminPreview = false,
  onClose,
  onBuyNow,
}: ReaderPageClientProps) {
  const [title, setTitle] = useState<string>("ডিজিটাল ই-বুক");
  const [canonicalEbookId, setCanonicalEbookId] = useState<string>(ebookId);
  const [coverUrl, setCoverUrl] = useState<string>("");
  const [isDownloadable, setIsDownloadable] = useState<boolean>(false);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [fileFormat, setFileFormat] = useState<string>("pdf");
  const [samplePagesSpec, setSamplePagesSpec] = useState<string>("");
  const [isFreeBook, setIsFreeBook] = useState<boolean>(false);
  const { settings } = usePlatformSettings();
  const watermarkText = settings?.frontend_ebooks_config?.watermark_text || "PORASUNA.COM SECURE DRM";
  const [activeFileId, setActiveFileId] = useState<string | undefined>(initialFileId);
  const [activeIsSample, setActiveIsSample] = useState<boolean>(initialIsSample);
  // Never initialize activeAdminPreview=true from unverified URL search params; verify against /auth/me first.
  const [activeAdminPreview, setActiveAdminPreview] = useState<boolean>(false);
  const [isVerifiedStaff, setIsVerifiedStaff] = useState<boolean>(false);
  const [clientReady, setClientReady] = useState<boolean>(false);
  const [isAndroidDevice, setIsAndroidDevice] = useState<boolean>(false);
  const [isIosDevice, setIsIosDevice] = useState<boolean>(false);
  const [isAndroidDesktopSite, setIsAndroidDesktopSite] = useState<boolean>(false);
  const [userEmail, setUserEmail] = useState<string>("");
  const [userPhone, setUserPhone] = useState<string>("");
  const [browserFamily, setBrowserFamily] = useState<BrowserFamily>("other");
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const detected = detectClientEnvironment();
    setIsAndroidDevice(detected.isAndroidDevice);
    setIsIosDevice(detected.isIosDevice);
    setIsAndroidDesktopSite(detectAndroidDesktopSite());
    setBrowserFamily(detected.browser);
    setClientReady(true);

    let targetFileId = initialFileId;
    let targetIsSample = initialIsSample;
    let wantsAdminPreview = Boolean(initialIsAdminPreview || requestedAdminPreview);

    // Strip legacy sensitive/preview query params from browser URL without trusting them
    if (typeof window !== "undefined" && window.location.search) {
      try {
        const params = new URLSearchParams(window.location.search);
        if (!targetFileId && params.get("file_id")) {
          targetFileId = params.get("file_id") || undefined;
          setActiveFileId(targetFileId);
        }
        if (params.get("sample") === "true" || params.get("is_sample") === "true") {
          targetIsSample = true;
          setActiveIsSample(true);
        }
        if (params.get("preview") === "admin" || params.get("admin_preview") === "true") {
          wantsAdminPreview = true;
        }
        if (
          params.has("token") ||
          params.has("preview") ||
          params.has("admin_preview") ||
          params.has("admin") ||
          params.has("role")
        ) {
          params.delete("token");
          params.delete("preview");
          params.delete("admin_preview");
          params.delete("admin");
          params.delete("role");
          const remaining = params.toString();
          const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ""}${window.location.hash}`;
          window.history.replaceState(null, "", cleanUrl);
        }
      } catch { }
    }

    async function applyOfflineMetaFallback(): Promise<boolean> {
      try {
        const offline = await hasOfflineBook({
          ebookId,
          fileId: targetFileId,
          isSample: targetIsSample,
        });
        if (!offline) return false;
        if (offline.title) setTitle(offline.title);
        if (offline.fileFormat) setFileFormat(offline.fileFormat.toLowerCase());
        if (offline.fileId && !targetFileId) setActiveFileId(offline.fileId);
        setActiveIsSample(Boolean(offline.isSample));
        setActiveAdminPreview(false);
        return true;
      } catch {
        return false;
      }
    }

    async function loadBookMeta() {
      // If browser explicitly reports offline, mount the saved vault copy immediately.
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const foundOffline = await applyOfflineMetaFallback();
        if (foundOffline) {
          setLoading(false);
          return;
        }
      }

      try {
        const detailQuery = new URLSearchParams();
        if (targetFileId) detailQuery.set("file_id", targetFileId);
        if (targetIsSample) detailQuery.set("is_sample", "true");
        const detailSuffix = detailQuery.toString() ? `?${detailQuery.toString()}` : "";

        const hasToken = Boolean(getAccessToken());
        const [res, meRes]: [any, any] = await Promise.all([
          apiClient.get(`/ebooks/${ebookId}${detailSuffix}`),
          hasToken ? apiClient.get("/auth/me").catch(() => null) : Promise.resolve(null),
        ]);

        if (meRes?.success && meRes?.data) {
          setStoredUserInfo(meRes.data);
          setUserEmail(typeof meRes.data.email === "string" ? meRes.data.email.trim() : "");
          setUserPhone(typeof meRes.data.phone === "string" ? meRes.data.phone.trim() : "");
          const roles: string[] = Array.isArray(meRes.data.roles)
            ? meRes.data.roles.map((r: unknown) => String(r).toUpperCase())
            : [];
          const singleRole = meRes.data.role ? String(meRes.data.role).toUpperCase() : "";
          const serverIsStaff = Boolean(
            meRes.data.is_staff ||
              meRes.data.is_superuser ||
              singleRole === "ADMIN" ||
              singleRole === "SUPER_ADMIN" ||
              singleRole === "SUPERADMIN" ||
              singleRole === "STAFF" ||
              roles.includes("ADMIN") ||
              roles.includes("SUPER_ADMIN") ||
              roles.includes("SUPERADMIN") ||
              roles.includes("STAFF")
          );
          setIsVerifiedStaff(serverIsStaff);
          setActiveAdminPreview(wantsAdminPreview && serverIsStaff);
        } else {
          setIsVerifiedStaff(false);
          setActiveAdminPreview(false);
        }

        if (res.success && res.data) {
          if (res.data.id) setCanonicalEbookId(String(res.data.id));
          if (res.data.title) setTitle(res.data.title);
          if (res.data.cover_image_url) setCoverUrl(String(res.data.cover_image_url));
          const rawSale = res.data.sale_price;
          const rawRegular = res.data.regular_price;
          const chosenPrice =
            rawSale !== null && rawSale !== undefined && String(rawSale).trim() !== ""
              ? String(rawSale).trim()
              : rawRegular !== null && rawRegular !== undefined && String(rawRegular).trim() !== ""
              ? String(rawRegular).trim()
              : "";
          const effectivePrice = chosenPrice !== "" ? Number(chosenPrice) : NaN;
          setIsFreeBook(Number.isFinite(effectivePrice) && effectivePrice <= 0);
          if (res.data.is_downloadable !== undefined) {
            setIsDownloadable(Boolean(res.data.is_downloadable));
          }
          if (res.data.total_pages) {
            setTotalPages(Number(res.data.total_pages));
          }
          if (res.data.file_format) {
            setFileFormat(res.data.file_format.toLowerCase());
          }
          if (typeof res.data.sample_pages_spec === "string") {
            setSamplePagesSpec(res.data.sample_pages_spec);
          }
          if (res.data.selected_file_id) {
            setActiveFileId(res.data.selected_file_id);
          }
          if (res.data.is_sample !== undefined) {
            setActiveIsSample(Boolean(res.data.is_sample) || Boolean(targetIsSample));
          }
        }
      } catch (err) {
        // Fallback to offline vault metadata so HTML books mount HtmlReader instead of defaulting to PDF
        const foundOffline = await applyOfflineMetaFallback();
        if (!foundOffline) {
          console.warn("Could not load ebook metadata for reader:", err);
        }
      } finally {
        setLoading(false);
      }
    }

    if (ebookId) {
      loadBookMeta();
    }
  }, [ebookId, initialFileId, initialIsSample, initialIsAdminPreview, requestedAdminPreview]);

  if (loading || !clientReady) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950">
        <ReaderLoadingOverlay
          loadingMessage="বইয়ের তথ্য ও নিরাপদ রিডার প্রস্তুত হচ্ছে..."
          detailMessage="অনুগ্রহ করে একটু অপেক্ষা করুন — ফন্ট ও পেজ বিল্ড এর পরের ধাপে শুরু হবে।"
          isFirstTimeLoad={false}
          progress={8}
          overlayMode="full"
        />
      </div>
    );
  }

  if (
    shouldGateReaderToAndroidApp({
      isAndroidDevice,
      isSample: activeIsSample,
      isFreeBook,
      isVerifiedAdminOrStaff: activeAdminPreview || isVerifiedStaff,
    })
  ) {
    return (
      <MobileAppReaderGate
        ebookId={canonicalEbookId || ebookId}
        title={title}
        coverUrl={coverUrl}
        browser={browserFamily}
        onClose={onClose}
      />
    );
  }

  const watermarkMode = resolveReaderWatermarkMode({
    isAndroidDevice,
    isAndroidDesktopSite,
    isIosDevice,
    isSample: activeIsSample,
    isFreeBook,
    isVerifiedAdminOrStaff: activeAdminPreview || isVerifiedStaff,
  });

  if (fileFormat === "html") {
    return (
      <HtmlReader
        ebookId={ebookId}
        fileId={activeFileId}
        isSample={activeIsSample}
        samplePagesSpec={samplePagesSpec}
        isAdminPreview={activeAdminPreview}
        title={title}
        isDownloadable={isDownloadable}
        totalPages={totalPages}
        watermarkText={watermarkText}
        watermarkMode={watermarkMode}
        userEmail={userEmail}
        userPhone={userPhone}
        onClose={onClose}
        onBuyNow={onBuyNow}
      />
    );
  }

  return (
    <CanvasReader
      ebookId={ebookId}
      fileId={activeFileId}
      isSample={activeIsSample}
      isAdminPreview={activeAdminPreview}
      title={title}
      isDownloadable={isDownloadable}
      totalPages={totalPages}
      watermarkText={watermarkText}
      watermarkMode={watermarkMode}
      userEmail={userEmail}
      userPhone={userPhone}
      onClose={onClose}
      onBuyNow={onBuyNow}
    />
  );
}

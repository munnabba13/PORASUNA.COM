export interface MarketingMetrics {
  total_revenue: number;
  total_ad_spend: number;
  roas: number;
  total_orders: number;
  attributed_revenue?: number;
  attributed_orders?: number;
  attribution_rate?: number;
  cost_per_purchase: number;
  conversion_rate: number;
  capi_delivery_rate?: number;
  total_events?: number;
  sent_events?: number;
  pending_events?: number;
  failed_events?: number;
  campaigns_count?: number;
  integration_status?: {
    meta_capi_mode: "LIVE" | "SANDBOX";
    meta_pixel_configured: boolean;
    ga4_mode: "LIVE" | "SANDBOX";
    ga4_configured: boolean;
  };
  currency?: string;
  last_updated?: string;
}

export interface MarketingEventRecord {
  id: string;
  event_id: string;
  event_name: string;
  platform: string;
  platform_display?: string;
  order_id?: string | null;
  order_number?: string | null;
  order_status?: string | null;
  order_amount?: number | null;
  user_id?: string | null;
  user_name: string;
  user_email?: string | null;
  user_phone?: string | null;
  utm_source?: string | null;
  utm_campaign?: string | null;
  capi_status: "SENT" | "PENDING" | "FAILED" | string;
  capi_status_display?: string;
  is_server_verified: boolean;
  event_data?: Record<string, any>;
  dispatched_at?: string | null;
  created_at: string;
}

export interface MarketingCampaignRecord {
  id: string;
  utm_campaign: string;
  utm_source: string;
  utm_medium: string;
  utm_content?: string | null;
  platform: string;
  platform_display?: string;
  daily_ad_spend: number;
  recorded_date: string;
  created_at: string;
  revenue: number;
  orders_count: number;
  campaign_total_revenue?: number;
  campaign_total_orders?: number;
  roas: number;
  cost_per_purchase?: number;
}

export function getBackendOrigin(): string {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
  try {
    return new URL(apiUrl).origin;
  } catch {
    return "http://localhost:8000";
  }
}

export function formatBDTAmount(val: number | string | null | undefined): string {
  const num = Number(val || 0);
  return `৳${num.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function getCapiStatusStyle(status: string): { label: string; cls: string } {
  const s = (status || "").toUpperCase();
  if (s === "SENT") {
    return { label: "প্রেরিত (SENT)", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" };
  }
  if (s === "PENDING") {
    return { label: "পেন্ডিং (PENDING)", cls: "bg-amber-100 text-amber-800 border-amber-300" };
  }
  return { label: "ব্যর্থ (FAILED)", cls: "bg-rose-100 text-rose-800 border-rose-300" };
}

export function getMarketingPlatformStyle(platform: string): { label: string; cls: string } {
  const p = (platform || "").toLowerCase();
  if (p === "meta_capi" || p === "facebook") {
    return { label: p === "meta_capi" ? "Meta CAPI" : "Facebook / Meta", cls: "bg-blue-100 text-blue-800 border-blue-200" };
  }
  if (p === "ga4" || p === "google") {
    return { label: p === "ga4" ? "Google GA4" : "Google Ads", cls: "bg-amber-100 text-amber-800 border-amber-200" };
  }
  if (p === "direct") {
    return { label: "Direct / Organic", cls: "bg-emerald-100 text-emerald-800 border-emerald-200" };
  }
  return { label: platform || "Other", cls: "bg-slate-100 text-slate-700 border-slate-200" };
}

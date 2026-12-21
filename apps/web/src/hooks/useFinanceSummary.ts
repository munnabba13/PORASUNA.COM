"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { apiClient } from "@/lib/api-client";
import { downloadServerCSV } from "@/lib/export-utils";

export type FinancePeriodId = "all" | "today" | "week" | "month" | "last_30_days" | "year" | "custom";

export const FINANCE_PERIOD_OPTIONS: { id: FinancePeriodId; label: string; shortLabel: string }[] = [
  { id: "all", label: "সর্বমোট (All Time)", shortLabel: "সর্বমোট" },
  { id: "today", label: "আজকের (Today)", shortLabel: "আজকের" },
  { id: "week", label: "গত ৭ দিন (Last 7 Days)", shortLabel: "গত ৭ দিন" },
  { id: "month", label: "এই মাস (This Month)", shortLabel: "এই মাস" },
  { id: "last_30_days", label: "গত ৩০ দিন (Last 30 Days)", shortLabel: "৩০ দিন" },
  { id: "year", label: "চলতি বছর (This Year)", shortLabel: "চলতি বছর" },
  { id: "custom", label: "কাস্টম তারিখ (Custom Range)", shortLabel: "কাস্টম" },
];

export interface FinanceConfig {
  gateway_fee_rates: Record<string, number>;
  default_author_royalty_rate: number;
  author_royalty_overrides: Record<string, number>;
  vat_rate: number;
  vat_mode: "inclusive" | "exclusive";
}

export interface ComparisonDelta {
  current: string;
  previous: string;
  delta_pct: number;
  direction: "up" | "down" | "flat";
}

export interface FinanceComparison {
  enabled: boolean;
  label: string;
  previous_start?: string | null;
  previous_end?: string | null;
  deltas: Record<string, ComparisonDelta>;
}

export interface FinanceKPIs {
  gross_sales: string;
  total_discounts: string;
  net_sales: string;
  total_collected: string;
  total_refunded: string;
  net_revenue: string;
  vat_rate: number;
  vat_mode: string;
  taxable_sales: string;
  vat_amount: string;
  estimated_gateway_fee: string;
  total_ad_spend: string;
  total_author_royalties: string;
  operating_net_profit: string;
  net_after_royalties: string;
  blended_roas: number;
  combo_sales_amount: string;
  combo_orders_count: number;
  single_sales_amount: string;
  single_orders_count: number;
  pending_refunds_count: number;
  pending_refunds_amount: string;
  completed_orders_count: number;
  refunded_orders_count: number;
  pending_orders_count: number;
  pending_orders_amount: string;
  pending_payments_count: number;
  pending_payments_amount: string;
  failed_payments_count: number;
  failed_payments_amount: string;
  average_order_value: string;
}

export interface GatewayRow {
  gateway_key: string;
  gateway_name: string;
  collected_amount: string;
  refunded_amount: string;
  net_collected_amount: string;
  fee_rate_pct: number;
  gateway_fee_amount: string;
  net_after_fee_amount: string;
  success_count: number;
  refunded_count: number;
  failed_count: number;
  pending_count: number;
  share_percentage: number;
}

export interface GatewayTransactionRow {
  id: string;
  payment_id: string;
  order_id?: string | null;
  order_number: string;
  order_status: string;
  gateway: string;
  gateway_name: string;
  payment_method?: string;
  account_type?: string | null;
  transaction_id: string;
  sender_phone: string;
  receiving_account_id?: string | null;
  receiving_account_number?: string | null;
  receipt_number?: string | null;
  receipt_status?: string | null;
  customer_name: string;
  customer_contact: string;
  amount: string;
  status: string;
  raw_gateway_response: Record<string, any>;
  submitted_at?: string | null;
  verified_at?: string | null;
  created_at: string;
}

export interface SettledOrderRow {
  id: string;
  order_number: string;
  order_status: string;
  invoice_number?: string | null;
  customer_name: string;
  customer_contact: string;
  gateway: string;
  gateway_name: string;
  transaction_id?: string | null;
  combo_title?: string | null;
  subtotal_amount: string;
  discount_amount: string;
  payable_amount: string;
  settled_at: string;
}

export interface TopBook {
  id: string;
  title: string;
  category_id: string;
  category_name: string;
  author_id: string;
  author_name: string;
  units_sold: number;
  unique_buyers?: number;
  gross_amount: string;
  discount_amount: string;
  revenue: string;
  refunded_amount?: string;
  refunded_orders_count?: number;
  net_revenue?: string;
  royalty_rate: number;
  royalty_amount: string;
  platform_net_revenue: string;
}

export interface ComboSaleRow {
  id: string;
  title: string;
  units_sold: number;
  unique_buyers?: number;
  gross_amount: string;
  discount_amount: string;
  revenue: string;
  refunded_amount?: string;
  refunded_orders_count?: number;
  net_revenue?: string;
}

export interface CategorySaleRow {
  id: string;
  name: string;
  books_count: number;
  units_sold: number;
  gross_amount: string;
  discount_amount: string;
  revenue: string;
  share_percentage: number;
}

export interface AuthorRoyaltyRow {
  author_id: string;
  author_name: string;
  books_count: number;
  units_sold: number;
  gross_amount: string;
  revenue: string;
  royalty_rate: number;
  royalty_payable: string;
  platform_share: string;
}

export interface MonthlyClosingRow {
  month_key: string;
  month_label: string;
  completed_orders_count: number;
  refunded_orders_count: number;
  invoiced_orders_count: number;
  missing_invoice_count: number;
  total_invoiced_amount: string;
  gross_sales: string;
  total_discounts: string;
  net_sales: string;
  collected_cash: string;
  refunded_amount: string;
  net_revenue: string;
  taxable_sales: string;
  vat_rate: number;
  vat_amount: string;
  gateway_fee_amount: string;
  ad_spend: string;
  operating_net_profit: string;
  reconciliation_status: "VERIFIED" | "ATTENTION";
}

export interface TopCoupon {
  id: string;
  code: string;
  discount_type: string;
  discount_value: string;
  max_discount_cap?: string | null;
  min_order_amount: string;
  usage_limit_total?: number | null;
  usage_limit_per_user: number;
  lifetime_used: number;
  active_reservations: number;
  valid_from: string;
  valid_until: string;
  validity_status: string;
  is_active: boolean;
  times_used: number;
  total_discount: string;
  gross_order_value: string;
  attributed_revenue: string;
  roi_ratio: number;
}

export interface RefundRow {
  id: string;
  order_id?: string | null;
  order_number: string;
  order_payable: string;
  is_partial: boolean;
  gateway: string;
  gateway_name: string;
  amount: string;
  status: string;
  gateway_refund_id: string;
  approved_by: string;
  reason: string;
  created_at: string;
}

export interface UtmCampaignRow {
  platform: string;
  utm_campaign: string;
  utm_source?: string | null;
  ad_spend: string;
  orders_count: number;
  net_revenue: string;
  net_roas: number;
}

export interface DailyTrendRow {
  date: string;
  display_date: string;
  gross_sales: string;
  discount_amount: string;
  net_sales: string;
  collected: string;
  refunded_amount: string;
  net_revenue: string;
  orders_count: number;
}

export interface PaginationMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface FinanceSummaryData {
  period: string;
  start_date?: string | null;
  end_date?: string | null;
  trend_granularity: "daily" | "monthly";
  finance_config: FinanceConfig;
  comparison: FinanceComparison;
  kpis: FinanceKPIs;
  gateways: GatewayRow[];
  gateway_transactions: GatewayTransactionRow[];
  pending_recovery_queue: GatewayTransactionRow[];
  settled_orders: SettledOrderRow[];
  top_books: TopBook[];
  combo_sales: ComboSaleRow[];
  category_sales: CategorySaleRow[];
  author_royalties: AuthorRoyaltyRow[];
  top_coupons: TopCoupon[];
  all_coupons: TopCoupon[];
  recent_refunds: RefundRow[];
  utm_campaigns: UtmCampaignRow[];
  daily_trend: DailyTrendRow[];
  monthly_closing_statements: MonthlyClosingRow[];
}

const DEFAULT_FINANCE_CONFIG: FinanceConfig = {
  gateway_fee_rates: {
    bkash: 1.5,
    nagad: 1.5,
    manual_bkash: 0,
    merchant_bkash: 0,
    manual_nagad: 0,
    merchant_nagad: 0,
    manual_admin: 0,
    promo_free: 0,
  },
  default_author_royalty_rate: 30,
  author_royalty_overrides: {},
  vat_rate: 0,
  vat_mode: "inclusive",
};

const EMPTY_KPIS: FinanceKPIs = {
  gross_sales: "0.00",
  total_discounts: "0.00",
  net_sales: "0.00",
  total_collected: "0.00",
  total_refunded: "0.00",
  net_revenue: "0.00",
  vat_rate: 0,
  vat_mode: "inclusive",
  taxable_sales: "0.00",
  vat_amount: "0.00",
  estimated_gateway_fee: "0.00",
  total_ad_spend: "0.00",
  total_author_royalties: "0.00",
  operating_net_profit: "0.00",
  net_after_royalties: "0.00",
  blended_roas: 0,
  combo_sales_amount: "0.00",
  combo_orders_count: 0,
  single_sales_amount: "0.00",
  single_orders_count: 0,
  pending_refunds_count: 0,
  pending_refunds_amount: "0.00",
  completed_orders_count: 0,
  refunded_orders_count: 0,
  pending_orders_count: 0,
  pending_orders_amount: "0.00",
  pending_payments_count: 0,
  pending_payments_amount: "0.00",
  failed_payments_count: 0,
  failed_payments_amount: "0.00",
  average_order_value: "0.00",
};

const VALID_PERIODS: FinancePeriodId[] = ["all", "today", "week", "month", "last_30_days", "year", "custom"];
const STORAGE_KEY = "porasuna_finance_period_v2";

function isValidPeriod(val: string | null): val is FinancePeriodId {
  return val !== null && VALID_PERIODS.includes(val as FinancePeriodId);
}

export function buildFinanceFilterQuery(
  period: FinancePeriodId,
  startDate?: string,
  endDate?: string,
  extra?: Record<string, string | number | undefined | null>
): string {
  const qs = new URLSearchParams();
  qs.set("period", period);
  if (period === "custom") {
    if (startDate) qs.set("start_date", startDate);
    if (endDate) qs.set("end_date", endDate);
  }
  if (extra) {
    Object.entries(extra).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        qs.set(k, String(v));
      }
    });
  }
  return qs.toString();
}

export function getPeriodRouteSuffix(period: FinancePeriodId, startDate?: string, endDate?: string): string {
  if (period === "all") return "";
  const qs = new URLSearchParams();
  qs.set("period", period);
  if (period === "custom") {
    if (startDate) qs.set("start_date", startDate);
    if (endDate) qs.set("end_date", endDate);
  }
  return `?${qs.toString()}`;
}

/**
 * Shared state/fetching hook for all /dashboard/finance* reports.
 * Syncs selected period & custom date range across URL query and sessionStorage,
 * exposes config mutation, server CSV download guard, and non-silent toast alerts.
 */
export function useFinanceSummary() {
  const todayIso = typeof window !== "undefined" ? new Date().toISOString().slice(0, 10) : "";
  const [period, setPeriodState] = useState<FinancePeriodId>("all");
  const [startDate, setStartDateState] = useState<string>(todayIso);
  const [endDate, setEndDateState] = useState<string>(todayIso);
  const [initialized, setInitialized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "info" | "error"; message: string } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [data, setData] = useState<FinanceSummaryData>({
    period: "all",
    start_date: null,
    end_date: null,
    trend_granularity: "monthly",
    finance_config: DEFAULT_FINANCE_CONFIG,
    comparison: { enabled: false, label: "", deltas: {} },
    kpis: EMPTY_KPIS,
    gateways: [],
    gateway_transactions: [],
    pending_recovery_queue: [],
    settled_orders: [],
    top_books: [],
    combo_sales: [],
    category_sales: [],
    author_royalties: [],
    top_coupons: [],
    all_coupons: [],
    recent_refunds: [],
    utm_campaigns: [],
    daily_trend: [],
    monthly_closing_statements: [],
  });

  const showToast = useCallback((message: string, type: "info" | "error" = "info") => {
    setToast({ type, message });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const syncUrlAndStorage = useCallback((nextPeriod: FinancePeriodId, nextStart: string, nextEnd: string) => {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ period: nextPeriod, startDate: nextStart, endDate: nextEnd })
    );
    const params = new URLSearchParams(window.location.search);
    if (nextPeriod === "all") {
      params.delete("period");
      params.delete("start_date");
      params.delete("end_date");
    } else {
      params.set("period", nextPeriod);
      if (nextPeriod === "custom") {
        if (nextStart) params.set("start_date", nextStart);
        if (nextEnd) params.set("end_date", nextEnd);
      } else {
        params.delete("start_date");
        params.delete("end_date");
      }
    }
    const q = params.toString();
    const target = q ? `${window.location.pathname}?${q}` : window.location.pathname;
    window.history.replaceState(null, "", target);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlPeriod = params.get("period");
    const urlStart = params.get("start_date") || "";
    const urlEnd = params.get("end_date") || "";

    let saved: { period?: string; startDate?: string; endDate?: string } | null = null;
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch {
      saved = null;
    }

    if (urlStart || urlEnd) {
      const s = urlStart || urlEnd;
      const e = urlEnd || urlStart;
      setPeriodState("custom");
      setStartDateState(s);
      setEndDateState(e);
      syncUrlAndStorage("custom", s, e);
    } else if (isValidPeriod(urlPeriod)) {
      const s = saved?.startDate || todayIso;
      const e = saved?.endDate || todayIso;
      setPeriodState(urlPeriod);
      setStartDateState(s);
      setEndDateState(e);
      syncUrlAndStorage(urlPeriod, s, e);
    } else if (saved && isValidPeriod(saved.period || null)) {
      const s = saved.startDate || todayIso;
      const e = saved.endDate || todayIso;
      setPeriodState(saved.period as FinancePeriodId);
      setStartDateState(s);
      setEndDateState(e);
      if (saved.period !== "all") {
        syncUrlAndStorage(saved.period as FinancePeriodId, s, e);
      }
    }
    setInitialized(true);
  }, [syncUrlAndStorage, todayIso]);

  const setPeriod = useCallback(
    (nextPeriod: FinancePeriodId) => {
      setPeriodState(nextPeriod);
      syncUrlAndStorage(nextPeriod, startDate, endDate);
    },
    [endDate, startDate, syncUrlAndStorage]
  );

  const applyCustomDateRange = useCallback(
    (nextStart: string, nextEnd: string) => {
      if (!nextStart || !nextEnd) {
        showToast("অনুগ্রহ করে শুরুর এবং শেষের উভয় তারিখ নির্বাচন করুন।", "error");
        return;
      }
      if (nextStart > nextEnd) {
        showToast("শুরুর তারিখ শেষের তারিখের পর হতে পারবে না।", "error");
        return;
      }
      setStartDateState(nextStart);
      setEndDateState(nextEnd);
      setPeriodState("custom");
      syncUrlAndStorage("custom", nextStart, nextEnd);
    },
    [showToast, syncUrlAndStorage]
  );

  const loadData = useCallback(
    async (
      selectedPeriod: FinancePeriodId,
      sDate: string,
      eDate: string,
      isManual = false
    ) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const query = buildFinanceFilterQuery(selectedPeriod, sDate, eDate);
        const res: any = await apiClient.get(`/admin/finance/summary?${query}`, {
          cache: "no-store",
        });
        if (res && res.success && res.data) {
          setData({
            period: res.data.period || selectedPeriod,
            start_date: res.data.start_date || null,
            end_date: res.data.end_date || null,
            trend_granularity: res.data.trend_granularity || "daily",
            finance_config: res.data.finance_config || DEFAULT_FINANCE_CONFIG,
            comparison: res.data.comparison || { enabled: false, label: "", deltas: {} },
            kpis: { ...EMPTY_KPIS, ...(res.data.kpis || {}) },
            gateways: res.data.gateways || [],
            gateway_transactions: res.data.gateway_transactions || [],
            pending_recovery_queue: res.data.pending_recovery_queue || [],
            settled_orders: res.data.settled_orders || [],
            top_books: res.data.top_books || [],
            combo_sales: res.data.combo_sales || [],
            category_sales: res.data.category_sales || [],
            author_royalties: res.data.author_royalties || [],
            top_coupons: res.data.top_coupons || [],
            all_coupons: res.data.all_coupons || [],
            recent_refunds: res.data.recent_refunds || [],
            utm_campaigns: res.data.utm_campaigns || [],
            daily_trend: res.data.daily_trend || [],
            monthly_closing_statements: res.data.monthly_closing_statements || [],
          });
        } else {
          setError("ফাইন্যান্সিয়াল রিপোর্ট লোড করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।");
        }
      } catch (err: any) {
        setError(err?.message || "সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে। ডাটা লোড করা যায়নি।");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!initialized) return;
    loadData(period, startDate, endDate);
  }, [initialized, period, startDate, endDate, loadData]);

  const reload = useCallback(
    (isManual = true) => loadData(period, startDate, endDate, isManual),
    [endDate, loadData, period, startDate]
  );

  const saveFinanceConfig = useCallback(
    async (patch: Partial<FinanceConfig>) => {
      setSavingConfig(true);
      try {
        const res: any = await apiClient.post("/admin/finance/config", patch);
        if (res?.success) {
          showToast(res.data?.message || "ফাইন্যান্স কনফিগারেশন সংরক্ষিত হয়েছে।");
          await loadData(period, startDate, endDate, true);
          return true;
        }
        showToast("কনফিগারেশন সংরক্ষণ ব্যর্থ হয়েছে।", "error");
        return false;
      } catch (err: any) {
        showToast(err?.message || "কনফিগারেশন সংরক্ষণ ব্যর্থ হয়েছে।", "error");
        return false;
      } finally {
        setSavingConfig(false);
      }
    },
    [endDate, loadData, period, showToast, startDate]
  );

  const exportWithGuard = useCallback(
    (count: number, onExport: () => void) => {
      if (count <= 0) {
        showToast("বর্তমান ফিল্টারে এক্সপোর্ট করার মতো কোনো ডাটা নেই।", "info");
        return;
      }
      onExport();
    },
    [showToast]
  );

  const exportServerCSV = useCallback(
    async (endpointPath: string, count: number, fallbackFilename: string, extra?: Record<string, string | number | undefined | null>) => {
      if (count <= 0) {
        showToast("বর্তমান ফিল্টারে এক্সপোর্ট করার মতো কোনো ডাটা নেই।", "info");
        return;
      }
      try {
        const q = buildFinanceFilterQuery(period, startDate, endDate, { ...(extra || {}), export: "csv" });
        await downloadServerCSV(`${endpointPath}?${q}`, fallbackFilename);
      } catch (err: any) {
        showToast(err?.message || "সার্ভার থেকে CSV ফাইল ডাউনলোড করা যায়নি।", "error");
      }
    },
    [endDate, period, showToast, startDate]
  );

  return {
    period,
    startDate,
    endDate,
    setPeriod,
    applyCustomDateRange,
    data,
    loading,
    refreshing,
    savingConfig,
    error,
    toast,
    setToast,
    showToast,
    reload,
    saveFinanceConfig,
    exportWithGuard,
    exportServerCSV,
  };
}

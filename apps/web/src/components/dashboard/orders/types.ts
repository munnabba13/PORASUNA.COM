export interface OrderLineItem {
  id: string;
  ebook_id: string;
  title: string;
  unit_price: number;
  final_price: number;
  cover_image_url?: string | null;
}

export interface OrderPaymentItem {
  id: string;
  payment_id: string;
  gateway: string;
  account_type?: string | null;
  transaction_id?: string | null;
  sender_phone?: string | null;
  receiving_account_id?: string | null;
  receiving_account_number?: string | null;
  receipt_number?: string | null;
  receipt_status?: string | null;
  submitted_at?: string | null;
  amount: number;
  status: string;
  verified_at?: string | null;
  verified_by_name?: string | null;
  rejected_at?: string | null;
  rejected_by_name?: string | null;
  rejection_reason?: string | null;
  created_at: string;
  raw_gateway_response?: Record<string, any> | null;
}

export interface OrderRefundItem {
  id: string;
  gateway_refund_id?: string | null;
  amount: number;
  reason: string;
  status: string;
  created_at: string;
}

export interface OrderRecord {
  id: string;
  order_number: string;
  user_id?: string | null;
  user_email?: string | null;
  customer_name: string;
  customer_phone?: string | null;
  order_status: string;
  subtotal_amount: number;
  discount_amount: number;
  payable_amount: number;
  currency: string;
  combo_id?: string | null;
  combo_title?: string | null;
  utm_source?: string | null;
  utm_campaign?: string | null;
  gateway: string;
  gateway_key?: string | null;
  payment_status: string;
  transaction_id?: string | null;
  sender_phone?: string | null;
  invoice_number?: string | null;
  invoice_id?: string | null;
  entitlements_count?: number;
  coupon_usage?: {
    coupon_code: string;
    discount_applied: number;
  } | null;
  items_count: number;
  items: OrderLineItem[];
  payments?: OrderPaymentItem[];
  refunds?: OrderRefundItem[];
  completed_at?: string | null;
  created_at: string;
  created_at_iso?: string;
}

export interface CommerceCounts {
  total_orders?: number;
  filtered_orders?: number;
  completed_orders?: number;
  pending_orders?: number;
  processing_orders?: number;
  refunded_orders?: number;
  cancelled_orders?: number;
  failed_orders?: number;
  total_revenue?: number;
  pending_amount?: number;
  active_coupons_count?: number;
  payments_pending_count?: number;
  invoices_count?: number;
  refunds_count?: number;
  reservations_active_count?: number;
  order_items_count?: number;
  coupon_usages_count?: number;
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
  return `৳${num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function getOrderStatusStyle(status: string): { label: string; cls: string } {
  const s = (status || "").toUpperCase();
  switch (s) {
    case "COMPLETED":
      return { label: "সম্পন্ন (COMPLETED)", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" };
    case "PENDING":
      return { label: "পেন্ডিং (PENDING)", cls: "bg-amber-100 text-amber-800 border-amber-300" };
    case "PROCESSING":
      return { label: "প্রক্রিয়াধীন (PROCESSING)", cls: "bg-sky-100 text-sky-800 border-sky-300" };
    case "REFUNDED":
      return { label: "রিফান্ডকৃত (REFUNDED)", cls: "bg-purple-100 text-purple-800 border-purple-300" };
    case "FAILED":
      return { label: "ব্যর্থ (FAILED)", cls: "bg-rose-100 text-rose-800 border-rose-300" };
    case "REJECTED":
      return { label: "প্রত্যাখ্যাত (REJECTED)", cls: "bg-rose-100 text-rose-800 border-rose-300" };
    case "CANCELLED":
      return { label: "বাতিল (CANCELLED)", cls: "bg-slate-200 text-slate-700 border-slate-300" };
    default:
      return { label: s || "UNKNOWN", cls: "bg-slate-100 text-slate-700 border-slate-200" };
  }
}

export function getGatewayStyle(gateway?: string | null): { label: string; cls: string } {
  const gw = (gateway || "bkash").toLowerCase();
  if (gw === "merchant_bkash") {
    return { label: "BKASH MERCHANT", cls: "bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300" };
  }
  if (gw === "manual_bkash") {
    return { label: "PERSONAL BKASH", cls: "bg-pink-100 text-pink-800 border-pink-200" };
  }
  if (gw === "merchant_nagad") {
    return { label: "NAGAD MERCHANT", cls: "bg-amber-100 text-amber-900 border-amber-300" };
  }
  if (gw === "manual_nagad") {
    return { label: "PERSONAL NAGAD", cls: "bg-orange-100 text-orange-800 border-orange-200" };
  }
  if (gw.includes("bkash")) {
    return { label: gw.replace("_", " ").toUpperCase(), cls: "bg-pink-100 text-pink-800 border-pink-200" };
  }
  if (gw.includes("nagad")) {
    return { label: gw.replace("_", " ").toUpperCase(), cls: "bg-orange-100 text-orange-800 border-orange-200" };
  }
  if (gw.includes("promo")) {
    return { label: "PROMO FREE", cls: "bg-teal-100 text-teal-800 border-teal-200" };
  }
  if (gw.includes("admin")) {
    return { label: "MANUAL ADMIN", cls: "bg-indigo-100 text-indigo-800 border-indigo-200" };
  }
  return { label: gw.replace("_", " ").toUpperCase(), cls: "bg-slate-100 text-slate-700 border-slate-200" };
}

export function getPaymentStatusStyle(status: string): { label: string; cls: string } {
  const s = (status || "").toUpperCase();
  switch (s) {
    case "SUCCESS":
      return { label: "সফল (SUCCESS)", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" };
    case "INITIATED":
      return { label: "শুরুকৃত (INITIATED)", cls: "bg-sky-100 text-sky-800 border-sky-300" };
    case "PENDING":
      return { label: "পেন্ডিং (PENDING)", cls: "bg-amber-100 text-amber-800 border-amber-300" };
    case "SUBMITTED":
      return { label: "জমা হয়েছে (SUBMITTED)", cls: "bg-amber-100 text-amber-800 border-amber-300" };
    case "PROCESSING":
      return { label: "প্রক্রিয়াধীন (PROCESSING)", cls: "bg-sky-100 text-sky-800 border-sky-300" };
    case "FAILED":
      return { label: "ব্যর্থ (FAILED)", cls: "bg-rose-100 text-rose-800 border-rose-300" };
    case "REJECTED":
      return { label: "প্রত্যাখ্যাত (REJECTED)", cls: "bg-rose-100 text-rose-800 border-rose-300" };
    case "CANCELLED":
      return { label: "বাতিল (CANCELLED)", cls: "bg-slate-200 text-slate-700 border-slate-300" };
    case "REFUNDED":
      return { label: "রিফান্ডকৃত (REFUNDED)", cls: "bg-purple-100 text-purple-800 border-purple-300" };
    default:
      return { label: s || "UNKNOWN", cls: "bg-slate-100 text-slate-700 border-slate-200" };
  }
}

export function getRefundStatusStyle(status: string): { label: string; cls: string } {
  const s = (status || "").toUpperCase();
  switch (s) {
    case "COMPLETED":
      return { label: "সম্পন্ন (COMPLETED)", cls: "bg-purple-100 text-purple-800 border-purple-300" };
    case "PENDING":
      return { label: "পেন্ডিং (PENDING)", cls: "bg-amber-100 text-amber-800 border-amber-300" };
    case "REJECTED":
    case "FAILED":
      return { label: "বাতিল (REJECTED)", cls: "bg-rose-100 text-rose-800 border-rose-300" };
    default:
      return { label: s || "UNKNOWN", cls: "bg-slate-100 text-slate-700 border-slate-200" };
  }
}

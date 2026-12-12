"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Receipt,
  ShoppingBag,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  BookOpen,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  Sparkles,
  CreditCard,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api-client";
import { formatBDT, toBengaliNumerals } from "@/lib/utils";
import { useLanguage } from "@/lib/language-context";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";
import InvoicePreviewModal from "@/components/dashboard/orders/InvoicePreviewModal";

interface OrderItem {
  id: string;
  ebook_id: string;
  title: string;
  cover_image_url?: string;
  unit_price: string;
  final_price: string;
}

interface OrderPayment {
  gateway: string;
  transaction_id: string;
  status: string;
  sender_phone?: string;
  method_name?: string;
}

interface Order {
  id: string;
  order_number: string;
  order_status: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED" | "CANCELLED" | "REJECTED" | "REFUNDED";
  subtotal_amount: string;
  discount_amount: string;
  payable_amount: string;
  currency: string;
  completed_at: string | null;
  created_at: string;
  items_count: number;
  items: OrderItem[];
  payment?: OrderPayment | null;
  invoice_number?: string | null;
  receipt_status?: string | null;
}

export default function OrdersPage() {
  const { language, t } = useLanguage();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewOrderId, setPreviewOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | "COMPLETED" | "PENDING">("ALL");

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    setLoading(true);
    setError(null);
    try {
      const res: any = await apiClient.get("/orders");
      if (res.success && res.data) {
        setOrders(res.data);
      }
    } catch (err: any) {
      setError(err.message || t("orders_empty_desc"));
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: Order["order_status"]) => {
    switch (status) {
      case "COMPLETED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{t("orders_status_completed")}</span>
          </span>
        );
      case "PENDING":
      case "PROCESSING":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
            <Clock className="h-3.5 w-3.5" />
            <span>{t("orders_status_pending")}</span>
          </span>
        );
      case "REFUNDED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
            <Receipt className="h-3.5 w-3.5" />
            <span>{language === "en" ? "Refunded" : "রিফান্ডকৃত"}</span>
          </span>
        );
      case "CANCELLED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
            <AlertCircle className="h-3.5 w-3.5" />
            <span>{language === "en" ? "Cancelled" : "বাতিল"}</span>
          </span>
        );
      case "REJECTED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
            <AlertCircle className="h-3.5 w-3.5" />
            <span>{language === "en" ? "Rejected" : "প্রত্যাখ্যাত"}</span>
          </span>
        );
      case "FAILED":
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
            <AlertCircle className="h-3.5 w-3.5" />
            <span>{language === "en" ? "Failed" : "ব্যর্থ"}</span>
          </span>
        );
    }
  };

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(language === "en" ? "en-US" : "bn-BD", {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (filter === "ALL") return true;
    if (filter === "COMPLETED") return o.order_status === "COMPLETED";
    if (filter === "PENDING") return o.order_status === "PENDING" || o.order_status === "PROCESSING";
    return true;
  });

  const totalSpent = orders
    .filter((o) => o.order_status === "COMPLETED")
    .reduce((sum, o) => sum + parseFloat(o.payable_amount || "0"), 0);

  const completedCount = orders.filter((o) => o.order_status === "COMPLETED").length;

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-[#0B836C] border border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center shadow-sm">
            <Receipt className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {t("orders_title")}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {t("orders_subtitle")}
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <Button asChild variant="outline" className="text-xs font-semibold">
            <Link href="/library">
              <BookOpen className="h-3.5 w-3.5 mr-1.5 text-[#0B836C]" />
              <span>{t("nav_my_library")}</span>
            </Link>
          </Button>
          <Button asChild className="bg-[#0B836C] hover:bg-[#075E59] text-white text-xs font-semibold">
            <Link href="/ebooks">
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              <span>{t("nav_ebook_store")}</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Metrics Summary Strip */}
      {!loading && !error && orders.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">{language === "en" ? "Total Orders" : "সর্বমোট অর্ডার"}</p>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {language === "en" ? `${orders.length} orders` : `${toBengaliNumerals(orders.length)}টি`}
              </h3>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">{language === "en" ? "Completed Orders" : "সফল ক্রয় সম্পন্ন"}</p>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {language === "en" ? `${completedCount} orders` : `${toBengaliNumerals(completedCount)}টি`}
              </h3>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">{language === "en" ? "Total Amount Spent" : "মোট পরিশোধিত মূল্য"}</p>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {formatBDT(totalSpent)}
              </h3>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      {!loading && !error && orders.length > 0 && (
        <div className="flex gap-2 pb-2 border-b border-slate-100 dark:border-slate-800 text-xs">
          <button
            onClick={() => setFilter("ALL")}
            className={`px-3.5 py-1.5 rounded-lg font-semibold transition ${
              filter === "ALL"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {t("orders_filter_all")} ({language === "en" ? orders.length : toBengaliNumerals(orders.length)})
          </button>
          <button
            onClick={() => setFilter("COMPLETED")}
            className={`px-3.5 py-1.5 rounded-lg font-semibold transition ${
              filter === "COMPLETED"
                ? "bg-emerald-600 text-white"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {t("orders_filter_completed")} ({language === "en" ? completedCount : toBengaliNumerals(completedCount)})
          </button>
          <button
            onClick={() => setFilter("PENDING")}
            className={`px-3.5 py-1.5 rounded-lg font-semibold transition ${
              filter === "PENDING"
                ? "bg-amber-600 text-white"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {t("orders_filter_pending")}
          </button>
        </div>
      )}

      {/* Content Area */}
      {loading ? (
        <div className="py-24 text-center text-slate-400 text-sm">
          {language === "en" ? "Loading your order history..." : "আপনার অর্ডার হিস্ট্রি লোড হচ্ছে..."}
        </div>
      ) : error ? (
        <div className="p-8 text-center border border-rose-100 dark:border-rose-950 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 text-rose-700 dark:text-rose-400">
          <AlertCircle className="h-8 w-8 mx-auto mb-2 text-rose-500" />
          <p className="text-sm font-semibold">{error}</p>
          <Button asChild variant="outline" className="mt-4 text-xs">
            <Link href="/login?redirect=/orders">{language === "en" ? "Go to Login" : "লগইন পেজে যান"}</Link>
          </Button>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="p-16 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-3xl bg-white/40 dark:bg-slate-900/40">
          <Receipt className="h-14 w-14 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">
            {filter === "ALL"
              ? language === "en"
                ? "You have no order history yet"
                : "আপনার কোনো অর্ডারের ইতিহাস নেই"
              : language === "en"
              ? "No orders match this filter"
              : "এই ফিল্টারে কোনো অর্ডার পাওয়া যায়নি"}
          </h3>
          <p className="text-xs text-slate-500 mt-1 mb-6 max-w-sm mx-auto">
            {language === "en"
              ? "Browse the Porasuna.com digital marketplace and add your favorite e-books directly to your library."
              : "পড়াশুনা ডিজিটাল মার্কেটপ্লেস থেকে আপনার পছন্দের বইগুলো সংগ্রহ করুন এবং সরাসরি আপনার লাইব্রেরিতে যুক্ত করুন।"}
          </p>
          <Button asChild className="bg-[#0B836C] hover:bg-[#075E59] text-white font-semibold text-xs px-6 py-2.5">
            <Link href="/ebooks">{language === "en" ? "Browse E-Book Catalog" : "ই-বুক ক্যাটালগ দেখুন"}</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => (
            <div
              key={order.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm hover:shadow-md transition"
            >
              {/* Order Header */}
              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                      {order.order_number}
                    </span>
                    {getStatusBadge(order.order_status)}
                  </div>
                  <p className="text-slate-500 text-[11px]">
                    {language === "en" ? "Order Date:" : "অর্ডারের তারিখ:"} {formatDate(order.created_at)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {/* View Official Receipt & Invoice Modal only when an invoice/receipt slip exists */}
                  {(order.invoice_number || order.receipt_status) && (
                    <button
                      type="button"
                      onClick={() => setPreviewOrderId(order.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-semibold text-xs transition cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#0B836C]" />
                      <span>
                        {language === "en"
                          ? order.receipt_status === "PENDING_VERIFICATION"
                            ? "View Slip"
                            : "View Receipt"
                          : order.receipt_status === "PENDING_VERIFICATION"
                            ? "স্লিপ দেখুন"
                            : "রশিদ দেখুন"}
                      </span>
                      <ExternalLink className="h-3 w-3 text-slate-400" />
                    </button>
                  )}

                  {/* Retry link for unfinished online gateway orders */}
                  {(order.order_status === "FAILED" || order.order_status === "CANCELLED") && (
                    <Button asChild size="sm" variant="outline" className="border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold">
                      <Link href="/cart">
                        <span>{language === "en" ? "Retry Payment" : "পুনরায় পেমেন্ট করুন"}</span>
                        <ArrowRight className="h-3.5 w-3.5 ml-1" />
                      </Link>
                    </Button>
                  )}

                  {/* If Completed, Link to Library */}
                  {order.order_status === "COMPLETED" && (
                    <Button asChild size="sm" className="bg-[#0B836C] hover:bg-[#075E59] text-white text-xs font-semibold">
                      <Link href="/library">
                        <span>{language === "en" ? "Read Books" : "বইগুলো পড়ুন"}</span>
                        <ArrowRight className="h-3.5 w-3.5 ml-1" />
                      </Link>
                    </Button>
                  )}
                </div>
              </div>

              {/* Order Items List */}
              <div className="p-4 sm:p-5 divide-y divide-slate-100 dark:divide-slate-800/60">
                {order.items.map((item) => (
                  <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-9 rounded-md bg-slate-100 dark:bg-slate-800 overflow-hidden flex-shrink-0 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                        <SafeCoverImage
                          src={item.cover_image_url}
                          alt={item.title}
                          className="h-full w-full object-cover"
                          iconClassName="h-4 w-4 text-slate-400"
                          fallbackClassName="h-full w-full flex items-center justify-center bg-slate-100"
                        />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 line-clamp-1">
                          {item.title}
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {language === "en" ? "Digital E-Book License" : "ডিজিটাল ই-বুক লাইসেন্স"}
                        </p>
                      </div>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {formatBDT(item.final_price)}
                      </span>
                      {parseFloat(item.final_price) < parseFloat(item.unit_price) && (
                        <p className="text-[10px] text-slate-400 line-through">
                          {formatBDT(item.unit_price)}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Payment Details, Receiving Account Snapshot & Receipt Info */}
              {order.payment && (
                <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 text-[11px] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      {language === "en" ? "Payment:" : "পেমেন্ট:"} {order.payment.method_name || order.payment.gateway.toUpperCase()}
                    </span>
                    {(order.payment as any).account_type && (
                      <span className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-[10px]">
                        {(order.payment as any).account_type === "merchant"
                          ? language === "en" ? "Merchant" : "মার্চেন্ট"
                          : (order.payment as any).account_type === "personal"
                            ? language === "en" ? "Personal" : "পার্সোনাল"
                            : (order.payment as any).account_type}
                      </span>
                    )}
                    {(order.payment as any).receiving_account_number && (
                      <span className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded font-mono text-[#075E59] dark:text-emerald-300">
                        {language === "en" ? "To:" : "প্রাপক:"} {(order.payment as any).receiving_account_number}
                      </span>
                    )}
                    {order.payment.transaction_id && (
                      <span className="bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-2 py-0.5 rounded font-mono text-slate-700 dark:text-slate-200">
                        TrxID: {order.payment.transaction_id}
                      </span>
                    )}
                    {order.payment.sender_phone && (
                      <span className="text-slate-500">
                        ({language === "en" ? "Sender:" : "প্রেরক:"} {order.payment.sender_phone})
                      </span>
                    )}
                    {order.invoice_number && (
                      <span className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded font-mono text-blue-700 dark:text-blue-300">
                        {order.invoice_number}
                      </span>
                    )}
                  </div>

                  {order.order_status === "PENDING" && (
                    <span className="text-amber-600 dark:text-amber-400 font-medium">
                      {["manual_bkash", "merchant_bkash", "manual_nagad", "merchant_nagad", "manual_admin"].includes((order.payment.gateway || "").toLowerCase())
                        ? language === "en"
                          ? "⏳ Admin verification pending — books unlock once approved"
                          : "⏳ অ্যাডমিন অনুমোদন দিলে বইটি লাইব্রেরিতে উন্মুক্ত হবে"
                        : language === "en"
                        ? "⏳ Waiting for gateway payment confirmation"
                        : "⏳ গেটওয়ে পেমেন্ট নিশ্চিতকরণের অপেক্ষায় রয়েছে"}
                    </span>
                  )}
                </div>
              )}

              {/* Order Footer / Total Strip */}
              <div className="p-3 sm:px-5 bg-slate-50/40 dark:bg-slate-800/20 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <div className="text-slate-500 text-[11px]">
                  {parseFloat(order.discount_amount || "0") > 0 && (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium mr-2">
                      {language === "en" ? "Discount:" : "ডিসকাউন্ট:"} -{formatBDT(order.discount_amount)}
                    </span>
                  )}
                  <span>
                    {language === "en"
                      ? `Total items: ${order.items_count || order.items.length}`
                      : `মোট আইটেম: ${toBengaliNumerals(order.items_count || order.items.length)}টি`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500">
                    {order.order_status === "COMPLETED"
                      ? language === "en"
                        ? "Amount Paid:"
                        : "পরিশোধিত মূল্য:"
                      : language === "en"
                      ? "Total Payable:"
                      : "মোট প্রদেয় মূল্য:"}
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {formatBDT(order.payable_amount)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <InvoicePreviewModal
        orderIdOrNumber={previewOrderId}
        onClose={() => setPreviewOrderId(null)}
      />
    </div>
  );
}

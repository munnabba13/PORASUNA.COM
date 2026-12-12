"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  X,
  Receipt,
  CheckCircle2,
  Clock,
  RotateCcw,
  Ban,
  Check,
  CreditCard,
  BookOpen,
  Tag,
  Megaphone,
  ShieldCheck,
  Printer,
  Copy,
  Layers,
  Code2,
  Plus,
} from "lucide-react";
import {
  OrderRecord,
  formatBDTAmount,
  getOrderStatusStyle,
  getGatewayStyle,
  getPaymentStatusStyle,
  getRefundStatusStyle,
} from "./types";

interface OrderDetailDrawerProps {
  order: OrderRecord | null;
  actionLoading: string | null;
  onClose: () => void;
  onApprove: (orderId: string, orderNumber: string) => void;
  onCancel: (orderId: string, orderNumber: string) => void;
  onRefund: (orderId: string, orderNumber: string) => void;
  onGenerateInvoice: (orderId: string, orderNumber: string) => void;
  onOpenInvoice: (orderId: string) => void;
  onUpdateStatus: (orderId: string, newStatus: string) => void;
}

export default function OrderDetailDrawer({
  order,
  actionLoading,
  onClose,
  onApprove,
  onCancel,
  onRefund,
  onGenerateInvoice,
  onOpenInvoice,
  onUpdateStatus,
}: OrderDetailDrawerProps) {
  const [expandedJsonId, setExpandedJsonId] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  if (!order) return null;

  const statusBadge = getOrderStatusStyle(order.order_status);
  const gwBadge = getGatewayStyle(order.gateway_key || order.gateway);
  const isPending = order.order_status === "PENDING";
  const isCompleted = order.order_status === "COMPLETED";

  const copyVal = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="flex-1 hidden sm:block" onClick={onClose} />
      <div className="w-full sm:max-w-2xl bg-white h-full overflow-y-auto shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Receipt className="w-5 h-5 text-[#0b836c] shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-slate-900 font-mono truncate">
                {order.order_number}
              </h2>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge.cls}`}>
                {statusBadge.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              তৈরি: {order.created_at}
              {order.completed_at ? ` • সম্পন্ন: ${order.completed_at}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5 flex-1 text-xs">
          {/* Financial Summary */}
          <div className="grid grid-cols-3 gap-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
            <div>
              <span className="text-[10px] text-slate-500 block font-semibold">মূল মূল্য (Subtotal)</span>
              <span className="text-sm sm:text-base font-bold font-mono text-slate-800">
                {formatBDTAmount(order.subtotal_amount)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block font-semibold">ছাড় (Discount)</span>
              <span className="text-sm sm:text-base font-bold font-mono text-purple-700">
                -{formatBDTAmount(order.discount_amount)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-500 block font-semibold">প্রদেয় (Payable)</span>
              <span className="text-base sm:text-lg font-black font-mono text-[#0b836c]">
                {formatBDTAmount(order.payable_amount)}
              </span>
            </div>
          </div>

          {/* Customer & Attribution */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-slate-400">গ্রাহক পরিচিতি</div>
              <p className="font-bold text-slate-900 text-sm">{order.customer_name}</p>
              {order.user_email && (
                <p className="text-slate-600 font-mono text-[11px] break-all">{order.user_email}</p>
              )}
              {order.customer_phone && (
                <p className="text-slate-700 font-mono font-semibold text-[11px]">📞 {order.customer_phone}</p>
              )}
              <div className="pt-1 flex items-center gap-1.5 text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span className="font-semibold text-slate-700">
                  লাইব্রেরি অধিকার: {order.entitlements_count ? `${order.entitlements_count}টি সক্রিয়` : isCompleted ? "সক্রিয়" : "নিষ্ক্রিয়"}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-slate-400">অ্যাট্রিবিউশন, কম্বো ও কুপন</div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${gwBadge.cls}`}>
                  {gwBadge.label}
                </span>
                {order.combo_title && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold inline-flex items-center gap-1">
                    <Layers className="w-3 h-3" />
                    {order.combo_title}
                  </span>
                )}
              </div>
              {order.coupon_usage && (
                <div className="flex items-center gap-1.5 text-[11px] text-purple-700 font-semibold">
                  <Tag className="w-3.5 h-3.5" />
                  <span>
                    কুপন: <code className="font-mono bg-purple-50 px-1.5 py-0.5 rounded">{order.coupon_usage.coupon_code}</code> (-৳{order.coupon_usage.discount_applied})
                  </span>
                </div>
              )}
              {(order.utm_source || order.utm_campaign) && (
                <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                  <Megaphone className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span className="truncate">
                    UTM: {order.utm_source || "-"} / {order.utm_campaign || "-"}
                  </span>
                </div>
              )}
              <div className="pt-1">
                <label className="text-[10px] text-slate-400 font-semibold mr-2">স্ট্যাটাস পরিবর্তন:</label>
                <select
                  value={order.order_status}
                  disabled={actionLoading === order.id}
                  onChange={(e) => onUpdateStatus(order.id, e.target.value)}
                  className="px-2 py-1 border border-slate-200 rounded-md text-[11px] font-semibold bg-white"
                >
                  <option value="PENDING">PENDING</option>
                  <option value="PROCESSING">PROCESSING</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="CANCELLED">CANCELLED</option>
                  <option value="FAILED">FAILED</option>
                  <option value="REFUNDED">REFUNDED</option>
                </select>
              </div>
            </div>
          </div>

          {/* Inline 1: Order Items */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-[#0b836c]" />
                অর্ডার আইটেমসমূহ ({order.items?.length || 0})
              </span>
              <Link href={`/dashboard/orders/order-items?search=${order.order_number}`} className="text-[11px] text-blue-600 hover:underline font-semibold">
                আইটেম পেজে দেখুন →
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {order.items?.length ? (
                order.items.map((item) => (
                  <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">{item.title}</p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        মূল: ৳{Number(item.unit_price).toFixed(2)}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-slate-900 shrink-0">
                      ৳{Number(item.final_price).toFixed(2)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="px-4 py-4 text-center text-slate-400">কোনো আইটেম যুক্ত নেই</div>
              )}
            </div>
          </div>

          {/* Inline 2: Payments & Raw Gateway JSON */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-pink-600" />
                পেমেন্ট ট্রানজ্যাকশনসমূহ ({order.payments?.length || 0})
              </span>
              <Link href={`/dashboard/orders/payments?search=${order.order_number}`} className="text-[11px] text-blue-600 hover:underline font-semibold">
                পেমেন্ট পেজে দেখুন →
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {order.payments && order.payments.length > 0 ? (
                order.payments.map((p) => {
                  const pst = getPaymentStatusStyle(p.status);
                  const gws = getGatewayStyle(p.gateway);
                  const showJson = expandedJsonId === p.id;
                  return (
                    <div key={p.id} className="p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${gws.cls}`}>
                            {gws.label}
                          </span>
                          {p.account_type && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-800">
                              {p.account_type === "merchant" ? "Merchant" : "Personal"}
                            </span>
                          )}
                          <span className="font-mono font-bold text-slate-800">{p.payment_id}</span>
                          {p.receipt_number && (
                            <span className="font-mono text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded">
                              {p.receipt_number}
                            </span>
                          )}
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${pst.cls}`}>
                            {pst.label}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-slate-900">{formatBDTAmount(p.amount)}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <div className="flex flex-wrap items-center gap-3">
                          {p.transaction_id && (
                            <button
                              type="button"
                              onClick={() => copyVal(p.transaction_id!)}
                              className="inline-flex items-center gap-1 font-mono bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded cursor-pointer"
                              title="TrxID কপি করুন"
                            >
                              <span>TrxID: {p.transaction_id}</span>
                              <Copy className="w-3 h-3" />
                              {copiedText === p.transaction_id && <span className="text-emerald-600">✓</span>}
                            </button>
                          )}
                          {p.sender_phone && <span className="font-mono">প্রেরক: {p.sender_phone}</span>}
                          {p.receiving_account_number && p.receiving_account_number !== "-" && (
                            <span className="font-mono bg-emerald-50 text-[#075E59] border border-emerald-200 px-2 py-0.5 rounded font-semibold">
                              রিসিভিং: {p.receiving_account_number}
                            </span>
                          )}
                        </div>
                        {p.raw_gateway_response && (
                          <button
                            type="button"
                            onClick={() => setExpandedJsonId(showJson ? null : p.id)}
                            className="inline-flex items-center gap-1 text-blue-600 hover:underline font-semibold cursor-pointer"
                          >
                            <Code2 className="w-3.5 h-3.5" />
                            <span>{showJson ? "JSON লুকান" : "গেটওয়ে রেসপন্স JSON"}</span>
                          </button>
                        )}
                      </div>
                      {showJson && (
                        <pre className="bg-slate-900 text-sky-300 p-3 rounded-lg text-[11px] font-mono overflow-x-auto max-h-52">
                          {JSON.stringify(p.raw_gateway_response, null, 2)}
                        </pre>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="px-4 py-4 text-center text-slate-400">কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি</div>
              )}
            </div>
          </div>

          {/* Inline 3: Invoice */}
          <div className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-[#0b836c]" />
                অফিশিয়াল ইনভয়েস
              </div>
              <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                {order.invoice_number ? `নম্বর: ${order.invoice_number}` : "এখনও ইনভয়েস তৈরি হয়নি"}
              </p>
            </div>
            {order.invoice_number ? (
              <button
                type="button"
                onClick={() => onOpenInvoice(order.id)}
                className="px-3.5 py-2 rounded-lg bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>ইনভয়েস দেখুন / প্রিন্ট</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={actionLoading === `inv_${order.id}`}
                onClick={() => onGenerateInvoice(order.id, order.order_number)}
                className="px-3.5 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ইনভয়েস জেনারেট করুন</span>
              </button>
            )}
          </div>

          {/* Inline 4: Refunds */}
          {order.refunds && order.refunds.length > 0 && (
            <div className="rounded-xl border border-purple-200 overflow-hidden">
              <div className="bg-purple-50 px-4 py-2.5 border-b border-purple-200 font-bold text-purple-900 flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4" />
                রিফান্ড ইতিহাস ({order.refunds.length})
              </div>
              <div className="divide-y divide-purple-100">
                {order.refunds.map((r) => {
                  const rst = getRefundStatusStyle(r.status);
                  return (
                    <div key={r.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-mono font-bold text-slate-800">{r.gateway_refund_id || "-"}</p>
                        <p className="text-[11px] text-slate-600">{r.reason}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono font-bold text-rose-600">{formatBDTAmount(r.amount)}</p>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${rst.cls}`}>
                          {rst.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="sticky bottom-0 bg-slate-50 border-t border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
          >
            বন্ধ করুন
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {isPending && (
              <>
                <button
                  type="button"
                  disabled={actionLoading === order.id}
                  onClick={() => onApprove(order.id, order.order_number)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>অনুমোদন ও বই আনলক</span>
                </button>
                <button
                  type="button"
                  disabled={actionLoading === order.id}
                  onClick={() => onCancel(order.id, order.order_number)}
                  className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>বাতিল করুন</span>
                </button>
              </>
            )}

            {isCompleted && (
              <button
                type="button"
                disabled={actionLoading === order.id}
                onClick={() => onRefund(order.id, order.order_number)}
                className="px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>রিফান্ড ও অ্যাক্সেস বাতিল</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

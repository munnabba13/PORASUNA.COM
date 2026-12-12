"use client";

import React, { useEffect, useState } from "react";
import { X, Printer, Receipt, CheckCircle2, AlertCircle, BookOpen } from "lucide-react";
import { apiClient } from "@/lib/api-client";

interface InvoiceDetail {
  invoice_number: string;
  order_number: string;
  order_id: string;
  order_status?: string;
  combo_title?: string | null;
  customer: {
    name: string;
    email?: string | null;
    phone?: string | null;
  };
  created_at: string;
  subtotal_amount: string;
  discount_amount: string;
  total_amount: string;
  currency: string;
  transaction_id?: string | null;
  sender_phone?: string | null;
  payment_gateway?: string | null;
  gateway_key?: string | null;
  receipt_number?: string | null;
  receipt_status?: string | null;
  payment_id?: string | null;
  payment_status?: string | null;
  payment_method?: string | null;
  account_type?: string | null;
  account_type_label?: string | null;
  receiving_account_number?: string | null;
  verified_at?: string | null;
  verified_by_name?: string | null;
  refunded_amount?: string | null;
  refunded_at?: string | null;
  refund_reference?: string | null;
  items: Array<{
    ebook_id: string;
    title: string;
    unit_price: string;
    final_price: string;
  }>;
}

interface InvoicePreviewModalProps {
  orderIdOrNumber: string | null;
  onClose: () => void;
}

export default function InvoicePreviewModal({ orderIdOrNumber, onClose }: InvoicePreviewModalProps) {
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderIdOrNumber) {
      setInvoice(null);
      setError(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    apiClient
      .get<InvoiceDetail>(`/orders/${encodeURIComponent(orderIdOrNumber)}/invoice`)
      .then((res) => {
        if (!active) return;
        if (res?.success && res.data) {
          setInvoice(res.data);
        } else {
          setError("ইনভয়েস লোড করা যায়নি।");
        }
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.message || "এই অর্ডারের ইনভয়েস পাওয়া যায়নি।");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderIdOrNumber]);

  if (!orderIdOrNumber) return null;

  const handlePrintInvoice = () => {
    if (!invoice) return;
    const w = window.open("", "_blank", "width=860,height=900");
    if (!w) {
      window.print();
      return;
    }
    const esc = (s: any) =>
      String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const rows = (invoice.items || [])
      .map(
        (it, i) =>
          `<tr>
            <td>${i + 1}</td>
            <td>${esc(it.title)}</td>
            <td style="text-align:right">৳${Number(it.unit_price || 0).toFixed(2)}</td>
            <td style="text-align:right">৳${Number(it.final_price || 0).toFixed(2)}</td>
          </tr>`
      )
      .join("");
    w.document.write(`<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<title>ইনভয়েস - ${esc(invoice.invoice_number)}</title>
<style>
  body { font-family: 'Segoe UI', system-ui, sans-serif; color: #0f172a; margin: 32px; max-width: 780px; margin-inline: auto; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0b836c; padding-bottom: 16px; }
  .brand h1 { margin: 0; color: #0b836c; font-size: 24px; }
  .brand p { margin: 4px 0 0; font-size: 12px; color: #475569; }
  .meta { text-align: right; font-size: 12px; line-height: 1.6; }
  .meta strong { font-size: 14px; color: #0f172a; }
  .cust { margin-top: 20px; padding: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 13px; line-height: 1.7; }
  table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; }
  .totals { margin-top: 20px; margin-left: auto; width: 280px; font-size: 13px; }
  .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
  .totals .grand { border-top: 2px solid #0f172a; margin-top: 6px; padding-top: 8px; font-size: 16px; font-weight: 800; color: #0b836c; }
  .footer { margin-top: 32px; padding-top: 12px; border-top: 1px dashed #cbd5e1; text-align: center; font-size: 11px; color: #64748b; }
  @media print { body { margin: 0; } }
</style>
</head>
<body>
  <div class="top">
    <div class="brand">
      <h1>পড়াশুনা.com</h1>
      <p>ডিজিটাল ই-বুক মার্কেটপ্লেস ও নিরাপদ রিডার প্ল্যাটফর্ম</p>
    </div>
    <div class="meta">
      <div><strong>ইনভয়েস: ${esc(invoice.invoice_number)}</strong></div>
      <div>অর্ডার নম্বর: ${esc(invoice.order_number)}</div>
      <div>তারিখ: ${esc(new Date(invoice.created_at).toLocaleString("bn-BD"))}</div>
    </div>
  </div>
  <div class="cust">
    <div><strong>গ্রাহক:</strong> ${esc(invoice.customer?.name || "Customer")}</div>
    <div><strong>যোগাযোগ:</strong> ${esc(invoice.customer?.email || invoice.customer?.phone || "-")}</div>
    <div><strong>পেমেন্ট মাধ্যম:</strong> ${esc(invoice.payment_gateway || "bKash")} ${invoice.account_type_label ? `(${esc(invoice.account_type_label)})` : ""}</div>
    ${invoice.receiving_account_number ? `<div><strong>প্রাপক (Receiving Number):</strong> <span style="font-family:monospace">${esc(invoice.receiving_account_number)}</span></div>` : ""}
    <div><strong>রশিদ অবস্থা:</strong> ${esc(invoice.receipt_status || "ISSUED")} ${invoice.transaction_id ? `| <strong>TrxID:</strong> <span style="font-family:monospace">${esc(invoice.transaction_id)}</span>` : ""}</div>
    ${invoice.sender_phone ? `<div><strong>প্রেরক নম্বর:</strong> <span style="font-family:monospace">${esc(invoice.sender_phone)}</span></div>` : ""}
    ${invoice.verified_at ? `<div><strong>ভেরিফাইড:</strong> ${esc(invoice.verified_at)}${invoice.verified_by_name ? ` (${esc(invoice.verified_by_name)})` : ""}</div>` : ""}
    ${invoice.refunded_amount && parseFloat(invoice.refunded_amount) > 0 ? `<div style="color:#b91c1c"><strong>রিফান্ডকৃত:</strong> ৳${esc(invoice.refunded_amount)} ${invoice.refund_reference ? `(${esc(invoice.refund_reference)})` : ""}</div>` : ""}
    ${invoice.combo_title ? `<div><strong>বান্ডেল / কম্বো:</strong> ${esc(invoice.combo_title)}</div>` : ""}
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:45px">ক্রম</th>
        <th>বইয়ের শিরোনাম</th>
        <th style="text-align:right;width:110px">একক মূল্য</th>
        <th style="text-align:right;width:120px">ছাড়কৃত মূল্য</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div><span>সাবটোটাল:</span><span>৳${Number(invoice.subtotal_amount || 0).toFixed(2)}</span></div>
    <div><span>মোট ছাড়:</span><span>-৳${Number(invoice.discount_amount || 0).toFixed(2)}</span></div>
    <div class="grand"><span>সর্বমোট পরিশোধিত:</span><span>৳${Number(invoice.total_amount || 0).toFixed(2)}</span></div>
  </div>
  <div class="footer">
    PORASUNA.COM অফিশিয়াল ডিজিটাল রিসিট — সিস্টেম কর্তৃক স্বয়ংক্রিয়ভাবে প্রস্তুতকৃত।
  </div>
</body>
</html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        <div className="sticky top-0 bg-white z-10 flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0b836c] flex items-center justify-center">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                অফিশিয়াল ট্যাক্স ইনভয়েস (Official Tax Invoice)
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">
                {invoice?.invoice_number || orderIdOrNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 text-xs">
          {loading && (
            <div className="py-12 text-center text-slate-400">ইনভয়েস তথ্য লোড হচ্ছে...</div>
          )}

          {error && !loading && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {invoice && !loading && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-gradient-to-r from-[#0b836c]/10 to-emerald-50 border border-emerald-200/70">
                <div>
                  <div className="flex items-center gap-1.5 text-[#0b836c] font-black text-base">
                    <BookOpen className="w-4 h-4" />
                    <span>পড়াশুনা.com</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">অর্ডার: <span className="font-mono font-bold">{invoice.order_number}</span></p>
                </div>
                <div className="sm:text-right">
                  {(() => {
                    const st = String(invoice.receipt_status || invoice.order_status || "INVOICED").toUpperCase();
                    const cls =
                      st === "ISSUED" || st === "COMPLETED"
                        ? "bg-emerald-100 text-emerald-800"
                        : st === "PENDING_VERIFICATION" || st === "PENDING"
                        ? "bg-amber-100 text-amber-800"
                        : st === "REFUNDED" || st === "PARTIALLY_REFUNDED"
                        ? "bg-purple-100 text-purple-800"
                        : "bg-rose-100 text-rose-800";
                    return (
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold text-[11px] ${cls}`}>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {st}
                      </span>
                    );
                  })()}
                  <p className="text-[11px] text-slate-500 mt-1 font-mono">
                    {new Date(invoice.created_at).toLocaleString("bn-BD")}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">গ্রাহক তথ্য</span>
                  <p className="font-bold text-slate-900 mt-0.5">{invoice.customer?.name || "Customer"}</p>
                  <p className="text-slate-600 font-mono text-[11px]">{invoice.customer?.email || "-"}</p>
                  {invoice.customer?.phone && (
                    <p className="text-slate-600 font-mono text-[11px]">{invoice.customer.phone}</p>
                  )}
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">পেমেন্ট বিবরণ</span>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <p className="font-bold text-slate-900">{invoice.payment_gateway || "bKash"}</p>
                    {invoice.account_type_label && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-800 font-bold text-[10px]">
                        {invoice.account_type_label}
                      </span>
                    )}
                    {invoice.receipt_status && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          invoice.receipt_status === "ISSUED"
                            ? "bg-emerald-100 text-emerald-800"
                            : invoice.receipt_status === "PENDING_VERIFICATION"
                              ? "bg-amber-100 text-amber-800"
                              : invoice.receipt_status === "REFUNDED" || invoice.receipt_status === "PARTIALLY_REFUNDED"
                                ? "bg-indigo-100 text-indigo-800"
                                : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {invoice.receipt_status}
                      </span>
                    )}
                  </div>
                  {invoice.receiving_account_number && (
                    <p className="text-[#075E59] font-mono font-bold text-[11px] mt-0.5">
                      প্রাপক নম্বর: {invoice.receiving_account_number}
                    </p>
                  )}
                  <p className="text-slate-600 font-mono text-[11px]">TrxID: {invoice.transaction_id || "-"}</p>
                  {invoice.sender_phone && (
                    <p className="text-slate-600 font-mono text-[11px]">প্রেরক: {invoice.sender_phone}</p>
                  )}
                  {invoice.verified_at && (
                    <p className="text-emerald-700 text-[10px] mt-0.5">
                      ভেরিফাইড: {invoice.verified_at}{invoice.verified_by_name ? ` (${invoice.verified_by_name})` : ""}
                    </p>
                  )}
                  {invoice.refunded_amount && parseFloat(invoice.refunded_amount) > 0 && (
                    <p className="text-rose-700 font-bold text-[10px] mt-0.5">
                      রিফান্ড: ৳{invoice.refunded_amount}{invoice.refund_reference ? ` (${invoice.refund_reference})` : ""}
                    </p>
                  )}
                  {invoice.combo_title && (
                    <p className="text-emerald-700 font-semibold text-[11px] mt-0.5">কম্বো: {invoice.combo_title}</p>
                  )}
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[460px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">বইয়ের নাম</th>
                      <th className="py-2.5 px-3 text-right">মূল্য</th>
                      <th className="py-2.5 px-3 text-right">বিক্রয়মূল্য</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(invoice.items || []).map((item, idx) => (
                      <tr key={item.ebook_id + idx}>
                        <td className="py-2.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{item.title}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-500">
                          ৳{Number(item.unit_price || 0).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                          ৳{Number(item.final_price || 0).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  </table>
                </div>
              </div>

              <div className="flex flex-col items-end space-y-1.5 pt-2 border-t border-slate-200">
                <div className="flex justify-between w-full sm:w-64 text-slate-600">
                  <span>সাবটোটাল:</span>
                  <span className="font-mono font-semibold">৳{Number(invoice.subtotal_amount || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between w-full sm:w-64 text-emerald-700">
                  <span>মোট ডিসকাউন্ট:</span>
                  <span className="font-mono font-semibold">-৳{Number(invoice.discount_amount || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between w-full sm:w-64 pt-2 border-t border-slate-200 text-sm font-black text-slate-900">
                  <span>সর্বমোট পরিশোধিত:</span>
                  <span className="font-mono text-[#0b836c]">৳{Number(invoice.total_amount || 0).toFixed(2)}</span>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="sticky bottom-0 bg-slate-50 border-t border-slate-200 px-5 py-3.5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
          >
            বন্ধ করুন
          </button>
          {invoice && (
            <button
              type="button"
              onClick={handlePrintInvoice}
              className="px-4 py-2 rounded-lg bg-[#0b836c] hover:bg-[#096b58] text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>প্রিন্ট / PDF সেভ করুন</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import OrderDetailDrawer from "@/components/dashboard/orders/OrderDetailDrawer";
import { OrderRecord } from "@/components/dashboard/orders/types";
import { formatBDT } from "@/lib/utils";

interface FinanceOrderAuditDrawerProps {
  orderNumberOrId: string | null;
  onClose: () => void;
  onOpenInvoice: (orderIdOrNumber: string) => void;
  onNotify: (message: string, type?: "info" | "error") => void;
  onUpdated: () => Promise<void> | void;
}

export function FinanceOrderAuditDrawer({
  orderNumberOrId,
  onClose,
  onOpenInvoice,
  onNotify,
  onUpdated,
}: FinanceOrderAuditDrawerProps) {
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [confirmMode, setConfirmMode] = useState<"approve" | "cancel" | "refund" | null>(null);
  const [refundReason, setRefundReason] = useState("ফাইন্যান্স অডিট ড্রয়ার থেকে রিফান্ড");
  const [refundAmount, setRefundAmount] = useState("");

  const fetchOrder = useCallback(async (target: string) => {
    setLoading(true);
    setFetchError(null);
    try {
      const res: any = await apiClient.get(`/admin/orders?search=${encodeURIComponent(target)}&page_size=20`);
      const list: OrderRecord[] = res?.data?.orders || [];
      const exact =
        list.find((o) => o.order_number === target || o.id === target) || list[0] || null;
      if (exact) {
        setOrder(exact);
        setRefundAmount(String(exact.payable_amount || ""));
      } else {
        setFetchError("অর্ডারের বিস্তারিত তথ্য পাওয়া যায়নি।");
      }
    } catch (err: any) {
      setFetchError(err?.message || "অর্ডার লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!orderNumberOrId) {
      setOrder(null);
      setFetchError(null);
      setConfirmMode(null);
      return;
    }
    fetchOrder(orderNumberOrId);
  }, [orderNumberOrId, fetchOrder]);

  if (!orderNumberOrId) return null;

  const refreshAll = async () => {
    await fetchOrder(orderNumberOrId);
    await onUpdated();
  };

  const handleConfirmAction = async () => {
    if (!order || !confirmMode) return;
    setActionLoading(order.id);
    try {
      if (confirmMode === "approve") {
        const res: any = await apiClient.post(`/admin/orders/${order.id}/approve`, {});
        onNotify(res?.data?.message || `অর্ডার ${order.order_number} অনুমোদিত হয়েছে।`);
      } else if (confirmMode === "cancel") {
        const res: any = await apiClient.post(`/admin/orders/${order.id}/cancel`, {});
        onNotify(res?.data?.message || `অর্ডার ${order.order_number} বাতিল করা হয়েছে।`);
      } else if (confirmMode === "refund") {
        const parsedAmt = parseFloat(refundAmount);
        const body: Record<string, any> = { reason: refundReason.trim() || "ফাইন্যান্স রিফান্ড" };
        if (Number.isFinite(parsedAmt) && parsedAmt > 0) {
          body.amount = parsedAmt;
        }
        const res: any = await apiClient.post(`/admin/orders/${order.id}/refund`, body);
        onNotify(res?.data?.message || `অর্ডার ${order.order_number}-এ রিফান্ড সম্পন্ন হয়েছে।`);
      }
      setConfirmMode(null);
      await refreshAll();
    } catch (err: any) {
      onNotify(err?.message || "অর্ডার অপারেশন ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateStatus = async (orderId: string, newStatus: string) => {
    setActionLoading(orderId);
    try {
      const res: any = await apiClient.patch(`/admin/orders/${orderId}`, { order_status: newStatus });
      onNotify(res?.data?.message || "অর্ডার স্ট্যাটাস আপডেট হয়েছে।");
      await refreshAll();
    } catch (err: any) {
      onNotify(err?.message || "স্ট্যাটাস আপডেট ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleGenerateInvoice = async (orderId: string, orderNumber: string) => {
    setActionLoading(`inv_${orderId}`);
    try {
      await apiClient.post("/admin/invoices", { order_id: orderId });
      onNotify(`অর্ডার ${orderNumber}-এর ট্যাক্স ইনভয়েস তৈরি হয়েছে।`);
      await refreshAll();
    } catch (err: any) {
      onNotify(err?.message || "ইনভয়েস তৈরিতে ত্রুটি হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  if (loading && !order) {
    return (
      <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/55">
        <div className="flex-1 hidden sm:block" onClick={onClose} />
        <div className="w-full sm:max-w-2xl bg-white h-full flex flex-col items-center justify-center p-6 gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
          <p className="text-xs font-semibold text-slate-600">অর্ডার ও পেমেন্ট অডিট তথ্য লোড হচ্ছে...</p>
        </div>
      </div>
    );
  }

  if (fetchError && !order) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 max-w-md w-full space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-sm text-rose-700">অর্ডার পাওয়া যায়নি</h3>
            <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-slate-600">{fetchError}</p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold cursor-pointer"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <OrderDetailDrawer
        order={order}
        actionLoading={actionLoading}
        onClose={onClose}
        onApprove={() => setConfirmMode("approve")}
        onCancel={() => setConfirmMode("cancel")}
        onRefund={() => setConfirmMode("refund")}
        onGenerateInvoice={handleGenerateInvoice}
        onOpenInvoice={() => order && onOpenInvoice(order.order_number)}
        onUpdateStatus={handleUpdateStatus}
      />

      {confirmMode && order && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4 text-xs">
            <h3 className="font-black text-base text-slate-900">
              {confirmMode === "approve"
                ? "অর্ডার অনুমোদন নিশ্চিত করুন"
                : confirmMode === "cancel"
                ? "অর্ডার বাতিল নিশ্চিত করুন"
                : "অর্ডার রিফান্ড প্রক্রিয়া করুন"}
            </h3>
            <p className="text-slate-600">
              অর্ডার <strong className="font-mono">{order.order_number}</strong> • প্রদেয় মূল্য{" "}
              <strong>{formatBDT(order.payable_amount)}</strong>
            </p>

            {confirmMode === "refund" && (
              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700 block">রিফান্ডের পরিমাণ (BDT — আংশিক বা পূর্ণ)</span>
                  <input
                    type="number"
                    min={1}
                    max={order.payable_amount}
                    step="0.01"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 font-mono font-bold text-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700 block">রিফান্ডের কারণ</span>
                  <input
                    type="text"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-slate-800"
                  />
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmMode(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                onClick={handleConfirmAction}
                disabled={actionLoading === order.id}
                className={`px-4 py-2 rounded-xl text-white font-bold cursor-pointer disabled:opacity-50 ${
                  confirmMode === "approve"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : confirmMode === "cancel"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-purple-600 hover:bg-purple-700"
                }`}
              >
                {actionLoading === order.id ? "প্রক্রিয়াধীন..." : "নিশ্চিত করুন"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

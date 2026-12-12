"use client";

import React, { useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, AlertCircle, BookOpen, Receipt, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";

function PaymentCallbackContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const paymentID = searchParams.get("paymentID") || searchParams.get("payment_id");
  const status = searchParams.get("status") || "success";

  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [data, setData] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const hasExecutedRef = useRef(false);

  useEffect(() => {
    if (hasExecutedRef.current) return;
    hasExecutedRef.current = true;

    if (!paymentID) {
      setErrorMsg("পেমেন্ট ট্র্যাকিং আইডি পাওয়া যায়নি।");
      setLoading(false);
      return;
    }

    if (status !== "success" && status !== "Completed") {
      // Notify backend cleanly so PENDING payment transitions to FAILED and coupon lock releases
      apiClient
        .post("/checkout/bkash/callback", { paymentID, status })
        .catch(() => {})
        .finally(() => {
          setErrorMsg("পেমেন্ট প্রক্রিয়াটি বাতিল বা ব্যর্থ হয়েছে।");
          setLoading(false);
        });
      return;
    }

    executePayment();
  }, [paymentID, status]);

  const executePayment = async () => {
    try {
      const res: any = await apiClient.post("/checkout/bkash/callback", {
        paymentID,
        status: "success"
      });

      if (res.success && res.data) {
        setSuccess(true);
        setData(res.data);

        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("cartchange"));
          window.dispatchEvent(new Event("librarychange"));
        }

        // Client-side Meta Pixel Deduplication Handshake (Golden Invariant 1) — guarded per order
        if (typeof window !== "undefined" && res.data.order_id) {
          try {
            const pxKey = `porasuna_px_purchase_${res.data.order_id}`;
            if (!sessionStorage.getItem(pxKey) && (window as any).fbq) {
              (window as any).fbq(
                "track",
                "Purchase",
                {
                  value: parseFloat(res.data.payable_amount || 0),
                  currency: "BDT",
                  content_type: "product",
                },
                { eventID: res.data.order_id }
              );
              sessionStorage.setItem(pxKey, "1");
            }
          } catch {}
        }
      } else {
        setErrorMsg(res.error?.message || "পেমেন্ট নিশ্চিতকরণে সমস্যা হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "পেমেন্ট এক্সিকিউশন ব্যর্থ হয়েছে। অনুগ্রহ করে সাপোর্ট টিমের সাথে যোগাযোগ করুন।");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="h-12 w-12 text-[#E2136E] animate-spin mb-4" />
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">bKash পেমেন্ট যাচাই করা হচ্ছে...</h2>
        <p className="text-xs text-slate-500 mt-2 max-w-sm">
          অনুগ্রহ করে অপেক্ষা করুন। আপনার ট্রানজ্যাকশন ও বইয়ের লাইসেন্স আনলক করা হচ্ছে।
        </p>
      </div>
    );
  }

  if (!success) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="h-16 w-16 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center mb-4">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">পেমেন্ট সম্পন্ন করা যায়নি</h2>
        <p className="text-sm text-slate-500 mt-2 max-w-md">{errorMsg}</p>

        <div className="mt-6 flex gap-3">
          <Button variant="outline" asChild>
            <Link href="/cart">কার্টে ফিরে যান</Link>
          </Button>
          <Button className="bg-[#E2136E] hover:bg-[#C1105D] text-white" asChild>
            <Link href="/ebooks">অন্যান্য বই দেখুন</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-xl text-center">
        
        {/* Success Icon */}
        <div className="h-16 w-16 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="h-9 w-9" />
        </div>

        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">পেমেন্ট সফল হয়েছে!</h2>
        <p className="text-xs text-slate-500 mt-1">আপনার ই-বুকগুলো তাৎক্ষণিকভাবে মাই লাইব্রেরিতে আনলক করা হয়েছে।</p>

        {/* Order Details Card */}
        <div className="mt-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-left space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">অর্ডার নম্বর:</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">{data.order_number}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">bKash TrxID:</span>
            <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{data.transaction_id}</span>
          </div>
          {data.invoice_number && (
            <div className="flex justify-between">
              <span className="text-slate-500">ইনভয়েস নম্বর:</span>
              <span className="font-mono text-slate-700 dark:text-slate-300">{data.invoice_number}</span>
            </div>
          )}
          {data.payable_amount && (
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
              <span className="font-semibold text-slate-700 dark:text-slate-300">পরিশোধিত মূল্য:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{formatBDT(data.payable_amount)}</span>
            </div>
          )}
        </div>

        {/* Unlocked Books */}
        {data.books_unlocked && data.books_unlocked.length > 0 && (
          <div className="mt-5 text-left">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-blue-600" />
              <span>আনলককৃত বইসমূহ ({data.books_unlocked.length}টি):</span>
            </h4>
            <div className="space-y-1.5">
              {data.books_unlocked.map((b: any) => (
                <div key={b.id} className="p-2.5 rounded-lg bg-blue-50/50 dark:bg-blue-950/20 text-xs font-semibold text-slate-900 dark:text-white">
                  ✓ {b.title}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <Button asChild className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 flex items-center justify-center gap-2">
            <Link href="/library">
              <span>মাই লাইব্রেরিতে যান</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>

          {data.order_number && (
            <Button variant="outline" asChild className="flex-1 text-xs">
              <Link href={`/orders`}>
                <Receipt className="h-4 w-4 mr-1.5" />
                <span>অর্ডার হিস্ট্রি দেখুন</span>
              </Link>
            </Button>
          )}
        </div>

      </div>
    </div>
  );
}

export default function PaymentCallbackPage() {
  return (
    <Suspense fallback={
      <div className="min-h-[70vh] flex items-center justify-center">
        <Loader2 className="h-10 w-10 text-blue-600 animate-spin" />
      </div>
    }>
      <PaymentCallbackContent />
    </Suspense>
  );
}

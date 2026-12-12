'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { apiClient } from '@/lib/api-client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  CreditCard,
  ShieldCheck,
  Clock,
  BookOpen,
  CheckCircle,
  AlertCircle,
  Loader2,
  Lock,
} from 'lucide-react';

interface ParentPaymentData {
  order_number: string;
  course_title: string;
  student_name: string;
  student_phone: string;
  amount: number;
  shipping_amount: number;
  total_payable: number;
  expires_at_iso: string;
  status: string;
}

export default function AskParentPaymentPage() {
  const params = useParams();
  const token = params?.token as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ParentPaymentData | null>(null);
  const [paying, setPaying] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('পেমেন্ট রিকোয়েস্ট টোকেন পাওয়া যায়নি।');
      setLoading(false);
      return;
    }

    async function fetchParentPaymentRequest() {
      try {
        setLoading(true);
        setError(null);

        const json: any = await apiClient.get(`/pay/req/${encodeURIComponent(token)}`);
        if (!json?.success || !json?.data) {
          throw new Error(json?.error?.message || 'পেমেন্ট রিকোয়েস্টটি মেয়াদোত্তীর্ণ বা অবৈধ।');
        }
        setData(json.data);
      } catch (err: any) {
        setError(err?.message || 'পেমেন্ট তথ্য লোড করতে ব্যর্থ হয়েছে।');
      } finally {
        setLoading(false);
      }
    }

    fetchParentPaymentRequest();
  }, [token]);

  const isExpired = Boolean(
    data?.expires_at_iso && !Number.isNaN(Date.parse(data.expires_at_iso)) && Date.parse(data.expires_at_iso) <= Date.now()
  );
  const canPay = Boolean(data && data.status === 'PENDING' && !isExpired);

  const handleBkashPayment = async () => {
    if (paying || !canPay || !data) return;
    try {
      setPaying(true);
      setError(null);
      const idempotencyKey = `idemp_parent_${data.order_number}_${token}`;
      const json: any = await apiClient.post(
        '/orders/checkout/pay-bkash',
        {
          token,
          order_number: data.order_number,
        },
        { idempotencyKey }
      );

      if (!json?.success) {
        throw new Error(json?.error?.message || 'bKash পেমেন্ট শুরু করা যায়নি।');
      }
      if (json?.data?.bkash_redirect_url) {
        window.location.href = json.data.bkash_redirect_url;
        return;
      }
      if (json?.data?.order_status === 'COMPLETED' && json?.data?.transaction_id) {
        setPaymentSuccess(true);
        return;
      }
      throw new Error('সার্ভার থেকে সঠিক পেমেন্ট কনফার্মেশন পাওয়া যায়নি।');
    } catch (err: any) {
      setError(err?.message || 'পেমেন্ট প্রক্রিয়ায় সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-10 h-10 text-emerald-500 animate-spin mb-4" />
        <h2 className="text-xl font-bold text-white mb-2">পেমেন্ট রিকোয়েস্ট যাচাই করা হচ্ছে...</h2>
        <p className="text-slate-400 text-sm">অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <Card className="max-w-md w-full p-6 bg-slate-800 border-slate-700 text-center">
          <AlertCircle className="w-14 h-14 text-rose-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">পেমেন্ট লিঙ্ক অবৈধ বা মেয়াদোত্তীর্ণ</h2>
          <p className="text-slate-300 text-sm mb-6">
            {error || 'এই পেমেন্ট লিঙ্কের মেয়াদ শেষ হয়ে গেছে। অনুগ্রহ করে শিক্ষার্থীকে নতুন পেমেন্ট রিকোয়েস্ট পাঠাতে বলুন।'}
          </p>
          <Button
            onClick={() => (window.location.href = '/')}
            className="w-full bg-slate-700 hover:bg-slate-600 text-white"
          >
            হোমপেজে যান
          </Button>
        </Card>
      </div>
    );
  }

  if (paymentSuccess) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <Card className="max-w-md w-full p-6 bg-slate-800 border-slate-700 text-center">
          <CheckCircle className="w-16 h-16 text-emerald-400 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-white mb-2">পেমেন্ট সফল হয়েছে!</h2>
          <p className="text-slate-300 text-sm mb-6">
            ধন্যবাদ! আপনার সন্তান <span className="font-semibold text-white">{data.student_name}</span> সফলভাবে কোর্সে ভর্তি হয়েছে। তার অ্যাকাউন্ট সাথে সাথে সক্রিয় করা হয়েছে।
          </p>

          <div className="bg-slate-900/60 p-4 rounded-lg border border-slate-700 mb-6 text-left text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-400">অর্ডার নম্বর:</span>
              <span className="text-white font-mono">{data.order_number}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">পরিশোধিত অর্থ:</span>
              <span className="text-emerald-400 font-bold">৳{data.total_payable.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">পেমেন্ট মেথড:</span>
              <span className="text-white font-semibold">bKash S2S Verified</span>
            </div>
          </div>

          <Button
            onClick={() => (window.location.href = '/')}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
          >
            পড়াশুনা.com হোমে যান
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white py-12 px-4 sm:px-6 lg:px-8 flex flex-col justify-center">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/60 border border-emerald-800 text-emerald-400 text-xs font-medium mb-3">
            <Lock className="w-3.5 h-3.5" />
            নিরাপদ অভিভাবক পেমেন্ট গেটওয়ে (SSL/TLS 256-Bit)
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
            সন্তানের ইবুক ফি পরিশোধ
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            শিক্ষার্থী লগইন ছাড়াই সরাসরি বিকাশ দিয়ে সুরক্ষিতভাবে পেমেন্ট সম্পন্ন করুন।
          </p>
        </div>

        <Card className="bg-slate-900 border-slate-800 p-6 space-y-6 shadow-2xl">
          <div className="flex items-center gap-4 pb-4 border-b border-slate-800">
            <div className="w-12 h-12 rounded-xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base leading-tight">
                {data.course_title}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                শিক্ষার্থী: <span className="text-slate-200 font-medium">{data.student_name}</span> ({data.student_phone})
              </p>
            </div>
          </div>

          {/* Pricing summary */}
          <div className="space-y-3 text-sm">
            <div className="flex justify-between text-slate-400">
              <span>ইবুক ফি:</span>
              <span className="text-white font-mono">৳{data.amount.toFixed(2)}</span>
            </div>
            {data.shipping_amount > 0 && (
              <div className="flex justify-between text-slate-400">
                <span>মুদ্রিত বই ডেলিভারি ফি:</span>
                <span className="text-white font-mono">৳{data.shipping_amount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between items-center pt-3 border-t border-slate-800 text-base font-bold">
              <span className="text-white">মোট প্রদেয় অর্থ:</span>
              <span className="text-2xl font-black text-amber-400 font-mono">
                ৳{data.total_payable.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Expiration timer alert */}
          <div className="bg-amber-950/40 border border-amber-800/60 rounded-lg p-3 flex items-center gap-3 text-xs text-amber-300">
            <Clock className="w-4 h-4 flex-shrink-0 text-amber-400" />
            <span>এই লিঙ্কের মেয়াদ ২৪ ঘণ্টার জন্য সক্রিয়। দ্রুত পেমেন্ট সম্পন্ন করুন।</span>
          </div>

          {/* bKash Pay Button */}
          <Button
            onClick={handleBkashPayment}
            disabled={paying || !canPay}
            className="w-full h-14 bg-rose-600 hover:bg-rose-500 text-white font-bold text-lg rounded-xl shadow-lg shadow-rose-950/40 flex items-center justify-center gap-3 transition-all transform hover:-translate-y-0.5 disabled:opacity-50"
          >
            {paying ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                বিকাশ গেটওয়েতে সংযোগ হচ্ছে...
              </>
            ) : (
              <>
                <CreditCard className="w-6 h-6" />
                bKash দিয়ে সরাসরি পে করুন ৳{data.total_payable.toFixed(2)}
              </>
            )}
          </Button>

          <div className="flex items-center justify-center gap-2 text-xs text-slate-500 pt-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>অটো-রিফান্ড সুরক্ষা ও তাৎক্ষণিক ভর্তি নিশ্চায়ন</span>
          </div>
        </Card>
      </div>
    </div>
  );
}

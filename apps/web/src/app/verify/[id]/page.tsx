'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ShieldCheck,
  Award,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Calendar,
  Hash,
  Download,
  Share2,
} from 'lucide-react';

interface CertificateVerificationData {
  credential_id: string;
  course_title: string;
  student_name_masked: string;
  issue_date: string;
  status: 'VALID' | 'REVOKED' | 'EXPIRED';
  sha256_hash?: string;
  pdf_download_url?: string;
}

export default function CertificateVerificationPage() {
  const params = useParams();
  const credentialId = params?.id as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cert, setCert] = useState<CertificateVerificationData | null>(null);

  useEffect(() => {
    if (!credentialId) return;

    async function verifyCertificate() {
      try {
        setLoading(true);
        setError(null);

        const res = await fetch(`/api/v1/verify/${credentialId}`);
        if (!res.ok) {
          throw new Error('সনদপত্রটি খুঁজে পাওয়া যায়নি অথবা এটি অবৈধ।');
        }

        const json = await res.json();
        setCert(json.data);
      } catch (err: any) {
        setError(err.message || 'সনদপত্র যাচাইকরণ ব্যর্থ হয়েছে।');
      } finally {
        setLoading(false);
      }
    }

    verifyCertificate();
  }, [credentialId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-10 h-10 text-emerald-500 animate-spin mb-4" />
        <h2 className="text-xl font-bold text-white mb-2">সনদপত্র যাচাই করা হচ্ছে...</h2>
        <p className="text-slate-400 text-sm">ক্রিপ্টোগ্রাফিক হ্যাশ ও ডাটাবেজ রেকর্ড মেলানো হচ্ছে</p>
      </div>
    );
  }

  if (error || !cert) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <Card className="max-w-md w-full p-8 bg-slate-800 border-slate-700 text-center">
          <AlertTriangle className="w-14 h-14 text-rose-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-white mb-2">সনদপত্রটি অপ্রমাণিত</h2>
          <p className="text-slate-300 text-sm mb-6">
            আইডি: <span className="font-mono text-white">{credentialId}</span> এর কোনো বৈধ রেকর্ড পড়াশুনা.com সনদায়ন ইঞ্জিনে পাওয়া যায়নি।
          </p>
          <Button
            onClick={() => (window.location.href = '/')}
            className="w-full bg-slate-700 hover:bg-slate-600 text-white"
          >
            হোমে ফিরে যান
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white py-12 px-4 sm:px-6 lg:px-8 flex flex-col justify-center">
      <div className="max-w-xl w-full mx-auto space-y-8">
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-950/80 border border-emerald-600/50 text-emerald-400 text-xs font-semibold mb-3">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            পড়াশুনা.com ভেরিফাইড ডিজিটাল ক্রেডেনশিয়াল
          </div>
          <h1 className="text-3xl font-black text-white sm:text-4xl">
            সনদপত্র যাচাইকরণ পোর্টাল
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            অফিশিয়াল ডিজিটাল স্বাক্ষর ও এনক্রিপ্টেড রেকর্ড দ্বারা শতভাগ যাচাইকৃত।
          </p>
        </div>

        {/* Certificate Card */}
        <Card className="bg-slate-900 border-slate-800 p-8 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="flex items-start justify-between pb-6 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Award className="w-7 h-7" />
              </div>
              <div>
                <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  কোর্স সমাপ্তি সনদপত্র
                </span>
                <h3 className="font-bold text-white text-lg">
                  {cert.course_title}
                </h3>
              </div>
            </div>
            <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold px-3 py-1 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              {cert.status}
            </Badge>
          </div>

          <div className="py-6 space-y-4 text-sm">
            <div className="flex justify-between items-center py-2 border-b border-slate-800/60">
              <span className="text-slate-400">শিক্ষার্থীর নাম (PII সুরক্ষিত):</span>
              <span className="text-white font-bold text-base font-mono">
                {cert.student_name_masked}
              </span>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-slate-800/60">
              <span className="text-slate-400">ক্রেডেনশিয়াল আইডি:</span>
              <span className="text-emerald-400 font-mono font-bold">
                {cert.credential_id}
              </span>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-slate-800/60">
              <span className="text-slate-400">সনদ প্রদানের তারিখ:</span>
              <span className="text-slate-200 flex items-center gap-1.5 font-medium">
                <Calendar className="w-4 h-4 text-slate-400" />
                {cert.issue_date}
              </span>
            </div>

            {cert.sha256_hash && (
              <div className="pt-2">
                <span className="text-xs text-slate-400 block mb-1">ডিজিটাল SHA-256 ফিঙ্গারপ্রিন্ট:</span>
                <p className="text-[11px] font-mono text-slate-400 bg-slate-950 p-2.5 rounded-lg border border-slate-800 break-all select-all">
                  {cert.sha256_hash}
                </p>
              </div>
            )}
          </div>

          <div className="pt-4 flex gap-3">
            <Button
              onClick={() => window.open(`/api/v1/certificates/${cert.credential_id}/download`, '_blank')}
              className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              অফিশিয়াল ভেক্টর PDF ডাউনলোড
            </Button>
            <Button
              onClick={() => {
                if (navigator.clipboard) {
                  navigator.clipboard.writeText(window.location.href);
                  alert('ভেরিফিকেশন লিঙ্ক কপি করা হয়েছে!');
                }
              }}
              variant="outline"
              className="border-slate-700 text-slate-300 hover:bg-slate-800"
            >
              <Share2 className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

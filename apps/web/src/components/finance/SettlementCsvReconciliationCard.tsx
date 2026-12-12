"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, UploadCloud } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";

interface BatchSummary {
  id: string;
  batch_reference: string;
  gateway: string;
  statement_date: string;
  filename: string;
  total_rows: number;
  matched_count: number;
  discrepancy_count: number;
  total_gross_amount: string;
  total_fee_amount: string;
  total_net_amount: string;
  status: string;
}

interface BatchRowDetail {
  id: string;
  row_number: number;
  transaction_id: string;
  gross_amount: string;
  fee_amount: string;
  net_amount: string;
  match_status: string;
  discrepancy_notes: string;
  matched_payment_id: string | null;
  matched_order_number: string | null;
  resolved_at: string | null;
}

export function SettlementCsvReconciliationCard({
  onNotify,
}: {
  onNotify: (msg: string, type?: "error" | "info") => void;
}) {
  const [gateway, setGateway] = useState("manual_bkash");
  const [statementDate, setStatementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<{ batch: BatchSummary; rows: BatchRowDetail[] } | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const loadBatches = useCallback(async () => {
    try {
      const res: any = await apiClient.get("/admin/finance/reconciliation/batches?page_size=10", { cache: "no-store" });
      if (res?.success && res.data) {
        setBatches(res.data.items || []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      onNotify("দয়া করে একটি CSV স্টেটমেন্ট ফাইল নির্বাচন করুন।", "error");
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("gateway", gateway);
      formData.append("statement_date", statementDate);
      formData.append("fee_tolerance", "1.00");
      formData.append("file", file);

      const res: any = await apiClient.post("/admin/finance/reconciliation/import", formData);
      if (res?.success && res.data) {
        setSelectedBatch(res.data);
        setFile(null);
        onNotify(
          `স্টেটমেন্ট ${res.data.batch.batch_reference} প্রসেস হয়েছে: ${res.data.batch.matched_count}টি মিলিত, ${res.data.batch.discrepancy_count}টি অসঙ্গতি।`,
          "info"
        );
        await loadBatches();
      } else {
        onNotify(res?.error?.message || "CSV ইমপোর্ট ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      onNotify(err?.message || "CSV ইমপোর্ট ব্যর্থ হয়েছে।", "error");
    } finally {
      setUploading(false);
    }
  };

  const inspectBatch = async (batchId: string) => {
    try {
      const res: any = await apiClient.get(`/admin/finance/reconciliation/batches/${batchId}`, { cache: "no-store" });
      if (res?.success && res.data) {
        setSelectedBatch(res.data);
      }
    } catch (err: any) {
      onNotify(err?.message || "ব্যাচের তথ্য লোড করা যায়নি।", "error");
    }
  };

  const handleResolveRow = async (rowId: string) => {
    setResolvingId(rowId);
    try {
      const res: any = await apiClient.post(`/admin/finance/reconciliation/rows/${rowId}/resolve`, {
        notes: "অ্যাডমিন যাচাইকৃত",
      });
      if (res?.success && selectedBatch) {
        onNotify("অসঙ্গতি সমাধান হিসেবে চিহ্নিত হয়েছে।", "info");
        await inspectBatch(selectedBatch.batch.id);
        await loadBatches();
      }
    } catch (err: any) {
      onNotify(err?.message || "সমাধান আপডেট ব্যর্থ হয়েছে।", "error");
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div className="no-print rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-[#075E59]" />
          <h3 className="font-black text-sm text-slate-900">
            অটোমেটেড ব্যাংক / MFS সেটেলমেন্ট স্টেটমেন্ট রিকনসিলিয়েশন (CSV)
          </h3>
        </div>
        <span className="text-[11px] text-slate-500">
          সমর্থিত কলাম: transaction_id / trx_id, gross_amount / amount, fee_amount, net_amount
        </span>
      </div>

      <form onSubmit={handleImportSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end text-xs">
        <label className="block space-y-1">
          <span className="font-bold text-slate-700">গেটওয়ে চ্যানেল</span>
          <select
            value={gateway}
            onChange={(e) => setGateway(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
          >
            <option value="bkash">bKash Online Gateway</option>
            <option value="manual_bkash">Personal bKash</option>
            <option value="merchant_bkash">bKash Merchant</option>
            <option value="nagad">Nagad Online Gateway</option>
            <option value="manual_nagad">Personal Nagad</option>
            <option value="merchant_nagad">Nagad Merchant</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="font-bold text-slate-700">স্টেটমেন্টের তারিখ</span>
          <input
            type="date"
            value={statementDate}
            onChange={(e) => setStatementDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
            required
          />
        </label>

        <label className="block space-y-1">
          <span className="font-bold text-slate-700">সেটেলমেন্ট CSV ফাইল</span>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px]"
          />
        </label>

        <button
          type="submit"
          disabled={uploading || !file}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#075E59] hover:bg-[#054a46] text-white font-bold cursor-pointer disabled:opacity-50"
        >
          <UploadCloud className="w-4 h-4" />
          <span>{uploading ? "যাচাই চলছে..." : "ইমপোর্ট ও ম্যাচ করুন"}</span>
        </button>
      </form>

      {batches.length > 0 && (
        <div className="flex flex-wrap gap-2 text-xs">
          {batches.slice(0, 5).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => inspectBatch(b.id)}
              className={`px-3 py-1.5 rounded-xl border text-left cursor-pointer transition ${
                selectedBatch?.batch.id === b.id
                  ? "bg-white border-[#075E59] ring-2 ring-[#075E59]/20"
                  : "bg-white border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="font-mono font-bold text-slate-900">{b.batch_reference}</div>
              <div className="text-[10px] text-slate-500">
                {b.statement_date} • মিলিত: {b.matched_count} • অসঙ্গতি: {b.discrepancy_count}
              </div>
            </button>
          ))}
        </div>
      )}

      {selectedBatch && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-bold text-slate-800 flex items-center gap-2">
              {selectedBatch.batch.status === "RECONCILED" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              )}
              <span>
                ব্যাচ {selectedBatch.batch.batch_reference} — মোট গ্রস {formatBDT(selectedBatch.batch.total_gross_amount)}
              </span>
            </div>
            <span className="text-[11px] font-mono">
              মিলিত: {selectedBatch.batch.matched_count} / মোট সারি: {selectedBatch.batch.total_rows}
            </span>
          </div>

          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-2 px-3">TrxID</th>
                  <th className="py-2 px-3">অর্ডার / পেমেন্ট</th>
                  <th className="py-2 px-3 text-right">গ্রস</th>
                  <th className="py-2 px-3 text-right">ফি</th>
                  <th className="py-2 px-3">অবস্থা</th>
                  <th className="py-2 px-3">মন্তব্য</th>
                  <th className="py-2 px-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedBatch.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-3 font-mono font-bold">{r.transaction_id || "-"}</td>
                    <td className="py-2 px-3 font-mono">{r.matched_order_number || r.matched_payment_id || "-"}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatBDT(r.gross_amount)}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatBDT(r.fee_amount)}</td>
                    <td className="py-2 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          r.match_status === "MATCHED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {r.match_status}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-600">{r.discrepancy_notes || "-"}</td>
                    <td className="py-2 px-3 text-right">
                      {r.match_status !== "MATCHED" && !r.resolved_at && (
                        <button
                          type="button"
                          onClick={() => handleResolveRow(r.id)}
                          disabled={resolvingId === r.id}
                          className="px-2 py-0.5 rounded-lg bg-[#075E59] text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          সমাধান
                        </button>
                      )}
                      {r.resolved_at && <span className="text-emerald-700 font-bold">সমাধানকৃত</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

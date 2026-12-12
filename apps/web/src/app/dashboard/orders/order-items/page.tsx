"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  Search,
  BookOpen,
  ChevronRight,
  TrendingUp,
  Tag,
  ExternalLink,
  RefreshCw,
  Plus,
  Trash2,
  X,
  CheckCircle2,
  Check,
  Edit,
  FileSpreadsheet,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import CommerceNavTabs from "@/components/dashboard/orders/CommerceNavTabs";
import { getBackendOrigin, formatBDTAmount, getOrderStatusStyle } from "@/components/dashboard/orders/types";

export default function OrderItemsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [options, setOptions] = useState<{ orders: any[]; ebooks: any[] }>({ orders: [], ebooks: [] });
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [formState, setFormState] = useState({
    order_id: "",
    ebook_id: "",
    unit_price: "",
    final_price: "",
    recalculate_order: true,
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (statusFilter && statusFilter !== "ALL") q.set("status", statusFilter);

      const res: any = await apiClient.get(`/admin/order-items${q.toString() ? `?${q.toString()}` : ""}`);
      if (res?.success && res.data) {
        setItems(res.data);
      }
    } catch (err) {
      console.warn("Could not load /admin/order-items:", err);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, statusFilter]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const loadOptions = async () => {
    setOptionsLoading(true);
    try {
      const res: any = await apiClient.get("/admin/order-items/options");
      if (res?.success && res.data) {
        setOptions(res.data);
        const firstOrd = res.data.orders?.[0];
        const firstEb = res.data.ebooks?.[0];
        setFormState((prev) => ({
          ...prev,
          order_id: prev.order_id || firstOrd?.id || "",
          ebook_id: prev.ebook_id || firstEb?.id || "",
          unit_price: prev.unit_price || (firstEb ? String(firstEb.regular_price || "0") : ""),
          final_price: prev.final_price || (firstEb ? String(firstEb.price || firstEb.regular_price || "0") : ""),
        }));
      }
    } catch (err) {
      console.error("Failed to load options:", err);
    } finally {
      setOptionsLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingItem(null);
    setFormState({ order_id: "", ebook_id: "", unit_price: "", final_price: "", recalculate_order: true });
    setShowModal(true);
    loadOptions();
  };

  const openEditModal = (it: any) => {
    setEditingItem(it);
    setFormState({
      order_id: it.order_id,
      ebook_id: it.ebook_id,
      unit_price: String(it.unit_price),
      final_price: String(it.final_price),
      recalculate_order: true,
    });
    setShowModal(true);
  };

  const handleBookChange = (ebookId: string) => {
    const eb = options.ebooks.find((e) => e.id === ebookId);
    setFormState((prev) => ({
      ...prev,
      ebook_id: ebookId,
      unit_price: eb ? String(eb.regular_price) : prev.unit_price,
      final_price: eb ? String(eb.price ?? eb.regular_price) : prev.final_price,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading("save_item");
    try {
      const res: any = editingItem
        ? await apiClient.patch(`/admin/order-items/${editingItem.id}`, {
            unit_price: parseFloat(formState.unit_price),
            final_price: parseFloat(formState.final_price),
            recalculate_order: formState.recalculate_order,
          })
        : await apiClient.post("/admin/order-items", {
            order_id: formState.order_id,
            ebook_id: formState.ebook_id,
            unit_price: formState.unit_price ? parseFloat(formState.unit_price) : undefined,
            final_price: formState.final_price ? parseFloat(formState.final_price) : undefined,
            recalculate_order: formState.recalculate_order,
          });
      if (res?.success) {
        showToast(`✅ ${res.data?.message || "অর্ডার আইটেম সংরক্ষিত হয়েছে।"}`);
        setShowModal(false);
        await loadItems();
      } else {
        alert(res?.error?.message || "ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteItem = async (id: string, title: string) => {
    if (!confirm(`আপনি কি নিশ্চিত যে '${title}' আইটেমটি অর্ডার থেকে মুছে ফেলতে চান?`)) return;
    setActionLoading(id);
    try {
      const res: any = await apiClient.delete(`/admin/order-items/${id}`);
      if (res?.success) {
        showToast(`✅ '${title}' আইটেমটি মুছে ফেলা হয়েছে।`);
        await loadItems();
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportCSV = () => {
    if (items.length === 0) return;
    const headers = ["Order #", "Customer", "E-Book", "Status", "Unit Price", "Final Price", "Discount", "Date"];
    const rows = items.map((it) => [
      it.order_number,
      it.customer_name,
      it.ebook_title,
      it.order_status,
      it.unit_price,
      it.final_price,
      it.discount_amount,
      it.created_at,
    ]);
    exportToExcelCSV(`porasuna_order_items_${new Date().toISOString().split("T")[0]}`, headers, rows);
  };

  const totalSold = items.reduce((sum, it) => sum + Number(it.final_price || 0), 0);
  const totalDiscount = items.reduce((sum, it) => sum + Number(it.discount_amount || 0), 0);

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 flex-1 min-w-0">
      {toastMessage && (
        <div className="fixed bottom-5 right-5 left-5 sm:left-auto z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-xs">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-[#0b836c]">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <Link href="/dashboard/orders" className="hover:text-[#0b836c]">ই-কমার্স ও পেমেন্ট</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-[#0b836c]">অর্ডার আইটেমসমূহ</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-[#0b836c] shrink-0" />
            <span>অর্ডার আইটেমসমূহ (Order Items)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">বিক্রিত ই-বুক লাইন আইটেম, মূল্য সম্পাদনা ও ছাড় বিবরণী</p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button type="button" onClick={() => loadItems()} className="p-2 border border-slate-200 text-slate-600 hover:text-[#0b836c] rounded-lg cursor-pointer">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold text-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>এক্সেল</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-3.5 py-2 bg-[#0b836c] hover:bg-[#096b58] text-white font-semibold text-xs rounded-lg inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>আইটেম যোগ করুন</span>
          </button>

        </div>
      </div>

      <CommerceNavTabs />

      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">মোট আইটেম</p>
          <p className="text-lg sm:text-2xl font-bold text-slate-900 mt-1">{items.length} টি</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-xs">
          <p className="text-[11px] font-semibold text-emerald-700">মোট বিক্রয়মূল্য</p>
          <p className="text-lg sm:text-2xl font-bold text-emerald-700 mt-1 font-mono">{formatBDTAmount(totalSold)}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-xs">
          <p className="text-[11px] font-semibold text-purple-700">মোট ছাড়</p>
          <p className="text-lg sm:text-2xl font-bold text-purple-700 mt-1 font-mono">{formatBDTAmount(totalDiscount)}</p>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="বইয়ের নাম, অর্ডার নম্বর বা গ্রাহক..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#0b836c]"
            />
          </div>

          <div className="flex items-center bg-slate-100 rounded-xl p-1 text-[11px] font-semibold overflow-x-auto">
            {["ALL", "COMPLETED", "PENDING", "PROCESSING", "CANCELLED", "FAILED", "REFUNDED"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                  statusFilter === st ? "bg-white text-[#0b836c] shadow-xs font-bold" : "text-slate-500"
                }`}
              >
                {st === "ALL" ? "সকল" : st}
              </button>
            ))}
          </div>
        </div>

        {/* MOBILE CARDS (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">লোড হচ্ছে...</div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">কোনো অর্ডার আইটেম পাওয়া যায়নি।</div>
          ) : (
            items.map((it) => {
              const st = getOrderStatusStyle(it.order_status);
              return (
                <div key={it.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">{it.ebook_title}</p>
                      <Link href={`/dashboard/orders?search=${it.order_number}`} className="font-mono text-[11px] text-blue-600 hover:underline">
                        {it.order_number}
                      </Link>
                      <p className="text-[11px] text-slate-500">{it.customer_name}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono font-black text-sm text-[#0b836c]">{formatBDTAmount(it.final_price)}</p>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${st.cls}`}>
                        {it.order_status}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-1">
                    <span className="font-mono text-slate-400">একক: ৳{Number(it.unit_price).toFixed(0)}</span>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => openEditModal(it)} className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold inline-flex items-center gap-1 cursor-pointer">
                        <Edit className="w-3 h-3" /> এডিট
                      </button>
                      <button type="button" onClick={() => handleDeleteItem(it.id, it.ebook_title)} className="p-1.5 rounded-lg bg-rose-50 text-rose-700 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* DESKTOP TABLE (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">অর্ডার নম্বর</th>
                <th className="py-3 px-4">গ্রাহক</th>
                <th className="py-3 px-4">ই-বুকের নাম</th>
                <th className="py-3 px-4">স্ট্যাটাস</th>
                <th className="py-3 px-4">একক মূল্য</th>
                <th className="py-3 px-4">বিক্রয়মূল্য</th>
                <th className="py-3 px-4">ছাড়</th>
                <th className="py-3 px-4">তারিখ</th>
                <th className="py-3 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={9} className="py-8 text-center text-slate-400">লোড হচ্ছে...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={9} className="py-8 text-center text-slate-400">কোনো অর্ডার আইটেম পাওয়া যায়নি।</td></tr>
              ) : (
                items.map((it) => {
                  const st = getOrderStatusStyle(it.order_status);
                  return (
                    <tr key={it.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4 font-mono font-bold text-blue-600">
                        <Link href={`/dashboard/orders?search=${it.order_number}`} className="hover:underline">
                          {it.order_number}
                        </Link>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">{it.customer_name}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{it.ebook_title}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.cls}`}>{it.order_status}</span>
                      </td>
                      <td className="py-3 px-4 font-mono">{formatBDTAmount(it.unit_price)}</td>
                      <td className="py-3 px-4 font-bold font-mono text-emerald-700">{formatBDTAmount(it.final_price)}</td>
                      <td className="py-3 px-4 font-mono">
                        {it.discount_amount > 0 ? (
                          <span className="text-emerald-600 font-semibold">-৳{Number(it.discount_amount).toFixed(2)}</span>
                        ) : (
                          <span className="text-slate-400">৳0.00</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">{it.created_at}</td>
                      <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(it)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded-md cursor-pointer"
                        >
                          <Edit className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={actionLoading === it.id}
                          onClick={() => handleDeleteItem(it.id, it.ebook_title)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 px-2 py-1 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Item Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#0b836c]" />
                {editingItem ? `আইটেম মূল্য সম্পাদনা (${editingItem.ebook_title})` : "অর্ডার আইটেম যোগ করুন"}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {optionsLoading && !editingItem ? (
              <div className="py-10 text-center text-xs text-slate-400">লোড হচ্ছে...</div>
            ) : (
              <form onSubmit={handleSave} className="space-y-4 mt-4 text-xs">
                {!editingItem && (
                  <>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">অর্ডার বাছাই করুন *</label>
                      <select
                        value={formState.order_id}
                        onChange={(e) => setFormState({ ...formState, order_id: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono bg-white"
                        required
                      >
                        {options.orders.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.order_number} ({o.customer_name}) - [{o.order_status}]
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">ই-বুক নির্বাচন *</label>
                      <select
                        value={formState.ebook_id}
                        onChange={(e) => handleBookChange(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                        required
                      >
                        {options.ebooks.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title} (৳{b.price ?? b.regular_price}) [{b.status}]
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">একক মূল্য (৳)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formState.unit_price}
                      onChange={(e) => setFormState({ ...formState, unit_price: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">বিক্রয়মূল্য (৳)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formState.final_price}
                      onChange={(e) => setFormState({ ...formState, final_price: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-bold text-[#0b836c]"
                      required
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={formState.recalculate_order}
                    onChange={(e) => setFormState({ ...formState, recalculate_order: e.target.checked })}
                    className="w-4 h-4 rounded text-[#0b836c]"
                  />
                  <span>মূল অর্ডারের মোট মূল্য স্বয়ংক্রিয়ভাবে রিক্যালকুলেট করুন</span>
                </label>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border border-slate-200 text-slate-600 font-semibold rounded-lg cursor-pointer">
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading === "save_item"}
                    className="px-4 py-2 bg-[#0b836c] hover:bg-[#096b58] text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{actionLoading === "save_item" ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

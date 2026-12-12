"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShoppingBag,
  Receipt,
  CreditCard,
  Ticket,
  History,
  Clock,
  Layers,
  RotateCcw,
  Users,
  Percent,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { CommerceCounts } from "./types";

interface CommerceNavTabsProps {
  counts?: CommerceCounts;
}

export default function CommerceNavTabs({ counts: propCounts }: CommerceNavTabsProps) {
  const pathname = usePathname();
  const [counts, setCounts] = useState<CommerceCounts>(propCounts || {});

  useEffect(() => {
    if (propCounts) {
      setCounts(propCounts);
      return;
    }
    let active = true;
    apiClient
      .get("/admin/orders?page=1&page_size=1")
      .then((res: any) => {
        if (active && res?.success && res.data?.counts) {
          setCounts(res.data.counts);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [propCounts]);

  const tabs = [
    {
      href: "/dashboard/orders",
      label: "গ্রাহক অর্ডার",
      icon: ShoppingBag,
      count: counts.total_orders,
      alertCount: counts.pending_orders,
      exact: true,
    },
    {
      href: "/dashboard/orders/invoices",
      label: "ইনভয়েসসমূহ",
      icon: Receipt,
      count: counts.invoices_count,
    },
    {
      href: "/dashboard/orders/payments",
      label: "পেমেন্ট ট্রানজ্যাকশন",
      icon: CreditCard,
      alertCount: counts.payments_pending_count,
    },
    {
      href: "/dashboard/orders/coupons",
      label: "ডিসকাউন্ট কুপন",
      icon: Ticket,
      count: counts.active_coupons_count,
    },
    {
      href: "/dashboard/orders/partners",
      label: "রেফারেল পার্টনার",
      icon: Users,
    },
    {
      href: "/dashboard/orders/commissions",
      label: "কমিশন ও পেআউট",
      icon: Percent,
    },
    {
      href: "/dashboard/orders/coupon-usages",
      label: "কুপন ব্যবহার",
      icon: History,
      count: counts.coupon_usages_count,
    },
    {
      href: "/dashboard/orders/reservations",
      label: "স্লট রিজার্ভেশন",
      icon: Clock,
      alertCount: counts.reservations_active_count,
    },
    {
      href: "/dashboard/orders/order-items",
      label: "অর্ডার আইটেম",
      icon: Layers,
      count: counts.order_items_count,
    },
    {
      href: "/dashboard/orders/refunds",
      label: "পেমেন্ট রিফান্ড",
      icon: RotateCcw,
      count: counts.refunds_count,
    },
  ];

  return (
    <nav
      aria-label="ই-কমার্স ও পেমেন্ট মডিউল নেভিগেশন"
      className="no-print bg-white rounded-xl border border-slate-200/90 p-2 shadow-xs flex items-center gap-1.5 overflow-x-auto snap-x text-xs font-semibold scrollbar-thin"
    >
      {tabs.map((tab) => {
        const isActive = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname?.startsWith(`${tab.href}/`);
        const Icon = tab.icon;

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`snap-start min-h-[40px] px-3 sm:px-3.5 py-2 rounded-lg flex items-center gap-1.5 whitespace-nowrap transition shrink-0 ${
              isActive
                ? "bg-[#0b836c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                {tab.count}
              </span>
            )}
            {typeof tab.alertCount === "number" && tab.alertCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isActive ? "bg-amber-300 text-slate-950" : "bg-amber-100 text-amber-800"
                }`}
                title="চলমান / অপেক্ষমাণ"
              >
                {tab.alertCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

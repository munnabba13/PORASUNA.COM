"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";

export function WhatsAppButton() {
  const pathname = usePathname();

  // Hide floating WhatsApp button in dashboard and reader views
  if (
    pathname?.startsWith("/dashboard") ||
    pathname?.startsWith("/reader") ||
    pathname?.startsWith("/read")
  ) {
    return null;
  }
  return (
    <aside
      aria-label="কাস্টমার সাপোর্ট"
      className="fixed bottom-6 right-6 z-40 flex items-center gap-2 group"
    >
      <div className="hidden sm:block bg-slate-900/90 text-white text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg backdrop-blur-sm border border-slate-700 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200">
        কোনো জিজ্ঞাসা আছে? চ্যাট করুন
      </div>
      <a
        href="https://wa.me/8801570263959?text=Hello%20PORASUNA%20Support"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="হোয়াটসঅ্যাপে চ্যাট করুন"
        className="h-13 w-13 sm:h-14 sm:w-14 rounded-full bg-[#25D366] hover:bg-[#20ba5a] text-white flex items-center justify-center shadow-2xl hover:scale-110 active:scale-95 transition-all duration-200"
      >
        <MessageCircle className="h-7 w-7 fill-white stroke-none" />
      </a>
    </aside>
  );
}

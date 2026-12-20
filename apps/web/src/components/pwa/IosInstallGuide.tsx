"use client";

import React from "react";
import {
  CheckCircle2,
  Compass,
  PlusSquare,
  Share,
  Smartphone,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import { DetectedClientInfo } from "./device-detection";

interface IosInstallGuideProps {
  language: "bn" | "en";
  client: DetectedClientInfo;
  customNotes?: string;
}

export function IosInstallGuide({
  language,
  client,
  customNotes,
}: IosInstallGuideProps) {
  const isEn = language === "en";

  const steps = [
    {
      num: "1",
      icon: Compass,
      title: isEn ? "Open Porasuna in Safari" : "Safari ব্রাউজারে পড়াশুনা খুলুন",
      desc: isEn
        ? "Visit porasuna.com using Apple Safari on your iPhone or iPad (Chrome/in-app browsers cannot add iOS web apps)."
        : "iPhone বা iPad-এ Apple Safari দিয়ে porasuna.com খুলুন (অন্য ব্রাউজার বা ইন-অ্যাপ ভিউ থেকে Add to Home Screen পাওয়া নাও যেতে পারে)।",
    },
    {
      num: "2",
      icon: Share,
      title: isEn ? "Tap the Share button" : "Share বাটনে ট্যাপ করুন",
      desc: isEn
        ? "Tap the square-with-arrow Share icon in Safari's bottom toolbar (iPhone) or top address bar (iPad)."
        : "Safari-এর নিচের টুলবারে (iPhone) অথবা উপরের ঠিকানা বারের পাশে (iPad) তীর-যুক্ত Share আইকনে ট্যাপ করুন।",
    },
    {
      num: "3",
      icon: PlusSquare,
      title: isEn ? "Select \"Add to Home Screen\"" : "\"Add to Home Screen\" নির্বাচন করুন",
      desc: isEn
        ? "Scroll down in the Share menu and tap \"Add to Home Screen\"."
        : "Share মেনুতে একটু নিচে স্ক্রল করে \"Add to Home Screen\" অপশনে ট্যাপ করুন।",
    },
    {
      num: "4",
      icon: CheckCircle2,
      title: isEn ? "Confirm by tapping \"Add\"" : "\"Add\" ট্যাপ করে নিশ্চিত করুন",
      desc: isEn
        ? "Verify the Porasuna name and icon, then tap \"Add\" in the top-right corner."
        : "পড়াশুনা.com নাম ও আইকন দেখে উপরের ডান কোণায় \"Add\" বাটনে ট্যাপ করুন।",
    },
    {
      num: "5",
      icon: Smartphone,
      title: isEn ? "Launch from Home Screen" : "হোম স্ক্রিন থেকে অ্যাপ চালু করুন",
      desc: isEn
        ? "Open Porasuna directly from your Home Screen in distraction-free standalone mode — no App Store or IPA needed."
        : "হোম স্ক্রিন থেকে সরাসরি ফুল-স্ক্রিন স্ট্যান্ডঅ্যালোন অ্যাপের মতো পড়াশুনা চালু করুন—App Store বা IPA ফাইলের প্রয়োজন নেই।",
    },
  ];

  return (
    <div id="ios-install-guide" className="space-y-4">
      {client.isStandalone && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <p className="font-bold text-emerald-900">
              {isEn
                ? "Porasuna is already installed as an app!"
                : "পড়াশুনা অ্যাপটি ইতোমধ্যেই ইনস্টল করা আছে!"}
            </p>
            <p className="text-emerald-700 mt-0.5">
              {isEn
                ? "You are currently running in standalone Home Screen mode."
                : "আপনি এখন হোম স্ক্রিনের স্ট্যান্ডঅ্যালোন অ্যাপ মোডে ব্যবহার করছেন।"}
            </p>
          </div>
        </div>
      )}

      {client.isIosDevice && !client.isIosSafari && !client.isStandalone && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <p className="font-bold text-amber-900">
              {isEn
                ? "Open this page in Safari to install"
                : "ইনস্টল করতে এই পেজটি Safari-তে খুলুন"}
            </p>
            <p className="text-amber-800 mt-0.5">
              {isEn
                ? "Apple requires Safari for Add to Home Screen installation. Copy the link porasuna.com/download-app and open it in Safari."
                : "iPhone/iPad-এ হোম স্ক্রিনে অ্যাপ যুক্ত করতে Safari ব্রাউজার ব্যবহার করতে হয়। লিংকটি কপি করে Safari-তে খুলুন।"}
            </p>
          </div>
        </div>
      )}

      {/* Visual mini-illustration of Safari Add to Home Screen bar */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-[#075E59]" />
          {isEn ? "Safari Quick Preview" : "Safari ইন্টারফেস প্রিভিউ"}
        </p>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white border border-slate-200 p-2.5 shadow-sm">
            <div className="mx-auto mb-1.5 h-8 w-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Share className="h-4 w-4" />
            </div>
            <p className="text-[11px] font-bold text-slate-800">
              {isEn ? "Share" : "শেয়ার"}
            </p>
            <p className="text-[10px] text-slate-500">
              {isEn ? "Bottom Bar" : "নিচের বার"}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-emerald-200 p-2.5 shadow-sm ring-1 ring-emerald-500/20">
            <div className="mx-auto mb-1.5 h-8 w-8 rounded-lg bg-emerald-50 text-[#075E59] flex items-center justify-center">
              <PlusSquare className="h-4 w-4" />
            </div>
            <p className="text-[11px] font-bold text-slate-800">
              {isEn ? "Add to Home" : "হোম স্ক্রিনে"}
            </p>
            <p className="text-[10px] text-slate-500">
              {isEn ? "Scroll Menu" : "মেনু স্ক্রল"}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-2.5 shadow-sm">
            <img
              src="/icons/apple-touch-icon.png"
              alt="Porasuna iOS Icon"
              className="mx-auto mb-1.5 h-8 w-8 rounded-lg shadow-sm"
            />
            <p className="text-[11px] font-bold text-slate-800">
              {isEn ? "Tap Add" : "Add ট্যাপ"}
            </p>
            <p className="text-[10px] text-slate-500">
              {isEn ? "Launch App" : "অ্যাপ রেডি"}
            </p>
          </div>
        </div>
      </div>

      {/* Numbered 5-step instructions */}
      <ol className="space-y-2.5">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <li
              key={step.num}
              className="flex items-start gap-3 rounded-xl border border-slate-100 bg-white p-3 shadow-xs"
            >
              <span className="h-7 w-7 rounded-full bg-[#075E59] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                {step.num}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5 text-[#0B836C] shrink-0" />
                  <span>{step.title}</span>
                </p>
                <p className="text-[12px] text-slate-600 leading-relaxed mt-0.5">
                  {step.desc}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      {customNotes && customNotes.trim() && (
        <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
          {customNotes}
        </p>
      )}
    </div>
  );
}

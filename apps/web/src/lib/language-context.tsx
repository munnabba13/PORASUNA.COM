"use client";

import React, { createContext, useContext, useState, useEffect } from "react";

export type Language = "bn" | "en";

export interface TranslationsDict {
  [key: string]: {
    bn: string;
    en: string;
  };
}

// Comprehensive bilingual category & badge glossary
export const CATEGORY_GLOSSARY: Record<string, { bn: string; en: string }> = {
  // Slug mappings
  "medical-admission": { bn: "মেডিকেল ভর্তি প্রস্তুতি", en: "Medical Admission" },
  "varsity-admission": { bn: "বিশ্ববিদ্যালয় ভর্তি প্রস্তুতি", en: "University Admission" },
  "hsc": { bn: "এইচএসসি (HSC)", en: "HSC" },
  "hsc-admission": { bn: "এইচএসসি ও এডমিশন", en: "HSC & Admission" },
  "hsc-26": { bn: "HSC '২৬", en: "HSC '26" },
  "ssc": { bn: "এসএসসি (SSC)", en: "SSC" },
  "ssc-26": { bn: "SSC '২৬", en: "SSC '26" },
  "class-10": { bn: "দশম শ্রেণি", en: "Class 10" },
  "class-9": { bn: "৯ম শ্রেণি", en: "Class 9" },
  "class-6-12": { bn: "শ্রেণি ৬-১২", en: "Classes 6-12" },
  "science-technology": { bn: "বিজ্ঞান ও প্রযুক্তি", en: "Science & Technology" },
  "science": { bn: "বিজ্ঞান ও গণিত", en: "Science & Mathematics" },
  "programming": { bn: "প্রোগ্রামিং ও আইটি", en: "Programming & IT" },
  "islamic-studies": { bn: "ইসলামিক সাহিত্য ও জীবন", en: "Islamic Studies & Life" },
  "islamic": { bn: "ইসলামি সাহিত্য ও আদর্শ", en: "Islamic Literature" },
  "literature": { bn: "সাহিত্য ও উপন্যাস", en: "Literature & Novels" },
  "career-skills": { bn: "ক্যারিয়ার ও বিসিএস", en: "Career & BCS" },
  "career": { bn: "বিসিএস ও ক্যারিয়ার গাইড", en: "BCS & Career Guide" },

  // Exact Bengali text mappings
  "মেডিকেল ভর্তি প্রস্তুতি": { bn: "মেডিকেল ভর্তি প্রস্তুতি", en: "Medical Admission" },
  "মেডিকেল ভর্তি": { bn: "মেডিকেল ভর্তি", en: "Medical Admission" },
  "বিশ্ববিদ্যালয় ভর্তি প্রস্তুতি": { bn: "বিশ্ববিদ্যালয় ভর্তি প্রস্তুতি", en: "University Admission" },
  "বিশ্ববিদ্যালয় ভর্তি": { bn: "বিশ্ববিদ্যালয় ভর্তি", en: "University Admission" },
  "বিশ্ববিদ্যালয় ভর্তি প্রস্তুতি": { bn: "বিশ্ববিদ্যালয় ভর্তি প্রস্তুতি", en: "University Admission" },
  "এইচএসসি (HSC)": { bn: "এইচএসসি (HSC)", en: "HSC" },
  "এইচএসসি": { bn: "এইচএসসি", en: "HSC" },
  "এইচএসসি ও এডমিশন": { bn: "এইচএসসি ও এডমিশন", en: "HSC & Admission" },
  "HSC '২৬": { bn: "HSC '২৬", en: "HSC '26" },
  "HSC ২৬": { bn: "HSC ২৬", en: "HSC 26" },
  "এসএসসি (SSC)": { bn: "এসএসসি (SSC)", en: "SSC" },
  "এসএসসি": { bn: "এসএসসি", en: "SSC" },
  "দশম শ্রেণি": { bn: "দশম শ্রেণি", en: "Class 10" },
  "৯ম শ্রেণি": { bn: "৯ম শ্রেণি", en: "Class 9" },
  "নবম শ্রেণি": { bn: "নবম শ্রেণি", en: "Class 9" },
  "শ্রেণি ৬-১২": { bn: "শ্রেণি ৬-১২", en: "Classes 6-12" },
  "বিজ্ঞান ও প্রযুক্তি": { bn: "বিজ্ঞান ও প্রযুক্তি", en: "Science & Technology" },
  "বিজ্ঞান ও গণিত": { bn: "বিজ্ঞান ও গণিত", en: "Science & Mathematics" },
  "প্রোগ্রামিং ও আইটি": { bn: "প্রোগ্রামিং ও আইটি", en: "Programming & IT" },
  "ইসলামিক সাহিত্য ও জীবন": { bn: "ইসলামিক সাহিত্য ও জীবন", en: "Islamic Studies & Life" },
  "ইসলামি সাহিত্য ও আদর্শ": { bn: "ইসলামি সাহিত্য ও আদর্শ", en: "Islamic Literature" },
  "সাহিত্য ও উপন্যাস": { bn: "সাহিত্য ও উপন্যাস", en: "Literature & Novels" },
  "উপন্যাস ও গল্পগ্রন্থ": { bn: "উপন্যাস ও গল্পগ্রন্থ", en: "Novels & Stories" },
  "ক্যারিয়ার ও বিসিএস": { bn: "ক্যারিয়ার ও বিসিএস", en: "Career & BCS" },
  "বিসিএস ও ক্যারিয়ার গাইড": { bn: "বিসিএস ও ক্যারিয়ার গাইড", en: "BCS & Career Guide" },
  "ক্লাস ৯-১০ গাইডবুক": { bn: "ক্লাস ৯-১০ গাইডবুক", en: "Class 9-10 Guidebooks" },
  "ক্লাস ৬-৮ সহায়ক বই": { bn: "ক্লাস ৬-৮ সহায়ক বই", en: "Class 6-8 Companion Books" },
  "বিশ্ববিদ্যালয় ভর্তি পরীক্ষা": { bn: "বিশ্ববিদ্যালয় ভর্তি পরীক্ষা", en: "University Admission Exam" },
  "এইচএসসি (HSC) প্রস্তুতি": { bn: "এইচএসসি (HSC) প্রস্তুতি", en: "HSC Preparation" },
  "এসএসসি (SSC) পরীক্ষা": { bn: "এসএসসি (SSC) পরীক্ষা", en: "SSC Examination" },
  "সাধারণ গণিত": { bn: "সাধারণ গণিত", en: "General Mathematics" },
  "উচ্চতর গণিত": { bn: "উচ্চতর গণিত", en: "Higher Mathematics" },
  "পদার্থবিজ্ঞান": { bn: "পদার্থবিজ্ঞান", en: "Physics" },
  "রসায়ন": { bn: "রসায়ন", en: "Chemistry" },
  "জীববিজ্ঞান": { bn: "জীববিজ্ঞান", en: "Biology" },
  "ইংরেজি": { bn: "ইংরেজি", en: "English" },
  "বাংলা": { bn: "বাংলা", en: "Bangla" },

  // Subtitles / Badges in quick cards
  "ভর্তি প্রস্তুতি ২২": { bn: "ভর্তি প্রস্তুতি ২২", en: "Admission Prep '22" },
  "ভর্তি প্রস্তুতি ২৬": { bn: "ভর্তি প্রস্তুতি ২৬", en: "Admission Prep '26" },
  "অর্তি প্রস্তুতি ২২": { bn: "ভর্তি প্রস্তুতি ২২", en: "Admission Prep '22" },
  "SSC '২৬ প্রস্তুতি": { bn: "SSC '২৬ প্রস্তুতি", en: "SSC '26 Prep" },
  "SSC ২৬ প্রস্তুতি": { bn: "SSC ২৬ প্রস্তুতি", en: "SSC '26 Prep" },
  "৯ম শ্রেণি প্রস্তুতি": { bn: "৯ম শ্রেণি প্রস্তুতি", en: "Class 9 Prep" },
  "১০ম শ্রেণি প্রস্তুতি": { bn: "১০ম শ্রেণি প্রস্তুতি", en: "Class 10 Prep" },
  "বিশেষ সংস্করণ": { bn: "বিশেষ সংস্করণ", en: "Special Edition" },
  "ডিজিটাল রিডার অভিজ্ঞতা": { bn: "ডিজিটাল রিডার অভিজ্ঞতা", en: "Digital Reader Experience" },
  "প্রিমিয়াম স্টাডি": { bn: "প্রিমিয়াম স্টাডি", en: "Premium Study" },
  "বেস্ট সেলার": { bn: "বেস্ট সেলার", en: "Best Seller" },
  "জনপ্রিয়": { bn: "জনপ্রিয়", en: "Popular" },
  "রেজিস্টার্ড শিক্ষার্থী": { bn: "রেজিস্টার্ড শিক্ষার্থী", en: "Registered Students" },
  "ডিজিটাল বই ও রিসোর্স": { bn: "ডিজিটাল বই ও রিসোর্স", en: "Digital Books & Resources" },
  "সিস্টেম আপটাইম": { bn: "সিস্টেম আপটাইম", en: "System Uptime" },
  "শিক্ষার্থী সন্তুষ্টি রেটিং": { bn: "শিক্ষার্থী সন্তুষ্টি রেটিং", en: "Student Satisfaction Rating" },
  "নতুন অর্জন": { bn: "নতুন অর্জন", en: "New Milestone" },
  "সকাল ৯টা - রাত ১০টা (শনি-বৃহস্পতি)": {
    bn: "সকাল ৯টা - রাত ১০টা (শনি-বৃহস্পতি)",
    en: "9:00 AM - 10:00 PM (Sat-Thu)",
  },
  "দক্ষিন কাফরুল, ঢাকা ক্যান্টনমেন্ট, ঢাকা-১২০৬": {
    bn: "দক্ষিন কাফরুল, ঢাকা ক্যান্টনমেন্ট, ঢাকা-১২০৬",
    en: "South Kafrul, Dhaka Cantonment, Dhaka-1206",
  },
  "© ২০২৬ পড়াশোনা.com | সর্বস্বত্ব সংরক্ষিত।": {
    bn: "© ২০২৬ পড়াশুনা.com | সর্বস্বত্ব সংরক্ষিত।",
    en: "© 2026 Porasuna.com | All rights reserved.",
  },
  "© ২০২৬ পড়াশুনা.com | সর্বস্বত্ব সংরক্ষিত।": {
    bn: "© ২০২৬ পড়াশুনা.com | সর্বস্বত্ব সংরক্ষিত।",
    en: "© 2026 Porasuna.com | All rights reserved.",
  },
};

export function translateCategory(nameOrSlug: string, lang: Language): string {
  if (!nameOrSlug) return "";
  const trimmed = nameOrSlug.trim();
  if (CATEGORY_GLOSSARY[trimmed]) {
    return CATEGORY_GLOSSARY[trimmed][lang];
  }
  const lower = trimmed.toLowerCase();
  if (CATEGORY_GLOSSARY[lower]) {
    return CATEGORY_GLOSSARY[lower][lang];
  }
  return trimmed;
}

export const translations: TranslationsDict = {
  // --- Header & Navbar ---
  announcement_offer: { bn: "অফার", en: "Offer" },
  announcement_text: {
    bn: "নতুন ব্যাচ ও ই-বুকে বিশেষ ছাড়! সব বইয়ে নিশ্চিত ২০% ক্যাশব্যাক!",
    en: "Special discount on new batches & e-books! Guaranteed 20% cashback!",
  },
  announcement_cta: { bn: "বই দেখুন", en: "View Books" },
  call_us: { bn: "কল করুন:", en: "Call:" },
  brand_title: { bn: "পড়াশুনা", en: "Porasuna" },
  brand_subtitle: {
    bn: "ডিজিটাল ই-বুক ও স্মার্ট রিডার",
    en: "Digital E-Book & Smart Reader",
  },
  nav_class_6_12: { bn: "শ্রেণি ৬-১২", en: "Classes 6-12" },
  nav_admission: { bn: "অ্যাডমিশন", en: "Admission" },
  nav_ebook_store: { bn: "ই-বুক স্টোর", en: "E-Book Store" },
  nav_my_library: { bn: "আমার লাইব্রেরি", en: "My Library" },
  nav_device_lock: { bn: "ডিভাইস লক", en: "Device Lock" },
  nav_cart: { bn: "শপিং কার্ট", en: "Shopping Cart" },
  nav_login: { bn: "লগ-ইন", en: "Log In" },
  nav_logout: { bn: "লগআউট", en: "Log Out" },
  nav_logout_full: { bn: "লগআউট করুন", en: "Log Out" },
  nav_orders: { bn: "অর্ডার হিস্ট্রি", en: "Order History" },
  nav_devices: { bn: "ডিভাইস সেটিংস", en: "Device Settings" },
  nav_support: { bn: "কাস্টমার সাপোর্ট", en: "Customer Support" },
  student: { bn: "শিক্ষার্থী", en: "Student" },
  student_account: { bn: "শিক্ষার্থী অ্যাকাউন্ট", en: "Student Account" },
  admin: { bn: "অ্যাডমিন", en: "Admin" },

  // --- Hero Section ---
  hero_title: { bn: "পড়া হোক আনন্দে!", en: "Enjoy Your Reading!" },
  hero_subtitle: {
    bn: "অনলাইনে একাডেমিক ও ভর্তি প্রস্তুতির সবচেয়ে নির্ভরযোগ্য ডিজিটাল বইয়ের লাইব্রেরি",
    en: "The most reliable digital e-book library for academic & admission preparation online",
  },
  hero_btn_explore: {
    bn: "ফ্রি স্যাম্পল পড়ুন ও বই দেখুন",
    en: "Read Free Sample & Explore Books",
  },
  hero_btn_library: { bn: "আমার লাইব্রেরি খুলুন", en: "Open My Library" },

  // --- Catalog & Marketplace ---
  catalog_badge: { bn: "ডিজিটাল ই-বুক ক্যাটালগ", en: "Digital E-Book Catalog" },
  catalog_title: {
    bn: "জনপ্রিয় বই ও স্টাডি ম্যাটেরিয়ালস",
    en: "Popular Books & Study Materials",
  },
  catalog_sub: {
    bn: "যেকোনো ডিভাইসে ওয়াটারমার্ক ছাড়া পড়ুন স্বাচ্ছন্দ্যে।",
    en: "Read comfortably on any device without distracting watermarks.",
  },
  search_placeholder: {
    bn: "বই, বিষয় বা লেখক খুঁজুন...",
    en: "Search by book, subject or author...",
  },
  search_placeholder_long: {
    bn: "বইয়ের নাম, বিষয়ের নাম বা লেখকের নাম দিয়ে অনুসন্ধান করুন...",
    en: "Search by book title, subject, or author...",
  },
  search_btn: { bn: "অনুসন্ধান", en: "Search" },
  filter_by_category: { bn: "ক্যাটাগরি অনুযায়ী ফিল্টার:", en: "Filter by Category:" },
  view_all_books: { bn: "সবগুলো বই দেখুন", en: "View All Books" },
  categories: { bn: "বই ক্যাটাগরি", en: "Book Categories" },
  select_subject: {
    bn: "পছন্দের বিষয় নির্বাচন করে বই খুঁজুন",
    en: "Find books by selecting your preferred topic",
  },
  all_books: { bn: "সবগুলো বই", en: "All Books" },
  total_books_found: { bn: "টি বই উপলব্ধ", en: "books available" },
  no_books_found: {
    bn: "এই ক্যাটাগরিতে কোনো বই পাওয়া যায়নি",
    en: "No books found in this category",
  },
  no_books_sub: {
    bn: "অনুগ্রহ করে অন্য কোনো ক্যাটাগরি নির্বাচন করুন অথবা আমাদের মূল ক্যাটালগ দেখুন।",
    en: "Please select another category or browse our full catalog.",
  },
  view_all: { bn: "সব বই দেখুন", en: "View All Books" },
  add_to_cart: { bn: "কার্টে যোগ করুন", en: "Add to Cart" },
  adding: { bn: "যোগ হচ্ছে...", en: "Adding..." },
  added_to_cart: { bn: "কার্টে যুক্ত হয়েছে", en: "Added to Cart" },
  read_sample: { bn: "ফ্রি প্রিভিউ", en: "Free Preview" },
  read_book: { bn: "বই পড়ুন", en: "Read Book" },
  loading_books: { bn: "বই লোড হচ্ছে...", en: "Loading books..." },

  // --- 4 Feature Highlights ---
  features_tag: { bn: "প্রযুক্তির নতুন মাত্রা", en: "Next-Gen Reading" },
  features_title: {
    bn: "কেন পড়াশুনা.com শিক্ষার্থীদের প্রথম পছন্দ?",
    en: "Why is Porasuna.com the #1 Choice for Students?",
  },
  features_sub: {
    bn: "আমরা সাধারণ পিডিএফের মতো নই। আমাদের ইন-প্ল্যাটফর্ম ক্যানভাস ইঞ্জিন দেয় সবচেয়ে নিরাপদ ও পরিচ্ছন্ন পঠন অভিজ্ঞতা।",
    en: "Not an ordinary PDF. Our in-platform canvas engine delivers the cleanest and most secure reading experience.",
  },
  features_drm_title: { bn: "ক্লিন ইন-প্ল্যাটফর্ম DRM", en: "Clean In-Platform DRM" },
  features_drm_desc: {
    bn: "কোনো বিরক্তিকর ওয়াটারমার্ক নেই! হাই-রেজ্যুলেশন ক্যানভাস ভিউয়ারে চোখের ওপর চাপ ছাড়া দীর্ঘক্ষণ বই পড়ুন।",
    en: "No distracting floating watermarks! Enjoy crisp reading on a high-resolution canvas with zero eye strain.",
  },
  features_sync_title: { bn: "স্মার্ট ২-ডিভাইস সিঙ্ক", en: "Smart 2-Device Sync" },
  features_sync_desc: {
    bn: "মোবাইল এবং ল্যাপটপ — দুটি ডিভাইসে এক অ্যাকাউন্টে পড়ুন। এক ডিভাইসে যেখানে থামবেন, অন্যটিতে সেখান থেকেই শুরু হবে।",
    en: "Read on mobile and laptop with one account. Pick up right where you left off on either device.",
  },
  features_bkash_title: { bn: "তাৎক্ষণিক bKash আনলক", en: "Instant bKash Unlock" },
  features_bkash_desc: {
    bn: "বিকাশ গেটওয়েতে পেমেন্ট নিশ্চিত হওয়ামাত্র কয়েক সেকেন্ডে বই আপনার লাইব্রেরিতে আনলক হয়ে যায়। কোনো অপেক্ষার প্রয়োজন নেই।",
    en: "Books unlock in your library in seconds once payment is verified via bKash gateway. Zero wait time.",
  },
  features_progress_title: { bn: "রিডিং প্রগ্রেস ট্র্যাকার", en: "Reading Progress Tracker" },
  features_progress_desc: {
    bn: "আপনি কত পৃষ্ঠা পড়েছেন, কত শতাংশ সম্পন্ন হয়েছে — সবকিছু স্বয়ংক্রিয়ভাবে ক্লাউড ডাটাবেজে সংরক্ষিত থাকে।",
    en: "Track pages read and completion percentage in real time, securely saved in the cloud.",
  },

  // --- Stats Section ---
  stat_active_readers: { bn: "সক্রিয় পাঠক ও শিক্ষার্থী", en: "Active Readers & Students" },
  stat_ebook_catalog: { bn: "ডিজিটাল ই-বুক ক্যাটালগ", en: "Digital E-Books Available" },
  stat_uptime: { bn: "আপটাইম ও ক্লাউড সিঙ্ক", en: "Uptime & Cloud Sync" },
  stat_rating: { bn: "শিক্ষার্থীদের সন্তুষ্টি রেটিং", en: "Student Satisfaction Rating" },

  // --- Testimonials Section ---
  testimonials_tag: { bn: "পাঠকদের প্রতিক্রিয়া", en: "Reader Reviews" },
  testimonials_title: {
    bn: "শিক্ষার্থীরা পড়াশুনা.com নিয়ে কী বলছে?",
    en: "What Students Are Saying About Porasuna.com",
  },

  // --- CTA Banner ---
  cta_title: {
    bn: "আজই শুরু হোক আপনার স্মার্ট ডিজিটাল প্রস্তুতি!",
    en: "Start Your Smart Digital Preparation Today!",
  },
  cta_sub: {
    bn: "স্মার্ট উপায়ে পড়ুন, নিজের সুবিধামত ডিভাইসে নোট রাখুন এবং লাইব্রেরি গড়ে তুলুন নিশ্চিন্তে।",
    en: "Read smart, take notes on your preferred devices, and build your digital library securely.",
  },
  cta_register: { bn: "ফ্রি অ্যাকাউন্ট তৈরি করুন", en: "Create Free Account" },
  cta_catalog: { bn: "ই-বুক ক্যাটালগ এক্সপ্লোর করুন", en: "Explore E-Book Catalog" },

  // --- Footer ---
  footer_desc: {
    bn: "বাংলাদেশের সর্ববৃহৎ ডিজিটাল ই-বুক মার্কেটপ্লেস ও ক্লিন DRM রিডার প্ল্যাটফর্ম। স্কুল, কলেজ, বিশ্ববিদ্যালয় ও সাহিত্যপ্রেমীদের জন্য সাশ্রয়ী মূল্যে নির্ভেজাল পঠন অভিজ্ঞতা।",
    en: "Bangladesh's leading digital e-book marketplace & clean DRM reader platform. Affordable, seamless reading experience for school, college, university students & book lovers.",
  },
  footer_app_title: { bn: "মোবাইল অ্যাপ ও পিডব্লিউএ (PWA)", en: "Mobile App & PWA" },
  footer_playstore: { bn: "Google Play এ শীঘ্রই আসছে", en: "Coming soon on Google Play" },
  footer_web_reader: { bn: "ক্লিন ওয়েব রিডার", en: "Clean Web Reader" },
  footer_col_academic: { bn: "শ্রেণি ও একাডেমি", en: "Classes & Academics" },
  footer_col_categories: { bn: "বই ক্যাটাগরি", en: "Book Categories" },
  footer_col_contact: { bn: "যোগাযোগ ও সহায়তা", en: "Contact & Support" },
  footer_address: { bn: "মিরপুর ডিওএইচএস, ঢাকা-১২১৬", en: "Mirpur DOHS, Dhaka-1216" },
  footer_policy_device: { bn: "স্মার্ট ২-ডিভাইস পলিসি", en: "Smart 2-Device Policy" },
  footer_policy_refund: { bn: "অর্ডার ও রিফান্ড নীতি", en: "Order & Refund Policy" },
  footer_copyright: { bn: "© ২০২৬ পড়াশুনা.com — সর্বস্বত্ব সংরক্ষিত।", en: "© 2026 Porasuna.com — All rights reserved." },
  footer_tag_drm: { bn: "ক্লিন DRM ওয়াটারমার্ক-মুক্ত রিডার ইঞ্জিন", en: "Clean DRM Watermark-Free Reader" },
  footer_tag_bkash: { bn: "bKash গেটওয়ে ভেরিফাইড", en: "Verified bKash Gateway" },
  footer_tag_sync: { bn: "স্মার্ট ২-ডিভাইস সিঙ্ক", en: "Smart 2-Device Cloud Sync" },

  // --- Library Page ---
  library_title: { bn: "আমার লাইব্রেরি", en: "My Library" },
  library_subtitle: { bn: "আপনার ক্রয়কৃত ডিজিটাল ই-বুক ও রিডিং প্রগ্রেস", en: "Your purchased digital e-books & reading progress" },
  library_total_books: { bn: "টি সংগৃহীত বই", en: "books collected" },
  library_explore_more: { bn: "আরও বই খুঁজুন", en: "Explore More Books" },
  library_read_now: { bn: "পড়া শুরু করুন", en: "Read Now" },
  library_continue_reading: { bn: "পড়া চালিয়ে যান", en: "Continue Reading" },
  library_page: { bn: "পৃষ্ঠা", en: "Page" },
  library_completed: { bn: "সম্পন্ন", en: "completed" },
  library_empty_title: { bn: "আপনার লাইব্রেরিতে এখনো কোনো বই নেই", en: "No books in your library yet" },
  library_empty_desc: { bn: "আমাদের ক্যাটালগ থেকে আপনার পছন্দের ই-বুকটি যুক্ত করুন এবং এখনই পড়া শুরু করুন।", en: "Browse our catalog to add books to your library and start reading today." },
  library_browse_catalog: { bn: "ই-বুক ক্যাটালগ দেখুন", en: "Browse E-Book Catalog" },
  library_loading: { bn: "লাইব্রেরি লোড হচ্ছে...", en: "Loading library..." },
  library_login_prompt: { bn: "লাইব্রেরি অ্যাক্সেস করতে অনুগ্রহ করে লগইন করুন।", en: "Please log in to access your library." },

  // --- Cart Page ---
  cart_title: { bn: "শপিং কার্ট", en: "Shopping Cart" },
  cart_subtitle: { bn: "আপনার নির্বাচিত ডিজিটাল ই-বুকসমূহ পর্যালোচনা করুন", en: "Review your selected digital e-books" },
  cart_empty_title: { bn: "আপনার কার্ট সম্পূর্ণ খালি!", en: "Your cart is empty!" },
  cart_empty_desc: { bn: "আপনি এখনো কোনো বই কার্টে যুক্ত করেননি। আমাদের ক্যাটালগ ঘুরে দেখুন।", en: "You haven't added any books yet. Explore our catalog to find books." },
  cart_item_book: { bn: "বইয়ের বিবরণ", en: "Book Details" },
  cart_item_price: { bn: "মূল্য", en: "Price" },
  cart_item_remove: { bn: "মুছে ফেলুন", en: "Remove" },
  cart_order_summary: { bn: "অর্ডার সামারি", en: "Order Summary" },
  cart_subtotal: { bn: "সাবটোটাল", en: "Subtotal" },
  cart_discount: { bn: "কুপন ছাড়", en: "Coupon Discount" },
  cart_total: { bn: "সর্বমোট প্রদেয়", en: "Total Payable" },
  cart_coupon_placeholder: { bn: "কুপন কোড লিখুন", en: "Enter coupon code" },
  cart_coupon_apply: { bn: "প্রয়োগ করুন", en: "Apply" },
  cart_select_payment: { bn: "পেমেন্ট মাধ্যম নির্বাচন করুন", en: "Select Payment Method" },
  cart_instant_bkash: { bn: "তাৎক্ষণিক bKash পেমেন্ট", en: "Instant bKash Payment" },
  cart_instant_nagad: { bn: "তাৎক্ষণিক Nagad পেমেন্ট", en: "Instant Nagad Payment" },
  cart_manual_pay: { bn: "ম্যানুয়াল পেমেন্ট (Send Money)", en: "Manual Payment (Send Money)" },
  cart_checkout_btn: { bn: "পেমেন্ট সম্পন্ন করুন", en: "Proceed to Checkout" },
  cart_processing: { bn: "প্রসেসিং হচ্ছে...", en: "Processing..." },
  cart_secure_note: { bn: "সুরক্ষিত ও সার্ভার-ভেরিফাইড টোকেনাইজড পেমেন্ট", en: "Secure & server-verified tokenized payment" },

  // --- Devices Page ---
  devices_title: { bn: "আমার ডিভাইসসমূহ (Smart 2-Device Lock)", en: "My Devices (Smart 2-Device Lock)" },
  devices_subtitle: { bn: "নিরাপত্তা নীতির কারণে একটি শিক্ষার্থী অ্যাকাউন্টে সর্বোচ্চ ২টি ডিভাইস অনুমোদিত।", en: "For security, up to 2 devices are allowed per student account." },
  devices_slots_used: { bn: "২টি স্লট ব্যবহৃত (পূর্ণ)", en: "2 slots used (Full)" },
  devices_rules_title: { bn: "ডিভাইস পরিবর্তন সংক্রান্ত নিয়মাবলী:", en: "Device Management Rules:" },
  devices_active_badge: { bn: "সক্রিয়", en: "Active" },
  devices_current_device: { bn: "বর্তমান ডিভাইস", en: "Current Device" },
  devices_last_active: { bn: "সর্বশেষ সক্রিয়:", en: "Last active:" },

  // --- Orders Page ---
  orders_title: { bn: "আমার অর্ডার হিস্ট্রি", en: "My Order History" },
  orders_subtitle: { bn: "আপনার ক্রয়কৃত বই এবং লেনদেনের বিস্তারিত তথ্য", en: "Details of your purchased books and transactions" },
  orders_filter_all: { bn: "সকল অর্ডার", en: "All Orders" },
  orders_filter_completed: { bn: "সফল লেনদেন", en: "Completed" },
  orders_filter_pending: { bn: "অপেক্ষমান", en: "Pending" },
  orders_order_no: { bn: "অর্ডার নং:", en: "Order #:" },
  orders_status_completed: { bn: "সফল", en: "Completed" },
  orders_status_pending: { bn: "প্রক্রিয়াধীন", en: "Pending" },
  orders_view_invoice: { bn: "ইনভয়েস দেখুন", en: "View Invoice" },
  orders_empty_title: { bn: "কোনো অর্ডার পাওয়া যায়নি", en: "No orders found" },
  orders_empty_desc: { bn: "আপনি এখনো কোনো বইয়ের অর্ডার সম্পন্ন করেননি।", en: "You haven't placed any book orders yet." },

  // --- Book Details Page ---
  book_author: { bn: "লেখক:", en: "Author:" },
  book_category: { bn: "ক্যাটাগরি:", en: "Category:" },
  book_pages: { bn: "মোট পৃষ্ঠা:", en: "Total Pages:" },
  book_pages_unit: { bn: "টি", en: "pages" },
  book_read_sample: { bn: "ফ্রি প্রিভিউ পড়ুন", en: "Read Free Sample" },
  book_add_cart: { bn: "কার্টে যোগ করুন", en: "Add to Cart" },
  book_added_cart: { bn: "কার্টে যুক্ত হয়েছে", en: "Added to Cart" },
  book_buy_now: { bn: "সরাসরি কিনুন", en: "Buy Now" },
  book_description: { bn: "বইয়ের সারসংক্ষেপ ও বিবরণ", en: "Book Overview & Description" },
  book_instant_delivery: { bn: "পেমেন্টের সাথে সাথে লাইব্রেরিতে আনলক", en: "Instant library unlock upon payment" },
  book_back_to_catalog: { bn: "ক্যাটালগে ফিরে যান", en: "Back to Catalog" },

  // --- Language Change Feedback ---
  lang_switched_en: {
    bn: "Language switched to English",
    en: "Language switched to English",
  },
  lang_switched_bn: {
    bn: "বাংলা ভাষা সক্রিয় করা হয়েছে",
    en: "বাংলা ভাষা সক্রিয় করা হয়েছে",
  },
};

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: (targetLang?: Language) => void;
  t: (key: string, fallback?: string) => string;
  tc: (categoryNameOrSlug: string) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  language: "bn",
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (key, fallback) => fallback || key,
  tc: (categoryNameOrSlug) => categoryNameOrSlug,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>("bn");

  useEffect(() => {
    if (typeof window !== "undefined") {
      document.documentElement.setAttribute("translate", "no");
      document.documentElement.classList.add("notranslate");
      try {
        const saved = localStorage.getItem("porasuna_lang") as Language;
        if (saved === "bn" || saved === "en") {
          setLanguageState(saved);
          document.documentElement.lang = saved;
        } else {
          document.documentElement.lang = "bn";
        }
      } catch {
        document.documentElement.lang = "bn";
      }

      const handleStorage = (e: StorageEvent) => {
        if (e.key === "porasuna_lang" && (e.newValue === "bn" || e.newValue === "en")) {
          setLanguageState(e.newValue);
          document.documentElement.lang = e.newValue;
        }
      };
      window.addEventListener("storage", handleStorage);
      return () => window.removeEventListener("storage", handleStorage);
    }
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("porasuna_lang", lang);
      } catch {}
      document.documentElement.lang = lang;
      document.documentElement.setAttribute("translate", "no");
      document.documentElement.classList.add("notranslate");
      window.dispatchEvent(new Event("languagechange"));
    }
  };

  const toggleLanguage = (targetLang?: Language) => {
    const next = targetLang || (language === "bn" ? "en" : "bn");
    setLanguage(next);
  };

  const tc = (categoryNameOrSlug: string): string => {
    return translateCategory(categoryNameOrSlug, language);
  };

  const t = (key: string, fallback?: string): string => {
    if (!key) return fallback || "";
    const entry = translations[key];
    if (entry && entry[language]) {
      return entry[language];
    }
    // Check if key is a known category or phrase in glossary
    if (CATEGORY_GLOSSARY[key]) {
      return CATEGORY_GLOSSARY[key][language];
    }
    const lower = key.toLowerCase();
    if (CATEGORY_GLOSSARY[lower]) {
      return CATEGORY_GLOSSARY[lower][language];
    }
    return fallback || entry?.bn || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, toggleLanguage, t, tc }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

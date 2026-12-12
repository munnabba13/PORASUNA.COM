"use client";

import React from "react";
import { useLanguage } from "@/lib/language-context";

export type BrandLogoVariant = "primary" | "compact" | "icon";
export type BrandLogoSurface = "light" | "dark";
export type BrandLogoSize = "sm" | "md" | "lg";

export interface BrandIconProps {
  className?: string;
  sizeClassName?: string;
  roundedClassName?: string;
}

/**
 * Option A: Clean White & Silver-Mint Open-Book Icon on Brand Teal Gradient.
 * Palette:
 * - Badge Background: Brand Teal Gradient (#0B836C -> #075E59)
 * - Outer Cover & Spine Contrast: Deep Obsidian-Teal (#12141F)
 * - Lower Spine / Cover Accent: Cosmic Crimson (#E11D48)
 * - Left Open Page: Crisp Pure White (#FFFFFF)
 * - Right Open Page: Soft Silver-Mint (#E6F4F1)
 */
export function BrandIcon({
  className = "",
  sizeClassName = "h-10 w-10",
  roundedClassName = "rounded-xl sm:rounded-2xl",
}: BrandIconProps) {
  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden bg-gradient-to-br from-[#0B836C] to-[#075E59] shadow-md shadow-[#075E59]/25 ${sizeClassName} ${roundedClassName} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        <defs>
          <linearGradient id="porasuna-teal-grad" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0E9A80" />
            <stop offset="55%" stopColor="#0B836C" />
            <stop offset="100%" stopColor="#075E59" />
          </linearGradient>
        </defs>

        {/* Brand Teal Gradient Base */}
        <rect width="100" height="100" fill="url(#porasuna-teal-grad)" />

        {/* Subtle Dark Spine & Outer Backing for Razor-Sharp Contrast (#12141F) */}
        <path
          d="M13 31.5H20V64C30.5 64 40.5 67.2 50 73.8C59.5 67.2 69.5 64 80 64V31.5H87V70.5C73.5 70.5 61 74.5 50 81.5C39 74.5 26.5 70.5 13 70.5V31.5Z"
          fill="#12141F"
          fillOpacity="0.92"
        />

        {/* Cosmic Crimson Cover / Spine Accent Layer (#E11D48) */}
        <path
          d="M17.5 29H23.5V60C33.2 60 41.8 63.2 50 69.2C58.2 63.2 66.8 60 76.5 60V29H82.5V65.5C70.8 65.5 59.8 69 50 75.5C40.2 69 29.2 65.5 17.5 65.5V29Z"
          fill="#E11D48"
        />

        {/* Dark Center Spine Divider behind Pages */}
        <path
          d="M47 32L50 35L53 32V68.5L50 71L47 68.5V32Z"
          fill="#12141F"
        />

        {/* Left Open Page (Crisp Pure White #FFFFFF) */}
        <path
          d="M22.5 26C33.2 23.6 42.2 26.8 48.3 33.2V65.2C41.4 59.8 32.2 56.8 22.5 58V26Z"
          fill="#FFFFFF"
        />

        {/* Right Open Page (Soft Silver-Mint #E6F4F1) */}
        <path
          d="M77.5 26C66.8 23.6 57.8 26.8 51.7 33.2V65.2C58.6 59.8 67.8 56.8 77.5 58V26Z"
          fill="#E6F4F1"
        />
      </svg>
    </div>
  );
}

export interface BrandLogoProps {
  variant?: BrandLogoVariant;
  surface?: BrandLogoSurface;
  size?: BrandLogoSize;
  title?: string;
  subtitle?: string;
  showTaglineOnMobile?: boolean;
  hideWordmarkOnMobile?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<
  BrandLogoSize,
  {
    icon: string;
    rounded: string;
    gap: string;
    wordmark: string;
    dotCom: string;
    tagline: string;
  }
> = {
  sm: {
    icon: "h-8 w-8",
    rounded: "rounded-lg",
    gap: "gap-2",
    wordmark: "text-base sm:text-lg",
    dotCom: "text-[11px]",
    tagline: "text-[10.5px]",
  },
  md: {
    icon: "h-8 w-8 sm:h-11 sm:w-11",
    rounded: "rounded-xl sm:rounded-2xl",
    gap: "gap-1.5 min-[390px]:gap-2 sm:gap-2.5",
    wordmark: "text-[16px] min-[390px]:text-lg sm:text-2xl xl:text-[26px]",
    dotCom: "text-[11px] min-[390px]:text-xs sm:text-[15px]",
    tagline: "text-[11px] sm:text-xs",
  },
  lg: {
    icon: "h-11 w-11 sm:h-12 sm:w-12",
    rounded: "rounded-2xl",
    gap: "gap-2.5 sm:gap-3",
    wordmark: "text-2xl sm:text-3xl",
    dotCom: "text-sm sm:text-base",
    tagline: "text-xs sm:text-[13px]",
  },
};

/**
 * Unified BrandLogo supporting 3 official lockup variants:
 * 1. "primary" — Option A Icon + Obsidian Porasuna / পড়াশুনা + Crimson .com + Deep Teal Tagline
 * 2. "compact" — Option A Icon + Porasuna.com / পড়াশুনা.com (No tagline)
 * 3. "icon"    — Standalone Option A Icon Mark
 */
export function BrandLogo({
  variant = "primary",
  surface = "light",
  size = "md",
  title,
  subtitle,
  showTaglineOnMobile = false,
  hideWordmarkOnMobile = false,
  className = "",
}: BrandLogoProps) {
  const { t } = useLanguage();
  const s = SIZE_CLASSES[size];

  if (variant === "icon") {
    return (
      <BrandIcon
        sizeClassName={s.icon}
        roundedClassName={s.rounded}
        className={className}
      />
    );
  }

  const resolvedTitle = title || t("brand_title");
  const resolvedSubtitle = subtitle || t("brand_subtitle");

  const wordmarkColor = surface === "dark" ? "text-white" : "text-[#12141F]";
  const dotComColor = surface === "dark" ? "text-[#FB7185]" : "text-[#E11D48]";
  const taglineColor = surface === "dark" ? "text-[#5EEAD4]" : "text-[#075E59]";

  return (
    <div className={`inline-flex items-center shrink-0 group ${s.gap} ${className}`}>
      <BrandIcon
        sizeClassName={s.icon}
        roundedClassName={s.rounded}
        className="group-hover:scale-105 transition-transform duration-200"
      />

      <div
        className={`flex-col shrink-0 ${
          hideWordmarkOnMobile ? "hidden sm:flex" : "flex"
        }`}
      >
        <div className="flex items-baseline gap-0.5 whitespace-nowrap leading-none">
          <span
            className={`font-black tracking-tight font-sans ${s.wordmark} ${wordmarkColor}`}
          >
            {resolvedTitle}
          </span>
          <span
            className={`font-black tracking-normal ml-0.5 ${s.dotCom} ${dotComColor}`}
          >
            .com
          </span>
        </div>

        {variant === "primary" && resolvedSubtitle && (
          <span
            className={`font-medium leading-tight mt-1 tracking-normal whitespace-nowrap ${s.tagline} ${taglineColor} ${
              showTaglineOnMobile ? "block" : "hidden sm:block"
            }`}
          >
            {resolvedSubtitle}
          </span>
        )}
      </div>
    </div>
  );
}

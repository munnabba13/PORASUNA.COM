"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  AdaptiveNavDensity,
  AdaptiveNavItemConfig,
  NAV_DENSITY_STYLES,
} from "./useAdaptiveNavbar";

interface NavMoreMenuProps {
  items: AdaptiveNavItemConfig[];
  label: string;
  menuHeading?: string;
  density: AdaptiveNavDensity;
  onNavigate?: () => void;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Accessible overflow dropdown for navigation items that cannot fit within the
 * desktop/tablet navbar container. Supports mouse, touch, keyboard navigation,
 * active route highlighting, and automatic viewport edge alignment.
 */
export function NavMoreMenu({
  items,
  label,
  menuHeading,
  density,
  onNavigate,
}: NavMoreMenuProps) {
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  const hasActiveOverflow = items.some((item) => item.active);
  const densityStyle = NAV_DENSITY_STYLES[density];

  // Reset open state whenever overflow items disappear (e.g., viewport expands)
  useEffect(() => {
    if (items.length === 0 && open) {
      setOpen(false);
    }
  }, [items.length, open]);

  // Close on outside click/touch or Escape
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, { passive: true });
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  // Ensure the dropdown stays within viewport horizontally regardless of placement
  useIsomorphicLayoutEffect(() => {
    if (!open || !triggerRef.current || typeof window === "undefined") return;
    const rect = triggerRef.current.getBoundingClientRect();
    // Dropdown is ~240px wide: anchor left-0 only if right-0 would clip the left edge
    setAlignLeft(rect.right < 260);
  }, [open, items.length]);

  if (items.length === 0) return null;

  const focusMenuItem = (index: number) => {
    const count = items.length;
    if (count === 0) return;
    const normalized = ((index % count) + count) % count;
    itemRefs.current[normalized]?.focus();
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        window.requestAnimationFrame(() => focusMenuItem(0));
      } else {
        focusMenuItem(0);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        window.requestAnimationFrame(() => focusMenuItem(items.length - 1));
      } else {
        focusMenuItem(items.length - 1);
      }
    }
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = itemRefs.current.findIndex(
      (el) => el === document.activeElement
    );
    if (e.key === "ArrowDown") {
      e.preventDefault();
      focusMenuItem(currentIndex < 0 ? 0 : currentIndex + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusMenuItem(currentIndex < 0 ? items.length - 1 : currentIndex - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusMenuItem(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusMenuItem(items.length - 1);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        data-testid="nav-more-button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls="adaptive-nav-more-menu"
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className={`flex items-center rounded-xl transition-all duration-200 cursor-pointer whitespace-nowrap select-none ${densityStyle.itemClass} ${
          hasActiveOverflow
            ? "bg-gradient-to-b from-[#10a386] to-[#0b836c] text-white font-bold border border-[#075e59] shadow-[0_3px_0_0_#064e44,0_8px_16px_-4px_rgba(11,131,108,0.45)] -translate-y-0.5"
            : open
            ? "bg-emerald-50 text-[#0b836c] border border-emerald-200 font-bold"
            : "border border-slate-200/80 bg-slate-50/80 text-slate-700 hover:bg-emerald-50/80 hover:text-[#0b836c] hover:border-emerald-200/80 font-semibold"
        }`}
      >
        <span>{label}</span>
        <span
          className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold leading-none ${
            hasActiveOverflow
              ? "bg-white/25 text-white"
              : "bg-emerald-100 text-[#0b836c]"
          }`}
        >
          {items.length}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          } ${hasActiveOverflow ? "text-white" : "text-slate-400"}`}
        />
      </button>

      {open && (
        <div
          id="adaptive-nav-more-menu"
          role="menu"
          aria-label={label}
          data-testid="nav-more-dropdown"
          onKeyDown={handleMenuKeyDown}
          className={`absolute ${
            alignLeft ? "left-0" : "right-0"
          } mt-2 w-60 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white border border-slate-200 shadow-2xl py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150`}
        >
          {menuHeading && (
            <div className="px-4 py-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 mb-1">
              {menuHeading}
            </div>
          )}

          <div className="py-0.5">
            {items.map((item, idx) => (
              <Link
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                href={item.href}
                role="menuitem"
                aria-current={item.active ? "page" : undefined}
                onClick={() => {
                  setOpen(false);
                  onNavigate?.();
                }}
                className={`flex items-center justify-between gap-2.5 px-4 py-2.5 text-xs transition-colors outline-none focus-visible:bg-emerald-50 focus-visible:text-[#0b836c] ${
                  item.active
                    ? "bg-emerald-50 text-[#0b836c] font-bold border-l-2 border-[#0b836c]"
                    : item.variant === "combos"
                    ? "text-[#0b836c] font-bold hover:bg-emerald-50/80"
                    : "font-semibold text-slate-700 hover:bg-emerald-50/70 hover:text-[#0b836c]"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                <ChevronRight
                  className={`h-3.5 w-3.5 shrink-0 ${
                    item.active ? "text-[#0b836c]" : "text-slate-300"
                  }`}
                />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

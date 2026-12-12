"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type AdaptiveNavDensity = "comfortable" | "compact" | "tight";

export interface AdaptiveNavItemConfig {
  id: string;
  href: string;
  label: string;
  mobileLabel?: string;
  mobileBadge?: string;
  icon?: React.ReactNode;
  hasChevron?: boolean;
  active?: boolean;
  variant?: "default" | "combos";
  /** Lower priority items move to the "More" overflow menu first when space is constrained. */
  priority: number;
}

export const NAV_DENSITIES: AdaptiveNavDensity[] = ["comfortable", "compact", "tight"];

export const NAV_DENSITY_STYLES: Record<
  AdaptiveNavDensity,
  {
    rowGapPx: number;
    rowGapClass: string;
    navGapPx: number;
    navGapClass: string;
    itemClass: string;
  }
> = {
  comfortable: {
    rowGapPx: 12,
    rowGapClass: "gap-2 sm:gap-3",
    navGapPx: 6,
    navGapClass: "gap-1.5",
    itemClass: "px-2.5 py-1.5 text-[13.5px] gap-1.5",
  },
  compact: {
    rowGapPx: 10,
    rowGapClass: "gap-2 sm:gap-2.5",
    navGapPx: 4,
    navGapClass: "gap-1",
    itemClass: "px-2 py-1.5 text-[13px] gap-1",
  },
  tight: {
    rowGapPx: 8,
    rowGapClass: "gap-1.5 sm:gap-2",
    navGapPx: 2,
    navGapClass: "gap-0.5",
    itemClass: "px-1.5 py-1 text-[12.5px] gap-1",
  },
};

export interface AdaptiveNavLayoutState {
  density: AdaptiveNavDensity;
  visibleIds: string[];
  overflowIds: string[];
  showHelplineText: boolean;
  useHamburgerFallback: boolean;
  hasMeasured: boolean;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

const SUBPIXEL_SAFETY_PX = 8;
const MIN_DESKTOP_VIEWPORT_PX = 768;

interface UseAdaptiveNavbarArgs {
  items: AdaptiveNavItemConfig[];
  recalcKey: string;
  hidden?: boolean;
}

/**
 * Measures the live header container, brand lockup, right-side utility actions,
 * and hidden nav/button samples via ResizeObserver so navigation links resize
 * across density tiers or overflow cleanly into a "More" menu without exceeding
 * container boundaries.
 */
export function useAdaptiveNavbar({
  items,
  recalcKey,
  hidden = false,
}: UseAdaptiveNavbarArgs) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const logoRef = useRef<HTMLAnchorElement | null>(null);
  const actionsBaseRef = useRef<HTMLDivElement | null>(null);
  const actionsPhoneSpanRef = useRef<HTMLSpanElement | null>(null);
  const phoneMeasureRef = useRef<HTMLSpanElement | null>(null);
  const measureItemRefs = useRef<
    Record<AdaptiveNavDensity, Record<string, HTMLSpanElement | null>>
  >({
    comfortable: {},
    compact: {},
    tight: {},
  });
  const measureMoreRefs = useRef<Record<AdaptiveNavDensity, HTMLSpanElement | null>>({
    comfortable: null,
    compact: null,
    tight: null,
  });

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const [layout, setLayout] = useState<AdaptiveNavLayoutState>(() => ({
    density: "compact",
    visibleIds: items.map((item) => item.id),
    overflowIds: [],
    showHelplineText: false,
    useHamburgerFallback: false,
    hasMeasured: false,
  }));

  const setMeasureItemRef = useCallback(
    (density: AdaptiveNavDensity, id: string) => (el: HTMLSpanElement | null) => {
      measureItemRefs.current[density][id] = el;
    },
    []
  );

  const setMeasureMoreRef = useCallback(
    (density: AdaptiveNavDensity) => (el: HTMLSpanElement | null) => {
      measureMoreRefs.current[density] = el;
    },
    []
  );

  const recomputeLayout = useCallback(() => {
    if (hidden || typeof window === "undefined") return;
    const rowEl = rowRef.current;
    const logoEl = logoRef.current;
    const actionsEl = actionsBaseRef.current;
    if (!rowEl || !logoEl || !actionsEl) return;

    const currentItems = itemsRef.current;
    const allIds = currentItems.map((i) => i.id);

    if (window.innerWidth < MIN_DESKTOP_VIEWPORT_PX) {
      setLayout((prev) => {
        if (
          prev.hasMeasured &&
          prev.useHamburgerFallback &&
          !prev.showHelplineText &&
          prev.visibleIds.length === 0 &&
          prev.overflowIds.length === allIds.length
        ) {
          return prev;
        }
        return {
          density: "compact",
          visibleIds: [],
          overflowIds: allIds,
          showHelplineText: false,
          useHamburgerFallback: true,
          hasMeasured: true,
        };
      });
      return;
    }

    const rowWidth = Math.floor(rowEl.getBoundingClientRect().width);
    const logoWidth = Math.ceil(logoEl.getBoundingClientRect().width);
    const renderedPhoneExtra = actionsPhoneSpanRef.current
      ? Math.ceil(actionsPhoneSpanRef.current.getBoundingClientRect().width)
      : 0;
    const actionsBaseWidth = Math.max(
      0,
      Math.ceil(actionsEl.getBoundingClientRect().width) - renderedPhoneExtra
    );
    const phoneExtraWidth = phoneMeasureRef.current
      ? Math.ceil(phoneMeasureRef.current.getBoundingClientRect().width)
      : 0;

    if (rowWidth <= 0) return;

    const itemWidths: Record<AdaptiveNavDensity, Record<string, number>> = {
      comfortable: {},
      compact: {},
      tight: {},
    };
    const moreWidths: Record<AdaptiveNavDensity, number> = {
      comfortable: 84,
      compact: 80,
      tight: 76,
    };

    for (const d of NAV_DENSITIES) {
      for (const item of currentItems) {
        const el = measureItemRefs.current[d][item.id];
        itemWidths[d][item.id] = el ? Math.ceil(el.getBoundingClientRect().width) : 110;
      }
      const moreEl = measureMoreRefs.current[d];
      if (moreEl) {
        moreWidths[d] = Math.ceil(moreEl.getBoundingClientRect().width);
      }
    }

    const availableForNav = (density: AdaptiveNavDensity, withPhoneText: boolean) =>
      rowWidth -
      logoWidth -
      actionsBaseWidth -
      (withPhoneText ? phoneExtraWidth : 0) -
      2 * NAV_DENSITY_STYLES[density].rowGapPx -
      SUBPIXEL_SAFETY_PX;

    const neededNavWidth = (
      visibleList: AdaptiveNavItemConfig[],
      density: AdaptiveNavDensity,
      withMoreButton: boolean
    ) => {
      const itemsSum = visibleList.reduce(
        (sum, item) => sum + (itemWidths[density][item.id] ?? 0),
        0
      );
      const nodeCount = visibleList.length + (withMoreButton ? 1 : 0);
      const gapsSum =
        Math.max(0, nodeCount - 1) * NAV_DENSITY_STYLES[density].navGapPx;
      return itemsSum + gapsSum + (withMoreButton ? moreWidths[density] : 0);
    };

    let nextState: AdaptiveNavLayoutState | null = null;

    // 1. Ideal state: all items at comfortable spacing + full helpline number
    if (
      neededNavWidth(currentItems, "comfortable", false) <=
      availableForNav("comfortable", true)
    ) {
      nextState = {
        density: "comfortable",
        visibleIds: allIds,
        overflowIds: [],
        showHelplineText: true,
        useHamburgerFallback: false,
        hasMeasured: true,
      };
    }

    // 2. Fold secondary helpline digits first, then compress nav spacing gradually
    if (!nextState) {
      for (const density of NAV_DENSITIES) {
        if (
          neededNavWidth(currentItems, density, false) <=
          availableForNav(density, false)
        ) {
          nextState = {
            density,
            visibleIds: allIds,
            overflowIds: [],
            showHelplineText: false,
            useHamburgerFallback: false,
            hasMeasured: true,
          };
          break;
        }
      }
    }

    // 3. Move lowest-priority items into the "More" dropdown while keeping maximum primary links visible
    if (!nextState) {
      const evictionOrder = [...currentItems]
        .map((item, index) => ({ item, index }))
        .sort((a, b) =>
          a.item.priority !== b.item.priority
            ? a.item.priority - b.item.priority
            : b.index - a.index
        )
        .map((entry) => entry.item);

      for (let evictCount = 1; evictCount < currentItems.length; evictCount++) {
        const evictedSet = new Set(
          evictionOrder.slice(0, evictCount).map((i) => i.id)
        );
        const visibleList = currentItems.filter((i) => !evictedSet.has(i.id));
        const overflowList = currentItems.filter((i) => evictedSet.has(i.id));

        for (const density of NAV_DENSITIES) {
          if (
            neededNavWidth(visibleList, density, true) <=
            availableForNav(density, false)
          ) {
            nextState = {
              density,
              visibleIds: visibleList.map((i) => i.id),
              overflowIds: overflowList.map((i) => i.id),
              showHelplineText: false,
              useHamburgerFallback: false,
              hasMeasured: true,
            };
            break;
          }
        }
        if (nextState) break;
      }
    }

    // 4. Ultimate fallback if even 1 item + More button exceeds space
    if (!nextState) {
      nextState = {
        density: "tight",
        visibleIds: [],
        overflowIds: allIds,
        showHelplineText: false,
        useHamburgerFallback: true,
        hasMeasured: true,
      };
    }

    setLayout((prev) => {
      const sameVisible =
        prev.visibleIds.length === nextState.visibleIds.length &&
        prev.visibleIds.every((v, idx) => v === nextState.visibleIds[idx]);
      const sameOverflow =
        prev.overflowIds.length === nextState.overflowIds.length &&
        prev.overflowIds.every((v, idx) => v === nextState.overflowIds[idx]);
      if (
        prev.hasMeasured &&
        prev.density === nextState.density &&
        prev.showHelplineText === nextState.showHelplineText &&
        prev.useHamburgerFallback === nextState.useHamburgerFallback &&
        sameVisible &&
        sameOverflow
      ) {
        return prev;
      }
      return nextState;
    });
  }, [hidden]);

  useIsomorphicLayoutEffect(() => {
    recomputeLayout();
  }, [recomputeLayout, recalcKey]);

  useEffect(() => {
    if (hidden || typeof window === "undefined") return;

    const scheduleRecompute = () => {
      window.requestAnimationFrame(() => recomputeLayout());
    };

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scheduleRecompute)
        : null;

    if (observer) {
      if (rowRef.current) observer.observe(rowRef.current);
      if (logoRef.current) observer.observe(logoRef.current);
      if (actionsBaseRef.current) observer.observe(actionsBaseRef.current);
    }

    window.addEventListener("resize", scheduleRecompute);

    const fontSet = document.fonts;
    if (fontSet?.ready) {
      fontSet.ready.then(scheduleRecompute).catch(() => {});
    }
    fontSet?.addEventListener?.("loadingdone", scheduleRecompute);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", scheduleRecompute);
      fontSet?.removeEventListener?.("loadingdone", scheduleRecompute);
    };
  }, [hidden, recomputeLayout]);

  return {
    rowRef,
    logoRef,
    actionsBaseRef,
    actionsPhoneSpanRef,
    phoneMeasureRef,
    setMeasureItemRef,
    setMeasureMoreRef,
    layout,
  };
}

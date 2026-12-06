"use client";

import { useEffect } from "react";

/**
 * SmartScrollHandler
 * 
 * Provides website-wide intelligent scrolling behaviors:
 * 1. Targeted horizontal mouse-wheel translation on wide tables and cards
 *    (scrolling over routine tables, attendance sheets, or tab bars scrolls the table instead of jerking the entire dashboard).
 * 2. Background scroll-locking whenever any modal/dialog is opened.
 * 3. Prevents scroll-bleed / scroll-chaining on bounded panels.
 */
export function SmartScrollHandler() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Smart horizontal wheel scrolling on overflowing tables & containers
    // Avoid calling getComputedStyle inside every wheel event to prevent forced style recalcs.
    const handleWheel = (e) => {
      if (e.ctrlKey || e.deltaY === 0 || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) {
        return;
      }

      const rawTarget = e.target;
      if (!rawTarget || typeof rawTarget.closest !== "function") return;

      // Skip form inputs, textareas, selects
      if (rawTarget.closest("textarea, input, select")) {
        return;
      }

      let container = rawTarget.closest(
        ".overflow-x-auto, .overflow-auto, [data-smart-scroll], .smart-scroll-container"
      );

      while (container && container !== document.body && container !== document.documentElement) {
        const isHorizontalScrollable = container.scrollWidth > container.clientWidth + 2;
        const isVerticalScrollable =
          (container.classList.contains("overflow-y-auto") || container.classList.contains("overflow-auto")) &&
          container.scrollHeight > container.clientHeight + 2;

        if (isHorizontalScrollable && !isVerticalScrollable) {
          const maxScrollLeft = container.scrollWidth - container.clientWidth;
          const currentLeft = container.scrollLeft;

          if ((e.deltaY > 0 && currentLeft < maxScrollLeft - 1) || (e.deltaY < 0 && currentLeft > 1)) {
            container.scrollLeft += e.deltaY;
            e.preventDefault();
            return;
          }
        }

        const parent = container.parentElement;
        container = parent
          ? parent.closest(".overflow-x-auto, .overflow-auto, [data-smart-scroll], .smart-scroll-container")
          : null;
      }
    };

    // 2. Modal Body Scroll Lock: automatically detect modal presence and lock background
    let modalCheckRaf = null;
    const updateModalScrollLock = () => {
      if (modalCheckRaf !== null) return;
      modalCheckRaf = window.requestAnimationFrame(() => {
        modalCheckRaf = null;
        const activeModal = document.querySelector('[role="dialog"], .fixed.inset-0.z-50');
        document.body.classList.toggle("modal-open", Boolean(activeModal));
      });
    };

    const observer = new MutationObserver(updateModalScrollLock);
    observer.observe(document.body, { childList: true, subtree: true });

    // Initial check
    updateModalScrollLock();

    window.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      window.removeEventListener("wheel", handleWheel);
      observer.disconnect();
      if (modalCheckRaf !== null) {
        window.cancelAnimationFrame(modalCheckRaf);
      }
      document.body.classList.remove("modal-open");
    };
  }, []);

  return null;
}

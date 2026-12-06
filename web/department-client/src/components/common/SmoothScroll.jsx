"use client";

import React, { useEffect, useMemo, useSyncExternalStore } from "react";
import { ReactLenis, useLenis } from "lenis/react";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const subscribeReducedMotion = (callback) => {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener?.("change", callback);
  return () => mq.removeEventListener?.("change", callback);
};

const getReducedMotionSnapshot = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const getReducedMotionServerSnapshot = () => false;

/**
 * Bridge component that keeps GSAP ScrollTrigger timelines and
 * parallax animations in lockstep with Lenis smooth scrolling.
 */
function LenisScrollTriggerBridge() {
  useLenis(() => {
    ScrollTrigger.update();
  });

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    // Refresh ScrollTrigger calculations after Lenis initializes and fonts settle
    const timer = setTimeout(() => {
      ScrollTrigger.refresh();
    }, 120);

    return () => {
      clearTimeout(timer);
    };
  }, []);

  return null;
}

const LENIS_OPTIONS = {
  lerp: 0.1,
  duration: 1.0,
  smoothWheel: true,
  syncTouch: false,
  wheelMultiplier: 1.0,
  touchMultiplier: 1.5,
  infinite: false,
  prevent: (node) => {
    if (!node || typeof node.closest !== "function") return false;
    // When cursor is over any scrollable element, table, modal, checklist, or sidebar,
    // let that element scroll natively instead of scrolling the whole root dashboard!
    return Boolean(
      node.hasAttribute?.("data-lenis-prevent") ||
      node.closest(
        [
          "[data-lenis-prevent]",
          "[data-scroll-container]",
          ".smart-scroll-container",
          "aside",
          "nav",
          "table",
          ".overflow-y-auto",
          ".overflow-x-auto",
          ".overflow-auto",
          '[role="dialog"]',
          ".fixed.inset-0",
          "select",
          "textarea",
          "pre",
        ].join(",")
      )
    );
  },
};

/**
 * SmoothScrollProvider integrates the modern Lenis smooth scrolling engine.
 * Normalizes scroll physics across desktop wheel scrolling while keeping
 * native touch momentum on mobile/tablet devices for 60fps+ responsiveness.
 */
export default function SmoothScrollProvider({ children }) {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  const options = useMemo(
    () => ({ ...LENIS_OPTIONS, smoothWheel: !prefersReducedMotion }),
    [prefersReducedMotion]
  );

  return (
    <ReactLenis root options={options}>
      <LenisScrollTriggerBridge />
      {children}
    </ReactLenis>
  );
}

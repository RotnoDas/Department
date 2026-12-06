"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// Import Modular Components
import { Navbar } from "@/components/navbar/Navbar";
import { Footer } from "@/components/footer/Footer";
import { HeroSection } from "@/components/landing/HeroSection";
import { NoticeMarquee } from "@/components/landing/NoticeMarquee";
import { KeyStatistics } from "@/components/landing/KeyStatistics";
import { CoreFeatures } from "@/components/landing/CoreFeatures";

import { EventsNotices } from "@/components/landing/EventsNotices";
import { HelpSupport } from "@/components/landing/HelpSupport";
import { FloatingActions } from "@/components/landing/FloatingActions";

// Register ScrollTrigger
gsap.registerPlugin(ScrollTrigger);

export default function LandingPage() {
  const containerRef = useRef(null);

  useEffect(() => {
    const mm = gsap.matchMedia();

    mm.add(
      {
        isDesktop: "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
        isMobile: "(max-width: 1023px) and (prefers-reduced-motion: no-preference)",
      },
      (context) => {
        const { isDesktop } = context.conditions;

        // 1. Initial Load Animations (Hero + Navbar)
        const tl = gsap.timeline();

        tl.fromTo(
          ".gsap-nav",
          { y: -32, opacity: 0 },
          { y: 0, opacity: 1, duration: isDesktop ? 0.9 : 0.65, ease: "expo.out", clearProps: "transform" }
        ).fromTo(
          ".gsap-hero-item",
          isDesktop
            ? { y: 50, opacity: 0, rotateX: -12 }
            : { y: 28, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            rotateX: 0,
            duration: isDesktop ? 1.05 : 0.75,
            stagger: isDesktop ? 0.12 : 0.08,
            ease: "power4.out",
            transformPerspective: isDesktop ? 1000 : undefined,
            clearProps: "transform",
          },
          "-=0.55"
        );

        // 2. Parallax Backgrounds & Subtle Scrubbed Motion (Desktop GPU only for zero mobile jank)
        if (isDesktop) {
          gsap.to(".bg-orb-1", {
            yPercent: 45,
            xPercent: -15,
            rotation: 40,
            ease: "none",
            scrollTrigger: {
              trigger: containerRef.current,
              start: "top top",
              end: "bottom top",
              scrub: 1.4,
            },
          });
          gsap.to(".bg-orb-2", {
            yPercent: -35,
            xPercent: 25,
            rotation: -40,
            ease: "none",
            scrollTrigger: {
              trigger: containerRef.current,
              start: "top top",
              end: "bottom top",
              scrub: 1.8,
            },
          });

          gsap.utils.toArray(".gsap-scrub").forEach((el) => {
            gsap.to(el, {
              y: -70,
              ease: "none",
              scrollTrigger: {
                trigger: el,
                start: "top bottom",
                end: "bottom top",
                scrub: 1,
              },
            });
          });
        }
      },
      containerRef
    );

    return () => mm.revert();
  }, []);

  return (
    <main ref={containerRef} className="min-h-screen bg-[#F8FAFC] dark:bg-[#030712] text-slate-900 dark:text-slate-100 overflow-x-clip font-sans selection:bg-indigo-100 dark:selection:bg-indigo-900/40 selection:text-indigo-900 dark:selection:text-indigo-200 relative transition-colors duration-300">
      {/* Background Dynamic Blur Gradients (GPU-composited without full-viewport backdrop-blur repaint) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-slate-50/50 dark:bg-[#030712]/90 transition-colors duration-300">
        <div className="bg-orb-1 absolute -top-[20%] -left-[10%] h-[65%] w-[65%] sm:h-[70%] sm:w-[70%] opacity-40 dark:opacity-20 will-change-transform">
          <div className="w-full h-full rounded-full bg-indigo-200 dark:bg-indigo-700 blur-[70px] sm:blur-[110px] lg:blur-[140px] animate-blob transform-gpu"></div>
        </div>
        <div className="bg-orb-2 absolute top-[10%] -right-[10%] h-[55%] w-[55%] sm:h-[60%] sm:w-[60%] opacity-40 dark:opacity-20 will-change-transform">
          <div className="w-full h-full rounded-full bg-sky-200 dark:bg-sky-800 blur-[70px] sm:blur-[110px] lg:blur-[140px] animate-blob animation-delay-2000 transform-gpu"></div>
        </div>
        <div className="hidden sm:block absolute -bottom-[20%] left-[10%] h-[65%] w-[65%] opacity-30 dark:opacity-15 will-change-transform">
          <div className="w-full h-full rounded-full bg-purple-200 dark:bg-purple-800 blur-[100px] lg:blur-[140px] animate-blob animation-delay-4000 transform-gpu"></div>
        </div>
        <div className="hidden md:block absolute top-[40%] left-[40%] h-[50%] w-[50%] opacity-30 dark:opacity-15 will-change-transform">
          <div className="w-full h-full rounded-full bg-pink-200 dark:bg-pink-800 blur-[110px] lg:blur-[140px] animate-blob animation-delay-6000 transform-gpu"></div>
        </div>
      </div>

      <div className="relative z-10 flex flex-col min-h-screen">
        <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12 pt-5 sm:pt-7 lg:pt-8 pb-14 sm:pb-20 flex-1 w-full flex flex-col gap-8 sm:gap-10 lg:gap-12">
          
          <Navbar />
          <HeroSection />
          
          <div>
            <NoticeMarquee />
          </div>

          <KeyStatistics />
          <CoreFeatures />
          <EventsNotices />
          <HelpSupport />
          
        </section>

        <Footer />
        <FloatingActions />
      </div>
    </main>
  );
}

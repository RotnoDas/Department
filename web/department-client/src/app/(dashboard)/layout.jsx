"use client";

import React, { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { authFetch } from "@/lib/api";
import { DashboardSidebar } from "@/components/dashboard/DashboardSidebar";
import { DashboardScrollToTop } from "@/components/dashboard/DashboardScrollToTop";
import Loading from "@/components/common/Loading";
import { Menu, GraduationCap, Sparkles } from "lucide-react";
import Link from "next/link";

export default function DashboardLayout({ children }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { data: sessionData, isPending } = authClient.useSession();
  const [dbUser, setDbUser] = useState(null);
  const user = sessionData?.user;
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (user?.email) {
      authFetch(`/api/users/${encodeURIComponent(user.email)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.user) setDbUser(data.user);
        })
        .catch(() => {});
    }
  }, [user?.email]);

  useEffect(() => {
    if (isPending) return;
    if (!user) {
      router.replace(`/login-required?redirect=${encodeURIComponent(pathname || "/dashboard")}`);
      return;
    }
    const current = dbUser || user;
    const resolvedRole = String(current?.role || "student").toLowerCase();
    const resolvedStatus = String(current?.status || "").toLowerCase();

    if (resolvedRole !== "admin") {
      if (resolvedStatus === "pending") {
        router.replace(`/pending?email=${encodeURIComponent(user.email || "")}`);
        return;
      }
      if (resolvedStatus === "rejected") {
        router.replace(`/rejected?email=${encodeURIComponent(user.email || "")}`);
        return;
      }
      if (pathname?.startsWith("/dashboard/admin")) {
        router.replace(resolvedRole === "teacher" ? "/dashboard/teacher" : "/dashboard/student");
        return;
      }
      if (pathname?.startsWith("/dashboard/teacher") && resolvedRole === "student") {
        router.replace("/dashboard/student");
      }
    }
  }, [isPending, user, dbUser, pathname, router]);

  React.useEffect(() => {
    const handleProfilePhotoUpdated = (e) => {
      if (e?.detail) {
        const { image, name, user: updatedUser } = e.detail;
        setDbUser((prev) => ({
          ...(prev || {}),
          ...(updatedUser || {}),
          image: image !== undefined ? image : prev?.image,
          name: name || prev?.name,
        }));
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("profile-photo-updated", handleProfilePhotoUpdated);
      return () => window.removeEventListener("profile-photo-updated", handleProfilePhotoUpdated);
    }
  }, []);

  const activeUser = dbUser ? { ...user, ...dbUser } : user;

  const isAdminRoute = pathname?.startsWith("/dashboard/admin");
  const isTeacherRoute = pathname?.startsWith("/dashboard/teacher");
  const currentRole = String(activeUser?.role || "student").toLowerCase();
  const currentStatus = String(activeUser?.status || "").toLowerCase();
  const isBlockedAccess =
    isPending ||
    !user ||
    (currentRole !== "admin" && (
      currentStatus === "pending" ||
      currentStatus === "rejected" ||
      isAdminRoute ||
      (isTeacherRoute && currentRole === "student")
    ));

  if (isBlockedAccess) {
    return (
      <Loading
        fullScreen
        text="Verifying Workspace Access..."
        subtext="Checking your department clearance and portal permissions"
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#030712] text-slate-900 dark:text-slate-100 font-sans selection:bg-indigo-100 dark:selection:bg-indigo-900/40 selection:text-indigo-900 dark:selection:text-indigo-200 relative overflow-x-clip flex flex-col lg:flex-row transition-colors duration-300">
      {/* Background Dynamic Blur Gradients (GPU-composited) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-slate-50/50 dark:bg-[#030712]/90 transition-colors duration-300">
        <div className="absolute -top-[20%] -left-[10%] h-[70%] w-[70%] opacity-30 dark:opacity-15">
          <div className="w-full h-full rounded-full bg-indigo-200 dark:bg-indigo-800 blur-[70px] sm:blur-[110px] lg:blur-[140px] animate-blob transform-gpu"></div>
        </div>
        <div className="absolute top-[10%] -right-[10%] h-[60%] w-[60%] opacity-30 dark:opacity-15">
          <div className="w-full h-full rounded-full bg-sky-200 dark:bg-sky-800 blur-[70px] sm:blur-[110px] lg:blur-[140px] animate-blob transform-gpu" style={{ animationDelay: "2s" }}></div>
        </div>
        <div className="hidden sm:block absolute -bottom-[20%] left-[10%] h-[70%] w-[70%] opacity-25 dark:opacity-10">
          <div className="w-full h-full rounded-full bg-purple-200 dark:bg-purple-800 blur-[110px] lg:blur-[140px] animate-blob transform-gpu" style={{ animationDelay: "4s" }}></div>
        </div>
      </div>

      {/* Mobile Topbar (Hidden on Admin Panel) */}
      {!isAdminRoute && (
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/10">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-200 shrink-0">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white truncate">CSE Department</span>
          </Link>
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setIsSidebarOpen(true)}
            className="p-2 -mr-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-6 h-6" />
          </button>
        </header>
      )}

      {/* Sidebar Component (Hidden on Admin Panel) */}
      {!isAdminRoute && (
        <DashboardSidebar 
          isOpen={isSidebarOpen} 
          setIsOpen={setIsSidebarOpen} 
          user={activeUser} 
          profile={dbUser || activeUser}
        />
      )}

      {/* Main Content Area (min-w-0 prevents wide tables/charts from blowing past mobile viewport width) */}
      <main id="dashboard-main-content" className={`flex-1 min-w-0 z-10 min-h-screen flex flex-col overscroll-contain transition-[padding] duration-300 ${isAdminRoute ? "" : "lg:pl-72"}`}>
        <div className={`flex-1 min-w-0 p-3 xs:p-4 sm:p-6 md:p-7 xl:p-8 w-full mx-auto ${isAdminRoute ? "max-w-[1600px]" : "max-w-[1400px]"}`}>
          {children}
        </div>
      </main>

      {/* Floating Move to Top Button (like Homepage) */}
      <DashboardScrollToTop />
    </div>
  );
}

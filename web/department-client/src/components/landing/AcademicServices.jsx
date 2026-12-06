"use client";

import { BookOpen, FileText, Beaker } from "lucide-react";

export function AcademicServices() {
  return (
    <div className="py-12 sm:py-20 lg:py-24 relative z-10">
      <div className="text-center mb-10 sm:mb-14 lg:mb-16">
        <h2 className="text-xs font-bold tracking-[0.25em] sm:tracking-[0.3em] text-indigo-600 dark:text-indigo-400 uppercase mb-3">
          Beyond the Classroom
        </h2>
        <p className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Academic Services
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
        <div className="bg-indigo-50/50 dark:bg-indigo-950/30 rounded-3xl p-6 sm:p-8 border border-indigo-100 dark:border-indigo-900/40">
          <BookOpen className="h-8 w-8 text-indigo-600 dark:text-indigo-400 mb-5 sm:mb-6" />
          <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2.5 sm:mb-3">Digital Library</h3>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">Access thousands of e-books, research papers, and previous year question banks directly from your portal.</p>
        </div>
        <div className="bg-sky-50/50 dark:bg-sky-950/30 rounded-3xl p-6 sm:p-8 border border-sky-100 dark:border-sky-900/40">
          <FileText className="h-8 w-8 text-sky-600 dark:text-sky-400 mb-5 sm:mb-6" />
          <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2.5 sm:mb-3">Thesis Management</h3>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">Streamline your final year project submissions, supervisor allocations, and progress tracking.</p>
        </div>
        <div className="bg-purple-50/50 dark:bg-purple-950/30 rounded-3xl p-6 sm:p-8 border border-purple-100 dark:border-purple-900/40">
          <Beaker className="h-8 w-8 text-purple-600 dark:text-purple-400 mb-5 sm:mb-6" />
          <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2.5 sm:mb-3">Lab Resources</h3>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">Book lab slots, access software keys, and read lab manuals before attending your practical sessions.</p>
        </div>
      </div>
    </div>
  );
}

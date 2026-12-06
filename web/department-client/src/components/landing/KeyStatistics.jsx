"use client";

import { useRef, useEffect } from "react";
import { Users, GraduationCap, Building2, Trophy } from "lucide-react";
import { motion, useInView, useMotionValue, useTransform, animate } from "framer-motion";

const STATS = [
  { label: "Active Students", value: 850, suffix: "+", icon: <Users className="h-6 w-6 text-indigo-500" /> },
  { label: "Faculty Members", value: 45, suffix: "+", icon: <GraduationCap className="h-6 w-6 text-sky-500" /> },
  { label: "Laboratories", value: 12, suffix: "", icon: <Building2 className="h-6 w-6 text-purple-500" /> },
  { label: "Research Papers", value: 200, suffix: "+", icon: <Trophy className="h-6 w-6 text-amber-500" /> },
];

function Counter({ from, to, suffix }) {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-100px" });
  const count = useMotionValue(from);
  const rounded = useTransform(count, (latest) => Math.round(latest));

  useEffect(() => {
    if (isInView) {
      animate(count, to, { duration: 2, ease: "easeOut" });
    }
  }, [count, isInView, to]);

  return (
    <div className="flex items-center justify-center">
      <motion.span ref={ref}>{rounded}</motion.span>
      <span>{suffix}</span>
    </div>
  );
}

export function KeyStatistics() {
  return (
    <div className="py-8 sm:py-12 lg:py-16 relative z-10">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 xs:gap-4 sm:gap-5 lg:gap-6">
        {STATS.map((stat, idx) => (
          <motion.div 
            key={idx} 
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ duration: 0.5, delay: idx * 0.08, ease: "easeOut" }}
            whileHover={{ y: -8, scale: 1.02 }}
            className="group flex flex-col items-center justify-center p-4 xs:p-5 sm:p-6 lg:p-8 rounded-2xl sm:rounded-3xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-md shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-none border border-white/80 dark:border-white/10 hover:shadow-[0_20px_40px_rgba(79,70,229,0.1)] dark:hover:border-indigo-500/30 transition-[box-shadow,border-color,background-color] duration-300 cursor-pointer overflow-hidden relative will-change-transform"
          >
            {/* Hover Gradient Overlay */}
            <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-purple-500/5 dark:from-indigo-500/10 dark:to-purple-500/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"></div>
            
            <div className="h-11 w-11 sm:h-14 sm:w-14 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-100 dark:border-slate-700 flex items-center justify-center mb-3 sm:mb-5 group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300 relative z-10">
              {stat.icon}
            </div>
            <h4 className="text-2xl xs:text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white mb-1 sm:mb-1.5 tracking-tight relative z-10">
              <Counter from={0} to={stat.value} suffix={stat.suffix} />
            </h4>
            <p className="text-[10px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider sm:tracking-widest text-center relative z-10 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors duration-300">
              {stat.label}
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

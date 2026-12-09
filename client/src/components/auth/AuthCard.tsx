"use client";

import { motion } from "motion/react";

export default function AuthCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className={`w-full max-w-sm rounded-xl border border-border bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-surface sm:p-8 ${className}`}
    >
      {children}
    </motion.div>
  );
}

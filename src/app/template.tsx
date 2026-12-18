"use client";

import { motion, useReducedMotion } from "framer-motion";

export default function Template({ children }: { children: React.ReactNode }) {
  const reduceMotion = useReducedMotion() ?? false;

  return (
    <motion.div
      initial={reduceMotion ? false : { y: 8, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { duration: 0.18, ease: [0.23, 1, 0.32, 1] }
      }
      className="w-full min-h-full pb-[calc(122px+env(safe-area-inset-bottom))]"
    >
      {children}
    </motion.div>
  );
}

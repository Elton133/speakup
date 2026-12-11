"use client";

import { motion } from "framer-motion";

/**
 * Re-mounts on every navigation, so each page fades in. Opacity only: a
 * transform here would become the containing block for the fixed-position
 * panels inside pages and pull them out of place.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.22, ease: "easeOut" }}>
      {children}
    </motion.div>
  );
}

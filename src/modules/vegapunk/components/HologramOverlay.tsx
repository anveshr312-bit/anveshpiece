'use client';
import { motion } from 'framer-motion';

export function HologramOverlay() {
  return (
    <motion.div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        background:
          'radial-gradient(circle at 50% 100%, rgba(111,230,255,0.06), transparent 60%)',
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 1.2 }}
    />
  );
}

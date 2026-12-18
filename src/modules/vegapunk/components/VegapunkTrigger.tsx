'use client';

import React from 'react';
import { motion } from 'framer-motion';

export function VegapunkTrigger({ onOpen }: { onOpen: () => void }) {
  return (
    <motion.button
      initial={{ opacity: 0, scale: 0.8, x: 20 }}
      animate={{ opacity: 1, scale: 1, x: 0 }}
      transition={{ type: 'spring', damping: 20, stiffness: 200, delay: 1 }}
      onClick={onOpen}
      className="fixed top-24 right-6 z-[30000] flex items-center bg-[rgba(6,9,18,0.8)] border border-[rgba(234,179,8,0.4)] h-10 rounded-full backdrop-blur-md shadow-[0_0_15px_rgba(234,179,8,0.15)] hover:bg-[rgba(234,179,8,0.2)] transition-all duration-300 ease-out group"
    >
      <div className="relative flex items-center justify-center w-10 h-10 shrink-0">
        <div className="w-2 h-2 rounded-full bg-[#eab308] animate-[pulse_2s_cubic-bezier(0.4,0,0.6,1)_infinite]" />
        <div className="absolute w-5 h-5 rounded-full border border-[#eab308] animate-[ping_2s_cubic-bezier(0,0,0.2,1)_infinite] opacity-50" />
      </div>
      <div className="overflow-hidden transition-all duration-300 ease-out max-w-0 group-hover:max-w-[120px] group-hover:pr-4 flex items-center">
        <span className="text-[#eab308] font-sans text-[10px] tracking-[0.2em] uppercase font-bold whitespace-nowrap text-shadow-[0_0_10px_rgba(234,179,8,0.5)]">
          Punk Records
        </span>
      </div>
    </motion.button>
  );
}

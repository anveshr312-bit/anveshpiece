'use client';
import { SUGGESTED_PROMPTS } from '../data/suggestedPrompts';
import { motion } from 'framer-motion';

export function SuggestedPrompts({ onPick }: { onPick: (s: string) => void }) {
  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-2 h-2 bg-pink-400 rounded-full animate-pulse shadow-[0_0_8px_rgba(244,114,182,0.8)]" />
        <span className="text-[10px] text-slate-500 uppercase tracking-[0.2em] font-bold">Experimental Data Nodes Detected</span>
        <div className="h-[2px] flex-1 bg-gradient-to-r from-pink-200 to-transparent border-t border-dashed border-white" />
      </div>
      <div className="flex flex-wrap gap-4">
        {SUGGESTED_PROMPTS.map((p, i) => (
          <motion.button
            key={p}
            initial={{ opacity: 0, scale: 0.9, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ delay: i * 0.1, type: "spring" }}
            className="group relative px-5 py-3 bg-white/70 border-2 border-white/80 hover:border-pink-300 hover:bg-pink-50 text-slate-600 hover:text-pink-600 text-[11px] md:text-xs text-left font-medium rounded-full transition-all overflow-hidden backdrop-blur-md shadow-lg hover:shadow-[0_0_20px_rgba(244,114,182,0.3)] hover:-translate-y-1"
            onClick={() => onPick(p)}
            type="button"
          >
            {/* Whimsical inner bubble */}
            <div className="absolute top-1 right-1 w-2 h-2 rounded-full bg-pink-200/50 group-hover:bg-pink-400/50 transition-colors" />
            
            {/* Hover Sweep */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700 ease-in-out pointer-events-none" />
            
            <span className="relative z-10 leading-relaxed flex items-center gap-2">
              <span className="text-pink-400 opacity-50 group-hover:opacity-100 transition-opacity">✦</span>
              {p}
            </span>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

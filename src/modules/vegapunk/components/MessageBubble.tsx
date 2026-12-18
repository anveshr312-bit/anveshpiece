'use client';
import { motion } from 'framer-motion';
import { ChatMessage } from '../lib/types';

export function MessageBubble({ msg }: { msg: ChatMessage }) {
  if (!msg) return null;
  const isUser = msg.role === 'user';
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9, y: 20, rotate: isUser ? 1 : -1 }}
      animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
      transition={{ type: "spring", stiffness: 200, damping: 20 }}
      className={`relative w-full max-w-[85%] ${isUser ? 'self-end' : 'self-start'}`}
    >
      {/* Decorative Overlapping Bubbles */}
      {!isUser && (
        <div className="absolute -top-6 -left-6 w-16 h-16 rounded-full bg-pink-300/10 mix-blend-multiply blur-xl animate-pulse" />
      )}
      {isUser && (
        <div className="absolute -bottom-8 -right-8 w-20 h-20 rounded-full bg-cyan-300/10 mix-blend-multiply blur-xl animate-pulse" />
      )}

      <div className={`p-6 md:p-8 flex flex-col gap-4 relative overflow-hidden backdrop-blur-3xl shadow-[0_20px_50px_rgba(0,0,0,0.05)]
        ${isUser 
          ? 'bg-white/70 border-4 border-white/90 rounded-[3rem] rounded-br-[1rem] text-slate-700' 
          : 'bg-gradient-to-br from-cyan-50/80 via-white/80 to-pink-50/80 border-4 border-white/90 rounded-[3rem] rounded-tl-[1rem] text-slate-800'
        }
      `}>
        {/* Soft internal "Liquid Chrome" reflections */}
        <div className="absolute inset-0 bg-gradient-to-tr from-white/40 via-transparent to-pink-100/20 pointer-events-none" />

        <div className={`flex items-center justify-between pb-3 relative z-10 border-b-2 border-dashed ${isUser ? 'border-slate-200' : 'border-pink-100'}`}>
          <div className="flex items-center gap-3">
            {!isUser && (
              <div className="w-4 h-4 rounded-full bg-gradient-to-tr from-pink-400 to-amber-300 shadow-[0_0_12px_rgba(244,114,182,0.6)] animate-spin-slow" />
            )}
            <span className={`text-[11px] font-black uppercase tracking-[0.2em] ${isUser ? 'text-slate-400' : 'text-pink-500'}`}>
              {isUser ? 'Archival Query' : 'Stella Transmission'}
            </span>
          </div>
          <span className="text-[10px] bg-white/60 px-3 py-1 rounded-full text-slate-400 font-mono tracking-widest border border-white/50 shadow-sm">
            {isUser ? 'TX-01' : 'RX-99'}
          </span>
        </div>
        
        <p className={`text-base md:text-lg leading-relaxed relative z-10 whitespace-pre-wrap font-bold tracking-tight
          ${isUser ? 'text-slate-600' : 'text-slate-700'}
        `}>
          {msg.content}
        </p>

        {/* Floating scientific particles inside bubble */}
        <div className="absolute bottom-2 right-4 flex gap-1 opacity-20">
          {[...Array(3)].map((_, i) => (
            <motion.div 
              key={i}
              className={`w-1.5 h-1.5 rounded-full ${isUser ? 'bg-cyan-400' : 'bg-pink-400'}`}
              animate={{ y: [0, -4, 0] }}
              transition={{ repeat: Infinity, duration: 2, delay: i * 0.3 }}
            />
          ))}
        </div>
      </div>
    </motion.div>
  );
}


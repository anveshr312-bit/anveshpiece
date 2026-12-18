'use client';

import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import styles from '../styles/vegapunk.module.css';
import { useVegapunkChat } from '../hooks/useVegapunkChat';
import { PortraitRenderer } from './PortraitRenderer';
import { MessageBubble } from './MessageBubble';
import { TypingIndicator } from './TypingIndicator';
import { SuggestedPrompts } from './SuggestedPrompts';

const ScientificChaos = () => {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {/* Floating Equations */}
      <motion.div 
        className="absolute top-[15%] left-[10%] text-cyan-600/10 font-mono text-2xl select-none"
        animate={{ y: [0, -20, 0], opacity: [0.1, 0.2, 0.1] }}
        transition={{ duration: 8, repeat: Infinity }}
      >
        E = mc² (Stella Mod)
      </motion.div>
      <motion.div 
        className="absolute top-[40%] right-[15%] text-pink-500/10 font-mono text-xl select-none"
        animate={{ y: [0, 20, 0], opacity: [0.1, 0.15, 0.1] }}
        transition={{ duration: 10, repeat: Infinity, delay: 2 }}
      >
        ∫ sin(x) dx = -cos(x) + C
      </motion.div>
      
      {/* Whimsical Bubbles/Nodes */}
      {[...Array(8)].map((_, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full bg-white/20 border border-white/40 backdrop-blur-sm"
          animate={{
            y: [-20, 20, -20],
            x: [-10, 10, -10],
            scale: [1, 1.1, 1],
            opacity: [0.2, 0.4, 0.2]
          }}
          transition={{
            duration: 5 + i * 2,
            repeat: Infinity,
            delay: i * 0.5,
            ease: 'easeInOut'
          }}
          style={{
            width: 20 + (i % 4) * 30,
            height: 20 + (i % 4) * 30,
            left: `${10 + i * 12}%`,
            top: `${20 + (i % 3) * 25}%`,
          }}
        />
      ))}

      {/* Orbiting Particles */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full">
        {[...Array(4)].map((_, i) => (
          <motion.div
            key={`orbit-${i}`}
            className="absolute border border-dashed border-cyan-400/10 rounded-full"
            animate={{ rotate: 360 }}
            transition={{ duration: 20 + i * 10, repeat: Infinity, ease: 'linear' }}
            style={{
              width: 400 + i * 200,
              height: 400 + i * 200,
              left: '50%',
              top: '50%',
              marginLeft: -(200 + i * 100),
              marginTop: -(200 + i * 100),
            }}
          />
        ))}
      </div>
    </div>
  );
};

export function VegapunkTerminal({ open, onClose }: { open: boolean; onClose: () => void }) {

  const { messages, isLoading, error, portrait, sendMessage } = useVegapunkChat();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[30001] flex items-center justify-center p-2 md:p-8 overflow-hidden font-sans">
          {/* Backdrop Blur - Soft White/Pinkish */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-[#fff5f7]/20 backdrop-blur-2xl z-0"
            onClick={onClose}
          />
          
          {/* Environmental Background: Living Laboratory Chaos */}
          <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden select-none">
            {/* Base Lab Image with Bright Overlay */}
            <img 
              src="/vegapunk/environment/lab.jpg" 
              alt="Lab" 
              className="absolute inset-0 w-full h-full object-cover opacity-15 mix-blend-multiply brightness-150 saturate-50"
            />
            
            {/* Ambient Egghead Gradients */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,192,203,0.15)_0%,transparent_50%)]" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_80%,rgba(111,230,255,0.15)_0%,transparent_60%)]" />
            
            {/* Controlled Chaos: Floating Elements */}
            <ScientificChaos />
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 30, rotate: -1 }}
            animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 30, rotate: 1 }}
            transition={{ type: 'spring', damping: 20, stiffness: 120 }}
            className="relative z-10 w-full max-w-7xl h-[95dvh] md:h-full md:max-h-[90vh] flex flex-col md:flex-row gap-4 md:gap-8 p-4"
          >
            {/* LEFT SIDE: Vegapunk's Lab Pod (Asymmetric) */}
            <div className="w-full md:w-[45%] lg:w-[500px] flex flex-col relative shrink-0">
              <motion.div 
                className="relative flex-1 bg-white/40 backdrop-blur-3xl rounded-[4rem] rounded-tr-[1rem] border-4 border-white/80 shadow-[0_32px_64px_rgba(255,192,203,0.15)] overflow-hidden p-8 flex flex-col"
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
              >
                {/* Pod Glows */}
                <div className="absolute -top-20 -left-20 w-64 h-64 bg-pink-200/20 blur-[100px] rounded-full" />
                <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-cyan-200/20 blur-[100px] rounded-full" />
                
                {/* Header Info */}
                <div className="flex justify-between items-start z-10 mb-6">
                  <div className="bg-white/80 backdrop-blur-md px-6 py-2 rounded-full shadow-sm border border-pink-100/50 flex items-center gap-3">
                    <div className="w-3 h-3 rounded-full bg-pink-400 animate-pulse" />
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-widest">Archive Core v0.8.4</span>
                  </div>
                  <button 
                    onClick={onClose}
                    className="w-12 h-12 bg-white/80 backdrop-blur-md rounded-full shadow-sm flex items-center justify-center text-slate-400 hover:text-pink-500 hover:scale-110 transition-all border border-pink-100/50"
                  >
                    ✕
                  </button>
                </div>

                {/* Portrait Container with Orbitals */}
                <div className="flex-1 relative flex items-center justify-center z-10">
                  <div className="absolute inset-0 pointer-events-none">
                    {/* Orbiting Molecules/Nodes */}
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full">
                      {[...Array(6)].map((_, i) => (
                        <motion.div
                          key={i}
                          className="absolute w-2 h-2 rounded-full bg-cyan-400/40"
                          animate={{
                            rotate: 360,
                            scale: [1, 1.2, 1],
                          }}
                          transition={{
                            rotate: { duration: 15 + i * 5, repeat: Infinity, ease: 'linear' },
                            scale: { duration: 2, repeat: Infinity, delay: i * 0.5 }
                          }}
                          style={{
                            width: 6 + (i % 3) * 4,
                            height: 6 + (i % 3) * 4,
                            left: '50%',
                            top: '50%',
                            transformOrigin: `${120 + i * 20}px 0`
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  
                  <div className="w-full max-w-[340px] aspect-square relative flex items-center justify-center">
                    <PortraitRenderer state={portrait} blink={true} />
                  </div>
                </div>

                {/* Scientific Motifs at bottom */}
                <div className="mt-8 bg-white/60 backdrop-blur-md rounded-[2.5rem] p-6 border border-white/80 shadow-inner z-10">
                  <div className="flex flex-col gap-4">
                    <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 tracking-widest uppercase">
                      <span>Neural Computation</span>
                      <span className="text-cyan-500">Processing...</span>
                    </div>
                    <div className="h-3 bg-slate-100/50 rounded-full overflow-hidden border border-white/20">
                      <motion.div 
                        className="h-full bg-gradient-to-r from-pink-300 via-cyan-300 to-amber-200"
                        animate={{ width: isLoading ? '70%' : '100%' }}
                        transition={{ duration: 1, repeat: isLoading ? Infinity : 0, repeatType: 'reverse' }}
                      />
                    </div>
                    <div className="flex gap-2">
                      <div className="px-3 py-1 bg-white/40 rounded-full text-[9px] font-mono text-slate-400">ID: STELLA-01</div>
                      <div className="px-3 py-1 bg-white/40 rounded-full text-[9px] font-mono text-slate-400">LOC: EGGHEAD-6</div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* RIGHT SIDE: Archives & Transmissions (Overlapping) */}
            <div className="flex-1 flex flex-col relative min-w-0">
              {/* Archive Feed */}
              <div 
                ref={scrollRef}
                className="flex-1 overflow-y-auto px-4 md:px-8 py-10 flex flex-col gap-10 scrollbar-hide z-10 mask-image-b-fade"
              >
                {messages.length === 0 && !isLoading && (
                  <div className="mt-auto pl-6">
                    <motion.div 
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="mb-8"
                    >
                      <h3 className="text-2xl font-bold text-slate-700 mb-2 font-display">Archival Retrieval Ready.</h3>
                      <p className="text-slate-500 text-sm leading-relaxed max-w-sm">
                        Accessing the forbidden knowledge of the Great Kingdom... or perhaps just my portfolio details?
                      </p>
                    </motion.div>
                    <SuggestedPrompts onPick={sendMessage} />
                  </div>
                )}

                {messages.map((msg) => (
                  <MessageBubble key={msg.id} msg={msg} />
                ))}

                {isLoading && (
                  <div className="self-start ml-4">
                    <div className="bg-white/80 backdrop-blur-xl px-8 py-5 rounded-[2rem] rounded-tl-none border-2 border-white shadow-xl flex items-center gap-4">
                      <div className="flex gap-1.5">
                        <motion.span className="w-2 h-2 bg-pink-400 rounded-full" animate={{ scale: [1, 1.5, 1] }} transition={{ repeat: Infinity, duration: 1 }} />
                        <motion.span className="w-2 h-2 bg-cyan-400 rounded-full" animate={{ scale: [1, 1.5, 1] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} />
                        <motion.span className="w-2 h-2 bg-amber-400 rounded-full" animate={{ scale: [1, 1.5, 1] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} />
                      </div>
                      <span className="text-sm font-bold text-slate-600 uppercase tracking-widest italic">Calculating Hypotheses...</span>
                    </div>
                  </div>
                )}
                {error && (
                  <div className="bg-red-50/80 backdrop-blur-md px-6 py-4 rounded-2xl border-2 border-red-100 text-red-500 text-sm font-bold shadow-lg ml-4">
                    ⚠ ARCHIVE INSTABILITY: {error}
                  </div>
                )}
              </div>

              {/* Transmit Console (Bubble/Reactor Visual) */}
              <div className="relative shrink-0 p-4 md:p-6 z-20">
                <div className="absolute -top-10 left-1/2 -translate-x-1/2 w-[120%] h-32 bg-white/20 blur-3xl pointer-events-none" />
                
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    const msg = fd.get('msg') as string;
                    if (msg) {
                      sendMessage(msg);
                      e.currentTarget.reset();
                    }
                  }}
                  className="relative bg-white/80 backdrop-blur-3xl rounded-[3rem] border-4 border-white shadow-[0_20px_50px_rgba(0,0,0,0.05)] p-4 flex items-center gap-4 group transition-all focus-within:shadow-[0_20px_60px_rgba(111,230,255,0.2)]"
                >
                  <div className="absolute -left-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-pink-400 rounded-full border-4 border-white shadow-md z-10 group-focus-within:animate-ping opacity-20" />
                  
                  <input 
                    type="text" 
                    name="msg"
                    placeholder="Enter archival query..." 
                    className="flex-1 bg-transparent border-none outline-none text-slate-700 placeholder-slate-400 font-bold px-4 py-3 text-lg"
                    autoComplete="off"
                    disabled={isLoading}
                  />
                  
                  <button 
                    type="submit"
                    disabled={isLoading}
                    className="bg-gradient-to-br from-cyan-400 to-cyan-500 hover:from-pink-400 hover:to-pink-500 text-white font-bold px-10 py-4 rounded-full uppercase tracking-widest shadow-lg hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:grayscale"
                  >
                    Transmit
                  </button>
                </form>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

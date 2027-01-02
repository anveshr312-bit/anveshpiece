'use client';
import React, { useEffect } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { PortraitState } from '../lib/types';
import styles from '../styles/vegapunk.module.css';

const STATE_IMAGES: Record<PortraitState, string> = {
  idle: '/vegapunk/portraits/vegapunk-idle.webp',
  thinking: '/vegapunk/portraits/vegapunk-thinking.webp',
  explaining: '/vegapunk/portraits/serious-vegapunk-explaning.webp',
  excited: '/vegapunk/portraits/happy-vegapunk.webp',
  serious: '/vegapunk/portraits/vegapunk-angry.webp',
  pointing: '/vegapunk/portraits/vegapunk-saying.webp',
  shocked: '/vegapunk/portraits/shocking-vegapunk.webp',
  solving: '/vegapunk/portraits/vegapunk-solving-equation.webp',
  floating: '/vegapunk/portraits/normal-vegapunk-flying.webp',
};

// Preload critical images on mount
export function PortraitRenderer({ state, blink }: { state: PortraitState; blink: boolean }) {
  const [mousePos, setMousePos] = React.useState({ x: 0, y: 0 });

  useEffect(() => {
    Object.values(STATE_IMAGES).forEach((src) => {
      const img = new window.Image();
      img.src = src;
    });

    const handleMouseMove = (e: MouseEvent) => {
      const { clientX, clientY } = e;
      const x = (clientX / window.innerWidth - 0.5) * 20;
      const y = (clientY / window.innerHeight - 0.5) * 20;
      setMousePos({ x, y });
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const activeSrc = STATE_IMAGES[state] || STATE_IMAGES.idle;

  return (
    <div className="relative w-full h-full">
      {/* Dynamic blink and floating animation container */}
      <motion.div
        animate={{
          y: state === 'floating' || state === 'idle' ? [0, -12, 0] : mousePos.y * 0.5,
          rotate: state === 'floating' || state === 'idle' ? [-1, 1, -1] : 0,
          x: mousePos.x * 0.5,
        }}
        transition={{
          y: { duration: 5, repeat: Infinity, ease: 'easeInOut' },
          rotate: { duration: 7, repeat: Infinity, ease: 'easeInOut' },
          x: { type: 'spring', damping: 30, stiffness: 200 },
        }}
        className="w-full h-full relative"
      >
        {/* Subtle holographic glow behind head */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2/3 h-2/3 bg-pink-400/20 blur-[60px] rounded-full z-0" />

        <AnimatePresence mode="popLayout">
          <motion.div
            key={state}
            initial={{ opacity: 0, scale: 0.9, filter: 'blur(10px)' }}
            animate={{ 
              opacity: 1, 
              scale: 1, 
              filter: 'blur(0px)',
            }}
            exit={{ opacity: 0, scale: 1.1, filter: 'blur(10px)' }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="absolute inset-0 z-10"
          >
            {/* Eye tracking layer (subtle shift of the portrait itself) */}
            <motion.div
              animate={{ 
                x: mousePos.x * 0.2,
                y: mousePos.y * 0.2,
              }}
              transition={{ type: 'spring', damping: 40, stiffness: 150 }}
              className="w-full h-full relative"
            >
              <Image
                src={activeSrc}
                alt={`Vegapunk ${state}`}
                fill
                className={`object-contain ${blink ? 'opacity-90' : 'opacity-100'} transition-opacity duration-75 drop-shadow-[0_20px_50px_rgba(255,192,203,0.3)]`}
                sizes="(max-width: 860px) 100vw, 400px"
                priority
              />
            </motion.div>
          </motion.div>
        </AnimatePresence>

        {/* Floating experimental particles */}
        {[...Array(3)].map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-1.5 h-1.5 bg-cyan-400 rounded-full shadow-[0_0_8px_rgba(34,211,238,0.8)]"
            animate={{
              x: [0, 40, 0],
              y: [0, -60, 0],
              opacity: [0, 1, 0]
            }}
            transition={{
              duration: 3 + i,
              repeat: Infinity,
              delay: i * 1,
              ease: 'easeInOut'
            }}
            style={{
              left: `${30 + i * 20}%`,
              top: '80%'
            }}
          />
        ))}
      </motion.div>
    </div>
  );
}


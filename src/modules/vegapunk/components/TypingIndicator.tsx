'use client';
import { motion } from 'framer-motion';
import styles from '../styles/vegapunk.module.css';

export function TypingIndicator() {
  return (
    <div className={`${styles.msg} ${styles.msgAssistant}`}>
      <span className={styles.msgRole}>Stella // Punk Records</span>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            className="w-3 h-3 border-2 border-t-transparent border-[#eab308] rounded-full"
          />
          <span className="text-[10px] uppercase tracking-widest text-[#eab308] animate-pulse">
            Retrieving from Punk Records...
          </span>
        </div>
        <div className="w-full h-1 bg-[rgba(234,179,8,0.1)] rounded overflow-hidden">
          <motion.div
            animate={{ x: ['-100%', '100%'] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
            className="w-1/2 h-full bg-[#eab308]"
          />
        </div>
      </div>
    </div>
  );
}

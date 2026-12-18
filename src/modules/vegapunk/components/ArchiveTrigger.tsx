'use client';
import { motion } from 'framer-motion';
import styles from '../styles/vegapunk.module.css';

export function ArchiveTrigger({ onClick }: { onClick: () => void }) {
  return (
    <motion.button
      className={styles.trigger}
      onClick={onClick}
      type="button"
      whileTap={{ scale: 0.96 }}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.4 }}
      aria-label="Open Vegapunk Archive"
    >
      <span className={styles.triggerDot} />
      Vegapunk
    </motion.button>
  );
}

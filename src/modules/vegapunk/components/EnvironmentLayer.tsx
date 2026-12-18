'use client';
import { motion } from 'framer-motion';
import styles from '../styles/vegapunk.module.css';

export function EnvironmentLayer() {
  return (
    <div className={styles.environment}>
      <div className={styles.gridLines} />
      <div className={styles.scanline} />
      <motion.div
        className={styles.dataPanel}
        style={{ top: '8%', left: '4%' }}
        initial={{ opacity: 0, x: -10 }}
        animate={{ opacity: 0.8, x: 0 }}
        transition={{ delay: 0.6 }}
      >
        ARCHIVE: vega_punk//
        <br />
        STATUS: ONLINE
      </motion.div>
      <motion.div
        className={styles.dataPanel}
        style={{ top: '12%', right: '4%' }}
        initial={{ opacity: 0, x: 10 }}
        animate={{ opacity: 0.8, x: 0 }}
        transition={{ delay: 0.8 }}
      >
        SAT: STELLA
        <br />
        CHANNEL: 06
      </motion.div>
      <motion.div
        className={styles.dataPanel}
        style={{ bottom: '6%', left: '6%' }}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 0.7, y: 0 }}
        transition={{ delay: 1.0 }}
      >
        LAB :: EGGHEAD-7
      </motion.div>
    </div>
  );
}

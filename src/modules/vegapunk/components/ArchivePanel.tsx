'use client';
import { motion } from 'framer-motion';
import { useVegapunkChat } from '../hooks/useVegapunkChat';
import { PortraitDisplay } from './PortraitDisplay';
import { EnvironmentLayer } from './EnvironmentLayer';
import { HologramOverlay } from './HologramOverlay';
import { ChatWindow } from './ChatWindow';
import styles from '../styles/vegapunk.module.css';

interface Props {
  onClose: () => void;
}

export function ArchivePanel({ onClose }: Props) {
  const { messages, isLoading, error, portrait, sendMessage, reset } =
    useVegapunkChat();

  return (
    <motion.div
      className={styles.root}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
      role="dialog"
      aria-modal="true"
      aria-label="Vegapunk Archive"
    >
      <div className={styles.backdrop} onClick={onClose} />
      <EnvironmentLayer />
      <HologramOverlay />

      <motion.div
        className={styles.panel}
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <aside className={styles.sidebar}>
          <div className={styles.brand}>
            <span className={styles.brandDot} />
            <div>
              <div className={styles.brandTitle}>Vegapunk Archive</div>
              <div className={styles.brandSub}>Stella satellite · v1.0</div>
            </div>
          </div>

          <PortraitDisplay state={portrait} />

          <div className={styles.statusRow}>
            <span className={styles.statusPulse} />
            {portrait === 'thinking' ? 'Processing…' : 'Listening'}
          </div>

          <div style={{ marginTop: 'auto', fontSize: 12, color: '#b8cbe0', lineHeight: 1.7 }}>
            Knowledge layer: Anvesh Rathore archive.
            <br />
            Outside-scope queries will be politely refused.
          </div>

          <button
            className={styles.iconBtn}
            onClick={onClose}
            type="button"
            style={{ alignSelf: 'flex-start' }}
          >
            Close Archive
          </button>
        </aside>

        <ChatWindow
          messages={messages}
          isLoading={isLoading}
          error={error}
          onSend={sendMessage}
          onReset={reset}
        />
      </motion.div>
    </motion.div>
  );
}

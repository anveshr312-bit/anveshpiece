'use client';
import { motion } from 'framer-motion';
import Image from 'next/image';
import { useState } from 'react';
import { PortraitState } from '../lib/types';
import { usePortraitState } from '../hooks/usePortraitState';
import styles from '../styles/vegapunk.module.css';

interface Props {
  state: PortraitState;
}

const PORTRAIT_PATHS: Record<PortraitState, string> = {
  idle: '/vegapunk/portraits/idle.png',
  thinking: '/vegapunk/portraits/thinking.png',
  explaining: '/vegapunk/portraits/explaining.png',
  excited: '/vegapunk/portraits/excited.png',
  serious: '/vegapunk/portraits/serious.png',
  pointing: '/vegapunk/portraits/pointing.png',
  shocked: '/vegapunk/portraits/idle.png',
  solving: '/vegapunk/portraits/thinking.png',
  floating: '/vegapunk/portraits/idle.png',
};

export function PortraitDisplay({ state }: Props) {
  const { state: active, blink } = usePortraitState(state);
  const [errored, setErrored] = useState<Record<string, boolean>>({});
  const src = PORTRAIT_PATHS[active];
  const isMissing = errored[src];

  return (
    <div className={styles.portraitFrame}>
      <div className={styles.hologramRing} />
      <motion.div
        animate={{
          y: [0, -6, 0],
          scaleY: blink ? 0.94 : 1,
        }}
        transition={{
          y: { duration: 4, repeat: Infinity, ease: 'easeInOut' },
          scaleY: { duration: 0.14 },
        }}
        style={{ position: 'absolute', inset: 0 }}
      >
        {!isMissing ? (
          <Image
            src={src}
            alt={`Vegapunk ${active}`}
            fill
            sizes="320px"
            className={styles.portraitImg}
            onError={() => setErrored((p) => ({ ...p, [src]: true }))}
            priority={active === 'idle'}
          />
        ) : (
          <div className={styles.portraitPlaceholder}>
            <div style={{ textAlign: 'center', lineHeight: 1.8 }}>
              <div style={{ fontSize: 24, marginBottom: 8 }}>⌬</div>
              VEGAPUNK
              <br />
              [{active}]
              <br />
              <span style={{ fontSize: 9, opacity: 0.5 }}>portrait placeholder</span>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}

'use client';
import { useEffect, useState } from 'react';
import { PortraitState } from '../lib/types';

export function usePortraitState(active: PortraitState) {
  const [state, setState] = useState<PortraitState>(active);

  useEffect(() => {
    setState(active);
  }, [active]);

  const [blink, setBlink] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      const delay = 2500 + Math.random() * 3500;
      t = setTimeout(() => {
        setBlink(true);
        setTimeout(() => setBlink(false), 140);
        loop();
      }, delay);
    };
    loop();
    return () => clearTimeout(t);
  }, []);

  return { state, blink };
}

'use client';
import { AnimatePresence } from 'framer-motion';
import dynamic from 'next/dynamic';
import { useArchiveOpen } from '../hooks/useArchiveOpen';
import { ArchiveTrigger } from './ArchiveTrigger';

const ArchivePanel = dynamic(
  () => import('./ArchivePanel').then((m) => m.ArchivePanel),
  { ssr: false }
);

interface Props {
  showTrigger?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function VegapunkArchive({
  showTrigger = true,
  open: controlledOpen,
  onOpenChange,
}: Props) {
  const { open, setOpen } = useArchiveOpen(false);

  const isOpen = controlledOpen ?? open;
  const setIsOpen = (v: boolean) => {
    onOpenChange?.(v);
    setOpen(v);
  };

  return (
    <>
      {showTrigger && !isOpen && <ArchiveTrigger onClick={() => setIsOpen(true)} />}
      <AnimatePresence>
        {isOpen && <ArchivePanel onClose={() => setIsOpen(false)} />}
      </AnimatePresence>
    </>
  );
}

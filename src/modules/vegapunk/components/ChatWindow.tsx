'use client';
import { useEffect, useRef, useState, KeyboardEvent } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ChatMessage } from '../lib/types';
import { MessageBubble } from './MessageBubble';
import { TypingIndicator } from './TypingIndicator';
import { SuggestedPrompts } from './SuggestedPrompts';
import styles from '../styles/vegapunk.module.css';

interface Props {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  onSend: (text: string) => void;
  onReset: () => void;
}

export function ChatWindow({
  messages,
  isLoading,
  error,
  onSend,
  onReset,
}: Props) {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, isLoading]);

  const handleSend = () => {
    if (!input.trim() || isLoading) return;
    onSend(input);
    setInput('');
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className={styles.main}>
      <div className={styles.header}>
        <div className={styles.headerTitle}>Archive Console</div>
        <div className={styles.headerActions}>
          <button
            className={styles.iconBtn}
            onClick={onReset}
            type="button"
            disabled={!messages.length}
          >
            Reset
          </button>
        </div>
      </div>

      <div className={styles.messages} ref={scrollRef}>
        {messages.length === 0 && (
          <div className={styles.empty}>
            <div className={styles.emptyTitle}>Stella satellite online</div>
            *adjusts holographic monocle* — query the archive about Anvesh
            Rathore's work, thinking, projects, or design philosophy. The
            satellite is listening.
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <MessageBubble key={m.id} msg={m} />
          ))}
        </AnimatePresence>

        {isLoading && <TypingIndicator />}
      </div>

      {error && <div className={styles.errorBanner}>{error}</div>}

      {messages.length === 0 && (
        <SuggestedPrompts onPick={(s) => onSend(s)} />
      )}

      <div className={styles.composer}>
        <textarea
          className={styles.input}
          rows={1}
          placeholder="Transmit your query…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKey}
          disabled={isLoading}
        />
        <button
          className={styles.sendBtn}
          onClick={handleSend}
          disabled={!input.trim() || isLoading}
          type="button"
        >
          Transmit
        </button>
      </div>
    </div>
  );
}

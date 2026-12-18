'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatMessage, PortraitState } from '../lib/types';

const STORAGE_KEY = 'vegapunk:conversation:v1';

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function useVegapunkChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [portrait, setPortrait] = useState<PortraitState>('idle');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setMessages(parsed.filter(Boolean));
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {}
  }, [messages]);

  const detectExpression = (text: string): PortraitState => {
    const t = text.toLowerCase();
    if (/quasar|wonderful|brilliant|fascinating exper|breakthrough/.test(t))
      return 'excited';
    if (/shocking|impossible|what\?!|unexpected/.test(t))
      return 'shocked';
    if (/calculate|equation|process|logic|analyzing/.test(t))
      return 'solving';
    if (/insufficient|cannot|refuse|outside the scope|ethics|failure/.test(t))
      return 'serious';
    if (/note that|specifically|consider|because|therefore/.test(t))
      return 'explaining';
    if (/let me|first|point|here/.test(t)) return 'pointing';
    if (/transmit|cloud|network|signal|hover/.test(t)) return 'floating';
    return 'idle';
  };

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isLoading) return;

      setError(null);
      setPortrait('thinking');

      const userMsg: ChatMessage = {
        id: uid(),
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
      };

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setIsLoading(true);

      abortRef.current?.abort();
      abortRef.current = new AbortController();

      try {
        const res = await fetch('/api/vegapunk/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            history: messages.slice(-8),
          }),
          signal: abortRef.current.signal,
        });

        let data: any = {};
        let reply: string = 'Current records are insufficient to accurately infer that. I am transmitting the error to the main base and notifying the captain for clarification.';

        try {
          const text = await res.text();
          try {
            data = JSON.parse(text);
            if (data.reply) reply = data.reply;
            if (data.error) console.error("Vegapunk API Error:", data.error, data.detail);
          } catch (e) {
            console.error("Vegapunk API returned non-JSON:", text);
          }
        } catch (e) {
          // Could not read text
        }

        const aiMsg: ChatMessage = {
          id: uid(),
          role: 'assistant',
          content: reply,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, aiMsg]);
        setPortrait(detectExpression(reply));

        setTimeout(() => setPortrait('idle'), 5000);
      } catch (e: unknown) {
        if ((e as Error)?.name === 'AbortError') return;
        // Fatal network/abort error
        setError('Signal lost. Transmission interrupted.');
        setPortrait('serious');
      } finally {
        setIsLoading(false);
      }
    },
    [messages, isLoading]
  );

  const reset = useCallback(() => {
    setMessages([]);
    setError(null);
    setPortrait('idle');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }, []);

  return { messages, isLoading, error, portrait, sendMessage, reset };
}

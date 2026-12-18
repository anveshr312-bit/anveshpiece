export type ChatRole = 'user' | 'assistant' | 'system';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  timestamp: number;
}

export type PortraitState =
  | 'idle'
  | 'thinking'
  | 'explaining'
  | 'excited'
  | 'serious'
  | 'pointing'
  | 'shocked'
  | 'solving'
  | 'floating';

export interface KBChunk {
  id: string;
  file: string;
  heading: string;
  content: string;
  tokens: string[];
}

export interface RetrievalResult {
  chunk: KBChunk;
  score: number;
}

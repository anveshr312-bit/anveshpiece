import { KBChunk, RetrievalResult } from './types';
import { loadKB } from './kb-loader';

const STOPWORDS = new Set([
  'the','a','an','and','or','but','of','to','in','on','for','with','is','are',
  'this','that','these','those','it','as','at','by','from','what','how','why',
  'when','where','who','which','also','can','will','would','should','could',
  'about','into','than','then','so','not','no','yes','just','more','most',
]);

function tokenize(q: string): string[] {
  return q
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

export function retrieve(query: string, topK = 5): RetrievalResult[] {
  const kb = loadKB();
  if (!kb.length) return [];

  const qTokens = tokenize(query);
  if (!qTokens.length) return [];

  const qSet = new Set(qTokens);

  const FILE_PRIORS: Record<string, number> = {
    'response-style.txt': 1.4,
    'conversation-boundaries.txt': 1.3,
    'faq.txt': 1.25,
    'about-anvesh.txt': 1.2,
    'design-philosophy.txt': 1.15,
    'engineering-mindset.txt': 1.15,
    'problem-solving.txt': 1.15,
    'decision-patterns.txt': 1.1,
    'portfolio-tech.txt': 1.1,
    'portfolio-lore.txt': 1.05,
  };

  const scored: RetrievalResult[] = kb.map((chunk) => {
    let score = 0;
    for (const t of chunk.tokens) {
      if (qSet.has(t)) score += 1;
    }
    const headingTokens = tokenize(chunk.heading);
    for (const t of headingTokens) if (qSet.has(t)) score += 2;

    score *= FILE_PRIORS[chunk.file] ?? 1.0;
    score = score / Math.sqrt(chunk.tokens.length + 10);

    return { chunk, score };
  });

  return scored
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

export function getCoreContext(): KBChunk[] {
  const kb = loadKB();
  return kb.filter((c) =>
    ['response-style.txt', 'conversation-boundaries.txt'].includes(c.file)
  );
}

import fs from 'fs';
import path from 'path';
import { KBChunk } from './types';

let CACHE: KBChunk[] | null = null;

const STOPWORDS = new Set([
  'the','a','an','and','or','but','if','of','to','in','on','for','with','is',
  'are','was','were','be','been','being','this','that','these','those','it',
  'its','as','at','by','from','he','she','they','his','her','their','i','you',
  'we','our','us','do','does','did','have','has','had','what','how','why',
  'when','where','who','which','also','can','will','would','should','could',
  'about','into','than','then','so','not','no','yes','just','more','most','some',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

function parseKB(raw: string): KBChunk[] {
  const chunks: KBChunk[] = [];
  const fileBlocks = raw.split(/={60,}\nFILE: /g).slice(1);

  fileBlocks.forEach((block, fIdx) => {
    const firstLine = block.split('\n')[0].trim();
    const fileName = firstLine.replace(/\.txt.*/, '.txt');
    const body = block.split('\n').slice(2).join('\n');

    const sections = body
      .split(/\n\n(?=[A-Z][A-Z0-9 \-_/]{3,}\n)/g)
      .map((s) => s.trim())
      .filter(Boolean);

    sections.forEach((section, sIdx) => {
      const lines = section.split('\n');
      const heading =
        lines[0].length < 80 && lines[0] === lines[0].toUpperCase()
          ? lines[0].trim()
          : fileName.replace('.txt', '').toUpperCase();
      const content = section;
      if (content.length < 40) return;

      chunks.push({
        id: `${fIdx}-${sIdx}`,
        file: fileName,
        heading,
        content,
        tokens: tokenize(content),
      });
    });
  });

  return chunks;
}

export function loadKB(): KBChunk[] {
  if (CACHE) return CACHE;

  const kbPath = path.join(
    process.cwd(),
    'vegapunk',
    'vegapunk_kb.txt'
  );

  if (!fs.existsSync(kbPath)) {
    console.warn('[Vegapunk] KB file not found at', kbPath);
    CACHE = [];
    return CACHE;
  }

  const raw = fs.readFileSync(kbPath, 'utf-8');
  CACHE = parseKB(raw);
  return CACHE;
}

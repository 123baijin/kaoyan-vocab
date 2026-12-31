import type { PhraseCategory, WordDeepDive, WordPhraseItem } from '../types';

const DEEP_DIVE_START = '<!--KV_DEEP_DIVE_JSON-->';
const DEEP_DIVE_END = '<!--/KV_DEEP_DIVE_JSON-->';
const PHRASES_START = '<!--KV_PHRASES_JSON-->';
const PHRASES_END = '<!--/KV_PHRASES_JSON-->';

export function extractPlainMnemonic(raw?: string | null): string {
  if (!raw) return '';
  const startIdx = raw.indexOf(DEEP_DIVE_START);
  if (startIdx === -1) return raw.trim();
  const endIdx = raw.indexOf(DEEP_DIVE_END, startIdx);
  if (endIdx === -1) return raw.slice(0, startIdx).trim();
  const before = raw.slice(0, startIdx);
  const after = raw.slice(endIdx + DEEP_DIVE_END.length);
  return `${before}\n${after}`.replace(/\n{3,}/g, '\n\n').trim();
}

export function extractDeepDive(raw?: string | null): WordDeepDive | null {
  if (!raw) return null;
  const startIdx = raw.indexOf(DEEP_DIVE_START);
  if (startIdx === -1) return null;
  const endIdx = raw.indexOf(DEEP_DIVE_END, startIdx);
  if (endIdx === -1) return null;
  const jsonStr = raw.slice(startIdx + DEEP_DIVE_START.length, endIdx).trim();
  try {
    const parsed = JSON.parse(jsonStr) as Partial<WordDeepDive>;
    if (!parsed.originStory && (!parsed.family || parsed.family.length === 0)) {
      return null;
    }
    return {
      coreRoot: String(parsed.coreRoot || '').trim(),
      rootMeaning: String(parsed.rootMeaning || '').trim(),
      originStory: String(parsed.originStory || '').trim(),
      meaningEvolution: String(parsed.meaningEvolution || '').trim(),
      family: Array.isArray(parsed.family)
        ? parsed.family
            .filter((f) => f && typeof f.word === 'string' && f.word.trim())
            .map((f) => ({
              word: f.word.trim(),
              breakdown: f.breakdown ? String(f.breakdown).trim() : '',
              meaning: String(f.meaning || '').trim(),
            }))
        : [],
      updatedAt: parsed.updatedAt ? String(parsed.updatedAt) : undefined,
    };
  } catch {
    return null;
  }
}

export function mergePlainMnemonic(
  existingRaw: string | null | undefined,
  newPlain: string
): string {
  const existingDive = extractDeepDive(existingRaw);
  const cleanPlain = newPlain.trim();
  if (!existingDive) return cleanPlain;
  const block = `${DEEP_DIVE_START}${JSON.stringify(existingDive)}${DEEP_DIVE_END}`;
  return cleanPlain ? `${cleanPlain}\n\n${block}` : block;
}

export function mergeDeepDive(
  existingRaw: string | null | undefined,
  deepDive: WordDeepDive
): string {
  const plain = extractPlainMnemonic(existingRaw);
  const block = `${DEEP_DIVE_START}${JSON.stringify(deepDive)}${DEEP_DIVE_END}`;
  return plain ? `${plain}\n\n${block}` : block;
}

export function extractBookPhrasesRaw(raw?: string | null): string {
  if (!raw) return '';
  const startIdx = raw.indexOf(PHRASES_START);
  if (startIdx === -1) return raw.trim();
  const endIdx = raw.indexOf(PHRASES_END, startIdx);
  if (endIdx === -1) return raw.slice(0, startIdx).trim();
  const before = raw.slice(0, startIdx);
  const after = raw.slice(endIdx + PHRASES_END.length);
  return `${before}\n${after}`.trim();
}

export function extractAiPhrases(raw?: string | null): WordPhraseItem[] {
  if (!raw) return [];
  const startIdx = raw.indexOf(PHRASES_START);
  if (startIdx === -1) return [];
  const endIdx = raw.indexOf(PHRASES_END, startIdx);
  if (endIdx === -1) return [];
  const jsonStr = raw.slice(startIdx + PHRASES_START.length, endIdx).trim();
  try {
    const arr = JSON.parse(jsonStr) as Array<{
      id?: string;
      phrase?: string;
      meaning?: string;
      example?: string;
      category?: PhraseCategory;
    }>;
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x.phrase === 'string' && x.phrase.trim())
      .map((x, idx) => ({
        id: x.id || `ai-${idx}-${x.phrase!.trim().toLowerCase().replace(/\s+/g, '_')}`,
        phrase: x.phrase!.trim(),
        meaning: String(x.meaning || '').trim(),
        category: (x.category || 'AI精选') as PhraseCategory,
        example: x.example ? String(x.example).trim() : undefined,
        source: 'ai' as const,
      }));
  } catch {
    return [];
  }
}

export function mergeAiPhrases(
  existingRaw: string | null | undefined,
  aiPhrases: WordPhraseItem[]
): string {
  const bookRaw = extractBookPhrasesRaw(existingRaw);
  const sanitized = aiPhrases.map((p) => ({
    id: p.id,
    phrase: p.phrase,
    meaning: p.meaning,
    category: p.category,
    ...(p.example ? { example: p.example } : {}),
  }));
  const block = `${PHRASES_START}${JSON.stringify(sanitized)}${PHRASES_END}`;
  return bookRaw ? `${bookRaw}\n${block}` : block;
}

export function cleanBookPhrases(
  rawBookPhrases: string | null | undefined,
  wordKey: string
): WordPhraseItem[] {
  const raw = extractBookPhrasesRaw(rawBookPhrases);
  if (!raw) return [];

  // Strip trailing OCR sections like ▶ 【派生】 ... or 【辨析】 ...
  const beforeNoise = raw.split(/▶|【派生】|【同义】|【反义】|【辨析】/)[0] ?? '';
  const chunks = beforeNoise
    .split(/(?=[①②③④⑤⑥⑦⑧⑨⑩])/)
    .map((c) => c.replace(/^[①②③④⑤⑥⑦⑧⑨⑩\s]+/, '').trim())
    .filter(Boolean);

  const items: WordPhraseItem[] = [];
  for (let i = 0; i < chunks.length; i++) {
    let chunk = chunks[i];
    // Strip inline example after ': ...' if it has mixed OCR garble, keep clean meaning
    const colonIdx = chunk.search(/[:：]\s*[A-Z]/);
    let example = '';
    if (colonIdx !== -1) {
      example = chunk.slice(colonIdx + 1).trim();
      chunk = chunk.slice(0, colonIdx).trim();
      // Trim trailing Chinese translation attached inside example if easy
      const zhTrail = example.match(/^([A-Za-z0-9\s,'’"“”.;?!-]+?)\s+[\u4e00-\u9fff]/);
      if (zhTrail) example = zhTrail[1].trim();
    }

    // Split English phrase prefix vs Chinese meaning
    const m = chunk.match(
      /^([a-zA-Z][a-zA-Z0-9\s/'’()\-~.]{1,70}?)\s+((?:<[^>]+>|\([^)]+\)|[\u4e00-\u9fff]).+)$/
    );
    if (!m) continue;
    const phrase = m[1].replace(/\s+/g, ' ').trim();
    const meaning = m[2]
      .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);

    if (phrase.length < 3 || meaning.length === 0) continue;
    // Skip broken fragments ending in random single CJK noise
    if (/^[a-zA-Z]+$/.test(phrase) && !phrase.includes(' ')) continue;

    items.push({
      id: `book-${wordKey}-${i}`,
      phrase,
      meaning,
      category: '红宝原书',
      ...(example.length >= 12 ? { example } : {}),
      source: 'book',
    });
  }
  return items;
}

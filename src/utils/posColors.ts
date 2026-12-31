export interface PosColorTheme {
  category: 'polysemy' | 'noun' | 'verb' | 'adj' | 'func' | 'other';
  badgeCls: string;
  rowCls: string;
  wordTextCls: string;
  meaningTextCls: string;
  dividerBarCls: string;
}

export const MORANDI_BUBBLE_PALETTE: string[] = [
  'bg-[#dceefa] dark:bg-[#1b3347] border-[#a4cee9] dark:border-[#345d7e] text-[#173a58] dark:text-[#d5ecff]',
  'bg-[#fae3ec] dark:bg-[#41202e] border-[#eab4c8] dark:border-[#6e3a50] text-[#5e2138] dark:text-[#ffd9e7]',
  'bg-[#ddf0e6] dark:bg-[#1b372a] border-[#a6d3bc] dark:border-[#35634e] text-[#1a4330] dark:text-[#d4f5e4]',
  'bg-[#ebe4fa] dark:bg-[#2c2247] border-[#c6b5ee] dark:border-[#514080] text-[#35245e] dark:text-[#e6dcff]',
  'bg-[#f6eadb] dark:bg-[#3c2d1e] border-[#e0c3a1] dark:border-[#695036] text-[#543618] dark:text-[#fae4cc]',
  'bg-[#ddf1f2] dark:bg-[#193639] border-[#a4d4d7] dark:border-[#326166] text-[#164145] dark:text-[#d2f4f6]',
];

export function getPosCategory(
  pos: string,
  isPolysemy = false
): PosColorTheme['category'] {
  if (isPolysemy) return 'polysemy';
  const low = (pos || '').toLowerCase();
  const primary = low.split('/')[0]?.trim() || low;

  if (/\b(vt|vi|v)\b/.test(primary)) return 'verb';
  if (/\b(adj|adv|a)\b/.test(primary)) return 'adj';
  if (/\bn\b/.test(primary)) return 'noun';
  if (/\b(prep|conj|pron|num|art|int|aux)\b/.test(primary)) return 'func';
  if (/\b(vt|vi|v)\b/.test(low)) return 'verb';
  if (/\b(adj|adv|a)\b/.test(low)) return 'adj';
  if (/\bn\b/.test(low)) return 'noun';
  return 'other';
}

export function getPosPalette(pos: string, isPolysemy = false): PosColorTheme {
  const cat = getPosCategory(pos, isPolysemy);

  switch (cat) {
    case 'polysemy':
      return {
        category: 'polysemy',
        badgeCls: 'bg-[#9e2a2b] text-white shadow-xs',
        rowCls:
          'bg-[#9e2a2b]/10 border border-[#9e2a2b]/25 border-l-4 border-l-[#9e2a2b]',
        wordTextCls: 'text-[#9e2a2b] dark:text-[#f07172]',
        meaningTextCls: 'text-[#841d1e] dark:text-[#fca5a5]',
        dividerBarCls: 'bg-[#9e2a2b] dark:bg-[#f07172]',
      };
    case 'noun':
      return {
        category: 'noun',
        badgeCls: 'bg-blue-600 dark:bg-blue-600 text-white shadow-xs',
        rowCls:
          'bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-900/40 border-l-4 border-l-blue-600',
        wordTextCls: 'text-blue-800 dark:text-blue-300',
        meaningTextCls: 'text-[var(--text-main)]',
        dividerBarCls: 'bg-blue-500 dark:bg-blue-400',
      };
    case 'verb':
      return {
        category: 'verb',
        badgeCls: 'bg-emerald-600 dark:bg-emerald-600 text-white shadow-xs',
        rowCls:
          'bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-900/40 border-l-4 border-l-emerald-600',
        wordTextCls: 'text-emerald-800 dark:text-emerald-300',
        meaningTextCls: 'text-[var(--text-main)]',
        dividerBarCls: 'bg-emerald-500 dark:bg-emerald-400',
      };
    case 'adj':
      return {
        category: 'adj',
        badgeCls: 'bg-amber-600 dark:bg-amber-600 text-white shadow-xs',
        rowCls:
          'bg-amber-50/85 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/40 border-l-4 border-l-amber-600',
        wordTextCls: 'text-amber-800 dark:text-amber-300',
        meaningTextCls: 'text-[var(--text-main)]',
        dividerBarCls: 'bg-amber-500 dark:bg-amber-400',
      };
    case 'func':
      return {
        category: 'func',
        badgeCls: 'bg-violet-600 dark:bg-violet-600 text-white shadow-xs',
        rowCls:
          'bg-violet-50/80 dark:bg-violet-950/30 border border-violet-200/60 dark:border-violet-900/40 border-l-4 border-l-violet-600',
        wordTextCls: 'text-violet-800 dark:text-violet-300',
        meaningTextCls: 'text-[var(--text-main)]',
        dividerBarCls: 'bg-violet-500 dark:bg-violet-400',
      };
    default:
      return {
        category: 'other',
        badgeCls: 'bg-[var(--accent)] text-white shadow-xs',
        rowCls:
          'bg-[var(--bg-muted)]/75 border border-[var(--border-soft)] border-l-4 border-l-[var(--accent)]',
        wordTextCls: 'text-[var(--text-main)]',
        meaningTextCls: 'text-[var(--text-main)]',
        dividerBarCls: 'bg-[var(--accent)]',
      };
  }
}

export interface MeaningSegment {
  text: string;
  isMeta: boolean;
  kind: 'text' | 'tag' | 'paren';
}

export function splitParentheticals(text: string): MeaningSegment[] {
  const parts = text.split(/(\([^)]{1,48}\)|（[^）]{1,48}）|<[^>]{1,14}>)/g);
  const out: MeaningSegment[] = [];
  for (const raw of parts) {
    if (!raw) continue;
    if (raw.startsWith('<') && raw.endsWith('>')) {
      const inner = raw.slice(1, -1).trim();
      if (inner) {
        out.push({ text: inner, isMeta: true, kind: 'tag' });
      }
    } else if (raw.startsWith('(') || raw.startsWith('（')) {
      const trimmed = raw.trim();
      if (trimmed) {
        out.push({ text: trimmed, isMeta: true, kind: 'paren' });
      }
    } else {
      const trimmed = raw.trim();
      if (trimmed) {
        out.push({ text: trimmed, isMeta: false, kind: 'text' });
      }
    }
  }
  return out;
}

import type { ExampleItem } from '../types';
import { callLLM, hasConfiguredAICredentials } from './llm';

export interface DictionaryLookupResult {
  found: boolean;
  word: string;
  phonetic: string;
  pos: string;
  meaning_cn: string;
  meaning_detail: string;
  examples: ExampleItem[];
}

interface DictApiEntry {
  phonetic?: string;
  phonetics?: Array<{ text?: string }>;
  meanings?: Array<{
    partOfSpeech?: string;
    definitions?: Array<{ definition?: string; example?: string }>;
  }>;
}

function abbreviatePos(posRaw: string): string {
  const p = posRaw.toLowerCase().trim();
  if (p === 'noun') return 'n.';
  if (p === 'verb') return 'v.';
  if (p === 'adjective') return 'adj.';
  if (p === 'adverb') return 'adv.';
  if (p === 'preposition') return 'prep.';
  if (p === 'conjunction') return 'conj.';
  if (p === 'pronoun') return 'pron.';
  if (p === 'interjection') return 'interj.';
  return posRaw ? `${posRaw.slice(0, 4)}.` : '';
}

export async function lookupWordBrowser(rawWord: string): Promise<DictionaryLookupResult> {
  const word = rawWord.trim().toLowerCase();
  let phonetic = '';
  let pos = '';
  const examples: ExampleItem[] = [];
  const englishGlosses: string[] = [];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
        { signal: controller.signal }
      );
      if (res.ok) {
        const entries = (await res.json()) as DictApiEntry[];
        const first = entries[0];
        if (first) {
          phonetic =
            first.phonetic ||
            first.phonetics?.find((p) => Boolean(p.text))?.text ||
            '';
          if (phonetic && !phonetic.startsWith('[') && !phonetic.startsWith('/')) {
            phonetic = `/${phonetic}/`;
          }
          const posSet = new Set<string>();
          for (const m of first.meanings ?? []) {
            const abbr = abbreviatePos(m.partOfSpeech ?? '');
            if (abbr) posSet.add(abbr);
            for (const d of (m.definitions ?? []).slice(0, 2)) {
              if (d.definition && englishGlosses.length < 4) {
                englishGlosses.push(`${abbr ? abbr + ' ' : ''}${d.definition}`);
              }
              if (d.example && examples.length < 3) {
                examples.push({ en: d.example, zh: '', source: 'DictionaryAPI' });
              }
            }
          }
          pos = Array.from(posSet).join(' / ');
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // offline or lookup failed
  }

  let meaningCn = '';
  let meaningDetail = '';

  // If user configured BYOK AI key, enrich crisp Chinese考研释义 on the fly
  if (hasConfiguredAICredentials()) {
    try {
      const raw = await callLLM(
        [
          `请为英文单词 "${word}"${phonetic ? ` (${phonetic})` : ''} 提供简明考研英文词典释义（不要多余解释）。`,
          '严格返回 JSON：',
          '{ "phonetic": "/.../", "pos": "n. / v.", "meaning_cn": "简明中文释义（如有多个词性可用 n. ...; v. ... 分开）", "meaning_detail": "按词性分行的完整中文释义" }',
        ].join('\n'),
        'You are a concise English-Chinese dictionary assistant.',
        9000
      );
      const s = raw.indexOf('{');
      const e = raw.lastIndexOf('}');
      if (s !== -1 && e > s) {
        const parsed = JSON.parse(raw.slice(s, e + 1)) as {
          phonetic?: string;
          pos?: string;
          meaning_cn?: string;
          meaning_detail?: string;
        };
        if (parsed.meaning_cn?.trim()) meaningCn = parsed.meaning_cn.trim();
        if (parsed.meaning_detail?.trim()) meaningDetail = parsed.meaning_detail.trim();
        if (!phonetic && parsed.phonetic?.trim()) phonetic = parsed.phonetic.trim();
        if (!pos && parsed.pos?.trim()) pos = parsed.pos.trim();
      }
    } catch {
      // fall through cleanly to English gloss or placeholder
    }
  }

  if (!meaningCn && englishGlosses.length > 0) {
    meaningCn = englishGlosses.slice(0, 2).join('; ');
    meaningDetail = englishGlosses.join('\n');
  }

  const found = Boolean(meaningCn || phonetic || examples.length > 0);
  return {
    found,
    word,
    phonetic,
    pos,
    meaning_cn: meaningCn,
    meaning_detail: meaningDetail || meaningCn,
    examples,
  };
}

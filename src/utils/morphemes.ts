export type MorphemeRole = 'prefix' | 'root' | 'suffix';

export interface MorphemePart {
  text: string;
  role: MorphemeRole;
  gloss?: string;
}

export interface MorphemeAnalysis {
  parts: MorphemePart[];
  hasSplit: boolean;
  source: 'book' | 'lexicon' | 'none';
}

const PREFIX_GLOSS: Array<[string, string]> = [
  ['counter', '相反/对抗'],
  ['inter', '在……之间/相互'],
  ['super', '超级/在……之上'],
  ['trans', '跨越/转移'],
  ['under', '在……之下/不足'],
  ['multi', '多'],
  ['micro', '微小'],
  ['macro', '宏观/大'],
  ['extra', '超出/以外'],
  ['ultra', '极端/超越'],
  ['infra', '在……之下'],
  ['hyper', '过度/超过'],
  ['over', '过度/在……之上'],
  ['anti', '反对/抗'],
  ['auto', '自动/自己'],
  ['semi', '半'],
  ['tele', '远距离'],
  ['fore', '提前/前'],
  ['post', '在……之后'],
  ['pre', '预先/在前'],
  ['pro', '向前/赞成'],
  ['sub', '在……下/次级'],
  ['sur', '超过/在……上'],
  ['sym', '共同/相同'],
  ['syn', '共同/一起'],
  ['com', '共同/全部'],
  ['con', '共同/加强'],
  ['col', '共同'],
  ['cor', '共同'],
  ['dis', '否定/分开'],
  ['mis', '错误/坏'],
  ['non', '非/无'],
  ['out', '超出/向外'],
  ['per', '完全/贯穿'],
  ['re', '再/回/反'],
  ['de', '向下/去除'],
  ['ex', '向外/前任'],
  ['im', '向内/否定'],
  ['in', '向内/否定'],
  ['il', '否定'],
  ['ir', '否定'],
  ['en', '使成为/进入'],
  ['em', '使成为/进入'],
  ['un', '否定/解开'],
  ['co', '共同'],
  ['bi', '二/双'],
  ['tri', '三'],
  ['uni', '单一'],
  ['ab', '脱离/离开'],
  ['ad', '向/加强'],
  ['ob', '朝向/反对'],
  ['be', '使……'],
];

const SUFFIX_GLOSS: Array<[string, string]> = [
  ['ization', '名词后缀(……化)'],
  ['isation', '名词后缀(……化)'],
  ['ification', '名词后缀(使……化)'],
  ['ability', '名词后缀(可……性)'],
  ['ibility', '名词后缀(可……性)'],
  ['mental', '形容词/名词后缀'],
  ['tional', '形容词后缀'],
  ['ation', '名词后缀(行为/结果)'],
  ['ition', '名词后缀(行为/状态)'],
  ['ution', '名词后缀'],
  ['ment', '名词后缀(行为/结果)'],
  ['ness', '名词后缀(性质/状态)'],
  ['less', '形容词后缀(无……的)'],
  ['ship', '名词后缀(关系/身份)'],
  ['hood', '名词后缀(时期/状态)'],
  ['ward', '朝……方向'],
  ['wise', '方式/方向'],
  ['able', '形容词后缀(可……的)'],
  ['ible', '形容词后缀(可……的)'],
  ['ical', '形容词后缀(……的)'],
  ['ious', '形容词后缀(充满……的)'],
  ['eous', '形容词后缀'],
  ['uous', '形容词后缀'],
  ['ance', '名词后缀(性质/状态)'],
  ['ence', '名词后缀(性质/状态)'],
  ['ancy', '名词后缀'],
  ['ency', '名词后缀'],
  ['tive', '形容词后缀(有……倾向的)'],
  ['sive', '形容词后缀(……的)'],
  ['ture', '名词后缀'],
  ['sure', '名词后缀'],
  ['logy', '……学/研究'],
  ['ism', '主义/学说'],
  ['ist', '……者/专家'],
  ['ize', '动词后缀(使……)'],
  ['ise', '动词后缀(使……)'],
  ['ify', '动词后缀(使……化)'],
  ['ate', '动词/形容词后缀'],
  ['ful', '形容词后缀(充满……的)'],
  ['ish', '略……的/有……性质'],
  ['ive', '形容词后缀(……的)'],
  ['ous', '形容词后缀(具有……的)'],
  ['ary', '形容词/名词后缀'],
  ['ory', '形容词/名词后缀'],
  ['ery', '名词后缀(场所/行为)'],
  ['ing', '名词/形容词后缀'],
  ['ity', '名词后缀(性质/状态)'],
  ['ion', '名词后缀(行为/状态)'],
  ['ty', '名词后缀'],
  ['al', '形容词/名词后缀'],
  ['ic', '形容词后缀(……的)'],
  ['er', '……的人/物'],
  ['or', '……的人/物'],
  ['ar', '形容词/人'],
  ['ly', '副词后缀(……地)'],
  ['ed', '形容词后缀(已……的)'],
  ['en', '动词后缀(使……)'],
];

const PREFIX_SET = new Set(PREFIX_GLOSS.map(([p]) => p));
const SUFFIX_SET = new Set(SUFFIX_GLOSS.map(([s]) => s));

const TRAP_WORDS = new Set([
  'real', 'read', 'rest', 'unit', 'under', 'press', 'come', 'cost', 'able', 'scale',
  'major', 'order', 'offer', 'other', 'enter', 'inner', 'super', 'water', 'paper',
  'power', 'lower', 'cover', 'never', 'every', 'after', 'later', 'metal', 'final',
  'local', 'vital', 'moral', 'royal', 'loyal', 'equal', 'ideal', 'legal', 'total',
  'fatal', 'focal', 'rural', 'urban', 'human', 'organ', 'clean', 'clear', 'early',
  'earth', 'learn', 'heart', 'start', 'smart', 'short', 'sport', 'court', 'point',
  'joint', 'paint', 'print', 'plant', 'plain', 'train', 'brain', 'drain', 'grain',
  'chain', 'claim', 'flame', 'frame', 'blame', 'space', 'place', 'trace', 'grace',
  'stage', 'state', 'plate', 'grade', 'trade', 'shade', 'shape', 'share', 'spare',
  'score', 'store', 'force', 'sense', 'tense', 'dense', 'pulse', 'curve', 'serve',
  'merge', 'large', 'range', 'angle', 'title', 'cable', 'table', 'noble', 'cycle',
  'style', 'smile', 'while', 'prime', 'crime', 'drive', 'alive', 'voice', 'price',
  'choice', 'piece', 'since', 'hence', 'dance', 'launch', 'search', 'watch', 'match',
  'catch', 'rough', 'tough', 'youth', 'truth', 'worth', 'health', 'wealth', 'month',
  'cater', 'allow', 'address', 'figure', 'hawk', 'lump', 'cook', 'root', 'flow',
]);

function parseFromBookMnemonic(
  wordLower: string,
  mnemonicBook: string
): MorphemeAnalysis | null {
  if (!mnemonicBook || !mnemonicBook.includes('+')) return null;
  const formulaPart = mnemonicBook.split(/[→。;；]/)[0] ?? '';
  if (!formulaPart.includes('+')) return null;

  const rawSegments = formulaPart.split('+').map((s) => s.trim()).filter(Boolean);
  if (rawSegments.length < 2 || rawSegments.length > 5) return null;

  const parsed: Array<{ tok: string; gloss?: string }> = [];
  for (const seg of rawSegments) {
    const m = seg.match(/^([a-zA-Z]{1,18})\s*(?:\(([^)]{1,36})\))?$/);
    if (!m) return null;
    parsed.push({ tok: m[1].toLowerCase(), gloss: m[2]?.trim() });
  }

  // Verify sequential match against wordLower
  let cursor = 0;
  const matchedSlices: Array<{ text: string; gloss?: string }> = [];
  for (let i = 0; i < parsed.length; i++) {
    const { tok, gloss } = parsed[i];
    if (wordLower.startsWith(tok, cursor)) {
      matchedSlices.push({ text: wordLower.slice(cursor, cursor + tok.length), gloss });
      cursor += tok.length;
    } else if (i === parsed.length - 1 && tok.endsWith('e') && wordLower.slice(cursor) === tok.slice(0, -1)) {
      matchedSlices.push({ text: wordLower.slice(cursor), gloss });
      cursor = wordLower.length;
    } else if (i > 0 && tok.length >= 2 && wordLower.startsWith(tok.slice(0, -1), cursor)) {
      matchedSlices.push({ text: wordLower.slice(cursor, cursor + tok.length - 1), gloss });
      cursor += tok.length - 1;
    } else {
      return null;
    }
  }

  // Absorb a trailing single silent letter (e.g. +e) if left at the very end
  if (cursor < wordLower.length) {
    const tail = wordLower.slice(cursor);
    if (tail.length <= 2) {
      matchedSlices[matchedSlices.length - 1].text += tail;
    } else {
      return null;
    }
  }

  if (matchedSlices.length < 2) return null;

  const parts: MorphemePart[] = matchedSlices.map((sl, idx) => {
    const g = (sl.gloss || '').replace(/\s+/g, '');
    const cleanGloss = sl.gloss ? sl.gloss.replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2').replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2') : undefined;
    let role: MorphemeRole = 'root';
    if (idx === 0 && (g.includes('前缀') || PREFIX_SET.has(sl.text))) {
      role = 'prefix';
    } else if (idx === matchedSlices.length - 1 && (g.includes('后缀') || SUFFIX_SET.has(sl.text))) {
      role = 'suffix';
    } else if (idx === 0 && matchedSlices.length >= 2 && PREFIX_SET.has(sl.text)) {
      role = 'prefix';
    } else if (idx === matchedSlices.length - 1 && matchedSlices.length >= 2 && SUFFIX_SET.has(sl.text)) {
      role = 'suffix';
    }
    return { text: sl.text, role, gloss: cleanGloss };
  });

  // Ensure at least one segment is prefix or suffix if both were marked root
  if (parts.every((p) => p.role === 'root')) {
    if (parts.length >= 2 && PREFIX_SET.has(parts[0].text)) parts[0].role = 'prefix';
    if (parts.length >= 2 && SUFFIX_SET.has(parts[parts.length - 1].text)) {
      parts[parts.length - 1].role = 'suffix';
    }
  }

  const distinctRoles = new Set(parts.map((p) => p.role));
  if (distinctRoles.size < 2 && parts.length < 2) return null;

  return { parts, hasSplit: true, source: 'book' };
}

export function analyzeMorphemes(
  rawWord: string,
  mnemonicBook = ''
): MorphemeAnalysis {
  const word = rawWord.trim();
  const wordLower = word.toLowerCase();

  if (!/^[a-zA-Z]{4,32}$/.test(wordLower)) {
    return { parts: [{ text: word, role: 'root' }], hasSplit: false, source: 'none' };
  }

  // Layer 1: Book formula exact parser
  const fromBook = parseFromBookMnemonic(wordLower, mnemonicBook);
  if (fromBook) {
    // Restore original casing slice by slice
    let offset = 0;
    const cased = fromBook.parts.map((p) => {
      const slice = word.slice(offset, offset + p.text.length);
      offset += p.text.length;
      return { ...p, text: slice };
    });
    return { parts: cased, hasSplit: true, source: 'book' };
  }

  // Layer 2: Lexicon fallback with strict false-positive guardrails
  if (wordLower.length < 5 || TRAP_WORDS.has(wordLower)) {
    return { parts: [{ text: word, role: 'root' }], hasSplit: false, source: 'none' };
  }

  // Match long/compound prefixes first when remaining stem >= 4 chars (e.g. under-rate, over-come)
  let matchedPrefix: [string, string] | null = null;
  for (const [pre, gloss] of PREFIX_GLOSS) {
    if (pre.length >= 4 && wordLower.startsWith(pre) && wordLower.length - pre.length >= 4) {
      matchedPrefix = [pre, gloss];
      break;
    }
  }

  const afterLongPrefix = matchedPrefix ? wordLower.slice(matchedPrefix[0].length) : wordLower;

  let matchedSuffix: [string, string] | null = null;
  for (const [suf, gloss] of SUFFIX_GLOSS) {
    const minStem = suf.length <= 2 ? 4 : 3;
    if (afterLongPrefix.endsWith(suf) && afterLongPrefix.length - suf.length >= minStem) {
      matchedSuffix = [suf, gloss];
      break;
    }
  }

  if (!matchedPrefix) {
    const stemAfterSuffix = matchedSuffix
      ? wordLower.slice(0, wordLower.length - matchedSuffix[0].length)
      : wordLower;
    for (const [pre, gloss] of PREFIX_GLOSS) {
      const minRoot = pre.length <= 2 ? 4 : 3;
      if (stemAfterSuffix.startsWith(pre) && stemAfterSuffix.length - pre.length >= minRoot) {
        matchedPrefix = [pre, gloss];
        break;
      }
    }
  }

  if (!matchedPrefix && !matchedSuffix) {
    return { parts: [{ text: word, role: 'root' }], hasSplit: false, source: 'none' };
  }

  const parts: MorphemePart[] = [];
  let idx = 0;

  if (matchedPrefix) {
    const len = matchedPrefix[0].length;
    parts.push({
      text: word.slice(idx, idx + len),
      role: 'prefix',
      gloss: matchedPrefix[1],
    });
    idx += len;
  }

  const suffixLen = matchedSuffix ? matchedSuffix[0].length : 0;
  const rootLen = word.length - idx - suffixLen;
  if (rootLen > 0) {
    parts.push({
      text: word.slice(idx, idx + rootLen),
      role: 'root',
      gloss: '词根',
    });
    idx += rootLen;
  }

  if (matchedSuffix) {
    parts.push({
      text: word.slice(idx),
      role: 'suffix',
      gloss: matchedSuffix[1],
    });
  }

  return {
    parts,
    hasSplit: parts.length >= 2,
    source: 'lexicon',
  };
}

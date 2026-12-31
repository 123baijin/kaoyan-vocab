import type { WordItem } from '../types';

export interface MeaningGroup {
  pos: string;
  phonetic?: string;
  formNote?: string;
  text: string;
  senses: string[];
  isPolysemy?: boolean;
}

const POS_PREFIX_RE = /^(vt|vi|v|n|adj|adv|prep|conj|pron|num|art|int|aux|a)\.?$/i;

const LEAKED_NEIGHBOR_RE =
  /(?:^|\n)\s*(?:▶\s*[a-zA-Z]|拥\s*[a-zA-Z]|超纲词汇|重点词组|\d+\.\s*[a-zA-Z][a-zA-Z\- '/]{0,30}\s*\[[^\]]+\])/;

const ASCII_SENSE_MARKER_RE =
  /(?:^|(?<=[\s。？！!?.]))(?=[1-9]\s+(?:[\u4e00-\u9fff]|（|\([^)]*[\u4e00-\u9fff]))/g;

export function cleanCjkText(input: string): string {
  return input
    .replace(/\.{4,}/g, '……')
    .replace(/([a-zA-Z])\u90fe\s*/g, '$1. ')
    .replace(/\u90fe/g, '.')
    .replace(/([\u4e00-\u9fff])[ \t]+([\u4e00-\u9fff])/g, '$1$2')
    .replace(/([\u4e00-\u9fff])[ \t]+([\u4e00-\u9fff])/g, '$1$2')
    .replace(/([，。；：、（）])[ \t]+/g, '$1')
    .replace(/[ \t]+([，。；：、）])/g, '$1')
    .replace(/([（(])[ \t]+/g, '$1')
    .replace(/[ \t]+([）)])/g, '$1')
    .replace(/([\u4e00-\u9fff）)])[ \t]*,[ \t]*(?=[\u4e00-\u9fff（(])/g, '$1，')
    .replace(/[ \t\r\f\v]+/g, ' ')
    .trim();
}

export function truncateLeakedNeighbors(raw: string): string {
  const m = raw.match(LEAKED_NEIGHBOR_RE);
  if (m && m.index !== undefined) {
    return raw.slice(0, m.index).trim();
  }
  return raw;
}

function normalizeSinglePosToken(token: string): string {
  const t = token.trim().replace(/[：:\s]+$/, '').toLowerCase();
  if (!t) return '';
  if (t === 'a' || t === 'a.') return 'adj.';
  return t.endsWith('.') ? t : `${t}.`;
}

function normalizePosTag(raw: string): string {
  const cleaned = raw
    .replace(/\[[^\]]+\]/g, ' ')
    .replace(/[（(][^）)]*[）)]/g, ' ')
    .replace(/[^a-zA-Z./\s]/g, ' ')
    .trim();
  if (!cleaned) return '';

  const posMatches = cleaned.match(
    /(?:vt|vi|v|n|adj|adv|prep|conj|pron|num|art|int|aux|a)\.?(?:\s*\/\s*(?:vt|vi|v|n|adj|adv|prep|conj|pron|num|art|int|aux|a)\.?)*/gi
  );
  if (posMatches && posMatches.length > 0) {
    const joined = posMatches
      .join(' / ')
      .split(/\s*\/\s*/)
      .map(normalizeSinglePosToken)
      .filter(Boolean);
    return Array.from(new Set(joined)).join(' / ');
  }

  return normalizeSinglePosToken(cleaned.replace(/[：:\s]+$/, ''));
}

function extractCleanPosHeader(header: string): {
  pos: string;
  phonetic?: string;
  formNote?: string;
} {
  const phoneticMatch = header.match(/\[([^\]]+)\]/);
  const parenMatch = header.match(/\(([^)]+)\)/);
  let formNote: string | undefined;
  if (parenMatch) {
    const inner = cleanCjkText(parenMatch[1]);
    if (/^[a-zA-Z\-,\s;或]+$/.test(inner) && inner.length <= 40) {
      formNote = `(${inner})`;
    }
  }
  return {
    pos: normalizePosTag(header),
    phonetic: phoneticMatch ? `[${phoneticMatch[1].trim()}]` : undefined,
    formNote,
  };
}

export function splitSenses(raw: string): string[] {
  const text = cleanCjkText(raw.replace(/\n+/g, ' '));
  if (!text) return [];

  const result: string[] = [];
  let buf = '';
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '（') {
      depth++;
      buf += ch;
    } else if (ch === ')' || ch === '）') {
      depth = Math.max(0, depth - 1);
      buf += ch;
    } else if ((ch === '；' || ch === ';') && depth === 0) {
      const piece = buf.replace(/^[；;，,\s]+|[；;，,\s]+$/g, '').trim();
      if (piece) result.push(piece);
      buf = '';
    } else {
      buf += ch;
    }
  }
  const tail = buf.replace(/^[；;，,\s]+|[；;，,\s]+$/g, '').trim();
  if (tail) result.push(tail);

  return Array.from(new Set(result)).filter(Boolean);
}

function extractSensesFromBody(rawBlock: string): string[] {
  const withoutNeighbors = truncateLeakedNeighbors(rawBlock)
    .replace(/(?:^|\n|\s+|(?<=[\u4e00-\u9fff。？！!?.]))辨析\s+[a-zA-Z][\s\S]*$/i, '')
    .trim();

  const lines = withoutNeighbors
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const mergedLines: string[] = [];
  for (const line of lines) {
    const isMarker =
      /^[①②③④⑤⑥⑦⑧⑨⑩❶❷❸]|^[1-9]\s+(?:[\u4e00-\u9fff]|（|\([^)]*[\u4e00-\u9fff])|^【|^辨析\b|^<\s*律\s*>/.test(
        line
      );
    if (mergedLines.length > 0 && !isMarker) {
      const prev = mergedLines[mergedLines.length - 1];
      const needSpace = /[A-Za-z0-9]$/.test(prev) && /^[A-Za-z0-9]/.test(line);
      mergedLines[mergedLines.length - 1] = `${prev}${needSpace ? ' ' : ''}${line}`;
    } else {
      mergedLines.push(line);
    }
  }

  const joined = mergedLines.join('\n').replace(/【词义】\s*/g, '').trim();
  const parts = joined
    .split(/(?=[①②③④⑤⑥⑦⑧⑨⑩])/)
    .flatMap((chunk) => chunk.split(ASCII_SENSE_MARKER_RE))
    .map((p) => p.replace(/^(?:[①②③④⑤⑥⑦⑧⑨⑩]|[1-9]\s+)\s*/, '').trim())
    .filter(Boolean);

  const senses: string[] = [];
  for (const part of parts) {
    const colonIdx = part.search(
      /[:：]\s*(?:[A-Za-z~“"‘'<]|\([A-Za-z~]|\d+\s*[A-Za-z]|10\s*年)/
    );
    let defOnly = colonIdx > 0 ? part.slice(0, colonIdx) : part;
    defOnly = defOnly.replace(/\b10\s*年真题\b/g, '').trim();
    // Strip uncolonized inline English example sentences attached after Chinese glosses
    defOnly = defOnly
      .replace(
        /(?<=[\u4e00-\u9fff）)])\s+(?:[a-z~][a-zA-Z~'’\-,\s]{4,})$/,
        ''
      )
      .trim();
    let cleaned = cleanCjkText(defOnly.replace(/\n+/g, ' ')).replace(
      /[；;，,\s:：]+$/g,
      ''
    );
    cleaned = cleaned.replace(
      /^(?:vt|vi|v|n|adj|adv|prep|conj)\b\.?\s+(?=[\u4e00-\u9fff（(])/i,
      ''
    );
    if (
      cleaned &&
      /[\u4e00-\u9fff]/.test(cleaned) &&
      !/^[a-zA-Z\-']+\s*\[[^\]]+\]/.test(cleaned)
    ) {
      senses.push(...splitSenses(cleaned));
    }
  }

  return Array.from(new Set(senses));
}

function splitInlinePosMeanings(raw: string, fallbackPos: string): MeaningGroup[] {
  const cleaned = cleanCjkText(raw.replace(/\n+/g, ' '));
  const regex =
    /(?:^|[；;\s])((?:vt|vi|v|n|adj|adv|prep|conj|pron|num|art|int|aux)\.(?:\s*\/\s*(?:vt|vi|v|n|adj|adv|prep|conj|pron|num)\.)?)\s*/gi;
  const matches = [...cleaned.matchAll(regex)];
  const fallback = normalizePosTag(fallbackPos) || '释义';

  if (matches.length === 0) {
    const senses = splitSenses(cleaned);
    return [
      {
        pos: fallback,
        text: senses.join('；'),
        senses,
      },
    ];
  }

  const groups: MeaningGroup[] = [];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const start = (m.index ?? 0) + m[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index ?? cleaned.length : cleaned.length;
    const body = cleaned
      .slice(start, end)
      .replace(/^[；;，,\s]+|[；;，,\s]+$/g, '')
      .trim();
    if (body) {
      const senses = splitSenses(body);
      groups.push({
        pos: normalizePosTag(m[1]) || fallback,
        text: senses.join('；'),
        senses,
      });
    }
  }

  const firstIdx = matches[0].index ?? 0;
  if (firstIdx > 1) {
    const lead = cleaned
      .slice(0, firstIdx)
      .replace(/[；;，,\s]+$/g, '')
      .trim();
    if (lead && /[\u4e00-\u9fff]/.test(lead)) {
      const senses = splitSenses(lead);
      groups.unshift({
        pos: fallback,
        text: senses.join('；'),
        senses,
      });
    }
  }

  if (groups.length > 0) return groups;
  const senses = splitSenses(cleaned);
  return [{ pos: fallback, text: senses.join('；'), senses }];
}

function splitSectionHeaderAndBody(sec: string): { header: string; body: string } {
  const nlIdx = sec.indexOf('\n');
  const yiIdx = sec.indexOf('【词义】');
  // Split at 【词义】 if it precedes the first newline (handles single-line sections cleanly)
  if (yiIdx >= 0 && (nlIdx === -1 || yiIdx < nlIdx)) {
    return {
      header: sec.slice(0, yiIdx).trim(),
      body: sec.slice(yiIdx).trim(),
    };
  }
  if (nlIdx >= 0) {
    return {
      header: sec.slice(0, nlIdx).trim(),
      body: sec.slice(nlIdx + 1).trim(),
    };
  }
  return { header: sec.trim(), body: '' };
}

export function cleanMeaningDetailForDisplay(raw: string): string {
  if (!raw) return '';
  const polyIdx = raw.indexOf('【熟词僻义】');
  const mainPart = polyIdx >= 0 ? raw.slice(0, polyIdx) : raw;
  const polyPart = polyIdx >= 0 ? raw.slice(polyIdx) : '';

  let cleanedMain = truncateLeakedNeighbors(mainPart)
    // Restore structural line breaks before markers if collapsed earlier
    .replace(/\s*(【词性】)/g, '\n$1')
    .replace(/\s*(【词义】)/g, '\n$1')
    .replace(/(?:\s+|(?<=[\u4e00-\u9fff。？！!?.]))(辨析\s+[a-zA-Z])/g, '\n$1')
    .replace(/【词性】\s*(?![❶❷❸❹❺a-zA-Z\[])[^\na-zA-Z\[]+\s*/g, '【词性】')
    .replace(/【词性】\s+/g, '【词性】')
    .trim();

  if (cleanedMain.includes('【词性】')) {
    const parts = cleanedMain.split('【词性】').filter((p) => p.trim().length > 0);
    const seen = new Set<string>();
    const kept: string[] = [];
    for (const part of parts) {
      const { header, body } = splitSectionHeaderAndBody(part);
      const normPos = normalizePosTag(header);
      if (normPos && seen.has(normPos)) break;
      if (normPos) seen.add(normPos);

      const yiBlocks = body.split(/【词义】/).filter((b) => b.trim().length > 0);
      const firstBody =
        yiBlocks.length > 0 ? `【词义】${yiBlocks[0].trim()}` : body.trim();
      const formattedBody = firstBody
        .replace(/\s+(?=[①②③④⑤⑥⑦⑧⑨⑩])/g, '\n')
        .replace(ASCII_SENSE_MARKER_RE, '\n');
      kept.push(`${header}\n${formattedBody}`.trim());
    }
    cleanedMain = kept.map((k) => `【词性】${k}`).join('\n');
  } else if (cleanedMain.includes('【词义】')) {
    const yiBlocks = cleanedMain.split(/【词义】/).filter((b) => b.trim().length > 0);
    if (yiBlocks.length > 0) {
      cleanedMain = `【词义】${yiBlocks[0]
        .trim()
        .replace(/\s+(?=[①②③④⑤⑥⑦⑧⑨⑩])/g, '\n')
        .replace(ASCII_SENSE_MARKER_RE, '\n')}`;
    }
  }

  let cleanedPoly = polyPart.trim();
  if (cleanedPoly) {
    cleanedPoly = cleanedPoly
      .replace(/^【熟词僻义】\s*/, '【熟词僻义】\n')
      .replace(/:\s+(?=[a-zA-Z~“"])/g, ':\n')
      .replace(/([.!?])\s+(?=[\u4e00-\u9fff])/g, '$1\n');
  }

  const combined = cleanedPoly ? `${cleanedMain}\n${cleanedPoly}` : cleanedMain;
  return combined
    .split('\n')
    .map((line) => cleanCjkText(line))
    .filter(Boolean)
    .join('\n');
}

export function parseMeaningGroups(
  word: Pick<WordItem, 'word' | 'meaning_detail' | 'pos' | 'meaning_cn'>
): { groups: MeaningGroup[]; polysemyNote: string } {
  const detail = (word.meaning_detail || '').trim();
  const polyMarkerIdx = detail.indexOf('【熟词僻义】');
  const rawMain = (polyMarkerIdx >= 0 ? detail.slice(0, polyMarkerIdx) : detail).trim();
  const mainDetail = truncateLeakedNeighbors(rawMain);
  const polyRaw = (
    polyMarkerIdx >= 0 ? detail.slice(polyMarkerIdx + '【熟词僻义】'.length) : ''
  ).trim();

  const groups: MeaningGroup[] = [];

  if (mainDetail.includes('【词性】')) {
    const sections = mainDetail.split(/【词性】/).filter((s) => s.trim().length > 0);
    const seenPos = new Set<string>();

    for (const sec of sections) {
      const { header, body } = splitSectionHeaderAndBody(sec);
      const headerInfo = extractCleanPosHeader(header);
      const pos = headerInfo.pos || normalizePosTag(word.pos) || '释义';

      if (pos !== '释义' && seenPos.has(pos)) {
        break;
      }
      if (pos !== '释义') {
        seenPos.add(pos);
      }

      const subBlocks = body.split(/【词义】/).filter((s) => s.trim().length > 0);
      const primaryBlock = subBlocks[0] ?? '';
      const senses = primaryBlock ? extractSensesFromBody(primaryBlock) : [];

      if (senses.length > 0) {
        groups.push({
          pos,
          phonetic: headerInfo.phonetic,
          formNote: headerInfo.formNote,
          text: senses.join('；'),
          senses,
        });
      }
    }
  } else if (mainDetail) {
    const stripped = mainDetail.replace(/^【写作高频】\s*/, '').trim();
    if (stripped.includes('【词义】') || /[①②③④]/.test(stripped)) {
      const subBlocks = stripped.split(/【词义】/).filter((s) => s.trim().length > 0);
      const senses = extractSensesFromBody(subBlocks[0] ?? stripped);
      if (senses.length > 0) {
        groups.push(...splitInlinePosMeanings(senses.join('；'), word.pos));
      }
    } else {
      groups.push(...splitInlinePosMeanings(stripped, word.pos));
    }
  }

  if (groups.length === 0 && word.meaning_cn && !polyRaw) {
    groups.push(...splitInlinePosMeanings(word.meaning_cn, word.pos));
  }

  let polysemyNote = '';
  if (polyRaw) {
    const lines = polyRaw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const firstLine = lines[0] ?? '';
    const escapedWord = word.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let strippedFirst = firstLine
      .replace(new RegExp(`^${escapedWord}\\b\\s*`, 'i'), '')
      .trim();

    // Case A: First line is pure headword + POS header (e.g., "count n&v") -> parse senses from remaining lines!
    const isPurePosHeader =
      !strippedFirst ||
      /^(?:(?:vt|vi|v|n|adj|adv|prep|conj|pron|num|art|int|aux)\b\.?(?:\s*[/&]\s*(?:vt|vi|v|n|adj|adv|prep|conj|pron|num|art|int|aux)\b\.?)*)$/i.test(
        strippedFirst
      );

    let detectedPos = '';
    const polySenses: string[] = [];

    if (isPurePosHeader) {
      detectedPos = normalizePosTag(strippedFirst) || normalizePosTag(word.pos);
      for (const l of lines.slice(1)) {
        if (!/[\u4e00-\u9fff]/.test(l)) continue;
        // Skip pure Chinese translations of standalone English example sentences in parentheses
        if (/^[（(][^）)]*[）)]$/.test(l)) continue;
        if (
          /^(?:他们|他|她|它|这|那|那个|重要)/.test(l) &&
          (/[。.]$/.test(l) || l.includes('。'))
        ) {
          continue;
        }

        let piece = l.replace(/^\d+\s*[.、]?\s*/, '').trim();
        // Cut off standalone English example sentence inside line (e.g., "3 控诉的罪 The prison was found...")
        piece = piece
          .replace(/\s+(?:[A-Z][a-z]+\s+[a-z]+\s+.+)$/, '')
          .replace(/[:：]\s*[A-Za-z].*$/, '')
          .trim();
        // Normalize "count for 有价值" -> "count for：有价值"
        const phrM = piece.match(/^([a-zA-Z][a-zA-Z\s\-']{2,25})\s+([\u4e00-\u9fff].+)$/);
        if (phrM && !/^(?:vt|vi|v|n|adj|adv|prep|conj)$/i.test(phrM[1].trim())) {
          const zhClean = cleanCjkText(phrM[2]).replace(/\s+[a-zA-Z,\s.]+$/, '').trim();
          piece = `${phrM[1].trim()}：${zhClean}`;
        } else {
          piece = cleanCjkText(piece).replace(/[；;，,\s:：]+$/, '');
        }
        if (piece && /[\u4e00-\u9fff]/.test(piece)) {
          polySenses.push(piece);
        }
      }
      polysemyNote = lines.slice(1).join('\n');
    } else {
      // Check if firstLine holds a phrasal collocation starting with headword (e.g. "crack down vi 制裁...")
      const phraseMatch = firstLine.match(
        new RegExp(
          `^(${escapedWord}\\s+(?:down|up(?:\\s+to)?|out|off|on|in|for|sheet|as\\s+well))\\b\\s*(.*)$`,
          'i'
        )
      );
      let working = strippedFirst;
      let phrasePrefix = '';
      if (phraseMatch) {
        phrasePrefix = phraseMatch[1].trim();
        working = phraseMatch[2].trim();
      }

      const posM = working.match(
        /^((?:vt|vi|v|n|adj|adv|prep|conj|pron|num)\b\.?(?:\s*[/&]\s*(?:vt|vi|v|n|adj|adv|prep|conj|pron|num)\b\.?)*)\s*(.+)$/i
      );
      detectedPos = posM ? normalizePosTag(posM[1]) : normalizePosTag(word.pos);
      let rawDef = posM ? posM[2] : working || lines.join(' · ');

      // Clean minor typos / English fragment leftovers
      rawDef = rawDef
        .replace(/^[a-z]*hensive\s+/i, '')
        .replace(/^·\s*/, '')
        .replace(/[:：]\s*[A-Za-z~].*$/, '')
        .replace(/,\s*To\s+[a-z].*$/i, '')
        .replace(/\s+\b(?:or|of|and|to)\s*$/i, '')
        .trim();

      const polyDef = cleanCjkText(rawDef.replace(/[:：,，\s]+$/, ''));
      const fullDef = phrasePrefix && polyDef ? `${phrasePrefix}：${polyDef}` : polyDef;
      const parsed = splitSenses(fullDef).filter((s) => /[\u4e00-\u9fff]/.test(s));
      if (parsed.length > 0) polySenses.push(...parsed);
      else if (fullDef && /[\u4e00-\u9fff]/.test(fullDef)) polySenses.push(fullDef);
      polysemyNote = lines.slice(1).join('\n');
    }

    const polyPos = detectedPos ? `熟词僻义 · ${detectedPos}` : '熟词僻义';
    if (polySenses.length > 0) {
      groups.push({
        pos: polyPos,
        text: polySenses.join('；'),
        senses: polySenses,
        isPolysemy: true,
      });
    }
  }

  const finalGroups = groups
    .map((g) => ({
      ...g,
      senses: g.senses.length > 0 ? g.senses : splitSenses(g.text),
    }))
    .filter((g) => g.text && g.senses.length > 0 && !POS_PREFIX_RE.test(g.text));

  if (finalGroups.length === 0) {
    const fallbackText = cleanCjkText(word.meaning_cn || '');
    finalGroups.push({
      pos: normalizePosTag(word.pos) || '释义',
      text: fallbackText,
      senses: splitSenses(fallbackText),
    });
  }

  return { groups: finalGroups, polysemyNote };
}

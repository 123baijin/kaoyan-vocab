import type {
  DeckCount,
  ExampleItem,
  GoldenSentenceItem,
  HardWordRankItem,
  MistakeItem,
  OfflineRootFamilyResult,
  PhraseDeckItem,
  RatingValue,
  ReadingSubMode,
  SettingsMap,
  StatsData,
  StoryItem,
  StoryStyle,
  StudyGroupSummary,
  StudyGroupWordItem,
  StudyItem,
  StudyMeta,
  StudyMode,
  WallpaperItem,
  WordDeepDive,
  WordItem,
  WordPhraseItem,
} from '../types';
import { KAOYAN_PHRASES, getBuiltinPhrasesForWord } from '../data/kaoyanPhrases';
import { buildOfflineRootFamily } from '../data/rootFamilies';
import {
  cleanBookPhrases,
  extractAiPhrases,
  extractDeepDive,
  extractPlainMnemonic,
  mergeAiPhrases,
  mergeDeepDive,
  mergePlainMnemonic,
} from './deepDive';
import {
  localDb,
  type CardRecord,
  type GoldenSentenceRecord,
  type StoryRecord,
  type WordRecord,
} from './db';
import { lookupWordBrowser } from './dictionary';
import {
  createEmptyCard,
  deserializeCard,
  formatIntervalCN,
  getPreviewIntervals,
  scheduleReview,
  serializeCard,
} from './fsrs';
import {
  buildDeepDivePrompt,
  buildGoldenSentencesPrompt,
  buildMnemonicPrompt,
  buildPhrasesPrompt,
  buildStoryPrompt,
  callLLM,
  hasConfiguredAICredentials,
  parseDeepDiveResponse,
  parseGoldenSentencesResponse,
  parsePhrasesResponse,
  parseStoryResponse,
  testLLMConnection,
  type GoldenSentenceDraft,
} from './llm';
import { getSettingsMap, saveSettingsPatch } from './settingsStore';
import { generateUuid, getLocalDateString, normalizeWordKey } from './utils';
import { getBuiltinWallpapers } from './wallpapers';

function clampGroupSize(raw: unknown): number {
  const n = Math.floor(Number(raw) || 50);
  return Math.min(200, Math.max(10, n));
}

function getCombinedPhrasesForWordRecord(w: WordRecord): WordPhraseItem[] {
  const key = w.word_key || normalizeWordKey(w.word);
  const builtin = getBuiltinPhrasesForWord(key);
  const ai = extractAiPhrases(w.phrases);
  const book = cleanBookPhrases(w.phrases, key);

  const combined: WordPhraseItem[] = [];
  const seen = new Set<string>();
  for (const list of [ai, builtin, book]) {
    for (const item of list) {
      const norm = item.phrase.toLowerCase().replace(/\s+/g, ' ').trim();
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      combined.push(item);
    }
  }
  return combined;
}

function computePainMetrics() {
  const reviewStats = new Map<
    number,
    { forgotCount: number; hardCount: number; totalReviews: number; lastMissedAt: string | null }
  >();
  for (const l of localDb.reviewLogsById.values()) {
    let entry = reviewStats.get(l.word_id);
    if (!entry) {
      entry = { forgotCount: 0, hardCount: 0, totalReviews: 0, lastMissedAt: null };
      reviewStats.set(l.word_id, entry);
    }
    entry.totalReviews += 1;
    if (l.rating === 1) {
      entry.forgotCount += 1;
      if (!entry.lastMissedAt || l.reviewed_at > entry.lastMissedAt) {
        entry.lastMissedAt = l.reviewed_at;
      }
    } else if (l.rating === 2) {
      entry.hardCount += 1;
      if (!entry.lastMissedAt || l.reviewed_at > entry.lastMissedAt) {
        entry.lastMissedAt = l.reviewed_at;
      }
    }
  }
  return reviewStats;
}

function matchesDeckAndMode(w: WordRecord, deck: string, mode: string): boolean {
  if (deck && deck !== 'all') {
    if (w.deck !== deck && !w.tags.includes(deck)) return false;
  }
  if (mode === 'reading' || mode === 'spelling') {
    if (w.study_mode !== mode) return false;
  }
  return true;
}

function getAllWordsSortedForStudy(): Array<{ word: WordRecord; card: CardRecord }> {
  const rows: Array<{ word: WordRecord; card: CardRecord }> = [];
  for (const w of localDb.wordsById.values()) {
    const c = localDb.cardsByWordId.get(w.id);
    if (!c) continue;
    rows.push({ word: w, card: c });
  }
  rows.sort((a, b) => {
    if (b.word.priority !== a.word.priority) return b.word.priority - a.word.priority;
    return a.word.id - b.word.id;
  });
  return rows;
}

function formatWordItem(w: WordRecord, c: CardRecord): WordItem {
  return {
    id: w.id,
    word: w.word,
    phonetic: w.phonetic,
    pos: w.pos,
    meaning_cn: w.meaning_cn,
    meaning_detail: w.meaning_detail,
    study_mode: w.study_mode,
    deck: w.deck,
    tags: w.tags,
    examples: w.examples,
    mnemonic_book: w.mnemonic_book,
    mnemonic_ai: w.mnemonic_ai,
    mnemonic_ai_updated_at: w.mnemonic_ai_updated_at,
    user_note: w.user_note,
    synonyms: w.synonyms,
    antonyms: w.antonyms,
    derivatives: w.derivatives,
    phrases: w.phrases,
    confusables: w.confusables,
    priority: w.priority,
    skimmed_at: w.skimmed_at,
    card: {
      state: c.state,
      due_at: c.due_at,
      stability: c.stability,
      difficulty: c.difficulty,
      reps: c.reps,
      lapses: c.lapses,
      last_review_at: c.last_review_at,
    },
  };
}

function formatStudyItem(w: WordRecord, c: CardRecord, retention: number): StudyItem {
  const card = deserializeCard(c.fsrs_card_json);
  return {
    ...formatWordItem(w, c),
    nextIntervals: getPreviewIntervals(card, retention),
  };
}

export function getDeckSummaries(): DeckCount[] {
  const preferredOrder = [
    '27必考词',
    '27基础词',
    '真题大纲',
    '写作高频',
    '熟词僻义',
    '生词录入',
    '真题超纲',
  ];
  const counts = new Map<string, number>();
  const allDeckNames = new Set<string>(preferredOrder);

  for (const w of localDb.wordsById.values()) {
    if (w.deck) allDeckNames.add(w.deck);
  }

  for (const name of allDeckNames) {
    let cnt = 0;
    for (const w of localDb.wordsById.values()) {
      if (w.deck === name || w.tags.includes(name)) cnt++;
    }
    if (cnt > 0) counts.set(name, cnt);
  }

  const ordered: DeckCount[] = [];
  for (const name of preferredOrder) {
    const cnt = counts.get(name);
    if (cnt) {
      ordered.push({ deck: name, count: cnt });
      counts.delete(name);
    }
  }
  for (const [deck, count] of counts.entries()) {
    ordered.push({ deck, count });
  }
  return ordered;
}

function buildUnitScope(
  deck: string,
  mode: string,
  rawGroupSize: unknown,
  rawGroupIndex: unknown,
  nowIso: string
) {
  const groupSize = clampGroupSize(rawGroupSize);
  const filtered = getAllWordsSortedForStudy().filter(({ word }) =>
    matchesDeckAndMode(word, deck, mode)
  );

  const totalWords = filtered.length;
  const totalGroups = Math.max(1, Math.ceil(totalWords / groupSize));
  const groupIndex = Math.min(
    Math.max(1, Math.floor(Number(rawGroupIndex) || 1)),
    totalGroups
  );

  const groups: StudyGroupSummary[] = [];
  let activeSlice: Array<{ word: WordRecord; card: CardRecord }> = [];

  if (totalWords === 0) {
    groups.push({
      index: 1,
      total: 0,
      readingTotal: 0,
      firstWord: '',
      lastWord: '',
      unseenCount: 0,
      skimmedPendingCount: 0,
      skimmedReadingPendingCount: 0,
      studiedCount: 0,
      dueCount: 0,
      masteredCount: 0,
    });
  } else {
    for (let i = 0; i < totalGroups; i++) {
      const start = i * groupSize;
      const slice = filtered.slice(start, start + groupSize);
      if (i + 1 === groupIndex) {
        activeSlice = slice;
      }
      let readingTotal = 0;
      let unseenCount = 0;
      let skimmedPendingCount = 0;
      let skimmedReadingPendingCount = 0;
      let studiedCount = 0;
      let dueCount = 0;
      let masteredCount = 0;

      for (const { word: w, card: c } of slice) {
        if (w.study_mode === 'reading') readingTotal++;
        if (c.state === 0) {
          if (w.skimmed_at) {
            skimmedPendingCount++;
            if (w.study_mode === 'reading') skimmedReadingPendingCount++;
          } else {
            unseenCount++;
          }
        } else {
          studiedCount++;
          if (c.due_at <= nowIso) dueCount++;
          if (c.state === 2 && c.stability >= 21) masteredCount++;
        }
      }

      groups.push({
        index: i + 1,
        total: slice.length,
        readingTotal,
        firstWord: slice[0]?.word.word ?? '',
        lastWord: slice[slice.length - 1]?.word.word ?? '',
        unseenCount,
        skimmedPendingCount,
        skimmedReadingPendingCount,
        studiedCount,
        dueCount,
        masteredCount,
      });
    }
  }

  return {
    totalWords,
    totalGroups,
    groupSize,
    groupIndex,
    groups,
    activeSlice,
    activeWordItems: activeSlice.map(
      ({ word: w, card: c }): StudyGroupWordItem => ({
        id: w.id,
        word: w.word,
        phonetic: w.phonetic,
        pos: w.pos,
        meaning_cn: w.meaning_cn,
        study_mode: w.study_mode,
        deck: w.deck,
        skimmed_at: w.skimmed_at,
        state: c.state,
        due_at: c.due_at,
        stability: c.stability,
        reps: c.reps,
      })
    ),
    activeSummary: groups[groupIndex - 1] ?? null,
  };
}

function getPendingSkimmedCount(
  deck: string,
  mode: string,
  activeIds?: Set<number>
): number {
  if (activeIds && activeIds.size === 0) return 0;
  let count = 0;
  const targetMode = mode === 'spelling' ? 'spelling' : 'reading';
  for (const w of localDb.wordsById.values()) {
    if (activeIds && !activeIds.has(w.id)) continue;
    if (deck && deck !== 'all' && w.deck !== deck && !w.tags.includes(deck)) continue;
    if (w.study_mode !== targetMode) continue;
    if (!w.skimmed_at) continue;
    const c = localDb.cardsByWordId.get(w.id);
    if (c && c.state === 0) count++;
  }
  return count;
}

function getTodayLogStats(today: string) {
  const newWordIds = new Set<number>();
  let todayReviewDone = 0;
  const mistakeWordIds = new Set<number>();

  for (const l of localDb.reviewLogsById.values()) {
    if (l.review_date !== today) continue;
    if (l.rating === 1 || l.rating === 2) mistakeWordIds.add(l.word_id);
    try {
      const prev = JSON.parse(l.prev_card_json) as { state?: number };
      if (prev.state === 0) {
        newWordIds.add(l.word_id);
      } else {
        todayReviewDone++;
      }
    } catch {
      todayReviewDone++;
    }
  }

  return {
    todayNewDone: newWordIds.size,
    todayReviewDone,
    todayMistakes: mistakeWordIds.size,
  };
}

export const localEngine = {
  async getGroups(params: {
    deck?: string;
    mode?: string;
    groupSize?: number;
    groupIndex?: number;
    includeWords?: boolean;
  }) {
    await localDb.ensureInitialized();
    const deck = params.deck ?? 'all';
    const mode = params.mode ?? 'all';
    const scope = buildUnitScope(
      deck,
      mode,
      params.groupSize,
      params.groupIndex,
      new Date().toISOString()
    );
    return {
      totalWords: scope.totalWords,
      totalGroups: scope.totalGroups,
      groupSize: scope.groupSize,
      groupIndex: scope.groupIndex,
      groups: scope.groups,
      ...(params.includeWords ? { activeWords: scope.activeWordItems } : {}),
    };
  },

  async getQueue(params: {
    deck?: string;
    mode?: string;
    skimMode?: ReadingSubMode;
    limit?: number;
    groupEnabled?: boolean;
    groupSize?: number;
    groupIndex?: number;
    includeReviewedInUnit?: boolean;
  }) {
    await localDb.ensureInitialized();
    const deck = params.deck ?? 'all';
    const mode = params.mode ?? 'all';
    const skimMode: ReadingSubMode =
      params.skimMode === 'skim' || params.skimMode === 'skimmed_only'
        ? params.skimMode
        : 'normal';
    const groupEnabled = Boolean(params.groupEnabled);
    const includeReviewedInUnit = Boolean(params.includeReviewedInUnit);
    const groupSize = clampGroupSize(params.groupSize);

    const defaultLimit = groupEnabled
      ? Math.max(groupSize, 60)
      : skimMode === 'skim'
      ? 60
      : 40;
    const limit = Math.min(200, Math.max(1, Number(params.limit ?? defaultLimit)));

    const settings = getSettingsMap();
    const dailyNewLimit = Math.max(0, Number(settings.daily_new_limit || 30));
    const dailyReviewLimit = Math.max(1, Number(settings.daily_review_limit || 150));
    const retention = Number(settings.request_retention || 0.9);
    const today = getLocalDateString();
    const nowIso = new Date().toISOString();

    const { todayNewDone, todayReviewDone, todayMistakes } = getTodayLogStats(today);
    const newQuotaLeft = Math.max(0, dailyNewLimit - todayNewDone);
    const reviewQuotaLeft = Math.max(0, dailyReviewLimit - todayReviewDone);

    const readingOnlyFilter = (w: WordRecord) =>
      mode === 'spelling' ? true : w.study_mode === 'reading';

    let queueRows: Array<{ word: WordRecord; card: CardRecord }> = [];
    let pendingSkimmedCount = 0;
    let dueRemaining = 0;
    let newRemaining = 0;
    let groupMeta = {
      enabled: false,
      groupSize,
      groupIndex: 1,
      totalGroups: 1,
      totalWords: 0,
      summary: null as StudyGroupSummary | null,
    };

    if (groupEnabled) {
      const scope = buildUnitScope(deck, mode, groupSize, params.groupIndex, nowIso);
      groupMeta = {
        enabled: true,
        groupSize: scope.groupSize,
        groupIndex: scope.groupIndex,
        totalGroups: scope.totalGroups,
        totalWords: scope.totalWords,
        summary: scope.activeSummary,
      };
      const activeIds = new Set(scope.activeSlice.map((x) => x.word.id));
      pendingSkimmedCount = getPendingSkimmedCount(deck, mode, activeIds);

      if (scope.activeSlice.length > 0) {
        if (skimMode === 'skim') {
          queueRows = scope.activeSlice
            .filter(({ word }) => readingOnlyFilter(word))
            .sort((a, b) => {
              const rank = (x: { word: WordRecord; card: CardRecord }) =>
                x.card.state === 0 && !x.word.skimmed_at ? 0 : x.card.state === 0 ? 1 : 2;
              const rDiff = rank(a) - rank(b);
              if (rDiff !== 0) return rDiff;
              if (b.word.priority !== a.word.priority) return b.word.priority - a.word.priority;
              return a.word.id - b.word.id;
            })
            .slice(0, limit);
        } else if (skimMode === 'skimmed_only') {
          queueRows = scope.activeSlice
            .filter(({ word, card }) => readingOnlyFilter(word) && card.state === 0 && Boolean(word.skimmed_at))
            .sort((a, b) => {
              const sDiff = a.word.skimmed_at.localeCompare(b.word.skimmed_at);
              return sDiff !== 0 ? sDiff : a.word.id - b.word.id;
            })
            .slice(0, limit);
        } else {
          const learning = scope.activeSlice
            .filter(({ card }) => (card.state === 1 || card.state === 3) && card.due_at <= nowIso)
            .sort((a, b) => a.card.due_at.localeCompare(b.card.due_at))
            .slice(0, limit);

          const remAfterLearning = Math.max(0, limit - learning.length);
          const review = scope.activeSlice
            .filter(({ card }) => card.state === 2 && card.due_at <= nowIso)
            .sort((a, b) => {
              if (b.word.priority !== a.word.priority) return b.word.priority - a.word.priority;
              return a.card.due_at.localeCompare(b.card.due_at);
            })
            .slice(0, remAfterLearning);

          const remAfterReview = Math.max(0, remAfterLearning - review.length);
          const newWords = scope.activeSlice
            .filter(({ card }) => card.state === 0)
            .sort((a, b) => {
              const aSk = a.word.skimmed_at ? 0 : 1;
              const bSk = b.word.skimmed_at ? 0 : 1;
              if (aSk !== bSk) return aSk - bSk;
              if (aSk === 0 && a.word.skimmed_at !== b.word.skimmed_at) {
                return a.word.skimmed_at.localeCompare(b.word.skimmed_at);
              }
              if (b.word.priority !== a.word.priority) return b.word.priority - a.word.priority;
              return a.word.id - b.word.id;
            })
            .slice(0, remAfterReview);

          queueRows = [...learning, ...review, ...newWords];

          if (includeReviewedInUnit && queueRows.length === 0) {
            queueRows = [...scope.activeSlice]
              .sort((a, b) => {
                if (a.card.stability !== b.card.stability) return a.card.stability - b.card.stability;
                if (b.word.priority !== a.word.priority) return b.word.priority - a.word.priority;
                return a.word.id - b.word.id;
              })
              .slice(0, limit);
          }
        }

        dueRemaining = scope.activeSlice.filter(
          ({ card }) => card.state !== 0 && card.due_at <= nowIso
        ).length;
        newRemaining = scope.activeSlice.filter(({ card }) => card.state === 0).length;
      }
    } else {
      const pool = getAllWordsSortedForStudy().filter(({ word }) =>
        matchesDeckAndMode(word, deck, mode)
      );
      pendingSkimmedCount = getPendingSkimmedCount(deck, mode);

      if (skimMode === 'skim') {
        queueRows = pool
          .filter(({ word, card }) => readingOnlyFilter(word) && card.state === 0 && !word.skimmed_at)
          .slice(0, limit);
      } else if (skimMode === 'skimmed_only') {
        queueRows = pool
          .filter(({ word, card }) => readingOnlyFilter(word) && card.state === 0 && Boolean(word.skimmed_at))
          .sort((a, b) => {
            const sDiff = a.word.skimmed_at.localeCompare(b.word.skimmed_at);
            return sDiff !== 0 ? sDiff : a.word.id - b.word.id;
          })
          .slice(0, limit);
      } else {
        const learning = pool
          .filter(({ card }) => (card.state === 1 || card.state === 3) && card.due_at <= nowIso)
          .sort((a, b) => a.card.due_at.localeCompare(b.card.due_at))
          .slice(0, limit);

        const remAfterLearning = Math.max(0, limit - learning.length);
        const reviewTake = Math.min(remAfterLearning, reviewQuotaLeft);
        const review = pool
          .filter(({ card }) => card.state === 2 && card.due_at <= nowIso)
          .sort((a, b) => {
            if (b.word.priority !== a.word.priority) return b.word.priority - a.word.priority;
            return a.card.due_at.localeCompare(b.card.due_at);
          })
          .slice(0, reviewTake);

        const remAfterReview = Math.max(0, remAfterLearning - review.length);
        const newTake = Math.min(remAfterReview, newQuotaLeft);
        const newWords = pool
          .filter(({ card }) => card.state === 0)
          .sort((a, b) => {
            const aSk = a.word.skimmed_at ? 0 : 1;
            const bSk = b.word.skimmed_at ? 0 : 1;
            if (aSk !== bSk) return aSk - bSk;
            if (aSk === 0 && a.word.skimmed_at !== b.word.skimmed_at) {
              return a.word.skimmed_at.localeCompare(b.word.skimmed_at);
            }
            if (b.word.priority !== a.word.priority) return b.word.priority - a.word.priority;
            return a.word.id - b.word.id;
          })
          .slice(0, newTake);

        queueRows = [...learning, ...review, ...newWords];
      }

      dueRemaining = pool.filter(({ card }) => card.state !== 0 && card.due_at <= nowIso).length;
      const totalNewAvail = pool.filter(({ card }) => card.state === 0).length;
      newRemaining = Math.min(newQuotaLeft, totalNewAvail);
    }

    const queue = queueRows.map(({ word, card }) => formatStudyItem(word, card, retention));
    const meta: StudyMeta = {
      todayNewDone,
      dailyNewLimit,
      todayReviewDone,
      dailyReviewLimit,
      dueRemaining,
      newRemaining,
      todayMistakes,
      pendingSkimmedCount,
      decks: getDeckSummaries(),
      group: groupMeta,
    };
    return { queue, meta };
  },

  async skimWord(payload: {
    wordId: number;
    deck?: string;
    mode?: string;
    groupEnabled?: boolean;
    groupSize?: number;
    groupIndex?: number;
  }) {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(Number(payload.wordId));
    if (!w) throw new Error('单词不存在');
    const nowIso = new Date().toISOString();
    const effectiveSkim = w.skimmed_at || nowIso;
    if (!w.skimmed_at) {
      const updated: WordRecord = {
        ...w,
        skimmed_at: nowIso,
        updated_at: nowIso,
        user_modified: true,
      };
      await localDb.putWordAndCard(updated, undefined, true, false);
    }

    let activeIds: Set<number> | undefined;
    if (payload.groupEnabled) {
      const scope = buildUnitScope(
        payload.deck ?? 'all',
        payload.mode ?? 'reading',
        payload.groupSize,
        payload.groupIndex,
        nowIso
      );
      activeIds = new Set(scope.activeSlice.map((x) => x.word.id));
    }

    return {
      wordId: w.id,
      skimmed_at: effectiveSkim,
      pendingSkimmedCount: getPendingSkimmedCount(
        payload.deck ?? 'all',
        payload.mode ?? 'reading',
        activeIds
      ),
    };
  },

  async undoSkim(payload: {
    wordId: number;
    deck?: string;
    mode?: string;
    groupEnabled?: boolean;
    groupSize?: number;
    groupIndex?: number;
  }) {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(Number(payload.wordId));
    if (!w) throw new Error('单词不存在');
    const nowIso = new Date().toISOString();
    const updated: WordRecord = {
      ...w,
      skimmed_at: '',
      updated_at: nowIso,
      user_modified: true,
    };
    await localDb.putWordAndCard(updated, undefined, true, false);

    const card = localDb.cardsByWordId.get(updated.id);
    const retention = Number(getSettingsMap().request_retention || 0.9);
    let activeIds: Set<number> | undefined;
    if (payload.groupEnabled) {
      const scope = buildUnitScope(
        payload.deck ?? 'all',
        payload.mode ?? 'reading',
        payload.groupSize,
        payload.groupIndex,
        nowIso
      );
      activeIds = new Set(scope.activeSlice.map((x) => x.word.id));
    }

    return {
      wordId: updated.id,
      item: card ? formatStudyItem(updated, card, retention) : null,
      pendingSkimmedCount: getPendingSkimmedCount(
        payload.deck ?? 'all',
        payload.mode ?? 'reading',
        activeIds
      ),
    };
  },

  async submitReview(payload: {
    wordId: number;
    rating: RatingValue;
    studyMode: StudyMode;
    spellingInput?: string;
    elapsedMs?: number;
  }) {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(Number(payload.wordId));
    const c = localDb.cardsByWordId.get(Number(payload.wordId));
    if (!w || !c) throw new Error('单词不存在');

    const retention = Number(getSettingsMap().request_retention || 0.9);
    const now = new Date();
    const nowIso = now.toISOString();
    const today = getLocalDateString(now);

    const prevCardJson = c.fsrs_card_json;
    const prevCard = deserializeCard(prevCardJson);
    const res = scheduleReview(prevCard, payload.rating, retention, now);
    const nextCard = res.card;
    const newCardJson = serializeCard(nextCard);
    const effectiveMode: StudyMode =
      payload.studyMode === 'spelling' || payload.studyMode === 'reading'
        ? payload.studyMode
        : w.study_mode;

    const updatedCard: CardRecord = {
      word_id: w.id,
      word_key: w.word_key,
      state: nextCard.state,
      due_at: nextCard.due.toISOString(),
      stability: nextCard.stability,
      difficulty: nextCard.difficulty,
      reps: nextCard.reps,
      lapses: nextCard.lapses,
      last_review_at: nowIso,
      fsrs_card_json: newCardJson,
      updated_at: nowIso,
    };

    const savedLog = await localDb.putCardAndLog(
      updatedCard,
      {
        client_id: generateUuid(),
        word_id: w.id,
        word_key: w.word_key,
        rating: Number(payload.rating),
        study_mode: effectiveMode,
        spelling_input: payload.spellingInput ?? null,
        elapsed_ms: Math.max(0, Number(payload.elapsedMs ?? 0)),
        prev_card_json: prevCardJson,
        new_card_json: newCardJson,
        review_date: today,
        reviewed_at: nowIso,
      },
      true
    );

    const { todayMistakes } = getTodayLogStats(today);
    return {
      reviewLogId: savedLog.id ?? 0,
      wordId: w.id,
      nextDueLabel: formatIntervalCN(nextCard.due, now),
      todayMistakes,
    };
  },

  async undoReview(reviewLogId?: number) {
    await localDb.ensureInitialized();
    const res = await localDb.undoReviewTransaction(reviewLogId);
    if (!res) throw new Error('没有可撤销的复习记录');
    const w = localDb.wordsById.get(res.undone.word_id);
    const retention = Number(getSettingsMap().request_retention || 0.9);
    return {
      undoneLogId: res.undone.id ?? 0,
      item: w ? formatStudyItem(w, res.restoredCard, retention) : null,
    };
  },

  async getStats(): Promise<StatsData> {
    await localDb.ensureInitialized();
    const today = getLocalDateString();
    let totalWords = 0;
    let readingCount = 0;
    let spellingCount = 0;
    let stateNew = 0;
    let stateLearning = 0;
    let stateReview = 0;
    let stateMastered = 0;

    for (const w of localDb.wordsById.values()) {
      totalWords++;
      if (w.study_mode === 'spelling') spellingCount++;
      else readingCount++;

      const c = localDb.cardsByWordId.get(w.id);
      if (!c || c.state === 0) stateNew++;
      else if (c.state === 1 || c.state === 3) stateLearning++;
      else if (c.stability >= 21) stateMastered++;
      else stateReview++;
    }

    let todayReviews = 0;
    let todayPassed = 0;
    let todayMistakes = 0;
    const heatCounts = new Map<string, number>();

    for (const l of localDb.reviewLogsById.values()) {
      heatCounts.set(l.review_date, (heatCounts.get(l.review_date) ?? 0) + 1);
      if (l.review_date === today) {
        todayReviews++;
        if (l.rating === 3 || l.rating === 4) todayPassed++;
        else todayMistakes++;
      }
    }

    const heatmap: Array<{ date: string; count: number }> = [];
    for (let offset = 29; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const key = getLocalDateString(d);
      heatmap.push({ date: key, count: heatCounts.get(key) ?? 0 });
    }

    const forecast: Array<{ date: string; count: number }> = [];
    for (let offset = 0; offset < 7; offset++) {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() + offset);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      const minDue = offset === 0 ? '1970-01-01T00:00:00.000Z' : start.toISOString();
      const maxDue = end.toISOString();

      let dueCount = 0;
      for (const c of localDb.cardsByWordId.values()) {
        if (c.state !== 0 && c.due_at >= minDue && c.due_at < maxDue) dueCount++;
      }
      forecast.push({ date: getLocalDateString(start), count: dueCount });
    }

    const decks = getDeckSummaries()
      .map(({ deck }) => {
        let total = 0;
        let spelling = 0;
        let mastered = 0;
        for (const w of localDb.wordsById.values()) {
          if (w.deck === deck || w.tags.includes(deck)) {
            total++;
            if (w.study_mode === 'spelling') spelling++;
            const c = localDb.cardsByWordId.get(w.id);
            if (c && c.state === 2 && c.stability >= 21) mastered++;
          }
        }
        return { deck, total, spelling, mastered };
      })
      .sort((a, b) => b.total - a.total);

    return {
      totalWords,
      readingCount,
      spellingCount,
      states: {
        new: stateNew,
        learning: stateLearning,
        review: stateReview,
        mastered: stateMastered,
      },
      todayReviews,
      todayMistakes,
      todayAccuracy: todayReviews > 0 ? Math.round((todayPassed / todayReviews) * 100) : 100,
      heatmap,
      forecast,
      decks,
    };
  },

  async getWords(params: {
    q?: string;
    deck?: string;
    mode?: string;
    state?: string;
    tag?: string;
    page?: number;
    pageSize?: number;
  }) {
    await localDb.ensureInitialized();
    const q = (params.q ?? '').trim().toLowerCase();
    const deck = params.deck ?? 'all';
    const mode = params.mode ?? 'all';
    const state = params.state ?? 'all';
    const tag = (params.tag ?? '').trim().toLowerCase();
    const page = Math.max(1, Number(params.page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Number(params.pageSize ?? 30)));

    const matched: Array<{ word: WordRecord; card: CardRecord }> = [];
    for (const w of localDb.wordsById.values()) {
      const c = localDb.cardsByWordId.get(w.id);
      if (!c) continue;
      if (q) {
        const hay =
          w.word.toLowerCase().includes(q) ||
          w.meaning_cn.toLowerCase().includes(q) ||
          w.meaning_detail.toLowerCase().includes(q);
        if (!hay) continue;
      }
      if (!matchesDeckAndMode(w, deck, mode)) continue;
      if (state === 'new' && c.state !== 0) continue;
      if (state === 'learning' && c.state !== 1 && c.state !== 3) continue;
      if (state === 'review' && (c.state !== 2 || c.stability >= 21)) continue;
      if (state === 'mastered' && (c.state !== 2 || c.stability < 21)) continue;
      if (tag && !w.tags.some((t) => t.toLowerCase().includes(tag))) continue;
      matched.push({ word: w, card: c });
    }

    matched.sort((a, b) => {
      if (b.word.priority !== a.word.priority) return b.word.priority - a.word.priority;
      return b.word.id - a.word.id;
    });

    const offset = (page - 1) * pageSize;
    return {
      items: matched.slice(offset, offset + pageSize).map(({ word, card }) =>
        formatWordItem(word, card)
      ),
      total: matched.length,
      page,
      pageSize,
      decks: getDeckSummaries(),
    };
  },

  async createWord(payload: {
    word: string;
    phonetic?: string;
    pos?: string;
    meaning_cn: string;
    meaning_detail?: string;
    study_mode?: StudyMode;
    deck?: string;
    user_note?: string;
  }) {
    await localDb.ensureInitialized();
    const cleanWord = (payload.word ?? '').trim();
    if (!cleanWord || !payload.meaning_cn?.trim()) {
      throw new Error('请提供单词和中文释义');
    }
    const key = normalizeWordKey(cleanWord);
    if (localDb.wordsByKey.has(key)) {
      throw new Error(`单词「${cleanWord}」已存在于词库中`);
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const deck = (payload.deck ?? '').trim() || '自定义词库';
    const wordId = localDb.nextWordId++;
    const wordRec: WordRecord = {
      id: wordId,
      word: cleanWord,
      word_key: key,
      phonetic: (payload.phonetic ?? '').trim(),
      pos: (payload.pos ?? '').trim(),
      meaning_cn: payload.meaning_cn.trim(),
      meaning_detail: (payload.meaning_detail || payload.meaning_cn).trim(),
      study_mode: payload.study_mode === 'spelling' ? 'spelling' : 'reading',
      deck,
      tags: [deck],
      examples: [],
      mnemonic_book: '',
      mnemonic_ai: '',
      mnemonic_ai_updated_at: '',
      user_note: (payload.user_note ?? '').trim(),
      synonyms: '',
      antonyms: '',
      derivatives: '',
      phrases: '',
      confusables: '',
      priority: 5,
      skimmed_at: '',
      created_at: nowIso,
      updated_at: nowIso,
      is_custom: true,
      user_modified: true,
    };
    const cardRec: CardRecord = {
      word_id: wordId,
      word_key: key,
      state: 0,
      due_at: nowIso,
      stability: 0,
      difficulty: 0,
      reps: 0,
      lapses: 0,
      last_review_at: null,
      fsrs_card_json: serializeCard(createEmptyCard(now)),
      updated_at: nowIso,
    };

    await localDb.putWordAndCard(wordRec, cardRec, true, true);
    return { item: formatWordItem(wordRec, cardRec) };
  },

  async importText(payload: {
    text: string;
    deck?: string;
    defaultMode?: StudyMode;
    autoEnrich?: boolean;
  }) {
    await localDb.ensureInitialized();
    if (!payload.text?.trim()) throw new Error('导入文本不能为空');
    const targetDeck = (payload.deck ?? '').trim() || '批量导入';
    const lines = payload.text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));

    interface Candidate {
      word: string;
      meaning: string;
      phonetic: string;
      mode: StudyMode;
    }

    const parsed: Candidate[] = [];
    let skipped = 0;

    for (let line of lines) {
      line = line.replace(/^\d+[.、)\s]+/, '').trim();
      if (!line) continue;

      let parts: string[];
      if (line.includes('\t')) parts = line.split('\t').map((s) => s.trim());
      else if (line.includes('|')) parts = line.split('|').map((s) => s.trim());
      else if (line.includes(',')) parts = line.split(',').map((s) => s.trim());
      else {
        const m = line.match(
          /^([a-zA-Z][a-zA-Z\- ']{0,38}?)\s+((?:(?:vt|vi|v|n|adj|adv|prep|conj|pron|num)\.\s*)?[\u4e00-\u9fff].+)$/i
        );
        parts = m ? [m[1].trim(), m[2].trim()] : [line.trim()];
      }

      const rawWord = (parts[0] ?? '').trim().toLowerCase();
      const meaning = (parts[1] ?? '').trim();
      const phonetic = (parts[2] ?? '').trim();
      const modeRaw = (parts[3] ?? '').toLowerCase();
      const mode: StudyMode =
        modeRaw === 'spelling' || modeRaw === '拼写'
          ? 'spelling'
          : modeRaw === 'reading' || modeRaw === '认读'
          ? 'reading'
          : payload.defaultMode === 'spelling'
          ? 'spelling'
          : 'reading';

      if (!rawWord || !/^[a-z][a-z\- ']{0,38}$/.test(rawWord)) {
        skipped++;
        continue;
      }
      parsed.push({ word: rawWord, meaning, phonetic, mode });
    }

    const dictMap = new Map<string, Awaited<ReturnType<typeof lookupWordBrowser>>>();
    let enriched = 0;

    if (payload.autoEnrich !== false) {
      const needLookup = parsed.filter((c) => {
        const ex = localDb.wordsByKey.get(c.word);
        if (!ex) return !c.meaning || !c.phonetic;
        return !ex.phonetic || !ex.pos;
      });
      let cursor = 0;
      const workers = Array.from({ length: Math.min(4, needLookup.length) }, async () => {
        while (true) {
          const idx = cursor++;
          if (idx >= needLookup.length) break;
          const c = needLookup[idx];
          const info = await lookupWordBrowser(c.word);
          if (info.found) {
            dictMap.set(c.word, info);
            enriched++;
          }
        }
      });
      await Promise.all(workers);
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const emptyCardJson = serializeCard(createEmptyCard(now));
    const wordsToPut: WordRecord[] = [];
    const cardsToPut: CardRecord[] = [];
    let created = 0;
    let updated = 0;

    for (const c of parsed) {
      const existing = localDb.wordsByKey.get(c.word);
      const dict = dictMap.get(c.word);

      if (existing) {
        const mergedTags = Array.from(new Set([...existing.tags, targetDeck]));
        const nextMeaning = c.meaning || dict?.meaning_cn || '';
        wordsToPut.push({
          ...existing,
          meaning_cn:
            nextMeaning.length > existing.meaning_cn.length
              ? nextMeaning
              : existing.meaning_cn,
          phonetic: existing.phonetic || c.phonetic || dict?.phonetic || '',
          pos: existing.pos || dict?.pos || '',
          tags: mergedTags,
          updated_at: nowIso,
          user_modified: true,
        });
        updated++;
      } else {
        const finalMeaningCn = c.meaning || dict?.meaning_cn || '';
        if (!finalMeaningCn) {
          skipped++;
          continue;
        }
        const finalDetail =
          c.meaning && dict?.meaning_detail
            ? `${c.meaning}\n${dict.meaning_detail}`
            : dict?.meaning_detail || finalMeaningCn;
        const wordId = localDb.nextWordId++;
        wordsToPut.push({
          id: wordId,
          word: c.word,
          word_key: c.word,
          phonetic: c.phonetic || dict?.phonetic || '',
          pos: dict?.pos || '',
          meaning_cn: finalMeaningCn,
          meaning_detail: finalDetail,
          study_mode: c.mode,
          deck: targetDeck,
          tags: [targetDeck],
          examples: dict?.examples ?? [],
          mnemonic_book: '',
          mnemonic_ai: '',
          mnemonic_ai_updated_at: '',
          user_note: '',
          synonyms: '',
          antonyms: '',
          derivatives: '',
          phrases: '',
          confusables: '',
          priority: 4,
          skimmed_at: '',
          created_at: nowIso,
          updated_at: nowIso,
          is_custom: true,
          user_modified: true,
        });
        cardsToPut.push({
          word_id: wordId,
          word_key: c.word,
          state: 0,
          due_at: nowIso,
          stability: 0,
          difficulty: 0,
          reps: 0,
          lapses: 0,
          last_review_at: null,
          fsrs_card_json: emptyCardJson,
          updated_at: nowIso,
        });
        created++;
      }
    }

    if (wordsToPut.length > 0 || cardsToPut.length > 0) {
      await localDb.putWordsBatch(wordsToPut, cardsToPut, true);
    }

    return { created, updated, enriched, skipped };
  },

  async updateWord(id: number, patch: Partial<WordItem>) {
    await localDb.ensureInitialized();
    const existing = localDb.wordsById.get(id);
    if (!existing) throw new Error('单词不存在');
    const nowIso = new Date().toISOString();
    const updated: WordRecord = {
      ...existing,
      study_mode:
        patch.study_mode === 'spelling' || patch.study_mode === 'reading'
          ? patch.study_mode
          : existing.study_mode,
      meaning_cn:
        typeof patch.meaning_cn === 'string' ? patch.meaning_cn : existing.meaning_cn,
      meaning_detail:
        typeof patch.meaning_detail === 'string'
          ? patch.meaning_detail
          : existing.meaning_detail,
      phonetic: typeof patch.phonetic === 'string' ? patch.phonetic : existing.phonetic,
      pos: typeof patch.pos === 'string' ? patch.pos : existing.pos,
      user_note: typeof patch.user_note === 'string' ? patch.user_note : existing.user_note,
      mnemonic_ai:
        typeof patch.mnemonic_ai === 'string' ? patch.mnemonic_ai : existing.mnemonic_ai,
      deck: typeof patch.deck === 'string' ? patch.deck : existing.deck,
      priority: typeof patch.priority === 'number' ? patch.priority : existing.priority,
      examples: Array.isArray(patch.examples) ? patch.examples : existing.examples,
      tags: Array.isArray(patch.tags) ? patch.tags : existing.tags,
      updated_at: nowIso,
      user_modified: true,
    };
    await localDb.putWordAndCard(updated, undefined, true, false);
    const c = localDb.cardsByWordId.get(id)!;
    return { item: formatWordItem(updated, c) };
  },

  async batchMode(wordIds: number[], study_mode: StudyMode) {
    await localDb.ensureInitialized();
    if (!Array.isArray(wordIds) || wordIds.length === 0) {
      throw new Error('请选择至少一个单词');
    }
    const nowIso = new Date().toISOString();
    const wordsToPut: WordRecord[] = [];
    for (const id of wordIds) {
      const w = localDb.wordsById.get(Number(id));
      if (!w) continue;
      wordsToPut.push({
        ...w,
        study_mode,
        updated_at: nowIso,
        user_modified: true,
      });
    }
    if (wordsToPut.length > 0) {
      await localDb.putWordsBatch(wordsToPut, [], true);
    }
    return { updated: wordsToPut.length, study_mode };
  },

  async deleteWord(id: number) {
    await localDb.ensureInitialized();
    const deleted = await localDb.deleteWord(id);
    if (!deleted) throw new Error('单词不存在');
    return { deleted: true };
  },

  async quickAdd(payload: {
    word: string;
    sentence?: string;
    sourceUrl?: string;
    sourceTitle?: string;
    studyMode?: StudyMode;
    meaningCn?: string;
    phonetic?: string;
  }) {
    await localDb.ensureInitialized();
    const cleanWord = (payload.word ?? '')
      .trim()
      .replace(/^[^a-zA-Z]+|[^a-zA-Z\-']+$/g, '')
      .toLowerCase();

    if (!cleanWord || !/^[a-zA-Z][a-zA-Z\- ']{0,38}$/.test(cleanWord)) {
      throw new Error('请输入有效的英文单词');
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const cleanSentence = (payload.sentence ?? '').trim();
    const sourceLabel = (payload.sourceTitle || payload.sourceUrl || '极速录入')
      .trim()
      .slice(0, 60);

    const existing = localDb.wordsByKey.get(cleanWord);
    if (existing) {
      const examples = [...existing.examples];
      if (
        cleanSentence &&
        !examples.some((e) => e.en.toLowerCase() === cleanSentence.toLowerCase())
      ) {
        examples.unshift({ en: cleanSentence, zh: '', source: sourceLabel });
      }
      const tags = existing.tags.includes('生词录入')
        ? existing.tags
        : [...existing.tags, '生词录入'];

      const updated: WordRecord = {
        ...existing,
        examples: examples.slice(0, 10),
        tags,
        priority: Math.max(existing.priority, 10),
        study_mode:
          payload.studyMode === 'reading' || payload.studyMode === 'spelling'
            ? payload.studyMode
            : existing.study_mode,
        updated_at: nowIso,
        user_modified: true,
      };
      await localDb.putWordAndCard(updated, undefined, true, false);
      const card = localDb.cardsByWordId.get(updated.id)!;
      return {
        status: 'updated' as const,
        lookupFound: true,
        word: formatWordItem(updated, card),
      };
    }

    const lookup = payload.meaningCn?.trim()
      ? {
          found: true,
          word: cleanWord,
          phonetic: payload.phonetic?.trim() ?? '',
          pos: '',
          meaning_cn: payload.meaningCn.trim(),
          meaning_detail: payload.meaningCn.trim(),
          examples: [] as ExampleItem[],
        }
      : await lookupWordBrowser(cleanWord);

    const examples: ExampleItem[] = [];
    if (cleanSentence) {
      examples.push({ en: cleanSentence, zh: '', source: sourceLabel });
    }
    for (const ex of lookup.examples) {
      if (!examples.some((e) => e.en === ex.en)) examples.push(ex);
    }

    const finalPhonetic = payload.phonetic?.trim() || lookup.phonetic;
    const finalMeaning =
      lookup.meaning_cn || '（待补充释义 · 可在词库编辑或配置 DeepSeek Key）';
    const finalDetail = lookup.meaning_detail || finalMeaning;
    const mode: StudyMode = payload.studyMode === 'spelling' ? 'spelling' : 'reading';
    const wordId = localDb.nextWordId++;

    const wordRec: WordRecord = {
      id: wordId,
      word: cleanWord,
      word_key: cleanWord,
      phonetic: finalPhonetic,
      pos: lookup.pos,
      meaning_cn: finalMeaning,
      meaning_detail: finalDetail,
      study_mode: mode,
      deck: '生词录入',
      tags: ['生词录入'],
      examples: examples.slice(0, 8),
      mnemonic_book: '',
      mnemonic_ai: '',
      mnemonic_ai_updated_at: '',
      user_note: '',
      synonyms: '',
      antonyms: '',
      derivatives: '',
      phrases: '',
      confusables: '',
      priority: 10,
      skimmed_at: '',
      created_at: nowIso,
      updated_at: nowIso,
      is_custom: true,
      user_modified: true,
    };
    const cardRec: CardRecord = {
      word_id: wordId,
      word_key: cleanWord,
      state: 0,
      due_at: nowIso,
      stability: 0,
      difficulty: 0,
      reps: 0,
      lapses: 0,
      last_review_at: null,
      fsrs_card_json: serializeCard(createEmptyCard(now)),
      updated_at: nowIso,
    };

    await localDb.putWordAndCard(wordRec, cardRec, true, true);
    return {
      status: 'created' as const,
      lookupFound: lookup.found,
      word: formatWordItem(wordRec, cardRec),
    };
  },

  async getRecentQuickAdd() {
    await localDb.ensureInitialized();
    const items = Array.from(localDb.wordsById.values())
      .filter((w) => w.deck === '生词录入' || w.tags.includes('生词录入'))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, 15)
      .map((w) => formatWordItem(w, localDb.cardsByWordId.get(w.id)!));
    return { items };
  },

  async generateMnemonic(wordId: number, force = false) {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(wordId);
    if (!w) throw new Error('单词不存在');

    const plainExisting = extractPlainMnemonic(w.mnemonic_ai);
    if (!force && plainExisting.length > 0) {
      return {
        mnemonic: w.mnemonic_ai,
        plainMnemonic: plainExisting,
        cached: true,
        updatedAt: w.mnemonic_ai_updated_at,
      };
    }

    const prompt = buildMnemonicPrompt(w);
    if (!hasConfiguredAICredentials()) {
      return { needsApiKey: true, cached: false, prompt };
    }

    const plain = await callLLM(
      prompt,
      '你是一位擅长考研英语词汇教学与词源学的导师，回答简洁清晰、重点突出。'
    );
    const merged = mergePlainMnemonic(w.mnemonic_ai, plain);
    const nowIso = new Date().toISOString();
    await localDb.putWordAndCard(
      {
        ...w,
        mnemonic_ai: merged,
        mnemonic_ai_updated_at: nowIso,
        updated_at: nowIso,
        user_modified: true,
      },
      undefined,
      true,
      false
    );

    return { mnemonic: merged, plainMnemonic: plain, cached: false, updatedAt: nowIso };
  },

  async getMistakes(days = 1) {
    await localDb.ensureInitialized();
    const cleanDays = Math.min(30, Math.max(1, Number(days) || 1));
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - (cleanDays - 1));
    const sinceDate = getLocalDateString(startDate);

    const agg = new Map<
      number,
      { count: number; worst: number; lastAt: string }
    >();
    for (const l of localDb.reviewLogsById.values()) {
      if (l.review_date < sinceDate || (l.rating !== 1 && l.rating !== 2)) continue;
      const cur = agg.get(l.word_id);
      if (!cur) {
        agg.set(l.word_id, {
          count: 1,
          worst: l.rating,
          lastAt: l.reviewed_at,
        });
      } else {
        cur.count += 1;
        cur.worst = Math.min(cur.worst, l.rating);
        if (l.reviewed_at > cur.lastAt) cur.lastAt = l.reviewed_at;
      }
    }

    const items: MistakeItem[] = [];
    for (const [wid, st] of agg.entries()) {
      const w = localDb.wordsById.get(wid);
      if (!w) continue;
      items.push({
        id: w.id,
        word: w.word,
        phonetic: w.phonetic,
        pos: w.pos,
        meaning_cn: w.meaning_cn,
        study_mode: w.study_mode,
        deck: w.deck,
        miss_count: st.count,
        worst_rating: st.worst,
        last_missed_at: st.lastAt,
      });
    }
    items.sort((a, b) => {
      if (a.worst_rating !== b.worst_rating) return a.worst_rating - b.worst_rating;
      if (b.miss_count !== a.miss_count) return b.miss_count - a.miss_count;
      return b.last_missed_at.localeCompare(a.last_missed_at);
    });

    return { sinceDate, days: cleanDays, items: items.slice(0, 50) };
  },

  hydrateStory(s: StoryRecord): StoryItem {
    const goldenSentences: GoldenSentenceItem[] = [];
    for (const g of localDb.goldenById.values()) {
      if (
        (s.id !== undefined && g.story_id === s.id) ||
        (g.story_client_id && g.story_client_id === s.client_id)
      ) {
        goldenSentences.push({
          id: g.id ?? 0,
          story_id: s.id ?? null,
          story_title: s.title,
          en: g.en,
          zh: g.zh,
          structure: g.structure,
          topic: g.topic,
          why: g.why,
          starred: g.starred,
          created_date: g.created_date,
          created_at: g.created_at,
        });
      }
    }
    goldenSentences.sort((a, b) => {
      if (b.starred !== a.starred) return b.starred - a.starred;
      return a.id - b.id;
    });

    return {
      id: s.id ?? 0,
      title: s.title,
      style: s.style,
      words: s.words,
      pairs: s.pairs,
      goldenSentences,
      content_en: s.content_en,
      content_zh: s.content_zh,
      notes: s.notes,
      created_date: s.created_date,
      created_at: s.created_at,
    };
  },

  async saveGoldenDrafts(
    story: StoryRecord | null,
    drafts: GoldenSentenceDraft[],
    today: string,
    nowIso: string
  ): Promise<number> {
    if (!drafts.length) return 0;
    const existingEnSet = new Set<string>();
    for (const g of localDb.goldenById.values()) {
      existingEnSet.add(g.en.trim().toLowerCase());
    }

    let added = 0;
    for (const item of drafts.slice(0, 2)) {
      const cleanEn = item.en.replace(/\*\*/g, '').trim();
      if (!cleanEn || existingEnSet.has(cleanEn.toLowerCase())) continue;
      existingEnSet.add(cleanEn.toLowerCase());

      const rec: GoldenSentenceRecord = {
        client_id: generateUuid(),
        story_id: story?.id ?? null,
        story_client_id: story?.client_id ?? null,
        en: cleanEn,
        zh: item.zh || '',
        structure: item.structure || '',
        topic: item.topic || '',
        why: item.why || '',
        starred: 1,
        created_date: today,
        created_at: nowIso,
        updated_at: nowIso,
      };
      await localDb.putGoldenSentence(rec, true);
      added++;
    }
    return added;
  },

  async generateStory(payload: {
    wordIds: number[];
    style: StoryStyle;
    wordCount?: number;
  }) {
    await localDb.ensureInitialized();
    if (!Array.isArray(payload.wordIds) || payload.wordIds.length === 0) {
      throw new Error('请先选择要串联的错词');
    }
    const words = payload.wordIds
      .map((id) => localDb.wordsById.get(Number(id)))
      .filter((w): w is WordRecord => Boolean(w));
    if (words.length === 0) throw new Error('未找到选中的单词');

    const cleanStyle: StoryStyle =
      payload.style === 'tech_mechanical' || payload.style === 'popular_science'
        ? payload.style
        : 'kaoyan_reading';
    const prompt = buildStoryPrompt(
      words,
      cleanStyle,
      Math.min(280, Math.max(80, Number(payload.wordCount) || 150))
    );

    if (!hasConfiguredAICredentials()) {
      return { needsApiKey: true, prompt };
    }

    const raw = await callLLM(
      prompt,
      'You are an expert English writer for Chinese postgraduate entrance exam (考研英语) students.'
    );
    const parsed = parseStoryResponse(raw, `Daily Vocabulary Story (${getLocalDateString()})`);

    const now = new Date();
    const today = getLocalDateString(now);
    const nowIso = now.toISOString();
    const wordsMeta = words.map((w) => ({
      id: w.id,
      word: w.word,
      phonetic: w.phonetic,
      pos: w.pos,
      meaning_cn: w.meaning_cn,
    }));

    const savedStory = await localDb.putStory(
      {
        client_id: generateUuid(),
        title: parsed.title,
        style: cleanStyle,
        words: wordsMeta,
        pairs: parsed.pairs,
        content_en: parsed.content_en,
        content_zh: parsed.content_zh,
        notes: parsed.notes,
        created_date: today,
        created_at: nowIso,
        updated_at: nowIso,
      },
      true
    );

    await this.saveGoldenDrafts(savedStory, parsed.golden_sentences, today, nowIso);
    return { story: this.hydrateStory(savedStory) };
  },

  async saveManualStory(payload: {
    rawResponse: string;
    title?: string;
    style?: StoryStyle;
    wordIds?: number[];
  }) {
    await localDb.ensureInitialized();
    if (!payload.rawResponse?.trim()) {
      throw new Error('请粘贴 AI 生成的短文内容');
    }

    const wordsMeta = (payload.wordIds ?? [])
      .map((id) => localDb.wordsById.get(Number(id)))
      .filter((w): w is WordRecord => Boolean(w))
      .map((w) => ({
        id: w.id,
        word: w.word,
        phonetic: w.phonetic,
        pos: w.pos,
        meaning_cn: w.meaning_cn,
      }));

    const parsed = parseStoryResponse(
      payload.rawResponse,
      payload.title?.trim() || `错词串烧短文 (${getLocalDateString()})`
    );
    const now = new Date();
    const today = getLocalDateString(now);
    const nowIso = now.toISOString();

    const savedStory = await localDb.putStory(
      {
        client_id: generateUuid(),
        title: parsed.title,
        style: payload.style || 'kaoyan_reading',
        words: wordsMeta,
        pairs: parsed.pairs,
        content_en: parsed.content_en,
        content_zh: parsed.content_zh,
        notes: parsed.notes,
        created_date: today,
        created_at: nowIso,
        updated_at: nowIso,
      },
      true
    );

    await this.saveGoldenDrafts(savedStory, parsed.golden_sentences, today, nowIso);
    return { story: this.hydrateStory(savedStory) };
  },

  async getStories() {
    await localDb.ensureInitialized();
    const sorted = Array.from(localDb.storiesById.values())
      .sort((a, b) => (b.id ?? 0) - (a.id ?? 0))
      .slice(0, 50);
    return { items: sorted.map((s) => this.hydrateStory(s)) };
  },

  async deleteStory(id: number) {
    await localDb.ensureInitialized();
    const deleted = await localDb.deleteStory(id);
    if (!deleted) throw new Error('短文不存在');
    return { deleted: true };
  },

  async getGoldenSentences() {
    await localDb.ensureInitialized();
    const items: GoldenSentenceItem[] = Array.from(localDb.goldenById.values())
      .map((g) => {
        const s =
          (g.story_id ? localDb.storiesById.get(g.story_id) : undefined) ||
          (g.story_client_id ? localDb.storiesByClientId.get(g.story_client_id) : undefined);
        return {
          id: g.id ?? 0,
          story_id: s?.id ?? g.story_id,
          story_title: s?.title ?? null,
          en: g.en,
          zh: g.zh,
          structure: g.structure,
          topic: g.topic,
          why: g.why,
          starred: g.starred,
          created_date: g.created_date,
          created_at: g.created_at,
        };
      })
      .sort((a, b) => {
        if (b.starred !== a.starred) return b.starred - a.starred;
        return b.id - a.id;
      });
    return { items };
  },

  async extractGoldenSentences(storyId: number) {
    await localDb.ensureInitialized();
    const story = localDb.storiesById.get(storyId);
    if (!story) throw new Error('短文不存在');

    const prompt = buildGoldenSentencesPrompt(story);
    if (!hasConfiguredAICredentials()) {
      return { needsApiKey: true, prompt, storyId };
    }

    const raw = await callLLM(
      prompt,
      '你是一位严苛且专业的考研英语写作辅导名师，只甄选真正能用于作文拔高提分的精选金句，绝不凑数。'
    );
    const drafts = parseGoldenSentencesResponse(raw);
    const now = new Date();
    const addedCount = await this.saveGoldenDrafts(
      story,
      drafts,
      story.created_date || getLocalDateString(now),
      now.toISOString()
    );
    const hydrated = this.hydrateStory(story);
    return {
      items: hydrated.goldenSentences,
      addedCount,
      strictFilteredOut: drafts.length === 0,
    };
  },

  async saveGoldenSentence(payload: {
    rawResponse?: string;
    storyId?: number | null;
    en?: string;
    zh?: string;
    structure?: string;
    topic?: string;
    why?: string;
  }) {
    await localDb.ensureInitialized();
    const now = new Date();
    const today = getLocalDateString(now);
    const nowIso = now.toISOString();
    const story = payload.storyId ? localDb.storiesById.get(Number(payload.storyId)) ?? null : null;

    if (payload.rawResponse?.trim()) {
      const drafts = parseGoldenSentencesResponse(payload.rawResponse);
      if (drafts.length === 0) return { addedCount: 0, items: [] };
      const addedCount = await this.saveGoldenDrafts(story, drafts, today, nowIso);
      const { items } = await this.getGoldenSentences();
      return { addedCount, items };
    }

    const en = (payload.en ?? '').replace(/\*\*/g, '').trim();
    if (!en) throw new Error('请输入英文金句内容');

    for (const g of localDb.goldenById.values()) {
      if (g.en.trim().toLowerCase() === en.toLowerCase()) {
        throw new Error('该金句已在金句库中');
      }
    }

    const saved = await localDb.putGoldenSentence(
      {
        client_id: generateUuid(),
        story_id: story?.id ?? null,
        story_client_id: story?.client_id ?? null,
        en,
        zh: (payload.zh ?? '').trim(),
        structure: (payload.structure ?? '').trim(),
        topic: (payload.topic ?? '').trim(),
        why: (payload.why ?? '').trim(),
        starred: 1,
        created_date: today,
        created_at: nowIso,
        updated_at: nowIso,
      },
      true
    );

    const item: GoldenSentenceItem = {
      id: saved.id ?? 0,
      story_id: story?.id ?? null,
      story_title: story?.title ?? null,
      en: saved.en,
      zh: saved.zh,
      structure: saved.structure,
      topic: saved.topic,
      why: saved.why,
      starred: saved.starred,
      created_date: saved.created_date,
      created_at: saved.created_at,
    };
    return { item, addedCount: 1 };
  },

  async updateGoldenSentence(
    id: number,
    patch: Partial<Pick<GoldenSentenceItem, 'starred' | 'zh' | 'structure' | 'topic' | 'why'>>
  ) {
    await localDb.ensureInitialized();
    const existing = localDb.goldenById.get(id);
    if (!existing) throw new Error('金句不存在');
    const saved = await localDb.putGoldenSentence(
      {
        ...existing,
        starred: patch.starred !== undefined ? (patch.starred ? 1 : 0) : existing.starred,
        zh: patch.zh !== undefined ? patch.zh.trim() : existing.zh,
        structure:
          patch.structure !== undefined ? patch.structure.trim() : existing.structure,
        topic: patch.topic !== undefined ? patch.topic.trim() : existing.topic,
        why: patch.why !== undefined ? patch.why.trim() : existing.why,
        updated_at: new Date().toISOString(),
      },
      true
    );
    const s = saved.story_id ? localDb.storiesById.get(saved.story_id) : undefined;
    return {
      item: {
        id: saved.id ?? 0,
        story_id: saved.story_id,
        story_title: s?.title ?? null,
        en: saved.en,
        zh: saved.zh,
        structure: saved.structure,
        topic: saved.topic,
        why: saved.why,
        starred: saved.starred,
        created_date: saved.created_date,
        created_at: saved.created_at,
      },
    };
  },

  async deleteGoldenSentence(id: number) {
    await localDb.ensureInitialized();
    const deleted = await localDb.deleteGoldenSentence(id);
    if (!deleted) throw new Error('金句不存在');
    return { deleted: true, id };
  },

  async getSettings() {
    const settings = getSettingsMap();
    return {
      settings,
      hasApiKey: hasConfiguredAICredentials(settings),
    };
  },

  async saveSettings(patch: Partial<SettingsMap>) {
    await localDb.ensureInitialized();
    const { settings, syncableChanged } = saveSettingsPatch(
      patch as Record<string, unknown>
    );
    if (syncableChanged) {
      await localDb.markSettingsDirty();
    }
    return {
      settings,
      hasApiKey: hasConfiguredAICredentials(settings),
    };
  },

  async testAI() {
    return testLLMConnection();
  },

  async getWallpapers(): Promise<{ items: WallpaperItem[] }> {
    await localDb.ensureInitialized();
    const builtins = getBuiltinWallpapers();
    const customs: WallpaperItem[] = localDb.customWallpapers.map((cw) => ({
      id: cw.id,
      title: cw.title,
      quote: cw.quote,
      subQuote: 'Stay focused, stay persistent.',
      featuredPoster: false,
      url: cw.dataUrl,
      builtin: false,
      filename: cw.filename,
    }));
    return { items: [...builtins, ...customs] };
  },

  async uploadWallpaper(payload: { filename: string; dataUrl: string; title?: string }) {
    await localDb.ensureInitialized();
    const match = payload.dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,/i);
    if (!match) throw new Error('仅支持 PNG / JPG / WebP 图片格式');
    const rawStem =
      (payload.title || payload.filename || 'wallpaper')
        .replace(/\.[^.]+$/, '')
        .slice(0, 32) || 'wallpaper';
    const safeName = `${rawStem}_${Date.now()}`;
    const id = `custom:${safeName}`;
    await localDb.putCustomWallpaper({
      id,
      title: `自选 · ${rawStem}`,
      quote: '心之所向，素履以往。',
      dataUrl: payload.dataUrl,
      filename: safeName,
      created_at: new Date().toISOString(),
    });
    const item: WallpaperItem = {
      id,
      title: `自选 · ${rawStem}`,
      quote: '心之所向，素履以往。',
      subQuote: 'Stay focused, stay persistent.',
      featuredPoster: false,
      url: payload.dataUrl,
      builtin: false,
      filename: safeName,
    };
    return { item };
  },

  async deleteWallpaper(filename: string) {
    await localDb.ensureInitialized();
    await localDb.deleteCustomWallpaper(filename);
    return { deleted: true };
  },

  async getOfflineRootFamily(wordId: number): Promise<OfflineRootFamilyResult | null> {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(wordId);
    if (!w) return null;
    return buildOfflineRootFamily(
      w,
      localDb.wordsById.values(),
      (id) => localDb.cardsByWordId.get(id)
    );
  },

  async getWordDeepDiveData(wordId: number): Promise<{
    word: WordItem | null;
    offlineFamily: OfflineRootFamilyResult | null;
    deepDive: WordDeepDive | null;
    phrases: WordPhraseItem[];
  }> {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(wordId);
    const c = localDb.cardsByWordId.get(wordId);
    if (!w || !c) {
      return { word: null, offlineFamily: null, deepDive: null, phrases: [] };
    }
    return {
      word: formatWordItem(w, c),
      offlineFamily: buildOfflineRootFamily(
        w,
        localDb.wordsById.values(),
        (id) => localDb.cardsByWordId.get(id)
      ),
      deepDive: extractDeepDive(w.mnemonic_ai),
      phrases: getCombinedPhrasesForWordRecord(w),
    };
  },

  async generateWordDeepDive(wordId: number, force = false): Promise<{
    deepDive?: WordDeepDive;
    mnemonicAi?: string;
    cached: boolean;
    needsApiKey?: boolean;
    prompt?: string;
    updatedAt?: string;
  }> {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(wordId);
    if (!w) throw new Error('单词不存在');

    const existing = extractDeepDive(w.mnemonic_ai);
    if (!force && existing) {
      return {
        deepDive: existing,
        mnemonicAi: w.mnemonic_ai,
        cached: true,
        updatedAt: existing.updatedAt || w.mnemonic_ai_updated_at,
      };
    }

    const prompt = buildDeepDivePrompt(w);
    if (!hasConfiguredAICredentials()) {
      return { needsApiKey: true, cached: false, prompt };
    }

    const raw = await callLLM(
      prompt,
      '你是一位精通拉丁/希腊词源学与考研英语命题规律的双语词汇导师。请严格只返回 JSON 对象。'
    );
    const parsed = parseDeepDiveResponse(raw);
    if (!parsed) {
      throw new Error('AI 返回的词源格式解析失败，请稍后重试');
    }

    const nowIso = new Date().toISOString();
    parsed.updatedAt = nowIso;
    const merged = mergeDeepDive(w.mnemonic_ai, parsed);
    await localDb.putWordAndCard(
      {
        ...w,
        mnemonic_ai: merged,
        mnemonic_ai_updated_at: w.mnemonic_ai_updated_at || nowIso,
        updated_at: nowIso,
        user_modified: true,
      },
      undefined,
      true,
      false
    );

    return { deepDive: parsed, mnemonicAi: merged, cached: false, updatedAt: nowIso };
  },

  async saveManualDeepDive(wordId: number, rawResponse: string) {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(wordId);
    if (!w) throw new Error('单词不存在');
    const parsed = parseDeepDiveResponse(rawResponse);
    if (!parsed) {
      throw new Error('未能识别有效的词源 JSON，请确认完整粘贴了 AI 返回的 JSON 内容');
    }
    const nowIso = new Date().toISOString();
    parsed.updatedAt = nowIso;
    const merged = mergeDeepDive(w.mnemonic_ai, parsed);
    await localDb.putWordAndCard(
      {
        ...w,
        mnemonic_ai: merged,
        mnemonic_ai_updated_at: w.mnemonic_ai_updated_at || nowIso,
        updated_at: nowIso,
        user_modified: true,
      },
      undefined,
      true,
      false
    );
    return { deepDive: parsed, mnemonicAi: merged, updatedAt: nowIso };
  },

  async getWordPhrases(wordId: number): Promise<WordPhraseItem[]> {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(wordId);
    if (!w) return [];
    return getCombinedPhrasesForWordRecord(w);
  },

  async generateWordPhrases(wordId: number, force = false): Promise<{
    phrases?: WordPhraseItem[];
    rawPhrases?: string;
    generatedCount?: number;
    cached: boolean;
    needsApiKey?: boolean;
    prompt?: string;
  }> {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(wordId);
    if (!w) throw new Error('单词不存在');

    const existingAi = extractAiPhrases(w.phrases);
    if (!force && existingAi.length > 0) {
      return {
        phrases: getCombinedPhrasesForWordRecord(w),
        rawPhrases: w.phrases,
        generatedCount: existingAi.length,
        cached: true,
      };
    }

    const prompt = buildPhrasesPrompt(w);
    if (!hasConfiguredAICredentials()) {
      return { needsApiKey: true, cached: false, prompt };
    }

    const raw = await callLLM(
      prompt,
      '你是一位考研英语教研专家，擅长提炼真题阅读、完形填空与写作中的高频地道搭配与固定短语。请严格只返回 JSON 对象。'
    );
    const parsed = parsePhrasesResponse(raw, w.word_key || normalizeWordKey(w.word));
    if (parsed.length === 0) {
      throw new Error('AI 返回的短语格式解析失败，请稍后重试');
    }

    const nowIso = new Date().toISOString();
    const mergedRaw = mergeAiPhrases(w.phrases, parsed);
    const updatedWord: WordRecord = {
      ...w,
      phrases: mergedRaw,
      updated_at: nowIso,
      user_modified: true,
    };
    await localDb.putWordAndCard(updatedWord, undefined, true, false);

    return {
      phrases: getCombinedPhrasesForWordRecord(updatedWord),
      rawPhrases: mergedRaw,
      generatedCount: parsed.length,
      cached: false,
    };
  },

  async saveManualPhrases(wordId: number, rawResponse: string) {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(wordId);
    if (!w) throw new Error('单词不存在');
    const parsed = parsePhrasesResponse(rawResponse, w.word_key || normalizeWordKey(w.word));
    if (parsed.length === 0) {
      throw new Error('未能识别有效的短语 JSON，请确认完整粘贴了 AI 返回的 JSON 内容');
    }
    const nowIso = new Date().toISOString();
    const mergedRaw = mergeAiPhrases(w.phrases, parsed);
    const updatedWord: WordRecord = {
      ...w,
      phrases: mergedRaw,
      updated_at: nowIso,
      user_modified: true,
    };
    await localDb.putWordAndCard(updatedWord, undefined, true, false);
    return {
      phrases: getCombinedPhrasesForWordRecord(updatedWord),
      rawPhrases: mergedRaw,
      generatedCount: parsed.length,
    };
  },

  async getHardWords(limit = 60): Promise<{ items: HardWordRankItem[]; totalStruggling: number }> {
    await localDb.ensureInitialized();
    const reviewStats = computePainMetrics();
    const ranked: HardWordRankItem[] = [];

    for (const w of localDb.wordsById.values()) {
      const c = localDb.cardsByWordId.get(w.id);
      if (!c) continue;
      const st = reviewStats.get(w.id);
      const forgotCount = st?.forgotCount ?? 0;
      const hardCount = st?.hardCount ?? 0;
      const totalReviews = st?.totalReviews ?? c.reps;
      const lapses = c.lapses ?? 0;
      const difficulty = c.difficulty ?? 0;

      if (forgotCount === 0 && hardCount === 0 && lapses === 0) continue;

      const painScore = Number(
        (
          forgotCount * 4 +
          hardCount * 2 +
          lapses * 3 +
          Math.max(0, difficulty - 5) * 0.6
        ).toFixed(1)
      );
      if (painScore <= 0) continue;

      ranked.push({
        word: formatWordItem(w, c),
        forgotCount,
        hardCount,
        totalReviews,
        lapses,
        difficulty: Number(difficulty.toFixed(2)),
        painScore,
        lastMissedAt: st?.lastMissedAt ?? null,
        hasDeepDive: Boolean(extractDeepDive(w.mnemonic_ai)),
        phraseCount: getCombinedPhrasesForWordRecord(w).length,
      });
    }

    ranked.sort((a, b) => {
      if (b.painScore !== a.painScore) return b.painScore - a.painScore;
      if (b.forgotCount !== a.forgotCount) return b.forgotCount - a.forgotCount;
      if (b.lapses !== a.lapses) return b.lapses - a.lapses;
      return b.difficulty - a.difficulty;
    });

    return {
      items: ranked.slice(0, Math.max(1, limit)),
      totalStruggling: ranked.length,
    };
  },

  async getHardWordsQueue(wordIds: number[]): Promise<{ queue: StudyItem[] }> {
    await localDb.ensureInitialized();
    const settings = getSettingsMap();
    const retention = Number(settings.request_retention) || 0.9;
    const queue: StudyItem[] = [];
    const seen = new Set<number>();

    for (const wid of wordIds) {
      if (seen.has(wid)) continue;
      seen.add(wid);
      const w = localDb.wordsById.get(wid);
      const c = localDb.cardsByWordId.get(wid);
      if (!w || !c) continue;
      queue.push(formatStudyItem(w, c, retention));
    }
    return { queue };
  },

  async boostWordPriority(wordId: number, priority = 12) {
    await localDb.ensureInitialized();
    const w = localDb.wordsById.get(wordId);
    const c = localDb.cardsByWordId.get(wordId);
    if (!w || !c) throw new Error('单词不存在');
    const nowIso = new Date().toISOString();
    const updated: WordRecord = {
      ...w,
      priority: Math.max(w.priority, priority),
      updated_at: nowIso,
      user_modified: true,
    };
    await localDb.putWordAndCard(updated, undefined, true, false);
    return { word: formatWordItem(updated, c) };
  },

  async getAllPhraseDeck(filter?: {
    category?: string;
    hardOnly?: boolean;
    search?: string;
  }): Promise<{ items: PhraseDeckItem[]; counts: Record<string, number> }> {
    await localDb.ensureInitialized();
    const reviewStats = computePainMetrics();
    const hardWordIds = new Set<number>();
    const wordsByKey = new Map<string, WordRecord>();

    for (const w of localDb.wordsById.values()) {
      wordsByKey.set(w.word_key || normalizeWordKey(w.word), w);
      const c = localDb.cardsByWordId.get(w.id);
      const st = reviewStats.get(w.id);
      if (
        (st && (st.forgotCount > 0 || st.hardCount > 0)) ||
        (c && c.lapses > 0)
      ) {
        hardWordIds.add(w.id);
      }
    }

    const allItems: PhraseDeckItem[] = [];
    const seen = new Set<string>();

    const pushItem = (item: PhraseDeckItem) => {
      const key = `${item.anchorWord.toLowerCase()}::${item.phrase.toLowerCase().replace(/\s+/g, ' ').trim()}`;
      if (seen.has(key)) return;
      seen.add(key);
      allItems.push(item);
    };

    // 1. User's AI-generated phrases (tied to studied words)
    for (const w of localDb.wordsById.values()) {
      const isHard = hardWordIds.has(w.id);
      for (const p of extractAiPhrases(w.phrases)) {
        pushItem({
          ...p,
          anchorWord: w.word,
          anchorWordId: w.id,
          anchorPhonetic: w.phonetic,
          isHardWord: isHard,
        });
      }
    }

    // 2. Curated offline Kaoyan high-frequency phrase bank
    for (const kp of KAOYAN_PHRASES) {
      const w = wordsByKey.get(kp.anchorWord);
      pushItem({
        id: kp.id,
        phrase: kp.phrase,
        meaning: kp.meaning,
        category: kp.category,
        example: kp.example,
        source: 'builtin',
        anchorWord: w ? w.word : kp.anchorWord,
        anchorWordId: w ? w.id : null,
        anchorPhonetic: w ? w.phonetic : '',
        isHardWord: w ? hardWordIds.has(w.id) : false,
      });
    }

    // 3. Cleaned phrases extracted from Hongbaoshu dataset
    for (const w of localDb.wordsById.values()) {
      const key = w.word_key || normalizeWordKey(w.word);
      const isHard = hardWordIds.has(w.id);
      for (const bp of cleanBookPhrases(w.phrases, key)) {
        pushItem({
          ...bp,
          anchorWord: w.word,
          anchorWordId: w.id,
          anchorPhonetic: w.phonetic,
          isHardWord: isHard,
        });
      }
    }

    const counts: Record<string, number> = {
      all: allItems.length,
      阅读高频: 0,
      完形搭配: 0,
      写作高分: 0,
      AI精选: 0,
      红宝原书: 0,
      hardOnly: 0,
    };
    for (const item of allItems) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
      if (item.isHardWord) counts.hardOnly += 1;
    }

    const cat = filter?.category || 'all';
    const q = (filter?.search || '').trim().toLowerCase();
    const filtered = allItems.filter((item) => {
      if (cat !== 'all' && item.category !== cat) return false;
      if (filter?.hardOnly && !item.isHardWord) return false;
      if (q) {
        return (
          item.phrase.toLowerCase().includes(q) ||
          item.meaning.toLowerCase().includes(q) ||
          item.anchorWord.toLowerCase().includes(q)
        );
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (a.isHardWord !== b.isHardWord) return a.isHardWord ? -1 : 1;
      const srcRank = (s: PhraseDeckItem['source']) =>
        s === 'ai' ? 0 : s === 'builtin' ? 1 : 2;
      const sr = srcRank(a.source) - srcRank(b.source);
      if (sr !== 0) return sr;
      return a.phrase.localeCompare(b.phrase);
    });

    return { items: filtered, counts };
  },
};

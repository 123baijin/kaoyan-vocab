import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Flame,
  HelpCircle,
  History,
  Layers,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Palette,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import { FlashCard } from '../components/FlashCard';
import { PhraseStudyView } from '../components/PhraseStudyView';
import { SkimCard } from '../components/SkimCard';
import {
  UnitControlsBar,
  UnitDirectoryDrawer,
  UnitWordlistDrawer,
} from '../components/UnitPanel';
import { WordDeepDiveModal } from '../components/WordDeepDiveModal';
import type {
  RatingValue,
  ReadingSubMode,
  StudyGroupSummary,
  StudyGroupWordItem,
  StudyItem,
  StudyMeta,
  StudyMode,
} from '../types';

interface StudyPageProps {
  accent: 'us' | 'uk';
  refreshSignal: number;
  bgMode: 'off' | 'fixed' | 'rotate';
  themeActive?: boolean;
  focusMode?: boolean;
  modalOpen?: boolean;
  deck: string;
  readingEnabled: boolean;
  readingSubmode: ReadingSubMode;
  spellingEnabled: boolean;
  groupEnabled: boolean;
  groupSize: number;
  groupIndex: number;
  autoPronounce: boolean;
  colorMorphemes: boolean;
  colorPos: boolean;
  senseDividerBar?: boolean;
  senseColorBubbles?: boolean;
  showEtymology?: boolean;
  showPhrases?: boolean;
  studyPhraseMode?: boolean;
  hardDrillIds?: number[];
  onUpdateStudyPrefs: (patch: {
    study_deck?: string;
    study_reading?: boolean;
    study_reading_submode?: ReadingSubMode;
    study_spelling?: boolean;
    study_group_enabled?: boolean;
    study_group_size?: number;
    study_group_index?: number;
    study_focus_mode?: boolean;
    auto_pronounce?: boolean;
    color_morphemes?: boolean;
    color_pos?: boolean;
    sense_divider_bar?: boolean;
    sense_color_bubbles?: boolean;
    show_etymology?: boolean;
    show_phrases?: boolean;
    study_phrase_mode?: boolean;
  }) => void;
  onClearHardDrill?: () => void;
  onGoStatsHardWords?: () => void;
  onToggleFocusMode?: () => void;
  onMistakesUpdated: (count: number) => void;
  onCardReviewed: () => void;
  onGoStories: () => void;
  onOpenShortcuts: () => void;
  onOpenWallpapers: () => void;
  onOpenTheme?: () => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const BASE_DECKS = [
  '27必考词',
  '27基础词',
  '真题大纲',
  '写作高频',
  '熟词僻义',
  '生词录入',
  '真题超纲',
];

type SkimUndoEntry =
  | { kind: 'skim'; item: StudyItem; wasAlreadySkimmed: boolean }
  | { kind: 'easy'; item: StudyItem; reviewLogId: number };

function TogglePill({
  label,
  checked,
  onClick,
  activeCls = 'bg-[var(--accent)] border-[var(--accent)] text-white',
  icon,
  title,
}: {
  label: string;
  checked: boolean;
  onClick: () => void;
  activeCls?: string;
  icon?: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      title={title}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer whitespace-nowrap ${
        checked
          ? activeCls
          : 'bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-muted)] hover:border-[var(--accent)]/60'
      }`}
    >
      <span
        className={`w-2 h-2 rounded-full transition-colors ${
          checked ? 'bg-white' : 'bg-[var(--border-soft)]'
        }`}
      />
      {icon}
      <span>{label}</span>
    </button>
  );
}

export function StudyPage({
  accent,
  refreshSignal,
  bgMode,
  themeActive = false,
  focusMode = false,
  modalOpen = false,
  deck,
  readingEnabled,
  readingSubmode,
  spellingEnabled,
  groupEnabled,
  groupSize,
  groupIndex,
  autoPronounce,
  colorMorphemes,
  colorPos,
  senseDividerBar = true,
  senseColorBubbles = true,
  showEtymology = false,
  showPhrases = false,
  studyPhraseMode = false,
  hardDrillIds,
  onUpdateStudyPrefs,
  onClearHardDrill,
  onGoStatsHardWords,
  onToggleFocusMode,
  onMistakesUpdated,
  onCardReviewed,
  onGoStories,
  onOpenShortcuts,
  onOpenWallpapers,
  onOpenTheme,
  onNotify,
}: StudyPageProps) {
  const [queue, setQueue] = useState<StudyItem[]>([]);
  const [meta, setMeta] = useState<StudyMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [undoStack, setUndoStack] = useState<number[]>([]);
  const [skimUndoStack, setSkimUndoStack] = useState<SkimUndoEntry[]>([]);
  const [sessionDone, setSessionDone] = useState(0);
  const [skimRound, setSkimRound] = useState(1);
  const [forceReviewUnit, setForceReviewUnit] = useState(false);

  // Unit directory & wordlist drawer state
  const [units, setUnits] = useState<StudyGroupSummary[]>([]);
  const [unitWords, setUnitWords] = useState<StudyGroupWordItem[]>([]);
  const [loadingWords, setLoadingWords] = useState(false);
  const [showDirectory, setShowDirectory] = useState(false);
  const [showWordlist, setShowWordlist] = useState(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [deepDiveWordId, setDeepDiveWordId] = useState<number | null>(null);
  const [phraseRefresh, setPhraseRefresh] = useState(0);

  const cardStartRef = useRef<number>(Date.now());
  const unitSkimPoolRef = useRef<StudyItem[]>([]);
  const reqSeqRef = useRef(0);
  const showWordlistRef = useRef(showWordlist);
  showWordlistRef.current = showWordlist;
  const onUpdateStudyPrefsRef = useRef(onUpdateStudyPrefs);
  onUpdateStudyPrefsRef.current = onUpdateStudyPrefs;
  const onMistakesUpdatedRef = useRef(onMistakesUpdated);
  onMistakesUpdatedRef.current = onMistakesUpdated;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const mode =
    readingEnabled && spellingEnabled
      ? 'all'
      : spellingEnabled
      ? 'spelling'
      : 'reading';

  const hardDrillActive = Boolean(hardDrillIds && hardDrillIds.length > 0);
  const effectiveSkimMode: ReadingSubMode = readingEnabled ? readingSubmode : 'normal';
  const isSkimMode = !hardDrillActive && readingEnabled && effectiveSkimMode === 'skim';

  const refreshUnitSummaries = useCallback(
    async (withWords = showWordlistRef.current) => {
      if (!groupEnabled) return;
      try {
        if (withWords) setLoadingWords(true);
        const res = await api.getGroups({
          deck,
          mode,
          groupSize,
          groupIndex,
          includeWords: withWords,
        });
        setUnits(res.groups);
        if (withWords && res.activeWords) {
          setUnitWords(res.activeWords);
        }
      } catch {
        // non-critical background refresh
      } finally {
        if (withWords) setLoadingWords(false);
      }
    },
    [groupEnabled, deck, mode, groupSize, groupIndex]
  );

  const loadQueue = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    setLoading(true);
    try {
      if (hardDrillIds && hardDrillIds.length > 0) {
        const res = await api.getHardWordsQueue(hardDrillIds);
        if (seq !== reqSeqRef.current) return;
        setQueue(res.queue);
        setMeta(null);
        cardStartRef.current = Date.now();
        unitSkimPoolRef.current = [];
        return;
      }

      const queuePromise = api.getQueue({
        deck,
        mode,
        skimMode: effectiveSkimMode,
        limit: groupEnabled
          ? Math.max(groupSize, 60)
          : effectiveSkimMode === 'skim'
          ? 60
          : 40,
        groupEnabled,
        groupSize,
        groupIndex,
        includeReviewedInUnit: forceReviewUnit,
      });
      const groupsPromise = groupEnabled
        ? api.getGroups({
            deck,
            mode,
            groupSize,
            groupIndex,
            includeWords: showWordlistRef.current,
          })
        : Promise.resolve(null);

      const [data, gRes] = await Promise.all([queuePromise, groupsPromise]);
      if (seq !== reqSeqRef.current) return;

      setQueue(data.queue);
      setMeta(data.meta);
      onMistakesUpdatedRef.current(data.meta.todayMistakes);
      cardStartRef.current = Date.now();

      if (isSkimMode && groupEnabled) {
        unitSkimPoolRef.current = data.queue;
      } else {
        unitSkimPoolRef.current = [];
      }

      if (gRes) {
        setUnits(gRes.groups);
        if (gRes.activeWords) {
          setUnitWords(gRes.activeWords);
        }
      }

      // Sync clamped unit index back if deck/mode changed total unit count
      if (
        groupEnabled &&
        data.meta.group?.enabled &&
        data.meta.group.groupIndex !== groupIndex
      ) {
        onUpdateStudyPrefsRef.current({ study_group_index: data.meta.group.groupIndex });
      }
    } catch (err) {
      if (seq === reqSeqRef.current) {
        onNotifyRef.current(err instanceof Error ? err.message : '加载复习队列失败', 'err');
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [
    deck,
    mode,
    effectiveSkimMode,
    groupEnabled,
    groupSize,
    groupIndex,
    forceReviewUnit,
    isSkimMode,
    hardDrillIds,
  ]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue, refreshSignal]);

  // Reset session-scoped transient counters whenever study scope or mode changes
  useEffect(() => {
    setSessionDone(0);
    setSkimRound(1);
    setUndoStack([]);
    setSkimUndoStack([]);
  }, [deck, mode, effectiveSkimMode, groupEnabled, groupSize, groupIndex, hardDrillIds]);

  const currentItem = queue[0] ?? null;

  function resetTransientStateAndUpdate(patch: Parameters<typeof onUpdateStudyPrefs>[0]) {
    setForceReviewUnit(false);
    setSessionDone(0);
    setSkimRound(1);
    setUndoStack([]);
    setSkimUndoStack([]);
    onUpdateStudyPrefs(patch);
  }

  function handleSelectSubmode(sub: ReadingSubMode) {
    if (!readingEnabled) {
      resetTransientStateAndUpdate({ study_reading: true, study_reading_submode: sub });
    } else {
      resetTransientStateAndUpdate({ study_reading_submode: sub });
    }
  }

  function handleToggleReading() {
    if (readingEnabled && !spellingEnabled) {
      resetTransientStateAndUpdate({ study_reading: false, study_spelling: true });
    } else {
      resetTransientStateAndUpdate({ study_reading: !readingEnabled });
    }
  }

  function handleToggleSpelling() {
    if (spellingEnabled && !readingEnabled) {
      resetTransientStateAndUpdate({ study_spelling: false, study_reading: true });
    } else {
      resetTransientStateAndUpdate({ study_spelling: !spellingEnabled });
    }
  }

  function handleToggleGroupEnabled() {
    const next = !groupEnabled;
    if (!next) {
      setShowDirectory(false);
      setShowWordlist(false);
    }
    resetTransientStateAndUpdate({ study_group_enabled: next });
  }

  function handleToggleWordlist() {
    const next = !showWordlist;
    setShowWordlist(next);
    if (next) {
      setShowDirectory(false);
      refreshUnitSummaries(true);
    }
  }

  function handleToggleDirectory() {
    const next = !showDirectory;
    setShowDirectory(next);
    if (next) {
      setShowWordlist(false);
    }
  }

  async function handleSkimNext() {
    if (!currentItem) return;
    const skimmedItem = currentItem;
    const wasAlreadySkimmed = Boolean(skimmedItem.skimmed_at);
    const updatedItem: StudyItem = {
      ...skimmedItem,
      skimmed_at: skimmedItem.skimmed_at || new Date().toISOString(),
    };

    if (groupEnabled) {
      unitSkimPoolRef.current = unitSkimPoolRef.current.map((it) =>
        it.id === skimmedItem.id ? updatedItem : it
      );
    }

    setSkimUndoStack((prev) => [
      ...prev.slice(-19),
      { kind: 'skim', item: skimmedItem, wasAlreadySkimmed },
    ]);
    if (!wasAlreadySkimmed && skimmedItem.card.state === 0) {
      setMeta((prev) =>
        prev ? { ...prev, pendingSkimmedCount: prev.pendingSkimmedCount + 1 } : prev
      );
    }

    const activeGroupIdx = meta?.group?.groupIndex ?? groupIndex;
    const isEndOfRound = queue.length <= 1;

    if (isEndOfRound && groupEnabled && unitSkimPoolRef.current.length > 0) {
      const nextRound = skimRound + 1;
      const unmasteredPool = unitSkimPoolRef.current.filter((it) => it.card.state === 0);
      const nextPool =
        unmasteredPool.length > 0 ? unmasteredPool : unitSkimPoolRef.current;
      setQueue([...nextPool]);
      setSkimRound(nextRound);
      setSessionDone(0);
      onNotify(
        `第 ${activeGroupIdx} 组（${nextPool.length} 词）已完成第 ${skimRound} 轮！自动进入第 ${nextRound} 轮循环`
      );
    } else {
      setQueue((prev) => prev.slice(1));
      setSessionDone((n) => n + 1);
    }

    cardStartRef.current = Date.now();
    onCardReviewed();
    if (window.innerWidth < 768 && window.scrollY > 40) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    try {
      const res = await api.skimWord({
        wordId: skimmedItem.id,
        deck,
        mode,
        groupEnabled,
        groupSize,
        groupIndex: activeGroupIdx,
      });
      setMeta((prev) =>
        prev ? { ...prev, pendingSkimmedCount: res.pendingSkimmedCount } : prev
      );
      if (groupEnabled && !wasAlreadySkimmed) {
        refreshUnitSummaries(showWordlistRef.current);
      }
    } catch (err) {
      setQueue((prev) => [skimmedItem, ...prev]);
      setSessionDone((n) => Math.max(0, n - 1));
      onNotify(err instanceof Error ? err.message : '标记混脸熟失败', 'err');
    }
  }

  async function handleUndoSkim() {
    if (skimUndoStack.length === 0) return;
    const entry = skimUndoStack[skimUndoStack.length - 1];
    const activeGroupIdx = meta?.group?.groupIndex ?? groupIndex;
    setSkimUndoStack((prev) => prev.slice(0, -1));

    if (entry.kind === 'easy') {
      try {
        const res = await api.undoReview(entry.reviewLogId);
        const restored = res.item ?? entry.item;
        setSessionDone((n) => Math.max(0, n - 1));
        if (restored.card.state === 0 && restored.skimmed_at) {
          setMeta((prev) =>
            prev ? { ...prev, pendingSkimmedCount: prev.pendingSkimmedCount + 1 } : prev
          );
        }
        if (groupEnabled) {
          unitSkimPoolRef.current = unitSkimPoolRef.current.map((it) =>
            it.id === restored.id ? restored : it
          );
          refreshUnitSummaries(showWordlistRef.current);
        }
        setQueue((prev) => [restored, ...prev.filter((w) => w.id !== restored.id)]);
        onNotify('已撤回「早就熟了」标记');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '撤销失败', 'err');
      }
      return;
    }

    if (!entry.wasAlreadySkimmed) {
      try {
        const res = await api.undoSkim({
          wordId: entry.item.id,
          deck,
          mode,
          groupEnabled,
          groupSize,
          groupIndex: activeGroupIdx,
        });
        setSessionDone((n) => Math.max(0, n - 1));
        setMeta((prev) =>
          prev ? { ...prev, pendingSkimmedCount: res.pendingSkimmedCount } : prev
        );
        const restored = res.item ?? entry.item;
        if (groupEnabled) {
          unitSkimPoolRef.current = unitSkimPoolRef.current.map((it) =>
            it.id === restored.id ? restored : it
          );
        }
        setQueue((prev) => [restored, ...prev.filter((w) => w.id !== restored.id)]);
        if (groupEnabled) refreshUnitSummaries(showWordlistRef.current);
        onNotify('已撤回上一条混脸熟记录');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '撤销失败', 'err');
      }
    } else {
      setSessionDone((n) => Math.max(0, n - 1));
      setQueue((prev) => [entry.item, ...prev.filter((w) => w.id !== entry.item.id)]);
      onNotify('已回到上一词');
    }
  }

  async function handleRate(rating: RatingValue, spellingInput?: string) {
    if (!currentItem) return;
    const elapsedMs = Date.now() - cardStartRef.current;
    const ratedItem = currentItem;
    const hadPendingSkim = ratedItem.card.state === 0 && Boolean(ratedItem.skimmed_at);
    const activeGroupIdx = meta?.group?.groupIndex ?? groupIndex;

    if (groupEnabled && isSkimMode) {
      unitSkimPoolRef.current = unitSkimPoolRef.current.map((it) =>
        it.id === ratedItem.id ? { ...it, card: { ...it.card, state: 2 } } : it
      );
      if (queue.length <= 1 && unitSkimPoolRef.current.length > 0) {
        const nextRound = skimRound + 1;
        const unmasteredPool = unitSkimPoolRef.current.filter((it) => it.card.state === 0);
        const nextPool =
          unmasteredPool.length > 0 ? unmasteredPool : unitSkimPoolRef.current;
        setQueue([...nextPool]);
        setSkimRound(nextRound);
        setSessionDone(0);
        onNotify(
          `第 ${activeGroupIdx} 组本轮结束，自动进入第 ${nextRound} 轮循环`
        );
      } else {
        setQueue((prev) => prev.slice(1));
        setSessionDone((n) => n + 1);
      }
    } else {
      setQueue((prev) => prev.slice(1));
      setSessionDone((n) => n + 1);
    }

    if (hadPendingSkim) {
      setMeta((prev) =>
        prev
          ? { ...prev, pendingSkimmedCount: Math.max(0, prev.pendingSkimmedCount - 1) }
          : prev
      );
    }
    cardStartRef.current = Date.now();
    if (window.innerWidth < 768 && window.scrollY > 40) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    try {
      const res = await api.submitReview({
        wordId: ratedItem.id,
        rating,
        studyMode: ratedItem.study_mode,
        spellingInput,
        elapsedMs,
      });
      if (isSkimMode) {
        setSkimUndoStack((prev) => [
          ...prev.slice(-19),
          { kind: 'easy', item: ratedItem, reviewLogId: res.reviewLogId },
        ]);
      } else {
        setUndoStack((prev) => [...prev.slice(-19), res.reviewLogId]);
      }
      onMistakesUpdated(res.todayMistakes);
      onCardReviewed();

      if (rating === 1 && !isSkimMode) {
        setQueue((prev) => {
          const idx = Math.min(prev.length, 4);
          const next = [...prev];
          next.splice(idx, 0, ratedItem);
          return next;
        });
      }
      if (groupEnabled) {
        refreshUnitSummaries(showWordlistRef.current);
      }
    } catch (err) {
      setQueue((prev) => [ratedItem, ...prev]);
      onNotify(err instanceof Error ? err.message : '提交复习失败', 'err');
    }
  }

  async function handleUndo() {
    if (undoStack.length === 0) return;
    const logId = undoStack[undoStack.length - 1];
    try {
      const res = await api.undoReview(logId);
      setUndoStack((prev) => prev.slice(0, -1));
      setSessionDone((n) => Math.max(0, n - 1));
      if (res.item) {
        setQueue((prev) => [res.item!, ...prev.filter((w) => w.id !== res.item!.id)]);
        if (res.item.card.state === 0 && res.item.skimmed_at) {
          setMeta((prev) =>
            prev ? { ...prev, pendingSkimmedCount: prev.pendingSkimmedCount + 1 } : prev
          );
        }
      }
      if (groupEnabled) refreshUnitSummaries(showWordlistRef.current);
      onNotify('已撤销上一条评分');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '撤销失败', 'err');
    }
  }

  function handleModeToggled(wordId: number, newMode: StudyMode) {
    setQueue((prev) =>
      prev.map((it) => (it.id === wordId ? { ...it, study_mode: newMode } : it))
    );
    if (groupEnabled) refreshUnitSummaries(showWordlistRef.current);
  }

  function handleMnemonicSaved(wordId: number, mnemonic: string) {
    setQueue((prev) =>
      prev.map((it) => (it.id === wordId ? { ...it, mnemonic_ai: mnemonic } : it))
    );
  }

  function handlePhrasesSaved(wordId: number, rawPhrases: string) {
    setQueue((prev) =>
      prev.map((it) => (it.id === wordId ? { ...it, phrases: rawPhrases } : it))
    );
  }

  const totalSessionCards = sessionDone + queue.length;
  const pct = totalSessionCards > 0 ? Math.round((sessionDone / totalSessionCards) * 100) : 0;

  const groupMeta = meta?.group;
  const activeGroupIndex = groupMeta?.enabled ? groupMeta.groupIndex : groupIndex;
  const totalGroups = groupMeta?.enabled ? groupMeta.totalGroups : Math.max(1, units.length);
  const activeSummary =
    groupMeta?.summary ?? units.find((u) => u.index === activeGroupIndex) ?? null;

  const unitBadge =
    !hardDrillActive && groupEnabled && totalSessionCards > 0
      ? `第 ${activeGroupIndex} 组 · ${Math.min(sessionDone + 1, totalSessionCards)}/${totalSessionCards}`
      : undefined;

  const deckButtons: Array<{ deck: string; count?: number }> = [
    { deck: 'all' },
    ...(meta?.decks && meta.decks.length > 0
      ? meta.decks
      : BASE_DECKS.map((d) => ({ deck: d }))),
  ];
  if (deck !== 'all' && !deckButtons.some((d) => d.deck === deck)) {
    deckButtons.push({ deck });
  }

  return (
    <div className="space-y-3.5">
      {focusMode ? (
        /* Ultra-clean Focus Mode Bar */
        <div className="flex items-center justify-between gap-3 px-1">
          {studyPhraseMode ? (
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <strong className="text-violet-700 dark:text-violet-300">高频短语专注模式</strong>
              <span>· 快捷键 Space/→ 下一条 · 1 不熟 · 3 已掌握</span>
            </div>
          ) : (
            <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
              <span className="font-medium">
                {hardDrillActive ? (
                  <strong className="text-rose-600 dark:text-rose-400 mr-1.5">
                    顽固词专项
                  </strong>
                ) : groupEnabled ? (
                  <strong className="text-[var(--accent)] mr-1.5">
                    第 {activeGroupIndex} 组
                  </strong>
                ) : null}
                <strong className="text-[var(--text-main)]">{sessionDone}</strong> /{' '}
                {totalSessionCards}
              </span>
              <div className="w-24 sm:w-36 h-1.5 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] accent-dynamic-bg transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="tabular-nums">{pct}%</span>
            </div>
          )}

          {onToggleFocusMode && (
            <button
              type="button"
              role="switch"
              aria-checked={true}
              onClick={onToggleFocusMode}
              title="退出专注模式，恢复导航与筛选栏 (快捷键 F / Esc)"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] hover:border-[var(--accent)] text-xs font-medium text-[var(--text-main)] cursor-pointer transition-colors"
            >
              <Minimize2 className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>退出专注</span>
              <kbd className="hidden sm:inline-block px-1 py-0.2 rounded bg-[var(--bg-muted)] text-[10px] font-mono text-[var(--text-muted)]">
                F
              </kbd>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Compact Mobile Summary Bar (Portrait Phone Only) */}
          <div className="md:hidden paper-card rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              {studyPhraseMode ? (
                <span className="font-bold text-violet-700 dark:text-violet-300 truncate">
                  高频短语模式
                </span>
              ) : (
                <>
                  <span className="font-bold text-[var(--accent)] truncate">
                    {hardDrillActive ? '顽固词专项' : deck === 'all' ? '全部词库' : deck}
                  </span>
                  {!hardDrillActive && groupEnabled && (
                    <span className="px-1.5 py-0.5 rounded-md bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold shrink-0">
                      第{activeGroupIndex}组
                    </span>
                  )}
                  <span className="text-[var(--text-muted)] shrink-0">
                    · {hardDrillActive ? 'FSRS死磕' : isSkimMode ? '极速过词' : effectiveSkimMode === 'skimmed_only' ? '熟脸抽查' : 'FSRS'}
                  </span>
                  <span className="font-mono font-semibold text-[var(--text-main)] shrink-0">
                    {sessionDone}/{totalSessionCards}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobileControlsOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-xs font-medium cursor-pointer ${
                  mobileControlsOpen
                    ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                    : 'bg-[var(--bg-muted)] border-[var(--border-soft)] text-[var(--text-main)]'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>筛选</span>
                {mobileControlsOpen ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
              {onToggleFocusMode && (
                <button
                  type="button"
                  onClick={onToggleFocusMode}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-xs font-medium text-[var(--text-main)] cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3 text-[var(--accent)]" />
                  <span>专注</span>
                </button>
              )}
            </div>
          </div>

          <div className={mobileControlsOpen ? 'space-y-3' : 'hidden md:block space-y-3.5'}>
          {/* Deck Pills + Utility Actions */}
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {deckButtons.map(({ deck: d, count }) => (
                <button
                  key={d}
                  onClick={() =>
                    resetTransientStateAndUpdate({ study_deck: d, study_group_index: 1 })
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    deck === d
                      ? 'bg-[var(--accent)] accent-dynamic-bg text-white shadow-xs'
                      : 'bg-[var(--bg-card)] border border-[var(--border-soft)] hover:border-[var(--accent)]'
                  }`}
                >
                  {d === 'all' ? '全部词库' : d}
                  {count !== undefined && (
                    <span className="ml-1 opacity-75 text-[11px]">({count})</span>
                  )}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {onGoStatsHardWords && (
                <button
                  onClick={onGoStatsHardWords}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-xs font-medium hover:border-rose-400 cursor-pointer transition-colors"
                  title="查看反复遗忘的顽固词排行榜并专项死磕"
                >
                  <Flame className="w-3.5 h-3.5 text-rose-500" />
                  顽固词榜
                </button>
              )}

              {onToggleFocusMode && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={false}
                  onClick={onToggleFocusMode}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] hover:border-[var(--accent)] text-xs text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer transition-colors"
                  title="隐藏周围栏框与进度条，专注背词防跳动 (快捷键 F)"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  专注模式
                </button>
              )}

              {onOpenTheme && (
                <button
                  onClick={onOpenTheme}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                    themeActive
                      ? 'bg-[var(--accent)]/10 border-[var(--accent)]/40 text-[var(--accent)] font-medium'
                      : 'bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                  title="切换莫兰迪 PLA Matte 配色与谷歌极光动态渐变"
                >
                  <Palette className="w-3.5 h-3.5 text-[var(--accent)]" />
                  莫兰迪配色
                </button>
              )}

              <button
                onClick={onOpenWallpapers}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                  bgMode !== 'off'
                    ? 'bg-amber-50 dark:bg-amber-950/45 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-medium'
                    : 'bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
                title="开启或切换阳光励志背景图"
              >
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                励志背景
              </button>

              <button
                onClick={onOpenShortcuts}
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                title="快捷键帮助 (?)"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                快捷键
              </button>
            </div>
          </div>

          {/* Persistent Switch Controls Bar */}
          <div className="paper-card rounded-2xl px-3.5 py-2.5 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <TogglePill
                label="认读词"
                checked={readingEnabled}
                onClick={handleToggleReading}
                activeCls="bg-emerald-700 border-emerald-700 text-white"
                title="开启或关闭认读词队列（设置会永久记忆）"
              />
              <TogglePill
                label="拼写词"
                checked={spellingEnabled}
                onClick={handleToggleSpelling}
                activeCls="bg-amber-700 border-amber-700 text-white"
                title="开启或关闭拼写词队列（设置会永久记忆）"
              />
              <TogglePill
                label="按单元分组"
                checked={groupEnabled}
                onClick={handleToggleGroupEnabled}
                activeCls="bg-indigo-600 border-indigo-600 text-white"
                icon={<Layers className="w-3 h-3" />}
                title="像书本单元一样按固定词数（如50词/组）切片背诵，可在本组内循环快过并随时回头重看"
              />

              <span className="h-4 w-px bg-[var(--border-soft)] mx-0.5 hidden sm:inline-block" />

              <TogglePill
                label="自动朗读"
                checked={autoPronounce}
                onClick={() => onUpdateStudyPrefs({ auto_pronounce: !autoPronounce })}
                activeCls="bg-[var(--text-main)] border-[var(--text-main)] text-[var(--bg-paper)]"
                icon={autoPronounce ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                title="切词时是否自动朗读发音（关闭后仍可按 R 或点击喇叭朗读）"
              />
              <TogglePill
                label="词根拆色"
                checked={colorMorphemes}
                onClick={() => onUpdateStudyPrefs({ color_morphemes: !colorMorphemes })}
                activeCls="bg-[#9e2a2b] border-[#9e2a2b] text-white"
                icon={<Sparkles className="w-3 h-3" />}
                title="方案A：前缀琥珀 · 词根深红 · 后缀青绿 3色拆解单词"
              />
              <TogglePill
                label="词性染色"
                checked={colorPos}
                onClick={() => onUpdateStudyPrefs({ color_pos: !colorPos })}
                activeCls="bg-blue-700 border-blue-700 text-white"
                icon={<Palette className="w-3 h-3" />}
                title="方案B：名词蓝 · 动词绿 · 形容词橙 · 熟词僻义红 与释义条呼应"
              />
              <TogglePill
                label="醒目竖杠"
                checked={senseDividerBar}
                onClick={() => onUpdateStudyPrefs({ sense_divider_bar: !senseDividerBar })}
                activeCls="bg-teal-700 border-teal-700 text-white"
                icon={<span aria-hidden="true" className="inline-block w-[2.5px] h-3 rounded-full bg-current" />}
                title="释义之间显示醒目彩色竖杠（折行自动隐藏行首，绝无行尾孤立竖杠）"
              />
              <TogglePill
                label="彩泡分色"
                checked={senseColorBubbles}
                onClick={() => onUpdateStudyPrefs({ sense_color_bubbles: !senseColorBubbles })}
                activeCls="bg-pink-600 border-pink-600 text-white"
                icon={
                  <span aria-hidden="true" className="inline-flex items-center -space-x-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#9ec8eb] border border-white/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#f2bfd0] border border-white/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#a6d3bc] border border-white/80" />
                  </span>
                }
                title="每个义项胶囊自动分配不同莫兰迪柔彩，舒适区分多个词义"
              />

              <span className="h-4 w-px bg-[var(--border-soft)] mx-0.5 hidden sm:inline-block" />

              <TogglePill
                label="前世今生"
                checked={showEtymology}
                onClick={() => onUpdateStudyPrefs({ show_etymology: !showEtymology })}
                activeCls="bg-indigo-600 border-indigo-600 text-white"
                icon={<History className="w-3 h-3" />}
                title="开启后，卡片内自动显示 0ms 离线大词根家族与 AI 词源前世今生剖析"
              />
              <TogglePill
                label="高频短语"
                checked={showPhrases}
                onClick={() => onUpdateStudyPrefs({ show_phrases: !showPhrases })}
                activeCls="bg-emerald-600 border-emerald-600 text-white"
                icon={<BookmarkCheck className="w-3 h-3" />}
                title="开启后，卡片内直接展示该词的高频固定搭配与写作短语"
              />
              <TogglePill
                label="短语模式"
                checked={studyPhraseMode}
                onClick={() => onUpdateStudyPrefs({ study_phrase_mode: !studyPhraseMode })}
                activeCls="bg-violet-700 border-violet-700 text-white"
                icon={<BookOpen className="w-3 h-3" />}
                title="切换为专攻高频短语与固定搭配的独立刷词模式（支持分类与极速过短语）"
              />
            </div>

            {/* Unit Grouping Strip (when toggled ON and not in Phrase Mode) */}
            {!studyPhraseMode && groupEnabled && (
              <UnitControlsBar
                groupSize={groupSize}
                groupIndex={activeGroupIndex}
                totalGroups={totalGroups}
                activeSummary={activeSummary}
                showDirectory={showDirectory}
                showWordlist={showWordlist}
                onToggleDirectory={handleToggleDirectory}
                onToggleWordlist={handleToggleWordlist}
                onSelectGroupSize={(sz) =>
                  resetTransientStateAndUpdate({ study_group_size: sz, study_group_index: 1 })
                }
                onSelectGroupIndex={(idx) =>
                  resetTransientStateAndUpdate({ study_group_index: idx })
                }
              />
            )}

            {/* Reading Sub-mode Selector (hidden in Phrase Mode) */}
            {!studyPhraseMode && readingEnabled && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-soft)]/70">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] mr-1">
                    认读分支：
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectSubmode('normal')}
                    title="常规 FSRS 记忆检验，极速过词刷过的词会自动排在新词最前"
                    className={`px-3 py-1 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      effectiveSkimMode === 'normal'
                        ? 'bg-[var(--text-main)] text-[var(--bg-paper)]'
                        : 'bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    标准认读
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectSubmode('skim')}
                    title={
                      groupEnabled
                        ? '直接显示释义，按空格直接下一个，并在当前这一组内无限循环快过'
                        : '直接显示释义，按空格直接下一个，快速混个脸熟'
                    }
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      effectiveSkimMode === 'skim'
                        ? 'bg-amber-600 text-white'
                        : 'bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    {groupEnabled ? '极速过词（组内循环）' : '极速过词（混脸熟）'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectSubmode('skimmed_only')}
                    title="专门用 FSRS 抽查刚才「极速过词」刷过的单词"
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      effectiveSkimMode === 'skimmed_only'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    熟脸抽查
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        effectiveSkimMode === 'skimmed_only'
                          ? 'bg-white/25 text-white'
                          : 'bg-[var(--accent)]/15 text-[var(--accent)]'
                      }`}
                    >
                      {meta?.pendingSkimmedCount ?? 0}
                    </span>
                  </button>
                </div>

                {effectiveSkimMode === 'skim' && (meta?.pendingSkimmedCount ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSelectSubmode('skimmed_only')}
                    className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    {groupEnabled ? `第 ${activeGroupIndex} 组已混脸熟` : '已混脸熟'}{' '}
                    {meta!.pendingSkimmedCount} 词 → 立即去抽查检验
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Collapsible Unit Directory Grid */}
          {!studyPhraseMode && groupEnabled && showDirectory && (
            <UnitDirectoryDrawer
              units={units}
              groupIndex={activeGroupIndex}
              onSelectGroupIndex={(idx) =>
                resetTransientStateAndUpdate({ study_group_index: idx })
              }
              onClose={() => setShowDirectory(false)}
            />
          )}

          {/* Collapsible Unit Wordlist Drawer */}
          {!studyPhraseMode && groupEnabled && showWordlist && (
            <UnitWordlistDrawer
              accent={accent}
              groupIndex={activeGroupIndex}
              activeSummary={activeSummary}
              unitWords={unitWords}
              loadingWords={loadingWords}
              readingEnabled={readingEnabled}
              onQuickJumpSkim={() => {
                setShowWordlist(false);
                handleSelectSubmode('skim');
              }}
              onQuickJumpNormal={() => {
                setShowWordlist(false);
                handleSelectSubmode('normal');
              }}
              onClose={() => setShowWordlist(false)}
            />
          )}

          {/* Progress Strip (word study only) */}
          {!studyPhraseMode && (
          <div className="paper-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-44 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>
                  {hardDrillActive ? (
                    <strong className="text-rose-600 dark:text-rose-400 mr-1.5">
                      顽固词专项
                    </strong>
                  ) : groupEnabled ? (
                    <strong className="text-indigo-700 dark:text-indigo-300 mr-1.5">
                      第 {activeGroupIndex} 组
                    </strong>
                  ) : null}
                  {isSkimMode ? `第 ${skimRound} 轮快过 ` : '本轮进度 '}
                  <strong className="text-[var(--text-main)]">{sessionDone}</strong> /{' '}
                  {totalSessionCards}
                </span>
                <span>{pct}%</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] accent-dynamic-bg transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            {meta && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                {groupEnabled && activeSummary ? (
                  <>
                    <span>
                      本组已背{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {activeSummary.studiedCount}/{activeSummary.total}
                      </strong>
                    </span>
                    <span>
                      本组待抽查{' '}
                      <strong className="text-amber-700 dark:text-amber-400">
                        {meta.pendingSkimmedCount}
                      </strong>
                    </span>
                    <span>
                      本组待复习 <strong className="text-[var(--text-main)]">{meta.dueRemaining}</strong>
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      今日新词{' '}
                      <strong className="text-[var(--text-main)]">
                        {meta.todayNewDone}/{meta.dailyNewLimit}
                      </strong>
                    </span>
                    <span>
                      已混脸熟{' '}
                      <strong className="text-amber-700 dark:text-amber-400">
                        {meta.pendingSkimmedCount}
                      </strong>
                    </span>
                    <span>
                      待复习 <strong className="text-[var(--text-main)]">{meta.dueRemaining}</strong>
                    </span>
                  </>
                )}
                <span>
                  今日错词{' '}
                  <strong className="text-[var(--accent)]">{meta.todayMistakes}</strong>
                </span>
              </div>
            )}
          </div>
          )}
          </div>
        </>
      )}

      {/* Hard Word Drill Banner */}
      {!studyPhraseMode && hardDrillIds && hardDrillIds.length > 0 && (
        <div className="paper-card rounded-2xl px-4 py-2.5 border border-rose-300/80 dark:border-rose-800/70 bg-rose-50/75 dark:bg-rose-950/30 flex items-center justify-between gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-2 font-semibold text-rose-800 dark:text-rose-200">
            <Flame className="w-4 h-4 text-rose-600 shrink-0" />
            <span>正在「顽固错词专项死磕」模式（本组 {hardDrillIds.length} 词）</span>
          </div>
          {onClearHardDrill && (
            <button
              type="button"
              onClick={onClearHardDrill}
              className="px-2.5 py-1 rounded-xl bg-[var(--bg-card)] border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 font-medium hover:border-rose-500 cursor-pointer"
            >
              退出专项，恢复常规队列
            </button>
          )}
        </div>
      )}

      {/* Card Area OR Dedicated Phrase Mode */}
      {studyPhraseMode ? (
        <PhraseStudyView
          accent={accent}
          autoPronounce={autoPronounce}
          focusMode={focusMode}
          shortcutsDisabled={modalOpen || deepDiveWordId !== null}
          refreshSignal={refreshSignal + phraseRefresh}
          onExitPhraseMode={() => onUpdateStudyPrefs({ study_phrase_mode: false })}
          onOpenDeepDive={(wid) => setDeepDiveWordId(wid)}
          onNotify={onNotify}
        />
      ) : loading ? (
        <div className="paper-card rounded-3xl p-12 flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
          <span className="text-sm">
            {isSkimMode
              ? groupEnabled
                ? `正在装载第 ${activeGroupIndex} 组快过词汇...`
                : '正在装载未混脸熟新词队列...'
              : 'FSRS 正在安排今日最佳记忆队列...'}
          </span>
        </div>
      ) : currentItem ? (
        isSkimMode ? (
          <SkimCard
            item={currentItem}
            accent={accent}
            autoPronounce={autoPronounce}
            colorMorphemes={colorMorphemes}
            colorPos={colorPos}
            senseDividerBar={senseDividerBar}
            senseColorBubbles={senseColorBubbles}
            showEtymology={showEtymology}
            showPhrases={showPhrases}
            canUndo={skimUndoStack.length > 0}
            focusMode={focusMode}
            shortcutsDisabled={modalOpen || deepDiveWordId !== null}
            unitBadge={unitBadge}
            round={skimRound}
            onSkimNext={handleSkimNext}
            onMarkKnownEasy={() => handleRate(4)}
            onUndo={handleUndoSkim}
            onMnemonicSaved={handleMnemonicSaved}
            onPhrasesSaved={handlePhrasesSaved}
            onNotify={onNotify}
          />
        ) : (
          <FlashCard
            item={currentItem}
            accent={accent}
            autoPronounce={autoPronounce}
            colorMorphemes={colorMorphemes}
            colorPos={colorPos}
            senseDividerBar={senseDividerBar}
            senseColorBubbles={senseColorBubbles}
            showEtymology={showEtymology}
            showPhrases={showPhrases}
            canUndo={undoStack.length > 0}
            focusMode={focusMode}
            shortcutsDisabled={modalOpen || deepDiveWordId !== null}
            onRate={handleRate}
            onUndo={handleUndo}
            onModeToggled={handleModeToggled}
            onMnemonicSaved={handleMnemonicSaved}
            onPhrasesSaved={handlePhrasesSaved}
            onNotify={onNotify}
          />
        )
      ) : (
        <div className="paper-card rounded-3xl p-8 sm:p-12 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-xl font-bold">
              {hardDrillActive
                ? '本轮顽固词专项死磕已完成！'
                : groupEnabled && (groupMeta?.totalWords ?? 0) === 0
                ? '当前筛选条件下没有符合的词汇'
                : groupEnabled && effectiveSkimMode === 'skimmed_only'
                ? `第 ${activeGroupIndex} 组已混脸熟的词全部抽查完啦！`
                : groupEnabled && effectiveSkimMode === 'normal'
                ? `第 ${activeGroupIndex} 组（${activeSummary?.total ?? 0} 词）今日任务已全部完成！`
                : effectiveSkimMode === 'skimmed_only'
                ? '已混脸熟的单词全部检验完毕！'
                : effectiveSkimMode === 'skim'
                ? groupEnabled
                  ? `第 ${activeGroupIndex} 组内暂无认读词可快过`
                  : '当前词库的新词已全部混过脸熟！'
                : '当前队列已全部刷完！'}
            </h3>
            <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto">
              {hardDrillActive
                ? '这批反复记不住的硬骨头已经过完一轮巩固复习，FSRS 已记录最新遗忘曲线。你可以再刷一遍或恢复常规背词队列。'
                : groupEnabled && (groupMeta?.totalWords ?? 0) === 0
                ? '例如「写作高频」全部属于拼写词，若关闭了上方「拼写词」开关则会显示为空，开启「拼写词」即可按组练习。'
                : groupEnabled && effectiveSkimMode === 'normal'
                ? '本组新词与到期复习已全部处理。你可以进入下一组，或随时打开「本组词表」、切换「极速过词」重新转一遍本组。'
                : effectiveSkimMode === 'skimmed_only'
                ? '刚刚混过脸熟的词都已进入 FSRS 长期记忆曲线，系统会在遗忘临界点再推送给你。'
                : effectiveSkimMode === 'skim'
                ? groupEnabled && mode === 'all'
                  ? '本组内刚好全是拼写词，可以切换到下一组或回到「标准认读」。'
                  : '可以切换到「熟脸抽查」或「标准认读」对刚刷过的单词进行主动回忆检验。'
                : 'FSRS 已根据你的记忆曲线动态排好下一次复习间隔。现在可以把今日点过「忘了 / 模糊」的单词串成一篇考研短文巩固一遍。'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {hardDrillActive ? (
              <>
                <button
                  onClick={loadQueue}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-rose-600 text-white text-sm font-medium hover:bg-rose-700 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  再刷一遍这批词
                </button>
                {onClearHardDrill && (
                  <button
                    onClick={onClearHardDrill}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] text-sm font-medium hover:border-[var(--accent)] cursor-pointer"
                  >
                    退出专项，返回常规背词
                  </button>
                )}
              </>
            ) : groupEnabled && effectiveSkimMode === 'normal' ? (
              <>
                {activeGroupIndex < totalGroups && (
                  <button
                    onClick={() =>
                      resetTransientStateAndUpdate({
                        study_group_index: activeGroupIndex + 1,
                      })
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium hover:bg-[var(--accent-hover)] cursor-pointer"
                  >
                    <span>进入第 {activeGroupIndex + 1} 组</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                {readingEnabled && (
                  <button
                    onClick={() => handleSelectSubmode('skim')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 cursor-pointer"
                  >
                    <Zap className="w-4 h-4" />
                    用极速过词再刷一遍本组
                  </button>
                )}
                {(groupMeta?.totalWords ?? 0) > 0 && (
                  <button
                    onClick={() => {
                      setSessionDone(0);
                      setForceReviewUnit(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] text-sm font-medium hover:border-[var(--accent)] cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    本组自由复测（不限到期时间）
                  </button>
                )}
                <button
                  onClick={handleToggleWordlist}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] text-sm font-medium hover:border-indigo-500 cursor-pointer"
                >
                  <List className="w-4 h-4" />
                  查看本组词表
                </button>
              </>
            ) : effectiveSkimMode === 'skimmed_only' ? (
              <>
                <button
                  onClick={() => handleSelectSubmode('skim')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  <Zap className="w-4 h-4" />
                  {groupEnabled ? `继续极速过词（第 ${activeGroupIndex} 组）` : '继续极速过词'}
                </button>
                <button
                  onClick={() => handleSelectSubmode('normal')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] text-sm font-medium hover:border-[var(--accent)] cursor-pointer"
                >
                  回到标准认读
                </button>
              </>
            ) : effectiveSkimMode === 'skim' ? (
              <button
                onClick={() => handleSelectSubmode(groupEnabled ? 'normal' : 'skimmed_only')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                {groupEnabled
                  ? '回到标准认读'
                  : `进入熟脸抽查 (${meta?.pendingSkimmedCount ?? 0} 词)`}
              </button>
            ) : (
              <button
                onClick={onGoStories}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                用今日错词生成串烧短文
              </button>
            )}
            {!hardDrillActive && (
              <button
                onClick={loadQueue}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] text-sm font-medium hover:border-[var(--accent)] cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                刷新队列
              </button>
            )}
          </div>
        </div>
      )}

      <WordDeepDiveModal
        wordId={deepDiveWordId}
        accent={accent}
        onClose={() => setDeepDiveWordId(null)}
        onWordMutated={() => {
          setPhraseRefresh((n) => n + 1);
          if (!studyPhraseMode) loadQueue();
        }}
        onNotify={onNotify}
      />
    </div>
  );
}

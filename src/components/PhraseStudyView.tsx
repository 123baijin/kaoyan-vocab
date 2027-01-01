import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  Eye,
  Flame,
  History,
  Loader2,
  RotateCcw,
  Search,
  Shuffle,
  Volume2,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import type { PhraseCategory, PhraseDeckItem } from '../types';
import { speakSentence, speakWord } from '../utils/audio';

interface PhraseStudyViewProps {
  accent: 'us' | 'uk';
  autoPronounce: boolean;
  focusMode?: boolean;
  shortcutsDisabled?: boolean;
  refreshSignal?: number;
  onExitPhraseMode: () => void;
  onOpenDeepDive?: (wordId: number) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const MASTERED_STORAGE_KEY = 'kv_phrase_mastered_v1';

const CATEGORY_TABS: Array<{ key: string; label: string }> = [
  { key: 'all', label: '全部短语' },
  { key: '阅读高频', label: '阅读高频' },
  { key: '完形搭配', label: '完形搭配' },
  { key: '写作高分', label: '写作高分' },
  { key: 'AI精选', label: 'AI 精选' },
  { key: '红宝原书', label: '红宝原书' },
];

const CATEGORY_BADGE: Record<PhraseCategory, string> = {
  阅读高频: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200',
  完形搭配: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
  写作高分: 'bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200',
  红宝原书: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200',
  AI精选: 'bg-purple-100 text-purple-900 dark:bg-purple-950/60 dark:text-purple-200',
};

function readMasteredIds(): Set<string> {
  try {
    const raw = localStorage.getItem(MASTERED_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function PhraseStudyView({
  accent,
  autoPronounce,
  focusMode = false,
  shortcutsDisabled = false,
  refreshSignal = 0,
  onExitPhraseMode,
  onOpenDeepDive,
  onNotify,
}: PhraseStudyViewProps) {
  const [allItems, setAllItems] = useState<PhraseDeckItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [category, setCategory] = useState('all');
  const [hardOnly, setHardOnly] = useState(false);
  const [hideMastered, setHideMastered] = useState(false);
  const [subMode, setSubMode] = useState<'skim' | 'recall'>('skim');
  const [search, setSearch] = useState('');
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Set<string>>(readMasteredIds);

  const autoPronounceRef = useRef(autoPronounce);
  autoPronounceRef.current = autoPronounce;
  const reqSeqRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const loadDeck = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    if (!hasLoadedOnceRef.current) setLoading(true);
    try {
      const res = await api.getAllPhraseDeck({
        category,
        hardOnly,
        search,
      });
      if (seq !== reqSeqRef.current) return;
      hasLoadedOnceRef.current = true;
      setAllItems(res.items);
      setCounts(res.counts);
      setIndex(0);
      setFlipped(false);
    } catch (err) {
      if (seq === reqSeqRef.current) {
        onNotify(err instanceof Error ? err.message : '加载短语库失败', 'err');
      }
    } finally {
      if (seq === reqSeqRef.current) setLoading(false);
    }
  }, [category, hardOnly, search, onNotify]);

  useEffect(() => {
    void loadDeck();
  }, [loadDeck, refreshSignal]);

  const deckItems = useMemo(() => {
    if (!hideMastered) return allItems;
    return allItems.filter((item) => !masteredIds.has(item.id));
  }, [allItems, hideMastered, masteredIds]);

  const safeIndex = deckItems.length > 0 ? index % deckItems.length : 0;
  const current = deckItems[safeIndex] ?? null;

  useEffect(() => {
    if (current && autoPronounceRef.current) {
      speakSentence(current.phrase);
    }
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function persistMastered(next: Set<string>) {
    setMasteredIds(next);
    try {
      localStorage.setItem(MASTERED_STORAGE_KEY, JSON.stringify(Array.from(next)));
    } catch {
      // ignore storage errors
    }
  }

  const goNext = useCallback(() => {
    if (deckItems.length === 0) return;
    setFlipped(false);
    setIndex((prev) => (prev + 1) % deckItems.length);
  }, [deckItems.length]);

  const goPrev = useCallback(() => {
    if (deckItems.length === 0) return;
    setFlipped(false);
    setIndex((prev) => (prev - 1 + deckItems.length) % deckItems.length);
  }, [deckItems.length]);

  const markMastered = useCallback(
    (item: PhraseDeckItem, mastered: boolean) => {
      const next = new Set(masteredIds);
      const willRemoveCurrent = hideMastered && mastered && !masteredIds.has(item.id);
      if (mastered) next.add(item.id);
      else next.delete(item.id);
      persistMastered(next);
      if (deckItems.length > 0) {
        setFlipped(false);
        if (willRemoveCurrent) {
          const nextLen = deckItems.length - 1;
          setIndex((prev) => (nextLen > 0 ? prev % nextLen : 0));
        } else {
          setIndex((prev) => (prev + 1) % deckItems.length);
        }
      }
    },
    [masteredIds, deckItems.length, hideMastered]
  );

  function handleShuffle() {
    if (allItems.length <= 1) return;
    const copy = [...allItems];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setAllItems(copy);
    setIndex(0);
    setFlipped(false);
    onNotify('短语队列已随机打乱');
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shortcutsDisabled || !current) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTyping) return;

      const key = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        if (subMode === 'recall' && !flipped) {
          setFlipped(true);
        } else {
          goNext();
        }
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
        return;
      }
      if (key === 'r') {
        e.preventDefault();
        speakSentence(current.phrase);
        return;
      }
      if (key === '1') {
        e.preventDefault();
        markMastered(current, false);
        return;
      }
      if (key === '3') {
        e.preventDefault();
        markMastered(current, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutsDisabled, current, subMode, flipped, goNext, goPrev, markMastered]);

  const masteredInCurrentFilter = useMemo(
    () => allItems.filter((item) => masteredIds.has(item.id)).length,
    [allItems, masteredIds]
  );

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Control Strip */}
      {!focusMode && (
        <div className="paper-card rounded-2xl p-3 sm:p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-semibold">
                <BookmarkCheck className="w-3.5 h-3.5" />
                高频短语专练模式
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                当前筛选 {deckItems.length} 条 · 已掌握 {masteredInCurrentFilter}/{allItems.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] text-xs hover:border-[var(--accent)] cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                乱序
              </button>
              <button
                type="button"
                onClick={onExitPhraseMode}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] text-xs hover:border-[var(--accent)] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                返回背单词
              </button>
            </div>
          </div>

          {/* Category + Mode Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_TABS.map((tab) => {
              const cnt = counts[tab.key] ?? 0;
              const active = category === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setCategory(tab.key)}
                  className={`px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white border-[var(--accent)] font-semibold'
                      : 'bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-main)] hover:border-[var(--accent)]'
                  }`}
                >
                  {tab.label} ({cnt})
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setHardOnly((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                hardOnly
                  ? 'bg-rose-600 text-white border-rose-600 font-semibold'
                  : 'bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-main)] hover:border-rose-400'
              }`}
            >
              <Flame className="w-3 h-3" />
              仅顽固词搭配 ({counts.hardOnly ?? 0})
            </button>
          </div>

          {/* Sub-mode + Search */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-soft)]/70">
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="inline-flex rounded-xl border border-[var(--border-soft)] bg-[var(--bg-paper)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSubMode('skim');
                    setFlipped(false);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer ${
                    subMode === 'skim'
                      ? 'bg-[var(--accent)] text-white font-semibold'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  极速过短语
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubMode('recall');
                    setFlipped(false);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer ${
                    subMode === 'recall'
                      ? 'bg-[var(--accent)] text-white font-semibold'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  回忆自测
                </button>
              </div>

              <button
                type="button"
                onClick={() => setHideMastered((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs border cursor-pointer ${
                  hideMastered
                    ? 'bg-emerald-600 text-white border-emerald-600 font-medium'
                    : 'bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-muted)]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                跳过已掌握
              </button>

              {masteredIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    persistMastered(new Set());
                    onNotify('已重置短语掌握状态');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-xl text-xs text-[var(--text-muted)] hover:bg-[var(--bg-muted)] cursor-pointer"
                  title="清空已掌握记录"
                >
                  <RotateCcw className="w-3 h-3" />
                  重置
                </button>
              )}
            </div>

            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜短语 / 释义 / 核心词..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-[var(--bg-card)] border border-[var(--border-soft)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Card Area */}
      {loading ? (
        <div className="paper-card rounded-3xl p-12 flex items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--accent)]" />
          正在装载高频短语库...
        </div>
      ) : !current ? (
        <div className="paper-card rounded-3xl p-10 text-center space-y-3">
          <p className="text-base font-semibold">当前筛选条件下暂无短语</p>
          <p className="text-xs text-[var(--text-muted)]">
            你可以关闭“跳过已掌握 / 仅顽固词搭配”，或切换到其他短语分类。
          </p>
          <div className="flex justify-center gap-2 pt-1">
            {hideMastered && (
              <button
                type="button"
                onClick={() => setHideMastered(false)}
                className="px-3.5 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer"
              >
                显示全部短语
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setHardOnly(false);
                setSearch('');
              }}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-soft)] text-xs font-medium cursor-pointer"
            >
              重置筛选
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 pb-24 md:pb-0">
          <div
            onTouchStart={(e) => {
              if (e.touches.length !== 1) return;
              const el = e.target as HTMLElement | null;
              if (el?.closest('button, a, input, textarea')) return;
              dragStartRef.current = {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY,
                active: true,
              };
            }}
            onTouchCancel={() => {
              dragStartRef.current.active = false;
            }}
            onTouchEnd={(e) => {
              const st = dragStartRef.current;
              if (!st.active || e.changedTouches.length === 0) return;
              st.active = false;
              const dx = e.changedTouches[0].clientX - st.x;
              const dy = e.changedTouches[0].clientY - st.y;
              if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
              if (dx < 0) goNext();
              else goPrev();
            }}
            className="paper-card rounded-3xl p-4 sm:p-8 min-h-[280px] sm:min-h-[340px] flex flex-col justify-between transition-all"
          >
            {/* Card Meta Header */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    CATEGORY_BADGE[current.category] || CATEGORY_BADGE.AI精选
                  }`}
                >
                  {current.category}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--bg-muted)] text-[var(--text-muted)] font-mono">
                  {safeIndex + 1} / {deckItems.length}
                </span>
                {current.isHardWord && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                    <Flame className="w-3 h-3" />
                    顽固词关联
                  </span>
                )}
                {masteredIds.has(current.id) && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                    已掌握
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {current.anchorWordId && onOpenDeepDive && (
                  <button
                    type="button"
                    onClick={() => onOpenDeepDive(current.anchorWordId!)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 text-xs font-medium hover:border-indigo-400 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    母词「{current.anchorWord}」前世今生
                  </button>
                )}
              </div>
            </div>

            {/* Center Phrase Display */}
            <div className="py-5 sm:py-8 space-y-4 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-3 flex-wrap">
                <h2 className="text-[1.8rem] sm:text-4xl lg:text-[2.6rem] font-extrabold font-serif tracking-tight leading-snug text-[var(--text-main)]">
                  {current.phrase}
                </h2>
                <button
                  type="button"
                  onClick={() => speakSentence(current.phrase)}
                  className="p-2 sm:p-2.5 rounded-2xl bg-[var(--bg-paper)] border border-[var(--border-soft)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                  title="朗读短语 (R)"
                >
                  <Volume2 className="w-5 h-5 text-[var(--accent)]" />
                </button>
              </div>

              <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-[var(--text-muted)]">
                <span>关联词汇：</span>
                <button
                  type="button"
                  onClick={() => speakWord(current.anchorWord, accent)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--bg-paper)] border border-[var(--border-soft)] font-semibold text-[var(--text-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  {current.anchorWord}
                  {current.anchorPhonetic && (
                    <span className="font-mono font-normal text-[var(--text-muted)]">
                      {current.anchorPhonetic}
                    </span>
                  )}
                </button>
              </div>

              {subMode === 'skim' || flipped ? (
                <div className="space-y-3 pt-2 border-t border-[var(--border-soft)]/70 text-left">
                  <div className="text-base sm:text-xl font-bold text-[var(--text-main)] leading-relaxed">
                    {current.meaning}
                  </div>
                  {current.example && (
                    <div className="rounded-2xl p-3 bg-[var(--bg-paper)]/80 border border-[var(--border-soft)] flex items-start justify-between gap-2 text-xs sm:text-sm text-[var(--text-muted)]">
                      <span className="italic leading-relaxed">{current.example}</span>
                      <button
                        type="button"
                        onClick={() => speakSentence(current.example!)}
                        className="p-1.5 rounded-xl hover:bg-[var(--bg-muted)] shrink-0 cursor-pointer"
                        title="朗读例句"
                      >
                        <Volume2 className="w-4 h-4 text-[var(--accent)]" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="pt-4">
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[var(--bg-paper)] border border-[var(--border-soft)] text-sm font-medium text-[var(--text-main)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <Eye className="w-4 h-4 text-[var(--accent)]" />
                    先回忆搭配意思，点击显示解析 (Space)
                  </button>
                </div>
              )}
            </div>

            <div className="hidden sm:flex items-center justify-between text-[11px] text-[var(--text-muted)] pt-2 border-t border-[var(--border-soft)]/60">
              <span>快捷键：Space / → 下一个 · ← 上一个 · R 朗读 · 1 不熟 · 3 已掌握</span>
              <span>来源：{current.source === 'ai' ? 'AI 提炼' : current.source === 'builtin' ? '考研核心搭配库' : '红宝原书'}</span>
            </div>
          </div>

          {/* Action Bar (thumb-docked on portrait mobile) */}
          <div
            className={`fixed md:static left-3 right-3 z-20 ${
              focusMode
                ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
                : 'bottom-[calc(62px+env(safe-area-inset-bottom))]'
            } flex items-center gap-2`}
          >
            <button
              type="button"
              onClick={goPrev}
              className="px-3.5 py-3.5 rounded-2xl bg-[var(--bg-card)]/95 backdrop-blur-md border border-[var(--border-soft)] text-sm font-medium hover:border-[var(--accent)] cursor-pointer shadow-md md:shadow-none"
              title="上一条 (←)"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => markMastered(current, false)}
              className="px-3.5 sm:px-4 py-3.5 rounded-2xl bg-amber-50/95 dark:bg-amber-950/75 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-semibold cursor-pointer shadow-md md:shadow-none"
            >
              还不熟 (1)
            </button>

            <button
              type="button"
              onClick={() => markMastered(current, true)}
              className="px-3.5 sm:px-4 py-3.5 rounded-2xl bg-emerald-50/95 dark:bg-emerald-950/75 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm font-semibold cursor-pointer shadow-md md:shadow-none"
            >
              已掌握 (3)
            </button>

            <button
              type="button"
              onClick={() => {
                if (subMode === 'recall' && !flipped) {
                  setFlipped(true);
                } else {
                  goNext();
                }
              }}
              className="flex-1 py-3.5 px-4 rounded-2xl bg-[var(--accent)] accent-dynamic-bg hover:bg-[var(--accent-hover)] text-white font-bold text-sm sm:text-base shadow-lg md:shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                {subMode === 'recall' && !flipped ? '查看中文解析' : '下一个短语'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

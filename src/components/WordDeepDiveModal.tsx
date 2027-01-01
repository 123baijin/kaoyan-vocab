import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Loader2,
  Plus,
  Volume2,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { HardWordRankItem, WordItem } from '../types';
import { speakWord } from '../utils/audio';
import { parseMeaningGroups } from '../utils/meaning';
import { getPosPalette } from '../utils/posColors';
import { MeaningRows } from './MeaningRows';
import { WordEtymologyPanel } from './WordEtymologyPanel';
import { WordPhrasesPanel } from './WordPhrasesPanel';

interface WordDeepDiveModalProps {
  wordId: number | null;
  painInfo?: HardWordRankItem | null;
  accent?: 'us' | 'uk';
  onClose: () => void;
  onStartDrillWords?: (wordIds: number[]) => void;
  onWordMutated?: () => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

export function WordDeepDiveModal({
  wordId,
  painInfo,
  accent = 'us',
  onClose,
  onStartDrillWords,
  onWordMutated,
  onNotify,
}: WordDeepDiveModalProps) {
  const [history, setHistory] = useState<number[]>([]);
  const [activeWordId, setActiveWordId] = useState<number | null>(wordId);
  const [word, setWord] = useState<WordItem | null>(null);
  const [loading, setLoading] = useState(false);
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  useEffect(() => {
    setHistory([]);
    setActiveWordId(wordId);
  }, [wordId]);

  useEffect(() => {
    if (!activeWordId) {
      setWord(null);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .getWordDeepDiveData(activeWordId)
      .then((res) => {
        if (active) {
          setWord(res.word);
        }
      })
      .catch((err) => {
        onNotifyRef.current(
          err instanceof Error ? err.message : '加载词汇详情失败',
          'err'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeWordId]);

  useEffect(() => {
    if (!activeWordId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [activeWordId, onClose]);

  if (!activeWordId) return null;

  const { groups: meaningGroups } = word
    ? parseMeaningGroups(word)
    : { groups: [] };
  const primaryPalette = word
    ? getPosPalette(word.pos || meaningGroups[0]?.pos || '')
    : getPosPalette('');

  function jumpToWord(nextId: number) {
    if (activeWordId && nextId !== activeWordId) {
      setHistory((prev) => [...prev, activeWordId]);
      setActiveWordId(nextId);
    }
  }

  function handleBack() {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setActiveWordId(last);
      return prev.slice(0, -1);
    });
  }

  async function handleBoost() {
    if (!word) return;
    try {
      await api.boostWordPriority(word.id, 15);
      onWordMutated?.();
      onNotify(`「${word.word}」已加入高优先复习队列`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '设置失败', 'err');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[92vh] sm:max-h-[88vh] bg-[var(--bg-card)] rounded-t-3xl sm:rounded-3xl border border-[var(--border-soft)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-[var(--border-soft)] flex items-center justify-between gap-2 shrink-0 bg-[var(--bg-paper)]/70">
          <div className="flex items-center gap-2 min-w-0">
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-[var(--border-soft)] text-xs hover:border-[var(--accent)] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                返回上一词
              </button>
            )}
            <span className="text-sm font-bold text-[var(--text-main)] truncate">
              深度理解 · 前世今生 & 高频短语
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-[var(--bg-muted)] cursor-pointer shrink-0"
            aria-label="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {loading || !word ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--accent)]" />
              加载词汇档案...
            </div>
          ) : (
            <>
              {/* Word Header & Actions */}
              <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)]/55 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-2xl sm:text-3xl font-extrabold font-serif tracking-tight">
                        {word.word}
                      </h2>
                      {word.phonetic && (
                        <span className="font-mono text-sm text-[var(--text-muted)]">
                          {word.phonetic}
                        </span>
                      )}
                      {word.pos && (
                        <span
                          className={`px-2 py-0.5 rounded-lg text-xs font-bold ${primaryPalette.badgeCls}`}
                        >
                          {word.pos}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => speakWord(word.word, accent)}
                        className="p-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] hover:border-[var(--accent)] cursor-pointer"
                        title="朗读发音"
                      >
                        <Volume2 className="w-4 h-4 text-[var(--accent)]" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-[var(--text-muted)]">
                      <span className="px-2 py-0.5 rounded-full bg-[var(--bg-muted)]">
                        {word.deck}
                      </span>
                      <span>FSRS 难度 {word.card.difficulty.toFixed(1)}</span>
                      <span>遗忘次数 {word.card.lapses}</span>
                      {painInfo && painInfo.word.id === word.id && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200 font-semibold">
                          <Flame className="w-3 h-3" />
                          痛感值 {painInfo.painScore}（忘了 {painInfo.forgotCount} · 模糊 {painInfo.hardCount}）
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onStartDrillWords && (
                      <button
                        type="button"
                        onClick={() => {
                          onStartDrillWords([word.id]);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                      >
                        <Flame className="w-3.5 h-3.5" />
                        单刷此词
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleBoost}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      提高复习权重
                    </button>
                  </div>
                </div>

                <MeaningRows
                  groups={meaningGroups}
                  colorPos
                  senseDividerBar
                  senseColorBubbles
                />

                {word.mnemonic_book && (
                  <div className="text-xs sm:text-sm text-[var(--text-main)] bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/50 rounded-xl p-2.5">
                    <span className="font-semibold text-amber-900 dark:text-amber-300">
                      红宝书原书助记：
                    </span>
                    {word.mnemonic_book}
                  </div>
                )}
              </div>

              {/* Layer 1 & 2 Etymology + Root Family */}
              <WordEtymologyPanel
                wordId={word.id}
                wordText={word.word}
                mnemonicAi={word.mnemonic_ai}
                accent={accent}
                onMnemonicSaved={(wid, merged) => {
                  if (word && word.id === wid) {
                    setWord({ ...word, mnemonic_ai: merged });
                  }
                  onWordMutated?.();
                }}
                onInspectWordId={jumpToWord}
                onNotify={onNotify}
              />

              {/* High-Frequency Phrases & Collocations */}
              <WordPhrasesPanel
                wordId={word.id}
                wordText={word.word}
                rawPhrases={word.phrases}
                onPhrasesUpdated={(wid, raw) => {
                  if (word && word.id === wid) {
                    setWord({ ...word, phrases: raw });
                  }
                  onWordMutated?.();
                }}
                onNotify={onNotify}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

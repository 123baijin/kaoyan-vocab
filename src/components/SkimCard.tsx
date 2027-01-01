import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  BookMarked,
  CheckCheck,
  Layers,
  RotateCcw,
  Zap,
} from 'lucide-react';
import type { StudyItem } from '../types';
import { speakWord } from '../utils/audio';
import { parseMeaningGroups } from '../utils/meaning';
import { getPosPalette } from '../utils/posColors';
import { MeaningRows, WordHeading } from './MeaningRows';
import { WordEtymologyPanel } from './WordEtymologyPanel';
import { WordPhrasesPanel } from './WordPhrasesPanel';

interface SkimCardProps {
  item: StudyItem;
  accent: 'us' | 'uk';
  autoPronounce: boolean;
  colorMorphemes: boolean;
  colorPos: boolean;
  senseDividerBar?: boolean;
  senseColorBubbles?: boolean;
  showEtymology?: boolean;
  showPhrases?: boolean;
  canUndo: boolean;
  focusMode?: boolean;
  shortcutsDisabled?: boolean;
  unitBadge?: string;
  round?: number;
  onSkimNext: () => void;
  onMarkKnownEasy: () => void;
  onUndo: () => void;
  onMnemonicSaved?: (wordId: number, mnemonic: string) => void;
  onPhrasesSaved?: (wordId: number, rawPhrases: string) => void;
  onNotify?: (msg: string, type?: 'ok' | 'err') => void;
}

export function SkimCard({
  item,
  accent,
  autoPronounce,
  colorMorphemes,
  colorPos,
  senseDividerBar = true,
  senseColorBubbles = true,
  showEtymology = false,
  showPhrases = false,
  canUndo,
  focusMode = false,
  shortcutsDisabled = false,
  unitBadge,
  round = 1,
  onSkimNext,
  onMarkKnownEasy,
  onUndo,
  onMnemonicSaved,
  onPhrasesSaved,
  onNotify,
}: SkimCardProps) {
  const autoPronounceRef = useRef(autoPronounce);
  autoPronounceRef.current = autoPronounce;
  const accentRef = useRef(accent);
  accentRef.current = accent;
  const dragStartRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  useEffect(() => {
    if (autoPronounceRef.current) {
      speakWord(item.word, accentRef.current);
    }
  }, [item.id, item.word]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shortcutsDisabled) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTyping) return;
      const key = e.key.toLowerCase();

      if (e.code === 'Space' || e.key === 'ArrowRight') {
        e.preventDefault();
        onSkimNext();
        return;
      }
      if (key === 's') {
        e.preventDefault();
        onMarkKnownEasy();
        return;
      }
      if (key === 'r') {
        e.preventDefault();
        speakWord(item.word, accent);
        return;
      }
      if (key === 'z' && canUndo) {
        e.preventDefault();
        onUndo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item.word, accent, canUndo, shortcutsDisabled, onSkimNext, onMarkKnownEasy, onUndo]);

  const hasPolysemy =
    item.tags.includes('熟词僻义') || item.meaning_detail.includes('【熟词僻义】');
  const { groups: meaningGroups } = parseMeaningGroups(item);
  const primaryPosPalette = getPosPalette(
    item.pos || meaningGroups[0]?.pos || '',
    hasPolysemy && meaningGroups.length === 1 && Boolean(meaningGroups[0]?.isPolysemy)
  );

  function handlePointerDown(e: React.PointerEvent) {
    if (e.pointerType === 'mouse') return;
    const el = e.target as HTMLElement | null;
    if (el?.closest('button, a, input, textarea, select, [data-no-skim-tap]')) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, active: true };
  }

  function handlePointerCancel() {
    dragStartRef.current.active = false;
  }

  function handlePointerUp(e: React.PointerEvent) {
    if (!dragStartRef.current.active) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    dragStartRef.current.active = false;
    if (
      (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.3) ||
      (Math.abs(dx) < 12 && Math.abs(dy) < 12)
    ) {
      onSkimNext();
    }
  }

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        className={`paper-card rounded-3xl p-3.5 sm:p-8 flex flex-col gap-3 sm:gap-5 touch-pan-y ${
          focusMode ? 'min-h-0 sm:min-h-[450px]' : 'min-h-0 sm:min-h-[430px]'
        }`}
      >
        {/* Top Meta Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 sm:pb-4 border-b border-[var(--border-soft)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--bg-muted)]">
              {item.deck}
            </span>
            {unitBadge && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Layers className="w-3 h-3" />
                {unitBadge}
              </span>
            )}
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
              <Zap className="w-3 h-3" />
              极速过词{round > 1 ? ` · 第 ${round} 轮` : ''}
            </span>
            {hasPolysemy && (
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent)]/12 text-[var(--accent)]">
                熟词僻义
              </span>
            )}
            {item.card.state > 0 ? (
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                已背过
              </span>
            ) : item.skimmed_at ? (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800/60">
                已混脸熟
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <button
              type="button"
              onClick={onMarkKnownEasy}
              title="已经完全认识，直接标为「简单」跳过 (快捷键 S)"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-soft)] hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              早就熟了 (S)
            </button>
            {canUndo && (
              <button
                type="button"
                onClick={onUndo}
                title="撤销上一个 (快捷键 Z)"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                撤销
              </button>
            )}
          </div>
        </div>

        {/* Immediate Word + All Per-POS Meanings */}
        <div className="flex-1 py-1 sm:py-2 space-y-3 sm:space-y-5">
          <WordHeading
            word={item.word}
            phonetic={item.phonetic}
            pos={item.pos}
            mnemonicBook={item.mnemonic_book}
            colorMorphemes={colorMorphemes}
            colorPos={colorPos}
            primaryPosPalette={primaryPosPalette}
            showGloss
            sizeCls="text-[2.2rem] leading-tight sm:text-5xl lg:text-6xl"
            onSpeak={() => speakWord(item.word, accent)}
          />

          <MeaningRows
            groups={meaningGroups}
            colorPos={colorPos}
            senseDividerBar={senseDividerBar}
            senseColorBubbles={senseColorBubbles}
          />

          {item.mnemonic_book && (
            <div className="rounded-2xl p-3 bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/50 text-sm flex items-start gap-2">
              <BookMarked className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-amber-900 dark:text-amber-300">助记提示：</span>
                <span>{item.mnemonic_book}</span>
              </div>
            </div>
          )}

          {(showEtymology || showPhrases) && (
            <div data-no-skim-tap className="space-y-3 pt-1">
              {showEtymology && (
                <WordEtymologyPanel
                  wordId={item.id}
                  wordText={item.word}
                  mnemonicAi={item.mnemonic_ai}
                  accent={accent}
                  compact
                  onMnemonicSaved={onMnemonicSaved}
                  onNotify={onNotify ?? (() => {})}
                />
              )}
              {showPhrases && (
                <WordPhrasesPanel
                  wordId={item.id}
                  wordText={item.word}
                  rawPhrases={item.phrases}
                  compact
                  onPhrasesUpdated={onPhrasesSaved}
                  onNotify={onNotify ?? (() => {})}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Big One-Tap / Space-to-Advance Button (thumb-docked on portrait mobile) */}
      <button
        type="button"
        onClick={onSkimNext}
        className={`fixed md:static left-3 right-3 z-20 ${
          focusMode
            ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
            : 'bottom-[calc(62px+env(safe-area-inset-bottom))]'
        } md:w-full py-3.5 sm:py-4 px-6 rounded-2xl bg-[var(--accent)] accent-dynamic-bg hover:bg-[var(--accent-hover)] text-white font-bold text-[15px] sm:text-lg shadow-lg md:shadow-sm flex items-center justify-center gap-2.5 cursor-pointer active:scale-[0.99] transition-all`}
      >
        <span>记下脸熟 · 下一个</span>
        <kbd className="hidden sm:inline-block px-2 py-0.5 rounded-lg bg-white/20 text-xs font-mono">
          Space / →
        </kbd>
        <ArrowRight className="w-5 h-5" />
      </button>
    </div>
  );
}

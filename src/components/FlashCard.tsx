import { useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Lightbulb,
  Loader2,
  RefreshCw,
  Repeat,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { api } from '../api';
import { extractPlainMnemonic, mergePlainMnemonic } from '../local/deepDive';
import type { RatingValue, StudyItem, StudyMode } from '../types';
import { speakSentence, speakWord } from '../utils/audio';
import { cleanMeaningDetailForDisplay, parseMeaningGroups } from '../utils/meaning';
import { getPosPalette } from '../utils/posColors';
import { checkSpelling } from '../utils/spelling';
import { MeaningRows, WordHeading } from './MeaningRows';
import { WordEtymologyPanel } from './WordEtymologyPanel';
import { WordPhrasesPanel } from './WordPhrasesPanel';

interface FlashCardProps {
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
  onRate: (rating: RatingValue, spellingInput?: string) => void;
  onUndo: () => void;
  onModeToggled: (wordId: number, newMode: StudyMode) => void;
  onMnemonicSaved: (wordId: number, mnemonic: string) => void;
  onPhrasesSaved?: (wordId: number, rawPhrases: string) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const RATING_BUTTONS: Array<{
  rating: RatingValue;
  label: string;
  keyHint: string;
  cls: string;
}> = [
  {
    rating: 1,
    label: '忘了',
    keyHint: '1',
    cls: 'border-rose-300 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100',
  },
  {
    rating: 2,
    label: '模糊',
    keyHint: '2',
    cls: 'border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100',
  },
  {
    rating: 3,
    label: '认识',
    keyHint: '3',
    cls: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100',
  },
  {
    rating: 4,
    label: '简单',
    keyHint: '4',
    cls: 'border-sky-300 dark:border-sky-800 bg-sky-50/90 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 hover:bg-sky-100',
  },
];

export function FlashCard({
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
  onRate,
  onUndo,
  onModeToggled,
  onMnemonicSaved,
  onPhrasesSaved,
  onNotify,
}: FlashCardProps) {
  const [flipped, setFlipped] = useState(false);
  const [spellingInput, setSpellingInput] = useState('');
  const [spellingChecked, setSpellingChecked] = useState<ReturnType<typeof checkSpelling> | null>(
    null
  );
  const [hintLevel, setHintLevel] = useState(0);
  const [showMnemonic, setShowMnemonic] = useState(false);
  const [showFullDetail, setShowFullDetail] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [promptFallback, setPromptFallback] = useState<string | null>(null);
  const [manualPaste, setManualPaste] = useState('');
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0, dragging: false });

  const spellingInputRef = useRef<HTMLInputElement>(null);
  const autoPronounceRef = useRef(autoPronounce);
  autoPronounceRef.current = autoPronounce;
  const accentRef = useRef(accent);
  accentRef.current = accent;
  const dragStartRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  // Reset card UI state only when moving to another word or toggling reading/spelling mode
  useEffect(() => {
    setFlipped(false);
    setSpellingInput('');
    setSpellingChecked(null);
    setHintLevel(0);
    setShowMnemonic(Boolean(item.mnemonic_ai));
    setShowFullDetail(false);
    setPromptFallback(null);
    setManualPaste('');
    setDragOffset({ x: 0, y: 0, dragging: false });

    if (item.study_mode === 'spelling') {
      setTimeout(() => spellingInputRef.current?.focus(), 60);
    }
  }, [item.id, item.study_mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pronounce once when advancing to a new word (do not re-trigger on unrelated updates)
  useEffect(() => {
    if (autoPronounceRef.current) {
      speakWord(item.word, accentRef.current);
    }
  }, [item.id, item.word]);

  const plainMnemonic = extractPlainMnemonic(item.mnemonic_ai);

  // Expand mnemonic panel when plain AI mnemonic is saved without flipping the card back
  useEffect(() => {
    if (plainMnemonic) {
      setShowMnemonic(true);
    }
  }, [plainMnemonic]);

  const isSpelling = item.study_mode === 'spelling';
  const answerRevealed = isSpelling ? spellingChecked !== null : flipped;

  async function handleToggleMode() {
    const nextMode: StudyMode = item.study_mode === 'reading' ? 'spelling' : 'reading';
    try {
      await api.updateWord(item.id, { study_mode: nextMode });
      onModeToggled(item.id, nextMode);
      onNotify(`「${item.word}」已切换为${nextMode === 'spelling' ? '拼写词' : '认读词'}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '切换失败', 'err');
    }
  }

  async function handleLoadMnemonic(force = false) {
    setShowMnemonic(true);
    if (!force && plainMnemonic) return;
    setAiLoading(true);
    setPromptFallback(null);
    try {
      const res = await api.generateMnemonic(item.id, force);
      if (res.needsApiKey && res.prompt) {
        setPromptFallback(res.prompt);
      } else if (res.mnemonic) {
        onMnemonicSaved(item.id, res.mnemonic);
        onNotify(res.cached ? '已读取本地缓存助记' : 'AI 助记已生成并永久缓存');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '生成助记失败', 'err');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSaveManualMnemonic() {
    if (!manualPaste.trim()) return;
    try {
      const merged = mergePlainMnemonic(item.mnemonic_ai, manualPaste.trim());
      await api.updateWord(item.id, { mnemonic_ai: merged });
      onMnemonicSaved(item.id, merged);
      setPromptFallback(null);
      setManualPaste('');
      onNotify('助记已存入本地数据库缓存');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存失败', 'err');
    }
  }

  function handleCheckSpelling(e?: React.FormEvent) {
    e?.preventDefault();
    const res = checkSpelling(spellingInput, item.word);
    setSpellingChecked(res);
    setFlipped(true);
    speakWord(item.word, accent);
  }

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shortcutsDisabled) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      const key = e.key.toLowerCase();

      if (key === 'r' && !isTyping) {
        e.preventDefault();
        speakWord(item.word, accent);
        return;
      }
      if (key === 'g' && !isTyping) {
        e.preventDefault();
        handleLoadMnemonic(false);
        return;
      }
      if (key === 'm' && !isTyping) {
        e.preventDefault();
        handleToggleMode();
        return;
      }
      if (key === 'z' && !isTyping && canUndo) {
        e.preventDefault();
        onUndo();
        return;
      }

      if (isTyping) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!answerRevealed) {
          if (isSpelling) handleCheckSpelling();
          else setFlipped(true);
        } else {
          onRate(3, isSpelling ? spellingInput : undefined);
        }
        return;
      }

      if (answerRevealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        onRate(Number(e.key) as RatingValue, isSpelling ? spellingInput : undefined);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Touch / pointer swipe gestures (mobile & tablet friendly)
  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === 'mouse') return; // preserve mouse text selection on desktop
    const el = e.target as HTMLElement | null;
    if (el?.closest('button, a, input, textarea, select, [data-no-swipe]')) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, active: true };
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!dragStartRef.current.active) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setDragOffset({ x: dx, y: Math.min(0, dy), dragging: true });
  }

  function onPointerCancel() {
    if (!dragStartRef.current.active) return;
    dragStartRef.current.active = false;
    setDragOffset({ x: 0, y: 0, dragging: false });
  }

  function onPointerUp() {
    if (!dragStartRef.current.active) return;
    const { x, y } = dragOffset;
    dragStartRef.current.active = false;
    setDragOffset({ x: 0, y: 0, dragging: false });

    if (!answerRevealed && Math.abs(x) < 15 && Math.abs(y) < 15) {
      if (!isSpelling) setFlipped(true);
      return;
    }

    if (!answerRevealed) {
      if (Math.abs(x) > 70 && Math.abs(x) > Math.abs(y) * 1.2) {
        if (isSpelling) handleCheckSpelling();
        else setFlipped(true);
      }
      return;
    }

    if (x < -90 && Math.abs(x) > Math.abs(y) * 1.3) {
      onRate(1, isSpelling ? spellingInput : undefined);
    } else if (x > 90 && Math.abs(x) > Math.abs(y) * 1.3) {
      onRate(3, isSpelling ? spellingInput : undefined);
    } else if (y < -110 && Math.abs(x) < 40) {
      onRate(4, isSpelling ? spellingInput : undefined);
    }
  }

  const swipeHint =
    dragOffset.dragging && answerRevealed
      ? dragOffset.x < -55
        ? { text: '忘了 (Again)', cls: 'bg-rose-600 text-white' }
        : dragOffset.x > 55
        ? { text: '认识 (Good)', cls: 'bg-emerald-600 text-white' }
        : dragOffset.y < -55
        ? { text: '简单 (Easy)', cls: 'bg-sky-600 text-white' }
        : null
      : null;

  const hasPolysemy =
    item.tags.includes('熟词僻义') || item.meaning_detail.includes('【熟词僻义】');
  const { groups: meaningGroups } = parseMeaningGroups(item);
  const primaryPosPalette = getPosPalette(
    item.pos || meaningGroups[0]?.pos || '',
    hasPolysemy && meaningGroups.length === 1 && Boolean(meaningGroups[0]?.isPolysemy)
  );

  const cleanLetterPlaceholder = item.word
    .split('')
    .map((ch, idx) => {
      if (ch === '-' || ch === ' ') return ch;
      if (idx < hintLevel) return ch;
      return '_';
    })
    .join(' ');

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        style={{
          transform: dragOffset.dragging
            ? `translate3d(${dragOffset.x}px, ${dragOffset.y * 0.5}px, 0) rotate(${dragOffset.x * 0.025}deg)`
            : undefined,
          transition: dragOffset.dragging ? 'none' : 'transform 200ms ease',
        }}
        className={`paper-card rounded-3xl p-3.5 sm:p-8 relative overflow-hidden touch-pan-y flex flex-col ${
          focusMode ? 'min-h-0 sm:min-h-[420px]' : 'min-h-0 sm:min-h-[400px]'
        }`}
      >
        {swipeHint && (
          <div
            className={`absolute top-4 right-4 z-20 px-3 py-1 rounded-full text-xs font-bold shadow ${swipeHint.cls}`}
          >
            {swipeHint.text}
          </div>
        )}

        {/* Top Meta Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 sm:pb-4 border-b border-[var(--border-soft)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--bg-muted)]">
              {item.deck}
            </span>
            <button
              onClick={handleToggleMode}
              title="切换 认读词 / 拼写词 (快捷键 M)"
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                isSpelling
                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              <Repeat className="w-3 h-3" />
              {isSpelling ? '拼写词' : '认读词'}
            </button>
            {hasPolysemy && (
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent)]/12 text-[var(--accent)]">
                熟词僻义
              </span>
            )}
            {item.tags.includes('生词录入') && (
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                极速录入
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            {item.card.reps > 0 && (
              <span>
                已复习 {item.card.reps} 次 · 稳定度 {item.card.stability.toFixed(1)}天
              </span>
            )}
            {canUndo && (
              <button
                onClick={onUndo}
                title="撤销上一词 (快捷键 Z)"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                撤销
              </button>
            )}
          </div>
        </div>

        {/* Card Prompt Body */}
        {!isSpelling ? (
          /* READING MODE FRONT */
          <div className="py-5 sm:py-8 text-center space-y-3 sm:space-y-4">
            <WordHeading
              word={item.word}
              phonetic={item.phonetic}
              pos={item.pos}
              mnemonicBook={item.mnemonic_book}
              colorMorphemes={colorMorphemes}
              colorPos={colorPos}
              primaryPosPalette={primaryPosPalette}
              showGloss={flipped}
              sizeCls="text-[2.2rem] leading-tight sm:text-5xl lg:text-6xl"
              onSpeak={() => speakWord(item.word, accent)}
            />

            {!flipped && (
              <div className="hidden md:block pt-4">
                <button
                  onClick={() => setFlipped(true)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[var(--accent)] text-white font-medium text-sm hover:bg-[var(--accent-hover)] transition-colors cursor-pointer shadow-sm"
                >
                  <Eye className="w-4 h-4" />
                  显示释义（Space / 点击卡片）
                </button>
              </div>
            )}
          </div>
        ) : (
          /* SPELLING MODE FRONT */
          <div className="py-4 sm:py-6 space-y-4 sm:space-y-5 text-center">
            <div className="w-full">
              <MeaningRows
                groups={meaningGroups}
                colorPos={colorPos}
                senseDividerBar={senseDividerBar}
                senseColorBubbles={senseColorBubbles}
              />
            </div>

            <div className="flex items-center justify-center gap-3 text-sm text-[var(--text-muted)]">
              <span className="font-mono tracking-widest text-base">
                {spellingChecked ? item.word : cleanLetterPlaceholder}
              </span>
              <span className="text-xs">({item.word.length} 字母)</span>
              <button
                type="button"
                onClick={() => speakWord(item.word, accent)}
                className="p-2 rounded-full bg-[var(--bg-muted)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
                title="听发音提示 (R)"
              >
                <Volume2 className="w-4 h-4" />
              </button>
              {!spellingChecked && (
                <button
                  type="button"
                  onClick={() => setHintLevel((h) => Math.min(item.word.length - 1, h + 1))}
                  className="px-2.5 py-1 text-xs rounded-lg border border-[var(--border-soft)] hover:border-[var(--accent)] cursor-pointer"
                >
                  提示字母
                </button>
              )}
            </div>

            <form onSubmit={handleCheckSpelling} className="max-w-md mx-auto flex gap-2">
              <input
                ref={spellingInputRef}
                type="text"
                value={spellingInput}
                onChange={(e) => setSpellingInput(e.target.value)}
                disabled={spellingChecked !== null}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="输入英文拼写，按 Enter 核对..."
                className="flex-1 text-center font-mono text-lg sm:text-xl px-4 py-2.5 rounded-2xl bg-[var(--bg-muted)] border-2 border-[var(--border-soft)] focus:outline-none focus:border-[var(--accent)]"
              />
              {spellingChecked === null && (
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  核对
                </button>
              )}
            </form>

            {spellingChecked && (
              <div className="max-w-md mx-auto space-y-2 pt-1">
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                    spellingChecked.exact
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                  }`}
                >
                  {spellingChecked.exact ? '拼写完全正确！' : `拼写有误 · 正确为：${item.word}`}
                </div>
                <div className="flex justify-center flex-wrap gap-1 font-mono text-lg">
                  {spellingChecked.diffs.map((d, i) => (
                    <span
                      key={i}
                      className={`px-1.5 py-0.5 rounded ${
                        d.status === 'correct'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                          : d.status === 'missing'
                          ? 'bg-amber-100 text-amber-800 border border-dashed border-amber-400'
                          : 'bg-rose-100 text-rose-800 line-through dark:bg-rose-950/70 dark:text-rose-300'
                      }`}
                    >
                      {d.char}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* REVEALED ANSWER SECTION */}
        {answerRevealed && (
          <div className="mt-4 pt-5 border-t border-[var(--border-soft)] space-y-4 text-left">
            {!isSpelling && (
              <MeaningRows
                groups={meaningGroups}
                colorPos={colorPos}
                senseDividerBar={senseDividerBar}
                senseColorBubbles={senseColorBubbles}
              />
            )}

            {isSpelling && spellingChecked && (
              <div className="pb-1">
                <WordHeading
                  word={item.word}
                  colorMorphemes={colorMorphemes}
                  colorPos={colorPos}
                  primaryPosPalette={primaryPosPalette}
                  sizeCls="text-4xl sm:text-5xl"
                />
              </div>
            )}

            {/* Collapsible Original Hongbaoshu Full Detail */}
            {item.meaning_detail && item.meaning_detail !== item.meaning_cn && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowFullDetail((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                >
                  {showFullDetail ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  {showFullDetail ? '收起红宝书原版词义与例句详情' : '展开红宝书原版词义与例句详情'}
                </button>
                {showFullDetail && (
                  <div className="mt-2 muted-surface rounded-2xl p-4 text-sm space-y-1.5 whitespace-pre-line leading-relaxed">
                    {cleanMeaningDetailForDisplay(item.meaning_detail)}
                  </div>
                )}
              </div>
            )}

            {/* Hongbaoshu Original Mnemonic */}
            {item.mnemonic_book && (
              <div className="rounded-2xl p-3.5 bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/50 text-sm flex items-start gap-2.5">
                <BookMarked className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-amber-900 dark:text-amber-300">红宝书助记：</span>
                  <span>{item.mnemonic_book}</span>
                </div>
              </div>
            )}

            {/* Confusables / Synonyms / Phrases */}
            {(item.confusables || item.phrases || item.synonyms || item.antonyms || item.derivatives) && (
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                {item.confusables && (
                  <div className="sm:col-span-2 rounded-xl p-3 bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/50">
                    <span className="font-semibold text-rose-800 dark:text-rose-300">形近易混：</span>
                    {item.confusables}
                  </div>
                )}
                {item.phrases && (
                  <div className="rounded-xl p-3 muted-surface">
                    <span className="font-semibold">高频词组：</span>
                    {item.phrases}
                  </div>
                )}
                {(item.synonyms || item.antonyms) && (
                  <div className="rounded-xl p-3 muted-surface space-y-1">
                    {item.synonyms && (
                      <div>
                        <span className="font-semibold">同义：</span>
                        {item.synonyms}
                      </div>
                    )}
                    {item.antonyms && (
                      <div>
                        <span className="font-semibold">反义：</span>
                        {item.antonyms}
                      </div>
                    )}
                  </div>
                )}
                {item.derivatives && (
                  <div className="sm:col-span-2 rounded-xl p-3 muted-surface">
                    <span className="font-semibold">派生词：</span>
                    {item.derivatives}
                  </div>
                )}
              </div>
            )}

            {/* Examples */}
            {item.examples.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--text-muted)]">
                  真题例句 / 抓词上下文
                </div>
                {item.examples.slice(0, 3).map((ex, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl p-3 muted-surface text-sm flex items-start justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <p className="leading-relaxed">
                        {ex.en}
                        {ex.source && (
                          <span className="ml-2 text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-card)] text-[var(--text-muted)]">
                            {ex.source}
                          </span>
                        )}
                      </p>
                      {ex.zh && <p className="text-xs text-[var(--text-muted)]">{ex.zh}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakSentence(ex.en)}
                      className="p-1.5 rounded-lg hover:bg-[var(--bg-card)] text-[var(--text-muted)] shrink-0 cursor-pointer"
                      title="朗读例句"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Etymology & Root Family Mode (toggled via study bar) */}
            {showEtymology && (
              <div data-no-swipe>
                <WordEtymologyPanel
                  wordId={item.id}
                  wordText={item.word}
                  mnemonicAi={item.mnemonic_ai}
                  accent={accent}
                  compact
                  onMnemonicSaved={onMnemonicSaved}
                  onNotify={onNotify}
                />
              </div>
            )}

            {/* High-Frequency Phrases Panel (toggled via study bar) */}
            {showPhrases && (
              <div data-no-swipe>
                <WordPhrasesPanel
                  wordId={item.id}
                  wordText={item.word}
                  rawPhrases={item.phrases}
                  compact
                  onPhrasesUpdated={onPhrasesSaved}
                  onNotify={onNotify}
                />
              </div>
            )}

            {/* On-demand Cached AI Mnemonic Panel */}
            <div data-no-swipe className="rounded-2xl border border-[var(--border-soft)] p-4 space-y-3 bg-[var(--bg-paper)]/60">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                  AI 深度助记（词根词缀 · 谐音 · 易混对比）
                  {plainMnemonic && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-medium">
                      已缓存
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {!plainMnemonic ? (
                    <button
                      type="button"
                      onClick={() => handleLoadMnemonic(false)}
                      disabled={aiLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent)] text-white text-xs font-medium hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                    >
                      {aiLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Lightbulb className="w-3.5 h-3.5" />
                      )}
                      生成并缓存助记 (G)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleLoadMnemonic(true)}
                      disabled={aiLoading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-[var(--border-soft)] text-xs hover:border-[var(--accent)] cursor-pointer"
                    >
                      {aiLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      重新生成
                    </button>
                  )}
                </div>
              </div>

              {showMnemonic && plainMnemonic && (
                <div className="text-sm leading-relaxed whitespace-pre-line text-[var(--text-main)] pt-1">
                  {plainMnemonic}
                </div>
              )}

              {promptFallback && (
                <div className="space-y-2.5 pt-1">
                  <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl p-3">
                    当前未配置 AI API Key。你可以直接点击下方「复制提示词」粘贴到 DeepSeek / ChatGPT 网页版，再把结果粘回此处保存缓存（或在「设置」中填入 API Key 实现全自动生成）。
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(promptFallback);
                        onNotify('助记提示词已复制到剪贴板');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--bg-muted)] text-xs font-medium cursor-pointer hover:border-[var(--accent)] border border-[var(--border-soft)]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      复制提示词
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={manualPaste}
                    onChange={(e) => setManualPaste(e.target.value)}
                    placeholder="把 AI 返回的助记内容粘贴到这里..."
                    className="w-full rounded-xl p-2.5 text-xs bg-[var(--bg-card)] border border-[var(--border-soft)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveManualMnemonic}
                    disabled={!manualPaste.trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--accent)] text-white text-xs font-medium disabled:opacity-45 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    保存助记到数据库缓存
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Thumb-Docked Flip Button (before answer revealed in reading mode) */}
      {!answerRevealed && !isSpelling && (
        <div
          className={`md:hidden fixed left-3 right-3 z-20 ${
            focusMode
              ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
              : 'bottom-[calc(62px+env(safe-area-inset-bottom))]'
          }`}
        >
          <button
            type="button"
            onClick={() => setFlipped(true)}
            className="w-full py-3.5 px-6 rounded-2xl bg-[var(--accent)] accent-dynamic-bg text-white font-bold text-[15px] shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
          >
            <Eye className="w-4 h-4" />
            显示释义（点击卡片也可翻面）
          </button>
        </div>
      )}

      {/* Rating Buttons (Always large one-handed touch targets on mobile + 1/2/3/4 hints on desktop) */}
      {answerRevealed && (
        <div
          className={`fixed md:static left-3 right-3 z-20 ${
            focusMode
              ? 'bottom-[max(0.6rem,env(safe-area-inset-bottom))]'
              : 'bottom-[calc(60px+env(safe-area-inset-bottom))]'
          } grid grid-cols-4 gap-1.5 sm:gap-3 bg-[var(--bg-paper)]/92 backdrop-blur-md p-1.5 rounded-2xl shadow-lg md:bg-transparent md:backdrop-blur-none md:p-0 md:shadow-none`}
        >
          {RATING_BUTTONS.map((btn) => {
            const preview = item.nextIntervals[btn.rating];
            const isSuggested =
              isSpelling &&
              spellingChecked &&
              ((spellingChecked.exact && btn.rating === 3) ||
                (!spellingChecked.exact && btn.rating === 1));
            return (
              <button
                key={btn.rating}
                type="button"
                onClick={() => onRate(btn.rating, isSpelling ? spellingInput : undefined)}
                className={`rounded-xl sm:rounded-2xl border py-2.5 sm:py-3.5 px-1 sm:px-2 flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-97 ${btn.cls} ${
                  isSuggested ? 'ring-2 ring-[var(--accent)] ring-offset-1' : ''
                }`}
              >
                <div className="flex items-center gap-1 font-bold text-xs sm:text-base">
                  <span>{btn.label}</span>
                  <kbd className="hidden sm:inline-block text-[10px] font-mono px-1 rounded bg-black/8 dark:bg-white/10">
                    {btn.keyHint}
                  </kbd>
                </div>
                <span className="text-[10px] sm:text-[11px] opacity-85 font-medium">
                  {preview?.label ?? ''}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import {
  BookmarkCheck,
  Check,
  Copy,
  Loader2,
  RefreshCw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { api } from '../api';
import type { PhraseCategory, WordPhraseItem } from '../types';
import { speakSentence } from '../utils/audio';

interface WordPhrasesPanelProps {
  wordId: number;
  wordText: string;
  rawPhrases: string;
  compact?: boolean;
  onPhrasesUpdated?: (wordId: number, rawPhrases: string) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const CATEGORY_BADGE: Record<PhraseCategory, string> = {
  阅读高频: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200',
  完形搭配: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
  写作高分: 'bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200',
  红宝原书: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200',
  AI精选: 'bg-purple-100 text-purple-900 dark:bg-purple-950/60 dark:text-purple-200',
};

export function WordPhrasesPanel({
  wordId,
  wordText,
  rawPhrases,
  compact = false,
  onPhrasesUpdated,
  onNotify,
}: WordPhrasesPanelProps) {
  const [phrases, setPhrases] = useState<WordPhraseItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [promptFallback, setPromptFallback] = useState<string | null>(null);
  const [manualPaste, setManualPaste] = useState('');

  useEffect(() => {
    let active = true;
    setPromptFallback(null);
    setManualPaste('');
    api
      .getWordPhrases(wordId)
      .then((list) => {
        if (active) setPhrases(list);
      })
      .catch(() => {
        if (active) setPhrases([]);
      });
    return () => {
      active = false;
    };
  }, [wordId, rawPhrases]);

  const hasAiPhrases = phrases.some((p) => p.source === 'ai');

  async function handleGeneratePhrases(force = false) {
    setLoading(true);
    setPromptFallback(null);
    try {
      const res = await api.generateWordPhrases(wordId, force);
      if (res.needsApiKey && res.prompt) {
        setPromptFallback(res.prompt);
      } else if (res.phrases) {
        setPhrases(res.phrases);
        if (res.rawPhrases !== undefined && onPhrasesUpdated) {
          onPhrasesUpdated(wordId, res.rawPhrases);
        }
        onNotify(res.cached ? '已加载缓存短语' : `已提炼并缓存 ${res.generatedCount ?? 0} 条考研搭配`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '提炼短语失败', 'err');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveManual() {
    if (!manualPaste.trim()) return;
    setLoading(true);
    try {
      const res = await api.saveManualPhrases(wordId, manualPaste);
      setPhrases(res.phrases);
      setPromptFallback(null);
      setManualPaste('');
      if (onPhrasesUpdated) {
        onPhrasesUpdated(wordId, res.rawPhrases);
      }
      onNotify(`已保存 ${res.generatedCount} 条短语到词库`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '解析失败', 'err');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className={`rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 ${
        compact ? 'p-3 sm:p-4 space-y-2.5' : 'p-4 sm:p-5 space-y-3'
      }`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950 dark:text-emerald-200">
          <BookmarkCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>高频短语与固定搭配</span>
          {phrases.length > 0 && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200 font-medium">
              {phrases.length} 条
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleGeneratePhrases(hasAiPhrases)}
          disabled={loading}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors disabled:opacity-50 ${
            hasAiPhrases
              ? 'border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:border-emerald-500'
              : 'bg-emerald-600 text-white hover:bg-emerald-700'
          }`}
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : hasAiPhrases ? (
            <RefreshCw className="w-3.5 h-3.5" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          {hasAiPhrases ? '重刷 AI 搭配' : `AI 提炼「${wordText}」高频短语`}
        </button>
      </div>

      {phrases.length > 0 ? (
        <div className="space-y-2">
          {phrases.map((p) => (
            <div
              key={p.id}
              className="rounded-xl p-2.5 bg-[var(--bg-card)]/90 border border-[var(--border-soft)] space-y-1"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[11px] font-medium shrink-0 ${
                      CATEGORY_BADGE[p.category] || CATEGORY_BADGE.AI精选
                    }`}
                  >
                    {p.category}
                  </span>
                  <span className="font-bold text-sm text-[var(--text-main)] break-words">
                    {p.phrase}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => speakSentence(p.phrase)}
                  className="p-1 rounded-lg hover:bg-[var(--bg-muted)] shrink-0 cursor-pointer"
                  title="朗读短语"
                >
                  <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                </button>
              </div>
              <div className="text-xs sm:text-sm text-[var(--text-main)] leading-snug">
                {p.meaning}
              </div>
              {p.example && (
                <div className="pt-1 border-t border-[var(--border-soft)]/60 flex items-start justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span className="leading-relaxed italic">{p.example}</span>
                  <button
                    type="button"
                    onClick={() => speakSentence(p.example!)}
                    className="p-1 rounded hover:bg-[var(--bg-muted)] shrink-0 cursor-pointer"
                    title="朗读例句"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        !promptFallback && (
          <div className="text-xs text-[var(--text-muted)]">
            该词暂无收录短语，点击右上角即可让 AI 提炼真题阅读/完形/写作高频搭配并永久保存。
          </div>
        )
      )}

      {promptFallback && (
        <div className="space-y-2.5 pt-1">
          <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl p-2.5">
            当前未配置 DeepSeek Key：点击复制提示词给 AI，将返回的 JSON 粘回下方保存即可。
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(promptFallback);
              onNotify('短语提示词已复制');
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-medium cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            复制短语提示词
          </button>
          <textarea
            rows={3}
            value={manualPaste}
            onChange={(e) => setManualPaste(e.target.value)}
            placeholder="粘贴 AI 返回的短语 JSON..."
            className="w-full rounded-xl p-2.5 text-xs bg-[var(--bg-card)] border border-[var(--border-soft)] focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={handleSaveManual}
            disabled={!manualPaste.trim() || loading}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-medium disabled:opacity-45 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            保存短语到词库
          </button>
        </div>
      )}
    </div>
  );
}

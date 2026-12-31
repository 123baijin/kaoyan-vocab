import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, Sparkles } from 'lucide-react';
import { api } from '../api';
import type { StudyMode } from '../types';

interface QuickAddBarProps {
  onWordAdded?: (word: string) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

export function QuickAddBar({ onWordAdded, onNotify }: QuickAddBarProps) {
  const [value, setValue] = useState('');
  const [mode, setMode] = useState<StudyMode>('reading');
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = value.trim();
    if (!raw || loading) return;

    const sepIdx = raw.search(/[|｜]/);
    const word = (sepIdx >= 0 ? raw.slice(0, sepIdx) : raw).trim();
    const sentence = sepIdx >= 0 ? raw.slice(sepIdx + 1).trim() : '';

    if (!word) return;
    setLoading(true);
    try {
      const res = await api.quickAdd({
        word,
        sentence: sentence || undefined,
        sourceTitle: '顶部极速录入',
        studyMode: mode,
      });
      setValue('');
      const actionLabel = res.status === 'created' ? '已加入队列' : '已更新例句并置顶';
      onNotify(
        `${res.word.word} ${res.word.phonetic || ''} · ${res.word.meaning_cn}（${actionLabel}）`,
        'ok'
      );
      onWordAdded?.(res.word.word);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '录入失败', 'err');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full max-w-2xl">
      <div className="relative flex-1 flex items-center">
        <Sparkles className="w-4 h-4 text-[var(--accent)] absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="极速录入生词：输入单词 或 单词 | 所在例句（按 / 聚焦，Enter 查词入队）"
          className="w-full pl-9 pr-3 py-2 text-sm rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] focus:outline-none focus:border-[var(--accent)] transition-colors placeholder:text-[var(--text-muted)]"
        />
      </div>
      <button
        type="button"
        onClick={() => setMode((m) => (m === 'reading' ? 'spelling' : 'reading'))}
        title="切换新词默认模式"
        className="hidden sm:inline-flex items-center px-2.5 py-2 text-xs font-medium rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] hover:border-[var(--accent)] transition-colors whitespace-nowrap"
      >
        {mode === 'reading' ? '认读' : '拼写'}
      </button>
      <button
        type="submit"
        disabled={loading || !value.trim()}
        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-sm font-medium bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
        <span className="hidden sm:inline">入队</span>
      </button>
    </form>
  );
}

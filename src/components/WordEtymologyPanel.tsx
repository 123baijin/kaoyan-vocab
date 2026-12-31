import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  GitBranch,
  History,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { api } from '../api';
import { extractDeepDive } from '../local/deepDive';
import type {
  OfflineRootFamilyMember,
  OfflineRootFamilyResult,
  WordDeepDive,
} from '../types';
import { speakWord } from '../utils/audio';

interface WordEtymologyPanelProps {
  wordId: number;
  wordText: string;
  mnemonicAi: string;
  accent?: 'us' | 'uk';
  compact?: boolean;
  onMnemonicSaved?: (wordId: number, updatedMnemonicAi: string) => void;
  onInspectWordId?: (wordId: number) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

export function WordEtymologyPanel({
  wordId,
  wordText,
  mnemonicAi,
  accent = 'us',
  compact = false,
  onMnemonicSaved,
  onInspectWordId,
  onNotify,
}: WordEtymologyPanelProps) {
  const [offlineFamily, setOfflineFamily] = useState<OfflineRootFamilyResult | null>(null);
  const [deepDive, setDeepDive] = useState<WordDeepDive | null>(() =>
    extractDeepDive(mnemonicAi)
  );
  const [selectedSibling, setSelectedSibling] = useState<OfflineRootFamilyMember | null>(null);
  const [loading, setLoading] = useState(false);
  const [boostingId, setBoostingId] = useState<number | null>(null);
  const [promptFallback, setPromptFallback] = useState<string | null>(null);
  const [manualPaste, setManualPaste] = useState('');

  useEffect(() => {
    setDeepDive(extractDeepDive(mnemonicAi));
  }, [wordId, mnemonicAi]);

  useEffect(() => {
    let active = true;
    setSelectedSibling(null);
    setPromptFallback(null);
    setManualPaste('');
    api
      .getOfflineRootFamily(wordId)
      .then((res) => {
        if (active) setOfflineFamily(res);
      })
      .catch(() => {
        if (active) setOfflineFamily(null);
      });
    return () => {
      active = false;
    };
  }, [wordId]);

  async function handleGenerateAiDeepDive(force = false) {
    setLoading(true);
    setPromptFallback(null);
    try {
      const res = await api.generateWordDeepDive(wordId, force);
      if (res.needsApiKey && res.prompt) {
        setPromptFallback(res.prompt);
      } else if (res.deepDive) {
        setDeepDive(res.deepDive);
        if (res.mnemonicAi && onMnemonicSaved) {
          onMnemonicSaved(wordId, res.mnemonicAi);
        }
        onNotify(res.cached ? '已加载本地缓存词源故事' : '词源「前世今生」已生成并同步缓存');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '生成词源剖析失败', 'err');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveManual() {
    if (!manualPaste.trim()) return;
    setLoading(true);
    try {
      const res = await api.saveManualDeepDive(wordId, manualPaste);
      setDeepDive(res.deepDive);
      setPromptFallback(null);
      setManualPaste('');
      if (onMnemonicSaved) {
        onMnemonicSaved(wordId, res.mnemonicAi);
      }
      onNotify('词源剖析已解析并永久缓存');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '解析失败', 'err');
    } finally {
      setLoading(false);
    }
  }

  async function handleBoostSibling(member: OfflineRootFamilyMember) {
    setBoostingId(member.id);
    try {
      await api.boostWordPriority(member.id, 15);
      onNotify(`已提高「${member.word}」背诵优先级，将优先进入复习队列`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '操作失败', 'err');
    } finally {
      setBoostingId(null);
    }
  }

  return (
    <div
      className={`rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/45 dark:bg-indigo-950/20 ${
        compact ? 'p-3 sm:p-4 space-y-2.5' : 'p-4 sm:p-5 space-y-3.5'
      }`}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-sm font-semibold text-indigo-950 dark:text-indigo-200">
          <History className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span>前世今生 · 大词根家族</span>
          {offlineFamily && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200 font-medium">
              离线秒出 {offlineFamily.members.length + 1} 词
            </span>
          )}
          {deepDive && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-medium">
              AI 深度已缓存
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleGenerateAiDeepDive(Boolean(deepDive))}
          disabled={loading}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors disabled:opacity-50 ${
            deepDive
              ? 'border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 hover:border-indigo-400'
              : 'bg-indigo-600 text-white hover:bg-indigo-700'
          }`}
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : deepDive ? (
            <RefreshCw className="w-3.5 h-3.5" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          {deepDive ? '重挖 AI 词源' : `AI 深度剖析「${wordText}」前世今生`}
        </button>
      </div>

      {/* Layer 1: 0ms Offline Super-Root Family */}
      {offlineFamily && (
        <div className="rounded-xl bg-[var(--bg-card)]/85 border border-[var(--border-soft)] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-bold px-2 py-0.5 rounded-lg bg-indigo-100 text-indigo-900 dark:bg-indigo-900/60 dark:text-indigo-100">
              {offlineFamily.displayRoot}
            </span>
            <span className="font-semibold text-[var(--accent)]">
              核心义：{offlineFamily.coreMeaning}
            </span>
            <span className="text-[var(--text-muted)]">· {offlineFamily.origin}</span>
          </div>

          <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-main)]">
            {offlineFamily.story}
          </p>

          {offlineFamily.members.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-[var(--border-soft)]/70">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                <GitBranch className="w-3.5 h-3.5 text-indigo-500" />
                <span>词库同族亲戚（点击查看释义/加入重点）：</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {offlineFamily.members.map((m) => {
                  const isSel = selectedSibling?.id === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedSibling(isSel ? null : m);
                        speakWord(m.word, accent);
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-indigo-600 text-white border-indigo-600 font-semibold'
                          : m.studied
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-[var(--text-main)] hover:border-indigo-400'
                            : 'bg-[var(--bg-paper)] border-[var(--border-soft)] text-[var(--text-main)] hover:border-indigo-400'
                      }`}
                    >
                      <span className="font-medium">{m.word}</span>
                      {m.studied && !isSel && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="已学习" />
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedSibling && (
                <div className="mt-2 rounded-xl p-2.5 bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-[var(--text-main)]">
                        {selectedSibling.word}
                      </span>
                      {selectedSibling.phonetic && (
                        <span className="font-mono text-[var(--text-muted)]">
                          {selectedSibling.phonetic}
                        </span>
                      )}
                      {selectedSibling.pos && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--bg-card)] text-[11px] font-medium">
                          {selectedSibling.pos}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => speakWord(selectedSibling.word, accent)}
                        className="p-1 rounded hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer"
                        title="朗读发音"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-300" />
                      </button>
                    </div>
                    <div className="text-[var(--text-main)] leading-snug">
                      {selectedSibling.meaning_cn}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onInspectWordId && (
                      <button
                        type="button"
                        onClick={() => onInspectWordId(selectedSibling.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-[var(--bg-card)] hover:border-indigo-500 cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        深挖它
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleBoostSibling(selectedSibling)}
                      disabled={boostingId === selectedSibling.id}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
                    >
                      {boostingId === selectedSibling.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      优先背诵
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Layer 2: Cached AI Origin Story & Evolution Chain */}
      {deepDive && (
        <div className="rounded-xl bg-[var(--bg-card)]/90 border border-indigo-200/70 dark:border-indigo-800/60 p-3 sm:p-3.5 space-y-2.5 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-bold text-indigo-800 dark:text-indigo-200">
              {deepDive.coreRoot}
            </span>
            {deepDive.rootMeaning && (
              <span className="px-2 py-0.5 rounded-full bg-indigo-100/80 dark:bg-indigo-900/50 text-indigo-800 dark:text-indigo-200 text-xs font-medium">
                {deepDive.rootMeaning}
              </span>
            )}
          </div>

          {deepDive.originStory && (
            <div className="leading-relaxed text-[var(--text-main)]">
              <span className="font-semibold text-indigo-700 dark:text-indigo-300">前世今生：</span>
              {deepDive.originStory}
            </div>
          )}

          {deepDive.meaningEvolution && (
            <div className="leading-relaxed text-[var(--text-main)] bg-indigo-50/70 dark:bg-indigo-950/35 rounded-lg p-2.5 border border-indigo-100 dark:border-indigo-900/50">
              <span className="font-semibold text-indigo-700 dark:text-indigo-300">语义演进：</span>
              {deepDive.meaningEvolution}
            </div>
          )}

          {deepDive.family.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-xs font-semibold text-[var(--text-muted)]">
                AI 串联同根家族 / 核心近亲图谱 ({deepDive.family.length})：
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {deepDive.family.map((f, idx) => (
                  <div
                    key={`${f.word}-${idx}`}
                    className="rounded-xl p-2 border border-[var(--border-soft)] bg-[var(--bg-paper)]/80 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-xs sm:text-sm text-[var(--text-main)]">
                          {f.word}
                        </span>
                        {f.breakdown && (
                          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-indigo-100/70 dark:bg-indigo-900/40 text-indigo-800 dark:text-indigo-200">
                            {f.breakdown}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5 leading-snug">
                        {f.meaning}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakWord(f.word, accent)}
                      className="p-1 rounded-lg hover:bg-[var(--bg-muted)] shrink-0 cursor-pointer"
                      title="发音"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {!offlineFamily && !deepDive && !promptFallback && (
        <div className="text-xs text-[var(--text-muted)] leading-relaxed">
          该词暂未归入预设拉丁/希腊大词根表，点击上方「AI 深度剖析」即可永久生成并同步它的前世今生与同源词族。
        </div>
      )}

      {/* No-API-Key Copy Prompt & Manual Paste Fallback */}
      {promptFallback && (
        <div className="space-y-2.5 pt-1">
          <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl p-2.5">
            当前未填写 DeepSeek Key：可复制下方提示词给任意 AI 生成 JSON，粘贴回这里同样永久缓存并支持云端同步。
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(promptFallback);
                onNotify('词源提示词已复制');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-medium cursor-pointer hover:border-[var(--accent)]"
            >
              <Copy className="w-3.5 h-3.5" />
              复制词源提示词
            </button>
          </div>
          <textarea
            rows={3}
            value={manualPaste}
            onChange={(e) => setManualPaste(e.target.value)}
            placeholder="粘贴 AI 返回的词源 JSON..."
            className="w-full rounded-xl p-2.5 text-xs bg-[var(--bg-card)] border border-[var(--border-soft)] focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={handleSaveManual}
            disabled={!manualPaste.trim() || loading}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-medium disabled:opacity-45 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            解析并缓存词源
          </button>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
  Edit3,
  FileUp,
  History,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { api } from '../api';
import { WordDeepDiveModal } from '../components/WordDeepDiveModal';
import {
  extractDeepDive,
  extractPlainMnemonic,
  mergePlainMnemonic,
} from '../local/deepDive';
import type { StudyMode, WordItem } from '../types';
import { speakWord } from '../utils/audio';
import { cleanCjkText } from '../utils/meaning';

interface VocabPageProps {
  accent: 'us' | 'uk';
  refreshSignal: number;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const STATE_LABELS: Record<number, { label: string; cls: string }> = {
  0: { label: '新词', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  1: { label: '学习中', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  2: { label: '复习中', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  3: { label: '重学', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
};

export function VocabPage({ accent, refreshSignal, onNotify }: VocabPageProps) {
  const [q, setQ] = useState('');
  const [deck, setDeck] = useState('all');
  const [mode, setMode] = useState('all');
  const [stateFilter, setStateFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<WordItem[]>([]);
  const [total, setTotal] = useState(0);
  const [allWordsTotal, setAllWordsTotal] = useState<number | null>(null);
  const [decks, setDecks] = useState<Array<{ deck: string; count: number }>>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [editing, setEditing] = useState<WordItem | null>(null);
  const [editPlainMnemonic, setEditPlainMnemonic] = useState('');
  const [deepDiveWordId, setDeepDiveWordId] = useState<number | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importDeck, setImportDeck] = useState('自定义新词');
  const [importMode, setImportMode] = useState<StudyMode>('reading');
  const [autoEnrich, setAutoEnrich] = useState(true);
  const [importing, setImporting] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [newWord, setNewWord] = useState({ word: '', phonetic: '', meaning_cn: '', study_mode: 'reading' as StudyMode });

  const loadWords = useCallback(async () => {
    try {
      const res = await api.getWords({
        q,
        deck,
        mode,
        state: stateFilter,
        page,
        pageSize: 30,
      });
      setItems(res.items);
      setTotal(res.total);
      setDecks(res.decks);
      if (deck === 'all' && !q.trim() && mode === 'all' && stateFilter === 'all') {
        setAllWordsTotal(res.total);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '加载词库失败', 'err');
    }
  }, [q, deck, mode, stateFilter, page, onNotify]);

  useEffect(() => {
    loadWords();
  }, [loadWords, refreshSignal]);

  async function toggleMode(item: WordItem) {
    const next: StudyMode = item.study_mode === 'reading' ? 'spelling' : 'reading';
    try {
      const res = await api.updateWord(item.id, { study_mode: next });
      setItems((prev) => prev.map((w) => (w.id === item.id ? res.item : w)));
      onNotify(`「${item.word}」已切换为${next === 'spelling' ? '拼写词' : '认读词'}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '修改失败', 'err');
    }
  }

  async function handleBatchMode(targetMode: StudyMode) {
    if (selected.length === 0) return;
    try {
      await api.batchMode(selected, targetMode);
      setSelected([]);
      loadWords();
      onNotify(`已批量切换为${targetMode === 'spelling' ? '拼写词' : '认读词'}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '批量操作失败', 'err');
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    try {
      const mergedMnemonic = mergePlainMnemonic(
        editing.mnemonic_ai,
        editPlainMnemonic
      );
      const res = await api.updateWord(editing.id, {
        phonetic: editing.phonetic,
        pos: editing.pos,
        meaning_cn: editing.meaning_cn,
        meaning_detail: editing.meaning_detail,
        study_mode: editing.study_mode,
        user_note: editing.user_note,
        mnemonic_ai: mergedMnemonic,
        priority: editing.priority,
      });
      setItems((prev) => prev.map((w) => (w.id === editing.id ? res.item : w)));
      setEditing(null);
      onNotify('词条已更新');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存失败', 'err');
    }
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    if (!importText.trim() || importing) return;
    setImporting(true);
    try {
      const res = await api.importText({
        text: importText,
        deck: importDeck,
        defaultMode: importMode,
        autoEnrich,
      });
      setShowImport(false);
      setImportText('');
      loadWords();
      onNotify(
        `导入完成：新增 ${res.created} 词，合并/更新 ${res.updated} 词${
          res.enriched ? `，联网补全 ${res.enriched} 词` : ''
        }，跳过 ${res.skipped} 行`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '导入失败', 'err');
    } finally {
      setImporting(false);
    }
  }

  function handleUploadImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportText(reader.result);
      }
    };
    reader.readAsText(file, 'utf8');
    e.target.value = '';
  }

  async function handleCreateWord(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.createWord(newWord);
      setShowAdd(false);
      setNewWord({ word: '', phonetic: '', meaning_cn: '', study_mode: 'reading' });
      loadWords();
      onNotify('新词已添加');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '添加失败', 'err');
    }
  }

  async function handleDelete(item: WordItem) {
    try {
      await api.deleteWord(item.id);
      setItems((prev) => prev.filter((w) => w.id !== item.id));
      setTotal((t) => Math.max(0, t - 1));
      onNotify(`已删除「${item.word}」`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '删除失败', 'err');
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 30));

  return (
    <div className="space-y-4">
      {/* Search & Action Header */}
      <div className="paper-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-52">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setPage(1);
                setQ(e.target.value);
              }}
              placeholder="搜索英文单词或中文释义..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              手工加词
            </button>
            <button
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-xs font-medium cursor-pointer hover:border-[var(--accent)]"
            >
              <Upload className="w-3.5 h-3.5" />
              批量导入 TXT/OCR
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={deck}
            onChange={(e) => {
              setPage(1);
              setDeck(e.target.value);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)]"
          >
            <option value="all">
              {allWordsTotal !== null ? `全部词库 (${allWordsTotal})` : '全部词库'}
            </option>
            {decks.map((d) => (
              <option key={d.deck} value={d.deck}>
                {d.deck} ({d.count})
              </option>
            ))}
          </select>

          <select
            value={mode}
            onChange={(e) => {
              setPage(1);
              setMode(e.target.value);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)]"
          >
            <option value="all">认读 + 拼写</option>
            <option value="reading">仅认读词</option>
            <option value="spelling">仅拼写词</option>
          </select>

          <select
            value={stateFilter}
            onChange={(e) => {
              setPage(1);
              setStateFilter(e.target.value);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)]"
          >
            <option value="all">全部记忆状态</option>
            <option value="new">新词</option>
            <option value="learning">学习中</option>
            <option value="review">复习中</option>
            <option value="mastered">已熟记 (稳定度≥21天)</option>
          </select>

          {selected.length > 0 && (
            <div className="flex items-center gap-1.5 ml-auto">
              <span className="text-[var(--accent)] font-semibold">已选 {selected.length} 项：</span>
              <button
                onClick={() => handleBatchMode('spelling')}
                className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-medium cursor-pointer"
              >
                设为拼写词
              </button>
              <button
                onClick={() => handleBatchMode('reading')}
                className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-medium cursor-pointer"
              >
                设为认读词
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Words List */}
      <div className="paper-card rounded-3xl divide-y divide-[var(--border-soft)] overflow-hidden">
        {items.map((item) => {
          const isChecked = selected.includes(item.id);
          const st = STATE_LABELS[item.card.state] ?? STATE_LABELS[0];
          return (
            <div
              key={item.id}
              className="px-4 py-3 flex items-center gap-3 hover:bg-[var(--bg-muted)]/45 transition-colors"
            >
              <button
                type="button"
                onClick={() =>
                  setSelected((prev) =>
                    prev.includes(item.id)
                      ? prev.filter((id) => id !== item.id)
                      : [...prev, item.id]
                  )
                }
                className="text-[var(--text-muted)] cursor-pointer shrink-0"
              >
                {isChecked ? (
                  <CheckSquare className="w-4 h-4 text-[var(--accent)]" />
                ) : (
                  <Square className="w-4 h-4" />
                )}
              </button>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-serif-word font-bold text-base">{item.word}</span>
                  {item.phonetic && (
                    <span className="text-xs font-mono text-[var(--text-muted)]">
                      {item.phonetic}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => speakWord(item.word, accent)}
                    className="p-1 rounded-md hover:bg-[var(--bg-muted)] text-[var(--text-muted)] cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <span className={`text-[11px] px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-muted)] text-[var(--text-muted)]">
                    {item.deck}
                  </span>
                  {extractPlainMnemonic(item.mnemonic_ai) && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                      AI助记
                    </span>
                  )}
                  {extractDeepDive(item.mnemonic_ai) && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                      前世今生
                    </span>
                  )}
                </div>
                <div className="text-xs text-[var(--text-muted)] truncate mt-0.5 flex items-center gap-1.5">
                  {item.pos && (
                    <span className="px-1.5 py-0.5 rounded bg-[var(--bg-muted)] font-serif-word italic font-semibold text-[var(--accent)] shrink-0">
                      {item.pos}
                    </span>
                  )}
                  <span className="truncate">{cleanCjkText(item.meaning_cn)}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleMode(item)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-semibold cursor-pointer ${
                    item.study_mode === 'spelling'
                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                  title="点击切换认读/拼写"
                >
                  {item.study_mode === 'spelling' ? '拼写' : '认读'}
                </button>
                <button
                  type="button"
                  onClick={() => setDeepDiveWordId(item.id)}
                  className="p-1.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 cursor-pointer"
                  title="查看前世今生、同根家族与高频短语"
                >
                  <History className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(item);
                    setEditPlainMnemonic(extractPlainMnemonic(item.mnemonic_ai));
                  }}
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] text-[var(--text-muted)] cursor-pointer"
                  title="编辑详情"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item)}
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
                  title="删除"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
        {items.length === 0 && (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            没有匹配的单词
          </div>
        )}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span>
          共 {total} 个词 · 第 {page} / {totalPages} 页
        </span>
        <div className="flex gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] disabled:opacity-40 cursor-pointer"
          >
            上一页
          </button>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] disabled:opacity-40 cursor-pointer"
          >
            下一页
          </button>
        </div>
      </div>

      {/* Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="paper-card rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif-word text-xl font-bold">{editing.word}</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[var(--text-muted)]">音标</span>
                <input
                  type="text"
                  value={editing.phonetic}
                  onChange={(e) => setEditing({ ...editing, phonetic: e.target.value })}
                  placeholder="[...]"
                  className="w-full p-2 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-muted)]">词性</span>
                <input
                  type="text"
                  value={editing.pos}
                  onChange={(e) => setEditing({ ...editing, pos: e.target.value })}
                  placeholder="n. / v."
                  className="w-full p-2 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] font-serif-word"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-muted)]">学习模式</span>
                <select
                  value={editing.study_mode}
                  onChange={(e) =>
                    setEditing({ ...editing, study_mode: e.target.value as StudyMode })
                  }
                  className="w-full p-2 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)]"
                >
                  <option value="reading">认读词（看词反应中文）</option>
                  <option value="spelling">拼写词（作文默写）</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-muted)]">优先级 (越高越靠前)</span>
                <input
                  type="number"
                  value={editing.priority}
                  onChange={(e) => setEditing({ ...editing, priority: Number(e.target.value) })}
                  className="w-full p-2 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)]"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">简明中文释义</span>
              <input
                type="text"
                value={editing.meaning_cn}
                onChange={(e) => setEditing({ ...editing, meaning_cn: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">个人笔记</span>
              <textarea
                rows={2}
                value={editing.user_note}
                onChange={(e) => setEditing({ ...editing, user_note: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)]"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">AI 助记缓存（可随时手动润色，前世今生图谱自动保留）</span>
              <textarea
                rows={4}
                value={editPlainMnemonic}
                onChange={(e) => setEditPlainMnemonic(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)]"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-[var(--bg-muted)] text-xs font-medium cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
              >
                保存修改
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showImport && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowImport(false)}
        >
          <form
            onSubmit={handleBulkImport}
            onClick={(e) => e.stopPropagation()}
            className="paper-card rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold">批量加词（支持纯英文清单自动查义）</h3>
              <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-xs font-medium hover:border-[var(--accent)] cursor-pointer shrink-0">
                <FileUp className="w-3.5 h-3.5" />
                导入 TXT/CSV
                <input
                  type="file"
                  accept=".txt,.csv,.md,.tsv"
                  onChange={handleUploadImportFile}
                  className="hidden"
                />
              </label>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              可直接每行贴一个英文单词（系统会自动联网补全音标与基础词义；在设置页填入 DeepSeek Key 后还可生成精准中文多义），也支持{' '}
              <code>单词 | 中文释义 | 音标 | spelling</code>。如需恢复个人学习记录包，可前往「设置 → 一键导入 JSON 恢复」。
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                value={importDeck}
                onChange={(e) => setImportDeck(e.target.value)}
                placeholder="目标词库名称"
                className="p-2 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)]"
              />
              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as StudyMode)}
                className="p-2 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)]"
              >
                <option value="reading">默认认读词</option>
                <option value="spelling">默认拼写词</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoEnrich}
                onChange={(e) => setAutoEnrich(e.target.checked)}
                className="rounded border-[var(--border-soft)] accent-[var(--accent)]"
              />
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
              自动联网补全音标、词性与多词性中文释义（已存在词条会保留原记录并合并标签）
            </label>
            <textarea
              rows={7}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={'例如：\nallocate\nmechanism\nsubordinate | 下级的，次要的'}
              className="w-full p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-xs font-mono"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="px-4 py-2 rounded-xl bg-[var(--bg-muted)] text-xs cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={importing || !importText.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
              >
                {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {importing ? '正在联网查词并入库...' : '开始导入'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Add Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAdd(false)}
        >
          <form
            onSubmit={handleCreateWord}
            onClick={(e) => e.stopPropagation()}
            className="paper-card rounded-3xl max-w-md w-full p-6 space-y-3"
          >
            <h3 className="text-lg font-bold">手工添加单词</h3>
            <input
              required
              type="text"
              placeholder="英文单词"
              value={newWord.word}
              onChange={(e) => setNewWord({ ...newWord, word: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm"
            />
            <input
              type="text"
              placeholder="音标（可选）"
              value={newWord.phonetic}
              onChange={(e) => setNewWord({ ...newWord, phonetic: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm"
            />
            <input
              required
              type="text"
              placeholder="中文释义"
              value={newWord.meaning_cn}
              onChange={(e) => setNewWord({ ...newWord, meaning_cn: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm"
            />
            <select
              value={newWord.study_mode}
              onChange={(e) =>
                setNewWord({ ...newWord, study_mode: e.target.value as StudyMode })
              }
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm"
            >
              <option value="reading">认读词</option>
              <option value="spelling">拼写词</option>
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 rounded-xl bg-[var(--bg-muted)] text-xs cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
              >
                添加
              </button>
            </div>
          </form>
        </div>
      )}

      <WordDeepDiveModal
        wordId={deepDiveWordId}
        accent={accent}
        onClose={() => setDeepDiveWordId(null)}
        onWordMutated={loadWords}
        onNotify={onNotify}
      />
    </div>
  );
}

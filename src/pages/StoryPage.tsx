import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Award,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Languages,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Volume2,
} from 'lucide-react';
import { api } from '../api';
import type {
  GoldenSentenceItem,
  MistakeItem,
  StoryItem,
  StoryPair,
  StoryStyle,
  StoryWordMeta,
} from '../types';
import { speakSentence, speakWord } from '../utils/audio';
import { splitSenses } from '../utils/meaning';

interface StoryPageProps {
  accent: 'us' | 'uk';
  preselectWordIds?: number[];
  onClearPreselect?: () => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

type ReaderViewMode = 'en' | 'bilingual' | 'split';
type PageSection = 'stories' | 'golden';

const STYLES: Array<{ key: StoryStyle; label: string; desc: string }> = [
  { key: 'kaoyan_reading', label: '考研阅读学术风', desc: '社科/科技/经济议论文语境' },
  { key: 'tech_mechanical', label: '机械与智能制造风', desc: '工程系统/控制/可靠性材料' },
  { key: 'popular_science', label: '科学探索故事风', desc: '自然科普短评，流畅好读' },
];

export function alignBilingualPairs(contentEn: string, contentZh: string): StoryPair[] {
  const maskedEn = contentEn
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|St|vs|etc|e\.g|i\.e|U\.S|U\.K|No)\./gi, '$1<DOT>')
    .replace(/(\d)\.(\d)/g, '$1<DOT>$2');

  const enSentences = maskedEn
    .split(/(?<=[.!?]["”’']?)\s+(?=[A-Z*"“‘'0-9])/)
    .map((s) => s.replace(/<DOT>/g, '.').trim())
    .filter(Boolean);

  const zhSentences = (contentZh || '')
    .split(/(?<=[。！？][”’」]?)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (enSentences.length === 0) return [];
  if (zhSentences.length === 0) {
    return enSentences.map((en) => ({ en, zh: '' }));
  }

  if (enSentences.length === zhSentences.length) {
    return enSentences.map((en, idx) => ({ en, zh: zhSentences[idx] }));
  }

  // Balanced grouping if sentence counts differ slightly
  const pairs: StoryPair[] = [];
  if (enSentences.length > zhSentences.length) {
    let zhCursor = 0;
    for (let i = 0; i < enSentences.length; i++) {
      const targetZhIdx = Math.min(
        zhSentences.length - 1,
        Math.floor((i * zhSentences.length) / enSentences.length)
      );
      const zhText = targetZhIdx >= zhCursor ? zhSentences[zhCursor++] ?? '' : '';
      pairs.push({ en: enSentences[i], zh: zhText });
    }
    return pairs;
  }

  for (let i = 0; i < enSentences.length; i++) {
    const start = Math.floor((i * zhSentences.length) / enSentences.length);
    const end =
      i === enSentences.length - 1
        ? zhSentences.length
        : Math.floor(((i + 1) * zhSentences.length) / enSentences.length);
    pairs.push({
      en: enSentences[i],
      zh: zhSentences.slice(start, Math.max(start + 1, end)).join(''),
    });
  }
  return pairs;
}

export function StoryPage({
  accent,
  preselectWordIds,
  onClearPreselect,
  onNotify,
}: StoryPageProps) {
  const [section, setSection] = useState<PageSection>('stories');
  const [days, setDays] = useState(1);
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [style, setStyle] = useState<StoryStyle>('kaoyan_reading');
  const [wordCount, setWordCount] = useState(150);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [activeStory, setActiveStory] = useState<StoryItem | null>(null);
  const [readerMode, setReaderMode] = useState<ReaderViewMode>('bilingual');
  const [showArchiveDrawer, setShowArchiveDrawer] = useState(false);
  const [showGenerator, setShowGenerator] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [extractingGolden, setExtractingGolden] = useState(false);
  const [goldenPromptFallback, setGoldenPromptFallback] = useState<string | null>(null);
  const [manualGoldenRaw, setManualGoldenRaw] = useState('');
  const [promptFallback, setPromptFallback] = useState<string | null>(null);
  const [manualText, setManualText] = useState('');
  const [inspectedWord, setInspectedWord] = useState<StoryWordMeta | null>(null);

  // Golden Sentences Hub state
  const [goldenList, setGoldenList] = useState<GoldenSentenceItem[]>([]);
  const [goldenSearch, setGoldenSearch] = useState('');
  const [goldenTopicFilter, setGoldenTopicFilter] = useState('all');
  const [goldenOnlyStarred, setGoldenOnlyStarred] = useState(false);
  const [showAddGoldenForm, setShowAddGoldenForm] = useState(false);
  const [newGolden, setNewGolden] = useState({
    en: '',
    zh: '',
    structure: '',
    topic: '',
    why: '',
  });

  const preselectedItemsRef = useRef<MistakeItem[]>([]);
  const initialLoadDoneRef = useRef(false);

  const loadData = useCallback(async () => {
    try {
      const [mRes, sRes, gRes] = await Promise.all([
        api.getMistakes(days),
        api.getStories(),
        api.getGoldenSentences(),
      ]);
      initialLoadDoneRef.current = true;
      const preItems = preselectedItemsRef.current;
      if (preItems.length > 0) {
        preselectedItemsRef.current = [];
        const preIds = new Set(preItems.map((m) => m.id));
        setMistakes([...preItems, ...mRes.items.filter((m) => !preIds.has(m.id))]);
        setSelectedIds(preItems.slice(0, 15).map((m) => m.id));
      } else {
        setMistakes(mRes.items);
        setSelectedIds(mRes.items.slice(0, 15).map((m) => m.id));
      }
      setStories(sRes.items);
      setGoldenList(gRes.items);
      setActiveStory((prev) => {
        if (prev) {
          return sRes.items.find((s) => s.id === prev.id) ?? sRes.items[0] ?? null;
        }
        return sRes.items[0] ?? null;
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '加载错词短文数据失败', 'err');
    }
  }, [days, onNotify]);

  useEffect(() => {
    loadData();
  }, [days]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!preselectWordIds || preselectWordIds.length === 0) return;
    api
      .getHardWordsQueue(preselectWordIds)
      .then((res) => {
        if (res.queue.length === 0) return;
        const asMistakes: MistakeItem[] = res.queue.map((w) => ({
          id: w.id,
          word: w.word,
          phonetic: w.phonetic,
          pos: w.pos,
          meaning_cn: w.meaning_cn,
          study_mode: w.study_mode,
          deck: w.deck,
          miss_count: Math.max(1, w.card.lapses || 1),
          worst_rating: 1,
          last_missed_at: new Date().toISOString(),
        }));
        if (!initialLoadDoneRef.current) {
          preselectedItemsRef.current = asMistakes;
        }
        setMistakes((prev) => {
          const existingIds = new Set(asMistakes.map((m) => m.id));
          return [...asMistakes, ...prev.filter((m) => !existingIds.has(m.id))];
        });
        setSelectedIds(asMistakes.slice(0, 15).map((m) => m.id));
        setShowGenerator(true);
        setSection('stories');
        onNotify(`已选入 ${Math.min(15, asMistakes.length)} 个顽固词准备生成串烧短文`);
        onClearPreselect?.();
      })
      .catch(() => {});
  }, [preselectWordIds, onClearPreselect, onNotify]);

  function toggleSelect(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function refreshGoldenAndStories(targetStoryId?: number) {
    const [sRes, gRes] = await Promise.all([api.getStories(), api.getGoldenSentences()]);
    setStories(sRes.items);
    setGoldenList(gRes.items);
    if (targetStoryId) {
      const match = sRes.items.find((s) => s.id === targetStoryId);
      if (match) setActiveStory(match);
    } else if (activeStory) {
      const match = sRes.items.find((s) => s.id === activeStory.id);
      if (match) setActiveStory(match);
    }
  }

  async function handleGenerate() {
    if (selectedIds.length === 0) {
      onNotify('请先勾选至少 1 个错词（如果没有今日错词，可切换「近7天」）', 'err');
      return;
    }
    setGenerating(true);
    setPromptFallback(null);
    try {
      const res = await api.generateStory({
        wordIds: selectedIds.slice(0, 15),
        style,
        wordCount,
      });
      if (res.needsApiKey && res.prompt) {
        setPromptFallback(res.prompt);
      } else if (res.story) {
        await refreshGoldenAndStories(res.story.id);
        setActiveStory(res.story);
        setInspectedWord(null);
        setGoldenPromptFallback(null);
        const goldenCnt = res.story.goldenSentences?.length ?? 0;
        onNotify(
          goldenCnt > 0
            ? `短文生成成功，并严选收录 ${goldenCnt} 句写作拔高金句！`
            : '错词串烧短文生成成功！'
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '生成短文失败', 'err');
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveManual() {
    if (!manualText.trim()) return;
    try {
      const res = await api.saveManualStory({
        rawResponse: manualText,
        style,
        wordIds: selectedIds.slice(0, 15),
      });
      await refreshGoldenAndStories(res.story.id);
      setActiveStory(res.story);
      setPromptFallback(null);
      setManualText('');
      onNotify('已保存手动粘贴的短文到归档库');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存失败', 'err');
    }
  }

  async function handleDeleteStory(id: number) {
    try {
      await api.deleteStory(id);
      setStories((prev) => {
        const next = prev.filter((s) => s.id !== id);
        if (activeStory?.id === id) setActiveStory(next[0] ?? null);
        return next;
      });
      onNotify('已删除该篇短文');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '删除失败', 'err');
    }
  }

  async function handleExtractGolden(story: StoryItem) {
    setExtractingGolden(true);
    setGoldenPromptFallback(null);
    try {
      const res = await api.extractGoldenSentences(story.id);
      if (res.needsApiKey && res.prompt) {
        setGoldenPromptFallback(res.prompt);
        return;
      }
      await refreshGoldenAndStories(story.id);
      if (res.strictFilteredOut) {
        onNotify('AI 严选评估完成：本篇暂无达到考研高分拔高标准的句型（严格宁缺毋滥）');
      } else {
        onNotify(`已严选提炼 ${res.addedCount ?? 0} 条高分写作金句，同步存入金句本！`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '提炼金句失败', 'err');
    } finally {
      setExtractingGolden(false);
    }
  }

  async function handleSaveManualGoldenForStory(story: StoryItem) {
    if (!manualGoldenRaw.trim()) return;
    try {
      const res = await api.saveGoldenSentence({
        rawResponse: manualGoldenRaw,
        storyId: story.id,
      });
      await refreshGoldenAndStories(story.id);
      setGoldenPromptFallback(null);
      setManualGoldenRaw('');
      onNotify(
        res.addedCount > 0
          ? `已收录 ${res.addedCount} 条高分写作金句`
          : '未识别到符合格式的金句，请确认 JSON 格式'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存金句失败', 'err');
    }
  }

  async function handleAddCustomGolden(e: React.FormEvent) {
    e.preventDefault();
    if (!newGolden.en.trim()) {
      onNotify('请填写英文金句原句', 'err');
      return;
    }
    try {
      await api.saveGoldenSentence(newGolden);
      await refreshGoldenAndStories();
      setNewGolden({ en: '', zh: '', structure: '', topic: '', why: '' });
      setShowAddGoldenForm(false);
      onNotify('已存入考研写作金句库，并同步至「写作金句本.md」');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存金句失败', 'err');
    }
  }

  async function handleToggleGoldenStar(item: GoldenSentenceItem) {
    try {
      await api.updateGoldenSentence(item.id, { starred: item.starred ? 0 : 1 });
      await refreshGoldenAndStories();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '更新星标失败', 'err');
    }
  }

  async function handleDeleteGolden(id: number) {
    try {
      await api.deleteGoldenSentence(id);
      await refreshGoldenAndStories();
      onNotify('已从金句库移除');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '删除金句失败', 'err');
    }
  }

  function findMatchingWordMeta(token: string, story: StoryItem): StoryWordMeta {
    const clean = token.toLowerCase().replace(/[^a-z-]/g, '');
    const match =
      story.words.find((w) => w.word.toLowerCase() === clean) ||
      story.words.find(
        (w) =>
          clean.startsWith(w.word.toLowerCase().slice(0, Math.max(4, w.word.length - 2))) ||
          w.word.toLowerCase().startsWith(clean.slice(0, Math.max(4, clean.length - 2)))
      );
    return (
      match ?? {
        id: 0,
        word: token,
        phonetic: '',
        pos: '',
        meaning_cn: '点按朗读，或核对上方错词释义',
      }
    );
  }

  function renderRichEnglishText(text: string, story: StoryItem) {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        const inner = part.slice(2, -2);
        return (
          <button
            key={idx}
            type="button"
            onClick={() => {
              const meta = findMatchingWordMeta(inner, story);
              setInspectedWord(meta);
              speakWord(inner, accent);
            }}
            className="mx-0.5 px-1.5 py-0.5 rounded-lg bg-[var(--accent)]/12 text-[var(--accent)] font-bold underline decoration-[var(--accent)]/40 underline-offset-4 hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
          >
            {inner}
          </button>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  }

  function renderGoldenSentenceCard(g: GoldenSentenceItem, compact = false) {
    return (
      <div
        key={g.id}
        className={`rounded-2xl border border-amber-300/60 dark:border-amber-800/60 bg-gradient-to-br from-amber-50/65 to-[var(--bg-card)] dark:from-amber-950/25 dark:to-[var(--bg-card)] ${
          compact ? 'p-4' : 'p-5'
        } space-y-2.5`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-600 text-white font-semibold">
              <Award className="w-3 h-3" />
              写作拔高金句
            </span>
            {g.topic && (
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent)]/12 text-[var(--accent)] font-semibold">
                {g.topic}
              </span>
            )}
            {g.story_title && (
              <span className="text-[var(--text-muted)]">
                源自：{g.story_title} · {g.created_date}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => speakSentence(g.en)}
              title="朗读金句"
              className="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(
                  `${g.en}${g.zh ? `\n${g.zh}` : ''}${g.structure ? `\n句式模板：${g.structure}` : ''}`
                );
                onNotify('金句与句式模板已复制');
              }}
              title="复制金句与模板"
              className="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleToggleGoldenStar(g)}
              title={g.starred ? '取消星标' : '设为精选星标'}
              className={`p-1.5 rounded-lg hover:bg-[var(--bg-muted)] cursor-pointer ${
                g.starred ? 'text-amber-500' : 'text-[var(--text-muted)]'
              }`}
            >
              <Star className={`w-4 h-4 ${g.starred ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => handleDeleteGolden(g.id)}
              title="移除此金句"
              className="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="font-serif-word text-lg sm:text-[1.18rem] font-semibold leading-relaxed text-[var(--text-main)]">
          {g.en}
        </p>

        {g.zh && (
          <p className="text-sm sm:text-base leading-relaxed text-[var(--text-main)]/85 pl-3 border-l-2 border-amber-500/60">
            {g.zh}
          </p>
        )}

        {g.structure && (
          <div className="rounded-xl px-3 py-2 bg-[var(--bg-paper)]/85 border border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="min-w-0">
              <span className="font-bold text-amber-800 dark:text-amber-300 mr-1.5">
                可套用模板：
              </span>
              <code className="font-mono text-[var(--text-main)] break-all">
                {g.structure}
              </code>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(g.structure);
                onNotify('句式模板已复制');
              }}
              className="text-xs px-2 py-0.5 rounded-lg bg-[var(--bg-muted)] hover:text-[var(--accent)] cursor-pointer shrink-0"
            >
              复制模板
            </button>
          </div>
        )}

        {g.why && (
          <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-muted)]">
            <strong className="text-[var(--text-main)]">提分点拨：</strong>
            {g.why}
          </p>
        )}
      </div>
    );
  }

  const activeIndex = activeStory ? stories.findIndex((s) => s.id === activeStory.id) : -1;

  const bilingualPairs = useMemo(() => {
    if (!activeStory) return [];
    if (activeStory.pairs && activeStory.pairs.length > 0) {
      return activeStory.pairs;
    }
    return alignBilingualPairs(activeStory.content_en, activeStory.content_zh);
  }, [activeStory]);

  const goldenTopics = useMemo(() => {
    const set = new Set<string>();
    for (const g of goldenList) {
      if (g.topic.trim()) set.add(g.topic.trim());
    }
    return ['all', ...Array.from(set)];
  }, [goldenList]);

  const filteredGoldenList = useMemo(() => {
    const q = goldenSearch.trim().toLowerCase();
    return goldenList.filter((g) => {
      if (goldenOnlyStarred && !g.starred) return false;
      if (goldenTopicFilter !== 'all' && g.topic.trim() !== goldenTopicFilter) return false;
      if (!q) return true;
      return (
        g.en.toLowerCase().includes(q) ||
        g.zh.toLowerCase().includes(q) ||
        g.structure.toLowerCase().includes(q) ||
        g.topic.toLowerCase().includes(q) ||
        g.why.toLowerCase().includes(q)
      );
    });
  }, [goldenList, goldenOnlyStarred, goldenTopicFilter, goldenSearch]);

  return (
    <div className="space-y-5">
      {/* Top Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]">
          <button
            type="button"
            onClick={() => setSection('stories')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              section === 'stories'
                ? 'bg-[var(--accent)] text-white shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            错词串烧短文 ({stories.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('golden')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              section === 'golden'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <Award className="w-4 h-4" />
            写作金句库 ({goldenList.length})
          </button>
        </div>

        {section === 'stories' && (
          <button
            type="button"
            onClick={() => setShowGenerator((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
          >
            {showGenerator ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {showGenerator ? '收起生成面板（专注阅读）' : '展开短文生成器'}
          </button>
        )}
      </div>

      {section === 'stories' ? (
        <>
          {/* Generator Panel (Collapsible) */}
          {showGenerator && (
            <div className="paper-card rounded-3xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-[var(--accent)]" />
                    每日错词「串烧短文」生成器
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    自动提取点过「忘了 / 模糊」的 10–15 个词生成短文（同步生成中英逐句对照并严选写作高分金句）
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {[1, 3, 7].map((d) => (
                    <button
                      key={d}
                      onClick={() => setDays(d)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                        days === d
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--bg-muted)] text-[var(--text-muted)]'
                      }`}
                    >
                      {d === 1 ? '今天错词' : `近 ${d} 天`}
                    </button>
                  ))}
                </div>
              </div>

              {mistakes.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span>
                      共找到 {mistakes.length} 个错词 · 已选{' '}
                      <strong className="text-[var(--accent)]">{selectedIds.length}</strong> 个（建议 10–15 个）
                    </span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setSelectedIds(mistakes.slice(0, 15).map((m) => m.id))}
                        className="hover:text-[var(--accent)] cursor-pointer"
                      >
                        选前15个
                      </button>
                      <button
                        onClick={() => setSelectedIds([])}
                        className="hover:text-[var(--accent)] cursor-pointer"
                      >
                        清空
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-1">
                    {mistakes.map((m) => {
                      const picked = selectedIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleSelect(m.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs border transition-colors cursor-pointer flex items-center gap-1.5 ${
                            picked
                              ? 'bg-[var(--accent)]/12 border-[var(--accent)] text-[var(--accent)] font-semibold'
                              : 'bg-[var(--bg-muted)] border-transparent text-[var(--text-muted)]'
                          }`}
                        >
                          <span>{m.word}</span>
                          <span className="opacity-75 truncate max-w-28">{m.meaning_cn}</span>
                          <span className="text-[10px] px-1 rounded bg-black/8 dark:bg-white/10">
                            ×{m.miss_count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="muted-surface rounded-2xl p-4 text-sm text-[var(--text-muted)]">
                  {days === 1
                    ? '今天还没有点过「忘了 / 模糊」的错词，可去背单词或切换右上角「近 7 天」查看历史错词。'
                    : `最近 ${days} 天暂无错词记录。`}
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-2.5">
                {STYLES.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setStyle(s.key)}
                    className={`text-left p-3 rounded-2xl border transition-colors cursor-pointer ${
                      style === s.key
                        ? 'border-[var(--accent)] bg-[var(--accent)]/8'
                        : 'border-[var(--border-soft)] bg-[var(--bg-muted)]/60'
                    }`}
                  >
                    <div className="text-sm font-semibold">{s.label}</div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5">{s.desc}</div>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  <span>篇幅：</span>
                  {[120, 150, 200].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setWordCount(cnt)}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                        wordCount === cnt
                          ? 'bg-[var(--text-main)] text-[var(--bg-paper)] font-semibold'
                          : 'bg-[var(--bg-muted)]'
                      }`}
                    >
                      约 {cnt} 词
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generating || selectedIds.length === 0}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium hover:bg-[var(--accent-hover)] disabled:opacity-45 cursor-pointer"
                >
                  {generating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  生成今日串烧短文
                </button>
              </div>

              {promptFallback && (
                <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3">
                  <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    <strong>免 API Key 模式：</strong>系统暂未配置 AI API Key。请点击「复制完整提示词」发送给任意 AI 对话窗口，然后把生成的短文（JSON 或直接正文+译文）粘贴到下方即可入库交互阅读！
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(promptFallback);
                        onNotify('串烧短文提示词已复制');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-medium cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      复制完整提示词
                    </button>
                  </div>
                  <textarea
                    rows={5}
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    placeholder="把 AI 返回的 JSON 或英文短文+中文译文粘贴到此处..."
                    className="w-full rounded-xl p-3 text-xs bg-[var(--bg-card)] border border-[var(--border-soft)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveManual}
                    disabled={!manualText.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-medium disabled:opacity-45 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    解析并保存到短文库
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Full-Width Single-Column Story Reader (NO side-squeezing!) */}
          <div className="space-y-4">
            {/* Collapsible Archive Drawer */}
            {showArchiveDrawer && (
              <div className="paper-card rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold flex items-center gap-2">
                    <Archive className="w-4 h-4 text-[var(--accent)]" />
                    历史串烧短文归档 ({stories.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowArchiveDrawer(false)}
                    className="text-xs text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    收起抽屉
                  </button>
                </div>
                {stories.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">暂无历史短文</p>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
                    {stories.map((s) => (
                      <div
                        key={s.id}
                        onClick={() => {
                          setActiveStory(s);
                          setInspectedWord(null);
                          setGoldenPromptFallback(null);
                          setShowArchiveDrawer(false);
                        }}
                        className={`p-3 rounded-2xl border cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                          activeStory?.id === s.id
                            ? 'border-[var(--accent)] bg-[var(--accent)]/8'
                            : 'border-[var(--border-soft)] hover:bg-[var(--bg-muted)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">{s.title}</div>
                          <div className="text-xs text-[var(--text-muted)] mt-1 flex items-center gap-2">
                            <span>{s.created_date} · {s.words.length} 词</span>
                            {(s.goldenSentences?.length ?? 0) > 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-semibold">
                                金句 {s.goldenSentences.length}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteStory(s.id);
                          }}
                          className="p-1 text-[var(--text-muted)] hover:text-rose-600 cursor-pointer shrink-0"
                          title="删除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeStory ? (
              <div className="paper-card rounded-3xl p-5 sm:p-8 space-y-5">
                {/* Reader Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-soft)] pb-4">
                  <div className="space-y-1">
                    <h3 className="font-serif-word text-2xl font-bold">{activeStory.title}</h3>
                    <div className="text-xs text-[var(--text-muted)]">
                      {activeStory.created_date} · 点击文中红色加粗词汇可直接查义并发音
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* Archive toggle + prev/next */}
                    <div className="inline-flex items-center rounded-xl bg-[var(--bg-muted)] p-0.5">
                      <button
                        type="button"
                        disabled={activeIndex <= 0}
                        onClick={() => {
                          if (activeIndex > 0) {
                            setActiveStory(stories[activeIndex - 1]);
                            setInspectedWord(null);
                          }
                        }}
                        title="上一篇"
                        className="p-1.5 rounded-lg disabled:opacity-35 hover:bg-[var(--bg-card)] cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowArchiveDrawer((v) => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium hover:bg-[var(--bg-card)] cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5 text-[var(--accent)]" />
                        归档 ({stories.length})
                      </button>
                      <button
                        type="button"
                        disabled={activeIndex === -1 || activeIndex >= stories.length - 1}
                        onClick={() => {
                          if (activeIndex >= 0 && activeIndex < stories.length - 1) {
                            setActiveStory(stories[activeIndex + 1]);
                            setInspectedWord(null);
                          }
                        }}
                        title="下一篇"
                        className="p-1.5 rounded-lg disabled:opacity-35 hover:bg-[var(--bg-card)] cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => speakSentence(activeStory.content_en)}
                      className="p-2 rounded-xl bg-[var(--bg-muted)] hover:text-[var(--accent)] cursor-pointer"
                      title="全文朗读"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>

                    {/* 3-Way Bilingual Reading View Switch */}
                    <div className="inline-flex p-0.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => setReaderMode('en')}
                        className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                          readerMode === 'en'
                            ? 'bg-[var(--bg-card)] text-[var(--text-main)] shadow-xs font-semibold'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        纯英文
                      </button>
                      <button
                        type="button"
                        onClick={() => setReaderMode('bilingual')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                          readerMode === 'bilingual'
                            ? 'bg-[var(--accent)] text-white shadow-xs font-semibold'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        <Languages className="w-3.5 h-3.5" />
                        中英逐句
                      </button>
                      <button
                        type="button"
                        onClick={() => setReaderMode('split')}
                        className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                          readerMode === 'split'
                            ? 'bg-[var(--bg-card)] text-[var(--text-main)] shadow-xs font-semibold'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        全文译文
                      </button>
                    </div>
                  </div>
                </div>

                {/* Passage Content by Mode */}
                {readerMode === 'bilingual' ? (
                  <div className="space-y-4">
                    {bilingualPairs.map((pair, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl p-4 sm:p-5 bg-[var(--bg-muted)]/45 border border-[var(--border-soft)]/80 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-lg sm:text-[1.18rem] leading-8 font-serif-word text-[var(--text-main)]">
                            <span className="inline-block text-xs font-mono font-bold text-[var(--accent)]/75 mr-2.5 select-none">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            {renderRichEnglishText(pair.en, activeStory)}
                          </p>
                          <button
                            type="button"
                            onClick={() => speakSentence(pair.en.replace(/\*\*/g, ''))}
                            title="朗读这一句"
                            className="p-1.5 rounded-lg hover:bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--accent)] shrink-0 cursor-pointer"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </div>
                        {pair.zh && (
                          <p className="text-base sm:text-[1.08rem] leading-7 text-[var(--text-main)]/88 pl-3.5 border-l-2 border-[var(--accent)]/45">
                            {pair.zh}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-lg sm:text-[1.18rem] leading-9 font-serif-word text-[var(--text-main)]">
                    {renderRichEnglishText(activeStory.content_en, activeStory)}
                  </p>
                )}

                {inspectedWord && (
                  <div className="rounded-2xl p-4 bg-[var(--accent)]/8 border border-[var(--accent)]/25 flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-serif-word font-bold text-lg">
                          {inspectedWord.word}
                        </span>
                        {inspectedWord.phonetic && (
                          <span className="text-xs font-mono text-[var(--text-muted)]">
                            {inspectedWord.phonetic}
                          </span>
                        )}
                        {inspectedWord.pos && (
                          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[var(--accent)] text-white">
                            {inspectedWord.pos}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        {splitSenses(inspectedWord.meaning_cn).map((s, si) => (
                          <span
                            key={si}
                            className="px-2.5 py-0.5 rounded-lg bg-white/80 dark:bg-white/[0.08] border border-black/[0.06] dark:border-white/[0.08] text-sm sm:text-base font-medium"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakWord(inspectedWord.word, accent)}
                      className="p-2.5 rounded-full bg-[var(--accent)] text-white shrink-0 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Enlarged Full Chinese Translation in Split Mode */}
                {readerMode === 'split' && activeStory.content_zh && (
                  <div className="muted-surface rounded-2xl p-5 space-y-2">
                    <div className="font-semibold text-xs text-[var(--text-muted)]">中文译文</div>
                    <p className="text-base sm:text-lg leading-8 text-[var(--text-main)]">
                      {activeStory.content_zh}
                    </p>
                  </div>
                )}

                {/* Enlarged Reading Notes */}
                {activeStory.notes && (
                  <div className="rounded-2xl p-4 sm:p-5 bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200/75 dark:border-amber-900/50 text-sm sm:text-[15px] leading-7">
                    <strong className="text-amber-900 dark:text-amber-300">阅读点拨：</strong>
                    {activeStory.notes}
                  </div>
                )}

                {/* Curated Golden Sentences Section for This Story */}
                <div className="pt-2 border-t border-[var(--border-soft)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-amber-600" />
                      <h4 className="text-sm font-bold">
                        本篇写作拔高金句（严选宁缺毋滥）
                      </h4>
                      <span className="text-xs text-[var(--text-muted)]">
                        同步归档至「写作金句本.md」
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleExtractGolden(activeStory)}
                      disabled={extractingGolden}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      {extractingGolden ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {activeStory.goldenSentences?.length
                        ? '重新严选提炼金句'
                        : 'AI 严选提炼本篇写作金句'}
                    </button>
                  </div>

                  {activeStory.goldenSentences && activeStory.goldenSentences.length > 0 ? (
                    <div className="space-y-3">
                      {activeStory.goldenSentences.map((g) => renderGoldenSentenceCard(g, true))}
                    </div>
                  ) : (
                    <div className="muted-surface rounded-2xl p-4 text-xs sm:text-sm text-[var(--text-muted)]">
                      本篇暂未收录写作金句。点击右上角「AI 严选提炼本篇写作金句」，仅当文中有真正适合考研作文拔高的高阶句式时才会精选收入（每次最多 0–2 句）。
                    </div>
                  )}

                  {goldenPromptFallback && (
                    <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3">
                      <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                        <strong>免 API Key 模式：</strong>复制下方严选金句提示词发给任意 AI，把返回的 JSON 贴回此处即可保存：
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(goldenPromptFallback);
                          onNotify('严选金句提示词已复制');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-medium cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        复制金句提炼提示词
                      </button>
                      <textarea
                        rows={4}
                        value={manualGoldenRaw}
                        onChange={(e) => setManualGoldenRaw(e.target.value)}
                        placeholder='粘贴 AI 返回的 {"golden_sentences": [...]} JSON...'
                        className="w-full rounded-xl p-3 text-xs bg-[var(--bg-card)] border border-[var(--border-soft)] focus:outline-none focus:border-[var(--accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveManualGoldenForStory(activeStory)}
                        disabled={!manualGoldenRaw.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-medium disabled:opacity-45 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        保存精选金句
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="paper-card rounded-3xl p-10 text-center text-sm text-[var(--text-muted)] space-y-2">
                <BookOpen className="w-8 h-8 mx-auto opacity-50" />
                <p>选择上方错词并点击「生成今日串烧短文」，这里会展示全宽双语交互阅读区。</p>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Dedicated High-Bar Golden Sentences Hub */
        <div className="space-y-4">
          <div className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-600" />
                  考研写作拔高金句库
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  宁缺毋滥 · 仅沉淀具备可迁移高阶句式骨架的精选表达，并实时写入{' '}
                  <code className="px-1 py-0.5 rounded bg-[var(--bg-muted)]">写作金句本.md</code>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAddGoldenForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                手动收录金句
              </button>
            </div>

            {showAddGoldenForm && (
              <form
                onSubmit={handleAddCustomGolden}
                className="rounded-2xl p-4 bg-[var(--bg-muted)]/60 border border-[var(--border-soft)] space-y-3"
              >
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <label className="sm:col-span-2 space-y-1">
                    <span className="text-[var(--text-muted)]">英文原句 *</span>
                    <textarea
                      rows={2}
                      value={newGolden.en}
                      onChange={(e) => setNewGolden({ ...newGolden, en: e.target.value })}
                      placeholder="例如：The paradox is that the more..., the less..."
                      className="w-full p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-sm font-serif-word"
                    />
                  </label>
                  <label className="sm:col-span-2 space-y-1">
                    <span className="text-[var(--text-muted)]">中文译文</span>
                    <input
                      type="text"
                      value={newGolden.zh}
                      onChange={(e) => setNewGolden({ ...newGolden, zh: e.target.value })}
                      className="w-full p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-sm"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--text-muted)]">高分句式模板（可套用骨架）</span>
                    <input
                      type="text"
                      value={newGolden.structure}
                      onChange={(e) =>
                        setNewGolden({ ...newGolden, structure: e.target.value })
                      }
                      placeholder="The paradox is that the more..., the less..."
                      className="w-full p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-sm font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--text-muted)]">适用话题标签</span>
                    <input
                      type="text"
                      value={newGolden.topic}
                      onChange={(e) => setNewGolden({ ...newGolden, topic: e.target.value })}
                      placeholder="如：理性消费 / 科技创新"
                      className="w-full p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-sm"
                    />
                  </label>
                  <label className="sm:col-span-2 space-y-1">
                    <span className="text-[var(--text-muted)]">写作提分点拨</span>
                    <input
                      type="text"
                      value={newGolden.why}
                      onChange={(e) => setNewGolden({ ...newGolden, why: e.target.value })}
                      placeholder="为什么值得背，适合放哪一段？"
                      className="w-full p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-sm"
                    />
                  </label>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddGoldenForm(false)}
                    className="px-3 py-1.5 rounded-xl text-xs bg-[var(--bg-card)] border border-[var(--border-soft)] cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-amber-600 text-white cursor-pointer"
                  >
                    存入金句库
                  </button>
                </div>
              </form>
            )}

            {/* Search & Topic Filter */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-52">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={goldenSearch}
                  onChange={(e) => setGoldenSearch(e.target.value)}
                  placeholder="搜索金句、模板、中文含义或话题..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-xs sm:text-sm focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <button
                type="button"
                onClick={() => setGoldenOnlyStarred((v) => !v)}
                className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium border cursor-pointer ${
                  goldenOnlyStarred
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 text-amber-800 dark:text-amber-300'
                    : 'bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-muted)]'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${goldenOnlyStarred ? 'fill-amber-500 text-amber-500' : ''}`} />
                仅看星标
              </button>
            </div>

            {goldenTopics.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {goldenTopics.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setGoldenTopicFilter(t)}
                    className={`px-3 py-1 rounded-xl text-xs font-medium cursor-pointer ${
                      goldenTopicFilter === t
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {t === 'all' ? '全部话题' : t}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredGoldenList.length > 0 ? (
            <div className="space-y-3">
              {filteredGoldenList.map((g) => renderGoldenSentenceCard(g, false))}
            </div>
          ) : (
            <div className="paper-card rounded-3xl p-10 text-center text-sm text-[var(--text-muted)] space-y-2">
              <Award className="w-8 h-8 mx-auto opacity-45" />
              <p>
                {goldenList.length === 0
                  ? '暂无收录写作金句。你可以切回「错词串烧短文」，在已生成短文下方点击「AI 严选提炼本篇写作金句」。'
                  : '没有匹配当前筛选条件的金句。'}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

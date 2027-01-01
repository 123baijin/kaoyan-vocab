import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Flame,
  History,
  Layers,
  Loader2,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { api } from '../api';
import { WordDeepDiveModal } from '../components/WordDeepDiveModal';
import type { HardWordRankItem, StatsData } from '../types';
import { speakWord } from '../utils/audio';

interface StatsPageProps {
  accent?: 'us' | 'uk';
  refreshSignal?: number;
  onStartDrillWords?: (wordIds: number[]) => void;
  onSendToStory?: (wordIds: number[]) => void;
  onNotify?: (msg: string, type?: 'ok' | 'err') => void;
}

export function StatsPage({
  accent = 'us',
  refreshSignal = 0,
  onStartDrillWords,
  onSendToStory,
  onNotify = () => {},
}: StatsPageProps) {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [hardWords, setHardWords] = useState<HardWordRankItem[]>([]);
  const [totalStruggling, setTotalStruggling] = useState(0);
  const [selectedHardId, setSelectedHardId] = useState<number | null>(null);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);

  const loadAll = useCallback(() => {
    api.getStats().then(setStats).catch(() => {});
    api
      .getHardWords(50)
      .then((res) => {
        setHardWords(res.items);
        setTotalStruggling(res.totalStruggling);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshSignal]);

  async function handleBatchDeepDive() {
    const targets = hardWords.filter((h) => !h.hasDeepDive).slice(0, 5);
    if (targets.length === 0) {
      onNotify('排名前 5 的顽固词均已缓存「前世今生」词源剖析');
      return;
    }
    setBatchProgress(`0/${targets.length}`);
    let done = 0;
    for (const item of targets) {
      try {
        const res = await api.generateWordDeepDive(item.word.id, false);
        if (res.needsApiKey) {
          onNotify('批量深挖需先在「设置」填入 DeepSeek Key（单点某词可免费复制提示词）', 'err');
          break;
        }
        await api.generateWordPhrases(item.word.id, false).catch(() => {});
        done++;
        setBatchProgress(`${done}/${targets.length}`);
      } catch (err) {
        onNotify(
          `处理「${item.word.word}」失败：${err instanceof Error ? err.message : '未知错误'}`,
          'err'
        );
        break;
      }
    }
    setBatchProgress(null);
    loadAll();
    if (done > 0) {
      onNotify(`已为 ${done} 个高频顽固词完成「前世今生 + 短语」深度缓存！`);
    }
  }

  if (!stats) {
    return (
      <div className="paper-card rounded-3xl p-8 text-center text-sm text-[var(--text-muted)]">
        正在加载记忆曲线统计...
      </div>
    );
  }

  const maxForecast = Math.max(1, ...stats.forecast.map((f) => f.count));
  const maxHeat = Math.max(1, ...stats.heatmap.map((h) => h.count));
  const activePainInfo =
    hardWords.find((h) => h.word.id === selectedHardId) ?? null;

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="paper-card rounded-3xl p-4 sm:p-5 space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
            词库总量
          </div>
          <div className="text-2xl sm:text-3xl font-bold">{stats.totalWords}</div>
          <div className="text-[11px] text-[var(--text-muted)]">
            认读 {stats.readingCount} · 拼写 {stats.spellingCount}
          </div>
        </div>

        <div className="paper-card rounded-3xl p-4 sm:p-5 space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-[var(--accent)]" />
            今日已刷词
          </div>
          <div className="text-2xl sm:text-3xl font-bold">{stats.todayReviews}</div>
          <div className="text-[11px] text-[var(--text-muted)]">
            通过率 {stats.todayAccuracy}% · 错词 {stats.todayMistakes}
          </div>
        </div>

        <div className="paper-card rounded-3xl p-4 sm:p-5 space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            长期稳固 (≥21天)
          </div>
          <div className="text-2xl sm:text-3xl font-bold">{stats.states.mastered}</div>
          <div className="text-[11px] text-[var(--text-muted)]">
            复习队列 {stats.states.review} · 学习中 {stats.states.learning}
          </div>
        </div>

        <div className="paper-card rounded-3xl p-4 sm:p-5 space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-sky-600" />
            反复难记顽固词
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-rose-600 dark:text-rose-400">
            {totalStruggling}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            按忘了/模糊/重学痛感综合排序
          </div>
        </div>
      </div>

      {/* Hard Words / Leech Leaderboard */}
      <div className="paper-card rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold flex items-center gap-2">
              <Flame className="w-5 h-5 text-rose-600" />
              不会单词 · 顽固词排行榜
              <span className="text-xs px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200 font-semibold">
                Top {hardWords.length} / 共 {totalStruggling}
              </span>
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              综合「忘了(×4) + 模糊(×2) + 遗忘跌落(×3) + FSRS难度」自动揪出反复记不住的硬骨头
            </p>
          </div>

          {hardWords.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {onStartDrillWords && (
                <button
                  type="button"
                  onClick={() =>
                    onStartDrillWords(hardWords.slice(0, 15).map((h) => h.word.id))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  专项死磕 Top 15
                </button>
              )}
              {onSendToStory && (
                <button
                  type="button"
                  onClick={() =>
                    onSendToStory(hardWords.slice(0, 12).map((h) => h.word.id))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" />
                  送 Top 12 生成串烧短文
                </button>
              )}
              <button
                type="button"
                onClick={handleBatchDeepDive}
                disabled={batchProgress !== null}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
              >
                {batchProgress !== null ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    深挖中 {batchProgress}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    AI 批量深挖前 5 词
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {hardWords.length === 0 ? (
          <div className="rounded-2xl bg-[var(--bg-paper)]/70 border border-[var(--border-soft)] p-6 text-center text-xs sm:text-sm text-[var(--text-muted)]">
            太稳了！目前还没有点过「忘了 / 模糊」的顽固错词。继续刷题时遇到容易混淆或反复忘掉的词会自动汇聚到这里，供你用「前世今生」和「高频短语」深挖攻克。
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-soft)] max-h-[480px] overflow-y-auto pr-1">
            {hardWords.map((item, idx) => (
              <div
                key={item.word.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                      idx < 3
                        ? 'bg-rose-600 text-white'
                        : idx < 10
                          ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                          : 'bg-[var(--bg-muted)] text-[var(--text-muted)]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-serif-word font-bold text-base sm:text-lg">
                        {item.word.word}
                      </span>
                      {item.word.phonetic && (
                        <span className="text-xs font-mono text-[var(--text-muted)]">
                          {item.word.phonetic}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => speakWord(item.word.word, accent)}
                        className="p-1 rounded hover:bg-[var(--bg-muted)] cursor-pointer"
                        title="朗读"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                      </button>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                        痛感 {item.painScore}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        忘了 {item.forgotCount} · 模糊 {item.hardCount} · 跌落 {item.lapses}
                      </span>
                      {item.hasDeepDive && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">
                          已挖前世今生
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {item.word.pos && (
                        <span className="font-serif italic font-semibold text-[var(--accent)] mr-1.5">
                          {item.word.pos}
                        </span>
                      )}
                      {item.word.meaning_cn}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => setSelectedHardId(item.word.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 text-xs font-medium hover:border-indigo-400 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    前世今生 & 短语
                  </button>
                  {onStartDrillWords && (
                    <button
                      type="button"
                      onClick={() => onStartDrillWords([item.word.id])}
                      className="px-2.5 py-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] text-xs font-medium hover:border-rose-500 hover:text-rose-600 cursor-pointer"
                    >
                      死磕它
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Heatmap & Forecast */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="paper-card rounded-3xl p-5 space-y-3">
          <div className="text-sm font-bold flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--accent)]" />
            近 30 天刷词热力图
          </div>
          <div className="grid grid-cols-10 gap-1.5">
            {stats.heatmap.map((h) => {
              const intensity = h.count / maxHeat;
              const bgStyle =
                h.count === 0
                  ? undefined
                  : intensity < 0.33
                  ? 'color-mix(in srgb, var(--accent) 28%, transparent)'
                  : intensity < 0.66
                  ? 'color-mix(in srgb, var(--accent) 58%, transparent)'
                  : 'var(--accent)';
              return (
                <div
                  key={h.date}
                  title={`${h.date}：复习 ${h.count} 次`}
                  style={bgStyle ? { backgroundColor: bgStyle } : undefined}
                  className={`aspect-square rounded-md transition-colors ${
                    h.count === 0 ? 'bg-[var(--bg-muted)]' : ''
                  }`}
                />
              );
            })}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            鼠标悬停色块可查看每日具体复习量
          </div>
        </div>

        <div className="paper-card rounded-3xl p-5 space-y-3">
          <div className="text-sm font-bold flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[var(--accent)]" />
            未来 7 天 FSRS 待复习压力预测
          </div>
          <div className="flex items-end gap-2 h-36 pt-3">
            {stats.forecast.map((f, idx) => {
              const pct = Math.max(6, Math.round((f.count / maxForecast) * 100));
              return (
                <div key={f.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                    {f.count}
                  </span>
                  <div
                    className="w-full rounded-t-lg bg-[var(--accent)]/80 transition-all"
                    style={{ height: `${f.count === 0 ? 4 : pct}%` }}
                  />
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {idx === 0 ? '今天' : f.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Deck Breakdown */}
      <div className="paper-card rounded-3xl p-5 space-y-3">
        <h3 className="text-sm font-bold">各词库分布与掌握情况</h3>
        <div className="divide-y divide-[var(--border-soft)]">
          {stats.decks.map((d) => (
            <div key={d.deck} className="py-2.5 flex items-center justify-between text-xs sm:text-sm">
              <div className="font-medium">{d.deck}</div>
              <div className="flex items-center gap-4 text-[var(--text-muted)]">
                <span>总计 {d.total}</span>
                <span>拼写 {d.spelling}</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                  已稳固 {d.mastered}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <WordDeepDiveModal
        wordId={selectedHardId}
        painInfo={activePainInfo}
        accent={accent}
        onClose={() => setSelectedHardId(null)}
        onStartDrillWords={onStartDrillWords}
        onWordMutated={loadAll}
        onNotify={onNotify}
      />
    </div>
  );
}

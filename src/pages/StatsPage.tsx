import { useEffect, useState } from 'react';
import { BarChart3, Calendar, CheckCircle2, Flame, Layers } from 'lucide-react';
import { api } from '../api';
import type { StatsData } from '../types';

export function StatsPage() {
  const [stats, setStats] = useState<StatsData | null>(null);

  useEffect(() => {
    api
      .getStats()
      .then(setStats)
      .catch(() => {});
  }, []);

  if (!stats) {
    return (
      <div className="paper-card rounded-3xl p-8 text-center text-sm text-[var(--text-muted)]">
        正在加载记忆曲线统计...
      </div>
    );
  }

  const maxForecast = Math.max(1, ...stats.forecast.map((f) => f.count));
  const maxHeat = Math.max(1, ...stats.heatmap.map((h) => h.count));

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
            未学新词
          </div>
          <div className="text-2xl sm:text-3xl font-bold">{stats.states.new}</div>
          <div className="text-[11px] text-[var(--text-muted)]">
            FSRS 按需动态安排
          </div>
        </div>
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
    </div>
  );
}

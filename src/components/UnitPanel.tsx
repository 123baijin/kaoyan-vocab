import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Layers,
  List,
  Loader2,
  Volume2,
  Zap,
} from 'lucide-react';
import type { StudyGroupSummary, StudyGroupWordItem } from '../types';
import { speakWord } from '../utils/audio';
import { splitSenses } from '../utils/meaning';
import { getPosPalette } from '../utils/posColors';

const GROUP_SIZES = [20, 30, 50, 80, 100];

interface UnitPanelProps {
  accent: 'us' | 'uk';
  groupSize: number;
  groupIndex: number;
  totalGroups: number;
  activeSummary: StudyGroupSummary | null;
  units: StudyGroupSummary[];
  unitWords: StudyGroupWordItem[];
  loadingWords: boolean;
  showDirectory: boolean;
  showWordlist: boolean;
  readingEnabled: boolean;
  onToggleDirectory: () => void;
  onToggleWordlist: () => void;
  onSelectGroupSize: (size: number) => void;
  onSelectGroupIndex: (idx: number) => void;
  onQuickJumpSkim?: () => void;
  onQuickJumpNormal?: () => void;
}

function getWordStatusBadge(w: StudyGroupWordItem) {
  if (w.state === 2 && w.stability >= 21) {
    return (
      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
        已稳固
      </span>
    );
  }
  if (w.state > 0) {
    return (
      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
        学习中 ({w.reps})
      </span>
    );
  }
  if (w.skimmed_at) {
    return (
      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        已混脸熟
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-muted)] text-[var(--text-muted)]">
      未看
    </span>
  );
}

export function UnitControlsBar({
  groupSize,
  groupIndex,
  totalGroups,
  activeSummary,
  showDirectory,
  showWordlist,
  onToggleDirectory,
  onToggleWordlist,
  onSelectGroupSize,
  onSelectGroupIndex,
}: Pick<
  UnitPanelProps,
  | 'groupSize'
  | 'groupIndex'
  | 'totalGroups'
  | 'activeSummary'
  | 'showDirectory'
  | 'showWordlist'
  | 'onToggleDirectory'
  | 'onToggleWordlist'
  | 'onSelectGroupSize'
  | 'onSelectGroupIndex'
>) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[var(--border-soft)]/70">
      {/* Unit Stepper + Picker */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-[var(--text-muted)] inline-flex items-center gap-1">
          <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          当前单元：
        </span>

        <div className="inline-flex items-center rounded-xl bg-[var(--bg-muted)] p-0.5">
          <button
            type="button"
            disabled={groupIndex <= 1}
            onClick={() => onSelectGroupIndex(Math.max(1, groupIndex - 1))}
            title="上一组"
            className="p-1.5 rounded-lg disabled:opacity-35 hover:bg-[var(--bg-card)] cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleDirectory}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold hover:bg-[var(--bg-card)] cursor-pointer"
          >
            <span>
              第 {groupIndex} / {totalGroups} 组
            </span>
            {activeSummary && activeSummary.total > 0 && (
              <span className="text-[11px] font-normal text-[var(--text-muted)]">
                ({activeSummary.total} 词 · {activeSummary.firstWord}~{activeSummary.lastWord})
              </span>
            )}
            {showDirectory ? (
              <ChevronUp className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            )}
          </button>

          <button
            type="button"
            disabled={groupIndex >= totalGroups}
            onClick={() => onSelectGroupIndex(Math.min(totalGroups, groupIndex + 1))}
            title="下一组"
            className="p-1.5 rounded-lg disabled:opacity-35 hover:bg-[var(--bg-card)] cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleWordlist}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
            showWordlist
              ? 'bg-indigo-600 border-indigo-600 text-white'
              : 'bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-main)] hover:border-indigo-500'
          }`}
          title="展开查看并回顾本组全部词汇"
        >
          <List className="w-3.5 h-3.5" />
          本组词表
        </button>
      </div>

      {/* Size Selector */}
      <div className="flex items-center gap-1 text-xs">
        <span className="text-[11px] text-[var(--text-muted)] mr-1">每组：</span>
        {GROUP_SIZES.map((sz) => (
          <button
            key={sz}
            type="button"
            onClick={() => onSelectGroupSize(sz)}
            className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              groupSize === sz
                ? 'bg-indigo-600 text-white font-semibold'
                : 'bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            {sz}词
          </button>
        ))}
      </div>
    </div>
  );
}

export function UnitDirectoryDrawer({
  units,
  groupIndex,
  onSelectGroupIndex,
  onClose,
}: {
  units: StudyGroupSummary[];
  groupIndex: number;
  onSelectGroupIndex: (idx: number) => void;
  onClose: () => void;
}) {
  return (
    <div className="paper-card rounded-3xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            选择单元模块（像翻书一样随时回到任意一组重温）
          </h4>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
        >
          收起目录
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 max-h-72 overflow-y-auto pr-1">
        {units.map((u) => {
          const active = u.index === groupIndex;
          const total = Math.max(1, u.total);
          const studiedPct = Math.round((u.studiedCount / total) * 100);
          const skimmedPct = Math.round((u.skimmedPendingCount / total) * 100);
          return (
            <button
              key={u.index}
              type="button"
              onClick={() => {
                onSelectGroupIndex(u.index);
                onClose();
              }}
              className={`text-left p-3 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                active
                  ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/35 ring-1 ring-indigo-600/30'
                  : 'border-[var(--border-soft)] bg-[var(--bg-card)] hover:border-indigo-400'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-sm font-bold">第 {u.index} 组</span>
                <span className="text-[11px] px-1.5 py-0.2 rounded bg-[var(--bg-muted)] text-[var(--text-muted)]">
                  {u.total} 词
                </span>
              </div>

              {u.firstWord && (
                <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                  {u.firstWord} → {u.lastWord}
                </div>
              )}

              <div className="h-1.5 rounded-full bg-[var(--bg-muted)] overflow-hidden flex">
                {studiedPct > 0 && (
                  <div className="h-full bg-emerald-600" style={{ width: `${studiedPct}%` }} />
                )}
                {skimmedPct > 0 && (
                  <div className="h-full bg-amber-500" style={{ width: `${skimmedPct}%` }} />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                <span>已背 {u.studiedCount}</span>
                <span>· 脸熟 {u.skimmedPendingCount}</span>
                {u.dueCount > 0 && (
                  <span className="text-[var(--accent)] font-semibold">· 待复 {u.dueCount}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function UnitWordlistDrawer({
  accent,
  groupIndex,
  activeSummary,
  unitWords,
  loadingWords,
  readingEnabled,
  onClose,
  onQuickJumpSkim,
  onQuickJumpNormal,
}: Pick<
  UnitPanelProps,
  | 'accent'
  | 'groupIndex'
  | 'activeSummary'
  | 'unitWords'
  | 'loadingWords'
  | 'readingEnabled'
  | 'onQuickJumpSkim'
  | 'onQuickJumpNormal'
> & { onClose: () => void }) {
  return (
    <div className="paper-card rounded-3xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-soft)]">
        <div className="space-y-0.5">
          <h4 className="text-sm font-bold flex items-center gap-2">
            <List className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            第 {groupIndex} 组本组词表（{unitWords.length} 词）
          </h4>
          {activeSummary && (
            <p className="text-xs text-[var(--text-muted)]">
              已背 {activeSummary.studiedCount} · 已混脸熟 {activeSummary.skimmedPendingCount} · 未看{' '}
              {activeSummary.unseenCount} · 待复习 {activeSummary.dueCount}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {readingEnabled && onQuickJumpSkim && (
            <button
              type="button"
              onClick={onQuickJumpSkim}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium cursor-pointer"
            >
              <Zap className="w-3 h-3" />
              极速刷本组
            </button>
          )}
          {onQuickJumpNormal && (
            <button
              type="button"
              onClick={onQuickJumpNormal}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium cursor-pointer"
            >
              <BookOpen className="w-3 h-3" />
              FSRS 检验本组
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer px-1"
          >
            收起
          </button>
        </div>
      </div>

      {loadingWords ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          正在载入本组词表...
        </div>
      ) : unitWords.length === 0 ? (
        <div className="py-6 text-center text-xs text-[var(--text-muted)]">
          当前分组条件下暂无单词
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-soft)]/70 max-h-96 overflow-y-auto pr-1">
          {unitWords.map((w, idx) => {
            const palette = getPosPalette(w.pos || '');
            const senses = splitSenses(w.meaning_cn);
            return (
              <div
                key={w.id}
                className="py-2.5 px-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 hover:bg-[var(--bg-muted)]/45 rounded-xl transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="text-[11px] font-mono text-[var(--text-muted)] w-6 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakWord(w.word, accent)}
                    title="点击朗读"
                    className="p-1 rounded-lg hover:bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer shrink-0"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-serif-word font-bold text-base shrink-0">
                    {w.word}
                  </span>
                  {w.phonetic && (
                    <span className="text-xs font-mono text-[var(--text-muted)] hidden md:inline shrink-0">
                      {w.phonetic}
                    </span>
                  )}
                  {w.pos && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${palette.badgeCls}`}
                    >
                      {w.pos}
                    </span>
                  )}
                  <span className="text-sm font-medium text-[var(--text-main)] truncate">
                    {senses.length > 0
                      ? senses.map((s, si) => (
                          <span key={si}>
                            {si > 0 && (
                              <span className="text-[var(--accent)]/60 mx-1.5 font-normal">
                                ｜
                              </span>
                            )}
                            {s}
                          </span>
                        ))
                      : w.meaning_cn}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {w.study_mode === 'spelling' && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                      拼写词
                    </span>
                  )}
                  {getWordStatusBadge(w)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

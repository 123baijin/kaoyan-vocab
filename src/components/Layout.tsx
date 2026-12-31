import {
  BarChart3,
  BookOpen,
  BookmarkPlus,
  Check,
  Cloud,
  CloudOff,
  Flame,
  Layers,
  Loader2,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { SyncState, TabKey } from '../types';
import { QuickAddBar } from './QuickAddBar';

interface LayoutProps {
  activeTab: TabKey;
  onChangeTab: (tab: TabKey) => void;
  dark: boolean;
  onToggleDark: () => void;
  todayMistakes: number;
  extraBottomSpace?: boolean;
  focusMode?: boolean;
  syncState: SyncState;
  onSyncNow: () => void;
  onOpenSyncSettings: () => void;
  onWordAdded: (word: string) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  key: TabKey;
  label: string;
  shortLabel: string;
  icon: typeof BookOpen;
}> = [
  { key: 'study', label: 'FSRS 背单词', shortLabel: '背词', icon: BookOpen },
  { key: 'stories', label: '错词串烧短文', shortLabel: '串烧', icon: Sparkles },
  { key: 'vocab', label: '词库与模式', shortLabel: '词库', icon: Layers },
  { key: 'capture', label: '网页极速抓词', shortLabel: '抓词', icon: BookmarkPlus },
  { key: 'stats', label: '记忆曲线统计', shortLabel: '统计', icon: BarChart3 },
  { key: 'settings', label: 'AI 与云同步设置', shortLabel: '设置', icon: Settings },
];

export function Layout({
  activeTab,
  onChangeTab,
  dark,
  onToggleDark,
  todayMistakes,
  extraBottomSpace = false,
  focusMode = false,
  syncState,
  onSyncNow,
  onOpenSyncSettings,
  onWordAdded,
  onNotify,
  children,
}: LayoutProps) {
  const [mobileQuickAddOpen, setMobileQuickAddOpen] = useState(false);

  if (focusMode) {
    return (
      <div className="min-h-screen flex flex-col">
        <main
          className={`flex-1 px-2.5 sm:px-6 pt-3 sm:pt-8 max-w-5xl w-full mx-auto ${
            extraBottomSpace ? 'pb-40 md:pb-36' : 'pb-24 md:pb-20'
          }`}
        >
          {children}
        </main>
      </div>
    );
  }

  function renderSyncPill() {
    if (!syncState.signedIn) {
      return (
        <button
          type="button"
          onClick={onOpenSyncSettings}
          title="配置 Supabase 免费三端云同步"
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] text-xs font-medium text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--text-main)] shrink-0 cursor-pointer transition-colors"
        >
          <CloudOff className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">本地模式</span>
        </button>
      );
    }

    if (syncState.syncing) {
      return (
        <button
          type="button"
          disabled
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 text-xs font-medium text-[var(--accent)] shrink-0"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span className="hidden sm:inline">同步中...</span>
        </button>
      );
    }

    if (syncState.lastError) {
      return (
        <button
          type="button"
          onClick={onSyncNow}
          title={`上次同步出错：${syncState.lastError}（点击重试）`}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300 shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">重试同步</span>
        </button>
      );
    }

    if (syncState.dirtyCount > 0) {
      return (
        <button
          type="button"
          onClick={onSyncNow}
          title="点击立即打包上传本地待同步改动"
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/45 text-xs font-semibold text-amber-800 dark:text-amber-300 shrink-0 cursor-pointer"
        >
          <Cloud className="w-3.5 h-3.5" />
          <span>待同步 {syncState.dirtyCount}</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={onSyncNow}
        title={
          syncState.lastSyncAt
            ? `已同步 (${new Date(syncState.lastSyncAt).toLocaleTimeString('zh-CN')})，点击立即同步`
            : '点击立即同步'
        }
        className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-emerald-300/70 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/35 text-xs font-medium text-emerald-800 dark:text-emerald-300 shrink-0 cursor-pointer"
      >
        <Check className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">已同步</span>
      </button>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-60 lg:w-64 shrink-0 flex-col border-r border-[var(--border-soft)] bg-[var(--bg-card)] sticky top-0 h-screen">
        <div className="p-5 border-b border-[var(--border-soft)] flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] inline-block" />
              <h1 className="font-bold text-base tracking-tight">红宝研词 · FSRS</h1>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              考研英语离线优先复习系统
            </p>
          </div>
          <button
            onClick={onToggleDark}
            className="p-2 rounded-xl hover:bg-[var(--bg-muted)] text-[var(--text-muted)] cursor-pointer"
            title={dark ? '切换到浅色纸张主题' : '切换到深色护眼主题'}
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => onChangeTab(key)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] accent-dynamic-bg text-white shadow-xs'
                    : 'text-[var(--text-main)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {label}
                </span>
                {key === 'stories' && todayMistakes > 0 && (
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-full font-semibold ${
                      active
                        ? 'bg-white/25 text-white'
                        : 'bg-[var(--accent)]/12 text-[var(--accent)]'
                    }`}
                  >
                    {todayMistakes}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--border-soft)] text-[11px] text-[var(--text-muted)] space-y-1">
          <div className="flex items-center gap-1.5 font-medium text-[var(--text-main)]">
            <Flame className="w-3.5 h-3.5 text-[var(--accent)]" />
            离线 PWA · 本地优先云同步
          </div>
          <p>按 <kbd className="px-1 py-0.5 rounded bg-[var(--bg-muted)]">?</kbd> 查看电脑快捷键</p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header with Quick-Add + Sync Pill */}
        <header className="sticky top-0 z-30 border-b border-[var(--border-soft)] bg-[var(--bg-paper)]/92 backdrop-blur-md px-2.5 sm:px-6 py-1.5 sm:py-2.5">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
            <div className="md:hidden flex items-center gap-1.5 shrink-0">
              <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
              <span className="font-bold text-sm">红宝研词</span>
            </div>
            <div className="hidden md:flex flex-1 min-w-0 justify-start">
              <QuickAddBar onWordAdded={onWordAdded} onNotify={onNotify} />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobileQuickAddOpen((v) => !v)}
                className={`md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                  mobileQuickAddOpen
                    ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                    : 'bg-[var(--bg-muted)] border-[var(--border-soft)] text-[var(--text-main)]'
                }`}
              >
                {mobileQuickAddOpen ? (
                  <X className="w-3.5 h-3.5" />
                ) : (
                  <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
                )}
                <span>录词</span>
              </button>
              {renderSyncPill()}
              <button
                onClick={onToggleDark}
                className="md:hidden p-1.5 rounded-xl bg-[var(--bg-muted)] text-[var(--text-muted)] shrink-0"
                aria-label="切换深浅色主题"
              >
                {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mobileQuickAddOpen && (
            <div className="md:hidden max-w-6xl mx-auto pt-2 pb-0.5">
              <QuickAddBar
                onWordAdded={(word) => {
                  onWordAdded(word);
                  setMobileQuickAddOpen(false);
                }}
                onNotify={onNotify}
              />
            </div>
          )}
        </header>

        <main
          className={`flex-1 px-2.5 sm:px-6 py-2.5 sm:py-6 max-w-6xl w-full mx-auto ${
            extraBottomSpace ? 'pb-52 md:pb-56' : 'pb-28 md:pb-12'
          }`}
        >
          {children}
        </main>
      </div>

      {/* Mobile/Tablet Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border-soft)] bg-[var(--bg-card)]/95 backdrop-blur-md safe-pb px-1 pt-1.5 flex items-center justify-around">
        {NAV_ITEMS.map(({ key, shortLabel, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              onClick={() => onChangeTab(key)}
              className={`flex flex-col items-center gap-0.5 px-1.5 py-1 rounded-xl text-[11px] font-medium relative ${
                active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{shortLabel}</span>
              {key === 'stories' && todayMistakes > 0 && (
                <span className="absolute -top-0.5 right-0.5 w-4 h-4 text-[10px] rounded-full bg-[var(--accent)] text-white flex items-center justify-center">
                  {todayMistakes > 9 ? '9+' : todayMistakes}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

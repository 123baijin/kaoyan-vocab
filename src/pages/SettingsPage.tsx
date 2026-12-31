import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  Loader2,
  LogIn,
  LogOut,
  Palette,
  RefreshCw,
  Save,
  ShieldCheck,
  Sun,
  Upload,
  UserPlus,
  Zap,
} from 'lucide-react';
import { api, pwaBoot } from '../api';
import { ThemeControlsPanel, type ThemeUpdatePatch } from '../components/ThemeModal';
import { getMemfireConfig } from '../local/settingsStore';
import type { SettingsMap, SyncState, UiGradientStyle, UiThemePreset } from '../types';

interface SettingsPageProps {
  themeEnabled: boolean;
  themePreset: UiThemePreset;
  dynamicGradient: boolean;
  gradientStyle: UiGradientStyle;
  wallpaperEnabled: boolean;
  senseDividerBar?: boolean;
  senseColorBubbles?: boolean;
  syncState: SyncState;
  onUpdateThemeSettings: (patch: ThemeUpdatePatch) => void;
  onToggleSenseDividerBar?: () => void;
  onToggleSenseColorBubbles?: () => void;
  onDisableWallpaper: () => void;
  onSettingsChanged: (settings: SettingsMap) => void;
  onOpenWallpapers: () => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const AI_PRESETS = [
  {
    label: 'DeepSeek (推荐)',
    provider: 'openai_compatible',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    label: 'OpenAI',
    provider: 'openai_compatible',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  {
    label: '硅基流动 (Qwen/DeepSeek)',
    provider: 'openai_compatible',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-7B-Instruct',
  },
  {
    label: 'Google Gemini',
    provider: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-2.0-flash',
  },
];

export function SettingsPage({
  themeEnabled,
  themePreset,
  dynamicGradient,
  gradientStyle,
  wallpaperEnabled,
  senseDividerBar,
  senseColorBubbles,
  syncState,
  onUpdateThemeSettings,
  onToggleSenseDividerBar,
  onToggleSenseColorBubbles,
  onDisableWallpaper,
  onSettingsChanged,
  onOpenWallpapers,
  onNotify,
}: SettingsPageProps) {
  const [form, setForm] = useState<SettingsMap | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  // MemFire Cloud state (stored ONLY in localStorage of this device)
  const initialMf = getMemfireConfig();
  const [mfUrl, setMfUrl] = useState(initialMf.url);
  const [mfAnonKey, setMfAnonKey] = useState(initialMf.anonKey);
  const [mfEmail, setMfEmail] = useState('');
  const [mfPassword, setMfPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [importingBackup, setImportingBackup] = useState(false);
  const backupFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => setForm(res.settings))
      .catch((err) => onNotify(err instanceof Error ? err.message : '加载设置失败', 'err'));
  }, [onNotify]);

  if (!form) {
    return (
      <div className="paper-card rounded-3xl p-8 text-center text-sm text-[var(--text-muted)]">
        正在加载配置...
      </div>
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const formPatch: Partial<SettingsMap> = {
        daily_new_limit: form.daily_new_limit,
        daily_review_limit: form.daily_review_limit,
        request_retention: form.request_retention,
        audio_accent: form.audio_accent,
        ai_provider: form.ai_provider,
        ai_base_url: form.ai_base_url,
        ai_api_key: form.ai_api_key,
        ai_model: form.ai_model,
      };
      const res = await api.saveSettings(formPatch);
      setForm(res.settings);
      onSettingsChanged(res.settings);
      onNotify('设置已保存到本机（API Key 绝不上传云端）');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存失败', 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestAI() {
    if (!form) return;
    setTesting(true);
    try {
      await api.saveSettings({
        ai_provider: form.ai_provider,
        ai_base_url: form.ai_base_url,
        ai_api_key: form.ai_api_key,
        ai_model: form.ai_model,
      });
      const res = await api.testAI();
      if (res.ok) {
        onNotify(`AI 接口连通正常：${res.reply}`);
      } else {
        onNotify(res.error || '连接失败', 'err');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '测试失败', 'err');
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveMemfireConfig() {
    try {
      await pwaBoot.configureMemfire(mfUrl, mfAnonKey);
      onNotify('Supabase 云同步连接参数已保存');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存失败', 'err');
    }
  }

  async function handleAuth(mode: 'signin' | 'signup') {
    if (!mfEmail.trim() || !mfPassword) {
      onNotify('请输入邮箱与密码', 'err');
      return;
    }
    setAuthBusy(true);
    try {
      await pwaBoot.configureMemfire(mfUrl, mfAnonKey);
      if (mode === 'signup') {
        const res = await pwaBoot.signUpMemfire(mfEmail, mfPassword);
        if (res.needsEmailConfirm) {
          onNotify('注册成功！请去邮箱确认或直接登录，并开始同步');
        } else {
          onNotify('注册并登录成功！正在首次云端同步...');
          await pwaBoot.syncNow('manual').catch(() => {});
        }
      } else {
        await pwaBoot.signInMemfire(mfEmail, mfPassword);
        onNotify('登录成功！正在拉取并合并云端学习进度...');
        const syncRes = await pwaBoot.syncNow('manual');
        onNotify(`登录并同步完成：上传 ${syncRes.pushed} 条，拉取 ${syncRes.pulled} 条`);
      }
      setMfPassword('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '认证失败', 'err');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSyncClick() {
    setSyncBusy(true);
    try {
      const res = await pwaBoot.syncNow('manual');
      onNotify(`同步完成：上传 ${res.pushed} 条，合并 ${res.pulled} 条更新`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '同步失败', 'err');
    } finally {
      setSyncBusy(false);
    }
  }

  async function handleSignOut() {
    await pwaBoot.signOutMemfire();
    onNotify('已退出当前设备的云同步账号（本地词库与进度仍保留）');
  }

  function handleCopyShareSnippet() {
    const bundle = JSON.stringify({
      url: mfUrl.trim(),
      anonKey: mfAnonKey.trim(),
      email: syncState.email || mfEmail.trim(),
    });
    navigator.clipboard.writeText(bundle);
    onNotify('已复制 Supabase 配置包，去手机/平板粘贴一次即可！');
  }

  async function handlePasteShareSnippet() {
    try {
      const txt = await navigator.clipboard.readText();
      const parsed = JSON.parse(txt) as { url?: string; anonKey?: string; email?: string };
      if (!parsed.url || !parsed.anonKey) throw new Error('无效格式');
      setMfUrl(parsed.url);
      setMfAnonKey(parsed.anonKey);
      if (parsed.email) setMfEmail(parsed.email);
      await pwaBoot.configureMemfire(parsed.url, parsed.anonKey);
      onNotify('已自动填入 Supabase 配置，请输入密码登录同步');
    } catch {
      onNotify('剪贴板中未检测到有效的 Supabase 配置包', 'err');
    }
  }

  async function handleExportBackup() {
    try {
      const jsonStr = await pwaBoot.exportBackupJson();
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const d = new Date();
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      a.href = url;
      a.download = `kaoyan-vocab-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify('已导出个人学习进度 JSON 备份（不含 API Key）');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '导出失败', 'err');
    }
  }

  async function handleImportBackupFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingBackup(true);
    try {
      const raw = await file.text();
      const summary = await pwaBoot.importBackupJson(raw);
      const sRes = await api.getSettings();
      setForm(sRes.settings);
      onSettingsChanged(sRes.settings);
      onNotify(
        `导入恢复完成：${summary.restoredCards} 个已学词卡、${summary.restoredLogs} 条复习记录、${summary.restoredWords} 条词库更新、${summary.restoredStories} 篇短文、${summary.restoredGolden} 条金句`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '导入 JSON 备份失败，请确认文件格式', 'err');
    } finally {
      setImportingBackup(false);
      e.target.value = '';
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      {/* Morandi PLA Matte Themes & Dynamic Gradients */}
      <div className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--accent)]" />
              莫兰迪 / PLA Matte 配色与动态流光主题
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              独立开关、实时切换，随时在莫兰迪粉彩与谷歌极光动态背景之间自由搭配
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenWallpapers}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-medium cursor-pointer"
          >
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            励志风景壁纸
          </button>
        </div>

        <ThemeControlsPanel
          themeEnabled={themeEnabled}
          themePreset={themePreset}
          dynamicGradient={dynamicGradient}
          gradientStyle={gradientStyle}
          wallpaperEnabled={wallpaperEnabled}
          senseDividerBar={senseDividerBar}
          senseColorBubbles={senseColorBubbles}
          onUpdateTheme={onUpdateThemeSettings}
          onToggleSenseDividerBar={onToggleSenseDividerBar}
          onToggleSenseColorBubbles={onToggleSenseColorBubbles}
          onDisableWallpaper={onDisableWallpaper}
        />
      </div>

      {/* MemFire Cloud Sync Card */}
      <div className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[var(--accent)]" />
              Supabase 云同步（$0 免费三端同步 · 本地优先批量上传）
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              平时刷词 0 延迟纯写本机 IndexedDB；攒够 10 条变动、切后台/锁屏或点击「立即同步」时自动与手机、平板双向合并。
            </p>
          </div>
          {mfUrl && mfAnonKey && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyShareSnippet}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-xs font-medium cursor-pointer hover:border-[var(--accent)]"
              >
                <Copy className="w-3.5 h-3.5" />
                复制配置给手机/平板
              </button>
            </div>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1 sm:col-span-2">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Supabase Project URL</span>
              <button
                type="button"
                onClick={handlePasteShareSnippet}
                className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                从剪贴板一键填入
              </button>
            </div>
            <input
              type="text"
              value={mfUrl}
              onChange={(e) => setMfUrl(e.target.value)}
              placeholder="https://xxxx.supabase.co"
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm font-mono"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[var(--text-muted)]">Publishable Key（sb_publishable_...）或 Anon Key（配合 RLS，仅本人账号能读写数据）</span>
            <input
              type="password"
              value={mfAnonKey}
              onChange={(e) => setMfAnonKey(e.target.value)}
              placeholder="sb_publishable_..."
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm font-mono"
            />
          </label>
        </div>

        {syncState.signedIn ? (
          <div className="muted-surface rounded-2xl p-4 text-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold">
                  <Check className="w-3 h-3" />
                  已连接：{syncState.email}
                </span>
                <span className="text-[var(--text-muted)]">
                  待上传队列：<strong className="text-[var(--text-main)]">{syncState.dirtyCount}</strong> 条
                </span>
              </div>
              {syncState.lastSyncAt && (
                <span className="text-[var(--text-muted)]">
                  上次同步：{new Date(syncState.lastSyncAt).toLocaleString('zh-CN', { hour12: false })}
                </span>
              )}
            </div>
            {syncState.lastError && (
              <div className="text-rose-600 dark:text-rose-400">
                同步异常：{syncState.lastError}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSyncClick}
                disabled={syncBusy || syncState.syncing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {syncBusy || syncState.syncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                立即双向同步
              </button>
              <button
                type="button"
                onClick={handleSaveMemfireConfig}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] hover:border-[var(--accent)] cursor-pointer"
              >
                更新连接参数
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-muted)] hover:text-rose-600 cursor-pointer ml-auto"
              >
                <LogOut className="w-3.5 h-3.5" />
                退出账号
              </button>
            </div>
          </div>
        ) : (
          <div className="muted-surface rounded-2xl p-4 space-y-3 text-xs">
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--text-muted)]">同步账号邮箱</span>
                <input
                  type="email"
                  value={mfEmail}
                  onChange={(e) => setMfEmail(e.target.value)}
                  placeholder="your-name@example.com"
                  className="w-full p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-muted)]">同步账号密码（至少 6 位）</span>
                <input
                  type="password"
                  value={mfPassword}
                  onChange={(e) => setMfPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-sm"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleAuth('signin')}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {authBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
                登录并同步
              </button>
              <button
                type="button"
                onClick={() => handleAuth('signup')}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] hover:border-[var(--accent)] font-medium cursor-pointer disabled:opacity-50"
              >
                <UserPlus className="w-3.5 h-3.5" />
                首次注册账号
              </button>
              <button
                type="button"
                onClick={handleSaveMemfireConfig}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-muted)] cursor-pointer"
              >
                仅保存 URL/Key
              </button>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              提示：Supabase 免费版若连续 7 天无任何同步请求会自动休眠，在控制台点一下 Restore 即可唤醒恢复，数据完整保留。
            </p>
          </div>
        )}
      </div>

      {/* FSRS Config */}
      <div className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold">FSRS 记忆调度与发音设置</h2>
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--text-muted)]">每日新词上限</span>
            <input
              type="number"
              min={1}
              max={300}
              value={form.daily_new_limit}
              onChange={(e) => setForm({ ...form, daily_new_limit: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-muted)]">每日复习上限</span>
            <input
              type="number"
              min={10}
              max={1000}
              value={form.daily_review_limit}
              onChange={(e) => setForm({ ...form, daily_review_limit: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-muted)]">
              目标记忆保留率 ({Math.round(Number(form.request_retention || 0.9) * 100)}%)
            </span>
            <input
              type="range"
              min={0.8}
              max={0.95}
              step={0.01}
              value={form.request_retention}
              onChange={(e) => setForm({ ...form, request_retention: e.target.value })}
              className="w-full accent-[var(--accent)]"
            />
            <span className="block text-[11px] text-[var(--text-muted)]">
              推荐 0.90；调高会缩短复习间隔，调低可减少刷词量
            </span>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-muted)]">单词朗读口音</span>
            <select
              value={form.audio_accent}
              onChange={(e) => setForm({ ...form, audio_accent: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm"
            >
              <option value="us">美式发音 (US)</option>
              <option value="uk">英式发音 (UK)</option>
            </select>
          </label>
        </div>
      </div>

      {/* AI Provider Config (BYOK Local-Only Security) */}
      <div className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              AI 模型配置（BYOK 本机直连模式，Key 绝不出本机）
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              支持浏览器直连 DeepSeek / Gemini / 硅基流动 / OpenAI；未填 Key 也可随时使用「免 Key 复制提示词」模式。
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-300/70 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
          <strong>安全保证：</strong>你填入的 DeepSeek API Key 仅存储在<strong>当前设备浏览器的 localStorage</strong> 中，绝不会上传到 Supabase 云端，也绝不会包含在导出备份文件或 GitHub 公开仓库中。换用手机或平板时单独粘贴一次即可。
        </div>

        <div className="flex flex-wrap gap-1.5">
          {AI_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  ai_provider: p.provider,
                  ai_base_url: p.baseUrl,
                  ai_model: p.model,
                })
              }
              className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-xs hover:border-[var(--accent)] cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--text-muted)]">接口协议</span>
            <select
              value={form.ai_provider}
              onChange={(e) => setForm({ ...form, ai_provider: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm"
            >
              <option value="openai_compatible">OpenAI 兼容 (/chat/completions)</option>
              <option value="gemini">Google Gemini API</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-muted)]">模型名称</span>
            <input
              type="text"
              value={form.ai_model}
              onChange={(e) => setForm({ ...form, ai_model: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm font-mono"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[var(--text-muted)]">API Base URL</span>
            <input
              type="text"
              value={form.ai_base_url}
              onChange={(e) => setForm({ ...form, ai_base_url: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm font-mono"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[var(--text-muted)]">DeepSeek / AI API Key（仅存本机 localStorage）</span>
            <input
              type="password"
              value={form.ai_api_key}
              onChange={(e) => setForm({ ...form, ai_api_key: e.target.value })}
              placeholder="sk-..."
              className="w-full p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm font-mono"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={handleTestAI}
            disabled={testing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5 text-[var(--accent)]" />}
            测试连通性
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            保存设置
          </button>
        </div>
      </div>

      {/* JSON Backup & One-Click Restore */}
      <div className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">一键导出 / 导入 JSON 备份（本地保险兜底）</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              支持导出全部 FSRS 记忆卡片、复习记录、生词、AI 助记缓存、错词短文与写作金句；也可直接导入原桌面端生成的 <code>pwa-migration-backup.json</code> 一键迁移！
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenWallpapers}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-medium cursor-pointer"
          >
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            励志背景图设置
          </button>
        </div>

        <div className="muted-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[var(--text-muted)]">
            建议每隔一两周顺手导出一份本地 JSON 留底，数据 100% 掌握在自己手里。
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--text-main)] text-[var(--bg-paper)] text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              一键导出 JSON 备份
            </button>
            <input
              ref={backupFileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportBackupFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => backupFileRef.current?.click()}
              disabled={importingBackup}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] hover:border-[var(--accent)] text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {importingBackup ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-[var(--accent)]" />
              )}
              一键导入 JSON 恢复
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

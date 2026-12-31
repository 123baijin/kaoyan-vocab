import { useRef, useState } from 'react';
import { Check, ImagePlus, RefreshCw, Sparkles, Sun, Trash2, Upload, X } from 'lucide-react';
import { api } from '../api';
import type { WallpaperItem } from '../types';

interface WallpaperModalProps {
  open: boolean;
  onClose: () => void;
  wallpapers: WallpaperItem[];
  bgMode: 'off' | 'fixed' | 'rotate';
  bgSelected: string;
  bgRotateEvery: number;
  bgOpacity: number;
  bgQuoteStyle: 'poster' | 'pill' | 'off';
  onUpdateSettings: (patch: {
    bg_mode?: 'off' | 'fixed' | 'rotate';
    bg_selected?: string;
    bg_rotate_every?: string;
    bg_opacity?: string;
    bg_quote_style?: 'poster' | 'pill' | 'off';
  }) => void;
  onNextWallpaper: () => void;
  onWallpapersReload: () => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

export function WallpaperModal({
  open,
  onClose,
  wallpapers,
  bgMode,
  bgSelected,
  bgRotateEvery,
  bgOpacity,
  bgQuoteStyle,
  onUpdateSettings,
  onNextWallpaper,
  onWallpapersReload,
  onNotify,
}: WallpaperModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [filterTab, setFilterTab] = useState<'all' | 'poster' | 'custom'>('all');

  if (!open) return null;

  const filteredWallpapers = wallpapers.filter((w) => {
    if (filterTab === 'poster') return w.featuredPoster;
    if (filterTab === 'custom') return !w.builtin;
    return true;
  });

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      onNotify('图片大小不能超过 8 MB', 'err');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('读取图片失败'));
        reader.readAsDataURL(file);
      });
      const res = await api.uploadWallpaper({
        filename: file.name,
        dataUrl,
        title: file.name.replace(/\.[^.]+$/, ''),
      });
      onWallpapersReload();
      onUpdateSettings({
        bg_mode: bgMode === 'off' ? 'fixed' : bgMode,
        bg_selected: res.item.id,
      });
      onNotify('自定义背景图已保存到本设备离线图库');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '上传失败', 'err');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleDeleteCustom(w: WallpaperItem) {
    if (!w.filename) return;
    try {
      await api.deleteWallpaper(w.filename);
      onWallpapersReload();
      if (bgSelected === w.id && wallpapers[0]) {
        onUpdateSettings({ bg_selected: wallpapers[0].id });
      }
      onNotify('已删除自定义背景图');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '删除失败', 'err');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="paper-card rounded-3xl max-w-3xl w-full p-5 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2">
              <Sun className="w-5 h-5 text-amber-500" />
              阳光励志背景图库（已内置 {wallpapers.filter((w) => w.builtin).length} 张实景高清图）
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              支持自选固定、每背 N 词柔和轮播，并可叠加考研励志文案海报
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { key: 'off', label: '关闭背景图', desc: '纯净护眼纸张模式' },
            { key: 'fixed', label: '自选固定一张', desc: '挑选最喜欢的一张常驻' },
            { key: 'rotate', label: '跳动自动切换', desc: `每背 ${bgRotateEvery} 词自动换图` },
          ].map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() =>
                onUpdateSettings({ bg_mode: m.key as 'off' | 'fixed' | 'rotate' })
              }
              className={`text-left p-3 rounded-2xl border transition-colors cursor-pointer ${
                bgMode === m.key
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                  : 'border-[var(--border-soft)] bg-[var(--bg-muted)]/60'
              }`}
            >
              <div className="text-xs sm:text-sm font-bold">{m.label}</div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{m.desc}</div>
            </button>
          ))}
        </div>

        {/* Controls */}
        {bgMode !== 'off' && (
          <div className="muted-surface rounded-2xl p-4 space-y-3 text-xs">
            {bgMode === 'rotate' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">自动切换频率：</span>
                <div className="flex items-center gap-1.5">
                  {[3, 5, 10, 20].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onUpdateSettings({ bg_rotate_every: String(n) })}
                      className={`px-2.5 py-1 rounded-xl cursor-pointer ${
                        bgRotateEvery === n
                          ? 'bg-[var(--accent)] text-white font-semibold'
                          : 'bg-[var(--bg-card)] border border-[var(--border-soft)]'
                      }`}
                    >
                      每 {n} 词
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={onNextWallpaper}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)] hover:border-[var(--accent)] cursor-pointer ml-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    立即换一张
                  </button>
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3 items-center">
              <label className="space-y-1">
                <span className="text-[var(--text-muted)]">
                  卡片磨砂不透明度 ({Math.round(bgOpacity * 100)}%)
                </span>
                <input
                  type="range"
                  min={0.68}
                  max={0.96}
                  step={0.02}
                  value={bgOpacity}
                  onChange={(e) => onUpdateSettings({ bg_opacity: e.target.value })}
                  className="w-full accent-[var(--accent)]"
                />
              </label>

              <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                <span className="text-[var(--text-muted)] mr-1">励志文案：</span>
                {[
                  { key: 'poster', label: '大字海报' },
                  { key: 'pill', label: '小寄语' },
                  { key: 'off', label: '纯风景' },
                ].map((q) => (
                  <button
                    key={q.key}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ bg_quote_style: q.key as 'poster' | 'pill' | 'off' })
                    }
                    className={`px-2.5 py-1 rounded-xl cursor-pointer ${
                      bgQuoteStyle === q.key
                        ? 'bg-[var(--accent)] text-white font-semibold'
                        : 'bg-[var(--bg-card)] border border-[var(--border-soft)]'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Filter & Upload Row */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs">
              {[
                { key: 'all', label: `全部图库 (${wallpapers.length})` },
                { key: 'poster', label: '精选励志海报' },
                { key: 'custom', label: '我的上传' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFilterTab(t.key as 'all' | 'poster' | 'custom')}
                  className={`px-3 py-1 rounded-xl cursor-pointer ${
                    filterTab === t.key
                      ? 'bg-[var(--text-main)] text-[var(--bg-paper)] font-semibold'
                      : 'bg-[var(--bg-muted)] text-[var(--text-muted)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
            >
              {uploading ? (
                <Upload className="w-3.5 h-3.5 animate-pulse" />
              ) : (
                <ImagePlus className="w-3.5 h-3.5 text-[var(--accent)]" />
              )}
              上传自己的壁纸
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filteredWallpapers.map((w) => {
              const active = bgSelected === w.id;
              return (
                <div
                  key={w.id}
                  onClick={() =>
                    onUpdateSettings({
                      bg_mode: bgMode === 'off' ? 'fixed' : bgMode,
                      bg_selected: w.id,
                    })
                  }
                  className={`group relative rounded-2xl overflow-hidden border-2 cursor-pointer transition-all ${
                    active
                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
                      : 'border-[var(--border-soft)] hover:border-[var(--accent)]/60'
                  }`}
                >
                  <div className="relative aspect-video overflow-hidden">
                    <img
                      src={w.url}
                      alt={w.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/75 via-black/35 to-transparent text-white">
                      <div className="text-[10px] leading-tight line-clamp-2 opacity-95">
                        “{w.quote}”
                      </div>
                    </div>
                    {w.featuredPoster && (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-amber-500/90 text-white text-[10px] font-semibold flex items-center gap-0.5">
                        <Sparkles className="w-2.5 h-2.5" />
                        海报
                      </span>
                    )}
                  </div>
                  <div className="px-2.5 py-1.5 bg-[var(--bg-card)] flex items-center justify-between gap-1 text-xs">
                    <span className="font-medium truncate">{w.title}</span>
                    {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                  </div>
                  {!w.builtin && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteCustom(w);
                      }}
                      title="删除自定义壁纸"
                      className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-black/55 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
            {filteredWallpapers.length === 0 && (
              <div className="col-span-full py-8 text-center text-xs text-[var(--text-muted)]">
                暂无图片，可点击右上角「上传自己的壁纸」添加。
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

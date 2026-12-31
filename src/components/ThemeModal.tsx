import { Check, Palette, Sparkles, Sun, X } from 'lucide-react';
import type { UiGradientStyle, UiThemePreset } from '../types';
import { GRADIENT_STYLES, THEME_PRESETS } from '../utils/themes';

export interface ThemeUpdatePatch {
  ui_theme_enabled?: boolean;
  ui_theme_preset?: UiThemePreset;
  ui_dynamic_gradient?: boolean;
  ui_gradient_style?: UiGradientStyle;
}

interface ThemeControlsPanelProps {
  themeEnabled: boolean;
  themePreset: UiThemePreset;
  dynamicGradient: boolean;
  gradientStyle: UiGradientStyle;
  wallpaperEnabled: boolean;
  senseDividerBar?: boolean;
  senseColorBubbles?: boolean;
  onUpdateTheme: (patch: ThemeUpdatePatch) => void;
  onToggleSenseDividerBar?: () => void;
  onToggleSenseColorBubbles?: () => void;
  onDisableWallpaper?: () => void;
}

function SwitchRow({
  title,
  desc,
  checked,
  onToggle,
  icon,
}: {
  title: string;
  desc: string;
  checked: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 muted-surface rounded-2xl px-4 py-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="mt-0.5 text-[var(--accent)] shrink-0">{icon}</div>
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-semibold">{title}</div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">{desc}</div>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
          checked ? 'bg-[var(--accent)]' : 'bg-[var(--border-soft)]'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export function ThemeControlsPanel({
  themeEnabled,
  themePreset,
  dynamicGradient,
  gradientStyle,
  wallpaperEnabled,
  senseDividerBar = true,
  senseColorBubbles = true,
  onUpdateTheme,
  onToggleSenseDividerBar,
  onToggleSenseColorBubbles,
  onDisableWallpaper,
}: ThemeControlsPanelProps) {
  return (
    <div className="space-y-4">
      <SwitchRow
        icon={<Palette className="w-4 h-4" />}
        title="莫兰迪 / PLA Matte 柔和配色"
        desc="告别单调暗红，采用冰蓝、樱花粉、丁香紫、浅灰绿、沙漠棕、象牙白与谷歌极光等低饱和护眼粉彩；关闭则恢复原版红宝书配色"
        checked={themeEnabled}
        onToggle={() => onUpdateTheme({ ui_theme_enabled: !themeEnabled })}
      />

      {/* Preset Palette Grid */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="font-medium">选择主题色系（即时预览与保存）</span>
          {!themeEnabled && (
            <span className="text-[11px] text-[var(--accent)]">
              当前已关柔和配色，点任意色卡可立即开启
            </span>
          )}
        </div>
        <div
          className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 transition-opacity ${
            themeEnabled ? 'opacity-100' : 'opacity-70'
          }`}
        >
          {THEME_PRESETS.map((p) => {
            const selected = (themeEnabled ? themePreset : 'classic_red') === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onUpdateTheme({
                    ui_theme_enabled: p.id === 'classic_red' ? false : true,
                    ui_theme_preset: p.id,
                  })
                }
                className={`text-left p-2.5 rounded-2xl border transition-all cursor-pointer space-y-1.5 ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent)]/10 ring-1 ring-[var(--accent)]/30'
                    : 'border-[var(--border-soft)] bg-[var(--bg-card)] hover:border-[var(--accent)]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center -space-x-1">
                    {p.swatches.map((hex, i) => (
                      <span
                        key={i}
                        className="w-4 h-4 rounded-full border border-white/80 dark:border-black/30 shadow-xs"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  {selected && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                </div>
                <div>
                  <div className="text-xs font-bold leading-tight truncate">{p.name}</div>
                  <div className="text-[10px] text-[var(--text-muted)] leading-tight mt-0.5 truncate">
                    {p.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic Gradient Switch */}
      <SwitchRow
        icon={<Sparkles className="w-4 h-4" />}
        title="谷歌极光动态流光渐变"
        desc="开启后页面底层飘动温和的 Google / Gemini 柔光极光，卡片呈磨砂半透明质感，主按钮与进度条带柔和流光"
        checked={dynamicGradient}
        onToggle={() => onUpdateTheme({ ui_dynamic_gradient: !dynamicGradient })}
      />

      {dynamicGradient && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {GRADIENT_STYLES.map((g) => {
              const active = gradientStyle === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onUpdateTheme({ ui_gradient_style: g.id })}
                  className={`text-left p-2.5 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)]/8'
                      : 'border-[var(--border-soft)] bg-[var(--bg-card)] hover:border-[var(--accent)]/50'
                  }`}
                >
                  <div
                    className="h-6 rounded-xl border border-black/5 dark:border-white/10"
                    style={{ backgroundImage: g.preview }}
                  />
                  <div>
                    <div className="text-xs font-bold">{g.name}</div>
                    <div className="text-[10px] text-[var(--text-muted)] leading-snug mt-0.5">
                      {g.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {wallpaperEnabled && (
            <div className="rounded-2xl px-3.5 py-2.5 bg-amber-50/80 dark:bg-amber-950/35 border border-amber-300/60 dark:border-amber-800/60 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="text-amber-900 dark:text-amber-200">
                当前开启了「励志风景背景图」，背景画面由照片覆盖（按钮和进度条仍有流光效果）。
              </span>
              {onDisableWallpaper && (
                <button
                  type="button"
                  onClick={onDisableWallpaper}
                  className="px-2.5 py-1 rounded-xl bg-amber-600 text-white font-medium hover:bg-amber-700 cursor-pointer shrink-0"
                >
                  切到纯动态流光背景
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {(onToggleSenseDividerBar || onToggleSenseColorBubbles) && (
        <div className="pt-2 border-t border-[var(--border-soft)] space-y-2.5">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            词义排版样式（可自由叠加或单选）
          </div>
          {onToggleSenseDividerBar && (
            <SwitchRow
              icon={<span aria-hidden="true" className="inline-block w-[3px] h-4 rounded-full bg-[var(--accent)]" />}
              title="方案 1 · 醒目竖杠分隔"
              desc="在多条释义之间插入与词性呼应的彩色加粗竖杠，折行自动隐藏行首，不会出现行尾多余竖杠"
              checked={senseDividerBar}
              onToggle={onToggleSenseDividerBar}
            />
          )}
          {onToggleSenseColorBubbles && (
            <SwitchRow
              icon={
                <span aria-hidden="true" className="inline-flex items-center -space-x-1">
                  <span className="w-3 h-3 rounded-full bg-[#9ec8eb] border border-white/80" />
                  <span className="w-3 h-3 rounded-full bg-[#f2bfd0] border border-white/80" />
                  <span className="w-3 h-3 rounded-full bg-[#a6d3bc] border border-white/80" />
                </span>
              }
              title="方案 2 · 莫兰迪彩泡分色"
              desc="为每条释义气泡分配冰蓝、樱花粉、浅灰绿、丁香紫等柔和粉彩，多个意思一眼区分"
              checked={senseColorBubbles}
              onToggle={onToggleSenseColorBubbles}
            />
          )}
        </div>
      )}
    </div>
  );
}

interface ThemeModalProps extends ThemeControlsPanelProps {
  open: boolean;
  onClose: () => void;
  onOpenWallpapers?: () => void;
}

export function ThemeModal({
  open,
  onClose,
  onOpenWallpapers,
  ...panelProps
}: ThemeModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="paper-card rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2">
              <Palette className="w-5 h-5 text-[var(--accent)]" />
              莫兰迪哑光配色 & 极光动态渐变
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              随时开关与切换 PLA Matte 粉彩色系或 Google 柔和动态流光，自动记忆生效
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

        <ThemeControlsPanel {...panelProps} />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-soft)]">
          {onOpenWallpapers ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWallpapers();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
            >
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              去管理励志风景壁纸
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
}

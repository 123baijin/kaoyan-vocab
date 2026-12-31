import { Keyboard, Smartphone, X } from 'lucide-react';

interface ShortcutHelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutHelpModal({ open, onClose }: ShortcutHelpModalProps) {
  if (!open) return null;

  const keys = [
    ['Space', '标准模式翻面/认读 ｜ 极速过词模式直接下一词'],
    ['→ / S', '极速过词模式：下一词 (→) · 早就熟了跳过 (S)'],
    ['1 / 2 / 3 / 4', '评分：1 忘了 · 2 模糊 · 3 认识 · 4 简单'],
    ['R', '朗读当前单词（支持美音/英音）'],
    ['G', '展开 / 生成并缓存 AI 助记'],
    ['M', '切换当前单词为 认读词 ↔ 拼写词'],
    ['Z', '撤销上一条复习评分 / 混脸熟记录'],
    ['F', '开启 / 退出专注模式（隐藏周边栏框，防跳动）'],
    ['/', '聚焦顶部极速生词录入栏'],
    ['?', '打开 / 关闭本快捷键指南'],
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="paper-card rounded-2xl max-w-lg w-full p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Keyboard className="w-5 h-5 text-[var(--accent)]" />
            双端极速交互指南
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            电脑端全键盘快捷键（手不离键盘）
          </div>
          <div className="divide-y divide-[var(--border-soft)] rounded-xl border border-[var(--border-soft)] overflow-hidden">
            {keys.map(([k, desc]) => (
              <div key={k} className="flex items-center justify-between px-3.5 py-2 text-sm">
                <kbd className="px-2 py-0.5 text-xs font-mono font-semibold rounded bg-[var(--bg-muted)] border border-[var(--border-soft)]">
                  {k}
                </kbd>
                <span className="text-[var(--text-muted)] text-right">{desc}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5" />
            手机 / 平板端单手手势
          </div>
          <div className="muted-surface rounded-xl p-3.5 text-xs leading-relaxed space-y-1 text-[var(--text-muted)]">
            <p>• <strong>轻点卡片</strong>：翻看释义、例句与助记</p>
            <p>• <strong>左滑</strong>：标为「忘了 (Again)」 · <strong>右滑</strong>：标为「认识 (Good)」</p>
            <p>• <strong>上滑</strong>：标为「简单 (Easy)」 · <strong>底部大热区</strong>：单手拇指一键评分</p>
          </div>
        </div>
      </div>
    </div>
  );
}

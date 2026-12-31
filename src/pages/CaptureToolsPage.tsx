import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Chrome,
  Copy,
  Loader2,
  Send,
  Sparkles,
} from 'lucide-react';
import { api } from '../api';
import type { WordItem } from '../types';

interface CaptureToolsPageProps {
  onWordAdded: (word: string) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

export function CaptureToolsPage({ onWordAdded, onNotify }: CaptureToolsPageProps) {
  const [recent, setRecent] = useState<WordItem[]>([]);
  const [testWord, setTestWord] = useState('');
  const [testSentence, setTestSentence] = useState('');
  const [sending, setSending] = useState(false);
  const bookmarkLinkRef = useRef<HTMLAnchorElement>(null);

  const pwaBaseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}`
      : 'https://your-name.github.io/kaoyan-vocab/';

  const bookmarkletCode = `javascript:(()=>{const sel=window.getSelection();const raw=(sel?sel.toString():'').trim();const word=raw.replace(/[^a-zA-Z\\-']/g,'')||prompt('输入要加入考研生词本的单词：');if(!word)return;let sent='';if(sel&&sel.anchorNode&&sel.anchorNode.textContent){const txt=sel.anchorNode.textContent.replace(/\\s+/g,' ').trim();const m=txt.match(new RegExp('[^.!?\\\\n]*\\\\b'+word.replace(/[.*+?^\${}()|[\\]\\\\]/g,'\\\\$&')+'\\\\b[^.!?\\\\n]*[.!?]?','i'));sent=m?m[0].trim():txt.slice(0,220);}const target='${pwaBaseUrl}?quickadd='+encodeURIComponent(word)+'&sentence='+encodeURIComponent(sent)+'&title='+encodeURIComponent(document.title);window.open(target,'kaoyan_vocab_pwa_capture');})();`;

  useEffect(() => {
    if (bookmarkLinkRef.current) {
      bookmarkLinkRef.current.setAttribute('href', bookmarkletCode);
    }
  }, [bookmarkletCode]);

  function loadRecent() {
    api
      .getRecentQuickAdd()
      .then((res) => setRecent(res.items))
      .catch(() => {});
  }

  useEffect(() => {
    loadRecent();
  }, []);

  async function handleTestSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!testWord.trim() || sending) return;
    setSending(true);
    try {
      const res = await api.quickAdd({
        word: testWord.trim(),
        sentence: testSentence.trim() || undefined,
        sourceTitle: '抓词实验室测试',
      });
      setTestWord('');
      setTestSentence('');
      loadRecent();
      onWordAdded(res.word.word);
      onNotify(`已抓取「${res.word.word}」：${res.word.meaning_cn}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '抓取失败', 'err');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-5">
        {/* Bookmarklet Card */}
        <div className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-base">
            <BookmarkPlus className="w-5 h-5 text-[var(--accent)]" />
            方案 A：HTTPS 极简书签脚本 (Bookmarklet)
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            零安装！把下方按钮直接<strong>拖到浏览器书签栏</strong>。看英文网页或文献时选中单词点一下书签，会自动唤醒本 PWA 页面抓词+抓句入队并同步到手机/平板（纯 HTTPS 调用，无本地后端跨域拦截）。
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              ref={bookmarkLinkRef}
              onClick={(e) => {
                e.preventDefault();
                onNotify('请把这个按钮直接拖拽到浏览器顶部书签栏使用！');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold shadow-sm cursor-grab active:cursor-grabbing"
            >
              <Sparkles className="w-4 h-4" />
              + 考研抓词入队
            </a>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(bookmarkletCode);
                onNotify('书签脚本代码已复制，可手动新建书签并粘贴为网址');
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--bg-muted)] text-xs font-medium cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              复制脚本代码
            </button>
          </div>

          <div className="muted-surface rounded-2xl p-3 text-[11px] text-[var(--text-muted)] leading-relaxed">
            提示：部署到 GitHub Pages 后，请记得在正式网址下重新拖拽或复制一次书签，书签就会自动指向你的永久 HTTPS 网址。
          </div>
        </div>

        {/* Browser Extension Card */}
        <div className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-base">
            <Chrome className="w-5 h-5 text-[var(--accent)]" />
            方案 B：Chrome / Edge 浏览器插件（支持 Alt+S）
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            项目内置零密钥 Manifest V3 扩展，支持<strong>右键菜单「加入考研生词本」</strong>与快捷键 <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-muted)]">Alt+S</kbd> 一键抓取选中单词及所在句到当前 PWA 站点。
          </p>
          <ol className="text-xs space-y-1.5 text-[var(--text-main)] list-decimal list-inside muted-surface rounded-2xl p-3.5">
            <li>
              打开 Chrome / Edge 扩展管理页：<code>chrome://extensions</code> 或 <code>edge://extensions</code>
            </li>
            <li>打开右上角「开发者模式」开关，点击「加载已解压的扩展程序」</li>
            <li>
              选择仓库下的 <code>browser-extension</code> 文件夹，并在扩展弹窗填入你的网站地址：<br />
              <code className="text-[var(--accent)] font-mono break-all">{pwaBaseUrl}</code>
            </li>
          </ol>
        </div>
      </div>

      {/* Live Quick-Add Tester */}
      <div className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-bold">在线查词抓句测试台</h3>
        <form onSubmit={handleTestSubmit} className="grid sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={testWord}
            onChange={(e) => setTestWord(e.target.value)}
            placeholder="英文单词，如 kinematics"
            className="p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm"
          />
          <input
            type="text"
            value={testSentence}
            onChange={(e) => setTestSentence(e.target.value)}
            placeholder="所在英文例句（可选）"
            className="p-2.5 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-soft)] text-sm sm:col-span-2"
          />
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={sending || !testWord.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-medium disabled:opacity-45 cursor-pointer"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              测试自动查词并置顶入队
            </button>
          </div>
        </form>

        <div className="space-y-2 pt-2 border-t border-[var(--border-soft)]">
          <div className="text-xs font-semibold text-[var(--text-muted)]">
            最近抓词入队记录 ({recent.length})
          </div>
          {recent.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">暂无抓词记录，在顶部输入框或用浏览器插件试试吧。</p>
          ) : (
            <div className="divide-y divide-[var(--border-soft)]">
              {recent.map((w) => (
                <div key={w.id} className="py-2.5 text-xs space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-serif-word font-bold text-sm">{w.word}</span>
                    {w.phonetic && <span className="font-mono text-[var(--text-muted)]">{w.phonetic}</span>}
                    <span>{w.meaning_cn}</span>
                  </div>
                  {w.examples[0]?.en && (
                    <div className="text-[var(--text-muted)] italic truncate">
                      “{w.examples[0].en}”
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

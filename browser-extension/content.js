function showToast(text, isError = false) {
  const existing = document.getElementById('__kaoyan_vocab_toast_host');
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = '__kaoyan_vocab_toast_host';
  const shadow = host.attachShadow({ mode: 'open' });

  const box = document.createElement('div');
  box.textContent = text;
  box.style.cssText = [
    'position: fixed',
    'top: 18px',
    'right: 18px',
    'z-index: 2147483647',
    'max-width: 360px',
    'padding: 11px 15px',
    'border-radius: 12px',
    'font: 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif',
    'color: #faf7f2',
    `background: ${isError ? '#9e2a2b' : '#1f1a17'}`,
    `border-left: 4px solid ${isError ? '#fca5a5' : '#6b8cae'}`,
    'box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28)',
  ].join(';');

  shadow.appendChild(box);
  document.documentElement.appendChild(host);
  setTimeout(() => host.remove(), 3400);
}

function extractWordAndSentence(fallbackWord = '') {
  const sel = window.getSelection();
  const rawSel = (sel ? sel.toString() : '').trim() || fallbackWord;
  const wordMatch = rawSel.match(/[a-zA-Z][a-zA-Z\-']{0,35}/);
  const word = wordMatch ? wordMatch[0] : '';
  if (!word) return null;

  let sentence = '';
  const nodeText = sel?.anchorNode?.textContent || '';
  if (nodeText) {
    const normalized = nodeText.replace(/\s+/g, ' ').trim();
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`[^.!?\\n]*\\b${escaped}\\b[^.!?\\n]*[.!?]?`, 'i');
    const match = normalized.match(regex);
    sentence = match ? match[0].trim() : normalized.slice(0, 240);
  }

  return {
    word,
    sentence,
    sourceTitle: document.title,
    sourceUrl: window.location.href,
  };
}

function captureCurrentSelection(fallbackWord = '') {
  const payload = extractWordAndSentence(fallbackWord);
  if (!payload) {
    showToast('请先选中一个英文单词再按 Alt+S', true);
    return;
  }

  chrome.runtime.sendMessage({ type: 'QUICK_ADD', payload }, (res) => {
    if (chrome.runtime.lastError || !res?.ok) {
      showToast(res?.error || '请点击右上角扩展图标填入网站地址', true);
      return;
    }
    showToast(`✓ 已发送「${payload.word}」到红宝研词队列`);
  });
}

window.addEventListener('keydown', (e) => {
  if (e.altKey && (e.key === 's' || e.key === 'S')) {
    const sel = window.getSelection()?.toString().trim();
    if (!sel) return;
    e.preventDefault();
    captureCurrentSelection();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'EXTRACT_AND_CAPTURE') {
    captureCurrentSelection(message.fallbackWord || '');
    sendResponse({ ok: true });
  }
});

const DEFAULT_PWA_URL = 'https://your-username.github.io/kaoyan-vocab/';

const wordEl = document.getElementById('word');
const sentEl = document.getElementById('sentence');
const urlEl = document.getElementById('pwaUrl');
const msgEl = document.getElementById('msg');

(async () => {
  const res = await chrome.storage.local.get({ pwaUrl: DEFAULT_PWA_URL });
  urlEl.value = res.pwaUrl || DEFAULT_PWA_URL;
  wordEl.focus();
})();

urlEl.addEventListener('change', async () => {
  const val = urlEl.value.trim();
  if (val) await chrome.storage.local.set({ pwaUrl: val });
});

document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const word = wordEl.value.trim();
  const pwaUrl = urlEl.value.trim();
  if (!word || !pwaUrl) return;
  await chrome.storage.local.set({ pwaUrl });

  chrome.runtime.sendMessage(
    {
      type: 'QUICK_ADD',
      payload: {
        word,
        sentence: sentEl.value.trim(),
        sourceTitle: '扩展弹窗录入',
      },
    },
    (res) => {
      if (chrome.runtime.lastError || !res?.ok) {
        msgEl.style.color = '#9e2a2b';
        msgEl.textContent = res?.error || '发送失败';
        return;
      }
      msgEl.style.color = '#166534';
      msgEl.textContent = `✓ 已发送「${word}」到红宝研词队列`;
      wordEl.value = '';
      sentEl.value = '';
    }
  );
});

const DEFAULT_PWA_URL = 'https://your-username.github.io/kaoyan-vocab/';

async function getPwaUrl() {
  const res = await chrome.storage.local.get({ pwaUrl: DEFAULT_PWA_URL });
  return (res.pwaUrl || DEFAULT_PWA_URL).trim();
}

async function openCaptureInPwa(payload) {
  const base = await getPwaUrl();
  if (!base || base.includes('your-username.github.io')) {
    throw new Error('请先点击扩展图标填入你的红宝研词网站地址');
  }
  const url = new URL(base);
  url.searchParams.set('quickadd', payload.word || '');
  if (payload.sentence) url.searchParams.set('sentence', payload.sentence);
  if (payload.sourceTitle) url.searchParams.set('title', payload.sourceTitle);
  if (payload.sourceUrl) url.searchParams.set('url', payload.sourceUrl);
  await chrome.tabs.create({ url: url.toString(), active: false });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'kaoyan-pwa-quick-add',
    title: '加入考研生词本 (+抓取当前句): "%s"',
    contexts: ['selection'],
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== 'kaoyan-pwa-quick-add' || !tab?.id) return;
  const fallbackWord = (info.selectionText || '').trim();
  chrome.tabs.sendMessage(
    tab.id,
    { type: 'EXTRACT_AND_CAPTURE', fallbackWord },
    async () => {
      if (chrome.runtime.lastError && fallbackWord) {
        await openCaptureInPwa({
          word: fallbackWord,
          sourceTitle: tab.title || '浏览器右键抓取',
          sourceUrl: tab.url || '',
        }).catch(() => {});
      }
    }
  );
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'QUICK_ADD') {
    openCaptureInPwa(message.payload)
      .then(() => sendResponse({ ok: true }))
      .catch((err) =>
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : '抓词失败',
        })
      );
    return true;
  }
  return false;
});

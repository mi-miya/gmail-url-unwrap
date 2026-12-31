// ツールバーのボタン：今開いている Gmail のタブをその場で変換する
const call = (tabId) => chrome.scripting.executeScript({
  target: { tabId, allFrames: true },
  func: () => (typeof window.__gmailUnwrap === 'function' ? window.__gmailUnwrap() : -1),
});

function badge(tabId, text, color) {
  chrome.action.setBadgeBackgroundColor({ tabId, color });
  chrome.action.setBadgeText({ tabId, text });
  setTimeout(() => chrome.action.setBadgeText({ tabId, text: '' }), 3000);
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.url || !tab.url.startsWith('https://mail.google.com/')) {
    badge(tab.id, 'Gmail', '#888888');
    return;
  }
  try {
    let results = await call(tab.id);
    // 拡張を入れる前から開いていたタブは、ここで読み込ませてからもう一度
    if (results.some((r) => r.result === -1)) {
      await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['content.js'] });
      results = await call(tab.id);
    }
    const n = results.reduce((sum, r) => sum + (r.result > 0 ? r.result : 0), 0);
    badge(tab.id, String(n), n > 0 ? '#1a73e8' : '#888888');
  } catch (e) {
    console.error(e);
    badge(tab.id, '!', '#d93025');
  }
});

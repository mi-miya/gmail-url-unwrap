// Gmail リダイレクトURL戻し
// 本文に入り込んだ https://www.google.com/url?q=元のURL&source=gmail&ust=...&sa=E を元のURLに戻す。
(() => {
  'use strict';
  if (window.__gmailUnwrap) return; // 二重に読み込まれたときは何もしない

  // google.com / google.co.jp の /url?…（全角文字・括弧・引用符の手前で止める）
  const REDIRECT_RE = /https?:\/\/(?:www\.)?google\.(?:com|co\.jp)\/url\?[A-Za-z0-9\-._~:\/?#\[\]@!$&*+,;=%]+/g;

  function unwrap(url) {
    try {
      const u = new URL(url);
      if (!/^(www\.)?google\.(com|co\.jp)$/.test(u.hostname) || u.pathname !== '/url') return url;
      const target = u.searchParams.get('q') || u.searchParams.get('url');
      if (target && /^https?:\/\//i.test(target)) return target;
    } catch (_) { /* 壊れたURLはそのまま */ }
    return url;
  }

  function fixText(s) {
    return s.replace(REDIRECT_RE, (m) => unwrap(m));
  }

  let count = 0;

  function fixTree(root) {
    if (!root) return;
    // リンク先
    root.querySelectorAll('a[href*="google."][href*="/url?"]').forEach((a) => {
      const fixed = unwrap(a.getAttribute('href'));
      if (fixed !== a.getAttribute('href')) { a.setAttribute('href', fixed); count++; }
    });
    // 表示テキスト（該当するテキストノードだけ触る＝入力中のカーソルを乱さない）
    // Gmail は長いURLの途中に <wbr> を入れてテキストを分けるので、
    // 「テキストと <wbr> だけが並んだひと続き」をつなげてから直す
    // （"https://www.google.com/" <wbr> "url?q=..." のように /url? 自体が分かれることもある）
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeValue && (n.nodeValue.includes('/url?') || isWbr(n.previousSibling) || isWbr(n.nextSibling)))
        ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP,
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const done = new Set();
    nodes.forEach((n) => {
      if (done.has(n)) return;
      const run = textRun(n);
      run.forEach((x) => done.add(x));
      const joined = run.map((x) => (x.nodeType === Node.TEXT_NODE ? x.nodeValue : '')).join('');
      if (!joined.includes('/url?')) return;
      const fixed = fixText(joined);
      if (fixed === joined) return;
      const first = run.find((x) => x.nodeType === Node.TEXT_NODE);
      first.nodeValue = fixed;
      run.forEach((x) => { if (x !== first) x.remove(); });
      count++;
    });
  }

  const isWbr = (x) => !!x && x.nodeName === 'WBR';
  const isPiece = (x) => !!x && (x.nodeType === Node.TEXT_NODE || x.nodeName === 'WBR');

  // n の前後に続くテキスト・<wbr> をまとめて返す
  function textRun(n) {
    let start = n;
    while (isPiece(start.previousSibling)) start = start.previousSibling;
    const run = [];
    for (let x = start; isPiece(x); x = x.nextSibling) run.push(x);
    return run;
  }

  // 作成・返信・下書き欄 と 受信メールの本文
  const TARGETS = [
    'div[contenteditable="true"][role="textbox"]',
    'div[g_editable="true"]',
    'div.a3s', // 受信表示の本文
  ].join(',');

  function fixAll() {
    count = 0;
    document.querySelectorAll(TARGETS).forEach(fixTree);
    return count;
  }

  // ツールバーのボタンから呼ぶ入口（直した件数を返す）
  window.__gmailUnwrap = fixAll;

  // 画面の変化を見て直す（まとめて1回）
  let timer = null;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(fixAll, 300);
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  // 送信の直前にもう一度（送信ボタン・Ctrl/Cmd+Enter）
  document.addEventListener('mousedown', (e) => {
    const btn = e.target.closest && e.target.closest('[role="button"]');
    if (!btn) return;
    const label = (btn.getAttribute('data-tooltip') || btn.getAttribute('aria-label') || btn.textContent || '');
    if (/送信|Send/.test(label)) fixAll();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) fixAll();
  }, true);

  fixAll();
})();

/* Search stays available across PJAX navigation and failed requests. */
function initGinkaSearch() {
  if (window.__ginkaSearchReady) return;
  if (!CONFIG.path) return;
  window.__ginkaSearchReady = true;
  const search = new LocalSearch({ path: CONFIG.path, ...CONFIG.localsearch });
  const overlay = document.querySelector('.search-pop-overlay');
  const dialog = overlay.querySelector('.search-popup');
  const input = overlay.querySelector('.search-input');
  const results = overlay.querySelector('.search-result-container');
  let pending = null;
  let opener = null;
  let debounce = 0;
  let composing = false;
  let skipInputValue = null;
  let renderedQuery = null;

  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', '搜索博客文章');
  input.setAttribute('aria-label', '搜索文章标题、标签和正文');
  input.setAttribute('enterkeyhint', 'search');
  results.id = 'journal-search-results';
  input.setAttribute('aria-controls', results.id);
  input.placeholder = '搜索标题、技术或关键词…';
  const status = document.createElement('p');
  status.className = 'journal-search-status';
  status.setAttribute('role', 'status');
  status.id = 'journal-search-status';
  status.setAttribute('aria-atomic', 'true');
  input.setAttribute('aria-describedby', status.id);
  results.before(status);

  function highlight(text, pattern) {
    const fragment = document.createDocumentFragment();
    let previous = 0;
    for (const match of text.matchAll(pattern)) {
      fragment.append(text.slice(previous, match.index));
      const mark = document.createElement('mark'); mark.className = 'search-keyword'; mark.textContent = match[0];
      fragment.append(mark); previous = match.index + match[0].length;
    }
    fragment.append(text.slice(previous));
    return fragment;
  }

  function render() {
    if (!search.isfetched || composing) return;
    const query = input.value.trim().toLowerCase();
    if (renderedQuery === query) return;
    renderedQuery = query;
    results.scrollTop = 0;
    if (!query) {
      status.textContent = '空格分隔关键词，↑↓ 选择，回车打开，Esc 关闭。';
      results.replaceChildren();
      const suggestions = document.createElement('div'); suggestions.className = 'journal-search-suggestions';
      for (const keyword of ['CTF', 'Android', 'Windows', 'IDA Pro']) {
        const button = document.createElement('button'); button.type = 'button'; button.textContent = keyword;
        button.addEventListener('click', () => { input.value = keyword; input.focus(); render(); });
        suggestions.appendChild(button);
      }
      results.appendChild(suggestions);
      return;
    }
    const hits = GinkaSearch.rank(search.datas, query);
    status.textContent = hits.length ? `找到 ${hits.length} 篇相关文章` : '没有找到相关文章，试试「CTF」「Android」或「逆向」。';
    results.replaceChildren();
    if (hits.length) {
      const words = GinkaSearch.tokens(query);
      const pattern = new RegExp(words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|'), 'gi');
      const highlightQuery = words.join(' ');
      const list = document.createElement('ul'); list.className = 'search-result-list';
      for (const { entry, snippets } of hits) {
        const destination = new URL(entry.url, location.origin);
        if (destination.origin !== location.origin || !['http:', 'https:'].includes(destination.protocol)) continue;
        destination.searchParams.set('highlight', highlightQuery);
        const item = document.createElement('li');
        const title = document.createElement('a'); title.className = 'search-result-title'; title.href = destination.href;
        title.setAttribute('aria-label', entry.title);
        title.append(highlight(entry.title, pattern)); item.appendChild(title);
        const meta = document.createElement('p'); meta.className = 'journal-search-meta';
        meta.textContent = [entry.date, entry.tags].filter(Boolean).join(' · '); title.appendChild(meta);
        for (const snippet of snippets.slice(0, 1)) {
          const paragraph = document.createElement('p'); paragraph.className = 'search-result';
          paragraph.append(snippet.prefix, highlight(snippet.text, pattern), snippet.suffix);
          title.appendChild(paragraph);
        }
        list.appendChild(item);
      }
      results.appendChild(list);
    }
    if (typeof pjax === 'object') pjax.refresh(results);
  }

  function load() {
    if (search.isfetched) { render(); return Promise.resolve(); }
    if (pending) return pending;
    status.textContent = '正在加载文章索引…';
    results.replaceChildren();
    results.setAttribute('aria-busy', 'true');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    pending = (async () => {
      try {
        const response = await fetch(CONFIG.path, { signal: controller.signal });
        if (!response.ok) throw new Error('Search index unavailable');
        const source = await response.text();
        const xml = new DOMParser().parseFromString(source, 'text/xml');
        if (xml.querySelector('parsererror') || !xml.querySelector('search')) throw new Error('Invalid search index');
        search.datas = [...xml.querySelectorAll('entry')].map(entry => ({
          title: entry.querySelector('title')?.textContent.trim() || '',
          content: xml.documentElement.getAttribute('format') === 'text' ? (entry.querySelector('content')?.textContent.trim() || '') : striptags(entry.querySelector('content')?.textContent.trim() || ''),
          url: entry.querySelector('url')?.textContent.trim() || '',
          tags: entry.querySelector('tags')?.textContent.trim() || '',
          date: entry.querySelector('date')?.textContent.trim() || ''
        })).filter(entry => entry.title && entry.url);
      search.isfetched = true;
        render();
      } catch (_) {
        status.textContent = '文章索引加载失败，请检查网络后重试。';
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'journal-search-retry';
        retry.textContent = '重新加载';
        retry.addEventListener('click', () => { input.focus(); load(); });
        results.replaceChildren(retry);
      } finally {
        clearTimeout(timeout);
        results.setAttribute('aria-busy', 'false');
        pending = null;
      }
    })();
    return pending;
  }

  function open(trigger) {
    if (document.body.classList.contains('sidebar-active')) {
      window.dispatchEvent(new Event('sidebar:hide'));
      if (!trigger) trigger = document.querySelector('.sidebar-toggle');
    }
    if (!document.body.classList.contains('search-active')) {
      opener = trigger || document.activeElement;
      if (!opener || opener === document.body) opener = document.querySelector('.menu-item-search button');
    }
    document.querySelectorAll('.journal-mobile-menu[open]').forEach(menu => { menu.open = false; });
    NexT.utils.setGutter();
    document.body.classList.add('search-active');
    input.focus({ preventScroll: true });
    load();
  }

  function close(restoreFocus = true) {
    if (!document.body.classList.contains('search-active')) return;
    clearTimeout(debounce);
    composing = false;
    skipInputValue = null;
    NexT.utils.setGutter('0');
    document.body.classList.remove('search-active');
    if (restoreFocus && opener?.isConnected) {
      const target = opener.getClientRects().length ? opener : opener.closest('.journal-mobile-menu')?.querySelector('summary');
      target?.focus({ preventScroll: true });
    }
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('.popup-trigger');
    if (trigger) { event.preventDefault(); open(trigger); }
    if (event.target === overlay || event.target.closest('.popup-btn-close')) close();
  });
  input.addEventListener('compositionstart', () => {
    clearTimeout(debounce);
    composing = true;
    skipInputValue = null;
  });
  input.addEventListener('compositionend', () => {
    composing = false;
    skipInputValue = input.value;
    render();
  });
  input.addEventListener('input', event => {
    clearTimeout(debounce);
    if (!composing && !event.isComposing && input.value !== skipInputValue) debounce = setTimeout(render, 100);
    skipInputValue = null;
  });
  document.addEventListener('keydown', event => {
    // Some IMEs only report 229 on the key that confirms a candidate.
    if (event.defaultPrevented || composing || event.isComposing || event.keyCode === 229) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
      if (document.body.classList.contains('search-active')) {
        event.preventDefault();
        input.focus();
        input.select();
        return;
      }
      const target = event.target;
      if (target instanceof Element && !dialog.contains(target) && target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')) return;
      event.preventDefault(); open(); return;
    }
    if (!document.body.classList.contains('search-active')) return;
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (!event.altKey && !event.ctrlKey && !event.metaKey &&
        (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter')) {
      const active = document.activeElement;
      if (active === input && (event.key === 'ArrowDown' || event.key === 'Enter') && renderedQuery !== input.value.trim().toLowerCase()) {
        clearTimeout(debounce);
        render();
      }
      const titles = [...results.querySelectorAll('.search-result-title')];
      const index = titles.indexOf(active);
        if (active === input || index >= 0) {
        if (titles.length && (event.key === 'ArrowDown' || (event.key === 'ArrowUp' && index >= 0))) {
          event.preventDefault();
          const next = event.key === 'ArrowDown' ? titles[Math.min(index+1,titles.length-1)] :
            index === 0 ? input : titles[index-1];
          next.focus();
        } else if (event.key === 'Enter' && active === input && !results.matches('[aria-busy="true"]')) {
          event.preventDefault();
          titles[0]?.click();
        }
      }
    }
    if (event.key === 'Tab') {
      const nodes = [...dialog.querySelectorAll('input,button,a[href],[tabindex="0"]')].filter(node => !node.disabled && node.getClientRects().length);
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (!dialog.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  document.addEventListener('pjax:success', () => {
    search.highlightSearchWords(document.querySelector('.post-body'));
    const cameFromSearch = document.body.classList.contains('search-active');
    close(false);
    const heading = cameFromSearch ? document.querySelector('.post-title') : null;
    if (heading) {
      heading.setAttribute('tabindex','-1');
      heading.focus({ preventScroll:true });
    }
  });
  search.highlightSearchWords(document.querySelector('.post-body'));
  if (CONFIG.localsearch.preload) load();
}
if (document.readyState === 'loading' && !document.body) document.addEventListener('DOMContentLoaded', initGinkaSearch, { once: true });
else initGinkaSearch();

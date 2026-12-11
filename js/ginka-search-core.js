/* Pure search ranking and excerpts, shared with the regression tests. */
(function (root) {
  'use strict';
  function tokens(query) {
    return [...new Set(query.toLowerCase().trim().split(/\s+/).filter(Boolean))].slice(0, 8);
  }
  const normalized = new WeakMap();
  function normalize(entry) {
    const { title, tags = '', content } = entry;
    let cached = normalized.get(entry);
    if (!cached || cached.title !== title || cached.tags !== tags || cached.content !== content) {
      cached = { title, tags, content, lower: {
        title: title.toLowerCase(), tags: (tags || '').toLowerCase(), content: content.toLowerCase()
      } };
      normalized.set(entry, cached);
    }
    return cached.lower;
  }
  function snippets(content, words, lower = content.toLowerCase()) {
    const windows = [];
    for (const word of words) {
      let offset = 0;
      for (let count = 0; count < 20; count++) {
        const at = lower.indexOf(word, offset);
        if (at < 0) break;
        const start = Math.max(0, at - 36), end = Math.min(content.length, at + Math.max(120, word.length));
        const excerpt = lower.slice(start, end);
        let score = 0;
        for (const value of words) if (excerpt.includes(value)) score++;
        windows.push({ start, end, score });
        offset = at + word.length;
      }
    }
    windows.sort((a, b) => b.score - a.score || a.start - b.start);
    const selected = [];
    for (const window of windows) {
      if (selected.every(other => window.end <= other.start || window.start >= other.end)) selected.push(window);
      if (selected.length === 2) break;
    }
    if (!selected.length) selected.push({ start: 0, end: Math.min(content.length, 156) });
    return selected.sort((a, b) => a.start - b.start).map(({ start, end }) => ({
      text: content.slice(start, end), prefix: start > 0 ? '…' : '', suffix: end < content.length ? '…' : ''
    }));
  }
  function rank(entries, query) {
    const words = tokens(query);
    if (!words.length) return [];
    return entries.map(entry => {
      const { title, tags, content } = normalize(entry);
      if (!words.every(word => title.includes(word) || tags.includes(word) || content.includes(word))) return null;
      const score = words.reduce((sum, word) => {
        let count = 0, offset = 0;
        while (count < 10) {
          const at = content.indexOf(word, offset);
          if (at < 0) break;
          count++; offset = at + word.length;
        }
        return sum + (title.includes(word) ? 30 : 0) + (tags.includes(word) ? 20 : 0) + count;
      }, 0);
      return { entry, score, snippets: snippets(entry.content, words, content) };
    }).filter(Boolean).sort((a, b) => b.score - a.score || (b.entry.date || '').localeCompare(a.entry.date || '') || a.entry.title.localeCompare(b.entry.title));
  }
  const api = { tokens, snippets, rank };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GinkaSearch = api;
})(typeof window === 'undefined' ? {} : window);

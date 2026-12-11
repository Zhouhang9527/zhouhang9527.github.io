(function () {
  if (window.__ginkaCommentsReady) return;
  window.__ginkaCommentsReady = true;
  let observer;
  async function load(container) {
    if (!container.isConnected || container.querySelector('script')) return;
    if (!navigator.onLine) {
      container.textContent = '联网后可加载评论。';
      return;
    }
    container.replaceChildren();
    const config = CONFIG.giscus;
    try {
      await NexT.utils.getScript('https://giscus.app/client.js', {
        async: true,
        parentNode: container,
        attributes: {
          crossOrigin: 'anonymous',
          'data-repo': config.repo,
          'data-repo-id': config.repo_id,
          'data-category': config.category,
          'data-category-id': config.category_id,
          'data-mapping': config.mapping,
          'data-strict': config.strict,
          'data-reactions-enabled': config.reactions_enabled,
          'data-emit-metadata': config.emit_metadata,
          'data-theme': config.theme,
          'data-lang': config.lang,
          'data-input-position': config.input_position,
          'data-loading': config.loading
        }
      });
    } catch {
      if (!container.isConnected) return;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = '重新加载评论';
      retry.onclick = () => load(container);
      container.replaceChildren(retry);
    }
  }
  function init() {
    observer?.disconnect();
    const container = document.querySelector('.giscus-container');
    if (!CONFIG.page.comments || !container || container.querySelector('script')) return;
    if (!('IntersectionObserver' in window)) return load(container);
    observer = new IntersectionObserver(([entry], current) => {
      if (!entry.isIntersecting) return;
      current.disconnect();
      load(container);
    }, { rootMargin: '600px 0px' });
    observer.observe(container);
  }
  document.addEventListener('page:loaded', init);
  window.addEventListener('online', init);
})();

(function () {
  'use strict';
  if (window.__ginkaPageEffectsReady) return;
  window.__ginkaPageEffectsReady = true;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  (function initReveals() {
    if (!window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        if (!reducedMotion.matches && !document.hidden) entry.target.classList.add('journal-revealed');
      }
    });
    function watch() {
      observer.disconnect();
      if (reducedMotion.matches || document.hidden) return;
      const cards = document.querySelectorAll('.journal-entry, .journal-archive-row, .journal-taxonomy-item');
      for (const card of cards) {
        if (card.getBoundingClientRect().top >= innerHeight) observer.observe(card);
      }
    }
    document.addEventListener('pjax:send', () => observer.disconnect());
    document.addEventListener('pjax:complete', watch);
    document.addEventListener('pjax:error', watch);
    reducedMotion.addEventListener('change', watch);
    document.addEventListener('visibilitychange', watch);
    watch();
  })();

  (function initBackdrop() {
    let previous;
    let overlay;
    let timeout;
    function clear() {
      clearTimeout(timeout);
      overlay?.remove();
      overlay = previous = null;
    }
    document.addEventListener('pjax:send', () => {
      clear();
      if (reducedMotion.matches || document.hidden) return;
      const image = document.querySelector('.journal-cg-wall .journal-hero-art');
      if (!image?.naturalWidth) return;
      const style = getComputedStyle(image);
      const copy = image.cloneNode(false);
      copy.src = image.currentSrc || image.src;
      copy.removeAttribute('srcset');
      copy.removeAttribute('id');
      copy.setAttribute('aria-hidden', 'true');
      previous = { image: copy, src: image.currentSrc || image.src, top: style.top, height: style.height, position: style.objectPosition };
    });
    document.addEventListener('pjax:complete', () => {
      const next = document.querySelector('.journal-cg-wall .journal-hero-art');
      if (!previous || !next || previous.src === (next.currentSrc || next.src) || reducedMotion.matches || document.hidden) return clear();
      const image = overlay = previous.image;
      image.className = 'journal-outgoing-art';
      Object.assign(image.style, { top: previous.top, height: previous.height, objectPosition: previous.position });
      next.after(image);
      timeout = setTimeout(clear, 1800);
      const decoded = typeof next.decode === 'function' ? next.decode() : Promise.resolve();
      decoded.then(() => {
        if (overlay !== image) return;
        image.addEventListener('animationend', () => { if (overlay === image) clear(); }, { once: true });
        image.classList.add('is-leaving');
      }).catch(() => { if (overlay === image) clear(); });
    });
    document.addEventListener('pjax:error', clear);
    window.addEventListener('pagehide', clear);
    reducedMotion.addEventListener('change', clear);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  })();

  (function initLikeDislikeBridge() {
    var dislikeSelector = '.tk-action-icon.__dislike, .vdown, .dislike-btn, .post-dislike-btn';
    var likeSelector = '.tk-action-icon.__like, .vup, .like-btn, .reward-button, .post-like-btn';

    document.addEventListener('click', function (event) {
      var target = event.target;
      var atri = window.atri;
      if (!target || !atri || !atri.showMessage) return;

      if (target.closest(dislikeSelector)) {
        var playedDislike = atri.playVoice ? atri.playVoice('angry') : false;
        if (!playedDislike) {
          atri.showMessage('呜...为什么要点踩呢...是我哪里做得不好吗？(｡•́︿•̀｡)', 4000);
          if (atri.playRandomMotion) atri.playRandomMotion();
        }
        return;
      }

      if (target.closest(likeSelector)) {
        var playedLike = atri.playVoice ? atri.playVoice('happy') : false;
        if (!playedLike) {
          atri.showMessage('哇！谢谢你的喜欢！我会继续加油的！(≧∇≦)ﾉ', 4000);
          if (atri.playRandomMotion) atri.playRandomMotion();
        }
      }
    });
  })();

  (function initImageOptimization() {
    function optimizeImages() {
      var images = document.querySelectorAll('img');
      if (!images || !images.length) return;

      images.forEach(function (img) {
        if (!img || img.dataset.ginkaOptimized === '1') return;
        img.dataset.ginkaOptimized = '1';

        if (!img.decoding) {
          img.decoding = 'async';
        }

        if (img.closest('#atri-live2d-widget')) return;

        var rect = img.getBoundingClientRect();
        var inFirstScreen = rect.top > -120 && rect.top < window.innerHeight * 1.2;
        if (!inFirstScreen) {
          if (!img.loading) img.loading = 'lazy';
          if (!img.fetchPriority) img.fetchPriority = 'low';
        }
      });
    }

    if (document.readyState === 'loading' && !document.body) {
      document.addEventListener('DOMContentLoaded', optimizeImages, { once: true });
    } else {
      optimizeImages();
    }

    document.addEventListener('pjax:complete', optimizeImages);
  })();

  (function initRouteFeedback() {
    var progress;
    var showTimer = 0;
    var enterTimer = 0;
    var activeMain = null;
    var pending = false;
    function ensureProgress() {
      if (progress) return progress;
      progress = document.createElement('div');
      progress.className = 'journal-route-progress';
      progress.setAttribute('aria-hidden', 'true');
      document.body.appendChild(progress);
      return progress;
    }
    function reset() {
      clearTimeout(showTimer);
      clearTimeout(enterTimer);
      if (progress) progress.classList.remove('is-visible');
      if (activeMain) activeMain.classList.remove('journal-route-enter');
      activeMain = null;
    }
    document.addEventListener('pjax:send', function () {
      reset();
      pending = true;
      if (!document.hidden) showTimer = setTimeout(function () { if (pending && !document.hidden) ensureProgress().classList.add('is-visible'); }, 140);
    });
    document.addEventListener('pjax:complete', function () {
      pending = false;
      reset();
      if (document.hidden || reducedMotion.matches) return;
      activeMain = document.querySelector('.main-inner');
      if (!activeMain) return;
      activeMain.classList.add('journal-route-enter');
      enterTimer = setTimeout(function () {
        if (activeMain) activeMain.classList.remove('journal-route-enter');
        activeMain = null;
      }, 360);
    });
    document.addEventListener('pjax:error', function () { pending = false; reset(); });
    window.addEventListener('pagehide', function () { pending = false; reset(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) reset();
      else if (pending) ensureProgress().classList.add('is-visible');
    });
    reducedMotion.addEventListener('change', function () {
      if (reducedMotion.matches && activeMain) {
        activeMain.classList.remove('journal-route-enter');
        activeMain = null;
        clearTimeout(enterTimer);
      }
    });
  })();
})();

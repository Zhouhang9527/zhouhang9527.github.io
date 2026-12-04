import {enhanceDiagrams} from './diagrams';
import {enhanceCode,enhanceImages} from './reader-tools';

let cleanup: (()=>void) | undefined;

function mountReader() {
  const article = document.querySelector<HTMLElement>('[data-reader-body]');
  if (!article || cleanup) return;
  const directory = document.querySelector<HTMLDetailsElement>('[data-reader-directory]');
  const summary = directory?.querySelector('summary');
  const meter = document.querySelector<HTMLElement>('.reading-meter i');
  const desktop = matchMedia('(min-width: 800px)');
  const listeners = new AbortController();
  const {signal} = listeners;

  function headingFor(link: HTMLAnchorElement) {
    try {
      const heading = document.getElementById(decodeURIComponent(link.hash.slice(1)));
      return heading && article?.contains(heading) ? heading : null;
    } catch {
      return null;
    }
  }
  const entries = [...(directory?.querySelectorAll<HTMLAnchorElement>('a[href^="#"]') ?? [])]
    .map(link => ({link, heading: headingFor(link)}))
    .filter(({heading}) => heading !== null);

  let frame: number | undefined, current = -1;
  function update() {
    frame = undefined;
    if (!article) return;
    const box = article.getBoundingClientRect();
    const travel = Math.max(1, box.height - innerHeight);
    const value = Math.max(0, Math.min(1, -box.top / travel));
    meter?.style.setProperty('--progress', String(value));

    let next = -1;
    for (const [i, entry] of entries.entries()) {
      if (entry.heading!.getBoundingClientRect().top <= 96) next = i;
    }
    if (next !== current) {
      entries[current]?.link.removeAttribute('aria-current');
      entries[next]?.link.setAttribute('aria-current', 'location');
      current = next;
    }
  }
  function request() {
    if (frame === undefined) frame = requestAnimationFrame(update);
  }
  function adapt() {
    if (!directory) return;
    if (!desktop.matches && directory.contains(document.activeElement)) summary?.focus({preventScroll:true});
    directory.open = desktop.matches;
    request();
  }
  if (directory) {
    adapt();
    desktop.addEventListener('change', adapt, {signal});
    directory.addEventListener('click', event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      const heading = link && headingFor(link);
      if (!heading) return;
      if (!desktop.matches) directory.open = false;
      // Keep the link native so hash, scroll offset, and Back remain browser-managed.
      heading.setAttribute('tabindex', '-1');
      heading.focus({preventScroll:true});
      request();
    }, {signal});
    directory.addEventListener('keydown', event => {
      if (event.key === 'Escape' && directory.open) {
        event.preventDefault();
        directory.open = false;
        summary?.focus();
      }
    }, {signal});
    const back = document.querySelector<HTMLElement>('[data-back-directory]');
    back?.addEventListener('click', () => {
      directory.open = true;
      summary?.focus({preventScroll:true});
    }, {signal});
  }

  addEventListener('scroll', request, {passive:true, signal});
  addEventListener('resize', request, {passive:true, signal});
  addEventListener('hashchange', request, {signal});
  const observer = new ResizeObserver(request);
  observer.observe(article);
  enhanceCode(article);
  const closeImages = enhanceImages(article);
  const closeDiagrams = enhanceDiagrams(article);
  cleanup = () => {
    listeners.abort();
    observer.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
    closeImages?.();
    closeDiagrams?.();
  };
  request();
}

document.addEventListener('astro:before-swap', () => { cleanup?.(); cleanup = undefined; });
document.addEventListener('astro:page-load', mountReader);
export {};

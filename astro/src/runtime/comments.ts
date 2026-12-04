const provider = 'https://giscus.app';
const loadLimit = 15000;
type GiscusConfig = {
  repo: string;
  repoId: string;
  category: string;
  categoryId: string;
  mapping: string;
  strict: string;
  reactions: string;
  metadata: string;
  inputPosition: string;
  lang: string;
  themeBase: string;
};

let unmount: (()=>void) | undefined;

function mountComments() {
  if (unmount) return;
  const area = document.querySelector<HTMLElement>('[data-comments]');
  const body = area?.querySelector<HTMLElement>('[data-comments-body]');
  const button = area?.querySelector<HTMLButtonElement>('[data-comments-load]');
  const note = area?.querySelector<HTMLElement>('[data-comment-note]');
  const github = area?.querySelector<HTMLAnchorElement>('[data-comment-link]');
  if (!area || !body || !button || !note || !github) return;

  let config: GiscusConfig;
  try { config = JSON.parse(area.dataset.config || 'null'); }
  catch { return; }
  if (!config?.repo || !config.themeBase) return;

  const listeners = new AbortController();
  const {signal} = listeners;
  let timer = 0, attempt = 0, sentTheme = '';
  let readyFrame: HTMLIFrameElement | null = null;
  let embedScript: HTMLScriptElement | null = null;
  let state: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  const currentTheme = () => config.themeBase+'giscus-'+(document.documentElement.dataset.theme==='night'?'moonlit':'day')+'.css';

  function syncTheme() {
    const target = currentTheme();
    if (state === 'loading' && embedScript && !body?.querySelector('iframe.giscus-frame')) {
      embedScript.setAttribute('data-theme',target);
      sentTheme = target;
    } else if (readyFrame && target !== sentTheme) {
      readyFrame.contentWindow?.postMessage({giscus:{setConfig:{theme:target}}},provider);
      sentTheme = target;
    }
  }
  const themeObserver = new MutationObserver(syncTheme);
  themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

  function unavailable(id: number) {
    if (id !== attempt || state !== 'loading') return;
    state = 'error';
    readyFrame = null;
    embedScript = null;
    window.clearTimeout(timer);
    body!.replaceChildren();
    body!.removeAttribute('aria-busy');
    button!.removeAttribute('aria-disabled');
    button!.textContent = '重试评论';
    note!.textContent = '暂时没能加载评论。可以重试，或前往 GitHub 查看。';
  }

  window.addEventListener('message',event=>{
    if (state !== 'loading' || event.origin !== provider) return;
    const frame = body.querySelector<HTMLIFrameElement>('iframe.giscus-frame');
    if (!frame?.contentWindow || event.source !== frame.contentWindow) return;
    const height = event.data?.giscus?.resizeHeight;
    if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0) return;
    // The widget can send its first usable height only after it starts its
    // message receiver. A network load event alone doesn't guarantee that.
    readyFrame = frame;
    state = 'ready';
    window.clearTimeout(timer);
    frame.title = 'GitHub Discussions 评论';
    body.removeAttribute('aria-busy');
    if (document.activeElement === button) github.focus({preventScroll:true});
    button.hidden = true;
    note.textContent = '通过 GitHub Discussions 参与讨论。';
    syncTheme();
  },{signal});

  button.addEventListener('click',()=>{
    if (state === 'loading' || state === 'ready') return;
    const id = ++attempt;
    state = 'loading';
    body.setAttribute('aria-busy','true');
    button.setAttribute('aria-disabled','true');
    button.textContent = '正在加载…';
    note.textContent = '正在连接 GitHub Discussions。';
    const script = document.createElement('script');
    embedScript = script;
    script.src = provider+'/client.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    sentTheme = currentTheme();
    const attrs = {
      repo:config.repo,'repo-id':config.repoId,category:config.category,'category-id':config.categoryId,
      mapping:config.mapping,strict:config.strict,'reactions-enabled':config.reactions,
      'emit-metadata':config.metadata,'input-position':config.inputPosition,lang:config.lang,theme:sentTheme,
    };
    for (const [key,value] of Object.entries(attrs)) if (typeof value === 'string') script.setAttribute('data-'+key,value);
    script.addEventListener('error',()=>unavailable(id),{once:true,signal});
    timer = window.setTimeout(()=>unavailable(id),loadLimit);
    body.replaceChildren(script);
  },{signal});

  button.hidden = false;
  unmount = () => {
    window.clearTimeout(timer);
    readyFrame = null;
    embedScript = null;
    listeners.abort();
    themeObserver.disconnect();
  };
}

document.addEventListener('astro:before-swap',()=>{unmount?.();unmount=undefined;});
document.addEventListener('astro:page-load',mountComments);
export {};

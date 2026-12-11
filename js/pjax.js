let pjax=new Pjax({selectors:['script.next-config[data-name="page"]',"head title",".post-toc-wrap",".main-inner",".languages",".pjax"],switches:{".post-toc-wrap"(e,t){t.querySelector(".post-toc")?Pjax.switches.outerHTML.call(this,e,t):((t=e.querySelector(".post-toc"))&&t.classList.add("placeholder-toc"),this.onSwitch())}},analytics:!1,cacheBust:!1,scrollTo:!CONFIG.bookmark.enable}),managedHeadSelectors=['meta[name="description"]','link[rel="canonical"]','meta[property^="og:"]','meta[name^="twitter:"]','script[type="application/ld+json"][data-ginka-page-meta]'];function getHeadKey(e){var t=e.tagName.toLowerCase();return"meta"===t?"meta:"+(e.getAttribute("property")||e.getAttribute("name")||""):"link"===t?"link:"+(e.getAttribute("rel")||""):"script"===t?`script:${e.getAttribute("type")||""}:`+(null!==e.getAttribute("data-ginka-page-meta")?"page-meta":""):t}function syncManagedHead(t){if(t){var e,r=managedHeadSelectors.flatMap(e=>Array.from(document.head.querySelectorAll(e))),o=managedHeadSelectors.flatMap(e=>Array.from(t.querySelectorAll(e)));let a=new Map;o.forEach(e=>{var t=getHeadKey(e);a.has(t)||a.set(t,[]),a.get(t).push(e)}),r.forEach(e=>{var t=getHeadKey(e),t=a.get(t);t&&t.length?e.replaceWith(t.shift().cloneNode(!0)):e.remove()});for(e of a.values())e.forEach(e=>{document.head.appendChild(e.cloneNode(!0))})}}
let headRevision = 0;
async function syncHeadAfterPjax(event) {
  const revision = ++headRevision;
  const request = event.request || event.detail?.request;
  try {
    let html = request?.responseText || event.detail?.responseText;
    if (!html) {
      const response = await fetch(location.href, { credentials: 'same-origin', cache: 'force-cache' });
      if (!response.ok || revision !== headRevision) return;
      html = await response.text();
    }
    if (revision !== headRevision) return;
    const end = html.search(/<\/head\s*>/i);
    if (end > 0) syncManagedHead(new DOMParser().parseFromString(html.slice(0, end), 'text/html').head);
  } catch (error) {
    console.warn('[GINKA PJAX] Unable to sync page metadata:', error);
  }
}
document.addEventListener("pjax:success",e=>{syncHeadAfterPjax(e),pjax.executeScripts(document.querySelectorAll("script[data-pjax]")),NexT.boot.refresh(),CONFIG.motion.enable&&NexT.motion.integrator.init().add(NexT.motion.middleWares.subMenu).add(NexT.motion.middleWares.sidebar).add(NexT.motion.middleWares.postList).bootstrap(),"remove"!==CONFIG.sidebar.display&&(e=document.querySelector(".post-toc:not(.placeholder-toc)"),document.querySelector(".sidebar-inner").classList.toggle("sidebar-nav-active",e),NexT.utils.activateSidebarPanel(e?0:1),NexT.utils.updateSidebarPosition())}),window.pjax||(window.pjax=pjax);

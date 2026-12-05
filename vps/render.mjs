import MarkdownIt from 'markdown-it';
import {parseDocument, DomUtils} from 'htmlparser2';
export const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const md = new MarkdownIt({html:false, linkify:false, typographer:false, breaks:false});
export const markdown = value => md.render(value);
const has = (node, name) => node.attribs?.class?.split(/\s+/).includes(name);
export const notePath = slug => '/notes/' + slug + '/';
export function canonicalPath(input) {
  if (typeof input !== 'string' || !input.startsWith('/') || input.startsWith('//') || /[?#\\]/.test(input) || input.length > 1024) return null;
  try {
    const parts = input.split('/').filter(Boolean).map(decodeURIComponent);
    if (parts.some(part => part === '.' || part === '..' || /[\/\\\x00-\x1f\x7f]/.test(part) || part.startsWith('.'))) return null;
    if (parts.at(-1) === 'index.html') parts.pop();
    return parts.length ? '/' + parts.map(encodeURIComponent).join('/') + '/' : '/';
  } catch { return null; }
}
export function documentNodes(source, predicate) {
  const document = parseDocument(source,{withStartIndices:true,withEndIndices:true});
  return DomUtils.findAll(predicate,document.children);
}
export function injectComments(source, route, enabled, legacy=false) {
  if (!enabled) return source.replace(/<section[^>]+data-local-comments="[^"]*"[^>]*>[\s\S]*?<\/section>/gi, '');
  const panel = '<div class="vps-comments" data-local-comments="' + esc(route) + '"><div class="vps-comment-list" aria-live="polite"></div>' +
    '<form class="vps-comment-form"><label>昵称<input name="name" maxlength="40" required></label><label>评论<textarea name="body" rows="4" maxlength="2000" required></textarea></label>' +
    '<button type="submit">提交评论</button><p role="status">评论审核后公开。</p></form>' +
    (legacy ? '<p class="vps-legacy-comments"><a href="https://github.com/Zhouhang9527/blog-comments/discussions?discussions_q=' + encodeURIComponent(route) + '" rel="noreferrer">旧评论：GitHub Discussions</a></p>' : '') + '</div>';
  const giscus = /<div class="comments giscus-container"><\/div>/i;
  const html = source.replace(/<script\b[^>]*\bdata-name="giscus"[^>]*>[\s\S]*?<\/script>/gi,'')
    .replace(/<script\b[^>]*\bsrc="\/js\/third-party\/comments\/giscus\.js"[^>]*>\s*<\/script>/gi,'');
  return html.replace(giscus,panel);
}
export function appendNewListing(html, articles) {
  if (!articles.length) return html;
  const items = articles.slice(0,12).map(a => '<li><a href="' + notePath(a.slug) + '">' + esc(a.title) + '</a><time datetime="' + esc(a.date) + '">' + esc(a.date) + '</time>' +
    (a.summary ? '<p>' + esc(a.summary) + '</p>' : '') + '</li>').join('');
  const main = documentNodes(html,n => has(n,'main-inner') && n.attribs?.id === 'main-content')[0];
  const feed = documentNodes(html,n => has(n,'ginka-article-list') || n.attribs?.['data-ginka-index'] !== undefined)[0];
  const target = feed ?? main;
  if (!target) return html;
  const section = '<section class="vps-new-notes" aria-labelledby="vps-new-notes-title"><h2 id="vps-new-notes-title">新增笔记</h2><ol>' + items + '</ol>' + (articles.length >12 ? '<a href="/notes/">全部新增笔记</a>' : '') + '</section>';
  if (feed) return html.slice(0,feed.startIndex) + section + html.slice(feed.startIndex);
  const close = html.lastIndexOf('</',main.endIndex);
  return html.slice(0,close) + section + html.slice(close);
}
export function articleShell(html, a, publicOrigin) {
  const blocks = documentNodes(html,n => has(n,'post-block') || has(n,'journal-post-meta') || has(n,'journal-outline') || has(n,'journal-reading-nav'));
  const content = '<div class="post-block"><article class="post-content" lang="zh-CN"><header class="post-header">' +
    '<h1 class="post-title" itemprop="name headline">' + esc(a.title) + '</h1><div class="post-meta"><time datetime="' + esc(a.date) + '">' + esc(a.date.slice(0,10)) + '</time></div>' +
    (a.summary ? '<p class="vps-note-summary">' + esc(a.summary) + '</p>' : '') +
    '</header><div class="post-body" itemprop="articleBody">' + a.html + '</div></article></div>';
  for (const node of blocks.sort((x,y)=>y.startIndex-x.startIndex)) {
    html = html.slice(0,node.startIndex) + (has(node,'post-block') ? content : '') + html.slice(node.endIndex+1);
  }
  const route = notePath(a.slug), url = publicOrigin + route;
  return html.replace(/<title>[\s\S]*?<\/title>/i,()=>'<title>' + esc(a.title) + ' | GINKA</title>')
    .replace(/<link[^>]*rel="canonical"[^>]*>/i,()=>'<link rel="canonical" href="' + esc(url) + '">')
    .replace(/<meta\b[^>]*(?:name="description"|property="(?:og:|article:)[^"]+")[^>]*>/gi,'')
    .replace('</head>',()=>'<meta name="description" content="' + esc(a.summary) + '"><meta property="og:title" content="' + esc(a.title) + '"><meta property="og:url" content="' + esc(url) + '"></head>')
    .replace(/(<script\b[^>]*data-name="page"[^>]*>)[\s\S]*?(<\/script>)/i,(_,start,end)=>start +
      JSON.stringify({sidebar:'',isHome:false,isPost:true,lang:'zh-CN',comments:true,permalink:url,path:route.slice(1),title:a.title}).replace(/</g,'\\u003c') + end);
}
export function patchIndex(source, items, closing, format) {
  if (!items.length) return source;
  const end = source.lastIndexOf(closing);
  if (end < 0) return source;
  return source.slice(0,end) + items.map(format).join('') + source.slice(end);
}

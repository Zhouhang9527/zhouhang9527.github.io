import {DomUtils,parseDocument} from 'htmlparser2';

const has=(node,name)=>node.attribs?.class?.split(/\s+/).includes(name);

export function simplifyHomeFeed(html){
 const document=parseDocument(html,{withStartIndices:true,withEndIndices:true});
 const feed=DomUtils.findOne(node=>has(node,'journal-feed'),document.children);
 if(!feed)throw Error('Expected the original home article feed');
 const children=DomUtils.getChildren(feed).filter(node=>node.type==='tag');
 const entries=children.filter(node=>node.name==='article'&&has(node,'journal-entry'));
 const chrome=children.filter(node=>has(node,'journal-section-heading')||has(node,'journal-discovery'));
 const pager=children.filter(node=>has(node,'pagination'));
 if(!entries.length||children.length!==entries.length+chrome.length+pager.length||chrome.length!==2||pager.length>1)
  throw Error('Unexpected home-feed structure');
 const markup=node=>html.slice(node.startIndex,node.endIndex+1);
 const endOpening=feed.startIndex+markup(feed).indexOf('>')+1;
 if(endOpening<=feed.startIndex)throw Error('Missing home-feed opening tag');
 // Preserve article cards verbatim, and keep pagination available outside the list.
 const start=html.slice(feed.startIndex,endOpening).replace('aria-labelledby="latest-title"','aria-label="最新文章"');
 return html.slice(0,feed.startIndex)+start+'<div class="ginka-article-list">'+entries.map(markup).join('')+'</div>'+pager.map(markup).join('')+'</section>'+html.slice(feed.endIndex+1);
}

export function simplifyHomeCover(html){
 const document=parseDocument(html,{withStartIndices:true,withEndIndices:true});
 const hero=DomUtils.findOne(node=>has(node,'journal-hero'),document.children);
 if(!hero)throw Error('Expected the original home cover');
 const children=DomUtils.getChildren(hero).filter(node=>node.type==='tag');
 const artwork=children.find(node=>node.name==='img'&&has(node,'journal-hero-art'));
 const credit=children.find(node=>node.name==='a'&&has(node,'journal-hero-note'));
 if(!artwork||!credit)throw Error('Expected original cover artwork and credit');
 const markup=node=>html.slice(node.startIndex,node.endIndex+1);
 const image=markup(artwork).replace(/\bsizes="[^"]*"/,'sizes="(orientation: portrait) 175vh, 100vw"');
 const cover='<div class="journal-cg-wall" aria-hidden="true">'+image+'</div><section class="journal-hero journal-hero--art-only" aria-label="GINKA 封面"><h1 class="ginka-sr">mm9527</h1>'+markup(credit)+'</section>';
 const chapters=DomUtils.getChildren(hero.parent).find(node=>has(node,'journal-chapters'));
 const end=chapters?.prev===hero?chapters.endIndex:hero.endIndex;
 return html.slice(0,hero.startIndex)+cover+html.slice(end+1);
}

export function removeSidebarCover(html){
 const document=parseDocument(html,{withStartIndices:true,withEndIndices:true});
 const cover=DomUtils.findOne(node=>has(node,'journal-sidebar-cover'),document.children);
 if(!cover)return html;
 const close=DomUtils.getChildren(cover).find(node=>has(node,'journal-sidebar-close'));
 if(!close)throw Error('Expected the sidebar close control');
 const header='<div class="journal-sidebar-header"><span>mm9527</span>'+html.slice(close.startIndex,close.endIndex+1)+'</div>';
 const page=html.slice(0,cover.startIndex)+header+html.slice(cover.endIndex+1);
 return page.replace(/<h2 class="journal-music-heading">[^]*?<\/h2>/,'')
  .replace('<div id="music-player"','<div id="music-player" role="group"')
  .replace(/<img data-sidebar-src="" alt="在线音乐封面"([^>]*)>/,
   (_,attrs)=>'<img alt=""'+attrs.replace(/\s+loading="lazy"/,'')+'>')
  .replace('<span id="music-title">unhappy</span>','<span id="music-title">加载曲目…</span>')
  .replace('<div class="music-artist">s0rrow / Single</div>','<div class="music-artist"></div>')
  .replace(/(<button id="music-playlist-toggle"[^>]*)(>)(<i[^>]*><\/i>)(<\/button>)/,
  '$1 aria-expanded="false" aria-controls="music-playlist-panel"$2$3<span class="ginka-playlist-label">歌单</span>$4');
}

const backgroundSizes='(orientation: portrait) 175vh, 100vw';
const fallbackImage='<img class="journal-hero-art" src="/images/ginka/ocean.webp" srcset="/images/ginka/responsive/ocean-640.webp 640w, /images/ginka/responsive/ocean-960.webp 960w, /images/ginka/ocean.webp 1000w" sizes="'+backgroundSizes+'" alt="" fetchpriority="high" decoding="async">';
export function addInnerBackdrop(html){
 const document=parseDocument(html,{withStartIndices:true,withEndIndices:true});
 const content=DomUtils.findOne(node=>has(node,'main-inner'),document.children);
 if(!content)return html;
 const masthead=DomUtils.findOne(node=>has(node,'journal-masthead'),content.children);
 const art=masthead&&DomUtils.getChildren(masthead).find(node=>node.name==='img');
 const image=art?html.slice(art.startIndex,art.endIndex+1)
  .replace(/\s+loading="[^"]*"/,'')
  .replace(/\bsizes="[^"]*"/,'sizes="'+backgroundSizes+'"')
  .replace(/^<img(?=\s|>)/,'<img class="journal-hero-art" fetchpriority="high"'):fallbackImage;
 const slot=html.indexOf('>',content.startIndex)+1;
 if(slot<=content.startIndex)throw Error('Missing inner page content root');
 const wall='<div class="journal-cg-wall journal-cg-wall--inner" aria-hidden="true">'+image+'</div>';
 return html.slice(0,slot)+wall+(art?html.slice(slot,art.startIndex)+html.slice(art.endIndex+1):html.slice(slot));
}

export function removeHomeGinkaIntro(html){
 const document=parseDocument(html,{withStartIndices:true,withEndIndices:true});
 const block=DomUtils.findOne(node=>node.attribs?.id==='ginka-scenes',document.children);
 if(!block)return html;
 return html.slice(0,block.startIndex)+html.slice(block.endIndex+1);
}

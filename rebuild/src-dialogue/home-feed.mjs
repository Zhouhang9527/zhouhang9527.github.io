import {DomUtils,parseDocument} from 'htmlparser2';

const has=(node,name)=>node.attribs?.class?.split(/\s+/).includes(name);

export function removePublicationBadge(html){
 return html.replace(/<span class="journal-new">\s*最新发布\s*<\/span>/g,'');
}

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
 // Keep article content and pagination outside the list intact.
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
 const image=markup(artwork).replace(/\bsizes="[^"]*"/,'sizes="'+backgroundSizes+'"');
 const cover='<div class="journal-cg-wall" aria-hidden="true">'+image+'</div><section class="journal-hero journal-hero--art-only" aria-label="GINKA 封面"><h1 class="ginka-sr">mm9527</h1>'+markup(credit)+'</section>';
 const chapters=DomUtils.getChildren(hero.parent).find(node=>has(node,'journal-chapters'));
 const end=chapters?.prev===hero?chapters.endIndex:hero.endIndex;
 const page=html.slice(0,hero.startIndex)+cover+html.slice(end+1);
 // The speculative preload and the displayed image must select the same candidate.
 return page.replace(/(<link rel="preload" as="image" href="\/images\/ginka\/hero-silver\.webp"[^>]*\bimagesizes=")[^"]*(")/,
  (_,start,end)=>start+backgroundSizes+end);
}

export function simplifyHomeProfile(html){
 const document=parseDocument(html,{withStartIndices:true,withEndIndices:true});
 const aside=DomUtils.findOne(node=>has(node,'journal-aside'),document.children);
 if(!aside)return html;
 const profile=DomUtils.getChildren(aside).find(node=>has(node,'journal-profile'));
 if(!profile)return html;
 const cuts=DomUtils.getChildren(profile).filter(node=>has(node,'journal-eyebrow')||
  (node.name==='p'&&DomUtils.textContent(node).startsWith('主要学习逆向工程')));
 const archive=DomUtils.getChildren(aside).find(node=>has(node,'journal-archive-link'));
 if(archive&&DomUtils.getChildren(profile).some(node=>has(node,'journal-profile-link')))cuts.push(archive);
 const scene=DomUtils.getChildren(aside).find(node=>has(node,'journal-game-note'));
 if(scene)cuts.push(scene);
 for(const cut of cuts.sort((a,b)=>b.startIndex-a.startIndex))html=html.slice(0,cut.startIndex)+html.slice(cut.endIndex+1);
 return html.replace(' 在 GitHub 找到我 ',' GitHub ');
}

export function removeLegacyPortrait(html){
 const document=parseDocument(html,{withStartIndices:true,withEndIndices:true});
 const retired=DomUtils.findOne(node=>node.attribs?.id==='atri-live2d-widget',document.children);
 return retired?html.slice(0,retired.startIndex)+html.slice(retired.endIndex+1):html;
}

export function removeSidebarCover(html){
 const document=parseDocument(html,{withStartIndices:true,withEndIndices:true});
 const cover=DomUtils.findOne(node=>has(node,'journal-sidebar-cover'),document.children);
 if(!cover)return html;
 const close=DomUtils.getChildren(cover).find(node=>has(node,'journal-sidebar-close'));
 if(!close)throw Error('Expected the sidebar close control');
 const header='<div class="journal-sidebar-header"><span>mm9527</span>'+html.slice(close.startIndex,close.endIndex+1)+'</div>';
 const page=html.slice(0,cover.startIndex)+header+html.slice(cover.endIndex+1);
 return page.replace('<div id="custom-context-menu">','<div id="custom-context-menu" style="display:none">')
  .replace(/<div class="context-menu-item" data-action="atri">[^]*?<\/div>/,'')
  .replace(/<div class="site-description" itemprop="description">专注于逆向工程和二进制安全研究<\/div>/,'')
  .replace(/<h2 class="journal-music-heading">[^]*?<\/h2>/,'')
  .replace('<div id="music-player"','<div id="music-player" role="group"')
  .replace(/<img data-sidebar-src="" alt="在线音乐封面"([^>]*)>/,
   (_,attrs)=>'<img alt=""'+attrs.replace(/\s+loading="lazy"/,'')+'>')
  .replace('<span id="music-title">unhappy</span>','<span id="music-title">加载曲目…</span>')
  .replace('<div id="music-cover">','<div id="music-cover" hidden>')
  .replace('<div class="music-artist">s0rrow / Single</div>','<div class="music-artist"></div>')
    .replace(/(<button id="music-playlist-toggle" [^>]*)(>)(<i[^>]*><\/i>)(<\/button>)/,
  '$1 aria-expanded="false" aria-controls="music-playlist-panel"$2$3$4')
  .replace('<div id="music-playlist-panel" aria-hidden="true">','<div id="music-playlist-panel" role="region" aria-label="播放列表" aria-hidden="true">')
  .replace('<span><i class="fa fa-list-ul"></i> 播放列表</span> ','');
}

const backgroundSizes='(orientation: portrait) 175vh, 100vw';
const fallbackImage='<img class="journal-hero-art" src="/images/ginka/ocean.webp" width="1280" height="720" srcset="/images/ginka/responsive/ocean-640.webp 640w, /images/ginka/responsive/ocean-960.webp 960w, /images/ginka/ocean.webp 1000w" sizes="'+backgroundSizes+'" alt="" fetchpriority="high" decoding="async">';
// Original game scenery, exported as a small, opt-in preview pack.
export const sectionBackdrops={
 archives:['archive-ferry',1600,'sunset'],
 categories:['category-waterfall',1600,'beach'],
 tags:['tag-windchime',1280,'profile'],
 links:['links-town',1600,'story-street'],
 about:['about-summer',1280,'reunion']
};
export function addInnerBackdrop(html,file='',available=new Set()){
 const document=parseDocument(html,{withStartIndices:true,withEndIndices:true});
 const content=DomUtils.findOne(node=>has(node,'main-inner'),document.children);
 if(!content)return html;
 const masthead=DomUtils.findOne(node=>has(node,'journal-masthead'),content.children);
 const art=masthead&&DomUtils.getChildren(masthead).find(node=>node.name==='img');
 const section=file.split('/')[0];
 const selected=sectionBackdrops[section];
 let image=fallbackImage;
 if(selected){
  const [name,width,fallback]=selected;
  const natural=available.has(name);
  const src=natural?'/ginka/backdrops/'+name+'-'+width+'.webp':'/images/ginka/'+fallback+(fallback==='story-street'?'.jpg':'.webp');
  const srcset=natural?' srcset="/ginka/backdrops/'+name+'-960.webp 960w, '+src+' '+width+'w" sizes="'+backgroundSizes+'"':'';
  const [w,h]=natural?[width,width*9/16]:fallback==='story-street'?[577,325]:[1280,720];
  image='<img class="journal-hero-art" src="'+src+'" width="'+w+'" height="'+h+'"'+srcset+' alt="" fetchpriority="high" decoding="async">';
 }
 const slot=html.indexOf('>',content.startIndex)+1;
 if(slot<=content.startIndex)throw Error('Missing inner page content root');
 const indexSection=['archives','tags','categories'].includes(section);
 const wall='<div class="journal-cg-wall journal-cg-wall--inner" data-section-art="'+(selected?section:'article')+'"'+(indexSection?' data-ginka-index':'')+' aria-hidden="true">'+image+'</div>';
 const cuts=[];
 if(art)cuts.push(art);
 const intro=masthead&&DomUtils.getChildren(masthead).find(node=>node.name==='div');
 if(intro)cuts.push(...DomUtils.getChildren(intro).filter(node=>has(node,'journal-eyebrow')||node.name==='p'));
 const related=DomUtils.findOne(node=>has(node,'journal-related'),content.children);
 const relatedPrompt=related&&DomUtils.getChildren(related).find(node=>node.name==='h2'&&DomUtils.textContent(node).trim()==='继续阅读');
 if(relatedPrompt)cuts.push(relatedPrompt);
 for(const cut of cuts.sort((a,b)=>b.startIndex-a.startIndex))html=html.slice(0,cut.startIndex)+html.slice(cut.endIndex+1);
 const result=html.slice(0,slot)+wall+html.slice(slot);
 return file==='archives/index.html'?result.replace('aria-label="内容索引"><a href="/archives/">','aria-label="内容索引"><a href="/archives/" aria-current="page">'):result;
}

export function refineArticleChrome(html){
 const document=parseDocument(html,{withStartIndices:true,withEndIndices:true});
 const main=DomUtils.findOne(node=>has(node,'main-inner')&&has(node,'post'),document.children);
 if(!main)return html;
 const find=(name)=>DomUtils.findOne(node=>has(node,name),main.children);
 const nav=find('journal-reading-nav'), duplicated=find('journal-post-meta'), meta=find('post-meta');
 if(!nav||!duplicated||!meta)return html;
 const reading=DomUtils.findOne(node=>Object.hasOwn(node.attribs??{},'data-reading-stats'),duplicated.children);
 const archive=DomUtils.getChildren(nav).find(node=>node.attribs?.href==='/archives/');
 if(!reading||!archive)return html;
 const stats='<span class="post-meta-item journal-reading-stat" data-reading-stats></span>';
 const metaClose=html.lastIndexOf('</div>',meta.endIndex);
 if(metaClose<=meta.startIndex)return html;
 const back='<nav class="journal-reading-nav journal-reader-back" aria-label="阅读导航"><a href="/archives/" aria-label="返回归档" title="返回归档"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 12H5m7 7-7-7 7-7"/></svg></a></nav>';
 const patches=[[metaClose,metaClose,stats],[duplicated.startIndex,duplicated.endIndex+1,''],[nav.startIndex,nav.endIndex+1,back]];
 for(const [start,end,markup] of patches.sort((a,b)=>b[0]-a[0]))html=html.slice(0,start)+markup+html.slice(end);
 return html.replace('<div class="comments giscus-container"></div>',
  '<section class="journal-discussion" aria-labelledby="journal-comments-title"><h2 class="journal-discussion-title" id="journal-comments-title">评论</h2><div class="comments giscus-container"></div></section>');
}

export function removeHomeGinkaIntro(html){
 const document=parseDocument(html,{withStartIndices:true,withEndIndices:true});
 const block=DomUtils.findOne(node=>node.attribs?.id==='ginka-scenes',document.children);
 if(!block)return html;
 return html.slice(0,block.startIndex)+html.slice(block.endIndex+1);
}

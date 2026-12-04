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

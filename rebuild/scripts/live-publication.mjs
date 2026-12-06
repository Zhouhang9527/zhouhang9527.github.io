import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Parser} from 'htmlparser2';

const textOf=file=>readFileSync(file,'utf8').replace(/\r\n?/g,'\n');
const load=file=>JSON.parse(textOf(file));
const hash=value=>createHash('sha256').update(value).digest('hex');
const html=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#x27;'}[c]));
const xml=value=>String(value).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const encodePath=value=>value.split('/').map(x=>encodeURIComponent(x).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())).join('/');
const order=(a,b)=>a<b?-1:a>b?1:0;
const template=(source,fields)=>source.replace(/{{ ([a-z_]+) }}/g,(_,key)=>{
  if(!(key in fields))throw new Error('Unknown template key: '+key);
  return fields[key];
});

function nodes(input){
  const nodes=[],active=[];
  const p=new Parser({
    onopentag(tag,attrs,isImplied){
      if(isImplied)return;
      const start=p.startIndex,openEnd=p.endIndex+1;
      const record={tag,attrs,start,openEnd,closeStart:openEnd};
      nodes.push(record);active.push(record);
    },
    onclosetag(tag,isImplied){
      const index=active.findLastIndex(n=>n.tag===tag);
      if(index<0)return;
      const [record]=active.splice(index);
      if(!isImplied)record.closeStart=p.startIndex;
    },
  });
  p.end(input);
  return nodes;
}

function plain(source){
  // HTMLParser returns each uninterrupted data run once, including decoded entities.
  const parts=[];
  let run='';
  const flush=()=>{if(run)parts.push(run);run='';};
  const p=new Parser({ontext:c=>{run+=c;},onopentagname:flush,onclosetag:flush,oncomment:flush,onprocessinginstruction:flush});
  p.end(source);flush();
  return parts.join(' ').replace(/\s+/gu,' ').trim();
}

function change(source,edits){
  for(const [start,end,value] of edits.sort((a,b)=>b[0]-a[0]))source=source.slice(0,start)+value+source.slice(end);
  return source;
}

function article(metadata,main){
  const config=JSON.parse(metadata.match(/data-name="page"[^>]*>([\s\S]*?)<\/script>/)[1]);
  if(!config.isPost)return null;
  const tree=nodes(main);
  const body=tree.find(n=>n.attrs.itemprop==='articleBody');
  const tagsBox=tree.find(n=>n.attrs.class==='post-tags');
  const tags=tagsBox?[...main.slice(tagsBox.openEnd,tagsBox.closeStart).matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map(x=>plain(x[1]).replace(/^[# ]+/,'').trim()):[];
  const content=plain(main.slice(body.openEnd,body.closeStart));
  const description=metadata.match(/<meta name="description" content="([^"]*)"/)?.[1];
  return {
    title:config.title,url:new URL(config.permalink).pathname,
    description:description===undefined?[...content].slice(0,150).join(''):plain(description),
    date:metadata.match(/<meta property="article:published_time" content="([^"]*)"/)?.[1].slice(0,10)??'',
    tags,content,
  };
}

function related(current,articles){
  const frequencies=new Map();
  for(const item of articles)for(const label of item.tags){const tag=label.toLowerCase();frequencies.set(tag,(frequencies.get(tag)??0)+1);}
  const currentTags=new Set(current.tags.map(x=>x.toLowerCase()));
  const ranks=articles.filter(item=>item.url!==current.url).map(item=>{
    const common=item.tags.filter(x=>currentTags.has(x.toLowerCase()));
    const score=[...new Set(common.map(t=>t.toLowerCase()))].reduce((s,t)=>s+1/frequencies.get(t),0);
    return {item,common,score};
  }).sort((a,b)=>b.score-a.score||order(b.item.date,a.item.date)||order(b.item.url,a.item.url));
  const cards=ranks.slice(0,3).map(({item,common})=>'<a class="journal-related-card" href="'+html(item.url)+'"><span>'+html(common.length?common.slice(0,3).join(' · '):'继续探索')+'</span><h3>'+html(item.title)+'</h3><p>'+html([...item.description].slice(0,130).join(''))+'</p><time datetime="'+item.date+'">'+item.date+'</time></a>');
  return '<section class="journal-related" aria-label="相关题解"><h2>继续阅读</h2><div>'+cards.join('')+'</div></section>';
}

export function buildPublication(root){
  const source=join(root,'site-source');
  const layout=textOf(join(source,'templates/layout.html'));
  const sidebar=textOf(join(source,'templates/sidebar.html'));
  const responsive=load(join(root,'images/ginka/responsive/manifest.json'));
  const pages=load(join(source,'pages.json')).map(({output,source:file})=>{
    const page=load(join(source,file));
    const main=page.main_file?textOf(join(source,page.main_file)):page.main;
    return {output,page:{...page,main},article:article(page.metadata,main)};
  });
  const articles=pages.flatMap(({article})=>article?[article]:[]);
  const generated=new Map(),digests=new Map();
  for(const {output,page,article:current} of pages){
    let {main}=page;
    if(current){
      const footer=nodes(main).find(x=>x.attrs.class==='post-footer');
      if(!footer)throw new Error('Missing article footer: '+output);
      main=change(main,[[footer.start,footer.start,related(current,articles)]]);
    }
    let body=template(layout,{...page,main,sidebar:template(sidebar,page)});
    const edits=[];
    for(const n of nodes(body)){
      if(n.tag==='img'){
        const original=n.attrs.src||n.attrs['data-sidebar-src'];
        if(!Object.hasOwn(responsive,original))continue;
        const variants=responsive[original].map(x=>x.src+' '+x.width+'w').join(', ');
        const sizes=n.attrs.class?.includes('journal-hero-art')?'(max-width: 767px) calc(100vw - 24px), (max-width: 1184px) calc(100vw - 64px), 1120px':original.endsWith('profile.webp')?'300px':'(max-width: 767px) calc(100vw - 24px), 700px';
        const prefix=Object.hasOwn(n.attrs,'data-sidebar-src')?'data-sidebar-':'';
        edits.push([n.openEnd-1,n.openEnd-1,' '+prefix+'srcset="'+variants+'" '+prefix+'sizes="'+sizes+'"']);
      }else if(n.tag==='script'&&['text/javascript','application/javascript','module'].includes(n.attrs.type??'text/javascript')&&!body.slice(n.start,n.openEnd).includes('data-cfasync=')){
        edits.push([n.start+7,n.start+7,' data-cfasync="false"']);
      }
    }
    body=change(body,edits);
    if(!body.includes('rel="canonical"'))body=body.replace('</head>','<link rel="canonical" href="https://www.mm9527.top/'+encodePath(output.replace(/index\.html$/,''))+'"></head>');
    if(output==='index.html'){
      const hero=nodes(body).find(n=>n.attrs.class==='journal-hero-art').attrs;
      body=body.replace('</head>','<link rel="preload" as="image" href="/images/ginka/hero-silver.webp" fetchpriority="high" imagesrcset="'+hero.srcset+'" imagesizes="'+hero.sizes+'"></head>');
    }
    body=body.replace(/"(\/(?:css\/[^"?]+\.css|js\/(?:ginka-[^"?]+|bookmark|next-boot|third-party\/(?:fancybox|search\/local-search))\.js))(?:\?v=[a-z0-9]+)?"/g,(_,asset)=>{
      if(!digests.has(asset))digests.set(asset,hash(textOf(join(root,asset.slice(1)))).slice(0,10));
      return '"'+asset+'?v='+digests.get(asset)+'"';
    });
    generated.set(output,body);
  }
  generated.set('article-index.json',JSON.stringify(articles.map(({content,...record})=>record))+'\n');
  generated.set('search.xml',"<?xml version='1.0' encoding='utf-8'?>\n<search format=\"text\">"+articles.map(item=>'<entry>'+['title','url','content','date','tags'].map(key=>{
    const value=xml(key==='tags'?item.tags.join(' / '):item[key]);
    return value?'<'+key+'>'+value+'</'+key+'>':'<'+key+' />';
  }).join('')+'</entry>').join('')+'</search>');
  const pkg=createHash('sha256');
  for(const key of [...generated.keys()].sort())pkg.update(key).update(generated.get(key));
  generated.set('site-version.json','{"version": "'+pkg.digest('hex').slice(0,16)+'", "pages": '+pages.length+', "articles": '+articles.length+'}\n');
  for(const file of ['404.html','atom.xml','baidusitemap.xml','sitemap.xml','robots.txt'])generated.set(file,textOf(join(root,file)));
  return generated;
}

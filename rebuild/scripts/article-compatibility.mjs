import fs from 'node:fs';
import anchors from '../data/anchors.json' with {type:'json'};

export default function articleCompatibility(){
  const dimensions=JSON.parse(fs.readFileSync(new URL('../.generated/images.json',import.meta.url),'utf8'));
  const counters=new WeakMap();
  const heading=/^h[2-6]$/;
  const normalized=value=>value.replace(/\s+/g,' ').trim();
  return {
    name:'article-compatibility',
    element:{
      filter:['h2','h3','h4','h5','h6','img'],
      visit(node,ctx){
        const doc=ctx.data.astro;
        const saved=anchors[doc?.frontmatter?.route];
        if(!saved)return;
        const countersForDoc=counters.get(doc)??{heading:0,image:0};
        counters.set(doc,countersForDoc);
        if(heading.test(node.tagName)){
          const expected=saved[countersForDoc.heading++];
          if(!expected||node.tagName!=='h'+expected.depth||normalized(ctx.textContent(node))!==normalized(expected.text))return;
          ctx.setProperty(node,'id',expected.id);
        }else{
          const src=node.properties?.src;
          if(typeof src!=='string'||!src.startsWith('/'))return;
          let decoded;try{decoded=decodeURIComponent(src);}catch{return;}
          const size=dimensions[decoded];
          if(!Array.isArray(size))return;
          ctx.setProperty(node,'width',size[0]);
          ctx.setProperty(node,'height',size[1]);
          ctx.setProperty(node,'loading',countersForDoc.image++===0?'eager':'lazy');
          ctx.setProperty(node,'decoding','async');
        }
      }
    }
  };
}

import {absolute,document,entries,site,xml} from '../lib/publication';
export async function GET(){
 const list=await entries(),date=list.map(x=>x.updated).sort().at(-1)??'1970-01-01T00:00:00Z';
 const body=list.map(p=>'  <entry><title>'+xml(p.title)+'</title><id>'+xml(p.id)+'</id><link href="'+xml(p.url)+'"/><published>'+xml(p.published)+'</published><updated>'+xml(p.updated)+'</updated><summary>'+xml(p.description??'')+'</summary></entry>').join('\n');
 return document('<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="zh-CN"><title>'+xml(site.name)+'</title><id>'+xml(absolute(''))+'</id><updated>'+date+'</updated><author><name>'+xml(site.author)+'</name></author><link href="'+xml(absolute(''))+'"/><link rel="self" href="'+site.url+'/atom.xml"/>\n'+body+'\n</feed>','application/atom+xml');
}

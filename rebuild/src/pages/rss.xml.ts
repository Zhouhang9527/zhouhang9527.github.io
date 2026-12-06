import {absolute,document,entries,site,xml} from '../lib/publication';
export async function GET(){
 const items=(await entries()).map(p=>'  <item><title>'+xml(p.title)+'</title><guid isPermaLink="false">'+xml(p.id)+'</guid><link>'+xml(p.url)+'</link><pubDate>'+new Date(p.published).toUTCString()+'</pubDate><description>'+xml(p.description??'')+'</description></item>').join('\n');
 return document('<rss version="2.0"><channel><title>'+xml(site.name)+'</title><link>'+xml(absolute(''))+'</link><description>'+xml(site.description)+'</description><language>zh-CN</language>\n'+items+'\n</channel></rss>','application/rss+xml');
}

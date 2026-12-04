import {config} from '../lib/site';
import {feedPosts, siteRoot, xml, xmlHeader} from '../lib/feeds';

export async function GET() {
  const posts = await feedPosts();
  const items = posts.map(post => '<item><title>'+xml(post.title)+'</title>'
    +'<link>'+xml(post.url)+'</link><guid>'+xml(post.url)+'</guid>'
    +'<pubDate>'+post.date.toUTCString()+'</pubDate><description>'+xml(post.summary)+'</description></item>').join('');
  return new Response(xmlHeader+'<rss version="2.0"><channel><title>'+xml(config.name)+'</title>'
    +'<link>'+xml(siteRoot)+'</link><description>'+xml(config.description)+'</description>'
    +items+'</channel></rss>',{headers:{'Content-Type':'application/rss+xml; charset=utf-8'}});
}

import {config} from '../lib/site';
import {atomType, feedPosts, siteRoot, xml, xmlHeader} from '../lib/feeds';

export async function GET() {
  const posts = await feedPosts();
  const updated = new Date(Math.max(0, ...posts.map(post => +post.updated))).toISOString();
  const entries = posts.map(post => [
    '<entry>', '<title>'+xml(post.title)+'</title>',
    '<link href="'+xml(post.url)+'"/>', '<id>'+xml(post.legacyId)+'</id>',
    '<published>'+post.date.toISOString()+'</published>',
    '<updated>'+post.updated.toISOString()+'</updated>',
    '<summary>'+xml(post.summary)+'</summary>', '</entry>'
  ].join('')).join('');
  return new Response(xmlHeader+'<feed xmlns="http://www.w3.org/2005/Atom">'
    +'<title>'+xml(config.name)+'</title><subtitle>'+xml(config.description)+'</subtitle>'
    +'<id>'+xml(siteRoot)+'</id><link href="'+xml(siteRoot)+'"/>'
    +'<link rel="self" href="'+xml(new URL('atom.xml',siteRoot).href)+'"/>'
    +'<updated>'+updated+'</updated><author><name>'+xml(config.author)+'</name></author>'
    +entries+'</feed>', {headers:{'Content-Type':atomType+'; charset=utf-8'}});
}

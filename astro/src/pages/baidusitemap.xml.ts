import {feedPosts, sitemapNs, xml, xmlHeader} from '../lib/feeds';

export async function GET() {
  const posts = await feedPosts();
  const entries = posts.map(post =>
    '<url><loc>'+xml(post.url)+'</loc><lastmod>'+post.updatedDay+'</lastmod></url>').join('');
  return new Response(xmlHeader+'<urlset xmlns="'+sitemapNs+'">'+entries+'</urlset>',
    {headers:{'Content-Type':'application/xml; charset=utf-8'}});
}

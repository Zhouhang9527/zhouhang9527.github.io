import {document,entries,xml} from '../lib/publication';
export async function GET(){
 const urls=(await entries()).map(p=>'<url><loc>'+xml(p.url)+'</loc><lastmod>'+p.updated.slice(0,10)+'</lastmod></url>');
 return document('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.join('\n')+'\n</urlset>');
}

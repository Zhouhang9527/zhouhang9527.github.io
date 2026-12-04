import {site} from '../lib/publication';
export function GET(){
 const rules=['User-agent: *','Allow: /','Disallow: /site-source/','Disallow: /scripts/','Disallow: /tests/','Disallow: /reports/','Disallow: /live2d/','Disallow: /admin/','Disallow: /404.html','', 'Sitemap: '+site.url+'/sitemap.xml','Sitemap: '+site.url+'/baidusitemap.xml',''].join('\n');
 return new Response(rules,{headers:{'Content-Type':'text/plain; charset=utf-8'}});
}

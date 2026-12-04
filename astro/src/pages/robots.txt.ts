import {siteRoot} from '../lib/feeds';

export function GET() {
  return new Response('User-agent: *\nAllow: /\n'
    + 'Sitemap: '+new URL('sitemap.xml',siteRoot).href+'\n'
    + 'Sitemap: '+new URL('baidusitemap.xml',siteRoot).href+'\n',
    {headers:{'Content-Type':'text/plain; charset=utf-8'}});
}

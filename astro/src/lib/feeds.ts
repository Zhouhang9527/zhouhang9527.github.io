import {allPosts, config, href} from './site';

export const xml = (value: string) => value.replace(/[<>&"']/g, c =>
  ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c] ?? c));
export const xmlHeader = '<?xml version="1.0" encoding="UTF-8"?>';
export const siteRoot = new URL('/', config.url).href;
export const atomType = 'application/atom+xml';
export const sitemapNs = 'http://www.sitemaps.org/schemas/sitemap/0.9';

export async function feedPosts() {
  return (await allPosts()).map(({data}) => ({
    title: data.title,
    summary: data.description || '',
    url: new URL(href(data.route), siteRoot).href,
    // Hexo's Atom IDs use URL serialization, not segment encoding (notably '[' and ']').
    legacyId: new URL('/' + data.route, siteRoot).href,
    date: new Date(data.date),
    updated: new Date(data.updated || data.date),
    updatedDay: (data.updated || data.date).slice(0, 10),
  })).sort((a,b) => Number(b.date) - Number(a.date));
}

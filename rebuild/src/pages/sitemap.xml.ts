import {absolute,document,entries,legacy,xml} from '../lib/publication';
export async function GET(){
 const updated=new Map((await entries()).map(p=>[p.route,p.updated.slice(0,10)]));
 const urls=['',...legacy.routes,'about/','links/'].map(path=>{
  const date=updated.get(path);
  return '<url><loc>'+xml(absolute(path))+'</loc>'+(date?'<lastmod>'+date+'</lastmod>':'')+'</url>';
 });
 return document('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.join('\n')+'\n</urlset>');
}

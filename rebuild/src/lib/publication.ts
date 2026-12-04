import legacy from '../../data/legacy.json';
import site from '../../data/site.json';
import {link,posts} from './content';
const escape:Record<string,string>={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'};
export const xml=(value:string)=>value.replace(/[&<>"']/g,c=>escape[c]);
export const absolute=(route:string)=>new URL(route?link(route):'/',site.url).href;
export const document=(body:string,type='application/xml')=>new Response('<?xml version="1.0" encoding="UTF-8"?>\n'+body+'\n',{headers:{'Content-Type':type+'; charset=utf-8'}});
const id=new Map(Object.values(legacy.posts).map(x=>[x.route,x.atomId]));
export async function entries(){
 return (await posts()).map(({data})=>({...data,url:absolute(data.route),id:id.get(data.route)??absolute(data.route)}));
}
export {legacy,site};

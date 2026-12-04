import {getCollection} from 'astro:content';
export const posts=async()=> (await getCollection('posts')).sort((a,b)=>Date.parse(b.data.published)-Date.parse(a.data.published)||a.id.localeCompare(b.id));
export const link=(path:string)=>'/'+path.split('/').filter(Boolean).map(encodeURIComponent).join('/')+'/';
export const key=(label:string)=>label.trim().toLowerCase().replace(/ +/g,'-');

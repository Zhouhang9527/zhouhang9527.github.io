import type {APIRoute,GetStaticPaths} from 'astro';
import {buildPublication} from '../../scripts/live-publication.mjs';

declare const __GINKA_SOURCE_ROOT__:string;
const publication=buildPublication(__GINKA_SOURCE_ROOT__);
export const getStaticPaths:GetStaticPaths=()=>[...publication.keys()].map(file=>({params:{file}}));
export const GET:APIRoute=({params})=>{
  const file=params.file??'';
  const body=publication.get(file);
  if(body===undefined)return new Response(null,{status:404});
  const type=file.endsWith('.html')?'text/html':file.endsWith('.xml')?'application/xml':file.endsWith('.json')?'application/json':'text/plain';
  return new Response(body,{headers:{'Content-Type':type+'; charset=utf-8'}});
};

import {isPrivateRequest,readPrivateFile,servePrivateBytes} from './tools/private-http.mjs';
import {localMascot} from './tools/local-mascot.mjs';
import {defineConfig} from 'astro/config';
import {unified} from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkBreaks from 'remark-breaks';
import editorialMedia from './tools/rehype-editorial-media.mjs';
import legacyHeadings from './tools/legacy-headings/rehype-legacy-headings.mjs';
const localArt={
 name:'editorial-private-art',apply:'serve',
 configureServer(server){
  const dir=process.env.GINKA_EDITORIAL_ART;
  if(!dir)return;
  const files=new Map(['day','night'].map(key=>['/__editorial_private__/'+key+'.webp',readPrivateFile(dir,key+'.webp',8*1024*1024)]));
  server.middlewares.use((req,res,next)=>{
   const url=(req.url||'').split('?')[0];if(!url.startsWith('/__editorial_private__/'))return next();
   if(!isPrivateRequest(req)){res.statusCode=403;res.end();return;}
   const bytes=files.get(url);if(!bytes){res.statusCode=404;res.end();return;}
   servePrivateBytes(req,res,bytes,'image/webp');
  });
 }
};
export default defineConfig({
 site:'https://www.mm9527.top',output:'static',trailingSlash:'always',compressHTML:true,devToolbar:{enabled:false},
 vite:{plugins:[localArt,localMascot()]},
 markdown:{processor:unified({remarkPlugins:[remarkBreaks,remarkMath],rehypePlugins:[legacyHeadings,rehypeKatex,editorialMedia],gfm:true}),
 shikiConfig:{themes:{light:'github-light-high-contrast',dark:'github-dark-high-contrast'},defaultColor:false}}
});
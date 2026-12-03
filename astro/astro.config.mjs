import fs from 'node:fs';
import {localMascot} from './tools/local-mascot.mjs';
import path from 'node:path';
import {defineConfig} from 'astro/config';
import {unified} from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkBreaks from 'remark-breaks';
import legacyHeadings from './tools/legacy-headings/rehype-legacy-headings.mjs';
const localArt={
 name:'editorial-private-art',apply:'serve',
 configureServer(server){
  const dir=process.env.GINKA_EDITORIAL_ART;
  if(!dir)return;
  const root=fs.realpathSync(dir);
  const files=new Map();
  for(const key of ['day','night']){
   const file=fs.realpathSync(path.join(root,key+'.webp'));
   if(path.dirname(file)!==root)throw Error('Private art outside preview source');
   files.set('/__editorial_private__/'+key+'.webp',fs.readFileSync(file));
  }
  server.middlewares.use((req,res,next)=>{
   const url=(req.url||'').split('?')[0];if(!url.startsWith('/__editorial_private__/'))return next();
   const addr=req.socket.remoteAddress,host=req.headers.host||'';
   const verified=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(addr)&&/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host);
   if(!verified||(req.method!=='GET'&&req.method!=='HEAD')){res.statusCode=403;res.end();return;}
   const bytes=files.get(url);if(!bytes){res.statusCode=404;res.end();return;}
   res.setHeader('Content-Type','image/webp');res.setHeader('Cache-Control','private, no-store');res.setHeader('Cross-Origin-Resource-Policy','same-origin');res.end(req.method==='HEAD'?undefined:bytes);
  });
 }
};
export default defineConfig({
 site:'https://www.mm9527.top',output:'static',trailingSlash:'always',compressHTML:true,devToolbar:{enabled:false},
 vite:{plugins:[localArt,localMascot()]},
 markdown:{processor:unified({remarkPlugins:[remarkBreaks,remarkMath],rehypePlugins:[legacyHeadings,rehypeKatex],gfm:true}),
 shikiConfig:{themes:{light:'github-light',dark:'github-dark-dimmed'},defaultColor:false}}
});

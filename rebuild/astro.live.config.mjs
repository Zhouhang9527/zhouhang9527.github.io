import {defineConfig} from 'astro/config';
import {fileURLToPath} from 'node:url';
import {copyLiveAssets} from './scripts/live-assets.mjs';

export default defineConfig({
  site:'https://www.mm9527.top',
  srcDir:'./src-live',
  publicDir:'./.live-public',
  outDir:'./dist-live',
  cacheDir:'./node_modules/.live-astro',
  output:'static',
  vite:{define:{__GINKA_SOURCE_ROOT__:JSON.stringify(fileURLToPath(new URL('../',import.meta.url))) }},
  integrations:[{
    name:'ginka-live-assets',
    hooks:{
      'astro:build:done':async({dir,logger})=>{
        const assets=await copyLiveAssets(fileURLToPath(new URL('../',import.meta.url)),fileURLToPath(dir));
        logger.info('Copied '+assets.length+' existing published assets; no source pages were copied.');
      },
    },
  }],
});

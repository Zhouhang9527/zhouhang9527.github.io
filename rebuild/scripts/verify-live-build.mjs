import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {buildPublication} from './live-publication.mjs';

const published=buildPublication('..');
const html=[...published.keys()].filter(file=>file.endsWith('/index.html')||file==='index.html');
const canonical=body=>body.toString('utf8').replace(/\r\n/g,'\n');

for(const [file,content] of published){
  const output=await fs.readFile(path.join('dist-live',file),'utf8');
  assert.equal(output,content,file+' differs from the Astro publication output');
  if(process.argv.includes('--baseline')){
    const previous=canonical(await fs.readFile(path.join('..',file)));
    assert.equal(output,previous,file+' differs from the checked-in publication baseline');
  }
}
const version=JSON.parse(published.get('site-version.json'));
assert.equal(html.length,version.pages);
for(const file of ['css/ginka-editorial.css','js/ginka-runtime.js','images/avatar.jpg','music.json','sw.js','.nojekyll','CNAME']){
  const a=await fs.readFile(path.join('dist-live',file));
  const b=await fs.readFile(path.join('..',file));
  if(/\.(css|js|json)$/.test(file))assert.equal(canonical(a),canonical(b),file);
  else assert.deepEqual(a,b,file);
}
for(const file of ['.git','source','site-source','scripts','reports','rebuild','.env'])await assert.rejects(fs.stat(path.join('dist-live',file)));
console.log('Astro generated '+version.pages+' original page routes and '+(published.size-html.length)+' legacy endpoints, preserving '+version.articles+' posts and publication '+version.version+'.');

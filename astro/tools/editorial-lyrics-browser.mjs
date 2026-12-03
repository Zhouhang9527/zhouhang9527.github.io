import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
import {parseLrc} from '../src/runtime/lyrics.ts';
const base=process.env.EDITORIAL_TEST_URL??'http://127.0.0.1:4357';
const settings=JSON.parse(fs.readFileSync('config/site.json','utf8')).music.online;
const provider=new URL(settings.api_base);
const endpoint=(type,id)=>{const u=new URL(provider);u.search=new URLSearchParams({server:settings.platform,type,id}).toString();return u.href;};
const lines='[offset:+250]\n[00:00.500][00:04.500]第一段\n[00:07:500]第二段\n[00:07.500]译注\n[01:77.00]忽略\n'+Array.from({length:12},(_,i)=>'[00:'+String(10+i).padStart(2,'0')+'.000]浏览测试 '+i).join('\n');
assert.deepEqual(parseLrc(lines).slice(0,3),[{at:.75,text:'第一段'},{at:4.75,text:'第一段'},{at:7.75,text:'第二段\n译注'}]);
assert.deepEqual(parseLrc('\uFEFF[offset:-200]\r\n[00:00.100]开头'),[{at:0,text:'开头'}]);
const ids=['alpha','slow','empty','absent','flaky'];
const json=ids.map((id,i)=>({title:'曲目 '+(i+1),artist:'浏览器测试',url:endpoint('url',id),...(id==='absent'?{}:{lrc:endpoint('lrc',id)})}));
const wav=Buffer.alloc(44+8000*2*30);
wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);
wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
const browser=await chromium.launch({executablePath:process.env.EDITORIAL_TEST_CHROME,headless:true,args:['--mute-audio','--disable-background-networking']});
try{
 for(const width of [390,1440]){
  const p=await browser.newPage({viewport:{width,height:870},colorScheme:width===390?'dark':'light',reducedMotion:'reduce'});
  let flaky=0;const requested=[], errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.origin===new URL(base).origin)return r.continue();if(u.origin!==provider.origin)return r.abort();
   const type=u.searchParams.get('type'),id=u.searchParams.get('id');
   const headers={'access-control-allow-origin':'*'};
   if(type===settings.type)return r.fulfill({json,headers});
   if(type==='url'){
    const raw=r.request().headers().range?.match(/^bytes=(d+)-(d*)$/);
    if(raw){
     const start=Number(raw[1]), end=Math.min(raw[2]?Number(raw[2]):wav.length-1,wav.length-1);
     if(start>=wav.length)return r.fulfill({status:416,headers:{...headers,'content-range':'bytes */'+wav.length}});
     return r.fulfill({status:206,body:wav.subarray(start,end+1),contentType:'audio/wav',headers:{...headers,'accept-ranges':'bytes','content-range':'bytes '+start+'-'+end+'/'+wav.length}});
    }
    return r.fulfill({body:wav,contentType:'audio/wav',headers:{...headers,'accept-ranges':'bytes'}});
   }
   if(type==='pic')return r.fulfill({status:404,body:'',headers});
   if(type==='lrc'){
    requested.push(id);
    if(id==='slow')await new Promise(resolve=>setTimeout(resolve,650));
    if(id==='flaky'&&++flaky===1)return r.fulfill({status:503,body:'',headers});
    return r.fulfill({body:id==='alpha'||id==='flaky'?lines:id==='slow'?'[00:01.0]不应留在下一曲':'[ti:无同步时间]',contentType:'text/plain; charset=utf-8',headers}).catch(()=>{});
   }
   return r.abort();
  });
  const q=s=>p.locator(s), lyrics=q('[data-lyric-lines]'), cue=q('[data-lyric-index]');
  await p.goto(base+'/');await q('[data-music-open]').click();
  await q('[data-music-track]').first().waitFor({state:'attached'});assert.deepEqual(requested,[]);
  await q('[data-music-lyrics] summary').click();await lyrics.waitFor();assert.deepEqual(requested,['alpha']);
  assert.equal(await cue.first().isDisabled(),true);assert.ok(await q('audio').evaluate(a=>a.paused));
  await q('[data-music-action=toggle]').click();await cue.nth(2).waitFor();
  await p.waitForFunction(()=>!document.querySelector('[data-lyric-index]').disabled);
  await cue.nth(2).click();
  await lyrics.locator('[data-lyric-index="2"][aria-current=true]').waitFor();
  assert.ok((await q('audio').evaluate(a=>a.currentTime))>=7.7);
  const follow=q('[data-lyric-follow]');await follow.uncheck();
  const before=await lyrics.evaluate(el=>el.scrollTop);
  await q('audio').evaluate(a=>{a.currentTime=18.4;});await p.waitForFunction(()=>document.querySelector('[data-lyric-index="11"]')?.getAttribute('aria-current')==='true');
  assert.equal(await lyrics.evaluate(el=>el.scrollTop),before);
  await follow.check();assert.ok(await lyrics.evaluate(el=>el.scrollTop)>before);
  if(process.env.EDITORIAL_TEST_SHOTS){const out=process.env.EDITORIAL_TEST_SHOTS;fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,'lyrics-'+width+'.jpg'),quality:90});}
  await q('[data-music-lyrics] summary').click();await q('[data-music-lyrics] summary').click();await lyrics.waitFor();assert.deepEqual(requested,['alpha']);
  await q('[data-music-action=next]').click();await p.waitForFunction(()=>document.querySelector('[data-music-title]')?.textContent==='曲目 2');
  await q('[data-music-action=next]').click();await q('[data-music-lyric]').filter({hasText:'暂时没有同步歌词'}).waitFor();
  await p.waitForTimeout(750);assert.equal(await lyrics.isVisible(),false);
  await q('[data-music-action=next]').click();await q('[data-music-lyric]').filter({hasText:'没有提供歌词'}).waitFor();
  assert.equal(requested.includes('absent'),false);
  await q('[data-music-action=next]').click();await q('[data-lyric-retry]').click();await lyrics.waitFor();
  assert.equal(flaky,2);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);await p.close();console.log('PASS LRC timing, no autoplay, seek, follow, race, absence and retry at '+width);
 }
 const p=await browser.newPage();await p.goto(base+'/');await p.locator('[data-music-open]').click();
 await p.locator('[data-music-track]').first().waitFor({state:'attached',timeout:12000});await p.locator('[data-music-lyrics] summary').click();
 await p.locator('[data-lyric-lines]:not([hidden]) li').first().waitFor({timeout:12000});
 assert.ok(await p.locator('[data-lyric-lines] li').count()>10);
 await p.locator('[data-music-action=toggle]').click();
 await p.waitForFunction(()=>!document.querySelector('[data-lyric-index="4"]').disabled);
 await p.locator('[data-lyric-index="4"]').click();
 await p.locator('[data-lyric-index="4"][aria-current=true]').waitFor();
 console.log('PASS live CORS lyric provider and seek with audio');
}finally{await browser.close();}
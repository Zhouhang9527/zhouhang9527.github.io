import assert from 'node:assert/strict';

export async function verifyReader(browser,origin,article){
 const mobile=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:820}});
 try{
  await mobile.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await mobile.goto(origin+article);
  const toc=mobile.locator('.journal-article-toc');
  await toc.locator('summary').press('Enter');
  assert.equal(await toc.evaluate(x=>x.open),true);
  const entry=toc.locator('a[href^="#"]').first();
  const anchor=decodeURIComponent((await entry.getAttribute('href')).slice(1));
  await entry.press('Enter');
  assert.equal(decodeURIComponent(new URL(mobile.url()).hash.slice(1)),anchor);
  assert.ok(await mobile.evaluate(id=>Boolean(document.getElementById(id)?.matches(':target')),anchor));
  const image=mobile.locator('.post-body img').first();
  await image.scrollIntoViewIfNeeded();
  assert.ok(await image.evaluate(async i=>{await i.decode();return i.naturalWidth>0;}));
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No-JS mobile reader overflows');
 }finally{await mobile.close();}

 const page=await browser.newPage({viewport:{width:390,height:820},serviceWorkers:'block'});
 try{
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.testCopied=text;}}}));
  await page.goto(origin+article);
  const expand=page.locator('.journal-code-expand').first();
  const shell=page.locator('.journal-code').filter({has:expand}).first();
  const code=shell.locator('figure.highlight,pre').first();
  const text=await code.textContent();
  await expand.click();
  assert.equal(await expand.getAttribute('aria-expanded'),'true');
  const wrap=shell.locator('.journal-code-wrap');
  await wrap.click();
  assert.equal(await shell.getAttribute('data-wrap'),'true');
  assert.equal(await code.textContent(),text);
  const source=await code.evaluate(el=>{
    const parsed=(el.querySelector('.code pre, code')||el).cloneNode(true);
    parsed.querySelectorAll('br').forEach(br=>br.replaceWith(document.createTextNode('\n')));
    return parsed.textContent;
  });
  await shell.locator('.journal-copy').click();
  await page.waitForFunction(()=>typeof window.testCopied==='string');
  assert.ok((await page.evaluate(()=>window.testCopied))===source,'Code clipboard bytes changed');
  await wrap.click();
  await expand.click();
  assert.equal(await expand.getAttribute('aria-expanded'),'false');
 }finally{await page.close();}
}

function silentWave(seconds){
 const bytes=seconds*8000*2;
 const body=Buffer.alloc(44+bytes);
 body.write('RIFF',0);body.writeUInt32LE(36+bytes,4);body.write('WAVEfmt ',8);
 body.writeUInt32LE(16,16);body.writeUInt16LE(1,20);body.writeUInt16LE(1,22);
 body.writeUInt32LE(8000,24);body.writeUInt32LE(16000,28);body.writeUInt16LE(2,32);body.writeUInt16LE(16,34);
 body.write('data',36);body.writeUInt32LE(bytes,40);
 return body;
}

export async function verifyMusic(browser,origin){
 const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 try{
  const wave=silentWave(28);
  const track='https://meting.mm9527.top/api?type=url&id=astro-fixture';
  await page.route('**/*',async r=>{
   const url=new URL(r.request().url());
   if(url.origin===origin)return r.continue();
   if(url.origin!=='https://meting.mm9527.top'||url.pathname!=='/api')return r.abort();
   const headers={'access-control-allow-origin':'*'};
   if(url.searchParams.get('type')==='playlist')return r.fulfill({headers,json:[{id:'astro-fixture',name:'Test fixture',artist:'Fixture',url:track}]});
   if(url.searchParams.get('type')==='url')return r.fulfill({headers,body:wave,contentType:'audio/wav'});
   return r.abort();
  });
  await page.goto(origin+'/');
  const drawer=page.locator('.sidebar-toggle');
  if(await page.locator('[data-ginka-widget]').count()){
   await page.waitForTimeout(1650); // Let the desktop welcome drawer finish.
   await page.mouse.move(1,210);
   await page.waitForFunction(()=>document.querySelector('.sidebar-toggle')?.getAttribute('aria-expanded')==='true');
  }else await drawer.click();
  const sound=page.locator('#bg-music');
  assert.equal(await sound.evaluate(a=>a.paused),true);
  await page.waitForFunction(()=>!document.querySelector('#music-toggle')?.disabled);
  assert.equal(await sound.evaluate(a=>a.volume),0.88,'first visit should not start muted');
  await page.locator('#music-toggle').click();
  await page.waitForFunction(()=>document.querySelector('#bg-music')?.currentTime>.12);
  const before=await sound.evaluate(a=>{window.originalTestPlayer=a;return a.currentTime;});
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('.sidebar-toggle')?.getAttribute('aria-expanded')==='false');
  await page.locator('.menu-item-about a').first().click();
  await page.waitForURL('**/about/');
  await page.waitForFunction(t=>{const a=document.querySelector('#bg-music');return a===window.originalTestPlayer&&!a.paused&&a.currentTime>t;},before);
 }finally{await page.close();}
}

export async function verifyMusicRestoreIsolation(browser,origin){
 const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 let releaseA;
 const holdA=new Promise(resolve=>{releaseA=resolve;});
 try{
  await page.addInitScript(()=>{
   localStorage.setItem('music_current_source','online');
   localStorage.setItem('music_current_track_id','fixture-a');
   localStorage.setItem('music_currentTime','12');
   localStorage.setItem('music_volume','0');
  });
  const api='https://meting.mm9527.top/api';
  const tracks=['fixture-a','fixture-b'].map(id=>({id,name:id,url:api+'?type=url&id='+id}));
  const wave=silentWave(28);
  await page.route('**/*',async r=>{
   const url=new URL(r.request().url());
   if(url.origin===origin)return r.continue();
   if(url.href.startsWith(api)){
    const headers={'access-control-allow-origin':'*'};
    if(url.searchParams.get('type')==='playlist')return r.fulfill({headers,json:tracks});
    if(url.searchParams.get('id')==='fixture-a')await holdA;
    if(url.searchParams.get('type')==='url')return r.fulfill({headers,body:wave,contentType:'audio/wav'}).catch(()=>{});
   }
   return r.abort();
  });
  const first=page.waitForRequest(tracks[0].url);
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  if(await page.locator('[data-ginka-widget]').count()){
   await page.waitForTimeout(1650);
   await page.mouse.move(1,210);
   await page.waitForFunction(()=>document.querySelector('.sidebar-toggle')?.getAttribute('aria-expanded')==='true');
  }else await page.locator('.sidebar-toggle').click();
  await first;
  await page.evaluate(()=>{
   const audio=document.querySelector('#bg-music');
   audio.addEventListener('loadedmetadata',()=>{
    if(audio.src.includes('fixture-b'))window.fixtureBMetadata=true;
   });
  });
  const second=page.waitForRequest(tracks[1].url);
  await page.locator('#music-next').click();
  await second;
  await page.waitForFunction(()=>{const a=document.querySelector('#bg-music');return window.fixtureBMetadata&&a?.src.includes('fixture-b')&&!a.seeking;});
  const actual=await page.locator('#bg-music').evaluate(a=>({time:a.currentTime,volume:a.volume,paused:a.paused}));
  assert.deepEqual(actual,{time:0,volume:0,paused:true},'a newly selected track must not inherit a pending seek; saved mute must survive');
 }finally{releaseA();await page.close();}
}

export async function verifyStaleMusicRetry(browser,origin){
 const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 let entered,release;
 const held=new Promise(r=>release=r);
 const waiting=new Promise(r=>entered=r);
 try{
  const api='https://meting.mm9527.top/api', wave=silentWave(28);
  const tracks=['audit-a','audit-b','audit-c'].map(id=>({id,name:id,url:api+'?type=url&id='+id}));
  await page.route('**/*',async r=>{
   const url=new URL(r.request().url());
   if(url.origin===origin)return r.continue();
   if(url.origin!=='https://meting.mm9527.top'||url.pathname!=='/api')return r.abort();
   const headers={'access-control-allow-origin':'*'};
   if(url.searchParams.get('type')==='playlist')return r.fulfill({headers,json:tracks});
   if(url.searchParams.get('type')==='url'){
    if(url.searchParams.get('id')==='audit-a'&&r.request().resourceType()==='fetch'){
     entered();await held;return r.fulfill({headers,status:503,body:'fixture unavailable'});
    }
    return r.fulfill({headers,body:wave,contentType:'audio/wav'});
   }
   return r.abort();
  });
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  if(await page.locator('[data-ginka-widget]').count()){
   await page.waitForTimeout(1650);
   await page.mouse.move(1,210);
  }else await page.locator('.sidebar-toggle').click();
  await page.locator('#music-toggle').click();
  await page.waitForFunction(()=>document.querySelector('#bg-music')?.currentTime>.1);
  await page.locator('#bg-music').dispatchEvent('error');
  let timeout;
  try{await Promise.race([waiting,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Track A did not enter URL recovery')),5000);})]);}
  finally{clearTimeout(timeout);}
  await page.locator('#music-next').click();
  await page.waitForFunction(()=>document.querySelector('#bg-music')?.src.includes('audit-b'));
  const retry=page.waitForResponse(r=>r.status()===503&&r.url().includes('audit-a'));
  release();await (await retry).finished();
  await page.waitForFunction(()=>{const a=document.querySelector('#bg-music');return a?.currentTime>.35;});
  assert.match(await page.locator('#bg-music').getAttribute('src'),/audit-b/, 'failed recovery for A must not skip the selected track B');
 }finally{release();await page.close();}
}

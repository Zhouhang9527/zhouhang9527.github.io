import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';

const base=process.env.EDITORIAL_TEST_URL || 'http://127.0.0.1:4357';
const origin=new URL(base).origin;
const folder=process.env.EDITORIAL_TEST_SHOTS || 'artifacts';
const provider='https://giscus.app';
const localDay=process.env.EDITORIAL_TEST_LOCAL_GISCUS_DAY==='1'
 ? await fs.readFile(new URL('../../source/css/giscus-day.css',import.meta.url))
 : null;
const launch={headless:true,executablePath:process.env.EDITORIAL_TEST_CHROME,args:['--mute-audio','--disable-background-networking']};
const browser=await chromium.launch(launch);
await fs.mkdir(folder,{recursive:true});

try {
 const page=await browser.newPage({viewport:{width:390,height:880},colorScheme:'light',reducedMotion:'reduce'});
 const comments=page.locator('[data-comments]');
 const button=comments.locator('[data-comments-load]');
 const frame=comments.locator('iframe.giscus-frame');
 const themeButton=page.locator('[data-theme-cycle]');
 let boots=0, widgets=0, texture=false;
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.ok()&&r.url().endsWith('/covers/ginka-backlog.webp'))texture=true;});
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin===origin)return route.continue();
  if(url.origin!==provider)return route.abort();
  if(url.pathname==='/client.js'){
   ++boots;
   if(boots===1)return route.abort('failed');
   return route.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:`
     (() => {
       const script=document.currentScript;
       const frame=document.createElement('iframe');
       frame.className='giscus-frame'; frame.title='Mock feedback frame';
       frame.src='https://giscus.app/local-test-widget?mode=${boots}&theme='+encodeURIComponent(script.dataset.theme);
       script.insertAdjacentElement('afterend',frame);
     })();
   `});
  }
  if(url.pathname==='/local-test-widget'){
   ++widgets;
   return route.fulfill({contentType:'text/html',body:`<!doctype html><body><p>本机测试占位</p><script>
     window.received=[];
     window.addEventListener('message',event=>{
       if(event.origin===${JSON.stringify(origin)}&&event.source===parent&&event.data?.giscus?.setConfig?.theme)
         window.received.push(event.data.giscus.setConfig.theme);
     });
     window.signalReady=()=>parent.postMessage({giscus:{resizeHeight:320}},${JSON.stringify(origin)});
   </script>`});
  }
  return route.abort();
 });
 await page.goto(base+'/about/');
 await button.waitFor();
 assert.equal(boots,0);
 assert.equal(texture,true);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await comments.locator('.comment-head').screenshot({path:folder+'/comment-header-idle-mobile.jpg',type:'jpeg',quality:90});
 await button.click();
 await button.filter({hasText:'重试评论'}).waitFor();
 assert.equal(await frame.count(),0);
 assert.equal(await comments.locator('[data-comment-link]').isVisible(),true);
 await button.click();
 await frame.waitFor();
 assert.equal(await button.getAttribute('aria-disabled'),'true');
 assert.equal(await comments.locator('[data-comments-body]').getAttribute('aria-busy'),'true');

 await page.evaluate(()=>{
  const source=document.querySelector('iframe.giscus-frame').contentWindow;
  window.dispatchEvent(new MessageEvent('message',{origin:'https://outside.example',source,data:{giscus:{resizeHeight:321}}}));
  window.dispatchEvent(new MessageEvent('message',{origin:'https://giscus.app',source:window,data:{giscus:{resizeHeight:321}}}));
 });
 assert.equal(await button.isVisible(),true,'Reject readiness from wrong origins or windows');
 await themeButton.click();
 await themeButton.click();
 await themeButton.click();
 const mock=frame.contentFrame();
 await mock.locator('p').waitFor();
 assert.deepEqual(await mock.locator('body').evaluate(()=>window.received),[]);
 await mock.locator('body').evaluate(()=>window.signalReady());
 await button.waitFor({state:'hidden'});
 await mock.locator('body').evaluate(()=>new Promise((resolve,reject)=>{
  setTimeout(()=>reject(Error("Theme update did not arrive")),3000);
  const check=()=>window.received.length?resolve():requestAnimationFrame(check);check();
 }));
 const messages=await mock.locator('body').evaluate(()=>window.received);
 assert.equal(messages.length,1);
 assert.match(messages[0],/giscus-moonlit\.css$/);
 await themeButton.click();
 await mock.locator('body').evaluate(()=>new Promise((resolve,reject)=>{
  setTimeout(()=>reject(Error("Theme update did not arrive")),3000);
  const check=()=>window.received.length>1?resolve():requestAnimationFrame(check);check();
 }));
 assert.match((await mock.locator('body').evaluate(()=>window.received)).at(-1),/giscus-day\.css$/);
 assert.equal(widgets,1,'Theme changes must not remount');
 await page.locator('.masthead nav a[href="/links/"]').click();
 await page.waitForURL('**/links/');
 assert.equal(await frame.count(),0);
 await page.goBack();
 await button.waitFor();
 assert.equal(await frame.count(),0);
 assert.equal(boots,2);
 await page.clock.install();
 await button.click();
 await frame.waitFor();
 await page.clock.fastForward(16000);
 await button.filter({hasText:'重试评论'}).waitFor();
 assert.equal(await frame.count(),0);
 assert.equal(await comments.locator('[data-comment-link]').isVisible(),true);
 assert.deepEqual(errors,[]);
 await page.screenshot({path:folder+'/mock-timeout-mobile.jpg',type:'jpeg',quality:88});
 await page.close();

 const plain=await browser.newPage({javaScriptEnabled:false});
 await plain.goto(base+'/about/');
 assert.equal(await plain.locator('[data-comments-load]').isVisible(),false);
 assert.equal(await plain.locator('[data-comment-link]').isVisible(),true);
 await plain.close();
 console.log('Mock: deferred loading, rejected unrelated windows, rapid theme, real DOM retry/timeout, navigation and no-JS passed.');

 if(process.env.EDITORIAL_TEST_GISCUS_LIVE==='1'){
  for(const width of [390,1440]){
   const live=await browser.newPage({viewport:{width,height:900},colorScheme:'light',reducedMotion:'reduce'});
   if(localDay) await live.route('https://cdn.jsdelivr.net/**/giscus-day.css',route=>route.fulfill({
    contentType:'text/css; charset=utf-8',headers:{'access-control-allow-origin':'*'},body:localDay,
   }));
   await live.goto(base+'/about/');
   const toggle=live.locator('[data-theme-cycle]');
   const ready=live.waitForResponse(r=>r.ok()&&r.url().startsWith(provider+'/api/discussions'),{timeout:20000});
   const dark=live.waitForResponse(r=>r.ok()&&/giscus-moonlit\.css$/.test(r.url()),{timeout:20000});
   const loading=live.locator('[data-comments-load]');
   await loading.click();
   // Change theme during bootstrap without interacting with comment-writing UI.
   await toggle.click();
   await Promise.all([ready,dark]);
   await loading.waitFor({state:'hidden'});
   const widget=live.locator('iframe.giscus-frame');
   const target=new URL(await widget.getAttribute('src'));
   assert.equal(target.origin,provider);
   assert.equal(target.searchParams.get('term'),'about/');
   const iframe=widget.contentFrame();
   const transcript=iframe.locator('.gsc-comments:has(.gsc-comment)');
   const stylesheet=filename=>iframe.locator('link[rel=stylesheet][href$="/'+filename+'"]');
   await stylesheet('giscus-moonlit.css').waitFor({state:'attached'});
   await transcript.waitFor();
   await live.waitForFunction(()=>document.querySelector('iframe.giscus-frame')?.getBoundingClientRect().height>=380);
   await live.locator('.comment-head').evaluate(el=>el.scrollIntoView({block:'start'}));
   await live.screenshot({path:folder+'/live-'+width+'-night.jpg',type:'jpeg',quality:88});
   await toggle.click();
   await stylesheet('giscus-day.css').waitFor({state:'attached'});
   await stylesheet('giscus-moonlit.css').waitFor({state:'detached'});
   assert.equal(await widget.count(),1);
   if(localDay || process.env.EDITORIAL_TEST_GISCUS_PAPER==='1') {
    const paper=await transcript.evaluate(async list=>{
     const main=list.closest('main');
     const composer=main.querySelector('.gsc-comment-box');
     const login=composer.querySelector('a[href^="/api/oauth/authorize"]');
     getComputedStyle(login).color; await Promise.allSettled(login.getAnimations().map(a=>a.finished)); const loginStyle=getComputedStyle(login);
     const entry=list.querySelector('.gsc-comment-content');
     const header=list.querySelector('.gsc-comment-author .link-primary');
     const luminance=color=>{
      const channels=color.match(/[0-9.]+/g).slice(0,3).map(Number).map(v=>v/255)
       .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      return .2126*channels[0]+.7152*channels[1]+.0722*channels[2];
     };
     const contrast=(fg,bg)=>{
      const values=[luminance(fg),luminance(bg)].sort((a,b)=>b-a);
      return (values[0]+.05)/(values[1]+.05);
     };
     const listBg=getComputedStyle(list).backgroundColor;
     const boxBg=getComputedStyle(composer).backgroundColor;
     return {listBg,boxBg,entry:contrast(getComputedStyle(entry).color,listBg),
      author:contrast(getComputedStyle(header).color,listBg),
      heading:contrast(getComputedStyle(list,'::before').color,listBg),
      composer:contrast(getComputedStyle(composer).color,boxBg),
      login:contrast(loginStyle.color,loginStyle.backgroundColor),
      loginColors:[loginStyle.color,loginStyle.backgroundColor], nativeLogin:login.target==='_top',
      fits:list.scrollWidth<=list.clientWidth+1 && composer.scrollWidth<=composer.clientWidth+1};
    });
    assert.equal(paper.listBg,'rgb(255, 254, 250)');
    assert.equal(paper.boxBg,paper.listBg);
    assert.equal(paper.fits,true);
    assert.equal(paper.nativeLogin,true);
    assert.ok([paper.entry,paper.author,paper.heading,paper.composer,paper.login].every(v=>v>=4.5),JSON.stringify(paper));
    console.log('Day theme contrast:',paper);
   }
   await live.locator('.comment-head').evaluate(el=>el.scrollIntoView({block:'start'}));
   await live.screenshot({path:folder+'/live-'+width+'-day.jpg',type:'jpeg',quality:88});
   await live.close();
   console.log('Live read-only about/ discussion and both themes at '+width);
  }
 }
} finally { await browser.close(); }

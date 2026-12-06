import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createApp} from '../server.mjs';
import {hashPassword} from '../store.mjs';

const password='test-only password for backend';
const canonical='https://blog.test';
const oldPath='/2026/01/02/original/';
const giscus='<div class="comments giscus-container"></div>';
const shell='<!doctype html><html><head><title>Fixture</title><link rel="canonical" href="https://blog.test/2026/01/02/original/"></head><body><main class="main-inner post" id="main-content"><div class="post-block"><h1 class="post-title">Original</h1></div><section class="journal-discussion">'+giscus+'</section></main><script data-name="giscus" type="application/json">{}</script><script data-name="page" type="application/json">{}</script></body></html>';
async function instance(t,baseArg){
  const temp=await mkdtemp(join(tmpdir(),'ginka-backend-test-'));
  const servers=[];
  t.after(async()=>{
    for(const server of servers)if(server.listening)await new Promise(r=>server.close(r));
    await rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:100});
  });
  const base=baseArg||join(temp,'base');
  if(!baseArg){
    await mkdir(join(base,'2026','01','02','original'),{recursive:true});
    await mkdir(join(base,'archives'),{recursive:true});
    await writeFile(join(base,'index.html'),'<html><head></head><body><main class="main-inner" id="main-content"><div class="ginka-article-list">News</div></main></body></html>');
    await writeFile(join(base,'archives','index.html'),'<html><head></head><body><main class="main-inner" id="main-content"><div data-ginka-index>Older articles</div></main></body></html>');
    await writeFile(join(base,'404.html'),'404');
    await writeFile(join(base,'2026','01','02','original','index.html'),shell);
    await writeFile(join(base,'article-index.json'),JSON.stringify([{title:'Original',url:oldPath,date:'2026-01-02'}]));
    for (const [name,value] of Object.entries({'search.xml':'<search></search>','sitemap.xml':'<urlset></urlset>','baidusitemap.xml':'<urlset></urlset>','atom.xml':'<feed></feed>','site-version.json':'{"source":"fixture"}'})){
      await writeFile(join(base,name),value);
    }
  }
  const prefs={base,data:join(temp,'data'),origin:canonical,passwordHash:hashPassword(password),localComments:true};
  async function start(){
    const server=await createApp(prefs);servers.push(server);
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const origin='http://127.0.0.1:'+server.address().port;
    return {server,origin,request:(path,opts)=>fetch(origin+path,opts)};
  }
  return {start,prefs};
}
async function request(client,path,payload,session='',from=canonical){
  return client.request(path,{method:'POST',headers:{origin:from,'content-type':'application/json',cookie:session},body:JSON.stringify(payload)});
}
test('draft / publish / edit / rollback, moderated comments persist separately',async t=>{
  const fixture=await instance(t),client=await fixture.start();
  assert.equal((await client.request('/api/admin/dashboard')).status,401);
  assert.equal((await request(client,'/api/admin/login',{password},'','https://not-this-site.test')).status,403);
  const auth=await request(client,'/api/admin/login',{password});
  assert.equal(auth.status,200);assert.match(auth.headers.get('set-cookie'),/HttpOnly; SameSite=Strict; Secure/);
  const session=auth.headers.get('set-cookie').split(';')[0];
  let draft=await request(client,'/api/admin/draft',{slug:'backend-notes',title:'后台笔记',summary:'说明',body:'# 正文\n\n<script>alert(1)</script>'},session);
  assert.equal(draft.status,201);draft=await draft.json();
  assert.equal((await client.request('/notes/backend-notes/')).status,404);
  const preview=await request(client,'/api/admin/preview',{body:draft.body},session).then(r=>r.json());
  assert.match(preview.html,/<h1>正文<\/h1>/);
  assert.match(preview.html,/&lt;script&gt;/);
  assert.doesNotMatch(preview.html,/<script>/);
  const publication=await request(client,'/api/admin/publish',{id:draft.id,version:draft.version},session);
  assert.equal(publication.status,201);
  const {url,release}=await publication.json();
  const note=await client.request(url).then(r=>r.text());
  assert.match(note,/后台笔记/);assert.match(note,/data-local-comments="\/notes\/backend-notes\/"/);
  assert.doesNotMatch(note,/data-name="giscus"/);assert.match(note,/<link rel="canonical" href="https:\/\/blog\.test\/notes\/backend-notes\/">/);
  for(const page of ['/','/archives/','/search.xml','/sitemap.xml','/atom.xml','/article-index.json'])assert.match(await client.request(page).then(r=>r.text()),/backend-notes/,page);
  assert.equal((await request(client,'/api/admin/draft',{...draft,slug:'new-route'},session)).status,400);
  const edited=await request(client,'/api/admin/draft',{...draft,title:'第二版'},session).then(r=>r.json());
  assert.equal((await request(client,'/api/admin/publish',{id:draft.id,version:draft.version},session)).status,409);
  const second=await request(client,'/api/admin/publish',{id:draft.id,version:edited.version},session);
  assert.equal(second.status,201);
  assert.match(await client.request(url).then(r=>r.text()),/第二版/);
  assert.equal((await request(client,'/api/admin/rollback',{id:release.id},session)).status,200);
  assert.doesNotMatch(await client.request(url).then(r=>r.text()),/第二版/);
  assert.equal((await request(client,'/api/comments',{path:'/not-published/',name:'访客',body:'好文章'})).status,404);
  const commentRequest=await request(client,'/api/comments',{path:oldPath,name:'访客',body:'评论正文'});
  assert.equal(commentRequest.status,202);
  const query='/api/comments?path='+encodeURIComponent(oldPath);
  assert.deepEqual((await client.request(query).then(r=>r.json())).comments,[]);
  const dashboard=await client.request('/api/admin/dashboard',{headers:{cookie:session}}).then(r=>r.json());
  assert.equal(dashboard.comments[0].status,'pending');
  assert.equal((await request(client,'/api/admin/comment',{id:dashboard.comments[0].id,status:'visible'},session)).status,200);
  assert.equal((await client.request(query).then(r=>r.json())).comments[0].body,'评论正文');
  assert.equal((await request(client,'/api/admin/rollback',{id:1},session)).status,200);
  assert.equal((await client.request(url)).status,404);
  assert.equal((await client.request(query).then(r=>r.json())).comments.length,1);
  assert.equal((await request(client,'/api/admin/logout',{},session)).status,200);
  assert.equal((await client.request('/api/admin/dashboard',{headers:{cookie:session}})).status,401);
  await new Promise(r=>client.server.close(r));
  const newClient=await fixture.start();
  assert.equal((await newClient.request(query).then(r=>r.json())).comments[0].body,'评论正文');
});
test('admin image uploads are opt-in, reject non-image, and use content-addressed URLs',async t=>{
  const {start}=await instance(t),client=await start();
  const response=await request(client,'/api/admin/login',{password});
  const cookie=response.headers.get('set-cookie').split(';')[0];
  const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jmfoAAAAASUVORK5CYII=','base64');
  const params={method:'POST',headers:{origin:canonical,'content-type':'image/png'},body:image};
  assert.equal((await client.request('/api/admin/upload',params)).status,401);
  params.headers.cookie=cookie;
  assert.equal((await client.request('/api/admin/upload',{...params,body:Buffer.from('not png')})).status,415);
  const saved=await client.request('/api/admin/upload',params);assert.equal(saved.status,201);
  const {url}=await saved.json();
  assert.equal((await client.request(url)).status,404,'draft images stay private');
  const stored=await client.request(url,{headers:{cookie}});assert.equal(stored.headers.get('content-type'),'image/png');
  assert.deepEqual(Buffer.from(await stored.arrayBuffer()),image);
  const draft=await request(client,'/api/admin/draft',{slug:'test-upload',title:'Test upload',summary:'',body:'![image]('+url+')'},cookie).then(r=>r.json());
  assert.equal((await request(client,'/api/admin/publish',{id:draft.id,version:draft.version},cookie)).status,201);
  assert.equal((await client.request(url)).status,200);
  assert.equal((await client.request('/blog.sqlite')).status,404);
  assert.match((await client.request('/admin/')).headers.get('content-security-policy'),/frame-ancestors 'none'/);
});
test('current release integration', {skip:!process.env.GINKA_TEST_BASE},async t=>{
  const {start}=await instance(t,process.env.GINKA_TEST_BASE),client=await start();
  const index=await client.request('/article-index.json').then(r=>r.json());
  assert.ok(index.length>=15);
  const about=await client.request("/about/").then(r=>r.text());
  assert.match(about,/data-local-comments="\/about\/"/);
  assert.match(about,/旧评论：GitHub Discussions/);
  for(const a of index){
    const r=await client.request(a.url);assert.equal(r.status,200,a.url);
    const html=await r.text();
    assert.match(html,/data-local-comments=/,a.url);
    assert.doesNotMatch(html,/src="\/js\/third-party\/comments\/giscus\.js"/);
    assert.match(html,/meting\.mm9527\.top/);
  }
  for(const form of ['child','adult']){
    const profile=await client.request('/ginka/portraits/'+form+'-main-d1.json');
    assert.equal(profile.status,200);
    const {voiceBase,lines}=await profile.json();
    assert.match(voiceBase,/^https:\/\/raw\.githubusercontent\.com\/Zhouhang9527\/ginka-voice-data\/[0-9a-f]{40}\/$/);
    assert.ok(lines.length>0 && lines.every(({voice})=>/^voice\/clip-\d+\.ogg$/.test(voice)));
  }
});

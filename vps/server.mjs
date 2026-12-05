import {createServer} from 'node:http';
import {createReadStream, existsSync, readFileSync} from 'node:fs';
import {mkdir, realpath, stat, writeFile} from 'node:fs/promises';
import {join, resolve, isAbsolute, relative, sep, extname} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {randomBytes, randomUUID} from 'node:crypto';
import {database, digest, hashPassword, passwordOK, transaction, getActive, activate} from './store.mjs';
import {esc, markdown, notePath, canonicalPath, injectComments, appendNewListing, articleShell, patchIndex} from './render.mjs';

const files = fileURLToPath(new URL('./public/', import.meta.url));
const MIME = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json',
  '.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml',
  '.webp':'image/webp','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.gif':'image/gif',
  '.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.ogg':'audio/ogg','.mp3':'audio/mpeg'
};
const roots = new Set(['2025','2026','about','archives','categories','css','ginka-pack','ginka','images','js','links','page','tags','vendor']);
const loose = new Set(['index.html','404.html','article-index.json','atom.xml','baidusitemap.xml','manifest.webmanifest','music.json','robots.txt','search.xml','site-version.json','sitemap.xml','sw.js']);
const shellAssets = '<link rel="stylesheet" href="/_ginka/site.css"><script type="module" src="/_ginka/comments.mjs"></script>';
const LIMIT = 6 * 1024 * 1024;
const COOKIE = 'ginka_admin';
const TTL = 8 * 60 * 60;
const adminCsp = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
const err = (status,message) => Object.assign(new Error(message),{status});
const inside = (root,file) => {
  const p=relative(root,file);
  return p!==''&&!isAbsolute(p)&&p!=='..'&&!p.startsWith('..'+sep);
};
const requireObject = v => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw err(400,'数据格式无效。');
  return v;
};
function str(value,min,max) {
  if (typeof value !== 'string') throw err(400,'填写项格式无效。');
  const s=value.trim();
  if(s.length<min||s.length>max||/[\0-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s)) throw err(400,'字段长度或字符无效。');
  return s;
}
async function readBytes(req,max) {
  const declared = Number(req.headers['content-length'] ?? 0);
  if (!Number.isFinite(declared) || declared>max) throw err(413,'文件或内容太大。');
  let size=0;
  const chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if (size>max) throw err(413,'文件或内容太大。');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks,size);
}
async function readJson(req,max=16_384) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']??'')) throw err(415,'只接受 JSON。');
  const input=await readBytes(req,max);
  try { return requireObject(JSON.parse(input.toString('utf8'))); } catch { throw err(400,'JSON 格式无效。'); }
}
function send(res,status,data,type='text/html; charset=utf-8',headers={}) {
  res.writeHead(status,{'Content-Type':type,'Content-Length':Buffer.byteLength(data),'Cache-Control':'no-store',...headers});
  res.end(res.req.method==='HEAD'?undefined:data);
}
const json=(res,status,data)=>send(res,status,JSON.stringify(data),'application/json; charset=utf-8');
function uploadExt(b) {
  if (b.length>24&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.toString('ascii',12,16)==='IHDR')return 'png';
  if (b.length>16&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff&&b.at(-2)===0xff&&b.at(-1)===0xd9)return 'jpg';
  if (b.length>20&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'&&b.readUInt32LE(4)+8===b.length)return 'webp';
  return null;
}
function dated(a) {return a.date.slice(0,10);}
function searchEntry(a) {
  return '<entry><title>'+esc(a.title)+'</title><url>'+notePath(a.slug)+'</url><content>'+esc(a.body)+'</content><date>'+dated(a)+'</date><tags></tags></entry>';
}

export async function createApp(options) {
  if (!/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(options.passwordHash??'')) throw new Error('GINKA_ADMIN_HASH missing or malformed');
  const origin = new URL(options.origin);
  if (origin.origin!==options.origin || (origin.protocol!=='https:' && !['127.0.0.1','localhost','[::1]'].includes(origin.hostname))) throw new Error('Use a canonical HTTPS origin (HTTP on loopback only).');
  const base = await realpath(options.base);
  const dataDir = resolve(options.data);
  if (base===dataDir || inside(base,dataDir) || inside(dataDir,base)) throw new Error('Public base and private data must be separate directories.');
  const mandatory = async name => {
    const p=await realpath(join(base,name));
    if (!inside(base,p)) throw new Error('Invalid website base.');
    return readFileSync(p,'utf8');
  };
  const baseIndex = JSON.parse(await mandatory('article-index.json'));
  const oldPaths = new Set(baseIndex.map(a => canonicalPath(a.url)));
  if (!baseIndex.length || oldPaths.has(null) || oldPaths.size!==baseIndex.length || [...oldPaths].some(route=>route.startsWith('/notes/'))) throw new Error('Invalid article inventory.');
  const example = (await Promise.all([...oldPaths].slice(0,1).map(p=>mandatory(decodeURIComponent(p).slice(1)+'index.html'))))[0];
  await mandatory('index.html');await mandatory('404.html');await mandatory('search.xml');
  const oldCommentPages=new Set(oldPaths);
  if(existsSync(join(base,'about','index.html'))&&
      (await mandatory('about/index.html')).includes('class="comments giscus-container"'))oldCommentPages.add('/about/');
  if (!example.includes('post-block')) throw new Error('Expected a GINKA Pages article template.');
  const db = database(dataDir);
  const uploadDir=join(dataDir,'uploads');
  await mkdir(uploadDir,{recursive:true,mode:0o700});
  const limits=new Map();
  function allow(key,max,windowMs) {
    const now=Date.now();
    if(limits.size>=8192){for(const [id,v] of limits)if(v.until<=now)limits.delete(id);}
    if(!limits.has(key)&&limits.size>=8192)throw err(429,'请求太频繁，请稍后重试。');
    let t=limits.get(key);
    if(!t||t.until<=now){t={n:0,until:now+windowMs};limits.set(key,t);}
    if(++t.n>max)throw err(429,'请求太频繁，请稍后重试。');
  }
  const activePointer=db.prepare("SELECT v FROM settings WHERE k='active'");
  const readArticleVersion=db.prepare('SELECT * FROM article_versions WHERE id=? AND version=?');
  let articleCache;
  const active = () => {
    const id=Number(activePointer.get().v);
    if(articleCache?.id===id)return articleCache;
    const row=getActive(db);
    const articles=JSON.parse(row.snapshot).map(({id,version})=>readArticleVersion.get(id,version));
    if(articles.some(a=>!a))throw new Error('Incomplete article release.');
    const publishedImages=new Set(articles.flatMap(a=>[...a.html.matchAll(/\bsrc="\/uploads\/([a-f0-9]{64}\.(?:png|jpg|webp))"/g)].map(match=>match[1])));
    articleCache={...row,articles,publishedImages};
    return articleCache;
  };
  const existsIn = (path,version) => Boolean(path && (oldCommentPages.has(path) || version.articles.some(a=>notePath(a.slug)===path)));
  const secure = origin.protocol==='https:' ? '; Secure':'';
  const cookie=(res,value,age)=>res.setHeader('Set-Cookie',COOKIE+'='+value+'; Path=/; Max-Age='+age+'; HttpOnly; SameSite=Strict'+secure);
  const sessionToken=req=>req.headers.cookie?.match(/(?:^|;\s*)ginka_admin=([a-f0-9]{64})(?:;|$)/)?.[1];
  function admin(req) {
    const token=sessionToken(req);
    if (!token||!db.prepare('SELECT 1 FROM sessions WHERE digest=? AND expires>?').get(digest(token),Date.now())) throw err(401,'请先登录。');
    return token;
  }
  const pub = a => ({title:a.title,url:notePath(a.slug),description:a.summary,date:dated(a),tags:[]});
  function releaseIdVersion(row) { return {id:row.id,created:row.created,label:row.label}; }
  const addToHead = html => html.replace('</head>',shellAssets+'</head>');
  async function api(req,res,url){
    const p=url.pathname,m=req.method, ip=options.trustProxy&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)?(req.headers['x-real-ip']??req.socket.remoteAddress):req.socket.remoteAddress;
    if(m==='POST'&&req.headers.origin!==origin.origin)throw err(403,'来源不匹配。');
    if(p==='/api/health'&&m==='GET')return json(res,200,{ok:true});
    if(p==='/api/admin/login'&&m==='POST'){
      allow('login:'+ip,8,15*60_000);
      const input=await readJson(req,4096);
      if(!passwordOK(input.password,options.passwordHash))throw err(401,'密码不正确。');
      const token=randomBytes(32).toString('hex');
      db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
      const previous=sessionToken(req);
      if(previous)db.prepare('DELETE FROM sessions WHERE digest=?').run(digest(previous));
      db.prepare('INSERT INTO sessions VALUES(?,?)').run(digest(token),Date.now()+TTL*1000);
      cookie(res,token,TTL);
      return json(res,200,{ok:true});
    }
    if(p==='/api/comments'&&(m==='GET'||m==='POST')){
      if(m==='GET'){
        const route=canonicalPath(url.searchParams.get('path'));
        if(!existsIn(route,active()))throw err(404,'文章不存在。');
        const before=Number(url.searchParams.get('before')??Number.MAX_SAFE_INTEGER);
        if(!Number.isSafeInteger(before)||before<1)throw err(400,'分页参数无效。');
        const rows=db.prepare("SELECT id,name,body,created FROM comments WHERE path=? AND status='visible' AND id<? ORDER BY id DESC LIMIT 31").all(route,before);
        const page=rows.slice(0,30);
        return json(res,200,{comments:page,next:rows.length>30?page.at(-1).id:null});
      }
      allow('comments:'+ip,5,10*60_000);
      const input=await readJson(req,16_384),route=canonicalPath(input.path);
      if(!existsIn(route,active()))throw err(404,'文章不存在。');
      if(input.website)return json(res,202,{pending:true});
      db.prepare("INSERT INTO comments(path,name,body,created,status) VALUES(?,?,?,?,'pending')").run(route,str(input.name,1,40),str(input.body,1,2000),new Date().toISOString());
      return json(res,202,{pending:true});
    }
    if(!p.startsWith('/api/admin/'))throw err(404,'接口不存在。');
    const token=admin(req);
    if(p==='/api/admin/logout'&&m==='POST'){db.prepare('DELETE FROM sessions WHERE digest=?').run(digest(token));cookie(res,'',0);return json(res,200,{ok:true});}
    if(p==='/api/admin/dashboard'&&m==='GET'){
      const release=active();
      const drafts=db.prepare('SELECT id,slug,title,summary,date,version FROM drafts ORDER BY date DESC,id DESC LIMIT 500').all();
      const releases=db.prepare('SELECT id,created,label FROM releases ORDER BY id DESC LIMIT 100').all();
      const comments=db.prepare("SELECT * FROM comments ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END,id DESC LIMIT 200").all();
      return json(res,200,{drafts,releases,comments,active:release.id,published:release.articles.map(a=>a.slug)});
    }
    if(p==='/api/admin/draft'&&m==='GET'){
      const draft=db.prepare('SELECT * FROM drafts WHERE id=?').get(url.searchParams.get('id')??'');
      if(!draft)throw err(404,'草稿不存在。');
      return json(res,200,draft);
    }
    if(p==='/api/admin/draft'&&m==='POST'){
      const q=await readJson(req,280_000);
      const id=q.id==null?randomUUID():str(q.id,36,36),slug=str(q.slug,2,64);
      if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw err(400,'地址仅用小写英文、数字和连字符。');
      const title=str(q.title,1,120),summary=str(q.summary,0,220),body=str(q.body,1,40_000);
      const previous=db.prepare('SELECT * FROM drafts WHERE id=?').get(id);
      if(q.id!=null&&!previous)throw err(404,'草稿不存在。');
      if(previous&&q.version!==previous.version)throw err(409,'这篇草稿已在另一处修改，请重新打开后再保存。');
      if(previous&&previous.slug!==slug)throw err(400,'保存后不能更改地址，以保护历史链接和评论。');
      if(!previous&&db.prepare('SELECT 1 FROM drafts WHERE slug=?').get(slug))throw err(409,'该地址已存在。');
      if(!previous&&db.prepare('SELECT count(*) AS count FROM drafts').get().count>=500)throw err(409,'已达到 500 篇草稿上限。');
      const version=(previous?.version??0)+1,date=previous?.date??new Date().toISOString();
      if(previous)db.prepare('UPDATE drafts SET title=?,summary=?,body=?,version=? WHERE id=?').run(title,summary,body,version,id);
      else db.prepare('INSERT INTO drafts VALUES(?,?,?,?,?,?,?)').run(id,slug,title,summary,body,version,date);
      return json(res,previous?200:201,{id,slug,title,summary,body,version,date});
    }
    if(p==='/api/admin/preview'&&m==='POST'){
      const q=await readJson(req,280_000);
      return json(res,200,{html:markdown(str(q.body,1,40_000))});
    }
    if(p==='/api/admin/upload'&&m==='POST'){
      allow('upload:'+digest(token),20,60_000);
      const bytes=await readBytes(req,LIMIT), ext=uploadExt(bytes);
      if(!ext)throw err(415,'只接收 PNG、JPEG、WebP 图片（不超过 6 MB）。');
      const name=digest(bytes)+'.'+ext;
      try{await writeFile(join(uploadDir,name),bytes,{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;}
      return json(res,201,{url:'/uploads/'+name});
    }
    if(p==='/api/admin/publish'&&m==='POST'){
      const q=await readJson(req,4096),id=str(q.id,36,36);
      const a=db.prepare('SELECT * FROM drafts WHERE id=?').get(id);
      if(!a)throw err(404,'草稿不存在。');
      if(q.version!==a.version)throw err(409,'草稿已变化，请重新打开后再发布。');
      a.html=markdown(a.body);
      const release=transaction(db,()=>{
        const previous=active();
        if(previous.articles.some(item=>item.id===id&&item.version===a.version))throw err(409,'这版草稿已经发布。');
        const items=[a,...previous.articles.filter(item=>item.slug!==a.slug)];
        // Render the public entry and indexes before changing the live pointer.
        const probe=articleShell(example,a,origin.origin);
        if(!probe.includes('class="post-title"')||!probe.includes(notePath(a.slug)))throw err(500,'构建校验失败。');
        searchEntry(a);
        db.prepare('INSERT OR IGNORE INTO article_versions(id,version,slug,title,summary,body,date,html) VALUES(?,?,?,?,?,?,?,?)')
          .run(a.id,a.version,a.slug,a.title,a.summary,a.body,a.date,a.html);
        const date=new Date().toISOString(),label=a.title;
        const keys=items.map(({id,version})=>({id,version}));
        const releaseId=Number(db.prepare('INSERT INTO releases(created,label,snapshot) VALUES(?,?,?)').run(date,label,JSON.stringify(keys)).lastInsertRowid);
        activate(db,releaseId);
        return {id:releaseId,created:date,label};
      });
      return json(res,201,{release,url:notePath(a.slug)});
    }
    if(p==='/api/admin/rollback'&&m==='POST'){
      const q=await readJson(req,4096),id=q.id;
      if(!Number.isSafeInteger(id)||id<1)throw err(400,'版本无效。');
      const release=transaction(db,()=>{
        const row=db.prepare('SELECT id,created,label FROM releases WHERE id=?').get(id);
        if(!row)throw err(404,'版本不存在。');
        activate(db,id);
        return row;
      });
      return json(res,200,{release});
    }
    if(p==='/api/admin/comment'&&m==='POST'){
      const q=await readJson(req,4096);
      if(!Number.isSafeInteger(q.id)||!['visible','hidden','pending'].includes(q.status))throw err(400,'状态无效。');
      const item=db.prepare('SELECT path FROM comments WHERE id=?').get(q.id);
      if(!item)throw err(404,'评论不存在。');
      if(q.status==='visible'&&!existsIn(item.path,active()))throw err(409,'文章尚未发布。');
      db.prepare('UPDATE comments SET status=? WHERE id=?').run(q.status,q.id);
      return json(res,200,{ok:true});
    }
    throw err(404,'接口不存在。');
  }

  async function serve(req,res) {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    if(!req.url?.startsWith('/')||req.url.startsWith('//')||req.url.length>4096)throw err(400,'请求地址无效。');
    const url=new URL(req.url,origin);
    if(url.pathname.startsWith('/api/'))return api(req,res,url);
    if(!['GET','HEAD'].includes(req.method))throw err(405,'不支持该请求。');
    const route=canonicalPath(url.pathname);
    if(!route)throw err(404,'找不到此页面。');
    if(route==='/admin/'){
      return send(res,200,readFileSync(join(files,'admin.html')),'text/html; charset=utf-8',{'Content-Security-Policy':adminCsp,'X-Robots-Tag':'noindex'});
    }
    if(url.pathname==='/_ginka/admin.mjs'||url.pathname==='/_ginka/comments.mjs'||url.pathname==='/_ginka/site.css'){
      const name=url.pathname.slice('/_ginka/'.length);
      return send(res,200,readFileSync(join(files,name)),MIME[extname(name)]);
    }
    if(/^\/uploads\/[a-f0-9]{64}\.(?:png|jpg|webp)$/.test(url.pathname)){
      const name=url.pathname.split('/').at(-1);
      const isPublished=active().publishedImages.has(name);
      if(!isPublished){try{admin(req);}catch{throw err(404,'找不到图片。');}}
      try{return send(res,200,readFileSync(join(uploadDir,name)),MIME[extname(name)],
        {'Cache-Control':isPublished?'public,max-age=300':'private,no-store'});}
      catch(e){if(e.code==='ENOENT')throw err(404,'找不到图片。');throw e;}
    }
    const version=active(),items=version.articles;
    if(route==='/notes/'){
      const listing=appendNewListing('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>新增笔记 | GINKA</title></head><body><main id="main-content" class="main-inner vps-notes-index"><a href="/">首页</a><p>在后台发布的文章。</p></main></body></html>',items);
      return send(res,200,addToHead(listing));
    }
    const selected = route.startsWith('/notes/') ? items.find(a=>notePath(a.slug)===route):null;
    if(selected)return send(res,200,addToHead(injectComments(articleShell(example,selected,origin.origin),route,options.localComments)));
    if(url.pathname==='/article-index.json')return json(res,200,[...items.map(pub),...baseIndex]);
    if(url.pathname==='/site-version.json'){
      const metadata=JSON.parse(await mandatory('site-version.json'));
      return json(res,200,{...metadata,version:String(metadata.version??metadata.source??"base")+"-vps-"+version.id,articles:baseIndex.length+items.length,vpsRelease:version.id});
    }
    if(url.pathname==='/search.xml')return send(res,200,patchIndex(await mandatory('search.xml'),items,'</search>',searchEntry),MIME['.xml']);
    if(url.pathname==='/sitemap.xml'||url.pathname==='/baidusitemap.xml'){
      return send(res,200,patchIndex(await mandatory(url.pathname.slice(1)),items,'</urlset>',a=>'<url><loc>'+esc(origin.origin+notePath(a.slug))+'</loc><lastmod>'+dated(a)+'</lastmod></url>'),MIME['.xml']);
    }
    if(url.pathname==='/atom.xml')return send(res,200,patchIndex(await mandatory('atom.xml'),items,'</feed>',a=>'<entry><id>'+esc(origin.origin+notePath(a.slug))+'</id><title>'+esc(a.title)+'</title><link href="'+esc(origin.origin+notePath(a.slug))+'"/><updated>'+esc(a.date)+'</updated><summary>'+esc(a.summary)+'</summary></entry>'),MIME['.xml']);
    let name = decodeURIComponent(url.pathname).slice(1);
    const first = name.split('/')[0];
    if(name && !roots.has(first)&&!/^20\d\d$/.test(first)&&!loose.has(name))return send(res,404,await mandatory('404.html'));
    if(name.startsWith('ginka-pack/')&&!name.startsWith('ginka-pack/art/')&&!name.startsWith('ginka-pack/voice/'))return send(res,404,await mandatory('404.html'));
    if(name==='ginka/index.html'||name==='ginka/')return send(res,404,await mandatory('404.html'));
    if(!name||name.endsWith('/'))name+='index.html';
    let file;
    try{
      file=await realpath(join(base,name));
      if(!inside(base,file))return send(res,404,await mandatory('404.html'));
      const info=await stat(file);
      if(info.isDirectory()){res.writeHead(308,{Location:url.pathname+'/'+url.search,'Cache-Control':'no-store'});return res.end();}
      if(!info.isFile()||!MIME[extname(file).toLowerCase()])return send(res,404,await mandatory('404.html'));
      if(extname(file)==='.html'){
        let html=readFileSync(file,'utf8');
        if(route==='/'||route==='/archives/')html=appendNewListing(html,items);
        if(oldCommentPages.has(route))html=injectComments(html,route,options.localComments,true);
        return send(res,name==='404.html'?404:200,addToHead(html));
      }
      if(name==='sw.js'){
        const body=readFileSync(file,'utf8').replace("url.pathname.includes('/api/')",
          "url.pathname.includes('/api/') || url.pathname.startsWith('/admin') || url.pathname.startsWith('/_ginka/') || url.pathname.startsWith('/notes/')");
        return send(res,200,body,MIME['.js'],{'Cache-Control':'no-cache'});
      }
      res.writeHead(200,{'Content-Type':MIME[extname(file).toLowerCase()],'Content-Length':info.size,'Cache-Control':name==='sw.js'?'no-cache':'public,max-age=300'});
      if(req.method==='HEAD')return res.end();
      return createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    }catch(e){if(e.code==='ENOENT'||e.code==='ENOTDIR')return send(res,404,await mandatory('404.html'));throw e;}
  }
  const server=createServer({requestTimeout:20_000,headersTimeout:10_000,maxHeaderSize:8192},(req,res)=>serve(req,res).catch(e=>{
    if(res.headersSent){res.destroy();return;}
    if(!e.status)console.error(e);
    json(res,e.status??500,{error:e.status?e.message:'服务暂时不可用。'});
  }));
  server.on('close',()=>db.close());
  return server;
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  if(process.argv[2]==='hash-password'){
    try{console.log(hashPassword(readFileSync(0,'utf8').trimEnd()));}catch(error){console.error(error.message);process.exitCode=1;}
  }else{
    for(const k of ['GINKA_BASE','GINKA_DATA','GINKA_ORIGIN','GINKA_ADMIN_HASH']){
      if(!process.env[k])throw new Error('Missing '+k);
    }
    const port=Number(process.env.PORT??4176),server=await createApp({
      base:process.env.GINKA_BASE,data:process.env.GINKA_DATA,origin:process.env.GINKA_ORIGIN,
      passwordHash:process.env.GINKA_ADMIN_HASH,localComments:process.env.GINKA_LOCAL_COMMENTS==='1',
      trustProxy:process.env.GINKA_TRUST_PROXY==='1'
    });
    server.listen(port,'127.0.0.1',()=>console.log('GINKA backend listening on 127.0.0.1:'+port));
  }
}

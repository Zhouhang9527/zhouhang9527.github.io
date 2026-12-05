const $ = id=>document.getElementById(id);
const text=(node,value)=>{node.textContent=value;return node;};
const el=(tag,label)=>text(document.createElement(tag),label);
const message=(value,fail=false)=>{text($('message'),value);$('message').dataset.error=String(fail);};
let selected=null, changed=false, locked=false, dashboard;
function action(label,run){
  const button=el('button',label);button.type='button';
  button.onclick=()=>perform(run);
  return button;
}
async function api(path,method='GET',body,content='application/json'){
  const opts={method,headers:{}};
  if(method==='POST'){opts.headers['Content-Type']=content;opts.body=content==='application/json'?JSON.stringify(body??{}):body;}
  const response=await fetch('/api/admin/'+path,opts);
  const payload=await response.json();
  if(!response.ok)throw Object.assign(new Error(payload.error??'请求失败。'),{status:response.status});
  return payload;
}
async function perform(task){
  if(locked)return;
  locked=true;
  try{await task();}
  catch(e){
    if(e.status===401&& !$('workspace').hidden)show(false);
    message(e.message,true);
  }finally{locked=false;}
}
function show(logged){
  $('login').hidden=logged;$('workspace').hidden=!logged;$('logout').hidden=!logged;
  if(!logged){selected=null;changed=false;$('draft-form').reset();$('preview-body').replaceChildren();$('password').focus();}
}
function syncPublish(){$('publish').disabled=!selected||changed;}
function assign(data){
  selected=data;
  for(const key of ['title','slug','summary','body'])$(key).value=data?.[key]??'';
  $('slug').readOnly=!!data;
  $('preview-section').hidden=true;$('preview-body').replaceChildren();
  changed=false;syncPublish();
  const publicLink=$('open-published'); publicLink.hidden=!data||!dashboard?.published.includes(data.slug);
  if(!publicLink.hidden)publicLink.href='/notes/'+encodeURIComponent(data.slug)+'/';
}
const statusLabel={visible:'已公开',pending:'待审核',hidden:'已隐藏'};
async function load(){
  dashboard=await api('dashboard');show(true);
  const drafts=$('draft-list');drafts.replaceChildren();
  for(const d of dashboard.drafts){
    const row=el('li','');row.append(action(d.title,async()=>{
      if(changed&&!confirm('放弃尚未保存的更改？'))return;
      assign(await api('draft?id='+encodeURIComponent(d.id)));message('');
    }));drafts.append(row);
  }
  const releases=$('release-list');releases.replaceChildren();
  for(const r of dashboard.releases){
    const row=el('li','');row.append(el('span','#'+r.id+' '+r.label));
    if(r.id===dashboard.active)row.append(el('small',' 当前版本'));
    else row.append(action('切回',async()=>{
      if(!confirm('将站点切换到此版本？草稿和评论不会被删除。'))return;
      await api('rollback','POST',{id:r.id});await load();message('已切换到版本 #'+r.id+'。');
    }));
    releases.append(row);
  }
  const moderation=$('moderation-list');moderation.replaceChildren();
  if(!dashboard.comments.length)moderation.append(el('p','暂无评论。'));
  for(const c of dashboard.comments){
    const item=el('article',''), head=el('header',''),link=el('a',c.path);
    link.href=c.path;head.append(el('strong',c.name),el('small',statusLabel[c.status]+' · '+new Date(c.created).toLocaleString()),link);item.append(head,el('p',c.body));
    const buttons=el('div','');buttons.className='vps-actions';
    for(const [status,label] of [['visible','公开'],['hidden','隐藏'],['pending','退回审核']]){
      if(c.status===status)continue;
      buttons.append(action(label,async()=>{await api('comment','POST',{id:c.id,status});await load();message('评论状态已更新。');}));
    }
    item.append(buttons);moderation.append(item);
  }
  if(selected)$('open-published').hidden=!dashboard.published.includes(selected.slug);
}
$('login-form').onsubmit=e=>{e.preventDefault();perform(async()=>{
  const password=$('password').value;
  try{await api('login','POST',{password});await load();assign(null);message('已登录。');}
  finally{$('password').value='';}
});};
$('logout').onclick=()=>perform(async()=>{await api('logout','POST');show(false);message('已退出。');});
$('refresh-comments').onclick=()=>perform(async()=>{await load();message('已刷新评论。');});
$('new-draft').onclick=()=>{if(changed&&!confirm('放弃尚未保存的更改？'))return;assign(null);$('title').focus();message('');};
$('draft-form').oninput=()=>{changed=true;syncPublish();};
$('draft-form').onsubmit=e=>{e.preventDefault();perform(async()=>{
  const fields={};for(const key of ['title','slug','summary','body'])fields[key]=$(key).value;
  const draft=await api('draft','POST',{...fields,id:selected?.id,version:selected?.version});
  assign(draft);await load();message('草稿已保存。');
});};
$('preview').onclick=()=>perform(async()=>{
  const result=await api('preview','POST',{body:$('body').value});
  $('preview-body').innerHTML=result.html;
  $('preview-section').hidden=false;
});
$('publish').onclick=()=>perform(async()=>{
  if(!selected||changed||!confirm('发布这版草稿？'))return;
  const result=await api('publish','POST',{id:selected.id,version:selected.version});
  await load();
  $('open-published').href=result.url;$('open-published').hidden=false;
  message('已发布，版本 #'+result.release.id+'。');
});
$('upload').onchange=()=>perform(async()=>{
  const file=$('upload').files[0];if(!file)return;
  try{
    const {url}=await api('upload','POST',file,file.type||'application/octet-stream');
    const target=$('body'),start=target.selectionStart,end=target.selectionEnd;
    target.setRangeText('\n![图片]('+url+')\n',start,end,'end');
    changed=true;syncPublish();target.focus();message('图片已插入草稿。');
  }finally{$('upload').value='';}
});
window.addEventListener('beforeunload',e=>{if(changed){e.preventDefault();e.returnValue='';}});
load().then(()=>assign(null)).catch(e=>{show(false);if(e.status!==401)message(e.message,true);});

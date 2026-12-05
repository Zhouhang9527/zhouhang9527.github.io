function init(){
  for(const panel of document.querySelectorAll('[data-local-comments]:not([data-bound])')){
    panel.dataset.bound='true';
    const list=panel.querySelector('.vps-comment-list'),form=panel.querySelector('form'),status=form.querySelector('[role=status]');
    let before=null,busy=false;
    const node=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
    const action=(label,fn)=>{const b=node('button',label);b.type='button';b.onclick=fn;return b;};
    async function load(reset=false){
      if(busy)return;busy=true;
      try{
        const query=new URLSearchParams({path:panel.dataset.localComments});
        if(!reset&&before)query.set('before',String(before));
        const response=await fetch('/api/comments?'+query.toString());
        const data=await response.json();
        if(!response.ok)throw new Error(data.error??'评论加载失败。');
        list.querySelector('[data-more]')?.remove();
        if(reset)list.replaceChildren();
        if(!data.comments.length&&reset)list.append(node('p','暂无评论。'));
        for(const c of data.comments){
          const article=node('article',''),heading=node('header',''),when=node('time',new Date(c.created).toLocaleString());
          when.dateTime=c.created;heading.append(node('strong',c.name),when);
          article.append(heading,node('p',c.body));list.append(article);
        }
        before=data.next;
        if(before){const more=action('更多评论',()=>load());more.dataset.more='';list.append(more);}
      }catch(e){if(reset)list.replaceChildren(node('p',e.message),action('重试',()=>load(true)));else status.textContent=e.message;}
      finally{busy=false;}
    }
    form.addEventListener('submit',async e=>{
      e.preventDefault();const button=form.querySelector('button[type=submit]');
      if(button.disabled)return;
      button.disabled=true;status.textContent='正在提交…';
      try{
        const values=Object.fromEntries(new FormData(form));
        const response=await fetch('/api/comments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,path:panel.dataset.localComments})});
        const result=await response.json();
        if(!response.ok)throw new Error(result.error??'提交失败。');
        form.reset();status.textContent='已提交，审核后显示。';
      }catch(error){status.textContent=error.message;}
      finally{button.disabled=false;}
    });
    load(true);
  }
}
init();
document.addEventListener('pjax:complete',init);

// Preview-only, delegated so legacy in-site navigation can replace the widget safely.
document.addEventListener('toggle',event=>{
 const host=event.target;
 if(!(host instanceof HTMLDetailsElement)||!host.matches('[data-ginka-inline]'))return;
 const mount=host.querySelector('[data-ginka-mount]');
 if(!host.open){mount.replaceChildren();return;}
 if(mount.querySelector('iframe'))return;
 const frame=document.createElement('iframe');
 frame.title='银花原作对白';frame.src='/ginka/?embed=1';
 frame.style.cssText='display:block;width:100%;height:610px;border:0;background:transparent;';
 mount.append(frame);
},true);
window.addEventListener('message',event=>{
 if(event.origin!==location.origin||event.data?.type!=='ginka:size')return;
 const frame=[...document.querySelectorAll('[data-ginka-inline] iframe')].find(i=>i.contentWindow===event.source);
 if(!frame||!Number.isFinite(event.data.height))return;
 frame.style.height=Math.max(120,Math.min(2400,event.data.height))+'px';
});

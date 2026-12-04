// Make deferred controls usable without requiring the visitor to start playback.
const root=document.getElementById('music-player');
const cover=root?.querySelector('#music-cover img');
if(cover){
 const sync=()=>cover.toggleAttribute('data-cover-ready',Boolean(cover.getAttribute('src')&&cover.currentSrc===cover.src&&cover.complete&&cover.naturalWidth>0));
 cover.addEventListener('load',sync);cover.addEventListener('error',sync);
 new MutationObserver(sync).observe(cover,{attributes:true,attributeFilter:['src','srcset']});
 sync();
}
const list=root?.querySelector('#music-playlist-panel'),listToggle=root?.querySelector('#music-playlist-toggle');
if(list&&listToggle){
 const syncList=()=>listToggle.setAttribute('aria-expanded',String(list.classList.contains('is-open')));
 new MutationObserver(syncList).observe(list,{attributes:true,attributeFilter:['class']});
 syncList();
 window.addEventListener('sidebar:hide',()=>{
  if(list.classList.contains('is-open')&&window.__ginkaMusicBooted)listToggle.click();
 });
}
let launching=false;
root?.addEventListener('click',event=>{
 const button=event.target.closest('#music-playlist-toggle,#music-next,#music-play-mode-toggle,#music-volume-toggle');
 if(!button||window.__ginkaMusicBooted||typeof window.GINKA_LOAD_MUSIC!=='function')return;
 event.preventDefault();
 if(launching)return;
 launching=true;
 window.GINKA_LOAD_MUSIC().then(()=>button.click()).catch(()=>{}).finally(()=>{launching=false;});
},true);

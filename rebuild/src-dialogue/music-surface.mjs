// Make deferred controls usable without requiring the visitor to start playback.
const root=document.getElementById('music-player');
const cover=root?.querySelector('#music-cover img');
if(cover){
 const sync=()=>cover.toggleAttribute('data-cover-ready',cover.complete&&cover.naturalWidth>0);
 cover.addEventListener('load',sync);cover.addEventListener('error',sync);
 new MutationObserver(sync).observe(cover,{attributes:true,attributeFilter:['src','srcset']});
 sync();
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

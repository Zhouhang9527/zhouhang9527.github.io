const key='ginka-portrait-preference-v1';
export function validPortrait(value){
 return value&&/^(child|adult)$/.test(value.form)&&/^(main|after|promo|extra)$/.test(value.period)&&/^d[1-8]$/.test(value.dress);
}
export function getPortrait(){
 try{const data=JSON.parse(localStorage.getItem(key)??'null');return validPortrait(data)?data:null;}catch{return null;}
}
export function setPortrait(form,period,dress){
 const value={form,period,dress};if(!validPortrait(value))return;
 try{localStorage.setItem(key,JSON.stringify(value));}catch{}
}
export const portraitKey=({form,period,dress})=>form+'-'+period+'-'+dress;

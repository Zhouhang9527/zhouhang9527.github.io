// Edition boundaries follow recovered scene families. Do not pool unknown scenarios.
export const periods={'main':'主线','after':'后日谈','promo':'发售特典','extra':'额外场景'};
export function scenePeriod(scene){
 if(/^pro_[\da-z]+\.ks$/i.test(scene??''))return 'promo';
 const n=/^scn(\d{3})\.ks$/i.exec(scene??'');
 if(!n)return null;
 const id=+n[1];
 return id<100?'main':id<200?'after':id===903?'extra':null;
}
export function lookFor(pack,line,dress){
 const exact=pack.states[line.state];
 if(!exact)return null;
 if(exact.dress===dress)return exact;
 if(!line.period)return null;
 const choices=pack.looks?.[exact.form]?.[line.period]?.[dress]??[];
 const visual=choices.map(id=>pack.states[id]).filter(Boolean);
 const same=visual.filter(s=>s.face===exact.face);
 return same.find(s=>s.pose===exact.pose)??same[0]??
  visual.find(s=>s.pose===exact.pose&&s.face==='眉1:目1:口1:頬0')??
  visual.find(s=>s.face==='眉1:目1:口1:頬0')??visual[0]??null;
}

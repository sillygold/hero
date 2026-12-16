// 동일한 아홉 번의 정산에서 능력치 포인트를 분배한다. OVR은 세 능력치의 반올림 평균.
window.Dev762=(()=>{
 const keys=[['mech','maxMech'],['macro','maxMacro'],['team','maxTeam']];
 function grow(t,p,j,starter,win=false){
  if(p.ovr>=p.pot)return false;
  const base=p.age<=19?1.21:p.age<=23?.94:p.age<=26?.53:.18;
  const plan=Care.current.get(p),goal=plan?.goal||p.training?.goal;
  const focus=goal==='basic'||goal==='position';
  const load=j?(win?1:.94):starter?1:.88;
  const effort=goal==='rest'?.84:focus?1:.9;
  const rate=base*load*effort*(p.ovr>=90?.7:p.ovr>=82?.88:1)*Club.growth(t,p,j);
  let n=Math.floor(rate),left=rate-n;
  if(j){
   p.acadExp=(p.acadExp||0)+Math.round(rate*50);
   n=Math.floor(p.acadExp/100);p.acadExp%=100;left=rate/2
  }
  if(Math.random()<left)n++;
  const start=p.ovr;
  while(n-->0&&p.ovr<p.pot){
   const free=keys.filter(([k,m])=>p[k]<p[m]);if(!free.length)break;
   const [k]=Care.target(p,free,free[Math.floor(Math.random()*free.length)]);
   p[k]++;p.ovr=Math.round((p.mech+p.macro+p.team)/3)
  }
  return p.ovr!==start
 }
 function fit(s,p,h){
  let x=0;for(const ch of p.id+'|'+h.id)x=(x*31+ch.charCodeAt(0))>>>0;
  const patch=s.patchNotes?.at(-1),c=patch?.changes?.find(c=>c.heroId===h.id);
  // A player can prefer a recently trained alternative, but never receives combat stats.
  const v=Mastery.value(p,h.id),student=v>=40&&v<90&&x%3===0;
  return x%9-4+(student?Math.min(10,(v-35)/2):0)+(c?c.type==='buff'?3:-3:0)+(patch?.newHeroId===h.id?4:0)
 }
 function study(s,p,pool){
  const v=h=>Mastery.value(p,h.id);
  const main=p.most.some(id=>Mastery.value(p,id)>=85);
  const added=new Set((s.patchNotes||[]).slice(-6).map(x=>x.newHeroId));
  const a=pool.filter(h=>v(h)<100);
  const score=h=>v(h)+fit(s,p,h)*2+(v(h)>=75&&v(h)<90?12:0);
  const best=hs=>hs.sort((a,b)=>score(b)-score(a))[0];
  // Keep two of nine dates for breadth, use the others to finish A/S/SS.
  if(main&&(s.league?s.week%8===0:s.week%4===0)){
   const alt=best(a.filter(h=>added.has(h.id)&&v(h)<75))||best(a.filter(h=>v(h)<75));
   if(alt)return alt
  }
  const near=a.filter(h=>v(h)>=87&&v(h)<90||v(h)>=96);
  return best(near.length?near:a)
 }
 const members=s=>s.roster.concat(s.academyRoster);
 function begin(s){
  if(s.log762?.year!==s.season)s.log762={year:s.season,from:s.week,players:{},coaches:{},spent:0};
  const r=s.log762;
  for(const p of members(s))r.players[p.id]??={name:p.name,j:s.academyRoster.includes(p),ov:p.ovr,end:p.ovr,base:{...p.mastery},g:{},train:0,rest:0};
  for(const c of s.staff)r.coaches[c.id]??=[c.name,c.ovr,c.ovr]
 }
 function end(s,regular){
  begin(s);
  const r=s.log762,w=s.season*100+s.week,due=regular&&r.last!==w;
  for(const p of members(s)){
   const x=r.players[p.id];x.end=p.ovr;
   for(const [id,v] of Object.entries(p.mastery)){
    if(x.base[id]==null)x.base[id]=v;
    if(v>x.base[id])x.g[id]=[+(v-x.base[id]).toFixed(2),v>=100&&x.base[id]<100?2:v>=90&&x.base[id]<90?1:0]
   }
   if(due&&p.lastTraining?.week===w)x[p.lastTraining.goal==='rest'?'rest':'train']++
  }
  for(const c of s.staff)r.coaches[c.id][2]=c.ovr;
  if(due){r.last=w;const log=s.care?.reports?.[0];if(log?.week===w)r.spent+=log.spent}
 }
 function close(s){
  delete s.run762;
  if(!s.log762)return;
  end(s,false);const r=s.log762;
  for(const x of Object.values(r.players))delete x.base;
  (s.logs762??=[]).push(r);delete s.log762
 }
 return {grow,fit,study,begin,end,close}
})();

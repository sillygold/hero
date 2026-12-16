// Ratings guide drafting only. No team score enters combat.
window.Strategy75=(()=>{
 const D=GAME_DATA,X=Powers,db=X.db;
 const tags=['전열','엄호','순간 피해','지속 피해','광역','회복·방벽','제어','진입','공성'];
 function profile(h){
  const k=h.combat||h.kit,s=h.kit,cc=s?k.cc:k.qcc+k.rcc;
  return [h.hp/3400+(h.damageReduction||0),+(!!(k.shield||k.qs||k.rs))+.4*cc,
   s?0:k.q*k.r*h.atk/1850,h.atk*h.aspd/250,(k.qn+k.rn)*(s?0:.16),
   s?(k.q+k.qs)*k.qn+(k.r+k.rs)*k.rn:k.shield||0,cc,
   h.spd/120*(h.range<95?1:.25),h.aspd*h.atk*(h.basicBonus||1)*(h.range>=95?1:.75)/280];
 }
 const profiles=Object.fromEntries(D.HEROES.map(h=>[h.id,profile(h)]));
 const heroes=ids=>ids.map(i=>D.HERO_MAP[i]);
 const sum=team=>tags.map((_,j)=>team.reduce((n,h)=>n+profiles[h.id][j],0));
 const strengths=ids=>sum(heroes(ids)).map((v,i)=>[tags[i],v]).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]).join(' · ');
 function suggest(h,allies,enemies,level=3){
  const x=db[h.id];if(!level)return x.default;
  const a=sum(allies),b=sum(enemies);
  const fit=e=>{
   const d=e.op;
   let v=({d:b[5]+.45*b[0],heal:b[2]+b[4],sh:b[2]+b[7],cc:b[7]+b[3]*.35,guard:b[3],guardian:b[7]+b[2],recover:b[3]*.8,wall:b[2]+b[7]*.4,barrier:b[2]+b[4],clean:b[6]*1.2,cq:b[0]+b[3]*.45,cr:b[4]+b[5]})[d]||0;
   if(level>=2)v+=(e.c==='pack'?b[7]*.6:e.c==='stun'?a[6]:e.c==='far'?-b[7]*.25:e.c==='back'?enemies.filter(q=>q.range>=95).length*.4:0);
   return v;
  };
  return fit(x.list[2])===fit(x.list[3])?x.default:fit(x.list[2])>fit(x.list[3])?1:2;
 }
 function rating(p,h,own,opp,level){
  if(!level)return 0;
  const m=Mastery.value(p,h.id),a=sum(own),b=sum(opp),v=profiles[h.id];
  const synergy=v.reduce((n,k,i)=>n+k/(1+a[i]),0);
  const answer=v[1]*b[7]+v[3]*b[0]+v[4]*b[7]+v[6]*b[7]+v[7]*(b[5]+b[2])+.5*v[5]*b[4];
  const want=suggest(h,own,opp,level);
  return (m>=75?.6:0)+(m>=90?1:0)+(m>=100?.7:0)+
   level*(synergy*.23+answer*.14)+(m>=90&&want===X.selected(p,h.id)?level*.6:0)+
   (level===3&&own.length<2?(v[8]+v[0])*.65:0);
 }
 const week=s=>s.season*100+s.week;
 function set(s,p,id,choice){
  if(!db[id]||![1,2].includes(choice)||Mastery.value(p,id)<90||!s.unlockedHeroes.includes(id))return false;
  const prior=p.paths?.[id],limited=s.phase!=='transfer';
  if(prior&&(prior[0]===choice||limited&&prior[1]===week(s)))return false;
  (p.paths??={})[id]=[choice,prior&&limited?week(s):0];return true;
 }
 function plan(s,p,hid,ours,theirs){
  if(Mastery.value(p,hid)<90)return;
  set(s,p,hid,suggest(D.HERO_MAP[hid],heroes(ours.filter(x=>x!==hid)),heroes(theirs),App.getDiffConfig().level));
 }
 return {profiles,tags,strengths,suggest,rating,set,plan,heroes,week};
})();

// v7.4. Keep only totals, competition splits and season milestones.
// Line format: appearances, wins, kills, deaths, assists, MVP, damage, heal, shields.
window.History74=(()=>{
 const C=Club,ME='player',modes=['regular','playoff','masters'];
 const grades=['일반','우수','스타','레전드','전설'];
 const labels={up:'승격',down:'강등',worldMvp:'국제 MVP',po:'PO MVP',league:'리그 우승',world:'국제 우승',mvp:'정규 MVP',rookie:'신인왕',best:'포지션 최우수',final:'결승 MVP',growth:'최다 성장'};
 const points={up:5,down:0,worldMvp:12,po:8,league:15,world:30,mvp:12,rookie:5,best:6,final:8,growth:0};
 const blank=()=>Array(9).fill(0);
 function add(a,b){for(let i=0;i<b.length;i++)a[i]+=b[i];return a}
 const total=r=>Object.values(r.lines).reduce(add,blank());
 const times=(r,k)=>r.honors.filter(x=>x[1]===k).length;
 const teams=s=>[{id:ME,name:s.teamName,roster:[...s.roster,...s.academyRoster],staff:s.staff},...s.aiTeams,...(s.masters?.intlTeams||[])];
 const stats=()=>({season:{},coaches:{},signed:[],fees:[],champions:{},week:0});
 const tenure=(r,id)=>new Set(r.stints.filter(x=>x[0]===id).flatMap(([,a,b])=>Array.from({length:b-a+1},(_,i)=>a+i))).size;
 const mainClub=r=>Object.keys(r.clubs).sort((a,b)=>tenure(r,b)-tenure(r,a)||r.clubs[b].g-r.clubs[a].g)[0];
 const years=r=>r.debut?(r.end||r.last)-r.debut+1:Math.max(0,r.last-r.start+1);
 function touch(s,p,id,legacy=false){
  const b=s.book,y=s.season;
  let r=b.people[p.id];
  if(!r){
   if(b.closed[p.id]!=null)throw Error('Archived player on active roster');
   r=b.people[p.id]={id:p.id,name:p.name,pos:p.pos,start:y,last:y,legacy,stints:[],clubs:{},lines:{},simple:{},honors:[],curve:[],changes:[],peak:0,mx:0,ss:[]};
   if(legacy&&p.career?.games){
    const a=p.career;
    r.lines.legacy=[a.games,a.wins,a.kills,a.deaths,0,a.mvp,a.dmg,a.heal,0].map(v=>v||0);
    r.clubs[ME]={g:a.games,m:a.mvp||0,peak:0,big:0};
   }
  }
  r.last=y;
  if(!id)r.now=null;
  else if(r.now!==id){
   r.stints.push([id,y,y,s.week,s.week]);r.now=id;
   r.clubs[id]??={g:0,m:0,peak:0,big:0};
  }
  const span=r.stints.at(-1);
  if(id){span[2]=y;span[4]=s.week}
  r.age=p.age;r.ovr=p.ovr;
  if(p.ovr>r.peak){r.peak=p.ovr;r.high=y}
  const local=r.clubs[id];
  if(local){
   local.peak=Math.max(local.peak,p.ovr);
   if(Traits.has(p,'충성심'))local.loyal=true;
  }
  if(r.curve.at(-1)?.[0]!==y)r.curve.push([y,p.ovr,p.ovr]);
  r.curve.at(-1)[2]=p.ovr;
  if(r.changes.at(-1)?.[1]!==p.traits.join('/'))r.changes.push([y,p.traits.join('/'),s.week]);
  for(const h in p.mastery){
   const v=p.mastery[h];
   if(!r.hero||v>r.mx){r.hero=h;r.mx=v}
   if(v===100&&!r.ss.includes(h))r.ss.push(h);
  }
  return r;
 }
 function sync(s,legacy=false){
  const b=s.book,ids=new Set();
  for(const t of teams(s)){
   b.names[t.id]=t.name;
   for(const p of t.roster){
    if(ids.has(p.id))throw Error('Duplicate player id');
    ids.add(p.id);touch(s,p,t.id,legacy);
   }
  }
  for(const r of Object.values(b.people))if(!ids.has(r.id))r.now=null;
  b.top=Math.max(b.top,...s.roster.concat(s.academyRoster).map(p=>p.ovr));
  b.avg=Math.max(b.avg,s.roster.slice(0,5).reduce((n,p)=>n+p.ovr,0)/5);
 }
 // Detect damaged archive strings before the next autosave.
 function checksum(data){
  let h=2166136261;
  for(let i=0;i<data.length;i++)h=Math.imul(h^data.charCodeAt(i),16777619);
  return h>>>0;
 }
 function init(s,legacy){
  if(s.book){
   const b=s.book;
   if(b.version!==74||!b.people||!Array.isArray(b.blocks)||!b.current||!Array.isArray(b.years)||!b.closed)throw Error('Invalid history');
   if(!b.seals){
    b.seals=b.blocks.map((str,i)=>{
     if(!block(b,i).every(r=>b.closed[r.id]===i))throw Error('Invalid archive index');
     return checksum(str);
    });
   }
   if(b.seals.length!==b.blocks.length||b.blocks.some((v,i)=>typeof v!=='string'||b.seals[i]!==checksum(v))||
      Object.values(b.closed).some(i=>!Number.isInteger(i)||i<0||i>=b.blocks.length))throw Error('Damaged archive');
   for(const t of teams(s))for(const p of t.roster)if(!b.people[p.id]||b.closed[p.id]!=null)throw Error('Roster/history mismatch');
   if(s.faPool.some(p=>b.closed[p.id]!=null))throw Error('Invalid FA');
   return;
  }
  const b=s.book={version:74,from:s.season,people:{},names:{},blocks:[],seals:[],closed:{},years:[],current:stats(),
   legends:[],best:{},top:0,avg:0,run:0,hot:0,cold:0,fee:0,coachWins:{},serial:0};
  sync(s,legacy);
  if(legacy){
   b.current.partial=s.week>1||s.phase!=='regular';
   for(const p of s.faPool)if(p.career?.games)touch(s,p,null,true);
   for(const h of s.trophies.history||[]){
    const m=/^(\d+)승\s*(\d+)패/.exec(h.record);
    if(!m||b.years.some(v=>v.y===h.season))continue;
    b.years.push({y:h.season,rank:h.rank,w:+m[1],l:+m[2],league:h.result.includes('리그 우승'),world:h.result.includes('마스터즈 우승'),old:true});
   }
  }
 }
 function move(s,p,fee=0){
  sync(s);
  const b=s.book;
  if(!b.current.signed.includes(p.id))b.current.signed.push(p.id);
  if(fee>b.fee){b.fee=fee;b.feeId=p.id;b.feeYear=s.season}
  if(fee>0)b.current.fees.push([p.id,fee]);
  const year=b.years.find(x=>x.y===s.season);
  if(year)year.signed=b.current.signed;
 }
 function appearance(s,p,id,mode,won,u,mvp,final=false){
  const b=s.book,r=touch(s,p,id);
  if(!r.debut&&!r.legacy){r.debut=s.season;r.debutAge=p.age;r.debutOvr=p.ovr}
  const local=r.clubs[id];local.g++;
  if(s.league&&mode!=='masters'){
   const tier=id===ME?s.tier:s.aiTeams.find(t=>t.id===id).tier;
   ((r.tiers??=[0,0,0]))[tier-1]++;
   if(mode==='regular'){r.extended=(r.extended||0)+1;local.extended=(local.extended||0)+1}
  }
  const row=b.current.season[p.id]??={teams:{},reg:blank(),final:blank(),weight:0};
  const games=row.teams[id]??=[0,0,0];games[modes.indexOf(mode)]++;
  if(mode!=='regular')local.big++;
  if(!u){
   add(r.simple[mode]??=[0,0],[1,+won]);
   return;
  }
  const line=[1,+won,u.kills,u.deaths,u.assists,+mvp,u.dmg,u.heal,u.shield].map(v=>v||0);
  add(r.lines[mode]??=blank(),line);
  if(mvp)local.m++;
  if(mode==='regular'){
   add(row.reg,line);
   if(s.league){
    const d=id===ME?s.tier:s.aiTeams.find(t=>t.id===id).tier;
    add((row.byTier??={})[d]??=blank(),line)
   }
   row.weight+=s.week>=(s.league?13:7)?performanceOf(r,line):0;
  }
  if(s.league&&mode!=='regular')add(row[mode]??=blank(),line);
  if(final&&mode==='playoff')add(row.final,line);
 }
 function battle(s,cur,res,mvp){
  const b=s.book;
  if(b.lastMatch===res.matchKey)return;
  b.lastMatch=res.matchKey;
  for(const u of res.units){
   const blue=u.team==='blue',t=blue?s:cur.opponent,p=t.roster.find(x=>x.id===u.playerId);
   if(p)appearance(s,p,blue?ME:t.id,cur.mode,blue===res.win,u,u===mvp,cur.stage==='final');
  }
  if(cur.mode==='regular'){
   const v=res.win?1:-1;
   b.run=Math.sign(b.run)===v?b.run+v:v;b.hot=Math.max(b.hot,b.run);b.cold=Math.max(b.cold,-b.run);
  }
 }
 function weekly(s){
  const b=s.book,x=b.current;
  if(x.week>=s.week)return;
  x.week=s.week;
  sync(s);
  for(const t of [s,...s.aiTeams])for(const c of t.staff){
   const a=x.coaches[c.id]??={id:c.id,name:c.name,team:t.id||ME,role:c.role,weeks:0,impact:0};
   const relevant=t.roster.concat(t.academyRoster||[]);
   a.weeks++;a.impact+=C.roleEffect(c)*100;
   a.gain=relevant.reduce((n,p)=>n+Math.max(0,p.ovr-b.people[p.id].curve.at(-1)[1]),0)/relevant.length;
  }
 }
 function honor(r,y,k,id){
  if(!r.honors.some(h=>h[0]===y&&h[1]===k))r.honors.push([y,k,id]);
 }
 function champion(s,id,mode){
  const b=s.book,x=b.current;
  if(!id||x.champions[mode])return;
  x.champions[mode]=id;
  const t=teams(s).find(t=>t.id===id);
  if(!t)return;
  const key=mode==='masters'?'world':'league';
  for(const p of t.roster){
   if(id===ME&&!s.roster.includes(p))continue;
   if(x.season[p.id]?.teams[id]?.[modes.indexOf(mode)])honor(b.people[p.id],s.season,key,id);
  }
  for(const c of t.staff||[]){
   if(x.coaches[c.id]?.weeks>0){
    const v=b.coachWins[c.id]??=[0,0];v[Number(key==='world')]++;
   }
  }
 }
 function performanceOf(r,a){
  const [g,w,k,d,h,m,damage,heal,shield]=a;
  if(!g)return 0;
  const score=r.pos.includes('서포터')?h*1.6+(heal+shield)/2000+k*.4:
    r.pos.includes('탱커')?h*1.25+shield/1700+damage/4000+k*.6:k*1.5+h*.6+damage/2600;
  return score/g-d/g*.65;
 }
 function finish(s,rank){
  const b=s.book,y=s.season,x=b.current;
  if(b.years.some(v=>v.y===y))return;
  sync(s);
  const players=Object.values(b.people).filter(r=>x.season[r.id]);
  const teamWins=id=>id===ME?s.wins:s.aiTeams.find(t=>t.id===id)?.wins||0;
  const best=(a,f)=>a.slice().sort((l,r)=>f(r)-f(l)||l.id.localeCompare(r.id))[0];
  const count=r=>x.season[r.id].reg[0];
  const score=r=>{
   const row=x.season[r.id],a=row.reg;
   const team=Object.entries(row.teams).reduce((v,[id,t])=>v+t[0]*teamWins(id),0)/Math.max(1,Object.values(row.teams).reduce((v,t)=>v+t[0],0));
   return performanceOf(r,a)+a[5]*3+a[0]+a[1]*.6+team*.45+row.weight*.12;
  };
  const awards={};
  function give(k,r,slot=k){
   if(!r)return;
   awards[slot]=r.id;
   const owner=Object.entries(x.season[r.id].teams).sort((a,b)=>b[1][k==='final'?1:0]-a[1][k==='final'?1:0])[0][0];
   honor(r,y,k,owner);
  }
  const pool=players.filter(r=>count(r)>=4);
  give('mvp',best(pool,score));
  give('rookie',best(pool.filter(r=>r.debut===y),score));
  for(const pos of GAME_DATA.POSITIONS)give('best',best(pool.filter(r=>r.pos===pos),score),pos);
  const gain=r=>r.ovr-r.curve.at(-1)[1];
  give('growth',best(players.filter(r=>gain(r)>0&&!s.masters?.intlTeams.some(t=>t.id===r.now)),gain));
  if(s.playoff?.final?.winner)give('final',best(players.filter(r=>x.season[r.id].final[0]>0),r=>{
   const a=x.season[r.id].final;
   return performanceOf(r,a)+a[1]*2+a[5]*2;
  }));
  const coachScore=c=>teamWins(c.team)*2+c.weeks+c.impact/30+4*c.gain;
  const coaches=Object.values(x.coaches).filter(c=>c.weeks>=4);
  const coach=best(coaches,coachScore),lead=best(coaches.filter(c=>c.team===ME),coachScore);
  const club=s.playoff?.champion||[...s.aiTeams,{id:ME,wins:s.wins}].sort((a,b)=>b.wins-a.wins)[0].id;
  b.years.push({y,rank,w:s.wins,l:s.losses,league:s.playoff?.champion===ME,world:s.masters?.champion===ME,open:s.openingCash,close:s.money,
    avg:s.roster.slice(0,5).reduce((n,p)=>n+p.ovr,0)/5,signed:x.signed,retired:[],awards,coach,lead:lead?.name,club,partial:x.partial});
 }
 function grade(v){return [30,60,100,450].filter(n=>v>=n).length}
 function score(r){
  const n=total(r)[0]-(r.extended||0)/2+Object.values(r.simple).reduce((n,a)=>n+a[0],0);
  const longest=Math.max(0,...Object.keys(r.clubs).map(id=>tenure(r,id)));
  return r.honors.reduce((s,a)=>s+(a[1]==='league'&&a[3]?20-5*a[3]:Math.round(points[a[1]]*(a[3]&&!['up','down'].includes(a[1])?[1,1,.8,.6][a[3]]:1))),0)+(n>=50?5:0)+(n>=100?10:0)+(n>=200?15:0)+
    (r.peak>=85?10:0)+(r.peak>=90?15:0)+(r.peak>=95?20:0)+Math.min(15,r.ss.length*3)+(longest>=5?10:0)+(longest>=10?15:0);
 }
 function contribution(r){
  const a=r.clubs[ME];if(!a)return 0;
  return tenure(r,ME)*4+Math.floor((a.g-(a.extended||0)/2)/4)+a.m*2+Math.floor(a.big/2)+Math.max(0,a.peak-75)+
    (r.retiredAt===ME?10:0)+(a.loyal?6:0)+r.honors.filter(h=>h[2]===ME&&['league','world'].includes(h[1])).length*8;
 }
 const eligible=r=>{
  const a=r.clubs[ME];
  if(!r.end||!a||tenure(r,ME)<5||a.g-(a.extended||0)/2<45||contribution(r)<100)return false;
  const local=r.honors.filter(h=>h[2]===ME);
  return a.m>=10||local.some(h=>['mvp','best','po','final','worldMvp'].includes(h[1]))||
    local.filter(h=>['league','world'].includes(h[1])).length>=2||a.peak>=85&&a.big>=20;
 };
 const has=(p,k)=>Traits.has(p,k);
 function chance(r,p){
  return Math.min(85,35+5*(r.peak>=80)+10*(r.peak>=90)+10*(years(r)>=10)+10*has(p,'리더')+15*has(p,'멘토')+10*(grade(score(r))>=3));
 }
 function roles(r,p){
  const breadth=Math.min(12,Object.values(p.mastery).filter(v=>v>=75).length),age=Math.min(16,years(r));
  const sup=p.pos==='서포터',tank=p.pos.startsWith('탱커'),dealer=p.pos.startsWith('딜러');
  const values=[
   r.peak*.65+age+has(p,'리더')*18+4*tank,
   r.mx*.48+breadth*2+Math.min(12,total(r)[0]/8)+6*dealer,
   p.macro*.74+breadth*1.35+Math.min(6,total(r)[0]/35)+5*sup+8*has(p,'오더의 신'),
   (p.macro+p.team)*.37+Math.min(18,r.stints.length*4)+Math.min(6,Math.abs(p.macro-p.team)*.55)+6*has(p,'천재'),
   p.team*.6+age+16*(has(p,'철인')+has(p,'자기관리'))+3*tank,
   p.team*.64+4*sup+22*has(p,'멘토')+9*has(p,'리더')+Math.min(8,r.peak-r.curve[0][1])
  ];
  return values.map((v,i)=>[i,v]).sort((a,b)=>b[1]-a[1]).map(a=>a[0]);
 }
 const inheritance={'천재':[1,3],'노력파':[11],'빠른 학습':[2],'멘토':[0],'리더':[7,1],'자기관리':[5],'철인':[5],'충성심':[10],'게으름':[12],'욕심쟁이':[13],'고집불통':[14]};
 function convert(r,p,seed){
  const roll=C.rng(seed+'/retire/'+r.id);
  if(roll(1,100)>chance(r,p))return null;
  const [role,second]=roles(r,p);
  const c=C.coach('alum_'+r.id,role);
  const [lo,hi]=r.peak>=95?[65,85]:r.peak>=90?[60,78]:r.peak>=80?[55,70]:r.peak>=70?[45,60]:[40,50];
  const bonus=Math.min(6,times(r,'league')+times(r,'world')+Math.floor(years(r)/5)+2*has(p,'리더')+2*has(p,'멘토'));
  const ovr=Math.min(hi,roll(lo,hi)+bonus);
  const perks=[];
  for(const name of p.traits){
   const choices=inheritance[name];if(!choices||roll(1,100)>55)continue;
   const perk=choices[roll(0,choices.length-1)];
   if(C.compatible(perks,perk))perks.push(perk);
  }
  const inherited=perks.length;
  for(const i of c.perks)if(C.compatible(perks,i)&&(!perks.length||roll(1,100)<=40))perks.push(i);
  return {...c,perks,inherited,origin:r.id,second,career:0,name:r.name,age:r.age,ovr,pot:Math.min(100,ovr+roll(6,21)+bonus),
    annual:C.salary(ovr),ability:C.skills.map(()=>Math.min(100,Math.max(30,ovr+roll(-9,9))))};
 }
 function retire(s,p,id){
  const b=s.book;
  if(b.closed[p.id]!=null||b.people[p.id]?.end)return;
  const r=touch(s,p,id);
  r.end=s.season;r.retiredAt=id;r.now=null;r.points=score(r);r.chance=chance(r,p);
  r.roles=roles(r,p).slice(0,2);
  const c=convert(r,p,s.clubSeed);
  if(c){r.coach=c.id;r.initial=c.ovr;b.pool.push(c)}
  if(id===ME)b.farewell.push(r.id);
  const h=b.years.find(x=>x.y===s.season);
  if(h&&id===ME)(h.retired??=[]).push(p.id);
 }
 // Sealed seasons contain only compact career summaries, never game events.
 // UTF-8 LZW with dictionary reset per block. Codes avoid controls and surrogates.
 function pack(rows){
  const bytes=new TextEncoder().encode(JSON.stringify(rows)),dict=new Map(),out=[];
  let prefix=bytes[0],next=256;
  for(let i=1;i<bytes.length;i++){
   const v=bytes[i],key=prefix*256+v;
   if(dict.has(key)){prefix=dict.get(key);continue}
   out.push(String.fromCharCode(prefix+256));
   if(next<54000)dict.set(key,next++);
   prefix=v;
  }
  return out.join('')+String.fromCharCode(prefix+256);
 }
 function unpack(str){
  const dict=Array.from({length:256},(_,i)=>String.fromCharCode(i));
  let last=dict[str.charCodeAt(0)-256],out=[last];
  for(let i=1;i<str.length;i++){
   const k=str.charCodeAt(i)-256;
   const part=k===dict.length?last+last[0]:dict[k];
   if(part==null)throw Error('Invalid history block');
   out.push(part);
   if(dict.length<54000)dict.push(last+part[0]);
   last=part;
  }
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(out.join(''),c=>c.charCodeAt(0))));
 }
 const cache=new WeakMap();
 function block(b,index){
  let store=cache.get(b);
  if(!store){store=new Map();cache.set(b,store)}
  if(!store.has(index))store.set(index,unpack(b.blocks[index]));
  return store.get(index);
 }
 const get=(b,id)=>b.people[id]??(Object.hasOwn(b.closed,id)?block(b,b.closed[id]).find(r=>r.id===id):null);
 const all=b=>[...Object.values(b.people),...b.blocks.flatMap((_,i)=>block(b,i))];
 function seal(s){
  const b=s.book,active=new Set([...s.roster,...s.academyRoster,...s.aiTeams.flatMap(t=>t.roster),...s.faPool].map(p=>p.id));
  const rows=Object.values(b.people).filter(r=>!active.has(r.id));
  if(rows.length){
   for(const r of rows){
    r.now=null;b.closed[r.id]=b.blocks.length;delete b.people[r.id];
   }
   b.blocks.push(pack(rows));b.seals.push(checksum(b.blocks.at(-1)));
  }
  const y=b.years.find(x=>x.y===s.season);
  if(y)y.close=s.money;
  b.current=stats();
 }
 function market(s){
  const b=s.book;
  for(const c of b.pool){
   if(c.club)continue;
   c.priority=b.farewell.includes(c.origin);
   s.market.push(c);
  }
  b.pool=[];
  sync(s);
 }
 function retireStart(s){
  s.book.pool=[];s.book.farewell=[];
 }
 function price(s,c){return Math.round(c.annual/9*(c.priority&&tenure(get(s.book,c.origin),ME)>=5?.9:1))}
 function release(s){s.book.farewell=[];for(const c of s.market)delete c.priority}
 function dedicate(s,id){
  const r=get(s.book,id);
  if(!r||!eligible(r)||s.book.legends.includes(id))return false;
  s.book.legends.push(id);
  if(s.league&&s.league.plaque!==s.season){s.rep=Math.min(s.rep+1,100);s.league.plaque=s.season}
  return true;
 }
 function choose(s,id){
  const r=get(s.book,id);
  if(!r?.clubs[ME])return false;
  s.book.best[r.pos]=id;return true;
 }
 const unique=(s,id)=>{const b=s?.book;if(!b)return id;while(b.closed[id]!=null||b.people[id])id="p74_"+(++b.serial);return id};
 return {performanceOf,unique,init,sync,touch,weekly,move,battle,appearance,champion,finish,grade,grades,labels,score,contribution,eligible,convert,chance,roles,retire,retireStart,seal,
  get,all,block,market,release,price,choose,dedicate,mainClub,tenure,years,times,total,blank,pack,unpack};
})();

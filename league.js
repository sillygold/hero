// v7.6 • League state lives alongside v75 teams, never copies a roster.
window.League=(()=>{
 'use strict';
 const A=App,D=GAME_DATA,C=Club,H=History74,T=LeagueTools,old={...A},me='player',S=()=>A.state;
 const titles=['마스터즈','프리미어','챌린저스','루키즈'],styles=['명문','유망주 육성','자금 절약','공격적 영입','장기 육성','베테랑 중심'];
 const names='코발트 폭스|서울 미라지|한강 웨이브|은하 오로라|단양 스카이|인천 앵커|여수 펄|세종 세이지|부산 세일|대전 링크|울산 파운드리|거제 마린|진주 루멘|제주 스톤|목포 하버|춘천 라임|성남 오빗|안동 플레임|원주 포레스트|수원 썬버드'.split('|');
 const cash=(d,k)=>[null,C.start,{easy:35000,normal:20000,hard:15000,legend:10000},{easy:25000,normal:15000,hard:10000,legend:7000}][d][k];
 const clamp=(x,l,h)=>Math.max(l,Math.min(h,x)),id=t=>t.id||me,club=k=>k===me?S():S().aiTeams.find(t=>t.id===k),
 all=s=>[s,...s.aiTeams],teams=d=>all(S()).filter(t=>t.tier===d),team=k=>A.getTeamById(k),has=m=>m.a===me||m.b===me;
 function youth(pos,d){
  const base=[0,69,62,53][d];
  return T.createPlayer([],pos,base,base+5,18,20,2,T.getDefaultPreferRoleForPos(pos))
 }
 function expand(s,d,fresh){
  if(s.league)return;
  s.league={from:s.season,mode:'balanced',archives:[],records:{},active:true};
  s.tier=d;
  if(fresh){
   s.money=cash(d,s.difficulty);
   if(d>1)for(const p of [...s.roster,...s.academyRoster]){
    const dec=d===3?14:5;
    for(const k of ['macro','mech','team'])p[k]=Math.max(45,p[k]-dec);
    p.ovr=Math.round((p.mech+p.team+p.macro)/3);
    p.salary=T.calcMarketSalary(p.ovr,p.pot,p)
   }
  }
  for(let i=0;i<20;i++){
   const tier=i===0&&d!==1?1:i<(d===3?11:10)?2:3;
   const t={tier,id:'div'+i,name:names[i],style:styles[i%6],badge:Array.from('◆◇◈⬟▲✦★✧✶✹')[i%10],
    color:'hsl('+i*137%360+' 75% 65%)',budget:[0,24000,16000,10500][tier],maxBidRatio:1.1,wins:0,losses:0,roster:[]};
   s.aiTeams.push(t);
   const center=[0,77,69,60][tier]+[-5,0,2,5][A.getDiffConfig().level]+T.rand(-2,2);
   for(const pos of [...D.POSITIONS,D.POSITIONS[i%5]]){
    const n=clamp(center+(tier===3?2:0),[0,76,64,54][tier],[0,86,74,65][tier]);
    const create=()=>T.createPlayer([],pos,n,n,18,25,2,T.getDefaultPreferRoleForPos(pos));
    let p=create();
    const candidates=tier===3&&s.difficulty==='legend'?8:tier>=2&&s.difficulty==='hard'?3:1;
    if(fresh&&candidates>1){
     // Evaluate a larger pool only at founding. No change to registered players.
     const score=u=>Math.min(tier===3?65:100,u.ovr)*2+u.cond*.6+Math.max(...u.most.map(k=>u.mastery[k]))*.75+u.pot*.1;
     const group=seeded(t.id+'/'+p.id,()=>Array.from({length:candidates-1},create));
     p=[p,...group].sort((a,b)=>score(b)-score(a))[0]
    }
    // Limit only the rookie generator's high tail. Never clamp an existing player.
    if(tier===3&&p.ovr>65){
     const delta=p.ovr-65;
     for(const stat of ['mech','macro','team'])p[stat]-=delta;
     p.ovr=65;p.salary=T.calcMarketSalary(p.ovr,p.pot,p)
    }
    t.roster.push(p)
   }
  }
  all(s).forEach((t,i)=>{
   t.tier??=1;t.rep=[0,68,43,20][t.tier];t.policy=i?(i+2)%6:-1;
   t.origin=t.tier;t.best=t.tier;t.founded=i<10?1:s.season;t.seasons=[0,0,0];t.up=t.down=0;
   t.titles=[0,0,0,0];t.startCash=t.budget||s.money;
   if(i&&(fresh||i>=10)){
    C.initTeam(t);
    for(const k of C.keys)t.facilities[k]=T.rand(...[[],[5,8],[3,5],[1,3]][t.tier]);
    const c=C.coach('head76_'+i,t.policy===1?5:0,t.tier===3);
    const change=clamp(c.ovr,...[[],[70,94],[60,79],[42,69]][t.tier])-c.ovr;
    c.ovr+=change;c.ability=c.ability.map(x=>clamp(x+change,30,100));c.pot=clamp(c.pot+change,c.ovr,100);c.annual=C.salary(c.ovr);
    c.club=t.id;c.until=s.season+1;t.staff.push(c)
   }
  });
  reset(s)
 }
 function reset(s){
  const l=s.league;
  Object.assign(l,{post:{},ties:[],order:{},moves:{},fees:[],award:{},bill:{},settled:false,active:true});
  s.schedule=Array.from({length:18},()=>[]);
  for(const t of all(s)){
   t.wins=t.losses=0;t.form='';t.startCash=t.budget??s.money;t.cover=0
  }
  for(let d=1;d<=3;d++){
   const ids=teams(d).map(id).sort(),r=C.rng(s.clubSeed+'calendar'+s.season+d);
   for(let i=9;i>0;i--){const j=r(0,i);[ids[i],ids[j]]=[ids[j],ids[i]]}
   for(let w=0;w<9;w++){
    for(let i=0;i<5;i++){
     let a=ids[i],b=ids[9-i];if((w+i)%2)[a,b]=[b,a];
     s.schedule[w].push({a,b,d});s.schedule[w+9].push({a:b,b:a,d})
    }
    ids.splice(1,0,ids.pop())
   }
  }
  validate(s)
 }
 function validate(s){
  const live=[...s.roster,...s.academyRoster,...s.faPool,...s.aiTeams.flatMap(t=>t.roster),...(s.masters?.intlTeams||[]).flatMap(t=>t.roster)];
  if(new Set(live.map(p=>p.id)).size!==live.length||live.some(p=>!p.id)||!['fast','balanced','precise'].includes(s.league.mode))throw Error('선수 또는 모드 오류');
  if(s.league.archives.length!==s.season-s.league.from+Number(s.league.settled))throw Error('리그 역사 시점 오류');
  const map=new Map(all(s).map(t=>[id(t),t.tier])),seen=new Set();
  if(map.size!==30||s.aiTeams.length!==29||s.schedule.length!==18||![1,2,3].every(d=>all(s).filter(t=>t.tier===d).length===10))throw Error('리그 구성 오류');
  for(const week of s.schedule){
   if(week.length!==15||new Set(week.flatMap(m=>[m.a,m.b])).size!==30)throw Error('주차 중복');
   for(const {a,b,d} of week){
    if(!map.has(a)||!map.has(b)||map.get(a)!==d||map.get(b)!==d||seen.has(a+'/'+b))throw Error('대진 중복');
    seen.add(a+'/'+b)
   }
  }
 }
 // Single game fixtures. Mini-table between clubs tied on wins.
 function ranking(d){
  const s=S(),rows=teams(d).map(t=>({k:id(t),w:t.wins,h:0})),by=Object.fromEntries(rows.map(x=>[x.k,x]));
  for(const m of s.schedule.flat())if(m.d===d&&m.winner&&by[m.a].w===by[m.b].w)by[m.winner].h++;
  return rows.sort((a,b)=>b.w-a.w||b.h-a.h||a.k.localeCompare(b.k))
 }
 function table(d){return (S().league.order[d]||ranking(d).map(r=>r.k)).map(team)}
 function seeded(key,fn){
  const save=Math.random,r=C.rng(S().clubSeed+key);
  try{Math.random=()=>r(0,4294967295)/4294967296;return fn()}finally{Math.random=save}
 }
 function log(m,res,dr,blue){
  const star=T.matchMvp(res.units);
  const line={blue,win:!!res.win,map:res.map.id,time:res.duration,bans:[dr.blueBans,dr.redBans],star:star.playerId,
   rows:res.units.map(u=>[u.playerId,u.heroId,u.kills,u.deaths,u.assists,u.dmg,u.heal,u.shield,+(u.team==='red')])};
  (m.logs??=[]).push(line);
  return star
 }
 function draft(a,b,map,key){
  const ctx=Object.create(A);
  ctx.state={...S(),roster:a.roster,facilities:a.facilities||S().facilities,staff:a.staff||[]};
  ctx.getCurrentWeekMatch=()=>({opponent:b,mode:'regular'});
  ctx.startDraft(true);ctx.draft.map=map;ctx.autoCompleteDraft(true);
  const dr=ctx.draft,side=(t,ids,opp)=>{
   if(t.id!==me)t.roster.forEach((p,i)=>Strategy75.plan(S(),p,ids[i],ids,opp));
   return A.preparedSide(t.id===me?S():t,ids,map)
  };
  const blue=side(a,dr.bluePicks,dr.redPicks),red=side(b,dr.redPicks,dr.bluePicks);
  return {dr,cfg:{map,matchKey:key,teamName:a.name,opponent:b,showPowers:false,tactic:{key:'balanced'},
   expBonus:blue.exp,redExpBonus:red.exp,bluePicks:blue.picks,redPicks:red.picks}}
 }
 // At most two independent fixtures run concurrently. Commit in schedule order.
 const pool=[],backlog=[];
 let failed=false,busy=false;
 const canWork=()=>!failed&&typeof Worker==='function'&&location.protocol!=='file:';
 function dispatch(payload){
  return new Promise(resolve=>{
   backlog.push({payload,resolve});pump()
  })
 }
 function pump(){
  while(backlog.length){
   if(failed){backlog.shift().resolve(null);continue}
   let lane=pool.find(x=>!x.task);
   if(!lane){
    if(pool.length>=Math.min(2,Math.max(1,(navigator.hardwareConcurrency||3)-1)))return;
    try{lane={worker:new Worker('./match-worker.js?v=762f')};pool.push(lane)}
    catch{failed=true;continue}
   }
   const task=lane.task=backlog.shift(),w=lane.worker;
   const finish=value=>{
    if(lane.task!==task)return;
    clearTimeout(lane.timer);lane.task=null;
    if(!value){failed=true;w.terminate()}
    task.resolve(value);pump()
   };
   lane.timer=setTimeout(()=>finish(null),45000);
   w.onerror=e=>{e.preventDefault();finish(null)};
   w.onmessageerror=()=>finish(null);
   w.onmessage=e=>finish(e.data);
   try{w.postMessage(task.payload)}catch{finish(null)}
  }
 }
 function* fixture(m,mode='regular',game=1,worker=false){
  const s=S(),l=s.league,a=team(m.a),b=team(m.b),key=[s.season,s.week,mode,m.a,m.b,game,m.tie||0].join('/');
  const real=m.tie||has(m)||l.mode==='precise'||(l.mode==='balanced'&&(m.d===s.tier||(!m.d&&s.tier===1)));
  let draws=0;
  const rng=C.rng(s.clubSeed+key),previous=Math.random,next=()=>{draws++;return rng(0,4294967295)/4294967296};
  Math.random=next;
  try{
   const {dr,cfg}=draft(a,b,A.getSeriesMap(mode,game),key);
   if(!real)return A.simulateLeagueFixture(a,b,mode,dr);
   cfg.mode=mode;
   let res;
   if(!browser())res=BattleEngine.simulateInstantMatch(cfg);
   else if(worker){
    Math.random=previous;
    res=yield dispatch({cfg,key:s.clubSeed+key,draws,stats:D.HEROES.map(h=>[h.id,h.hp,h.atk,h.aspd])});
    Math.random=next
   }
   if(!res){
    const engine=BattleEngine,sound=BattleSFX.enabled;
    try{
     BattleSFX.enabled=false;
     engine.start(cfg,r=>res=r,true);
     let until=performance.now()+12;
     for(let tick=1;!res&&tick<=18002;tick++){
      engine.update(1/60);
      if(!res&&tick%24===0&&performance.now()>=until){
       Math.random=previous;
       yield null;
       Math.random=next;until=performance.now()+12
      }
     }
     if(!res)throw Error('경기 종료 시간 초과')
    }finally{engine.stop();BattleSFX.enabled=sound}
   }
   const star=log(m,res,dr,a.id);
   for(const u of res.units){
    const t=u.team==='blue'?a:b,p=t.roster.find(p=>p.id===u.playerId),won=(t===a)===res.win;
    if(m.tie)continue;
    T.awardAppearance(p,u.heroId,mode,won,u===star,t.id===me?s:t);
    H.appearance(s,p,t.id,mode,won,u,u===star,!!m.bo);
    const v=(p.heroRecord??={})[u.heroId]??=[0,0];v[0]++;if(won)v[1]++
   }
   return res.win?a.id:b.id
  }finally{Math.random=previous}
 }
 const salt=(d,i)=>S().clubSeed+'/tie/'+S().season+'/'+d+'/'+i;
 function draw(group,key){
  function shuffle(label){
   const r=C.rng(key+label),arr=group.slice().sort();
   for(let i=arr.length-1;i>0;i--){
    const j=r(0,i);[arr[i],arr[j]]=[arr[j],arr[i]]
   }
   return arr
  }
  const a=shuffle('/sides'),games=[];
  for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)
   games.push(j-i<=a.length/2?[a[i],a[j]]:[a[j],a[i]]);
  return {games,lot:shuffle('/lot')}
 }
 function* resolve(d){
  const rows=ranking(d),order=rows.map(r=>r.k),cuts=d===1?[4,8]:d===2?[1,5,8]:[1,5];
  for(let i=0,j;i<10;i=j){
   j=i+1;while(j<10&&rows[i].w===rows[j].w&&rows[i].h===rows[j].h)j++;
   if(!cuts.some(k=>i<k&&j>k))continue;
   const group=order.slice(i,j);
   const rounds=draw(group,salt(d,i));
   const score=new Map(group.map(k=>[k,0]));
   for(const [a,b] of rounds.games){
    const m={a,b,d,tie:S().league.ties.length+1};
    m.winner=yield*fixture(m);
    score.set(m.winner,score.get(m.winner)+1);
    S().league.ties.push(m);yield m
   }
   // Stable sort retains the independent lot only if the mini-league also ties.
   order.splice(i,j-i,...rounds.lot.sort((a,b)=>score.get(b)-score.get(a)))
  }
  S().league.order[d]=order
 }
 function stage(d,ids){
  return {d,semis:[{a:ids[0],b:ids[3],d},{a:ids[1],b:ids[2],d}],stage:'semi',finished:false}
 }
 function* bracket(po){
  const mode=po.d?'playoff':'masters';
  for(const m of po.semis)if(!m.winner&&!has(m)){m.winner=yield*fixture(m,mode);yield m}
  if(po.semis.some(m=>!m.winner))return;
  po.stage='final';
  let [a,b]=po.semis.map(m=>m.winner);
  if(b===me)[a,b]=[b,a];
  const f=po.final??={...A.createBo3Series(a,b),d:po.d};
  if(!has(f))while(!f.winner){
   const win=yield*fixture(f,mode,f.games.length+1);
   f.games.push({winner:win});if(++f[win===a?'scoreA':'scoreB']===2)f.winner=win;
   yield f
  }
  if(f.winner){
   po.champion=f.winner;po.runner=f.winner===a?b:a;po.finished=true
  }
 }
 function* advance(){
  const s=S(),l=s.league;
  for(const d of [1,2,3]){
   if(!l.order[d])yield*resolve(d);
   const ids=l.order[d].slice(d===1?0:1);
   const po=d===s.tier?(s.playoff??=stage(d,ids)):(l.post[d]??=stage(d,ids));
   if(!po.finished)yield* bracket(po)
  }
  if(!s.playoff.finished){s.phase='playoff';return}
  if(!s.masters){
   const po=post(1),diff=A.getDiffConfig();
   const buildWorld=()=>[0,1].map(i=>{
    const t=D.MASTERS_TEAMS[(s.season+i)%D.MASTERS_TEAMS.length],n=clamp(t.baseOvr+Math.round((s.season-1)*diff.mastersScalePerSeason)+diff.aiStartBonus,76,95);
    return {...t,style:t.region,budget:30000,roster:D.POSITIONS.map(pos=>T.createPlayer([],pos,n-2,n+3,20,25,2,T.getDefaultPreferRoleForPos(pos)))}
   });
   const intlTeams=l.pending?.worldKey?seeded(l.pending.worldKey,buildWorld):buildWorld();
   s.masters={...stage(0,[po.champion,po.runner,intlTeams[1].id,intlTeams[0].id]),intlTeams};H.sync(s)
  }
  yield* bracket(s.masters);
  if(!s.masters.finished){s.phase='masters';return}
  settle(s)
 }
 const post=d=>!d?S().masters:d===S().tier?S().playoff:S().league.post[d];
 // Store the user's result before any background simulation. Reload replays
 // only the uncommitted transaction with the same per-fixture seeds.
 function* process(job){
  const s=S(),l=s.league,{res,dr,silent}=job;
  if(res){
   const cur=A.getCurrentWeekMatch(),m=cur.myMatch;
   const star=log(m,res,dr,me);
   if(cur.mode==='regular'){
    const todo=cur.weekMatches.filter(x=>x!==m&&!x.winner),prepared=new Map();
    if(browser()&&canWork()){
     for(const x of todo){
      if(l.mode!=='precise'&&!(l.mode==='balanced'&&x.d===s.tier))continue;
      const gen=fixture(x,'regular',1,true);
      prepared.set(x,{gen,wait:gen.next().value})
     }
    }
    for(const x of todo){
     if(prepared.has(x)){
      const {gen,wait}=prepared.get(x);
      let step=gen.next(yield wait);
      while(!step.done)step=gen.next(yield step.value);
      x.winner=step.value
     }else x.winner=yield*fixture(x);
     yield x
    }
    delete l.pending;
    seeded('regular/'+res.matchKey,()=>old.handleMatchComplete.call(A,res,silent));
    if(s.week<=18||!silent)return;
    if(!job.batch)return; l.pending={worldKey:job.worldKey};A.save()
   }else{
    Dev762.begin(s);if(!A.settleMastery(cur,res))throw Error('이미 정산한 경기');
    A.recordHeroMatchStats(res);H.battle(s,cur,res,star);Dev762.end(s,false);
    if(m.bo){
     m.games.push({gameNum:cur.gameNum,win:res.win,mapName:res.map.name,mapIcon:res.map.icon,duration:res.duration,mvpName:star.playerName,mvpHero:star.heroName});
     if(++m[res.win?'scoreA':'scoreB']<2){
      A.applyBo3SetFatigue(res.win);delete l.pending;A.save();A.showScreen('lobby');A.renderAll();
      A.openBo3SetResultModal(cur.mode,res,cur,m,cur.label);return
     }
    }
    m.winner=res.win?me:cur.opponent.id
   }
  }
  yield*advance();
  delete l.pending;A.showScreen('lobby');
  if(l.settled){
   A.enterTransferWindow(League.summary(),res);
  }else{
   A.save();A.renderAll();
   A.office(A.getCurrentWeekMatch().label,'<p>다음 상대 · '+A.getCurrentWeekMatch().opponent.name+'</p>'+(res?A.renderMatchStatsHtml(res):''),'post76')
  }
 }
 const browser=()=>!!document.body;
 function run(job){
  const s=S(),l=s.league;
  if(!job)return;
  if(!browser()){for(const m of process(job)){}return}
  if(busy)return;
  busy=true;
  job.worldKey??="world/"+s.season;l.pending=job;
  const saved=A.save(),write=A.saved76;
  const box=document.createElement('div');
  box.id='league-busy';box.className='fixed inset-0 bg-slate-950/95 flex justify-center items-center text-sky-200 text-sm';box.style.zIndex='200';
  box.innerHTML='<div style="width:min(82vw,330px)"><b role="status" aria-live="polite">경기 결과 저장 중</b><progress max="14" value="0" style="display:block;width:100%;margin:12px 0;accent-color:#38bdf8"></progress><span style="color:#94a3b8">정산 중에는 다른 조작이 잠깁니다.</span></div>';
  const title=box.querySelector('b'),bar=box.querySelector('progress');
  document.body.append(box);if(job.batch)Flow762.paint(box);
  const lock=e=>{if(!box.contains(e.target)&&!e.ctrlKey&&!e.metaKey&&e.key!=='F5'){e.preventDefault();e.stopImmediatePropagation()}};
  const events=['click','keydown','submit'];
  events.forEach(k=>document.addEventListener(k,lock,true));
  const it=process(job);let n=0;
  function close(){
   events.forEach(k=>document.removeEventListener(k,lock,true));
   box.remove();busy=false
  }
  function paint(){
   const regular=s.week<=18&&s.phase==='regular';
   title.textContent='S'+s.season+' · '+(regular?'W'+s.week+' · AI 경기 '+n+' / 14':'순위 결정 · 국내 / 국제 대회 '+n)+' 정산 중';
   if(regular)bar.value=n;else bar.removeAttribute('value')
  }
  async function next(result){
   try{
    const {done,value}=it.next(result);
    if(value===null){setTimeout(next,0);return}
    if(value?.then){next(await value);return}
    if(done){
     if(A.failed76||A.saved76&&!await A.saved76)throw Error('저장 실패');
     close();
     if(job.batch&&s.phase==='regular')Flow762.next(s);
     return
    }
    n++;paint();setTimeout(next,0)
   }catch(e){stop(e)}
  }
  function stop(e){
   console.error(e);bar.hidden=true;
   title.textContent='정산 중단 · 기존 저장은 유지됩니다.';
   box.querySelector('span').textContent='저장 공간과 권한을 확인하고 다시 불러오세요.';
   const button=document.createElement('button');
   button.textContent='마지막 저장 불러오기';button.onclick=()=>location.reload();box.firstChild.append(button)
  }
  Promise.resolve(saved&&(write||true)).then(ok=>{
   if(!ok)return stop(Error('정산 전 저장 실패'));
   paint();setTimeout(next,15)
  })
 }
 Object.assign(A,{
  handleMatchComplete(res,silent=false,batch=false){
   const s=S(),cur=this.getCurrentWeekMatch();
   if(!s.league)return old.handleMatchComplete.call(this,res,silent);
   if(busy||!cur||s.league.pending||res.matchKey!==T.matchKey(s,cur)||s.lastMasteryMatch===res.matchKey)return;
   const {blueBans,redBans}=this.draft||{};
   run({res:{...res,opponent:undefined},dr:{blueBans,redBans},silent,batch})
  },
  finishRegularSeason(){
   const s=S();if(!s.league)return old.finishRegularSeason.call(this);
   if(s.phase==='regular'&&s.week===19&&!s.league.pending)run({})
  },
  fastForwardRegular(){
   const s=S();if(!s.league||!browser())return old.fastForwardRegular.call(this);
   if(busy||s.phase!=='regular'||s.league.pending)return;
   if(s.week>18)return this.finishRegularSeason();
   this.startDraft(true);this.autoCompleteDraft(true);
   const engine=BattleEngine,sound=BattleSFX.enabled,box=document.createElement('div');
   box.id='batch761';box.setAttribute('role','status');
   box.className='fixed inset-0 bg-slate-950/95 flex items-center justify-center text-sky-200';
   box.style.zIndex=200;
   box.textContent='S'+s.season+' · W'+s.week+' / 18 · 내 경기 계산 중';
   document.body.append(box);Flow762.paint(box);
   const lock=e=>{if(!box.contains(e.target)&&!e.ctrlKey&&!e.metaKey&&e.key!=='F5'){e.preventDefault();e.stopImmediatePropagation()}};
   const events=['click','keydown','submit'];
   events.forEach(k=>document.addEventListener(k,lock,true));
   const end=()=>{
    events.forEach(k=>document.removeEventListener(k,lock,true));
    engine.stop();BattleSFX.enabled=sound;box.remove();busy=false
   };
   let res,tick=0;
   busy=true;BattleSFX.enabled=false;
   const step=()=>{
    try{
     if(!tick)engine.start(this.buildBattleConfig(),r=>res=r,true);
     const until=performance.now()+12;
     while(!res&&tick<18002){
      engine.update(1/60);tick++;
      if(tick%24===0&&performance.now()>=until)break
     }
     if(!res&&tick<18002){setTimeout(step,0);return}
     if(!res)throw Error('정규전 처리 시간 초과')
    }catch(e){end();A.showSaveWarning('일괄 진행 중단 · 마지막 완료 주차를 확인하세요.');throw e}
    end();this.handleMatchComplete(res,true,true)
   };
   setTimeout(step,10)
  },
  calcWeeklyIncomeBreakdown(...args){
   const f=old.calcWeeklyIncomeBreakdown.apply(this,args),s=S();
   if(!s.league)return f;
   const rate=[0,1,.81,.64][s.tier]*(.93+s.rep/700);
   for(const k of ['league','tickets','broadcast','sponsorFixed','merch','winBonus','starBonus','streakBonus','mvpBonus'])f[k]=Math.round(f[k]*rate/2);
   f.ticketBroadcast=f.tickets+f.broadcast;
   for(const k of ['coachPay','totalSalary','starterSalary','salaryCap','upkeep','luxuryTax'])f[k]=s.week%2?Math.floor(f[k]/2):Math.ceil(f[k]/2);
   f.totalIncome=f.league+f.sponsorFixed+f.ticketBroadcast+f.merch+f.winBonus+f.starBonus+f.streakBonus+f.mvpBonus;
   const cost=f.totalSalary+f.coachPay+f.upkeep+f.luxuryTax;
   f.support=aid(s,cost-f.totalIncome);f.totalIncome+=f.support;f.net=f.totalIncome-cost;
   return f
  }
 });
 function aid(t,gap){
  const demoted=t.dropYear===S().season;
  return Math.max(0,Math.min(gap,demoted?800:360,Math.round(gap+3000-(t.budget??t.money))))
 }
 function payAI(s){
  for(const t of all(s)){
   if(!(s.week%2))C.staffWeek(t,C.week(s));
   if(t!==s){
    const cost=C.upkeep(t)+C.pay(t)+t.roster.reduce((a,p)=>a+p.salary,0);
    const income=[0,2450,1840,1290][t.tier]+t.rep*6+Math.round((t.wins/s.week)*320);
    const gap=(s.week%2?Math.floor(cost/2):Math.ceil(cost/2))-income;
    const support=aid(t,gap);
    t.budget+=support-gap;t.cover+=support
   }else t.cover+=s.lastFinance.support;
   const m=s.schedule[s.week-1].find(m=>m.a===id(t)||m.b===id(t));
   t.form=(t.form+(m.winner===id(t)?'승':'패')).slice(-5)
  }
 }
 function honor(p,k,owner,d,why=''){
  const s=S(),r=s.book.people[p.id];
  if(!r.honors.some(h=>h[0]===s.season&&h[1]===k))r.honors.push([s.season,k,owner,d,why])
 }
 function title(k,d,kind){
  const s=S(),t=club(k)||team(k),x=s.book.current;
  if(t.titles)t.titles[d]++;
  const registered=t.roster.filter(p=>x.season[p.id]?.teams[k]?.[kind]);
  for(const p of registered){honor(p,d?'league':'world',k,d);Traits.champion(p)}
  for(const c of t.staff||[])if(x.coaches[c.id]?.weeks)(s.book.coachWins[c.id]??=[0,0])[+!d]++;
  if(k===me&&d<2)s.trophies[d?'league':'masters']++
 }
 function awards(d){
  const s=S(),l=s.league,b=s.book,x=b.current,po=post(d);
  const ow=d?l.order[d]:po.semis.flatMap(m=>[m.a,m.b]);
  const out=l.award[d]={club:d>1?ow[0]:po.champion,winners:{}};
  const real=d&&s.schedule.every(w=>w.filter(m=>m.d===d).every(m=>m.logs)),mode=d?'playoff':'masters';
  const candidates=Object.entries(x.season).flatMap(([pid,row])=>{
   const r=b.people[pid],owner=ow.filter(k=>row.teams[k]).sort((a,z)=>row.teams[z][0]-row.teams[a][0])[0];
   if(!owner)return [];
   const g=r.curve.at(-1),a=row.reg;
   // v76 stores the domestic row by league when a player changes divisions.
   const line=row.byTier?.[d]||H.blank();
   return [{r,row,owner,line,gain:g[2]-g[1]}]
  });
  function give(k,arr,score,slot=k){
   if(!arr.length)return;
   const top=arr.slice().sort((a,b)=>score(b)-score(a)||a.r.id.localeCompare(b.r.id))[0];
   out.winners[slot]=top.r.id;
   const a=k==='po'||k==='worldMvp'?top.row[mode]:top.line;
   honor(top.r,k,top.owner,d,k==='growth'?'OVR +'+top.gain:a[0]+'전 · MVP '+a[5]+' · 평점 '+score(top).toFixed(2))
  }
  const rating=(r,a)=>H.performanceOf(r,a)+1.8*a[5]+a[0]*.28+a[1]*.45;
  if(real){
   const pool=candidates.filter(x=>x.line[0]>=9),score=x=>rating(x.r,x.line);
   give('mvp',pool,score);give('rookie',pool.filter(x=>x.r.debut===s.season),score);
   D.POSITIONS.forEach(pos=>give('best',pool.filter(x=>x.r.pos===pos),score,pos));
   out.killer=pool.sort((a,b)=>b.line[2]-a.line[2])[0]?.r.id
  }
  if(d){
   give('growth',candidates.filter(a=>a.gain>0),x=>x.gain);
   const coaches=Object.values(x.coaches).filter(c=>ow.includes(c.team));
   const value=c=>c.impact/18+c.gain*8+(10-ow.indexOf(c.team))*3;
   const c=coaches.sort((a,b)=>value(b)-value(a))[0];
   if(c)out.coach={id:c.id,name:c.name,team:c.team}
  }
  if([...po.semis,po.final].every(m=>m.logs?.length===(m.games?.length||1)))give(d?'po':'worldMvp',candidates.filter(x=>x.row[mode]),x=>rating(x.r,x.row[mode]));
  out.full=!!real
 }
 const prizes=[[],[80000,50000,30000,30000,15000,15000,8000,8000,4000,4000],[30000,18000,10000,10000,6000,6000,3000,3000,1500,1500],[10000,6000,3000,3000,2000,2000,1000,1000,500,500]];
 function settle(s){
  const l=s.league,b=s.book,y=s.season;
  if(l.settled||s.prizePaidSeason===y)return;
  H.sync(s);
  const yr={y,div:[],world:s.masters.champion,finalists:[post(1).champion,post(1).runner]};
  for(const d of [1,2,3]){
   const ids=l.order[d],po=post(d),winner=d===1?po.champion:ids[0],runner=d===1?po.runner:ids[1];
   const rank=d===1?[winner,runner,...ids.filter(k=>k!==winner&&k!==runner)]:ids;
   const up=d===1?[]:[winner,po.champion],down=d===3?[]:ids.slice(-2);
   title(winner,d,d===1?1:0);awards(d);
   for(const [i,k] of ids.entries()){
    const t=club(k),dest=d-Number(up.includes(k))+Number(down.includes(k));
    const bonus=dest<d&&(!t.lastUp||y-t.lastUp>=3)?(d===3?5000:15000):0;
    if(dest<d)t.lastUp=y;
    l.moves[k]=dest;
    if(dest!==d)for(const p of t.roster)if(b.current.season[p.id]?.teams[k]?.[0])honor(p,dest<d?'up':'down',k,d);
    const base=prizes[d][rank.indexOf(k)],extra=yr.world===k?30000:0,play=d>1&&po.champion===k?1000:0;
    l.bill[k]={base,bonus,extra,play,total:base+bonus+extra+play};
    t[k===me?'money':'budget']+=l.bill[k].total;
    t.seasons[d-1]++;t.place=Math.min(t.place||10,i+1);
    const stars=t.roster.some(p=>p.ovr>=90),young=t.roster.some(p=>p.age<23&&p.ovr>=80);
    t.rep=clamp(t.rep+clamp(Math.round((4-i)/2)+(d-dest)*3+2*(k===winner)+3*(k===yr.world)+stars+young-Number(t.cover>0)*2-Math.floor(t.rep/40),-7,7),1,100);
    const r=(l.records[k]??=[[0,0],[0,0],[0,0]])[d-1];r[0]+=t.wins;r[1]+=18
   }
   yr.div.push({winner,runner,up,down,po:po.champion,order:ids,rep:ids.map(k=>club(k).rep),wins:ids.map(k=>club(k).wins),...l.award[d]})
  }
  title(yr.world,0,2);awards(0);yr.international=l.award[0];
  l.archives.push(H.pack([yr]));
  const rank=l.order[s.tier].indexOf(me)+1,x=b.current,v=l.award[s.tier];
  b.years.push({y,tier:s.tier,rank,w:s.wins,l:s.losses,league:v.club===me,world:yr.world===me,open:s.openingCash,close:s.money,
   avg:team(me).avgOvr,signed:x.signed,retired:[],awards:v.winners,coach:v.coach,lead:s.staff[0]?.name,club:v.club});
  s.prizePaidSeason=y;l.settled=true;
  A.recordSeasonHistory(rank,titles[s.tier]+' '+rank+'위'+(v.club===me?' 리그 우승':'')+(yr.world===me?' 마스터즈 우승':''));
  for(const p of [...s.roster,...s.academyRoster,...s.faPool,...s.aiTeams.flatMap(t=>t.roster)])decide(p,s.faPool.includes(p))
 }
 A.computeSeasonAwards=function(){
  const a=old.computeSeasonAwards.call(this),s=S(),v=s.league?.award[s.tier];
  return !v?a:{mvp:s.book.people[v.winners.mvp]?.name||'실전 표본 부족',killer:s.book.people[v.killer]?.name||'집계 제외',bestHero:a.bestHero+' · 내 경기 기준'}
 };
 function decide(p,free=false){
  const s=S(),b=s.book;
  if(p.decisionYear===s.season)return p.retireYear===s.season;
  p.decisionYear=s.season;
  const a=p.age+1,r=b.people[p.id],drop=(r?.curve.at(-2)?.[2]||p.ovr)-p.ovr;
  const inactive=!b.current.season[p.id],expiry=p.contract<=1||free;
  const eligible=expiry&&(a>=36||a>=31&&((p.idle||0)>=3||p.ovr<54&&inactive));
  const chance=clamp((a>=36?28+(a-36)*14:6)+(72-p.ovr)*.7+8*inactive+Math.max(0,drop)*3+Math.min(20,(p.idle||0)*5)+12*Traits.has(p,'조로')-10*Traits.has(p,'자기관리'),3,98);
  if(a>=42||eligible&&C.rng(s.clubSeed+'/exit/'+s.season+p.id)(1,100)<=chance)p.retireYear=s.season;
  return p.retireYear===s.season
 }
 function willing(p,from,to,premium=0){
  if(!p||p.retireYear)return false;
  const step=to.tier-(from?.tier||p.lastTier||2),starter=!to.roster.some(q=>q.pos===p.pos&&q.ovr>p.ovr);
  const offer=(to.rep-40)*.36+premium*80+(starter?11:0)+Math.max(0,p.age-28)*3+to.wins*.45+(p.idle||0)*5;
  return offer+38>=step*18+Math.max(0,p.ovr-72)*2+Math.max(0,p.pot-88)*.7+10*Traits.has(p,'충성심')
 }
 function release(s,ids){
  for(const p of [...s.roster,...s.academyRoster])if(ids.has(p.id)){
   p.contract=0;p.lastTier=s.tier;p.idle=0;s.faPool.push(p)
  }
 }
 function trade(p,from,to,premium=0){
  const s=S(),fee=T.calcTradeValue(p);
  if(!from.roster.includes(p)||from.roster.length<=5||!from.roster.some(q=>q!==p&&q.pos===p.pos)||!willing(p,from,to,premium)||to.roster.length>=7)return false;
  const k=to===s?'money':'budget';
  if(to[k]<fee)return false;
  to[k]-=fee;from.budget+=fee;
  from.roster.splice(from.roster.indexOf(p),1);to.roster.push(p);p.contract=2;if(to===s)p.joinedYear=s.season;p.salary=Math.round(T.calcMarketSalary(p.ovr,p.pot,p)*(1+premium));p.sellLockUntil=C.week(s)+3;
  if(to===s)H.move(s,p,fee);
  s.league.fees.push([p.id,from.id,id(to),fee]);return true
 }
 function turnover(s){
  const l=s.league,y=s.season;
  if(l.turned===y)return;
  l.turned=y;
  s.faPool=s.faPool.filter(p=>{
   p.age++;p.idle=(p.idle||0)+1;
   if(p.retireYear===y){H.retire(s,p,null);return false}
   if(p.age>=29&&Math.random()<.35*Traits.aging(p)){p.mech=Math.max(45,p.mech-1);p.ovr=Math.round((p.team+p.macro+p.mech)/3)}
   return true
  });
  const releaseAI=(t,p)=>{p.lastTier=t.tier;p.contract=0;p.idle=0;s.faPool.push(p)};
  for(const t of all(s)){
   const next=l.moves[id(t)];
   if(next<t.tier){t.up++;t.promoted=y+1}
   if(next>t.tier){t.down++;t.dropYear=y+1}
   t.tier=next;t.best=Math.min(t.best,next);
   if(t===s)continue;
   t.roster=t.roster.filter(p=>{
    Traits.season(p,t.id,y);p.age++;p.cond=94;p.idle=0;
    if(p.retireYear===y){H.retire(s,p,t.id);return false}
    if(p.age>=26&&Math.random()<Math.max(.05,.55-(t.facilities.medical-1)*.06)*Traits.aging(p)){
     const k=['team','mech','macro'][T.rand(0,2)];if(p[k]>45)p[k]--
    }
    p.ovr=Math.round((p.team+p.mech+p.macro)/3);
    if(p.joinedYear!==y&&--p.contract<=0){
     const retain=[67,62,49,55,88,72][t.policy]+p.ovr-70+((t.policy===5&&p.age>=28)?14:0)-(t.budget<5000?25:0);
     const prospect=p.age<=23&&p.pot>=82&&p.pot-p.ovr>=5;
     const core=p.ovr>=82||p.ovr>=76&&p.most.some(h=>Mastery.value(p,h)>=90);
     const room=t.budget>9*(C.pay(t)+C.upkeep(t)+T.calcMarketSalary(p.ovr,p.pot,p))+5000;
     const valueBonus=room?(prospect?(t.policy===1?26:17):core?15:0):0;
     if(T.rand(1,100)>Math.max(retain,Math.min(95,retain+valueBonus))){releaseAI(t,p);return false}
     p.contract=t.policy===5?1:t.policy===4||valueBonus&&p.age<29?3:2;p.salary=T.calcMarketSalary(p.ovr,p.pot,p)
    }
    return true
   })
  }
  const value=(t,p)=>p.ovr+[p.ovr*.16,p.pot*.55+(p.age<=23?13:0),-p.salary*.06,p.ovr*.1,p.pot*.18+(p.age<22?6:0),p.age>=28?11:0][t.policy];
  for(const t of [...s.aiTeams].sort((a,b)=>b.rep-a.rep)){
   const reserve=9*(C.pay(t)+C.upkeep(t))+2500;
   const recruit=pos=>{
    const p=s.faPool.filter(p=>p.pos===pos&&willing(p,null,t)&&t.budget>=reserve+T.calcFaFee(p)).sort((a,b)=>value(t,b)-value(t,a))[0];
    if(p){
     t.budget-=T.calcFaFee(p);s.faPool.splice(s.faPool.indexOf(p),1);p.contract=t.policy===5?1:2;p.idle=0;
     p.salary=T.calcMarketSalary(p.ovr,p.pot,p);t.roster.push(p)
    }else t.roster.push(youth(pos,t.tier))
   };
   for(const pos of D.POSITIONS)if(!t.roster.some(p=>p.pos===pos))recruit(pos);
   const weak=A.getAiStarters(t).sort((a,b)=>value(t,a)-value(t,b))[0];
   if(t.roster.length<7&&T.rand(1,100)<[75,42,16,90,30,52][t.policy]+20*(t.promoted===y+1)){
    const target=s.aiTeams.filter(u=>u!==t&&u.roster.filter(p=>p.pos===weak.pos).length>=2)
     .flatMap(u=>u.roster.filter(p=>p.pos===weak.pos&&!l.fees.some(x=>x[0]===p.id)&&willing(p,u,t)&&T.calcTradeValue(p)+reserve<t.budget&&
      (u.budget<8000||p!==A.getAiStarters(u).find(q=>q.pos===p.pos))&&value(t,p)>value(t,weak)).map(p=>({p,u})))
     .sort((a,b)=>value(t,b.p)-value(t,a.p))[0];
    if(target)trade(target.p,target.u,t);
    else if(t.roster.length<6)recruit(weak.pos)
   }
   const first=A.getAiStarters(t),bench=t.roster.filter(p=>!first.includes(p)).sort((a,b)=>value(t,b)-value(t,a));
   t.roster=first.concat(bench.slice(0,2));for(const p of bench.slice(2))releaseAI(t,p);
   t.budget-=C.dividend(t.startCash,t.budget,true)
  }
  for(let i=s.faPool.length;i<8;i++)s.faPool.push(youth(D.POSITIONS[i%5],T.rand(1,3)));
  l.lastFees=l.fees
 }
 return {draw,resolve,titles,styles,cash,expand,reset,validate,table,payAI,fixture,post,draft,decide,settle,willing,trade,turnover,release,youth,club,teams,prizes,resume:()=>run(S().league.pending)}
})();

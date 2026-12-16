// Delegation changes existing choices only. No extra roll or mastery award.
window.Care=(()=>{
 const A=App,C=Club,D=GAME_DATA,T=LeagueTools,M=Mastery,S=Strategy75;
 const styles=['균형 성장','능력치 집중','영웅 숙련도 집중','유망주 집중','경기 승리 우선'];
 const instructions=['구단 방침','코치에게 맡기기','능력치 집중','숙련도 집중','주력 영웅 지정','유망주 집중','컨디션 우선','직접 훈련'];
 const modes=['직접 관리','부분 위임','완전 위임'],jobs=['능력치','숙련도','휴식','아카데미'];
 const rights=['유료 훈련','스카우트 파견','주전 교체','아카데미 승격','자동 밴픽'];
 const keys=[['mech','maxMech'],['macro','maxMacro'],['team','maxTeam']],labels={team:'팀워크',macro:'운영',mech:'피지컬'};
 const members=s=>s.roster.concat(s.academyRoster),get=(s,r)=>s.staff.find(c=>c.role===r);
 const quality=(s,r)=>{const c=get(s,r);return c?Math.round(.7*C.rolePower(c)*100+.3*c.ovr):0};
 const perk=(s,i)=>s.staff.some(c=>c.perks.includes(i));
 const owner=(s,r)=>get(s,r)?.name||'기본 관리';
 const defaults=()=>({mode:0,style:0,personal:{},jobs:[false,false,false,false],rights:[false,false,false,false,false],budget:0});
 const active=s=>s.care?.mode===1||s.care?.mode===2;
 const permitted=(s,i)=>active(s)&&s.care.rights[i]===true;
 const idWeek=s=>s.season*100+s.week;
 const manual=(s,p)=>{const i=s.care?.personal[p.id]?.type||0;return i===7||!i&&(p.training.manual||p.training.goal!=='basic')};
 const eligible=(s,p)=>active(s)&&!manual(s,p)&&(s.care.mode===2||s.care.personal[p.id]?.type>0||s.care.jobs.some(Boolean));
 function context(s){
  const opponent=A.getCurrentWeekMatch()?.opponent,heroes=A.getUnlockedHeroes();
  const best=p=>heroes.filter(h=>T.getPosAllowedRoles(p.pos).includes(h.role)).sort((a,b)=>M.value(p,b.id)-M.value(p,a.id))[0];
  const foes=(opponent?.roster||[]).map(p=>[p,best(p)]).filter(x=>x[1]);
  const threats=foes.map(([,h])=>h),power=foes.sort(([p,h],[q,k])=>M.value(q,k.id)-M.value(p,h.id));
  const risk=power[0],tactic=quality(s,2)<60?'표준 밸런스':threats.some(h=>h.role==='ASSASSIN')?'5인 한타 집중':threats.filter(h=>h.range>100).length>=2?'초반 속공 다이브':'오브젝트·캠프 장악';
  const weak=s.roster.slice(0,5).sort((a,b)=>a.ovr-b.ovr)[0];
  const area=weak.ovr<72&&s.money>=6000?'abroad':weak.age>=25||quality(s,3)>=70?'junior':'home';
  return {heroes,threats,opponent,risk,tactic,weak,area,important:s.phase!=='regular'||s.week>=(s.league?16:8)}
 }
 const round=n=>+n.toFixed(2)
 function plan(s,p,ctx=context(s)){
  const j=s.academyRoster.includes(p),starter=s.roster.slice(0,5).includes(p),a=s.care||defaults(),o=a.personal[p.id]||{};
  const style=[a.style,a.style,1,2,2,3,4,0][o.type||0],pri=o.priority??1;
  const direct=()=>({...p.training,why:'직접 지정',role:-1,priority:pri,warning:p.cond<80&&p.training.goal!=='rest'});
  if(!eligible(s,p))return direct();
  const all=a.mode===2||!!o.type,stat=all||a.jobs[j?3:0],hero=all||a.jobs[1]||(j&&a.jobs[3]),rest=all||a.jobs[2]||(j&&a.jobs[3]);
  if(!stat&&!hero&&!rest)return direct();
  const role=j?5:0,head=Math.max(0,quality(s,role)-(p.age<=23&&perk(s,14)?6:0)),combat=quality(s,1),trainer=quality(s,4);
  const young=p.age<=23||p.pot-p.ovr>=10;
  const score=pri*12+(starter?5:0)+(young&&style===3?25:0)+(young&&perk(s,0)?5:0)+(p.age>=28&&perk(s,6)?4:0)+Math.min(15,p.pot-p.ovr);
  const z={priority:score,stat:stat&&head>=60,role,head};
  const limit=89+(pri===0?2:pri>=3?-1:0)+(p.age>=28&&perk(s,6)?2:0)+(starter&&style===4?5:0)+(o.type===6?3:0)+(trainer>=70&&p.development.losses>=2?2:0)+(ctx.important&&starter&&trainer>=80?3:0)+(perk(s,7)&&p.development.losses>=2?2:0)-(perk(s,5)?1:0);
  if(p.cond<72||rest&&p.cond<Math.min(98,limit))return {...z,goal:'rest',role:4,why:p.cond<72?'심한 피로':ctx.important?'주요 경기 대비':'컨디션 회복'};
  if(!hero&&!stat)return direct();
  const rank=h=>M.value(p,h.id);
  const pool=ctx.heroes.filter(h=>T.getPosAllowedRoles(p.pos).includes(h.role)&&rank(h)<100);
  const scoreHero=h=>{
   const v=rank(h),main=p.most.includes(h.id);
   let value=v+(combat>=70&&main?8:0)+(combat>=80&&v>=87&&v<90?15:0);
   if(style!==2&&(combat>=70||!combat)&&v>=90&&pool.some(k=>rank(k)>=75&&rank(k)<90))value-=30;
   if(combat>=90)value+=S.rating(p,h,[],ctx.threats,3);
   if(combat>=96&&v<75&&v>=72)value+=10;
   return value+Dev762.fit(s,p,h)
  };
  function weekStudy(){return (style===0||s.week%4===0||s.week%6===0)&&style!==4&&p.most.some(id=>M.value(p,id)>=(style===2?100:85))}
  const target=(o.type===4&&ctx.heroes.find(h=>h.id===o.hero&&rank(h)<100))||(weekStudy()&&Dev762.study(s,p,pool))||pool.sort((a,b)=>scoreHero(b)-scoreHero(a))[0];
  const week=Math.floor(s.week/(s.league?2:1)),need=young&&p.ovr<p.pot;
  const basic=stat&&(!hero||!target||style===1&&p.ovr<p.pot||style===3&&need&&(week%4!==0||!starter)||style===0&&p.ovr<p.pot&&(week+(head>=70&&need&&!starter?1:0))%2===1&&o.type!==4);
  if(!target&&hero&&ctx.heroes.every(h=>rank(h)===100))return {...z,goal:'rest',role:4,why:'해금 영웅 숙련 완료'};
  if(basic||!target){
   const aim=target||ctx.heroes.find(h=>rank(h)<100);
   if(!aim)return {...z,goal:'rest',role:4,why:'전 영웅 숙련 완료'};
   return {...z,goal:'basic',heroId:aim?.id,why:need?'성장 여력 · 기본기':'역할 기본기',stat:stat&&head>=60}
  }
  const v=rank(target);
  return {...z,goal:'main',heroId:target.id,role:1,why:(o.type===4&&o.hero===target.id?'지정 영웅 · ':'')+(v<75?'A 도전':v<90?'S 도전':'SS 도전')}
 }
 const current=new WeakMap();
 function target(p,pairs,base){
  const z=current.get(p);
  if(!z?.stat||p.ovr>=p.pot)return base;
  const pref=p.pos==='서포터'?'team':p.pos.startsWith('딜러')?'mech':'macro';
  const score=([k,m])=>-p[k]+(z.head>=70&&k===pref?3:0)+(z.head>=80?(p[m]-p[k])*.4:0)+(z.head>=96&&p.age<24?(p[m]-p[k])*.3:0);
  return pairs.filter(([k,m])=>p[k]<p[m]).sort((a,b)=>score(b)-score(a))[0]||base
 }
 function prepare(s){
  if(!s.care||s.phase!=='regular'||s.care.settled===idWeek(s))return null;
  const ctx=context(s),a=s.care,due=!s.league||!(s.week%2);
  const rows=members(s).map(p=>{
   const z=plan(s,p,ctx);
   if(due)current.set(p,z);
   return {p,z,ovr:p.ovr,cond:p.cond,stats:keys.map(([k])=>p[k]),junior:s.academyRoster.includes(p)}
  });
  const ledger={week:idWeek(s),spent:0,rows:[],actions:[],due};
  const afford=fee=>Number.isSafeInteger(a.budget)&&a.budget>=ledger.spent+fee&&s.money>=fee;
  if(active(s)&&a.expenseWeek!==ledger.week){
   a.expenseWeek=ledger.week;
   if(due&&permitted(s,0)&&afford(100)){
    const candidate=rows.filter(({z,p})=>z.role>=0&&z.goal==='basic'&&z.head<80&&p.ovr<p.pot).sort((a,b)=>b.z.priority-a.z.priority)[0];
    if(candidate){
     candidate.z.stat=true;candidate.z.head=80;candidate.z.why+=' · 외부 지도';
     s.money-=100;ledger.spent+=100;ledger.actions.push('외부 지도 100만 원')
    }
   }
   const fee=C.regions[ctx.area][1];
   if(permitted(s,1)&&afford(fee)&&C.order(s,ctx.area)){
    ledger.spent+=fee;ledger.actions.push(owner(s,3)+' · '+C.regions[ctx.area][0]+' 탐색 '+fee+'만 원')
   }
  }
  return ()=>{
   for(const {p,z,ovr,cond,stats,junior} of rows){
    current.delete(p);
    const t=p.lastTraining?.week===ledger.week?p.lastTraining:null;
    const gained=keys.map(([k],i)=>p[k]!==stats[i]?labels[k]+' '+(p[k]-stats[i]):'').filter(Boolean).join(', ');
    ledger.rows.push({id:p.id,name:p.name,junior,ovr:p.ovr-ovr,cond:round(p.cond-cond),end:p.cond,gained,
     who:z.role<0?'직접':owner(s,z.role),why:due?z.why:'훈련 비정산 주',goal:t?.goal||'',hero:t?.heroId,delta:t?.heroId?t.delta:0});
   }
   ledger.actions.unshift(...(a.before?.week===ledger.week?a.before.list:[]));
   a.settled=ledger.week;a.reports=[ledger,...(a.reports||[]).filter(x=>x.week!==ledger.week)].slice(0,4);
   const ids=new Set(rows.map(x=>x.p.id));for(const id of Object.keys(a.personal))if(!ids.has(id))delete a.personal[id];
   if(s.lastFinance){s.lastFinance.auto=ledger.spent;s.lastFinance.net-=ledger.spent}
  }
 }
 function lineup(s){
  if(!active(s)||s.phase!=='regular'||s.care.before?.week===idWeek(s))return;
  const a=s.care,list=[];
  a.before={week:idWeek(s),list};
  const value=p=>p.ovr+(p.cond-90)*.28;
  if(permitted(s,3)&&s.roster.length<7){
   const p=promotion(s);
   if(p){s.academyRoster.splice(s.academyRoster.indexOf(p),1);s.roster.push(p);list.push(owner(s,5)+' · '+p.name+' 후보 승격')}
  }
  if(permitted(s,2)){
   for(let i=0;i<5;i++){
    const p=s.roster[i],q=s.roster.slice(5).filter(q=>q.pos===p.pos).sort((a,b)=>value(b)-value(a))[0];
    if(q&&value(q)>=value(p)+2){
     const j=s.roster.indexOf(q);s.roster[j]=p;s.roster[i]=q;list.push(owner(s,0)+' · '+p.name+' → '+q.name)
    }
   }
  }
  if(list.length)A.save()
 }
 function promotion(s){
  const margin=quality(s,5)>=70?0:2;
  return s.academyRoster.filter(p=>s.roster.slice(0,5).some(q=>q.pos===p.pos&&p.ovr>=q.ovr+margin)).sort((a,b)=>b.ovr-a.ovr||b.pot-a.pot)[0]
 }
 function validate(a){
  const flags=(v,max)=>Array.isArray(v)&&v.length<=max&&v.every(b=>typeof b==='boolean');
  if(!Number.isInteger(a.mode)||!modes[a.mode]||!Number.isInteger(a.style)||!styles[a.style]||
     !Number.isSafeInteger(a.budget)||a.budget<0||a.budget>100000||
     !flags(a.jobs,4)||!flags(a.rights,5)||!a.personal||typeof a.personal!=='object'||
     Object.values(a.personal).some(o=>!o||!instructions[o.type??0]||![0,1,2,3].includes(o.priority??1))||
     a.reports&&(!Array.isArray(a.reports)||a.reports.some(r=>!Array.isArray(r.rows)||!Array.isArray(r.actions))))throw Error('위임 설정 오류')
 }
 return {validate,defaults,active,owner,quality,permitted,members,context,plan,prepare,target,current,lineup,promotion,styles,modes,jobs,rights,instructions}
})();

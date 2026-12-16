// v73 · All amounts are in 만원. Regular seasons have nine payroll dates.
window.Club=(()=>{
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const round=v=>Math.round(v*10000)/10000;
  const start={easy:50000,normal:30000,hard:20000,legend:10000};
  const names={train:'훈련장',lab:'영웅 연구실',lounge:'선수 숙소',medical:'의료센터',analyst:'전력 분석실',youth:'유소년 아카데미',scout:'스카우트 센터',marketing:'마케팅 / 팬샵'};
  const keys=Object.keys(names),core=keys.slice(0,6),campus=['train','analyst','scout','lounge','marketing','medical'];
  const prices=[0,1000,2000,3500,5000,7500,10000,15000,20000,30000];
  const roles=['수석 코치','전투 코치','전략 분석가','스카우터','트레이너','유소년 코치'];
  const skills=['선수 육성','영웅 지도','전술 분석','선수 관리','유망주 육성'];
  const traits=['유망주 제조기','명장','영웅 전문가','잠재력 감별사','전술 천재','회복 전문가','베테랑 전문가','멘탈 코치','협상의 달인','숨은 보석 발굴','충성심','노력파','게으름','욕심쟁이','구식 지도법'];
  const descriptions=['23세 이하 성장 +15%','직책 효과 +10%','숙련도 성장 +15%','잠재력 추정 오차 축소','분석 정확도 +10%p','주간 회복 +2','28세 이상 성장 +15%','2연패 이상 피로 −10%p','선수 재계약 요구액 −5%','희귀 유망주 확률 +8%p','본인 갱신 연봉 −15%','본인 경험치 +20%','직책 효과 −15%','본인 갱신 연봉 +20%','23세 이하 성장 −10%'];
  const conflicts=[[0,14],[1,12],[10,13],[11,12],[8,13]];
  const regions={home:['국내',100,19,25,67],abroad:['해외',220,19,27,71],junior:['유소년',80,16,19,59]};
  const week=s=>s.league?(s.league.from-1)*9+(s.season-s.league.from)*18+Math.min(s.week,18):(s.season-1)*9+Math.min(9,s.week);
  const clubId=t=>t.id||'player';
  function rng(text){
    let x=2166136261;
    for(const c of text)x=Math.imul(x^c.charCodeAt(0),16777619);
    return (a,b)=>{
      x=(x+0x6d2b79f5)|0;let v=Math.imul(x^(x>>>15),1|x);
      v^=v+Math.imul(v^(v>>>7),61|v);
      return a+Math.floor((((v^(v>>>14))>>>0)/4294967296)*(b+1-a));
    };
  }
  function initTeam(t){
    t.facilities??={};
    for(const k of keys)t.facilities[k]=clamp(Math.trunc(t.facilities[k])||1,1,10);
    t.staff??=[];
    t.invested??={};
    t.staffHistory??=[];
  }
  function init(s){
    if(s.clubVersion===73){
      const ids=new Set();
      for(const t of [s,...s.aiTeams]){
        if(!Array.isArray(t.staff)||new Set(t.staff.map(c=>c.role)).size!==t.staff.length||
           !Array.isArray(t.staffHistory)||!keys.every(k=>Number.isInteger(t.facilities[k])&&t.facilities[k]>=1&&t.facilities[k]<=10))
          throw Error('Invalid club');
        for(const c of [...t.staff,...(t===s?s.market:[])]){
          if(ids.has(c.id)||!roles[c.role]||!Number.isInteger(c.annual)||c.annual<=0||!Array.isArray(c.ability)||
            c.ability.length!==5||!c.ability.every(Number.isFinite)||!Array.isArray(c.perks)||
            !c.perks.every((x,i)=>traits[x]&&compatible(c.perks.slice(0,i),x)))throw Error('Invalid staff');
          ids.add(c.id);
        }
      }
      if(!s.scouting||!Array.isArray(s.scouting.reports)||!Array.isArray(s.market)||!Number.isFinite(s.openingCash)||
          !Number.isFinite(s.money)||s.scouting.reports.some(x=>!x.p?.id||!regions[x.area]||!(x.fee>0)))throw Error('Invalid office');
    }
    initTeam(s);
    s.aiTeams.forEach(initTeam);
    s.clubSeed??=s.roster.map(p=>p.id).join('-');
    s.scouting??={reports:[],last:0,pending:null};
    s.openingCash??=s.money;
    s.market??=market(s,'player',s.season);
    s.clubVersion=73;
  }
  const cost=(t,k)=>!keys.includes(k)||t.facilities[k]>=10?null:Math.round(prices[t.facilities[k]]*(t.buildCredits>0?.7:1));
  const maintenance=lv=>(lv-1)*45;
  const upkeep=t=>keys.reduce((v,k)=>v+maintenance(t.facilities[k]),0);
  function upgrade(t,k,quote){
    const fee=cost(t,k),cash=t.id?'budget':'money';
    if(fee==null||quote!==fee||t[cash]<fee)return false;
    t[cash]-=fee;t.facilities[k]++;
    if(t.buildCredits>0)t.buildCredits--;
    t.invested[k]=(t.invested[k]||0)+fee;
    return true;
  }
  function effect(k,l){
    return {train:'선수 성장 +'+l*3+'%',lab:'숙련도 성장 +'+l*3+'%',lounge:'주간 회복 +'+l*.5,
      medical:'피로 −'+l*2+'%',analyst:'기본 분석 정확도 '+(40+l*4)+'%',
      youth:'발굴 +'+l*2+'%p · 잠재력 +'+Math.floor(l/2),
      scout:'조사 기본료 '+(l>=8?0:300-35*(l-1))+'만 · FA 할인 '+(l-1)*3+'%',
      marketing:'굿즈 +'+l*370+'만 · 입장료 +'+(l-1)*15+'%'}[k];
  }
  const tier=v=>v>=96?'전설':v>=90?'명장':v>=80?'전문가':v>=70?'숙련':v>=60?'일반':'초보';
  const compatible=(ns,n)=>ns.length<2&&!ns.includes(n)&&!conflicts.some(pair=>pair.includes(n)&&pair.some(i=>ns.includes(i)));
  const has=(c,i)=>c?.perks.includes(i);
  const any=(t,i)=>t.staff.some(c=>has(c,i));
  const salary=v=>9*Math.round(32+(v-40)*1.65);
  function coach(id,role,rookie=false){
    const r=rng(id),ovr=rookie?r(42,59):r(61,94),age=rookie?r(28,40):r(35,61);
    const perks=[r(0,14)];
    if(r(1,100)<=40){
      const pool=traits.map((_,i)=>i).filter(i=>compatible(perks,i));
      perks.push(pool[r(0,pool.length-1)]);
    }
    const ability=skills.map(()=>clamp(ovr+r(-9,9),30,100));
    const first='김이박최정한윤강오장남서민신백',mid='지민성태유준현승수하은도진우',last='호수민혁훈빈석진연영원아준';
    return {id,role,name:first[r(0,first.length-1)]+mid[r(0,mid.length-1)]+last[r(0,last.length-1)],
      age,ovr,pot:Math.min(100,ovr+r(4,rookie?36:16)),ability,perks,xp:0,annual:salary(ovr),
      until:0,club:null,career:Math.max(0,age-28),weeks:0};
  }
  function market(s,team,year){
    const prefix='c'+rng(s.clubSeed)(1,9999999)+'_'+team+'_'+year+'_';
    return roles.flatMap((_,i)=>[coach(prefix+i+'a',i,true),coach(prefix+i+'b',i)]);
  }
  const rolePower=c=>{
    if(!c)return 0;
    const a=c.ability;
    const v=[a[0],a[1],a[2],(a[2]+a[4])/2,a[3],a[4]][c.role];
    return Math.min(1,v/100*(has(c,1)?1.1:has(c,12)?.85:1));
  };
  const power=(t,role)=>rolePower(t.staff.find(c=>c.role===role));
  const roleEffect=c=>round(rolePower(c)*[.25,.25,.25,.30,.15,.30][c.role]);
  const pay=t=>t.staff.reduce((n,c)=>n+c.annual/9,0);
  const renewPrice=c=>Math.round(salary(c.ovr)*(has(c,10)?.85:has(c,13)?1.2:1)/9)*9;
  const releasePrice=c=>c.annual/9*2;
  function hire(t,pool,id,year){
    const c=pool.find(x=>x.id===id),cash=t.id?'budget':'money';
    const fee=c?.priority?History74.price(t,c):c?.annual/9;
    if(t.tier&&c?.ovr>91&&t.rep<30&&!c.priority)return false;
    if(!c||c.club||t.staff.some(x=>x.role===c.role)||t[cash]<fee||c.age>=65)return false;
    t[cash]-=fee;delete c.priority;
    c.club=clubId(t);c.until=year+1;
    t.staff.push(c);pool.splice(pool.indexOf(c),1);
    return true;
  }
  function renew(t,c,year){
    if(!t.staff.includes(c)||c.until!==year||c.nextAnnual||c.age>=64)return false;
    c.nextAnnual=renewPrice(c);
    return true;
  }
  function remove(t,c,reason){
    t.staff.splice(t.staff.indexOf(c),1);
    c.club=null;
    t.staffHistory.unshift({id:c.id,name:c.name,role:c.role,weeks:c.weeks,reason,ovr:c.ovr});
    if(t.tier&&t.staffHistory.length>20){
      const a=t.staffHistory.pop();
      (t.pastCoaches??=[]).push([a.id,a.name,a.role])
    }else t.staffHistory.length=Math.min(t.staffHistory.length,20);
  }
  function fire(t,c){
    const cash=t.id?'budget':'money';
    if(!t.staff.includes(c)||t[cash]<releasePrice(c))return false;
    t[cash]-=releasePrice(c);remove(t,c,'해고');return true;
  }
  function staffWeek(t,w){
    if(t.staffWeek===w)return;
    t.staffWeek=w;
    for(const c of t.staff){
      c.weeks++;
      if(c.ovr>=c.pot)continue;
      c.xp+=has(c,11)?12:10;
      if(c.xp>=60){
        c.ovr++;c.xp=c.ovr===c.pot?0:c.xp-60;
        c.ability=c.ability.map(a=>Math.min(100,a+1));
      }
    }
  }
  function age(t,season){
    if(t.staffYear===season)return;
    t.staffYear=season;
    for(const c of [...t.staff]){
      c.age++;c.career++;
      if(c.age>=65)remove(t,c,'은퇴');
      else if(c.until<=season){
        if(!c.nextAnnual)remove(t,c,'만료');
        else{c.annual=c.nextAnnual;delete c.nextAnnual;c.until=season+(c.nextYears||2);delete c.nextYears}
      }
    }
  }
  // Add all bonuses to the same base. Never compound multipliers.
  function growth(t,p,academy=false,training=true){
    const ps=academy?t.academyRoster:t.roster;
    const age=p.age<=23?(.15*Number(any(t,0))-.10*Number(any(t,14))):p.age>=28&&any(t,6)?.15:0;
    const add=t.facilities.train*.03+(academy?.30*power(t,5):.25*power(t,0))+age;
    return round(Math.min(academy?1.60:1.50,Traits.growth(p,ps,training)+add));
  }
  const mastery=(t,p,id,train=false)=>round(Math.min(1.50,Traits.xp(p,id,train)+t.facilities.lab*.03+power(t,1)*.25+(any(t,2)?.15:0)));
  function loss(t,p,base){
    const mental=p.development.losses>=2&&any(t,7)?.1:0;
    return round(base*Math.max(.7,Traits.fatigue(p,1)-t.facilities.medical*.02-power(t,4)*.15-mental));
  }
  const recover=(t,ps=t.roster)=>Math.min(7,t.facilities.lounge*.5+(any(t,5)?2:0)+Traits.mood(ps));
  const negotiate=t=>any(t,8)?.95:1;
  const precision=t=>Math.min(100,Math.round(40+4*t.facilities.analyst+25*power(t,2)+(any(t,4)?10:0)));
  const scout=t=>Math.round(power(t,3)*30);
  const error=t=>Math.max(1,13-Math.round(scout(t)/3)-Number(any(t,3))*4-Math.floor((t.facilities.scout-1)/3));
  const range=(t,p)=>{
    if(p.scouted)return [p.pot,p.pot];
    const e=error(t),offset=rng(p.id+'guess')(-e,e);
    return [Math.max(p.ovr,p.pot+offset-e),Math.min(99,p.pot+offset+e)];
  };
  function probability(t){
    return {find:Math.min(98,58+t.facilities.youth*2+scout(t)),gem:3+Math.floor(t.facilities.youth*.8)+Math.floor(scout(t)/4)+(any(t,9)?8:0)};
  }
  function order(s,area){
    const w=week(s),x=s.scouting;
    if(!Object.hasOwn(regions,area)||s.phase!=='regular'||x.last>=w||x.pending||s.money<regions[area][1])return false;
    s.money-=regions[area][1];x.last=w;
    x.pending={w,area,quality:scout(s),level:s.facilities.youth,...probability(s)};
    return true;
  }
  function resolve(s,makePlayer){
    const x=s.scouting,w=week(s),job=x.pending;
    x.reports=x.reports.filter(a=>a.until>=w);
    if(!job||job.w!==w)return;
    const {area,quality,level}=job;
    const r=rng(s.clubSeed+'/search/'+w+'/'+area);
    const found=r(1,100)<=job.find,gem=r(1,100)<=job.gem;
    x.result={w,area,found};
    if(found){
      const [,fee,min,max,base]=regions[area];
      const id='find_'+w+'_'+area+'_'+rng(s.clubSeed)(1,9999999);
      const ovr=clamp(base+r(-4,6)+Math.floor(quality/6)+Math.floor(level/4),50,85);
      const pot=clamp(gem?r(94,99):ovr+r(4,14)+Math.floor(level/2)+Math.floor(quality/10)+(area==='junior'?8:0),ovr,gem?99:93);
      const p=makePlayer({id,age:r(min,max),pos:GAME_DATA.POSITIONS[r(0,4)],ovr,pot,r});
      if(!x.reports.some(a=>a.p.id===p.id))x.reports.push({p,area,until:w+3,fee:Math.round((500+(ovr-50)*95+(area==='abroad'?800:0))/50)*50});
    }
    x.pending=null;
  }
  function investigate(s,id){
    const report=s.scouting.reports.find(a=>a.p.id===id);
    const fee=inspectCost(s);
    if(!report||report.until<week(s)||report.p.scouted||s.money<fee)return false;
    report.p.scouted=true;s.money-=fee;return true;
  }
  const inspectCost=s=>s.facilities.scout>=8?0:Math.max(40,300-(s.facilities.scout-1)*35-5*scout(s));
  function sign(s,id,junior){
    const list=s.scouting.reports,entry=list.find(a=>a.p.id===id);
    const dst=junior?s.academyRoster:s.roster;
    if(!entry||entry.until<week(s)||dst.length>=7||s.money<entry.fee)return false;
    if([...s.roster,...s.academyRoster,...s.faPool,...s.aiTeams.flatMap(t=>t.roster)].some(p=>p.id===id))return false;
    s.money-=entry.fee;entry.p.sellLockUntil=week(s)+3;
    dst.push(entry.p);list.splice(list.indexOf(entry),1);return true;
  }
  function aiPlan(t,s,d){
    // One seasonal budget. Keep all nine payroll and maintenance dates solvent.
    const y=s.season;
    if(t.planYear===y)return;
    t.planYear=y;
    const reserve=9*(pay(t)+upkeep(t));
    const floor=[6500,5500,4500,3500][d];
    const free=()=>Math.max(0,t.budget-floor-9*(pay(t)+upkeep(t)));
    const budget=Math.max(0,t.budget-floor-reserve)*[.35,.5,.65,.8][d];
    const start=t.budget;
    const priority=t.policy===1?["train","lab","youth","scout"]:t.policy===4?["lab","train","lounge"]:t.policy===5?["medical","lounge","analyst"]:[['youth','train','lounge','lab'],['train','lounge','lab','medical','youth'],['lab','train','medical','lounge','analyst','youth'],['lab','medical','train','analyst','lounge','youth']][d];
    const pool=market(s,t.id,y);
    for(const c of s.book?.pool||[])if(!c.club&&!s.book.farewell.includes(c.origin))pool.push(c);
    const slots=t.policy===2?1:[1,2,3,4][d]+Number(t.policy===0);
    for(const c of [...t.staff]){
      if(c.until===y&&c.age<64&&rolePower(c)>.68&&free()>1000)renew(t,c,y);
      const better=pool.find(a=>a.role===c.role&&rolePower(a)>rolePower(c)+.22);
      if(d>=2&&better&&free()>releasePrice(c)+better.annual*2&&start-t.budget+releasePrice(c)+better.annual/9<=budget)fire(t,c);
    }
    for(const role of t.policy===1?[0,1,5,3]:t.policy===0?[0,1,2,4,3]:[[0,4],[0,1,4],[1,0,4,2],[1,2,0,4]][d]){
      if(t.staff.length>=slots||t.staff.some(c=>c.role===role))continue;
      const economy=d===0||t.policy===2||(d===1&&free()<6000);
      const options=pool.filter(c=>c.role===role).sort((a,b)=>economy?a.annual-b.annual:rolePower(b)-rolePower(a));
      const c=options.find(a=>a.annual*10/9<=free()&&start-t.budget+a.annual/9<=budget);
      if(c)hire(t,pool,c.id,y);
    }
    const cap=t.policy===2?3:[3,5,7,9][d];
    for(const k of priority.slice().sort((a,b)=>t.facilities[a]-t.facilities[b])){
      const fee=cost(t,k);
      if(t.facilities[k]>=cap||fee==null||fee+405>free()||start-t.budget+fee>budget)continue;
      upgrade(t,k,fee);break;
    }
  }
  function closeYear(s,level){
    if(s.clubClosed===s.season)return;
    s.clubClosed=s.season;
    age(s,s.season);
    for(const t of s.aiTeams){
      age(t,s.season);
      // Domestic clubs receive a fixed operations grant, independent of user strength.
      if(!s.league)t.budget+=Math.min(3500+level*1200,Math.max(0,30000-t.budget));
    }
  }
  function nextYear(s,level){
    s.market=market(s,'player',s.season);
    s.scouting.reports=s.scouting.reports.filter(r=>r.until>=week(s));
    for(const t of s.aiTeams)aiPlan(t,s,level);
    s.openingCash=s.money;
  }
  // Reserve the rest of the regular payroll before bidding on user players.
  const available=(s,t)=>Math.max(0,t.budget-(s.phase==='regular'?Math.max(0,(s.league?(19-s.week)/2:10-s.week)):0)*(pay(t)+upkeep(t)));
  function weekly(s){
    const w=week(s);
    staffWeek(s,w);
    for(const t of s.aiTeams){
      if(t.staffWeek===w)continue;
      const invoice=pay(t)+upkeep(t);
      // A restricted league guarantee can cover uncovered invoices only, never transfers.
      if(t.coverYear!==s.season){t.coverYear=s.season;t.coverUsed=0}
      const covered=Math.min(Math.max(0,invoice-t.budget),Math.max(0,9000-t.coverUsed));
      t.coverUsed+=covered;
      t.budget+=covered-invoice;
      staffWeek(t,w);
    }
  }
  // Settle only realized season profits. Never take prior assets or create debt.
  function dividend(open,close,expanded=false){
    const profit=Math.max(0,close-Math.max(150000,open));
    const excess=Math.max(0,close-150000);
    // Integrate the marginal distribution rate. Larger prizes cannot reduce net cash.
    if(expanded){
      const prior=Math.max(0,open-150000);
      return Math.floor(profit*(1-1/((1+prior/26000)*(1+excess/26000))));
    }
    return Math.floor(profit*(1-1/(1+excess/85000)**2));
  }
  return {salary,available,names,keys,core,campus,start,prices,skills,roles,traits,descriptions,regions,week,rng,initTeam,init,maintenance,upkeep,cost,upgrade,effect,
    tier,compatible,coach,market,rolePower,roleEffect,pay,renewPrice,releasePrice,hire,renew,fire,staffWeek,age,growth,mastery,loss,recover,
    negotiate,precision,scout,error,range,probability,order,resolve,inspectCost,investigate,sign,aiPlan,closeYear,nextYear,weekly,dividend};
})();

// One row per hero. event.condition.actionAmount/internalCooldown
window.Powers=(()=>{
 const event={q:'Q 적중',r:'R 적중',t:'Q 지원',u:'R 지원',k:'처치',b:'기본 공격',h:'영웅에게 피격'};
 const cond={any:'',near:'거리 95 이하',far:'사거리 75% 이상',low:'자신 HP 50% 이하',high:'자신 HP 70% 이상',hurt:'대상 HP 75% 이하',weak:'대상 HP 45% 이하',other:'다른 아군',shield:'보호막 보유 적',front:'근접 적',back:'원거리 적',same:'3초 내 같은 적 재타격',pack:'적 2명 이상 밀집(100)',alone:'반경 100에 적 1명',stun:'기절한 적'};
 const what={d:'피해 +',guard:'피해 감소 ',cc:'기절 시간 +',sh:'보호막 +',heal:'치유 +',cq:'Q 대기시간 회수 ',cr:'R 대기시간 회수 ',wall:'자신 3초 보호막 ',barrier:'대상 3초 보호막 ',guardian:'160 내 최저 HP 비율 동료 3초 보호막 ',recover:'자신 회복 ',clean:'남은 기절 완화 '};
 const caps={d:15,guard:10,cc:10,sh:20,heal:20,cq:15,cr:15};
 const db={};
 const parse=(raw,i)=>{
  const [,ev,c,op,v,cd]=raw.match(/^(\w)\.(\w+)\.([a-z]+)([\d.]+)(?:\/(\d+))?$/);
  if(!(cond[c]!=null&&event[ev]&&what[op]))throw Error(raw);
  return {i,ev,c,op,v:+v,cd:+cd||0,text:[event[ev],cond[c],(ev==='r'&&op==='clean'?'160 내 기절이 가장 긴 아군 ':'')+what[op]+v+'%',cd?cd+'초마다':''].filter(Boolean).join(' · ')};
 };
 for(const line of `valian 성문지기 h.near.wall3/8 q.any.cc5 q.front.guardian3/6 r.any.sh9 h.low.guard9/3 가깝게붙는적을막음 원거리견제
kraken 해일의눈 q.pack.guardian3/5 q.any.d5 r.any.cc8 q.pack.cq11 r.pack.wall5/12 밀집제압 산개
titan 성약 h.low.guard8/2 q.any.cq5 q.any.guardian2/6 r.any.cr9 r.hurt.sh13 중상자보호 장거리포킹
galaxia 잔화 b.same.d7/2 q.any.d4 r.pack.d8 q.any.wall2/6 q.same.cq10 화염연속타 대상교체
freya 전장의서약 q.near.recover3/5 q.any.cc6 r.any.d8 q.any.cq9 b.low.wall3/7 근접버티기 카이팅
grommash 핏빛원무 q.pack.recover4/5 q.any.cq5 r.pack.d9 b.same.d6/2 r.any.guardian4/12 다수상대회복 일대일견제
dracul 광전 q.low.d10 q.any.cq6 b.low.recover2/4 r.any.cr9 r.low.wall5/9 저체력반격 집중폭딜
chronos 무덤의종 b.stun.d12/2 q.any.cc5 q.any.cq9 r.any.cc9 q.stun.recover4/5 기절연계 제어해제
kain 암영표식 q.back.d9 q.any.cq5 r.weak.d13 k.any.wall5/9 b.same.d8/3 후열처형 탱커엄호
zahir 교차검 b.same.cq7/4 q.any.d5 r.any.d6 q.any.wall2/6 k.any.cr14/12 연참회전 거리유지
nyx 용맥 q.any.wall4/5 q.any.d8 r.any.cc10 b.same.recover3/4 r.any.d13 돌입후생존 보호막
sylvana 유성우 q.pack.d4 q.any.cq3 r.pack.d6 b.far.d4/2 r.any.wall2/14 밀집사격 근접압박
volt 과전류 b.shield.d12/1 q.any.d5 r.any.cc8 b.same.cq9/5 q.shield.d10 보호막압박 방패없는돌진
corsair 파편탄 b.pack.d6/2 q.any.cq4 q.pack.d7 r.any.cr7 r.pack.guardian3/13 폭발확산 산개
seraphine 신성한빛 t.weak.heal8 t.any.sh6 t.any.heal6 u.any.sh9 u.weak.heal12 긴급단일치유 동시피격
sylph 봄바람 t.any.clean45/3 t.any.heal6 u.any.cc8 t.any.cq8 u.any.sh12 기절완화 지속화력
solaris 나무그늘 t.low.heal5 t.any.cq3 t.weak.heal5 u.any.cr5 u.weak.barrier2/15 다인회복 순간폭딜
ignis 불씨 r.pack.d5 q.any.d4 q.pack.cq7 r.any.d5 q.stun.d10 광역폭발 산개
glacia 동파 q.stun.d10 q.any.cc6 r.any.cc9 b.stun.d12/2 r.any.cq12 연속빙결 제어완화
malakor 영혼수확 k.any.cq14/7 q.any.d6 q.weak.d9 r.any.cr8 r.pack.recover4/10 처치회전 회복으로버티기
zephyr 순풍 b.far.d3/3 q.any.d2 r.any.cc4 q.far.cq4 r.pack.d4 장거리연사 파고들기
mordek 균열잔향 r.stun.d12 q.any.cq5 q.any.cc7 r.pack.cr10 q.pack.d8 연계제어 흩어진후열
aegis 빛의맹세 q.any.guardian2/6 q.any.cc6 r.any.sh9 h.low.guard8/3 r.any.clean60/9 근처아군엄호 장거리각개격파
bram 대지맥동 h.pack.guard10/2 q.any.d6 q.any.cc9 r.pack.guardian5/9 r.any.d9 전열광역기절 원거리분산
bastion 장갑판 h.high.guard5/3 q.any.cq3 q.any.cc4 r.any.sh5 h.low.wall2/10 단일봉쇄 체력소진
ragnar 서리발톱 q.stun.d7 q.any.cq4 r.any.cc6 q.pack.recover2/6 b.same.wall2/7 광역추격 원거리이탈
kora 결투자 b.alone.d7/2 q.any.d4 q.alone.cq8 r.any.wall3/11 r.alone.d9 고립결투 뭉친전열
garruk 야수의포효 q.front.wall3/6 q.any.d5 r.any.cc8 b.low.d7/2 r.pack.recover5/11 돌파와제어 원거리연사
vesper 월식 q.weak.d10 q.any.cq5 r.weak.d12 k.any.recover5/10 r.back.cr10 빈사추격 긴급치유
akali 연막 k.any.wall5/8 q.any.d6 b.same.cq9/4 r.back.d10 q.low.recover3/5 처치후이탈 다중제어
talon 갈퀴자국 q.pack.d8 q.any.cq5 r.any.d6 q.back.wall3/6 k.any.cr13/11 뭉친후열습격 전열분리
lyra 영점조준 q.far.d8 q.any.cq5 b.far.d7/2 r.any.d8 r.far.cr9 최대사거리저격 근접교전
jax 탄창교체 b.same.d8/1 q.any.cq6 q.same.d9 r.any.cr8 r.same.d10 한대상연사 표적분산
kael 회수궤도 q.same.cq4 q.any.d3 b.pack.d4/2 r.any.cr5 r.same.wall2/12 반복투척 교전단절
lumi 별빛장막 t.weak.sh10 t.any.heal5 t.any.cq7 u.any.sh7 u.hurt.heal9 치유와장막 장기소모전
orion 행군나팔 t.other.barrier2/6 t.any.sh9 u.any.cc9 t.any.cq8 u.weak.heal14 전열지원 산개전투
nora 시간봉합 u.any.clean65/5 t.any.cq6 t.weak.heal12 u.any.cr9 t.any.barrier2/6 시간회복 연속폭딜
vespa 잔독 b.same.d5/2 q.any.cq4 r.pack.d6 q.same.d6 r.weak.d8 지속광역압박 장거리저격
solon 집광 r.far.d7 q.any.d4 q.far.cq6 r.weak.d7 b.far.wall2/9 단일장거리화력 돌진제어
nyra 연쇄전격 q.pack.cq7 q.any.cc6 r.any.d7 q.pack.d7 r.any.cc9 밀집연쇄 단독측면진입
ariel 구원서약 t.weak.barrier3/6 t.any.cq4 t.weak.heal9 u.any.cr7 u.weak.clean80/9 빈사집중구조 광역견제
neria 밀물 u.hurt.heal6 t.any.heal5 t.any.cq6 u.weak.barrier2/10 t.other.clean45/5 다인동시회복 단일폭딜
elowyn 생명의씨앗 t.hurt.barrier1.5/5 t.any.cq5 t.any.heal8 u.any.heal7 u.any.clean50/9 지속재생 처치집중
morgana 생명계약 t.other.recover2/6 t.any.heal6 u.any.cc9 t.any.cq8 u.weak.barrier3/8 흡수와제어 거리차단
aegis_support 불멸의문장 t.hurt.sh7 t.any.cq4 t.any.sh8 u.any.cr7 u.weak.clean70/6 집중보호 지속공격
chronos_support 시간교정 t.any.clean55/4 t.any.heal7 u.any.cc10 t.any.cq8 u.hurt.barrier2/7 군중제어보완 분산화력
`.trim().split('\n')){
  const [id,name,...rest]=line.split(' ');
  const list=rest.slice(0,5).map(parse);
  db[id]={id,name,list,strong:rest[5],weak:rest[6],default:list[2].c==='any'||list[3].c!=='any'?1:2};
 }
 for(const [id,[partner,risk]] of Object.entries({"valian": ["그롬마쉬", "볼트"], "kraken": ["제피르", "볼트"], "titan": ["카엘", "볼트"], "galaxia": ["바스티온", "볼트"], "freya": ["바스티온", "라이라"], "grommash": ["발리안", "라이라"], "dracul": ["바스티온", "라이라"], "chronos": ["제피르", "라이라"], "kain": ["베스퍼", "바스티온"], "zahir": ["탈론", "바스티온"], "nyx": ["말퓨", "바스티온"], "sylvana": ["이그니스", "카인"], "volt": ["제피르", "카인"], "corsair": ["아카리", "카인"], "seraphine": ["솔론", "베스퍼"], "sylph": ["카엘", "탈론"], "solaris": ["코라", "베스퍼"], "ignis": ["실바나", "아카리"], "glacia": ["볼트", "아카리"], "malakor": ["솔론", "아카리"], "zephyr": ["나이라", "카인"], "mordek": ["베스파", "아카리"], "aegis": ["제피르", "볼트"], "bram": ["제피르", "볼트"], "bastion": ["이그니르", "볼트"], "ragnar": ["바스티온", "라이라"], "kora": ["말퓨", "라이라"], "garruk": ["카엘", "라이라"], "vesper": ["카인", "바스티온"], "akali": ["스파키", "바스티온"], "talon": ["제드", "바스티온"], "lyra": ["루미", "카인"], "jax": ["글라시아", "카인"], "kael": ["나이라", "카인"], "lumi": ["카엘", "베스퍼"], "orion": ["바스티온", "탈론"], "nora": ["베스파", "탈론"], "vespa": ["솔론", "아카리"], "solon": ["베스파", "아카리"], "nyra": ["제피르", "아카리"], "ariel": ["제피르", "베스퍼"], "neria": ["카엘", "베스퍼"], "elowyn": ["제피르", "베스퍼"], "morgana": ["카엘", "베스퍼"], "aegis_support": ["제피르", "탈론"], "chronos_support": ["제피르", "탈론"]}))Object.assign(db[id],{partner,risk});
 for(const [id,[strong,weak]] of Object.entries({"valian": ["근접 공격을 버티며 동료를 엄호", "먼 거리에서 방벽 유도 없이 견제"], "kraken": ["밀집한 적을 연속으로 기절시킴", "산개하여 소용돌이 피해 분산"], "titan": ["부상자가 많은 전열에 방벽 제공", "교전 전에 원거리에서 체력 소모"], "galaxia": ["같은 적에게 검격과 기본 공격 연계", "전열을 교대해 연타 차단"], "freya": ["근접전에서 회복하며 기절 연계", "사거리 밖으로 빠져나가며 공격"], "grommash": ["여러 적을 휘감아 회복", "일대일 견제 후 분산"], "dracul": ["낮은 체력에서 쌍도끼 반격", "회복 전에 순간 화력 집중"], "chronos": ["기절 직후 기본 공격 연계", "기절을 풀거나 전열 교대"], "kain": ["후열을 노려 빈사 상태의 적 처치", "후열에 탱커와 방벽 배치"], "zahir": ["같은 적을 연속 타격해 연참 회수", "간격을 벌려 후속타 차단"], "nyx": ["진입 직후 방벽과 기절 연계", "돌입을 받아내고 방벽 종료 후 반격"], "sylvana": ["밀집한 전열에 일제 사격", "근접 압박으로 장거리 사격 차단"], "volt": ["보호막을 두른 적을 빠르게 압박", "방벽 소모 후 사수에게 진입"], "corsair": ["인접한 적에게 연쇄 폭격", "근접 대형을 풀고 양쪽으로 분산"], "seraphine": ["위급한 한 명에게 집중 치유", "여러 전선에 피해 분산"], "sylph": ["기절 시간을 줄이며 두 명 지원", "제어 대신 지속 화력 집중"], "solaris": ["여럿을 동시에 회복해 장기전 유지", "치유 사이에 한 명에게 화력 집중"], "ignis": ["기절한 적과 주변에 광역 폭발", "사거리 밖에서 산개"], "glacia": ["아군 기절에 빙결 연계", "제어 완화와 측면 진입"], "malakor": ["처치 후 보주 회전 가속", "긴급 회복으로 마무리 차단"], "zephyr": ["사거리 끝에서 빠른 연사", "근접 돌파로 거리 이점 차단"], "mordek": ["군중 제어 후 차원 붕괴 연계", "후열 간격을 벌려 진입"], "aegis": ["방패격으로 근처 동료 엄호", "엄호 범위 밖 아군을 고립"], "bram": ["밀집한 적을 버티며 광역 기절", "원거리에서 흩어져 공격"], "bastion": ["단일 적의 진입을 연속 봉쇄", "먼저 체력을 깎아 장갑 효과 해제"], "ragnar": ["기절 연계와 광역 근접전", "제어를 푼 뒤 원거리 이탈"], "kora": ["고립된 상대와 결투", "전열에 동료를 붙여 고립 방지"], "garruk": ["전열 돌파 후 광역 제어", "근접하기 전 원거리 연사"], "vesper": ["체력이 낮은 적에게 결정타", "위기 시 즉시 치유"], "akali": ["처치 후 방벽으로 후속 공격 방어", "진입 직후 연속 제어"], "talon": ["뭉친 후열에 갈퀴손 연계", "전후열 간격을 벌려 광역 피해 차단"], "lyra": ["사거리 끝에서 강한 단일 저격", "빠르게 붙어 교전 유도"], "jax": ["같은 상대에게 집중 연사", "표적 교체를 유도해 연타 차단"], "kael": ["반복 투척으로 재사용 시간 단축", "대상 교대와 교전 중단"], "lumi": ["위기 대상에게 치유와 방벽 동시 제공", "방벽이 소진된 뒤 재진입"], "orion": ["동료의 전진을 방벽으로 지원", "지원 범위 밖으로 전투 분산"], "nora": ["기절을 줄여 반격 시간 확보", "짧은 시간에 피해 집중"], "vespa": ["광역 공격 후 반복 사격", "장거리에서 우선 저격"], "solon": ["먼 거리에서 단일 대상 집중", "근접 진입과 기절로 저지"], "nyra": ["밀집한 적에게 낙뢰 연쇄", "분산하여 측면 진입"], "ariel": ["빈사 상태 한 명을 집중 구조", "다수에게 동시 피해"], "neria": ["여러 부상자에게 동시 회복", "한 명에게 순간 피해 집중"], "elowyn": ["방벽으로 지속 치유 시간 확보", "재생이 끝나기 전 집중 공격"], "morgana": ["아군을 치유하며 자신도 회복", "적과 아군 사이의 거리 확대"], "aegis_support": ["위기에 빠진 아군에게 두꺼운 방벽", "방벽을 지속해서 파괴"], "chronos_support": ["기절을 완화하고 적 행동 봉쇄", "여러 방향에서 화력 분산"]}))Object.assign(db[id],{strong,weak});
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const selected=(p,id)=>p.paths?.[id]?.[0]||db[id].default;
 const badge=v=>v>=100?'SS':v>=90?'S':v>=75?'A':'기본';
 function init(player,hero,v){
  const id=hero.id,branch=v>=90?selected(player,id):0,rules={};
  for(const e of db[id].list){
   if(e.i===0||e.i===1&&v>=75||branch&&e.i===branch+1||e.i===4&&v>=100)(rules[e.ev==='r'&&e.op==='sh'?'shield':e.ev==='u'&&e.op==='cc'?'control':e.ev]??=[]).push(e);
  }
  return {rules,ready:[],branch,report:{branch,count:[0,0,0,0,0],value:[0,0,0,0,0],damage:0,heal:0,shield:0,guard:0,cd:0,cc:0,alive:0,tower:0,core:0,log:[]}};
 }
 function matches(s,u,t,c){
  switch(c){
   case 'any':return true;
   case 'other':return t!==u;
   case 'weak':return t.hp<=t.maxHp*.45;
   case 'hurt':return t.hp<=t.maxHp*.75;
   case 'low':return u.hp<=u.maxHp*.5;
   case 'high':return u.hp>=u.maxHp*.7;
   case 'stun':return t.stun>0;
   case 'shield':return t.shield>0;
   case 'near':return dist(u,t)<=95;
   case 'far':return dist(u,t)>=u.range*.75;
   case 'front':return t.range<95;
   case 'back':return t.range>=95;
   case 'same':return u.fx.last===t.id&&s.time-u.fx.at<=3;
   default:return s.units.some(a=>a.team!==u.team&&!a.dead&&a!==t&&dist(a,t)<=100) === (c==='pack');
  }
 }
 function mark(s,u,e,amount,key,t){
  if(!(amount>0))return;
  const f=u.fx,r=f.report;
  r.count[e.i]++;r.value[e.i]+=amount;r[key]+=amount;
  f.ready[e.i]=s.time+e.cd;
  if(r.log.length>=12)r.log.shift();
  r.log.push([+s.time.toFixed(2),e.i,t.hero.name,+amount.toFixed(2)]);
  if(s.showPowers&&s.time>=(f.nextText||0)){
   f.nextText=s.time+1.2;
   s.effects.push({type:'callout',x:u.x,y:u.y-46,text:e.i?['','A','SⅠ','SⅡ','SS'][e.i]+' 강화':db[u.hero.id].name,color:'#fde68a',t:.65,maxT:.65});
  }
 }
 function expire(a){
  if(a.ward){a.shield=Math.max(0,a.shield-a.ward.left);a.ward=null}
 }
 function reset(s,u){
  u.fx.last=null;u.fx.ready=[];u.fx.nextText=0;
  for(const a of s.units)if(a===u||a.ward?.source===u)expire(a);
 }
 function trigger(s,u,t,ev,base=0,stun=0,sh=0){
  if(!s||s.finished||!u||u.dead||!t||t.dead)return {};
  const f=u.fx,bonus={d:0,guard:0,cc:0,sh:0,heal:0};
  for(const e of f.rules[ev]||[]){
   const {op,v,i,c}=e;
   if(s.time<(f.ready[i]||0)||!matches(s,u,t,c))continue;
   let a=t,amount=0,key=op;
   if(op==='cq'||op==='cr'){
    const q=op==='cq',field=q?'qCd':'rCd',limit=q?(u.hero.combat||u.hero.kit).cd:u.rMaxCd;
    const used=q?'qUsed':'rUsed';
    amount=Math.max(0,Math.min(u[field],limit*Math.min(v,15-(f[used]||0))/100));
    u[field]-=amount;f[used]=(f[used]||0)+amount*100/limit;key='cd';a=u;
   }else if(op==='recover'){
    a=u;amount=Math.min(u.maxHp-u.hp,u.maxHp*v/100);u.hp+=amount;u.heal+=amount;key='heal';
   }else if(op==='clean'){
    if(a.team!==u.team)a=s.units.filter(x=>x.team===u.team&&!x.dead&&dist(x,u)<=160).sort((l,r)=>r.stun-l.stun)[0];
    amount=Math.max(0,a.stun)*v/100;a.stun-=amount;key='cc';
   }else if(['wall','guardian','barrier'].includes(op)){
    if(op==='wall')a=u;
    if(op==='guardian')a=s.units.filter(x=>x!==u&&!x.dead&&x.team===u.team&&dist(x,u)<=160&&!x.ward).sort((l,r)=>l.hp/l.maxHp-r.hp/r.maxHp)[0];
    if(!a||a.ward)continue;
    amount=Math.min(a.maxHp*v/100,a.maxHp*.28-a.shield);
    if(amount<=0)continue;
    a.shield+=amount;a.ward={source:u,left:amount,until:s.time+3};u.granted+=amount;key='shield';
   }else{
    const prior=bonus[op],next=Math.min(caps[op],prior+v),delta=(next-prior)/100;
    if(op==='cc'){
     amount=Math.max(0,stun*(1+next/100)-Math.max(t.stun,stun*(1+prior/100)));
    }else if(op==='sh'){
     amount=Math.max(0,Math.min(t.maxHp*.28-t.shield-sh*(1+prior/100),sh*delta));key='shield';
    }else if(op==='heal'){
     amount=Math.max(0,Math.min(t.maxHp-t.hp-base*(1+prior/100),base*delta));
    }else if(op==='d'){
     amount=Math.max(0,Math.min(t.hp+t.shield-base*(1+prior/100),base*delta));key='damage';
    }else {amount=base*delta;a=u}
    bonus[op]=next;
   }
   mark(s,u,e,amount,key,a);
  }
  if(['q','r','b'].includes(ev)){f.last=t.id;f.at=s.time}
  return bonus;
 }
 function strike(s,u,t,d){
  const cast=u.casting,ev=cast||'b',k=u.hero.combat,cc=cast&&k?k[cast+'cc']:0;
  const a=trigger(s,u,t,ev,d,cc);
  const enhanced=d*(1+(a.d||0)/100);
  const g=trigger(s,t,u,'h',enhanced);
  if(cc)t.stun=Math.max(t.stun,cc*(1+a.cc/100));
  return Math.round(enhanced*(1-(g.guard||0)/100));
 }
 return {db,selected,badge,init,expire,reset,trigger,strike,dist,caps};
})();

// v72. The first entry is also mirrored to the legacy trait field.
window.Traits=(()=>{
  const catalog=[
    ['천재',3,'능력치 성장 +25%'],['노력파',0,'훈련 효과 +20%'],['빠른 학습',2,'숙련도 성장 +30%'],
    ['대기만성',1,'25~29세 능력치 성장 +25%'],['철인',1,'컨디션 소모 −25%'],['자기관리',1,'노화 확률 −40%'],
    ['큰 경기의 강자',3,'플레이오프·국제전 공체 +6%'],['승부사',2,'60초부터 공격력 +6%'],
    ['정밀 사격',0,'원딜 기본 공격 +5%'],['암살 본능',1,'암살자 기술 피해 +5%'],['수호자',1,'탱커 받는 피해 −5%'],
    ['신의 손',2,'힐러 치유 +7%'],['마법의 재능',1,'마법사 기술 피해 +5%'],['헌신',0,'지원가 보호막 +8%'],
    ['리더',3,'팀 전원 공체 +2%'],['분위기 메이커',1,'팀 주간 컨디션 +2'],['멘토',2,'23세 이하 동료 능력치 성장 +10%'],
    ['올라운더',0,'비주력 포지션 숙련도 감점 절반'],['충성심',0,'재계약 요구액 −10%'],['스타성',2,'팬덤 획득 +20%'],
    ['유리 멘탈',1,'2연패부터 공체 −4%'],['새가슴',2,'플레이오프·국제전 공체 −5%'],['게으름',0,'훈련 효과 −20%'],
    ['고집불통',0,'숙련도 성장 −20%'],['기복',0,'매 경기 공체 −6~+6%'],['유리몸',1,'컨디션 소모 +25%'],
    ['욕심쟁이',1,'재계약 요구액 +20%'],['독불장군',3,'본인이 받는 조합 효과 −20%'],['조로',2,'28세부터 노화 확률 +50%'],
    ['좁은 영웅폭',0,'모스트 외 숙련도 성장 −30%']
  ].map(([name,tier,desc],i)=>({name,tier,desc,bad:i>=20}));
  const tiers=['일반','희귀','영웅','전설'];
  const byName=new Map([...GAME_DATA.TRAITS.map(t=>({...t,tier:0,legacy:true})),...catalog].map(t=>[t.name,t]));
  const conflict=['노력파/게으름','연습벌레/게으름','철인/유리몸','자기관리/조로','대기만성/조로','빠른 학습/고집불통','큰 경기의 강자/새가슴','강철 멘탈/유리 멘탈','리더/독불장군','멘토/독불장군','분위기 메이커/독불장군','오더의 신/독불장군','올라운더/좁은 영웅폭','다재다능/좁은 영웅폭','충성심/욕심쟁이','천재/게으름','클러치 플레이어/새가슴','다재다능/올라운더'].map(x=>x.split('/'));
  const has=(p,n)=>p?.traits?.includes(n)??p?.trait===n;
  const team=(ps,n)=>ps.some(p=>has(p,n));
  const compatible=(list,n)=>byName.has(n)&&list.length<3&&!list.includes(n)&&!conflict.some(pair=>pair.includes(n)&&pair.some(a=>list.includes(a)));
  function random(key){
    let s=2166136261;
    for(const c of String(key))s=Math.imul(s^c.charCodeAt(0),16777619);
    return ()=>{s=(s+0x6d2b79f5)|0;let x=Math.imul(s^(s>>>15),1|s);x^=x+Math.imul(x^(x>>>7),61|x);return ((x^(x>>>14))>>>0)/4294967296};
  }
  const negativeChance=.22;
  function roll(list,r){
    const bad=r()<negativeChance,v=r(),tier=v<.5?0:v<.8?1:v<.95?2:3;
    const pool=catalog.filter(t=>t.bad===bad&&compatible(list,t.name));
    const same=pool.filter(t=>t.tier===tier),options=same.length?same:pool;
    return options[Math.floor(r()*options.length)].name;
  }
  function init(p,fresh=false){
    if(!Array.isArray(p.traits)){
      const r=random('72/'+p.id);
      p.traits=[];
      if(!fresh&&byName.has(p.trait))p.traits.push(p.trait);
      p.traits.push(roll(p.traits,r));
      if(fresh&&r()<.4)p.traits.push(roll(p.traits,r));
    }else{
      const a=[];
      for(const n of p.traits)if(compatible(a,n))a.push(n);
      p.traits=a;
    }
    p.trait=p.traits[0]||'';
    p.development??={games:p.career?.games||0,practice:0,awards:[],losses:0};
    return p;
  }
  function milestone(p,key,n){
    const d=p.development;
    if(d.awards.includes(key))return;
    d.awards.push(key);
    const bad=p.traits.find(t=>byName.get(t)?.bad);
    if(bad){
      p.traits.splice(p.traits.indexOf(bad),1);
      d.last='극복 · '+bad;
    }
    if(compatible(p.traits,n)){
      p.traits.push(n);
      d.last=(bad?d.last+' / ':'')+'획득 · '+n;
    }
    p.trait=p.traits[0]||'';
  }
  function game(p,won){
    const d=p.development;
    d.games++; d.losses=won?0:d.losses+1;
    if(d.games>=45)milestone(p,'career','승부사');
  }
  function train(p){
    if(++p.development.practice>=27)milestone(p,'practice','노력파');
  }
  function season(p,club,year){
    const d=p.development;
    if(d.year===year)return;
    d.tenure=d.club===club&&d.year===year-1?d.tenure+1:1;
    d.club=club;d.year=year;
    if(d.tenure>=4)milestone(p,'club','충성심');
  }
  const champion=p=>milestone(p,'title','큰 경기의 강자');
  const unit=(p,n)=>Number(has(p,n));
  const practice=p=>.2*(unit(p,'노력파')-unit(p,'게으름'));
  const growth=(p,ps,training=true)=>Math.min(1.5,1+.25*unit(p,'천재')+(p.age>=25&&p.age<=29?.25*unit(p,'대기만성'):0)
    +(p.age<=23&&ps.some(a=>a.id!==p.id&&has(a,'멘토'))?.1:0)+(training?practice(p):0));
  const xp=(p,id,training=false)=>Math.min(1.5,1+.30*unit(p,'빠른 학습')-.20*unit(p,'고집불통')-
    (!p.most?.includes(id)?.3*unit(p,'좁은 영웅폭'):0)+(training?practice(p):0));
  const fatigue=(p,v)=>v*(1+.25*(unit(p,'유리몸')-unit(p,'철인')));
  const aging=p=>1-.4*unit(p,'자기관리')+(p.age>=28?.5*unit(p,'조로'):0);
  const renewal=p=>1+.2*unit(p,'욕심쟁이')-.1*unit(p,'충성심');
  const fans=(ps,n)=>Math.round(n*(team(ps,'스타성')?1.2:1));
  const mood=ps=>team(ps,'분위기 메이커')?2:0;
  function price(p){
    return 1+(p?.traits||[]).reduce((v,n)=>{
      const t=byName.get(n);
      return v+(t?(t.bad?-1:1)*[.02,.04,.065,.09][t.tier]:0);
    },0);
  }
  const roles={TANK:0,BRUISER:0,MARKSMAN:1,ASSASSIN:1,MAGE:1,HEALER:2,ENCHANTER:2};
  function combat(p,role,mastery,players,mode,key){
    const important=mode==='playoff'||mode==='masters';
    const off=p.pos&&['탱커','딜러','서포터'][roles[role]]!==p.pos.replace(/\d/g,'');
    const value=mastery<0&&off&&has(p,'올라운더')?mastery/2:mastery;
    const bonus=Math.min(18,value+(team(players,'리더')?2:0)
      +(important?6*unit(p,'큰 경기의 강자')-5*unit(p,'새가슴'):0)
      -(p.development?.losses>=2?4*unit(p,'유리 멘탈'):0)
      +(has(p,'기복')?Math.floor(random(p.id+'/'+key)()*13)-6:0));
    return {bonus,late:has(p,'승부사')?Math.min(6,18-bonus):0,synergy:has(p,'독불장군')?.8:1,
      basic:role==='MARKSMAN'&&has(p,'정밀 사격'),skill:(role==='ASSASSIN'&&has(p,'암살 본능'))||(role==='MAGE'&&has(p,'마법의 재능')),
      guard:role==='TANK'&&has(p,'수호자')?.95:1,heal:role==='HEALER'&&has(p,'신의 손')?1.07:1,
      shield:role==='ENCHANTER'&&has(p,'헌신')?1.08:1};
  }
  function damage(u){
    const c=u.mod;
    if(!(u.casting?c.skill:c.basic))return 1;
    return 1+Math.min(5,18-c.bonus)/(100+c.bonus);
  }
  function badges(p,detail=false){
    return (p.traits||[]).map(n=>{
      const t=byName.get(n);
      return `<span class="inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${t.bad?'bg-rose-950 text-rose-200':['bg-slate-800 text-slate-200','bg-sky-950 text-sky-200','bg-purple-950 text-purple-200','bg-amber-950 text-amber-200'][t.tier]}" title="${t.desc}">${t.bad?'− ':''}${t.legacy?'기존':tiers[t.tier]} · ${n}</span>${detail?' '+t.desc+'<br>':''}`;
    }).join(' ');
  }
  return {catalog,tiers,has,team,compatible,init,game,train,season,champion,growth,xp,fatigue,aging,renewal,fans,mood,price,combat,damage,badges,roll};
})();

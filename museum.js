// Read-only career views. The honorary lineup never edits the playing roster.
(()=>{
 const H=History74,C=Club,D=GAME_DATA,ME='player';
 const safe=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=v=>Number.isFinite(v)?App.fmt(v):'미상';
 const box='rounded-xl p-3 border border-slate-700 bg-slate-900 space-y-2';
 const btn=(caption,call,on=false,off=false)=>`<button class="btn rounded-lg px-3 py-2 text-xs font-bold ${off?'bg-slate-800 text-slate-500':on?'bg-sky-700 text-white':'bg-slate-800 text-sky-200'}" ${off?'disabled':''} onclick="App.${call}">${caption}</button>`;
 const title=x=>`<h4 class="text-amber-300 font-extrabold">${x}</h4>`;
 const rate=(w,n)=>n?(100*w/n).toFixed(1)+'%':'—';
 const book=()=>App.state.book;
 const team=id=>id?safe(book().names[id]||id):'미소속';
 const lookup=id=>H.get(book(),id);
 const name=id=>safe(lookup(id)?.name||'기록 없음');
 const link=id=>id?`<button class="font-bold text-sky-300 py-1" onclick="App.bio('${id}')">${name(id)}</button>`:'선정 없음';
 const star=r=>H.grades[H.grade(r.points??H.score(r))];
 const hero=r=>D.HERO_MAP[r.hero]?.name||'미상';
 const games=r=>H.total(r)[0]+Object.values(r.simple).reduce((n,v)=>n+v[0],0);
 function avatar(r){
  const rng=C.rng('portrait/'+r.id),tone=['#e8af87','#ab7151','#ffceab','#d99864'][rng(0,3)],hair=['#322746','#1d273d','#723f37','#5c526b'][rng(0,3)];
  const jersey=['#308bbd','#6553bc','#059787','#b55556'][rng(0,3)];
  return `<svg viewBox="0 0 32 32" width="48" height="48" class="rounded-xl shrink-0" role="img" aria-label="${safe(r.name)} 초상" shape-rendering="crispEdges"><rect width="32" height="32" fill="#273351"/><path fill="${jersey}" d="M2 32v-5h5v-3h18v3h5v5z"/><path fill="${tone}" d="M13 20h6v6h-6zM6 12h20v6h-3v3h-3v2h-8v-2H9v-3H6z"/><path fill="${hair}" d="M6 14V7h3V4h4V2h9v3h3v3h2v6h-4v-3h-6v2h-5v-2H9v3z"/><path fill="#172038" d="M11 14h2v3h-2zm8 0h2v3h-2z"/><path fill="#994e42" d="M14 19h4v1h-4z"/><path fill="#e0f2fe" d="M8 25h2v7H8zm14 0h2v7h-2z"/></svg>`;
 }
 function chart(rows,label){
  if(!rows.length)return '<p>기록이 없습니다.</p>';
  const lo=Math.min(...rows.map(r=>r[1]))-1,hi=Math.max(...rows.map(r=>r[1]))+1;
  const pts=rows.map((r,i)=>[10+280*i/Math.max(1,rows.length-1),77-65*(r[1]-lo)/(hi-lo)]);
  return `<div class="rounded-xl bg-slate-950 p-2"><div class="flex justify-between gap-2"><b class="text-sky-300">${label}</b><span>${rows[0][1]} → ${rows.at(-1)[1]}</span></div>
   <svg role="img" aria-label="${label}" viewBox="0 0 300 90" width="100%"><path stroke="#334155" d="M8 18H292 M8 46H292 M8 75H292"/>
    <polyline points="${pts.join(' ')}" fill="none" stroke="#38bdf8" stroke-width="2"/>${pts.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="2.8" fill="#5eead4"><title>S${rows[i][0]} · ${rows[i][1]}</title></circle>`).join('')}</svg>
   <div class="flex justify-between text-slate-400"><span>S${rows[0][0]}</span><span>S${rows.at(-1)[0]}</span></div></div>`;
 }
 function profile(r){
  const a=H.total(r),g=games(r),simple=g-a[0],w=a[1]+Object.values(r.simple).reduce((v,t)=>v+t[1],0);
  const teamName=team(H.mainClub(r));
  return `<section class="${box} ${r.points>=100?'border-amber-500':''}"><div class="flex items-center gap-3">${avatar(r)}
    <div class="flex-1 min-w-0"><div class="font-bold text-white text-sm">${link(r.id)} · ${r.pos} · ${r.age}세</div>
    <p class="text-amber-300">${star(r)} ${r.points??H.score(r)}점 · 최고 OVR ${r.peak}</p>
    <p>${teamName} · ${hero(r)} · ${r.legacy?'관측 ':r.debut?'':'등록 '}${H.years(r)}시즌</p></div></div>
    <p>${r.end?'S'+r.end+' 은퇴 · ':''}${g}전 ${w}승 ${g-w}패 · ${rate(w,g)} · MVP ${a[5]}회</p>
    <p>리그 ${H.times(r,'league')}회 · 국제 ${H.times(r,'world')}회 · 수상 ${r.honors.length-H.times(r,'league')-H.times(r,'world')}회</p>
    ${r.end?`<div class="text-emerald-300">${r.points>=100?'명예의 전당 입성':'은퇴 기록'} · ${r.coach?C.roles[r.roles[0]]+' 전향':'코치 미전향'}${book().legends.includes(r.id)?' · 영구 헌정':''}</div>`:''}
    ${simple?`<p class="text-slate-400">간이 ${simple}전 포함 · 개인 전투 통계 제외</p>`:''}</section>`;
 }
 function detail(r){
  const a=H.total(r);
  const s=App.state,c=r.coach&&[...s.market,...s.staff,...s.aiTeams.flatMap(t=>t.staff)].find(c=>c.id===r.coach);
  const wins=book().coachWins[r.coach]||[0,0];
  const lines=[['전체 실전',a],...Object.entries(r.lines).map(([k,v])=>[({regular:'정규',playoff:'PO',masters:'국제',legacy:'이전'})[k],v])];
  const tenure=r.stints.map(([id,y,z,w,v])=>`${team(id)} · S${y} W${w} ~ S${z} W${v}`).join('<br>');
  const simple=Object.entries(r.simple).map(([k,[n,w]])=>`${({regular:'정규',playoff:'PO',masters:'국제'})[k]} ${n}전 ${w}승 ${n-w}패`).join(' · ');
  return `${profile(r)}<div class="${box}">${title('소속과 데뷔')}
    <p>S${r.start}부터 집계 · ${r.legacy?'이전 데뷔·최초 소속 미상':r.debut?`S${r.debut} 데뷔 · ${r.debutAge}세 · OVR ${r.debutOvr}`:'공식 데뷔 전'}</p>
    <p>${r.legacy?'첫 관측':'최초 소속'} · ${team(r.stints[0]?.[0])}</p>
    <p>현재 ${r.end?'은퇴':team(r.now)} · 확인된 이동 ${r.stints.filter(([id],i)=>i&&id!==r.stints[i-1][0]).length}회</p>${tenure}
    <p>사용자 구단 공헌도 ${H.contribution(r)}점 · ${H.tenure(r,ME)}시즌</p></div>
    <div class="${box}">${title('실전 기록 · K / D / A')}
    ${lines.map(([n,v])=>`<div><b>${n}</b> · ${v[0]}전 ${v[1]}승 ${v[0]-v[1]}패 ${rate(v[1],v[0])}
      <p class="text-sky-200">${v[2]} / ${v[3]} / ${n==='이전'?'—':v[4]} · KDA ${n==='이전'||n==='전체 실전'&&r.lines.legacy?'부분 기록':((v[2]+v[4])/Math.max(1,v[3])).toFixed(2)} · MVP ${v[5]}</p></div>`).join('')}
    <p>피해 ${a[6]} · 치유 ${a[7]} · 보호막 ${a[8]}</p>
    ${r.lines.legacy?'이전 기록은 사용자 소속 실전입니다. 어시스트와 보호막은 v7.4 이후만 집계합니다.':''}
    ${simple?'<p>AI 간이 · '+simple+'</p>':''}</div>
    ${chart(r.curve.map(([y,,v])=>[y,v]),'시즌별 OVR')}
    <div class="${box}">현재 OVR ${r.ovr} · 최고 ${r.peak} (S${r.high})
    <details><summary>시즌별 변화</summary>${r.curve.map(([y,a,b])=>'S'+y+' · '+a+' → '+b).join('<br>')}</details>
    <p>최고 숙련도 ${r.mx} · ${hero(r)}</p><p>SS · ${r.ss.map(id=>D.HERO_MAP[id]?.name).join(', ')||'없음'}</p>
    ${title('특성 이력')}${r.changes.map(([y,n,w])=>'S'+y+' W'+w+' · '+safe(n)).join('<br>')}
    <p>v7.6 국내 출전 1부 / 2부 / 3부 · ${r.tiers?.join(' / ')||'—'}</p>${title('우승과 수상')}${r.honors.map(([y,k,id,d,why])=>'S'+y+(d?' · '+d+'부':'')+(why?' · '+safe(why):'')+' · '+H.labels[k]+' · '+team(id)).join('<br>')||'없음'}
    ${r.coach?`<p>전향 OVR ${r.initial} · ${c?team(c.club)+' · 현재 OVR '+c.ovr+' · 지도 '+c.career+'년':'현재 활동 정보 없음'} · 지도자 우승 국내 ${wins[0]}회 / 국제 ${wins[1]}회</p>`:''}
    ${r.end?`<p>코치 전향 확률 ${r.chance}% · 적합 직책 ${r.roles.map(i=>C.roles[i]).join(' / ')}</p>`:''}</div>`;
 }
 const tabs=['구단 역사','리그 명예의 전당','은퇴 기록','구단 레전드','시상식','베스트 팀'];
 const filtered=(arr,key,caption)=>{
  const vals=[...new Set(arr)].sort((a,b)=>typeof a==='number'?b-a:String(a).localeCompare(String(b)));
  return `<select aria-label="${caption}" onchange="App.filterHistory('${key}',this.value)" class="rounded-lg p-2 min-w-0 bg-slate-800 text-slate-100"><option value="">${caption}</option>${vals.map(v=>`<option value="${safe(v)}" ${App.filters[key]===String(v)?'selected':''}>${key==='team'?team(v):safe(v)}</option>`).join('')}</select>`;
 };
 function league(tab,records){
  const f=App.filters,list=records.filter(r=>r.end&&(tab===1?r.points>=100:tab===3?(book().legends.includes(r.id)||H.eligible(r)):true)).reverse();
  const selected=list.filter(r=>(!f.season||String(r.end)===f.season)&&(!f.team||r.clubs[f.team])&&(!f.grade||star(r)===f.grade)&&(!f.pos||r.pos===f.pos));
  return `<div class="grid grid-cols-2 gap-2">${filtered(list.map(r=>r.end),'season','은퇴 시즌')}${filtered(D.POSITIONS,'pos','포지션')}${filtered(H.grades,'grade','등급')}${filtered(list.flatMap(r=>Object.keys(r.clubs)),'team','소속 구단')}</div>
    ${tab===3?'구단 5시즌 이상 · 환산 45경기와 100점 이상 · 구단 MVP 10회, 주요 개인상, 우승 2회, 또는 최고 85와 큰 경기 20회 중 하나 충족 시 영구 헌정 가능. 전투 보정 없음.':tab===1?'레전드 100점 · 전설 450점 이상':''}
    ${pages(selected,r=>profile(r)+(tab===3&&!book().legends.includes(r.id)?btn('영구 헌정',`dedicate('${r.id}')`):''))}`;
 }
 function pages(rows,draw){
  const n=App.page,size=8;
  return `<div class="flex items-center justify-between">${btn('이전',`pageHistory(${n-1})`,false,!n)}<span>${rows.length}건 · ${n+1}/${Math.max(1,Math.ceil(rows.length/size))}</span>${btn('다음',`pageHistory(${n+1})`,false,(n+1)*size>=rows.length)}</div>
   ${rows.slice(n*size,n*size+size).map(draw).join('')||'<p>표시할 기록이 없습니다.</p>'}`;
 }
 function clubView(records){
  const b=book(),a=b.years,me=records.filter(r=>r.clubs[ME]),top=f=>me.slice().sort((a,b)=>f(b)-f(a))[0];
  const record=(n,f)=>{const r=top(f);return r&&f(r)?n+' · '+link(r.id)+' '+f(r):n+' · 기록 없음'};
  const streak=k=>{let v=0,m=0;for(const y of a){v=y[k]?v+1:0;m=Math.max(v,m)}return m};
  const current=a.some(t=>t.y===App.state.season)?[]:[{w:App.state.wins,l:App.state.losses}];
  const wins=[...a,...current].reduce((n,t)=>n+t.w,0),total=[...a,...current].reduce((n,t)=>n+t.w+t.l,0);
  const last=a.slice(-20).filter(t=>t.avg);
  return `<section class="${box}">${title('역대 정규리그')}
    <div>${total}전 ${wins}승 · ${rate(wins,total)} · 최고 시즌 ${a.length?rate(Math.max(...a.map(t=>t.w/(t.w+t.l))),1):'—'}</div>
    <p>리그 ${streak('league')}연속 우승 · 국제 ${streak('world')}연속 우승</p>
    ${title('S'+b.from+'부터 집계')}<p>최다 ${b.hot}연승 · ${b.cold}연패 · 최고 주전 평균 ${b.avg} · 최고 OVR ${b.top}</p>
    <div>${record('최다 MVP',r=>r.clubs.player.m)}<br>${record('최다 출전',r=>r.clubs.player.g)}<br>${record('최장 소속',r=>H.tenure(r,ME))}시즌</div>
    <p>최고 영입료 ${b.fee?money(b.fee)+' · '+link(b.feeId):'기록 없음'}</p></section>
    ${chart(last.map(t=>[t.y,t.avg]),'주전 평균 OVR · 최근 20시즌')}
    ${pages(a.slice().reverse(),y=>`<section class="${box}">${title('S'+y.y+' · '+y.rank+'위 · '+y.w+'승 '+y.l+'패 · '+rate(y.w,y.w+y.l))}
    <p>${y.league?'🏆 리그 우승 ':''}${y.world?'🌍 국제 우승':''}</p>
    <p>개막 ${money(y.open)} → 종료 ${money(y.close)} · 주전 ${y.avg??'미상'}</p>
    <p>MVP ${link(y.awards?.mvp)} · 대표 코치 ${safe(y.lead)}</p>
    <p>영입 ${y.signed?.map(link).join(' ')||'—'} · 은퇴 ${y.retired?.map(link).join(' ')||'—'}</p></section>`)}`;
 }
 Object.assign(App,{
  careerTab(p){return book().people[p.id]?`<details class="${box} text-xs leading-relaxed"><summary class="text-sky-300 font-bold cursor-pointer py-2">경력 및 업적 · S${book().people[p.id].start}부터</summary>${detail(book().people[p.id])}</details>`:''},
  bio(id){
   const r=lookup(id);if(!r)return;
   this.openSubModal(`<div class="p-3 flex items-center justify-between"><b>경력 및 업적</b>${btn('닫기','closeSubModal()')}</div><div class="overflow-y-auto p-3 text-xs leading-relaxed space-y-3">${Recruit.rows().some(x=>x.id===id&&!x.own)?Recruit.controls(id):""}${detail(r)}</div>`);
  },
  retireNotice(){
   const a=[...this.state.roster,...this.state.academyRoster].filter(p=>p.age>=35&&p.contract<=1);
   return a.length?`<section class="${box} text-xs">${title('은퇴 가능 · 35세 이상 계약 만료')}${a.map(p=>{
    const r=lookup(p.id);return `<p>${link(p.id)} ${p.age}세 · OVR ${p.ovr} · ${games(r)}전 · 코치 전향 가능 ${H.chance(r,p)}%</p>`;
   }).join('')}</section>`:'';
  },
  coachHistory(c){
   const wins=book().coachWins[c.id]||[0,0],r=c.origin&&lookup(c.origin);
   return `<p class="text-amber-200">지도자 우승 · 리그 ${wins[0]} / 국제 ${wins[1]}</p>${r?`<p>전직 선수 ${link(r.id)} · ${team(H.mainClub(r))} · 최고 ${r.peak} · ${star(r)} · S${r.end} 전향</p><p>선수 우승 · 리그 ${H.times(r,'league')} / 국제 ${H.times(r,'world')} · 차선 ${C.roles[c.second]}</p>`:'일반 코치'}`;
  },
  awardBox(y){
   if(!y)return '';
   const a=y.awards;
   if(!a)return `<p>S${y.y} · 이전 시상 자료는 기존 우승 기록에서 확인하세요.</p>`;
   return `<section class="${box}">${title('S'+y.y+' 시즌 시상식'+(y.partial?' · 집계 시작 이후':''))}
    <p>${y.tier?y.tier+'부 · 전 경기 실전 리그에서 정규 9회 이상 비교 · 간이 포함 시 운영상만 선정':'구 시즌 · 실전 정규 4회 이상'}</p>
    ${['mvp','rookie',...D.POSITIONS].map(k=>`<div class="flex justify-between gap-2"><span>${H.labels[k]||k}</span>${link(a[k])}</div>`).join('')}
    <p>국내 PO MVP · ${link(a.po||a.final)} (실전 한정)</p>
    <p>리그 최다 성장 · ${link(a.growth)}</p><p>올해의 코치 · ${safe(y.coach?.name)} · 올해의 구단 · ${team(y.club)}</p></section>`;
  },
  filterHistory(k,v){this.filters[k]=v;this.pageHistory(0)},
  pageHistory(n){this.page=n;this.historyHome(this.historyTab,true)},
  historyHome(tab=0,keep=false){
   if(!keep){this.filters={};this.page=0}
   this.historyTab=tab;
   const b=book(),records=H.all(b);
   const content=tab===0?clubView(records):tab===4?pages(b.years.slice().reverse(),y=>this.awardBox(y)):tab===5?
    '<p>헌정용 명단입니다. 실제 로스터에는 영향을 주지 않습니다.</p>'+D.POSITIONS.map(pos=>{
     const a=records.filter(r=>r.pos===pos&&r.clubs[ME]).sort((l,r)=>H.contribution(r)-H.contribution(l));
     return `<div class="${box}">${title(pos)}추천 ${link(a[0]?.id)} · 내 선택 ${link(b.best[pos])}
      <select aria-label="${pos} 선택" class="bg-slate-800 w-full p-2 rounded-lg" onchange="App.pickBest(this.value)"><option value="">선수 선택</option>${a.map(r=>`<option value="${r.id}">${safe(r.name)} · S${r.start} · ${H.contribution(r)}점</option>`).join('')}</select></div>`;
    }).join(''):league(tab,records);
   this.office('구단 기록실',`<nav class="flex flex-wrap gap-1">${tabs.map((n,i)=>btn(n,`historyHome(${i})`,tab===i)).join('')}</nav>${content}`,'history'+tab);
  },
  dedicate(id){if(confirm('구단 레전드로 영구 헌정할까요?')&&H.dedicate(this.state,id)){this.save();this.historyHome(3,true)}},
  pickBest(id){if(H.choose(this.state,id)){this.save();this.historyHome(5,true)}},
  farewell(){
   const s=this.state,b=s.book;
   this.openModal(`<div class="p-4 text-base text-amber-300 font-bold">시즌 ${s.season-1} 은퇴식 · 우선 협상</div>
    <div class="overflow-y-auto px-3 pb-4 space-y-3 text-xs leading-relaxed"><p>이름으로 전체 경력을 확인하세요. 5시즌 이상 소속 선수는 지금 영입하면 영입비 10% 할인. 미계약 코치는 이번 시즌 시장으로 이동합니다.</p>
    ${b.farewell.map(id=>{
     const r=lookup(id),c=s.market.find(c=>c.origin===id);
     if(!c)return profile(r)+(r.coach?'<p>코치 계약 완료</p>':'');
     const old=s.staff.find(a=>a.role===c.role);
     return profile(r)+`<div class="${box}">${title(C.roles[c.role]+' · OVR '+c.ovr+' → '+c.pot)}
     <p>${c.perks.map(i=>C.traits[i]).join(' · ')} · 연봉 ${money(c.annual)}</p>
     ${old?btn(safe(old.name)+' 직접 해고 · '+money(C.releasePrice(old)),`priority('${id}',true)`):btn('영입 · '+money(H.price(s,c)),`priority('${id}',false)`,true,s.money<H.price(s,c))}</div>`;
    }).join('')}</div><div class="p-3 border-t border-slate-700">${btn('협상 종료 · 미계약 코치 시장 등록','endFarewell()',true)}</div>`,'farewell');
  },
  priority(id,fire){
   const s=this.state,c=s.market.find(c=>c.origin===id&&c.priority);
   if(!c||!s.book.farewell.includes(id))return;
   if(fire){
    const old=s.staff.find(a=>a.role===c.role);
    if(!old||!confirm('기존 코치를 해고할까요? 위약금 '+money(C.releasePrice(old)))||!C.fire(s,old))return;
   }else if(!C.hire(s,s.market,c.id,s.season))return;
   this.save();this.renderAll();this.farewell();
  },
  endFarewell(){
   const s=this.state;
   if(!s.book.farewell.length)return;
   H.release(s);this.save();this.closeModal();this.renderAll();
   if(s.season>=3&&s.season%2===1){this._pendingSeasonSponsorModal=true;this.openPatchNotes(s.season)}
   else this.openSponsorSelectionModal(true);
  }
 });
})();

(()=>{
 const K=Care,A=App,C=Club,D=GAME_DATA,S=Strategy75;
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const card='rounded-xl border border-slate-700 bg-slate-900 p-3 space-y-2';
 const control='bg-slate-800 border border-slate-600 rounded-lg text-xs p-2 w-full min-w-0 text-slate-100';
 const names={basic:'기본기',rest:'휴식',main:'주력 영웅',newHero:'신규 영웅',position:'포지션 훈련'};
 const btn=(text,action)=>'<button type="button" class="btn px-3 py-2 rounded-lg bg-indigo-900 font-bold" onclick="'+action+'">'+text+'</button>';
 const select=(id,label,items,value)=>'<label class="block min-w-0">'+label+'<select class="'+control+'" data-care="'+id+'" onchange="App.careChange(this)">'+items.map((v,i)=>'<option value="'+i+'" '+(i===value?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
 const checks=(id,items,values)=>'<div class="grid grid-cols-2 gap-2">'+items.map((v,i)=>'<label class="flex gap-1 items-center py-1"><input type="checkbox" data-care="'+id+'-'+i+'" '+(values[i]?'checked':'')+' onchange="App.careChange(this)">'+v+'</label>').join('')+'</div>';
 const change=n=>n>0?'+'+n:n;
 const list=s=>K.members(s),hero=id=>D.HERO_MAP[id]?.name||'';
 function view(s){
  const a=s.care||K.defaults(),x=K.context(s),promotion=K.promotion(s),picks=x.threats.map(h=>h.id);
  const info=(a.reports||[]).map(r=>`<details class="${card}"><summary class="cursor-pointer font-bold text-teal-200">S${Math.floor(r.week/100)} W${r.week%100} · ${r.due?'훈련 '+r.rows.filter(v=>v.goal&&v.goal!=='rest').length+'명 · 휴식 '+r.rows.filter(v=>v.goal==='rest').length+'명':'경기 주간'} · ${r.spent}만 원</summary>
   ${r.actions.map(v=>'<p>'+esc(v)+'</p>').join('')}
   ${r.rows.map(v=>`<p><b>${esc(v.name)}${v.junior?' · 2군':''}</b> · ${esc(v.who)} · ${names[v.goal]||''} ${hero(v.hero)} ${v.hero?'+'+v.delta:''}<br>${esc(v.why)} · OVR ${change(v.ovr)} ${esc(v.gained)} · 컨디션 ${change(v.cond)} → ${v.end}</p>`).join('')}</details>`).join('');
  const reports=s.scouting.reports.slice().sort((a,b)=>C.range(s,b.p)[0]-C.range(s,a.p)[0]);
  return `<div id="care761" class="space-y-3" style="overflow-wrap:anywhere">
   <section class="${card}">
   ${!s.care&&s.autoCare?'<p class="text-amber-200">기존 자동 관리가 유지되고 있습니다. 아래 설정을 변경하면 새 방식으로 전환됩니다.</p>':''}
   <div class="grid grid-cols-2 gap-2">${select('mode','관리 방식',K.modes,a.mode)}${select('style','구단 방침',K.styles,a.style)}</div>
   <div class="flex flex-wrap gap-2">${btn('추천 · 무료 완전 위임',"App.careReset(2)")}${btn('모든 위임 해제',"App.careReset(0)")}</div>
   <p>정규 ${s.league?'짝수 주에만 9회':'매주'} 훈련합니다. 개인 훈련을 직접 선택한 선수는 별도로 맡길 때까지 보호됩니다.</p>
   ${a.mode===1?'<p class="text-sky-300">체크한 업무는 전체에, 아래에서 맡긴 선수는 개별로 적용합니다.</p>'+checks('jobs',K.jobs,a.jobs):''}
   </section>
   <section class="${card}"><b class="text-amber-200">추가 권한 · 기본 꺼짐</b>
   ${a.mode?checks('rights',K.rights,a.rights)+'<label>주간 합산 한도 (만 원)<input data-care="budget" type="number" min="0" step="1" class="'+control+'" value="'+a.budget+'" onchange="App.careChange(this)"></label>':'<p>직접 관리 중에는 자동 업무를 수행하지 않습니다.</p>'}
   <p>외부 지도는 기본기 훈련 1명의 약점 선정을 개선합니다. 1회 100만 원이며 별도 성장 판정은 없습니다. 탐색은 주 80~220만 원입니다. 한도 0이면 결제하지 않습니다.</p>
   <p>승격은 빈 후보석만 사용하며 다음 급여가 달라집니다. 주전 교체는 같은 포지션에서만 합니다. 자동 밴픽은 경기 시작 전 선택을 완료하고 강화 분기를 잠급니다.</p></section>
   <section class="${card}"><b class="text-sky-300">다음 경기 · ${esc(x.opponent?.name||'일정 대기')}</b>
    <p>${esc(K.owner(s,2))} · ${x.tactic} 추천 · 분석 정밀도 ${C.precision(s)}%</p>
    ${x.risk?'<p>상대 예상 강점 · '+S.strengths(picks)+'<br>밴 후보 · '+x.risk[1].name+' (숙련도 '+Mastery.value(...[x.risk[0],x.risk[1].id])+')</p>':''}
    <p>${esc(K.owner(s,3))} · 보강 추천 ${x.weak.pos} · ${C.regions[x.area][0]} 탐색</p>
    ${reports.slice(0,3).map(({p})=>'<p>'+esc(p.name)+' · '+p.pos+' OVR '+p.ovr+' · 잠재력 '+C.range(s,p).join('~')+'</p>').join('')}
    <p>1군 승격 추천 · ${esc(promotion?.name||'해당 없음')}</p>
   </section>
   <b class="block text-sky-200">주간 보고서 · 최근 4주</b>${info||'<p>다음 정규 경기 후 여기에 표시됩니다.</p>'}
   <b class="block text-sky-200">개별 지시 · 다음 훈련 예상</b>
   ${list(s).map((p,i)=>{
    const z=K.plan(s,p,x),o=a.personal[p.id]||{},h=D.HERO_MAP[z.heroId]||x.heroes.filter(h=>LeagueTools.getPosAllowedRoles(p.pos).includes(h.role)).sort((h,k)=>p.mastery[k.id]-p.mastery[h.id])[0];
    const branch=h?S.suggest(h,[],x.threats,Math.min(3,Math.floor(K.quality(s,2)/30))):0;
    return `<details data-person="${i}" class="${card}"><summary class="cursor-pointer"><b class="text-slate-100">${esc(p.name)} · ${i<5?'주전':i<s.roster.length?'후보':'2군'}</b> · ${names[z.goal]} ${hero(z.heroId)} ${z.warning?'⚠ 피로':''}</summary>
     <p>${z.role<0?'직접 관리':esc(K.owner(s,z.role))} · ${z.why} · 컨디션 ${p.cond} · OVR ${p.ovr}/${p.pot}</p>
     ${h?'<p>추천 픽 '+h.name+' · S '+(branch===1?'Ⅰ':'Ⅱ')+' · '+Powers.db[h.id].list[1+branch].text+'</p>':''}
     ${select('type-'+i,'개별 방침',K.instructions,o.type||0)}
     ${o.type===4?select('hero-'+i,'훈련 영웅',x.heroes.map(h=>h.name+' · '+p.mastery[h.id]),x.heroes.findIndex(h=>h.id===o.hero)):''}
     ${select('priority-'+i,'훈련 우선순위',['낮음','보통','높음','최우선'],o.priority??1)}
     ${btn('직접 훈련 설정','App.openPlayerDetail(App.state.'+(i<s.roster.length?'roster['+i:'academyRoster['+(i-s.roster.length))+'].id)')}
    </details>`
   }).join('')}
  </div>`
 }
 A.carePanel=function(){
  const root=document.querySelector('#care761'),y=root?.parentElement.scrollTop||0;
  const opened=root?[...root.querySelectorAll('details[open][data-person]')].map(el=>el.dataset.person):[];
  this.office('코칭 스태프 · 업무 위임',view(this.state),'care761');
  for(const i of opened)document.querySelector('[data-person="'+i+'"]')?.setAttribute('open','');
  document.getElementById('office').scrollTop=y
 };
 function save(s){s.autoCare=false;A.save();A.renderAll();A.carePanel()}
 A.careReset=function(mode){
  const s=this.state,prev=s.care||{};
  s.care={...K.defaults(),mode,reports:prev.reports,expenseWeek:prev.expenseWeek,settled:prev.settled,before:prev.before,personal:mode?prev.personal||{}:{}};
  save(s)
 };
 A.careChange=function(el){
  const s=this.state,a=s.care??=K.defaults(),[k,j]=el.dataset.care.split('-'),i=Number(j),v=Number(el.value);
  if(k==='mode'){a.mode=v;if(!v)a.rights.fill(false)}
  else if(k==='style')a.style=v;
  else if(k==='budget')a.budget=Math.max(0,Math.min(100000,Math.trunc(v)||0));
  else if(k==='rights'||k==='jobs')a[k][i]=el.checked;
  else{
   const p=list(s)[i],o=a.personal[p.id]??={};
   if(k==='hero')o.hero=A.getUnlockedHeroes()[v].id;
   else if(k==='type'){
    o.type=v;
    if(v===4&&!o.hero)o.hero=A.getUnlockedHeroes().find(h=>p.mastery[h.id]<100)?.id||A.getUnlockedHeroes()[0].id
   }else o.priority=v
  }
  save(s)
 }
})();

(()=>{
 const X=Powers,S=Strategy75,D=GAME_DATA;
 const labels=['고유','A','SⅠ','SⅡ','SS'];
 const locked=()=>!!BattleEngine.state||App.draft?.locked===true;
 function guide(h){
  const x=X.db[h.id];
  return `<section class="rounded-xl p-3 bg-sky-950/50 border border-sky-900 text-xs space-y-2">
   <b class="text-amber-300">◆ ${x.name}</b>
   ${x.list.map((e,i)=>`<p><b class="text-sky-300">${labels[i]}</b> · ${e.text}</p>`).join('')}
   <p>강점 · ${x.strong}　약점 · ${x.weak}</p>
   <p>조합 후보 · ${x.partner}　주의 · ${x.risk}</p>
   <p class="text-slate-400">추천은 참고용입니다. 별도 간격이 없으면 조건을 만족할 때마다 적용합니다. Q·R 회수는 기본 쿨 기준으로 사용 1회당 최대 15%입니다. 회복과 3초 방벽은 대상 최대 HP 기준이며 임시 방벽은 중첩되지 않습니다.</p></section>`;
 }
 function card(p,h,draft=false,readOnly=false){
  const id=h.id,x=X.db[id],v=Mastery.value(p,id),s=App.state,dr=App.draft;
  const path=X.selected(p,id),entry=p.paths?.[id],used=entry?.[1]===S.week(s)&&s.phase!=='transfer';
  const red=draft&&!App.isMyPlayer(p.id);
  const rec=draft?S.suggest(h,S.heroes((red?dr.redPicks:dr.bluePicks).filter(a=>a!==id)),S.heroes(red?dr.bluePicks:dr.redPicks)):x.default;
  const games=p.heroRecord?.[id]||[0,0];
  const can=!readOnly&&App.isMyPlayer(p.id)&&v>=90&&!locked()&&!used&&s.unlockedHeroes.includes(id);
  return `<details data-path="${id}" class="text-[11px] leading-relaxed text-slate-300 mt-1" ${draft&&!readOnly?'open':''}>
    <summary class="cursor-pointer text-teal-300 py-1">${x.name} · ${v>=100?'A · S'+path+' · SS':v>=90?'A · S'+path:v>=75?'A':'기본'}${v>=90&&!entry?' (기본값)':''}</summary>
    ${x.list.map((e,i)=>`<p class="${i===0||i===1&&v>=75||v>=90&&i===path+1||i===4&&v>=100?'text-white':'text-slate-400'}">${labels[i]} · ${e.text}${i===rec+1?' ★ 추천':''}</p>`).join('')}
    <p>v7.5 실전 ${games[0]}전 ${games[1]}승 · ${v<75?'75에 A':v<90?'90에 S':v<100?'100에 SS':'전체 해금'}</p>
    ${can?[1,2].map(k=>`<button class="btn px-3 py-2 m-1 rounded-lg bg-sky-800 disabled:opacity-40" ${entry?.[0]===k?'disabled':''} onclick="App.pathPick('${p.id}','${id}',${k},${draft})">S${k} 선택</button>`).join('')+`<p>${s.phase==='transfer'?'이적 기간 자유 변경':entry?'이번 주 1회 변경 가능':'최초 지정 무료 · 이후 주 1회 변경'}</p>`:v>=90&&used?'이번 주 변경 완료':''}
   </details>`;
 }
 Object.assign(App,{
  guide75:guide,card75:card,
  preview75(p,h,dr){const tmp={...p,paths:{...p.paths}};S.plan(this.state,tmp,h.id,dr.redPicks,dr.bluePicks);return tmp},
  pathPick(pid,id,k,draft){
   const p=this.findPlayerAnywhere(pid);
   if(!p||!this.isMyPlayer(pid)||locked()||!S.set(this.state,p,id,k))return;
   this.save();
   if(draft)this.renderDraft();
   else{
    const el=document.querySelector('[data-mastery-id="'+id+'"] details[data-path]');
    if(el){el.outerHTML=card(p,D.HERO_MAP[id]);document.querySelector('[data-mastery-id="'+id+'"] details[data-path]').open=true}
   }
  },
  powerToggle(){this.state.hidePowers=!this.state.hidePowers;this.save();this.renderDraft()},
  draft75(dr){
   return `<p class="text-xs text-slate-300">상대 조합 · ${dr.redPicks.length?S.strengths(dr.redPicks):'선택 대기'}　<button class="btn text-teal-300 py-2" onclick="App.powerToggle()">강화 연출 ${this.state.hidePowers?'꺼짐':'켜짐'}</button></p>`;
  },
  log75(u){
   const r=u.power;if(!r)return '';
   const x=X.db[u.heroId];
   return `<details class="text-[11px] text-teal-200"><summary class="py-1 cursor-pointer">${x.name} ${r.count[0]}회 · 강화 ${r.count.slice(1).reduce((a,b)=>a+b,0)}회</summary>
    <p>추가 피해 ${Math.round(r.damage)} · 회복 ${Math.round(r.heal)} · 보호막 ${Math.round(r.shield)} · 방어 ${Math.round(r.guard)}</p>
    <p>대기 회수 ${r.cd.toFixed(1)}초 · 제어 변화 ${r.cc.toFixed(2)}초</p>
    <p>${labels.map((n,i)=>n+' '+r.count[i]).join(' · ')}</p>
    <p>최근 발동 · 효과별 수치</p>${r.log.map(([at,i,name,val])=>`<p>${at}초 ${labels[i]} → ${name} · ${val}${['clean','cc','cq','cr'].includes(x.list[i].op)?'초':' HP'}</p>`).join('')}</details>`;
  }
 });
})();

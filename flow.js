window.Flow762=(()=>{
 const A=App,C=Club,S=()=>A.state,{open,delta,esc}=Panel762;
 const valid=s=>(s.incomingTrades||[]).filter(o=>s.roster.some(p=>p.id===o.wantPlayerId)&&s.aiTeams.find(t=>t.id===o.fromTeamId)?.roster.some(p=>p.id===o.offerPlayerId));
 function clear(){
  const s=S();s.incomingTrades=valid(s);A.save();A.renderAll();A.openTransfer('incoming')
 }
 const stops=['3연패','보유 자금 부족','주전 이적 제안','주전 컨디션 80 미만','시즌 영웅 패치'];
 function auto(){
  const s=S(),r=s.run762;
  if(!s.league){if(confirm('이전 9주 시즌을 정규 종료까지 진행할까요?'))A.fastForwardRegular();return}
  const resume=r&&r.year===s.season&&s.week<=r.to;
  const d=open('자동 경기 진행',`<p>현재 S${s.season} · W${s.week} / 18　자동 밴픽과 경기 정산을 진행합니다.</p>
   <p class="cost">${s.league.mode==='fast'?'고속 모드에서는 AI 간 간이 경기로 인해 개인상 집계가 제한됩니다.':''}</p>
   <h4>선택한 조건에서 일시 정지</h4>${stops.map((x,i)=>`<label style="display:block"><input type="checkbox" ${r?.checks?.[i]?'checked':''}> ${x}</label>`).join('')}
   <p>자금은 다음 정산의 선수·코치 급여 기준입니다. 정지 요청 시 현재 경기 정산과 저장까지 완료합니다.</p>
   <div class="line762">${resume?'<button value="0">W'+r.to+'까지 이어서</button>':''}${[1,3,5,18].map(n=>'<button value="'+n+'">'+(n===18?'정규시즌 종료까지':n+'경기')+'</button>').join('')}</div>`);
  d.querySelector('.line762').onclick=e=>{
   if(e.target.tagName!=='BUTTON'||!d.open)return;
   const n=+e.target.value;d.close();
   const checks=[...d.querySelectorAll('input')].map(v=>v.checked);
   const run=s.run762={year:s.season,from:s.week,to:n?Math.min(18,s.week+n-1):r.to,checks,ms:r?.ms||0};
   if(checks[4]&&s.patchNotes?.at(-1)?.season===s.season&&s.patchSeen762!==s.season){
    s.patchSeen762=s.season;run.reason=stops[4];A.save();A.renderAll();A.openPatchNotes();return
   }
   if(A.save())A.fastForwardRegular();else A.showSaveWarning('저장 실패로 자동 진행을 시작하지 않았습니다.')
  }
 }
 let started=0;
 function paint(box){
  const s=S(),r=s.run762;if(!r||r.reason||s.week>r.to||s.phase!=='regular')return;
  if(box.id==='batch761')started=performance.now();
  box.style.flexDirection='column';
  const n=r.to-s.week+1;
  const el=document.createElement('div');
  el.className='actions762';el.style.flexDirection='column';
  el.innerHTML=`<p>${s.week-r.from} / ${r.to-r.from+1}경기 완료 · 남은 시간 ${r.ms?'약 '+Math.ceil(n*r.ms/1000)+'초':'첫 경기 측정 중'}</p><button>이번 주 정산 후 중단</button>`;
  const b=el.querySelector('button');
  const pending=()=>{b.disabled=true;b.textContent='정산 후 중단 예정'};
  if(r.halt)pending();
  b.onclick=()=>{r.halt=true;pending();if(!s.league.pending&&box.id==='batch761')A.save()};
  box.append(el)
 }
 function boundary(s,offer){
  const r=s.run762;if(!r||r.reason)return;
  const first=s.roster.slice(0,5),cost=(s.roster.reduce((n,p)=>n+p.salary,0)+s.academyRoster.reduce((n,p)=>n+Math.max(50,Math.round(p.salary/10)*5),0)+C.pay(s))/2;
  const tests=[s.form?.endsWith('패패패'),s.money<cost,offer&&first.some(p=>p.id===offer.wantPlayerId),first.some(p=>p.cond<80)];
  if(started){r.ms=Math.round(performance.now()-started);started=0}
  r.reason=s.week>r.to?'진행 완료':r.halt?'주차 정산 후 중단':stops[tests.findIndex((v,i)=>v&&r.checks[i])]||''
 }
 function next(s){
  if(s.run762?.reason){A.showScreen('lobby');A.renderAll();A.toast(s.run762.reason+' · W'+(s.week-1)+' 저장 완료')}
  else A.fastForwardRegular()
 }
 function bulk(){
  const s=S(),transfer=s.phase==='transfer';if(transfer)A.syncRenewalState();
  const ps=s.roster.concat(s.academyRoster),cs=s.staff;
  const pay=(p,v)=>9*(s.roster.includes(p)?v:Math.max(50,Math.round(v/10)*5));
  const list=[];
  for(const item of transfer?A.renewal.items:[]){
   const p=ps.find(x=>x.id===item.playerId);
   if(p)list.push({p,item,label:(s.roster.includes(p)?'1군':'2군')+' '+p.pos,old:pay(p,item.oldSalary),lock:({retiring:'은퇴',signed:'계약 완료',released:'방출'})[item.status]})
  }
  for(const c of cs)if(c.until===s.season)list.push({p:c,label:C.roles[c.role],old:c.annual,lock:c.age>=64?'은퇴':c.nextAnnual?'갱신 완료':''});
  const d=open('선수 · 코치 일괄 재계약',`<div class="line762"><label><input type="checkbox" id="all762"> 전체 선택</label><select aria-label="공통 계약 기간">${[1,2,3].map(n=>'<option value="'+n+'">'+n+'시즌</option>').join('')}</select></div>
   <p>연봉 기준 · 만 원 · 선수 2~3시즌 8% 할인 · 코치는 기존 갱신가 적용. 선수는 이적 기간에만 갱신합니다.</p>
   <section>${list.map(x=>`<label class="tile762" style="display:block"><input type="checkbox" ${x.lock?'disabled':''}> ${esc(x.p.name)} · ${x.label} <b>${x.lock||''}</b><br>${x.old} → <span></span></label>`).join('')||'만료 대상이 없습니다.'}</section>
   <footer><p></p><button>선택 대상만 계약</button></footer>`);
  const q=k=>d.querySelector(k),boxes=[...d.querySelectorAll('section input')],all=q('#all762'),submit=q('footer button');
  function update(){
   const y=+q('select').value;
   let total=ps.reduce((n,p)=>n+pay(p,p.salary),0)+cs.reduce((n,c)=>n+(c.nextAnnual||c.annual),0);
   let count=0;
   list.forEach((x,i)=>{
    const {p,item,lock}=x,box=boxes[i];
    if(lock){box.parentNode.querySelector('span').textContent='—';if(item&&lock!=='계약 완료'||!item&&lock==='은퇴')total-=x.old;return}
    x.ask=item?A.calcRenewalPrice({...item,years:y},1):C.renewPrice(p);
    const annual=item?pay(p,x.ask):x.ask;
    box.parentNode.querySelector('span').innerHTML=annual+' '+delta(annual-x.old,-1)+(annual>s.money?' · 잔액 초과':'')+(!item&&p.age+y>=65?' · 65세 은퇴 우선':'');
    if(box.checked){total+=annual-x.old;count++}else if(!item)total-=x.old
   });
   all.checked=count>0&&count===list.filter(x=>!x.lock).length;all.indeterminate=count>0&&!all.checked;
   q('footer p').innerHTML=`${count}명 · 다음 시즌 예상 연봉 ${total}만 / 잔액 ${s.money}만<br>${total>s.money?'<b class="cost">잔액 부족 가능 · </b>':''}분할 지급, 선차감 없음. 미결 선수는 현 급여, 미계약 코치는 만료 가정.`;
   submit.disabled=!count;return count
  }
  all.onchange=()=>boxes.forEach(b=>{if(!b.disabled)b.checked=all.checked});d.onchange=update;update();
  submit.onclick=()=>{
   const count=update(),years=+q('select').value;
   if(!count||!d.open||![1,2,3].includes(years)||!confirm(count+'명과 '+years+'시즌 계약을 확정할까요?'))return;
   const selected=list.filter((x,i)=>boxes[i].checked&&!x.lock);
   if(S()!==s||selected.some(({item,p})=>item?item.status!=='pending'||p.retireYear===s.season:!cs.includes(p)||p.nextAnnual||p.age>=64||p.until!==s.season))return;
   for(const {p,item,ask} of selected){
    if(item){Object.assign(item,{status:'signed',years,finalSalary:ask,dealType:'요구액 수용'});p.salary=ask;p.contract=years}
    else if(C.renew(s,p,s.season))p.nextYears=years
   }
   d.close();if(transfer)A.syncRenewalState();A.save();A.closeModal();A.renderAll();A.toast(count+'명 계약 완료')
  }
 }
 function report(){
  const s=S(),logs=[...(s.logs762||[]),...(s.log762?[s.log762]:[])].reverse();
  const d=open('시즌 누적 훈련',`<select aria-label="보고 시즌">${logs.map((r,i)=>'<option value="'+i+'">S'+r.year+' · W'+r.from+'부터</option>').join('')}</select><section></section>`);
  const sel=d.querySelector('select');
  function show(){
   const r=logs[+sel.value];
   const rows=r?.players||Object.fromEntries(s.roster.concat(s.academyRoster).map(p=>[p.id,{name:p.name,ov:p.ovr,end:p.ovr,j:s.academyRoster.includes(p),g:{},train:0,rest:0}]));
   d.querySelector('section').innerHTML=`<p>${r?'자동 지출 '+r.spent+'만 · 기준은 첫 관측 시점 · 숙련도는 경기 포함':'첫 정산 전입니다. 현재 선수단을 표시합니다.'}</p>
   <p>코치 OVR · ${Object.values(r?.coaches||{}).map(([n,a,b])=>esc(n)+' '+a+' → '+b).join(' / ')||'기록 없음'}</p>`+
    Object.entries(rows).map(([id,x])=>{
     const p=s.roster.concat(s.academyRoster).find(p=>p.id===id),old=logs[+sel.value+1]?.players[id];
     const current=!r||s.log762===r,first=p&&s.roster.slice(0,5).find(v=>p.pos===v.pos);
     const advice=current&&p?(p.ovr>=p.pot?'잠재력 도달 · 영웅폭 확대':x.j&&first&&p.ovr>=first.ovr-3?'1군 승격 후보 · 주전과 3점 이내':x.train>=3&&x.end===x.ov?'성장 정체 · 기본기 집중 추천':p.pot-p.ovr>=10?'성장 여력 큼 · 유망주 집중 추천':'숙련도와 균형 성장'):'';
     return `<div class="tile762"><b>${x.j?'2군 · ':''}${esc(x.name)}</b> · OVR ${x.ov} → ${x.end} ${delta(x.end-x.ov)} ${p&&current?'/ 잠재 '+p.pot:''}
     <p>훈련 ${x.train} · 휴식 ${x.rest} ${old?' · 이전 집계 시즌 '+delta(old.end-old.ov):''}</p><b>${advice}</b>
     <details><summary>영웅별 성장 · ${Object.values(x.g).filter(a=>a[1]).length}종 S·SS 달성</summary>${Object.entries(x.g).map(([k,[v,grade]])=>Dname(k)+' +'+v+['',' S 달성',' SS 달성'][grade]).join(' / ')||'기록 없음'}</details></div>`
    }).join('')
  }
  const Dname=k=>GAME_DATA.HERO_MAP[k]?.name||'—';sel.onchange=show;show()
 }
 return {auto,paint,boundary,next,valid,clear,bulk,report}
})();

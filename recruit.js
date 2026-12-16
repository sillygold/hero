// Native dialog stack keeps the underlying list, form controls, focus and scroll position.
window.Panel762=(()=>{
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 function open(title,html){
  const d=document.createElement('dialog');d.className='panel762';d.setAttribute('aria-label',title);
  d.innerHTML=`<header><strong>${esc(title)}</strong><button aria-label="닫고 돌아가기">닫기 ×</button></header><article>${html}</article>`;
  document.body.append(d);d.querySelector('button').onclick=()=>d.close();
  d.onclose=()=>d.remove();d.showModal();return d
 }
 const delta=(v,better=1)=>`<small class="${better*v>0?'gain':better*v<0?'cost':''}">${v>0?'+':''}${+v.toFixed(2)}</small>`;
 return {esc,open,delta}
})();
window.Recruit=(()=>{
 const {esc,open,delta}=Panel762,A=App,C=Club,T=LeagueTools,D=GAME_DATA,S=()=>A.state;
 const money=n=>n.toLocaleString('ko-KR'),mean=(ps,k)=>ps.reduce((a,p)=>a+p[k],0)/ps.length;
 const safe=id=>encodeURIComponent(id).replaceAll("'","%27"),star=(s,p)=>s.roster.slice(0,5).find(v=>v.pos===p.pos);
 const academy=n=>Math.max(50,Math.round(n/10)*5);
 const hero=id=>D.HERO_MAP[id]?.name||'—',most=p=>(p.most||[]).map(hero).join(' · ')||'—';
 const values=p=>D.HEROES.map(h=>p.mastery?.[h.id]??null);
 const breadth=p=>D.HEROES.filter(h=>p.mastery?.[h.id]>=75).map(h=>h.id);
 const source=['전체 시장','국내','FA','경매','스카우트','주전','벤치','아카데미','국제'];
 function rows(s=S()){
  const out=[],add=(p,type,t,price)=>{
   const own=type>=5&&type<=7,known=own||p.scouted;
   const lohi=known?[p.pot,p.pot]:C.range(s,p);
   const pot=(lohi[0]+lohi[1])/2,fee=price??(type===2?T.calcFaFee(p,s.facilities.scout):T.calcTradeValue(p));
   const premium=type===1&&s.league&&!League.willing(p,t,s)?.5:0;
   const pay=type===1?Math.round(T.calcMarketSalary(p.ovr,p.pot,p)*(1+premium)):p.salary;
   const first=star(s,p),diff=first?p.ovr-first.ovr:null;
   const wages=9*pay,ability=Math.max(0,...values(p)),gap=pot-p.ovr;
   const cost=fee+wages,quality=C.scout(s);
   const traits=(p.traits||[]).reduce((z,n)=>z+(Traits.catalog.find(x=>x.name===n)?.bad?-1:1),0);
   const extra=breadth(p).filter(k=>!first||!breadth(first).includes(k));
   const need=s.roster.filter(q=>p.pos===q.pos).length<2;
   const value=(p.ovr-40+gap*(p.age<=23?.38:.1)+traits*(quality>15?1.4:.7)+extra.length+Number(need)*3)*1000/Math.max(1,cost);
   const good=value>=6&&(diff>=-4||need);
   const reason=own?'우리 구단 소속':type===8?'국제대회 소속 · 직접 이적 불가':fee>s.money?'영입 비추천 · 이적료 부족':p.age<=21&&gap>=14&&pot>=80?'특급 유망주 · 큰 성장 여력':
    first?.age>=26&&p.age<=23&&diff>=-5?'세대교체 추천 · 주전 연령':
    diff>0?'즉시 전력감 · 주전보다 우위':good?'가성비 영입 · 연간 비용 대비 기량':
    extra.length&&diff>=-5?'영웅폭 보강 · '+extra.map(hero).join('/') : need&&diff>=-7?'후보 선수 추천 · 백업 부족':'영입 비추천 · 전력·비용 검토';
   const team=t?.name||source[type],club=t?.id||(own?'player':source[type]);
   out.push({id:p.id,p,type,team,club,t,own,known,pot,gap,lohi,fee,pay,wages,ability,value,good,first,diff,reason,extra,traits,
    label:known?String(p.pot):lohi.join('~'),age:p.age,ovr:p.ovr,contract:[2,3,4].includes(type)?0:p.contract||0})
  };
  s.roster.forEach((p,i)=>add(p,i<5?5:6));s.academyRoster.forEach(p=>add(p,7));
  for(const t of s.aiTeams)for(const p of t.roster)add(p,1,t);
  for(const p of s.faPool)add(p,2);
  const a=s.pendingAuction;if(a&&!a.finished)add(a.player,3,null,a.highBid);
  for(const x of s.scouting.reports)if(x.until>=C.week(s))add(x.p,4,null,x.fee);
  for(const t of s.masters?.intlTeams||[])for(const p of t.roster)if(!out.some(x=>x.id===p.id))add(p,8,t);
  return out
 }
 const saved=id=>S().watch762?.find(w=>w.id===id);
 function controls(id){
  const key=safe(id);
  return `<span class="actions762"><button type="button" onclick="event.stopPropagation();Recruit.compare('${key}')">선수 비교</button><button data-fav="${key}" type="button" onclick="event.stopPropagation();Recruit.toggle('${key}')">${saved(id)?'★ 관심 해제':'☆ 관심'}</button></span>`
 }
 function toggle(key){
  const id=decodeURIComponent(key),s=S(),items=s.watch762??=[],x=rows().find(x=>x.id===id);
  if(saved(id))s.watch762=items.filter(w=>w.id!==id);
  else if(x)items.push({id,name:x.p.name,fee:x.fee,team:x.team,club:x.club});
  A.save();document.querySelectorAll('[data-fav]').forEach(b=>{if(b.dataset.fav===key)b.textContent=saved(id)?'★ 관심 해제':'☆ 관심'});
  document.querySelectorAll('.market762').forEach(d=>d.refresh())
 }
 function snippet(x){
  const w=saved(x.id);
  return `<div class="hint762">OVR ${x.ovr} ${x.first?'주전 대비 '+delta(x.diff):'주전 공석'} · ${x.age}세 · 잠재 ${x.label} · ${x.type===3?'현재 입찰':'이적료'} ${money(x.fee)} · 연봉 ${money(x.wages)}만<br>${esc(x.p.traits?.join(' · '))}　<b>${esc(x.reason)}</b>
  ${w?'<p>관심 등록 후 이적료 '+delta(x.fee-w.fee,-1)+(x.club!==w.club?' · '+esc(w.team)+' → '+esc(x.team):'')+(x.contract===1&&![2,3,4].includes(x.type)?' · 계약 만료 예정':'')+'</p>':''}
  ${controls(x.id)}</div>`
 }
 function card(p){
  const x=rows().find(x=>x.p===p);return x?snippet(x):''
 }
 const keys={age:'나이',ovr:'OVR',pot:'잠재력',gap:'성장 여력',fee:'이적료',wages:'연봉',contract:'계약 기간',ability:'최고 숙련도',value:'가성비'};
 function market(watch=false){
  const d=open('영입 후보 분석',`<form><div class="line762"><select name="type" aria-label="시장">${source.slice(0,5).map((x,i)=>'<option value="'+i+'">'+x+'</option>').join('')}</select>
  <select name="pos" aria-label="포지션"><option value="">전 포지션</option>${D.POSITIONS.map(p=>'<option>'+p+'</option>').join('')}</select>
  <select name="sort" aria-label="정렬">${Object.entries(keys).map(([k,v])=>`<option value="${k}" ${k==='ovr'?'selected':''}>${v}순</option>`).join('')}</select>
  <label><input type="checkbox" name="asc"> 오름차순</label><label><input type="checkbox" name="watch" ${watch?'checked':''}> 관심만</label></div>
  <details><summary>복수 조건 · 만 원 단위</summary><div class="line762">
  ${Object.entries(keys).map(([k,v])=>`<label>${v} ${['fee','age','wages'].includes(k)?'이하':'이상'} <input name="${k}" type="number" min="0"></label>`).join('')}
  <select aria-label="숙련 영웅" name="hero"><option value="">최고 숙련도 기준</option>${D.HEROES.map(h=>'<option value="'+h.id+'">'+h.name+'</option>').join('')}</select>
  <label><input type="checkbox" name="better">주전 초과</label><label><input type="checkbox" name="young">유망주 (23세 이하)</label><label><input type="checkbox" name="cheap">가성비</label><button type="reset">초기화</button></div></details></form>
  <p>미조사 잠재력과 성장 여력은 추정 구간의 중간값 기준입니다. 영입은 기존 시장에서 진행하세요.</p><div class="line762"><button id="multi762">선택 비교</button><span></span></div><section></section>`);
  d.classList.add('market762');const f=d.querySelector('form'),list=d.querySelector('section'),btn=d.querySelector('#multi762'),chosen=new Set();
  let page=0;
  function refresh(){
   const filters=Object.fromEntries(new FormData(f)),all=rows(),a=all.filter(x=>{
    if(filters.watch?!saved(x.id):x.type>4)return false;
    if(+filters.type&&+filters.type!==x.type||filters.pos&&x.p.pos!==filters.pos||filters.better&&!(x.diff>0)||filters.young&&x.age>23||filters.cheap&&!x.good)return false;
    if(filters.hero)x.ability=x.p.mastery?.[filters.hero]??-1;
    return Object.keys(keys).every(k=>filters[k]===''||(['fee','age','wages'].includes(k)?x[k]<=+filters[k]:x[k]>=+filters[k]))
   }).sort((a,b)=>(a[filters.sort]-b[filters.sort])*(filters.asc?1:-1));
   const gone=filters.watch?(S().watch762||[]).filter(w=>!all.some(x=>x.id===w.id)):[];
   page=Math.min(page,Math.max(0,Math.ceil(a.length/12)-1));
   btn.nextElementSibling.textContent=a.length+'명 · '+(page+1)+'쪽';
   list.innerHTML=a.slice(page*12,page*12+12).map(x=>`<div class="tile762"><label><input type="checkbox" data-sel="${safe(x.id)}" ${chosen.has(x.id)?'checked':''}> <b>${esc(x.p.name)}</b> · ${x.p.pos} · ${esc(x.team)} · ${x.contract}시즌</label>${snippet(x)}</div>`).join('')+
    gone.map(w=>`<p>${esc(w.name)} · ${History74.get(S().book,w.id)?.retiredAt?'은퇴':'시장 이탈 · 만료'} <button data-fav="${safe(w.id)}" onclick="Recruit.toggle('${safe(w.id)}')">★ 관심 해제</button></p>`).join('')+
    (page?'<button data-page="-1">이전</button>':'')+((page+1)*12<a.length?'<button data-page="1">다음</button>':'')+(!a.length&&!gone.length?'조건에 맞는 선수가 없습니다.':'');
   btn.textContent='선택 비교 ('+chosen.size+'/3)';btn.disabled=!chosen.size
  }
  d.refresh=refresh;f.onsubmit=e=>e.preventDefault();f.oninput=()=>{page=0;refresh()};f.onreset=()=>setTimeout(f.oninput);
  list.onchange=e=>{const id=decodeURIComponent(e.target.dataset.sel);if(chosen.has(id))chosen.delete(id);else if(chosen.size<3)chosen.add(id);else alert('최대 3명까지 선택할 수 있습니다.');refresh()};
  list.onclick=e=>{if(e.target.dataset.page){page+=+e.target.dataset.page;refresh();d.querySelector('article').scrollTop=0}};
  btn.onclick=()=>compare([...chosen].map(safe));refresh()
 }
 function career(p){
  const r=History74.get(S().book,p.id);if(!r)return {};
  const a=[0,0,0,0,0,0];for(const line of Object.values(r.lines||{}))a.forEach((_,i)=>a[i]+=line[i]);
  const [g,w,k,d,b,m]=a;if(!g)return {c:r.honors.some(x=>['league','world'].includes(x[1]))?r.honors.filter(x=>['league','world'].includes(x[1])).length:null};
  return {g,win:+(100*w/g).toFixed(1),kda:r.lines.legacy?.[0]?null:+((k+b)/Math.max(d,1)).toFixed(2),m,c:r.honors.filter(x=>['league','world'].includes(x[1])).length}
 }
 function projection(x,j=false){
  const s=S(),ps=s.roster.concat(s.academyRoster),first=s.roster.slice(0,5),full=s.roster.length>=7;
  const youth=j||full&&[2,3].includes(x.type),blocked=youth?s.academyRoster.length>=7:full;
  const add=(youth?academy(x.pay):x.pay)*9,old=ps.reduce((n,p)=>n+9*(s.roster.includes(p)?p.salary:academy(p.salary)),0);
  const age=mean(ps,'age'),ov=mean(first,'ovr'),after=mean([...ps,x.p],'age');
  const change=x.first?x.diff/5:0;
  const pool=a=>new Set(a.flatMap(breadth)).size;
  const coverage=pool(first.map(p=>p===x.first?x.p:p))-pool(first);
  return `<div class="tile762"><b>${esc(x.p.name)} · ${youth?'아카데미':'1군'} ${blocked?'정원 초과':'합류 가정'}</b>
   <p>잔액 ${money(s.money-x.fee)}만 · 선수단 연봉 ${money(old+add)}만 ${delta(add,-1)} · 평균 나이 ${after.toFixed(2)} ${delta(after-age,-1)}</p>
   <p>같은 포지션 ${s.roster.filter(p=>p.pos===x.p.pos).length}명 · 합류만으로 주전 변동 없음</p>
   ${x.first?`<p>${esc(x.first.name)} 대신 기용 시 OVR ${delta(x.diff)} · 주전 평균 ${ov.toFixed(1)} → ${(ov+change).toFixed(1)} ${delta(change)} · 주전 A 이상 영웅폭 ${delta(coverage)}<br>${most(x.first)} → ${most(x.p)}</p>`:''}
   ${x.type===3?'현재 최고가 기준 · 낙찰가에 따라 변동':x.type===1&&!x.t.roster.some(q=>q!==x.p&&q.pos===x.p.pos)?'구단 핵심 · 교환 협상 필요':''}</div>`
 }
 // Only navigate to the existing market. Recheck availability when opened.
 function route(x){
  const s=S();
  if(x.type===1){
   const sale=s.league&&A.isTransferWindow()&&x.t.roster.some(p=>p!==x.p&&p.pos===x.p.pos)&&League.willing(x.p,x.t,s,.5);
   return sale?'국내 영입':'교환 협상'
  }
  if(x.type===4)return '영입 보고서';
  if(x.type===2||x.type===3)return A.isTransferWindow()?(x.type===2?'FA 영입':'경매 입찰'):'이적 기간 전용';
  return ''
 }
 function visit(key){
  const x=rows().find(x=>x.id===decodeURIComponent(key)),label=x&&route(x);
  if(!label||label==='이적 기간 전용')return A.toast('현재 영입 대상이 아닙니다.');
  for(const el of document.querySelectorAll('dialog.panel762[open]'))el.close();
  A.closeSubModal();
  if(label==='교환 협상'){
   Object.assign(A.trade,{aiTeamId:x.club,aiPlayerId:x.id,myPlayerId:null,cash:0});
   A.openTransfer('trade')
  }else if(x.type===1){
   A.market76(x.t.tier,D.POSITIONS.indexOf(x.p.pos)+1,0,0,x.id)
  }else if(x.type===4)A.openSearch();
  else A.openTransfer(x.type===2?'fa':'auction');
  const target=Array.from(document.querySelectorAll('#modal-box [data-fav]')).find(el=>el.dataset.fav===key);
  if(target){
   const box=target.closest('.hint762')?.parentElement||target.parentElement;
   box.classList.add('target762');
   requestAnimationFrame(()=>box.scrollIntoView({block:'center',behavior:'instant'}))
  }
 }
 function destination(x){
  const name=route(x);
  return !name?'':`<button class="go762" data-visit="${safe(x.id)}" ${name==='이적 기간 전용'?'disabled':''}>${name} →</button>`
 }
 function best(x){
  const ids=S().unlockedHeroes.filter(id=>Number.isFinite(x.p.mastery?.[id]));
  const id=ids.sort((a,b)=>x.p.mastery[b]-x.p.mastery[a])[0];
  return id?{name:hero(id),v:x.p.mastery[id]}:null
 }
 function compare(keys){
  const all=rows(),xs=[keys].flat().slice(0,3).map(k=>all.find(x=>x.id===decodeURIComponent(k))).filter(Boolean);
  if(!xs.length)return;
  const d=open('선수 비교',`<label>비교 기준 <select aria-label="비교 기준">${all.filter(x=>!xs.includes(x)).sort((a,b)=>Number(b.p.pos===xs[0].p.pos)-Number(a.p.pos===xs[0].p.pos)).map(x=>`<option value="${safe(x.id)}">${esc(x.team)} · ${x.p.pos} · ${esc(x.p.name)} (${x.ovr}) #${esc(x.id.slice(-4))}</option>`).join('')}</select></label>
   <p>${xs.length>1?"좌우로 밀어 다른 후보 확인 · ":""}후보 − 기준 · 만 원 단위 · 초록은 유리한 차이</p><section></section>`);
  d.classList.add('review762');
  d.addEventListener('click',e=>{const k=e.target.closest('[data-visit]')?.dataset.visit;if(k)visit(k)});
  const sel=d.querySelector('select');if(xs[0].first&&!xs.some(x=>x.p===xs[0].first))sel.value=safe(xs[0].first.id);
  function draw(){
   const ref=all.find(x=>x.id===decodeURIComponent(sel.value)),cols=[ref,...xs];if(!ref)return;
   const span=(x,gap=false)=>{
    if(x.known&&ref.known)return gap?x.gap:x.pot;
    const interval=a=>a.lohi.map(n=>n-(gap?a.ovr:0));
    const [lo,hi]=interval(x),[a,b]=interval(ref);
    const tip=x===ref?'':'<br>차이 '+delta(lo-b)+' ~ '+delta(hi-a);
    return (x.known?lo:lo+'~'+hi+' 추정')+tip
   };
   const line=(label,get,dir=1)=>{const base=get(ref);return '<tr><th>'+label+'</th>'+cols.map((x,i)=>{
    const v=get(x);return '<td>'+(v??'기록 없음')+(i&&Number.isFinite(v)&&Number.isFinite(base)?' '+delta(v-base,dir):'')+'</td>'
   }).join('')+'</tr>'};
   const table=body=>`<div class="scroll762"><table style="min-width:${78+cols.length*112}px"><thead>${line('선수',x=>esc(x.p.name)+'<br><small>'+x.p.pos+' · '+source[x.type]+'</small>')}</thead><tbody>${body}</tbody></table></div>`;
   cols.forEach(x=>x.stats=career(x.p));
   d.querySelector('section').innerHTML=table(
    line('이동',x=>x===ref?'비교 기준':destination(x)||'—')+
    line('OVR',x=>x.ovr)+line('잠재력',x=>span(x))+
    line('특성',x=>esc(x.p.traits?.join(' · ')||'—'))+
    line('최고 숙련',x=>{const h=best(x),b=best(ref);return h?esc(h.name)+' '+(+h.v.toFixed(1))+(x!==ref&&b?' '+delta(h.v-b.v):''):null})+
    line('S 이상',x=>S().unlockedHeroes.filter(id=>x.p.mastery?.[id]>=90).length)+
    line('1군 연봉',x=>x.wages,-1)+line('이적료',x=>x.own?'보유':x.fee,-1)+
    [['개인 기량','mech'],['운영','macro'],['팀워크','team'],['컨디션','cond'],['나이','age',-1]].map(([l,k,v])=>line(l,x=>x.p[k],v)).join('')+
    line('성장 단계',x=>x.age<=19?'초기':x.age<=23?'성장':x.age<=26?'성숙':'베테랑')+
    line('성장 여력',x=>span(x,true))+
    line('주력',x=>most(x.p))+
    [[75,90,'A'],[90,100,'S'],[100,101,'SS']].map(([a,b,l])=>line(l+' 보유',x=>values(x.p).filter(v=>v>=a&&v<b).length)).join('')+
    line('잔여 계약',x=>x.contract,0)+line('현재 연봉',x=>[2,3,4].includes(x.type)?'미계약':(x.type===7?academy(x.p.salary):x.p.salary)*9,-1)+
    [['실전 수','g'],['승률 %','win'],['KDA','kda'],['MVP','m'],['우승','c']].map(([l,k])=>line(l,x=>x.stats[k])).join(''))+
    `<details><summary>전체 영웅 숙련도 및 강화 · 46종</summary>${table(D.HEROES.map(h=>line(h.name,x=>S().unlockedHeroes.includes(h.id)?x.p.mastery?.[h.id]:'잠김')+line('강화',x=>{
     const v=x.p.mastery?.[h.id];return v==null||!S().unlockedHeroes.includes(h.id)?'미해금':v<75?'기본':v<90?'A':'A · S'+(Powers.selected(x.p,h.id)===1?'①':'②')+(v===100?' · SS':'')
    })).join(''))}</details>
    <p>1군 연봉은 기준 선수와 후보의 1군 환산액입니다. 최고 숙련은 해금 영웅 중 각 선수의 최고치입니다. 화면 이동만으로 계약되지 않습니다. 실제 성적은 전술에 따라 달라집니다.</p><p>실전 기록은 간이 경기 제외 · 우승은 해당 선수의 등록 기록 기준 · 조사 오차 기준 ${C.error(S())} · ${C.scout(S())?'스카우터 평가':'무료 기본 평가'}</p>`+
    xs.filter(x=>!x.own).map(x=>'<p><b>'+esc(x.reason)+'</b> '+(C.scout(S())>=15?'특성 순점 '+x.traits+' · 주전 대비 추가 A 이상 '+x.extra.length+'종 · 비용 효율 '+x.value.toFixed(1):'')+'</p>'+projection(x)+(x.type===4?projection(x,true):'')).join('')
  }
  sel.onchange=draw;draw()
 }
 return {snippet,rows,controls,card,compare,market,toggle,projection}
})();

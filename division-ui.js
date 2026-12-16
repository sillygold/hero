// Division views share the existing office and career dialogs.
(()=>{
const L=League,A=App,S=()=>A.state,H=History74,D=GAME_DATA,C=Club,T=LeagueTools;
const money=T.formatKRW,me='player',id=t=>t.id||me;
const esc=x=>String(x??'—').replace(/[<>&"']/g,'');
const name=k=>k===me?A.getMyTeamName():esc(S().book.names[k]||A.getTeamById(k)?.name||k);
const modes={balanced:'균형',precise:'정밀',fast:'고속'};
const box=s=>'<section class="p-3 bg-slate-900 rounded-xl border border-slate-700 space-y-2 break-words">'+s+'</section>';
const btn=(text,fn,on=false)=>`<button class="btn px-2.5 py-2 rounded-lg font-bold ${on?'bg-sky-700 text-white':'bg-slate-800 text-sky-200'}" onclick="App.${fn}">${text}</button>`;
const row=a=>'<div class="flex flex-wrap gap-1">'+a.join('')+'</div>';
const link=k=>k?btn(esc(H.get(S().book,k)?.name),"bio('"+k+"')"):'—';
const old=A.openStandings;
function selector(d){
 return box('<b class="text-sky-300">시작 리그</b>'+row([3,2,1].map(i=>btn(i+'부 '+L.titles[i],'startTier('+i+')',i===d)))+'<p>'+['','최고 리그와 국제대회 도전','중위권 경쟁과 승격 도전','추천 · 신생 구단에서 세계 정상까지'][d]+'</p>')
}
function banner(s){
 return `<div class="card p-2 text-xs flex flex-wrap gap-1 items-center justify-between">${s.league?
 btn(s.tier+'부 '+L.titles[s.tier]+'  ›','openStandings()',true)+'<span>명성 '+s.rep+'</span>'+btn(modes[s.league.mode]+' · 저장','leagueOptions()')+
 (s.phase==='regular'&&s.week===19?btn('정규 결산','finishRegularSeason()',true):''):
 '기존 9주 유지 · 다음 시즌 1부에서 18주 시작'+btn('백업','leagueOptions()')}</div>`
}
function summary(){
 const s=S(),l=s.league,v=l.bill.player,d=s.tier,n=l.moves.player;
 if(!v)return '';
 return `<div class="space-y-1 text-xs text-amber-200"><p>${d}부 ${l.order[d].indexOf(me)+1}위 · ${d===n?'잔류':d>n?'▲ 승격':'▼ 강등'} → 다음 시즌 ${n}부</p>
 <p>리그 우승 · ${name(l.award[d].club)} / 국제 · ${name(s.masters.champion)}</p>
 <p>상금 ${money(v.base)} · 승격 ${money(v.bonus)} · PO ${money(v.play)} · 국제 ${money(v.extra)}</p>
 <p>은퇴 확정 · ${[...s.roster,...s.academyRoster].filter(p=>p.retireYear===s.season).map(p=>esc(p.name)).join(' · ')||'없음'}</p>
 ${btn('승강·시상 결과','leagueHub('+d+',2)')}</div>`
}
const marketLink=()=>btn('국내 30구단','market76()');
Object.assign(L,{selector,banner,summary,marketLink});
function leagueOptions(){
 const l=S().league;
 A.office('경기 설정 · 저장', (l?box(row(Object.keys(modes).map(k=>btn(modes[k],"setLeagueMode('"+k+"')",k===l.mode)))+
 '<p>정밀은 전 경기, 균형은 소속 리그와 1부 소속 시 국제대회, 고속은 내 경기를 60Hz로 계산합니다. 순위 결정전은 자동 실전이며 정규 성적에서 제외합니다.</p><p>변경은 이후 경기에 적용합니다. 간이 경기가 섞인 대회는 해당 실전 개인상을 선정하지 않습니다.</p>'):'')+
 box('<p>선수 계약 단가 × 9와 코치 연봉을 정규 일정에 분할합니다. 새 리그에서는 2주마다 성장·컨디션·아카데미를 정산합니다.</p>'+
 btn('파일 백업','backup76()')+'<label class="block">백업 복원<input type="file" accept=".json" class="block max-w-full" onchange="App.restore76(this.files[0])"></label>'),'leagueOptions')
}
function standings(d){
 const tied=(k,t)=>{
 const ids=L.table(d).filter(v=>L.club(v.id).wins===t.wins).map(v=>v.id);if(ids.length<2)return '';
 const h=S().schedule.flat().filter(m=>m.winner&&[m.a,m.b].includes(k)&&ids.includes(m.a)&&ids.includes(m.b));
 const po=S().league.ties.filter(m=>m.d===d&&[m.a,m.b].includes(k)&&m.winner);
 const result=a=>a.filter(m=>m.winner===k).length+'승 '+a.filter(m=>m.winner!==k).length+'패';
 const wins=(a,id)=>a.filter(m=>m.winner===id).length;
 const equal=ids.filter(i=>i!==k&&wins(S().schedule.flat().filter(m=>ids.includes(m.a)&&ids.includes(m.b)),i)===wins(h,k));
 const lot=po.length&&equal.some(i=>wins(S().league.ties.filter(m=>m.d===d),i)===wins(po,k));
 const reason=po.length?'결정전 '+result(po)+(lot?' · 고정 추첨':''):!equal.length?'상대 승수':!S().league.order[d]?'잠정 ID순':'경계 밖 ID순';
 return '<small class="block text-sky-300">동률 상대 '+result(h)+' · '+reason+'</small>'
 };
 const rows=L.table(d).map((v,i)=>{
  const k=v.id,t=L.club(k),up=d>1&&!i,down=d<3&&i>=8,po=!up&&i<(d===1?4:5);
  const mark=down?'▼ 강등':up?'▲ 승격':po?d===1?'PO':'승격 PO':'잔류';
  return `<button style="display:grid;grid-template-columns:18px 1fr 78px 56px" class="items-center w-full py-2 text-left border-b border-slate-800 ${k===me?'bg-sky-950 text-white':''}" onclick="App.club76('${k}')"><b>${i+1}</b><span class="min-w-0 break-words"><span style="color:${t.color||'#38bdf8'}">${v.badge}</span> ${name(k)}${tied(k,t)}<small class="block text-slate-400 tracking-widest">${t.form||'—'}</small></span><span>${t.wins+t.losses} · ${t.wins}-${t.losses}<small class="block text-slate-400">득실 ${t.wins-t.losses}</small></span><b class="${down?'text-rose-300':up?'text-emerald-300':po?'text-amber-300':'text-slate-400'}">${mark}</b></button>`
 });
 return box('<p>순위 · 구단 / 최근 5경기　 경기 · 승-패　구간</p>'+rows.join('')+'<p>단판 승수 → 동률 그룹 상대 승수 → 진출·강등 경계 순위 결정전. 경계 동률팀 전원이 한 번씩 맞붙고 결정전 승수도 같으면 시즌 고정 추첨으로 정합니다. 경계 밖 동률은 ID순입니다.</p>')
}
function list(d,w){
 const s=S(),l=s.league,po=L.post(d),items=w===19?[...l.ties.filter(m=>m.d===d),...(po?.semis||[]),po?.final].filter(Boolean):s.schedule[w-1].filter(m=>m.d===d);
 const nav=d?'<select aria-label="주차" class="bg-slate-800 rounded-lg p-2" onchange="App.leagueHub('+d+',1,+this.value)">'+Array.from({length:19},(_,i)=>'<option value="'+(i+1)+'" '+(i+1===w?'selected':'')+'>'+(i===18?'순위 결정 · 플레이오프':(i+1)+'주')+'</option>').join('')+'</select>':'';
 return nav+(items.map(m=>box('<b class="text-sky-200">'+(m.tie?'순위 결정전':m.bo?'결승':w===19?'4강':'홈 · 원정')+'</b> '+name(m.a)+' vs '+name(m.b)+'<p>'+(m.winner?'🏅 '+name(m.winner):'예정')+(m.bo?' · '+m.scoreA+' : '+m.scoreB:'')+'</p>'+
 (m.logs?.map((v,j)=>game(v,m,j)).join('')||(m.winner?'간이 경기 · 개인 통계 없음':'')))).join('')||box('정규리그 종료 후 대진이 확정됩니다.'))
}
function game(v,m,j){
 const g=D.MAPS.find(a=>a.id===v.map);
 return '<details><summary class="text-amber-200 cursor-pointer py-2">'+(j+1)+'세트 · '+g.name+' · '+v.time+'초 · 경기 기록</summary>'+
 [0,1].map(i=>'<p class="mt-2 font-bold text-sky-200">'+name(!i?v.blue:v.blue===m.a?m.b:m.a)+' · 밴 '+v.bans[i].map(k=>D.HERO_MAP[k].name).join(' / ')+'</p>'+
 v.rows.filter(x=>x[8]===i).map(([k,h,a,b,c,damage,heal,shield])=>'<div class="border-b border-slate-800">'+(v.star===k?'★ MVP ':'')+link(k)+' '+D.HERO_MAP[h].name+' '+a+'/'+b+'/'+c+'<br>피해 '+damage+' · 회복 '+heal+' · 보호막 '+shield+'</div>').join('')).join('')+'</details>'
}
function past(d,i){
 const s=S(),l=s.league,a=l.archives,n=a.length;
 if(!n)return box('시즌 종료 후 기록됩니다.');
 i=Number.isInteger(i)?i:n-1;
 const y=H.unpack(a[i])[0],r=d?y.div[d-1]:y.international;
 const nav=row([i?btn('이전','leagueHub('+d+',2,0,'+(i-1)+')'):'','<b class="p-2 text-white">S'+y.y+'</b>',i<n-1?btn('다음','leagueHub('+d+',2,0,'+(i+1)+')'):'']);
 const best=d?Object.keys(l.records).sort((a,b)=>L.club(b).titles[d]-L.club(a).titles[d])[0]:null;
 const byRate=d?Object.keys(l.records).filter(k=>l.records[k][d-1][1]).map(k=>[k,l.records[k][d-1]]).sort(([,a],[,b])=>b[0]/b[1]-a[0]/a[1])[0]:null;
 return nav+box('<b class="text-amber-200">🏆 '+name(r.club)+'</b>'+(d?'<p>준우승 '+name(r.runner)+' · PO '+name(r.po)+'</p><p class="text-emerald-300">▲ '+(r.up.map(name).join(' · ')||'—')+'</p><p class="text-rose-300">▼ '+(r.down.map(name).join(' · ')||'—')+'</p>':'<p>국내 대표 '+y.finalists.map(name).join(' · ')+'</p>')+
 '<p>국제 우승 '+name(y.world)+'</p>')+box('<b>시상식 · '+(r.full||r.winners.worldMvp?'실전':'간이 포함 · 운영 중심')+'</b>'+Object.entries(r.winners).map(([k,p])=>'<p>'+(k==='po'&&d>1?'승격 PO MVP':H.labels[k]||k)+' '+link(p)+'</p>').join('')+'<p>올해의 구단 '+name(r.club)+' · 코치 '+esc(r.coach?.name)+'</p>')+
 (d?box('리그 최다 우승 '+name(best)+' '+L.club(best).titles[d]+'회<p>정규 최고 승률 '+name(byRate[0])+' '+(100*byRate[1][0]/byRate[1][1]).toFixed(1)+'%</p>'+btn('리그 최다 출전 확인','top76('+d+')')):'')
}
function leagueHub(d=S().tier,tab=0,w=Math.min(S().week,19),i){
 if(!d){if(!tab)tab=1;w=19}
 A.office('국내 리그 · 세계 대회',row([1,2,3,0].map(k=>btn(k?k+'부 '+L.titles[k]:'국제','leagueHub('+k+','+tab+')',d===k)))+
 row(['순위','일정·결과','역대·시상'].map((x,j)=>!d&&!j?'':btn(x,'leagueHub('+d+','+j+')',tab===j)))+
 (tab===0?standings(d):tab===1?list(d,w):past(d,i)),'hub76')
}
function club76(k){
 const t=L.club(k),s=S();
 const history=s.league.archives.slice(-8).map(x=>H.unpack(x)[0]).map(y=>{const d=y.div.find(d=>d.order.includes(k));return 'S'+y.y+' '+d.rep[d.order.indexOf(k)]});
 A.office(name(k),btn('순위표','leagueHub('+t.tier+')')+
 box('<b>'+L.titles[t.tier]+' · 명성 '+t.rep+' · '+(L.styles[t.policy]||'직접 운영')+'</b><p>창단 S'+t.founded+' · 최초 '+t.origin+'부 · 최고 '+t.best+'부 · 현재 '+(L.table(t.tier).findIndex(v=>v.id===k)+1)+'위 · 역대 최고 '+(t.place||'—')+'위</p><p>1·2·3부 활동 '+t.seasons.join(' / ')+'시즌 · 승격 '+t.up+' · 강등 '+t.down+'</p><p>우승 국제 / 1·2·3부 '+t.titles.join(' / ')+'</p><p>최근 '+(t.form||'—')+' · 명성 추이 '+history.join(' → ')+'</p>')+
 box(t.roster.map(p=>'<p>'+p.pos+' '+link(p.id)+' · '+p.age+'세 · OVR '+p.ovr+(t===s?'':Recruit.controls(p.id))+'</p>').join(''))+
 box(t.staff.map(c=>C.roles[c.role]+' '+esc(c.name)+' '+c.ovr).join('<br>')+'<p>'+C.keys.map(key=>C.names[key]+' '+t.facilities[key]).join(' · ')+'</p>')+btn('역대 선수 · 코치','past76(\''+k+'\')'),'club76')
}
function market76(d=0,pos=0,sort=0,page=0,target=null){
 const s=S(),select=(a,x,key)=>'<select aria-label="'+a[0]+'" class="p-2 bg-slate-800 rounded-lg" onchange="App.market76('+[d,pos,sort].map((v,i)=>i===key?'+this.value':v).join(',')+')">'+a.map((v,i)=>'<option value="'+i+'" '+(x===i?'selected':'')+'>'+v+'</option>').join('')+'</select>';
 const candidates=s.aiTeams.filter(t=>!d||t.tier===d).flatMap(t=>t.roster.filter(p=>!pos||p.pos===D.POSITIONS[pos-1]).map(p=>({t,p}))).sort(({p:a},{p:b})=>sort?a.age-b.age:b.ovr-a.ovr);
 if(target)page=Math.max(0,Math.floor(candidates.findIndex(x=>x.p.id===target)/10));
 const nav=j=>'market76('+[d,pos,sort,j].join(',')+')';
 A.office('국내 이적 시장',row([select(['전체 리그','1부','2부','3부'],d,0),select(['포지션',...D.POSITIONS],pos,1),select(['OVR순','나이순'],sort,2)])+
 '<p>이적 기간에 동일 포지션 대체 선수가 있는 구단에서 영입할 수 있습니다. 기존 교환·FA·경매는 이적 센터에서 진행합니다.</p>'+
 '<div class="actions762"><button onclick="Recruit.market()">복수 조건 검색</button><button onclick="Recruit.market(true)">관심 목록</button></div>'+row([btn('이적 센터','openTransfer()'),page?btn('이전',nav(page-1)):'',candidates.length>(page+1)*10?btn('다음',nav(page+1)):''])+
 candidates.slice(page*10,page*10+10).map(({t,p})=>{
  const premium=L.willing(p,t,s)?0:.5,ok=L.willing(p,t,s,premium),sale=t.roster.filter(q=>q.pos===p.pos).length>1;
  return box(link(p.id)+' '+p.pos+' · '+p.age+'세 · '+p.ovr+' → '+(p.scouted?p.pot:C.range(s,p).join('~'))+Recruit.card(p)+
   '<p>'+t.tier+'부 '+name(t.id)+' · 명성 '+t.rep+'</p><p>이적료 '+money(T.calcTradeValue(p))+' · 연봉 '+money(9*Math.round(T.calcMarketSalary(p.ovr,p.pot,p)*(1+premium)))+'</p>'+
   (!ok?'이적 거절':!sale?'구단 핵심 · 교환 협상':(premium?'연봉 50% 우대 필요':'영입 의향 있음')+(s.phase==='transfer'?btn('영입',"buy76('"+t.id+"','"+p.id+"')"):'')))
 }).join(''),'market76')
}
Object.assign(A,{leagueOptions,leagueHub,market76,club76,startTier(d){this._ngTier=d;this.openNewGameModal()},
 openStandings(){return S().league?leagueHub():old.call(this)},
 setLeagueMode(k){if(!modes[k]||S().league.pending)return;S().league.mode=k;this.save();this.renderAll();leagueOptions()},
 top76(d){const r=H.all(S().book).sort((a,b)=>(b.tiers?.[d-1]||0)-(a.tiers?.[d-1]||0))[0];this.bio(r.id)},
 past76(k,n=0){
  const players=H.all(S().book).filter(r=>r.clubs[k]),t=L.club(k),staff=t.staff.concat(t.staffHistory,(t.pastCoaches||[]).map(([id,name,role])=>({id,name,role})));
  this.office(name(k)+' · 역대 명단',row([btn('구단','club76(\''+k+'\')'),n?btn('이전',"past76('"+k+"',"+(n-1)+")"):'',Math.max(players.length,staff.length)>20*(n+1)?btn('다음',"past76('"+k+"',"+(n+1)+")"):''])+box(players.slice(n*20,n*20+20).map(p=>link(p.id)).join(' '))+box('코치 · '+staff.slice(n*20,n*20+20).map(c=>C.roles[c.role]+' '+esc(c.name)).join(' / ')),'past76')
 },
 buy76(k,pid){
  const s=S(),t=L.club(k),p=t.roster.find(p=>p.id===pid);
  if(!p||s.phase!=='transfer'||!confirm('이적료 '+money(T.calcTradeValue(p))+'에 영입할까요?'))return;
  if(!L.trade(p,t,s,L.willing(p,t,s)?0:.5))return this.toast('자금·1군 정원·이적 의사를 확인하세요.');
  this.save();this.renderAll();market76()
 }
})
})();

// main.js - 히어로즈 아레나 매니저 핵심 로직 (리그, 경제, 시설, 동시 비밀 입찰 경매, 재계약, 수동 밴픽)
(function () {
  const D = window.GAME_DATA;
  const SAVE_KEY = 'heroes_arena_manager_v2';

  const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function formatKRW(manwon) {
    const neg = manwon < 0;
    const abs = Math.round(Math.abs(manwon));
    const eok = Math.floor(abs / 10000);
    const rem = abs % 10000;
    let str = '';
    if (eok > 0 && rem > 0) str = `${eok}억 ${rem.toLocaleString()}만원`;
    else if (eok > 0) str = `${eok}억원`;
    else str = `${rem.toLocaleString()}만원`;
    return (neg ? '-' : '') + str;
  }

  function potGrade(pot) {
    if (pot >= 92) return { g: 'S급', cls: 'bg-amber-500/20 text-amber-300 border-amber-400/50' };
    if (pot >= 85) return { g: 'A급', cls: 'bg-purple-500/20 text-purple-300 border-purple-400/50' };
    if (pot >= 78) return { g: 'B급', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/50' };
    return { g: 'C급', cls: 'bg-slate-700/60 text-slate-300 border-slate-600' };
  }

  function calcMarketSalary(ovr, pot) {
    const raw = Math.max(100, Math.round((ovr - 48) * 11 + Math.max(0, pot - 82) * 5));
    return Math.round(raw / 5) * 5;
  }

  function calcTradeValue(p) {
    const ageBonus = p.age <= 20 ? 600 : (p.age <= 23 ? 300 : 0);
    const raw = Math.max(500, (p.ovr - 50) * 110 + (p.pot - 60) * 55 + ageBonus);
    return Math.round(raw / 50) * 50;
  }

  function calcFaFee(p) {
    return Math.max(1000, Math.round((calcTradeValue(p) * 1.05) / 50) * 50);
  }

  function getAiTeamNeeds(aiTeam) {
    const sorted = [...aiTeam.roster].sort((a, b) => a.ovr - b.ovr);
    const weakest = sorted[0];
    const wantsYouth = aiTeam.style === '스몰마켓';
    return {
      weakPos: weakest ? weakest.pos : 'TOP',
      weakOvr: weakest ? weakest.ovr : 65,
      wantsYouth
    };
  }

  const FACILITIES = [
    { key: 'train',     name: '🏋️ 훈련장',       desc: '주간 선수 능력치 성장 확률 및 상승폭 증가', baseCost: 2200 },
    { key: 'analyst',   name: '📊 전력 분석실',   desc: '경기 경험치 +5%/Lv & 밴픽 상대 정보 제공', baseCost: 2000 },
    { key: 'scout',     name: '🔍 스카우트 센터', desc: 'FA/경매 선수 잠재력 등급 정확도 및 스카우트 할인', baseCost: 1800 },
    { key: 'lounge',    name: '🛋️ 선수 휴게실',   desc: '매주 선수 컨디션 회복량 +4/Lv', baseCost: 1600 },
    { key: 'marketing', name: '📣 마케팅/팬샵',   desc: '주간 굿즈 고정 수익 +250만원/Lv & 입장권·방송 수익 +15%/Lv', baseCost: 1900 }
  ];

  const SPONSORS = [
    { id: 'sp_safe', name: '안정형 · 테크기어 코리아', desc: '매주 고정 1,000만원 · 승리 보너스 600만원', weekly: 1000, winBonus: 600 },
    { id: 'sp_bal',  name: '밸런스 · 네온 에너지 드링크', desc: '매주 고정 750만원 · 승리 보너스 1,200만원', weekly: 750, winBonus: 1200 },
    { id: 'sp_high', name: '성과형 · 하이퍼 게이밍', desc: '매주 고정 450만원 · 승리 보너스 2,100만원', weekly: 450, winBonus: 2100 }
  ];

  const App = {
    state: null,
    draft: null,
    auction: null,
    renewal: null,
    swapSourceId: null,
    transferTab: 'fa',
    trade: { aiTeamId: null, myPlayerId: null, aiPlayerId: null, cash: 0 },

    init() {
      if (!this.load()) {
        this.newGame(false);
      }
      this.renderAll();
    },

    save() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
      } catch (e) {}
    },

    load() {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.roster || !parsed.aiTeams) return false;
        if (!parsed.facilities) parsed.facilities = { train: 1, analyst: 1, scout: 1, lounge: 1, marketing: 1 };
        if (!parsed.facilities.marketing) parsed.facilities.marketing = 1;
        if (typeof parsed.fanBase !== 'number') parsed.fanBase = 100;
        if (typeof parsed.winStreak !== 'number') parsed.winStreak = 0;
        if (typeof parsed.activityDoneWeek !== 'number') parsed.activityDoneWeek = 0;
        this.state = parsed;
        return true;
      } catch (e) {
        return false;
      }
    },

    newGame(confirmAsk = true) {
      if (confirmAsk && !confirm('현재 진행 중인 시즌을 초기화하고 새 게임을 시작할까요?')) return;
      const namePool = [...D.PRO_NAMES].sort(() => Math.random() - 0.5);
      const takeName = () => namePool.pop() || ('Pro' + rand(10, 99));

      const makePlayer = (pos, minOvr, maxOvr, ageMin = 18, ageMax = 25, contract = 1) => {
        const age = rand(ageMin, ageMax);
        const mech = rand(minOvr - 4, maxOvr + 4);
        const macro = rand(minOvr - 4, maxOvr + 4);
        const team = rand(minOvr - 4, maxOvr + 4);
        const ovr = Math.round((mech + macro + team) / 3);
        const bonusPot = age <= 20 ? rand(10, 26) : (age <= 23 ? rand(4, 15) : rand(0, 6));
        const maxMech = clamp(mech + rand(Math.floor(bonusPot * 0.6), bonusPot + 4), mech, 99);
        const maxMacro = clamp(macro + rand(Math.floor(bonusPot * 0.6), bonusPot + 4), macro, 99);
        const maxTeam = clamp(team + rand(Math.floor(bonusPot * 0.6), bonusPot + 4), team, 99);
        const pot = Math.round((maxMech + maxMacro + maxTeam) / 3);
        const heroIds = [...D.HEROES].sort(() => Math.random() - 0.5).slice(0, 2).map(h => h.id);
        return {
          id: 'p_' + Math.random().toString(36).slice(2, 9),
          name: takeName(),
          pos,
          age,
          mech: clamp(mech, 45, 99),
          macro: clamp(macro, 45, 99),
          team: clamp(team, 45, 99),
          ovr: clamp(ovr, 45, 99),
          maxMech, maxMacro, maxTeam,
          pot: clamp(pot, ovr, 99),
          trait: pick(D.TRAITS).name,
          most: heroIds,
          cond: rand(82, 98),
          salary: calcMarketSalary(ovr, pot),
          contract,
          scouted: false
        };
      };

      const roster = D.POSITIONS.map(pos => makePlayer(pos, 67, 74, 19, 24, rand(1, 2)));
      // 벤치 유망주 2명
      roster.push(makePlayer('MID', 58, 66, 18, 20, 1));
      roster.push(makePlayer('ADC', 58, 66, 18, 20, 2));

      const aiTeams = D.AI_TEAMS.map((t, idx) => {
        const base = idx < 2 ? 73 : (idx < 4 ? 69 : 65);
        const members = D.POSITIONS.map(pos => makePlayer(pos, base - 3, base + 4, 19, 26, 2));
        return {
          id: t.id, name: t.name, style: t.style, budget: t.budget,
          maxBidRatio: t.maxBidRatio, color: t.color, badge: t.badge,
          wins: 0, losses: 0, roster: members
        };
      });

      const faPool = Array.from({ length: 8 }, (_, i) =>
        makePlayer(D.POSITIONS[i % 5], 62, 77, 18, 26, 1)
      );

      this.state = {
        season: 1,
        week: 1,
        money: 12000, // 1억 2,000만원
        wins: 0,
        losses: 0,
        roster,
        aiTeams,
        faPool,
        usedNames: D.PRO_NAMES.filter(n => !namePool.includes(n)),
        facilities: { train: 1, analyst: 1, scout: 1, lounge: 1, marketing: 1 },
        sponsorId: 'sp_safe',
        fanBase: 100,
        winStreak: 0,
        activityDoneWeek: 0,
        schedule: this.buildSchedule(aiTeams),
        auctionDoneWeek: 0
      };
      this.draft = null;
      this.auction = null;
      this.renewal = null;
      this.save();
      this.showScreen('lobby');
      this.renderAll();
      this.toast('🎮 새 시즌이 시작되었습니다!');
    },

    buildSchedule(aiTeams) {
      // 6개 팀(0: 내팀, 1~5: AI) 10주 더블 라운드로빈
      const ids = ['player', ...aiTeams.map(t => t.id)];
      const rounds = [];
      const arr = [...ids];
      for (let r = 0; r < 5; r++) {
        const pairs = [];
        for (let i = 0; i < 3; i++) {
          pairs.push({ a: arr[i], b: arr[5 - i], winner: null });
        }
        rounds.push(pairs);
        arr.splice(1, 0, arr.pop());
      }
      // 2라운드(6~10주) 홈/어웨이 반전
      const second = rounds.map(r => r.map(m => ({ a: m.b, b: m.a, winner: null })));
      return [...rounds, ...second];
    },

    getTeamById(id) {
      if (id === 'player') {
        const starters = this.state.roster.slice(0, 5);
        const avg = Math.round(starters.reduce((a, p) => a + p.ovr, 0) / starters.length);
        return { id: 'player', name: 'BLUE STORM', style: 'MY', budget: this.state.money, wins: this.state.wins, losses: this.state.losses, avgOvr: avg, roster: starters };
      }
      const t = this.state.aiTeams.find(x => x.id === id);
      const avg = Math.round(t.roster.reduce((a, p) => a + p.ovr, 0) / t.roster.length);
      return { ...t, avgOvr: avg };
    },

    getStandings() {
      const all = [this.getTeamById('player'), ...this.state.aiTeams.map(t => this.getTeamById(t.id))];
      all.sort((a, b) => (b.wins - a.wins) || (a.losses - b.losses) || (b.avgOvr - a.avgOvr));
      return all;
    },

    getCurrentWeekMatch() {
      if (!this.state || !this.state.schedule) return null;
      const wk = this.state.schedule[this.state.week - 1];
      if (!wk) return null;
      const myMatch = wk.find(m => m.a === 'player' || m.b === 'player');
      if (!myMatch) return null;
      const oppId = myMatch.a === 'player' ? myMatch.b : myMatch.a;
      return { weekMatches: wk, myMatch, opponent: this.getTeamById(oppId) };
    },

    showScreen(name) {
      ['lobby', 'draft', 'battle'].forEach(s => {
        const el = document.getElementById('screen-' + s);
        if (el) el.classList.toggle('hidden', s !== name);
      });
      window.scrollTo(0, 0);
    },

    _syncBodyScrollLock() {
      const mOpen = !document.getElementById('modal-root').classList.contains('hidden');
      const sOpen = !document.getElementById('submodal-root').classList.contains('hidden');
      document.body.style.overflow = (mOpen || sOpen) ? 'hidden' : '';
    },

    openModal(html, modalKey = null) {
      const root = document.getElementById('modal-root');
      const box = document.getElementById('modal-box');
      const isSame = !root.classList.contains('hidden') && modalKey && this._activeModalKey === modalKey;
      let prevScroll = 0;
      if (isSame) {
        const sc = box.querySelector('.overflow-y-auto');
        if (sc) prevScroll = sc.scrollTop;
      }
      this._activeModalKey = modalKey;
      box.style.maxHeight = '100%';
      box.innerHTML = html;
      root.classList.remove('hidden');
      this._syncBodyScrollLock();
      if (isSame && prevScroll > 0) {
        const sc = box.querySelector('.overflow-y-auto');
        if (sc) {
          sc.scrollTop = prevScroll;
          requestAnimationFrame(() => { sc.scrollTop = prevScroll; });
        }
      }
    },

    closeModal() {
      this._activeModalKey = null;
      document.getElementById('modal-root').classList.add('hidden');
      this._syncBodyScrollLock();
    },

    openSubModal(html, subKey = null) {
      const root = document.getElementById('submodal-root');
      const box = document.getElementById('submodal-box');
      const isSame = !root.classList.contains('hidden') && subKey && this._activeSubModalKey === subKey;
      let prevScroll = 0;
      if (isSame) {
        const sc = box.querySelector('.overflow-y-auto');
        if (sc) prevScroll = sc.scrollTop;
      }
      this._activeSubModalKey = subKey;
      box.style.maxHeight = '100%';
      box.innerHTML = html;
      root.classList.remove('hidden');
      this._syncBodyScrollLock();
      if (isSame && prevScroll > 0) {
        const sc = box.querySelector('.overflow-y-auto');
        if (sc) {
          sc.scrollTop = prevScroll;
          requestAnimationFrame(() => { sc.scrollTop = prevScroll; });
        }
      }
    },

    closeSubModal() {
      this._activeSubModalKey = null;
      document.getElementById('submodal-root').classList.add('hidden');
      this._syncBodyScrollLock();
    },

    toast(msg) {
      const t = document.getElementById('toast');
      if (!t) return;
      t.textContent = msg;
      t.classList.remove('hidden');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => t.classList.add('hidden'), 2400);
    },

    renderAll() {
      this.renderHeader();
      this.renderLobby();
    },

    renderHeader() {
      const st = this.state;
      const standings = this.getStandings();
      const myRank = standings.findIndex(t => t.id === 'player') + 1;
      const starters = st.roster.slice(0, 5);
      const avgOvr = Math.round(starters.reduce((a, p) => a + p.ovr, 0) / starters.length);
      document.getElementById('hdr-season').textContent = `시즌 ${st.season} · W${Math.min(st.week, 10)}/10`;
      document.getElementById('hdr-record').textContent = `${st.wins}승 ${st.losses}패 (${myRank}위)`;
      document.getElementById('hdr-ovr').textContent = `평균 OVR ${avgOvr}`;
      document.getElementById('hdr-money').textContent = formatKRW(st.money);
    },

    // ==================== 구단 수익 계산 · 주간 활동 · 선수 매각 ====================
    calcWeeklyIncomeBreakdown(isWin = false, hasMvp = false) {
      const st = this.state;
      const sp = SPONSORS.find(x => x.id === st.sponsorId) || SPONSORS[0];
      const mktLv = st.facilities.marketing || 1;
      const fanBase = st.fanBase || 100;
      const ticketBroadcast = Math.round(((250 + fanBase * 2.5) * (1 + (mktLv - 1) * 0.15)) / 10) * 10;
      const merch = mktLv * 250;
      const winBonus = isWin ? sp.winBonus : 0;
      const starBonus = isWin ? st.roster.slice(0, 5).filter(p => p.trait === '인기 스타').length * 150 : 0;
      const nextStreak = isWin ? (st.winStreak || 0) + 1 : 0;
      const streakBonus = (isWin && nextStreak >= 2) ? nextStreak * 150 : 0;
      const mvpBonus = (isWin && hasMvp) ? 150 : 0;
      const totalSalary = st.roster.reduce((a, p) => a + p.salary, 0);
      const totalIncome = sp.weekly + ticketBroadcast + merch + winBonus + starBonus + streakBonus + mvpBonus;
      return {
        sponsorFixed: sp.weekly,
        winBonus,
        ticketBroadcast,
        merch,
        starBonus,
        streakBonus,
        mvpBonus,
        totalIncome,
        totalSalary,
        net: totalIncome - totalSalary
      };
    },

    getWeekKey() {
      return this.state.season * 100 + this.state.week;
    },

    getTotalWeek() {
      return (this.state.season - 1) * 10 + this.state.week;
    },

    getSellLockRemaining(p) {
      if (!p || !p.sellLockUntil) return 0;
      return Math.max(0, p.sellLockUntil - this.getTotalWeek());
    },

    doWeeklyActivity(type) {
      const st = this.state;
      const wkKey = this.getWeekKey();
      if (st.activityDoneWeek === wkKey) {
        this.toast('이번 주 구단 활동은 이미 완료했습니다.');
        return;
      }
      const mktLv = st.facilities.marketing || 1;
      if (type === 'stream') {
        const gain = Math.round(((350 + (st.fanBase || 100) * 2.0) * (1 + (mktLv - 1) * 0.15)) / 10) * 10;
        st.money += gain;
        st.fanBase = clamp((st.fanBase || 100) + 8, 50, 500);
        st.roster.slice(0, 5).forEach(p => { p.cond = clamp(p.cond - 5, 40, 100); });
        this.toast(`📺 팬미팅/방송 대성공! +${formatKRW(gain)} · 팬덤 +8 (주전 컨디션 -5)`);
      } else if (type === 'promo') {
        const gain = 400 + (mktLv - 1) * 90;
        st.money += gain;
        st.roster.slice(0, 5).forEach(p => { p.cond = clamp(p.cond - 3, 40, 100); });
        this.toast(`🤝 스폰서 원데이 행사 완료! +${formatKRW(gain)} (주전 컨디션 -3)`);
      } else if (type === 'rest') {
        st.roster.forEach(p => { p.cond = clamp(p.cond + 8, 40, 100); });
        this.toast('🛌 선수단 집중 휴식 완료! 전원 컨디션 +8 회복');
      }
      st.activityDoneWeek = wkKey;
      this.save();
      this.renderAll();
    },

    getSellOffer(p) {
      const baseVal = calcTradeValue(p);
      // 해당 포지션이 필요한 AI 구단 중 자금 여유가 있는 구단 우선 매칭
      const needTeam = this.state.aiTeams
        .filter(t => getAiTeamNeeds(t).weakPos === p.pos && t.budget >= baseVal * 0.6)
        .sort((a, b) => b.budget - a.budget)[0];

      if (needTeam) {
        const price = Math.max(500, Math.round((baseVal * 0.94) / 50) * 50);
        return { buyer: needTeam, price, isNeedBonus: true };
      }
      const richTeam = [...this.state.aiTeams].sort((a, b) => b.budget - a.budget)[0];
      const price = Math.max(400, Math.round((baseVal * 0.78) / 50) * 50);
      return { buyer: richTeam, price, isNeedBonus: false };
    },

    sellPlayer(playerId, fromTransfer = false) {
      const st = this.state;
      if (st.roster.length <= 5) {
        this.toast('⚠️ 최소 5명의 주전 선수는 유지해야 판매할 수 있습니다.');
        return;
      }
      const idx = st.roster.findIndex(p => p.id === playerId);
      if (idx < 0) return;
      const p = st.roster[idx];
      const lockRem = this.getSellLockRemaining(p);
      if (lockRem > 0) {
        this.toast(`🔒 이적 보호 기간 중입니다! (${lockRem}주 후 판매 가능)`);
        return;
      }
      const offer = this.getSellOffer(p);
      const msg = `[${p.pos}] ${p.name} (OVR ${p.ovr}) 선수를 ${offer.buyer.name}에 ${formatKRW(offer.price)}에 판매할까요?` +
        (offer.isNeedBonus ? '\n(🎯 상대 구단 필요 포지션 프리미엄 +16% 적용!)' : '');
      if (!confirm(msg)) return;

      st.roster.splice(idx, 1);
      st.money += offer.price;

      // 매수 구단 로스터에 합류 (가장 약한 같은 포지션 또는 최저 OVR 선수는 FA로 방출)
      if (offer.buyer) {
        offer.buyer.budget = Math.max(2000, offer.buyer.budget - offer.price);
        let dropIdx = offer.buyer.roster.findIndex(x => x.pos === p.pos);
        if (dropIdx < 0) {
          let minOvr = 999;
          offer.buyer.roster.forEach((x, i) => { if (x.ovr < minOvr) { minOvr = x.ovr; dropIdx = i; } });
        }
        if (dropIdx >= 0) {
          const dropped = offer.buyer.roster[dropIdx];
          dropped.scouted = false;
          if (st.faPool.length < 12) st.faPool.push(dropped);
          offer.buyer.roster[dropIdx] = p;
        }
      }

      if (this.swapSourceId === playerId) this.swapSourceId = null;
      this.save();
      this.renderAll();
      if (fromTransfer) this.openTransfer('sell');
      this.toast(`💰 ${p.name} 매각 완료! +${formatKRW(offer.price)} 입금`);
    },

    // ==================== 로비 화면 (풀 스탯 로스터 카드) ====================
    renderLobby() {
      const st = this.state;
      const cur = this.getCurrentWeekMatch();
      const sp = SPONSORS.find(x => x.id === st.sponsorId) || SPONSORS[0];
      const totalSalary = st.roster.reduce((a, p) => a + p.salary, 0);
      const map = D.MAPS[(st.week + st.season) % D.MAPS.length];
      const baseInc = this.calcWeeklyIncomeBreakdown(false, false);
      const winInc = this.calcWeeklyIncomeBreakdown(true, false);
      const actDone = st.activityDoneWeek === this.getWeekKey();
      const mktLv = st.facilities.marketing || 1;
      const streamGain = Math.round(((350 + (st.fanBase || 100) * 2.0) * (1 + (mktLv - 1) * 0.15)) / 10) * 10;
      const promoGain = 400 + (mktLv - 1) * 90;

      const renderPlayerCard = (p, isStarter) => {
        const pg = potGrade(p.pot);
        const gap = Math.max(0, p.pot - p.ovr);
        const isSwapSrc = this.swapSourceId === p.id;
        return `
          <div class="p-3 rounded-xl border transition ${isSwapSrc ? 'bg-sky-950/60 border-sky-400' : 'bg-slate-900/80 border-slate-800'}">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${isStarter ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40' : 'bg-slate-700 text-slate-300'} whitespace-nowrap">${isStarter ? p.pos : '벤치·' + p.pos}</span>
                <span class="font-extrabold text-sm text-white truncate">${p.name}</span>
                <span class="text-[11px] text-slate-400 whitespace-nowrap">${p.age}세</span>
                <span class="text-[10px] px-1.5 py-0.5 rounded border font-bold ${pg.cls} whitespace-nowrap">포텐 ${pg.g}</span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button onclick="window.App.openPlayerDetail('${p.id}')" class="btn px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 whitespace-nowrap">📋 상세</button>
                <button onclick="window.App.clickSwap('${p.id}')" class="btn px-2 py-1 rounded-lg ${isSwapSrc ? 'bg-sky-600 text-white' : 'bg-slate-800 text-sky-300 border border-slate-700'} text-[11px] font-bold whitespace-nowrap">${isSwapSrc ? '선택됨' : '🔁 교체'}</button>
                ${st.roster.length > 5 ? (this.getSellLockRemaining(p) > 0
                  ? `<button disabled title="영입 후 3주 보호 기간" class="btn px-2 py-1 rounded-lg bg-slate-800 text-slate-400 border border-slate-700 text-[10px] font-bold whitespace-nowrap">🔒 ${this.getSellLockRemaining(p)}주</button>`
                  : `<button onclick="window.App.sellPlayer('${p.id}', false)" class="btn px-2 py-1 rounded-lg bg-amber-600/90 hover:bg-amber-500 text-white text-[11px] font-bold whitespace-nowrap">💰 판매</button>`) : ''}
              </div>
            </div>

            <!-- OVR 현재 -> 최대 잠재력 이중 막대 -->
            <div class="mt-2">
              <div class="flex items-center justify-between text-[11px] mb-1">
                <span class="font-extrabold text-amber-300">OVR ${p.ovr} <span class="text-slate-400 font-normal">→ 최대 ${p.pot} (+${gap})</span></span>
                <span class="text-slate-300">컨디션 <b class="${p.cond >= 80 ? 'text-emerald-400' : (p.cond >= 60 ? 'text-amber-300' : 'text-rose-400')}">${p.cond}%</b></span>
              </div>
              <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden relative">
                <div class="absolute inset-y-0 left-0 bg-amber-400/35 rounded-full" style="width:${p.pot}%"></div>
                <div class="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-500 to-emerald-400 rounded-full" style="width:${p.ovr}%"></div>
              </div>
            </div>

            <!-- 3대 세부 스탯 -->
            <div class="grid grid-cols-3 gap-1.5 mt-2 text-center">
              <div class="bg-slate-950/70 rounded-lg py-1 px-1.5 border border-slate-800/80">
                <div class="text-[10px] text-slate-400">⚔️ 피지컬</div>
                <div class="text-xs font-extrabold text-rose-300">${p.mech}<span class="text-[10px] text-slate-500">/${p.maxMech}</span></div>
              </div>
              <div class="bg-slate-950/70 rounded-lg py-1 px-1.5 border border-slate-800/80">
                <div class="text-[10px] text-slate-400">🧠 판단력</div>
                <div class="text-xs font-extrabold text-sky-300">${p.macro}<span class="text-[10px] text-slate-500">/${p.maxMacro}</span></div>
              </div>
              <div class="bg-slate-950/70 rounded-lg py-1 px-1.5 border border-slate-800/80">
                <div class="text-[10px] text-slate-400">🤝 팀워크</div>
                <div class="text-xs font-extrabold text-emerald-300">${p.team}<span class="text-[10px] text-slate-500">/${p.maxTeam}</span></div>
              </div>
            </div>

            <!-- 특성 · 모스트 · 주급 · 계약 -->
            <div class="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-300">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-indigo-300 font-semibold">✦ ${p.trait}</span>
                <span class="text-slate-500">|</span>
                <span class="text-slate-400">모스트: ${(p.most || []).map(id => `<b class="text-slate-200">${D.HERO_MAP[id] ? D.HERO_MAP[id].name : ''}</b>`).join(', ')}</span>
              </div>
              <div class="text-slate-400 whitespace-nowrap">
                주급 <b class="text-emerald-300">${formatKRW(p.salary)}</b> · 잔여 <b class="${p.contract <= 1 ? 'text-amber-300' : 'text-slate-200'}">${p.contract}시즌</b>
              </div>
            </div>
          </div>
        `;
      };

      const prevY = window.scrollY;
      const el = document.getElementById('screen-lobby');
      el.innerHTML = `
        <!-- 다음 경기 카드 (또는 시즌 종료 결산 대기 카드) -->
        ${cur ? `
        <section class="card p-3.5 border-sky-500/40">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div>
              <div class="text-[11px] font-bold text-sky-400">WEEK ${st.week}/10 정규 리그 매치</div>
              <div class="text-base font-extrabold text-white mt-0.5">
                BLUE STORM <span class="text-slate-400 font-normal">vs</span> ${cur.opponent.badge} ${cur.opponent.name}
                <span class="text-xs font-bold text-amber-300 ml-1">(OVR ${cur.opponent.avgOvr})</span>
              </div>
              <div class="text-xs text-slate-400 mt-0.5">전장: <b class="text-slate-200">${map.icon} ${map.name}</b> · 팬덤 <b class="text-pink-300">♥ ${st.fanBase || 100}</b>${(st.winStreak || 0) >= 2 ? ` · <b class="text-amber-300">🔥 ${st.winStreak}연승</b>` : ''}</div>
              <div class="text-[11px] text-slate-300 mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
                <span>기본수입 <b class="text-emerald-400">+${formatKRW(baseInc.totalIncome)}</b> (승리 시 <b class="text-emerald-300">+${formatKRW(winInc.totalIncome)}</b>)</span>
                <span>· 주급 <b class="text-rose-400">-${formatKRW(totalSalary)}</b></span>
                <span>· 예상순익 <b class="${baseInc.net >= 0 ? 'text-sky-300' : 'text-amber-300'}">${baseInc.net >= 0 ? '+' : ''}${formatKRW(baseInc.net)}</b></span>
              </div>
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <button onclick="window.App.startDraft()" class="btn col-span-2 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:brightness-110 text-white font-extrabold text-sm shadow-lg">
              ⚔️ 밴픽 &amp; 경기 시작
            </button>
            <button onclick="window.App.quickSkipFromLobby()" class="btn py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold text-xs sm:text-sm whitespace-nowrap">
              ⚡ 1경기 스킵
            </button>
          </div>
        </section>
        ` : `
        <section class="card p-4 border-amber-400/60 bg-gradient-to-r from-amber-950/30 to-slate-900">
          <div class="text-[11px] font-bold text-amber-300">🏆 시즌 ${st.season} 정규 리그 종료 (${st.wins}승 ${st.losses}패)</div>
          <div class="text-base font-extrabold text-white mt-0.5">10주차 모든 경기가 완료되었습니다!</div>
          <div class="text-xs text-slate-300 mt-1">순위 상금을 정산하고 만료 선수 재계약 협상을 진행해 다음 시즌을 개막하세요.</div>
          <button onclick="window.App.openSeasonSettlement()" class="btn mt-3 w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 text-slate-950 font-extrabold text-sm shadow-lg">
            🏆 시즌 결산 &amp; 재계약 협상 열기
          </button>
        </section>
        `}

        <!-- 주간 구단 활동 (부수입 / 컨디션 관리, 주 1회) -->
        <section class="card p-3 border-emerald-500/30">
          <div class="flex items-center justify-between gap-2 mb-2">
            <span class="text-xs font-extrabold text-emerald-300">📣 이번 주 구단 활동 (주 1회 선택)</span>
            <span class="text-[11px] ${actDone ? 'text-slate-500' : 'text-amber-300 font-bold'}">${actDone ? '✅ 이번 주 활동 완료' : '경기 전 급전 마련 가능'}</span>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            <button ${actDone ? 'disabled' : ''} onclick="window.App.doWeeklyActivity('stream')" class="btn p-2 rounded-xl bg-slate-900 hover:border-emerald-400 border border-slate-800 text-left">
              <div class="text-[11px] font-extrabold text-emerald-300">📺 팬미팅/방송</div>
              <div class="text-[10px] text-slate-300 mt-0.5">+${formatKRW(streamGain)} · 팬덤+8</div>
              <div class="text-[10px] text-rose-400">주전 컨디션 -5</div>
            </button>
            <button ${actDone ? 'disabled' : ''} onclick="window.App.doWeeklyActivity('promo')" class="btn p-2 rounded-xl bg-slate-900 hover:border-sky-400 border border-slate-800 text-left">
              <div class="text-[11px] font-extrabold text-sky-300">🤝 홍보 행사</div>
              <div class="text-[10px] text-slate-300 mt-0.5">+${formatKRW(promoGain)} 고정</div>
              <div class="text-[10px] text-rose-400">주전 컨디션 -3</div>
            </button>
            <button ${actDone ? 'disabled' : ''} onclick="window.App.doWeeklyActivity('rest')" class="btn p-2 rounded-xl bg-slate-900 hover:border-amber-400 border border-slate-800 text-left">
              <div class="text-[11px] font-extrabold text-amber-300">🛌 집중 휴식</div>
              <div class="text-[10px] text-slate-300 mt-0.5">전원 컨디션 +8</div>
              <div class="text-[10px] text-slate-400">수익 없음</div>
            </button>
          </div>
        </section>

        <!-- 구단 메뉴 바 -->
        <section class="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          <button onclick="window.App.openStandings()" class="btn card py-2.5 px-2 text-center hover:border-sky-400 text-xs font-bold text-amber-300 whitespace-nowrap">🏆 순위표</button>
          <button onclick="window.App.openTransfer('fa')" class="btn card py-2.5 px-2 text-center hover:border-sky-400 text-xs font-bold text-emerald-300 whitespace-nowrap">💼 이적센터</button>
          <button onclick="window.App.openFacilities()" class="btn card py-2.5 px-2 text-center hover:border-sky-400 text-xs font-bold text-sky-300 whitespace-nowrap">🏢 시설</button>
          <button onclick="window.App.openSponsors()" class="btn card py-2.5 px-2 text-center hover:border-sky-400 text-xs font-bold text-purple-300 whitespace-nowrap">🤝 스폰서</button>
          <button onclick="window.App.openCodex()" class="btn card py-2.5 px-2 text-center hover:border-sky-400 text-xs font-bold text-cyan-300 whitespace-nowrap">📖 영웅도감</button>
          <button onclick="window.App.fastForwardToRenewal()" class="btn card py-2.5 px-2 text-center hover:border-amber-400 text-xs font-bold text-rose-300 whitespace-nowrap">⏩ 시즌종료</button>
        </section>

        <!-- 주전 로스터 (5인) -->
        <section class="card p-3 space-y-2">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-extrabold text-sky-300">⭐ 주전 로스터 (5인)</h2>
            <button onclick="window.App.newGame(true)" class="text-[11px] text-slate-400 hover:text-rose-400">🔄 새 게임</button>
          </div>
          <div class="space-y-2">
            ${st.roster.slice(0, 5).map(p => renderPlayerCard(p, true)).join('')}
          </div>
        </section>

        <!-- 벤치 로스터 -->
        <section class="card p-3 space-y-2">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-extrabold text-slate-300">🪑 벤치 / 유망주 (${st.roster.length - 5}명)</h2>
            <span class="text-[11px] text-slate-400">🔁 교체 버튼으로 주전↔벤치 변경</span>
          </div>
          <div class="space-y-2">
            ${st.roster.slice(5).length
              ? st.roster.slice(5).map(p => renderPlayerCard(p, false)).join('')
              : '<div class="text-xs text-slate-500 text-center py-3">벤치 선수가 없습니다. 이적 센터에서 영입해 보세요.</div>'}
          </div>
        </section>
      `;
      if (prevY > 0 && !el.classList.contains('hidden')) {
        window.scrollTo(0, prevY);
        requestAnimationFrame(() => window.scrollTo(0, prevY));
      }
    },

    clickSwap(playerId) {
      if (!this.swapSourceId) {
        this.swapSourceId = playerId;
        this.renderLobby();
        this.toast('교체할 대상 선수의 🔁 교체 버튼을 누르세요.');
        return;
      }
      if (this.swapSourceId === playerId) {
        this.swapSourceId = null;
        this.renderLobby();
        return;
      }
      const r = this.state.roster;
      const i1 = r.findIndex(p => p.id === this.swapSourceId);
      const i2 = r.findIndex(p => p.id === playerId);
      if (i1 >= 0 && i2 >= 0) {
        [r[i1], r[i2]] = [r[i2], r[i1]];
        this.toast(`🔁 ${r[i1].name} ↔ ${r[i2].name} 교체 완료!`);
      }
      this.swapSourceId = null;
      this.save();
      this.renderAll();
    },

    // ==================== 선수 상세 모달 (z-[70]) ====================
    findPlayerAnywhere(id) {
      const inRoster = this.state.roster.find(p => p.id === id);
      if (inRoster) return inRoster;
      const inFa = this.state.faPool.find(p => p.id === id);
      if (inFa) return inFa;
      if (this.auction && this.auction.player && this.auction.player.id === id) return this.auction.player;
      for (const t of this.state.aiTeams) {
        const found = t.roster.find(p => p.id === id);
        if (found) return found;
      }
      return null;
    },

    getScoutCost() {
      return Math.max(100, 300 - ((this.state.facilities.scout || 1) - 1) * 40);
    },

    isMyPlayer(id) {
      return this.state.roster.some(p => p.id === id);
    },

    openPlayerDetail(playerId) {
      const p = this.findPlayerAnywhere(playerId);
      if (!p) return;
      const canSeePot = this.isMyPlayer(p.id) || p.scouted;
      const pg = potGrade(p.pot);
      const traitObj = D.TRAITS.find(t => t.name === p.trait) || { desc: '특수 능력 보유' };
      const scoutCost = this.getScoutCost();
      const statRow = (lbl, cur, max, col) => `
        <div>
          <div class="flex justify-between text-xs mb-1">
            <span class="text-slate-300 font-bold">${lbl}</span>
            <span class="font-mono"><b class="${col}">${cur}</b> <span class="text-slate-400">/ 최대 ${canSeePot ? `${max} (+${Math.max(0, max - cur)})` : '???'}</span></span>
          </div>
          <div class="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden relative">
            ${canSeePot ? `<div class="absolute inset-y-0 left-0 bg-amber-400/35 rounded-full" style="width:${max}%"></div>` : ''}
            <div class="absolute inset-y-0 left-0 bg-sky-400 rounded-full" style="width:${cur}%"></div>
          </div>
        </div>
      `;
      this.openSubModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-xs font-extrabold">${p.pos}</span>
              <h3 class="text-base font-extrabold text-white">${p.name}</h3>
              <span class="text-xs text-slate-400">${p.age}세</span>
            </div>
            <div class="text-xs text-slate-400 mt-0.5">주급 ${formatKRW(p.salary)} · 잔여 ${p.contract}시즌</div>
          </div>
          <button onclick="window.App.closeSubModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold text-slate-200 whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-3">
          <div class="flex items-center justify-between bg-slate-900/90 border border-slate-800 rounded-xl p-3">
            <div>
              <div class="text-[11px] text-slate-400">현재 종합 능력치 → 최대 잠재력</div>
              <div class="text-lg font-extrabold text-amber-300">
                OVR ${p.ovr} → ${canSeePot ? `${p.pot} <span class="text-xs text-emerald-400">(+${Math.max(0, p.pot - p.ovr)})</span>` : '<span class="text-slate-400">??? (스카우트 필요)</span>'}
              </div>
            </div>
            ${canSeePot
              ? `<span class="px-2.5 py-1 rounded-lg border text-xs font-extrabold ${pg.cls}">포텐 ${pg.g}</span>`
              : `<span class="px-2.5 py-1 rounded-lg border text-xs font-extrabold bg-slate-800 text-slate-400 border-slate-600">포텐 ?급</span>`}
          </div>

          <div class="space-y-2.5 bg-slate-900/70 border border-slate-800 rounded-xl p-3">
            ${statRow('⚔️ 피지컬 (메카닉)', p.mech, p.maxMech, 'text-rose-300')}
            ${statRow('🧠 판단력 (운영)', p.macro, p.maxMacro, 'text-sky-300')}
            ${statRow('🤝 팀워크 (한타)', p.team, p.maxTeam, 'text-emerald-300')}
          </div>

          <div class="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-1.5 text-xs">
            <div><span class="text-indigo-300 font-extrabold">✦ 히든 특성: ${p.trait}</span> — <span class="text-slate-300">${traitObj.desc}</span></div>
            <div class="flex items-center gap-2 pt-1">
              <span class="text-slate-400">모스트 영웅:</span>
              ${(p.most || []).map(id => {
                const h = D.HERO_MAP[id];
                return h ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 font-bold text-slate-200"><img src="${window.SpriteEngine.getUrl(h.id)}" class="w-4 h-4 pixel-art" />${h.name}</span>` : '';
              }).join('')}
            </div>
          </div>

          <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
            ${canSeePot
              ? `<div class="text-xs text-emerald-300 font-bold">🔍 스카우터 정밀 리포트</div>
                 <p class="text-xs text-slate-300 mt-1">성장 한계치 OVR ${p.pot} (${pg.g}) 확인 완료. 적정 시장 주급은 약 <b>${formatKRW(calcMarketSalary(p.ovr, p.pot))}</b>이며, ${p.pot - p.ovr >= 10 ? '장기 육성 가치가 매우 높습니다.' : '즉시 전력감으로 적합합니다.'}</p>`
              : `<div class="flex items-center justify-between gap-2">
                   <div class="text-xs text-slate-300">스카우터 비용을 지불하면 <b>최대 잠재력(포텐 등급)</b>과 세부 성장 한계치가 공개됩니다.</div>
                   <button onclick="window.App.scoutPlayer('${p.id}', ${scoutCost}, true)" class="btn px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap shrink-0">🔍 스카우트 (${formatKRW(scoutCost)})</button>
                 </div>`}
          </div>
        </div>
      `, 'player:' + p.id);
    },

    scoutPlayer(id, cost, reopenDetail = false) {
      if (this.state.money < cost) { this.toast('자금이 부족합니다.'); return; }
      const p = this.findPlayerAnywhere(id);
      if (!p || p.scouted) return;
      this.state.money -= cost;
      p.scouted = true;
      this.save();
      this.renderHeader();
      if (this._activeModalKey && this._activeModalKey.startsWith('transfer:')) {
        this.openTransfer(this.transferTab);
      }
      if (reopenDetail) this.openPlayerDetail(id);
      this.toast(`🔍 ${p.name} 스카우트 완료! (포텐 ${potGrade(p.pot).g} · 최대 OVR ${p.pot})`);
    },

    // ==================== 6팀 리그 순위표 (모바일 2줄 카드형) ====================
    openStandings() {
      const st = this.state;
      const list = this.getStandings();
      const wkIdx = Math.min(st.week - 1, st.schedule.length - 1);
      const matches = st.schedule[wkIdx] || [];
      const medals = ['🥇', '🥈', '🥉'];

      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-amber-300">🏆 시즌 ${st.season} 리그 순위표 (WEEK ${Math.min(st.week, 10)}/10)</h3>
            <p class="text-xs text-slate-400">6개 구단 순위 · 평균 OVR · 보유 자금 및 이번 주 3경기</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold text-slate-200 whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-4">
          <div class="space-y-2">
            ${list.map((t, idx) => {
              const isMe = t.id === 'player';
              const games = t.wins + t.losses;
              const wr = games ? Math.round((t.wins / games) * 100) : 0;
              return `
                <div class="p-3 rounded-xl border ${isMe ? 'bg-sky-950/60 border-sky-400/70' : 'bg-slate-900/80 border-slate-800'}">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="text-sm font-extrabold w-7 text-center shrink-0">${medals[idx] || (idx + 1) + '위'}</span>
                      <span class="font-extrabold text-sm ${isMe ? 'text-sky-300' : 'text-white'} truncate">${t.badge || '⚡'} ${t.name}</span>
                      <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 whitespace-nowrap shrink-0">${t.style}</span>
                    </div>
                    <div class="text-xs font-extrabold whitespace-nowrap shrink-0 ${isMe ? 'text-sky-300' : 'text-slate-200'}">
                      ${t.wins}승 ${t.losses}패 <span class="text-slate-400 font-normal">(${wr}%)</span>
                    </div>
                  </div>
                  <div class="mt-1.5 flex items-center justify-between text-xs text-slate-400 pl-9">
                    <span>평균 <b class="text-amber-300">OVR ${t.avgOvr}</b></span>
                    <span>자금 <b class="text-emerald-400">${formatKRW(t.budget)}</b></span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="space-y-2">
            <h4 class="text-xs font-extrabold text-sky-300">📅 WEEK ${Math.min(st.week, 10)} 매치업 (3경기)</h4>
            ${matches.map(m => {
              const ta = this.getTeamById(m.a);
              const tb = this.getTeamById(m.b);
              const isMine = m.a === 'player' || m.b === 'player';
              const status = m.winner
                ? `<span class="text-emerald-400 font-bold">승자: ${this.getTeamById(m.winner).name}</span>`
                : (isMine ? '<span class="text-sky-300 font-bold">⚔️ 내 경기 예정</span>' : '<span class="text-slate-400">경기 대기 중</span>');
              return `
                <div class="p-2.5 rounded-xl border ${isMine ? 'border-sky-500/60 bg-sky-950/30' : 'border-slate-800 bg-slate-900/70'} text-center">
                  <div class="flex items-center justify-between text-xs font-bold px-2">
                    <span class="${m.a === 'player' ? 'text-sky-300' : 'text-slate-200'}">${ta.name}</span>
                    <span class="text-slate-500">vs</span>
                    <span class="${m.b === 'player' ? 'text-sky-300' : 'text-slate-200'}">${tb.name}</span>
                  </div>
                  <div class="text-[11px] mt-1">${status}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `, 'standings');
    },

    // ==================== 시설 & 스폰서 ====================
    openFacilities() {
      const f = this.state.facilities;
      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-sky-300">🏢 구단 시설 관리</h3>
            <p class="text-xs text-slate-400">보유 자금: <b class="text-emerald-400">${formatKRW(this.state.money)}</b></p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-2.5">
          ${FACILITIES.map(item => {
            const lv = f[item.key] || 1;
            const cost = item.baseCost * lv;
            const max = lv >= 5;
            return `
              <div class="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <div class="font-extrabold text-sm text-white">${item.name} <span class="text-amber-300">Lv.${lv}/5</span></div>
                  <div class="text-xs text-slate-400 mt-0.5">${item.desc}</div>
                </div>
                <button ${max ? 'disabled' : ''} onclick="window.App.upgradeFacility('${item.key}', ${cost})"
                  class="btn px-3 py-2 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 ${max ? 'bg-slate-800 text-slate-500' : 'bg-sky-600 hover:bg-sky-500 text-white'}">
                  ${max ? 'MAX' : formatKRW(cost)}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `, 'facilities');
    },

    upgradeFacility(key, cost) {
      if (this.state.money < cost) { this.toast('자금이 부족합니다.'); return; }
      this.state.money -= cost;
      this.state.facilities[key] = (this.state.facilities[key] || 1) + 1;
      this.save();
      this.renderHeader();
      this.openFacilities();
      this.toast('🏢 시설 업그레이드 완료!');
    },

    openSponsors() {
      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <h3 class="text-base font-extrabold text-purple-300">🤝 스폰서 계약</h3>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-2.5">
          ${SPONSORS.map(sp => {
            const active = this.state.sponsorId === sp.id;
            return `
              <div class="p-3 rounded-xl border ${active ? 'bg-purple-950/40 border-purple-400' : 'bg-slate-900/80 border-slate-800'} flex items-center justify-between gap-3">
                <div>
                  <div class="font-extrabold text-sm text-white">${sp.name}</div>
                  <div class="text-xs text-slate-300 mt-0.5">${sp.desc}</div>
                </div>
                <button ${active ? 'disabled' : ''} onclick="window.App.selectSponsor('${sp.id}')"
                  class="btn px-3 py-2 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 ${active ? 'bg-purple-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'}">
                  ${active ? '계약 중' : '선택'}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `, 'sponsors');
    },

    selectSponsor(id) {
      this.state.sponsorId = id;
      this.save();
      this.renderLobby();
      this.openSponsors();
      this.toast('🤝 스폰서가 변경되었습니다.');
    },

    // ==================== 이적 센터 & 동시 비밀 입찰 S급 경매 ====================
    openTransfer(tab = 'fa') {
      this.transferTab = tab;
      const st = this.state;
      if (tab === 'auction' && !this.auction) {
        this.initAuction();
      }

      const scoutCost = this.getScoutCost();
      const faHtml = `
        <div class="space-y-2.5">
          ${st.faPool.map(p => {
            const pg = potGrade(p.pot);
            const gap = Math.max(0, p.pot - p.ovr);
            const fee = calcFaFee(p);
            const sc = p.scouted;
            return `
              <div class="p-3 rounded-xl bg-slate-900/85 border border-slate-800">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[10px] font-extrabold whitespace-nowrap">${p.pos}</span>
                    <span class="font-extrabold text-sm text-white truncate">${p.name}</span>
                    <span class="text-[11px] text-slate-400 whitespace-nowrap">${p.age}세</span>
                    ${sc
                      ? `<span class="text-[10px] px-1.5 py-0.5 rounded border ${pg.cls} font-bold whitespace-nowrap">포텐 ${pg.g}</span>`
                      : `<span class="text-[10px] px-1.5 py-0.5 rounded border bg-slate-800 text-slate-400 border-slate-600 font-bold whitespace-nowrap">포텐 ?급</span>`}
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    ${!sc ? `<button onclick="window.App.scoutPlayer('${p.id}', ${scoutCost}, false)" class="btn px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold whitespace-nowrap">🔍 ${formatKRW(scoutCost)}</button>` : ''}
                    <button onclick="window.App.openPlayerDetail('${p.id}')" class="btn px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 whitespace-nowrap">📋</button>
                    <button onclick="window.App.signFA('${p.id}', ${fee})" class="btn px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold whitespace-nowrap">영입</button>
                  </div>
                </div>

                <!-- OVR 현재 -> 최대 잠재력 이중 막대 -->
                <div class="mt-2">
                  <div class="flex items-center justify-between text-[11px] mb-1">
                    <span class="font-extrabold text-amber-300">OVR ${p.ovr} <span class="text-slate-400 font-normal">${sc ? `→ 최대 ${p.pot} (+${gap})` : '→ 최대 ??? (스카우트 필요)'}</span></span>
                    <span class="text-slate-300">주급 <b class="text-emerald-300">${formatKRW(p.salary)}</b></span>
                  </div>
                  <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden relative">
                    ${sc ? `<div class="absolute inset-y-0 left-0 bg-amber-400/35 rounded-full" style="width:${p.pot}%"></div>` : ''}
                    <div class="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-500 to-emerald-400 rounded-full" style="width:${p.ovr}%"></div>
                  </div>
                </div>

                <!-- 3대 세부 스탯 -->
                <div class="grid grid-cols-3 gap-1.5 mt-2 text-center">
                  <div class="bg-slate-950/70 rounded-lg py-1 px-1.5 border border-slate-800/80">
                    <div class="text-[10px] text-slate-400">⚔️ 피지컬</div>
                    <div class="text-xs font-extrabold text-rose-300">${p.mech}<span class="text-[10px] text-slate-500">/${sc ? p.maxMech : '?'}</span></div>
                  </div>
                  <div class="bg-slate-950/70 rounded-lg py-1 px-1.5 border border-slate-800/80">
                    <div class="text-[10px] text-slate-400">🧠 판단력</div>
                    <div class="text-xs font-extrabold text-sky-300">${p.macro}<span class="text-[10px] text-slate-500">/${sc ? p.maxMacro : '?'}</span></div>
                  </div>
                  <div class="bg-slate-950/70 rounded-lg py-1 px-1.5 border border-slate-800/80">
                    <div class="text-[10px] text-slate-400">🤝 팀워크</div>
                    <div class="text-xs font-extrabold text-emerald-300">${p.team}<span class="text-[10px] text-slate-500">/${sc ? p.maxTeam : '?'}</span></div>
                  </div>
                </div>

                <!-- 특성 · 모스트 · 이적료 -->
                <div class="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-300">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-indigo-300 font-semibold">✦ ${p.trait}</span>
                    <span class="text-slate-500">|</span>
                    <span class="text-slate-400">모스트: ${(p.most || []).map(id => `<b class="text-slate-200">${D.HERO_MAP[id] ? D.HERO_MAP[id].name : ''}</b>`).join(', ')}</span>
                  </div>
                  <span class="text-slate-400 whitespace-nowrap">이적료 <b class="text-emerald-400">${formatKRW(fee)}</b></span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      const tradeHtml = tab === 'trade' ? this.renderTradeBody() : '';
      const sellHtml = tab === 'sell' ? this.renderSellBody() : '';
      const aucHtml = tab === 'auction' ? this.renderAuctionBody() : '';
      const bodyHtml = tab === 'fa' ? faHtml : (tab === 'trade' ? tradeHtml : (tab === 'sell' ? sellHtml : aucHtml));

      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-emerald-300">💼 이적 센터</h3>
            <p class="text-xs text-slate-400">보유 자금: <b class="text-emerald-400">${formatKRW(st.money)}</b> · 로스터 ${st.roster.length}명</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="px-4 pt-3 grid grid-cols-4 gap-1.5">
          <button onclick="window.App.openTransfer('fa')" class="btn py-2 rounded-lg text-[11px] sm:text-xs font-extrabold whitespace-nowrap ${tab === 'fa' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'}">📋 FA</button>
          <button onclick="window.App.openTransfer('trade')" class="btn py-2 rounded-lg text-[11px] sm:text-xs font-extrabold whitespace-nowrap ${tab === 'trade' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'}">🤝 트레이드</button>
          <button onclick="window.App.openTransfer('sell')" class="btn py-2 rounded-lg text-[11px] sm:text-xs font-extrabold whitespace-nowrap ${tab === 'sell' ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-300'}">💰 판매</button>
          <button onclick="window.App.openTransfer('auction')" class="btn py-2 rounded-lg text-[11px] sm:text-xs font-extrabold whitespace-nowrap ${tab === 'auction' ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300'}">🔥 경매</button>
        </div>
        <div class="p-4 overflow-y-auto">${bodyHtml}</div>
      `, 'transfer:' + tab);
    },

    renderSellBody() {
      const st = this.state;
      const canSell = st.roster.length > 5;
      return `
        <div class="space-y-2.5">
          <div class="p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/40 text-xs text-amber-200">
            💰 육성한 유망주나 잉여 선수를 타 구단에 매각해 이적료 수익을 얻을 수 있습니다. <b>상대 구단 필요 포지션이면 +16% 프리미엄</b>이 붙으며, 새로 영입한 선수는 <b>3주 보호 기간</b> 후 판매 가능합니다. (주전 5명 최소 유지)
          </div>
          ${st.roster.map((p, idx) => {
            const pg = potGrade(p.pot);
            const offer = this.getSellOffer(p);
            const isStarter = idx < 5;
            const lockRem = this.getSellLockRemaining(p);
            const btnDisabled = !canSell || lockRem > 0;
            return `
              <div class="p-3 rounded-xl bg-slate-900/85 border border-slate-800 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${isStarter ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40' : 'bg-slate-700 text-slate-300'} whitespace-nowrap">${isStarter ? '주전·' + p.pos : '벤치·' + p.pos}</span>
                    <span class="font-extrabold text-sm text-white truncate">${p.name}</span>
                    <span class="text-[11px] text-slate-400">${p.age}세</span>
                    <span class="text-[10px] px-1.5 py-0.5 rounded border ${pg.cls} font-bold whitespace-nowrap">포텐 ${pg.g}</span>
                  </div>
                  <button ${btnDisabled ? 'disabled' : ''} onclick="window.App.sellPlayer('${p.id}', true)"
                    class="btn px-3 py-1.5 rounded-lg ${lockRem > 0 ? 'bg-slate-800 text-slate-400 border border-slate-700' : 'bg-amber-600 hover:bg-amber-500 text-white'} text-xs font-extrabold whitespace-nowrap shrink-0">
                    ${lockRem > 0 ? `🔒 ${lockRem}주 후 판매` : `💰 ${formatKRW(offer.price)} 판매`}
                  </button>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-300">
                  <span>OVR <b class="text-amber-300">${p.ovr}</b> → 최대 ${p.pot} · 주급 <b class="text-rose-300">${formatKRW(p.salary)}</b>/주 절감</span>
                  <span class="text-[11px]">
                    매수 희망: <b class="text-sky-300">${offer.buyer.badge} ${offer.buyer.name}</b>
                    ${offer.isNeedBonus ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">🎯니즈 프리미엄</span>' : ''}
                  </span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    },

    calcTradeEval(myP, aiP, aiTeam, cash) {
      const needs = getAiTeamNeeds(aiTeam);
      let bonusPct = 0;
      const bonusTags = [];
      if (myP.pos === needs.weakPos) {
        bonusPct += 14;
        bonusTags.push(`🎯 필요 포지션(${needs.weakPos}) +14%`);
      }
      if (needs.wantsYouth && myP.age <= 21) {
        bonusPct += 8;
        bonusTags.push('🌱 유망주 선호 +8%');
      }
      const baseMyVal = calcTradeValue(myP);
      const myVal = Math.round(baseMyVal * (1 + bonusPct / 100)) + cash;
      const aiVal = calcTradeValue(aiP);
      const ratio = myVal / Math.max(1, aiVal);
      return { myVal, aiVal, ratio, bonusPct, bonusTags, needs };
    },

    renderTradeBody() {
      const st = this.state;
      const tr = this.trade;
      const scoutCost = this.getScoutCost();
      if (!tr.aiTeamId || !st.aiTeams.some(t => t.id === tr.aiTeamId)) {
        tr.aiTeamId = st.aiTeams[0].id;
        tr.aiPlayerId = null;
      }
      const aiTeam = st.aiTeams.find(t => t.id === tr.aiTeamId);
      const needs = getAiTeamNeeds(aiTeam);
      if (tr.myPlayerId && !st.roster.some(p => p.id === tr.myPlayerId)) tr.myPlayerId = null;
      if (tr.aiPlayerId && !aiTeam.roster.some(p => p.id === tr.aiPlayerId)) tr.aiPlayerId = null;

      const myP = st.roster.find(p => p.id === tr.myPlayerId);
      const aiP = aiTeam.roster.find(p => p.id === tr.aiPlayerId);

      let evalHtml = '<div class="text-xs text-slate-400 text-center py-2">우리 팀 선수 1명과 상대 구단 선수 1명을 선택하세요.</div>';
      let canPropose = false;
      if (myP && aiP) {
        canPropose = true;
        const ev = this.calcTradeEval(myP, aiP, aiTeam, tr.cash);
        const judge = ev.ratio >= 1.04
          ? '<span class="text-emerald-400 font-extrabold">✅ AI 수락 유력</span>'
          : (ev.ratio >= 0.90
            ? '<span class="text-amber-300 font-extrabold">⚖️ 협상 가능 (성공률 높음)</span>'
            : '<span class="text-rose-400 font-extrabold">❌ 거절 예상 (현금 추가 또는 니즈 포지션 제안)</span>');
        evalHtml = `
          <div class="space-y-1.5 text-xs">
            <div class="flex items-center justify-between">
              <span>우리 제안: <b class="text-sky-300">[${myP.pos}] ${myP.name}</b> ${tr.cash !== 0 ? `(${tr.cash > 0 ? '+' : ''}${formatKRW(tr.cash)})` : ''}</span>
              <b class="text-sky-300">${formatKRW(ev.myVal)}</b>
            </div>
            ${ev.bonusTags.length ? `<div class="text-[11px] text-emerald-300 font-bold">${ev.bonusTags.join(' · ')} 적용!</div>` : ''}
            <div class="flex items-center justify-between">
              <span>상대 선수: <b class="text-rose-300">[${aiP.pos}] ${aiP.name}</b></span>
              <b class="text-rose-300">${formatKRW(ev.aiVal)}</b>
            </div>
            <div class="pt-1.5 border-t border-slate-800 flex items-center justify-between">
              <span>AI 구단 평가</span>
              ${judge}
            </div>
          </div>
        `;
      }

      const miniCard = (p, selected, onClick, isOwn) => {
        const canSee = isOwn || p.scouted;
        const pg = potGrade(p.pot);
        const isNeedMatch = isOwn && p.pos === needs.weakPos;
        return `
          <div onclick="${onClick}" class="btn p-2.5 rounded-xl border transition ${selected ? 'bg-indigo-950/70 border-indigo-400 ring-1 ring-indigo-400' : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'}">
            <div class="flex items-center justify-between gap-1">
              <div class="flex items-center gap-1 min-w-0">
                <span class="px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 text-[10px] font-extrabold">${p.pos}</span>
                <span class="font-extrabold text-xs text-white truncate">${p.name}</span>
                <span class="text-[10px] text-slate-400">${p.age}세</span>
                ${canSee
                  ? `<span class="text-[10px] px-1 py-0.5 rounded border ${pg.cls} font-bold">${pg.g}</span>`
                  : `<span class="text-[10px] px-1 py-0.5 rounded border bg-slate-800 text-slate-400 border-slate-600 font-bold">?급</span>`}
                ${isNeedMatch ? '<span class="text-[9px] px-1 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold whitespace-nowrap">🎯니즈</span>' : ''}
              </div>
              <div class="flex items-center gap-1 shrink-0">
                ${!canSee ? `<button onclick="event.stopPropagation(); window.App.scoutPlayer('${p.id}', ${scoutCost}, false)" class="btn px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">🔍</button>` : ''}
                <button onclick="event.stopPropagation(); window.App.openPlayerDetail('${p.id}')" class="btn px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300">📋</button>
              </div>
            </div>
            <div class="mt-1.5 flex items-center justify-between text-[11px]">
              <span class="font-bold text-amber-300">OVR ${p.ovr} <span class="text-slate-400 font-normal">→ ${canSee ? p.pot : '???'}</span></span>
              <span class="text-slate-400">가치 <b class="text-emerald-300">${formatKRW(calcTradeValue(p))}</b></span>
            </div>
            <div class="grid grid-cols-3 gap-1 mt-1 text-center text-[10px] text-slate-300">
              <div class="bg-slate-950/70 rounded py-0.5">⚔️ ${p.mech}/${canSee ? p.maxMech : '?'}</div>
              <div class="bg-slate-950/70 rounded py-0.5">🧠 ${p.macro}/${canSee ? p.maxMacro : '?'}</div>
              <div class="bg-slate-950/70 rounded py-0.5">🤝 ${p.team}/${canSee ? p.maxTeam : '?'}</div>
            </div>
          </div>
        `;
      };

      return `
        <div class="space-y-3">
          <!-- 상대 구단 선택 -->
          <div class="flex flex-wrap gap-1.5">
            ${st.aiTeams.map(t => `
              <button onclick="window.App.selectTradeTeam('${t.id}')"
                class="btn px-2.5 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap ${t.id === aiTeam.id ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-900 border-slate-800 text-slate-300'}">
                ${t.badge} ${t.name}
              </button>
            `).join('')}
          </div>

          <!-- 상대 구단 니즈 배너 -->
          <div class="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-1">
            <span>🎯 <b>${aiTeam.name} 구단 니즈:</b> <b class="text-amber-300">${needs.weakPos}</b> 포지션 보강 필요 (현재 OVR ${needs.weakOvr})${needs.wantsYouth ? ' · 🌱 21세 이하 유망주 선호' : ''}</span>
            <span class="text-[11px] text-emerald-300 font-bold">맞춤 제안 시 성공률 UP!</span>
          </div>

          <!-- 트레이드 제안 요약 & 현금 조절 -->
          <div class="p-3 rounded-xl bg-slate-900/90 border border-indigo-500/40 space-y-2.5">
            ${evalHtml}
            <div class="pt-2 border-t border-slate-800 space-y-1.5">
              <div class="flex items-center justify-between text-[11px]">
                <span class="text-slate-400">현금 조절 (+지급 / -요구)</span>
                <b class="${tr.cash > 0 ? 'text-rose-300' : (tr.cash < 0 ? 'text-emerald-300' : 'text-slate-300')}">${tr.cash === 0 ? '0원 (1:1 맞교환)' : (tr.cash > 0 ? '우리 팀 +' + formatKRW(tr.cash) + ' 지급' : '상대 팀 ' + formatKRW(-tr.cash) + ' 요구')}</b>
              </div>
              <div class="grid grid-cols-5 gap-1">
                ${[-1000, -500, 0, 500, 1000].map(v => `
                  <button onclick="window.App.adjustTradeCash(${v})" class="btn py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 whitespace-nowrap">${v === 0 ? '초기화' : (v > 0 ? '+' + v + '만' : v + '만')}</button>
                `).join('')}
              </div>
            </div>
            <button ${!canPropose ? 'disabled' : ''} onclick="window.App.proposeTrade()" class="btn w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 text-white text-xs font-extrabold">
              🤝 트레이드 제안하기
            </button>
          </div>

          <!-- 양 팀 선수 선택 -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <div class="text-xs font-extrabold text-sky-300">📤 보낼 선수 (BLUE STORM)</div>
              ${st.roster.map(p => miniCard(p, tr.myPlayerId === p.id, `window.App.selectTradePlayer('my', '${p.id}')`, true)).join('')}
            </div>
            <div class="space-y-1.5">
              <div class="text-xs font-extrabold text-rose-300">📥 데려올 선수 (${aiTeam.badge} ${aiTeam.name} · 자금 ${formatKRW(aiTeam.budget)})</div>
              ${aiTeam.roster.map(p => miniCard(p, tr.aiPlayerId === p.id, `window.App.selectTradePlayer('ai', '${p.id}')`, false)).join('')}
            </div>
          </div>
        </div>
      `;
    },

    selectTradeTeam(teamId) {
      this.trade.aiTeamId = teamId;
      this.trade.aiPlayerId = null;
      this.trade.cash = 0;
      this.openTransfer('trade');
    },

    selectTradePlayer(side, playerId) {
      if (side === 'my') this.trade.myPlayerId = (this.trade.myPlayerId === playerId ? null : playerId);
      else this.trade.aiPlayerId = (this.trade.aiPlayerId === playerId ? null : playerId);
      this.openTransfer('trade');
    },

    adjustTradeCash(delta) {
      if (delta === 0) this.trade.cash = 0;
      else this.trade.cash = clamp(this.trade.cash + delta, -5000, 5000);
      this.openTransfer('trade');
    },

    proposeTrade() {
      const st = this.state;
      const tr = this.trade;
      const aiTeam = st.aiTeams.find(t => t.id === tr.aiTeamId);
      const myIdx = st.roster.findIndex(p => p.id === tr.myPlayerId);
      const aiIdx = aiTeam ? aiTeam.roster.findIndex(p => p.id === tr.aiPlayerId) : -1;
      if (myIdx < 0 || aiIdx < 0) return;

      if (tr.cash > 0 && st.money < tr.cash) { this.toast('지급할 현금이 부족합니다.'); return; }
      if (tr.cash < 0 && aiTeam.budget < -tr.cash) { this.toast('상대 구단의 보유 자금이 부족합니다.'); return; }

      const myP = st.roster[myIdx];
      const aiP = aiTeam.roster[aiIdx];
      const ev = this.calcTradeEval(myP, aiP, aiTeam, tr.cash);
      const ratio = ev.ratio;

      const accepted = ratio >= 1.04 || (ratio >= 0.90 && Math.random() < 0.75) || (ratio >= 0.83 && Math.random() < 0.30);
      if (!accepted) {
        this.toast(`❌ ${aiTeam.name}이(가) 트레이드를 거절했습니다. 현금을 더 얹어보세요.`);
        return;
      }

      aiP.sellLockUntil = this.getTotalWeek() + 3;
      st.roster[myIdx] = aiP;
      aiTeam.roster[aiIdx] = myP;
      st.money -= tr.cash;
      aiTeam.budget += tr.cash;
      tr.myPlayerId = null;
      tr.aiPlayerId = null;
      tr.cash = 0;
      this.save();
      this.renderAll();
      this.openTransfer('trade');
      this.toast(`🤝 트레이드 성사! ${aiP.name} 합류 ↔ ${myP.name} 이적`);
    },

    signFA(id, fee) {
      if (this.state.money < fee) { this.toast('자금이 부족합니다.'); return; }
      const idx = this.state.faPool.findIndex(p => p.id === id);
      if (idx < 0) return;
      const p = this.state.faPool.splice(idx, 1)[0];
      p.contract = 2;
      p.sellLockUntil = this.getTotalWeek() + 3;
      this.state.money -= fee;
      this.state.roster.push(p);
      this.save();
      this.renderAll();
      this.openTransfer('fa');
      this.toast(`✅ ${p.name} 영입 완료! (벤치 합류)`);
    },

    initAuction() {
      const used = new Set([
        ...this.state.roster.map(p => p.name),
        ...this.state.faPool.map(p => p.name),
        ...this.state.aiTeams.flatMap(t => t.roster.map(p => p.name))
      ]);
      const avail = D.PRO_NAMES.filter(n => !used.has(n));
      const name = pick(avail.length ? avail : D.PRO_NAMES);
      const pos = pick(D.POSITIONS);
      const mech = rand(82, 90), macro = rand(80, 89), team = rand(80, 89);
      const ovr = Math.round((mech + macro + team) / 3);
      const maxMech = clamp(mech + rand(4, 11), mech, 99);
      const maxMacro = clamp(macro + rand(4, 11), macro, 99);
      const maxTeam = clamp(team + rand(4, 11), team, 99);
      const pot = Math.round((maxMech + maxMacro + maxTeam) / 3);
      const basePrice = Math.round((ovr * 55) / 100) * 100;

      const aiBidders = [...this.state.aiTeams].sort(() => Math.random() - 0.5).slice(0, 3).map(t => ({
        id: t.id, name: t.name, badge: t.badge,
        maxCap: Math.min(t.budget, Math.round(basePrice * t.maxBidRatio * (0.95 + Math.random() * 0.25) / 100) * 100),
        folded: false,
        lastBid: 0
      }));

      this.auction = {
        player: {
          id: 'auc_' + Math.random().toString(36).slice(2, 8),
          name, pos, age: rand(19, 23),
          mech, macro, team, ovr, maxMech, maxMacro, maxTeam, pot,
          trait: pick(D.TRAITS).name,
          most: [...D.HEROES].sort(() => Math.random() - 0.5).slice(0, 2).map(h => h.id),
          cond: 95,
          salary: calcMarketSalary(ovr, pot),
          contract: 2,
          scouted: false
        },
        round: 1, // 1: 탐색전, 2: 눈치싸움, 3: 최종 결전
        basePrice,
        highBid: basePrice,
        leaderId: null,
        leaderName: '없음 (시작가)',
        aiBidders,
        lastReport: null,
        finished: false,
        winnerName: null,
        sliderVal: basePrice + 500
      };
    },

    renderAuctionBody() {
      const a = this.auction;
      if (!a) return '';
      const p = a.player;
      const roundNames = ['', '1차 (탐색전)', '2차 (눈치싸움)', '3차 (최종 결전)'];
      const isMyLead = a.leaderId === 'player';
      const minBid = a.highBid + 100;
      const maxSlider = Math.max(minBid, Math.min(this.state.money, a.highBid + 4000));
      a.sliderVal = clamp(a.sliderVal, minBid, maxSlider);
      const sc = p.scouted;
      const scoutCost = this.getScoutCost();

      return `
        <div class="space-y-3">
          <div class="p-3 rounded-xl bg-gradient-to-r from-rose-950/60 to-amber-950/40 border border-amber-400/40 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div>
                <div class="text-[11px] font-bold text-amber-300">🔥 S급 FA 동시 비밀 입찰 · ${a.finished ? '경매 종료' : roundNames[a.round]}</div>
                <div class="text-base font-extrabold text-white mt-0.5">[${p.pos}] ${p.name} <span class="text-xs text-slate-300 font-normal">${p.age}세</span>
                  ${sc
                    ? `<span class="text-[10px] px-1.5 py-0.5 rounded border ${potGrade(p.pot).cls} font-bold ml-1">포텐 ${potGrade(p.pot).g}</span>`
                    : `<span class="text-[10px] px-1.5 py-0.5 rounded border bg-slate-800 text-slate-400 border-slate-600 font-bold ml-1">포텐 ?급</span>`}
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                ${!sc ? `<button onclick="window.App.scoutPlayer('${p.id}', ${scoutCost}, false)" class="btn px-2 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap">🔍 ${formatKRW(scoutCost)}</button>` : ''}
                <button onclick="window.App.openPlayerDetail('${p.id}')" class="btn px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700 text-xs font-bold whitespace-nowrap">📋 상세</button>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between text-[11px] mb-1">
                <span class="font-extrabold text-amber-300">OVR ${p.ovr} <span class="text-slate-300 font-normal">${sc ? `→ 최대 ${p.pot} (+${Math.max(0, p.pot - p.ovr)})` : '→ 최대 ??? (스카우트 필요)'}</span></span>
                <span class="text-slate-200">주급 <b class="text-emerald-300">${formatKRW(p.salary)}</b></span>
              </div>
              <div class="w-full h-2 bg-slate-900/80 rounded-full overflow-hidden relative">
                ${sc ? `<div class="absolute inset-y-0 left-0 bg-amber-400/35 rounded-full" style="width:${p.pot}%"></div>` : ''}
                <div class="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-400 to-rose-400 rounded-full" style="width:${p.ovr}%"></div>
              </div>
            </div>

            <div class="grid grid-cols-3 gap-1.5 text-center">
              <div class="bg-slate-950/70 rounded-lg py-1 px-1.5 border border-slate-800/80">
                <div class="text-[10px] text-slate-400">⚔️ 피지컬</div>
                <div class="text-xs font-extrabold text-rose-300">${p.mech}<span class="text-[10px] text-slate-500">/${sc ? p.maxMech : '?'}</span></div>
              </div>
              <div class="bg-slate-950/70 rounded-lg py-1 px-1.5 border border-slate-800/80">
                <div class="text-[10px] text-slate-400">🧠 판단력</div>
                <div class="text-xs font-extrabold text-sky-300">${p.macro}<span class="text-[10px] text-slate-500">/${sc ? p.maxMacro : '?'}</span></div>
              </div>
              <div class="bg-slate-950/70 rounded-lg py-1 px-1.5 border border-slate-800/80">
                <div class="text-[10px] text-slate-400">🤝 팀워크</div>
                <div class="text-xs font-extrabold text-emerald-300">${p.team}<span class="text-[10px] text-slate-500">/${sc ? p.maxTeam : '?'}</span></div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-200">
              <span class="text-indigo-300 font-semibold">✦ ${p.trait}</span>
              <span class="text-slate-500">|</span>
              <span class="text-slate-300">모스트: ${(p.most || []).map(id => `<b class="text-white">${D.HERO_MAP[id] ? D.HERO_MAP[id].name : ''}</b>`).join(', ')}</span>
            </div>

            <div class="pt-2 border-t border-amber-400/20 flex items-center justify-between text-xs">
              <span>현재 기준가: <b class="text-emerald-400 text-sm">${formatKRW(a.highBid)}</b></span>
              <span>선두: <b class="${isMyLead ? 'text-sky-300' : 'text-amber-300'}">${a.leaderName}</b></span>
            </div>
          </div>

          ${a.lastReport ? `
            <div class="p-3 rounded-xl bg-slate-900/90 border border-sky-500/40 space-y-1.5">
              <div class="text-xs font-extrabold text-sky-300">📢 ${a.lastReport.roundTitle} 일괄 공개 순위표</div>
              ${a.lastReport.rows.map((r, i) => `
                <div class="flex items-center justify-between text-xs py-1 border-b border-slate-800/80 last:border-0">
                  <span class="${r.id === 'player' ? 'text-sky-300 font-extrabold' : 'text-slate-200'}">${i + 1}위 ${i === 0 ? '👑 ' : ''}${r.name}</span>
                  <span class="font-mono font-bold ${r.folded ? 'text-slate-500' : 'text-emerald-300'}">${r.folded ? '철수/관망' : formatKRW(r.bid)}</span>
                </div>
              `).join('')}
            </div>
          ` : '<div class="text-xs text-slate-400 bg-slate-900/70 p-2.5 rounded-xl border border-slate-800">4개 구단이 같은 기준가에서 서로의 금액을 모르는 상태로 동시에 제출합니다. 동점 시 우리 구단이 우선 낙찰됩니다.</div>'}

          ${a.finished ? `
            <div class="p-4 rounded-xl bg-slate-900 border border-emerald-500/50 text-center space-y-2">
              <div class="text-sm font-extrabold ${a.leaderId === 'player' ? 'text-emerald-400' : 'text-rose-400'}">
                ${a.leaderId === 'player' ? `🎉 ${p.name} 낙찰 성공! (${formatKRW(a.highBid)})` : `😢 ${a.winnerName}에게 낙찰되었습니다. (${formatKRW(a.highBid)})`}
              </div>
              <button onclick="window.App.resetAuction()" class="btn px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-extrabold">🔄 다음 S급 매물 탐색</button>
            </div>
          ` : `
            <div class="space-y-2">
              <div class="grid grid-cols-4 gap-1.5">
                ${[300, 500, 1000, 2000].map(inc => `
                  <button onclick="window.App.submitBlindBid(${a.highBid + inc})" class="btn py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold whitespace-nowrap">+${inc.toLocaleString()}만</button>
                `).join('')}
              </div>
              <div class="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                <div class="flex items-center justify-between text-xs">
                  <span class="text-slate-400">직접 비밀 입찰가</span>
                  <b id="auc-slider-lbl" class="text-amber-300">${formatKRW(a.sliderVal)}</b>
                </div>
                <input type="range" min="${minBid}" max="${maxSlider}" step="100" value="${a.sliderVal}"
                  oninput="window.App.auction.sliderVal=+this.value; document.getElementById('auc-slider-lbl').textContent=window.App.fmt(this.value)"
                  class="w-full accent-amber-400" />
                <div class="grid grid-cols-2 gap-2">
                  <button onclick="window.App.submitBlindBid(window.App.auction.sliderVal)" class="btn py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold">✉️ 슬라이더 금액 제출</button>
                  <button onclick="window.App.submitBlindBid(0)" class="btn py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-extrabold">${isMyLead ? '👀 지켜보기 (선두 방어)' : '👀 관망하기'}</button>
                </div>
              </div>
            </div>
          `}
        </div>
      `;
    },

    fmt(v) { return formatKRW(Number(v)); },

    submitBlindBid(myBid) {
      const a = this.auction;
      if (!a || a.finished) return;
      if (myBid > 0 && myBid > this.state.money) {
        this.toast('보유 자금을 초과해 입찰할 수 없습니다.');
        return;
      }
      const base = a.highBid;
      const roundTitle = ['', '1차 탐색전', '2차 눈치싸움', '3차 최종 결전'][a.round];

      // 동시 비밀 입찰: AI는 오직 현재 기준가(base)만 보고 판단 (플레이어 입력값 절대 참조 안함)
      const entries = [];
      const myEff = myBid > 0 ? myBid : (a.leaderId === 'player' ? a.highBid : 0);
      entries.push({ id: 'player', name: 'BLUE STORM (나)', bid: myEff, folded: myBid === 0 && a.leaderId !== 'player', isNew: myBid > 0 });

      a.aiBidders.forEach(ai => {
        if (ai.folded || base + 200 > ai.maxCap) {
          ai.folded = true;
          entries.push({ id: ai.id, name: ai.badge + ' ' + ai.name, bid: 0, folded: true, isNew: false });
          return;
        }
        const remain = ai.maxCap - base;
        const aggro = a.round === 1 ? 0.35 : (a.round === 2 ? 0.65 : 0.95);
        const step = Math.max(200, Math.round((remain * aggro * (0.6 + Math.random() * 0.5)) / 100) * 100);
        const aiBid = Math.min(ai.maxCap, base + step);
        ai.lastBid = aiBid;
        entries.push({ id: ai.id, name: ai.badge + ' ' + ai.name, bid: aiBid, folded: false, isNew: true });
      });

      // 동점 시 우리 구단 우선
      entries.sort((x, y) => (y.bid - x.bid) || (x.id === 'player' ? -1 : 1));
      a.lastReport = { roundTitle, rows: entries };

      const top = entries[0];
      if (top && top.bid > 0) {
        a.highBid = Math.max(a.highBid, top.bid);
        a.leaderId = top.id;
        a.leaderName = top.name;
      }

      const activeAIs = a.aiBidders.filter(ai => !ai.folded && ai.maxCap > a.highBid + 100);
      if (a.round >= 3 || (a.leaderId === 'player' && activeAIs.length === 0)) {
        a.finished = true;
        a.winnerName = a.leaderName;
        if (a.leaderId === 'player') {
          this.state.money -= a.highBid;
          a.player.sellLockUntil = this.getTotalWeek() + 3;
          this.state.roster.push(a.player);
          this.save();
          this.renderAll();
          this.toast(`🎉 S급 ${a.player.name} 낙찰 성공!`);
        } else {
          this.toast(`😢 ${a.winnerName}에게 낙찰되었습니다.`);
        }
      } else {
        a.round++;
        a.sliderVal = a.highBid + 500;
      }
      this.openTransfer('auction');
    },

    resetAuction() {
      this._activeModalKey = null;
      this.initAuction();
      this.openTransfer('auction');
    },

    // ==================== 영웅 도감 & 상세 특성 ====================
    openCodex() {
      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-cyan-300">📖 영웅 도감 (20종)</h3>
            <p class="text-xs text-slate-400">영웅 카드를 탭하면 스킬과 Lv.4/7/10 특성 트리를 확인할 수 있습니다.</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-2">
          ${D.HEROES.map(h => {
            const r = D.ROLES[h.role];
            return `
              <button onclick="window.App.openHeroDetail('${h.id}')" class="btn p-2.5 rounded-xl bg-slate-900/85 hover:border-cyan-400 border border-slate-800 text-left flex flex-col items-center">
                <img src="${window.SpriteEngine.getUrl(h.id)}" class="w-14 h-14 pixel-art" />
                <div class="font-extrabold text-xs text-white mt-1">${h.name}</div>
                <span class="mt-1 text-[10px] px-1.5 py-0.5 rounded border ${r.bg} whitespace-nowrap">${r.icon} ${r.name}</span>
                <span class="text-[10px] text-slate-400 mt-0.5">${h.style}</span>
              </button>
            `;
          }).join('')}
        </div>
      `, 'codex');
    },

    openHeroDetail(heroId) {
      const h = D.HERO_MAP[heroId];
      if (!h) return;
      const r = D.ROLES[h.role];
      const bar = (lbl, val, max, col) => `
        <div class="flex items-center gap-2 text-xs">
          <span class="w-12 text-slate-400 shrink-0">${lbl}</span>
          <div class="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
            <div class="h-full ${col}" style="width:${Math.min(100, Math.round((val / max) * 100))}%"></div>
          </div>
          <span class="w-12 text-right font-mono text-slate-200">${val}</span>
        </div>
      `;
      const talRow = (lv, pair) => `
        <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5">
          <div class="text-[11px] font-extrabold text-amber-300 mb-1.5">Lv.${lv} 특성 선택</div>
          <div class="grid grid-cols-2 gap-2">
            ${pair.map((t, i) => `
              <div class="bg-slate-950/80 rounded-lg p-2 border border-slate-800">
                <div class="text-xs font-bold text-sky-300">${i === 0 ? 'A.' : 'B.'} ${t.n}</div>
                <div class="text-[11px] text-slate-400 mt-0.5">${t.d}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      this.openSubModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div class="flex items-center gap-3">
            <img src="${window.SpriteEngine.getUrl(h.id)}" class="w-14 h-14 pixel-art rounded-xl bg-slate-900 p-1 border border-slate-700" />
            <div>
              <div class="flex items-center gap-1.5">
                <h3 class="text-base font-extrabold text-white">${h.name}</h3>
                <span class="text-[10px] px-1.5 py-0.5 rounded border ${r.bg}">${r.icon} ${r.name}</span>
              </div>
              <div class="text-xs text-slate-400 mt-0.5">시너지: <b class="text-amber-300">${h.style}</b> · 유리 전장: <b class="text-sky-300">${h.bestMap}</b></div>
            </div>
          </div>
          <button onclick="window.App.closeSubModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-3">
          <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-1.5">
            ${bar('체력', h.hp, 3600, 'bg-emerald-500')}
            ${bar('공격력', h.atk, 240, 'bg-rose-500')}
            ${bar('공속', h.aspd, 1.5, 'bg-amber-400')}
            ${bar('사거리', h.range, 180, 'bg-sky-400')}
          </div>

          <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
            <div><span class="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-bold mr-1">패시브</span> <span class="text-slate-200">${h.passive}</span></div>
            <div><span class="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold mr-1">Q</span> <b class="text-white">${h.q.name}:</b> <span class="text-slate-300">${h.q.desc}</span></div>
            <div><span class="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold mr-1">R 궁극기</span> <b class="text-white">${h.r.name}:</b> <span class="text-slate-300">${h.r.desc}</span></div>
          </div>

          <div class="space-y-2">
            ${talRow(4, h.talents.lv4)}
            ${talRow(7, h.talents.lv7)}
            ${talRow(10, h.talents.lv10)}
          </div>
        </div>
      `, 'hero:' + h.id);
    },

    // ==================== 수동 2밴 5픽 밴픽 ====================
    startDraft() {
      const cur = this.getCurrentWeekMatch();
      if (!cur) return;
      const map = D.MAPS[(this.state.week + this.state.season) % D.MAPS.length];
      // 14단계: 4밴(B,R,B,R) + 10픽(B,R,R,B,B,R,R,B,B,R)
      const seq = [
        { team: 'blue', type: 'ban' }, { team: 'red', type: 'ban' },
        { team: 'blue', type: 'ban' }, { team: 'red', type: 'ban' },
        { team: 'blue', type: 'pick' }, { team: 'red', type: 'pick' },
        { team: 'red', type: 'pick' }, { team: 'blue', type: 'pick' },
        { team: 'blue', type: 'pick' }, { team: 'red', type: 'pick' },
        { team: 'red', type: 'pick' }, { team: 'blue', type: 'pick' },
        { team: 'blue', type: 'pick' }, { team: 'red', type: 'pick' }
      ];
      this.draft = {
        opponent: cur.opponent,
        map,
        seq,
        step: 0,
        blueBans: [],
        redBans: [],
        bluePicks: [],
        redPicks: [],
        selectedHero: null
      };
      this.showScreen('draft');
      this.renderDraft();
    },

    renderDraft() {
      const dr = this.draft;
      if (!dr) return;
      const starters = this.state.roster.slice(0, 5);
      const aLv = this.state.facilities.analyst || 1;
      const done = dr.step >= dr.seq.length;
      const curTurn = done ? null : dr.seq[dr.step];
      const curPlayer = (!done && curTurn.team === 'blue' && curTurn.type === 'pick') ? starters[dr.bluePicks.length] : null;
      const used = new Set([...dr.blueBans, ...dr.redBans, ...dr.bluePicks, ...dr.redPicks]);

      const prevY = window.scrollY;
      const el = document.getElementById('screen-draft');
      el.innerHTML = `
        <div class="card p-3 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-sm sm:text-base font-extrabold ${done ? 'text-emerald-400' : (curTurn.team === 'blue' ? 'text-sky-300' : 'text-rose-400')}">
                ${done ? '✅ 밴픽 완료! 경기를 시작하세요' : `${curTurn.team === 'blue' ? 'BLUE STORM' : dr.opponent.name} ${curTurn.type === 'ban' ? '밴(BAN)' : '픽(PICK)'} (${dr.step + 1}/14)`}
              </div>
              <div class="text-xs text-slate-400">상대: ${dr.opponent.name} · 전장: ${dr.map.icon} ${dr.map.name} · 분석실 Lv.${aLv}</div>
            </div>
            <div class="flex gap-1.5">
              ${!done ? `<button onclick="window.App.autoCompleteDraft()" class="btn px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-extrabold whitespace-nowrap">⚡ 자동 밴픽</button>` : ''}
              <button onclick="window.App.showScreen('lobby')" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold whitespace-nowrap">로비로</button>
            </div>
          </div>

          <!-- 양 팀 슬롯 -->
          <div class="grid grid-cols-2 gap-2">
            <div class="p-2.5 rounded-xl bg-sky-950/30 border border-sky-500/40 space-y-1">
              <div class="flex justify-between text-[11px] font-bold">
                <span class="text-sky-300">BLUE STORM</span>
                <span class="text-rose-300">BAN: ${dr.blueBans.map(id => D.HERO_MAP[id].name).join(', ') || '-'}</span>
              </div>
              ${starters.map((p, i) => {
                const hid = dr.bluePicks[i];
                const h = hid ? D.HERO_MAP[hid] : null;
                return `
                  <div class="flex items-center justify-between text-xs bg-slate-900/80 rounded-lg px-2 py-1 border ${curPlayer && curPlayer.id === p.id ? 'border-amber-400' : 'border-slate-800'}">
                    <span class="truncate text-slate-300"><b>${p.pos}</b> ${p.name}</span>
                    ${h ? `<span class="flex items-center gap-1 font-bold text-sky-300 shrink-0"><img src="${window.SpriteEngine.getUrl(h.id)}" class="w-5 h-5 pixel-art" />${h.name}</span>` : '<span class="text-slate-600">대기</span>'}
                  </div>
                `;
              }).join('')}
            </div>

            <div class="p-2.5 rounded-xl bg-rose-950/30 border border-rose-500/40 space-y-1">
              <div class="flex justify-between text-[11px] font-bold">
                <span class="text-rose-300">${dr.opponent.name}</span>
                <span class="text-rose-300">BAN: ${dr.redBans.map(id => D.HERO_MAP[id].name).join(', ') || '-'}</span>
              </div>
              ${dr.opponent.roster.map((p, i) => {
                const hid = dr.redPicks[i];
                const h = hid ? D.HERO_MAP[hid] : null;
                return `
                  <div class="flex items-center justify-between text-xs bg-slate-900/80 rounded-lg px-2 py-1 border border-slate-800">
                    <span class="truncate text-slate-400">${p.pos} ${p.name}</span>
                    ${h ? `<span class="flex items-center gap-1 font-bold text-rose-300 shrink-0"><img src="${window.SpriteEngine.getUrl(h.id)}" class="w-5 h-5 pixel-art" />${h.name}</span>` : '<span class="text-slate-600">대기</span>'}
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          ${done ? `
            <div class="grid grid-cols-3 gap-2">
              <button onclick="window.App.launchBattle()" class="btn col-span-2 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-sky-600 text-white font-extrabold text-sm shadow-lg">⚔️ 5v5 경기 시작!</button>
              <button onclick="window.App.skipFromDraft()" class="btn py-3 rounded-xl bg-amber-600 text-white font-extrabold text-sm">⚡ 경기 스킵</button>
            </div>
          ` : `
            <!-- 선택 확정 바 -->
            <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-700 flex items-center justify-between gap-2">
              <div class="text-xs text-slate-300">
                ${dr.selectedHero
                  ? `<b>${D.HERO_MAP[dr.selectedHero].name}</b> (${D.ROLES[D.HERO_MAP[dr.selectedHero].role].name} · ${D.HERO_MAP[dr.selectedHero].style}) 선택됨 — 한 번 더 탭해도 확정`
                  : (curPlayer ? `⭐ <b>${curPlayer.name}</b>(${curPlayer.pos}) 선수의 영웅을 선택하세요.` : '밴할 영웅을 선택하세요.')}
              </div>
              <button ${!dr.selectedHero || curTurn.team !== 'blue' ? 'disabled' : ''} onclick="window.App.confirmDraftPick()"
                class="btn px-3 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 ${curTurn.type === 'ban' ? 'bg-rose-600 text-white' : 'bg-sky-600 text-white'}">
                ${curTurn.type === 'ban' ? '🚫 밴 확정' : '✅ 픽 확정'}
              </button>
            </div>

            <!-- 20종 영웅 선택 그리드 -->
            <div class="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
              ${D.HEROES.map(h => {
                const isUsed = used.has(h.id);
                const isSel = dr.selectedHero === h.id;
                const isMost = curPlayer && curPlayer.most && curPlayer.most.includes(h.id);
                const r = D.ROLES[h.role];
                return `
                  <button ${isUsed || curTurn.team !== 'blue' ? 'disabled' : ''} onclick="window.App.tapDraftHero('${h.id}')"
                    class="btn relative p-2 rounded-xl border flex flex-col items-center text-center ${isSel ? 'bg-sky-900/70 border-amber-400 ring-1 ring-amber-400' : 'bg-slate-900/80 border-slate-800'} ${isUsed ? 'opacity-30' : ''}">
                    ${isMost ? '<span class="absolute top-1 right-1 text-[9px] px-1 rounded bg-amber-500 text-slate-950 font-extrabold">⭐모스트</span>' : ''}
                    <img src="${window.SpriteEngine.getUrl(h.id)}" class="w-10 h-10 pixel-art" />
                    <div class="text-[11px] font-bold text-white mt-0.5 truncate w-full">${h.name}</div>
                    <div class="text-[9px] text-slate-400">${r.icon}${r.name}</div>
                  </button>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;
      if (prevY > 0 && !el.classList.contains('hidden')) {
        window.scrollTo(0, prevY);
        requestAnimationFrame(() => window.scrollTo(0, prevY));
      }
    },

    tapDraftHero(heroId) {
      const dr = this.draft;
      if (!dr || dr.step >= dr.seq.length) return;
      if (dr.selectedHero === heroId) {
        this.confirmDraftPick();
      } else {
        dr.selectedHero = heroId;
        this.renderDraft();
      }
    },

    confirmDraftPick() {
      const dr = this.draft;
      if (!dr || !dr.selectedHero || dr.step >= dr.seq.length) return;
      const turn = dr.seq[dr.step];
      if (turn.team !== 'blue') return;
      if (turn.type === 'ban') dr.blueBans.push(dr.selectedHero);
      else dr.bluePicks.push(dr.selectedHero);
      dr.selectedHero = null;
      dr.step++;
      this.renderDraft();
      this.processAiDraftStep();
    },

    pickAiHero(type, pickedIds, usedSet) {
      const avail = D.HEROES.filter(h => !usedSet.has(h.id));
      if (!avail.length) return D.HEROES[0].id;
      if (type === 'ban') return pick(avail).id;
      const haveRoles = new Set(pickedIds.map(id => D.HERO_MAP[id].role));
      const wantRoles = ['TANK', 'SUPPORT', 'MARKSMAN', 'MAGE', 'BRUISER', 'ASSASSIN'];
      const need = wantRoles.find(r => !haveRoles.has(r));
      const pool = avail.filter(h => h.role === need);
      return pick(pool.length ? pool : avail).id;
    },

    processAiDraftStep() {
      const dr = this.draft;
      if (!dr || dr.step >= dr.seq.length) return;
      const turn = dr.seq[dr.step];
      if (turn.team !== 'red') return;
      setTimeout(() => {
        if (!this.draft || this.draft.step >= this.draft.seq.length) return;
        const used = new Set([...dr.blueBans, ...dr.redBans, ...dr.bluePicks, ...dr.redPicks]);
        const hid = this.pickAiHero(turn.type, dr.redPicks, used);
        if (turn.type === 'ban') dr.redBans.push(hid);
        else dr.redPicks.push(hid);
        dr.step++;
        this.renderDraft();
        this.processAiDraftStep();
      }, 350);
    },

    autoCompleteDraft() {
      const dr = this.draft;
      if (!dr) return;
      while (dr.step < dr.seq.length) {
        const turn = dr.seq[dr.step];
        const used = new Set([...dr.blueBans, ...dr.redBans, ...dr.bluePicks, ...dr.redPicks]);
        const list = turn.team === 'blue' ? dr.bluePicks : dr.redPicks;
        const hid = this.pickAiHero(turn.type, list, used);
        if (turn.team === 'blue') {
          if (turn.type === 'ban') dr.blueBans.push(hid); else dr.bluePicks.push(hid);
        } else {
          if (turn.type === 'ban') dr.redBans.push(hid); else dr.redPicks.push(hid);
        }
        dr.step++;
      }
      dr.selectedHero = null;
      this.renderDraft();
    },

    buildBattleConfig() {
      const dr = this.draft;
      const starters = this.state.roster.slice(0, 5);
      return {
        map: dr.map,
        opponent: dr.opponent,
        expBonus: 1 + ((this.state.facilities.analyst || 1) - 1) * 0.05,
        bluePicks: starters.map((p, i) => ({ player: p, heroId: dr.bluePicks[i] })),
        redPicks: dr.opponent.roster.map((p, i) => ({ player: p, heroId: dr.redPicks[i] }))
      };
    },

    launchBattle() {
      const cfg = this.buildBattleConfig();
      this.showScreen('battle');
      window.BattleEngine.start(cfg, (res) => this.handleMatchComplete(res));
    },

    skipFromDraft() {
      const cfg = this.buildBattleConfig();
      const res = window.BattleEngine.simulateInstantMatch(cfg);
      this.handleMatchComplete(res);
    },

    quickSkipFromLobby() {
      if (!this.getCurrentWeekMatch()) {
        this.openSeasonSettlement();
        return;
      }
      this.startDraft();
      this.autoCompleteDraft();
      this.skipFromDraft();
    },

    // ==================== 경기 결과 & 주간 정산 ====================
    handleMatchComplete(res) {
      const st = this.state;
      const cur = this.getCurrentWeekMatch();
      const sp = SPONSORS.find(x => x.id === st.sponsorId) || SPONSORS[0];

      // 내 경기 기록
      if (res.win) {
        st.wins++;
        cur.myMatch.winner = 'player';
        const opp = st.aiTeams.find(t => t.id === cur.opponent.id);
        if (opp) opp.losses++;
      } else {
        st.losses++;
        cur.myMatch.winner = cur.opponent.id;
        const opp = st.aiTeams.find(t => t.id === cur.opponent.id);
        if (opp) opp.wins++;
      }

      // 타 구단 2경기 자동 시뮬레이션
      const otherLogs = [];
      cur.weekMatches.forEach(m => {
        if (m === cur.myMatch) return;
        const ta = st.aiTeams.find(t => t.id === m.a);
        const tb = st.aiTeams.find(t => t.id === m.b);
        const oa = ta.roster.reduce((s, p) => s + p.ovr, 0) + rand(-12, 12);
        const ob = tb.roster.reduce((s, p) => s + p.ovr, 0) + rand(-12, 12);
        const winTeam = oa >= ob ? ta : tb;
        const loseTeam = oa >= ob ? tb : ta;
        winTeam.wins++;
        loseTeam.losses++;
        m.winner = winTeam.id;
        otherLogs.push(`${winTeam.name} 승 vs ${loseTeam.name}`);
      });

      // MVP 선계산 (보너스 반영용)
      const mvp = [...res.units].sort((a, b) => (b.kills * 2200 + b.dmg + b.heal * 0.7 - b.deaths * 1200) - (a.kills * 2200 + a.dmg + a.heal * 0.7 - a.deaths * 1200))[0];
      const hasBlueMvp = mvp && mvp.team === 'blue';

      // 주간 수입/지출 정산 (스폰서 + 중계권/입장권 + 굿즈/팬샵 + 연승/MVP/스타 보너스)
      const fin = this.calcWeeklyIncomeBreakdown(res.win, hasBlueMvp);
      const net = fin.net;
      st.money += net;

      // 연승 & 팬덤 갱신
      if (res.win) {
        st.winStreak = (st.winStreak || 0) + 1;
        st.fanBase = clamp((st.fanBase || 100) + 12 + (st.winStreak >= 2 ? 5 : 0), 50, 500);
      } else {
        st.winStreak = 0;
        st.fanBase = clamp((st.fanBase || 100) - 4, 50, 500);
      }

      // 주간 훈련 성장 & 컨디션 변화
      const trainLv = st.facilities.train || 1;
      const loungeLv = st.facilities.lounge || 1;
      const growthLogs = [];
      st.roster.forEach((p, idx) => {
        const isStarter = idx < 5;
        const condDelta = isStarter
          ? (res.win ? 2 : (p.trait === '강철 멘탈' ? -3 : -6)) + loungeLv * 2
          : 6 + loungeLv * 2;
        p.cond = clamp(p.cond + condDelta, 45, 100);

        const chance = 0.25 + trainLv * 0.08 + (p.trait === '연습벌레' ? 0.12 : 0) + (p.age <= 21 ? 0.1 : 0);
        if (Math.random() < chance && p.ovr < p.pot) {
          const statKeys = [['mech', 'maxMech'], ['macro', 'maxMacro'], ['team', 'maxTeam']];
          const [k, mk] = pick(statKeys);
          if (p[k] < p[mk]) {
            p[k]++;
            p.ovr = Math.round((p.mech + p.macro + p.team) / 3);
            growthLogs.push(`${p.name} OVR ${p.ovr}`);
          }
        }
      });

      st.week++;
      const seasonOver = st.week > 10;
      this.save();
      this.showScreen('lobby');
      this.renderAll();

      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between">
          <div>
            <h3 class="text-lg font-extrabold ${res.win ? 'text-emerald-400' : 'text-rose-400'}">${res.win ? '🏆 VICTORY! 경기 승리' : '💔 DEFEAT... 경기 패배'}</h3>
            <p class="text-xs text-slate-400">${res.map.icon} ${res.map.name} · 경기 시간 ${Math.floor(res.duration / 60)}분 ${res.duration % 60}초 · MVP: <b class="text-amber-300">${mvp.playerName} (${mvp.heroName})</b></p>
          </div>
          <button onclick="window.App.afterMatchModal(${seasonOver})" class="btn px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-extrabold whitespace-nowrap shrink-0">${seasonOver ? '🏆 시즌 결산' : '확인'}</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-3 text-xs">
          <div class="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
            <div class="font-extrabold text-sky-300">💰 주간 재정 정산 (팬덤 ♥ ${st.fanBase})</div>
            <div class="flex justify-between"><span>스폰서 고정 + 승리 수당</span><b class="text-emerald-400">+${formatKRW(fin.sponsorFixed + fin.winBonus)}</b></div>
            <div class="flex justify-between"><span>🎟️ 중계권 &amp; 경기장 입장권</span><b class="text-emerald-400">+${formatKRW(fin.ticketBroadcast)}</b></div>
            <div class="flex justify-between"><span>🛍️ 굿즈 &amp; 팬샵 (Lv.${st.facilities.marketing || 1})</span><b class="text-emerald-400">+${formatKRW(fin.merch)}</b></div>
            ${(fin.streakBonus + fin.mvpBonus + fin.starBonus) > 0 ? `<div class="flex justify-between"><span>🔥 연승 · MVP · 스타 보너스</span><b class="text-amber-300">+${formatKRW(fin.streakBonus + fin.mvpBonus + fin.starBonus)}</b></div>` : ''}
            <div class="flex justify-between"><span>선수단 주급 지출</span><b class="text-rose-400">-${formatKRW(fin.totalSalary)}</b></div>
            <div class="flex justify-between pt-1 border-t border-slate-800"><span>주간 순수익</span><b class="${net >= 0 ? 'text-emerald-300' : 'text-rose-400'}">${net >= 0 ? '+' : ''}${formatKRW(net)}</b></div>
          </div>

          ${growthLogs.length ? `<div class="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-300">📈 주간 성장: <b>${growthLogs.join(', ')}</b></div>` : ''}

          <div class="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <div class="font-extrabold text-slate-300 mb-1">📰 타 구단 경기 결과</div>
            ${otherLogs.map(l => `<div class="text-slate-400">• ${l}</div>`).join('')}
          </div>

          <div class="space-y-1">
            <div class="font-extrabold text-sky-300">BLUE STORM 기록</div>
            ${res.units.filter(u => u.team === 'blue').map(u => `
              <div class="flex items-center justify-between bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                <div class="flex items-center gap-2">
                  <img src="${window.SpriteEngine.getUrl(u.heroId)}" class="w-5 h-5 pixel-art" />
                  <span class="font-bold text-white">${u.playerName}</span>
                  <span class="text-slate-400">(${u.heroName})</span>
                </div>
                <span class="font-mono text-slate-300">${u.kills}/${u.deaths} · 딜 ${(u.dmg / 1000).toFixed(1)}k</span>
              </div>
            `).join('')}
          </div>
        </div>
      `, 'match_result');
    },

    afterMatchModal(seasonOver) {
      this.closeModal();
      if (seasonOver) this.openSeasonSettlement();
    },

    // ==================== 시즌 종료 바로가기 & 재계약 협상 (확정 주급 반영) ====================
    fastForwardToRenewal() {
      const st = this.state;
      while (st.week <= 10) {
        const cur = this.getCurrentWeekMatch();
        if (!cur) break;
        const myOvr = st.roster.slice(0, 5).reduce((a, p) => a + p.ovr, 0);
        const oppOvr = cur.opponent.roster.reduce((a, p) => a + p.ovr, 0);
        const win = myOvr + rand(-14, 14) >= oppOvr;
        if (win) { st.wins++; cur.myMatch.winner = 'player'; st.aiTeams.find(t => t.id === cur.opponent.id).losses++; }
        else { st.losses++; cur.myMatch.winner = cur.opponent.id; st.aiTeams.find(t => t.id === cur.opponent.id).wins++; }
        cur.weekMatches.forEach(m => {
          if (m === cur.myMatch) return;
          const ta = st.aiTeams.find(t => t.id === m.a);
          const tb = st.aiTeams.find(t => t.id === m.b);
          const w = ta.roster.reduce((s, p) => s + p.ovr, 0) + rand(-12, 12) >= tb.roster.reduce((s, p) => s + p.ovr, 0);
          if (w) { ta.wins++; tb.losses++; m.winner = ta.id; } else { tb.wins++; ta.losses++; m.winner = tb.id; }
        });
        const fin = this.calcWeeklyIncomeBreakdown(win, win);
        st.money += fin.net;
        if (win) {
          st.winStreak = (st.winStreak || 0) + 1;
          st.fanBase = clamp((st.fanBase || 100) + 10, 50, 500);
        } else {
          st.winStreak = 0;
          st.fanBase = clamp((st.fanBase || 100) - 3, 50, 500);
        }
        st.week++;
      }
      this.save();
      this.renderAll();
      this.openSeasonSettlement();
    },

    openSeasonSettlement() {
      if (this.renewal && this.renewal.season === this.state.season) {
        this.renderRenewalModal();
        return;
      }
      const st = this.state;
      const standings = this.getStandings();
      const myRank = standings.findIndex(t => t.id === 'player') + 1;
      const prizes = [20000, 13500, 9000, 6000, 3500, 2000];
      const prize = prizes[myRank - 1] || 1000;
      if (st.prizePaidSeason !== st.season) {
        st.money += prize;
        st.prizePaidSeason = st.season;
      }

      // 계약 만료 선수 추출 (contract <= 1)
      const expiring = st.roster.filter(p => p.contract <= 1).map(p => {
        const baseReq = Math.max(120, Math.round((calcMarketSalary(p.ovr, p.pot) * (0.95 + Math.random() * 0.2)) / 5) * 5);
        return {
          playerId: p.id,
          oldSalary: p.salary,
          baseReq,
          years: 1,
          cutTries: 0,
          status: 'pending', // pending, signed, released
          dealType: null,
          finalSalary: null
        };
      });

      this.renewal = { season: st.season, standings, myRank, prize, items: expiring };
      this.save();
      this.renderHeader();
      this.renderRenewalModal();
    },

    calcRenewalPrice(item, mult) {
      const yearDisc = item.years === 2 ? 0.92 : 1.0;
      return Math.max(80, Math.round((item.baseReq * yearDisc * mult) / 5) * 5);
    },

    renderRenewalModal() {
      const rn = this.renewal;
      if (!rn) return;
      const allDone = rn.items.every(i => i.status !== 'pending');
      const medals = ['🥇', '🥈', '🥉'];

      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-amber-300">🏆 시즌 ${this.state.season} 결산 &amp; 재계약 협상</h3>
            <p class="text-xs text-slate-400">최종 ${rn.myRank}위 상금 <b class="text-emerald-400">+${formatKRW(rn.prize)}</b> 지급 완료 · 보유 자금 <b class="text-emerald-300">${formatKRW(this.state.money)}</b></p>
          </div>
        </div>
        <div class="p-4 overflow-y-auto space-y-4">
          <!-- 최종 순위표 (모바일 줄바꿈 깨짐 방지) -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            ${rn.standings.map((t, i) => `
              <div class="flex items-center justify-between px-3 py-2 rounded-xl border text-xs ${t.id === 'player' ? 'bg-sky-950/60 border-sky-400 text-sky-200 font-extrabold' : 'bg-slate-900/80 border-slate-800 text-slate-300'}">
                <span class="truncate">${medals[i] || (i + 1) + '위'} ${t.name}</span>
                <span class="whitespace-nowrap shrink-0 ml-2 font-mono">${t.wins}승 ${t.losses}패</span>
              </div>
            `).join('')}
          </div>

          <!-- 만료 선수 재계약 -->
          <div class="space-y-2.5">
            <h4 class="text-xs font-extrabold text-amber-300">✍️ 계약 만료 선수 재계약 (${rn.items.length}명)</h4>
            ${rn.items.length === 0 ? '<div class="text-xs text-slate-400 py-3 text-center">이번 시즌 만료 선수가 없습니다.</div>' : rn.items.map(item => {
              const p = this.state.roster.find(x => x.id === item.playerId);
              if (!p) return '';
              const pg = potGrade(p.pot);
              const market = calcMarketSalary(p.ovr, p.pot);
              const displaySalary = item.status === 'signed' ? item.finalSalary : this.calcRenewalPrice(item, 1.0);
              const diff = displaySalary - item.oldSalary;
              const valBadge = displaySalary <= market * 0.95
                ? '<span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">💎 가성비 우수</span>'
                : (displaySalary <= market * 1.12
                  ? '<span class="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">⚖️ 적정 수준</span>'
                  : '<span class="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">💸 다소 높음</span>');

              const pHigh = this.calcRenewalPrice(item, 1.10);
              const pAcc  = this.calcRenewalPrice(item, 1.00);
              const pCut  = this.calcRenewalPrice(item, 0.85);

              return `
                <div class="p-3 rounded-xl bg-slate-900/85 border ${item.status === 'signed' ? 'border-emerald-500/60' : (item.status === 'released' ? 'border-rose-500/50 opacity-60' : 'border-slate-700')} space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-extrabold">${p.pos}</span>
                      <span class="font-extrabold text-sm text-white truncate">${p.name}</span>
                      <span class="text-xs text-slate-400">${p.age}세</span>
                      ${item.status === 'signed' ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold whitespace-nowrap">✅ ${item.dealType}</span>` : ''}
                      ${item.status === 'released' ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-rose-700 text-white font-bold whitespace-nowrap">방출됨</span>' : ''}
                    </div>
                    <button onclick="window.App.openPlayerDetail('${p.id}')" class="btn px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold whitespace-nowrap shrink-0">📋 상세</button>
                  </div>

                  <!-- 능력치 요약 -->
                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between text-xs">
                      <span class="font-bold text-amber-300">OVR ${p.ovr} → 최대 ${p.pot} (+${Math.max(0, p.pot - p.ovr)})</span>
                      <span class="text-[10px] px-1.5 py-0.5 rounded border ${pg.cls} font-bold">포텐 ${pg.g}</span>
                    </div>
                    <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden relative">
                      <div class="absolute inset-y-0 left-0 bg-amber-400/35" style="width:${p.pot}%"></div>
                      <div class="absolute inset-y-0 left-0 bg-emerald-400" style="width:${p.ovr}%"></div>
                    </div>
                    <div class="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                      <div class="bg-slate-950/70 rounded py-1">⚔️ 피지컬 <b class="text-rose-300">${p.mech}/${p.maxMech}</b></div>
                      <div class="bg-slate-950/70 rounded py-1">🧠 판단력 <b class="text-sky-300">${p.macro}/${p.maxMacro}</b></div>
                      <div class="bg-slate-950/70 rounded py-1">🤝 팀워크 <b class="text-emerald-300">${p.team}/${p.maxTeam}</b></div>
                    </div>
                  </div>

                  <!-- 주급 비교 & 시장가 평가 -->
                  <div class="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs space-y-1">
                    <div class="flex flex-wrap items-center justify-between gap-1">
                      <span>${item.status === 'signed' ? '확정 주급' : '요구 주급'}: ${formatKRW(item.oldSalary)} → <b class="${diff <= 0 ? 'text-emerald-400' : 'text-amber-300'}">${formatKRW(displaySalary)} (${diff >= 0 ? '+' : ''}${formatKRW(diff)})</b></span>
                      ${valBadge}
                    </div>
                    <div class="text-[11px] text-slate-400">시즌 연봉(10주): <b class="text-slate-200">${formatKRW(displaySalary * 10)}</b> · ${item.years}시즌 총액 ${formatKRW(displaySalary * 10 * item.years)}</div>
                  </div>

                  ${item.status === 'pending' ? `
                    <div class="flex flex-wrap gap-1.5 pt-1">
                      <button onclick="window.App.setRenewalYears('${p.id}', 1)" class="btn px-2.5 py-1.5 rounded-lg text-xs font-bold ${item.years === 1 ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'}">1시즌</button>
                      <button onclick="window.App.setRenewalYears('${p.id}', 2)" class="btn px-2.5 py-1.5 rounded-lg text-xs font-bold ${item.years === 2 ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'}">2시즌 (-8%)</button>
                      <button onclick="window.App.negotiateRenewal('${p.id}', 'high')" class="btn px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">+10% 우대 (${formatKRW(pHigh)})</button>
                      <button onclick="window.App.negotiateRenewal('${p.id}', 'accept')" class="btn px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">수용 (${formatKRW(pAcc)})</button>
                      <button onclick="window.App.negotiateRenewal('${p.id}', 'cut')" class="btn px-2.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold">-15% 삭감 (${formatKRW(pCut)})</button>
                      <button onclick="window.App.negotiateRenewal('${p.id}', 'release')" class="btn px-2.5 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-bold">방출</button>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>
        <div class="p-3 border-t border-slate-700 flex items-center justify-between gap-2 bg-slate-900/90">
          <span class="text-xs text-slate-400">${allDone ? '모든 협상이 완료되었습니다!' : '만료 선수 협상을 모두 완료하세요.'}</span>
          <button ${!allDone ? 'disabled' : ''} onclick="window.App.startNextSeason()" class="btn px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-sky-600 text-white text-xs font-extrabold whitespace-nowrap">🚀 시즌 ${this.state.season + 1} 개막</button>
        </div>
      `, 'renewal:' + this.state.season);
    },

    setRenewalYears(playerId, years) {
      const item = this.renewal.items.find(i => i.playerId === playerId);
      if (item && item.status === 'pending') {
        item.years = years;
        this.renderRenewalModal();
      }
    },

    negotiateRenewal(playerId, action) {
      const item = this.renewal.items.find(i => i.playerId === playerId);
      const p = this.state.roster.find(x => x.id === playerId);
      if (!item || !p || item.status !== 'pending') return;

      if (action === 'release') {
        item.status = 'released';
        this.renderRenewalModal();
        return;
      }
      if (action === 'high') {
        item.finalSalary = this.calcRenewalPrice(item, 1.10);
        item.status = 'signed';
        item.dealType = '💎 우대 타결 (+10%)';
        p.salary = item.finalSalary;
        p.contract = item.years;
        p.cond = Math.min(100, p.cond + 8);
        this.toast(`💎 ${p.name} ${formatKRW(item.finalSalary)} 재계약 완료!`);
      } else if (action === 'accept') {
        item.finalSalary = this.calcRenewalPrice(item, 1.00);
        item.status = 'signed';
        item.dealType = '🤝 요구액 수용';
        p.salary = item.finalSalary;
        p.contract = item.years;
        this.toast(`🤝 ${p.name} ${formatKRW(item.finalSalary)} 재계약 완료!`);
      } else if (action === 'cut') {
        item.cutTries++;
        const success = Math.random() < 0.62;
        if (success) {
          item.finalSalary = this.calcRenewalPrice(item, 0.85);
          item.status = 'signed';
          item.dealType = '✂️ 삭감 타결 (-15%)';
          p.salary = item.finalSalary;
          p.contract = item.years;
          this.toast(`✂️ ${p.name} 삭감 성공! (${formatKRW(item.finalSalary)})`);
        } else if (item.cutTries >= 2) {
          item.status = 'released';
          this.toast(`💢 ${p.name} 협상 결렬! FA로 떠났습니다.`);
        } else {
          this.toast(`⚠️ ${p.name} 삭감 거절! 한 번 더 시도하거나 수용하세요.`);
        }
      }
      this.save();
      this.renderRenewalModal();
    },

    startNextSeason() {
      const st = this.state;
      const releasedIds = new Set(this.renewal.items.filter(i => i.status === 'released').map(i => i.playerId));
      st.roster = st.roster.filter(p => !releasedIds.has(p.id));
      // 계약 유지 선수 1시즌 차감 및 나이 +1
      st.roster.forEach(p => {
        const wasRenewed = this.renewal.items.some(i => i.playerId === p.id && i.status === 'signed');
        if (!wasRenewed) p.contract = Math.max(1, p.contract - 1);
        p.age++;
        p.cond = 92;
      });
      // 주전 5명 미만이면 신인 자동 콜업
      while (st.roster.length < 5) {
        const pos = D.POSITIONS[st.roster.length % 5];
        const ovr = rand(60, 66);
        st.roster.push({
          id: 'rook_' + Math.random().toString(36).slice(2, 8),
          name: pick(D.PRO_NAMES),
          pos, age: 18,
          mech: ovr, macro: ovr, team: ovr, ovr,
          maxMech: ovr + 14, maxMacro: ovr + 14, maxTeam: ovr + 14, pot: ovr + 14,
          trait: pick(D.TRAITS).name,
          most: [D.HEROES[0].id, D.HEROES[1].id],
          cond: 95, salary: 150, contract: 2, scouted: false
        });
      }

      st.season++;
      st.week = 1;
      st.wins = 0;
      st.losses = 0;
      st.aiTeams.forEach(t => { t.wins = 0; t.losses = 0; });
      st.schedule = this.buildSchedule(st.aiTeams);
      this.renewal = null;
      this.auction = null;
      this.save();
      this.closeModal();
      this.renderAll();
      this.toast(`🚀 시즌 ${st.season}이 개막했습니다!`);
    }
  };

  window.App = App;
  document.addEventListener('DOMContentLoaded', () => App.init());
})();

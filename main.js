// Heroes Arena Manager v7.5 · League, development and club management
(function () {
  const D = window.GAME_DATA;
  const C=window.Club;
  const H=window.History74, S75=window.Strategy75;
  const SAVE_KEY = 'heroes_arena_manager_v2';
  const REG_WEEKS = 9; // 10개 구단 싱글 라운드로빈 9주

  const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const M = window.Mastery;
  const trainingNames = {basic:'기본기',main:'주력 영웅',newHero:'신규 영웅',position:'포지션 훈련',rest:'휴식'};
  const counterRoles = {
    TANK:['ASSASSIN'], BRUISER:['TANK'], ASSASSIN:['MARKSMAN','MAGE'],
    MARKSMAN:['TANK','BRUISER'], MAGE:['MARKSMAN','HEALER'],
    HEALER:['MAGE'], ENCHANTER:['ASSASSIN','BRUISER']
  };
  function allPlayers(st) {
    return [...st.roster, ...(st.academyRoster||[]), ...(st.faPool||[]), ...(st.scouting?.reports||[]).map(x=>x.p),
      ...st.aiTeams.flatMap(t=>t.roster), ...(st.masters?.intlTeams||[]).flatMap(t=>t.roster)];
  }
  function preparePlayer(p,unlocked,fresh=false) {
    Traits.init(p,fresh);
    if(fresh)p.salary=calcMarketSalary(p.ovr,p.pot,p);
    const existing=p.mastery && typeof p.mastery==='object' && !Array.isArray(p.mastery);
    if (!existing) p.mastery={};
    const allowed=getPosAllowedRoles(p.pos);
    const experience=clamp(Math.round((p.ovr-70)*.35+(p.age-21)*.7),-8,12);
    for (const h of D.HEROES) {
      const old=p.mastery[h.id];
      if (Number.isFinite(old)) {
        if (old<0 || old>100) p.mastery[h.id]=clamp(old,0,100);
        continue;
      }
      const rank=(p.most||[]).indexOf(h.id);
      const base=rank>=0 ? Math.max(68,82-5*rank) : allowed.includes(h.role)?48:24;
      p.mastery[h.id]=unlocked.has(h.id) ? (existing?10:base+experience) : 0;
    }
    const goal=p.training?.goal;
    if (!Object.hasOwn(trainingNames,goal) ||
        (['main','newHero'].includes(goal) && (!unlocked.has(p.training.heroId) || !D.HERO_MAP[p.training.heroId]))) {
      p.training={goal:'basic',heroId:null};
    }
    return p;
  }
  function initializePlayers(st) {
    const unlocked=new Set(st.unlockedHeroes);
    for (const p of allPlayers(st)) preparePlayer(p,unlocked);
  }
  function strongest(p,pool) {
    return [...pool].sort((a,b)=>M.value(p,b.id)-M.value(p,a.id));
  }
  function chooseHero(p,pool,allies,enemies,mapName,noise) {
    const allowed=getPosAllowedRoles(p.pos);
    const usedRoles=new Set(allies.map(h=>h.role));
    const score=h=>{
      const mastery=M.value(p,h.id);
      const style=allies.filter(a=>a.style===h.style).length;
      const counters=enemies.filter(e=>counterRoles[h.role]?.includes(e.role)).length;
      const threats=enemies.filter(e=>counterRoles[e.role]?.includes(h.role)).length;
      return Dev762.fit(App.state,p,h)+S75.rating(p,h,allies,enemies,App.getDiffConfig().level)+(allowed.includes(h.role)?100:0) + mastery*.32 + M.info(mastery).percent*.65
        + (usedRoles.has(h.role)?0:9) + (style===2?(noise<=7?12:7):style===1?2:0)
        + (h.bestMap===mapName?3:0) + counters*(noise<=7?4:3) - threats*1.5 + Math.random()*noise;
    };
    let best,high=-Infinity;
    for(const h of pool) {
      const s=score(h);
      if(s>high){high=s;best=h;}
    }
    return best;
  }
  function TraitsRandom(id,season){
    let h=season;
    for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);
    return (h>>>0)/4294967296;
  }
  const matchKey=(st,cur)=>[st.season,st.week,cur.mode,cur.stage||'',cur.gameNum||1,cur.opponent.id].join('/');
  const mvpScore=u=>(u.kills||0)*2200+(u.dmg||0)+(u.heal||0)*.7-(u.deaths||0)*1200;
  const matchMvp=units=>[...units].sort((a,b)=>mvpScore(b)-mvpScore(a))[0];
  function awardAppearance(p,id,mode,won,mvp,owner) {
    const base={regular:2,playoff:3,masters:4}[mode];
    const gain=M.improve(p,id,(mode==='regular'&&App.state?.league?.active?.5:1)*(base+Number(won)+Number(mvp))*(owner?.staff?C.mastery(owner,p,id):Traits.xp(p,id)));
    Traits.game(p,won);
    return gain;
  }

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
    if (pot >= 85) return { g: 'A급', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/40' };
    if (pot >= 78) return { g: 'B급', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' };
    return { g: 'C급', cls: 'bg-slate-700/60 text-slate-300 border-slate-600' };
  }

  function calcMarketSalary(ovr, pot, player) {
    const raw = Math.max(100, Math.round((ovr - 48) * 11 + Math.max(0, pot - 82) * 5));
    return Math.round(raw*Traits.price(player) / 5) * 5;
  }

  function calcTradeValue(p) {
    const ageBonus = p.age <= 20 ? 650 : (p.age <= 23 ? 300 : 0);
    const sTierBonus = (p.pot >= 92 || p.ovr >= 81) ? 1400 : 0;
    const raw = Math.max(500, (p.ovr - 50) * 115 + (p.pot - 60) * 58 + ageBonus + sTierBonus);
    return Math.round(raw*Traits.price(p) / 50) * 50;
  }

  function calcFaFee(p, scoutLv = 1) {
    const disc = Math.max(0.70, 1 - (scoutLv - 1) * 0.03);
    return Math.max(900, Math.round((calcTradeValue(p) * 1.05 * disc) / 50) * 50);
  }

  const LEGACY_POS_MAP = {
    TOP: '탱커1',
    JGL: '탱커2',
    MID: '딜러1',
    ADC: '딜러2',
    SUP: '서포터'
  };

  function normalizePosition(pos) {
    if (D.POSITIONS.includes(pos)) return pos;
    return LEGACY_POS_MAP[pos] || '딜러1';
  }

  function getPosAllowedRoles(pos) {
    const np = normalizePosition(pos);
    if (np === '탱커1' || np === '탱커2') return ['TANK', 'BRUISER'];
    if (np === '딜러1' || np === '딜러2') return ['MARKSMAN', 'ASSASSIN', 'MAGE'];
    if (np === '서포터') return ['HEALER', 'ENCHANTER'];
    return ['MARKSMAN', 'ASSASSIN', 'MAGE'];
  }

  function getDefaultPreferRoleForPos(pos) {
    const np = normalizePosition(pos);
    if (np === '탱커1') return 'TANK';
    if (np === '탱커2') return 'BRUISER';
    if (np === '딜러1') return 'MARKSMAN';
    if (np === '딜러2') return 'ASSASSIN';
    return 'HEALER';
  }

  function rollSpecialtyRoleForPos(pos, explicitPreferRole = null) {
    if (explicitPreferRole) return explicitPreferRole;
    const np = normalizePosition(pos);
    const r = Math.random();
    if (np === '탱커1' || np === '탱커2') {
      return r < 0.52 ? 'TANK' : 'BRUISER';
    }
    if (np === '딜러1' || np === '딜러2') {
      if (r < 0.44) return 'MARKSMAN';
      if (r < 0.80) return 'ASSASSIN';
      return 'MAGE';
    }
    return r < 0.64 ? 'HEALER' : 'ENCHANTER';
  }

  function generatePositionMostHeroes(pos, explicitPreferRole = null, unlockedIds = null) {
    const allowed = getPosAllowedRoles(pos);
    const specRole = rollSpecialtyRoleForPos(pos, explicitPreferRole);
    const allPool = (Array.isArray(unlockedIds) && unlockedIds.length)
      ? D.HEROES.filter(h => unlockedIds.includes(h.id))
      : D.HEROES.filter(h => (D.INITIAL_HERO_IDS || []).includes(h.id));
    const basePool = allPool.length ? allPool : D.HEROES;

    const specPool = basePool.filter(h => (h.role === 'SUPPORT' ? 'HEALER' : h.role) === specRole);
    const posPool = basePool.filter(h => allowed.includes(h.role === 'SUPPORT' ? 'HEALER' : h.role));

    const chosen = [];
    const shuffledSpec = [...specPool].sort(() => Math.random() - 0.5);
    shuffledSpec.slice(0, 2).forEach(h => chosen.push(h.id));

    if (chosen.length < 2) {
      const restPos = [...posPool].filter(h => !chosen.includes(h.id)).sort(() => Math.random() - 0.5);
      restPos.slice(0, 2 - chosen.length).forEach(h => chosen.push(h.id));
    }
    if (chosen.length < 2) {
      const restAll = [...basePool].filter(h => !chosen.includes(h.id)).sort(() => Math.random() - 0.5);
      restAll.slice(0, 2 - chosen.length).forEach(h => chosen.push(h.id));
    }
    return chosen;
  }

  function getPlayerMostProfile(p) {
    const heroes = (p && Array.isArray(p.most) ? p.most : []).map(id => D.HERO_MAP[id]).filter(Boolean);
    const counts = {};
    heroes.forEach(h => {
      const r = h.role === 'SUPPORT' ? 'HEALER' : h.role;
      counts[r] = (counts[r] || 0) + 1;
    });
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const primaryRole = sorted[0] ? sorted[0][0] : getDefaultPreferRoleForPos(p ? p.pos : '딜러1');
    const META = {
      TANK:      { label: '🛡️ 정통 탱커형', short: '탱커선호', cls: 'bg-blue-500/20 text-blue-300 border-blue-500/40' },
      BRUISER:   { label: '🪓 돌격 투사형', short: '투사선호', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40' },
      MARKSMAN:  { label: '🏹 원딜 선호',   short: '원딜선호', cls: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40' },
      ASSASSIN:  { label: '🗡️ 근딜 선호',   short: '근딜선호', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
      MAGE:      { label: '🔮 메이지 선호', short: '메이지형', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' },
      HEALER:    { label: '💚 치유 힐러형', short: '힐러선호', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
      ENCHANTER: { label: '✨ CC 지원가형', short: '지원선호', cls: 'bg-teal-500/20 text-teal-300 border-teal-500/40' }
    };
    return {
      primaryRole,
      counts,
      ...(META[primaryRole] || META.MARKSMAN)
    };
  }

  function evaluateLineupMostBalance(fivePlayers) {
    const roles = (fivePlayers || []).slice(0, 5).map(p => getPlayerMostProfile(p).primaryRole);
    const cnt = { TANK: 0, BRUISER: 0, MARKSMAN: 0, ASSASSIN: 0, MAGE: 0, HEALER: 0, ENCHANTER: 0 };
    roles.forEach(r => { cnt[r] = (cnt[r] || 0) + 1; });
    const isDream = cnt.TANK >= 1 && cnt.BRUISER >= 1 && cnt.MARKSMAN >= 1 && cnt.ASSASSIN >= 1 && cnt.HEALER >= 1;
    const front = cnt.TANK + cnt.BRUISER;
    const deal = cnt.MARKSMAN + cnt.ASSASSIN + cnt.MAGE;
    const sup = cnt.HEALER + cnt.ENCHANTER;
    const warns = [];
    if (cnt.MARKSMAN >= 2) warns.push('원딜 모스트 중복');
    if (cnt.ASSASSIN >= 2) warns.push('근딜 모스트 중복');
    if (cnt.TANK >= 2) warns.push('정통탱커 중복');
    if (cnt.BRUISER >= 2) warns.push('투사 중복');
    if (sup === 0) warns.push('서포터 부재');
    if (isDream) {
      return {
        isDream: true,
        isStandard: true,
        cnt,
        warns,
        badge: '👑 황금 조합 예상 (실제 픽 충족 시 공/체 +6%)',
        cls: 'bg-amber-500/20 text-amber-300 border-amber-400/50'
      };
    }
    if (front >= 2 && deal >= 2 && sup >= 1) {
      return {
        isDream: false,
        isStandard: true,
        cnt,
        warns,
        badge: warns.length ? `⚖️ 정석 조합 예상 (픽 충족 시 +3% · ${warns[0]})` : '⚖️ 정석 조합 예상 (실제 픽 충족 시 공/체 +3%)',
        cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
      };
    }
    return {
      isDream: false,
      isStandard: false,
      cnt,
      warns,
      badge: `⚠️ 조합 불균형 (${warns[0] || '포지션 점검 필요'})`,
      cls: 'bg-rose-500/20 text-rose-300 border-rose-400/40'
    };
  }

  function selectBalancedStartersFromPool(pool) {
    if (!Array.isArray(pool) || pool.length <= 5) return [...(pool || [])];
    const usedIds = new Set();
    const pickBest = (posFilter, rolePrefs) => {
      for (const pref of rolePrefs) {
        const cands = pool
          .filter(p => !usedIds.has(p.id) && posFilter(p) && getPlayerMostProfile(p).primaryRole === pref)
          .sort((a, b) => b.ovr - a.ovr);
        if (cands[0]) {
          usedIds.add(cands[0].id);
          return cands[0];
        }
      }
      const fallback = pool
        .filter(p => !usedIds.has(p.id) && posFilter(p))
        .sort((a, b) => b.ovr - a.ovr)[0]
        || pool.filter(p => !usedIds.has(p.id)).sort((a, b) => b.ovr - a.ovr)[0];
      if (fallback) usedIds.add(fallback.id);
      return fallback;
    };

    const isTankPos = (p) => p.pos === '탱커1' || p.pos === '탱커2';
    const isDealPos = (p) => p.pos === '딜러1' || p.pos === '딜러2';
    const isSupPos  = (p) => p.pos === '서포터';

    const t1 = pickBest(isTankPos, ['TANK', 'BRUISER']);
    const t2 = pickBest(isTankPos, ['BRUISER', 'TANK']);
    const d1 = pickBest(isDealPos, ['MARKSMAN', 'MAGE', 'ASSASSIN']);
    const d2 = pickBest(isDealPos, ['ASSASSIN', 'MAGE', 'MARKSMAN']);
    const sp = pickBest(isSupPos,  ['HEALER', 'ENCHANTER']);
    return [t1, t2, d1, d2, sp].filter(Boolean);
  }

  function getAiTeamNeeds(aiTeam) {
    const posCounts = { '탱커1': 0, '탱커2': 0, '딜러1': 0, '딜러2': 0, '서포터': 0 };
    const bestByPos = {};
    aiTeam.roster.forEach(p => {
      const np = normalizePosition(p.pos);
      posCounts[np] = (posCounts[np] || 0) + 1;
      if (!bestByPos[np] || p.ovr > bestByPos[np].ovr) bestByPos[np] = p;
    });
    const starters = selectBalancedStartersFromPool(aiTeam.roster);
    const bal = evaluateLineupMostBalance(starters);

    let weakPos = '탱커1';
    let weakOvr = 999;
    D.POSITIONS.forEach((pos, idx) => {
      const sp = starters[idx] || bestByPos[pos];
      const ov = sp ? sp.ovr : 50;
      if (ov < weakOvr) { weakOvr = ov; weakPos = pos; }
    });

    let wantMostRole = getDefaultPreferRoleForPos(weakPos);
    if (bal.cnt.MARKSMAN >= 2 && bal.cnt.ASSASSIN === 0) {
      weakPos = '딜러2';
      wantMostRole = 'ASSASSIN';
    } else if (bal.cnt.ASSASSIN >= 2 && bal.cnt.MARKSMAN === 0) {
      weakPos = '딜러1';
      wantMostRole = 'MARKSMAN';
    } else if (bal.cnt.TANK >= 2 && bal.cnt.BRUISER === 0) {
      weakPos = '탱커2';
      wantMostRole = 'BRUISER';
    } else if (bal.cnt.BRUISER >= 2 && bal.cnt.TANK === 0) {
      weakPos = '탱커1';
      wantMostRole = 'TANK';
    } else if (bal.cnt.HEALER === 0) {
      weakPos = '서포터';
      wantMostRole = 'HEALER';
    }

    const wantsYouth = aiTeam.style === '스몰마켓' || aiTeam.style === '육성형';
    return {
      weakPos,
      weakOvr,
      wantMostRole,
      wantsYouth,
      posCounts,
      bestByPos
    };
  }

  const GAMER_TAGS_BASE = [
    'Kairo', 'Vexen', 'Soren', 'Riven', 'Zelion', 'Mirex', 'Talon', 'Nyx', 'Aether', 'Dusk',
    'Solis', 'Valkor', 'Jett', 'Haze', 'Zane', 'Bram', 'Orin', 'Kael', 'Ryze', 'Frost',
    'Blaze', 'Echo', 'Viper', 'Wraith', 'Onyx', 'Cronos', 'Lyra', 'Pyro', 'Luna', 'Zenith',
    'Cinder', 'Koda', 'Loki', 'Nova', 'Orion', 'Pulse', 'Shade', 'Thorn', 'Umbra', 'Volt',
    'Xeno', 'Yoru', 'Zero', 'Astra', 'Crest', 'Drift', 'Ember', 'Flint', 'Haven', 'Jade',
    'Kestrel', 'Lumen', 'Mirage', 'Nimbus', 'Phantom', 'Reign', 'Specter', 'Tempest', 'Zephyr', 'Valen',
    'Lucian', 'Zarek', 'Toren', 'Nolan', 'Ronan', 'Vesper', 'Kellan', 'Sylas', 'Rylan', 'Kieran',
    'Cassian', 'Alaric', 'Theron', 'Corin', 'Dax', 'Fenn', 'Idris', 'Jace', 'Kaelen', 'Maddox',
    'Nico', 'Pax', 'Remy', 'Stellan', 'Vance', 'Xander', 'Kaizen', 'Ryzen', 'Zenos', 'Kiros',
    'Moros', 'Nexis', 'Vortex', 'Aegis', 'Stryker', 'Chrono', 'Helios', 'Kratos', 'Raptor', 'Shogun',
    'Ronin', 'Asura', 'Raijin', 'Fujin', 'Kitsune', 'Orochi', 'Fenrir', 'Odin', 'Thor', 'Freya',
    'Baldur', 'Tyr', 'Skadi', 'Surt', 'Garm', 'Hati', 'Sion', 'Kira', 'Taro', 'Haru',
    'Ren', 'Shin', 'Kenji', 'Akira', 'Daiki', 'Sora', 'Kaito', 'Riku', 'Yuki', 'Noa',
    'Evan', 'Leon', 'Liam', 'Noah', 'Milo', 'Theo', 'Finn', 'Arlo', 'Ezra', 'Jude',
    'Levi', 'Asher', 'Caleb', 'Owen', 'Miles', 'Cole', 'Dean', 'Gabe', 'Luke', 'Zack',
    'Hyun', 'Minho', 'Jiwon', 'Taeho', 'Seojun', 'Doyoon', 'Siwoo', 'Hajun', 'Jiho', 'Gunwoo',
    'Eunwoo', 'Yohan', 'Subin', 'Jae', 'Sol', 'Baek', 'Ryu', 'Kai', 'Zed', 'Lux'
  ];

  const NICK_SYL_START = [
    'Ka', 'Ze', 'Ri', 'Ve', 'So', 'Lu', 'Ky', 'Mi', 'Ta', 'No',
    'Ra', 'Ar', 'El', 'Ha', 'Le', 'Si', 'Va', 'Xe', 'Yo', 'Ji',
    'Do', 'Se', 'Ko', 'Da', 'Re', 'Va', 'Zy', 'Kae', 'Rae', 'Sae',
    'Nae', 'Tae', 'Chae', 'Hae', 'Jae', 'Kra', 'Dra', 'Tra', 'Vra', 'Zra'
  ];

  const NICK_SYL_MID = [
    'len', 'ven', 'rik', 'lon', 'rel', 'ros', 'vak', 'rex', 'rion', 'lith',
    'nor', 'rix', 'renth', 'phos', 'phix', 'xor', 'ken', 'vik', 'ron', 'aris',
    'zar', 'mir', 'tor', 'lan', 'sen', 'den', 'win', 'jin', 'min', 'jun',
    'bin', 'hun', 'sol', 'han', 'yuk', 'kai', 'zen', 'nox', 'lux', 'pax'
  ];

  const NICK_SYL_END = ['', '', '', 'a', 'o', 'i', 'is', 'us', 'ex', 'os', 'en', 'on'];

  function collectActivePlayerNames(extraPool) {
    const used = new Set();
    if (typeof App !== 'undefined' && App.state) {
      (App.state.roster || []).forEach(p => used.add(p.name));
      (App.state.faPool || []).forEach(p => used.add(p.name));
      (App.state.aiTeams || []).forEach(t => (t.roster || []).forEach(p => used.add(p.name)));
      if (App.state.masters && App.state.masters.intlTeams) {
        App.state.masters.intlTeams.forEach(t => (t.roster || []).forEach(p => used.add(p.name)));
      }
    }
    if (App && App.auction && App.auction.player) used.add(App.auction.player.name);
    if (Array.isArray(extraPool)) {
      // extraPool contains available names; do not add to used
    } else if (extraPool instanceof Set) {
      extraPool.forEach(n => used.add(n));
    }
    return used;
  }

  function generateRandomPlayerName(usedSet = null, namePool = null) {
    const used = usedSet instanceof Set ? usedSet : collectActivePlayerNames(namePool);
    // 50% 확률로 기존 풀/큐레이팅 닉네임, 50% 확률로 음절 조합 무작위 닉네임 생성 (절대 Pro+숫자 미사용)
    const usePoolFirst = Array.isArray(namePool) && namePool.length > 0 && Math.random() < 0.55;
    if (usePoolFirst) {
      while (namePool.length > 0) {
        const cand = namePool.pop();
        if (cand && !/^Pro\d+$/i.test(cand) && !used.has(cand)) {
          used.add(cand);
          return cand;
        }
      }
    }
    const allPresets = [...GAMER_TAGS_BASE, ...((D && Array.isArray(D.PRO_NAMES)) ? D.PRO_NAMES.filter(n => !/^\d+$/.test(n)) : [])];
    for (let attempt = 0; attempt < 80; attempt++) {
      let cand = '';
      if (attempt < 25 && Math.random() < 0.45) {
        cand = pick(allPresets);
      } else {
        const s1 = pick(NICK_SYL_START);
        const s2 = pick(NICK_SYL_MID);
        const s3 = (s1.length + s2.length <= 5 && Math.random() < 0.35) ? pick(NICK_SYL_END) : '';
        cand = s1 + s2 + s3;
      }
      if (cand && cand.length >= 3 && cand.length <= 10 && !used.has(cand)) {
        used.add(cand);
        return cand;
      }
    }
    return pick(NICK_SYL_START) + pick(NICK_SYL_MID) + pick(['x', 'z', 'k', 'r', 'n']);
  }

  function createPlayer(namePool, pos, minOvr, maxOvr, ageMin = 18, ageMax = 25, contract = 1, preferRole = null) {
    const normPos = normalizePosition(pos);
    const name = generateRandomPlayerName(null, namePool);
    const age = rand(ageMin, ageMax);
    const mech = clamp(rand(minOvr - 4, maxOvr + 4),45,99);
    const macro = clamp(rand(minOvr - 4, maxOvr + 4),45,99);
    const team = clamp(rand(minOvr - 4, maxOvr + 4),45,99);
    const ovr = Math.round((mech + macro + team) / 3);
    const bonusPot = age <= 20 ? rand(10, 26) : (age <= 23 ? rand(4, 15) : rand(0, 6));
    const maxMech = clamp(mech + rand(Math.floor(bonusPot * 0.6), bonusPot + 4), mech, 99);
    const maxMacro = clamp(macro + rand(Math.floor(bonusPot * 0.6), bonusPot + 4), macro, 99);
    const maxTeam = clamp(team + rand(Math.floor(bonusPot * 0.6), bonusPot + 4), team, 99);
    const pot = Math.round((maxMech + maxMacro + maxTeam) / 3);
    const unlockedIds = (typeof App !== 'undefined' && App.state && App.state.unlockedHeroes) ? App.state.unlockedHeroes : (D.INITIAL_HERO_IDS || []);
    const heroIds = generatePositionMostHeroes(normPos, preferRole, unlockedIds);
    return preparePlayer({
      id: H.unique(App.state,'p_' + Math.random().toString(36).slice(2, 9)),
      name,
      pos: normPos,
      age,
      mech: clamp(mech, 45, 99),
      macro: clamp(macro, 45, 99),
      team: clamp(team, 45, 99),
      ovr: clamp(ovr, 45, 99),
      maxMech, maxMacro, maxTeam,
      pot: clamp(pot, ovr, 99),
      
      most: heroIds,
      cond: rand(82, 98),
      salary: calcMarketSalary(ovr, pot),
      contract,
      scouted: false,
      acadExp: 0,
      acadGames: 0,
      acadWins: 0
    },new Set(unlockedIds),true);
  }

  function createProspectForTeam(namePool, pos, tier) {
    // tier: 'big' (3~4명, A~S급), 'mid' (2~3명, B~S급), 'small' (1~2명, B~A급)
    const minOvr = tier === 'big' ? 61 : (tier === 'mid' ? 58 : 55);
    const maxOvr = tier === 'big' ? 68 : (tier === 'mid' ? 65 : 62);
    const p = createPlayer(namePool, pos, minOvr, maxOvr, 18, 20, rand(2, 3));
    const potFloor = tier === 'big' ? rand(86, 95) : (tier === 'mid' ? rand(81, 92) : rand(78, 88));
    p.maxMech = clamp(Math.max(p.maxMech, potFloor + rand(-2, 3)), p.mech, 99);
    p.maxMacro = clamp(Math.max(p.maxMacro, potFloor + rand(-2, 3)), p.macro, 99);
    p.maxTeam = clamp(Math.max(p.maxTeam, potFloor + rand(-2, 3)), p.team, 99);
    p.pot = Math.round((p.maxMech + p.maxMacro + p.maxTeam) / 3);
    p.salary = calcMarketSalary(p.ovr, p.pot, p);
    return p;
  }

  const MAX_FACILITY_LV = 10;
  const MAX_FIRST_TEAM = 7;   // 1군 정원: 주전 5명 + 벤치 최대 2명
  const MAX_ACADEMY_TEAM = 7; // 아카데미 2군 정원: 최대 7명

  function calcAcademySalary(p) {
    return Math.max(50, Math.round((p.salary * 0.5) / 5) * 5);
  }

  const COACH_TACTICS = {
    balanced: {
      key: 'balanced',
      name: '⚖️ 표준 밸런스',
      shortName: '⚖️ 표준 밸런스',
      badgeCls: 'bg-sky-500/20 text-sky-300 border-sky-400/50',
      summary: '전 능력치 +2% · 상황별 표준 AI 판단',
      detail: '공격력·최대 체력 +2% 균형 보정. 라인전·오브젝트·한타를 상황에 맞춰 유연하게 수행합니다.',
      hpMult: 1.02, atkMult: 1.02, spdMult: 1.0, structMult: 1.0, objMult: 1.0, healMult: 1.0, expMult: 1.0, lateAtkMult: 1.0,
      preferRoles: [], preferStyles: []
    },
    blitz: {
      key: 'blitz',
      name: '⚡ 초반 속공 다이브',
      shortName: '⚡ 초반 속공',
      badgeCls: 'bg-rose-500/20 text-rose-300 border-rose-400/50',
      summary: '공격 +9% · 이속 +8% · 포탑 피해 +12% (체력 -4%)',
      detail: '전투 시작 후 75초간 초공격적 교전 AI로 적을 몰아붙여 초반 스노우볼을 굴립니다. 돌진형·암살자 조합에 최적.',
      hpMult: 0.96, atkMult: 1.09, spdMult: 1.08, structMult: 1.12, objMult: 1.0, healMult: 1.0, expMult: 1.0, lateAtkMult: 1.0,
      preferRoles: ['ASSASSIN', 'BRUISER'], preferStyles: ['돌진형']
    },
    teamfight: {
      key: 'teamfight',
      name: '🛡️ 5인 한타 집중',
      shortName: '🛡️ 한타 집중',
      badgeCls: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/50',
      summary: '최대 체력 +11% · 힐/보호막 +15% (이속 -3%)',
      detail: '아군이 적극적인 한타 이니시와 집결 교전을 펼치며 유지력을 극대화합니다. 탱커·서포터·메이지 한타 조합에 최적.',
      hpMult: 1.11, atkMult: 1.01, spdMult: 0.97, structMult: 1.0, objMult: 1.0, healMult: 1.15, expMult: 1.0, lateAtkMult: 1.0,
      preferRoles: ['TANK', 'HEALER', 'ENCHANTER', 'MAGE'], preferStyles: ['한타형']
    },
    split: {
      key: 'split',
      name: '🏃 사이드 라인 압박',
      shortName: '🏃 사이드 압박',
      badgeCls: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
      summary: '이속 +10% · 구조물 피해 +16% (체력 -3%)',
      detail: '상단과 하단 1쌍이 교전과 중간 몬스터 사냥을 병행하며 사이드 포탑 철거를 적극 노립니다. 기동력·투사·원거리딜러 조합에 최적.',
      hpMult: 0.97, atkMult: 1.03, spdMult: 1.10, structMult: 1.16, objMult: 1.0, healMult: 1.0, expMult: 1.03, lateAtkMult: 1.0,
      preferRoles: ['BRUISER', 'ASSASSIN', 'MARKSMAN'], preferStyles: ['운영형']
    },
    objective: {
      key: 'objective',
      name: '◈ 오브젝트·캠프 장악',
      shortName: '◈ 오브젝트 장악',
      badgeCls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50',
      summary: '경험치 +12% · 캠프/제단/보스 피해 +22%',
      detail: '중간 몬스터·중앙 제단·화염 성소 처치 속도가 빨라지고 오브젝트 출현 시 5인 전원이 최우선 집결해 성물/드래곤 버프를 독점합니다.',
      hpMult: 1.02, atkMult: 1.02, spdMult: 1.04, structMult: 1.0, objMult: 1.22, healMult: 1.0, expMult: 1.12, lateAtkMult: 1.0,
      preferRoles: ['BRUISER', 'MAGE', 'HEALER', 'ENCHANTER'], preferStyles: ['운영형', '포킹형']
    },
    fortress: {
      key: 'fortress',
      name: '🏰 수성 역습 왕귀',
      shortName: '🏰 수성 왕귀',
      badgeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
      summary: '체력 +8% · 60초 이후 공격력 +12% 각성',
      detail: '초반에는 무리한 추격을 자제하고 아군 진영에서 버티다가, 경기 중반(60초) 이후 폭발적인 화력 각성으로 역전합니다.',
      hpMult: 1.08, atkMult: 0.98, spdMult: 1.0, structMult: 1.04, objMult: 1.0, healMult: 1.06, expMult: 1.05, lateAtkMult: 1.12,
      preferRoles: ['MARKSMAN', 'MAGE', 'TANK'], preferStyles: ['포킹형', '한타형']
    }
  };
  const DIFFICULTIES = {
    normal: {
      key: 'normal',
      label: '🟢 보통 (NORMAL)',
      shortLabel: '🟢 보통',
      badgeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
      desc: 'AI 주간 훈련·FA 보강 · 국제전 시즌당 OVR +1.3 상승 · 주전 샐러리캡 2,800만(사치세 50%)',
      aiStartBonus: 0,
      aiWeeklyGrowChance: 0.42,
      aiSeasonGrow: [2, 4],
      aiVetGrowChance: 0.35,
      mastersScalePerSeason: 1.3,
      playerGrowBase: 0.14,
      playerTrainStep: 0.045,
      highOvrThreshold: 80,
      salaryCap: 2800,
      luxuryTaxRate: 0.50,
      aiMostPickChance: 0.65,
      aiTargetBanChance: 0.80,
      winStreakPenaltyStart: 4,
      renewalStarMarkup: 1.05
    },
    legend: {
      key: 'legend',
      label: '🔴 전설 (LEGEND)',
      shortLabel: '🔴 전설',
      badgeCls: 'bg-rose-500/20 text-rose-300 border-rose-400/50',
      desc: 'AI 초기 +4 OVR · AI 집중 성장·적극 영입 · 국제전 시즌당 +2.1 · 샐러리캡 2,300만(사치세 100%)',
      aiStartBonus: 4,
      aiWeeklyGrowChance: 0.65,
      aiSeasonGrow: [3, 5],
      aiVetGrowChance: 0.55,
      mastersScalePerSeason: 2.1,
      playerGrowBase: 0.10,
      playerTrainStep: 0.035,
      highOvrThreshold: 78,
      salaryCap: 2300,
      luxuryTaxRate: 1.00,
      aiMostPickChance: 0.88,
      aiTargetBanChance: 0.92,
      winStreakPenaltyStart: 3,
      renewalStarMarkup: 1.15
    }
  };
  const levels=['easy','normal','hard','legend'];
  DIFFICULTIES.easy={...DIFFICULTIES.normal,key:'easy',label:'🔵 쉬움',shortLabel:'🔵 쉬움',aiWeeklyGrowChance:.26,
    aiSeasonGrow:[1,3],playerGrowBase:.22,salaryCap:3300,aiTargetBanChance:.6,mastersScalePerSeason:1};
  DIFFICULTIES.hard={...DIFFICULTIES.legend,key:'hard',label:'🟠 어려움',shortLabel:'🟠 어려움',aiWeeklyGrowChance:.53,
    aiSeasonGrow:[2,5],playerGrowBase:.12,salaryCap:2550,aiTargetBanChance:.88,mastersScalePerSeason:1.7};
  const setup=[
    [-9,14,.05,.3,'선수 성장 우대 · 여유로운 샐러리캡'],
    [0,10,.15,.45,'균형 잡힌 운영 · 기본 훈련 중심'],
    [2,7,.45,.65,'조합과 상성을 고려한 밴픽 · 적극적인 훈련과 영입'],
    [6,4,.65,.85,'높은 선수단 전력 · 집중 육성 및 전술 최적화']
  ];
  levels.forEach((key,i)=>{
    const [aiStartBonus,noise,focus,recruit,desc]=setup[i];
    Object.assign(DIFFICULTIES[key],{aiStartBonus,noise,focus,recruit,desc,level:i});
  });
  const FACILITIES=C.keys.map((key,i)=>({key,name:['🏋️','🧪','🛋️','🏥','📊','🌱','🔍','📣'][i]+' '+C.names[key]}));








  const SPONSOR_BRANDS = [
    { brand: '테크기어 코리아',     type: '안정형',   tag: '고정 지원 특화', wMult: 1.32, bMult: 0.55, streakMult: 0,   fanMult: 0 },
    { brand: '한빛 금융그룹',       type: '안정형',   tag: '장기 안정 계약', wMult: 1.28, bMult: 0.62, streakMult: 0,   fanMult: 0.5 },
    { brand: '네온 에너지 드링크',  type: '밸런스형', tag: '공수 균형 후원', wMult: 1.00, bMult: 1.00, streakMult: 0.5, fanMult: 0.5 },
    { brand: '클라우드 나인랩',     type: '밸런스형', tag: '스플릿 표준형',  wMult: 1.05, bMult: 0.95, streakMult: 0.5, fanMult: 0.5 },
    { brand: '하이퍼 게이밍 기어',  type: '성과형',   tag: '승리 인센티브',  wMult: 0.62, bMult: 1.65, streakMult: 1.0, fanMult: 0 },
    { brand: '볼트 오버클럭',       type: '성과형',   tag: '하이리스크 고수익', wMult: 0.52, bMult: 1.85, streakMult: 1.2, fanMult: 0 },
    { brand: '스타라이트 엔터',     type: '팬덤형',   tag: '팬덤 비례 보너스', wMult: 0.85, bMult: 0.85, streakMult: 0,   fanMult: 2.2 },
    { brand: '아레나 스트리밍 TV',  type: '팬덤형',   tag: '시청률 흥행 보너스', wMult: 0.80, bMult: 0.95, streakMult: 0.5, fanMult: 2.0 },
    { brand: '타이탄 아머 PC',      type: '연승형',   tag: '연승 스트릭 폭증', wMult: 0.78, bMult: 1.15, streakMult: 2.4, fanMult: 0 },
    { brand: '제니스 항공',         type: '챔피언형', tag: '상위권 프리미엄', wMult: 0.92, bMult: 1.35, streakMult: 1.0, fanMult: 1.0 }
  ];

  const App = {
    state: null,
    draft: null,
    auction: null,
    renewal: null,
    swapSourceId: null,
    transferTab: 'trade',
    trade: { aiTeamId: null, myPlayerId: null, aiPlayerId: null, cash: 0 },

    init() {
      if (!this.load()) {
        this.newGame(false);
      }
      this.renderAll();
      if(this.state.league?.pending){
        // Restored batches finish the pending transaction before asking to continue.
        if(this.state.league.pending.batch&&this.state.run762)this.state.run762.halt=true;
        return League.resume()
      }
      if(this.state.book.farewell?.length)this.farewell();
    },

    saveLocked: false,

    showSaveWarning(message) {
      const warning = document.getElementById('save-warning');
      if (!warning) return;
      warning.textContent = message;
      warning.hidden = !message;
    },

    save() {
      if (this.saveLocked) return false;
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
      } catch (e) {
        this.showSaveWarning('저장 실패 · 최근 진행 상황이 저장되지 않았습니다. 브라우저 저장 공간과 권한을 확인하세요.');
        return false;
      }
      this.showSaveWarning('');
      return true;
    },

    load() {
      try {
        const raw = this.import76 ?? localStorage.getItem(SAVE_KEY);
        if (raw === null) return false;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed?.roster) || !Array.isArray(parsed.aiTeams)) {
          throw new Error("Invalid save data");
        }
        if(!Number.isFinite(parsed.money)||parsed.roster.length<5||!Number.isInteger(parsed.week)||!Number.isInteger(parsed.season))
          throw new Error("Incomplete save data");
        if (!Number.isFinite(parsed.reserveFloor)) parsed.reserveFloor = Math.max(100000, parsed.money || 0);
        if (!parsed.facilities) parsed.facilities = { train: 1, analyst: 1, scout: 1, lounge: 1, marketing: 1, medical: 1 };
        if (!parsed.facilities.marketing) parsed.facilities.marketing = 1;
        if (!parsed.facilities.medical) parsed.facilities.medical = 1;
        if (typeof parsed.fanBase !== 'number') parsed.fanBase = 100;
        if (typeof parsed.winStreak !== 'number') parsed.winStreak = 0;
        if (typeof parsed.activityDoneWeek !== 'number') parsed.activityDoneWeek = 0;
        if (!parsed.phase) parsed.phase = parsed.week > REG_WEEKS ? 'transfer' : 'regular';
        if (!parsed.trophies) parsed.trophies = { league: 0, masters: 0, history: [] };
        if (typeof parsed.auctionDoneSeason !== 'number') parsed.auctionDoneSeason = 0;
        if (!Array.isArray(parsed.incomingTrades)) parsed.incomingTrades = [];
        if (!levels.includes(parsed.difficulty)) parsed.difficulty = 'normal';
        if (Array.isArray(parsed.faPool)) {
          const seenLoad = new Set([
            ...(parsed.roster || []).map(p => p.name),
            ...(parsed.aiTeams || []).flatMap(t => (t.roster || []).map(p => p.name))
          ]);
          parsed.faPool.forEach(fp => {
            if (!fp.name || /^Pro\d+$/i.test(fp.name)) {
              fp.name = generateRandomPlayerName(seenLoad);
            } else {
              seenLoad.add(fp.name);
            }
          });
        }

        // 구버전 포지션(TOP/JGL/MID/ADC/SUP) -> 신규 포지션(탱커1/탱커2/딜러1/딜러2/서포터) 및 모스트 자동 정비
        const migratePlayerList = (list, alignStarters = false) => {
          if (!Array.isArray(list)) return;
          list.forEach((p, idx) => {
            p.pos = normalizePosition(p.pos);
            const allowed = getPosAllowedRoles(p.pos);
            // Preserve valid v70 role preferences even when only one hero is listed.
            if (Array.isArray(p.most) && p.most.length && p.most.every(id=>D.HERO_MAP[id])) return;
            const validMost = (p.most || []).filter(id => {
              const h = D.HERO_MAP[id];
              if (!h) return false;
              const r = h.role === 'SUPPORT' ? 'HEALER' : h.role;
              return allowed.includes(r);
            });
            if (validMost.length < 2) {
              const pref = alignStarters && idx < 5 ? getDefaultPreferRoleForPos(D.POSITIONS[idx]) : null;
              p.most = generatePositionMostHeroes(p.pos, pref, parsed.unlockedHeroes);
            } else {
              p.most = validMost;
            }
          });
        };
        migratePlayerList(parsed.roster, true);
        migratePlayerList(parsed.academyRoster, false);
        migratePlayerList(parsed.faPool, false);
        (parsed.aiTeams || []).forEach(t => migratePlayerList(t.roster, true));
        if (parsed.masters && Array.isArray(parsed.masters.intlTeams)) {
          parsed.masters.intlTeams.forEach(t => migratePlayerList(t.roster, true));
        }

        // 6팀 구버전 세이브 -> 10팀 자동 마이그레이션 & 유망주 보충
        const existingIds = new Set(parsed.aiTeams.map(t => t.id));
        const usedNames = new Set([
          ...parsed.roster.map(p => p.name),
          ...(parsed.faPool || []).map(p => p.name),
          ...parsed.aiTeams.flatMap(t => t.roster.map(p => p.name))
        ]);
        const namePool = D.PRO_NAMES.filter(n => !usedNames.has(n)).sort(() => Math.random() - 0.5);
        if(parsed.care)Care.validate(parsed.care);
        if(parsed.watch762!=null&&(!Array.isArray(parsed.watch762)||parsed.watch762.some(x=>!x||typeof x.id!=='string'||!Number.isFinite(x.fee))||new Set(parsed.watch762.map(x=>x.id)).size!==parsed.watch762.length))throw Error('관심 목록 손상');
        if(parsed.run762!=null&&(!Array.isArray(parsed.run762.checks)||!Number.isInteger(parsed.run762.to)||parsed.run762.to>18||parsed.run762.to<1))throw Error('경기 진행 범위 손상');
        if(parsed.logs762!=null&&!Array.isArray(parsed.logs762))throw Error('누적 보고서 손상');
        for(const log of [...(parsed.logs762||[]),...(parsed.log762?[parsed.log762]:[])]){
          if(!log?.year||!log.players||!log.coaches||Object.values(log.players).some(x=>!x?.g||log===parsed.log762&&!x.base))throw Error('훈련 기록 손상')
        }
        if(parsed.league)League.validate(parsed); else {
        let addedTeam = false;
        D.AI_TEAMS.forEach((t, idx) => {
          if (!existingIds.has(t.id)) {
            const tier = idx < 3 ? 'big' : (idx < 7 ? 'mid' : 'small');
            const base = tier === 'big' ? 74 : (tier === 'mid' ? 69 : 65);
            const members = D.POSITIONS.map(pos => createPlayer(namePool, pos, base - 3, base + 4, 19, 26, 2, getDefaultPreferRoleForPos(pos)));
            const pCnt = tier === 'big' ? rand(3, 4) : (tier === 'mid' ? rand(2, 3) : rand(1, 2));
            for (let k = 0; k < pCnt; k++) members.push(createProspectForTeam(namePool, D.POSITIONS[(idx + k) % 5], tier));
            parsed.aiTeams.push({
              id: t.id, name: t.name, style: t.style, budget: t.budget,
              maxBidRatio: t.maxBidRatio, color: t.color, badge: t.badge,
              wins: 0, losses: 0, roster: members
            });
            addedTeam = true;
          }
        });
        parsed.aiTeams.forEach((t, idx) => {
          if (t.roster.length <= 5) {
            const tier = t.budget >= 16000 ? 'big' : (t.budget >= 11000 ? 'mid' : 'small');
            const pCnt = tier === 'big' ? rand(3, 4) : (tier === 'mid' ? rand(2, 3) : rand(1, 2));
            for (let k = 0; k < pCnt; k++) t.roster.push(createProspectForTeam(namePool, D.POSITIONS[(idx + k) % 5], tier));
          }
        });
        if (addedTeam || !parsed.schedule || parsed.schedule.length !== REG_WEEKS) {
          parsed.schedule = this.buildSchedule(parsed.aiTeams);
          if (parsed.week > REG_WEEKS && parsed.phase === 'regular') parsed.week = REG_WEEKS;
        }
        }
        if (!Array.isArray(parsed.unlockedHeroes) || !parsed.unlockedHeroes.length) {
          const baseSet = new Set(D.INITIAL_HERO_IDS || D.HEROES.slice(0, 16).map(h => h.id));
          parsed.roster.forEach(p => (p.most || []).forEach(id => { if (D.HERO_MAP[id]) baseSet.add(id); }));
          parsed.unlockedHeroes = [...baseSet];
        }
        if (!parsed.rolePoolV67) {
          const ids = new Set(parsed.unlockedHeroes);
          ['seraphine', 'solaris', 'lumi', 'sylph', 'orion'].forEach(id => ids.add(id));
          parsed.unlockedHeroes = [...ids];
          parsed.rolePoolV67 = true;
        }
        if (!parsed.heroStats) parsed.heroStats = {};
        if (!parsed.heroPatches) parsed.heroPatches = {};
        if (!Array.isArray(parsed.patchNotes)) parsed.patchNotes = [];
        if (!parsed.seasonPlayerStats) parsed.seasonPlayerStats = {};
        if (!parsed.seasonHeroStats) parsed.seasonHeroStats = {};
        if (parsed.playoff && parsed.playoff.final && !parsed.playoff.final.bo) {
          parsed.playoff.final.bo = 3;
          parsed.playoff.final.scoreA = parsed.playoff.final.scoreA || 0;
          parsed.playoff.final.scoreB = parsed.playoff.final.scoreB || 0;
          parsed.playoff.final.games = parsed.playoff.final.games || [];
        }
        if (parsed.masters && parsed.masters.final && !parsed.masters.final.bo) {
          parsed.masters.final.bo = 3;
          parsed.masters.final.scoreA = parsed.masters.final.scoreA || 0;
          parsed.masters.final.scoreB = parsed.masters.final.scoreB || 0;
          parsed.masters.final.games = parsed.masters.final.games || [];
        }
        C.init(parsed);        initializePlayers(parsed); H.init(parsed,true);
        parsed.autoCare=parsed.autoCare===true;
        this.state = parsed; this.auction=parsed.pendingAuction||null;
        if (parsed.renewalState && parsed.renewalState.season === parsed.season) {
          this.renewal = parsed.renewalState;
        }
        if (!Array.isArray(this.state.sponsorOffers) || !this.state.sponsorOffers.length) {
          this.state.sponsorOffers = this.generateSeasonSponsors();
        }
        if (!this.state.activeSponsor || this.state.activeSponsor.season !== this.state.season) {
          const found = this.state.sponsorOffers.find(s => s.id === this.state.sponsorId) || this.state.sponsorOffers[0];
          this.state.activeSponsor = { ...found, season: this.state.season };
          this.state.sponsorId = found.id;
        }
        if (!Array.isArray(this.state.academyRoster)) this.state.academyRoster = [];
        if (!this.state.academyRecord) this.state.academyRecord = { wins: 0, losses: 0, lastLog: '' };
        if (!this.state.coachTactic || !COACH_TACTICS[this.state.coachTactic]) this.state.coachTactic = 'balanced';
        // 1군 정원(7명) 초과 인원은 아카데미 2군(최대 7명)으로 자동 이관
        while (this.state.roster.length > MAX_FIRST_TEAM && this.state.academyRoster.length < MAX_ACADEMY_TEAM) {
          this.state.academyRoster.push(this.state.roster.pop());
        }
        [...this.state.roster, ...this.state.academyRoster].forEach(p => {
          if (typeof p.acadExp !== 'number') p.acadExp = 0;
          if (typeof p.acadGames !== 'number') p.acadGames = 0;
          if (typeof p.acadWins !== 'number') p.acadWins = 0;
        });
        const pending=parsed.league?.pending;
        if(pending){
          const cur=this.getCurrentWeekMatch(),r=pending.res;
          if(r?(!cur||cur.myMatch.winner||r.matchKey!==matchKey(parsed,cur)||parsed.lastMasteryMatch===r.matchKey||
            r.units?.length!==10||new Set(r.units.map(x=>x.playerId)).size!==10||!pending.dr||
            r.units.some(x=>!D.HERO_MAP[x.heroId]||!(x.team==='blue'?parsed.roster.slice(0,5):cur.opponent.roster).some(p=>p.id===x.playerId)))
            :(parsed.phase!=='regular'||parsed.week!==19))throw Error('정산 시점 불일치')
        }
        this.applyHeroPatches();
        return true;
      } catch (e) {
        // init() starts a temporary game on failure. Keep all autosaves disabled.
        this.saveLocked = true;
        this.showSaveWarning('기존 저장 데이터를 읽지 못했습니다. 원본 보호를 위해 임시 게임은 저장되지 않습니다. 브라우저 권한을 확인한 뒤 새로고침하세요.');
        return false;
      }
    },

    getMyTeamName() {
      const raw = (this.state && this.state.teamName) ? String(this.state.teamName).trim() : 'BLUE STORM';
      return (raw || 'BLUE STORM').replace(/[<>&"]/g, '');
    },

    getDifficulty() {
      return levels.includes(this.state?.difficulty)?this.state.difficulty:'normal';
    },

    getDiffConfig() {
      return DIFFICULTIES[this.getDifficulty()];
    },

    openDifficultyModal() {
      const cur = this.getDifficulty();
      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-amber-300">🔥 리그 난이도 설정</h3>
            <p class="text-xs text-slate-400">초기 자금과 선수단은 새 게임에서만 적용됩니다. 진행 중에는 운영 규칙이 바뀝니다.</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-2.5 text-xs">
          ${levels.map(key => {
            const d = DIFFICULTIES[key];
            const active = cur === key;
            return `
              <div class="p-3 rounded-xl border ${active ? (key === 'legend' ? 'bg-rose-950/45 border-rose-400' : 'bg-emerald-950/45 border-emerald-400') : 'bg-slate-900/85 border-slate-800'} space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-extrabold text-sm text-white">${d.label}</span>
                  <span class="text-[10px] px-2 py-0.5 rounded-full border font-extrabold ${d.badgeCls}">${active ? '✓ 현재 적용 중' : '선택 가능'}</span>
                </div>
                <p class="text-slate-300 leading-relaxed">${d.desc}</p>
                <div class="grid grid-cols-2 gap-1.5 pt-1 text-[11px] text-slate-300">
                  <div class="bg-slate-950/70 rounded px-2 py-1">📈 AI 주간 성장률: <b>${Math.round(d.aiWeeklyGrowChance * 100)}%</b></div>
                  <div class="bg-slate-950/70 rounded px-2 py-1">🌍 국제전 상승폭: <b>+${d.mastersScalePerSeason} OVR/시즌</b></div>
                  <div class="bg-slate-950/70 rounded px-2 py-1">⚖️ 주전 샐러리캡: <b>${formatKRW(d.salaryCap)}</b></div>
                  <div class="bg-slate-950/70 rounded px-2 py-1">💸 초과 사치세율: <b>${Math.round(d.luxuryTaxRate * 100)}%</b></div>
                </div>
                ${!active ? `
                  <button onclick="window.App.setDifficulty('${key}')" class="btn w-full mt-1 py-2 rounded-lg ${key === 'legend' ? 'bg-rose-600 hover:bg-rose-500' : 'bg-emerald-600 hover:bg-emerald-500'} text-white font-extrabold">
                    ${d.label} 난이도로 변경하기
                  </button>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `, 'difficulty_modal');
    },

    setDifficulty(key) {
      if (!levels.includes(key)) return;
      this.state.difficulty = key;
      this.save();
      this.renderAll();
      this.openDifficultyModal();
      this.toast(`🔥 난이도가 [${DIFFICULTIES[key].label}]로 변경되었습니다!`);
    },

    openNewGameModal() {
      const curName = this.getMyTeamName();
      if (!this._ngPreset) this._ngPreset = 'balanced';
      if (!this._ngDiff) this._ngDiff = this.getDifficulty();
      if (!this._ngTeamName) this._ngTeamName = curName;
      const preset = this._ngPreset;
      const diffKey = this._ngDiff;
      const presets = [
        {
          id: 'balanced',
          title: '⚖️ 밸런스 구단 (기본)',
          desc: '주전 평균 OVR ~'+(71-[0,0,5,14][this._ngTier||3])+' · 벤치 1명과 아카데미 3명',
          badge: '추천'
        },
        {
          id: 'youth',
          title: '🌱 유망주 육성형',
          desc: '주전 평균 OVR ~'+(67-[0,0,5,14][this._ngTier||3])+' · S~A급 고포텐(최대 90+) 아카데미 신예 5명',
          badge: '육성'
        },
        {
          id: 'rich',
          title: '💰 빅마켓 재벌 구단',
          desc: '주전 평균 OVR ~'+(68-[0,0,5,14][this._ngTier||3])+' · 시설 투자 첫 5회 30% 할인',
          badge: '자금'
        }
      ];
      const nameSamples = ['BLUE STORM', 'SEOUL TITANS', 'APEX LEGENDS', 'RED PHANTOM', 'SKY DRAGONS'];

      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-rose-300">🔄 새 게임 시작</h3>
            <p class="text-xs text-slate-400">현재 시즌 데이터를 초기화하고 시즌 1부터 새롭게 시작합니다.</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-3 text-xs">
          <div class="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200">
            ⚠️ 새 게임을 시작하면 현재 진행 중인 <b>시즌 ${this.state ? this.state.season : 1} (${curName})</b> 기록과 로스터가 초기화됩니다.
          </div>

          <div class="space-y-1.5">
            <label class="block font-extrabold text-sky-300">🏷️ 구단 이름 설정</label>
            <input id="ng-team-input" type="text" maxlength="18" value="${this._ngTeamName.replace(/"/g, '&quot;')}"
              oninput="window.App._ngTeamName = this.value"
              placeholder="구단 이름을 입력하세요"
              class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-sky-400 outline-none text-sm font-extrabold text-white" />
            <div class="flex flex-wrap gap-1.5 pt-0.5">
              ${nameSamples.map(nm => `
                <button type="button" onclick="window.App._ngTeamName='${nm}'; document.getElementById('ng-team-input').value='${nm}'"
                  class="btn px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200">${nm}</button>
              `).join('')}
            </div>
          </div>

          ${League.selector(this._ngTier||3)}
          <div class="space-y-1.5">
            <div class="font-extrabold text-amber-300">🔥 난이도 선택</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${levels.map(dk => {
                const df = DIFFICULTIES[dk];
                const sel = diffKey === dk;
                return `
                  <button type="button" onclick="window.App._ngDiff='${dk}'; window.App.openNewGameModal()"
                    class="btn p-2.5 rounded-xl border text-left transition ${sel ? (dk === 'legend' ? 'bg-rose-950/65 border-rose-400 ring-1 ring-rose-400' : 'bg-emerald-950/65 border-emerald-400 ring-1 ring-emerald-400') : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'}">
                    <div class="flex items-center justify-between gap-1">
                      <span class="font-extrabold text-xs text-white">${df.label}</span>
                      <span class="text-[9px] px-1.5 py-0.5 rounded-full font-extrabold ${sel ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${sel ? '✓ 선택' : (dk === 'normal' ? '기본' : '선택')}</span>
                    </div>
                    <div class="text-[11px] text-slate-300 mt-1 leading-snug">개막 ${formatKRW(League.cash(this._ngTier||3,dk))} · ${df.desc}</div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="space-y-1.5">
            <div class="font-extrabold text-emerald-300">🎯 시작 구단 컨셉 선택</div>
            ${presets.map(pr => {
              const sel = preset === pr.id;
              return `
                <button type="button" onclick="window.App._ngPreset='${pr.id}'; window.App.openNewGameModal()"
                  class="btn w-full p-3 rounded-xl border text-left transition ${sel ? 'bg-sky-950/60 border-sky-400 ring-1 ring-sky-400' : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'}">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-extrabold text-sm text-white">${pr.title}</span>
                    <span class="text-[10px] px-2 py-0.5 rounded-full font-extrabold ${sel ? 'bg-sky-500 text-white' : 'bg-slate-800 text-slate-300'}">${sel ? '✓ 선택됨' : pr.badge}</span>
                  </div>
                  <div class="text-xs text-slate-300 mt-1">${pr.desc}</div>
                </button>
              `;
            }).join('')}
          </div>

          <div class="pt-1 grid grid-cols-3 gap-2">
            <button type="button" onclick="window.App.closeModal()" class="btn py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs">취소</button>
            <button type="button" onclick="window.App.startNewGameFromModal()" class="btn col-span-2 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white font-extrabold text-sm shadow-lg">
              🚀 새 게임 시작하기
            </button>
          </div>
        </div>
      `, 'new_game_modal');
    },

    startNewGameFromModal() {
      if (this.saveLocked) {
        if (!window.confirm('읽지 못한 기존 저장 데이터를 새 게임으로 덮어쓰시겠습니까? 이 작업은 되돌릴 수 없습니다.')) return;
        this.saveLocked = false;
      }
      const inp = document.getElementById('ng-team-input');
      const teamName = (inp ? inp.value : (this._ngTeamName || 'BLUE STORM')).trim() || 'BLUE STORM';
      const preset = this._ngPreset || 'balanced';
      const difficulty = this._ngDiff || 'normal';
      this.closeModal();
      this.newGame(false, { tier:this._ngTier||3, teamName, preset, difficulty });
    },

    newGame(confirmAsk = true, opts = {}) {
      if (confirmAsk) {
        this.openNewGameModal();
        return;
      }
      if (window.BattleEngine && typeof window.BattleEngine.stop === 'function') {
        window.BattleEngine.stop();
      }

      this.state = null;
      const teamName = (opts.teamName || 'BLUE STORM').trim() || 'BLUE STORM';
      const preset = opts.preset || 'balanced';
      const difficulty = levels.includes(opts.difficulty) ? opts.difficulty : 'normal';
      const diffCfg = DIFFICULTIES[difficulty];
      const namePool = [...D.PRO_NAMES].sort(() => Math.random() - 0.5);

      const startMoney=C.start[difficulty];
      let roster = [];
      let academyRoster = [];
      if (preset === 'youth') {

        roster = D.POSITIONS.map(pos => createPlayer(namePool, pos, 64, 70, 18, 20, 2, getDefaultPreferRoleForPos(pos)));
        roster.push(createPlayer(namePool, '서포터', 60, 66, 18, 19, 2, 'ENCHANTER'));
        D.POSITIONS.forEach(pos => {
          const y = createPlayer(namePool, pos, 59, 65, 18, 19, 2);
          y.maxMech = clamp(Math.max(y.maxMech, rand(89, 97)), y.mech, 99);
          y.maxMacro = clamp(Math.max(y.maxMacro, rand(89, 97)), y.macro, 99);
          y.maxTeam = clamp(Math.max(y.maxTeam, rand(89, 97)), y.team, 99);
          y.pot = Math.round((y.maxMech + y.maxMacro + y.maxTeam) / 3);
          y.salary = calcMarketSalary(y.ovr, y.pot, y);
          academyRoster.push(y);
        });
      } else if (preset === 'rich') {

        roster = D.POSITIONS.map(pos => createPlayer(namePool, pos, 65, 71, 19, 23, rand(1, 2), getDefaultPreferRoleForPos(pos)));
        roster.push(createPlayer(namePool, '딜러2', 60, 66, 18, 20, 1, 'MAGE'));
        academyRoster.push(createProspectForTeam(namePool, '탱커2', 'mid'));
        academyRoster.push(createProspectForTeam(namePool, '딜러1', 'mid'));
      } else {
        roster = D.POSITIONS.map(pos => createPlayer(namePool, pos, 68, 75, 19, 24, rand(1, 2), getDefaultPreferRoleForPos(pos)));
        roster.push(createPlayer(namePool, '딜러2', 61, 67, 18, 20, 1, 'MAGE'));
        academyRoster.push(createProspectForTeam(namePool, '탱커2', 'big'));
        academyRoster.push(createProspectForTeam(namePool, '딜러1', 'mid'));
        academyRoster.push(createProspectForTeam(namePool, '서포터', 'mid'));
      }


      const shuffledTemplates = [...D.AI_TEAMS].sort(() => Math.random() - 0.5);
      const tierSlots = ['big', 'big', 'big', 'mid', 'mid', 'mid', 'mid', 'small', 'small'].sort(() => Math.random() - 0.5);
      const aiTeams = shuffledTemplates.map((t, idx) => {
        const tier = tierSlots[idx];
        const base = (tier === 'big' ? rand(72, 76) : (tier === 'mid' ? rand(67, 72) : rand(63, 67))) + 6 + diffCfg.aiStartBonus - (difficulty==="legend"?2:0);
        const budget = tier === 'big' ? rand(17000, 23000) : (tier === 'mid' ? rand(11500, 15500) : rand(8000, 10800));
        const style = tier === 'big' ? '빅마켓' : (tier === 'mid' ? pick(['미드마켓', '밸런스형']) : pick(['스몰마켓', '육성형']));
        const maxBidRatio = tier === 'big' ? Number((1.25 + Math.random() * 0.15).toFixed(2)) : (tier === 'mid' ? Number((1.08 + Math.random() * 0.12).toFixed(2)) : Number((0.95 + Math.random() * 0.10).toFixed(2)));
        const starters = D.POSITIONS.map(pos => createPlayer(namePool, pos, base - 3, base + 4, 19, 26, rand(1, 2), getDefaultPreferRoleForPos(pos)));
        const prospectCnt = tier === 'big' ? rand(3, 4) : (tier === 'mid' ? rand(2, 3) : rand(1, 2));
        const prospects = Array.from({ length: prospectCnt }, (_, k) =>
          createProspectForTeam(namePool, D.POSITIONS[(idx + k + rand(0, 4)) % 5], tier)
        );
        return {
          id: t.id, name: t.name, style, budget,
          maxBidRatio, color: t.color, badge: t.badge,
          wins: 0, losses: 0, roster: [...starters, ...prospects]
        };
      });

      const faPool = Array.from({ length: 10 }, (_, i) =>
        createPlayer(namePool, D.POSITIONS[i % 5], 63, 78, 18, 26, 1)
      );

      this.state = {
        teamName,
        difficulty, autoCare:false,
        season: 1,
        week: 1,
        phase: 'regular', // 'regular' | 'playoff' | 'masters' | 'transfer'
        playoff: null,
        masters: null,
        trophies: { league: 0, masters: 0, history: [] },
        money: startMoney, buildCredits:preset==='rich'?5:0,
        wins: 0,
        losses: 0,
        roster,
        academyRoster,
        academyRecord: { wins: 0, losses: 0, lastLog: '' },
        coachTactic: 'balanced',
        aiTeams,
        faPool,
        facilities: { train: 1, analyst: 1, scout: 1, lounge: 1, marketing: 1, medical: 1 },
        reserveFloor: 100000,
        sponsorId: null,
        sponsorOffers: [],
        activeSponsor: null,
        incomingTrades: [],
        fanBase: 100,
        winStreak: 0,
        activityDoneWeek: 0,
        schedule: this.buildSchedule(aiTeams),
        renewalDoneSeason: 0,
        auctionDoneSeason: 0,
        prizePaidSeason: 0,
        rolePoolV67: true,
        unlockedHeroes: [...(D.INITIAL_HERO_IDS || D.HEROES.slice(0, 16).map(h => h.id))],
        heroStats: {},
        heroPatches: {},
        patchNotes: [],
        seasonPlayerStats: {},
        seasonHeroStats: {}
      };
      League.expand(this.state,opts.tier||3,true);
      C.init(this.state);      initializePlayers(this.state); H.init(this.state,false);
      this.state.sponsorOffers = this.generateSeasonSponsors();
      this.state.activeSponsor = { ...this.state.sponsorOffers[0], season: 1 };
      this.state.sponsorId = this.state.activeSponsor.id;
      this.applyHeroPatches();
      this.draft = null;
      this.auction = null;
      this.renewal = null;
      this.swapSourceId = null;
      this.save();
      this.showScreen('lobby');
      this.renderAll();
      this.openSponsorSelectionModal(true);
      this.toast(`🎮 [${teamName}] ${diffCfg.label} 시즌 1 개막! 스폰서를 선택하세요.`);
    },

    // ==================== 영웅 해금 풀 & 2시즌 주기 자동 패치노트 ====================
    getUnlockedHeroes() {
      const ids = (this.state && Array.isArray(this.state.unlockedHeroes) && this.state.unlockedHeroes.length)
        ? this.state.unlockedHeroes
        : (D.INITIAL_HERO_IDS || D.HEROES.slice(0, 16).map(h => h.id));
      const set = new Set(ids);
      return D.HEROES.filter(h => set.has(h.id));
    },

    applyHeroPatches() {
      if (!D.BASE_HERO_STATS) return;
      const patches = (this.state && this.state.heroPatches) ? this.state.heroPatches : {};
      D.HEROES.forEach(h => {
        const base = D.BASE_HERO_STATS[h.id];
        if (!base) return;
        const d = patches[h.id] || { hp: 0, atk: 0, aspd: 0 };
        h.hp = Math.max(1200, Math.round(base.hp + (d.hp || 0)));
        h.atk = Math.max(70, Math.round(base.atk + (d.atk || 0)));
        h.aspd = Math.max(0.65, Number((base.aspd + (d.aspd || 0)).toFixed(2)));
      });
    },

    recordHeroMatchStats(res) {
      if (!res || !Array.isArray(res.units)) return;
      const st = this.state;
      if (!st.heroStats) st.heroStats = {};
      if (!st.seasonHeroStats) st.seasonHeroStats = {};
      if (!st.seasonPlayerStats) st.seasonPlayerStats = {};

      const mvp = matchMvp(res.units);

      res.units.forEach(u => {
        const hid = u.heroId || (D.HEROES.find(h => h.name === u.heroName) || {}).id;
        const won = (u.team === 'blue' && res.win) || (u.team === 'red' && !res.win);
        if (hid) {
          if (!st.heroStats[hid]) st.heroStats[hid] = { picks: 0, wins: 0 };
          st.heroStats[hid].picks++;
          if (won) st.heroStats[hid].wins++;

          if (!st.seasonHeroStats[hid]) st.seasonHeroStats[hid] = { picks: 0, wins: 0 };
          st.seasonHeroStats[hid].picks++;
          if (won) st.seasonHeroStats[hid].wins++;
        }

        // 우리 팀 선수 시즌 & 통산 개인 기록 집계
        if (u.team === 'blue') {
          const p = st.roster.find(x => x.id === u.playerId);
          if (p) {
            if (!p.career) p.career = { games: 0, wins: 0, kills: 0, deaths: 0, dmg: 0, heal: 0, mvp: 0 };
            p.career.games++;
            if (won) p.career.wins++;
            p.career.kills += (u.kills || 0);
            p.career.deaths += (u.deaths || 0);
            p.career.dmg += Math.round(u.dmg || 0);
            p.career.heal += Math.round(u.heal || 0);
            if (mvp && u === mvp) p.career.mvp++;

            if (!st.seasonPlayerStats[p.id]) {
              st.seasonPlayerStats[p.id] = { name: p.name, pos: p.pos, games: 0, wins: 0, kills: 0, deaths: 0, dmg: 0, heal: 0, mvp: 0 };
            }
            const sp = st.seasonPlayerStats[p.id];
            sp.name = p.name;
            sp.pos = p.pos;
            sp.games++;
            if (won) sp.wins++;
            sp.kills += (u.kills || 0);
            sp.deaths += (u.deaths || 0);
            sp.dmg += Math.round(u.dmg || 0);
            sp.heal += Math.round(u.heal || 0);
            if (mvp && u === mvp) sp.mvp++;
          }
        }
      });
    },

    computeSeasonAwards() {
      const st = this.state;
      const pStats = Object.values(st.seasonPlayerStats || {}).filter(s => s.games > 0);
      let mvpPlayer = null;
      let killLeader = null;
      if (pStats.length) {
        mvpPlayer = [...pStats].sort((a, b) => (b.mvp - a.mvp) || ((b.kills * 2000 + b.dmg - b.deaths * 1000) - (a.kills * 2000 + a.dmg - a.deaths * 1000)))[0];
        killLeader = [...pStats].sort((a, b) => (b.kills - a.kills) || (b.dmg - a.dmg))[0];
      }
      const hEntries = Object.entries(st.seasonHeroStats || {})
        .map(([id, s]) => ({ id, name: D.HERO_MAP[id] ? D.HERO_MAP[id].name : id, picks: s.picks, wins: s.wins, wr: s.picks ? Math.round((s.wins / s.picks) * 100) : 0 }))
        .filter(x => x.picks >= 2);
      const bestHero = hEntries.length
        ? [...hEntries].sort((a, b) => (b.wr - a.wr) || (b.picks - a.picks))[0]
        : null;

      return {
        mvp: mvpPlayer ? `${mvpPlayer.name} (${mvpPlayer.pos} · MVP ${mvpPlayer.mvp}회 / ${mvpPlayer.kills}K)` : '기록 없음',
        killer: killLeader ? `${killLeader.name} (${killLeader.kills}킬 · 총딜 ${killLeader.dmg.toLocaleString()})` : '기록 없음',
        bestHero: bestHero ? `${bestHero.name} (승률 ${bestHero.wr}% · ${bestHero.wins}승/${bestHero.picks}전)` : '기록 없음'
      };
    },

    runSeasonPatch() {
      const st = this.state;
      if (!st.unlockedHeroes) st.unlockedHeroes = [...D.INITIAL_HERO_IDS];
      if (!st.heroPatches) st.heroPatches = {};
      if (!st.patchNotes) st.patchNotes = [];

      // 1) 미출시 영웅 중 1명 신규 출시
      const locked = D.HEROES.filter(h => !st.unlockedHeroes.includes(h.id));
      let newHeroId = null;
      if (locked.length > 0) {
        const counts = {};
        this.getUnlockedHeroes().forEach(h => { counts[h.role] = (counts[h.role] || 0) + 1; });
        const minCount = Math.min(...locked.map(h => counts[h.role] || 0));
        const nh = pick(locked.filter(h => (counts[h.role] || 0) === minCount));
        st.unlockedHeroes.push(nh.id);
        for (const p of allPlayers(st)) {
          if (!(p.mastery[nh.id]>0)) p.mastery[nh.id]=10;
        }
        newHeroId = nh.id;
      }

      // 2) 최근 2시즌 승률 기반 밸런스 조정 (2~4명, 5명 미만)
      const unlocked = this.getUnlockedHeroes().filter(h => h.id !== newHeroId);
      const stats = st.heroStats || {};
      const scored = unlocked.map(h => {
        const s = stats[h.id] || { picks: 0, wins: 0 };
        const wr = s.picks > 0 ? (s.wins / s.picks) : 0.5;
        return { h, picks: s.picks, wins: s.wins, wr };
      });

      const byHigh = [...scored].sort((a, b) => (b.wr - a.wr) || (b.picks - a.picks) || (Math.random() - 0.5));
      const byLow  = [...scored].sort((a, b) => (a.wr - b.wr) || (a.picks - b.picks) || (Math.random() - 0.5));

      const targetCount = rand(2, 4); // 항상 5명 미만 (2~4명)
      const nerfCount = Math.ceil(targetCount / 2);
      const buffCount = targetCount - nerfCount;

      const pickedIds = new Set();
      const changes = [];

      const applyDelta = (entry, type) => {
        const h = entry.h;
        if (!st.heroPatches[h.id]) st.heroPatches[h.id] = { hp: 0, atk: 0, aspd: 0 };
        const statType = (h.role === 'TANK' || h.role === 'HEALER' || h.role === 'ENCHANTER' || h.role === 'SUPPORT') ? 'hp' : pick(['atk', 'hp']);
        const sign = type === 'buff' ? 1 : -1;
        let before, after, label;
        if (statType === 'hp') {
          before = h.hp;
          const delta = Math.max(60, Math.round((h.hp * rand(4, 7) / 100) / 10) * 10) * sign;
          const base = D.BASE_HERO_STATS[h.id].hp;
          after = clamp(before + delta, Math.min(before, Math.round(base*.8)), Math.max(before, Math.round(base*1.2)));
          st.heroPatches[h.id].hp = after - base;
          label = '체력';
        } else {
          before = h.atk;
          const delta = Math.max(6, Math.round(h.atk * rand(4, 7) / 100)) * sign;
          const base = D.BASE_HERO_STATS[h.id].atk;
          after = clamp(before + delta, Math.min(before, Math.round(base*.8)), Math.max(before, Math.round(base*1.2)));
          st.heroPatches[h.id].atk = after - base;
          label = '공격력';
        }
        const wrTxt = entry.picks > 0 ? `최근 승률 ${Math.round(entry.wr * 100)}% (${entry.picks}전)` : '메타 밸런스 점검';
        changes.push({
          heroId: h.id,
          type,
          stat: label,
          before,
          after,
          reason: type === 'nerf' ? `${wrTxt} — 과도한 영향력 하향` : `${wrTxt} — 픽률·성적 개선 상향`
        });
      };

      for (const e of byHigh) {
        if (changes.length >= nerfCount) break;
        if (pickedIds.has(e.h.id)) continue;
        pickedIds.add(e.h.id);
        applyDelta(e, 'nerf');
      }
      for (const e of byLow) {
        if (changes.length >= nerfCount + buffCount) break;
        if (pickedIds.has(e.h.id)) continue;
        pickedIds.add(e.h.id);
        applyDelta(e, 'buff');
      }

      this.applyHeroPatches();
      st.heroStats = {};

      const note = {
        season: st.season,
        version: `v${st.season}.0`,
        newHeroId,
        changes
      };
      st.patchNotes.push(note);
      return note;
    },

    openPatchNotes(targetSeason = null) {
      const notes = (this.state.patchNotes || []).slice().reverse();
      const activeNote = targetSeason
        ? notes.find(n => n.season === targetSeason) || notes[0]
        : notes[0];
      const unlockedCnt = this.getUnlockedHeroes().length;

      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-cyan-300">📰 시즌 밸런스 패치노트</h3>
            <p class="text-xs text-slate-400">2시즌마다 신규 영웅 1명 출시 · 5명 미만 밸런스 조정 (해금 ${unlockedCnt}/${D.HEROES.length}종)</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-3">
          ${!activeNote ? `
            <div class="p-6 rounded-xl bg-slate-900/90 border border-slate-800 text-center space-y-2">
              <div class="text-2xl">📋</div>
              <div class="text-sm font-extrabold text-slate-200">아직 적용된 패치노트가 없습니다.</div>
              <p class="text-xs text-slate-400">현재 <b>초기 영웅 ${unlockedCnt}명</b>으로 시즌이 진행 중입니다.<br/><b>시즌 3 개막 시</b> 첫 신규 영웅 출시와 밸런스 패치노트가 발표됩니다!</p>
            </div>
          ` : `
            <div class="flex flex-wrap gap-1.5">
              ${notes.map(n => `
                <button onclick="window.App.openPatchNotes(${n.season})" class="btn px-2.5 py-1 rounded-lg text-xs font-bold border ${n.season === activeNote.season ? 'bg-cyan-600 border-cyan-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-300'}">
                  시즌 ${n.season} 패치
                </button>
              `).join('')}
            </div>

            ${activeNote.newHeroId && D.HERO_MAP[activeNote.newHeroId] ? (() => {
              const nh = D.HERO_MAP[activeNote.newHeroId];
              const r = D.ROLES[nh.role];
              return `
                <div class="p-3 rounded-xl bg-gradient-to-r from-indigo-950/70 to-cyan-950/50 border border-cyan-400/50 flex items-center justify-between gap-3">
                  <div class="flex items-center gap-3">
                    <img src="${window.SpriteEngine.getUrl(nh.id)}" class="w-14 h-14 pixel-art rounded-xl bg-slate-900 p-1 border border-cyan-400/40" />
                    <div>
                      <div class="text-[11px] font-extrabold text-amber-300">✨ NEW 신규 영웅 정식 출시!</div>
                      <div class="text-base font-extrabold text-white mt-0.5">${nh.name} <span class="text-[10px] px-1.5 py-0.5 rounded border ${r.bg}">${r.icon} ${r.name}</span></div>
                      <div class="text-xs text-slate-300 mt-0.5">${nh.style} · ${nh.q.name} / ${nh.r.name}</div>
                    </div>
                  </div>
                  <button onclick="window.App.openHeroDetail('${nh.id}')" class="btn px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold whitespace-nowrap shrink-0">상세 보기</button>
                </div>
              `;
            })() : ''}

            <div class="space-y-2">
              <div class="text-xs font-extrabold text-amber-300">⚖️ 영웅 밸런스 조정 (${activeNote.changes.length}명)</div>
              ${activeNote.changes.map(c => {
                const h = D.HERO_MAP[c.heroId];
                if (!h) return '';
                const isBuff = c.type === 'buff';
                return `
                  <div class="p-2.5 rounded-xl bg-slate-900/85 border ${isBuff ? 'border-emerald-500/40' : 'border-rose-500/40'} flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <img src="${window.SpriteEngine.getUrl(h.id)}" class="w-10 h-10 pixel-art rounded-lg bg-slate-950 p-0.5 border border-slate-700 shrink-0" />
                      <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                          <span class="font-extrabold text-xs text-white">${h.name}</span>
                          <span class="text-[10px] px-1.5 py-0.5 rounded font-extrabold ${isBuff ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}">${isBuff ? '🔺 상향(BUFF)' : '🔻 하향(NERF)'}</span>
                        </div>
                        <div class="text-[11px] text-slate-400 truncate mt-0.5">${c.reason}</div>
                      </div>
                    </div>
                    <div class="text-right shrink-0">
                      <div class="text-[10px] text-slate-400">${c.stat}</div>
                      <div class="text-xs font-mono font-extrabold ${isBuff ? 'text-emerald-300' : 'text-rose-300'}">${c.before} → ${c.after}</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `, 'patch_notes');
    },


    buildSchedule(aiTeams) {
      // 10개 팀(player + AI 9팀) 9주 싱글 라운드로빈 (매주 5경기)
      const ids = ['player', ...aiTeams.map(t => t.id)];
      const n = ids.length;
      const rounds = [];
      const arr = [...ids];
      for (let r = 0; r < n - 1; r++) {
        const pairs = [];
        for (let i = 0; i < n / 2; i++) {
          pairs.push({ a: arr[i], b: arr[n - 1 - i], winner: null });
        }
        rounds.push(pairs);
        arr.splice(1, 0, arr.pop());
      }
      return rounds;
    },

    getAiStarters(aiTeam) {
      return selectBalancedStartersFromPool(aiTeam.roster);
    },

    getTeamById(id) {
      if (id === 'player') {
        const starters = this.state.roster.slice(0, 5);
        const avg = Math.round(starters.reduce((a, p) => a + p.ovr, 0) / starters.length);
        return { id: 'player', name: this.getMyTeamName(), style: 'MY', badge: '⚡', budget: this.state.money, wins: this.state.wins, losses: this.state.losses, avgOvr: avg, roster: starters, benchCount: Math.max(0, this.state.roster.length - 5) };
      }
      const t = this.state.aiTeams.find(x => x.id === id);
      if (t) {
        const starters = this.getAiStarters(t);
        const avg = Math.round(starters.reduce((a, p) => a + p.ovr, 0) / Math.max(1, starters.length));
        return { ...t, avgOvr: avg, roster: starters, fullRoster: t.roster, benchCount: Math.max(0, t.roster.length - 5) };
      }
      if (this.state.masters && this.state.masters.intlTeams) {
        const it = this.state.masters.intlTeams.find(x => x.id === id);
        if (it) {
          const avg = Math.round(it.roster.reduce((a, p) => a + p.ovr, 0) / it.roster.length);
          return { ...it, avgOvr: avg };
        }
      }
      return null;
    },

    getStandings() {
      if(this.state.league)return League.table(this.state.tier);
      const all = [this.getTeamById('player'), ...this.state.aiTeams.map(t => this.getTeamById(t.id))];
      all.sort((a, b) => (b.wins - a.wins) || (a.losses - b.losses) || (b.avgOvr - a.avgOvr));
      return all;
    },

    getCurrentWeekMatch() {
      const st = this.state;
      if (!st) return null;
      if (st.phase === 'regular') {
        if (!st.schedule) return null;
        const wk = st.schedule[st.week - 1];
        if (!wk) return null;
        const myMatch = wk.find(m => m.a === 'player' || m.b === 'player');
        if (!myMatch) return null;
        const oppId = myMatch.a === 'player' ? myMatch.b : myMatch.a;
        return { mode: 'regular', weekMatches: wk, myMatch, opponent: this.getTeamById(oppId), label: `WEEK ${st.week}/${(st.league?18:9)} 정규 리그` };
      }
      if (st.phase === 'playoff' && st.playoff && !st.playoff.finished) {
        const po = st.playoff;
        if (po.stage === 'semi') {
          const myM = po.semis.find(m => m.a === 'player' || m.b === 'player');
          if (!myM) return null;
          const oppId = myM.a === 'player' ? myM.b : myM.a;
          return { mode: 'playoff', stage: 'semi', myMatch: myM, opponent: this.getTeamById(oppId), label: (st.tier>1?'승격 ':'')+'🏆 플레이오프 4강전' };
        }
        if (po.stage === 'final' && po.final) {
          const myM = po.final;
          const oppId = myM.a === 'player' ? myM.b : myM.a;
          const scoreA = myM.scoreA || 0;
          const scoreB = myM.scoreB || 0;
          const gameNum = scoreA + scoreB + 1;
          return {
            mode: 'playoff', stage: 'final', myMatch: myM, opponent: this.getTeamById(oppId),
            bo: 3, gameNum, scoreA, scoreB, games: myM.games || [],
            label: `🏆 ${st.tier>1?"승격 ":""}플레이오프 결승전 (3판 2승제 · ${gameNum}세트)`
          };
        }
      }
      if (st.phase === 'masters' && st.masters && !st.masters.finished) {
        const ms = st.masters;
        if (ms.stage === 'semi') {
          const myM = ms.semis.find(m => m.a === 'player' || m.b === 'player');
          if (!myM) return null;
          const oppId = myM.a === 'player' ? myM.b : myM.a;
          return { mode: 'masters', stage: 'semi', myMatch: myM, opponent: this.getTeamById(oppId), label: '🌍 국제 마스터즈 4강전' };
        }
        if (ms.stage === 'final' && ms.final) {
          const myM = ms.final;
          const oppId = myM.a === 'player' ? myM.b : myM.a;
          const scoreA = myM.scoreA || 0;
          const scoreB = myM.scoreB || 0;
          const gameNum = scoreA + scoreB + 1;
          return {
            mode: 'masters', stage: 'final', myMatch: myM, opponent: this.getTeamById(oppId),
            bo: 3, gameNum, scoreA, scoreB, games: myM.games || [],
            label: `🌍 국제 마스터즈 결승전 (3판 2승제 · ${gameNum}세트)`
          };
        }
      }
      return null;
    },

    isTransferWindow() {
      return this.state && this.state.phase === 'transfer';
    },

    showScreen(name) {
      if(name==='lobby'&&this.draft?.locked&&!BattleEngine.state)this.draft=null;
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
      const wasPatch = this._activeModalKey === 'patch_notes';
      this._activeModalKey = null;
      document.getElementById('modal-root').classList.add('hidden');
      this._syncBodyScrollLock();
      if (wasPatch && this._pendingSeasonSponsorModal) {
        this._pendingSeasonSponsorModal = false;
        this.openSponsorSelectionModal(true);
      }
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
      let phaseTxt = `시즌 ${st.season} · W${Math.min(st.week, (st.league?18:9))}/${(st.league?18:9)}`;
      if (st.phase === 'playoff') {
        if (st.playoff && st.playoff.stage === 'final' && st.playoff.final) {
          phaseTxt = `시즌 ${st.season} · 🏆 PO 결승 (${st.playoff.final.scoreA || 0}:${st.playoff.final.scoreB || 0})`;
        } else {
          phaseTxt = `시즌 ${st.season} · 🏆 플레이오프`;
        }
      } else if (st.phase === 'masters') {
        if (st.masters && st.masters.stage === 'final' && st.masters.final) {
          phaseTxt = `시즌 ${st.season} · 🌍 마스터즈 결승 (${st.masters.final.scoreA || 0}:${st.masters.final.scoreB || 0})`;
        } else {
          phaseTxt = `시즌 ${st.season} · 🌍 국제 마스터즈`;
        }
      } else if (st.phase === 'transfer') phaseTxt = `시즌 ${st.season} · 💼 스토브리그`;
      document.getElementById('hdr-season').textContent = phaseTxt;
      const diffEl = document.getElementById('hdr-diff');
      if (diffEl) {
        const d = this.getDiffConfig();
        diffEl.textContent = d.shortLabel;
        diffEl.className = `btn text-[10px] font-extrabold px-1.5 py-0.5 rounded border whitespace-nowrap ${d.badgeCls}`;
      }
      const teamEl = document.getElementById('hdr-team');
      if (teamEl) teamEl.textContent = this.getMyTeamName();
      const tr = st.trophies || { league: 0, masters: 0 };
      document.getElementById('hdr-record').textContent = `${st.wins}승 ${st.losses}패 (${myRank}위)${(tr.league || tr.masters) ? ` · 🏆${tr.league} 🌍${tr.masters}` : ''}`;
      document.getElementById('hdr-ovr').textContent = `평균 OVR ${avgOvr}`;
      document.getElementById('hdr-money').textContent = formatKRW(st.money);
    },

    // ==================== 구단 수익 계산 · 주간 활동 · 선수 매각 ====================
    getFacilityCampusTier(f = this.state.facilities || {}) {
      const lvs=C.campus.map(k=>f[k]||1);
      const minLv = Math.min(...lvs);
      const sumLv = lvs.reduce((a, b) => a + b, 0);
      if (minLv >= 8) return { name: '🏆 월드클래스 복합 캠퍼스', minLv, sumLv, bonusIncome: 1200, fanCap: 900, expMult: 0.15 };
      if (minLv >= 5) return { name: '💎 명문 프로 아카데미', minLv, sumLv, bonusIncome: 650, fanCap: 700, expMult: 0.08 };
      if (minLv >= 3) return { name: '⚡ 프로 트레이닝 센터', minLv, sumLv, bonusIncome: 300, fanCap: 600, expMult: 0.04 };
      return { name: '🏠 루키 훈련 거점', minLv, sumLv, bonusIncome: 0, fanCap: 500, expMult: 0 };
    },

    getActiveSponsor() {
      const st = this.state;
      if (st.activeSponsor && st.activeSponsor.season === st.season) return st.activeSponsor;
      if (!Array.isArray(st.sponsorOffers) || !st.sponsorOffers.length) {
        st.sponsorOffers = this.generateSeasonSponsors();
      }
      const found = st.sponsorOffers.find(s => s.id === st.sponsorId) || st.sponsorOffers[0];
      st.activeSponsor = { ...found, season: st.season };
      st.sponsorId = found.id;
      return st.activeSponsor;
    },

    calcWeeklyIncomeBreakdown(isWin = false, hasMvp = false) {
      const st = this.state;
      const sp = this.getActiveSponsor();
      const mktLv = st.facilities.marketing || 1;
      const campus = this.getFacilityCampusTier();
      const fanBase = st.fanBase || 100;
      const tickets=Math.round((180+fanBase*2.8)*(1+(mktLv-1)*.15));
      const broadcast=600, ticketBroadcast=tickets+broadcast;
      const merch=mktLv*370+campus.bonusIncome;

      const winBonus = isWin ? sp.winBonus : 0;
      const spExtraBonus = isWin ? ((sp.fanBonus || 0) * Math.floor(fanBase / 100) + ((st.winStreak || 0) >= 1 ? (sp.streakBonus || 0) : 0)) : 0;
      const starBonus = isWin ? st.roster.slice(0, 5).filter(p => p.trait === '인기 스타').length * 150 : 0;
      const nextStreak = isWin ? (st.winStreak || 0) + 1 : 0;
      const streakBonus = (isWin && nextStreak >= 2) ? Math.min(nextStreak, 5) * 150 : 0;
      const mvpBonus = (isWin && hasMvp) ? 150 : 0;
      const diff = this.getDiffConfig();
      const firstTeamSalary = st.roster.reduce((a, p) => a + p.salary, 0);
      const academySalary = (st.academyRoster || []).reduce((a, p) => a + calcAcademySalary(p), 0);
      const totalSalary = firstTeamSalary + academySalary;
      const starterSalary = st.roster.slice(0, 5).reduce((a, p) => a + p.salary, 0);
      const capExcess = Math.max(0, starterSalary - diff.salaryCap);
      const luxuryTax = capExcess > 0 ? Math.round((capExcess * diff.luxuryTaxRate) / 5) * 5 : 0;
      const upkeep=C.upkeep(st),coachPay=C.pay(st);
      const league=Math.max(800,Math.min(3500,totalSalary+400)-sp.weekly-ticketBroadcast-merch);


      const totalIncome = league + sp.weekly + ticketBroadcast + merch + winBonus + spExtraBonus + starBonus + streakBonus + mvpBonus;
      return {
        sponsorFixed: sp.weekly,
        winBonus: winBonus + spExtraBonus,
        ticketBroadcast,
        merch,
        starBonus,
        streakBonus,
        mvpBonus,
        totalIncome,
        totalSalary,
        starterSalary,
        salaryCap: diff.salaryCap,
        luxuryTax,
        upkeep,
        tickets,broadcast,league,coachPay,
        net: totalIncome - totalSalary - upkeep - luxuryTax - coachPay
      };
    },

    getWeekKey() {
      return this.state.season * 100 + this.state.week;
    },

    getTotalWeek() {
      return C.week(this.state);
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
        const gain = Math.round(((250 + Math.min(st.fanBase || 100, 300) * 1.0) * (1 + (mktLv - 1) * 0.15)) / 10) * (st.league?5:10);
        st.money += gain;
        st.fanBase = clamp((st.fanBase || 100) + Traits.fans(st.roster.slice(0,5),8), 50, this.getFacilityCampusTier().fanCap);
        st.roster.slice(0, 5).forEach(p => { p.cond = clamp(p.cond - C.loss(st,p,5), 40, 100); });
        this.toast(`📺 팬미팅/방송 대성공! +${formatKRW(gain)} · 팬덤 +8 (주전 컨디션 -5)`);
      } else if (type === 'promo') {
        const gain = (500 + (mktLv - 1) * 90)/(st.league?2:1);
        st.money += gain;
        st.roster.slice(0, 5).forEach(p => { p.cond = clamp(p.cond - C.loss(st,p,3), 40, 100); });
        this.toast(`🤝 스폰서 원데이 행사 완료! +${formatKRW(gain)} (주전 컨디션 -3)`);
      } else if (type === 'rest') {
        st.restWeek=wkKey;
        st.roster.forEach(p => { p.cond = clamp(p.cond + 8, 40, 100); });
        this.toast('🛌 선수단 집중 휴식 완료! 전원 컨디션 +8 회복');
      }
      st.activityDoneWeek = wkKey;
      this.save();
      this.renderAll();
    },

    getSellOffer(p) {
      if(p.retireYear)return {price:0,buyer:{badge:'',name:'은퇴 확정'}};
      const buyers=this.state.aiTeams.filter(t=>!this.state.league||League.willing(p,this.state,t));
      if(!buyers.length)return {price:0,buyer:{badge:'',name:'선수 이적 의사 없음'}};
      const baseVal = calcTradeValue(p);
      const needTeam = buyers
        .filter(t => getAiTeamNeeds(t).weakPos === p.pos && C.available(this.state,t)>=Math.max(500,Math.round(baseVal*.94/50)*50))
        .sort((a, b) => b.budget - a.budget)[0];

      if (needTeam) {
        const price = Math.max(500, Math.round((baseVal * 0.94) / 50) * 50);
        return { buyer: needTeam, price, isNeedBonus: true };
      }
      const richTeam = [...buyers].sort((a, b) => C.available(this.state,b)-C.available(this.state,a))[0];
      const price=Math.min(C.available(this.state,richTeam),Math.max(400,Math.round(baseVal*.78/50)*50));
      return { buyer: richTeam, price, isNeedBonus: false };
    },

    sellPlayer(playerId, fromTransfer = false) {
      const st = this.state;
      let idx = st.roster.findIndex(p => p.id === playerId);
      let fromAcademy = false;
      let p = null;
      if (idx >= 0) {
        if (st.roster.length <= 5) {
          this.toast('⚠️ 1군 최소 5명의 주전 선수는 유지해야 판매할 수 있습니다.');
          return;
        }
        p = st.roster[idx];
      } else {
        idx = (st.academyRoster || []).findIndex(x => x.id === playerId);
        if (idx < 0) return;
        fromAcademy = true;
        p = st.academyRoster[idx];
      }
      const lockRem = this.getSellLockRemaining(p);
      if (lockRem > 0) {
        this.toast(`🔒 이적 보호 기간 중입니다! (${lockRem}주 후 판매 가능)`);
        return;
      }
      const offer = this.getSellOffer(p);
      if(!offer.price)return this.toast('현재 매입 가능한 구단이 없습니다.');
      const msg = `[${p.pos}] ${p.name} (OVR ${p.ovr}) 선수를 ${offer.buyer.name}에 ${formatKRW(offer.price)}에 판매할까요?` +
        (offer.isNeedBonus ? '\n(🎯 상대 구단 필요 포지션 프리미엄 +16% 적용!)' : '');
      if (!confirm(msg)) return;

      if (fromAcademy) st.academyRoster.splice(idx, 1);
      else st.roster.splice(idx, 1);
      st.money += offer.price;

      if (offer.buyer) {
        offer.buyer.budget-=offer.price;
        let dropIdx = offer.buyer.roster.findIndex(x => x.pos === p.pos);
        if (dropIdx < 0) {
          let minOvr = 999;
          offer.buyer.roster.forEach((x, i) => { if (x.ovr < minOvr) { minOvr = x.ovr; dropIdx = i; } });
        }
        if (dropIdx >= 0) {
          const dropped = offer.buyer.roster[dropIdx];
          dropped.scouted = false;
          if(st.league){dropped.lastTier=offer.buyer.tier;dropped.contract=0} if (st.league || st.faPool.length < 14) st.faPool.push(dropped);
          offer.buyer.roster[dropIdx] = p;
        }
      }

      if (this.swapSourceId === playerId) this.swapSourceId = null;
      H.sync(st);
      this.save();
      this.renderAll();
      if (fromTransfer) this.openTransfer('sell');
      this.toast(`💰 ${p.name} 매각 완료! +${formatKRW(offer.price)} 입금`);
    },

    // ==================== 감독 전술 시스템 (6종) ====================
    getCoachTactic() {
      const key = (this.state && this.state.coachTactic && COACH_TACTICS[this.state.coachTactic]) ? this.state.coachTactic : 'balanced';
      return COACH_TACTICS[key];
    },

    evaluateTacticFit(tacticKey, pickIds) {
      const tac = COACH_TACTICS[tacticKey] || COACH_TACTICS.balanced;
      if (tac.key === 'balanced' || !Array.isArray(pickIds) || !pickIds.length) {
        return { label: '균형 운영', bonus: 1.0, cls: 'text-sky-300' };
      }
      const heroes = pickIds.map(id => D.HERO_MAP[id]).filter(Boolean);
      let pts = 0;
      heroes.forEach(h => {
        if (tac.preferRoles.includes(h.role)) pts += 1;
        if (tac.preferStyles.includes(h.style)) pts += 1;
      });
      if (pts >= 4) return { label: '🌟 최상 조합 궁합 (+4%)', bonus: 1.04, cls: 'text-emerald-300' };
      if (pts >= 2) return { label: '✅ 양호한 궁합 (+2%)', bonus: 1.02, cls: 'text-amber-300' };
      return { label: '⚖️ 무난한 궁합 (+0%)', bonus: 1.0, cls: 'text-slate-300' };
    },

    openTacticsModal(fromDraft = false) {
      const cur = this.getCoachTactic();
      const draftPicks = (fromDraft && this.draft) ? this.draft.bluePicks : [];
      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-indigo-300">📋 감독 전술 보드 (6종 전술 선택)</h3>
            <p class="text-xs text-slate-400">전술에 따라 실전 5v5 AI 움직임, 스탯 보정, 스킵 시뮬레이션이 달라집니다.</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-2.5 text-xs">
          ${Object.values(COACH_TACTICS).map(t => {
            const active = cur.key === t.key;
            const fit = draftPicks.length ? this.evaluateTacticFit(t.key, draftPicks) : null;
            return `
              <div class="p-3 rounded-xl border ${active ? 'bg-indigo-950/60 border-indigo-400 ring-1 ring-indigo-400' : 'bg-slate-900/85 border-slate-800'} space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-extrabold text-sm text-white">${t.name}</span>
                  <span class="text-[10px] px-2 py-0.5 rounded-full border font-extrabold ${t.badgeCls}">${active ? '✓ 적용 중' : t.summary}</span>
                </div>
                <div class="text-[11px] font-bold text-amber-300">${t.summary}${fit ? ` · <span class="${fit.cls}">${fit.label}</span>` : ''}</div>
                <p class="text-slate-300 leading-relaxed">${t.detail}</p>
                ${!active ? `
                  <button onclick="window.App.setCoachTactic('${t.key}', ${fromDraft})" class="btn w-full mt-1 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold">
                    ${t.name} 적용하기
                  </button>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `, 'tactics_modal');
    },

    setCoachTactic(key, fromDraft = false) {
      if (!COACH_TACTICS[key]) return;
      this.state.coachTactic = key;
      this.save();
      this.renderAll();
      if (fromDraft && this.draft) {
        this.closeModal();
        this.renderDraft();
      } else {
        this.openTacticsModal(false);
      }
      this.toast(`📋 감독 전술 변경: [${COACH_TACTICS[key].name}]`);
    },

    // ==================== 아카데미 2군 시스템 (1군 7명 / 2군 7명) ====================
    sendToAcademy(playerId, reopenModal = false) {
      const st = this.state;
      if (!Array.isArray(st.academyRoster)) st.academyRoster = [];
      if (st.roster.length <= 5) {
        this.toast('⚠️ 1군 주전 최소 5명은 유지해야 2군으로 보낼 수 있습니다.');
        return;
      }
      if (st.academyRoster.length >= MAX_ACADEMY_TEAM) {
        this.toast(`⚠️ 아카데미 2군 정원(${MAX_ACADEMY_TEAM}/${MAX_ACADEMY_TEAM}명)이 가득 찼습니다.`);
        return;
      }
      const idx = st.roster.findIndex(p => p.id === playerId);
      if (idx < 0) return;
      const p = st.roster.splice(idx, 1)[0];
      if (typeof p.acadExp !== 'number') p.acadExp = 0;
      if (typeof p.acadGames !== 'number') p.acadGames = 0;
      if (typeof p.acadWins !== 'number') p.acadWins = 0;
      st.academyRoster.push(p);
      if (this.swapSourceId === playerId) this.swapSourceId = null;
      this.save();
      this.renderAll();
      if (reopenModal) this.openAcademy();
      this.toast(`🎓 ${p.name} 선수를 아카데미 2군으로 파견했습니다! (계약 단가 50% 감면 · 자동 경기 출전)`);
    },

    callUpFromAcademy(playerId, reopenModal = false) {
      const st = this.state;
      if (!Array.isArray(st.academyRoster)) st.academyRoster = [];
      const idx = st.academyRoster.findIndex(p => p.id === playerId);
      if (idx < 0) return;
      if (st.roster.length >= MAX_FIRST_TEAM) {
        this.openAcademyCallUpSwapModal(playerId);
        return;
      }
      const p = st.academyRoster.splice(idx, 1)[0];
      st.roster.push(p);
      this.save();
      this.renderAll();
      if (reopenModal) this.openAcademy();
      this.toast(`⬆️ ${p.name} 선수를 1군 로스터로 콜업했습니다!`);
    },

    openAcademyCallUpSwapModal(acadPlayerId) {
      const st = this.state;
      const ap = (st.academyRoster || []).find(p => p.id === acadPlayerId);
      if (!ap) return;
      this.openSubModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-amber-300">🔁 1군 정원 만석 (${MAX_FIRST_TEAM}/${MAX_FIRST_TEAM}명) — 맞교체 콜업</h3>
            <p class="text-xs text-slate-400"><b>[${ap.pos}] ${ap.name} (OVR ${ap.ovr})</b> 콜업을 위해 2군으로 내릴 1군 선수를 선택하세요.</p>
          </div>
          <button onclick="window.App.closeSubModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-2 text-xs">
          ${st.roster.map((fp, i) => `
            <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2">
              <div>
                <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${i < 5 ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-700 text-slate-300'}">${i < 5 ? '주전·' + fp.pos : '벤치·' + fp.pos}</span>
                <b class="text-white ml-1">${fp.name}</b>
                <span class="text-slate-400 ml-1">(${fp.age}세 · OVR ${fp.ovr} / 최대 ${fp.pot})</span>
              </div>
              <button onclick="window.App.swapFirstAndAcademy('${fp.id}', '${ap.id}')" class="btn px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold whitespace-nowrap">
                🔁 맞교체
              </button>
            </div>
          `).join('')}
        </div>
      `, 'acad_swap');
    },

    swapFirstAndAcademy(firstPlayerId, acadPlayerId) {
      const st = this.state;
      const fIdx = st.roster.findIndex(p => p.id === firstPlayerId);
      const aIdx = (st.academyRoster || []).findIndex(p => p.id === acadPlayerId);
      if (fIdx < 0 || aIdx < 0) return;
      const fp = st.roster[fIdx];
      const ap = st.academyRoster[aIdx];
      st.roster[fIdx] = ap;
      st.academyRoster[aIdx] = fp;
      this.closeSubModal();
      this.save();
      this.renderAll();
      if (this._activeModalKey === 'academy') this.openAcademy();
      this.toast(`🔁 콜업 완료! ⬆️ ${ap.name} (1군 합류) ↔ ⬇️ ${fp.name} (2군 파견)`);
    },

    runAcademyWeeklyMatches() {
      const st = this.state;
      if (!Array.isArray(st.academyRoster) || st.academyRoster.length === 0) return null;
      if (!st.academyRecord) st.academyRecord = { wins: 0, losses: 0, lastLog: '' };

      const trainLv = st.facilities.train || 1;
      const aLv = st.facilities.analyst || 1;
      const diff = this.getDiffConfig();

      // 2군 로스터 평균 OVR (5명 미만이면 연습생 OVR 62 보충 시뮬레이션)
      const sorted = [...st.academyRoster].sort((a, b) => b.ovr - a.ovr).slice(0, 5);
      let powSum = sorted.reduce((s, p) => s + p.ovr, 0);
      for (let k = sorted.length; k < 5; k++) powSum += 62;
      const myAcadAvg = powSum / 5;
      const oppAcadAvg = 63 + Math.min(15, (st.season - 1) * 1.4) + (diff.aiStartBonus || 0) * 0.8 + rand(-4, 5);
      const win = (myAcadAvg + (trainLv - 1) * 0.6 + (aLv - 1) * 0.4 + rand(-5, 5)) >= oppAcadAvg;

      if (win) st.academyRecord.wins++;
      else st.academyRecord.losses++;

      const oppAcademyNames = ['골든 피닉스 2군', '섀도우 드래곤즈 2군', '크림슨 타이탄즈 2군', '실버 호크스 아카데미', '블루 웨이브 루키즈', '아이언 울브즈 2군'];
      const oppName = pick(oppAcademyNames);
      const logs = [];

      st.academyRoster.forEach(p => {
        p.acadGames = (p.acadGames || 0) + 1;
        if (win) p.acadWins = (p.acadWins || 0) + 1;

        const statKeys = [['mech', 'maxMech'], ['macro', 'maxMacro'], ['team', 'maxTeam']];
        const gainedOvr=Dev762.grow(st,p,true,false,win);
        if(gainedOvr&&!st.league)p.salary=calcMarketSalary(p.ovr,p.pot,p);
        // 3) 21세 이하 유망주 잠재력 돌파 또는 모스트 영웅 추가 습득
        if (p.age <= 21 && p.pot < 99 && Math.random() < 0.05 + trainLv * 0.015) {
          const [k, mk] = Care.target(p,statKeys,pick(statKeys));
          if (p[mk] < 99) {
            p[mk]++;
            p.pot = Math.round((p.maxMech + p.maxMacro + p.maxTeam) / 3);
            logs.push(`✨${p.name} 잠재력 돌파(${p.pot})`);
          }
        } else if ((p.most || []).length < 3 && Math.random() < 0.14) {
          const allowed = getPosAllowedRoles(p.pos);
          const unlocked = this.getUnlockedHeroes().filter(h => !(p.most || []).includes(h.id) && allowed.includes(h.role === 'SUPPORT' ? 'HEALER' : h.role));
          if (unlocked.length) {
            const nh = pick(unlocked);
            p.most.push(nh.id);
            logs.push(`🎯${p.name} 모스트 [${nh.name}] 습득`);
          }
        }

        if (gainedOvr) logs.push(`${p.name} OVR ${p.ovr}`);
      });

      const summary = `vs ${oppName} ${win ? '승리 🏆' : '패배'} (${st.academyRecord.wins}승 ${st.academyRecord.losses}패)`;
      st.academyRecord.lastLog = summary;
      return { win, oppName, summary, logs };
    },

    openAcademy() {
      const st = this.state;
      const firstList = st.roster || [];
      const acadList = st.academyRoster || [];
      const rec = st.academyRecord || { wins: 0, losses: 0, lastLog: '' };
      const acadCost = acadList.reduce((s, p) => s + calcAcademySalary(p), 0);

      this.openModal(`
        <div class="p-4 border-b border-emerald-500/40 bg-gradient-to-r from-emerald-950/60 to-slate-900 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-emerald-300">🎓 아카데미 2군 육성 센터 (${acadList.length}/${MAX_ACADEMY_TEAM}명)</h3>
            <p class="text-xs text-slate-300">${st.league?"격주":"매주"} 2군 자동 경기 출전 &amp; 경험치 획득 · 2군 계약 단가 50% 감면 (총 ${formatKRW(acadCost)}/주)</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-3 text-xs">
          <div class="p-2.5 rounded-xl bg-slate-900/90 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2">
            <button class="btn text-sky-300" onclick="Flow762.report()">성장 추세 · 승격 추천</button><span>📊 시즌 ${st.season} 2군 리그 성적: <b class="text-emerald-300">${rec.wins}승 ${rec.losses}패</b>${rec.lastLog ? ` · <span class="text-slate-400">최근: ${rec.lastLog}</span>` : ''}</span>
            <span class="text-[11px] text-amber-300 font-bold">1군 정원 ${firstList.length}/${MAX_FIRST_TEAM} · 2군 정원 ${acadList.length}/${MAX_ACADEMY_TEAM}</span>
          </div>

          <div class="space-y-2">
            <div class="font-extrabold text-emerald-300">🌱 아카데미 2군 소속 선수 (${acadList.length}/${MAX_ACADEMY_TEAM}명) — ⬆️ 1군 콜업 가능</div>
            ${acadList.length ? acadList.map(p => {
              const pg = potGrade(p.pot);
              const xp = p.acadExp || 0;
              return `
                <div class="p-3 rounded-xl bg-slate-900/85 border border-slate-800 space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-extrabold shrink-0">2군·${p.pos}</span>
                      <div class="min-w-0"><span class="font-extrabold text-sm text-white whitespace-nowrap">${p.name}</span><div data-traits class="flex flex-wrap gap-1 mt-1">${Traits.badges(p)}</div></div>
                      <span class="text-[11px] text-slate-400">${p.age}세</span>
                    </div>
                    <span class="text-[10px] px-1.5 py-0.5 rounded border ${pg.cls} font-bold shrink-0">포텐 ${pg.g} (${p.pot})</span>
                  </div>
                  <div class="flex items-center justify-between text-[11px]">
                    <span class="text-amber-300 font-extrabold">OVR ${p.ovr} <span class="text-slate-400 font-normal">(⚔️${p.mech} 🧠${p.macro} 🤝${p.team})</span></span>
                    <span class="text-cyan-300 font-bold">2군 ${p.acadGames || 0}전 · XP ${xp}/100</span>
                  </div>
                  <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div class="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 rounded-full" style="width:${Math.min(100, xp)}%"></div>
                  </div>
                  <div class="grid grid-cols-3 gap-1.5">
                    <button onclick="window.App.openPlayerDetail('${p.id}')" class="btn py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200">📋 상세</button>
                    <button onclick="window.App.callUpFromAcademy('${p.id}', true)" class="btn py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-extrabold">⬆️ 1군 콜업</button>
                    <button onclick="window.App.sellPlayer('${p.id}', false); window.App.openAcademy()" class="btn py-1.5 rounded-lg bg-amber-600/90 hover:bg-amber-500 text-white text-[11px] font-bold">💰 판매</button>
                  </div>
                </div>
              `;
            }).join('') : '<div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-center text-slate-400">2군에 선수가 없습니다. 아래 1군 선수 중 육성할 선수를 2군으로 파견해 보세요.</div>'}
          </div>

          <div class="space-y-2 pt-2 border-t border-slate-800">
            <div class="font-extrabold text-sky-300">⭐ 1군 로스터 (${firstList.length}/${MAX_FIRST_TEAM}명) — ⬇️ 2군 파견 가능 (최소 5명 유지)</div>
            ${firstList.map((p, idx) => {
              const pg = potGrade(p.pot);
              const canSend = firstList.length > 5 && acadList.length < MAX_ACADEMY_TEAM;
              return `
                <div class="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${idx < 5 ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-700 text-slate-300'}">${idx < 5 ? '주전·' + p.pos : '벤치·' + p.pos}</span>
                      <b class="text-white text-xs sm:text-sm whitespace-nowrap">${p.name}</b><div data-traits class="flex flex-wrap gap-1">${Traits.badges(p)}</div>
                      <span class="text-[10px] px-1.5 py-0.5 rounded border ${pg.cls} font-bold">${pg.g}</span>
                    </div>
                    <div class="text-[11px] text-slate-400 mt-0.5">${p.age}세 · OVR <b class="text-amber-300">${p.ovr}</b> → 최대 ${p.pot}</div>
                  </div>
                  <button ${!canSend ? 'disabled' : ''} onclick="window.App.sendToAcademy('${p.id}', true)" class="btn px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold whitespace-nowrap shrink-0">
                    ⬇️ 2군 파견
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `, 'academy');
    },

    // ==================== 로비 화면 ====================
    renderLobby() {
      const st = this.state;
      const cur = this.getCurrentWeekMatch();
      const totalSalary = st.roster.reduce((a, p) => a + p.salary, 0) + (st.academyRoster || []).reduce((a, p) => a + calcAcademySalary(p), 0);
      const curTac = this.getCoachTactic();
      const map = cur ? this.getSeriesMap(cur.mode, cur.gameNum || 1) : D.MAPS[(st.week + st.season) % D.MAPS.length];
      const baseInc = this.calcWeeklyIncomeBreakdown(false, false);
      const winInc = this.calcWeeklyIncomeBreakdown(true, false);
      const actDone = st.activityDoneWeek === this.getWeekKey();
      const mktLv = st.facilities.marketing || 1;
      const streamGain = Math.round(((250 + Math.min(st.fanBase || 100, 300) * 1.0) * (1 + (mktLv - 1) * 0.15)) / 10) * (st.league?5:10);
      const promoGain = (500 + (mktLv - 1) * 90)/(st.league?2:1);
      const isTW = this.isTransferWindow();
      const renewalDone = st.renewalDoneSeason === st.season;

      const renderPlayerCard = (p, isStarter) => {
        const pg = potGrade(p.pot);
        const gap = Math.max(0, p.pot - p.ovr);
        const isSwapSrc = this.swapSourceId === p.id;
        const canSellCard = st.roster.length > 5;
        return `
          <div class="p-3 rounded-xl border transition ${isSwapSrc ? 'bg-sky-950/60 border-sky-400' : 'bg-slate-900/80 border-slate-800'}">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${isStarter ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40' : 'bg-slate-700 text-slate-300'} whitespace-nowrap shrink-0">${isStarter ? p.pos : '벤치·' + p.pos}</span>
                <span class="font-extrabold text-sm sm:text-base text-white whitespace-nowrap">${p.name}</span>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <span class="text-[11px] text-slate-400 whitespace-nowrap">${p.age}세</span>
                <span class="text-[10px] px-1.5 py-0.5 rounded border font-bold ${pg.cls} whitespace-nowrap">포텐 ${pg.g}</span>
              </div>
            </div>
            <div class="grid ${canSellCard ? 'grid-cols-4' : 'grid-cols-2'} gap-1 mt-2">
              <button onclick="window.App.openPlayerDetail('${p.id}')" class="btn py-1.5 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 whitespace-nowrap">📋 상세</button>
              <button onclick="window.App.clickSwap('${p.id}')" class="btn py-1.5 px-1.5 rounded-lg ${isSwapSrc ? 'bg-sky-600 text-white' : 'bg-slate-800 text-sky-300 border border-slate-700'} text-[11px] font-bold whitespace-nowrap">${isSwapSrc ? '✓ 선택' : '🔁 교체'}</button>
              ${canSellCard ? `<button ${(st.academyRoster || []).length >= MAX_ACADEMY_TEAM ? 'disabled' : ''} onclick="window.App.sendToAcademy('${p.id}', false)" class="btn py-1.5 px-1.5 rounded-lg bg-emerald-700/90 hover:bg-emerald-600 text-white text-[11px] font-bold whitespace-nowrap">⬇️ 2군</button>` : ''}
              ${canSellCard ? (this.getSellLockRemaining(p) > 0
                ? `<button disabled title="영입 후 3주 보호 기간" class="btn py-1.5 px-1.5 rounded-lg bg-slate-800 text-slate-400 border border-slate-700 text-[10px] font-bold whitespace-nowrap">🔒 ${this.getSellLockRemaining(p)}주</button>`
                : `<button onclick="window.App.sellPlayer('${p.id}', false)" class="btn py-1.5 px-1.5 rounded-lg bg-amber-600/90 hover:bg-amber-500 text-white text-[11px] font-bold whitespace-nowrap">💰 판매</button>`) : ''}
            </div>

            <div class="mt-2">${p.age>=35&&p.contract<=1?'<b class="text-xs text-amber-300">시즌 말 은퇴 예정</b>':''}
              <div class="flex items-center justify-between text-[11px] mb-1">
                <span class="font-extrabold text-amber-300">OVR ${p.ovr} <span class="text-slate-400 font-normal">→ 최대 ${p.pot} (+${gap})</span></span>
                <span class="text-slate-300">컨디션 <b class="${p.cond >= 80 ? 'text-emerald-400' : (p.cond >= 60 ? 'text-amber-300' : 'text-rose-400')}">${Math.round(p.cond)}%</b></span>
              </div>
              <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden relative">
                <div class="absolute inset-y-0 left-0 bg-amber-400/35 rounded-full" style="width:${p.pot}%"></div>
                <div class="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-500 to-emerald-400 rounded-full" style="width:${p.ovr}%"></div>
              </div>
            </div>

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

            <div class="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-300">
              <div class="flex flex-wrap items-center gap-1.5">
                <span data-traits class="flex flex-wrap gap-1">${Traits.badges(p)}</span>
                <span class="text-slate-500">|</span>
                <span class="text-slate-400">모스트: ${(p.most || []).map(id => `<b class="text-slate-200">${D.HERO_MAP[id] ? D.HERO_MAP[id].name : ''}</b>`).join(', ')}</span>
                <span class="text-[10px] px-1.5 py-0.2 rounded border font-bold ${getPlayerMostProfile(p).cls}">${getPlayerMostProfile(p).label}</span>
              </div>
              <button class="btn text-indigo-200 bg-indigo-950/60 border border-indigo-500/40 px-2 py-1 rounded-lg" onclick="App.openPlayerDetail('${p.id}')">개인 훈련 · ${trainingNames[p.training.goal]}${p.training.heroId?' · '+D.HERO_MAP[p.training.heroId].name:''}</button>
              <div class="text-slate-400 whitespace-nowrap">
                계약 단가 <b class="text-emerald-300">${formatKRW(p.salary)}</b> · 잔여 <b class="${p.contract <= 1 ? 'text-amber-300' : 'text-slate-200'}">${p.contract}시즌</b>
              </div>
            </div>
          </div>
        `;
      };

      let heroCardHtml = '';
      if (cur) {
        const isPO = cur.mode === 'playoff';
        const isMS = cur.mode === 'masters';
        const isBo3 = cur.bo === 3;
        const borderCls = isMS ? 'border-amber-400/70 bg-gradient-to-r from-amber-950/40 to-indigo-950/40' : (isPO ? 'border-purple-400/70 bg-gradient-to-r from-purple-950/40 to-slate-900' : 'border-sky-500/40');
        const labelCls = isMS ? 'text-amber-300' : (isPO ? 'text-purple-300' : 'text-sky-400');
        heroCardHtml = `
          <section class="card p-3.5 ${borderCls} space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="w-full">
                <div class="flex items-center justify-between gap-2">
                  <div class="text-[11px] font-extrabold ${labelCls}">${cur.label}</div>
                  ${isBo3 ? `<span class="text-[10px] px-2 py-0.5 rounded-full font-extrabold ${isMS ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50' : 'bg-purple-500/25 text-purple-200 border border-purple-400/50'}">2선승제 (Bo3)</span>` : ''}
                </div>
                <div class="text-base font-extrabold text-white mt-0.5">
                  ${this.getMyTeamName()} <span class="text-slate-400 font-normal">vs</span> ${cur.opponent.badge} ${cur.opponent.name}
                  <span class="text-xs font-bold text-amber-300 ml-1">(OVR ${cur.opponent.avgOvr})</span>
                </div>
                <div class="text-xs text-slate-400 mt-0.5">전장: <b class="text-slate-200">${map.icon} ${map.name}</b> · 팬덤 <b class="text-pink-300">♥ ${st.fanBase || 100}</b>${(st.winStreak || 0) >= 2 ? ` · <b class="text-amber-300">🔥 ${st.winStreak}연승</b>` : ''}</div>
                ${cur.mode === 'regular' ? `
                <div class="text-[11px] text-slate-300 mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
                  <span>기본수입 <b class="text-emerald-400">+${formatKRW(baseInc.totalIncome)}</b> (승리 시 <b class="text-emerald-300">+${formatKRW(winInc.totalIncome)}</b>)</span>
                  <span>· 주간 급여 <b class="text-rose-400">-${formatKRW(baseInc.totalSalary)}</b></span>
                  <span>· 코치 −${formatKRW(baseInc.coachPay)} · 시설 −${formatKRW(baseInc.upkeep)} · 리그 지원 +${formatKRW(baseInc.league)}</span>
                  <span>· 주전캡 <b class="${baseInc.luxuryTax > 0 ? 'text-rose-400' : 'text-sky-300'}">${formatKRW(baseInc.starterSalary)}/${formatKRW(baseInc.salaryCap)}</b>${baseInc.luxuryTax > 0 ? ` <b class="text-rose-400">(사치세 -${formatKRW(baseInc.luxuryTax)})</b>` : ''}</span>
                </div>` : `
                <div class="text-[11px] text-amber-200 mt-1">
                  ${isMS
                    ? (isBo3 ? '🌍 국제 마스터즈 결승전 (3판 2승제)! 2세트를 먼저 선취하면 세계 제패 상금 +3억원 & 국제 트로피 획득!' : '🌍 세계 최강 해외 구단과의 4강 단판전! 승리 시 3판 2승제 결승전 진출!')
                    : st.league?(st.tier>1?'승격 PO · 결승 두 세트 선취 시 승격':'프리미어 PO · 결승 진출 두 팀 모두 국제대회 출전'):(isBo3 ? '🏆 플레이오프 결승전 (3판 2승제)! 2세트를 먼저 선취하면 리그 우승 +1억 5,000만원 & 🌍 국제 마스터즈 진출!' : '🏆 상위 4팀 플레이오프 4강 단판전! 승리 시 3판 2승제 결승전 진출!')}
                </div>`}
              </div>
            </div>

            ${isBo3 ? this.renderSeriesBoxHtml(cur.myMatch, cur.opponent, isMS ? 'amber' : 'purple') : ''}

            <div class="p-2 rounded-xl bg-slate-950/75 border border-indigo-500/35 flex items-center justify-between gap-2 text-xs">
              <div class="min-w-0 truncate">
                <span class="text-slate-400">감독 전술:</span>
                <b class="text-indigo-300">${curTac.name}</b>
                <span class="text-[10px] text-slate-400 ml-1">(${curTac.summary})</span>
              </div>
              <button onclick="window.App.openTacticsModal(false)" class="btn px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-extrabold whitespace-nowrap shrink-0">📋 전술 변경</button>
            </div>

            <div class="grid grid-cols-3 gap-2">
              <button onclick="window.App.startDraft()" class="btn col-span-2 py-2.5 rounded-xl bg-gradient-to-r ${isMS ? 'from-amber-500 to-rose-600' : (isPO ? 'from-purple-600 to-indigo-600' : 'from-sky-600 to-indigo-600')} hover:brightness-110 text-white font-extrabold text-sm shadow-lg">
                ${isBo3 ? `⚔️ ${cur.gameNum}세트 밴픽 시작` : '⚔️ 밴픽 &amp; 경기 시작'}
              </button>
              <button onclick="window.App.quickSkipFromLobby()" class="btn py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold text-xs sm:text-sm whitespace-nowrap">
                ${isBo3 ? `⚡ ${cur.gameNum}세트 스킵` : '⚡ 1경기 스킵'}
              </button>
            </div>
          </section>
        `;
      } else if (isTW) {
        heroCardHtml = `
          <section class="card p-4 border-emerald-400/70 bg-gradient-to-r from-emerald-950/40 to-sky-950/40 space-y-3">
            <div>
              <div class="text-[11px] font-extrabold text-emerald-300">💼 시즌 ${st.season} 스토브리그 (이적 기간 오픈!)</div>
              <div class="text-base font-extrabold text-white mt-0.5">FA 영입 &amp; S급 비밀 입찰 경매가 열렸습니다!</div>
              ${st.league?League.summary():'만료 선수 재계약 및 은퇴 여부를 확인하세요.'}
              <div class="text-xs text-slate-300 mt-1">이적 기간 동안만 FA 영입과 S급 경매 입찰이 가능합니다. 재계약과 전력 보강을 마친 뒤 다음 시즌을 개막하세요.</div><div class="text-xs text-amber-300 mt-2">다음 시즌 개막 시 15억 초과 신규 흑자 중 예상 배분금 ${formatKRW(C.dividend(st.openingCash,st.money,st.league))} · 주간 재정에서 확인</div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button onclick="window.App.openTransfer('fa')" class="btn py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs">📋 FA 영입</button>
              <button onclick="window.App.openTransfer('auction')" class="btn py-2.5 rounded-xl ${st.auctionDoneSeason === st.season ? 'bg-slate-700 text-slate-300' : 'bg-rose-600 hover:bg-rose-500 text-white'} font-extrabold text-xs">${st.auctionDoneSeason === st.season ? '✅ 경매 마감' : '🔥 S급 경매 (1회)'}</button>
              <button onclick="window.App.openRenewalModal()" class="btn py-2.5 rounded-xl ${renewalDone ? 'bg-slate-700 text-emerald-300' : 'bg-amber-500 text-slate-950'} font-extrabold text-xs">
                ${renewalDone ? '✅ 재계약 완료' : '✍️ 만료 재계약'}
              </button>
              <button onclick="window.App.startNextSeason()" class="btn py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white font-extrabold text-xs ${!renewalDone ? 'opacity-55' : ''}">
                🚀 시즌 ${st.season + 1} 개막
              </button>
            </div>
          </section>
        `;
      }

      const incTrades = Flow762.valid(st);
      const incomingBannerHtml = incTrades.length ? `
        <section class="card p-3 border-amber-400/70 bg-gradient-to-r from-indigo-950/60 to-amber-950/40 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[11px] font-extrabold text-amber-300">📩 타 구단 트레이드 역제안 도착 (${incTrades.length}건)</div>
            <div class="text-xs text-slate-200 truncate mt-0.5">
              <b>${incTrades[0].fromTeamBadge} ${incTrades[0].fromTeamName}</b>에서 <b>[${incTrades[0].wantPos}] ${incTrades[0].wantPlayerName}</b> 영입을 제안했습니다!
            </div>
          </div>
          <button onclick="window.App.openTransfer('incoming')" class="btn px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold whitespace-nowrap shrink-0">
            확인하기
          </button>
        </section>
      ` : '';

      const prevY = window.scrollY;
      const el = document.getElementById('screen-lobby');
      el.innerHTML = `
        ${League.banner(st)}
        ${incomingBannerHtml}
        ${heroCardHtml}

        ${st.phase === 'regular' ? `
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
        </section>` : ''}

        <!-- 구단 메뉴 바 -->
        <section class="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
          <button onclick="window.App.openStandings()" class="btn card py-2.5 px-1.5 text-center hover:border-sky-400 text-xs font-bold text-amber-300 whitespace-nowrap">🏆 순위표</button>
          <button onclick="window.App.openAcademy()" class="btn card py-2.5 px-1.5 text-center hover:border-emerald-400 text-xs font-bold text-emerald-300 whitespace-nowrap">🎓 아카데미</button>
          <button onclick="window.App.openTacticsModal(false)" class="btn card py-2.5 px-1.5 text-center hover:border-indigo-400 text-xs font-bold text-indigo-300 whitespace-nowrap">📋 전술</button>
          <button onclick="window.App.openTransfer('${isTW ? 'fa' : 'trade'}')" class="btn card py-2.5 px-1.5 text-center hover:border-sky-400 text-xs font-bold text-teal-300 whitespace-nowrap">${isTW ? '🔥 이적시장' : '🤝 트레이드'}</button>
          <button onclick="window.App.openFacilities()" class="btn card py-2.5 px-1.5 text-center hover:border-sky-400 text-xs font-bold text-sky-300 whitespace-nowrap">🏢 시설</button>
          <button onclick="window.App.openSponsors()" class="btn card py-2.5 px-1.5 text-center hover:border-sky-400 text-xs font-bold text-purple-300 whitespace-nowrap">🤝 스폰서</button>
          <button onclick="window.App.openCodex()" class="btn card py-2.5 px-1.5 text-center hover:border-sky-400 text-xs font-bold text-cyan-300 whitespace-nowrap">📖 도감</button>
        </section>
        <section class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <button class="btn card text-sky-300 py-3 font-bold" onclick="App.openStaff()">코칭 스태프 · ${st.staff.length}/6</button>
          <button class="btn card text-emerald-300 py-3 font-bold" onclick="App.openSearch()">스카우트 · ${st.scouting.reports.length}명</button>
          <button class="btn card text-amber-300 py-3 font-bold" onclick="App.openFinance()">주간 재정</button><button class="btn card py-3 font-bold text-purple-300" onclick="App.historyHome()">🏛 역사 · 명예</button>
        </section>${this.retireNotice()}

        <!-- 주전 로스터 (5인) -->
        <section class="card p-3 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <h2 class="text-sm font-extrabold text-sky-300">⭐ 주전 로스터 (5인)</h2>
              ${(() => {
                const mb = evaluateLineupMostBalance(st.roster.slice(0, 5));
                return `<span class="text-[10px] px-2 py-0.5 rounded-full border font-extrabold ${mb.cls}">${mb.badge}</span>`;
              })()}
            </div>
            <div class="flex items-center gap-2">
              <button onclick="window.App.autoBalanceLineupByMost()" class="btn px-2 py-0.5 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-white text-[10px] font-extrabold whitespace-nowrap">⚡ 모스트 맞춤</button>
              <button onclick="window.App.openPatchNotes()" class="text-[11px] text-cyan-300 hover:underline font-bold">📰 패치노트</button>
              <button onclick="window.App.openHallOfFame()" class="text-[11px] text-amber-300 hover:underline font-bold">🏆 우승기록</button>
              <button onclick="window.App.newGame(true)" class="text-[11px] text-slate-400 hover:text-rose-400">🔄 새 게임</button>
            </div>
          </div>
          <div class="flex items-center justify-between gap-2 rounded-xl bg-indigo-950/40 p-2 border border-indigo-500/30">
            <div class="text-[11px] text-slate-300"><b class="text-indigo-200">코칭 스태프 · ${st.care?Care.modes[st.care.mode]:st.autoCare?'기존 자동 관리':'직접 관리'}</b>
              <p>${st.care?.reports?.length?'최근 W'+(st.care.reports[0].week%100)+' 보고서 · 지출 '+st.care.reports[0].spent+'만 원':'육성 방침 · 개별 지시 · 예산'}</p></div>
            <button type="button" id="auto-care" onclick="App.carePanel()" class="btn shrink-0 py-2 px-3 text-xs font-bold rounded-lg bg-indigo-600 text-white">업무 위임</button>
          </div><div class="actions762"><button onclick="Flow762.report()">시즌 누적 훈련</button><button onclick="Recruit.market()">영입 분석</button><button onclick="Recruit.market(true)">관심 목록</button>
           ${st.phase==='transfer'?'<button onclick="Flow762.bulk()">일괄 재계약</button>':st.phase==='regular'?'<button onclick="Flow762.auto()">자동 경기 진행</button>':''}
           ${st.run762&&st.phase==='regular'?'<span>W'+st.run762.to+'까지 · '+(st.run762.reason||'이어서 진행 가능')+'</span>':''}</div>
          <div class="space-y-2">
            ${st.roster.slice(0, 5).map(p => renderPlayerCard(p, true)).join('')}
          </div>
        </section>

        <!-- 1군 벤치 로스터 (최대 2명 · 1군 정원 7명) -->
        <section class="card p-3 space-y-2">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-extrabold text-slate-300">🪑 1군 벤치 (${Math.max(0, st.roster.length - 5)}/${MAX_FIRST_TEAM - 5}명 · 1군 총 ${st.roster.length}/${MAX_FIRST_TEAM}명)</h2>
            <div class="flex items-center gap-2">
              <button onclick="Flow762.auto()" class="text-[11px] text-rose-400 hover:underline font-bold">⏩ 자동 진행</button>
              <span class="text-[11px] text-slate-400">🔁 주전↔벤치</span>
            </div>
          </div>
          <div class="space-y-2">
            ${st.roster.slice(5).length
              ? st.roster.slice(5).map(p => renderPlayerCard(p, false)).join('')
              : '<div class="text-xs text-slate-500 text-center py-2.5">1군 벤치가 비어 있습니다. 아카데미 2군에서 콜업하거나 이적시장에서 영입하세요.</div>'}
          </div>
        </section>

        <!-- 아카데미 2군 (최대 7명 · 매주 자동 경기 & 경험치 성장) -->
        <section class="card p-3 border-emerald-500/35 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-extrabold text-emerald-300">🎓 아카데미 2군 (${(st.academyRoster || []).length}/${MAX_ACADEMY_TEAM}명)</h2>
              <div class="text-[11px] text-slate-400">2군 전적 <b class="text-emerald-300">${(st.academyRecord && st.academyRecord.wins) || 0}승 ${(st.academyRecord && st.academyRecord.losses) || 0}패</b> · 매주 자동 경기 경험치 &amp; 빠른 성장</div>
            </div>
            <button onclick="window.App.openAcademy()" class="btn px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold whitespace-nowrap">🎓 2군 관리</button>
          </div>
          <div class="space-y-2">
            ${(st.academyRoster || []).length
              ? (st.academyRoster || []).map(p => {
                  const pg = potGrade(p.pot);
                  const xp = p.acadExp || 0;
                  return `
                    <div class="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                      <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5 min-w-0">
                          <span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-extrabold shrink-0">2군·${p.pos}</span>
                          <div class="min-w-0"><span class="font-extrabold text-sm text-white whitespace-nowrap">${p.name}</span><div data-traits class="flex flex-wrap gap-1 mt-1">${Traits.badges(p)}</div></div>
                          <span class="text-[11px] text-slate-400">${p.age}세</span>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                          <span class="text-[10px] px-1.5 py-0.5 rounded border ${pg.cls} font-bold">포텐 ${pg.g}</span>
                        </div>
                      </div>
                      <div class="flex items-center justify-between text-[11px]">
                        <span class="font-extrabold text-amber-300">OVR ${p.ovr} <span class="text-slate-400 font-normal">→ 최대 ${p.pot} (⚔️${p.mech} 🧠${p.macro} 🤝${p.team})</span></span>
                        <span class="text-cyan-300 font-bold">XP ${xp}/100</span>
                      </div>
                      <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div class="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 rounded-full" style="width:${Math.min(100, xp)}%"></div>
                      </div>
                      <div class="grid grid-cols-3 gap-1.5 pt-0.5">
                        <button onclick="window.App.openPlayerDetail('${p.id}')" class="btn py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200">📋 상세</button>
                        <button onclick="window.App.callUpFromAcademy('${p.id}', false)" class="btn py-1.5 px-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-extrabold">⬆️ 1군 콜업</button>
                        <button onclick="window.App.sellPlayer('${p.id}', false)" class="btn py-1.5 px-2 rounded-lg bg-amber-600/90 hover:bg-amber-500 text-white text-[11px] font-bold">💰 판매</button>
                      </div>
                    </div>
                  `;
                }).join('')
              : '<div class="text-xs text-slate-500 text-center py-2.5">아카데미 2군이 비어 있습니다. 키울 유망주를 ⬇️ 2군 버튼으로 파견해 보세요!</div>'}
          </div>
        </section>
      `;
      if (prevY > 0 && !el.classList.contains('hidden')) {
        window.scrollTo(0, prevY);
        requestAnimationFrame(() => window.scrollTo(0, prevY));
      }
    },

    openHallOfFame() {
      const tr = this.state.trophies || { league: 0, masters: 0, history: [] };
      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <h3 class="text-base font-extrabold text-amber-300">🏆 역대 우승 기록 · 구단 활약상</h3>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-3">
          <div class="grid grid-cols-2 gap-2 text-center">
            <div class="p-3 rounded-xl bg-purple-950/40 border border-purple-500/40">
              <div class="text-xs text-purple-300 font-bold">🏆 리그 플레이오프 우승</div>
              <div class="text-2xl font-extrabold text-white mt-1">${tr.league}회</div>
            </div>
            <div class="p-3 rounded-xl bg-amber-950/40 border border-amber-400/50">
              <div class="text-xs text-amber-300 font-bold">🌍 국제 마스터즈 우승</div>
              <div class="text-2xl font-extrabold text-amber-300 mt-1">${tr.masters}회</div>
            </div>
          </div>
          <div class="space-y-1.5">
            <div class="text-xs font-extrabold text-slate-300">📜 시즌별 기록</div>
            ${tr.history && tr.history.length ? tr.history.slice().reverse().map(h => `
              <div class="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-xs space-y-1.5">
                <div class="flex items-center justify-between">
                  <span class="font-bold text-white">시즌 ${h.season} · 정규 ${h.rank}위 (${h.record})</span>
                  <span class="text-amber-300 font-bold">${h.result}</span>
                </div>
                ${h.awards ? `
                  <div class="pt-1.5 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-1 text-[11px] text-slate-300">
                    <div>👑 <span class="text-slate-400">MVP:</span> <b class="text-amber-300">${h.awards.mvp}</b></div>
                    <div>⚔️ <span class="text-slate-400">최다킬:</span> <b class="text-rose-300">${h.awards.killer}</b></div>
                    <div>🌟 <span class="text-slate-400">최고영웅:</span> <b class="text-cyan-300">${h.awards.bestHero}</b></div>
                  </div>
                ` : ''}
              </div>
            `).join('') : '<div class="text-xs text-slate-500 text-center py-4">아직 완료된 시즌 기록이 없습니다.</div>'}
          </div>
        </div>
      `, 'hof');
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

    autoBalanceLineupByMost() {
      const r = this.state.roster;
      if (!Array.isArray(r) || r.length < 5) return;
      const starters = selectBalancedStartersFromPool(r);
      const starterIds = new Set(starters.map(p => p.id));
      const bench = r.filter(p => !starterIds.has(p.id));
      this.state.roster = [...starters, ...bench];
      this.swapSourceId = null;
      const mb = evaluateLineupMostBalance(starters);
      this.save();
      this.renderAll();
      this.toast(`⚡ 모스트 기반 주전 배치 완료! ${mb.badge}`);
    },

    // ==================== 선수 상세 모달 (z-[70]) ====================
    findPlayerAnywhere(id) {
      const inRoster = this.state.roster.find(p => p.id === id);
      if (inRoster) return inRoster;
      const inAcad = (this.state.academyRoster || []).find(p => p.id === id);
      if (inAcad) return inAcad;
      const inFa = this.state.faPool.find(p => p.id === id);
      if (inFa) return inFa;
      if (this.auction && this.auction.player && this.auction.player.id === id) return this.auction.player;
      for (const t of [...this.state.aiTeams,...(this.state.masters?.intlTeams||[])]) {
        const found = t.roster.find(p => p.id === id);
        if (found) return found;
      }
      return null;
    },

    getScoutCost() {
      return C.inspectCost(this.state);


    },

    isMyPlayer(id) {
      return this.state.roster.some(p => p.id === id) || (this.state.academyRoster || []).some(p => p.id === id);
    },

    masteryBadge(p,id) {
      const v=M.value(p,id),g=M.info(v);
      const color=v>=90?'text-amber-300':v>=75?'text-violet-300':v>=60?'text-sky-300':v>=40?'text-slate-200':'text-rose-300';
      return `<span class="font-bold whitespace-nowrap ${color}" title="체력·공격력 ${g.percent}%">${g.grade} ${v} <span class="font-normal">${g.percent>0?'+':''}${g.percent}%</span></span>`;
    },

    setTraining(playerId,goal,heroId=null) {
      const p=this.findPlayerAnywhere(playerId);
      if (!p || !this.isMyPlayer(playerId) || !Object.hasOwn(trainingNames,goal)) return;
      const pool=strongest(p,this.getUnlockedHeroes());
      const focus=goal==='main'||goal==='newHero';
      if(focus && !heroId) heroId=(goal==='main'?pool[0]:[...pool].reverse().find(h=>getPosAllowedRoles(p.pos).includes(h.role))||pool.at(-1)).id;
      if(focus && !pool.some(h=>h.id===heroId)) return;
      if(focus&&p.mastery[heroId]>=100&&!confirm("숙련도 100입니다. 추가 숙련도 없이 훈련할까요?"))return this.openPlayerDetail(playerId); p.training={goal,heroId:focus?heroId:null,manual:true};
      if(this.state.care)this.state.care.personal[p.id]={type:7,priority:1};
      this.save();
      this.openPlayerDetail(playerId);
    },

    renderMastery(p) {
      const available=strongest(p,this.getUnlockedHeroes());
      const availableIds=new Set(available.map(h=>h.id));
      const locked=D.HEROES.filter(h=>!availableIds.has(h.id));
      const {goal,heroId}=p.training;
      const focus=goal==='main'||goal==='newHero';
      const sorted=goal==='newHero'?[...available].reverse():available;
      const explain={
        basic:'포지션 내 상위 영웅 3명을 순환하며 연습 +1 · 1군은 자동 관리가 꺼진 상태에서 기본기 2주 연속, 이번 주 구단 활동이 없으면 컨디션 +2 (96까지)',
        main:'숙련도 높은 순으로 표시합니다. 지정 영웅 집중 훈련 +3',
        newHero:'숙련도 낮은 순으로 표시합니다. 지정 영웅 집중 훈련 +3',
        position:'해당 포지션의 숙련도가 가장 낮은 영웅으로 연습 경기 +1',
        rest:'컨디션 +3 · 구단 집중 휴식과 중복되지 않습니다.'
      };
      const last=p.lastTraining;
      const row=h=>{
        const open=availableIds.has(h.id);
        const v=M.value(p,h.id);
        return `<div data-mastery-id="${h.id}" class="flex items-center gap-2 rounded-lg bg-slate-950/70 p-2 ${open?'':'opacity-60'}">
          <img class="w-8 h-8 pixel-art shrink-0" src="${SpriteEngine.getUrl(h.id)}" alt=""/>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap justify-between items-center gap-x-1"><span class="font-bold text-slate-200">${open?'':'🔒 '}${h.name}</span>${this.masteryBadge(p,h.id)}</div>${this.card75(p,h)}
            <div class="mt-1 h-1 rounded-full bg-slate-700 overflow-hidden"><div class="h-full ${v>=90?'bg-amber-400':'bg-sky-400'}" style="width:${v}%"></div></div>
          </div>
        </div>`;
      };
      return `<section id="mastery-panel" class="rounded-xl p-3 bg-slate-900/80 border border-slate-700 text-xs space-y-2">
        <div class="flex items-center justify-between gap-2"><b class="text-sky-300">영웅 숙련도</b><span class="text-slate-400">해금 ${available.length} / ${D.HEROES.length}</span></div>
        ${this.isMyPlayer(p.id)?`<div class="rounded-lg bg-indigo-950/40 p-2 space-y-2">
          <div class="flex items-center justify-between gap-2"><label for="training-goal" class="font-bold text-indigo-200">개인 훈련</label>
          ${focus&&p.mastery[heroId]>=100?"<b class=cost>숙련도 100 · 성장 없음</b>":""}<select id="training-goal" class="rounded-lg bg-slate-800 text-white border border-slate-600 p-2" onchange="App.setTraining('${p.id}',this.value)">
            ${Object.entries(trainingNames).map(([k,n])=>`<option value="${k}" ${goal===k?'selected':''}>${n}</option>`).join('')}
          </select></div>
          ${focus?`<select aria-label="집중 훈련 영웅" id="training-hero" class="w-full p-2 rounded-lg bg-slate-800 text-white border border-slate-600" onchange="App.setTraining('${p.id}','${goal}',this.value)">
            ${sorted.map(h=>`<option value="${h.id}" ${heroId===h.id?'selected':''}>${h.name} · ${M.info(p.mastery[h.id]).grade} ${p.mastery[h.id]}</option>`).join('')}
          </select>`:''}
          <p class="text-indigo-200">${Care.active(this.state)?Care.plan(this.state,p).why+' · 직접 지정 시 코치보다 우선':goal==='basic'&&this.state.autoCare&&!p.training.manual?'자동 관리 중 · 주력 영웅 집중 또는 컨디션 89 미만 시 휴식':explain[goal]}</p>
          <p class="text-[11px] text-slate-400">정규 리그 ${this.state.league?"짝수 주":"매주"} 경기 후 자동 진행 · 목표 변경 즉시 적용</p>
          ${last?`<div class="text-emerald-300">최근 훈련 · ${trainingNames[last.goal]} · 시즌 ${Math.floor(last.week/100)} W${last.week%100} · ${D.HERO_MAP[last.heroId]?.name||'컨디션'} +${last.delta}${last.recovery?' · 컨디션 +'+last.recovery:''}</div>`:''}
        </div>`:''}
        <div class="text-[11px] text-slate-400">경기 중 체력·공격력 보정에 더해 75에 A, 90에 S 분기, 100에 SS가 열립니다. 모스트 추가 보너스는 없습니다.</div>
        <details class="text-[11px] text-slate-300"><summary class="cursor-pointer text-sky-300">등급별 보정 및 성장 규칙</summary>
          <div class="grid grid-cols-2 gap-1 py-2">${[0,20,40,60,75,90,100].map(v=>{const g=M.info(v);return `<div>${g.grade} · ${v}점부터 · ${g.percent>0?'+':''}${g.percent}% · 성장 ${Math.round(g.rate*100)}%</div>`}).join('')}</div>
          ${this.state.league?"정규 +1 · 승리와 MVP 각각 +0.5":"정규 +2 · 승리와 MVP 각각 +1"} · PO +3 · 국제 +4 · 토너먼트 승리와 MVP 각각 +1. 훈련도 현재 성장 배율을 따릅니다.
        </details>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">${available.slice(0,4).map(row).join('')}</div>
        <details><summary class="text-sky-300 cursor-pointer py-1 font-bold">전체 영웅 보기 (${D.HEROES.length})</summary>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-1">${available.slice(4).concat(locked).map(row).join('')}</div>
        </details>
      </section>`;
    },

    openPlayerDetail(playerId) {
      const p = this.findPlayerAnywhere(playerId);
      if (!p) return;
      const canSeePot = this.isMyPlayer(p.id) || p.scouted;
      const pg = potGrade(p.pot);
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
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-xs font-extrabold">${p.pos}</span>
              <h3 class="text-base font-extrabold text-white">${p.name}</h3>${this.isMyPlayer(p.id)?"":Recruit.controls(p.id)}
              <span class="text-xs text-slate-400">${p.age}세</span>
            </div>
            <div class="text-xs text-slate-400 mt-0.5">계약 단가 ${formatKRW(p.salary)} · 연봉 ${formatKRW(p.salary*9)} · 잔여 ${p.contract}시즌</div>
          </div>
          <button onclick="window.App.closeSubModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold text-slate-200 whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-3">${this.isMyPlayer(p.id)?this.effectPanel(p):''}${this.careerTab(p)}
          <div class="flex items-center justify-between bg-slate-900/90 border border-slate-800 rounded-xl p-3">
            <div>
              <div class="text-[11px] text-slate-400">현재 종합 능력치 → 최대 잠재력</div>
              <div class="text-lg font-extrabold text-amber-300">
                OVR ${p.ovr} → ${canSeePot ? `${p.pot} <span class="text-xs text-emerald-400">(+${Math.max(0, p.pot - p.ovr)})</span>` : '<span class="text-slate-400">예상 '+C.range(this.state,p).join('~')+'</span>'}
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
            <section data-traits class="space-y-2">
              <div class="flex justify-between items-center"><b class="text-indigo-200">✦ 선수 고유 특성</b><span class="text-slate-400">${p.traits.length} / 3</span></div>
              <div class="leading-6 text-slate-300">${Traits.badges(p,true)}</div>
              ${p.development.last?`<p class="text-emerald-300">${p.development.last}</p>`:''}
              <details class="text-slate-400"><summary class="text-sky-300 cursor-pointer">성장 기록 및 획득 조건</summary>
                <div class="space-y-1 mt-2">
                  ${[['practice','개인 훈련',p.development.practice,27,'노력파'],['career','공식전',p.development.games,45,'승부사'],
                    ['club','연속 소속 시즌',p.development.tenure||0,4,'충성심'],['title','우승',0,1,'큰 경기의 강자']].map(([key,name,v,max,reward])=>
                    `<p>${name} · ${p.development.awards.includes(key)?'달성':v+' / '+max} · ${reward}</p>`).join('')}
                  <p>조건마다 최초 1회 부정 특성 하나를 극복합니다. 빈자리가 있고 충돌이 없으면 해당 특성을 얻습니다.</p>
                  <p>숙련도와 특성의 같은 전투 능력치 보정은 최대 +18%, 성장 보너스는 최대 +50%입니다.</p>
                </div>
              </details>
            </section>
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <span class="text-slate-400">모스트 영웅:</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded border font-bold ${getPlayerMostProfile(p).cls}">${getPlayerMostProfile(p).label}</span>
              ${(p.most || []).map(id => {
                const h = D.HERO_MAP[id];
                return h ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 font-bold text-slate-200"><img src="${window.SpriteEngine.getUrl(h.id)}" class="w-4 h-4 pixel-art" />${h.name}</span>` : '';
              }).join('')}
            </div>
          </div>

          ${this.renderMastery(p)}

          ${(() => {
            const c = p.career || { games: 0, wins: 0, kills: 0, deaths: 0, dmg: 0, heal: 0, mvp: 0 };
            const sp = (this.state.seasonPlayerStats && this.state.seasonPlayerStats[p.id]) ? this.state.seasonPlayerStats[p.id] : { games: 0, wins: 0, kills: 0, deaths: 0, dmg: 0, heal: 0, mvp: 0 };
            if (!this.isMyPlayer(p.id) && c.games === 0) return '';
            const fmtRow = (title, s, colCls) => {
              const wr = s.games ? Math.round((s.wins / s.games) * 100) : 0;
              const avgDmg = s.games ? Math.round(s.dmg / s.games) : 0;
              const kd = s.deaths ? (s.kills / s.deaths).toFixed(2) : (s.kills > 0 ? s.kills.toFixed(2) : '0.00');
              return `
                <div class="p-2 rounded-lg bg-slate-950/75 border border-slate-800/80 space-y-1">
                  <div class="flex items-center justify-between text-[11px]">
                    <span class="font-extrabold ${colCls}">${title}</span>
                    <span class="text-slate-300">${s.games}전 ${s.wins}승 (${wr}%) · 👑MVP <b class="text-amber-300">${s.mvp}회</b></span>
                  </div>
                  <div class="grid grid-cols-3 gap-1 text-center text-[10px] text-slate-300">
                    <div class="bg-slate-900 rounded py-1">⚔️ K/D <b class="text-rose-300">${s.kills}/${s.deaths}</b> (${kd})</div>
                    <div class="bg-slate-900 rounded py-1">🔥 평균딜 <b class="text-sky-300">${avgDmg.toLocaleString()}</b></div>
                    <div class="bg-slate-900 rounded py-1">💚 총힐 <b class="text-emerald-300">${s.heal.toLocaleString()}</b></div>
                  </div>
                </div>
              `;
            };
            return `
              <div class="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2">
                <div class="text-xs font-extrabold text-cyan-300">📈 사용자 구단 실전 (시즌 / 통산)</div>
                ${fmtRow(`시즌 ${this.state.season} 성적`, sp, 'text-sky-300')}
                ${fmtRow('통산 커리어 기록', c, 'text-amber-300')}
              </div>
            `;
          })()}

          <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
            ${canSeePot
              ? `<div class="text-xs text-emerald-300 font-bold">🔍 스카우터 정밀 리포트</div>
                 <p class="text-xs text-slate-300 mt-1">성장 한계치 OVR ${p.pot} (${pg.g}) 확인 완료. 적정 시장 계약 단가은 약 <b>${formatKRW(calcMarketSalary(p.ovr, p.pot, p))}</b>이며, ${p.pot - p.ovr >= 10 ? '장기 육성 가치가 매우 높습니다.' : '즉시 전력감으로 적합합니다.'}</p>`
              : `<div class="flex items-center justify-between gap-2">
                   <div class="text-xs text-slate-300">스카우터 비용을 지불하면 <b>최대 잠재력(포텐 등급)</b>과 세부 성장 한계치가 공개됩니다.</div>
                   <button onclick="window.App.scoutPlayer('${p.id}', ${scoutCost}, true)" class="btn px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap shrink-0">🔍 스카우트 (${formatKRW(scoutCost)})</button>
                 </div>`}
          </div>
        </div>
      `, 'player:' + p.id);
    },

    scoutPlayer(id, cost, reopenDetail = false) {
      if(cost!==this.getScoutCost())return this.toast("조사 비용을 다시 확인하세요.");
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

    // ==================== 10팀 리그 순위표 ====================
    openStandings() {
      const st = this.state;
      const list = this.getStandings();
      const wkIdx = Math.min(st.week - 1, st.schedule.length - 1);
      const matches = st.schedule[wkIdx] || [];
      const medals = ['🥇', '🥈', '🥉', '4️⃣'];

      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-amber-300">🏆 시즌 ${st.season} 10개 구단 순위표 (W${Math.min(st.week, REG_WEEKS)}/${REG_WEEKS})</h3>
            <p class="text-xs text-slate-400">상위 4팀 플레이오프 진출 · 우승 시 🌍 국제 마스터즈전 진출</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold text-slate-200 whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-4">
          <div class="space-y-1.5">
            ${list.map((t, idx) => {
              const isMe = t.id === 'player';
              const games = t.wins + t.losses;
              const wr = games ? Math.round((t.wins / games) * 100) : 0;
              const isPOZone = idx < 4;
              return `
                <div class="p-2.5 rounded-xl border ${isMe ? 'bg-sky-950/60 border-sky-400/70' : (isPOZone ? 'bg-slate-900/90 border-amber-500/30' : 'bg-slate-900/60 border-slate-800')}">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="text-xs font-extrabold w-7 text-center shrink-0">${medals[idx] || (idx + 1) + '위'}</span>
                      <span class="font-extrabold text-xs sm:text-sm ${isMe ? 'text-sky-300' : 'text-white'} truncate">${t.badge || '⚡'} ${t.name}</span>
                      ${isPOZone ? '<span class="text-[9px] px-1 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold whitespace-nowrap">PO권</span>' : ''}
                    </div>
                    <div class="text-xs font-extrabold whitespace-nowrap shrink-0 ${isMe ? 'text-sky-300' : 'text-slate-200'}">
                      ${t.wins}승 ${t.losses}패 <span class="text-slate-400 font-normal">(${wr}%)</span>
                    </div>
                  </div>
                  <div class="mt-1 flex items-center justify-between text-[11px] text-slate-400 pl-9">
                    <span>평균 <b class="text-amber-300">OVR ${t.avgOvr}</b> · ${t.style}</span>
                    <span>자금 <b class="text-emerald-400">${formatKRW(t.budget)}</b></span>
                  </div>${isMe?'':`<div class="text-[10px] text-slate-400 pl-9">코치 ${t.staff.length}명 · 훈련장 Lv.${t.facilities.train} · 연구실 Lv.${t.facilities.lab}</div>`}
                </div>
              `;
            }).join('')}
          </div>

          ${st.phase === 'regular' ? `
          <div class="space-y-2">
            <h4 class="text-xs font-extrabold text-sky-300">📅 WEEK ${Math.min(st.week, REG_WEEKS)} 매치업 (5경기)</h4>
            ${matches.map(m => {
              const ta = this.getTeamById(m.a);
              const tb = this.getTeamById(m.b);
              const isMine = m.a === 'player' || m.b === 'player';
              const status = m.winner
                ? `<span class="text-emerald-400 font-bold">승자: ${this.getTeamById(m.winner).name}</span>`
                : (isMine ? '<span class="text-sky-300 font-bold">⚔️ 내 경기 예정</span>' : '<span class="text-slate-400">경기 대기 중</span>');
              return `
                <div class="p-2 rounded-xl border ${isMine ? 'border-sky-500/60 bg-sky-950/30' : 'border-slate-800 bg-slate-900/70'} text-center">
                  <div class="flex items-center justify-between text-xs font-bold px-2">
                    <span class="${m.a === 'player' ? 'text-sky-300' : 'text-slate-200'}">${ta.name}</span>
                    <span class="text-slate-500">vs</span>
                    <span class="${m.b === 'player' ? 'text-sky-300' : 'text-slate-200'}">${tb.name}</span>
                  </div>
                  <div class="text-[11px] mt-0.5">${status}</div>
                </div>
              `;
            }).join('')}
          </div>` : ''}
        </div>
      `, 'standings');
    },

    // ==================== 시설 (최대 Lv.10 & 캠퍼스 시너지) & 시즌별 랜덤 스폰서 ====================
    getFacilityUpgradeCost(item, lv) {
      return C.cost(this.state,item.key);
    },

    openFacilities() {
      const f = this.state.facilities;
      const campus = this.getFacilityCampusTier();
      const upkeep=C.upkeep(this.state);
      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-sky-300">🏢 구단 시설 관리 (최대 Lv.${MAX_FACILITY_LV})</h3>
            <p class="text-xs text-slate-400">보유 자금: <b class="text-emerald-400">${formatKRW(this.state.money)}</b> · 주간 유지비 <b class="text-rose-300">-${formatKRW(upkeep)}</b></p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-2.5"><div class="text-xs text-emerald-300">전력 분석 ${C.precision(this.state)}% · 발굴 ${C.probability(this.state).find}% · 영입·훈련 효과는 선수 상세에서 확인 ${this.state.buildCredits?' · 투자 할인 '+this.state.buildCredits+'회 남음':''}</div>
          <div class="p-3 rounded-xl bg-gradient-to-r from-sky-950/60 to-indigo-950/60 border border-sky-400/40 space-y-1 text-xs">
            <div class="flex items-center justify-between">
              <span class="font-extrabold text-amber-300">${campus.name}</span>
              <span class="text-[11px] text-slate-300">기존 6종 최소 <b>Lv.${campus.minLv}</b> (총합 Lv.${campus.sumLv}/${C.campus.length * MAX_FACILITY_LV})</span>
            </div>
            <div class="text-[11px] text-slate-300">
              캠퍼스 시너지: 주간 명성 보너스 <b class="text-emerald-400">+${formatKRW(campus.bonusIncome)}</b> · 팬덤 상한 <b>${campus.fanCap}</b> · 경험치 <b>+${Math.round(campus.expMult * 100)}%</b>
            </div>
            <div class="text-[10px] text-slate-400">※ 기존 6종(연구실·유소년 제외) Lv.3 / Lv.5 / Lv.8 달성 시 구단 등급이 승격됩니다.</div><details class="text-[11px] text-slate-300"><summary class="cursor-pointer py-1">기존 시설 부가 효과</summary>
<p>훈련장은 추가 성장과 잠재력 돌파, 의료센터는 노화 완화, 숙소는 컨디션 92 이상 시 전투 보너스, 분석실은 특화 전장과 전투 경험치 보너스를 제공합니다. 전투 보정은 분석실 경험치 최대 24%, 특화 맵과 숙소 OVR 각 최대 +2입니다. 캠퍼스 보상은 별도입니다. 스카우트 센터는 고잠재력 FA 발굴에도 사용됩니다.</p></details>
          </div>

          ${FACILITIES.map(item => {
            const lv = f[item.key] || 1;
            const cost = this.getFacilityUpgradeCost(item, lv);
            const max = lv >= MAX_FACILITY_LV;
            return `
              <div class="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3">
                <div class="min-w-0">
                  <div class="font-extrabold text-sm text-white">${item.name} <span class="text-amber-300">Lv.${lv}/${MAX_FACILITY_LV}</span></div>
                  <div class="text-xs text-slate-300 mt-1">${C.effect(item.key,lv)} · 주 ${formatKRW(C.maintenance(lv))}</div>
                  ${max?'':`<div class="text-xs text-sky-300">다음 · ${C.effect(item.key,lv+1)} · 주 ${formatKRW(C.maintenance(lv+1))}</div>`}<div class="text-[10px] text-slate-400">${this.state.invested[item.key]?'v73 누적 투자 '+formatKRW(this.state.invested[item.key]):''}</div>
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
      const curLv = this.state.facilities[key] || 1;
      if(!C.upgrade(this.state,key,cost))return this.toast('잔액과 현재 비용을 확인하세요.');



      this.save();
      this.renderAll();
      this.openFacilities();
      this.toast(`🏢 시설 Lv.${curLv + 1} 업그레이드 완료!`);
    },

    generateSeasonSponsors() {
      const st = this.state || { season: 1, fanBase: 100, facilities: { marketing: 1 }, trophies: { league: 0, masters: 0 } };
      const season = st.season || 1;
      const fanBase = st.fanBase || 100;
      const mktLv = (st.facilities && st.facilities.marketing) || 1;
      const trophies = st.trophies || { league: 0, masters: 0 };
      const repMult = 1 + Math.min(0.64, (season - 1) * 0.08) + Math.max(0, fanBase - 100) / 450 + (mktLv - 1) * 0.05 + Math.min(.5, (trophies.league || 0) * 0.06 + (trophies.masters || 0) * 0.10);
      const tierInfo = repMult >= 1.65
        ? { tier: '👑 플래티넘', cls: 'bg-amber-500/20 text-amber-300 border-amber-400/50' }
        : (repMult >= 1.30
          ? { tier: '💎 골드', cls: 'bg-purple-500/20 text-purple-300 border-purple-400/50' }
          : { tier: '🛡️ 스탠다드', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/50' });

      const picked = [...SPONSOR_BRANDS].sort(() => Math.random() - 0.5).slice(0, 4);
      return picked.map((b, i) => {
        const jitter = 0.92 + Math.random() * 0.18;
        const weekly = Math.round((950 * b.wMult * repMult * jitter) / 50) * 50;
        const winBonus = Math.round((1050 * b.bMult * repMult * jitter) / 50) * 50;
        const streakBonus = b.streakMult > 0 ? Math.round((250 * b.streakMult * repMult) / 50) * 50 : 0;
        const fanBonus = b.fanMult > 0 ? Math.round((150 * b.fanMult * repMult) / 50) * 50 : 0;
        const extras = [];
        if (streakBonus > 0) extras.push(`연승 중 승리 +${formatKRW(streakBonus)}`);
        if (fanBonus > 0) extras.push(`팬덤100당 승리 +${formatKRW(fanBonus)}`);
        const desc = `${st.league?"리그·명성 및 18주 환산 전 기준":"매주"} 고정 ${formatKRW(weekly)} · 승리 수당 ${formatKRW(winBonus)}${extras.length ? ' · ' + extras.join(' · ') : ''}`;
        return {
          id: `sp_s${season}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          name: `${b.brand} (${b.type})`,
          type: b.type,
          tag: b.tag,
          tier: tierInfo.tier,
          tierCls: tierInfo.cls,
          weekly,
          winBonus,
          streakBonus,
          fanBonus,
          desc
        };
      });
    },

    openSponsorSelectionModal(isMandatory = false) {
      const st = this.state;
      if (!Array.isArray(st.sponsorOffers) || !st.sponsorOffers.length) {
        st.sponsorOffers = this.generateSeasonSponsors();
      }
      const curSp = this.getActiveSponsor();
      this.openModal(`
        <div class="p-4 border-b border-purple-500/40 bg-gradient-to-r from-purple-950/60 to-slate-900 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-purple-300">🤝 시즌 ${st.season} 메인 스폰서 계약 제안</h3>
            <p class="text-xs text-slate-300">매 시즌 새로운 후원사 4곳이 제안됩니다 (1시즌 단위 계약)</p>
          </div>
          ${!isMandatory ? `<button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>` : ''}
        </div>
        <div class="p-4 overflow-y-auto space-y-2.5 text-xs">
          <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-slate-300">
            현재 구단 명성(팬덤 <b>♥ ${st.fanBase}</b> · 마케팅 <b>Lv.${st.facilities.marketing || 1}</b>)을 반영한 시즌 ${st.season} 전용 스폰서 오퍼입니다.
          </div>
          ${st.sponsorOffers.map(sp => {
            const active = curSp && curSp.id === sp.id;
            return `
              <div class="p-3 rounded-xl border ${active ? 'bg-purple-950/45 border-purple-400' : 'bg-slate-900/85 border-slate-800'} space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="text-[10px] px-1.5 py-0.5 rounded border font-extrabold ${sp.tierCls} shrink-0">${sp.tier}</span>
                    <span class="font-extrabold text-sm text-white truncate">${sp.name}</span>
                  </div>
                  <span class="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-bold shrink-0">${sp.tag}</span>
                </div>
                <div class="text-xs text-slate-300">${sp.desc}</div>
                <button onclick="window.App.selectSponsor('${sp.id}', ${isMandatory})"
                  class="btn w-full py-2 rounded-lg text-xs font-extrabold ${active ? 'bg-purple-600 text-white' : 'bg-indigo-600 hover:bg-indigo-500 text-white'}">
                  ${active ? '✅ 현재 시즌 계약 확정하기' : '✍️ 이 스폰서와 시즌 계약 체결'}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `, 'sponsor_select');
    },

    openSponsors() {
      const st = this.state;
      const curSp = this.getActiveSponsor();
      const penalty = 1500;
      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-purple-300">🤝 시즌 ${st.season} 스폰서 계약 현황</h3>
            <p class="text-xs text-slate-400">스폰서는 매 시즌 개막 시 새로 갱신됩니다 (중도 변경 위약금 ${formatKRW(penalty)})</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-2.5">
          <div class="p-3 rounded-xl bg-purple-950/45 border border-purple-400 space-y-1">
            <div class="text-[11px] font-extrabold text-amber-300">✅ 시즌 ${st.season} 계약 중인 메인 스폰서</div>
            <div class="font-extrabold text-sm text-white">${curSp.name}</div>
            <div class="text-xs text-slate-200">${curSp.desc}</div>
          </div>

          <div class="text-xs font-extrabold text-slate-300 pt-1">📋 이번 시즌 다른 스폰서 제안 (중도 교체 시 위약금 ${formatKRW(penalty)})</div>
          ${(st.sponsorOffers || []).filter(sp => sp.id !== curSp.id).map(sp => `
            <div class="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="font-extrabold text-sm text-white">${sp.name}</div>
                <div class="text-xs text-slate-300 mt-0.5">${sp.desc}</div>
              </div>
              <button onclick="window.App.selectSponsor('${sp.id}', false, ${penalty})"
                class="btn px-3 py-2 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700">
                교체 (-${formatKRW(penalty)})
              </button>
            </div>
          `).join('')}
        </div>
      `, 'sponsors');
    },

    selectSponsor(id, fromSeasonStart = false, penalty = 0) {
      const st = this.state;
      const found = (st.sponsorOffers || []).find(s => s.id === id);
      if (!found) return;
      if (penalty > 0 && st.sponsorId !== id) {
        if (st.money < penalty) { this.toast('위약금 지불 자금이 부족합니다.'); return; }
        if (!confirm(`중도 해지 위약금 ${formatKRW(penalty)}을 지불하고 [${found.name}]와(과) 계약할까요?`)) return;
        st.money -= penalty;
      }
      st.sponsorId = found.id;
      st.activeSponsor = { ...found, season: st.season };
      this.save();
      this.renderAll();
      if (fromSeasonStart) {
        this.closeModal();
      } else {
        this.openSponsors();
      }
      this.toast(`🤝 [${found.name}] 시즌 ${st.season} 스폰서 계약 완료!`);
    },

    // ==================== 이적 센터 (트레이드 룰 강화 · AI 역제안 · 스토브리그 FA/경매) ====================
    openTransfer(tab = null) {
      const isTW = this.isTransferWindow();
      const incCount = Flow762.valid(this.state).length;
      if (!tab) tab = incCount > 0 ? 'incoming' : (isTW ? 'fa' : 'trade');
      if (!isTW && (tab === 'fa' || tab === 'auction')) {
        this.toast('🔒 FA 영입과 S급 경매는 스토브리그(이적 기간)에만 열립니다!');
        tab = 'trade';
      }
      this.transferTab = tab;
      const st = this.state;
      if (tab === 'auction' && isTW && !this.auction && st.auctionDoneSeason !== st.season) {
        this.initAuction();
      }

      const scoutCost = this.getScoutCost();
      const scoutLv = st.facilities.scout || 1;
      const lockedNotice = `
        <div class="p-6 rounded-xl bg-slate-900/90 border border-slate-700 text-center space-y-2">
          <div class="text-2xl">🔒</div>
          <div class="text-sm font-extrabold text-amber-300">스토브리그(이적 기간) 전용 콘텐츠</div>
          <p class="text-xs text-slate-400">정규 시즌 및 토너먼트 기간에는 <b>구단 간 트레이드</b>, <b>받은 역제안 수락</b>, <b>선수 판매</b>가 가능합니다.<br/>시즌 종료 후 스토브리그가 열리면 FA 영입과 S급 경매에 참여할 수 있습니다.</p>
        </div>
      `;

      const indexed= new Map(isTW?Recruit.rows().map(x=>[x.id,x]):[]);
      const faHtml = !isTW ? lockedNotice : `
        <div class="space-y-2.5">
          ${st.faPool.map(p => {
            const pg = potGrade(p.pot);
            const gap = Math.max(0, p.pot - p.ovr);
            const fee = calcFaFee(p, scoutLv);
            const sc = p.scouted;
            return `
              <div class="p-3 rounded-xl bg-slate-900/85 border border-slate-800">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[10px] font-extrabold whitespace-nowrap shrink-0">${p.pos}</span>
                    <span class="font-extrabold text-sm sm:text-base text-white whitespace-nowrap">${p.name}</span>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <span class="text-[11px] text-slate-400 whitespace-nowrap">${p.age}세</span>
                    ${sc
                      ? `<span class="text-[10px] px-1.5 py-0.5 rounded border ${pg.cls} font-bold whitespace-nowrap">포텐 ${pg.g}</span>`
                      : `<span class="text-[10px] px-1.5 py-0.5 rounded border bg-slate-800 text-slate-400 border-slate-600 font-bold whitespace-nowrap">포텐 ?급</span>`}
                  </div>
                </div>
                <div class="grid ${!sc ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5 mt-2">
                  ${!sc ? `<button onclick="window.App.scoutPlayer('${p.id}', ${scoutCost}, false)" class="btn py-1.5 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold whitespace-nowrap">🔍 ${scoutCost === 0 ? '무료 조사' : formatKRW(scoutCost)}</button>` : ''}
                  <button onclick="window.App.openPlayerDetail('${p.id}')" class="btn py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 whitespace-nowrap">📋 상세</button>
                  <button ${st.league&&!League.willing(p,null,st)?'disabled':''} onclick="window.App.signFA('${p.id}', ${fee})" class="btn py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold whitespace-nowrap">${st.league&&!League.willing(p,null,st)?'계약 거절':'✅ 영입'}</button>
                </div>

                <div class="mt-2">
                  <div class="flex items-center justify-between text-[11px] mb-1">
                    <span class="font-extrabold text-amber-300">OVR ${p.ovr} <span class="text-slate-400 font-normal">${sc ? `→ 최대 ${p.pot} (+${gap})` : '→ 예상 '+C.range(this.state,p).join('~')}</span></span>
                    <span class="text-slate-300">계약 단가 <b class="text-emerald-300">${formatKRW(p.salary)}</b></span>
                  </div>
                  <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden relative">
                    ${sc ? `<div class="absolute inset-y-0 left-0 bg-amber-400/35 rounded-full" style="width:${p.pot}%"></div>` : ''}
                    <div class="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-500 to-emerald-400 rounded-full" style="width:${p.ovr}%"></div>
                  </div>
                </div>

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

                ${Recruit.snippet(indexed.get(p.id))}<div class="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-300">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span data-traits class="flex flex-wrap gap-1">${Traits.badges(p)}</span>
                    <span class="text-slate-500">|</span>
                    <span class="text-slate-400">모스트: ${(p.most || []).map(id => `<b class="text-slate-200">${D.HERO_MAP[id] ? D.HERO_MAP[id].name : ''}</b>`).join(', ')}</span>
                <span class="text-[10px] px-1.5 py-0.2 rounded border font-bold ${getPlayerMostProfile(p).cls}">${getPlayerMostProfile(p).label}</span>
                  </div>
                  <span class="text-slate-400 whitespace-nowrap">이적료 <b class="text-emerald-400">${formatKRW(fee)}</b></span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      const incHtml = tab === 'incoming' ? this.renderIncomingTradesBody() : '';
      const tradeHtml = tab === 'trade' ? this.renderTradeBody() : '';
      const sellHtml = tab === 'sell' ? this.renderSellBody() : '';
      const aucHtml = tab === 'auction' ? (isTW ? this.renderAuctionBody() : lockedNotice) : '';
      const bodyHtml = tab === 'incoming' ? incHtml : (tab === 'fa' ? faHtml : (tab === 'trade' ? tradeHtml : (tab === 'sell' ? sellHtml : aucHtml)));

      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-emerald-300">💼 이적 센터 ${isTW ? '<span class="text-[11px] text-amber-300">(스토브리그 오픈)</span>' : '<span class="text-[11px] text-slate-400">(시즌 중 · 트레이드/역제안)</span>'}</h3>
            <p class="text-xs text-slate-400">보유 자금: <b class="text-emerald-400">${formatKRW(st.money)}</b> · 로스터 ${st.roster.length}명</p><button class="btn text-xs font-bold text-sky-300 py-1" onclick="App.openSearch()">스카우트 보고서 열기 →</button>
            ${st.league?League.marketLink():""}<div class="actions762"><button onclick="Recruit.market()">복수 조건 검색</button><button onclick="Recruit.market(true)">관심 목록</button></div>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="px-4 pt-3 grid grid-cols-5 gap-1">
          <button onclick="window.App.openTransfer('incoming')" class="btn py-2 rounded-lg text-[10px] sm:text-xs font-extrabold whitespace-nowrap ${tab === 'incoming' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-amber-300'}">📩 제안${incCount ? `(${incCount})` : ''}</button>
          <button onclick="window.App.openTransfer('trade')" class="btn py-2 rounded-lg text-[10px] sm:text-xs font-extrabold whitespace-nowrap ${tab === 'trade' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'}">🤝 트레이드</button>
          <button onclick="window.App.openTransfer('sell')" class="btn py-2 rounded-lg text-[10px] sm:text-xs font-extrabold whitespace-nowrap ${tab === 'sell' ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-300'}">💰 판매</button>
          <button onclick="window.App.openTransfer('fa')" class="btn py-2 rounded-lg text-[10px] sm:text-xs font-extrabold whitespace-nowrap ${tab === 'fa' ? 'bg-sky-600 text-white' : (isTW ? 'bg-slate-800 text-slate-300' : 'bg-slate-900 text-slate-500')}">${isTW ? '📋 FA' : '🔒 FA'}</button>
          <button onclick="window.App.openTransfer('auction')" class="btn py-2 rounded-lg text-[10px] sm:text-xs font-extrabold whitespace-nowrap ${tab === 'auction' ? 'bg-rose-600 text-white' : (isTW ? 'bg-slate-800 text-slate-300' : 'bg-slate-900 text-slate-500')}">${isTW ? '🔥 경매' : '🔒 경매'}</button>
        </div>
        <div class="p-4 overflow-y-auto">${bodyHtml}</div>
      `, 'transfer:' + tab);
    },

    renderIncomingTradesBody() {
      const list = this.state.incomingTrades || [];
      if (!list.length) {
        return `
          <div class="p-6 rounded-xl bg-slate-900/90 border border-slate-800 text-center space-y-2">
            <div class="text-2xl">📭</div>
            <div class="text-sm font-extrabold text-slate-200">도착한 트레이드 역제안이 없습니다.</div>
            <p class="text-xs text-slate-400">매주 정규 리그 경기 후 또는 스토브리그 진입 시 다른 구단들이 우리 선수 영입을 제안해 옵니다.</p>
          </div>
        `;
      }
      return `
        <div class="space-y-3">
          <div class="p-2.5 rounded-xl bg-indigo-950/40 border border-indigo-400/40 text-xs text-indigo-200">
            ${list.length>Flow762.valid(this.state).length?'<button class="btn p-2 bg-indigo-700 rounded-lg" onclick="Flow762.clear()">만료 제안 일괄 삭제</button>':""} 📩 타 구단 단장들이 직접 보낸 트레이드 오퍼입니다. 수락 시 즉시 로스터와 이적료가 반영됩니다.
          </div>
          ${list.map(offer => {
            const aiTeam = this.state.aiTeams.find(t => t.id === offer.fromTeamId);
            const myP = this.state.roster.find(p => p.id === offer.wantPlayerId);
            const aiP = aiTeam ? aiTeam.roster.find(p => p.id === offer.offerPlayerId) : null;
            const valid = Boolean(aiTeam && myP && aiP);
            if (!valid) {
              return `
                <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between text-xs text-slate-400">
                  <span>⚠️ 로스터 변동으로 만료된 제안 (${offer.fromTeamName})</span>
                  <button onclick="window.App.rejectIncomingTrade('${offer.id}')" class="btn px-2.5 py-1 rounded bg-slate-800 text-slate-300 font-bold">삭제</button>
                </div>
              `;
            }
            const myPg = potGrade(myP.pot);
            const aiPg = potGrade(aiP.pot);
            return `
              <div class="p-3 rounded-xl bg-slate-900/90 border border-amber-400/40 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="font-extrabold text-sm text-amber-300">${aiTeam.badge} ${aiTeam.name}의 트레이드 제안</div>
                  <span class="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-bold">${offer.reason || '전력 보강 제안'}</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div class="p-2.5 rounded-lg bg-rose-950/30 border border-rose-500/30 space-y-1">
                    <div class="flex items-center justify-between">
                      <span class="text-[10px] font-bold text-rose-300">📤 우리가 보내는 선수</span>
                      <button onclick="window.App.openPlayerDetail('${myP.id}')" class="btn px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-bold">📋 상세</button>
                    </div>
                    <div class="font-extrabold text-white">[${myP.pos}] ${myP.name} <span class="text-slate-400 font-normal">${myP.age}세</span></div>
                    <div data-traits class="flex flex-wrap gap-1">${Traits.badges(myP)}</div>
                    <div class="text-[11px] text-amber-300">OVR ${myP.ovr} → 최대 ${myP.pot} (${myPg.g})</div>
                  </div>
                  <div class="p-2.5 rounded-lg bg-sky-950/30 border border-sky-500/30 space-y-1">
                    <div class="flex items-center justify-between">
                      <span class="text-[10px] font-bold text-sky-300">📥 우리가 받는 선수</span>
                      <button onclick="window.App.openPlayerDetail('${aiP.id}')" class="btn px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-bold">📋 상세</button>
                    </div>
                    <div class="font-extrabold text-white">[${aiP.pos}] ${aiP.name} <span class="text-slate-400 font-normal">${aiP.age}세</span></div>
                    <div data-traits class="flex flex-wrap gap-1">${Traits.badges(aiP)}</div>
                    ${Recruit.controls(aiP.id)}<div class="text-[11px] text-amber-300">OVR ${aiP.ovr} → 최대 ${aiP.scouted ? `${aiP.pot} (${aiPg.g})` : C.range(this.state,aiP).join('~')}</div>
                  </div>
                </div>
                <div class="p-2 rounded-lg bg-slate-950/80 border border-slate-800 flex items-center justify-between text-xs">
                  <span class="text-slate-400">추가 현금 조건</span>
                  <b class="${offer.cashToPlayer >= 0 ? 'text-emerald-400' : 'text-rose-400'}">
                    ${offer.cashToPlayer === 0 ? '현금 없음 (1:1 맞트레이드)' : (offer.cashToPlayer > 0 ? `+${formatKRW(offer.cashToPlayer)} 우리 구단 수령` : `-${formatKRW(-offer.cashToPlayer)} 우리 구단 지급`)}
                  </b>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <button onclick="window.App.rejectIncomingTrade('${offer.id}')" class="btn py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold">❌ 거절</button>
                  <button onclick="window.App.acceptIncomingTrade('${offer.id}')" class="btn py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold">✅ 제안 수락</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    },

    generateIncomingTradeOffer(force = false) {
      const st = this.state;
      if (!st || !st.aiTeams || !st.aiTeams.length) return null;
      if (!st.incomingTrades) st.incomingTrades = [];
      const active=Flow762.valid(st);if (active.length >= 3) return null;
      if (!force && Math.random() > 0.38) return null;

      const candidates = [...st.aiTeams].sort(() => Math.random() - 0.5);
      for (const aiTeam of candidates) {
        if (active.some(x => x.fromTeamId === aiTeam.id)) continue;
        const needs = getAiTeamNeeds(aiTeam);
        const targetPos = Math.random() < 0.7 ? needs.weakPos : pick(D.POSITIONS);
        const myTargets = st.roster.filter(p => p.pos === targetPos);
        if (!myTargets.length) continue;
        const myP = pick(myTargets);

        // AI는 동일 포지션 백업/주전 카드를 제시해 5인 포지션 균형을 100% 유지
        const aiSamePos = aiTeam.roster.filter(p => p.pos === myP.pos && p.pot < 92 && p.ovr < 82);
        if (!aiSamePos.length) continue;
        const aiP = pick(aiSamePos);

        const myVal = calcTradeValue(myP);
        const aiVal = calcTradeValue(aiP);
        let cashToPlayer = Math.round(((myVal - aiVal) * (0.95 + Math.random() * 0.25)) / 50) * 50;
        if (cashToPlayer > 0) {
          cashToPlayer = Math.min(cashToPlayer, Math.max(0, Math.round((aiTeam.budget * 0.45) / 50) * 50));
          if (aiVal + cashToPlayer < myVal * 0.88) continue;
        } else {
          cashToPlayer = Math.max(cashToPlayer, -2500);
        }

        const offer = {
          id: 'tr_' + Math.random().toString(36).slice(2, 9),
          fromTeamId: aiTeam.id,
          fromTeamName: aiTeam.name,
          fromTeamBadge: aiTeam.badge,
          wantPlayerId: myP.id,
          wantPlayerName: myP.name,
          wantPos: myP.pos,
          offerPlayerId: aiP.id,
          offerPlayerName: aiP.name,
          offerPos: aiP.pos,
          cashToPlayer,
          reason: myP.age <= 21 ? '🌱 유망주 영입 희망' : `🎯 ${myP.pos} 전력 보강`
        };
        st.incomingTrades.push(offer);
        return offer;
      }
      return null;
    },

    acceptIncomingTrade(offerId) {
      const st = this.state;
      const idx = (st.incomingTrades || []).findIndex(o => o.id === offerId);
      if (idx < 0) return;
      const offer = st.incomingTrades[idx];
      const aiTeam = st.aiTeams.find(t => t.id === offer.fromTeamId);
      const myIdx = st.roster.findIndex(p => p.id === offer.wantPlayerId);
      const aiIdx = aiTeam ? aiTeam.roster.findIndex(p => p.id === offer.offerPlayerId) : -1;
      if (myIdx < 0 || aiIdx < 0) {
        st.incomingTrades.splice(idx, 1);
        this.save();
        this.openTransfer('incoming');
        this.toast('⚠️ 해당 선수가 더 이상 로스터에 없어 제안이 만료되었습니다.');
        return;
      }
      if(st.league&&(st.roster[myIdx].retireYear||!League.willing(aiTeam.roster[aiIdx],aiTeam,st)))return this.toast('선수가 이적을 거절했습니다.');
      if (offer.cashToPlayer < 0 && st.money < -offer.cashToPlayer) {
        this.toast('지급할 현금이 부족합니다.');
        return;
      }
      if (offer.cashToPlayer > 0 && C.available(this.state,aiTeam) < offer.cashToPlayer) {
        this.toast('상대 구단 예산이 부족해 계약이 무산되었습니다.');
        st.incomingTrades.splice(idx, 1);
        this.save();
        this.openTransfer('incoming');
        return;
      }

      const myP = st.roster[myIdx];
      const aiP = aiTeam.roster[aiIdx];
      aiP.sellLockUntil = this.getTotalWeek() + 3;
      st.roster[myIdx] = aiP;
      aiTeam.roster[aiIdx] = myP;
      st.money += offer.cashToPlayer;
      aiTeam.budget -= offer.cashToPlayer;
      st.incomingTrades.splice(idx, 1);

      H.move(st,aiP,Math.max(0,-offer.cashToPlayer));
      this.save();
      this.renderAll();
      this.openTransfer('incoming');
      this.toast(`🤝 ${aiTeam.name}의 역제안 수락! ${aiP.name} 영입 완료`);
    },

    rejectIncomingTrade(offerId) {
      const st = this.state;
      st.incomingTrades = (st.incomingTrades || []).filter(o => o.id !== offerId);
      this.save();
      this.renderAll();
      this.openTransfer('incoming');
      this.toast('트레이드 제안을 거절했습니다.');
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
            const btnDisabled = !offer.price || !canSell || lockRem > 0;
            return `
              <div class="p-3 rounded-xl bg-slate-900/85 border border-slate-800 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${isStarter ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40' : 'bg-slate-700 text-slate-300'} whitespace-nowrap shrink-0">${isStarter ? '주전·' + p.pos : '벤치·' + p.pos}</span>
                    <div class="min-w-0"><span class="font-extrabold text-sm sm:text-base text-white whitespace-nowrap">${p.name}</span><div data-traits class="flex flex-wrap gap-1 mt-1">${Traits.badges(p)}</div></div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <span class="text-[11px] text-slate-400 whitespace-nowrap">${p.age}세</span>
                    <span class="text-[10px] px-1.5 py-0.5 rounded border ${pg.cls} font-bold whitespace-nowrap">포텐 ${pg.g}</span>
                  </div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-300">
                  <span>OVR <b class="text-amber-300">${p.ovr}</b> → 최대 ${p.pot} · 연봉 <b class="text-rose-300">${formatKRW(9*p.salary)}</b> 절감</span>
                  <span class="text-[11px]">
                    매수 희망: <b class="text-sky-300">${offer.buyer.badge} ${offer.buyer.name}</b>
                    ${offer.isNeedBonus ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">🎯니즈 프리미엄</span>' : ''}
                  </span>
                </div>
                <button ${btnDisabled ? 'disabled' : ''} onclick="window.App.sellPlayer('${p.id}', true)"
                  class="btn w-full py-2 px-3 rounded-lg ${lockRem > 0 ? 'bg-slate-800 text-slate-400 border border-slate-700' : 'bg-amber-600 hover:bg-amber-500 text-white'} text-xs font-extrabold whitespace-nowrap">
                  ${lockRem > 0 ? `🔒 이적 보호 기간 (${lockRem}주 후 판매 가능)` : `💰 ${formatKRW(offer.price)}에 판매하기`}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    },

    isAiUntouchableAce(aiP, aiTeam) {
      const sorted = [...aiTeam.roster].sort((a, b) => b.ovr - a.ovr);
      const isTopOvr = sorted[0] && sorted[0].id === aiP.id;
      if (isTopOvr && aiP.ovr >= 82) return true;
      if (aiP.pot >= 93 && aiP.ovr >= 78) return true;
      return false;
    },

    calcTradeEval(myP, aiP, aiTeam, cash) {
      if(this.state.league&&(myP.retireYear||!League.willing(aiP,aiTeam,this.state)))return {allowed:false,blockReason:'선수가 이적을 거절했습니다.',ratio:0};
      const needs = getAiTeamNeeds(aiTeam);

      // 1) 포지션 규칙 검증: 5인 로스터 또는 해당 포지션 백업이 없는 팀은 동일 포지션끼리만 트레이드 가능
      const samePosCount = aiTeam.roster.filter(p => p.pos === aiP.pos).length;
      if (myP.pos !== aiP.pos) {
        if (aiTeam.roster.length <= 5 || samePosCount <= 1) {
          return {
            allowed: false,
            blockReason: `🚫 ${aiTeam.name}에 ${aiP.pos} 백업이 없어 동일 포지션(${aiP.pos}) 선수로만 교환 가능합니다.`,
            myVal: 0, aiVal: 0, ratio: 0, bonusPct: 0, bonusTags: [], needs
          };
        }
        if (myP.pos !== needs.weakPos) {
          return {
            allowed: false,
            blockReason: `🚫 타 포지션 트레이드는 상대 구단 필요 포지션(${needs.weakPos}) 선수를 줄 때만 가능합니다.`,
            myVal: 0, aiVal: 0, ratio: 0, bonusPct: 0, bonusTags: [], needs
          };
        }
      }

      // 2) S급 / 프랜차이즈 핵심 에이스 보호 (돈만 얹어서 S급 싹쓸이 방지)
      if (this.isAiUntouchableAce(aiP, aiTeam)) {
        return {
          allowed: false,
          blockReason: `🔒 ${aiP.name} 선수는 ${aiTeam.name}의 프랜차이즈 핵심 에이스(이적 불가)입니다.`,
          myVal: 0, aiVal: 0, ratio: 0, bonusPct: 0, bonusTags: [], needs
        };
      }

      const isAiSTier = aiP.pot >= 92 || aiP.ovr >= 80;
      const isMyCounterStar = myP.ovr >= aiP.ovr - 3 || myP.pot >= 90;
      if (isAiSTier && !isMyCounterStar) {
        return {
          allowed: false,
          blockReason: `⚠️ S급/고포텐 선수(${aiP.name}) 영입 시 현금만으로는 불가하며, 동급 주력(OVR ${aiP.ovr - 3}+ 또는 포텐 A+/S급) 카드가 필요합니다.`,
          myVal: 0, aiVal: 0, ratio: 0, bonusPct: 0, bonusTags: [], needs
        };
      }

      let bonusPct = 0;
      const bonusTags = [];
      if (myP.pos === needs.weakPos) {
        bonusPct += 14;
        bonusTags.push(`🎯 필요 포지션(${needs.weakPos}) +14%`);
      }
      if (needs.wantMostRole && getPlayerMostProfile(myP).primaryRole === needs.wantMostRole) {
        bonusPct += 10;
        bonusTags.push(`⭐ 모스트 보완(${D.ROLES[needs.wantMostRole].name}) +10%`);
      }
      if (needs.wantsYouth && myP.age <= 21) {
        bonusPct += 8;
        bonusTags.push('🌱 유망주 선호 +8%');
      }

      const baseMyVal = calcTradeValue(myP);
      const rawAiVal = calcTradeValue(aiP);
      const aiVal = isAiSTier ? Math.round(rawAiVal * 1.32) : rawAiVal;
      // 현금 보정은 S급일 경우 최대 25%, 일반 선수일 경우 최대 45%까지만 가치로 인정
      const maxCashCredit = Math.round(aiVal * (isAiSTier ? 0.25 : 0.45));
      const effectiveCash = cash > 0 ? Math.min(cash, maxCashCredit) : cash;
      const myVal = Math.round(baseMyVal * (1 + bonusPct / 100)) + effectiveCash;
      const ratio = myVal / Math.max(1, aiVal);
      return {
        allowed: true,
        blockReason: null,
        myVal,
        aiVal,
        ratio,
        bonusPct,
        bonusTags,
        needs,
        isAiSTier,
        cashCapped: cash > maxCashCredit
      };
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

      let evalHtml = '<div class="text-xs text-slate-400 text-center py-2">우리 팀 선수 1명과 상대 구단 선수 1명을 선택하세요. (동일 포지션 교환 원칙 · S급은 동급 카드 필요)</div>';
      let canPropose = false;
      if (myP && aiP) {
        const ev = this.calcTradeEval(myP, aiP, aiTeam, tr.cash);
        if (!ev.allowed) {
          canPropose = false;
          evalHtml = `
            <div class="p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/50 text-xs text-rose-200 font-bold text-center">
              ${ev.blockReason}
            </div>
          `;
        } else {
          canPropose = true;
          const judge = ev.ratio >= 1.05
            ? '<span class="text-emerald-400 font-extrabold">✅ AI 수락 유력</span>'
            : (ev.ratio >= 0.92
              ? '<span class="text-amber-300 font-extrabold">⚖️ 협상 가능 (성공률 높음)</span>'
              : '<span class="text-rose-400 font-extrabold">❌ 거절 예상 (현금 추가 또는 니즈 포지션 제안)</span>');
          evalHtml = `
            <div class="space-y-1.5 text-xs">
              <div class="flex items-center justify-between">
                <span>우리 제안: <b class="text-sky-300">[${myP.pos}] ${myP.name}</b> ${tr.cash !== 0 ? `(${tr.cash > 0 ? '+' : ''}${formatKRW(tr.cash)})` : ''}</span>
                <b class="text-sky-300">${formatKRW(ev.myVal)}</b>
              </div>
              ${ev.bonusTags.length ? `<div class="text-[11px] text-emerald-300 font-bold">${ev.bonusTags.join(' · ')} 적용!</div>` : ''}
              ${ev.cashCapped ? `<div class="text-[10px] text-amber-300">※ AI 구단은 현금 보정을 최대 ${ev.isAiSTier ? '25%' : '45%'}까지만 가치로 인정합니다.</div>` : ''}
              <div class="flex items-center justify-between">
                <span>상대 선수: <b class="text-rose-300">[${aiP.pos}] ${aiP.name}</b>${ev.isAiSTier ? ' <span class="text-[10px] text-amber-300">(S급 할증)</span>' : ''}</span>
                <b class="text-rose-300">${formatKRW(ev.aiVal)}</b>
              </div>
              <div class="pt-1.5 border-t border-slate-800 flex items-center justify-between">
                <span>AI 구단 평가</span>
                ${judge}
              </div>
            </div>
          `;
        }
      }

      const miniCard = (p, selected, onClick, isOwn) => {
        const canSee = isOwn || p.scouted;
        const pg = potGrade(p.pot);
        const isNeedMatch = isOwn && p.pos === needs.weakPos;
        const isAce = !isOwn && this.isAiUntouchableAce(p, aiTeam);
        const isSTier = !isOwn && !isAce && (canSee && p.pot >= 92 || p.ovr >= 80);
        return `
          <div onclick="${onClick}" class="btn p-2.5 rounded-xl border transition ${selected ? 'bg-indigo-950/70 border-indigo-400 ring-1 ring-indigo-400' : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'} ${isAce ? 'opacity-65' : ''}">
            <div class="flex items-center justify-between gap-1">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 text-[10px] font-extrabold shrink-0">${p.pos}</span>
                <div class="min-w-0"><span class="font-extrabold text-xs sm:text-sm text-white whitespace-nowrap">${p.name}</span><div data-traits class="flex flex-wrap gap-1 mt-1">${Traits.badges(p)}</div></div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                ${!canSee ? `<button onclick="event.stopPropagation(); window.App.scoutPlayer('${p.id}', ${scoutCost}, false)" class="btn px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">🔍</button>` : ''}
                <button onclick="event.stopPropagation(); window.App.openPlayerDetail('${p.id}')" class="btn px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300">📋</button>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 mt-1">
              <span class="text-[10px] text-slate-400">${p.age}세</span>
              ${canSee
                ? `<span class="text-[10px] px-1.5 py-0.5 rounded border ${pg.cls} font-bold">포텐 ${pg.g}</span>`
                : `<span class="text-[10px] px-1.5 py-0.5 rounded border bg-slate-800 text-slate-400 border-slate-600 font-bold">포텐 ?급</span>`}
              ${isNeedMatch ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold whitespace-nowrap">🎯니즈</span>' : ''}
              ${isAce ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold whitespace-nowrap">🔒에이스</span>' : (isSTier ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold whitespace-nowrap">⭐핵심</span>' : '')}
            </div>
            ${!isOwn?Recruit.card(p):""}<div class="mt-1.5 flex items-center justify-between text-[11px]">
              <span class="font-bold text-amber-300">OVR ${p.ovr} <span class="text-slate-400 font-normal">→ ${canSee ? p.pot : C.range(this.state,p).join('~')}</span></span>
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
          <div class="flex flex-wrap gap-1.5">
            ${st.aiTeams.map(t => `
              <button onclick="window.App.selectTradeTeam('${t.id}')"
                class="btn px-2 py-1.5 rounded-lg text-[11px] font-bold border whitespace-nowrap ${t.id === aiTeam.id ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-900 border-slate-800 text-slate-300'}">
                ${t.badge} ${t.name}
              </button>
            `).join('')}
          </div>

          <div class="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-1">
            <span>🎯 <b>${aiTeam.name} (${aiTeam.roster.length}인 로스터) 니즈:</b> <b class="text-amber-300">${needs.weakPos}</b> 포지션 보강 필요 (OVR ${needs.weakOvr})${needs.wantsYouth ? ' · 🌱 유망주 선호' : ''}</span>
            <span class="text-[11px] text-emerald-300 font-bold">동일 포지션 교환 원칙</span>
          </div>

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

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <div class="text-xs font-extrabold text-sky-300">📤 보낼 선수 (${this.getMyTeamName()})</div>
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
      if (tr.cash < 0 && C.available(this.state,aiTeam) < -tr.cash) { this.toast('상대 구단의 보유 자금이 부족합니다.'); return; }

      const myP = st.roster[myIdx];
      const aiP = aiTeam.roster[aiIdx];
      const ev = this.calcTradeEval(myP, aiP, aiTeam, tr.cash);
      if (!ev.allowed) {
        this.toast(ev.blockReason);
        return;
      }
      const ratio = ev.ratio;

      const accepted = ratio >= 1.05 || (ratio >= 0.92 && Math.random() < 0.72) || (ratio >= 0.85 && Math.random() < 0.25);
      if (!accepted) {
        this.toast(`❌ ${aiTeam.name}이(가) 트레이드를 거절했습니다.`);
        return;
      }

      aiP.sellLockUntil = this.getTotalWeek() + 3;
      st.roster[myIdx] = aiP;
      aiTeam.roster[aiIdx] = myP;
      st.money -= tr.cash;
      aiTeam.budget += tr.cash;
      H.move(st,aiP,Math.max(0,tr.cash));
      tr.myPlayerId = null;
      tr.aiPlayerId = null;
      tr.cash = 0;
      this.save();
      this.renderAll();
      this.openTransfer('trade');
      this.toast(`🤝 트레이드 성사! ${aiP.name} 합류 ↔ ${myP.name} 이적`);
    },

    signFA(id, fee) {
      if (!this.isTransferWindow()) { this.toast('🔒 스토브리그에만 FA 영입이 가능합니다.'); return; }
      if (this.state.money < fee) { this.toast('자금이 부족합니다.'); return; }
      const st = this.state;
      if (!Array.isArray(st.academyRoster)) st.academyRoster = [];
      if (st.roster.length >= MAX_FIRST_TEAM && st.academyRoster.length >= MAX_ACADEMY_TEAM) {
        this.toast(`⚠️ 1군(${MAX_FIRST_TEAM}명)과 2군(${MAX_ACADEMY_TEAM}명) 정원이 모두 가득 찼습니다.`);
        return;
      }
      const idx = st.faPool.findIndex(p => p.id === id);
      if (idx < 0) return;
      if(st.league&&!League.willing(st.faPool[idx],null,st))return this.toast('선수가 계약을 거절했습니다.');
      if(fee!==calcFaFee(st.faPool[idx],st.facilities.scout))return this.toast("영입 비용을 다시 확인하세요.");
      const p = st.faPool.splice(idx, 1)[0];
      p.contract = 2; if(st.league){p.joinedYear=st.season;p.idle=0}
      p.sellLockUntil = this.getTotalWeek() + 3;
      st.money -= fee;
      if (st.roster.length < MAX_FIRST_TEAM) {
        st.roster.push(p);
        this.toast(`✅ ${p.name} 영입 완료! (1군 벤치 합류)`);
      } else {
        st.academyRoster.push(p);
        this.toast(`✅ ${p.name} 영입 완료! (1군 만석으로 아카데미 2군 합류)`);
      }
      H.move(st,p,fee);
      this.save();
      this.renderAll();
      this.openTransfer('fa');
    },

    initAuction() {
      if(!this.isTransferWindow()||this.state.auctionDoneSeason===this.state.season)return;
      if(this.state.pendingAuction){this.auction=this.state.pendingAuction;return;}
      const used = new Set([
        ...this.state.roster.map(p => p.name),
        ...this.state.faPool.map(p => p.name),
        ...this.state.aiTeams.flatMap(t => t.roster.map(p => p.name))
      ]);
      const name = generateRandomPlayerName(used);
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
        player: preparePlayer({
          id: H.unique(this.state,'auc_' + Math.random().toString(36).slice(2, 8)),
          name, pos, age: rand(19, 23),
          mech, macro, team, ovr, maxMech, maxMacro, maxTeam, pot,
          
          most: generatePositionMostHeroes(pos, null, this.state.unlockedHeroes),
          cond: 95,
          salary: calcMarketSalary(ovr, pot),
          contract: 2,
          scouted: false
        },new Set(this.state.unlockedHeroes),true),
        round: 1,
        basePrice,
        highBid: basePrice,
        leaderId: null,
        leaderName: '없음 (시작가)',
        aiBidders,
        lastReport: null,
        finished: false,
        winnerName: null,
        sliderVal: basePrice + 500
      }; this.state.pendingAuction=this.auction;this.save();
    },

    renderAuctionBody() {
      const a = this.auction;
      if (!a) {
        if (this.state.auctionDoneSeason === this.state.season) {
          return `
            <div class="p-6 rounded-xl bg-slate-900/90 border border-slate-700 text-center space-y-2">
              <div class="text-2xl">🔨</div>
              <div class="text-sm font-extrabold text-amber-300">시즌 ${this.state.season} 스토브리그 S급 경매 마감</div>
              <p class="text-xs text-slate-400">S급 비밀 입찰 경매는 스토브리그당 <b>1회 한정</b>으로 진행됩니다.<br/>다음 시즌 스토브리그에 새로운 S급 최대어가 등장합니다.</p>
            </div>
          `;
        }
        return '';
      }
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
          ${Recruit.card(p)}<div class="p-3 rounded-xl bg-gradient-to-r from-rose-950/60 to-amber-950/40 border border-amber-400/40 space-y-2">
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <div class="text-[11px] font-bold text-amber-300">🔥 S급 FA 비밀 입찰 · ${a.finished ? '경매 종료' : roundNames[a.round]}</div>
                <div class="flex items-center gap-1 shrink-0">
                  ${!sc ? `<button onclick="window.App.scoutPlayer('${p.id}', ${scoutCost}, false)" class="btn px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold whitespace-nowrap">🔍 ${formatKRW(scoutCost)}</button>` : ''}
                  <button onclick="window.App.openPlayerDetail('${p.id}')" class="btn px-2 py-1 rounded-lg bg-slate-900/90 border border-slate-700 text-[11px] font-bold whitespace-nowrap">📋 상세</button>
                </div>
              </div>
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                  <span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[10px] font-extrabold">${p.pos}</span>
                  <span class="text-base font-extrabold text-white whitespace-nowrap">${p.name}</span><div data-traits class="flex flex-wrap gap-1">${Traits.badges(p)}</div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <span class="text-xs text-slate-300">${p.age}세</span>
                  ${sc
                    ? `<span class="text-[10px] px-1.5 py-0.5 rounded border ${potGrade(p.pot).cls} font-bold">포텐 ${potGrade(p.pot).g}</span>`
                    : `<span class="text-[10px] px-1.5 py-0.5 rounded border bg-slate-800 text-slate-400 border-slate-600 font-bold">포텐 ?급</span>`}
                </div>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between text-[11px] mb-1">
                <span class="font-extrabold text-amber-300">OVR ${p.ovr} <span class="text-slate-300 font-normal">${sc ? `→ 최대 ${p.pot} (+${Math.max(0, p.pot - p.ovr)})` : '→ 예상 '+C.range(this.state,p).join('~')}</span></span>
                <span class="text-slate-200">계약 단가 <b class="text-emerald-300">${formatKRW(p.salary)}</b></span>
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
              <div class="text-xs text-slate-400">이번 스토브리그 S급 경매(1회 한정)가 마감되었습니다. 다음 시즌 스토브리그에 새 매물이 등장합니다.</div>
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
      if (!this.isTransferWindow()) { this.toast('🔒 스토브리그에만 경매 입찰이 가능합니다.'); return; }
      const a = this.auction;
      if (!a || a.finished) return;
      if((myBid>0||a.leaderId==='player')&&this.state.roster.length>=7&&this.state.academyRoster.length>=7)
        return this.toast('낙찰 전 선수단에 빈자리를 확보하세요.');
      if(!myBid&&a.leaderId==='player'&&this.state.money<a.highBid)return this.toast('기존 입찰액이 부족합니다.');
      if (myBid > 0 && myBid > this.state.money) {
        this.toast('보유 자금을 초과해 입찰할 수 없습니다.');
        return;
      }
      if(this.state.league)for(const bot of a.aiBidders){
        const club=this.state.aiTeams.find(t=>t.id===bot.id);
        bot.maxCap=Math.min(bot.maxCap,club?.budget||0);
        if(a.leaderId===bot.id&&bot.maxCap<a.highBid){a.leaderId=null;a.leaderName='유찰'}
      }
      const base = a.highBid;
      const roundTitle = ['', '1차 탐색전', '2차 눈치싸움', '3차 최종 결전'][a.round];

      const entries = [];
      const myEff = myBid > 0 ? myBid : (a.leaderId === 'player' ? a.highBid : 0);
      entries.push({ id: 'player', name: `${this.getMyTeamName()} (나)`, bid: myEff, folded: myBid === 0 && a.leaderId !== 'player', isNew: myBid > 0 });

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
        this.state.auctionDoneSeason = this.state.season; delete this.state.pendingAuction;
        if (a.leaderId === 'player') {
          if (!Array.isArray(this.state.academyRoster)) this.state.academyRoster = [];
          this.state.money -= a.highBid;
          if(this.state.league)a.player.joinedYear=this.state.season;
          a.player.sellLockUntil = this.getTotalWeek() + 3;
          if (this.state.roster.length < MAX_FIRST_TEAM) {
            this.state.roster.push(a.player);
            this.toast(`🎉 S급 ${a.player.name} 낙찰 성공! (1군 합류)`);
          } else if (this.state.academyRoster.length < MAX_ACADEMY_TEAM) {
            this.state.academyRoster.push(a.player);
            this.toast(`🎉 S급 ${a.player.name} 낙찰 성공! (아카데미 2군 합류)`);
          } else {
            this.state.roster.push(a.player);
            this.toast(`🎉 S급 ${a.player.name} 낙찰 성공!`);
          } H.move(this.state,a.player,a.highBid);
        } else {
          if(this.state.league){
            const club=this.state.aiTeams.find(t=>t.id===a.leaderId);
            if(club&&club.budget>=a.highBid){
              club.budget-=a.highBid;
              a.player.joinedYear=this.state.season;
              club.roster.push(a.player);H.sync(this.state);
            }else if(!club)this.state.faPool.push(a.player);
          }
          this.toast(`😢 ${a.winnerName}에게 낙찰되었습니다.`);
        }
        this.save();
        this.renderAll();
      } else {
        a.round++;
        a.sliderVal = a.highBid + 500; this.save();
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
      const unlockedSet = new Set(this.getUnlockedHeroes().map(h => h.id));
      const patches = this.state.heroPatches || {};
      const sorted = [...D.HEROES].sort((a, b) => (unlockedSet.has(b.id) ? 1 : 0) - (unlockedSet.has(a.id) ? 1 : 0));
      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-cyan-300">📖 영웅 도감 (해금 ${unlockedSet.size}/${D.HEROES.length}종)</h3>
            <p class="text-xs text-slate-400">2시즌마다 신규 영웅 1명 출시 · 카드를 탭하면 스킬/특성 확인</p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button onclick="window.App.openPatchNotes()" class="btn px-2.5 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-bold whitespace-nowrap">📰 패치노트</button>
            <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap">✕ 닫기</button>
          </div>
        </div>
        <div class="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-2">
          ${sorted.map(h => {
            const r = D.ROLES[h.role];
            const isUnlocked = unlockedSet.has(h.id);
            const d = patches[h.id];
            const netDelta = d ? ((d.hp || 0) / 20 + (d.atk || 0)) : 0;
            const badge = netDelta > 0
              ? '<span class="absolute top-1.5 right-1.5 text-[9px] px-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-extrabold">🔺버프</span>'
              : (netDelta < 0 ? '<span class="absolute top-1.5 right-1.5 text-[9px] px-1 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-extrabold">🔻너프</span>' : '');
            return `
              <button onclick="window.App.openHeroDetail('${h.id}')" class="btn relative p-2.5 rounded-xl bg-slate-900/85 ${isUnlocked ? 'hover:border-cyan-400 border-slate-800' : 'opacity-45 border-slate-800/60'} border text-left flex flex-col items-center">
                ${isUnlocked ? badge : '<span class="absolute top-1.5 right-1.5 text-[9px] px-1 rounded bg-slate-800 text-slate-400 font-bold">🔒미출시</span>'}
                <img src="${window.SpriteEngine.getUrl(h.id)}" class="w-14 h-14 pixel-art ${!isUnlocked ? 'grayscale' : ''}" />
                <div class="font-extrabold text-xs text-white mt-1">${h.name}</div>
                <span class="mt-1 text-[10px] px-1.5 py-0.5 rounded border ${r.bg} whitespace-nowrap">${r.icon} ${r.name}</span>
                <span class="text-[10px] text-slate-400 mt-0.5">${isUnlocked ? h.style : '추후 시즌 출시'}</span>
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
            ${bar('사거리', h.range, 190, 'bg-sky-400')}${bar('이속', h.spd, 130, 'bg-teal-400')}
          </div>

          <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
            <div><span class="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-bold mr-1">패시브</span> <span class="text-slate-200">${h.passive}</span></div>
            <div><span class="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold mr-1">Q</span> <b class="text-white">${h.q.name}:</b> <span class="text-slate-300">${h.q.desc}</span></div>
            <div><span class="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold mr-1">R 궁극기</span> <b class="text-white">${h.r.name}:</b> <span class="text-slate-300">${h.r.desc.replace('최대 0명 공격력 0% 피해 + ','')}</span></div>
          </div>

          <div class="space-y-2">
            ${this.guide75(h)}${talRow(4, h.talents.lv4)}
            ${talRow(7, h.talents.lv7)}
            ${talRow(10, h.talents.lv10)}
          </div>
        </div>
      `, 'hero:' + h.id);
    },


    // ==================== 밴픽 조합 시너지 분석 & 경기 상세 리포트 ====================
    analyzeDraftComp(pickIds) {
      const heroes = pickIds.map(id => D.HERO_MAP[id]).filter(Boolean);
      const roleCnt = { TANK: 0, BRUISER: 0, ASSASSIN: 0, MARKSMAN: 0, MAGE: 0, HEALER: 0, ENCHANTER: 0 };
      const styleCnt = {};
      heroes.forEach(h => {
        const r = h.role === 'SUPPORT' ? 'HEALER' : h.role;
        roleCnt[r] = (roleCnt[r] || 0) + 1;
        styleCnt[h.style] = (styleCnt[h.style] || 0) + 1;
      });
      const badges = [];
      const frontCnt = roleCnt.TANK + roleCnt.BRUISER;
      const dealerCnt = roleCnt.MARKSMAN + roleCnt.MAGE + roleCnt.ASSASSIN;
      const supCnt = roleCnt.HEALER + roleCnt.ENCHANTER;
      const isDream = roleCnt.TANK >= 1 && roleCnt.BRUISER >= 1 && roleCnt.MARKSMAN >= 1 && roleCnt.ASSASSIN >= 1 && roleCnt.HEALER >= 1;
      if (heroes.length >= 3) {
        if (isDream) {
          badges.push({ t: '👑 황금 밸런스 (탱·투·원·근·힐)', cls: 'bg-amber-500/20 text-amber-300 border-amber-400/50' });
        } else if (frontCnt >= 2 && dealerCnt >= 2 && supCnt >= 1) {
          badges.push({ t: '⚖️ 정석 밸런스 (2전열·2딜·1서폿)', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' });
        } else {
          if (frontCnt < 1) badges.push({ t: '⚠️ 전열(탱/투) 부족', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' });
          if (supCnt < 1) badges.push({ t: '⚠️ 서포터(힐/지원) 없음', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' });
          if (roleCnt.MARKSMAN >= 2 && roleCnt.ASSASSIN === 0) badges.push({ t: '💡 원딜 중복 (근딜 보완 추천)', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' });
        }
      }
      Object.entries(styleCnt).forEach(([st, cnt]) => {
        if (cnt >= 3) badges.push({ t: `🔥 ${st} 시너지 (${cnt})`, cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/50' });
        else if (cnt === 2) badges.push({ t: `✦ ${st} (${cnt})`, cls: 'bg-slate-800 text-slate-300 border-slate-700' });
      });
      return { roleCnt, styleCnt, badges };
    },

    renderMatchStatsHtml(res) {
      if (!res || !Array.isArray(res.units) || !res.units.length) return '';
      const units = res.units;
      const maxDmg = Math.max(1, ...units.map(u => u.dmg || 0));
      const maxHeal = Math.max(1, ...units.map(u => u.heal || 0));
      const mvp = matchMvp(units);

      const renderTeam = (teamKey, title, colorCls, barCls) => {
        const list = units.filter(u => u.team === teamKey);
        const totK = list.reduce((s, u) => s + (u.kills || 0), 0);
        const totD = list.reduce((s, u) => s + (u.deaths || 0), 0);
        const nonHeroDeaths = list.reduce((s, u) => s + (u.nonHeroDeaths || 0), 0);
        const totDmg = list.reduce((s, u) => s + (u.dmg || 0), 0);
        return `
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[11px] font-extrabold ${colorCls}">
              <span>${title}</span>
              <span>${totK}킬 ${totD}데스${nonHeroDeaths ? ` (비영웅 사망 ${nonHeroDeaths})` : ''} · 총 딜량 ${Math.round(totDmg).toLocaleString()}</span>
            </div>
            ${list.map(u => {
              const hid = u.heroId || (D.HEROES.find(h => h.name === u.heroName) || {}).id;
              const dmg = Math.round(u.dmg || 0);
              const heal = Math.round(u.heal || 0);
              const dmgPct = Math.max(3, Math.round((dmg / maxDmg) * 100));
              const healPct = heal > 0 ? Math.max(3, Math.round((heal / maxHeal) * 100)) : 0;
              const isMvp = mvp && u === mvp;
              return `
                <div class="p-2 rounded-lg bg-slate-950/75 border ${isMvp ? 'border-amber-400/60' : 'border-slate-800/80'} space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 min-w-0">
                      ${hid ? `<img src="${window.SpriteEngine.getUrl(hid)}" class="w-6 h-6 pixel-art rounded bg-slate-900 shrink-0" />` : ''}
                      <span class="font-bold text-white truncate">${u.playerName}</span>
                      <span class="text-[10px] text-slate-400 truncate">(${u.heroName})</span>
                      ${isMvp ? '<span class="text-[9px] px-1 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/50 font-extrabold shrink-0">👑MVP</span>' : ''}
                    </div>
                    <span class="font-mono text-[11px] font-extrabold text-slate-200 shrink-0">${u.kills || 0} / ${u.deaths || 0}</span>
                  </div>
                  ${this.log75(u)}${u.masteryGain!=null?`<div class="text-[10px] text-sky-300">숙련도 ${M.info(u.mastery).grade} ${u.mastery} → ${M.info(u.masteryAfter).grade} ${u.masteryAfter} (+${u.masteryGain}) · 경기분</div>`:''}
                  <div class="grid grid-cols-2 gap-2 text-[10px]">
                    <div>
                      <div class="flex justify-between text-slate-400 mb-0.5"><span>⚔️ 딜량</span><b class="text-rose-300 font-mono">${dmg.toLocaleString()}</b></div>
                      <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden"><div class="h-full ${barCls}" style="width:${dmgPct}%"></div></div>
                    </div>
                    <div>
                      <div class="flex justify-between text-slate-400 mb-0.5"><span>💚 힐량</span><b class="text-emerald-300 font-mono">${heal.toLocaleString()}</b></div>
                      <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden"><div class="h-full bg-emerald-400" style="width:${healPct}%"></div></div>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
      };

      return `
        <div class="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
          <div class="font-extrabold text-cyan-300">📊 경기 상세 리포트 (딜량 · 힐량 · K/D)</div>
          ${res.decision && res.decision !== 'core' ? `<div class="text-xs text-amber-300">${res.overtime?'연장전':'시간 판정'} · ${({coreDamage:'본진 피해량',towers:'파괴한 타워 수',towerDamage:'타워 피해량',kills:'영웅 처치',captures:'오브젝트 점령',drawLots:'연장 90초 동률 추첨'})[res.decision]}</div>` : ''}
          ${renderTeam('blue', `⚡ ${this.getMyTeamName()}`, 'text-sky-300', 'bg-sky-400')}
          ${renderTeam('red', '🔴 상대 구단', 'text-rose-300', 'bg-rose-400')}
        </div>
      `;
    },

    // ==================== 수동 2밴 5픽 밴픽 ====================
    startDraft(silent = false) {
      if(this===window.App&&this.state.league?.pending)return;
      if(this===window.App&&this.getCurrentWeekMatch())Care.lineup(this.state);
      const cur = this.getCurrentWeekMatch();
      if (!cur) return;
      const map = this.getSeriesMap(cur.mode, cur.gameNum || 1);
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
        matchKey: matchKey(this.state,cur),
        matchLabel: cur.label,
        bo: cur.bo || 1,
        gameNum: cur.gameNum || 1,
        scoreA: cur.scoreA || 0,
        scoreB: cur.scoreB || 0,
        map,
        seq,
        step: 0,
        blueBans: [],
        redBans: [],
        bluePicks: [],
        redPicks: [],
        selectedHero: null
      };
      if (!silent) {
        if(this===window.App&&Care.permitted(this.state,4))this.autoCompleteDraft(true);
        this.showScreen('draft');this.renderDraft()
      }
    },

    renderDraft() {
      const dr = this.draft;
      if (!dr) return;
      const starters = this.state.roster.slice(0, 5);
      const aLv = this.state.facilities.analyst || 1;
      const done = dr.step >= dr.seq.length;dr.locked=done;
      const curTurn = done ? null : dr.seq[dr.step];
      const curPlayer = (!done && curTurn.team === 'blue' && curTurn.type === 'pick') ? starters[dr.bluePicks.length] : null;
      const used = new Set([...dr.blueBans, ...dr.redBans, ...dr.bluePicks, ...dr.redPicks]);

      const prevY = window.scrollY;
      const el = document.getElementById('screen-draft');
      el.innerHTML = `
        <div class="card p-3 space-y-3">${this.advice(dr,used,curPlayer)}${this.draft75(dr)}
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-[11px] font-bold text-amber-300">${dr.matchLabel}</div>
              <div class="text-sm sm:text-base font-extrabold ${done ? 'text-emerald-400' : (curTurn.team === 'blue' ? 'text-sky-300' : 'text-rose-400')}">
                ${done ? '✅ 밴픽 완료! 경기를 시작하세요' : `${curTurn.team === 'blue' ? this.getMyTeamName() : dr.opponent.name} ${curTurn.type === 'ban' ? '밴(BAN)' : '픽(PICK)'} (${dr.step + 1}/14)`}
              </div>
              <div class="text-xs text-slate-400">${this.opponentPlan(dr.redPicks)?'상대 전술 · '+this.opponentPlan(dr.redPicks).name+' / ':''}상대: ${dr.opponent.badge || ''} ${dr.opponent.name} · 전장: ${dr.map.icon} ${dr.map.name} · 분석실 Lv.${aLv}</div>
              ${dr.bo === 3 ? `<div class="text-[11px] font-extrabold text-amber-300 mt-0.5">🔥 3판 2승제 시리즈 스코어 · ⚡ ${this.getMyTeamName()} ${dr.scoreA} : ${dr.scoreB} ${dr.opponent.name}</div>` : ''}
            </div>
            <div class="flex gap-1.5">
              ${!done ? `<button onclick="window.App.autoCompleteDraft()" class="btn px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-extrabold whitespace-nowrap">⚡ 자동 밴픽</button>` : ''}
              <button onclick="window.App.showScreen('lobby')" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold whitespace-nowrap">로비로</button>
            </div>
          </div>

          ${(() => {
            const blueSyn = this.analyzeDraftComp(dr.bluePicks);
            const redSyn = this.analyzeDraftComp(dr.redPicks);
            const oppMostIds = [...new Set(dr.opponent.roster.flatMap(p => p.most || []))].filter(id => D.HERO_MAP[id]);
            return `
          ${(() => {
            const curTac = this.getCoachTactic();
            const fit = this.evaluateTacticFit(curTac.key, dr.bluePicks);
            return `
              <div class="p-2 rounded-xl bg-indigo-950/45 border border-indigo-400/40 text-[11px] flex items-center justify-between gap-2">
                <div class="min-w-0 truncate">
                  <span class="text-slate-300">📋 감독 전술:</span>
                  <b class="text-white">${curTac.name}</b>
                  <span class="ml-1 font-bold ${fit.cls}">${fit.label}</span>
                </div>
                <button onclick="window.App.openTacticsModal(true)" class="btn px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-extrabold whitespace-nowrap shrink-0">전술 변경</button>
              </div>
            `;
          })()}

          <div class="p-2 rounded-xl bg-slate-900/80 border border-indigo-500/30 text-[11px] flex flex-wrap items-center gap-1.5">
            <span class="font-extrabold text-rose-300">🔍 상대 주요 모스트 (저격 밴 추천):</span>
            ${oppMostIds.slice(0, 6).map(id => {
              const h = D.HERO_MAP[id];
              const isBanned = used.has(id);
              return `<span class="px-1.5 py-0.5 rounded border ${isBanned ? 'bg-slate-800 text-slate-500 border-slate-700 line-through' : 'bg-rose-950/60 text-rose-200 border-rose-500/40 font-bold'}">${h.name}</span>`;
            }).join('')}
          </div>

          <details class="p-2 rounded-xl bg-slate-900/80 border border-rose-500/30 text-[11px]">
            <summary class="cursor-pointer font-bold text-rose-300">상대 선수별 주력 영웅 · 숙련도 상위 3명</summary>
            <div class="mt-2 space-y-1.5">${dr.opponent.roster.map(p=>`
              <button class="btn w-full p-2 text-left rounded-lg bg-slate-800" onclick="App.openPlayerDetail('${p.id}')">
                <b class="text-rose-200">${p.pos} · ${p.name}</b>
                <span class="flex flex-wrap gap-x-3 mt-1">${strongest(p,this.getUnlockedHeroes()).slice(0,3).map(h=>`<span class="${used.has(h.id)?'opacity-50':''}">${h.name} ${this.masteryBadge(p,h.id)}</span>`).join('')}</span>
              </button>`).join('')}</div>
          </details>
          <div class="grid grid-cols-2 gap-2">
            <div class="p-2.5 rounded-xl bg-sky-950/30 border border-sky-500/40 space-y-1">
              <div class="flex justify-between text-[11px] font-bold">
                <span class="text-sky-300">${this.getMyTeamName()}</span>
                <span class="text-rose-300">BAN: ${dr.blueBans.map(id => D.HERO_MAP[id].name).join(', ') || '-'}</span>
              </div>
              ${blueSyn.badges.length ? `<div class="flex flex-wrap gap-1 pb-0.5">${blueSyn.badges.map(b => `<span class="text-[9px] px-1.5 py-0.5 rounded border font-bold ${b.cls}">${b.t}</span>`).join('')}</div>` : ''}
              ${starters.map((p, i) => {
                const hid = dr.bluePicks[i];
                const h = hid ? D.HERO_MAP[hid] : null;
                return `
                  <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-0.5 text-xs bg-slate-900/80 rounded-lg px-2 py-1 border ${curPlayer && curPlayer.id === p.id ? 'border-amber-400' : 'border-slate-800'}">
                    <span class="text-[11px] sm:text-xs text-slate-200 whitespace-nowrap"><b class="text-sky-400">${p.pos}</b> ${p.name}</span>
                    ${h ? `<span class="flex items-center gap-1 font-bold text-[11px] sm:text-xs text-sky-300 shrink-0"><img src="${window.SpriteEngine.getUrl(h.id)}" class="w-4 h-4 sm:w-5 sm:h-5 pixel-art" />${h.name}</span><span class="text-[10px]">${this.masteryBadge(p,h.id)}</span>` : '<span class="text-[10px] text-slate-600">대기</span>'}
                  ${h?this.card75(p,h,true,done):''}
                  </div>
                `;
              }).join('')}
            </div>

            <div class="p-2.5 rounded-xl bg-rose-950/30 border border-rose-500/40 space-y-1">
              <div class="flex justify-between text-[11px] font-bold">
                <span class="text-rose-300">${dr.opponent.name}</span>
                <span class="text-rose-300">BAN: ${dr.redBans.map(id => D.HERO_MAP[id].name).join(', ') || '-'}</span>
              </div>
              ${redSyn.badges.length ? `<div class="flex flex-wrap gap-1 pb-0.5">${redSyn.badges.map(b => `<span class="text-[9px] px-1.5 py-0.5 rounded border font-bold ${b.cls}">${b.t}</span>`).join('')}</div>` : ''}
              ${dr.opponent.roster.map((p, i) => {
                const hid = dr.redPicks[i];
                const h = hid ? D.HERO_MAP[hid] : null;
                const mTxt = (p.most || []).map(id => D.HERO_MAP[id] ? D.HERO_MAP[id].name : '').filter(Boolean).join('/');
                return `
                  <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 text-xs bg-slate-900/80 rounded-lg px-2 py-1 border border-slate-800">
                    <div class="min-w-0">
                      <div class="text-[11px] sm:text-xs text-slate-200 whitespace-nowrap"><b class="text-rose-400">${p.pos}</b> ${p.name}</div>
                      ${!h && mTxt ? `<div class="text-[9px] text-rose-300/80 truncate">모스트: ${mTxt}</div>` : ''}
                    </div>
                    ${h ? `<span class="flex items-center gap-1 font-bold text-[11px] sm:text-xs text-rose-300 shrink-0"><img src="${window.SpriteEngine.getUrl(h.id)}" class="w-4 h-4 sm:w-5 sm:h-5 pixel-art" />${h.name}</span><span class="text-[10px]">${this.masteryBadge(p,h.id)}</span>` : '<span class="text-[10px] text-slate-600 shrink-0">대기</span>'}
                  ${h?this.card75(this.preview75(p,h,dr),h,true,true):''}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
            `;
          })()}

          ${done ? `
            <div class="grid grid-cols-3 gap-2">
              <button onclick="window.App.launchBattle()" class="btn col-span-2 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-sky-600 text-white font-extrabold text-sm shadow-lg">${dr.bo === 3 ? `⚔️ ${dr.gameNum}세트 5v5 시작!` : '⚔️ 5v5 경기 시작!'}</button>
              <button onclick="window.App.skipFromDraft()" class="btn py-3 rounded-xl bg-amber-600 text-white font-extrabold text-sm">${dr.bo === 3 ? `⚡ ${dr.gameNum}세트 스킵` : '⚡ 경기 스킵'}</button>
            </div>
          ` : `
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

            ${dr.selectedHero?(curPlayer?this.card75(curPlayer,D.HERO_MAP[dr.selectedHero],true):this.guide75(D.HERO_MAP[dr.selectedHero])):''}
            <div class="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
              ${this.getUnlockedHeroes().map(h => {
                const isUsed = used.has(h.id);
                const isSel = dr.selectedHero === h.id;
                const isMost = curPlayer && curPlayer.most && curPlayer.most.includes(h.id);
                const isOppMost = curTurn && curTurn.type === 'ban' && dr.opponent.roster.some(p => (p.most || []).includes(h.id));
                const r = D.ROLES[h.role];
                return `
                  <button ${isUsed || curTurn.team !== 'blue' ? 'disabled' : ''} onclick="window.App.tapDraftHero('${h.id}')"
                    class="btn relative p-2 rounded-xl border flex flex-col items-center text-center ${isSel ? 'bg-sky-900/70 border-amber-400 ring-1 ring-amber-400' : 'bg-slate-900/80 border-slate-800'} ${isUsed ? 'opacity-30' : ''}">
                    ${isMost ? '<span class="absolute top-1 right-1 text-[9px] px-1 rounded bg-amber-500 text-slate-950 font-extrabold">⭐모스트</span>' : (isOppMost ? '<span class="absolute top-1 right-1 text-[9px] px-1 rounded bg-rose-600 text-white font-extrabold">🎯상대</span>' : '')}
                    <img src="${window.SpriteEngine.getUrl(h.id)}" class="w-10 h-10 pixel-art" />
                    <div class="text-[11px] font-bold text-white mt-0.5 truncate w-full">${h.name}</div>
                    <div class="text-[9px] text-slate-400">${r.icon}${r.name}</div>
                    ${curPlayer?`<div class="text-[10px] mt-1">${this.masteryBadge(curPlayer,h.id)}</div>`:''}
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
      if (dr.selectedHero === heroId) this.confirmDraftPick();
      else { dr.selectedHero = heroId; this.renderDraft(); }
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
      const unlocked = this.getUnlockedHeroes();
      const avail = unlocked.filter(h => !usedSet.has(h.id));
      if (!avail.length) return unlocked[0].id;
      const diff = this.getDiffConfig();
      const dr = this.draft;
      const blue=dr.seq[dr.step].team==='blue';
      const own=blue?this.state.roster.slice(0,5):dr.opponent.roster;
      const opp=blue?dr.opponent.roster:this.state.roster.slice(0,5);
      if(type==='ban') {
        // Avoid exhausting a role group before the ten picks, especially with 16 unlocked heroes.
        const safe=avail.filter(h=>{
          const group=getPosAllowedRoles(D.POSITIONS.find(pos=>getPosAllowedRoles(pos).includes(h.role)));
          const supply=avail.filter(a=>group.includes(a.role)).length;
          const need=[...own,...opp].filter(p=>getPosAllowedRoles(p.pos).includes(h.role)).length;
          // Avoid banning one of the last two options for a shared specialty.
          const shared=own.some(p=>p.most.some(id=>D.HERO_MAP[id]?.role===h.role))
            && opp.some(p=>p.most.some(id=>D.HERO_MAP[id]?.role===h.role));
          return supply>need && (!shared || avail.filter(a=>a.role===h.role).length>2);
        });
        const candidates=safe.length?safe:avail;
        // Allow a targeted ban outside the shared specialty rule, preserving role coverage.
        const wide=avail.filter(h=>{
          const group=getPosAllowedRoles(D.POSITIONS.find(pos=>getPosAllowedRoles(pos).includes(h.role)));
          return avail.filter(a=>group.includes(a.role)).length>[...own,...opp].filter(p=>getPosAllowedRoles(p.pos).includes(h.role)).length;
        });
        const options=wide.length && Math.random()<.19?wide:candidates;
        const threats=options.map(h=>({id:h.id,score:Math.max(...opp.map(p=>M.value(p,h.id)+S75.rating(p,h,[],[],diff.level)))
          - .3*Math.max(...own.map(p=>M.value(p,h.id))) + Math.random()*9}));
        threats.sort((a,b)=>b.score-a.score);
        return Math.random()<diff.aiTargetBanChance?threats[0].id:pick(options).id;
      }
      const allies=pickedIds.map(id=>D.HERO_MAP[id]);
      const enemies=(blue?dr.redPicks:dr.bluePicks).map(id=>D.HERO_MAP[id]);
      return chooseHero(own[pickedIds.length],avail,allies,enemies,dr.map.name,
        blue?10-(C.precision(this.state)-44)/15:diff.noise*(dr.opponent.staff?1-(C.precision(dr.opponent)-44)/180:1)).id;
    },

    processAiDraftStep() {
      const dr = this.draft;
      if (!dr || dr.step >= dr.seq.length) return;
      const turn = dr.seq[dr.step];
      if (turn.team !== 'red') return;
      setTimeout(() => {
        if (this.draft !== dr || dr.step >= dr.seq.length || dr.seq[dr.step].team !== 'red') return;
        const used = new Set([...dr.blueBans, ...dr.redBans, ...dr.bluePicks, ...dr.redPicks]);
        const hid = this.pickAiHero(turn.type, dr.redPicks, used);
        if (turn.type === 'ban') dr.redBans.push(hid);
        else dr.redPicks.push(hid);
        dr.step++;
        this.renderDraft();
        this.processAiDraftStep();
      }, 350);
    },

    autoCompleteDraft(silent = false) {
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
      dr.selectedHero = null;dr.locked=true;
      if (!silent) this.renderDraft();
    },

    opponentPlan(ids){
      const level=this.getDiffConfig().level;
      if(level<2 || ids.length!==5)return null;
      const heroes=ids.map(id=>D.HERO_MAP[id]);
      const ranged=heroes.filter(h=>['MARKSMAN','MAGE'].includes(h.role)).length;
      const dive=heroes.filter(h=>h.style==='돌진형').length;
      const effort=level===3?.016:.008;
      if(dive>=2)return {name:'돌진 연계',speed:1+2*effort,atk:1+effort};
      if(ranged>=2)return {name:'원거리 압박',atk:1+1.5*effort};
      return {name:'전열 유지',hp:1+1.5*effort};
    },

    // One pre-match calculation. Always derive from the original player.
    preparedSide(t,ids,map) {
      const f=t.facilities||{},a=f.analyst||1,l=f.lounge||1;
      const exp=1+Math.min(4,a-1)*.06+this.getFacilityCampusTier(f).expMult;
      const picks=ids.map((heroId,i)=>{
        const p=t.roster[i],h=D.HERO_MAP[heroId];
        const home=h?.bestMap===map.name&&a>=2?Math.min(2,Math.floor(a/2)):0;
        const peak=p.cond>=92&&l>=2?Math.min(2,Math.floor(l/3)+1):0;
        return {heroId,player:home||peak?{...p,ovr:Math.min(99,p.ovr+home+peak)}:p}
      });
      return {picks,exp}
    },

    buildBattleConfig() {
      const dr = this.draft;
      const st = this.state;
      const blue=this.preparedSide(st,dr.bluePicks,dr.map);
      const baseTac = this.getCoachTactic();
      const fit = this.evaluateTacticFit(baseTac.key, dr.bluePicks);
      dr.locked=true;
      dr.redPicks.forEach((id,i)=>S75.plan(this.state,dr.opponent.roster[i],id,dr.redPicks,dr.bluePicks));
      const red=this.preparedSide(st.league?dr.opponent:{roster:dr.opponent.roster},dr.redPicks,dr.map);
      const tactic = { ...baseTac, fitBonus: fit.bonus };
      return {
        showPowers:!this.state.hidePowers, teamName: this.getMyTeamName(),
        matchKey: dr.matchKey, mode:this.getCurrentWeekMatch().mode,
        map: dr.map,
        opponent: dr.opponent,
        redPlan:this.opponentPlan(dr.redPicks),
        tactic,
        expBonus:blue.exp,redExpBonus:red.exp,
        bluePicks:blue.picks,redPicks:red.picks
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
      if (!this.getCurrentWeekMatch()) return;
      this.startDraft();
      this.autoCompleteDraft();
      this.skipFromDraft();
    },

    // ==================== 경기 결과 처리 (정규 / 플레이오프 / 국제 마스터즈) ====================
    settleMastery(cur,res) {
      const key=matchKey(this.state,cur);
      if (res.matchKey!==key || this.state.lastMasteryMatch===key) return false;
      const players=new Map([...this.state.roster,...cur.opponent.roster].map(p=>[p.id,p]));
      const mvp = matchMvp(res.units);
      const seen=new Set();
      for (const u of res.units) {
        const p=players.get(u.playerId);
        if (!p || seen.has(p.id)) continue;
        seen.add(p.id);
        u.masteryGain=awardAppearance(p,u.heroId,cur.mode,(u.team==='blue')===res.win,u===mvp,u.team==='blue'?this.state:cur.opponent);
        u.masteryAfter=p.mastery[u.heroId];
        const record=(p.heroRecord??={})[u.heroId]??=[0,0];
        record[0]++;if((u.team==='blue')===res.win)record[1]++;
      }
      this.state.lastMasteryMatch=key;
      if(this.draft)this.draft.locked=false;
      return true;
    },

    // Keep v70's lightweight result for parallel fixtures, with real picks and growth.
    simulateLeagueFixture(a,b,mode,draft) {
      const teams=[a,b],picks=[[],[]];
      if(draft){
        // The shared draft already planned S branches. No synthetic MVP.
        for(const [i,ids] of [draft.bluePicks,draft.redPicks].entries())picks[i]=ids.map(id=>D.HERO_MAP[id]);
      }else{
      const pool=this.getUnlockedHeroes(),used=new Set();
      const map=this.getSeriesMap(mode,1);
      for(let i=0;i<5;i++) for(const side of (i%2?[1,0]:[0,1])) {
        const p=teams[side].roster[i];
        const h=chooseHero(p,pool.filter(h=>!used.has(h.id)),picks[side],picks[1-side],map.name,8);
        picks[side].push(h);
        used.add(h.id);
      }
      teams.forEach((t,j)=>t.roster.forEach((p,i)=>S75.plan(this.state,p,picks[j][i].id,picks[j].map(h=>h.id),picks[1-j].map(h=>h.id))));
      }
      const ratings=teams.map((t,side)=>t.roster.map((p,i)=>
        p.ovr*(1+Traits.combat(p,picks[side][i].role,M.info(M.value(p,picks[side][i].id)).percent,
          t.roster,mode,this.getWeekKey()+'/'+mode+'/'+a.id+'/'+b.id).bonus/100)*(1+(p.cond-90)*.002)));
      const strength=side=>ratings[side].reduce((a,b)=>a+b,0)+rand(-12,12);
      const winner=strength(0)>=strength(1)?0:1;
      const star=ratings[winner].indexOf(Math.max(...ratings[winner]));
      teams.forEach((t,side)=>t.roster.forEach((p,i)=>
        awardAppearance(p,picks[side][i].id,mode,side===winner,!this.state.league && side===winner && i===star,t)));
      teams.forEach((t,side)=>t.roster.forEach(p=>H.appearance(this.state,p,t.id,mode,side===winner)));
      return teams[winner].id;
    },

    toggleCare(){this.carePanel()},

    nextCondition(p,starter,win,owner,streak=0){
      if(!starter)return Math.min(100,p.cond+7);
      const cost=win?2:Traits.has(p,'강철 멘탈')?3:5;
      return clamp(+(p.cond+3+(p.cond<88?3:0)-C.loss(owner,p,cost-streak)).toFixed(2),45,100);




    },

    weeklyTraining() {
      const st=this.state,week=this.getWeekKey();
      if(st.trainingWeek===week || st.phase!=='regular'||st.league&&st.week%2) return;
      const pool=this.getUnlockedHeroes();
      const diff=this.getDiffConfig();
      const train=(p,ai,mood,owner)=>{
        p.cond=Math.min(100,p.cond+mood);
        const inRole=pool.filter(h=>getPosAllowedRoles(p.pos).includes(h.role));
        const ranked=strongest(p,inRole.length?inRole:pool);
        let {goal,heroId}=p.training;
        const plan=ai?null:Care.current.get(p);
        if(plan){goal=plan.goal;heroId=plan.heroId}
        else if(ai || (!st.care && st.autoCare && goal==='basic'&&!p.training.manual)){
          const aim=Dev762.study(st,p,ranked);
          const coach=ai?C.rolePower(owner.staff.find(c=>c.role===1)):0;
          const developing=p.age<=23&&p.pot-p.ovr>=6;
          const chance=Math.min(.8,diff.focus+(ai&&st.league?(developing?.1:.2)+coach*.2:0));
          const focus=!ai||TraitsRandom(p.id,week)<chance;
          goal=p.cond<(ai?86:89)?'rest':aim&&focus?'main':'basic';
          heroId=goal==='main'?aim.id:null;
          if(ai)p.training={goal,heroId};
        }
        if(goal==='rest') {
          const before=p.cond;
          if(ai || st.restWeek!==week || !st.roster.includes(p)) p.cond=Math.min(100,p.cond+3);
          p.lastTraining={week,goal,delta:p.cond-before};
          return;
        }
        const focus=goal==='main'||goal==='newHero';
        const target=(ai||(!plan&&!p.training.manual&&st.autoCare&&goal==='basic'))&&!focus?Dev762.study(st,p,ranked):plan?.heroId?pool.find(h=>h.id===plan.heroId):focus ? pool.find(h=>h.id===heroId)
          : goal==='position' ? ranked.at(-1) : ranked[(st.week-1)%Math.min(3,ranked.length)];
        if (!target) {p.lastTraining={week,goal:'rest',delta:0};return}
        const delta=M.improve(p,target.id,(focus?3:1)*C.mastery(owner,p,target.id,true));
        Traits.train(p);
        // A lighter schedule after consecutive basic weeks. Directed training
        // (including AI management) has a full workload. No activity is spent.
        const managed=plan?plan.role>=0:st.autoCare&&p.training.goal==='basic'&&!p.training.manual;
        const light=!ai && (managed || goal==='basic') && st.roster.includes(p)
          && p.lastTraining?.week===week-(st.league?2:1) && (managed||p.lastTraining.goal==='basic')
          && st.activityDoneWeek!==week;
        const recovery=light?Math.min(2,Math.max(0,96-p.cond)):0;
        p.cond+=recovery;
        p.lastTraining={week,goal,heroId:target.id,delta};
        if(recovery)p.lastTraining.recovery=recovery;
      };
      const squad=(players,ai,owner)=>{
        const mood=C.recover(owner,players);
        players.forEach(p=>train(p,ai,mood,owner));
      };
      squad(st.roster,false,st);
      squad(st.academyRoster,false,st);





      for(const t of st.aiTeams){
        const starters=new Set(this.getAiStarters(t));
        for(const p of t.roster)p.cond=this.nextCondition(p,starters.has(p),!p.development.losses,t);
        squad(t.roster,true,t);
      }
      st.trainingWeek=week;
    },

    handleMatchComplete(res, silent = false) {
      const cur = this.getCurrentWeekMatch();
      if (!cur) return;
      Dev762.begin(this.state);if(!this.settleMastery(cur,res)) return;
      this.recordHeroMatchStats(res); H.battle(this.state,cur,res,matchMvp(res.units));
      if (cur.mode === 'playoff') { this.handlePlayoffMatch(res, cur); return; }
      if (cur.mode === 'masters') { this.handleMastersMatch(res, cur); return; }

      const st = this.state;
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

      const otherLogs = [],localLogs=[];
      cur.weekMatches.forEach(m => {
        if (m === cur.myMatch) return;
        const ta = st.aiTeams.find(t => t.id === m.a);
        const tb = st.aiTeams.find(t => t.id === m.b);
        const wonA=m.winner?m.winner===m.a:this.simulateLeagueFixture(this.getTeamById(m.a),this.getTeamById(m.b),'regular')===m.a;
        const winTeam = wonA ? ta : tb;
        const loseTeam = wonA ? tb : ta;
        winTeam.wins++;
        loseTeam.losses++;
        m.winner = winTeam.id;
        (ta.tier===st.tier?localLogs:otherLogs).push(`${winTeam.name} 승 vs ${loseTeam.name}`);
      });

      const mvp = matchMvp(res.units);
      const hasBlueMvp = mvp && mvp.team === 'blue';

      const fin = this.calcWeeklyIncomeBreakdown(res.win, hasBlueMvp);
      const net = fin.net;
      st.money += net; st.lastFinance={...fin,season:st.season,week:st.week};

      const campus = this.getFacilityCampusTier();
      const mktLv = st.facilities.marketing || 1;
      if (res.win) {
        st.winStreak = (st.winStreak || 0) + 1;
        st.fanBase = clamp((st.fanBase || 100) + Traits.fans(st.roster.slice(0,5),(st.league?st.rep/10:10) + mktLv * 2 + (st.winStreak >= 2 ? 5 : 0)), 50, campus.fanCap);
      } else {
        st.winStreak = 0;
        st.fanBase = clamp((st.fanBase || 100) - 4, 50, campus.fanCap);
      }

      const diff = this.getDiffConfig();
      const trainLv = st.facilities.train || 1;


      const streakFatigue = (st.winStreak || 0) >= diff.winStreakPenaltyStart ? -3 : 0;
      const finishCare=Care.prepare(st);
      const growthLogs = [];
      st.roster.forEach((p, idx) => {
        const isStarter = idx < 5;
        if(st.league&&st.week%2)return; p.cond=this.nextCondition(p,isStarter,res.win,st,streakFatigue);
        if(Dev762.grow(st,p,false,isStarter))growthLogs.push(p.name+' OVR '+p.ovr);
        if (p.age <= 21 && trainLv >= 5 && p.pot < 99 && Math.random() < (trainLv - 4) * 0.025) {
          const [k, mk] = pick([['mech', 'maxMech'], ['macro', 'maxMacro'], ['team', 'maxTeam']]);
          if (p[mk] < 99) {
            p[mk]++;
            p.pot = Math.round((p.maxMech + p.maxMacro + p.maxTeam) / 3);
            growthLogs.push(`✨${p.name} 잠재력 돌파(${p.pot})`);
          }
        }
      });

      if(!st.league||!(st.week%2))this.processAiWeeklyGrowth();
      const acadRes = st.league&&st.week%2?null:this.runAcademyWeeklyMatches();
      if(!st.league||!(st.week%2))this.weeklyTraining();
      C.resolve(st,({id,age,pos,ovr,pot,r})=>{
        const pool=this.getUnlockedHeroes().filter(h=>getPosAllowedRoles(pos).includes(h.role));
        const most=[];
        while(pool.length&&most.length<2)most.push(pool.splice(r(0,pool.length-1),1)[0].id);
        const name=D.PRO_NAMES[r(0,D.PRO_NAMES.length-1)]+'·'+C.week(st);
        return preparePlayer({id,name,age,pos,ovr,pot,most,mech:ovr,macro:ovr,team:ovr,maxMech:pot,maxMacro:pot,maxTeam:pot,
          cond:90,contract:2,scouted:false,acadExp:0,acadGames:0,acadWins:0},new Set(st.unlockedHeroes),true);
      }); finishCare?.();H.weekly(st);
      if(st.league) League.payAI(st); else C.weekly(st);Dev762.end(st,true);

      st.week++;
      const regularOver = st.week > (st.league?18:9);
      const newOffer = !regularOver ? this.generateIncomingTradeOffer(false) : null;window.Flow762?.boundary(st,newOffer);
      this.save();
      if (silent) return;
      this.showScreen('lobby');
      this.renderAll();

      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between">
          <div>
            <h3 class="text-lg font-extrabold ${res.win ? 'text-emerald-400' : 'text-rose-400'}">${res.win ? '🏆 VICTORY! 경기 승리' : '💔 DEFEAT... 경기 패배'}</h3>
            <p class="text-xs text-slate-400">${res.map.icon} ${res.map.name} · ${Math.floor(res.duration / 60)}분 ${res.duration % 60}초 · MVP: <b class="text-amber-300">${mvp.playerName} (${mvp.heroName})</b></p>
          </div>
          <button onclick="window.App.afterRegularModal(${regularOver})" class="btn px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-extrabold whitespace-nowrap shrink-0">${regularOver ? '🏆 정규 결산' : '확인'}</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-3 text-xs">
          ${newOffer ? `
            <div class="p-3 rounded-xl bg-amber-950/50 border border-amber-400/60 flex items-center justify-between gap-2">
              <div class="text-amber-200">
                📩 <b>${newOffer.fromTeamBadge} ${newOffer.fromTeamName}</b>에서 <b>[${newOffer.wantPos}] ${newOffer.wantPlayerName}</b> 트레이드 역제안을 보냈습니다!
              </div>
              <button onclick="window.App.closeModal(); window.App.openTransfer('incoming')" class="btn px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-extrabold whitespace-nowrap shrink-0">제안 확인</button>
            </div>
          ` : ''}

          <div class="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
            <div class="font-extrabold text-sky-300">💰 주간 재정 정산 (팬덤 ♥ ${st.fanBase}/${campus.fanCap})</div>
            <div class="flex justify-between"><span>스폰서 고정 + 승리 수당</span><b class="text-emerald-400">+${formatKRW(fin.sponsorFixed + fin.winBonus)}</b></div>
            ${[['관중 입장료',fin.tickets],['방송 중계권',fin.broadcast],['리그 지원금',fin.league]].map(([label,v])=>`<div class="flex justify-between"><span>${label}</span><b class="text-emerald-400">+${formatKRW(v)}</b></div>`).join('')}
            <div class="flex justify-between"><span>🛍️ 굿즈 &amp; 캠퍼스 수익</span><b class="text-emerald-400">+${formatKRW(fin.merch)}</b></div>
            ${(fin.streakBonus + fin.mvpBonus + fin.starBonus) > 0 ? `<div class="flex justify-between"><span>🔥 연승 · MVP · 스타 보너스</span><b class="text-amber-300">+${formatKRW(fin.streakBonus + fin.mvpBonus + fin.starBonus)}</b></div>` : ''}
            <div class="flex justify-between"><span>선수단 급여 지출</span><b class="text-rose-400">-${formatKRW(fin.totalSalary)}</b></div>
            <div class="flex justify-between"><span>코치 급여</span><b class="text-rose-400">−${formatKRW(fin.coachPay)}</b></div>
            ${fin.upkeep > 0 ? `<div class="flex justify-between"><span>🏢 구단 시설 유지비</span><b class="text-rose-400">-${formatKRW(fin.upkeep)}</b></div>` : ''}
            ${fin.luxuryTax > 0 ? `<div class="flex justify-between"><span>⚖️ 샐러리캡(${formatKRW(fin.salaryCap)}) 초과 사치세</span><b class="text-rose-400">-${formatKRW(fin.luxuryTax)}</b></div>` : ''}
            <div class="flex justify-between pt-1 border-t border-slate-800"><span>주간 순수익</span><b class="${net >= 0 ? 'text-emerald-300' : 'text-rose-400'}">${net >= 0 ? '+' : ''}${formatKRW(net)}</b></div>
          </div>

          ${this.renderMatchStatsHtml(res)}
          <details class="rounded-xl bg-indigo-950/40 border border-indigo-500/30 p-3">
            <summary class="font-bold text-indigo-200 cursor-pointer">개인 훈련 결과 · 1군 및 아카데미</summary>
            <div class="grid sm:grid-cols-2 gap-1 mt-2">
              ${[...st.roster,...st.academyRoster].map(p=>{
                const t=p.lastTraining;
                if(!t || t.week!==st.trainingWeek) return '';
                return `<div class="flex flex-wrap justify-between gap-1 p-1.5 rounded-lg bg-slate-900/70"><span>${p.name} · ${trainingNames[t.goal]}</span><b class="text-emerald-300">${D.HERO_MAP[t.heroId]?.name||'컨디션'} +${t.delta}${t.recovery?' · 컨디션 +'+t.recovery:''}</b></div>`;
              }).join('')}
            </div>
          </details>

          ${growthLogs.length ? `<div class="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-300">📈 1군 주간 성장: <b>${growthLogs.join(', ')}</b></div>` : ''}
          ${acadRes ? `<div class="p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-500/40 text-cyan-200">🎓 <b>아카데미 2군 자동 경기:</b> ${acadRes.summary}${acadRes.logs.length ? `<div class="text-emerald-300 mt-1">↳ 2군 성장: <b>${acadRes.logs.join(', ')}</b></div>` : '<div class="text-slate-400 mt-0.5">↳ 출전 선수 전원 2군 경기 경험치(XP) 획득</div>'}</div>` : ''}

          <div class="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <div class="font-extrabold text-slate-300 mb-1">📰 소속 리그 다른 경기 (${localLogs.length}경기)</div>${localLogs.map(l=>`<div>• ${l}</div>`).join("")}<div class="font-bold mt-2">다른 리그 (${otherLogs.length}경기)</div>
            ${otherLogs.map(l => `<div class="text-slate-400">• ${l}</div>`).join('')}
          </div>
        </div>
      `, 'match_result');
    },

    afterRegularModal(regularOver) {
      this.closeModal();
      if (regularOver) this.finishRegularSeason();
    },

    fastForwardRegular() {
      const st = this.state;
      if (st.phase !== 'regular') {
        this.toast('정규 시즌 진행 중에만 사용할 수 있습니다.');
        return;
      }
      while (st.week <= (st.league?18:9)) {
        if (!this.getCurrentWeekMatch()) break;
        this.startDraft(true);
        this.autoCompleteDraft(true);
        const res = window.BattleEngine.simulateInstantMatch(this.buildBattleConfig());
        this.handleMatchComplete(res, true);
      }
      this.save();
      this.renderAll();
      this.finishRegularSeason();
    },

    processAiWeeklyGrowth() {
      const st = this.state;
      const diff = this.getDiffConfig();
      st.aiTeams.forEach(t => {
        const first=this.getAiStarters(t);
        t.roster.forEach(p => {
          if(Dev762.grow(t,p,false,first.includes(p))&&!st.league)p.salary=calcMarketSalary(p.ovr,p.pot,p);
        });
      });
    },

    // ==================== 3판 2승제(Bo3) 시리즈 유틸 & UI ====================
    createBo3Series(aId, bId) {
      return { a: aId, b: bId, bo: 3, scoreA: 0, scoreB: 0, games: [], winner: null };
    },

    getSeriesMap(mode, gameNum = 1) {
      const baseIdx = (this.state.week + this.state.season + (mode === 'masters' ? 1 : 0)) % D.MAPS.length;
      return D.MAPS[(baseIdx + Math.max(0, gameNum - 1)) % D.MAPS.length];
    },

    applyBo3SetFatigue(win) {
      const st = this.state;
      const loungeLv = st.facilities.lounge || 1;
      const medLv = st.facilities.medical || 1;
      st.roster.forEach((p, idx) => {
        if (idx < 5) {
          const delta = (win ? -2 : (p.trait === '강철 멘탈' ? -3 : -5));
          p.cond=clamp(+(p.cond-C.loss(st,p,-delta)).toFixed(2),45,100);
        } else {
          p.cond = clamp(p.cond + 3 + loungeLv + Math.floor(medLv / 2), 45, 100);
        }
      });
    },

    renderSeriesBoxHtml(series, oppTeam, theme = 'purple') {
      if (!series || series.bo !== 3) return '';
      const sA = series.scoreA || 0;
      const sB = series.scoreB || 0;
      const games = series.games || [];
      const pips = (cnt, activeCls) => [0, 1].map(i =>
        `<span class="inline-block w-2.5 h-2.5 rounded-full ${i < cnt ? activeCls : 'bg-slate-700'}"></span>`
      ).join(' ');
      const boxBorder = theme === 'amber' ? 'border-amber-400/50 bg-slate-950/75' : 'border-purple-400/50 bg-slate-950/75';
      return `
        <div class="p-2.5 rounded-xl border ${boxBorder} space-y-2">
          <div class="flex items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="font-extrabold text-sky-300 truncate">⚡ ${this.getMyTeamName()}</span>
              <span class="shrink-0">${pips(sA, 'bg-sky-400 shadow-[0_0_6px_#38bdf8]')}</span>
            </div>
            <div class="px-2.5 py-0.5 rounded-lg bg-slate-900 border border-slate-700 font-mono font-extrabold text-sm text-white shrink-0">
              <span class="text-sky-300">${sA}</span> : <span class="text-rose-300">${sB}</span>
            </div>
            <div class="flex items-center gap-1.5 min-w-0 justify-end">
              <span class="shrink-0">${pips(sB, 'bg-rose-400 shadow-[0_0_6px_#fb7185]')}</span>
              <span class="font-extrabold text-rose-300 truncate">${oppTeam ? `${oppTeam.badge || ''} ${oppTeam.name}` : '상대 구단'}</span>
            </div>
          </div>
          ${games.length ? `
            <div class="grid grid-cols-${Math.min(3, Math.max(1, games.length))} gap-1.5 text-[10px]">
              ${games.map(g => `
                <div class="px-2 py-1 rounded-lg border ${g.win ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200' : 'bg-rose-950/40 border-rose-500/40 text-rose-200'}">
                  <div class="font-extrabold flex items-center justify-between">
                    <span>${g.gameNum}세트</span>
                    <span>${g.win ? '승리' : '패배'}</span>
                  </div>
                  <div class="text-[9px] text-slate-300 truncate mt-0.5">${g.mapIcon || ''} ${g.mapName || ''}</div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="text-[10px] text-center text-slate-400">1세트 · 2세트 · 3세트 각각 다른 전장에서 진행됩니다</div>
          `}
        </div>
      `;
    },

    openBo3SetResultModal(mode, res, cur, series, metaLine) {
      const isMS = mode === 'masters';
      const lastGame = series.games[series.games.length - 1];
      const nextGameNum = series.scoreA + series.scoreB + 1;
      const nextMap = this.getSeriesMap(mode, nextGameNum);
      let statusBanner = '';
      if (series.scoreA === 1 && series.scoreB === 0) {
        statusBanner = `🔥 <b>매치 포인트 달성!</b> 다음 ${nextGameNum}세트를 승리하면 최종 우승이 확정됩니다!`;
      } else if (series.scoreA === 0 && series.scoreB === 1) {
        statusBanner = `⚠️ <b>벼랑 끝 승부!</b> ${nextGameNum}세트를 반드시 잡아내야 최종 3세트로 이어집니다!`;
      } else {
        statusBanner = `⚔️ <b>세트 스코어 1 : 1 동점!</b> 운명의 최종 ${nextGameNum}세트에서 우승컵의 주인이 결정됩니다!`;
      }

      this.openModal(`
        <div class="p-4 border-b ${isMS ? 'border-amber-500/40 bg-gradient-to-r from-amber-950/60 to-slate-900' : 'border-purple-500/40 bg-gradient-to-r from-purple-950/60 to-slate-900'} flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold ${res.win ? 'text-emerald-400' : 'text-rose-400'}">
              ${res.win ? `🔥 ${lastGame.gameNum}세트 승리!` : `💔 ${lastGame.gameNum}세트 패배`} (시리즈 ${series.scoreA} : ${series.scoreB})
            </h3>
            <p class="text-[11px] text-slate-300 mt-0.5">${metaLine}</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold shrink-0">로비로</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-3 text-xs">
          ${this.renderSeriesBoxHtml(series, cur.opponent, isMS ? 'amber' : 'purple')}

          <div class="p-2.5 rounded-xl bg-amber-950/40 border border-amber-400/40 text-amber-200 text-center">
            ${statusBanner}
          </div>

          <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2 text-[11px]">
            <span class="text-slate-300">다음 <b>${nextGameNum}세트</b> 전장: <b class="text-sky-300">${nextMap.icon} ${nextMap.name}</b></span>
            <span class="text-slate-400">주전 컨디션 소폭 소모 (벤치 교체 가능)</span>
          </div>

          ${this.renderMatchStatsHtml(res)}

          <div class="grid grid-cols-3 gap-2 pt-1">
            <button onclick="window.App.closeModal()" class="btn py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs">로비 점검</button>
            <button onclick="window.App.closeModal(); window.App.startDraft()" class="btn col-span-2 py-2.5 rounded-xl bg-gradient-to-r ${isMS ? 'from-amber-500 to-rose-600' : 'from-purple-600 to-indigo-600'} text-white font-extrabold text-sm shadow-lg">
              ⚔️ ${nextGameNum}세트 바로 밴픽하기
            </button>
          </div>
        </div>
      `, `${mode}_bo3_set_${lastGame.gameNum}`);
    },

    // ==================== 정규 종료 -> 플레이오프(4강 단판 / 결승 Bo3) -> 국제 마스터즈(4강 단판 / 결승 Bo3) -> 스토브리그 ====================
    finishRegularSeason() {
      const st = this.state;
      if(st.phase!=='regular'||st.week<=9)return;
      const standings = this.getStandings();
      const myRank = standings.findIndex(t => t.id === 'player') + 1;
      const prizes = [12000, 9000, 7000, 5500, 4000, 3200, 2600, 2000, 1500, 1000];
      const prize = prizes[myRank - 1] || 1000;
      if (st.prizePaidSeason !== st.season) {
        st.money += prize;
        st.prizePaidSeason = st.season;
      }

      const top4 = standings.slice(0, 4).map(t => t.id);
      const inPO = top4.includes('player');
      st.playoff = {
        seeds: top4,
        semis: [
          { a: top4[0], b: top4[3], winner: null },
          { a: top4[1], b: top4[2], winner: null }
        ],
        final: null,
        stage: 'semi',
        champion: null,
        finished: false,
        regRank: myRank
      };

      if (inPO) {
        st.phase = 'playoff';
        this.save();
        this.renderAll();
        this.openModal(`
          <div class="p-4 border-b border-slate-700">
            <h3 class="text-base font-extrabold text-purple-300">🏆 정규 시즌 종료 · 플레이오프 진출!</h3>
            <p class="text-xs text-slate-400">정규 ${myRank}위 (${st.wins}승 ${st.losses}패) · 순위 상금 <b class="text-emerald-400">+${formatKRW(prize)}</b> 지급</p>
          </div>
          <div class="p-4 space-y-3 text-xs">
            <div class="p-3 rounded-xl bg-purple-950/40 border border-purple-500/40 space-y-1.5">
              <div class="font-extrabold text-amber-300">⚔️ 플레이오프 4강 대진표 (결승전 3판 2승제)</div>
              <div>• 4강 1경기: <b>${this.getTeamById(top4[0]).name}</b> (1위) vs <b>${this.getTeamById(top4[3]).name}</b> (4위)</div>
              <div>• 4강 2경기: <b>${this.getTeamById(top4[1]).name}</b> (2위) vs <b>${this.getTeamById(top4[2]).name}</b> (3위)</div>
            </div>
            <p class="text-slate-300">4강을 통과하면 <b>3판 2승제 플레이오프 결승전</b>에 진출하며, 우승 시 <b>리그 우승 트로피(+1억 5,000만원)</b>와 함께 <b>🌍 국제 마스터즈전</b>에 출전합니다!</p>
            <button onclick="window.App.closeModal()" class="btn w-full py-2.5 rounded-xl bg-purple-600 text-white font-extrabold text-sm">⚔️ 플레이오프 준비하기</button>
          </div>
        `, 'po_intro');
      } else {
        // 4위 밖 -> 플레이오프 자동 시뮬레이션 후 스토브리그 진입
        const simMatch = (aId, bId) => {
          const ta = this.getTeamById(aId), tb = this.getTeamById(bId);
          return this.simulateLeagueFixture(ta,tb,'playoff');
        };
        st.playoff.semis[0].winner = simMatch(top4[0], top4[3]);
        st.playoff.semis[1].winner = simMatch(top4[1], top4[2]);
        st.playoff.champion = simMatch(st.playoff.semis[0].winner, st.playoff.semis[1].winner);
        this.getTeamById(st.playoff.champion).roster.forEach(Traits.champion); H.champion(st,st.playoff.champion,'playoff');
        st.playoff.finished = true;
        this.recordSeasonHistory(myRank, '플레이오프 탈락');
        this.enterTransferWindow(`정규 ${myRank}위 (상금 +${formatKRW(prize)}) · 리그 우승: ${this.getTeamById(st.playoff.champion).name}`);
      }
    },

    handlePlayoffMatch(res, cur) {
      const st = this.state;
      const po = st.playoff;
      this.showScreen('lobby');
      const mvp = matchMvp(res.units);
      const metaLine = `${cur.label} · ${this.getMyTeamName()} vs ${cur.opponent.badge || ''} ${cur.opponent.name} · ${Math.floor((res.duration || 0) / 60)}분 ${(res.duration || 0) % 60}초${mvp ? ` · MVP: ${mvp.playerName} (${mvp.heroName})` : ''}`;

      if (cur.stage === 'semi') {
        cur.myMatch.winner = res.win ? 'player' : cur.opponent.id;
        // 반대편 4강 시뮬레이션
        const other = po.semis.find(m => m !== cur.myMatch);
        const ta = this.getTeamById(other.a), tb = this.getTeamById(other.b);
        other.winner = this.simulateLeagueFixture(ta,tb,cur.mode);

        if (res.win) {
          po.stage = 'final';
          po.final = this.createBo3Series('player', other.winner);
          this.save();
          this.renderAll();
          this.openModal(`
            <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
              <div>
                <h3 class="text-base font-extrabold text-emerald-400">🎉 플레이오프 4강 승리! 결승 진출!</h3>
                <p class="text-[11px] text-slate-400 mt-0.5">${metaLine}</p>
              </div>
              <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-extrabold shrink-0">결승 준비</button>
            </div>
            <div class="p-4 overflow-y-auto space-y-3 text-xs">
              <div class="p-3 rounded-xl bg-purple-950/40 border border-purple-500/40 space-y-1 text-center">
                <div class="font-extrabold text-amber-300">🏆 플레이오프 결승전 대진 확정 (3판 2승제)</div>
                <div class="text-sm font-extrabold text-white">⚡ ${this.getMyTeamName()} vs ${this.getTeamById(other.winner).badge || ''} ${this.getTeamById(other.winner).name}</div>
                <div class="text-[11px] text-slate-400">반대편 4강: ${ta.name} vs ${tb.name} → <b>${this.getTeamById(other.winner).name}</b> 승</div>
              </div>
              ${this.renderMatchStatsHtml(res)}
            </div>
          `, 'po_semi_win');
        } else {
          po.finished = true;
          this.recordSeasonHistory(po.regRank, '플레이오프 4강');
          this.enterTransferWindow(`플레이오프 4강에서 ${cur.opponent.name}에 패배했습니다. 스토브리그에서 전력을 보강하세요!`, res, metaLine);
        }
        return;
      }

      if (cur.stage === 'final') {
        const f = po.final;
        f.bo = 3;
        f.scoreA = f.scoreA || 0;
        f.scoreB = f.scoreB || 0;
        if (!Array.isArray(f.games)) f.games = [];
        const gameNum = f.scoreA + f.scoreB + 1;
        if (res.win) f.scoreA++;
        else f.scoreB++;
        f.games.push({
          gameNum,
          win: !!res.win,
          mapName: res.map ? res.map.name : '',
          mapIcon: res.map ? res.map.icon : '',
          duration: res.duration || 0,
          mvpName: mvp ? mvp.playerName : '',
          mvpHero: mvp ? mvp.heroName : ''
        });

        if (f.scoreA < 2 && f.scoreB < 2) {
          this.applyBo3SetFatigue(res.win);
          this.save();
          this.renderAll();
          this.openBo3SetResultModal('playoff', res, cur, f, metaLine);
          return;
        }

        const playerWonSeries = f.scoreA >= 2;
        const seriesScoreStr = `${f.scoreA}:${f.scoreB}`;
        f.winner = playerWonSeries ? 'player' : cur.opponent.id;
        po.champion = f.winner;
        this.getTeamById(f.winner).roster.forEach(Traits.champion); H.champion(st,f.winner,'playoff');
        po.finished = true;
        po.leagueSeriesScore = seriesScoreStr;

        if (playerWonSeries) {
          st.money += 15000;
          st.trophies.league = (st.trophies.league || 0) + 1;
          st.fanBase = clamp((st.fanBase || 100) + Traits.fans(st.roster.slice(0,5),35), 50, 500);
          this.startMastersTournament(res, metaLine, f);
        } else {
          st.money += 7000;
          this.recordSeasonHistory(po.regRank, `플레이오프 준우승 (${seriesScoreStr})`);
          this.enterTransferWindow(`플레이오프 결승에서 ${cur.opponent.name}에 시리즈 ${seriesScoreStr}로 패배 (준우승 · +7,000만원 지급).`, res, metaLine, f);
        }
      }
    },

    startMastersTournament(lastRes = null, lastMeta = '', lastSeries = null) {
      const st = this.state;
      const namePool = [...D.PRO_NAMES].sort(() => Math.random() - 0.5);
      const diff = this.getDiffConfig();
      const seasonScale = Math.round((st.season - 1) * diff.mastersScalePerSeason) + diff.aiStartBonus;
      const intlTeams = D.MASTERS_TEAMS.map(t => {
        const scaledBase = clamp(t.baseOvr + seasonScale, 76, 95);
        return {
          id: t.id, name: t.name, region: t.region, badge: t.badge, style: t.region, budget: 30000,
          roster: D.POSITIONS.map(pos => createPlayer(namePool, pos, scaledBase - 2, Math.min(98, scaledBase + 3), 20, 25, 2, getDefaultPreferRoleForPos(pos)))
        };
      });
      const shuffled = [...intlTeams].sort(() => Math.random() - 0.5);
      st.masters = {
        intlTeams,
        semis: [
          { a: 'player', b: shuffled[0].id, winner: null },
          { a: shuffled[1].id, b: shuffled[2].id, winner: null }
        ],
        final: null,
        stage: 'semi',
        champion: null,
        finished: false
      };
      st.phase = 'masters'; H.sync(st);
      this.save();
      this.renderAll();

      const poOpp = st.playoff && st.playoff.final ? this.getTeamById(st.playoff.final.b) : null;
      const scoreBadge = lastSeries ? ` (시리즈 ${lastSeries.scoreA}:${lastSeries.scoreB})` : '';

      this.openModal(`
        <div class="p-4 border-b border-amber-500/40 bg-gradient-to-r from-amber-950/60 to-purple-950/60">
          <h3 class="text-lg font-extrabold text-amber-300">🏆 리그 우승${scoreBadge}! 🌍 국제 마스터즈전 진출!</h3>
          <p class="text-xs text-emerald-300 mt-0.5">리그 우승 상금 +1억 5,000만원 지급 · 팬덤 +35</p>
        </div>
        <div class="p-4 overflow-y-auto space-y-3 text-xs">
          ${lastMeta ? `<div class="text-[11px] text-slate-300">${lastMeta}</div>` : ''}
          ${lastSeries ? this.renderSeriesBoxHtml(lastSeries, poOpp, 'purple') : ''}
          <p class="text-slate-200">국내 리그를 제패했습니다! 이제 세계 최강 해외 챔피언들과 <b>🌍 국제 마스터즈전</b> 우승컵(결승전 3판 2승제)을 놓고 격돌합니다.</p>
          <div class="p-3 rounded-xl bg-slate-900 border border-amber-500/40 space-y-1.5">
            <div class="font-extrabold text-amber-300">🌍 국제 마스터즈 4강 대진표 (결승전 3판 2승제)</div>
            <div>• 4강 1경기: <b class="text-sky-300">⚡ ${this.getMyTeamName()}</b> vs <b>${shuffled[0].badge} ${shuffled[0].name}</b> (${shuffled[0].region})</div>
            <div>• 4강 2경기: <b>${shuffled[1].badge} ${shuffled[1].name}</b> (${shuffled[1].region}) vs <b>${shuffled[2].badge} ${shuffled[2].name}</b> (${shuffled[2].region})</div>
          </div>
          ${lastRes ? this.renderMatchStatsHtml(lastRes) : ''}
          <button onclick="window.App.closeModal()" class="btn w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 text-white font-extrabold text-sm">🌍 국제 마스터즈전 출전!</button>
        </div>
      `, 'masters_intro');
    },

    handleMastersMatch(res, cur) {
      const st = this.state;
      const ms = st.masters;
      const regRank = st.playoff ? st.playoff.regRank : 1;
      const poScorePart = st.playoff && st.playoff.leagueSeriesScore ? ` (${st.playoff.leagueSeriesScore})` : '';
      this.showScreen('lobby');
      const mvp = matchMvp(res.units);
      const metaLine = `${cur.label} · ${this.getMyTeamName()} vs ${cur.opponent.badge || ''} ${cur.opponent.name} (${cur.opponent.region || 'INTL'}) · ${Math.floor((res.duration || 0) / 60)}분 ${(res.duration || 0) % 60}초${mvp ? ` · MVP: ${mvp.playerName} (${mvp.heroName})` : ''}`;

      if (cur.stage === 'semi') {
        cur.myMatch.winner = res.win ? 'player' : cur.opponent.id;
        const other = ms.semis.find(m => m !== cur.myMatch);
        const ta = this.getTeamById(other.a), tb = this.getTeamById(other.b);
        other.winner = this.simulateLeagueFixture(ta,tb,cur.mode);

        if (res.win) {
          ms.stage = 'final';
          ms.final = this.createBo3Series('player', other.winner);
          this.save();
          this.renderAll();
          this.openModal(`
            <div class="p-4 border-b border-amber-500/40 flex items-center justify-between gap-2">
              <div>
                <h3 class="text-base font-extrabold text-amber-300">🌍 국제 마스터즈 4강 승리! 결승 진출!</h3>
                <p class="text-[11px] text-slate-400 mt-0.5">${metaLine}</p>
              </div>
              <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-extrabold shrink-0">결승 준비</button>
            </div>
            <div class="p-4 overflow-y-auto space-y-3 text-xs">
              <div class="p-3 rounded-xl bg-amber-950/40 border border-amber-400/50 space-y-1 text-center">
                <div class="font-extrabold text-amber-300">🌍 국제 마스터즈 결승전 대진 확정 (3판 2승제)</div>
                <div class="text-sm font-extrabold text-white">⚡ ${this.getMyTeamName()} vs ${this.getTeamById(other.winner).badge} ${this.getTeamById(other.winner).name}</div>
                <div class="text-[11px] text-slate-400">반대편 4강: ${ta.badge} ${ta.name} vs ${tb.badge} ${tb.name} → <b>${this.getTeamById(other.winner).name}</b> 승</div>
              </div>
              ${this.renderMatchStatsHtml(res)}
            </div>
          `, 'ms_semi_win');
        } else {
          ms.finished = true;
          st.money += 8000;
          this.recordSeasonHistory(regRank, `🏆 리그 우승${poScorePart} · 🌍 마스터즈 4강`);
          this.enterTransferWindow(`국제 마스터즈 4강에서 ${cur.opponent.badge} ${cur.opponent.name}에 패배 (상금 +8,000만원 지급).`, res, metaLine);
        }
        return;
      }

      if (cur.stage === 'final') {
        const f = ms.final;
        f.bo = 3;
        f.scoreA = f.scoreA || 0;
        f.scoreB = f.scoreB || 0;
        if (!Array.isArray(f.games)) f.games = [];
        const gameNum = f.scoreA + f.scoreB + 1;
        if (res.win) f.scoreA++;
        else f.scoreB++;
        f.games.push({
          gameNum,
          win: !!res.win,
          mapName: res.map ? res.map.name : '',
          mapIcon: res.map ? res.map.icon : '',
          duration: res.duration || 0,
          mvpName: mvp ? mvp.playerName : '',
          mvpHero: mvp ? mvp.heroName : ''
        });

        if (f.scoreA < 2 && f.scoreB < 2) {
          this.applyBo3SetFatigue(res.win);
          this.save();
          this.renderAll();
          this.openBo3SetResultModal('masters', res, cur, f, metaLine);
          return;
        }

        const playerWonSeries = f.scoreA >= 2;
        const seriesScoreStr = `${f.scoreA}:${f.scoreB}`;
        f.winner = playerWonSeries ? 'player' : cur.opponent.id;
        ms.champion = f.winner;
        this.getTeamById(f.winner).roster.forEach(Traits.champion); H.champion(st,f.winner,'masters');
        ms.finished = true;

        if (playerWonSeries) {
          st.money += 30000;
          st.trophies.masters = (st.trophies.masters || 0) + 1;
          st.fanBase = clamp((st.fanBase || 100) + Traits.fans(st.roster.slice(0,5),60), 50, 500);
          this.recordSeasonHistory(regRank, `🏆 리그 우승${poScorePart} · 🌍 마스터즈 우승! (${seriesScoreStr})`);
          this.enterTransferWindow(`🎉 세계 제패! ${cur.opponent.badge} ${cur.opponent.name}을(를) 시리즈 ${seriesScoreStr}로 꺾고 🌍 국제 마스터즈 우승! (+3억원 & 트로피 획득)`, res, metaLine, f);
        } else {
          st.money += 15000;
          this.recordSeasonHistory(regRank, `🏆 리그 우승${poScorePart} · 🌍 마스터즈 준우승 (${seriesScoreStr})`);
          this.enterTransferWindow(`🌍 국제 마스터즈 결승에서 ${cur.opponent.badge} ${cur.opponent.name}에 시리즈 ${seriesScoreStr}로 패배 (준우승 · +1억 5,000만원 지급).`, res, metaLine, f);
        }
      }
    },

    recordSeasonHistory(rank, result) {
      const st = this.state;
      if (!st.trophies) st.trophies = { league: 0, masters: 0, history: [] };
      if(st.trophies.history.some(x=>x.season===st.season))return;
      H.finish(st,rank);
      const awards = this.computeSeasonAwards();
      st.trophies.history.push({ season: st.season, rank, record: `${st.wins}승 ${st.losses}패`, result, awards });
    },

    enterTransferWindow(summaryMsg, lastRes = null, lastMeta = '', lastSeries = null) {
      const st = this.state;
      if(st.phase==='transfer')return;
      st.phase = 'transfer';
      // 스토브리그 진입 시 FA 풀 리프레시
      const used = new Set([
        ...st.roster.map(p => p.name),
        ...st.aiTeams.flatMap(t => t.roster.map(p => p.name))
      ]);
      const namePool = D.PRO_NAMES.filter(n => !used.has(n)).sort(() => Math.random() - 0.5);
      const scoutLv = st.facilities.scout || 1;
      if(!st.league){
      st.faPool = Array.from({ length: 10 }, (_, i) => {
        const fp = createPlayer(namePool, D.POSITIONS[i % 5], 64, 80, 18, 26, 1);
        if ((scoutLv >= 2 || C.scout(st)>0) && Math.random() < (scoutLv - 1) * 0.06+C.scout(st)/100) {
          const boost = rand(4, 9);
          fp.maxMech = clamp(fp.maxMech + boost, fp.mech, 99);
          fp.maxMacro = clamp(fp.maxMacro + boost, fp.macro, 99);
          fp.maxTeam = clamp(fp.maxTeam + boost, fp.team, 99);
          fp.pot = Math.round((fp.maxMech + fp.maxMacro + fp.maxTeam) / 3);
          fp.salary = calcMarketSalary(fp.ovr, fp.pot, fp);
        }
        return fp;
      });
      }
      this.generateIncomingTradeOffer(true);
      this.auction = null;
      this.renewal = null;
      H.sync(st);
      this.save();
      this.renderAll();

      const seriesOpp = lastSeries && lastSeries.b ? this.getTeamById(lastSeries.b) : null;

      this.openModal(`
        <div class="p-4 border-b border-emerald-500/40 bg-emerald-950/30">
          <h3 class="text-base font-extrabold text-emerald-300">💼 시즌 ${st.season} 스토브리그 (이적 기간) 오픈!</h3>
        </div>
        <div class="p-4 overflow-y-auto space-y-3 text-xs">
          <div class="p-3 rounded-xl bg-slate-900 border border-amber-500/40 text-amber-200 font-bold">${summaryMsg}</div>
          ${lastSeries ? this.renderSeriesBoxHtml(lastSeries, seriesOpp, 'amber') : ''}
          ${(() => {
            const aw = this.computeSeasonAwards();
            return `
              <div class="p-3 rounded-xl bg-indigo-950/40 border border-indigo-400/40 space-y-1">
                <div class="font-extrabold text-amber-300">🏅 시즌 ${st.season} 어워드</div>
                <div class="text-slate-200">👑 <b>시즌 MVP:</b> <span class="text-amber-300">${aw.mvp}</span></div>
                <div class="text-slate-200">⚔️ <b>최다 킬:</b> <span class="text-rose-300">${aw.killer}</span></div>${this.awardBox(st.book.years.at(-1))}
                <div class="text-slate-200">🌟 <b>최고 승률 영웅:</b> <span class="text-cyan-300">${aw.bestHero}</span></div>
              </div>
            `;
          })()}
          ${lastMeta ? `<div class="text-[11px] text-slate-400">${lastMeta}</div>` : ''}
          ${lastRes ? this.renderMatchStatsHtml(lastRes) : ''}
          <p class="text-slate-300">지금부터 <b>FA 영입</b>과 <b>S급 비밀 입찰 경매</b>가 열립니다. 만료 선수 재계약까지 마치면 다음 시즌을 개막할 수 있습니다.</p>
          <div class="grid grid-cols-2 gap-2">
            <button onclick="window.App.closeModal(); window.App.openRenewalModal()" class="btn py-2.5 rounded-xl bg-amber-500 text-slate-950 font-extrabold">✍️ 만료 선수 재계약</button><button class="btn py-2.5 rounded-xl bg-sky-700 text-white font-bold" onclick="Flow762.bulk()">일괄 재계약</button>
            <button onclick="window.App.closeModal(); window.App.openTransfer('auction')" class="btn py-2.5 rounded-xl bg-rose-600 text-white font-extrabold">🔥 S급 경매장 이동</button>
          </div>
        </div>
      `, 'tw_open');
    },

    // ==================== 스토브리그 만료 선수 재계약 ====================
    renewalAsk(st,p,diff){
      const markup=p.ovr>=77?diff.renewalStarMarkup:1;
      const ask=calcMarketSalary(p.ovr,p.pot,p)*Traits.renewal(p)*C.negotiate(st)*markup*(.96+TraitsRandom(p.id,st.season)*.18);
      return Math.max(120,Math.round(ask/5)*5);
    },
    syncRenewalState() {
      const st = this.state;
      if (!st || st.phase !== 'transfer') return;
      const allMyPlayers = [...st.roster, ...(st.academyRoster || [])];
      const rosterIds = new Set(allMyPlayers.map(p => p.id));

      if (!this.renewal || this.renewal.season !== st.season) {
        if (st.renewalState && st.renewalState.season === st.season) {
          this.renewal = st.renewalState;
        } else {
          const diff = this.getDiffConfig();
          const expiring = allMyPlayers.filter(p => p.contract <= 1||p.retireYear===st.season).map(p => {

          const baseReq=this.renewalAsk(st,p,diff);
            return {
              playerId: p.id, oldSalary: p.salary, baseReq, years: 1, cutTries: 0,
              status: 'pending', dealType: null, finalSalary: null
            };
          });
          this.renewal = { season: st.season, items: expiring };
        }
      }

      // 트레이드/판매로 로스터에서 떠난 선수는 재계약 대기 목록에서 자동 제거
      this.renewal.items = this.renewal.items.filter(i => rosterIds.has(i.playerId));

      // 이적 등으로 새로 합류한 계약 1시즌 이하 선수가 있다면 목록에 보충
      const trackedIds = new Set(this.renewal.items.map(i => i.playerId));
      allMyPlayers.forEach(p => {
        if (p.contract <= 1 && !trackedIds.has(p.id)) {
          const diff = this.getDiffConfig();

          const baseReq=this.renewalAsk(st,p,diff);
          this.renewal.items.push({
            playerId: p.id, oldSalary: p.salary, baseReq, years: 1, cutTries: 0,
            status: 'pending', dealType: null, finalSalary: null
          });
        }
      });

      // Honor signed deals. At the next expiry, replace retiring veterans in place.
      for (const item of this.renewal.items) {
        const p = allMyPlayers.find(x => x.id === item.playerId);
        if (p && (st.league?p.retireYear===st.season:p.age >= 35) && item.status === 'pending') item.status = 'retiring';
      }
      st.renewalState = this.renewal;
      const allDone = this.renewal.items.every(i => i.status !== 'pending');
      if (!allDone && st.renewalDoneSeason === st.season) st.renewalDoneSeason = 0;
      if (allDone && st.renewalDoneSeason !== st.season) {
        st.renewalDoneSeason = st.season;
      }
    },

    openRenewalModal() {
      this.syncRenewalState();
      this.save();
      this.renderLobby();
      this.renderRenewalModal();
    },

    calcRenewalPrice(item, mult) {
      const yearDisc = item.years >= 2 ? 0.92 : 1.0;
      return Math.max(80, Math.round((item.baseReq * yearDisc * mult) / 5) * 5);
    },

    renderRenewalModal() {
      this.syncRenewalState();
      const rn = this.renewal;
      if (!rn) return;
      const allDone = rn.items.every(i => i.status !== 'pending');
      if (allDone) {
        this.state.renewalDoneSeason = this.state.season;
        this.save();
        this.renderLobby();
      }

      this.openModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-amber-300">✍️ 시즌 ${this.state.season} 만료 선수 재계약</h3><div class="actions762"><button onclick="Flow762.bulk()">일괄 재계약</button></div>
            <p class="text-xs text-slate-400">보유 자금 <b class="text-emerald-300">${formatKRW(this.state.money)}</b> · 협상 완료 후 다음 시즌 개막 가능</p>
          </div>
          <button onclick="window.App.closeModal()" class="btn px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-2.5">
          ${rn.items.length === 0 ? '<div class="text-xs text-emerald-300 py-4 text-center font-bold">이번 시즌 계약 만료 선수가 없습니다! 바로 다음 시즌을 개막할 수 있습니다.</div>' : rn.items.map(item => {
            const p = this.state.roster.find(x => x.id === item.playerId) || (this.state.academyRoster || []).find(x => x.id === item.playerId);
            if (!p) return '';
            const pg = potGrade(p.pot);
            if (item.status === 'retiring') return `<div class="p-3 rounded-xl bg-slate-900 text-amber-300">${p.name} · ${p.age}세 · 계약 만료로 은퇴 예정 (동일 포지션 신인 합류)</div>`;
            const displaySalary = item.status === 'signed' ? item.finalSalary : this.calcRenewalPrice(item, 1.0);
            const diff = displaySalary - item.oldSalary;
            const pHigh = this.calcRenewalPrice(item, 1.10);
            const pAcc  = this.calcRenewalPrice(item, 1.00);
            const pCut  = this.calcRenewalPrice(item, 0.85);
            return `
              <div class="p-3 rounded-xl bg-slate-900/85 border ${item.status === 'signed' ? 'border-emerald-500/60' : (item.status === 'released' ? 'border-rose-500/50 opacity-60' : 'border-slate-700')} space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-extrabold shrink-0">${p.pos}</span>
                    <div class="min-w-0"><span class="font-extrabold text-sm sm:text-base text-white whitespace-nowrap">${p.name}</span><div data-traits class="flex flex-wrap gap-1 mt-1">${Traits.badges(p)}</div></div>
                  </div>
                  <button onclick="window.App.openPlayerDetail('${p.id}')" class="btn px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold shrink-0">📋 상세</button>
                </div>
                <div class="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                  <span>${p.age}세 · OVR <b class="text-amber-300">${p.ovr}</b> (포텐 ${pg.g})</span>
                  ${item.status === 'signed' ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">✅ ${item.dealType}</span>` : ''}
                  ${item.status === 'released' ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-rose-700 text-white font-bold">방출됨</span>' : ''}
                </div>
                <div class="text-xs text-slate-300">
                  ${item.status === 'signed' ? '확정 계약 단가' : '요구 계약 단가'}: ${formatKRW(item.oldSalary)} → <b class="${diff <= 0 ? 'text-emerald-400' : 'text-amber-300'}">${formatKRW(displaySalary)} (${diff >= 0 ? '+' : ''}${formatKRW(diff)})</b>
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
        <div class="p-3 border-t border-slate-700 flex items-center justify-between gap-2 bg-slate-900/90">
          <span class="text-xs text-slate-400">${allDone ? '재계약 완료! 바로 다음 시즌을 개막할 수 있습니다.' : '만료 선수 협상을 모두 완료하세요.'}</span>
          ${allDone
            ? `<button onclick="window.App.startNextSeason()" class="btn px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white text-xs font-extrabold">🚀 시즌 ${this.state.season + 1} 바로 개막</button>`
            : `<button onclick="window.App.closeModal()" class="btn px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-extrabold">확인</button>`}
        </div>
      `, 'renewal:' + this.state.season);
    },

    setRenewalYears(playerId, years) {
      const item = this.renewal.items.find(i => i.playerId === playerId);
      if (item && item.status === 'pending') { item.years = years; this.renderRenewalModal(); }
    },

    negotiateRenewal(playerId, action) {
      const item = this.renewal.items.find(i => i.playerId === playerId);
      const p = this.state.roster.find(x => x.id === playerId) || (this.state.academyRoster || []).find(x => x.id === playerId);
      if (!item || !p || item.status !== 'pending') return;

      if (action === 'release') {
        item.status = 'released';
        this.save();
        this.renderRenewalModal();
        return;
      }
      if (action === 'high') {
        item.finalSalary = this.calcRenewalPrice(item, 1.10);
        item.status = 'signed'; item.dealType = '💎 우대 타결 (+10%)';
        p.salary = item.finalSalary; p.contract = item.years; p.cond = Math.min(100, p.cond + 8);
        this.toast(`💎 ${p.name} ${formatKRW(item.finalSalary)} 재계약 완료!`);
      } else if (action === 'accept') {
        item.finalSalary = this.calcRenewalPrice(item, 1.00);
        item.status = 'signed'; item.dealType = '🤝 요구액 수용';
        p.salary = item.finalSalary; p.contract = item.years;
        this.toast(`🤝 ${p.name} ${formatKRW(item.finalSalary)} 재계약 완료!`);
      } else if (action === 'cut') {
        item.cutTries++;
        if (Math.random() < 0.62) {
          item.finalSalary = this.calcRenewalPrice(item, 0.85);
          item.status = 'signed'; item.dealType = '✂️ 삭감 타결 (-15%)';
          p.salary = item.finalSalary; p.contract = item.years;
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
      if(st.phase!=='transfer')return;
      this.syncRenewalState();
      if (st.renewalDoneSeason !== st.season) {
        this.toast('✍️ 먼저 만료 선수 재계약(또는 방출)을 완료해 주세요.');
        this.openRenewalModal();
        return;
      }
      Dev762.close(st);H.retireStart(st);
      const medLv = st.facilities.medical || 1;
      const releasedIds = new Set((this.renewal ? this.renewal.items : []).filter(i => i.status === 'released').map(i => i.playerId));
      if(st.league)League.release(st,releasedIds);
      st.roster = st.roster.filter(p => !releasedIds.has(p.id));
      st.academyRoster = (st.academyRoster || []).filter(p => !releasedIds.has(p.id));
      [...st.roster, ...st.academyRoster].forEach(p => {
        Traits.season(p,'player',st.season);
        const wasRenewed = this.renewal && this.renewal.items.some(i => i.playerId === p.id && i.status === 'signed');
        if (!wasRenewed && p.joinedYear!==st.season) p.contract = Math.max(1, p.contract - 1);
        p.age++;
        p.cond = 94;
        // 26세 이상 베테랑 에이징 커브 (메디컬센터 레벨이 높을수록 방어)
        if (p.age >= 26) {
          const declineChance = Math.max(0.05, 0.55 - (medLv - 1) * 0.06);
          if (Math.random() < declineChance*Traits.aging(p)) {
            const k = pick(['mech', 'macro', 'team']);
            p[k] = Math.max(Math.min(p[k],45), p[k] - 1);
            p.ovr = Math.round((p.mech + p.macro + p.team) / 3);
          }
        }
      });
      st.academyRecord = { wins: 0, losses: 0, lastLog: '' };
      const usedNames = new Set([
        ...st.roster.map(p => p.name),
        ...st.aiTeams.flatMap(t => t.roster.map(p => p.name))
      ]);
      const namePool = D.PRO_NAMES.filter(n => !usedNames.has(n)).sort(() => Math.random() - 0.5);
      const retiring = new Set(this.renewal.items.filter(i => i.status === 'retiring').map(i => i.playerId));
      const replaceVeteran = p => {
        if (!retiring.has(p.id)) return p;
        H.retire(st,p,'player');
        st.retiredCount = (st.retiredCount || 0) + 1;
        if(st.league)return League.youth(p.pos,st.tier); return createPlayer(namePool, p.pos, 68, 74, 18, 20, 2, getDefaultPreferRoleForPos(p.pos));
      };
      st.roster = st.roster.map(replaceVeteran);
      st.academyRoster = st.academyRoster.map(replaceVeteran);
      while (st.roster.length < 5) {
        st.roster.push(st.league?League.youth(D.POSITIONS[st.roster.length%5],st.tier):createPlayer(namePool, D.POSITIONS[st.roster.length % 5], 60, 66, 18, 19, 2));
      }

      // AI 구단 비시즌 성장 · 세대교체 · FA 전력 보강
      const diff = this.getDiffConfig();
      if(st.league) League.turnover(st); else {
      st.aiTeams.forEach(t => {
        t.wins = 0;
        t.losses = 0;
        // Existing cash stays intact. Reduce the annual grant as reserves fill.
        const grant = t.budget >= 15000 ? 4500 : 2800;
        t.budget += Math.min(grant, Math.max(0, 30000 - t.budget));
        t.roster.forEach(p => {
          Traits.season(p,t.id,st.season);
          p.age++;
          if (p.age <= 23 && p.ovr < p.pot) {
            const gain = Math.round(rand(...diff.aiSeasonGrow)*C.growth(t,p,false,false));
            p.mech = Math.min(p.maxMech, p.mech + gain);
            p.macro = Math.min(p.maxMacro, p.macro + gain);
            p.team = Math.min(p.maxTeam, p.team + gain);
            p.ovr = Math.round((p.mech + p.macro + p.team) / 3);
            p.salary = calcMarketSalary(p.ovr, p.pot, p);
          } else if (p.age <= 26 && p.ovr < p.pot && Math.random() < diff.aiVetGrowChance*C.growth(t,p,false,false)) {
            const gain = rand(1, 2);
            p.mech = Math.min(p.maxMech, p.mech + gain);
            p.macro = Math.min(p.maxMacro, p.macro + gain);
            p.team = Math.min(p.maxTeam, p.team + gain);
            p.ovr = Math.round((p.mech + p.macro + p.team) / 3);
            p.salary = calcMarketSalary(p.ovr, p.pot, p);
          } else if (p.age >= 28 && Math.random() < 0.35*Traits.aging(p)) {
            p.mech = Math.max(58, p.mech - 1);
            p.ovr = Math.round((p.mech + p.macro + p.team) / 3);
          }
        });
        t.roster = t.roster.map(p => {
          if (League.decide(p)) {
            H.retire(st,p,t.id);
            const tier = t.budget >= 16000 ? 'big' : (t.budget >= 11000 ? 'mid' : 'small');
            return createProspectForTeam(namePool, p.pos, tier);
          }
          return p;
        });
        const needs = getAiTeamNeeds(t);
        const targetPos = needs.weakPos;
        const weakPlayer = needs.bestByPos[targetPos];
        const faIdx = (st.faPool || []).findIndex(fp => fp.pos === targetPos && (!needs.wantMostRole || getPlayerMostProfile(fp).primaryRole === needs.wantMostRole) && fp.ovr >= (weakPlayer ? weakPlayer.ovr + 1 : 68) && t.budget >= calcFaFee(fp));
        if (faIdx >= 0) {
          const signedFa = st.faPool.splice(faIdx, 1)[0];
          t.budget -= calcFaFee(signedFa);
          t.roster.push(signedFa);
        } else if (t.budget >= 3500 && Math.random() < diff.recruit) {
          const minRecruit = Math.min(86, (weakPlayer ? weakPlayer.ovr : 68) + rand(1, 3));
          const recruit = createPlayer(namePool, targetPos, minRecruit, Math.min(90, minRecruit + 3), 19, 24, 2, needs.wantMostRole);
          t.budget -= 2500;
          t.roster.push(recruit);
        }
        // Preserve the balanced starting five, then keep the two best reserves.
        const starters = this.getAiStarters(t);
        const ids = new Set(starters.map(p => p.id));
        const reserves = t.roster.filter(p => !ids.has(p.id)).sort((a,b) => b.ovr-a.ovr || b.pot-a.pot);
        t.roster = [...starters, ...reserves.slice(0, 2)];
        for (const p of reserves.slice(2)) {
          if(st.faPool.some(x=>x.id===p.id))continue;
          p.scouted = false;
          st.faPool.push(p);
        }
      });
      }

      st.winStreak = 0;
      C.closeYear(st,diff.level);
      st.lastDistribution=C.dividend(st.openingCash,st.money,st.league);
      st.money-=st.lastDistribution; H.seal(st);
      st.season++;
      st.week = 1;
      if(!st.league)League.expand(st,1,false);
      st.phase = 'regular'; C.nextYear(st,diff.level);
      st.playoff = null;
      st.masters = null;
      st.wins = 0; H.market(st);
      st.losses = 0;
      st.seasonPlayerStats = {};
      st.seasonHeroStats = {};
      League.reset(st);
      st.sponsorOffers = this.generateSeasonSponsors();
      st.activeSponsor = { ...st.sponsorOffers[0], season: st.season };
      st.sponsorId = st.activeSponsor.id;
      this.renewal = null;
      st.renewalState = null;
      this.auction = null; delete st.pendingAuction;
      let patchNote = null;
      if (st.season >= 3 && st.season % 2 === 1) {
        patchNote = this.runSeasonPatch();
      }
      this.save();
      this.closeModal();
      this.renderAll();
      if(st.book.farewell.length)return this.farewell();
      if (patchNote) {
        this._pendingSeasonSponsorModal = true;
        this.openPatchNotes(patchNote.season);
        this.toast(`📰 시즌 ${st.season} 패치노트 발표! 확인 후 새 스폰서 계약을 진행합니다.`);
      } else {
        this.openSponsorSelectionModal(true);
        this.toast(`🚀 시즌 ${st.season} 개막! 새 스폰서 계약을 선택해 주세요.`);
      }
    }
  };

  const action=(label,call,disabled=false)=>`<button ${disabled?'disabled':''} class="btn px-3 py-2 rounded-lg font-bold ${disabled?'bg-slate-800 text-slate-500':'bg-sky-700 text-white'}" onclick="App.${call}">${label}</button>`;
  const pct=n=>+(100*n).toFixed(2)+'%';
  const card='p-3 bg-slate-900/90 rounded-xl border border-slate-700 space-y-1.5';
  Object.assign(App,{
    office(title,html,key){
      this.openModal(`<div class="p-4 border-b border-slate-700 flex items-center justify-between gap-2">
        <div><h3 class="text-base text-sky-300 font-extrabold">${title}</h3>
        <p class="text-xs text-slate-300">시즌 ${this.state.season} · 잔액 ${formatKRW(this.state.money)}</p></div>
        <button class="btn text-xs bg-slate-800 px-3 py-2 rounded-lg" onclick="App.closeModal()">✕ 닫기</button></div>
        <div id="office" class="overflow-y-auto p-3 space-y-3 text-xs leading-relaxed text-slate-300">${html}</div>`,key);
    },
    effectPanel(p){
      const s=this.state,j=s.academyRoster.includes(p),id=p.training.heroId||p.most[0];
      return `<section class="${card} text-xs"><b class="text-emerald-300">시설 · 코치 · 선수 특성 합산</b>
        <div>성장 ${pct(C.growth(s,p,j))} · ${D.HERO_MAP[id]?.name||'주력'} 훈련 숙련도 ${pct(C.mastery(s,p,id,true))}</div>
        <div>피로 소모 ${pct(C.loss(s,p,1))} · 주간 추가 회복 +${C.recover(s,j?s.academyRoster:s.roster)} · 재계약 요구 ${pct(Traits.renewal(p)*C.negotiate(s))}</div>
        <p class="text-slate-400">기본값 100% · 숙련도 구간 배율 적용 전</p></section>`;
    },
    openFinance(){
      const s=this.state,f=s.lastFinance;
      const table=(v,label)=>`<section class="${card}"><b class="text-amber-300">${label}</b>
        ${Object.entries({auto:'위임 지출',sponsorFixed:'스폰서',league:'리그 지원금',support:'운영·강등 지원',tickets:'관중 입장료',broadcast:'방송 중계권',merch:'굿즈·캠퍼스',winBonus:'승리·계약 보너스',starBonus:'스타',streakBonus:'연승',mvpBonus:'MVP',totalIncome:'수입 합계',totalSalary:'선수 급여',luxuryTax:'사치세',upkeep:'시설 유지비',coachPay:'코치 급여',net:'주간 순수익'}).map(([k,n])=>{
          const m=(v[k]||0)*(['auto','totalSalary','luxuryTax','upkeep','coachPay'].includes(k)?-1:1);
          return `<div class="flex justify-between"><span>${n}</span><b class="${m<0?'text-rose-300':'text-emerald-300'}">${formatKRW(m)}</b></div>`;
        }).join('')}</section>`;
      this.office('주간 재정',`<div class="grid gap-2 sm:grid-cols-2">${table(this.calcWeeklyIncomeBreakdown(),'정규리그 패배 시 예상')}${f?table(f,'시즌 '+f.season+' · '+f.week+'주 확정'):''}</div>
        <div class="${card}"><b>시즌 흑자 배분</b><p>주간 초과 자금 운영비는 없습니다. 정산 시 개막 잔액과 15억 원을 모두 넘는 신규 흑자에만 누진 배분율이 적용됩니다. 투자 후 잔액을 기준으로 계산합니다.</p><p>${s.league?'15억 초과 구간은 흑자가 늘어나는 만큼 단계별로 계산합니다. 예상 배분 후 잔액 '+formatKRW(s.money-C.dividend(s.openingCash,s.money,true))+' · 적용률 '+pct(C.dividend(s.openingCash,s.money,true)/Math.max(1,s.money-Math.max(150000,s.openingCash))):'기존 9주제 배분율 '+pct(1-1/(1+Math.max(0,s.money-150000)/85000)**2)}</p>
        <p>개막 ${formatKRW(s.openingCash)} · 현재 예상 배분 ${formatKRW(C.dividend(s.openingCash,s.money,s.league))} · 직전 배분 ${formatKRW(s.lastDistribution||0)}</p></div>`,'finance');
    },
    openStaff(){
      const s=this.state;
      const profile=(c,own)=>{
        const effect=['1군 성장 +','숙련도 +','분석 +','발굴 +','피로 −','2군 성장 +'][c.role];
        return `<div class="${card}"><div class="flex justify-between gap-2"><b class="text-white">${c.name} · ${c.age}세</b>
          <b class="text-amber-300">${C.tier(c.ovr)} ${c.ovr} → ${c.pot}</b></div>
          <p class="text-sky-300">${C.roles[c.role]} · ${effect}${pct(C.roleEffect(c))}${[2,3].includes(c.role)?'p':''}</p>
          <p>연봉 ${formatKRW(c.annual)} · 주 평균 ${formatKRW(c.annual/(s.league?18:9))}</p>
          ${c.perks.map(i=>`<div class="${[12,13,14].includes(i)?'text-rose-300':'text-emerald-300'}">${C.traits[i]} · ${C.descriptions[i]}</div>`).join('')}
          <details><summary class="cursor-pointer py-1">경력 ${c.career}년 · XP ${c.xp}/60 · 능력 상세</summary>${this.coachHistory(c)}
          ${C.skills.map((n,i)=>n+' '+c.ability[i]).join(' · ')} · 지도 ${c.weeks}주</details>
          ${own?`<p>시즌 ${c.until} 말까지 ${c.age>=64?'· 시즌 말 은퇴':c.nextAnnual?'· 갱신 완료 '+formatKRW(c.nextAnnual):''}</p>
          <div class="flex flex-wrap gap-2">${c.until===s.season&&!c.nextAnnual&&c.age<64?action('2년 연장 · 연 '+formatKRW(C.renewPrice(c)),`staffAction('renew','${c.id}')`):''}
          ${action('해고 '+formatKRW(C.releasePrice(c)),`staffAction('fire','${c.id}')`)}</div>`:
          action('영입비 '+formatKRW(c.annual/9),`staffAction('hire','${c.id}')`,s.staff.some(x=>x.role===c.role)||s.money<c.annual/9)}
        </div>`;
      };
      this.office('코칭 스태프',`<div class="actions762"><button onclick="Flow762.bulk()">일괄 재계약</button><button onclick="Flow762.report()">시즌 누적 훈련</button></div><p>직책당 1명 · 정규 ${s.league?18:9}주 분할 지급 · 현재 주급 ${formatKRW(C.pay(s)/(s.league?2:1))}. 영입비는 계약 단가 1회분이며 이번 시즌과 다음 시즌을 계약합니다. 만료 시즌에 갱신할 수 있습니다. 65세 은퇴.</p>
        <h4 class="text-emerald-300 font-bold">소속 ${s.staff.length}/6</h4>
        <div class="grid sm:grid-cols-2 gap-2">${s.staff.map(c=>profile(c,true)).join('')||'고용한 코치가 없습니다.'}</div>
        <h4 class="text-amber-300 font-bold">영입 시장 · 매 시즌 갱신</h4>
        <div class="grid sm:grid-cols-2 gap-2">${s.market.map(c=>profile(c,false)).join('')}</div>
        <details><summary>최근 이력</summary>${s.staffHistory.map(c=>`<p>${c.name} · ${C.roles[c.role]} · ${c.weeks}주 · ${c.reason}</p>`).join('')}</details>`,'staff');
    },
    staffAction(kind,id){
      const s=this.state,c=s.staff.find(x=>x.id===id);
      if(kind==='fire'&&c&&!confirm(c.name+' 코치를 해고할까요? 위약금 '+formatKRW(C.releasePrice(c))))return;
      const before=C.negotiate(s);
      const ok=kind==='hire'?C.hire(s,s.market,id,s.season):kind==='renew'?C.renew(s,c,s.season):kind==='fire'&&C.fire(s,c);
      if(!ok)return this.toast('계약 조건과 자금을 확인하세요.');
      if(s.phase==='transfer'&&before!==C.negotiate(s)){
        const players=[...s.roster,...s.academyRoster];
        for(const item of this.renewal?.items||[]){
          const p=players.find(x=>x.id===item.playerId);
          if(!p||item.status!=='pending')continue;
          item.baseReq=this.renewalAsk(s,p,this.getDiffConfig());
        }
      }
      this.save();this.renderAll();this.openStaff();
    },
    openSearch(){
      const s=this.state,x=s.scouting,w=C.week(s),q=C.probability(s);
      this.office('스카우트 보고서',`<section class="${card}"><b class="text-emerald-300">발굴 ${q.find}% · 성공 시 숨은 보석 ${q.gem}%</b>
        <p>정규 주 1회 · 이번 경기 종료 후 결과 도착 · 잠재력 범위 폭 최대 ${C.error(s)*2}</p>
        <div class="flex gap-2 flex-wrap">${Object.entries(C.regions).map(([k,[name,fee]])=>action(name+' '+formatKRW(fee),`searchAction('order','${k}')`,s.phase!=='regular'||x.last>=w||s.money<fee)).join('')}</div>
        <p>${x.pending?C.regions[x.pending.area][0]+' 탐색 중':x.result?'최근 '+C.regions[x.result.area][0]+(x.result.found?' 발굴 성공':' 발굴 실패'):'탐색 지역을 선택하세요.'}</p></section>
        <h4 class="text-amber-300 font-bold">영입 후보 · 1군 ${s.roster.length}/7 · 2군 ${s.academyRoster.length}/7</h4>
        ${x.reports.filter(a=>a.until>=w).map(({p,area,until,fee})=>`<div class="${card}">
        <b class="text-white">${p.name} · ${p.pos} · ${p.age}세 · ${C.regions[area][0]}</b>
        <p>OVR ${p.ovr} → ${p.scouted?'확정 '+p.pot:'예상 '+C.range(s,p).join('~')} · ${until-w}주 후 만료</p>
        <div class="flex flex-wrap gap-1">${Traits.badges(p)}</div>
        ${Recruit.card(p)}<p>영입 ${formatKRW(fee)} · 계약 단가 1군 ${formatKRW(p.salary)} / 2군 ${formatKRW(calcAcademySalary(p))}</p>
        <div class="flex flex-wrap gap-2">${p.scouted?'':action('추가 조사 '+formatKRW(C.inspectCost(s)),`searchAction('inspect','${p.id}')`)}
        ${action('1군 영입',`searchAction('first','${p.id}')`,s.roster.length>=7||s.money<fee)}
        ${action('아카데미 등록',`searchAction('academy','${p.id}')`,s.academyRoster.length>=7||s.money<fee)}</div></div>`).join('')||'등록 가능한 후보가 없습니다.'}
        <div class="flex flex-wrap gap-2">${['trade','fa','auction'].map((tab,i)=>action(['트레이드','FA','경매'][i],`openTransfer('${tab}')`)).join('')}</div>`,'search');
    },
    searchAction(kind,id){
      const s=this.state;
      this._searchPrice=s.scouting.reports.find(v=>v.p.id===id)?.fee;
      const ok=kind==='order'?C.order(s,id):kind==='inspect'?C.investigate(s,id):['first','academy'].includes(kind)&&C.sign(s,id,kind==='academy');
      if(!ok)return this.toast('정원, 잔액, 탐색 가능 기간을 확인하세요.');
      if(['first','academy'].includes(kind))H.move(s,[...s.roster,...s.academyRoster].find(p=>p.id===id),this._searchPrice);
      this.save();this.renderAll();this.openSearch();
    },
    advice(dr,used,player){
      const s=this.state,precision=C.precision(s),r=C.rng(dr.matchKey+'/analysis/'+dr.step);
      const avail=this.getUnlockedHeroes().filter(h=>!used.has(h.id));
      const foes=dr.opponent.roster;
      const rank=(list,score)=>list.map(h=>[h,score(h)+r(0,100-precision)]).sort((a,b)=>b[1]-a[1])[0]?.[0];
      const threat=rank(avail,h=>Math.max(...foes.map(p=>M.value(p,h.id))));
      const pick=player&&rank(avail,h=>M.value(player,h.id)+(getPosAllowedRoles(player.pos).includes(h.role)?100:0)
        +S75.rating(player,h,S75.heroes(dr.bluePicks),S75.heroes(dr.redPicks),2)+dr.redPicks.filter(id=>counterRoles[h.role]?.includes(D.HERO_MAP[id].role)).length*7+(h.bestMap===dr.map.name?5:0));
      const tactic=rank(Object.values(COACH_TACTICS),t=>(this.evaluateTacticFit(t.key,dr.bluePicks).bonus-1)*1000);
      const estimate=clamp(dr.opponent.avgOvr+r(-Math.round((100-precision)/5),Math.round((100-precision)/5)),1,99);
      return `<div class="text-xs text-sky-300">분석 ${precision}% · 상대 예상 OVR ${estimate} ${threat?'· 경계 '+threat.name:''} ${pick?'· 추천 픽 '+pick.name:''} · 추천 전술 ${dr.bluePicks.length?tactic.name:'표준 밸런스'}</div>`;
    }
  });

  window.App = App;
  window.LeagueTools={getPosAllowedRoles,createPlayer,calcTradeValue,calcMarketSalary,calcFaFee,matchMvp,awardAppearance,matchKey,getDefaultPreferRoleForPos,formatKRW,rand};
  document.addEventListener('DOMContentLoaded', () => App.init());
})();

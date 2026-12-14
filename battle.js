// battle.js - High-DPI 5v5 전투 시뮬레이션 엔진, 기하학 역할군 엠블럼, 자동 스킵 엔진
(function () {
  const SFX = {
    ctx: null,
    enabled: true,
    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    tone(freq, dur, type = 'triangle', vol = 0.06) {
      const ctx = this.ensure();
      if (!ctx) return;
      try {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, ctx.currentTime);
        g.gain.setValueAtTime(vol, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
        o.connect(g);
        g.connect(ctx.destination);
        o.start();
        o.stop(ctx.currentTime + dur);
      } catch (e) {}
    },
    hit() { this.tone(240 + Math.random() * 120, 0.06, 'square', 0.03); },
    skill() { this.tone(520, 0.12, 'triangle', 0.05); },
    ult() { this.tone(330, 0.25, 'sawtooth', 0.06); setTimeout(() => this.tone(660, 0.22, 'triangle', 0.05), 80); },
    obj() { this.tone(440, 0.18, 'sine', 0.07); setTimeout(() => this.tone(587, 0.22, 'sine', 0.07), 110); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.2, 'triangle', 0.07), i * 90)); },
    lose() { [392, 349, 311, 261].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'sawtooth', 0.05), i * 110)); }
  };

  function drawRoleEmblem(ctx, x, y, r, roleKey) {
    const role = window.GAME_DATA.ROLES[roleKey] || window.GAME_DATA.ROLES.TANK;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = role.color;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    switch (role.shape) {
      case 'shield':
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.9, -r * 0.45);
        ctx.lineTo(r * 0.75, r * 0.45);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.75, r * 0.45);
        ctx.lineTo(-r * 0.9, -r * 0.45);
        ctx.closePath();
        break;
      case 'diamond':
        ctx.moveTo(0, -r);
        ctx.lineTo(r, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r, 0);
        ctx.closePath();
        break;
      case 'dagger':
        ctx.moveTo(0, -r * 1.1);
        ctx.lineTo(r * 0.7, r * 0.2);
        ctx.lineTo(0, r * 0.95);
        ctx.lineTo(-r * 0.7, r * 0.2);
        ctx.closePath();
        break;
      case 'crosshair':
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        break;
      case 'cross': {
        const w = r * 0.38;
        ctx.moveTo(-w, -r); ctx.lineTo(w, -r); ctx.lineTo(w, -w);
        ctx.lineTo(r, -w); ctx.lineTo(r, w); ctx.lineTo(w, w);
        ctx.lineTo(w, r); ctx.lineTo(-w, r); ctx.lineTo(-w, w);
        ctx.lineTo(-r, w); ctx.lineTo(-r, -w); ctx.lineTo(-w, -w);
        ctx.closePath();
        break;
      }
      case 'hexagon':
      default:
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 3) * i - Math.PI / 6;
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
    }
    ctx.fill();
    ctx.stroke();

    if (role.shape === 'crosshair') {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
      ctx.moveTo(0, -r); ctx.lineTo(0, r);
      ctx.stroke();
    }
    ctx.restore();
  }

  function calcSynergy(heroIds) {
    const counts = {};
    heroIds.forEach(id => {
      const h = window.GAME_DATA.HERO_MAP[id];
      if (h) counts[h.style] = (counts[h.style] || 0) + 1;
    });
    for (const [style, cnt] of Object.entries(counts)) {
      if (cnt >= 3) {
        if (style === '한타형') return { name: '한타형', desc: '최대 체력 +12%', hpMult: 1.12, atkMult: 1, spdMult: 1 };
        if (style === '돌진형') return { name: '돌진형', desc: '공격력 +10% · 이속 +8%', hpMult: 1, atkMult: 1.10, spdMult: 1.08 };
        if (style === '포킹형') return { name: '포킹형', desc: '공격력 +12%', hpMult: 1, atkMult: 1.12, spdMult: 1 };
        if (style === '운영형') return { name: '운영형', desc: '경험치·구조물 피해 +15%', hpMult: 1.05, atkMult: 1.06, spdMult: 1.05 };
      }
    }
    return { name: '밸런스', desc: '기본 능력치 +3%', hpMult: 1.03, atkMult: 1.03, spdMult: 1.02 };
  }

  const BattleEngine = {
    state: null,
    rafId: null,
    lastTs: 0,
    onFinish: null,

    start(config, onFinish) {
      this.stop();
      this.onFinish = onFinish;

      const W = 760, H = 360;
      const blueSyn = calcSynergy(config.bluePicks.map(p => p.heroId));
      const redSyn = calcSynergy(config.redPicks.map(p => p.heroId));

      const makeUnits = (picks, team, syn) => picks.map((entry, idx) => {
        const hero = window.GAME_DATA.HERO_MAP[entry.heroId];
        const player = entry.player;
        const ovrFactor = 0.72 + (player.ovr / 100) * 0.56;
        const condFactor = 0.85 + (player.cond / 100) * 0.22;
        const mostBonus = (player.most && player.most.includes(hero.id)) ? 1.08 : 1.0;
        const mult = ovrFactor * condFactor * mostBonus;
        const maxHp = Math.round(hero.hp * mult * syn.hpMult);
        const atk = Math.round(hero.atk * mult * syn.atkMult);
        const laneY = idx < 2 ? 78 : (idx === 2 ? 180 : 282);
        const startX = team === 'blue' ? 92 + (idx % 2) * 26 : W - 92 - (idx % 2) * 26;
        return {
          id: team + '_' + idx,
          team,
          idx,
          player,
          hero,
          x: startX,
          y: laneY,
          homeX: team === 'blue' ? 62 : W - 62,
          homeY: laneY,
          laneY,
          hp: maxHp,
          maxHp,
          shield: 0,
          atk,
          aspd: hero.aspd,
          range: hero.range,
          spd: hero.spd * syn.spdMult,
          atkCd: 0,
          qCd: 2.2 + Math.random() * 1.2,
          rCd: 8 + Math.random() * 3,
          stun: 0,
          dead: false,
          respawn: 0,
          kills: 0,
          deaths: 0,
          dmg: 0,
          heal: 0,
          status: '이동'
        };
      });

      const makeStructures = (team) => {
        const isBlue = team === 'blue';
        return [
          { id: team + '_top', team, type: 'tower', x: isBlue ? 210 : W - 210, y: 78,  hp: 3600, maxHp: 3600, range: 110, atk: 155, cd: 0 },
          { id: team + '_bot', team, type: 'tower', x: isBlue ? 210 : W - 210, y: 282, hp: 3600, maxHp: 3600, range: 110, atk: 155, cd: 0 },
          { id: team + '_core', team, type: 'core', x: isBlue ? 56  : W - 56,  y: 180, hp: 6200, maxHp: 6200, range: 120, atk: 210, cd: 0 }
        ];
      };

      this.state = {
        W, H,
        map: config.map,
        opponent: config.opponent,
        blueSyn,
        redSyn,
        expBonus: config.expBonus || 1,
        time: 0,
        speed: 1,
        paused: false,
        order: 'AI',
        blueExp: 0,
        redExp: 0,
        blueLv: 1,
        redLv: 1,
        units: [
          ...makeUnits(config.bluePicks, 'blue', blueSyn),
          ...makeUnits(config.redPicks, 'red', redSyn)
        ],
        structures: [...makeStructures('blue'), ...makeStructures('red')],
        projectiles: [],
        effects: [],
        skeletons: [],
        boss: null,
        obj: {
          state: 'wait', // wait, active, curse, boss
          timer: 14,
          blueTrib: 0,
          redTrib: 0,
          capTeam: null,
          capProg: 0,
          curseTeam: null,
          curseLeft: 0,
          blueSkel: 0,
          redSkel: 0
        },
        finished: false,
        uiTick: 0
      };

      this.renderScreenShell();
      this.setupCanvas();
      this.lastTs = performance.now();
      const loop = (ts) => {
        if (!this.state || this.state.finished) return;
        const rawDt = Math.min(0.05, (ts - this.lastTs) / 1000);
        this.lastTs = ts;
        if (!this.state.paused) {
          const steps = this.state.speed;
          for (let s = 0; s < steps; s++) {
            if (!this.state || this.state.finished) return;
            this.update(rawDt);
          }
        }
        if (!this.state || this.state.finished) return;
        this.draw();
        this.state.uiTick += rawDt;
        if (this.state.uiTick >= 0.16) {
          this.state.uiTick = 0;
          this.updateHUD();
        }
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    },

    stop() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = null;
      this.state = null;
    },

    renderScreenShell() {
      const s = this.state;
      const el = document.getElementById('screen-battle');
      el.innerHTML = `
        <div class="card p-3 space-y-2.5">
          <!-- 상단 스코어바 -->
          <div class="flex items-center justify-between gap-2 bg-slate-900/90 rounded-xl p-2 border border-slate-700/70">
            <div class="flex items-center gap-2">
              <span id="bt-blv" class="px-2 py-0.5 rounded-lg bg-blue-600 text-white text-xs font-extrabold whitespace-nowrap">B Lv.1</span>
              <span id="bt-bk" class="text-xs font-bold text-sky-300">0K</span>
            </div>
            <div class="text-center">
              <div id="bt-obj-banner" class="text-[11px] font-extrabold text-amber-300 whitespace-nowrap">${s.map.icon} ${s.map.name}</div>
              <div id="bt-clock" class="text-xs font-mono text-slate-300">00:00</div>
            </div>
            <div class="flex items-center gap-2">
              <span id="bt-rk" class="text-xs font-bold text-rose-300">0K</span>
              <span id="bt-rlv" class="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-xs font-extrabold whitespace-nowrap">R Lv.1</span>
            </div>
          </div>

          <!-- 전장 캔버스 -->
          <div class="relative rounded-xl overflow-hidden border border-slate-700 bg-[#0d2219]">
            <canvas id="battle-canvas" class="w-full block" style="aspect-ratio:760/360;"></canvas>
            <div id="bt-syn-badge" class="absolute bottom-1.5 left-2 px-2 py-0.5 rounded-md bg-slate-950/85 border border-amber-400/40 text-[10px] font-bold text-amber-300">
              ✨ [${s.blueSyn.name}] ${s.blueSyn.desc}
            </div>
            <div class="absolute bottom-1.5 right-2 px-2 py-0.5 rounded-md bg-slate-950/85 border border-sky-400/40 text-[10px] font-bold text-sky-300">
              vs ${s.opponent.name}
            </div>
          </div>

          <!-- 전술 명령 -->
          <div class="grid grid-cols-4 gap-1.5">
            ${[
              ['AI', '🤖 기본 AI'],
              ['PUSH', '🏰 라인 푸시'],
              ['OBJ', '◈ 오브젝트'],
              ['RETREAT', '🛡️ 전원 후퇴']
            ].map(([k, lbl]) => `
              <button data-order="${k}" onclick="window.BattleEngine.setOrder('${k}')"
                class="bt-order-btn btn py-2 rounded-lg text-[11px] sm:text-xs font-bold border whitespace-nowrap ${k === 'AI' ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'}">
                ${lbl}
              </button>
            `).join('')}
          </div>

          <!-- 컨트롤 바 -->
          <div class="grid grid-cols-5 gap-1.5">
            <button id="bt-pause-btn" onclick="window.BattleEngine.togglePause()" class="btn py-2 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 whitespace-nowrap">⏸ 정지</button>
            <button id="bt-spd-btn" onclick="window.BattleEngine.cycleSpeed()" class="btn py-2 rounded-lg bg-indigo-600 border border-indigo-400 text-[11px] font-bold text-white whitespace-nowrap">⏩ 1x</button>
            <button onclick="window.BattleEngine.openStats()" class="btn py-2 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 whitespace-nowrap">📊 통계</button>
            <button id="bt-sfx-btn" onclick="window.BattleEngine.toggleSfx()" class="btn py-2 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 whitespace-nowrap">${SFX.enabled ? '🔊 음향' : '🔇 음소거'}</button>
            <button onclick="window.BattleEngine.skipBattle()" class="btn py-2 rounded-lg bg-amber-600 hover:bg-amber-500 border border-amber-400 text-[11px] font-extrabold text-white whitespace-nowrap">⚡ 스킵</button>
          </div>

          <!-- 역할군 기하학 엠블럼 범례 -->
          <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] text-slate-300 bg-slate-900/70 rounded-lg py-1.5 px-2 border border-slate-800">
            <span><b class="text-blue-400">🛡️</b> 탱커</span>
            <span><b class="text-orange-400">◆</b> 투사</span>
            <span><b class="text-purple-400">♦</b> 암살</span>
            <span><b class="text-yellow-400">⊕</b> 원딜</span>
            <span><b class="text-emerald-400">✚</b> 힐러</span>
            <span><b class="text-cyan-400">⬡</b> 메이지</span>
          </div>

          <!-- 아군 5인 상태 카드 -->
          <div id="bt-allies" class="space-y-1.5"></div>
        </div>
      `;
      this.updateHUD();
    },

    setupCanvas() {
      const canvas = document.getElementById('battle-canvas');
      if (!canvas || !this.state) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = this.state.W * dpr;
      canvas.height = this.state.H * dpr;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.ctx = ctx;
    },

    setOrder(ord) {
      if (!this.state) return;
      this.state.order = ord;
      document.querySelectorAll('.bt-order-btn').forEach(b => {
        const active = b.dataset.order === ord;
        b.className = 'bt-order-btn btn py-2 rounded-lg text-[11px] sm:text-xs font-bold border whitespace-nowrap ' +
          (active ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300');
      });
    },

    togglePause() {
      if (!this.state) return;
      this.state.paused = !this.state.paused;
      const b = document.getElementById('bt-pause-btn');
      if (b) b.textContent = this.state.paused ? '▶ 재개' : '⏸ 정지';
    },

    cycleSpeed() {
      if (!this.state) return;
      this.state.speed = this.state.speed === 1 ? 2 : (this.state.speed === 2 ? 3 : 1);
      const b = document.getElementById('bt-spd-btn');
      if (b) b.textContent = '⏩ ' + this.state.speed + 'x';
    },

    toggleSfx() {
      SFX.enabled = !SFX.enabled;
      const b = document.getElementById('bt-sfx-btn');
      if (b) b.textContent = SFX.enabled ? '🔊 음향' : '🔇 음소거';
    },

    skipBattle() {
      if (!this.state || this.state.finished) return;
      const s = this.state;
      let guard = 0;
      while (!s.finished && guard < 2400) {
        this.update(0.12);
        guard++;
      }
      if (!s.finished) {
        const bCore = s.structures.find(t => t.id === 'blue_core');
        const rCore = s.structures.find(t => t.id === 'red_core');
        const win = (bCore ? bCore.hp : 0) >= (rCore ? rCore.hp : 0);
        this.finish(win);
      }
    },

    openStats() {
      if (!this.state) return;
      const s = this.state;
      const row = (u) => `
        <div class="flex items-center justify-between text-xs py-1.5 border-b border-slate-800">
          <div class="flex items-center gap-2">
            <img src="${window.SpriteEngine.getUrl(u.hero.id)}" class="w-6 h-6 pixel-art" />
            <div>
              <div class="font-bold ${u.team === 'blue' ? 'text-sky-300' : 'text-rose-300'}">${u.player.name} <span class="text-slate-400 font-normal">(${u.hero.name})</span></div>
              <div class="text-[10px] text-slate-400">딜량 ${Math.round(u.dmg).toLocaleString()} · 힐량 ${Math.round(u.heal).toLocaleString()}</div>
            </div>
          </div>
          <div class="font-mono font-bold text-slate-200">${u.kills} / ${u.deaths}</div>
        </div>
      `;
      window.App.openSubModal(`
        <div class="p-4 border-b border-slate-700 flex items-center justify-between">
          <h3 class="font-extrabold text-sky-300">📊 실시간 전투 통계</h3>
          <button onclick="window.App.closeSubModal()" class="btn px-3 py-1 rounded-lg bg-slate-800 text-xs font-bold whitespace-nowrap shrink-0">✕ 닫기</button>
        </div>
        <div class="p-4 overflow-y-auto space-y-3">
          <div>
            <div class="text-xs font-extrabold text-sky-400 mb-1">BLUE STORM (Lv.${s.blueLv})</div>
            ${s.units.filter(u => u.team === 'blue').map(row).join('')}
          </div>
          <div>
            <div class="text-xs font-extrabold text-rose-400 mb-1">${s.opponent.name} (Lv.${s.redLv})</div>
            ${s.units.filter(u => u.team === 'red').map(row).join('')}
          </div>
        </div>
      `);
    },

    update(dt) {
      const s = this.state;
      s.time += dt;

      // 경험치 및 레벨업 (최대 Lv.10)
      s.blueExp += dt * 11 * s.expBonus;
      s.redExp += dt * 11;
      const calcLv = (exp) => Math.min(10, 1 + Math.floor(exp / 120));
      const newBLv = calcLv(s.blueExp);
      const newRLv = calcLv(s.redExp);
      if (newBLv > s.blueLv) {
        s.blueLv = newBLv;
        s.units.filter(u => u.team === 'blue').forEach(u => {
          u.maxHp = Math.round(u.maxHp * 1.055);
          u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.08));
          u.atk = Math.round(u.atk * 1.055);
        });
      }
      if (newRLv > s.redLv) {
        s.redLv = newRLv;
        s.units.filter(u => u.team === 'red').forEach(u => {
          u.maxHp = Math.round(u.maxHp * 1.055);
          u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.08));
          u.atk = Math.round(u.atk * 1.055);
        });
      }

      // 오브젝트 로직
      this.updateObjective(dt);

      // 보스(응징자) 업데이트
      if (s.boss && s.boss.hp > 0) {
        this.updateBoss(dt);
      }

      // 영웅 AI & 전투
      for (const u of s.units) {
        if (u.dead) {
          u.respawn -= dt;
          if (u.respawn <= 0) {
            u.dead = false;
            u.hp = u.maxHp;
            u.shield = 0;
            u.x = u.homeX;
            u.y = u.homeY;
            u.status = '복귀';
          }
          continue;
        }
        if (u.stun > 0) {
          u.stun -= dt;
          u.status = '기절';
          continue;
        }
        u.atkCd = Math.max(0, u.atkCd - dt);
        u.qCd = Math.max(0, u.qCd - dt);
        u.rCd = Math.max(0, u.rCd - dt);

        // 힐러 자동 치유
        if (u.hero.role === 'SUPPORT' && u.qCd <= 0) {
          const ally = s.units
            .filter(a => a.team === u.team && !a.dead && a.hp < a.maxHp * 0.85)
            .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
          if (ally && Math.hypot(ally.x - u.x, ally.y - u.y) <= u.range + 60) {
            const healAmt = Math.round(ally.maxHp * 0.16 + u.atk * 1.6);
            ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
            u.heal += healAmt;
            u.qCd = 4.2;
            s.effects.push({ type: 'heal', x: ally.x, y: ally.y, t: 0.45, maxT: 0.45 });
            SFX.skill();
          }
        }

        // 궁극기 (Lv.4 이상 개방)
        const teamLv = u.team === 'blue' ? s.blueLv : s.redLv;
        if (teamLv >= 4 && u.rCd <= 0) {
          const nearbyEnemies = s.units.filter(e => e.team !== u.team && !e.dead && Math.hypot(e.x - u.x, e.y - u.y) <= u.range + 55);
          if (nearbyEnemies.length >= 1) {
            u.rCd = 13;
            s.effects.push({ type: 'ult', x: u.x, y: u.y, r: 42, color: u.team === 'blue' ? '#38bdf8' : '#fb7185', t: 0.55, maxT: 0.55 });
            SFX.ult();
            if (u.hero.role === 'SUPPORT') {
              s.units.filter(a => a.team === u.team && !a.dead).forEach(a => {
                const hAmt = Math.round(a.maxHp * 0.18);
                a.hp = Math.min(a.maxHp, a.hp + hAmt);
                a.shield += Math.round(a.maxHp * 0.12);
                u.heal += hAmt;
                s.effects.push({ type: 'heal', x: a.x, y: a.y, t: 0.5, maxT: 0.5 });
              });
            } else if (u.hero.role === 'TANK') {
              s.units.filter(a => a.team === u.team && !a.dead && Math.hypot(a.x - u.x, a.y - u.y) < 120).forEach(a => {
                a.shield += Math.round(a.maxHp * 0.22);
              });
              nearbyEnemies.forEach(e => {
                this.dealDamage(u, e, u.atk * 1.9);
                e.stun = Math.max(e.stun, 0.9);
              });
            } else {
              nearbyEnemies.slice(0, 3).forEach(e => {
                this.dealDamage(u, e, u.atk * 2.45);
              });
            }
          }
        }

        // 목표 결정
        const isBlue = u.team === 'blue';
        const ord = isBlue ? s.order : 'AI';

        if (ord === 'RETREAT' || u.hp < u.maxHp * 0.22) {
          this.moveToward(u, u.homeX, u.homeY, dt);
          if (Math.hypot(u.x - u.homeX, u.y - u.homeY) < 42) {
            u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.22 * dt);
          }
          u.status = '후퇴';
          continue;
        }

        // 타겟 탐색: 해골(신단 활성 시) / 적 보스 / 적 영웅 / 적 포탑·핵
        let target = null;
        let targetType = null;

        const wantObj = (ord === 'OBJ') || (ord === 'AI' && s.obj.state === 'active');
        if (wantObj && s.obj.state === 'active') {
          if (s.map.id === 'shrine' && s.skeletons.length > 0) {
            const sk = s.skeletons.sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0];
            if (sk) { target = sk; targetType = 'skel'; }
          } else if (s.map.id === 'cursed') {
            const distObj = Math.hypot(380 - u.x, 180 - u.y);
            if (distObj > 32) {
              this.moveToward(u, 380, 180, dt);
              u.status = '오브젝트';
              // 이동 중 가까운 적 있으면 교전
              const closeEnemy = s.units.find(e => e.team !== u.team && !e.dead && Math.hypot(e.x - u.x, e.y - u.y) <= u.range + 20);
              if (closeEnemy) { target = closeEnemy; targetType = 'hero'; }
              else continue;
            }
          }
        }

        if (!target && s.boss && s.boss.hp > 0 && s.boss.team !== u.team && Math.hypot(s.boss.x - u.x, s.boss.y - u.y) < 180) {
          target = s.boss;
          targetType = 'boss';
        }

        if (!target) {
          const enemies = s.units.filter(e => e.team !== u.team && !e.dead);
          let nearest = null, bestD = 9999;
          for (const e of enemies) {
            const d = Math.hypot(e.x - u.x, e.y - u.y);
            if (d < bestD) { bestD = d; nearest = e; }
          }
          if (nearest && (ord !== 'PUSH' ? bestD < 185 : bestD < 95)) {
            target = nearest;
            targetType = 'hero';
          }
        }

        if (!target) {
          const structs = s.structures.filter(t => t.team !== u.team && t.hp > 0);
          structs.sort((a, b) => {
            const da = Math.hypot(a.x - u.x, a.y - u.y) + (a.type === 'core' ? 140 : 0);
            const db = Math.hypot(b.x - u.x, b.y - u.y) + (b.type === 'core' ? 140 : 0);
            return da - db;
          });
          if (structs[0]) {
            target = structs[0];
            targetType = 'struct';
          }
        }

        if (target) {
          const dist = Math.hypot(target.x - u.x, target.y - u.y);
          if (dist > u.range) {
            this.moveToward(u, target.x, target.y, dt);
            u.status = targetType === 'struct' ? '진격' : '추격';
          } else {
            u.status = '교전';
            if (u.qCd <= 0 && targetType === 'hero') {
              u.qCd = 4.6;
              this.dealDamage(u, target, u.atk * 1.75);
              if (u.hero.role === 'TANK' || u.hero.id === 'glacia') target.stun = Math.max(target.stun, 0.75);
              s.effects.push({ type: 'slash', x: target.x, y: target.y, color: window.GAME_DATA.ROLES[u.hero.role].color, t: 0.28, maxT: 0.28 });
              SFX.skill();
            } else if (u.atkCd <= 0) {
              u.atkCd = 1 / u.aspd;
              const dmg = u.atk * (targetType === 'struct' ? 0.95 : 1);
              if (u.range >= 90) {
                s.projectiles.push({
                  x: u.x, y: u.y, tx: target.x, ty: target.y,
                  color: window.GAME_DATA.ROLES[u.hero.role].color,
                  t: 0, dur: 0.16
                });
              } else {
                s.effects.push({ type: 'slash', x: target.x, y: target.y, color: '#f8fafc', t: 0.18, maxT: 0.18 });
              }
              this.dealDamage(u, target, dmg, targetType);
              if (Math.random() < 0.25) SFX.hit();
            }
          }
        }
      }

      // 포탑 & 핵 공격
      for (const st of s.structures) {
        if (st.hp <= 0) continue;
        if (s.obj.state === 'curse' && s.obj.curseTeam !== st.team) continue; // 저주 시 정지
        st.cd = Math.max(0, st.cd - dt);
        if (st.cd <= 0) {
          let tgt = (s.boss && s.boss.hp > 0 && s.boss.team !== st.team && Math.hypot(s.boss.x - st.x, s.boss.y - st.y) <= st.range) ? s.boss : null;
          if (!tgt) {
            tgt = s.units.find(u => u.team !== st.team && !u.dead && Math.hypot(u.x - st.x, u.y - st.y) <= st.range);
          }
          if (tgt) {
            st.cd = 1.05;
            s.projectiles.push({ x: st.x, y: st.y, tx: tgt.x, ty: tgt.y, color: st.team === 'blue' ? '#60a5fa' : '#f87171', t: 0, dur: 0.2 });
            this.dealDamage(null, tgt, st.atk, tgt === s.boss ? 'boss' : 'hero');
          }
        }
      }

      // 투사체 & 이펙트 갱신
      s.projectiles = s.projectiles.filter(p => { p.t += dt; return p.t < p.dur; });
      s.effects = s.effects.filter(e => { e.t -= dt; return e.t > 0; });

      // 승패 판정 (핵 파괴 또는 180초 제한)
      const bCore = s.structures.find(t => t.id === 'blue_core');
      const rCore = s.structures.find(t => t.id === 'red_core');
      if (rCore.hp <= 0) { this.finish(true); return; }
      if (bCore.hp <= 0) { this.finish(false); return; }
      if (s.time >= 180) {
        this.finish(bCore.hp >= rCore.hp);
      }
    },

    updateObjective(dt) {
      const s = this.state;
      const o = s.obj;
      if (o.state === 'wait') {
        o.timer -= dt;
        if (o.timer <= 0) {
          o.state = 'active';
          o.capProg = 0;
          o.blueSkel = 0;
          o.redSkel = 0;
          SFX.obj();
          if (s.map.id === 'shrine') this.spawnSkeletons(6);
        }
      } else if (o.state === 'active') {
        if (s.map.id === 'cursed') {
          const bIn = s.units.filter(u => u.team === 'blue' && !u.dead && Math.hypot(u.x - 380, u.y - 180) < 55).length;
          const rIn = s.units.filter(u => u.team === 'red' && !u.dead && Math.hypot(u.x - 380, u.y - 180) < 55).length;
          if (bIn > 0 && rIn === 0) {
            o.capTeam = 'blue';
            o.capProg += dt * 34;
          } else if (rIn > 0 && bIn === 0) {
            o.capTeam = 'red';
            o.capProg += dt * 34;
          }
          if (o.capProg >= 100) {
            SFX.obj();
            if (o.capTeam === 'blue') o.blueTrib++; else o.redTrib++;
            if (o.blueTrib >= 3 || o.redTrib >= 3) {
              o.state = 'curse';
              o.curseTeam = o.blueTrib >= 3 ? 'blue' : 'red';
              o.curseLeft = 15;
              o.blueTrib = 0;
              o.redTrib = 0;
            } else {
              o.state = 'wait';
              o.timer = 16;
            }
          }
        } else {
          if (s.skeletons.length < 5) this.spawnSkeletons(3);
          if (o.blueSkel >= 15 || o.redSkel >= 15) {
            const winTeam = o.blueSkel >= 15 ? 'blue' : 'red';
            s.skeletons = [];
            o.state = 'boss';
            s.boss = {
              team: winTeam,
              x: 380, y: 180,
              hp: 4200 + s.blueLv * 250,
              maxHp: 4200 + s.blueLv * 250,
              atk: 260,
              cd: 0
            };
            SFX.ult();
          }
        }
      } else if (o.state === 'curse') {
        o.curseLeft -= dt;
        if (o.curseLeft <= 0) {
          o.state = 'wait';
          o.timer = 20;
          o.curseTeam = null;
        }
      } else if (o.state === 'boss') {
        if (!s.boss || s.boss.hp <= 0) {
          s.boss = null;
          o.state = 'wait';
          o.timer = 20;
        }
      }
    },

    spawnSkeletons(count) {
      const s = this.state;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 14 + Math.random() * 34;
        s.skeletons.push({
          x: 380 + Math.cos(ang) * rad,
          y: 180 + Math.sin(ang) * rad,
          hp: 260,
          maxHp: 260
        });
      }
    },

    updateBoss(dt) {
      const s = this.state;
      const b = s.boss;
      b.cd = Math.max(0, b.cd - dt);
      const structs = s.structures.filter(t => t.team !== b.team && t.hp > 0);
      structs.sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y));
      const tgt = structs[0];
      if (!tgt) return;
      const d = Math.hypot(tgt.x - b.x, tgt.y - b.y);
      if (d > 52) {
        b.x += ((tgt.x - b.x) / d) * 62 * dt;
        b.y += ((tgt.y - b.y) / d) * 62 * dt;
      } else if (b.cd <= 0) {
        b.cd = 1.1;
        tgt.hp = Math.max(0, tgt.hp - b.atk);
        s.effects.push({ type: 'ult', x: tgt.x, y: tgt.y, r: 30, color: '#f97316', t: 0.35, maxT: 0.35 });
      }
    },

    moveToward(u, tx, ty, dt) {
      const dx = tx - u.x, dy = ty - u.y;
      const d = Math.hypot(dx, dy);
      if (d < 2) return;
      u.x = Math.max(24, Math.min(this.state.W - 24, u.x + (dx / d) * u.spd * dt));
      u.y = Math.max(28, Math.min(this.state.H - 28, u.y + (dy / d) * u.spd * dt));
    },

    dealDamage(attacker, target, rawDmg, targetType = 'hero') {
      const s = this.state;
      let dmg = Math.max(10, Math.round(rawDmg));
      if (attacker) attacker.dmg += dmg;

      if (targetType === 'skel') {
        target.hp -= dmg;
        if (target.hp <= 0) {
          s.skeletons = s.skeletons.filter(k => k !== target);
          if (attacker) {
            if (attacker.team === 'blue') s.obj.blueSkel++;
            else s.obj.redSkel++;
          }
        }
        return;
      }
      if (targetType === 'struct' || targetType === 'boss') {
        target.hp = Math.max(0, target.hp - dmg);
        return;
      }

      if (target.shield > 0) {
        const abs = Math.min(target.shield, dmg);
        target.shield -= abs;
        dmg -= abs;
      }
      target.hp -= dmg;
      if (target.hp <= 0 && !target.dead) {
        target.hp = 0;
        target.dead = true;
        target.deaths++;
        target.respawn = 5 + Math.floor(s.time / 35);
        if (attacker) {
          attacker.kills++;
          if (attacker.team === 'blue') s.blueExp += 45;
          else s.redExp += 45;
        }
        s.effects.push({ type: 'ult', x: target.x, y: target.y, r: 24, color: '#ef4444', t: 0.35, maxT: 0.35 });
      }
    },

    draw() {
      const s = this.state;
      const ctx = this.ctx;
      if (!ctx || !s) return;
      const { W, H } = s;

      // 배경 잔디
      ctx.fillStyle = '#0e281d';
      ctx.fillRect(0, 0, W, H);

      // 상단/하단 라인 + 중앙 오브젝트 도로
      ctx.fillStyle = '#3b2e26';
      ctx.fillRect(36, 56, W - 72, 44);
      ctx.fillRect(36, 260, W - 72, 44);
      ctx.fillRect(352, 56, 56, 248);

      // 중앙 오브젝트 제단
      ctx.save();
      ctx.beginPath();
      ctx.arc(380, 180, 44, 0, Math.PI * 2);
      ctx.fillStyle = s.obj.state === 'active'
        ? (s.map.id === 'cursed' ? 'rgba(168,85,247,0.28)' : 'rgba(249,115,22,0.28)')
        : 'rgba(15,23,42,0.55)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = s.obj.state === 'active' ? '#facc15' : '#475569';
      ctx.stroke();

      // 공물 크리스탈 또는 신단 표시
      if (s.obj.state === 'active') {
        if (s.map.id === 'cursed') {
          const pulse = 1 + Math.sin(s.time * 6) * 0.14;
          ctx.fillStyle = '#c084fc';
          ctx.beginPath();
          ctx.moveTo(380, 180 - 16 * pulse);
          ctx.lineTo(380 + 11 * pulse, 180);
          ctx.lineTo(380, 180 + 16 * pulse);
          ctx.lineTo(380 - 11 * pulse, 180);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.stroke();
          if (s.obj.capProg > 0) {
            ctx.beginPath();
            ctx.arc(380, 180, 38, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * s.obj.capProg / 100));
            ctx.strokeStyle = s.obj.capTeam === 'blue' ? '#38bdf8' : '#fb7185';
            ctx.lineWidth = 4;
            ctx.stroke();
          }
        } else {
          // 해골 수호병들
          for (const sk of s.skeletons) {
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.arc(sk.x, sk.y, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ea580c';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(sk.x - 8, sk.y - 12, 16 * (sk.hp / sk.maxHp), 2.5);
          }
        }
      }
      ctx.restore();

      // 구조물 (포탑 & 핵)
      for (const st of s.structures) {
        if (st.hp <= 0) continue;
        const isBlue = st.team === 'blue';
        const sz = st.type === 'core' ? 22 : 13;
        ctx.fillStyle = isBlue ? '#2563eb' : '#dc2626';
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.fillRect(st.x - sz, st.y - sz, sz * 2, sz * 2);
        ctx.strokeRect(st.x - sz, st.y - sz, sz * 2, sz * 2);

        // 저주 사슬
        if (s.obj.state === 'curse' && s.obj.curseTeam !== st.team) {
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(st.x - sz - 4, st.y - sz - 4);
          ctx.lineTo(st.x + sz + 4, st.y + sz + 4);
          ctx.moveTo(st.x + sz + 4, st.y - sz - 4);
          ctx.lineTo(st.x - sz - 4, st.y + sz + 4);
          ctx.stroke();
        }

        // 구조물 HP 바
        const bw = st.type === 'core' ? 46 : 30;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(st.x - bw / 2, st.y - sz - 9, bw, 5);
        ctx.fillStyle = isBlue ? '#38bdf8' : '#fb7185';
        ctx.fillRect(st.x - bw / 2, st.y - sz - 9, bw * (st.hp / st.maxHp), 5);
      }

      // 응징자 보스
      if (s.boss && s.boss.hp > 0) {
        const b = s.boss;
        ctx.save();
        ctx.fillStyle = b.team === 'blue' ? '#38bdf8' : '#f97316';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#fef08a';
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(b.x - 28, b.y - 34, 56, 6);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(b.x - 28, b.y - 34, 56 * (b.hp / b.maxHp), 6);
        ctx.restore();
      }

      // 투사체
      for (const p of s.projectiles) {
        const prog = p.t / p.dur;
        const x = p.x + (p.tx - p.x) * prog;
        const y = p.y + (p.ty - p.y) * prog;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 영웅 유닛 (50px 고해상도 치비 도트 + 팀 발판 + 적군 좌우 반전 + 기하학 역할군 엠블럼)
      const isHiRes = !!window.SpriteEngine.isSheetLoaded;
      const alive = s.units.filter(u => !u.dead).sort((a, b) => a.y - b.y);
      for (const u of alive) {
        const isBlue = u.team === 'blue';
        const teamLv = isBlue ? s.blueLv : s.redLv;
        const sz = isHiRes ? 50 : 38;
        const bob = u.stun > 0 ? 0 : Math.sin(s.time * 8 + u.idx * 1.3) * 1.4;

        // 팀 발판 링 + 그림자
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(u.x, u.y + 16, 19, 7.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.48)';
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = isBlue ? '#38bdf8' : '#fb7185';
        ctx.stroke();

        // Lv.4 이상 각성 오라
        if (teamLv >= 4) {
          ctx.beginPath();
          ctx.ellipse(u.x, u.y + 16, 22, 9.5, 0, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(250,204,21,0.58)';
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
        ctx.restore();

        // 치비 스프라이트 (아군 우향 / 적군 좌향 반전 + 고품질 축소)
        const spr = window.SpriteEngine.getCanvas(u.hero.id);
        ctx.save();
        ctx.imageSmoothingEnabled = isHiRes;
        if (isHiRes) ctx.imageSmoothingQuality = 'high';
        ctx.translate(Math.round(u.x), Math.round(u.y + 17 + bob));
        if (!isBlue) ctx.scale(-1, 1);
        ctx.drawImage(spr, -sz / 2, -sz, sz, sz);
        ctx.restore();

        // 기절 회전 별 이펙트
        if (u.stun > 0) {
          for (let i = 0; i < 3; i++) {
            const ang = s.time * 7 + (i * Math.PI * 2) / 3;
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.arc(u.x + Math.cos(ang) * 13, u.y - 31 + Math.sin(ang) * 4, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // HP / 보호막 바 + 좌측 기하학 역할군 엠블럼
        const barW = 36, barH = 5;
        const bx = u.x - barW / 2 + 5;
        const by = u.y - (isHiRes ? 38 : 27);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        ctx.fillStyle = isBlue ? '#22c55e' : '#f43f5e';
        ctx.fillRect(bx, by, barW * Math.max(0, u.hp / u.maxHp), barH);
        if (u.shield > 0) {
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(bx, by, barW * Math.min(1, u.shield / u.maxHp), 2);
        }
        drawRoleEmblem(ctx, bx - 7, by + barH / 2, 5.5, u.hero.role);
      }

      // 시각 이펙트
      for (const e of s.effects) {
        const alpha = Math.max(0, e.t / e.maxT);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (e.type === 'ult') {
          ctx.strokeStyle = e.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r * (1.3 - alpha * 0.5), 0, Math.PI * 2);
          ctx.stroke();
        } else if (e.type === 'slash') {
          ctx.strokeStyle = e.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 14, -0.7, 1.3);
          ctx.stroke();
        } else if (e.type === 'heal') {
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(e.x - 2, e.y - 12, 4, 12);
          ctx.fillRect(e.x - 6, e.y - 8, 12, 4);
        }
        ctx.restore();
      }
    },

    updateHUD() {
      const s = this.state;
      if (!s) return;
      const bKills = s.units.filter(u => u.team === 'blue').reduce((a, u) => a + u.kills, 0);
      const rKills = s.units.filter(u => u.team === 'red').reduce((a, u) => a + u.kills, 0);
      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      setTxt('bt-blv', 'B Lv.' + s.blueLv);
      setTxt('bt-rlv', 'R Lv.' + s.redLv);
      setTxt('bt-bk', bKills + 'K');
      setTxt('bt-rk', rKills + 'K');
      const mm = String(Math.floor(s.time / 60)).padStart(2, '0');
      const ss = String(Math.floor(s.time % 60)).padStart(2, '0');
      setTxt('bt-clock', mm + ':' + ss);

      const o = s.obj;
      let obTxt = '';
      if (s.map.id === 'cursed') {
        if (o.state === 'curse') obTxt = `☠️ ${o.curseTeam === 'blue' ? '아군' : '적군'} 저주 발동 (${Math.ceil(o.curseLeft)}s)`;
        else if (o.state === 'active') obTxt = `◈ 공물 활성화! (${o.blueTrib}/3 vs ${o.redTrib}/3)`;
        else obTxt = `◈ 공물 생성 ${Math.ceil(o.timer)}s (${o.blueTrib}/3 vs ${o.redTrib}/3)`;
      } else {
        if (o.state === 'boss') obTxt = `🔥 ${s.boss && s.boss.team === 'blue' ? '아군' : '적군'} 응징자 진격 중!`;
        else if (o.state === 'active') obTxt = `🔥 해골 처치 ${o.blueSkel}/15 vs ${o.redSkel}/15`;
        else obTxt = `🔥 신단 개방 ${Math.ceil(o.timer)}s`;
      }
      setTxt('bt-obj-banner', obTxt);

      const alliesEl = document.getElementById('bt-allies');
      if (alliesEl) {
        alliesEl.innerHTML = s.units.filter(u => u.team === 'blue').map(u => {
          const role = window.GAME_DATA.ROLES[u.hero.role];
          const pct = Math.max(0, Math.round((u.hp / u.maxHp) * 100));
          return `
            <div class="flex items-center justify-between gap-2 bg-slate-900/80 border border-slate-800 rounded-xl px-2.5 py-1.5">
              <div class="flex items-center gap-2 min-w-0">
                <img src="${window.SpriteEngine.getUrl(u.hero.id)}" class="w-10 h-10 pixel-art rounded-lg bg-slate-800 p-0.5 shrink-0" />
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="text-xs font-extrabold text-slate-100 truncate">${u.hero.name}</span>
                    <span class="text-[10px] px-1.5 py-0.2 rounded border ${role.bg} whitespace-nowrap">${role.icon} ${role.name}</span>
                    <span class="text-[10px] text-slate-400 truncate">${u.player.name}</span>
                  </div>
                  <div class="flex items-center gap-2 mt-1">
                    <div class="w-28 sm:w-36 h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div class="h-full ${u.dead ? 'bg-slate-600' : 'bg-emerald-500'}" style="width:${pct}%"></div>
                    </div>
                    <span class="text-[10px] font-mono text-slate-300">${Math.round(u.hp)}/${u.maxHp}</span>
                  </div>
                </div>
              </div>
              <div class="text-right shrink-0">
                <div class="text-xs font-mono font-bold text-sky-300">${u.kills}/${u.deaths}</div>
                <div class="text-[10px] font-bold ${u.dead ? 'text-rose-400' : 'text-slate-400'} whitespace-nowrap">${u.dead ? '부활 ' + Math.ceil(u.respawn) + 's' : u.status}</div>
              </div>
            </div>
          `;
        }).join('');
      }
    },

    finish(win) {
      if (!this.state || this.state.finished) return;
      this.state.finished = true;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      if (win) SFX.win(); else SFX.lose();
      const s = this.state;
      const summary = {
        win,
        duration: Math.round(s.time),
        map: s.map,
        opponent: s.opponent,
        units: s.units.map(u => ({
          team: u.team,
          playerName: u.player.name,
          heroId: u.hero.id,
          heroName: u.hero.name,
          kills: u.kills,
          deaths: u.deaths,
          dmg: Math.round(u.dmg),
          heal: Math.round(u.heal)
        }))
      };
      const cb = this.onFinish;
      this.state = null;
      if (cb) cb(summary);
    },

    // 로비/밴픽에서 1판 즉시 자동 시뮬레이션
    simulateInstantMatch(config) {
      const calcPower = (picks) => {
        const syn = calcSynergy(picks.map(p => p.heroId));
        let sum = 0;
        const roles = new Set();
        picks.forEach(p => {
          const h = window.GAME_DATA.HERO_MAP[p.heroId];
          roles.add(h.role);
          const most = (p.player.most && p.player.most.includes(h.id)) ? 1.08 : 1.0;
          const cond = 0.85 + (p.player.cond / 100) * 0.22;
          sum += p.player.ovr * most * cond;
        });
        const bal = roles.size >= 4 ? 1.06 : 0.98;
        return sum * syn.atkMult * syn.hpMult * bal;
      };

      const bPow = calcPower(config.bluePicks) * (config.expBonus || 1) * (0.92 + Math.random() * 0.16);
      const rPow = calcPower(config.redPicks) * (0.92 + Math.random() * 0.16);
      const win = bPow >= rPow;
      const duration = 85 + Math.floor(Math.random() * 75);

      const mkStats = (picks, team, isWin) => picks.map(p => {
        const h = window.GAME_DATA.HERO_MAP[p.heroId];
        const baseK = isWin ? 3 : 1;
        const baseD = isWin ? 1 : 3;
        const kills = Math.max(0, baseK + Math.floor(Math.random() * (h.role === 'SUPPORT' ? 2 : 5)));
        const deaths = Math.max(0, baseD + Math.floor(Math.random() * 3));
        const dmg = Math.round((h.role === 'SUPPORT' ? 4500 : 12000) * (0.7 + Math.random() * 0.8) * (p.player.ovr / 72));
        const heal = h.role === 'SUPPORT' ? Math.round(14000 * (0.8 + Math.random() * 0.5)) : Math.round(1200 * Math.random());
        return { team, playerName: p.player.name, heroId: h.id, heroName: h.name, kills, deaths, dmg, heal };
      });

      return {
        win,
        duration,
        map: config.map,
        opponent: config.opponent,
        units: [
          ...mkStats(config.bluePicks, 'blue', win),
          ...mkStats(config.redPicks, 'red', !win)
        ]
      };
    }
  };

  window.BattleEngine = BattleEngine;
  window.BattleSFX = SFX;
})();

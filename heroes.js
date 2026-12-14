// heroes.js - 20종 영웅 데이터, 프로 닉네임 풀, 16x16 SD 치비 픽셀아트 생성기
(function () {
  const PRO_NAMES = [
    'Faker','Chovy','Zeus','Oner','Gumayusi','Keria','Viper','Peanut','Doran','Delight',
    'Zeka','Canyon','Kiin','Peyz','Lehends','ShowMaker','Lucid','Aiming','Kellin','Kingen',
    'Bdd','Pyosik','Deft','BeryL','PerfecT','Morgan','Sylvie','Karis','Hena','Pollu',
    'Rascal','Cuzz','Clozer','Teddy','Andil','DnDn','GIDEON','BuLLDoG','Taeyoon','Execute',
    'Clear','Willer','VicLa','Envyy','Pleata','DuDu','YoungJae','Fisher','Paduck','Moham',
    'Bin','Xun','knight','Elk','ON','369','Tian','Creme','JackeyLove','Meiko',
    'Flandre','Kanavi','Yagao','Ruler','MISSING','Ale','Jiejie','Scout','GALA','Hang',
    'Breathe','Wei','Xiaohu','Light','Crisp','Zika','Tarzan','Rookie','Photic','Wink',
    'Caps','BrokenBlade','Yike','HansSama','Mikyx','Humanoid','Razork','Noah','Jun','Oscarinin',
    'Impact','UmTi','APA','Yeon','CoreJJ','Bwipo','Inspired','Quad','Massu','Busio'
  ];

  const AI_TEAMS = [
    { id: 'ai_phoenix', name: '골든 피닉스', style: '빅마켓', budget: 18000, maxBidRatio: 1.35, color: '#f59e0b', badge: '🔥' },
    { id: 'ai_dragon',  name: '섀도우 드래곤즈', style: '빅마켓', budget: 16500, maxBidRatio: 1.28, color: '#a855f7', badge: '🐉' },
    { id: 'ai_keep',    name: '레드 킵', style: '미드마켓', budget: 13000, maxBidRatio: 1.15, color: '#ef4444', badge: '🏰' },
    { id: 'ai_hawk',    name: '실버 호크스', style: '미드마켓', budget: 12000, maxBidRatio: 1.12, color: '#38bdf8', badge: '🦅' },
    { id: 'ai_wolf',    name: '아이언 울브즈', style: '스몰마켓', budget: 9500,  maxBidRatio: 1.02, color: '#94a3b8', badge: '🐺' }
  ];

  const POSITIONS = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'];

  const ROLES = {
    TANK:     { name: '탱커',   color: '#3b82f6', bg: 'bg-blue-500/20 text-blue-300 border-blue-500/40',     shape: 'shield',    icon: '🛡️' },
    BRUISER:  { name: '투사',   color: '#f97316', bg: 'bg-orange-500/20 text-orange-300 border-orange-500/40', shape: 'diamond',   icon: '🪓' },
    ASSASSIN: { name: '암살자', color: '#a855f7', bg: 'bg-purple-500/20 text-purple-300 border-purple-500/40', shape: 'dagger',    icon: '🗡️' },
    MARKSMAN: { name: '원딜',   color: '#eab308', bg: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40', shape: 'crosshair', icon: '🏹' },
    SUPPORT:  { name: '힐러',   color: '#22c55e', bg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', shape: 'cross',  icon: '💚' },
    MAGE:     { name: '메이지', color: '#06b6d4', bg: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',       shape: 'hexagon',  icon: '🔮' }
  };

  const TRAITS = [
    { name: '연습벌레', desc: '주간 훈련 성장 효율 +30%', growthBonus: 1.3 },
    { name: '클러치 플레이어', desc: '후반 한타 및 오브젝트 교전 능력 +8%', clutch: 1.08 },
    { name: '강철 멘탈', desc: '패배 시 컨디션 하락 폭 50% 감소', mental: true },
    { name: '라인전 괴물', desc: '초반 교전 공격력 +6%', early: 1.06 },
    { name: '오더의 신', desc: '팀 전체 판단력 및 시너지 효율 상승', shotcaller: true },
    { name: '다재다능', desc: '모스트 외 영웅 사용 시 숙련도 페널티 없음', flex: true },
    { name: '인기 스타', desc: '경기 승리 시 스폰서/관중 보너스 +150만원', star: 150 },
    { name: '대기만성', desc: '23세 이하 성장 속도 +25%', lateBloom: true }
  ];

  const MAPS = [
    {
      id: 'cursed',
      name: '저주받은 골짜기',
      icon: '◈',
      desc: '중앙 공물 3회 점령 시 15초간 적 포탑과 핵을 저주하여 마비시킵니다.'
    },
    {
      id: 'shrine',
      name: '불지옥 신단',
      icon: '🔥',
      desc: '중앙 신단에서 해골 수호병 15마리를 먼저 처치하면 거대 응징자 보스가 소환됩니다.'
    }
  ];

  // 20종 영웅: 개성 있는 SD 치비 파츠 + 고유 스킬/특성 트리
  const HEROES = [
    {
      id: 'valian', name: '발리안', role: 'TANK', style: '한타형', bestMap: '저주받은 골짜기',
      hp: 3150, atk: 128, aspd: 0.95, range: 46, spd: 82,
      passive: '철벽의 의지: 받는 피해 12% 감소',
      q: { name: '방패 돌진', desc: '전방으로 돌진해 적을 1.2초 기절시키고 180% 피해를 줍니다.' },
      r: { name: '불굴의 성채', desc: '주변 아군에게 최대 체력 25% 보호막을 부여합니다.' },
      talents: {
        lv4:  [{ n: '가시 갑옷', d: '피격 시 근접 적에게 피해 반사' }, { n: '돌격 강화', d: 'Q 기절 시간 +0.4초' }],
        lv7:  [{ n: '강철 심장', d: '최대 체력 +15%' }, { n: '선봉장', d: '이동 속도 +12%' }],
        lv10: [{ n: '절대 수호', d: '궁극기 보호막량 +35%' }, { n: '심판의 충격', d: '궁극기 발동 시 적 광역 둔화' }]
      },
      art: { skin:'#fde0c4', hair:'#3b82f6', outfit:'#1d4ed8', accent:'#facc15', head:'helm', weapon:'shield', cape:'#2563eb' }
    },
    {
      id: 'kraken', name: '크라켄', role: 'TANK', style: '한타형', bestMap: '불지옥 신단',
      hp: 3350, atk: 120, aspd: 0.85, range: 48, spd: 78,
      passive: '심해의 껍질: 체력 40% 이하 시 초당 2% 재생',
      q: { name: '해일 강타', desc: '주변 적을 1초간 띄우고 165% 피해를 줍니다.' },
      r: { name: '심연의 소용돌이', desc: '주변 적들을 끌어당겨 광역 260% 피해를 입힙니다.' },
      talents: {
        lv4:  [{ n: '산호 갑각', d: '방어력 +14%' }, { n: '거친 파도', d: 'Q 범위 +25%' }],
        lv7:  [{ n: '심해 재생', d: '패시브 회복량 2배' }, { n: '무거운 닻', d: '평타 적중 시 적 둔화' }],
        lv10: [{ n: '크라켄 각성', d: '궁극기 피해 +40%' }, { n: '바다의 장벽', d: '궁극기 시전 중 피해 50% 감소' }]
      },
      art: { skin:'#a7f3d0', hair:'#0f766e', outfit:'#0e7490', accent:'#38bdf8', head:'crown', weapon:'trident', cape:'#155e75' }
    },
    {
      id: 'titan', name: '타이탄', role: 'TANK', style: '운영형', bestMap: '저주받은 골짜기',
      hp: 3420, atk: 132, aspd: 0.82, range: 46, spd: 76,
      passive: '대지의 축복: 5초마다 최대 체력 8% 보호막 생성',
      q: { name: '지진 망치', desc: '지면을 내려쳐 190% 광역 피해를 줍니다.' },
      r: { name: '거신의 분노', desc: '6초간 거대화하여 체력 +30%, 공격력 +25% 증가.' },
      talents: {
        lv4:  [{ n: '바위 피부', d: '보호막량 +30%' }, { n: '균열 충격', d: 'Q 쿨타임 -1.2초' }],
        lv7:  [{ n: '대지 분쇄', d: '구조물 피해 +35%' }, { n: '부동 자세', d: '군중제어 지속시간 -40%' }],
        lv10: [{ n: '산맥의 왕', d: '궁극기 지속시간 +3초' }, { n: '운석 강하', d: '궁극기 발동 시 주변 적 기절' }]
      },
      art: { skin:'#e2e8f0', hair:'#64748b', outfit:'#475569', accent:'#fb923c', head:'visor', weapon:'hammer', cape:'#334155' }
    },
    {
      id: 'freya', name: '프레이야', role: 'BRUISER', style: '돌진형', bestMap: '불지옥 신단',
      hp: 2680, atk: 168, aspd: 1.08, range: 50, spd: 92,
      passive: '발키리의 투지: 적 처치 관여 시 체력 15% 회복',
      q: { name: '천둥 창격', desc: '돌진하며 관통 210% 피해를 입힙니다.' },
      r: { name: '발할라의 강림', desc: '목표 지점으로 도약해 광역 300% 피해와 1.2초 기절.' },
      talents: {
        lv4:  [{ n: '돌격 본능', d: '이동 속도 +10%' }, { n: '번개 창끝', d: 'Q 피해량 +20%' }],
        lv7:  [{ n: '흡혈의 날개', d: '평타 흡혈 +15%' }, { n: '전장의 여신', d: '주변 적 1명당 방어력 +4%' }],
        lv10: [{ n: '천공의 심판', d: '궁극기 기절 +0.5초' }, { n: '불사의 깃털', d: '궁극기 시전 시 20% 보호막' }]
      },
      art: { skin:'#ffe4cc', hair:'#fbbf24', outfit:'#b45309', accent:'#fef08a', head:'wings', weapon:'spear', cape:'#dc2626' }
    },
    {
      id: 'grommash', name: '그롬마쉬', role: 'BRUISER', style: '한타형', bestMap: '불지옥 신단',
      hp: 2820, atk: 175, aspd: 0.98, range: 48, spd: 88,
      passive: '광전사의 피: 잃은 체력 비례 공격 속도 최대 +40%',
      q: { name: '전투의 함성', desc: '주변 적에게 185% 피해를 주고 4초간 공격력 +20%.' },
      r: { name: '피의 소용돌이', desc: '회전하며 3초간 주변 적에게 초당 190% 광역 피해.' },
      talents: {
        lv4:  [{ n: '파괴의 도끼', d: '평타 피해 +12%' }, { n: '야성의 포효', d: 'Q 시전 시 체력 10% 회복' }],
        lv7:  [{ n: '불굴의 광기', d: '체력 30% 이하 피해 감소 20%' }, { n: '피의 갈증', d: '스킬 흡혈 +18%' }],
        lv10: [{ n: '학살의 회오리', d: '궁극기 피해 +30%' }, { n: '전쟁군주', d: '궁극기 중 이동 속도 +20%' }]
      },
      art: { skin:'#86efac', hair:'#1e293b', outfit:'#7f1d1d', accent:'#ef4444', head:'horns', weapon:'axe', cape:'#450a0a' }
    },
    {
      id: 'dracul', name: '드라큘', role: 'BRUISER', style: '운영형', bestMap: '저주받은 골짜기',
      hp: 2560, atk: 162, aspd: 1.05, range: 52, spd: 90,
      passive: '혈족의 갈증: 모든 피해의 22%만큼 체력 회복',
      q: { name: '핏빛 베기', desc: '전방 부채꼴로 195% 피해를 주고 크게 흡혈합니다.' },
      r: { name: '붉은 달의 계약', desc: '주변 적들의 생명력을 흡수해 270% 피해와 대량 회복.' },
      talents: {
        lv4:  [{ n: '진홍의 검', d: 'Q 흡혈률 +15%' }, { n: '밤의 장막', d: '최대 체력 +12%' }],
        lv7:  [{ n: '박쥐 군집', d: '피격 시 주변 적 지속 피해' }, { n: '불멸의 피', d: '회복량 +20%' }],
        lv10: [{ n: '혈월 강림', d: '궁극기 범위 +30%' }, { n: '영원한 밤', d: '궁극기 쿨타임 -25%' }]
      },
      art: { skin:'#f1f5f9', hair:'#111827', outfit:'#581c87', accent:'#e11d48', head:'vamp', weapon:'sword', cape:'#9f1239' }
    },
    {
      id: 'kain', name: '카인', role: 'ASSASSIN', style: '돌진형', bestMap: '저주받은 골짜기',
      hp: 1920, atk: 215, aspd: 1.28, range: 48, spd: 108,
      passive: '그림자 표식: 같은 대상 3회 타격 시 추가 120% 고정 피해',
      q: { name: '암영 습격', desc: '적 뒤로 순간이동해 235% 치명타 피해를 입힙니다.' },
      r: { name: '죽음의 꽃', desc: '대상을 5회 연속 베어 총 380% 폭딜을 가합니다.' },
      talents: {
        lv4:  [{ n: '예리한 단검', d: '공격력 +12%' }, { n: '어둠 걸음', d: 'Q 사용 후 2초 이속 +25%' }],
        lv7:  [{ n: '급소 찌르기', d: '치명타 확률 +20%' }, { n: '그림자 분신', d: '회피율 +12%' }],
        lv10: [{ n: '처형인의 낙인', d: '체력 35% 이하 적에게 궁극기 +35%' }, { n: '연쇄 암살', d: '처치 시 Q 쿨타임 초기화' }]
      },
      art: { skin:'#fde0c4', hair:'#312e81', outfit:'#1e1b4b', accent:'#c084fc', head:'hood', weapon:'dagger', cape:'#4c1d95' }
    },
    {
      id: 'zahir', name: '자히르', role: 'ASSASSIN', style: '돌진형', bestMap: '불지옥 신단',
      hp: 1980, atk: 205, aspd: 1.22, range: 54, spd: 105,
      passive: '모래폭풍: 스킬 사용 후 2초간 받는 피해 25% 감소',
      q: { name: '사막의 칼날', desc: '회전 베기로 주변 적에게 215% 피해를 줍니다.' },
      r: { name: '신기루 난무', desc: '전장을 가로지르며 적 3명에게 310% 연속 참격.' },
      talents: {
        lv4:  [{ n: '열사의 칼날', d: 'Q 피해 +18%' }, { n: '신속한 발놀림', d: '공격 속도 +15%' }],
        lv7:  [{ n: '황금 사막', d: '패시브 피해 감소 +10%' }, { n: '독바른 검', d: '공격 시 3초 지속 피해' }],
        lv10: [{ n: '폭풍의 검무', d: '궁극기 타격 대상 +1명' }, { n: '신기루 잔상', d: '궁극기 후 보호막 생성' }]
      },
      art: { skin:'#f3c99b', hair:'#0f172a', outfit:'#92400e', accent:'#fbbf24', head:'turban', weapon:'scimitar', cape:'#d97706' }
    },
    {
      id: 'nyx', name: '닉스', role: 'ASSASSIN', style: '운영형', bestMap: '저주받은 골짜기',
      hp: 1850, atk: 222, aspd: 1.32, range: 52, spd: 112,
      passive: '야행성: 첫 타격 시 항상 치명타(150%) 발동',
      q: { name: '심야의 일격', desc: '빠르게 찔러 240% 피해를 주고 1초간 둔화시킵니다.' },
      r: { name: '월식의 처형', desc: '체력이 가장 낮은 적에게 도약해 390% 암살 피해.' },
      talents: {
        lv4:  [{ n: '고양이 발걸음', d: '이동 속도 +12%' }, { n: '달빛 손톱', d: '공격 속도 +15%' }],
        lv7:  [{ n: '은밀한 사냥', d: 'Q 쿨타임 -1.2초' }, { n: '치명적 일격', d: '치명타 피해 +25%' }],
        lv10: [{ n: '완전 월식', d: '궁극기 피해 +30%' }, { n: '밤의 여왕', d: '궁극기 처치 시 체력 30% 회복' }]
      },
      art: { skin:'#ffe4e6', hair:'#ec4899', outfit:'#3b0764', accent:'#f472b6', head:'cat', weapon:'claw', cape:'#701a75' }
    },
    {
      id: 'sylvana', name: '실바나', role: 'MARKSMAN', style: '포킹형', bestMap: '저주받은 골짜기',
      hp: 1840, atk: 196, aspd: 1.30, range: 165, spd: 95,
      passive: '바람의 화살: 3회 공격마다 관통 화살 발사',
      q: { name: '일제 사격', desc: '전방에 화살 3발을 퍼뜨려 185% 피해를 줍니다.' },
      r: { name: '별빛 화살비', desc: '넓은 구역에 화살비를 내려 290% 광역 피해와 둔화.' },
      talents: {
        lv4:  [{ n: '정밀 조준', d: '사거리 +15%' }, { n: '속사 활시위', d: '공격 속도 +14%' }],
        lv7:  [{ n: '관통 화살촉', d: '방어력 무시 +18%' }, { n: '숲의 기민함', d: '이동 속도 +10%' }],
        lv10: [{ n: '유성우', d: '궁극기 피해 +35%' }, { n: '얼음 화살비', d: '궁극기 적중 시 1초 기절' }]
      },
      art: { skin:'#ffe4cc', hair:'#fde047', outfit:'#15803d', accent:'#4ade80', head:'leaf', weapon:'bow', cape:'#166534' }
    },
    {
      id: 'volt', name: '볼트', role: 'MARKSMAN', style: '한타형', bestMap: '불지옥 신단',
      hp: 1890, atk: 192, aspd: 1.38, range: 155, spd: 96,
      passive: '과전류: 공격할수록 공격 속도가 최대 +35% 누적',
      q: { name: '전자기 꿰뚫기', desc: '일직선 레이저로 210% 관통 피해를 줍니다.' },
      r: { name: '오버드라이브 캐논', desc: '초대형 플라즈마 포를 발사해 340% 폭발 피해.' },
      talents: {
        lv4:  [{ n: '고전압 탄환', d: '공격력 +12%' }, { n: '급속 충전', d: 'Q 쿨타임 -1초' }],
        lv7:  [{ n: '연쇄 번개', d: '평타가 주변 적 1명에게 40% 전이' }, { n: '추진 부스터', d: '이동 속도 +12%' }],
        lv10: [{ n: '기가 캐논', d: '궁극기 폭발 범위 +35%' }, { n: '무한 전력', d: '궁극기 후 5초 공속 +40%' }]
      },
      art: { skin:'#fde0c4', hair:'#38bdf8', outfit:'#1e293b', accent:'#facc15', head:'goggles', weapon:'gun', cape:'#0284c7' }
    },
    {
      id: 'galaxia', name: '갤럭시아', role: 'MARKSMAN', style: '포킹형', bestMap: '저주받은 골짜기',
      hp: 1790, atk: 204, aspd: 1.24, range: 175, spd: 94,
      passive: '성운의 탄환: 거리가 멀수록 피해 최대 +20% 증가',
      q: { name: '혜성 탄막', desc: '유도 별탄을 발사해 220% 피해를 줍니다.' },
      r: { name: '초신성 포격', desc: '지정 지점에 별을 떨어뜨려 350% 광역 피해.' },
      talents: {
        lv4:  [{ n: '장거리 조준', d: '사거리 +12%' }, { n: '성간 가속', d: '공격 속도 +15%' }],
        lv7:  [{ n: '중력 탄환', d: '평타 적중 시 적 둔화' }, { n: '별빛 방벽', d: '스킬 시전 시 소량 보호막' }],
        lv10: [{ n: '블랙홀 폭발', d: '궁극기 피해 +30%' }, { n: '쌍성계', d: '궁극기 쿨타임 -20%' }]
      },
      art: { skin:'#ffe4e6', hair:'#a855f7', outfit:'#1e1b4b', accent:'#38bdf8', head:'star', weapon:'rifle', cape:'#312e81' }
    },
    {
      id: 'corsair', name: '코르세어', role: 'MARKSMAN', style: '운영형', bestMap: '불지옥 신단',
      hp: 1950, atk: 198, aspd: 1.26, range: 150, spd: 98,
      passive: '약탈자: 오브젝트 및 구조물 공격 시 피해 +25%',
      q: { name: '화약통 폭파', desc: '폭탄을 던져 205% 광역 피해를 줍니다.' },
      r: { name: '함대 포격', desc: '전장에 대포 세례를 퍼부어 320% 광역 피해.' },
      talents: {
        lv4:  [{ n: '쌍권총', d: '공격 속도 +15%' }, { n: '화약 강화', d: 'Q 피해 +20%' }],
        lv7:  [{ n: '황금 탄환', d: '치명타 확률 +20%' }, { n: '럼주 한 잔', d: 'Q 사용 시 체력 8% 회복' }],
        lv10: [{ n: '대함대', d: '궁극기 피해 +35%' }, { n: '공성 전문가', d: '구조물 피해 추가 +30%' }]
      },
      art: { skin:'#f3c99b', hair:'#7c2d12', outfit:'#991b1b', accent:'#fbbf24', head:'pirate', weapon:'gun', cape:'#1e293b' }
    },
    {
      id: 'seraphine', name: '세라핀', role: 'SUPPORT', style: '한타형', bestMap: '저주받은 골짜기',
      hp: 2150, atk: 112, aspd: 1.02, range: 150, spd: 92,
      passive: '천사의 축복: 4초마다 체력이 가장 낮은 아군 치유',
      q: { name: '치유의 빛', desc: '아군 1명의 체력을 크게 회복시키고 정화합니다.' },
      r: { name: '성스러운 찬가', desc: '아군 전원의 체력을 대량 회복하고 보호막 부여.' },
      talents: {
        lv4:  [{ n: '자비의 손길', d: '치유량 +18%' }, { n: '빛의 날개', d: '이동 속도 +12%' }],
        lv7:  [{ n: '축복의 방패', d: '치유 대상 방어력 +15%' }, { n: '신속한 기도', d: 'Q 쿨타임 -1.2초' }],
        lv10: [{ n: '대천사의 은총', d: '궁극기 치유량 +35%' }, { n: '불굴의 성가', d: '궁극기 시 아군 공속 +25%' }]
      },
      art: { skin:'#fff1f2', hair:'#fef08a', outfit:'#f8fafc', accent:'#38bdf8', head:'halo', weapon:'staff', cape:'#60a5fa' }
    },
    {
      id: 'sylph', name: '실프', role: 'SUPPORT', style: '운영형', bestMap: '불지옥 신단',
      hp: 2060, atk: 118, aspd: 1.08, range: 155, spd: 98,
      passive: '숲의 숨결: 주변 아군 이동 속도 +10% 증가',
      q: { name: '생명의 씨앗', desc: '아군을 지속 회복시키고 공격 속도를 높입니다.' },
      r: { name: '세계수의 개화', desc: '넓은 구역의 아군을 4초간 대량 지속 치유.' },
      talents: {
        lv4:  [{ n: '요정의 가루', d: '치유량 +15%' }, { n: '바람의 노래', d: '패시브 이속 버프 +8%' }],
        lv7:  [{ n: '덩굴 속박', d: '평타 시 적 소폭 둔화' }, { n: '자연의 방벽', d: 'Q 대상 보호막 추가' }],
        lv10: [{ n: '만개한 숲', d: '궁극기 치유량 +30%' }, { n: '생명의 순환', d: '궁극기 쿨타임 -20%' }]
      },
      art: { skin:'#ffe4cc', hair:'#4ade80', outfit:'#16a34a', accent:'#fef08a', head:'flower', weapon:'wand', cape:'#86efac' }
    },
    {
      id: 'solaris', name: '솔라리스', role: 'SUPPORT', style: '돌진형', bestMap: '불지옥 신단',
      hp: 2450, atk: 126, aspd: 0.96, range: 90, spd: 90,
      passive: '태양의 갑옷: 치유 시 자신도 50% 동시 회복',
      q: { name: '태양의 섬광', desc: '아군을 치유하고 주변 적에게 140% 피해를 줍니다.' },
      r: { name: '여명의 심판', desc: '아군 전원 회복 및 주변 적 1.2초 기절.' },
      talents: {
        lv4:  [{ n: '황금 갑주', d: '최대 체력 +15%' }, { n: '눈부신 빛', d: 'Q 치유량 +18%' }],
        lv7:  [{ n: '태양열', d: '주변 적 지속 화상 피해' }, { n: '신성한 결의', d: '방어력 +12%' }],
        lv10: [{ n: '정오의 태양', d: '궁극기 기절 +0.5초' }, { n: '불멸의 여명', d: '궁극기 회복량 +35%' }]
      },
      art: { skin:'#fde0c4', hair:'#fb923c', outfit:'#ca8a04', accent:'#fef08a', head:'sun', weapon:'mace', cape:'#ea580c' }
    },
    {
      id: 'ignis', name: '이그니스', role: 'MAGE', style: '포킹형', bestMap: '불지옥 신단',
      hp: 1780, atk: 210, aspd: 1.02, range: 168, spd: 90,
      passive: '작열: 스킬 적중 시 3초간 최대 체력 5% 화상 피해',
      q: { name: '화염구 폭발', desc: '거대 화염구를 날려 235% 광역 피해를 줍니다.' },
      r: { name: '메테오 스톰', desc: '하늘에서 운석을 떨어뜨려 380% 초대형 광역 피해.' },
      talents: {
        lv4:  [{ n: '불씨 증폭', d: '스킬 피해 +15%' }, { n: '화염 가속', d: 'Q 쿨타임 -1초' }],
        lv7:  [{ n: '연쇄 발화', d: '화상 피해 +40%' }, { n: '불꽃 보호막', d: '스킬 사용 시 소량 보호막' }],
        lv10: [{ n: '종말의 운석', d: '궁극기 피해 +35%' }, { n: '불바다', d: '궁극기 범위 +30%' }]
      },
      art: { skin:'#ffe4cc', hair:'#ef4444', outfit:'#991b1b', accent:'#fbbf24', head:'witch', weapon:'staff', cape:'#dc2626' }
    },
    {
      id: 'glacia', name: '글라시아', role: 'MAGE', style: '한타형', bestMap: '저주받은 골짜기',
      hp: 1840, atk: 196, aspd: 1.04, range: 162, spd: 90,
      passive: '서리 한기: 모든 스킬이 적을 2초간 둔화시킵니다.',
      q: { name: '빙결 창', desc: '얼음 창을 던져 220% 피해와 0.8초 빙결(기절).' },
      r: { name: '절대 영도', desc: '눈보라를 소환해 320% 광역 피해와 1.4초 빙결.' },
      talents: {
        lv4:  [{ n: '만년설', d: '스킬 피해 +14%' }, { n: '서리 갑옷', d: '방어력 +15%' }],
        lv7:  [{ n: '동상 파쇄', d: '둔화된 적에게 피해 +20%' }, { n: '차가운 집중', d: 'Q 쿨타임 -1.2초' }],
        lv10: [{ n: '빙하기', d: '궁극기 빙결 +0.5초' }, { n: '얼음 여왕', d: '궁극기 피해 +30%' }]
      },
      art: { skin:'#f0f9ff', hair:'#bae6fd', outfit:'#0284c7', accent:'#e0f2fe', head:'tiara', weapon:'orb', cape:'#0369a1' }
    },
    {
      id: 'malakor', name: '말라코르', role: 'MAGE', style: '운영형', bestMap: '저주받은 골짜기',
      hp: 1920, atk: 204, aspd: 1.00, range: 158, spd: 88,
      passive: '영혼 수확: 적 처치 관여 시 공격력 영구 +3%',
      q: { name: '저주의 구체', desc: '어둠 구체를 날려 225% 피해를 주고 방어력을 깎습니다.' },
      r: { name: '심연의 파멸', desc: '저주의 마법진을 폭발시켜 360% 광역 피해.' },
      talents: {
        lv4:  [{ n: '금단의 서', d: '스킬 피해 +15%' }, { n: '영혼 흡수', d: '스킬 흡혈 +15%' }],
        lv7:  [{ n: '부식의 저주', d: '방어력 감소 효과 강화' }, { n: '어둠의 계약', d: '최대 체력 +12%' }],
        lv10: [{ n: '지옥문 개방', d: '궁극기 피해 +35%' }, { n: '영혼 폭주', d: '궁극기 쿨타임 -20%' }]
      },
      art: { skin:'#e9d5ff', hair:'#4c1d95', outfit:'#2e1065', accent:'#a855f7', head:'demon', weapon:'scythe', cape:'#581c87' }
    },
    {
      id: 'chronos', name: '크로노스', role: 'MAGE', style: '포킹형', bestMap: '저주받은 골짜기',
      hp: 1860, atk: 198, aspd: 1.06, range: 165, spd: 94,
      passive: '시간 가속: 모든 스킬 쿨타임 15% 단축',
      q: { name: '모래시계 파동', desc: '시간 파동으로 215% 피해를 주고 적 공속을 낮춥니다.' },
      r: { name: '시간 정지장', desc: '적들을 1.5초간 정지시키고 310% 광역 피해.' },
      talents: {
        lv4:  [{ n: '시공 왜곡', d: '스킬 피해 +14%' }, { n: '빠른 태엽', d: '쿨타임 추가 -8%' }],
        lv7:  [{ n: '시간 역행', d: '치명 피해 시 체력 15% 복구' }, { n: '가속 지대', d: '주변 아군 공속 +10%' }],
        lv10: [{ n: '영원의 시계', d: '궁극기 정지 +0.5초' }, { n: '차원 붕괴', d: '궁극기 피해 +35%' }]
      },
      art: { skin:'#fef3c7', hair:'#f8fafc', outfit:'#1d4ed8', accent:'#fbbf24', head:'wizard', weapon:'orb', cape:'#1e3a8a' }
    }
  ];

  window.GAME_DATA = {
    PRO_NAMES,
    AI_TEAMS,
    POSITIONS,
    ROLES,
    TRAITS,
    MAPS,
    HEROES,
    HERO_MAP: Object.fromEntries(HEROES.map(h => [h.id, h]))
  };

  // 고해상도 20종 치비 도트 스프라이트 시트 로더 (sprites.png 5x4, 128x128 셀 + 로딩 전 폴백)
  const SpriteEngine = {
    canvases: {},
    dataUrls: {},
    fallbackUrls: {},
    isSheetLoaded: false,

    init() {
      HEROES.forEach(h => {
        const c = this.buildChibiCanvas(h);
        const url = c.toDataURL();
        this.canvases[h.id] = c;
        this.dataUrls[h.id] = url;
        this.fallbackUrls[url] = h.id;
      });
      this.loadSpriteSheet();
    },

    loadSpriteSheet() {
      const img = new Image();
      img.onload = () => {
        const cols = 5, rows = 4;
        const cw = Math.floor(img.width / cols);
        const ch = Math.floor(img.height / rows);
        if (cw < 16 || ch < 16) return;

        HEROES.forEach((h, idx) => {
          const c = document.createElement('canvas');
          c.width = cw;
          c.height = ch;
          const ctx = c.getContext('2d');
          ctx.clearRect(0, 0, cw, ch);
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          ctx.drawImage(img, col * cw, row * ch, cw, ch, 0, 0, cw, ch);
          this.canvases[h.id] = c;
          this.dataUrls[h.id] = c.toDataURL('image/png');
        });

        this.isSheetLoaded = true;

        // 고해상도 스프라이트 축소 시 외곽선이 매끈하게 보이도록 .pixel-art 보정
        if (!document.getElementById('chibi-sprite-style')) {
          const st = document.createElement('style');
          st.id = 'chibi-sprite-style';
          st.textContent = '.pixel-art { image-rendering: auto !important; object-fit: contain; }';
          document.head.appendChild(st);
        }

        // 이미 화면에 그려진 폴백 <img> 태그들을 스크롤 점프 없이 즉시 교체
        document.querySelectorAll('img').forEach(el => {
          const hid = this.fallbackUrls[el.src];
          if (hid && this.dataUrls[hid]) {
            el.src = this.dataUrls[hid];
          }
        });
      };
      img.src = './sprites.png?v=2';
    },

    getCanvas(heroId) {
      return this.canvases[heroId] || this.canvases[HEROES[0].id];
    },

    getUrl(heroId) {
      return this.dataUrls[heroId] || this.dataUrls[HEROES[0].id];
    },

    buildChibiCanvas(hero) {
      const c = document.createElement('canvas');
      c.width = 16;
      c.height = 16;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      const a = hero.art;
      const px = (x, y, col, w = 1, h = 1) => {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, w, h);
      };

      const outline = '#111827';

      // 1. 망토 / 날개 (뒤 레이어)
      if (a.head === 'wings' || a.head === 'halo') {
        px(1, 7, '#f8fafc', 2, 4);
        px(13, 7, '#f8fafc', 2, 4);
        px(2, 6, '#e2e8f0', 1, 2);
        px(13, 6, '#e2e8f0', 1, 2);
      } else {
        px(3, 10, a.cape, 10, 5);
        px(2, 11, outline, 1, 4);
        px(13, 11, outline, 1, 4);
      }

      // 2. 몸통 (치비 비율: 작은 몸)
      px(5, 10, a.outfit, 6, 4);
      px(6, 10, a.accent, 4, 1); // 깃/벨트 포인트
      px(7, 11, a.accent, 2, 2); // 가슴 문양
      // 발
      px(5, 14, outline, 2, 2);
      px(9, 14, outline, 2, 2);
      px(5, 14, a.accent, 2, 1);
      px(9, 14, a.accent, 2, 1);

      // 3. 머리 외곽선 + 얼굴 (치비 비율: 큰 머리 8x7)
      px(4, 3, outline, 8, 7);
      px(3, 4, outline, 10, 5);
      px(4, 4, a.skin, 8, 5);
      px(5, 3, a.skin, 6, 1);
      px(5, 9, a.skin, 6, 1);

      // 4. 머리카락 기본
      px(4, 3, a.hair, 8, 2);
      px(3, 4, a.hair, 2, 3);
      px(11, 4, a.hair, 2, 3);
      px(5, 2, a.hair, 6, 1);

      // 5. 반짝이는 귀여운 눈 + 핑크 볼터치
      px(5, 6, '#0f172a', 2, 2);
      px(9, 6, '#0f172a', 2, 2);
      px(5, 6, '#ffffff', 1, 1); // 왼쪽 눈 하이라이트
      px(9, 6, '#ffffff', 1, 1); // 오른쪽 눈 하이라이트
      px(4, 8, '#fda4af', 1, 1); // 볼터치
      px(11, 8, '#fda4af', 1, 1);

      // 6. 영웅별 개성 머리장식 (headgear)
      switch (a.head) {
        case 'helm':
          px(4, 2, '#93c5fd', 8, 3);
          px(7, 1, a.accent, 2, 3);
          px(3, 4, '#60a5fa', 1, 4);
          px(12, 4, '#60a5fa', 1, 4);
          break;
        case 'crown':
          px(4, 1, a.accent, 1, 2);
          px(7, 0, a.accent, 2, 3);
          px(11, 1, a.accent, 1, 2);
          px(4, 2, a.accent, 8, 1);
          break;
        case 'visor':
          px(4, 2, '#94a3b8', 8, 3);
          px(5, 5, a.accent, 6, 1);
          break;
        case 'wings':
          px(2, 2, '#fef08a', 2, 2);
          px(12, 2, '#fef08a', 2, 2);
          px(4, 2, a.accent, 8, 1);
          break;
        case 'horns':
          px(2, 1, '#fef3c7', 2, 3);
          px(12, 1, '#fef3c7', 2, 3);
          px(3, 3, '#fde68a', 1, 1);
          px(12, 3, '#fde68a', 1, 1);
          break;
        case 'vamp':
          px(3, 8, a.accent, 2, 2);
          px(11, 8, a.accent, 2, 2);
          px(5, 2, '#111827', 6, 2);
          px(7, 3, a.accent, 2, 1);
          break;
        case 'hood':
          px(3, 2, a.outfit, 10, 3);
          px(2, 4, a.outfit, 2, 5);
          px(12, 4, a.outfit, 2, 5);
          px(5, 1, a.accent, 6, 1);
          break;
        case 'turban':
          px(3, 1, '#fef3c7', 10, 3);
          px(7, 2, '#ef4444', 2, 2);
          break;
        case 'cat':
          px(3, 1, a.hair, 2, 2);
          px(11, 1, a.hair, 2, 2);
          px(4, 2, '#fbcfe8', 1, 1);
          px(11, 2, '#fbcfe8', 1, 1);
          break;
        case 'leaf':
          px(3, 2, '#4ade80', 10, 1);
          px(2, 1, '#22c55e', 2, 2);
          px(12, 1, '#22c55e', 2, 2);
          break;
        case 'goggles':
          px(4, 3, '#334155', 8, 2);
          px(5, 3, '#facc15', 2, 2);
          px(9, 3, '#facc15', 2, 2);
          break;
        case 'star':
          px(7, 0, '#fef08a', 2, 3);
          px(6, 1, '#38bdf8', 4, 1);
          break;
        case 'pirate':
          px(2, 2, '#1e293b', 12, 2);
          px(4, 0, '#1e293b', 8, 2);
          px(7, 1, '#f8fafc', 2, 1);
          break;
        case 'halo':
          px(5, 0, '#fef08a', 6, 1);
          px(4, 1, '#fde047', 1, 1);
          px(11, 1, '#fde047', 1, 1);
          break;
        case 'flower':
          px(4, 1, '#f472b6', 2, 2);
          px(10, 1, '#f472b6', 2, 2);
          px(7, 1, '#fef08a', 2, 2);
          break;
        case 'sun':
          px(7, 0, '#fde047', 2, 2);
          px(3, 1, '#fb923c', 2, 2);
          px(11, 1, '#fb923c', 2, 2);
          px(4, 2, '#facc15', 8, 1);
          break;
        case 'witch':
          px(2, 3, '#7f1d1d', 12, 1);
          px(4, 1, '#991b1b', 8, 2);
          px(6, 0, '#ef4444', 4, 1);
          px(4, 2, a.accent, 8, 1);
          break;
        case 'tiara':
          px(5, 1, '#e0f2fe', 6, 2);
          px(7, 0, '#38bdf8', 2, 2);
          break;
        case 'demon':
          px(3, 0, '#a855f7', 2, 3);
          px(11, 0, '#a855f7', 2, 3);
          break;
        case 'wizard':
          px(2, 3, '#1e3a8a', 12, 1);
          px(4, 1, '#1d4ed8', 8, 2);
          px(7, 0, '#fbbf24', 2, 2);
          break;
      }

      // 7. 영웅별 대표 무기 (우측/좌측 손)
      switch (a.weapon) {
        case 'shield':
          px(1, 9, '#1d4ed8', 4, 5);
          px(2, 10, a.accent, 2, 3);
          px(12, 8, '#e2e8f0', 2, 5);
          break;
        case 'trident':
          px(13, 4, '#38bdf8', 1, 11);
          px(12, 3, '#7dd3fc', 3, 2);
          px(12, 2, '#bae6fd', 1, 1);
          px(14, 2, '#bae6fd', 1, 1);
          break;
        case 'hammer':
          px(13, 6, '#94a3b8', 1, 8);
          px(11, 5, '#fb923c', 4, 3);
          break;
        case 'spear':
          px(13, 3, '#fef08a', 1, 12);
          px(12, 2, '#ffffff', 3, 2);
          break;
        case 'axe':
          px(13, 5, '#78350f', 1, 9);
          px(11, 5, '#cbd5e1', 4, 4);
          px(14, 6, '#ef4444', 1, 2);
          break;
        case 'sword':
          px(13, 5, '#e2e8f0', 2, 7);
          px(12, 11, a.accent, 4, 1);
          break;
        case 'dagger':
          px(1, 10, '#c084fc', 2, 4);
          px(13, 10, '#c084fc', 2, 4);
          break;
        case 'scimitar':
          px(13, 6, '#fbbf24', 2, 6);
          px(14, 5, '#fef08a', 1, 2);
          break;
        case 'claw':
          px(1, 11, '#f472b6', 2, 3);
          px(13, 11, '#f472b6', 2, 3);
          break;
        case 'bow':
          px(13, 6, '#a16207', 2, 8);
          px(12, 7, '#fef08a', 1, 6);
          break;
        case 'gun':
        case 'rifle':
          px(11, 10, '#334155', 4, 2);
          px(14, 10, a.accent, 2, 1);
          break;
        case 'staff':
        case 'wand':
          px(13, 5, '#78350f', 1, 10);
          px(12, 3, a.accent, 3, 3);
          px(13, 4, '#ffffff', 1, 1);
          break;
        case 'mace':
          px(13, 7, '#b45309', 1, 7);
          px(12, 5, '#fef08a', 3, 3);
          break;
        case 'orb':
          px(12, 8, a.accent, 3, 3);
          px(13, 9, '#ffffff', 1, 1);
          break;
        case 'scythe':
          px(13, 4, '#4c1d95', 1, 11);
          px(10, 3, '#c084fc', 5, 2);
          px(10, 5, '#a855f7', 2, 1);
          break;
      }

      return c;
    }
  };

  SpriteEngine.init();
  window.SpriteEngine = SpriteEngine;
})();

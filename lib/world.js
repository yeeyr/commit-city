// 나날시의 규칙. 사이트(브라우저)와 scripts/grow.js(Node)가 같이 씀.
// 같은 씨앗, 같은 날 번호면 언제 돌려도 같은 블록이 나옴.

export const CITY_NAME = '나날시';
export const SEED = 1998_0619;

// ── 난수 ─────────────────────────────────────────────
export function hash(...parts) {
  let h = 2166136261 >>> 0;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= 0x2f;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rng(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  return r;
}

// ── 땅 ───────────────────────────────────────────────
// 블록 좌표 (x, y). y가 커질수록 남쪽(바다 쪽).
export function coastY(x) {
  return Math.round(6.5 + 1.7 * Math.sin(x * 0.27 + 0.9) + 0.9 * Math.sin(x * 0.61 + 2.1));
}
export function riverX(y) {
  return Math.round(4.2 + 2.1 * Math.sin(y * 0.29 + 1.3) + 1.1 * Math.sin(y * 0.77 + 0.4));
}
export function terrain(x, y) {
  const cy = coastY(x);
  if (y >= cy) return y - cy === 0 ? 'shore' : 'sea';
  const a = riverX(y), b = riverX(y - 1);
  if (x >= Math.min(a, b) && x <= Math.max(a, b)) return 'river';
  const e = Math.sin(x * 0.43 + 0.7) * Math.cos(y * 0.37 + 1.9) + 0.55 * Math.sin((x - y) * 0.23 + 0.3);
  if (e > 1.05 && y < cy - 2) return 'hill';
  return 'land';
}
export const key = (x, y) => x + ',' + y;

// ── 이름 재료 ────────────────────────────────────────
const STREET_WORDS = [
  '느티', '물안개', '등불', '종이배', '비둘기', '소금', '모래톱', '은행잎', '창틀', '굴뚝',
  '빨랫줄', '자전거', '우체통', '단풍', '살구', '버들', '돌담', '바람개비', '연필', '뜨개',
  '나팔꽃', '오솔', '해바라기', '반딧불', '수수', '조약돌', '함석', '다락', '새벽', '노을',
  '가로등', '물레', '도토리', '찻잔', '등대', '파도', '갈매기', '징검다리', '참새', '모과',
  '대추', '골무', '풍경', '구름다리', '솔방울', '이끼', '앵두', '목화', '실타래', '항아리',
  '부엉이', '박하', '쪽배', '연못', '물푸레', '은하', '사다리', '종달새', '감나무', '벽돌',
];
const DISTRICT_WORDS = [
  '첫마을', '강가', '윗말', '아랫말', '솔밭', '모래내', '바깥', '새터', '돌모루', '갯벌',
  '안골', '배나무', '연꽃', '장터', '샘골', '고개', '양지', '음지', '물방아', '두레',
  '언덕', '나루', '포구', '숲정이', '달맞이', '해오름', '별바라기', '가마골', '꽃밭', '버드내',
];
const SHOP_WORDS = [
  '단골', '둥근', '별빛', '모퉁이', '오늘', '반달', '새벽', '느린', '골목', '작은',
  '노란', '파란', '두번째', '한결', '다정', '나란히', '동그라미', '옛날', '하루', '맞은편',
  '구석', '첫눈', '보름', '소나기', '여름', '봄날', '밤늦은', '일요일', '꼬마', '셋째',
];
const SHOP_KINDS = [
  '세탁소', '빵집', '철물점', '문구점', '국숫집', '책방', '꽃집', '사진관', '이발소', '수선집',
  '만둣집', '다방', '오락실', '우산가게', '시계방', '레코드가게', '떡집', '분식집', '안경점', '열쇠집',
  '자전거포', '양복점', '반찬가게', '방앗간', '찻집', '비디오가게', '화방', '구둣방',
];
const BRIDGE_WORDS = ['첫', '돌', '무지개', '느린', '외나무', '두근', '저녁', '쇠', '흰', '나무', '달빛', '아치'];
const PIER_WORDS = ['첫', '갈매기', '소금', '저녁', '북쪽', '고깃배', '등불', '남쪽', '안개', '닻'];

// 랜드마크: 한 번씩만 생김
export const LANDMARKS = {
  hall:     { name: '시청', shape: 'hall', h: 4 },
  market:   { name: '시장', shape: 'wide', h: 1 },
  school:   { name: '학교', shape: 'wide', h: 3 },
  library:  { name: '도서관', shape: 'dome', h: 3 },
  post:     { name: '우체국', shape: 'hall', h: 2 },
  fire:     { name: '소방서', shape: 'tower', h: 5 },
  theater:  { name: '극장', shape: 'dome', h: 3 },
  bath:     { name: '목욕탕', shape: 'chimney', h: 2 },
  clock:    { name: '시계탑', shape: 'tower', h: 9 },
  station:  { name: '기차역', shape: 'wide', h: 2, need: 22 },
  hospital: { name: '병원', shape: 'hall', h: 5, need: 12 },
  museum:   { name: '박물관', shape: 'dome', h: 3, need: 30 },
  stadium:  { name: '운동장', shape: 'field', h: 0, need: 40 },
  lighthouse: { name: '등대', shape: 'tower', h: 8, on: 'shore' },
  lookout:  { name: '전망대', shape: 'tower', h: 6, on: 'hill' },
  observatory: { name: '천문대', shape: 'dome', h: 3, on: 'hill', need: 25 },
};

// 집 등 이름 없는 것의 한국어 이름
export const KIND_LABEL = {
  house: '집', apt: '아파트', shop: '가게', office: '사무소', tree: '나무', field: '텃밭',
  plaza: '광장', ware: '창고', boat: '배', landmark: '', empty: '공터',
};

// ── 하루 짓기 ────────────────────────────────────────
// data.days: [{ day, date, weather, block, changes, line, pop, district? }]
// 상태를 처음부터 다시 쌓음.
export function replay(days, uptoDay = Infinity) {
  const st = {
    cells: new Map(), blocks: [], districts: [], used: new Set(), landmarks: new Set(),
    pop: 0, day: 0, lastSnowDate: null, firstSnowSeason: new Set(),
  };
  for (const d of days) {
    if (d.day > uptoDay) break;
    applyDay(st, d);
  }
  return st;
}

export function applyDay(st, d) {
  st.day = d.day;
  if (d.district) { st.districts.push(d.district); st.used.add(d.district.name); }
  if (d.block) {
    const b = structuredCloneLite(d.block);
    b.day = d.day;
    st.cells.set(key(b.x, b.y), b);
    st.blocks.push(b);
    st.used.add(b.street);
    if (b.name) st.used.add(b.name);
    for (const l of b.lots) {
      if (l.lm) st.landmarks.add(l.lm);
      if (l.n) st.used.add(l.n);
    }
  }
  for (const c of d.changes || []) {
    const b = st.blocks[c.b - 1];
    if (!b) continue;
    b.lots[c.l] = { ...c.lot, since: d.day };
    if (c.lot.n) st.used.add(c.lot.n);
  }
  if (d.weather === '눈') st.lastSnowDate = d.date;
  st.pop = d.pop;
}

function structuredCloneLite(o) { return JSON.parse(JSON.stringify(o)); }

export function population(blocks) {
  let p = 0;
  for (const b of blocks) for (const l of b.lots) {
    if (l.t === 'house') p += 2 + l.h * 2;
    else if (l.t === 'apt') p += l.h * 6;
    else if (l.t === 'shop') p += 2 + (l.h - 1) * 2;
    else if (l.t === 'office') p += l.h;
  }
  return p;
}

function season(date) {
  const m = +date.slice(5, 7);
  if (m === 12 || m <= 2) return 'winter';
  if (m <= 5) return 'spring';
  if (m <= 8) return 'summer';
  return 'autumn';
}
export { season };

const WEATHER = {
  winter: [['맑음', 5], ['흐림', 3], ['눈', 2.2], ['바람', 1.5], ['진눈깨비', 0.8]],
  spring: [['맑음', 5], ['흐림', 2], ['봄비', 2], ['황사', 0.7], ['꽃샘추위', 0.8]],
  summer: [['맑음', 4], ['무더위', 2.5], ['소나기', 2], ['장맛비', 1.5], ['흐림', 1.5]],
  autumn: [['맑음', 6], ['흐림', 2], ['가을비', 1.5], ['안개', 1.2], ['바람', 1.2]],
};
function weighted(r, list) {
  const tot = list.reduce((s, [, w]) => s + w, 0);
  let x = r() * tot;
  for (const [v, w] of list) { x -= w; if (x <= 0) return v; }
  return list[list.length - 1][0];
}

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function pickName(r, make, used) {
  for (let i = 0; i < 80; i++) {
    const n = make();
    if (!used.has(n)) { used.add(n); return n; }
  }
  // 다 썼으면 가게는 'n호점', 나머지는 '새', '윗', '아랫'을 붙이고, 그래도 겹치면 숫자
  const probe = make();
  if (/ [가-힣]+$/.test(probe) && !/부두$/.test(probe)) {
    for (let k = 2; ; k++) {
      const n = `${make()} ${k}호점`;
      if (!used.has(n)) { used.add(n); return n; }
    }
  }
  for (const pre of ['새', '윗', '아랫', '큰', '작은', '옛']) {
    const n = pre + make();
    if (!used.has(n)) { used.add(n); return n; }
  }
  let k = 2;
  const base = make();
  while (used.has(base.replace(/(길|로|동|다리| 부두)$/, k + '$1'))) k++;
  const n = base.replace(/(길|로|동|다리| 부두)$/, k + '$1');
  used.add(n);
  return n;
}

const streetName = (r) => () => r.pick(STREET_WORDS) + r.pick(['길', '길', '길', '로', '로', '골목']);
const OWNERS = ['영희네', '철수네', '순자네', '덕구네', '말순이네', '봉수네', '옥이네', '춘자네', '명수네', '복남이네',
  '정애네', '만식이네', '금순이네', '용팔이네', '숙자네', '길동이네', '현이네', '보람이네', '다솜이네', '하늘이네'];
const shopName = (r) => () => (r.chance(0.6) ? r.pick(SHOP_WORDS) : r.pick(OWNERS)) + ' ' + r.pick(SHOP_KINDS);

function josa(word, a, b) {
  // 받침 있으면 a, 없으면 b (예: 이/가, 은/는, 을/를)
  const c = word.charCodeAt(word.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return word + b;
  return word + (((c - 0xac00) % 28) ? a : b);
}
export { josa };
function ro(word) {
  const c = word.charCodeAt(word.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return word + '로';
  const jong = (c - 0xac00) % 28;
  return word + (jong === 0 || jong === 8 ? '로' : '으로');
}

// 하루치 새 기록을 만듦. st는 replay로 얻은 어제까지의 상태.
export function growDay(st, date, opts = {}) {
  const protect = opts.protect || new Set();
  const day = st.day + 1;
  const r = rng(hash(SEED, 'day', day));
  const used = new Set(st.used);
  const sea = season(date);
  const weather = weighted(r, WEATHER[sea]);
  const out = { day, date, weather, block: null, changes: [], line: '', pop: 0 };

  // 1) 어디에 지을지
  let x = 0, y = 0;
  if (st.blocks.length) {
    const cand = new Map();
    for (const b of st.blocks) {
      for (const [dx, dy] of N4) {
        const nx = b.x + dx, ny = b.y + dy, k = key(nx, ny);
        if (st.cells.has(k) || cand.has(k)) continue;
        const t = terrain(nx, ny);
        if (t === 'sea') continue;
        if (t === 'shore' && st.cells.get(key(b.x, b.y)).kind === 'pier') continue; // 부두에서 또 바다로는 X
        let n = 0;
        for (const [ex, ey] of N4) if (st.cells.has(key(nx + ex, ny + ey))) n++;
        const dist = Math.hypot(nx, ny * 1.1);
        let w = 1 / (1 + 0.2 * dist);
        w *= 1 + 0.9 * (n - 1);
        if (t === 'river') w *= 0.22;
        if (t === 'shore') w *= 0.14;
        if (t === 'hill') w *= 0.55;
        cand.set(k, { x: nx, y: ny, w, t, n });
      }
    }
    const list = [...cand.values()].sort((a, b) => a.y - b.y || a.x - b.x);
    let tot = list.reduce((s, c) => s + c.w, 0);
    let p = r() * tot;
    let pick = list[0];
    for (const c of list) { p -= c.w; if (p <= 0) { pick = c; break; } }
    x = pick.x; y = pick.y;
  }
  const t = terrain(x, y);
  const kind = t === 'river' ? 'bridge' : t === 'shore' ? 'pier' : t === 'hill' ? 'hill' : 'town';
  const dist = Math.hypot(x, y);

  // 2) 동네
  let district = null;
  let best = null, bestD = 1e9;
  for (const d of st.districts) {
    const dd = Math.hypot(d.x - x, d.y - y);
    if (dd < bestD) { bestD = dd; best = d; }
  }
  if (!best || (bestD > 3.2 && kind !== 'bridge') || (bestD > 2.4 && st.blocks.length > 8 && r.chance(0.18) && kind === 'town')) {
    const name = st.districts.length === 0 ? '첫마을동' : pickName(r, () => r.pick(DISTRICT_WORDS.slice(1)) + '동', used);
    district = { id: st.districts.length + 1, name, x, y, day };
    out.district = district;
    best = district;
  }

  // 3) 길 이름
  let street = null;
  const sameDistrictNeighbors = [];
  for (const [dx, dy] of N4) {
    const nb = st.cells.get(key(x + dx, y + dy));
    if (nb && nb.district === best.id && nb.kind !== 'bridge' && nb.kind !== 'pier') sameDistrictNeighbors.push(nb);
  }
  let reused = false;
  if (sameDistrictNeighbors.length && r.chance(0.5) && kind !== 'bridge' && kind !== 'pier') {
    street = r.pick(sameDistrictNeighbors).street;
    reused = true;
  } else {
    street = pickName(r, streetName(r), used);
  }

  // 4) 땅 위의 것들 (3x3)
  const lots = [];
  const urban = Math.max(0, 1 - dist / 10) * 0.55 + r() * 0.22 + Math.min(0.45, st.blocks.length / 260);
  let name = null;
  const remaining = Object.entries(LANDMARKS).filter(([id, L]) =>
    !st.landmarks.has(id) && (L.need || 0) <= st.blocks.length &&
    (L.on ? L.on === t : (kind === 'town')));

  if (kind === 'bridge') {
    name = pickName(r, () => r.pick(BRIDGE_WORDS) + '다리', used);
  } else if (kind === 'pier') {
    name = pickName(r, () => r.pick(PIER_WORDS) + ' 부두', used);
    for (let i = 0; i < 9; i++) {
      const roll = r();
      if (roll < 0.35) lots.push({ t: 'ware', h: r.int(1, 2), c: r.int(0, 3) });
      else if (roll < 0.62) lots.push({ t: 'boat', h: 0, c: r.int(0, 4) });
      else lots.push({ t: 'empty', h: 0 });
    }
  } else {
    for (let i = 0; i < 9; i++) {
      const roll = r();
      let lot;
      if (kind === 'hill') {
        if (roll < 0.5) lot = { t: 'tree', h: 0, c: r.int(0, 3) };
        else if (roll < 0.62) lot = { t: 'field', h: 0, c: r.int(0, 2) };
        else lot = { t: 'house', h: r.int(1, 2), c: r.int(0, 7) };
      } else if (i === 4 && r.chance(0.16)) {
        lot = { t: 'plaza', h: 0, c: 0 };
      } else if (roll < 0.13) {
        lot = { t: 'tree', h: 0, c: r.int(0, 3) };
      } else if (urban > 0.75) {
        const q = r();
        if (q < 0.45) lot = { t: 'apt', h: r.int(4, 7) + (urban > 0.95 ? 2 : 0), c: r.int(0, 5) };
        else if (q < 0.75) lot = { t: 'office', h: r.int(3, 6), c: r.int(0, 4) };
        else lot = { t: 'shop', h: r.int(2, 3), c: r.int(0, 6) };
      } else if (urban > 0.42) {
        const q = r();
        if (q < 0.4) lot = { t: 'shop', h: r.int(1, 3), c: r.int(0, 6) };
        else if (q < 0.8) lot = { t: 'house', h: r.int(1, 3), c: r.int(0, 7) };
        else lot = { t: 'apt', h: r.int(3, 5), c: r.int(0, 5) };
      } else {
        const q = r();
        if (q < 0.62) lot = { t: 'house', h: r.int(1, 2), c: r.int(0, 7) };
        else if (q < 0.78) lot = { t: 'field', h: 0, c: r.int(0, 2) };
        else if (q < 0.9) lot = { t: 'shop', h: r.int(1, 2), c: r.int(0, 6) };
        else lot = { t: 'tree', h: 0, c: r.int(0, 3) };
      }
      lots.push(lot);
    }
  }
  // 가게 이름
  for (const l of lots) if (l.t === 'shop') l.n = pickName(r, shopName(r), used);

  // 랜드마크
  let landmark = null;
  if (kind !== 'bridge') {
    let lmId = null;
    if (day === 1) lmId = 'hall';
    else if (day >= 4 && remaining.length && (r.chance(kind === 'town' ? 0.13 : 0.5))) lmId = r.pick(remaining)[0];
    if (lmId) {
      const L = LANDMARKS[lmId];
      const slot = kind === 'pier' ? r.pick([0, 2, 6, 8]) : 4;
      landmark = { t: 'landmark', lm: lmId, shape: L.shape, h: L.h, n: CITY_NAME.slice(0, 2) + ' ' + L.name, c: r.int(0, 3) };
      if (lmId === 'hall') landmark.n = CITY_NAME.slice(0, 2) + '시청';
      lots[slot] = landmark;
    }
  }

  const block = { x, y, kind, district: best.id, street, lots };
  if (name) block.name = name;
  out.block = block;

  // 5) 예전 블록이 조금 변함
  const blocksAfter = [...st.blocks];
  const changeLines = [];
  if (st.blocks.length > 3 && r.chance(0.42)) {
    const olds = st.blocks.filter((b) => b.day <= day - 3 && (b.kind === 'town' || b.kind === 'hill'));
    if (olds.length) {
      const b = r.pick(olds);
      const i = r.int(0, 8);
      const l = b.lots[i];
      const named = protect.has(`${b.day}-${i + 1}`);
      const nm = named && opts.names ? opts.names[`${b.day}-${i + 1}`]?.name : null;
      let nl = null, why = '';
      const at = b.street;
      if (l.t === 'house' && l.h < 3 && r.chance(0.6)) {
        nl = { ...l, h: l.h + 1 };
        why = nm ? `${at}의 '${nm}' 집이 다락방을 넓혀 한 층을 올렸다.` : `${at}의 한 집이 다락방을 넓혀 한 층을 올렸다.`;
      } else if (l.t === 'house' && !named && r.chance(0.5)) {
        nl = { t: 'shop', h: l.h, c: r.int(0, 6), n: pickName(r, shopName(r), used) };
        why = `${at}의 살림집 1층이 ${ro(nl.n)} 바뀌었다.`;
      } else if (l.t === 'apt' && l.h < 11) {
        nl = { ...l, h: l.h + r.int(1, 2) };
        why = `${at}의 ${nm ? `'${nm}' ` : ''}아파트가 층을 더 올렸다. 이제 ${nl.h}층.`;
      } else if (l.t === 'office' && l.h < 9) {
        nl = { ...l, h: l.h + 1 };
        why = `${at}의 사무소 건물에 새 층이 생겼다.`;
      } else if (l.t === 'field') {
        nl = { t: 'house', h: 1, c: r.int(0, 7) };
        why = `${at}의 텃밭 자리에 작은 집이 들어섰다.`;
      } else if (l.t === 'empty' || l.t === 'plaza') {
        nl = { t: 'tree', h: 0, c: r.int(0, 3) };
        why = `${at} ${l.t === 'plaza' ? '광장' : '공터'}에 누군가 나무를 심었다.`;
      } else if (l.t === 'tree' && b.kind === 'town' && r.chance(0.4)) {
        nl = { t: 'house', h: r.int(1, 2), c: r.int(0, 7) };
        why = `${at}의 오래된 나무를 베고 집을 지었다. 동네 사람들이 조금 아쉬워했다.`;
      } else if (l.t === 'shop' && l.n) {
        const old = l.n;
        nl = { ...l, n: pickName(r, shopName(r), used), c: r.int(0, 6) };
        why = `${josa(old, '이', '가')} 문을 닫고 그 자리에 ${josa(nl.n, '이', '가')} 들어왔다.`;
      }
      if (nl) {
        out.changes.push({ b: b.day, l: i, lot: nl });
        changeLines.push(why);
        const nb = { ...b, lots: b.lots.slice() };
        nb.lots[i] = nl;
        blocksAfter[st.blocks.indexOf(b)] = nb;
      }
    }
  }

  // 6) 인구
  blocksAfter.push({ ...block, day });
  out.pop = population(blocksAfter);

  // 7) 한 줄 연대기
  const dname = best.name;
  const shops = lots.filter((l) => l.t === 'shop');
  const houses = lots.filter((l) => l.t === 'house').length;
  const apts = lots.filter((l) => l.t === 'apt');
  const trees = lots.filter((l) => l.t === 'tree').length;
  let line;
  if (day === 1) {
    line = `${josa(CITY_NAME, '이', '가')} 생겼다. ${dname} ${street}에 첫 블록이 깔리고, 한가운데에 시청이 섰다.`;
  } else if (landmark) {
    const nm = landmark.n;
    const extra = {
      market: '첫날부터 생선 냄새가 길 끝까지 났다.',
      school: '운동장은 아직 흙바닥이다.',
      library: '책보다 의자가 먼저 들어왔다.',
      post: '첫 편지는 주소가 틀려서 돌아갔다.',
      fire: '종을 한 번 시험 삼아 쳐 봤다.',
      theater: '첫 상영작은 비 오는 바다 영화였다.',
      bath: '굴뚝에서 첫 김이 올랐다.',
      clock: '시계는 첫날부터 2분 빠르다.',
      station: '아직 서는 기차는 하루 두 대뿐이다.',
      hospital: '첫 환자는 손가락을 벤 목수였다.',
      museum: '첫 전시는 이 도시의 첫 30일 사진이다.',
      stadium: '첫 경기는 비겨서 아무도 집에 가지 않았다.',
      lighthouse: '밤마다 바다 쪽으로 불을 돌린다.',
      lookout: '올라가면 도시 끝이 한눈에 보인다.',
      observatory: '맑은 밤에만 문을 연다.',
      hall: '',
    }[landmark.lm];
    line = `${dname} ${street}에 ${josa(nm, '이', '가')} 문을 열었다. ${extra}`.trim();
  } else if (kind === 'bridge') {
    line = `강 위에 ${josa(name, '이', '가')} 놓였다. 이제 ${street}에서 강 건너까지 걸어갈 수 있다.`;
  } else if (kind === 'pier') {
    line = `바닷가에 ${josa(name, '이', '가')} 생겼다. 첫 배가 생선 상자를 내려놓았다.`;
  } else if (out.district) {
    line = `${josa(dname, '이', '가')} 새로 생겼다. 첫 길 이름은 ${street}.`;
  } else {
    const T = [];
    if (shops.length) {
      const s = r.pick(shops).n;
      T.push(`${dname} ${street}에 ${josa(s, '이', '가')} 문을 열었다.`);
      T.push(`${street} 모퉁이에 ${josa(s, '이', '가')} 간판을 달았다. 글씨가 조금 삐뚤다.`);
      T.push(`${s} 주인이 개업 떡을 ${street} 집집마다 돌렸다.`);
    }
    if (houses >= 3) {
      T.push(`${dname} ${street}에 집 ${houses}채가 나란히 들어섰다.`);
      T.push(`${street}에 새 집들이 생겼다. 저녁마다 창문에 불이 하나씩 늘어난다.`);
    }
    if (apts.length) {
      const h = Math.max(...apts.map((a) => a.h));
      if (h >= 7) T.push(`${street}에 ${h}층짜리 아파트가 올라갔다. 꼭대기 층에서 바다가 보인다고 한다.`);
      else T.push(`${street}에 ${h}층짜리 연립주택이 올라갔다. 옥상마다 장독대가 놓였다.`);
    }
    if (trees >= 2) T.push(`${josa(street, '을', '를')} 따라 나무 ${trees}그루가 심겼다.`);
    if (kind === 'hill') {
      T.push(`언덕 위 ${street}에 계단이 놓이고 집 몇 채가 자리를 잡았다.`);
      T.push(`언덕배기에 ${josa(street, '이', '가')} 생겼다. 자전거는 끌고 올라가야 한다.`);
    }
    if (reused) T.push(`${josa(street, '이', '가')} 한 블록 더 길어졌다.`);
    else T.push(`${dname}에 ${josa(street, '이', '가')} 새로 뚫렸다.`);
    line = r.pick(T);
  }

  // 날씨와 작은 일
  const small = [];
  if (weather === '눈') {
    if (!st.lastSnowDate || daysBetween(st.lastSnowDate, date) > 60) small.push('첫눈이 왔다.');
    else small.push('눈이 쌓여서 아이들이 길 한가운데서 썰매를 탔다.');
  } else if (weather === '소나기') small.push('오후에 소나기가 지나갔다.');
  else if (weather === '안개') small.push(st.blocks.some((b) => b.kind === 'pier') ? '아침 안개 때문에 부두의 배가 늦게 나갔다.' : '아침 안개가 낮까지 걷히지 않았다.');
  else if (weather === '장맛비') small.push('하루 종일 비가 왔다.');
  else if (weather === '바람' && r.chance(0.5)) small.push('바람에 누군가의 빨래가 두 블록을 날아갔다.');
  if (changeLines.length) small.push(changeLines[0]);
  const prevPop = st.pop || 0;
  for (const m of [100, 500, 1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000, 50000]) {
    if (prevPop < m && out.pop >= m) small.push(`인구가 처음으로 ${m.toLocaleString('ko-KR')}명을 넘었다.`);
  }
  if (!small.length && r.chance(0.35)) {
    const misc = [
      `누군가 ${street} 담벼락에 고양이를 그려 놓았다.`,
      `시청 앞 벤치에 주인 없는 우산이 하루 종일 있었다.`,
      `${dname} 아이들이 새 블록 공사장 주변을 세 바퀴 돌았다.`,
      `밤늦게까지 ${street}에서 기타 소리가 났다.`,
      `길 잃은 강아지가 ${street}에서 주인을 찾았다.`,
      `누가 처음 이름을 붙였는지 아무도 모르는 ${josa(street, '이', '가')} 지도에 올라갔다.`,
    ];
    small.push(r.pick(misc));
  }
  out.line = [line, ...small].join(' ');
  return out;
}

export function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

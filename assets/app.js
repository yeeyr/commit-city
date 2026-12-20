import { replay, terrain, key, hash, rng, season, KIND_LABEL, josa, daysBetween } from '../lib/world.js';
import { NAMEABLE, lotId, issueUrl, REPO } from '../lib/names.js';

// ── 크기 ─────────────────────────────────────────────
const S = 4;          // 블록 한 칸(월드 단위)
const ROAD = 0.7;     // 블록 둘레 길 폭
const LOT = (S - ROAD) / 3;
const FLOOR = 0.42;   // 한 층 높이
const COS = Math.cos(Math.PI / 6);

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const $ = (s) => document.querySelector(s);

let DATA = null;
let NAMES = {};   // 건물 번호 → { name, by, issue, at }
let DAY = 1;
let ST = null;
let view = { cx: 0, cy: 0, z: 18 };
let W = 0, H = 0, DPR = 1;
let selected = null;   // 블록 key
let lightMode = 'auto'; // auto | day | night
let growAnim = null;   // { key, t0 }
let playing = null;

// ── 색 ───────────────────────────────────────────────
const PAL = {
  house: ['#e8c9a0', '#d9a679', '#f0e2c8', '#c98f6b', '#e7d39a', '#b9c7a6', '#d8b4b0', '#c9c2b4'],
  roof:  ['#b24b3a', '#7a4a3a', '#3f5a6b', '#5b6b3a', '#8a3a4a', '#a8673a', '#4a4a5a', '#9a5a2a'],
  shop:  ['#f2d6a2', '#e9b98a', '#cfe0d0', '#f0c8c0', '#d6d0e8', '#f3e6b0', '#d9c3a4'],
  awn:   ['#c0392b', '#2a7a6a', '#d68a1a', '#3a5a9a', '#8a3a7a', '#4a8a3a', '#b0563a'],
  apt:   ['#d9d4cc', '#c8cfd6', '#e2d6c2', '#bfc6b8', '#d6c8c8', '#cbd3dd'],
  office:['#9fb3c4', '#a9b8b0', '#b6aec4', '#8fa6b8', '#c0c4c8'],
  ware:  ['#a89a84', '#8e9aa0', '#b0907a', '#9a9a86'],
  lm:    ['#e6dccb', '#d8c8a8', '#cfd8d6', '#e0cfc4'],
  boat:  ['#c0392b', '#2a5a8a', '#e8e0d0', '#2a7a5a', '#d6a01a'],
};

function hex(c) {
  if (Array.isArray(c)) return c;
  if (c.startsWith('rgb')) return c.match(/[\d.]+/g).slice(0, 3).map(Number);
  const n = parseInt(c.slice(1), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function rgb(a) { return `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})`; }
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }

let LOOK = null; // 오늘 그릴 때 쓰는 계절/밤/눈 정보
function makeLook(d) {
  const sea = season(d.date);
  const hour = new Date().getHours();
  const night = lightMode === 'night' || (lightMode === 'auto' && (hour >= 19 || hour < 6));
  let snow = false;
  if (sea === 'winter' && ST.lastSnowDate && daysBetween(ST.lastSnowDate, d.date) <= 6) snow = true;
  const grass = { spring: '#a9c98a', summer: '#8fbf72', autumn: '#c3b878', winter: '#b7bfa0' }[sea];
  return {
    sea, night, snow,
    grass: hex(snow ? '#e9eef0' : grass),
    hill: hex(snow ? '#dde4e6' : { spring: '#93b578', summer: '#7aa862', autumn: '#b0a066', winter: '#a3ab8e' }[sea]),
    road: hex(snow ? '#c9ced2' : '#8c8a86'),
    walk: hex(snow ? '#eef1f3' : '#cfc9bd'),
    water: hex('#6fa3c0'), sea2: hex('#4f86aa'), shore: hex('#8fbfd0'),
    sand: hex(snow ? '#e6e8e4' : '#e3d3a8'),
    deck: hex('#a07a52'),
    leaf: { spring: ['#f2b8c6', '#a8d08a', '#f6d0da', '#8cc47a'], summer: ['#5e9e4e', '#4f8a42', '#6eae5a', '#3f7a3a'], autumn: ['#d8862a', '#c4562a', '#e0b23a', '#a8442a'], winter: ['#8a7a6a', '#9a8a78', '#6a5e52', '#7a6e60'] }[sea],
  };
}
function shade(c, face) {
  // face: 0 위, 1 왼쪽 앞(+y), 2 오른쪽 앞(+x)
  let a = hex(c);
  a = mul(a, [1.04, 0.86, 0.7][face]);
  if (LOOK.night) a = mix(mul(a, 0.42), [30, 40, 80], 0.25);
  return rgb(a);
}
function ground(a) { return rgb(LOOK.night ? mix(mul(a, 0.34), [22, 32, 70], 0.45) : a); }

// ── 투영 ─────────────────────────────────────────────
function P(wx, wy, wz = 0) {
  return [W / 2 + ((wx - view.cx) - (wy - view.cy)) * COS * view.z,
          H / 2 + ((wx - view.cx) + (wy - view.cy)) * 0.5 * view.z - wz * view.z];
}
function unP(sx, sy) {
  const a = (sx - W / 2) / (COS * view.z);   // wx - wy
  const b = (sy - H / 2) / (0.5 * view.z);   // wx + wy
  return [view.cx + (a + b) / 2, view.cy + (b - a) / 2];
}
function poly(pts, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}
function quad(x0, y0, x1, y1, z, fill, seam) {
  poly([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], fill);
  if (seam) { ctx.lineWidth = 1; ctx.strokeStyle = fill; ctx.stroke(); }
}

// 상자: 위, +y면, +x면
function box(x0, y0, x1, y1, z0, z1, col, opt = {}) {
  const top = opt.top || col;
  poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], shade(col, 1));
  poly([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], shade(col, 2));
  poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], shade(top, 0));
}

function windows(x0, y0, x1, y1, z0, floors, seed, opt = {}) {
  if (view.z * FLOOR < 4.5) return;
  const per = opt.per || 2;
  const lit = opt.lit ?? 0.55;
  const r = rng(seed);
  for (let f = (opt.skipGround ? 1 : 0); f < floors; f++) {
    const za = z0 + f * FLOOR + FLOOR * 0.3, zb = za + FLOOR * 0.42;
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i < per; i++) {
        const on = r() < lit;
        const col = LOOK.night ? (on ? '#ffd27a' : '#232a3c') : (opt.glass ? 'rgba(220,235,245,0.75)' : 'rgba(60,70,90,0.55)');
        if (side === 0) {
          const span = (x1 - x0), w = span / (per * 2 + 1);
          const a = x0 + w * (1 + i * 2);
          poly([P(a, y1, za), P(a + w, y1, za), P(a + w, y1, zb), P(a, y1, zb)], col);
        } else {
          const span = (y1 - y0), w = span / (per * 2 + 1);
          const a = y0 + w * (1 + i * 2);
          poly([P(x1, a, za), P(x1, a + w, za), P(x1, a + w, zb), P(x1, a, zb)], col);
        }
      }
    }
  }
}

function snowy(c) { return LOOK.snow ? rgb(mix(hex(c), [245, 248, 250], 0.78)) : c; }

// ── 물건들 ───────────────────────────────────────────
function drawHouse(x0, y0, x1, y1, h, l, seed, g) {
  const col = PAL.house[l.c % PAL.house.length];
  const roof = snowy(PAL.roof[(l.c * 3 + seed) % PAL.roof.length]);
  const zt = h * FLOOR * g;
  box(x0, y0, x1, y1, 0, zt, col);
  windows(x0, y0, x1, y1, 0, Math.round(h * g), seed, { per: 1, lit: 0.65 });
  // 맞배지붕 (용마루는 x 방향)
  const ym = (y0 + y1) / 2, rh = 0.38 * g, o = 0.06;
  const a = [x0 - o, y0 - o], b = [x1 + o, y1 + o];
  poly([P(a[0], a[1], zt), P(b[0], a[1], zt), P(b[0], ym, zt + rh), P(a[0], ym, zt + rh)], shade(roof, 0));
  poly([P(a[0], b[1], zt), P(b[0], b[1], zt), P(b[0], ym, zt + rh), P(a[0], ym, zt + rh)], shade(roof, 1));
  poly([P(x1, y0, zt), P(x1, y1, zt), P(x1, ym, zt + rh)], shade(col, 2));
}

function drawShop(x0, y0, x1, y1, h, l, seed, g) {
  const col = PAL.shop[l.c % PAL.shop.length];
  const zt = h * FLOOR * g;
  box(x0, y0, x1, y1, 0, zt, col, { top: snowy(col) });
  // 1층 진열창
  if (view.z * FLOOR > 4) {
    const za = 0.05, zb = FLOOR * 0.7 * g;
    poly([P(x0 + 0.08, y1, za), P(x1 - 0.08, y1, za), P(x1 - 0.08, y1, zb), P(x0 + 0.08, y1, zb)],
      LOOK.night ? '#ffe2a0' : 'rgba(230,240,245,0.8)');
    // 차양
    const aw = PAL.awn[l.c % PAL.awn.length];
    const z1 = FLOOR * 0.95 * g, z2 = FLOOR * 0.75 * g;
    poly([P(x0, y1, z1), P(x1, y1, z1), P(x1, y1 + 0.18, z2), P(x0, y1 + 0.18, z2)], shade(aw, 0));
    poly([P(x0, y1 + 0.18, z2), P(x1, y1 + 0.18, z2), P(x1, y1 + 0.18, z2 - 0.08), P(x0, y1 + 0.18, z2 - 0.08)], shade(aw, 1));
  }
  windows(x0, y0, x1, y1, 0, Math.round(h * g), seed, { per: 1, skipGround: true });
}

function drawTower(x0, y0, x1, y1, h, l, seed, g, cap) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = 0.24;
  const col = PAL.lm[l.c % PAL.lm.length];
  const zt = h * FLOOR * g;
  box(x0 + 0.08, y0 + 0.08, x1 - 0.08, y1 - 0.08, 0, FLOOR * 1.2 * g, col);
  box(cx - r, cy - r, cx + r, cy + r, 0, zt, col);
  if (l.lm === 'clock' && view.z > 10) {
    const [px, py] = P(cx + r, cy, zt - 0.4);
    ctx.fillStyle = LOOK.night ? '#fff2c0' : '#fbfaf4';
    ctx.beginPath(); ctx.ellipse(px, py, 0.11 * view.z, 0.15 * view.z, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#333'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 0.1 * view.z); ctx.moveTo(px, py); ctx.lineTo(px + 0.06 * view.z, py); ctx.stroke();
  }
  if (l.lm === 'lighthouse') {
    // 띠 무늬
    for (let i = 1; i < h; i += 2) box(cx - r - 0.005, cy - r - 0.005, cx + r + 0.005, cy + r + 0.005, i * FLOOR * g, (i + 0.6) * FLOOR * g, '#c0392b');
    if (LOOK.night) glow(cx, cy, zt + 0.2, 2.2, 'rgba(255,240,170,');
  }
  // 뾰족 지붕
  const c = snowy(cap || '#5a4a5a');
  const apex = P(cx, cy, zt + 0.55 * g);
  poly([P(cx - r, cy + r, zt), P(cx + r, cy + r, zt), apex], shade(c, 1));
  poly([P(cx + r, cy - r, zt), P(cx + r, cy + r, zt), apex], shade(c, 2));
  if (l.lm === 'lookout' || l.lm === 'fire') windows(cx - r, cy - r, cx + r, cy + r, 0, Math.round(h * g), seed, { per: 1, lit: 0.4 });
}

function drawDome(x0, y0, x1, y1, h, l, seed, g) {
  const col = PAL.lm[l.c % PAL.lm.length];
  const zt = h * FLOOR * g;
  box(x0, y0, x1, y1, 0, zt, col);
  windows(x0, y0, x1, y1, 0, Math.round(h * g), seed, { per: 2, lit: 0.5 });
  const [px, py] = P((x0 + x1) / 2, (y0 + y1) / 2, zt);
  const rx = (x1 - x0) * 0.42 * COS * view.z * 1.4;
  const dc = snowy(l.lm === 'observatory' ? '#c8ccd4' : '#7a9a8a');
  const grad = ctx.createLinearGradient(px - rx, py, px + rx, py);
  grad.addColorStop(0, shade(dc, 0)); grad.addColorStop(1, shade(dc, 2));
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.ellipse(px, py, rx, rx * 0.85 * g, 0, Math.PI, 0); ctx.fill();
  ctx.beginPath(); ctx.ellipse(px, py, rx, rx * 0.5, 0, 0, Math.PI); ctx.fill();
  if (l.lm === 'observatory') {
    ctx.fillStyle = LOOK.night ? '#ffd27a' : '#333';
    ctx.fillRect(px - 1, py - rx * 0.8 * g, 3, rx * 0.5);
  }
}

function drawHall(x0, y0, x1, y1, h, l, seed, g) {
  const col = PAL.lm[l.c % PAL.lm.length];
  const zt = h * FLOOR * g;
  box(x0, y0, x1, y1, 0, zt, col, { top: snowy(col) });
  windows(x0, y0, x1, y1, 0, Math.round(h * g), seed, { per: 3, lit: 0.6 });
  // 현관 기둥
  if (view.z > 9) {
    const zc = FLOOR * 1.4 * g;
    for (let i = 0; i < 4; i++) {
      const x = x0 + 0.12 + i * (x1 - x0 - 0.24) / 3;
      box(x - 0.03, y1 + 0.05, x + 0.03, y1 + 0.11, 0, zc, '#f4efe4');
    }
    poly([P(x0 + 0.05, y1 + 0.16, zc), P(x1 - 0.05, y1 + 0.16, zc), P((x0 + x1) / 2, y1 + 0.16, zc + 0.3)], shade('#f4efe4', 1));
  }
  // 깃대
  const [fx, fy] = P(x1 - 0.12, y0 + 0.12, zt);
  ctx.strokeStyle = LOOK.night ? '#888' : '#555'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 0.9 * view.z); ctx.stroke();
  ctx.fillStyle = LOOK.night ? '#7a5a5a' : '#2a6aa8';
  ctx.fillRect(fx, fy - 0.9 * view.z, 0.32 * view.z, 0.2 * view.z);
}

function drawWide(x0, y0, x1, y1, h, l, seed, g) {
  const col = l.lm === 'market' ? '#d8b88a' : l.lm === 'station' ? '#c4a88a' : PAL.lm[l.c % PAL.lm.length];
  const zt = Math.max(1, h) * FLOOR * g;
  box(x0 - 0.1, y0 - 0.1, x1 + 0.1, y1 + 0.1, 0, zt, col);
  windows(x0, y0, x1, y1, 0, Math.round(h * g), seed, { per: 3, lit: 0.6 });
  if (l.lm === 'market') {
    // 줄무늬 천막 지붕
    const n = 4, dx = (x1 - x0 + 0.2) / n;
    for (let i = 0; i < n; i++) {
      const a = x0 - 0.1 + i * dx;
      const c = snowy(i % 2 ? '#e8e0d0' : '#c0392b');
      poly([P(a, y0 - 0.1, zt), P(a + dx, y0 - 0.1, zt), P(a + dx, (y0 + y1) / 2, zt + 0.3 * g), P(a, (y0 + y1) / 2, zt + 0.3 * g)], shade(c, 0));
      poly([P(a, y1 + 0.1, zt), P(a + dx, y1 + 0.1, zt), P(a + dx, (y0 + y1) / 2, zt + 0.3 * g), P(a, (y0 + y1) / 2, zt + 0.3 * g)], shade(c, 1));
    }
  } else if (l.lm === 'station') {
    const c = snowy('#5a6a7a');
    poly([P(x0 - 0.2, y0 - 0.2, zt), P(x1 + 0.2, y0 - 0.2, zt), P(x1 + 0.2, y1 + 0.2, zt), P(x0 - 0.2, y1 + 0.2, zt)], shade(c, 0));
    box((x0 + x1) / 2 - 0.12, (y0 + y1) / 2 - 0.12, (x0 + x1) / 2 + 0.12, (y0 + y1) / 2 + 0.12, zt, zt + 0.7 * g, '#c4a88a');
  }
}

function drawChimney(x0, y0, x1, y1, h, l, seed, g) {
  const col = '#d6c6b0';
  const zt = h * FLOOR * g;
  box(x0, y0, x1, y1, 0, zt, col, { top: snowy(col) });
  windows(x0, y0, x1, y1, 0, Math.round(h * g), seed, { per: 2, lit: 0.8 });
  const cx = x0 + 0.2, cy = y0 + 0.2;
  box(cx - 0.09, cy - 0.09, cx + 0.09, cy + 0.09, zt, zt + 1.6 * g, '#a85a3a');
  // 김
  const [px, py] = P(cx, cy, zt + 1.6 * g);
  ctx.fillStyle = LOOK.night ? 'rgba(200,200,220,0.25)' : 'rgba(255,255,255,0.6)';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(px + i * 0.15 * view.z, py - (i + 1) * 0.22 * view.z, (0.12 + i * 0.05) * view.z, 0, 7); ctx.fill(); }
}

function drawField(x0, y0, x1, y1) {
  // 운동장
  quad(x0 - 0.15, y0 - 0.15, x1 + 0.15, y1 + 0.15, 0.01, ground(hex(LOOK.snow ? '#f0f2f2' : '#7fb066')));
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1;
  poly([P(x0, y0, 0.02), P(x1, y0, 0.02), P(x1, y1, 0.02), P(x0, y1, 0.02)], null, 'rgba(255,255,255,0.8)');
  const [a, b] = P((x0 + x1) / 2, (y0 + y1) / 2, 0.02);
  ctx.beginPath(); ctx.ellipse(a, b, 0.25 * view.z, 0.13 * view.z, 0, 0, 7); ctx.stroke();
}

function drawTree(cx, cy, size, c, g) {
  const [bx, by] = P(cx, cy, 0);
  const z = view.z;
  const th = 0.35 * size * g;
  ctx.strokeStyle = LOOK.night ? '#2a2420' : '#6a4a32';
  ctx.lineWidth = Math.max(1, 0.06 * z);
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - th * z); ctx.stroke();
  const leaf = LOOK.leaf[c % LOOK.leaf.length];
  const r = 0.28 * size * g * z;
  if (LOOK.sea === 'winter') {
    // 가지만
    ctx.lineWidth = Math.max(1, 0.03 * z);
    ctx.beginPath();
    ctx.moveTo(bx, by - th * z * 0.7); ctx.lineTo(bx - r * 0.7, by - th * z - r);
    ctx.moveTo(bx, by - th * z * 0.8); ctx.lineTo(bx + r * 0.6, by - th * z - r * 1.1);
    ctx.moveTo(bx, by - th * z); ctx.lineTo(bx, by - th * z - r * 1.4);
    ctx.stroke();
    if (LOOK.snow) { ctx.fillStyle = ground([240, 244, 247]); ctx.beginPath(); ctx.arc(bx - r * 0.3, by - th * z - r * 0.8, r * 0.35, 0, 7); ctx.fill(); }
    return;
  }
  ctx.fillStyle = shade(leaf, 1);
  ctx.beginPath(); ctx.arc(bx, by - th * z - r * 0.7, r, 0, 7); ctx.fill();
  ctx.fillStyle = shade(leaf, 0);
  ctx.beginPath(); ctx.arc(bx - r * 0.25, by - th * z - r * 0.95, r * 0.62, 0, 7); ctx.fill();
}

function drawFlag(cx, cy, z) {
  const [bx, by] = P(cx, cy, z);
  const k = Math.max(0.6, Math.min(1.6, view.z / 18));
  ctx.strokeStyle = LOOK.night ? '#ddd' : '#3a3a3a'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 18 * k); ctx.stroke();
  ctx.fillStyle = LOOK.night ? '#ffd27a' : '#f0b21a';
  ctx.strokeStyle = LOOK.night ? '#7a5a20' : '#fff'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(bx, by - 18 * k); ctx.lineTo(bx + 12 * k, by - 14 * k); ctx.lineTo(bx, by - 10 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (LOOK.night) glow(cx, cy, z + 0.5, 0.5, 'rgba(255,210,120,');
}

function drawPine(cx, cy, size) {
  const [bx, by] = P(cx, cy, 0);
  const z = view.z, w = 0.26 * size * z, h = 0.9 * size * z;
  const base = LOOK.sea === 'winter' ? '#4e6a52' : '#4a7a4e';
  ctx.fillStyle = shade(base, 1);
  ctx.beginPath(); ctx.moveTo(bx - w, by - 0.08 * z); ctx.lineTo(bx, by - h); ctx.lineTo(bx, by); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(base, 2);
  ctx.beginPath(); ctx.moveTo(bx + w, by - 0.08 * z); ctx.lineTo(bx, by - h); ctx.lineTo(bx, by); ctx.closePath(); ctx.fill();
  if (LOOK.snow) {
    ctx.fillStyle = ground([242, 246, 248]);
    ctx.beginPath(); ctx.moveTo(bx - w * 0.35, by - h * 0.62); ctx.lineTo(bx, by - h); ctx.lineTo(bx + w * 0.35, by - h * 0.62); ctx.closePath(); ctx.fill();
  }
}

function drawBoat(cx, cy, c, seed) {
  const col = PAL.boat[c % PAL.boat.length];
  const a = (seed % 2) ? 1 : 0;
  const L = 0.42, Wd = 0.16;
  const pts = a ? [[cx - L, cy - Wd], [cx + L * 0.6, cy - Wd], [cx + L, cy], [cx + L * 0.6, cy + Wd], [cx - L, cy + Wd]]
                : [[cx - Wd, cy - L], [cx - Wd, cy + L * 0.6], [cx, cy + L], [cx + Wd, cy + L * 0.6], [cx + Wd, cy - L]];
  poly(pts.map(([x, y]) => P(x, y, 0.12)), shade(col, 0));
  poly(pts.map(([x, y]) => P(x, y, 0.02)).slice(1, 4).concat(pts.slice(1, 4).reverse().map(([x, y]) => P(x, y, 0.12))), shade(col, 1));
  box(cx - 0.1, cy - 0.1, cx + 0.1, cy + 0.1, 0.12, 0.35, '#f0ece4');
  if (LOOK.night) glow(cx, cy, 0.4, 0.6, 'rgba(255,220,140,');
}

function glow(wx, wy, wz, rad, base) {
  const [x, y] = P(wx, wy, wz);
  const r = rad * view.z;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, base + '0.45)'); g.addColorStop(1, base + '0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
}

// ── 한 장 그리기 ─────────────────────────────────────
function lotRect(b, i) {
  const lx = i % 3, ly = Math.floor(i / 3);
  const x0 = b.x * S + ROAD / 2 + lx * LOT, y0 = b.y * S + ROAD / 2 + ly * LOT;
  return [x0, y0, x0 + LOT, y0 + LOT];
}

function bounds() {
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (const b of ST.blocks) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); y0 = Math.min(y0, b.y); y1 = Math.max(y1, b.y); }
  return { x0, x1, y0, y1 };
}

function visibleCells() {
  // 화면 네 모서리를 땅으로 되돌려서 보이는 칸 범위를 구함
  const cs = [unP(0, 0), unP(W, 0), unP(0, H), unP(W, H + 12 * view.z)].map(([a, b]) => [a / S, b / S]);
  const xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]);
  return {
    x0: Math.floor(Math.min(...xs)) - 1, x1: Math.ceil(Math.max(...xs)) + 1,
    y0: Math.floor(Math.min(...ys)) - 1, y1: Math.ceil(Math.max(...ys)) + 1,
  };
}

let drawQueued = false;
function requestDraw() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; draw(); });
}

function draw(now = performance.now()) {
  const d = DATA.days[DAY - 1];
  LOOK = makeLook(d);
  document.body.classList.toggle('night', LOOK.night);

  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  if (LOOK.night) { sky.addColorStop(0, '#0d1428'); sky.addColorStop(1, '#1d2a44'); }
  else if (LOOK.snow) { sky.addColorStop(0, '#dfe6ec'); sky.addColorStop(1, '#f3f5f6'); }
  else { sky.addColorStop(0, '#cfe3ee'); sky.addColorStop(1, '#f2efe6'); }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const vc = visibleCells();
  const g = growAnim ? Math.min(1, (now - growAnim.t0) / 700) : 1;
  const easeG = 1 - Math.pow(1 - g, 3);

  // 1) 땅
  for (let s = vc.x0 + vc.y0; s <= vc.x1 + vc.y1; s++) {
    for (let x = vc.x0; x <= vc.x1; x++) {
      const y = s - x;
      if (y < vc.y0 || y > vc.y1) continue;
      drawGround(x, y);
    }
  }
  // 2) 물건 (깊이순)
  const items = [];
  for (let x = vc.x0; x <= vc.x1; x++) for (let y = vc.y0; y <= vc.y1; y++) {
    const b = ST.cells.get(key(x, y));
    if (!b) { wildTrees(x, y, items); continue; }
    const gg = growAnim && growAnim.key === key(x, y) ? easeG : 1;
    collect(b, items, gg);
  }
  items.sort((a, b) => a.d - b.d);
  for (const it of items) it.f();

  // 3) 밤 가로등
  if (LOOK.night) {
    for (const b of ST.blocks) {
      if (b.x < vc.x0 || b.x > vc.x1 || b.y < vc.y0 || b.y > vc.y1) continue;
      glow(b.x * S, b.y * S, 0.6, 0.75, 'rgba(255,210,130,');
    }
  }
  // 4) 고른 블록, 오늘 블록
  const today = d.block && key(d.block.x, d.block.y);
  for (const [k, col, dash] of [[today, LOOK.night ? 'rgba(255,220,140,.9)' : 'rgba(200,80,40,.9)', [5, 4]], [selected, LOOK.night ? '#fff' : '#1b1b1b', []]]) {
    if (!k || !ST.cells.has(k)) continue;
    const [x, y] = k.split(',').map(Number);
    ctx.setLineDash(dash); ctx.lineWidth = 2;
    poly([P(x * S, y * S), P(x * S + S, y * S), P(x * S + S, y * S + S), P(x * S, y * S + S)], null, col);
    ctx.setLineDash([]);
  }
  if (g < 1) requestAnimationFrame(draw);
  else growAnim = null;
}

function drawGround(x, y) {
  const t = terrain(x, y);
  const b = ST.cells.get(key(x, y));
  const x0 = x * S, y0 = y * S, x1 = x0 + S, y1 = y0 + S;
  let col;
  if (t === 'sea') col = LOOK.sea2;
  else if (t === 'shore') col = LOOK.shore;
  else if (t === 'river') col = LOOK.water;
  else if (t === 'hill') col = LOOK.hill;
  else col = LOOK.grass;
  quad(x0, y0, x1, y1, 0, ground(col), true);

  // 물결 몇 줄
  if ((t === 'sea' || t === 'river' || t === 'shore') && view.z > 8) {
    const r = rng(hash(x, y, 'wave'));
    ctx.strokeStyle = LOOK.night ? 'rgba(150,180,220,0.25)' : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 2; i++) {
      const wx = x0 + r() * S, wy = y0 + r() * S;
      const [a, c] = P(wx, wy), [e, f] = P(wx + 0.6, wy);
      ctx.beginPath(); ctx.moveTo(a, c); ctx.quadraticCurveTo((a + e) / 2, c - 2, e, f); ctx.stroke();
    }
  }
  // 바닷가 모래
  if (t === 'land' && terrain(x, y + 1) !== 'land' && terrain(x, y + 1) !== 'hill' && terrain(x, y + 1) !== 'river') {
    quad(x0, y1 - 0.8, x1, y1, 0, ground(LOOK.sand));
  }
  if (!b) return;

  if (b.kind === 'bridge') {
    const ew = ST.cells.has(key(x - 1, y)) || ST.cells.has(key(x + 1, y));
    const ns = ST.cells.has(key(x, y - 1)) || ST.cells.has(key(x, y + 1));
    const deck = hex('#9a9590');
    const along = ew && !ns ? 'x' : !ew && ns ? 'y' : 'both';
    const hw = 0.8;
    if (along !== 'y') {
      const cy = y0 + S / 2;
      box(x0, cy - hw, x1, cy + hw, 0, 0.25, rgb(deck), { top: rgb(LOOK.road) });
    }
    if (along !== 'x') {
      const cx = x0 + S / 2;
      box(cx - hw, y0, cx + hw, y1, 0, 0.25, rgb(deck), { top: rgb(LOOK.road) });
    }
    return;
  }
  if (b.kind === 'pier') {
    quad(x0, y0, x1, y1 - S * 0.45, 0.05, ground(LOOK.deck));
    for (let i = 0; i < 9; i++) {
      if (b.lots[i].t === 'boat') continue;
      const [a, c, e, f] = lotRect(b, i);
      quad(a - 0.12, c - 0.12, e + 0.12, f + 0.12, 0.06, ground(mul(LOOK.deck, 1.08)));
    }
    return;
  }
  // 길
  quad(x0, y0, x1, y1, 0.001, ground(LOOK.road), true);
  if (view.z > 10 && !LOOK.snow) {
    // 가운데 점선
    ctx.strokeStyle = LOOK.night ? 'rgba(255,230,170,0.25)' : 'rgba(250,245,230,0.7)';
    ctx.setLineDash([3, 4]); ctx.lineWidth = 1;
    poly([P(x0 + ROAD / 4, y0 + ROAD / 4), P(x1 - ROAD / 4, y0 + ROAD / 4), P(x1 - ROAD / 4, y1 - ROAD / 4), P(x0 + ROAD / 4, y1 - ROAD / 4)], null, ctx.strokeStyle);
    ctx.setLineDash([]);
  }
  // 보도와 땅
  quad(x0 + ROAD / 2 - 0.06, y0 + ROAD / 2 - 0.06, x1 - ROAD / 2 + 0.06, y1 - ROAD / 2 + 0.06, 0.02, ground(LOOK.walk));
  for (let i = 0; i < 9; i++) {
    const l = b.lots[i];
    const [a, c, e, f] = lotRect(b, i);
    if (l.t === 'tree' || l.t === 'empty') quad(a + 0.04, c + 0.04, e - 0.04, f - 0.04, 0.03, ground(b.kind === 'hill' ? LOOK.hill : LOOK.grass));
    else if (l.t === 'field') {
      quad(a + 0.04, c + 0.04, e - 0.04, f - 0.04, 0.03, ground(hex(LOOK.snow ? '#ece8e2' : '#a8865a')));
      if (!LOOK.snow && LOOK.sea !== 'winter') for (let k = 0; k < 4; k++) {
        const yy = c + 0.15 + k * 0.22;
        quad(a + 0.12, yy, e - 0.12, yy + 0.08, 0.04, ground(hex(l.c ? '#6e9e48' : '#8ab04a')));
      }
    } else if (l.t === 'plaza') {
      quad(a + 0.04, c + 0.04, e - 0.04, f - 0.04, 0.03, ground(hex(LOOK.snow ? '#f2f4f5' : '#e4dccb')));
    }
  }
}

function wildTrees(x, y, items) {
  const t = terrain(x, y);
  if (t !== 'land' && t !== 'hill') return;
  const r = rng(hash(x, y, 'wild'));
  const n = t === 'hill' ? r.int(2, 5) : (r() < 0.45 ? r.int(1, 3) : 0);
  for (let i = 0; i < n; i++) {
    const cx = x * S + 0.4 + r() * (S - 0.8), cy = y * S + 0.4 + r() * (S - 0.8);
    const sz = 0.8 + r() * 0.7;
    items.push({ d: cx + cy, f: () => drawPine(cx, cy, sz) });
  }
}

function collect(b, items, g) {
  const seedB = hash(b.x, b.y);
  b.lots.forEach((l, i) => {
    const [x0, y0, x1, y1] = lotRect(b, i);
    const seed = hash(seedB, i, l.since || 0);
    const ins = l.t === 'apt' || l.t === 'office' ? 0.1 : 0.16;
    const a = x0 + ins, c = y0 + ins, e = x1 - ins, f = y1 - ins;
    const d = e + f;
    const h = l.h;
    switch (l.t) {
      case 'house': items.push({ d, f: () => drawHouse(a, c, e, f, h, l, seed, g) }); break;
      case 'shop': items.push({ d, f: () => drawShop(a, c, e, f, h, l, seed, g) }); break;
      case 'apt': items.push({ d, f: () => {
        const col = PAL.apt[l.c % PAL.apt.length];
        box(a, c, e, f, 0, h * FLOOR * g, col, { top: snowy(rgb(mul(hex(col), 0.92))) });
        windows(a, c, e, f, 0, Math.round(h * g), seed, { per: 2, lit: 0.6 });
      } }); break;
      case 'office': items.push({ d, f: () => {
        const col = PAL.office[l.c % PAL.office.length];
        box(a, c, e, f, 0, h * FLOOR * g, col, { top: snowy(col) });
        windows(a, c, e, f, 0, Math.round(h * g), seed, { per: 3, lit: 0.35, glass: true });
      } }); break;
      case 'ware': items.push({ d, f: () => {
        const col = PAL.ware[l.c % PAL.ware.length];
        box(a - 0.06, c - 0.06, e + 0.06, f + 0.06, 0.06, 0.06 + h * FLOOR * 1.2 * g, col, { top: snowy('#8a8a8a') });
      } }); break;
      case 'boat': items.push({ d, f: () => drawBoat((x0 + x1) / 2, (y0 + y1) / 2, l.c, seed) }); break;
      case 'tree': {
        const r = rng(seed);
        const n = b.kind === 'hill' ? 2 : r.int(1, 3);
        for (let k = 0; k < n; k++) {
          const tx = x0 + 0.25 + r() * (LOT - 0.5), ty = y0 + 0.25 + r() * (LOT - 0.5);
          const sz = 0.8 + r() * 0.5, c2 = (l.c + k) % 4;
          items.push({ d: tx + ty, f: () => drawTree(tx, ty, sz, c2, g) });
        }
        break;
      }
      case 'plaza': items.push({ d, f: () => {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        box(cx - 0.22, cy - 0.22, cx + 0.22, cy + 0.22, 0.03, 0.12, '#c8c0b0');
        quad(cx - 0.16, cy - 0.16, cx + 0.16, cy + 0.16, 0.121, ground(hex(LOOK.snow ? '#f4f6f7' : '#8ec0d8')));
      } }); break;
      case 'landmark': items.push({ d, f: () => {
        switch (l.shape) {
          case 'tower': return drawTower(a, c, e, f, h, l, seed, g, l.lm === 'lighthouse' ? '#3a3a3a' : l.lm === 'fire' ? '#a83a2a' : '#5a4a5a');
          case 'dome': return drawDome(a, c, e, f, h, l, seed, g);
          case 'hall': return drawHall(a, c, e, f, h, l, seed, g);
          case 'wide': return drawWide(a, c, e, f, h, l, seed, g);
          case 'chimney': return drawChimney(a, c, e, f, h, l, seed, g);
          case 'field': return drawField(a, c, e, f);
        }
      } }); break;
    }
  });
  // 문패 달린 건물엔 작은 깃발
  b.lots.forEach((l, i) => {
    if (!nameOf(lotId(b.day, i), l)) return;
    const [x0, y0, x1, y1] = lotRect(b, i);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const top = l.t === 'house' ? l.h * FLOOR + 0.38 : l.t === 'ware' ? 0.06 + l.h * FLOOR * 1.2 : l.h * FLOOR;
    items.push({ d: x1 + y1 + 0.01, f: () => drawFlag(cx, cy, top * g) });
  });
  if (b.kind === 'bridge' && view.z > 6) {
    // 난간 가로등 두 개
    const cx = b.x * S + S / 2, cy = b.y * S + S / 2;
    items.push({ d: cx + cy + 2, f: () => {
      for (const [px, py] of [[cx - 1.2, cy + 0.85], [cx + 1.2, cy + 0.85]]) {
        const [sx, sy] = P(px, py, 0.25), [tx, ty] = P(px, py, 1.1);
        ctx.strokeStyle = LOOK.night ? '#555' : '#444'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
        if (LOOK.night) glow(px, py, 1.1, 0.9, 'rgba(255,220,150,');
      }
    } });
  }
}

// ── 화면 크기, 맞춤 ──────────────────────────────────
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = cv.clientWidth; H = cv.clientHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  draw();
}
function fit() {
  const bb = bounds();
  const wx0 = bb.x0 * S, wx1 = (bb.x1 + 1) * S, wy0 = bb.y0 * S, wy1 = (bb.y1 + 1) * S;
  view.cx = (wx0 + wx1) / 2; view.cy = (wy0 + wy1) / 2;
  const spanX = ((wx1 - wx0) + (wy1 - wy0)) * COS;
  const spanY = ((wx1 - wx0) + (wy1 - wy0)) * 0.5 + 4;
  const pad = window.innerWidth < 700 ? 1.05 : 1.12;
  view.z = Math.max(5, Math.min(40, Math.min(W / (spanX * pad), (H * 0.8) / (spanY * pad))));
  // 위쪽 머리말, 아래쪽 막대 만큼 살짝 위로
  view.cy += 0.04 * H / view.z;
  view.cx += 0.04 * H / view.z;
}

// ── 날 바꾸기 ────────────────────────────────────────
function setDay(n, opt = {}) {
  n = Math.max(1, Math.min(DATA.days.length, n));
  const prev = DAY;
  DAY = n;
  ST = replay(DATA.days, n);
  const d = DATA.days[n - 1];
  if (opt.animate && n === prev + 1 && d.block) growAnim = { key: key(d.block.x, d.block.y), t0: performance.now() };
  $('#slider').value = n;
  renderStat();
  renderLogActive();
  if (selected && !ST.cells.has(selected)) closeCard();
  else if (selected) openCard(selected, true);
  if (!opt.noHash) history.replaceState(null, '', '#' + n);
  draw();
}

function fmtDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  const wd = '일월화수목금토'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${y}년 ${m}월 ${d}일 (${wd})`;
}
function districtOf(id) { return ST.districts.find((x) => x.id === id); }
// 지금 보는 날에 이미 걸려 있던 문패만 (마지막 날은 다 보임)
function nameOf(id, lot) {
  const v = NAMES[id];
  if (!v || (lot && !NAMEABLE.has(lot.t))) return null;
  if (DAY < DATA.days.length && v.at > DATA.days[DAY - 1].date) return null;
  return v;
}

function renderStat() {
  const d = DATA.days[DAY - 1];
  $('#dayno').textContent = `${d.day}일째`;
  $('#date').textContent = fmtDate(d.date);
  $('#weather').textContent = d.weather;
  $('#pop').textContent = `인구 ${d.pop.toLocaleString('ko-KR')}명`;
  $('#blocks').textContent = `블록 ${ST.blocks.length}개 · 동네 ${ST.districts.length}곳`;
  $('#todayline').textContent = d.line;
  $('#latest').hidden = DAY === DATA.days.length;
}

// ── 연대기 ───────────────────────────────────────────
function renderLog() {
  const ol = $('#loglist');
  ol.innerHTML = '';
  for (let i = DATA.days.length - 1; i >= 0; i--) {
    const d = DATA.days[i];
    const li = document.createElement('li');
    li.dataset.day = d.day;
    const [, m, dd] = d.date.split('-').map(Number);
    li.innerHTML = `<button type="button"><span class="when">${d.day}일째 · ${m}월 ${dd}일 · ${d.weather}</span><span class="what"></span></button>`;
    li.querySelector('.what').textContent = d.line;
    li.querySelector('button').addEventListener('click', () => { stop(); setDay(d.day); focusBlock(d); });
    ol.appendChild(li);
  }
}
function renderNames() {
  const ol = $('#namelist');
  ol.innerHTML = '';
  const list = Object.entries(NAMES).sort((a, b) => (b[1].issue || 0) - (a[1].issue || 0));
  $('#tab-names').textContent = `문패 ${list.length}`;
  if (!list.length) {
    const li = document.createElement('li'); li.className = 'empty';
    li.textContent = '아직 이름 붙은 건물이 없음. 지도에서 블록을 누르고 건물 옆 \'이름 붙이기\'로 첫 문패를 달아 보기.';
    ol.appendChild(li);
    return;
  }
  const last = replay(DATA.days);
  for (const [id, v] of list) {
    const [bd, li1] = id.split('-').map(Number);
    const b = last.blocks[bd - 1];
    if (!b) continue;
    const l = b.lots[li1 - 1];
    const li = document.createElement('li');
    const btn = document.createElement('button'); btn.type = 'button';
    const w = document.createElement('span'); w.className = 'when';
    const [, m, d] = v.at.split('-').map(Number);
    w.textContent = `${id} · ${b.street} ${KIND_LABEL[l.t] || ''} · ${m}월 ${d}일`;
    const t = document.createElement('span'); t.className = 'what';
    t.textContent = `'${v.name}' · ${v.by}님`;
    btn.append(w, t);
    btn.addEventListener('click', () => { stop(); setDay(DATA.days.length); openCard(key(b.x, b.y)); });
    li.appendChild(btn);
    ol.appendChild(li);
  }
}
for (const [btn, show] of [['#tab-log', 'log'], ['#tab-names', 'names']]) {
  document.querySelector(btn).addEventListener('click', () => {
    $('#loglist').hidden = show !== 'log';
    $('#namelist').hidden = show !== 'names';
    $('#tab-log').setAttribute('aria-selected', show === 'log');
    $('#tab-names').setAttribute('aria-selected', show === 'names');
  });
}

function renderLogActive() {
  for (const li of document.querySelectorAll('#loglist li')) {
    const n = +li.dataset.day;
    li.classList.toggle('on', n === DAY);
    li.classList.toggle('future', n > DAY);
  }
}
function focusBlock(d) {
  if (!d.block) return;
  const k = key(d.block.x, d.block.y);
  openCard(k);
}

// ── 블록 카드 ────────────────────────────────────────
function openCard(k, quiet) {
  const b = ST.cells.get(k);
  if (!b) return closeCard();
  selected = k;
  const dist = districtOf(b.district);
  const born = DATA.days[b.day - 1];
  const title = b.name ? b.name : b.street;
  $('#card-title').textContent = title;
  const kindTxt = { town: '', hill: '언덕', bridge: '다리', pier: '부두' }[b.kind];
  $('#card-sub').textContent = [dist && dist.name, b.name ? b.street : '', kindTxt].filter(Boolean).join(' · ');
  $('#card-born').textContent = `${b.day}일째(${born.date.slice(5).replace('-', '월 ')}일)에 생김`;
  const ul = $('#card-list');
  ul.innerHTML = '';
  const cnt = {};
  const unit = { tree: '자리', field: '곳', plaza: '곳', boat: '척' };
  b.lots.forEach((l, i) => {
    const id = lotId(b.day, i);
    if (!(NAMEABLE.has(l.t) || l.t === 'shop' || l.t === 'landmark')) {
      if (l.t !== 'empty') cnt[l.t] = (cnt[l.t] || 0) + 1;
      return;
    }
    const li = document.createElement('li');
    const num = document.createElement('span'); num.className = 'num'; num.textContent = id;
    li.appendChild(num);
    const kind = `${KIND_LABEL[l.t] || ''}${l.h ? ` ${l.h}층` : ''}`.trim();
    const v = nameOf(id, l);
    const main = document.createElement('span');
    if (l.n) main.textContent = `${l.n}${l.h ? ` · ${l.h}층` : ''}${l.since ? ` (${l.since}일째부터)` : ''}`;
    else if (v) {
      const q = document.createElement('b'); q.textContent = `'${v.name}'`;
      main.append(q, ` · ${kind} · `);
      const by = document.createElement('a');
      by.href = `https://github.com/${encodeURIComponent(v.by)}`; by.target = '_blank'; by.rel = 'noopener';
      by.textContent = v.by;
      main.append(by, '님이 붙임');
    } else {
      main.textContent = kind + ' · ';
      const a = document.createElement('a');
      a.href = issueUrl(id); a.target = '_blank'; a.rel = 'noopener'; a.className = 'namebtn';
      a.textContent = '이름 붙이기';
      main.appendChild(a);
    }
    li.appendChild(main);
    ul.appendChild(li);
  });
  const rest = Object.entries(cnt).map(([t, n]) => `${KIND_LABEL[t]} ${n}${unit[t] || '개'}`);
  if (rest.length) { const li = document.createElement('li'); li.className = 'rest'; li.textContent = rest.join(', '); ul.appendChild(li); }
  $('#card-line').textContent = born.line;
  $('#card').hidden = false;
  if (!quiet) draw();
}
function closeCard() { selected = null; $('#card').hidden = true; draw(); }

// ── 재생 ─────────────────────────────────────────────
function play() {
  if (playing) return stop();
  if (DAY >= DATA.days.length) setDay(1);
  $('#play').setAttribute('aria-pressed', 'true');
  $('#play').textContent = '멈춤';
  const step = () => {
    if (DAY >= DATA.days.length) return stop();
    setDay(DAY + 1, { animate: true });
    playing = setTimeout(step, DATA.days.length > 120 ? 260 : 520);
  };
  playing = setTimeout(step, 250);
}
function stop() {
  clearTimeout(playing); playing = null;
  $('#play').setAttribute('aria-pressed', 'false');
  $('#play').textContent = '재생';
}

// ── 끌기, 확대 ───────────────────────────────────────
const pointers = new Map();
let dragMoved = false, pinch0 = null;
cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  dragMoved = false;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), z: view.z };
  }
});
cv.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 2 && pinch0) {
    const [a, b] = [...pointers.values()];
    zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch0.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch0.d);
    dragMoved = true;
    return;
  }
  if (Math.abs(dx) + Math.abs(dy) > 0) {
    if (Math.abs(dx) + Math.abs(dy) > 1) dragMoved = true;
    const a = dx / (COS * view.z), b = dy / (0.5 * view.z);
    view.cx -= (a + b) / 2; view.cy -= (b - a) / 2;
    requestDraw();
  }
});
const up = (e) => {
  const was = pointers.has(e.pointerId);
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch0 = null;
  if (was && !dragMoved && e.type === 'pointerup') pick(e.offsetX, e.offsetY);
};
cv.addEventListener('pointerup', up);
cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoomAt(e.offsetX, e.offsetY, view.z * Math.exp(-e.deltaY * 0.0015));
}, { passive: false });

function zoomAt(sx, sy, z) {
  z = Math.max(4, Math.min(70, z));
  const [wx, wy] = unP(sx, sy);
  view.z = z;
  const [nx, ny] = unP(sx, sy);
  view.cx += wx - nx; view.cy += wy - ny;
  requestDraw();
}

function pick(sx, sy) {
  // 건물이 위로 솟아 있으니 앞쪽 블록부터 위로 훑어 봄
  for (let lift = 0; lift <= 3; lift += 0.5) {
    const [wx, wy] = unP(sx, sy + lift * view.z);
    const k = key(Math.floor(wx / S), Math.floor(wy / S));
    if (ST.cells.has(k)) return openCard(k);
  }
  closeCard();
}

// ── 버튼 ─────────────────────────────────────────────
$('#slider').addEventListener('input', (e) => { stop(); setDay(+e.target.value); });
$('#play').addEventListener('click', play);
$('#first').addEventListener('click', () => { stop(); setDay(1); });
$('#prev').addEventListener('click', () => { stop(); setDay(DAY - 1); });
$('#next').addEventListener('click', () => { stop(); setDay(DAY + 1, { animate: true }); });
$('#last').addEventListener('click', () => { stop(); setDay(DATA.days.length); });
$('#latest').addEventListener('click', () => { stop(); setDay(DATA.days.length); });
$('#zin').addEventListener('click', () => zoomAt(W / 2, H / 2, view.z * 1.3));
$('#zout').addEventListener('click', () => zoomAt(W / 2, H / 2, view.z / 1.3));
$('#zfit').addEventListener('click', () => { fit(); draw(); });
$('#light').addEventListener('click', () => {
  lightMode = { auto: 'day', day: 'night', night: 'auto' }[lightMode];
  $('#light').textContent = { auto: '자동', day: '낮', night: '밤' }[lightMode];
  draw();
});
$('#card-close').addEventListener('click', closeCard);
$('#logtoggle').addEventListener('click', () => {
  const open = document.body.classList.toggle('logopen');
  $('#logtoggle').setAttribute('aria-expanded', open);
});
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
  if (e.key === 'ArrowRight') { stop(); setDay(DAY + 1, { animate: true }); e.preventDefault(); }
  else if (e.key === 'ArrowLeft') { stop(); setDay(DAY - 1); e.preventDefault(); }
  else if (e.key === ' ' && e.target === document.body) { play(); e.preventDefault(); }
  else if (e.key === 'Escape') closeCard();
});
window.addEventListener('resize', resize);
setInterval(() => { if (lightMode === 'auto') draw(); }, 5 * 60 * 1000);

// ── 시작 ─────────────────────────────────────────────
async function start() {
  try {
    const res = await fetch('data/city.json', { cache: 'no-cache' });
    DATA = await res.json();
    try { NAMES = await (await fetch('data/names.json', { cache: 'no-cache' })).json() || {}; } catch { NAMES = {}; }
  } catch (e) {
    $('#todayline').textContent = '도시 기록(data/city.json)을 못 읽음. 새로고침해 보기.';
    return;
  }
  const n = DATA.days.length;
  $('#slider').max = n;
  $('#slider').min = 1;
  renderLog();
  renderNames();
  let want = parseInt(location.hash.slice(1), 10);
  if (!(want >= 1 && want <= n)) want = n;
  ST = replay(DATA.days, n);
  W = cv.clientWidth; H = cv.clientHeight;
  fit();
  resize();
  setDay(want, { noHash: !location.hash });
  document.body.classList.add('ready');
}
start();

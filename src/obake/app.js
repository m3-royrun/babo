/* おばけ横丁 — app.js：画面と操作（店の動きは game.js、絵は art.js、音は snd.js） */
const cv = $('#cv'), g = cv.getContext('2d', { alpha: false });
let G = null; // 音のしくみ（16m-snd.js）が見る「いま遊んでいるか」
let dead = 0; // 柵がこわれてからの秒数
let S = null, play = false, paused = false, sp = Math.min(2, Math.max(1, +store.get('sp', 1) || 1));
Object.defineProperty(window, 'view', { get: () => (play ? 'game' : 'play') }); // 00-auth.js も見る（遊んでいる間は「調整中」に切りかえない）
function backupOffer() {}
const save = now => { if (S && play && !dead) Save.put(S, now === true); };
const num = n => (n >= 1e8 ? (n / 1e8).toFixed(1) + '億' : n >= 1e5 ? (n / 1e4).toFixed(1) + '万' : Math.round(n).toLocaleString('ja-JP'));

/* ---------- 大きさ ---------- */
const FY = 0.78, SKY = [['#1a1440', '#33256b', '#4a3a86'], ['#3a1c4a', '#7a3560', '#b5546a'], ['#1c2b5e', '#3c5596', '#6f8ccc']]; // 奥行きのつぶし／町ごとの夜の色（暗・中・明）
const WL = [-0.4, -11, -12.6], WX = [-0.4, 15.9], WY = [-9, 24]; let fine = 2.5 /* 絵の細かさ。重い端末では自動で下げる（なめらかさを先に） */, W = 0, H = 0, U = 40, D = 1, ground = null, cam = { x: 7, y: 8, vx: 0, vy: 0 };
const sx = x => (x - cam.x) * U + W / 2, sy = (y, z = 0) => (y - cam.y) * U * FY - z * U + H * 0.54;
function size() {
  WX[0] = WL[S.town]; W = innerWidth; H = innerHeight; D = Math.min(fine, devicePixelRatio || 1); cv.width = W * D; cv.height = H * D; U = Math.min(W / 8.3, H / 14.5); Art.reset(U, D, S.town); ground = null;
}
const rnd = (s => () => ((s = (s * 16807) % 2147483647) / 2147483647));
/* 動かない物（地面・家・柵）は、1まいの絵にしておく */
function drawGround() {
  const c = document.createElement('canvas'), w = (WX[1] - WX[0]) * U, h = (WY[1] - WY[0]) * U * FY; const DG = Math.min(D, Math.sqrt(12e6 / (w * h))); c.width = w * DG; c.height = h * DG; const x = c.getContext('2d'), P = SKY[S.town], R = rnd(77 + S.town), X = v => (v - WX[0]) * U, Y = v => (v - WY[0]) * U * FY, u = U;
  c.w = w; c.h = h; x.scale(DG, DG); x.lineJoin = 'round'; x.fillStyle = P[1]; x.fillRect(0, 0, w, h);
  for (let r = 0, y = 0; y < h; r++, y += u * 0.62) for (let q = -1; q * u * 1.1 < w; q++) { x.fillStyle = R() < 0.5 ? P[2] + '55' : P[0] + '44'; x.beginPath(); x.roundRect(q * u * 1.1 + (r % 2) * u * 0.55 + 2, y + 2, u * 1.1 - 4, u * 0.62 - 4, u * 0.12); x.fill(); } // 石だたみ
  const glow = (a, b, r, col) => { const q = x.createRadialGradient(X(a), Y(b), 0, X(a), Y(b), r * u); q.addColorStop(0, col); q.addColorStop(1, col.slice(0, 7) + '00'); x.fillStyle = q; x.fillRect(X(a) - r * u, Y(b) - r * u, r * 2 * u, r * 2 * u); };
  glow(8.7, 14.5, 7, '#ffb45a66'); glow(3, 16, 4, '#ffb45a44');
  /* 奥の家なみ */
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) {
    const a = 3.6 + i * 2.6 - (row % 2) * 1.1, b = -5.4 + row * 2.25, hh = 2 * u, ww = 2.45 * u, x0 = X(a), y0 = Y(b); if (a > 16) continue;
    x.fillStyle = P[0]; x.fillRect(x0, y0 - hh, ww, hh); x.fillStyle = ['#ffd27a', '#ffb45a', '#ffe6a6'][Math.floor(R() * 3)]; x.fillRect(x0 + ww * 0.1, y0 - hh * 0.62, ww * 0.34, hh * 0.32); x.fillRect(x0 + ww * 0.56, y0 - hh * 0.62, ww * 0.34, hh * 0.32);
    x.fillStyle = P[0] + 'aa'; for (const k of [0.27, 0.73]) x.fillRect(x0 + ww * k - 1.5, y0 - hh * 0.62, 3, hh * 0.32);
    const N = ['#c7373a', '#27407d', '#2f7d5b', '#8a3fa8'][Math.floor(R() * 4)]; for (let k = 0; k < 4; k++) { x.fillStyle = N; x.beginPath(); x.roundRect(x0 + ww * (0.08 + k * 0.215), y0 - hh * 0.24, ww * 0.195, hh * 0.24, [0, 0, 5, 5]); x.fill(); }
    x.fillStyle = Art.INK; x.beginPath(); x.moveTo(x0 - u * 0.18, y0 - hh * 0.78); x.lineTo(x0 + u * 0.2, y0 - hh * 1.18); x.lineTo(x0 + ww - u * 0.2, y0 - hh * 1.18); x.lineTo(x0 + ww + u * 0.18, y0 - hh * 0.78); x.closePath(); x.fill(); x.strokeStyle = P[2]; x.lineWidth = u * 0.05; for (let k = 1; k < 8; k++) { x.beginPath(); x.moveTo(x0 + (ww * k) / 8, y0 - hh * 1.17); x.lineTo(x0 + (ww * k) / 8, y0 - hh * 0.8); x.stroke(); }
  }
  if (S.town) wild(x, X, Y, u, R); else {
  /* 流し台（切った山をためる所） */
  x.fillStyle = '#2a2f45'; x.strokeStyle = Art.INK; x.lineWidth = u * 0.07; x.beginPath(); x.roundRect(X(0.05), Y(3.6), 3.15 * u, 7.4 * u * FY, u * 0.3); x.fill(); x.stroke(); x.fillStyle = '#3b425e'; x.beginPath(); x.roundRect(X(0.25), Y(3.85), 2.75 * u, 6.9 * u * FY, u * 0.22); x.fill();
  }
  /* 店の床 */
  x.fillStyle = '#0005'; x.fillRect(X(3.3), Y(13.7), 11 * u, 0.5 * u); const bx = X(3.3), by = Y(2.5), bw = 10.9 * u, bh = 10.95 * u * FY; x.fillStyle = '#c98f5c'; x.fillRect(bx, by, bw, bh); x.save(); x.beginPath(); x.rect(bx, by, bw, bh); x.clip();
  for (let r = 0; r < 18; r++) { x.fillStyle = r % 2 ? '#d29a66' : '#c68b57'; const y0 = by + r * u * 0.5; x.fillRect(bx, y0, bw, u * 0.5); x.fillStyle = '#8f5d3677'; x.fillRect(bx, y0, bw, 1.5); for (let k = 0; k < 3; k++) x.fillRect(bx + R() * bw, y0, 1.5, u * 0.5); }
  const q = x.createRadialGradient(X(8.7), Y(8), u, X(8.7), Y(8), 7 * u); q.addColorStop(0, '#ffe2a055'); q.addColorStop(1, '#5a2a4a44'); x.fillStyle = q; x.fillRect(bx, by, bw, bh); x.restore();
  const post = (a, b) => { const x0 = X(a), y0 = Y(b); x.fillStyle = '#7a4a2c'; x.strokeStyle = Art.INK; x.lineWidth = u * 0.045; x.beginPath(); x.roundRect(x0 - u * 0.17, y0 - u * 0.72, u * 0.34, u * 0.78, u * 0.08); x.fill(); x.stroke(); x.fillStyle = '#d9a56d'; x.beginPath(); x.ellipse(x0, y0 - u * 0.7, u * 0.17, u * 0.09, 0, 0, 7); x.fill(); x.stroke(); };
  for (let a = 3.45; a < 14.3; a += 0.36) post(a, 2.55); for (let b = 2.9; b < 13.5; b += 0.42) { post(14.25, b); if (b < 5.2 || b > 10.4) post(3.42, b); }
  for (let i = 0; i < 6; i++) { const a = 4.3 + i * 1.85; Art.put(x, Art.lantern(i % 3), X(a), Y(2.1) - 0.35 * u - u * 0.8, 0.9); glow(a, 2.0, 1.6, '#ffb45a55'); }
  return c;
}

/* 町の外の地面：二丁目＝桟橋と海／三丁目＝雪原 */
function wild(x, X, Y, u, R) {
  const F = Ob.FIELD[S.town], x0 = X(F.x0 - 0.5), x1 = X(3.3), y0 = Y(F.y0 - 0.5), y1 = Y(F.y1 + 0.6), top = Y(WY[0]), H1 = Y(WY[1]);
  if (S.town === 1) {
    const q = x.createLinearGradient(0, Y(-6), 0, Y(20)); q.addColorStop(0, '#f0965f'); q.addColorStop(0.18, '#3b8fa6'); q.addColorStop(1, '#0f4a6e'); x.fillStyle = q; x.fillRect(0, top, x1, H1 - top); x.strokeStyle = '#ffffff30'; x.lineWidth = u * 0.06; for (let i = 0; i < 130; i++) { const a = R() * x1, b = Y(-3 + R() * 26), l = u * (0.3 + R() * 0.6); x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + l / 2, b - u * 0.14, a + l, b); x.stroke(); }
    x.fillStyle = '#0a2c4466'; x.fillRect(x0 + u * 0.2, y0 + u * 0.4, x1 - x0, y1 - y0); for (let y = y0, k = 0; y < y1; y += u * 0.46, k++) { x.fillStyle = k % 2 ? '#a9784d' : '#9c6b42'; x.fillRect(x0, y, x1 - x0, u * 0.44); x.fillStyle = '#5b361f88'; x.fillRect(x0, y + u * 0.42, x1 - x0, 2); for (let i = 0; i < 4; i++) x.fillRect(x0 + R() * (x1 - x0), y, 2, u * 0.44); } x.strokeStyle = Art.INK; x.lineWidth = u * 0.07; x.strokeRect(x0, y0, x1 - x0, y1 - y0);
    for (const [a, b] of Ob.SPOT) { x.fillStyle = '#5b361f'; x.beginPath(); for (let i = 0; i < 14; i++) { const t = (i / 14) * 6.283, r = (i % 2 ? 0.86 : 1.02) * u; x.lineTo(X(a) + Math.cos(t) * r, Y(b) + Math.sin(t) * r * 0.62); } x.fill(); x.fillStyle = '#0f4a6e'; x.beginPath(); x.ellipse(X(a), Y(b), u * 0.72, u * 0.42, 0, 0, 7); x.fill(); }
  } else {
    x.fillStyle = '#dfeafc'; x.fillRect(0, Y(1.5), x1, H1 - Y(1.5)); const q = x.createLinearGradient(0, top, 0, Y(2)); q.addColorStop(0, '#1c2b5e'); q.addColorStop(0.7, '#5a78bd'); q.addColorStop(1, '#a9c4ee'); x.fillStyle = q; x.fillRect(0, top, x1, Y(1.6) - top); x.fillStyle = '#c4d6f3'; for (const [a, b, w] of [[-9, -2.6, 5], [-3.6, -4.2, 6.5], [1.2, -2, 4]]) { x.beginPath(); x.moveTo(X(a) - w * u * 0.5, Y(2)); x.lineTo(X(a), Y(b)); x.lineTo(X(a) + w * u * 0.5, Y(2)); x.fill(); }
    x.fillStyle = '#f7fbff'; x.beginPath(); x.roundRect(x0, y0, x1 - x0 + u, y1 - y0, u * 0.7); x.fill(); x.strokeStyle = '#b4cbed'; x.lineWidth = u * 0.12; x.stroke(); const tree = (a, b, k) => { x.fillStyle = '#20406b33'; x.beginPath(); x.ellipse(X(a), Y(b), u * 0.8 * k, u * 0.3 * k, 0, 0, 7); x.fill(); for (let i = 0; i < 3; i++) { const w = (0.95 - i * 0.22) * k * u, y = Y(b) - i * 0.62 * k * u; x.fillStyle = '#2d6d74'; x.beginPath(); x.moveTo(X(a) - w, y); x.lineTo(X(a), y - 1.15 * k * u); x.lineTo(X(a) + w, y); x.fill(); x.fillStyle = '#f4faff'; x.beginPath(); x.moveTo(X(a) - w * 0.5, y - 0.57 * k * u); x.lineTo(X(a), y - 1.15 * k * u); x.lineTo(X(a) + w * 0.5, y - 0.57 * k * u); x.quadraticCurveTo(X(a), y - 0.35 * k * u, X(a) - w * 0.5, y - 0.57 * k * u); x.fill(); } };
    for (let i = 0; i < 9; i++) tree(-11.6 + i * 1.75 + R() * 0.4, 2.6 + R() * 0.8, 1 + R() * 0.4); for (let i = 0; i < 6; i++) tree(-11.6 + R() * 0.8, 5 + i * 2, 1.1); for (let i = 0; i < 18; i++) tree(-11.5 + R() * 14, 15.4 + R() * 6, 1 + R() * 0.5);
  }
}

/* ---------- 山・行列 ---------- */
const HEAP = (() => { const R = rnd(4242), L = []; for (let i = 0; i < Ob.PILE_MAX; i++) { const k = i / Ob.PILE_MAX, lay = Math.floor(i / 44), s = 1 - lay * 0.1, a = R() * 6.283, r = Math.sqrt(R()) * s; L.push({ i, x: 1.62 + Math.cos(a) * r * 1.15, y: 7.4 + Math.sin(a) * r * 2.85, z: lay * 0.19 + R() * 0.08, k }); } return L.sort((a, b) => a.y + a.z * 0.6 - b.y - b.z * 0.6); })();
const COLS = 13, ROWS = 11; let crowd = [], fx = [], puff = [], txt = [], dist = 0, tsec = 0, spin = 0, mx = 0, my = 0, turn = 1, lv2 = 0, wob = 0, air = 0, sag = 0, sagV = 0;
const heapK = new Float32Array(Ob.PILE_MAX).fill(1), since = {}; /* since … 何かがはずんだ時刻 */
const smooth = k => k * k * (3 - 2 * k), back = k => { const c = 1.9, q = k - 1; return 1 + (c + 1) * q * q * q + c * q * q; };
const hit = k => { const t = tsec - (since[k] ?? -9); if (t > 0.13) since[k] = tsec; }, jig = (k, a = 0.16) => { const t = tsec - (since[k] ?? -9); return t > 0.9 ? 1 : 1 + Math.sin(t * 21) * Math.exp(-t * 6) * a; };
const grow = k => { if (!(k in since)) since[k] = tsec; const t = (tsec - since[k]) / 0.45; return t >= 1 ? 1 : Math.max(0.01, back(t)); };
/* なめらかに追いかける（近づくほどゆっくり。行きすぎない） */
const damp = (o, k, v, to, sec, dt) => { if (dt <= 0) return; const w = 2 / sec, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), c = o[k] - to, q = (o[v] + w * c) * dt; o[v] = (o[v] - w * q) * e; o[k] = to + (c + q) * e; };
const seat = (c, r) => ({ x: 3.4 + c * 0.86 + (r % 2) * 0.3, y: 14.95 + r * 0.72 });
function fillCrowd() { crowd = []; for (let c = 0; c < COLS; c++) { crowd.push([]); for (let r = 0; r < ROWS; r++) crowd[c].push({ ...seat(c, r), v: Math.floor(Math.random() * 5), p: Math.random() * 6 }); } }
const fly = (s, a, b, d = 0.32, up = 1, o = {}) => { if (fx.length < 260) fx.push({ s, a, b, t: 0, d: d * 1.35, up: up * (0.85 + Math.random() * 0.4), r: (Math.random() - 0.5) * 2.4, ...o }); else o.done?.(); };
const pop = (x, y, z, col, n = 6, v = 2.4) => { for (let i = 0; i < n && puff.length < 260; i++) { const a = Math.random() * 6.283; puff.push({ x, y, z, vx: Math.cos(a) * v * Math.random(), vz: 1.5 + Math.random() * v, t: 0, d: 0.35 + Math.random() * 0.35, col, r: 0.05 + Math.random() * 0.07 }); } };
const wad = () => Art.spr('wad', 0.62, 0.42, 0.28, x => { Art.path(x, 'M-.26 -.02 .02 -.13 .27 -.03 -.01 .1z', '#2c8a3d', '#174a25', 0.03); Art.path(x, 'M-.26 -.08 .02 -.19 .27 -.09 -.01 .04z', '#74d05a', '#174a25', 0.03); Art.path(x, 'M-.12 -.075 .13 -.085', null, '#2c8a3d', 0.025); });
const JUICE = ['#ffffff', '#ff8d8a', '#d8f5ff'], kindH = k => (k === 'raw' ? Art.RAWH : Art.DISHH)[S.town], kindS = k => (k === 'raw' ? Art.raw() : Art.dish());
/* 背中の山：持てる数が増えるほど、高く・太くなる（2列ずつ奥行きをつける） */
const per = () => [16, 20, 28, 36, 44][Ob.lv(S, 'cap')] || 44, colOf = i => { const n = per(), c = Math.floor(i / n); return { c: Math.floor(c / 2) + (c % 2) * 0.45, b: (c % 2) * 0.3, z: i % n }; };
const big = () => 1 + Ob.lv(S, 'cap') * 0.07; /* 店主も、LVで大きくなる */
const topOf = i => { const { c, b, z } = colOf(i), h = kindH(S.carry || 'raw'); return { x: S.x - turn * (0.5 + c * 0.6) - bend(z), y: S.y - 0.05 + b, z: 0.45 + z * h }; };
/* 積んだ山のしなり：上ほど大きく曲がり、止まると行きすぎてゆれる */
const bend = i => sag * Math.pow(i, 1.6) * 0.0058 + Math.sin(tsec * 11 - i * 0.42) * wob * i * 0.0032;
const barAt = (w, i) => ({ x: Ob.COUNTER[w].x - 1.05 + (i % 4) * 0.7, y: 13.3 + (Math.floor(i / 4) % 2) * 0.28 - Ob.bow(S, Ob.COUNTER[w].x), z: 0.72 + Math.floor(i / 8) * Art.DISHH[S.town] });
const SPR = (() => { const R = rnd(99); return Array.from({ length: 150 }, (_, i) => ({ x: (R() + R() - 1) * 2.1, y: (R() - 0.5) * 1.5, z: Math.floor(i / 34) * 0.12, r: Math.floor(R() * 3) })); })(), ORD = SPR.map((_, i) => i).sort((a, b) => SPR[a].y - SPR[b].y);
const cashAt = (w, i) => { const q = SPR[i % 150]; return { x: Ob.CASH[w].x + q.x, y: Ob.CASH[w].y + q.y - Ob.bow(S, Ob.CASH[w].x), z: q.z }; };

/* 起きたことを、絵と音にする */
function onEv(e) {
  const p = Ob.price(S), R = Math.random;
  if (e.k === 'cut') { for (let i = Math.min(3, e.n); i > 0; i--) { const h = HEAP[Math.floor(R() * HEAP.length)]; fly(Art.raw(), { x: 1.62 + (R() - 0.5) * 1.3, y: 2.3, z: 0.4 }, { x: h.x, y: 5 + R() * 4, z: 0.55 }, 0.5, 1.2 + R(), { r: 5 + R() * 4 }); } pop(1.62 + (R() - 0.5) * 1.4, 2.2, 0.5, JUICE[S.town], 5, 4); hit('saw'); if (tsec - onEv.c > 0.11) { onEv.c = tsec; Snd.se('cut'); } }
  if (e.k === 'take') { const c = Math.min(e.n, 4), at = Ob.near(e.a, Ob.PILE, 0.1) ? { x: 2.7, y: S.y } : e.a, i0 = S.n - 1; for (let i = 0; i < c; i++) { const m = i ? 1 : e.n - c + 1; air += m; fly(kindS(e.b), { x: at.x + (R() - 0.5) * 0.8, y: at.y + (R() - 0.5) * 0.7, z: 0.4 + i * 0.25 }, null, 0.24 + i * 0.02, 1, { to: () => topOf(Math.max(0, Math.min(i0 - i, S.n - 1))), done: () => { air = Math.max(0, air - m); hit('top'); } }); } if (tsec - onEv.t > 0.04) { onEv.t = tsec; Snd.se('take', { n: (S.n / Ob.cap(S)) * 26 }); } }
  if (e.k === 'drop') { const w = Ob.COUNTER.indexOf(e.a), c = Math.min(e.n, 4); for (let i = 0; i < c; i++) fly(kindS(e.b), topOf(S.n + i), w >= 0 ? barAt(w, Math.min(31, S.bar[w] + i)) : { ...e.a, z: 0.6 }, 0.2 + i * 0.02, 1.1, { done: () => hit(w >= 0 ? 'bar' + w : 'in' + Math.round((e.a.x + 0.75 - Ob.POTX[0]) / 3)) }); if (tsec - onEv.t > 0.04) { onEv.t = tsec; Snd.se('drop', { n: (1 - S.n / Ob.cap(S)) * 26 }); } }
  if (e.k === 'cook') { hit('pot' + e.a); if (tsec - (since['cf' + e.a] ?? -9) > 0.07) { since['cf' + e.a] = tsec; for (let i = Math.min(2, e.n); i > 0; i--) fly(Art.dish(), { x: Ob.POTX[e.a], y: 4.6, z: 1.2 }, { ...Ob.potOut(e.a), z: 0.2 + Math.min(20, S.pots[e.a].out / 4) * Art.DISHH[S.town] }, 0.36, 1.2 + R() * 0.6, { done: () => hit('out' + e.a) }); if (tsec - onEv.k > 0.12) { onEv.k = tsec; Snd.se('cook'); } } }
  /* 一斉に配る：おばけがまとめて飛びあがり、葉っぱが噴き出す */
  if (e.k === 'serve') {
    const w = e.a, c0 = Ob.COUNTER[w], cs = crowd.map((_, i) => i).filter(i => Math.abs(seat(i, 0).x - c0.x) < 3.6), n = Math.min(9, e.n);
    for (let i = 0; i < n; i++) { const c = cs[Math.floor(R() * cs.length)], L = crowd[c], o = L.shift(); L.push({ x: seat(c, ROWS).x + R() - 0.5, y: seat(c, ROWS + 2).y + R(), v: Math.floor(R() * 5), p: R() * 6 }); const x = o.x, y = o.y; fly(Art.dish(), barAt(w, Math.floor(R() * 24)), { x, y, z: 0.7 }, 0.2, 1.2); if (fx.length < 230) fx.push({ gone: o, t: -0.2 - R() * 0.12, d: 0.75 + R() * 0.3, dir: R() < 0.5 ? -1 : 1 }); }
    for (let i = Math.min(12, Math.ceil(e.n * 1.3)); i > 0; i--) { const x = c0.x + (R() - 0.5) * 6, q = cashAt(w, Math.floor(R() * 150)); fly(Art.leaf(Math.floor(R() * 3)), { x, y: 14.6 + R() * 2.4, z: 0.7 }, q, 0.42 + R() * 0.2, 2 + R() * 1.6, { wait: 0.16 + R() * 0.12, r: 9, done: () => hit('cash' + w) }); }
    if (n > 3) for (let i = 0; i < 3; i++) pop(c0.x + (R() - 0.5) * 5, 14.6 + R() * 1.5, 0.9, i % 2 ? '#fff6b0' : '#ffffff', 5, 4); hit('bar' + w); if (tsec - onEv.v > 0.055) { onEv.v = tsec; run = tsec - onEv.v2 > 0.6 ? 0 : run + 1; onEv.v2 = tsec; Snd.se('serve', { n: run }); }
  }
  if (e.k === 'cash') {
    for (let i = 0; i < Math.min(10, e.n); i++) { const q = cashAt(e.a, Math.floor(R() * 150)); fly(Art.leaf(i % 3), q, null, 0.22 + R() * 0.16, 1.2 + R(), { to: e.h ? () => ({ x: S.helper?.x ?? S.x, y: S.helper?.y ?? S.y, z: 0.9 }) : () => ({ x: S.x - turn * 0.4, y: S.y, z: 1.1 }), r: 6, done: () => e.h || hit('wad') }); }
    const at = e.h && S.helper ? S.helper : S, l = txt.find(t => t.sum && t.t < 1.2 && t.h === e.h); if (l) { l.sum += e.b; l.s = '+' + num(l.sum); l.t = Math.min(l.t, 0.25); l.x = at.x; l.y = at.y; l.k = tsec; } else txt.push({ h: e.h, x: at.x, y: at.y, z: e.h ? 2 : 2.6 * big(), t: 0, sum: e.b, k: tsec, s: '+' + num(e.b) }); gain = tsec - onEv.g > 0.5 ? 0 : gain + 1; onEv.g = tsec; Snd.se('cash', { n: gain }); bump($('#cash'));
  }
  if (e.k === 'pay') { for (let i = 0; i < 2; i++) fly(Art.leaf(i), { x: S.x - turn * 0.5, y: S.y, z: 1 }, { x: e.a.x + R() - 0.5, y: e.a.y + (R() - 0.5) * 0.6, z: 0 }, 0.22, 1.3, { r: 5 }); if (tsec - onEv.p > 0.045) { onEv.p = tsec; Snd.se('pay', { n: e.b }); } }
  if (wildEv(e, p, R)) return;
  if (e.k === 'break') smash();
  if (e.k === 'up') levelUp(e);
}
/* 町の外で起きたこと（タコの足・ボス・雪玉）。ここで片づけたら true */
let arcs = [], bossT = 0;
const sum = (o, b, z, h) => { const l = txt.find(t => t.sum && t.t < 1.2 && t.h === h); if (l) { l.sum += b; l.s = '+' + num(l.sum); l.t = Math.min(l.t, 0.25); l.x = o.x; l.y = o.y; l.k = tsec; } else txt.push({ h, x: o.x, y: o.y, z, t: 0, sum: b, k: tsec, s: '+' + num(b) }); };
const quiet = (k, s) => { if (tsec - (onEv['q' + k] ?? -9) < s) return false; onEv['q' + k] = tsec; return true; };
function wildEv(e, p, R) {
  const sp = i => ({ x: Ob.SPOT[i][0], y: Ob.SPOT[i][1] });
  switch (e.k) {
    case 'rise': { const q = sp(e.a); for (let i = 0; i < 3; i++) pop(q.x, q.y, 0.2, i % 2 ? '#ffffff' : '#8fd8ef', 7, 5); if (quiet('sp', 0.3)) Snd.se('splash'); return true; }
    case 'swing': arcs.push({ x: S.x, y: S.y, t: 0, f: e.a, r: Ob.reach(S) }); Snd.se('slash', { n: R() * 9 }); return true;
    case 'slash': for (let i = Math.min(e.b ? 12 : 6, 2 + e.n / 3); i > 0; i--) { const a = R() * 6.283, d = 0.7 + R() * 1.5; fly(Art.raw(), { x: e.a.x, y: e.a.y, z: 0.6 + R() * 2 }, { x: e.a.x + Math.cos(a) * d, y: e.a.y + 0.4 + Math.sin(a) * d * 0.7, z: 0 }, 0.45, 1.3 + R(), { r: 10 }); } pop(e.a.x, e.a.y, 1.2, '#ff9aa0', 6, 5); pop(e.a.x, e.a.y, 1.2, '#ffffff', 5, 5); since['tk' + e.a.x] = tsec; if (e.b) { punch = Math.max(punch, 0.55); slowT = Math.max(slowT, 0.05); Snd.se('chop'); navigator.vibrate?.(20); } return true;
    case 'slam': ups.push({ x: e.a.x, y: e.a.y, t: 0.25, s: 0.45, no: 1 }); pop(e.a.x, e.a.y, 0.1, '#c79a6a', 14, 5); punch = Math.max(punch, 0.5); Snd.se(e.b ? 'ouch' : 'thud'); if (e.b) { navigator.vibrate?.([50, 30, 50]); txt.push({ x: S.x, y: S.y, z: 2.2, t: 0, s: 'いてっ！', big: 1 }); } return true;
    case 'suck': fly(Art.raw(), { ...sp(e.a), z: 0.3 }, { ...Ob.potIn(e.b), z: 0.6 }, 0.45, 2.4, { r: 6 }); return true;
    case 'bhit': S.f.boss && (bossT = tsec); for (let i = 0; i < 8; i++) fly(Art.leaf(i % 3), { x: e.a.x + 1 + R() * 2, y: e.a.y + (R() - 0.5) * 4, z: 1 + R() * 3 }, null, 0.4 + R() * 0.2, 2, { to: () => ({ x: S.x - turn * 0.4, y: S.y, z: 1.1 }), r: 8, done: () => hit('wad') }); pop(e.a.x + 2, e.a.y, 1.8, '#ffffff', 8, 6); sum(S, e.b, 2.6 * big()); Snd.se('chop'); punch = Math.max(punch, 0.3); return true;
    case 'bdead': for (const [c, m] of [['#ffe14d', 50], ['#ffffff', 40], ['#ff7a84', 60]]) pop(e.a.x + 1.5, e.a.y, 2, c, m, 11); for (let i = 0; i < 60; i++) fly(i % 3 ? Art.raw() : Art.leaf(i % 2), { x: e.a.x + 1, y: e.a.y, z: 2 }, { x: e.a.x + 1 + R() * 9, y: e.a.y + (R() - 0.5) * 8, z: 0 }, 0.9 + R() * 0.5, 3 + R() * 3, { r: 12 }); ups.push({ x: e.a.x + 1.5, y: e.a.y, t: 0, s: 1.6 }); punch = 1; flash = 1; slowT = 0.8; Snd.se('crash'); Snd.se('up', { n: 3 }); navigator.vibrate?.([80, 40, 200]); setTimeout(clear, 2600); return true;
    case 'roll': if (R() < 0.5) pop(S.f.ball.x, S.f.ball.y, 0.1, '#ffffff', 2, 2); if (quiet('sn', 0.1)) Snd.se('snow', { n: e.b }); return true;
    case 'full': txt.push({ x: e.a.x, y: e.a.y, z: 2 + Ob.ballR(S.f.ball.m), t: 0, s: '特大！', big: 1 }); pop(e.a.x, e.a.y, 1.5, '#ffe14d', 20, 6); Snd.se('full'); return true;
    case 'man': for (let i = 0; i < 10; i++) fly(Art.leaf(i % 3), { x: e.a.x, y: e.a.y, z: 0.8 }, null, 0.5 + R() * 0.2, 2.4, { to: () => ({ x: S.x, y: S.y, z: 1 }), r: 8, done: () => hit('wad') }); fx.push({ s: Art.man(), a: { ...e.a, z: 0.3 }, b: { x: e.a.x + (e.a.x - S.x) * 2.5, y: e.a.y + (e.a.y - S.y) * 2.5, z: 0 }, t: 0, d: 0.7, up: 4, r: 14 }); pop(e.a.x, e.a.y, 0.7, '#ffffff', 16, 6); sum(e.a, e.b, 1.6, 2); Snd.se('man'); punch = Math.max(punch, 0.35); bump($('#cash')); return true;
    case 'dump': { const n = Math.min(46, 10 + e.n / 8); for (let i = 0; i < n; i++) { const k = i % S.pots.length; fly(Art.raw(), { x: e.a.x + (R() - 0.5) * e.b, y: e.a.y + (R() - 0.5) * e.b, z: R() * e.b * 1.6 }, { ...Ob.potIn(k), z: 0.4 + R() }, 0.5 + R() * 0.45, 2.2 + R() * 2, { r: 9, done: () => hit('in' + k) }); } for (let i = 0; i < 5; i++) pop(e.a.x + 0.4, e.a.y, 1, i % 2 ? '#ffffff' : '#bfe0ff', 14, 7); ups.push({ x: Ob.HOP.x, y: Ob.HOP.y, t: 0.1, s: 0.8, no: 1 }); hit('hop'); punch = Math.max(punch, 0.9); flash = Math.max(flash, 0.3); slowT = Math.max(slowT, 0.08); txt.push({ x: Ob.HOP.x, y: Ob.HOP.y, z: 3.4, t: 0, s: `氷 ${num(e.n)}個！`, big: 1 }); Snd.se('dump'); navigator.vibrate?.(40); return true; }
  }
  return false;
}
/* 町の外を描く */
let snowC = null, snowI = null;
function drawWild(dt) {
  const F = S.f; if (!F) return; const sh = (x, y, r, a) => shadow(x, y, r, a);
  if (S.town === 1) {
    g.strokeStyle = '#ffffff55'; g.lineWidth = 0.07 * U; for (let i = 0; i < 9; i++) { const y = 3.6 + i * 1.25, x = -5.6 - ((i * 1.7) % 3) + Math.sin(tsec * 1.1 + i) * 0.35; g.beginPath(); g.moveTo(sx(x), sy(y)); g.quadraticCurveTo(sx(x + 0.5), sy(y, 0.22), sx(x + 1), sy(y)); g.stroke(); }
    for (const q of F.tel) { const k = 1 - q.t / 0.8; g.fillStyle = `rgba(255,40,40,${0.18 + k * 0.3})`; g.strokeStyle = '#ff3b30'; g.lineWidth = 0.07 * U; g.beginPath(); g.ellipse(sx(q.x), sy(q.y), 0.95 * U, 0.95 * U * FY, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(sx(q.x), sy(q.y), 0.95 * U * k, 0.95 * U * FY * k, 0, 0, 7); g.fill(); }
    for (const k of F.tk) {
      const [x, y] = Ob.SPOT[k.i], n = F.loose[k.i]; g.strokeStyle = '#ffffff66'; g.lineWidth = 0.05 * U; const w = 0.72 + Math.sin(tsec * 3 + k.i) * 0.06; g.beginPath(); g.ellipse(sx(x), sy(y), w * U, w * U * 0.58, 0, 0, 7); g.stroke(); if (n > 0) { const c = Math.min(46, Math.ceil(Math.sqrt(n) * 3)); add(y + 0.9, () => { for (let i = 0; i < c; i++) { const a = i * 2.4, d = 0.55 + Math.sqrt(i) * 0.2; Art.put(g, Art.raw(), sx(x + Math.cos(a) * d), sy(y + 0.35 + Math.sin(a) * d * 0.7, 0.02 + (i % 5) * 0.03)); } }); }
      if (k.hp > 0) { const t = F.tel.find(q => q.i === k.i), up = Math.min(1, k.t / 0.35), h = tsec - (since['tk' + x] ?? -9) < 0.07; add(y + 0.1, () => Art.tentacle(g, sx(x), sy(y), (0.45 + 0.55 * (k.hp / k.max)) * back(up), tsec * 1.3 + k.i * 2, { hit: h, w: 1 + Ob.sawLv(S) * 0.1, tip: t ? { x: sx(t.x), y: sy(t.y), k: Math.max(0, Math.min(1, (0.22 - t.t) / 0.22)) } : null })); }
    }
    if (F.boss) { const B = F.boss, bt = B.t = (B.t || 0) + dt, dn = B.hp <= 0 ? (B.d = (B.d || 0) + dt) : 0, up = Math.min(1, bt / 0.9), y = 8 + (1 - smooth(up)) * 7 + dn * 5, hitN = tsec - bossT < 0.08; add(8.05, () => { g.save(); g.beginPath(); g.rect(0, -H, W, sy(10.4) + H); g.clip(); for (const [a, b, w] of [[-2.6, 1.5, 1.7], [2.3, 1.9, 1.5], [-1.2, 2.2, 1.3]]) Art.tentacle(g, sx(Ob.BOSS.x + a), sy(y + b), 0.9, tsec * 1.6 + a, { w, hit: hitN }); const st = 1 + Math.sin(tsec * 3) * 0.03 + (hitN ? 0.05 : 0); Art.at(g, Art.boss(hitN ? 2 : 1), sx(Ob.BOSS.x) + (hitN ? 5 : 0), sy(y + 1.2), Math.sin(tsec * 1.7) * 0.04, 1.12 * (2 - st), 1.12 * st); g.restore(); }); }
    arcs = arcs.filter(a => { a.t += dt; const k = a.t / 0.2; if (k >= 1) return false; add(a.y + 0.6, () => { const R = a.r * 0.82 * U, w = a.f > 0 ? 0 : Math.PI, a0 = w - 1.9 + k * 2.2 * a.f, x = sx(S.x), y = sy(S.y, 0.8); g.save(); g.translate(x, y); g.scale(1, 0.72); g.globalAlpha = 1 - k; for (const [c, l] of [['#ffffff', 0.5], ['#fff3a0', 0.22]]) { g.strokeStyle = c; g.lineWidth = l * U * (1 - k * 0.6); g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, R, a0 - 0.9, a0 + 0.9); g.stroke(); } g.restore(); g.globalAlpha = 1; }); return true; });
  } else {
    if (!snowC) { snowC = document.createElement('canvas'); snowC.width = Ob.GW; snowC.height = Ob.GH; snowI = snowC.getContext('2d').createImageData(Ob.GW, Ob.GH); } const D1 = snowI.data; for (let i = 0; i < F.snow.length; i++) { const v = 1 - F.snow[i]; D1[i * 4] = 122; D1[i * 4 + 1] = 158; D1[i * 4 + 2] = 214; D1[i * 4 + 3] = v * 175; } snowC.getContext('2d').putImageData(snowI, 0, 0); const Z = Ob.FIELD[2]; g.imageSmoothingEnabled = true; g.drawImage(snowC, sx(Z.x0), sy(Z.y0), Ob.GW * Ob.CELL * U, Ob.GH * Ob.CELL * U * FY);
    for (const m of F.men) if (m.wait <= 0) { sh(m.x, m.y, 0.45, 0.16); add(m.y, () => Art.at(g, Art.man(), sx(m.x + Math.sin(tsec * 1.5 + m.d) * 0.2), sy(m.y, Math.abs(Math.sin(tsec * 4 + m.d * 2)) * 0.18), Math.sin(tsec * 4 + m.d * 2) * 0.1)); }
    const b = F.ball; if (b.wait <= 0) { const R = Ob.ballR(b.m); b.r = (b.r ?? R) + (R - (b.r ?? R)) * Math.min(1, dt * 9); sh(b.x, b.y, b.r * 0.95, 0.2); add(b.y + 0.05, () => { Art.ball(g, sx(b.x), sy(b.y), b.r, b.roll, b.dir); if (b.m >= Ob.ballMax(S)) label('特大！', sx(b.x), sy(b.y, b.r * 2 + 0.35 + Math.sin(tsec * 7) * 0.08), 0.42 * U, '#ffe14d'); }); } else b.r = 0.45;
    add(Ob.HOP.y + 0.5, () => { const j = jig('hop', 0.2); Art.at(g, Art.hopper(), sx(Ob.HOP.x), sy(Ob.HOP.y + 0.5), 0, 2 - j, j); });
    g.fillStyle = '#ffffffcc'; for (let i = 0; i < 34; i++) { const x = ((i * 97.3 + tsec * (14 + (i % 5) * 5) + cam.x * -U * 0.4) % (W + 40) + W + 40) % (W + 40) - 20, y = ((i * 61.7 + tsec * (38 + (i % 7) * 9) - cam.y * U * 0.4) % (H + 20) + H + 20) % (H + 20); FL.push([x, y, 1.4 + (i % 3)]); }
  }
}
const FL = [];
let run = 0, gain = 0, ups = [], punch = 0, slowT = 0, flash = 0;
const bump = el => { if (el.b && tsec - el.b < 0.12) return; el.b = tsec; el.animate?.([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 170, easing: 'ease-out' }); };
/* LV UP：光の柱・衝撃波・一瞬のスロー・画面が寄る・大きな文字 */
const NOTE = { cap: k => [Ob.LV.cap[k - 1], Ob.LV.cap[k], '個'], saw: k => (S.town === 1 ? [Ob.DMG[k - 1], Ob.DMG[k], '枚斬り'] : S.town === 2 ? [Ob.BALL[k - 1], Ob.BALL[k], '個分'] : [Ob.LV.saw[k - 1], Ob.LV.saw[k], '枚／秒']), fire: k => [Ob.LV.fire[k - 1], Ob.LV.fire[k], '杯／秒'], taste: k => [num(Ob.TOWN[S.town].price * Ob.LV.taste[k - 1]), num(Ob.TOWN[S.town].price * Ob.LV.taste[k]), '枚'] };
function levelUp(e) {
  const u = Ob.UP.find(u => u.id === e.b), k = u.k && u.k !== 'pot' ? Ob.lv(S, u.k) : 0, n = S.up.length; ups.push({ x: e.a.x, y: e.a.y, t: 0 }); punch = 1; slowT = 0.3; flash = 0.75;
  for (const [c, m, v] of [['#ffe14d', 30, 8], ['#ffffff', 16, 6], ['#ff7ab0', 14, 7], ['#7fe0ff', 14, 7]]) pop(e.a.x, e.a.y, 0.5, c, m, v); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; fly(Art.leaf(i % 3), { ...e.a, z: 0.4 }, { x: e.a.x + Math.cos(a) * 3.2, y: e.a.y + Math.sin(a) * 2.4, z: 0 }, 0.6, 2.4, { r: 9 }); }
  const N = k ? NOTE[u.k](k) : null; $('#lv').innerHTML = `<b>LV UP!</b><span>${esc(Ob.nameOf(S, u))}${N ? `<i>${N[0]}<em>→</em><strong>${N[1]}</strong><small>${N[2]}</small></i>` : ''}</span>`; const L = $('#lv'); L.classList.remove('on'); void L.offsetWidth; L.classList.add('on'); clearTimeout(levelUp.t); levelUp.t = setTimeout(() => L.classList.remove('on'), 1500 / sp);
  Snd.se('up', { n }); navigator.vibrate?.([25, 30, 60]); save(); if (e.b === 'next') { if (S.f?.boss) { Snd.se('roar'); toast('海から大ダコが来た！ 桟橋のはしで斬りまくれ！'); } else setTimeout(clear, 1500); }
}
Object.assign(onEv, { c: 0, t: 0, v: 0, p: 0, g: -9, r: 0, k: 0, v2: -9 });

/* ---------- 描く ---------- */
const HP = { x: 0, y: 0, f: 1, sp: 0 }, LAY = []; const add = (y, f) => LAY.push({ y, f });
const stack = (s, x, y, n, h, cols, dx, dy, key, max = 80) => { h *= jig(key, 0.22); n = Math.min(n, max); const per = Math.ceil(n / cols.length); for (const [q, [a, b]] of cols.entries()) for (let i = 0; i * cols.length + q < n; i++) Art.put(g, s, sx(x + a * dx), sy(y + b * dy, i * h)); return per; };
const SQ = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]];
const shadow = (x, y, r, a = 0.28) => { g.fillStyle = `rgba(20,10,40,${a})`; g.beginPath(); g.ellipse(sx(x), sy(y), r * U, r * U * 0.4, 0, 0, 7); g.fill(); };
const tray = (x, y, w, h, c) => { g.fillStyle = c; g.strokeStyle = '#5b361f'; g.lineWidth = 0.05 * U; g.beginPath(); g.roundRect(sx(x - w / 2), sy(y - h / 2), w * U, h * U * FY, 0.12 * U); g.fill(); g.stroke(); };
/* 動くベルト。L … 曲がり角の点。item … のせる物 */
function belt(L, item, gap = 0.62, v = 1.5, flow = true) {
  g.lineJoin = 'round'; for (const [c, w] of [['#1b1530', 0.78], ['#3f74c9', 0.7], ['#262c3f', 0.5]]) { g.strokeStyle = c; g.lineWidth = w * U * 0.9; g.beginPath(); L.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](sx(p[0]), sy(p[1]))); g.stroke(); }
  g.setLineDash([0.07 * U, 0.2 * U]); g.lineDashOffset = -((tsec * v * U) % (0.27 * U)); g.strokeStyle = '#4b5470'; g.lineWidth = 0.4 * U; g.beginPath(); L.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](sx(p[0]), sy(p[1]))); g.stroke(); g.setLineDash([]);
  if (!flow) return; let o = (tsec * v) % gap; for (let i = 1; i < L.length; i++) { const [a, b] = [L[i - 1], L[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; o < d; o += gap) Art.put(g, item, sx(a[0] + ((b[0] - a[0]) * o) / d), sy(a[1] + ((b[1] - a[1]) * o) / d, 0.02)); o -= d; }
}
const FONT = '"Potta One","Zen Kaku Gothic New",sans-serif';
function label(t, x, y, px, f = '#fff', s = Art.INK, w = 0.24) { g.font = `${px}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (s) { g.strokeStyle = s; g.lineWidth = px * w; g.strokeText(t, x, y); } g.fillStyle = f; g.fillText(t, x, y); }
function pad(u) {
  const lvn = u.k && u.k !== 'pot' ? Ob.lv(S, u.k) + 2 : 0, nm = lvn ? `${u.n} LV${lvn}` : u.n, p = Ob.padAt(u), G0 = grow('pad' + u.id) * (Ob.near(S, Ob.padAt(u), 0.95) ? 1.05 + Math.sin(tsec * 9) * 0.02 : 1); g.save(); g.translate(sx(p.x), sy(p.y)); g.scale(G0, G0); g.translate(-sx(p.x), -sy(p.y)); const c = Ob.cost(S, u), left = c - (S.paid[u.id] || 0), on = Ob.near(S, p, 0.95), can = S.cash >= left, w = 2.5 * U, h = 1.75 * U * FY, x = sx(p.x) - w / 2, y = sy(p.y) - h / 2, k = 1 - left / c;
  g.beginPath(); g.roundRect(x, y, w, h, 0.18 * U); g.fillStyle = can ? '#2f7d3bcc' : '#3a2440b8'; g.fill(); if (k > 0) { g.save(); g.clip(); g.fillStyle = '#58c04c'; g.fillRect(x, y, w * k, h); g.restore(); }
  g.setLineDash([0.24 * U, 0.16 * U]); g.lineDashOffset = on || can ? -tsec * U * 0.6 : 0; g.strokeStyle = can ? '#d6ff9a' : '#ffffffcc'; g.lineWidth = (on ? 0.1 : 0.06) * U; g.beginPath(); g.roundRect(x, y, w, h, 0.18 * U); g.stroke(); g.setLineDash([]);
  const fs = Math.min(0.31 * U, (w * 0.92) / [...nm].length); label(nm, sx(p.x), sy(p.y) - h * 0.2, fs); const t = num(left), q = 0.42 * U; g.font = `${q}px ${FONT}`; const tw = g.measureText(t).width; Art.put(g, Art.leaf(1), sx(p.x) - tw / 2 - 0.05 * U, sy(p.y) + h * 0.25, 1); label(t, sx(p.x) + 0.2 * U, sy(p.y) + h * 0.21, q, can ? '#f3ffd9' : '#fff'); g.restore();
}
function draw(dt) {
  tsec += dt; if (!ground) ground = drawGround(); g.setTransform(D, 0, 0, D, 0, 0); g.fillStyle = SKY[S.town][1]; g.fillRect(0, 0, W, H); punch = Math.max(0, punch - dt * 2.6); const U0 = U; U *= 1 + Math.sin(punch * Math.PI) * 0.055; g.drawImage(ground, sx(WX[0]), sy(WY[0]), ground.w * (U / U0), ground.h * (U / U0));
  LAY.length = 0; const run = S.raw < Ob.PILE_MAX, lv = Ob.sawLv(S), nP = S.pots.length;
  /* 流れてくる大きな食べ物と、のこぎり */
  if (S.town) drawWild(dt);
  const bx = 1.62, cutY = 2.35; if (!S.town) { if (run) { dist += dt * Ob.cutRate(S) * 0.2; spin += dt * (9 + lv * 4); }
  g.save(); g.beginPath(); g.rect(sx(bx - 1.32), sy(-9.5), 2.64 * U, sy(3.8) - sy(-9.5)); g.clip(); g.fillStyle = '#3f74c9'; g.fillRect(sx(bx - 1.32), sy(-9.5), 2.64 * U, 15 * U); g.fillStyle = '#232940'; g.fillRect(sx(bx - 1.1), sy(-9.5), 2.2 * U, 15 * U); g.fillStyle = '#39415c'; for (let y = -9.5 + ((dist * 1) % 0.5); y < 4; y += 0.5) g.fillRect(sx(bx - 1.05), sy(y), 2.1 * U, 0.12 * U); g.restore();
  g.save(); g.beginPath(); g.rect(sx(-1), 0 - U * 2, 5 * U, sy(cutY) + U * 2); g.clip(); { const LEN = 4.6, GAP = 6.1; for (let k = 2; k >= -1; k--) { const y = cutY + ((dist + 1) % GAP) - k * GAP + LEN * 0.0 + (k < 0 ? 0 : 0); if (y > cutY + LEN + 0.5 || y - LEN < -14) continue; Art.big(g, sx(bx), sy(y), LEN); } } g.restore();
  for (let i = 0; i <= lv; i++) { const a = [0.75, -0.75, 0][i] + Math.sin(tsec * 2.3 + i * 2) * 0.42, y = cutY - (i === 2 ? 1.3 : 0) + Math.sin(tsec * 31 + i) * 0.012; g.save(); g.translate(sx(bx + a), sy(y, 0.1)); g.scale(1, 0.62); g.rotate(spin * (i % 2 ? -1 : 1)); const s = Art.saw(); g.drawImage(s.c, -s.ox * 0.78, -s.oy * 0.78, s.w * 0.78, s.h * 0.78); g.restore(); }
  /* 切った山 */
  const n = Math.min(Ob.PILE_MAX, Math.round(S.raw < 60 ? S.raw : 60 + 200 * Math.sqrt((S.raw - 60) / (Ob.RAW_MAX - 60)))); for (const h of HEAP) { const on = h.i < n; if (!on) { heapK[h.i] = 0; continue; } const k = heapK[h.i] = Math.min(1, heapK[h.i] + dt * 3.2), e = k < 1 ? back(k) : 1, Y = sy(h.y, h.z + (1 - Math.min(1, e)) * 0.9); if (Y > -U && Y < H + U) k < 1 ? k > 0.02 && Art.at(g, Art.raw(), sx(h.x), Y, (1 - k) * 2, Math.max(0.05, e)) : Art.put(g, Art.raw(), sx(h.x), Y); } }
  const R = Art.raw();
  /* 床の上の物 */
  if (!S.town && Ob.has(S, 'feed')) belt([[2.6, 3.5], [Ob.POTX[nP - 1], 3.5]], R, 0.62, 1.6, S.raw > 0);
  if (Ob.has(S, 'line')) belt([[5.2, 6.75], [13.35, 6.75], [13.35, 11.35], [Ob.has(S, 'win2') ? 11.2 : 6.2, 11.35], [6.2, 11.35], [6.2, 12.9]], Art.dish(), 0.8, 2.2, S.pots.some(p => p.out > 0) || S.bar.some(b => b > 0));
  for (const u of Ob.pads(S)) pad(u);
  S.pots.forEach((p, k) => {
    const i = Ob.potIn(k), o = Ob.potOut(k); tray(i.x, i.y + 0.05, 1.25, 1.1, '#a5683d'); tray(o.x, o.y + 0.05, 1.25, 1.1, '#5d4a5c'); add(4.6, () => { const w = p.in > 0, dr = Math.min(1, (tsec - (since['stove' + k] ??= tsec)) / 0.42), up1 = dr < 1 ? (1 - dr * dr) * 7 : 0, G1 = dr < 1 ? 1 : 1 + Math.sin(Math.min(1, (tsec - since['stove' + k] - 0.42) / 0.5) * Math.PI * 3) * 0.16 * Math.max(0, 1 - (tsec - since['stove' + k] - 0.42) / 0.5), j = jig('pot' + k, 0.07) * (w ? 1 + Math.sin(tsec * 6 + k) * 0.012 : 1); Art.at(g, Art.stove(), sx(Ob.POTX[k]), sy(4.6, up1), 0, G1 * (2 - j), (2 - G1) * j); if (dr >= 1 && since['thud' + k] !== 1) { since['thud' + k] = 1; if (tsec - since['stove' + k] < 2) { Snd.se('thud'); punch = Math.max(punch, 0.7); for (let i = 0; i < 3; i++) pop(Ob.POTX[k] + i - 1, 4.7, 0.1, '#e8c79a', 8, 4); } } if (w && Math.random() < dt * 7 && S.town < 2) puff.push({ x: Ob.POTX[k] + Math.random() - 0.5, y: 4.5, z: 1.4, vx: 0.1, vz: 0.9, t: 0, d: 1.1, col: '#ffffff', r: 0.17, st: 1 }); });
    if (!p.in && !p.out) add(5.4, () => { const b = Math.sin(tsec * 5) * 0.06; g.fillStyle = '#fffdf5'; g.strokeStyle = Art.INK; g.lineWidth = 0.05 * U; g.beginPath(); g.arc(sx(Ob.POTX[k]), sy(4.6, 2.15 + b), 0.42 * U, 0, 7); g.fill(); g.stroke(); Art.put(g, R, sx(Ob.POTX[k]), sy(4.6, 2.05 + b)); });
    if (p.in) add(i.y + 0.3, () => stack(R, i.x, i.y, p.in, Art.RAWH[S.town], SQ, 0.56, 0.5, 'in' + k)); if (p.out) add(o.y + 0.32, () => stack(Art.dish(), o.x, o.y, p.out, Art.DISHH[S.town], SQ, 0.56, 0.52, 'out' + k));
  });
  for (let w = 0; w < 2; w++) if (S.bills[w]) { const c = Math.min(150, Math.ceil(S.bills[w] / Ob.price(S))); add(Ob.CASH[w].y - 0.6 - Ob.bow(S, Ob.CASH[w].x), () => { const J = jig('cash' + w, 0.3); for (const i of ORD) if (i < c) { const p = cashAt(w, i); Art.put(g, Art.leaf(SPR[i].r), sx(p.x), sy(p.y, 0.05 + p.z * J)); } }); }
  /* 窓口 */
  for (let w = 0; w < 2; w++) { const open = !w || Ob.has(S, 'win2'), x = Ob.COUNTER[w].x; add(13.5 - Ob.bow(S, x), () => counter(x, open, w)); }
  fence();
  /* お手伝い・店主 */
  const He = S.helper; if (He) add(He.y, () => { HP.f += ((He.face || 1) - HP.f) * Math.min(1, dt * 11); const v = Math.hypot(He.x - HP.x, He.y - HP.y) / Math.max(dt, 0.001); HP.sp += (Math.min(1, dt ? v / 3 : 0) - HP.sp) * Math.min(1, dt * 9); HP.x = He.x; HP.y = He.y; shadow(He.x, He.y, 0.42); for (let i = 0; i < He.n; i++) Art.put(g, He.kind === 'raw' ? Art.raw() : Art.dish(), sx(He.x - HP.f * (0.5 + HP.sp * Math.pow(i, 1.6) * 0.008)), sy(He.y, 0.4 + i * kindH(He.kind || 'dish'))); Art.person(g, 'fox', sx(He.x), sy(He.y), { ph: (He.walk || 0) * 5.2, sp: HP.sp, f: HP.f, tilt: 0.07 * HP.sp, t: tsec + 3, hold: He.n > 0 }); });
  add(S.y, () => {
    const K = big(), ph = (S.walk * 4.2) / K, bob = Math.abs(Math.sin(ph)) * 0.07 * lv2, h = kindH(S.carry || 'raw'), wn = Math.min(60, Math.ceil(Math.pow(S.cash / Ob.price(S), 0.62))), see = Math.max(0, S.n - air), cols = S.n ? colOf(S.n - 1).c + 1 : 0; shadow(S.x, S.y, 0.5 * K - bob); if (S.n) shadow(S.x - turn * (0.3 + cols * 0.3), S.y + 0.1, 0.35 + cols * 0.25, 0.2);
    const wj = jig('wad', 0.35), tj = jig('top', 0.1); for (let i = 0; i < wn; i++) Art.at(g, wad(), sx(S.x - turn * (0.5 + cols * 0.6) - bend(i * 0.8)), sy(S.y, 0.4 + i * 0.1 * wj + bob * 0.6), -sag * i * 0.004);
    if (see) { const s = kindS(S.carry), P = per(); for (const back of [0, 1]) for (let i = 0; i < see; i++) { if (Math.floor(i / P) % 2 !== back) { i += P - 1; continue; } const { c, b, z } = colOf(i); Art.at(g, s, sx(S.x - turn * (0.5 + c * 0.6) - bend(z)), sy(S.y - 0.05 + b, 0.45 + z * h * (1 + (tj - 1) * z * 0.04) + bob * (1 - z * 0.02)), -sag * z * 0.009, i === see - 1 ? tj : 1); } }
    Art.person(g, 'tanuki', sx(S.x), sy(S.y), { ph, sp: lv2, f: turn, tilt: 0.09 * lv2 - (S.n > 12 ? 0.04 : 0), t: tsec, hold: S.n > 0 || wn > 0, k: K }); if (S.n >= Ob.cap(S)) label('まんぱい', sx(S.x), sy(S.y, 2.1 * K + Math.sin(tsec * 6) * 0.05), 0.3 * U, '#ffe27a');
  });
  /* おばけの行列 */
  for (let c = 0; c < COLS; c++) crowd[c].forEach((o, r) => {
    const t = seat(c, r), bw = Ob.bow(S, t.x); t.y -= bw * (1 - r * 0.035); if (dead) { t.y -= 3 + dead * 7; t.x += Math.sin(o.p * 5) * 2; } o.vx ??= 0; o.vy ??= 0; const x0 = o.x, y0 = o.y; damp(o, 'x', 'vx', t.x, 0.42 + (o.p % 1) * 0.2, dt); damp(o, 'y', 'vy', t.y, 0.42 + (o.p % 1) * 0.2, dt); const Y = sy(o.y); if (Y > H + U * 1.4) return;
    const go = Math.min(1, Math.hypot(o.x - x0, o.y - y0) / Math.max(dt, 0.001)), w = tsec * (2.6 + (o.p % 1)) + o.p * 3, hop = r < 3 && S.bar[o.x > 8.7 && Ob.has(S, 'win2') ? 1 : 0] > 0 ? 0.13 : 0.05, q = Math.sin(w), ky = 1 + q * (0.055 + S.push * 0.05) + go * 0.05, mad = S.push > 0.66 && (o.p % 1) < (S.push - 0.55) * 2.4 ? 2 : 0; add(o.y, () => Art.at(g, Art.ghost(o.v, mad), sx(o.x), Y - (0.08 + hop + q * hop) * U, Math.sin(w * 0.5) * 0.07 + (o.vx || 0) * 0.06, 2 - ky, ky));
  });
  LAY.sort((a, b) => a.y - b.y); for (const l of LAY) l.f();
  /* 飛ぶ物・湯気・文字 */
  fx = fx.filter(f => {
    if (f.wait > 0) { f.wait -= dt; return true; } f.t += dt; const k = Math.max(0, f.t / f.d); if (k >= 1) { f.done?.(); return false; }
    if (f.gone) { const o = f.gone, z = k * k * 6; g.globalAlpha = Math.min(1, (1 - k) * 2.5); const st = 1 + Math.sin(Math.min(1, k * 3) * Math.PI * 2) * 0.16; Art.at(g, Art.ghost(o.v, 1), sx(o.x + Math.sin(k * 7) * 0.35 * f.dir), sy(o.y, 0.1 + z), Math.cos(k * 7) * 0.16 * f.dir, 2 - st, st); if (f.t > 0) Art.put(g, Art.dish(), sx(o.x + Math.sin(k * 7) * 0.35 * f.dir), sy(o.y, 0.45 + z), 0.9); g.globalAlpha = 1; return true; }
    const b = f.to ? f.to() : f.b, a = f.a; const e = smooth(k), q = 1 - k; Art.at(g, f.s, sx(a.x + (b.x - a.x) * e), sy(a.y + (b.y - a.y) * e, a.z + (b.z - a.z) * e + Math.sin(k * Math.PI) * f.up), (f.r || 0) * q * q, 1 + Math.sin(k * Math.PI) * 0.18); return true;
  });
  puff = puff.filter(p => { p.t += dt; if (p.t > p.d) return false; const k = p.t / p.d; p.x += p.vx * dt; p.z += p.vz * dt; if (!p.st) p.vz -= 9 * dt; g.globalAlpha = (1 - k) * (p.st ? 0.45 : 1); g.fillStyle = p.col; g.beginPath(); g.arc(sx(p.x), sy(p.y, Math.max(0, p.z)), p.r * U * (p.st ? 1 + k : 1), 0, 7); g.fill(); g.globalAlpha = 1; return true; });
  ups = ups.filter(q => {
    q.t += dt; const k = q.t / 0.9, Z = q.s || 1; if (k >= 1) return false; const x = sx(q.x), y = sy(q.y), f = 1 - k; g.save(); g.globalCompositeOperation = 'lighter'; const w = (1.5 + k * 0.6) * U * Math.min(1, k * 9), G2 = g.createLinearGradient(0, y - 9 * U, 0, y); G2.addColorStop(0, 'rgba(255,225,77,0)'); G2.addColorStop(1, `rgba(255,232,140,${f * 0.85})`); g.fillStyle = q.no ? 'rgba(0,0,0,0)' : G2; g.beginPath(); g.moveTo(x - w * 0.75, y - 9 * U); g.lineTo(x + w * 0.75, y - 9 * U); g.lineTo(x + w, y); g.lineTo(x - w, y); g.fill();
    for (const [d, c] of [[0, '255,240,170'], [0.12, '255,255,255']]) { const e = Math.max(0, k - d), R = (1 - (1 - e) ** 3) * 6.5 * U * Z; g.strokeStyle = `rgba(${c},${Math.max(0, f - d)})`; g.lineWidth = f * 0.55 * U; g.beginPath(); g.ellipse(x, y, R, R * FY, 0, 0, 7); g.stroke(); } g.restore(); return true;
  });
  if (flash > 0) { g.fillStyle = `rgba(255,250,220,${flash * flash * 0.75})`; g.fillRect(0, 0, W, H); flash -= dt * 3.4; }
  txt = txt.filter(t => { t.t += dt; const k = t.t / 1.2; if (k > 1) return false; if (k < 0) return true; g.globalAlpha = Math.min(1, (1 - k) * 3); label(t.s, sx(t.x), sy(t.y, t.z + k * 0.9), (t.sum ? (0.5 + Math.min(0.45, Math.log10(t.sum + 1) * 0.09)) * (1 + Math.max(0, 0.16 - (tsec - t.k)) * 1.6) : 0.5) * U, t.big ? '#ffe27a' : '#c9ff9a'); g.globalAlpha = 1; return true; });
  const al = play ? Math.max(0, S.push - 0.62) / 0.38 : 0; if (al > 0) { const a = al * (0.42 + Math.sin(tsec * 7) * 0.14), q = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.hypot(W, H) * 0.56); q.addColorStop(0, '#ff2a1a00'); q.addColorStop(1, `rgba(255,42,26,${a})`); g.fillStyle = q; g.fillRect(0, 0, W, H); }
  if (FL.length) { g.fillStyle = '#ffffffcc'; for (const [x, y, q] of FL) { g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); } FL.length = 0; }
  /* つぎはここ */
  const h = play && !paused && Ob.hint(S); if (h) { const b = Math.abs(Math.sin(tsec * 4)) * 0.25, a = sx(h.x === Ob.PILE.x ? 2.6 : h.x), y = sy(h.y - (h.y > 11 ? Ob.bow(S, h.x) : 0), 1.5 + b); arrow(a, y, 0); const X = a - sx(S.x), Y = sy(h.y) - sy(S.y), d = Math.hypot(X, Y); if (d > 2.6 * U) { g.globalAlpha = 0.9; arrow(sx(S.x) + (X / d) * 1.35 * U, sy(S.y, 0.4) + (Y / d) * 1.35 * U, Math.atan2(Y, X) - Math.PI / 2, 0.6); g.globalAlpha = 1; } }
  U = U0;
}
function arrow(x, y, a, k = 1) { g.save(); g.translate(x, y); g.rotate(a); g.scale(k * U, k * U); g.beginPath(); g.moveTo(-0.2, -0.75); g.lineTo(0.2, -0.75); g.lineTo(0.2, -0.3); g.lineTo(0.48, -0.3); g.lineTo(0, 0.25); g.lineTo(-0.48, -0.3); g.lineTo(-0.2, -0.3); g.closePath(); g.fillStyle = '#ffe14d'; g.fill(); g.strokeStyle = Art.INK; g.lineWidth = 0.08; g.lineJoin = 'round'; g.stroke(); g.restore(); }
/* 手前の柵：押されると、しなって赤くなる。こわれたら、はじけ飛ぶ */
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const heat = () => Math.max(0, Math.min(1, (S.push - 0.18) / 0.5));
function fence() {
  const h = heat(), A = mix('#7a4a2c', '#b3201c', h), B = mix('#d9a56d', '#ff7a55', h), P = []; for (let x = 3.45; x < 14.4; x += 0.36) if (!Ob.COUNTER.some(c => Math.abs(x - c.x) < 1.6)) P.push(x);
  for (const x of P) { const b = Ob.bow(S, x), sh = S.push > 0.6 ? Math.sin(tsec * 38 + x * 5) * 0.035 * (S.push - 0.6) * 2.5 : 0; add(13.45 - b, () => {
    let X = sx(x + sh), Y = sy(13.5 - b), rot = (Ob.bow(S, x + 0.2) - b) * 1.1 + sh; if (dead) { const v = 3 + ((x * 7.3) % 3); X += Math.sin(x * 9) * dead * 3 * U; Y -= (v * dead - 7 * dead * dead) * U; rot += dead * (x % 2 ? 7 : -6); }
    g.save(); g.translate(X, Y); g.rotate(rot); g.fillStyle = A; g.strokeStyle = Art.INK; g.lineWidth = 0.045 * U; g.beginPath(); g.roundRect(-0.17 * U, -0.7 * U, 0.34 * U, 0.76 * U, 0.08 * U); g.fill(); g.stroke(); g.fillStyle = B; g.beginPath(); g.ellipse(0, -0.68 * U, 0.17 * U, 0.09 * U, 0, 0, 7); g.fill(); g.stroke(); g.restore();
  }); }
}
/* 柵がこわれた：おばけがなだれこんで、おしまい。続きは「最後に広げた所」から（とちゅうで閉じても同じ） */
function smash() {
  if (!play || dead) return; const R = Ob.retry(S); smash.R = R; Save.put(R, true); dead = 0.001; lift(); Snd.se('crash'); navigator.vibrate?.([60, 40, 200]); for (let i = 0; i < 10; i++) pop(4.5 + i, 12, 0.6, i % 2 ? '#d9a56d' : '#7a4a2c', 9, 5);
}
function over() {
  paused = true; const m = Math.floor(S.t / 60), s = Math.floor(S.t % 60), d = $('#dlg'), n = S.up.length;
  d.innerHTML = `<div class="clr"><h2>柵がこわれた！</h2><p>待ちきれないおばけが、<br>なだれこみました。</p><dl><div><dt>もちこたえた時間</dt><dd>${m}分${s}秒</dd></div><div><dt>広げた数</dt><dd>${n}<small> / ${Ob.UP.length}</small></dd></div></dl><button type="button" class="hot" data-a="again">${smash.R.ck ? '最後に広げた所から' : 'もう一度'}</button>${smash.R.ck ? '<button type="button" class="sub" data-a="town">この町のはじめから</button>' : ''}<p class="mute">赤くなる前に、料理を窓口へ出そう</p></div>`; if (!d.open) d.showModal();
}
function counter(x, open, w) {
  const a = sx(x - 1.55), b = 3.1 * U, y = sy(13.5 - Ob.bow(S, x)); g.strokeStyle = Art.INK; g.lineWidth = 0.055 * U; g.fillStyle = open ? mix('#9c5a34', '#c2301f', heat() * 0.8) : '#5f5368'; g.beginPath(); g.roundRect(a, y - 0.62 * U, b, 0.72 * U, 0.08 * U); g.fill(); g.stroke(); g.fillStyle = open ? '#e3b075' : '#81758c'; g.beginPath(); g.roundRect(a - 0.08 * U, y - 0.98 * U, b + 0.16 * U, 0.44 * U, 0.08 * U); g.fill(); g.stroke();
  if (!open) return label('じゅんび中', sx(x), y - 0.24 * U, 0.28 * U, '#fff', null); for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#fff8ea' : ['#c7373a', '#2f7d5b', '#2c6fb5'][S.town]; g.beginPath(); g.roundRect(a + (b * i) / 5, y - 0.52 * U, b / 5, 0.5 * U, [0, 0, 0.1 * U, 0.1 * U]); g.fill(); }
  const n = Math.min(64, S.bar[w]), L = Array.from({ length: n }, (_, i) => barAt(w, i)).map((p, i) => ({ ...p, i })).sort((p, q) => p.y - q.y || p.z - q.z); for (const p of L) Art.put(g, Art.dish(), sx(p.x), sy(p.y, p.z));
}

/* ---------- 動かす ---------- */
const stick = { id: null, x0: 0, y0: 0, x: 0, y: 0 }, keys = new Set(), RAD = 46;
const move = () => { const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0), x = k('ArrowRight', 'd') - k('ArrowLeft', 'a') + stick.x, y = k('ArrowDown', 's') - k('ArrowUp', 'w') + stick.y; return { x, y }; };
cv.addEventListener('pointerdown', e => { if (!play || paused || stick.id !== null) return; intro = 0; stick.id = e.pointerId; stick.x0 = e.clientX; stick.y0 = e.clientY; stick.x = stick.y = 0; try { cv.setPointerCapture(e.pointerId); } catch (x) {} knob(e.clientX, e.clientY); });
cv.addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; let dx = e.clientX - stick.x0, dy = e.clientY - stick.y0; const d = Math.hypot(dx, dy); if (d > RAD) { stick.x0 += dx * (1 - RAD / d); stick.y0 += dy * (1 - RAD / d); dx *= RAD / d; dy *= RAD / d; } stick.x = d < 5 ? 0 : dx / RAD; stick.y = d < 5 ? 0 : dy / RAD; knob(e.clientX, e.clientY); });
const lift = e => { if (e && e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; $('#knob').hidden = true; }; for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, lift);
function knob() { const k = $('#knob'); k.hidden = false; k.style.transform = `translate(${stick.x0}px,${stick.y0}px)`; k.firstElementChild.style.transform = `translate(${stick.x * RAD}px,${stick.y * RAD}px)`; }
addEventListener('keydown', e => { if (play && !paused && /^(Arrow|[wasd]$)/.test(e.key)) { keys.add(e.key); if (e.key[0] === 'A') e.preventDefault(); } }); addEventListener('keyup', e => keys.delete(e.key)); addEventListener('blur', () => { keys.clear(); lift(); });
let last = 0, acc = 0, saveT = 0, intro = 0; /* intro … 開店の前に、切っている所を見せる秒数（さわると飛ばせる） */
/* コマが落ちている端末では、絵の細かさを下げて、なめらかさを守る */
let slow = 0, cnt = 0;
function pace(real) { if (!play || paused) return; cnt++; if (real > 0.0215 && real < 0.09) slow++; if (cnt < 150) return; if (slow > 60 && fine > 1.25) { fine = fine > 2 ? 2 : fine > 1.5 ? 1.5 : 1.25; size(); } cnt = slow = 0; }
function frame(t) {
  requestAnimationFrame(frame); let real = Math.min(0.1, (t - last) / 1000 || 0); last = t; for (const h of [60, 120]) if (Math.abs(real - 1 / h) < 0.0022) real = 1 / h; /* 画面の書きかえの、わずかなばらつきを消す */ pace(real); if (!S || document.hidden) return; slowT = Math.max(0, slowT - real); const dt = paused ? 0 : real * (play ? sp : 1) * (slowT > 0 ? 0.22 : 1);
  if (dt) { const w = play && intro <= 0 ? move() : { x: 0, y: 0 }, l = Math.hypot(w.x, w.y); if (l > 1) { w.x /= l; w.y /= l; } const ea = 1 - Math.exp(-dt * (l > 0.05 ? 13 : 17)); mx += (w.x - mx) * ea; my += (w.y - my) * ea; if (!l && Math.hypot(mx, my) < 0.09) mx = my = 0; const m = { x: mx, y: my }; acc += dt; while (acc > 0) { const d = Math.min(acc, 1 / 40); acc -= d; Ob.step(S, d, m, !play || intro > 0); if (S.push >= 1) break; } for (const e of S.ev) onEv(e); S.ev.length = 0; if (dead && (dead += real) > 1.9 && !paused) over(); if (play && !dead && S.push > 0.62 && tsec - onEv.r > 1.5 - S.push) { onEv.r = tsec; Snd.se('creak', { n: S.push }); if (!store.get('seen2', false)) { store.set('seen2', true); toast('柵が曲がってきた！ 料理を窓口へ運ぼう'); } if (S.push > 0.8) navigator.vibrate?.(25); } turn += (S.face - turn) * (1 - Math.exp(-dt * 13)); lv2 += (Math.min(1, Math.hypot(mx, my)) - lv2) * (1 - Math.exp(-dt * 14)); const n = Math.ceil(dt / 0.008); for (let i = 0; i < n; i++) { const d = dt / n; sagV += ((mx * 1.5 - sag) * 95 - sagV * 6.5) * d; sag += sagV * d; } wob += (Math.min(1, Math.abs(sagV) * 0.12 + lv2 * 0.35) - wob) * (1 - Math.exp(-dt * 5)); }
  const vw = W / U / 2, LX = [0.2, -9.6, -11.2][S.town], tx = Math.min(15.3 - vw, Math.max(LX + vw, S.x - (S.town ? (S.x < 3.4 ? (S.f?.boss ? 1.6 : 0) : 0) : Math.max(0, 6.8 - S.x) * 0.75) + mx * (S.town ? 1.3 : 0.9))), ty = Math.min(15.2, Math.max(5.2, S.y - 0.3 + my * 0.8)), see = !play || intro > 0, ease = see ? 0.5 : tsec - seen < 1.6 ? 0.55 : 0.24; if (see) seen = tsec; if (play && intro > 0) intro -= real; if (W / U > 15 && !S.town) cam.x = 7.75; else damp(cam, 'x', 'vx', see ? [0.2 + vw, -0.4, -2.6][S.town] : tx, ease, real); damp(cam, 'y', 'vy', see ? [play ? 2.6 : 3.4, 8, 8][S.town] : ty, ease, real);
  draw(dt); hud(); if (play && !paused && (saveT += real) > 3) { saveT = 0; save(); }
}
let seen = -9, shown = ''; function hud() { const s = num(S.cash); if (s !== shown) { shown = s; $('#cash b').textContent = s; } const B = S.f?.boss, bo = $('#boss'); if (!!B === bo.hidden) bo.hidden = !B; if (B) bo.style.setProperty('--p', Math.max(0, B.hp / B.max)); const f = $('#fen'), p = Math.round(S.push * 100); if (f.v !== p) { f.v = p; f.style.setProperty('--p', S.push); f.className = p > 62 ? 'hi' : p > 35 ? 'mid' : ''; f.setAttribute('aria-valuenow', p); } }

/* ---------- まわりの画面 ---------- */
const T = () => Ob.TOWN[S.town], place = () => `${T().name}　${T().shop}${S.lap > 1 ? `（${S.lap}周目）` : ''}`;
const SAY = ['', '桟橋へ行こう！ 近づくだけで、大ダコの足を斬ります。赤い丸からは逃げて！', '雪玉を押して転がそう！ 大きくしたら、雪の機械へドーン！'];
function load(s) { S = s; dead = 0; S.f = Ob.field(S); arcs = []; if (S.t === 0) for (let i = 0; i < 60; i++) Ob.step(S, 1 / 30, { x: 0, y: 0 }, true), (S.t = 0); S.ev = []; fx = []; puff = []; txt = []; dist = 0; mx = my = sag = sagV = wob = air = lv2 = 0; turn = S.face; if (S.helper) Object.assign(HP, { x: S.helper.x, y: S.helper.y }); for (const k in since) delete since[k]; heapK.fill(1); for (const u of Ob.pads(S)) since['pad' + u.id] = -9; S.pots.forEach((_, k) => { since['stove' + k] = -9; since['thud' + k] = 1; }); ups = []; punch = slowT = flash = 0; fillCrowd(); size(); cam = { x: [0.2 + W / U / 2, -0.4, -2.6][S.town], y: [3.4, 8, 8][S.town], vx: 0, vy: 0 }; $('#town').textContent = place(); }
let wait = false;
/* アカウントの店とくらべる（開いた時・画面に戻った時） */
async function meet(first) {
  const r = await Save.sync(); wait = false; if (r?.take) { if (!play) title(); else { shut(); load({ ...Ob.fresh(), ...r.take }); begin(); toast('ほかの端末の続きを読みこみました'); } return; } if (r?.ask) return choose(r.ask); if (first && !play) title();
}
function choose(c) {
  if (play) { paused = true; lift(); } else title(); const o = Save.get(), line = q => `<b>${esc(`${Ob.TOWN[q.town].name}　${Ob.TOWN[q.town].shop}${q.lap > 1 ? `（${q.lap}周目）` : ''}`)}</b><small>広げた数 ${q.up.length}・葉っぱ ${num(q.cash)}・${new Date(q.at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small>`, d = $('#dlg'); choose.c = c;
  d.innerHTML = `<h2>どちらの続きで<br>遊びますか？</h2><p>ほかの端末でも、店が進んでいます。えらばなかったほうは消えます。</p><button type="button" class="sub two" data-a="mine"><i>この端末の店</i>${line(o)}</button><button type="button" class="sub two" data-a="theirs"><i>ほかの端末の店</i>${line(c)}</button>`; if (!d.open) d.showModal();
}
function title() {
  play = false; paused = false; G = null; lift(); let o = Save.get(); const ok = !!o; if (ok && o.up.includes('next')) o = Ob.next(o); /* 次の町へ行く画面で閉じた時 */ load(ok ? { ...Ob.fresh(), ...o } : Ob.fresh()); document.body.className = 'ti';
  $('#ti').innerHTML = `<h1 class="logo" aria-label="おばけ横丁"><i>広告のまま遊べる</i><span>おばけ</span><b>横丁</b></h1><div class="tb"><p>切って、運んで、煮こんで。<br>腹ぺこのおばけに、どんどん出そう！</p>${wait ? '<button type="button" class="hot" disabled>店のようすを見ています…</button>' : ok ? `<button type="button" class="hot" data-a="go">つづきから<small>${esc(place())}</small></button><button type="button" class="sub" data-a="fresh">はじめから</button>` : '<button type="button" class="hot" data-a="go">店をひらく</button>'}<a class="home" href="${esc(CFG.home)}">ホームに戻る</a></div>`;
}
function begin() { play = true; paused = false; G = { over: null }; document.body.className = 'on'; acc = 0; if (S.t < 1) intro = 2.6; save(); if (S.town && S.t < 30) toast(SAY[S.town]); else if (!store.get('seen', false)) { store.set('seen', true); toast('画面をなぞると歩きます。黄色い矢印の所へ行ってみよう'); } }
function clear() {
  if (!play) return; paused = true; lift(); Snd.se('win'); const m = Math.floor(S.t / 60), s = Math.floor(S.t % 60), n = Ob.TOWN[(S.town + 1) % Ob.TOWN.length], rap = S.town + 1 >= Ob.TOWN.length; const d = $('#dlg');
  d.innerHTML = `<div class="clr"><h2>${S.town === 1 ? '大ダコを、<br>やっつけた！' : `${T().name}のおばけ、<br>みんなまんぷく！`}</h2><dl><div><dt>かかった時間</dt><dd>${m}分${s}秒</dd></div><div><dt>これまでに出した数</dt><dd>${num(S.served)}</dd></div></dl><p>${rap ? `ひとまわりしました！ 次は${S.lap + 1}周目の${n.shop}です` : `次は${n.name}で、${n.shop}をひらこう`}</p><button type="button" class="hot" data-a="next">${rap ? 'もうひとまわり' : '次の町へ'}</button></div>`; d.showModal();
}
function menu() {
  if (dead) return;
  paused = true; lift(); save(); const d = $('#dlg');
  d.innerHTML = `<h2>ひとやすみ</h2><section>${Snd.sliders()}</section><section><h3>進む速さ</h3><label class="spd"><input type="range" min="1" max="2" step="0.1" value="${sp}" data-o="sp" aria-label="進む速さ"><output>${sp.toFixed(1)}倍</output></label></section><button type="button" class="hot" data-a="back">店にもどる</button><button type="button" class="sub" data-a="quit">タイトルへ</button><p class="mute">ここまでの店は、自動で保存しています</p>`; d.showModal();
}
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 4200); }
const shut = () => $('#dlg').close(), unpause = () => { paused = false; keys.clear(); };
const ACT = {
  again() { shut(); load(smash.R); begin(); }, town() { shut(); load(Ob.fresh(S.town, S.lap, S)); begin(); },
  mine() { Save.mine(choose.c); shut(); if (play) unpause(); }, theirs() { Save.use(choose.c); shut(); play = false; title(); },
  go: begin, menu, back() { shut(); unpause(); }, quit() { save(true); shut(); title(); },
  fresh() { const d = $('#dlg'); d.innerHTML = '<h2>はじめからにしますか？</h2><p>いまの店は消えます。</p><button type="button" class="hot" data-a="wipe">はじめから遊ぶ</button><button type="button" class="sub" data-a="stay">やめておく</button>'; d.showModal(); },
  stay: shut, wipe() { shut(); load(Ob.fresh()); begin(); }, next() { shut(); load(Ob.next(S)); unpause(); intro = 2.6; save(true); toast(SAY[S.town] || `${T().shop}、開店！`); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) ACT[b.dataset.a]?.(); });
document.addEventListener('input', e => { if (e.target.dataset.o === 'sp') { sp = Math.min(2, Math.max(1, +e.target.value || 1)); store.set('sp', sp); e.target.nextElementSibling.textContent = sp.toFixed(1) + '倍'; } });
$('#dlg').addEventListener('cancel', e => { e.preventDefault(); if ($('#dlg [data-a=back]')) ACT.back(); else if ($('#dlg [data-a=stay]')) shut(); });
document.addEventListener('visibilitychange', () => { if (!S) return; if (document.hidden) { if (play && !paused && !dead) menu(); save(true); } else if (!wait && !dead) meet(false); });
addEventListener('pagehide', () => save(true)); addEventListener('resize', () => S && size());
let begun = false; function startApp() { if (begun) return; begun = true; Save.init(); wait = !!SB.session && navigator.onLine; title(); if (wait) { meet(true); setTimeout(() => { if (wait) { wait = false; title(); } }, 5000); } requestAnimationFrame(frame); document.fonts?.load(`20px ${FONT}`, [...new Set(Ob.UP.map(u => u.n).join('') + 'まんぱいじゅんび中！+0123456789.,万億')].join('')).catch(() => {}); }
keepFresh(() => !play);
authCheck();

/* おばけ横丁 — art.js：絵（全部コードで描く。よく使う絵は先に小さな絵にしておいて、はりつけるだけにする）
 * 1歩＝U ピクセル。どの絵も、足元のまん中が (0,0)、上がマイナス */
const Art = (() => {
  let U = 40, D = 1, town = 0; const C = new Map(); const INK = '#1b1530';
  const reset = (u, d, t) => { U = u; D = d; town = t; C.clear(); };
  /* w,h … 絵の大きさ（歩）。up … 足元から上の高さ */
  function spr(key, w, h, up, f) { let s = C.get(key); if (!s) { const c = document.createElement('canvas'); c.width = Math.ceil(w * U * D); c.height = Math.ceil(h * U * D); const x = c.getContext('2d'); x.scale(U * D, U * D); x.translate(w / 2, up); x.lineJoin = x.lineCap = 'round'; f(x); s = { c, w: w * U, h: h * U, ox: (w / 2) * U, oy: up * U }; C.set(key, s); } return s; }
  const out = (g, s, x, y, k) => { const c = g.canvas, m = 1.3 * k; return x + s.w * m < 0 || y + s.h * m < 0 || (x - s.w * m) * D > c.width || (y - s.h * m) * D > c.height; }; /* 画面の外は描かない */
  const put = (g, s, x, y, k = 1, flip = 1) => { if (out(g, s, x, y, k)) return; if (flip === 1 && k === 1) return g.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h); g.save(); g.translate(x, y); g.scale(k * flip, k); g.drawImage(s.c, -s.ox, -s.oy, s.w, s.h); g.restore(); };
  const el = (x, a, b, r, q, f, s, w = 0.05, t = 0) => { x.beginPath(); x.ellipse(a, b, r, q, t, 0, 7); if (f) { x.fillStyle = f; x.fill(); } if (s) { x.strokeStyle = s; x.lineWidth = w; x.stroke(); } };
  const rr = (x, a, b, w, h, r, f, s, l = 0.05) => { x.beginPath(); x.roundRect(a, b, w, h, r); if (f) { x.fillStyle = f; x.fill(); } if (s) { x.strokeStyle = s; x.lineWidth = l; x.stroke(); } };
  const path = (x, d, f, s, w = 0.05) => { const p = new Path2D(d); if (f) { x.fillStyle = f; x.fill(p); } if (s) { x.strokeStyle = s; x.lineWidth = w; x.stroke(p); } };
  /* 回す・のばす・ちぢめる（足元を中心に） */
  const at = (g, s, x, y, rot = 0, kx = 1, ky = kx) => { if (out(g, s, x, y, Math.max(1, Math.abs(kx), Math.abs(ky)))) return; const c = Math.cos(rot) * D, n = Math.sin(rot) * D; g.setTransform(c * kx, n * kx, -n * ky, c * ky, x * D, y * D); g.drawImage(s.c, -s.ox, -s.oy, s.w, s.h); g.setTransform(D, 0, 0, D, 0, 0); };
  /* 店の人：たぬき（店主）と、きつね（お手伝い）。部品に分けて、つなぎ目で少しずつ動かす（パラパラしないように） */
  const PAL = { fox: ['#e88a3a', '#fff3df', '#fff3df'], tanuki: ['#8a5a3c', '#f2ddb8', '#4a2f25'] };
  const part = (k, n) => { const fx = k === 'fox', [B, L, P] = PAL[k]; return {
    tail: () => spr(k + 'tail', 1, 1, 0.85, x => { path(x, 'M.2 0C-.5 .02 -.42 -.72 -.1 -.68 -.2 -.36 .02 -.24 .24 -.24z', B, INK); path(x, 'M-.27 -.6C-.34 -.78 -.2 -.8 -.1 -.68L-.15 -.46z', fx ? '#fff' : P); }),
    foot: () => spr(k + 'foot', 0.5, 0.4, 0.25, x => el(x, 0, -0.06, 0.18, 0.115, P, INK)),
    arm: () => spr(k + 'arm', 0.5, 0.7, 0.15, x => path(x, 'M-.1 -.02C-.13 .3 -.1 .42 0 .42S.13 .3 .1 -.02Q0 -.12 -.1 -.02z', B, INK)),
    body: () => spr(k + 'body', 1.2, 1.2, 1.05, x => { path(x, 'M-.42 -.06C-.5 -.55 -.36 -.9 0 -.9S.5 -.55 .42 -.06Q0 .1 -.42 -.06z', B, INK); path(x, 'M-.34 -.57H.34V-.1Q0 .05 -.34 -.1z', fx ? '#c7373a' : '#27407d', INK); el(x, 0, -0.32, 0.13, 0.13, '#fff'); x.fillStyle = fx ? '#c7373a' : '#27407d'; x.font = '900 .18px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(fx ? '手' : '店', 0, -0.31); }),
    knot: () => spr(k + 'knot', 0.6, 0.6, 0.3, x => path(x, 'M0 -.05.26 -.18.2 .02.3 .12.02 .05z', '#fff', INK, 0.04)),
    head: () => spr(k + 'head', 1.3, 1.25, 1.1, x => {
      if (fx) path(x, 'M-.42 -.5-.42 -1-.1 -.74zM.42 -.5 .42 -1 .1 -.74z', B, INK); else { el(x, -0.34, -0.74, 0.15, 0.15, P, INK); el(x, 0.34, -0.74, 0.15, 0.15, P, INK); }
      el(x, 0, -0.38, 0.5, 0.42, B, INK); path(x, 'M0 -.55C.2 -.67 .53 -.36 .36 -.15 .2 .02 -.2 .02 -.36 -.15 -.53 -.36 -.2 -.67 0 -.55z', L); if (!fx) { el(x, -0.21, -0.36, 0.16, 0.135, P, null, 0, 0.5); el(x, 0.21, -0.36, 0.16, 0.135, P, null, 0, -0.5); }
      el(x, -0.19, -0.36, 0.06, n ? 0.012 : 0.075, fx || n ? (n && !fx ? '#fff' : INK) : '#fff'); el(x, 0.19, -0.36, 0.06, n ? 0.012 : 0.075, fx || n ? (n && !fx ? '#fff' : INK) : '#fff'); if (!fx && !n) { el(x, -0.18, -0.35, 0.032, 0.045, INK); el(x, 0.2, -0.35, 0.032, 0.045, INK); }
      el(x, 0, -0.23, 0.075, 0.055, INK); path(x, 'M-.11 -.13Q-.05 -.07 0 -.14 .05 -.07 .11 -.13', null, INK, 0.035); el(x, -0.34, -0.2, 0.065, 0.04, '#f08c86'); el(x, 0.34, -0.2, 0.065, 0.04, '#f08c86'); path(x, 'M-.49 -.53Q0 -.8 .49 -.53L.48 -.42Q0 -.68 -.48 -.42z', '#fff', INK, 0.04); el(x, 0, -0.655, 0.055, 0.055, '#d8363a');
    }) }; };
  /* ph … 歩きの進み（ラジアン）／sp … いまの速さ 0〜1／f … 向き（-1〜1 をなめらかに）／tilt … 体のかたむき／t … 時刻 */
  function person(g, k, x, y, { ph, sp, f, tilt, t, hold, k: K = 1 }) {
    const P = part(k, (t * 0.37 + (k === 'fox' ? 0.4 : 0)) % 1 < 0.035 ? 1 : 0), s = Math.sin(ph), c = Math.cos(ph), kx = Math.sign(f || 1) * Math.max(0.3, Math.abs(f)) * K, br = Math.sin(t * 2.6) * 0.014 * (1 - sp), up = Math.abs(s) * 0.1 * sp, ky = 1 + br + (Math.abs(s) - 0.55) * 0.09 * sp, q = (a, b) => [x + a * kx * U, y - b * K * U], put2 = (sp2, a, b, rot = 0, sx = 1, sy = 1) => { const [X, Y] = q(a, b); at(g, sp2, X, Y, rot * Math.sign(kx), kx * sx, K * sy); };
    put2(P.tail(), -0.3, 0.22 + up, Math.sin(t * 3.4 + ph * 0.5) * 0.16 - 0.25 * sp); put2(P.arm(), 0.36, 0.72 + up, hold ? 0.5 - s * 0.25 * sp : -0.35 - s * 0.85 * sp);
    put2(P.foot(), -0.18 + c * 0.2 * sp, Math.max(0, -s) * 0.2 * sp, -Math.max(0, -s) * 0.5 * sp); put2(P.foot(), 0.18 - c * 0.2 * sp, Math.max(0, s) * 0.2 * sp, -Math.max(0, s) * 0.5 * sp);
    put2(P.body(), 0, 0.06 + up, tilt + s * 0.045 * sp, 1 - (ky - 1) * 0.8, ky); put2(P.arm(), -0.37, 0.72 + up, hold ? -2.5 + s * 0.12 * sp : 0.35 + s * 0.85 * sp);
    const hx = tilt * 0.75, hy = 0.8 * ky + up + Math.sin(ph * 2 - 0.9) * 0.025 * sp; put2(P.knot(), 0.44 + hx, hy + 0.47, Math.sin(t * 5 + 1) * 0.12 + (sp > 0.3 ? Math.sin(t * 17) * 0.25 : 0)); put2(P.head(), hx, hy, tilt * 0.7 - s * 0.04 * sp, 1, 1 + br);
  }
  /* おばけのお客さん。v … 種類、h … うれしい顔 */
  const ghost = (v, h) => spr('g' + v + h, 1.1, 1.35, 1.2, x => {
    const c = ['#f4f6ff', '#cfe9ff', '#ffe3ef', '#dcf5dc', '#fff0c8'][v], e = ['#aab2d8', '#8fbbe0', '#e0a7c0', '#9cc79c', '#d9bf79'][v];
    path(x, 'M-.4 -.12C-.5 -.7 -.4 -1.08 0 -1.08S.5 -.7 .4 -.12Q.3 .04 .2 -.08 .1 .06 0 -.06 -.1 .06 -.2 -.08 -.3 .04 -.4 -.12z', c, e, 0.045); path(x, 'M-.42 -.52Q-.6 -.62 -.52 -.36L-.42 -.34zM.42 -.52Q.6 -.62 .52 -.36L.42 -.34z', c, e, 0.045);
    if (v === 3) { el(x, 0, -0.76, 0.18, 0.18, '#fff', INK, 0.035); el(x, 0, -0.75, 0.08, 0.09, INK); } else if (h === 2) { path(x, 'M-.26 -.88-.09 -.8M.26 -.88 .09 -.8', null, INK, 0.05); el(x, -0.16, -0.72, 0.06, 0.075, INK); el(x, 0.16, -0.72, 0.06, 0.075, INK); } else if (h) path(x, 'M-.24 -.74Q-.16 -.86 -.08 -.74M.08 -.74Q.16 -.86 .24 -.74', null, INK, 0.05); else { el(x, -0.16, -0.76, 0.06, 0.085, INK); el(x, 0.16, -0.76, 0.06, 0.085, INK); el(x, -0.14, -0.79, 0.02, 0.025, '#fff'); el(x, 0.18, -0.79, 0.02, 0.025, '#fff'); }
    if (h === 2) path(x, 'M-.14 -.44Q0 -.62 .14 -.44 .1 -.38 0 -.4 -.1 -.38 -.14 -.44z', '#7d2338', INK, 0.03); else if (h) path(x, 'M-.12 -.58H.12Q.1 -.42 0 -.42T-.12 -.58z', '#b23a4e', INK, 0.03); else { el(x, 0, -0.54, 0.06, 0.05, '#7d4a63'); path(x, 'M.05 -.52Q.09 -.4 .04 -.38 0 -.42 .05 -.52', '#8fd3ff'); } el(x, -0.27, -0.62, 0.06, 0.035, '#f7a6b0'); el(x, 0.27, -0.62, 0.06, 0.035, '#f7a6b0');
    if (v === 0) path(x, 'M-.2 -1.02 0 -1.2 .2 -1.02 .24 -.94Q0 -1.02 -.24 -.94z', '#fff', e, 0.035); if (v === 1) path(x, 'M0 -1.06Q-.02 -1.22 .16 -1.2 .1 -1.12 0 -1.06', '#69c26d', INK, 0.03); if (v === 4) { path(x, 'M-.28 -.96-.2 -1.18-.12 -1.02zM.28 -.96 .2 -1.18 .12 -1.02z', '#ff9f5a', INK, 0.03); }
  });
  /* 材料の1枚（厚み h）と、できた料理 */
  const RAWH = [0.13, 0.14, 0.15], DISHH = [0.17, 0.15, 0.24];
  const raw = () => spr('raw', 0.8, 0.62, 0.42, x => {
    if (town === 0) { el(x, 0, -0.08, 0.33, 0.21, '#d9e2c6', INK, 0.035); el(x, 0, -0.17, 0.33, 0.21, '#fdfdf4', INK, 0.035); el(x, 0, -0.17, 0.22, 0.13, null, '#dfe7cf', 0.03); el(x, 0, -0.17, 0.07, 0.04, '#e9efdc'); }
    if (town === 1) { el(x, 0, -0.08, 0.32, 0.21, '#a92f3b', INK, 0.035); el(x, 0, -0.17, 0.32, 0.21, '#e0525a', INK, 0.035); el(x, 0, -0.17, 0.23, 0.14, '#fff1ea'); el(x, 0, -0.17, 0.06, 0.04, '#f3cdc6'); }
    if (town === 2) { path(x, 'M-.3 -.2 .02 -.36 .32 -.22 .32 -.06 0 .1 -.3 -.04z', '#8fd0f2', INK, 0.035); path(x, 'M-.3 -.2 .02 -.36 .32 -.22 0 -.06z', '#eafaff', INK, 0.03); path(x, 'M-.14 -.2 .02 -.27', null, '#fff', 0.04); }
  });
  const dish = () => spr('dish', 0.86, 0.95, 0.72, x => {
    if (town === 0) { path(x, 'M-.36 -.26C-.34 .02 -.2 .06 0 .06S.34 .02 .36 -.26z', '#b8343a', INK, 0.035); el(x, 0, -0.26, 0.36, 0.17, '#7c2329', INK, 0.035); el(x, 0, -0.25, 0.29, 0.12, '#d79a4a'); el(x, -0.1, -0.28, 0.13, 0.08, '#f8f0d8', '#b98a4c', 0.02); path(x, 'M.02 -.24 .16 -.42 .26 -.24z', '#8d8a90', INK, 0.02); el(x, 0.06, -0.2, 0.07, 0.05, '#c98a52', '#7c4a22', 0.02); }
    if (town === 1) { path(x, 'M-.4 -.2-.3 .05H.3L.4 -.2z', '#e9c989', INK, 0.035); for (const [a, b] of [[-0.2, -0.24], [0.2, -0.24], [0, -0.17]]) { el(x, a, b, 0.17, 0.15, '#c9772f', INK, 0.025); path(x, `M${a - 0.13} ${b - 0.05}Q${a} ${b - 0.2} ${a + 0.13} ${b - 0.05} ${a + 0.05} ${b + 0.03} ${a} ${b - 0.03} ${a - 0.06} ${b + 0.04} ${a - 0.13} ${b - 0.05}`, '#6b2c16'); el(x, a + 0.03, b - 0.09, 0.04, 0.02, '#7cbc55'); } }
    if (town === 2) { path(x, 'M-.24 -.2-.15 .06H.15L.24 -.2z', '#ffffff', INK, 0.035); path(x, 'M-.27 -.2C-.3 -.5 -.12 -.66 0 -.66S.3 -.5 .27 -.2z', '#f7fdff', INK, 0.035); path(x, 'M-.2 -.42C-.16 -.58 -.08 -.64 0 -.64S.18 -.56 .2 -.4Q.12 -.32 .06 -.4 0 -.3 -.07 -.4 -.14 -.32 -.2 -.42z', '#ef3f63'); path(x, 'M-.17 -.08H.17', null, '#4aa3d8', 0.05); }
  });
  /* 葉っぱ（お代）。r … 向き */
  const leaf = r => spr('leaf' + r, 0.6, 0.5, 0.32, x => { x.rotate([-0.5, 0.2, 0.9][r]); path(x, 'M-.25 .02Q-.1 -.22 .24 -.06 .06 .18 -.25 .02z', ['#58c04c', '#7bd45a', '#3fa749'][r], '#1d5c2b', 0.03); path(x, 'M-.27 .03Q0 -.04 .2 -.05', null, '#1d5c2b', 0.02); });
  /* 料理する台 */
  const stove = () => spr('stove', 2.4, 2.4, 2.1, x => {
    el(x, 0, -0.02, 1, 0.3, '#0003');
    if (town === 0) { path(x, 'M-.72 -.62-.86 0H.86L.72 -.62z', '#8f4b35', INK); path(x, 'M-.24 -.1V-.36Q0 -.56 .24 -.36V-.1z', '#2c1420'); el(x, 0, -0.16, 0.18, 0.09, '#ff9a2e'); path(x, 'M-.92 -1.12C-.92 -.6 -.6 -.5 0 -.5S.92 -.6 .92 -1.12z', '#33405f', INK); el(x, 0, -1.12, 0.92, 0.38, '#4e5e85', INK); el(x, 0, -1.1, 0.78, 0.29, '#d9994a'); for (const [a, b, c] of [[-0.4, -1.12, '#fbf6e2'], [0.05, -1.22, '#fbf6e2'], [0.42, -1.08, '#fbf6e2'], [-0.05, -0.98, '#c98a52']]) el(x, a, b, 0.17, 0.1, c, '#a8763a', 0.03); path(x, 'M.2 -1.2 .36 -1.42 .5 -1.2z', '#8d8a90', INK, 0.03); }
    if (town === 1) { rr(x, -0.95, -0.95, 1.9, 0.95, 0.08, '#c7373a', INK); x.fillStyle = '#fff3'; x.fillRect(-0.9, -0.5, 1.8, 0.12); path(x, 'M-1.02 -.92-.86 -1.5H.86L1.02 -.92z', '#3b3f4e', INK); for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) el(x, -0.68 + c * 0.272 + (r - 1) * 0.0, -1.37 + r * 0.17, 0.105, 0.07, (r + c) % 3 ? '#d98a3a' : '#23252f', INK, 0.02); }
    if (town === 2) { rr(x, -0.62, -0.42, 1.24, 0.42, 0.08, '#3a7fc4', INK); rr(x, -0.52, -1.7, 0.2, 1.35, 0.06, '#2f6aa8', INK); rr(x, -0.5, -1.85, 1.02, 0.3, 0.08, '#3a7fc4', INK); el(x, 0.62, -1.7, 0.26, 0.26, null, '#dfe8f2', 0.08); path(x, 'M.62 -1.7 .8 -1.52', null, '#dfe8f2', 0.07); path(x, 'M-.2 -1.18 .1 -1.32 .4 -1.18V-.88L.1 -.74-.2 -.88z', '#a9dff7', INK, 0.04); path(x, 'M-.2 -1.18 .1 -1.32 .4 -1.18 .1 -1.04z', '#effbff', INK, 0.03); path(x, 'M.1 -1.55V-1.24', null, '#dfe8f2', 0.08); }
  });
  const lantern = i => spr('lan' + i, 0.9, 1.2, 0.1, x => { path(x, 'M0 -.1V.12', null, INK, 0.04); el(x, 0, 0.5, 0.33, 0.38, ['#ff5b4a', '#ffb347', '#ff7f9a'][i], INK, 0.045); path(x, 'M-.31 .38Q0 .46 .31 .38M-.33 .55Q0 .63 .33 .55', null, '#0002', 0.03); rr(x, -0.17, 0.08, 0.34, 0.1, 0.02, INK); rr(x, -0.17, 0.84, 0.34, 0.09, 0.02, INK); el(x, -0.1, 0.4, 0.09, 0.14, '#fff6'); });
  const saw = () => spr('saw', 2.7, 2.7, 1.35, x => { x.beginPath(); for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2, r = i % 2 ? 1.05 : 1.25; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fillStyle = '#c9d3e4'; x.fill(); x.strokeStyle = INK; x.lineWidth = 0.06; x.stroke(); el(x, 0, 0, 0.78, 0.78, '#e8eef8', '#9aa8c2', 0.05); for (let i = 0; i < 4; i++) el(x, Math.cos(i * 1.57 + 0.6) * 0.48, Math.sin(i * 1.57 + 0.6) * 0.48, 0.13, 0.13, '#aab6cc'); el(x, 0, 0, 0.2, 0.2, '#e0453f', INK); });
  /* 切る前の大きな食べ物（上から見た、たて長の1本。長さ len 歩） */
  function big(g, x, y, len) {
    const w = 0.92 * U, h = len * U * 0.78; g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineWidth = 0.07 * U; g.strokeStyle = INK;
    if (town === 0) { const c = g.createLinearGradient(-w, 0, w, 0); c.addColorStop(0, '#cfd9bb'); c.addColorStop(0.35, '#ffffff'); c.addColorStop(1, '#c3cfae'); g.beginPath(); g.moveTo(-w * 0.75, -h); g.bezierCurveTo(-w * 1.15, -h * 0.7, -w, -h * 0.2, -w * 0.72, -h * 0.05); g.quadraticCurveTo(0, h * 0.06, w * 0.72, -h * 0.05); g.bezierCurveTo(w, -h * 0.2, w * 1.15, -h * 0.7, w * 0.75, -h); g.quadraticCurveTo(0, -h * 1.05, -w * 0.75, -h); g.closePath(); g.fillStyle = c; g.fill(); g.save(); g.clip(); g.fillStyle = '#a9c96bcc'; g.fillRect(-w * 1.2, -h * 1.1, w * 2.4, h * 0.2); g.strokeStyle = '#b9c7a2'; g.lineWidth = 0.04 * U; for (let i = 1; i < 7; i++) { g.beginPath(); g.moveTo(-w * (i % 2 ? 0.9 : 0.1), -h * i * 0.13); g.lineTo(-w * (i % 2 ? 0.45 : -0.35), -h * i * 0.13 + 3); g.stroke(); } g.restore(); g.stroke(); for (const a of [-0.55, -0.2, 0.2, 0.55]) { g.save(); g.translate(a * w * 0.6, -h * 0.99); g.rotate(a); g.beginPath(); g.ellipse(0, -0.5 * U, 0.2 * U, 0.6 * U, 0, 0, 7); g.fillStyle = '#4fa348'; g.fill(); g.stroke(); g.restore(); } }
    if (town === 1) { g.beginPath(); g.moveTo(-w, -h); g.quadraticCurveTo(-w * 1.15, -h * 0.5, -w * 0.55, -h * 0.06); g.quadraticCurveTo(0, h * 0.05, w * 0.55, -h * 0.06); g.quadraticCurveTo(w * 1.15, -h * 0.5, w, -h); g.quadraticCurveTo(0, -h * 1.05, -w, -h); g.closePath(); const c = g.createLinearGradient(-w, 0, w, 0); c.addColorStop(0, '#a22a38'); c.addColorStop(0.4, '#ee6a6c'); c.addColorStop(1, '#a22a38'); g.fillStyle = c; g.fill(); g.stroke(); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { g.beginPath(); const r = (0.13 + i * 0.022) * U; g.ellipse(s * w * (0.24 + i * 0.045), -h * (0.13 + i * 0.15), r, r * 0.85, 0, 0, 7); g.fillStyle = '#ffd9d2'; g.fill(); g.lineWidth = 0.04 * U; g.stroke(); g.beginPath(); g.ellipse(s * w * (0.24 + i * 0.045), -h * (0.13 + i * 0.15), r * 0.4, r * 0.35, 0, 0, 7); g.fillStyle = '#c4505a'; g.fill(); } }
    if (town === 2) { g.beginPath(); g.roundRect(-w, -h, w * 2, h, 0.14 * U); const c = g.createLinearGradient(-w, -h, w, 0); c.addColorStop(0, '#f3fcff'); c.addColorStop(0.5, '#a7ddf6'); c.addColorStop(1, '#6fbbe4'); g.fillStyle = c; g.fill(); g.stroke(); g.strokeStyle = '#ffffffcc'; g.lineWidth = 0.1 * U; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-w * 0.7, -h * (0.12 + i * 0.24)); g.lineTo(w * (i % 2 ? 0.1 : -0.2), -h * (0.22 + i * 0.24)); g.stroke(); } }
    g.restore();
  }
  return { reset, spr, put, at, person, ghost, raw, dish, leaf, stove, lantern, saw, big, rr, el, path, INK, RAWH, DISHH };
})();

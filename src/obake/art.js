/* おばけ横丁 — art.js：絵（全部コードで描く。よく使う絵は先に小さな絵にしておいて、はりつけるだけにする）
 * 1歩＝U ピクセル。どの絵も、足元のまん中が (0,0)、上がマイナス */
const Art = (() => {
  let U = 40, D = 1, town = 0; const C = new Map(); const INK = '#1b1530';
  const reset = (u, d, t) => { U = u; D = d; town = t; C.clear(); };
  /* w,h … 絵の大きさ（歩）。up … 足元から上の高さ */
  function spr(key, w, h, up, f) { let s = C.get(key); if (!s) { const c = document.createElement('canvas'); c.width = Math.ceil(w * U * D); c.height = Math.ceil(h * U * D); const x = c.getContext('2d'); x.scale(U * D, U * D); x.translate(w / 2, up); x.lineJoin = x.lineCap = 'round'; f(x); s = { c, w: w * U, h: h * U, ox: (w / 2) * U, oy: up * U }; C.set(key, s); } return s; }
  const put = (g, s, x, y, k = 1, flip = 1) => { if (flip === 1 && k === 1) return g.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h); g.save(); g.translate(x, y); g.scale(k * flip, k); g.drawImage(s.c, -s.ox, -s.oy, s.w, s.h); g.restore(); };
  const el = (x, a, b, r, q, f, s, w = 0.05, t = 0) => { x.beginPath(); x.ellipse(a, b, r, q, t, 0, 7); if (f) { x.fillStyle = f; x.fill(); } if (s) { x.strokeStyle = s; x.lineWidth = w; x.stroke(); } };
  const rr = (x, a, b, w, h, r, f, s, l = 0.05) => { x.beginPath(); x.roundRect(a, b, w, h, r); if (f) { x.fillStyle = f; x.fill(); } if (s) { x.strokeStyle = s; x.lineWidth = l; x.stroke(); } };
  const path = (x, d, f, s, w = 0.05) => { const p = new Path2D(d); if (f) { x.fillStyle = f; x.fill(p); } if (s) { x.strokeStyle = s; x.lineWidth = w; x.stroke(p); } };
  /* 店の人：たぬき（店主）と、きつね（お手伝い）。step … 足の動き 0〜3 */
  const hero = (k, st) => spr(k + st, 1.5, 1.95, 1.8, x => {
    const fx = k === 'fox', B = fx ? '#e88a3a' : '#8a5a3c', L = fx ? '#fff3df' : '#f2ddb8', P = fx ? '#fff3df' : '#4a2f25', a = [0, 0.12, 0, -0.12][st];
    path(x, 'M-.3 -.3C-.95 -.2 -.85 -1.05 -.5 -.95 -.62 -.62 -.4 -.5 -.2 -.5z', B, INK); path(x, 'M-.66 -.93C-.74 -1.05 -.62 -1.08 -.5 -.95L-.55 -.76z', fx ? '#fff' : P);
    el(x, -0.2, -0.05 - Math.max(0, a), 0.17, 0.1, P, INK); el(x, 0.2, -0.05 - Math.max(0, -a), 0.17, 0.1, P, INK);
    path(x, 'M-.42 -.12C-.5 -.6 -.36 -.95 0 -.95S.5 -.6 .42 -.12Q0 .04 -.42 -.12z', B, INK); path(x, 'M-.33 -.62H.33V-.16Q0 -.02 -.33 -.16z', fx ? '#c7373a' : '#27407d', INK); el(x, 0, -0.38, 0.12, 0.12, '#fff'); x.fillStyle = fx ? '#c7373a' : '#27407d'; x.font = '900 .17px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(fx ? '手' : '店', 0, -0.37);
    el(x, -0.47, -0.55 + a * 0.6, 0.11, 0.17, B, INK, 0.05, 0.5); el(x, 0.47, -0.55 - a * 0.6, 0.11, 0.17, B, INK, 0.05, -0.5);
    if (fx) { path(x, 'M-.42 -1.32-.4 -1.78-.1 -1.55zM.42 -1.32 .4 -1.78 .1 -1.55z', B, INK); } else { el(x, -0.33, -1.55, 0.14, 0.14, P, INK); el(x, 0.33, -1.55, 0.14, 0.14, P, INK); }
    el(x, 0, -1.22, 0.47, 0.4, B, INK); path(x, 'M0 -1.38C.2 -1.5 .5 -1.2 .34 -1 .2 -.84 -.2 -.84 -.34 -1 -.5 -1.2 -.2 -1.5 0 -1.38z', L);
    if (!fx) { el(x, -0.2, -1.2, 0.15, 0.13, P, null, 0, 0.5); el(x, 0.2, -1.2, 0.15, 0.13, P, null, 0, -0.5); } el(x, -0.18, -1.2, 0.055, 0.07, fx ? INK : '#fff'); el(x, 0.18, -1.2, 0.055, 0.07, fx ? INK : '#fff'); if (!fx) { el(x, -0.17, -1.19, 0.03, 0.04, INK); el(x, 0.19, -1.19, 0.03, 0.04, INK); }
    el(x, 0, -1.08, 0.07, 0.05, INK); path(x, 'M-.1 -.98Q-.05 -.93 0 -.99 .05 -.93 .1 -.98', null, INK, 0.035); el(x, -0.32, -1.05, 0.06, 0.035, '#f08c86'); el(x, 0.32, -1.05, 0.06, 0.035, '#f08c86');
    path(x, 'M-.46 -1.36Q0 -1.62 .46 -1.36L.45 -1.26Q0 -1.5 -.45 -1.26z', '#fff', INK, 0.04); path(x, 'M.42 -1.36.66 -1.5.6 -1.3.7 -1.2.44 -1.28z', '#fff', INK, 0.04); el(x, 0, -1.47, 0.05, 0.05, '#d8363a');
  });
  /* おばけのお客さん。v … 種類、h … うれしい顔 */
  const ghost = (v, h) => spr('g' + v + h, 1.1, 1.35, 1.2, x => {
    const c = ['#f4f6ff', '#cfe9ff', '#ffe3ef', '#dcf5dc', '#fff0c8'][v], e = ['#aab2d8', '#8fbbe0', '#e0a7c0', '#9cc79c', '#d9bf79'][v];
    path(x, 'M-.4 -.12C-.5 -.7 -.4 -1.08 0 -1.08S.5 -.7 .4 -.12Q.3 .04 .2 -.08 .1 .06 0 -.06 -.1 .06 -.2 -.08 -.3 .04 -.4 -.12z', c, e, 0.045); path(x, 'M-.42 -.52Q-.6 -.62 -.52 -.36L-.42 -.34zM.42 -.52Q.6 -.62 .52 -.36L.42 -.34z', c, e, 0.045);
    if (v === 3) { el(x, 0, -0.76, 0.18, 0.18, '#fff', INK, 0.035); el(x, 0, -0.75, 0.08, 0.09, INK); } else if (h) path(x, 'M-.24 -.74Q-.16 -.86 -.08 -.74M.08 -.74Q.16 -.86 .24 -.74', null, INK, 0.05); else { el(x, -0.16, -0.76, 0.06, 0.085, INK); el(x, 0.16, -0.76, 0.06, 0.085, INK); el(x, -0.14, -0.79, 0.02, 0.025, '#fff'); el(x, 0.18, -0.79, 0.02, 0.025, '#fff'); }
    if (h) path(x, 'M-.12 -.58H.12Q.1 -.42 0 -.42T-.12 -.58z', '#b23a4e', INK, 0.03); else { el(x, 0, -0.54, 0.06, 0.05, '#7d4a63'); path(x, 'M.05 -.52Q.09 -.4 .04 -.38 0 -.42 .05 -.52', '#8fd3ff'); } el(x, -0.27, -0.62, 0.06, 0.035, '#f7a6b0'); el(x, 0.27, -0.62, 0.06, 0.035, '#f7a6b0');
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
  return { reset, spr, put, hero, ghost, raw, dish, leaf, stove, lantern, saw, big, rr, el, path, INK, RAWH, DISHH };
})();

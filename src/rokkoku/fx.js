/* 六刻の魔宴 — fx.js：カードごとの演出（絵と効果音）。
   ゲームの進行を待たせない（game.js は呼ぶだけで、終わりを待たない）。ルールは書かない。
   カードを足したら、ART に絵、SND に音を足す（無いカードはCの色の魔法陣になる） */
const RFX = (() => {
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const MAXP = 620, TAU = Math.PI * 2;
  let cv, c, W = 0, H = 0, raf = 0, last = 0, X = 1, fx = [], ps = [];
  const R = (a = 1, b = 0) => b + Math.random() * (a - b), cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const eo = p => 1 - (1 - p) ** 3, ei = p => p * p * p, mix = (a, b, p) => a + (b - a) * p;
  const fade = (p, a = .15, b = .65) => p < a ? p / a : p > b ? cl((1 - p) / (1 - b)) : 1;
  /* ---------- 土台 ---------- */
  function size() { const d = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0) }
  function on() {
    if (!cv) { cv = document.createElement('canvas'); cv.id = 'cfx'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv); c = cv.getContext('2d'); size(); addEventListener('resize', size) }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop) }
  }
  function loop(now) {
    const dt = Math.min(.05, (now - last) / 1000) * X; last = now;
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H);
    fx = fx.filter(e => now < e.t0 + e.d);
    for (const e of fx) if (now >= e.t0) { c.save(); c.globalCompositeOperation = e.dark ? 'source-over' : 'lighter'; e.f((now - e.t0) / e.d); c.restore() }
    c.globalCompositeOperation = 'lighter';
    ps = ps.filter(p => (p.t += dt) < p.l);
    for (const p of ps) {
      if (p.t < 0) continue;
      const k = p.t / p.l;
      if (p.to) { const q = ei(k) * .25 + k * .75, w = Math.sin(k * Math.PI) * p.arc; p.x = mix(p.x0, p.to.x, q) + w * p.ax; p.y = mix(p.y0, p.to.y, q) + w * p.ay }
      else { p.vx *= p.dr; p.vy = p.vy * p.dr + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt }
      const a = Math.min(1, (1 - k) * 2) * (k < .08 ? k / .08 : 1), s = p.s * (p.grow ? 1 + k * p.grow : 1);
      if (p.draw) { c.save(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = a; c.translate(p.x, p.y); c.rotate(p.r + p.vr * p.t); p.draw(s, p.t); c.restore() }
      else { c.globalAlpha = a; const z = s * 6; c.drawImage(spr(p.c), p.x - z / 2, p.y - z / 2, z, z) }
    }
    raf = fx.length || ps.length ? requestAnimationFrame(loop) : (c.clearRect(0, 0, W, H), 0);
  }
  const SP = {};
  function spr(col) {
    if (SP[col]) return SP[col];
    const s = document.createElement('canvas'); s.width = s.height = 48; const g = s.getContext('2d'), r = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    r.addColorStop(0, '#fff'); r.addColorStop(.18, col); r.addColorStop(.45, col + '55'); r.addColorStop(1, col + '00'); g.fillStyle = r; g.fillRect(0, 0, 48, 48); return SP[col] = s;
  }
  const add = (d, f, o = {}) => fx.push({ t0: performance.now() + (o.at || 0) / X, d: d / X, f, dark: o.dark });
  const part = o => { if (ps.length < MAXP) ps.push({ t: -(o.at || 0) / 1000, l: .8, vx: 0, vy: 0, g: 0, dr: .97, s: 3, c: '#ffffff', r: 0, vr: 0, arc: 0, ax: 0, ay: 0, x0: o.x, y0: o.y, ...o }) };
  /* ---------- 部品 ---------- */
  const burst = (x, y, n, cols, sp = 260, o = {}) => { for (let i = 0; i < n; i++) { const a = R(TAU), v = sp * R(1, .25); part({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: cols[i % cols.length], s: R(5, 2), l: R(.9, .45), dr: .94, ...o }) } };
  const flow = (a, b, n, cols, o = {}) => { for (let i = 0; i < n; i++) part({ x: a.x + R(18, -18), y: a.y + R(18, -18), to: { x: b.x + R(26, -26), y: b.y + R(12, -12) }, arc: R(90, -90), ax: R(1, -1), ay: R(1, -1), c: cols[i % cols.length], s: R(5, 2.4), l: R(.75, .5), at: R(260), ...o }) };
  const ring = (x, y, r, col, d = 550, w = 5, at = 0) => add(d, p => { c.globalAlpha = 1 - p; c.strokeStyle = col; c.lineWidth = w * (1 - p) + 1; c.beginPath(); c.arc(x, y, r * eo(p), 0, TAU); c.stroke(); c.globalAlpha = (1 - p) * .35; c.lineWidth *= 4; c.stroke() }, { at });
  const glow = (x, y, r, col, d = 500, at = 0) => add(d, p => { const s = r * 2 * (.6 + .6 * eo(p)); c.globalAlpha = fade(p, .1, .3) * .9; c.drawImage(spr(col), x - s / 2, y - s / 2, s, s) }, { at });
  const tint = (col, a, d = 600, at = 0) => add(d, p => { c.globalAlpha = a * fade(p, .15, .4); c.fillStyle = col; c.fillRect(0, 0, W, H) }, { at, dark: 1 });
  const line = (pts, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke() };
  const neon = (pts, col, w, a = 1) => { c.globalAlpha = a * .3; line(pts, col, w * 4); c.globalAlpha = a; line(pts, col, w); c.globalAlpha = a * .8; line(pts, '#ffffff', w * .4) };
  // 魔法陣（n 角の星）
  function crest(x, y, r, col, n = 5, d = 850, o = {}) {
    add(d, p => {
      c.translate(x, y); c.rotate((o.rev ? -1 : 1) * p * 2.4); const s = r * (.45 + .55 * eo(cl(p * 2.2))); c.scale(s, s * (o.flat || 1)); c.globalAlpha = fade(p, .12, .6) * .9; c.strokeStyle = col;
      for (const [q, w] of [[1, .03], [.9, .012], [.56, .02]]) { c.lineWidth = w; c.beginPath(); c.arc(0, 0, q, 0, TAU); c.stroke() }
      c.lineWidth = .02; c.beginPath(); for (let i = 0; i <= n; i++) { const a = i * 2 * TAU / n * (n % 2 ? 1 : .5) - TAU / 4; c.lineTo(Math.cos(a) * .88, Math.sin(a) * .88) } c.stroke();
      for (let i = 0; i < 24; i++) { const a = i * TAU / 24; c.beginPath(); c.moveTo(Math.cos(a) * .92, Math.sin(a) * .92); c.lineTo(Math.cos(a) * (i % 2 ? .97 : 1.05), Math.sin(a) * (i % 2 ? .97 : 1.05)); c.stroke() }
    }, o);
  }
  // 稲妻
  function bolt(a, b, col, d = 260, at = 0) {
    const mk = () => Array.from({ length: 11 }, (_, i) => { const p = i / 10, j = i % 10 ? 22 : 0; return [mix(a.x, b.x, p) + R(j, -j), mix(a.y, b.y, p) + R(j, -j)] }); let q = mk(), n = 0;
    add(d, p => { if ((p * 4 | 0) !== n) { n = p * 4 | 0; q = mk() } neon(q, col, 3, 1 - p * .7) }, { at });
  }
  function jolt(px = 5, ms = 240, at = 0) {
    if (calm()) return; const v = document.getElementById('view'); if (!v || !v.animate) return;
    v.animate([0, 1, -1, .7, -.5, 0].map((k, i) => ({ translate: `${k * px}px ${(i % 2 ? -k : k) * px * .7}px` })), { duration: ms / X, delay: at / X });
  }
  // カードの絵と名前が、祭壇の真ん中を走る
  const IMG = {};
  function cutin(o) {
    const m = o.mat, h = Math.min(74, m.h * .24), y = m.y + m.h / 2, dir = o.up ? -1 : 1; let im = null;
    if (o.art) { im = IMG[o.art] || (IMG[o.art] = Object.assign(new Image(), { src: o.art })) }
    fx = fx.filter(e => !e.cut);
    add(720, p => {
      const a = fade(p, .12, .72), s = (1 - eo(cl(p * 4))) * m.w * dir;
      c.globalAlpha = a; c.beginPath(); c.moveTo(m.x, y - h / 2 + 9); c.lineTo(m.x + m.w, y - h / 2 - 9); c.lineTo(m.x + m.w, y + h / 2 - 9); c.lineTo(m.x, y + h / 2 + 9); c.closePath(); c.save(); c.clip();
      c.fillStyle = '#0a0610'; c.fillRect(m.x, y - h, m.w, h * 2);
      if (im && im.complete && im.naturalWidth) { const w = m.w * 1.12, ih = w * im.naturalHeight / im.naturalWidth; c.globalAlpha = a * .75; c.drawImage(im, m.x - m.w * .06 + s + p * 16 * dir, y - ih * .46, w, ih) }
      c.globalAlpha = a * .3; c.fillStyle = o.col; c.fillRect(m.x, y - h, m.w, h * 2); c.restore();
      c.globalAlpha = a; c.strokeStyle = '#f3dc9a'; c.lineWidth = 1.5; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(m.x, y + k * h / 2 + 9); c.lineTo(m.x + m.w, y + k * h / 2 - 9); c.stroke() }
      let f = Math.min(34, m.w / (o.name.length + 2)); c.font = `900 ${f}px "Zen Old Mincho",serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = o.col; c.shadowBlur = 14; c.lineWidth = 5; c.strokeStyle = '#000a'; const tx = m.x + m.w / 2 - s * .4; c.strokeText(o.name, tx, y); c.fillStyle = '#fff6dc'; c.fillText(o.name, tx, y);
    }, { dark: 1 });
    fx[fx.length - 1].cut = 1;
  }
  /* ---------- カードごとの絵（o：カード、foe：相手の手札、me：自分の札、mat：祭壇、slots：刻の場所、tgt：対象、hit：効果が通るか） ---------- */
  const page = (s) => { c.fillStyle = '#f0e0b4'; c.fillRect(-s, -s * 1.35, s * 2, s * 2.7); c.fillStyle = '#6a3a1a'; for (let i = 0; i < 4; i++)c.fillRect(-s * .7, -s + i * s * .5, s * 1.4, s * .12) };
  const coin = (s, t) => { c.scale(Math.abs(Math.cos(t * 9)) + .12, 1); c.fillStyle = '#b8801c'; c.beginPath(); c.arc(0, 0, s, 0, TAU); c.fill(); c.fillStyle = '#ffd866'; c.beginPath(); c.arc(0, 0, s * .76, 0, TAU); c.fill() };
  const bug = (s, t) => { c.strokeStyle = '#1c2a08'; c.lineWidth = 1.4; for (let i = -1; i < 2; i++) { c.beginPath(); c.moveTo(-s, i * s * .6 + Math.sin(t * 40 + i) * 2); c.lineTo(s, i * s * .6 - Math.sin(t * 40 + i) * 2); c.stroke() } c.fillStyle = '#5c7a1c'; c.beginPath(); c.ellipse(0, 0, s * .55, s, 0, 0, TAU); c.fill(); c.fillStyle = '#c8ff5a'; c.beginPath(); c.arc(0, -s * .8, s * .32, 0, TAU); c.fill() };
  const flake = col => s => { c.fillStyle = col; c.beginPath(); c.moveTo(-s, 0); c.lineTo(0, -s * .7); c.lineTo(s, s * .2); c.lineTo(0, s * .8); c.fill() };
  const slash = (x, y, len, ang, col, at = 0, w = 13) => add(320, p => { c.translate(x, y); c.rotate(ang); const q = eo(cl(p * 2.4)), a = 1 - cl((p - .35) / .65); c.globalAlpha = a; for (const [k, s] of [[col, w], ['#ffffff', w * .4]]) { c.fillStyle = k; c.beginPath(); c.moveTo(-len / 2, 0); c.quadraticCurveTo(0, -s, -len / 2 + len * q, 0); c.quadraticCurveTo(0, s * .3, -len / 2, 0); c.fill() } }, { at });
  const ART = {
    ZZ({ o }) { glow(o.x, o.y, 60, '#ff7a2a', 450); for (let i = 0; i < 20; i++)part({ x: o.x + R(24, -24), y: o.y + R(26, -10), vx: R(30, -30), vy: -R(150, 50), c: i % 3 ? '#ff8a3a' : '#9a8f86', s: R(4, 1.6), l: R(1, .5) }) },
    XX({ o, mat }) { tint('#30000c', .5, 900); crest(o.x, o.y, 120, '#ff2a4f', 5, 900); for (let i = 0; i < 6; i++)bolt({ x: mat.x + mat.w * R(), y: mat.y }, o, '#ff4d6d', 260, i * 90); burst(o.x, o.y, 70, ['#ff2a4f', '#ff8fa3', '#7a0016'], 420); ring(o.x, o.y, 260, '#ff2a4f', 700, 8); jolt(8, 320) },
    // 終焉の儀式：黒い太陽と、刻に落ちる光の柱
    BB({ mat, slots, hit }) {
      const x = mat.x + mat.w / 2, y = mat.y + mat.h / 2, r = Math.min(mat.w, mat.h) * .46;
      crest(x, y, r, '#b46cff', 5, 1100); crest(x, y, r * .7, '#ff4d8d', 6, 1100, { rev: 1 });
      if (!hit) return burst(x, y, 24, ['#8a6cb8'], 140);
      tint('#0a0014', .62, 1100);
      add(1100, p => { const q = r * .42 * eo(cl(p * 2)); c.globalAlpha = fade(p); c.drawImage(spr('#ff9a5a'), x - q * 2.4, y - q * 2.4, q * 4.8, q * 4.8); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.beginPath(); c.arc(x, y, q, 0, TAU); c.fill() });
      slots.forEach((s, i) => { add(420, p => { c.globalAlpha = 1 - p; const g = c.createLinearGradient(s.x - 24, 0, s.x + 24, 0); g.addColorStop(0, '#b46cff00'); g.addColorStop(.5, '#e6c8ff'); g.addColorStop(1, '#b46cff00'); c.fillStyle = g; c.fillRect(s.x - 24, 0, 48, s.y + 40) }, { at: 150 + i * 60 }); burst(s.x, s.y, 9, ['#d9a8ff', '#ff6aa0'], 200, { at: 170 + i * 60 }) }); jolt(9, 420, 200);
    },
    // 刻盗みの詠唱：逆に回る時計
    DD({ o, mat }) {
      const x = mat.x + mat.w / 2, y = mat.y + mat.h / 2, r = Math.min(mat.w, mat.h) * .36;
      add(850, p => { c.translate(x, y); c.globalAlpha = fade(p, .1, .6); c.strokeStyle = '#ffd866'; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, r * .88, 0, TAU); c.stroke(); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; c.lineWidth = i % 2 ? 2 : 5; c.beginPath(); c.moveTo(Math.cos(a) * r * .74, Math.sin(a) * r * .74); c.lineTo(Math.cos(a) * r * .86, Math.sin(a) * r * .86); c.stroke() } for (const [k, l, w] of [[-14, .72, 4], [-3, .46, 7]]) { const a = k * eo(p) - 1.57; c.lineWidth = w; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * r * l, Math.sin(a) * r * l); c.stroke() } });
      for (let i = 0; i < 40; i++) { const a = R(TAU); part({ x: x + Math.cos(a) * r * 1.3, y: y + Math.sin(a) * r * 1.3, to: o, arc: 80, ax: Math.sin(a), ay: -Math.cos(a), c: i % 2 ? '#ffd866' : '#8fd3ff', l: R(.8, .5), at: R(200) }) } ring(o.x, o.y, 90, '#ffd866', 500, 5, 420);
    },
    // 二重詠唱の魔紋：2つの紋が重なる
    EE({ o, tgt, hit }) {
      const t = tgt || o; for (const [k, col] of [[-1, '#4de1ff'], [1, '#d76cff']]) { add(520, p => { const q = eo(p), x = mix(o.x, t.x, q) + Math.sin(p * Math.PI) * 70 * k, y = mix(o.y, t.y, q); c.globalAlpha = 1; c.drawImage(spr(col), x - 46, y - 46, 92, 92); c.strokeStyle = col; c.lineWidth = 3; c.translate(x, y); c.rotate(p * 9 * k); c.strokeRect(-20, -20, 40, 40) }); crest(t.x + k * 10, t.y, hit ? 92 : 50, col, 6, 800, { at: 320, rev: k < 0 }) }
      if (hit) { for (const at of [430, 580]) { ring(t.x, t.y, 130, at > 500 ? '#d76cff' : '#4de1ff', 480, 6, at); burst(t.x, t.y, 20, ['#4de1ff', '#d76cff', '#ffffff'], 300, { at }) } jolt(4, 220, 430) }
    },
    // 覗魂の邪眼：巨大な眼が開き、相手の手札をにらむ
    FF({ mat, foe }) {
      const x = mat.x + mat.w / 2, y = mat.y + mat.h / 2, w = Math.min(mat.w * .42, 170), g = Math.atan2(foe.y - y, foe.x - x); tint('#04120a', .45, 900);
      add(950, p => { const h = w * .55 * (p < .2 ? eo(p / .2) : p > .8 ? cl((1 - p) / .2) : 1); c.globalAlpha = .95; c.save(); c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y - h * 1.6, x + w, y); c.quadraticCurveTo(x, y + h * 1.6, x - w, y); c.clip(); c.fillStyle = '#e9ffe2'; c.fillRect(x - w, y - w, w * 2, w * 2); const k = 26 * cl((p - .2) * 5), ix = x + Math.cos(g) * k, iy = y + Math.sin(g) * k; c.fillStyle = '#1f9e4c'; c.beginPath(); c.arc(ix, iy, w * .36, 0, TAU); c.fill(); c.strokeStyle = '#8dffb0'; c.lineWidth = 2; for (let i = 0; i < 18; i++) { const a = i * TAU / 18; c.beginPath(); c.moveTo(ix + Math.cos(a) * w * .14, iy + Math.sin(a) * w * .14); c.lineTo(ix + Math.cos(a) * w * .33, iy + Math.sin(a) * w * .33); c.stroke() } c.fillStyle = '#000'; c.beginPath(); c.ellipse(ix, iy, w * .07, w * .3, 0, 0, TAU); c.fill(); c.restore(); c.strokeStyle = '#7dffa0'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y - h * 1.6, x + w, y); c.quadraticCurveTo(x, y + h * 1.6, x - w, y); c.stroke() }, { dark: 1 });
      add(430, p => { c.globalAlpha = (1 - p) * .6; c.fillStyle = '#7dffa0'; c.beginPath(); c.moveTo(x - 6, y); c.lineTo(foe.x - 120, foe.y); c.lineTo(foe.x + 120, foe.y); c.lineTo(x + 6, y); c.fill() }, { at: 260 }); burst(foe.x, foe.y, 26, ['#7dffa0', '#ffffff'], 200, { at: 330 });
    },
    // 逆流の呪印：下から上へ逆巻く波
    GG({ o, mat, hit }) {
      crest(o.x, o.y, 84, '#3aa8ff', 6, 850, { rev: 1 });
      if (hit) { for (let k = 0; k < 3; k++)add(850, p => { const y = mat.y + mat.h * (1.1 - eo(p) * 1.2) + k * 20; c.globalAlpha = (1 - p) * (.55 - k * .13); c.fillStyle = ['#3aa8ff', '#2b6cff', '#8fe0ff'][k]; c.beginPath(); c.moveTo(mat.x, y + 90); for (let x = 0; x <= mat.w; x += 12)c.lineTo(mat.x + x, y + Math.sin(x * .035 + p * 9 + k * 2) * 15); c.lineTo(mat.x + mat.w, y + 90); c.fill() }, { at: k * 60 }); jolt(6, 320, 100) }
      for (let i = 0; i < (hit ? 70 : 18); i++) { const a = R(TAU), r = R(190, 80); part({ x: o.x + Math.cos(a) * r, y: o.y + Math.sin(a) * r, to: o, arc: 90, ax: -Math.sin(a), ay: Math.cos(a), c: i % 3 ? '#3aa8ff' : '#e0f6ff', l: R(.8, .4), at: R(250) }) } ring(o.x, o.y, hit ? 170 : 60, '#8fe0ff', 550, 6, 380);
    },
    // 星詠みの水晶：星座がつながり、流れ星がふる
    HH({ o, me, mat }) {
      tint('#050a2a', .5, 1000); const st = Array.from({ length: 7 }, (_, i) => [mat.x + mat.w * (.1 + i * .133), mat.y + mat.h * R(.75, .2)]);
      add(1000, p => { const n = cl(p * 2) * 6, q = st.slice(0, (n | 0) + 1); if (n < 6 && st[(n | 0) + 1]) { const a = st[n | 0], b = st[(n | 0) + 1]; q.push([mix(a[0], b[0], n % 1), mix(a[1], b[1], n % 1)]) } neon(q, '#9ac8ff', 1.8, fade(p, .05, .6)); for (const s of q) { const z = 34 + Math.sin(p * 20 + s[0]) * 9; c.globalAlpha = fade(p, .05, .6); c.drawImage(spr('#bfe0ff'), s[0] - z / 2, s[1] - z / 2, z, z) } });
      for (let i = 0; i < 7; i++) { const x = R(W, W * .2), y = R(mat.y, 0); add(380, p => { const q = eo(p) * 260; neon([[x - q, y + q * .7], [x - q + 60 * (1 - p), y + q * .7 - 42 * (1 - p)]], '#ffffff', 2.4, 1 - p) }, { at: i * 80 }) }
      add(700, p => { c.translate(o.x, o.y); c.globalAlpha = fade(p); const s = 38 * eo(cl(p * 3)); c.strokeStyle = '#d8f0ff'; c.fillStyle = '#6aa8ff66'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 6; i++)c.lineTo(Math.cos(i * TAU / 6 + 1.57) * s * .7, Math.sin(i * TAU / 6 + 1.57) * s * 1.2); c.closePath(); c.fill(); c.stroke() }); flow(o, me, 24, ['#bfe0ff', '#ffffff', '#ffe9a8'], { at: 350 });
    },
    // 影盗みの爪：3本の爪あと、影が札をさらう
    II({ o, foe, mat }) {
      for (let i = 0; i < 3; i++)slash(mat.x + mat.w * (.3 + i * .2), mat.y + mat.h * .42, mat.h * 1.25, 1.95, '#a05cff', 60 + i * 70, 52); tint('#0c0018', .4, 700);
      flow(foe, o, 46, ['#7a3cff', '#c08cff', '#3a1470'], { at: 260 }); for (let i = 0; i < 14; i++)part({ x: foe.x + R(60, -60), y: foe.y, to: o, arc: R(70, -70), ax: 1, ay: 0, at: 200 + R(200), l: .65, s: R(11, 5), vr: 6, draw: flake('#1a0830') }); ring(o.x, o.y, 90, '#a05cff', 450, 5, 780); jolt(5, 200, 90);
    },
    // 禁書の頁：頁が舞い、文字が光る
    JJ({ o, me, mat }) {
      glow(o.x, o.y, 130, '#ffcf6a', 800); for (let i = 0; i < 18; i++) { const a = -1.57 + R(1.3, -1.3), v = R(430, 180); part({ x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 260, dr: .96, s: R(11, 6), l: R(1.2, .8), r: R(TAU), vr: R(7, -7), draw: page }) }
      const G = 'ᚠᚢᚦᚨᚱᚲᚷᚹᛉᛊᛏᛒᛖᛗᛚᛜ'; for (let i = 0; i < 16; i++) { const ch = G[i], x = mat.x + mat.w * R(), y = mat.y + mat.h * R(1, .3); add(700, p => { c.globalAlpha = fade(p) * .9; c.fillStyle = '#ffd98a'; c.shadowColor = '#ff9a2a'; c.shadowBlur = 10; c.font = '700 24px serif'; c.fillText(ch, x, y - 50 * p) }, { at: i * 25 }) } flow(o, me, 18, ['#ffd98a', '#ffffff'], { at: 380 });
    },
    // 灰被せの呪詛：灰のあらしが相手の山札へ
    KK({ o, foe }) {
      tint('#15110f', .45, 850); for (let i = 0; i < 70; i++)part({ x: o.x + R(40, -40), y: o.y + R(30, -30), to: { x: foe.x + R(110, -110), y: foe.y + R(30, -10) }, arc: R(130, -130), ax: 1, ay: R(.6, -.6), at: R(320), l: R(.95, .55), s: R(8, 3), vr: R(9, -9), draw: flake(['#8c847c', '#5a544e', '#b8aea2'][i % 3]) });
      flow(o, foe, 26, ['#ff7a2a', '#ffb05a']); for (let i = 0; i < 10; i++)add(700, p => { c.globalAlpha = .3 * fade(p); c.fillStyle = '#6a625a'; c.beginPath(); c.arc(foe.x + (i - 4.5) * 28, foe.y + Math.sin(i * 2) * 10, 20 + 26 * p, 0, TAU); c.fill() }, { dark: 1, at: 450 });
    },
    // 悪魔の施し：金貨の雨と、ほほえむ悪魔
    MM({ foe, mat }) {
      const x = mat.x + mat.w / 2, y = mat.y + mat.h / 2, s = Math.min(mat.w, mat.h) * .2;
      add(850, p => { c.translate(x, y); c.scale(s, s); c.globalAlpha = fade(p, .15, .6) * .9; c.fillStyle = '#ff2a3c'; c.shadowColor = '#ff2a3c'; c.shadowBlur = 26; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * .35, -.7); c.quadraticCurveTo(k * 1.1, -.9, k * .95, -1.7); c.quadraticCurveTo(k * 1.7, -.8, k * .75, -.25); c.fill(); c.beginPath(); c.moveTo(k * .2, -.1); c.lineTo(k * .85, -.4); c.quadraticCurveTo(k * .7, .15, k * .2, -.1); c.fill() } c.lineWidth = .1; c.strokeStyle = '#ff2a3c'; c.beginPath(); c.arc(0, .15, .75, .35, Math.PI - .35); c.stroke(); c.beginPath(); for (let i = 0; i < 6; i++) { const a = .55 + i * .4, q = [Math.cos(a) * .75, .15 + Math.sin(a) * .75]; c.moveTo(q[0] - .08, q[1]); c.lineTo(q[0], q[1] - .22); c.lineTo(q[0] + .08, q[1]) } c.fill() });
      for (let i = 0; i < 30; i++)part({ x: x + R(40, -40), y, to: { x: foe.x + R(130, -130), y: foe.y + R(14, -14) }, arc: R(130, 30), ax: R(.6, -.6), ay: -1, s: R(9, 5), l: R(.95, .6), at: R(300), draw: coin }); burst(foe.x, foe.y, 24, ['#ffd866', '#ff5a6a'], 220, { at: 700 });
    },
    // 墓荒らしの囁き：地割れと、よみがえる人魂
    OO({ o, me }) {
      const cr = Array.from({ length: 9 }, (_, i) => [me.x + (i - 4) * 34, me.y + (i % 2 ? 8 : -8) + R(5, -5)]); add(800, p => neon(cr.slice(0, 2 + cl(p * 3) * 7 | 0), '#5aff9a', 3, fade(p, .05, .5))); tint('#02140a', .42, 850);
      for (let i = 0; i < 9; i++) { const x = me.x + (i - 4) * 32, k = R(TAU); add(850, p => { for (let j = 0; j < 7; j++) { const q = cl(p - j * .035), y = me.y - eo(q) * 210, z = (50 - j * 6); c.globalAlpha = fade(p, .1, .55) * (1 - j / 8); c.drawImage(spr(j ? '#3ad67c' : '#b8ffd6'), x + Math.sin(q * 9 + k) * 20 - z / 2, y - z / 2, z, z) } }, { at: i * 40 }) } flow(me, o, 22, ['#5aff9a', '#e0ffe9'], { at: 250 });
    },
    // 枷の契約：鎖がしばり、錠がかかる
    LL({ o, me, mat }) {
      const link = (a, b, at) => add(850, p => { const n = 16, q = eo(cl(p * 3.4)), an = Math.atan2(b.y - a.y, b.x - a.x); c.globalAlpha = fade(p, .05, .75); for (let i = 0; i <= n * q; i++) { c.save(); c.translate(mix(a.x, b.x, i / n), mix(a.y, b.y, i / n)); c.rotate(an); c.lineWidth = i % 2 ? 3 : 5; c.strokeStyle = i % 2 ? '#8d97a8' : '#d5deec'; c.beginPath(); c.ellipse(0, 0, 14, i % 2 ? 3 : 7, 0, 0, TAU); c.stroke(); c.restore() } }, { at, dark: 1 });
      const t = Math.min(o.y, me.y), b = Math.max(o.y, me.y); link({ x: mat.x, y: t - 40 }, { x: mat.x + mat.w, y: b + 20 }, 0); link({ x: mat.x + mat.w, y: t - 40 }, { x: mat.x, y: b + 20 }, 70); const x = mat.x + mat.w / 2, y = (t + b) / 2 - 10;
      add(560, p => { const s = 1 + (1 - eo(cl(p * 4))) * 1.6; c.translate(x, y); c.scale(s, s); c.globalAlpha = fade(p, .1, .7); c.strokeStyle = '#e8eefa'; c.lineWidth = 7; c.beginPath(); c.arc(0, -14, 15, Math.PI, 0); c.stroke(); c.fillStyle = '#caa04a'; c.fillRect(-25, -14, 50, 40); c.fillStyle = '#2a1a08'; c.beginPath(); c.arc(0, 2, 6, 0, TAU); c.fill(); c.fillRect(-3, 4, 6, 13) }, { at: 280, dark: 1 }); burst(x, y, 30, ['#ffd98a', '#ffffff'], 320, { at: 330 }); jolt(6, 220, 320);
    },
    // 闇の帳：左右から幕がとじる
    NN({ o }) {
      add(900, p => { const q = p < .38 ? eo(p / .38) : 1 - ei(cl((p - .5) / .5)), w = W / 2 * q; for (const k of [0, 1]) { c.save(); if (k) { c.translate(W, 0); c.scale(-1, 1) } c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); for (let y = 0; y <= H; y += 30)c.lineTo(w + Math.sin(y * .02 + p * 8) * 12 * q, y); c.lineTo(0, H); c.closePath(); const g = c.createLinearGradient(0, 0, w + 1, 0); for (let i = 0; i <= 8; i++)g.addColorStop(i / 8, i % 2 ? '#1d0a33' : '#07020e'); c.globalAlpha = .93; c.fillStyle = g; c.fill(); c.strokeStyle = '#a05cff'; c.lineWidth = 2; c.stroke(); c.restore() } }, { dark: 1 });
      burst(o.x, o.y, 40, ['#8c4dff', '#3a1470', '#d9b8ff'], 280, { at: 330 }); ring(o.x, o.y, 170, '#8c4dff', 600, 6, 340);
    },
    // 血塗られた剣：大剣が落ち、血しぶき
    CC({ o, mat }) {
      const x = mat.x + mat.w / 2, y = mat.y + mat.h / 2, L = Math.min(230, mat.h * .8); tint('#26000a', .45, 850);
      add(850, p => { const q = p < .28 ? ei(p / .28) : 1; c.translate(x, mix(-L, y + L * .3, q)); c.globalAlpha = fade(p, .02, .7); const g = c.createLinearGradient(-13, 0, 13, 0); g.addColorStop(0, '#7d8798'); g.addColorStop(.5, '#ffffff'); g.addColorStop(1, '#5a6272'); c.fillStyle = g; c.shadowColor = '#ff2040'; c.shadowBlur = 24; c.beginPath(); c.moveTo(-13, -L * .75); c.lineTo(13, -L * .75); c.lineTo(11, -20); c.lineTo(0, 6); c.lineTo(-11, -20); c.fill(); c.fillStyle = '#b0102c'; c.fillRect(-3, -L * .72, 6, L * .55); c.fillStyle = '#d9b45a'; c.fillRect(-36, -L * .79, 72, 11); c.fillStyle = '#4a1020'; c.fillRect(-5, -L * .98, 10, L * .2) }, { dark: 1 });
      slash(x, y, mat.w * 1.1, -.35, '#ff2040', 240, 26); for (let i = 0; i < 46; i++) { const a = R(TAU), v = R(430, 90); part({ x, y: y + L * .25, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, g: 620, c: i % 4 ? '#e01038' : '#ff7a8c', s: R(6, 2.4), l: R(.9, .5), at: 240 }) } ring(o.x, o.y, 120, '#ff2040', 500, 5, 260); jolt(10, 300, 230);
    },
    // 貪欲の烙印：焼きごてが押され、金貨が吸いこまれる
    PP({ o, me }) {
      for (let i = 0; i < 18; i++)part({ x: me.x + R(110, -110), y: me.y + R(14, -14), to: o, arc: R(80, -80), ax: 1, ay: 0, s: R(8, 4), l: R(.55, .35), at: R(140), draw: coin });
      add(850, p => { const s = 58 * (1 + (1 - eo(cl(p * 4))) * 1.5); c.translate(o.x, o.y); c.globalAlpha = fade(p, .08, .55); c.strokeStyle = '#ff8a1c'; c.shadowColor = '#ff3a00'; c.shadowBlur = 22; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, s, 0, TAU); c.stroke(); c.beginPath(); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .785; c.moveTo(0, 0); c.lineTo(Math.cos(a) * s, Math.sin(a) * s) } c.stroke(); c.beginPath(); c.arc(0, 0, s * .42, 0, TAU); c.stroke() });
      burst(o.x, o.y, 40, ['#ff6a1c', '#ffd866', '#ff2a00'], 340, { at: 210, g: 300 }); for (let i = 0; i < 8; i++)add(700, p => { c.globalAlpha = .22 * (1 - p); c.fillStyle = '#c8b8a8'; c.beginPath(); c.arc(o.x + (i - 3.5) * 13, o.y - 90 * eo(p), 11 + 22 * p, 0, TAU); c.fill() }, { at: 240 + i * 20, dark: 1 }); jolt(6, 220, 200);
    },
    // 寄生する腐虫：虫の群れが相手の手札へ
    QQ({ o, foe, hit }) {
      tint('#0c1402', .4, 900); for (let i = 0; i < (hit ? 34 : 10); i++) { const t = hit ? { x: foe.x + R(130, -130), y: foe.y + R(20, -20) } : { x: o.x + R(90, -90), y: o.y + R(70, -70) }; part({ x: o.x, y: o.y, to: t, arc: R(120, -120), ax: R(1, -1), ay: R(1, -1), s: R(9, 5), l: R(1, .6), at: R(260), r: Math.atan2(t.y - o.y, t.x - o.x) + 1.57, vr: R(1.5, -1.5), draw: bug }) }
      for (let i = 0; i < 12; i++)part({ x: o.x + R(40, -40), y: o.y + R(30, -30), vx: R(60, -60), vy: R(20, -60), c: '#7ab81c', s: R(13, 7), l: R(1, .6), grow: 1.4 }); if (hit) burst(foe.x, foe.y, 24, ['#b8ff3a', '#5c7a1c'], 200, { at: 720 });
    }
  };
  /* ---------- 音の部品（ctx と出力は game.js の BGM から） ---------- */
  let A = null;
  const tone = (f0, f1, d, type, v, dt = 0) => { const t = A.ctx.currentTime + dt, s = A.ctx.createOscillator(), g = A.ctx.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(g); g.connect(A.out); s.start(t); s.stop(t + d + .05) };
  let NB = null;
  const hiss = (d, v, f0, f1 = f0, dt = 0, type = 'bandpass', q = 1) => { const x = A.ctx, t = x.currentTime + dt; if (!NB) { NB = x.createBuffer(1, x.sampleRate * 2, x.sampleRate); const a = NB.getChannelData(0); for (let i = 0; i < a.length; i++)a[i] = Math.random() * 2 - 1 } const s = x.createBufferSource(), f = x.createBiquadFilter(), g = x.createGain(); s.buffer = NB; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f); f.connect(g); g.connect(A.out); s.start(t, R()); s.stop(t + d + .05) };
  const boom = (v = .8, dt = 0) => { tone(120, 32, .7, 'sine', v, dt); hiss(.35, v * .5, 500, 90, dt, 'lowpass') };
  const chime = (fs, gap = .06, v = .07, dt = 0, d = .7) => fs.forEach((f, i) => { tone(f, f, d, 'sine', v, dt + i * gap); tone(f * 2.76, f * 2.76, d * .4, 'sine', v * .25, dt + i * gap) });
  const SND = {
    ZZ() { hiss(.4, .2, 2600, 900) },
    XX() { boom(1); tone(220, 40, 1, 'sawtooth', .12) },
    BB(h) { for (const m of [73.4, 110, 146.8, 174.6]) tone(m, m * .98, 1.4, 'sawtooth', .07); if (h) { boom(1, .15); boom(.7, .42); chime([587, 349, 294], .16, .08, .1, 1.2) } },
    DD() { for (let i = 0; i < 7; i++)tone(i % 2 ? 1500 : 2100, 900, .05, 'square', .05, i * .065); hiss(.5, .3, 400, 5000, .1); chime([880, 1318], .1, .07, .42) },
    EE(h) { tone(330, 660, .4, 'triangle', .14); tone(247, 494, .4, 'triangle', .14, .08); if (h) { chime([659, 988, 1318], .04, .09, .42); chime([784, 1175, 1568], .04, .09, .58) } },
    FF() { tone(70, 160, .5, 'sawtooth', .16); tone(740, 698, .7, 'sine', .08, .18); tone(785, 740, .7, 'sine', .08, .18); hiss(.4, .3, 3000, 500, .26) },
    GG(h) { hiss(.8, h ? .7 : .25, 200, 2600, 0, 'lowpass'); tone(80, 420, .6, 'sine', .3); if (h) boom(.7, .4) },
    HH() { chime([1318, 1568, 1976, 2349, 2637, 3136], .075, .055, 0, 1); hiss(.6, .08, 7000, 3000, .1) },
    II() { for (let i = 0; i < 3; i++)hiss(.16, .6, 5200, 900, .06 + i * .07, 'bandpass', 2); tone(400, 90, .5, 'sawtooth', .09, .3) },
    JJ() { for (let i = 0; i < 6; i++)hiss(.09, .32, 3200 + i * 200, 1400, i * .06); chime([587, 740, 880, 1175], .07, .07, .3) },
    KK() { hiss(1, .5, 900, 260, 0, 'bandpass', .7); tone(150, 60, .8, 'sawtooth', .1, .15); hiss(.4, .25, 2400, 700, .5) },
    MM() { for (let i = 0; i < 9; i++) { const f = 2100 + R(900); tone(f, f, .16, 'square', .025, .12 + i * .055) } [294, 277, 262].forEach((f, i) => tone(f, f * .97, .22, 'sawtooth', .09, i * .13)) },
    OO() { tone(520, 300, .9, 'sine', .12); tone(537, 311, .9, 'sine', .12, .05); hiss(.9, .3, 700, 1800, 0, 'bandpass', 5); boom(.45) },
    LL() { for (let i = 0; i < 6; i++) { tone(1700 + R(900), 700, .07, 'square', .06, i * .045); hiss(.06, .3, 5200, 2500, i * .045) } boom(.8, .32); tone(410, 390, .5, 'square', .06, .32) },
    NN() { hiss(.55, .5, 1600, 160, 0, 'lowpass'); tone(196, 49, 1, 'sawtooth', .12); boom(.6, .33) },
    CC() { hiss(.22, .5, 1200, 7000); tone(1900, 1750, .6, 'square', .05, .22); tone(2650, 2500, .5, 'triangle', .06, .22); hiss(.25, .8, 6000, 700, .24); boom(.9, .24) },
    PP() { chime([1976, 2349, 1976], .05, .05); boom(.7, .2); hiss(.9, .45, 4200, 1500, .22) },
    QQ() { for (let i = 0; i < 7; i++)tone(150 + R(90), 210 + R(60), .4, 'sawtooth', .035, i * .06); hiss(.8, .22, 4200, 5200, 0, 'bandpass', 9) },
    any() { chime([587, 880, 1175], .06, .08); boom(.4) }
  };
  const play = (k, h) => { if (!A || !A.on || !A.ctx) return; try { (SND[k] || SND.any)(h) } catch (e) { /* 音が出なくてもゲームは続ける */ } };
  const show = f => { on(); if (calm()) return; try { f() } catch (e) { console.warn(e) } };
  return {
    speed: v => (X = v), // 演出速度（game.js の SPX）
    audio(a) { A = a },
    // 効果が出る時
    cast(k, o) {
      if (cv) cv.className = '';
      play(k, o.hit); if (!o.o) return;
      if (calm()) { on(); return ring(o.o.x, o.o.y, 50, o.col, 500, 4) }
      show(() => { if (k !== 'ZZ' && k !== 'XX') cutin(o); if (ART[k]) ART[k](o); else { crest(o.o.x, o.o.y, 95, o.col, 5); burst(o.o.x, o.o.y, 50, [o.col, '#ffffff'], 330); ring(o.o.x, o.o.y, 170, o.col, 600, 6); jolt(4) } });
    },
    // 祭壇に置いた時（裏向きは煙だけ）
    put(p, col, fd, lv) {
      if (A && A.on && A.ctx) { if (fd) { hiss(.25, .3, 500, 150, 0, 'lowpass'); tone(90, 50, .2, 'sine', .3) } else { tone(140, 48, .28, 'sine', .55); hiss(.12, .25, 2600, 700); chime([[440, 587, 698, 880, 1175][lv - 1] || 587], 0, .07) } }
      if (p) show(() => { if (fd) return burst(p.x, p.y, 14, ['#6a5490', '#3a2d4a'], 150); ring(p.x, p.y, 62 + lv * 12, col, 420, 3 + lv); glow(p.x, p.y, 48 + lv * 9, col, 340); burst(p.x, p.y, 10 + lv * 6, [col, '#fff1c1'], 170 + lv * 35) });
    },
    // カードの獲得：色のついた光が自分の札へ飛ぶ
    gain(from, to, cols) { if (!cols.length) return; if (A && A.on && A.ctx) { chime(cols.length > 2 ? [587, 740, 880, 1175, 1480] : [587, 880, 1175], .055, .08); hiss(.3, .15, 2000, 6000) } if (from && to) show(() => { cols.forEach((col, i) => flow({ x: from.x + (i - (cols.length - 1) / 2) * 60, y: from.y }, to, 18, [col, '#ffffff'], { at: i * 70 })); ring(to.x, to.y, 100, cols[0], 500, 5, 560) }) },
    // ターンのはじめ
    turn(m, fin) { if (A && A.on && A.ctx) { boom(fin ? 1 : .7); chime([293.7, 440, 587], .02, .09, 0, 1.8); if (fin) boom(.9, .3) } if (m) show(() => { const x = m.x + m.w / 2, y = m.y + m.h / 2, col = fin ? '#ff2a4f' : '#d9b45a'; crest(x, y, Math.min(m.w, m.h) * .5, col, 6, 1200); ring(x, y, m.w * .7, col, 800, 6); burst(x, y, 36, [col, '#fff1c1'], 360) }) },
    // MP合計が出た時
    total(ps2) { if (A && A.on && A.ctx) { boom(.5); chime([440, 659, 880], .04, .07) } show(() => ps2.forEach(p => { if (!p) return; ring(p.x, p.y, 90, '#9fd6ff', 480, 5); burst(p.x, p.y, 18, ['#9fd6ff', '#ffffff'], 210) })) },
    // 決着（魔王復活のあとは、花火だけを重ねる）
    win(m, draw) {
      if (A && A.on && A.ctx) { if (draw) { boom(.9); tone(147, 73, 1.6, 'sawtooth', .1) } else { boom(1); [[293.7, 0], [349, .14], [440, .28], [587, .42], [740, .7], [880, .7], [1175, .7]].forEach(([f, d]) => { tone(f, f, d > .6 ? 1.6 : .3, 'sawtooth', .07, d); tone(f * 2, f * 2, d > .6 ? 1.4 : .25, 'triangle', .05, d) }); boom(1, .7) } }
      show(() => { cv.className = 'top'; if (draw) return tint('#000000', .5, 1000); for (let i = 0; i < 9; i++) { const x = W * R(.9, .1), y = H * R(.6, .12), cs = [['#ffd866', '#ffffff'], ['#ff4d6d', '#ffd0d8'], ['#8c6cff', '#e0d0ff'], ['#4de1ff', '#ffffff']][i % 4], at = i * 170; burst(x, y, 44, cs, 430, { at, g: 180, l: 1.1 }); ring(x, y, 110, cs[0], 600, 4, at) } if (m) crest(m.x + m.w / 2, m.y + m.h / 2, m.w * .55, '#ffd866', 5, 1800); jolt(7, 300) });
    },
    clear() { fx = []; ps = []; if (cv) cv.className = '' }
  };
})();

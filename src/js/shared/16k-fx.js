/* 対戦の派手な演出（ばぼるーむ・にじるーむ・ほろるーむ共用）— 16k-fx.js
 * 見た目は css/fx.css。ゲームの進み方には触らず、上に重ねて出すだけ（押す操作のじゃまはしない）。
 *   Fx.set({ sp, pal })      … 演出の速さ（0なら出さない）と、かけらの色
 *   Fx.land(el, 色)          … カードを出した：光の柱と輪
 *   Fx.burst(el, 色, 数)     … その場所から、かけらが砕けて飛ぶ
 *   Fx.aim(el, 色, ok)       … ねらいを定めて、当たれば砕ける
 *   Fx.clash({ a, b, ... })  … 2か所を照らして、2色の光線がぶつかる
 *   Fx.show({ img, ... })    … カードの絵を大きく映す
 *   Fx.wipe()                … ななめの帯が画面を横切る
 *   Fx.shot({ from, to, .. }) … 光の球が飛ぶ
 *   Fx.slab(文, 小さい文)    … ななめの黒い札
 *   Fx.ending(over, who)     … 決着の虹と紙ふぶき（1試合に1回だけ）
 * 出せない時（ほかの画面・演出なし・端末の「視差効果を減らす」）は、何もせず 0 を返す。出した時は、長さ（ミリ秒）を返す。
 * 文字は中で esc() を通す。色は #rrggbb だけを渡す */
const Fx = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let sp = () => 1,
    pal = ['#e5383b', '#f77f00', '#f2c200', '#2b9f4b', '#1e88e5', '#3b46b5', '#8e3fc2'];
  const rnd = (a, b) => a + Math.random() * (b - a),
    any = L => L[(Math.random() * L.length) | 0];
  const on = () => view === 'game' && !still.matches && document.visibilityState === 'visible' && sp() > 0;
  /* 要素の真ん中と大きさ。見えていなければ null */
  const at = el => {
    const r = el && el.getBoundingClientRect();
    return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null;
  };
  /* 1つの演出の入れ物。ms たったら消える */
  function layer(cls, ms, html, vars = {}) {
    const e = document.createElement('div');
    e.className = 'fxl ' + cls;
    e.setAttribute('aria-hidden', 'true');
    e.style.setProperty('--ms', ms + 'ms');
    for (const [k, v] of Object.entries(vars)) e.style.setProperty('--' + k, typeof v === 'number' ? Math.round(v) + 'px' : v);
    e.innerHTML = html;
    document.body.append(e);
    setTimeout(() => e.remove(), ms);
    return e;
  }

  /* ---------- かけら（1枚の canvas にまとめて描く。無くなったら canvas ごと消す） ---------- */
  const MAX = 220;
  let cv = null,
    cx = null,
    bits = [],
    last = 0;
  function add(L) {
    bits = bits.concat(L).slice(-MAX);
    if (cv) return;
    cv = document.createElement('canvas');
    cv.className = 'fxl fxbits';
    cv.setAttribute('aria-hidden', 'true');
    const d = Math.min(2, devicePixelRatio || 1);
    cv.width = innerWidth * d;
    cv.height = innerHeight * d;
    cx = cv.getContext('2d');
    cx.scale(d, d);
    document.body.append(cv);
    last = performance.now();
    requestAnimationFrame(step);
  }
  function step(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    cx.clearRect(0, 0, innerWidth, innerHeight);
    bits = bits.filter(b => (b.t += dt) < b.life && b.y < innerHeight + 40);
    for (const b of bits) {
      if (b.t < 0) continue;
      b.vx *= 1 - b.drag * dt;
      b.vy = b.vy * (1 - b.drag * dt) + b.g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.vr * dt;
      cx.save();
      cx.globalAlpha = Math.min(1, (b.life - b.t) * 2.5);
      cx.translate(b.x, b.y);
      cx.rotate(b.r);
      cx.scale(Math.cos(b.t * b.flip), 1); // 裏返りながら飛ぶ
      cx.fillStyle = b.c;
      half(b.s, -1);
      cx.fillStyle = '#ffffff8c'; // 半分だけ明るくして、宝石のように見せる
      half(b.s, 1);
      cx.restore();
    }
    if (bits.length) return void requestAnimationFrame(step);
    cv.remove();
    cv = cx = null;
  }
  function half(s, k) {
    cx.beginPath();
    cx.moveTo(0, -s);
    cx.lineTo(s * 0.55, 0);
    cx.lineTo(0, s);
    if (k < 0) cx.lineTo(-s * 0.55, 0);
    cx.fill();
  }
  const bit = o => ({ t: 0, r: rnd(0, 6), vr: rnd(-7, 7), flip: rnd(3, 9), s: rnd(4, 11), drag: 1.6, g: 520, life: rnd(0.7, 1.3), ...o });
  function spray(p, cols, n, pow = 1, wait = 0) {
    add(
      Array.from({ length: n }, () => {
        const a = rnd(0, Math.PI * 2),
          v = rnd(120, 620) * pow;
        return bit({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 140 * pow, c: any(cols), t: -wait / 1000 });
      }),
    );
  }
  function rain(cols, n, sec) {
    add(Array.from({ length: n }, () => bit({ x: rnd(0, innerWidth), y: -20, vx: rnd(-40, 40), vy: rnd(90, 240), g: 60, drag: 0.2, c: any(cols), t: -rnd(0, sec), life: 6 })));
  }

  /* ---------- 部品 ---------- */
  /* 丸く照らす所（L）を残して、まわりを暗くする */
  const dim = L => {
    const m = L.map(p => `radial-gradient(circle ${Math.round(Math.max(p.w, p.h) * 0.95)}px at ${Math.round(p.x)}px ${Math.round(p.y)}px,#0000 62%,#000)`).join(',');
    return `<i class="fxdim" style="-webkit-mask-image:${m};mask-image:${m}"></i>`;
  };
  /* 上から差すスポットライト */
  const cone = (p, c) => {
    const r = Math.max(p.w, p.h) * 0.8;
    return `<i class="fxcone" style="--c:${c};left:${Math.round(p.x - r)}px;width:${Math.round(r * 2)}px;height:${Math.round(p.y + r * 0.6)}px"></i>`;
  };
  const pos = p => `left:${Math.round(p.x)}px;top:${Math.round(p.y)}px`;
  const slabH = (t, sub, flip) => `<div class="fxslab${flip ? ' flip' : ''}"><b>${esc(t)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
  function shake() {
    const g = $('#game');
    if (g.querySelector('.winov')) return; // 選ぶ画面が出ている時は動かさない
    g.classList.remove('fxshake');
    void g.offsetWidth;
    g.classList.add('fxshake');
    setTimeout(() => g.classList.remove('fxshake'), 420);
  }

  /* ---------- 演出 ---------- */
  function land(el, c) {
    const p = on() && at(el);
    if (!p) return 0;
    layer('fxland', 760, `<i class="pil"></i><i class="ring"></i><i class="ring r2"></i>`, { x: p.x, y: p.y, w: p.w, h: p.h, c });
    spray(p, [c, '#ffffff'], 16, 0.6);
    return 350;
  }
  function burst(el, c, n = 34) {
    const p = on() && at(el);
    if (!p) return 0;
    layer('fxland', 620, '<i class="ring"></i><i class="ring r2"></i>', { x: p.x, y: p.y, w: p.w, h: p.h, c });
    spray(p, [c, c, '#ffffff'], n);
    return 350;
  }
  function aim(el, c, ok, ms = 1200) {
    const p = on() && at(el);
    if (!p) return 0;
    ms *= sp();
    layer(`fxaim ${ok ? 'ok' : 'ng'}`, ms, `${dim([p])}<svg class="ret" viewBox="-50 -50 100 100" style="${pos(p)}"><circle r="34"/><circle r="26"/><path d="M0-48V-20M0 48V20M-48 0H-20M48 0H20"/></svg>`, { c, w: Math.max(p.w, p.h, 34) });
    if (ok) setTimeout(() => on() && (burst(el.isConnected ? el : null, c) || spray(p, [c, '#ffffff'], 34)), ms * 0.42);
    return ms;
  }
  /* a・b … { el, c: 色, t: 札の文, win: true／false／null（引き分け） } */
  function clash({ a, b, ms = 1500 }) {
    const p = on() && at(a.el),
      q = p && at(b.el);
    if (!q) return 0;
    ms *= sp();
    const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 },
      tag = (s, r) => `<div class="fxnum ${s.win === true ? 'win' : s.win === false ? 'lose' : ''}" style="${pos(r)};--c:${s.c}"><b>${esc(s.t)}</b><span>${s.win === true ? 'WIN' : s.win === false ? 'LOSE' : 'DRAW'}</span></div>`;
    layer('fxclash', ms, `${dim([p, q])}${cone(p, a.c)}${cone(q, b.c)}<i class="beam" style="${pos(mid)};--c:${a.c};--a:-31deg"></i><i class="beam b2" style="${pos(mid)};--c:${b.c};--a:-16deg"></i><i class="hit" style="${pos(mid)}"></i>${tag(a, p)}${tag(b, q)}`);
    const hit = ms * 0.36;
    spray(mid, [a.c, b.c, '#ffffff'], 46, 1.1, hit);
    setTimeout(() => on() && shake(), hit);
    const L = a.win === false ? a : b.win === false ? b : null; // 負けた側は、最後に砕ける
    if (L) spray(L === a ? p : q, [L.c, '#ffffff'], 26, 0.8, ms * 0.62);
    return ms;
  }
  /* img … 画像の場所（blob: か data:）。無いカードは、名前だけ */
  function show({ img, name, label, c, flip, ms = 1250 }) {
    if (!on()) return 0;
    ms *= sp();
    const e = layer('fxshow', ms, `<i class="fxdim all"></i><i class="lamp"></i><i class="lamp l2"></i>${img ? '<div class="scr"><i></i></div>' : ''}${slabH(name, label, flip)}`, { c });
    if (img) e.querySelector('.scr i').style.backgroundImage = `url('${img}')`;
    spray({ x: innerWidth / 2, y: innerHeight * 0.42 }, [c, '#ffffff'], 30, 1.1, ms * 0.12);
    return ms;
  }
  function wipe(cols = pal, ms = 900) {
    if (!on()) return 0;
    ms *= sp();
    layer('fxwipe', ms, cols.map((c, i) => `<i style="--c:${c};--i:${i};--n:${cols.length}"></i>`).join(''));
    return ms;
  }
  function shot({ from, to, c, ms = 900 }) {
    const p = on() && at(from),
      q = p && at(to);
    if (!q) return 0;
    ms *= sp();
    const a = Math.atan2(q.y - p.y, q.x - p.x);
    layer('fxshot', ms, '<i></i>', { x: p.x, y: p.y, d: Math.hypot(q.x - p.x, q.y - p.y), a: a + 'rad', c });
    spray(p, [c, '#ffffff'], 14, 0.6);
    spray(q, [c, '#ffffff'], 36, 1, ms * 0.5);
    setTimeout(() => on() && shake(), ms * 0.5);
    return ms;
  }
  function slab(t, sub, { flip = false, ms = 1000, c = '#ffffff' } = {}) {
    if (!on()) return 0;
    ms *= sp();
    layer('fxword', ms, slabH(t, sub, flip), { c });
    return ms;
  }
  /* 左右から広がる虹の帯 */
  const ribbons = cols => {
    const y = i => 2 + (i * 58) / cols.length,
      edge = i => [-4, y(i), 16, y(i) + 5, 33 - i, 48 + i * 4, 38 - i * 2.4, 106],
      band = i => {
        const [a, b, c, d, e, f, g, h] = edge(i),
          [A, B, C, D, E, F, H, I] = edge(i + 1);
        return `<path fill="${cols[i]}" d="M${a} ${b}C${c} ${d} ${e} ${f} ${g} ${h}L${H} ${I}C${E} ${F} ${C} ${D} ${A} ${B}Z"/>`;
      },
      g = cols.map((_, i) => band(i)).join('');
    return `<svg class="rib" viewBox="0 0 100 100" preserveAspectRatio="none">${g}</svg><svg class="rib r2" viewBox="0 0 100 100" preserveAspectRatio="none">${g}</svg>`;
  };
  /* 決着。over … 決着しているか（描きなおすたびに呼んでよい）／who() … { name: 勝った人, me: 自分が勝ったか（true／false。1台で2人分なら null） } */
  let ended = false;
  function ending(over, who) {
    if (!over) return void (ended = false);
    if (ended) return;
    ended = true;
    if (!on()) return;
    const { name, me } = who(),
      sub = `${name}の勝利`;
    if (me === false) {
      layer('fxend lose', 1700, slabH('YOU LOSE', sub));
      return rain(['#7d8aa5', '#56617a', '#aab4c8'], 36, 1.2);
    }
    layer('fxend', 3800, `<i class="glow"></i>${ribbons(pal)}${slabH(me ? 'YOU WIN!' : 'WINNER!', sub)}`);
    rain([...pal, '#ffffff'], 130, 2.4);
  }
  return { set: o => ({ sp = sp, pal = pal } = o), land, burst, aim, clash, show, wipe, shot, slab, ending };
})();

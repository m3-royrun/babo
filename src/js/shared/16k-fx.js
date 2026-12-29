/* 対戦の派手な演出の、共通のしくみ（バボカ・ホロビート・にじなな共用）— 16k-fx.js
 * ここには「いつ・どこに・何秒」と、かけらの動きだけ。絵の作り方（look）はゲームごとに分ける：
 *   バボカ … shared/14b-fx.js（バレー）／ほろ … horo/js/fx.js（和風）／にじ … niji/js/fx.js（虹とクリスタル）
 * 見た目の共通部分は css/fx.css。ゲームの進み方には触らず、上に重ねて出すだけ（押す操作のじゃまはしない）。
 *   Fx.set({ sp, look })     … 演出の速さ（0なら出さない）と、絵の作り方
 *   Fx.land(el, 色)          … カードを出した
 *   Fx.burst(el, 色, 数)     … その場所で、はじける
 *   Fx.clash({ a, b })       … 2か所を照らして、ぶつかる
 *   Fx.show({ img, ... })    … カードの絵を大きく映す
 *   Fx.wipe()                … 画面を横切る
 *   Fx.ending(over, who)     … 決着（1試合に1回だけ）
 *   Fx.act([el...], ms, draw) … そのほかの演出。draw(ms, 場所...) の中で、下の Fx.kit を使って描く
 * 出せない時（ほかの画面・「演出を表示しない」・端末の「視差効果を減らす」・場所が見えない）は、何もせず 0 を返す。出した時は、次へ進んでよいまでの時間（ミリ秒）を返す。
 * テンポが悪くならないように、消えきる前（KEEP の割合）で次へ進む。長さを変える時は、1つ1.2秒くらいまでにする。
 * 外からの文字は esc() を通す。色は #rrggbb だけを渡す */
const Fx = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let sp = () => 1,
    look = null;
  const rnd = (a, b) => a + Math.random() * (b - a),
    any = L => L[(Math.random() * L.length) | 0];
  const on = () => view === 'game' && !still.matches && document.visibilityState === 'visible' && sp() > 0;
  const KEEP = { land: 0.42, clash: 0.78, show: 0.72 };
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
  FXSKIP.on(() => (bits = [])); /* タップで飛ばした時（16l-nofx.js） */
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
      look.shape(cx, b);
      cx.restore();
    }
    if (bits.length) return void requestAnimationFrame(step);
    cv?.remove();
    cv = cx = null;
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
  function rain(cols, n, sec, o = {}) {
    add(Array.from({ length: n }, () => bit({ x: rnd(0, innerWidth), y: -20, vx: rnd(-40, 40), vy: rnd(90, 240), g: 60, drag: 0.2, c: any(cols), t: -rnd(0, sec), life: 6, ...o })));
  }

  /* ---------- 部品 ---------- */
  const pos = p => `left:${Math.round(p.x)}px;top:${Math.round(p.y)}px`;
  /* 丸く照らす所（L）を残して、まわりをおおう */
  const dim = L => {
    const m = L.map(p => `radial-gradient(circle ${Math.round(Math.max(p.w, p.h) * 0.95)}px at ${Math.round(p.x)}px ${Math.round(p.y)}px,#0000 62%,#000)`).join(',');
    return `<i class="fxdim" style="-webkit-mask-image:${m};mask-image:${m}"></i>`;
  };
  /* 上から差すスポットライト */
  const cone = (p, c) => {
    const r = Math.max(p.w, p.h) * 0.8;
    return `<i class="fxcone" style="--c:${c};left:${Math.round(p.x - r)}px;width:${Math.round(r * 2)}px;height:${Math.round(p.y + r * 0.6)}px"></i>`;
  };
  /* 画面いっぱいの SVG（座標は画面の px のまま） */
  const svg = (h, cls = '') => `<svg class="fxsvg ${cls}" width="${innerWidth}" height="${innerHeight}" viewBox="0 0 ${innerWidth} ${innerHeight}">${h}</svg>`;
  /* 文の札。w … 見出しの下に小さく出す文 */
  const slab = (t, w, flip) => `<div class="fxslab${flip ? ' flip' : ''}"><b>${esc(t)}</b>${w ? `<span>${esc(w)}</span>` : ''}</div>`;
  /* 数の札。s … { t: 数, win, c: 色, w: 勝ち負けの代わりの言葉 } */
  const tag = (s, p) => `<div class="fxnum ${s.win === true ? 'win' : s.win === false ? 'lose' : ''}" style="${pos(p)};--c:${s.c}"><b>${esc(s.t)}</b><span>${esc(s.w || look.words[s.win === true ? 0 : s.win === false ? 1 : 2])}</span></div>`;
  function shake() {
    const g = $('#game');
    if (!on() || g.querySelector('.winov')) return; // 選ぶ画面が出ている時は動かさない
    g.classList.remove('fxshake');
    void g.offsetWidth;
    g.classList.add('fxshake');
    setTimeout(() => g.classList.remove('fxshake'), 420);
  }

  /* ---------- 演出 ---------- */
  function act(els, ms, draw) {
    if (!on()) return 0;
    const P = els.map(at);
    if (P.some(p => !p)) return 0;
    ms *= sp();
    draw(ms, ...P);
    return ms;
  }
  const land = (el, c) => act([el], 760, (ms, p) => look.land(ms, p, c)) * KEEP.land;
  const burst = (el, c, n = 34) => act([el], 760, (ms, p) => look.burst(ms, p, c, n)) * KEEP.land;
  /* a・b … { el, c: 色, t: 札の文, win: true／false／null（引き分け） } */
  const clash = ({ a, b, ms = 1200 }) =>
    act([a.el, b.el], ms, (ms, p, q) => {
      look.clash(ms, a, b, p, q, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
      layer('fxtags', ms, tag(a, p) + tag(b, q));
      setTimeout(shake, ms * 0.36);
    }) * KEEP.clash;
  /* o … { img: 画像の場所（blob: か data:）, name, label, c, flip }。絵のないカードは、名前だけ */
  const show = o =>
    act([], o.ms || 1050, ms => {
      const e = look.show(ms, o),
        i = e.querySelector('.scr i');
      if (o.img && i) i.style.backgroundImage = `url('${o.img}')`;
    }) * KEEP.show;
  const scr = o => (o.img ? '<div class="scr"><i></i></div>' : '');
  const wipe = () => act([], 900, ms => look.wipe(ms));
  /* 決着。over … 決着しているか（描きなおすたびに呼んでよい）／who() … { name: 勝った人, me: 自分が勝ったか（true／false。1台で2人分なら null） } */
  let ended = false;
  function ending(over, who) {
    if (!over) return void (ended = false);
    if (ended) return;
    ended = true;
    if (!on()) return;
    const { name, me } = who();
    look.end(me, `${name}の勝利`);
  }
  return { set: o => ({ sp = sp, look = look } = o), act, land, burst, clash, show, wipe, ending, kit: { rnd, any, layer, add, bit, spray, rain, pos, dim, cone, svg, slab, scr, shake } };
})();

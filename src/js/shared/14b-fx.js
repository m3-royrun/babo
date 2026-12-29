/* バボカ!!BREAK 対戦シミュレーター — 14b-fx.js
 * バボカの対戦の演出：バレーボール。ボールが弧を描いて飛び、床ではずみ、ネットがゆれる
 *   登場・サーブ・アタック・ドシャット・ジャッジ・ロスト・セット開始・決着・特別なカード（レアリティがS・SPのイベントと、頂・頂Pのスキル。rareFx）。しくみは 16k-fx.js の Fx、見た目は css/fx-ball.css
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

const FXP = ['#ff5a4d', '#39a0ff']; /* P1・P2 の色 */
const slotEl = (ix, zone) => $(`#game .slot[data-p="${ix}"][data-zone="${zone}"]`);
const VB = (() => {
  const { rnd, layer, add, bit, spray, pos, dim, cone, svg, slab, scr, shake } = Fx.kit;
  const FLOOR = '#f0a050',
    GOLD = '#ffd23a',
    BIG = 10; /* オフェンスがこれ以上のアタックと、それを受けきった時は、少し派手にする */
  /* ---- ボールの通り道（u：0→1） ---- */
  const arc = (p, q, h) => u => ({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u - 4 * h * u * (1 - u), s: 1 + 1.1 * u * (1 - u) * (h > 60 ? 2 : 0) });
  const smash = (p, q) => u => ({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, s: 3.4 - 2.4 * u });
  /* 床ではずみながら転がる */
  const drop = (q, dir, w = 130) => u => ({ x: q.x + dir * w * u, y: q.y + 26 - 78 * (1 - u) ** 1.5 * Math.abs(Math.sin(u * Math.PI * 3)), s: 1 });
  /* ボールを1つ飛ばす。t0〜t1 … 全体の長さ ms のうちの割合。いくつかに分けて残像をつける */
  function fly(e, path, ms, t0, t1, { spin = 540, ghosts = 3, fire = false } = {}) {
    for (let g = ghosts; g >= 0; g--) {
      const b = document.createElement('div');
      b.className = 'vball' + (fire ? ' fire' : '');
      b.innerHTML = BALL;
      e.append(b);
      const N = 22;
      b.animate(
        Array.from({ length: N + 1 }, (_, i) => {
          const u = i / N,
            p = path(u);
          return { transform: `translate(${p.x}px,${p.y}px) scale(${p.s}) rotate(${spin * u}deg)`, opacity: g ? 0.34 - g * 0.09 : 1 };
        }),
        { duration: (t1 - t0) * ms, delay: t0 * ms + g * 26 },
      );
    }
  }
  /* 床に当たった時の、ひしゃげた輪とほこり */
  const thud = (p, t) => `<i class="vthud" style="${pos(p)};--t:${t}"></i><i class="vthud v2" style="${pos(p)};--t:${t}"></i>`;
  const dust = (p, c, wait, n = 24) => spray(p, [FLOOR, '#ffd9a8', c], n, 0.75, wait);
  /* 床のひび割れ */
  const crack = (p, t) => {
    const arm = i => {
      const a = (i / 15) * Math.PI * 2 + rnd(-0.15, 0.15);
      let r = 0,
        d = 'M0 0';
      for (let k = 0; k < 5; k++) d += `L${(Math.cos((a + rnd(-0.28, 0.28))) * (r += rnd(6, 24))).toFixed(0)} ${(Math.sin(a + rnd(-0.28, 0.28)) * r * 0.75).toFixed(0)}`;
      return d;
    };
    return svg(`<g transform="translate(${p.x} ${p.y})"><path class="vcrack" style="--t:${t}" pathLength="1" d="${Array.from({ length: 15 }, (_, i) => arm(i)).join('')}"/></g>`);
  };
  /* うしろの光（10点以上の時） */
  const flare = (p, c, t) => `<i class="vflare" style="${pos(p)};--c:${c};--t:${t}"></i>`;
  /* 漫画の集中線 */
  const lines = (p, c = '#ffffff') => `<i class="vline" style="--x:${Math.round(p.x)}px;--y:${Math.round(p.y)}px;--c:${c}"></i>`;
  /* ボールの軌道の線 */
  const trail = (p, q, h, c) => svg(`<path pathLength="1" d="M${p.x} ${p.y}Q${(p.x + q.x) / 2} ${(p.y + q.y) / 2 - 2 * h} ${q.x} ${q.y}" stroke="${c}"/>`, 'vtrail');
  /* ネット（真ん中の帯の所）。t … ゆれる時 */
  const net = t => {
    const r = $('#game .net')?.getBoundingClientRect();
    return r ? `<i class="vnet" style="top:${Math.round(r.top + r.height / 2)}px;left:${Math.round(r.left)}px;width:${Math.round(r.width)}px;--t:${t}"></i>` : '';
  };
  const word = (t, y, c, t0 = 0) => `<b class="vword" style="top:${Math.round(y)}px;--c:${c};--t:${t0}">${esc(t)}</b>`;
  /* 紙テープ */
  const tapes = (n, sec) => add(Array.from({ length: n }, (_, i) => bit({ k: 'tape', x: rnd(0, innerWidth), y: -40, vx: rnd(-30, 30), vy: rnd(110, 260), vr: rnd(-1.5, 1.5), r: rnd(-0.6, 0.6), flip: rnd(1, 3), g: 40, drag: 0.2, s: rnd(12, 22), c: ['#e0242b', '#ffd23a', '#1f6fe0', '#ffffff', '#ff7a1a'][i % 5], t: -rnd(0, sec), life: 6 })));
  const look = {
    words: ['成功', '失敗', ''],
    /* かけら：床のほこり（丸）・紙テープ・羽・光の粒 */
    shape(cx, { k, s, c }) {
      cx.beginPath();
      if (k === 'tape') {
        cx.strokeStyle = c;
        cx.lineWidth = s * 0.42;
        cx.moveTo(-s * 0.4, -s * 2.4);
        cx.bezierCurveTo(s * 1.4, -s * 1.2, -s * 1.6, s * 0.2, s * 0.4, s * 2.4);
        return cx.stroke();
      }
      cx.fillStyle = c;
      if (k === 'feather') {
        cx.moveTo(0, -s * 1.7);
        cx.quadraticCurveTo(s * 0.9, 0, 0, s * 1.7);
        cx.quadraticCurveTo(-s * 0.55, 0, 0, -s * 1.7);
        return cx.fill();
      }
      if (k === 'glow') {
        cx.globalAlpha *= 0.3;
        cx.arc(0, 0, s, 0, 7);
        cx.fill();
        cx.globalAlpha *= 2.4;
        cx.beginPath();
      }
      cx.arc(0, 0, s * 0.55, 0, 7);
      cx.fill();
    },
    /* 登場：ふみこんで、床がキュッと鳴る */
    land(ms, p, c) {
      layer('vland', ms, `${lines(p, c)}${thud({ x: p.x, y: p.y + p.h * 0.4 }, 0)}`);
      dust({ x: p.x, y: p.y + p.h * 0.4 }, c, 0, 14);
    },
    burst(ms, p, c, n) {
      layer('vland', ms, thud(p, 0));
      dust(p, c, 0, n);
    },
    clash: () => {},
    show: (ms, o) => layer('fxshow vshow', ms, `<i class="fxdim all"></i>${lines({ x: innerWidth / 2, y: innerHeight * 0.42 }, o.c)}${scr(o)}${slab(o.name, o.label, o.flip)}`, { c: o.c }),
    /* コートの床が横切る */
    wipe: ms => layer('vcourt', ms, '<svg viewBox="0 0 180 90" preserveAspectRatio="none"><path d="M0 0H180V90H0Z" fill="#e88b3a"/><path d="M12 12H168V78H12ZM90 12V78M60 12V78M120 12V78" fill="none" stroke="#fff" stroke-width="1.6"/></svg>'),
    end(me, sub) {
      const W = innerWidth,
        H = innerHeight;
      if (me === false) {
        const e = layer('fxend lose', 2000, `<i class="fxdim all"></i>${slab('敗北…', sub)}`);
        return fly(e, drop({ x: W * 0.2, y: H * 0.72 }, 1, W * 0.6), 2000, 0.05, 0.9, { ghosts: 0, spin: 900 });
      }
      const top = x => ({ x: W * x, y: H * 0.5, w: W * 0.42, h: 0 }),
        e = layer('fxend vend', 3800, `<i class="fxdim all"></i>${cone(top(0.2), '#ffd23a')}${cone(top(0.5), '#ffffff')}${cone(top(0.8), '#ffd23a')}${slab(me ? '勝利！' : '試合終了！', sub)}`);
      for (let i = 0; i < 7; i++) fly(e, arc({ x: W * rnd(-0.1, 1.1), y: H + 40 }, { x: W * rnd(0, 1), y: H + 60 }, H * rnd(0.4, 0.8)), 3800, 0.03 + i * 0.07, 0.4 + i * 0.07, { ghosts: 0, spin: 900 });
      tapes(80, 2.2);
    },
  };
  /* サーブ：山なりにネットを越える */
  const serve = (from, to, c, n, flip) =>
    Fx.act([from, to], 800, (ms, p, q) => {
      const h = innerHeight * 0.22,
        e = layer('vshot', ms, `${trail(p, q, h, c)}${net(0.36)}${thud(q, 0.62)}`);
      fly(e, arc(p, q, h), ms, 0, 0.62);
      dust(q, c, ms * 0.62);
      layer('fxword', ms, slab(`サーブ ${n}`, '', flip), { c });
    });
  /* アタック：カードの絵 → 画面の手前から、相手のコートへたたきこむ */
  let seen = new Set(); // もう大きく映したカード。2回目からは、文だけにして短くする
  const spike = (to, c, n, card, flip) => {
    const big = n >= BIG,
      first = !seen.has(card.name),
      k = first ? 0.6 : 0.2,
      end = first ? 0.8 : 0.52;
    seen.add(card.name);
    return Fx.act([to], (first ? 1250 : 800) + (big ? 150 : 0), (ms, q) => {
      const name = `${big ? '強烈スパイク！！' : 'スパイク！'} ${n}`;
      if (first) Fx.show({ img: card.img, name, label: card.name, c, flip, ms: 880 });
      else layer('fxword', ms, slab(name, card.name, flip), { c });
      const p = { x: innerWidth * (q.x > innerWidth / 2 ? 0.2 : 0.8), y: innerHeight * 0.45 },
        e = layer('vshot vhit', ms, `${big ? flare(q, '#ff5a1f', end) + crack(q, end) : ''}${lines(q, big ? '#ffb03a' : '#ffffff')}${net(end - 0.06)}${thud(q, end)}${big ? thud(q, end + 0.08) : ''}`);
      fly(e, smash(p, q), ms, k, end, { spin: 360, ghosts: big ? 8 : 5, fire: big });
      dust(q, c, ms * end, big ? 90 : 44);
      if (big) setTimeout(shake, ms * end + 160);
      setTimeout(shake, ms * end);
    });
  };
  /* ドシャット：ネットぎわで、まっすぐたたき落とす */
  const roof = (from, to, c, n) =>
    Fx.act([from, to], 950, (ms, p, q) => {
      const e = layer('vshot vhit', ms, `${lines(q)}${net(0.12)}${thud(q, 0.42)}${word(`ドシャット！ ${n}`, innerHeight * 0.36, c, 0.1)}`);
      fly(e, smash(p, q), ms, 0.14, 0.42, { ghosts: 5 });
      fly(e, drop(q, 1), ms, 0.42, 1, { ghosts: 0 });
      dust(q, c, ms * 0.42, 44);
      setTimeout(shake, ms * 0.42);
    });
  /* ジャッジ：打たれたボールを受ける。成功なら上がり（ブロックは打ち返し）、失敗なら床に落ちる */
  const judge = (el, src, d) => {
    const big = d.ok && d.src === 'attack' && d.m >= BIG,
      len = big ? 1400 : 1200;
    return Fx.act([el, src], len, (ms, p, q) => {
      const c = FXP[d.ix],
        block = d.area === 'center',
        e = layer('vjudge' + (big ? ' vbig' : ''), ms, `${dim([p, q])}${big ? flare(p, GOLD, 0.34) + lines(p, GOLD) : ''}${trail(q, p, 14, FXP[d.ix ^ 1])}${net(block ? 0.32 : 0.2)}${thud(p, d.ok ? 0.34 : 0.4)}${big ? thud(p, 0.42) : ''}${d.ok ? word((big ? 'スーパー' : 'ナイス') + (block ? 'ブロック！' : 'レシーブ！'), innerHeight * 0.5, big ? '#d98a00' : c, 0.36) : ''}`);
      fly(e, arc(q, p, 14), ms, 0.04, 0.34, { fire: d.src === 'attack' && d.m >= BIG, ghosts: big ? 6 : 3 });
      if (!d.ok) fly(e, drop(p, p.x < innerWidth / 2 ? 1 : -1), ms, 0.34, 0.95, { ghosts: 0, spin: 700 });
      else if (block) fly(e, smash(p, { x: q.x, y: q.y }), ms, 0.34, 0.62);
      else fly(e, arc(p, { x: innerWidth / 2, y: p.y }, innerHeight * 0.3), ms, 0.34, 0.9, { ghosts: 1 });
      dust(p, c, ms * 0.34, 26);
      if (big) {
        spray(p, [GOLD, GOLD, '#ffffff', c], 60, 1.2, ms * 0.36);
        setTimeout(shake, ms * 0.5);
      }
    }) && Fx.clash({
      ms: len, a: { el, c: FXP[d.ix], t: String(d.n), win: d.ok }, b: { el: src, c: FXP[d.ix ^ 1], t: String(d.m), win: null, w: '攻撃' } });
  };
  /* ロスト：ボールが床に落ちて、笛が鳴る */
  const whistle = el =>
    Fx.act([el], 1500, (ms, p) => {
      const e = layer('vshot', ms, `${thud(p, 0.02)}${word('ピーッ！', innerHeight * 0.24, '#e0242b', 0)}`);
      fly(e, drop(p, p.x < innerWidth / 2 ? 1 : -1, 170), ms, 0, 0.95, { ghosts: 0, spin: 800 });
      dust(p, '#e0242b', 0, 34);
      setTimeout(shake, 30);
    });
  /* セット開始：コートが横切って、得点板 */
  const setOn = (t, w) =>
    Fx.wipe() &&
    Fx.act([], 1050, ms => {
      layer('fxword', ms, slab(t, w), { c: '#ffffff' });
    });
  /* 紙テープの大砲：画面の下の両はしから、真ん中の上へ */
  const cannon = (cols, n, wait) =>
    add(
      Array.from({ length: n }, (_, i) => {
        const l = i % 2 ? 1 : -1,
          v = innerHeight * rnd(0.9, 1.9);
        return bit({ k: i % 3 ? 'tape' : '', x: innerWidth / 2 - (l * innerWidth) / 2, y: innerHeight * 0.96, vx: l * v * rnd(0.12, 0.5), vy: -v, g: innerHeight * 1.5, drag: 0.9, vr: rnd(-4, 4), s: rnd(8, 17), c: cols[i % cols.length], t: -wait / 1000 - rnd(0, 0.12), life: 2 });
      }),
    );
  /* 山の頂上と、立ちのぼる光の柱（頂・頂P） */
  const PEAK = `<i class="tpil"></i><b class="tkan" aria-hidden="true">頂</b><svg class="tmt" viewBox="0 0 200 100" preserveAspectRatio="none"><path d="M-10 104L30 62L48 74L78 26L92 36L100 14L110 34L124 24L152 72L168 60L210 104Z" fill="#141a38"/><path d="M100 14L110 34L124 24L136 45L122 40L114 56L102 38L90 54L80 42L66 46L78 26L92 36Z" fill="#f4f8ff"/></svg>`;
  /* 特別なカード。暗くなってスポットライト → カードが飛びこむ → 光とテープが爆発
   *   S・SP … イベント（SPは虹色）／頂・頂P … スキル（山の頂上に光の柱。頂Pは虹色）。ms … 長さ */
  const EVC = { 頂: ['#ffe9a8', '#ffffff', '#ffc531', '#5fa8ff'], 頂P: ['#ff6b8a', '#ffc04a', '#fff27a', '#62e6a0', '#62c0ff', '#c08cff', '#ffffff'], S: ['#ffd23a', '#e0242b', '#ff8a1f', '#ffffff'], SP: ['#ff3b5c', '#ff9d1f', '#ffe23a', '#37d67a', '#2fa8ff', '#a45cff', '#ffffff'] };
  const EVK = { S: 'vs', SP: 'vsp', 頂: 'vtop', 頂P: 'vtop vsp' };
  const rare = (r, name, img, flip, len) =>
    Fx.act([], len, ms => {
      const W = innerWidth,
        H = innerHeight,
        p = { x: W / 2, y: H * 0.43 },
        cols = EVC[r],
        top = r[0] === '頂',
        spot = (x, c) => cone({ x: W * x, y: H * 0.62, w: W * 0.4, h: 0 }, c),
        e = layer(
          `vev ${EVK[r]}`,
          ms,
          `<i class="fxdim all"></i>${spot(0.12, cols[0])}${spot(0.5, '#ffffff')}${spot(0.88, cols[1])}<i class="evrays" style="${pos(p)}"></i>${top ? PEAK : ''}${lines(p, cols[0])}<i class="evflash" style="${pos(p)}"></i>${[0.24, 0.3, 0.38, 0.48].map(t => `<i class="evring" style="${pos(p)};--t:${t}"></i>`).join('')}<div class="evcard${flip ? ' flip' : ''}" style="${pos(p)}"><div class="${img ? '' : 'no'}">${img ? '' : esc(name)}</div></div><div class="evname${flip ? ' flip' : ''}"><em>${r}</em><b>${esc(name)}</b>${top ? '<span>スキル発動！</span>' : ''}</div>`,
        );
      if (img) e.querySelector('.evcard > div').style.backgroundImage = `url('${img}')`;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        fly(e, u => ({ x: p.x + Math.cos(a) * u * Math.max(W, H) * 0.75, y: p.y + Math.sin(a) * u * Math.max(W, H) * 0.75, s: 0.7 + u * 2.6 }), ms, 0.24, 0.52, { ghosts: 2, spin: 900, fire: r === 'S' });
      }
      spray(p, cols, 80, 1.5, ms * 0.24);
      cannon(cols, 90, ms * 0.26);
      for (const t of [0.24, 0.36]) setTimeout(shake, ms * t);
    });
  return { look, serve, spike, roof, judge, whistle, setOn, rare, reset: () => (seen = new Set()), kit: { fly, arc, smash, drop, thud, crack, lines } };
})();
/* 対戦の準備で選んだこと。sp … 演出の時間にかける数（バーは 16l-nofx.js の SPD） */
const OPT = Object.assign({ sp: '1' }, store.get('opt', {}));
SPD.draw();
Fx.set({ sp: () => (NOFX.on() ? 0 : +OPT.sp), look: VB.look });
/* 演出が終わる時刻。CPU の次の手（08-engine.js の cpuDelay）と「LOST！」は、これを待つ */
let fxEnd = 0;
const fxLeft = () => Math.max(0, fxEnd - Date.now());
/* タップで飛ばした時（16l-nofx.js）：CPUの次の手も待たせない */
FXSKIP.on(() => {
  if (SIM || G?.online || !fxLeft()) return;
  fxEnd = 0;
  if (cpuAt > Date.now() + 250 && G?.wait && !G.tut && !G.busy && G.p[G.wait.who].cpu) schedCpu(250);
});
/* ド派手な演出を出すカードのレアリティ：イベントは S・SP（使った時）、どのカードでも 頂・頂P（スキルを使った時）。ちがえば '' */
const rareOf = c => {
  const r = String((c && c.rar) || '').normalize('NFKC').replace(/\s/g, '').toUpperCase();
  return /^頂P?$/.test(r) || (/^SP?$/.test(r) && c.type === 'event') ? r : '';
};
let rareSeen = new Set(); /* この試合で、もう演出を出した特別なカード */
const FXK = {
  /* キャラの登場。area … エリア */
  in: d => Fx.land(slotEl(d.ix, d.area), FXP[d.ix]),
  /* サーブ・アタック・ドシャット。area … 打ったエリア／n … オフェンス／id … 打ったカード */
  shot(d) {
    const c = FXP[d.ix],
      flip = isDuo() && d.ix === 1,
      from = slotEl(d.ix, d.area),
      to = slotEl(d.ix ^ 1, 'receive'),
      i = card(d.id);
    if (d.area === 'serve') return VB.serve(from, to, c, d.n, flip);
    if (d.area === 'center') return VB.roof(from, to, c, d.n);
    return VB.spike(to, c, d.n, { name: i ? i.name : '', img: i && okImg(IMG[i.id]) ? IMG[i.id] : '' }, flip);
  },
  /* 特別なカードを使った（rareOf）。id … 使ったカード。頂のスキルは何度も使うことがあるので、2回目からは短く。S・SPのイベントのうち12枚は、カードごとの専用の演出（14c-fx-cards.js） */
  rare(d) {
    const c = card(d.id),
      r = rareOf(c),
      again = rareSeen.has(d.id),
      len = r[0] !== '頂' ? 1900 : again ? 1100 : 1800;
    if (!r) return 0;
    rareSeen.add(d.id);
    if (CARDFX.of(c)) return CARDFX.play(c, r, okImg(IMG[c.id]) ? IMG[c.id] : '', isDuo() && d.ix === 1, again);
    return VB.rare(r, c.name, okImg(IMG[c.id]) ? IMG[c.id] : '', isDuo() && d.ix === 1, len);
  },
  /* ブロック・レシーブのジャッジ。area … 受けたエリア／src … 打ったエリア／n … ディフェンス／m … オフェンス */
  judge: d => VB.judge(slotEl(d.ix, d.area), slotEl(d.ix ^ 1, d.src), d),
  /* セット開始 */
  set: d => (d.n === 1 && (VB.reset(), CARDFX.ready(), (rareSeen = new Set())), VB.setOn(`第${d.n}セット`, `サーブ：${winLabel(d.ix).replace(/（.*）$/, '')}`)),
};
const fxHide = () => SIM || CPU_DRY || window.selfTestBusy; /* 先読み・自己テストの間は出さない */
function playFx(k, d) {
  if (fxHide()) return;
  if (G && G.online && G.online.role === 'host') Online.send({ t: 'fx', k, ...d });
  const ms = FXK[k](d) || 0;
  fxEnd = Date.now() + ms * 0.85; /* 消えきる前に次へ進む */
  sndFx(k, d, ms); /* 音（14d-snd.js） */
}
/* 特別なカードの演出を出し、見せ終わるまで待つ（選ぶ画面と重ならないように）。待つ間に別の試合になったら false */
async function rareFx(ix, c) {
  if (!rareOf(c) || fxHide()) return true;
  const g0 = G,
    wait = () => fxLeft() && FXSKIP.wait(fxLeft());
  await wait(); /* 前の演出（登場など） */
  if (G !== g0) return false;
  playFx('rare', { ix, id: c.id });
  await wait();
  return G === g0;
}
/* オンライン対戦の子：親から届いた演出（外からの値なので、形を確かめてから出す） */
function recvFx(m) {
  const num = v => Number.isInteger(v) && v >= -999 && v <= 9999,
    area = v => ALLA.includes(v);
  if (!G || (m.ix !== 0 && m.ix !== 1)) return;
  if (m.k === 'lost') return void lostFlash(m.ix);
  const ok = { in: () => area(m.area), shot: () => area(m.area) && num(m.n), judge: () => area(m.area) && area(m.src) && num(m.n) && num(m.m), set: () => num(m.n), rare: () => typeof m.id === 'string' };
  if (Object.hasOwn(ok, m.k) && ok[m.k]()) playFx(m.k, { ix: m.ix, area: m.area, src: m.src, n: m.n, m: m.m, ok: m.ok === true, id: typeof m.id === 'string' ? m.id : '' });
}
/* ロストした時に「LOST！」を大きく出す（試合画面を見ている時だけ。先読み中は出さない）。
   「演出を表示しない」の時も、点が入ったことがわかるように、これだけは短く出す */
async function lostFlash(ix) {
  if (G && G.online && G.online.role === 'host') Online.send({ t: 'fx', k: 'lost', ix });
  if (fxHide() || view !== 'game') return;
  const w = fxLeft(),
    g0 = G,
    off = NOFX.on();
  if (w) await FXSKIP.wait(w); /* ジャッジの演出を見せてから */
  if (!G || !sameGame(g0) || view !== 'game') return;
  document.querySelector('.lostfx')?.remove();
  const d = document.createElement('div');
  d.className = 'lostfx' + (off ? ' still' : '') + (isDuo() && ix === 1 ? ' flip' : '');
  d.setAttribute('aria-live', 'assertive');
  d.innerHTML = `<div><b>LOST！</b><span>${esc(winLabel(ix).replace(/（.*）$/, ''))}</span></div>`;
  d.addEventListener('animationend', e => e.target === d && d.remove());
  if (!off) d.style.animationDuration = 1.5 * OPT.sp + 's';
  document.body.appendChild(d);
  VB.whistle(slotEl(ix, 'receive'));
  Snd.se('lost');
  return FXSKIP.wait(off ? 600 : 1100 * OPT.sp);
}
/* 決着の演出。renderGame の最後に呼ぶ */
const winFx = () => {
  if (fxHide()) return;
  Fx.ending(!!G.over, () => ({ name: G.p[G.over.winner].name, me: G.online ? G.over.winner === G.online.me : G.mode === 'cpu' ? G.over.winner === 0 : null }));
};

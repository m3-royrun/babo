/* バボカ!!BREAK 対戦シミュレーター — 14c-fx-cards.js
 * S・SPのイベントのうち、カードごとに作った専用の演出（ここに無いカードは、14b-fx.js の共通の VB.rare）
 *   SCENE[カード番号] = [種類, 絵]。種類は css/fx-card.css の .vc-種類。絵は、カードの絵の後ろ（bg）・前（fg）と、ボールやかけら（go）を返す
 *   人物は描かない（光・ボール・景色だけ。人物はカードの絵にまかせる）
 * 足す時：下の SCENE に1行と、CSS に .vc-種類 を足す。長さは LEN くらい（2回目からは短くする） */
const CARDFX = (() => {
  const { rnd, layer, add, bit, spray, pos, svg, shake } = Fx.kit;
  const { fly, arc, smash, drop, thud, lines } = VB.kit;
  const LEN = 2300,
    ALL = '#ffffff';
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  /* 点をつないだ線。f(u) … u：0→1 の場所 */
  const curve = (f, n = 40) => 'M' + Array.from({ length: n + 1 }, (_, i) => f(i / n)).map(q => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L');
  const path = (cls, f) => `<path class="${cls}" pathLength="1" d="${curve(f)}"/>`;
  /* ただよう光の粒（上へのぼる） */
  const float = (n, cols, k, o = {}) => add(Array.from({ length: n }, (_, i) => bit({ k, x: rnd(0, innerWidth), y: rnd(innerHeight * 0.45, innerHeight), vx: rnd(-16, 16), vy: rnd(-130, -40), g: -20, drag: 0.1, vr: 0, r: 0, flip: 0, s: rnd(5, 15), c: cols[i % cols.length], t: -rnd(0, 0.7), life: rnd(1, 1.7), ...o })));

  /* 黒い幕に、黄色い筆の文字（カード名）が1文字ずつ流れる → 見上げた体育館の天井とライト。金と銀の2つの光が、ボールの所でぴたりと合って速攻。カードも左右の半分が合わさる */
  const twin = ({ W, H, p, ms, name }) => {
    const L = [...name.replace(/[^\p{L}\p{N}ー]/gu, '')].slice(0, 8),
      top = { x: p.x, y: p.y },
      leap = s => u => ({ x: p.x + s * W * 0.62 * (1 - u) ** 1.5, y: H + 40 - (H + 40 - p.y) * (1 - (1 - u) ** 2) });
    return {
      bg: `<i class="gym"></i>${many(3, i => `<i class="lite" style="left:${12 + i * 34}%;top:${22 - i * 7}%"></i>`)}${svg(path('ta', leap(-1)) + path('tb', leap(1)) + path('ta core', leap(-1)) + path('tb core', leap(1)))}<i class="cloth"></i>${L.map((c, i) => `<b class="fude" style="--t:${((0.36 * i) / L.length).toFixed(3)};--d:${(0.36 / L.length + 0.02).toFixed(3)}">${esc(c)}</b>`).join('')}`,
      fg: `<i class="aim" style="${pos(p)}"></i><i class="cut"></i>`,
      go(e) {
        fly(e, arc({ x: W * 0.1, y: H * 0.9 }, top, H * 0.06), ms, 0.37, 0.53, { ghosts: 2 });
        fly(e, smash(top, { x: W * 0.96, y: H * 0.92 }), ms, 0.54, 0.61, { ghosts: 9 });
        spray(p, ['#ffe14d', '#dfe6f2', ALL], 80, 1.4, ms * 0.54);
        for (const t of [0.54, 0.6]) setTimeout(shake, ms * t);
      },
    };
  };
  /* 高く上がったトスへ、オレンジの光が一気にかけ上がって打ちぬく。青とオレンジの速さの線と、黒い羽 */
  const speed = ({ W, H, ms }) => {
    const top = { x: W * 0.7, y: H * 0.13 },
      from = { x: W * 0.06, y: H * 0.8 },
      run = u => ({ x: -40 + (top.x + 30) * (1 - (1 - u) ** 1.2), y: H * 0.96 - (H * 0.96 - top.y - 20) * u ** 3 });
    return {
      bg: `<i class="spd s1"></i><i class="spd s2"></i>${svg(path('toss', arc(from, top, H * 0.04)) + path('run', run) + path('run core', run))}`,
      fg: '<i class="spd s3"></i>',
      go(e) {
        fly(e, arc(from, top, H * 0.04), ms, 0, 0.26);
        fly(e, smash(top, { x: W * 0.04, y: H * 0.93 }), ms, 0.29, 0.38, { ghosts: 9, fire: true });
        e.insertAdjacentHTML('beforeend', thud({ x: W * 0.04, y: H * 0.93 }, 0.38));
        add(Array.from({ length: 42 }, (_, i) => bit({ k: 'feather', x: top.x, y: top.y, vx: rnd(-700, 260), vy: rnd(-160, 420), g: 90, drag: 1.4, s: rnd(9, 19), c: i % 4 ? '#0b0d14' : '#ff8a1f', t: (-ms * 0.29) / 1000, life: 1.7 })));
        setTimeout(shake, ms * 0.29);
        setTimeout(shake, ms * 0.38);
      },
    };
  };
  /* 夕焼けの川原で、2つの小さなあかりが、ゆっくりボールをパスし合う。ゆれも、強い光もなし */
  const dusk = ({ W, H, ms }) => {
    const a = { x: W * 0.17, y: H * 0.885 },
      b = { x: W * 0.83, y: H * 0.885 };
    return {
      bg: `<i class="sun" style="left:50%;top:${Math.round(H * 0.7)}px"></i><svg class="hill" viewBox="0 0 200 60" preserveAspectRatio="none"><path d="M0 16Q34 5 70 13T140 10T200 15V60H0Z" fill="#b5533a"/><path d="M0 26H200V42H0Z" fill="#ffc27a"/><path d="M14 30H70M96 33H168M40 37H120M140 28H190" stroke="#fff3cf" stroke-width="1"/><path d="M0 40Q50 34 100 39T200 38V60H0Z" fill="#5b2a2c"/></svg>`,
      fg: `<i class="lamp" style="${pos(a)}"></i><i class="lamp l2" style="${pos(b)}"></i>`,
      go(e) {
        for (let i = 0; i < 4; i++) fly(e, i % 2 ? arc(b, a, H * 0.075) : arc(a, b, H * 0.075), ms, 0.02 + i * 0.23, 0.25 + i * 0.23, { ghosts: 0, spin: i % 2 ? -260 : 260 });
        float(46, ['#ffe9b0', '#ffc46b', '#ff9a76', '#ffffff'], 'glow');
      },
    };
  };
  /* 夜の水面に、しずくが1つ落ちて、波紋が広がる。そのあと、仲間のあかりが1つずつ灯る */
  const calm = ({ W, H }) => {
    const y = H * 0.8;
    return {
      bg: `<i class="moon"></i><i class="water" style="top:${Math.round(y)}px"></i><i class="drip" style="--y:${Math.round(y)}px"></i>${many(4, i => `<i class="rip" style="${pos({ x: W / 2, y: y + 26 })};--t:${0.13 + i * 0.09}"></i>`)}`,
      fg: many(7, i => `<i class="mate" style="${pos({ x: W * (0.11 + i * 0.13), y })};--t:${0.4 + Math.abs(i - 3) * 0.055}"></i>`),
      go: () => {},
    };
  };
  /* 白黒の漫画のコマ → 白い線から2つの光が走り出した時に、色がつく */
  const line = ({ W, H, p, ms }) => {
    const go = s => u => ({ x: W / 2 + s * W * 0.3 * (1 - u), y: H * 0.95 - (H * 0.95 - p.y) * u });
    return {
      bg: `<i class="tone"></i>${lines(p, '#111111')}<i class="color" style="--x:${Math.round(p.x)}px;--y:${Math.round(p.y)}px"></i>${svg(
        `<path class="lane" d="${[-1.5, -0.75, 0, 0.75, 1.5].map(k => `M${W / 2 + k * W} ${H}L${p.x} ${p.y}`).join('')}"/><path class="white" d="M${-W * 0.1} ${H * 0.95}H${W * 1.1}"/>${path('ra', go(-1))}${path('rb', go(1))}${path('ra core', go(-1))}${path('rb core', go(1))}`,
      )}`,
      fg: `<b class="don">ドンッ!!</b>`,
      go() {
        spray(p, ['#ff7a1a', '#1f7bff', '#ffe23a', '#111111'], 90, 1.6, ms * 0.36);
        setTimeout(shake, ms * 0.36);
        setTimeout(shake, ms * 0.5);
      },
    };
  };
  /* 静かに、まっすぐ高く上がるトス → 目の前へ飛んでくる強いサーブで、画面が割れる */
  const serve = ({ W, H, p, ms }) => {
    const N = 16;
    return {
      bg: `<i class="beam"></i>${svg(
        many(N, i => {
          const a = (i / N) * Math.PI * 2,
            q = (k, r) => `${(p.x + Math.cos(a + k) * r).toFixed(0)} ${(p.y + Math.sin(a + k) * r).toFixed(0)}`,
            r = Math.max(W, H);
          return `<path class="shard" style="transform-origin:${p.x}px ${p.y}px;--x:${(Math.cos(a) * W * 0.5).toFixed(0)}px;--y:${(Math.sin(a) * W * 0.5).toFixed(0)}px;--r:${rnd(-24, 24).toFixed(0)}deg" d="M${q(0.02, rnd(20, 60))}L${q(-0.18, r * rnd(0.3, 0.6))}L${q(0.05, r * rnd(0.6, 0.9))}L${q(0.19, r * rnd(0.25, 0.5))}Z"/>`;
        }),
      )}`,
      fg: `<i class="hit" style="${pos(p)}"></i><i class="ring" style="${pos(p)};--t:.4"></i><i class="ring" style="${pos(p)};--t:.46"></i>`,
      go(e) {
        const up = u => ({ x: W / 2, y: H * 0.7 - H * 0.6 * (1 - (1 - u) ** 2.4), s: 1.1 });
        fly(e, up, ms, 0.02, 0.32, { ghosts: 1, spin: 220 });
        fly(e, u => ({ x: W / 2, y: H * 0.1 + (p.y - H * 0.1) * u, s: 1.1 + 15 * u ** 2.6 }), ms, 0.32, 0.41, { ghosts: 3, spin: 420 });
        spray(p, ['#ffffff', '#9ff3ea', '#2fc4b8'], 70, 1.7, ms * 0.4);
        for (const t of [0.4, 0.5]) setTimeout(shake, ms * t);
      },
    };
  };
  /* ネットぎわから、ありえないほど内側へ切れこむ、燃えるスパイク */
  const inner = ({ W, H, ms }) => {
    const y = H * 0.3,
      a = { x: W * 0.1, y: y - H * 0.13 },
      b = { x: W * 0.86, y: y + H * 0.14 },
/* ゆらめく炎の形。h … 炎の根もとの高さ */
      F = (h, o) => `M0 100V${h}` + many(7, i => { const x = i * 29, k = 26 + ((i * 17 + o) % 22); return `C${x + 3} ${h - k * 0.5} ${x + 15} ${h - k * 0.45} ${x + 10} ${h - k}C${x + 24} ${h - k * 0.7} ${x + 25} ${h - k * 0.2} ${x + 29} ${h}`; }) + 'V100Z';
    return {
      bg: `${svg(
        `<path class="court" d="M${-W * 0.12} ${H * 0.86}L${W * 0.06} ${y}H${W * 0.94}L${W * 1.12} ${H * 0.86}ZM${W * 0.01} ${y + H * 0.17}H${W * 0.99}"/><g class="nett"><path d="M0 ${y - H * 0.085}H${W}V${y}H0Z" fill="#0006"/><path d="M0 ${y - H * 0.085}H${W}" stroke="#fff" stroke-width="8"/><path d="${many(24, i => `M${(i * W) / 23} ${y - H * 0.085}V${y}`)}M0 ${y - H * 0.057}H${W}M0 ${y - H * 0.028}H${W}M0 ${y}H${W}" stroke="#fff9" stroke-width="1.5"/></g><path class="cross" pathLength="1" d="M${a.x} ${a.y}L${b.x} ${b.y}"/><path class="cross core" pathLength="1" d="M${a.x} ${a.y}L${b.x} ${b.y}"/>`,
      )}${thud(b, 0.27)}${thud(b, 0.31)}<svg class="flame f1" viewBox="0 0 200 100" preserveAspectRatio="none"><path d="${F(62, 5)}"/></svg>`,
      fg: `<svg class="flame f2" viewBox="0 0 200 100" preserveAspectRatio="none"><path d="${F(76, 18)}"/></svg><svg class="flame f3" viewBox="0 0 200 100" preserveAspectRatio="none"><path d="${F(88, 30)}"/></svg>`,
      go(e) {
        fly(e, u => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, s: 1.8 - 0.5 * u }), ms, 0.17, 0.27, { ghosts: 9, fire: true });
        fly(e, drop(b, 1, 200), ms, 0.27, 0.5, { ghosts: 0, fire: true });
        spray(b, ['#ffd23a', '#ff6a1f', '#ff2a1a'], 70, 1.3, ms * 0.27);
        float(70, ['#ffd23a', '#ff7a1f', '#ff3b1f'], 'glow', { s: 6, vy: -260, life: 1.6 });
        for (const t of [0.27, 0.42]) setTimeout(shake, ms * t);
      },
    };
  };
  /* 赤い糸。床に落ちそうなボールを、何度でも拾ってつなぐ。つないだ所に、あかりが残る */
  const thread = ({ W, H, ms }) => {
    const P = [[0.1, 0.9], [0.34, 0.16], [0.9, 0.86], [0.7, 0.12], [0.08, 0.5], [0.92, 0.34], [0.5, 0.86]].map(([x, y]) => ({ x: x * W, y: y * H })),
      seg = 0.5 / (P.length - 1);
    return {
      bg: `<i class="beat"></i>${svg(P.slice(1).map((q, i) => ['', ' core'].map(c => `<path class="ito${c}" pathLength="1" style="--t:${(0.03 + i * seg).toFixed(3)};--d:${seg.toFixed(3)}" d="M${P[i].x} ${P[i].y}L${q.x} ${q.y}"/>`).join('')).join(''))}${P.map((q, i) => `<i class="knot" style="${pos(q)};--t:${(0.03 + i * seg).toFixed(3)}"></i>`).join('')}`,
      fg: '',
      go(e) {
        for (let i = 1; i < P.length; i++) fly(e, arc(P[i - 1], P[i], 0), ms, 0.03 + (i - 1) * seg, 0.03 + i * seg, { ghosts: 2, spin: 400 });
        float(36, ['#ff5a5a', '#ffb3a0', ALL], 'glow', { s: 6 });
      },
    };
  };
  /* 空色と白。カード名の1文字ずつが、かべのように上から落ちて、床がゆれる */
  const wall = ({ W, H, ms, name }) => {
    const L = [...name.replace(/\s/g, '')].slice(0, 4),
      at = i => 0.04 + i * 0.115;
    return {
      bg: `${L.map((c, i) => `<div class="slab" style="left:${(i * 100) / L.length}%;width:${100 / L.length}%;--t:${at(i).toFixed(3)}"><b>${esc(c)}</b></div>`).join('')}`,
      fg: '',
      go() {
        L.forEach((_, i) => {
          const q = { x: ((i + 0.5) * W) / L.length, y: H * 0.94 };
          spray(q, [ALL, '#bfe6ff', '#3aa0e8'], 40, 1.1, ms * (at(i) + 0.05));
          setTimeout(shake, ms * (at(i) + 0.05));
        });
        setTimeout(shake, ms * 0.44);
      },
    };
  };
  /* 会場いっぱいの声（音の波） → こぶしをにぎったように、ぴたりと止む → 静けさの中で、サーブ */
  const hush = ({ W, H, p, ms }) => {
    const N = 26;
    return {
      bg: `${many(N, i => `<i class="wav" style="left:${((i + 0.5) * 100) / N}%;--h:${rnd(0.35, 1).toFixed(2)};--s:${rnd(0.12, 0.26).toFixed(2)}s"></i>`)}<i class="mute"></i><i class="flat"></i>`,
      fg: `<i class="hit" style="${pos(p)}"></i><i class="ring" style="${pos(p)};--t:.5"></i><i class="ring" style="${pos(p)};--t:.56"></i>`,
      go(e) {
        fly(e, u => ({ x: W / 2, y: H * 0.72 - H * 0.52 * (1 - (1 - u) ** 2), s: 1 }), ms, 0.3, 0.46, { ghosts: 0, spin: 120 });
        fly(e, u => ({ x: W / 2 + W * 0.02 * u, y: H * 0.2 + (p.y - H * 0.2) * u, s: 1 + 13 * u ** 2.4 }), ms, 0.46, 0.52, { ghosts: 4, spin: 300 });
        spray(p, ['#ffd23a', '#c79bff', ALL], 80, 1.6, ms * 0.51);
        for (const t of [0.51, 0.6]) setTimeout(shake, ms * t);
      },
    };
  };
  /* コートの外から、画面をまたぐ大きな弧のトス → 的のまん中に、ぴったり */
  const bull = ({ W, H, p, ms }) => {
    const from = { x: -30, y: H * 0.93 },
      far = { x: W * 0.2, y: -H * 0.55 },
      mix = (k, u) => (1 - u) ** 2 * from[k] + 2 * u * (1 - u) * far[k] + u * u * p[k],
      path1 = u => ({ x: mix('x', u), y: mix('y', u), s: 0.8 + 0.8 * Math.sin(u * Math.PI) });
    return {
      bg: `<i class="floor"></i>${many(4, i => `<i class="mato mt${i}" style="${pos(p)}"></i>`)}${svg(path('arc', path1))}`,
      fg: `<i class="lock" style="${pos(p)}"></i><i class="ring" style="${pos(p)};--t:.38"></i>`,
      go(e) {
        fly(e, path1, ms, 0.02, 0.36, { ghosts: 5, spin: 700 });
        fly(e, smash(p, { x: W * 0.06, y: H * 0.94 }), ms, 0.4, 0.48, { ghosts: 8 });
        spray(p, ['#ffffff', '#2fc4b8', '#ffe23a'], 80, 1.5, ms * 0.38);
        for (const t of [0.38, 0.48]) setTimeout(shake, ms * t);
      },
    };
  };
  /* 緑と黒。位置・時機・角度を1つずつ合わせて、かべのすき間を、するりと抜く */
  const aim3 = ({ W, H, p, ms }) => {
    const R = Math.min(W, H) * 0.42,
      gap = u => ({ x: W * 0.94 - W * 0.9 * u + W * 0.14 * Math.sin(u * Math.PI), y: H * 0.1 + H * 0.82 * u, s: 1.5 - 0.5 * u }),
      deg = d => `${(p.x + Math.cos((d * Math.PI) / 180) * R).toFixed(0)} ${(p.y + Math.sin((d * Math.PI) / 180) * R).toFixed(0)}`;
    return {
      bg: `<i class="grid"></i><i class="eye" style="${pos(p)}"></i>${svg(
        `<g class="k1"><path d="M${p.x} 0V${H}M0 ${p.y}H${W}"/></g><circle class="k2" pathLength="1" cx="${p.x}" cy="${p.y}" r="${R}" fill="none"/><path class="k3" fill="#b7ff3a44" d="M${p.x} ${p.y}L${deg(-62)}A${R} ${R} 0 0 1 ${deg(-22)}Z"/><g class="kabe"><rect x="0" y="${H * 0.64}" width="${W * 0.3}" height="${H}" /><rect x="${W * 0.46}" y="${H * 0.64}" width="${W}" height="${H}"/></g>${path('slip', gap)}${path('slip core', gap)}`,
      )}`,
      fg: '',
      go(e) {
        fly(e, gap, ms, 0.4, 0.5, { ghosts: 8, spin: 300 });
        spray({ x: W * 0.04, y: H * 0.92 }, ['#b7ff3a', '#4a9c1e', ALL], 60, 1.2, ms * 0.5);
        setTimeout(shake, ms * 0.5);
      },
    };
  };
  /* 番号 → [種類, 絵, 長さ（ふつうは LEN）] */
  const SCENE = {
    'HV-P02-087': ['twin', twin, 2800],
    'HV-P01-078': ['speed', speed],
    'HV-P03-090': ['dusk', dusk],
    'HV-P02-089': ['calm', calm],
    'HV-P04-082': ['line', line],
    'HV-P04-087': ['serve', serve],
    'HV-P02-082': ['inner', inner],
    'HV-P01-082': ['thread', thread],
    'HV-P03-085': ['wall', wall],
    'HV-P03-091': ['hush', hush, 2500],
    'HV-P04-088': ['bull', bull],
    'HV-P04-099': ['aim3', aim3],
  };
  const of = c => (Object.hasOwn(SCENE, c.no) ? SCENE[c.no] : null);
  /* 専用の演出を出す。r … S か SP（SPは虹色のふち）／short … この試合で2回目から */
  const play = (c, r, img, flip, short) =>
    Fx.act([], (of(c)[2] || LEN) * (short ? 0.62 : 1), ms => {
      const [k, draw] = of(c),
        W = innerWidth,
        H = innerHeight,
        p = { x: W / 2, y: H * 0.43 },
        s = draw({ W, H, p, ms, name: c.name }),
        f = flip ? ' flip' : '',
        face = `<div class="${img ? '' : 'no'}">${img ? '' : esc(c.name)}</div>`,
        e = layer(`vc vc-${k}${r === 'SP' ? ' sp' : ''}`, ms, `<i class="vcbg"></i>${s.bg}<div class="vcard${f}" style="${pos(p)}">${k === 'twin' ? face + face : face}</div>${s.fg}<div class="vcname${f}"><em>${r}</em><b>${esc(c.name)}</b></div>`);
      if (img) for (const d of e.querySelectorAll('.vcard > div')) d.style.backgroundImage = `url('${img}')`;
      s.go(e);
    });
  /* 筆の書体は「どんぴしゃり」の幕だけで使う。対戦の始めに、使う文字の分だけ取っておく（取れなくても、ふつうの書体で出る） */
  const ready = () => document.fonts?.load("60px 'Yuji Boku'", 'どんぴしゃり').catch(() => {});
  return { of, play, ready };
})();

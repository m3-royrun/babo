/* びえるーむ — scene.js：背景（img/bg-場所-時間.webp）と、音楽・環境音・効果音（全部その場で鳴らす。曲はオリジナル）
 * 曲の書き方：k … 主音（MIDI） ／ s … 音階（M 長調・m 短調） ／ b … 1分の拍数 ／ c … 1小節ごとの和音（度数。大文字は長・小文字は短・7 は七の和音）
 *   m … 旋律（1小節8つ。1〜7 は度数、' は1オクターブ上、, は下、- はのばす、. は休み） ／ i … 使う楽器 */
const BScene = (() => {
  const url = n => `img/${n}.${IMGV[n]}.webp`; // IMGV … 絵の中身の印（build.mjs が入れる）。絵を差しかえると、アドレスも変わる
  const bg = (pl, t = 'day') => `<i style="background-image:url(${url(`bg-${pl}-${t}`)})"></i>`;
  const mg = v => (v <= .5 ? v * 2.2 : 1.1 + (v - .5) * .8); // 曲の大きさ（環境音に負けず、最大でも割れないように）
  let ac = null, out = null, mus = null, wet = null, amb = null, timer = 0, next = 0, step = 0, mood = '', vol = .5, seV = .8, on = false, nz = null, live = null;
  const hz = m => 440 * 2 ** ((m - 69) / 12), SC = { M: [0, 2, 4, 5, 7, 9, 11], m: [0, 2, 3, 5, 7, 8, 10] };
  const SONG = {
    dark: { k: 57, s: 'm', b: 66, i: 'low piano pad', c: 'i VI iv V i VI VII i', m: `1...5-4-|3---....|4...1'-7-|5---#7...|1...5-6-|5-3-1...|2...4-3-|1-------` },
    tense: { k: 55, s: 'm', b: 112, i: 'pulse pad bell tick', c: 'i i VI VI iv iv V V', m: `1..1..3.|2..1..5,.|6,..6,..1.|3..2..1.|4..4..6.|5..4..1.|5..#7,..2.|5-------` },
    waltz: { k: 62, s: 'm', b: 138, t: 3, i: 'waltz strings bell', c: 'i V i iv i V VI V i V i iv VII III V i', m: `5-1'-2'-|3'--2'1'-|1'-5---|6--543|5-3-1-|2--34-|3-----|2-----|5-1'-2'-|3'--4'5'-|5'-1'---|6'--5'4'-|4'-2'-7-|3'-1'-5-|7-5-#7-|1'-----` },
    sad: { k: 60, s: 'm', b: 62, i: 'piano strings', c: 'i VII VI v iv III iv V', m: `5---3-4-|5-4-2---|3---1-2-|3-2-5,---|4---3-1-|3---5---|4-3-2-1-|2-------` },
    warm: { k: 65, s: 'M', b: 84, i: 'piano bass pad', c: 'I iii IV V I vi ii V', m: `3-5-1'-7-|5---3-2-|4-6-1'-6-|5-------|3-5-1'-2'-|1'---6-5-|4-3-2-4-|2-------` },
    sweet: { k: 67, s: 'M', b: 96, i: 'piano bass bell', c: 'I V vi IV I V IV V', m: `5.3.5.1'.|7-5-2---|1'.7.6.5.|6-------|5.3.5.3'.|2'-7-5---|6.5.4.3.|2-------` },
    bright: { k: 62, s: 'M', b: 122, i: 'piano bass drum bell', c: 'I IV V I vi IV ii V', m: `1.3.5.5.|6.5.4---|5.7.2'.7.|1'-5-3---|6.6.5.3.|4.6.1'---|2.4.6.5.|5-------` },
    love: { k: 63, s: 'M', b: 74, i: 'piano strings bass pad', c: 'IV V iii vi ii V I I', m: `1'-7-1'-5-|2'---7---|3'-2'-1'-7-|1'---6---|4-6-1'-2'-|7-1'-2'-5'-|3'-------|........` },
    ritsu: { k: 65, s: 'M', b: 78, i: 'piano strings bass', c: 'I V vi iii IV I ii V', m: `5-3-4-5-|2---5,---|1-2-3-1'-|7---5---|6-5-4-3-|3-2-1---|2-3-4-6-|5-------` },
    allen: { k: 61, s: 'm', b: 100, i: 'pulse bass bell drum', c: 'i VII VI V i VII VI V', m: `1'.7.5.3.|4-5-2---|3.4.5.1'.|7-------|1'.2'.3'.1'.|2'-7-4---|6.5.4.3.|#7,-------` },
    rei: { k: 57, s: 'm', b: 70, i: 'low piano strings', c: 'i v VI III iv i ii V', m: `1-----2-|3---2---|1---5,-6,-|5,-------|4-----3-|1---3---|2-4-3-2-|5-------` },
  };
  /* ライブの曲：本番で歌う曲。旋律がそのまま、たたく所になる */
  /* w … 歌詞（オリジナル。2小節に1行） */
  const LIVE = {
    r: { n: 'まけるな', w: ['泣き虫の朝は　卵をひとつ割って', 'へたくそな文字で　きみの名を書く', 'うまく笑えない日も　歌ならここにある', 'ひとりぶんの声が　ふたりぶんになる', 'まけるな　まけるな　涙のままでいい', 'ぬれた空に　いちばん星がつく', 'まけるな　いっしょに　手のひらに書いて', 'ほら　きみのほうが　先に泣いてる'], k: 65, s: 'M', b: 104, i: 'piano strings bass drum', c: 'I V vi iii IV I IV V I V vi iii IV V I I', m: `3-3-4-5-|5-2---..|1-2-3-5-|5-3---..|4-4-5-6-|5-3-1-3-|2-3-4-6-|5---..56|1'-7-1'-2'-|7-5---56|1'-7-6-5-|3'-2'---1'2'|3'-2'-1'-6-|7-1'-2'-7-|1'-------|1'---....` },
    a: { n: '夢の中から', w: ['王冠は紙でできてる　雨の日は留守番', '鏡のぼくが　さきに笑った', '夢の中から　会いに来たよって', '嘘つきの声で　何度も言った', 'ほんとの名前を　呼んでくれたら', '魔法はとけて　それでも朝が来る', '夢の外まで　会いに行くよ', '寝ぐせのままの　ぼくで'], k: 62, s: 'm', b: 124, i: 'pulse bass drum bell', c: 'i VI VII v i VI VII V i VI III VII iv i VII i', m: `1.1.3.4.|5-4-3-1-|2.2.4.5.|7-5---..|1'.7.5.4.|3-4-6---|2.4.5.7.|#7---..5.|1'.1'.7.1'.|3'-1'---5.|7.7.5.7.|2'-7---..|1'.7.6.5.|3-5-1'---|2'.1'.7.2'.|1'-------` },
    k: { n: '行くな', w: ['玄関の靴を　ずっと見ていた', '三文字だけが　のどで凍る', '冷めたコーヒー　飲みほすまでに', '帰らぬ足音　かぞえていた', '行くなと言えた　あの夜から', '氷はしずかに　水になる', '行くな　ここにいろ　それだけのことを', '言うのに俺は　十八年かかった'], k: 57, s: 'm', b: 92, i: 'low piano strings bass drum', c: 'i VI III VII i VI iv V VI VII i III iv i V i', m: `1---2-3-|3-1-----|5---4-3-|2-------|1-2-3-5-|6-5-3---|4-3-2-1-|#7,---2---|3-4-5-1'-|7-5-----|1'-7-5-3-|5---3---|4-5-6-1'-|7-5-3---|2-3-2-#7,-|1-------` },
    x: { n: '三本のリボン', w: ['ほどけたままで　三つゆれてた', '似てない色を　わらいあった', '嘘と涙と　言えない言葉', 'よりあわせたら　強くなるって', 'むすんで　ほどけて　またむすんで', 'ひとりも欠けない　朝へ行こう', 'きみの手拍子が　合図になる', '四本目のリボンは　きみ'], k: 64, s: 'M', b: 132, i: 'piano strings bass drum bell pulse', c: 'IV V iii vi IV V I I IV V iii vi ii V I I', m: `1'.7.1'.5.|6-5-2---|3.5.7.2'.|1'-6---..|1'.1'.2'.3'.|2'-7-5-7-|1'-----5.|1'---..56|4'.3'.2'.1'.|2'-7---5.|3'.2'.1'.7.|1'-6-3---|4.6.1'.2'.|3'-2'-7-2'-|1'---3'---|1'-------` },
  };
  const DG = { i: 0, ii: 1, iii: 2, iv: 3, v: 4, vi: 5, vii: 6 };
  function chord(o, sy) {
    const d = DG[sy.toLowerCase()], sc = SC[o.s], up = sy === sy.toUpperCase(), r = o.k - 12 + sc[d], th = up ? 4 : 3, L = [r, r + th, r + 7];
    return { b: r - (r > 60 ? 24 : r > 48 ? 12 : 0), L: L.map(n => (n > o.k + 7 ? n - 12 : n)) };
  }
  /* 旋律の文字を、[何番目の刻み, 音の高さ, 長さ] にほどく */
  function parse(o) {
    if (o.N) return o; const per = o.t === 3 ? 6 : 8, B = o.m.split('|'), N = []; o.C = o.c.split(' ').map(x => chord(o, x));
    B.forEach((bar, bi) => {
      const T = bar.match(/#?[1-7]['’,]*|[-.]/g) || [];
      T.forEach((t, i) => {
        const at = bi * per + i;
        if (t === '-') { const l = N.at(-1);
        if (l) l[2]++; } else if (t !== '.') {
          const sh = t[0] === '#', d = +t.replace('#', '')[0] - 1;
          let n = o.k + SC[o.s][d] + (sh ? 1 : 0);
          for (const ch of t) if (ch === "'") n += 12; else if (ch === ',') n -= 12;
          N.push([at, n, 1]);
        }
      });
    });
    o.per = per; o.bars = B.length; o.N = N; o.st = 60 / o.b / 2; o.at = new Map(N.map(n => [n[0], n])); return o;
  }
  function init() {
    if (ac) return true; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ac = new AC();
    out = ac.createDynamicsCompressor();
    out.threshold.value = -14;
    out.ratio.value = 4;
    out.connect(ac.destination);
    mus = ac.createGain();
    mus.gain.value = mg(vol);
    mus.connect(out);
    amb = ac.createGain();
    amb.gain.value = 0;
    amb.connect(out);
    const n = ac.sampleRate * 2.6 | 0, ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2;
    }
    const rv = ac.createConvolver(); rv.buffer = ir; wet = ac.createGain(); wet.gain.value = .3; wet.connect(rv); rv.connect(mus);
    nz = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const d = nz.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  /* 1つの音。a … 立ち上がり、r … 余韻のびる分、f … 高い音をけずる所 */
  function tone(t, m, d, v, { type = 'triangle', a = .012, f = 0, dt = 0, to = mus, w = 1, hold = 0 } = {}) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.value = hz(m);
    if (dt) o.detune.value = dt;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    if (hold) g.gain.setValueAtTime(v, t + Math.max(a, d * hold));
    g.gain.exponentialRampToValueAtTime(.0004, t + d);
    let e = o;
    if (f) {
      const q = ac.createBiquadFilter();
      q.type = 'lowpass';
      q.frequency.value = f;
      o.connect(q);
      e = q;
    }
    e.connect(g);
    g.connect(to);
    if (w) { const s = ac.createGain();
    s.gain.value = w;
    g.connect(s);
    s.connect(wet); }
    o.start(t);
    o.stop(t + d + .05);
  }
  function hiss(t, d, v, f, q = 1, type = 'bandpass', to = mus) {
    const s = ac.createBufferSource(), g = ac.createGain(), b = ac.createBiquadFilter();
    s.buffer = nz;
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(.0004, t + d);
    s.connect(b);
    b.connect(g);
    g.connect(to);
    s.start(t, Math.random() * 2);
    s.stop(t + d + .02);
  }
  const piano = (t, m, d, v) => {
    tone(t, m, d * 1.3 + .5, v, { f: 2600 });
    tone(t, m + 12, d * .5 + .2, v * .22, { type: 'sine' });
    tone(t, m, .05, v * .3, { type: 'square', f: 3000, w: .2 });
  };
  const I = {
    low: (t, o, c, k, L) => { if (!k) {
      tone(t, c.b - 12, L, .17, { type: 'sine', a: .1, hold: .7 });
      tone(t, c.b - 5, L, .02, { type: 'sawtooth', a: .5, f: 400, hold: .6 });
    } },
    pad: (t, o, c, k, L) => { if (!k) for (const m of c.L) for (const dt of [-7, 7]) tone(t, m, L * 1.1, .013, { type: 'sawtooth', a: .5, f: 900, dt, hold: .7 }); },
    strings: (t, o, c, k, L) => { if (!k) for (const m of c.L) for (const dt of [-6, 5]) tone(t, m + 12, L * 1.08, .011, { type: 'sawtooth', a: .35, f: 1900, dt, hold: .75 }); },
    piano: (t, o, c, k) => {
      const n = [0, 2, 1, 2, 0, 2, 1, 2][k % 8];
      tone(t, c.L[n] + (k % 4 === 2 ? 12 : 0), o.st * 3.4, .042, { f: 2000 });
      if (!k) tone(t, c.b, o.st * 6, .1, { type: 'sine' });
    },
    bass: (t, o, c, k) => { if (k === 0 || k === 3 || k === 6) tone(t, c.b + (k === 6 ? 7 : 0), o.st * 2.4, .13, { type: 'triangle', f: 500, w: .1 }); },
    pulse: (t, o, c, k) => { tone(t, c.b + (k % 4 === 3 ? 12 : 0), o.st * .85, .055, { type: 'sawtooth', f: 700 + 300 * (k % 4), w: .2 }); },
    bell: (t, o, c, k) => { if (k === 2 || k === 5) tone(t, c.L[(k + step / 8 | 0) % 3] + 24, 1.1, .014, { type: 'sine' }); },
    tick: (t, o, c, k) => { if (k % 2 === 0) hiss(t, .03, .03, 6500); if (!k) tone(t, 26, .3, .3, { type: 'sine', w: .2 }); },
    drum: (t, o, c, k) => {
      if (k === 0 || k === 5) {
        tone(t, 34, .16, .42, { type: 'sine', a: .002, w: 0 });
        tone(t, 46, .05, .2, { type: 'sine', a: .001, w: 0 });
      }
      if (k === 2 || k === 6) { hiss(t, .15, .13, 1900, .7); tone(t, 52, .07, .08, { w: 0 }); }
      hiss(t, k % 2 ? .03 : .05, k % 2 ? .025 : .045, 8200, .8, 'highpass');
    },
    waltz: (t, o, c, k) => {
      if (!k) tone(t, c.b, o.st * 3, .14, { type: 'triangle', f: 600 });
      if (k === 2 || k === 4) for (const m of c.L) tone(t, m, o.st * 1.4, .026, { f: 1500 });
    },
  };
  function playStep(o, i, t, lead) {
    const bar = (i / o.per | 0) % o.bars, k = i % o.per, c = o.C[bar % o.C.length], L = o.st * o.per;
    for (const n of o.i.split(' ')) I[n]?.(t, o, c, k, L);
    const m = o.at.get(i % (o.per * o.bars));
    if (m && lead) {
      const d = m[2] * o.st;
      if (lead > 1) {
        piano(t, m[1] + 12, d, .1);
        tone(t, m[1], d * 1.05, .035, { type: 'sawtooth', f: 1800, a: .03, hold: .7 });
      } else piano(t, m[1] + (m[1] < 62 ? 12 : 0), d, .078);
    }
  }
  function tick() {
    if (!ac || !on) return;
    if (live) return;
    if (!mood || !SONG[mood]) return;
    const o = parse(SONG[mood]);
    if (next < ac.currentTime) next = ac.currentTime + .05;
    while (next < ac.currentTime + .5) {
      const loop = step / (o.per * o.bars) | 0;
      playStep(o, step, next, loop % 3 === 2 ? 0 : 1);
      next += o.st;
      step++;
    }
  }
  const music = {
    play(m) {
      if (m === mood) return;
      mood = m;
      step = 0;
      if (ac && on) {
        mus.gain.cancelScheduledValues(ac.currentTime);
        mus.gain.setTargetAtTime(0, ac.currentTime, .12);
        mus.gain.setTargetAtTime(mg(vol), ac.currentTime + .55, .2);
        next = ac.currentTime + .6;
      }
    },
    set(v) {
      vol = v;
      if (v > 0 && !on && init()) {
        on = true;
        ac.resume();
        clearInterval(timer);
        timer = setInterval(tick, 180);
        air.play(air.now, 1);
      } else if (!v && seV <= 0) on = false;
      if (mus) mus.gain.setTargetAtTime(mg(v), ac.currentTime, .1);
      if (!v) music.off = true;
    },
    se(v) { seV = v; if (amb) amb.gain.setTargetAtTime(air.now ? v * .5 : 0, ac.currentTime, .2); },
    wake() { if (vol > 0 || seV > 0) { if (!on) { if (init()) {
      on = true;
      ac.resume();
      clearInterval(timer);
      timer = setInterval(tick, 180);
      mus.gain.value = mg(vol);
      air.play(air.now, 1);
    } } else ac?.resume(); } }, get on() { return on; },
  };
  /* 環境音：雨・歓声・火・海・街 */
  const AIR = { rain: [[1400, .5, .16, .0], [5200, .4, .05, .0]], crowd: [[700, .6, .16, .35], [1500, .7, .08, .5]], fire: [[260, .5, .3, .4], [3800, .6, .05, .9]], sea: [[420, .4, .3, .12], [1800, .5, .07, .12]], town: [[180, .5, .16, .1]] };
  const air = {
    now: '', L: [], play(n, force) {
      if (n === this.now && !force) return;
      this.now = n;
      if (!ac || !on) return;
      const t = ac.currentTime;
      for (const [s, g, l] of this.L) {
        g.gain.setTargetAtTime(0, t, .4);
        try { s.stop(t + 2.5); l?.stop(t + 2.5); } catch (e) {}
      }
      this.L = [];
      amb.gain.setTargetAtTime(n ? seV * .5 : 0, t, .5);
      for (const [f, q, v, lf] of AIR[n] || []) {
        const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
        s.buffer = nz;
        s.loop = true;
        b.type = 'bandpass';
        b.frequency.value = f;
        b.Q.value = q;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + 1.2);
        s.connect(b);
        b.connect(g);
        g.connect(amb);
        s.start(t, Math.random() * 2);
        let l = null;
        if (lf) {
          l = ac.createOscillator();
          const lg = ac.createGain();
          l.frequency.value = lf;
          lg.gain.value = v * .6;
          l.connect(lg);
          lg.connect(g.gain);
          l.start(t);
        }
        this.L.push([s, g, l]);
      }
    },
  };
  /* ライブ：曲を鳴らして、時計を返す。t() … 曲のはじまりからの秒（音が出せない時は、ふつうの時計） */
  function startLive(id) {
    const o = parse(LIVE[id]), lead = 2.4, end = o.per * o.bars * o.st; let i = 0, t0, use = on && ac && ac.state === 'running';
    if (use) { live = id;
    t0 = ac.currentTime + lead; } else t0 = performance.now() / 1000 + lead;
    const now = () => (use ? ac.currentTime - (ac.outputLatency || ac.baseLatency || 0) : performance.now() / 1000) - t0;
    const pump = () => {
      if (!use) return;
      while (i < o.per * o.bars && t0 + i * o.st < ac.currentTime + .4) { const t = t0 + i * o.st;
      if (t > ac.currentTime) playStep(o, i, t, 2);
      i++; }
    };
    if (use) for (let k = 4; k > 0; k--) tone(t0 - k * o.st * 2, 84, .06, .09 * seV + .01, { type: 'square', f: 3000, w: .2 });
    const tm = setInterval(pump, 100);
    pump();
    return { o, end, now, stop() { clearInterval(tm);
    live = null;
    if (ac) next = ac.currentTime + .8;
    step = 0; } };
  }
  document.addEventListener('visibilitychange', () => { if (!ac) return;
  if (document.hidden) ac.suspend(); else if (on) ac.resume(); });
  const K = (d, m, l, v, o) => tone(ac.currentTime + d, m, l, v * seV * 1.2, { to: out, w: .25, ...o });
  const SFX = {
    tap: () => K(0, 84, .08, .05, { type: 'sine' }), pick: () => [76, 83].forEach((m, i) => K(i * .06, m, .35, .1)), up: () => [79, 83, 86, 91].forEach((m, i) => K(i * .07, m, .6, .08)), down: () => [58, 53].forEach((m, i) => K(i * .13, m, .5, .12)),
    beat: () => [0, .22, .9, 1.12].forEach((d, i) => K(d, i % 2 ? 33 : 36, .25, .5, { type: 'sine' })), msg: () => [88, 93].forEach((m, i) => K(i * .09, m, .3, .08, { type: 'sine' })), end: () => [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => K(i * .11, m, 2.2, .08)),
    clue: () => {
      [69, 76, 81, 88].forEach((m, i) => K(i * .09, m, .9, .07, { type: 'sine' }));
      hiss(ac.currentTime, .3, .04 * seV, 5200, .8, 'highpass', out);
    }, page: () => hiss(ac.currentTime, .16, .11 * seV, 2600, .6, 'bandpass', out),
    slam: () => {
      K(0, 31, .7, .7, { type: 'sine' });
      K(0, 43, .25, .25, { type: 'sawtooth', f: 900 });
      hiss(ac.currentTime, .5, .3 * seV, 900, .5, 'lowpass', out);
      [72, 79, 84].forEach((m, i) => K(.08 + i * .05, m, 1.1, .07));
    }, wrong: () => {
      K(0, 46, .4, .14, { type: 'sawtooth', f: 700 });
      K(.02, 45, .4, .14, { type: 'sawtooth', f: 700 });
    },
    hit: () => {
      K(0, 96, .07, .07, { type: 'sine' });
      hiss(ac.currentTime, .05, .1 * seV, 4200, 1, 'bandpass', out);
    }, good: () => K(0, 89, .06, .05, { type: 'sine' }), cheer: () => {
      hiss(ac.currentTime, 2.4, .22 * seV, 1100, .5, 'bandpass', out);
      hiss(ac.currentTime + .1, 2, .1 * seV, 2600, .6, 'bandpass', out);
    }, thunder: () => { hiss(ac.currentTime + .2, 2.6, .5 * seV, 140, .5, 'lowpass', out); },
  };
  const sfx = k => { if (on && ac && seV > 0) try { SFX[k]?.(); } catch (e) {} };
  return { bg, music, sfx, url, air, startLive, LIVE, get live() { return live; } };
})();

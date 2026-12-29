/* 嘘つきのリボン — scene.js：背景（img/bg-場所-時間.webp）と、音楽・環境音・効果音（環境音と効果音は、その場で鳴らす）
 * 曲は snd/ のファイル（全部オリジナル。人の歌や録音は使っていない）。ライブの曲だけ、たたく所を決めるために旋律をここにも書く
 * 旋律の書き方：k … 主音（MIDI） ／ s … 音階（M 長調・m 短調） ／ b … 1分の拍数
 *   m … 1小節8つ。1〜7 は度数、' は1オクターブ上、, は下、- はのばす、. は休み */
const BScene = (() => {
  const url = n => `img/${n}.${IMGV[n]}.webp`; // IMGV … 絵の中身の印（build.mjs が入れる）。絵を差しかえると、アドレスも変わる
  const bg = (pl, t = 'day') => `<i style="background-image:url(${url(`bg-${pl}-${t}`)})"></i>`;
  const mg = v => (v <= .5 ? v * 1.1 : .55 + (v - .5) * .9); // 曲の大きさ（環境音に負けず、最大でも割れないように）
  let ac = null, out = null, mus = null, wet = null, amb = null, timer = 0, mood = '', vol = .5, seV = .8, on = false, nz = null, live = null;
  const hz = m => 440 * 2 ** ((m - 69) / 12), SC = { M: [0, 2, 4, 5, 7, 9, 11], m: [0, 2, 3, 5, 7, 8, 10] };
  /* ライブの曲：本番で歌う曲。旋律がそのまま、たたく所になる */
  /* w … 歌詞（オリジナル。2小節に1行） */
  const LIVE = {
    r: { n: 'まけるな', w: ['泣き虫の朝は　卵をひとつ割って', 'へたくそな文字で　きみの名を書く', 'うまく笑えない日も　歌ならここにある', 'ひとりぶんの声が　ふたりぶんになる', 'まけるな　まけるな　涙のままでいい', 'ぬれた空に　いちばん星がつく', 'まけるな　いっしょに　手のひらに書いて', 'ほら　きみのほうが　先に泣いてる'], k: 65, s: 'M', b: 104, m: `3-3-4-5-|5-2---..|1-2-3-5-|5-3---..|4-4-5-6-|5-3-1-3-|2-3-4-6-|5---..56|1'-7-1'-2'-|7-5---56|1'-7-6-5-|3'-2'---1'2'|3'-2'-1'-6-|7-1'-2'-7-|1'-------|1'---....` },
    a: { n: '夢の中から', w: ['王冠は紙でできてる　雨の日は留守番', '鏡のぼくが　さきに笑った', '夢の中から　会いに来たよって', '嘘つきの声で　何度も言った', 'ほんとの名前を　呼んでくれたら', '魔法はとけて　それでも朝が来る', '夢の外まで　会いに行くよ', '寝ぐせのままの　ぼくで'], k: 62, s: 'm', b: 124, m: `1.1.3.4.|5-4-3-1-|2.2.4.5.|7-5---..|1'.7.5.4.|3-4-6---|2.4.5.7.|#7---..5.|1'.1'.7.1'.|3'-1'---5.|7.7.5.7.|2'-7---..|1'.7.6.5.|3-5-1'---|2'.1'.7.2'.|1'-------` },
    k: { n: '行くな', w: ['玄関の靴を　ずっと見ていた', '三文字だけが　のどで凍る', '冷めたコーヒー　飲みほすまでに', '帰らぬ足音　かぞえていた', '行くなと言えた　あの夜から', '氷はしずかに　水になる', '行くな　ここにいろ　それだけのことを', '言うのに俺は　十八年かかった'], k: 57, s: 'm', b: 92, m: `1---2-3-|3-1-----|5---4-3-|2-------|1-2-3-5-|6-5-3---|4-3-2-1-|#7,---2---|3-4-5-1'-|7-5-----|1'-7-5-3-|5---3---|4-5-6-1'-|7-5-3---|2-3-2-#7,-|1-------` },
    x: { n: '三本のリボン', w: ['ほどけたままで　三つゆれてた', '似てない色を　わらいあった', '嘘と涙と　言えない言葉', 'よりあわせたら　強くなるって', 'むすんで　ほどけて　またむすんで', 'ひとりも欠けない　朝へ行こう', 'きみの手拍子が　合図になる', '四本目のリボンは　きみ'], k: 64, s: 'M', b: 132, m: `1'.7.1'.5.|6-5-2---|3.5.7.2'.|1'-6---..|1'.1'.2'.3'.|2'-7-5-7-|1'-----5.|1'---..56|4'.3'.2'.1'.|2'-7---5.|3'.2'.1'.7.|1'-6-3---|4.6.1'.2'.|3'-2'-7-2'-|1'---3'---|1'-------` },
  };
  /* 旋律の文字を、[何番目の刻み, 音の高さ, 長さ] にほどく */
  function parse(o) {
    if (o.N) return o; const per = o.t === 3 ? 6 : 8, B = o.m.split('|'), N = [];
    B.forEach((bar, bi) => {
      const T = bar.match(/#?[1-7]['’,]*|[-.]/g) || [];
      T.forEach((t, i) => {
        const at = bi * per + i;
        if (t === '-') {
          const l = N.at(-1);
          if (l) l[2]++;
        } else if (t !== '.') {
          const sh = t[0] === '#', d = +t.replace('#', '')[0] - 1;
          let n = o.k + SC[o.s][d] + (sh ? 1 : 0);
          for (const ch of t) if (ch === "'") n += 12; else if (ch === ',') n -= 12;
          N.push([at, n, 1]);
        }
      });
    });
    o.per = per; o.bars = B.length; o.N = N; o.st = 60 / o.b / 2; return o;
  }
  function init() {
    if (ac) return true; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ac = new AC();
    out = ac.createDynamicsCompressor();
    out.threshold.value = -8;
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
    if (w) {
      const s = ac.createGain();
      s.gain.value = w;
      g.connect(s);
      s.connect(wet);
    }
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
  /* 音楽：snd/曲.mp3 を流す（src は同じ場所のファイルだけ）。2つの口を交代で使い、曲がかわる時と、くり返しの時は、前の曲の余韻に重ねてつなぐ
   * 曲のくり返しの長さ・ライブの前奏の長さは data.js の BSONG */
  const surl = n => `snd/${n}.${SNDV[n]}.mp3`;
  const P = []; let cur = -1;
  function player() {
    const el = new Audio(), g = ac.createGain();
    el.preload = 'auto';
    g.gain.value = 0;
    ac.createMediaElementSource(el).connect(g);
    g.connect(mus);
    return { el, g, n: '' };
  }
  const fade = (p, v, s) => { const g = p.g.gain, t = ac.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, s); };
  function song(n, { cut = .35, from = 0 } = {}) {
    const old = P[cur]; cur = (cur + 1) % P.length; const p = P[cur];
    if (old && old !== p) { fade(old, 0, cut); clearTimeout(old.tm); old.tm = setTimeout(() => old.el.pause(), cut * 6000); }
    clearTimeout(p.tm);
    if (p.n !== n) { p.n = n; p.el.src = surl(n); }
    p.el.currentTime = from;
    fade(p, 1, from ? .3 : .02);
    p.el.play().catch(() => {});
    return p;
  }
  /* 終わりが近づいたら、もう1つの口で、はじめから重ねる */
  function tick() {
    if (!on || live || !mood) return;
    const p = P[cur];
    if (!p || p.n !== mood) return void song(mood);
    if (p.el.paused && !document.hidden) p.el.play().catch(() => {});
    if (p.el.currentTime >= BSONG[mood] - .03) {
      const q = p; song(mood, { cut: 1.6 }); clearTimeout(q.tm); q.tm = setTimeout(() => q.el.pause(), 4000);
    }
  }
  function start() {
    if (on || !init()) return;
    on = true;
    ac.resume();
    P.push(player(), player());
    /* スマホは、さわった時に一度鳴らした口だけが、あとから自由に鳴らせる */
    for (const p of P) { p.n = mood || 'dark'; p.el.src = surl(p.n); p.el.play().then(() => { if (P[cur] !== p) p.el.pause(); }).catch(() => {}); }
    if (mood) song(mood);
    clearInterval(timer);
    timer = setInterval(tick, 60);
    air.play(air.now, 1);
  }
  const music = {
    play(m) { if (m === mood) return; mood = m; if (on && !live) song(m, { cut: .45 }); },
    set(v) {
      vol = v;
      if (v > 0) start();
      if (mus) mus.gain.setTargetAtTime(mg(v), ac.currentTime, .1);
    },
    se(v) { seV = v; if (amb) amb.gain.setTargetAtTime(air.now ? v * .5 : 0, ac.currentTime, .2); },
    wake() { if (vol > 0 || seV > 0) { if (on) ac.resume(); else start(); } },
    get on() { return on; },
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
  /* ライブ：曲を鳴らして、時計を返す。now() … 歌いだしからの秒（前奏の間はマイナス）。音が出せない時は、ふつうの時計
   * 曲の再生位置はとびとびにしか進まないので、ふつうの時計で進めて、ずれた分だけ少しずつ合わせる */
  function startLive(id) {
    const o = parse(LIVE[id]), lead = BSONG['live-' + id], clock = () => performance.now() / 1000; let t0 = clock() + lead, p = null;
    if (on) { live = id; p = song('live-' + id, { cut: .3 }); }
    const now = () => {
      const c = clock();
      if (p) {
        const at = p.el.currentTime - lead;
        if (p.el.paused || !p.el.currentTime) t0 = c - at; // まだ鳴りはじめていない
        else { const d = c - t0 - at; t0 += Math.abs(d) > .12 ? d : d * .04; }
      }
      return c - t0;
    };
    return { o, end: o.per * o.bars * o.st, now, stop() {
      live = null;
      if (p) fade(p, 0, .5);
      if (on && mood) setTimeout(() => { if (!live) song(mood, { cut: .8 }); }, 700);
    } };
  }
  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) { P.forEach(p => p.el.pause()); ac.suspend(); } else if (on) { ac.resume(); if (live) P[cur].el.play().catch(() => {});
  } });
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
  const sfx = k => { if (on && ac && seV > 0) try {
    SFX[k]?.(); } catch (e) {} };
    return { bg, music, sfx, url, air, startLive, LIVE, get live() { return live;
  } };
})();

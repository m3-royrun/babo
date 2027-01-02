/* 対戦のBGMと効果音の、共通のしくみ（バボカ・ホロビート・にじなな・オートリカ共用）— 16m-snd.js
 * 音のファイルは使わず、全部その場で計算して鳴らす（曲もオリジナル）。どんな音・曲かは、ゲームごとの snd.js（バボカは 14d-snd.js）が Snd.set で渡す
 *   Snd.set({ song, se })  … song = { bpm, beats 1小節の拍, bars 小節の数, draw(K, at) }／se = { 名前: (K, d, w) => … }
 *     曲が何曲かある時は songs: [曲, 曲…]。設定の「音」で選べる（0 … かわりばんこ＝対戦ごとに次の曲）
 *   Snd.se(名前, d)         … 効果音。d … 演出の中身（大きさなど）。w(秒) は、演出に合わせて待つ時間（「演出を表示しない」の時は 0）
 * 楽器の部品（K）：tone 音の高さがある音／noise ざらざらした音／kick・snare・hat・clap・pluck・bell など
 * BGMは、はじめに1回だけ裏で1周分を作り、あとはそれをくり返す（スマホで重くならないように）
 * ほかのアプリの音楽を止めない決まりは、アプリを開いた時に 00-config.js（build.mjs の AMBIENT）で伝えてある
 * 大きさ（0〜100）は、この端末の中だけに控える。iPhone などは、画面に1回さわるまで音を出せない決まりなので、さわった時に始める */
const Snd = (() => {
  const off = CFG.app === 'admin' || !(window.AudioContext || window.webkitAudioContext);
  const RATE = 32000,
    TAIL = 2.5; /* 曲の終わりの余韻（秒）。くり返しのつなぎ目で、頭に重ねる */
  const num = (k, d) => Math.max(0, Math.min(100, Math.round(+store.get('snd.' + k, d)) || 0));
  const vol = { bgm: num('bgm', 40), se: num('se', 70) };
  let songs = [],
    pickN = Math.max(0, Math.round(+store.get('snd.song', 0)) || 0), /* 0 … かわりばんこ／1〜 … その曲だけ */
    now = 0, /* いまの曲（songs の番号） */
    song = null,
    SE = {},
    cx = null,
    main = null,
    seOut = null,
    bgOut = null,
    noiseB = null,
    loop = null, /* 鳴っているBGM */
    made = [], /* 作ったBGM（曲ごとの Promise） */
    want = false;

  /* ---------- 楽器 ---------- */
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  const whiteOf = c => {
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate),
      d = b.getChannelData(0);
    let s = 20260101;
    for (let i = 0; i < d.length; i++) d[i] = ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
    return b;
  };
  /* c … 音を作る場所／out … 出口／t0 … はじまりの時刻。rec … 鳴らさずに [時刻, 部品, 中身] を書きとめる（BGMを1小節ずつ作るため） */
  function kit(c, out, nb, t0 = 0, rec) {
    const gain = (t, a, d, v, sus) => {
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a);
      if (sus) {
        /* のばす音：最後まで鳴らして、すっと切る */
        const e = Math.max(a + 0.02, d - Math.min(0.06, d * 0.2));
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * 0.72), t + e);
        g.gain.exponentialRampToValueAtTime(0.0001, t + e + 0.07);
      } else g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(d, a + 0.01));
      g.connect(out);
      return g;
    };
    /* f … 高さ（Hz）／to … おわりの高さ／d … 長さ／v … 大きさ／a … 立ち上がり／vib … ゆれ [速さ, 深さ]／sus … 最後までのばす */
    const tone = (t, f, d, v, type = 'sine', { to, a = 0.006, vib, det = 0, lp, sus } = {}) => {
      if (rec) return void rec.push([t, 'tone', [f, d, v, type, { to, a, vib, det, lp, sus }]]);
      t += t0;
      const o = c.createOscillator(),
        g = gain(t, a, d, v, sus);
      o.type = type;
      o.detune.value = det;
      o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
      if (vib) {
        const l = c.createOscillator(),
          lg = c.createGain();
        l.frequency.value = vib[0];
        lg.gain.value = vib[1];
        l.connect(lg).connect(o.frequency);
        l.start(t);
        l.stop(t + d + 0.1);
      }
      if (lp) {
        const q = c.createBiquadFilter();
        q.type = 'lowpass';
        q.frequency.value = lp;
        o.connect(q).connect(g);
      } else o.connect(g);
      o.start(t);
      o.stop(t + d + 0.1);
    };
    const noise = (t, d, v, f, type = 'bandpass', { to, q = 1, a = 0.004, sus } = {}) => {
      if (rec) return void rec.push([t, 'noise', [d, v, f, type, { to, q, a, sus }]]);
      t += t0;
      const s = c.createBufferSource(),
        b = c.createBiquadFilter();
      s.buffer = nb;
      s.loop = true;
      b.type = type;
      b.Q.value = q;
      b.frequency.setValueAtTime(f, t);
      if (to) b.frequency.exponentialRampToValueAtTime(to, t + d);
      s.connect(b).connect(gain(t, a, d, v, sus));
      s.start(t, (t * 7.3) % 0.9);
      s.stop(t + d + 0.1);
    };
    const K = {
      hz,
      tone,
      noise,
      kick: (t, v = 0.6) => tone(t, 150, 0.22, v, 'sine', { to: 42 }),
      snare(t, v = 0.3) {
        noise(t, 0.16, v, 2200, 'highpass', { q: 0.6 });
        tone(t, 210, 0.1, v * 0.7, 'triangle', { to: 130 });
      },
      hat: (t, v = 0.06, d = 0.04) => noise(t, d, v, 8500, 'highpass', { q: 0.7 }),
      clap(t, v = 0.2) {
        for (const x of [0, 0.012, 0.026]) noise(t + x, 0.09, v, 1500, 'bandpass', { q: 1.1 });
      },
      /* はじく弦（琴・ギター） */
      pluck(t, n, d = 0.9, v = 0.16) {
        tone(t, hz(n), d, v, 'triangle', { a: 0.003 });
        tone(t, hz(n) * 2.003, d * 0.5, v * 0.35, 'sawtooth', { a: 0.002, lp: 3200 });
        noise(t, 0.03, v * 0.5, 3600);
      },
      /* 鈴・オルゴール */
      bell(t, n, d = 1.2, v = 0.1) {
        tone(t, hz(n), d, v);
        tone(t, hz(n) * 2.76, d * 0.45, v * 0.3);
        tone(t, hz(n) * 5.4, d * 0.2, v * 0.14);
      },
      /* 大きな太鼓 */
      taiko(t, v = 0.7, f = 92) {
        tone(t, f * 1.7, 0.5, v, 'sine', { to: f * 0.62 });
        tone(t, f * 2.9, 0.12, v * 0.35, 'triangle', { to: f });
        noise(t, 0.07, v * 0.4, 500, 'lowpass');
      },
      /* 銅鑼・シンバル */
      gong(t, v = 0.3, f = 110) {
        for (const [r, k] of [[1, 1], [1.48, 0.6], [2.09, 0.5], [2.71, 0.35], [3.9, 0.25]]) tone(t, f * r, 2.4 / r ** 0.4, v * k * 0.5, 'sine', { a: 0.02, vib: [4, f * 0.006] });
        noise(t, 1.2, v * 0.25, 4200, 'bandpass', { q: 0.5, a: 0.03 });
      },
      /* 風を切る */
      whoosh: (t, d = 0.35, v = 0.25, f = 500, to = 3800) => noise(t, d, v, f, 'bandpass', { to, q: 1.3, a: d * 0.6 }),
      boom(t, v = 0.7) {
        tone(t, 95, 0.75, v, 'sine', { to: 30 });
        noise(t, 0.35, v * 0.5, 320, 'lowpass', { to: 80 });
      },
      /* きらきら：n の高さから、L の間かくで順に鳴らす */
      run: (t, L, step = 0.06, v = 0.09, d = 0.5) => L.forEach((n, i) => K.bell(t + i * step, n, d, v)),
      /* 旋律。L … [高さ（0は休み）, 拍の数] のならび／b … 1拍の秒 */
      line(t, b, L, f) {
        for (const [n, k] of L) {
          if (n) f(t, n, k * b);
          t += k * b;
        }
      },
    };
    return K;
  }

  /* ---------- 出口 ---------- */
  const level = (o, v, ms = 0.15) => o && o.gain.setTargetAtTime(v, cx.currentTime, ms);
  const seV = () => (vol.se / 100) ** 1.5 * 0.9,
    bgV = () => (vol.bgm / 100) ** 1.5;
  function open() {
    if (off || cx || (!vol.bgm && !vol.se)) return;
    cx = new (window.AudioContext || window.webkitAudioContext)();
    main = cx.createDynamicsCompressor(); /* 音が重なっても割れないように */
    main.connect(cx.destination);
    seOut = cx.createGain();
    seOut.gain.value = seV();
    seOut.connect(main);
    bgOut = cx.createGain();
    bgOut.gain.value = bgV();
    bgOut.connect(main);
    noiseB = whiteOf(cx);
  }
  const awake = () => cx && cx.state !== 'running' && document.visibilityState === 'visible' && cx.resume().catch(() => {});
  for (const ev of ['pointerdown', 'touchend', 'click', 'keydown'])
    document.addEventListener(
      ev,
      () => {
        open();
        awake();
      },
      { capture: true, passive: true },
    );
  document.addEventListener('visibilitychange', () => cx && (document.visibilityState === 'visible' ? awake() : cx.suspend().catch(() => {})));

  /* ---------- BGM ---------- */
  /* 1周分を裏で作る。1小節ずつ作って重ね、曲の終わりの余韻は頭に重ねる（つなぎ目がわからないように） */
  async function make(song = songs[now]) {
    const one = (60 / song.bpm) * song.beats,
      n = Math.round(one * song.bars * RATE),
      x = new Float32Array(n),
      bars = Array.from({ length: song.bars }, () => []),
      ev = [],
      O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    song.draw(kit(null, null, null, 0, ev), 60 / song.bpm);
    for (const e of ev) bars[Math.min(song.bars - 1, Math.floor(e[0] / one + 1e-6))].push(e);
    for (const [i, L] of bars.entries()) {
      const o = new O(1, Math.ceil((one + TAIL) * RATE), RATE),
        K = kit(o, o.destination, whiteOf(o));
      for (const [t, k, a] of L) K[k](Math.max(0, t - i * one), ...a);
      const d = await new Promise((ok, ng) => {
        o.oncomplete = e => ok(e.renderedBuffer.getChannelData(0));
        const r = o.startRendering();
        if (r) r.catch(ng);
      });
      const at = Math.round(i * one * RATE);
      for (let k = 0; k < d.length; k++) x[(at + k) % n] += d[k];
    }
    /* どの曲も同じくらいの大きさにそろえる。とび出た所は、やわらかくおさえる */
    let sum = 0;
    for (let i = 0; i < n; i++) sum += x[i] * x[i];
    const g = 0.17 / Math.sqrt(sum / n || 1);
    for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] * g);
    const b = cx.createBuffer(1, n, RATE);
    b.getChannelData(0).set(x);
    return b;
  }
  /* 作った曲は、いま鳴らす1曲だけを持っておく（1曲で8MBほど使うため） */
  const keep = k => {
    made.forEach((_, i) => i !== k && delete made[i]);
    return (made[k] ||= make(songs[k]));
  };
  const useSong = k => ((now = k), (song = songs[k]));
  async function start() {
    if (loop || !cx || !song || !vol.bgm) return;
    const me = (loop = {});
    try {
      const b = await keep(now);
      if (loop !== me) return;
      const s = cx.createBufferSource(),
        g = cx.createGain();
      s.buffer = b;
      s.loop = true;
      g.gain.setValueAtTime(0.0001, cx.currentTime);
      g.gain.linearRampToValueAtTime(1, cx.currentTime + 1.2);
      s.connect(g).connect(bgOut);
      s.start();
      Object.assign(me, { s, g });
    } catch (e) {
      ERRLOG.push('BGM：' + (e?.message || e)); /* 鳴らせなくても、対戦は続ける */
    }
  }
  function stop(sec = 0.8) {
    const l = loop;
    loop = null;
    if (!l?.s) return;
    l.g.gain.cancelScheduledValues(cx.currentTime);
    l.g.gain.setTargetAtTime(0, cx.currentTime, sec / 4);
    l.s.stop(cx.currentTime + sec);
  }
  /* 大きな音の間だけ、BGMを下げる */
  const duck = (sec = 0.9) => {
    if (!loop?.s) return;
    level(bgOut, bgV() * 0.35, 0.03);
    clearTimeout(duck.t);
    duck.t = setTimeout(() => level(bgOut, bgV(), 0.3), sec * 1000);
  };

  /* ---------- 効果音 ---------- */
  const w = s => (typeof NOFX !== 'undefined' && NOFX.on() ? 0 : s);
  function se(k, d = {}) {
    if (!cx || cx.state !== 'running' || !vol.se || !Object.hasOwn(SE, k) || document.visibilityState !== 'visible') return;
    try {
      SE[k](kit(cx, seOut, noiseB, cx.currentTime + 0.01), d, w);
    } catch (e) {
      ERRLOG.push('効果音：' + (e?.message || e));
    }
  }

  /* ---------- 対戦に合わせて始める・止める・決着の音 ---------- */
  let seen = null; /* 決着の音を出した（はじめから決着ずみだった）試合 */
  function tick() {
    if ((typeof SIM !== 'undefined' && SIM) || window.selfTestBusy) return; /* CPUの先読み・自己テストの間は、試合が入れかわっている */
    const on = view === 'game' && !!G && !G.online?.ended,
      over = !!(G && G.over);
    if (on && !over && !want) {
      want = true;
      if (songs.length > 1) {
        const k = pickN ? Math.min(pickN, songs.length) - 1 : Math.round(+store.get('snd.turn', 0)) % songs.length || 0;
        if (!pickN) store.set('snd.turn', (k + 1) % songs.length);
        useSong(k);
      }
    }
    if ((!on || over) && want) {
      want = false;
      stop(over ? 0.4 : 0.8);
    }
    if (want) start();
    if (G && seen?.g !== G) seen = { g: G, over };
    if (on && over && !seen.over) {
      const v = G.over.winner,
        me = G.online ? v === G.online.me : G.mode === 'cpu' ? v === 0 : null;
      setTimeout(() => se(v === 2 ? 'draw' : me === false ? 'lose' : 'win'), 350);
    }
    if (seen) seen.over = over;
  }
  if (!off) setInterval(tick, 250);

  /* ---------- 音の設定 ---------- */
  const NAME = { bgm: 'BGM', se: '効果音' };
  function put(k, v) {
    vol[k] = Math.max(0, Math.min(100, Math.round(+v) || 0));
    store.set('snd.' + k, vol[k]);
    open();
    if (cx) {
      level(bgOut, bgV(), 0.05);
      level(seOut, seV(), 0.05);
      if (!vol.bgm) stop(0.2);
    }
    for (const e of document.querySelectorAll(`[data-snd="${k}"]`)) e.type === 'checkbox' ? (e.checked = vol[k] > 0) : (e.value = vol[k]);
    for (const e of document.querySelectorAll(`[data-sndv="${k}"]`)) e.textContent = vol[k] || 'なし';
  }
  /* 入れる・切るだけのチェック（対戦の準備・対戦中のメニュー）。切る前の大きさを覚えておく */
  const checks = () => (off ? '' : `<div class="nofx snd">${['bgm', 'se'].map(k => `<label><input type="checkbox" data-snd="${k}"${vol[k] ? ' checked' : ''}>${NAME[k]}</label>`).join('')}</div>`);
  /* 大きさのつまみ（設定） */
  const sliders = () => (off ? '' : `<h3>音</h3><div class="setg sndg">${['bgm', 'se'].map(k => `<label><span>${NAME[k]}</span><input type="range" min="0" max="100" step="5" data-snd="${k}" value="${vol[k]}"><b data-sndv="${k}">${vol[k] || 'なし'}</b></label>`).join('')}${songs.length > 1 ? `<label><span>曲</span><select data-sndsong aria-label="BGMの曲">${['かわりばんこ', ...songs.map((_, i) => 'BGM' + (i + 1))].map((t, i) => `<option value="${i}"${i === pickN ? ' selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}</div>`);
  const back = { bgm: vol.bgm || 40, se: vol.se || 70 };
  const onSet = e => {
    if (e.target.matches?.('[data-sndsong]')) {
      if (e.type !== 'change') return;
      pickN = Math.max(0, Math.min(songs.length, Math.round(+e.target.value) || 0));
      store.set('snd.song', pickN);
      if (pickN && pickN - 1 !== now) (stop(0.3), useSong(pickN - 1)); /* 対戦中なら、すぐ次の曲に変わる */
      return;
    }
    const k = e.target.dataset?.snd;
    if (!Object.hasOwn(NAME, k || '')) return;
    if (e.target.type === 'checkbox') {
      if (e.type === 'input') return;
      if (vol[k]) back[k] = vol[k];
      put(k, e.target.checked ? back[k] : 0);
    } else put(k, e.target.value);
    if (k === 'se' && e.type === 'change') se('tap');
  };
  document.addEventListener('input', onSet);
  document.addEventListener('change', onSet);
  /* ボタンを押した音 */
  document.addEventListener('click', e => {
    if (e.target.closest?.('button:not(:disabled),a[href],[role=button]')) se('tap');
  });
  if (!off) $('#nofx')?.closest('.nofx').insertAdjacentHTML('afterend', checks());
  /* どのゲームでも同じ音 */
  const COMMON = { tap: K => (K.tone(0, 1250, 0.05, 0.05, 'triangle', { to: 900 }), K.noise(0, 0.02, 0.03, 4000)) };
  return { set: o => ((songs = o.songs || [o.song]), useSong(0), (SE = { ...COMMON, ...o.se })), se, duck, checks, sliders, _: { kit, make, get songs() { return songs; }, get now() { return now; }, whiteOf, get SE() { return SE; }, get cx() { return cx; }, get loop() { return loop; }, vol } };
})();

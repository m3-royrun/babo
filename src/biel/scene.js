/* びえるーむ — scene.js：背景（img/bg-場所-時間.webp）と、音楽・効果音（その場で鳴らす。オリジナル） */
const BScene = (() => {
  const url = n => `img/${n}.webp`;
  const bg = (pl, t = 'day') => `<i style="background-image:url(${url(`bg-${pl}-${t}`)})"></i>`;
  /* ---- 音 ---- */
  let ac = null, out = null, wet = null, timer = 0, next = 0, step = 0, mood = '', vol = .5, on = false;
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  /* 曲：[1拍の秒, 和音（低い音, 3つの音）…, 旋律（1小節に4つ。0 は休み）…] */
  const SONG = {
    dark: { b: .86, low: 1, c: [[33, 52, 57, 60], [29, 53, 57, 60], [38, 53, 57, 62], [28, 52, 56, 59]], m: [[69, 0, 0, 72], [0, 0, 76, 0], [74, 0, 72, 0], [71, 0, 0, 0]] },
    tense: { b: .46, pulse: 1, c: [[33, 57, 60, 64], [33, 57, 60, 65], [32, 56, 59, 64], [31, 55, 58, 62]], m: [[0, 0, 81, 0], [0, 80, 0, 0], [0, 0, 76, 77], [74, 0, 0, 0]] },
    warm: { b: .6, c: [[41, 57, 60, 65], [40, 55, 60, 64], [38, 57, 60, 65], [43, 55, 59, 62]], m: [[72, 0, 77, 76], [72, 0, 67, 0], [69, 0, 74, 72], [71, 0, 74, 0]] },
    calm: { b: .52, c: [[41, 57, 60, 64], [43, 59, 62, 65], [40, 55, 59, 64], [45, 57, 60, 64]], m: [[76, 0, 72, 74], [74, 0, 71, 0], [71, 72, 74, 0], [72, 0, 0, 69]] },
    sweet: { b: .6, c: [[36, 55, 60, 64], [45, 57, 60, 64], [41, 57, 60, 65], [43, 55, 59, 65]], m: [[79, 0, 76, 74], [76, 0, 72, 0], [77, 76, 74, 72], [74, 0, 71, 0]] },
    sad: { b: .72, c: [[45, 57, 60, 64], [41, 57, 60, 65], [36, 55, 60, 64], [43, 55, 59, 62]], m: [[72, 0, 71, 69], [69, 0, 0, 72], [76, 0, 74, 72], [71, 0, 0, 0]] },
    bright: { b: .38, c: [[36, 60, 64, 67], [43, 59, 62, 67], [45, 60, 64, 69], [41, 60, 65, 69]], m: [[72, 76, 79, 0], [74, 0, 79, 78], [76, 0, 72, 74], [77, 76, 74, 0]] },
    love: { b: .66, c: [[41, 57, 60, 64], [43, 59, 62, 67], [45, 60, 64, 67], [36, 55, 60, 64]], m: [[81, 0, 79, 76], [79, 0, 74, 0], [76, 79, 81, 84], [83, 0, 79, 0]] },
  };
  function init() {
    if (ac) return true; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ac = new AC(); out = ac.createGain(); out.gain.value = vol; out.connect(ac.destination);
    const n = ac.sampleRate * 2.2 | 0, ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
    const rv = ac.createConvolver(); rv.buffer = ir; wet = ac.createGain(); wet.gain.value = .35; wet.connect(rv); rv.connect(out); return true;
  }
  function key(t, m, d, v, type = 'triangle') { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = hz(m); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .015); g.gain.exponentialRampToValueAtTime(.0004, t + d); o.connect(g); g.connect(out); g.connect(wet); o.start(t); o.stop(t + d + .05); }
  function tick() {
    if (!ac || !on || !mood) return;
    const s = SONG[mood]; if (next < ac.currentTime) next = ac.currentTime + .05;
    while (next < ac.currentTime + .5) {
      const bar = (step / 8 | 0), ch = s.c[bar % 4], k = step % 8, h = s.b / 2;
      if (k === 0) { key(next, ch[0], s.b * 4.4, .16, 'sine'); for (const m of ch.slice(1)) key(next, m, s.b * 4.2, .022, 'sine'); }
      if (s.low && k === 0) { key(next, ch[0] - 12, s.b * 4.6, .2, 'sine'); key(next, ch[0] + 7, s.b * 4.4, .03, 'sawtooth'); }
      if (s.pulse) { key(next, ch[0] + (k % 4 === 3 ? 12 : 0), h * .9, .1, 'sawtooth'); if (k % 4 === 0) key(next, 26, .22, .42, 'sine'); }
      if (!s.low || k % 2 === 0) key(next, ch[1 + [0, 1, 2, 1, 2, 1, 0, 1][k]] + (k === 4 ? 12 : 0), h * 3.4, .05);
      if (k % 2 === 0) { const m = s.m[(bar % 4 + (bar >> 2) % 2 * 2) % 4][k / 2]; if (m && (bar >> 2) % 3 !== 2) { key(next, m, s.b * 2.4, .075); key(next, m + 12, s.b * 1.2, .012, 'sine'); } }
      next += h; step++;
    }
  }
  const music = {
    play(m) { if (m === mood) return; mood = m; step = 0; if (ac) next = ac.currentTime + .25; },
    set(v) { vol = v; if (v > 0 && !on && init()) { on = true; ac.resume(); clearInterval(timer); timer = setInterval(tick, 180); } else if (!v) on = false; if (out) out.gain.setTargetAtTime(v, ac.currentTime, .1); },
    wake() { if (vol > 0) { if (!on) this.set(vol); else ac?.resume(); } }, get on() { return on; },
  };
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else if (on) ac.resume(); });
  const SFX = { tap: () => key(ac.currentTime, 84, .09, .05, 'sine'), pick: () => [76, 83].forEach((m, i) => key(ac.currentTime + i * .07, m, .35, .1)), up: () => [79, 83, 86, 91].forEach((m, i) => key(ac.currentTime + i * .07, m, .6, .09)), down: () => [64, 60].forEach((m, i) => key(ac.currentTime + i * .13, m, .5, .1)), beat: () => [0, .22, .9, 1.12].forEach((d, i) => key(ac.currentTime + d, i % 2 ? 33 : 36, .25, .5, 'sine')), msg: () => [88, 93].forEach((m, i) => key(ac.currentTime + i * .09, m, .3, .08, 'sine')), end: () => [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => key(ac.currentTime + i * .11, m, 2.2, .09)) };
  const sfx = k => { if (on && ac) try { SFX[k]?.(); } catch (e) {} };
  return { bg, music, sfx, url };
})();

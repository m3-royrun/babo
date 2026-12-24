/* 氷点 — fx.js：雪・氷の破片・火の粉・風の筋、画面のふちの氷、効果音とBGM（絵も音も、ぜんぶその場で作る） */
const Fx = (() => {
  const cv = document.getElementById('fx'), g = cv.getContext('2d'), ic = document.getElementById('ice'), q = ic.getContext('2d'); let W = 0, H = 0, D = 1, P = [], F = [], X = [], lv = 0, to = 0, hot = 0, layers = [], raf = 0, last = 0, den = 1, flash = 0, fc = '#fff', slowN = 0, ms = 16;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, Rn = (a, b) => a + Math.random() * (b - a);
  const COL = { i: ['#fff', '#bfe6f8', '#7cc3e6'], s: ['#fff', '#eef6fd', '#c9dcee'], w: ['#eafff9', '#a8e6da', '#fff'], f: ['#ffe3a6', '#ffb45a', '#ff7a1f', '#ff5a1a'], z: ['#9db0c2', '#fff'] };
  function size() { D = Math.min(slowN ? 1 : 1.5, devicePixelRatio || 1); W = innerWidth; H = innerHeight; for (const c of [cv, ic]) { c.width = W * D; c.height = H * D; } g.setTransform(D, 0, 0, D, 0, 0); F = Array.from({ length: still ? 0 : Math.min(150, Math.round((W * H) / 7000)) >> slowN }, () => ({ x: Rn(0, W), y: Rn(0, H), r: Rn(0.6, 2.6), v: Rn(14, 46), p: Rn(0, 6.3) })); layers = [0, 1, 2].map(frost); iced(); }
  /* ふちから伸びる氷の結晶（枝分かれの線）。寒さ3段階ぶんを先に描いておく */
  function frost(k) {
    const c = document.createElement('canvas'); c.width = W * D; c.height = H * D; const x = c.getContext('2d'); x.scale(D, D); let s = 11 + k * 7; const r = (a, b) => ((s = (s * 16807) % 2147483647), a + (s / 2147483647) * (b - a));
    const e = 30 + k * 34, gr = (x0, y0, x1, y1) => { const l = x.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, `rgba(214,238,250,${0.2 + k * 0.1})`); l.addColorStop(1, 'rgba(214,238,250,0)'); x.fillStyle = l; }; gr(0, 0, e, 0); x.fillRect(0, 0, e, H); gr(W, 0, W - e, 0); x.fillRect(W - e, 0, e, H); gr(0, 0, 0, e); x.fillRect(0, 0, W, e); gr(0, H, 0, H - e); x.fillRect(0, H - e, W, e);
    x.lineCap = 'round'; const br = (px, py, a, l, w, d) => { const nx = px + Math.cos(a) * l, ny = py + Math.sin(a) * l; x.globalAlpha = 0.28 + w * 0.13; x.lineWidth = w; x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); if (!d) return; for (let i = 1; i < 5; i++) { const t = i / 5, bx = px + (nx - px) * t, by = py + (ny - py) * t; for (const m of [-1, 1]) br(bx, by, a + m * 1.047, l * 0.42 * (1 - t * 0.7), w * 0.6, d - 1); } };
    const n = 12 + k * 7; for (let i = 0; i < n; i++) { const z = r(0, 4) | 0, t = r(0, 1), l = r(22, 48) * (1 + k * 0.62), v = r(-0.5, 0.5); if (z === 0) br(0, t * H, v, l, 1.5, 2); else if (z === 1) br(W, t * H, Math.PI + v, l, 1.5, 2); else if (z === 2) br(t * W, 0, Math.PI / 2 + v, l * 0.8, 1.5, 2); else br(t * W, H, -Math.PI / 2 + v, l * 0.45, 1.5, 2); } return c;
  }
  function iced() { q.clearRect(0, 0, ic.width, ic.height); [3, 6, 9].forEach((t, k) => { const a = Math.max(0, Math.min(1, (lv - t + 1.5) / 1.8)); if (a) { q.globalAlpha = a; q.drawImage(layers[k], 0, 0); } }); }
  const shard = (r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.55, r * 0.5); g.lineTo(-r * 0.5, r * 0.7); g.fill(); };
  function tick(t) {
    const d = Math.min(0.05, (t - last) / 1000 || 0); last = t; ms += (d * 1000 - ms) * 0.02; if (ms > 26 && slowN < 2 && t > 4000) { slowN++; ms = 16; size(); } g.clearRect(0, 0, W, H); if (Math.abs(lv - to) > 0.02) { lv += (to - lv) * Math.min(1, d * 3.5); iced(); }
    const warm = hot > 3, sp = 1 + lv * 0.28; F.forEach((f, i) => {
      if (i > F.length * den * (0.5 + Math.max(lv, hot) * 0.05)) return;
      if (warm) { f.y -= f.v * (0.8 + hot * 0.16) * d; f.x += Math.sin(t / 700 + f.p) * 16 * d; if (f.y < -4) { f.y = H + 4; f.x = Rn(0, W); } g.fillStyle = COL.f[i % 4]; g.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(t / 300 + f.p)); } else { f.y += f.v * sp * d; f.x += (Math.sin(t / 1400 + f.p) * 9 - lv * 11) * d; if (f.y > H + 4) { f.y = -4; f.x = Rn(0, W * 1.2); } if (f.x < -4) f.x = W + 4; g.fillStyle = '#fff'; g.globalAlpha = 0.25 + f.r * 0.2; }
      g.fillRect(f.x, f.y, f.r, warm ? f.r : f.r * (1 + lv * 0.05));
    });
    X = X.filter(x => (x.t += d) < x.l + 0.16); g.globalCompositeOperation = 'lighter';
    for (const x of X) {
      const k = Math.min(1, x.t / x.l), a = x.t > x.l ? 1 - (x.t - x.l) / 0.16 : 1; g.globalAlpha = Math.max(0, a);
      if (x.k === 'arc') { g.save(); g.translate(x.x1, x.y1); g.rotate(x.a); g.strokeStyle = x.c; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.lineWidth = (7 - i * 2) * (1 - k * 0.5); g.globalAlpha = Math.max(0, a * (0.9 - i * 0.25)); g.beginPath(); g.arc(-70, i * 9, 105 + i * 6, -0.95 + k * 0.5, -0.95 + 1.9 * k + 0.02); g.stroke(); } g.restore(); }
      else if (x.k === 'ring') { g.strokeStyle = x.c; g.lineWidth = 7 * (1 - k) + 0.5; g.globalAlpha = (1 - k) * 0.9; g.beginPath(); g.arc(x.x1, x.y1, 14 + x.s * k, 0, 7); g.stroke(); }
      else { const px = x.x0 + (x.x1 - x.x0) * k, py = x.y0 + (x.y1 - x.y0) * k - Math.sin(k * Math.PI) * x.h, vx = x.x1 - x.x0, vy = x.y1 - x.y0 - Math.cos(k * Math.PI) * Math.PI * x.h; g.save(); g.translate(px, py); g.rotate(Math.atan2(vy, vx) + Math.PI / 2); if (k < 1) { if (x.k === 'i') { shard(x.s, '#fff'); g.globalAlpha *= 0.5; g.scale(0.8, 2.4); shard(x.s, '#7cc3e6'); } else { const r = x.s, gr = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.7); gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, x.c); gr.addColorStop(1, '#0000'); g.fillStyle = gr; g.scale(0.8, 1.4); g.beginPath(); g.arc(0, 0, r * 1.7, 0, 7); g.fill(); } } g.restore(); if (k < 1 && Math.random() < 0.8) add(x.k, [px, py], 1, 60, 5); }
    }
    g.globalCompositeOperation = 'source-over'; P = P.filter(p => (p.t += d) < p.l);
    for (const p of P) { const k = p.t / p.l; p.vy += p.g * d; p.x += p.vx * d; p.y += p.vy * d; p.vx *= 1 - 1.6 * d; g.globalAlpha = Math.min(1, (1 - k) * 1.7); g.fillStyle = p.c; if (p.k) { g.save(); g.translate(p.x, p.y); g.rotate(p.a + p.w * p.t); shard(p.r, p.c); g.restore(); } else { g.beginPath(); g.arc(p.x, p.y, p.r * (1 - k * 0.6), 0, 7); g.fill(); } }
    if (flash > 0.01) { g.globalAlpha = Math.min(0.75, flash); g.fillStyle = fc; g.fillRect(0, 0, W, H); flash *= 1 - Math.min(1, d * 9); }
    g.globalAlpha = 1; raf = requestAnimationFrame(tick);
  }
  const add = (t, [x, y], n, v, r, o = {}) => { if (still) return; const C = COL[t] || COL.i; for (let i = 0; i < n && P.length < 320; i++) { const a = Rn(0, 6.283), s = Rn(0.2, 1) * v; P.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (t === 'f' ? 60 : 20), g: t === 'f' ? -120 : t === 'i' ? 420 : 160, r: Rn(r * 0.4, r), c: C[(Math.random() * C.length) | 0], l: Rn(0.35, 0.85), t: 0, k: t === 'i' || o.k, a, w: Rn(-9, 9) }); } };

  /* ---------- 音 ---------- 短い合成音だけ。最初のタップのあとで使えるようになる */
  let A = null, out = null, bus = null, song = null, nb = null;
  const noise = (t0, l, f, v, type = 'highpass', Q = 0.8, o = out) => { const n = A.createBufferSource(), a = A.createGain(), h = A.createBiquadFilter(), t = A.currentTime + t0; n.buffer = nb; n.loop = true; h.type = type; h.frequency.value = f; h.Q.value = Q; a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(0.0001, t + l); n.connect(h).connect(a).connect(o); n.start(t, Math.random()); n.stop(t + l); };
  const tone = (t0, f, l, v, type = 'sine', f2, o = out, at = 0.008) => { const s = A.createOscillator(), a = A.createGain(), t = A.currentTime + t0; s.type = type; s.frequency.setValueAtTime(f, t); if (f2) s.frequency.exponentialRampToValueAtTime(f2, t + l); a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(v, t + at); a.gain.exponentialRampToValueAtTime(0.0001, t + l); s.connect(a).connect(o); s.start(t); s.stop(t + l + 0.02); };
  const SND = {
    i: () => { tone(0, 2100, 0.16, 0.05); tone(0.03, 3150, 0.2, 0.035); }, s: () => noise(0, 0.24, 900, 0.16, 'lowpass'), w: () => { noise(0, 0.3, 1500, 0.13, 'bandpass', 1.4); noise(0.05, 0.2, 3000, 0.06, 'bandpass', 2); }, f: () => { noise(0, 0.36, 420, 0.3, 'lowpass'); noise(0.04, 0.12, 2500, 0.04); }, z: () => tone(0, 660, 0.2, 0.06, 'triangle', 990),
    hit: n => { const k = Math.min(1, (n || 6) / 40); noise(0, 0.08 + k * 0.14, 600 + k * 500, 0.2 + k * 0.2, 'lowpass'); tone(0, 180 - k * 60, 0.1 + k * 0.18, 0.13 + k * 0.16, 'triangle', 55); if (k > 0.45) tone(0, 70, 0.4, 0.3, 'sine', 32); }, hurt: () => { tone(0, 120, 0.2, 0.24, 'triangle', 46); noise(0, 0.12, 400, 0.2, 'lowpass'); }, guard: () => { tone(0, 880, 0.08, 0.05, 'square'); noise(0, 0.05, 3000, 0.08); }, blk: () => { tone(0, 520, 0.12, 0.05, 'triangle'); tone(0.05, 780, 0.14, 0.04, 'triangle'); },
    combo: n => { const k = 1.122 ** Math.min(7, (n || 1) * 2); [660, 990, 1320].forEach((f, i) => tone(i * 0.045, f * k, 0.35, 0.05, 'triangle')); },
    freeze: () => { [2400, 3000, 3900].forEach((f, i) => tone(i * 0.045, f, 0.4, 0.035)); noise(0, 0.2, 5000, 0.05); }, heat: () => { noise(0, 0.5, 300, 0.24, 'lowpass'); tone(0, 110, 0.4, 0.08, 'sawtooth', 220); }, break: () => { noise(0, 0.28, 2600, 0.2); [3300, 2500, 4100, 2900].forEach((f, i) => tone(0.02 + i * 0.035, f, 0.18, 0.035)); }, win: () => [523, 659, 784, 1047].forEach((f, i) => tone(i * 0.1, f, 0.5, 0.06, 'triangle')), got: () => [784, 1175].forEach((f, i) => tone(i * 0.08, f, 0.3, 0.05, 'triangle')), coin: () => [1568, 2093].forEach((f, i) => tone(i * 0.06, f, 0.2, 0.04)), boss: () => { tone(0, 55, 1.6, 0.3, 'sawtooth', 41); noise(0, 1.2, 200, 0.3, 'lowpass'); }, tap: () => tone(0, 1200, 0.04, 0.02), top: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(i * 0.13, f, 0.9, 0.06, 'triangle')), turn: () => tone(0, 440, 0.12, 0.03, 'triangle', 660),
  };
  /* BGM：山ごとの和音に、鈴のような音をまばらに重ねる。戦いでは低い音の刻みが入り、寒いと高い音、暑いと低い太鼓がふえる */
  const CH = [[[57, 64, 67, 72], [53, 60, 64, 69], [48, 55, 64, 67], [55, 62, 65, 71]], [[52, 59, 62, 67], [50, 57, 62, 66], [48, 55, 59, 64], [47, 54, 59, 62]], [[50, 57, 60, 65], [46, 53, 58, 62], [43, 50, 58, 62], [45, 52, 57, 61]]];
  const hz = n => 440 * 2 ** ((n - 69) / 12); let next = 0, bar = 0, tm = 0;
  function beat() {
    if (!A || !song || api.nobgm || document.hidden) return; const now = A.currentTime; if (next < now) next = now + 0.05; if (next > now + 0.3) return; const m = song.mode, L = m === 'boss' ? 2.4 : m === 'fight' ? 3 : 4.6, c = CH[song.mt][bar % 4], t0 = next - now;
    c.forEach((n, i) => { tone(t0, hz(n) * (i % 2 ? 1.003 : 0.997), L * 1.15, 0.022, 'triangle', 0, bus, L * 0.3); if (i < 2) tone(t0, hz(n - 12), L * 1.1, 0.03, 'sine', 0, bus, L * 0.2); });
    const n = m === 'boss' ? 8 : m === 'fight' ? 8 : 4; for (let i = 0; i < n; i++) { const t = t0 + (L / n) * i; if (Math.random() < (m === 'calm' ? 0.55 : 0.42)) tone(t, hz(c[(Math.random() * 4) | 0] + (lv > 3 ? 24 : 12)), 1.3, 0.016, 'sine', 0, bus); if (m !== 'calm') { if (i % 2 === 0 || m === 'boss') tone(t, hz(c[0] - 12), 0.22, 0.06, 'triangle', 0, bus); if (i % 4 === 0) tone(t, 95, 0.22, 0.16, 'sine', 38, bus); if (i % 4 === 2 || (hot > 3 && i % 2)) noise(t, 0.07, hot > 3 ? 300 : 5200, hot > 3 ? 0.14 : 0.03, hot > 3 ? 'lowpass' : 'highpass', 0.8, bus); } }
    next += L; bar++;
  }
  addEventListener('resize', size); size(); raf = requestAnimationFrame(tick); document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (document.hidden) A?.suspend?.(); else { A?.resume?.(); last = performance.now(); raf = requestAnimationFrame(tick); } });
  const api = {
    mute: false, nobgm: false, vib: true,
    temp(T) { to = Math.max(0, -T); hot = Math.max(0, T); if (still) { lv = to; iced(); } }, snow(n) { den = n; }, burst(t, p, n) { add(t, p, n, 200 + n * 5, t === 'i' ? 11 : 6); }, shatter(p, n) { add('i', p, n, 420, 19); }, trail(t, p) { add(t, p, 12, 170, 6); }, flash(v, c = '#fff') { if (!still) { flash = v; fc = c; } },
    ring(t, p, s = 90) { if (!still) X.push({ k: 'ring', x1: p[0], y1: p[1], s, c: COL[t]?.[1] || '#fff', t: 0, l: 0.4 }); },
    /* 手札から敵へ飛ばす。とどくまでの時間（ms）を返す */
    shoot(t, a, b, n = 6) { if (still) return 0; const s = Math.min(26, 9 + n * 0.45); if (t === 'w') { X.push({ k: 'arc', x1: b[0], y1: b[1], a: Rn(-0.7, 0.7) + (Math.random() < 0.5 ? Math.PI : 0), c: '#d8fff4', t: 0, l: 0.16 }); return 90; } const m = t === 'i' ? 3 : 1, l = t === 's' ? 0.26 : 0.19; for (let i = 0; i < m; i++) X.push({ k: t === 'z' ? 'i' : t, x0: a[0] + (i - (m - 1) / 2) * 22, y0: a[1], x1: b[0] + Rn(-16, 16), y1: b[1] + Rn(-16, 16), s: t === 'i' ? s * 0.8 : s, h: t === 's' ? 90 : t === 'f' ? 40 : 10, c: COL[t]?.[2] || '#fff', t: -i * 0.03, l }); return l * 1000; },
    wake() { if (!A && !(this.mute && this.nobgm)) { try { A = new (window.AudioContext || window.webkitAudioContext)(); out = A.createDynamicsCompressor(); out.connect(A.destination); bus = A.createGain(); bus.gain.value = 0.9; bus.connect(out); nb = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; tm = setInterval(beat, 120); } catch (e) { A = null; } } if (A?.state === 'suspended') A.resume(); },
    sound(k, n) { if (this.mute || !A) return; try { SND[k]?.(n); } catch (e) {} }, bgm(mode, mt = 0) { if (song?.mode !== mode || song?.mt !== mt) { song = mode ? { mode, mt } : null; if (A) next = Math.min(next, A.currentTime + 0.4); } }, buzz(ms) { try { if (this.vib) navigator.vibrate?.(ms); } catch (e) {} },
  };
  return api;
})();

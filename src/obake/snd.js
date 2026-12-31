/* おばけ横丁 — snd.js：BGMと効果音（夜店のおはやし。しくみは shared/16m-snd.js。曲はオリジナル） */
{
  const A = [[74, 1], [76, 0.5], [79, 0.5], [81, 1], [79, 1], [76, 0.5], [74, 0.5], [71, 1], [74, 2], [69, 1], [71, 0.5], [74, 0.5], [76, 1], [79, 0.5], [76, 0.5], [74, 1], [71, 0.5], [69, 0.5], [67, 2]],
    B = [[79, 1.5], [81, 0.5], [83, 1], [81, 0.5], [79, 0.5], [76, 1], [79, 1], [74, 2], [76, 0.5], [79, 0.5], [76, 0.5], [74, 0.5], [71, 1], [74, 1], [69, 0.5], [71, 0.5], [74, 1], [67, 2]];
  const R = [43, 40, 45, 43, 45, 40, 38, 43], N = 4;
  const song = {
    bpm: 128, beats: 4, bars: 16,
    draw(K, b) {
      const flute = (t, n, d) => K.tone(t, K.hz(n), d * 0.92, 0.1, 'triangle', { a: 0.02, vib: [6, K.hz(n) * 0.006], sus: 1 });
      const strum = (t, n, d) => K.pluck(t, n - 12, Math.max(0.4, d), 0.1);
      for (let i = 0; i < 16; i++) {
        const t = i * N * b, r = R[i % 8]; K.taiko(t, 0.34, 84); K.taiko(t + 1.5 * b, 0.18, 110); K.taiko(t + 2 * b, 0.28, 84); if (i % 4 === 3) for (const k of [3, 3.25, 3.5, 3.75]) K.taiko(t + k * b, 0.16 + (k - 3) * 0.16, 120);
        for (let k = 0; k < 8; k++) K.hat(t + (k + (k % 2 ? 0.12 : 0)) * b * 0.5, k % 2 ? 0.03 : 0.05); /* すこしはねる */
        for (const k of [0, 2]) K.tone(t + k * b, K.hz(r), b * 1.2, 0.2, 'triangle', { lp: 700 }); for (const k of [1, 3]) { K.pluck(t + k * b, r + 24, 0.35, 0.05); K.pluck(t + k * b, r + 31, 0.35, 0.045); }
      }
      [A, B, A, B].forEach((L, p) => K.line(p * 4 * N * b, b, L, (t, n, d) => (p !== 1 && flute(t, n, d), p !== 0 && strum(t, n, d))));
    },
  };
  const se = {
    cut: K => (K.noise(0, 0.05, 0.05, 2600, 'bandpass', { q: 2 }), K.tone(0, 180, 0.05, 0.05, 'triangle', { to: 110 })),
    take: (K, d) => K.tone(0, 420 * 1.03 ** Math.min(30, d.n || 0), 0.06, 0.09, 'triangle', { to: 520 * 1.03 ** Math.min(30, d.n || 0) }),
    drop: (K, d) => K.tone(0, 700 / 1.02 ** Math.min(30, d.n || 0), 0.07, 0.09, 'triangle', { to: 380 }),
    cook: K => (K.noise(0, 0.12, 0.03, 900, 'lowpass'), K.tone(0.02, 300, 0.08, 0.05, 'sine', { to: 520 })),
    serve: (K, d) => { const P = [67, 69, 71, 74, 76, 79, 81, 83, 86, 88, 91, 93, 95, 98], n = P[Math.min(13, d.n || 0)]; K.pluck(0, n, 0.3, 0.09); K.noise(0, 0.05, 0.07, 2400, 'bandpass', { q: 1.5 }); },
    cash: (K, d) => { const P = [79, 81, 83, 86, 88, 91, 93, 95, 98, 100, 103], n = P[Math.min(10, d.n || 0)]; K.bell(0, n, 0.35, 0.075); K.bell(0.035, n + 7, 0.25, 0.04); K.noise(0, 0.07, 0.1, 3800, 'bandpass', { q: 1.2, to: 7000 }); },
    slash: (K, d) => (K.whoosh(0, 0.12, 0.2, 1400, 6500), K.tone(0.02, 1900 + (d.n || 0) * 40, 0.09, 0.05, 'triangle', { to: 700 })),
    chop: K => (K.noise(0, 0.1, 0.35, 900, 'lowpass'), K.tone(0, 210, 0.16, 0.3, 'sine', { to: 60 }), K.noise(0.03, 0.12, 0.18, 2600)),
    splash: K => (K.noise(0, 0.4, 0.16, 900, 'bandpass', { to: 3200, a: 0.05 }), K.tone(0, 130, 0.25, 0.12, 'sine', { to: 260 })),
    ouch: K => (K.boom(0, 0.7), K.tone(0.03, 620, 0.25, 0.12, 'square', { to: 160, lp: 1800 })),
    roar: K => (Snd.duck(2), K.tone(0, 92, 1.3, 0.35, 'sawtooth', { to: 55, lp: 520, vib: [17, 12] }), K.noise(0, 1.2, 0.2, 300, 'lowpass', { a: 0.1 }), K.taiko(0, 0.8, 60)),
    snow: (K, d) => K.noise(0, 0.13, 0.05 + (d.n || 0) * 0.07, 520 + (d.n || 0) * 260, 'bandpass', { q: 1.6, a: 0.03 }),
    full: K => K.run(0, [79, 83, 86, 91], 0.05, 0.12, 0.6),
    man: K => (K.tone(0, 380, 0.14, 0.2, 'sine', { to: 900 }), K.noise(0, 0.1, 0.2, 1200), K.bell(0.06, 91, 0.4, 0.08)),
    dump: K => (Snd.duck(1), K.boom(0, 0.9), K.noise(0, 0.5, 0.3, 3000, 'highpass', { a: 0.01 }), K.run(0.05, [98, 95, 91, 88, 86, 91, 95, 98], 0.04, 0.07, 0.5)),
    creak: (K, d) => (K.tone(0, 150 + (d.n || 0) * 60, 0.32, 0.1, 'sawtooth', { to: 95, lp: 700, vib: [27, 26] }), K.noise(0.05, 0.12, 0.08, 520, 'bandpass', { q: 4 })),
    crash: K => (Snd.duck(2.5), K.boom(0, 1), [0, 0.06, 0.14, 0.25].forEach(t => K.noise(t, 0.14, 0.4, 1300 - t * 2600, 'bandpass', { q: 1.5 })), [[74, 0.5], [71, 0.75], [67, 1], [62, 1.3]].forEach(([n, t]) => K.pluck(t, n - 12, 0.9, 0.16)), K.gong(1.3, 0.2, 98)),
    pay: (K, d) => K.tone(0, 420 * 2 ** ((d.n || 0) * 1.6), 0.07, 0.09, 'triangle', { to: 520 * 2 ** ((d.n || 0) * 1.6) }),
    thud: K => (K.boom(0, 0.8), K.taiko(0, 0.6, 70)),
    up: (K, d) => { const b = [0, 2, 4, 5, 7][(d.n || 0) % 5]; Snd.duck(1.3); K.boom(0, 0.75); K.gong(0, 0.16, 196); K.whoosh(0, 0.3, 0.25, 700, 6000); [67, 71, 74, 79].forEach((n, i) => { K.tone(0.06 + i * 0.075, K.hz(n + b), 0.16, 0.12, 'square', { lp: 2600 }); K.bell(0.06 + i * 0.075, n + b + 12, 0.4, 0.09); }); [67, 71, 74, 79, 83].forEach(n => K.tone(0.38, K.hz(n + b), 0.7, 0.07, 'sawtooth', { a: 0.01, lp: 2800, sus: 1 })); K.run(0.4, [91, 95, 98, 103].map(n => n + b), 0.05, 0.07, 0.8); K.clap(0.38, 0.25); K.taiko(0.38, 0.7); },
    win: K => (Snd.duck(2.5), [0, 0.18, 0.36, 0.44, 0.52, 0.72].forEach((t, i) => K.taiko(t, 0.5 + i * 0.07, 90 + i * 6)), K.run(0.75, [67, 74, 79, 83, 86, 91], 0.08, 0.14, 1.5), K.gong(0.75, 0.25, 131)),
  };
  Snd.set({ song, se });
}

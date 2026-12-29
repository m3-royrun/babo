/* オートリカ — snd.js：BGMと効果音（歯車とオルゴールのワルツ。しくみは shared/16m-snd.js）。鳴らすのは play.js の banner（名前は、大きな知らせの種類と同じ） */
{
  /* 歯車がかみ合う音・金属の音・蒸気 */
  const gear = (K, t, v = 0.12) => (K.noise(t, 0.025, v, 3200, 'bandpass', { q: 4 }), K.tone(t, 1450, 0.03, v * 0.5, 'square', { lp: 4000 }));
  const metal = (K, t, v = 0.2, f = 520) => [1, 2.32, 3.87, 5.11].forEach((r, i) => K.tone(t, f * r, 0.7 / (i + 1), v / (i + 1), 'triangle', { a: 0.001 }));
  const steam = (K, t, d = 0.5, v = 0.2) => K.noise(t, d, v, 5200, 'highpass', { a: 0.04 });
  const wind = (K, t, n, d, v = 0.12) => Array.from({ length: n }, (_, i) => gear(K, t + (d * i) / n, v * (0.5 + i / n / 2)));
  const L1 = [[76, 1], [79, 1], [83, 1], [84, 2], [79, 1], [81, 1], [79, 0.5], [76, 0.5], [72, 1], [75, 2], [78, 1], [76, 1], [79, 1], [83, 1], [86, 2], [83, 1], [84, 1], [81, 1], [76, 1], [83, 3]],
    L2 = [[88, 1.5], [86, 0.5], [83, 1], [84, 1], [83, 1], [79, 1], [81, 1.5], [79, 0.5], [76, 1], [78, 3], [79, 1], [83, 1], [88, 1], [86, 1.5], [83, 0.5], [79, 1], [81, 1], [78, 1], [75, 1], [76, 3]],
    C1 = [[40, 0], [36, 1], [45, 0], [47, 1], [40, 0], [43, 1], [45, 0], [47, 1]],
    C2 = [[40, 0], [36, 1], [45, 0], [47, 1], [40, 0], [43, 1], [47, 1], [40, 0]];
  const song = {
    bpm: 126,
    beats: 3,
    bars: 32,
    draw(K, b) {
      const box = (t, n, d) => K.bell(t, n, Math.max(1, d * 1.7), 0.13),
        reed = (t, n, d) => (K.tone(t, K.hz(n - 12), d * 0.96, 0.05, 'sawtooth', { a: 0.04, lp: 1900, sus: 1 }), K.tone(t, K.hz(n - 12), d * 0.96, 0.04, 'square', { a: 0.04, det: 8, lp: 1700, sus: 1 }));
      [C1, C2, C1, C2].forEach((C, part) =>
        C.forEach(([r, maj], i) => {
          const t = (part * 8 + i) * 3 * b,
            tri = [r + 12, r + 12 + (maj ? 4 : 3), r + 19];
          K.tone(t, K.hz(r), b * 0.9, 0.26, 'triangle', { lp: 600 }), K.taiko(t, 0.2, 75);
          for (const k of [1, 2]) tri.forEach(n => K.tone(t + k * b, K.hz(n), b * 0.4, 0.045, 'triangle')), K.hat(t + k * b, 0.045);
          for (let k = 0; k < 6; k++) gear(K, t + k * b * 0.5, k % 2 ? 0.022 : 0.04);
          if (part > 1) K.snare(t + 2 * b, 0.07);
        }),
      );
      K.line(0, b, L1, box), K.line(24 * b, b, L2, box);
      K.line(48 * b, b, L1, (t, n, d) => (reed(t, n, d), K.bell(t, n, 0.8, 0.05)));
      K.line(72 * b, b, L2, (t, n, d) => (reed(t, n, d), box(t, n, d)));
    },
  };
  const se = {
    start: K => (wind(K, 0, 12, 0.7), metal(K, 0.75, 0.2, 392), steam(K, 0.75, 0.7)),
    turn: K => (wind(K, 0, 5, 0.25), K.bell(0.28, 83, 0.9, 0.14)),
    summon: K => (steam(K, 0, 0.4, 0.16), wind(K, 0, 5, 0.25, 0.14), metal(K, 0.28, 0.24, 330)),
    use: K => (gear(K, 0, 0.2), K.bell(0.05, 79, 0.7, 0.13), K.bell(0.12, 86, 0.7, 0.1)),
    atk(K, d) {
      const big = d.n >= 5;
      if (big) Snd.duck(1.1);
      K.whoosh(0, 0.2, 0.3, 400, 3600), metal(K, 0.17, big ? 0.42 : 0.28, 240), K.noise(0.17, 0.12, 0.4, 1600, 'lowpass');
      if (big) K.boom(0.17, 0.9);
    },
    hit: (K, d) => (metal(K, 0.02, 0.2, 180), K.boom(0.02, d.n >= 5 ? 0.9 : 0.55)),
    heal: K => K.run(0, [76, 79, 83, 88], 0.08, 0.11, 0.9),
    ene: K => (wind(K, 0, 4, 0.16), K.tone(0.05, 220, 0.4, 0.1, 'sawtooth', { to: 880, lp: 2000 })),
    end: K => gear(K, 0, 0.16),
    awaken: K => (Snd.duck(1.8), wind(K, 0, 14, 0.5, 0.16), steam(K, 0.45, 1, 0.26), K.boom(0.55, 0.9), K.gong(0.55, 0.32, 123), K.run(0.6, [76, 79, 83, 88, 91], 0.07, 0.13, 1.2)),
    win: K => (wind(K, 0, 10, 0.5), [[76, 0.55], [79, 0.8], [83, 1.05], [88, 1.3]].forEach(([n, t]) => [n, n - 5, n - 12].forEach(m => K.bell(t, m, n === 88 ? 2.2 : 0.7, 0.12))), metal(K, 1.3, 0.2, 330), steam(K, 1.3, 1)),
    lose: K => (wind(K, 0, 6, 1.2, 0.12), [[83, 0], [79, 0.35], [76, 0.7], [71, 1.1]].forEach(([n, t]) => K.bell(t, n, 1.5, 0.14)), steam(K, 1.2, 1.2, 0.14)),
  };
  se.draw = se.lose;
  Snd.set({ song, se });
}

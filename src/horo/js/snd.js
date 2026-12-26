/* ほろるーむ — snd.js：BGMと効果音（和風。しくみは shared/16m-snd.js）。鳴らすのは cutin.js の cutin（名前は、大きな表示の種類と同じ） */
{
  /* 刀：抜く音と、斬る音 */
  const slash = (K, t, v = 1) => {
    K.noise(t, 0.16, 0.3 * v, 2500, 'bandpass', { to: 8200, q: 2, a: 0.03 });
    for (const f of [3150, 4270, 5630]) K.tone(t + 0.07, f, 0.6, 0.045 * v, 'sine', { to: f * 0.985 });
    K.noise(t + 0.08, 0.1, 0.3 * v, 1400, 'lowpass');
  };
  /* 拍子木 */
  const ki = (K, t, v = 0.25) => (K.tone(t, 1850, 0.09, v, 'triangle', { a: 0.001 }), K.tone(t, 2660, 0.05, v * 0.5, 'sine', { a: 0.001 }));
  /* 鼓（ポン） */
  const pon = (K, t, v = 0.4) => K.tone(t, 330, 0.28, v, 'sine', { to: 245, a: 0.002 });
  const suzu = (K, t, v = 0.05) => [0, 0.05, 0.11, 0.16].forEach((x, i) => [5200, 6900, 8100].forEach(f => K.tone(t + x, f + i * 90, 0.3, v)));
  const koto = (K, t, L, step = 0.07, v = 0.2) => L.forEach((n, i) => K.pluck(t + i * step, n, 1.1, v));
  const roll = (K, t, n, d, v = 0.7) => Array.from({ length: n }, (_, i) => K.taiko(t + d * (i / n) ** 0.75, v * (0.35 + (0.65 * i) / n)));
  const M1 = [[74, 1], [75, 0.5], [74, 0.5], [70, 1], [69, 1], [67, 1.5], [69, 0.5], [70, 2], [69, 1], [67, 0.5], [63, 0.5], [62, 2], [62, 0.5], [63, 0.5], [67, 1], [69, 2], [74, 1], [79, 1], [75, 0.5], [74, 0.5], [70, 1], [69, 1], [70, 1], [74, 2], [75, 0.5], [74, 0.5], [70, 0.5], [69, 0.5], [67, 1], [63, 1], [62, 4]],
    M2 = [[74, 3], [75, 1], [74, 2], [70, 2], [69, 3], [67, 1], [69, 4], [79, 3], [75, 1], [74, 4], [70, 2], [69, 1], [67, 1], [62, 4]];
  const song = {
    bpm: 96,
    beats: 4,
    bars: 24,
    draw(K, b) {
      const shaku = (t, n, d) => (K.tone(t, K.hz(n), d * 0.98, 0.12, 'sine', { sus: 1, a: 0.09, vib: [5, K.hz(n) * 0.012] }), K.tone(t, K.hz(n) * 2, d * 0.9, 0.025, 'triangle', { a: 0.1, sus: 1 }), K.noise(t, Math.min(d, 0.5), 0.035, K.hz(n) * 2, 'bandpass', { q: 3, a: 0.05 }));
      for (let i = 0; i < 24; i++) {
        const t = i * 4 * b,
          r = [38, 38, 43, 45, 38, 43, 39, 38][i % 8];
        K.tone(t, K.hz(r), b * 3.9, 0.12, 'triangle', { a: 0.05, lp: 420, sus: 1 });
        K.taiko(t, 0.42), K.taiko(t + 1.5 * b, 0.2), K.taiko(t + 2 * b, 0.34);
        if (i % 2) [3, 3.25, 3.5].forEach((k, j) => K.taiko(t + k * b, 0.16 + j * 0.05, 120));
        if (i % 4 === 3) ki(K, t + 3.75 * b, 0.1);
        if (i >= 8) for (const k of [0.5, 1, 2.5, 3]) K.pluck(t + k * b, r + 24 + (k > 2 ? 7 : 0), 0.7, 0.06);
        if (i >= 16) for (const k of [0.75, 1.75, 2.75, 3.75]) pon(K, t + k * b, 0.07);
      }
      const k1 = (t, n, d) => K.pluck(t, n, Math.max(0.9, d * 1.6), 0.17);
      K.line(0, b, M1, k1);
      K.line(32 * b, b, M2, shaku);
      K.line(64 * b, b, M1, (t, n, d) => (k1(t, n, d), K.pluck(t + 0.02, n - 12, 0.8, 0.08)));
    },
  };
  const se = {
    battle: K => (K.taiko(0, 0.9), K.taiko(0.24, 0.45), K.taiko(0.38, 0.9), ki(K, 0.6)),
    /* バトルの結果：刀の一閃 */
    result: (K, d, w) => (slash(K, w(0.36), 1.2), K.taiko(w(0.36) + 0.05, 0.9)),
    place: K => (pon(K, 0), koto(K, 0.04, [62, 69, 74], 0.05, 0.16)),
    enadraw: K => (koto(K, 0, [62, 63, 67, 69, 70, 74, 75, 79], 0.055, 0.18), suzu(K, 0.5)),
    /* オーバービート：太鼓の連打から、大きな一打と銅鑼。ダブルは2回 */
    overbeat(K, d, w) {
      const t = w(0.42) || 0.25;
      Snd.duck(1.6);
      roll(K, 0, 9, t), K.boom(t, 0.9), K.gong(t, 0.4, 82), koto(K, t + 0.05, [74, 79, 81, 86], 0.06, 0.2);
      if (d.dbl) K.boom(t + 0.3, 0.9), K.gong(t + 0.3, 0.3, 110), slash(K, t + 0.3);
    },
    trigger: K => (suzu(K, 0, 0.07), koto(K, 0.05, [69, 74, 81], 0.07)),
    lasttr: K => (Snd.duck(1.6), roll(K, 0, 7, 0.3), K.gong(0.32, 0.45, 73), koto(K, 0.36, [62, 67, 69, 74, 79, 81, 86], 0.05, 0.2), suzu(K, 0.7, 0.07)),
    hit: K => (slash(K, 0, 1), K.boom(0.06, 0.8), K.taiko(0.08, 0.7)),
    down: K => (pon(K, 0, 0.3), K.tone(0.05, 180, 0.3, 0.2, 'sine', { to: 90 })),
    destroy: K => (slash(K, 0, 0.7), K.noise(0.08, 0.6, 0.3, 500, 'lowpass', { to: 1600, a: 0.05 })),
    win: K => (roll(K, 0, 12, 0.9), K.gong(0.95, 0.45, 82), ki(K, 0.95, 0.3), koto(K, 1, [62, 67, 69, 74, 79, 81, 86], 0.09, 0.22), [74, 79, 81, 86].forEach((n, i) => K.tone(1.7 + i * 0.28, K.hz(n), i > 2 ? 1.6 : 0.4, 0.14, 'sine', { a: 0.05, vib: [5, 9] })), suzu(K, 2.6)),
    lose: K => (K.gong(0, 0.35, 65), koto(K, 0.3, [74, 70, 69, 67, 63, 62], 0.24, 0.2), K.taiko(1.8, 0.5)),
  };
  se.draw = se.lose;
  Snd.set({ song, se });
}

/* バボカ!!BREAK 対戦シミュレーター — 14d-snd.js
 * ばぼるーむのBGMと効果音（しくみは 16m-snd.js）。スパイク・レシーブ・ホイッスル・シューズの音。鳴らすのは 14b-fx.js の playFx と lostFlash */
{
  /* ホイッスル：2つの高い音が、玉でふるえる。L … [始まり, 長さ] */
  const whistle = (K, L, v = 0.1) => {
    for (const [t, d] of L) {
      K.tone(t, 2790, d, v, 'square', { a: 0.012, vib: [38, 90], lp: 5200, sus: 1 });
      K.tone(t, 3010, d, v * 0.7, 'sine', { a: 0.012, vib: [41, 120], sus: 1 });
      K.noise(t, d, v * 0.5, 3000, 'bandpass', { q: 3, a: 0.015, sus: 1 });
    }
  };
  /* シューズが床でキュッと鳴る */
  const squeak = (K, t = 0, v = 0.07) => {
    K.tone(t, 1500, 0.09, v, 'sawtooth', { to: 2300, lp: 4200 });
    K.tone(t + 0.07, 2100, 0.07, v * 0.7, 'sawtooth', { to: 1700, lp: 4200 });
  };
  /* 手のひらでボールをたたく。k … 強さ（1がふつう） */
  const smack = (K, t, k = 1) => {
    K.noise(t, 0.05, 0.5 * k, 2600, 'bandpass', { q: 0.7, a: 0.001 });
    K.noise(t, 0.12, 0.4 * k, 900, 'lowpass', { to: 240, a: 0.001 });
    K.tone(t, 330, 0.16, 0.5 * k, 'triangle', { to: 90, a: 0.001 });
  };
  /* 床に当たる */
  const floor = (K, t, k = 1) => {
    K.tone(t, 170, 0.22, 0.5 * k, 'sine', { to: 58, a: 0.001 });
    K.noise(t, 0.08, 0.28 * k, 700, 'lowpass', { a: 0.001 });
  };
  const bounce = (K, t, k = 0.6) => [0, 0.26, 0.45, 0.58].forEach((x, i) => floor(K, t + x, k * 0.6 ** i));
  /* 腕で受ける（ポン） */
  const bump = (K, t, k = 1) => {
    K.tone(t, 250, 0.16, 0.45 * k, 'sine', { to: 150, a: 0.001 });
    K.noise(t, 0.05, 0.22 * k, 1100, 'lowpass', { a: 0.001 });
  };
  const crowd = (K, t, d, v = 0.09) => {
    K.noise(t, d, v, 700, 'bandpass', { q: 0.6, a: d * 0.35 });
    K.noise(t, d, v * 0.7, 1500, 'bandpass', { q: 0.8, a: d * 0.4 });
  };
  const chord = (K, t, L, d, v, type = 'sawtooth') => L.forEach(n => K.tone(t, K.hz(n), d, v, type, { a: 0.012, lp: 2600, sus: d < 0.5 }));

  /* カードごとの専用の演出（14c-fx-cards.js の種類）に合わせた音。s … 全体の長さ（秒） */
  const SCENE = {
    twin(K, s) {
      for (let i = 0; i < 6; i++) K.whoosh(s * 0.06 * i, 0.2, 0.2, 380, 1500), K.taiko(s * 0.06 * i, 0.22, 80);
      K.tone(s * 0.37, 440, s * 0.17, 0.08, 'sine', { to: 1320 });
      smack(K, s * 0.54, 1.3), K.boom(s * 0.54, 0.6), K.run(s * 0.54, [81, 88, 93], 0.03, 0.1, 1);
      floor(K, s * 0.61, 1);
    },
    speed(K, s) {
      bump(K, 0, 0.7);
      for (let i = 0; i < 7; i++) squeak(K, s * (0.05 + 0.03 * i), 0.03 + i * 0.006);
      K.whoosh(s * 0.08, s * 0.21, 0.4, 300, 5200);
      smack(K, s * 0.29, 1.3), floor(K, s * 0.38, 1.1), K.whoosh(s * 0.36, 0.3, 0.35, 5000, 500);
    },
    dusk(K, s) {
      for (let i = 0; i < 4; i++) bump(K, s * (0.02 + 0.23 * i), 0.4);
      [[60, 64, 67, 72], [65, 69, 72, 76], [60, 67, 72, 79]].forEach((L, i) => L.forEach((n, j) => K.bell(s * (0.04 + i * 0.28) + j * 0.09, n, 1.8, 0.075)));
    },
    calm(K, s) {
      K.tone(s * 0.14, 1500, 0.1, 0.16, 'sine', { to: 700 }), K.tone(s * 0.14 + 0.06, 900, 0.35, 0.1, 'sine', { to: 1300 });
      K.tone(s * 0.17, K.hz(38), s * 0.8, 0.16, 'sine', { a: 0.5 });
      [3, 2, 4, 1, 5, 0, 6].forEach((j, i) => K.bell(s * (0.4 + Math.abs(j - 3) * 0.055), [69, 72, 74, 76, 79, 81, 84][j], 1.6, 0.06));
    },
    line(K, s) {
      for (let i = 0; i < 9; i++) K.taiko(s * 0.036 * i, 0.12 + i * 0.05, 85);
      K.whoosh(0, s * 0.35, 0.35, 250, 5000);
      K.boom(s * 0.36, 0.9), K.clap(s * 0.36, 0.3), chord(K, s * 0.36, [57, 64, 69, 73, 76], 1, 0.08);
    },
    serve(K, s) {
      K.tone(0, 220, s * 0.33, 0.07, 'sine', { to: 1760, a: 0.1 });
      smack(K, s * 0.33, 1.2), K.whoosh(s * 0.33, s * 0.08, 0.5, 400, 6000);
      K.boom(s * 0.41, 0.9);
      for (let i = 0; i < 12; i++) K.tone(s * 0.41 + i * 0.022, 2400 + ((i * 977) % 3600), 0.22, 0.05, 'triangle');
    },
    inner(K, s) {
      K.noise(0, s * 0.95, 0.16, 420, 'lowpass', { a: 0.3 });
      smack(K, s * 0.17, 1.5), K.whoosh(s * 0.17, s * 0.1, 0.5, 5200, 700), floor(K, s * 0.27, 1.4), K.boom(s * 0.27, 0.8);
      K.noise(s * 0.3, 0.9, 0.3, 300, 'lowpass', { to: 1400, a: 0.25 }), K.taiko(s * 0.42, 0.7);
    },
    thread(K, s) {
      for (let i = 0; i < 6; i++) bump(K, s * (0.03 + (0.5 / 6) * i), 0.7), K.pluck(s * (0.03 + (0.5 / 6) * i), [57, 60, 64, 65, 69, 72][i], 0.9, 0.14);
      for (let i = 0; i < 4; i++) K.tone(s * 0.25 * i, 62, 0.16, 0.45), K.tone(s * 0.25 * i + 0.17, 54, 0.18, 0.35);
      chord(K, s * 0.56, [57, 64, 69, 72], 1, 0.06);
    },
    wall(K, s) {
      for (let i = 0; i < 3; i++) K.boom(s * (0.09 + 0.115 * i), 0.7), K.noise(s * (0.09 + 0.115 * i), 0.2, 0.35, 900, 'lowpass');
      K.boom(s * 0.44, 1), K.clap(s * 0.44, 0.3);
    },
    hush(K, s) {
      crowd(K, 0, s * 0.27, 0.35);
      for (let i = 0; i < 6; i++) K.taiko(s * 0.042 * i, 0.4, 100), K.clap(s * 0.042 * i + s * 0.021, 0.14);
      K.clap(s * 0.265, 0.12);
      smack(K, s * 0.46, 1.4), K.boom(s * 0.51, 0.9), K.gong(s * 0.51, 0.2, 180);
    },
    bull(K, s) {
      bump(K, 0, 0.8), K.tone(s * 0.02, 500, s * 0.17, 0.08, 'sine', { to: 1500 }), K.tone(s * 0.19, 1500, s * 0.18, 0.08, 'sine', { to: 700 });
      K.tone(s * 0.37, 1318, 0.7, 0.16, 'triangle'), K.tone(s * 0.37, 1976, 0.5, 0.09, 'triangle'), smack(K, s * 0.4, 1.3), floor(K, s * 0.48, 1.1);
    },
    aim3(K, s) {
      [0.12, 0.25, 0.35].forEach((t, i) => (K.tone(s * t, [880, 1046, 1318][i], 0.09, 0.12, 'square', { lp: 3000 }), K.noise(s * t, 0.03, 0.2, 3500)));
      K.tone(0, 70, s * 0.4, 0.2, 'sawtooth', { lp: 260, a: 0.2 });
      smack(K, s * 0.4, 0.9), K.whoosh(s * 0.4, s * 0.1, 0.5, 900, 5200), floor(K, s * 0.5, 1);
    },
  };

  /* BGM：熱い試合。4つのまとまり（主旋律 → 手拍子の応援 → もりあがり → 主旋律） */
  const A = [[69, 1.5], [72, 0.5], [76, 1], [74, 0.5], [72, 0.5], [72, 1.5], [69, 0.5], [65, 1], [69, 1], [67, 1.5], [72, 0.5], [76, 1], [79, 1], [74, 3], [71, 1], [69, 1.5], [72, 0.5], [76, 1], [81, 1], [77, 1], [76, 0.5], [74, 0.5], [72, 1], [69, 1], [74, 1.5], [77, 0.5], [81, 1], [77, 1], [76, 2], [68, 1], [71, 1]],
    B = [[81, 1], [81, 0.5], [79, 0.5], [77, 1], [72, 1], [79, 1], [79, 0.5], [77, 0.5], [74, 1], [71, 1], [76, 1], [79, 1], [83, 1], [79, 1], [81, 3], [0, 1], [77, 0.5], [77, 0.5], [81, 1], [84, 1], [81, 1], [83, 1], [79, 1], [74, 1], [79, 1], [80, 2], [83, 2], [76, 1], [74, 1], [71, 1], [68, 1]],
    CA = [[45, 0], [41, 1], [48, 1], [43, 1], [45, 0], [41, 1], [38, 0], [40, 1]], /* [もとの音, 長調なら1] */
    CB = [[41, 1], [43, 1], [40, 0], [45, 0], [41, 1], [43, 1], [40, 1], [40, 1]];
  const song = {
    bpm: 150,
    beats: 4,
    bars: 32,
    draw(K, b) {
      const lead = (t, n, d) => (K.tone(t, K.hz(n), d * 0.95, 0.06, 'square', { a: 0.01, lp: 3000, sus: 1 }), K.tone(t, K.hz(n), d * 0.95, 0.045, 'sawtooth', { a: 0.01, det: 9, lp: 3400, sus: 1 }));
      [CA, CA, CB, CA].forEach((C, part) =>
        C.forEach(([r, maj], i) => {
          const t = (part * 8 + i) * 4 * b,
            tri = [r + 12, r + 12 + (maj ? 4 : 3), r + 19];
          for (let k = 0; k < 8; k++) {
            const x = t + k * b * 0.5;
            K.tone(x, K.hz(r), b * 0.46, 0.13, 'sawtooth', { lp: 700, sus: 1 });
            K.hat(x, k % 2 ? 0.05 : 0.08);
            if (part !== 1 && k % 2 === 0) tri.forEach(n => K.tone(x, K.hz(n), b * 0.3, 0.032, 'sawtooth', { lp: 2200 }));
          }
          for (const k of part === 2 ? [0, 1, 2, 3] : [0, 1.5, 2]) K.kick(t + k * b, 0.55);
          for (const k of [1, 3]) K.snare(t + k * b, 0.26);
          if (part === 1) {
            /* 応援の手拍子：ドン・ドン・ドドドン */
            for (const k of [0, 1, 2, 2.5, 3]) K.clap(t + k * b, 0.16), K.taiko(t + k * b, 0.22, 105);
            tri.forEach(n => K.tone(t, K.hz(n + 12), b * 3.8, 0.03, 'triangle', { a: 0.1, sus: 1 }));
          }
          if (i === 7) for (let k = 0; k < 4; k++) K.snare(t + (3 + k * 0.25) * b, 0.12 + k * 0.05);
        }),
      );
      K.line(0, b, A, lead);
      K.line(64 * b, b, B, lead);
      K.line(96 * b, b, A, (t, n, d) => (lead(t, n, d), K.tone(t, K.hz(n + 12), d * 0.6, 0.03, 'triangle')));
    },
  };

  const se = {
    set: K => whistle(K, [[0, 0.75]]),
    in: K => squeak(K, 0.02),
    /* サーブ */
    serve(K, d, w) {
      smack(K, 0.02, 0.8), K.whoosh(w(0.08), 0.42, 0.12, 700, 1800), floor(K, w(0.5) || 0.2, 0.6);
    },
    /* スパイク。d.at … ボールが当たる時（秒）／d.big … 10点以上 */
    spike(K, d, w) {
      const t = w(d.at) || 0.05;
      if (t > 0.3) squeak(K, t - 0.42), squeak(K, t - 0.28);
      K.whoosh(Math.max(0, t - 0.3), 0.3, d.big ? 0.42 : 0.24, 350, 4200);
      smack(K, t - 0.03 > 0 ? t - 0.03 : 0, d.big ? 1.7 : 1.1), floor(K, t + 0.05, d.big ? 1.3 : 0.9);
      if (d.big) K.boom(t, 0.95), K.gong(t, 0.16, 150), crowd(K, t + 0.1, 1.3, 0.16);
    },
    roof(K, d, w) {
      const t = w(0.13);
      smack(K, t, 1.1), smack(K, t + 0.055, 1), floor(K, w(0.4) || 0.18, 1.2), K.boom(w(0.4) || 0.18, 0.5);
    },
    /* 受けた。d.ok … 成功／d.big … 10点以上を受けきった */
    judge(K, d, w) {
      const t = w(d.at) || 0.02;
      if (d.ok) {
        squeak(K, Math.max(0, t - 0.12), 0.06), d.block ? smack(K, t, 1.1) : bump(K, t, d.big ? 1.4 : 1);
        if (d.big) K.boom(t, 0.6), K.run(t + 0.06, [72, 76, 79, 84], 0.055, 0.13, 0.9), crowd(K, t, 1.2, 0.16);
      } else bounce(K, t + 0.06, 1);
    },
    lost: K => (bounce(K, 0, 0.7), whistle(K, [[0.12, 0.62]])),
    /* 特別なカード（共通の演出） */
    rare(K, d, w) {
      const t = w(0.42);
      K.whoosh(0, t || 0.2, 0.4, 250, 5000), K.boom(t, 0.9), K.gong(t, 0.26, 130), K.run(t + 0.05, [69, 73, 76, 81, 85, 88], 0.05, 0.12, 1.1), crowd(K, t, 1.3, 0.16);
    },
    top(K, d, w) {
      const t = w(0.5);
      K.taiko(0, 0.6), K.tone(0, 110, (t || 0.2) + 0.1, 0.14, 'sawtooth', { to: 440, lp: 1600, a: 0.1 }), K.boom(t, 0.9), K.gong(t, 0.34, 98), chord(K, t, [57, 64, 69, 76], 1.3, 0.07), K.run(t, [81, 88, 93], 0.07, 0.1, 1.2);
    },
    scene: (K, d) => SCENE[d.kind]?.(K, d.s),
    win: K => (whistle(K, [[0, 0.22], [0.32, 0.22], [0.64, 1]]), [[69, 0], [69, 0.16], [69, 0.32], [73, 0.48], [76, 0.72], [81, 0.96]].forEach(([n, t]) => chord(K, 1.5 + t, [n, n - 5, n - 12], n === 81 ? 1.4 : 0.3, 0.09)), crowd(K, 0.6, 3.4, 0.26)),
    lose: K => (whistle(K, [[0, 0.22], [0.32, 0.22], [0.64, 1]]), [[64, 0], [62, 0.4], [60, 0.8], [57, 1.2]].forEach(([n, t]) => chord(K, 1.5 + t, [n, n - 12], t > 1 ? 1.6 : 0.45, 0.07, 'triangle'))),
  };
  se.draw = se.win;
  Snd.set({ song, se });
}
/* 演出（14b-fx.js の playFx）に合わせて鳴らす。ms … 演出の長さ（出していなければ 0） */
function sndFx(k, d, ms) {
  const s = ms / 1000;
  if (k === 'set' || k === 'in') return Snd.se(k);
  if (k === 'shot') {
    if (d.area === 'serve') return Snd.se('serve');
    if (d.area === 'center') return Snd.se('roof');
    const big = d.n >= 10;
    if (big) Snd.duck(1.4);
    return Snd.se('spike', { big, at: s * (ms > 1000 * (G.fast ? 0.6 : 1) ? 0.8 : 0.52) });
  }
  if (k === 'judge') return Snd.se('judge', { ok: d.ok, block: d.area === 'center', big: d.ok && d.src === 'attack' && d.m >= 10, at: ms ? (G.fast ? 0.25 : 0.42) : 0 });
  if (k === 'rare') {
    const c = card(d.id),
      r = rareOf(c),
      x = ms && r[0] !== '頂' && CARDFX.of(c);
    if (!r) return;
    Snd.duck(s || 1);
    Snd.se(x ? 'scene' : r[0] === '頂' ? 'top' : 'rare', x ? { kind: x[0], s } : {});
  }
}
